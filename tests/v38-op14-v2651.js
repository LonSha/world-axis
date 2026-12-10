#!/usr/bin/env node
// WorldAxis tests/v38-op14-v2651.js (v2.651.0) — OPV38-14 调张弛（做得到）专锁
//   咬四件事：① 拍页上真挂着这一节（挂载是字面读点）；
//   ② 三档按钮真把 owner 的行表写改掉（不是只改本地枚举）；
//   ③ `tragic` 不在手感里，但**理由必须印在页面上**（不藏）；
//   ④ 拒收 / owner 缺席 / 引擎缺席三种情况都照实说「没落成」，不打成功样式。
//   本锁有意用**真引擎**（engines/pace-write.js）+ 假 owner（story-tone）联跑：
//   只验块本身的话，测不出「透传是否真落到 owner 行表」，而这正是本项的要害。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'ui/pages/pace-block.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const ENGINE = fs.readFileSync(path.join(BASE, 'engines/pace-write.js'), 'utf8');
const PANEL = fs.readFileSync(path.join(BASE, 'ui/panel.js'), 'utf8');
console.log('=== v38-op14-v2651: OPV38-14 调张弛（做得到） ===');

// ── A 源码面 ──
a(SRC.indexOf('WA.paceWrite.setPace(') >= 0, 'A1: 拨动走字面写点 WA.paceWrite.setPace(');
a(SRC.indexOf('WA.paceWrite.plan(') >= 0, 'A2: 三档清单取自 WA.paceWrite.plan(');
a(SRC.indexOf('WA.paceWrite.current(') >= 0, 'A3: 此刻档取自 WA.paceWrite.current(');
// 注意形态：按钮是 `id="wa-pw-' + key`（HTML 属性里的双引号），out 是 `set('wa-pw-out'`（JS 单引号）。
// 断言只咬「字面前缀真的出现在取 id 的位置」，不假设引号种类 —— 上一版按单引号咬，直接把正确实现判红。
a(SRC.indexOf('id="wa-pw-') >= 0 && SRC.indexOf("'wa-pw-out'") >= 0, 'A4: 按钮 id 前缀与 out 容器都在');
a(SRC.indexOf('store.transact') < 0 && SRC.indexOf('draft.') < 0, 'A5: 这一块零世界写（不自己碰 store）');
a(PANEL.indexOf('WA.panelPaceBlock') >= 0, 'A6: panel.js 里是**字面读点**（WA.panelPaceBlock）');
a(PANEL.indexOf('${__v38PW()}') >= 0, 'A7: 拍页挂载点存在（${__v38PW()}）');
a((PANEL.split('${__v38PW()}').length - 1) === 1, 'A8: 挂载只有 1 处（一项一落点，不重复堆）');

// ── 夹具：真引擎 + 假 story-tone ──
function load(o) {
  o = o || {};
  const WA = { registerModule: function () {}, ui: {} };
  const rows = Object.create(null);
  if (!o.noOwner) {
    WA.storyTone = {
      set: function (person, tone) {
        if (o.ownerReject) return { ok: false, reason: 'disabled' };
        const p = String(person || '*');
        rows[p] = String(tone);
        return { ok: true, person: p, tone: String(tone), label: 'L-' + tone };
      },
      get: function (person) {
        const p = String(person || '*');
        const t = rows[p] || 'natural';
        return { ok: true, person: p, tone: t, label: 'L-' + t, explicit: !!rows[p], from: 'test' };
      },
      list: function () {
        return { ok: true, rows: Object.keys(rows).map(function (k) { return { person: k, tone: rows[k] }; }) };
      }
    };
  }
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} },
    Object: Object, Array: Array, Math: Math, String: String, Number: Number,
    JSON: JSON, isFinite: isFinite, Date: Date, Error: Error };
  vm.createContext(ctx);
  if (!o.noEngine) vm.runInContext(ENGINE, ctx, { filename: 'engines/pace-write.js' });
  vm.runInContext(SRC, ctx, { filename: REL });
  return { WA: WA, B: WA.panelPaceBlock, rows: rows };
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
  a(html.indexOf('调张弛') >= 0, 'D1: 渲染出这一节标题');
  a(html.indexOf('id="wa-pw-loosen"') >= 0 && html.indexOf('id="wa-pw-steady"') >= 0
    && html.indexOf('id="wa-pw-tighten"') >= 0, 'D2: 三档按钮真的在页面上');
  a(html.indexOf('id="wa-pw-out"') >= 0, 'D3: 有 out 容器');
  a(html.indexOf('此刻 <b>稳着来</b>') >= 0 && html.indexOf('默认值') >= 0, 'D4: 此刻档念出来并标明是默认值');
  a(html.indexOf('悲剧是走向不是节奏') >= 0, 'D5: 刻意不给 tragic 的理由印在页面上（不藏）');
  a(html.indexOf('id="wa-pw-tragic"') < 0, 'D6: 页面上没有 tragic 按钮（手感旋钮不许改结局）');
  const f = bindFake(h.B);
  a(f.r.ok === true && !!f.handlers['#wa-pw-loosen'] && !!f.handlers['#wa-pw-steady']
    && !!f.handlers['#wa-pw-tighten'], 'D7: bind 装出三个 handler');
  f.handlers['#wa-pw-tighten']();
  const out = f.outs['wa-pw-out'] || '';
  a(out.indexOf('已拨到「紧一紧」') >= 0, 'D8: 点「紧一紧」把落成结果写进 out');
  a(out.indexOf('原始记录：story-tone 的行表') >= 0 && out.indexOf('本台账只是本进程的交互痕迹，重开就空') >= 0, 'D9: 明写真源是 owner 行表（台账不冒充真源）');
  a(out.indexOf('conflict') >= 0, 'D10: 台账里念出落点 tone = conflict');
  a(h.rows['*'] === 'conflict', 'D11: 写真的落到 owner 行表（不是只改本地枚举）');
  const html2 = h.B.render();
  a(html2.indexOf('此刻 <b>紧一紧</b>') >= 0 && html2.indexOf('你设的') >= 0, 'D12: 拨完再看，此刻档变成「你设的」');
  h.rows['*'] = 'tragic';
  const html3 = h.B.render();
  a(html3.indexOf('这不是调张弛设的档') >= 0 || html3.indexOf('不反读成缓/紧') >= 0,
    'D13: owner 里是 tragic 时页面说「不是调张弛设的档」，不反读成紧');
  const snap = h.B.snapshot();
  a(snap.has === true && snap.paces.length === 3 && snap.excluded.length === 1 && snap.excluded[0] === 'tragic',
    'D14: snapshot 报三档 + excluded 只有 tragic');
}

// ── N 负控制 ──
{
  const h = load({ ownerReject: true });
  const f = bindFake(h.B);
  f.handlers['#wa-pw-tighten']();
  const out = f.outs['wa-pw-out'] || '';
  a(out.indexOf('没落成') >= 0, 'N1: 负控制 —— owner 拒收 ⇒ 页面说「没落成」');
  a(out.indexOf('disabled') >= 0, 'N2: 负控制 —— owner 的拒收理由原样透传（不吞）');
  a(out.indexOf('wa-log-ok') < 0, 'N3: 负控制 —— 没落成时不打成功样式');
}
{
  const h = load({ noOwner: true });
  const f = bindFake(h.B);
  f.handlers['#wa-pw-loosen']();
  a((f.outs['wa-pw-out'] || '').indexOf('没落成') >= 0, 'N4: 负控制 —— story-tone 缺席 ⇒ 也说「没落成」');
  a(h.B.render().indexOf('此刻读不到') >= 0, 'N5: 负控制 —— story-tone 缺席时此刻档如实说读不到');
}
{
  const h = load({ noEngine: true });
  const html = h.B.render();
  a(html.indexOf('wa-pw-absent') >= 0 && html.indexOf('未能读取的项目') >= 0,
    'N6: 负控制 —— 引擎缺席 ⇒ 降级行标明是读数缺口而不是「手感刚好」');
  a(html.indexOf('id="wa-pw-loosen"') < 0, 'N7: 负控制 —— 引擎缺席时不出现可点按钮');
  const f = bindFake(h.B);
  a(!f.handlers['#wa-pw-loosen'], 'N8: 负控制 —— 引擎缺席时一个 handler 都不装（不静默假绑）');
}

console.log('V38-OP14: ' + (fail === 0 ? 'pass' : 'FAIL') + ' ' + pass + ' / ' + (pass + fail));
process.exit(fail === 0 ? 0 : 1);