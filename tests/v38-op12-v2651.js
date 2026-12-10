#!/usr/bin/env node
// WorldAxis tests/v38-op12-v2651.js (v2.651.0) — OPV38-12 查历史计划（找得到）专锁
//   咬三件事：① 计划账缺席被渲染成「还没提交过」；② 没落地被说成「已落地」；
//   ③ 重复提交的计数丢了（tries 不呈现，玩家不知道自己点过几次）。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'ui/pages/player-todo-page.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
console.log('=== v38-op12-v2651: OPV38-12 查历史计划（找得到） ===');

a(SRC.indexOf('WA.setupCommit.history(') >= 0, 'A1: 待办页里有字面读点 WA.setupCommit.history(');
a(SRC.indexOf('function planHistoryBlock(') >= 0 && (SRC.split('planHistoryBlock(esc, sec)').length - 1) === 2,
  'A2: 块定义 + 被 page() 挂上（各 1 次）');
a(SRC.indexOf('WA.store.transact') < 0, 'A3: 这一页零世界写');
a(SRC.indexOf('applied === true') >= 0, 'A4: 落地状态只认引擎给的布尔（不推断）');

function mkWA(o) {
  o = o || {};
  const WA = { registerModule: function () {}, clock: { wallNow: function () { return 1; } } };
  WA.unifiedPending = { collect: function () { return { ok: true, state: 'empty', items: [], hands: [], skipped: [], faults: [], total: 0 }; } };
  if (!o.noEngine) {
    WA.setupCommit = o.engine || {
      history: function () {
        return { ok: true, total: 2, pending: 1, text: '登记过 2 份方案，其中 1 份还没人去落', rows: [
          { id: 'sc_2000_1', restore: 0, save: 2, applied: true, appliedBy: '接线的那个', tries: 1, note: '' },
          { id: 'sc_1000_0', restore: 1, save: 0, applied: false, appliedBy: null, tries: 3, note: '' }
        ] };
      }
    };
  }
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
  try { return { html: String(WA.playerTodoPage.page({}, { esc: esc, sec: sec, empty: empty }) || '') }; }
  catch (e) { return { html: '', threw: String(e && e.message) }; }
}
{
  const r = render({});
  a(!r.threw && r.html.length > 0, 'D1: 待办页真渲染出来');
  a(r.html.indexOf('登记过的方案（就按这个来）') >= 0, 'D2: 页面上真有这一节');
  a(r.html.indexOf('登记过 2 份方案') >= 0, 'D3: 总数与未落数一起念');
  a(r.html.indexOf('换回 1 项 · 写进本卡 0 项') >= 0, 'D4: 逐份报 restore / save 项数');
  a(r.html.indexOf('已落地（接线的那个）') >= 0, 'D5: 落了的那份点名是谁落的');
  a(r.html.indexOf('还没人去落') >= 0, 'D6: 没落的那份如实说没落');
  a(r.html.indexOf('提交过 3 次，只记一行') >= 0, 'D7: 重复提交的次数没丢（幂等不代表没点过）');
}
{
  const r = render({ noEngine: true });
  a(r.html.indexOf('engines/setup-commit.js') >= 0 && r.html.indexOf('这项功能暂不可用') >= 0,
    'D8: 计划账缺席 ⇒ 点名文件 + 说接线缺口（不是「还没提交过」）');
}
{
  const r = render({ engine: { history: function () { return { ok: false }; } } });
  a(!r.threw && r.html.indexOf('读不出来') >= 0, 'D9: 读不出来 ⇒ 说读不出来（不是没有方案）');
}
{
  const r = render({ engine: { history: function () { throw new Error('boom'); } } });
  a(!r.threw && r.html.indexOf('读不出来') >= 0, 'D10: 读口抛错 ⇒ 只坏这一块');
}
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 锚点恰中 1 次');
  return src.split(from).join(to);
}
{
  // 负控制：把「已落地」判据反过来 ⇒ 没落的也被说成已落地。
  const s = cut(SRC, 'const st = r.applied === true', 'const st = r.applied !== true', 'applied');
  const r = render({ src: s });
  a(r.html.indexOf('已落地（接线的那个）') < 0, 'N1: 判据反过来 ⇒ 已落地那句消失（这条断言真能咬）');
}
{
  // 负控制：不呈现 tries ⇒ 「提交过 N 次」整句没了。
  const s = cut(SRC, "const tries = Number(r.tries) > 1 ? '（提交过 ' + String(r.tries) + ' 次，只记一行）' : '';",
    "const tries = '';", 'tries');
  const r = render({ src: s });
  a(r.html.indexOf('提交过 3 次') < 0, 'N2: 不呈现 tries ⇒ 重复次数丢了（这条断言真能咬）');
}
{
  const r = render({});
  a(r.html.indexOf('已落地（接线的那个）') >= 0 && r.html.indexOf('提交过 3 次') >= 0,
    'N3: 原版上同款判据为真（不与负控制同红）');
}
console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);