/**
 * WorldAxis engines/idle-fill.js (v2.653.0) — EXV39-17 空档填充
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K3「世界不稀缺」的第五面，也是最容易漏掉的一条：
 *   **没有正事可写的时候，世界会自己乱填。**
 *   开工前实测：`idleFill` 全仓 **0 命中**。
 *
 *   既有模块都在「有事发生时」工作：
 *     · `interlude-tick`  —— 幕间推进（有 tick 才走）
 *     · `offline-tick`    —— 离线批量追平（玩家回来时补算）
 *     · `elsewhere`       —— NPC 档案推进（有名有姓的才推进）
 *   它们都要**一个触发**（一次 tick / 一次上线 / 一条正文）。
 *   而缺的是：**正文什么都没提的那段时间，世界在做什么。**
 *
 *   这一格空着会怎样：作者为了让时间「过去」，只能塞
 *     「三天过去了，一切如常」—— 世界瞬移；
 *   或者干脆不提 —— 读者感觉时间被抹平了。
 *   而真实的世界里，没有主角的三天里，别处照样在发生事：
 *   一场雨、一次口角、一个孩子出生、一条路修好、一头牛死了。
 *   **这些事不需要主角参与，也不该等他。**
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `idleFill.open({ scene, gap })`   —— 声明一段空档（多长、在哪）
 *   `idleFill.fill({ slot, what, scale })` —— 往里放一件「没人要求但它发生了」的小事
 *   `idleFill.close({ slot })`        —— 收束这段空档，报**填了几件 / 够不够 / 空不空**
 *   `idleFill.check({ slot })`        —— 此刻够不够，还差几件
 *
 *     目标件数 = `ceil(gapHours ÷ hoursPerEvent)`（默认每 6 小时一件）
 *     **不许为空**（`empty: true` 会被 close 如实报出）——
 *     空档里一件都没有，等于「这段时间不存在」。
 *     **不许过量**（`overfilled`）—— 小事太多会把空档写成流水账。
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时全部写口回 `disabled`。
 *   ② **零模型调用**：只有除法与计数，逐字节可复现。
 *   ③ **不发明事件**：`what` 必须由调用方给出，本台**从不生成**情节。
 *   ④ **小事不许写成大事**：`scale` 只认 `minor/tiny`（本台只处理「不值得占用正文」的量级）——
 *      想写大事请走 `elsewhere` / `interlude-tick`，别在这儿偷渡。
 *   ⑤ **不许过量**：填到目标件数 × `overBudget` 就不再收（`over-filled`）。
 *   ⑥ **空档不许为负**：`gapHours` 必须 ≥ 0。
 *   ⑦ **有界**：空档数 ≤ `maxSlots`；每段记录 ≤ `maxLogs`（FIFO）。
 *   ⑧ **空态分六种**：模块关着 / 空档没开 / 缺事件 / 规模不认识 / 时长为负 / 已收束。
 *   ⑨ **只写一个 store 键**（`idleFill`），不碰 `interludeTick` / `offlineTick` / `elsewhere`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `interlude-tick` —— **有 tick** 时的幕间推进。
 *   · `offline-tick`   —— **玩家回来**时的批量追平。
 *   · `elsewhere`      —— **有名有姓**的 NPC 推进。
 *   · 本台             —— **没人要求、也没人在场**的那段时间里的小事。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_idle_fill_settings_v1';
  const STORE_KEY = 'idleFill';

  /**
   * 只收**小事**（封闭表）。这是本台与「正事」的分界线：
   * 一场雨、一次口角、孩子出生、路修好、牛死了 —— 这些不值得占正文，
   * 但没有它们，那段时间就是一片空白。
   */
  const SCALES = { tiny: 0.5, minor: 1 };
  const DEF = { enabled: false, hoursPerEvent: 6, maxSlots: 32, maxLogs: 24, overBudget: 2 };
  const __REG = { key: LS_KEY, def: DEF, module: 'idleFill',
    bounds: { hoursPerEvent: [1, 48], maxSlots: [4, 128], maxLogs: [4, 64], overBudget: [1.2, 5] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { opens: 0, fills: 0, closes: 0, refused: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('idle-fill'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 80); }
  function num(v, def) { const n = Number(v); return isFinite(n) ? n : def; }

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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'idle:fill');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }
  function findRow(rows, slot) {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].slot === slot) return rows[i];
    return null;
  }
  /** 目标件数 = ceil(gapHours ÷ hoursPerEvent)。 */
  function targetOf(gapHours, cfg) {
    const h = Math.max(0, num(gapHours, 0));
    const per = Math.max(1, Math.min(48, num((cfg || {}).hoursPerEvent, DEF.hoursPerEvent)));
    return Math.max(1, Math.ceil(h / per));
  }

  /** 声明一段空档。 */
  function open(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const scene = clean(s.scene, 40);
    if (!scene) { stat.refused++; stat.lastReason = 'missing-scene'; return { ok: false, reason: 'missing-scene' }; }
    const slotId = clean(s.slot, 48) || scene;
    const gapHours = Number(s.gapHours);
    if (!isFinite(gapHours) || gapHours < 0) {
      stat.refused++; stat.lastReason = 'bad-gap';
      return { ok: false, reason: 'bad-gap', note: '空档时长必须是非负小时数' };
    }
    const capS = Math.max(4, num(cfg.maxSlots, DEF.maxSlots));
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, slotId);
    if (!stored && cur.rows.length >= capS) {
      stat.refused++; stat.lastReason = 'too-many-slots';
      return { ok: false, reason: 'too-many-slots', cap: capS, got: cur.rows.length };
    }
    const target = targetOf(gapHours, cfg);

    const kept = cur.rows.filter(function (r) { return !r || r.slot !== slotId; });
    kept.push({ slot: slotId, scene: scene, gapHours: gapHours, target: target,
      items: (stored && stored.items) || [], logs: (stored && stored.logs) || [],
      closed: false, at: now() });
    const w = writeAll(kept);
    const items = (stored && stored.items) || [];
    const out = { ok: true, slot: slotId, scene: scene, gapHours: gapHours, target: target,
      filled: items.length, remaining: Math.max(0, target - items.length),
      note: target > 0 ? '这段空档里该有 ' + target + ' 件小事' : '' };
    if (!w.ok) out.persist = w.reason;
    stat.opens++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 往里放一件小事。 */
  function fill(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const slotId = clean(s.slot, 48);
    if (!slotId) { stat.refused++; stat.lastReason = 'missing-slot'; return { ok: false, reason: 'missing-slot' }; }
    const what = clean(s.what, 80);
    if (!what) {
      stat.refused++; stat.lastReason = 'missing-what';
      return { ok: false, reason: 'missing-what', note: '要说清发生了什么小事（本台不生成事件）' };
    }
    const scaleKey = clean(s.scale, 12) || 'minor';
    // ④ 小事不许写成大事：本台只收 tiny / minor
    const weight = SCALES[scaleKey];
    if (weight === undefined) {
      stat.refused++; stat.lastReason = 'bad-scale';
      return { ok: false, reason: 'bad-scale', allowed: Object.keys(SCALES),
        note: '本台只处理「不值得占正文」的小事（tiny / minor）—— 大事请走 elsewhere / interlude-tick' };
    }
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, slotId);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }
    if (stored.closed) { stat.refused++; stat.lastReason = 'already-closed'; return { ok: false, reason: 'already-closed' }; }

    const target = num(stored.target, 1);
    const items = (stored.items) || [];
    const budget = Math.max(1.2, Math.min(5, num(cfg.overBudget, DEF.overBudget)));
    // ⑤ 不许过量
    if (items.length >= Math.ceil(target * budget)) {
      stat.refused++; stat.lastReason = 'over-filled';
      return { ok: false, reason: 'over-filled', filled: items.length, target: target,
        cap: Math.ceil(target * budget),
        note: '已经 ' + items.length + ' 件（目标 ' + target + '）—— 小事太多会把空档写成流水账' };
    }
    const capL = Math.max(4, num(cfg.maxLogs, DEF.maxLogs));
    const logs = ((stored.logs) || []).concat([{ what: what, scale: scaleKey, at: now() }]);
    while (logs.length > capL) logs.shift();
    const nextItems = items.concat([{ what: what, scale: scaleKey, weight: weight, at: now() }]);

    const kept = cur.rows.filter(function (r) { return !r || r.slot !== slotId; });
    kept.push(Object.assign({}, stored, { items: nextItems, logs: logs, at: now() }));
    const w = writeAll(kept);
    const out = { ok: true, slot: slotId, what: what, scale: scaleKey, filled: nextItems.length, target: target,
      remaining: Math.max(0, target - nextItems.length), enough: nextItems.length >= target,
      note: nextItems.length >= target ? '这段空档已经够了' : '' };
    if (!w.ok) out.persist = w.reason;
    stat.fills++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 收束空档：报填了几件、够不够、空不空。 */
  function close(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const slotId = clean(s.slot, 48);
    if (!slotId) { stat.refused++; stat.lastReason = 'missing-slot'; return { ok: false, reason: 'missing-slot' }; }
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, slotId);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }
    if (stored.closed) {
      stat.refused++; stat.lastReason = 'already-closed';
      return { ok: false, reason: 'already-closed', note: '这段空档已经收过了' };
    }
    const target = num(stored.target, 1);
    const items = (stored.items) || [];
    const filled = items.length;
    const empty = filled === 0;
    const enough = filled >= target;
    const kept = cur.rows.filter(function (r) { return !r || r.slot !== slotId; });
    kept.push(Object.assign({}, stored, { closed: true, closedAt: now(), at: now() }));
    const w = writeAll(kept);
    const out = { ok: true, slot: slotId, gapHours: stored.gapHours, filled: filled, target: target,
      enough: enough, empty: empty, missing: Math.max(0, target - filled),
      verdict: empty ? '这段时间不存在' : (enough ? '够了' : '偏薄'),
      note: empty ? '一件都没有 —— 这段空档等于被抹掉了（「三天过去了，一切如常」）'
        : (enough ? '' : '只填了 ' + filled + ' 件，目标 ' + target + ' —— 这段时间有点空') };
    if (!w.ok) out.persist = w.reason;
    stat.closes++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 查某段空档够不够。 */
  function check(spec) {
    const cfg = settings();
    const s = (spec && typeof spec === 'object') ? spec : { slot: spec };
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const slotId = clean(s.slot, 48);
    if (!slotId) return { ok: false, reason: 'missing-slot' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const row = findRow(cur.rows, slotId);
    if (!row) return { ok: false, reason: 'not-tracked' };
    const filled = (row.items || []).length;
    const target = num(row.target, 1);
    return { ok: true, slot: slotId, scene: row.scene, gapHours: row.gapHours,
      target: target, filled: filled, remaining: Math.max(0, target - filled),
      enough: filled >= target, empty: filled === 0, closed: !!row.closed,
      items: (row.items || []).map(function (x) { return { what: x.what, scale: x.scale }; }) };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    let filled = 0, targets = 0, empty = 0, closedN = 0;
    rows.forEach(function (r) {
      if (!r) return;
      targets += num(r.target, 0);
      filled += (r.items || []).length;
      if ((r.items || []).length === 0) empty++;
      if (r.closed) closedN++;
    });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 idleFill 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      slots: rows.length,
      closed: closedN,
      filled: filled,
      targets: targets,
      empty: empty,
      coverage: targets > 0 ? Math.round((filled / targets) * 100) / 100 : 0,
      scales: Object.keys(SCALES).map(function (k) { return { key: k, weight: SCALES[k] }; }),
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.idleFill = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    SCALES: Object.assign({}, SCALES),
    open: open,
    fill: fill,
    close: close,
    check: check,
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
    targetOf: targetOf,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/idle-fill.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/idle-fill 已加载（' + VERSION + '）');
  }
})();
