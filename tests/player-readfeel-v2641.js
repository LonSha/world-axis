#!/usr/bin/env node
'use strict';
/**
 * tests/player-readfeel-v2641.js — R326 玩家「读感」专锁（v2.641.0）
 *
 * 钉六件事：
 *  ① 八块逐个拔掉都点名 engines/*.js 并说「接线缺口」；
 *  ② 八台**全是 getSettings()** ⇒ 开关分支恰 8 处、`getSettings()` 恰 8 处、`.settings()` 0 处；
 *  ③ **七台默认关（DEF.enabled=false）**：enabled=false 时页面念「当前是关着的」，
 *     并补「这台默认就关」；archiveHide 默认开，它被关时**不得**补那句 —— 两种关必须可分辨；
 *  ④ **全页 HTML 不出现「此项已关闭」**（措辞即判据：默认关不能诬告成「你关的」）；
 *  ⑤ faults 八台都有 ⇒ 按「码 × 次数」摊开、不求和；lastAt 一律**不渲染**；
 *  ⑥ 零写：不碰 score / note / compose / plan / hide 这些写口。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const PAGE_REL = 'ui/pages/player-readfeel-page.js';
const JOURNAL_REL = 'ui/journal.js';
const INDEX_REL = 'index.js';
const README_REL = 'README.md';
let PASS = 0, FAIL = 0;
function a(cond, msg) { if (cond) { PASS++; } else { FAIL++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function loadPage(code) {
  const WA = {};
  const sandbox = { console: console, window: { WorldAxis: WA }, WorldAxis: WA };
  sandbox.globalThis = sandbox;
  vm.runInContext(code, vm.createContext(sandbox), { filename: PAGE_REL, timeout: 5000 });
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
function segOf(html, title) {
  const i = html.indexOf('<h3>' + title + '</h3>');
  if (i < 0) return '';
  const j = html.indexOf('<section>', i + 1);
  return j < 0 ? html.slice(i) : html.slice(i, j);
}
function bodyOf(seg) { return seg.slice(seg.indexOf('</h3>') + 5); }
/** 八台假引擎：全部 getSettings；enabled 默认按真引擎（七台 false、archive true）。 */
function makeAll(openAll) {
  const on = !!openAll;
  function sw() { return { enabled: on }; }
  return {
    readerAttention: { getSettings: sw, stat: function () { return { scored: 3, refused: 1, evicted: 0, lastBand: 'mid', lastAt: 0, faults: { 'no-load': 2, 'bad-pos': 1 } }; } },
    readerConfusion: { getSettings: sw, stat: function () { return { switched: 2, dup: 1, refused: 0, evicted: 1, probes: 5, lastBand: 'light', lastAt: 0, faults: {} }; } },
    recallCue: { getSettings: sw, stat: function () { return { composed: 4, refused: 0, uncovered: 1, dropped: 2, lastCount: 3, lastAt: 0, faults: {} }; } },
    rewardLag: { getSettings: sw, stat: function () { return { noted: 6, dup: 0, refused: 1, evicted: 0, probes: 4, lastBand: 'heavy', lastAt: 0, faults: {} }; } },
    threadVisibility: { getSettings: sw, stat: function () { return { scored: 5, refused: 0, evicted: 0, probes: 3, lastGrade: 'B', lastAt: 0, faults: {} }; } },
    jargonDebt: { getSettings: sw, stat: function () { return { noted: 7, dup: 1, refused: 0, evicted: 1, queries: 2, lastDebt: 4, lastAt: 0, faults: {} }; } },
    directorPlanLog: { getSettings: sw, stat: function () { return { noted: 9, dup: 0, refused: 0, evicted: 2, readFloors: 6, lastReason: '', lastAt: 0, faults: {} }; } },
    archiveHide: { getSettings: sw, stat: function () { return { plans: 5, hideable: 3, kept: 2, blocked: 1, lastReason: '', faults: {} }; } }
  };
}
const CELLS = [
  ['readerAttention', 'engines/reader-attention.js', '注意力', true],
  ['readerConfusion', 'engines/reader-confusion.js', '读岔', true],
  ['recallCue', 'engines/recall-cue.js', '召回提示', true],
  ['rewardLag', 'engines/reward-lag.js', '奖励延迟', true],
  ['threadVisibility', 'engines/thread-visibility.js', '线头可见度', true],
  ['jargonDebt', 'engines/jargon-debt.js', '行话欠账', true],
  ['directorPlanLog', 'engines/director-plan-log.js', '导演日志', true],
  ['archiveHide', 'engines/archive-hide.js', '旧档收纳', false]
];
function render(code, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  const all = 'all' in o ? o.all : makeAll(true);
  if (all) Object.keys(all).forEach(function (k) { WA[k] = all[k]; });
  const calls = { n: 0 };
  WA.store = { get: function () { return {}; }, transact: function () { calls.n += 1; throw new Error('no-write'); } };
  return { WA: WA, html: WA.playerReadfeelPage.page({}, o.ctx || makeCtx()), transactCalls: calls.n };
}
function critNamesAllWhenAbsent(code) {
  try {
    const r = render(code, { all: null });
    return CELLS.every(function (c) { return r.html.indexOf(c[1]) >= 0; }) && /这项功能暂不可用/.test(r.html)
      && CELLS.every(function (c) { return r.html.indexOf(c[2]) >= 0; });
  } catch (e) { return false; }
}
/** 默认关语义：八台都关时，七台带「默认就关」，archiveHide 不带；且全页无「此项已关闭」。 */
function critDefaultOffDistinct(code) {
  try {
    const r = render(code, { all: makeAll(false) });
    let ok = true;
    CELLS.forEach(function (c) {
      const body = bodyOf(segOf(r.html, c[2]));
      if (!/当前是关着的/.test(body)) ok = false;
      const hasDef = /这台默认就关/.test(body);
      if (c[3] && !hasDef) ok = false;
      if (!c[3] && hasDef) ok = false;
    });
    if (/此项已关闭/.test(r.html)) ok = false;
    return ok;
  } catch (e) { return false; }
}
/** 开着时八块都念账，且不出现「当前是关着的」。 */
function critOpenAll(code) {
  try {
    const r = render(code, { all: makeAll(true) });
    return /算过 3/.test(r.html) && /计划过 5/.test(r.html) && !/当前是关着的/.test(r.html);
  } catch (e) { return false; }
}
function critFaultsSpread(code) {
  try {
    const r = render(code, { all: makeAll(true) });
    const seg = segOf(r.html, '注意力');
    return seg.indexOf('no-load × 2') >= 0 && seg.indexOf('bad-pos × 1') >= 0 && seg.indexOf('× 3') < 0;
  } catch (e) { return false; }
}
/** lastAt 时间戳一律不渲染（0 不许说成「刚刚」）。 */
function critNoTimestamp(code) {
  try {
    const all = makeAll(true);
    all.readerAttention.stat = function () { return { scored: 1, refused: 0, evicted: 0, lastBand: 'mid', lastAt: 1700000000000, faults: {} }; };
    const r = render(code, { all: all });
    return r.html.indexOf('1700000000000') < 0 && /最近档位 mid/.test(r.html);
  } catch (e) { return false; }
}
function critEscActuallyUsed(code) {
  try {
    const all = makeAll(true);
    all.readerAttention.stat = function () { return { scored: 1, refused: 0, evicted: 0, lastBand: '<img src=x>', lastAt: 0, faults: {} }; };
    const r = render(code, { all: all });
    return /&lt;img src=x&gt;/.test(r.html) && r.html.indexOf('<img src=x>') < 0;
  } catch (e) { return false; }
}
// ===== A 接线面 =====
console.log('A 接线面');
{
  const idx = read(INDEX_REL);
  const posPage = idx.indexOf("'ui/pages/player-readfeel-page.js'");
  const posJournal = idx.indexOf("'ui/journal.js'");
  a(posPage > 0 && posJournal > 0 && posPage < posJournal, 'A1 页面在 index.js LOAD 里且排在 ui/journal.js 之前');
  const jr = read(JOURNAL_REL);
  a(/\{ id: 'readfeel', label: '读感' \}/.test(jr), 'A2 TABS 里有「读感」页签');
  a(/'origin', 'gatekeep', 'readfeel', 'rehearse', 'stitch', 'settings'\]/.test(jr), 'A3 enums.tab 里落在把关与设置之间（闭合集合）');
  a(/readfeel: pageReadfeel/.test(jr) && /function pageReadfeel\s*\(/.test(jr), 'A4 PAGES + 函数在位');
  a(/readfeel: '<path/.test(jr), 'A5 IC 表有 readfeel 图标');
  a(/WA\.playerReadfeelPage\.page\(s, JCTX\)/.test(jr), 'A6 字面形态真调页面');
  const rd = read(README_REL);
  const ti = jr.indexOf('const TABS');
  const labels = (jr.slice(ti, jr.indexOf('];', ti)).match(/label: '([^']+)'/g) || [])
    .map(function (x) { return x.replace(/label: '/, '').replace(/'$/, ''); });
  a(labels.length === 24 && rd.indexOf(labels.join(' / ')) >= 0, 'A7 README 页名与 TABS 逐字逐序（实 ' + labels.length + '）');
  [['tests/run.js', /'playerReadfeelPage'/], ['tests/export-contract.js', /'playerReadfeelPage'/],
    ['tests/module-cycle-gate.js', /playerReadfeelPage: /],
    ['engines/tool-diag-tables.js', /'ui\/pages\/player-readfeel-page\.js': 'playerReadfeelPage'/]]
    .forEach(function (c) { a(c[1].test(read(c[0])), 'A8 副本登记在位：' + c[0]); });
}
// ===== B 渲染面 =====
console.log('B 渲染面');
{
  const code = read(PAGE_REL);
  const r = render(code, {});
  a(CELLS.length === 8, 'B1 八块清单长度 = 8');
  CELLS.forEach(function (c, i) { a(r.html.indexOf(c[2]) >= 0, 'B' + (i + 2) + ' 块渲染：' + c[2]); });
  a(/算过 3/.test(r.html) && /最近档位 mid/.test(r.html), 'B10 注意力：算过与最近档位分开念');
  a(/改过口 2/.test(r.html) && /探过 5/.test(r.html), 'B11 读岔：改口与探过分开念');
  a(/拼过 4/.test(r.html) && /没盖到 1/.test(r.html), 'B12 召回：拼过与没盖到分开念');
  a(/记过 6/.test(r.html) && /最近档位 heavy/.test(r.html), 'B13 奖励延迟：记过与档位分开念');
  a(/最近等级 B/.test(r.html), 'B14 线头：最近等级是标量快照（不是计数）');
  a(/最近欠账 4/.test(r.html), 'B15 行话：最近欠账是标量快照');
  a(/读过楼层 6/.test(r.html), 'B16 导演日志：读过楼层单独念');
  a(/计划过 5/.test(r.html) && /能藏 3/.test(r.html), 'B17 旧档：计划过与能藏分开念');
  a(critFaultsSpread(code) === true, 'B18 faults 按「码 × 次数」摊开（no-load × 2；bad-pos × 1，不求和）');
  a(critNoTimestamp(code) === true, 'B19 lastAt 时间戳一律不渲染（0 不许说成「刚刚」）');
}
// ===== C 缺口与关断面 =====
console.log('C 缺口面');
{
  const code = read(PAGE_REL);
  CELLS.forEach(function (c, i) {
    const all = makeAll(true);
    delete all[c[0]];
    const r = render(code, { all: all });
    a(r.html.indexOf(c[1]) >= 0 && /这项功能暂不可用/.test(r.html), 'C' + (i + 1) + ' 拔掉 ' + c[0] + ' ⇒ 点名并说这项功能暂不可用');
  });
  const r0 = render(code, { all: null });
  a(!/当前是关着的/.test(r0.html) && !/此项已关闭/.test(r0.html), 'C9 八块全缺席时两种措辞都不许出现');
  a(critDefaultOffDistinct(code) === true, 'C10 默认关：七台带「这台默认就关」、archiveHide 不带，且全页无「此项已关闭」');
  a(critOpenAll(code) === true, 'C11 全开时八块都念账，且不出现「当前是关着的」');
  const one = makeAll(true);
  one.archiveHide.getSettings = function () { return { enabled: false }; };
  const r1 = render(code, { all: one });
  const b1 = bodyOf(segOf(r1.html, '旧档收纳'));
  a(/当前是关着的/.test(b1) && !/这台默认就关/.test(b1) && /算过 3/.test(r1.html),
    'C12 只关 archiveHide ⇒ 它说「关着」但不说「默认就关」，其余七块照常念账');
  const thr = makeAll(true);
  thr.recallCue.stat = function () { throw new Error('boom-recall'); };
  const r2 = render(code, { all: thr });
  a(/boom-recall/.test(r2.html) && /读取失败/.test(r2.html), 'C13 stat 抛错 ⇒ 念错误文本且明说读取失败');
  const nul = makeAll(true);
  nul.jargonDebt.stat = function () { return null; };
  a(/暂时无法读取这项记录/.test(render(code, { all: nul }).html), 'C14 stat 返回 null ⇒ 说暂时无法读取这项记录');
  const part = makeAll(true);
  part.threadVisibility = {};
  a(/功能加载不完整/.test(render(code, { all: part }).html), 'C15 缺 stat ⇒ 说功能加载不完整');
}
// ===== D 零写面 =====
console.log('D 零写面');
{
  const code = read(PAGE_REL);
  a(render(code, {}).transactCalls === 0, 'D1 page() 期间零 store.transact');
  a(!/store\.transact/.test(code), 'D2 页面源码里没有 store.transact');
  a(!/\.(score|note|compose|plan|hide|revoke|mark|switch|probe)\s*\(/.test(code), 'D3 不调任何写口');
  a(!/createElement|appendChild|addEventListener/.test(code), 'D4 不建 DOM、不挂事件');
  const gs = (code.match(/WA\.\w+\.getSettings\(\)/g) || []).length;
  const st = (code.match(/\.settings\(\)/g) || []).length;
  a(gs === 8 && st === 0, 'D5 八台全是 getSettings ⇒ 8 / 0（实 ' + gs + '/' + st + '）');
  const off = (code.match(/set\.enabled === false/g) || []).length;
  a(off === 8, 'D6 开关分支恰 8 处（实 ' + off + '）');
  a(!/此项已关闭/.test(code), 'D7 源码里也不写「此项已关闭」（默认关不能诬告成「你关的」；注释里也不留）');
}
// ===== E 注入面 =====
console.log('E 注入面');
{
  const WA = loadPage(read(PAGE_REL));
  const html = WA.playerReadfeelPage.page({}, {});
  a(/页面未能加载/.test(html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行');
  a(html.indexOf('注意力') < 0, 'E2 降级时不半渲染');
  a(WA.playerReadfeelPage.VERSION === '2.654.0', 'E3 页面自述版本 = 2.654.0（V40 OPV40-10）');
  a(WA.playerReadfeelPage.IDS.length === 8 && WA.playerReadfeelPage.FILES.length === 8, 'E4 IDS/FILES 各 8 项');
  a(Array.isArray(WA.playerReadfeelPage.DEF_OFF) && WA.playerReadfeelPage.DEF_OFF.length === 7
    && WA.playerReadfeelPage.DEF_OFF.indexOf('archiveHide') < 0, 'E5 DEF_OFF 7 项且不含 archiveHide（默认关清单也是机器读数）');
}
// ===== N 负控制 =====
console.log('N 负控制');
{
  const code = read(PAGE_REL);
  function broken(from, to) {
    const n = code.split(from).length - 1;
    a(n === 1, 'N0 破坏锚点恰中 1 次：' + from.slice(0, 30));
    return code.split(from).join(to);
  }
  function brokenAll(from, to, min) {
    const n = code.split(from).length - 1;
    a(n >= min, 'N0 多点破坏命中 ' + n + ' 次（期望 >= ' + min + '）');
    return code.split(from).join(to);
  }
  const b1 = brokenAll('这项功能暂不可用', '缺件', 8);
  a(critNamesAllWhenAbsent(code) === true && critNamesAllWhenAbsent(b1) === false, 'N1 这项功能暂不可用破坏 ⇒ 点名判据必红');
  const b2 = brokenAll('offLine(ctx, cf.defOff)', 'offLine(ctx, false)', 8);
  a(critDefaultOffDistinct(code) === true && critDefaultOffDistinct(b2) === false,
    'N2 把 defOff 恒写 false ⇒ 七台「默认就关」全丢 ⇒ 默认关判据必红');
  const b3 = brokenAll('if (set && set.enabled === false)', 'if (false && set && set.enabled === false)', 8);
  a(critDefaultOffDistinct(code) === true && critDefaultOffDistinct(b3) === false, 'N3 关断分支废掉 ⇒ 判据必红');
  const b4 = broken("ks.map(function (k) { return k + ' × ' + nz(f[k]); }).join('；')",
    'String(ks.reduce(function (t, k) { return t + (Number(f[k]) || 0); }, 0))');
  a(critFaultsSpread(code) === true && critFaultsSpread(b4) === false, 'N4 摊开改求和 ⇒ faults 判据必红');
  const b5 = broken('+ ctx.esc(t) +', '+ String(t) +');
  a(critEscActuallyUsed(code) === true && critEscActuallyUsed(b5) === false, 'N5 去掉 esc ⇒ 转义判据必红');
  const b6 = brokenAll("['最近档位', st.lastBand]", "['最近档位', st.lastAt]", 2);
  a(critNoTimestamp(code) === true && critNoTimestamp(b6) === false, 'N6 把 lastBand 换成 lastAt ⇒ 时间戳判据必红');
}
console.log('\nPLAYER-READFEEL-V2641: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' : 'pass（') + PASS + (FAIL ? '' : ' 项）'));
process.exitCode = FAIL ? 1 : 0;
