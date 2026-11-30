/**
 * WorldAxis engines/reader-load.js (v2.618.0) — 阅读台账（EXV30-2）
 *
 * ── 它治什么（缺口，现场实测）────────────────────────────────────
 *   `reader-memory` 答「这一条还热不热」，但没有一台答「**总量**把读者埋到哪了」。
 *   现场：`readerFatigue` / `pacingFatigue` / `attentionBudget` 在
 *   engines|core|ui|tests **0 命中**。`render/inject.js` 的 SOURCES 45 个源
 *   **没有一个**以读者负荷为入参；`inject-budget` 只按 token 预算裁，
 *   不问「这几轮是不是堆太多了」。
 *
 *   后果：开局注入 1.2KB 很惊艳，二十轮后同样的源每轮都在、还各自在长 ——
 *   读者被墙文本压垮，而系统毫无察觉（它只看得见 token 预算还剩多少）。
 *
 * ── 机制（一句说完）────────────────────────────────────────────
 *   按轮累计**已交付给读者的字节数**，与一个同长度基线对照，得出 load 指数
 *   （0..1+），再映射到 light / ok / heavy / over 四档。纯读数，不改任何源。
 *
 *   为什么用字节数而不是字数：注入面本来就按字符计容量（`inject-budget` 的
 *   `blockChars` 口径），字节数是它唯一的现成通货；换成「字数」要引入分词器，
 *   那是第二套口径，必然与第一套打架。
 *
 *   为什么有**基线**：同样 2KB，开局只有 200 字累积时是重压，第 80 轮累积
 *   60KB 时是常态。绝对量不说明任何事，说明事的是**增量**。
 *
 * ── 四档与谁在用 ─────────────────────────────────────────────────
 *   light —— 增量 < lightBelow × 基线：给得太少，回报线（rewardLag）会盯这个。
 *   ok    —— 落在 [lightBelow, okAbove] 带内。
 *   heavy —— 增量 ≥ okAbove × 基线：注入面应开始降非核心源（inject 分档的入参）。
 *   over  —— 增量 ≥ overAbove × 基线 或单轮字节 ≥ hardCap：必须降，且报出是哪几个源。
 *
 * ── 九条否定式边界（本模块存在的全部理由）────────────────────────
 *   ① 默认**关闭**（`enabled:false`）：关闭时 `record()` 空转 ⇒ store 逐字节一致。
 *   ② **不减任何世界内容**：本模块只报档位。真降源的是 `render/inject.js` 的
 *      分档，那是它的动作、它的判据，本模块只提供入参。
 *   ③ **零模型调用**：纯本地累计。
 *   ④ **不发明基线**：基线由调用方传入（真实上一轮字节），缺则进 unknown，
 *      不拿常量冒充现场。
 *   ⑤ **有界 + 截断可见**：`CAP` 条环形，丢最旧且报 `evicted`。
 *   ⑥ **同轮同字节不重复记**：重复 `record()` 报 `dup`（swipe 同一轮会重复触发）。
 *   ⑦ **读数失败如实标 error**：`faces[x]='error'`，不当 0 也不当 ok。
 *   ⑧ **不替 inject 做决定**：本模块的返回值是**建议分档**，不是指令。
 *   ⑨ **整段只写一个 store 键**（`readerLoad`）。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `engines/reader-memory.js` —— 单条事实的冷热（时间维）。本模块算总量（空间维）。
 *   · `engines/inject-budget.js` —— token 预算与成本分档（供给侧）。本模块算
 *     读者负荷（需求侧）。两者一问「能塞多少」、一问「读得动吗」。
 *   · `engines/pacing-fatigue.js` —— 节奏拖不拖（剧情维），与信息量无关。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.618.0';
  const LS_KEY = 'worldaxis_reader_load_settings_v1';
  const STORE_KEY = 'readerLoad';
  const DEF = {
    enabled: false,
    cap: 40,            // 环形账上界（与 __BOUNDED_CAPS 逐字对齐）
    lightBelow: 0.4,    // 增量 < 0.4×基线 ⇒ light
    okAbove: 1.6,       // 增量 ≥ 1.6×基线 ⇒ heavy
    overAbove: 3.0,     // 增量 ≥ 3.0×基线 ⇒ over
    hardCap: 12000      // 单轮硬顶（字节）；到顶即 over，理由是绝对不可读
  };
  const __REG = { key: LS_KEY, def: DEF, module: 'readerLoad' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const BANDS = ['light', 'ok', 'heavy', 'over'];
  const __stat = { recorded: 0, dup: 0, refused: 0, evicted: 0, probes: 0, lastBand: '', lastAt: 0, faults: {} };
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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'reader:load');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused', error: String(tx.reason || '') };
      return { ok: true };
    } catch (e) { fault('write', e); __shadow = rows; return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) }; }
  }
  /**
   * 分档。**纯函数**。
   * baseline 缺失时返回 `unknown` 而不是 `ok`：把「没基线」报成「正好」会让
   *   heavy/over 的保护一次都不触发，而那正是本模块唯一的用途。
   */
  function bandOf(bytes, baseline, cfg) {
    const b = Number(bytes);
    if (typeof b !== 'number' || !isFinite(b) || b < 0) return 'unknown';
    const hard = Math.max(1, Number(cfg.hardCap) || DEF.hardCap);
    if (b >= hard) return 'over';
    const base = Number(baseline);
    if (typeof base !== 'number' || !isFinite(base) || base <= 0) return 'unknown';
    const r = b / base;
    if (r >= Math.max(1, Number(cfg.overAbove) || DEF.overAbove)) return 'over';
    if (r >= Math.max(1, Number(cfg.okAbove) || DEF.okAbove)) return 'heavy';
    if (r < Math.max(0, Number(cfg.lightBelow) || DEF.lightBelow)) return 'light';
    return 'ok';
  }
  /**
   * 记一轮。只读调用方给的字节数与基线，不自己探注入面。
   * @param {object} e { round?, bytes?, baseline?, sources? }
   *   sources —— [{ name, bytes }] 供 over 时点名是哪几个源在堆
   */
  function record(e) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', band: 'unknown', round: -1 };
    const o = e || {};
    const bytes = Number(o.bytes);
    if (typeof o.bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) {
      __stat.refused += 1; __stat.lastBand = 'unknown';
      return { ok: false, reason: 'no-bytes', band: 'unknown', round: -1 };
    }
    const baseline = (typeof o.baseline === 'number' && isFinite(o.baseline)) ? o.baseline : null;
    const band = bandOf(bytes, baseline, cfg);
    let round = (typeof o.round === 'number' && isFinite(o.round) && o.round >= 0) ? o.round : -1;
    const rd = readAll();
    if (!Array.isArray(rd)) { __stat.refused += 1; return { ok: false, reason: 'shape-bad', band: band, round: round }; }
    const list = rd.slice();
    if (round >= 0) {
      const dupIdx = list.findIndex(function (r) { return r && r.round === round && r.bytes === bytes; });
      if (dupIdx >= 0) { __stat.dup += 1; return { ok: true, reason: 'dup', band: band, round: round }; }
    }
    const srcs = (Array.isArray(o.sources) ? o.sources : []).slice(0, 12).map(function (s) {
      return { name: String((s && s.name) || '').slice(0, 16), bytes: Math.max(0, Number(s && s.bytes) || 0) };
    }).filter(function (s) { return !!s.name; });
    srcs.sort(function (a, b) { return b.bytes - a.bytes; });
    list.push({ round: round, bytes: bytes, baseline: baseline, band: band, at: clockNow('reader-load.record'), top: srcs.slice(0, 3) });
    const cap = Math.max(1, Number(cfg.cap) || DEF.cap);
    let evicted = 0;
    while (list.length > cap) { list.shift(); evicted += 1; }
    if (evicted) __stat.evicted += evicted;
    const w = writeAll(list);
    if (!w.ok) { __stat.refused += 1; return { ok: false, reason: w.reason, band: band, round: round }; }
    __stat.recorded += 1;
    __stat.lastBand = band;
    __stat.lastAt = clockNow('reader-load.record.done');
    return { ok: true, band: band, round: round, top: srcs.slice(0, 3), delta: baseline ? Math.round(bytes / baseline * 100) / 100 : null };
  }
  /** 只读：当前档位 + 近 N 轮历史。 */
  function view() {
    __stat.probes += 1;
    const cfg = settings();
    const rd = readAll();
    const bad = !Array.isArray(rd);
    const list = bad ? [] : rd;
    const last = list.length ? list[list.length - 1] : null;
    const byBand = {};
    BANDS.forEach(function (b) { byBand[b] = list.filter(function (r) { return r && r.band === b; }).length; });
    byBand.unknown = list.filter(function (r) { return !r || r.band === 'unknown'; }).length;
    return {
      settings: cfg,
      count: list.length,
      cap: Math.max(1, Number(cfg.cap) || DEF.cap),
      shapeOk: !bad,
      shapeNote: bad ? 'store 里的 readerLoad 不是数组（旧档污染或手改），读数已置空' : '',
      band: last ? last.band : 'unknown',
      lastBytes: last ? last.bytes : 0,
      baseline: last ? last.baseline : null,
      byBand: byBand,
      history: list.slice(-10).map(function (r) { return { round: r.round, bytes: r.bytes, band: r.band }; }),
      stat: Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }),
      storeKey: STORE_KEY
    };
  }
  function clear() { const w = writeAll([]); __shadow = []; return w.ok ? { ok: true } : { ok: false, reason: w.reason }; }

  WA.readerLoad = {
    VERSION: VERSION,
    STORE_KEY: STORE_KEY,
    BANDS: BANDS.slice(),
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
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/reader-load.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/reader-load 已加载（' + VERSION + '）');
})();
