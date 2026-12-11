'use strict';
/**
 * V40 EXV40-07 / OPV40-14 专项锁（v2.654.0）
 *   `thread-digest`：每根线一句话 —— **抄**，不是写。
 *   设置页「线轴说明」：讲口径，**不给开关**。
 *
 * 关注三件事：**缺字段不拼半句、「最近一条」只认 owner 读口、说明不夹带概率**。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

function fixture(opt) {
  const o = opt || {};
  const s = {
    threads: [{ id: 't1', question: '老周还活着吗', status: 'open',
      leads: [{ claim: '有人看见他出城', polarity: 'support', weight: 1 }] }],
    memory: { foreshadows: [
      { id: 'f1', content: '河工欠饷', status: 'waiting' },
      { id: 'f2', status: 'waiting' }                                  // 两个标题字段都没有
    ] },
    eccentricThreads: { threads: [{ id: 'e1', title: '谁在半夜敲门', stage: 'rumor_spark' }], history: [] },
    currents: [
      { id: 's1', kind: 'seed', title: '后巷的药箱', stage: '候选' },
      { id: 'c2', title: '无阶段的暗流' }                                // stage 为空
    ]
  };
  if (o.minimal) { delete s.memory; delete s.threads; }
  return s;
}

function ctxOf(state, opt) {
  const o = opt || {};
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.clock = { now: () => 1700000000000 };
  WA.store = { get: () => state };
  WA.threads = {
    listView: () => ({ ok: true, rows: [
      { id: 't1', question: '老周还活着吗', status: 'open', leadCount: 1, support: 1, refutes: 0, net: 1,
        lastLead: '有人看见他出城' }
    ] })
  };
  WA.eccentricThreads = { STAGE_LABELS: {}, listThreads: () => [{ id: 'e1', title: '谁在半夜敲门', stage: 'rumor_spark' }] };
  WA.threadSprout = { view: () => ({ candidates: [{ id: 's1', title: '后巷的药箱', stage: '候选' }], live: [], noise: [] }) };
  vm.createContext(ctx);
  if (!o.noIndex) vm.runInContext(source('engines/thread-index.js'), ctx, { filename: 'engines/thread-index.js' });
  vm.runInContext(source('engines/thread-digest.js'), ctx, { filename: 'engines/thread-digest.js' });
  return ctx;
}

const A = ctxOf(fixture());
const ra = A.WorldAxis.threadDigest.build({ cap: 60 });
const row = function (k) { return (ra.rows || []).filter(function (x) { return x.lineKey === k; })[0] || null; };

// ── A 一句话 = 抄 ──
a(ra.ok === true, 'A1 build ok');
a(row('threads:t1') && row('threads:t1').sentence === '老周还活着吗（还在查） · 最近：有人看见他出城',
  'A2 悬案一句：标题（阶段词）· 最近：<lastLead>');
a(row('threads:t1').recentKnown === true && row('threads:t1').recent === '有人看见他出城', 'A3 最近一条来自 listView().lastLead');
a(row('sprout:s1').recentKnown === false && row('sprout:s1').recent === null, 'A4 支线没有「最近一条」⇒ recentKnown:false');
a(String(row('sprout:s1').recentWhy).indexOf('诞生轮次') >= 0, 'A5 没有就说为什么没有（逐源理由）');
a(row('sprout:s1').sentence === '后巷的药箱（还没上钩）', 'A6 没有最近一条时句子只到阶段为止（不拿标题冒充线索）');
a(ra.counts.withRecent === 1, 'A7 只有悬案一家有「最近一条」');
a(ra.counts.lines === 6, 'A8 六条线（含一条无标题、一条无阶段）');

// ── B 缺字段不拼半句 ──
a(row('foreshadow:f2') && row('foreshadow:f2').complete === false, 'B1 无标题 ⇒ complete:false');
a(row('foreshadow:f2').missing.join(',') === 'title', 'B2 missing 精确到字段名（title）');
a(row('foreshadow:f2').sentence === '', 'B3 缺字段就交白句，不拼「（未知）」');
a(row('current:c2') && row('current:c2').missing.join(',') === 'stage', 'B4 无阶段 ⇒ missing stage');
a(ra.insufficient.length === 2, 'B5 insufficient 逐条列出（2 条）');
a(ra.insufficient.every(function (x) { return String(x.why).indexOf('缺字段就不拼半句') >= 0; }), 'B6 insufficient 说明「不拼半句」');
a(ra.counts.complete === 4 && ra.counts.insufficient === 2, 'B7 计数分得清「完整」与「缺字段」');

// ── C 不夹带概率 / 分支 ──
const rText = JSON.stringify(ra.rows.map(function (x) { return x.sentence; }));
a(rText.indexOf('%') < 0 && rText.indexOf('概率') < 0 && rText.indexOf('分支') < 0, 'C1 句子面不含概率/分支字样');
const code = source('engines/thread-digest.js').replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').filter(function (l) { return !/^\s*\/\//.test(l); }).join('\n');
a(code.indexOf('Math.random') < 0, 'C2 源码（剥注释）不含随机数');
a(code.indexOf('transact') < 0, 'C3 源码（剥注释）零 transact');
a(code.indexOf('Date.now') < 0, 'C4 源码（剥注释）不落 Date.now');

// ── D 缺席 / 有界 / 零写 ──
const D = ctxOf(fixture({ minimal: true }));
const rd = D.WorldAxis.threadDigest.build({});
a(rd.ok === true && rd.rows.length === 4, 'D1 缺一源不拖垮其余（伏笔缺席，其余四源各出 1 条 = 4 条）');
a(rd.absent.length === 1 && rd.absent[0].source === 'foreshadow', 'D2 缺席逐条点名（透传 thread-index 的 absent，只点伏笔）');
const E = ctxOf(fixture(), { noIndex: true });
const re = E.WorldAxis.threadDigest.build({});
a(re.ok === false && re.reason === 'index-absent', 'D3 线轴没接上 ⇒ index-absent（不是「没有线」）');
a(String(re.absent[0].why).indexOf('不是「没有线」') >= 0, 'D4 缺席理由写明不是「没有线」');
const rg = A.WorldAxis.threadDigest.build({ cap: 2 });
a(rg.rows.length === 2 && rg.truncated === true && rg.hidden === 4, 'D5 cap 截断如实报');
const before = JSON.stringify(A.WorldAxis.store.get());
A.WorldAxis.threadDigest.build({});
a(JSON.stringify(A.WorldAxis.store.get()) === before, 'D6 build 零写：store 快照逐字不变');

// ── E 设置页「线轴说明」 ──
const set = source('ui/settings.js');
a(set.indexOf('function threadAxisDocHtml') >= 0, 'E1 设置页有 threadAxisDocHtml');
a(set.indexOf('+ threadAxisDocHtml()') >= 0, 'E2 已拼进玩家面设置页');
a(set.indexOf('这里不估概率') >= 0, 'E3 说明里写明「不估概率」');
a(set.indexOf('不列「一共有多少条分支」') >= 0, 'E4 说明里写明不列分支全集');
a(set.indexOf('线也不会被合并') >= 0, 'E5 说明里写明不合并');
a(set.indexOf('阶段词是各自账上的原词') >= 0, 'E6 说明里写明阶段词不是统一刻度');
const fnBody = (function () {
  const i = set.indexOf('function threadAxisDocHtml');
  const j = set.indexOf('function playerSettingsHtml');
  return set.slice(i, j);
})();
a(fnBody.indexOf('<input') < 0 && fnBody.indexOf('checkbox') < 0 && fnBody.indexOf('<select') < 0,
  'E7 这一格没有任何控件（线不是可关的玩法）');
a(fnBody.indexOf('未装载') >= 0, 'E8 读口缺席时说明「未装载」，不假装有内容');

// ── F 接线 ──
const idx = source('index.js'), run = source('tests/run.js'), table = source('engines/tool-diag-tables.js');
a(idx.indexOf("'engines/thread-digest.js'") >= 0, 'F1 index.js 已登记');
a(run.indexOf("'engines/thread-digest.js'") >= 0, 'F2 tests/run.js 已登记');
a(table.indexOf("'engines/thread-digest.js': 'threadDigest'") >= 0, 'F3 tool-diag 已登记');
a(source('engines/thread-digest.js').indexOf("VERSION = '2.654.0'") >= 0, 'F4 引擎版本 2.654.0');
const pg = source('ui/pages/player-thread-page.js');
a(pg.indexOf('WA.threadDigest.build') >= 0, 'F5 线索页汇总行真的读 threadDigest（不是零读 ns）');
a(pg.indexOf('线轴顺序，不是重要性排序') >= 0, 'F6 次序写明是线轴顺序（不冒充「最重要的那条」）');

console.log('V40 EXV40-07 / OPV40-14: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);