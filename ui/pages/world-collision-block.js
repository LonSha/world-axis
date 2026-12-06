/**
 * WorldAxis ui/pages/world-collision-block.js (v2.648.0) — OPV37-15 世界页「这几天同时发生了什么」
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   `parallel-events` 记得住「同一时段还发生了哪几件事」，`event-collision` 现在能给出
 *   全序与被打断项 —— 但**世界页上没有这一块**：玩家打开世界页，只看到一条主线，
 *   别处同时进行的事一件不显示，「同时发生」在画面上等于不存在。
 *
 * ── 本块的纪律（与 map / timeline 同一口径）────────────────────────
 *   ① **零业务逻辑**：顺序一律取 `eventCollision.order()` 的裁决结果；本块不自己排、
 *      不按 startedAt 冒充「谁该先演」。
 *   ② **裁决缺席不许冒充**：`event-collision` 没装载时，按开始时间排**且明说未裁决** ——
 *      两者在画面上必须不同形（这正是「看起来正常、实际没裁决」那一族）。
 *   ③ **被打断项可见**：裁决里被挤到后面的每一件，都要在行上落一个「被打断」标记。
 *   ④ **缺席即报缺口**：并行事件引擎没装载就点名文件，不返回空列表假装「这几天没事」。
 *   ⑤ 纯只读：`eventCollision.order()` 默认不落痕（trace 只在显式请求时写），本块不传 trace。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VER = '2.648.0';
  function esc(s) {
    return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) {
      if (c === '<') return '&lt;';
      if (c === '>') return '&gt;';
      if (c === '&') return '&amp;';
      return String.fromCharCode(38) + 'quot;';
    });
  }
  function safe(fn, fallback) { try { return fn(); } catch (e) { return fallback; } }
  function gap(id, text) { return '<div class="wa-dim" id="' + id + '">' + esc(text) + '</div>'; }
  function storeState() { return safe(function () { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }, {}); }
  /** 并行事件里的在场者是**名字**；身份等级从 store.people 读（没有就 0，不编）。 */
  function personOf(s, name) {
    const p = (s && s.people && s.people[String(name)]) || null;
    return { who: String(name == null ? '' : name), status: Number(p && p.status) || 0 };
  }

  /** 取数 + 裁决。**不写任何东西**（order 默认不落痕）。 */
  function collect() {
    if (!WA.parallelEvents || typeof WA.parallelEvents.active !== 'function') {
      return { ok: false, reason: 'parallel-absent' };
    }
    let act = safe(function () { return WA.parallelEvents.active(); }, null);
    if (!Array.isArray(act)) return { ok: false, reason: 'parallel-unreadable' };
    const s = storeState();
    const list = act.map(function (r) {
      const x = r || {};
      return { id: String(x.id || ''), title: String(x.title || ''),
        location: String(x.location || ''),
        span: (typeof x.span === 'number' && isFinite(x.span)) ? x.span : null,
        startedAt: Number(x.startedAt) || 0,
        persons: (Array.isArray(x.persons) ? x.persons : []).map(function (p) { return personOf(s, p); }) };
    }).filter(function (r) { return r.id; });
    if (!list.length) return { ok: true, empty: true, rows: [] };
    if (!WA.eventCollision || typeof WA.eventCollision.order !== 'function') {
      // 不许拿开始时间冒充裁决：排出来，但整块明说「未裁决」。
      const byStart = list.slice().sort(function (a, b) {
        return (a.startedAt - b.startedAt) || (a.id < b.id ? -1 : 1);
      });
      return { ok: true, ranked: false, reason: 'collision-absent', rows: byStart };
    }
    const o = safe(function () { return WA.eventCollision.order(list); }, null);
    if (!o || o.ok !== true) {
      return { ok: false, reason: (o && o.reason) || 'order-refused', rows: list };
    }
    const byId = {};
    list.forEach(function (r) { byId[r.id] = r; });
    const cut = {};
    (o.interrupted || []).forEach(function (x) { if (x && x.id) cut[x.id] = x; });
    const rows = (o.rows || []).map(function (r) {
      const src = byId[r.id] || {};
      return { at: r.at, id: r.id, title: r.title || src.title || '',
        location: src.location || '',
        persons: (src.persons || []).map(function (p) { return p.who; }),
        why: String(r.why || ''),
        cut: !!cut[r.id] };
    });
    return { ok: true, ranked: true, rows: rows, interrupted: o.interrupted || [], count: o.count };
  }

  function rowHtml(r, ranked) {
    return '<li class="wa-wc-row" data-at="' + esc(r.at) + '" data-id="' + esc(r.id) + '"'
      + (r.cut ? ' data-cut="1"' : '') + '>'
      + '<span class="wa-wc-at">' + esc(r.at) + '</span>'
      + '<span class="wa-wc-title">' + esc(r.title) + '</span>'
      + (r.location ? '<span class="wa-wc-where">@' + esc(r.location) + '</span>' : '')
      + (r.persons && r.persons.length ? '<span class="wa-wc-who">' + esc(r.persons.join('、')) + '</span>' : '')
      + (ranked && r.why ? '<span class="wa-wc-why">' + esc(r.why) + '</span>' : '')
      + (r.cut ? '<span class="wa-wc-cut">被打断</span>' : '')
      + '</li>';
  }

  function render() {
    const c = collect();
    let html = '<section class="wa-sec">这几天同时发生了什么</section>';
    if (!c.ok) {
      if (c.reason === 'parallel-absent') {
        return html + gap('wa-wc-parallel-absent',
          '并行事件引擎缺席（engines/parallel-events.js 未装载）—— 这不是「这几天没同时发生什么」，是读数缺口');
      }
      return html + gap('wa-wc-refused', '并行事件读数拒读：' + c.reason
        + ' —— 不拿空列表冒充「这几天只有一条线」');
    }
    if (c.empty) {
      return html + '<div class="wa-dim" id="wa-wc-empty">没有并行事件在跑 —— 这几天确实只有一条线（这不是「没有记录」，是真没别的事）</div>';
    }
    if (!c.ranked) {
      html += '<div class="wa-dim wa-wc-unranked-note" id="wa-wc-unranked">未裁决（engines/event-collision.js 未装载）'
        + '：这里按开始时间排，不是按「谁该先演」—— 顺序仅供参考</div>';
    }
    html += '<ol class="wa-wc-list">' + c.rows.map(function (r, i) {
      return rowHtml(Object.assign({ at: r.at == null ? (i + 1) : r.at }, r), c.ranked === true);
    }).join('') + '</ol>';
    if (c.ranked && c.interrupted.length) {
      html += '<div class="wa-dim" id="wa-wc-cut-note">被打断 ' + c.interrupted.length
        + ' 件：同一时段只演一件，它们排到了后面</div>';
    }
    return html;
  }

  WA.panelWorldCollisionBlock = {
    render: render,
    /** 只读快照（给锁与诊断用；不含 DOM）。 */
    snapshot: function () {
      const c = collect();
      return {
        ok: c.ok === true, ranked: c.ranked === true, empty: c.empty === true,
        reason: c.reason || '', count: c.count || (c.rows ? c.rows.length : 0),
        cut: c.interrupted ? c.interrupted.length : 0
      };
    },
    ver: VER
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/world-collision-block.js', { kind: 'ui', ver: VER });
  }
})();