/**
 * WorldAxis ui/pages/player-todo-page.js — 玩家待办面（v2.627.0，R312）
 *
 * ── 它治什么（现场量法）────────────────────────────────────────────
 *   `core/unified-pending.js` 是全仓统一待办中心：七台引擎各出一个 `pending()` 口
 *   （storyChoice / commission / investigation / aftermath / operations / farfield /
 *   diplomacy），聚合成一份 `{state, hands, skipped, faults, total, items[]}`。
 *   它的设计纪律写得很清楚（第 6–20 行）：三态可分辨、三张名单无论什么态都全量给出、
 *   缺席必须点名而不是静默归零。
 *   **但 `ui/` 下搜「待办」零命中** —— 这份聚合器只有两个消费者：
 *   `engines/pending-recon.js`（两账对读器）与 `ui/panel.js` 的开发者面按钮。
 *   玩家面一次都够不到。于是「世界有七件事等你决策」与「世界什么也没发生」
 *   在玩家眼里长得一模一样。
 *   这与 R310（身家页）、R311（行动页）是同一型缺口：引擎建好了、开发者面能看、
 *   玩家面零入口。
 *
 * ── 本页只做一件事：把「世界在等你什么」摆出来，并如实说清哪条路通不通 ──
 *   读：`WA.unifiedPending.collect()`（纯读，零世界写、零落盘）
 *   指路：每条待办的 owner 引擎的写口叫什么，逐条点名（ENTRY 表）
 *   不指路的地方，**当场说「没有」**：本页不给「去做」按钮。
 *
 * ── 为什么这一版不给写口（这是本轮最要紧的一条边界，不是偷懒）────────────
 *   七源的写口形态互不相同，参数各要各的：
 *     · `storyChoice.confirm(id, option)` —— option 必须是**选项 label 之一**
 *       （engines/story-choice.js:167 用 `rec.options.filter(o => o.label === opt)` 匹配，
 *        传 index 或 id 都会 `bad-value`）；
 *     · `commission.advance/settle(id, …)` —— 还要看当前阶段；
 *     · `investigation.reveal(id, …)` / `aftermath.repair(id, …)`；
 *     · `operations.disburse/settle/handover(id, …)`；
 *     · `farfield.deliver(id, …)`；
 *     · `diplomacy.reply(id, …)` —— 提案有 proposed/countered 两态，回法不同。
 *   把这七种语义压成一个「处理」按钮，等于**替玩家猜他选了哪个选项、拨了多少钱、
 *   同不同意哪条条款**。那不是接线，那是伪造决策。
 *   所以本页的交付边界是：**看见 + 指路**，写口留给后续各引擎自己的表单页
 *   （每台引擎一张，参数按各自真源给）。这一点写进 ITERATION_LOG 的如实边界。
 *
 * ── 五条硬契约（与 player-assets-page / player-action-page 同规）─────────
 *   ① 渲染零写世界：page() 只调 collect()（纯读）。本页**没有任何 data-wj 写控件**。
 *   ② 缺席即报缺口：unifiedPending 不在场 ⇒ 显式写 core/unified-pending.js 的名字，
 *      绝不渲染成「暂无待办」。「没装载」与「真没事」必须长得不一样。
 *   ③ esc/sec/empty 由 ui/journal.js 注入，不自带兜底（转义单一真源）。
 *   ④ 不猜语义：urgency 只认引擎给的三档，集合外原样回显（不吞、不翻译）；
 *      模组名不认识就显 module 原名，不编中文名。
 *   ⑤ 字面形态 `WA.unifiedPending.collect()` —— module-cycle-gate 的读面只认字面。
 *
 * ── 三态为什么必须分得开（照抄引擎自己的口径，不另立一套）───────────────
 *   engine 的判法：faults 非空 ⇒ 'fault'；否则 list 非空 ⇒ 'ok'；否则 'empty'。
 *   本页**不重算状态**，只透 `r.state`；若引擎给了个本页不认识的 state 值，
 *   原样显示出来（`state=<值>`）而不是硬归到三档里 —— 引擎日后加第四态时，
 *   这里要现形，不能被静默吞进 'ok'。
 *   名单同理：hands / skipped / faults **四条分支全部渲染**，不是只在 fault 时给。
 *   只报「共 0 项」而把「有 3 个模块没接上」吞掉，正是 unified-pending v2.298.0
 *   当场修掉的那个病 —— 本页不能把它在 UI 层重新长出来。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};

  // 七个数据源的中文名。只做**显示**映射；集合外的 module 原样回显原名。
  const MOD_LABEL = {
    storyChoice: '故事分支',
    commission: '委托履约',
    investigation: '线索调查',
    aftermath: '地点后果',
    operations: '运营项目',
    farfield: '远方在途',
    diplomacy: '外交提案',
    // v2.654.0（V40 OPV40-09）：线的到期由 core/unified-pending.js 的第 8 条探针合流进来。
    //   它**只读**（真读口是 engines/thread-deadline.js），所以这里只有显示名，**不进 ENTRY** ——
    //   那张表是写入口点名表，往里塞一个只读源等于告诉玩家「这件事有个按钮」。
    threadDeadline: '线的到期'
  };
  // 每源的写口（**只点名，不代拨号**）。这里列出的每一个函数名都会被专锁
  // `tests/player-todo-v2627.js` 拿去核对「该引擎的导出面上真的存在这个函数」——
  // 哪天某个入口被改名/删掉，本页会立刻变成一句谎话，故必须两向钉住。
  const ENTRY = {
    storyChoice: { verb: '选择走向', fns: ['confirm'] },
    commission: { verb: '推进 / 结算 / 取消', fns: ['advance', 'settle', 'cancel'] },
    investigation: { verb: '深入 / 定案揭示', fns: ['investigate', 'reveal'] },
    aftermath: { verb: '查看 / 复访修复', fns: ['inspect', 'repair'] },
    operations: { verb: '拨款 / 结项 / 交接', fns: ['disburse', 'settle', 'handover'] },
    farfield: { verb: '送达 / 已闻', fns: ['deliver', 'heard'] },
    diplomacy: { verb: '答复 / 签署', fns: ['reply', 'sign'] }
  };
  const URG = {
    high: { order: 0, label: '要紧' },
    medium: { order: 1, label: '该办' },
    low: { order: 2, label: '不急' }
  };
  // 写口名 → 玩家能读的动作名。**只用于显示**：`ENTRY.fns` 里保留英文原名是给专锁
  // `tests/player-todo-v2627.js` 核对「该引擎导出面上真有这个函数」用的；
  // 上屏一律走这张表 —— 玩家不该在待办页读到 `advance()` 这种函数名。
  const FN_LABEL = {
    confirm: '选定走向', advance: '往下推一程', settle: '结算', cancel: '取消',
    investigate: '深入查', reveal: '定案揭示', inspect: '查看', repair: '复访修复',
    disburse: '拨款', handover: '交接', deliver: '送达', heard: '记为已闻',
    reply: '答复', sign: '签署'
  };
  // `core/unified-pending.js` 的原因码。absent ≠ no-entry 仍然是两回事，
  // 只是不再把英文码直接甩到玩家脸上。
  const WHY_LABEL = {
    absent: '模块没装载', 'no-entry': '缺写入口', error: '读的时候出错', threw: '读的时候抛错'
  };
  function fnName(fn) { return FN_LABEL[fn] || '一个入口'; }
  function modName(m) {
    const k = String(m == null ? '' : m);
    return MOD_LABEL[k] || k || '（未知来源）';
  }
  // 引擎给的 detail 里混着英文标识符（`WA.aftermath 不存在` / `缺 advance()/settle()`）。
  // 这里**只换字面，不动语义**：模块名翻成中文源名，函数名翻成动作名。
  function plainDetail(detail, mod) {
    let d = String(detail == null ? '' : detail);
    if (!d) return '';
    d = d.replace(/WA\.(\w+)/g, function (_s, k) { return MOD_LABEL[k] || modName(mod); });
    d = d.replace(/(\w+)\(\)/g, function (_s, fn) { return fnName(fn); });
    d = d.replace(/^缺 /, '少了 ');
    d = d.replace(/\babsent\b/g, '没装载');
    return d;
  }
  function page(s, ctx) {
    ctx = ctx || {};
    // ③ 注入契约：缺注入必须当场说缺了什么 —— 静默抛 TypeError 会让整页白屏，
    //   而白屏与「这一页没内容」在玩家眼里一样。
    if (typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<div class="wj-empty">待办这一页页面未能加载（esc / sec / empty 由 ui/journal.js 提供）'
        + ' —— 这是这项功能暂不可用，不是没有事要办。</div>';
    }
    const esc = ctx.esc, sec = ctx.sec, empty = ctx.empty;
    // ② 聚合器缺席 ⇒ 点名。绝不能渲染成「暂无待办」。
    if (!WA.unifiedPending || typeof WA.unifiedPending.collect !== 'function') {
      return empty('待办这一页缺席（core/unified-pending.js 未装载）—— 这不是世界上没有事等你，是这项功能暂不可用。');
    }
    // ① 纯读。抛错也不能被吞成「没事」：读面坏了要看得见。
    let r = null;
    try { r = WA.unifiedPending.collect(); } catch (e) {
      return empty('待办中心读取失败（' + esc(String((e && (e.message || e)) || 'unknown'))
        + '）—— 这是读不出来，不是没有事要办。');
    }
    if (!r || typeof r !== 'object') {
      return empty('待办中心没有返回值 —— 这是读不出来，不是没有事要办。');
    }
    const items = Array.isArray(r.items) ? r.items : [];
    const hands = Array.isArray(r.hands) ? r.hands : [];
    const skipped = Array.isArray(r.skipped) ? r.skipped : [];
    const faults = Array.isArray(r.faults) ? r.faults : [];
    const st = String(r.state == null ? '' : r.state);
    const known = st === 'ok' || st === 'empty' || st === 'fault';

    let html = '';
    // 状态横幅：三态各自一句话。fault 排在**最前面**（引擎的优先级也是 fault 优先），
    //   因为「有模块坏了」这件事不能被随后正常列表的观感盖过去。
    if (st === 'fault') {
      html += '<p class="wj-hint wj-hint-hot">待办读取有故障：'
        + esc(String(faults.length)) + ' 个模块报错。下面列出来的只是还能读到的部分，'
        + '不完整 —— 这不是「世界没事」，是读面坏了。</p>';
    } else if (st === 'empty') {
      html += '<p class="wj-hint">世界此刻没有待办：' + esc(String(hands.length))
        + ' 个模块都接通且正常读回，只是都没产出。</p>';
    } else if (st === 'ok') {
      html += '<p class="wj-hint">世界在等你 ' + esc(String(items.length)) + ' 件事'
        + (Number(r.highCount) > 0 ? '（其中要紧 ' + esc(String(r.highCount)) + ' 件）' : '') + '。</p>';
    } else {
      // ⑤ 本页不认识的 state：原值照留（引擎加第四态时必须现形），但不拿英文键名当界面文字。
      html += '<p class="wj-hint wj-hint-hot">待办中心给了一个本页不认识的状态（原样：'
        + esc(st || '空') + '），下面按原始字段照排。</p>';
    }

    // ── 主体：按来源分组，组内按 urgency 排序 ──
    //   `order` 必须在 if 外面声明：指路块（entryBlock）在 items 为空时也要工作
    //   —— 首版把它写在 `if (items.length)` 块里，空表分支当场 ReferenceError，
    //   而抛错发生在渲染中途 ⇒ 整页白屏（专锁 B 组现场咬出）。空表也要能指路。
    const order = [];
    const groups = {};
    if (items.length) {
      items.forEach(function (it) {
        if (!it || typeof it !== 'object') return;
        const m = String(it.module || '');
        if (!groups[m]) { groups[m] = []; order.push(m); }
        groups[m].push(it);
      });
      // 组序：引擎给的数组顺序就是源顺序（PROBES 顺序），照它排，不另立顺序。
      order.forEach(function (m) {
        const list = groups[m].slice().sort(function (a, b) {
          const oa = URG[a.urgency] ? URG[a.urgency].order : 3;
          const ob = URG[b.urgency] ? URG[b.urgency].order : 3;
          return oa - ob;
        });
        const rows = list.map(function (it) {
          const title = it.title ? String(it.title) : (it.id ? String(it.id) : '（无标题）');
          const sum = it.summary ? String(it.summary) : '';
          const u = URG[it.urgency];
          // 集合外的 urgency 照留原值（不吞、不猜成「不急」），但不把 `urgency=` 这种键名摆上屏。
          const tag = u ? u.label : ('要紧程度没标（原样 ' + String(it.urgency == null ? '空' : it.urgency) + '）');
          const id = it.id ? String(it.id) : '';
          return '<li><b>' + esc(title) + '</b>'
            + '<span>' + esc(tag) + (sum ? ' · ' + esc(sum) : '') + '</span>'
            + (id ? '<em>' + esc('编号 ' + id) + '</em>' : '') + '</li>';
        }).join('');
        // 窄屏（OPV40-17）：只有「线的到期」这一源挂线面标记（其余待办不是「线」，不抢同一套折行规则）。
        const cls = 'wj-list' + (m === 'threadDeadline' ? ' wa-line-surface' : '');
        html += sec(modName(m) + '（' + list.length + '）', '<ul class="' + cls + '">' + rows + '</ul>');
      });
      // 截断提示：引擎若按上限截过，total > items.length 要如实说。
      const total = Number(r.total || 0);
      if (total > items.length) {
        html += '<p class="wj-hint">还有 ' + esc(String(total - items.length)) + ' 项没列出（引擎按上限截断）。</p>';
      }
    }

    // ── 指路块：每源的写口在哪（只点名，不代拨号）──
    html += entryBlock(esc, sec, order.length ? order : hands);

    // ── 三张名单：无论什么态都全量给出 ──
    if (hands.length) {
      html += sec('现在能做（' + hands.length + '）', '<ul class="wj-list">' + hands.map(function (m) {
        return '<li><b>' + esc(modName(m)) + '</b></li>';
      }).join('') + '</ul>');
    }
    if (skipped.length) {
      html += sec('没接上（' + skipped.length + '）', '<ul class="wj-list">' + skipped.map(function (x) {
        const m = x && x.module;
        const why = x && x.reason ? String(x.reason) : '';
        // 原因码翻成人话；集合外的码照留原值（不吞），但不再把 `no-entry` 直接上屏。
        const whySay = WHY_LABEL[why] || (why ? '原因没标注（原样 ' + why + '）' : '原因没标注');
        const detail = plainDetail(x && x.detail, m);
        return '<li><b>' + esc(modName(m)) + '</b><span>' + esc(whySay) + (detail ? ' · ' + esc(detail) : '')
          + '</span></li>';
      }).join('') + '</ul>');
    }
    if (faults.length) {
      html += sec('读坏了（' + faults.length + '）', '<ul class="wj-list">' + faults.map(function (x) {
        const m = x && x.module;
        const msg = x && x.msg ? String(x.msg) : 'unknown';
        return '<li><b>' + esc(modName(m)) + '</b><span>' + esc(msg) + '</span></li>';
      }).join('') + '</ul>');
    }
    if (!known) html += '<p class="wj-hint">状态名本页不认识，不替它归类。</p>';
    html += planHistoryBlock(esc, sec);
    return html;
  }

  /**
   * 指路块。它只对**本页真的看见过的源**点名（`mods` 来自本次 collect 的 groups /
   * hands），不把 ENTRY 表整张铺出来 —— 否则「这一局根本没开外交」也会被念一句
   * 「外交的写口在哪」，等于把未启用的机制说成待办。
   */
  function entryBlock(esc, sec, mods) {
    const seen = [];
    (Array.isArray(mods) ? mods : []).forEach(function (m) {
      const k = String(m || '');
      if (!k || seen.indexOf(k) >= 0) return;
      seen.push(k);
    });
    const rows = [];
    seen.forEach(function (m) {
      const e = ENTRY[m];
      if (!e) return;   // 表里没有的源，宁可不指路，也不编一个入口
      const owner = WA[m];
      const alive = e.fns.filter(function (fn) {
        return owner && typeof owner[fn] === 'function';
      });
      const dead = e.fns.filter(function (fn) { return alive.indexOf(fn) < 0; });
      rows.push('<li><b>' + esc(modName(m)) + '</b><span>' + esc(e.verb) + '</span>'
        + '<em>' + esc(alive.length ? alive.map(fnName).join(' / ') : '（写入操作一个都不在）') + '</em>'
        + (dead.length ? '<i>' + esc('少了 ' + dead.map(fnName).join(' / ')) + '</i>' : '') + '</li>');
    });
    if (!rows.length) return '';
    return sec('这些事怎么动（手札暂不带表单，得在扩展面板里做）',
      '<ul class="wj-list">' + rows.join('') + '</ul>'
      + '<p class="wj-hint">本条只做点名：七源的写入操作参数各不相同（选项 label / 阶段 / '
      + '金额 / 条款），本页不代玩家猜选项。</p>');
  }
  /**
   * 登记过的方案（v2.651.0 · OPV38-12）。
   *   缺口：`setup-commit` 把「就按这个来」写成了一行账，但**玩家面没有任何一处能查**
   *   —— 「我上次提交的是哪一版、后来落了没有」在界面上不存在。
   *   三条边界：
   *   ① 纯读：只调 `history()`，不写、不删。
   *   ② 缺席即点名：写 `engines/setup-commit.js` 的名字，不渲染成「还没提交过」。
   *   ③ **不替方案说「已生效」**：`applied` 只认引擎给的布尔，本页不推断。
   */
  function planHistoryBlock(esc, sec) {
    const TITLE = '登记过的方案（就按这个来）';
    if (!WA.setupCommit || typeof WA.setupCommit.history !== 'function') {
      return sec(TITLE, '<p class="wj-hint">计划账缺席（engines/setup-commit.js 未装载）'
        + ' —— 这不是「还没提交过方案」，是这项功能暂不可用。</p>');
    }
    let h = null;
    try { h = WA.setupCommit.history(8); } catch (e) { h = null; }
    if (!h || h.ok !== true) {
      return sec(TITLE, '<p class="wj-hint">计划账读不出来 —— 这是读不出来，不是没有方案。</p>');
    }
    let out = '<p class="wj-hint">' + esc(String(h.text || '')) + '</p>';
    const rows = Array.isArray(h.rows) ? h.rows : [];
    if (rows.length) {
      out += '<ul class="wj-list">' + rows.map(function (r) {
        const head = '换回 ' + String(r.restore) + ' 项 · 写进本卡 ' + String(r.save) + ' 项';
        const st = r.applied === true
          ? ('已落地' + (r.appliedBy ? '（' + String(r.appliedBy) + '）' : '（留名缺失）'))
          : '还没人去落';
        const tries = Number(r.tries) > 1 ? '（提交过 ' + String(r.tries) + ' 次，只记一行）' : '';
        return '<li><b>' + esc(head) + '</b><span>' + esc(st) + '</span>'
          + '<em>' + esc('方案 ' + String(r.id || '（无号）')) + esc(tries) + '</em></li>';
      }).join('') + '</ul>';
    }
    return sec(TITLE, out);
  }

  WA.playerTodoPage = { VERSION: '2.627.0', page: page };
})();
