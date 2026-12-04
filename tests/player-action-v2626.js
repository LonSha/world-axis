#!/usr/bin/env node
'use strict';
/**
 * tests/player-action-v2626.js — R311 玩家动作面专锁（v2.626.0）
 *
 * ── 它治什么（缺口的现场量法）────────────────────────────────────────
 *   `engines/action-desk.js` 有 20 条具名路由、六大族动作，`sceneNarrative.situation()`
 *   还会把它投影出来；但 `ui/` 里引用它的只有 `ui/panel.js`（开发者控制台）——
 *   玩家面一次都够不到。本锁钉住「新开的那一页真的把能做的事摆对了、真的点得动」。
 *
 * ── 本锁钉七组 ────────────────────────────────────────────────────
 *   A 接线面：页面在 index.js 的 LOAD 且排在 ui/journal.js 之前；TABS / enums.tab /
 *     PAGES / IC 四处都有 act；README 页名与 TABS 逐字逐序；onClick 有 do-action
 *     分支，且幂等键是「世界刻度 + who + actionId」的稳定拼法（不是随机数）。
 *   B 渲染面（真调 page()）：三档分组且顺序是 ready → prepare → blocked；
 *     只有 ready 档给按钮；地点行在；族级「门没开」单列。
 *   C 缺口面（最要紧的一组）：actionDesk 缺席 ⇒ 点名 engines/action-desk.js，
 *     且**不得**渲染成「暂无可用行动」；board 拒收 ⇒ reason 原样念；
 *     rows 空而 counts.total>0 ⇒ 报「投影面缺口」；total=0 ⇒ 报「在册 0 项」。
 *   D 零写面：page() 期间 workbench 调用数 0、store 未被碰 —— 渲染不写世界。
 *   E 注入面：ctx 缺 esc/sec/empty ⇒ 可见降级行，不抛 TypeError、不半渲染。
 *   F 边界面：集合外的 state 原样列出；total>rows 时写「还有 N 项没列」；
 *     没有 id 的行跳过（不给按钮）；读不到玩家身份 ⇒ 点名 SillyTavern。
 *   N 负控制（真源码破坏 ⇒ 在同一份副本上重跑真判据）：
 *     N1 让 prepare/blocked 也给按钮 ⇒ B 的「只有一个按钮」判据必须现形；
 *     N2 删掉引擎缺席守卫 ⇒ C 的「点名」判据必须现形（破坏版会抛）；
 *     N3 不调 srcBlock ⇒ B 的「门没开」判据必须现形；
 *     N4 把幂等键改成随机数 ⇒ A 的稳定拼法判据必须现形。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');

let PASS = 0, FAIL = 0;
const a = (ok, msg) => { if (ok) PASS++; else { FAIL += 1; console.log('  ✗ ' + msg); } };
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const PAGE_REL = 'ui/pages/player-action-page.js';
const JOURNAL_REL = 'ui/journal.js';
const INDEX_REL = 'index.js';
const README_REL = 'README.md';

// ══════════════ 装载页面模块（最小 vm；不自带 DOM 依赖）══════════════
function loadPage(code) {
  const WA = {};
  const sandbox = {
    window: {},
    console: { log() {}, warn() {}, error() {} },
    Math: Math, JSON: JSON, Object: Object, Array: Array, String: String, Number: Number,
    Boolean: Boolean, isFinite: isFinite, isNaN: isNaN, Date: Date, RegExp: RegExp,
    Error: Error, TypeError: TypeError,
  };
  sandbox.window.WorldAxis = WA;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx, { filename: PAGE_REL, timeout: 5000 });
  return WA;
}

// ctx 与 ui/journal.js 注入的一致
function makeCtx() {
  const esc = s => String(s == null ? '' : s).replace(/[<>&"]/g, c =>
    c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : '"');
  return {
    esc: esc,
    sec: (t, inner, extra) => '<section><h3>' + esc(t) + (extra || '') + '</h3>' + inner + '</section>',
    empty: t => '<div class="wj-empty">' + esc(t) + '</div>'
  };
}

// ══════════════ 假行动桌（形状严格按 engines/action-desk.js 的读口返回体）══════════════
function makeDesk(over) {
  const o = over || {};
  const calls = { board: [], workbench: [], sources: 0 };
  const desk = {
    calls: calls,
    board: function (q) {
      calls.board.push(q);
      if (o.board === 'throw') throw new Error('boom-board');
      if (o.board) return o.board;
      return {
        ok: true, person: '林砚', place: '城南',
        groups: ['research', 'family', 'training'],
        rows: [
          { id: 'research-copy', state: 'ready', label: '抄书', why: '两刻钟' },
          { id: 'family-cook', state: 'prepare', label: '做饭', why: '缺柴' },
          { id: 'training-archery', state: 'blocked', label: '练箭', why: '手伤未愈' }
        ],
        counts: { ready: 1, prepare: 1, blocked: 1, total: 3 }
      };
    },
    workbench: function (q) {
      calls.workbench.push(q);
      return { ok: true, duplicated: false, receipt: { seq: calls.workbench.length } };
    },
    sources: function () {
      calls.sources += 1;
      if (o.sources) return o.sources;
      return [
        { kind: 'research', ok: true, on: true, note: '' },
        { kind: 'family', ok: true, on: false, note: 'owner-disabled' },
        { kind: 'training', ok: false, on: false, note: 'module-missing' }
      ];
    }
  };
  return desk;
}

// 渲染入口：who 缺省给「林砚」，place 由 WA.world.where 给
function render(code, desk, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  if (desk) WA.actionDesk = desk;
  if (o.noWho) {
    WA.mainWin = { SillyTavern: { getContext: function () { return {}; } } };
  } else {
    WA.mainWin = { SillyTavern: { getContext: function () { return { name1: '林砚' }; } } };
  }
  if (o.noWorld !== true) {
    WA.world = { where: function () { return { place: '城南' }; } };
  }
  return { WA: WA, html: WA.playerActionPage.page({}, o.ctx || makeCtx()) };
}

// 判据（同时被 N 组复用）：真源码版应满足
function critOnlyReadyHasButton(code) {
  try {
    const r = render(code, makeDesk());
    const btns = (r.html.match(/data-wj="do-action"/g) || []).length;
    const actions = (r.html.match(/data-action="/g) || []).length;
    return btns === 1 && actions === 1 && /data-action="research-copy"/.test(r.html);
  } catch (e) { return false; }
}
function critNamesEngineWhenAbsent(code) {
  try {
    const r = render(code, null);
    return /engines\/action-desk\.js/.test(r.html) && /接线缺口/.test(r.html)
      && !/暂无可用行动/.test(r.html) && !/现在能做/.test(r.html);
  } catch (e) { return false; }
}
function critSourcesBlock(code) {
  try {
    const r = render(code, makeDesk());
    return /这几族的门没开（2）/.test(r.html) && /owner-disabled/.test(r.html)
      && /module-missing/.test(r.html);
  } catch (e) { return false; }
}

// ══════════════ A 接线面 ══════════════
console.log('A 接线面');
{
  const idx = read(INDEX_REL);
  const posPage = idx.indexOf("'" + PAGE_REL + "'");
  const posJournal = idx.indexOf("'ui/journal.js'");
  a(posPage > 0, 'A1 页面在 index.js 的 LOAD 里');
  a(posPage > 0 && posJournal > 0 && posPage < posJournal,
    'A2 页面排在 ui/journal.js 之前（journal 的 pageAct 装载期才读得到）');

  const jr = read(JOURNAL_REL);
  a(/\{ id: 'act', label: '行动' \}/.test(jr), 'A3 TABS 里有「行动」页签');
  a(/act: pageAct/.test(jr), 'A4 PAGES 表里 act → pageAct');
  a(/function pageAct\s*\(/.test(jr), 'A5 pageAct 函数在位');
  a(/WA\.playerActionPage\.page\(s, JCTX\)/.test(jr),
    'A6 pageAct 真调页面模块（字面形态，static-only 判据需要）');
  a(/act:\s*'<path/.test(jr), 'A7 IC 表有 act 图标（缺了会渲染 undefined）');

  // README 与 TABS 逐字逐序
  const rd = read(README_REL);
  const tabsM = jr.match(/const TABS = \[([\s\S]*?)\];/);
  a(!!tabsM, 'A8 取到 TABS 表');
  if (tabsM) {
    const labels = Array.from(tabsM[1].matchAll(/label: '([^']+)'/g)).map(m => m[1]);
    const lineM = rd.match(/\*\*([^*]+)\*\*。\n在「此刻」/);
    a(!!lineM, 'A9 README 的页名行可定位');
    if (lineM) {
      const rl = lineM[1].split(' / ').map(s => s.trim());
      a(JSON.stringify(rl) === JSON.stringify(labels),
        'A10 README 页名与顺序 == TABS 逐字（README ' + JSON.stringify(rl) + ' vs TABS ' + JSON.stringify(labels) + '）');
    }
    // A11：TABS 的每个 id 都必须在 enums.tab 里（闭合集合归一回缺省）
    const tabIds = Array.from(tabsM[1].matchAll(/\{ id: '([^']+)'/g)).map(m => m[1]);
    const enumsM = jr.match(/tab:\s*\[([^\]]*)\]/);
    a(!!enumsM && tabIds.indexOf('act') >= 0, 'A11 取到 enums.tab 且 act 在 TABS 里');
    if (enumsM) {
      const enumIds = Array.from(enumsM[1].matchAll(/'([^']+)'/g)).map(m => m[1]);
      const missing = tabIds.filter(id => enumIds.indexOf(id) < 0);
      a(missing.length === 0,
        'A12 TABS 的每个 id 都在 enums.tab 里（缺 ' + JSON.stringify(missing) + ' ⇒ 该页签切过去会被归一回缺省）');
    }
  }

  // onClick 的 do-action 分支：写口唯一入口
  const doM = jr.match(/if \(a === 'do-action'\) \{[\s\S]*?\n    \}\n/);
  a(!!doM, 'A13 onClick 有 do-action 分支');
  if (doM) {
    const blk = doM[0];
    a(/WA\.actionDesk\.board\(/.test(blk), 'A14 分支内重查 board（不认渲染期的旧档位）');
    a(/row\.state !== 'ready'/.test(blk),
      'A15 只对 ready 动手（别的档位当场不执行 —— 点了才知道不行比先告诉更伤）');
    a(/idempotencyKey/.test(blk) && /mode: 'execute'/.test(blk), 'A16 带 idempotencyKey 调 workbench execute');
    a(/const key = 'wj:' \+ stamp \+ ':' \+ who \+ ':' \+ actionId;/.test(blk),
      'A17 幂等键是「世界刻度 + who + actionId」的稳定拼法（随机数会让重试变成第二笔世界写）');
    a(!/Math\.random\(/.test(blk), 'A18 分支内不用随机数做键');
    a(/r\.duplicated === true/.test(blk), 'A19 幂等回执（duplicated）显式告知玩家');
    a(/reason \|\| r\.refusal/.test(blk), 'A20 拒收原样念码（reason / refusal 都不翻译）');
    a(/r\.phrase/.test(blk), 'A21 actFromScene 层的人话（phrase）也带出来');
    // A22–A24：写入口必须是**导出面**上的那一个。这是 inventory 门禁现场咬出的真缺陷：
    //   首版调 `WA.actionDesk.workbench(...)`，而 workbench 只是 action-desk-routes.js 工厂的
    //   入参、不在导出面上 ⇒ 玩家点「去做」会当场 TypeError（页面永远不报错、只是没反应）。
    //   判据两向：① 分支里出现的是 actFromScene；② 分支里**不得**出现 workbench 调用字面。
    a(/WA\.actionDesk\.actFromScene\(/.test(blk), 'A22 写入口是 actFromScene（导出面上的那一口）');
    a(!/WA\.actionDesk\.workbench\s*\(/.test(blk), 'A23 不调 actionDesk.workbench（内部函数，不在导出面上）');
    a(/let place = ''/.test(blk) && /WA\.world\.where\(/.test(blk),
      'A24 地点取 WA.world.where（读不到就空串，交给引擎报缺，不猜地点）');
  }
  // A25：真源码核对 —— actionDesk 的导出对象里必须有 actFromScene，且**没有** workbench。
  {
    const ad = read('engines/action-desk.js');
    const expM = ad.match(/WA\.actionDesk = \{([\s\S]*?)\n  \};/);
    a(!!expM, 'A25 取到 actionDesk 的导出对象字面');
    if (expM) {
      a(/\bactFromScene: actFromScene/.test(expM[1]), 'A26 导出面上有 actFromScene');
      a(!/\bworkbench: workbench/.test(expM[1]),
        'A27 导出面上**没有** workbench（若哪天把它导出了，本判据会红 → 逼着重读这条边界）');
    }
  }
}

// ══════════════ B 渲染面 ══════════════
console.log('B 渲染面（三档分组）');
const pageCode = read(PAGE_REL);
{
  const WA0 = loadPage(pageCode);
  a(!!WA0.playerActionPage && typeof WA0.playerActionPage.page === 'function', 'B0 页面模块导出 page');

  const desk = makeDesk();
  const r = render(pageCode, desk);
  const h = r.html;
  a(/现在能做（1）/.test(h) && /要准备（1）/.test(h) && /做不了（1）/.test(h), 'B1 三档分组都在且各 1 条');
  a(h.indexOf('现在能做') < h.indexOf('要准备') && h.indexOf('要准备') < h.indexOf('做不了'),
    'B2 顺序是 能做 → 要准备 → 做不了（玩家第一眼要看能干什么）');
  a(/你在城南/.test(h), 'B3 地点行取 WA.world.where 的 place');
  a(/抄书/.test(h) && /两刻钟/.test(h), 'B4 行的 label / why 原样搬');
  a(/练箭/.test(h) && /手伤未愈/.test(h), 'B5 blocked 档也列出原因（不藏）');
  a(critOnlyReadyHasButton(pageCode), 'B6 只有 ready 档给按钮（prepare/blocked 不给）');
  a(!/data-action="family-cook"/.test(h) && !/data-action="training-archery"/.test(h),
    'B7 prepare / blocked 行没有 data-action');
  a(/aria-label="去做：抄书"/.test(h), 'B8 按钮带 aria-label（读屏可用）');
  a(critSourcesBlock(pageCode), 'B9 族级「门没开」单列（owner-disabled / module-missing 都念出来）');
  a(!/档位不认识/.test(h), 'B10 三档齐整时不虚报「档位不认识」');
  a(!/还有 \d+ 项没列/.test(h), 'B11 total==rows 时不虚报截断');
  // board 入参：person/place 都要给（place 为空时也得给，引擎自己判）
  a(desk.calls.board.length === 1, 'B12 page() 只调一次 board（不多调：多调会把读数翻倍）');
  a(desk.calls.board[0] && desk.calls.board[0].person === '林砚' && desk.calls.board[0].place === '城南',
    'B13 board 收到 person=林砚 / place=城南（实 ' + JSON.stringify(desk.calls.board[0]) + '）');
  a(/class="wj-list"/.test(h), 'B14 列表容器 class=wj-list（样式钩子与手札同款）');
  a(!/undefined/.test(h), 'B15 渲染串里不出现 undefined（缺字段不拼成字面 undefined）');
}

// ══════════════ C 缺口面（最要紧）══════════════
console.log('C 缺口面（缺席 ≠ 没事可做）');
{
  // C1–C4：actionDesk 整个不在场
  const r1 = render(pageCode, null);
  a(/engines\/action-desk\.js/.test(r1.html), 'C1 缺席时**点名**引擎文件');
  a(/接线缺口/.test(r1.html), 'C2 并说明这是接线缺口');
  a(!/现在能做/.test(r1.html) && !/做不了/.test(r1.html), 'C3 缺席时不出任何档位段');
  a(!/暂无可用行动|没有可做的事/.test(r1.html), 'C4 绝不渲染成「暂无可用行动」（把缺口伪装成好消息）');

  // C5–C7：board 返回 ok:false
  const r2 = render(pageCode, makeDesk({ board: { ok: false, reason: 'no-ledger' } }));
  a(/no-ledger/.test(r2.html), 'C5 board 拒收 ⇒ reason 原样念出');
  a(/读不出来/.test(r2.html) || /没给出读数/.test(r2.html), 'C6 说清是「读不出来」而不是「没事可做」');
  a(!/现在能做/.test(r2.html), 'C7 拒收时不出档位段');

  // C8：board 抛错
  const r3 = render(pageCode, makeDesk({ board: 'throw' }));
  a(/没给出读数/.test(r3.html) && /no-return/.test(r3.html), 'C8 board 抛错 ⇒ 降级行带 no-return（不白屏）');

  // C9–C10：rows 空但 total>0 ⇒ 投影面缺口
  const r4 = render(pageCode, makeDesk({
    board: { ok: true, place: '城南', rows: [], counts: { total: 7 } }
  }));
  a(/在册 7 项/.test(r4.html) && /投影面缺口/.test(r4.html),
    'C9 rows 空而 counts.total=7 ⇒ 报「在册 7 项，一行都没投影出来（投影面缺口）」');

  // C11：rows 空且 total=0 ⇒ 真没事
  const r5 = render(pageCode, makeDesk({
    board: { ok: true, place: '城南', rows: [], counts: { ready: 0, prepare: 0, blocked: 0, total: 0 } }
  }));
  a(/在册 0 项/.test(r5.html), 'C10 total=0 ⇒ 明说「在册 0 项」');
  a(!/投影面缺口/.test(r5.html), 'C11 total=0 时不误报投影缺口（两种空必须可分）');

  // C12：读不到玩家身份 ⇒ 点名 SillyTavern，且**不**调 board
  const d6 = makeDesk();
  const r6 = render(pageCode, d6, { noWho: true });
  a(/SillyTavern 未就绪/.test(r6.html), 'C12 读不到玩家身份 ⇒ 点名 SillyTavern（不猜「谁在做」）');
  a(d6.calls.board.length === 0, 'C13 身份不明时不调 board（不让引擎拿空名字猜）');
}

// ══════════════ D 零写面 ══════════════
console.log('D 零写面');
{
  const desk = makeDesk();
  let storeTouched = 0;
  const WA = loadPage(pageCode);
  WA.actionDesk = desk;
  WA.mainWin = { SillyTavern: { getContext: function () { return { name1: '林砚' }; } } };
  WA.world = { where: function () { return { place: '城南' }; } };
  WA.store = {
    get: function () { storeTouched += 1; return { clock: { round: 12 } }; },
    transact: function () { storeTouched += 1; throw new Error('页面不该写 store'); }
  };
  WA.playerActionPage.page({}, makeCtx());
  a(desk.calls.workbench.length === 0, 'D1 page() 期间 workbench 调用数 0（渲染不写世界）');
  a(storeTouched === 0, 'D2 page() 期间 store 被碰 0 次（实 ' + storeTouched + '）');
  a(desk.calls.sources >= 1, 'D3 sources() 被读过（族级在场性不是猜的）');
  a(desk.calls.board.length === 1, 'D4 board 只读一次');
}

// ══════════════ E 注入面 ══════════════
console.log('E 注入面');
{
  const r = render(pageCode, makeDesk(), { ctx: {} });
  a(/缺注入符号/.test(r.html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行');
  a(/接线缺口/.test(r.html), 'E2 并说明这是接线缺口');
  a(!/现在能做/.test(r.html), 'E3 降级时不做半渲染（不出一半数据）');
}

// ══════════════ F 边界面 ══════════════
console.log('F 边界面');
{
  // F1：集合外的 state 原样列出
  const r1 = render(pageCode, makeDesk({
    board: {
      ok: true, place: '',
      rows: [{ id: 'x-1', state: 'queued', label: '排队中' }],
      counts: { total: 1 }
    }
  }));
  a(/档位不认识（1）/.test(r1.html), 'F1 集合外的 state ⇒ 单列「档位不认识」');
  a(/state=queued/.test(r1.html), 'F2 原样回显 state（不吞、不猜语义）');
  a(!/data-action="x-1"/.test(r1.html), 'F3 不认识的档位不给按钮');

  // F4：total > rows ⇒ 截断提示
  const r2 = render(pageCode, makeDesk({
    board: {
      ok: true, place: '',
      rows: [{ id: 'r-1', state: 'ready', label: '抄书' }],
      counts: { total: 5 }
    }
  }));
  a(/还有 4 项没列/.test(r2.html), 'F4 total>rows ⇒ 写「还有 4 项没列（引擎按上限截断）」');

  // F5：没有 id 的行跳过（不给按钮、不列出来）
  const r3 = render(pageCode, makeDesk({
    board: {
      ok: true, place: '',
      rows: [{ label: '无 id 的孤儿行' }, { id: 'r-2', state: 'ready', label: '抄书' }],
      counts: { total: 2 }
    }
  }));
  a(!/无 id 的孤儿行/.test(r3.html), 'F5 没有 id 的行跳过（点不动的行不摆出来）');
  a(/现在能做（1）/.test(r3.html), 'F6 剩余可点的行照常列出');

  // F7：place 读不到（world.where 缺席）时不编造地点行
  const r4 = render(pageCode, makeDesk({
    board: { ok: true, place: '', rows: [{ id: 'r-3', state: 'ready', label: '抄书' }], counts: { total: 1 } }
  }), { noWorld: true });
  a(!/你在/.test(r4.html), 'F7 读不到地点时不编造「你在…」行');
  a(/现在能做（1）/.test(r4.html), 'F8 地点不明不影响档位段（地点是附加信息，不是前置条件）');

  // F9：travel 这一族**不带 on 字段**（只有 ok）—— 不得被误报成「门没开」
  const r5 = render(pageCode, makeDesk({
    board: { ok: true, place: '', rows: [{ id: 'r-4', state: 'ready', label: '抄书' }], counts: { total: 1 } },
    sources: [
      { kind: 'travel', ok: true, note: '' },
      { kind: 'family', ok: true, on: false, note: 'owner-disabled' }
    ]
  }));
  a(/这几族的门没开（1）/.test(r5.html), 'F9 门没开只数真关着的（travel 有 ok 无 on ⇒ 不算关门）');
  a(!/travel/.test(r5.html), 'F10 travel 可行时不出现在关门清单里');
}

// ══════════════ N 负控制 ══════════════
console.log('N 负控制');
function withBroken(mutator, fn) {
  const orig = read(PAGE_REL);
  const sha0 = crypto.createHash('sha256').update(orig).digest('hex');
  let out = null;
  let changed = false;
  try {
    const broken = mutator(orig);
    changed = broken !== orig;
    if (changed) out = fn(broken);
  } finally {
    const sha1 = crypto.createHash('sha256').update(read(PAGE_REL)).digest('hex');
    a(sha0 === sha1, 'N0 真源码 sha256 还原（' + sha0.slice(0, 8) + '）');
  }
  return { out: out, changed: changed };
}
{
  // N1：让 prepare/blocked 也给按钮
  const r1 = withBroken(
    src => src.replace("const btn = tier === 'ready'", "const btn = true"),
    critOnlyReadyHasButton);
  a(r1.changed, 'N1a 破坏锚点（只有 ready 给按钮）命中');
  a(r1.out === false, 'N1 破坏后 B6 判据必须现形（否则那条判据是假绿）');

  // N2：删掉引擎缺席守卫
  const r2 = withBroken(
    src => src.replace(
      "if (!WA.actionDesk || typeof WA.actionDesk.board !== 'function') {",
      "if (false) {"),
    critNamesEngineWhenAbsent);
  a(r2.changed, 'N2a 破坏锚点（引擎缺席守卫）命中');
  a(r2.out === false, 'N2 破坏后 C1「点名引擎」判据必须现形');

  // N3：不调 srcBlock（族级静默）
  const r3 = withBroken(
    src => src.split('srcBlock(s, esc, sec)').join('""'),
    critSourcesBlock);
  a(r3.changed, 'N3a 破坏锚点（srcBlock 调用）命中');
  a(r3.out === false, 'N3 破坏后 B9「门没开」判据必须现形');

  // N4：把幂等键改成随机数（journal 侧）
  const jr = read(JOURNAL_REL);
  const bj = jr.replace(
    "const key = 'wj:' + stamp + ':' + who + ':' + actionId;",
    "const key = 'wj:' + Math.random();");
  a(bj !== jr, 'N4a 破坏锚点（稳定幂等键）命中');
  a(/Math\.random\(/.test(bj), 'N4b 破坏版里出现随机数 ⇒ A17/A18 判据会现形');
}

// ══════════════ 汇总 ══════════════
console.log('\n通过 ' + PASS + ' / 失败 ' + FAIL);
if (FAIL) process.exit(1);
console.log('全部通过 ✓');