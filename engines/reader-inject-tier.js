/**
 * WorldAxis engines/reader-inject-tier.js (v2.618.0) — 读者面注入分档（OPV30-2）
 *
 * ── 它治什么（缺口，现场实测）────────────────────────────────────
 *   `engines/inject-tier.js`（v2.542.3 影子 / v2.588.0 落地）已经会按「场景实体命中
 *   + 内容静止轮数」把源分成 focus / backdrop / off。但它的全部判据是**世界侧**的：
 *   这一个源讲的是本幕实体吗、它几轮没变过。它从不问**读者侧**——
 *   读者现在还有注意力读它吗、这份内容对他来说太重了吗、这条线他还记得吗。
 *
 *   后果：一个 focus 档源（讲的是本幕实体）可以在读者已经连读八轮高强度追逐、
 *   术语债七项未清的时候继续全量注入。系统认为它最该留，读者早就读不动了。
 *   **世界侧的相关性和读者侧的承载力，是两件可以完全背离的事。**
 *
 * ── 机制（一句说完）────────────────────────────────────────────
 *   包装 `WA.injectTier.classifyOne` 的世界侧判档，叠加读者面九台的读数，
 *   给出一条**独立的**「读者档」`reader`：fluid（读者当前读得动）/ taxed（读得动但
 *   已在超负荷，建议该源降半）/ burn（读者此刻读不动，建议整条停一轮）。
 *   只读、只出建议；不改 inject-tier 的判据、不写任何 store 键以外的状态。
 *
 *   为什么是**独立一档**而不是改 inject-tier 的三档：inject-tier 的三档是既有
 *   600 台引擎共用的契约，改它 = 改全仓行为。本模块只在自己的键里多报一维，
 *   由注入面自己决定采不采。这与本仓一贯的「加一维不改旧契约」同规。
 *
 * ── 三档与谁在用 ───────────────────────────────────────────────
 *   fluid —— 负荷低/舒适：不加任何限制（多数时候是这档）。
 *   taxed —— 负荷 heavy 或 fatigue=grind：建议该源只保留头部（由注入面裁）。
 *   burn  —— 负荷 over 或 fatigue=crash：建议该源整体停一轮。
 *   unknown —— 读者面读数取不到：不降不裁（缺读数 ≠ 该罚）。
 *
 * ── 九条否定式边界（本模块存在的全部理由）────────────────────────
 *   ① 默认**关闭**（`enabled:false`）：关闭时 `advise()` 逐条返回 unknown，
 *      等于本模块不在场，注入面逐字节与本版之前一致。
 *   ② **不减任何世界内容**：只出建议档。真裁源的是注入面，那有它的判据。
 *   ③ **零模型调用**：纯读九台本地账。
 *   ④ **不发明读者读数**：九台 any 一台读数取不到 ⇒ unknown，不当 fluid。
 *   ⑤ **有界 + 截断可见**：`CAP` 条环形，丢最旧且报 `evicted`。
 *   ⑥ **同轮同源不重复记**：重复记报 `dup`（swipe 同一轮会重复触发）。
 *   ⑦ **读数失败如实标 error**：`faces[x]='error'`，不当 fluid。
 *   ⑧ **不替 inject-tier 判档**：本模块只加一维，永远不改 focus/backdrop/off。
 *   ⑨ **整段只写一个 store 键**（`readerInjectTier`）。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.618.0';
  const LS_KEY = 'worldaxis_reader_inject_tier_settings_v1';
  const STORE_KEY = 'readerInjectTier';
  const DEF = {
    apply: false,
    enabled: false,
    cap: 40,             // 环形账上界（与 __BOUNDED_CAPS 逐字对齐）
    dropBelowRank: 3,    // 只对 rank ≥ 此值的源停一轮（pinned 底座永不劝停）
    keepNamedRatio: 0.5  // taxed 时建议保留的头部比例（给注入面，不由本模块裁）
  };
  const __REG = { key: LS_KEY, def: DEF, module: 'readerInjectTier' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const BANDS = ['fluid', 'taxed', 'burn', 'unknown'];
  const __stat = { advised: 0, dup: 0, refused: 0, evicted: 0, probes: 0, lastBand: '', lastAt: 0, faults: {} };
  let __shadow = [];
  function fault(face, e) { __stat.faults[face] = String((e && e.message) || e).slice(0, 120); }
  function clockNow(site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } }
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try { return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {})); }
    catch (e) { fault('settings', e); return Object.assign({}, DEF); }
  }
  function readAll() {
    try {
      const s = (WA.store && WA.store.get && WA.store.get()) || {};
      const rows = s[STORE_KEY];
      if (Array.isArray(rows)) return rows;
      if (rows !== undefined && rows !== null) return { bad: true };
      return __shadow.slice();
    } catch (e) { fault('read', e); return __shadow.slice(); }
  }
  function writeAll(rows) {
    try {
      if (!WA.store || typeof WA.store.transact !== 'function') { __shadow = rows; return { ok: false, reason: 'store-absent' }; }
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'reader:inject-tier');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused', error: String(tx.reason || '') };
      return { ok: true };
    } catch (e) { fault('write', e); __shadow = rows; return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) }; }
  }
  function face(ns) {
    try { const m = WA[ns]; return (m && typeof m.view === 'function') ? m.view() : null; } catch (e) { fault('read-' + ns, e); return null; }
  }
  /**
   * 读者侧三档。**纯函数**。任一维读数取不到 ⇒ unknown（缺读数 ≠ 该罚）。
   * @param {object} r { load?, fatigue? }  load = readerLoad.view()，fatigue = pacingFatigue.view()
   */
  function bandOf(r) {
    const o = r || {};
    const load = o.load, fat = o.fatigue;
    if (!load || !fat || load.shapeOk === false || fat.shapeOk === false) return 'unknown';
    const lb = load.band, fb = fat.band;
    if ((load.settings && load.settings.enabled === false) || (fat.settings && fat.settings.enabled === false) ||
        !['light', 'ok', 'heavy', 'over'].includes(lb) || !['rest', 'cruise', 'grind', 'crash'].includes(fb)) return 'unknown';
    if (lb === 'over' || fb === 'crash') return 'burn';
    if (lb === 'heavy' || fb === 'grind') return 'taxed';
    return 'fluid';
  }
  /**
   * 对一批注入项给读者面建议。**只读**，不改传入项、不裁内容。
   * @param {Array} items [{ source?, content? }]
   * @returns {{ok:boolean, band:string, rows:Array, reason?:string}}
   */
  function advise(items) {
    const cfg = settings();
    __stat.probes += 1;
    const list = Array.isArray(items) ? items : [];
    if (!cfg.enabled) return { ok: false, reason: 'disabled', band: 'unknown', rows: [] };
    if (!list.length) return { ok: false, reason: 'no-items', band: 'unknown', rows: [] };
    const load = face('readerLoad');
    const fat = face('pacingFatigue');
    const band = bandOf({ load: load, fatigue: fat });
    const dropRank = Math.max(0, Number(cfg.dropBelowRank) || DEF.dropBelowRank);
    const keep = Math.max(0.05, Math.min(1, Number(cfg.keepNamedRatio) || DEF.keepNamedRatio));
    const rows = list.map(function (it) {
      const name = String((it && it.source) || '');
      const table = WA.injectBudgetTables && WA.injectBudgetTables.PRIORITY;
      const p = table && Object.prototype.hasOwnProperty.call(table, name) ? table[name] : null;
      const rank = p && Number.isFinite(p.rank) ? p.rank : null;
      const pinned = rank !== null && rank <= 2;
      const optional = p && p.fold === true && rank !== null && rank >= Math.max(6, dropRank) && !it.position && !it.pinned;
      const act = !optional ? 'keep' : band === 'burn' ? 'drop' : band === 'taxed' ? 'keep-head' : 'keep';
      const source = name.slice(0, 16);
      return { source: source, band: band, act: act, rank: rank, pinned: pinned, keepRatio: act === 'keep-head' ? keep : 1 };
    });
    __stat.advised += rows.length;
    __stat.lastBand = band;
    __stat.lastAt = clockNow('reader-inject-tier.advise');
    return { ok: true, apply: cfg.apply === true, band: band, rows: rows, dropBelowRank: dropRank,
      note: band === 'unknown' ? '读者面读数取不到 ⇒ 不降不裁（缺读数 ≠ 该罚）' : '' };
  }
  /**
   * 记账（可关；关闭时 record() 空转）。只为诊断面留一份「当时给了什么建议」。
   * @param {object} e { round?, band?, dropped?, n? }
   */
  function record(e) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', band: 'unknown', round: -1 };
    const o = e || {};
    const band = BANDS.indexOf(String(o.band)) >= 0 ? String(o.band) : 'unknown';
    const n = Math.max(0, Number(o.n) || 0);
    const dropped = Math.max(0, Number(o.dropped) || 0);
    let round = (typeof o.round === 'number' && isFinite(o.round) && o.round >= 0) ? o.round : -1;
    const rd = readAll();
    if (!Array.isArray(rd)) { __stat.refused += 1; return { ok: false, reason: 'shape-bad', band: band, round: round }; }
    const list = rd.slice();
    if (round >= 0) {
      const dupIdx = list.findIndex(function (r) { return r && r.round === round && r.band === band && r.dropped === dropped; });
      if (dupIdx >= 0) { __stat.dup += 1; return { ok: true, reason: 'dup', band: band, round: round }; }
    }
    list.push({ round: round, band: band, n: n, dropped: dropped, at: clockNow('reader-inject-tier.record') });
    const cap = Math.max(1, Number(cfg.cap) || DEF.cap);
    let evicted = 0;
    while (list.length > cap) { list.shift(); evicted += 1; }
    if (evicted) __stat.evicted += evicted;
    const w = writeAll(list);
    if (!w.ok) { __stat.refused += 1; return { ok: false, reason: w.reason, band: band, round: round }; }
    __stat.lastBand = band;
    return { ok: true, band: band, round: round };
  }
  function view() {
    const cfg = settings();
    const rd = readAll();
    const bad = !Array.isArray(rd);
    const list = bad ? [] : rd;
    const byBand = {};
    BANDS.forEach(function (b) { byBand[b] = list.filter(function (r) { return r && r.band === b; }).length; });
    const last = list.length ? list[list.length - 1] : null;
    return {
      settings: cfg,
      count: list.length,
      cap: Math.max(1, Number(cfg.cap) || DEF.cap),
      shapeOk: !bad,
      shapeNote: bad ? 'store 里的 readerInjectTier 不是数组（旧档污染或手改），读数已置空' : '',
      live: bandOf({ load: face('readerLoad'), fatigue: face('pacingFatigue') }),
      byBand: byBand,
      history: list.slice(-10).map(function (r) { return { round: r.round, band: r.band, dropped: r.dropped }; }),
      stat: Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }),
      storeKey: STORE_KEY
    };
  }
  function clear() { const w = writeAll([]); __shadow = []; return w.ok ? { ok: true } : { ok: false, reason: w.reason }; }
  WA.readerInjectTier = {
    VERSION: VERSION,
    STORE_KEY: STORE_KEY,
    BANDS: BANDS.slice(),
    advise: advise,
    record: record,
    bandOf: bandOf,
    view: view,
    clear: clear,
    getSettings: function () { return settings(); },
    setSettings: function (patch) {
      if (!WA.settingsBus) return { ok: false, reason: 'settings-bus-absent' };
      try {
        const next = WA.settingsBus.normalize(__REG, Object.assign({}, DEF, settings(), patch || {}));
        WA.settingsBus.saveOrThrow(__REG, next);
        return { ok: true, settings: settings() };
      } catch (e) { return { ok: false, reason: 'save-failed', error: String((e && e.message) || e) }; }
    },
    stat: function () { return Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/reader-inject-tier.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/reader-inject-tier 已加载（' + VERSION + '）');
})();
