/**
 * WorldAxis ui/pages/suspense-block.js (v2.651.0) — OPV38-15 未爆的雷（找得到）
 *
 * ── 它治什么（缺口）────────────────────────────────────────────────
 *   `engines/suspense-read.js` 把「埋了还没回收的线」按逾期程度摊成一张表，但在本文件之前
 *   **这张表没有一个屏幕入口**：悬念簿在引擎里、伏笔账在引擎里、已引爆的危机在 store 里，
 *   玩家问「我欠着哪些线」时无处可查。
 *
 * ── 本块纪律 ───────────────────────────────────────────────────────
 *   ① **零业务逻辑**：全部取自 `WA.suspenseRead.read({at})`；本块不排序、不去重、不补默认值
 *      （排序口径归 owner：`overdue()` 已按逾期排，本块原样念）。
 *   ② **三桶分列**：悬着（planted）/ 该催（overdue）/ 伏笔过期（stale）/ 已引爆（crises）
 *      —— 一桶一栏，绝不合并成「共 N 条」。「还没爆」与「已经炸了」在画面上必须分开。
 *   ③ **缺席逐条点名**：`read().absent[]` 原样列出 —— 尤其「foreshadow 只有过期那批」这条，
 *      不点名会让玩家以为「在途伏笔总共就这几条」。
 *   ④ **只读**：本块零写按钮（核销要走 suspense-ledger 自己的口，这里不给第二次机会）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VER = '2.651.0';
  let BOUND = false;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) {
      if (c === '<') return '&lt;';
      if (c === '>') return '&gt;';
      if (c === '&') return '&amp;';
      return String.fromCharCode(38) + 'quot;';
    });
  }
  function has() { return !!(WA.suspenseRead && typeof WA.suspenseRead.read === 'function'); }
  function nowAt() {
    try { if (WA.clock && typeof WA.clock.now === 'function') { const t = Number(WA.clock.now('suspenseBlock')); if (Number.isFinite(t)) return t; } }
    catch (e) { /* 时钟不答就退到「缺故事时刻」，逾期会如实缺席 */ }
    return undefined;
  }

  function rows(arr, cols) {
    if (!Array.isArray(arr) || !arr.length) return '<div class="wa-dim">（这一栏是空的 —— 不是没读到）</div>';
    return arr.map(function (r) {
      const bits = cols.map(function (c) { const v = c[0](r); return v ? (esc(c[1]) + '：' + esc(v)) : ''; }).filter(Boolean);
      return '<div class="wa-item">' + esc(r.what || r.id || '(无标题)')
        + (bits.length ? '<div class="wa-dim">' + bits.join('　') + '</div>' : '') + '</div>';
    }).join('');
  }

  function body(r) {
    if (!r || r.ok !== true) {
      return '<div class="wa-log wa-log-warn">读不到：' + esc((r && (r.reason || r.hint)) || 'unknown')
        + ' —— 不拿空表冒充「一条都没埋」</div>';
    }
    const C = r.counts || {};
    const head = '<div class="wa-log wa-log-info">' + esc(r.text) + '</div>';
    const absent = (r.absent || []).length
      ? ('<div class="wa-dim">未能读取的项目（逐条点名）：' + (r.absent || []).map(esc).join('；') + '</div>')
      : '';
    const secA = '<div class="wa-sec">该催的（按逾期排，熬夜最多的在前）</div>'
      + rows(r.overdue, [[function (x) { return x.who; }, '谁'],
        [function (x) { return (x.overdueBy ? ('逾期 ' + x.overdueBy) : ''); }, '多久'],
        [function (x) { return x.kind; }, '类']]);
    const secB = '<div class="wa-sec">还悬着的（' + esc(C.planted || 0) + ' 条，未核销）</div>'
      + rows(r.planted, [[function (x) { return x.who; }, '谁'],
        [function (x) { return x.id; }, '号']]);
    const secC = '<div class="wa-sec">伏笔过期未推进（' + esc(C.stale || 0) + ' 条）</div>'
      + rows(r.stale, [[function (x) { return x.status; }, '状态'],
        [function (x) { return (x.staleBy > 0 ? ('搁了 ' + x.staleBy) : ''); }, '搁置']]);
    const secD = '<div class="wa-sec">已引爆（' + esc(C.crises || 0) + ' 条）</div>'
      + rows(r.crises, [[function (x) { return x.who; }, '谁'],
        [function (x) { return x.severity; }, '烈度']]);
    return head + absent + secA + secB + secC + secD;
  }

  function render() {
    if (!has()) {
      return '<div class="wa-dim" id="wa-sr-absent">未爆的雷缺席（engines/suspense-read.js 未装载）'
        + ' —— 这不是「没有埋线」，是未能读取的项目</div>';
    }
    const v = (typeof WA.suspenseRead.view === 'function') ? (WA.suspenseRead.view() || {}) : {};
    const st = v.stat || {};
    return `<div class="wa-sec">未爆的雷<span class="wa-dim">（埋了没回收的线，按逾期排序）</span></div>
      <div class="wa-dim">三本账分列：悬念簿（悬着 / 该催）、伏笔账（<b>只有过期未推进那批</b>）、
        已引爆的危机（过去）。本块<b>只读</b> —— 核销要走悬念簿自己的口，这里不给第二次机会。</div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-sr-read" title="读一次：逾期在前、悬着的与已引爆的分栏">看埋着没回收的线</button>
        <span class="wa-dim">已读 ${esc(st.reads || 0)} 次 · 拒收 ${esc(st.refusals || 0)} 次</span>
      </div>
      <div id="wa-sr-out" class="wa-out"></div>`;
  }

  function bind(env) {
    if (!env || typeof env.on !== 'function') return { ok: false, reason: 'no-env' };
    const set = (typeof env.set === 'function') ? env.set : function () {};
    env.on('#wa-sr-read', function () {
      if (!has()) { set('wa-sr-out', '<div class="wa-log wa-log-err">未爆的雷引擎未装载</div>'); return; }
      const r = WA.suspenseRead.read({ at: nowAt() });
      set('wa-sr-out', body(r));
    });
    BOUND = true;
    return { ok: true, bound: true };
  }

  WA.panelSuspenseBlock = {
    render: render,
    bind: bind,
    /** 只读快照（给锁与诊断用；不含 DOM）。 */
    snapshot: function () {
      const r = has() ? (WA.suspenseRead.read({ at: nowAt() }) || {}) : {};
      const C = r.counts || {};
      return { has: has(), bound: BOUND, ok: r.ok === true,
        due: (r.due === undefined ? null : r.due),
        counts: { planted: C.planted || 0, overdue: C.overdue || 0, stale: C.stale || 0, crises: C.crises || 0 },
        absent: (r.absent || []).slice(0, 8), sources: (r.sources || []).slice() };
    },
    ver: VER
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/suspense-block.js', { kind: 'ui', ver: VER });
  }
})();