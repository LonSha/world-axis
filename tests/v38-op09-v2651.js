#!/usr/bin/env node
// WorldAxis tests/v38-op09-v2651.js (v2.651.0) — OPV38-09 查场所承载力（找得到）专锁
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'ui/pages/map-page.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
console.log('=== v38-op09-v2651: OPV38-09 查场所承载力（找得到） ===');

a(SRC.indexOf('WA.capacityRead.view(') >= 0, 'A1: 地图页里有字面读点 WA.capacityRead.view(');
a(SRC.indexOf('function capacityBoard(') >= 0 && SRC.indexOf("+ capacityBoard() +") >= 0, 'A2: 块定义 + 被 render 挂上');
a(SRC.indexOf('这地方装得下什么') >= 0, 'A3: 界面上读得出这一节在干什么');
a(SRC.indexOf('WA.store.transact') < 0, 'A4: 这一页零世界写');

function mkWA(o) {
  o = o || {};
  const WA = { registerModule: function () {}, clock: { wallNow: function () { return 1; } }, ui: {} };
  WA.mapEditor = { doc: function () { return o.doc === undefined
    ? { width: 100, height: 100, regions: [{ name: '广场' }], subs: [], pois: [{ name: '药铺' }] }
    : o.doc; },
    counts: function () { return { terrains: 0, regions: 1, subs: 0, roads: 0, pois: 1 }; } };
  if (!o.noEngine) WA.capacityRead = o.engine || { view: function (pid) {
    if (pid === '药铺') return { ok: true, placeId: pid, cap: 2, used: 1, shortOf: ['米行（degraded）'], tight: ['粮（余 0.10）'], levels: ['high'], text: 'x' };
    return { ok: true, placeId: pid, cap: 0, used: 0, shortOf: [], tight: [], levels: [], text: '什么都没有' };
  } };
  return WA;
}
function render(o) {
  const WA = mkWA(o);
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Object: Object, Array: Array, Math: Math, String: String, Number: Number, isFinite: isFinite, Date: Date };
  vm.createContext(ctx);
  vm.runInContext(o && o.src ? o.src : SRC, ctx, { filename: REL });
  try { return { html: String(WA.panelMapPage.render() || '') }; } catch (e) { return { html: '', threw: String(e && e.message) }; }
}
{
  const r = render({});
  a(!r.threw && r.html.length > 0, 'D1: 地图页真渲染出来');
  a(r.html.indexOf('这地方装得下什么') >= 0, 'D2: 页面上真有这一节');
  a(r.html.indexOf('广场') >= 0 && r.html.indexOf('药铺') >= 0, 'D3: 地名取自文档（逐处一行）');
  a(r.html.indexOf('服务位 2 / 在运转 1') >= 0, 'D4: cap / used 念出来');
  a(r.html.indexOf('缺：米行（degraded）') >= 0, 'D5: 缺什么连原因一起念');
  a(r.html.indexOf('余量见底：粮') >= 0, 'D6: 余量见底的资源点名');
  a(r.html.indexOf('不是人数上限') >= 0, 'D7: 明写 cap 是服务位、不是人数上限');
}
{
  const r = render({ noEngine: true });
  a(r.html.indexOf('engines/capacity-read.js') >= 0 && r.html.indexOf('未能读取的项目') >= 0 && r.html.indexOf('不是「这里不缺东西」') >= 0, 'D8: 读口缺席 ⇒ 点名 + 说读数缺口');
}
{
  const r = render({ doc: { width: 1, height: 1, regions: [], subs: [], pois: [] } });
  a(r.html.indexOf('先有地方') >= 0, 'D9: 文档里没有带名字的地方 ⇒ 「先有地方」（不是「装不下」）');
}
{
  const r = render({ engine: { view: function (place) {
    if (place === '广场') throw new Error('boom');
    return { ok: true, cap: 2, used: 1, shortOf: ['米行（degraded）'], tight: [] };
  } } });
  const badRow = r.html.split('<li>').filter(function (s) { return s.indexOf('<b>广场</b>') >= 0; })[0] || '';
  a(!r.threw && badRow.indexOf('读取失败（不是空的）') >= 0
    && r.html.indexOf('服务位 2 / 在运转 1') >= 0 && r.html.indexOf('缺：米行（degraded）') >= 0,
    'D10: 某一处读崩 ⇒ 只坏那一行，另一处保留真实读数');
}
function cut(src, from, to, tag) { const n = src.split(from).length - 1; a(n === 1, 'N0-' + tag + ': 锚点恰中 1 次'); return src.split(from).join(to); }
function showsSimple(src) { const r = render({ src: src }); return r.html.indexOf('缺：米行') >= 0; }
{
  const s = cut(SRC, "if (Array.isArray(r.shortOf) && r.shortOf.length) bits.push('缺：' + r.shortOf.join('、'));",
    '/* 不念缺口 */', 'short');
  a(showsSimple(s) === false, 'N1: 不念缺口 ⇒「这地方缺什么」整句消失 → 判据变红');
  a(showsSimple(SRC) === true, 'N1b: 原版上同款判据为真');
}
console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);