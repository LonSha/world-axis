#!/usr/bin/env node
'use strict';
/**
 * tests/player-aftermath-v2635.js — R320 玩家「余绪」专锁（v2.635.0）
 *
 * ── 它治什么 ──────────────────────────────────────────
 *   ui/pages/player-aftermath-page.js 把八台**叙事收束**引擎的读口接到玩家手札：
 *   伏笔树 / 没交代的线头 / 能不能收了 / 静默的轮 / 打断的代价 /
 *   已经退场的人 / 前世带来的东西 / 身后还记着谁。
 *
 *   本锁钉五件事：
 *     ① 八块**逐个拔掉**都要点名自己的 engines/*.js 并说「接线缺口」；
 *     ② **两种读口形状不许混用**：五块 stat() 不带 ok，三块行集口以 ok 开头；
 *        行集口不以 ok 回报时必须说「未以 ok 回报」，不许当空态；
 *     ③ 拒收：refused > 0 时念次数与 lastReason，没拒收过就明说没拒收过（两向）；
 *     ④ 零写：页面对 store 写面的调用一次都没有；且本页**没有**「被关掉」分支
 *        （八台引擎都无总开关，照抄「底账」页就是死码）；
 *     ⑤ 读取失败 / 读口无返回 / 功能加载不完整 三种形态**不同形**（不互相冒充）。
 *
 * ── 负控制为何两向 ──
 *   每条判据先断「原版为真」，再断「破坏后为假」；否则「判据通过」可能只是它什么都没看。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const PAGE_REL = 'ui/pages/player-aftermath-page.js';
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
/** 八台假引擎（形状严格按真引擎写：五块 stat 不带 ok，三块行集口以 ok 开头）。 */
function makeAll() {
  return {
    foreshadowTree: { calls: 0,
      stat: function () { this.calls += 1; return { planted: 5, fermented: 3, distorted: 1, harvestedTrue: 2, harvestedDistorted: 1, decayed: 1, refused: 0, lastReason: '', totalTrees: 4, activeDormant: 1, harvested: 3 }; } },
    looseEnds: { calls: 0, CAP: 32,
      stat: function () { this.calls += 1; return { added: 6, closed: 2, rejected: 1, badInput: 0 }; } },
    finale: { calls: 0, AFTER_CAP: 1, HIST_CAP: 8,
      stat: function () { this.calls += 1; return { checked: 3, ready: 1, notReady: 2, gated: 0, badInput: 0 }; },
      state: function () { return { ok: true, reason: 'ok', judged: true, last: { at: 1, ready: false, main: 2, debts: 1, left: 3 }, hist: [] }; } },
    quietRound: { calls: 0, HIST_CAP: 12,
      stat: function () { this.calls += 1; return { judged: 5, quiet: 2, badInput: 0, longest: 3 }; } },
    interruptCost: { calls: 0, CAP: 24, ROW_CAP: 8,
      stat: function () { this.calls += 1; return { cuts: 4, forgiven: 1, badInput: 0, blocked: 2 }; } },
    exitRite: { calls: 0, CAP: 24,
      stat: function () { this.calls += 1; return { rites: 2, refused: 0, badInput: 0, handoffs: 1 }; },
      list: function () { return { ok: true, reason: 'ok', empty: false, count: 2, rows: [
        { id: 'a', causeCN: '\u6218\u6b7b', where: '\u5317\u95e8', witnesses: ['x', 'y'] },
        { id: 'b', causeCN: '\u75c5\u6b7b', where: '\u5bb6', witnesses: [] }] }; } },
    pastLife: { calls: 0, CAP: 3,
      stat: function () { this.calls += 1; return { offered: 3, chosen: 2, declined: 1, refused: 0 }; },
      residue: function () { return { ok: true, reason: 'ok', count: 2, from: { label: '\u4e0a\u4e00\u5c40' },
        items: [{ text: '\u65e7\u5200' }, { text: '\u65e7\u4fe1' }] }; } },
    posthumous: { calls: 0, MEM_CAP: 24,
      stat: function () { this.calls += 1; return { obliged: 1, bequeathed: 1, wills: 1, breached: 0, overturned: 0, remembered: 2, forgotten: 1, refused: 0, badInput: 0 }; },
      remembrance: function () { return { ok: true, reason: 'ok', remembered: 2, forgotten: 1,
        rows: [{ who: '\u8001\u5f20', keepers: ['\u7532', '\u4e59'] }, { who: '\u8001\u674e', keepers: ['\u4e19'] }],
        forgottenRows: [{ who: '\u8001\u738b', forgottenAt: 1 }] }; } }
  };
}
const CELLS = [
  ['foreshadowTree', 'engines/foreshadow-tree.js', '埋下的伏笔'],
  ['looseEnds', 'engines/loose-ends.js', '没交代的线头'],
  ['finale', 'engines/finale.js', '能不能收了'],
  ['quietRound', 'engines/quiet-round.js', '静默的轮'],
  ['interruptCost', 'engines/interrupt-cost.js', '打断的代价'],
  ['exitRite', 'engines/exit-rite.js', '已经退场的人'],
  ['pastLife', 'engines/past-life.js', '前世带来的东西'],
  ['posthumous', 'engines/posthumous.js', '身后还记着谁']
];
function render(code, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  const all = 'all' in o ? o.all : makeAll();
  if (all) Object.keys(all).forEach(function (k) { WA[k] = all[k]; });
  const calls = { n: 0 };
  WA.store = { get: function () { return {}; }, transact: function () { calls.n += 1; throw new Error('\u9875\u9762\u4e0d\u8be5\u5199 store'); } };
  const html = WA.playerAftermathPage.page({}, o.ctx || makeCtx());
  return { WA: WA, html: html, transactCalls: calls.n };
}
/** 可复用判据（N 组两向复用） */
function critNamesAllWhenAbsent(code) {
  try {
    const r = render(code, { all: null });
    return CELLS.every(function (c) { return r.html.indexOf(c[1]) >= 0; }) && /这项功能暂不可用/.test(r.html)
      && CELLS.every(function (c) { return r.html.indexOf(c[2]) >= 0; });
  } catch (e) { return false; }
}
function critOkGuard(code) {
  try {
    const all = makeAll();
    all.exitRite.list = function () { return { ok: false, reason: 'store-unavailable' }; };
    const r = render(code, { all: all });
    return /未以 ok 回报/.test(r.html) && !/\u8fd8\u6ca1\u4eba\u9000\u573a/.test(r.html);
  } catch (e) { return false; }
}
function critRefusedBothWays(code) {
  try {
    const all = makeAll();
    all.foreshadowTree.stat = function () { return { planted: 1, fermented: 0, distorted: 0, harvestedTrue: 0, harvestedDistorted: 0, decayed: 0, refused: 2, lastReason: 'no-tree-id', totalTrees: 1, activeDormant: 1, harvested: 0 }; };
    const r1 = render(code, { all: all });
    const r2 = render(code, {});
    return /\u62d2\u6536\u8fc7 2 \u6b21/.test(r1.html) && /no-tree-id/.test(r1.html)
      && /\u8fd9\u4e00\u5c40\u8fd8\u6ca1\u62d2\u6536\u8fc7/.test(r2.html);
  } catch (e) { return false; }
}
function critEscActuallyUsed(code) {
  try {
    const all = makeAll();
    all.posthumous.remembrance = function () { return { ok: true, remembered: 1, forgotten: 0,
      rows: [{ who: '<img src=x>', keepers: ['k'] }], forgottenRows: [] }; };
    const r = render(code, { all: all });
    return /&lt;img src=x&gt;/.test(r.html) && r.html.indexOf('<img src=x>') < 0;
  } catch (e) { return false; }
}
// ===== A 接线面 =====
console.log('A 接线面');
{
  const idx = read(INDEX_REL);
  const posPage = idx.indexOf("'ui/pages/player-aftermath-page.js'");
  const posJournal = idx.indexOf("'ui/journal.js'");
  a(posPage > 0, 'A1 页面在 index.js 的 LOAD 里');
  a(posPage > 0 && posJournal > 0 && posPage < posJournal, 'A2 页面排在 ui/journal.js 之前');
  const jr = read(JOURNAL_REL);
  a(/\{ id: 'aftermath', label: '\u4f59\u7eea' \}/.test(jr), 'A3 TABS 里有「余绪」页签');
  a(/'world', 'works', 'civic', 'ledger', 'aftermath', 'surface', 'bearing', 'housekeep', 'origin', 'gatekeep', 'readfeel', 'rehearse', 'stitch', 'settings'\]/.test(jr), 'A4 enums.tab 里落在底账与设置之间（闭合集合，漏了归一回 now 且零报错）');
  a(/aftermath: pageAftermath/.test(jr), 'A5 PAGES 表里 aftermath -> pageAftermath');
  a(/function pageAftermath\s*\(/.test(jr), 'A6 pageAftermath 函数在位');
  a(/aftermath: '<path/.test(jr), 'A7 IC 表有 aftermath 图标（缺 key 会渲染 undefined）');
  a(/WA\.playerAftermathPage\.page\(s, JCTX\)/.test(jr), 'A8 pageAftermath 用字面形态真调页面');
  const rd = read(README_REL);
  const tabsIdx = jr.indexOf('const TABS');
  const labels = (jr.slice(tabsIdx, jr.indexOf('];', tabsIdx)).match(/label: '([^']+)'/g) || [])
    .map(function (x) { return x.replace(/label: '/, '').replace(/'$/, ''); });
  a(labels.length === 24 && rd.indexOf(labels.join(' / ')) >= 0,
    'A9 README 页名与 TABS 逐字逐序（实 ' + labels.length + ' 个：' + labels.join('/') + '）');
  const copies = [
    ['tests/run.js', /'playerAftermathPage'/],
    ['tests/export-contract.js', /'playerAftermathPage'/],
    ['tests/module-cycle-gate.js', /playerAftermathPage: /],
    ['engines/tool-diag-tables.js', /'ui\/pages\/player-aftermath-page\.js': 'playerAftermathPage'/]
  ];
  copies.forEach(function (c) {
    a(c[1].test(read(c[0])), 'A10 副本登记在位：' + c[0]);
  });
  a(/'playerAftermathPage'/.test(read('engines/tool-diag-tables.js')), 'A11 tool-diag 的 OPTIONAL_EXPORTS 也有 playerAftermathPage');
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
  a(/\u5728\u8d26\u7684\u6811 4/.test(r.html) && /\u8fd8\u7761\u7740 1/.test(r.html), 'B10 伏笔把在账/睡着分开念');
  a(/\u57cb\u8fc7 5/.test(r.html) && /\u6309\u6b6a\u6389\u7684\u6536\u7684 1/.test(r.html), 'B11 伏笔把按原意收与按歪掉收分念');
  a(/\u8bb0\u8fc7 6/.test(r.html) && /\u6709\u4e0a\u9650 32/.test(r.html), 'B12 线头把计数与上限都上屏');
  a(/\u5224\u8fc7 3/.test(r.html) && /\u6700\u8fd1\u4e00\u6b21\u80fd\u6536\u4e86 \u5426/.test(r.html), 'B13 能不能收：把最近一次判据摊开（否就当否）');
  a(/\u4e3b\u7ebf\u8fd8\u5f00\u7740 2/.test(r.html) && /\u8d26\u6ca1\u6e05 1/.test(r.html), 'B14 主线/账/人三笔均按真字段上屏');
  a(/\u6700\u957f\u8fde\u7740 3/.test(r.html) && /\u8bb0\u8f7d\u4e0a\u9650 12/.test(r.html), 'B15 静默把最长连着与记载上限分开');
  a(/\u6253\u65ad\u8fc7 4/.test(r.html) && /\u6bcf\u4eba\u4e0a\u9650 8/.test(r.html), 'B16 打断把总账与每人上限分开');
  a(/\u5df2\u9000\u573a 2 \u4eba/.test(r.html) && /\u6218\u6b7b/.test(r.html), 'B17 退场名单真的上屏（不只是条数）');
  a(/\u4ece\u4e0a\u4e00\u5c40\u5e26\u6765 2 \u6837/.test(r.html) && /\u65e7\u5200/.test(r.html), 'B18 前世包袱念出物品原文');
  a(/\u8fd8\u8bb0\u7740\u7684 2 \u4f4d/.test(r.html) && /\u5df2\u7ecf\u5fd8\u4e86\u7684 1 \u4f4d/.test(r.html), 'B19 身后把记着与忘了分开念（忘了不是没发生过）');
  a(/\u8fd9\u4e00\u5c40\u8fd8\u6ca1\u62d2\u6536\u8fc7/.test(r.html), 'B20 默认不拒收时明说没拒收过（不默绿也不默红）');
}
// ===== C 缺口面 =====
console.log('C 缺口面');
{
  const code = read(PAGE_REL);
  CELLS.forEach(function (c, i) {
    const all = makeAll();
    delete all[c[0]];
    const r = render(code, { all: all });
    a(r.html.indexOf(c[1]) >= 0 && /这项功能暂不可用/.test(r.html),
      'C' + (i + 1) + ' 拔掉 ' + c[0] + ' ⇒ 点名 ' + c[1] + ' 且说这项功能暂不可用');
  });
  const r0 = render(code, { all: null });
  a(!/还没拒收过/.test(r0.html), 'C9 八块全缺席时一句「还没拒收过」都不许出现（那是跑过的证词）');
  const nok = makeAll();
  nok.pastLife.residue = function () { return { ok: false, reason: 'no-prev' }; };
  const r1 = render(code, { all: nok });
  a(/未以 ok 回报/.test(r1.html) && !/没从上一局带东西过来/.test(r1.html),
    'C10 行集口不以 ok 回报 ⇒ 说「未以 ok 回报」，不当空态');
  const thr = makeAll();
  thr.quietRound.stat = function () { throw new Error('boom-quiet'); };
  const r2 = render(code, { all: thr });
  a(/boom-quiet/.test(r2.html) && /不是没静过/.test(r2.html), 'C11 stat 抛错 ⇒ 念错误文本且仍说「不是没静过」');
  const raw = makeAll();
  raw.interruptCost.stat = function () { return null; };
  const r3 = render(code, { all: raw });
  a(/这一面没有返回内容/.test(r3.html) && /不是没被打断过/.test(r3.html), 'C12 stat 返回 null ⇒ 说「这一面没有返回内容」而不是 0');
  const part = makeAll();
  part.posthumous = { MEM_CAP: 24, remembrance: function () { return { ok: true, remembered: 0, forgotten: 0, rows: [] }; } };
  const r4 = render(code, { all: part });
  a(/功能加载不完整/.test(r4.html) && /stat/.test(r4.html), 'C13 命名空间在但缺 stat ⇒ 说「功能加载不完整」并点名方法');
  const emp = makeAll();
  emp.looseEnds.stat = function () { return { added: 0, closed: 0, rejected: 0, badInput: 0 }; };
  const r5 = render(code, { all: emp });
  a(/还没有没交代的线头/.test(r5.html) && r5.html.indexOf('engines/loose-ends.js') < 0,
    'C14 在场但空 ⇒ 只念空态句，不点名文件（空态与缺席不同形）');
}
// ===== D 零写面 =====
console.log('D 零写面');
{
  const code = read(PAGE_REL);
  const calls = render(code, {}).transactCalls;
  a(calls === 0, 'D1 page() 期间对 store.transact 的调用一次都没有（实 ' + calls + ' 次）');
  a(!/store\.transact/.test(code) && !/\.set\s*\(/.test(code), 'D2 页面源码里没有 transact / set 写口');
  a(!/createElement|appendChild|addEventListener/.test(code), 'D3 页面不建 DOM、不挂事件（零控件）');
  a(!/enabled === false/.test(code) && !/\.getSettings\(/.test(code),
    'D4 本页没有「被关掉」分支（八台都无总开关；照抄底账页就是死码）');
}
// ===== E 注入面 =====
console.log('E 注入面');
{
  const WA = loadPage(read(PAGE_REL));
  const html = WA.playerAftermathPage.page({}, {});
  a(/页面未能加载/.test(html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行');
  a(html.indexOf('埋下的伏笔') < 0, 'E2 降级时不半渲染（一块都不出）');
  a(WA.playerAftermathPage.VERSION === '2.635.0', 'E3 页面自述版本 = 2.635.0');
  a(Array.isArray(WA.playerAftermathPage.IDS) && WA.playerAftermathPage.IDS.length === 8
    && Array.isArray(WA.playerAftermathPage.FILES) && WA.playerAftermathPage.FILES.length === 8,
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
  const b1 = brokenAll('这项功能暂不可用', '缺件', 8);
  a(critNamesAllWhenAbsent(code) === true, 'N1a 原版：缺席时点名八台引擎 + 说这项功能暂不可用');
  a(critNamesAllWhenAbsent(b1) === false, 'N1b 破坏后：同款判据必须红');
  const b2 = brokenAll('未以 ok 回报', 'empty', 3);
  a(critOkGuard(code) === true, 'N2a 原版：行集口不以 ok 回报时说未以 ok 回报');
  a(critOkGuard(b2) === false, 'N2b 破坏后：ok 护栏判据必须红');
  const b3 = broken("if (!(n > 0)) return hint(ctx, '这一局还没拒收过。');", 'if (false) return hint(ctx, 1);');
  a(critRefusedBothWays(code) === true, 'N3a 原版：拒收两向都对');
  a(critRefusedBothWays(b3) === false, 'N3b 破坏后：没拒收过那一向必须红');
  const b4 = broken('+ ctx.esc(t) +', '+ String(t) +');
  a(critEscActuallyUsed(code) === true, 'N4a 原版：人名真的过 esc');
  a(critEscActuallyUsed(b4) === false, 'N4b 破坏后：转义判据必须红（注入口真的会被咬住）');
  const b5 = broken("id: 'posthumous', ns: 'posthumous'", "id: 'posthumousX', ns: 'posthumous'");
  const WA5 = loadPage(b5);
  a(WA5.playerAftermathPage.IDS.indexOf('posthumous') < 0, 'N5 改块 id ⇒ IDS 立即跟变');
}
console.log('\nPLAYER-AFTERMATH-V2635: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' : 'pass（') + PASS + (FAIL ? '' : ' 项）'));
process.exitCode = FAIL ? 1 : 0;
