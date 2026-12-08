/**
 * WorldAxis ui/pages/pace-block.js (v2.651.0) — OPV38-14 调张弛（做得到）
 *
 * ── 它治什么（缺口）────────────────────────────────────────────────
 *   `engines/pace-write.js` 把「缓一缓 / 稳着来 / 紧一紧」翻成 `story-tone` 的倾向档并真落盘，
 *   但在本文件之前**没有任何一个屏幕上有这个旋钮** —— 玩家只能读正文，不能显式说
 *   「这里我要缓一缓」。本块把三档摆出来，并把「拨完落成什么」逐句回报。
 *
 * ── 本块纪律 ───────────────────────────────────────────────────────
 *   ① **零业务逻辑**：三档清单取自 `WA.paceWrite.plan()`，拨动用 `WA.paceWrite.setPace()`，
 *      当前档取自 `WA.paceWrite.current()` —— 本块没有第三套枚举、不自己写 store。
 *   ② **不藏 `tragic`**：`plan().excluded` 里有它，页面上逐字说明「为什么手感里没有悲剧档」
 *      —— 藏起来等于让玩家以为「拨到最紧就是悲剧」。
 *   ③ **拒收照实说**：`owner-rejected` / `owner-absent` / `bad-value` 三种回话各一句，
 *      不把「没落成」渲染成「已生效」。
 *   ④ **台账不冒充真源**：`history()` 只是本进程的交互痕迹，块上明写「真源是 story-tone 的行表」。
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
  function has() { return !!(WA.paceWrite && typeof WA.paceWrite.setPace === 'function'); }
  /**
   * 三档按钮的 id 唯一派生点（v2.652.0）。
   *   渲染与绑定都读它 —— 这样「拼出来的 id」只存在于一处，静态面因此能看见**真 id**，
   *   而不是看见一个前缀碎片（详见 bind() 里那段注释）。
   *   取值为三枚字面量，防止有人把它又改回字符串拼接而不自知：门禁只认字面量。
   */
  function btnId(key) {
    if (key === 'loosen') return 'wa-pw-loosen';
    if (key === 'steady') return 'wa-pw-steady';
    if (key === 'tighten') return 'wa-pw-tighten';
    return 'wa-pw-' + String(key == null ? '' : key);   // 未知档位：不猜，也不冒充三档之一
  }

  function curLine() {
    if (!has() || typeof WA.paceWrite.current !== 'function') return '此刻读不到（pace-write 未装载）';
    const c = WA.paceWrite.current();
    if (!c || c.ok !== true) return '此刻读不到：' + esc((c && (c.hint || c.reason)) || 'unknown');
    if (c.pace) {
      return '此刻 <b>' + esc(c.paceCn) + '</b>（story-tone = ' + esc(c.tone) + (c.explicit ? '，你设的' : '，默认值') + '）';
    }
    return '此刻 <b>' + esc(c.tone) + '</b>：' + esc(c.note || '');
  }

  function render() {
    if (!has()) {
      return '<div class="wa-dim" id="wa-pw-absent">调张弛缺席（engines/pace-write.js 未装载）'
        + ' —— 这不是「此刻手感刚好」，是未能读取的项目</div>';
    }
    const p = (typeof WA.paceWrite.plan === 'function') ? (WA.paceWrite.plan() || {}) : {};
    const rows = (p.rows || []).map(function (r) {
      return '<button class="wa-btn" id="' + esc(btnId(r.key)) + '" title="' + esc(r.why) + '">' + esc(r.cn) + '</button>';
    }).join('');
    const ex = (p.excluded || []).map(function (x) {
      return esc(x.tone) + '：' + esc(x.why);
    }).join('；');
    return `<div class="wa-sec">调张弛<span class="wa-dim">（这一段我想缓一缓 / 紧一紧）</span></div>
      <div class="wa-dim">三档手感翻成 <b>story-tone</b> 的倾向档后真落盘（写路径仍是 owner 自己的 transact）。
        本块不自己写 store，也不改 owner 的枚举 —— owner 拒收就照实说没落成。</div>
      <div class="wa-row">${curLine()}</div>
      <div class="wa-row">${rows}</div>
      <div class="wa-dim">质感说明：${(p.rows || []).map(function (r) { return esc(r.cn) + ' → ' + esc(r.tone); }).join(' · ')}</div>
      ${ex ? ('<div class="wa-dim">刻意不在手感里：' + ex + '</div>') : ''}
      <div id="wa-pw-out" class="wa-out"></div>`;
  }

  function bind(env) {
    if (!env || typeof env.on !== 'function') return { ok: false, reason: 'no-env' };
    const set = (typeof env.set === 'function') ? env.set : function () {};
    const plan = (has() && typeof WA.paceWrite.plan === 'function') ? (WA.paceWrite.plan() || {}) : {};
    (plan.rows || []).forEach(function (r) {
      // v2.652.0：选择器由**拼接**改成**与渲染共用一个派生函数**。
      //   病（现场读数）：`env.on('#wa-pw-' + r.key, …)` 是拼接字符串，而
      //   `tests/ui-wire-audit.js` 的引用面是**字面量**正则 `'#([\w-]+)'` —— 它把前缀
      //   `wa-pw-` 当成一个 id 收进引用面。于是两个后果同时成立，而且互相掩护：
      //     ① 引用面多出一个永不存在的控件 `wa-pw-`（UI_BINDINGS 报「未登记」恒红）；
      //     ② 真渲染出来的三枚 `wa-pw-loosen / steady / tighten` **从不出现在引用面**，
      //        于是「渲染了但没登记」在这一页上永远查不出来 —— 而门禁能抓别页漏登记，
      //        靠的正是「引用面写成字面量」这条前提。
      //   故 id 由 `btnId()` 一处派生：渲染与绑定都读它，拼接只在这一个函数里。
      env.on('#' + btnId(r.key), function () {
        if (!has()) { set('wa-pw-out', '<div class="wa-log wa-log-err">调张弛引擎未装载</div>'); return; }
        const res = WA.paceWrite.setPace({ pace: r.key });
        if (!res || res.ok !== true) {
          set('wa-pw-out', '<div class="wa-log wa-log-warn">没落成：' + esc((res && (res.hint || res.detail || res.reason)) || 'unknown') + '</div>');
          return;
        }
        const log = (typeof WA.paceWrite.history === 'function') ? (WA.paceWrite.history(5) || {}) : {};
        const rows = (log.rows || []).map(function (x) {
          return '<div class="wa-item">' + esc(x.paceCn) + ' → ' + esc(x.tone) + '（' + esc(x.who || '*') + '）'
            + (x.why ? '<div class="wa-dim">为什么：' + esc(x.why) + '</div>' : '') + '</div>';
        }).join('');
        set('wa-pw-out', '<div class="wa-log wa-log-ok">' + esc(res.text) + '</div>'
          + '<div class="wa-dim">原始记录：story-tone 的行表（本台账只是本进程的交互痕迹，重开就空）</div>'
          + (rows || ''));
      });
    });
    BOUND = true;
    return { ok: true, bound: true };
  }

  WA.panelPaceBlock = {
    render: render,
    bind: bind,
    /** 只读快照（给锁与诊断用；不含 DOM）。 */
    snapshot: function () {
      const cur = (has() && typeof WA.paceWrite.current === 'function') ? (WA.paceWrite.current() || {}) : {};
      const p = (has() && typeof WA.paceWrite.plan === 'function') ? (WA.paceWrite.plan() || {}) : {};
      const h = (has() && typeof WA.paceWrite.history === 'function') ? (WA.paceWrite.history(5) || {}) : {};
      return { has: has(), bound: BOUND,
        paces: (p.rows || []).map(function (r) { return r.key; }),
        excluded: (p.excluded || []).map(function (r) { return r.tone; }),
        current: { ok: cur.ok === true, pace: cur.pace || null, tone: cur.tone || null, explicit: cur.explicit === true },
        logCount: h.count || 0 };
    },
    ver: VER
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/pace-block.js', { kind: 'ui', ver: VER });
  }
})();