#!/usr/bin/env node
'use strict';
/**
 * tests/nde-plan-baseline-guard-v2630.js — R315 规划基线漂移拦截专锁（v2.630.0）
 *
 * ── 它治什么（缺口的现场量法）────────────────────────────────────────
 *   本仓的规划（导演规划账 `directorPlanLog`）是按楼层写的：某楼层算出一版规划，
 *   下一个楼层可能发生**重拓扑转折**。旧账能回答「这一楼排了什么」，回答不了
 *   「上一版规划到今天还算不算数」。于是「规划基于第 20 楼推演、第 26 楼已经换了
 *   局面，模型还在照旧账写」这件事在读数上完全看不出 —— 这是语义撕裂的入口。
 *
 * ── 缝合来源与纪律还原 ───────────────────────────────────────────────
 *   机制取自 NDE-V5 独立脚本 `mergeBrainPayload` 的基线漂移拦截分支。原实现是
 *   「四条件同时成立才丢弃过期规划」，本仓把它抽成**纯函数**：不改入参、不读
 *   store / 不写盘、零模型调用。四条是：① 有重拓扑转折；② 转折能点名理由；
 *   ③ 当前楼层越过规划基线；④ 基线楼层确实是数。
 *
 * ── 本锁钉五组 ──────────────────────────────────────────────────────
 *   A 装载面：文件在 index.js 的 LOAD 且紧跟 engines/director-plan-log.js；
 *     尾部恰 1 次 registerModule；导出面恰五个键且无多余出口。
 *   B 判据面：init / no_change / no_reason / no_drift / stale 五条**各一条真现场**，
 *     外加 stale 的 accepted=false、文案带两个楼层与理由；另外三条边界：
 *     楼层相等不算漂移、基线为 null 不算漂移、理由只有空白不算有理由。
 *   C 纯函数面：入参深比较前后逐字相同、连调两次数值相同、源码面零 store / clock /
 *     settingsBus / 写盘调用（这是本引擎「能算但绝不落账」的结构性判据）。
 *   D 接线面：engines/director-plan-log.js 真调 WA.planBaselineGuard.guard，
 *     且 view() 的返回体带 baseline 键（面板与诊断面读得到这一格）。
 *   N 负控制：真源码破坏 → **同一份副本**重跑同款判据（不写盘、不改真文件）。
 *     每条两向：先断言破坏锚点恰中 1 次，再断言判据必须现形。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const REL = 'engines/plan-baseline-guard.js';
const PLAN_LOG_REL = 'engines/director-plan-log.js';
const INDEX_REL = 'index.js';
const WANT_VER = '2.645.0';
let PASS = 0, FAIL = 0;
const a = (ok, msg) => { if (ok) PASS++; else { FAIL += 1; console.log('  ✗ ' + msg); } };
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/** 在沙箱里装载引擎源码（window.WorldAxis 形态与真宿主一致）。 */
function load(src) {
  const WA = {};
  const sandbox = {
    window: { WorldAxis: WA }, console: { log() {} },
    JSON: JSON, Object: Object, Array: Array, String: String, Number: Number,
    Boolean: Boolean, Math: Math, isFinite: isFinite, isNaN: isNaN,
    Date: Date, RegExp: RegExp, Error: Error, TypeError: TypeError
  };
  sandbox.global = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(src, ctx, { filename: REL, timeout: 5000 });
  return WA.WorldAxis || WA;
}
const SRC = read(REL);
const WA = load(SRC);
const G = WA.planBaselineGuard;

// ══════════════ A 装载面 ══════════════
a(!!G, 'A1 装载后 window.WorldAxis.planBaselineGuard 在场');
const exports_ = Object.keys(G || {}).sort().join(',');
a(exports_ === 'CODES,VERSION,describe,guard',
  'A2 导出面恰四键（实 ' + exports_ + '）—— 多一个就是过度导出');
a(G && G.VERSION === WANT_VER, 'A3 引擎自述版本 === ' + WANT_VER + '（实 ' + (G && G.VERSION) + '）');
const idx = read(INDEX_REL);
a(idx.indexOf("'engines/plan-baseline-guard.js'") >= 0, 'A4 index.js 的 LOAD 清单含本引擎');
const iGuard = idx.indexOf("'engines/plan-baseline-guard.js'");
const iPlanLog = idx.indexOf("'engines/director-plan-log.js'");
a(iPlanLog >= 0 && iGuard > iPlanLog, 'A5 装载位在 engines/director-plan-log.js 之后（读者在前、供者在后）');
const regHits = (SRC.match(/WA\.registerModule\('engines\/plan-baseline-guard\.js'/g) || []).length;
a(regHits === 1, 'A6 尾部 registerModule 恰 1 次（实 ' + regHits + '）');
a(!!G && !!G.CODES && Object.keys(G.CODES).length === 6, 'A7 CODES 六码齐（ok + 五个真分支）');

// ══════════════ B 判据面 ══════════════
const g = (plan, cur, opt) => G.guard(plan, cur, opt);
a(g({ baseFloor: 4 }, { floor: 9 }, { isInit: true }).code === 'init', 'B1 初始化规划永远放行（code=init）');
a(g({ baseFloor: 4 }, { floor: 9 }, { isInit: true }).accepted === true, 'B2 初始化放行时 accepted=true');
a(g({ baseFloor: 4 }, { floor: 9, pendingTopologyChange: false, changeReason: '换城' }).code === 'no_change',
  'B3 无重拓扑转折 ⇒ no_change（不因楼层差就拦）');
a(g({ baseFloor: 4 }, { floor: 9, pendingTopologyChange: true, changeReason: '   ' }).code === 'no_reason',
  'B4 转折标记只有空白理由 ⇒ no_reason（不猜）');
a(g({ baseFloor: 4 }, { floor: 4, pendingTopologyChange: true, changeReason: '换城' }).code === 'no_drift',
  'B5 楼层未越过基线（相等）⇒ no_drift');
a(g({ baseFloor: 4 }, { floor: 2, pendingTopologyChange: true, changeReason: '换城' }).code === 'no_drift',
  'B6 楼层回退到基线之前 ⇒ no_drift（回退不是漂移）');
a(g({ baseFloor: null }, { floor: 9, pendingTopologyChange: true, changeReason: '换城' }).code === 'no_drift',
  'B7 基线楼层不是数 ⇒ no_drift（不拿 null 与数字比大小）');
const stale = g({ baseFloor: 20 }, { floor: 26, pendingTopologyChange: true, changeReason: '王城易主' });
a(stale.code === 'stale' && stale.accepted === false, 'B8 四条件齐 ⇒ stale 且 accepted=false');
a(String(stale.reason).indexOf('20') >= 0 && String(stale.reason).indexOf('26') >= 0,
  'B9 stale 文案带出基线楼层与当前楼层（诊断面能念人话）');
a(String(stale.reason).indexOf('王城易主') >= 0, 'B10 stale 文案带出转折理由原文');
a(stale.baseFloor === 20 && stale.currentFloor === 26, 'B11 返回体回显两个楼层（不是只回码）');
a(WA.planBaselineGuard.describe('stale').indexOf('基线漂移') === 0,
  'B12 describe(stale) 给出静态人话（现场理由在其上叠楼层与来由，两者不是同一份文本）');
a(WA.planBaselineGuard.describe('不存在的码') === '不存在的码', 'B13 describe 未知码原样回显（不编造人话）');
// 理由超长截断：200 字上限（防把整段正文塞进码面）
const longReason = '甲'.repeat(300);
const st2 = g({ baseFloor: 1 }, { floor: 2, pendingTopologyChange: true, changeReason: longReason });
a(String(st2.reason).indexOf('甲'.repeat(201)) < 0, 'B14 理由截断到 200 字（不把正文搬进码面）');

// ══════════════ C 纯函数面 ══════════════
const planC = { baseFloor: 20, sig: 'p1' };
const curC = { floor: 26, pendingTopologyChange: true, changeReason: '王城易主' };
const planBefore = JSON.stringify(planC), curBefore = JSON.stringify(curC);
g(planC, curC, { isInit: false });
a(JSON.stringify(planC) === planBefore, 'C1 不改编入参 plan');
a(JSON.stringify(curC) === curBefore, 'C2 不改编入参 current');
const r1 = JSON.stringify(g(planC, curC)), r2 = JSON.stringify(g(planC, curC));
a(r1 === r2, 'C3 连调两次逐字相同（无隐藏状态）');
a(g(null, null).code === 'no_change', 'C4 两参都给 null 也不抛（.如 absence 走 no_change）');
a(g(undefined, undefined, undefined).accepted === true, 'C5 三参全缺省不抛且默认放行');
// 结构性判据：源码面零写口、零存储、零模型
a(!/WA\.store\.(transact|patch)/.test(SRC), 'C6 源码零 store 写口（能算但不落账）');
a(!/localStorage\s*[.[]|sessionStorage\s*[.[]/.test(SRC), 'C7 源码零 localStorage 直读（注释里提到不算）');
a(!/WA\.apiRouter|modelCall|callModel/.test(SRC), 'C8 源码零模型调用');
a(!/WA\.settingsBus/.test(SRC), 'C9 源码零 settingsBus（无开关可漂）');

// ══════════════ D 接线面 ══════════════
const planLog = read(PLAN_LOG_REL);
a(planLog.indexOf('WA.planBaselineGuard.guard(') >= 0,
  'D1 engines/director-plan-log.js 真调 WA.planBaselineGuard.guard（有真产品读点，不是死面）');
a(planLog.indexOf('baseline: baseline()') >= 0, 'D2 view() 的返回体带 baseline 格（面板读得到）');
a(planLog.indexOf('function baseline()') >= 0, 'D3 读口 baseline() 在文件里（不是伪造的键）');
a(planLog.indexOf("reason: 'no-history'") >= 0,
  'D4 相邻两条不足时如实答 no-history（不把「没法比」说成「没漂移」）');

// ══════════════ N 负控制（破坏副本装载，不写盘）══════════════
function withBroken(from, to, fn) {
  const out = SRC.split(from).join(to);
  const changed = out !== SRC;
  if (!changed) return { changed: false, out: null };
  const W2 = load(out);
  return { changed: true, out: fn(W2.planBaselineGuard) };
}
const n1 = withBroken(
  'if (baseFloor === null || currentFloor === null || currentFloor <= baseFloor) {',
  'if (true) {',
  (G2) => G2.guard({ baseFloor: 20 }, { floor: 26, pendingTopologyChange: true, changeReason: '王城易主' }).code === 'stale');
a(n1.changed, 'N1a 破坏锚点（越层判据）命中');
a(n1.out === false, 'N1 破坏越层判据后 stale 必须不再出现（B8 判据现形）');
const n2 = withBroken('    result.accepted = false;', '    result.accepted = true;',
  (G2) => G2.guard({ baseFloor: 20 }, { floor: 26, pendingTopologyChange: true, changeReason: '王城易主' }).accepted === false);
a(n2.changed, 'N2a 破坏锚点（accepted 置假）命中');
a(n2.out === false, 'N2 破坏 accepted 后 B8 的 accepted=false 判据必须现形');
const n3 = withBroken('    if (!reason) {', '    if (false) {',
  (G2) => G2.guard({ baseFloor: 4 }, { floor: 9, pendingTopologyChange: true, changeReason: '  ' }).code === 'no_reason');
a(n3.changed, 'N3a 破坏锚点（理由判空）命中');
a(n3.out === false, 'N3 破坏理由判空后 B4 的「空白理由 ⇒ no_reason」必须现形');

console.log('\n通过 ' + PASS + ' / 失败 ' + FAIL);
process.exit(FAIL ? 1 : 0);
