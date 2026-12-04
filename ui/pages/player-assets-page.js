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
      return '<div class="wj-empty">「身家」这一页缺注入符号（esc/sec 未注入）—— 这不是没有钱，是接线缺口。</div>';
    }
    const esc = c.esc;
    const sec = c.sec;
    const empty = typeof c.empty === 'function' ? c.empty : function (t) { return '<div class="wj-empty">' + esc(t) + '</div>'; };

    // ⚠ 下面每个口都写成 `WA.xxx.yyy(...)` **字面**形态（不先 `const m = ...` 再调）：
    //   tests/module-cycle-gate.js 的读面只认字面形态，中间变量会被判成「产品源没人读」。
    const out = [];
    const gaps = [];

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
      const live = rows.filter(function (r) { return r && (r.status === 'open' || r.status === 'overdue'); });
      const overdue = live.filter(function (r) { return r.status === 'overdue'; });
      const owing = live.reduce(function (a, r) {
        const p = num(r && r.principalLeft), i = num(r && r.interest);
        return a + (p === null ? 0 : p) + (i === null ? 0 : i);
      }, 0);
      out.push(statRow(esc, '未清借据', String(live.length) + ' 笔（其中逾期 ' + String(overdue.length) + ' 笔）', '借据'));
      out.push(statRow(esc, '合计待还', money(owing), '借据'));
      if (live.length) {
        out.push(sec('借据明细', live.slice(0, PER_LIST).map(function (r) {
          const p = num(r && r.principalLeft), i = num(r && r.interest);
          const due = money((p === null ? 0 : p) + (i === null ? 0 : i));
          return '<p class="wj-hint">' + esc(due) + '　'
            + (r.status === 'overdue' ? '（已逾期）' : '（未到期）')
            + (r.lender ? '　放贷：' + esc(r.lender) : '') + '</p>';
        }).join('') + (live.length > PER_LIST
          ? '<p class="wj-hint">还有 ' + esc(String(live.length - PER_LIST)) + ' 笔没在这一屏。</p>' : '')));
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

    // ── 缺口清单**必须显式列出**：六台里哪一台没装载 ──
    //   为什么放在最后而不是「没有就不写」：玩家看不到「借据」那一行时，
    //   分不清是「我没借钱」还是「这台引擎没装上」—— 两种情况下界面长得一样。
    const gapHtml = gaps.length
      ? '<p class="wj-hint">这几台没装载，相关读数不是「零」，是问不到：'
        + esc(gaps.join(' · ')) + '</p>'
      : '';

    if (!out.length) {
      return empty('六台管钱的引擎一台都没装载 —— 这不是「你没有身家」，是读数缺口。')
        + (gapHtml ? gapHtml : '');
    }
    return out.join('') + gapHtml;
  }

  WA.playerAssetsPage = { VERSION: VERSION, page: page };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/player-assets-page.js', { kind: 'ui', ver: VERSION });
  }
})();