/**
 * WorldAxis ui/pages/player-action-page.js — 玩家动作面（v2.626.0，R311）
 *
 * ── 它治什么（现场量法）────────────────────────────────────────────
 *   `engines/action-desk.js` 有 20 条具名路由（board / workbench / previewAction /
 *   actFromScene / sceneFlow / lifecycle / recoverAction …），能做的事横跨研究、家事、
 *   生产、训练、装备、出行六大族；`sceneNarrative.situation()` 还会把「此刻这个地点
 *   能干什么、为什么干不了」投影出来。
 *   但 `ui/` 里对它们的引用**只有 ui/panel.js（开发者控制台）那一处** ——
 *   玩家面一次都够不到。全仓玩家能真正**动世界**的控件只有 people-page 的
 *   meet / letter / ask-ledger 三个（ask-ledger 还只是查账，不写）。
 *   于是「有一百多件事能做」与「你什么都做不了」在玩家眼里长得一样。
 *
 * ── 本页只做一件事：把「此刻能做什么」摆出来，并让玩家点得动 ─────────────
 *   读：`WA.actionDesk.board({person, place})` —— 三档 rows（ready / prepare / blocked）
 *   预览：`WA.actionDesk.actFromScene({actionId, mode:'preview', who, place})` —— 点开看代价
 *   写：`WA.actionDesk.actFromScene({actionId, mode:'execute', who, place, idempotencyKey})`
 *     （写入口**必须**是导出面上的 actFromScene：内部的 workbench 不在导出面上，
 *      `WA.actionDesk.workbench` 是 undefined —— 这一条是 inventory 门禁现场咬出来的）
 *
 * ── 五条硬契约（与 player-assets-page 同规，后续同类页面照抄）──────────────
 *   ① 渲染零写世界：page() 只调 board（纯读）。唯一的写发生在模型点击回调里，
 *     由 ui/journal.js 的 onClick 显式调用 —— 页面模块自己不写。
 *   ② 缺席即报缺口：actionDesk 不在场 ⇒ 显式写引擎名，绝不渲染成「暂无可用行动」。
 *      「这局没开这门」与「你现在没事可做」必须长得不一样。
 *   ③ esc/sec/empty 由 ui/journal.js 注入，不自带兜底（转义单一真源）。
 *   ④ 不猜语义：row.state 只认引擎给的 ready/prepare/blocked 三档；
 *      引擎没给的字段（label/why）不编造，缺就留空。
 *   ⑤ 字面形态 `WA.actionDesk.xxx()` —— module-cycle-gate 的读面只认字面形态。
 *
 * ── 为什么执行要幂等键 ────────────────────────────────────────────────
 *   手札点一次就可能重绘一次；网络/重开都可能让同一个点击进两次。
 *   `workbench` 的幂等回执（`receipts[key]`）是现成的，本页把 key 生成交给接线层，
 *   页面只负责把 key 原样带进 data 属性 —— 页面自己生成随机数会让「重绘后 key 变了」
 *   这件事故静默发生。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};

  // 三档的玩家话与顺序。引擎的 STATS 是闭合集合，这里只做**显示**映射，
  // 遇到集合外的值原样回显（不吞、不猜）。
  const TIER = {
    ready: { order: 0, label: '现在能做' },
    prepare: { order: 1, label: '要准备' },
    blocked: { order: 2, label: '做不了' }
  };

  function tierOf(state) {
    const s = String(state == null ? '' : state);
    return TIER[s] ? s : '';
  }
  function page(s, ctx) {
    ctx = ctx || {};
    // ③ 注入契约：esc/sec/empty 由 ui/journal.js 给，本页**不自带兜底**
    //   （转义单一真源）。但缺注入时必须当场说缺了什么 —— 静默抛 TypeError
    //   会让整个页签白屏，而白屏与「这一页没内容」在玩家眼里一样。
    if (typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<div class="wj-empty">行动这一页缺注入符号（esc / sec / empty 由 ui/journal.js 提供）'
        + ' —— 这是接线缺口，不是没有事可做。</div>';
    }
    const esc = ctx.esc, sec = ctx.sec, empty = ctx.empty;


    // ② 引擎缺席 ⇒ 点名。这是本页最要紧的一条：
    //   「行动桌没装载」绝不能渲染成「你没有可做的事」。
    if (!WA.actionDesk || typeof WA.actionDesk.board !== 'function') {
      return empty('行动这一页缺席（engines/action-desk.js 未装载）—— 这不是你没有事可做，是接线缺口。');
    }

    // 玩家名与地点：与 people-page / now-page 同源（SillyTavern 的 name1）。
    //   取不到就返回可见的降级行 —— 「不知道你是谁」不能当成「没人」。
    const host = WA.mainWin || (typeof window !== 'undefined' ? window : {});
    let who = '';
    try {
      const c = host.SillyTavern && typeof host.SillyTavern.getContext === 'function'
        ? host.SillyTavern.getContext() : null;
      who = c && c.name1 ? String(c.name1).trim() : '';
    } catch (e) { who = ''; }
    if (!who) {
      return empty('读不到玩家身份（SillyTavern 未就绪）—— 行动桌需要知道「谁在做」，此刻不敢猜。');
    }

    let pos = null;
    try { pos = WA.world && typeof WA.world.where === 'function' ? WA.world.where(who) : null; } catch (e) { pos = null; }
    const place = pos && pos.place ? String(pos.place) : '';

    let b = null;
    try { b = WA.actionDesk.board({ person: who, place: place }); } catch (e) { b = null; }

    // 读口失败 / 拒收：连原因一起摆出来（不翻译成「暂无」）。
    if (!b || b.ok !== true) {
      const why = b && (b.reason || b.refusal) ? String(b.reason || b.refusal) : 'no-return';
      return empty('行动桌没给出读数（' + why + '）—— 这是读不出来，不是没事可做。');
    }

    const rows = Array.isArray(b.rows) ? b.rows : [];

    // 空表也分两种：引擎明确说「各源都关了」vs「真的没行」。
    //   counts.total 是引擎自己数的总数，用它与 rows.length 交叉验证。
    const counts = b.counts || {};
    const total = Number(counts.total || 0);

    if (!rows.length) {
      const off = srcBlock(s, esc, sec);
      if (!total) {
        return empty('行动桌在册 0 项 —— 六族来源此刻都没有可办的事（不是读不到）。') + off;
      }
      return empty('行动桌在册 ' + total + ' 项，但一行都没投影出来（投影面缺口）。') + off;
    }

    // 按三档分组。引擎给的顺序是族顺序，这里按「能做 → 要准备 → 做不了」重排，
    //   因为玩家第一眼要看的是「现在能干什么」。
    const buckets = { ready: [], prepare: [], blocked: [] };
    const unknown = [];
    rows.forEach(function (r) {
      if (!r || !r.id) return;
      const t = tierOf(r.state);
      if (t) buckets[t].push(r); else unknown.push(r);
    });

    const card = function (tier) {
      const list = buckets[tier];
      if (!list.length) return '';
      const items = list.map(function (r) {
        const label = r.label ? String(r.label) : String(r.id);
        const why = r.why ? String(r.why) : '';
        // 只有 ready 档给按钮：prepare/blocked 档点了也只会拿到拒收，
        //   而「点了才知道不行」比「先告诉我不行」更伤。
        const btn = tier === 'ready'
          ? ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-action"'
            + ' data-action="' + esc(String(r.id)) + '"'
            + ' aria-label="' + esc('去做：' + label) + '">去做</button>'
          : '';
        return '<li><b>' + esc(label) + '</b>'
          + (why ? '<span>' + esc(why) + '</span>' : '')
          + btn + '</li>';
      }).join('');
      return sec(TIER[tier].label + '（' + list.length + '）', '<ul class="wj-list">' + items + '</ul>');
    };

    let html = '';
    if (place) html += '<p class="wj-hint">你在' + esc(place) + '。</p>';
    html += card('ready') + card('prepare') + card('blocked');

    // 集合外的 state 原样列出 —— 引擎加了第四档而本页没跟上时，
    //   不静默吞掉，而是当场看得见（与「不猜语义」同源）。
    if (unknown.length) {
      html += sec('档位不认识（' + unknown.length + '）', '<ul class="wj-list">' + unknown.map(function (r) {
        return '<li><b>' + esc(String(r.label || r.id)) + '</b><span>' + esc('state=' + String(r.state)) + '</span></li>';
      }).join('') + '</ul>');
    }

    const more = total > rows.length ? total - rows.length : 0;
    if (more) html += '<p class="wj-hint">还有 ' + esc(String(more)) + ' 项没列（引擎按上限截断）。</p>';

    html += srcBlock(s, esc, sec);
    return html;
  }

  /**
   * 来源在场性。`board()` 在某个 owner 关着时**不会**报错，只是那一族静默为空 ——
   * 与「那一族真的没事」长得一样。故把 sources() 的 on/note 单独摆出来。
   * 这是本页第二要紧的判据：族级静默比页面级缺席更难发现。
   */
  function srcBlock(s, esc, sec) {
    if (!WA.actionDesk || typeof WA.actionDesk.sources !== 'function') return '';
    let list = null;
    try { list = WA.actionDesk.sources(); } catch (e) { list = null; }
    if (!Array.isArray(list) || !list.length) return '';
    // 「没开」的判法（三条都算，缺一就会有一族静默消失）：
    //   ① `ok !== true`  —— 模块不在场（note 通常是 module-missing）；
    //   ② `on === false` —— 模块在、但 owner 自己关着（note: owner-disabled）；
    //   ③ travel 这一族不带 on 字段，只有 ok —— 故不能用 `x.on !== true` 判，
    //      那会把「出行可用」误报成「门没开」。
    const off = list.filter(function (x) { return x && (x.ok !== true || x.on === false); });
    if (!off.length) return '';
    return sec('这几族的门没开（' + off.length + '）', '<ul class="wj-list">' + off.map(function (x) {
      return '<li><b>' + esc(String(x.kind)) + '</b><span>'
        + esc(x.note ? String(x.note) : '未启用') + '</span></li>';
    }).join('') + '</ul>');
  }

  WA.playerActionPage = { VERSION: '2.626.0', page: page };
})();
