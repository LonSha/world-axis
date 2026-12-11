'use strict';
/**
 * V40 交叉回归锁（v2.654.0）· 第 38 期「全 36 项交叉回归」
 *
 * ── 它治什么 ────────────────────────────────────────────────────
 *   前 37 期是**每项一把锁**：每把锁只证明「这一项自己讲得通」。
 *   这一期换一种问法：**同一副世界快照喂给多个引擎，它们的读数必须互相咬得住。**
 *
 *   为什么必须换这种问法：单项锁全绿而交叉对不上，是这类项目最典型的一种坏 ——
 *   索引说 6 条、导出说 5 条、健康说 7 条，三把锁可以各自都过（各喂各的桩）。
 *   所以这里只有一个 `boot(state)`：**一副快照，23 个引擎，13 组逐对比对。**
 *
 * ── 三类判据，分清楚别混 ────────────────────────────────────────
 *   ① 载体 + 读口（36 项，逐项）：文件在、对外读口是真函数或页面标记在场。
 *      这是**最弱的一类**：只能证明「东西还在」，证明不了它对。
 *   ② 真读者（18 个引擎 ns）：`WA.ns.member` 这种形态在契约串里出现过 ——
 *      证明**有人读**，不是自产自销（批 9/12/13/19/21 咬过的那种「零读形态」）。
 *   ③ 交叉数值（13 组）：真跑，逐对比。**只有这一类能证明「两项之间对得上」。**
 *
 *   页面项（OPV40-01～18）在 ③ 里没有位置：页面是渲染层，它的数值正确性由各期
 *   自己的真渲染锁（op07-op08 / op12 / op17 / op18 …）负责。本锁对页面**只做 ①②**，
 *   这一点写在 PAGE_ITEMS 的备注里，不冒充「交叉验过了」。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function has(rel) { return fs.existsSync(path.join(BASE, rel)); }

// ===== 一副快照，喂所有引擎 =====
const ENGINE_FILES = [
  'engines/eccentric-threads.js', 'engines/foreshadow.js', 'engines/threads.js',
  'engines/thread-drop-reason.js', 'engines/thread-sprout.js', 'engines/thread-visibility.js',
  'engines/thread-index.js', 'engines/thread-deadline.js', 'engines/thread-witness.js',
  'engines/thread-conflict.js', 'engines/thread-churn.js', 'engines/thread-digest.js',
  'engines/thread-merge-guard.js', 'engines/thread-anchor.js', 'engines/thread-export.js',
  'engines/thread-health.js', 'engines/thread-trace.js', 'engines/thread-inject-budget.js',
  'engines/thread-dedupe.js', 'engines/thread-cooldown.js', 'engines/thread-settled.js',
  'engines/thread-receipt.js', 'engines/thread-settle.js'
];
function baseState() {
  return {
    memory: { foreshadows: [
      { id: 'f1', status: 'waiting', content: '一枚旧铜钱' },
      { id: 'f2', status: 'triggered', content: '井边的笑声', eventId: 'ev1' }
    ] },
    threads: [
      { id: 't1', question: '谁在敲门', status: 'open', leads: [{ id: 'l1' }, { id: 'l2' }] },
      { id: 't2', question: '旧案', status: 'resolved', answer: '是邻居', resolvedAt: 900 }
    ],
    eccentricThreads: { threads: [{ id: 'e1', title: '王屠户的怪癖', stage: 'entanglement' }] },
    currents: [{ id: 'c1', title: '河工欠饷', stage: '延展', visibility: 'known', summary: '河工三个月没领到钱' }],
    threadSprout: { candidates: [{ id: 's1', title: '后巷的药箱', hook: '有人把药箱落在你门口' }], live: [], noise: [] }
  };
}
/** 起一副干净上下文：core/store 先落，再把 store 换成这副快照，最后按依赖序装引擎。 */
function boot(mut) {
  const state = baseState();
  if (typeof mut === 'function') mut(state);
  const ctx = { console: console, JSON: JSON, Date: Date, Math: Math, Object: Object, Array: Array,
    String: String, Number: Number, Boolean: Boolean, Set: Set, Map: Map, RegExp: RegExp,
    Error: Error, isFinite: isFinite, isNaN: isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.clock = { now: function () { return 1700000000000; } };
  vm.createContext(ctx);
  vm.runInContext(read('core/store.js'), ctx, { filename: 'core/store.js' });
  WA.store = { get: function () { return state; }, set: function () { return true; }, save: function () { return true; } };
  for (const f of ENGINE_FILES) vm.runInContext(read(f), ctx, { filename: f });
  return WA;
}

// ===== 36 项台账：{编号, 载体, ns, 读口} / {编号, 载体, 标记} =====
const ENGINE_ITEMS = [
  ['EXV40-01', 'engines/threads.js', 'threads', 'listView'],
  ['EXV40-02', 'engines/thread-index.js', 'threadIndex', 'build'],
  ['EXV40-03', 'engines/thread-visibility.js', 'threadVisibility', 'byLine'],
  ['EXV40-04', 'engines/thread-deadline.js', 'threadDeadline', 'build'],
  ['EXV40-05', 'engines/thread-conflict.js', 'threadConflict', 'build'],
  ['EXV40-06', 'engines/thread-churn.js', 'threadChurn', 'build'],
  ['EXV40-07', 'engines/thread-digest.js', 'threadDigest', 'build'],
  ['EXV40-08', 'engines/thread-witness.js', 'threadWitness', 'build'],
  ['EXV40-09', 'engines/thread-drop-reason.js', 'threadDropReason', 'check'],
  ['EXV40-10', 'engines/thread-merge-guard.js', 'threadMergeGuard', 'build'],
  ['EXV40-11', 'engines/thread-anchor.js', 'threadAnchor', 'build'],
  ['EXV40-12', 'engines/thread-receipt.js', 'threadReceipt', 'of'],
  ['EXV40-13', 'engines/thread-inject-budget.js', 'threadInjectBudget', 'budgetView'],
  ['EXV40-14', 'engines/thread-dedupe.js', 'threadDedupe', 'groups'],
  ['EXV40-15', 'engines/thread-cooldown.js', 'threadCooldown', 'view'],
  ['EXV40-16', 'engines/thread-settle.js', 'threadSettle', 'settle'],
  ['EXV40-17', 'engines/thread-health.js', 'threadHealth', 'scan'],
  ['EXV40-18', 'engines/thread-export.js', 'threadExport', 'build']
];
const PAGE_ITEMS = [
  ['OPV40-01', 'ui/pages/player-thread-page.js', 'wa-thread-overview', '线总览四区'],
  ['OPV40-02', 'ui/pages/player-stitch-page.js', '噪点', '大盘三栏（候选/进行中/噪点）'],
  ['OPV40-03', 'ui/pages/overview-world-pulse.js', '线轴：', '脉搏线轴一行'],
  ['OPV40-04', 'ui/pages/player-thread-page.js', '到期压力', '到期压力块'],
  ['OPV40-05', 'ui/pages/player-thread-page.js', '亲见', '亲历度三档'],
  ['OPV40-06', 'ui/pages/player-thread-page.js', '上一轮', '上一轮动过的线'],
  ['OPV40-07', 'ui/pages/people-page.js', 'wa-people-threads', '人物页牵涉的线'],
  ['OPV40-08', 'ui/pages/player-world-page.js', '本地的线', '世间页本地的线'],
  ['OPV40-09', 'ui/pages/player-todo-page.js', '线的到期', '待办第 8 源'],
  ['OPV40-10', 'ui/pages/player-readfeel-page.js', '线占的注入预算', '读感页两段'],
  ['OPV40-11', 'ui/pages/player-stitch-page.js', '发芽', '支线发芽明细'],
  ['OPV40-12', 'ui/pages/player-aftermath-page.js', 'wa-aftermath-settled', '余绪页已收的线'],
  ['OPV40-13', 'ui/pages/player-ledger-page.js', 'threadHealth', '底账页线账健康'],
  ['OPV40-14', 'ui/settings.js', '线轴说明', '设置页口径说明'],
  ['OPV40-15', 'ui/pages/tools-page.js', '线轴导出', '工具页导出段'],
  ['OPV40-16', 'ui/pages/tools-page.js', '线账诊断', '工具页诊断段'],
  ['OPV40-17', 'ui/cyberpunk-responsive.js', '线面统一窄屏', '≤380px 统一块'],
  ['OPV40-18', 'tests/v40-op18-v2654.js', 'V40-OP18', '四态回归锁本体']
];

// ===== 纯函数判据（负控制要能喂篡改输入）=====
/** 一组分区是否恰好覆盖全集：不重、不漏。 */
function partitionOK(parts, all) {
  const seen = [];
  let dup = 0;
  parts.forEach(function (p) {
    if (seen.indexOf(p) >= 0) dup++; else seen.push(p);
  });
  const miss = all.filter(function (k) { return seen.indexOf(k) < 0; });
  return { ok: dup === 0 && miss.length === 0 && seen.length === all.length, dup: dup, miss: miss.length };
}
/** 两个键集是否逐字相同。 */
function sameKeySet(xs, ys) {
  const A = xs.slice().sort(), B = ys.slice().sort();
  return A.length === B.length && A.every(function (x, i) { return x === B[i]; });
}
/** 契约表里这个 ns 是否被读过这个读口。 */
function hasReader(map, ns, member) {
  const listed = map[ns];
  return Array.isArray(listed) && listed.indexOf(member) >= 0;
}
function parseContract(text) {
  const m = {};
  text.split('|').forEach(function (seg) {
    const i = seg.indexOf(':');
    if (i < 0) return;
    const ns = seg.slice(0, i).trim();
    const mem = seg.slice(i + 1).trim().split(/\s+/).filter(Boolean);
    if (!ns) return;
    m[ns] = (m[ns] || []).concat(mem);
  });
  return m;
}

const W = boot();
const CONTRACT = parseContract(read('tests/export_contract.txt'));

// ===== E 18 项引擎：载体 + 对外读口 =====
console.log('E 引擎载体与读口');
ENGINE_ITEMS.forEach(function (it) {
  const id = it[0], file = it[1], ns = it[2], member = it[3];
  const api = W[ns];
  a(has(file) && api && typeof api[member] === 'function', id + ' 载体在且读口是真函数（' + file + ' · ' + ns + '.' + member + '）');
});

// ===== P 18 项玩家面：载体 + 面标记 =====
console.log('P 玩家面载体与标记');
PAGE_ITEMS.forEach(function (it) {
  const id = it[0], file = it[1], marker = it[2];
  a(has(file) && read(file).indexOf(marker) >= 0, id + ' 载体在且标记在场（' + file + ' · ' + marker + '）');
});

// ===== D 18 个引擎 ns 的真读者（契约串口径）=====
console.log('D 真读者');
const noReader = ENGINE_ITEMS.filter(function (it) { return !hasReader(CONTRACT, it[2], it[3]); })
  .map(function (it) { return it[0] + '(' + it[2] + '.' + it[3] + ')'; });
a(noReader.length === 0, '18 个引擎项各有真读者（零读形态 = 引擎在、页面也调、但契约串上没人读）缺: ' + (noReader.join(',') || '无'));
a(Object.keys(CONTRACT).filter(function (k) { return /^thread/.test(k); }).length >= 18,
  '契约串里 thread* 命名空间 ≥ 18 个（未收缩）');

// ===== X 交叉数值：一副快照，23 个引擎，逐对比 =====
console.log('X 交叉数值');
const ix = W.threadIndex.build();
const hl = W.threadHealth.scan();
const ex = W.threadExport.build();
const st = W.threadSettled.build();
const dd = W.threadDedupe.groups();
const cd = W.threadCooldown.view({ round: 5 });
const tc = W.threadTrace.catalog();
const cf = W.threadConflict.build();
const mg = W.threadMergeGuard.build();
const an = W.threadAnchor.build();
const keys = ix.lines.map(function (l) { return l.lineKey; });
const total = ix.counts.total;

a(keys.length === total, 'X1 索引自洽：lines.length 就是 counts.total（' + keys.length + '）');
a(hl.indexTotal === total, 'X2 健康与索引同口径：health.indexTotal === index.total（' + hl.indexTotal + '）');
a(hl.scanned === total, 'X3 健康扫过的行数 === 索引条数（' + hl.scanned + '）');
a(ex.counts.total === total && ex.lines.length === keys.length && ex.lines.every(function (l) { return keys.indexOf(l.lineKey) >= 0; }),
  'X4 导出与索引同数同键（导出 ' + ex.counts.total + ' / 索引 ' + total + '）');
const tcSum = tc.owners.reduce(function (s, o) { return s + o.rows; }, 0);
const tcPerOwner = tc.owners.every(function (o) { return o.rows === (ix.counts.byOwner[o.owner] || 0); });
a(tc.scanned === total && tcSum === total && tcPerOwner,
  'X5 逐人/逐地点反查与索引同数：trace.scanned ' + tc.scanned + ' · 逐账行数合计 ' + tcSum + '（逐 owner 相等 ' + tcPerOwner + '）');
a(st.rows.every(function (r) { return keys.indexOf(r.lineKey) >= 0; }) && st.counts.settled === st.rows.length,
  'X6 已收的线只从索引里挑：每行 lineKey 都在索引内，settled 计数 === 行数（' + st.rows.length + '）');
const terminalOwners = { threads: ['resolved', 'abandoned'], foreshadow: ['triggered', 'recycled', 'dropped'] };
const idxTerminal = ix.lines.filter(function (l) {
  const t = terminalOwners[l.owner];
  return t && t.indexOf(l.stage) >= 0;
}).map(function (l) { return l.lineKey; });
const stKeys = st.rows.map(function (r) { return r.lineKey; });
a(sameKeySet(idxTerminal, stKeys),
  'X7 索引的终态行 === 余绪页判出的已收行（索引 ' + idxTerminal.length + ' / 已收 ' + stKeys.length + '）');
a(partitionOK(dd.keep.concat(dd.unjudged.map(function (u) { return u.lineKey; })), keys).ok,
  'X8 去重把每一行都交代了：留用 + 判不了 = 索引全键（不重不漏）');
a(partitionOK(cd.cooled.map(function (x) { return x.lineKey; })
  .concat(cd.warm.map(function (x) { return x.lineKey; }))
  .concat(cd.touched.map(function (x) { return x.lineKey; })), keys).ok,
  'X9 冷却把每一行分到三档之一：冷却 + 温 + 触碰 = 索引全键（不重不漏）');
a(cf.pairs.length === cf.counts.pairs && cf.verdict === 'not-adjudicated',
  'X10 冲突只列不裁：pairs 计数自洽且 verdict 仍是 not-adjudicated');
a(mg.counts.pairs <= total && mg.counts.dangling <= mg.counts.pairs && mg.counts.judged === true,
  'X11 合并守卫的「相关对」≤ 索引条数，悬空数 ≤ 对数，且这一面是判过的（judged）');
a(an.counts.pinned <= total && an.counts.broken <= an.counts.checked,
  'X12 因果锚：钉过的 ≤ 索引条数，断的 ≤ 核过的');
a(hl.counts.absent === ix.absent.length && hl.absent.length === ix.absent.length,
  'X13 缺席同一口径：健康报的缺席数 === 索引报的缺席数（' + hl.counts.absent + '）');

// ===== N 负控制：每条交叉判据都得能变假 =====
console.log('N 负控制');
{
  const okParts = partitionOK(['a', 'b', 'c'], ['a', 'b', 'c']);
  a(okParts.ok === true, 'N1a 分区判据对干净输入为真（前置）');
  a(partitionOK(['a', 'b', 'b'], ['a', 'b', 'c']).ok === false, 'N1b 分区判据能识破重复键');

  a(sameKeySet(['a', 'b'], ['a', 'b']) === true, 'N2a 键集判据对同集为真（前置）');
  a(sameKeySet(['a', 'b'], ['a']) === false, 'N2b 键集判据能识破漏一条');

  a(hasReader(CONTRACT, 'threadIndex', 'build') === true, 'N3a 读者判据对真读口为真（前置）');
  const forged = Object.assign({}, CONTRACT); delete forged.threadIndex;
  a(hasReader(forged, 'threadIndex', 'build') === false, 'N3b 读者判据在 ns 消失后变假（不是恒真）');

  // N4 真跑：少一桩案子，索引/健康/导出三处必须一起掉 —— 证明 X2/X4 是「跟着世界动」而不是常数
  const W2 = boot(function (s) { s.threads = s.threads.filter(function (t) { return t.id !== 't2'; }); });
  const ix2 = W2.threadIndex.build(), hl2 = W2.threadHealth.scan(), ex2 = W2.threadExport.build();
  a(ix2.counts.total === total - 1 && hl2.indexTotal === ix2.counts.total && ex2.counts.total === ix2.counts.total,
    'N4 少一桩案子：索引 ' + (total - 1) + ' / 健康 ' + hl2.indexTotal + ' / 导出 ' + ex2.counts.total + ' 三处同步掉（X2/X4 不是常数）');

  // N5 真跑：抹掉整本 memory（伏笔的仓）→ 索引与健康必须同时把它记成「缺席」，且点名同一个源。
  //  为什么抹 memory 而不是抹 currents：暗流账缺席的语义是「这本账本来就可以空」，不报缺席 —— 这是对的；
  //  伏笔仓没了才是真「读不到」（首跑就是把这句写成了抹 currents，判据因此空转）。
  const W3 = boot(function (s) { delete s.memory; });
  const ix3 = W3.threadIndex.build(), hl3 = W3.threadHealth.scan();
  const absentNames = ix3.absent.map(function (x) { return x.source; }).sort().join(',');
  const faultOwners = hl3.faults.filter(function (f) { return f.code === 'source-absent'; })
    .map(function (f) { return f.owner; }).sort().join(',');
  a(absentNames.indexOf('foreshadow') >= 0 && hl3.counts.absent === ix3.absent.length && faultOwners === absentNames,
    'N5 抹掉伏笔仓：索引缺席点名与健康 fault 点名逐字一致（' + absentNames + '）');

  // N6 页面标记判据也要能变假
  const thSrc = read('ui/pages/player-thread-page.js');
  a(thSrc.indexOf('wa-thread-overview') >= 0 && thSrc.replace(/wa-thread-overview/g, 'wa-x-gone').indexOf('wa-thread-overview') < 0,
    'N6 页面标记判据可被换掉（不是把「文件里有字」当成了「这一面真在场」）');
}

console.log('');
console.log('V40 交叉回归 36 项：' + ENGINE_ITEMS.length + ' 引擎 + ' + PAGE_ITEMS.length + ' 页面');
console.log('V40-CROSS: ' + (fail ? 'FAIL ' + fail + ' / ' + (pass + fail) : 'pass（' + pass + ' 项）'));
process.exit(fail ? 1 : 0);
