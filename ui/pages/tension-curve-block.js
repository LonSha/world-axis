/**
 * WorldAxis ui/pages/tension-curve-block.js (v2.651.0) — OPV38-13 张力曲线（看得见）
 *
 * ── 它治什么（缺口）────────────────────────────────────────────────
 *   `engines/tension-curve.js` 把三台叙事手感机（戏势 / 悬念 / 节奏）沿轮号合成一条曲线，
 *   但在本文件之前**这条曲线没有任何一个屏幕上看得见的地方** —— 引擎有读口、页面零入口，
 *   与 v2.648.0 时间轴页开工前是同一个形态（读数在、没人摆）。
 *
 * ── 本块纪律（与 timeline / map / faces 同口径）────────────────────
 *   ① **零业务逻辑**：曲线、档、自第几轮起，全部取自 `WA.tensionCurve.curve()` /
 *      `.sample()` / `.view()`；本块不重算分数、不改档位阈值。
 *   ② **缺席即报缺口**：引擎没装载就说没装载；环里没点就说没点 —— 不画一条空轴假装
 *      「最近很平」。
 *   ③ **档是读数不是指令**：块上不出现「现在该紧一紧了」这类建议（那是 plot-gauge 的
 *      advice，口径不同，不在这里给）。
 *   ④ **只读**：本块唯一的写动作是「取一次读数」（写进引擎的进程态环，不写世界）。
 *      `sample()` 之外没有任何 `store` 调用。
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
  function has() { return !!(WA.tensionCurve && typeof WA.tensionCurve.curve === 'function'); }
  function nowAt() {
    try { if (WA.clock && typeof WA.clock.now === 'function') { const t = Number(WA.clock.now('tensionCurveBlock')); if (Number.isFinite(t)) return t; } }
    catch (e) { /* 时钟不答就退到「没有故事时刻」—— 该段会如实缺席 */ }
    return undefined;
  }

  /** 曲线缩略：一行一格，高分越高越靠上（不画轴、不装 SVG —— 只求「一眼看出走向」）。 */
  function spark(curve) {
    if (!curve.length) return '<div class="wa-dim">环里还没有点 —— 本块不替你编一条曲线</div>';
    const cells = curve.map(function (r) {
      const s = (r.score === null || r.score === undefined) ? -1 : Number(r.score);
      const h = s < 0 ? 1 : Math.max(1, Math.round(s / 10));
      const t = (s < 0 ? '无读数' : (s + ' · ' + (r.band || '')));
      return '<span title="第 ' + esc(r.round) + ' 轮：' + esc(t) + '" style="display:inline-block;width:10px;margin-right:2px;'
        + 'vertical-align:bottom;height:' + (h * 4) + 'px;background:' + (s < 0 ? '#666' : (s >= 75 ? '#c33' : (s >= 50 ? '#e80' : '#3a7'))) + ';"></span>';
    }).join('');
    return '<div class="wa-dim">最近 ' + curve.length + ' 轮（每格一轮，越高越绷）</div><div>' + cells + '</div>';
  }

  function render() {
    if (!has()) {
      return '<div class="wa-dim" id="wa-tc-absent">张力曲线缺席（engines/tension-curve.js 未装载）'
        + ' —— 这不是「最近很平」，是未能读取的项目</div>';
    }
    const v = (typeof WA.tensionCurve.view === 'function') ? (WA.tensionCurve.view() || {}) : {};
    const c = WA.tensionCurve.curve() || {};
    const head = (c.ok === true)
      ? ('当前档 <b>' + esc(c.band || '无档') + '</b>' + (c.since === null || c.since === undefined ? '' : ('（自第 ' + esc(c.since) + ' 轮起没变档）')))
      : ('读不到曲线：' + esc(c.reason || 'unknown'));
    return `<div class="wa-sec">张力曲线 · 最近 N 轮<span class="wa-dim">（三台各算一段，这里只把它们连成一条线）</span></div>
      <div class="wa-dim">戏势（tension-wakeup）· 悬念存量与到期压力（suspense-ledger）· 节奏卡顿（story-rhythm）——
        三段各自带权重、各自可读；段缺席时按在场权重归一，<b>不按 0 分算</b>。档是读数，不是建议。</div>
      <div class="wa-row">${head}</div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-tc-sample" title="取一次读数（写进引擎的进程态环，不写世界）：同轮重复采只覆盖、不追加">取一次读数</button>
        <button class="wa-btn" id="wa-tc-curve" title="看曲线：哪一轮、多少分、什么档，以及本档自第几轮起">看曲线</button>
      </div>
      ${spark(Array.isArray(c.curve) ? c.curve : [])}
      <div id="wa-tc-out" class="wa-out">${esc(v.text || '')}</div>`;
  }

  function partsHtml(parts) {
    if (!Array.isArray(parts) || !parts.length) return '<div class="wa-dim">这一次没有任何分量（不是 0 分，是这一段没有读数）</div>';
    return parts.map(function (p) {
      return '<div class="wa-item">' + esc(p.label || p.key) + '：'
        + (p.present ? ('<b>' + esc(p.value) + '</b> / 权重 ' + esc(p.weight) + (p.score === null ? '' : ' → ' + esc(p.score)))
          : '<span class="wa-dim">缺席</span>')
        + '<div class="wa-dim">' + esc(p.note || '') + '</div></div>';
    }).join('');
  }

  function bind(env) {
    if (!env || typeof env.on !== 'function') return { ok: false, reason: 'no-env' };
    const set = (typeof env.set === 'function') ? env.set : function () {};
    env.on('#wa-tc-sample', function () {
      if (!has() || typeof WA.tensionCurve.sample !== 'function') { set('wa-tc-out', '<div class="wa-log wa-log-err">张力曲线引擎未装载</div>'); return; }
      const r = WA.tensionCurve.sample({ at: nowAt() });
      if (!r || r.ok !== true) { set('wa-tc-out', '<div class="wa-log wa-log-warn">取不到读数：' + esc((r && r.reason) || 'unknown') + '</div>'); return; }
      set('wa-tc-out', '<div class="wa-log wa-log-ok">' + esc(r.text) + '</div>' + partsHtml(r.parts));
    });
    env.on('#wa-tc-curve', function () {
      if (!has()) { set('wa-tc-out', '<div class="wa-log wa-log-err">张力曲线引擎未装载</div>'); return; }
      const c = WA.tensionCurve.curve();
      if (!c || c.ok !== true) { set('wa-tc-out', '<div class="wa-log wa-log-warn">读不到曲线：' + esc((c && c.reason) || 'unknown') + '</div>'); return; }
      const rows = (c.curve || []).map(function (r) {
        return '<div class="wa-item">第 ' + esc(r.round) + ' 轮 · ' + (r.score === null ? '<span class="wa-dim">无读数</span>' : ('<b>' + esc(r.score) + '</b>'))
          + ' · ' + esc(r.band || '无档') + '</div>';
      }).join('');
      set('wa-tc-out', '<div class="wa-log wa-log-info">' + esc(c.text) + '</div>' + (rows || '<div class="wa-dim">环里还没有点</div>'));
    });
    BOUND = true;
    return { ok: true, bound: true };
  }

  WA.panelTensionCurveBlock = {
    render: render,
    bind: bind,
    /** 只读快照（给锁与诊断用；不含 DOM）。 */
    snapshot: function () {
      const c = has() ? (WA.tensionCurve.curve() || {}) : {};
      const v = has() ? (WA.tensionCurve.view() || {}) : {};
      return { has: has(), bound: BOUND, ok: c.ok === true, count: c.count || 0,
        band: (c.band === undefined ? null : c.band), since: (c.since === undefined ? null : c.since),
        last: v.last || null, text: v.text || '' };
    },
    ver: VER
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/tension-curve-block.js', { kind: 'ui', ver: VER });
  }
})();