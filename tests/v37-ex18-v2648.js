#!/usr/bin/env node
// WorldAxis tests/v37-ex18-v2648.js (v2.648.0) — EXV37-18 玩家可干预度实测 专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   `controllability` 是声明式的（哪些开关能关），**从不说玩家这一轮改成了什么**。
//   「这局可控」于是只是一句自我评价。四种假绿都能骗过读源码：
//     ① **只报比率不报分子分母**：0.5 是 1/2 还是 5/10，没人复算得了；
//     ② **0/0 当 100%（或直接跳过零干预轮）**：没说话的轮次被静默抹掉；
//     ③ **落点没有出处**：`land()` 随口记一句「世界变了」，不点名是哪个引擎报的；
//     ④ **说了没进正文的不点名**：blind 只给个数。
//   每条负控制都「恰中 1 次」。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：五个口 / 零 localStorage / 出处判定走真 WA / 账本在 store。
//   D 引擎行为：登记、比例、盲区点名、幂等、出处校验、零干预轮、重登记替换、空文本、每轮分子分母。
//   E 边界：缺 turn / 超量 / disabled / store 不可用 / 未知指令 / 无轮。
//   N 负控制：0/0 报 0 / 不校验出处 / 不查重复 / blind 不点名 / 空文本占分母 / 汇总丢每轮读数。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

const SRC = fs.readFileSync(path.join(BASE, 'engines/intervention-meter.js'), 'utf8');
const T0 = 1700000000000;
console.log('=== v37-ex18-v2648: EXV37-18 玩家可干预度实测 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(['function declare(', 'function land(', 'function measure(', 'function blind(', 'function read(']
  .every(function (k) { return SRC.indexOf(k) >= 0; }),
  'A1: 五个口各就各位（declare / land / measure / blind / read）');
a(SRC.indexOf('localStorage') < 0, 'A2: 零 localStorage（账本进 store）');
a(SRC.indexOf('function sourceAlive(') >= 0 && SRC.indexOf('WA[bare] || WA[camel]') >= 0,
  'A3: 出处判定查真 WA 上挂没挂这个引擎（不是查一张自写的名单）');
a(SRC.indexOf('WA.store.transact(') >= 0, 'A4: 写路径走 store.transact');

// ── 夹具 ────────────────────────────────────────────────────────
function mkWA(opt) {
  const o = opt || {};
  const data = {};
  const WA = {
    clock: { now: function () { return T0; } },
    // 让 sourceAlive('injury-state') 为真：真引擎在 WA 上的键名就是 injuryState。
    injuryState: { ok: true },
    store: {
      get: function () { return data; },
      transact: function (fn) {
        const draft = JSON.parse(JSON.stringify(data));
        const r = fn(draft);
        if (r === false) return false;
        Object.keys(data).forEach(function (k) { delete data[k]; });
        Object.keys(draft).forEach(function (k) { data[k] = draft[k]; });
        return true;
      }
    }
  };
  if (o.noStore === true) delete WA.store;
  return WA;
}
function load(src, WA) { vm.runInNewContext(src, { window: { WorldAxis: WA } }, { filename: 'intervention-meter.js' }); return WA; }
function scene(opt) { return load(SRC, mkWA(opt)); }
function threeOrders() {
  return [{ id: 'o1', text: '把门锁上' }, { id: 'o2', text: '叫阿岚过来', target: '阿岚' }, { id: 'o3', text: '烧掉那封信' }];
}

// ── D 引擎行为 ──────────────────────────────────────────────────
{
  const WA = scene({});
  const r = WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders(), at: T0 });
  a(r.ok === true && r.declared === 3 && r.ids.join(',') === 'o1,o2,o3',
    'D1: 登记三条指令（id 原样保留、顺序不乱）');
}
{
  const WA = scene({});
  WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders(), at: T0 });
  const m = WA.interventionMeter.measure({ turn: 'T1' });
  a(m.ok === true && m.declared === 3 && m.landed === 0 && m.ratio === 0 && m.blindCount === 3,
    'D2: 一条都没落地 ⇒ 分子 0 / 分母 3 / 比率 0（三个数同时给，不许只给比率）');
}
{
  const WA = scene({});
  WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders(), at: T0 });
  WA.interventionMeter.land({ turn: 'T1', id: 'o2', source: 'injury-state', what: '阿岚的伤推进一格', at: T0 });
  const m = WA.interventionMeter.measure({ turn: 'T1' });
  a(m.landed === 1 && m.ratio === 0.333 && m.blindCount === 2
    && m.landedRows[0].source === 'injury-state',
    'D3: 落地一条 ⇒ 1/3 = 0.333，落点行带出处（source 与 what 都留痕）');
}
{
  const WA = scene({});
  WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders(), at: T0 });
  WA.interventionMeter.land({ turn: 'T1', id: 'o1', source: 'injury-state', at: T0 });
  const again = WA.interventionMeter.land({ turn: 'T1', id: 'o1', source: 'injury-state', at: T0 + 1 });
  const m = WA.interventionMeter.measure({ turn: 'T1' });
  a(again.ok === false && again.reason === 'already-landed' && again.at === T0 && m.landed === 1,
    'D4: 同一条指令重复记落点 ⇒ already-landed，且不改账（分子仍是 1）');
}
{
  const WA = scene({});
  WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders(), at: T0 });
  const r = WA.interventionMeter.land({ turn: 'T1', id: 'o1', source: 'no-such-engine', at: T0 });
  const m = WA.interventionMeter.measure({ turn: 'T1' });
  a(r.ok === false && r.reason === 'source-absent' && r.source === 'no-such-engine' && m.landed === 0,
    'D5: 出处不存在 ⇒ source-absent 拒收（「世界变了」这句话本身不是证据）');
}
{
  const WA = scene({});
  WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders(), at: T0 });
  const r = WA.interventionMeter.land({ turn: 'T1', id: 'o1', at: T0 });
  a(r.ok === false && r.reason === 'missing-source',
    'D6: 不带出处不许记落点（missing-source）');
}
{
  const WA = scene({});
  const d = WA.interventionMeter.declare({ turn: 'T0', orders: [], at: T0 });
  const m = WA.interventionMeter.measure({ turn: 'T0' });
  a(d.ok === true && d.declared === 0 && d.zeroOrders === true
    && m.declared === 0 && m.landed === 0 && m.ratio === null && m.note === 'zero-orders',
    'D7: 零干预轮**照样登记**：0/0 给不出比率 ⇒ ratio=null + zero-orders（不报 0%、不跳过）');
}
{
  const WA = scene({});
  WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders(), at: T0 });
  const b1 = WA.interventionMeter.blind({ turn: 'T1' });
  a(b1.count === 3 && b1.text.indexOf('把门锁上') >= 0 && b1.text.indexOf('阿岚') >= 0,
    'D8a: blind 非空时逐条点名（把原话贴出来，不许只报个数）');
  WA.interventionMeter.land({ turn: 'T1', id: 'o1', source: 'injury-state', at: T0 });
  WA.interventionMeter.land({ turn: 'T1', id: 'o2', source: 'injury-state', at: T0 });
  WA.interventionMeter.land({ turn: 'T1', id: 'o3', source: 'injury-state', at: T0 });
  const b2 = WA.interventionMeter.blind({ turn: 'T1' });
  a(b2.count === 0 && b2.text.indexOf('全部落地') >= 0,
    'D8b: 全落地时如实说「全部落地」（不是闭嘴不提）');
}
{
  const WA = scene({});
  WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders(), at: T0 });
  WA.interventionMeter.land({ turn: 'T1', id: 'o1', source: 'injury-state', at: T0 });
  WA.interventionMeter.declare({ turn: 'T2', orders: [{ id: 'a', text: '等三天' }], at: T0 + 1 });
  const r = WA.interventionMeter.read();
  a(r.ok === true && r.turns === 2 && r.rows.length === 2
    && r.rows[0].declared === 3 && r.rows[0].landed === 1 && r.rows[0].ratio === 0.333
    && r.rows[1].declared === 1 && r.rows[1].landed === 0
    && r.declared === 4 && r.landed === 1 && r.ratio === 0.25,
    'D9: read() **每轮都给分子分母**，另给总账（1/4=0.25 能逐轮回算）');
}
{
  const WA = scene({});
  WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders(), at: T0 });
  WA.interventionMeter.declare({ turn: 'T1', orders: [{ id: 'x', text: '改主意了' }], at: T0 + 1 });
  const m = WA.interventionMeter.measure({ turn: 'T1' });
  a(m.declared === 1 && m.blind[0].id === 'x',
    'D10: 同轮重登记是**替换**不是累加（重说一遍不许被算成两轮的量）');
}
{
  const WA = scene({});
  WA.interventionMeter.declare({ turn: 'T1', orders: [{ id: 'o1', text: '开门' }, { id: 'o2', text: '   ' }, { text: '' }], at: T0 });
  const m = WA.interventionMeter.measure({ turn: 'T1' });
  a(m.declared === 1 && m.ratio === 0,
    'D11: 空指令不占分母（「说了」必须是真说了话）');
}
{
  const WA = scene({});
  WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders(), at: T0 });
  const r = WA.interventionMeter.land({ turn: 'T1', id: 'zzz', source: 'injury-state', at: T0 });
  a(r.ok === false && r.reason === 'unknown-order' && r.id === 'zzz',
    'D12: 落点在一条没说过的话上 ⇒ unknown-order');
}
{
  const WA = scene({});
  const r = WA.interventionMeter.land({ turn: 'T404', id: 'o1', source: 'injury-state', at: T0 });
  a(r.ok === false && r.reason === 'no-round',
    'D13: 没登记过的轮次不许记落点（no-round）');
}

// ── E 边界 ──────────────────────────────────────────────────────
{
  const WA = scene({});
  const d = WA.interventionMeter.declare({ orders: threeOrders() });
  const m = WA.interventionMeter.measure({});
  const l = WA.interventionMeter.land({ id: 'o1', source: 'injury-state' });
  a(d.reason === 'no-turn' && m.reason === 'no-turn' && l.reason === 'no-turn',
    'E1: 缺轮次号三个写读口全拒（不许默认塞进某一轮）');
}
{
  const WA = scene({});
  const many = [];
  for (let i = 0; i < 41; i++) many.push({ id: 'o' + i, text: '指令' + i });
  const r = WA.interventionMeter.declare({ turn: 'T1', orders: many });
  a(r.ok === false && r.reason === 'too-many-orders' && r.got === 41 && r.cap === 40,
    'E2: 单轮超量拒收，并把 got / cap 都交回去');
}
{
  const WA = mkWA({});
  WA.settingsBus = { read: function () { return { enabled: false }; }, normalize: function (r, v) { return v; } };
  const W2 = load(SRC, WA);
  const d = W2.interventionMeter.declare({ turn: 'T1', orders: threeOrders() });
  const m = W2.interventionMeter.measure({ turn: 'T1' });
  a(d.reason === 'disabled' && m.reason === 'disabled',
    'E3: 关着时读写都如实拒收');
}
{
  const WA = scene({ noStore: true });
  const r = WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders() });
  a(r.ok === false && r.reason === 'store-unavailable',
    'E4: store 不可用时登记如实失败（不假装记下了）');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据函数，破坏源码后应变红）');
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
function zeroRatioNull(src) {
  const WA = load(src, mkWA({}));
  WA.interventionMeter.declare({ turn: 'T0', orders: [] });
  const m = WA.interventionMeter.measure({ turn: 'T0' });
  return m.declared === 0 && m.ratio === null && m.note === 'zero-orders';
}
{
  const s = cut(SRC, '      ratio: declared ? Number((hit.length / declared).toFixed(3)) : null,',
    '      ratio: declared ? Number((hit.length / declared).toFixed(3)) : 1,', 'zero-ratio');
  a(zeroRatioNull(s) === false, 'N1: 0/0 当 100% ⇒「零干预轮不许编比率」变红');
}
function sourceChecked(src) {
  const WA = load(src, mkWA({}));
  WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders() });
  const r = WA.interventionMeter.land({ turn: 'T1', id: 'o1', source: 'no-such-engine' });
  return r.ok === false && r.reason === 'source-absent';
}
{
  const s = cut(SRC, "    if (!sourceAlive(source)) {\n      // 出处不存在的「世界变了」是自证：拒收，并如实说点名了谁。\n      stat.refused++; stat.lastReason = 'source-absent';\n      return { ok: false, reason: 'source-absent', source: source };\n    }\n",
    '', 'source-check');
  a(sourceChecked(s) === false, 'N2: 不校验出处 ⇒「落点必须有出处」变红');
}
function landIdempotent(src) {
  const WA = load(src, mkWA({}));
  WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders() });
  WA.interventionMeter.land({ turn: 'T1', id: 'o1', source: 'injury-state' });
  const again = WA.interventionMeter.land({ turn: 'T1', id: 'o1', source: 'injury-state' });
  return again.ok === false && again.reason === 'already-landed';
}
{
  const s = cut(SRC, "    if (round.landed && round.landed[id]) {\n      stat.refused++; stat.lastReason = 'already-landed';\n      return { ok: false, reason: 'already-landed', id: id, at: round.landed[id].at };\n    }\n",
    '', 'land-idem');
  a(landIdempotent(s) === false, 'N3: 不查重复落点 ⇒「同一条只落一次」变红');
}
function blindNamed(src) {
  const WA = load(src, mkWA({}));
  WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders() });
  const b = WA.interventionMeter.blind({ turn: 'T1' });
  return b.count === 3 && b.text.indexOf('把门锁上') >= 0;
}
{
  const s = cut(SRC, "        ? ('说了没进正文的有 ' + m.blindCount + ' 条：' + m.blind.map(function (x) { return '「' + x.text + '」'; }).join('、'))",
    "        ? ('说了没进正文的有 ' + m.blindCount + ' 条')", 'blind-name');
  a(blindNamed(s) === false, 'N4: blind 不点名 ⇒「说了没落地要点名」变红');
}
function emptyNotCounted(src) {
  const WA = load(src, mkWA({}));
  WA.interventionMeter.declare({ turn: 'T1', orders: [{ id: 'o1', text: '开门' }, { id: 'o2', text: '   ' }] });
  return WA.interventionMeter.measure({ turn: 'T1' }).declared === 1;
}
{
  const s = cut(SRC, "      if (!text) return;                      // 空指令不是「说了」，不占分母",
    '      // (空指令也进分母)', 'empty-text');
  a(emptyNotCounted(s) === false, 'N5: 空指令进分母 ⇒「说了才算」变红（分母被虚数撑大）');
}
function rowsHaveBoth(src) {
  const WA = load(src, mkWA({}));
  WA.interventionMeter.declare({ turn: 'T1', orders: threeOrders() });
  WA.interventionMeter.land({ turn: 'T1', id: 'o1', source: 'injury-state' });
  const r = WA.interventionMeter.read();
  return r.rows[0].declared === 3 && r.rows[0].landed === 1 && r.rows[0].ratio === 0.333
    && r.declared === 3 && r.landed === 1;
}
{
  const s = cut(SRC, '      return { turn: k, at: r.at, declared: ids.length, landed: hit.length,',
    '      return { turn: k, at: r.at, declared: 0, landed: hit.length,', 'per-turn');
  a(rowsHaveBoth(s) === false, 'N6: 汇总里每轮的分子分母被抹掉 ⇒「每轮必给分子分母」变红');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);