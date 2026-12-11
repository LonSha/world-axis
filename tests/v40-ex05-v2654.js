'use strict';
/**
 * V40 EXV40-05 专项锁（v2.654.0）
 *   `thread-conflict`：同一对象下两案证据反向 —— 只列对、不裁决、不删案。
 *
 * 关注四件事：**单边不算、逐字相等才算、缺席不冒充没有、零写**。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

function ctxOf(state) {
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.clock = { now: () => 1700000000000 };
  WA.store = { get: () => state };
  vm.createContext(ctx);
  vm.runInContext(source('engines/thread-conflict.js'), ctx, { filename: 'engines/thread-conflict.js' });
  return ctx;
}

const state = {
  threads: [
    { id: 't1', subject: '老周', question: '老周还活着吗', status: 'open',
      leads: [{ claim: '有人看见他出城', polarity: 'support' }, { claim: '城门记录有他', polarity: 'support' }] },
    { id: 't2', subject: '老周', question: '老周死在哪', status: 'open',
      leads: [{ claim: '河滩上找到他的鞋', polarity: 'refute' }] },
    { id: 't3', subject: '王屠户', question: '王屠户的刀哪去了', status: 'open',
      leads: [{ claim: '刀在灶台下', polarity: 'support' }] },
    { id: 't4', subject: '王屠户', question: '王屠户夜里出门', status: 'open',
      leads: [{ claim: '邻居也见他出门', polarity: 'support' }] },
    { id: 't5', subject: ' 老周 ', question: '空格不同算不同对象', status: 'open',
      leads: [{ claim: '另一说法', polarity: 'refute' }] },
    { id: 't6', question: '没有对象', status: 'open', leads: [{ claim: '无主案', polarity: 'support' }] }
  ]
};

// ── A 基本检测 ──
const A = ctxOf(state);
const ra = A.WorldAxis.threadConflict.build();
a(ra.ok === true, 'A1 build ok');
a(ra.counts.pairs === 2, 'A2 报出 2 对（老周组：t1↔t2、t1↔t5；t2↔t5 两边都是反证，按「单边不算」不报）');
a(ra.counts.casesScanned === 5, 'A3 扫过 5 桩（无 subject 的那桩不算）');
a(ra.pairs[0].a.caseId === 't1' && ra.pairs[0].b.caseId === 't2', 'A4 对子两侧各自点名');
a(ra.pairs[0].a.support === 2 && ra.pairs[0].b.refutes === 1, 'A5 两侧极性计数');
a(ra.pairs[0].a.claims.indexOf('有人看见他出城') >= 0, 'A6 带代表说法（可核对）');
a(ra.verdict === 'not-adjudicated', 'A7 明确「不裁决」');

// ── B 单边不算 ──
const B = ctxOf({ threads: state.threads.filter(function (t) { return t.id === 't3' || t.id === 't4'; }) });
const rb = B.WorldAxis.threadConflict.build();
a(rb.counts.pairs === 0 && rb.counts.multiCaseSubjects === 1, 'B1 两案都偏支持 ⇒ 不是冲突');

const C = ctxOf({ threads: [
  { id: 'x1', subject: '同一人', question: 'A', leads: [{ claim: 'a', polarity: 'support' }, { claim: 'b', polarity: 'refute' }] },
  { id: 'x2', subject: '同一人', question: 'B', leads: [{ claim: 'c', polarity: 'refute' }] }
] });
const rc = C.WorldAxis.threadConflict.build();
a(rc.counts.pairs === 0, 'C1 一边自己就打架（双向）⇒ 不判跨案反向（不替案内净分作主）');

// ── D 对象必须逐字相等 ──
const D = ctxOf({ threads: [
  { id: 'y1', subject: '老周', question: 'A', leads: [{ claim: 'a', polarity: 'support' }] },
  { id: 'y2', subject: '老周 ', question: 'B', leads: [{ claim: 'b', polarity: 'refute' }] }
] });
const rd = D.WorldAxis.threadConflict.build();
a(rd.counts.pairs === 1 && rd.counts.multiCaseSubjects === 1,
  'D1 「老周」与「老周 」首尾空白 trim 后同组（trim 是排版卫生，不是语义归一）');
a(rd.pairs[0] && rd.pairs[0].subject === '老周', 'D2 报出的组名是 trim 干净的那个写法');
const D2 = ctxOf({ threads: [
  { id: 'z1', subject: '老周', question: 'A', leads: [{ claim: 'a', polarity: 'support' }] },
  { id: 'z2', subject: '老周氏', question: 'B', leads: [{ claim: 'b', polarity: 'refute' }] },
  { id: 'z3', subject: '周老', question: 'C', leads: [{ claim: 'c', polarity: 'refute' }] }
] });
const rd2 = D2.WorldAxis.threadConflict.build();
a(rd2.counts.pairs === 0, 'D3 「老周」与「老周氏」「周老」都不同组（不做包含/倒序等同音式归一）');

// ── E 缺席 / 无冲突 ──
const E = ctxOf({});
const re = E.WorldAxis.threadConflict.build();
a(re.ok === true && re.counts.pairs === 0, 'E1 没立过案：零对');
a(re.absent.length === 1 && re.absent[0].source === 'threads', 'E2 缺席点名 threads');
a(re.absent[0].why.indexOf('不是「没有冲突」') >= 0, 'E3 缺席不冒充「没有冲突」');
const F = ctxOf({ threads: [] });
const rf = F.WorldAxis.threadConflict.build();
a(rf.absent.length === 0 && rf.counts.pairs === 0, 'F1 有空数组时零对、无缺席');

// ── G 有界 / 零写 ──
const many = [];
for (let i = 0; i < 8; i++) {
  many.push({ id: 'a' + i, subject: '同一个对象', question: 'A' + i, leads: [{ claim: 's' + i, polarity: 'support' }] });
  many.push({ id: 'b' + i, subject: '同一个对象', question: 'B' + i, leads: [{ claim: 'r' + i, polarity: 'refute' }] });
}
const G = ctxOf({ threads: many });
const rg = G.WorldAxis.threadConflict.build({ cap: 5 });
a(rg.pairs.length === 5 && rg.truncated === true, 'G1 cap 截断如实报');
a(rg.counts.pairs === 64, 'G2 组合数 64 对（8×8，不合并）');
const H = ctxOf(state);
const before = JSON.stringify(state);
H.WorldAxis.threadConflict.build();
a(JSON.stringify(state) === before, 'H1 build 零写：store 快照逐字不变');
const code = source('engines/thread-conflict.js').replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').filter(function (l) { return !/^\s*\/\//.test(l); }).join('\n');
a(code.indexOf('transact') < 0, 'H2 源码（剥注释）零 transact');
a(code.indexOf('Date.now') < 0, 'H3 源码（剥注释）不落 Date.now');

// ── I 接线 ──
const idx = source('index.js'), run = source('tests/run.js'), table = source('engines/tool-diag-tables.js');
const pulse = source('ui/pages/overview-world-pulse.js');
a(idx.indexOf("'engines/thread-conflict.js'") >= 0, 'I1 index.js 已登记');
a(run.indexOf("'engines/thread-conflict.js'") >= 0, 'I2 tests/run.js 已登记');
a(table.indexOf("'engines/thread-conflict.js': 'threadConflict'") >= 0, 'I3 tool-diag 已登记');
a(/conflictSect\(\) \+ stageSect/.test(pulse), 'I4 概览已并入线冲突段');
a(pulse.indexOf('本段不裁决') >= 0, 'I5 概览写明不裁决');

console.log('V40 EXV40-05: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);