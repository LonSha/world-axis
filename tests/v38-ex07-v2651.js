#!/usr/bin/env node
// WorldAxis tests/v38-ex07-v2651.js (v2.651.0) — EXV38-07 人群态势专锁
//   咬三件事：① 自己判一次 riot（两处判会打架）；② 没有人群记录与「街上没人」混成一句；
//   ③ 阈值读不到时编一个数。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'engines/crowd-flow.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const RUN = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const DIAG = fs.readFileSync(path.join(BASE, 'engines/tool-diag-tables.js'), 'utf8');
console.log('=== v38-ex07-v2651: EXV38-07 人群态势 ===');

a(SRC.indexOf('WA.crowdFlow') >= 0, 'A1: 自述命名空间 WA.crowdFlow');
a(SRC.indexOf("registerModule('engines/crowd-flow.js'") >= 0, 'A2: 尾部 registerModule');
a(SRC.indexOf('transact(') < 0 && SRC.indexOf('draft.') < 0, 'A3: 零 transact / 零 draft（只读派生口）');
a(IDX.indexOf("'engines/crowd-flow.js'") >= 0 && RUN.indexOf("'engines/crowd-flow.js'") >= 0
  && DIAG.indexOf("'engines/crowd-flow.js': 'crowdFlow'") >= 0, 'A4: 三处装载登记齐（index / run.js LOAD / 诊断表）');

function mk(src, opt) {
  const o = opt || {};
  const WA = {
    registerModule: function () {},
    settingsBus: { read: function () { return o.settings || {}; },
      normalize: function (r, v) { return Object.assign({}, v); }, saveOrThrow: function () {} },
    store: { get: function () { return o.data === undefined ? { mobStampede: { places: { 广场: { crowdCount: 40, panicLevel: 70, rumorTension: 30, isRioting: false, barricaded: false } } } } : o.data; } },
    __settingsRegs: []
  };
  if (o.owner !== null) WA.mobStampede = o.owner || { getSettings: function () { return { riotPanicThreshold: 80 }; } };
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Object: Object, Array: Array, Math: Math, String: String, Number: Number, isFinite: isFinite };
  vm.createContext(ctx); vm.runInContext(src, ctx, { filename: REL });
  return WA;
}
const safe = function (f) { try { return f(); } catch (e) { return { threw: String(e && e.message) }; } };

{
  const WA = mk(SRC);
  const r = WA.crowdFlow.view('广场');
  a(r.ok === true && r.rows.length === 1, 'D1: 按地名读出一处');
  a(r.rows[0].toRiot === 10 && r.rows[0].risk === 'high', 'D2: 「还差 10 点溃决」按 owner 阈值 80 算出来，档 high');
  a(r.rows[0].note.indexOf('还差 10 点') >= 0, 'D3: 一句话说清还差多少（不只是数字）');
}
{
  const WA = mk(SRC, { owner: null });
  const r = WA.crowdFlow.view();
  a(r.oabsent === undefined && r.rows[0].threshold === null && r.rows[0].risk === 'unknown',
    'D4: 阈值读不到 ⇒ 留空 + unknown（不编一个 80）');
}
{
  const WA = mk(SRC, { data: { mobStampede: { places: { 广场: { crowdCount: 0, panicLevel: 0, rumorTension: 0, isRioting: false } } } } });
  const r = WA.crowdFlow.view('广场');
  a(r.rows[0].known === true && r.rows[0].crowd === 0, 'D5: 记过但人数为 0 ⇒ known:true / crowd:0（与「没记过」分开）');
}
{
  const WA = mk(SRC, { data: {} });
  const r = WA.crowdFlow.view();
  a(r.total === 0 && String(r.text).indexOf('接线缺口') >= 0, 'D6: 从没记过 ⇒ 说接线缺口，不说「街上没人」');
  a(r.absentOwner === null, 'D7: owner 在场时 absentOwner 为 null（不误报缺席）');
}
{
  const WA = mk(SRC, { owner: null });
  WA.store.get = function () { return {}; };
  const r = WA.crowdFlow.view();
  a(r.absentOwner === 'engines/mob-stampede.js', 'D8: owner 真缺席 ⇒ 点名文件');
}
{
  const WA = mk(SRC, { data: { mobStampede: { places: { 广场: { crowdCount: 10, panicLevel: 90, isRioting: true, barricaded: true } } } } });
  const r = WA.crowdFlow.view();
  a(r.rows[0].riot === true && r.rows[0].note.indexOf('已经溃决') >= 0, 'D9: 已溃决时说「这是结果不是预言」');
}
{
  const WA = mk(SRC, { data: { mobStampede: { places: {} } } });
  const r = WA.crowdFlow.view();
  a(r.total === 0 && WA.crowdFlow.view('广场').text.indexOf('还没有人群记录') >= 0, 'D10: 按地名查不到 ⇒ 「没记过」而不是「没人」');
}
function cut(src, from, to, tag) { const n = src.split(from).length - 1; a(n === 1, 'N0-' + tag + ': 锚点恰中 1 次'); return src.split(from).join(to); }
function thrOf(src) { const WA = mk(src, { owner: null }); const r = safe(function () { return WA.crowdFlow.view('广场'); }); return r.threw ? 'threw' : r.rows[0].threshold; }
{
  const s = cut(SRC, "if (!WA.mobStampede || typeof WA.mobStampede.getSettings !== 'function') return null;",
    'if (!WA.mobStampede) return 80;', 'thr');
  a(thrOf(s) !== null, 'N1: 阈值补一个默认 80 ⇒「读不到就留空」变红');
  a(thrOf(SRC) === null, 'N1b: 原版上同款判据为真');
}
console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);