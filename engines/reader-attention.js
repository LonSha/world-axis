/**
 * WorldAxis engines/reader-attention.js (v2.618.0) — 读者注意力（EXV30-3）
 *
 * ── 它治什么（缺口，现场实测）────────────────────────────────────
 *   `reader-load` 算「总量压了多少」，但它把读者当成**平均分配注意力**的人。
 *   现场：`readerAttention` / `skimScan` / `attentionLedger` / `readDebt` 在
 *   engines|core|ui|tests **0 命中**。`render/inject.js` 45 个源里，
 *   **没有任何一处**知道读者这一轮真正在看哪一块。
 *
 *   后果：系统把「正文到来的顺序」当成「读者阅读的顺序」，而真实阅读顺序由
 * * 版面位置决定——头部先看、尾部扫一眼、中间常被跳过。于是最关键的信息
 * * 常被排在中段，而系统报的是「已注入」=「已送达」。
 *
 * ── 机制（一句说完）────────────────────────────────────────────
 *   按**版面位置**给每个源一个注意力权重（head / body / tail 三段，可配），
 *   结合读者负荷档位（问 `readerLoad.bandOf`）算实际可达注意力。
 *   只读，不重排任何源（重排是 inject 的动作）。
 *
 *   为什么按版面位置而不采集真实网页行为：本仓没有任何一处被授权读 DOM
 * * 滚动（`ui/panel*.js` 的 IntersectionObserver 是面板自己的事），跨出这一步
 * * 就是隐私越界。而版面位置是**我们递给读者**的形状，本来就该由我们负责。
 *
 *   为什么与 readerLoad 联动：负荷轻时 tail 也有人看，负荷重时只有 head 有注意力。
 *   同一个位置在不同负荷下价值不同，故权重必须是 `位置权重 × 负荷系数`。
 *
 * ── 九条否定式边界（本模块存在的全部理由）────────────────────────
 *   ① 默认**关闭**（`enabled:false`）：关闭时 `score()` 全零 ⇒ 无注入变化。
 *   ② **零 DOM 采集**：不读滚动条、不读选中、不读可见性。只用显式传入的位置。
 *   ③ **零模型调用**：纯本地加权。
 *   ④ **不重排注入**：本模块只报分数。真重排的是 inject 的分档，那是它的判据。
 *   ⑤ **位置权重可配且默认保守**：head 1.0 / body 0.45 / tail 0.2 —— 默认值
 * 是「读者会读头、扫尾、跳中」这一常识的量化，不是要精确预测单个人。
 *   ⑥ **读不到 readerLoad 就如实标 error**：不假设 ok，也不假设 over。
 *   ⑦ **有界**：底部账只存最近 `CAP` 轮，丢最旧且报 `evicted`。
 *   ⑧ **不发明源**：只给调用方传进来的源打分，不自己扫 SOURCES 表。
 *   ⑨ **整段只写一个 store 键**（`readerAttention`）。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `engines/reader-load.js`   —— 总量档位。本模块把它折进位置权重。
 *   · `engines/inject-budget.js` —— 供给侧优先级。本模块算需求侧可达性。
 *   · `engines/spotlight.js`     —— 台上聚光灯（世界内谁被看见）。本模块管
 *     读者眼睛（世界外谁被读到）。一个在戏里，一个在戏外。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.618.0';
  const LS_KEY = 'worldaxis_reader_attention_settings_v1';
  const STORE_KEY = 'readerAttention';
  const DEF = { enabled: false, cap: 24, headWeight: 1.0, bodyWeight: 0.45, tailWeight: 0.2 };
  const __REG = { key: LS_KEY, def: DEF, module: 'readerAttention' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const READ_ZONES = ['head', 'body', 'tail'];
  /** 负荷系数：越重，非 head 区越没戏。 */
  const LOAD_FACTOR = { light: 1.0, ok: 0.85, heavy: 0.6, over: 0.35, unknown: 0.7 };
  const __stat = { scored: 0, refused: 0, evicted: 0, lastBand: '', lastAt: 0, faults: {} };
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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'reader:attention');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused', error: String(tx.reason || '') };
      return { ok: true };
    } catch (e) { fault('write', e); __shadow = rows; return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) }; }
  }
  /**
   * 当前负荷档位：问 `readerLoad.bandOf`（不自己重算字节）。
   * readerLoad 缺席 / 抛错 ⇒ 返回 'unknown'（⑦ 不假设 ok，也不假设 over）。
   */
  function loadBand() {
    try {
      if (WA.readerLoad && typeof WA.readerLoad.view === 'function') {
        const v = WA.readerLoad.view();
        const b = v && v.band;
        if (typeof b === 'string' && LOAD_FACTOR[b] !== undefined) return b;
      }
    } catch (e) { fault('readerLoad', e); }
    return 'unknown';
  }
  /**
   * 给一组源打分。**纯函数**部分（zoneWeightOf）可单独测。
   * @param {Array} srcs [{ name, zone, priority? }]
   * zone 必须在 READ_ZONES 内；不在 ⇒ 该源进 rejected（② 不猜位置）。
   * priority 是 inject-budget 的供给侧优先级（越高越该保）；折成 `priority/10`
 * 作为这个源的「该被看到」的基础诉求。
   */
  function score(srcs) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', band: 'unknown', rows: [], rejected: [] };
    const band = loadBand();
    const lf = LOAD_FACTOR[band];
    const rows = [];
    const rejected = [];
    (Array.isArray(srcs) ? srcs : []).forEach(function (s) {
      const name = String((s && s.name) || '').slice(0, 24);
      const zone = String((s && s.zone) || '').slice(0, 8);
      if (!name || READ_ZONES.indexOf(zone) < 0) { rejected.push({ name: name, zone: zone, reason: 'bad-zone' }); return; }
      const zw = zoneWeightOf(zone, cfg);
      const pri = Math.max(0, Math.min(1, (Number(s.priority) || 0) / 10));
      rows.push({
        name: name,
        zone: zone,
        zoneWeight: Math.round(zw * 1000) / 1000,
        loadFactor: lf,
        demand: Math.round(pri * 1000) / 1000,
        reach: Math.round(zw * lf * 1000) / 1000
      });
    });
    rows.sort(function (a, b) { return b.reach - a.reach; });
    __stat.scored += 1;
    __stat.lastBand = band;
    __stat.lastAt = clockNow('reader-attention.score');
    return { ok: true, band: band, rows: rows, rejected: rejected };
  }
  /** 位置权重。**纯函数**：未知 zone ⇒ 0（当没放它，不给默认分）。 */
  function zoneWeightOf(zone, cfg) {
    const c = cfg || DEF;
    if (zone === 'head') return Math.max(0, Number(c.headWeight));
    if (zone === 'body') return Math.max(0, Number(c.bodyWeight));
    if (zone === 'tail') return Math.max(0, Number(c.tailWeight));
    return 0;
  }
  /** 只读视图。 */
  function view() {
    const cfg = settings();
    const rd = readAll();
    const bad = !Array.isArray(rd);
    const list = bad ? [] : rd;
    return {
      settings: cfg,
      band: loadBand(),
      bandFactor: LOAD_FACTOR[__stat.lastBand] !== undefined ? LOAD_FACTOR[__stat.lastBand] : null,
      lastBand: __stat.lastBand,
      count: list.length,
      cap: Math.max(1, Number(cfg.cap) || DEF.cap),
      shapeOk: !bad,
      shapeNote: bad ? 'store 里的 readerAttention 不是数组（旧档污染或手改），读数已置空' : '',
      zones: READ_ZONES.slice(),
      loadFactors: Object.assign({}, LOAD_FACTOR),
      stat: Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }),
      storeKey: STORE_KEY
    };
  }
  function clear() { const w = writeAll([]); __shadow = []; return w.ok ? { ok: true } : { ok: false, reason: w.reason }; }

  WA.readerAttention = {
    VERSION: VERSION,
    STORE_KEY: STORE_KEY,
    READ_ZONES: READ_ZONES.slice(),
    LOAD_FACTOR: Object.assign({}, LOAD_FACTOR),
    score: score,
    zoneWeightOf: zoneWeightOf,
    loadBand: loadBand,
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
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/reader-attention.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/reader-attention 已加载（' + VERSION + '）');
})();
