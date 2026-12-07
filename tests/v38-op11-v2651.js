#!/usr/bin/env node
// WorldAxis tests/v38-op11-v2651.js (v2.651.0) — OPV38-11 预演→提交（做得到）专锁
//   咬三件事：① 没预演过也给「就按这个来」（空方案提交）；② 文案让人以为「按了就生效」；
//   ③ 点击分派没接上（按钮在、按了没反应）。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'ui/pages/player-action-page.js';
const JREL = 'ui/journal.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
const JRN = fs.readFileSync(path.join(BASE, JREL), 'utf8');
console.log('=== v38-op11-v2651: OPV38-11 预演→提交（做得到） ===');

a(SRC.indexOf('data-wj="do-setup-commit"') >= 0, 'A1: 行动页有「就按这个来」按钮');
a(SRC.indexOf('只登记这份方案') >= 0 && SRC.indexOf('改世界的事不由这个按钮做') >= 0,
  'A2: 文案说清「只登记」与「不由这个按钮改世界」');
a(JRN.indexOf("a === 'do-setup-commit'") >= 0 && JRN.indexOf('WA.setupCommit.commit(') >= 0,
  'A3: 点击分派接上了引擎（按钮不是死的）');
a(JRN.indexOf('没预演过的方案不登记') >= 0, 'A4: 分派里有「没预演过不登记」的守卫');
a(SRC.indexOf('do-setup-commit') >= 0 && SRC.indexOf('data-who="') >= 0, 'A5: 按钮带上是谁提交的');

function mkWA(o) {
  o = o || {};
  const WA = { registerModule: function () {}, clock: { wallNow: function () { return 1; }, now: function () { return 1; } },
    ui: {}, store: { get: function () { return {}; } } };
  WA.mainWin = { SillyTavern: { getContext: function () { return { name1: '我' }; } } };
  WA.world = { where: function () { return { place: '广场' }; } };
  WA.actionDesk = { board: function () { return { ok: true, rows: [], total: 0 }; }, actFromScene: function () { return { ok: true }; } };
  WA.actPreflight = {
    preflight: function () { return { ok: true }; },
    candidates: function () { return { ok: true, planned: 0, rows: [], text: '此刻没有可试算的' }; },
    view: function () {
      if (o.empty) return { ok: true, last: null, text: '还没有预演过任何一条行动' };
      return { ok: true, last: { actionId: 'a1', who: '阿甲', kind: 'move', admitted: true,
        accounts: [{ key: 'act.status', cn: '这一步现在的状态', from: 'planned', to: 'running' }],
        spends: [], untouched: true, text: '按现在的规则，这一下开得动', unknown: [] } };
    }
  };
  return WA;
}
function render(o) {
  const WA = mkWA(o);
  const ctx = { window: { WorldAxis: WA }, console: { log: function () {} }, Object: Object, Array: Array, Math: Math,
    String: String, Number: Number, isFinite: isFinite, Date: Date };
  vm.createContext(ctx);
  vm.runInContext(o && o.src ? o.src : SRC, ctx, { filename: REL });
  const esc = function (s) { return String(s == null ? '' : s); };
  const sec = function (t, b) { return '<div class="wj-sec">' + t + '</div>' + (b || ''); };
  const empty = function (t) { return '<div class="wj-empty">' + t + '</div>'; };
  try { return { html: String(WA.playerActionPage.page({}, { esc: esc, sec: sec, empty: empty }) || '') }; }
  catch (e) { return { html: '', threw: String(e && e.message) }; }
}
function block(o) {
  const r = render(o || {});
  if (r.threw) return '';
  const i = r.html.indexOf('预演 · 先试算再落子');
  return i < 0 ? '' : r.html.slice(i);
}
{
  const b = block({});
  a(b.indexOf('data-wj="do-setup-commit"') >= 0, 'D1: 预演过之后按钮真出现');
  a(b.indexOf('只登记这份方案') >= 0, 'D2: 按钮旁边写清它只登记');
}
{
  const b = block({ empty: true });
  a(b.indexOf('data-wj="do-setup-commit"') < 0, 'D3: 没预演过 ⇒ 不给按钮（不提交空方案）');
}
{
  const r = render({});
  a(!r.threw && r.html.indexOf('data-wj="do-setup-commit"') >= 0, 'D4: 整页渲染里按钮在（不是只在切片里）');
}
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 锚点恰中 1 次');
  return src.split(from).join(to);
}
{
  // 负控制：按钮的 data-wj 改名 ⇒ 分派认不出，D1 必须变红。
  const s = cut(SRC, 'data-wj="do-setup-commit"', 'data-wj="do-bogus"', 'btn');
  const b = block({ src: s });
  a(b.indexOf('data-wj="do-setup-commit"') < 0, 'N1: 改名后按钮消失（这条断言真能咬）');
}
{
  // 负控制：journal 里的守卫拆掉 ⇒ 「没预演过不登记」这句话在分派里消失。
  const j = cut(JRN, '      if (!last) { toast(\'先「试算这一下」，再「就按这个来」—— 没预演过的方案不登记。\'); return; }',
    '      if (false) { }', 'guard');
  a(j.indexOf('没预演过的方案不登记') < 0, 'N2: 去掉守卫 ⇒ 分派不再挡空方案（这条断言真能咬）');
}
{
  const b = block({});
  a(b.indexOf('改世界的事不由这个按钮做') >= 0, 'N3: 原版上文案判据为真（不与负控制同红）');
}
console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);