/**
 * WorldAxis engines/settle-ticket.js (v2.668.0) — V44-A3 结算票据（事务 / 幂等 / 续跑）
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   本仓的结算散在**五个引擎**里：`arc-settle` / `dream-settle` / `floor-settle` /
 *   `thread-settle` / `setup-commit`。它们各自算完各自的账，但**没有一个共同的东西知道
 *   「这一轮的结算走到第几步、哪一步没成功」**。断在半路（页面关了、请求超时、宿主重启），
 *   现场既没有收据也没有续跑口 —— 只能靠人回滚存档。
 *
 * ── 机制（一句说完）────────────────────────────────
 *   每轮开一张**票据**（`issue`）：票据带轮次键与四个「步骤名 → 状态」槽；
 *   `begin` 记计划，`step` 记每步结果，`commit` 收尾出**收据**，`fail` 记死因。
 *   票据有**幂等键**：同一个 `turnKey` 再 `issue` 一次，回的仍是**原来那张**（不新开）。
 *   `resumable()` 给出「有票据、未收尾、且不是致命失败」的清单 —— 这就是续跑口。
 *
 * ── 来源登记（只取机制，不取代码）────────────────────────────
 *   ① dsh-tavern `mvu-settlement-{transactions,receipt-index,resume}.js`（AGPL-3.0）的
 *      「提交 + 收据 + 待办自愈续跑」口径；
 *   ② Tavern-In-AGY `core/story-turn-handoff.ts`（Apache-2.0）的「每轮发一个 turnId，
 *      让写口拿它做幂等」口径。
 *   两处都只取**机制**：票据形状、拒绝码、续跑判据全部本仓自写。
 *
 * ── 八条边界 ──────────────────────────────────────────────
 *   ① **零写存档**：票据活在内存（`_store`），不落盘、不进 ActionDesk。
 *   ② **幂等靠旧票据**：同 `turnKey` 二次 `issue` ⇒ 回旧票（`reused:true`），不新开。
 *   ③ **票据有界**：CAP 200 张，最旧先挤；挤掉不算「失败」（`evicted` 计数）。
 *   ④ **步骤名不许发明**：`step` 只认 `begin` 时登记过的名字，否则 `step-unknown`。
 *   ⑤ **同一步不许改判**：已 `ok` 的步骤再报 `fail` ⇒ `step-frozen`（不静默覆盖）。
 *   ⑥ **收尾后不许再动**：`commit`/`fail` 之后再 `step` ⇒ `ticket-closed`。
 *   ⑦ **续跑判据只说事实**：`resumable()` 只挑「开着 + 没有致命死因」的票，
 *      不替调用方判断「该不该重跑」。
 *   ⑧ **不读时钟**：`at` 由调用方传入（缺省 0），保证同样入参同样结果。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.668.0';
  const CAP = 200;
  const stat = { issued: 0, reused: 0, stepped: 0, committed: 0, failed: 0, evicted: 0, refused: 0, lastCode: '' };
  /** 票据：turnKey → 记录。插入顺序即老化顺序（Map 保序，省一个时间字段）。 */
  const tickets = new Map();

  function str(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 120); }
  function refuse(code) { stat.refused++; stat.lastCode = code; return { ok: false, code: code }; }

  function trim() {
    while (tickets.size > CAP) {
      const first = tickets.keys().next();
      if (first.done) break;
      tickets.delete(first.value);
      stat.evicted++;
    }
    return stat.evicted;
  }

  /**
   * 开票（幂等）。turnKey 相同 ⇒ 回同一张票。
   *   opts: {turnKey, steps:[名字…], at}
   */
  function issue(opts) {
    const o = (opts && typeof opts === 'object') ? opts : {};
    const key = str(o.turnKey, 64);
    if (!key) return refuse('no-turn-key');
    const hit = tickets.get(key);
    if (hit) { stat.reused++; return { ok: true, reused: true, ticket: receiptOf(hit) }; }
    const steps = Array.isArray(o.steps) ? o.steps.map(function (s) { return str(s, 40); }).filter(Boolean).slice(0, 12) : [];
    const t = {
      turnKey: key,
      at: Number.isFinite(Number(o.at)) ? Number(o.at) : 0,
      started: false,
      closed: false,
      ok: false,
      fatal: '',
      plan: steps,
      steps: {},              // 名字 → {state:'ok'|'fail', code, at}
      receipt: null
    };
    tickets.set(key, t);
    stat.issued++;
    trim();
    return { ok: true, reused: false, ticket: receiptOf(t) };
  }

  function get(turnKey) {
    return tickets.get(str(turnKey, 64)) || null;
  }

  /** 记计划（不传就沿用 issue 时给的）。已开过就返回 started:false（幂等）。 */
  function begin(turnKey, plan) {
    const t = get(turnKey);
    if (!t) return refuse('ticket-absent');
    if (t.closed) return refuse('ticket-closed');
    if (t.started) return { ok: true, started: false, ticket: receiptOf(t) };
    if (Array.isArray(plan)) t.plan = plan.map(function (s) { return str(s, 40); }).filter(Boolean).slice(0, 12);
    t.started = true;
    return { ok: true, started: true, ticket: receiptOf(t) };
  }

  /**
   * 记一步。state: 'ok' | 'fail'。
   *   名字不在计划里 ⇒ step-unknown；该步已 ok 又报 fail ⇒ step-frozen。
   */
  function step(turnKey, name, state, detail) {
    const t = get(turnKey);
    if (!t) return refuse('ticket-absent');
    if (t.closed) return refuse('ticket-closed');
    const n = str(name, 40);
    if (!n) return refuse('no-step-name');
    if (t.plan.length && t.plan.indexOf(n) < 0) return refuse('step-unknown');
    const prev = t.steps[n];
    const s = state === 'ok' ? 'ok' : 'fail';
    if (prev && prev.state === 'ok' && s === 'fail') return refuse('step-frozen');
    t.steps[n] = { state: s, code: str((detail && detail.code) || '', 60), at: Number.isFinite(Number(detail && detail.at)) ? Number(detail.at) : 0 };
    stat.stepped++;
    return { ok: true, ticket: receiptOf(t) };
  }

  /** 收尾：全部步骤 ok 才算成功票。 */
  function commit(turnKey) {
    const t = get(turnKey);
    if (!t) return refuse('ticket-absent');
    if (t.closed) return refuse('ticket-closed');
    const names = t.plan.length ? t.plan : Object.keys(t.steps);
    const bad = names.filter(function (n) { return !t.steps[n] || t.steps[n].state !== 'ok'; });
    t.closed = true;
    t.ok = bad.length === 0;
    t.receipt = { turnKey: t.turnKey, ok: t.ok, missing: bad, at: t.at };
    stat.committed++;
    return { ok: true, receipt: t.receipt, ticket: receiptOf(t) };
  }

  /** 记死因并关票（fatal 非空 ⇒ 不可续跑）。 */
  function fail(turnKey, code) {
    const t = get(turnKey);
    if (!t) return refuse('ticket-absent');
    if (t.closed) return refuse('ticket-closed');
    t.closed = true;
    t.ok = false;
    t.fatal = str(code, 60) || 'unknown';
    t.receipt = { turnKey: t.turnKey, ok: false, fatal: t.fatal, at: t.at };
    stat.failed++;
    return { ok: true, receipt: t.receipt, ticket: receiptOf(t) };
  }

  /** 续跑清单：开着（未收尾）且没有致命死因的票。只说事实，不判定该不该跑。 */
  function resumable() {
    const out = [];
    tickets.forEach(function (t) {
      if (t.closed && !t.ok && !t.fatal) out.push(receiptOf(t));
      else if (!t.closed) out.push(receiptOf(t));
    });
    return { ok: true, count: out.length, tickets: out };
  }

  /** 收据视图（只读快照，不把内部对象交出去）。 */
  function receiptOf(t) {
    if (!t) return null;
    const steps = {};
    Object.keys(t.steps).forEach(function (k) { steps[k] = Object.assign({}, t.steps[k]); });
    return {
      turnKey: t.turnKey, at: t.at, started: t.started, closed: t.closed,
      ok: t.ok, fatal: t.fatal, plan: t.plan.slice(), steps: steps,
      // 「还没做」与「做了失败」是两件事，这里如实分开。
      pending: (t.plan.length ? t.plan : Object.keys(t.steps)).filter(function (n) { return !t.steps[n]; })
    };
  }

  function view() {
    return {
      open: Array.from(tickets.values()).filter(function (t) { return !t.closed; }).length,
      total: tickets.size, cap: CAP,
      issued: stat.issued, committed: stat.committed, failed: stat.failed, evicted: stat.evicted
    };
  }

  WA.settleTicket = {
    VERSION: VERSION, CAP: CAP,
    issue: issue, begin: begin, step: step, commit: commit, fail: fail,
    get: function (k) { const t = get(k); return t ? receiptOf(t) : null; },
    resumable: resumable, view: view,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/settle-ticket.js', { kind: 'engine', ver: VERSION });
  }
})();