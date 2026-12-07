#!/usr/bin/env node
// WorldAxis tests/v38-ex17-v2651.js (v2.651.0) — EXV38-17 平行对照专锁
//   咬四件事：① 两侧都按名字取（不拿第一张卡凑数）；② 只比两侧都有值的面
//   （缺值不算差异）；③ 只有写口的那台如实点名（不造全表）；
//   ④ 负控制：一侧缺席 / 关着时必须拒，且不把缺值渲染成「变了」。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'engines/parallel-diff.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const CODE = SRC.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
console.log('=== v38-ex17-v2651: EXV38-17 平行对照 ===');

// ── A 源码面 ──
a(SRC.indexOf('WA.parallelDiff = {') >= 0, 'A1: 导出面 WA.parallelDiff');
a(SRC.indexOf('WA.elsewhere') >= 0 && SRC.indexOf('EL.card(side.name)') >= 0, 'A2: 单卡读口 elsewhere.card(name)（按名字取，不按位置）');
a(SRC.indexOf('WA.pathEcho') >= 0 && SRC.indexOf('PE.bystanders(decisionId)') >= 0, 'A3: 未走之路取 pathEcho.bystanders(decisionId)');
a(SRC.indexOf("key: 'place'") >= 0 && SRC.indexOf("key: 'doing'") >= 0
  && SRC.indexOf("key: 'status'") >= 0 && SRC.indexOf("key: 'wants'") >= 0, 'A4: 四个面 place/doing/status/wants 各有一个 key');
a(SRC.indexOf('store.actors') >= 0 && SRC.indexOf('implantedMemories') >= 0, 'A5: 移植记忆读 owner 写的容器 store.actors[].implantedMemories');
a(SRC.indexOf("out.sources.push('store.actors.implantedMemories')") >= 0, 'A6: 容器读数进 sources（来源可追，不冒充成「本台记的」）');
a(CODE.indexOf('store.transact') < 0 && CODE.indexOf('draft.') < 0, 'A7: 零世界写（剥注释后无 store.transact、无 draft.）');
a(CODE.indexOf('localStorage') < 0, 'A8: 零落盘（剥注释后无 localStorage）');
a(SRC.indexOf('counterfactual-echo：只有 evokeEcho 写口') >= 0, 'A9: 源码里就写明 counterfactual-echo 零读口（不靠文档补）');

// ── 夹具 ──
function mkWA(o) {
  o = o || {};
  const WA = { registerModule: function () {}, __settingsRegs: [],
    store: { get: function () { return (o.noStore ? {} : { actors: {
      '甲': { implantedMemories: [{}, {}] }, '乙': { implantedMemories: [{}, {}] } } }); } } };
  if (!o.noElsewhere) {
    WA.elsewhere = { card: function (name) {
      if (o.cardThrows) throw new Error('boom');
      if (o.missing && name === o.missing) return { ok: false, reason: 'not-found' };
      const base = { place: '北屋', doing: '劈柴', status: '伤', wants: '报仇' };
      const c = Object.assign({ name: name }, base, (o.patch && o.patch[name]) || {});
      return { ok: true, card: c };
    } };
  }
  if (!o.noEcho) {
    WA.pathEcho = { bystanders: function (id) {
      if (!id) return { ok: false, reason: 'missing-decision' };
      return { ok: true, scanned: 2, blind: (o.blind === false ? [] : ['丙']), rows: [
        { who: '甲', reading: '他以为会活着回来', expected: ['他回来'], actualCost: ['他死了'] }] };
    } };
  }
  return WA;
}
function load(o) {
  const WA = mkWA(o);
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Object: Object, Array: Array,
    Math: Math, String: String, Number: Number, JSON: JSON, isFinite: isFinite, Date: Date, Error: Error };
  vm.createContext(ctx);
  vm.runInContext(SRC, ctx, { filename: REL });
  return { WA: WA, T: WA.parallelDiff };
}

// ── D 功能面 ──
{
  const h = load({});
  const r = h.T.read({ here: '甲', there: '乙', decisionId: 'd1' });
  a(r.ok === true, 'D1: 两侧档案都在时读得成');
  a(r.facets.length === 5, 'D2: 四个字段面 + 一个移植记忆面 = 5 面');
  a(r.delta.length === 0, 'D3: 两侧全同 ⇒ delta 为空（零差异也得读得出来）');
  a(r.facets.filter(function (f) { return f.comparable === true; }).length === 5, 'D4: 五面全部可比');
  a(r.here.name === '甲' && r.there.name === '乙', 'D5: 两侧各自带名字（不混成一边）');
  a(r.echoes.length === 1 && r.echoes[0].who === '甲', 'D6: 未走之路按人摊开');
  a(r.absent.join('|').indexOf('1 人没收到这条消息') >= 0, 'D7: 盲区人数进缺口（不替他编遗憾）');
  a(r.absent.join('|').indexOf('counterfactual-echo：只有 evokeEcho 写口') >= 0, 'D8: 零读口的那台被点名');
}
{
  const h = load({ patch: { '乙': { place: '南巷' } } });
  const r = h.T.read({ here: '甲', there: '乙' });
  a(r.delta.length === 1 && r.delta[0].facet === 'place', 'D9: 只有一处不同 ⇒ delta 只有一条（不把同值也列）');
  a(r.delta[0].here === '北屋' && r.delta[0].there === '南巷', 'D10: delta 带两侧真值');
  a(r.facets.filter(function (f) { return f.key === 'place'; })[0].same === false, 'D11: 面上标 same=false');
}
{
  const h = load({ missing: '乙' });
  const r = h.T.read({ here: '甲', there: '乙' });
  a(r.delta.length === 0, 'D12: 一侧无档案 ⇒ delta 为空（缺值不算差异）');
  a(r.facets.every(function (f) { return f.comparable === false; }), 'D13: 五面全部标不可比');
  a(r.absent.join('|').indexOf('那边「乙」') >= 0, 'D14: 缺口点名是哪一边缺（不拿第一张卡凑数）');
  a(r.here.card !== null && r.there.card === null, 'D15: 读得到的一侧照常给读数');
}
{
  const h = load({ noStore: true });
  const r = h.T.read({ here: '甲', there: '乙' });
  a(r.facets.length === 4, 'D16: 无 implantedMemories 容器 ⇒ 移植记忆面不加（不按 0 条算）');
  a(r.absent.join('|').indexOf('一侧没有 implantedMemories 容器') >= 0, 'D17: 缺口里说明「不按 0 条算」');
}
{
  const h = load({});
  const r = h.T.read({ here: '甲', there: '乙' });
  a(r.absent.join('|').indexOf('没给决定 id') >= 0, 'D18: 不给决定 id ⇒ 回声段点名缺席');
  a(r.echoes.length === 0, 'D19: 没有决定就没有回声（不造空表冒充「无人遗憾」）');
}

// ── N 负控制 ──
{
  const h = load({ noElsewhere: true });
  const r = h.T.read({ here: '甲', there: '乙' });
  a(r.ok === true && r.facets.filter(function (f) { return f.comparable === true; }).length === 0, 'N1: 负控制 —— elsewhere 缺席 ⇒ 一面都比不了（面还在，但没有一面可比）');
  a(r.absent.join('|').indexOf('elsewhere：未装载') >= 0, 'N2: 负控制 —— 缺席被点名为缺口');
  a(r.here && r.here.name === '甲' && r.here.card === null, 'N3: 负控制 —— 侧仍然记着名字，但读数如实为空');
}
{
  const h = load({});
  const r = h.T.read({});
  a(r.absent.join('|').indexOf('这边：没给名字') >= 0 && r.absent.join('|').indexOf('那边：没给名字') >= 0, 'N4: 负控制 —— 两边都不给名字时两边都点名');
}
{
  const h = load({ cardThrows: true });
  const r = h.T.read({ here: '甲', there: '乙' });
  a(r.ok === true && h.T.stat().faults['elsewhere-card'] === 2, 'N5: 负控制 —— 单卡抛错两侧各记一次 faults（不静默）');
}
{
  const h = load({ noEcho: true });
  const r = h.T.read({ here: '甲', there: '乙', decisionId: 'd1' });
  a(r.absent.join('|').indexOf('path-echo：未装载') >= 0, 'N6: 负控制 —— path-echo 缺席 ⇒ 回声段点名缺席');
}
{
  const h = load({});
  h.T.setSettings({ enabled: false });
  const r = h.T.read({ here: '甲', there: '乙' });
  a(r.ok === false && r.reason === 'disabled', 'N7: 负控制 —— 关着时 read 拒收（reason=disabled）');
  a(h.T.stat().refusals === 1, 'N8: 负控制 —— 拒收进 refusals');
}

console.log('V38-EX17: ' + (fail === 0 ? 'pass' : 'FAIL') + ' ' + pass + ' / ' + (pass + fail));
process.exit(fail === 0 ? 0 : 1);