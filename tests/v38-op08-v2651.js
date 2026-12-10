#!/usr/bin/env node
// WorldAxis tests/v38-op08-v2651.js (v2.651.0) — OPV38-08 聚散 / 征用（做得到）专锁
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const PAGE_P = 'ui/pages/player-action-page.js';
const JRN_P = 'ui/journal.js';
const PAGE = fs.readFileSync(path.join(BASE, PAGE_P), 'utf8');
const JRN = fs.readFileSync(path.join(BASE, JRN_P), 'utf8');
console.log('=== v38-op08-v2651: OPV38-08 聚散 / 征用（做得到） ===');

a(PAGE.indexOf('function assembleBlock(') >= 0 && (PAGE.split('assembleBlock(s, esc, sec, who)').length - 1) === 4,
  'A1: 页面有 assembleBlock（1 定义 + 3 处挂载）');
a(['do-assemble', 'do-disperse', 'do-requisition'].every(function (k) { return PAGE.split('data-wj="' + k + '"').length - 1 === 1; }),
  'A2: 三个按钮各一个（叫人来 / 把人散了 / 征用）');
a(PAGE.indexOf('WA.assembleWrite.view(') >= 0 && PAGE.indexOf('WA.assembleWrite.assemble(') < 0
  && PAGE.indexOf('WA.assembleWrite.disperse(') < 0 && PAGE.indexOf('WA.assembleWrite.requisition(') < 0,
  'A3: 页面零写（只 view）');
a(JRN.indexOf("a === 'do-assemble' || a === 'do-disperse' || a === 'do-requisition'") >= 0, 'A4: 三个按钮都接了分派');
a(JRN.indexOf('WA.assembleWrite.assemble({ placeId: placeId, add: add })') >= 0
  && JRN.indexOf('WA.assembleWrite.disperse({ placeId: placeId') >= 0
  && JRN.indexOf('WA.assembleWrite.requisition({ resourceId: resourceId, amount: amount })') >= 0,
  'A5: 分派真调了三个写口');

function mkWA(o) {
  o = o || {};
  const WA = { registerModule: function () {}, actionDesk: { board: function () { return { ok: true, rows: [], counts: { total: 0 } }; } },
    world: { where: function () { return { place: '渡口' }; } } };
  if (!o.noEngine) WA.assembleWrite = {
    view: function () {
      if (o.unwired) return { ok: true, enabled: true, wired: { crowd: false, capacity: false, resources: false }, text: '写口没接上：engines/mob-stampede.js 不在场' };
      if (o.disabled) return { ok: true, enabled: false, reason: 'disabled', text: '聚散/征用休眠（开关关着）' };
      return { ok: true, enabled: true, wired: { crowd: true, capacity: true, resources: true }, text: '可聚众' };
    },
    assemble: function () { throw new Error('页面不许自己写'); },
    disperse: function () { throw new Error('页面不许自己写'); },
    requisition: function () { throw new Error('页面不许自己写'); }
  };
  return WA;
}
function render(o) {
  const WA = mkWA(o);
  const win = { WorldAxis: WA, SillyTavern: { getContext: function () { return { name1: '阿岚' }; } } };
  vm.runInNewContext(o && o.src ? o.src : PAGE, { window: win, console: { log: function () {} } }, { filename: PAGE_P });
  const ctx = { esc: function (x) { return String(x == null ? '' : x); }, sec: function (t, b) { return '<s>' + t + '</s>' + (b || ''); },
    empty: function (t) { return '<e>' + t + '</e>'; } };
  try { return { html: String(WA.playerActionPage.page({}, ctx) || '') }; } catch (e) { return { html: '', threw: String(e && e.message) }; }
}
{
  const r = render({});
  a(!r.threw && r.html.indexOf('聚散 · 征用') >= 0, 'D1: 行动桌上真有这一块');
  a(r.html.indexOf('叫人来') >= 0 && r.html.indexOf('把人散了') >= 0 && r.html.indexOf('征用') >= 0, 'D2: 三件事各一个按钮名');
  a(r.html.indexOf('喊「散一半」') >= 0 || r.html.indexOf('不猜「散一半」') >= 0, 'D3: 界面上写明「疏散要给目标人数」');
  a(r.html.indexOf('capped / cap') >= 0, 'D4: 界面上写明截断会被念出来');
}
{
  const r = render({ noEngine: true });
  a(r.html.indexOf('engines/assemble-write.js') >= 0 && r.html.indexOf('这项功能暂不可用') >= 0, 'D5: 写口缺席 ⇒ 点名 + 接线缺口');
}
{
  const r = render({ unwired: true });
  a(r.html.indexOf('mob-stampede.js 不在场') >= 0, 'D6: 引擎报「没接上」时页面照念');
}
{
  const r = render({ disabled: true });
  a(r.html.indexOf('在设置里被关掉了') >= 0 && r.html.indexOf('关掉不等于') >= 0, 'D7: 关掉 ⇒ 如实说');
}
{
  a(['missing-place', 'bad-amount', 'missing-target', 'missing-resource', 'owner-absent', 'disabled']
    .every(function (k) { return JRN.indexOf(k) >= 0; }), 'D8: 六种拒收各有一句回话');
  a(["r.reason === 'assembled'", "r.reason === 'dispersed'", "r.reason === 'requisitioned'"]
    .every(function (k) { return JRN.indexOf(k) >= 0; }), 'D9: 三种成功各有一句');
  a(JRN.indexOf('|| NaN') >= 0 || JRN.indexOf('toRaw === \'\' ? NaN') >= 0, 'D10: 疏散不填人数 ⇒ 传 NaN 给引擎（由引擎回 missing-target，不在页面猜）');
}
function cut(src, from, to, tag) { const n = src.split(from).length - 1; a(n === 1, 'N0-' + tag + ': 锚点恰中 1 次'); return src.split(from).join(to); }
function wired(src) { return src.indexOf("a === 'do-assemble' || a === 'do-disperse'") >= 0 && src.indexOf('WA.assembleWrite.assemble(') >= 0; }
{
  const s = cut(JRN, "a === 'do-assemble' || a === 'do-disperse' || a === 'do-requisition'", "a === 'do-nothing'", 'dispatch');
  a(wired(s) === false, 'N1: 按钮不接分派 ⇒「画了不接」变红');
  a(wired(JRN) === true, 'N1b: 原版上同款判据为真');
}
console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);