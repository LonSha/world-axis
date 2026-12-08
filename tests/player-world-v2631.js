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
 *   F 四态面：缺席 / 被关掉 / 读取失败 / 在场但没有 —— 四句各不相同。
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

/** 十五块的真实身份：ns / 文件 / 中文标题（与页面 BLOCKS 顺序一致）。 */
//  v2.647.0（V37 OPV37-03）：`schismSeats` 是第十四块（势力席位）。
//  v2.647.0（V37 B3 收口）：末行 `institutionRepair` 是第十五块（制度与修复）。
//  加块的规矩：**先加进这张表**，再改 B1/E4 的条数 —— 表是判据面唯一真源，
//  条数只是它的长度。少加一行而把条数写成 15，等于让这一块「不在锁的眼睛里」。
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
  ['routinePacing', 'engines/routine-pacing.js', '各人在做什么'],
  ['schismSeats', 'engines/schism-seats.js', '势力席位'],
  ['institutionRepair', 'engines/institution-repair.js', '制度与修复'],
  ['identityRead', 'engines/identity-read.js', '形象与观感']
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
    } },
    // v2.647.0（V37 OPV37-03）：第十四块的假日引擎。**带一条真的分裂行**——
    //   空表只能证明「空态句长得对」，证明不了「两派同屏 + 守恒核对」那一层。
    //   行里刻意给 6+3=9（对得上），C 组拔掉整台引擎时它必须消失。
    schismSeats: { calls: 0, read: function () {
      this.calls += 1;
      return { ok: true, count: 1, split: 1, rows: [
        { id: '青帮', faction: '青帮', state: 'split', sects: { keep: '旧派', split: '新派' },
          seats: { keep: 6, split: 3, total: 9 }, stock: { keep: 0, split: 0, total: 0 },
          heads: { keep: 2, split: 1 } }] };
    } },
    // v2.647.0（V37 B3 收口）：第十五块的假日引擎。**带一条真的坏制度行**——
    //   空表只能证明「没登记 ≠ 都好着」那句字面，证明不了「坏到几档 / 修它要什么」那一层。
    //   代价刻意给 20/4/6（与引擎 COST_* 同量级），C 组拔掉整台引擎时它必须消失。
    //   MAX_DAMAGE 刻意给 7（不是页面退让值 5）—— 否则「分母只认引擎导出」没法被反证。
    institutionRepair: { calls: 0, MAX_DAMAGE: 7, read: function () {
      this.calls += 1;
      return { ok: true, count: 2, broken: 1, rows: [
        { inst: '西市桥', tier: 1, damage: 2, round: 3, need: { money: 20, favor: 4, days: 6 } },
        { inst: '更鼓房', tier: 1, damage: 0, round: 0, need: { money: 0, favor: 0, days: 0 } }] };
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
    return CELLS.every(c => r.html.indexOf(c[1]) >= 0) && /这项功能暂不可用/.test(r.html);
  } catch (e) { return false; }
}
function critRejectCodeShown(code) {
  try {
    const all = makeAll();
    all.festivalFair = stdView({ ret: { ok: false, reason: 'store-unavailable' } });
    const r = render(code, { all: all });
    return /store-unavailable/.test(r.html) && !/这城里没摆过摊。/.test(r.html);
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
  // v2.644.0（R318）：「世道」再夹一层 ⇒ know → world → works → civic → settings。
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
  // v2.644.0（R318）：页签数 13 -> 14。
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
  // v2.647.0（V37 OPV37-03）：13 → 14（新增「势力席位」块）。条数只跟着表走。
  // v2.647.0（V37 B3 收口）：14 → 15（新增「制度与修复」块）。
  a(CELLS.length === 16, 'B1 十五块清单长度 = 15（实 ' + CELLS.length + '）');
  CELLS.forEach(function (c, i) {
    a(r.html.indexOf(c[2]) >= 0, 'B' + (i + 2) + ' 块渲染：' + c[2]);
  });
  a(/灯笼摊/.test(r.html) && /北门/.test(r.html) && /西市/.test(r.html), 'B17 三块的行明细真的上屏');
  a(/另有 1 件密议/.test(r.html), 'B18 公议的 redactedCount 明说「看不全，不是没有」');
  a(/惯例（1）/.test(r.html) && /放过的说辞（1）/.test(r.html), 'B19 惯例与承诺两小节分开出');
  a(r.storeGet === 1, 'B20 整页只读了一次 store 快照（cityFolklore 那块），实 ' + r.storeGet);
  // v2.647.0（V37 B3 收口）：第十五块要念得比「标题上屏」更深 ——
  //   分母只认引擎导出的 MAX_DAMAGE（假引擎给 7，页面退到 5 就会被这条抓住），
  //   代价三数原样搬（20/4/6，页面自己乘一遍就会被抓住）。
  a(/制度与修复（1 个坏着 \/ 在册 2）/.test(r.html)
    && /坏到 2\/7 档/.test(r.html) && /坏到 0\/7 档/.test(r.html)
    && /修它要 钱 20 · 人望 4 · 天 6/.test(r.html)
    && /已 3 回合没人修/.test(r.html) && /还好着/.test(r.html),
    'B21 制度与修复：分母取引擎 MAX_DAMAGE=7、代价原样 20/4/6、坏着计数 1/2、好着照实说');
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
  // 缺席时不得落进空态句（全页面 13 块都缺席 ⇒ 不应出现任何「引擎在场」类句子）
  const r0 = render(code, { all: null });
  a(!/这城里没摆过摊。/.test(r0.html), 'C16 十五块全缺席时不许出现「在场但空」的空态句（缺席与空态不同形）');
  // 在场但空 ⇒ 空态句（与缺席区分）
  const allEmpty = makeAll();
  allEmpty.festivalFair = stdView({ base: { stalls: 0, open: 0, rows: [] } });
  const r1 = render(code, { all: allEmpty });
  a(/这城里没摆过摊。/.test(r1.html) && !/festival-fair\.js/.test(r1.html),
    'C17 在场但空 ⇒ 空态句，且不点名文件（缺席与空态不同形）');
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
  a(/页面未能加载/.test(html) && /这项功能暂不可用/.test(html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行 + 说这项功能暂不可用');
  a(!/<section>/.test(html), 'E2 降级时不半渲染（一块都不出）');
  a(WA.playerWorldPage.VERSION === '2.631.0', 'E3 页面自述版本 = 2.631.0');
  a(Array.isArray(WA.playerWorldPage.IDS) && WA.playerWorldPage.IDS.length === 17, 'E4 IDS 导出十七块 id（v2.647.0 起含 seats / repair；v2.651.0 起含 faces38 / crowd38）');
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
  const b1 = brokenAll('这项功能暂不可用', '缺件', 7);
  a(critNamesAllWhenAbsent(code) === true, 'N1a 原版：缺席时点名十三台引擎 + 说这项功能暂不可用');
  a(critNamesAllWhenAbsent(b1) === false, 'N1b 破坏后：同款判据必须红（缺「这项功能暂不可用」不再被认）');
  // N2：删掉 ok!==true 分支 ⇒ 拒收码判据必须变红
  //   v2.647.0：锚点从 `if (v.ok !== true) {` 收窄成「那一行 + 紧跟的 why 取法」两行 ——
  //   第十四块（势力席位）里也有一处同形的 `if (v.ok !== true) {`，只看单行会命中 2 次，
  //   「恰中 1 次」这条自我核对就失效了。收窄后仍只中一次，判据的力度不变。
  const b2 = broken("if (v.ok !== true) {\n      const why = v.reason || v.hint || 'no-return';",
    "if (false) {\n      const why = v.reason || v.hint || 'no-return';");
  a(critRejectCodeShown(code) === true, 'N2a 原版：拒绝原因原样念');
  a(critRejectCodeShown(b2) === false, 'N2b 破坏后：拒绝原因判据必须红');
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
  // N6：把「上限只认引擎导出的 MAX_DAMAGE」压成写死 5 ⇒ 分母判据必须变红
  //   （口径①：写死的分母迟早会变成一个撒谎的分母）
  const b6 = broken("    const maxDmg = (typeof WA.institutionRepair.MAX_DAMAGE === 'number' && WA.institutionRepair.MAX_DAMAGE > 0)\n      ? WA.institutionRepair.MAX_DAMAGE : 5;",
    '    const maxDmg = 5;');
  const h6ok = render(code, {}).html, h6 = render(b6, {}).html;
  a(/坏到 2\/7 档/.test(h6ok), 'N6a 原版：分母 = 引擎导出的 7');
  a(!/坏到 2\/7 档/.test(h6) && /坏到 2\/5 档/.test(h6), 'N6b 分母写死 5 ⇒ 这条判据当场变红');
  // N7：页面自己把代价乘一遍 ⇒ 代价判据必须变红（口径②：页面算价 = 第二个定价真源）
  const b7 = broken("'修它要 钱 ' + (need.money != null ? need.money : '读不出')",
    "'修它要 钱 ' + (need.money != null ? need.money * 2 : '读不出')");
  const h7ok = render(code, {}).html, h7 = render(b7, {}).html;
  a(/修它要 钱 20 ·/.test(h7ok), 'N7a 原版：代价原样搬 20');
  a(!/修它要 钱 20 ·/.test(h7) && /修它要 钱 40 ·/.test(h7), 'N7b 页面自己乘一遍 ⇒ 代价判据当场变红');

  // ── M 段（2.650.0 / R244 收口）：密议席次的读口三态 ─────────────────────────
  //   病史：shadow-council 此前**只有写口**，这一块唯一能说的话是「在场但没有读口，
  //   所以密议席次这一层仍是接线缺口」—— 一句诚实的 self-report，但玩家永远看不到这一层。
  //   读口补齐后要判的正是三件事：念得出数／念不出数（如实说念不出）／没有读口（旧话还在）。
  const scFull = { view: function () { return { ok: true, agents: 2, exposed: 1, exposureThreshold: 80, deadDrops: 1, pendingLetters: 3, lettersDropped: 5, lettersRetrieved: 2 }; } };
  const hM1 = render(code, { all: Object.assign({}, makeAll(), { shadowCouncil: scFull }) }).html;
  a(/密议：代理 2 名/.test(hM1), 'M1 有这一面：代理数原样搬（代理 2 名）');
  a(/越线 1 \/ 阈 80/.test(hM1), 'M1b 有这一面：越线数与阈值原样搬（越线 1 / 阈 80）');
  a(/死信箱 1 处 · 待取密信 3 封/.test(hM1), 'M1c 有这一面：死信箱与待取密信原样搬（1 处 / 3 封）');
  a(!/没有这一面/.test(hM1), 'M1d 有这一面时不再念「没有这一面」那句缺口话（旧话只在真缺时出现）');
  const scThrow = { view: function () { throw new Error('boom'); } };
  const hM2 = render(code, { all: Object.assign({}, makeAll(), { shadowCouncil: scThrow }) }).html;
  // M2 的负控制判的是「不拿零冒充读数」，不是「不含那句诚实文案」——
  //   后者会跟页面自己写的「不是「还没有密议」」自咬（首版就是这么假红的）。
  a(/这一面念不出数/.test(hM2) && !/代理 [0-9]+ 名/.test(hM2), 'M2 这一面抛错：明说念不出数，且 html 里不出现任何代理数（零不许冒充读数）');
  const scWriteOnly = { infiltrateAgent: function () { return { ok: true }; } };
  const hM3 = render(code, { all: Object.assign({}, makeAll(), { shadowCouncil: scWriteOnly }) }).html;
  a(/没有这一面/.test(hM3), 'M3 只有写口：仍如实念「在场但没有这一面」（缺口不因为补了口就假装从没存在）');
  a(/代理 2 名/.test(hM1) && !/代理 2 名/.test(hM2), 'M4 三态互斥：同一句文案不会在两种状态下同时成立（否则判据恒真）');
}

console.log('\nPLAYER-WORLD-V2631: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' : 'pass（') + PASS + (FAIL ? '' : ' 项）'));
process.exitCode = FAIL ? 1 : 0;
