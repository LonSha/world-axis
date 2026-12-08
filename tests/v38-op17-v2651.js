#!/usr/bin/env node
// WorldAxis tests/v38-op17-v2651.js (v2.651.0) — OPV38-17 并排对照（平行世界页）专锁
//   咬四件事：① 平行世界页上真挂着这一节；② 面清单取自引擎（不另立枚举）；
//   ③ 「不可比」与「不同」在页面上分得开（缺值不算差异）；④ 负控制：缺席/拒读不打成功样式。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'ui/pages/parallel-block.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const PANEL = fs.readFileSync(path.join(BASE, 'ui/panel.js'), 'utf8');
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
console.log('=== v38-op17-v2651: OPV38-17 并排对照（平行世界页） ===');

// ── A 源码与挂载面 ──
a(SRC.indexOf('WA.parallelDiff.read(') >= 0, 'A1: 块里有字面读点 WA.parallelDiff.read(');
a(SRC.indexOf('WA.parallelDiff.FACETS') >= 0, 'A2: 面清单取自引擎 WA.parallelDiff.FACETS（不另立第二套枚举）');
a(SRC.indexOf('WA.panelParallelBlock = {') >= 0, 'A3: 导出面 WA.panelParallelBlock');
a(PANEL.indexOf('WA.panelParallelBlock') >= 0, 'A4: panel.js 里是**字面读点**');
a(PANEL.indexOf('out += __v38XD();') >= 0, 'A5: 平行世界页挂载点存在（out += __v38XD()）');
a((PANEL.split('out += __v38XD();').length - 1) === 1, 'A6: 调用点只有 1 处');
a(CODE.indexOf('store.transact') < 0 && CODE.indexOf('localStorage') < 0, 'A7: 这一块零世界写、零落盘');
a(SRC.indexOf('wa-xd-absent') >= 0, 'A8: 降级行有固定 id（wa-xd-absent）');

// ── 夹具 ──
function load(o) {
  o = o || {};
  const WA = { registerModule: function () {} };
  if (!o.noEngine) {
    WA.parallelDiff = {
      FACETS: ['place', 'doing', 'status', 'wants'],
      read: function (spec) {
        if (o.readFail) return { ok: false, reason: 'disabled' };
        return { ok: true,
          here: { name: '甲', card: { name: '甲' } }, there: { name: '乙', card: { name: '乙' } },
          facets: [
            { key: 'place', cn: '所在', here: '北屋', there: '南巷', comparable: true, same: false },
            { key: 'doing', cn: '在做', here: '劈柴', there: '劈柴', comparable: true, same: true },
            { key: 'status', cn: '状态', here: '伤', there: null, comparable: false, same: null },
            { key: 'wants', cn: '惦记', here: '报仇', there: '报仇', comparable: true, same: true }
          ],
          delta: [{ facet: 'place', cn: '所在', here: '北屋', there: '南巷' }],
          echoes: [{ who: '甲', reading: '他以为会活着回来', expected: ['他回来'], actual: ['他死了'] }],
          sources: ['elsewhere.card', 'path-echo.bystanders'],
          absent: ['path-echo：1 人没收到这条消息（不产生虚假遗憾）',
            'counterfactual-echo：只有 evokeEcho 写口，没有读口 —— 本台不编'],
          text: '这边「甲」 vs 那边「乙」：差 1 面' };
      },
      stat: function () { return { reads: 3, refusals: 0, lastReason: 'ok', faults: { 'elsewhere-card': 1 } }; },
      reset: function () { return { ok: true }; }
    };
    // v2.652.0：本台设置读写口的默认桩（`noSet` 造「读写口缺席」现场）。
    if (!o.noSet) {
      WA.parallelDiff.getSettings = function () { return { enabled: true, maxRows: 12 }; };
      WA.parallelDiff.setSettings = function () { return { ok: true }; };
    }
  }
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, document: { getElementById: function (id) {
      return { value: (o.vals && o.vals[id]) || '' };
    } }, Object: Object, Array: Array, Math: Math, String: String, Number: Number, JSON: JSON, Date: Date, Error: Error };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: REL });
  return { WA: WA, B: WA.panelParallelBlock };
}
function bindFake(B) {
  const handlers = {}, outs = {};
  const r = B.bind({ on: function (sel, fn) { handlers[sel] = fn; }, set: function (id, html) { outs[id] = html; } });
  return { r: r, handlers: handlers, outs: outs };
}

// ── D 功能面 ──
{
  const h = load({});
  a(typeof h.WA.panelParallelBlock.snapshot === 'function', 'D0: 快照口在位（锁与诊断按它取只读快照）');
  const html = h.B.render();
  a(html.indexOf('并排对照') >= 0, 'D1: 渲染出这一节标题');
  a(html.indexOf('id="wa-xd-read"') >= 0 && html.indexOf('id="wa-xd-stat"') >= 0, 'D2: 两个按钮真的在页面上');
  a(html.indexOf('id="wa-xd-here"') >= 0 && html.indexOf('id="wa-xd-there"') >= 0 && html.indexOf('id="wa-xd-decision"') >= 0, 'D3: 三个输入都在');
  a(html.indexOf('id="wa-xd-out"') >= 0, 'D4: 有 out 容器');
  a(html.indexOf('place · doing · status · wants') >= 0, 'D5: 面清单上屏（取自引擎）');
  a(html.indexOf('一侧缺值不算差异') >= 0, 'D6: 口径写在页面上（缺值不算差异）');
}
{
  const h = load({ vals: { 'wa-xd-here': '甲', 'wa-xd-there': '乙', 'wa-xd-decision': 'd1' } });
  const f = bindFake(h.B);
  a(f.r.ok === true && !!f.handlers['#wa-xd-read'], 'D7: bind 装出「并排读」handler');
  f.handlers['#wa-xd-read']();
  const out = f.outs['wa-xd-out'] || '';
  a(out.indexOf('这边「甲」') >= 0, 'D8: 点「并排读」把结果写进 out');
  a(out.indexOf('elsewhere.card') >= 0, 'D9: 来源逐条列出');
  const html = h.B.render();
  a(html.indexOf('不可比（一侧缺值，不算差异）') >= 0, 'D10: 缺值那面标「不可比」而不是「不同」');
  a(html.indexOf('差异（1）') >= 0, 'D11: 差异段带条数');
  a(html.indexOf('北屋 → 南巷') >= 0, 'D12: 差异带两侧真值');
  a(html.indexOf('未走之路的回声（1）') >= 0, 'D13: 回声道单独成节');
  a(html.indexOf('他以为会活着回来') >= 0, 'D14: 回声念出当事人的读数');
  a(html.indexOf('未能读取的项目（2）') >= 0, 'D15: 缺口段带条数');
  a(html.indexOf('1 人没收到这条消息') >= 0, 'D16: 盲区人数上屏');
  const snap = h.B.snapshot();
  a(snap.has === true && snap.readYet === true && snap.delta === 1 && snap.comparable === 3, 'D17: snapshot 记下可比面数与差异数');
  a(snap.here === '甲' && snap.there === '乙', 'D18: snapshot 两侧名字分开记');
}
{
  const h = load({});
  const f = bindFake(h.B);
  f.handlers['#wa-xd-stat']();
  a((f.outs['wa-xd-out'] || '').indexOf('读取 3 次') >= 0, 'D19: 台账念出读取次数');
  f.handlers['#wa-xd-reset']();
  a(h.B.snapshot().readYet === false, 'D20: 清台账同时清掉上一次读数');
}

// ── S 本台设置（v2.652.0）──────────────────────────────────────────────
//   与 v38-op16 的 S 段同规：设置区是「设置键 → 玩家手」的唯一通路，红的方式很安静。
{
  const h = load({});
  const html = h.B.render();
  a(html.indexOf('id="wa-xd-set-save"') >= 0, 'S1: 本台设置区渲染出保存按钮');
  a(html.indexOf('id="wa-xd-set-maxrows"') >= 0, 'S2: 回声上限有控件（内容取舍不是实现说了算）');
  a(html.indexOf('id="wa-xd-set-enabled"') >= 0, 'S3: 读数开关也在');
  a(html.indexOf('min="2"') >= 0 && html.indexOf('max="40"') >= 0,
    'S4: 滑块区间取自登记表声明（拖得到的范围 == 引擎接受的契约）');
}
{
  const h = load({});
  let saved = null, reads = 0;
  h.WA.parallelDiff.getSettings = function () {
    reads += 1;
    return reads > 1 ? { enabled: true, maxRows: 6 } : { enabled: true, maxRows: 12 };
  };
  h.WA.parallelDiff.setSettings = function (next) { saved = Object.assign({}, next); return { ok: true }; };
  h.WA.settingsBus = { boundsOf: function () { return { maxRows: [2, 40] }; } };
  h.B.render();                       // 页面在屏：先读一次现值
  const f = bindFake(h.B);
  a(!!f.handlers['#wa-xd-set-save'], 'S5: bind 装出保存 handler（不是只有按钮没接线）');
  f.handlers['#wa-xd-set-save']();
  a(saved && saved.maxRows === 12, 'S6: 保存真的调到 setSettings');
  a(reads >= 2, 'S7: 回显走**回读**（不是把提交值当已生效）');
  a((f.outs['wa-xd-set-out'] || '').indexOf('回声最多 6 行') >= 0,
    'S8: 回显按真实结果（回读 6 就报 6，不是提交的 12）');
}
{
  const h = load({});
  h.WA.parallelDiff.getSettings = function () { return { enabled: true, maxRows: 12 }; };
  h.WA.parallelDiff.setSettings = function () { return { ok: false, reason: 'bounds-rejected' }; };
  const f = bindFake(h.B);
  f.handlers['#wa-xd-set-save']();
  const out = f.outs['wa-xd-set-out'] || '';
  a(out.indexOf('保存失败') >= 0 && out.indexOf('bounds-rejected') >= 0,
    'S9: 负控制 —— 写口拒收 ⇒ 如实报失败并带理由');
  a(out.indexOf('wa-log-ok') < 0, 'S10: 负控制 —— 失败时不打成功样式');
}
{
  const h = load({ noSet: true });
  const html = h.B.render();
  a(html.indexOf('wa-xd-set-absent') >= 0, 'S11: 负控制 —— 读写口缺席 ⇒ 写明入口缺口');
  a(html.indexOf('id="wa-xd-set-save"') < 0, 'S12: 负控制 —— 读写口缺席时不渲染假控件');
}
// ── N 负控制 ──
{
  const h = load({ noEngine: true });
  const html = h.B.render();
  a(html.indexOf('wa-xd-absent') >= 0 && html.indexOf('未能读取的项目') >= 0, 'N1: 负控制 —— 引擎缺席 ⇒ 降级行明写未能读取的项目');
  a(html.indexOf('wa-xd-read') < 0, 'N2: 负控制 —— 缺席时不出现可点按钮');
  a(h.B.snapshot().has === false, 'N3: 负控制 —— snapshot 如实说没有引擎');
}
{
  const h = load({ readFail: true });
  const f = bindFake(h.B);
  f.handlers['#wa-xd-read']();
  a((f.outs['wa-xd-out'] || '').indexOf('读不到') >= 0, 'N4: 负控制 —— 引擎拒收 ⇒ 页面说「读不到」');
  a((f.outs['wa-xd-out'] || '').indexOf('wa-log-ok') < 0, 'N5: 负控制 —— 拒收不打成功样式');
  a((f.outs['wa-xd-out'] || '').indexOf('不是「两边一样」') >= 0, 'N6: 负控制 —— 明写「没读」与「两边一样」是两件事');
}
{
  const h = load({ noEngine: true });
  const f = bindFake(h.B);
  f.handlers['#wa-xd-read']();
  a((f.outs['wa-xd-out'] || '').indexOf('未装载') >= 0, 'N7: 负控制 —— 引擎缺席时点按钮报未装载（不静默）');
}

console.log('V38-OP17: ' + (fail === 0 ? 'pass' : 'FAIL') + ' ' + pass + ' / ' + (pass + fail));
process.exit(fail === 0 ? 0 : 1);