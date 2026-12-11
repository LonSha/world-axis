'use strict';
/**
 * V40 EXV40-12 + EXV40-16 专项锁（v2.654.0）· 第 23 + 31 期（**必须同批**）
 *   回执：四个写口的结果压成 {ok, lineKey, op, code}，零读 store，拒收也得有码。
 *   结算口：参数归一 + 回执，写仍走 owner（零 transact），一本账只认一个 op。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function ctxOf(opt) {
  const o = opt || {};
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.clock = { now: function () { return 1700000000000; } };
  if (o.noClock) WA.clock = undefined;
  const calls = [];
  // 写口桩：**不碰 store**。若 settle 自己偷偷开事务，夹具里那个 transact 会当场炸。
  WA.threads = { resolve: function (id, p) { calls.push(['threads.resolve', id, p]); return { ok: true, reason: 'resolved', id: id, basis: (p && p.basis ? p.basis.length : 0) }; } };
  WA.eccentricThreads = { resolveThread: function (id, p) { calls.push(['eccentric.resolveThread', id, p]); return { ok: true, reason: 'resolved', id: id }; } };
  WA.threadSprout = { close: function (p) { calls.push(['sprout.close', p && p.id, p]); return { ok: true, reason: 'closed', id: (p && p.id), aftermath: p && p.aftermath }; } };
  WA.foreshadow = { resolve: function (id, ev) { calls.push(['foreshadow.resolve', id, ev]); return { ok: true, reason: 'resolved', id: id, status: 'paid' }; } };
  if (!o.noStore) WA.store = { get: function () { return {}; }, transact: function () { throw new Error('settle-must-not-transact'); } };
  vm.createContext(ctx);
  if (o.noReceipt !== true) vm.runInContext(source('engines/thread-receipt.js'), ctx, { filename: 'engines/thread-receipt.js' });
  if (o.noSettle !== true) vm.runInContext(source('engines/thread-settle.js'), ctx, { filename: 'engines/thread-settle.js' });
  ctx.__calls = calls;
  return ctx;
}
// ── A 回执归一（零读 store） ──
const A = ctxOf({ noStore: true, noSettle: true });
const rc = A.WorldAxis.threadReceipt;
a(rc.VERSION === '2.654.0', 'A1 版本 2.654.0');
const r1 = rc.of('close', 'threads:t1', { ok: true, reason: 'resolved' });
a(r1.ok === true && r1.code === 'resolved', 'A2 成功也照抄上游码（不把 resolved 洗成 ok）');
a(rc.of('close', 'threads:t1', { ok: true }).code === 'ok', 'A3 成功且没给码 ⇒ ok（唯一成功码）');
a(rc.of('close', 'threads:t1', { ok: false, reason: 'no-basis' }).code === 'no-basis', 'A4 拒收原码透传');
a(rc.of('close', 'threads:t1', { ok: false }).code === 'no-code', 'A5 拒收不说理由 ⇒ no-code（不洗成 unknown）');
a(rc.of('', 'threads:t1', { ok: true }).code === 'op-absent', 'A6 缺 op ⇒ op-absent');
a(rc.of('close', '', { ok: true }).code === 'line-absent', 'A7 缺 lineKey ⇒ line-absent');
a(rc.of('close', 'threads:t1', null).code === 'result-absent', 'A8 没有结果 ⇒ result-absent');
a(rc.of('close', 'threads:t1', { reason: 'x' }).code === 'result-absent', 'A9 有 reason 没 ok ⇒ 仍算没答（不猜成败）');
a(r1.lineKey === 'threads:t1' && r1.op === 'close', 'A10 回显 lineKey / op');
a(r1.at === 1700000000000 && r1.atKnown === true, 'A11 at 取 clock');
const r2 = rc.of('  close  ', '  threads:t1  ', { ok: true });
a(r2.op === 'close' && r2.lineKey === 'threads:t1', 'A12 两侧空白被 trim（回执不带你手滑的空格）');
const AN = ctxOf({ noStore: true, noSettle: true, noClock: true });
a(AN.WorldAxis.threadReceipt.of('close', 'threads:t1', { ok: true }).atKnown === false, 'A13 读不到时钟 ⇒ atKnown:false');
// ── B 结算分发（四个写口各走各的） ──
const B = ctxOf();
const sb = B.WorldAxis.threadSettle;
a(sb.VERSION === '2.654.0', 'B1 版本 2.654.0');
const b1 = sb.settle({ lineKey: 'threads:t1', op: 'close', payload: { answer: '他早跑了', basis: ['l1', 'l2'] } });
a(b1.ok === true && b1.code === 'resolved', 'B2 threads:close ⇒ 回执带 resolved');
a(B.__calls.length === 1 && B.__calls[0][0] === 'threads.resolve' && B.__calls[0][1] === 't1', 'B3 真调了 owner 的写口（id 取自 lineKey 冒号后）');
a(B.__calls[0][2].answer === '他早跑了' && B.__calls[0][2].basis.length === 2, 'B4 参数摊平到 owner 要的形状（answer/basis）');
a(b1.result && b1.result.basis === 2, 'B5 回执是加法：owner 原始结果原样带回（basis 还在）');
const b2 = sb.settle({ lineKey: 'eccentric:e1', op: 'dissolve', payload: { resolution: '原来是猫' } });
a(b2.ok === true && B.__calls[1][0] === 'eccentric.resolveThread' && B.__calls[1][2].resolution === '原来是猫', 'B6 eccentric:dissolve ⇒ resolveThread(id, payload)');
const b3 = sb.settle({ lineKey: 'sprout:sd_3_1', op: 'harvest', payload: { cost: '三个月', aftermath: '药箱空了' } });
a(b3.ok === true && B.__calls[2][0] === 'sprout.close' && B.__calls[2][2].id === 'sd_3_1', 'B7 sprout:harvest ⇒ close({id,...})（id 由 lineKey 补上）');
a(b3.result.aftermath === '药箱空了', 'B8 收线的余波原样回传');
const b4 = sb.settle({ lineKey: 'foreshadow:f1', op: 'payoff', payload: { eventId: 'ev_9' } });
a(b4.ok === true && B.__calls[3][0] === 'foreshadow.resolve' && B.__calls[3][2] === 'ev_9', 'B9 foreshadow:payoff ⇒ resolve(id, eventId)');
a(b4.result.status === 'paid', 'B10 兑现后的状态回传');
// ── C 拒收：不认的账不猜、一本账只认一个 op ──
const C = ctxOf();
a(C.WorldAxis.threadSettle.settle({ lineKey: 'nope:1', op: 'close' }).code === 'line-unknown', 'C1 未知账名 ⇒ line-unknown');
a(C.WorldAxis.threadSettle.settle({ lineKey: 'threads', op: 'close' }).code === 'line-unknown', 'C2 没有冒号 ⇒ line-unknown（不猜一本）');
const c3 = C.WorldAxis.threadSettle.settle({ lineKey: 'current:c1', op: 'close' });
a(c3.code === 'op-unsupported' && c3.why.indexOf('不在这四本私账里') >= 0, 'C3 暗流明说没有结算口（不是 line-unknown）');
a(C.WorldAxis.threadSettle.settle({ lineKey: 'threads:t1', op: 'dissolve' }).code === 'op-unsupported', 'C4 threads 不接 dissolve ⇒ op-unsupported');
a(C.WorldAxis.threadSettle.settle({ lineKey: 'threads:t1' }).code === 'op-absent', 'C5 缺 op ⇒ op-absent');
a(C.WorldAxis.threadSettle.settle({ op: 'close' }).code === 'line-absent', 'C6 缺 lineKey ⇒ line-absent');
const c7 = C.WorldAxis.threadSettle.settle({ lineKey: 'threads:t1', op: 'close' });
a(c7.code === 'resolved', 'C7 合法调用照常走通（C1–C6 不是把所有调用都拒了）');
const D = ctxOf();
delete D.WorldAxis.threads;
a(D.WorldAxis.threadSettle.settle({ lineKey: 'threads:t1', op: 'close' }).code === 'owner-absent', 'C8 写口缺席 ⇒ owner-absent');
const E = ctxOf();
E.WorldAxis.threads = { resolve: function () { throw new Error('boom-case'); } };
const e1 = E.WorldAxis.threadSettle.settle({ lineKey: 'threads:t1', op: 'close' });
a(e1.code === 'owner-throw' && e1.why.indexOf('boom-case') >= 0, 'C9 写口抛错 ⇒ owner-throw + 原文');
const F = ctxOf({ noReceipt: true });
a(F.WorldAxis.threadSettle.settle({ lineKey: 'threads:t1', op: 'close' }).code === 'receipt-absent', 'C10 回执归一器缺席 ⇒ receipt-absent');
const G = ctxOf();
G.WorldAxis.threads = { resolve: function () { return { ok: false, reason: 'no-basis' }; } };
const g1 = G.WorldAxis.threadSettle.settle({ lineKey: 'threads:t1', op: 'close' });
a(g1.ok === false && g1.code === 'no-basis', 'C11 owner 拒收码成了回执码（调用方只认一个字段）');
a(g1.result && g1.result.reason === 'no-basis', 'C12 拒收时 owner 原结果也还在');
// ── H 零写 / 只读能力 ──
const H = ctxOf();
a(H.WorldAxis.threadSettle.settle({ lineKey: 'threads:t1', op: 'close', payload: { answer: 'a', basis: ['l1'] } }).ok === true, 'H1 「一开就炸」的事务下结算成功 ⇒ 它自己零 transact');
a(typeof H.WorldAxis.store.get === 'function', 'H2 夹具仍提供 store.get（证明 H1 不是没装 store）');
const I = ctxOf();
a(I.WorldAxis.threadSettle.can('close', 'threads:t1').ok === true, 'H3 can() 说得出这笔账归谁结');
a(I.WorldAxis.threadSettle.can('close', 'current:c1').ok === false, 'H4 can() 对暗流照实说不行');
a(I.WorldAxis.threadSettle.can('close', 'nope:1').ok === false, 'H5 can() 对未知账照实说不行');
a(I.WorldAxis.threadSettle.OPS.length === 4 && new Set(I.WorldAxis.threadSettle.OPS.map(function (x) { return x.split(':')[1]; })).size === 4,
  'H6 四个 op 互不相同（四种语义没被压成一个词）');
// ── I 面板真读者（结案按钮走统一口） ──
const panel = source('ui/panel.js');
const at = panel.indexOf("on('#wa-threads-resolve'");
const seg = panel.slice(at, panel.indexOf("on('#wa-threads-abandon'", at));
a(seg.indexOf('WA.threadSettle.settle(') >= 0, 'I1 面板「结案」按钮走统一结算口（真读者）');
a(seg.indexOf("op: 'close'") >= 0 && seg.indexOf("lineKey: 'threads:'") >= 0, 'I2 传的是 threads:<id> + close');
a(seg.indexOf('st.result') >= 0, 'I3 仍用 owner 原始结果渲染（回执是加法不是替代）');
a(seg.indexOf('WA.threads.resolve') >= 0, 'I4 结算口缺席时退回原写口（不把面板绑死在新增引擎上）');
a(seg.indexOf('no-code') >= 0, 'I5 回执码写进结果行（拒收但没理由时不再是空白）');
const settleSrc = source('engines/thread-settle.js');
a(settleSrc.indexOf('WA.threadReceipt.of') >= 0, 'I6 结算口真的读回执归一器（不是各写各的码）');
// ── J 登记与源码纪律 ──
const idx = source('index.js'), run = source('tests/run.js'), table = source('engines/tool-diag-tables.js'), wit = source('tests/reject-v2780.js');
a(idx.indexOf("'engines/thread-receipt.js'") >= 0 && idx.indexOf("'engines/thread-settle.js'") >= 0, 'J1 index.js 两处已登记');
a(idx.indexOf("'engines/thread-receipt.js'") < idx.indexOf("'engines/thread-settle.js'"), 'J2 回执排在结算口之前（装载次序成立）');
a(run.indexOf("'engines/thread-receipt.js'") >= 0 && run.indexOf("'engines/thread-settle.js'") >= 0, 'J3 tests/run.js 两处已登记');
a(table.indexOf("'engines/thread-receipt.js': 'threadReceipt'") >= 0 && table.indexOf("'engines/thread-settle.js': 'threadSettle'") >= 0, 'J4 tool-diag 两处已登记');
['op-absent', 'result-absent', 'no-code', 'line-unknown', 'op-unsupported', 'owner-absent', 'owner-throw', 'receipt-absent'].forEach(function (c, i) {
  a(wit.indexOf("trip('" + c + "'") >= 0, 'J5-' + (i + 1) + ' 新拒收码有见证：' + c);
});
function strip(s) { return s.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').filter(function (l) { return !/^\s*\/\//.test(l); }).join('\n'); }
const rcCode = strip(source('engines/thread-receipt.js'));
a(rcCode.indexOf('transact') < 0 && rcCode.indexOf('store') < 0, 'J6 回执源码里没有 store / transact（零读写）');
const stCode = strip(settleSrc);
a(stCode.indexOf('transact') < 0, 'J7 结算口源码里没有 transact');
a(stCode.indexOf('Date.now') < 0 && stCode.indexOf('Math.random') < 0, 'J8 结算口不含 Date.now / 随机数');
a(rcCode.indexOf('Date.now') < 0, 'J9 回执不含 Date.now');
console.log('V40 EXV40-12/EXV40-16: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);
