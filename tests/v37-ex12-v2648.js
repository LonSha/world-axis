#!/usr/bin/env node
// WorldAxis tests/v37-ex12-v2648.js (v2.648.0) — EXV37-12 记忆磨损 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「记忆会淡」最容易死在五种假绿上：
//     ① **不磨损**：三年前与昨天一样清楚（时间不推任何东西）；
//     ② **一次全糊**：细节与结论同时糊掉，于是「发生过什么」也答不出；
//     ③ **l0 也糊**：当下发生的事被时间抹掉（最该清楚的反而最糊）；
//     ④ **同级不一致**：同一层、同天数，两条记忆淡得不一样（不可复算）；
//     ⑤ **模糊靠随机**：每次回想结果不同，判据抓不住。
//   本锁对五面各咬一条，并咬**另一侧**（该留的结论必须留、该答的必须答得出）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 装载面：七处接线逐处点名 + 四个常量（跨度 / 档位 / 标签 / 泛称）。
//   B 同级同天数一致：fuzzOf 是纯函数，边界逐点复算（0/29/30/60/90/9999）。
//   C 细节先糊、结论后糊：档 1 只糊细节，档 2 才糊结论，档 3 只剩一句。
//   D l0 永不磨损：跨度 0 ⇒ 档 0；同一次 wear 里 l1 已糊、l0 完好（对照组）。
//   E 仍能答「发生过什么」：任何档位 what 非空；细节只在档 0 答得出。
//   F 拒收面：missing-fields / bad-tier / bad-days / already-exists / missing-id / not-found / disabled。
//   G 容器上界：201 条 ⇒ 只留 200。
//   N 负控制：l0 跨度改成 30 / 细节判断推到档 2 / fuzzOf 掺调用序 ⇒ 对应判据必须变红。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function exists(rel) { return fs.existsSync(path.join(BASE, rel)); }
console.log('=== v37-ex12-v2648: EXV37-12 记忆磨损 ===');
const REL = 'engines/memory-wear.js';
const src = exists(REL) ? read(REL) : '';
a(exists(REL), 'A1: engines/memory-wear.js 在位');
a(read('index.js').indexOf("'engines/memory-wear.js'") >= 0, 'A2: index.js LOAD_ORDER 已接');
a(read('tests/run.js').indexOf("'engines/memory-wear.js'") >= 0, 'A3: tests/run.js LOAD 已接');
a(read('engines/tool-diag-tables.js').indexOf("'engines/memory-wear.js': 'memoryWear'") >= 0, 'A4: MODULE_EXPORTS 已接');
a(read('engines/action-desk-routes.js').indexOf("'memoryWear.stat'") >= 0, 'A5: ROUTES 有 stat（只读口）');
a(read('engines/action-desk-routes.js').indexOf("'memoryWear.remember'") >= 0, 'A6: ROUTES 有写口 remember');
a(read('engines/action-desk-routes.js').indexOf("'memoryWear.wear'") >= 0, 'A7: ROUTES 有写口 wear');
a(read('engines/action-desk-routes.js').indexOf("'memoryWear.recall'") >= 0, 'A8: ROUTES 有读口 recall');
a(read('core/store.js').indexOf('memoryWear: { "items": {} }') >= 0, 'A9: 骨架已在 defaultWorldState 物化');
a(read('core/store.js').indexOf("'memoryWear.items'") >= 0, 'A10: __BOUNDED_CAPS 已登记');
a(read('core/evict.js').indexOf("'memoryWear.items'") >= 0, 'A11: evict.SITES 已登记');
a(src.indexOf('WA.memoryWear = {') >= 0, 'A12: 自述命名空间 memoryWear 在位');
a(/module:\s*'memoryWear'/.test(src), 'A13: 设置面登记的 module 是真实命名空间');
a(src.indexOf('const CAP_ITEMS = 200;') >= 0, 'A14: 容器上界 200（与 __BOUNDED_CAPS / evict 同数）');
a(/const SPAN = \{ l0: 0, l1: 30, l2: 90, l3: 180 \}/.test(src),
  'A15: 四个跨度写在一处（l0 = 0 是「永不磨损」的锚点，不是漏写）');
a(/const FUZZ_LABEL = \['清晰', '细节模糊', '只剩大意', '只记得发生过'\]/.test(src),
  'A16: 四档标签写在一处（页面只许引用，不许自己编号）');
a(/const BLUR = \{ who: '某个人', where: '某个地方', when: '那阵子', count: '一些' \}/.test(src),
  'A17: 四类细节的泛称写在一处（不各写一套模糊词）');
a(src.indexOf('Math.random') >= 0 && src.indexOf('fuzzOf') >= 0 && src.indexOf('__bump') < 0,
  'A18: 档位由纯函数算出（源码里没有第二处随机参与磨损）');
require('./mock.js');
const WA = global.WorldAxis;
if (!WA.store) require('../core/store.js');
if (!WA.clock) require('../core/clock.js');
if (!WA.inputGuard) require('../core/input-guard.js');
if (!WA.memoryWear) require('../engines/memory-wear.js');
const MW = WA.memoryWear;
a(!!MW && typeof MW.remember === 'function' && typeof MW.wear === 'function' && typeof MW.recall === 'function',
  'A19: 装载后 remember / wear / recall 三个口都在');
function fresh() {
  WA.store.transact(function (d) { d.memoryWear = { items: {} }; }, 'v37ex12:reset');
  MW.setSettings({ enabled: true });
}

// ── B 同级同天数一致（纯函数复算）──────────────────────────────────────
console.log('B 同级同天数一致');
{
  const cases = [
    ['l1', 0, 0], ['l1', 29, 0], ['l1', 30, 1], ['l1', 60, 2], ['l1', 90, 3], ['l1', 9999, 3],
    ['l2', 89, 0], ['l2', 90, 1], ['l2', 270, 3], ['l3', 179, 0], ['l3', 180, 1], ['l3', 360, 2]
  ];
  const bad = cases.filter(function (c) { return MW.fuzzOf(c[0], c[1]) !== c[2]; });
  a(bad.length === 0, 'B1 十二个边界逐点复算（' + cases.length + ' 例全中）' + (bad.length ? '：' + JSON.stringify(bad) : ''));
  a(MW.fuzzOf('l1', 45) === MW.fuzzOf('l1', 45), 'B2 同层同天数两次调用同档（纯函数，不掺状态）');
  fresh();
  MW.remember({ id: 'w-a', tier: 'l1', conclusion: '甲在西市买过一匹布' });
  MW.remember({ id: 'w-b', tier: 'l1', conclusion: '乙在东门丢过一只鞋' });
  MW.wear({ days: 45 });
  const fa = MW.recall({ id: 'w-a' }).fuzz, fb = MW.recall({ id: 'w-b' }).fuzz;
  a(fa === 1 && fb === 1, 'B3 两条 l1 各过 45 天：同档 1（实 ' + fa + ' / ' + fb + '）');
  a(fa === MW.fuzzOf('l1', 45), 'B4 存档里的档位与纯函数复算一致（45 天 ⇒ 1）');
  fresh();
  MW.remember({ id: 'w-c', tier: 'l2', conclusion: '丙在县衙递过状子' });
  MW.remember({ id: 'w-d', tier: 'l3', conclusion: '丁在北境见过雪' });
  MW.wear({ days: 100 });
  a(MW.recall({ id: 'w-c' }).fuzz === 1 && MW.recall({ id: 'w-d' }).fuzz === 0,
    'B5 同一 100 天，不同层级淡得不同（l2 ⇒ 1、l3 ⇒ 0：层级真的是尺度）');
}

// ── C 细节先糊、结论后糊 ───────────────────────────────────────────────
console.log('C 细节先糊、结论后糊');
{
  fresh();
  MW.remember({ id: 'c1', tier: 'l1', conclusion: '甲在西市买过一匹青布', who: '甲', where: '西市', when: '三月初', count: 1 });
  const r0 = MW.recall({ id: 'c1' });
  a(r0.fuzz === 0 && r0.what === '甲在西市买过一匹青布' && r0.details && r0.details.who === '甲',
    'C1 档 0：结论原文 + 细节齐全');
  MW.wear({ days: 30 });
  const r1 = MW.recall({ id: 'c1' });
  a(r1.fuzz === 1 && r1.details === null, 'C2 档 1：细节先糊（details = null）');
  a(r1.what === '甲在西市买过一匹青布', 'C3 档 1：**结论仍是原文**（先糊的不是结论）');
  a(r1.blurred && r1.blurred.who === '某个人' && r1.blurred.where === '某个地方',
    'C4 档 1：糊掉的细节有泛称可念（不是留空）');
  MW.wear({ days: 30 });
  const r2 = MW.recall({ id: 'c1' });
  a(r2.fuzz === 2 && r2.what === '甲在西市买过一匹…', 'C5 档 2：结论才糊（取前 8 字 + 省略号，实「' + r2.what + '」）');
  MW.wear({ days: 30 });
  const r3 = MW.recall({ id: 'c1' });
  a(r3.fuzz === 3 && r3.what === '有过这么一件事', 'C6 档 3：只剩一句「有过这么一件事」');
}

// ── D l0 永不磨损 ─────────────────────────────────────────────────────
console.log('D l0 永不磨损');
{
  fresh();
  a(MW.fuzzOf('l0', 99999) === 0, 'D1 fuzzOf(l0, 99999) = 0（跨度 0 ⇒ 永不磨损）');
  MW.remember({ id: 'd0', tier: 'l0', conclusion: '刚刚有人说要封市', who: '更夫', where: '鼓楼', when: '此刻', count: 2 });
  MW.remember({ id: 'd1', tier: 'l1', conclusion: '上个月有人说过同样的话', who: '更夫', where: '鼓楼', when: '上月', count: 2 });
  MW.wear({ days: 1000 });
  const l0 = MW.recall({ id: 'd0' }), l1 = MW.recall({ id: 'd1' });
  a(l0.fuzz === 0 && l0.details && l0.details.who === '更夫' && l0.what === '刚刚有人说要封市',
    'D2 同一次 wear 里 l0 完好（细节与结论都在）');
  a(l1.fuzz === 3 && l1.details === null, 'D3 对照组：同一次 wear 里 l1 已糊到档 3');
}

// ── E 仍能答「发生过什么」──────────────────────────────────────────────
console.log('E 仍能答「发生过什么」');
{
  fresh();
  MW.remember({ id: 'e1', tier: 'l1', conclusion: '有人在河堤上埋过东西', who: '不知名的人', where: '河堤', when: '去年', count: 3 });
  const levels = [];
  for (let i = 0; i < 4; i++) {
    const r = MW.recall({ id: 'e1' });
    levels.push({ fuzz: r.fuzz, what: r.what, details: r.details, ansWhat: r.answerable.what, ansDetails: r.answerable.details });
    MW.wear({ days: 30 });
  }
  a(levels.every(function (x) { return typeof x.what === 'string' && x.what.length > 0; }),
    'E1 四个档位的 what 全部非空（忘掉的是细节，不是这件事存在过）');
  a(levels.every(function (x) { return x.ansWhat === true; }), 'E2 四个档位 answerable.what 恒为 true');
  a(levels[0].ansDetails === true && levels.slice(1).every(function (x) { return x.ansDetails === false; }),
    'E3 细节只在档 0 答得出（档 1 起 answerable.details = false）');
}

// ── F 拒收面 ──────────────────────────────────────────────────────────
console.log('F 拒收面');
{
  fresh();
  a(MW.remember({ conclusion: '没有层级' }).reason === 'missing-fields', 'F1 缺层级 ⇒ missing-fields');
  a(MW.remember({ tier: 'l1' }).reason === 'missing-fields', 'F2 缺结论 ⇒ missing-fields');
  a(MW.remember({ tier: 'l9', conclusion: '不存在的层级' }).reason === 'bad-tier', 'F3 不认的层级 ⇒ bad-tier');
  a(MW.wear({ days: 0 }).reason === 'bad-days', 'F4 天数 0 ⇒ bad-days');
  a(MW.wear({ days: -3 }).reason === 'bad-days', 'F5 天数 -3 ⇒ bad-days');
  a(MW.wear({ days: 1.5 }).reason === 'bad-days', 'F6 天数 1.5 ⇒ bad-days（只收正整数）');
  a(MW.wear({ days: 'x' }).reason === 'bad-days', 'F7 天数非数 ⇒ bad-days');
  MW.remember({ id: 'f-dup', tier: 'l2', conclusion: '登记一次' });
  a(MW.remember({ id: 'f-dup', tier: 'l2', conclusion: '再登记一次' }).reason === 'already-exists',
    'F8 同 id 再登记 ⇒ already-exists（不覆盖旧账）');
  a(MW.recall({}).reason === 'missing-id', 'F9 recall 不带 id ⇒ missing-id');
  a(MW.recall({ id: 'nope' }).reason === 'not-found', 'F10 不存在的 id ⇒ not-found');
  MW.setSettings({ enabled: false });
  a(MW.remember({ tier: 'l1', conclusion: '关掉以后' }).reason === 'disabled', 'F11 关掉引擎 ⇒ remember 拒收 disabled');
  a(MW.wear({ days: 30 }).reason === 'disabled', 'F12 关掉引擎 ⇒ wear 拒收 disabled');
  MW.setSettings({ enabled: true });
}

// ── G 容器上界 ────────────────────────────────────────────────────────
console.log('G 容器上界');
{
  fresh();
  for (let i = 0; i < 201; i++) MW.remember({ id: 'g' + i, tier: 'l1', conclusion: '第 ' + i + ' 条旧事' });
  a(MW.list().count === 200, 'G1 201 条只留 200 条（实 ' + MW.list().count + '）');
  a(MW.CAP_ITEMS === 200 && MW.TIERS.join(',') === 'l0,l1,l2,l3', 'G2 上界与层级表从引擎读出');
}

// ── N 负控制（真源码破坏，两向）────────────────────────────────────────
console.log('N 负控制');
{
  function broken(from, to, base) {
    const c = base || src;
    const n = c.split(from).length - 1;
    a(n === 1, 'N0 破坏锚点恰中 1 次：' + from.slice(0, 44));
    return c.split(from).join(to);
  }
  const orig = read(REL);
  function run(codeText, fn) {
    const p = path.join(BASE, '.tmp-memory-wear.js');
    fs.writeFileSync(p, codeText);
    try { return fn(p); } finally { try { fs.unlinkSync(p); } catch (e) { /* 已清 */ } }
  }
  function loadFrom(p) {
    delete require.cache[require.resolve(p)];
    const save = WA.memoryWear;
    delete WA.memoryWear;
    require(p);
    const got = WA.memoryWear;
    WA.memoryWear = save;
    return got;
  }
  // N1：把 l0 的跨度改成 30 ⇒ l0 也会磨损（D1/D2 必须变红）
  const b1 = broken('  const SPAN = { l0: 0, l1: 30, l2: 90, l3: 180 };', '  const SPAN = { l0: 30, l1: 30, l2: 90, l3: 180 };');
  const MW1 = run(b1, loadFrom);
  a(MW1.fuzzOf('l0', 1000) === 3, 'N1 把 l0 跨度改成 30 ⇒ 当下的事也被磨到档 3（D1/D2 会红：实 ' + MW1.fuzzOf('l0', 1000) + '）');
  // N2：把细节判断推到档 2 ⇒ 档 1 的细节还在（C2 必须变红）
  const b2 = broken('    const details = (f >= 1) ? null :', '    const details = (f >= 2) ? null :');
  const MW2 = run(b2, loadFrom);
  fresh();
  MW2.remember({ id: 'n2', tier: 'l1', conclusion: '细节该先糊', who: '甲', where: '西市' });
  MW2.wear({ days: 30 });
  const rn2 = MW2.recall({ id: 'n2' });
  a(rn2.fuzz === 1 && rn2.details !== null, 'N2 细节判断推到档 2 ⇒ 档 1 细节仍在（C2 会红）');
  // N3：fuzzOf 掺调用序 ⇒ 同层同天数不再一致（B2 必须变红）
  const b3a = broken('  function fuzzOf(tier, days) {', '  let __bump = 0;\n  function fuzzOf(tier, days) {');
  const b3 = broken('    return Math.min(MAX_FUZZ, Math.floor(d / span));',
    '    return Math.min(MAX_FUZZ, Math.floor(d / span) + (__bump++ % 2));', b3a);
  const MW3 = run(b3, loadFrom);
  const x1 = MW3.fuzzOf('l1', 45), x2 = MW3.fuzzOf('l1', 45);
  a(x1 !== x2, 'N3 fuzzOf 掺调用序 ⇒ 同层同天数两次不同档（B2 会红：实 ' + x1 + ' / ' + x2 + '）');
  // N0 收尾：真源码逐字还原
  a(read(REL) === orig, 'N4 负控制全程未改真源码（逐字比对，sha256 ' + crypto.createHash('sha256').update(read(REL)).digest('hex').slice(0, 12) + '）');
}
console.log('\nV37-EX12-V2648: ' + (fail ? 'FAIL ' + fail + ' / ' : 'pass（') + pass + (fail ? '' : ' 项）'));
process.exitCode = fail ? 1 : 0;