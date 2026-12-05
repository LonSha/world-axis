#!/usr/bin/env node
'use strict';
/**
 * tests/nde-tension-wakeup-v2630.js — R315 张力/停滞驱动唤醒判定专锁（v2.630.0）
 *
 * ── 它治什么（缺口的现场量法）────────────────────────────────────────
 *   本仓有「张力读数」（`plotGauge.tension()`）与「编排动作」，中间那一层
 *   「此刻到底该不该叫醒编排」此前是**空的**：全靠人肉判断，或干脆每轮都叫。
 *   于是两种坏结局在读数上同形 —— 该叫的时候没叫（戏停滞、引子耗尽），
 *   不该叫的时候乱叫（伏笔还没发酵就被重新编排，读者看到的是「刚埋的东西被翻出来重写」）。
 *
 * ── 缝合来源与纪律还原 ───────────────────────────────────────────────
 *   机制取自 NDE-V5 的 `evaluateBrainWakeup` + `checkCircuitBreaker`。原实现把
 *   「什么时候醒」写成十二条有序判定；本仓逐条还原成**纯函数**，并保留原实现里
 *   最要紧的一条：**发酵保护期**（未开单模型档时，不满 3 轮不打扰）。
 *   熔断原实现是「一分钟滑动窗口内调用次数达上限即拦」，本仓保留 60000ms 常量。
 *
 * ── 本锁钉五组 ──────────────────────────────────────────────────────
 *   A 装载面：LOAD 在列、加载位在 plot-gauge 之后、registerModule 恰 1 次、
 *     导出面恰六键、三个常量值逐字（60000 / 3 / 8）。
 *   B 判定面：十二条顺序判据**各一条真现场**（含「顺序」本身：
 *     发酵保护期必须挡在「正文复读」与「新世界书词条」之前）。
 *   C 熔断面：窗口外旧戳不计、边界 recent===limit 才算拦、（limit-1）不拦、
 *     空表放行、时间戳入参不被改。
 *   D 纯函数面：入参深比较前后逐字相同、连调两次相同、源码零 store/settingsBus/写盘。
 *   E 接线面：plot-gauge 真调 evaluate 与 checkBreaker，tension() 返回体带 wake 格。
 *   N 负控制：三处真源码破坏（发酵锁 3→0、引子耗尽判据、熔断边界）在副本上重跑。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const REL = 'engines/tension-wakeup.js';
const PLOT_REL = 'engines/plot-gauge.js';
const INDEX_REL = 'index.js';
const WANT_VER = '2.630.0';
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
const T = load(SRC).tensionWakeup;

// ══════════════ A 装载面 ══════════════
a(!!T, 'A1 装载后 window.WorldAxis.tensionWakeup 在场');
const ex = Object.keys(T || {}).sort().join(',');
a(ex === 'BLUEPRINT_MAX_LIFESPAN,FERMENTATION_LOCK,VERSION,WINDOW_MS,checkBreaker,evaluate',
  'A2 导出面恰六键（实 ' + ex + '）—— 多一个就是过度导出');
a(T.VERSION === WANT_VER, 'A3 引擎自述版本 === ' + WANT_VER + '（实 ' + T.VERSION + '）');
a(T.WINDOW_MS === 60000, 'A4 熔断窗口 60000ms 逐字保留（实 ' + T.WINDOW_MS + '）');
a(T.FERMENTATION_LOCK === 3, 'A5 发酵保护期 3 轮逐字保留（实 ' + T.FERMENTATION_LOCK + '）');
a(T.BLUEPRINT_MAX_LIFESPAN === 8, 'A6 沙盘保底寿命 8 轮逐字保留（实 ' + T.BLUEPRINT_MAX_LIFESPAN + '）');
const idx = read(INDEX_REL);
a(idx.indexOf("'engines/tension-wakeup.js'") >= 0, 'A7 index.js 的 LOAD 清单含本引擎');
a(idx.indexOf("'engines/tension-wakeup.js'") > idx.indexOf("'engines/plot-gauge.js'"),
  'A8 加载位在 engines/plot-gauge.js 之后（读者在前、供者在后）');
a((SRC.match(/WA\.registerModule\('engines\/tension-wakeup\.js'/g) || []).length === 1,
  'A9 尾部 registerModule 恰 1 次');

// ══════════════ B 判定面（十二条顺序判据）══════════════
const ev = (s, c) => T.evaluate(s, c);
const base = { enabled: true, initialized: true, floor: 5, turnsSince: 0, usableSparks: 3 };
a(ev({ enabled: false }, {}).shouldWake === false, 'B1 引擎关闭 ⇒ 不唤醒');
a(ev(base, { triggerMode: 'paused' }).reason.indexOf('暂停') >= 0, 'B2 编排暂停 ⇒ 不唤醒且如实说原因');
a(ev(base, { triggerMode: 'manual' }).reason.indexOf('手动') >= 0, 'B3 仅手动模式 ⇒ 不唤醒且如实说原因');
a(ev({ floor: 1 }, {}).shouldWake === false, 'B4 楼层 <2（开场白阶段）⇒ 不唤醒');
a(ev({ floor: 5, initialized: false }, {}).kind === 'initialize', 'B5 未初始化 ⇒ initialize（开卷编排）');
a(ev({ floor: 5, initialized: false }, { isBlankOrMinimalCard: true, assistantTurnCount: 1 }).shouldWake === false,
  'B6 空白/极简卡前 1 轮 ⇒ 自然留白，不唤醒');
a(ev({ floor: 5, initialized: false }, { isBlankOrMinimalCard: true, assistantTurnCount: 2 }).kind === 'initialize',
  'B7 空白卡第 2 轮 ⇒ 开卷编排（留白只到第 1 轮）');
a(ev(Object.assign({}, base, { pendingTopologyChange: true, changeReason: '换城' }), {}).kind === 'tick',
  'B8 重拓扑转折 ⇒ 立刻 tick');
a(ev(Object.assign({}, base, { pendingTopologyChange: true }), {}).reason.indexOf('大转折') >= 0,
  'B9 转折没给理由时用后备措辞（不空着）');
a(ev(Object.assign({}, base, { urgent: true, urgentReason: '局势偏航' }), {}).kind === 'tick',
  'B10 紧急唤醒 ⇒ tick');
a(ev(Object.assign({}, base, { usableSparks: 0, turnsSince: 1 }), {}).reason.indexOf('引子') >= 0,
  'B11 可用引子耗尽且已过 1 轮 ⇒ 唤醒补给');
a(ev(Object.assign({}, base, { usableSparks: 0, turnsSince: 0 }), {}).shouldWake === false,
  'B12 引子耗尽但本轮刚换 ⇒ 还不叫（turnsSince 是判据的一半）');
a(ev(Object.assign({}, base, { topicShiftStreak: 2, turnsSince: 2 }), {}).kind === 'tick',
  'B13 玩家连续 2 轮推进新方向 ⇒ 动态接轨');
a(ev(Object.assign({}, base, { topicShiftStreak: 2, turnsSince: 1 }), {}).shouldWake === false,
  'B14 只推进 1 轮 ⇒ 不接轨（阈值是 2）');
a(ev(Object.assign({}, base, { engagedTurns: 2, brainCalls: 1, turnsSince: 2 }), {}).kind === 'tick',
  'B15 玩家咬定开卷方向 ⇒ 打破保护期深挖');
a(ev(Object.assign({}, base, { engagedTurns: 2, brainCalls: 2, turnsSince: 2 }), {}).shouldWake === false,
  'B16 已调用过 2 次 ⇒ 不再深挖（阈值是 ≤1）');
// 顺序判据（本版最要紧的一条）：未开单模型档时，发酵保护期挡在「复读」与「新词条」之前
const ferment = Object.assign({}, base, { turnsSince: 1, proseLoopStreak: 5, newWorldbookEntries: true });
a(ev(ferment, { singleModel: false }).shouldWake === false, 'B17 发酵保护期内即便正文复读也不打扰（顺序判据）');
a(ev(ferment, { singleModel: false }).reason.indexOf('发酵') >= 0, 'B18 不打扰的理由必须点名发酵保护期');
a(ev(Object.assign({}, base, { turnsSince: 3, proseLoopStreak: 2 }), { singleModel: false }).kind === 'tick',
  'B19 保护期过后正文连续复读 ⇒ 唤醒注入变数');
a(ev(Object.assign({}, base, { turnsSince: 3, newWorldbookEntries: true }), { singleModel: false }).kind === 'tick',
  'B20 保护期过后新激活世界书词条 ⇒ 增量吸收');
a(ev(Object.assign({}, base, { turnsSince: 5 }), { singleModel: true, cooldownTurns: 5 }).kind === 'tick',
  'B21 单模型档到周期 ⇒ 刷新');
a(ev(Object.assign({}, base, { turnsSince: 3 }), { singleModel: true, cooldownTurns: 5 }).shouldWake === false,
  'B22 单模型档未到周期 ⇒ 等下一次（不提前叫）');
a(ev(Object.assign({}, base, { turnsSince: 8 }), { singleModel: false, cooldownTurns: 2 }).kind === 'tick',
  'B23 双模型档到保底寿命 8 轮 ⇒ 必叫（沙盘不许无限期不更新）');
a(ev(Object.assign({}, base, { turnsSince: 4 }), { singleModel: false, cooldownTurns: 2 }).shouldWake === false,
  'B24 双模型档未到保底寿命、也无其它信号 ⇒ 不打扰');

// ══════════════ C 熔断面 ══════════════
const now = 1000000;
a(T.checkBreaker([], 6, now).allowed === true, 'C1 空表放行');
a(T.checkBreaker([now - 1000, now - 2000], 6, now).allowed === true, 'C2 窗口内 2 次 / 上限 6 ⇒ 放行');
const six = [now - 1000, now - 2000, now - 3000, now - 4000, now - 5000, now - 6000];
a(T.checkBreaker(six, 6, now).allowed === false, 'C3 窗口内恰 6 次 / 上限 6 ⇒ 拦（边界含等号）');
a(T.checkBreaker(six.slice(0, 5), 6, now).allowed === true, 'C4 窗口内 5 次 / 上限 6 ⇒ 放行（边界不含差一）');
const old = [now - 61000, now - 62000, now - 63000, now - 64000, now - 65000, now - 66000];
a(T.checkBreaker(old, 6, now).allowed === true, 'C5 窗口外的旧戳不计入（滑动窗口不是总数）');
const arrC = six.slice();
T.checkBreaker(arrC, 6, now);
a(arrC.length === six.length && arrC[0] === now - 1000, 'C6 不修改传入的时间戳数组');
a(T.checkBreaker(null, 6, now).allowed === true, 'C7 非数组入参当空表（不抛）');
a(T.checkBreaker(six, 0, now).allowed === false, 'C8 limit 给 0 时按下限 1 处理 ⇒ 仍拦');

// ══════════════ D 纯函数面 ══════════════
const sC = Object.assign({}, base, { pendingTopologyChange: true, changeReason: '换城' });
const cC = { triggerMode: 'auto', cooldownTurns: 3, singleModel: false };
const sB = JSON.stringify(sC), cB = JSON.stringify(cC);
ev(sC, cC);
a(JSON.stringify(sC) === sB, 'D1 不改编入参 state');
a(JSON.stringify(cC) === cB, 'D2 不改编入参 cfg');
a(JSON.stringify(ev(sC, cC)) === JSON.stringify(ev(sC, cC)), 'D3 连调两次逐字相同');
a(ev(null, null).shouldWake === false, 'D4 两参都给 null 不抛（floor 缺省 ⇒ 不唤醒）');
a(!/WA\.store\.(transact|patch)/.test(SRC), 'D5 源码零 store 写口');
a(!/WA\.settingsBus/.test(SRC), 'D6 源码零 settingsBus');
a(!/localStorage\s*[.[]|sessionStorage\s*[.[]/.test(SRC), 'D7 源码零 localStorage 直读（注释里提到不算）');
a(!/apiRouter|callModel/.test(SRC), 'D8 源码零模型调用');

// ══════════════ E 接线面 ══════════════
const plot = read(PLOT_REL);
a(plot.indexOf('tw.evaluate(state, cfg)') >= 0, 'E1 engines/plot-gauge.js 真调 tensionWakeup.evaluate');
a(plot.indexOf('tw.checkBreaker(') >= 0, 'E2 engines/plot-gauge.js 真调 tensionWakeup.checkBreaker');
a(plot.indexOf('wake: wake') >= 0, 'E3 tension() 返回体带 wake 格（面板/诊断读得到）');
a(plot.indexOf('function wakeOf(') >= 0, 'E4 唤醒裁决集中在 wakeOf()（不是散落在张力主链里）');
a(plot.indexOf('只念结论、不触发任何唤醒') >= 0 || plot.indexOf('不触发任何唤醒') >= 0,
  'E5 接线纪律写进注释：本环只出结论、不触发唤醒');

// ══════════════ N 负控制 ══════════════
function withBroken(from, to, fn) {
  const out = SRC.split(from).join(to);
  if (out === SRC) return { changed: false, out: null };
  return { changed: true, out: fn(load(out).tensionWakeup) };
}
const n1 = withBroken('const FERMENTATION_LOCK = 3;', 'const FERMENTATION_LOCK = 0;',
  (T2) => T2.evaluate(Object.assign({}, base, { turnsSince: 1, proseLoopStreak: 5, newWorldbookEntries: true }),
    { singleModel: false }).shouldWake === false);
a(n1.changed, 'N1a 破坏锚点（发酵锁 3 → 0）命中');
a(n1.out === false, 'N1 发酵锁被拆后 B17「保护期内不打扰」必须现形');
const n2 = withBroken('if (usable === 0 && turns >= 1) {', 'if (false) {',
  (T2) => T2.evaluate(Object.assign({}, base, { usableSparks: 0, turnsSince: 1 }), {}).reason.indexOf('引子') >= 0);
a(n2.changed, 'N2a 破坏锚点（引子耗尽判据）命中');
a(n2.out === false, 'N2 引子耗尽判据被拆后 B11 必须现形');
const n3 = withBroken('if (recent >= lim) {', 'if (recent > lim) {',
  (T2) => T2.checkBreaker(six, 6, now).allowed === false);
a(n3.changed, 'N3a 破坏锚点（熔断边界含等号）命中');
a(n3.out === false, 'N3 边界改成严格大于后 C3「恰 6 次即拦」必须现形');

console.log('\n通过 ' + PASS + ' / 失败 ' + FAIL);
process.exit(FAIL ? 1 : 0);