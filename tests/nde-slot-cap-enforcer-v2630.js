#!/usr/bin/env node
'use strict';
/**
 * tests/nde-slot-cap-enforcer-v2630.js — R315 有界槽位裁剪专锁（v2.630.0）
 *
 * ── 它治什么（缺口的现场量法）────────────────────────────────────────
 *   世界侧的四个「槽位族」（线程 / 引子 / 时钟 / 闪光）此前各自在各自的引擎里
 *   自己封顶：`thread-sprout` 只管 seed 的候选数，`plans` 只管步数，其余没有上限。
 *   于是同一个世界里「在途线程 40 条、可用引子 90 条」在读数上完全合法，而模型
 *   每轮只看得到最前面那几条 —— 后面那些既不会被读到、也不会被清掉，只是让存档变胖。
 *   更要紧的是：**没有统一的裁剪口径**，「保留哪几条」在不同族里标准不同（有的按时间、
 *   有的按紧迫度），人看着就是「世界自己也不知道该先做什么」。
 *
 * ── 缝合来源与纪律还原 ───────────────────────────────────────────────
 *   机制取自 NDE-V5 的 `enforceSlotCaps` + `SLOT_CAPS`。本仓把默认上限逐字保留
 *   （threads 12 / seeds 20 / clocks 12 / sparks 24 / cold 4），并保留原实现的
 *   **排序纪律**：线程 active 优先、引子按最近楼层、闪光按紧迫度（ready > brewing > casual）。
 *   出口是纯函数：返回四组裁剪结果 + report（每族 kept / dropped 各几），不写盘。
 *
 * ── 本锁钉五组 ──────────────────────────────────────────────────────
 *   A 装载面：LOAD 在列（在 engines/thread-sprout.js 之后）、registerModule 恰 1 次、
 *     导出面恰四键、五档默认上限与三档紧迫度逐字。
 *   B 裁剪面：四族**各一条真现场**（线程 active 优先、引子按楼层降序、时钟剔 resolved、
 *     闪光按紧迫度优先 + 冷项从尾部取），外加 report 的 kept/dropped 逐族对账。
 *   C 纯函数面：入参深比较前后相同、返回数组是新数组（改结果不动入参）、
 *     未给 caps 走默认、缺组返回空数组（不抛）。
 *   D 接线面：engines/thread-sprout.js 真调 slotCapEnforcer.enforce，且封顶判据
 *     仍按「kept >= 上限」拒收（行为逐字不变，只换成引擎裁）。
 *   N 负控制：三处真源码破坏（引子排序方向、闪光取头改取尾、线程 dropped 计数）在副本上重跑。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const REL = 'engines/slot-cap-enforcer.js';
const SPROUT_REL = 'engines/thread-sprout.js';
const INDEX_REL = 'index.js';
const WANT_VER = '2.640.0';
let PASS = 0, FAIL = 0;
const a = (ok, msg) => { if (ok) PASS++; else { FAIL += 1; console.log('  ✗ ' + msg); } };
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function load(src) {
  const WA = {};
  const sandbox = {
    window: { WorldAxis: WA }, console: { log() {} },
    JSON: JSON, Object: Object, Array: Array, String: String, Number: Number,
    Boolean: Boolean, Math: Math, isFinite: isFinite, isNaN: isNaN,
    Date: Date, RegExp: RegExp, Error: Error, TypeError: TypeError
  };
  sandbox.global = sandbox; sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(src, ctx, { filename: REL, timeout: 5000 });
  return WA.WorldAxis || WA;
}
const SRC = read(REL);
const E = load(SRC).slotCapEnforcer;

// ══════════════ A 装载面 ══════════════
a(!!E, 'A1 装载后 window.WorldAxis.slotCapEnforcer 在场');
const ex = Object.keys(E || {}).sort().join(',');
a(ex === 'DEFAULT_CAPS,URGENCY_RANK,VERSION,enforce',
  'A2 导出面恰四键（实 ' + ex + '）—— 多一个就是过度导出');
a(E.VERSION === WANT_VER, 'A3 引擎自述版本 === ' + WANT_VER + '（实 ' + E.VERSION + '）');
a(E.DEFAULT_CAPS.threads === 12 && E.DEFAULT_CAPS.seeds === 20 && E.DEFAULT_CAPS.clocks === 12
  && E.DEFAULT_CAPS.sparks === 24 && E.DEFAULT_CAPS.cold === 4,
  'A4 五档默认上限逐字保留（12/20/12/24/4）');
a(E.URGENCY_RANK.ready === 3 && E.URGENCY_RANK.brewing === 2 && E.URGENCY_RANK.casual === 1,
  'A5 三档紧迫度逐字保留（ready3/brewing2/casual1）');
const idx = read(INDEX_REL);
a(idx.indexOf("'engines/slot-cap-enforcer.js'") >= 0, 'A6 index.js 的 LOAD 清单含本引擎');
a(idx.indexOf("'engines/slot-cap-enforcer.js'") > idx.indexOf("'engines/thread-sprout.js'"),
  'A7 加载位在 engines/thread-sprout.js 之后（读者在前、供者在后）');
a((SRC.match(/WA\.registerModule\('engines\/slot-cap-enforcer\.js'/g) || []).length === 1,
  'A8 尾部 registerModule 恰 1 次');

// ══════════════ B 裁剪面 ══════════════
// ① 线程：active 优先于 dormant
const threads = [
  { id: 't1', status: 'dormant', updatedFloor: 9 },
  { id: 't2', status: 'active', updatedFloor: 3 },
  { id: 't3', status: 'active', updatedFloor: 5 }
];
const r1 = E.enforce({ threads: threads }, { threads: 2 });
a(r1.threads.length === 2, 'B1 线程裁到上限 2（实 ' + r1.threads.length + '）');
a(r1.threads.every((t) => t.status === 'active'), 'B2 active 全部优先保留（dormant 先被裁）');
a(r1.report.threads.dropped === 1, 'B3 线程 report 记 dropped=1（实 ' + r1.report.threads.dropped + '）');
// ② 引子：按最近楼层降序，最旧的先掉
const seeds = [
  { id: 's1', stage: '候选', updatedFloor: 2 },
  { id: 's2', stage: '候选', updatedFloor: 9 },
  { id: 's3', stage: '候选', updatedFloor: 5 }
];
const r2 = E.enforce({ seeds: seeds }, { seeds: 2 });
a(r2.seeds.map((x) => x.id).join(',') === 's2,s3', 'B4 引子按最近楼层降序保留（实 '
  + r2.seeds.map((x) => x.id).join(',') + '）');
a(r2.report.seeds.dropped === 1, 'B5 引子 report 记 dropped=1');
// ③ 引子：retired / anchored 不算在途（不占保留位）
const seeds2 = [
  { id: 'a1', stage: 'retired', updatedFloor: 9 },
  { id: 'a2', stage: 'anchored', updatedFloor: 8 },
  { id: 'a3', stage: '候选', updatedFloor: 1 }
];
const r3 = E.enforce({ seeds: seeds2 }, { seeds: 1 });
a(r3.seeds.length === 1 && r3.seeds[0].id === 'a3', 'B6 retired / anchored 不占保留位（实 '
  + r3.seeds.map((x) => x.id).join(',') + '）');
a(r3.report.seeds.dropped === 2, 'B7 但 report 的 dropped 按原始条数对账（2 条没留住）');
// ④ 时钟：resolved 被剔
const clocks = [
  { id: 'c1', status: 'resolved' },
  { id: 'c2', status: 'running' },
  { id: 'c3', status: 'waiting' }
];
const r4 = E.enforce({ clocks: clocks }, { clocks: 3 });
a(r4.clocks.map((x) => x.id).join(',') === 'c2,c3', 'B8 resolved 时钟被剔（实 '
  + r4.clocks.map((x) => x.id).join(',') + '）');
a(r4.report.clocks.dropped === 1, 'B9 时钟 report 记 dropped=1');
// ⑤ 闪光：按紧迫度优先，冷项从尾部取
const sparks = [
  { id: 'p1', status: 'available', urgency: 'casual', createdFloor: 9 },
  { id: 'p2', status: 'available', urgency: 'ready', createdFloor: 1 },
  { id: 'p3', status: 'available', urgency: 'brewing', createdFloor: 5 },
  { id: 'p4', status: 'cold', createdFloor: 2 },
  { id: 'p5', status: 'cold', createdFloor: 7 }
];
const r5 = E.enforce({ sparks: sparks }, { sparks: 1, cold: 1 });
a(r5.sparks[0].id === 'p2', 'B10 闪光按紧迫度优先（ready 最先，实 ' + r5.sparks[0].id + '）');
a(r5.sparks.length === 2, 'B11 可用闪光裁到 1 + 冷项 1 = 2 条（实 ' + r5.sparks.length + '）');
a(r5.sparks[1].id === 'p5', 'B12 冷项从尾部取（最近的冷项 p5，实 ' + r5.sparks[1].id + '）');
a(r5.report.sparks.dropped === 3, 'B13 闪光 report 记 dropped=3（实 ' + r5.report.sparks.dropped + '）');
// ⑥ 相同紧迫度时按创建楼层降序（稳定次序的第二把尺）
const sparks2 = [
  { id: 'q1', status: 'available', urgency: 'ready', createdFloor: 3 },
  { id: 'q2', status: 'available', urgency: 'ready', createdFloor: 8 }
];
const r6 = E.enforce({ sparks: sparks2 }, { sparks: 1 });
a(r6.sparks[0].id === 'q2', 'B14 同紧迫度按创建楼层降序（新的优先，实 ' + r6.sparks[0].id + '）');
// ⑦ 全族同时裁：report 四族齐
const r7 = E.enforce({ threads: threads, seeds: seeds, clocks: clocks, sparks: sparks },
  { threads: 1, seeds: 1, clocks: 1, sparks: 1, cold: 0 });
a(['threads', 'seeds', 'clocks', 'sparks'].every((k) => r7.report[k]
  && typeof r7.report[k].kept === 'number' && typeof r7.report[k].dropped === 'number'),
  'B15 report 四族各带 kept / dropped 两数（面板能逐族复算）');

// ══════════════ C 纯函数面 ══════════════
const gC = { threads: threads.slice(), seeds: seeds.slice() };
const gB = JSON.stringify(gC);
E.enforce(gC, { threads: 1, seeds: 1 });
a(JSON.stringify(gC) === gB, 'C1 不改编入参 groups（连数组长度都不动）');
const r8 = E.enforce({ threads: threads }, { threads: 2 });
r8.threads.push({ id: 'injected', status: 'active' });
a(threads.length === 3, 'C2 返回的是新数组（改结果不动入参）');
const r9 = E.enforce({}, {});
a(r9.threads.length === 0 && r9.seeds.length === 0 && r9.clocks.length === 0 && r9.sparks.length === 0,
  'C3 四族全缺省 ⇒ 四个空数组（不抛）');
const many = Array.from({ length: 40 }, (_, i) => ({ id: 'x' + i, status: 'active', updatedFloor: i }));
const r10 = E.enforce({ threads: many }, {});
a(r10.threads.length === E.DEFAULT_CAPS.threads, 'C4 未给 caps ⇒ 按默认 threads=12 裁（实 ' + r10.threads.length + '）');
const r11 = E.enforce({ threads: many }, { threads: 0 });
a(r11.threads.length === E.DEFAULT_CAPS.threads, 'C5 caps 给 0 / 非法值 ⇒ 回落默认（不裁成 0 条）');
a(JSON.stringify(E.enforce({ seeds: seeds }, { seeds: 2 })) === JSON.stringify(E.enforce({ seeds: seeds }, { seeds: 2 })),
  'C6 连调两次逐字相同（排序是确定的）');
a(!/WA\.store\.(transact|patch)/.test(SRC), 'C7 源码零 store 写口（只裁不落账）');
a(!/localStorage\s*[.[]|sessionStorage\s*[.[]/.test(SRC), 'C8 源码零 localStorage 直读（注释里提到不算）');
a(!/settingsBus/.test(SRC), 'C9 源码零 settingsBus（上限由调用方给，引擎不自作主张）');

// ══════════════ D 接线面 ══════════════
const sprout = read(SPROUT_REL);
a(sprout.indexOf('WA.slotCapEnforcer.enforce(') >= 0,
  'D1 engines/thread-sprout.js 真调 slotCapEnforcer.enforce（有真产品读点）');
a(sprout.indexOf('sc.report.seeds.kept >= cfg.maxCandidates') >= 0,
  'D2 封顶判据仍按「kept >= 上限」拒收（行为逐字不变，只换成引擎裁）');
a(sprout.indexOf("reason: 'too-many-candidates'") >= 0, 'D3 超限仍报同一拒收码（不改词表）');
a(sprout.indexOf('cap: cfg.maxCandidates') >= 0, 'D4 拒收回执带上限读数（面板能念「满在哪一档」）');

// ══════════════ N 负控制 ══════════════
function withBroken(from, to, fn) {
  const out = SRC.split(from).join(to);
  if (out === SRC) return { changed: false, out: null };
  return { changed: true, out: fn(load(out).slotCapEnforcer) };
}
const n1 = withBroken(
  'return num(b.updatedFloor, num(b.createdFloor, 0)) - num(a.updatedFloor, num(a.createdFloor, 0));',
  'return num(a.updatedFloor, num(a.createdFloor, 0)) - num(b.updatedFloor, num(b.createdFloor, 0));',
  (E2) => E2.enforce({ seeds: seeds }, { seeds: 2 }).seeds.map((x) => x.id).join(',') === 's2,s3');
a(n1.changed, 'N1a 破坏锚点（引子排序方向）命中');
a(n1.out === false, 'N1 排序反转后 B4「按最近楼层降序」必须现形');
const n2 = withBroken('const pOut = available.slice(0, pCap).concat(cold);',
  'const pOut = available.slice(-pCap).concat(cold);',
  (E2) => E2.enforce({ sparks: sparks }, { sparks: 1, cold: 1 }).sparks[0].id === 'p2');
a(n2.changed, 'N2a 破坏锚点（闪光取头改取尾）命中');
a(n2.out === false, 'N2 取尾后 B10「ready 最先」必须现形');
const n3 = withBroken("report.threads = { kept: tOut.length, dropped: threads.length - tOut.length };",
  "report.threads = { kept: tOut.length, dropped: 0 };",
  (E2) => E2.enforce({ threads: threads }, { threads: 2 }).report.threads.dropped === 1);
a(n3.changed, 'N3a 破坏锚点（线程 dropped 计数）命中');
a(n3.out === false, 'N3 dropped 恒 0 后 B3 必须现形（「几件事被裁掉」不是装饰）');

console.log('\n通过 ' + PASS + ' / 失败 ' + FAIL);
process.exit(FAIL ? 1 : 0);