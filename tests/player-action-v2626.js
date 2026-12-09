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
  // OPV37-09（打点面）：追查链与账本按需注入 —— 不给就是「引擎缺席」那种现场。
  if (o.pursuit) WA.pursuitChain = o.pursuit;
  if (o.livelihood) WA.livelihood = o.livelihood;
  return { WA: WA, html: WA.playerActionPage.page({}, o.ctx || makeCtx()) };
}
// ══════════════ 假追查链（形状严格按 engines/pursuit-chain.js 的读口返回体）══════════════
//   注意 rows 是**列表视图**（clues 是条数），read({chain}) 才是**详情视图**（clues 是数组）。
//   两张表都要假，否则「列表念得出、详情念不出」这种半接线的现场量不出来。
function makePursuit(over) {
  const o = over || {};
  const calls = { read: [], cover: [] };
  const rows = o.rows || [
    { chain: '货栈失火', who: '林砚', place: '城南', status: 'following', total: 4, need: 5, clues: 2, warrant: null },
    { chain: '私盐案', who: '林砚', place: '城南', status: 'netted', total: 6, need: 5, clues: 3, warrant: { ok: true, reason: 'reported' } }
  ];
  const detail = o.detail || {
    '货栈失火': {
      ok: true, chain: '货栈失火', who: '林砚', place: '城南', status: 'following', total: 4, need: 5,
      clues: [{ clue: '更夫的证词', level: 1 }, { clue: '仓门的锁', level: 3 }], warrant: null
    }
  };
  return {
    // 单价是**引擎导出面**上的字段：页面必须读它，不许写死 10。
    COVER_UNIT: (typeof o.unit === 'number' ? o.unit : 10),
    calls: calls,
    read: function (q) {
      calls.read.push(q);
      if (o.read === 'throw') throw new Error('boom-read');
      if (o.read) return o.read;
      if (q && q.chain) return detail[q.chain] || { ok: false, reason: 'missing', chain: q.chain };
      return { ok: true, count: rows.length, rows: rows, netted: rows.filter(function (r) { return r.status === 'netted'; }).length };
    },
    cover: function (q) {
      calls.cover.push(q);
      if (o.cover === 'throw') throw new Error('boom-cover');
      if (o.cover) return o.cover;
      return { ok: true, chain: q.chain, clue: q.clue, spent: (q.pay && q.pay.money) || 0, left: 1, total: 1 };
    }
  };
}
// 假账本（只做页面的两条读：ledgerView / ledger）。bal 传 null ⇒ 读不出结余。
function makeLivelihood(bal) {
  const calls = { view: 0, ledger: [] };
  return {
    calls: calls,
    ledgerView: function () {
      calls.view += 1;
      if (bal === 'throw') throw new Error('boom-view');
      if (bal === null) return { ok: false, reason: 'no-ledger' };
      return { ok: true, balance: bal, income: 100, spent: 100 - bal };
    },
    ledger: function (e) { calls.ledger.push(e); return { ok: true, reason: 'ok' }; }
  };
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
    return /engines\/action-desk\.js/.test(r.html) && /这项功能暂不可用/.test(r.html)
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
// ── OPV37-09 的三条判据（同时被 N 组复用）──
// ① 结余读不出 ⇒ 一条打点按钮都不许有（不凭空替玩家出钱）
function critCoverNeedsBalance(code) {
  try {
    const r = render(code, makeDesk(), { pursuit: makePursuit(), livelihood: makeLivelihood(null) });
    return !/data-wj="do-cover"/.test(r.html) && /账本读不出结余/.test(r.html)
      && /更夫的证词/.test(r.html);   // 线索照样摆出来，只是点不动
  } catch (e) { return false; }
}
// ② 单价必须跟着引擎导出的 COVER_UNIT 走（unit=7 ⇒ 1 级 7 / 3 级 21）
function critCoverPriceFollowsEngine(code) {
  try {
    const r = render(code, makeDesk(), { pursuit: makePursuit({ unit: 7 }), livelihood: makeLivelihood(100) });
    return /打点 7</.test(r.html) && /打点 21</.test(r.html)
      && !/打点 10</.test(r.html) && !/打点 30</.test(r.html);
  } catch (e) { return false; }
}
// ③ 已收网的链不摆按钮（收网是终态，引擎也会拒 already-netted）
function critCoverSkipsNetted(code) {
  try {
    const r = render(code, makeDesk(), { pursuit: makePursuit(), livelihood: makeLivelihood(100) });
    return !/data-chain="私盐案"/.test(r.html) && /收网是终态/.test(r.html);
  } catch (e) { return false; }
}
// ④ 接线层的价必须是 `等级 × unit`（unit 来自引擎导出面，不许写死 10）
//   这条是源码级判据：ui/journal.js 太大、绑 DOM，跑不起来，只能把「价那一行」钉死形态。
//   反面判据同样在形态上：一旦有人把 `* unit` 换成 `* 10`，这里就返回 false。
function critJournalCoverUnit(code) {
  const blk = (code.match(/if \(a === 'do-cover'\) \{[\s\S]*?\n    \}\n/) || [''])[0];
  return /const need = \(typeof hit\.level === 'number' \? hit\.level : 1\) \* unit;/.test(blk)
    && /const unit = \(typeof WA\.pursuitChain\.COVER_UNIT === 'number'/.test(blk);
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
    // v2.652.0（R247）：README 描述的是玩家看到什么，故同源对象是 PLAYER_TABS
    //   （玩家可见十页），不是 TABS 全集 24 项 —— 后者含 14 条只在开发者档
    //   以体检清单出现的页。比全集会恒假，比「都在」会放过少写一页。
    //   取值法：按 id 定位后再往后取该项自己的 label（一行可含多项，不能按行切）。
    const ptM = jr.match(/const PLAYER_TABS = \[([^\]]+)\]/);
    const ptIds = ptM ? Array.from(ptM[1].matchAll(/'([a-z]+)'/g)).map(function (m) { return m[1]; }) : [];
    const labelOfId = function (id) {
      const at = tabsM[1].search(new RegExp("id: '" + id + "'"));
      if (at < 0) return '?' + id;
      const rest = tabsM[1].slice(at);
      const mm = rest.match(/label: '([^']+)'/);
      const nxt = rest.slice(1).search(/id: '[a-z]+'/);
      if (!mm) return '?' + id;
      return (nxt >= 0 && nxt < mm.index) ? '?' + id : mm[1];
    };
    const labels = ptIds.map(labelOfId);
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
      'A17 重复不叠加键是「世界刻度 + who + actionId」的稳定拼法（随机数会让重试变成第二笔世界写）');
    a(!/Math\.random\(/.test(blk), 'A18 分支内不用随机数做键');
    a(/r\.duplicated === true/.test(blk), 'A19 重复不叠加回执（duplicated）显式告知玩家');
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
  // 行动页在手札覆盖层，不在主面板的 a11y 轮转里。启用四种读面再检查实际控件。
  const view = () => ({ enabled: true, wired: true });
  const noWrite = () => { throw new Error('render must not write'); };
  Object.assign(r.WA, { disguiseWrite: { setMask: noWrite, view },
    probeWrite: { probe: noWrite, view }, assembleWrite: { assemble: noWrite, view },
    actPreflight: { preflight: noWrite, candidates: () => ({ rows: [] }), view: () => ({ last: {} }) } });
  const doc = new (require('./ui-dom.js').JSDOMShim)('').window.document;
  const root = doc.createElement('div');
  root.innerHTML = r.WA.playerActionPage.page({}, makeCtx());
  const gate = require('./ui-a11y-gate.js');
  const actual = new Set(Array.from(root.querySelectorAll(gate.CONTROL_SEL), el => gate.accName(el))
    .filter(x => x.how === 'aria-label').map(x => x.name));
  const expected = ['面具口径', '面具露馅', '戴上这张脸', '卸下面具', '淋雨：衣服脏了', '就按这个来',
    '聚众地点', '聚众人数', '聚众', '疏散地点', '疏散后人数', '是否压下骚动', '疏散', '征用资源', '征用数量', '征用',
    '打听对象', '打听哪件事', '去打听', '否认哪件事', '否认的话', '广播名单', '当众否认'];
  const missing = expected.filter(name => !actual.has(name));
  a(!missing.length, 'B16 行动页写入控件有可访问名（缺：' + missing.join('、') + '）');

}

// ══════════════ C 缺口面（最要紧）══════════════
console.log('C 缺口面（缺席 ≠ 没事可做）');
{
  // C1–C4：actionDesk 整个不在场
  const r1 = render(pageCode, null);
  a(/engines\/action-desk\.js/.test(r1.html), 'C1 缺席时**点名**引擎文件');
  a(/这项功能暂不可用/.test(r1.html), 'C2 并说明这是这项功能暂不可用');
  a(!/现在能做/.test(r1.html) && !/做不了/.test(r1.html), 'C3 缺席时不出任何档位段');
  a(!/暂无可用行动|没有可做的事/.test(r1.html), 'C4 绝不渲染成「暂无可用行动」（把缺口伪装成好消息）');

  // C5–C7：board 返回 ok:false
  const r2 = render(pageCode, makeDesk({ board: { ok: false, reason: 'no-ledger' } }));
  a(/no-ledger/.test(r2.html), 'C5 board 拒收 ⇒ reason 原样念出');
  a(/读取失败/.test(r2.html) || /没给出读数/.test(r2.html), 'C6 说清是「读取失败」而不是「没事可做」');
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
  a(/页面未能加载/.test(r.html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行');
  a(/这项功能暂不可用/.test(r.html), 'E2 并说明这是这项功能暂不可用');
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
  a(/档位名（原样 queued）/.test(r1.html), 'F2 原值照留（不吞、不猜语义），键名不上屏');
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
// ══════════════ G 打点面（OPV37-09：被查得见，也出得了手）══════════════
console.log('G 打点面（追查链 + 账本）');
{
  // G1–G3：追查链缺席 ⇒ 点名引擎，且绝不渲染成「没人查你」
  const g0 = render(pageCode, makeDesk(), { livelihood: makeLivelihood(100) });
  a(/engines\/pursuit-chain\.js/.test(g0.html), 'G1 追查链缺席 ⇒ 点名 engines/pursuit-chain.js');
  a(/这项功能暂不可用/.test(g0.html), 'G2 并说明这是这项功能暂不可用（不是没人盯着你）');
  a(!/此刻一条追查链都没有/.test(g0.html), 'G3 缺席时不说「一条链都没有」（把缺口伪装成平安）');

  // G4–G8：正常现场（一条在查 + 一条已收网 / 结余 100 / 单价 10）
  const g1 = render(pageCode, makeDesk(), { pursuit: makePursuit(), livelihood: makeLivelihood(100) });
  const h1 = g1.html;
  a(/追查与打点/.test(h1), 'G4 出了「追查与打点」这一块');
  a(/在册 2 条链/.test(h1), 'G5 念出在册链数（2 条）');
  a(/其中 1 条已收网/.test(h1), 'G6 念出其中 1 条已收网');
  a(/链「货栈失火」：线索总量 4\/5（差 1 才够收网）/.test(h1),
    'G7 详情视图的 total/need/差几 —— 三个数都摆出来（不写「线索很多」）');
  a(/被查的是 林砚/.test(h1) && /（城南）/.test(h1), 'G8 被查的人与地点照念');
  a((h1.match(/data-wj="do-cover"/g) || []).length === 2,
    'G9 未收网链上两条线索各一个打点按钮（实 ' + (h1.match(/data-wj="do-cover"/g) || []).length + '）');
  a(/打点 10</.test(h1) && /打点 30</.test(h1),
    'G10 价 = 等级 × COVER_UNIT（1 级 10 / 3 级 30）');
  a(/更夫的证词/.test(h1) && /1 级 · 价 10/.test(h1), 'G11 线索名与等级写在行上（不藏价位条件）');
  a(/aria-label="打点：仓门的锁（花 30）"/.test(h1), 'G12 按钮带 aria-label（含价，读屏可用）');
  a(/账上结余 100/.test(h1) && /打点每级 10/.test(h1),
    'G13 结余与单价都写在块首（出手前先知道口袋里有几个钱）');

  // G14–G17：三条判据（结余 / 单价 / 已收网），N 组复用
  a(critCoverNeedsBalance(pageCode), 'G14 结余读不出 ⇒ 一个打点按钮都不摆（不凭空掏钱）');
  a(critCoverPriceFollowsEngine(pageCode), 'G15 单价跟着引擎导出的 COVER_UNIT 走（页面没写死 10）');
  a(critCoverSkipsNetted(pageCode), 'G16 已收网的链不摆按钮，并说「收网是终态」');

  // G18–G19：结余不足（结余 15 ⇒ 10 的能打、30 的打不了，并说明差在哪）
  const g2 = render(pageCode, makeDesk(), { pursuit: makePursuit(), livelihood: makeLivelihood(15) });
  a((g2.html.match(/data-wj="do-cover"/g) || []).length === 1,
    'G17 结余 15 ⇒ 只有 10 那条给按钮（30 的不给）');
  a(/结余 15 不够 30/.test(g2.html), 'G18 打不了的那条写明「结余 15 不够 30」（不静默）');

  // G20–G22：读口故障三种现场都要说出来
  const g3 = render(pageCode, makeDesk(), { pursuit: makePursuit({ read: 'throw' }), livelihood: makeLivelihood(100) });
  a(/追查链读取失败（no-return）/.test(g3.html), 'G19 read() 抛错 ⇒ 降级行带 no-return（不白屏）');
  const g4 = render(pageCode, makeDesk(), { pursuit: makePursuit({ read: { ok: false, reason: 'store-unavailable' } }), livelihood: makeLivelihood(100) });
  a(/store-unavailable/.test(g4.html), 'G20 read() 拒收 ⇒ reason 原样念（不翻译成「没人查你」）');
  const g5 = render(pageCode, makeDesk(), {
    pursuit: makePursuit({
      rows: [{ chain: '货栈失火', who: '林砚', place: '城南', status: 'following', total: 4, need: 5, clues: 2 }],
      detail: { '货栈失火': { ok: false, reason: 'missing' } }
    }),
    livelihood: makeLivelihood(100)
  });
  a(/链「货栈失火」读取失败（missing）/.test(g5.html) && !/data-wj="do-cover"/.test(g5.html),
    'G21 列表念得出、详情念不出 ⇒ 点名这条链读取失败，且不摆打点（半接线现场要看得见）');

  // G23：空表 ⇒ 真的没有链（这一句只有在 read 成功空表时才许出现）
  const g6 = render(pageCode, makeDesk(), {
    pursuit: makePursuit({ rows: [] }), livelihood: makeLivelihood(100)
  });
  a(/此刻一条追查链都没有（没人报案、也没人看见）/.test(g6.html), 'G22 空表 ⇒ 明说「一条链都没有」并交代成因');
  a(!/data-wj="do-cover"/.test(g6.html), 'G23 空表时不摆按钮');

  // G24：零写 —— 渲染期不调 cover、不记账、不写 store
  const p = makePursuit(); const lv = makeLivelihood(100);
  let touched = 0;
  const WA7 = loadPage(pageCode);
  WA7.actionDesk = makeDesk();
  WA7.pursuitChain = p; WA7.livelihood = lv;
  WA7.mainWin = { SillyTavern: { getContext: function () { return { name1: '林砚' }; } } };
  WA7.world = { where: function () { return { place: '城南' }; } };
  WA7.store = {
    get: function () { touched += 1; return { clock: { round: 12 } }; },
    transact: function () { touched += 1; throw new Error('页面不该写 store'); }
  };
  let html7 = '';
  try { html7 = WA7.playerActionPage.page({}, makeCtx()); } catch (e) { html7 = ''; }
  a(p.calls.cover.length === 0, 'G24 page() 期间 cover 调用数 0（渲染不写世界）');
  a(lv.calls.ledger.length === 0, 'G25 page() 期间账本没记一笔（记账只在点击之后）');
  a(touched === 0, 'G26 page() 期间 store 被碰 0 次（实 ' + touched + '）');
  a(html7 !== '', 'G27 注入了 store 也不抛（页面自始至终只读）');

  // G28–G34：接线层（ui/journal.js）的 do-cover 分支 —— 源码级判据
  const jr = read(JOURNAL_REL);
  const covM = jr.match(/if \(a === 'do-cover'\) \{[\s\S]*?\n    \}\n/);
  a(!!covM, 'G28 onClick 有 do-cover 分支');
  if (covM) {
    const blk = covM[0];
    a(/WA\.pursuitChain\.read\(\{ chain: chain \}\)/.test(blk),
      'G29 点击时重查这条链（不认渲染期的旧档位）');
    a(/fresh\.status === 'netted'/.test(blk), 'G30 已收网的链当场不执行（收网是终态）');
    a(/WA\.pursuitChain\.cover\(/.test(blk) && /pay: \{ money: need \}/.test(blk),
      'G31 写入口是 pursuitChain.cover（导出面上的那一口）');
    a(/WA\.pursuitChain\.COVER_UNIT/.test(blk) && !/\* 10;/.test(blk),
      'G32 价在点击时按 COVER_UNIT 重算（不写死 10）');
    a(/WA\.livelihood\.ledgerView\(/.test(blk) && /bal === null/.test(blk),
      'G33 结余读不出就不出手（不凭空掏钱）');
    a(/WA\.livelihood\.ledger\(\{ direction: 'out'/.test(blk), 'G34 出手成功后记一笔「出」');
    a(/账没记上/.test(blk), 'G35 记账失败要当面说（静默花钱比拒收更坏）');
    a(/reason \|\| r\.refusal/.test(blk), 'G36 拒收原样念码');
    a(!/Math\.random\(/.test(blk), 'G37 分支内不用随机数');
  }
  // G38：真源码核对 —— pursuitChain 导出面上真有 cover / read / COVER_UNIT
  {
    const pc = read('engines/pursuit-chain.js');
    const expM = pc.match(/WA\.pursuitChain = \{([\s\S]*?)\n  \};/);
    a(!!expM, 'G38 取到 pursuitChain 的导出对象字面');
    if (expM) {
      a(/\bcover: cover/.test(expM[1]), 'G39 导出面上有 cover');
      a(/\bread: read/.test(expM[1]), 'G40 导出面上有 read');
      a(/COVER_UNIT: COVER_UNIT/.test(expM[1]), 'G41 导出面上有 COVER_UNIT（页面读的就是它）');
    }
  }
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
  a(bj !== jr, 'N4a 破坏锚点（稳定重复不叠加键）命中');
  a(/Math\.random\(/.test(bj), 'N4b 破坏版里出现随机数 ⇒ A17/A18 判据会现形');

  // ── N5–N8：OPV37-09（打点面）的四条负控制 ───────────────────────────
  // 纪律：每条破坏前先核「锚点在真源码里恰中 1 次」—— 本轮就是在这里踩过
  //   （加了第十四块后 `if (v.ok !== true) {` 出现两次，锚点不再唯一，破坏改到了别处）。
  const once = (src, needle) => src.split(needle).length - 1;
  const A_CAN = 'const can = bal !== null && bal >= price;';
  const A_PRICE = 'const price = lv * unit;';
  const A_OPEN = "const open = rows.filter(function (x) { return x.status !== 'netted'; });";
  const A_JMUL = ') * unit;';
  a(once(read(PAGE_REL), A_CAN) === 1, 'N5a 锚点「结余门槛」恰中 1 次');
  a(once(read(PAGE_REL), A_PRICE) === 1, 'N6a 锚点「单价乘 unit」恰中 1 次');
  a(once(read(PAGE_REL), A_OPEN) === 1, 'N7a 锚点「只列未收网」恰中 1 次');
  a(once(read(JOURNAL_REL), A_JMUL) === 1, 'N8a 锚点「接线层价乘 unit」恰中 1 次');

  // N5：结余门槛拆掉（谁都摆按钮）⇒ G14 必须现形
  const r5 = withBroken(src => src.replace(A_CAN, 'const can = true;'), critCoverNeedsBalance);
  a(r5.changed, 'N5b 破坏生效（结余门槛已拆）');
  a(r5.out === false, 'N5 破坏后 G14「结余读不出不摆按钮」必须现形（否则那条判据是假绿）');

  // N6：页面把单价写死 10 ⇒ G15 必须现形
  const r6 = withBroken(src => src.replace(A_PRICE, 'const price = lv * 10;'), critCoverPriceFollowsEngine);
  a(r6.changed, 'N6b 破坏生效（单价写死 10）');
  a(r6.out === false, 'N6 破坏后 G15「单价跟着 COVER_UNIT 走」必须现形');

  // N7：已收网的链也列出来 ⇒ G16 必须现形
  const r7 = withBroken(src => src.replace(A_OPEN, 'const open = rows;'), critCoverSkipsNetted);
  a(r7.changed, 'N7b 破坏生效（已收网的链也列了）');
  a(r7.out === false, 'N7 破坏后 G16「已收网不摆按钮」必须现形');

  // N8：接线层的价写死 10 ⇒ G 组的价判据必须现形（源码级，在同一份副本上重跑判据）
  {
    const jrNow = read(JOURNAL_REL);
    const bj2 = jrNow.replace(A_JMUL, ') * 10;');
    a(bj2 !== jrNow, 'N8b 破坏生效（接线层价写死 10）');
    a(critJournalCoverUnit(jrNow) === true, 'N8c 真源码上价判据为真（先证判据不自带假绿）');
    a(critJournalCoverUnit(bj2) === false, 'N8 破坏后「价乘 unit」判据必须现形');
  }
}

// ══════════════ 汇总 ══════════════
console.log('\n通过 ' + PASS + ' / 失败 ' + FAIL);
if (FAIL) process.exit(1);
console.log('全部通过 ✓');