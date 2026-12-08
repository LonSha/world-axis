/**
 * WorldAxis ui/pages/timeline-page.js (v2.648.0) — OPV37-14 时间轴页
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   本仓有三套时间，且各有一个读数口：**世界钟**（`time-ledger` 的 rows[0]）、
 *   **正文时间**（storyclock 回读锚点）、**真实活动**（playtime 最后活跃）；
 *   另有**纪元**（`era-shift` 的 shifts 日志）与**节令 / 期限**（time-ledger 的两个口）。
 *   但在本页之前，**没有任何一页把它们放在同一张面上**：玩家读到「第3日·清晨」，
 *   却不知道世界钟是不是已经走到第5日；纪元换了，正文里看不出哪个切换点落在哪一段。
 *   缺口不是「没有读数」，是「读数各摆一处，没人对过」。
 *
 * ── 本页的纪律（与 map / faces / tools 同一口径）──────────────────
 *   ① **零业务逻辑**：三钟、对账、节令、期限、纪元刻度全部取自引擎读口；本页只拼 HTML。
 *   ② **缺席即报读数缺口**：引擎没装载就说没装载，不画一张空表假装「这儿本来就没东西」；
 *      时间账**关着**（disabled）与**没有记录**（unknown）分开说 —— 两者在画面上不再是同一个空。
 *   ③ **每个数都有出处**：`timeLedger.read()` / `season()` / `deadline()` / `eraShift.read()`，
 *      本页不累加、不换算、不臆造第二份口径（尤其不把「轮」换「日」）。
 *   ④ **切换点要留标记**：纪元日志每一条都在刻度条上落一个 `wa-tl-mark`，
 *      页面重绘后标记数仍等于日志条数（不靠「看上去像」）。
 *   ⑤ 只读：本页没有任何写世界的按钮 —— 唯一的交互是「刷新」与「只看缺口」。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VER = '2.648.0';
  // 上一次刷新/切换的交互痕迹（不进存档）
  const LAST = { kind: '', at: 0, ok: null, text: '' };
  // 上次幕间推进的结论（模块级：重绘不丢，**不进存档** —— 那是交互痕迹）
  const INTERLUDE = { days: 30, ok: null, text: '', at: 0 };
  let gapsOnly = false;
  function esc(s) {
    return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) {
      if (c === '<') return '&lt;';
      if (c === '>') return '&gt;';
      if (c === '&') return '&amp;';
      return String.fromCharCode(38) + 'quot;';
    });
  }
  function safe(fn, fallback) {
    try { return fn(); } catch (e) { return fallback; }
  }
  function n(v) { return (typeof v === 'number' && isFinite(v)) ? v : 0; }
  function hasLedger() { return !!(WA.timeLedger && typeof WA.timeLedger.read === 'function'); }
  function hasEra() { return !!(WA.eraShift && typeof WA.eraShift.read === 'function'); }
  function gap(id, text) { return '<div class="wa-dim" id="' + id + '">' + esc(text) + '</div>'; }

  /** 三钟同屏：一列一个画面，值 + 缺口分开写。 */
  function threeClockBlock(L) {
    if (!hasLedger()) {
      return gap('wa-tl-ledger-absent',
        '时间账缺席（engines/time-ledger.js 未装载）—— 这不是「三钟一致」，是未能读取的项目');
    }
    if (!L || L.ok !== true) {
      return gap('wa-tl-ledger-refused',
        '时间账拒读：' + ((L && L.reason) || 'unknown') + ' —— 不拿空表冒充「三种时间都一样」');
    }
    if (L.reason === 'disabled') {
      return '<div class="wa-dim" id="wa-tl-ledger-off">时间账关着（time-ledger 的 enabled=false）'
        + ' —— 不是没有三钟，是这一栏被关了</div>';
    }
    const rows = Array.isArray(L.rows) ? L.rows : [];
    const cols = rows.map(function (r) {
      const why = String(r.why || '');
      return '<div class="wa-tl-col' + (why ? ' wa-tl-col-gap' : '') + '">'
        + '<div class="wa-tl-name">' + esc(r.name) + '</div>'
        + '<div class="wa-tl-val">' + esc(r.value) + '</div>'
        + (why ? '<div class="wa-tl-why">' + esc(why) + '</div>' : '')
        + '</div>';
    }).join('');
    const rc = L.reconcile || {};
    let verdict = '';
    if (rc.known === true) {
      verdict = rc.same === true
        ? '<span class="wa-tl-ok">对账：正文锚点与世界钟一致</span>'
        : '<span class="wa-tl-drift">对账：漂了（正文 ' + esc(rc.label || '?') + ' / 钟 ' + esc(rc.clock || '?') + '）</span>';
    } else {
      verdict = '<span class="wa-tl-unk">对账：判不了 —— ' + esc(rc.why || rc.reason || '?') + '</span>';
    }
    const st = L.story || {};
    const storyBits = [];
    if (st.known === true) {
      storyBits.push('正文锚点读自倒数第 ' + n(st.fromEnd) + ' 层（扫了 ' + n(st.scanned) + ' 层'
        + (st.paired ? '，有闭合' : '，缺闭合') + '）');
    } else if (st.why) {
      storyBits.push(String(st.why));
    }
    const extra = [];
    if (storyBits.length) extra.push(storyBits.join('；'));
    if (L.hints) extra.push('纪律：' + String(L.hints));
    if (n(L.round)) extra.push('世界已走 ' + n(L.round) + ' 轮');
    return '<div class="wa-tl-cols" id="wa-tl-cols">' + cols + '</div>'
      + '<div class="wa-row" id="wa-tl-verdict">' + verdict + '</div>'
      + (extra.length ? '<div class="wa-dim" id="wa-tl-story">' + esc(extra.join(' · ')) + '</div>' : '');
  }

  /** 节令与期限：两个口都只在有值时出现；缺就说什么缺。 */
  function seasonBlock() {
    if (!hasLedger()) return '';
    const se = safe(function () { return WA.timeLedger.season(); }, null);
    const dl = safe(function () { return WA.timeLedger.deadline(); }, null);
    const bits = [];
    if (se && se.ok === true && se.known === true) bits.push('节令：' + se.label);
    else if (se && se.reason === 'no-calendar') bits.push('节令：世界钟没有标签，判不了');
    if (dl && dl.ok === true) {
      bits.push(dl.near && dl.near.length
        ? ('期限压迫：' + dl.near.length + ' 条到期（共 ' + n(dl.all) + ' 条）')
        : ('期限：没有逼近的（共 ' + n(dl.all) + ' 条）'));
    }
    if (!bits.length) return '';
    return '<div class="wa-dim" id="wa-tl-season">' + esc(bits.join(' · ')) + '</div>';
  }

  /** 纪元刻度：当前纪元 + 每个切换点一个标记（数量必须等于日志条数）。 */
  function epochBlock(E) {
    if (!hasEra()) {
      return gap('wa-tl-era-absent',
        '纪元引擎缺席（engines/era-shift.js 未装载）—— 刻度条上没有切换点，不是「没换过纪元」');
    }
    if (!E || E.ok !== true) {
      return gap('wa-tl-era-refused', '纪元读数拒读：' + ((E && E.reason) || 'unknown'));
    }
    const cur = E.current || null;
    const head = cur
      ? '<div class="wa-tl-era-now" id="wa-tl-era-now">当前纪元：' + esc(cur.label || cur.epoch)
        + '（物价系数 ' + (typeof cur.priceX === 'number' ? cur.priceX : '?')
        + ' · 称呼 ' + esc(cur.honorific || '—') + '）</div>'
      : '<div class="wa-dim" id="wa-tl-era-now">当前纪元：没有登记过（还没切过纪元，或切换都失败了）</div>';
    const shifts = Array.isArray(E.shifts) ? E.shifts : [];
    if (!shifts.length) {
      return head + '<div class="wa-dim" id="wa-tl-rail-empty">刻度条：一条切换记录都没有 —— 这不是「世界没变过」，是「还没切过」</div>';
    }
    const marks = shifts.map(function (s, i) {
      const idx = s.priceIndex || {};
      const before = (typeof idx.before === 'number') ? idx.before : null;
      const after = (typeof idx.after === 'number') ? idx.after : null;
      const ratio = (typeof idx.ratio === 'number') ? idx.ratio : null;
      const price = (before != null && after != null)
        ? '价 ' + before + '→' + after + (ratio != null ? ('（×' + ratio + '）') : '')
        : '价 未记录';
      return '<div class="wa-tl-mark" data-epoch="' + esc(s.to)
        + '" data-at="' + esc(s.at) + '" data-n="' + (i + 1) + '">'
        + '<span class="wa-tl-mark-n">▶ ' + (i + 1) + '</span>'
        + '<span class="wa-tl-mark-lab">' + esc(s.toLabel || s.to) + '</span>'
        + '<span class="wa-tl-mark-from">自 ' + esc(s.from || '（无）') + '</span>'
        + '<span class="wa-tl-mark-num">' + esc(price) + '</span>'
        + '</div>';
    }).join('');
    return head
      + '<div class="wa-tl-rail" id="wa-tl-rail">' + marks + '</div>'
      + '<div class="wa-dim" id="wa-tl-rail-count">刻度条上 ' + shifts.length
      + ' 个切换点（与纪元日志条数相等）—— 最新一次在 ' + esc(shifts[shifts.length - 1].at) + '</div>';
  }

  // V37 B6（EXV37-16）：**该还的** —— payoffDeadline 在产​品源面的唯一读面。
  //   读数纪律：超期条数取 read().overdue，「没定期限」单列成一栏并明写「不算已还清」
  //   （把没量过的当合格，是这类催收表最典型的假绿）。
  function payoffBlock() {
    const PD = WA.payoffDeadline;
    if (!PD || typeof PD.read !== 'function') {
      return gap('wa-tl-payoff-absent',
        '伏笔催收读不到（engines/payoff-deadline.js 未装载）—— 这不是「都还清了」，是未能读取的项目。');
    }
    const r = safe(function () { return PD.read(); }, null);
    if (!r || r.ok !== true) return gap('wa-tl-payoff-refused', '伏笔催收拒读：' + ((r && r.reason) || 'unknown'));
    const rows = Array.isArray(r.overdueRows) ? r.overdueRows : [];
    const head = '<div class="wa-dim" id="wa-tl-payoff">种子 <b>' + n(r.seeds) + '</b> · 定了期限 <b>' + n(r.due)
      + '</b> · 已还 <b>' + n(r.paid) + '</b> · 超期 <b>' + n(r.overdue) + '</b>'
      + (r.unmeasuredCount
        ? (' · <span class="wa-tl-unmeasured">没定期限 ' + n(r.unmeasuredCount) + ' 条（<b>不算已还清</b>）</span>')
        : '')
      + '</div>';
    const list = rows.length
      ? '<ul class="wa-tl-payoff-list" id="wa-tl-payoff-list">' + rows.map(function (x) {
        return '<li data-due="' + esc(x.dueAt) + '" data-id="' + esc(x.id) + '"><b>' + esc(x.title || x.id) + '</b>'
          + ' · 逾期 <b>' + n(x.daysOver) + '</b> 天（期限 ' + n(x.days) + ' 天）</li>';
      }).join('') + '</ul>'
      : '';
    return head + list;
  }

  // V37 B6（EXV37-17）：**幕间推进** —— interludeTick 的唯一产品读面。
  //   为什么不在 render 里直接调 summary()：推进是有副作用的（利息会记账）。
  //   渲染只读「上次推进的结论」，按钮才真推 —— 只读渲染这条纪律，本页从 v2.648.0 之前就守着。
  function interludeBlock() {
    const IT = WA.interludeTick;
    if (!IT || typeof IT.summary !== 'function') {
      return gap('wa-tl-interlude-absent',
        '幕间推进读不到（engines/interlude-tick.js 未装载）—— 一停三个月，世界就真的是静止的。');
    }
    const line = INTERLUDE.ok == null
      ? '<div class="wa-dim" id="wa-tl-interlude-out">还没推过幕间：设好天数，点「推进」才知道这些天世界变了什么。</div>'
      : ('<div class="wa-dim" id="wa-tl-interlude-out" data-ok="' + (INTERLUDE.ok ? '1' : '0') + '">'
        + esc(INTERLUDE.text) + '</div>');
    return '<div class="wa-row" id="wa-tl-interlude">'
      + '<span class="wa-dim">幕间</span>'
      + '<input id="wa-tl-interlude-days" class="wa-input" type="number" min="0" max="3650"'
      + ' title="幕间天数 —— 0 天表示「没往前走」，此时一条变化都不该有" style="width:82px" value="' + n(INTERLUDE.days) + '"/>'
      + '<span class="wa-dim">天</span>'
      + '<button class="wa-btn wa-mini" id="wa-tl-interlude-run"'
      + ' title="把这段时间交给利息/伤病/伏笔三个引擎，收拢它们各自的变化（不生成新事实）">推进</button>'
      + '</div>' + line;
  }

  function lastLine() {
    if (!LAST.kind) return '';
    return '上次：' + LAST.kind + (LAST.ok === true ? ' ✓' : ' ✗') + ' · ' + LAST.text;
  }

  function render() {
    const L = hasLedger() ? safe(function () { return WA.timeLedger.read(); }, null) : null;
    const E = hasEra() ? safe(function () { return WA.eraShift.read(); }, null) : null;
    let html = '<div class="wa-tl" id="wa-tl-root">';
    html += '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-tl-refresh"'
      + ' title="重读三钟、对账、节令与纪元刻度（只读，不推进时间）">刷新读数</button>'
      + '<button class="wa-btn wa-mini" id="wa-tl-gaps"' + (gapsOnly ? ' data-on="1"' : '') + '>'
      + (gapsOnly ? '看全部' : '只看缺口') + '</button>'
      + '<span class="wa-dim" id="wa-tl-last">' + esc(lastLine()) + '</span></div>';
    if (gapsOnly) {
      const g = [];
      if (L && L.rows) L.rows.forEach(function (r) { if (r.why) g.push(r.name + '：' + r.why); });
      if (L && L.reconcile && L.reconcile.known !== true) g.push('对账：' + (L.reconcile.why || L.reconcile.reason || '?'));
      if (!hasLedger()) g.push('时间账缺席（engines/time-ledger.js）');
      if (!hasEra()) g.push('纪元引擎缺席（engines/era-shift.js）');
      html += '<section class="wa-sec">只看缺口</section>';
      html += g.length
        ? '<ul class="wa-tl-gaps" id="wa-tl-gaps-list">' + g.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'
        : '<div class="wa-dim" id="wa-tl-gaps-none">三钟都读得到、对账成立、两个引擎都在 —— 这一面没有缺口</div>';
      html += '</div>';
      return html;
    }
    html += '<section class="wa-sec">三种时间同屏</section>' + threeClockBlock(L);
    html += seasonBlock();
    html += '<section class="wa-sec">纪元刻度</section>' + epochBlock(E);
    html += '<section class="wa-sec">该还的（伏笔催收）</section>' + payoffBlock();
    html += '<section class="wa-sec">幕间推进</section>' + interludeBlock();
    html += '</div>';
    return html;
  }

  function refresh(kind) {
    LAST.kind = kind || 'refresh';
    LAST.at = safe(function () { return WA.clock && WA.clock.wallNow ? WA.clock.wallNow() : null; }, null);
    const L = hasLedger() ? safe(function () { return WA.timeLedger.read(); }, null) : null;
    const reads = L && L.ok === true && L.reason !== 'disabled';
    LAST.ok = reads === true;
    if (!hasLedger()) LAST.text = '时间账缺席，只重绘了页面';
    else if (!L || L.ok !== true) LAST.text = '时间账拒读：' + ((L && L.reason) || 'unknown');
    else if (L.reason === 'disabled') LAST.text = '时间账关着，三钟没读数';
    else {
      const rc = L.reconcile || {};
      LAST.text = '三钟已重读；对账 ' + (rc.known === true ? (rc.same === true ? '一致' : '漂了') : '判不了')
        + '；纪元日志 ' + (hasEra() ? (safe(function () { return WA.eraShift.read().count; }, 0)) + ' 条' : '引擎缺席');
    }
    // 只走宿主真提供的 goPage；没有它就只更新 LAST，等宿主下一帧 ——
    //   不调一个没人提供的 WA.renderPanel（那会被 module-cycle 判「读了无人提供的 ns」）。
    if (WA.ui && typeof WA.ui.goPage === 'function') WA.ui.goPage('timeline');
    return LAST;
  }

  function bind() {
    const q = function (sel) { try { return document.querySelector(sel); } catch (e) { return null; } };
    const bR = q('#wa-tl-refresh');
    if (bR && typeof bR.onclick !== 'function') {
      bR.onclick = function () { refresh('refresh'); };
    }
    const bG = q('#wa-tl-gaps');
    if (bG && typeof bG.onclick !== 'function') {
      bG.onclick = function () { gapsOnly = !gapsOnly; refresh('gaps'); };
    }
    const bR2 = q('#wa-tl-interlude-run');
    if (bR2 && typeof bR2.onclick !== 'function') {
      bR2.onclick = function () {
        const el = q('#wa-tl-interlude-days');
        const days = (el && el.value !== '') ? Number(el.value) : INTERLUDE.days;
        const IT = WA.interludeTick;
        if (!IT || typeof IT.summary !== 'function') {
          INTERLUDE.ok = false; INTERLUDE.text = '幕间推进引擎未装载（engines/interlude-tick.js）'; INTERLUDE.at = 0;
          refresh('interlude');
          return;
        }
        const r = IT.summary({ days: days });
        INTERLUDE.ok = !!(r && r.ok === true);
        INTERLUDE.days = (r && typeof r.days === 'number') ? r.days : days;
        INTERLUDE.text = (r && r.text) || ('推进失败：' + ((r && r.reason) || 'unknown'));
        INTERLUDE.at = (r && r.at) || 0;
        refresh('interlude');
      };
    }
    return { ok: true, bound: { refresh: !!bR, gaps: !!bG, interlude: !!bR2 }, gapsOnly: gapsOnly };
  }

  WA.panelTimelinePage = {
    render: render,
    bind: bind,
    /** 只读快照（给锁与诊断用；不含 DOM）。 */
    snapshot: function () {
      const L = hasLedger() ? safe(function () { return WA.timeLedger.read(); }, null) : null;
      const E = hasEra() ? safe(function () { return WA.eraShift.read(); }, null) : null;
      return {
        last: { kind: LAST.kind, ok: LAST.ok, text: LAST.text, at: LAST.at },
        gapsOnly: gapsOnly,
        hasLedger: hasLedger(), hasEra: hasEra(),
        hasPayoff: !!(WA.payoffDeadline && typeof WA.payoffDeadline.read === 'function'),
        hasInterlude: !!(WA.interludeTick && typeof WA.interludeTick.summary === 'function'),
        interlude: { days: INTERLUDE.days, ok: INTERLUDE.ok, text: INTERLUDE.text },
        clocks: (L && Array.isArray(L.rows)) ? L.rows.length : 0,
        marks: (E && Array.isArray(E.shifts)) ? E.shifts.length : 0,
        epoch: (E && E.current) ? String(E.current.epoch || '') : ''
      };
    },
    ver: VER
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/timeline-page.js', { kind: 'ui', ver: VER });
  }
})();