/**
 * WorldAxis engines/payoff-deadline.js (v2.648.0) — EXV37-16 伏笔到期催收
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   `foreshadow-germination` 只判「该萌芽了」（elapsedHours 过阈值 ⇒ 破土反噬），
 *   `foreshadow-tree` 只维护四态（planted/dormant/harvested/decayed）。
 *   **两者都没有「到期未回收」这件事**：一条伏笔可以埋一辈子，
 *   玩家不碰它就永远停在 dormant —— 埋了不还，叙事没有催收的压力。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `deadline(spec)` 给每条伏笔定一个到期时刻（天 → 毫秒）；
 *   `overdue(spec)` 列出**已过到期时刻且仍未回收**的种子；
 *   `pay(spec)` 记一次回收（交 `foreshadow-tree.harvest` 那条真路径走，
 *   本模块只记「该还了 / 还了」这件事，不另造一套回收语义）。
 *
 * ── 三条纪律（与 B5 同一口径）──────────────────────────────────────
 *   1. **未设期限 ≠ 已还清**：`overdue()` 把「没定期限的种子」单列成 `unmeasured`
 *      （带 id），**不当作 0**。把没量过的当成合格，是这类催收表最典型的假绿。
 *   2. **回收幂等**：同一伏笔还第二次 ⇒ `already-paid` 拒收；不改账、不改计数。
 *   3. **口径只有一份**：种子状态读 `foreshadow-tree` 的 `tree.status`，
 *      本模块不复制四态表；`harvested` / `decayed` 都算「已离场」。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VER = '2.648.0';

  const LS_KEY = 'worldaxis_payoff_deadline_settings_v1';
  const DEF = { enabled: true, defaultDays: 30, maxRows: 80, maxDays: 3650 };
  const __REG = { key: LS_KEY, def: DEF, module: 'payoffDeadline', bounds: { defaultDays: [1, 3650], maxRows: [8, 240], maxDays: [7, 36500] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    let raw = null;
    try { raw = WA.settingsBus.read(__REG); } catch (e) { raw = null; }
    const base = Object.assign({}, DEF, raw || {});
    return WA.settingsBus.normalize ? WA.settingsBus.normalize(__REG, base) : base;
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const DAY_MS = 24 * 60 * 60 * 1000;
  const DONE = { harvested: true, decayed: true };

  function nowAt(spec) {
    const s = spec && typeof spec === 'object' ? spec : {};
    if (Number.isFinite(s.at)) return Number(s.at);
    try { return Number(WA.clock.now('payoffDeadline')) || Date.now(); } catch (e) { return Date.now(); }
  }
  function clean(v, max) {
    const t = (v == null) ? '' : String(v).trim();
    return t.length > (max || 60) ? t.slice(0, max || 60) : t;
  }
  function state() { return (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {}; }
  /** 种子面：直接读 foreshadow-tree 的那一份（不复制四态语义，只看 status 字段）。 */
  function seeds(root) {
    const s = root || state();
    const bag = (s.foreshadowTree && typeof s.foreshadowTree === 'object') ? s.foreshadowTree : null;
    const rows = (bag && Array.isArray(bag.trees)) ? bag.trees : [];
    return rows.map(function (t) {
      return { id: clean(t && t.id, 50), title: clean(t && t.title, 60), status: clean(t && t.status, 20) };
    }).filter(function (t) { return !!t.id; });
  }
  function bagOf(root) {
    const s = root || state();
    const b = (s.payoffDeadline && typeof s.payoffDeadline === 'object') ? s.payoffDeadline : {};
    if (!b.due || typeof b.due !== 'object') b.due = {};
    if (!b.paid || typeof b.paid !== 'object') b.paid = {};
    return b;
  }
  function ensure(draft) {
    if (!draft.payoffDeadline || typeof draft.payoffDeadline !== 'object') draft.payoffDeadline = {};
    const b = draft.payoffDeadline;
    if (!b.due || typeof b.due !== 'object' || Array.isArray(b.due)) b.due = {};
    if (!b.paid || typeof b.paid !== 'object' || Array.isArray(b.paid)) b.paid = {};
    return b;
  }
  function transact(fn) {
    if (!WA.store || typeof WA.store.transact !== 'function') return false;
    try { WA.store.transact(fn, 'payoffDeadline:update'); return true; } catch (e) { return false; }
  }

  const stat = { setCalls: 0, set: 0, overdueSeen: 0, paid: 0, refused: 0, lastReason: '' };

  /**
   * 定期限。
   * @param {{id?:string, days?:number, all?:boolean, at?:number}} spec
   */
  function deadline(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = (spec && typeof spec === 'object') ? spec : {};
    const at = nowAt(s);
    const days = (s.days == null) ? cfg.defaultDays : Number(s.days);
    const id = clean(s.id, 50);
    const all = s.all === true;

    if (!Number.isFinite(days) || days <= 0 || days > cfg.maxDays) {
      stat.refused++; stat.lastReason = 'bad-days';
      return { ok: false, reason: 'bad-days', days: days, allowed: [1, cfg.maxDays] };
    }
    if (!all && !id) { stat.refused++; stat.lastReason = 'missing-id'; return { ok: false, reason: 'missing-id' }; }
    const list = seeds();
    if (!list.length) { stat.refused++; stat.lastReason = 'no-seeds'; return { ok: false, reason: 'no-seeds' }; }

    stat.setCalls++;
    const set = [], skipped = [];
    const targets = all ? list : list.filter(function (t) { return t.id === id; });
    if (!targets.length) { stat.refused++; stat.lastReason = 'unknown-seed'; return { ok: false, reason: 'unknown-seed', id: id }; }

    const okWrite = transact(function (draft) {
      const b = ensure(draft);
      targets.forEach(function (t) {
        // 已回收 / 已淡忘的不设期限：给一条已经离场的种子定催收日，只会让 overdue 里全是噪音。
        if (DONE[t.status]) { skipped.push({ id: t.id, reason: 'already-closed', status: t.status }); return; }
        const prev = b.due[t.id];
        // 幂等：同一「基准时刻 + 天数」重复设置不改账（返回值里如实标 unchanged）。
        if (prev && prev.days === days) { skipped.push({ id: t.id, reason: 'unchanged', dueAt: prev.dueAt }); return; }
        const rec = { id: t.id, days: days, setAt: at, dueAt: at + Math.round(days * DAY_MS) };
        b.due[t.id] = rec;
        set.push(rec);
        if (set.length >= cfg.maxRows) return;
      });
      if (set.length > cfg.maxRows) set.length = cfg.maxRows;
      return true;
    });

    stat.set += set.length;
    stat.lastReason = set.length ? 'set' : (skipped.length ? skipped[0].reason : 'nothing-to-set');
    return { ok: okWrite, reason: set.length ? 'set' : stat.lastReason, at: at, days: days,
      set: set, skipped: skipped, source: 'foreshadow-tree' };
  }

  /**
   * 超期清单。
   * @param {{at?:number, all?:boolean}} spec
   */
  function overdue(spec) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const s = (spec && typeof spec === 'object') ? spec : {};
    const at = nowAt(s);
    const b = bagOf();
    const list = seeds();
    const rows = [], unmeasured = [], paidIds = Object.keys(b.paid);
    list.forEach(function (t) {
      if (DONE[t.status]) return;              // 已离场的不进催收清单
      if (paidIds.indexOf(t.id) >= 0) return;  // 还过的也不进
      const rec = b.due[t.id];
      if (!rec) { unmeasured.push({ id: t.id, title: t.title, status: t.status }); return; }
      if (at < rec.dueAt) return;
      rows.push({ id: t.id, title: t.title, status: t.status, dueAt: rec.dueAt,
        daysOver: Math.floor((at - rec.dueAt) / DAY_MS), days: rec.days });
    });
    rows.sort(function (x, y) { return (y.daysOver - x.daysOver) || (x.id < y.id ? -1 : 1); });
    if (rows.length > cfg.maxRows) rows.length = cfg.maxRows;
    stat.overdueSeen += rows.length;
    return { ok: true, reason: 'read', at: at, count: rows.length, rows: rows,
      unmeasured: unmeasured, unmeasuredCount: unmeasured.length, source: 'foreshadow-tree' };
  }

  /**
   * 记一次回收（幂等）。
   * @param {{id?:string, by?:string, at?:number, evidence?:string, early?:boolean}} spec
   */
  function pay(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = (spec && typeof spec === 'object') ? spec : {};
    const id = clean(s.id, 50);
    const by = clean(s.by, 40);
    if (!id) { stat.refused++; stat.lastReason = 'missing-id'; return { ok: false, reason: 'missing-id' }; }
    const hit = seeds().filter(function (t) { return t.id === id; })[0];
    if (!hit) { stat.refused++; stat.lastReason = 'unknown-seed'; return { ok: false, reason: 'unknown-seed', id: id }; }

    const at = nowAt(s);
    const b = bagOf();
    if (b.paid[id]) { stat.refused++; stat.lastReason = 'already-paid'; return { ok: false, reason: 'already-paid', id: id, paidAt: b.paid[id].at }; }
    if (DONE[hit.status]) {
      // 回收发生在引擎侧（foreshadow-tree.harvest）时本模块没记过账 —— 如实报「源头已离场、这里没账」。
      stat.refused++; stat.lastReason = 'source-closed';
      return { ok: false, reason: 'source-closed', id: id, status: hit.status };
    }

    const rec = b.due[id] || null;
    const wasOverdue = !!(rec && at >= rec.dueAt);
    let wrote = false;
    wrote = transact(function (draft) {
      const bb = ensure(draft);
      if (bb.paid[id]) return true;   // 事务内二次幂等（并发重入也只落一次）
      bb.paid[id] = { id: id, at: at, by: by || '', evidence: clean(s.evidence, 120),
        wasOverdue: wasOverdue, daysOver: wasOverdue ? Math.floor((at - rec.dueAt) / DAY_MS) : 0 };
      return true;
    });
    if (!wrote) { stat.refused++; stat.lastReason = 'store-unavailable'; return { ok: false, reason: 'store-unavailable' }; }

    stat.paid++;
    stat.lastReason = wasOverdue ? 'paid-overdue' : 'paid';
    return { ok: true, reason: wasOverdue ? 'paid-overdue' : 'paid', id: id, at: at,
      wasOverdue: wasOverdue, daysOver: wasOverdue ? Math.floor((at - rec.dueAt) / DAY_MS) : 0 };
  }

  /** 只读汇总：给页面与诊断用的一个口。 */
  function read(spec) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const o = overdue(spec);
    if (o.ok !== true) return o;
    const b = bagOf();
    const list = seeds();
    const paidIds = Object.keys(b.paid);
    return { ok: true, at: o.at,
      seeds: list.length,
      // due = 定过期限 **且** 还没还的（还过的不该继续占「待收」的名额：
      //   否则 overdue 归零、due 仍挂着，两个数自相矛盾）。
      due: list.filter(function (t) { return !!b.due[t.id] && !DONE[t.status] && paidIds.indexOf(t.id) < 0; }).length,
      paid: paidIds.length,
      overdue: o.count, overdueRows: o.rows,
      unmeasured: o.unmeasured, unmeasuredCount: o.unmeasuredCount,
      source: 'foreshadow-tree' };
  }
  function statView() { return Object.assign({}, stat); }

  WA.payoffDeadline = { deadline: deadline, overdue: overdue, pay: pay, read: read, stat: statView, ver: VER };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/payoff-deadline.js', { kind: 'engine', ver: VER });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/payoff-deadline 已加载（' + VER + '）');
})();
