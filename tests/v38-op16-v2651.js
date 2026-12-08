#!/usr/bin/env node
// WorldAxis tests/v38-op16-v2651.js (v2.651.0) — OPV38-16 纪元与换档（时间轴页）专锁
//   咬四件事：① 时间轴页上真挂着这一节（挂载是字面读点，不是动态取值）；
//   ② 缺席被渲染成「未能读取的项目」而不是空白；③ 缺口逐条渲染（只核了 N 条 ≠ 全都通）；
//   ④ 负控制：引擎缺席 / 读拒时不许打成功样式。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'ui/pages/era-block.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const PANEL = fs.readFileSync(path.join(BASE, 'ui/panel.js'), 'utf8');
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
console.log('=== v38-op16-v2651: OPV38-16 纪元与换档（时间轴页） ===');

// ── A 源码与挂载面 ──
a(SRC.indexOf('WA.eraRead.read(') >= 0, 'A1: 块里有字面读点 WA.eraRead.read(');
a(SRC.indexOf('WA.panelEraBlock = {') >= 0, 'A2: 导出面 WA.panelEraBlock');
a(PANEL.indexOf('WA.panelEraBlock') >= 0, 'A3: panel.js 里是**字面读点**（WA.panelEraBlock）');
a(PANEL.indexOf('+ __v38ER();') >= 0, 'A4: 时间轴页挂载点存在（字符串拼接尾巴 + __v38ER()；本页不是模板串）');
a((PANEL.split('+ __v38ER()').length - 1) === 1, 'A5: 调用点只有 1 处（一项一落点；定义那处是 function）');
a(PANEL.indexOf('return WA.panelTimelinePage.render() + __v38ER();') >= 0, 'A6: 挂在时间轴页尾部（不是另起一页）');
a(CODE.indexOf('store.transact') < 0 && CODE.indexOf('localStorage') < 0, 'A7: 这一块零世界写、零落盘');
a(SRC.indexOf('wa-era-absent') >= 0, 'A8: 降级行有固定 id（wa-era-absent，锁与诊断按它认缺席）');

// ── 夹具 ──
function load(o) {
  o = o || {};
  const WA = { registerModule: function () {} };
  if (!o.noEngine) {
    WA.eraRead = {
      read: function (spec) {
        if (o.readFail) return { ok: false, reason: 'disabled' };
        return { ok: true, era: { key: 'bronze', label: '青铜', shifts: 3 }, stage: { name: 'flood', label: '爆发', nextIn: 7 },
          changed: [{ what: '地方阶段', region: 'north', from: 'peace', to: 'famine', at: 200, source: 'phase-transition' },
            { what: '通路', id: 'p1', from: '通', to: '断', at: 150, source: 'geophysical-reshaping' }],
          nextIn: 7, nextAt: null, sources: ['eraShift.read', 'eraCycle.read'],
          absent: ['geophysical-reshaping：只核了你点名的 1 条通路（本台不冒充「其余都通」）'],
          text: '第「青铜」纪元 · 爆发（还有 7 天） · 变了 2 处' };
      },
      stat: function () { return { reads: 2, refusals: 1, lastReason: 'ok', faults: { 'era-cycle-read': 1 } }; },
      reset: function () { return { ok: true }; }
    };
    // v2.652.0：本台设置读写口的默认桩（与引擎真实导出同名同形）。
    //   `noSet` 用来造「读写口缺席」的现场 —— 那时本块必须写明入口缺口而不是给假控件。
    if (!o.noSet) {
      WA.eraRead.getSettings = function () { return { enabled: true, maxChanged: 12, maxPaths: 8 }; };
      WA.eraRead.setSettings = function () { return { ok: true }; };
    }
  }
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, document: { getElementById: function (id) {
      return { value: (o.vals && o.vals[id]) || '' };
    } }, Object: Object, Array: Array, Math: Math, String: String, Number: Number, JSON: JSON, Date: Date, Error: Error };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: REL });
  return { WA: WA, B: WA.panelEraBlock };
}
function bindFake(B) {
  const handlers = {}, outs = {};
  const r = B.bind({ on: function (sel, fn) { handlers[sel] = fn; }, set: function (id, html) { outs[id] = html; } });
  return { r: r, handlers: handlers, outs: outs };
}

// ── D 功能面 ──
{
  const h = load({});
  a(typeof h.WA.panelEraBlock.snapshot === 'function', 'D0: 快照口在位（锁与诊断按它取只读快照）');
  const html = h.B.render();
  a(html.indexOf('纪元与换档') >= 0, 'D1: 渲染出这一节标题');
  a(html.indexOf('id="wa-era-read"') >= 0 && html.indexOf('id="wa-era-stat"') >= 0, 'D2: 两个按钮真的在页面上');
  a(html.indexOf('id="wa-era-cycle"') >= 0 && html.indexOf('id="wa-era-region"') >= 0 && html.indexOf('id="wa-era-paths"') >= 0, 'D3: 三个输入（周期名 / 地区 / 通路）都在');
  a(html.indexOf('id="wa-era-out"') >= 0, 'D4: 有 out 容器');
  a(html.indexOf('还没读过') >= 0, 'D5: 未读时明说「还没读过」（不假装读过了没变化）');
}
{
  const h = load({ vals: { 'wa-era-cycle': 'flood', 'wa-era-region': 'north', 'wa-era-paths': 'p1, p2' } });
  const f = bindFake(h.B);
  a(f.r.ok === true && !!f.handlers['#wa-era-read'], 'D6: bind 装出「读一次」handler');
  f.handlers['#wa-era-read']();
  const out = f.outs['wa-era-out'] || '';
  a(out.indexOf('青铜') >= 0, 'D7: 点「读一次」把纪元写进 out');
  a(out.indexOf('eraShift.read') >= 0, 'D8: 来源逐条列出（读数可追）');
  a(out.indexOf('<b>null</b>') >= 0 && out.indexOf('不给它编一个时间戳') >= 0, 'D9: nextAt 为 null 时页面上明写不编时间戳');
  const snap = h.B.snapshot();
  a(snap.has === true && snap.readYet === true && snap.changed === 2, 'D10: snapshot 记下这次读数（变更 2 处）');
  a(snap.nextAt === null && snap.nextIn === 7, 'D11: snapshot 里 nextIn/nextAt 分开记');
  const html = h.B.render();
  a(html.indexOf('变了什么（2）') >= 0, 'D12: 重渲染后「变了什么」带条数');
  a(html.indexOf('未能读取的项目（1）') >= 0, 'D13: 缺口段单独成节并带条数');
  a(html.indexOf('只核了你点名的 1 条通路') >= 0, 'D14: 缺口原文上屏（不吞掉「只核了 N 条」）');
  a(html.indexOf('通路 p1：通 → 断') >= 0, 'D15: 断路按通路形态念出来');
}
{
  const h = load({});
  const f = bindFake(h.B);
  f.handlers['#wa-era-stat']();
  a((f.outs['wa-era-out'] || '').indexOf('读取 2 次') >= 0, 'D16: 台账按钮念出读取次数');
  a((f.outs['wa-era-out'] || '').indexOf('era-cycle-read×1') >= 0, 'D17: 台账逐口列故障计数');
  f.handlers['#wa-era-reset']();
  a((f.outs['wa-era-out'] || '').indexOf('一条没动') >= 0, 'D18: 清台账明说世界数据没动');
  a(h.B.snapshot().readYet === false, 'D19: 清台账同时清掉上一次读数（不拿旧读数冒充现场）');
}
// ── S 本台设置（v2.652.0）──────────────────────────────────────────────
//   为什么单列一段：设置区是「引擎设置键 → 玩家手」的唯一通路。它红的方式很安静 ——
//   控件渲染不出来、绑错了 id、写口没被调到、失败却打成功样式，其中任何一种都会让
//   「设置存在但改不到」原样保留，而上方所有读数断言照旧全绿（读数不经过设置区）。
{
  const h = load({});
  const html = h.B.render();
  a(html.indexOf('id="wa-era-set-save"') >= 0, 'S1: 本台设置区渲染出保存按钮（入口在页上）');
  a(html.indexOf('id="wa-era-set-maxchanged"') >= 0 && html.indexOf('id="wa-era-set-maxpaths"') >= 0,
    'S2: 两条内容取舍各有一个控件（变更上限 / 通路上限）');
  a(html.indexOf('id="wa-era-set-enabled"') >= 0, 'S3: 读数开关也在（关掉要能关掉）');
  a(html.indexOf('min="2"') >= 0 && html.indexOf('max="40"') >= 0,
    'S4: 滑块区间取自登记表声明（界面能拖到的范围 == 引擎接受的契约）');
}
{
  // 正路：点保存 ⇒ 真的走到 setSettings，且回显按**回读**结果而不是提交值。
  const h = load({});
  let saved = null, reads = 0;
  h.WA.eraRead.getSettings = function () {
    reads += 1;
    return reads > 1 ? { enabled: true, maxChanged: 7, maxPaths: 3 } : { enabled: true, maxChanged: 12, maxPaths: 8 };
  };
  h.WA.eraRead.setSettings = function (next) { saved = Object.assign({}, next); return { ok: true }; };
  h.WA.settingsBus = { boundsOf: function () { return { maxChanged: [2, 40], maxPaths: [1, 24] }; } };
  // 先渲染一次（页面在屏上时 settingsHtml 会读一次现值），再点保存 ⇒ 回读是第 2 次。
  //   这样「提交值 vs 回读值」才分得开：提交 12，回读 7 —— 报 7 才算按真实结果回显。
  h.B.render();
  const f = bindFake(h.B);
  a(!!f.handlers['#wa-era-set-save'], 'S5: bind 装出「保存本台设置」handler（不是只有按钮没接线）');
  f.handlers['#wa-era-set-save']();
  a(saved && saved.maxChanged === 12 && saved.maxPaths === 8, 'S6: 保存真的调到 setSettings（写口只此一条）');
  a(reads >= 2, 'S7: 回显走的是**回读** getSettings（不是把提交值当已生效）');
  a((f.outs['wa-era-set-out'] || '').indexOf('已保存') >= 0
    && (f.outs['wa-era-set-out'] || '').indexOf('变更最多 7 处') >= 0,
    'S8: 回显按真实结果（回读 7 就报 7，不是提交的 12）');
  a((f.outs['wa-era-set-out'] || '').indexOf('世界数据一条没动') >= 0,
    'S9: 保存回执明说世界数据没动（改设置 ≠ 改世界）');
}
{
  // 负控制：写口拒收 ⇒ 必须报失败，不许打成功样式（「恒报已保存」是本仓踩过的坑）。
  const h = load({});
  h.WA.eraRead.getSettings = function () { return { enabled: true, maxChanged: 12, maxPaths: 8 }; };
  h.WA.eraRead.setSettings = function () { return { ok: false, reason: 'bounds-rejected' }; };
  const f = bindFake(h.B);
  f.handlers['#wa-era-set-save']();
  const out = f.outs['wa-era-set-out'] || '';
  a(out.indexOf('保存失败') >= 0 && out.indexOf('bounds-rejected') >= 0,
    'S10: 负控制 —— 写口拒收 ⇒ 如实报失败并带上拒收理由');
  a(out.indexOf('wa-log-ok') < 0, 'S11: 负控制 —— 失败时不打成功样式');
}
{
  // 负控制：读写口缺席 ⇒ 写明是入口缺口，且**不给假控件**（给了就是让人拖一个不改事的滑块）。
  const h = load({ noSet: true });
  const html = h.B.render();
  a(html.indexOf('wa-era-set-absent') >= 0, 'S12: 负控制 —— 读写口缺席 ⇒ 写明入口缺口');
  a(html.indexOf('id="wa-era-set-save"') < 0, 'S13: 负控制 —— 读写口缺席时不渲染假控件');
}
// ── N 负控制 ──
{
  const h = load({ noEngine: true });
  const html = h.B.render();
  a(html.indexOf('wa-era-absent') >= 0, 'N1: 负控制 —— 引擎缺席 ⇒ 降级行带 id');
  a(html.indexOf('未能读取的项目') >= 0, 'N2: 负控制 —— 文案明写「未能读取的项目」而不是空白');
  a(html.indexOf('wa-era-read') < 0, 'N3: 负控制 —— 缺席时不出现可点按钮（不装作能读）');
  const snap = h.B.snapshot();
  a(snap.has === false && snap.readYet === false, 'N4: 负控制 —— snapshot 如实说没有引擎');
}
{
  const h = load({ readFail: true });
  const f = bindFake(h.B);
  f.handlers['#wa-era-read']();
  a((f.outs['wa-era-out'] || '').indexOf('读不到') >= 0, 'N5: 负控制 —— 引擎拒收 ⇒ 页面说「读不到」');
  a((f.outs['wa-era-out'] || '').indexOf('wa-log-ok') < 0, 'N6: 负控制 —— 拒收时不打成功样式');
  a((f.outs['wa-era-out'] || '').indexOf('不是「没有变化」') >= 0, 'N7: 负控制 —— 明写「没读」与「没变化」是两件事');
}
{
  const h = load({ noEngine: true });
  const f = bindFake(h.B);
  f.handlers['#wa-era-read']();
  a((f.outs['wa-era-out'] || '').indexOf('未装载') >= 0, 'N8: 负控制 —— 引擎缺席时点按钮报未装载（不静默）');
}

console.log('V38-OP16: ' + (fail === 0 ? 'pass' : 'FAIL') + ' ' + pass + ' / ' + (pass + fail));
process.exit(fail === 0 ? 0 : 1);