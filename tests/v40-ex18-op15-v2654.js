'use strict';
/**
 * V40 EXV40-18 + OPV40-15 专项锁（v2.654.0）· 第 35 + 16 期（互换已记档）
 *   `thread-export`：导出**即**快照 —— 零写、白名单抄字段、不完整就说完整不了、指纹只对行内容。
 *   工具页：模块不在 / 被拒 / 截断 / 空账 四件事各说各的，一句都不许合并。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function state() {
  return {
    threads: [{ id: 't1', question: '老周还活着吗', status: 'open' }],
    memory: { foreshadows: [{ id: 'f1', content: '河工欠饷', status: 'waiting' }] },
    eccentricThreads: { threads: [], history: [] },
    currents: [
      { id: 'c1', title: '县衙的账', stage: 'active', visibility: 'hidden' },
      { id: 's1', kind: 'seed', title: '后巷的药箱', stage: '候选' }
    ]
  };
}
function ctxOf(opt) {
  const o = opt || {};
  const st = o.state || state();
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.clock = { now: function () { return o.at === undefined ? 1700000000000 : o.at; } };
  WA.store = o.noStore ? undefined : {
    get: function () { return st; },
    // 导出是零写：只要它敢开一次 transact，这里立刻炸 —— 用真事务计数证明不了「没写」。
    transact: function () { throw new Error('export-must-not-transact'); }
  };
  WA.threads = { listView: function () { return { ok: true, rows: [{ id: 't1', question: '老周还活着吗', status: 'open', leadCount: 1, support: 1, refutes: 0, net: 1 }] }; } };
  WA.eccentricThreads = { STAGE_LABELS: { rumor_spark: '风声' }, listThreads: function () { return [{ id: 'e1', title: '半夜敲门', stage: 'rumor_spark', leads: [] }]; } };
  WA.threadSprout = { view: function () { return { candidates: [{ id: 'sp1', title: '药箱', hook: 'h', cost: 'c' }], live: [], noise: [] }; } };
  vm.createContext(ctx);
  if (!o.noIndex) vm.runInContext(source('engines/thread-index.js'), ctx, { filename: 'engines/thread-index.js' });
  if (o.index) WA.threadIndex = o.index;
  vm.runInContext(source('engines/thread-export.js'), ctx, { filename: 'engines/thread-export.js' });
  return ctx;
}
// ── A 零写 / 真读索引 ──
const A = ctxOf();
const s0 = JSON.stringify(A.WorldAxis.store.get());
const calls = { n: 0 };
const inner = A.WorldAxis.threadIndex.build;
A.WorldAxis.threadIndex.build = function (o2) { calls.n++; return inner(o2); };
const ra = A.WorldAxis.threadExport.build({});
a(ra.ok === true, 'A1 导出成功');
a(JSON.stringify(A.WorldAxis.store.get()) === s0, 'A2 四本账逐字未变（零写）');
a(calls.n === 1, 'A3 只问索引一次（不自拼第二份账）');
a(ra.counts.total === 5 && ra.lines.length === 5, 'A4 行数与索引一致（5 条）');
a(A.WorldAxis.store.transact.toString().indexOf('export-must-not-transact') >= 0, 'A5 夹具的事务是「一开就炸」（证明 A2 不是假绿）');
a(A.WorldAxis.threadExport.VERSION === '2.654.0', 'A6 版本 2.654.0');
// ── B 白名单抄字段（行上多出来的东西不带出去） ──
const rich = {
  lineKey: 'threads:zz', owner: 'threads', ref: 'zz', title: '私货测试', stage: 'open', stageWord: '未结',
  active: true, visibility: 'known', aware: 'seen',
  dirty: '内部脏字段', fn: function () {}, deep: { a: { b: 1 } },
  evidence: { leadCount: 2, net: 0.5, secret: { x: 1 }, tags: ['a'], flag: false }
};
const B = ctxOf({ index: { build: function () { return { ok: true, lines: [rich], counts: { total: 1 }, absent: [], truncated: false, hidden: 0 }; } } });
const rb = B.WorldAxis.threadExport.build({});
const row = rb.lines[0];
a(rb.ok === true && rb.lines.length === 1, 'B1 白捡一行');
a(row.dirty === undefined && row.fn === undefined && row.deep === undefined, 'B2 行上多出来的东西一个都没带出去');
a(row.evidence && row.evidence.leadCount === 2 && row.evidence.net === 0.5, 'B3 evidence 的标量留着');
a(row.evidence.secret === undefined && row.evidence.tags === undefined, 'B4 evidence 的第二层（对象/数组）不带');
a(row.evidence.flag === false, 'B5 布尔值不因「假」被当成空丢掉');
a(Object.keys(row).join(',') === 'lineKey,owner,ref,title,stage,stageWord,active,visibility,aware,evidence', 'B6 键序固定（指纹稳定靠它）');
const B2 = ctxOf({ index: { build: function () { return { ok: true, lines: [{ lineKey: 'x:1', owner: 'x' }], counts: { total: 1 }, absent: [], truncated: false, hidden: 0 }; } } });
const rb2 = B2.WorldAxis.threadExport.build({});
a(rb2.lines[0].evidence === undefined, 'B7 没有证据就不写一个空壳 evidence');
a(rb2.lines[0].visibility === 'unknown' && rb2.lines[0].aware === 'unknown', 'B8 缺字段报 unknown（不编一个档）');
// ── C 拒收 / 抛错（不落成空态） ──
const C = ctxOf({ noIndex: true });
const rc = C.WorldAxis.threadExport.build({});
a(rc.ok === false && rc.reason === 'index-absent', 'C1 没有索引 ⇒ index-absent');
a(rc.why.indexOf('不是「线轴是空的」') >= 0, 'C2 写明「不是空的」');
a(Array.isArray(rc.lines) && rc.lines.length === 0, 'C3 被拒时 lines 是空数组（不是 undefined）');
const D = ctxOf({ index: { build: function () { throw new Error('boom-case'); } } });
const rd = D.WorldAxis.threadExport.build({});
a(rd.ok === false && rd.reason === 'index-throw', 'C4 索引抛错 ⇒ index-throw');
a(rd.why.indexOf('boom-case') >= 0, 'C5 抛错原文带出来（不吞成「未知」）');
a(D.WorldAxis.threadExport.build({}).counts && Object.keys(D.WorldAxis.threadExport.build({}).counts).length === 0,
  'C6 抛错时 counts 为空（不拿零当读数）');
const E = ctxOf({ index: { build: function () { return { ok: false }; } } });
a(E.WorldAxis.threadExport.build({}).reason === 'index-unavailable', 'C7 索引说不出理由 ⇒ index-unavailable（不冒充 ok）');
const F = ctxOf({ index: { build: function () { return { ok: false, reason: 'store-absent' }; } } });
a(F.WorldAxis.threadExport.build({}).reason === 'store-absent', 'C8 上游拒收码原样透传');
// ── D 不完整就说完整不了 ──
const G = ctxOf();
const rg = G.WorldAxis.threadExport.build({ cap: 2 });
a(rg.truncated === true && rg.hidden === 3, 'D1 cap 截断：hidden 报未抄条数');
a(rg.counts.total === 5 && rg.lines.length === 2, 'D2 截断不虚报总数');
a(rg.complete === false, 'D3 截断的快照不叫完整');
const H = ctxOf({ index: { build: function () { return { ok: true, lines: [], counts: { total: 0 }, absent: [{ source: 'sprout', why: 'view 未返回对象' }], truncated: false, hidden: 0 }; } } });
const rh = H.WorldAxis.threadExport.build({});
a(rh.complete === false && rh.absent.length === 1, 'D4 缺源 ⇒ 不完整 + 逐条点名');
a(rh.absent[0].source === 'sprout' && rh.absent[0].why === 'view 未返回对象', 'D5 缺失理由原样带出');
a(rh.ok === true && rh.counts.total === 0, 'D6 空账是 ok 的（与「导不出」分开）');
const I = ctxOf();
a(I.WorldAxis.threadExport.build({}).complete === true, 'D7 四源都答话且不截断 ⇒ complete:true');
// ── E 指纹只对行内容 ──
const J = ctxOf();
const rj1 = J.WorldAxis.threadExport.build({});
const rj2 = J.WorldAxis.threadExport.build({});
a(/^[0-9a-f]{8}$/.test(rj1.digest), 'E1 指纹是 8 位十六进制');
a(rj1.digest === rj2.digest, 'E2 同一份账再导指纹相同');
J.WorldAxis.store.get().memory.foreshadows[0].content = '河工欠饷（改过）';
const rj3 = J.WorldAxis.threadExport.build({});
a(rj3.digest !== rj1.digest, 'E3 账一动指纹就变');
const K = ctxOf({ at: 1800000000000 });
a(K.WorldAxis.threadExport.build({}).digest === ctxOf().WorldAxis.threadExport.build({}).digest, 'E4 换时钟不换指纹（at 不进指纹）');
a(K.WorldAxis.threadExport.build({}).at === 1800000000000, 'E5 at 取 clock');
const L = ctxOf({ at: 0 });
a(L.WorldAxis.threadExport.build({}).atKnown === false, 'E6 读不到时钟 ⇒ atKnown:false（不编时刻）');
const M = ctxOf();
a((function () { try { JSON.parse(M.WorldAxis.threadExport.toJSON({})); return true; } catch (e) { return false; } })(), 'E7 toJSON 是合法 JSON（下载出口能用）');
// ── F counts 对得上 ──
const rl = ctxOf().WorldAxis.threadExport.build({});
function sumObj(o2) { let n = 0; Object.keys(o2 || {}).forEach(function (k) { n += o2[k]; }); return n; }
a(sumObj(rl.counts.byOwner) === rl.counts.total, 'F1 按账条数之和 = 总数');
a(sumObj(rl.counts.byAware) === rl.counts.total, 'F2 按感知档之和 = 总数');
a(sumObj(rl.counts.byStage) === rl.counts.listed, 'F3 按阶段词之和 = 实列数');
a(rl.counts.active === 5, 'F4 活跃条数数得对（5 条都还在走）');
// ── G 工具页接线（四件事各说各的） ──
const page = source('ui/pages/tools-page.js'), panel = source('ui/panel.js'), table = source('engines/tool-diag-tables.js');
a(page.indexOf('id="wa-thx-dl"') >= 0, 'G1 工具页渲染了「导出线轴快照」按钮');
a(page.indexOf('id="wa-thx-out"') >= 0, 'G2 工具页有出口节点');
a(panel.indexOf("on('#wa-thx-dl'") >= 0, 'G3 按钮真绑定');
a(panel.indexOf('WA.threadExport.build') >= 0, 'G4 绑定真的调 build（不是零读）');
a(panel.indexOf('线导出模块未装载') >= 0, 'G5 缺席态：说「未装载」');
a(panel.indexOf('线轴导出被拒') >= 0, 'G6 被拒态：说「被拒 ≠ 没有线」');
a(panel.indexOf('已截断：另有') >= 0, 'G7 截断态：报未抄条数');
a(panel.indexOf('四本账都还没有线') >= 0, 'G8 空态：说「空账」');
a(panel.indexOf('下载没发生') >= 0, 'G9 下载失败与「没算出快照」分开写');
const segStart = panel.indexOf('const thxOut');
const seg = panel.slice(segStart, panel.indexOf("on('#wa-audit-vol'", segStart) >= 0 ? panel.indexOf("on('#wa-audit-vol'", segStart) : segStart + 4000);
a(seg.indexOf('createObjectURL') < 0, 'G10 下载复用既有出口（这一段不自己写 Blob/URL）');
a(seg.indexOf('toolSnapshot.download') >= 0, 'G11 下载走 toolSnapshot.download(payload)');
a(seg.indexOf('wa-thx-out') >= 0 && seg.indexOf('innerHTML') >= 0, 'G12 结果真写进出口节点');
a(table.indexOf("'wa-thx-dl', 'wa-thx-out',") >= 0, 'G13 守卫表登记了两枚 id（渲染↔绑定↔登记三件齐做）');
// ── H 登记次序与源码纪律 ──
const idx = source('index.js'), run = source('tests/run.js');
a(idx.indexOf("'engines/thread-export.js'") >= 0, 'H1 index.js 已登记');
a(run.indexOf("'engines/thread-export.js'") >= 0, 'H2 tests/run.js 已登记');
a(table.indexOf("'engines/thread-export.js': 'threadExport'") >= 0, 'H3 tool-diag 已登记');
a(idx.indexOf("'engines/thread-anchor.js'") < idx.indexOf("'engines/thread-export.js'"), 'H4 导出排在锚之后（只读链路的装载次序成立）');
const code = source('engines/thread-export.js').replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').filter(function (l) { return !/^\s*\/\//.test(l); }).join('\n');
a(code.indexOf('Date.now') < 0, 'H5 不落 Date.now');
a(code.indexOf('Math.random') < 0, 'H6 不含随机数');
a(code.indexOf('draft.threads') < 0 && code.indexOf('draft.currents') < 0 && code.indexOf('draft.memory') < 0,
  'H7 源码里没有对四源键的赋值（导出不是迁移）');
a(code.indexOf('transact') < 0, 'H8 源码里根本没有 transact 这个词');
console.log('V40 EXV40-18/OPV40-15: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);
