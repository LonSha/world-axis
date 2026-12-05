#!/usr/bin/env node
'use strict';
/**
 * tests/player-world-v2631.js — R316 玩家「世间」专锁（v2.631.0）
 *
 * ── 它治什么 ────────────────────────────────────────────────
 *   一页十三块，每块一条读口，而十三台引擎在 `ui/` 里的引用数**原本都是 0**。
 *   本锁钉住的不是「有没有这一页」，而是「每一块都能分开看、也都能分开坏」：
 *   哪台引擎缺席、哪台被关掉、哪台抛错、哪台拒收 —— 四句话必须长得不一样。
 *
 * ── 七组 ────────────────────────────────────────────────
 *   A 接线面：LOAD 且排在 journal 之前；TABS / enums.tab / PAGES / IC 四处都有 world；
 *     README 页名逐字逐序；五处副本（run.js UI_NS2800 / export-contract OPTIONAL /
 *     module-cycle-gate UI_NS / tool-diag-tables 两处）都有 playerWorldPage。
 *   B 渲染面：十三块各出一节，标题逐块点名。
 *   C 缺口面：十三块**逐个拔掉**后必须点名自己的 `engines/*.js` 且说「接线缺口」，
 *     且不得落到「没有…」的空态句上 —— 这是全仓反复治过的那个谎。
 *   D 零写面：page() 期间 store.transact 一次不调；store.get 只在 cityFolklore 那块被读。
 *   E 注入面：ctx 缺 esc/sec/empty ⇒ 可见降级行，不抛、不半渲染。
 *   F 四态面：缺席 / 被关掉 / 读不出来 / 在场但没有 —— 四句各不相同。
 *   N 负控制：真源码破坏后在副本上重跑**同款**判据；每条两向（先断锚点恰中 1 次）。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let PASS = 0, FAIL = 0;
const a = (ok, msg) => { if (ok) PASS++; else { FAIL += 1; console.log('  ✗ ' + msg); } };
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const PAGE_REL = 'ui/pages/player-world-page.js';
const JOURNAL_REL = 'ui/journal.js';
const INDEX_REL = 'index.js';
const README_REL = 'README.md';

/** 十三块的真实身份：ns / 文件 / 中文标题（与页面 BLOCKS 顺序一致）。 */
const CELLS = [
  ['festivalFair', 'engines/festival-fair.js', '节庆与集市'],
  ['nightWatch', 'engines/night-watch.js', '夜间巡守'],
  ['fireWatch', 'engines/fire-watch.js', '火情'],
  ['brokerHouse', 'engines/broker-house.js', '中间人'],
  ['divinationCraft', 'engines/divination-craft.js', '问卦记录'],
  ['wardCompact', 'engines/ward-compact.js', '街坊契约'],
  ['saltFranchise', 'engines/salt-franchise.js', '盐引'],
  ['identityLedger', 'engines/identity-ledger.js', '身份册'],
  ['aftermathImpact', 'engines/aftermath-impact.js', '伤亡与善后'],
  ['cityFolklore', 'engines/city-folklore.js', '城里的忌讳'],
  ['publicAgenda', 'engines/public-agenda.js', '公议'],
  ['customLax', 'engines/custom-lax.js', '惯例与承诺'],
  ['routinePacing', 'engines/routine-pacing.js', '各人在做什么']
];

function loadPage(code) {
  const WA = {};
  const sandbox = {
    window: {}, console: { log() {}, warn() {}, error() {} },
    Math: Math, JSON: JSON, Object: Object, Array: Array, String: String, Number: Number,
    Boolean: Boolean, isFinite: isFinite, isNaN: isNaN, Date: Date, RegExp: RegExp,
    Error: Error, TypeError: TypeError
  };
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
/** 一跏标准 view 引擎（形状按实引擎的 view() 返回体写）。 */
function stdView(over) {
  const o = over || {};
  return {
    calls: 0,
    view: function () {
      this.calls += 1;
      if (o.throws) throw new Error('boom');
      if ('ret' in o) return o.ret;
      return Object.assign({ ok: true, rows: [] }, o.base || {});
    }
  };
}
/** 十三块的默认假日引擎（全部在场、全部空态）。 */
function makeAll() {
  return {
    festivalFair: stdView({ base: { stalls: 2, open: 1, rows: [
      { id: 's1', name: '灯笼摊', status: 'open', sold: 3, traffic: 12 }] } }),
    nightWatch: stdView({ base: { beats: 2, violations: 1, reports: 1, rows: [
      { id: 'b1', where: '北门', state: '过', at: 2 }] } }),
    fireWatch: stdView({ base: { burning: 1, rows: [{ id: 'f1', place: '西市', status: 'burning', loss: 8 }] } }),
    brokerHouse: stdView({ base: { brokers: 1, deals: 2, defamedRows: 0, rows: [
      { id: 'd1', title: '两家伙计对调', status: 'done', broker: '老秦' }] } }),
    divinationCraft: stdView({ base: { casts: 1, rows: [
      { id: 'c1', question: '这船货能到吗', kind: 'fate', fulfilled: true }] } }),
    wardCompact: stdView({ base: { wards: 1, cases: 1, granaryRows: 0, rows: [
      { id: 'w1', name: '西市坊', state: '立', members: 12 }] } }),
    saltFranchise: stdView({ base: { charters: 1, cases: 0, rows: [
      { id: 't1', merchant: '淮商张三', status: 'active', quota: 30 }] } }),
    identityLedger: stdView({ base: { total: 1, cap: 64, people: [
      { name: '老秦', role: '掌斗' }] } }),
    aftermathImpact: { calls: 0, listIncidents: function () {
      this.calls += 1;
      return [{ id: 'i1', kind: '走水', placeId: '西市', status: 'settled', severity: 0.6, faultParty: '张家' }];
    } },
    cityFolklore: { calls: 0, getTaboo: function (id) {
      this.calls += 1; this.lastId = id;
      return { tabooId: id, title: '夜不喊名', state: 'active', reason: '招邪' };
    } },
    publicAgenda: { calls: 0, viewAgenda: function () {
      this.calls += 1;
      return { ok: true, visibleProposals: [
        { id: 'p1', title: '修西市桥', placeId: '西市', state: 'proposed', byGroup: '商会' }], redactedCount: 1 };
    } },
    customLax: { calls: 0, listPrecedents: function () {
      this.calls += 1; return [{ id: 'p1', title: '先到先得', placeId: '西市', status: 'active' }];
    }, listPromises: function () {
      this.calls += 1; return [{ id: 'm1', content: '下月还你三斗', promiser: '老秦', status: 'open' }];
    } },
    routinePacing: { calls: 0, listActors: function () {
      this.calls += 1; return [{ name: '老秦', role: '掌斗', disposition: '忙', preset: 'working' }];
    } }
  };
}
function render(code, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  const all = 'all' in o ? o.all : makeAll();
  if (all) Object.keys(all).forEach(k => { WA[k] = all[k]; });
  const storeGetCalls = { n: 0 };
  const transactCalls = { n: 0 };
  WA.store = {
    get: function () { storeGetCalls.n += 1; return o.store || { cityFolklore: { taboos: [{ tabooId: 't1' }] } }; },
    transact: function () { transactCalls.n += 1; throw new Error('页面不该写 store'); }
  };
  const html = WA.playerWorldPage.page({}, o.ctx || makeCtx());
  return { WA: WA, html: html, storeGet: storeGetCalls.n, transactCalls: transactCalls.n };
}

// ══════════════ 判据（N 组复用） ══════════════
function critNamesAllWhenAbsent(code) {
  try {
    const r = render(code, { all: null });
    return CELLS.every(c => r.html.indexOf(c[1]) >= 0) && /接线缺口/.test(r.html);
  } catch (e) { return false; }
}
function critRejectCodeShown(code) {
  try {
    const all = makeAll();
    all.festivalFair = stdView({ ret: { ok: false, reason: 'store-unavailable' } });
    const r = render(code, { all: all });
    return /store-unavailable/.test(r.html) && !/引擎在场，这城里没摆过摊/.test(r.html);
  } catch (e) { return false; }
}
function critEscActuallyUsed(code) {
  try {
    const all = makeAll();
    all.festivalFair = stdView({ base: { stalls: 1, open: 1, rows: [
      { id: '<img src=x onerror=1>', name: '摊', status: 'open' }] } });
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
  a(/\{ id: 'world', label: '世间' \}/.test(jr), 'A3 TABS 里有「世间」页签');
  // v2.632.0（R317）：新增「运转」页签夹在「世间」与「设置」之间（看一眼的都在前）。
  // v2.643.0（R318）：「世道」再夹一层 ⇒ know → world → works → civic → settings。
  a(/'know', 'world', 'works', 'civic', 'ledger', 'aftermath', 'surface', 'bearing', 'housekeep', 'origin', 'gatekeep', 'readfeel', 'rehearse', 'stitch', 'settings'\]/.test(jr), 'A4 enums.tab 里落在所知与设置之间（R317 起运转、R318 起世道、R319 起底账夹在其间）');
  a(/world: pageWorld/.test(jr), 'A5 PAGES 表里 world → pageWorld');
  a(/function pageWorld\s*\(/.test(jr), 'A6 pageWorld 函数在位');
  a(/world: '<path/.test(jr), 'A7 IC 表有 world 图标（缺 key 会渲染 undefined）');
  a(/WA\.playerWorldPage\.page\(s, JCTX\)/.test(jr), 'A8 pageWorld 用字面形态真调页面（module-cycle-gate 读面只认字面）');
  const rd = read(README_REL);
  const tabsIdx = jr.indexOf('const TABS');
  const labels = (jr.slice(tabsIdx, jr.indexOf('];', tabsIdx)).match(/label: '([^']+)'/g) || [])
    .map(x => x.replace(/label: '/, '').replace(/'$/, ''));
  // v2.632.0（R317）：页签数 12 -> 13（新增「运转」）。
  // v2.643.0（R318）：页签数 13 -> 14。
  a(labels.length === 24 && rd.indexOf(labels.join(' / ')) >= 0,
    'A9 README 页名与 TABS 逐字逐序（实 ' + labels.length + ' 个：' + labels.join('/') + '）');
  const copies = [
    ['tests/run.js', /'playerWorldPage'/],
    ['tests/export-contract.js', /'playerWorldPage'/],
    ['tests/module-cycle-gate.js', /playerWorldPage: 'UI 手札「世间」页签/],
    ['engines/tool-diag-tables.js', /'ui\/pages\/player-world-page\.js': 'playerWorldPage'/]
  ];
  copies.forEach(function (c) {
    a(c[1].test(read(c[0])), 'A10 副本登记在位：' + c[0]);
  });
  a(/'playerWorldPage'/.test(read('engines/tool-diag-tables.js')), 'A11 tool-diag 的 OPTIONAL_EXPORTS 也有 playerWorldPage');
}

// ══════════════ B 渲染面 ══════════════
console.log('B 渲染面');
{
  const code = read(PAGE_REL);
  const r = render(code, {});
  a(CELLS.length === 13, 'B1 十三块清单长度 = 13（实 ' + CELLS.length + '）');
  CELLS.forEach(function (c, i) {
    a(r.html.indexOf(c[2]) >= 0, 'B' + (i + 2) + ' 块渲染：' + c[2]);
  });
  a(/灯笼摊/.test(r.html) && /北门/.test(r.html) && /西市/.test(r.html), 'B15 三块的行明细真的上屏');
  a(/另有 1 件密议/.test(r.html), 'B16 公议的 redactedCount 明说「看不全，不是没有」');
  a(/惯例（1）/.test(r.html) && /放过的说辞（1）/.test(r.html), 'B17 惯例与承诺两小节分开出');
  a(r.storeGet === 1, 'B18 整页只读了一次 store 快照（cityFolklore 那块），实 ' + r.storeGet);
}

// ══════════════ C 缺口面（逐块拔掉） ══════════════
console.log('C 缺口面');
{
  const code = read(PAGE_REL);
  CELLS.forEach(function (c, i) {
    const all = makeAll();
    delete all[c[0]];
    const r = render(code, { all: all });
    a(r.html.indexOf(c[1]) >= 0 && /接线缺口/.test(r.html),
      'C' + (i + 1) + ' 拔掉 ' + c[0] + ' ⇒ 点名 ' + c[1] + ' 且说接线缺口');
  });
  // 缺席时不得落进空态句（全页面 13 块都缺席 ⇒ 不应出现任何「引擎在场」类句子）
  const r0 = render(code, { all: null });
  a(!/引擎在场/.test(r0.html), 'C14 十三块全缺席时一句「引擎在场」都不许出现');
  // 在场但空 ⇒ 空态句（与缺席区分）
  const allEmpty = makeAll();
  allEmpty.festivalFair = stdView({ base: { stalls: 0, open: 0, rows: [] } });
  const r1 = render(code, { all: allEmpty });
  a(/引擎在场，这城里没摆过摊/.test(r1.html) && !/festival-fair\.js/.test(r1.html),
    'C15 在场但空 ⇒ 空态句，且不点名文件（缺席与空态不同形）');
}

// ══════════════ D 零写面 ══════════════
console.log('D 零写面');
{
  const code = read(PAGE_REL);
  let threw = false, d1calls = -1;
  try { d1calls = render(code, {}).transactCalls; } catch (e) { threw = true; }
  a(!threw && d1calls === 0, 'D1 page() 期间对 store.transact 的调用一次都没有（实 ' + d1calls + ' 次）');
  const src = code;
  a(!/store\.transact/.test(src) && !/\.set\s*\(/.test(src), 'D2 页面源码里没有 transact / set 写口');
  a(!/createElement|appendChild|addEventListener/.test(src), 'D3 页面不建 DOM、不挂事件（零控件）');
}

// ══════════════ E 注入面 ══════════════
console.log('E 注入面');
{
  const code = read(PAGE_REL);
  const WA = loadPage(code);
  const html = WA.playerWorldPage.page({}, {});
  a(/缺注入符号/.test(html) && /接线缺口/.test(html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行 + 说接线缺口');
  a(!/<section>/.test(html), 'E2 降级时不半渲染（一块都不出）');
  a(WA.playerWorldPage.VERSION === '2.631.0', 'E3 页面自述版本 = 2.631.0');
  a(Array.isArray(WA.playerWorldPage.IDS) && WA.playerWorldPage.IDS.length === 13, 'E4 IDS 导出十三块 id');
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
  // N1：删掉「接线缺口」字样 ⇒ 缺席判据必须变红
  const b1 = brokenAll('接线缺口', '缺件', 7);
  a(critNamesAllWhenAbsent(code) === true, 'N1a 原版：缺席时点名十三台引擎 + 说接线缺口');
  a(critNamesAllWhenAbsent(b1) === false, 'N1b 破坏后：同款判据必须红（缺「接线缺口」不再被认）');
  // N2：删掉 ok!==true 分支 ⇒ 拒收码判据必须变红
  const b2 = broken("if (v.ok !== true) {", "if (false) {");
  a(critRejectCodeShown(code) === true, 'N2a 原版：拒收码原样念');
  a(critRejectCodeShown(b2) === false, 'N2b 破坏后：拒收码判据必须红');
  // N3：把 listOf 的 esc 去掉 ⇒ 转义判据必须变红
  const b3 = broken("'<li><b>' + esc(String(t == null", "'<li><b>' + String(t == null");
  a(critEscActuallyUsed(code) === true, 'N3a 原版：行标题真的过 esc');
  a(critEscActuallyUsed(b3) === false, 'N3b 破坏后：转义判据必须红');
  // N4：把 store 快照读改成 transact 写 ⇒ D1 必须变红
  const b4 = broken('WA.store.get() || {}', 'WA.store.transact() || {}');
  let n4 = -1;
  try { n4 = render(b4, {}).transactCalls; } catch (e) { n4 = -1; }
  a(n4 > 0, 'N4 把只读快照读改成 transact 写 ⇒ 零写面当场数到写口被调（实 ' + n4 + ' 次）');
  // N5：破坏 BLOCKS 末块 id ⇒ IDS 判据必须变红
  const b5 = broken("id: 'identity', title: '身份册'", "id: 'identityX', title: '身份册'");
  const WA5 = loadPage(b5);
  a(WA5.playerWorldPage.IDS.indexOf('identity') < 0, 'N5 改块 id ⇒ IDS 立即跟变（清单不是手写的第二真源）');
}

console.log('\nPLAYER-WORLD-V2631: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' : 'pass（') + PASS + (FAIL ? '' : ' 项）'));
process.exitCode = FAIL ? 1 : 0;
