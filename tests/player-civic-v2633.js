#!/usr/bin/env node
'use strict';
/**
 * tests/player-civic-v2633.js — R318 玩家「世道」专锁（v2.633.0）
 *
 * ── 它治什么 ────────────────────────────────────────────────────
 *   ui/pages/player-civic-page.js 把六台社会层引擎的**纯读投影口**接到玩家手札：
 *   人口与劳力（demographicFlow）/ 公产与共管（commonsGovernance）/ 手艺与凭证（knowledgePractice）/
 *   互助与共担（riskPooling）/ 一身两役（roleConflict）/ 章程与交接（institutionalInertia）。
 *   本锁钉四件事：
 *     ① 六块**逐个拔掉**都要点名自己的 engines/*.js 并说「接线缺口」；
 *     ② 拒收码原样念（ok !== true 时念 reason，不翻译成「没有」）；
 *     ③ 在场但空 vs 缺席必须**不同形**（空态句不点名文件）；
 *     ④ 零写：页面对 store.transact 的调用一次都没有。
 *
 * ── 负控制为何两向 ──
 *   每条判据先断「原版为真」，再断「破坏后为假」；否则「判据通过」可能只是它什么都没看。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const PAGE_REL = 'ui/pages/player-civic-page.js';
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
  const esc = s => String(s == null ? '' : s).replace(/[<>&"]/g, c =>
    c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : '"');
  return {
    esc: esc,
    sec: (t, inner) => '<section><h3>' + esc(t) + '</h3>' + inner + '</section>',
    empty: t => '<div class="wj-empty">' + esc(t) + '</div>'
  };
}
/** 六台假日引擎（形状严格按真引擎投影口的返回体写）。 */
function makeAll() {
  return {
    demographicFlow: { calls: 0, demographicProjection: function () { this.calls += 1; return {
      ok: true, placeId: 'p1', residentCount: 12, seasonalWorkerCount: 3, totalPresent: 13,
      settledCount: 12, inTransitApproaching: [], totalWorkforce: 9, dependentCount: 4,
      dependencyRatio: 0.444, pressureRatio: 1.2, capacityFactor: 0.9, isCongested: true,
      limits: { maxPopulation: 20, housingLimit: 18 } }; } },
    commonsGovernance: { calls: 0, commonsProjection: function () { this.calls += 1; return {
      ok: true, placeId: 'all', assetId: 'all', totalAssets: 4, totalSlots: 16,
      activeReservedSlots: 6, utilizationRatio: 0.375, degradedCount: 1, failingCount: 0,
      totalDuties: 2, totalDisputes: 1 }; } },
    knowledgePractice: { calls: 0, knowledgePracticeProjection: function () { this.calls += 1; return {
      ok: true, knowledgeId: 'all', practitioner: 'all', totalRuns: 10, successCount: 7,
      failureCount: 3, passRate: 0.7, activeLicenses: 2, totalRefinements: 5 }; } },
    riskPooling: { calls: 0, riskPoolingProjection: function () { this.calls += 1; return {
      ok: true, poolCount: 1, totalCapital: 300, totalPaidOut: 40,
      pools: [{ id: 'r1', name: '米行互济', riskKind: 'fire', capital: 300, paidOut: 40, status: 'open' }] }; } },
    roleConflict: { calls: 0, roleConflictProjection: function () { this.calls += 1; return {
      ok: true, who: 'all', totalAffiliations: 5, totalConflicts: 2,
      pendingConflicts: 1, resolvedConflicts: 1, breachRecords: 0 }; } },
    institutionalInertia: { calls: 0, institutionalInertiaProjection: function () { this.calls += 1; return {
      ok: true, totalCharters: 1, pendingHandovers: 1,
      charters: [{ id: 'c1', title: '义仓章程', generation: 2, currentLeader: '王五', status: 'active', efficiency: 0.8, historyLength: 3 }] }; } }
  };
}
const CELLS = [
  ['demographicFlow', 'engines/demographic-flow.js', '人口与劳力'],
  ['commonsGovernance', 'engines/commons-governance.js', '公产与共管'],
  ['knowledgePractice', 'engines/knowledge-practice.js', '手艺与凭证'],
  ['riskPooling', 'engines/risk-pooling.js', '互助与共担'],
  ['roleConflict', 'engines/role-conflict.js', '一身两役'],
  ['institutionalInertia', 'engines/institutional-inertia.js', '章程与交接']
];
function render(code, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  const all = 'all' in o ? o.all : makeAll();
  if (all) Object.keys(all).forEach(k => { WA[k] = all[k]; });
  const transactCalls = { n: 0 };
  WA.store = { get: function () { return {}; }, transact: function () { transactCalls.n += 1; throw new Error('页面不该写 store'); } };
  const html = WA.playerCivicPage.page({}, o.ctx || makeCtx());
  return { WA: WA, html: html, transactCalls: transactCalls.n };
}
// ── 可复用判据（N 组两向复用） ──
function critNamesAllWhenAbsent(code) {
  try {
    const r = render(code, { all: null });
    return CELLS.every(c => r.html.indexOf(c[1]) >= 0) && /这项功能暂不可用/.test(r.html)
      && CELLS.every(c => r.html.indexOf(c[2]) >= 0);
  } catch (e) { return false; }
}
function critRejectCodeShown(code) {
  try {
    const all = makeAll();
    all.commonsGovernance = { commonsProjection: function () { return { ok: false, reason: 'bucket-unavailable' }; } };
    const r = render(code, { all: all });
    return /bucket-unavailable/.test(r.html) && !/还没有一处互助会立起来/.test(r.html);
  } catch (e) { return false; }
}
function critEmptyNotAbsent(code) {
  try {
    const all = makeAll();
    all.riskPooling = { riskPoolingProjection: function () { return { ok: true, poolCount: 0, totalCapital: 0, totalPaidOut: 0, pools: [] }; } };
    const r = render(code, { all: all });
    return /还没有一处互助会立起来/.test(r.html) && !/risk-pooling\.js/.test(r.html);
  } catch (e) { return false; }
}
function critEscActuallyUsed(code) {
  try {
    const all = makeAll();
    all.riskPooling = { riskPoolingProjection: function () { return { ok: true, poolCount: 1, totalCapital: 1, totalPaidOut: 0,
      pools: [{ name: '<img src=x>', riskKind: 'a', capital: 1, paidOut: 0 }] }; } };
    const r = render(code, { all: all });
    return /&lt;img src=x&gt;/.test(r.html) && r.html.indexOf('<img src=x>') < 0;
  } catch (e) { return false; }
}

// ══════════════ A 接线面 ══════════════
console.log('A 接线面');
{
  const idx = read(INDEX_REL);
  const posPage = idx.indexOf("'ui/pages/player-civic-page.js'");
  const posJournal = idx.indexOf("'ui/journal.js'");
  a(posPage > 0, 'A1 页面在 index.js 的 LOAD 里');
  a(posPage > 0 && posJournal > 0 && posPage < posJournal, 'A2 页面排在 ui/journal.js 之前');
  const jr = read(JOURNAL_REL);
  a(/\{ id: 'civic', label: '世道' \}/.test(jr), 'A3 TABS 里有「世道」页签');
  a(/'world', 'works', 'civic', 'ledger', 'aftermath', 'surface', 'bearing', 'housekeep', 'origin', 'gatekeep', 'readfeel', 'rehearse', 'stitch', 'settings'\]/.test(jr), 'A4 enums.tab 里落在运转与设置之间（R319 起底账再夹一层；闭合集合，漏了归一回 now 且零报错）');
  a(/civic: pageCivic/.test(jr), 'A5 PAGES 表里 civic → pageCivic');
  a(/function pageCivic\s*\(/.test(jr), 'A6 pageCivic 函数在位');
  a(/civic: '<path/.test(jr), 'A7 IC 表有 civic 图标（缺 key 会渲染 undefined）');
  a(/WA\.playerCivicPage\.page\(s, JCTX\)/.test(jr), 'A8 pageCivic 用字面形态真调页面');
  const rd = read(README_REL);
  const tabsIdx = jr.indexOf('const TABS');
  const labels = (jr.slice(tabsIdx, jr.indexOf('];', tabsIdx)).match(/label: '([^']+)'/g) || [])
    .map(x => x.replace(/label: '/, '').replace(/'$/, ''));
  a(labels.length === 24 && rd.indexOf(labels.join(' / ')) >= 0,
    'A9 README 页名与 TABS 逐字逐序（实 ' + labels.length + ' 个：' + labels.join('/') + '）');
  const copies = [
    ['tests/run.js', /'playerCivicPage'/],
    ['tests/export-contract.js', /'playerCivicPage'/],
    ['tests/module-cycle-gate.js', /playerCivicPage: 'UI 手札「世道」/],
    ['engines/tool-diag-tables.js', /'ui\/pages\/player-civic-page\.js': 'playerCivicPage'/]
  ];
  copies.forEach(function (c) {
    a(c[1].test(read(c[0])), 'A10 副本登记在位：' + c[0]);
  });
  a(/'playerCivicPage'/.test(read('engines/tool-diag-tables.js')), 'A11 tool-diag 的 OPTIONAL_EXPORTS 也有 playerCivicPage');
}
// ══════════════ B 渲染面 ══════════════
console.log('B 渲染面');
{
  const code = read(PAGE_REL);
  const r = render(code, {});
  a(CELLS.length === 6, 'B1 六块清单长度 = 6（实 ' + CELLS.length + '）');
  CELLS.forEach(function (c, i) {
    a(r.html.indexOf(c[2]) >= 0, 'B' + (i + 2) + ' 块渲染：' + c[2]);
  });
  a(/在册人口 12/.test(r.html) && /承载比 0.9/.test(r.html), 'B8 人口块把原数原比值上屏');
  a(/已经挤了/.test(r.html), 'B9 isCongested=true 说「已经挤了」（不念 true）');
  a(/利用率|用了多少 0.375/.test(r.html), 'B10 公产块把利用率原样念');
  a(/成功率 0.7/.test(r.html), 'B11 手艺块把 passRate 原样念');
  a(/米行互济/.test(r.html) && /本 300 \/ 已赔 40/.test(r.html), 'B12 互助块的行明细真的上屏');
  a(/义仓章程（第 2 代 · 王五）/.test(r.html), 'B13 章程块把代际与主事拼上');
  a(/悬着的 1/.test(r.html) && /已定调 1/.test(r.html), 'B14 两役块把悬着/已定调分开念');
  const all2 = makeAll();
  all2.demographicFlow = { demographicProjection: function () { return { ok: true, residentCount: 3, isCongested: false }; } };
  const r2 = render(code, { all: all2 });
  a(/还没挤/.test(r2.html), 'B15 isCongested=false 说「还没挤」（两向都断）');
}
// ══════════════ C 缺口面 ══════════════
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
  a(!/还没有一处互助会立起来|还没有一部章程立起来/.test(r0.html), 'C7 六块全缺席时不许出现「在场但空」的空态句');
  const allReject = makeAll();
  allReject.roleConflict = { roleConflictProjection: function () { return { ok: false, reason: 'ledger-unavailable' }; } };
  const r3 = render(code, { all: allReject });
  a(/ledger-unavailable/.test(r3.html), 'C8 拒绝原因原样念（不翻译成「没有」）');
  const allThrow = makeAll();
  allThrow.knowledgePractice = { knowledgePracticeProjection: function () { throw new Error('boom-craft'); } };
  const r4 = render(code, { all: allThrow });
  a(/boom-craft/.test(r4.html) && /不是没人会手艺/.test(r4.html), 'C9 这一面抛错 ⇒ 念错误文本且仍说「不是没人会手艺」');
  const allRaw = makeAll();
  allRaw.commonsGovernance = { commonsProjection: function () { return null; } };
  const r5 = render(code, { all: allRaw });
  a(/这一面没有返回内容/.test(r5.html) && /不是没有公产/.test(r5.html), 'C10 返回 null ⇒ 说「这一面没有返回内容」而不是 0');
  const allPartial = makeAll();
  allPartial.commonsGovernance = { /* 少了 commonsProjection */ };
  const r6 = render(code, { all: allPartial });
  a(/功能加载不完整/.test(r6.html) && /commonsProjection/.test(r6.html), 'C11 命名空间在但缺方法 ⇒ 说「功能加载不完整」并点名方法');
}
// ══════════════ D 零写面 ══════════════
console.log('D 零写面');
{
  const code = read(PAGE_REL);
  const calls = render(code, {}).transactCalls;
  a(calls === 0, 'D1 page() 期间对 store.transact 的调用一次都没有（实 ' + calls + ' 次）');
  a(!/store\.transact/.test(code) && !/\.set\s*\(/.test(code), 'D2 页面源码里没有 transact / set 写口');
  a(!/createElement|appendChild|addEventListener/.test(code), 'D3 页面不建 DOM、不挂事件（零控件）');
}
// ══════════════ E 注入面 ══════════════
console.log('E 注入面');
{
  const WA = loadPage(read(PAGE_REL));
  const html = WA.playerCivicPage.page({}, {});
  a(/页面未能加载/.test(html) && /这项功能暂不可用/.test(html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行 + 说这项功能暂不可用');
  a(html.indexOf('人口与劳力') < 0, 'E2 降级时不半渲染（一块都不出）');
  a(WA.playerCivicPage.VERSION === '2.633.0', 'E3 页面自述版本 = 2.633.0');
  a(Array.isArray(WA.playerCivicPage.IDS) && WA.playerCivicPage.IDS.length === 6
    && Array.isArray(WA.playerCivicPage.FILES) && WA.playerCivicPage.FILES.length === 6,
    'E4 IDS/FILES 各 6 项（判据面的锚点清单不是手写的第二真源）');
}
// ══════════════ N 负控制（真源码破坏，两向） ══════════════
console.log('N 负控制');
{
  const code = read(PAGE_REL);
  function broken(from, to) {
    const n = code.split(from).length - 1;
    a(n === 1, 'N0 破坏锚点恰中 1 次：' + from.slice(0, 36));
    return code.split(from).join(to);
  }
  function brokenAll(from, to, min) {
    const n = code.split(from).length - 1;
    a(n >= min, 'N0 多点破坏锚点命中 ' + n + ' 次（期望 ≥ ' + min + '）：' + from.slice(0, 20));
    return code.split(from).join(to);
  }
  const b1 = brokenAll('这项功能暂不可用', '缺件', 6);
  a(critNamesAllWhenAbsent(code) === true, 'N1a 原版：缺席时点名六台引擎 + 说这项功能暂不可用');
  a(critNamesAllWhenAbsent(b1) === false, 'N1b 破坏后：同款判据必须红');
  const rejLine = "if (v.ok !== true) return paint(ctx, cf.title, ctx.empty('这一面没读到（' + ctx.esc(nz(v.reason)) + '）—— 这条拒绝原因说的是「没量到」，不是没有公产。'";
  const b2 = broken(rejLine, rejLine.replace('if (v.ok !== true)', 'if (false)'));
  a(critRejectCodeShown(code) === true, 'N2a 原版：拒绝原因原样念');
  a(critRejectCodeShown(b2) === false, 'N2b 破坏后：拒绝原因判据必须红');
  const b3 = broken("return '<li>' + ctx.esc(String(x == null ? '—' : x)) + '</li>';",
    "return '<li>' + String(x == null ? '—' : x) + '</li>';");
  a(critEscActuallyUsed(code) === true, 'N3a 原版：清单行真的过 esc');
  a(critEscActuallyUsed(b3) === false, 'N3b 破坏后：转义判据必须红（注入口真的会被咬住）');
  const b4 = broken('还没有一处互助会立起来。', '还没有互助会。');
  a(critEmptyNotAbsent(code) === true, 'N4a 原版：在场但空 ⇒ 空态句且不点名文件');
  a(critEmptyNotAbsent(b4) === false, 'N4b 破坏后：空态判据必须红（缺席与空态不同形）');
  const b5 = broken("id: 'charter', ns: 'institutionalInertia'", "id: 'charterX', ns: 'institutionalInertia'");
  const WA5 = loadPage(b5);
  a(WA5.playerCivicPage.IDS.indexOf('charter') < 0, 'N5 改块 id ⇒ IDS 立即跟变');
}
console.log('\nPLAYER-CIVIC-V2633: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' : 'pass（') + PASS + (FAIL ? '' : ' 项）'));
process.exitCode = FAIL ? 1 : 0;
