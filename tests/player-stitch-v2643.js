#!/usr/bin/env node
'use strict';
/**
 * tests/player-stitch-v2643.js — R328 玩家「铺陈」专锁（v2.644.0）
 * 钉：① 八块逐个拔掉点名；② 开关 7 + 1 ⇒ 关断恰 7 处、getSettings 7、settings 0；
 *     ③ 唯一无开关读口的块**不许**出现开关行、源码里也不许为它编 getSettings；
 *     ④ `faults` 结构化字典按「码 × 次数」摊开，**不许求和**；空字典不说「0 次」；
 *     ⑤ pacingFatigue 的 lastAt 时间戳不渲染、lastBand 标量单列；
 *     ⑥ dropped（枝自己灭了）/ blocked（被挡下）/ refused（拒收）三形态逐块写、不合并；⑦ 零写。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const PAGE_REL = 'ui/pages/player-stitch-page.js';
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
    offstageQueue: { getSettings: sw, stat: () => ({ picks: 3, steps: 7, refused: 0, lastReason: '' }) },
    threadSprout: { getSettings: sw, stat: () => ({ sprouted: 2, hooked: 5, dropped: 1, closed: 2, refused: 0, lastReason: '' }) },
    motif: { getSettings: sw, stat: () => ({ notes: 4, repeats: 6, ticks: 3, drops: 1, blocked: 0, lastReason: '', faults: {} }) },
    beatMask: { getSettings: sw, stat: () => ({ plans: 2, blocked: 1, advanced: 3, lastReason: 'too-fast', faults: { 'mask-overflow': 1 } }) },
    pacingFatigue: { getSettings: sw, stat: () => ({ recorded: 5, dup: 2, refused: 0, evicted: 1, probes: 3, lastBand: 'B', lastAt: 1700000000000, faults: {} }) },
    sceneNarrative: { stat: () => ({ scenes: 3, traces: 6, refused: 0, lastReason: '', faults: {} }) },
    worldBrief: { getSettings: sw, stat: () => ({ boards: 2, lines: 9, quiets: 1, almanacs: 1, refused: 0, lastReason: '' }) },
    tempo: { getSettings: sw, stat: () => ({ checks: 4, shifts: 2, blocked: 0, lastReason: '', faults: {} }) }
  };
}
const CELLS = [
  ['offstageQueue', 'engines/offstage-queue.js', '场外排队', true],
  ['threadSprout', 'engines/thread-sprout.js', '支线发芽', true],
  ['motif', 'engines/motif.js', '母题', true],
  ['beatMask', 'engines/beat-mask.js', '节拍遮罩', true],
  ['pacingFatigue', 'engines/pacing-fatigue.js', '节奏疲劳', true],
  ['sceneNarrative', 'engines/scene-narrative.js', '场面叙述', false],
  ['worldBrief', 'engines/world-brief.js', '世界简报', true],
  ['tempo', 'engines/tempo.js', '节奏', true]
];
function render(code, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  const all = 'all' in o ? o.all : makeAll(true);
  if (all) Object.keys(all).forEach(k => { WA[k] = all[k]; });
  const calls = { n: 0 };
  WA.store = { get: () => ({}), transact: () => { calls.n++; throw new Error('no-write'); } };
  return { WA: WA, html: WA.playerStitchPage.page({}, o.ctx || makeCtx()), transactCalls: calls.n };
}
function critNames(code) {
  try {
    const r = render(code, { all: null });
    return CELLS.every(c => r.html.indexOf(c[1]) >= 0) && /这项功能暂不可用/.test(r.html) && CELLS.every(c => r.html.indexOf(c[2]) >= 0);
  } catch (e) { return false; }
}
/** 七块有开关、一块没有：关掉后七块说关着，无开关那块照常念账且永不出开关行。 */
function critSevenOff(code) {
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
/** faults 摊开：两类各几次都在，且**不出现求和值**。 */
function critFaultsOpen(code) {
  try {
    const all = makeAll(true);
    all.motif.stat = () => ({ notes: 0, repeats: 0, ticks: 0, drops: 0, blocked: 0, lastReason: '', faults: { 'alpha': 2, 'beta': 1 } });
    const html = render(code, { all: all }).html;
    return /alpha×2/.test(html) && /beta×1/.test(html) && !/×3/.test(html) && !/共 3 次/.test(html);
  } catch (e) { return false; }
}
/** 空 faults 说「还没有异常记录」，不说「0 次」。 */
function critFaultsEmpty(code) {
  try {
    const all = makeAll(true);
    all.tempo.stat = () => ({ checks: 1, shifts: 0, blocked: 0, lastReason: '', faults: {} });
    const body = bodyOf(segOf(render(code, { all: all }).html, '节奏'));
    return /还没有异常记录/.test(body) && !/0 次/.test(body) && !/记过 0 类/.test(body);
  } catch (e) { return false; }
}
function critNoTimestamp(code) {
  try {
    const all = makeAll(true);
    all.pacingFatigue.stat = () => ({ recorded: 1, dup: 0, refused: 0, evicted: 0, probes: 1, lastBand: 'A', lastAt: 1700000000000, faults: {} });
    return render(code, { all: all }).html.indexOf('1700000000000') < 0;
  } catch (e) { return false; }
}
/** dropped（枝自己灭了）不冒充 refused（拒收）。 */
function critDroppedNotRefused(code) {
  try {
    const all = makeAll(true);
    all.threadSprout.stat = () => ({ sprouted: 1, hooked: 1, dropped: 2, closed: 0, refused: 0, lastReason: '' });
    const body = bodyOf(segOf(render(code, { all: all }).html, '支线发芽'));
    return /放弃过 2 枝/.test(body) && !/拒收过 2 次/.test(body) && /这一局还没拒收过/.test(body);
  } catch (e) { return false; }
}
function critEsc(code) {
  try {
    const all = makeAll(true);
    all.beatMask.stat = () => ({ plans: 1, blocked: 1, advanced: 0, lastReason: '<img src=x>', faults: {} });
    const r = render(code, { all: all });
    return /&lt;img src=x&gt;/.test(r.html) && r.html.indexOf('<img src=x>') < 0;
  } catch (e) { return false; }
}
console.log('A 接线面');
{
  const idx = read(INDEX_REL), jr = read(JOURNAL_REL), rd = read(README_REL);
  a(idx.indexOf("'ui/pages/player-stitch-page.js'") > 0 && idx.indexOf("'ui/pages/player-stitch-page.js'") < idx.indexOf("'ui/journal.js'"), 'A1 LOAD 在 journal 前');
  a(/\{ id: 'stitch', label: '铺陈' \}/.test(jr), 'A2 TABS 有页签');
  a(/'rehearse', 'stitch', 'settings'\]/.test(jr), 'A3 enums.tab 闭合集合含 stitch');
  a(/stitch: pageStitch/.test(jr) && /function pageStitch\s*\(/.test(jr), 'A4 PAGES + 函数');
  a(/stitch: '<path/.test(jr), 'A5 IC 图标');
  a(/WA\.playerStitchPage\.page\(s, JCTX\)/.test(jr), 'A6 字面调用');
  const ti = jr.indexOf('const TABS');
  const labels = (jr.slice(ti, jr.indexOf('];', ti)).match(/label: '([^']+)'/g) || []).map(x => x.replace(/label: '/, '').replace(/'$/, ''));
  a(labels.length === 24 && rd.indexOf(labels.join(' / ')) >= 0, 'A7 README 逐字逐序（实 ' + labels.length + '）');
  [['tests/run.js', /'playerStitchPage'/], ['tests/export-contract.js', /'playerStitchPage'/],
    ['tests/module-cycle-gate.js', /playerStitchPage: /],
    ['engines/tool-diag-tables.js', /'ui\/pages\/player-stitch-page\.js': 'playerStitchPage'/]]
    .forEach(c => a(c[1].test(read(c[0])), 'A8 副本：' + c[0]));
}
console.log('B 渲染面');
{
  const code = read(PAGE_REL), r = render(code, {});
  a(CELLS.length === 8, 'B1 八块');
  CELLS.forEach((c, i) => a(r.html.indexOf(c[2]) >= 0, 'B' + (i + 2) + ' ' + c[2]));
  a(/挑过 3/.test(r.html) && /走过步 7/.test(r.html), 'B10 场外排队分开念');
  a(/发出 2/.test(r.html) && /钩住 5/.test(r.html), 'B11 支线发芽分开念');
  a(/记下 4/.test(r.html) && /重复 6/.test(r.html), 'B12 母题分开念');
  a(/排过 2/.test(r.html) && /推进过 3/.test(r.html), 'B13 遮罩分开念');
  a(/记过 5/.test(r.html) && /最近档位 B/.test(r.html), 'B14 疲劳：标量快照单列');
  a(/落过幕 3/.test(r.html) && /留过痕 6/.test(r.html), 'B15 场面叙述分开念');
  a(/出过简报 2/.test(r.html) && /写过行 9/.test(r.html), 'B16 简报分开念');
  a(/校过 4/.test(r.html) && /改过节奏 2/.test(r.html), 'B17 节奏分开念');
  a(!/当前已关闭/.test(r.html), 'B18 默认开着不出关断行');
  a(/mask-overflow×1/.test(r.html), 'B19 faults 按「码 × 次数」摊开');
}
console.log('C 缺口与开关面');
{
  const code = read(PAGE_REL);
  CELLS.forEach((c, i) => {
    const all = makeAll(true);
    delete all[c[0]];
    a(render(code, { all: all }).html.indexOf(c[1]) >= 0, 'C' + (i + 1) + ' 拔掉 ' + c[0] + ' 点名');
  });
  a(critSevenOff(code) === true, 'C9 只七块有开关：关着只在它们身上，无开关那块照常念账');
  a(critFaultsOpen(code) === true, 'C10 faults 摊开不求和');
  a(critFaultsEmpty(code) === true, 'C11 空 faults 不说「0 次」');
  a(critNoTimestamp(code) === true, 'C12 pacingFatigue 的 lastAt 不渲染');
  a(critDroppedNotRefused(code) === true, 'C13 dropped 不冒充 refused');
  const bl = makeAll(true);
  bl.beatMask.stat = () => ({ plans: 0, blocked: 3, advanced: 0, lastReason: 'too-fast', faults: {} });
  a(/挡下 3 次/.test(render(code, { all: bl }).html), 'C14 遮罩的 blocked 单独念');
  const thr = makeAll(true);
  thr.tempo.stat = () => { throw new Error('boom-tempo'); };
  a(/boom-tempo/.test(render(code, { all: thr }).html), 'C15 抛错念错误文本');
  const nul = makeAll(true);
  nul.sceneNarrative.stat = () => null;
  a(/暂时无法读取这项记录/.test(render(code, { all: nul }).html), 'C16 null ⇒ 暂时无法读取这项记录');
  const part = makeAll(true);
  part.worldBrief = {};
  a(/功能加载不完整/.test(render(code, { all: part }).html), 'C17 缺 stat ⇒ 功能加载不完整');
  a(code.indexOf('sceneNarrative.getSettings') < 0, 'C18 无开关那台不编 getSettings（源码面）');
}
console.log('D 零写面');
{
  const code = read(PAGE_REL);
  a(render(code, {}).transactCalls === 0, 'D1 零 store.transact');
  a(!/store\.transact/.test(code), 'D2 源码无 transact');
  a(!/\.(pick|step|sprout|hook|drop|close|note|tick|plan|advance|record|probe|evict|board|line|quiet|almanac|check|shift)\s*\(/.test(code), 'D3 不调写口');
  a(!/createElement|appendChild|addEventListener/.test(code), 'D4 不建 DOM');
  const gs = (code.match(/WA\.\w+\.getSettings\(\)/g) || []).length;
  const st = (code.match(/WA\.\w+\.settings\(\)/g) || []).length;
  a(gs === 7 && st === 0, 'D5 开关 7 + 0（实 ' + gs + '/' + st + '）');
  a((code.match(/set\.enabled === false/g) || []).length === 7, 'D6 关断恰 7 处');
}
console.log('E 注入面');
{
  const WA = loadPage(read(PAGE_REL));
  const html = WA.playerStitchPage.page({}, {});
  a(/页面未能加载/.test(html), 'E1 降级行');
  a(html.indexOf('场外排队') < 0, 'E2 不半渲染');
  a(WA.playerStitchPage.VERSION === '2.654.0', 'E3 版本（v2.654.0 OPV40-11 加支线明细段）');
  a(WA.playerStitchPage.IDS.length === 8 && WA.playerStitchPage.FILES.length === 8, 'E4 IDS/FILES');
  a(Array.isArray(WA.playerStitchPage.NO_SWITCH) && WA.playerStitchPage.NO_SWITCH.length === 1
    && WA.playerStitchPage.NO_SWITCH[0] === 'scene', 'E5 NO_SWITCH 1 项且是块 id（机器读数）');
  a(WA.playerStitchPage.FAULT_BLOCKS.join(',') === 'motif,mask,fatigue,scene,tempo', 'E6 FAULT_BLOCKS 五项与源码 faults 面一致');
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
  a(critSevenOff(code) === true && critSevenOff(bad('if (set && set.enabled === false)', 'if (false && set && set.enabled === false)', 7)) === false, 'N2 关断判据两向');
  a(critFaultsOpen(code) === true
    && critFaultsOpen(bad("return k + '×' + nz(f[k]);", "return String(Number(f[k]));")) === false, 'N3 faults 摊开两向（改成只报次数即塌）');
  a(critNoTimestamp(code) === true && critNoTimestamp(bad("['记过', st.recorded]", "['记过', st.lastAt]")) === false, 'N4 时间戳两向');
  a(critEsc(code) === true && critEsc(bad('+ ctx.esc(t) +', '+ String(t) +')) === false, 'N5 esc 两向');
}
console.log('\nPLAYER-STITCH-V2643: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' : 'pass（') + PASS + (FAIL ? '' : ' 项）'));
process.exitCode = FAIL ? 1 : 0;