#!/usr/bin/env node
// WorldAxis tests/v38-op13-v2651.js (v2.651.0) — OPV38-13 张力曲线（看得见）专锁
//   咬四件事：① 拍页上真挂着这一节（挂载是字面读点，不是动态取值）；
//   ② 缺席被渲染成「读数缺口」而不是空白；③ 两个按钮真把读数写到 out 容器；
//   ④ 空环不画假曲线。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'ui/pages/tension-curve-block.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const PANEL = fs.readFileSync(path.join(BASE, 'ui/panel.js'), 'utf8');
console.log('=== v38-op13-v2651: OPV38-13 张力曲线（看得见） ===');

// ── A 源码面 ──
a(SRC.indexOf('WA.tensionCurve.curve(') >= 0, 'A1: 块里有字面读点 WA.tensionCurve.curve(');
a(SRC.indexOf('WA.tensionCurve.view(') >= 0, 'A2: 块里有字面读点 WA.tensionCurve.view(');
a(SRC.indexOf('WA.tensionCurve.sample(') >= 0, 'A3: 「取一次读数」走 WA.tensionCurve.sample(');
a(SRC.indexOf('wa-tc-sample') >= 0 && SRC.indexOf('wa-tc-curve') >= 0, 'A4: 两个按钮 id 都在（取一次 / 看曲线）');
a(SRC.indexOf('store.transact') < 0, 'A5: 这一块零世界写');
a(PANEL.indexOf('WA.panelTensionCurveBlock') >= 0, 'A6: panel.js 里是**字面读点**（WA.panelTensionCurveBlock）');
a(PANEL.indexOf('${__v38TC()}') >= 0, 'A7: 拍页挂载点存在（${__v38TC()}）');
a((PANEL.split('${__v38TC()}').length - 1) === 1, 'A8: 挂载只有 1 处（一项一落点，不重复堆）');

// ── 夹具 ──
function load(o) {
  o = o || {};
  const WA = { registerModule: function () {}, clock: { now: function () { return 500; } }, ui: {} };
  if (!o.noEngine) {
    WA.tensionCurve = {
      view: function () { return { enabled: true, cap: 24, count: 2, last: { round: 2, bandCn: '绷紧' }, text: '上次采样：第 2 轮 · 绷紧' }; },
      curve: function () {
        if (o.curveFail) return { ok: false, reason: 'disabled' };
        if (o.empty) return { ok: true, count: 0, cap: 24, band: null, since: null, curve: [], text: '环里还没有点' };
        return { ok: true, count: 2, cap: 24, band: 'tense', since: 1, curve: [
          { round: 1, score: 40, band: 'steady' }, { round: 2, score: 62, band: 'tense' }], text: '最近 2 轮：tense' };
      },
      sample: function () {
        if (o.sampleFail) return { ok: false, reason: 'disabled' };
        return { ok: true, round: 3, score: 62, band: 'tense', bandCn: '绷紧', text: '第 3 轮 · 绷紧（62）',
          parts: [{ key: 'suspense', label: '悬念存量', weight: 40, present: true, value: 0.5, score: 20, note: '悬着 4 条' },
            { key: 'wakeup', label: '戏势', weight: 15, present: false, value: null, score: null, note: 'no-scene：宿主没给现场' }] };
      }
    };
  }
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Object: Object, Array: Array,
    Math: Math, String: String, Number: Number, JSON: JSON, isFinite: isFinite, Date: Date, Error: Error };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: REL });
  return { WA: WA, B: WA.panelTensionCurveBlock };
}
function bindFake(B) {
  const handlers = {}, outs = {};
  const r = B.bind({ on: function (sel, fn) { handlers[sel] = fn; }, set: function (id, html) { outs[id] = html; } });
  return { r: r, handlers: handlers, outs: outs };
}

// ── D 功能面 ──
{
  const h = load({});
  const html = h.B.render();
  a(html.indexOf('张力曲线') >= 0, 'D1: 渲染出这一节标题');
  a(html.indexOf('id="wa-tc-sample"') >= 0 && html.indexOf('id="wa-tc-curve"') >= 0, 'D2: 两个按钮真的在页面上');
  a(html.indexOf('id="wa-tc-out"') >= 0, 'D3: 有 out 容器');
  a(html.indexOf('自第 1 轮起') >= 0, 'D4: 当前档把「自第几轮起」念出来');
  a(html.indexOf('第 1 轮') >= 0 && html.indexOf('第 2 轮') >= 0, 'D5: 缩略图逐轮带轮号（title 里）');
  a(html.indexOf('不按 0 分算') >= 0, 'D6: 缺席口径写在页面上（不按 0 分算）');
}
{
  const h = load({ noEngine: true });
  const html = h.B.render();
  a(html.indexOf('wa-tc-absent') >= 0, 'D7: 引擎缺席 ⇒ 降级行带 id wa-tc-absent');
  a(html.indexOf('未能读取的项目') >= 0, 'D8: 文案明写「读数缺口」而不是空白');
  a(html.indexOf('wa-tc-sample') < 0, 'D9: 缺席时不出现可点按钮（不装作能取读数）');
}
{
  const h = load({});
  const f = bindFake(h.B);
  a(f.r.ok === true && !!f.handlers['#wa-tc-sample'] && !!f.handlers['#wa-tc-curve'], 'D10: bind 装出两个 handler');
  f.handlers['#wa-tc-sample']();
  a((f.outs['wa-tc-out'] || '').indexOf('第 3 轮 · 绷紧') >= 0, 'D11: 点「取一次读数」把结果写进 out');
  a((f.outs['wa-tc-out'] || '').indexOf('悬念存量') >= 0, 'D12: 逐段摆出来（在场段带权重）');
  a((f.outs['wa-tc-out'] || '').indexOf('no-scene') >= 0, 'D13: 缺席段也摆出来（点名叫 no-scene）');
  f.handlers['#wa-tc-curve']();
  a((f.outs['wa-tc-out'] || '').indexOf('最近 2 轮') >= 0, 'D14: 点「看曲线」念出区间');
  a((f.outs['wa-tc-out'] || '').indexOf('第 2 轮') >= 0, 'D15: 曲线逐轮列出');
}
{
  const h = load({ empty: true });
  const html = h.B.render();
  a(html.indexOf('环里还没有点') >= 0, 'D16: 空环明写「还没有点」，不画假曲线');
  a(html.indexOf('style="display:inline-block;width:10px') < 0, 'D17: 空环一个格子都不画');
}
{
  const h = load({});
  const snap = h.B.snapshot();
  a(snap.has === true && snap.band === 'tense' && snap.since === 1, 'D18: snapshot 只读取档与 since');
}

// ── N 负控制 ──
{
  const h = load({ sampleFail: true });
  const f = bindFake(h.B);
  f.handlers['#wa-tc-sample']();
  a((f.outs['wa-tc-out'] || '').indexOf('取不到读数') >= 0, 'N1: 负控制 —— 引擎拒收 ⇒ 页面说「取不到读数」');
  a((f.outs['wa-tc-out'] || '').indexOf('wa-log-ok') < 0, 'N2: 负控制 —— 拒收时不打成功样式（不把没落成渲染成成功）');
}
{
  const h = load({ curveFail: true });
  const f = bindFake(h.B);
  f.handlers['#wa-tc-curve']();
  a((f.outs['wa-tc-out'] || '').indexOf('读不到曲线') >= 0, 'N3: 负控制 —— curve 拒收 ⇒ 页面照实说读不到');
}
{
  const h = load({ noEngine: true });
  const f = bindFake(h.B);
  f.handlers['#wa-tc-sample']();
  a((f.outs['wa-tc-out'] || '').indexOf('未装载') >= 0, 'N4: 负控制 —— 引擎缺席时点按钮报未装载（不静默）');
}

console.log('V38-OP13: ' + (fail === 0 ? 'pass' : 'FAIL') + ' ' + pass + ' / ' + (pass + fail));
process.exit(fail === 0 ? 0 : 1);