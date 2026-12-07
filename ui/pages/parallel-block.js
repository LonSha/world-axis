/**
 * WorldAxis ui/pages/parallel-block.js (v2.651.0) — OPV38-17 并排对照（平行世界页）
 *
 * ── 它治什么（缺口）────────────────────────────────────────────────
 *   平行世界页此前只有「推演控制 + 平行 NPC 档案」：能推进平行线，却**不能把这边和
 *   那边同一个人摆在一起看**。`engines/parallel-diff.js` 给了四个面（所在 / 在做什么 /
 *   状态 / 想要什么）的并排读数与 `delta[]`，但屏幕上没有这一栏。
 *
 * ── 本块纪律 ───────────────────────────────────────────────────────
 *   ① **零业务逻辑**：四个面名取自 `WA.parallelDiff.FACETS`，读数取自 `read()` ——
 *      本块没有第三套面清单，也不自己判「同不同」。
 *   ② **不比缺值**：一侧没读到的面渲染成「缺」而不是「不同」——
 *      这条不是排版选择：把缺值算成差异，会让「没档案」看起来像「他变了」。
 *   ③ **缺口点名**：`absent[]` 逐条渲染（含 `counterfactual-echo` 只有写口、
 *      以及「N 人没收到这条消息」）。本块**不给它们编内容**。
 *   ④ **零世界写**：全文件无 `store.transact`、无 `draft.` 写入、无 localStorage。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VER = '2.651.0';
  let BOUND = false, LAST = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) {
      if (c === '<') return '&lt;';
      if (c === '>') return '&gt;';
      if (c === '&') return '&amp;';
      return String.fromCharCode(38) + 'quot;';
    });
  }
  function has() { return !!(WA.parallelDiff && typeof WA.parallelDiff.read === 'function'); }
  function val(id) {
    try {
      const el = document.getElementById(id);
      return (el && typeof el.value === 'string') ? el.value.trim() : '';
    } catch (e) { return ''; }
  }
  function show(v) {
    if (v === null || v === undefined) return '<span class="wa-dim">缺</span>';
    const s = String(v);
    return s ? esc(s) : '<span class="wa-dim">（空）</span>';
  }

  function facetRows(r) {
    const facets = (r && Array.isArray(r.facets)) ? r.facets : [];
    if (!facets.length) return '<div class="wa-empty">没有可比的面 —— 两侧都没读到档案时不造假表</div>';
    return facets.map(function (f) {
      const mark = f.comparable === false
        ? '<span class="wa-dim">不可比（一侧缺值，不算差异）</span>'
        : (f.same === true ? '同' : '<b>不同</b>');
      return '<div class="wa-item">' + esc(f.cn)
        + '<div class="wa-dim">这边：' + show(f.here) + '　|　那边：' + show(f.there) + '</div>'
        + '<div class="wa-dim">判定：' + mark + '</div></div>';
    }).join('');
  }

  function render() {
    if (!has()) {
      return '<div class="wa-dim" id="wa-xd-absent">并排对照缺席（engines/parallel-diff.js 未装载）'
        + ' —— 这不是「两边一样」，是读数缺口</div>';
    }
    const r = LAST;
    const delta = (r && Array.isArray(r.delta)) ? r.delta : [];
    const echoes = (r && Array.isArray(r.echoes)) ? r.echoes : [];
    const absent = ((r && r.absent) || []).map(function (x) {
      return '<div class="wa-dim">· ' + esc(x) + '</div>';
    }).join('');
    const absentCount = ((r && r.absent) || []).length;
    const echoRows = echoes.map(function (e) {
      return '<div class="wa-item"><b>' + esc(e.who) + '</b>：' + esc(e.reading || '')
        + ((e.expected || []).length ? '<div class="wa-dim">以为会怎样：' + esc(e.expected.join(' / ')) + '</div>' : '')
        + ((e.actual || []).length ? '<div class="wa-dim">实际付了什么：' + esc(e.actual.join(' / ')) + '</div>' : '')
        + '</div>';
    }).join('');
    return `<div class="wa-sec">并排对照<span class="wa-dim">（这边 vs 那边 · 同一个人，逐面比）</span></div>
      <div class="wa-dim">四个面：${(WA.parallelDiff.FACETS || []).map(function (k) { return esc(k); }).join(' · ')}
        —— 面清单取自引擎（本块不另立枚举）。<b>一侧缺值不算差异</b>：缺就是缺，「他变了」与「没档案」
        在界面上必须分得开。</div>
      <div class="wa-row">
        <input id="wa-xd-here" class="wa-input" placeholder="这边的人（elsewhere 档案名）" maxlength="40"/>
        <input id="wa-xd-there" class="wa-input" placeholder="那边的人（elsewhere 档案名）" maxlength="40"/>
        <input id="wa-xd-decision" class="wa-input" placeholder="决定 id（未走之路的回声，可空）" maxlength="80"/>
      </div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-xd-read" title="并排读一次：四面对照 + 差异 + 回声（本按钮零世界写）">并排读</button>
        <button class="wa-btn wa-mini" id="wa-xd-stat" title="只读：本台读取次数 / 拒读次数 / 各口故障计数">台账</button>
        <button class="wa-btn wa-mini" id="wa-xd-reset" title="清零本台统计（不动任何世界数据）">清台账</button>
      </div>
      <div class="wa-sec" style="font-weight:600">四面对照</div>
      <div class="wa-list">${facetRows(r)}</div>
      <div class="wa-sec" style="font-weight:600">差异（${delta.length}）</div>
      <div class="wa-list">${delta.map(function (d) {
        return '<div class="wa-item">' + esc(d.cn) + '：' + show(d.here) + ' → ' + show(d.there) + '</div>';
      }).join('') || '<div class="wa-empty">没有可比且不同的面（或缺值未计入）</div>'}</div>
      <div class="wa-sec" style="font-weight:600">未走之路的回声（${echoes.length}）</div>
      <div class="wa-list">${echoRows || '<div class="wa-empty">没有回声读数（没给决定 id，或 path-echo 没这号决定）</div>'}</div>
      ${absent ? ('<div class="wa-sec" style="font-weight:600">读数缺口（' + absentCount + '）</div>' + absent) : ''}
      <div id="wa-xd-out" class="wa-out"></div>`;
  }

  function readOnce(set) {
    if (!has()) { set('wa-xd-out', '<div class="wa-log wa-log-err">并排对照引擎未装载</div>'); return null; }
    const r = WA.parallelDiff.read({
      here: val('wa-xd-here'), there: val('wa-xd-there'), decisionId: val('wa-xd-decision')
    });
    if (!r || r.ok !== true) {
      LAST = null;
      set('wa-xd-out', '<div class="wa-log wa-log-warn">读不到：'
        + esc((r && (r.hint || r.detail || r.reason)) || 'unknown')
        + '（关掉时是「没读」，不是「两边一样」）</div>');
      return r;
    }
    LAST = r;
    set('wa-xd-out', '<div class="wa-log wa-log-ok">' + esc(r.text) + '</div>'
      + '<div class="wa-dim">来源：' + esc((r.sources || []).join(' · ') || '（一个来源都没读到）') + '</div>');
    return r;
  }

  function bind(env) {
    if (!env || typeof env.on !== 'function') return { ok: false, reason: 'no-env' };
    const set = (typeof env.set === 'function') ? env.set : function () {};
    env.on('#wa-xd-read', function () { readOnce(set); });
    env.on('#wa-xd-stat', function () {
      if (!has() || typeof WA.parallelDiff.stat !== 'function') { set('wa-xd-out', '<div class="wa-log wa-log-err">并排对照引擎未装载</div>'); return; }
      const s = WA.parallelDiff.stat() || {};
      const faults = Object.keys(s.faults || {}).map(function (k) { return k + '×' + s.faults[k]; }).join('、') || '无';
      set('wa-xd-out', '<div class="wa-log wa-log-info">读取 ' + esc(s.reads || 0) + ' 次 / 拒读 '
        + esc(s.refusals || 0) + ' 次 / 最近 ' + esc(s.lastReason || '—') + '</div>'
        + '<div class="wa-dim">各口故障：' + esc(faults) + '（本台账只是计数，真源是 elsewhere / path-echo 自己的读数）</div>');
    });
    env.on('#wa-xd-reset', function () {
      if (!has() || typeof WA.parallelDiff.reset !== 'function') { set('wa-xd-out', '<div class="wa-log wa-log-err">并排对照引擎未装载</div>'); return; }
      WA.parallelDiff.reset();
      LAST = null;
      set('wa-xd-out', '<div class="wa-log wa-log-ok">本台统计已清零（世界数据一条没动）</div>');
    });
    BOUND = true;
    return { ok: true, bound: true };
  }

  WA.panelParallelBlock = {
    render: render,
    bind: bind,
    /** 只读快照（给锁与诊断用；不含 DOM）。 */
    snapshot: function () {
      const r = LAST;
      return {
        has: has(), bound: BOUND, readYet: !!r,
        facets: r ? (r.facets || []).map(function (f) { return f.key; }) : [],
        comparable: r ? (r.facets || []).filter(function (f) { return f.comparable === true; }).length : 0,
        delta: r ? (r.delta || []).length : 0,
        echoes: r ? (r.echoes || []).length : 0,
        absent: r ? (r.absent || []).length : 0,
        here: (r && r.here) ? r.here.name : null,
        there: (r && r.there) ? r.there.name : null
      };
    },
    ver: VER
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/parallel-block.js', { kind: 'ui', ver: VER });
  }
})();