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
  function canSet() { return !!(WA.parallelDiff && typeof WA.parallelDiff.getSettings === 'function'
    && typeof WA.parallelDiff.setSettings === 'function'); }
  /** 登记表声明的区间 → 控件 min/max（界面能拖到的范围 == 引擎接受的契约）。 */
  function boundsOf(key, k, fb) {
    try {
      if (WA.settingsBus && typeof WA.settingsBus.boundsOf === 'function') {
        const b = WA.settingsBus.boundsOf(key) || {};
        if (Array.isArray(b[k])) return b[k];
      }
    } catch (e) { /* 读不到区间就退回面板默认 —— 不假装「任意值都收」 */ }
    return fb;
  }
  const LS_KEY = 'worldaxis_paralleldiff_settings_v1';
  /** 本台设置区（v2.652.0）。缺口同 era-block：设置键注册了、产品面零调用 ⇒ 玩家改不到。 */
  function settingsHtml() {
    if (!has()) return '';
    if (!canSet()) {
      return '<div class="wa-sec" style="font-weight:600">本台设置</div>'
        + '<div class="wa-dim" id="wa-xd-set-absent">并排对照引擎的读写口缺席'
        + '（getSettings / setSettings 未导出）—— 这不是「设置都合适」，是入口缺口</div>';
    }
    let cfg = null;
    try { cfg = WA.parallelDiff.getSettings(); } catch (e) { cfg = null; }
    if (!cfg) {
      return '<div class="wa-sec" style="font-weight:600">本台设置</div>'
        + '<div class="wa-dim" id="wa-xd-set-absent">读设置失败（getSettings 抛错）'
        + ' —— 拿不到现值就不给控件，免得拖一下就写错数</div>';
    }
    const mr = boundsOf(LS_KEY, 'maxRows', [2, 40]);
    return `<div class="wa-sec" style="font-weight:600">本台设置</div>
      <div class="wa-dim">回声最多留几行是<b>内容取舍</b>（未走之路的回声整表截断）——
        原先由实现替你定死（设置键注册了但没有入口）。保存走 <code>parallelDiff.setSettings</code>。</div>
      <label class="wa-node"><input type="checkbox" id="wa-xd-set-enabled" aria-label="并排对照读数开关" ${cfg.enabled ? 'checked' : ''}/><span class="wa-node-label">本台读数开关（关掉后「并排读」会如实报没读）</span></label>
      <div class="wa-set-row"><span>回声最多留 <b id="wa-xd-set-maxrowsv">${esc(cfg.maxRows)}</b> 行</span><input type="range" min="${mr[0]}" max="${mr[1]}" value="${esc(cfg.maxRows)}" aria-label="回声最多留几行" id="wa-xd-set-maxrows" class="wa-range"/></div>
      <div class="wa-row"><button class="wa-btn" id="wa-xd-set-save" title="保存本台设置（唯一写口 parallelDiff.setSettings；失败会如实报）">保存本台设置</button></div>
      <div id="wa-xd-set-out" class="wa-out"></div>`;
  }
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
      <div id="wa-xd-out" class="wa-out"></div>
      ${settingsHtml()}`;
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
    // ── 本台设置（v2.652.0）：滑块只改屏上数字，「保存」才是唯一写口。 ──
    const link = function (id, vid) {
      const el = typeof document !== 'undefined' && document.getElementById ? document.getElementById(id) : null;
      if (!el) return;
      el.oninput = function () {
        const v = document.getElementById(vid);
        if (v) v.textContent = el.value;
      };
    };
    link('wa-xd-set-maxrows', 'wa-xd-set-maxrowsv');
    env.on('#wa-xd-set-save', function () {
      const say = function (html) { set('wa-xd-set-out', html); };
      if (!canSet()) {
        say('<div class="wa-log wa-log-err">保存失败：并排对照引擎的读写口缺席（getSettings / setSettings 未导出）</div>');
        return;
      }
      const g = function (id) {
        const el = typeof document !== 'undefined' && document.getElementById ? document.getElementById(id) : null;
        return el || null;
      };
      const en = g('wa-xd-set-enabled');
      const mr = g('wa-xd-set-maxrows');
      let r = null;
      try {
        r = WA.parallelDiff.setSettings({
          enabled: en ? !!en.checked : true,
          maxRows: +((mr && mr.value) || 12) || 12
        });
      } catch (e) {
        say('<div class="wa-log wa-log-err">保存失败：setSettings 抛错（'
          + esc(String(e && e.message || e)) + '）—— 改动未生效</div>');
        return;
      }
      if (r && r.ok === false) {
        say('<div class="wa-log wa-log-err">保存失败：' + esc(r.reason || '未落盘') + '（改动未生效）</div>');
        return;
      }
      let now = null;
      try { now = WA.parallelDiff.getSettings(); } catch (e2) { now = null; }
      if (!now) {
        say('<div class="wa-log wa-log-warn">已提交，但回读失败 —— 不敢说已生效</div>');
        return;
      }
      say('<div class="wa-log wa-log-ok">✓ 已保存（回声最多 ' + esc(now.maxRows) + ' 行'
        + (now.enabled ? '' : ' · 本台读数已关') + '）</div>'
        + '<div class="wa-dim">下一次「并排读」就按新上限截断（世界数据一条没动）。</div>');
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
        settings: canSet(),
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