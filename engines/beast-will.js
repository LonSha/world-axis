/**
 * WorldAxis engines/beast-will.js (v2.647.0) — EXV37-03 兽契反噬
 *
 * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
 *   `beast-bond.js`（v2.68.0）只有两个字段在手：**驯服度**与**忠诚度**，加一条红线分段
 *   （死忠 / 信赖 / 勉强 / 危险）。它能答「这头兽忠于你到什么程度」，
 *   但它**没有任何一处接受一条指令**——实测 `grep -n 'order\|command\|obey' engines/beast-bond.js`
 *   零命中：喂、驯、涨忠诚都有，**「它到底听不听」一个字都没有**。
 *
 *   后果三条，都能在正文里看见：
 *     ① **忠诚 5 的兽和忠诚 100 的兽一样听话** —— 因为根本没人在问它听不听；
 *     ② **饥饿与恐惧不影响任何结果** —— 它们只是两个会显示的数字；
 *     ③ **「照做了，但不是你要的那个」这种最好看的失败形态根本不存在** ——
 *        只有「做」与「不做」两档，而真实的兽最常见的恰恰是**听错了**。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `order(spec)` 拿**三源**（忠诚 / 饥饿 / 恐惧，各自 0..100）算一个分：
 *     `score = 忠诚 − 饥饿 − 恐惧`
 *   三档裁决，**边界写死、可复算**：`score ≥ 60 ⇒ obey`；`score < 20 ⇒ refuse`；
 *   中间一律 `misread`（照做了，但不是你要的那个）。
 *   `refuse` 按**最高的那一源**决定反噬形态：饿 ⇒ 噬主、惧 ⇒ 逃、不忠 ⇒ 卧地不动。
 *   `misread` 会用一张固定的偏读表把指令换成**另一个动作**，并如实报出「它理解成了什么」。
 *   三源缺省时回头读 `beastBond.read(beast)`（真的读它，不替它编）。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   ① **不写 `beast-bond` 的任何字段**：忠诚/驯服一个字都不动（那台是量值账，本台是裁决账）。
 *   ② **不掷骰**：三档由 score 唯一决定，同样三源永远同样裁决（锁里有幂等判据）。
 *   ③ **misread 的结果必须与指令不同**：相同就等于「读了个寂寞」，锁里逐字比。
 *   ④ 三源全部越界时不许静默截断成 0/100 —— 越界即 `bad-value` 拒收。
 *   ⑤ 拒收码只用 disabled / missing-fields / bad-value / missing / no-rule。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return null; } };
  const LS_KEY = 'worldaxis_beast_will_settings_v1';
  const DEF = { enabled: true, maxLog: 200 };
  const __REG = { key: LS_KEY, def: DEF, module: 'beastWill', bounds: { maxLog: [8, 200] } };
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
  /** 三档边界：写死在这里（锁里逐字复算）—— 改边界必须同时改锁，不许悄悄调。 */
  const OBEY_AT = 60;
  const REFUSE_BELOW = 20;
  /** 偏读表：动词 → 「它理解成的另一个动作」。表外一律走 ask-closest 兜底（永不复述原句）。 */
  const MISREAD = [
    ['追', '守'], ['咬', '叼'], ['扑', '退'], ['叼回', '吞下'], ['守', '跟'],
    ['回', '绕'], ['叫', '低鸣'], ['冲', '伏'], ['找', '闻'], ['带回', '就地吃']
  ];
  const stat = { orders: 0, obey: 0, refuse: 0, misread: 0, refused: 0, lastReason: '' };
  function str(v) { return String(v == null ? '' : v).trim(); }
  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : null; }
  function noteFault(reason) { stat.refused++; stat.lastReason = reason; }
  function clean(v, max) { return WA.inputGuard && WA.inputGuard.text ? WA.inputGuard.text(v, max || 60) : str(v).slice(0, max || 60); }
  function state() { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }
  function items() {
    const m = state().beastWill;
    return (m && m.items && typeof m.items === 'object' && !Array.isArray(m.items)) ? m.items : {};
  }
  function boxOf(draft) {
    draft.beastWill = draft.beastWill && typeof draft.beastWill === 'object' && !Array.isArray(draft.beastWill)
      ? draft.beastWill : { items: {}, _stats: { calls: 0 } };
    draft.beastWill.items = draft.beastWill.items && typeof draft.beastWill.items === 'object' && !Array.isArray(draft.beastWill.items)
      ? draft.beastWill.items : {};
    draft.beastWill._stats = draft.beastWill._stats || { calls: 0 };
    draft.beastWill._stats.calls = (draft.beastWill._stats.calls || 0) + 1;
    return draft.beastWill;
  }
  function inRange(v) { const n = num(v); return n !== null && n >= 0 && n <= 100; }
  /** 三档裁决：**纯算术**，无随机、无暗表。 */
  function verdictOf(loyalty, hunger, fear) {
    const score = loyalty - hunger - fear;
    if (score >= OBEY_AT) return { verdict: 'obey', score: score };
    if (score < REFUSE_BELOW) return { verdict: 'refuse', score: score };
    return { verdict: 'misread', score: score };
  }
  /** 反噬形态：按**最高的那一源**定（同高时按 饥饿 > 恐惧 > 不忠 的固定次序，不许并列）。 */
  function backlashOf(loyalty, hunger, fear) {
    const worst = Math.max(hunger, fear, 100 - loyalty);
    if (worst === hunger) return { kind: 'bite', text: hungryText() };
    if (worst === fear) return { kind: 'flee', text: '它夹着尾巴退开了，谁叫都不回' };
    return { kind: 'freeze', text: '它伏在原地，眼皮都不抬一下' };
  }
  function hungryText() { return '它低吼着龇牙，那一口冲的是你' ; }
  /** 偏读：把指令换成一个**确实不同**的动作，并说明白它理解成了什么。 */
  function misreadOf(cmd) {
    for (let i = 0; i < MISREAD.length; i++) {
      const pair = MISREAD[i];
      if (cmd.indexOf(pair[0]) >= 0) {
        const swapped = cmd.split(pair[0]).join(pair[1]);
        if (swapped !== cmd) return { actual: swapped, why: '把「' + pair[0] + '」听成了「' + pair[1] + '」' };
      }
    }
    // 表外兜底：**不许把原句抄回来**（抄回来等于「misread 与 obey 同形」）。
    return { actual: '先做最省力的那一步（' + cmd + '）', why: '它只听懂了半句，剩下按习惯补的' };
  }
  /**
   * 下一条指令。`loyalty` / `hunger` / `fear` 可缺——缺了就去读 beast-bond 的忠诚度，
   * 饥饿/恐惧缺省按 0（**缺省不是"中等"，是"没有被报出的压力"**，这点写在返回里）。
   */
  function order(spec) {
    const cfg = settings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const beast = clean(s.beast, 40);
    const cmd = clean(s.cmd, 80);
    if (!beast) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields', hint: '哪一头兽？' }; }
    if (!cmd) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields', hint: '下的什么令？' }; }
    let loyalty = num(s.loyalty), hunger = num(s.hunger) == null ? 0 : num(s.hunger), fear = num(s.fear) == null ? 0 : num(s.fear);
    let source = 'given';
    if (loyalty === null) {
      const b = WA.beastBond && typeof WA.beastBond.read === 'function' ? WA.beastBond.read(beast) : null;
      if (!b || b.ok !== true) { noteFault('missing'); return { ok: false, reason: 'missing', beast: beast,
        hint: '没给忠诚度，且 beast-bond 里查不到这一头 —— 不替你现编一个忠诚' }; }
      loyalty = num(b.loyalty);
      if (loyalty === null) { noteFault('missing'); return { ok: false, reason: 'missing', beast: beast }; }
      source = 'beastBond';
    }
    if (!inRange(loyalty)) { noteFault('bad-value'); return { ok: false, reason: 'bad-value', axis: 'loyalty' }; }
    if (!inRange(hunger)) { noteFault('bad-value'); return { ok: false, reason: 'bad-value', axis: 'hunger' }; }
    if (!inRange(fear)) { noteFault('bad-value'); return { ok: false, reason: 'bad-value', axis: 'fear' }; }
    const v = verdictOf(loyalty, hunger, fear);
    const at = num(s.day) !== null ? num(s.day) : (clockNow('beastWill') || 0);
    const row = { beast: beast, cmd: cmd, loyalty: loyalty, hunger: hunger, fear: fear,
      verdict: v.verdict, score: v.score, source: source, at: at,
      actual: null, backlash: null, why: '' };
    if (v.verdict === 'misread') {
      const m = misreadOf(cmd);
      row.actual = m.actual; row.why = m.why;
    } else if (v.verdict === 'refuse') {
      const bb = backlashOf(loyalty, hunger, fear);
      row.backlash = bb.kind; row.why = bb.text;
    } else {
      row.why = '照做了';
    }
    let out = null;
    WA.store.transact(function (draft) {
      const box = boxOf(draft);
      const log = box.items[beast] && Array.isArray(box.items[beast].log) ? box.items[beast].log : [];
      log.push(Object.assign({}, row));
      box.items[beast] = { beast: beast, last: row, log: log };
      const cap = Math.max(8, Math.min(200, Math.floor(Number(cfg.maxLog)) || DEF.maxLog));
      if (log.length > cap) box.items[beast].log = log.slice(-cap);
      const keys = Object.keys(box.items);
      if (keys.length > 60 && WA.evict) WA.evict.object(box.items, 'beastWill.items', keys, 60);
      out = { ok: true, beast: beast, cmd: cmd, verdict: row.verdict, score: row.score,
        actual: row.actual, backlash: row.backlash, why: row.why,
        sources: { loyalty: loyalty, hunger: hunger, fear: fear, from: source } };
    }, 'beastWill:order');
    if (out && out.ok) {
      stat.orders++;
      if (out.verdict === 'obey') stat.obey++;
      else if (out.verdict === 'refuse') stat.refuse++;
      else stat.misread++;
      stat.lastReason = out.verdict;
    } else if (out) noteFault(out.reason);
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** 只读：某头兽最近一次裁决与它的历史。 */
  function read(spec) {
    const s = spec && typeof spec === 'object' ? spec : {};
    const beast = clean(s.beast, 40);
    if (!beast) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    const row = items()[beast];
    if (!row) { noteFault('missing'); return { ok: false, reason: 'missing', beast: beast }; }
    return { ok: true, beast: beast, last: row.last ? Object.assign({}, row.last) : null,
      count: (row.log || []).length, recent: (row.log || []).slice(-5) };
  }
  /** 全量读口：给玩家面「差遣」用。 */
  function view() {
    const box = items();
    const rows = Object.keys(box).map(function (k) {
      const r = box[k];
      const last = r && r.last ? r.last : null;
      return { beast: r.beast, verdict: last ? last.verdict : null, score: last ? last.score : null,
        cmd: last ? last.cmd : null, actual: last ? last.actual : null, why: last ? last.why : null,
        count: (r.log || []).length, at: last ? last.at : null };
    });
    return { ok: true, count: rows.length, rows: rows, obeyAt: OBEY_AT, refuseBelow: REFUSE_BELOW };
  }
  function statView() { return Object.assign({ beasts: Object.keys(items()).length, obeyAt: OBEY_AT, refuseBelow: REFUSE_BELOW }, stat); }
  WA.beastWill = {
    OBEY_AT: OBEY_AT, REFUSE_BELOW: REFUSE_BELOW, MISREAD: MISREAD.map(function (p) { return p.slice(); }),
    order: order, read: read, view: view, stat: statView,
    setSettings: saveSettings, getSettings: settings
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/beast-will.js', { kind: 'engine', ver: '2.647.0' });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/beast-will 已加载（2.647.0）');
})();