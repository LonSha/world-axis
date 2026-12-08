/**
 * WorldAxis ui/pages/player-assets-page.js (v2.625.0) — 玩家手札「身家」页签
 *
 * ── 它治什么（现场量出来的缺口）──────────────────────────────────
 *   本仓有六台管钱的引擎 —— livelihood（收支账）/ creditLedger（借据）/
 *   pawnRedemption（当票）/ silverAssay（成色与火耗）/ economy（货架与价）/
 *   commodityCirculation（货栈与商债）—— 每一台都有读口，每一台都真在跑，
 *   但 `grep -rc 'livelihood|silverAssay|pawnRedemption|commodityCirculation|priceVoice' ui/`
 *   全部是 0：**玩家一处都看不到自己有多少钱、欠多少、当了什么**。
 *   唯一的金钱面是 panel.js 的「入库/定价/买」，那是作者侧工具页（devMode）。
 *   本文件把这六台的读口聚合成玩家能读的一页。
 *
 * ── 为什么是「聚合」不是「新账本」────────────────────────────────
 *   这六台引擎各自是**唯一真源**（收支在 livelihood、借据在 creditLedger…），
 *   本页一个字都不另记 —— 它只读、只排版。若在这里建一份「总资产」，
 *   第二真源必然与六台各算一套，两处一起漂。这与 R307 的纪律同源。
 *
 * ── 契约（四条，全部否定式）──────────────────────────────────────
 *   ① 零写世界：只调读口（ledgerView / list / stat / view），
 *      不碰 store、不碰 settings、不裸调 localStorage / Date.now / Math.random。
 *   ② **缺席即报缺口**：某台读不到就直说「这台没装载 / 读不出来」，
 *      **不许**把「服务没开」渲染成「你没有钱」—— 那是拿沉默冒充好消息
 *      （R307 的 P0-1 踩过同一个坑，本页同规）。
 *   ③ 零外部符号拷贝：`esc / sec / empty` 全部由 `ui/journal.js` 调用时注入；
 *      注入缺失 ⇒ 返回一条**可见的**降级行，不自带 esc 兜底（转义单真源）。
 *   ④ 不猜语义：金额、状态、笔数一律原样搬自引擎；本页不做任何单位换算，
 *      也不把「两」当「文」、不把 principalLeft 与 principal 混算。
 *
 * ── 为什么它挂在手札而不是开发者面板 ────────────────────────────
 *   身家是**玩家私有**读数，与「我的」页签（32 本簿子）同档：玩家面的唯一入口
 *   是右下角悬浮球的手札。`ui/panel.js` 的 PAGES / PLAYER_PAGES 一个字都没动。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.625.0';
  /** 一屏最多摆多少条借据 / 当票 */
  const PER_LIST = 8;

  function num(v) { const n = Number(v); return isFinite(n) ? n : null; }
  function money(v) { const n = num(v); return n === null ? '—' : String(Math.round(n * 100) / 100); }

  /**
   * 一行读数：标签 + 值 + 出处（出处的模块名写出来，玩家才知道这数从哪来）。
   * 值取不到（null）⇒ 写「读不出」而不是 0 —— 0 是一个**断言**，读不出不是。
   */
  function statRow(esc, label, value, from) {
    return '<div class="wj-row"><span class="wj-tag">' + esc(from) + '</span>'
      + '<div class="wj-row-main"><span>' + esc(label) + '</span>'
      + '<span class="wj-dim">　' + esc(value) + '</span></div></div>';
  }

  /**
   * 渲染「身家」页。
   * @param {object} state  手札传入的 store 快照（本页不读，只为与其余页签同签名）
   * @param {object} ctx    `{ esc, sec, empty }` —— 由 ui/journal.js 在调用时注入
   */
  function page(state, ctx) {
    const c = ctx || {};
    if (typeof c.esc !== 'function' || typeof c.sec !== 'function') {
      return '<div class="wj-empty">「身家」这一页页面未能加载（esc/sec 未注入）—— 这不是没有钱，是这项功能暂不可用。</div>';
    }
    const esc = c.esc;
    const sec = c.sec;
    const empty = typeof c.empty === 'function' ? c.empty : function (t) { return '<div class="wj-empty">' + esc(t) + '</div>'; };

    // ⚠ 下面每个口都写成 `WA.xxx.yyy(...)` **字面**形态（不先 `const m = ...` 再调）：
    //   tests/module-cycle-gate.js 的读面只认字面形态，中间变量会被判成「产品源没人读」。
    const out = [];
    const gaps = [];
    // ⑦「价与债」自己的缺口清单（语义与上面六台那行不同，不合并 —— 见⑦的注释）。
    const pgaps = [];

    // ── ① 收支与结余（livelihood 是唯一真源）──
    let ledger = null;
    if (WA.livelihood && typeof WA.livelihood.ledgerView === 'function') {
      try { ledger = WA.livelihood.ledgerView(); } catch (eL) { ledger = { ok: false, reason: 'threw' }; }
    } else { gaps.push('livelihood（收支账）'); }
    if (ledger && ledger.ok === true) {
      out.push('<div class="wj-hero wj-hero-sm"><div class="wj-kicker">手头</div>'
        + '<div class="wj-title">结余 ' + esc(money(ledger.balance)) + '</div></div>');
      out.push(statRow(esc, '进项合计', money(ledger.income), '收支账'));
      out.push(statRow(esc, '支出合计', money(ledger.spent), '收支账'));
      out.push(statRow(esc, '记账笔数', String(num(ledger.count) === null ? '读不出' : ledger.count), '收支账'));
      // 引擎自带的 note 是人话总结，原样搬（不重写、不翻译）
      if (ledger.note) out.push('<p class="wj-hint">' + esc(ledger.note) + '</p>');
      // 最近几笔进出
      const es = Array.isArray(ledger.entries) ? ledger.entries : [];
      if (es.length) {
        out.push(sec('最近几笔', es.map(function (e) {
          const dir = e && e.direction === 'in' ? '进' : '出';
          return '<p class="wj-hint">' + esc(dir) + ' ' + esc(money(e && e.amount))
            + (e && e.what ? '　' + esc(e.what) : '') + '</p>';
        }).join('')));
      }
    } else if (ledger) {
      out.push(statRow(esc, '收支账读不出来', String(ledger.reason || 'unknown'), '收支账'));
    }

    // ── ② 借据（creditLedger 是唯一真源）──
    let loans = null;
    if (WA.creditLedger && typeof WA.creditLedger.list === 'function') {
      try { loans = WA.creditLedger.list(); } catch (eC) { loans = { ok: false, reason: 'threw' }; }
    } else { gaps.push('creditLedger（借据）'); }
    if (loans && loans.ok === true) {
      const rows = Array.isArray(loans.rows) ? loans.rows : [];
      const live0 = rows.filter(function (r) { return r && (r.status === 'open' || r.status === 'overdue'); });
      const overdue = live0.filter(function (r) { return r.status === 'overdue'; });
      const owing = live0.reduce(function (a, r) {
        const p = num(r && r.principalLeft), i = num(r && r.interest);
        return a + (p === null ? 0 : p) + (i === null ? 0 : i);
      }, 0);
      // OPV37-04：「负债一栏带到期日」。既然带了到期日，就按到期日**由近到远**摆 ——
      //   玩家要安排钱，靠的就是这个顺序（引擎给的顺序是按开据时间倒排，那是「最近借的」，
      //   不是「最近要还的」）。没有 dueAt 的排最后：读不出到期日不许冒充「随时到期」。
      const live = live0.slice().sort(function (a, b) {
        const x = Number(a && a.dueAt), y = Number(b && b.dueAt);
        const xv = isFinite(x) && x > 0 ? x : Infinity;
        const yv = isFinite(y) && y > 0 ? y : Infinity;
        return xv - yv;
      });
      const noDue = live.filter(function (r) { return !stampText(r && r.dueAt); }).length;
      out.push(statRow(esc, '未清借据', String(live.length) + ' 笔（其中逾期 ' + String(overdue.length) + ' 笔）', '借据'));
      out.push(statRow(esc, '合计待还', money(owing), '借据'));
      if (live.length) {
        out.push(sec('借据明细（快到期的在前）', live.slice(0, PER_LIST).map(function (r) {
          const p = num(r && r.principalLeft), i = num(r && r.interest);
          const due = money((p === null ? 0 : p) + (i === null ? 0 : i));
          return '<p class="wj-hint">' + esc(due) + '　'
            + (r.status === 'overdue' ? '（已逾期）' : '（未到期）')
            + '　到期日 ' + esc(stampText(r && r.dueAt) || '没写（引擎没给 dueAt）')
            + (r.lender ? '　放贷：' + esc(r.lender) : '') + '</p>';
        }).join('') + (live.length > PER_LIST
          ? '<p class="wj-hint">还有 ' + esc(String(live.length - PER_LIST)) + ' 笔没在这一屏。</p>' : '')
          + (noDue ? '<p class="wj-hint">其中 ' + esc(String(noDue))
            + ' 笔引擎没给到期日 —— 这是账目缺口，不是「随时到期」。</p>' : '')));
      }
    } else if (loans) {
      out.push(statRow(esc, '借据读不出来', String(loans.reason || 'unknown'), '借据'));
    }

    // ── ③ 当票（pawnRedemption 是唯一真源）──
    let pawn = null;
    if (WA.pawnRedemption && typeof WA.pawnRedemption.stat === 'function') {
      try { pawn = WA.pawnRedemption.stat(); } catch (eP) { pawn = { ok: false, reason: 'threw' }; }
    } else { gaps.push('pawnRedemption（当票）'); }
    if (pawn && pawn.ok !== false) {
      out.push(statRow(esc, '在押当票', String(num(pawn.live) === null ? '读不出' : pawn.live) + ' 张'
        + (num(pawn.atRisk) ? '（其中 ' + String(pawn.atRisk) + ' 张快到期限）' : ''), '当票'));
      out.push(statRow(esc, '押出本金', money(pawn.principalOut), '当票'));
    } else if (pawn) {
      out.push(statRow(esc, '当票读不出来', String(pawn.reason || 'unknown'), '当票'));
    }

    // ── ④ 成色与火耗（silverAssay 是唯一真源）──
    let silver = null;
    if (WA.silverAssay && typeof WA.silverAssay.stat === 'function') {
      try { silver = WA.silverAssay.stat(); } catch (eS) { silver = { ok: false, reason: 'threw' }; }
    } else { gaps.push('silverAssay（成色）'); }
    if (silver && silver.ok !== false) {
      out.push(statRow(esc, '验银次数', String(num(silver.assays) === null ? '读不出' : silver.assays), '成色'));
      out.push(statRow(esc, '倾煎损耗合计', money(silver.meltLossTotal), '成色'));
      out.push(statRow(esc, '短陌合计', money(silver.shortTotal), '成色'));
    } else if (silver) {
      out.push(statRow(esc, '成色读不出来', String(silver.reason || 'unknown'), '成色'));
    }

    // ── ⑤ 货架与价（economy 是唯一真源）──
    let eco = null;
    if (WA.economy && typeof WA.economy.stat === 'function') {
      try { eco = WA.economy.stat(); } catch (eE) { eco = null; }
    } else { gaps.push('economy（货架）'); }
    if (eco) {
      out.push(statRow(esc, '在册货物', String(num(eco.goods) === null ? '读不出' : eco.goods)
        + ' 项 · 商路 ' + String(num(eco.routes) === null ? '读不出' : eco.routes) + ' 条'
        + (num(eco.stuck) ? '（其中 ' + String(eco.stuck) + ' 条不通）' : ''), '货架'));
    } else if (WA.economy) {
      out.push(statRow(esc, '货架读不出来', 'threw', '货架'));
    }

    // ── ⑥ 货栈与商债（commodityCirculation 是唯一真源）──
    let cargo = null;
    if (WA.commodityCirculation && typeof WA.commodityCirculation.view === 'function') {
      try { cargo = WA.commodityCirculation.view(); } catch (eG) { cargo = null; }
    } else { gaps.push('commodityCirculation（货栈）'); }
    if (cargo && cargo.ok === true) {
      out.push(statRow(esc, '货栈节点', String(num(cargo.stockpilesCount) === null ? '读不出' : cargo.stockpilesCount)
        + ' 处 · 生效商债 ' + String(num(cargo.activeDebtsCount) === null ? '读不出' : cargo.activeDebtsCount) + ' 笔', '货栈'));
    } else if (WA.commodityCirculation) {
      out.push(statRow(esc, '货栈读不出来', 'threw', '货栈'));
    }

    // ── ⑦ 价与债（OPV37-04）──
    //   这一栏**不复用**上面那六台的缺口清单：上面那行字是「身家六台」，语义已经钉死在
    //   六台管钱的引擎上；把摊板/报价/清算/运输混进去会让「你借不到钱」与「摊上没摊」
    //   变成同一句话。故各自报各自缺的那几台（同一页两行缺口，两行都点名）。
    const priceOut = priceDebtBlock(esc, sec, pgaps);
    if (priceOut.length) {
      Array.prototype.push.apply(out, priceOut);
    }
    // 「价与债」缺的那几台**不并进 out**：并进去会让「六台全缺」这条整页降级路径失效
    //   （out 非空 ⇒ 不返回那句「一台都没装载」）。故它跟着两条出口各自挂上去。
    const priceGapHtml = pgaps.length
      ? '<p class="wj-hint">「价与债」这几台问不到：' + esc(pgaps.join(' · '))
        + ' —— 相关读数不是「零」，是问不到。</p>'
      : '';
    // ── 缺口清单**必须显式列出**：六台里哪一台没装载 ──
    //   为什么放在最后而不是「没有就不写」：玩家看不到「借据」那一行时，
    //   分不清是「我没借钱」还是「这台引擎没装上」—— 两种情况下界面长得一样。
    const gapHtml = gaps.length
      ? '<p class="wj-hint">这几台没装载，相关读数不是「零」，是问不到：'
        + esc(gaps.join(' · ')) + '</p>'
      : '';

    if (!out.length) {
      return empty('六台管钱的引擎一台都没装载 —— 这不是「你没有身家」，是未能读取的项目。')
        + (gapHtml ? gapHtml : '') + priceGapHtml;
    }
    return out.join('') + gapHtml + priceGapHtml;
  }

  const PRICE_SHOW = 4;      // 一屏最多摆几种货
  const SELLER_SHOW = 4;     // 同一种货最多摆几个卖主
  const HAUL_SHOW = 3;       // 一屏最多摆几趟路
  /** 时间戳 → 日期。与 player-know-page 的 stampText 同规：不猜时区、不编「今天」。 */
  function stampText(at) {
    const n = Number(at);
    if (!isFinite(n) || n <= 0) return '';
    try {
      const d = new Date(n);
      const p = function (x) { return (x < 10 ? '0' : '') + x; };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
    } catch (e) { return ''; }
  }
  /** 玩家名与地点：与 player-action-page / now-page 同源（SillyTavern 的 name1 + WA.world.where）。 */
  function whereOf() {
    const host = WA.mainWin || (typeof window !== 'undefined' ? window : {});
    let who = '';
    try {
      const c = host.SillyTavern && typeof host.SillyTavern.getContext === 'function'
        ? host.SillyTavern.getContext() : null;
      who = c && c.name1 ? String(c.name1).trim() : '';
    } catch (e) { who = ''; }
    if (!who) return { who: '', place: '' };
    let pos = null;
    try {
      pos = WA.world && typeof WA.world.where === 'function' ? WA.world.where(who) : null;
    } catch (e) { pos = null; }
    return { who: who, place: pos && pos.place ? String(pos.place) : '' };
  }
  /**
   * ⑦ 价与债（OPV37-04）—— 同一件货谁报什么价、清算到哪一步、货在路上损了多少。
   *
   * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
   *   `engines/stall.js` 的 `board(place)` 会把「谁在卖、卖什么、什么价」全念出来，
   *   `engines/price-voice.js` 会按身份/急用给一个报价，`engines/insolvency.js`
   *   会算净资产与清算，`engines/haul-risk.js` 记着每趟路的损耗与查扣，
   *   `engines/interest-face.js` 与 `engines/far-account.js` 各有自己的读数 ——
   *   六台都在跑，`ui/` 里对它们的引用**合计 0 处**
   *   （`grep -rl 'WA.priceVoice\.' ui/` 空）。于是「一斤盐这条街上三家报三个价」
   *   与「全城一个价」在玩家眼里长得一样；而价差正是讨价还价（OPV37-07）的前提。
   *
   * ── 三条口径（每条都能被专锁咬住）────────────────────────────────
   *   ① **同一件货，逐卖主列价**：绝不把同货的几个卖主并成一个「市场价」——
   *      并了之后价差就消失，而价差正是「去哪家买」这件事的全部信息。
   *      价一样的也照实说「这几个卖主报的价一样」，不编一个差价出来。
   *   ② **负债一栏必带到期日**（在②里）：只写「欠 80」不写「几号到期」，
   *      玩家没法安排钱。「已逾期」只认引擎的 status，本页不自己算今天几号 ——
   *      页面一算时间就有两个「现在」，两边漂了界面就会撒谎。
   *   ③ **读不出就说读不出**：每台各自报缺口，绝不用 0 冒充「你没有」。
   *
   * ── 零写 ────────────────────────────────────────────────────────────
   *   本块只调 `board()` / `quote()` / `read()` / `stat()` / `view()` / `declaredBase()`，
   *   全是纯读口。真正的写在 ui/journal.js 里。
   */
  function priceDebtBlock(esc, sec, gaps) {
    const out = [];
    const at = whereOf();
    // ── ① 摊上的价：同一件货逐卖主列 ──
    if (!WA.stall || typeof WA.stall.board !== 'function') {
      gaps.push('stall（摊板）');
    } else if (!at.place) {
      out.push(statRow(esc, '摊上的价', '读不到你在哪（SillyTavern 未就绪 / world.where 没给地点）—— 这不是各地一个价', '摊板'));
    } else {
      let b = null;
      try { b = WA.stall.board(at.place); } catch (e) { b = { ok: false, reason: 'threw' }; }
      if (!b || b.ok !== true) {
        const why = (b && b.reason) || 'no-return';
        out.push(statRow(esc, '摊上的价', why === 'empty'
          ? ('「' + at.place + '」此刻没有摆出来的摊（是没摊，不是读不出）')
          : ('摊板读取失败（' + why + '）'), '摊板'));
      } else {
        // 按物聚合：同物多卖主 ⇒ 逐卖主列价（不并成「市场价」）
        const byRes = {};
        const order = [];
        (Array.isArray(b.rows) ? b.rows : []).forEach(function (r) {
          if (!r) return;
          (Array.isArray(r.listings) ? r.listings : []).forEach(function (l) {
            if (!l || !l.resource) return;
            const k = String(l.resource);
            if (!byRes[k]) { byRes[k] = []; order.push(k); }
            byRes[k].push({ owner: String(r.owner || '（没写摊主）'), price: num(l.price), qty: num(l.qty), away: !!r.away });
          });
        });
        if (!order.length) {
          out.push(statRow(esc, '摊上的价', '「' + at.place + '」的摊上一条货单都没有（不是读不出）', '摊板'));
        } else {
          const shown = order.slice(0, PRICE_SHOW);
          out.push(sec('同一件货，谁报什么价（' + order.length + ' 种）', shown.map(function (k) {
            const sellers = byRes[k].filter(function (x) { return x.price !== null; })
              .sort(function (a, c) { return a.price - c.price; });
            let head = '<p class="wj-hint"><b>' + esc(k) + '</b>';
            if (!sellers.length) {
              return head + '　摊上有这件货，但一条价都没写 —— 价读不出，不是不要钱。</p>';
            }
            const uniq = sellers.reduce(function (m, x) { if (m.indexOf(x.price) < 0) m.push(x.price); return m; }, []);
            if (sellers.length === 1) {
              head += '　只有 ' + esc(sellers[0].owner) + ' 在卖，' + esc(money(sellers[0].price)) + '。</p>';
            } else if (uniq.length > 1) {
              const lo = sellers[0], hi = sellers[sellers.length - 1];
              head += '　' + esc(String(sellers.length)) + ' 个卖主报 ' + esc(String(uniq.length)) + ' 个价：'
                + '最便宜 ' + esc(money(lo.price)) + '（' + esc(lo.owner) + '），'
                + '最贵 ' + esc(money(hi.price)) + '（' + esc(hi.owner) + '），'
                + '相差 ' + esc(money(hi.price - lo.price)) + '。</p>';
            } else {
              head += '　' + esc(String(sellers.length)) + ' 个卖主报的价一样（' + esc(money(uniq[0]))
                + '）—— 这不是本页编出来的差价，摊上真报一样。</p>';
            }
            const items = sellers.slice(0, SELLER_SHOW).map(function (x) {
              return '<li><b>' + esc(x.owner) + '</b><span>' + esc(money(x.price))
                + (x.qty === null ? '' : '　' + esc(String(x.qty)) + ' 件')
                + (x.away ? '　（人不在摊上）' : '') + '</span></li>';
            }).join('');
            const more = sellers.length > SELLER_SHOW
              ? '<p class="wj-hint">还有 ' + esc(String(sellers.length - SELLER_SHOW)) + ' 个卖主没列。</p>' : '';
            return head + '<ul class="wj-list">' + items + '</ul>' + more;
          }).join('') + (order.length > shown.length
            ? '<p class="wj-hint">还有 ' + esc(String(order.length - shown.length)) + ' 种货没在这一屏。</p>' : '')));
          // 报价模型（price-voice）：只对第一种货算一行「按你的身份，铺子会报多少」。
          //   与摊上标价**并列但不混算**：一个是摊主写的价，一个是模型算的价，两回事。
          const first = shown[0];
          const cand = byRes[first].filter(function (x) { return x.price !== null; })[0];
          // ⚠ 底价必须先判「有没有」再判「是多少」：num(null) 会得 0，
          //   而 0 会一路走成「铺子给你报 0 文」—— 那正是「替它编一个底价」。
          const rawBase = (WA.economy && typeof WA.economy.declaredBase === 'function')
            ? WA.economy.declaredBase(first) : null;
          const base0 = (rawBase === null || rawBase === undefined) ? null : num(rawBase);
          if (!(WA.priceVoice && typeof WA.priceVoice.quote === 'function')) {
            gaps.push('priceVoice（报价）');
          } else if (at.who && cand && base0 !== null) {
            let q = null;
            try {
              q = WA.priceVoice.quote({ resource: first, buyer: at.who, base: base0, place: at.place });
            } catch (e) { q = null; }
            if (q && q.ok === true) {
              out.push(statRow(esc, '按你的身份，铺子会给「' + first + '」报', money(q.price)
                + '（底价 ' + money(q.base) + '；' + String((q.why || []).join('；')) + '）', '报价'));
            } else {
              out.push(statRow(esc, '报价算不出来', String((q && q.reason) || 'no-return'), '报价'));
            }
          } else if (base0 === null) {
            out.push(statRow(esc, '报价算不出来', '「' + first + '」没有底价可查（economy.declaredBase 没给）—— 不替你编一个底价', '报价'));
          }
        }
      }
    }
    // ── ② 清算到哪一步（insolvency 是唯一真源）──
    //   只读**这个人自己的**记录；没有记录就照实说「还没清算过」，
    //   绝不把「引擎没有你的记录」渲染成「你不欠账」。
    if (!WA.insolvency || typeof WA.insolvency.read !== 'function') {
      gaps.push('insolvency（清算）');
    } else if (!at.who) {
      out.push(statRow(esc, '清算', '读不到玩家身份（SillyTavern 未就绪）—— 问不到清算记录', '清算'));
    } else {
      let iv = null;
      try { iv = WA.insolvency.read({ who: at.who }); } catch (e) { iv = { ok: false, reason: 'threw' }; }
      if (iv && iv.ok === true) {
        out.push(statRow(esc, '清算', '净资产 ' + money(iv.net)
          + '（' + (iv.status === 'bankrupt' ? '已判破产，欠的没还完' : (iv.status === 'clear' ? '已清完' : String(iv.status || '未结'))) + '）'
          + (num(iv.paid) === null ? '' : '　已付 ' + money(iv.paid)), '清算'));
      } else if (iv && iv.reason === 'missing') {
        out.push(statRow(esc, '清算', '还没有你的清算记录 —— 这是「没清算过」，不是「你不欠账」', '清算'));
      } else {
        out.push(statRow(esc, '清算读不出来', String((iv && iv.reason) || 'no-return'), '清算'));
      }
    }
    // ── ③ 路上损耗（haul-risk 是唯一真源）──
    if (!WA.haulRisk || typeof WA.haulRisk.read !== 'function') {
      gaps.push('haulRisk（运输）');
    } else {
      let hr = null;
      try { hr = WA.haulRisk.read(); } catch (e) { hr = { ok: false, reason: 'threw' }; }
      if (hr && hr.ok === true) {
        const trips = Array.isArray(hr.rows) ? hr.rows : [];
        if (!trips.length) {
          out.push(statRow(esc, '路上损耗', '还没走过货（是没走，不是没损耗）', '运输'));
        } else {
          out.push(statRow(esc, '路上损耗', '走货 ' + String(trips.length) + ' 趟 · 损耗合计 '
            + money(hr.lostTotal) + ' 件' + (num(hr.seized) ? '（其中 ' + String(hr.seized) + ' 趟被查扣）' : ''), '运输'));
          const last = trips.slice(-HAUL_SHOW).reverse();
          out.push(sec('最近几趟路', last.map(function (t) {
            const route = t && t.route ? t.route : {};
            return '<p class="wj-hint">' + esc(String((route && route.from) || '?')) + ' → '
              + esc(String((route && route.to) || '?'))
              + (route && route.terrain ? '（' + esc(String(route.terrain)) + '）' : '')
              + '　损耗 ' + esc(money(t && t.lost)) + ' 件'
              + (t && t.seized === true ? '　被查扣' : '')
              + (t && num(t.fine) ? '　罚 ' + esc(money(t.fine)) : '') + '</p>';
          }).join('')));
        }
      } else {
        out.push(statRow(esc, '路上损耗读不出来', String((hr && hr.reason) || 'no-return'), '运输'));
      }
    }
    // ── ④ 账目的另外两面：谁在盯着这笔生意（interest-face）、异地流水（far-account）──
    if (!WA.interestFace || typeof WA.interestFace.stat !== 'function') {
      gaps.push('interestFace（关注面）');
    } else {
      let ifs = null;
      try { ifs = WA.interestFace.stat(); } catch (e) { ifs = null; }
      if (ifs) {
        out.push(statRow(esc, '在盯的观察点', String(num(ifs.live) === null ? '读不出' : ifs.live) + ' 处'
          + (num(ifs.publishes) ? '　已发布 ' + String(ifs.publishes) + ' 条' : ''), '关注面'));
      } else {
        out.push(statRow(esc, '关注面读不出来', 'threw', '关注面'));
      }
    }
    if (!WA.farAccount || typeof WA.farAccount.view !== 'function') {
      gaps.push('farAccount（远方账目）');
    } else {
      let fa = null;
      try { fa = WA.farAccount.view(); } catch (e) { fa = null; }
      if (fa) {
        out.push(statRow(esc, '异地流水', String(num(fa.events) === null ? '读不出' : fa.events) + ' 条 · '
          + String(Array.isArray(fa.places) ? fa.places.length : 0) + ' 个地方', '远方账目'));
      } else {
        out.push(statRow(esc, '远方账目读不出来', 'threw', '远方账目'));
      }
    }
    return out;
  }
  WA.playerAssetsPage = { VERSION: VERSION, page: page };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/player-assets-page.js', { kind: 'ui', ver: VERSION });
  }
})();