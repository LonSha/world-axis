/**
 * WorldAxis ui/pages/journal-ledger-page.js (v2.624.0) — 玩家手札「我的」页签
 *
 * ── 它治什么（现场量出来的缺口）──────────────────────────────────
 *   V35/V36 共 32 本玩家簿子做齐了数据面/持久面/写入面，玩家也能在概览页看到
 *   「本有几条 + 一句人话」，但**没有一处能逐条翻**：概览块的 `view()` 设计上只回
 *   最近三条，第 4 条以后的记录在界面上不存在，更不能删。
 *   本文件把 `WA.playerLedger.entries()` 的时间线摆成玩家能读的一页：
 *   记了哪一类、写了什么、第几轮、能删掉。
 *
 * ── 为什么挂在手札里而不是再加一个开发者面板页 ────────────────────
 *   这 32 本簿子是**玩家私有的记录**（玩家待办/线索/仇怨/心愿…），不是作者工具，
 *   也不该收进开发者模式。玩家面的唯一入口是右下角悬浮球打开的手札
 *   （README「界面」节讲的就是这组页签），所以本页是手札的第 6 个页签「我的」。
 *   `ui/panel.js` 的 PAGES / PLAYER_PAGES 一个字都没动。
 *
 * ── 契约（三条，全部否定式）──────────────────────────────────────
 *   ① 零写世界：本文件只调 `WA.playerLedger` 的读口与**转发删除**口，
 *      不碰 store、不碰 settings、不裸调 localStorage / Date.now / Math.random。
 *   ② 零外部符号拷贝：`esc / sec / empty` 全部由 `ui/journal.js` 在调用时注入。
 *      注入缺失 ⇒ 返回一条**可见的**降级行，不自带一份 esc 兜底 —— 转义在本仓有单一
 *      真源，在这里再写一份，哪天两处规则分家，表现是「多转义一次」或「少转义一次」，
 *      而两种都不报错。宁可这一页显式说自己没接上，也不静默降级。
 *   ③ 不猜语义：簿标签、正文、侧栏全部原样搬自引擎；本文件不做任何字段解释。
 *
 * ── 删除回执 ────────────────────────────────────────────────────
 *   删成功 ⇒ 手札整页重绘（条数当场变小）。删失败 ⇒ **原样**把引擎的 reason 写在页脚，
 *   不翻译成人话（`no-such-todo` 这类码改写之后就看不出是「早就没了」还是「没删掉」）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.624.0';
  /** 一屏最多摆多少条（超出靠 total 告诉玩家「还有多少」）。 */
  const PER_PAGE = 60;

  /** 一行：簿标签 + 正文 + 侧栏 + 删除。`data-pl` 的值是 `book|id`（两者都不含 |）。 */
  function rowHtml(x, esc) {
    const bits = [];
    const ex = x.extra || {};
    ['who', 'about', 'source', 'due'].forEach(function (k) {
      if (ex[k] === undefined || ex[k] === '') return;
      const label = k === 'who' ? '谁：' : k === 'about' ? '关于：' : k === 'due' ? '期限：' : '来源：';
      bits.push('<span class="wj-dim">' + esc(label) + esc(ex[k]) + '</span>');
    });
    if (ex.round) bits.push('<span class="wj-dim">第 ' + esc(ex.round) + ' 轮</span>');
    if (ex.done === true) bits.push('<span class="wj-dim">已完成</span>');
    if (ex.solved === true) bits.push('<span class="wj-dim">已解决</span>');
    if (ex.pinned === true) bits.push('<span class="wj-dim">钉住</span>');
    const del = x.id
      ? '<button type="button" class="wj-cite" data-pl="' + esc(x.book) + '|' + esc(x.id) + '" aria-label="删掉这条" title="删掉这条">&times;</button>'
      : '';
    return '<div class="wj-row"><span class="wj-tag">' + esc(x.label) + '</span>'
      + '<div class="wj-row-main"><span>' + esc(x.text) + '</span>' + bits.join('') + '</div>'
      + del + '</div>';
  }

  /**
   * 渲染「我的」页。
   * @param {object} state  手札传入的 store 快照（本页不读，只为与其余页签同签名）
   * @param {object} ctx    `{ esc, sec, empty }` —— 由 ui/journal.js 在调用时注入
   */
  function page(state, ctx) {
    const c = ctx || {};
    if (typeof c.esc !== 'function' || typeof c.sec !== 'function') {
      return '<div class="wj-empty">「我的」这一页缺注入符号（esc/sec 未注入）—— 这不是没有内容，是接线缺口。</div>';
    }
    const esc = c.esc;
    const sec = c.sec;
    const empty = typeof c.empty === 'function' ? c.empty : function (t) { return '<div class="wj-empty">' + esc(t) + '</div>'; };

    //    ⚠ 下面每个口都写成 `WA.playerLedger.xxx(...)` **字面**形态，不先 `const L = ...` 再调：
    //      tests/module-cycle-gate.js 的读面只认字面形态，用中间变量会被判成「产品源没人读」，
    //      报「ns 面漂移（未登记的一对一差）：playerLedger（static-only）」。
    if (!WA.playerLedger || typeof WA.playerLedger.entries !== 'function') {
      return empty('玩家簿子还没装载（engines/player-ledger.js 不在场）—— 这不是「你什么都没记」，是读数缺口。');
    }
    const st = (typeof WA.playerLedger.stats === 'function') ? WA.playerLedger.stats() : null;
    if (st && st.ok === false && st.reason === 'engine-absent') {
      return empty('簿子台面不在场（player-deck 未装载）：连该翻哪几本都问不到。');
    }
    const e = WA.playerLedger.entries({ limit: PER_PAGE });
    if (!e || e.ok === false) {
      return empty('簿子读不出来（' + esc((e && e.reason) || 'unknown') + '）。');
    }

    const total = Number(e.total) || 0;
    const rows = Array.isArray(e.rows) ? e.rows : [];
    const failed = Array.isArray(e.failed) ? e.failed : [];

    // 抬头：这一页答「我这一路记了多少东西、哪几本还活着」。
    const hero = '<div class="wj-hero wj-hero-sm"><div class="wj-kicker">我的簿子</div>'
      + '<div class="wj-title">共 ' + esc(total) + ' 条'
      + (st && st.ok ? '，' + esc(st.filled) + ' 本活着' : '') + '</div></div>';

    const listHtml = rows.length
      ? rows.map(function (x) { return rowHtml(x, esc); }).join('')
      : empty('你还没记下什么。「此刻」页的输入行可以开始记 —— 待办、线索、记仇、心愿都能写。');

    const moreHtml = total > rows.length
      ? '<p class="wj-hint">还有 ' + esc(total - rows.length) + ' 条没在这一屏（一次最多 ' + esc(PER_PAGE) + ' 条）。</p>'
      : '';

    // 空着的簿子合成一行：既是「还能记什么」的提示，也是「我没记的那类」的实情。
    const emptyHtml = (st && st.ok && st.empty && st.empty.length)
      ? sec('还空着的', '<p class="wj-hint">' + esc(st.empty.join(' · ')) + '</p>')
      : '';

    const failHtml = failed.length
      ? '<p class="wj-hint">这几本读不出来：'
        + esc(failed.map(function (f) { return f.book + '（' + f.reason + '）'; }).join('、'))
        + ' —— 其余照常显示。</p>'
      : '';

    // v2.625.0（R305 SNS-4 / OP-8·OP-9）：叙事现场三行 —— 读数与工具诊断面同源
    //   （storyWindow.evidence()），这里只做「压成玩家能读的三行」，不另算一套。
    let liveHtml = '';
    try {
      const pv = WA.storyWindow && WA.storyWindow.playerEvidence ? WA.storyWindow.playerEvidence() : null;
      if (pv && pv.rows && pv.rows.length) {
        liveHtml = sec('叙事现场', pv.rows.map(function (r) {
          return '<p class="wj-hint">' + esc(r.label) + '：' + esc(r.text) + '</p>';
        }).join('') + (pv.note ? '<p class="wj-hint">' + esc(pv.note) + '</p>' : ''));
      }
    } catch (e) { liveHtml = ''; }

    return hero + sec('按时间倒序', listHtml + moreHtml + failHtml, total ? '<em>' + esc(total) + ' 条</em>' : '') + emptyHtml + liveHtml;
  }

  WA.journalLedgerPage = { VERSION: VERSION, page: page };
  if (typeof WA.registerModule === 'function') WA.registerModule('ui/pages/journal-ledger-page.js', { kind: 'ui', ver: VERSION });
})();