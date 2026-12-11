'use strict';
/**
 * V40 EXV40-08 / OPV40-05 专项锁（v2.654.0）
 *   EXV40-08 `thread-witness`：每条线「你怎么知道」（亲见 / 听说 / 推断 / 判不出）
 *   OPV40-05 线索页「我在这条线上知道多少」
 *
 * 关注四件事：**unknown 不折叠、hidden 不进来、来源映射只一处、零写**。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

function ctxOf(extra, state) {
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = Object.assign({}, extra || {});
  WA.clock = WA.clock || { now: () => 1700000000000 };
  WA.store = WA.store || { get: () => state || {} };
  vm.createContext(ctx);
  vm.runInContext(source('engines/thread-witness.js'), ctx, { filename: 'engines/thread-witness.js' });
  return ctx;
}

const LINES = [
  { lineKey: 'current:c1', owner: 'current', title: '河工欠饷', visibility: 'direct' },
  { lineKey: 'current:c2', owner: 'current', title: '盐引暗盘', visibility: 'known' },
  { lineKey: 'current:c3', owner: 'current', title: '田埂新土', visibility: 'trace' },
  { lineKey: 'current:c4', owner: 'current', title: '田埂新土2', visibility: 'trace', publicTrace: true },
  { lineKey: 'current:c5', owner: 'current', title: '没痕迹', visibility: 'hidden' },
  { lineKey: 'foreshadow:f1', owner: 'foreshadow', title: '旧铜钱' },
  { lineKey: 'eccentric:e1', owner: 'eccentric', title: '王屠户的怪癖' },
  { lineKey: 'sprout:s1', owner: 'sprout', title: '后巷的药箱' },
  { lineKey: 'threads:t1', ref: 't1', owner: 'threads', title: '谁在半夜敲门' },
  { lineKey: 'threads:t2', ref: 't2', owner: 'threads', title: '河工欠饷案' },
  { lineKey: 'threads:t3', ref: 't3', owner: 'threads', title: '没有线索的案' }
];
const threadsNs = { listView: () => ({ ok: true, rows: [
  { id: 't1', lastLeadSource: 'physical' },
  { id: 't2', lastLeadSource: 'hearsay' },
  { id: 't3', lastLeadSource: '' }
] }) };

// ── A 映射 ──
const A = ctxOf({ threads: threadsNs }, {});
const ra = A.WorldAxis.threadWitness.build({ lines: LINES });
const byKey = {};
ra.lines.forEach(function (l) { byKey[l.lineKey] = l; });
a(byKey['current:c1'].level === 'seen', 'A1 direct → 亲见');
a(byKey['current:c2'].level === 'heard', 'A2 known → 听说');
a(byKey['current:c3'].level === 'unknown', 'A3 trace 无证据字段 → 判不出（不冒充推断）');
a(byKey['current:c4'].level === 'inferred', 'A4 trace + 明确有迹 → 推断');
a(byKey['current:c5'].level === 'unknown', 'A5 hidden → 判不出（看不见不等于推得出）');
a(byKey['foreshadow:f1'].level === 'inferred', 'A6 伏笔 → 推断');
a(byKey['eccentric:e1'].level === 'heard', 'A7 怪谈 → 听说');
a(byKey['sprout:s1'].level === 'heard', 'A8 支线 → 听说');
a(byKey['threads:t1'].level === 'seen', 'A9 悬案物证 → 亲见');
a(byKey['threads:t2'].level === 'heard', 'A10 悬案传闻 → 听说');
a(byKey['threads:t3'].level === 'unknown' && byKey['threads:t3'].why.indexOf('no-lead-source') === 0, 'A11 无来源 → 判不出且写清原因');

// ── B 计数与词表 ──
a(ra.counts.seen === 2 && ra.counts.heard === 4 && ra.counts.inferred === 2, 'B1 三档计数（seen2 / heard4 / inferred2）');
a(ra.counts.unknown === 3, 'B2 判不出 3 条（trace 无迹 / hidden / 无来源）');
a(ra.levels.join(',') === 'seen,heard,inferred,unknown', 'B3 词表顺序固定');
a(ra.byOwner.threads.unknown === 1 && ra.byOwner.current.seen === 1, 'B4 byOwner 分族计数');

// ── C 自动取线轴 ──
const C = ctxOf({ threads: threadsNs, threadIndex: { build: () => ({ ok: true, lines: LINES }) } }, {});
const rc = C.WorldAxis.threadWitness.build();
a(rc.total === LINES.length, 'C1 不给 lines 时自己读 thread-index');
const D = ctxOf({}, {});
const rd = D.WorldAxis.threadWitness.build();
a(rd.ok === true && rd.total === 0, 'D1 线轴缺席时零行');
a(rd.absent.map(function (x) { return x.source; }).join(',').indexOf('thread-index') >= 0, 'D2 缺席点名 thread-index');
a(rd.absent.map(function (x) { return x.source; }).join(',').indexOf('threads.listView') >= 0, 'D3 缺席点名 threads.listView');

// ── E 有界 / 零写 ──
const E = ctxOf({ threads: threadsNs }, {});
const many = [];
for (let i = 0; i < 8; i++) many.push({ lineKey: 'x:' + i, owner: 'foreshadow', title: '线' + i });
const re = E.WorldAxis.threadWitness.build({ lines: many, cap: 3 });
a(re.lines.length === 3 && re.truncated === true && re.hidden === 5, 'E1 cap 截断如实报');
const st = { threads: [] };
const F = ctxOf({ threads: threadsNs }, st);
const before = JSON.stringify(st);
F.WorldAxis.threadWitness.build({ lines: LINES });
a(JSON.stringify(st) === before, 'E2 build 零写：store 快照逐字不变');
const code = source('engines/thread-witness.js').replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').filter(function (l) { return !/^\s*\/\//.test(l); }).join('\n');
a(code.indexOf('transact') < 0, 'E3 源码（剥注释）零 transact');
a(code.indexOf('Date.now') < 0, 'E4 源码（剥注释）不落 Date.now');

// ── G 页面 ──
function bootPage(extra) {
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = Object.assign({}, extra || {});
  vm.createContext(ctx);
  vm.runInContext(source('ui/pages/player-thread-page.js'), ctx, { filename: 'ui/pages/player-thread-page.js' });
  const Ctx = {
    esc: function (s2) { return String(s2 == null ? '' : s2).replace(/[&<>"]/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '"' }[ch];
    }); },
    sec: function (t, b) { return '<section><h3>' + t + '</h3>' + (b || '') + '</section>'; },
    empty: function (t) { return '<p class="empty">' + t + '</p>'; }
  };
  return WA.playerThreadPage.page({}, Ctx);
}
function seg(html) {
  const i = html.indexOf('<h3>我在这条线上知道多少</h3>');
  if (i < 0) return '';
  const j = html.indexOf('</section>', i);
  return html.slice(i, j < 0 ? html.length : j);
}
const IX = { build: () => ({ ok: true, lines: [
  { lineKey: 'current:c1', owner: 'current', title: '河工欠饷', visibility: 'direct', aware: 'seen' },
  { lineKey: 'current:c5', owner: 'current', title: '看不见的线', visibility: 'hidden', aware: 'hidden' },
  { lineKey: 'foreshadow:f1', owner: 'foreshadow', title: '旧铜钱', aware: 'seen' }
] }) };
const wit = ctxOf({ threads: threadsNs }, {}).WorldAxis.threadWitness;
const G1 = seg(bootPage({ threadIndex: IX, threadWitness: wit }));
a(G1.indexOf('你能感知的线 2 条') >= 0, 'G1 hidden 线不计入可感知条数');
a(G1.indexOf('亲见 1') >= 0 && G1.indexOf('推断 1') >= 0, 'G2 逐档念（direct1 + 伏笔推断1）');
a(G1.indexOf('看不见的线') < 0, 'G3 hidden 线的标题不得出现');
a(G1.indexOf('怎么知道') >= 0 && G1.indexOf('不是可不可信') >= 0, 'G4 说明「怎么知道 ≠ 可不可信」');

const G2 = seg(bootPage({}));
a(G2.indexOf('读口缺席') >= 0 && G2.indexOf('不是「你什么都不知道」') >= 0, 'G5 引擎缺席点名且不曲解');
const G3 = seg(bootPage({ threadWitness: { build: () => { throw new Error('boom-e8'); } }, threadIndex: IX }));
a(G3.indexOf('读数失败') >= 0 && G3.indexOf('boom-e8') >= 0, 'G6 抛错如实报');
const G4 = seg(bootPage({ threadWitness: wit, threadIndex: { build: () => ({ ok: true, lines: [] }) } }));
a(G4.indexOf('你能感知的线 0 条') >= 0 && G4.indexOf('不是「你没记性」') >= 0, 'G7 空线不曲解成「你没记性」');

// ── H 静态接线 ──
const idx = source('index.js'), run = source('tests/run.js'), table = source('engines/tool-diag-tables.js');
const pageSrc = source('ui/pages/player-thread-page.js');
a(idx.indexOf("'engines/thread-witness.js'") >= 0, 'H1 index.js 已登记');
a(run.indexOf("'engines/thread-witness.js'") >= 0, 'H2 tests/run.js 已登记');
a(table.indexOf("'engines/thread-witness.js': 'threadWitness'") >= 0, 'H3 tool-diag 已登记');
a(/witnessSect\(s, K\)/.test(pageSrc), 'H4 页面已并入亲历度段');
a(pageSrc.indexOf("l.aware !== 'hidden'") >= 0, 'H5 页面按 aware 过滤 hidden');

console.log('V40 EXV40-08/OPV40-05: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);