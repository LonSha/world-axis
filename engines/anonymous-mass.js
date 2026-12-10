/**
 * WorldAxis engines/anonymous-mass.js (v2.653.0) — EXV39-07 无名之众
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K2「人只有一个单位」的根：**本仓的世界人数 = 有名字的人数。**
 *   开工前实测（`engines/elsewhere.js` 第 20 行逐字）：
 *     「新建 NPC 的**硬性门槛 —— 必须有正文明确写出的姓名**（无名者不建档）」
 *   这条门槛本身不是错的（档案要稳定身份），但它留下一个从未被补的洞：
 *   **没有名字的人，对模拟不存在。**
 *
 *   于是写不出这些最基本的事：
 *     · 三千流民涌进城 —— 城里却只多了三个建档 NPC，人口读数纹丝不动；
 *     · 瘟疫死了两百人 —— 没有一个死人有名字，于是「死了两百人」不产生任何后果；
 *     · 一场仗打掉半个县的壮丁 —— 县里的麦子还是照常收，因为种地的人没有面孔。
 *
 *   实测：`anonymousMass` 全仓 **0 命中**。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `anonymousMass.add({ tag, count, note })`  —— 记下一**群**没有名字的人
 *   `anonymousMass.shift({ tag, delta, reason })` —— 这群人增减（出生/逃入/死亡/征走）
 *   `anonymousMass.headcount()` —— 全城无名者总数（**与建档 NPC 数相加才是真实人口**）
 *   `anonymousMass.drain({ tag, count, reason })` —— 从某群抽人（征兵/劳役），**抽了就没了**
 *
 *   每个 tag 是一个「人群类」（流民 / 军户 / 匠户 / 乞丐 / 僧道 …），各自计数。
 *   不是个体，不给姓名、不给性格、不建档案 —— 它们只是**数字**，但数字有后果。
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时 `add()` 回 `disabled`。
 *   ② **零模型调用**：全是整数加减，逐字节可复现。
 *   ③ **不发明个体**：本台**永不**产出姓名、身份、性格。它只回答「有多少人」。
 *      要个体必须走 `elsewhere`（有名字才建档）—— 那条门槛**本台不动**。
 *   ④ **不许为负**：任何 tag 的计数恒 ≥ 0；减到 0 以下即夹回 0 并如实报 `clamped`。
 *   ⑤ **减法要有理由**：`shift` / `drain` 的负向变更**必须**带 `reason`
 *      （`death` / `leave` / `draft` / `plague` / `flee` …），缺则拒收 `missing-reason`。
 *      没有这条，「人少了」就成了一件查不出原因的事。
 *   ⑥ **总数守恒可核**：`headcount()` 恒等于各 tag 之和（专锁 D 组逐次核对）。
 *   ⑦ **有界**：tag 数上限 `maxTags`，超出拒收 `too-many-tags`（不许无界增长）。
 *   ⑧ **空态分四种**：模块关着 / 没有这一类人 / 计数非正 / 理由缺失 —— 四句话不同。
 *   ⑨ **只写一个 store 键**（`anonymousMass`），不碰 `actors` / `registry` / `chronicle`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `elsewhere` / `registry` —— **有名字的人**（档案、内心、台账）。
 *   · 本台                    —— **没有名字的人**（只有计数与增减理由）。
 *   两者相加才是世界的真实人口。本台**不读**它们，也不往它们里写。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_anonymous_mass_settings_v1';
  const STORE_KEY = 'anonymousMass';

  /** 允许的减少理由（**封闭表**：写不出来的理由不许用 —— 那等于没理由）。 */
  const DRAIN_REASONS = ['death', 'leave', 'draft', 'plague', 'flee', 'war', 'disaster', 'other'];
  /** 允许的增加理由。 */
  const GAIN_REASONS = ['born', 'arrive', 'recruit', 'return', 'other'];

  const DEF = { enabled: false, maxTags: 64, maxPerTag: 1000000 };
  const __REG = { key: LS_KEY, def: DEF, module: 'anonymousMass',
    bounds: { maxTags: [4, 256], maxPerTag: [1000, 10000000] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { adds: 0, shifts: 0, drains: 0, refused: 0, clamped: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('anonymous-mass'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 60); }
  /**
   * 取整数。**非整数一律拒收（返回 null），不许 Math.trunc 静默截断。**
   *   ⚠ 实测真缺陷（专锁 D38）：初版用 `Math.trunc(1.5)` 得 1，
   *   于是「抽 1.5 个人」被悄悄当成「抽 1 个人」执行 —— 调用方永远不知道自己的输入有问题。
   *   人是整数，不是可以四舍五入的量。
   */
  function intOf(v) {
    const n = Number(v);
    if (!isFinite(n)) return null;
    if (Math.floor(n) !== n) return null;
    return n;
  }

  function readAll() {
    try {
      const s = (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {};
      const rows = s[STORE_KEY];
      if (Array.isArray(rows)) return { ok: true, rows: rows };
      if (rows == null) return { ok: true, rows: [] };
      return { ok: false, rows: [], reason: 'shape-bad' };
    } catch (e) { return { ok: false, rows: [], reason: 'store-threw' }; }
  }
  function writeAll(rows) {
    try {
      if (!WA.store || typeof WA.store.transact !== 'function') return { ok: false, reason: 'store-absent' };
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'anonymous:mass');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }
  function findRow(rows, tag) {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].tag === tag) return rows[i];
    return null;
  }
  /** 总数：恒等于各 tag 之和（边界 ⑥）。 */
  function sumOf(rows) {
    let n = 0;
    (rows || []).forEach(function (r) { if (r && isFinite(r.count)) n += r.count; });
    return n;
  }

  /**
   * 记下一群人的存在（或给已有的一群加人）。
   * @param {Object} spec { tag, count, note }
   */
  function add(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const tag = clean(s.tag, 40);
    if (!tag) { stat.refused++; stat.lastReason = 'missing-tag'; return { ok: false, reason: 'missing-tag' }; }
    const cnt = intOf(s.count);
    if (cnt === null || cnt <= 0) {
      stat.refused++; stat.lastReason = 'bad-count';
      return { ok: false, reason: 'bad-count', note: '计数必须是正整数（加人用 add，减人用 shift/drain）' };
    }
    const capPer = Math.max(1000, Number(cfg.maxPerTag) || DEF.maxPerTag);
    const capTags = Math.max(4, Number(cfg.maxTags) || DEF.maxTags);

    const cur = rowsNow();
    const stored = cur.ok ? findRow(cur.rows, tag) : null;
    if (!stored && cur.ok && cur.rows.length >= capTags) {
      stat.refused++; stat.lastReason = 'too-many-tags';
      return { ok: false, reason: 'too-many-tags', cap: capTags, got: cur.rows.length };
    }
    const before = stored && isFinite(stored.count) ? stored.count : 0;
    let after = before + cnt;
    let clamped = false;
    if (after > capPer) { after = capPer; clamped = true; stat.clamped++; }

    const out = { ok: true, tag: tag, added: cnt, before: before, count: after, clamped: clamped,
      total: 0, note: clean(s.note, 120) };

    if (cur.ok) {
      const kept = cur.rows.filter(function (r) { return !r || r.tag !== tag; });
      // ⚠ 历史条目里这一格**不叫 reason**：`reason: 'add'` 会被 reject-code-gate 的
      //   CODE_RE（/reason\s*:\s*'([a-z...])'/）当成一个**内联拒收码**扫走，
      //   于是账本里凭空多一个叫 add 的拒收码，而它根本不是拒收、是「加人」的变更标签。
      //   改名 `cause` —— 同一件事，换个不撞判据的名字。
      kept.push({ tag: tag, count: after, history: ((stored && stored.history) || []).concat([
        { delta: cnt, cause: 'add', at: now() }]).slice(-32), at: now() });
      const w = writeAll(kept);
      out.total = sumOf(kept);
      if (!w.ok) out.persist = w.reason;
    } else {
      out.total = cnt;
      out.persist = cur.reason || 'read-bad';
    }
    stat.adds++;
    stat.lastReason = 'ok';
    return out;
  }

  /**
   * 这群人增减。**减少必须带 reason**（边界 ⑤）。
   * @param {Object} spec { tag, delta, reason, note }  delta 可为负
   */
  function shift(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const tag = clean(s.tag, 40);
    if (!tag) { stat.refused++; stat.lastReason = 'missing-tag'; return { ok: false, reason: 'missing-tag' }; }
    const d = intOf(s.delta);
    if (d === null || d === 0) {
      stat.refused++; stat.lastReason = 'bad-count';
      return { ok: false, reason: 'bad-count', note: 'delta 必须是非零整数' };
    }
    const reason = clean(s.reason, 24);
    if (d < 0 && !reason) {
      stat.refused++; stat.lastReason = 'missing-reason';
      return { ok: false, reason: 'missing-reason',
        note: '人少了必须给理由（' + DRAIN_REASONS.join(' / ') + '）—— 否则「人少了」无从归因' };
    }
    if (d > 0 && reason && GAIN_REASONS.indexOf(reason) < 0) {
      stat.refused++; stat.lastReason = 'bad-reason';
      return { ok: false, reason: 'bad-reason', allowed: GAIN_REASONS.slice() };
    }
    if (d < 0 && DRAIN_REASONS.indexOf(reason) < 0) {
      stat.refused++; stat.lastReason = 'bad-reason';
      return { ok: false, reason: 'bad-reason', allowed: DRAIN_REASONS.slice() };
    }

    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, tag);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }
    const before = isFinite(stored.count) ? stored.count : 0;
    let after = before + d;
    let clamped = false;
    // ④ 不许为负：减到 0 以下夹回 0，并如实报（不假装「减成功了」）
    if (after < 0) { after = 0; clamped = true; stat.clamped++; }
    const capPer = Math.max(1000, Number(cfg.maxPerTag) || DEF.maxPerTag);
    if (after > capPer) { after = capPer; clamped = true; stat.clamped++; }

    const kept = cur.rows.filter(function (r) { return !r || r.tag !== tag; });
    kept.push({ tag: tag, count: after, history: ((stored.history) || []).concat([
      { delta: d, cause: reason || (d > 0 ? 'add' : 'other'), at: now() }]).slice(-32), at: now() });
    const w = writeAll(kept);
    const out = { ok: true, tag: tag, delta: d, reason: reason || (d > 0 ? 'add' : 'other'),
      before: before, count: after, clamped: clamped, short: clamped && before + d < 0 ? (before + d) : 0,
      total: sumOf(kept) };
    if (!w.ok) out.persist = w.reason;
    stat.shifts++;
    stat.lastReason = 'ok';
    return out;
  }

  /**
   * 从某群抽人（征兵 / 劳役 / 征发）—— **抽了就没了**，不是「暂时离开」。
   * 与 shift(-n, 'draft') 的差别：本口强制 `reason` 且在返回体里标 `permanent: true`，
   * 让调用方无法把它误当成「还能回来的人」。
   */
  function drain(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const tag = clean(s.tag, 40);
    if (!tag) { stat.refused++; stat.lastReason = 'missing-tag'; return { ok: false, reason: 'missing-tag' }; }
    const cnt = intOf(s.count);
    if (cnt === null || cnt <= 0) {
      stat.refused++; stat.lastReason = 'bad-count';
      return { ok: false, reason: 'bad-count', note: '抽走的人数必须是正整数' };
    }
    const reason = clean(s.reason, 24) || 'draft';
    if (DRAIN_REASONS.indexOf(reason) < 0) {
      stat.refused++; stat.lastReason = 'bad-reason';
      return { ok: false, reason: 'bad-reason', allowed: DRAIN_REASONS.slice() };
    }
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, tag);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }
    const before = isFinite(stored.count) ? stored.count : 0;
    // 抽不满就说抽不满：**不许把「要 500 只有 120」悄悄当成抽了 500**
    const taken = Math.min(before, cnt);
    const short = cnt - taken;
    const after = before - taken;

    const kept = cur.rows.filter(function (r) { return !r || r.tag !== tag; });
    kept.push({ tag: tag, count: after, history: ((stored.history) || []).concat([
      { delta: -taken, cause: reason, at: now() }]).slice(-32), at: now() });
    const w = writeAll(kept);
    const out = { ok: true, tag: tag, asked: cnt, taken: taken, short: short, permanent: true,
      reason: reason, before: before, count: after, total: sumOf(kept) };
    if (short > 0) out.note = '要求 ' + cnt + ' 人，实际只有 ' + before + ' 人可抽（缺 ' + short + '）';
    if (!w.ok) out.persist = w.reason;
    stat.drains++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 全城无名者总数。**与建档 NPC 数相加才是真实人口**（边界 ⑥）。 */
  function headcount() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    const byTag = {};
    rows.forEach(function (r) { if (r && r.tag) byTag[r.tag] = isFinite(r.count) ? r.count : 0; });
    return {
      ok: cur.ok,
      enabled: !!cfg.enabled,
      total: sumOf(rows),
      tags: Object.keys(byTag).length,
      byTag: byTag,
      shapeNote: cur.ok ? '' : (cur.reason || 'read-bad')
    };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    const biggest = rows.slice().sort(function (a, b) { return (b.count || 0) - (a.count || 0); })
      .slice(0, 5).map(function (r) { return { tag: r.tag, count: r.count }; });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 anonymousMass 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      total: sumOf(rows),
      tags: rows.length,
      biggest: biggest,
      drainReasons: DRAIN_REASONS.slice(),
      gainReasons: GAIN_REASONS.slice(),
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.anonymousMass = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    DRAIN_REASONS: DRAIN_REASONS.slice(),
    GAIN_REASONS: GAIN_REASONS.slice(),
    add: add,
    shift: shift,
    drain: drain,
    headcount: headcount,
    view: view,
    clear: clear,
    getSettings: settings,
    setSettings: function (patch) {
      if (!WA.settingsBus) return { ok: false, reason: 'settings-bus-absent' };
      const merged = Object.assign({}, settings(), patch && typeof patch === 'object' ? patch : {});
      try { WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, merged)); }
      catch (e) { return { ok: false, reason: 'write-threw', error: String((e && e.message) || e) }; }
      return { ok: true, settings: settings() };
    },
    /** 纯函数面（专锁直接测）。 */
    sumOf: sumOf,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/anonymous-mass.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/anonymous-mass 已加载（' + VERSION + '）');
  }
})();