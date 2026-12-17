#!/usr/bin/env node
'use strict';
/**
 * tests/player-works-v2632.js — R317 玩家「运转」专锁（v2.632.0）
 *
 * ── 它治什么 ────────────────────────────────────────────────────
 *   ui/pages/player-works-page.js 把十二台引擎的读口接到玩家手札：
 *   时辰（worldClock）/ 门径（portal）/ 牵线（liaison）/ 章回（arcPhase）/
 *   事实（factContinuity）/ 分支（branchContinuity）/ 设置索引（settingsIndex）/
 *   存档曲线（saveCurve）/ 纪元（worldSingularity）/ 循环（worldLoopLog）/
 *   预设（narrativePreset）/ 成本（costGuard）。
 *   本锁钉四件事：
 *     ① 十二块**逐个拔掉**都要点名自己的 engines/*.js 并说「接线缺口」
 *        （不能渲染成 0 或「暂无」—— 那样玩家会以为自己看到的就这些）；
 *     ② 拒收码原样念（worldSingularity 走 ownerCall，宿主没接时返回 refusal）；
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
const PAGE_REL = 'ui/pages/player-works-page.js';
const JOURNAL_REL = 'ui/journal.js';
const INDEX_REL = 'index.js';
const README_REL = 'README.md';
let PASS = 0, FAIL = 0;
function a(cond, msg) { if (cond) { PASS++; } else { FAIL++; console.log('  \u2717 ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function loadPage(code) {
  const WA = {};
  const sandbox = { console: console, window: { WorldAxis: WA }, WorldAxis: WA };
  sandbox.window.WorldAxis = WA;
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
/** 十二台假日引擎（形状严格按真引擎的返回体写）。 */
function makeAll() {
  return {
    worldClock: { calls: 0, view: function () { this.calls += 1; return {
      enabled: true, sources: ['host', 'os'], sourceLabel: { host: '宿主' },
      authorityOrder: ['host', 'os'], scanLimit: 8, maxFields: 6,
      requireWeekday: true, requireTime: true, weekdays: ['一', '二'],
      semantics: '完整才占权威' }; } },
    portal: { calls: 0, view: function () { this.calls += 1; return {
      enabled: true, barrier: 'in', maxInflight: 3, maxLog: 50,
      channels: ['chat', 'note'], channelLabel: { chat: '对话' }, signSources: [] }; } },
    liaison: { calls: 0, view: function () { this.calls += 1; return {
      ok: true, enabled: true, affectsRelation: true, stages: ['ask'], stageLabel: { ask: '开口' },
      deals: 2, evidence: 1, pendingRetry: 0, byStage: { ask: 2 },
      recent: [{ opId: 'o1', id: 'l1', act: '托话', from: '甲', to: '乙',
        stage: 'ask', stageLabel: '开口', bridged: true, dealId: 'd1' }] }; } },
    arcPhase: { calls: 0, view: function () { this.calls += 1; return {
      records: [{ label: '开场', round: 1, score: 3, note: '起' }], debt: 2,
      peak: { score: 9, round: 3 }, chapter: '第一卷' }; } },
    factContinuity: { calls: 0, view: function () { this.calls += 1; return {
      settings: {}, stat: { checked: 12, faults: { a: 1, b: 2 } },
      proseRules: ['不写未发生的事'], lastSignature: 'sig-1' }; } },
    branchContinuity: { calls: 0, view: function () { this.calls += 1; return {
      settings: {}, stat: { judged: 5 }, priority: { truth: 3, feeling: 2 } }; } },
    settingsIndex: { calls: 0,
      coverage: function () { this.calls += 1; return { total: 40, named: 38, nameMissing: 2, text: '' }; },
      groups: function () { this.calls += 1; return { core: ['a', 'b'], ui: ['c'] }; } },
    saveCurve: { calls: 0, report: function () { this.calls += 1; return {
      ok: true, curve: { points: [] }, growth: { bytes: 1024 },
      samples: [{ label: 's1', bytes: 900, delta: 12, memTotal: 8000 }], text: '近三轮 +12' }; } },
    worldSingularity: { calls: 0, getSingularityState: function () { this.calls += 1; return {
      epoch: 'classical-era', tension: 0.4, convergenceTriggered: false, historyCount: 2 }; } },
    worldLoopLog: { calls: 0, view: function () { this.calls += 1; return {
      enabled: true, rows: 3, tickets: 2, stat: {} }; } },
    narrativePreset: { calls: 0, view: function () { this.calls += 1; return {
      enabled: true, narrative: ['三段式', '留白'], stat: {}, snapshot: true }; } },
    costGuard: { calls: 0, view: function () { this.calls += 1; return {
      enabled: true, choice: 'balanced', stat: { rounds: 4, chars: 1200 } }; } }
  };
}
const CELLS = [
  ['worldClock', 'engines/world-clock.js', '时辰信谁'],
  ['portal', 'engines/portal.js', '从哪道门进'],
  ['liaison', 'engines/liaison.js', '谁在两处之间牵线'],
  ['arcPhase', 'engines/arc-phase.js', '这一卷写到第几章'],
  ['factContinuity', 'engines/fact-continuity.js', '叙述与既成事实'],
  ['branchContinuity', 'engines/branch-continuity.js', '分叉后还算不算同一支'],
  ['settingsIndex', 'engines/settings-index.js', '设置面收没收干净'],
  ['saveCurve', 'engines/save-curve.js', '存档长得快不快'],
  ['worldSingularity', 'engines/world-singularity.js', '文明纪元压到几成'],
  ['worldLoopLog', 'engines/world-loop-log.js', '这一轮为何停下'],
  ['narrativePreset', 'engines/narrative-preset.js', '叙事预设剩几条'],
  ['costGuard', 'engines/cost-guard.js', '这一轮花了多少']
];
function render(code, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  const all = 'all' in o ? o.all : makeAll();
  if (all) Object.keys(all).forEach(k => { WA[k] = all[k]; });
  const storeGetCalls = { n: 0 };
  const transactCalls = { n: 0 };
  WA.store = {
    get: function () { storeGetCalls.n += 1; return o.store || {}; },
    transact: function () { transactCalls.n += 1; throw new Error('页面不该写 store'); }
  };
  const html = WA.playerWorksPage.page({}, o.ctx || makeCtx());
  return { WA: WA, html: html, storeGet: storeGetCalls.n, transactCalls: transactCalls.n };
}
// ── 可复用判据（N 组两向复用） ──
function critNamesAllWhenAbsent(code) {
  try {
    const r = render(code, { all: null });
    return CELLS.every(c => r.html.indexOf(c[1]) >= 0) && /这项功能暂不可用/.test(r.html);
  } catch (e) { return false; }
}
/** 「在场但空」与「缺席」必须不同形：有句空态、不点名文件。 */
function critEmptyNotAbsent(code) {
  try {
    const all = makeAll();
    all.worldClock = { view: function () { return { enabled: true, authorityOrder: [] }; } };
    const r = render(code, { all: all });
    return /还没有记下任何时辰来源/.test(r.html) && !/world-clock\.js/.test(r.html);
  } catch (e) { return false; }
}
function critRejectCodeShown(code) {
  try {
    const all = makeAll();
    all.liaison = { view: function () { return { ok: false, reason: 'store-unavailable' }; } };
    const r = render(code, { all: all });
    return /这一面没读到（其他）/.test(r.html) && !/这会儿没人在两处之间牵线/.test(r.html) && !/store-unavailable/.test(r.html);
  } catch (e) { return false; }
}
function critEscActuallyUsed(code) {
  try {
    const all = makeAll();
    all.arcPhase = { view: function () { return { records: [
      { label: '<img src=x onerror=1>', round: 1, score: 1 }], debt: 0, peak: null, chapter: '' }; } };
    const r = render(code, { all: all });
    return /&lt;img/.test(r.html) && !/<img src=x/.test(r.html);
  } catch (e) { return false; }
}

// ══════════════ A 接线面 ══════════════
console.log('A 接线面');
{
  const idx = read(INDEX_REL);
  const posPage = idx.indexOf("'" + PAGE_REL + "'");
  const posJournal = idx.indexOf("'ui/journal.js'");
  a(posPage > 0, 'A1 页面在 index.js 的 LOAD 里');
  a(posPage > 0 && posJournal > 0 && posPage < posJournal, 'A2 页面排在 ui/journal.js 之前');
  const jr = read(JOURNAL_REL);
  a(/\{ id: 'works', label: '运转' \}/.test(jr), 'A3 TABS 里有「运转」页签');
  // v2.644.0（R318）：新增「世道」页签夹在「运转」与「设置」之间。
  a(/'world', 'works', 'civic', 'ledger', 'aftermath', 'surface', 'bearing', 'housekeep', 'origin', 'gatekeep', 'readfeel', 'rehearse', 'stitch', 'settings'\]/.test(jr), 'A4 enums.tab 里落在世间与设置之间（R318 起世道、R319 起底账再夹一层）');
  a(/works: pageWorks/.test(jr), 'A5 PAGES 表里 works → pageWorks');
  a(/function pageWorks\s*\(/.test(jr), 'A6 pageWorks 函数在位');
  a(/works: '<circle/.test(jr), 'A7 IC 表有 works 图标（缺 key 会渲染 undefined）');
  a(/WA\.playerWorksPage\.page\(s, JCTX\)/.test(jr), 'A8 pageWorks 用字面形态真调页面（读面只认字面）');
  const rd = read(README_REL);
  // v2.652.0（R247）：README 与玩家可见页（PLAYER_TABS）同源 —— 这十四页是
  //   引擎体检读数，收进开发者档，README 不再逐字列它们。
  const ptM = jr.match(/const PLAYER_TABS = \[([^\]]+)\]/);
  const ptIds = ptM ? Array.from(ptM[1].matchAll(/'([a-z]+)'/g)).map(function (m) { return m[1]; }) : [];
  const tabsIdx = jr.indexOf('const TABS');
  const tabSrc = jr.slice(tabsIdx, jr.indexOf('];', tabsIdx));
  const allTabs = (tabSrc.match(/\{\s*id: '([a-z]+)',\s*label: '([^']+)'\s*\}/g) || []).map(function (x) {
    const idm = x.match(/id: '([a-z]+)'/), lm = x.match(/label: '([^']+)'/);
    return { id: idm[1], label: lm[1] };
  });
  const labels = ptIds.map(function (id) {
    const t = allTabs.filter(function (x) { return x.id === id; })[0];
    return t ? t.label : ('?' + id);
  });
  a(labels.length === 10 && rd.indexOf(labels.join(' / ')) >= 0,
    'A9 README 页名与玩家可见页逐字逐序（实 ' + labels.length + ' 个：' + labels.join('/') + '）');
  const copies = [
    ['tests/run.js', /'playerWorksPage'/],
    ['tests/export-contract.js', /'playerWorksPage'/],
    ['tests/module-cycle-gate.js', /playerWorksPage: 'UI 手札「运转」页签/],
    ['engines/tool-diag-tables.js', /'ui\/pages\/player-works-page\.js': 'playerWorksPage'/]
  ];
  copies.forEach(function (c) {
    a(c[1].test(read(c[0])), 'A10 副本登记在位：' + c[0]);
  });
  a(/'playerWorksPage'/.test(read('engines/tool-diag-tables.js')), 'A11 tool-diag 的 OPTIONAL_EXPORTS 也有 playerWorksPage');
}
// ══════════════ B 渲染面 ══════════════
console.log('B 渲染面');
{
  const code = read(PAGE_REL);
  const r = render(code, {});
  a(CELLS.length === 12, 'B1 十二块清单长度 = 12（实 ' + CELLS.length + '）');
  CELLS.forEach(function (c, i) {
    a(r.html.indexOf(c[2]) >= 0, 'B' + (i + 2) + ' 块渲染：' + c[2]);
  });
  a(/先信谁：宿主 &gt; 另一来源/.test(r.html) && r.html.indexOf('host') < 0, 'B14 时辰块把权威顺序翻成中文上屏（hint 过 esc，> 上屏为 &gt;）');
  a(/对话/.test(r.html) && r.html.indexOf('chat') < 0, 'B15 门径块只念通道中文标签，不拼英文 id');
  a(/甲 → 乙/.test(r.html), 'B16 牵线块的行明细真的上屏');
  a(/第一卷/.test(r.html) && /第 1 轮/.test(r.html), 'B17 章回块的章名与轮次上屏');
  a(/近三轮 \+12/.test(r.html), 'B18 存档曲线块的读数原样念');
  a(/古典纪元/.test(r.html) && /汇流已触发：否/.test(r.html) && r.html.indexOf('classical-era') < 0, 'B19 纪元块的布尔念成「是/否」，不念 true/false，纪元名念中文');
  a(/条目 40 · 有名字 38 · 缺名 2/.test(r.html), 'B20 设置索引块的三个计数都在');
}
// ══════════════ C 缺口面（逐块拔掉） ══════════════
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
  a(!/引擎在场|还没有记下/.test(r0.html), 'C13 十二块全缺席时不许出现「在场但空」的空态句');
  const allEmpty = makeAll();
  allEmpty.worldClock = { view: function () { return { enabled: true, authorityOrder: [] }; } };
  const r1 = render(code, { all: allEmpty });
  a(/还没有记下任何时辰来源/.test(r1.html) && !/world-clock\.js/.test(r1.html),
    'C14 在场但空 ⇒ 空态句，且不点名文件（缺席与空态不同形）');
  const allOff = makeAll();
  allOff.portal = { view: function () { return { enabled: false, channels: [], channelLabel: {} }; } };
  const r2 = render(code, { all: allOff });
  a(/这一层被关掉/.test(r2.html), 'C15 enabled=false 说「被关掉」，不说「没有」');
  const allReject = makeAll();
  allReject.worldSingularity = { getSingularityState: function () { return { ok: false, refusal: 'owner-store-unavailable' }; } };
  const r3 = render(code, { all: allReject });
  a(/这一面没读到（其他）/.test(r3.html) && r3.html.indexOf('owner-store-unavailable') < 0, 'C16 纪元块的拒绍原因翻成中文念（不翻译成好消息、不念英文码）');
  const allThrow = makeAll();
  allThrow.costGuard = { view: function () { throw new Error('boom-cost'); } };
  const r4 = render(code, { all: allThrow });
  a(/boom-cost/.test(r4.html) && /不是没花过/.test(r4.html), 'C17 这一面抛错 ⇒ 念错误文本且仍说「不是没花过」');
}
// ══════════════ D 零写面 ══════════════
console.log('D 零写面');
{
  const code = read(PAGE_REL);
  let threw = false, calls = -1;
  try { calls = render(code, {}).transactCalls; } catch (e) { threw = true; }
  a(!threw && calls === 0, 'D1 page() 期间对 store.transact 的调用一次都没有（实 ' + calls + ' 次）');
  a(!/store\.transact/.test(code) && !/\.set\s*\(/.test(code), 'D2 页面源码里没有 transact / set 写口');
  a(!/createElement|appendChild|addEventListener/.test(code), 'D3 页面不建 DOM、不挂事件（零控件）');
}
// ══════════════ E 注入面 ══════════════
console.log('E 注入面');
{
  const code = read(PAGE_REL);
  const WA = loadPage(code);
  const html = WA.playerWorksPage.page({}, {});
  a(/页面未能加载/.test(html) && /这项功能暂不可用/.test(html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行 + 说这项功能暂不可用');
  a(!/<section>/.test(html), 'E2 降级时不半渲染（一块都不出）');
  a(WA.playerWorksPage.VERSION === '2.632.0', 'E3 页面自述版本 = 2.632.0');
  a(Array.isArray(WA.playerWorksPage.IDS) && WA.playerWorksPage.IDS.length === 12
    && Array.isArray(WA.playerWorksPage.FILES) && WA.playerWorksPage.FILES.length === 12,
    'E4 IDS/FILES 各 12 项（判据面的锚点清单不是手写的第二真源）');
}
// ══════════════ N 负控制（真源码破坏，两向） ══════════════
console.log('N 负控制');
{
  const code = read(PAGE_REL);
  function broken(from, to) {
    const n = code.split(from).length - 1;
    a(n === 1, 'N0 破坏锚点恰中 1 次：' + from.slice(0, 40));
    return code.split(from).join(to);
  }
  function brokenAll(from, to, min) {
    const n = code.split(from).length - 1;
    a(n >= min, 'N0 多点破坏锚点命中 ' + n + ' 次（期望 ≥ ' + min + '）：' + from.slice(0, 20));
    return code.split(from).join(to);
  }
  const b1 = brokenAll('这项功能暂不可用', '缺件', 12);
  a(critNamesAllWhenAbsent(code) === true, 'N1a 原版：缺席时点名十二台引擎 + 说这项功能暂不可用');
  a(critNamesAllWhenAbsent(b1) === false, 'N1b 破坏后：同款判据必须红');
  const rejLine = "if (v.ok !== true) return paint(ctx, cf.title, ctx.empty('这一面没读到（' + ctx.esc(cn(v.reason || v.refusal)) + '）—— 这条拒绝原因说的是「没读到」，不是没人牵线。'";
  const b2 = broken(rejLine, rejLine.replace('if (v.ok !== true)', 'if (false)'));
  a(critRejectCodeShown(code) === true, 'N2a 原版：拒绝原因原样念');
  a(critRejectCodeShown(b2) === false, 'N2b 破坏后：拒绝原因判据必须红');
  const b3 = broken("'<li><b>' + esc(String(t == null", "'<li><b>' + String(t == null");
  a(critEscActuallyUsed(code) === true, 'N3a 原版：行标题真的过 esc');
  a(critEscActuallyUsed(b3) === false, 'N3b 破坏后：转义判据必须红');
  const b4 = broken('还没有记下任何时辰来源。', '还没记下任何时辰来源。');
  a(critEmptyNotAbsent(code) === true, 'N4a 原版：在场但空 ⇒ 空态句且不点名文件');
  a(critEmptyNotAbsent(b4) === false, 'N4b 破坏后：空态判据必须红（缺席与空态不同形）');
  const b5 = broken("id: 'cost', ns: 'costGuard'", "id: 'costX', ns: 'costGuard'");
  const WA5 = loadPage(b5);
  a(WA5.playerWorksPage.IDS.indexOf('cost') < 0, 'N5 改块 id ⇒ IDS 立即跟变');
}
console.log('\nPLAYER-WORKS-V2632: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' : 'pass（') + PASS + (FAIL ? '' : ' 项）'));
process.exitCode = FAIL ? 1 : 0;
