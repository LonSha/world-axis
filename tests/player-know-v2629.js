#!/usr/bin/env node
'use strict';
/**
 * tests/player-know-v2629.js — R314 玩家「所知」专锁（v2.629.0）
 *
 * ── 它治什么（缺口的现场量法）────────────────────────────────────────
 *   `engines/dormant-ladder.js`（六态阶梯，`view()`）与 `engines/misbelief.js`（误信账，
 *   `view({id})`）共同回答一个问题：「你知道什么、你又以为什么」。两台在 `ui/` 里的
 *   引用数都是 0（只有 `ui/panel.js` 的诊断节读过）。于是「听说了三件事、其中两件还信错了」
 *   与「什么都不知道」在玩家眼里同形，而这两句的处置完全不同。
 *
 * ── 本锁钉七组 ──────────────────────────────────────────────────────
 *   A 接线面：页面在 index.js 的 LOAD 且排在 ui/journal.js 之前；TABS / enums.tab /
 *     PAGES / IC 四处都有 know；README 页名与 TABS 逐字逐序；页面用标准别名形态；
 *     pageKnow 用字面形态真调。
 *   B 渲染面：暗线表带阶梯态/来路/属于哪种线；误信表带说法/信度/与真相的关系。
 *   C 缺口面（最要紧的一组）：
 *     · 引擎缺席 ⇒ 点名 engines/*.js 且不得说「没有内容」；
 *     · 被关掉（enabled=false）⇒ 明说被关掉，不得说「你没有线」；
 *     · view 抛错 / 返回非对象 ⇒ 各自的「读不出来」；
 *     · `block === null`（没构建过）与 `picked: 0`（构建过、一条没提）**不许同形**；
 *     · 拿不到 name1 ⇒ 明说拿不到，不得说「你没有误信」；
 *     · misbelief 的 actor-missing ⇒ 拒收码原样念。
 *   D 零写面：page() 期间 store 一次都没被碰、只有两个读口被调。
 *   E 注入面：ctx 缺 esc/sec/empty ⇒ 可见降级行，不抛异常、不半渲染。
 *   F 两向面：三档范围外的 side / truth 原样回显；三态各自成句；未知 state 原样显示。
 *   N 负控制：真源码破坏 ⇒ 在同一份副本上重跑**同款**判据。每条都两向
 *     （先断言破坏锚点恰中 1 次，再断言判据变红）。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
let PASS = 0, FAIL = 0;
const a = (ok, msg) => { if (ok) PASS++; else { FAIL += 1; console.log('  ✗ ' + msg); } };
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const PAGE_REL = 'ui/pages/player-know-page.js';
const JOURNAL_REL = 'ui/journal.js';
const INDEX_REL = 'index.js';
const README_REL = 'README.md';

function loadPage(code) {
  const WA = {};
  const sandbox = {
    window: {}, console: { log() {}, warn() {}, error() {} },
    Math: Math, JSON: JSON, Object: Object, Array: Array, String: String, Number: Number,
    Boolean: Boolean, isFinite: isFinite, isNaN: isNaN, Date: Date, RegExp: RegExp,
    Error: Error, TypeError: TypeError
  };
  sandbox.window.WorldAxis = WA;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx, { filename: PAGE_REL, timeout: 5000 });
  return WA;
}
function makeCtx() {
  const esc = s => String(s == null ? '' : s).replace(/[<>&"]/g, c =>
    c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : '"');
  return {
    esc: esc,
    sec: (t, inner, extra) => '<section><h3>' + esc(t) + (extra || '') + '</h3>' + inner + '</section>',
    empty: t => '<div class="wj-empty">' + esc(t) + '</div>'
  };
}
// 假日引擎：形状严格按 engines/dormant-ladder.js 的 view() 返回体
function makeLadder(over) {
  const o = over || {};
  return {
    calls: 0,
    view: function () {
      this.calls += 1;
      if (o.throws) throw new Error('boom-ladder');
      if ('ret' in o) return o.ret;
      return {
        enabled: true,
        ladder: ['未闻', '听闻', '未确认', '已介入', '已错过', '已了结'],
        items: [
          { id: 'c1', title: '码头的货少了三箱', state: '已介入', at: 1767000000000, how: '公开的', side: 'current' },
          { id: 'f1', title: '谁在夜里点灯', state: '未确认', at: 0, how: '埋着的', side: 'foreshadow' }
        ],
        stat: { reads: 1, leaked: 0, refused: 0, lastReason: '' },
        block: { at: 1767000000000, candidates: 8, picked: 3, quota: 3, mode: 'deepest-first', ladder: [] }
      };
    }
  };
}
// 假误信引擎：形状严格按 engines/misbelief.js 的 view() 返回体
function makeMis(over) {
  const o = over || {};
  return {
    calls: 0,
    view: function (spec) {
      this.calls += 1;
      this.lastSpec = spec;
      if (o.throws) throw new Error('boom-mis');
      if ('ret' in o) return o.ret;
      return {
        ok: true, id: (spec && spec.id) || '', live: 2, wrong: 1,
        beliefs: [
          { about: '三箱货', belief: '是账房贪了', truth: 'known-false', confidence: 72, corrected: false },
          { about: '夜里的灯', belief: '有人在等船', truth: 'unknown', confidence: 40, corrected: false },
          { about: '码头的老周', belief: '他早就走了', truth: 'known-true', confidence: 90, corrected: true }
        ]
      };
    }
  };
}
function render(code, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  if (o.ladder !== null) WA.dormantLadder = 'ladder' in o ? o.ladder : makeLadder();
  if (o.mis !== null) WA.misbelief = 'mis' in o ? o.mis : makeMis();
  if ('name' in o) {
    WA.compat = { context: function () { return { name1: o.name }; } };
  } else {
    WA.compat = { context: function () { return { name1: '旅人' }; } };
  }
  WA.store = {
    get: function () { throw new Error('页面不该碰 store.get'); },
    transact: function () { throw new Error('页面不该写 store'); }
  };
  return { WA: WA, html: WA.playerKnowPage.page({}, o.ctx || makeCtx()) };
}
// ══════════════ 判据（同时被 N 组复用）：真源码版应满足 ══════════════
function critNamesEnginesWhenAbsent(code) {
  try {
    const r = render(code, { ladder: null, mis: null });
    return /engines\/dormant-ladder\.js/.test(r.html) && /engines\/misbelief\.js/.test(r.html)
      && /这一面没接上/.test(r.html) && !/没有你能看见的暗线/.test(r.html)
      && !/没有你还没纠正的判断/.test(r.html);
  } catch (e) { return false; }
}
function critDisabledNotSameAsEmpty(code) {
  try {
    const r = render(code, { ladder: makeLadder({ ret: { enabled: false, ladder: [], items: [], stat: {}, block: null } }) });
    return /被关掉/.test(r.html) && /enabled = false/.test(r.html) && !/没有你能看见的暗线/.test(r.html);
  } catch (e) { return false; }
}
function critNullVsZeroBlock(code) {
  try {
    const a1 = render(code, { ladder: makeLadder({ ret: { enabled: true, items: [], stat: {}, block: null } }) });
    const a2 = render(code, { ladder: makeLadder({ ret: { enabled: true, items: [], stat: {}, block: { candidates: 0, picked: 0, quota: 3 } } }) });
    return /还没有构建过注入单/.test(a1.html) && !/实际提了 0 条/.test(a1.html)
      && /实际提了 0 条/.test(a2.html) && !/还没有构建过注入单/.test(a2.html);
  } catch (e) { return false; }
}
function critNoNameNotSameAsNoBelief(code) {
  const r = render(code, { name: '' });
  return r.WA.misbelief.calls === 0 && /误信账是按人取的/.test(r.html)
    && /拿不到你的名字/.test(r.html) && !/没有你还没纠正的判断/.test(r.html);
}
function critActorMissingReadsCode(code) {
  try {
    const r = render(code, { mis: makeMis({ ret: { ok: false, reason: 'actor-missing' } }) });
    return /actor-missing/.test(r.html) && !/没有你还没纠正的判断/.test(r.html);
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
    'A2 页面排在 ui/journal.js 之前（journal 的 pageKnow 渲染期才读得到）');
  const jr = read(JOURNAL_REL);
  a(/\{ id: 'know', label: '所知' \}/.test(jr), 'A3 TABS 里有「所知」页签');
  // v2.632.0（R317）：新增「运转」页签夹在「世间」与「设置」之间。
  // v2.644.0（R318）：后半段又加「世道」。
  a(/'saves', 'know', 'world', 'works', 'civic', 'ledger', 'aftermath', 'surface', 'bearing', 'housekeep', 'origin', 'gatekeep', 'readfeel', 'rehearse', 'stitch', 'settings'\]/.test(jr),
    'A4 enums.tab 里落在存档与设置之间（闭合集合，漏了三档归一会静默；R316 起世间夹在其间，R317 起运转再夹一层）');
  a(/know: pageKnow/.test(jr), 'A5 PAGES 表里 know → pageKnow');
  a(/function pageKnow\s*\(/.test(jr), 'A6 pageKnow 函数在位');
  a(/WA\.playerKnowPage\.page\(s, JCTX\)/.test(jr),
    'A7 pageKnow 真调页面模块（字面形态，static-only 判据需要）');
  a(/know:\s*'<path/.test(jr), 'A8 IC 表有 know 图标（缺了会渲染 undefined）');
  const rd = read(README_REL);
  const tabsM = jr.match(/const TABS = \[([\s\S]*?)\];/);
  a(!!tabsM, 'A9 取到 TABS 表');
  if (tabsM) {
    // v2.652.0（R247）：原判据用 labels[labels.length - 15] 这类「从尾部倒数」
    //   的写法，钉的是「所知之后连着 世间/运转/…/铺陈 再 设置」。玩家可见页
    //   收成十页之后那个形状不存在了（尾部只剩「设置」）。
    //   新判据盯**同一件事的可见后果**：玩家看到的十页按 PLAYER_TABS 序，
    //   且「设置」永远在最后 —— 这才是玩家实际体验到的形状。
    const ptM = jr.match(/const PLAYER_TABS = \[([^\]]+)\]/);
    const ptIds = ptM ? Array.from(ptM[1].matchAll(/'([a-z]+)'/g)).map(function (m) { return m[1]; }) : [];
    a(ptIds.length === 10, 'A10a 玩家可见页恰十页（实 ' + ptIds.length + '）');
    a(ptIds[ptIds.length - 1] === 'settings', 'A10b 设置永远在最后（实 ' + ptIds[ptIds.length - 1] + '）');
    a(ptIds.indexOf('know') >= 0, 'A10c 所知仍在可见页里');
    a(ptIds.length - 1 - ptIds.indexOf('know') === 1,
      'A10d 所知之后只接设置（实 ' + ptIds.slice(ptIds.indexOf('know')).join(' / ') + '）');
    const labelOfId = function (id) {
      const at = tabsM[1].search(new RegExp("id: '" + id + "'"));
      if (at < 0) return '?' + id;
      const rest = tabsM[1].slice(at);
      const mm = rest.match(/label: '([^']+)'/);
      const nxt = rest.slice(1).search(/id: '[a-z]+'/);
      if (!mm) return '?' + id;
      return (nxt >= 0 && nxt < mm.index) ? '?' + id : mm[1];
    };
    const line = ptIds.map(labelOfId).join(' / ');
    a(rd.indexOf(line) > 0, 'A11 README 的页名行与玩家可见页逐字一致（实 ' + line + '）');
  }
  const pg = read(PAGE_REL);
  a(/const WA = window\.WorldAxis = window\.WorldAxis \|\| \{\};/.test(pg),
    'A12 页面用标准别名形态（module-cycle 的 ALIAS_RE 只认这个写法）');
  a(/WA\.playerKnowPage = \{/.test(pg) && /page: page/.test(pg), 'A13 导出面是 { VERSION, page }');
  a(/WA\.dormantLadder\.view\(\)/.test(pg), 'A14 暗线这一面走字面形态 WA.dormantLadder.view()');
  a(/WA\.misbelief\.view\(\{ id: me \}\)/.test(pg), 'A15 误信这一面走字面形态 WA.misbelief.view({ id: me })');
  a(!/store\.transact/.test(pg) && !/registerModule/.test(pg),
    'A16 页面不写 store、不登记模块（零写的最硬一条）');
  a(!/localStorage/.test(pg), 'A17 页面不裸碰 localStorage');
  a(!/Date\.now\(\)/.test(pg), 'A18 页面不裸调 Date.now()（G20 口径）');
  a(/VERSION: '2\.629\.0'/.test(pg), 'A19 页面自述版本 v2.629.0');
  ['dormantLadder', 'misbelief', 'playerKnowPage'].forEach(function (k, i) {
    const d = read('engines/tool-diag-tables.js');
    a(d.indexOf("'" + k + "'") >= 0 || d.indexOf(k) >= 0, 'A20.' + (i + 1) + ' 诊断表认得出 ' + k);
  });
  const dt = read('engines/tool-diag-tables.js');
  a(dt.indexOf("'ui/pages/player-know-page.js': 'playerKnowPage'") >= 0,
    'A21 tool-diag 的页面→ns 表登记了本页');
  a(read('tests/export-contract.js').indexOf("'playerKnowPage'") >= 0, 'A22 export-contract 的 OPTIONAL 收了它');
  a(read('tests/module-cycle-gate.js').indexOf('playerKnowPage') >= 0, 'A23 module-cycle 的 UI_NS 收了它');
  a(read('tests/run.js').indexOf("'playerKnowPage'") >= 0, 'A24 run.js 的 UI_NS2800 收了它');
}
// ══════════════ B 渲染面 ══════════════
console.log('B 渲染面');
{
  const r = render(read(PAGE_REL), {});
  a(/码头的货少了三箱/.test(r.html), 'B1 暗线条目在');
  a(/已介入/.test(r.html), 'B2 阶梯态显示');
  a(/暗线/.test(r.html) && /伏笔/.test(r.html), 'B3 来路（暗线 / 伏笔）显示');
  a(/公开的/.test(r.html), 'B4 「你怎么知道的」显示');
  a(/2026-/.test(r.html) || /20\d\d-/.test(r.html), 'B5 有效时间戳渲染成日期');
  a(/是账房贪了/.test(r.html), 'B6 误信条目在');
  a(/已知是假的/.test(r.html), 'B7 与真相的关系显示（known-false ⇒ 已知是假的）');
  a(/信 72%/.test(r.html), 'B8 信度显示');
  a(/关于「三箱货」/.test(r.html), 'B9 说法针对的对象显示');
  a(!/他早就走了/.test(r.html), 'B10 已纠正（corrected）的条目不再列出');
  a(/其中 1 条已被证实是错的/.test(r.html), 'B11 错了几条单独报（wrong 读数）');
  a(/候选 8 条/.test(r.html) && /实际提了 3 条/.test(r.html), 'B12 名额读数照引擎的 block 念');
}
// ══════════════ C 缺口面 ══════════════
console.log('C 缺口面');
{
  const r1 = render(read(PAGE_REL), { ladder: null, mis: null });
  a(/engines\/dormant-ladder\.js/.test(r1.html), 'C1 暗线引擎缺席 ⇒ 点名 engines/dormant-ladder.js');
  a(/engines\/misbelief\.js/.test(r1.html), 'C2 误信引擎缺席 ⇒ 点名 engines/misbelief.js');
  a(/这一面没接上/.test(r1.html), 'C3 并说明这是这一面没接上');
  a(!/没有你能看见的暗线/.test(r1.html) && !/没有你还没纠正的判断/.test(r1.html),
    'C4 缺席时**不得**说「没有…」（「没装载」与「是空的」必须长得不一样）');
  const r2 = render(read(PAGE_REL), { ladder: makeLadder({ ret: { enabled: false, items: [], block: null } }) });
  a(/被关掉/.test(r2.html) && /enabled = false/.test(r2.html), 'C5 被关掉 ⇒ 明说关掉了');
  a(!/没有你能看见的暗线/.test(r2.html), 'C6 被关掉不得说「你没有线」（关掉 ≠ 没有）');
  const r3 = render(read(PAGE_REL), { ladder: makeLadder({ throws: true }) });
  a(/读不出来/.test(r3.html) && /boom-ladder/.test(r3.html), 'C7 view 抛错 ⇒ 报「读不出来」带原文');
  const r4 = render(read(PAGE_REL), { ladder: makeLadder({ ret: null }) });
  a(/没有返回值/.test(r4.html), 'C8 view 返回非对象 ⇒ 报「没有返回值」');
  const r5 = render(read(PAGE_REL), { mis: makeMis({ throws: true }) });
  a(/读不出来/.test(r5.html) && /boom-mis/.test(r5.html), 'C9 误信 view 抛错 ⇒ 报「读不出来」带原文');
  const r6 = render(read(PAGE_REL), { mis: makeMis({ ret: { ok: false, reason: 'actor-missing' } }) });
  a(/actor-missing/.test(r6.html), 'C10 拒绝原因原样念（actor-missing）');
  a(/不是「你想的都对」/.test(r6.html), 'C11 并明说这不是「你想的都对」');
  const r7 = render(read(PAGE_REL), { name: '' });
  a(/拿不到你的名字/.test(r7.html), 'C12 拿不到 name1 ⇒ 明说拿不到');
  a(!/没有你还没纠正的判断/.test(r7.html), 'C13 拿不到名字时不得落进「没有误信」口径');
  const a1 = render(read(PAGE_REL), { ladder: makeLadder({ ret: { enabled: true, items: [], block: null } }) });
  const a2 = render(read(PAGE_REL), { ladder: makeLadder({ ret: { enabled: true, items: [], block: { candidates: 0, picked: 0, quota: 3 } } }) });
  a(/还没有构建过注入单/.test(a1.html) && !/实际提了 0 条/.test(a1.html),
    'C14 block=null ⇒ 说「还没构建过」，不说「提了 0 条」');
  a(/实际提了 0 条/.test(a2.html) && !/还没有构建过注入单/.test(a2.html),
    'C15 picked=0 ⇒ 说「提了 0 条」，不说「没构建过」');
}
// ══════════════ D 零写面 ══════════════
console.log('D 零写面');
{
  const lad = makeLadder(), mis = makeMis();
  const r = render(read(PAGE_REL), { ladder: lad, mis: mis });
  a(lad.calls === 1, 'D1 暗线这一面恰好调 1 次（实 ' + lad.calls + '）');
  a(mis.calls === 1, 'D2 误信这一面恰好调 1 次（实 ' + mis.calls + '）');
  a(!!mis.lastSpec && mis.lastSpec.id === '旅人', 'D3 误信这一面拿到的是玩家名（不是空 id）');
  a(!/store\.get|store\.transact/.test(read(PAGE_REL)), 'D4 源码里没有 store 调用点');
  a(!/wj-btn/.test(read(PAGE_REL)), 'D5 全页零控件（只读，不给「标记/纠正」按钮）');
}
// ══════════════ E 注入面 ══════════════
console.log('E 注入面');
{
  const r = render(read(PAGE_REL), { ctx: {} });
  a(/缺注入符号/.test(r.html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行');
  a(/这一面没接上/.test(r.html), 'E2 并说明这是这一面没接上');
  a(!/你知道的线/.test(r.html), 'E3 降级时不做半渲染');
}
// ══════════════ F 两向面 ══════════════
console.log('F 两向面');
{
  const r1 = render(read(PAGE_REL), {
    ladder: makeLadder({ ret: { enabled: true, items: [{ id: 'x', title: '怪线', state: '第五态', side: 'multiverse', how: '' }], block: null } })
  });
  a(/multiverse/.test(r1.html), 'F1 集合外的 side 原样回显（不猜成「暗线」）');
  a(/第五态/.test(r1.html), 'F2 集合外的 state 原样显示（不硬归三档）');
  const r2 = render(read(PAGE_REL), {
    mis: makeMis({ ret: { ok: true, id: '旅人', wrong: 0, beliefs: [{ about: '', belief: '怪说法', truth: 'maybe', confidence: 0, corrected: false }] } })
  });
  a(/maybe/.test(r2.html), 'F3 集合外的 truth 原样回显（不猜成「还没证实」）');
  a(/信 0%/.test(r2.html), 'F4 信度 0 也照念（0 不是「没有信度」）');
  const r3 = render(read(PAGE_REL), {
    mis: makeMis({ ret: { ok: true, id: '旅人', wrong: 0, beliefs: [] } })
  });
  a(/你目前没有还没纠正的判断/.test(r3.html), 'F5 真的空表才说「没有」（与缺席分开）');
  a(/其中 0 条已被证实是错的/.test(r3.html), 'F6 0 条也明说（不给读者留空）');
  const r4 = render(read(PAGE_REL), { ladder: makeLadder({ ret: { enabled: true, items: [{ id: 'y', title: '没来路的线', state: '听闻' }], block: null } }) });
  a(/没标来路/.test(r4.html), 'F7 side 缺失 ⇒ 说「没标来路」而不是编一个');
  a(!/1970/.test(r4.html), 'F8 at 缺失时不编造 1970 时间');
}
// ══════════════ N 负控制 ══════════════
console.log('N 负控制');
function withBroken(mutator, fn) {
  const orig = read(PAGE_REL);
  const sha0 = crypto.createHash('sha256').update(orig).digest('hex');
  let out = null, changed = false;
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
  const r1 = withBroken(
    src => src.replace("const a1 = absenceOf('dormantLadder', 'engines/dormant-ladder.js', ['view']);", 'const a1 = null;'),
    critNamesEnginesWhenAbsent);
  a(r1.changed, 'N1a 破坏锚点（暗线缺席守卫）命中');
  a(r1.out === false, 'N1 破坏后 C1/C4「点名引擎且不说没有」判据必须现形');
  const r2 = withBroken(
    src => src.replace("} else if (v.enabled === false) {", '} else if (false) {'),
    critDisabledNotSameAsEmpty);
  a(r2.changed, 'N2a 破坏锚点（被关掉那一支）命中');
  a(r2.out === false, 'N2 破坏后 C5「被关掉 ≠ 没有」判据必须现形');
  const r3 = withBroken(
    src => src.replace('if (!b) {', 'if (false) {'),
    critNullVsZeroBlock);
  a(r3.changed, 'N3a 破坏锚点（block=null 那一支）命中');
  a(r3.out === false, 'N3 破坏后 C14「没构建过 ≠ 提了 0 条」判据必须现形');
  a(critNoNameNotSameAsNoBelief(read(PAGE_REL)), 'N4 基线：无姓名时说明误信账不可查，且不查询');
  // 其他区块也有 if (!me)；用误信账标题限定要改的分支。
  const r4 = withBroken(
    src => src.replace(/if \(!me\)(?=\s*\{\s*html \+= sec\('你以为的')/, 'if (false)'),
    critNoNameNotSameAsNoBelief);
  a(r4.changed, 'N4a 破坏锚点（拿不到名字那一支）命中');
  a(r4.out === false, 'N4 破坏后 C12/C13「拿不到名字 ≠ 没有误信」判据必须现形');
  const r5 = withBroken(
    src => src.replace("const why = mv && mv.reason ? String(mv.reason) : 'no-return';", "const why = 'no-return';"),
    critActorMissingReadsCode);
  a(r5.changed, 'N5a 破坏锚点（拒绝原因原样念）命中');
  a(r5.out === false, 'N5 破坏后 C10「拒绝原因原样念」判据必须现形');
}
// ══════════════ 汇总 ══════════════
console.log('\n通过 ' + PASS + ' / 失败 ' + FAIL);
process.exit(FAIL ? 1 : 0);