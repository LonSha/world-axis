#!/usr/bin/env node
'use strict';
/**
 * tests/player-rehearse-v2642.js — R327 玩家「推演」专锁（v2.644.0）
 * 钉：① 八块逐个拔掉点名；② 开关 2+3+3 ⇒ 关断恰 5 处、getSettings 2、settings 3；
 *     ③ 三台无开关读口的块**不许**出现开关行（缺就是缺）；
 *     ④ 拒收三变体 refused / refusals / badInput / badWeights 逐块写、不合并；
 *     ⑤ proactive 的 lastPullAt 时间戳不渲染；⑥ 零写。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const PAGE_REL = 'ui/pages/player-rehearse-page.js';
const JOURNAL_REL = 'ui/journal.js';
const INDEX_REL = 'index.js';
const README_REL = 'README.md';
let PASS = 0, FAIL = 0;
function a(c, m) { if (c) { PASS++; } else { FAIL++; console.log('  ✗ ' + m); } }
function read(r) { return fs.readFileSync(path.join(BASE, r), 'utf8'); }
function loadPage(code) {
  const WA = {};
  const sb = { console: console, window: { WorldAxis: WA }, WorldAxis: WA };
  sb.globalThis = sb;
  vm.runInContext(code, vm.createContext(sb), { filename: PAGE_REL, timeout: 5000 });
  return WA;
}
function makeCtx() {
  const esc = s => String(s == null ? '' : s).replace(/[<>&]/g, c => c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;');
  return { esc: esc, sec: (t, i) => '<section><h3>' + esc(t) + '</h3>' + i + '</section>', empty: t => '<div class=wj-empty>' + esc(t) + '</div>' };
}
function segOf(h, t) { const i = h.indexOf('<h3>' + t + '</h3>'); if (i < 0) return ''; const j = h.indexOf('<section>', i + 1); return j < 0 ? h.slice(i) : h.slice(i, j); }
function bodyOf(s) { return s.slice(s.indexOf('</h3>') + 5); }
function makeAll(on) {
  const e = !!on;
  function sw() { return { enabled: e }; }
  return {
    counterfactualSandbox: { stat: () => ({ forks: 2, simulations: 5, diffs: 3 }) },
    simRehearsal: { getSettings: sw, stat: () => ({ plans: 3, steps: 9, commits: 2, aborts: 1, unresolvedHits: 1, refused: 0, lastReason: '' }) },
    takeoverYield: { getSettings: sw, stat: () => ({ holds: 2, released: 1, staleHits: 1, refused: 0, lastReason: '' }) },
    observationProjection: { settings: sw, stat: () => ({ projects: 4, seats: 6, redacted: 2, degraded: 1, blocked: 0, lastReason: '' }) },
    successGrade: { settings: sw, stat: () => ({ graded: 7, unknown: 1, badInput: 0, lastReason: '', lastBand: 'B' }) },
    worldBounds: { stat: () => ({ aways: 1, returns: 1, pauses: 2, resumes: 2, orders: 3, compresses: 1, refusals: 0 }) },
    weightedDraw: { settings: sw, stat: () => ({ draws: 8, plain: 5, lucked: 2, pitied: 1, refused: 0, badWeights: 0 }) },
    proactive: { stat: () => ({ pulls: 3, skippedCooldown: 4, skippedDisabled: 0, skippedNotDrained: 1, lastPullAt: 0, lastReason: null }) }
  };
}
const CELLS = [
  ['counterfactualSandbox', 'engines/counterfactual-sandbox.js', '假如', false],
  ['simRehearsal', 'engines/sim-rehearsal.js', '排练', true],
  ['takeoverYield', 'engines/takeover-yield.js', '接管与让位', true],
  ['observationProjection', 'engines/observation-projection.js', '观察投影', true],
  ['successGrade', 'engines/success-grade.js', '成败定级', true],
  ['worldBounds', 'engines/world-bounds.js', '世界边界', false],
  ['weightedDraw', 'engines/weighted-draw.js', '抽签', true],
  ['proactive', 'engines/proactive.js', '主动拉取', false]
];
function render(code, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  const all = 'all' in o ? o.all : makeAll(true);
  if (all) Object.keys(all).forEach(k => { WA[k] = all[k]; });
  const calls = { n: 0 };
  WA.store = { get: () => ({}), transact: () => { calls.n++; throw new Error('no-write'); } };
  return { WA: WA, html: WA.playerRehearsePage.page({}, o.ctx || makeCtx()), transactCalls: calls.n };
}
function critNames(code) {
  try {
    const r = render(code, { all: null });
    return CELLS.every(c => r.html.indexOf(c[1]) >= 0) && /这项功能暂不可用/.test(r.html) && CELLS.every(c => r.html.indexOf(c[2]) >= 0);
  } catch (e) { return false; }
}
/** 只五块有开关：关掉后那五块说关着，其余三块照常；且三块无开关的块永不出开关行。 */
function critFiveOff(code) {
  try {
    let ok = true;
    const r0 = render(code, { all: makeAll(false) });
    CELLS.forEach(c => {
      const body = bodyOf(segOf(r0.html, c[2]));
      if (c[3]) { if (!/当前已关闭/.test(body)) ok = false; }
      else { if (/当前已关闭/.test(body)) ok = false; if (/\d/.test(body) === false) ok = false; }
    });
    return ok;
  } catch (e) { return false; }
}
function critRefusalsName(code) {
  try {
    const all = makeAll(true);
    all.worldBounds.stat = () => ({ aways: 0, returns: 0, pauses: 0, resumes: 0, orders: 0, compresses: 0, refusals: 4 });
    const r = render(code, { all: all });
    return /拒绝过 4 次/.test(segOf(r.html, '世界边界')) && !/拒收过 4 次/.test(r.html);
  } catch (e) { return false; }
}
function critNoTimestamp(code) {
  try {
    const all = makeAll(true);
    all.proactive.stat = () => ({ pulls: 1, skippedCooldown: 0, skippedDisabled: 0, skippedNotDrained: 0, lastPullAt: 1700000000000, lastReason: null });
    return render(code, { all: all }).html.indexOf('1700000000000') < 0;
  } catch (e) { return false; }
}
function critEsc(code) {
  try {
    const all = makeAll(true);
    all.simRehearsal.stat = () => ({ plans: 1, steps: 0, commits: 0, aborts: 0, unresolvedHits: 0, refused: 1, lastReason: '<img src=x>' });
    const r = render(code, { all: all });
    return /&lt;img src=x&gt;/.test(r.html) && r.html.indexOf('<img src=x>') < 0;
  } catch (e) { return false; }
}
console.log('A 接线面');
{
  const idx = read(INDEX_REL), jr = read(JOURNAL_REL), rd = read(README_REL);
  a(idx.indexOf("'ui/pages/player-rehearse-page.js'") > 0 && idx.indexOf("'ui/pages/player-rehearse-page.js'") < idx.indexOf("'ui/journal.js'"), 'A1 LOAD 在 journal 前');
  a(/\{ id: 'rehearse', label: '推演' \}/.test(jr), 'A2 TABS 有页签');
  a(/'readfeel', 'rehearse', 'stitch', 'settings'\]/.test(jr), 'A3 enums.tab 闭合集合含 rehearse');
  a(/rehearse: pageRehearse/.test(jr) && /function pageRehearse\s*\(/.test(jr), 'A4 PAGES + 函数');
  a(/rehearse: '<path/.test(jr), 'A5 IC 图标');
  a(/WA\.playerRehearsePage\.page\(s, JCTX\)/.test(jr), 'A6 字面调用');
  const ti = jr.indexOf('const TABS');
  const labels = (jr.slice(ti, jr.indexOf('];', ti)).match(/label: '([^']+)'/g) || []).map(x => x.replace(/label: '/, '').replace(/'$/, ''));
  a(labels.length === 24 && rd.indexOf(labels.join(' / ')) >= 0, 'A7 README 逐字逐序（实 ' + labels.length + '）');
  [['tests/run.js', /'playerRehearsePage'/], ['tests/export-contract.js', /'playerRehearsePage'/],
    ['tests/module-cycle-gate.js', /playerRehearsePage: /],
    ['engines/tool-diag-tables.js', /'ui\/pages\/player-rehearse-page\.js': 'playerRehearsePage'/]]
    .forEach(c => a(c[1].test(read(c[0])), 'A8 副本：' + c[0]));
}
console.log('B 渲染面');
{
  const code = read(PAGE_REL), r = render(code, {});
  a(CELLS.length === 8, 'B1 八块');
  CELLS.forEach((c, i) => a(r.html.indexOf(c[2]) >= 0, 'B' + (i + 2) + ' ' + c[2]));
  a(/开过分叉 2/.test(r.html) && /比过差异 3/.test(r.html), 'B10 假如分开念');
  a(/排过 3/.test(r.html) && /悬空 1/.test(r.html), 'B11 排练分开念');
  a(/占着 2/.test(r.html) && /已让出 1/.test(r.html), 'B12 让位分开念');
  a(/投过 4/.test(r.html) && /给了席位 6/.test(r.html), 'B13 投影分开念');
  a(/定过级 7/.test(r.html) && /最近档位 B/.test(r.html), 'B14 定级：标量快照单列');
  a(/离开过 1/.test(r.html) && /压过时 1/.test(r.html), 'B15 边界分开念');
  a(/抽过 8/.test(r.html) && /保底 1/.test(r.html), 'B16 抽签分开念');
  a(/拉过 3/.test(r.html) && /冷却跳过 4/.test(r.html), 'B17 主动拉取分开念');
  a(!/当前已关闭/.test(r.html), 'B18 默认开着不出关断行');
}
console.log('C 缺口与开关面');
{
  const code = read(PAGE_REL);
  CELLS.forEach((c, i) => {
    const all = makeAll(true);
    delete all[c[0]];
    a(render(code, { all: all }).html.indexOf(c[1]) >= 0, 'C' + (i + 1) + ' 拔掉 ' + c[0] + ' 点名');
  });
  a(critFiveOff(code) === true, 'C9 只五块有开关：关着只在它们身上，三块无开关的照常念账');
  a(critRefusalsName(code) === true, 'C10 世界边界用 refusals（不是 refused）');
  a(critNoTimestamp(code) === true, 'C11 proactive 的 lastPullAt 不渲染');
  const all1 = makeAll(true);
  all1.successGrade.stat = () => ({ graded: 0, unknown: 0, badInput: 3, lastReason: '', lastBand: '' });
  a(/参数给错过 3 次/.test(render(code, { all: all1 }).html), 'C12 定级的 badInput 单独念');
  const all2 = makeAll(true);
  all2.weightedDraw.stat = () => ({ draws: 1, plain: 0, lucked: 0, pitied: 0, refused: 0, badWeights: 2 });
  a(/权重给错 2 次/.test(render(code, { all: all2 }).html), 'C13 抽签的 badWeights 单独念');
  const thr = makeAll(true);
  thr.takeoverYield.stat = () => { throw new Error('boom-yield'); };
  a(/boom-yield/.test(render(code, { all: thr }).html), 'C14 抛错念错误文本');
  const nul = makeAll(true);
  nul.worldBounds.stat = () => null;
  a(/暂时无法读取这项记录/.test(render(code, { all: nul }).html), 'C15 null ⇒ 暂时无法读取这项记录');
  const part = makeAll(true);
  part.proactive = {};
  a(/功能加载不完整/.test(render(code, { all: part }).html), 'C16 缺 stat ⇒ 功能加载不完整');
}
console.log('D 零写面');
{
  const code = read(PAGE_REL);
  a(render(code, {}).transactCalls === 0, 'D1 零 store.transact');
  a(!/store\.transact/.test(code), 'D2 源码无 transact');
  a(!/\.(fork|simulate|diff|plan|step|hold|release|project|grade|draw|pull|pause|resume)\s*\(/.test(code), 'D3 不调写口');
  a(!/createElement|appendChild|addEventListener/.test(code), 'D4 不建 DOM');
  const gs = (code.match(/WA\.\w+\.getSettings\(\)/g) || []).length;
  const st = (code.match(/WA\.\w+\.settings\(\)/g) || []).length;
  a(gs === 2 && st === 3, 'D5 开关 2 + 3（实 ' + gs + '/' + st + '）');
  a((code.match(/set\.enabled === false/g) || []).length === 5, 'D6 关断恰 5 处');
}
console.log('E 注入面');
{
  const WA = loadPage(read(PAGE_REL));
  const html = WA.playerRehearsePage.page({}, {});
  a(/页面未能加载/.test(html), 'E1 降级行');
  a(html.indexOf('假如') < 0, 'E2 不半渲染');
  a(WA.playerRehearsePage.VERSION === '2.645.0', 'E3 版本');
  a(WA.playerRehearsePage.IDS.length === 8 && WA.playerRehearsePage.FILES.length === 8, 'E4 IDS/FILES');
  a(Array.isArray(WA.playerRehearsePage.NO_SWITCH) && WA.playerRehearsePage.NO_SWITCH.length === 3
    && WA.playerRehearsePage.NO_SWITCH.indexOf('bounds') >= 0, 'E5 NO_SWITCH 3 项（机器读数）');
}
console.log('N 负控制');
{
  const code = read(PAGE_REL);
  function bad(from, to, min) {
    const n = code.split(from).length - 1;
    a(n >= (min || 1), 'N0 锚点命中 ' + n + ' 次（期望 >= ' + (min || 1) + '）');
    return code.split(from).join(to);
  }
  a(critNames(code) === true && critNames(bad('这项功能暂不可用', '缺件', 8)) === false, 'N1 点名判据两向');
  a(critFiveOff(code) === true && critFiveOff(bad('if (set && set.enabled === false)', 'if (false && set && set.enabled === false)', 5)) === false, 'N2 关断判据两向');
  a(critRefusalsName(code) === true && critRefusalsName(bad("'拒绝过 ' + n + ' 次。'", "['拒收过 ' + n + ' 次。'")) === false, 'N3 refusals 措辞两向');
  a(critNoTimestamp(code) === true && critNoTimestamp(bad("['拉过', st.pulls]", "['拉过', st.lastPullAt]")) === false, 'N4 时间戳两向');
  a(critEsc(code) === true && critEsc(bad('+ ctx.esc(t) +', '+ String(t) +')) === false, 'N5 esc 两向');
}
console.log('\nPLAYER-REHEARSE-V2642: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' : 'pass（') + PASS + (FAIL ? '' : ' 项）'));
process.exitCode = FAIL ? 1 : 0;
