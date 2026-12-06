#!/usr/bin/env node
// WorldAxis tests/v37-op07-v2647.js (v2.647.0) — OPV37-07 讨价还价 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「还价」这一块最容易死在五种假绿上：
//     ① **按钮上的价是页面自己算的**：引擎改了还价规则，页面还按旧算法报价，
//        玩家按错的价出手（比没有按钮更坏）；
//     ② **点了没反应**：只给「出价」不给「成交」，来回永远落不了地；
//     ③ **谈崩了看不见痕**：关系账记没记上都不说，世界有没有记住没人知道；
//     ④ **只列已有场子**：没有任何地方调 `open` ⇒ 玩家永远开不了第一场；
//     ⑤ **不知道底线也替你砍价**：替他编一个卖主的成本。
//   本锁对五面各咬一条，并且**真引擎 + 真页面**跑一遍三步路径（成交与谈崩各一条）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 接线面：页面三处挂载点 + 五个读口/写口逐处点名 + journal 的 do-bargain 五种 mode。
//   B 渲染面（假引擎）：进行中 / 三种 grudge 三态 / 已成交夹价 / 摊上候选。
//   C 三步路径（真引擎 + 真页面）：open → 出底线价（必被还价）→ 接受 ⇒ 成交；
//     open(耐心 1) → 压到极低 ⇒ 谈崩，**关系账上的那一笔在页面上看得见**。
//   D 缺口与拒收：未装载 / 读不出 / 摊板缺席 / 地点读不出，四种各有自己的话。
//   E 零写面：page() 不碰 store。
//   N 负控制：删 grudge 分支 / 把按钮价写死 / 拿掉 journal 的重查，三处破坏 ⇒ B、C 现形。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
const REL = 'ui/pages/player-action-page.js';
const JREL = 'ui/journal.js';
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
console.log('=== v37-op07-v2647: OPV37-07 讨价还价 ===');

function loadPage(code) {
  const WA = {};
  const sandbox = {
    window: {},
    console: { log() {}, warn() {}, error() {} },
    Math: Math, JSON: JSON, Object: Object, Array: Array, String: String, Number: Number,
    Boolean: Boolean, isFinite: isFinite, isNaN: isNaN, Date: Date, RegExp: RegExp,
    Error: Error, TypeError: TypeError
  };
  sandbox.window.WorldAxis = WA;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx, { filename: REL, timeout: 5000 });
  return { WA: WA, win: sandbox.window };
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
// 假动作桌：只为让 page() 走完（本锁不判行动桌）。
function makeDesk() {
  return {
    board: () => ({ ok: true, rows: [], counts: { total: 0 } }),
    sources: () => []
  };
}
function boot(over, opt) {
  const p = loadPage(read(REL));
  const o = over || {};
  p.WA.actionDesk = makeDesk();
  p.WA.bargainSession = o.bargainSession === undefined ? {
    read: () => ({ ok: true, count: 0, rows: [], open: 0, settled: 0, broke: 0 })
  } : o.bargainSession;
  p.WA.stall = o.stall === undefined ? { board: () => ({ ok: false, reason: 'empty' }) } : o.stall;
  p.WA.economy = o.economy === undefined ? { declaredBase: () => null } : o.economy;
  const opt2 = opt || {};
  if (opt2.noHost !== true) {
    p.win.SillyTavern = { getContext: () => ({ name1: '沈砚' }) };
    p.WA.world = { where: () => ({ place: opt2.place === undefined ? '城南' : opt2.place }) };
  }
  return p;
}
function render(p) { return p.WA.playerActionPage.page({}, makeCtx()); }

// ══════════════ A 接线面 ══════════════
console.log('A 接线面');
const src = read(REL);
const jr = read(JREL);
a(src.indexOf('function bargainBlock(') >= 0, 'A1: bargainBlock 在位');
a((src.split('bargainBlock(s, esc, sec, place)').length - 1) === 3,
  'A2: 三处挂载点都挂上（正常出口 + 两处空表早返回）实 ' + (src.split('bargainBlock(s, esc, sec, place)').length - 1));
a(src.indexOf('WA.bargainSession.read(') >= 0, 'A3: 字面调 WA.bargainSession.read');
a(src.indexOf('WA.stall.board(place)') >= 0, 'A4: 字面调 WA.stall.board（开口谈的候选）');
a(src.indexOf('WA.economy.declaredBase(') >= 0, 'A5: 字面调 WA.economy.declaredBase（底线不自己编）');
['accept', 'at-cost', 'at-ask', 'reopen', 'open'].forEach((m, i) => {
  a(src.indexOf('data-mode="' + m + '"') >= 0, 'A6.' + (i + 1) + ': 按钮带 mode=' + m);
});
a(jr.indexOf("if (a === 'do-bargain')") >= 0, 'A7: journal 有 do-bargain 分支');
a(jr.indexOf('WA.bargainSession.read({ id: id })') >= 0, 'A8: journal 点击时重查这一场（不认渲染期旧状态）');
a(jr.indexOf('WA.bargainSession.offer({ id: id, n: n })') >= 0, 'A9: journal 走 export 面的 offer');
a(jr.indexOf('WA.bargainSession.counter({ id: id })') >= 0, 'A10: journal 走 export 面的 counter');
a(jr.indexOf('WA.bargainSession.settle({ id: id })') >= 0, 'A11: journal 走 export 面的 settle');
a(jr.indexOf('WA.bargainSession.open({ item: resource, seller: owner, ask: ask, cost: base })') >= 0,
  'A12: journal 走 export 面的 open（价格点击时从摊板重取）');
a(jr.indexOf('const n = Number(mode === \'at-cost\' ? fresh.cost : fresh.ask);') >= 0,
  'A13: 出价数取自**重查后的引擎字段**（fresh.cost / fresh.ask），不取自 dataset');

// ══════════════ B 渲染面（假引擎）═════════════
console.log('B 渲染面（假引擎）');
const BROKE_TEXT = '为「盐」压到 20，和王五谈崩了（第 1 轮）';
function fakeSession() {
  return {
    read: () => ({ ok: true, count: 4, open: 1, settled: 1, broke: 2, rows: [
      { id: '盐·王五', item: '盐', seller: '王五', ask: 80, cost: 40, patience: 2, round: 1,
        state: 'open', pending: 60, price: null, clamped: false, lastOffer: 70, grudge: null },
      { id: '布·赵六', item: '布', seller: '赵六', ask: 30, cost: 20, patience: 0, round: 1,
        state: 'settled', pending: null, price: 30, clamped: true, lastOffer: 100, grudge: null },
      { id: '米·孙七', item: '米', seller: '孙七', ask: 50, cost: 30, patience: 0, round: 1,
        state: 'broke', pending: null, price: null, clamped: false, lastOffer: 20,
        grudge: { ok: true, reason: 'recorded', id: 'g1', text: BROKE_TEXT } },
      { id: '铁·周八', item: '铁', seller: '周八', ask: 60, cost: 35, patience: 0, round: 1,
        state: 'broke', pending: null, price: null, clamped: false, lastOffer: 30,
        grudge: { ok: false, reason: 'grudge-absent', id: null, text: '没记上' } }
    ] })
  };
}
{
  const p = boot({ bargainSession: fakeSession() });
  const html = render(p);
  a(/正在谈 1 场/.test(html), 'B1: 进行中的场子单独数出来（1 场）');
  a(/卖主 王五 · 标价 80 · 底线 40 · 耐心 2 · 第 1 轮/.test(html), 'B2: 标价/底线/耐心/回合四个数都取引擎字段');
  a(/卖主还价 60/.test(html), 'B3: 卖主还价摆出来（pending=60）');
  a(/按 60 成交/.test(html), 'B4: 有还价 ⇒ 给「按 60 成交」的按钮（价取自 pending）');
  a(/按底线 40 出价/.test(html), 'B5: 「按底线 40 出价」按钮（价取自 cost）');
  a(/按标价 80 买下/.test(html), 'B6: 「按标价 80 买下」按钮（价取自 ask）');
  a(/成交 30/.test(html) && /标价 30 \/ 底线 20/.test(html), 'B7: 已成交那一场把成交价与标价/底线一起摆出来');
  a(/引擎把价夹回标价/.test(html), 'B8: clamped=true ⇒ 明说「夹回标价」（夹了就是夹了）');
  // grudge 三态
  a(/关系账上记了一笔：/.test(html) && html.indexOf(BROKE_TEXT) >= 0, 'B9: grudge.ok=true ⇒ 原文搬出来（世界记住了）');
  a(/关系账没记上（grudge-absent）—— 这是痕迹缺口，不是没闹翻/.test(html), 'B10: grudge.ok=false ⇒ 明说记不上 + 原样念码');
  a(/重新谈/.test(html), 'B11: 谈崩是终态 ⇒ 给「重新谈」这条唯一出路');
}
{
  // grudge 缺失（引擎没写这一笔）—— 不许静默，也不许冒充「记上了」
  const s = {
    read: () => ({ ok: true, count: 1, open: 0, settled: 0, broke: 1, rows: [
      { id: '米·孙七', item: '米', seller: '孙七', ask: 50, cost: 30, patience: 0, round: 2,
        state: 'broke', pending: null, price: null, clamped: false, lastOffer: 20, grudge: null }
    ] })
  };
  const p = boot({ bargainSession: s });
  a(/没留下痕迹记录（引擎没写 grudge）/.test(render(p)), 'B12: grudge 缺失 ⇒ 明说「没留痕」，不冒充记上了');
}
{
  // 摊上候选：有底线的才列，离摊/无底线都不列，且要自证「几条没列」
  const p = boot({
    stall: { board: () => ({ ok: true, place: '城南', rows: [
      { owner: '王五', away: false, listings: [{ resource: '盐', qty: 10, price: 90 }, { resource: '布', qty: 2, price: 30 }] },
      { owner: '孙七', away: true, listings: [{ resource: '铁', qty: 1, price: 40 }] }
    ] }) },
    economy: { declaredBase: r => (r === '盐' ? 40 : null) }
  });
  const html = render(p);
  a(/摊上能开口的 1 条/.test(html), 'B13: 只有「盐」能开口（布没底线、铁离摊）');
  a(/卖主 王五 · 标价 90 · 底线 40/.test(html), 'B14: 候选行把标价与底线同时摆出（玩家先看见代价）');
  a(/开口谈/.test(html), 'B15: 给「开口谈」按钮（否则玩家永远开不了第一场）');
  a(/另有 1 条不知道底线，没列/.test(html), 'B16: 没列的那条要自证（不知道底线不替你砍价）');
  a(!/铁/.test(html), 'B17: 离摊摊主的货根本不进候选（人不在摊上谈不了）');
}
{
  // 全是离摊：说清楚「几个摊主人不在摊上」，不静默空表
  const p = boot({
    stall: { board: () => ({ ok: true, place: '城南', rows: [
      { owner: '孙七', away: true, listings: [{ resource: '铁', qty: 1, price: 40 }] }
    ] }) },
    economy: { declaredBase: () => 10 }
  });
  a(/1 个摊主人不在摊上/.test(render(p)), 'B18: 全离摊 ⇒ 说「几个摊主人不在摊上」（不是「没人卖东西」）');
}

// ══════════════ C 三步路径（真引擎 + 真页面）══════════════
console.log('C 三步路径（真引擎 + 真页面）');
require('./mock.js');
const G = global.WorldAxis;
if (!G.store) require('../core/store.js');
if (!G.inputGuard) require('../core/input-guard.js');
if (!G.playerGrudge) require('../engines/player-grudge.js');
if (!G.bargainSession) require('../engines/bargain-session.js');
const BS = G.bargainSession;
a(!!BS && typeof BS.open === 'function', 'C0: 真引擎 bargainSession 装载可用');
function fresh() {
  G.store.transact(function (d) {
    d.bargainSession = { items: {} };
    d.playerGrudge = [];
  }, 'v37op07:reset');
}
/** 真引擎 + 真页面：页面读的是**真引擎的 read()**，不是假数据。 */
function realPair(extra) {
  const p = loadPage(read(REL));
  p.WA.actionDesk = makeDesk();
  p.WA.bargainSession = BS;
  const o = extra || {};
  p.WA.stall = o.stall || { board: () => ({ ok: false, reason: 'empty' }) };
  p.WA.economy = o.economy || { declaredBase: () => null };
  p.WA.pursuitChain = { read: () => ({ ok: true, rows: [] }) };
  p.WA.livelihood = { ledgerView: () => ({ ok: true, balance: 100 }) };
  p.win.SillyTavern = { getContext: () => ({ name1: '沈砚' }) };
  p.WA.world = { where: () => ({ place: '城南' }) };
  return p;
}
{
  fresh();
  // 第一步：开口（真引擎 open）
  const o1 = BS.open({ item: '盐', seller: '王五', ask: 80, cost: 40, patience: 2 });
  a(o1.ok === true, 'C1: 第 1 步 open ⇒ 开场（标价 80 / 底线 40）');
  const p1 = realPair();
  let h1 = render(p1);
  a(/卖主 王五 · 标价 80 · 底线 40 · 耐心 2/.test(h1), 'C2: 页面上看得见这一场（真引擎的 read）');
  a(/按标价 80 买下/.test(h1), 'C3: 且摆得出「按标价买下」这条落地出口');
  // 第二步：出底线价 ⇒ 引擎必还价（below-cost 不成交，还到中位）
  const o2 = BS.offer({ id: '盐·王五', n: 40 });
  a(o2.ok === true && o2.verdict === 'countered' && o2.counter === 60,
    'C4: 第 2 步 出底线 40 ⇒ 必被还价到 60（不亏本成交，还到差价中位）');
  const p2 = realPair();
  let h2 = render(p2);
  a(/卖主还价 60/.test(h2) && /按 60 成交/.test(h2), 'C5: 页面上跟着变成「还价 60 / 按 60 成交」（价从引擎走）');
  // 第三步：接受还价 ⇒ 成交，价在 [cost, ask] 内
  const o3 = BS.counter({ id: '盐·王五' });
  a(o3.ok === true && o3.verdict === 'settled' && o3.price === 60, 'C6: 第 3 步 接受还价 ⇒ 成交 60');
  a(o3.price >= o3.cost && o3.price <= o3.ask, 'C7: 成交价落在 [底线 40, 标价 80] 内（可复算）');
  const p3 = realPair();
  let h3 = render(p3);
  a(/成交 60/.test(h3), 'C8: 页面上看得见成交价 60');
  a(/正在谈/.test(h3) === false, 'C9: 成交后不再是「正在谈」（进行中列表清空）');
}
{
  fresh();
  // 谈崩路径：耐心 1，压到远低于底线 ⇒ 一回合就崩，且关系账要留痕
  const o1 = BS.open({ item: '布', seller: '赵六', ask: 100, cost: 50, patience: 1 });
  a(o1.ok === true, 'C10: 谈崩路径 第 1 步 open（耐心 1）');
  const o2 = BS.offer({ id: '布·赵六', n: 10 });
  a(o2.ok === true && o2.verdict === 'broke', 'C11: 第 2 步 压到 10 ⇒ 耐心耗尽谈崩（broke 是终态）');
  a(o2.grudge && o2.grudge.ok === true, 'C12: 谈崩当场往关系账记了一笔（grudge.ok=true）');
  const o3 = BS.offer({ id: '布·赵六', n: 20 });
  a(o3.ok === false && o3.reason === 'not-open', 'C13: 谈崩之后不再接价（not-open）');
  const p = realPair();
  const html = render(p);
  a(/谈崩 1 场/.test(html), 'C14: 页面上把谈崩的场子单独数出来');
  a(/关系账上记了一笔：/.test(html) && html.indexOf('布') >= 0, 'C15: **页面上看得见那一笔痕**（谈崩留 grudge）');
  a(/重新谈/.test(html), 'C16: 终态给「重新谈」这条出路');
}

// ══════════════ D 缺口与拒收 ══════════════
console.log('D 缺口与拒收');
{
  const p = boot({ bargainSession: null });
  a(/engines\/bargain-session\.js 未装载/.test(render(p)), 'D1: 未装载 ⇒ 点名引擎文件');
  a(/不是「没人肯跟你讲价」/.test(render(p)), 'D2: 并说明这不是「没人肯跟你讲价」');
}
{
  const p = boot({ bargainSession: { read: () => ({ ok: false, reason: 'store-unavailable' }) } });
  a(/谈价的场子读不出来（store-unavailable）/.test(render(p)), 'D3: 读不出 ⇒ 原样念码 + 「不是没人跟你谈」');
}
{
  const p = boot({ bargainSession: fakeSession(), stall: null });
  a(/摊板缺席（engines\/stall\.js 未装载）/.test(render(p)), 'D4: 摊板缺席 ⇒ 点名，且不影响已有场子的渲染');
  a(/正在谈 1 场/.test(render(p)), 'D5: 摊板缺席时已有场子照常渲染（不许整块消失）');
}
{
  // 身份读得到、地点读不到（world.where 没给 place）—— 这时页面前半段照常，只有摊上候选要停。
  const p = boot({ bargainSession: fakeSession(), stall: { board: () => ({ ok: true, rows: [] }) } }, { place: '' });
  a(/读不到你在哪/.test(render(p)), 'D6: 地点读不出 ⇒ 明说，不猜地点把谈价接到别处');
}

// ══════════════ E 零写面 ══════════════
console.log('E 零写面');
{
  const p = boot({ bargainSession: fakeSession(), stall: { board: () => ({ ok: true, rows: [] }) } });
  let touched = 0;
  p.WA.store = { get: () => { touched += 1; return {}; }, transact: () => { touched += 1; throw new Error('页面不该写 store'); } };
  render(p);
  a(touched === 0, 'E1: page() 不碰 store（调用数 0，实 ' + touched + '）');
}

// ══════════════ N 负控制 ══════════════
console.log('N 负控制');
function once(text, anchor, name) {
  const n = text.split(anchor).length - 1;
  a(n === 1, name + ' 锚点恰中 1 次（实 ' + n + '）');
  return n === 1;
}
function withBroken(anchor, mutate, fn, label) {
  const orig = read(REL);
  const sha0 = crypto.createHash('sha256').update(orig).digest('hex');
  let out = null;
  try {
    once(orig, anchor, label);
    const broken = mutate(orig);
    if (broken === orig) throw new Error('mutator 没改到源码（锚点失效）');
    out = fn(broken);
  } finally {
    const sha1 = crypto.createHash('sha256').update(read(REL)).digest('hex');
    a(sha0 === sha1, 'N0 真源码 sha256 还原（' + sha0.slice(0, 8) + '）');
  }
  return out;
}
function renderWith(code) {
  const p = loadPage(code);
  p.WA.actionDesk = makeDesk();
  p.WA.bargainSession = fakeSession();
  p.WA.stall = { board: () => ({ ok: false, reason: 'empty' }) };
  p.WA.economy = { declaredBase: () => null };
  p.win.SillyTavern = { getContext: () => ({ name1: '沈砚' }) };
  p.WA.world = { where: () => ({ place: '城南' }) };
  return p.WA.playerActionPage.page({}, makeCtx());
}
{
  // N1：把 grudge 三态压成一句「记上了」——B9/B10 必须现形（记不上被冒充成记上了）
  const anchor = "if (!g) line = '没留下痕迹记录（引擎没写 grudge）';";
  const h1 = withBroken(anchor, s => s.replace(anchor,
    "if (true) line = '关系账上记了一笔：';"), renderWith, 'N1');
  a(typeof h1 === 'string' && !/关系账没记上（grudge-absent）/.test(h1),
    'N1 破坏 grudge 三态 ⇒ 「记不上」被冒充（B10 必现形）');
}
{
  // N2：把「按 X 成交」的价写死 10 —— 证明按钮价真的来自引擎字段
  const anchor = "+ esc(money(pending)) + ' 成交</button>';";
  const h2 = withBroken(anchor, s => s.replace(anchor, "+ '10 成交</button>';"), renderWith, 'N2');
  a(typeof h2 === 'string' && !/按 60 成交/.test(h2), 'N2 破坏按钮价 ⇒ 引擎的 60 消失（B4 必现形）');
}
{
  // N3（journal 侧）：拿掉点击时的重查，改回「认页面上的旧价」——断锚即证据
  const anchor = 'try { fresh = WA.bargainSession.read({ id: id }); } catch (err) { fresh = null; }';
  const origJ = read(JREL);
  const sha0 = crypto.createHash('sha256').update(origJ).digest('hex');
  once(origJ, anchor, 'N3');
  const broken = origJ.replace(anchor, 'fresh = { ok: true, state: "open", cost: 1, ask: 2, pending: null, item: "x", seller: "y" };');
  a(broken !== origJ, 'N3 破坏锚点（journal 的点击重查）命中');
  a(!/WA\.bargainSession\.read\(\{ id: id \}\)/.test(broken), 'N3b 破坏版里已经没有重查（A8 判据必现形）');
  const sha1 = crypto.createHash('sha256').update(read(JREL)).digest('hex');
  a(sha0 === sha1, 'N3c journal 真源码 sha256 还原');
}

// ══════════════ 汇总 ══════════════
console.log('\n通过 ' + pass + ' / 失败 ' + fail);
if (fail) process.exit(1);