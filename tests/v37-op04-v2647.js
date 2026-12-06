#!/usr/bin/env node
// WorldAxis tests/v37-op04-v2647.js (v2.647.0) — OPV37-04 物价与账目 专锁
//
// ── 它治什么（缺口）────────────────────────────────────────────────────
//   「价与债」这一块最容易死在五种假绿上：
//     ① **把同货的几个卖主并成一个「市场价」**：价差消失 ⇒ 「去哪家买」这件事没了，
//        而价差正是 OPV37-07 讨价还价的前提（并了之后无价可谈）；
//     ② **页面自己算价**：报价写死在页面里，引擎改了加减成页面还按旧数报；
//     ③ **负债不带到期日**：只写「欠 80」，玩家没法安排钱；
//     ④ **页面自己算今天几号**：两个「现在」一起漂，「已逾期」会撒谎；
//     ⑤ **读不出渲染成 0**：摊上没摊 / 没清算过 / 没走过货，全被写成「你就是零」。
//   本锁对五面各咬一条，并且**每一面都咬两侧**（价一样时不许编差价；到期日缺失时
//   必须明说「没给 dueAt」而不是留空）。
//
// ── 判据分组 ───────────────────────────────────────────────────────────
//   A 接线面：六个读口逐处点名（字面形态 WA.xxx.yyy( —— module-cycle-gate 只认字面）。
//   B 价：同物多卖主逐卖主列价 + 相差多少；单卖主照实说；价一样时不编差价；离摊照标。
//   C 债：到期日真出现（格式可复算）、按到期日由近到远、缺 dueAt 明说、逾期只认引擎 status。
//   D 账目另两面：清算 / 路上损耗 / 关注点 / 异地流水，四个数都取真值。
//   E 缺口面：六台缺席 ⇒ 逐台点名，且**不并进**身家六台那行（两行缺口语义不同）。
//   F 零写面：page() 不碰 store / settings。
//   G 拒收面：empty / threw / missing / ok:false / 读不到地点，五种都各有自己的话。
//   N 负控制：并价 / 删到期日 / 报价写死，三处破坏 ⇒ B、C 组必现形。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const BASE = path.join(__dirname, '..');
const REL = 'ui/pages/player-assets-page.js';
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
console.log('=== v37-op04-v2647: OPV37-04 物价与账目 ===');

// ══════════════ 装载页面（最小 vm，不自带 DOM）══════════════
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
  return { WA: WA, win: sandbox.window, sandbox: sandbox };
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
/** 与页面同规的日期格式化（本锁用它算期望值，不假设时区）。 */
function stamp(n) {
  const d = new Date(n);
  const p = x => (x < 10 ? '0' : '') + x;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
const D1 = Date.UTC(2031, 4, 1, 3, 0, 0);    // 早到期
const D2 = Date.UTC(2031, 6, 15, 3, 0, 0);   // 晚到期

// ══════════════ 假引擎（形状严格按真引擎读口）══════════════
function makeEngines(over) {
  const o = over || {};
  const e = {
    // ① 身家六台（本锁只要它们在场，不当判据主体）
    livelihood: { ledgerView: () => ({ ok: true, balance: 40, income: 60, spent: 20, count: 3, entries: [], note: '' }) },
    creditLedger: {
      list: () => ({ ok: true, rows: [
        { id: 1, borrower: 9, lender: 3, principalLeft: 20, interest: 2, status: 'open', dueAt: D2, totalDue: 22 },
        { id: 2, borrower: 9, lender: 2, principalLeft: 7, interest: 0, status: 'overdue', dueAt: D1, totalDue: 7 },
        { id: 3, borrower: 9, lender: 1, principalLeft: 5, interest: 0, status: 'open', totalDue: 5 }
      ] })
    },
    pawnRedemption: { stat: () => ({ live: 1, atRisk: 0, principalOut: 10 }) },
    silverAssay: { stat: () => ({ assays: 1, meltLossTotal: 0.5, shortTotal: 0 }) },
    economy: {
      stat: () => ({ goods: 3, routes: 1, stuck: 0 }),
      // 「盐」有底价 8，「布」有 20，「铁」**没有**底价（页面不许替它编一个）
      declaredBase: r => ({ '盐': 8, '布': 20 }[r] === undefined ? null : ({ '盐': 8, '布': 20 }[r]))
    },
    commodityCirculation: { view: () => ({ ok: true, stockpilesCount: 1, activeDebtsCount: 0 }) },
    // ⑦ 价与债的四台 + 报价
    stall: {
      board: () => ({ ok: true, place: '城南', rows: [
        { owner: '王五', away: false, listings: [{ resource: '盐', qty: 10, price: 12 }, { resource: '布', qty: 2, price: 30 }, { resource: '米', qty: 4, price: 7 }] },
        { owner: '赵六', away: false, listings: [{ resource: '盐', qty: 5, price: 9 }, { resource: '米', qty: 9, price: 7 }] },
        { owner: '孙七', away: true, listings: [{ resource: '铁', qty: 1, price: 40 }] }
      ] })
    },
    priceVoice: {
      quote: s => ({ ok: true, price: Math.round(Number(s.base) * 1.1 * 100) / 100, base: Number(s.base), why: ['生面孔 + 10%'] })
    },
    insolvency: { read: () => ({ ok: true, who: '沈砚', net: -30, status: 'bankrupt', paid: 70 }) },
    haulRisk: {
      read: () => ({ ok: true, rows: [
        { route: { from: '城南', to: '渡口', terrain: '水路' }, lost: 2, seized: false, fine: 0 },
        { route: { from: '渡口', to: '沙海', terrain: '沙海' }, lost: 6, seized: true, fine: 18 }
      ], lostTotal: 8, seized: 1 })
    },
    interestFace: { stat: () => ({ live: 3, publishes: 5 }) },
    farAccount: { view: () => ({ events: 7, places: ['甲城', '乙镇'] }) }
  };
  Object.keys(o).forEach(k => {
    if (o[k] === false) e[k] = null;
    else if (o[k] === 'throw') {
      const t = {};
      Object.keys(e[k]).forEach(fn => { t[fn] = function () { throw new Error('boom-' + k); }; });
      e[k] = t;
    } else if (o[k] === 'refuse') {
      const t = {};
      Object.keys(e[k]).forEach(fn => { t[fn] = function () { return { ok: false, reason: 'engine-absent' }; }; });
      e[k] = t;
    } else if (o[k] === 'empty') {
      const t = {};
      Object.keys(e[k]).forEach(fn => { t[fn] = function () { return { ok: false, reason: 'empty' }; }; });
      e[k] = t;
    } else e[k] = o[k];
  });
  return e;
}
/** 装页面 + 绑引擎 + 装一个能给出「我是谁 / 我在哪」的宿主。 */
function boot(over, opt) {
  const p = loadPage(read(REL));
  const e = makeEngines(over);
  Object.keys(e).forEach(k => { p.WA[k] = e[k]; });
  const o = opt || {};
  if (o.noHost !== true) {
    p.win.SillyTavern = { getContext: () => ({ name1: '沈砚' }) };
    p.WA.world = { where: () => ({ place: o.place === undefined ? '城南' : o.place }) };
  }
  return p;
}
function render(p) { return p.WA.playerAssetsPage.page({}, makeCtx()); }

// ══════════════ A 接线面 ══════════════
console.log('A 接线面');
const src = read(REL);
a(src.indexOf('function priceDebtBlock(') >= 0, 'A1: priceDebtBlock 在位');
a(src.indexOf('WA.stall.board(at.place)') >= 0, 'A2: 字面调 WA.stall.board（module-cycle-gate 只认字面形态）');
a(src.indexOf('WA.priceVoice.quote(') >= 0, 'A3: 字面调 WA.priceVoice.quote');
a(src.indexOf('WA.insolvency.read(') >= 0, 'A4: 字面调 WA.insolvency.read');
a(src.indexOf('WA.haulRisk.read(') >= 0, 'A5: 字面调 WA.haulRisk.read');
a(src.indexOf('WA.interestFace.stat(') >= 0, 'A6: 字面调 WA.interestFace.stat');
a(src.indexOf('WA.farAccount.view(') >= 0, 'A7: 字面调 WA.farAccount.view');
a(src.indexOf('WA.economy.declaredBase(') >= 0, 'A8: 字面调 WA.economy.declaredBase（底线不自己编）');
a(/priceDebtBlock\(esc, sec, pgaps\)/.test(src), 'A9: page() 真把⑦块接进来（带自己的缺口清单）');
a(src.indexOf("stampText(r && r.dueAt)") >= 0, 'A10: 借据行真的带到期日（②里那一处）');
a(/const priceGapHtml = pgaps\.length/.test(src), 'A11: 「价与债」缺口走独立一行（不并进身家六台那行）');

// ══════════════ B 价：同物不同卖主 ══════════════
console.log('B 价面（逐卖主，不并成一个价）');
{
  const p = boot();
  const html = render(p);
  a(/同一件货，谁报什么价（4 种）/.test(html), 'B1: 四种货各自成段（盐 / 布 / 米 / 铁）');
  // 盐：王五 12 / 赵六 9 ⇒ 两个价、相差 3
  a(/2 个卖主报 2 个价/.test(html), 'B2: 盐 2 个卖主 ⇒ 明说「2 个价」（不是并成一个市场价）');
  a(/最便宜 9（赵六）/.test(html), 'B3: 最便宜 9 且点名卖主赵六');
  a(/最贵 12（王五）/.test(html), 'B4: 最贵 12 且点名卖主王五');
  a(/相差 3/.test(html), 'B5: 价差 3 算出来（12 − 9，可复算）');
  // 单卖主：布 只有王五 30
  a(/只有 王五 在卖，30/.test(html), 'B6: 单卖主照实说「只有 X 在卖」');
  // 价一样：米 王五 7 / 赵六 7 ⇒ 不许编差价
  a(/米[\s\S]{0,120}个卖主报的价一样（7）/.test(html), 'B7: 两卖主同价 ⇒ 明说「价一样」，不编差价');
  a(!/米[\s\S]{0,80}相差/.test(html), 'B8: 同价时**没有**「相差」一句（编差价就现形）');
  // 离摊：孙七 away
  a(/孙七[\s\S]{0,40}（人不在摊上）/.test(html), 'B9: 摊主离摊照标，不悄悄抹掉');
  // 报价：盐底价 8 ⇒ 8.8，理由是引擎给的
  a(/按你的身份，铺子会给「盐」报/.test(html) && /8\.8/.test(html), 'B10: 报价取引擎算的 8.8（底价 8 × 1.1）');
  a(/生面孔 \+ 10%/.test(html), 'B11: 加减成理由原样搬（不重写）');
}
{
  // 底线缺失 ⇒ 不许替它编一个底价
  const p = boot({ economy: {
    stat: () => ({ goods: 0, routes: 0, stuck: 0 }),
    declaredBase: () => null
  } });
  const html = render(p);
  a(/报价算不出来/.test(html) && /没有底价可查/.test(html), 'B12: 底价缺失 ⇒ 说「没有底价可查」，不编一个数');
  a(!/8\.8/.test(html), 'B13: 底价缺失时不出任何编出来的报价');
}

// ══════════════ C 债：到期日 ══════════════
console.log('C 债面（必带到期日）');
{
  const p = boot();
  const html = render(p);
  a(html.indexOf('到期日 ' + stamp(D1)) >= 0, 'C1: 到期日渲染成日期（' + stamp(D1) + '，可复算）');
  a(html.indexOf('到期日 ' + stamp(D2)) >= 0, 'C2: 第二笔到期日照样渲染（' + stamp(D2) + '）');
  a(html.indexOf(stamp(D1)) < html.indexOf(stamp(D2)), 'C3: 快到期的排在前面（由近到远，不是按开据时间）');
  a(/（已逾期）/.test(html), 'C4: 逾期的判法只认引擎 status（那一笔 status=overdue）');
  a(/没写（引擎没给 dueAt）/.test(html), 'C5: 缺 dueAt 的那笔明说「没写」，不留空');
  a(/1 笔引擎没给到期日 —— 这是账目缺口，不是「随时到期」/.test(html), 'C6: 缺 dueAt 的笔数还要单独算一遍（缺口要自证）');
  a(/借据明细（快到期的在前）/.test(html), 'C7: 段名就把排序口径写出来');
}

// ══════════════ D 账目另两面 ══════════════
console.log('D 清算 / 运输 / 关注 / 远方');
{
  const p = boot();
  const html = render(p);
  a(/净资产 -30/.test(html), 'D1: 清算净资产取真值（-30）');
  a(/已判破产，欠的没还完/.test(html), 'D2: bankrupt 用一种玩家看得懂的话说，不改状态名');
  a(/已付 70/.test(html), 'D3: 已付数额一并摆出');
  a(/走货 2 趟 · 损耗合计 8 件/.test(html), 'D4: 路上损耗合计取引擎的 lostTotal（8）');
  a(/其中 1 趟被查扣/.test(html), 'D5: 查扣趟数显式写出');
  a(/城南 → 渡口（水路）/.test(html), 'D6: 每一趟的路线与地形原样搬');
  a(/罚 18/.test(html), 'D7: 查扣罚金摆出来（钱的过程要看得见）');
  a(/在盯的观察点[\s\S]{0,40}3 处/.test(html), 'D8: 关注面 3 处');
  a(/异地流水[\s\S]{0,30}7 条 · 2 个地方/.test(html), 'D9: 远方账目 7 条 / 2 个地方');
}

// ══════════════ E 缺口面 ══════════════
console.log('E 缺口面（缺席 ≠ 零）');
{
  const p = boot({ stall: false, priceVoice: false, insolvency: false, haulRisk: false, interestFace: false, farAccount: false });
  const html = render(p);
  ['stall（摊板）', 'insolvency（清算）', 'haulRisk（运输）', 'interestFace（关注面）', 'farAccount（远方账目）']
    .forEach((n, i) => a(html.indexOf(n) >= 0, 'E' + (i + 1) + ': 点名 ' + n));
  a(/「价与债」这几台问不到/.test(html), 'E6: 缺口行走自己的那句话（语义与身家六台不同）');
  a(/相关读数不是「零」，是问不到/.test(html), 'E7: 并说明这不是「零」');
  a(!/摊上的价[\s\S]{0,20}0/.test(html), 'E8: 摊板缺席时不出「价 0」这类假读数');
  // 身家六台在场 ⇒ 它们那行缺口不许出现（两行缺口不许互相污染）
  a(!/这几台没装载/.test(html), 'E9: 六台都在场 ⇒ 身家那行缺口不出现（两行互不污染）');
}
{
  // 反向：身家六台全缺而价与债都在 ⇒ 整页那句「一台都没装载」仍然出得来（出口未被⑦挤掉）
  const p = boot({ livelihood: false, creditLedger: false, pawnRedemption: false, silverAssay: false, economy: false, commodityCirculation: false });
  const html = render(p);
  // ⑦ 有读数 ⇒ 整页不白屏，那六台的缺席必须由「这几台没装载」那行点名（不是静默）。
  a(/这几台没装载/.test(html) && /livelihood（收支账）/.test(html),
    'E10: 六台全缺 ⇒ 缺口行逐个点名（不是静默，也不是白屏）');
  a(/同一件货，谁报什么价/.test(html), 'E11: 且⑦的读数照样摆出来（不是整页白屏）');
}

// ══════════════ F 零写面 ══════════════
console.log('F 零写面');
{
  const p = boot();
  let touched = 0;
  p.WA.store = { get: () => { touched += 1; return {}; }, transact: () => { touched += 1; throw new Error('页面不该写 store'); } };
  let settingsTouched = 0;
  p.WA.settingsBus = { read: () => { settingsTouched += 1; return {}; }, saveOrThrow: () => { settingsTouched += 1; return {}; } };
  render(p);
  a(touched === 0, 'F1: page() 不碰 store（调用数 0，实 ' + touched + '）');
  a(settingsTouched === 0, 'F2: page() 不碰 settingsBus（调用数 0，实 ' + settingsTouched + '）');
}

// ══════════════ G 拒收面 ══════════════
console.log('G 拒收面');
{
  const p = boot({ stall: 'empty' });
  a(/「城南」此刻没有摆出来的摊（是没摊，不是读不出）/.test(render(p)), 'G1: board 报 empty ⇒ 「是没摊，不是读不出」');
}
{
  const p = boot({ stall: 'throw' });
  a(/摊板读不出来（threw）/.test(render(p)), 'G2: board 抛错 ⇒ 原样带 reason（threw）');
}
{
  const p = boot();
  // 让 creditLedger 报 ok:false，看②是否原样带 reason（不改⑦的行为）
  p.WA.creditLedger = { list: () => ({ ok: false, reason: 'engine-absent' }) };
  a(/借据读不出来[\s\S]{0,30}engine-absent/.test(render(p)), 'G3: 借据 ok:false ⇒ 原样念码，不翻译成「失败」');
}
{
  const p = boot();
  p.WA.insolvency = { read: () => ({ ok: false, reason: 'missing' }) };
  a(/还没有你的清算记录 —— 这是「没清算过」，不是「你不欠账」/.test(render(p)), 'G4: 无清算记录 ⇒ 「没清算过」而不是「你不欠账」');
}
{
  const p = boot();
  p.WA.haulRisk = { read: () => ({ ok: false, reason: 'store-broken' }) };
  a(/路上损耗读不出来[\s\S]{0,60}store-broken/.test(render(p)), 'G5: 运输读口 ok:false ⇒ 原样念码');
}
{
  // 宿主不在 ⇒ 地点与身份都读不出：价、报价、清算三处都要**各说各话**
  const p = boot({}, { noHost: true });
  const html = render(p);
  a(/读不到你在哪[\s\S]{0,80}这不是各地一个价/.test(html), 'G6: 读不到地点 ⇒ 说「不是各地一个价」');
  a(/读不到玩家身份（SillyTavern 未就绪）—— 问不到清算记录/.test(html), 'G7: 读不到身份 ⇒ 清算这一栏说「问不到」');
}

/** 让 boot 支持喂一份被破坏的源码（N 组用）：不改工作区文件。 */
function bootWith(code, over) {
  const p = loadPage(code);
  const e = makeEngines(over);
  Object.keys(e).forEach(k => { p.WA[k] = e[k]; });
  p.win.SillyTavern = { getContext: () => ({ name1: '沈砚' }) };
  p.WA.world = { where: () => ({ place: '城南' }) };
  return p;
}

// ══════════════ N 负控制 ══════════════
console.log('N 负控制');
function once(text, anchor, name) {
  const n = text.split(anchor).length - 1;
  a(n === 1, name + ' 锚点恰中 1 次（实 ' + n + '）');
  return n === 1;
}
function withBroken(mutator, fn, label) {
  const orig = read(REL);
  const sha0 = crypto.createHash('sha256').update(orig).digest('hex');
  let out = null;
  try {
    if (typeof mutator === 'function' && mutator.__anchor) {
      once(orig, mutator.__anchor, label);
    }
    const broken = mutator(orig);
    if (broken === orig) throw new Error('mutator 没改到源码（锚点失效）');
    out = fn(broken);
  } finally {
    const sha1 = crypto.createHash('sha256').update(read(REL)).digest('hex');
    a(sha0 === sha1, 'N0 真源码 sha256 还原（' + sha0.slice(0, 8) + '）');
  }
  return out;
}
{
  // N1：把「逐卖主列价」改成「只列最便宜那一个」——价差必须现形
  const m1 = src => src.replace(
    'const sellers = byRes[k].filter(function (x) { return x.price !== null; })',
    'const sellers = byRes[k].filter(function (x) { return x.price !== null; }).slice(0, 1)');
  m1.__anchor = 'const sellers = byRes[k].filter(function (x) { return x.price !== null; })';
  const h1 = withBroken(m1, broken => render(bootWith(broken)), 'N1');
  a(typeof h1 === 'string' && !/最贵 12（王五）/.test(h1), 'N1 破坏「逐卖主列价」⇒ 较贵的卖主消失（B3/B4 必现形）');
  a(typeof h1 === 'string' && !/相差 3/.test(h1), 'N1b 连带价差也没了（B5 必现形）');
}
{
  // N2：把到期日那一处删成空串 —— C1/C5 必须现形
  const m2 = src => src.replace(
    "'　到期日 ' + esc(stampText(r && r.dueAt) || '没写（引擎没给 dueAt）')",
    "''");
  m2.__anchor = "'　到期日 ' + esc(stampText(r && r.dueAt) || '没写（引擎没给 dueAt）')";
  const h2 = withBroken(m2, broken => render(bootWith(broken)), 'N2');
  a(typeof h2 === 'string' && h2.indexOf('到期日 ' + stamp(D1)) < 0, 'N2 破坏到期日 ⇒ 日期消失（C1 必现形）');
  a(typeof h2 === 'string' && !/没写（引擎没给 dueAt）/.test(h2), 'N2b 缺值那句也没了（C5 必现形）');
}
{
  // N3：把报价改成写死的 10 —— 证明页面真的用引擎算的价
  const m3 = src => src.replace(
    'q = WA.priceVoice.quote({ resource: first, buyer: at.who, base: base0, place: at.place });',
    "q = { ok: true, price: 10, base: 10, why: ['写死的'] };");
  m3.__anchor = 'q = WA.priceVoice.quote({ resource: first, buyer: at.who, base: base0, place: at.place });';
  const h3 = withBroken(m3, broken => render(bootWith(broken)), 'N3');
  a(typeof h3 === 'string' && /10/.test(h3) && !/8\.8/.test(h3), 'N3 破坏报价 ⇒ 引擎算的 8.8 消失（B10 必现形）');
}
// ══════════════ 汇总 ══════════════
console.log('\n通过 ' + pass + ' / 失败 ' + fail);
if (fail) process.exit(1);
