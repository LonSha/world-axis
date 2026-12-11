/**
 * WorldAxis engines/thread-receipt.js (v2.654.0) — EXV40-12 线回执
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   `act` / `action-methods` 有行动回执；**线的操作（接/不接/查/结）没有统一回执码**。
 *   四个写口各回各的形状：`threads.resolve` 回 `{ok, reason, basis}`、
 *   `eccentricThreads.resolveThread` 回 `{ok, reason, note}`、
 *   `threadSprout.close` 回 `{ok, reason, id, aftermath}`、
 *   `foreshadow.resolve` 回 `{ok, reason, id, status}`。
 *   想判断「这次写线成了没有」，调用方得逐家认字段 —— 而漏认一家的形态是
 *   「明明拒收了，界面显示成功」（`ok` 在、`reason` 也在，只是没人看）。
 *
 * ── 本模块只做一件事：把任意写口的结果压成四个字段 ──
 *   `of(op, lineKey, result)` → `{ok, lineKey, op, code, at}`。
 *   **零写、零读 store**：它不开事务、不读快照，只把别人已经给出的结果归一
 *   （专锁 A 段：给一个没有 store 的上下文，它照样工作）。
 *
 * ── 六条边界（本模块存在的全部理由）──────────────────────────────────
 *   ① **不发明理由**：写口拒收却没给码 ⇒ `no-code`。不是 `unknown` ——
 *      「说不出为什么」本身就是一条信息，把它洗成 `unknown` 就再也追不动了（B2）。
 *   ② **成功只有一个码**：`ok`。失败一律带上游原码（B1/B3）。
 *   ③ **op 不建词表**：op 是调用方说的动作名，本模块只校验「有没有」，不校验「是不是那几个」——
 *      校验词表会长出第二份 ops 清单，而 ops 归各写口所有（这是本计划反复拒绝的那种第二份表）。
 *   ④ **lineKey 必填**：没有线的回执无法归行（`line-absent`，B5）。
 *   ⑤ **没有结果不算结果**：`result` 不是对象、或缺 `ok` ⇒ `result-absent`
 *      —— 既不冒充成功，也不冒充失败（B6/B7）。
 *   ⑥ **零时钟外写**：`at` 只读 clock，取不到落 0 且 `atKnown:false`（C2）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const stat = { receipts: 0, refused: 0, lastCode: '', faults: {} };
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 160); }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try { const t = Number(WA.clock && WA.clock.now('threadReceipt')); return Number.isFinite(t) && t > 0 ? t : 0; }
    catch (e) { return 0; }
  }
  /**
   * 归一。**只读入参，不碰 store。**
   *   `op` 空 ⇒ `op-absent`；`lineKey` 空 ⇒ `line-absent`；
   *   `result` 不是对象或缺 `ok` 字段 ⇒ `result-absent`；
   *   其余情况 `ok` 照抄上游，`code` 取上游 `reason`（没有就 `no-code`；成功则 `ok`）。
   */
  function of(op, lineKey, result) {
    const o = clean(op, 40);
    const k = clean(lineKey);
    const at = nowAt();
    const base = { ok: false, lineKey: k, op: o, code: '', at: at, atKnown: at > 0 };
    if (!o) {
      stat.refused++; stat.lastCode = 'op-absent'; fault('op-absent');
      return Object.assign(base, { code: 'op-absent', why: '回执要说清是哪一种写（op）' });
    }
    if (!k) {
      stat.refused++; stat.lastCode = 'line-absent'; fault('line-absent');
      return Object.assign(base, { code: 'line-absent', why: '回执要归到一条线上（lineKey）' });
    }
    const r = result && typeof result === 'object' ? result : null;
    if (!r || !Object.prototype.hasOwnProperty.call(r, 'ok')) {
      stat.refused++; stat.lastCode = 'result-absent'; fault('result-absent');
      return Object.assign(base, { code: 'result-absent', why: '写口没给出结果（不是「失败了」，是「没答」）' });
    }
    const ok = r.ok === true;
    const code = clean(r.reason, 60) || (ok ? 'ok' : 'no-code');
    stat.receipts++;
    if (!ok) stat.refused++;
    stat.lastCode = code;
    return Object.assign(base, { ok: ok, code: code, up: (r.reason ? clean(r.reason, 60) : '') });
  }
  WA.threadReceipt = {
    VERSION: VERSION,
    of: of,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-receipt.js', { kind: 'engine', ver: VERSION });
  }
})();
