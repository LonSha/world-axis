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
      return '<div class="wj-empty">行动这一页页面未能加载（esc / sec / empty 由 ui/journal.js 提供）'
        + ' —— 这是这项功能暂不可用，不是没有事可做。</div>';
    }
    const esc = ctx.esc, sec = ctx.sec, empty = ctx.empty;


    // ② 引擎缺席 ⇒ 点名。这是本页最要紧的一条：
    //   「行动桌没装载」绝不能渲染成「你没有可做的事」。
    if (!WA.actionDesk || typeof WA.actionDesk.board !== 'function') {
      return empty('行动这一页缺席（engines/action-desk.js 未装载）—— 这不是你没有事可做，是这项功能暂不可用。');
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
      // 分家（OPV37-10）与差遣（OPV37-11）都不跟行动桌的 0 行耦合：
      //   行动桌 0 项而家里刚有人走、圈里那头狼正等着听令，正是最需要出手的时候。
      const suc = successionBlock(s, esc, sec, who);
      const bst = beastBlock(s, esc, sec, who);
      if (!total) {
        return empty('行动桌在册 0 项 —— 六族来源此刻都没有可办的事（不是读不到）。') + off + pur + bar + heal + suc + bst
          + disguiseBlock(s, esc, sec, who) + probeBlock(s, esc, sec, who) + assembleBlock(s, esc, sec, who)
          + preflightBlock(s, esc, sec, who);
      }
      return empty('行动桌在册 ' + total + ' 项，但一行都没投影出来（投影面缺口）。') + off + pur + bar + heal + suc + bst
        + disguiseBlock(s, esc, sec, who) + probeBlock(s, esc, sec, who) + assembleBlock(s, esc, sec, who)
        + preflightBlock(s, esc, sec, who);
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
        // 原值照留（不静默吞），但不把 `state=` 这种键名当界面文字。
        return '<li><b>' + esc(String(r.label || r.id)) + '</b><span>' + esc('档位名（原样 ' + String(r.state) + '）') + '</span></li>';
      }).join('') + '</ul>');
    }

    const more = total > rows.length ? total - rows.length : 0;
    if (more) html += '<p class="wj-hint">还有 ' + esc(String(more)) + ' 项没列（引擎按上限截断）。</p>';

    html += srcBlock(s, esc, sec);
    html += pursueBlock(s, esc, sec);
    html += bargainBlock(s, esc, sec, place);
    html += healBlock(s, esc, sec, who);
    html += successionBlock(s, esc, sec, who);
    html += beastBlock(s, esc, sec, who);
    html += disguiseBlock(s, esc, sec, who);
    html += probeBlock(s, esc, sec, who);
    html += assembleBlock(s, esc, sec, who);
    html += preflightBlock(s, esc, sec, who);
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
        + ' —— 这不是没人盯着你，是这项功能暂不可用。</p>');
    }
    let r = null;
    try { r = WA.pursuitChain.read(); } catch (e) { r = null; }
    if (!r || r.ok !== true) {
      const why = r && (r.reason || r.refusal) ? String(r.reason || r.refusal) : 'no-return';
      return sec(TITLE, '<p class="wj-hint">追查链读取失败（' + esc(why)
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
        out += '<p class="wj-hint">链「' + esc(chain) + '」读取失败（'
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
        + ' —— 这不是「没人肯跟你讲价」，是这项功能暂不可用。</p>');
    }
    let r = null;
    try { r = WA.bargainSession.read(); } catch (e) { r = null; }
    if (!r || r.ok !== true) {
      const why = r && (r.reason || r.refusal) ? String(r.reason || r.refusal) : 'no-return';
      return sec(TITLE, '<p class="wj-hint">谈价的场子读取失败（' + esc(why)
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
          : ('摊板读取失败（' + esc(why) + '）—— 这是读不出，不是没人卖。')) + '</p>';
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
  const SUCC_SHOW = 4;
  // 争的「凭什么」：引擎只给码（will / rank / present / order），没导出中文映射 ——
  //   这张表是**本页的文案**，不是判据。遇到表外的新码就原样显示码，绝不猜。
  const CONTEST_WHY = { will: '按遗嘱', rank: '按排行', present: '按在场', order: '按先后次序' };
  const SUCC_STATE = { settled: '已落定（只有一个继承人，五栏全给了他）',
    contested: '有争（不止一个继承人，逐栏按遗嘱 → 排行 → 在场 → 次序裁定）',
    orphaned: '无人承接（没有继承人，五栏整体进了彼方）' };
  /**
   * 分家（OPV37-10）—— 继承账在玩家面上的**唯一入口**。
   *
   * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
   *   `engines/inheritance-event.js`（EXV37-02）有 `onDeath()` / `claim()` / `read()` /
   *   `view()`，`view()` 的注释就写着「给玩家面『分家』用」；
   *   但 `ui/` 里对 `inheritanceEvent` 的引用**一处都没有**（只有 `ui/panel.js` 那句
   *   模块名标签表，不是读口）。于是「你爹走了，留下五栏东西」这件事，引擎记了、
   *   玩家一个字都看不见 —— 看见了也没地方认领。这正是 OPV 这一线要治的可见面缺口。
   *
   * ── 落点为什么不接 dynastic-lineage（计划稿写错，按铁律 7 现场改）──────────
   *   计划稿写的是「接 dynastic-lineage + EXV37-02」。现场核对：`dynasticLineage`
   *   只导出 `bindLineage` / `conveneSuccession` / `claimPrivilege` / `reset` /
   *   `getSettings` —— **一个读口都没有**，页面读它只能读到 undefined；
   *   而 `inheritance-event.js` 的头注第 26 行明写「**不写血脉拓扑**：dynastic-lineage
   *   的父子关系一个字都不动（那台是结构账，本台是事件账）」。
   *   两台按设计互不写对方账，硬接就是给「谁是谁家的人」立第二个真源。
   *   故本块的真源只有 `inheritanceEvent`，读 `view()`（全量）与 `read()`（争的明细）。
   *
   * ── 三条口径（每条都能被专锁咬住）──────────────────────────────────
   *   ① 栏名与栏序**只认引擎给的那一份**（`view().columns` / `view().labels`）：
   *      本页不写死五栏 —— 引擎改栏而页面还按旧的列，就是让玩家领着不存在的栏。
   *   ② 「凭什么归他」只在 `read()` 上（`view()` 只给 `contest` 条数）：
   *      要念就得读那一单，且**候选名单与理由都原样念**（`among` / `why`）。
   *   ③ 按钮只在「这一栏落在我名下」时摆（`awards[k] === who`）：
   *      别人名下的栏，`claim()` 必被 `already-awarded` 拒收 —— 摆一个必然失败的
   *      按钮比不摆更伤（与 `pursueBlock` 对 `netted` 同规）。
   *
   * ── 零写 ────────────────────────────────────────────────────────────
   *   本块只调 `view()` / `read()`，两个都是纯读。真正的写在 `ui/journal.js`
   *   的 `do-claim` 分支里（与 do-action / do-heal 同规）。
   */
  function successionBlock(s, esc, sec, who) {
    const TITLE = '分家';
    // 缺席即点名（与整页同规）：绝不说「你家里没出事」。
    if (!WA.inheritanceEvent || typeof WA.inheritanceEvent.view !== 'function') {
      return sec(TITLE, '<p class="wj-hint">继承账缺席（engines/inheritance-event.js 未装载）'
        + ' —— 这不是你家里没出事，是这项功能暂不可用。</p>');
    }
    let v = null;
    try { v = WA.inheritanceEvent.view(); } catch (e) { v = null; }
    if (!v || v.ok !== true) {
      const why = v && (v.reason || v.refusal) ? String(v.reason || v.refusal) : 'no-return';
      return sec(TITLE, '<p class="wj-hint">分家账读取失败（' + esc(why)
        + '）—— 这是读不出，不是没有家可分。</p>');
    }
    const rows = (Array.isArray(v.rows) ? v.rows : []).filter(function (x) { return x && x.id; });
    if (!rows.length) {
      return sec(TITLE, '<p class="wj-hint">此刻没有待分的家 —— 没有谁走了、留下没交代完的东西。</p>');
    }
    // ① 栏名与栏序只认引擎给的那一份。
    const cols = Array.isArray(v.columns) ? v.columns.slice() : [];
    const labels = v.labels && typeof v.labels === 'object' ? v.labels : {};
    const labelOf = function (k) { return String(labels[k] || k); };
    const list = rows.slice(0, SUCC_SHOW);
    let out = '<p class="wj-hint">待分的家 ' + esc(String(rows.length)) + ' 单'
      + (rows.length > list.length ? '（列最近 ' + esc(String(list.length)) + ' 单）' : '')
      + '。每一栏都写明「归谁、凭什么定的」—— 裁定是引擎做的'
      + '（遗嘱 → 排行 → 在场 → 先后次序），这一页只把它念出来。</p>';
    out += '<ul class="wj-list">' + list.map(function (r) {
      const id = String(r.id);
      const counts = r.counts && typeof r.counts === 'object' ? r.counts : {};
      const awards = r.awards && typeof r.awards === 'object' ? r.awards : {};
      const heirs = Array.isArray(r.heirs) ? r.heirs.filter(Boolean) : [];
      const st = String(r.state || '');
      // ② 争的明细只在 read() 上 —— 要念「凭什么」就得读那一单（纯读）。
      let one = null;
      try { one = WA.inheritanceEvent.read({ id: id }); } catch (e) { one = null; }
      const contest = one && one.ok === true && Array.isArray(one.contest) ? one.contest : [];
      const rawCols = one && one.ok === true && one.columns && typeof one.columns === 'object' ? one.columns : null;
      const byColumn = {};
      contest.forEach(function (c) { if (c && c.column) byColumn[String(c.column)] = c; });
      const lines = cols.map(function (k) {
        const n = Number(counts[k] || 0);
        const award = awards[k] == null ? '' : String(awards[k]);
        const head = '· ' + esc(labelOf(k)) + '：';
        if (!n) return head + '这一栏本来就没东西';
        const raw = rawCols && Array.isArray(rawCols[k]) ? rawCols[k] : [];
        const names = raw.slice(0, 3).map(function (x) {
          if (typeof x === 'string') return x;
          if (x && typeof x === 'object') return String(x.name || x.label || x.id || '');
          return '';
        }).filter(Boolean);
        const what = names.length
          ? '（' + esc(names.join('、')) + (raw.length > names.length ? esc(' 等 ' + String(raw.length) + ' 件') : '') + '）'
          : '';
        if (award) {
          const c = byColumn[k];
          const howTo = c
            ? '，候选 ' + esc(Array.isArray(c.among) ? c.among.map(String).join(' / ') : '?')
              + '，' + esc(CONTEST_WHY[c.why] || String(c.why || '?'))
            : '';
          // ③ 只有「这一栏落在我名下」才摆按钮。
          const mine = !!(who && award === who);
          const btn = mine
            ? ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-claim"'
              + ' data-id="' + esc(id) + '" data-heir="' + esc(award) + '" data-column="' + esc(k) + '"'
              + ' aria-label="' + esc('认下「' + labelOf(k) + '」') + '">认下</button>'
            : '';
          return head + what + ' 归 ' + esc(award) + (award === who ? '（你）' : '')
            + howTo + btn + (mine ? '' : esc('（不在你名下，这一栏不接你的领）'));
        }
        // 没人认领的栏：只有我确实在继承人名单里、这一栏又有东西时才摆按钮。
        const btn = (who && heirs.indexOf(who) >= 0)
          ? ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-claim"'
            + ' data-id="' + esc(id) + '" data-heir="' + esc(who) + '" data-column="' + esc(k) + '"'
            + ' aria-label="' + esc('领「' + labelOf(k) + '」') + '">领</button>'
          : '';
        return head + what + ' 还没人认领'
          + (btn || esc('（你不在继承人名单里）'));
      });
      return '<li><b>' + esc(String(r.who || '（不知道是谁）') + ' 留下的') + '</b>'
        + '<span>' + esc(String(SUCC_STATE[st] || ('状态：' + st))
          + (r.at ? ' · 记于 ' + String(r.at) : '')
          + (Number(r.contest || 0) ? ' · 记了 ' + String(r.contest) + ' 处争' : '')) + '</span>'
        + '<span>' + lines.join('<br>') + '</span>'
        + (r.pool
          ? '<span>' + esc('五栏整体落在「' + String(r.pool) + '」—— 没人接的家，东西不是没了，是进了彼方。') + '</span>'
          : '')
        + '</li>';
    }).join('') + '</ul>';
    return sec(TITLE, out);
  }
  const BEAST_SHOW = 5;
  // 反噬形态的中文：引擎给码（bite / flee / freeze），这张表是**本页的文案**。
  const BACKLASH_LABEL = { bite: '咬人', flee: '逃走', freeze: '僵着' };
  /**
   * 差遣与兽契（OPV37-11）—— 兽令在玩家面上的唯一入口。
   *
   * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
   *   `engines/beast-will.js`（EXV37-03）有 `order()` 这个写口与 `view()` 读口，
   *   `view()` 的注释也写着「给玩家面『差遣』用」；
   *   但 `ui/` 里对 `beastWill` / `beastBond` 的引用**一处都没有**。
   *   于是「你身边那头狼听不听你的」这件事：引擎每次下令都算出来了，
   *   玩家却一次都下不了令，也看不见上一次是听、是不听、还是听岔了。
   *
   * ── 三条口径（每条都能被专锁咬住）──────────────────────────────────
   *   ① 三档判决**各有各的话，一句都不共用**：
   *      obey「照做了」/ refuse「不听：<它给的原文>（反噬形态）」/
   *      misread「听错了：它以为是「<actual>」（为什么）」——
   *      「不听」与「听错了」混成一句，玩家就没法判断是该哄还是该改口令。
   *   ② 阈值只认引擎给的 `view().obeyAt` / `view().refuseBelow`：
   *      本页不写死 60 / 20 —— 引擎调线而页面还念旧线，就是让玩家按错的线猜它。
   *   ③ 兽契账里查不到这一头 ⇒ **不出按钮**，并当面说「不替你现编一个忠诚」：
   *      `order()` 在没有 loyalty 时会回查 `beastBond.read()`，查不到就报 missing。
   *      页面先摆按钮再让玩家吃 missing，是把引擎的诚实变成一次白点。
   *
   * ── 零写 ────────────────────────────────────────────────────────────
   *   本块只调 `view()` / `read()`，两个都是纯读。真正的写在 `ui/journal.js`
   *   的 `do-order` 分支里（与 do-action / do-claim 同规）。
   */
  function beastBlock(s, esc, sec, who) {
    const TITLE = '差遣与兽契';
    if (!WA.beastWill || typeof WA.beastWill.view !== 'function') {
      return sec(TITLE, '<p class="wj-hint">兽契听取缺席（engines/beast-will.js 未装载）'
        + ' —— 这不是你身边没有兽，是这项功能暂不可用。</p>');
    }
    let v = null;
    try { v = WA.beastWill.view(); } catch (e) { v = null; }
    if (!v || v.ok !== true) {
      const why = v && (v.reason || v.refusal) ? String(v.reason || v.refusal) : 'no-return';
      return sec(TITLE, '<p class="wj-hint">兽契账读取失败（' + esc(why)
        + '）—— 这是读不出，不是没有兽听你的。</p>');
    }
    const rows = (Array.isArray(v.rows) ? v.rows : []).filter(function (x) { return x && x.beast; });
    // ② 阈值只认引擎给的。
    const obeyAt = Number(v.obeyAt), refuseBelow = Number(v.refuseBelow);
    const hasLine = isFinite(obeyAt) && isFinite(refuseBelow);
    const ruleLine = hasLine
      ? '。判法是「忠诚 − 饥饿 − 恐惧」：≥ ' + String(obeyAt) + ' 听令，< ' + String(refuseBelow)
        + ' 不听，中间那一段会听错 —— 这三条线是引擎给的，不是这一页定的。'
      : '。判法由引擎定，这一页不复述。';
    if (!rows.length) {
      return sec(TITLE, '<p class="wj-hint">下过令的兽 0 头 —— 这一页只报下过令的兽，'
        + '没下过令的不在册（不是你没有兽）。</p>');
    }
    const list = rows.slice(0, BEAST_SHOW);
    let out = '<p class="wj-hint">下过令的兽 ' + esc(String(rows.length)) + ' 头'
      + (rows.length > list.length ? '（列最近 ' + esc(String(list.length)) + ' 头）' : '')
      + ruleLine + '</p>';
    out += '<ul class="wj-list">' + list.map(function (r) {
      const beast = String(r.beast);
      // ③ 兽契账里查不到这一头 → 差遣不了。
      let bond = null;
      try {
        bond = (WA.beastBond && typeof WA.beastBond.read === 'function') ? WA.beastBond.read(beast) : null;
      } catch (e) { bond = null; }
      const bondOk = !!(bond && bond.ok === true);
      // `view()` 只给最近一次的公共面（verdict / score / cmd / actual / why）——
      //   **不含 backlash**。而「不听」还得分是咬人 / 逃走 / 僵着（玩家据此决定
      //   是喂它还是别靠近），故要单独 read 这一头，拿 last 上的反噬形态。
      let lastRow = null;
      try {
        const rr = WA.beastWill.read({ beast: beast });
        if (rr && rr.ok === true) lastRow = rr.last || null;
      } catch (e) { lastRow = null; }
      const backlash = (lastRow && lastRow.backlash)
        ? String(lastRow.backlash) : (r.backlash ? String(r.backlash) : '');
      const bondLine = bondOk
        ? '忠诚 ' + String(Math.round(Number(bond.loyalty))) + '（' + String(bond.band || '?') + '）'
          + (bond.starving ? ' · 饿着，已在噬主边上' : '')
        : '兽契账里查不到这一头（' + String((bond && (bond.reason || bond.refusal)) || 'beast-bond 未装载')
          + '）—— 不替你现编一个忠诚，所以这一头暂时差遣不了';
      // ① 三档判决各有各的话，一句都不共用。
      const verdict = String(r.verdict || '');
      const why = r.why ? String(r.why) : '';
      const score = (r.score == null) ? '?' : String(r.score);
      let verdictLine;
      if (verdict === 'obey') {
        verdictLine = '上一次：照做了（判 ' + score + '）' + (why && why !== '照做了' ? '：' + why : '');
      } else if (verdict === 'refuse') {
        verdictLine = '上一次：不听（判 ' + score + '）：' + (why || '它没给理由')
          + (backlash ? ' —— ' + (BACKLASH_LABEL[backlash] || backlash) : '');
      } else if (verdict === 'misread') {
        verdictLine = '上一次：听错了（判 ' + score + '）：它以为是「'
          + String(r.actual == null ? '?' : r.actual) + '」' + (why ? '，' + why : '');
      } else {
        verdictLine = '上一次：还没判过（引擎没给 verdict）';
      }
      const last = r.cmd
        ? ' · 令是「' + String(r.cmd) + '」，一共下过 ' + String(Number(r.count) || 0) + ' 次'
        : '';
      const btn = bondOk
        ? ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-order"'
          + ' data-beast="' + esc(beast) + '"'
          + ' aria-label="' + esc('差遣「' + beast + '」') + '">差遣</button>'
        : '';
      return '<li><b>' + esc(beast) + '</b>'
        + '<span>' + esc(bondLine) + '</span>'
        + '<span>' + esc(verdictLine + last) + '</span>'
        + (bondOk
          ? '<span><input class="wj-input" type="text" data-wb-cmd="' + esc(beast) + '"'
            + ' placeholder="' + esc('要对「' + beast + '」下什么令？') + '"'
            + ' aria-label="' + esc('给「' + beast + '」的令') + '">' + btn + '</span>'
          : '')
        + '</li>';
    }).join('') + '</ul>';
    out += '<p class="wj-hint">点了「差遣」才真下 —— 听不听、听没听岔，'
      + '由它的忠诚与此刻的饥饿 / 恐惧决定，不是按钮说了算。</p>';
    return sec(TITLE, out);
  }
  /**
   * 改自己的样子（v2.651.0 · OPV38-02）。
   *   它治的缺口：`masks`（假面·口径 vs 露馅）与 `attire-state`（衣着状态）能把玩家
   *   此刻穿什么、遮什么算得一清二楚，**但玩家一辈子碰不到那把写钥匙** ——
   *   看得见改不了，在这一族上就是「做不了」。
   *
   *   三条边界（与 page() 的五条硬契约同规）：
   *   ① 本页零写：按钮只带 data，写发生在 ui/journal.js 的点击回调里。
   *   ② 校验不复制：口径 ≠ 露馅、换装理由必须解释得了它改的键 —— 这些都在 owner
   *      里判；这里只把输入原样递过去，拒收码原样回显（复制一份校验就是第二处真源）。
   *   ③ 不假装广播：改完「让别人重新认我」需要事件总线，本版没做；回执里
   *      `rebroadcast:'pending'` 如实带出来，页面也照它说。
   */
  function disguiseBlock(s, esc, sec, who) {
    const TITLE = '改自己的样子';
    if (!WA.disguiseWrite || typeof WA.disguiseWrite.setMask !== 'function') {
      return sec(TITLE, '<p class="wj-hint">易容写入操作缺席（engines/disguise-write.js 未装载）'
        + ' —— 这不是「你不用易容」，是这项功能暂不可用。</p>');
    }
    const me = String(who || '你');
    let v = null;
    try { v = WA.disguiseWrite.view(me); } catch (e) { v = null; }
    const now = (v && v.ok === true && v.text) ? String(v.text) : '读取失败（不是没面具、不是没衣着）';
    let out = '<p class="wj-hint">此刻：' + esc(now)
      + '。写入操作的校验 / 裁剪 / 拒绝原因都在 owner（masks · attire-state）里，这一页只递钥匙。</p>';
    out += '<ul class="wj-list">'
      + '<li><b>戴上一张脸</b>'
      + '<span>口径是演给人看的，露馅是藏不住的；两者相同会被拒收。</span><span>'
      + '<input class="wj-input" type="text" data-wd-field="face" data-wd-who="' + esc(me) + '"'
      + ' placeholder="' + esc('口径：别人看到的') + '" aria-label="面具口径">'
      + '<input class="wj-input" type="text" data-wd-field="tell" data-wd-who="' + esc(me) + '"'
      + ' placeholder="' + esc('露馅：藏不住的') + '" aria-label="面具露馅">'
      + ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-mask"'
      + ' data-who="' + esc(me) + '" aria-label="戴上这张脸">戴上面具</button>'
      + '</span></li>'
      + '<li><b>卸下这张脸</b>'
      + '<span>被揭穿之后必须显式撤销 —— 不留静默生效的旧口径。</span><span>'
      + ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-drop-mask"'
      + ' data-who="' + esc(me) + '" aria-label="卸下面具">卸下面具</button>'
      + '</span></li>'
      + '<li><b>淋了一场雨</b>'
      + '<span>只改「整洁度」，理由只写「环境」—— 这两样都对不上时引擎会拒收，改不到别的键。</span><span>'
      + ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-attire"'
      + ' data-who="' + esc(me) + '" aria-label="淋雨：衣服脏了">淋雨</button>'
      + '</span></li></ul>';
    out += '<p class="wj-hint">改完「别人重新认你」要靠事件总线广播 —— 本版没做这一步，'
      + '写入操作回执里如实写着 rebroadcast=pending。</p>';
    return sec(TITLE, out);
  }
/**
   * 预演 · 先试算再落子（v2.651.0 · OPV38-10 / OPV38-11）。
   *   它治的缺口：这张桌上能点「去做」，但点之前**问不出会发生什么**
   *   —— `actPreflight.preflight(id)` 在沙箱里真跑一次准入，把八本账的 from→to
   *   和「花多少体力」一起摆出来；「就按这个来」把这份方案登记进计划账（幂等）。
   *
   *   三条边界（与 disguiseBlock / assembleBlock 同规）：
   *   ① 本页零写：按钮只带 data，写发生在 ui/journal.js 的点击分派里。
   *   ② **预演脏了要当场念**：`untouched === false` 时这个块自己变红并说清原因 ——
   *      脏读混在正常读数里，比预演失败更坏。
   *   ③ **「就按这个来」不是「点了就生效」**：它只登记方案（setupCommit），
   *      改世界的事不由这个按钮做；文案里写死这句，免得玩家以为按了就已经落地。
   */
  function preflightBlock(s, esc, sec, who) {
    const TITLE = '预演 · 先试算再落子';
    if (!WA.actPreflight || typeof WA.actPreflight.preflight !== 'function') {
      return sec(TITLE, '<p class="wj-hint">预演口缺席（engines/act-preflight.js 未装载）'
        + ' —— 这不是「没什么可试算」，是这项功能暂不可用。</p>');
    }
    const me = String(who || '你');
    let cand = null;
    try { cand = WA.actPreflight.candidates(6); } catch (e) { cand = null; }
    let v = null;
    try { v = WA.actPreflight.view(); } catch (e) { v = null; }
    let out = '<p class="wj-hint">' + esc((cand && cand.text) ? String(cand.text) : '这一面没给可试算清单') + '</p>';
    const rows = (cand && Array.isArray(cand.rows)) ? cand.rows : [];
    if (rows.length) {
      out += '<ul class="wj-list">' + rows.map(function (r) {
        const label = (r.person ? String(r.person) + '：' : '') + String(r.kind || r.id || '');
        return '<li><b>' + esc(label) + '</b>'
          + (r.place ? '<span>' + esc(String(r.place)) + '</span>' : '')
          + ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-preflight"'
          + ' data-act="' + esc(String(r.id || '')) + '" data-who="' + esc(me) + '"'
          + ' aria-label="' + esc('试算：' + label) + '">试算这一下</button></li>';
      }).join('') + '</ul>';
    }
    if (v && v.last) {
      const L = v.last;
      out += '<p class="wj-hint"><b>' + esc(String(L.text || '')) + '</b></p>';
      const acc = Array.isArray(L.accounts) ? L.accounts : [];
      if (acc.length) {
        out += '<ul class="wj-list">' + acc.map(function (a) {
          const from = (a.from === null || a.from === undefined) ? '（无）' : String(a.from);
          const to = (a.to === null || a.to === undefined) ? '（无）' : String(a.to);
          return '<li><b>' + esc(String(a.cn || a.key || '')) + '</b>'
            + '<span>' + esc(from + ' → ' + to) + '</span></li>';
        }).join('') + '</ul>';
      }
      // ② 预演脏了必须当场念出来，不许混在正常读数里。
      if (L.untouched === false) {
        out += '<p class="wj-hint wj-hint-hot">⚠ 这次预演**碰了真世界**（untouched = false）：'
          + '上面这些读数不可信，先查「预演里为什么写进了真世界」。</p>';
      }
      if (L.spends && L.spends.length) {
        out += '<ul class="wj-list">' + L.spends.map(function (x) {
          return '<li><b>' + esc(String(x.what || '')) + '</b><span>'
            + esc(String(x.from) + ' → ' + String(x.to) + '（' + String(x.delta) + ' ' + String(x.unit || '') + '）')
            + '</span></li>';
        }).join('') + '</ul>';
      }
      out += '<p class="wj-hint">'
        + '<button type="button" class="wj-btn wj-btn-sm" data-wj="do-setup-commit"'
        + ' data-who="' + esc(me) + '" aria-label="就按这个来">就按这个来</button>'
        + '<em> 只登记这份方案（重复不叠加，重复点不会叠加）；改世界的事不由这个按钮做。</em></p>';
    }
    if (!(v && v.last) && v && v.text) {
      // 还没预演过也要说一句：空着会让玩家以为「这个功能坏了」。
      out += '<p class="wj-hint">' + esc(String(v.text)) + '</p>';
    }
    const unk = (v && v.last && Array.isArray(v.last.unknown)) ? v.last.unknown : [];
    if (unk.length) {
      out += '<p class="wj-hint">这一版**不会**告诉你的事：' + esc(unk.slice(0, 3).join(' / ')) + '</p>';
    }
    return sec(TITLE, out);
  }

/**
   * 聚散 · 征用（v2.651.0 · OPV38-08，接 EXV38-09 assemble-write）。
   *   它治的缺口：`mob-stampede.setCrowdDensity` / `quellMob` 与
   *   `envCapacity.withdraw` 在引擎里都能调，ui/ 引用数为 0 —— 玩家不能聚众、不能疏散、
   *   不能征用一处场所的物资。
   *   三条边界（与 disguiseBlock / probeBlock 同规）：
   *   ① 本页零写：写全在 ui/journal.js 的点击分派；
   *   ② 截断不瞒：超过场地服务位上限时，回执带着 capped 与 cap，分派照念；
   *   ③ 不猜增量：疏散必须给**目标人数**（「散一半」在不同场地是不同的数）。
   */
  function assembleBlock(s, esc, sec, who) {
    const TITLE = '聚散 · 征用';
    if (!WA.assembleWrite || typeof WA.assembleWrite.assemble !== 'function') {
      return sec(TITLE, '<p class="wj-hint">聚散写入操作缺席（engines/assemble-write.js 未装载）'
        + ' —— 这不是「没人可聚」，是这项功能暂不可用。</p>');
    }
    const me = String(who || '你');
    let v = null;
    try { v = WA.assembleWrite.view(); } catch (e) { v = null; }
    if (!v || v.wired === false || v.wired && v.wired.crowd === false) {
      const why = (v && v.text) ? String(v.text) : '这一面暂时没有给出状态说明';
      return sec(TITLE, '<p class="wj-hint">' + esc(why) + '</p>');
    }
    if (v.enabled === false) {
      return sec(TITLE, '<p class="wj-hint">聚散/征用这一层在设置里被关掉了'
        + ' —— 关掉不等于没人可聚，只是不再落人数。</p>');
    }
    let out = '<p class="wj-hint">人数记在 mob-stampede 的现场账上；超过这地方的服务位上限会被截断，'
      + '回执会明说「只来了多少」。</p>';
    out += '<ul class="wj-list">'
      + '<li><b>叫人来</b><span>往一处地方加人（不是「全体集合」—— 得点名去哪儿）。</span><span>'
      + '<input class="wj-input" type="text" data-wd-field="aplace" data-wd-who="' + esc(me) + '" placeholder="' + esc('去哪儿（地名）') + '" aria-label="聚众地点">'
      + '<input class="wj-input" type="text" data-wd-field="aadd" data-wd-who="' + esc(me) + '" placeholder="' + esc('来多少人') + '" aria-label="聚众人数">'
      + ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-assemble" data-who="' + esc(me) + '" aria-label="聚众">叫人来</button>'
      + '</span></li>'
      + '<li><b>把人散了</b><span>给**目标人数**（散到多少），不猜「散一半」。</span><span>'
      + '<input class="wj-input" type="text" data-wd-field="dplace" data-wd-who="' + esc(me) + '" placeholder="' + esc('哪儿（地名）') + '" aria-label="疏散地点">'
      + '<input class="wj-input" type="text" data-wd-field="dto" data-wd-who="' + esc(me) + '" placeholder="' + esc('散到多少人') + '" aria-label="疏散后人数">'
      + '<input class="wj-input" type="text" data-wd-field="dquell" data-wd-who="' + esc(me) + '" placeholder="' + esc('写「压」则同时压下骚动') + '" aria-label="是否压下骚动">'
      + ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-disperse" data-who="' + esc(me) + '" aria-label="疏散">把人散了</button>'
      + '</span></li>'
      + '<li><b>征用</b><span>征走一处场所的物资 —— 存量与压力由 environmental-capacity 记账。</span><span>'
      + '<input class="wj-input" type="text" data-wd-field="rres" data-wd-who="' + esc(me) + '" placeholder="' + esc('征什么（资源 id）') + '" aria-label="征用资源">'
      + '<input class="wj-input" type="text" data-wd-field="ramt" data-wd-who="' + esc(me) + '" placeholder="' + esc('征多少') + '" aria-label="征用数量">'
      + ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-requisition" data-who="' + esc(me) + '" aria-label="征用">征用</button>'
      + '</span></li></ul>';
    out += '<p class="wj-hint">写入操作回执里 capped / cap 一起回 —— 玩家才知道「来的不是全部」，而不是以为人没传到。</p>';
    return sec(TITLE, out);
  }

/**
   * 打听·辟谣（v2.651.0 · OPV38-05）。
   *   它治的缺口：`hearsay-ledger` 能记版本、能按人读、能对质，**但玩家不能主动打听，
   *   也不能当众否认**（ui/ 对 `hearsayLedger.version` 的引用数为 0）。于是「去问问老王」
   *   与「当众说这是瞎传」这两件最日常的事，在这张桌上不存在。
   *
   *   三条边界：
   *   ① 本页零写：按钮只带 data，写发生在 ui/journal.js 的点击分派里。
   *   ② 不复制校验/写规则：全部走 `probeWrite.probe/deny`（它再转给 owner 的 version()）。
   *   ③ 打探不到就说打探不到：`target-unheard` 是引擎的拒收码，页面照念，
   *      绝不在界面上编一段「你打听到了」。
   */
  function probeBlock(s, esc, sec, who) {
    const TITLE = '打听 · 辟谣';
    if (!WA.probeWrite || typeof WA.probeWrite.probe !== 'function') {
      return sec(TITLE, '<p class="wj-hint">打探写入操作缺席（engines/probe-write.js 未装载）'
        + ' —— 这不是「没人可问」，是这项功能暂不可用。</p>');
    }
    const me = String(who || '你');
    let v = null;
    try { v = WA.probeWrite.view(); } catch (e) { v = null; }
    if (!v || v.wired === false) {
      const why = (v && v.text) ? String(v.text) : '这一面暂时没有给出状态说明';
      return sec(TITLE, '<p class="wj-hint">' + esc(why) + '</p>');
    }
    if (v.enabled === false) {
      return sec(TITLE, '<p class="wj-hint">打探/辟谣这一层在设置里被关掉了'
        + ' —— 关掉不等于没人可问，只是不再落传闻。</p>');
    }
    let out = '<p class="wj-hint">传闻只会从「有人真的听说过」那里打听来；'
      + '打听不到就是打听不到，页面不会替你补一段。</p>';
    out += '<ul class="wj-list">'
      + '<li><b>去问一个人</b>'
      + '<span>问他知道的那件事 —— 他若没听说过，会如实回「他也没听过」。</span><span>'
      + '<input class="wj-input" type="text" data-wd-field="ptarget" data-wd-who="' + esc(me) + '"'
      + ' placeholder="' + esc('问谁（人名）') + '" aria-label="打听对象">'
      + '<input class="wj-input" type="text" data-wd-field="pevent" data-wd-who="' + esc(me) + '"'
      + ' placeholder="' + esc('问哪件事') + '" aria-label="打听哪件事">'
      + ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-probe"'
      + ' data-who="' + esc(me) + '" aria-label="去打听">去打听</button>'
      + '</span></li>'
      + '<li><b>当众否认</b>'
      + '<span>落一条你自己的否认，并逐人广播 —— 名单用中文逗号或空格分开。</span><span>'
      + '<input class="wj-input" type="text" data-wd-field="devent" data-wd-who="' + esc(me) + '"'
      + ' placeholder="' + esc('否认哪件事') + '" aria-label="否认哪件事">'
      + '<input class="wj-input" type="text" data-wd-field="dtext" data-wd-who="' + esc(me) + '"'
      + ' placeholder="' + esc('怎么说（一句）') + '" aria-label="否认的话">'
      + '<input class="wj-input" type="text" data-wd-field="daudience" data-wd-who="' + esc(me) + '"'
      + ' placeholder="' + esc('说给谁听（可空）') + '" aria-label="广播名单">'
      + ' <button type="button" class="wj-btn wj-btn-sm" data-wj="do-deny"'
      + ' data-who="' + esc(me) + '" aria-label="当众否认">当众否认</button>'
      + '</span></li></ul>';
    out += '<p class="wj-hint">写入操作回执里的 rebroadcast=pending 是本页的原话：'
      + '别人暂时还当你没打听过 / 没否认过，传开要靠事件总线（本版没做那一步）。</p>';
    return sec(TITLE, out);
  }

  WA.playerActionPage = { VERSION: '2.649.0', page: page };
})();
