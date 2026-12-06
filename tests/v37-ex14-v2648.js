#!/usr/bin/env node
// WorldAxis tests/v37-ex14-v2648.js (v2.648.0) — EXV37-14 地貌重塑后路网重算 专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   `geophysical-reshaping` 会把一段路标成 `impassable`，但没有任何一处重算路网。
//   三种假绿都能骗过读源码：
//     ① **断点只列表不生效**：`blocked()` 列得漂亮，`recompute()` 仍照原路走；
//     ② **绕行代价自己编**：重算后随手写个「多花 2 天」，与 `haul-risk` 的费率表无关；
//     ③ **没有路网也编一条**：源缺席时返回一条假路，页面看上去「通了」。
//   本锁对三面各咬一条，并用**真 haul-risk** 算代价、用**真 BFS** 跑最短路。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：三个函数 / 真源引用 / 零 store 写 / 不复制费率表。
//   D 引擎行为：atlas 优先、丢几何行、退地图文档、断点入表、绕行、代价、不可达。
//   E 边界：只收带 from/to 的行、terrain 优先于 lane、stat 计数。
//   N 负控制：after 允许过断点 / 代价写死 / 去掉排序 / 无源编假路 / 断点不带成因。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const RC_P = path.join(BASE, 'engines/route-recompute.js');
const RC = fs.readFileSync(RC_P, 'utf8');
const HAUL = fs.readFileSync(path.join(BASE, 'engines/haul-risk.js'), 'utf8');
console.log('=== v37-ex14-v2648: EXV37-14 地貌重塑后路网重算 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(RC.indexOf('function roads(') >= 0 && RC.indexOf('function blocked(') >= 0
  && RC.indexOf('function recompute(') >= 0,
  'A1: 三个函数各有自己的口（roads / blocked / recompute）');
a(RC.indexOf('WA.atlas.routes()') >= 0, 'A2: 路网端点读 atlas.routes（端点真源只有一份）');
a(RC.indexOf('WA.geophysicalReshaping.isPathPassable(') >= 0,
  'A3: 断点逐条问 geophysicalReshaping.isPathPassable（不自己猜哪条断）');
a(RC.indexOf('WA.haulRisk.plan(') >= 0 && RC.indexOf('WA.haulRisk.TERRAIN') >= 0,
  'A4: 绕行代价读 haul-risk 的 plan + TERRAIN（费率不复制）');
a(RC.indexOf('WA.store') < 0 && RC.indexOf('localStorage') < 0,
  'A5: 本模块零 store 写 —— 断点是地貌引擎写的，绕行是这里算的');
a(RC.indexOf('0.12') < 0 && RC.indexOf('0.05') < 0 && RC.indexOf('0.02') < 0,
  'A6: 源码里没有任何费率字面量（复制那张表就会被这条咬出来）');
a(RC.indexOf('Object.keys(adj).forEach') >= 0 && RC.indexOf('.sort(') >= 0,
  'A7: 邻接表排序 ⇒ 全序可复算（不掷骰）');

// ── 夹具 ────────────────────────────────────────────────────────
function mkStore(mem) {
  const th = { mem: mem || {} };
  th.get = function () { return th.mem; };
  th.transact = function (fn) {
    const draft = JSON.parse(JSON.stringify(th.mem));
    const keep = fn(draft);
    if (keep !== false) {
      Object.keys(th.mem).forEach(function (k) { delete th.mem[k]; });
      Object.assign(th.mem, draft);
    }
    return keep !== false;
  };
  return th;
}
function mkWA(opt) {
  const o = opt || {};
  const WA = {
    store: mkStore(o.mem || { people: {} }),
    clock: { now: function () { return 700; } },
    inputGuard: {
      text: function (v, m) { return String(v == null ? '' : v).slice(0, m || 60); },
      list: function (arr, m) { return Array.isArray(arr) ? arr.slice(0, m || 8) : []; }
    },
    settingsBus: (function () {
      const saved = {};
      return {
        read: function (reg) {
          const k = reg && reg.key;
          return (k && saved[k]) ? JSON.parse(JSON.stringify(saved[k])) : {};
        },
        normalize: function (reg, def) { return def; },
        saveOrThrow: function (reg, v) { saved[reg.key] = JSON.parse(JSON.stringify(v)); return { ok: true, value: v }; }
      };
    })()
  };
  const cutMap = o.cut || {};
  WA.atlas = {
    routes: function () {
      if (o.atlas === null) return { ok: false, reason: 'atlas-absent' };
      const rows = (o.atlas === undefined) ? defaultRoads() : o.atlas;
      return { ok: true, count: rows.length, roads: rows };
    }
  };
  WA.mapEditor = {
    doc: function () { return (o.doc === undefined) ? null : o.doc; }
  };
  if (o.noGeo !== true) {
    WA.geophysicalReshaping = {
      isPathPassable: function (id) {
        const r = cutMap[id];
        return { ok: true, pathId: id, passable: !r, rupture: r || null };
      }
    };
  }
  return WA;
}
function load(src, WA, name) { vm.runInNewContext(src, { window: { WorldAxis: WA } }, { filename: name }); return WA; }
// 主夹具：A—B（官道）—C（山路），另有 A—C 直连（官道）。断掉直连 ⇒ 只能绕。
function defaultRoads() {
  return [
    { id: 'r_ab', from: 'A', to: 'B', lane: 'road' },
    { id: 'r_bc', from: 'B', to: 'C', lane: 'road', terrain: '山路' },
    { id: 'r_ac', from: 'A', to: 'C', lane: 'road' }
  ];
}
// 同段数两条路（A—B—C 与 A—D—C），用来咬「排序 ⇒ 可复算」
function twinRoads() {
  return [
    { id: 'r1', from: 'A', to: 'B', lane: 'road' },
    { id: 'r2', from: 'B', to: 'C', lane: 'road' },
    { id: 'r3', from: 'A', to: 'D', lane: 'road' },
    { id: 'r4', from: 'D', to: 'C', lane: 'road' }
  ];
}
function scene(opt) {
  const o = opt || {};
  const WA = mkWA(o);
  if (o.noHaul !== true) load(HAUL, WA, 'haul-risk.js');
  load(o.src || RC, WA, 'route-recompute.js');
  return WA;
}

// ── 判据函数（负控制共用同一份，不另写）─────────────────────────
// D8：重算后的最短路绝不经过任何断点
function noCutThrough(src) {
  const WA = scene({ cut: { r_ac: { kind: 'bridge-collapse', severity: 3 } }, src: src });
  const r = WA.routeRecompute.recompute({ from: 'A', to: 'C' });
  if (!r || r.ok !== true) return false;
  return r.path.indexOf('r_ac') < 0;
}
// D10：绕行代价必须从 haul-risk 的费率表读出来
function costFromHaul(src) {
  const WA = scene({ cut: { r_ac: { kind: 'bridge-collapse', severity: 3 } }, src: src });
  const r = WA.routeRecompute.recompute({ from: 'A', to: 'C', qty: 100 });
  if (!r || r.ok !== true) return false;
  const c = r.cost, T = WA.haulRisk.TERRAIN;
  if (!c || c.ok !== true) return false;
  return c.worstTerrain === '山路' && c.rate >= T['山路'] && c.expectedLoss >= 1;
}
// D9：同一路网正序 / 反序 / 重复调用，最短路必须一致（全序可复算）
function orderStable(src) {
  const WA = scene({ src: src });
  const list = twinRoads();
  const r1 = WA.routeRecompute.recompute({ from: 'A', to: 'C', roads: list });
  const r2 = WA.routeRecompute.recompute({ from: 'A', to: 'C', roads: list.slice().reverse() });
  const r3 = WA.routeRecompute.recompute({ from: 'A', to: 'C', roads: list });
  if (!r1.ok || !r2.ok || !r3.ok) return false;
  const k1 = r1.path.join('>'), k2 = r2.path.join('>'), k3 = r3.path.join('>');
  return k1 === 'r1>r2' && k1 === k2 && k1 === k3;
}
// D4：两个源都缺席时必须报 roads-absent（不编路）
function roadsAbsentOk(src) {
  const WA = scene({ atlas: null, doc: null, src: src });
  const r = WA.routeRecompute.roads();
  return !!r && r.ok === false && r.reason === 'roads-absent';
}
// D5：断点必须带上成因摘要（只说「断了」等于没说）
function ruptureOk(src) {
  const WA = scene({ cut: { r_ac: { kind: 'bridge-collapse', severity: 3 } }, src: src });
  const r = WA.routeRecompute.blocked();
  if (!r || r.ok !== true || r.count !== 1) return false;
  const x = r.blocked[0];
  return x.id === 'r_ac' && !!x.rupture && x.rupture.kind === 'bridge-collapse' && x.rupture.severity === 3;
}

// ── D 引擎行为 ──────────────────────────────────────────────────
console.log('D 引擎行为（真 haul-risk + 真 BFS）');
{
  const WA = scene({ doc: { roads: [{ id: 'm_only', from: 'X', to: 'Y', lane: 'road' }] } });
  const r = WA.routeRecompute.roads();
  a(r.ok === true && r.source === 'atlas' && r.roads.length === 3
    && !r.roads.some(function (x) { return x.id === 'm_only'; }),
    'D1: atlas 优先 —— 有 atlas 就不看地图文档（source=atlas，' + r.roads.length + ' 条）');
}
{
  const rows = defaultRoads().concat([{ id: 'shp-path:3', from: '', to: '', lane: '', status: 'transit' }]);
  const WA = scene({ atlas: rows });
  const r = WA.routeRecompute.roads();
  a(r.ok === true && r.count === 3 && !r.roads.some(function (x) { return x.id === 'shp-path:3'; }),
    'D2: 几何边（没有 from/to）被丢掉 —— 坐标不是端点，不拿它冒充路网');
}
{
  const WA = scene({ atlas: null, doc: { roads: [{ id: 'm1', from: 'X', to: 'Y', lane: 'road' }] } });
  const r = WA.routeRecompute.roads();
  a(r.ok === true && r.source === 'map-editor' && r.count === 1,
    'D3: atlas 缺席 ⇒ 退地图文档（source=map-editor）');
}
a(roadsAbsentOk() === true, 'D4: 两源都缺席 ⇒ roads-absent（不编一条假路）');
a(ruptureOk() === true, 'D5: 断点入表并带成因摘要（kind + severity）');
{
  const WA = scene({ noGeo: true });
  const r = WA.routeRecompute.blocked();
  a(r.ok === false && r.reason === 'geo-absent' && WA.routeRecompute.stat().faults['geo-absent'] === 1,
    'D6: 没有地貌引擎 ⇒ geo-absent（不猜断点），且计进 faults');
}
{
  const WA = scene({ cut: { r_ac: { kind: 'bridge-collapse', severity: 3 } } });
  const r = WA.routeRecompute.recompute({ from: 'A', to: 'C', qty: 100 });
  a(r.ok === true && r.path.join('>') === 'r_ab>r_bc' && r.hops === 2
    && r.detour.beforeHops === 1 && r.detour.afterHops === 2 && r.detour.extraHops === 1
    && r.detour.rerouted === true && r.detour.beforePath.join('>') === 'r_ac',
    'D7: 直连断了 ⇒ 绕 A—B—C：段数 1→2，extraHops=1，rerouted=true，beforePath 留证');
}
a(noCutThrough() === true, 'D8: 重算后的最短路**绝不经过**任何断点');
a(orderStable() === true, 'D9: 正序 / 反序 / 重复调用得到同一条路（全序可复算，不掷骰）');
a(costFromHaul() === true, 'D10: 绕行代价从 haul-risk 读 —— 最坏地形是「山路」，rate ≥ 0.12，至少损 1 件');
{
  const WA = scene({ cut: { r_ac: { kind: 'x', severity: 1 } }, noHaul: true });
  const r = WA.routeRecompute.recompute({ from: 'A', to: 'C' });
  a(r.ok === true && !!r.cost && r.cost.ok === false && r.cost.reason === 'haul-risk-absent',
    'D11: haul-risk 缺席 ⇒ 路照算、代价如实 null 并给理由（不编一个数）');
}
{
  const WA = scene({ cut: { r1: { kind: 'landslide', severity: 4 } } });
  const r = WA.routeRecompute.recompute({ from: 'A', to: 'C',
    roads: [{ id: 'r1', from: 'A', to: 'B' }, { id: 'r2', from: 'B', to: 'C' }] });
  a(r.ok === false && r.reason === 'unreachable' && r.blocked.length === 1 && r.beforeHops === 2,
    'D12: 断点把唯一通路切了 ⇒ unreachable，但仍报断点与「原路本该 2 段」');
}
{
  const WA = scene();
  const r = WA.routeRecompute.recompute({ to: 'C' });
  a(r.ok === false && r.reason === 'missing-fields' && r.missing.indexOf('from') >= 0,
    'D13: 缺起点整笔拒收（不拿空串当节点）');
}
{
  const WA = scene();
  const r = WA.routeRecompute.recompute({ from: 'B', to: 'B' });
  a(r.ok === true && r.hops === 0 && r.path.length === 0 && r.cost.ok === true && r.cost.rate === 0,
    'D14: 起终点相同 ⇒ 0 段、空路、代价 0（不是报错）');
}
{
  const WA = scene({ cut: { r_zz: { kind: 'flood', severity: 2 } } });
  const r = WA.routeRecompute.recompute({ from: 'A', to: 'C' });
  a(r.ok === true && r.path.join('>') === 'r_ac' && r.detour.rerouted === false && r.detour.extraHops === 0,
    'D15: 断点不在原路上 ⇒ rerouted=false、extraHops=0（没绕就不许说绕了）');
}

// ── E 边界 ──────────────────────────────────────────────────────
console.log('E 边界');
{
  const rows = [{ id: 'ok1', from: 'X', to: 'Y', lane: 'road' },
    { id: 'bad1', from: '', to: 'Y', lane: 'road' },
    { id: 'bad2', from: 'X', to: '', lane: 'road' },
    { id: '', from: 'X', to: 'Y', lane: 'road' }];
  const WA = scene({ atlas: rows });
  const r = WA.routeRecompute.roads();
  a(r.ok === true && r.count === 1 && r.roads[0].id === 'ok1',
    'E1: 只收 id/from/to 三者齐全的行（缺一即丢）');
}
{
  const WA = scene({ atlas: [{ id: 'r_x', from: 'A', to: 'C', lane: 'road', terrain: '雪岭' }] });
  const r = WA.routeRecompute.recompute({ from: 'A', to: 'C' });
  a(r.ok === true && r.cost.ok === true && r.cost.worstTerrain === '雪岭',
    'E2: terrain 字段优先于 lane 翻译（真地形不许被车道覆盖）');
}
{
  const WA = scene({ cut: { r_ac: { kind: 'x', severity: 1 } } });
  WA.routeRecompute.recompute({ from: 'A', to: 'C' });
  WA.routeRecompute.recompute({ from: 'A', to: 'C' });
  const st = WA.routeRecompute.stat();
  a(st.recomputes === 2 && st.lastReason === 'rerouted' && st.blockedCalls >= 2 && st.blockedSeen >= 2,
    'E3: stat 计到真数（recomputes=2，blockedSeen 每次都被看到）');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据函数，破坏源码后应变红）');
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
{
  const s1 = cut(RC, 'const after = shortest(src.roads, from, to, cutIds);',
    'const after = shortest(src.roads, from, to, null);', 'skip');
  a(noCutThrough(s1) === false, 'N1: 重算时不过滤断点 ⇒「最短路不经过断点」变红');
}
{
  const s2 = cut(RC, 'return { ok: true, rate: p.rate, expectedLoss: p.expectedLoss, worstTerrain: worst, perHop: perHop };',
    'return { ok: true, rate: 0.05, expectedLoss: 0, worstTerrain: worst, perHop: perHop };', 'cost');
  a(costFromHaul(s2) === false, 'N2: 代价写死 0.05 ⇒「从 haul-risk 读」变红（山路 0.12 对不上）');
}
{
  const s3 = cut(RC, '      adj[k].sort(function (x, y) { return x.to < y.to ? -1 : (x.to > y.to ? 1 : (x.id < y.id ? -1 : 1)); });',
    '', 'order');
  a(orderStable(s3) === false, 'N3: 拿掉邻接表排序 ⇒ 反序输入换一条路 ⇒「可复算」变红');
}
{
  const s4 = cut(RC, "    return { ok: false, reason: 'roads-absent' };",
    "    return { ok: true, source: 'given', count: 1, roads: [{ id: 'fake', from: 'A', to: 'B', lane: 'road', terrain: '' }] };", 'absent');
  a(roadsAbsentOk(s4) === false, 'N4: 无源时编一条假路 ⇒「roads-absent」变红（页面会显示假通）');
}
{
  const s5 = cut(RC, "            ? { kind: String(p.rupture.kind || ''), severity: Number(p.rupture.severity) || 0 } : null",
    '            ? null : null', 'rupture');
  a(ruptureOk(s5) === false, 'N5: 断点不带成因 ⇒「带成因摘要」变红');
}

// ── F 产品读面（页面真读）───────────────────────────────────────
//   引擎算得再对，没人读就是死码。这一面治「引擎写好了、页面从不调」：
//   static-only 的读面在 module-cycle 里会被判「零读 ns」，本段先在本锁里咬住。
console.log('F 产品读面（地图页真读 routeRecompute）');
const MP = fs.readFileSync(path.join(BASE, 'ui/pages/map-page.js'), 'utf8');
function readsRoute(src) {
  return src.indexOf('const rr = WA.routeRecompute;') >= 0
    && src.indexOf("'<section><h3>路网与断点</h3>' + roadBoard() + '</section>'") >= 0;
}
a(readsRoute(MP), 'F1: 地图页把 roadBoard() 真挂进 render 返回体（不是只定义不调用）');
a(MP.indexOf('localGazette, peopleBoard, roadBoard,') >= 0,
  'F2: panelMapPage 导出 roadBoard（给锁与诊断留一个读口）');
{
  const WA = scene({ atlas: [{ id: 'r_ac', from: 'A', to: 'C', lane: 'road' }] });
  load(MP, WA, 'map-page.js');
  const b = WA.panelMapPage.roadBoard();
  a(b.indexOf('data-wa-road="board"') >= 0 && b.indexOf('路网 <b>1</b> 条') >= 0
    && b.indexOf('来源 atlas') >= 0,
    'F3: 在网时报真数（1 条 / 来源 atlas）—— 数与来源都取自引擎，页面不自己数');
}
{
  const WA = scene({});
  delete WA.routeRecompute;
  load(MP, WA, 'map-page.js');
  const b = WA.panelMapPage.roadBoard();
  a(b.indexOf('data-wa-road="absent"') >= 0 && b.indexOf('engines/route-recompute.js') >= 0,
    'F4: 引擎缺席时报读数缺口并点名文件（不画一张空网假装「本来就没路」）');
}
{
  const s6 = cut(MP, 'const rr = WA.routeRecompute;', 'const rr = WA.__none;', 'page-read');
  a(readsRoute(s6) === false, 'N6: 页面不读引擎（改读一个不存在的 ns）⇒「真挂进渲染」变红');
}
console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);
