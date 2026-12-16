#!/usr/bin/env node
/**
 * WorldAxis tests/seam-consume-v2668.js — R367 缝合批的**叙事消费点**锁（v2.665.0）
 *
 * 上一轮（R366）六台引擎只到「判据层 + 锁 + 只读 stat 路由」，没有叙事消费点。
 * 本把锁管的是**消费点**：注入链真的会调它们，且「没有驱动 ⇒ 零 token」逐字成立。
 *
 * 判据分两段：
 *   ① 引擎层（A~F）：无参 buildBlock() 读的是**本轮显式驱动的结果**（remember / observe），
 *      没有驱动就返回空串 —— 这是「老用户注入逐字不变」的唯一硬保证。
 *   ② 接线层（G~H）：源表 / def / SRC_NAME / VIS_NAMES / 注入分支**五处同批**，
 *      每段守卫都读可见性开关（只判模块在不在 = 面板开关点了零效果）。
 *
 * 为什么四段只做「显式驱动」而不硬接真源：它们的输入分别是「上一楼协议判定」「申报的 q 清单」
 *   「本轮主题 root/need」「改变阻力状态」—— 注入链手里没有这些输入。**猜出来的判据比没有更坏**：
 *   它会让「这轮为什么出这段提醒」永远没人答得出来。故只留驱动口 + 注入位，由知道输入的那一步驱动。
 *   唯一有真源的是 vacancySignal（intentBoard 的在办条目），它在这把锁里被真驱动验证。
 *
 * 运行：node tests/seam-consume-v2668.js
 */
'use strict';
const path = require('path');
const fs = require('fs');
const sync = require(path.join(__dirname, 'ui-gate-sync.js'));
const WA = sync.fresh().WA;
const BASE = path.join(__dirname, '..');
const INJECT = fs.readFileSync(path.join(BASE, 'render/inject.js'), 'utf8');
const PANEL = fs.readFileSync(path.join(BASE, 'ui/panel.js'), 'utf8');
let pass = 0, fail = 0;
function A(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' —— ' + extra : '')); }
}
const KEYS = ['vacancySignal', 'protocolRepair', 'quoteEvidence', 'themeCycleDedupe', 'resistanceLease'];

// ══════════════════════════════════════════════════════════
// A. 零驱动 ⇒ 零 token（五段都不许「天生有话说」）
// ══════════════════════════════════════════════════════════
console.log('A. 零驱动 ⇒ 零 token');
(function () {
  // 先清一遍：上一个用例可能留了内存态（本锁内 A 段必须自己先干净）
  try { WA.vacancySignal.reset(); } catch (e) {}
  try { WA.protocolRepair.remember(null); } catch (e) {}
  try { WA.quoteEvidence.remember(null); } catch (e) {}
  try { WA.themeCycleDedupe.remember(null); } catch (e) {}
  try { WA.resistanceLease.remember(null); } catch (e) {}
  A(WA.vacancySignal.buildBlock() === '', 'A1 vacancySignal：没驱动 ⇒ 空串');
  A(WA.protocolRepair.buildBlock() === '', 'A2 protocolRepair：没驱动 ⇒ 空串');
  A(WA.quoteEvidence.buildBlock() === '', 'A3 quoteEvidence：没驱动 ⇒ 空串');
  A(WA.themeCycleDedupe.buildBlock() === '', 'A4 themeCycleDedupe：没驱动 ⇒ 空串');
  A(WA.resistanceLease.buildBlock() === '', 'A5 resistanceLease：没驱动 ⇒ 空串');
  A(WA.resistanceLease.buildBlock(null) === '', 'A6 resistanceLease：显式 null ⇒ 空串（不拿默认值冒充现场）');
})();

// ══════════════════════════════════════════════════════════
// B. vacancySignal：真源驱动（intentBoard 的在办条目）
// ══════════════════════════════════════════════════════════
console.log('B. vacancySignal（真源驱动）');
(function () {
  const V = WA.vacancySignal;
  V.resetObserve();
  let r = null;
  for (let i = 0; i < 3; i++) r = V.observe([{ id: 'goal-a', owner: '甲' }], { mode: 'multi' });
  A(r.reason === 'fresh' && V.buildBlock() === '', 'B1 只 3 轮 ⇒ 不出声（阈值是 4，负控制：差一必须空）');
  r = V.observe([{ id: 'goal-a', owner: '甲' }], { mode: 'multi' });
  const blk = V.buildBlock();
  A(r.reason === 'signal' && blk.indexOf('独立空位调度') >= 0, 'B2 第 4 轮同一条 ⇒ 出轻提醒（reason=signal）');
  A(blk.indexOf('轻提醒') >= 0 && blk.indexOf('重提醒') < 0, 'B3 第 4 轮是**轻**提醒，不是重（8 轮才重）');
  // 换 id ⇒ 归零：再走 3 轮新的，仍然不出声
  for (let i = 0; i < 3; i++) r = V.observe([{ id: 'goal-b', owner: '甲' }], { mode: 'multi' });
  A(r.reason === 'fresh' && V.buildBlock() === '', 'B4 换 id ⇒ 归零（旧事的轮数不许继承到新事上）');
  // 看板空 ⇒ 一项都不出（不替空看板造提醒）
  V.resetObserve();
  V.observe([], { mode: 'multi' });
  A(V.buildBlock() === '', 'B5 看板空（没有在办条目）⇒ 空串（负控制：不许为空看板造提醒）');
  // 内存态必须可清：reset 之后回到零驱动
  V.resetObserve();
  A(V.buildBlock() === '', 'B6 resetObserve 后回到零驱动');
  A(typeof V.last === 'function' && V.last() === null, 'B7 last() 如实报当前内存态（null 而不是 {}）');
})();

// ══════════════════════════════════════════════════════════
// C. protocolRepair：显式驱动（上一楼协议判定）
// ══════════════════════════════════════════════════════════
console.log('C. protocolRepair（显式驱动）');
(function () {
  const P = WA.protocolRepair;
  P.remember({ action: 'repair', reason: 'structure', floor: 7 });
  const a = P.buildBlock();
  A(a.indexOf('接续校验') >= 0 && a.indexOf('#7') >= 0, 'C1 repair ⇒ 接续校验块（含楼层号）');
  A(a.indexOf('不补造') >= 0, 'C2 块里必须写明「不补造缺失历史」（这是这段的全部价值）');
  P.remember({ action: 'none', reason: 'ok' });
  A(P.buildBlock() === '', 'C3 action=none ⇒ 空串（负控制：检查通过不出声）');
  P.remember({ action: 'regen', reason: 'ambiguous', floor: 3 });
  A(P.buildBlock().indexOf('重生成建议') >= 0, 'C4 regen ⇒ 重生成建议块');
  P.remember({ action: 'reboot', reason: 'no-tag' });
  A(P.buildBlock().indexOf('无档案') >= 0, 'C5 reboot ⇒ 无档案块');
  P.remember({ action: 'repair', reason: 'structure', silent: true });
  A(P.buildBlock() === '', 'C6 silent ⇒ 空串（判定有、但不许进正文）');
  A(P.last() && P.last().action === 'repair', 'C7 last() 如实回放最近一次判定');
  P.remember(null);
})();

// ══════════════════════════════════════════════════════════
// D. quoteEvidence：显式驱动（申报的 q 清单）
// ══════════════════════════════════════════════════════════
console.log('D. quoteEvidence（显式驱动）');
(function () {
  const Q = WA.quoteEvidence;
  const res = Q.check({
    claims: [{ kind: 'fact', quote: '门外停着马车' }],
    publicText: '外面的雨还在下，没有人说话。',
    userText: ''
  });
  // 这条 q 不在原文里 ⇒ 必拒。用「本来就在原文里」的那条会全量通过（rejected 空 ⇒ 空块），
  //   那样 D1 就变成了「空串也是核对过」的假绿 —— 负控制见 D3。
  A(res.rejected.length === 1 && res.rejected[0].code === 'not-found', 'D0 前置：这条 q 确实被拒（not-found）');
  Q.remember(res);
  const blk = Q.buildBlock();
  A(blk.indexOf('引用核对') >= 0, 'D1 有被拒的 q ⇒ 出引用核对块');
  A(blk.indexOf('逐字复制') >= 0, 'D2 块里必须给可操作修法（逐字复制最短连续原文）');
  Q.remember({ rejected: [] });
  A(Q.buildBlock() === '', 'D3 没有拒收 ⇒ 空串（负控制：全对不出声）');
  Q.remember(null);
})();

// ══════════════════════════════════════════════════════════
// E. themeCycleDedupe：显式驱动（本轮主题 root/need）
// ══════════════════════════════════════════════════════════
console.log('E. themeCycleDedupe（显式驱动）');
(function () {
  const T = WA.themeCycleDedupe;
  T.remember({ verdict: 'dup', reason: 'same-root', of: { cycle: 4 } });
  const blk = T.buildBlock();
  A(blk.indexOf('跨周期去重') >= 0, 'E1 dup ⇒ 出跨周期去重块');
  A(blk.indexOf('第 4 周期') >= 0, 'E2 块里点名是第几周期（没有周期就写「近期档案」，不许编编号）');
  T.remember({ verdict: 'new', reason: 'root-differs' });
  A(T.buildBlock() === '', 'E3 new ⇒ 空串（负控制：新的不算重复）');
  T.remember({ verdict: 'unjudged', reason: 'no-root' });
  A(T.buildBlock() === '', 'E4 unjudged ⇒ 空串（不知道 ≠ 重复，绝不拿它当 dup）');
  T.remember(null);
})();

// ══════════════════════════════════════════════════════════
// F. resistanceLease：显式驱动（改变阻力状态）
// ══════════════════════════════════════════════════════════
console.log('F. resistanceLease（显式驱动）');
(function () {
  const R = WA.resistanceLease;
  R.remember(R.create(3));
  const blk = R.buildBlock();
  A(blk.indexOf('改变阻力') >= 0 && blk.indexOf('L=3') >= 0, 'F1 L=3 ⇒ 出改变阻力块并写明 L');
  A(blk.indexOf('不是情绪强度') >= 0, 'F2 必须点明「L 是改变阻力，不是情绪强度」（否则模型会当情绪读）');
  R.remember(R.create(0));
  A(R.buildBlock() === '', 'F3 L=0 ⇒ 空串（没有阻力可讲，不占 token）');
  R.remember(null);
})();

// ══════════════════════════════════════════════════════════
// G. 接线层：五处同批 + 每段读可见性开关
// ══════════════════════════════════════════════════════════
console.log('G. 接线层（源表 / def / SRC_NAME / VIS_NAMES / 分支）');
(function () {
  const srcA = INJECT.indexOf('const SOURCES = [');
  const srcB = INJECT.indexOf('];', srcA);
  const sources = INJECT.slice(srcA, srcB);
  KEYS.forEach(function (k) {
    A(sources.indexOf("'" + k + "'") >= 0, 'G1-' + k + ' 在 SOURCES 源表里');
  });
  const defA = INJECT.indexOf('def: {');
  const defB = INJECT.indexOf('}', defA);
  const def = INJECT.slice(defA, defB);
  KEYS.forEach(function (k) {
    A(new RegExp(k + ':\\s*true').test(def), 'G2-' + k + ' 在 def 里（默认 true，靠模块无驱动空串保零 token）');
  });
  KEYS.forEach(function (k) {
    A(new RegExp('if \\(vis\\.' + k + ' && WA\\.' + k + '\\)').test(INJECT),
      'G3-' + k + ' 分支守卫读可见性开关（只判模块在不在 = 面板开关点了零效果）');
  });
  A(INJECT.indexOf('prefixReplayCache') < 0 || INJECT.indexOf("'prefixReplayCache'") < 0,
    'G4 prefixReplayCache 不进源表（性能面没有 buildBlock，不该占注入位）');
  A(/vacancySignal: '空位调度'/.test(INJECT) && /protocolRepair: '协议修复'/.test(INJECT)
    && /quoteEvidence: '引用证据'/.test(INJECT) && /themeCycleDedupe: '跨周期去重'/.test(INJECT)
    && /resistanceLease: '改变阻力'/.test(INJECT), 'G5 SRC_NAME 五条显示名同批登记');
  A(/vacancySignal: '空位调度'/.test(PANEL) && /protocolRepair: '协议修复'/.test(PANEL)
    && /quoteEvidence: '引用证据'/.test(PANEL) && /themeCycleDedupe: '跨周期去重'/.test(PANEL)
    && /resistanceLease: '改变阻力'/.test(PANEL), 'G6 VIS_NAMES 五条显示名同批登记（面板不裸露英文键）');
})();

// ══════════════════════════════════════════════════════════
// H. 驱动源诚实性
// ══════════════════════════════════════════════════════════
console.log('H. 驱动源诚实性');
(function () {
  A(/intentBoard && typeof WA\.intentBoard\.board === 'function'/.test(INJECT),
    'H1 vacancySignal 的驱动源是 intentBoard.board()（有真源，不是空口）');
  A(/WA\.vacancySignal\.observe\(/.test(INJECT), 'H2 注入链真的调 observe（不是只读 last）');
  A(/if \(b && b\.ok && Array\.isArray\(b\.rows\)\) rows = b\.rows;/.test(INJECT),
    'H3 看板不可用 ⇒ 按空表处理（不拿残缺 rows 当现场）');
})();

console.log('\n' + (fail ? '失败 ' + fail : '全部通过') + ' / ' + (pass + fail) + ' 项');
console.log('SEAM-CONSUME-V2668: ' + (fail ? 'fail' : 'pass') + ' (' + pass + ')');
process.exitCode = fail ? 1 : 0;
