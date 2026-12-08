/**
 * WorldAxis engines/memory-wear.js (v2.648.0) — EXV37-12 记忆磨损
 *
 * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
 *   `engines/memory.js` 有 L0–L3 四层（单轮摘要 / 近期巩固 / 章节回顾 / 长线沉淀），
 *   但四层之间**只有合并，没有遗忘**：实测 `grep -n 'fade\|blur\|wear\|forget' engines/memory.js`
 *   零命中 —— 三年前的细节与昨天一样清楚。后果三条：
 *     ① 时间在这里不推任何东西：L3 里的「谁在哪儿、几个人、哪天」与 L0 同精度；
 *     ② 「记不清」不存在：读者问细节，系统永远答得出，于是「记忆」不像记忆；
 *     ③ 反过来，也没有「只剩一个印象」这种状态：要么全有，要么（删掉）全无。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   一条记忆有**层级**与**已过天数**；磨损档 = floor(天数 / 该层跨度)，封顶 3 档：
 *
 *     档 0 清晰 ──▶ 档 1 细节模糊 ──▶ 档 2 只剩大意 ──▶ 档 3 只记得发生过
 *                    （人/地/时/数糊掉）   （结论开始糊）      （结论只留一句）
 *
 *   **细节先糊、结论后糊**：档 1 只换掉 who/where/when/count，结论原文不动；
 *   档 2 才动结论（取前 8 字 + 省略号）；档 3 只剩「有过这么一件事」。
 *   跨度：l1 = 30 天/档、l2 = 90、l3 = 180；**l0 = 0 ⇒ 永不磨损**（当下发生的事不糊）。
 *
 * ── 三条口径（本模块存在的全部意义）────────────────────────────────
 *   ① **同级同天数衰减一致**：`fuzzOf(tier, days)` 是**纯函数**，只认这两个入参 ——
 *      同样的层级、同样的天数，任何两条记忆拿到同一个档位（可复算、可对账）。
 *   ② **l0 永不磨损**：跨度 0 直接返回档 0。这不是特例分支，是「当下不糊」的口径。
 *   ③ **磨损后仍能答「发生过什么」**：`recall().what` 在任何档位都非空 ——
 *      忘掉的是细节，不是这件事存在过。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   ① 不改 `WA.memory` 的 l0–l3 数组（那是记忆库的账），只在自己的桶里记「磨损到第几档」。
 *   ② 不写随机：同一档位由纯函数算出，重放一次结果相同（判据才咬得住）。
 *   ③ 容器有上界（maxItems 200），超限挤最旧一条。
 *   ④ 拒收码只用 disabled / missing-fields / bad-tier / bad-days / missing-id /
 *      already-exists / not-found / store-unavailable。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return null; } };
  const VERSION = '2.648.0';
  // v2.651.0（V38 收口 · G19 随机源治理）：兜底不得裸调 Math.random ——
  //   有决策流（WA.rand.next）就走决策流，没有时退到本台内部的确定性序列：
  //   可重放、不污染宿主随机面，判据「裸调 Math.random 的产品文件只剩 core/rand.js」因此成立。
  let __fbSeed = 20251208;
  function fallback01() {
    __fbSeed = (__fbSeed * 1103515245 + 12345) % 2147483648;
    return __fbSeed / 2147483648;
  }
  const LS_KEY = 'worldaxis_memory_wear_settings_v1';
  const CAP_ITEMS = 200;         // 容器上界（与 store.__BOUNDED_CAPS / evict.SITES 同数）
  const TIERS = ['l0', 'l1', 'l2', 'l3'];
  /** 每档需要多少天。**l0 = 0 ⇒ 永不磨损**（这一条是负控的锚点）。 */
  const SPAN = { l0: 0, l1: 30, l2: 90, l3: 180 };
  const MAX_FUZZ = 3;
  const FUZZ_LABEL = ['清晰', '细节模糊', '只剩大意', '只记得发生过'];
  /** 细节糊掉之后的泛称（四类细节各一个，不各写一套）。 */
  const BLUR = { who: '某个人', where: '某个地方', when: '那阵子', count: '一些' };
  const DEF = { enabled: true, maxItems: CAP_ITEMS };
  const __REG = { key: LS_KEY, def: DEF, module: 'memoryWear', bounds: { maxItems: [8, 400] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  let shadow = null;
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF, shadow || {});
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
  }
  function saveSettings(next) {
    shadow = null;
    if (!WA.settingsBus) { shadow = Object.assign({}, settings(), next || {}); return { ok: true }; }
    return WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, Object.assign({}, settings(), next || {})));
  }
  const stat = { remembered: 0, worn: 0, faded: 0, blocked: 0, lastReason: '', faults: {} };
  function noteFault(r) { stat.faults[r] = (stat.faults[r] || 0) + 1; stat.blocked++; stat.lastReason = r; }
  function clean(v, max) {
    return (WA.inputGuard && WA.inputGuard.text) ? WA.inputGuard.text(v, max || 80) : String(v == null ? '' : v).slice(0, max || 80);
  }
  function state() { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }
  function itemsOf(d) {
    const m = d && d.memoryWear;
    return (m && m.items && typeof m.items === 'object' && !Array.isArray(m.items)) ? m.items : {};
  }

  /**
   * 磨损档位 —— **纯函数**：只认 tier 与 days。
   *   同级同天数必得同档（判据直接咬这条）；l0 的跨度为 0 ⇒ 永远返回 0。
   */
  function fuzzOf(tier, days) {
    const span = SPAN[tier];
    if (!span) return 0;                    // l0：当下发生的事不糊
    const d = Number(days);
    if (!isFinite(d) || d <= 0) return 0;
    return Math.min(MAX_FUZZ, Math.floor(d / span));
  }

  /** 把一条记录按档位渲染成「现在还记得的样子」。 */
  function render(rec) {
    const f = fuzzOf(rec.tier, rec.days);
    let what;
    if (f >= 3) what = '有过这么一件事';
    else if (f >= 2) what = String(rec.conclusion || '').slice(0, 8) + '…';
    else what = rec.conclusion;
    const details = (f >= 1) ? null : { who: rec.who || '', where: rec.where || '', when: rec.when || '', count: rec.count };
    return {
      id: rec.id, tier: rec.tier, days: rec.days, fuzz: f, fuzzLabel: FUZZ_LABEL[f],
      what: what, details: details,
      answerable: { what: true, details: f === 0 },
      blurred: (f >= 1) ? { who: BLUR.who, where: BLUR.where, when: BLUR.when, count: BLUR.count } : null
    };
  }

  /** 登记一条可磨损的记忆。l0 也登记（它只是永不磨损，不是不记）。 */
  function remember(spec) {
    const cfg = settings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const s = (spec && typeof spec === 'object') ? spec : {};
    const tier = clean(s.tier, 8);
    const conclusion = clean(s.conclusion, 160);
    if (!tier || !conclusion) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    if (TIERS.indexOf(tier) < 0) { noteFault('bad-tier'); return { ok: false, reason: 'bad-tier', got: s.tier, allowed: TIERS.slice() }; }
    const id = clean(s.id, 60) || ('mem_' + (clockNow('memoryWear') || 0) + '_' + Math.floor(fallback01() * 100000));
    const at = clockNow('memoryWear');
    let out = null;
    WA.store.transact(function (draft) {
      draft.memoryWear = (draft.memoryWear && typeof draft.memoryWear === 'object' && !Array.isArray(draft.memoryWear)) ? draft.memoryWear : { items: {} };
      const box = draft.memoryWear;
      box.items = (box.items && typeof box.items === 'object' && !Array.isArray(box.items)) ? box.items : {};
      if (box.items[id]) { out = { ok: false, reason: 'already-exists', id: id }; return false; }
      box.items[id] = {
        id: id, tier: tier, conclusion: conclusion,
        who: clean(s.who, 40), where: clean(s.where, 40), when: clean(s.when, 40),
        count: (typeof s.count === 'number' && isFinite(s.count)) ? s.count : null,
        days: 0, at: at
      };
      // 容器上界：最旧的一条挤出（按 at），不静默无界增长。
      const ids = Object.keys(box.items);
      if (ids.length > cfg.maxItems) {
        ids.sort(function (x, y) { return (box.items[x].at || 0) - (box.items[y].at || 0); });
        if (WA.evict && typeof WA.evict.object === 'function') WA.evict.object(box.items, 'memoryWear.items', ids, cfg.maxItems);
        else ids.slice(0, ids.length - cfg.maxItems).forEach(function (key) { delete box.items[key]; });
      }
      out = { ok: true, id: id, tier: tier, days: 0, fuzz: 0 };
      return true;
    }, 'memoryWear:remember');
    if (!out) { noteFault('store-unavailable'); return { ok: false, reason: 'store-unavailable' }; }
    if (out.ok) { stat.remembered++; stat.lastReason = 'remembered'; } else { noteFault(out.reason); }
    return out;
  }

  /**
   * 让时间走过去：所有登记的条目各加 `days` 天，重算档位。
   *   为什么是累加而不是「设置成某天数」：磨损是**过程**，不是一次赋值 ——
   *   写 `wear({days: 365})` 等于又过了一年，而不是「跳到第 365 天」。
   */
  function wear(spec) {
    const cfg = settings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const s = (spec && typeof spec === 'object') ? spec : {};
    const days = Number(s.days);
    if (!isFinite(days) || Math.floor(days) !== days || days < 1) {
      noteFault('bad-days');
      return { ok: false, reason: 'bad-days', got: s.days, note: '天数须为正整数' };
    }
    let out = null;
    WA.store.transact(function (draft) {
      const items = itemsOf(draft);
      const ids = Object.keys(items);
      const rows = [];
      let faded = 0;
      ids.forEach(function (id) {
        const rec = items[id];
        if (!rec) return;
        const before = fuzzOf(rec.tier, rec.days);
        rec.days = (rec.days || 0) + days;
        const after = fuzzOf(rec.tier, rec.days);
        if (after > before) faded++;
        rows.push({ id: id, tier: rec.tier, days: rec.days, fuzz: after, from: before, faded: after > before });
      });
      out = { ok: true, days: days, count: rows.length, faded: faded, rows: rows };
      return true;
    }, 'memoryWear:wear');
    if (!out) { noteFault('store-unavailable'); return { ok: false, reason: 'store-unavailable' }; }
    if (out.ok) { stat.worn++; stat.faded += out.faded; stat.lastReason = 'worn'; } else { noteFault(out.reason); }
    return out;
  }

  /** 回想一条：任何档位都能答「发生过什么」，细节只在档 0 答得出。 */
  function recall(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    const id = clean(s.id, 60);
    if (!id) return { ok: false, reason: 'missing-id' };
    const rec = itemsOf(state())[id];
    if (!rec) return { ok: false, reason: 'not-found', id: id };
    return Object.assign({ ok: true }, render(rec));
  }
  /** 列全部（页面/诊断用）：每条都是「现在还记得的样子」。 */
  function list() {
    const items = itemsOf(state());
    const rows = Object.keys(items).map(function (k) { return render(items[k]); })
      .sort(function (x, y) { return (y.fuzz - x.fuzz) || String(x.id).localeCompare(String(y.id)); });
    return { ok: true, count: rows.length, rows: rows };
  }
  function resetStat() {
    stat.remembered = 0; stat.worn = 0; stat.faded = 0; stat.blocked = 0; stat.lastReason = ''; stat.faults = {};
    return { ok: true };
  }
  WA.memoryWear = {
    remember: remember, wear: wear, recall: recall, list: list,
    fuzzOf: fuzzOf,
    getSettings: settings, setSettings: saveSettings,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); },
    resetStat: resetStat,
    TIERS: TIERS.slice(), SPAN: Object.assign({}, SPAN),
    MAX_FUZZ: MAX_FUZZ, FUZZ_LABEL: FUZZ_LABEL.slice(), CAP_ITEMS: CAP_ITEMS
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/memory-wear.js', { kind: 'engine', ver: VERSION });
  if (WA.log) WA.log('info', 'memoryWear 已加载（' + VERSION + '）：细节先糊、结论后糊，l0 永不磨损');
})();