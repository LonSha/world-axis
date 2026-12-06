#!/usr/bin/env node
// WorldAxis tests/event-quiet-v2645.js —— 高冲击后静默（缝合 GM 调度引擎 · v2.645.0/R332）
//
// 【它治的病】
//   `engines/events.js` 只管「到点没到点」，不管「这一轮该不该再来一件大事」。
//   于是两件震级 9 的事可以排在相邻两轮：世界里连续爆两次大雷，
//   读者感到的不是「节奏」，而是「作者在赶进度」。
//   GM 调度引擎（ST 侧，22,305 行）用 `gmIsHighImpact → gmQuietRoundsForEvent`
//   解决过这件事；本仓此前只有「冷却」的字面含义散落在 quota/unified-pending，
//   **没有一条按「事件震级」决定静默期的规则**。本锁锁的就是这条规则。
//
// 【口径（四条否定式）】
//   ① **默认关闭**：两个设置键默认 0 ⇒ 不开就没有任何静默（既有排期/认领行为逐字不变）。
//   ② **拒收即零变化**：静默期里 `claim()` 拒收，且不动任何行、不记 claims。
//   ③ **失败不静默**：没做成的事不该让世界屏息（它下一轮就重试成功，那时才该屏息）。
//   ④ **只取更晚**：连来两件大事，静默期不得互相缩短——否则「连来两件」比「来一件」更安静。
//
// 【判据】
//   A 结构面：震级域常量 + 两个设置键（DEF 与 bounds 都在）+ 两个纯函数导出 + 台账两只计数器。
//   B 运行时面（真装载真调用）：开启后走完 schedule→claim→complete，静默期真立起来、
//     真挡住下一轮，推进回合后真放行。
//   C 负控制（两向自证）：关闭态下同一流程**不静默**；把阈值判断破坏掉 ⇒ 判据必须红。
//   D 非恒真：未达阈值不静默；失败回执不静默；重复立静默只取更晚。
'use strict';

const path = require('path');
const fs = require('fs');
const BASE = path.join(__dirname, '..');

let PASS = 0, FAIL = 0;
function a(cond, msg) { if (cond) PASS++; else { FAIL++; console.log('  ✗ ' + msg); } }

// ── 净场 ──
//   本仓的 localStorage 壳是**跨用例共享**的（tests/mock.js 一份），而 store.init() 会从盘上
//   把旧档补齐进内存 ⇒ 直接连调两次 fresh() 时，前一段写下的 quietUntilRound 与
//   quiet 两个设置会活到后一段。实测（本锁首版）：C1「关闭态不静默」误红（读到上一
//   段的 quietImpactMin=5）、D0 读到上一段残留的 quietUntilRound=2。
//   口径与本仓既有写法一致（tests/audit-vol-v2121.js 的 scrubStateKeys）：fresh 之前先净场。
function scrub() {
  let ls = null;
  try { ls = global.localStorage || null; } catch (e) { ls = null; }
  if (!ls) return 0;
  let n = 0;
  try {
    const dump = (typeof ls._dump === 'function') ? ls._dump() : {};
    Object.keys(dump).forEach(function (k) { try { ls.removeItem(k); n += 1; } catch (e) {} });
  } catch (e) {}
  return n;
}
function fresh(opts) { scrub(); return require('./ui-gate-sync.js').fresh(opts || {}).WA; }
function roundTo(WA, n) { WA.store.transact(function (d) { d.evolution = d.evolution || {}; d.evolution.round = n; }); }
function src(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

// ── 把设置开到「震级 ≥5 ⇒ 静默 2 轮」──
function arm(WA) {
  const r = WA.events.setSettings({ quietImpactMin: 5, quietRounds: 2 });
  return r;
}

function runAll(a) {
  // ───────── A 结构面 ─────────
  const WA0 = fresh();
  const ev = WA0.events;
  a(!!ev, 'A0: WA.events 在位');
  a(ev.MIN_IMPACT === 0 && ev.MAX_IMPACT === 9, 'A1: 震级域 0..9 与优先级同宽（实 ' + ev.MIN_IMPACT + '..' + ev.MAX_IMPACT + '）');
  const d0 = ev.getSettings();
  a(d0.quietImpactMin === 0 && d0.quietRounds === 0,
    'A2: 两个设置键默认 0 ⇒ 本功能默认关闭（实 ' + d0.quietImpactMin + '/' + d0.quietRounds + '）');
  const s = src('engines/events.js');
  a(/quietImpactMin: \[0, 9\]/.test(s) && /quietRounds: \[0, 12\]/.test(s),
    'A3: 两个键都在 bounds 里（可被 normalize 夹住，不是裸写进 state）');
  a(typeof ev.quietRoundsFor === 'function' && typeof ev.quietLeft === 'function',
    'A4: 静默面两个读口都导出（纯函数 + 现场读数）');
  const st = ev.stat();
  a(typeof st.quietSet === 'number' && typeof st.quietBlocked === 'number' && typeof st.quiet === 'object',
    'A5: 台账两向都有（quietSet 立过几次 / quietBlocked 挡过几次 / quiet 当前余量）');

  // ───────── B 运行时面：开启 → 走完 → 真挡住 → 推进 → 放行 ─────────
  const WA = fresh();
  arm(WA);
  a(WA.events.getSettings().quietImpactMin === 5, 'B0: 设置真写进去了（quietImpactMin=5）');
  const sch = WA.events.schedule({ id: 'big', title: '大雷', kind: 'once', at: 0, impact: 6 });
  a(sch.ok === true && sch.impact === 6, 'B1: 震级随排期记录（实 impact=' + sch.impact + '）');
  const cl = WA.events.claim(1);
  a(cl.ok === true && cl.count === 1, 'B2: 开启后第一件照常认领（静默期尚未立起，实 count=' + cl.count + '）');
  const done = WA.events.complete('big', { ok: true });
  a(done.ok === true && done.quietRounds === 2 && done.quietUntilRound === 2,
    'B3: 做完留静默 2 轮（实 quietRounds=' + done.quietRounds + ' / until=' + done.quietUntilRound + '）');
  a(WA.events.quietLeft().left === 2, 'B4: 静默余量读得出来（实 ' + WA.events.quietLeft().left + '）');
  const sch2 = WA.events.schedule({ id: 'next', title: '下一件', kind: 'once', at: 0 });
  a(sch2.ok === true, 'B5: 静默期**不阻止排期**（排期是待办，不是发生）');
  const cl2 = WA.events.claim(2);
  a(cl2.ok === false && cl2.reason === 'quiet-blocked',
    'B6: 静默期里 claim 拒收并点名 quiet（实 ' + cl2.reason + '）');
  a(typeof cl2.left === 'number' && cl2.left === 2, 'B7: 拒收回执带余量（left=' + cl2.left + '）');
  const stillPending = WA.events.active().filter(function (x) { return x.id === 'next'; })[0];
  a(!!stillPending && stillPending.status === 'pending',
    'B8: **拒收即零变化** —— next 仍是 pending（不因被挡而改状态）');
  roundTo(WA, 1);
  const cl3 = WA.events.claim(3);
  a(cl3.ok === false && cl3.reason === 'quiet-blocked' && cl3.left === 1, 'B9: 推进 1 轮仍在静默（left=' + cl3.left + '）');
  roundTo(WA, 2);
  const cl4 = WA.events.claim(4);
  a(cl4.ok === true && cl4.count === 1, 'B10: 满 2 轮后放行（实 count=' + cl4.count + '）');
  const stB = WA.events.stat();
  a(stB.quietBlocked >= 2, 'B11: 挡过几次记在台账上（实 ' + stB.quietBlocked + '）');
  // 这两个读数必须**当场**取下来：后面每一次 fresh() 都会把 WorldAxis 重装，
  //   WA.events 指向的已是新模块（闭包换了），stat 归零。实测：C3 放在末尾读
  //   WA.events.stat() 必红（读到的是最后一个 WX 实例的 0/0）——侵问是判据位置，不是产品缺陷。
  const seenSet = stB.quietSet, seenBlocked = stB.quietBlocked;

  // ───────── D 非恒真（三条反向） ─────────
  const WB = fresh(); arm(WB);
  WB.events.schedule({ id: 'small', title: '小事', kind: 'once', at: 0, impact: 4 });
  WB.events.claim(1);
  const dSmall = WB.events.complete('small', { ok: true });
  a(dSmall.quietRounds === 0 && dSmall.quietUntilRound === 0,
    'D0: 未达阈值（4 < 5）不静默（实 quietRounds=' + dSmall.quietRounds + '）');

  const WC = fresh(); arm(WC);
  WC.events.schedule({ id: 'fail', title: '没做成的大雷', kind: 'once', at: 0, impact: 9 });
  WC.events.claim(1);
  const dFail = WC.events.complete('fail', { ok: false });
  a(dFail.ok === true && WC.events.quietLeft().left === 0,
    'D1: **失败回执不立静默**（实 left=' + WC.events.quietLeft().left + '）');

  const WD = fresh(); arm(WD);
  roundTo(WD, 5);
  WD.events.schedule({ id: 'a1', title: '大雷一', kind: 'once', at: 0, impact: 9 });
  WD.events.claim(1); WD.events.complete('a1', { ok: true });
  const first = WD.events.quietLeft().until;
  // 第二件事**只能在静默期结束后**才 claim 得到（B6/B9 已证）——故推到第 7 轮
  //   再起第二件。首版写的是 6 轮：那一轮 left=1，complete 根本没发生，
  //   于是读到的 second 仍是第一件的到期轮（7 → 7）——判据在测一件事。
  a(WD.events.claim(2).ok === false, 'D2a: 静默期内第二件确实起不来（left=' + WD.events.quietLeft().left + '）');
  roundTo(WD, 7);
  WD.events.schedule({ id: 'a2', title: '大雷二', kind: 'once', at: 0, impact: 9 });
  const c2 = WD.events.claim(2);
  a(c2.ok === true, 'D2b: 静默期一过就放行（实 ok=' + c2.ok + '）');
  WD.events.complete('a2', { ok: true });
  const second = WD.events.quietLeft().until;
  a(second > first, 'D2: 第二件从**它自己那一轮**起算，解禁时刻只往后推（' + first + ' → ' + second + '）');

  // ───────── C 负控制（两向自证） ─────────
  // C1：关闭态下同一流程必须**不静默** —— 否则「默认关闭」这句话是假的。
  const WE = fresh();   // 不 arm
  WE.events.schedule({ id: 'z', title: '大雷', kind: 'once', at: 0, impact: 9 });
  WE.events.claim(1);
  const dOff = WE.events.complete('z', { ok: true });
  a(dOff.quietRounds === 0 && WE.events.claim(2).ok === true,
    'C1: 关闭态下震级 9 也**不静默**，下一轮照常认领');

  // C2：真源码破坏 → **内存副本重装** → 同款流程必须反向。
  //   口径取本仓原生负控制：ui-gate-sync 的 srcOverride（v2.61.0），零文件改写。
  //   不写「自己实现一个 pick 再自证」——那样两边都是我写的，判据恒真。
  const broken = s.replace('if (!isFinite(im) || im < min) return 0;', 'if (false) return 0;');
  a(broken !== s, 'C2a: 破坏锚点在真源码里命中（否则负控制是空转）');
  const WX = fresh({ srcOverride: { 'engines/events.js': broken } });
  WX.events.setSettings({ quietImpactMin: 5, quietRounds: 2 });
  const b4 = WX.events.quietRoundsFor(4, WX.events.getSettings());
  WX.events.schedule({ id: 'x4', title: '小事', kind: 'once', at: 0, impact: 4 });
  WX.events.claim(1);
  const dX = WX.events.complete('x4', { ok: true });
  a(b4 === 2 && dX.quietRounds === 2,
    'C2b: 破坏阈值比较后，震级 4 也静默（真版 0 / 破坏版 ' + b4 + '）——判据非恒真');
  a(WX.events.quietRoundsFor(6, WX.events.getSettings()) === 2,
    'C2c: 达阈值时两版同结论（破坏只改边界，不改主路径）');

  // C3：拒收路径真的被走过（否则 B6 可能只是「凑巧没候选」）。
  a(seenBlocked > 0 && seenSet > 0,
    'C3: quietSet 与 quietBlocked **两向都非零**（实 ' + seenSet + '/' + seenBlocked + '）——立起来过、也真挡住过');
}

if (require.main === module) {
  const a2 = function (cond, name) {
    if (cond) { PASS++; } else { FAIL++; console.log('  ✗ ' + name); }
  };
  try { runAll(a2); }
  catch (e) { FAIL++; console.log('  ✗ 判据失效：' + (e && e.stack)); }
  console.log('\nEVENT-QUIET-V2645: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' + (PASS + FAIL) : 'pass（' + PASS + ' 项）'));
  process.exitCode = FAIL ? 1 : 0;
}
module.exports = { runAll: runAll };
