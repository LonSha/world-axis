'use strict';
/**
 * V40 EXV40-06 / OPV40-06 专项锁（v2.654.0）
 *   `thread-churn`：四源现成的戳按窗口重放 —— 只报「这轮谁被动过、现在在哪」。
 *
 * 关注四件事：**不给窗口不猜、答不出话要点名、from/by 不许编、零写**。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

// 四源夹具：threads 两桩、foreshadow 一条、eccentric 一条、sprout 一条（+ 一条暗流，必须不进本模块）。
function fixture(opt) {
  const o = opt || {};
  const currents = [
    { id: 's1', kind: 'seed', title: '后巷的药箱', stage: '候选', at: 1500, round: 7 },
    { id: 'c1', kind: 'current', title: '暗流甲', stage: 'x', visibility: 'hidden' }
  ];
  (o.extraSeeds || []).forEach(function (x) { currents.push(x); });
  const s = {
    threads: [
      { id: 't1', question: '老周还活着吗', status: 'open', updatedAt: 1000, leads: [{ claim: '有人看见他出城', polarity: 'support', weight: 1 }] },
      { id: 't2', question: '老周死在哪', status: 'resolved', updatedAt: 500, leads: [{ claim: '河滩上找到他的鞋', polarity: 'refutes', weight: 1 }] }
    ],
    memory: { foreshadows: [{ id: 'f1', content: '河工欠饷', status: 'waiting', updatedAt: 1200 }] },
    eccentricThreads: { threads: [{ id: 'e1', title: '谁在半夜敲门', stage: 'rumor_spark', updatedAt: 900 }], history: [] },
    currents: currents,
    evolution: { round: 7 }
  };
  if (o.dropThreads) delete s.threads;
  return s;
}

// ctx：桩装载真 `thread-index`（词表真源）+ 真 `thread-churn`。
//   桩的三源封装口只回传「给界面看的字段」—— 与真实现同样**不带时间戳**，
//   这正是 churn 必须读真源的原因（专锁 E 段钉住）。
function ctxOf(state, opt) {
  const o = opt || {};
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.clock = { now: () => 1700000000000 };
  if (!o.noStore) WA.store = { get: () => state };
  WA.evolution = { roundOf: () => 7 };
  WA.threads = {
    listView: () => ({ ok: true, rows: [
      { id: 't1', question: '老周还活着吗', status: 'open', leadCount: 1, support: 1, refutes: 0, net: 1 },
      { id: 't2', question: '老周死在哪', status: 'resolved', leadCount: 1, support: 0, refutes: 1, net: -1 }
    ] })
  };
  WA.eccentricThreads = { STAGE_LABELS: {}, listThreads: () => [{ id: 'e1', title: '谁在半夜敲门', stage: 'rumor_spark' }] };
  WA.threadSprout = { view: () => ({ candidates: [{ id: 's1', title: '后巷的药箱', stage: '候选' }], live: [], noise: [] }) };
  vm.createContext(ctx);
  vm.runInContext(source('engines/thread-index.js'), ctx, { filename: 'engines/thread-index.js' });
  vm.runInContext(source('engines/thread-churn.js'), ctx, { filename: 'engines/thread-churn.js' });
  return ctx;
}

const st = fixture();
const A = ctxOf(st);
const RNAME = 'threadChurn';
const ra = A.WorldAxis[RNAME].build({ round: 7 });

// ── A 基本（轮次窗） ──
a(ra.ok === true, 'A1 build ok');
a(ra.window.kind === 'round' && ra.window.value === 7, 'A2 窗口如实回显（round=7）');
a(ra.counts.touched === 1, 'A3 只命中 1 条（只有 sprout 盖了轮次戳）');
a(ra.rows[0].lineKey === 'sprout:s1', 'A4 lineKey 与 thread-index 同格式（owner:ref）');
a(ra.rows[0].stageWord === '还没上钩', 'A5 阶段词取自 thread-index 词表，不自造第二份');
a(ra.rows[0].stamp === 'round', 'A6 依据如实报（stamp=round）');
a(ra.counts.stampKinds.withRound === 1, 'A7 有轮次戳的只有 1 条');
a(ra.counts.stampKinds.withMs === 5, 'A8 有毫秒戳的 5 条（四源全算，暗流不算）');
a(ra.counts.scanned === 5, 'A9 扫过 5 条（暗流不进）');
a(ra.absent.length === 0, 'A10 四源都在：无缺席');
a(ra.gaps.length === 2 && ra.gaps[0].code === 'no-from' && ra.gaps[1].code === 'no-by', 'A11 两处结构性缺账逐条认账');
a(ra.rows.every(function (r) { return r.from === null && r.fromKnown === false && r.by === 'unknown'; }),
  'A12 每行 from=null / fromKnown=false / by=unknown（不编历史）');

// ── B 不给窗口就不猜 ──
const rb = A.WorldAxis[RNAME].build();
a(rb.ok === false && rb.reason === 'no-window', 'B1 不给窗口 ⇒ ok:false / no-window');
a(rb.rows.length === 0, 'B2 不给窗口 ⇒ 零行（不拿「最近改的」冒充「本轮动的」）');
a(String(rb.hint).indexOf('本轮动的线') >= 0, 'B3 hint 说清「最近改的」不是「本轮动的」');

// ── C 时间窗 ──
const rc = A.WorldAxis[RNAME].build({ since: 1000 });
a(rc.ok === true && rc.window.kind === 'since' && rc.window.value === 1000, 'C1 since 窗口回显');
a(rc.counts.touched === 3, 'C2 since=1000 命中 3 条（e1 900 / t2 500 不算）');
a(rc.rows[0].lineKey === 'sprout:s1' && rc.rows[1].lineKey === 'foreshadow:f1' && rc.rows[2].lineKey === 'threads:t1',
  'C3 最近的在前（1500 → 1200 → 1000）');
a(rc.blind.length === 0, 'C4 四源都有毫秒戳 ⇒ 时间窗下无盲账');

// ── D 判窗口用同一把尺子（不做模糊/近似） ──
const rd = A.WorldAxis[RNAME].build({ round: '7' });
a(rd.counts.touched === 1, 'D1 数字字符串归一（`"7"` 与 `7` 同一把尺子，不是模糊匹配）');
const rd2 = A.WorldAxis[RNAME].build({ round: 7.5 });
a(rd2.counts.touched === 0, 'D2 7.5 不等于 7（不做「差不多这轮」）');
const stNear = fixture({ extraSeeds: [{ id: 's9', kind: 'seed', title: '隔壁的灯', stage: '候选', at: 1600, round: 6 }] });
const D3 = ctxOf(stNear);
const rd3 = D3.WorldAxis[RNAME].build({ round: 7 });
a(rd3.rows.every(function (r) { return r.lineKey !== 'sprout:s9'; }), 'D3 第 6 轮的不混进第 7 轮（不 proximity）');

// ── E 暗流不进本模块 ──
const re = A.WorldAxis[RNAME].build({ since: 0 });
a(re.rows.every(function (r) { return r.owner !== 'current'; }), 'E1 暗流不出现在任何一行');
a(String(A.WorldAxis[RNAME].SCOPE.excluded.current || '').length > 0, 'E2 EXCLUDED 里写明暗流为什么不进');
a(A.WorldAxis[RNAME].SCOPE.owners().indexOf('current') < 0, 'E3 SCOPE.owners() 不含 current（名单取自 thread-index）');
a(A.WorldAxis[RNAME].SCOPE.owners().length === 4, 'E4 剩下四源（foreshadow / threads / eccentric / sprout）');

// ── F 盲账逐条点名 / 缺席 / 读不到 ──
a(ra.blind.length === 3, 'F1 轮次窗下 3 类账答不出话（threads / foreshadow / eccentric）');
a(ra.blind.every(function (x) { return String(x.why).indexOf('没有轮次戳') >= 0 && x.canAnswer === 'since'; }),
  'F2 每类盲账说明理由并指出「按时间窗问」才答得出');
a(ra.blind.map(function (x) { return x.owner; }).sort().join(',') === 'eccentric,foreshadow,threads', 'F3 盲账点名逐条（不缩成一句「部分不可用」）');
const F = ctxOf(fixture({ dropThreads: true }));
const rf = F.WorldAxis[RNAME].build({ round: 7 });
a(rf.absent.some(function (x) { return x.source === 'threads'; }), 'F4 threads 容器不在 ⇒ 缺席点名');
a(rf.absent.every(function (x) { return String(x.why).indexOf('不等于') >= 0; }), 'F5 缺席理由写明「不等于没动过」');
const G0 = ctxOf(fixture(), { noStore: true });
const rg0 = G0.WorldAxis[RNAME].build({ round: 7 });
a(rg0.ok === false && rg0.reason === 'store-absent', 'F6 读不到世界快照 ⇒ store-absent（不落成空态）');

// ── G 有界 ──
const seeds = [];
for (let i = 0; i < 5; i++) seeds.push({ id: 'm' + i, kind: 'seed', title: '支线' + i, stage: '候选', at: 2000 + i, round: 7 });
const G = ctxOf(fixture({ extraSeeds: seeds }));
const rg = G.WorldAxis[RNAME].build({ round: 7, cap: 2 });
a(rg.rows.length === 2 && rg.truncated === true && rg.hidden === 4, 'G1 cap 截断如实报（2 行 / hidden 4）');
a(rg.counts.touched === 6, 'G2 截断不虚报命中数（touched 仍为 6）');

// ── H 零写 ──
const H = ctxOf(fixture());
const before = JSON.stringify(H.WorldAxis.store.get());
H.WorldAxis[RNAME].build({ round: 7 });
H.WorldAxis[RNAME].build({ since: 0 });
a(JSON.stringify(H.WorldAxis.store.get()) === before, 'H1 build 零写：store 快照逐字不变');
const code = source('engines/thread-churn.js').replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').filter(function (l) { return !/^\s*\/\//.test(l); }).join('\n');
a(code.indexOf('transact') < 0, 'H2 源码（剥注释）零 transact');
a(code.indexOf('Date.now') < 0, 'H3 源码（剥注释）不落 Date.now');
a(code.indexOf('prevStage') < 0 && code.indexOf('guessFrom') < 0, 'H4 没有「猜上一阶段」的通道（不许有）');

// ── I 接线 ──
const idx = source('index.js'), run = source('tests/run.js'), table = source('engines/tool-diag-tables.js');
const page = source('ui/pages/player-thread-page.js');
a(idx.indexOf("'engines/thread-churn.js'") >= 0, 'I1 index.js 已登记');
a(run.indexOf("'engines/thread-churn.js'") >= 0, 'I2 tests/run.js 已登记');
a(table.indexOf("'engines/thread-churn.js': 'threadChurn'") >= 0, 'I3 tool-diag 已登记');
a(page.indexOf('function churnSect') >= 0, 'I4 线索页有 churnSect');
a(page.indexOf('churnSect(s, K)') >= 0, 'I5 线索页 body 已接入');
a(page.indexOf('世界这轮没碰线') >= 0, 'I6 空轮说「世界这轮没碰线」');
a(page.indexOf('「问不出」不是「世界没碰线」') >= 0, 'I7 有空账时不许说「没碰线」');
a(page.indexOf("roundOf") >= 0 && page.indexOf('也不拿毫秒戳冒充轮次') >= 0, 'I8 轮次读不到就不猜（不拿毫秒戳冒充）');
a(source('engines/thread-churn.js').indexOf("VERSION = '2.654.0'") >= 0, 'I9 引擎版本 2.654.0');
a(page.indexOf("VERSION = '2.654.0'") >= 0, 'I10 页面版本 2.654.0');

console.log('V40 EXV40-06 / OPV40-06: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);