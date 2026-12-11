'use strict';
/**
 * V40 EXV40-11 专项锁（v2.654.0）· 第 22 期
 *   `thread-anchor`：出处**只钉第一次**，此后只读；不给核对口就不判。
 *
 * 关注四件事：**首次即锁（不许改写）、只写自己那本、未判 ≠ 全部有效、悬空逐条点名**。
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
  WA.evolution = { roundOf: () => 5 };
  if (!o.noStore) WA.store = { get: () => state, transact: (fn) => { const r = fn(state); return { ok: true, result: r }; } };
  vm.createContext(ctx);
  vm.runInContext(source('engines/thread-anchor.js'), ctx, { filename: 'engines/thread-anchor.js' });
  return ctx;
}

const A = ctxOf(fixture());
const AN = A.WorldAxis.threadAnchor;

// ── A 首次即锁 ──
a(AN.VERSION === '2.654.0', 'A1 版本 2.654.0');
const p1 = AN.pin({ lineKey: 'threads:t1', ref: 'ev_河滩', kind: 'event' });
a(p1.ok === true && p1.reason === 'pinned' && p1.ref === 'ev_河滩', 'A2 首次钉出处 ⇒ pinned（回显 ref）');
a(p1.at === 1700000000000, 'A3 落盘带时刻（取自 clock）');
const rec = A.WorldAxis.store.get().threadAnchors['threads:t1'];
a(rec && rec.ref === 'ev_河滩' && rec.kind === 'event' && rec.round === 5, 'A4 记录里 ref/kind/round 都在');
const p2 = AN.pin({ lineKey: 'threads:t1', ref: 'ev_后来的说法', kind: 'event' });
a(p2.ok === true && p2.reason === 'already-pinned', 'A5 再钉 ⇒ already-pinned');
a(p2.ref === 'ev_河滩' && p2.kept === true, 'A6 回传的是**原** ref（不被后来的说法顶掉）');
a(A.WorldAxis.store.get().threadAnchors['threads:t1'].ref === 'ev_河滩', 'A7 store 里仍是原 ref（真没改写）');
a(AN.pin({ lineKey: 'threads:t1' }).reason === 'missing-anchor', 'A8 缺 ref ⇒ missing-anchor');
a(AN.pin({ ref: 'x' }).reason === 'missing-anchor', 'A9 缺 lineKey ⇒ missing-anchor');
a(AN.of('threads:t1').ref === 'ev_河滩', 'A10 of() 读得回原锚');
a(AN.of('threads:没有') === null, 'A11 of() 没钉过就是 null（不造假记录）');

// ── B 只写自己那本 ──
const B = ctxOf(fixture());
const b0 = JSON.stringify(B.WorldAxis.store.get());
B.WorldAxis.threadAnchor.pin({ lineKey: 'threads:t1', ref: 'ev_1', kind: 'event' });
const b1 = B.WorldAxis.store.get();
a(b0 !== JSON.stringify(b1), 'B1 确实写了（自己那本）');
a(Object.keys(b1).sort().join(',') === 'currents,eccentricThreads,memory,threadAnchors,threads', 'B2 只多出 threadAnchors 一个键');
a(JSON.stringify(b1.threads) === JSON.stringify(fixture().threads), 'B3 threads 逐字不变');
a(JSON.stringify(b1.memory) === JSON.stringify(fixture().memory), 'B4 memory 逐字不变');
a(JSON.stringify(b1.currents) === JSON.stringify(fixture().currents), 'B5 currents 逐字不变');

// ── C 盘点：未判 ≠ 全部有效 ──
const C = ctxOf(fixture());
C.WorldAxis.threadAnchor.pin({ lineKey: 'threads:t1', ref: 'ev_1', kind: 'event' });
C.WorldAxis.threadAnchor.pin({ lineKey: 'foreshadow:f1', ref: 'ev_2', kind: 'event' });
const rc = C.WorldAxis.threadAnchor.build({});
a(rc.ok === true && rc.counts.pinned === 2, 'C1 盘点数得出钉过几条');
a(rc.counts.judged === false && rc.counts.broken === 0, 'C2 没给核对口 ⇒ judged:false 且不冒充零悬空');
a(rc.absent.length === 1 && rc.absent[0].why.indexOf('没判') >= 0, 'C3 明说「没判」（不是「全部有效」）');
a(rc.rows.every(function (r) { return r.alive === null; }), 'C4 每行 alive 都是 null（没判）');

// ── D 给了核对口就逐条点名 ──
const D = ctxOf(fixture());
D.WorldAxis.threadAnchor.pin({ lineKey: 'threads:t1', ref: 'ev_ok', kind: 'event' });
D.WorldAxis.threadAnchor.pin({ lineKey: 'foreshadow:f1', ref: 'ev_gone', kind: 'event' });
const rd = D.WorldAxis.threadAnchor.build({ resolve: function (k, ref) { return ref !== 'ev_gone'; } });
a(rd.counts.judged === true && rd.counts.broken === 1, 'D1 判出 1 条 anchor-broken');
a(rd.broken[0].lineKey === 'foreshadow:f1' && rd.broken[0].code === 'anchor-broken', 'D2 逐条点名是哪条线');
a(rd.counts.checked === 2, 'D3 checked 数得出核对过几条');
const rd2 = D.WorldAxis.threadAnchor.build({ resolve: function () { throw new Error('boom'); } });
a(rd2.ok === true && rd2.counts.broken === 0 && rd2.counts.checked === 0, 'D4 核对口抛错 ⇒ 该条算「没判」，不算 broken');
a(rd2.absent.length === 1, 'D5 抛错时 absent 还在（没判就说没判）');

// ── E 缺席 / 有界 / 读不到 ──
const E = ctxOf(fixture());
const re = E.WorldAxis.threadAnchor.build({});
a(re.ok === true && re.counts.pinned === 0 && re.absent.length === 1, 'E1 一条都没钉过 ⇒ 零条 + 缺席点名');
a(re.absent[0].why.indexOf('不是「读不到」') >= 0, 'E2 缺席理由写明不是读不到');
const F = ctxOf(fixture(), { noStore: true });
a(F.WorldAxis.threadAnchor.build({}).reason === 'store-absent', 'E3 读不到快照 ⇒ store-absent');
a(F.WorldAxis.threadAnchor.pin({ lineKey: 'a', ref: 'b' }).reason === 'store-absent', 'E4 钉的时候读不到快照也拒收');
const G = ctxOf(fixture());
for (let i = 0; i < 5; i++) G.WorldAxis.threadAnchor.pin({ lineKey: 'threads:t' + i, ref: 'ev_' + i, kind: 'event' });
const rg = G.WorldAxis.threadAnchor.build({ cap: 2 });
a(rg.rows.length === 2 && rg.truncated === true && rg.hidden === 3, 'E5 cap 截断如实报');
a(rg.counts.pinned === 5, 'E6 截断不虚报总数');

// ── H 源码纪律 ──
const code = source('engines/thread-anchor.js').replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').filter(function (l) { return !/^\s*\/\//.test(l); }).join('\n');
a(code.indexOf('Date.now') < 0, 'H1 不落 Date.now');
a(code.indexOf('draft.threads') < 0 && code.indexOf('draft.currents') < 0 && code.indexOf('draft.memory') < 0,
  'H2 源码里没有对四源键的赋值');
a(code.indexOf('Math.random') < 0, 'H3 不含随机数');

// ── I 接线（含真实读者） ──
const idx = source('index.js'), run = source('tests/run.js'), table = source('engines/tool-diag-tables.js');
const pulse = source('ui/pages/overview-world-pulse.js');
a(idx.indexOf("'engines/thread-anchor.js'") >= 0, 'I1 index.js 已登记');
a(run.indexOf("'engines/thread-anchor.js'") >= 0, 'I2 tests/run.js 已登记');
a(table.indexOf("'engines/thread-anchor.js': 'threadAnchor'") >= 0, 'I3 tool-diag 已登记');
a(pulse.indexOf('WA.threadAnchor.build') >= 0, 'I4 概览线轴段真的读它（不是零读 ns）');
a(pulse.indexOf('此后不许改写') >= 0, 'I5 那一行写明「此后不许改写」');

console.log('V40 EXV40-11: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);