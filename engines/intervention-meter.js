/**
 * WorldAxis engines/intervention-meter.js (v2.648.0) — EXV37-18 玩家可干预度实测
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   `controllability` 是**声明式**的（哪些开关能关、哪些动作危险），
 *   它从不说「玩家这一轮到底改成了什么」。于是「这局可控」只是一句自我评价：
 *   玩家说了十句，正文里落地了几句、哪几句说了没进正文 —— 一处读数都没有。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `declare({turn, orders})` 记下这一轮玩家说了什么（**零条也要显式登记**：那是「零干预轮」）；
 *   `land({turn, id, source, what})` 记下某条指令在世界里落成了什么（必须点名 source）；
 *   `measure({turn})` 给**分子与分母**（landed / declared）+ 比例 + `blind` 清单（说了没落地）。
 *
 * ── 三条纪律 ───────────────────────────────────────────────────────
 *   1. **每轮必给分子分母**：只报一个比率等于不可复算；`ratio` 在分母为 0 时是 `null`，
 *      并标 `zero-orders` —— **不拿 0/0 当 100%**，也不跳过这一轮。
 *   2. **落点必须有出处**：`land()` 必须带 `source`（引擎文件名）；点名的引擎不存在就拒收
 *      `source-absent` —— 「世界变了」这句话本身不是证据。
 *   3. **说了没落地要点名**：`blind` 逐条给 id + 原文，不许只报一个数。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VER = '2.648.0';

  const LS_KEY = 'worldaxis_intervention_meter_settings_v1';
  const DEF = { enabled: true, maxTurns: 24, maxOrdersPerTurn: 40 };
  const __REG = { key: LS_KEY, def: DEF, module: 'interventionMeter', bounds: { maxTurns: [4, 200], maxOrdersPerTurn: [4, 200] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    let raw = null;
    try { raw = WA.settingsBus.read(__REG); } catch (e) { raw = null; }
    const base = Object.assign({}, DEF, raw || {});
    return WA.settingsBus.normalize ? WA.settingsBus.normalize(__REG, base) : base;
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  function clean(v, max) {
    const t = (v == null) ? '' : String(v).trim();
    return t.length > (max || 80) ? t.slice(0, max || 80) : t;
  }
  function clockNow() {
    try { return Number(WA.clock.now('interventionMeter')) || Date.now(); } catch (e) { return Date.now(); }
  }
  function state() { return (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {}; }
  function roundsOf(root) {
    const s = root || state();
    const b = (s.intervention && typeof s.intervention === 'object') ? s.intervention : {};
    if (!b.rounds || typeof b.rounds !== 'object' || Array.isArray(b.rounds)) b.rounds = {};
    return b.rounds;
  }
  function ensure(draft) {
    if (!draft.intervention || typeof draft.intervention !== 'object') draft.intervention = {};
    const b = draft.intervention;
    if (!b.rounds || typeof b.rounds !== 'object' || Array.isArray(b.rounds)) b.rounds = {};
    return b;
  }
  function transact(fn) {
    if (!WA.store || typeof WA.store.transact !== 'function') return false;
    try { WA.store.transact(fn, 'interventionMeter:update'); return true; } catch (e) { return false; }
  }

  const stat = { declares: 0, declaredOrders: 0, lands: 0, measures: 0, zeroOrderRounds: 0, refused: 0, lastReason: '' };

  /**
   * 登记一轮玩家指令（零条也登记）。
   * @param {{turn?:string|number, orders?:Array, at?:number}} spec
   */
  function declare(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = (spec && typeof spec === 'object') ? spec : {};
    const turn = clean(s.turn, 40);
    if (!turn) { stat.refused++; stat.lastReason = 'no-turn'; return { ok: false, reason: 'no-turn' }; }
    const raw = Array.isArray(s.orders) ? s.orders : [];
    if (raw.length > cfg.maxOrdersPerTurn) { stat.refused++; stat.lastReason = 'too-many-orders'; return { ok: false, reason: 'too-many-orders', got: raw.length, cap: cfg.maxOrdersPerTurn }; }
    const at = Number.isFinite(s.at) ? Number(s.at) : clockNow();

    const orders = [];
    raw.forEach(function (o, i) {
      const text = clean((o && (o.text || o.say || o.order)), 120);
      if (!text) return;                      // 空指令不是「说了」，不占分母
      const id = clean(o && o.id, 40) || ('o' + (i + 1));
      const target = clean(o && (o.target || o.who), 40);
      orders.push({ id: id, text: text, target: target });
    });

    let out = null;
    const wrote = transact(function (draft) {
      const b = ensure(draft);
      const keys = Object.keys(b.rounds);
      // 同轮重复登记：**替换**而不是累加（重开一局重说一遍不该被算成两轮的量）
      const prevLanded = (b.rounds[turn] && b.rounds[turn].landed) || {};
      b.rounds[turn] = { turn: turn, at: at, orders: {}, landed: {}, declaredCount: orders.length };
      orders.forEach(function (o) { b.rounds[turn].orders[o.id] = o; });
      b.rounds[turn].landed = prevLanded;
      // 有界：只留最近 maxTurns 轮（按 at 升序丢最旧）
      if (keys.length + 1 > cfg.maxTurns) {
        const sorted = Object.keys(b.rounds).filter(function (k) { return k !== turn; })
          .map(function (k) { return { k: k, at: Number(b.rounds[k].at) || 0 }; })
          .sort(function (x, y) { return x.at - y.at; });
        while (Object.keys(b.rounds).length > cfg.maxTurns && sorted.length) {
          delete b.rounds[sorted.shift().k];
        }
      }
      out = { ok: true, turn: turn, at: at, declared: orders.length,
        zeroOrders: orders.length === 0, ids: orders.map(function (o) { return o.id; }) };
      return true;
    });
    if (!wrote) { stat.refused++; stat.lastReason = 'store-unavailable'; return { ok: false, reason: 'store-unavailable' }; }

    stat.declares++;
    stat.declaredOrders += orders.length;
    if (orders.length === 0) stat.zeroOrderRounds++;
    stat.lastReason = orders.length ? 'declared' : 'zero-orders';
    return out || { ok: false, reason: 'store-unavailable' };
  }

  /** 源是否存在：点名的引擎/模块必须在 WA 上真的挂着。 */
  function sourceAlive(source) {
    const name = clean(source, 60);
    if (!name) return false;
    const bare = name.replace(/^engines\//, '').replace(/\.js$/, '');
    const camel = bare.replace(/-([a-z])/g, function (_, c) { return c.toUpperCase(); });
    return !!(WA[bare] || WA[camel]);
  }

  /**
   * 记一次落点（必须带出处）。
   * @param {{turn?:string|number, id?:string, source?:string, what?:string, at?:number}} spec
   */
  function land(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = (spec && typeof spec === 'object') ? spec : {};
    const turn = clean(s.turn, 40);
    const id = clean(s.id, 40);
    const source = clean(s.source, 60);
    if (!turn) { stat.refused++; stat.lastReason = 'no-turn'; return { ok: false, reason: 'no-turn' }; }
    if (!id) { stat.refused++; stat.lastReason = 'no-order-id'; return { ok: false, reason: 'no-order-id' }; }
    if (!source) { stat.refused++; stat.lastReason = 'missing-source'; return { ok: false, reason: 'missing-source' }; }
    const b = roundsOf();
    const round = b[turn];
    if (!round) { stat.refused++; stat.lastReason = 'no-round'; return { ok: false, reason: 'no-round', turn: turn }; }
    if (!round.orders || !round.orders[id]) { stat.refused++; stat.lastReason = 'unknown-order'; return { ok: false, reason: 'unknown-order', id: id }; }
    if (round.landed && round.landed[id]) {
      stat.refused++; stat.lastReason = 'already-landed';
      return { ok: false, reason: 'already-landed', id: id, at: round.landed[id].at };
    }
    if (!sourceAlive(source)) {
      // 出处不存在的「世界变了」是自证：拒收，并如实说点名了谁。
      stat.refused++; stat.lastReason = 'source-absent';
      return { ok: false, reason: 'source-absent', source: source };
    }
    const at = Number.isFinite(s.at) ? Number(s.at) : clockNow();
    const wrote = transact(function (draft) {
      const bb = ensure(draft);
      const r = bb.rounds[turn];
      if (!r || !r.orders || !r.orders[id]) return true;
      if (r.landed && r.landed[id]) return true;   // 事务内二次幂等
      r.landed = r.landed || {};
      r.landed[id] = { id: id, at: at, source: source, what: clean(s.what, 120) };
      return true;
    });
    if (!wrote) { stat.refused++; stat.lastReason = 'store-unavailable'; return { ok: false, reason: 'store-unavailable' }; }
    stat.lands++;
    stat.lastReason = 'landed';
    return { ok: true, turn: turn, id: id, source: source, at: at };
  }

  /**
   * 实测一轮：分子 / 分母 / 比例 / 盲区。
   * @param {{turn?:string|number}} spec
   */
  function measure(spec) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const s = (spec && typeof spec === 'object') ? spec : {};
    const turn = clean(s.turn, 40);
    if (!turn) return { ok: false, reason: 'no-turn' };
    const round = roundsOf()[turn];
    if (!round) return { ok: false, reason: 'no-round', turn: turn };
    const orders = round.orders || {};
    const landed = round.landed || {};
    const ids = Object.keys(orders);
    const hit = ids.filter(function (id) { return !!landed[id]; });
    const blind = ids.filter(function (id) { return !landed[id]; }).map(function (id) {
      return { id: id, text: orders[id].text, target: orders[id].target || '' };
    });
    stat.measures++;
    const declared = ids.length;
    return {
      ok: true, turn: turn, at: round.at,
      declared: declared, landed: hit.length,
      // 分母为 0 时**没有比率**：0/0 既不是 0% 也不是 100%，如实给 null。
      ratio: declared ? Number((hit.length / declared).toFixed(3)) : null,
      note: declared ? '' : 'zero-orders',
      blind: blind, blindCount: blind.length,
      landedRows: hit.map(function (id) { return { id: id, source: landed[id].source, what: landed[id].what, at: landed[id].at }; })
    };
  }

  /** 只说盲区（页面用）：非空时必须点名，空时如实说空。 */
  function blind(spec) {
    const m = measure(spec);
    if (m.ok !== true) return m;
    return { ok: true, turn: m.turn, count: m.blindCount, rows: m.blind,
      text: m.blindCount
        ? ('说了没进正文的有 ' + m.blindCount + ' 条：' + m.blind.map(function (x) { return '「' + x.text + '」'; }).join('、'))
        : (m.declared ? '这一轮说的 ' + m.declared + ' 条全部落地。' : '这一轮没有玩家指令（零干预轮，如实记 0）。') };
  }

  /** 全轮汇总（每轮都给分子分母，不许只给总比率）。 */
  function read() {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const b = roundsOf();
    const rows = Object.keys(b).map(function (k) {
      const r = b[k];
      const ids = Object.keys(r.orders || {});
      const hit = ids.filter(function (id) { return !!(r.landed && r.landed[id]); });
      return { turn: k, at: r.at, declared: ids.length, landed: hit.length,
        ratio: ids.length ? Number((hit.length / ids.length).toFixed(3)) : null };
    }).sort(function (x, y) { return (Number(x.at) || 0) - (Number(y.at) || 0); });
    const declared = rows.reduce(function (a, r) { return a + r.declared; }, 0);
    const landed = rows.reduce(function (a, r) { return a + r.landed; }, 0);
    return { ok: true, turns: rows.length, rows: rows,
      declared: declared, landed: landed,
      ratio: declared ? Number((landed / declared).toFixed(3)) : null,
      zeroOrderRounds: rows.filter(function (r) { return r.declared === 0; }).length };
  }
  function statView() { return Object.assign({}, stat); }

  WA.interventionMeter = { declare: declare, land: land, measure: measure, blind: blind, read: read, stat: statView, ver: VER };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/intervention-meter.js', { kind: 'engine', ver: VER });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/intervention-meter 已加载（' + VER + '）');
})();