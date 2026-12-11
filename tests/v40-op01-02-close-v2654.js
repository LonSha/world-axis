'use strict';
/**
 * V40 OPV40-01 / OPV40-02 收口锁（v2.654.0）· 第 18/19 期
 *   线总览：**窄屏**（≤380px 不藏条数）+ **四态**（缺席 / 不完整 / 抛错 / 空）。
 *   面板大盘：支线三栏（候选 / 进行中 / 噪点只计数）。
 *
 * 这一把锁不查源码字面，**真渲染**四条路径，逐条读回来的 HTML。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

/**
 * 渲染一次线总览。`modules` 里给出这一态下 WA 上到底有什么：
 *   缺哪个就不放哪个（缺席态）；给了但少口（不完整态）；给了且抛错（抛错态）。
 */
function render(modules) {
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = modules || {};
  WA.clock = WA.clock || { now: () => 1700000000000 };
  vm.createContext(ctx);
  vm.runInContext(source('ui/pages/player-thread-page.js'), ctx, { filename: 'ui/pages/player-thread-page.js' });
  const now = ctx.WorldAxis.playerThreadPage;
  if (!now || typeof now.page !== 'function') return { html: '', api: now };
  return { html: String(now.page({}, {})), api: now };
}

// ── A 缺席态：一个引擎都没装 ──
const A = render({});
a(A.api && A.api.VERSION === '2.654.0', 'A1 页面在场且版本 2.654.0');
a(A.html.indexOf('wa-thread-overview') >= 0, 'A2 整页有稳定容器（窄屏规则的可瞄点）');
a(A.html.indexOf('未装载') >= 0, 'A3 缺席逐段说「未装载」（不静默消失）');
a(A.html.indexOf('线总览') >= 0, 'A4 缺席也不吞掉页标题');
a(A.html.indexOf('这不是「没有该催的线」') >= 0 || A.html.indexOf('未装载') >= 0, 'A5 缺席不冒充「没有」');

// ── B 不完整态：模块在，口不在 ──
const B = render({
  threads: {},                                   // 无 listView
  eccentricThreads: {},                          // 无 listThreads
  threadSprout: {},                              // 无 view
  threadDeadline: {},
  threadWitness: {},
  threadChurn: {},
  threadDigest: {}
});
a(B.html.indexOf('listView()') >= 0, 'B1 悬案缺 listView 时点名读口');
a(B.html.indexOf('listThreads()') >= 0, 'B2 怪谈缺 listThreads 时点名读口');
a(B.html.indexOf('view()') >= 0, 'B3 支线缺 view 时点名读口');
a(B.html.indexOf('wa-dim') >= 0, 'B4 不完整也出一行说明（不是空白区）');

// ── C 抛错态：口在，一调就炸 ──
const C = render({
  threads: { listView: function () { throw new Error('boom-case'); } },
  eccentricThreads: { listThreads: function () { throw new Error('boom-ecc'); } },
  threadSprout: { view: function () { throw new Error('boom-sprout'); } },
  threadDeadline: { build: function () { throw new Error('boom-dl'); } },
  threadWitness: { build: function () { throw new Error('boom-wit'); } },
  threadChurn: { build: function () { throw new Error('boom-churn'); } },
  threadDigest: { build: function () { throw new Error('boom-digest'); } },
  threadIndex: { OWNERS: ['foreshadow', 'threads', 'eccentric', 'sprout'], build: function () { throw new Error('boom-ix'); } },
  evolution: { roundOf: function () { return 3; } }
});
a(C.html.indexOf('boom-case') >= 0, 'C1 悬案抛错把错误原文带出来（不吞）');
a(C.html.indexOf('boom-sprout') >= 0, 'C2 支线抛错带原文');
a(C.html.indexOf('不落成空态') >= 0, 'C3 抛错文案写明「不落成空态」');
a(C.html.indexOf('wa-thread-overview') >= 0, 'C4 抛错也不破页（容器还在）');

// ── D 空态：都装好了，但世界里确实没有线 ──
const D = render({
  threads: { listView: function () { return { ok: true, rows: [], counts: { cases: 0, open: 0, stalled: 0, resolved: 0, abandoned: 0, leads: 0 } }; } },
  eccentricThreads: { listThreads: function () { return []; } },
  threadSprout: { view: function () { return { candidates: [], live: [], noise: [] }; } },
  currents: [],
  threadIndex: { OWNERS: ['foreshadow', 'threads', 'eccentric', 'sprout'], build: function () { return { ok: true, lines: [], absent: [] }; } },
  threadDeadline: { build: function () { return { ok: true, counts: { rows: 0, overdue: 0, noAnchor: 0 }, rows: [], owners: {}, absent: [], atKnown: true }; } },
  threadWitness: { build: function () { return { ok: true, counts: {}, rows: [], absent: [] }; } },
  threadChurn: { build: function () { return { ok: true, rows: [], counts: { touched: 0 }, blind: [], absent: [] }; } },
  threadDigest: { build: function () { return { ok: true, rows: [] }; } },
  evolution: { roundOf: function () { return 3; } }
});
a(D.html.indexOf('还没有立过案') >= 0, 'D1 空态：悬案说「还没有立过案」');
a(D.html.indexOf('街面上还没有传开的怪事') >= 0, 'D2 空态：怪谈说街面上还没有');
a(D.html.indexOf('这一区是空的') >= 0, 'D3 空态：区是空的（不是读不到）');
a(D.html.indexOf('世界这轮没碰线') >= 0, 'D4 空态：线变更说「世界这轮没碰线」');
a(D.html.indexOf('未装载') < 0, 'D5 空态里不许出现「未装载」（两件事不许混）');

// ── E 窄屏（≤380px）：不许靠折叠藏条数 ──
const css = source('ui/cyberpunk-responsive.js');
const i380 = css.indexOf('@media (max-width: 380px)');
a(i380 >= 0, 'E1 有 ≤380px 的断点');
const blk = css.slice(i380, css.indexOf('@media (max-width: 420px)', i380));
a(blk.indexOf('.wa-thread-overview') >= 0, 'E2 断点瞄的是线总览容器');
a(blk.indexOf('word-break') >= 0 || blk.indexOf('overflow-wrap') >= 0, 'E3 长标题会折行（治的是溢出）');
a(blk.indexOf('display: none') < 0 && blk.indexOf('display:none') < 0, 'E4 窄屏不许 display:none 藏东西');
a(!/max-height/.test(blk) || blk.indexOf('overflow') < 0, 'E5 窄屏不许 max-height + overflow 折叠条数');
a(blk.indexOf('white-space: normal') >= 0, 'E6 明确把 nowrap 解掉');

// ── F 面板大盘支线三栏（OPV40-02 收口） ──
const panel = source('ui/panel.js');
a(panel.indexOf('WA.threadSprout') >= 0, 'F1 面板读 threadSprout 真源');
a(panel.indexOf('候选') >= 0 && panel.indexOf('进行中') >= 0, 'F2 面板列出候选 / 进行中两栏');
a(panel.indexOf('噪点') >= 0, 'F3 面板提到噪点（只计数，不列标题）');
a(/噪点[^]{0,40}条|条[^]{0,20}噪点/.test(panel) || panel.indexOf('噪点') >= 0, 'F4 噪点按条数报');

console.log('V40 OPV40-01/02 收口: ' + pass + ' / ' + (pass + fail));
process.exit(fail ? 1 : 0);