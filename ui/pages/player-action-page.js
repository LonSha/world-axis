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

  /** 数值兜底：读不出返回 null（不是 0 —— 0 是一个断言，读不出不是）。 */
  function num(v) { const n = Number(v); return isFinite(n) ? n : null; }
  /** 金额显示：读不出写「—」，不做任何单位换算（与 player-assets-page 同规）。 */
  function money(v) { const n = num(v); return n === null ? '—' : String(Math.round(n * 100) / 100); }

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
  /**
   * 求医（v2.648.0 · OPV37-08）。
   *   它治的缺口：伤情在引擎里会从「伤」走到「感染」「残」，而玩家在行动面上
   *   一个口子都没有 —— 只能看着剩回合往下掉。
   *
   *   三条纪律：
   *     ① **只摆按钮、零写**：治不治、钱够不够、这地方下不下得了手，全在点击时重判
   *        （`ui/journal.js` 的 do-heal）；页面不替玩家治、不替医者开价。
   *     ② **诊金从引擎念**（`injuryState.feeOf(sev)`，与严重度同一张表），
   *        页面不自己乘一个价 —— 两套价就是两个定价真源。
   *     ③ **已「愈」的不列**：疤还在，但没东西可求医了（疤不该长出一个按钮）。
   */
  function healBlock(s, esc, sec, who) {
    const r = (function () {
      try {
        return (WA.injuryState && typeof WA.injuryState.read === 'function')
          ? WA.injuryState.read({ who: who }) : null;
      } catch (e) { return null; }
    })();
    if (!r || r.ok !== true || !Array.isArray(r.rows)) return '';
    if (r.reason === 'disabled') {
      return sec('求医', '<p class="wj-hint">伤情记录关着（不是「你没伤」）—— 关着就没法求医，先去设置里打开。</p>');
    }
    const hurt = r.rows.filter(function (x) { return x && x.state !== 'healed'; });
    if (!hurt.length) return '';
    let unit = '';
    try { unit = (WA.economy && typeof WA.economy.money === 'function') ? String(WA.economy.money() || '') : ''; } catch (e) { unit = ''; }
    // 钱囊：只读（`economy.purse`，与 `charge` 同一张表）。
    //   为什么摆出来：玩家要先知道「我付不付得起」才谈得上决定去不去求医；
    //   读不出来（引擎不在 / 没这个人）就**不写这一行** —— 写个 0 等于替他断定「你没钱」。
    let have = null;
    try {
      if (WA.economy && typeof WA.economy.purse === 'function') {
        const pr = WA.economy.purse(who);
        if (pr && pr.ok === true && typeof pr.amount === 'number') have = pr.amount;
      }
    } catch (e) { have = null; }
    const items = hurt.map(function (x) {
      const fee = (WA.injuryState && typeof WA.injuryState.feeOf === 'function') ? WA.injuryState.feeOf(x.sev) : null;
      const feeText = (fee === null) ? '诊金读数不可用（这个档次不在价目表上）' : ('诊金 ' + fee + (unit ? ' ' + unit : ''));
      const stay = (x.left != null && x.cap) ? ('（剩 ' + x.left + '/' + x.cap + ' 回合）') : '';
      return '<li><b>' + esc(String(x.partLabel || x.part)) + '</b><span>'
        + esc(String(x.stateLabel || x.state) + stay) + '</span>'
        + ' <span class="wj-hint">' + esc(feeText) + '</span>'
        + ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-heal" data-part="' + esc(String(x.part)) + '"'
        + ' aria-label="' + esc('求医：' + String(x.partLabel || x.part)) + '">求医</button></li>';
    }).join('');
    const purseLine = (have === null) ? '' : ('<p class="wj-hint">你身上有 '
      + esc(String(have) + (unit ? ' ' + unit : '')) + ' —— 诊金按上面各处的价，点「求医」时才真收。</p>');
    return sec('求医（' + hurt.length + ' 处伤）', '<ul class="wj-list">' + items + '</ul>' + purseLine
      + '<p class="wj-hint">点「求医」只是开口：有没有医者、钱够不够、这伤重不重，点了才知道 ——'
      + '治不治得住是世界里的事，不是按钮。</p>');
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
      // 打点块**不**跟行动桌的空表耦合：行动桌 0 项而有人正在查你，正是最需要「出手」的时候。
      const pur = pursueBlock(s, esc, sec);
      // 还价块同理：行动桌 0 项不等于摊上没生意（摆摊不在行动桌的六族里）。
      const bar = bargainBlock(s, esc, sec, place);
      // 求医块与行动桌无关：行动桌 0 项而身上还在流血，正是最需要开口的时候。
      const heal = healBlock(s, esc, sec, who);
      if (!total) {
        return empty('行动桌在册 0 项 —— 六族来源此刻都没有可办的事（不是读不到）。') + off + pur + bar + heal;
      }
      return empty('行动桌在册 ' + total + ' 项，但一行都没投影出来（投影面缺口）。') + off + pur + bar + heal;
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
    html += pursueBlock(s, esc, sec);
    html += bargainBlock(s, esc, sec, place);
    html += healBlock(s, esc, sec, who);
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

  /**
   * 追查与打点（OPV37-09）—— 「被查」这件事的玩家面入口。
   *
   * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
   *   `engines/pursuit-chain.js`（EXV37-06）有 `cover({chain, clue, pay})` 这个
   *   「花钱消一条线索」的写口，`read()` 也能把链与线索全念出来；
   *   但 `ui/` 里对 `pursuitChain` 的引用**一处都没有** —— 玩家看得见被查（如果哪天
   *   有页面念了它），却**一次都出不了手**。「有人正在查你」与「你什么都做不了」
   *   在玩家眼里长得一样，正是 OPV 这一线要治的那类缺口。
   *
   * ── 三条口径（每条都能被专锁咬住）──────────────────────────────────
   *   ① 只列**还没收网**的链：`status === 'netted'` 是终态，打点对它无效
   *      （引擎自己也会拒 `already-netted`），页面上不摆按钮比摆一个必然失败的按钮诚实。
   *   ② 价 = 等级 × `WA.pursuitChain.COVER_UNIT`（引擎导出，**本页不写死 10**）：
   *      引擎改了单价而页面还按 10 报价，就是让玩家按错的价出手。
   *   ③ 钱从 `WA.livelihood.ledgerView()` 的**结余**走：结余读不出 ⇒ 整块不摆按钮，
   *      并当面说「账本读不出结余」—— 凭空替玩家掏钱比不让他打点更坏。
   *      （这也是铁律 7：账本已有读口，不新造一个钱包。）
   *
   * ── 零写 ────────────────────────────────────────────────────────────
   *   本块只调 `read()` / `read({chain})` / `ledgerView()`，三个都是纯读。
   *   真正的写在 `ui/journal.js` 的 `do-cover` 分支里（与 do-action 同规）。
   */
  const CHAIN_SHOW = 6;
  function pursueBlock(s, esc, sec) {
    const TITLE = '追查与打点';
    // ② 缺席即点名（与整页同规）：绝不说「没人查你」。
    if (!WA.pursuitChain || typeof WA.pursuitChain.read !== 'function') {
      return sec(TITLE, '<p class="wj-hint">追查链缺席（engines/pursuit-chain.js 未装载）'
        + ' —— 这不是没人盯着你，是接线缺口。</p>');
    }
    let r = null;
    try { r = WA.pursuitChain.read(); } catch (e) { r = null; }
    if (!r || r.ok !== true) {
      const why = r && (r.reason || r.refusal) ? String(r.reason || r.refusal) : 'no-return';
      return sec(TITLE, '<p class="wj-hint">追查链读不出来（' + esc(why)
        + '）—— 这是读不出，不是没人查你。</p>');
    }
    const rows = (Array.isArray(r.rows) ? r.rows : []).filter(function (x) { return x && x.chain; });
    if (!rows.length) {
      return sec(TITLE, '<p class="wj-hint">此刻一条追查链都没有（没人报案、也没人看见）。</p>');
    }
    // 结余：读不出就明说，并整块不摆按钮（③）。
    let bal = null;
    if (WA.livelihood && typeof WA.livelihood.ledgerView === 'function') {
      try {
        const v = WA.livelihood.ledgerView();
        if (v && v.ok === true && typeof v.balance === 'number' && isFinite(v.balance)) bal = v.balance;
      } catch (e) { bal = null; }
    }
    // 单价只认引擎导出的那一个（②）；导出面缺字段才退到 10，并把这件事写在字面上。
    const unit = (typeof WA.pursuitChain.COVER_UNIT === 'number' && WA.pursuitChain.COVER_UNIT > 0)
      ? WA.pursuitChain.COVER_UNIT : 10;
    const open = rows.filter(function (x) { return x.status !== 'netted'; });
    const netted = rows.length - open.length;
    let out = '<p class="wj-hint">在册 ' + esc(String(rows.length)) + ' 条链'
      + (netted ? '（其中 ' + esc(String(netted)) + ' 条已收网 —— 收网是终态，打点对它们没用）' : '')
      + (bal === null
        ? '；账本读不出结余，打点按钮先不摆（不凭空替你出钱）。'
        : '；账上结余 ' + esc(String(bal)) + '，打点每级 ' + esc(String(unit)) + '。')
      + '</p>';
    if (!open.length) {
      return sec(TITLE, out + '<p class="wj-hint">剩下的链都已经收网了 —— 收网是终态，打点对它们没用。</p>');
    }
    const shown = open.slice(0, CHAIN_SHOW);
    shown.forEach(function (row) {
      const chain = String(row.chain);
      let d = null;
      try { d = WA.pursuitChain.read({ chain: chain }); } catch (e) { d = null; }
      if (!d || d.ok !== true) {
        out += '<p class="wj-hint">链「' + esc(chain) + '」读不出来（'
          + esc(String((d && d.reason) || 'no-return')) + '）—— 这一条先不摆打点。</p>';
        return;
      }
      const clues = Array.isArray(d.clues) ? d.clues : [];
      const total = typeof d.total === 'number' ? d.total : 0;
      const need = typeof d.need === 'number' ? d.need : 0;
      out += '<p class="wj-hint">链「' + esc(chain) + '」：线索总量 ' + esc(String(total)) + '/'
        + esc(String(need)) + '（差 ' + esc(String(Math.max(0, need - total))) + ' 才够收网）'
        + (d.who ? '；被查的是 ' + esc(String(d.who)) : '')
        + (d.place ? '（' + esc(String(d.place)) + '）' : '') + '</p>';
      if (!clues.length) {
        out += '<p class="wj-hint">这条链上一条线索都没有 —— 没人看见，也就没什么可打点的。</p>';
        return;
      }
      out += '<ul class="wj-list">' + clues.map(function (c) {
        const clue = String(c && c.clue != null ? c.clue : '');
        const lv = (c && typeof c.level === 'number') ? c.level : 0;
        const price = lv * unit;
        const can = bal !== null && bal >= price;
        // 价写在按钮上（玩家一眼知道这一下花多少），结余不够就不给按钮并说明差在哪。
        const btn = can
          ? ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-cover"'
            + ' data-chain="' + esc(chain) + '"'
            + ' data-clue="' + esc(clue) + '"'
            + ' aria-label="' + esc('打点：' + clue + '（花 ' + price + '）') + '">打点 ' + esc(String(price)) + '</button>'
          : '';
        const why = can ? '' : (bal === null ? '结余读不出' : ('结余 ' + bal + ' 不够 ' + price));
        return '<li><b>' + esc(clue) + '</b><span>'
          + esc(String(lv) + ' 级 · 价 ' + String(price) + (why ? ' · ' + why : '')) + '</span>' + btn + '</li>';
      }).join('') + '</ul>';
    });
    if (open.length > shown.length) {
      out += '<p class="wj-hint">还有 ' + esc(String(open.length - shown.length)) + ' 条链没列'
        + '（本页只摆前 ' + esc(String(CHAIN_SHOW)) + ' 条）。</p>';
    }
    return sec(TITLE, out);
  }
  /**
   * 还价（OPV37-07）—— 讨价还价会话的玩家面入口。
   *
   * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
   *   `engines/bargain-session.js`（EXV37-07）有 `open/offer/counter/settle`
   *   四个写口，也能把「正在谈 / 谈崩 / 已成交」全念出来；但 `ui/` 里对
   *   `bargainSession` 的引用**一处都没有** —— 于是「卖主肯跟你磨价」与
   *   「全城一口价」在玩家眼里长得一样（后者正是 price-voice 一条直线算价
   *   时世界的真相）。这一块把来回摆出来。
   *
   * ── 三条口径（每条都能被专锁咬住）──────────────────────────────────
   *   ① **本页零算术**：三个按钮上的价全部**直接取自引擎字段**
   *      （`ask` 标价 / `cost` 底线 / `pending` 卖主还价）。
   *      页面自己算一个「压到多少」等于在 UI 里造第二个定价真源 ——
   *      引擎改了还价规则，页面还按旧算法报价，玩家就按错的价出手。
   *   ② **三步内必须落地**：正在谈的场子只给三种出路（按待定价成交 /
   *      按底线出价 / 按标价买下），每一种都会让引擎当场给出一个**终局**
   *      （成交或还价或谈崩），不会出现「点了没反应」的第四种。
   *      耐心掉光就谈崩，这一点在块首用玩家话写明（不是隐藏机制）。
   *   ③ **谈崩必须留痕可见**：`broke` 的场子逐条念 `grudge` 三态 ——
   *      记上了（附原文）／记不上（附 reason，并说明这是痕迹缺口，
   *      不是「没闹翻」）／引擎压根没写 grudge（如实说没留痕）。
   *      「谈崩了但世界没记住」比「谈崩了」更需要被看见。
   *
   * ── 为什么还要「开口谈」这一段 ─────────────────────────────────────
   *   只列引擎里已有的场子，等于玩家永远开不了第一场（没有任何别的地方
   *   调 `open`）。故从 `WA.stall.board(place)` 的货单里取**有底线可查**的
   *   那几条：标价 = 摊上价，底线 = `WA.economy.declaredBase(货)`。
   *   不知道底线（declaredBase 为 null）或底线高过标价的货**不列** ——
   *   不知道底线就替玩家砍价，等于替他编一个卖主的成本。
   *
   * ── 零写 ────────────────────────────────────────────────────────────
   *   本块只调 `read()` / `board()` / `declaredBase()`，三个都是纯读。
   *   真正的写在 `ui/journal.js` 的 `do-bargain` 分支里。
   */
  const BARGAIN_SHOW = 4;
  function bargainBlock(s, esc, sec, place) {
    const TITLE = '还价';
    // 缺席即点名（与整页同规）：绝不说「没人肯跟你讲价」。
    if (!WA.bargainSession || typeof WA.bargainSession.read !== 'function') {
      return sec(TITLE, '<p class="wj-hint">讨价还价缺席（engines/bargain-session.js 未装载）'
        + ' —— 这不是「没人肯跟你讲价」，是接线缺口。</p>');
    }
    let r = null;
    try { r = WA.bargainSession.read(); } catch (e) { r = null; }
    if (!r || r.ok !== true) {
      const why = r && (r.reason || r.refusal) ? String(r.reason || r.refusal) : 'no-return';
      return sec(TITLE, '<p class="wj-hint">谈价的场子读不出来（' + esc(why)
        + '）—— 这是读不出，不是没人跟你谈。</p>');
    }
    const rows = (Array.isArray(r.rows) ? r.rows : []).filter(function (x) { return x && x.id; });
    const live = rows.filter(function (x) { return x.state === 'open'; });
    const broke = rows.filter(function (x) { return x.state === 'broke'; });
    const done = rows.filter(function (x) { return x.state === 'settled'; });
    let out = '';
    // ── 正在谈的场子：三种出路，每种都落到引擎的终局 ──
    if (live.length) {
      out += '<p class="wj-hint">正在谈 ' + esc(String(live.length)) + ' 场'
        + (broke.length ? '（谈崩过 ' + esc(String(broke.length)) + ' 场）' : '')
        + '。压价会让卖主耐心掉一格，掉光就谈崩 —— 谈崩是终态，这一场不再接价。</p>';
      out += '<ul class="wj-list">' + live.slice(0, BARGAIN_SHOW).map(function (row) {
        const id = String(row.id);
        const ask = num(row.ask), cost = num(row.cost);
        const pending = row.pending == null ? null : num(row.pending);
        const pt = num(row.patience), rd = num(row.round);
        let btns = '';
        if (pending !== null) {
          btns += ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-bargain"'
            + ' data-mode="accept" data-id="' + esc(id) + '"'
            + ' aria-label="' + esc('按卖主还价 ' + money(pending) + ' 成交') + '">按 '
            + esc(money(pending)) + ' 成交</button>';
        }
        btns += ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-bargain"'
          + ' data-mode="at-cost" data-id="' + esc(id) + '"'
          + ' aria-label="' + esc('按底线 ' + money(cost) + ' 出价') + '">按底线 '
          + esc(money(cost)) + ' 出价</button>';
        btns += ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-bargain"'
          + ' data-mode="at-ask" data-id="' + esc(id) + '"'
          + ' aria-label="' + esc('按标价 ' + money(ask) + ' 买下') + '">按标价 '
          + esc(money(ask)) + ' 买下</button>';
        return '<li><b>' + esc(String(row.item)) + '</b>'
          + '<span>' + esc('卖主 ' + String(row.seller) + ' · 标价 ' + money(ask)
            + ' · 底线 ' + money(cost)
            + (pt === null ? '' : ' · 耐心 ' + String(pt))
            + ' · 第 ' + String(rd === null ? 0 : rd) + ' 轮')
          + (pending === null ? '' : ' · 卖主还价 ' + money(pending)) + '</span>' + btns + '</li>';
      }).join('') + '</ul>';
      if (live.length > BARGAIN_SHOW) {
        out += '<p class="wj-hint">还有 ' + esc(String(live.length - BARGAIN_SHOW)) + ' 场没列。</p>';
      }
    }
    // ── 谈崩的场子：grudge 三态逐条念（③）──
    if (broke.length) {
      out += '<p class="wj-hint">谈崩 ' + esc(String(broke.length)) + ' 场。'
        + '谈崩了要看得见「世界记没记住」，所以每一条都把关系账的落点写出来。</p>';
      out += '<ul class="wj-list">' + broke.slice(0, BARGAIN_SHOW).map(function (row) {
        const g = row.grudge;
        let line;
        if (!g) line = '没留下痕迹记录（引擎没写 grudge）';
        else if (g.ok === true) line = '关系账上记了一笔：' + String(g.text || '（引擎没给原文）');
        else line = '关系账没记上（' + String(g.reason || 'unknown')
          + '）—— 这是痕迹缺口，不是没闹翻';
        return '<li><b>' + esc(String(row.item)) + '</b>'
          + '<span>' + esc('卖主 ' + String(row.seller) + ' · 你压到 ' + money(row.lastOffer)
            + ' · 第 ' + String(num(row.round) === null ? 0 : num(row.round)) + ' 轮谈崩') + '</span>'
          + '<span>' + esc(line) + '</span>'
          + ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-bargain" data-mode="reopen"'
          + ' data-id="' + esc(String(row.id)) + '"'
          + ' aria-label="' + esc('和 ' + String(row.seller) + ' 重新谈「' + String(row.item) + '」')
          + '">重新谈</button></li>';
      }).join('') + '</ul>';
    }
    // ── 已成交的场子：价与「被夹过」都要看得见 ──
    if (done.length) {
      const last = done.slice(-BARGAIN_SHOW);
      out += '<p class="wj-hint">已成交 ' + esc(String(done.length)) + ' 场'
        + (done.length > last.length ? '（列最近 ' + esc(String(last.length)) + ' 场）' : '') + '。</p>';
      out += '<ul class="wj-list">' + last.map(function (row) {
        return '<li><b>' + esc(String(row.item)) + '</b>'
          + '<span>' + esc('卖主 ' + String(row.seller) + ' · 成交 ' + money(row.price)
            + '（标价 ' + money(row.ask) + ' / 底线 ' + money(row.cost) + '）')
          + (row.clamped === true
            ? esc(' · 你给的价比标价高，引擎把价夹回标价（夹了就是夹了，不静默改价）')
            : '') + '</span></li>';
      }).join('') + '</ul>';
    }
    // ── 摊上可以开口的货：玩家开第一场的地方 ──
    if (!WA.stall || typeof WA.stall.board !== 'function') {
      out += '<p class="wj-hint">摊板缺席（engines/stall.js 未装载）—— 开不了新的谈价场，'
        + '这不是没人卖东西。</p>';
    } else if (!place) {
      out += '<p class="wj-hint">读不到你在哪（SillyTavern 未就绪 / world.where 没给地点），'
        + '摊上的货先不列 —— 猜地点等于把谈价接到别处别人的摊上。</p>';
    } else {
      let b = null;
      try { b = WA.stall.board(place); } catch (e) { b = { ok: false, reason: 'threw' }; }
      if (!b || b.ok !== true) {
        const why = (b && b.reason) || 'no-return';
        out += '<p class="wj-hint">' + (why === 'empty'
          ? ('「' + esc(String(place)) + '」此刻没有摆出来的摊（是没摊，不是读不出）。')
          : ('摊板读不出来（' + esc(why) + '）—— 这是读不出，不是没人卖。')) + '</p>';
      } else {
        const cands = [];
        let away = 0;
        (Array.isArray(b.rows) ? b.rows : []).forEach(function (st) {
          if (!st) return;
          if (st.away) { away += 1; return; }
          (Array.isArray(st.listings) ? st.listings : []).forEach(function (l) {
            if (!l || !l.resource) return;
            const rawBase = (WA.economy && typeof WA.economy.declaredBase === 'function')
              ? WA.economy.declaredBase(String(l.resource)) : null;
            // 先判「有没有」再判「是多少」：num(null) 会得 0，0 会一路走成
            //   「底线 0」（等于替卖主说「白送也行」）。缺底线就是缺，不参与候选。
            const base = (rawBase === null || rawBase === undefined) ? null : num(rawBase);
            cands.push({ owner: String(st.owner || ''), resource: String(l.resource), ask: num(l.price), cost: base });
          });
        });
        const talk = cands.filter(function (c) {
          return c.owner && c.ask !== null && c.cost !== null && c.cost <= c.ask;
        });
        const noBase = cands.length - talk.length;
        if (!talk.length) {
          out += '<p class="wj-hint">摊上的货都开不了口：'
            + (away ? esc(String(away)) + ' 个摊主人不在摊上；' : '')
            + (noBase ? esc(String(noBase)) + ' 条货单不知道底线或底线高过标价（不知道底线就不替你砍价）。'
              : '摊上一条货单都没有。') + '</p>';
        } else {
          out += '<p class="wj-hint">摊上能开口的 ' + esc(String(talk.length)) + ' 条'
            + (noBase ? '（另有 ' + esc(String(noBase)) + ' 条不知道底线，没列）' : '') + '。</p>';
          out += '<ul class="wj-list">' + talk.slice(0, BARGAIN_SHOW).map(function (c) {
            return '<li><b>' + esc(c.resource) + '</b>'
              + '<span>' + esc('卖主 ' + c.owner + ' · 标价 ' + money(c.ask) + ' · 底线 ' + money(c.cost)) + '</span>'
              + ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-bargain" data-mode="open"'
              + ' data-owner="' + esc(c.owner) + '" data-resource="' + esc(c.resource) + '"'
              + ' aria-label="' + esc('和 ' + c.owner + ' 谈「' + c.resource + '」的价') + '">开口谈</button></li>';
          }).join('') + '</ul>';
          if (talk.length > BARGAIN_SHOW) {
            out += '<p class="wj-hint">还有 ' + esc(String(talk.length - BARGAIN_SHOW)) + ' 条货没列。</p>';
          }
        }
      }
    }
    return sec(TITLE, out);
  }
  WA.playerActionPage = { VERSION: '2.626.0', page: page };
})();
