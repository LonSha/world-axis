'use strict';
/**
 * V40 OPV40-12 专项锁（v2.654.0）· 第 30 期
 *   `thread-settled`：已收的线 —— **只用 owner 自己的终态词表判**，判不了的三本如实说「没判」。
 *   余绪页第九块「已收的线」：四态不同形，且**不提供复活**。
 *
 * ── 它钉的七件事 ────────────────────────────────────────────────
 *   ① **不写第二份词表**：终态词只从 `WA.threads.TERMINAL` / `WA.foreshadow.TERMINAL` 读；
 *      换掉 owner 的词表，结果必须跟着变（`B6`）—— 否则那几个字就是本模块自己编的；
 *   ② **判不了的不猜**：eccentricThreads / threadSprout / 暗流 都没导出终态词表 ⇒ 进 `unjudged[]`，
 *      **且它们一条都不许出现在 `rows[]` 里**（在判不了的本上列条目 = 编造「已收」）；
 *   ③ **余波只取 owner 写下的字段**（answer / abandonReason / eventId / recycleReason）；
 *      `dropped` 本来就不带 ⇒ `closureKnown:false`，不拿标题冒充；
 *   ④ 缺席四态不同形：store 缺席 / owner 词表缺席 / 那一本的账缺席 / 账为空；
 *   ⑤ **不复活**：导出面上一个写口都没有（无 open / revive / resolve / settle）；
 *   ⑥ 页面第九块四态不同形，且**始终**说「不在这里复活」；`IDS` 仍 8（第九块不进 BLOCKS）；
 *   ⑦ 负控制两向：每条判据先断「原版为真」，再断「破坏后为假」。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const ENG_REL = 'engines/thread-settled.js';
const PAGE_REL = 'ui/pages/player-aftermath-page.js';
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

/** 世界状态构造：threads / memory.foreshadows / currents 三本真源。 */
function stateOf(opt) {
  const o = opt || {};
  const s = {};
  if (o.threads !== undefined) s.threads = o.threads;
  if (o.foreshadows !== undefined) s.memory = { foreshadows: o.foreshadows };
  if (o.currents !== undefined) s.currents = o.currents;
  return s;
}
function load(opt) {
  const o = opt || {};
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.clock = { now: function () { return 1700000000000; } };
  if (o.noStore) { /* 故意不装 store */ }
  else {
    WA.store = {
      gets: 0,
      get: function () {
        WA.store.gets += 1;
        if (o.storeThrow) throw new Error(o.storeThrow);
        return o.state === undefined ? stateOf({}) : o.state;
      },
      transact: function () { throw new Error('settled-must-not-transact'); }
    };
  }
  if (o.threadsTerm !== null && o.threadsTerm !== undefined) WA.threads = { TERMINAL: o.threadsTerm };
  else if (o.threadsTerm === undefined) WA.threads = { TERMINAL: ['resolved', 'abandoned'] };
  if (o.fsTerm !== null && o.fsTerm !== undefined) WA.foreshadow = { TERMINAL: o.fsTerm };
  else if (o.fsTerm === undefined) WA.foreshadow = { TERMINAL: ['triggered', 'recycled', 'dropped'] };
  if (o.eccentric) WA.eccentricThreads = o.eccentric;
  if (o.sprout) WA.threadSprout = o.sprout;
  vm.createContext(ctx);
  vm.runInContext(read(ENG_REL), ctx, { filename: ENG_REL });
  return WA;
}
function loadPage(opt) {
  const o = opt || {};
  const WA = {};
  const sandbox = { console: console, window: { WorldAxis: WA }, WorldAxis: WA };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(o.code || read(PAGE_REL), ctx, { filename: PAGE_REL, timeout: 5000 });
  // 页面装完再挂引擎（页面只在 page() 里读 WA.threadSettled，晚挂也生效）
  if (o.engine !== undefined && o.engine !== null) WA.threadSettled = o.engine;
  return WA;
}
function makeCtx() {
  const esc = s => String(s == null ? '' : s).replace(/[<>&]/g, c => c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;');
  return { esc: esc, sec: (t, body) => '<section><h3>' + esc(t) + '</h3>' + body + '</section>',
    empty: t => '<div class=wj-empty>' + esc(t) + '</div>' };
}

// ===== A 引擎面 =====
console.log('A 引擎面');
{
  const WA = load({ state: stateOf({ threads: [], foreshadows: [], currents: [] }) });
  const ns = WA.threadSettled;
  a(!!ns, 'A1 threadSettled 已装载');
  a(typeof ns.build === 'function', 'A2 build 已导出');
  a(typeof ns.stat === 'function', 'A3 stat 已导出');
  a(Number(ns.CAP) >= 8, 'A4 CAP 有界且导出');
  const src = read(ENG_REL);
  // 扫**代码**而不是注释：头注释里写明 owner 的词表是文档（那不是第二份词表），
  //   但代码里若真出现一份字面量数组，那就是本模块自己编了一套终态词。
  const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  a(!/\[\s*'resolved'\s*,\s*'abandoned'\s*\]/.test(codeOnly), 'A5 代码里没有抄一份 threads 终态词');
  a(!/\[\s*'triggered'\s*,\s*'recycled'\s*,\s*'dropped'\s*\]/.test(codeOnly), 'A6 代码里没有抄一份 foreshadow 终态词');
  a(src.indexOf('.TERMINAL') > 0, 'A7 终态词是从 owner 的 TERMINAL 读的');
  const r = ns.build({ cap: 5 });
  a(r && r.ok === true && r.cap === 5, 'A8 build 回 ok 且认 cap');
}

// ===== B 判得动的两本 =====
console.log('B 判得动的两本');
{
  const WA = load({
    state: stateOf({
      threads: [
        { id: 't1', question: '谁在敲门', status: 'open', leads: [] },
        { id: 't2', question: '那笔钱去哪了', status: 'resolved', answer: '账房挪去补税了', basis: ['l1', 'l2'], resolvedAt: 500 },
        { id: 't3', question: '井里的声音', status: 'abandoned', abandonReason: '没人再提', abandonedAt: 900 },
        { id: 't4', question: '旧名字', status: 'stalled' }
      ],
      foreshadows: [
        { id: 'f1', content: '那把旧刀', status: 'waiting' },
        { id: 'f2', content: '船头的裂纹', status: 'triggered', eventId: 'ev-7', resolvedAt: 700 },
        { id: 'f3', content: '娘留下的信', status: 'recycled', recycleReason: '写完了', recycledAt: 300 },
        { id: 'f4', content: '院里的枣树', status: 'dropped' }
      ],
      currents: []
    })
  });
  const r = WA.threadSettled.build({});
  a(r.rows.length === 5, 'B1 已收 5 条（threads 2 + foreshadow 3；open/stalled/waiting 不算）');
  a(r.counts.active === 3, 'B2 非终态 3 条计入 active（没有混进已收）');
  const byKey = {};
  r.rows.forEach(function (x) { byKey[x.lineKey] = x; });
  a(byKey['threads:t2'] && byKey['threads:t2'].closure === '账房挪去补税了'
    && byKey['threads:t2'].closureFrom === 'answer', 'B3 resolved 的余波取 answer');
  a(byKey['threads:t2'].basis === 2, 'B4 resolved 带上凭几条线索结的（basis 条数）');
  a(byKey['threads:t3'] && byKey['threads:t3'].closure === '没人再提'
    && byKey['threads:t3'].closureFrom === 'abandonReason', 'B5 abandoned 的余波取 abandonReason');
  a(byKey['foreshadow:f2'] && byKey['foreshadow:f2'].closure === 'ev-7', 'B6 triggered 的余波取 eventId');
  a(byKey['foreshadow:f3'] && byKey['foreshadow:f3'].closure === '写完了', 'B7 recycled 的余波取 recycleReason');
  a(byKey['foreshadow:f4'] && byKey['foreshadow:f4'].closureKnown === false
    && byKey['foreshadow:f4'].closure === '', 'B8 dropped 不带余波字段 ⇒ closureKnown:false（不拿标题冒充）');
  a(r.rows.map(function (x) { return x.lineKey; }).join() === 'threads:t3,foreshadow:f2,threads:t2,foreshadow:f3,foreshadow:f4',
    'B9 收得最晚的在前（t3@900 → f2@700 → t2@500 → f3@300 → f4@0），实 '
    + r.rows.map(function (x) { return x.lineKey; }).join());
  a(r.judged.length === 2 && r.judged[0].from === 'WA.threads.TERMINAL', 'B10 judged 逐 owner 记来源');

  // B11 负控制：换掉 owner 的词表 ⇒ 判定跟着变（证明词表不是本模块自带的）
  const WA2 = load({
    threadsTerm: ['stalled'],
    state: stateOf({
      threads: [
        { id: 't1', question: '谁在敲门', status: 'open' },
        { id: 't4', question: '旧名字', status: 'stalled' }
      ], foreshadows: [], currents: []
    })
  });
  const r2 = WA2.threadSettled.build({});
  a(r2.rows.length === 1 && r2.rows[0].lineKey === 'threads:t4',
    'B11 换掉 WA.threads.TERMINAL ⇒ 只认新词表里的那个终态（词表归 owner）');
}

// ===== C 判不了的三本 =====
console.log('C 判不了的三本');
{
  const WA = load({
    state: stateOf({
      threads: [{ id: 't1', question: 'q', status: 'resolved', answer: 'a' }],
      foreshadows: [],
      currents: [{ id: 'c1', title: '暗流一', stage: '已结束' }, { id: 'c2', title: '暗流二', stage: '涌动' }, { kind: 'seed', id: 's1' }]
    }),
    eccentric: { listThreads: function () { return [{ id: 'e1', title: 'x', stage: 'settled' }, { id: 'e2', title: 'y', stage: 'rumor_spark' }]; } },
    sprout: { view: function () { return { candidates: [{ id: 'p1' }], live: [{ id: 'p2' }], noise: [{ id: 'p3' }, { id: 'p4' }] }; } }
  });
  const r = WA.threadSettled.build({});
  a(r.unjudged.length === 3, 'C1 三本判不了的都进了 unjudged');
  const owners = r.unjudged.map(function (u) { return u.owner; }).join();
  a(owners === 'eccentric,sprout,current', 'C2 unjudged 逐 owner 列出（顺序固定）');
  a(r.unjudged.every(function (u) { return /没导出终态词表|没有 owner 模块/.test(u.why); }),
    'C3 逐条说清「为何判不了」（没导出词表 / 没有 owner 模块），而不是「没有已收的线」');
  a(r.unjudged[0].lines === 2 && r.unjudged[1].lines === 4 && r.unjudged[2].lines === 2,
    'C4 三本的条目数各自如实（eccentric 2 / sprout 4 / current 2，seeds 不计）');
  a(r.rows.every(function (x) { return x.owner === 'threads'; }),
    'C5 判不了的本里一条都不许出现在 rows（在判不了的本上列条目就是编造已收）');
  a(r.counts.unjudgedLines === 8, 'C6 unjudgedLines 是「没判几条」的合计（2+4+2）');
  a(r.counts.unjudgedOwners === 3, 'C7 unjudgedOwners = 3');

  // C8 负控制：读不出账 ⇒ lines 为 null 且 why 说「连条数都没判」
  const WA2 = load({
    state: stateOf({ threads: [], foreshadows: [], currents: [] }),
    eccentric: { listThreads: function () { throw new Error('boom'); } }
  });
  const r2 = WA2.threadSettled.build({});
  a(r2.unjudged[0].lines === null && /连有几条都没判/.test(r2.unjudged[0].why),
    'C8 listThreads 抛错 ⇒ lines:null + 「连有几条都没判」（不写成 0 条）');
  a(r2.unjudged[2].lines === 0, 'C9 state.currents 是空数组 ⇒ 0 条（空与读不出不同形）');
}

// ===== D 缺席与抛错四态 =====
console.log('D 缺席');
{
  const WA = load({ noStore: true });
  const r = WA.threadSettled.build({});
  a(r.ok === false && r.reason === 'store-absent', 'D1 store 缺席 ⇒ store-absent');
  a(/不是/.test(r.why) && /没有已收的线/.test(r.why), 'D2 why 明说「不是没有已收的线」');

  const WA2 = load({ threadsTerm: null, state: stateOf({ threads: [{ id: 't1', question: 'q', status: 'resolved', answer: 'a' }], foreshadows: [], currents: [] }) });
  const r2 = WA2.threadSettled.build({});
  a(r2.ok === true && r2.rows.length === 0, 'D3 owner 词表缺席 ⇒ 该本一条都不判（不拿「像终态」猜）');
  a(r2.absent.filter(function (x) { return x.owner === 'threads'; }).length === 1
    && /TERMINAL 缺席/.test(r2.absent[0].why), 'D4 absent 点名「WA.threads.TERMINAL 缺席」');

  const WA3 = load({ state: stateOf({ threads: [], foreshadows: [], currents: [] }) });
  const r3 = WA3.threadSettled.build({});
  a(r3.ok === true && r3.rows.length === 0 && r3.counts.settled === 0, 'D5 账里没有终态行 ⇒ ok:true + 0 条（空态不是缺席）');

  const WA4 = load({ storeThrow: 'kaboom', state: stateOf({}) });
  const r4 = WA4.threadSettled.build({});
  a(r4.ok === false && r4.reason === 'store-absent', 'D6 store.get 抛错 ⇒ 仍是 store-absent（不冒充空账）');
}

// ===== E 有界与稳定 =====
console.log('E 有界');
{
  const many = [];
  for (let i = 0; i < 30; i++) many.push({ id: 't' + i, question: 'q' + i, status: 'resolved', answer: 'a' + i, resolvedAt: i });
  const WA = load({ state: stateOf({ threads: many, foreshadows: [], currents: [] }) });
  const r = WA.threadSettled.build({ cap: 4 });
  a(r.rows.length === 4, 'E1 cap 生效（只列 4 条）');
  a(r.counts.settled === 30 && r.truncated === true && r.hidden === 26, 'E2 截断如实报（30 收 / 4 列 / 26 没列）');
  a(r.rows[0].lineKey === 'threads:t29', 'E3 收得最晚的排最前');
  const same = [{ id: 'a', question: 'qa', status: 'resolved', answer: 'x', resolvedAt: 0 },
    { id: 'b', question: 'qb', status: 'resolved', answer: 'y', resolvedAt: 0 }];
  const WA2 = load({ state: stateOf({ threads: same, foreshadows: [], currents: [] }) });
  const r2 = WA2.threadSettled.build({});
  a(r2.rows[0].lineKey === 'threads:a' && r2.rows[1].lineKey === 'threads:b', 'E4 同一时刻保持账上原序（不重排事实）');
}

// ===== F 不复活 / 零写 =====
console.log('F 不复活');
{
  const src = read(ENG_REL);
  a(src.indexOf('WA.store.transact') < 0, 'F1 不调事务');
  a(!/\.set\s*\(/.test(src), 'F2 不写键');
  const WA = load({ state: stateOf({ threads: [], foreshadows: [], currents: [] }) });
  const ns = WA.threadSettled;
  const fns = Object.keys(ns).filter(function (k) { return typeof ns[k] === 'function'; }).sort().join();
  a(fns === 'build,stat', 'F3 导出面只有 build / stat（没有 open / revive / resolve / settle）');
  ['open', 'revive', 'resurrect', 'resolve', 'settle', 'restore'].forEach(function (k, i) {
    a(typeof ns[k] === 'undefined', 'F' + (4 + i) + ' 没有 ' + k + '（不复活是能力上不给，不是嘴上说）');
  });
  a(typeof ns.CAP === 'number' && typeof ns.VERSION === 'string', 'F10 CAP / VERSION 是只读常量');
  a(typeof WA.threadSettled.stat().builds === 'number', 'F11 stat 可读');
}

// ===== G 页面第九块 =====
console.log('G 页面');
{
  // G1 IDS 仍 8：第九块不进 BLOCKS
  const WA0 = loadPage({});
  a(WA0.playerAftermathPage.IDS.length === 8 && WA0.playerAftermathPage.FILES.length === 8,
    'G1 第九块不进 BLOCKS：IDS/FILES 仍各 8 项');

  // G2 引擎缺席 ⇒ 点名文件且不说「没有已收的线」
  const WA2 = loadPage({ engine: null });
  const h2 = WA2.playerAftermathPage.page({}, makeCtx());
  a(/已收的线/.test(h2), 'G2 引擎缺席时这一块仍在（四态之一，不是消失）');
  a(/engines\/thread-settled\.js/.test(h2) && /接线缺口/.test(h2), 'G3 缺席点名 engines/thread-settled.js 并说接线缺口');
  a(!/没有已收的线[。]/.test(h2.replace(/不是「没有已收的线」/g, '')), 'G4 缺席时没有一句说成「没有已收的线」');

  // G5 空账
  const engEmpty = { build: function () { return { ok: true, rows: [], counts: { settled: 0, active: 3, unjudgedOwners: 0, unjudgedLines: 0 }, judged: [{ owner: 'threads' }], absent: [], unjudged: [], hint: '这里只读：已收的线在它自己的账上留着；要接就回那本账上新开一条，不在这里复活' }; } };
  const WA3 = loadPage({ engine: engEmpty });
  const h3 = WA3.playerAftermathPage.page({}, makeCtx());
  a(/这一局还没有已收的线/.test(h3), 'G5 空账说「这一局还没有已收的线」');
  a(/不是这一栏没读/.test(h3), 'G6 空账与「没读」分开说（不同形）');

  // G7 有行 ⇒ 标题 / 账名 / 余波都渲染
  const engRows = { build: function () { return { ok: true,
    rows: [{ lineKey: 'threads:t2', owner: 'threads', title: '那笔钱去哪了', stageWord: 'resolved', closure: '账房挪去补税了', closureFrom: 'answer', closureKnown: true },
      { lineKey: 'foreshadow:f4', owner: 'foreshadow', title: '院里的枣树', stageWord: 'dropped', closure: '', closureFrom: '', closureKnown: false }],
    counts: { settled: 2, active: 1, unjudgedOwners: 3, unjudgedLines: 8 },
    judged: [{ owner: 'threads' }, { owner: 'foreshadow' }], absent: [],
    unjudged: [{ owner: 'eccentric', file: 'engines/eccentric-threads.js', lines: 2, why: '没导出终态词表' },
      { owner: 'sprout', file: 'engines/thread-sprout.js', lines: 4, why: '没导出终态词表' },
      { owner: 'current', file: 'core/store.js（currents）', lines: 2, why: '没导出终态词表' }],
    hint: '这里只读：已收的线在它自己的账上留着；要接就回那本账上新开一条，不在这里复活' }; } };
  const WA4 = loadPage({ engine: engRows });
  const h4 = WA4.playerAftermathPage.page({}, makeCtx());
  a(/那笔钱去哪了/.test(h4) && /悬案/.test(h4), 'G7 已收的行渲染出标题与账名');
  a(/余波：账房挪去补税了/.test(h4), 'G8 余波渲染出来');
  a(/账上没留收掉时的那一句/.test(h4), 'G9 没余波的行照实说没留那一句（不冒充）');
  a(/已收与否没判/.test(h4) && /不猜/.test(h4), 'G10 unjudged 在页面上现形（不是静默省略）');
  a(/不在这里复活/.test(h4), 'G11 页面始终说「不在这里复活」');

  // G12 抛错 / 拒收 两态不同形
  const WA5 = loadPage({ engine: { build: function () { throw new Error('kaput'); } } });
  const h5 = WA5.playerAftermathPage.page({}, makeCtx());
  a(/算不出来/.test(h5) && /kaput/.test(h5) && /不是「没有已收的线」/.test(h5), 'G12 抛错说自己算不出来，且不冒充空账');
  const WA6 = loadPage({ engine: { build: function () { return { ok: false, reason: 'store-absent', why: '世界快照读不出来 —— 这一栏没读，不是「没有已收的线」' }; } } });
  const h6 = WA6.playerAftermathPage.page({}, makeCtx());
  a(/没读出来/.test(h6) && /store-absent/.test(h6), 'G13 拒收报码 + 说没读（不同形）');

  // G14 九块都真渲染（PAINTERS 8 + 第九块）
  const WA7 = loadPage({ engine: engEmpty });
  const h7 = WA7.playerAftermathPage.page({}, makeCtx());
  const secs = (h7.match(/<section>/g) || []).length;
  a(secs >= 9, 'G14 页面至少九块（八块 + 已收的线），实 ' + secs);

  // G15 零写：页面不调写口
  const pg = read(PAGE_REL);
  a(!/\.(register|resolve|abandon|open|revive|restore)\s*\(/.test(pg), 'G15 页面不调任何写口 / 不复活');
}

// ===== N 负控制 =====
console.log('N 负控制');
{
  // N1 破坏 owner 词表后原判据必假
  const WA = load({ threadsTerm: ['resolved'], state: stateOf({
    threads: [{ id: 't3', question: '井里的声音', status: 'abandoned', abandonReason: '没人再提', abandonedAt: 900 }],
    foreshadows: [], currents: [] }) });
  const r = WA.threadSettled.build({});
  a(r.rows.length === 0, 'N1 词表里没有 abandoned ⇒ 它不算已收（判据真的看在词表上）');

  // N2 引擎缺席时页面函数不许抛
  const WA2 = loadPage({ engine: null });
  let threw = '';
  try { WA2.playerAftermathPage.page({}, makeCtx()); } catch (e) { threw = String(e && e.message); }
  a(threw === '', 'N2 引擎缺席时页面不抛（实 ' + threw + '）');

  // N3 ctx 缺 sec/esc 时页面自己报缺席（本页既有契约）
  const WA3 = loadPage({});
  const bad = WA3.playerAftermathPage.page({}, {});
  a(/缺席/.test(bad), 'N3 ctx 不全时页面报缺席而不是抛');

  // N4 造条数时 seeds 不计入暗流（与 thread-index 同口径）
  const WA4 = load({ state: stateOf({ threads: [], foreshadows: [], currents: [{ kind: 'seed', id: 's1' }, { id: 'c1', stage: '涌动' }] }) });
  a(WA4.threadSettled.build({}).unjudged[2].lines === 1, 'N4 暗流计数排除 seeds（与 thread-index 同口径，不重复计）');

  // N5 stat 只报计数、不夹带世界内容
  const st = WA4.threadSettled.stat();
  a(typeof st.builds === 'number' && JSON.stringify(st).indexOf('涌动') < 0, 'N5 stat 不夹带世界内容');
}

console.log('');
console.log('V40-OP12: ' + (fail ? 'FAIL ' + fail + ' / ' + (pass + fail) : 'pass（' + pass + ' 项）'));
process.exit(fail ? 1 : 0);