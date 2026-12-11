'use strict';
/**
 * V40 EXV40-10 专项锁（v2.654.0）· 第 21 期
 *   `thread-merge-guard`：merge() **永远拒收**；相关只能 link（双向，只写自己那本账）。
 *
 * 关注五件事：**合并不许静默做掉、拒收就真不写、四源一个字段都不碰、双向、悬空要点名**。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

function fixture() {
  return {
    threads: [{ id: 't1', question: '老周还活着吗', status: 'open', updatedAt: 10, leads: [{ claim: 'a', polarity: 'support', weight: 1 }] }],
    memory: { foreshadows: [{ id: 'f1', content: '河工欠饷', status: 'waiting', updatedAt: 20 }] },
    eccentricThreads: { threads: [{ id: 'e1', title: '谁在半夜敲门', stage: 'rumor_spark', updatedAt: 30 }], history: [] },
    currents: [{ id: 's1', kind: 'seed', title: '后巷的药箱', stage: '候选', at: 40, round: 2 }]
  };
}

function ctxOf(state, opt) {
  const o = opt || {};
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.clock = { now: () => 1700000000000 };
  if (!o.noStore) {
    WA.store = { get: () => state, transact: (fn) => { const r = fn(state); return { ok: true, result: r }; } };
  }
  vm.createContext(ctx);
  vm.runInContext(source('engines/thread-merge-guard.js'), ctx, { filename: 'engines/thread-merge-guard.js' });
  return ctx;
}

const A = ctxOf(fixture());
const M = A.WorldAxis.threadMergeGuard;

// ── A merge 永远拒收 ──
a(M.VERSION === '2.654.0', 'A1 版本 2.654.0');
const m1 = M.merge('threads:t1', 'foreshadow:f1');
a(m1.ok === false && m1.reason === 'merge-forbidden', 'A2 两条不同 key 合并 ⇒ merge-forbidden');
a(String(m1.why).indexOf('不可逆') >= 0, 'A3 拒收理由说清「不可逆」');
a(String(m1.why).indexOf('link') >= 0, 'A4 拒收时指出唯一合法替代（link）');
a(M.merge('threads:t1', 'threads:t1').reason === 'same-line', 'A5 与自身合并 ⇒ same-line');
a(M.merge('', 'x').reason === 'missing-key', 'A6 空 key ⇒ missing-key');
a(M.merge('线程甲', '线程乙').reason === 'merge-forbidden', 'A7 任意两个不同 key 都拒（不做实体链接判断）');

// ── B 拒收就真不写 ──
const B = ctxOf(fixture());
const b0 = JSON.stringify(B.WorldAxis.store.get());
B.WorldAxis.threadMergeGuard.merge('threads:t1', 'foreshadow:f1');
B.WorldAxis.threadMergeGuard.merge('threads:t1', 'threads:t1');
a(JSON.stringify(B.WorldAxis.store.get()) === b0, 'B1 merge 前后 store 逐字不变（拒收 = 真不写）');
a(B.WorldAxis.store.get().threadLinks === undefined, 'B2 merge 不创建 threadLinks 键');

// ── C link：双向、只写自己那本 ──
const C = ctxOf(fixture());
const four0 = JSON.stringify({ t: C.WorldAxis.store.get().threads, f: C.WorldAxis.store.get().memory, e: C.WorldAxis.store.get().eccentricThreads, s: C.WorldAxis.store.get().currents });
const c1 = C.WorldAxis.threadMergeGuard.link({ a: 'threads:t1', b: 'foreshadow:f1' });
a(c1.ok === true && c1.reason === 'linked', 'C1 合法 link ⇒ linked');
a(c1.mirror === true, 'C2 回执写明是双向（mirror）');
const links = C.WorldAxis.store.get().threadLinks;
a(Array.isArray(links) && links.length === 2, 'C3 落两条（a→b 与 b→a）');
a(links.some(function (x) { return x.from === 'threads:t1' && x.to === 'foreshadow:f1'; })
  && links.some(function (x) { return x.from === 'foreshadow:f1' && x.to === 'threads:t1'; }), 'C4 两个方向都在账上');
const four1 = JSON.stringify({ t: C.WorldAxis.store.get().threads, f: C.WorldAxis.store.get().memory, e: C.WorldAxis.store.get().eccentricThreads, s: C.WorldAxis.store.get().currents });
a(four0 === four1, 'C5 四源记录逐字不变（只写自己那一本）');
a(C.WorldAxis.threadMergeGuard.neighbors('threads:t1').join(',') === 'foreshadow:f1', 'C6 neighbors 从 A 侧查得到');
a(C.WorldAxis.threadMergeGuard.neighbors('foreshadow:f1').join(',') === 'threads:t1', 'C7 neighbors 从 B 侧也查得到（单向指针的缺失被堵住）');
const c2 = C.WorldAxis.threadMergeGuard.link({ a: 'foreshadow:f1', b: 'threads:t1' });
a(c2.ok === true && c2.reason === 'already-linked', 'C8 反序重复 link ⇒ already-linked');
a(C.WorldAxis.store.get().threadLinks.length === 2, 'C9 幂等：账本没膨胀');
a(C.WorldAxis.threadMergeGuard.link({ a: 'x', b: 'x' }).reason === 'same-line', 'C10 link 自身 ⇒ same-line');
a(C.WorldAxis.threadMergeGuard.link({ a: 'x' }).reason === 'missing-key', 'C11 link 缺一侧 ⇒ missing-key');

// ── D 盘点：成对读回 + 悬空点名 ──
const D = C.WorldAxis.threadMergeGuard.build({});
a(D.ok === true && D.counts.pairs === 1 && D.counts.links === 2, 'D1 两条指针读成一对（pair 去重）');
a(D.rows[0].a === 'foreshadow:f1' && D.rows[0].b === 'threads:t1', 'D2 对内两侧点名（规范化顺序）');
// 读不到线轴 ⇒ 悬空「没判」，不是「没有悬空」
const E = ctxOf(fixture());
E.WorldAxis.threadMergeGuard.link({ a: 'threads:t1', b: 'gone:zzz' });
const re = E.WorldAxis.threadMergeGuard.build({});
a(re.counts.judged === false && re.counts.dangling === 0, 'D3 线轴读不到 ⇒ judged:false 且不冒充零悬空');
a(re.absent.length === 1 && re.absent[0].why.indexOf('没判') >= 0, 'D4 明说「悬空这一项没判」');
// 有真线轴 ⇒ 能逐条点名悬空
const F = ctxOf(fixture());
F.WorldAxis.threadIndex = {
  build: function () { return { ok: true, lines: [{ lineKey: 'threads:t1' }, { lineKey: 'foreshadow:f1' }, { lineKey: 'eccentric:e1' }, { lineKey: 'sprout:s1' }] }; }
};
F.WorldAxis.threadMergeGuard.link({ a: 'threads:t1', b: 'gone:zzz' });
F.WorldAxis.threadMergeGuard.link({ a: 'foreshadow:f1', b: 'eccentric:e1' });
const rf = F.WorldAxis.threadMergeGuard.build({});
a(rf.counts.judged === true && rf.counts.dangling === 1, 'D5 有真线轴时判出 1 条悬空');
a(rf.dangling[0].missing === 'gone:zzz', 'D6 悬空逐条点名缺的是哪一侧');
const rg = F.WorldAxis.threadMergeGuard.build({ cap: 1 });
a(rg.rows.length === 1 && rg.truncated === true && rg.hidden === 1, 'D7 cap 生效并如实报未列数');
a(F.WorldAxis.threadMergeGuard.build({ cap: 1 }).counts.pairs === 2, 'D8 截断不虚报对数');

// ── E 读不到快照 / 零时钟外写 ──
const G = ctxOf(fixture(), { noStore: true });
a(G.WorldAxis.threadMergeGuard.merge('a', 'b').reason === 'merge-forbidden', 'E1 没 store 时 merge 仍然拒收（不依赖 store）');
a(G.WorldAxis.threadMergeGuard.link({ a: 'a', b: 'b' }).reason === 'store-absent', 'E2 没 store 时 link ⇒ store-absent');
const code = source('engines/thread-merge-guard.js').replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').filter(function (l) { return !/^\s*\/\//.test(l); }).join('\n');
a(code.indexOf('Date.now') < 0, 'E3 源码（剥注释）不落 Date.now');
a(code.indexOf('Math.random') < 0, 'E4 源码（剥注释）不含随机数');

// ── F 唯一被写的键是 threadLinks（反向判据：不许碰四源键） ──
a(code.indexOf('draft.threads') < 0 && code.indexOf('draft.currents') < 0
  && code.indexOf('draft.memory') < 0 && code.indexOf('draft.eccentricThreads') < 0,
  'F1 源码里没有对四源键的赋值（只写 threadLinks）');
a(code.indexOf('threadLinks') >= 0, 'F2 它写的是自己那本账');

// ── G 接线 ──
const idx = source('index.js'), run = source('tests/run.js'), table = source('engines/tool-diag-tables.js');
a(idx.indexOf("'engines/thread-merge-guard.js'") >= 0, 'G1 index.js 已登记');
a(run.indexOf("'engines/thread-merge-guard.js'") >= 0, 'G2 tests/run.js 已登记');
a(table.indexOf("'engines/thread-merge-guard.js': 'threadMergeGuard'") >= 0, 'G3 tool-diag 已登记');
const pulse = source('ui/pages/overview-world-pulse.js');
a(pulse.indexOf('WA.threadMergeGuard.build') >= 0, 'G5 概览线轴段真的读它（不是零读 ns）');
a(pulse.indexOf('不合并') >= 0, 'G6 那一行写明「两条各自留着，不合并」');
a(fs.existsSync(path.join(BASE, '.agents/notes/proposed/architecture/2026-12-11-v40-ex10-merge-guard-review.md')),
  'G4 第 20 期的立项复核已记档');

console.log('V40 EXV40-10: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);