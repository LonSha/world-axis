/**
 * WorldAxis engines/flashbulb-lock.js (v2.653.0) — EXV39-04 闪光灯锁
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K1「账会坏」的第四面，也是**唯一的例外**：绝大多数记忆会烂，但有一类不会。
 *   开工前实测：`flashbulbLock` 全仓 **0 命中**，而 `engines/memory-entropy.js`
 *   （EXV39-01）已经在 `flashbulbOf()` 里问它 —— 也就是说，**01 早就假定它存在**，
 *   只是当时没人提供，于是 01 只能如实记 `cappedBy: 'flashbulb-absent'`。
 *   （这也是 module-cycle-gate 报「flashbulbLock 读了无人提供」的原因：
 *     那不是误报，是本台缺席的现场证据。）
 *
 *   缺口本身是常识：**你知道 2001 年 9 月 11 日那天自己在哪，却记不清上周三午饭吃了什么。**
 *   情绪极强的事件不按半衰期衰减，它被「闪光照亮」并永久定影。此前的记忆系统
 *   只有「衰减」一条曲线，写不出「他二十年了还记得那一夜的雨声」。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `flashbulbLock.lock({ id, text, emotion }, turn)`：
 *      emotion ≥ 阈值 ⇒ **锁定**（永久 clear，不参与 01 的阶段推进）
 *      emotion < 阈值 ⇒ **不锁**（回 `below-threshold`，交给 01 照常衰减）
 *   `flashbulbLock.locked({ id })` → `{ ok, locked, reason }`（01 的读口，调用期问）
 *   `flashbulbLock.revoke({ id, by, why })` → **可被推翻**，但必须写清谁推翻、为什么
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时 `lock()` 回 `disabled`，`locked()` 回 false。
 *   ② **零模型调用**：判据只有一条数值比较，逐字节可复现。
 *   ③ **不越权锁**：`emotion < threshold` 一律不锁（回 `below-threshold`）。
 *      没有这条，本台退化成「所有记忆都锁」，等于把 01 整台废掉。
 *   ④ **锁是永久的**：锁定后不因时间流逝自动解除；`locked()` 不看轮号、不看衰减。
 *   ⑤ **可推翻但必须留据**：`revoke()` 必须同时给 `by`（谁）与 `why`（为什么），
 *      缺任一条即拒收（`missing-by` / `missing-why`）。**不许静默解锁**。
 *   ⑥ **原话永存**：`origin` 一经登记永不改写；`locked()` 只回答「锁着没」，不改文本。
 *   ⑦ **空态分四种**：模块关着 / 没登记过 / 已被推翻 / 情绪不够 —— 四句话不同。
 *   ⑧ **不发明内容**：本台不产出一个字的新文本，它只回答「这条记忆要不要烂」。
 *   ⑨ **只写一个 store 键**（`flashbulbLock`），不碰 `memoryEntropy` / `actors`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `memory-entropy`（01）—— 会烂的记忆：按半衰期四阶段降质。
 *   · 本台（04）           —— 不会烂的记忆：情绪超阈者永久定影，**由 01 在调用期问**。
 *   两者是「例外与常规」的关系，不是并列：01 每推演一条记忆都会问一次本台，
 *   锁着就停在 clear，没锁就照常烂。**本台不调用 01，也不改 01 的账。**
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_flashbulb_lock_settings_v1';
  const STORE_KEY = 'flashbulbLock';

  const DEF = { enabled: false, threshold: 0.85, maxRows: 96 };
  const __REG = { key: LS_KEY, def: DEF, module: 'flashbulbLock',
    bounds: { threshold: [0.5, 1], maxRows: [8, 256] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { locks: 0, refused: 0, revokes: 0, evicted: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('flashbulb-lock'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 400); }
  // Narrative time is explicit: null, blanks, booleans and containers are not zero.
  function narrativeNumber(value) {
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    if (typeof value === 'string' && !value.trim()) return null;
    const n = Number(value);
    return isFinite(n) ? n : null;
  }
  function clamp01(v) { const n = Number(v); return isFinite(n) ? Math.max(0, Math.min(1, n)) : 0; }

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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'flashbulb:lock');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }
  function findRow(rows, id) {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].id === id) return rows[i];
    return null;
  }

  /**
   * 锁一条记忆。情绪不够就不锁 —— 这是本台与「全锁」的分界线。
   * @param {Object} spec { id, text, emotion }
   * @param {Number} turn 第几轮发生的（调用方提供；缺失或无效记 null，不从毫秒时钟猜轮次）
   */
  function lock(spec, turn) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const id = clean(s.id, 60);
    const text = clean(s.text, 400);
    if (!id) { stat.refused++; stat.lastReason = 'missing-id'; return { ok: false, reason: 'missing-id' }; }
    if (!text) { stat.refused++; stat.lastReason = 'missing-text'; return { ok: false, reason: 'missing-text' }; }

    const emotion = clamp01(s.emotion);
    const thr = Math.max(0.5, Math.min(1, Number(cfg.threshold) || DEF.threshold));
    // ③ 不越权锁：情绪不到阈值 ⇒ 不锁，交回 01 照常衰减
    if (emotion < thr) {
      stat.refused++; stat.lastReason = 'below-threshold';
      return { ok: false, reason: 'below-threshold', emotion: emotion, threshold: thr };
    }

    const t = narrativeNumber(turn);

    const cur = rowsNow();
    const stored = cur.ok ? findRow(cur.rows, id) : null;
    const out = {
      ok: true,
      id: id,
      locked: true,
      emotion: emotion,
      threshold: thr,
      origin: (stored && stored.origin) ? stored.origin : text,
      turn: t,
      already: !!(stored && stored.locked === true)
    };

    if (cur.ok) {
      const kept = cur.rows.filter(function (r) { return !r || r.id !== id; });
      kept.push({ id: id, origin: out.origin, locked: true, emotion: emotion, turn: t,
        revoke: (stored && stored.revoke) ? stored.revoke : null, at: now() });
      while (kept.length > Math.max(1, Number(cfg.maxRows) || DEF.maxRows)) { kept.shift(); stat.evicted++; }
      const w = writeAll(kept);
      if (!w.ok) out.persist = w.reason;
    } else {
      out.persist = cur.reason || 'read-bad';
    }
    stat.locks++;
    stat.lastReason = 'ok';
    return out;
  }

  /**
   * **01 的读口**：这条记忆锁着没？只读、不改账。
   * 返回值形状固定 { ok, locked, reason } —— 01 依赖它，改形状即破坏 01。
   */
  function locked(spec) {
    // 关着的时候必须**先说话**：回 disabled，而不是去读 store 然后报 not-tracked。
    //   否则「引擎没开」与「引擎开着但这条没登记」在读数上同形 —— 这正是本仓反复治的病。
    //   对 01 来说两者结果一样（都不锁），但对**排查的人**必须分得开。
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, locked: false, reason: 'disabled' };
    const s = (spec && typeof spec === 'object') ? spec : { id: spec };
    const id = clean(s.id, 60);
    if (!id) return { ok: false, locked: false, reason: 'missing-id' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, locked: false, reason: cur.reason || 'read-bad' };
    const row = findRow(cur.rows, id);
    if (!row) return { ok: true, locked: false, reason: 'not-tracked' };
    if (row.locked !== true) return { ok: true, locked: false, reason: 'revoked' };
    return { ok: true, locked: true, reason: 'locked', emotion: row.emotion, turn: row.turn };
  }

  /**
   * 推翻锁。**必须写清谁推翻、为什么** —— 静默解锁等于让一条定影的记忆悄悄开始烂，
   * 而那正是本台要防的事（读者会发现「他明明记得，怎么突然忘了」）。
   */
  function revoke(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const id = clean(s.id, 60);
    const by = clean(s.by, 40);
    const why = clean(s.why, 200);
    if (!id) { stat.refused++; stat.lastReason = 'missing-id'; return { ok: false, reason: 'missing-id' }; }
    if (!by) { stat.refused++; stat.lastReason = 'missing-by'; return { ok: false, reason: 'missing-by' }; }
    if (!why) { stat.refused++; stat.lastReason = 'missing-why'; return { ok: false, reason: 'missing-why' }; }

    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const row = findRow(cur.rows, id);
    if (!row) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }
    if (row.locked !== true) { stat.refused++; stat.lastReason = 'already-revoked'; return { ok: false, reason: 'already-revoked' }; }

    const rows = cur.rows.map(function (r) {
      if (!r || r.id !== id) return r;
      return Object.assign({}, r, { locked: false, at: now(), revoke: { by: by, why: why, at: now() } });
    });
    const w = writeAll(rows);
    stat.revokes++;
    stat.lastReason = w.ok ? 'revoked' : w.reason;
    return { ok: w.ok, reason: w.ok ? 'revoked' : w.reason, id: id, by: by };
  }

  /** 只读视图。 */
  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    let on = 0, off = 0;
    rows.forEach(function (r) { if (r && r.locked === true) on++; else off++; });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 flashbulbLock 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      count: rows.length,
      locked: on,
      revoked: off,
      threshold: cfg.threshold,
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.flashbulbLock = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    lock: lock,
    locked: locked,
    revoke: revoke,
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
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/flashbulb-lock.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/flashbulb-lock 已加载（' + VERSION + '）');
  }
})();