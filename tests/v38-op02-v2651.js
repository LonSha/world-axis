#!/usr/bin/env node
// WorldAxis tests/v38-op02-v2651.js (v2.651.0) — OPV38-02 换装·易容（做得到）专锁
//
// ── 它治什么（缺口）─────────────────────────────────────────────
//   EXV38-03 把 `masks` / `attire-state` 的写口接出来了，但**写口存在 ≠ 玩家摸得到**。
//   这一族的假绿长这样：引擎有 `setMask`，页面上却没那个按钮；或者按钮有了，
//   点了什么都不发生（页面直接调引擎写，绕开了手札的重绘与回执）。
//
// ── 本锁钉四件事 ───────────────────────────────────────────────
//   ① **页面上真有三个按钮**（戴面具 / 卸面具 / 淋雨），且带 `data-wj` 才有分派；
//   ② **页面零写**：页面模块只 `view()`，三个写口径只出现在 ui/journal.js 的分派里
//      （写发生在点击回调那一层，重绘与 toast 才有归属）；
//   ③ **输入按人取**：`data-wd-who` 必须与人名比对 —— 面板上多个人的行同时在场时，
//      取第一个会把 A 的口径写到 B 脸上；
//   ④ **缺席说缺席**：引擎不在场要写「功能暂不可用」，不许渲染成「你不用易容」。
//   负控制四条，逐条打在源码副本上，并要求在原版上同款判据为真（判据非恒假）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

const PAGE_P = 'ui/pages/player-action-page.js';
const JRN_P = 'ui/journal.js';
const PAGE = fs.readFileSync(path.join(BASE, PAGE_P), 'utf8');
const JRN = fs.readFileSync(path.join(BASE, JRN_P), 'utf8');
console.log('=== v38-op02-v2651: OPV38-02 换装·易容（做得到） ===');

// ── A 接线面 ────────────────────────────────────────────────────
a(PAGE.indexOf('function disguiseBlock(') >= 0
  && (PAGE.split('disguiseBlock(s, esc, sec, who)').length - 1) === 4,
  'A1: 页面有 disguiseBlock（1 处定义 + 3 处调用：正常 / 0 项 / 有项没投影）');
a(['data-wj="do-mask"', 'data-wj="do-drop-mask"', 'data-wj="do-attire"']
  .every(function (k) { return PAGE.split(k).length - 1 === 1; }),
  'A2: 三个按钮各一个（戴面具 / 卸面具 / 淋雨），且各带 data-wj —— 没有它就没有分派');
a(PAGE.indexOf('data-wd-field="face"') >= 0 && PAGE.indexOf('data-wd-field="tell"') >= 0
  && PAGE.indexOf('data-wd-who=') >= 0,
  'A3: 两个输入框各带 data-wd-field，并标着这一行是谁的（data-wd-who）');
a(PAGE.indexOf('WA.disguiseWrite.view(') >= 0
  && PAGE.indexOf('WA.disguiseWrite.setMask(') < 0
  && PAGE.indexOf('WA.disguiseWrite.dropMask(') < 0
  && PAGE.indexOf('WA.disguiseWrite.setAttire(') < 0,
  'A4: **页面零写**：只 view()，三个写口径一个都不在页面里（写归点击回调那一层）');
a(['WA.disguiseWrite.setMask(who', 'WA.disguiseWrite.dropMask(who', 'WA.disguiseWrite.setAttire({ who']
  .every(function (k) { return JRN.indexOf(k) >= 0; }),
  'A5: ui/journal.js 的三个分派真调了三个写口（不是把按钮画出来就完事）');
a(JRN.indexOf('function disguiseFieldOf(') >= 0
  && JRN.indexOf("String(n.dataset.wdWho || '') !== String(who || '')") >= 0,
  'A6: 输入按人取（data-wd-who 必须比对）—— 不许取第一个，那会把 A 的口径写到 B 脸上');
a(JRN.indexOf("rebroadcast === 'pending'") >= 0,
  'A7: 成功也不说「世界都知道了」：回执带 pending 时照实说「别人还当你没变」');

// ── 夹具：真装载页面模块 ────────────────────────────────────────
function mkWA(opt) {
  const o = opt || {};
  const WA = {
    registerModule: function () {},
    actionDesk: {
      board: function () { return o.board || { ok: true, rows: [], counts: { total: 0 } }; }
    },
    world: { where: function () { return { place: '渡口' }; } }
  };
  if (!o.noDisguise) {
    WA.disguiseWrite = {
      view: function (who) {
        if (o.viewThrows) throw new Error('boom-view');
        if (o.noMask) return { ok: true, enabled: true, who: who, total: 0, text: '此人当前无面具、无衣着登记（可 setMask / setAttire 立起来）', rows: [] };
        return { ok: true, enabled: true, who: who, total: 2, text: '假面口径「商队伙计」 · 短褐', rows: [] };
      },
      setMask: function () { throw new Error('页面不许自己写'); },
      dropMask: function () { throw new Error('页面不许自己写'); },
      setAttire: function () { throw new Error('页面不许自己写'); }
    };
  }
  return WA;
}
function render(opt) {
  const o = opt || {};
  const WA = mkWA(o);
  const win = { WorldAxis: WA };
  if (!o.noHost) win.SillyTavern = { getContext: function () { return { name1: o.who || '阿岚' }; } };
  if (o.mainWin) WA.mainWin = win;
  vm.runInNewContext(o.src || PAGE, { window: win, console: { log: function () {} } }, { filename: PAGE_P });
  const ctx = {
    esc: function (x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '"'); },
    sec: function (t, b) { return '<section><h4>' + t + '</h4>' + b + '</section>'; },
    empty: function (t) { return '<p class="wj-empty">' + t + '</p>'; }
  };
  if (o.noCtx) { delete ctx.esc; }
  let html = '';
  try { html = WA.playerActionPage.page({}, ctx) || ''; } catch (e) { html = 'THREW:' + (e && e.message); }
  return { html: html, WA: WA };
}

// ── D 行为 ──────────────────────────────────────────────────────
{
  const r = render({ who: '阿岚' });
  a(r.html.indexOf('改自己的样子') >= 0 && r.html.indexOf('戴上面具') >= 0
    && r.html.indexOf('卸下面具') >= 0 && r.html.indexOf('淋雨') >= 0,
    'D1: 页面上真有那一块：标题 + 三个按钮');
  a(r.html.indexOf('此刻：假面口径「商队伙计」 · 短褐') >= 0,
    'D2: 先把「此刻」摆出来（改之前得先看得见现在是什么样）');
  a(r.html.indexOf('data-wd-who="阿岚"') >= 0, 'D3: 输入标着人（阿岚），分派才敢只取这一行的格子');
  a(r.html.indexOf('rebroadcast=pending') >= 0,
    'D4: 页面上就写明「广播还没做」（不用点一次才发现世界没反应）');
}
{
  const r = render({ noDisguise: true });
  a(r.html.indexOf('易容写入操作缺席') >= 0 && r.html.indexOf('戴上面具') < 0,
    'D5: 引擎不在场 ⇒ 写「功能暂不可用」且**不画按钮**（画出来点了只会炸）');
}
{
  const r = render({ noDisguise: true });
  a(r.html.indexOf('不是「你不用易容」') >= 0,
    'D6: 缺席文案明确区分「你不用易容」与「接线没接」（这两件事玩家必须分得清）');
}
{
  const r = render({ viewThrows: true });
  a(r.html.indexOf('读取失败（不是没面具、不是没衣着）') >= 0 && r.html.indexOf('戴上面具') >= 0,
    'D7: view 抛错 ⇒ 如实说「读不出来」，但按钮照旧给（读不出不等于不能写）');
}
{
  const r = render({ noMask: true });
  a(r.html.indexOf('此刻：此人当前无面具') >= 0,
    'D8: 空态照实摆「无面具、无衣着登记」，并指出下一步能做什么');
}
{
  const r = render({ board: { ok: true, rows: [{ id: 'x', state: 'ready', label: '去渡口' }], counts: { total: 3 } } });
  a(r.html.indexOf('改自己的样子') >= 0, 'D9: 行动桌有项时也在（改样子不排队等行动桌空下来）');
}
{
  const r = render({ noHost: true });
  a(r.html.indexOf('读不到玩家身份') >= 0, 'D10: 拿不到玩家名 ⇒ 说「不敢猜」，不猜「你」也不静默空页');
}
{
  const r = render({ noCtx: true });
  a(r.html.indexOf('页面未能加载') >= 0 && r.html.indexOf('esc / sec / empty') >= 0 && r.html.indexOf('THREW:') < 0, 'D11: 缺 esc/sec/empty ⇒ 当场说缺符号（白屏与「没内容」必须分得开）');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据，破坏源码副本后应变红）');
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
function hasButtons(src) {
  return ['data-wj="do-mask"', 'data-wj="do-drop-mask"', 'data-wj="do-attire"']
    .every(function (k) { return src.split(k).length - 1 === 1; });
}
{
  const s = cut(PAGE, 'data-wj="do-drop-mask"', 'data-wj="drop-mask-wrong"', 'button');
  a(hasButtons(s) === false, 'N1: 把一个按钮的 data-wj 改坏 ⇒「三个按钮各带分派标记」变红');
  a(hasButtons(PAGE) === true, 'N1b: 原版上同款判据为真');
}
function pageWrites(src) {
  return src.indexOf('WA.disguiseWrite.view(') >= 0
    && src.indexOf('WA.disguiseWrite.setMask(') < 0
    && src.indexOf('WA.disguiseWrite.setAttire(') < 0;
}
{
  const s = cut(PAGE, '    try { v = WA.disguiseWrite.view(me); } catch (e) { v = null; }',
    '    try { v = WA.disguiseWrite.setMask(me, {}); } catch (e) { v = null; }', 'pagewrite');
  a(pageWrites(s) === false, 'N2: 页面自己调写口 ⇒「页面零写」变红（重绘与 toast 就没人接管了）');
  a(pageWrites(PAGE) === true, 'N2b: 原版上同款判据为真');
}
function absentBranch(src) {
  return render({ noDisguise: true, src: src }).html.indexOf('易容写入操作缺席') >= 0;
}
{
  // 判据面改成「真渲染一遍」：源码里留着那句话不等于现场会说出来。
  const s = cut(PAGE, "if (!WA.disguiseWrite || typeof WA.disguiseWrite.setMask !== 'function') {",
    'if (false) {', 'absent');
  a(absentBranch(s) === false, 'N3: 删掉缺席分支 ⇒「缺席要说功能暂不可用」变红');
  a(absentBranch(PAGE) === true, 'N3b: 原版上同款判据为真');
}
function perPerson(src) {
  return src.indexOf("String(n.dataset.wdWho || '') !== String(who || '')") >= 0;
}
{
  const s = cut(JRN, "        if (String(n.dataset.wdWho || '') !== String(who || '')) continue;\n", '', 'whofilter');
  a(perPerson(s) === false, 'N4: 去掉按人过滤 ⇒「输入按人取」变红');
  a(perPerson(JRN) === true, 'N4b: 原版上同款判据为真');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);