#!/usr/bin/env node
'use strict';
/**
 * WorldAxis tests/ui-host-contract-v2670.js (v2.670.0) — UI 组件契约 + 局部刷新宿主专锁
 *
 * ── 它治什么 ─────────────────────────────────────────────────────
 *   ui/ui-host.js 是 A 方案（不引框架的组件化）的地基：把「整块重排」变成「同态重绘不动 DOM」。
 *   这一层最坏的失败形态不是报错，而是**静默**：
 *     · render 抛了却被吞成空串 ⇒ 页面看起来「就是空的」，读数说成功；
 *     · 没挂过却被算成 skip ⇒ 宿主里是空壳而计数说省了一次重排；
 *     · 未注册的 id 渲染成空壳 ⇒ 「组件没登记」与「组件渲染了空」同形。
 *   所以本锁三组：A 契约四态（拒挂/登记）；B 生命周期（mount → skip → recomposed → dispose）；
 *   C 真环境集成（ui-gate-sync fresh：renderBody 真的走 uiHost、skip 真不重排、uiHost 缺席真退回老路）。
 *
 * ── 口径 ──────────────────────────────────────────────────────────
 *   · A/B 组在纯 vm 沙箱里跑 ui/ui-host.js 本体（无 DOM、无 store）——它必须零 DOM 依赖。
 *   · C 组用 ui-gate-sync.fresh() 装真环境（与 tests/ui-gate.js 同一入口），不另造夹具。
 *   · 不写盘、不改产品状态：C 组只点 tab 与调 refresh，跑完不落盘。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(BASE, 'ui', 'ui-host.js'), 'utf8');

let n = 0, bad = 0;
function a(ok, msg) { n++; if (!ok) { bad++; console.log('  ✗ ' + msg); } else { console.log('  ✓ ' + msg); } }

function loadHost() {
  const sandbox = { window: { WorldAxis: { registerModule: function () {} } }, console: console };
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox, { filename: 'ui/ui-host.js' });
  return sandbox.window.WorldAxis.uiHost;
}

console.log('■ A 组：契约（缺哪一项都具名拒挂，不猜）');
const h = loadHost();
a(!!h && typeof h.define === 'function' && typeof h.mount === 'function' && typeof h.refresh === 'function'
  && typeof h.dispose === 'function' && typeof h.list === 'function' && typeof h.stat === 'function',
  'A1 出口面齐（define/mount/refresh/dispose/list/stat）');
a(h.define({}).reason === 'missing-id', 'A2 缺 id ⇒ missing-id');
a(h.define({ id: 'x' }).reason === 'missing-render', 'A3 缺 render ⇒ missing-render');
a(h.define({ id: 'x', render: function () { return ''; } }).reason === 'missing-commit',
  'A4 缺 commit ⇒ missing-commit（宿主不自设 innerHTML：会绕过视角过滤）');
a(h.mount('nope', {}).reason === 'not-registered', 'A5 未注册 id ⇒ not-registered（不渲染空壳）');
a(h.define({ id: 'ok1', render: function () { return '1'; }, commit: function () {} }).ok === true
  && h.refresh('ok1', null).reason === 'bad-host', 'A6 无宿主 ⇒ bad-host');
a(h.define({ id: 'boom', render: function () { throw new Error('boom'); }, commit: function () {} })
  && h.mount('boom', {}).reason === 'render-threw', 'A7 render 抛 ⇒ render-threw（不吞成空）');
a(h.define({ id: 'nonstr', render: function () { return 123; }, commit: function () {} })
  && h.mount('nonstr', {}).reason === 'render-not-string', 'A8 render 非字符串 ⇒ render-not-string');
a(h.define({ id: 'cboom', render: function () { return 'x'; }, commit: function () { throw new Error('c'); } })
  && h.mount('cboom', {}).reason === 'commit-threw', 'A9 commit 抛 ⇒ commit-threw');

console.log('■ B 组：生命周期（mount → skip → recomposed → dispose）');
let commits = 0;
const el = {};
const d1 = h.define({ id: 't1', render: function () { return '<b>1</b>'; }, commit: function (e, html) { commits++; e.html = html; } });
a(d1.ok === true && h.list().filter(function (x) { return x.id === 't1'; }).length === 1, 'B1 合法 define ⇒ ok 且 list 可见');
const r1 = h.refresh('t1', el);
a(r1.ok === true && r1.action === 'mount', 'B2 首次 refresh 等价 mount（第一次不算 skip）');
const r2 = h.refresh('t1', el);
a(r2.ok === true && r2.action === 'skip' && commits === 1, 'B3 同 html 再刷 ⇒ skip 且 commit 零调用（不动 DOM）');
let mk = '<b>2</b>', commits2 = 0;
const el2 = {};
h.define({ id: 't2', render: function () { return mk; }, commit: function (e, html) { commits2++; e.html = html; } });
h.mount('t2', el2);
mk = '<b>3</b>';
const r3 = h.refresh('t2', el2);
a(r3.action === 'recomposed' && commits2 === 2 && el2.html === '<b>3</b>', 'B4 html 变 ⇒ recomposed（skip 不是恒真）');
const r4 = h.dispose('t1', el);
a(r4.ok === true && r4.called === false, 'B5 dispose（无 dispose 回调）⇒ ok / called:false');
a(h.refresh('t1', el).action === 'mount', 'B6 dispose 后托管标记摘除 ⇒ 再刷回到 mount');
let called = 0;
h.define({ id: 't3', render: function () { return 'z'; }, commit: function (e, html) { e.h = html; }, dispose: function () { called++; } });
h.mount('t3', {});
const r5 = h.dispose('t3', {});
a(r5.called === true && called === 1, 'B7 dispose 真调 spec.dispose');
const st = h.stat();
a(st.mounts >= 3 && st.skipped >= 1 && st.recomposed >= 1 && st.threw >= 3 && st.disposed === 2,
  'B8 stat 七数如实（mounts≥3 / skipped≥1 / recomposed≥1 / threw≥3 / disposed=2）');
a(typeof h.VERSION === 'string' && h.VERSION.length > 0, 'B9 VERSION 在位');

console.log('■ C 组：真环境集成（ui-gate-sync fresh）');
const gate = require('./ui-gate-sync.js');
const env = gate.fresh();
const WA = env.WA;
a(!!WA.uiHost && WA.uiHost.list().length === 0,
  'C1 装载期不登记（renderBody 惰性补登记：不依赖文件装载序）');
const panel = env.dom.getElementById('wa-panel');
const tabs = panel.querySelectorAll('.wa-tab');
function tabOf(p) { return tabs.filter(function (t) { return t.dataset.page === p; })[0]; }
const b4 = WA.uiHost.stat();
tabOf('world').click();
const af1 = WA.uiHost.stat();
a(af1.mounts === b4.mounts + 1 && WA.uiHost.list().some(function (x) { return x.id === 'panel.page'; }),
  'C2 首次切页即 mount 且完成登记（mounts ' + b4.mounts + '->' + af1.mounts + '）');
const body = panel.querySelector('.wa-body');
const firstNode = body.childNodes[0];
const rr = WA.uiHost.refresh('panel.page', body);
a(rr.ok === true && rr.action === 'skip', 'C3 无状态变化再刷 ⇒ skip');
a(body.childNodes[0] === firstNode, 'C4 skip 后首节点身份不变（未重排）');
tabOf('people').click();
a(WA.uiHost.stat().recomposed > af1.recomposed, 'C5 切到另一页 ⇒ recomposed（页面变了）');
const saved = WA.uiHost;
WA.uiHost = undefined;
let legacyOk = false, legacyHtml = '';
try {
  tabOf('events').click();
  legacyHtml = body.innerHTML;
  legacyOk = !!legacyHtml && legacyHtml.length > 0;
} catch (e) { legacyOk = false; }
WA.uiHost = saved;
a(legacyOk, 'C6 uiHost 缺席 ⇒ 退回 stageOut 老路（页面仍渲染，无硬依赖；实长 ' + legacyHtml.length + '）');
a(WA.uiHost.stat().refused > 0 || WA.uiHost.list().length >= 1, 'C7 恢复后宿主仍在位（list 非空）');

console.log('ui-host-contract-v2670: ' + (n - bad) + ' pass / ' + bad + ' fail');
process.exitCode = bad ? 1 : 0;
