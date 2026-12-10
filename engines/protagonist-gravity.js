/**
 * WorldAxis engines/protagonist-gravity.js (v2.653.0) — EXV39-16 主角引力
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K3「世界不稀缺」的第四面。前三台管「巧几次 / 欠多少 / 装几件」，
 *   本台管一件更根上的事：**世界的一切为什么都绕着同一个人转。**
 *   开工前实测：`protagonistGravity` 全仓 **0 命中**。
 *
 *   这就是「主角引力」——网文里最普遍的失败模式，也是本仓一直没量过的东西：
 *     · 隔壁县的大事，恰好被主角听说；
 *     · 三个陌生人聊的闲话，恰好是主角要查的线索；
 *     · 所有的刺客都恰好在那天来，所有的救兵都恰好赶得上。
 *   单看每一件都能解释，合起来就是「这个世界只有一个人有重力，
 *   别的都是等着被吸过来的碎石」。
 *
 *   而真实的世界里，**别处也在发生事，而且不会为了你掉头。**
 *   一个远处的瘟疫、一条无关的商路、一场和主角毫无干系的婚礼 ——
 *   它们的存在本身才是世界的证明。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `protagonistGravity.cast({ event, distance, relevance })` —— 一笔「巧合地把事送到主角面前」
 *   `protagonistGravity.offstage({ what, scale })`                —— 记一件**与主角无关**但发生了的事
 *   `protagonistGravity.balance({ })`                            —— 引力读数：台上/台下之比
 *   `protagonistGravity.report()`                                —— 逐笔回执（人能自己核）
 *
 *     每笔 `cast` 产生一份**引力代价**：
 *       cost = relevance × (1 + distancePenalty)
 *       distancePenalty：同城 0 · 同县 0.3 · 同州 0.8 · 异国 1.5 · 天涯 2.5
 *       —— **越远的事被送到主角面前，代价越高**（那是更强的引力）
 *     每笔 `offstage` 按 `scale` 抵扣代价（1=小事 2=中事 3=大事）。
 *     净引力 = Σcast.cost − Σoffstage.credit。
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时全部写口回 `disabled`。
 *   ② **零模型调用**：加权求和，逐字节可复现。
 *   ③ **不发明事件**：`event` / `what` 必须由调用方给出，本台**从不产生**剧情。
 *   ④ **引力不许为负**：净引力夹在 0 以上（台下的事只能**抵消**，不能「倒欠」——
 *      否则作者可以靠塞垃圾场面把引力刷成负数，然后理直气壮地再来一次巧合）。
 *   ⑤ **距离必须认识**（封闭表）：不认识就拒收（`bad-distance`）——
 *      否则「多远」就成了随手给的数字，引力也就没了量纲。
 *   ⑥ **规模必须认识**（封闭表）：同上（`bad-scale`）。
 *   ⑦ **有界**：记录数 ≤ `maxRows`（FIFO，**最近 N 笔**才是当前的引力状态）。
 *   ⑧ **空态分六种**：模块关着 / 缺事件 / 缺因果 / 距离不认识 / 规模不认识 / 相关性越界。
 *   ⑨ **只写一个 store 键**（`protagonistGravity`），不碰 `causal` / `focus` / `spotlight`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `causal`    —— 事件之间**谁导致谁**（因果结算）。
 *   · `focus` / `spotlight` —— 叙事**聚焦在谁身上**（镜头分配）。
 *   · 本台        —— **世界为谁掉头**（引力的代价与台下的事）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_protagonist_gravity_settings_v1';
  const STORE_KEY = 'protagonistGravity';

  /** 距离档（封闭表）→ 代价加成。**越远被送到面前，引力越强。** */
  const DISTANCES = { sameTown: 0, sameCounty: 0.3, samePrefecture: 0.8, otherKingdom: 1.5, endsOfEarth: 2.5 };
  /** 台下事的规模（封闭表）→ 抵扣额。 */
  const SCALES = { minor: 1, moderate: 2, major: 3 };
  /** 引力阈值：净引力超过它就报「转得太狠」。 */
  const DEF = { enabled: false, maxRows: 64, gravityLimit: 8, floor: 0 };

  const __REG = { key: LS_KEY, def: DEF, module: 'protagonistGravity',
    bounds: { maxRows: [8, 256], gravityLimit: [1, 40], floor: [0, 10] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { casts: 0, offstages: 0, refused: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('protagonist-gravity'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 120); }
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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'protagonist:gravity');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }

  /** 净引力（夹在下限以上）。 */
  function netOf(rows, cfg) {
    let cast = 0, credit = 0;
    (rows || []).forEach(function (r) {
      if (!r) return;
      if (r.kind === 'cast') cast += num(r.cost, 0);
      else if (r.kind === 'offstage') credit += num(r.credit, 0);
    });
    const floor = Math.max(0, Math.min(10, num((cfg || {}).floor, DEF.floor)));
    return { cast: Math.round(cast * 100) / 100, credit: Math.round(credit * 100) / 100,
      net: Math.round(Math.max(floor, cast - credit) * 100) / 100 };
  }

  /** 一笔「巧合地把事送到主角面前」。 */
  function cast(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const event = clean(s.event, 120);
    if (!event) {
      stat.refused++; stat.lastReason = 'missing-event';
      return { ok: false, reason: 'missing-event', note: '要说清这一笔是什么事被送到了主角面前' };
    }
    const distKey = clean(s.distance, 24) || 'sameTown';
    const dist = DISTANCES[distKey];
    // ⑤ 距离必须认识（不许随手给数字，否则引力没有量纲）
    if (dist === undefined) {
      stat.refused++; stat.lastReason = 'bad-distance';
      return { ok: false, reason: 'bad-distance', allowed: Object.keys(DISTANCES),
        note: '距离只认 ' + Object.keys(DISTANCES).join(' / ') + ' —— 越远被送到面前，引力越强' };
    }
    const relevance = num(s.relevance, 1);
    if (!isFinite(relevance) || relevance <= 0 || relevance > 3) {
      stat.refused++; stat.lastReason = 'bad-relevance';
      return { ok: false, reason: 'bad-relevance', min: 0.01, max: 3, got: relevance,
        note: '相关性须在 (0, 3] 之间（0 等于无关，不该 cast；>3 请拆成多笔）' };
    }
    const cost = Math.round((relevance * (1 + dist)) * 100) / 100;

    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const cap = Math.max(8, num(cfg.maxRows, DEF.maxRows));
    const kept = cur.rows.concat([{ kind: 'cast', event: event, distance: distKey, distancePenalty: dist,
      relevance: relevance, cost: cost, at: now() }]);
    while (kept.length > cap) kept.shift();
    const w = writeAll(kept);
    const n = netOf(kept, cfg);
    const limit = Math.max(1, Math.min(40, num(cfg.gravityLimit, DEF.gravityLimit)));
    const out = { ok: true, event: event, distance: distKey, distancePenalty: dist,
      relevance: relevance, cost: cost, net: n.net, limit: limit, over: n.net > limit,
      note: n.net > limit ? '净引力 ' + n.net + ' 已超限 ' + limit + ' —— 世界只为一个人掉头' : '' };
    if (!w.ok) out.persist = w.reason;
    stat.casts++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 记一件与主角无关但发生了的事（**这就是抵消引力的东西**）。 */
  function offstage(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const what = clean(s.what, 160);
    if (!what) {
      stat.refused++; stat.lastReason = 'missing-what';
      return { ok: false, reason: 'missing-what',
        note: '要说清台下发生了什么 —— 这些事的存在本身才是世界的证明' };
    }
    const scaleKey = clean(s.scale, 16) || 'moderate';
    const credit = SCALES[scaleKey];
    // ⑥ 规模必须认识
    if (credit === undefined) {
      stat.refused++; stat.lastReason = 'bad-scale';
      return { ok: false, reason: 'bad-scale', allowed: Object.keys(SCALES) };
    }

    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const cap = Math.max(8, num(cfg.maxRows, DEF.maxRows));
    const kept = cur.rows.concat([{ kind: 'offstage', what: what, scale: scaleKey, credit: credit, at: now() }]);
    while (kept.length > cap) kept.shift();
    const w = writeAll(kept);
    const n = netOf(kept, cfg);
    const out = { ok: true, what: what, scale: scaleKey, credit: credit,
      net: n.net, cast: n.cast, totalCredit: n.credit,
      note: '台下的账在涨（累计抵扣 ' + n.credit + '）—— 世界并没有只在讲一个人' };
    if (!w.ok) out.persist = w.reason;
    stat.offstages++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 引力读数。 */
  function balance(spec) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const n = netOf(cur.rows, cfg);
    const limit = Math.max(1, Math.min(40, num(cfg.gravityLimit, DEF.gravityLimit)));
    let casts = 0, offs = 0;
    cur.rows.forEach(function (r) { if (r && r.kind === 'cast') casts++; else if (r && r.kind === 'offstage') offs++; });
    return { ok: true, casts: casts, offstages: offs, cast: n.cast, credit: n.credit, net: n.net,
      limit: limit, over: n.net > limit,
      // 台下比：同一个窗口里，与主角无关的事占多少 —— 越高越好
      offstageRatio: (casts + offs) > 0 ? Math.round((offs / (casts + offs)) * 100) / 100 : 0,
      verdict: n.net <= 0 ? '世界不围着任何人转' : (n.net <= limit * 0.5 ? '尚可' : (n.net <= limit ? '偏重' : '只为一个人转')),
      note: n.net > limit ? '净引力超限 —— 该给别处也发生点事了' : '' };
  }

  /** 逐笔回执（人能自己加）。 */
  function report() {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const n = netOf(cur.rows, cfg);
    return { ok: true, cast: n.cast, credit: n.credit, net: n.net,
      rows: cur.rows.map(function (r) {
        return { kind: r.kind, label: r.kind === 'cast' ? r.event : r.what,
          delta: r.kind === 'cast' ? ('+' + r.cost) : ('-' + r.credit) };
      }),
      check: '人手把 + 相加、− 相减，应得 ' + n.net };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    const n = netOf(rows, cfg);
    const limit = Math.max(1, Math.min(40, num(cfg.gravityLimit, DEF.gravityLimit)));
    let casts = 0, offs = 0;
    rows.forEach(function (r) { if (r && r.kind === 'cast') casts++; else if (r && r.kind === 'offstage') offs++; });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 protagonistGravity 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      casts: casts,
      offstages: offs,
      cast: n.cast,
      credit: n.credit,
      net: n.net,
      limit: limit,
      over: n.net > limit,
      distances: Object.keys(DISTANCES).map(function (k) { return { key: k, penalty: DISTANCES[k] }; }),
      scales: Object.keys(SCALES).map(function (k) { return { key: k, credit: SCALES[k] }; }),
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.protagonistGravity = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    DISTANCES: Object.assign({}, DISTANCES),
    SCALES: Object.assign({}, SCALES),
    cast: cast,
    offstage: offstage,
    balance: balance,
    report: report,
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
    netOf: netOf,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/protagonist-gravity.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/protagonist-gravity 已加载（' + VERSION + '）');
  }
})();
