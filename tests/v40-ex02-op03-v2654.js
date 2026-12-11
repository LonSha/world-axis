'use strict';
/**
 * V40 EXV40-02 / OPV40-03 专项锁（v2.654.0）
 *   EXV40-02 `thread-index`：五源只读归一（伏笔 / 悬案 / 怪谈 / 支线 / 暗流）
 *   OPV40-03 概览「世界脉搏」线轴一行
 *
 * 关注四件事：**不合并、不写、不猜感知档、缺席点名**。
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
  WA.store = WA.store || { get: () => state };
  vm.createContext(ctx);
  vm.runInContext(source('engines/thread-index.js'), ctx, { filename: 'engines/thread-index.js' });
  return ctx;
}

const state = {
  memory: { foreshadows: [
    { id: 'f1', status: 'waiting', content: '一枚旧铜钱' },
    { id: 'f2', status: 'triggered', content: '井边的笑声' }
  ] },
  threads: [],
  eccentricThreads: { threads: [] },
  currents: [
    { id: 'c1', title: '河工欠饷', stage: '延展', visibility: 'known', summary: '河工三个月没领到钱' },
    { id: 'c2', title: '盐引暗盘', stage: '成形', visibility: 'hidden', summary: '内幕' },
    { id: 'c3', title: '田埂新土', stage: '起线', visibility: 'trace', public_trace: '田埂上有新土' },
    { id: 'c4', title: '没有痕迹的线', stage: '起线', visibility: 'trace' },
    { id: 'c5', title: '旧账', stage: '已结束', visibility: 'public', summary: '结完了' },
    { id: 'sd_1', kind: 'seed', title: '后巷药箱', stage: '候选', visibility: 'trace' }
  ]
};
const full = ctxOf({
  threads: { listView: () => ({ ok: true, rows: [
    { id: 't1', question: '谁在敲门', status: 'open', leadCount: 2, support: 90, refutes: 40, net: 50 },
    { id: 't2', question: '旧案', status: 'resolved', leadCount: 1, support: 60, refutes: 0, net: 60 }
  ], counts: {}, total: 2, truncated: false }) },
  eccentricThreads: {
    STAGE_LABELS: { rumor_spark: '风声起端', entanglement: '卷入', settled: '市井化解' },
    listThreads: () => ([
      { id: 'e1', title: '王屠户的怪癖', stage: 'entanglement', leads: [{}, {}] },
      { id: 'e2', title: '旧事', stage: 'settled', leads: [] }
    ]) },
  threadSprout: { view: () => ({
    candidates: [{ id: 's1', title: '后巷的药箱', hook: '有人把药箱落在你门口', cost: '替人背事' }],
    live: [{ id: 's2', title: '帮李婆寻人', hook: '她孙子三天没回' }],
    noise: [{ id: 's3', title: '噪点一' }]
  }) }
}, state);

const r = full.WorldAxis.threadIndex.build();
a(r.ok === true, 'build 返回 ok');
a(typeof full.WorldAxis.threadIndex.stat === 'function', 'stat 已导出');

// 行数与来源
const owners = r.lines.map(l => l.owner);
a(owners.filter(x => x === 'foreshadow').length === 2, '伏笔 2 行');
a(owners.filter(x => x === 'threads').length === 2, '悬案 2 行');
a(owners.filter(x => x === 'eccentric').length === 2, '怪谈 2 行');
a(owners.filter(x => x === 'sprout').length === 3, '支线 3 行（候选/进行中/噪点）');
a(owners.filter(x => x === 'current').length === 5, '暗流 5 行（seed 不计入 current）');
a(r.lines.filter(l => l.owner === 'current' && l.ref === 'sd_1').length === 0, 'seed 不计入 current 段');
a(r.lines.filter(l => l.ref === 'sd_1').length === 0, 'sprout 没列它就不伪造行（缺席不冒充存在）');

// lineKey 唯一且带 owner 前缀
const keys = r.lines.map(l => l.lineKey);
a(new Set(keys).size === keys.length, 'lineKey 唯一');
a(keys.every(k => /^(foreshadow|threads|eccentric|sprout|current):/.test(k)), 'lineKey 带 owner 前缀');

// 感知档映射（不猜）
const byKey = {};
r.lines.forEach(l => { byKey[l.lineKey] = l; });
a(byKey['current:c1'].aware === 'seen', 'known → seen');
a(byKey['current:c2'].aware === 'hidden', 'hidden → hidden');
a(byKey['current:c3'].aware === 'trace', 'trace + public_trace → trace');
a(byKey['current:c4'].aware === 'hidden', 'trace 无 public_trace → hidden（不假装有迹）');
a(byKey['foreshadow:f1'].aware === 'seen', '伏笔是玩家可见账 → seen');

// 活跃判定
a(byKey['foreshadow:f1'].active === true && byKey['foreshadow:f2'].active === false, '伏笔 waiting 活跃 / triggered 不活跃');
a(byKey['threads:t1'].active === true && byKey['threads:t2'].active === false, '悬案 open 活跃 / resolved 不活跃');
a(byKey['eccentric:e2'].active === false, 'settled 不活跃');
a(byKey['sprout:s3'].active === false, '噪点不活跃');
a(byKey['current:c5'].active === false, '已结束暗流不活跃');

// 词表来自 owner，不自造
a(byKey['eccentric:e1'].stageWord === '卷入', '怪谈 stageWord 用引擎自己映射');
a(byKey['sprout:s1'].stageWord === '还没上钩', '支线候选词表');
a(byKey['threads:t1'].stageWord === '还在查', '悬案状态词表');

// 排序：owner 顺序 + 活跃在前
const order = ['foreshadow', 'threads', 'eccentric', 'sprout', 'current'];
const idx = r.lines.map(l => order.indexOf(l.owner));
a(idx.every((v, i) => i === 0 || idx[i - 1] <= v), '按 owner 顺序分组');
const tBlock = r.lines.filter(l => l.owner === 'threads').map(l => l.ref);
a(tBlock[0] === 't1' && tBlock[1] === 't2', '同 owner 内活跃在前');

// 计数
a(r.counts.total === 14, '总行数 14（2+2+2+3+5）');
a(r.counts.active === 9, '活跃 9（f1 / t1 / e1 / s1 / s2 / c1 / c2 / c3 / c4）');
a(r.counts.byOwner.current === 5 && r.counts.byOwner.sprout === 3, 'byOwner 计数');
a(r.counts.byAware.hidden === 2, 'byAware.hidden = 2（c2 真看不见 + c4 说有迹却无迹）');
a(r.counts.byAware.trace === 6, 'byAware.trace = 6（怪谈 2 + 支线 3 + c3 一条带 public_trace）');
a(r.counts.byAware.seen === 6, 'byAware.seen = 6（伏笔 2 + 悬案 2 + c1 + c5）');
a(r.counts.byAware.unknown === 0, 'byAware.unknown = 0（五源都给了 visibility 或口径已知）');

// 截断
const cut = full.WorldAxis.threadIndex.build({ cap: 3 });
a(cut.lines.length === 3 && cut.truncated === true && cut.hidden === 11, 'cap 截断如实报');

// 缺席逐条点名
const bare = ctxOf({}, { memory: {}, currents: [] });
const rb = bare.WorldAxis.threadIndex.build();
a(rb.ok === true && rb.absent.length >= 4, '四源缺席全点名');
a(rb.absent.map(x => x.source).join(',').indexOf('threads') >= 0, '缺席含 threads');
a(rb.lines.length === 0 && rb.counts.total === 0, '缺席时零行（不是伪造空线）');

// 读口抛错 → 记 fault，不崩
const broken = ctxOf({
  threads: { listView: () => { throw new Error('boom'); } },
  eccentricThreads: { listThreads: () => { throw new Error('boom'); } },
  threadSprout: { view: () => { throw new Error('boom'); } }
}, { memory: {}, currents: [] });
const rbroken = broken.WorldAxis.threadIndex.build();
a(rbroken.ok === true, '单源抛错不拖垮整表');
a(rbroken.absent.length === 4, '抛错源进缺席（4 源）');

// 零写
const before = JSON.stringify(state);
full.WorldAxis.threadIndex.build();
a(JSON.stringify(state) === before, 'build 零写：store 快照逐字不变');

// 不合并：两条同标题仍是两行
const dup = ctxOf({ threads: null, eccentricThreads: null, threadSprout: null },
  { memory: {}, currents: [
    { id: 'x1', title: '同一件事', stage: '起线', visibility: 'known' },
    { id: 'x2', title: '同一件事', stage: '延展', visibility: 'known' }
  ] });
a(dup.WorldAxis.threadIndex.build().lines.length === 2, '同标题两条线不合并');

// seed 同在两源：只算一行，且归 sprout（不因存在两处就变成两条）
const seedBoth = ctxOf({
  threads: null, eccentricThreads: null,
  threadSprout: { view: () => ({ candidates: [{ id: 'sd_1', title: '后巷药箱', stage: '候选' }], live: [], noise: [] }) }
}, { memory: {}, currents: [
  { id: 'sd_1', kind: 'seed', title: '后巷药箱', stage: '候选', visibility: 'trace' }
] });
const rs = seedBoth.WorldAxis.threadIndex.build();
a(rs.lines.length === 1 && rs.lines[0].owner === 'sprout' && rs.lines[0].ref === 'sd_1', 'seed 同在两源也只算一行（归 sprout）');

// 时钟缺席不落墙钟
const noClock = ctxOf({}, { memory: {}, currents: [] });
noClock.WorldAxis.clock = {};
a(noClock.WorldAxis.threadIndex.build().at === 0, '时钟缺席时 at=0（不落墙钟）');

// ── 接线层（静态） ──
const pulse = source('ui/pages/overview-world-pulse.js');
const indexSrc = source('index.js');
const run = source('tests/run.js');
const table = source('engines/tool-diag-tables.js');
a(pulse.includes('WA.threadIndex.build({ cap: 200 })'), '概览真读 threadIndex.build');
a(/const body = foreshadowSect\(\) \+ threadsSect\(\) \+ indexSect\(\)/.test(pulse), '线轴段已并入世界脉搏');
a(pulse.includes('缺席（逐条点名）'), '概览缺席逐条点名');
a(indexSrc.includes("'engines/thread-index.js'"), 'index.js LOAD_ORDER 已登记');
a(run.includes("'engines/thread-index.js'"), 'tests/run.js LOAD 已登记');
a(table.includes("'engines/thread-index.js': 'threadIndex'"), 'tool-diag MODULE_EXPORTS 已登记');
a(run.includes('threadIndex:build|'), 'FROZEN2800 已接纳 threadIndex 契约面（消费面 threadIndex:build）');

console.log('V40 EXV40-02/OPV40-03: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);