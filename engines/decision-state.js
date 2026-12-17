/**
 * WorldAxis engines/decision-state.js (v2.668.0) — V44-A6 创作决策的状态机（一张转换表）
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   「这条设定要不要采用」在本仓散在很多地方各写一遍：`canon` 记正史、`threads` 记线、
 *   `foreshadow` 记伏笔，每个模块都有自己的「已定 / 待定 / 作废」口径，**判定条件写在两处**
 *   （写入口查一次、读出口又查一次），两处一旦不同步，就会出现「库里是 d r o p p e d、
 *   界面还显示待定」这种最难查的病。
 *
 * ── 机制（一句说完）────────────────────────────────
 *   一张**转换表**：`TRANSITIONS` 是唯一真源，`can(from,to)` 查表回答「能不能转、要不要来源」，
 *   `required(status)` 回答「这个状态必须有哪些字段」，`apply(decision, move)` 是**唯一**的写入函数
 *   —— 校验与写入都查同一张表，不给第二处留抄口径的机会。
 *
 * ── 来源登记（只取机制，不取代码）────────────────────────────
 *   neuro-book `packages/nb-canon/src/world/decisions.ts`（AGPL-3.0）的「状态转换表是唯一真源，
 *   写入校验与授权检查都查这张表，不在两处各写一份条件」的口径。状态名、必填字段、
 *   拒绝码由本仓按自己的语义重定；没有搬它的类型定义。
 *
 * ── 八条边界 ──────────────────────────────────────────────
 *   ① **零写存档**：`apply` 回**新对象**，不改入参。
 *   ② **一张表**：任何「能不能转」的判断只能来自 `TRANSITIONS`（锁里钉：改表即改行为）。
 *   ③ **不许自环**：`from === to` 一律 `same-status`（不是「幂等成功」——静默自环会让审计失真）。
 *   ④ **必填字段按目标状态查**：`decided` 必须有结论，`superseded` 必须说被谁取代。
 *   ⑤ **要不要来源写在表里**：不在函数体里再判一次。
 *   ⑥ **拒收带原文**：每个拒绝码配一句人话（`WHY`），界面直接显示。
 *   ⑦ **不发明状态**：不认识的状态名 ⇒ `unknown-status`，不猜成 pending。
 *   ⑧ **时间由调用方给**：`apply` 不读时钟（`at` 原样带入）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.668.0';

  const STATUS = Object.freeze(['new', 'pending', 'decided', 'superseded', 'dropped']);

  /**
   * 转换表（唯一真源）。键 = 'from→to'，值 = {needsSource}。
   *   · new→pending / new→decided      首次落定
   *   · pending→decided / pending→dropped   待定落定或作废
   *   · decided→superseded             被更好的结论取代（必须说被谁取代）
   *   · decided→pending / dropped→pending   回炉重议
   *   不在表里的组合一律拒收 —— 包括所有自环。
   */
  const TRANSITIONS = Object.freeze({
    'new→pending': Object.freeze({ needsSource: false }),
    'new→decided': Object.freeze({ needsSource: true }),
    'pending→decided': Object.freeze({ needsSource: true }),
    'pending→dropped': Object.freeze({ needsSource: true }),
    'decided→superseded': Object.freeze({ needsSource: true }),
    'decided→pending': Object.freeze({ needsSource: true }),
    'dropped→pending': Object.freeze({ needsSource: false })
  });

  /** 各状态的必填字段（`source` 由接受授权时写，所以在检查之后）。 */
  const REQUIRED = Object.freeze({
    new: Object.freeze(['text']),
    pending: Object.freeze(['text']),
    decided: Object.freeze(['text', 'conclusion', 'source']),
    superseded: Object.freeze(['text', 'supersededBy', 'source']),
    dropped: Object.freeze(['text', 'source'])
  });

  const WHY = Object.freeze({
    'unknown-status': '状态名不认识 —— 不猜成待定',
    'same-status': '原地不动不是一次转换（自环会让审计失真）',
    'no-transition': '这张表里没有这个转换 —— 想加一种走法，先改表并补一条锁',
    'needs-source': '这次转换必须写明来源（谁定的）',
    'missing-field': '目标状态缺必填字段',
    'no-decision': '没有决策对象'
  });

  function str(v) { return typeof v === 'string' ? v : (v == null ? '' : String(v)); }
  function refuse(code, extra) {
    return Object.assign({ ok: false, code: code, why: WHY[code] || code }, extra || {});
  }

  function isStatus(s) { return STATUS.indexOf(str(s)) >= 0; }

  /** 能不能转：只查表。 */
  function can(from, to) {
    const a = str(from), b = str(to);
    if (!isStatus(a) || !isStatus(b)) return refuse('unknown-status', { from: a, to: b });
    if (a === b) return refuse('same-status', { from: a, to: b });
    const hit = TRANSITIONS[a + '→' + b];
    if (!hit) return refuse('no-transition', { from: a, to: b });
    return { ok: true, from: a, to: b, needsSource: hit.needsSource === true };
  }

  /** 这个状态必须有哪几个字段。 */
  function required(status) {
    const s = str(status);
    return isStatus(s) ? REQUIRED[s].slice() : null;
  }

  /**
   * 唯一写入口：把一条决策推进到 to 状态。
   *   move: {to, source, text?, conclusion?, supersededBy?, at?}
   *   返回 {ok:true, decision:<新对象>} 或 {ok:false, code, why}
   */
  function apply(decision, move) {
    const d = (decision && typeof decision === 'object') ? decision : null;
    if (!d) return refuse('no-decision');
    const m = (move && typeof move === 'object') ? move : {};
    const from = str(d.status) || 'new';
    const to = str(m.to);
    const gate = can(from, to);
    if (!gate.ok) return gate;
    if (gate.needsSource && !str(m.source)) return refuse('needs-source', { from: from, to: to });
    // 目标状态的必填字段：从 move 覆盖到 next 之后再查（查的是「写完之后」的样子）。
    const next = Object.assign({}, d, { status: to });
    const text = str(m.text), conclusion = str(m.conclusion), supersededBy = str(m.supersededBy), source = str(m.source);
    if (text) next.text = text;
    if (conclusion) next.conclusion = conclusion;
    if (supersededBy) next.supersededBy = supersededBy;
    if (source) next.source = source;
    const need = REQUIRED[to];
    for (let i = 0; i < need.length; i++) {
      const k = need[i];
      if (!str(next[k])) return refuse('missing-field', { field: k, to: to });
    }
    next.at = Number.isFinite(Number(m.at)) ? Number(m.at) : (Number.isFinite(Number(d.at)) ? Number(d.at) : 0);
    next.history = (Array.isArray(d.history) ? d.history.slice(-19) : []).concat([{ from: from, to: to, at: next.at, source: source }]);
    return { ok: true, decision: next };
  }

  function view(list) {
    const arr = Array.isArray(list) ? list : [];
    const by = {};
    for (let i = 0; i < arr.length; i++) {
      const s = str(arr[i] && arr[i].status) || 'new';
      by[s] = (by[s] || 0) + 1;
    }
    return { total: arr.length, by: by, transitions: Object.keys(TRANSITIONS).length };
  }

  WA.decisionState = {
    VERSION: VERSION, STATUS: STATUS, TRANSITIONS: TRANSITIONS, REQUIRED: REQUIRED, WHY: WHY,
    isStatus: isStatus, can: can, required: required, apply: apply, view: view,
    stat: function () { return { statuses: STATUS.length, transitions: Object.keys(TRANSITIONS).length }; }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/decision-state.js', { kind: 'engine', ver: VERSION });
  }
})();