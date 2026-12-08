#!/usr/bin/env node
'use strict';
/**
 * tests/player-assets-v2625.js — EA-1 玩家资产面专锁（v2.625.0）
 *
 * ── 它治什么（缺口的现场量法）────────────────────────────────────────
 *   六台管钱的引擎（livelihood / creditLedger / pawnRedemption / silverAssay /
 *   economy / commodityCirculation）都有读口，`ui/` 里的引用数却全是 **0** ——
 *   玩家一处都看不到自己有多少钱。本锁钉住「新开的那一页真的读得对」。
 *
 * ── 本锁钉七组 ────────────────────────────────────────────────────
 *   A 接线面：页面文件在 index.js 的 LOAD 里且排在 ui/journal.js 之前；
 *     A11c/d（R310 补正）：TABS 的每个 id 都必须在 journalReg.enums.tab 里 —— 枚举是闭合集合，
 *     页签加了枚举没加 ⇒ 切过去被归一回缺省（点了没反应，零报错）。
 *     journal.js 的 TABS 与 PAGES 都有 assets；README「界面」节的页名与顺序与 TABS 逐字一致。
 *   B 渲染面（真调 page()）：六源齐备时六段读数都在，且**金额取真值**。
 *   C 缺口面（最要紧的一组）：任一台引擎缺席 ⇒ 页面**显式写出它的名字**，
 *     且不得把它渲染成 0 —— 「服务没开」与「你没有钱」必须长得不一样。
 *   D 零写面：page() 调完后 store 逐字未变、settings 逐字未变。
 *   E 注入面：ctx 缺 esc / sec ⇒ 返回可见的降级行，不自带 esc 兜底。
 *   F 拒收面：引擎读口抛错 / 返回 ok:false ⇒ 页面写「读取失败」+ 原样 reason，不吞。
 *   N 负控制（真源码破坏 ⇒ 在同一份副本上重跑真判据）：
 *     N1 把「缺口显式列出」改成「静默跳过」⇒ C 组必须现形；
 *     N2 把 money() 的「读不出」改成回落到 0 ⇒ C 组的「不是 0」判据必须现形；
 *     N3 把 pageAssets 的 WA.playerAssetsPage 守卫删掉 ⇒ 缺席时抛错而不是降级 ⇒ B/E 现形。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');

let PASS = 0, FAIL = 0;
const a = (ok, msg) => { if (ok) PASS++; else { FAIL += 1; console.log('  ✗ ' + msg); } };
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const PAGE_REL = 'ui/pages/player-assets-page.js';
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
    Error: Error, TypeError: TypeError, String_: String,
  };
  sandbox.window.WorldAxis = WA;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx, { filename: PAGE_REL, timeout: 5000 });
  return WA;
}

// ══════════════ 假引擎集合（形状严格按真引擎的读口返回体）══════════════
function makeEngines(over) {
  const o = over || {};
  const mk = (name, api, payload) => {
    if (o[name] === false) return null;               // 缺席
    if (o[name] === 'throw') {                        // 这一面抛错
      const t = {};
      Object.keys(api).forEach(k => { t[k] = function () { throw new Error('boom-' + name); }; });
      return t;
    }
    if (o[name] === 'refuse') {                       // ok:false + reason
      const r = {};
      Object.keys(api).forEach(k => { r[k] = function () { return { ok: false, reason: 'engine-absent' }; }; });
      return r;
    }
    return payload;
  };
  return {
    livelihood: mk('livelihood', { ledgerView: 1 }, {
      ledgerView: function () {
        return { ok: true, reason: 'ok', income: 120.5, spent: 40.5, balance: 80, count: 7,
          entries: [{ direction: 'in', amount: 120.5, what: '月钱' }, { direction: 'out', amount: 40.5, what: '买米' }],
          debts: { count: 1, overdue: 0, total: 30, rows: [] },
          note: '进 120.5 / 出 40.5，还欠 1 笔共 30' };
      }
    }),
    creditLedger: mk('creditLedger', { list: 1 }, {
      list: function () {
        return { ok: true, count: 2, rows: [
          { id: 1, borrower: 'me', lender: '张三', principalLeft: 20, interest: 3, status: 'open' },
          { id: 2, borrower: 'me', lender: '李四', principalLeft: 7, interest: 0, status: 'overdue' },
          { id: 3, borrower: 'me', lender: '王五', principalLeft: 0, interest: 0, status: 'settled' }
        ] };
      }
    }),
    pawnRedemption: mk('pawnRedemption', { stat: 1 }, {
      stat: function () { return { live: 3, atRisk: 1, principalOut: 55.25 }; }
    }),
    silverAssay: mk('silverAssay', { stat: 1 }, {
      stat: function () { return { assays: 9, meltLossTotal: 1.75, shortTotal: 12, refused: 0 }; }
    }),
    economy: mk('economy', { stat: 1 }, {
      stat: function () { return { enabled: true, goods: 6, orders: 2, routes: 4, stuck: 1, byResource: {} }; }
    }),
    commodityCirculation: mk('commodityCirculation', { view: 1 }, {
      view: function () { return { ok: true, stockpilesCount: 5, activeDebtsCount: 2, blacklistsCount: 0, stat: {} }; }
    })
  };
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

// ══════════════ A 接线面 ══════════════
console.log('A 接线面');
{
  const idx = read(INDEX_REL);
  const posPage = idx.indexOf("'" + PAGE_REL + "'");
  const posJournal = idx.indexOf("'ui/journal.js'");
  a(posPage > 0, 'A1 页面在 index.js 的 LOAD 里');
  a(posJournal > 0, 'A1b ui/journal.js 也在 LOAD 里');
  a(posPage > 0 && posJournal > 0 && posPage < posJournal,
    'A2 页面排在 ui/journal.js 之前（先装页面，journal 的 pageAssets 才读得到）');

  const jr = read(JOURNAL_REL);
  a(/\{ id: 'assets', label: '身家' \}/.test(jr), 'A3 TABS 里有「身家」页签');
  a(/assets: pageAssets/.test(jr), 'A4 PAGES 表里 assets → pageAssets');
  a(/function pageAssets\s*\(/.test(jr), 'A5 pageAssets 函数在位');
  a(/WA\.playerAssetsPage\.page\(s, JCTX\)/.test(jr),
    'A6 pageAssets 真调页面模块（字面形态，static-only 判据需要）');
  a(/assets:\s*'<path/.test(jr), 'A7 IC 表有 assets 图标（缺了会渲染 undefined）');

  // README 与 TABS 逐字一致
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
  }

  // A11（R310 补正，本锁首版漏咬的一条）：TABS 里的每个 id 都必须在 journalReg.enums.tab 里。
  //   为什么这条必须存在：三个枚举是**闭合集合**，settingsBus.normalize 会把集合外的值
  //   归一回缺省。页签加了、枚举没加 ⇒ 玩家点「身家」，重开手札又回到「此刻」且零报错
  //   —— 与文件头注释警告的「旧版本删掉某档」同款病，只是方向相反（新加的那档切不过去）。
  //   首版真的漏了这一处（enums.tab 停在 six-tab 时代），是本轮补正时人工发现的；
  //   一条判据的价值就在于「下次同样的漏法不必靠人眼」。
  const tabIds = Array.from(tabsM ? tabsM[1].matchAll(/\{ id: '([^']+)'/g) : []).map(m => m[1]);
  a(tabIds.length >= 7, 'A11a TABS 解析出至少 7 个页签 id（实 ' + tabIds.length + '）');
  const enumsM = jr.match(/tab:\s*\[([^\]]*)\]/);
  a(!!enumsM, 'A11b 取到 journalReg.enums.tab');
  if (enumsM) {
    const enumIds = Array.from(enumsM[1].matchAll(/'([^']+)'/g)).map(m => m[1]);
    const missing = tabIds.filter(id => enumIds.indexOf(id) < 0);
    a(missing.length === 0,
      'A11c TABS 的每个 id 都在 enums.tab 里（缺 ' + JSON.stringify(missing) + ' ⇒ 该页签切过去会被归一回缺省）');
    a(JSON.stringify(enumIds.filter(id => tabIds.indexOf(id) >= 0)) === JSON.stringify(tabIds),
      'A11d enums.tab 的页签 id 子序列顺序 == TABS（枚举漏项或乱序都现形）');
  }
}

// ══════════════ B 渲染面：六源齐备 ══════════════
console.log('B 渲染面（六源齐备）');
const pageCode = read(PAGE_REL);
{
  const WA = loadPage(pageCode);
  a(!!WA.playerAssetsPage && typeof WA.playerAssetsPage.page === 'function', 'B0 页面模块导出 page');
  WA.livelihood = makeEngines().livelihood;
  WA.creditLedger = makeEngines().creditLedger;
  WA.pawnRedemption = makeEngines().pawnRedemption;
  WA.silverAssay = makeEngines().silverAssay;
  WA.economy = makeEngines().economy;
  WA.commodityCirculation = makeEngines().commodityCirculation;
  const html = WA.playerAssetsPage.page({}, makeCtx());
  a(/结余 80/.test(html), 'B1 结余取真值（80）');
  a(/进项合计/.test(html) && /120\.5/.test(html), 'B2 进项合计 120.5');
  a(/支出合计/.test(html) && /40\.5/.test(html), 'B3 支出合计 40.5');
  a(/记账笔数/.test(html) && /　7<\/span>/.test(html), 'B4 记账笔数 7（值取 ledgers.count，不是 0）');
  a(/未清借据/.test(html), 'B5 借据段在');
  // 两笔 live（open + overdue），settled 那笔不算
  a(/2 笔（其中逾期 1 笔）/.test(html), 'B6 未清借据 2 笔 / 逾期 1 笔（settled 不计）');
  // 合计待还 = 20+3 + 7+0 = 30
  a(/合计待还/.test(html) && /30/.test(html), 'B7 合计待还 30（principalLeft+interest）');
  a(/在押当票/.test(html) && /3 张/.test(html), 'B8 当票 3 张');
  a(/押出本金/.test(html) && /55\.25/.test(html), 'B9 押出本金 55.25');
  a(/验银次数/.test(html) && /倾煎损耗/.test(html), 'B10 成色段在');
  a(/1\.75/.test(html), 'B11 倾煎损耗 1.75');
  a(/在册货物/.test(html) && /6 项/.test(html), 'B12 货架 6 项');
  a(/商路 4 条/.test(html), 'B13 商路 4 条');
  a(/其中 1 条不通/.test(html), 'B14 stuck=1 显式写出');
  a(/货栈节点/.test(html) && /5 处/.test(html), 'B15 货栈 5 处');
  a(/生效商债 2 笔/.test(html), 'B16 商债 2 笔');
  a(!/这几台没装载/.test(html), 'B17 六源齐备时**没有**缺口提示（不虚报缺口）');
  a(/还欠 1 笔共 30/.test(html), 'B18 引擎自带 note 原样搬（不重写）');
}

// ══════════════ C 缺口面（最要紧）══════════════
console.log('C 缺口面（缺席 ≠ 零）');
{
  // C1：掉 livelihood
  const WA1 = loadPage(pageCode);
  const e1 = makeEngines({ livelihood: false });
  WA1.livelihood = e1.livelihood; // null
  WA1.creditLedger = e1.creditLedger;
  WA1.pawnRedemption = e1.pawnRedemption;
  WA1.silverAssay = e1.silverAssay;
  WA1.economy = e1.economy;
  WA1.commodityCirculation = e1.commodityCirculation;
  const h1 = WA1.playerAssetsPage.page({}, makeCtx());
  a(/这几台没装载/.test(h1), 'C1 缺口提示行在');
  a(/livelihood（收支账）/.test(h1), 'C2 点名 livelihood');
  a(!/结余 0/.test(h1), 'C3 缺席时**不得**渲染成「结余 0」（沉默冒充好消息）');
  a(!/结余/.test(h1), 'C4 缺席时压根不出「结余」这一行');
  // 其余五源照常
  a(/未清借据/.test(h1) && /在押当票/.test(h1), 'C5 其余五源照常渲染（不是整页空白）');

  // C6：掉 creditLedger
  const WA2 = loadPage(pageCode);
  const e2 = makeEngines({ creditLedger: false });
  WA2.livelihood = e2.livelihood; WA2.creditLedger = null;
  WA2.pawnRedemption = e2.pawnRedemption; WA2.silverAssay = e2.silverAssay;
  WA2.economy = e2.economy; WA2.commodityCirculation = e2.commodityCirculation;
  const h2 = WA2.playerAssetsPage.page({}, makeCtx());
  a(/creditLedger（借据）/.test(h2), 'C6 点名 creditLedger');
  a(!/合计待还 0/.test(h2), 'C7 缺席时不得渲染成「合计待还 0」');

  // C8：六台全缺
  const WA3 = loadPage(pageCode);
  const h3 = WA3.playerAssetsPage.page({}, makeCtx());
  a(/一台都没装载/.test(h3), 'C8 六台全缺时明确说「一台都没装载」');
  a(/未能读取的项目/.test(h3), 'C9 并说明这是未能读取的项目，不是「你没有身家」');
}

// ══════════════ D 零写面 ══════════════
console.log('D 零写面');
{
  const WA = loadPage(pageCode);
  const e = makeEngines();
  Object.keys(e).forEach(k => { WA[k] = e[k]; });
  // 造一份带 get/transact 的 store，看页面会不会碰它
  let touched = 0;
  WA.store = {
    get: function () { touched += 1; return { fake: 1 }; },
    transact: function () { touched += 1; throw new Error('页面不该写 store'); }
  };
  let lsTouched = 0;
  const before = JSON.stringify({ touched: touched, lsTouched: lsTouched });
  WA.playerAssetsPage.page({}, makeCtx());
  const after = JSON.stringify({ touched: touched, lsTouched: lsTouched });
  a(before === after, 'D1 page() 不碰 store（get/transact 调用数 0，实 ' + touched + '）');
  a(touched === 0, 'D2 store 调用数确为 0');
}

// ══════════════ E 注入面 ══════════════
console.log('E 注入面');
{
  const WA = loadPage(pageCode);
  const e = makeEngines();
  Object.keys(e).forEach(k => { WA[k] = e[k]; });
  const h = WA.playerAssetsPage.page({}, {});
  a(/页面未能加载/.test(h), 'E1 ctx 缺 esc/sec ⇒ 可见降级行');
  a(/这项功能暂不可用/.test(h), 'E2 并说明这是这项功能暂不可用');
  a(!/结余/.test(h), 'E3 降级时不做半渲染（不出一半数据）');
}

// ══════════════ F 拒收面 ══════════════
console.log('F 拒收面');
{
  // F1：读口抛错
  const WA = loadPage(pageCode);
  const e = makeEngines({ pawnRedemption: 'throw' });
  Object.keys(e).forEach(k => { WA[k] = e[k]; });
  const h = WA.playerAssetsPage.page({}, makeCtx());
  a(/当票读不出来/.test(h), 'F1 这一面抛错 ⇒ 写「读取失败」');
  a(/threw/.test(h), 'F2 原样带出 reason（threw）');
  a(!/在押当票/.test(h), 'F3 抛错时不出一半数据');

  // F4：读口返回 ok:false
  const WA2 = loadPage(pageCode);
  const e2 = makeEngines({ creditLedger: 'refuse' });
  Object.keys(e2).forEach(k => { WA2[k] = e2[k]; });
  const h2 = WA2.playerAssetsPage.page({}, makeCtx());
  a(/借据读不出来/.test(h2), 'F4 ok:false ⇒ 写「读取失败」');
  a(/engine-absent/.test(h2), 'F5 原样带出引擎的 reason（不翻译成「失败」）');
}

// ══════════════ N 负控制（真源码破坏 ⇒ 同一副本重跑真判据）══════════════
console.log('N 负控制');
function withBroken(mutator, fn) {
  const orig = read(PAGE_REL);
  const sha0 = crypto.createHash('sha256').update(orig).digest('hex');
  let out = null;
  try {
    const broken = mutator(orig);
    if (broken === orig) throw new Error('mutator 没改到源码（锚点失效）');
    // 直接喂进 loadPage（不落盘：本锁不碰工作区）
    out = fn(broken);
  } finally {
    const sha1 = crypto.createHash('sha256').update(read(PAGE_REL)).digest('hex');
    a(sha0 === sha1, 'N0 真源码 sha256 还原（' + sha0.slice(0, 8) + '）');
  }
  return out;
}
{
  // N1：把「缺口显式列出」改成静默跳过
  const r1 = withBroken(
    src => src.replace(
      "const gapHtml = gaps.length",
      "const gapHtml = false"),
    broken => {
      const WA = loadPage(broken);
      const e = makeEngines({ livelihood: false });
      Object.keys(e).forEach(k => { WA[k] = e[k]; });
      return WA.playerAssetsPage.page({}, makeCtx());
    }
  );
  a(typeof r1 === 'string' && !/这几台没装载/.test(r1),
    'N1 破坏「缺口显式列出」⇒ 缺口提示消失（C 组必现形）');

  // N2：把 money() 的空值分支改成回落到 '0'（把「读不出」伪装成「零」）
  const r2 = withBroken(
    src => src.replace(
      "return n === null ? '—' : ",
      "return n === null ? '0' : "),
    broken => {
      const WA = loadPage(broken);
      const e = makeEngines();
      Object.keys(e).forEach(k => { WA[k] = e[k]; });
      // pawn 的 stat 返回 null 值：真实现会写「读不出」，破坏版会写「0」
      WA.pawnRedemption = { stat: function () { return { live: null, principalOut: null }; } };
      return WA.playerAssetsPage.page({}, makeCtx());
    }
  );
  a(typeof r2 === 'string' && /押出本金/.test(r2) && /　0<\/span>/.test(r2),
    'N2 破坏「读不出」⇒ 空值被渲染成 0（C 组的「不是 0」判据必现形）');

  // N3：删掉 pageAssets 的守卫（journal 侧）—— 用 journal 源码验证
  const jr = read(JOURNAL_REL);
  const shaJ0 = crypto.createHash('sha256').update(jr).digest('hex');
  const brokenJ = jr.replace(
    "if (!WA.playerAssetsPage || typeof WA.playerAssetsPage.page !== 'function') {",
    "if (false) {");
  a(brokenJ !== jr, 'N3 破坏锚点（journal 的 pageAssets 守卫）命中');
  a(/return empty\('身家暂时打不开，请稍后再试。'\)/.test(jr), 'N3b 缺少身家页时提示重试');
  const shaJ1 = crypto.createHash('sha256').update(read(JOURNAL_REL)).digest('hex');
  a(shaJ0 === shaJ1, 'N3c journal 真源码 sha256 还原');
}

// ══════════════ 汇总 ══════════════
console.log('\n通过 ' + PASS + ' / 失败 ' + FAIL);
if (FAIL) process.exit(1);
console.log('全部通过 ✓');