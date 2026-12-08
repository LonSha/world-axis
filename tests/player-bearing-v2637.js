#!/usr/bin/env node
'use strict';
/**
 * tests/player-bearing-v2637.js — R322 玩家「场面」专锁（v2.637.0）
 *
 * ── 它治什么 ──────────────────────────────────────────
 *   ui/pages/player-bearing-page.js 把八台「别人怎么待你」的引擎接到玩家手札：
 *   礼数 / 称呼 / 习惯小动作 / 隔墙听到的 / 座次 / 身后名声 / 派系记事 / 潜台词。
 *
 *   本锁钉五件事：
 *     ① 八块**逐个拔掉**都要点名自己的 engines/*.js 并说「接线缺口」；
 *     ② **这一族没有统一形状**：三台有 refused（repute / faction / subtext）、
 *        五台有 badInput。所以本页不许把两者合并成「异常数」，也不许给没有
 *        refused 的块编一个拒收行 —— 谁有念谁、谁没有不许编；
 *     ③ 八台**都没有公开的开关读口** ⇒ 页面里一个 getSettings / settings 调用都不许有；
 *        照抄 R321「文面」页的「此项已关闭」分支就是死码；
 *     ④ 零写：页面对 store 写面的调用一次都没有，且不碰 register / breach / set / rank；
 *     ⑤ 读取失败 / 读口无返回 / 功能加载不完整 / 在场但空 四形态**互不冒充**。
 *
 * ── 负控制为何两向 ──
 *   每条判据先断「原版为真」，再断「破坏后为假」；否则「判据通过」可能只是它什么都没看。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const PAGE_REL = 'ui/pages/player-bearing-page.js';
const JOURNAL_REL = 'ui/journal.js';
const INDEX_REL = 'index.js';
const README_REL = 'README.md';
let PASS = 0, FAIL = 0;
function a(cond, msg) { if (cond) { PASS++; } else { FAIL++; console.log('  \u2717 ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function loadPage(code) {
  const WA = {};
  const sandbox = { console: console, window: { WorldAxis: WA }, WorldAxis: WA };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx, { filename: PAGE_REL, timeout: 5000 });
  return WA;
}
function makeCtx() {
  const esc = s => String(s == null ? '' : s).replace(/[<>&]/g, c =>
    c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;');
  return {
    esc: esc,
    sec: (t, inner) => '<section><h3>' + esc(t) + '</h3>' + inner + '</section>',
    empty: t => '<div class=wj-empty>' + esc(t) + '</div>'
  };
}
/** 取某一块自己那一段 HTML（判据不得从坟外的块里拿证词）。 */
function segOf(html, title) {
  const i = html.indexOf('<h3>' + title + '</h3>');
  if (i < 0) return '';
  const j = html.indexOf('<section>', i + 1);
  return j < 0 ? html.slice(i) : html.slice(i, j);
}
/** 八台假引擎（形状严格按真引擎写：三台有 refused，五台有 badInput，都没有开关读口）。 */
function makeAll() {
  return {
    etiquette: { stat: function () { return { breached: 2, hit: 9, missed: 1, learned: 3, badInput: 0 }; } },
    addressForm: { stat: function () { return { set: 4, checked: 7, overFamiliar: 1, overFormal: 2, noRecord: 1, badInput: 0 }; } },
    habitTell: { stat: function () { return { registered: 5, rolled: 12, shown: 4, hidden: 8, identified: 3, badInput: 0 }; } },
    overhearSplit: { stat: function () { return { splits: 6, listeners: 11, badInput: 0, empty: 2 }; } },
    floorOrder: { stat: function () { return { ranked: 8, empty: 1, badInput: 0, demoted: 2 }; } },
    reputationAfter: { stat: function () { return { noted: 7, revised: 3, refused: 0, badInput: 0 }; } },
    factionChronicle: { stat: function () { return { archived: 4, compared: 2, exemptionsFound: 1, refused: 0, lastReason: '' }; } },
    subtextTension: { stat: function () { return { assessed: 6, encoded: 5, decoded: 4, platitudesBlocked: 3, refused: 0, lastReason: '' }; } }
  };
}
const CELLS = [
  ['etiquette', 'engines/etiquette.js', '礼数'],
  ['addressForm', 'engines/address-form.js', '称呼'],
  ['habitTell', 'engines/habit-tell.js', '习惯小动作'],
  ['overhearSplit', 'engines/overhear-split.js', '隔墙听到的'],
  ['floorOrder', 'engines/floor-order.js', '座次'],
  ['reputationAfter', 'engines/reputation-after.js', '身后名声'],
  ['factionChronicle', 'engines/faction-chronicle.js', '派系记事'],
  ['subtextTension', 'engines/subtext-tension.js', '潜台词']
];
function render(code, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  const all = 'all' in o ? o.all : makeAll();
  if (all) Object.keys(all).forEach(function (k) { WA[k] = all[k]; });
  const calls = { n: 0 };
  WA.store = { get: function () { return {}; }, transact: function () { calls.n += 1; throw new Error('\u9875\u9762\u4e0d\u8be5\u5199 store'); } };
  const html = WA.playerBearingPage.page({}, o.ctx || makeCtx());
  return { WA: WA, html: html, transactCalls: calls.n };
}
function critNamesAllWhenAbsent(code) {
  try {
    const r = render(code, { all: null });
    return CELLS.every(function (c) { return r.html.indexOf(c[1]) >= 0; }) && /\u8fd9\u9879\u529f\u80fd\u6682\u4e0d\u53ef\u7528/.test(r.html)
      && CELLS.every(function (c) { return r.html.indexOf(c[2]) >= 0; });
  } catch (e) { return false; }
}
/** 有 refused 的三块念拒收；没有 refused 的五块一块都不许念。 */
function critRefusedScoped(code) {
  try {
    const all = makeAll();
    all.reputationAfter.stat = function () { return { noted: 1, revised: 0, refused: 3, badInput: 0 }; };
    const r = render(code, { all: all });
    const hit = /\u62d2\u6536\u8fc7 3 \u6b21/.test(segOf(r.html, '\u8eab\u540e\u540d\u58f0'));
    const leak = segOf(r.html, '\u793c\u6570').indexOf('\u62d2\u6536') >= 0;
    const zero = render(code, {});
    const zeroOk = segOf(zero.html, '\u8eab\u540e\u540d\u58f0').indexOf('\u8fd8\u6ca1\u62d2\u6536\u8fc7') >= 0;
    return hit && !leak && zeroOk;
  } catch (e) { return false; }
}
/** 有 badInput 的五块念参数不对；没有 badInput 的三块一块都不许念。 */
function critBadInputScoped(code) {
  try {
    const all = makeAll();
    all.etiquette.stat = function () { return { breached: 0, hit: 1, missed: 0, learned: 0, badInput: 4 }; };
    const r = render(code, { all: all });
    const hit = /\u53c2\u6570\u7ed9\u9519\u8fc7 4 \u6b21/.test(segOf(r.html, '\u793c\u6570'));
    const leak = segOf(r.html, '\u6f5c\u53f0\u8bcd').indexOf('\u53c2\u6570\u7ed9\u9519') >= 0;
    const zero = render(code, {});
    const zeroOk = segOf(zero.html, '\u793c\u6570').indexOf('\u8fd8\u6ca1\u6709人\u7ed9\u9519\u8fc7\u53c2\u6570') >= 0;
    return hit && !leak && zeroOk;
  } catch (e) { return false; }
}
function critEscActuallyUsed(code) {
  try {
    const all = makeAll();
    all.factionChronicle.stat = function () { return { archived: 1, compared: 0, exemptionsFound: 0, refused: 1, lastReason: '<img src=x>' }; };
    const r = render(code, { all: all });
    return /&lt;img src=x&gt;/.test(r.html) && r.html.indexOf('<img src=x>') < 0;
  } catch (e) { return false; }
}
// ===== A 接线面 =====
console.log('A 接线面');
{
  const idx = read(INDEX_REL);
  const posPage = idx.indexOf("'ui/pages/player-bearing-page.js'");
  const posJournal = idx.indexOf("'ui/journal.js'");
  a(posPage > 0, 'A1 页面在 index.js 的 LOAD 里');
  a(posPage > 0 && posJournal > 0 && posPage < posJournal, 'A2 页面排在 ui/journal.js 之前');
  const jr = read(JOURNAL_REL);
  a(/\{ id: 'bearing', label: '\u573a\u9762' \}/.test(jr), 'A3 TABS 里有「场面」页签');
  a(/'aftermath', 'surface', 'bearing', 'housekeep', 'origin', 'gatekeep', 'readfeel', 'rehearse', 'stitch', 'settings'\]/.test(jr), 'A4 enums.tab 里落在文面与设置之间（闭合集合，漏了归一回 now 且零报错）');
  a(/bearing: pageBearing/.test(jr), 'A5 PAGES 表里 bearing -> pageBearing');
  a(/function pageBearing\s*\(/.test(jr), 'A6 pageBearing 函数在位');
  a(/bearing: '<path/.test(jr), 'A7 IC 表有 bearing 图标（缺 key 会渲染 undefined）');
  a(/WA\.playerBearingPage\.page\(s, JCTX\)/.test(jr), 'A8 pageBearing 用字面形态真调页面');
  const rd = read(README_REL);
  const tabsIdx = jr.indexOf('const TABS');
  const labels = (jr.slice(tabsIdx, jr.indexOf('];', tabsIdx)).match(/label: '([^']+)'/g) || [])
    .map(function (x) { return x.replace(/label: '/, '').replace(/'$/, ''); });
  a(labels.length === 24 && rd.indexOf(labels.join(' / ')) >= 0,
    'A9 README 页名与 TABS 逐字逐序（实 ' + labels.length + ' 个：' + labels.join('/') + '）');
  const copies = [
    ['tests/run.js', /'playerBearingPage'/],
    ['tests/export-contract.js', /'playerBearingPage'/],
    ['tests/module-cycle-gate.js', /playerBearingPage: /],
    ['engines/tool-diag-tables.js', /'ui\/pages\/player-bearing-page\.js': 'playerBearingPage'/]
  ];
  copies.forEach(function (c) {
    a(c[1].test(read(c[0])), 'A10 副本登记在位：' + c[0]);
  });
}
// ===== B 渲染面 =====
console.log('B 渲染面');
{
  const code = read(PAGE_REL);
  const r = render(code, {});
  a(CELLS.length === 8, 'B1 八块清单长度 = 8（实 ' + CELLS.length + '）');
  CELLS.forEach(function (c, i) {
    a(r.html.indexOf(c[2]) >= 0, 'B' + (i + 2) + ' 块渲染：' + c[2]);
  });
  a(/\u5b88\u4f4f\u7684 9/.test(r.html) && /\u7834\u8fc7\u7684 2/.test(r.html), 'B10 礼数：守住与破过分开念');
  a(/\u53eb\u5f97\u592a\u4eb2 1/.test(r.html) && /\u53eb\u5f97\u592a\u751f 2/.test(r.html), 'B11 称呼：太亲与太生分开念');
  a(/\u9732\u51fa\u6765\u7684 4/.test(r.html) && /\u6536\u4f4f\u7684 8/.test(r.html), 'B12 习惯：露了与收住分开念');
  a(/\u542c\u5230\u7684\u4eba\u6b21 11/.test(r.html) && /\u7a7a\u573a 2/.test(r.html), 'B13 隔墙：人次与空场分开念');
  a(/\u6392\u8fc7 8/.test(r.html) && /\u964d\u8fc7\u4f4d 2/.test(r.html), 'B14 座次：排过与降位分开念');
  a(/\u8bb0\u8fc7 7/.test(r.html) && /\u6539\u8fc7\u53e3 3/.test(r.html), 'B15 身后名声：记过与改口分开念');
  a(/\u5f52\u6863\u8fc7 4/.test(r.html) && /\u627e\u5230\u8c41\u514d\u6761\u6b3e 1/.test(r.html), 'B16 派系记事：归档与豁免分开念');
  a(/\u8bc4\u8fc7 6/.test(r.html) && /\u6321\u4f4f\u7684\u7a7a\u8bdd 3/.test(r.html), 'B17 潜台词：评过与挡住的空话分开念');
  a(/\u8fd9\u4e00\u5c40\u8fd8\u6ca1\u62d2\u6536\u8fc7/.test(r.html), 'B18 默认不拒收时明说没拒收过');
  a(/\u8fd8\u6ca1\u6709\u4eba\u7ed9\u9519\u8fc7\u53c2\u6570/.test(r.html), 'B19 默认无 badInput 时明说没人给错参数');
}
// ===== C 缺口面 =====
console.log('C 缺口面');
{
  const code = read(PAGE_REL);
  CELLS.forEach(function (c, i) {
    const all = makeAll();
    delete all[c[0]];
    const r = render(code, { all: all });
    a(r.html.indexOf(c[1]) >= 0 && /\u8fd9\u9879\u529f\u80fd\u6682\u4e0d\u53ef\u7528/.test(r.html),
      'C' + (i + 1) + ' 拔掉 ' + c[0] + ' \u21d2 点名 ' + c[1] + ' 且说这项功能暂不可用');
  });
  const r0 = render(code, { all: null });
  a(!/\u8fd9\u4e00\u5c40\u8fd8\u6ca1\u62d2\u6536\u8fc7/.test(r0.html) && !/\u8fd8\u6ca1\u6709\u4eba\u7ed9\u9519\u8fc7\u53c2\u6570/.test(r0.html),
    'C9 八块全缺席时一句「还没拒收过」/「没人给错过参数」都不许出现');
  const thr = makeAll();
  thr.habitTell.stat = function () { throw new Error('boom-habit'); };
  const r1 = render(code, { all: thr });
  a(/boom-habit/.test(r1.html) && /\u8bfb\u53d6\u5931\u8d25/.test(r1.html), 'C10 stat 抛错 \u21d2 念错误文本且明说读取失败');
  const raw = makeAll();
  raw.floorOrder.stat = function () { return null; };
  const r2 = render(code, { all: raw });
  a(r2.html.includes('暂时无法读取这项记录'), 'C11 stat 返回 null 时提示未读到内容');
  const part = makeAll();
  part.overhearSplit = {};
  const r3 = render(code, { all: part });
  a(/\u529f\u80fd\u52a0\u8f7d\u4e0d\u5b8c\u6574/.test(r3.html) && /stat/.test(r3.html), 'C12 命名空间在但缺 stat \u21d2 说「功能加载不完整」并点名方法');
  const emp = makeAll();
  emp.addressForm.stat = function () { return { set: 0, checked: 0, overFamiliar: 0, overFormal: 0, noRecord: 0, badInput: 0 }; };
  const r4 = render(code, { all: emp });
  a(/\u5b9a\u8fc7\u79f0\u547c\u7684 0/.test(r4.html) && r4.html.indexOf('engines/address-form.js') < 0,
    'C13 在场但空 \u21d2 只念 0，不点名文件（空态与缺席不同形）');
  a(!/\u6b64\u9879\u5df2\u5173\u95ed/.test(render(code, {}).html), 'C14 八台都没有公开开关 \u21d2 页面上不出现「此项已关闭」（照抄 R321 就是死码）');
}
// ===== D 零写面 =====
console.log('D 零写面');
{
  const code = read(PAGE_REL);
  const calls = render(code, {}).transactCalls;
  a(calls === 0, 'D1 page() 期间对 store.transact 的调用一次都没有（实 ' + calls + ' 次）');
  a(!/store\.transact/.test(code), 'D2 页面源码里没有 store.transact');
  a(!/\.(register|breach|learn|set|setTier|rank|note|markDead|archiveFactionRecord)\s*\(/.test(code),
    'D3 页面不调任何写口（register / breach / set / rank / note / markDead / archive）');
  a(!/createElement|appendChild|addEventListener/.test(code), 'D4 页面不建 DOM、不挂事件（零控件）');
  a(!/getSettings\s*\(|\.settings\s*\(/.test(code), 'D5 八台都没有公开开关 \u21d2 页面源码里一个开关调用都不许有（注释里提到它不算）');
}
// ===== E 注入面 =====
console.log('E 注入面');
{
  const WA = loadPage(read(PAGE_REL));
  const html = WA.playerBearingPage.page({}, {});
  a(/\u9875\u9762\u672a\u80fd\u52a0\u8f7d/.test(html), 'E1 ctx 缺 esc/sec/empty \u21d2 可见降级行');
  a(html.indexOf('\u793c\u6570') < 0, 'E2 降级时不半渲染（一块都不出）');
  a(WA.playerBearingPage.VERSION === '2.637.0', 'E3 页面自述版本 = 2.637.0');
  a(Array.isArray(WA.playerBearingPage.IDS) && WA.playerBearingPage.IDS.length === 8
    && Array.isArray(WA.playerBearingPage.FILES) && WA.playerBearingPage.FILES.length === 8,
    'E4 IDS/FILES 各 8 项（判据面的锚点清单不是手写的第二真源）');
}
// ===== N 负控制（真源码破坏，两向） =====
console.log('N 负控制');
{
  const code = read(PAGE_REL);
  function broken(from, to) {
    const n = code.split(from).length - 1;
    a(n === 1, 'N0 破坏锚点恰中 1 次：' + from.slice(0, 34));
    return code.split(from).join(to);
  }
  function brokenAll(from, to, min) {
    const n = code.split(from).length - 1;
    a(n >= min, 'N0 多点破坏锚点命中 ' + n + ' 次（期望 >= ' + min + '）：' + from.slice(0, 20));
    return code.split(from).join(to);
  }
  const b1 = brokenAll('\u8fd9\u9879\u529f\u80fd\u6682\u4e0d\u53ef\u7528', '\u7f3a\u4ef6', 8);
  a(critNamesAllWhenAbsent(code) === true, 'N1a 原版：缺席时点名八台引擎 + 说这项功能暂不可用');
  a(critNamesAllWhenAbsent(b1) === false, 'N1b 破坏后：同款判据必须红');
  const b2 = broken("if (!(n > 0)) return hint(ctx, '\u8fd9\u4e00\u5c40\u8fd8\u6ca1\u62d2\u6536\u8fc7\u3002');", 'if (false) return hint(ctx, 1);');
  a(critRefusedScoped(code) === true, 'N2a 原版：拒收只在有 refused 的块里念');
  a(critRefusedScoped(b2) === false, 'N2b 破坏后：拒收判据必须红');
  const b3 = broken("if (!(n > 0)) return hint(ctx, '\u8fd8\u6ca1\u6709\u4eba\u7ed9\u9519\u8fc7\u53c2\u6570\u3002');", 'if (false) return hint(ctx, 1);');
  a(critBadInputScoped(code) === true, 'N3a 原版：参数不对只在有 badInput 的块里念');
  a(critBadInputScoped(b3) === false, 'N3b 破坏后：参数判据必须红');
  const b4 = broken('+ ctx.esc(t) +', '+ String(t) +');
  a(critEscActuallyUsed(code) === true, 'N4a 原版：拒收理由真的过 esc');
  a(critEscActuallyUsed(b4) === false, 'N4b 破坏后：转义判据必须红');
  const b5 = broken("id: 'subtext', ns: 'subtextTension'", "id: 'subtextX', ns: 'subtextTension'");
  const WA5 = loadPage(b5);
  a(WA5.playerBearingPage.IDS.indexOf('subtext') < 0, 'N5 改块 id \u21d2 IDS 立即跟变');
  const b6 = broken("if (typeof ns.stat !== 'function') return '`' + file + '` \u5728\u573a\u4f46\u7f3a\u5c11 stat\uff08\u529f\u80fd\u52a0\u8f7d\u4e0d\u5b8c\u6574\uff09';", '');
  const WA6 = loadPage(b6);
  a(WA6.playerBearingPage !== undefined, 'N6 破坏装载面判据 \u21d2 仍可装载（证明该分支是运行时判据而非语法必需）');
}
console.log('\nPLAYER-BEARING-V2637: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' : 'pass（') + PASS + (FAIL ? '' : ' 项）'));
process.exitCode = FAIL ? 1 : 0;
