/**
 * WorldAxis engines/damper-clamp.js (v2.668.0) — V44-A2 叙事阻尼：把配额套到提案上
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   `damper-ruling` 只算边界，边界本身不会拦任何人。真正把「这一轮最多涨 5 点」变成
 *   事实的，是**在写之前改提案**：提案要 delta +40，这里把它改成 +5，并把「原本要 40、
 *   实际给 5」如实记进 report。**不告诉人就悄悄改，那是另一种骗。**
 *
 * ── 机制（一句说完）────────────────────────────────
 *   `clamp({ops, ruling, read})` 逐条过提案：
 *     · 只碰 `delta` / `replace` / `add` 且值为数字的条目；
 *     · 用 `damperRuling.deltaBounds` 取边界，取不到 ⇒ 原样放行（不猜字段）；
 *     · 夹到边界内；夹成 0 就**整条丢弃**（并记 dropped:true，不是静默）；
 *     · 每条被改动的都进 `report.clamped`，字段与 `requested/after` 一字不改地落账。
 *   返回 `{ok, ops, report}`；`ops` 是新数组，**入参数组不被改动**。
 *
 * ── 来源登记（只取机制，不取代码）────────────────────────────
 *   dsh-tavern `narrative-damper.js` 的 `clampMvuSubmissionOperations`（AGPL-3.0）的
 *   「逐条 report + 夹成 0 即丢弃」口径。实现是本仓自己写的（入参形状、拒绝码、
 *   与 damperRuling.deltaBounds 的依赖方向都不同），来源如实登记。
 *
 * ── 七条边界 ──────────────────────────────────────────────
 *   ① **零写**：不碰存档、不碰 ActionDesk；只返回新数组。
 *   ② **不改入参**：`ops` / `ruling` 只读（`Object.freeze` 也跑得通）。
 *   ③ **不猜字段**：边界拿不到 ⇒ `passthrough` 计数 +1，条目原样走。
 *   ④ **夹成 0 就丢**：丢是**有记录**的丢（report.dropped 里带路径），不是消失。
 *   ⑤ **非数字不碰**：字符串/布尔/嵌套对象的提案原样放行。
 *   ⑥ **幂等**：同一份提案钳两次，第二次 clamped 应为 0（锁里钉）。
 *   ⑦ **没有 ruling 不假装钳过**：返回 `{ok:false, code:'no-ruling'}`，ops 原样。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.668.0';
  const stat = { calls: 0, evaluated: 0, clamped: 0, dropped: 0, passthrough: 0, refused: 0, lastCode: '' };
  const NUM_OPS = { delta: 1, replace: 1, add: 1 };

  function str(v) { return typeof v === 'string' ? v : (v == null ? '' : String(v)); }
  function round2(n) { return Math.round(n * 100) / 100; }
  function rulingOf() {
    const r = WA.damperRuling;
    return (r && typeof r.deltaBounds === 'function') ? r : null;
  }

  /**
   * 主口。
   *   ops   : [{op:'delta'|'replace'|'add', path:'/stat_data/好感', value:number}]
   *   ruling: damperRuling.normalize(...) 的产物
   *   read  : function(path) -> 当前值（缺省读 WA.damperClamp._read，再缺省 0）
   */
  function clamp(input) {
    stat.calls++;
    const opts = (input && typeof input === 'object') ? input : {};
    const ops = Array.isArray(opts.ops) ? opts.ops : null;
    const ruling = opts.ruling;
    if (!ops) { stat.refused++; stat.lastCode = 'no-ops'; return { ok: false, code: 'no-ops', ops: [], report: null }; }
    if (!ruling || !ruling.budget) {
      stat.refused++; stat.lastCode = 'no-ruling';
      return { ok: false, code: 'no-ruling', ops: ops.slice(), report: null };
    }
    const dr = rulingOf();
    if (!dr) {
      stat.refused++; stat.lastCode = 'bounds-absent';
      return { ok: false, code: 'bounds-absent', ops: ops.slice(), report: null };
    }
    const read = typeof opts.read === 'function' ? opts.read : defaultRead;
    const out = [];
    const clamped = [];
    let evaluated = 0;
    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (!op || typeof op !== 'object' || !NUM_OPS[op.op] || typeof op.value !== 'number' || !Number.isFinite(op.value)) {
        out.push(op); stat.passthrough++; continue;
      }
      const path = str(op.path);
      let current = 0;
      try { current = Number(read(path)); } catch (e) { current = NaN; }
      if (!Number.isFinite(current)) { out.push(op); stat.passthrough++; continue; }
      const bounds = dr.deltaBounds(ruling, path, current);
      if (!bounds) { out.push(op); stat.passthrough++; continue; }
      evaluated++;
      const rawDelta = op.op === 'delta' ? op.value : (op.value - current);
      const want = Math.min(bounds.max, Math.max(bounds.min, rawDelta));
      const given = round2(want);
      if (Math.abs(given - rawDelta) > 1e-9) {
        stat.clamped++;
        clamped.push({
          path: path, op: op.op, kind: bounds.kind,
          before: round2(current), requested: round2(rawDelta), applied: given,
          requestedAfter: round2(current + rawDelta), after: round2(current + given),
          dropped: given === 0
        });
      }
      if (given === 0) { stat.dropped++; continue; }
      out.push({
        op: op.op,
        path: op.path,
        value: op.op === 'delta' ? given : round2(current + given)
      });
    }
    stat.evaluated += evaluated;
    return {
      ok: true,
      ops: out,
      report: {
        budget: ruling.budget, cap: ruling.cap, tier: ruling.tier || '',
        evaluated: evaluated, clampedCount: clamped.length, droppedCount: clamped.filter(function (c) { return c.dropped; }).length,
        passthrough: ops.length - evaluated,
        clamped: clamped
      }
    };
  }

  /** 缺省读数：调用方没给 read 时，读本模块的只读快照（由宿主每轮 sync 一次）。 */
  let snap = {};
  function defaultRead(path) {
    const p = str(path);
    return Object.prototype.hasOwnProperty.call(snap, p) ? Number(snap[p]) : NaN;
  }
  /** 宿主同步当前值快照（只读镜像，不参与结算；有界 CAP 条）。 */
  const CAP = 400;
  function sync(map) {
    const m = (map && typeof map === 'object') ? map : {};
    const keys = Object.keys(m).slice(0, CAP);
    const next = {};
    for (let i = 0; i < keys.length; i++) {
      const n = Number(m[keys[i]]);
      if (Number.isFinite(n)) next[keys[i]] = n;
    }
    snap = next;
    return { ok: true, size: keys.length, cap: CAP };
  }
  /** 只读：给读面看「上一轮钳了几条」。 */
  function view() {
    return { calls: stat.calls, evaluated: stat.evaluated, clamped: stat.clamped, dropped: stat.dropped, passthrough: stat.passthrough };
  }

  WA.damperClamp = {
    VERSION: VERSION, CAP: CAP,
    clamp: clamp, sync: sync, view: view,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/damper-clamp.js', { kind: 'engine', ver: VERSION });
  }
})();