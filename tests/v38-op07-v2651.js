#!/usr/bin/env node
// WorldAxis tests/v38-op07-v2651.js (v2.651.0) — OPV38-07 人群态势（看得见）专锁
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'ui/pages/player-world-page.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
console.log('=== v38-op07-v2651: OPV38-07 人群态势（看得见） ===');
a(SRC.indexOf('WA.crowdFlow.view(') >= 0, 'A1: 页面里有字面读点 WA.crowdFlow.view(');
a(SRC.indexOf('blockV38Crowd(ctx)') >= 0 && (SRC.split('blockV38Crowd(ctx)').length - 1) === 2, 'A2: 块定义 + 被 page() 挂上（各 1 次）');
a(SRC.indexOf("'crowd38'") >= 0, 'A3: 块 id 进了 IDS（判据面点名的锚点）');
a(SRC.indexOf('WA.store.transact') < 0, 'A4: 这一页零世界写');

function mkWA(o) {
  o = o || {};
  const WA = { registerModule: function () {}, actionDesk: {}, world: {} };
  ['appearance', 'attireState', 'masks', 'personaAnchor', 'standing', 'powerAnchor', 'institutionRepair',
    'interactionLog', 'beastWill', 'watchLog'].forEach(function (k) { WA[k] = null; });
  if (!o.noEngine) WA.crowdFlow = o.engine || { view: function () { return { ok: true, enabled: true, total: 2, rows: [
    { placeId: '广场', crowd: 40, panic: 70, tension: 30, riot: false, barricaded: false, toRiot: 10, risk: 'high' },
    { placeId: '码头', crowd: 0, panic: 0, tension: 0, riot: false, barricaded: false, toRiot: 80, risk: 'calm' }
  ], text: '记着人群的地方 2 处' }; } };
  return WA;
}
function render(o) {
  const WA = mkWA(o);
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Object: Object, Array: Array, Math: Math, String: String, Number: Number, isFinite: isFinite, Date: Date };
  vm.createContext(ctx);
  vm.runInContext(o && o.src ? o.src : SRC, ctx, { filename: REL });
  const esc = function (s) { return String(s == null ? '' : s); };
  const sec = function (t, b) { return '<div class="wj-sec">' + t + '</div>' + (b || ''); };
  const empty = function (t) { return '<div class="wj-empty">' + t + '</div>'; };
  try { return { html: String(WA.playerWorldPage.page({}, { esc: esc, sec: sec, empty: empty }) || '') }; }
  catch (e) { return { html: '', threw: String(e && e.message) }; }
}
function block(src) {
  const r = render({ src: src });
  if (r.threw) return '';
  const i = r.html.indexOf('此刻的人群');
  return i < 0 ? '' : r.html.slice(i);
}
{
  const r = render({});
  a(!r.threw && r.html.length > 0, 'D1: 世界页真渲染出来（不是抛错、不是空串）');
  const b = block();
  a(b.indexOf('此刻的人群（2 处）') >= 0, 'D2: 标题带处数，不是一句「有人」');
  a(b.indexOf('广场') >= 0 && b.indexOf('码头') >= 0, 'D3: 逐处一行（不是只有第一处）');
  a(b.indexOf('40 人') >= 0 && b.indexOf('恐慌 70') >= 0, 'D4: 每行带人数与恐慌');
  a(b.indexOf('还差 10 点溃决') >= 0, 'D5: 还差多少写得出来（不是只给档位名）');
}
{
  const r = render({ noEngine: true });
  a(r.html.indexOf('engines/crowd-flow.js') >= 0 && r.html.indexOf('这项功能暂不可用') >= 0, 'D6: 读口缺席 ⇒ 点名文件 + 说接线缺口');
}
{
  const r = render({ engine: { view: function () { return { ok: true, enabled: false, reason: 'disabled', rows: [] }; } } });
  a(r.html.indexOf('在设置里被关掉了') >= 0 && r.html.indexOf('关掉不等于') >= 0, 'D7: 关掉 ⇒ 如实说（关掉不等于没人）');
}
{
  const r = render({ engine: { view: function () { return { ok: true, enabled: true, total: 0, rows: [], text: '还没有任何一处留下人群记录' }; } } });
  a(r.html.indexOf('人聚起来，才有得看') >= 0, 'D8: 空表 ⇒ 「人聚起来才有得看」（不写「街上没人」）');
}
{
  const r = render({ engine: { view: function () { throw new Error('boom'); } } });
  a(!r.threw && r.html.indexOf('没有返回内容') >= 0 && r.html.indexOf('不是没有人') >= 0, 'D9: 读口抛错 ⇒ 只坏这一块');
}
function cut(src, from, to, tag) { const n = src.split(from).length - 1; a(n === 1, 'N0-' + tag + ': 锚点恰中 1 次'); return src.split(from).join(to); }
function perPlace(src) { const b = block(src); return b.indexOf('广场') >= 0 && b.indexOf('码头') >= 0; }
{
  // 锚点必须唯一：同一文件里另有两处 `const items = rows.slice(0, 5)`（别的块），
  //   只按这一行拆会「恰中 3 次」，那样负控制是假红。
  const FROM = '    const items = rows.slice(0, 5).map(function (r) {' + String.fromCharCode(10) + '      const bits = [];';
  const TO = '    const items = rows.slice(0, 1).map(function (r) {' + String.fromCharCode(10) + '      const bits = [];';
  const s = cut(SRC, FROM, TO, 'first-only');
  a(perPlace(s) === false, 'N1: 只列第一处 ⇒「逐处一行」变红');
  a(perPlace(SRC) === true, 'N1b: 原版上同款判据为真');
}
console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);