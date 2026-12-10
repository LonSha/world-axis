#!/usr/bin/env node
// WorldAxis tests/v38-op10-v2651.js (v2.651.0) — OPV38-10 预演结果（看得见）专锁
//   咬三件事：① 预演口缺席被渲染成「没什么可试算」；② 逐账 from→to 没摆出来；
//   ③ 预演脏了（untouched=false）却混在正常读数里。
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } }
const REL = 'ui/pages/player-action-page.js';
const SRC = fs.readFileSync(path.join(BASE, REL), 'utf8');
console.log('=== v38-op10-v2651: OPV38-10 预演结果（看得见） ===');

a(SRC.indexOf('WA.actPreflight.candidates(') >= 0, 'A1: 页面里有字面读点 WA.actPreflight.candidates(');
a(SRC.indexOf('WA.actPreflight.view(') >= 0, 'A2: 页面里有字面读点 WA.actPreflight.view(');
a(SRC.indexOf('data-wj="do-preflight"') >= 0 && SRC.indexOf('data-act="') >= 0, 'A3: 试算按钮带行动 id');
a(SRC.indexOf('function preflightBlock(') >= 0 && (SRC.split('preflightBlock(s, esc, sec, who)').length - 1) === 4,
  'A4: 块定义 1 次 + 挂载 3 次（两条短路路径 + 正常路径）');
a(SRC.indexOf('WA.store.transact') < 0, 'A5: 这一页零世界写');

function mkWA(o) {
  o = o || {};
  const WA = { registerModule: function () {}, clock: { wallNow: function () { return 1; }, now: function () { return 1; } },
    ui: {}, store: { get: function () { return {}; } } };
  // 行动页第一道门是「读不到玩家身份就不猜」—— 所以三件东西必须先给：
  //   身份（SillyTavern.name1）、地点（world.where）、行动桌（board）。
  WA.mainWin = { SillyTavern: { getContext: function () { return { name1: '我' }; } } };
  WA.world = { where: function () { return { place: '广场' }; } };
  WA.actionDesk = { board: function () { return { ok: true, rows: [], total: 0 }; },
    actFromScene: function () { return { ok: true }; } };
  if (!o.noEngine) {
    WA.actPreflight = o.engine || {
      preflight: function () { return { ok: true }; },   // 页面只读；这个口是接口完整性守卫用的
      candidates: function () {
        return { ok: true, planned: 1, rows: [{ id: 'a1', person: '阿甲', kind: 'move', place: '广场' }], text: '接下来能试算的有 1 条' };
      },
      view: function () {
        if (o.empty) return { ok: true, last: null, text: '还没有预演过任何一条行动' };
        return { ok: true, last: {
          actionId: 'a1', who: '阿甲', kind: 'move', admitted: true,
          accounts: [{ key: 'act.status', cn: '这一步现在的状态', from: 'planned', to: 'running' }],
          spends: [{ what: '体力', key: 'stamina', from: 100, to: 90, delta: -10, unit: '点' }],
          untouched: o.dirty ? false : true,
          text: '按现在的规则，这一下开得动', unknown: ['正文：这一下读起来会怎样，不由行动表回答']
        } };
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
  const r = render({});
  a(!r.threw && r.html.length > 0, 'D1: 行动页真渲染出来（不是抛错、不是空串）');
  const b = block({});
  a(b.indexOf('预演 · 先试算再落子') >= 0, 'D2: 页面上真有这一节');
  a(b.indexOf('阿甲：move') >= 0 && b.indexOf('data-act="a1"') >= 0, 'D3: 可试算的那一条逐条列出（带 id）');
  a(b.indexOf('这一步现在的状态') >= 0 && b.indexOf('planned → running') >= 0, 'D4: 逐账 from→to 摆出来');
  a(b.indexOf('体力') >= 0 && b.indexOf('100 → 90') >= 0, 'D5: 花什么也摆出来');
  a(b.indexOf('正文：这一下读起来会怎样') >= 0, 'D6: 「不会告诉你的事」如实说');
}
{
  const r = render({ noEngine: true });
  a(r.html.indexOf('engines/act-preflight.js') >= 0 && r.html.indexOf('这项功能暂不可用') >= 0,
    'D7: 预演口缺席 ⇒ 点名文件 + 说接线缺口（不是「没什么可试算」）');
}
{
  const r = render({ empty: true });
  const b = block({ empty: true });
  a(b.indexOf('还没有预演过任何一条行动') >= 0, 'D8: 还没预演过 ⇒ 如实说没预演过');
  a(b.indexOf('data-wj="do-setup-commit"') < 0, 'D9: 没预演过就不给「就按这个来」（空方案不提交）');
}
{
  const r = render({ dirty: true });
  const b = block({ dirty: true });
  a(b.indexOf('碰了真世界') >= 0 && b.indexOf('不可信') >= 0, 'D10: 预演脏了 ⇒ 当场变红并说读数不可信');
}
{
  const r = render({ engine: { candidates: function () { throw new Error('boom'); }, view: function () { throw new Error('boom'); } } });
  a(!r.threw, 'D11: 读口抛错 ⇒ 只坏这一块（整页不白屏）');
}
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 锚点恰中 1 次');
  return src.split(from).join(to);
}
{
  // 负控制：去掉「脏预演变红」那一段 ⇒ D10 变红（脏读被静默吞掉）。
  const s = cut(SRC, '      if (L.untouched === false) {', '      if (false) {', 'dirty');
  const b = block({ src: s });
  a(b.indexOf('碰了真世界') < 0, 'N1: 去掉脏预演告警 ⇒ 界面不再提脏（这条断言真能咬）');
}
{
  // 负控制：不再列出可试算的那几条 ⇒ 玩家连「点什么」都看不到。
  const FROM = "    const rows = (cand && Array.isArray(cand.rows)) ? cand.rows : [];" + String.fromCharCode(10) + "    if (rows.length) {";
  const TO = "    const rows = (cand && Array.isArray(cand.rows)) ? cand.rows : [];" + String.fromCharCode(10) + "    if (false) {";
  const s = cut(SRC, FROM, TO, 'rows');
  const b = block({ src: s });
  a(b.indexOf('data-act="a1"') < 0, 'N2: 不列可试算行 ⇒ 按钮消失（这条断言真能咬）');
}
{
  const b = block({});
  a(b.indexOf('planned → running') >= 0, 'N3: 原版上逐账 from→to 判据为真（不与负控制同红）');
}
console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);