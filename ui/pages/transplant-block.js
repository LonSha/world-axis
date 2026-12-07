/**
 * WorldAxis ui/pages/transplant-block.js (v2.651.0) — OPV38-18 搬运与撤回（分支比较页）
 *
 * ── 它治什么（缺口）────────────────────────────────────────────────
 *   分支比较页此前只能**看**差异（语义比较 / 三方比较 / 面清单 / 只读移植计划）。
 *   `engines/transplant-write.js` 把「把另一条线的一件事搬进某人脑子里」做成了带握手
 *   的一次事务（预演 → 点头 → 落笔 → 回执 → 可撤），但屏幕上没有这个按钮。
 *
 * ── 本块纪律 ───────────────────────────────────────────────────────
 *   ① **零业务逻辑**：预演走 `draft()`，落笔走 `commit()`，撤回走 `undo()` ——
 *      本块不自己算清晰度、不自己改 store、不自己判能不能撤。
 *   ② **两步确认是界面的责任**：`draft()` 记住了这组输入的签名，未对照过的输入
 *      **第一次点「搬」只出代价、不落笔**（引擎那边 `needsConfirm` 也拦一道）。
 *      两道拦不是冗余：一道防误触，一道防绕过界面直调。
 *   ③ **回退照实说**：owner 没有删口，回退是本台精确改容器 —— 页面上写明这条，
 *      避免「能撤」被理解成「世界线回滚」。
 *   ④ **零落盘**：全文件无 localStorage、无 `store.transact`（写全在引擎里）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VER = '2.651.0';
  let BOUND = false, PENDING = '', LAST = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) {
      if (c === '<') return '&lt;';
      if (c === '>') return '&gt;';
      if (c === '&') return '&amp;';
      return String.fromCharCode(38) + 'quot;';
    });
  }
  function has() { return !!(WA.transplantWrite && typeof WA.transplantWrite.commit === 'function'); }
  function val(id) {
    try {
      const el = document.getElementById(id);
      return (el && typeof el.value === 'string') ? el.value.trim() : '';
    } catch (e) { return ''; }
  }
  function readSpec() {
    const d = Number(val('wa-tw-depth'));
    return {
      actorId: val('wa-tw-actor'), sourceBranch: val('wa-tw-branch'),
      factText: val('wa-tw-fact'),
      divergenceDepth: (Number.isFinite(d) && d > 0) ? d : undefined
    };
  }
  function sigOf(s) {
    return [s.actorId || '', s.sourceBranch || '', s.factText || '', s.divergenceDepth || 1].join('\u0001');
  }

  function histRows() {
    if (!has() || typeof WA.transplantWrite.history !== 'function') return '';
    const h = WA.transplantWrite.history() || {};
    return (h.rows || []).map(function (r) {
      return '<div class="wa-item"><b>' + esc(r.actorId) + '</b> ← 「' + esc(r.factText) + '」'
        + (r.undone ? '<span class="wa-dim">（已撤）</span>' : '')
        + '<div class="wa-dim">回执 ' + esc(r.id) + ' · 清晰度 ' + esc(r.clarity === null ? '?' : r.clarity)
        + ' · ' + esc(r.undoBy) + '</div></div>';
    }).join('') || '<div class="wa-empty">还没有搬过（本台账只记本台搬的，重开就空 —— 真源在角色记忆池里）</div>';
  }

  function render() {
    if (!has()) {
      return '<div class="wa-dim" id="wa-tw-absent">搬运与撤回缺席（engines/transplant-write.js 未装载）'
        + ' —— 这不是「没什么可搬」，是读数缺口</div>';
    }
    const r = LAST;
    return `<div class="wa-sec">搬运与撤回<span class="wa-dim">（把另一条线的一件事搬进某人脑子 · 可撤）</span></div>
      <div class="wa-dim">先「对照」看代价（清晰度 / dissonance / 占一格记忆），再「搬这一支」落笔。
        落笔仍走 <b>branch-transplant</b> 自己的写口（本台不另立一套植入逻辑）。
        <b>撤回</b>是精确摘回那条记忆并把 dissonance 减回 —— 它<b>不</b>回滚世界线，
        已写进正文的因果不会因此消失。</div>
      <div class="wa-row">
        <input id="wa-tw-actor" class="wa-input" placeholder="把记忆给谁（角色 id）" maxlength="60"/>
        <input id="wa-tw-branch" class="wa-input" placeholder="从哪条线搬（src 存档 / 分支名）" maxlength="60"/>
      </div>
      <div class="wa-row">
        <input id="wa-tw-fact" class="wa-input" placeholder="搬什么（一句话事实）" maxlength="200"/>
        <input id="wa-tw-depth" class="wa-input wa-num" type="number" min="1" step="1" placeholder="分歧深度（可空=1）"/>
      </div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-tw-draft" title="只出对照：清晰度 / dissonance 代价 / 可撤性（本按钮零世界写）">对照</button>
        <button class="wa-btn" id="wa-tw-commit" title="落笔：未对照过的输入第一次点只出代价；对照过再点才真写（请求真的内存写入）">搬这一支</button>
        <input id="wa-tw-rc" class="wa-input" placeholder="回执 id（可空=撤最近一条）" maxlength="60"/>
        <button class="wa-btn wa-mini" id="wa-tw-undo" title="按回执精确摘回记忆并减回 dissonance（超窗口/已被挤出会如实失败）">撤回</button>
      </div>
      <div class="wa-sec" style="font-weight:600">本台回执（只记本台搬的）</div>
      <div class="wa-list">${histRows()}</div>
      ${r && r.wrote === true ? ('<div class="wa-log wa-log-ok">' + esc(r.text) + '</div>') : ''}
      <div id="wa-tw-out" class="wa-out"></div>`;
  }

  function bind(env) {
    if (!env || typeof env.on !== 'function') return { ok: false, reason: 'no-env' };
    const set = (typeof env.set === 'function') ? env.set : function () {};
    env.on('#wa-tw-draft', function () {
      if (!has()) { set('wa-tw-out', '<div class="wa-log wa-log-err">搬运引擎未装载</div>'); return; }
      const spec = readSpec();
      const res = WA.transplantWrite.draft(spec);
      if (!res || res.ok !== true) {
        PENDING = '';
        set('wa-tw-out', '<div class="wa-log wa-log-warn">对照跑不起来：'
          + esc(((res && res.gaps) || []).join(' / ') || (res && res.reason) || 'unknown')
          + '（缺件不补 —— 缺什么就是缺什么）</div>');
        return;
      }
      PENDING = sigOf(spec);
      const p = res.plan || {};
      set('wa-tw-out', '<div class="wa-log wa-log-info">' + esc(res.text) + '</div>'
        + '<div class="wa-dim">代价：dissonance +' + esc(p.cost && p.cost.dissonance)
        + ' · ' + esc(p.cost && p.cost.memorySlot) + '</div>'
        + '<div class="wa-dim">可撤性：' + esc(p.reversibility) + '</div>'
        + '<div class="wa-dim">这一组输入已对照过 —— 再点「搬这一支」即落笔（改过输入要重新对照）。</div>');
    });
    env.on('#wa-tw-commit', function () {
      if (!has()) { set('wa-tw-out', '<div class="wa-log wa-log-err">搬运引擎未装载</div>'); return; }
      const spec = readSpec();
      const sig = sigOf(spec);
      const confirmed = (sig === PENDING && PENDING !== '');
      const res = WA.transplantWrite.commit(Object.assign({}, spec, { confirm: confirmed }));
      if (res && res.needsConfirm) {
        PENDING = sig;
        LAST = res;
        const p = res.plan || {};
        set('wa-tw-out', '<div class="wa-log wa-log-warn">还没落笔：' + esc(res.text) + '</div>'
          + '<div class="wa-dim">这次会付：清晰度 ' + esc(p.clarity) + ' · dissonance +'
          + esc(p.cost && p.cost.dissonance) + ' —— 再点一次「搬这一支」才写。</div>');
        return;
      }
      PENDING = '';
      LAST = res || null;
      if (!res || res.ok !== true) {
        set('wa-tw-out', '<div class="wa-log wa-log-err">没搬成：'
          + esc((res && (res.detail || res.hint || res.reason)) || 'unknown')
          + (res && res.ownerReason ? '（owner 理由：' + esc(res.ownerReason) + '）' : '') + '</div>');
        return;
      }
      const rc = res.receipt || {};
      set('wa-tw-out', '<div class="wa-log wa-log-ok">' + esc(res.text) + '</div>'
        + '<div class="wa-dim">回执：' + esc(rc.id) + '（撤回答这个 id）'
        + (res.drift ? ' · 实写清晰度与预演差 ' + esc(res.drift) + '（以实写为准）' : '') + '</div>');
    });
    env.on('#wa-tw-undo', function () {
      if (!has()) { set('wa-tw-out', '<div class="wa-log wa-log-err">搬运引擎未装载</div>'); return; }
      const id = val('wa-tw-rc') || ((LAST && LAST.receipt && LAST.receipt.id) || '');
      const res = WA.transplantWrite.undo(id);
      LAST = res || null;
      if (!res || res.ok !== true) {
        set('wa-tw-out', '<div class="wa-log wa-log-warn">没撤成：'
          + esc((res && (res.detail || res.hint || res.reason)) || 'unknown') + '</div>');
        return;
      }
      set('wa-tw-out', '<div class="wa-log wa-log-ok">' + esc(res.text) + '</div>'
        + '<div class="wa-dim">撤的是记忆条目与那 5 点 dissonance —— 世界线本身没有回滚。</div>');
    });
    BOUND = true;
    return { ok: true, bound: true };
  }

  WA.panelTransplantBlock = {
    render: render,
    bind: bind,
    /** 只读快照（给锁与诊断用；不含 DOM）。 */
    snapshot: function () {
      const h = (has() && typeof WA.transplantWrite.history === 'function')
        ? (WA.transplantWrite.history() || {}) : {};
      const rows = h.rows || [];
      return {
        has: has(), bound: BOUND, pending: PENDING !== '',
        receipts: rows.length,
        undone: rows.filter(function (r) { return r.undone === true; }).length,
        lastWrote: !!(LAST && LAST.wrote === true),
        lastOk: !!(LAST && LAST.ok === true)
      };
    },
    ver: VER
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/transplant-block.js', { kind: 'ui', ver: VER });
  }
})();