'use strict';
/**
 * V40 EXV40-03 / OPV40-10 专项锁（v2.654.0）
 *   EXV40-03 `threadVisibility.byLine()`：把四档可见度挂到线轴的行上
 *   OPV40-10 读感页「读者看见几条」
 *
 * 本项没有新开引擎（偏离计划书原定的 `thread-visibility-view` ns）：四档词表、
 * 开关、store 键都已经在 `thread-visibility` 里，再开一台就得复制第二份词表。
 * 偏离理由记在 `plans/V40_MASTER_PLAN.md` 与 agent note 里。
 *
 * 关注四件事：**只认逐字相等、unknown ≠ hidden、挂不上的逐条点名、零写**。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

function ctxOf(extra, state, settings) {
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = Object.assign({}, extra || {});
  WA.clock = WA.clock || { now: () => 1700000000000 };
  WA.store = WA.store || { get: () => state };
  WA.settingsBus = WA.settingsBus || {
    normalize: function (reg, v) { return Object.assign({}, reg && reg.def, v); },
    read: function () { return settings || {}; },
    saveOrThrow: function () {}
  };
  vm.createContext(ctx);
  vm.runInContext(source('engines/thread-visibility.js'), ctx, { filename: 'engines/thread-visibility.js' });
  return ctx;
}

const LINES = [
  { lineKey: 'current:c1', owner: 'current', title: '河工欠饷' },
  { lineKey: 'current:c2', owner: 'current', title: '盐引暗盘' },
  { lineKey: 'threads:t1', owner: 'threads', title: '谁在半夜敲门' }
];
const OBS = [
  { key: 'current:c1', what: '欠饷', idx: 0.82, grade: 'loud' },
  { key: 'current:c2', what: '暗盘', idx: 0, grade: 'hidden' },
  { key: 'fact:x9', what: '不相干的观察', idx: 0.5, grade: 'clear' }
];

// ── A 正常聚合 ──
const A = ctxOf({}, { threadVisibility: OBS }, { enabled: true });
const ra = A.WorldAxis.threadVisibility.byLine({ lines: LINES });
a(ra.ok === true, 'A1 byLine 返回 ok');
a(ra.total === 3, 'A2 三条线都进表（没观测的也进）');
a(ra.counts.loud === 1 && ra.counts.hidden === 1 && ra.counts.unknown === 1, 'A3 四档计数：loud1 / hidden1 / unknown1');
const byKey = {};
ra.lines.forEach(function (l) { byKey[l.lineKey] = l; });
a(byKey['current:c1'].grade === 'loud' && byKey['current:c1'].idx === 0.82, 'A4 逐字相等的 key 挂上了');
a(byKey['current:c2'].grade === 'hidden' && byKey['current:c2'].observed === true, 'A5 hidden 是「量过，看不见」');
a(byKey['threads:t1'].grade === 'unknown' && byKey['threads:t1'].observed === false, 'A6 没观测的线报 unknown，不是 hidden');
a(byKey['threads:t1'].idx === null, 'A7 没观测时 idx 为 null（不给 0）');

// ── B 只认逐字相等：前缀/子串不得冒充 ──
const B = ctxOf({}, { threadVisibility: [{ key: 'current:c1:lead', what: '线索级', idx: 0.9, grade: 'loud' }] }, { enabled: true });
const rb = B.WorldAxis.threadVisibility.byLine({ lines: LINES });
a(rb.counts.loud === 0, 'B1 前缀相近的 key 不得冒充整条线');
a(rb.counts.unknown === 3, 'B2 三条线都仍是 unknown');
a(rb.orphanTotal === 1 && rb.orphanKeys[0].key === 'current:c1:lead', 'B3 挂不上的 key 逐条点名');

// ── C 挂不上的另一例：观察存在但没有对应线 ──
const C = ctxOf({}, { threadVisibility: OBS }, { enabled: true });
const rc = C.WorldAxis.threadVisibility.byLine({ lines: LINES });
a(rc.orphanTotal === 1 && rc.orphanKeys[0].key === 'fact:x9', 'C1 fact:x9 挂不上、被点名');
a(rc.orphanKeys[0].grade === 'clear' && rc.orphanKeys[0].what === '不相干的观察', 'C2 孤儿条目带档位与说明');

// ── D 空线表 ──
const D = ctxOf({}, { threadVisibility: OBS }, { enabled: true });
const rd = D.WorldAxis.threadVisibility.byLine({ lines: [] });
a(rd.total === 0 && rd.counts.unknown === 0, 'D1 线表空时零行（不伪造）');
a(rd.orphanTotal === 3, 'D2 线表空时三条观测全算孤儿');

// ── E 形状坏（store 里不是数组） ──
const E = ctxOf({}, { threadVisibility: { bad: true } }, { enabled: true });
const re = E.WorldAxis.threadVisibility.byLine({ lines: LINES });
a(re.ok === false && re.shapeOk === false, 'E1 形状坏时 ok=false');
a(re.shapeNote.indexOf('不是数组') >= 0, 'E2 形状坏如实说明');

// ── F 有界 ──
const many = [];
for (let i = 0; i < 10; i++) many.push({ lineKey: 'x:' + i, owner: 'x', title: '线' + i });
const F = ctxOf({}, { threadVisibility: OBS }, { enabled: true });
const rf = F.WorldAxis.threadVisibility.byLine({ lines: many, cap: 4 });
a(rf.lines.length === 4 && rf.truncated === true && rf.hidden === 6, 'F1 cap 截断如实报');

// ── G 零写 ──
const G = ctxOf({}, { threadVisibility: OBS }, { enabled: true });
const before = JSON.stringify(OBS);
G.WorldAxis.threadVisibility.byLine({ lines: LINES });
a(JSON.stringify(OBS) === before, 'G1 byLine 零写：观测表逐字不变');
a(G.WorldAxis.threadVisibility.byLine({ lines: LINES }).enabled === true, 'G2 enabled 透传（不猜开关）');

// ── H 页面：读者看见几条 ──
function bootPage(extra) {
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = Object.assign({}, extra || {});
  vm.createContext(ctx);
  vm.runInContext(source('ui/pages/player-readfeel-page.js'), ctx, { filename: 'ui/pages/player-readfeel-page.js' });
  const C = {
    esc: function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '"' }[c];
    }); },
    sec: function (t, b) { return '<section><h3>' + t + '</h3>' + (b || '') + '</section>'; },
    empty: function (t) { return '<p class="empty">' + t + '</p>'; }
  };
  return WA.playerReadfeelPage.page({}, C);
}
function seg(html) {
  const i = html.indexOf('<h3>线头可见度</h3>');
  if (i < 0) return '';
  const j = html.indexOf('</section>', i);
  return html.slice(i, j < 0 ? html.length : j);
}
const TV = { getSettings: () => ({ enabled: true }), stat: () => ({ scored: 3, refused: 0, probes: 2, lastGrade: 'loud', faults: {} }) };
const TI = { build: () => ({ ok: true, lines: LINES, counts: { total: 3 } }) };
TV.byLine = function (o) { return ctxOf({}, { threadVisibility: OBS }, { enabled: true }).WorldAxis.threadVisibility.byLine(o); };
const H = seg(bootPage({ threadVisibility: TV, threadIndex: TI }));
a(H.indexOf('线上共 3 条') >= 0, 'H1 念出线上条数');
a(H.indexOf('读者很显眼 1') >= 0 && H.indexOf('完全看不见 1') >= 0 && H.indexOf('没量过 1') >= 0, 'H2 四档逐档念');
a(H.indexOf('河工欠饷') >= 0 && H.indexOf('盐引暗盘') >= 0, 'H3 有读数的线逐条列');
a(H.indexOf('谁在半夜敲门') < 0, 'H4 没量过的线不进逐条清单（只说数量）');
a(H.indexOf('挂不上任何一条线') >= 0 && H.indexOf('1 条') >= 0, 'H5 孤儿只报数量');

// ── I 页面四态 ──
const I1 = seg(bootPage({ threadVisibility: TV }));
a(I1.indexOf('线轴缺席') >= 0, 'I1 线轴缺席点名');
const I2 = seg(bootPage({ threadIndex: TI, threadVisibility: { getSettings: () => ({ enabled: true }), stat: () => ({}) } }));
a(I2.indexOf('线级可见度读口缺席') >= 0, 'I2 byLine 缺席点名');
const I3 = seg(bootPage({ threadVisibility: TV, threadIndex: { build: () => { throw new Error('boom-e3'); } } }));
a(I3.indexOf('线轴读数失败') >= 0 && I3.indexOf('boom-e3') >= 0, 'I3 线轴抛错如实报');
const I4 = seg(bootPage({ threadVisibility: TV, threadIndex: { build: () => ({ ok: false, reason: 'store-absent' }) } }));
a(I4.indexOf('线轴读数不可用') >= 0 && I4.indexOf('不是「没有线」') >= 0, 'I4 线轴不可用不落成「没有线」');
const I5 = seg(bootPage({ threadVisibility: Object.assign({}, TV, { getSettings: () => ({ enabled: false }) }), threadIndex: TI }));
a(I5.indexOf('当前是关着的') >= 0 && I5.indexOf('没量过不是看不见') >= 0, 'I5 关着时说清「没读数」与「看不见」的差别');

// ── J 静态接线 ──
const vis = source('engines/thread-visibility.js');
const page = source('ui/pages/player-readfeel-page.js');
a(/byLine: byLine,/.test(vis), 'J1 byLine 已导出');
a(/key === lineKey|byKey\[key\]/.test(vis), 'J2 逐字相等匹配在源码里可核');
a(/threadVisibility\.byLine\(\{ lines: b\.lines \}\)/.test(page), 'J3 页面真读 byLine');
a(page.indexOf('WA.threadVisibility.observe') < 0, 'J4 页面不碰写口 observe');
a(/VERSION = '2\.654\.0'/.test(page), 'J5 页面版本跟位');

console.log('V40 EXV40-03/OPV40-10: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);
