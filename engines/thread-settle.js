/**
 * WorldAxis engines/thread-settle.js (v2.654.0) — EXV40-16 线结算（统一口）
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   结案（`threads.resolve`）/ 化解（`eccentricThreads.resolveThread`）/
 *   收线（`threadSprout.close`）/ 兑现（`foreshadow.resolve`）—— **四个写口四种回执**，
 *   调用方每接一条线就得学一套参数名（`answer`/`basis`、`resolution`、`cost`/`aftermath`、`eventId`），
 *   接错了不会报错，只会「什么也没发生」（各写口都有一堆 `missing-*` 拒收码在等它）。
 *
 * ── 本模块只做两件事：参数归一 + 回执 ──
 *   `settle({lineKey, op, payload})`：按 lineKey 的前缀认账（`threads:t1` / `eccentric:e1` /
 *   `sprout:sd_3_1` / `foreshadow:f1`），按账认唯一合法的 op，把 payload 摊成该写口要的形状，
 *   调 owner，再把结果交给 `threadReceipt.of()` 压成 `{ok, lineKey, op, code}`。
 *
 * ── 八条边界（本模块存在的全部理由）──────────────────────────────────
 *   ① **零 transact**：写仍走 owner（专锁 A 段：把 store.transact 做成「一开就炸」+ owner 换成
 *      不碰 store 的桩，settle 照样成功 —— 证明它自己一次都没写）。
 *   ② **不认的账不猜**：前缀不在四本私账里 ⇒ `line-unknown`（不按「看着像」猜一本）。
 *   ③ **暗流明说没有结算口**：`current:` 不是四本私账之一，它的阶段由 currents 自家推进 ⇒
 *      `op-unsupported` 并带这句理由（不是 `line-unknown`：那条线确实存在，只是不归这里结）。
 *   ④ **一本账只认一个 op**：`threads` 只认 `close`、`eccentric` 只认 `dissolve`、
 *      `sprout` 只认 `harvest`、`foreshadow` 只认 `payoff`；拿别的 op 来 ⇒ `op-unsupported`。
 *      为什么不给「一个 op 结所有账」的别名：那会把四种语义压成一个词，等于假装它们是一回事。
 *   ⑤ **写口缺席就说缺席**：owner 未装载 ⇒ `owner-absent`（不是「结算失败」）。
 *   ⑥ **写口抛错带原文**：`owner-throw` + message（不吞成「未知」）。
 *   ⑦ **回执归一器缺席就拒收**：没有 `threadReceipt` ⇒ `receipt-absent`
 *      —— 少了归一器就只能长出第二套码，那正是本计划一直在拒绝的事。
 *   ⑧ **把 owner 的原始结果一并带回**（`result`）：回执是**加法**不是替代品，
 *      调用方要用的 `basis`/`aftermath`/`status` 一个都不该因为「统一了回执」而消失。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const stat = { settles: 0, refused: 0, lastCode: '', faults: {} };
  /** 账 → 唯一合法 op。这是分发表（谁归谁结），不是第二份阶段词表。 */
  const ROUTES = {
    foreshadow: 'payoff',
    threads: 'close',
    eccentric: 'dissolve',
    sprout: 'harvest'
  };
  /** 存在但**没有**结算口的账：名字照实报，不把它并进四本里。 */
  const NO_SETTLE = { current: '暗流不在这四本私账里 —— 它的阶段由 currents 自家推进，本口不替它结算' };
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 160); }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try { const t = Number(WA.clock && WA.clock.now('threadSettle')); return Number.isFinite(t) && t > 0 ? t : 0; }
    catch (e) { return 0; }
  }
  function fail(code, lineKey, op, why) {
    stat.refused++; stat.lastCode = code; fault(code);
    return { ok: false, lineKey: lineKey || '', op: op || '', code: code, why: why || '', at: nowAt() };
  }
  /** 取 owner 的写口；缺席返回 null（由调用方报 owner-absent，不在这里编一个空函数）。 */
  function ownerFn(owner) {
    if (owner === 'threads') return (WA.threads && typeof WA.threads.resolve === 'function') ? WA.threads.resolve : null;
    if (owner === 'eccentric') return (WA.eccentricThreads && typeof WA.eccentricThreads.resolveThread === 'function') ? WA.eccentricThreads.resolveThread : null;
    if (owner === 'sprout') return (WA.threadSprout && typeof WA.threadSprout.close === 'function') ? WA.threadSprout.close : null;
    if (owner === 'foreshadow') return (WA.foreshadow && typeof WA.foreshadow.resolve === 'function') ? WA.foreshadow.resolve : null;
    return null;
  }
  /** 把统一入参摊成各写口要的形状（**只改名，不改语义**；写口自己的校验一个都不绕）。 */
  function callOwner(owner, fn, ref, p) {
    const pay = (p && typeof p === 'object') ? p : {};
    if (owner === 'threads') {
      return fn(ref, { answer: pay.answer, basis: pay.basis, overruleConflicts: pay.overruleConflicts });
    }
    if (owner === 'eccentric') return fn(ref, pay);
    if (owner === 'sprout') return fn(Object.assign({}, pay, { id: ref }));
    if (owner === 'foreshadow') return fn(ref, pay.eventId);
    return null;
  }
  /**
   * 结算一条线。**只调 owner，自己不开事务。**
   */
  function settle(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    const lineKey = clean(s.lineKey);
    const op = clean(s.op, 40);
    if (!lineKey) return fail('line-absent', '', op, '结算要指到一条线（lineKey）');
    if (!op) return fail('op-absent', lineKey, '', '结算要说清是哪一种收尾（op）');
    const cut = lineKey.indexOf(':');
    const owner = cut > 0 ? lineKey.slice(0, cut) : '';
    const ref = cut > 0 ? lineKey.slice(cut + 1) : '';
    if (!ref) return fail('line-unknown', lineKey, op, 'lineKey 里没有账名后的 id（形如 threads:t1）');
    if (NO_SETTLE[owner]) return fail('op-unsupported', lineKey, op, NO_SETTLE[owner]);
    const want = ROUTES[owner];
    if (!want) return fail('line-unknown', lineKey, op, '账名不在四本私账里：' + owner);
    if (op !== want) return fail('op-unsupported', lineKey, op, owner + ' 只认 ' + want + '，不接受 ' + op);
    if (!WA.threadReceipt || typeof WA.threadReceipt.of !== 'function') {
      return fail('receipt-absent', lineKey, op, '回执归一器未装载（engines/thread-receipt.js）—— 少了它只能长出第二套码');
    }
    const fn = ownerFn(owner);
    if (!fn) return fail('owner-absent', lineKey, op, owner + ' 的写口未装载');
    let out = null;
    try { out = callOwner(owner, fn, ref, s.payload); }
    catch (e) { return fail('owner-throw', lineKey, op, '写口抛错：' + clean(e && (e.message || e), 160)); }
    const rc = WA.threadReceipt.of(op, lineKey, out);
    stat.settles++;
    if (!rc.ok) stat.refused++;
    stat.lastCode = rc.code;
    return {
      ok: rc.ok,
      lineKey: lineKey,
      op: op,
      code: rc.code,
      why: rc.why || '',
      at: nowAt(),
      // 回执是加法：owner 原本那些字段（basis / aftermath / status …）一个都不删。
      result: out
    };
  }
  /** 只读：这笔账能不能由本口结算（给界面/路由先问一句，不写任何东西）。 */
  function can(op, lineKey) {
    const k = clean(lineKey);
    const cut = k.indexOf(':');
    const owner = cut > 0 ? k.slice(0, cut) : '';
    if (!owner) return { ok: false, code: 'line-unknown', why: '没有账名' };
    if (NO_SETTLE[owner]) return { ok: false, code: 'op-unsupported', why: NO_SETTLE[owner] };
    if (!ROUTES[owner]) return { ok: false, code: 'line-unknown', why: '账名不在四本私账里：' + owner };
    return { ok: true, code: 'ok', owner: owner, op: ROUTES[owner] };
  }
  WA.threadSettle = {
    VERSION: VERSION,
    OPS: Object.keys(ROUTES).map(function (k) { return k + ':' + ROUTES[k]; }),
    settle: settle,
    can: can,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-settle.js', { kind: 'engine', ver: VERSION });
  }
})();