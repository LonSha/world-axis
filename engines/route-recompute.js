/**
 * WorldAxis engines/route-recompute.js (v2.648.0) — EXV37-14 地貌重塑后路网重算
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   `geophysical-reshaping` 会把一段路标成 `impassable`（桥塌、山体滑坡），
 *   但**没有任何一处重算路网**：路断了，人还照原路走，货运照样按原路报价。
 *   缺口不是「没有断点表」，是「断点没人看」。
 *
 * ── 本模块只做三件事 ─────────────────────────────────────────────
 *   ① `roads()`    —— 读路网端点（真源：`atlas.routes()`；它缺席时退回
 *                     `mapEditor.doc().roads`，且**只收带 from/to 的行** ——
 *                     几何坐标不是端点，不拿它冒充路网）。
 *   ② `blocked()`  —— 逐条问 `geophysicalReshaping.isPathPassable(id)`，
 *                     把不通的列出来（带 rupture 摘要）。引擎缺席就报缺席。
 *   ③ `recompute()`—— 按**新地形**重排最短路，并给出「原路 vs 绕行」两段读数：
 *                     `before` 是「模型假设原路仍通」时的最短路（这正是缺口本身：
 *                     没人重算时走的就是它），`after` 是只走通的路的最短路。
 *                     绕行的**代价**交给 `haulRisk.plan()` 算（费率只有一份真源）。
 *
 * ── 缝合边界（否定式，每条都有判据咬）─────────────────────────────
 *   ① 没有路网就报 `roads-absent`；没有地貌引擎就报 `geo-absent` —— 不猜断点。
 *   ② 断点**必进** `blocked`；`after` 的最短路**绝不经过**任何断点（负控咬这条）。
 *   ③ 耗时口径只说「段数」（每段一次转运）：本仓没有分钟级路时真源，不编分钟。
 *   ④ 绕行代价只从 `haulRisk` 读（`TERRAIN` + `plan`）；它缺席就 `cost:null` 并给理由。
 *   ⑤ 全序可复算：最短路按段数最少、同段数按路 id 字典序取，**不做随机**。
 *   ⑥ 只读：本模块零 store 写 —— 断点是地貌引擎写的，绕行是这里算的，各归各的。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const stat = { recomputes: 0, blockedSeen: 0, blockedCalls: 0, lastReason: '', faults: {} };
  function noteFault(reason) { stat.faults[reason] = (stat.faults[reason] || 0) + 1; }
  function clean(v, max) {
    if (WA.inputGuard && typeof WA.inputGuard.text === 'function') return WA.inputGuard.text(v, max || 40);
    return String(v == null ? '' : v).slice(0, max || 40);
  }
  /** 车道 → 地形。**本模块只做翻译**：费率仍归 `haul-risk`（不复制那张表）。 */
  const LANE_TERRAIN = { road: '官道', river: '水路', sea: '水路', rail: '驿道' };
  function terrainOf(road) {
    const t = road && road.terrain ? String(road.terrain) : '';
    if (t) return t;
    const lane = road && road.lane ? String(road.lane) : '';
    return LANE_TERRAIN[lane] || '';
  }
  /** 路网端点：atlas 优先；它缺席时退回地图文档，但只收带 from/to 的行。 */
  function roads() {
    try {
      if (WA.atlas && typeof WA.atlas.routes === 'function') {
        const r = WA.atlas.routes();
        if (r && r.ok === true && Array.isArray(r.roads) && r.roads.length) {
          // count 报**过滤后**的条数：几何边（没有 from/to）不算路网，报进去就是虚数。
          const kept = r.roads.map(function (x) {
            return { id: String(x.id || ''), from: String(x.from || ''), to: String(x.to || ''),
              lane: x.lane ? String(x.lane) : '', terrain: x.terrain ? String(x.terrain) : '' };
          }).filter(function (x) { return x.id && x.from && x.to; });
          if (kept.length) return { ok: true, source: 'atlas', count: kept.length, roads: kept };
        }
      }
    } catch (e) { /* 落到下一个源 */ }
    try {
      const doc = (WA.mapEditor && typeof WA.mapEditor.doc === 'function') ? WA.mapEditor.doc() : null;
      const rows = (doc && Array.isArray(doc.roads)) ? doc.roads : [];
      const kept = rows.filter(function (x) { return x && x.id && x.from && x.to; })
        .map(function (x) { return { id: String(x.id), from: String(x.from), to: String(x.to),
          lane: x.lane ? String(x.lane) : '', terrain: x.terrain ? String(x.terrain) : '' }; });
      if (kept.length) return { ok: true, source: 'map-editor', count: kept.length, roads: kept };
    } catch (e) { /* 报缺席 */ }
    return { ok: false, reason: 'roads-absent' };
  }
  /** 断点：逐条问地貌引擎。缺席 ⇒ geo-absent（不猜哪条断）。 */
  function blocked(list) {
    stat.blockedCalls++;
    const src = list ? { ok: true, roads: list } : roads();
    if (!src || src.ok !== true) return { ok: false, reason: (src && src.reason) || 'roads-absent' };
    if (!WA.geophysicalReshaping || typeof WA.geophysicalReshaping.isPathPassable !== 'function') {
      noteFault('geo-absent');
      return { ok: false, reason: 'geo-absent' };
    }
    const out = [];
    src.roads.forEach(function (r) {
      let p = null;
      try { p = WA.geophysicalReshaping.isPathPassable(r.id); } catch (e) { p = null; }
      if (p && p.ok === true && p.passable === false) {
        out.push({ id: r.id, from: r.from, to: r.to,
          rupture: (p.rupture && typeof p.rupture === 'object')
            ? { kind: String(p.rupture.kind || ''), severity: Number(p.rupture.severity) || 0 } : null });
      }
    });
    stat.blockedSeen += out.length;
    return { ok: true, count: out.length, blocked: out, roads: src.roads.length, source: src.source };
  }
  function adjOf(list, skip) {
    const adj = {};
    function add(a, b, id) { (adj[a] = adj[a] || []).push({ to: b, id: id }); }
    list.forEach(function (r) {
      if (skip && skip.indexOf(r.id) >= 0) return;
      add(r.from, r.to, r.id); add(r.to, r.from, r.id);
    });
    Object.keys(adj).forEach(function (k) {
      adj[k].sort(function (x, y) { return x.to < y.to ? -1 : (x.to > y.to ? 1 : (x.id < y.id ? -1 : 1)); });
    });
    return adj;
  }
  /** 段数最少；同段数按路 id 字典序（全序、可复算、不掷骰）。 */
  function shortest(list, from, to, skip) {
    if (from === to) return { ok: true, path: [], hops: 0 };
    const adj = adjOf(list, skip);
    if (!adj[from] || !adj[to]) return { ok: false, reason: 'unreachable' };
    const q = [[from, []]];
    const seen = {};
    seen[from] = true;
    while (q.length) {
      const cur = q.shift();
      const node = cur[0], path = cur[1];
      const nb = adj[node] || [];
      for (let i = 0; i < nb.length; i++) {
        const e = nb[i];
        if (seen[e.to]) continue;
        const next = path.concat([e.id]);
        if (e.to === to) return { ok: true, path: next, hops: next.length };
        seen[e.to] = true;
        q.push([e.to, next]);
      }
    }
    return { ok: false, reason: 'unreachable' };
  }
  /** 绕行代价：交给 haul-risk（费率只有一份真源）；它缺席就如实 null。 */
  function costOf(list, path, qty) {
    if (!WA.haulRisk || typeof WA.haulRisk.plan !== 'function' || !WA.haulRisk.TERRAIN) {
      return { ok: false, reason: 'haul-risk-absent' };
    }
    if (!path.length) return { ok: true, rate: 0, expectedLoss: 0, worstTerrain: '' };
    const byId = {};
    list.forEach(function (r) { byId[r.id] = r; });
    let worst = '', worstRate = -1;
    const perHop = [];
    path.forEach(function (id) {
      const t = terrainOf(byId[id]);
      const rate = (t && WA.haulRisk.TERRAIN[t] != null) ? Number(WA.haulRisk.TERRAIN[t]) : null;
      perHop.push({ id: id, terrain: t, rate: rate });
      if (rate != null && rate > worstRate) { worstRate = rate; worst = t; }
    });
    if (!worst) return { ok: false, reason: 'no-terrain', perHop: perHop };
    const p = WA.haulRisk.plan({ route: path.join('>'), terrain: worst, qty: (qty == null ? 100 : qty) });
    if (!p || p.ok !== true) return { ok: false, reason: String((p && p.reason) || 'plan-refused'), perHop: perHop };
    return { ok: true, rate: p.rate, expectedLoss: p.expectedLoss, worstTerrain: worst, perHop: perHop };
  }

  /**
   * 重算一次。
   * @param {{from?:string, to?:string, roads?:Array, qty?:number}} spec
   */
  function recompute(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    const from = clean(s.from, 40), to = clean(s.to, 40);
    if (!from || !to) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields', missing: [!from ? 'from' : '', !to ? 'to' : ''].filter(Boolean) }; }
    const src = (Array.isArray(s.roads) && s.roads.length) ? { ok: true, source: 'given', roads: s.roads } : roads();
    if (!src || src.ok !== true) { noteFault((src && src.reason) || 'roads-absent'); return { ok: false, reason: (src && src.reason) || 'roads-absent' }; }
    const bl = blocked(src.roads);
    if (!bl || bl.ok !== true) return { ok: false, reason: (bl && bl.reason) || 'geo-absent' };
    const cutIds = bl.blocked.map(function (x) { return x.id; });
    const before = shortest(src.roads, from, to, null);
    const after = shortest(src.roads, from, to, cutIds);
    if (!after || after.ok !== true) {
      noteFault('unreachable');
      return { ok: false, reason: 'unreachable', from: from, to: to,
        blocked: bl.blocked, beforeHops: before && before.ok ? before.hops : null };
    }
    const detour = {
      beforeHops: before && before.ok ? before.hops : null,
      afterHops: after.hops,
      extraHops: (before && before.ok) ? (after.hops - before.hops) : null,
      rerouted: !!(before && before.ok && before.path.some(function (id) { return cutIds.indexOf(id) >= 0; })),
      beforePath: before && before.ok ? before.path : []
    };
    const cost = costOf(src.roads, after.path, s.qty);
    stat.recomputes++; stat.lastReason = detour.rerouted ? 'rerouted' : 'unchanged';
    return { ok: true, from: from, to: to, source: src.source,
      path: after.path, hops: after.hops, blocked: bl.blocked, detour: detour, cost: cost };
  }
  function statView() { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }

  WA.routeRecompute = {
    LANE_TERRAIN: Object.assign({}, LANE_TERRAIN),
    roads: roads, blocked: blocked, recompute: recompute, stat: statView
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/route-recompute.js', { kind: 'engine', ver: '2.648.0' });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/route-recompute 已加载（2.648.0）');
})();