/**
 * WorldAxis engines/plan-baseline-guard.js (v2.641.0) — 规划基线漂移拦截
 *
 * 【缝合来源】NDE-V5 Standalone Script 的 mergeBrainPayload 首段（"基线漂移拦截"）。
 *   只取"过期规划作废"这一条纯函数纪律，不搬它的双模型 API / state 形状 / UI。
 *
 * 【它治什么】本仓 director-plan-log 管留档、director-review 管时机、director 出排期，
 *   但都没有一条判据回答:"这份规划是基于哪一版局面算的?期间局面变了没有?"
 *   现场 grep '基线漂移|语义撕裂|plan.*stale' engines/ core/ 零命中。
 *   一份基于旧楼层算出的规划若在新局面照用，会把已作废的排期写进正文 → 语义撕裂。
 *
 * 【唯一判据】四条件同时成立才拦截:
 *   ① 非初始化(isInit !== true);
 *   ② 期间发生重拓扑转折(pendingTopologyChange === true);
 *   ③ 局面楼层已越过规划基线(lastSyncedFloor > baseFloor);
 *   ④ changeReason 非空(转折可点名，不是空壳标记)。
 *   任一不成立 → 放行，且给出不同 code 说明为何放行。
 *
 * 【五条边界】
 *   ① 纯函数:不改入参、不读 WA.store/localStorage、不写盘、零模型调用;
 *   ② 拦截时 accepted:false，plan 由调用方自持，本模块不裁不改写;
 *   ③ 四态不可混同:放行 / 初始化 / 转折未越楼层 / 标记无理由，各给不同 code;
 *   ④ 楼层一律数值比较，null/undefined/NaN 视作"未知"，未知一律放行(不猜);
 *   ⑤ 理由带出 baseFloor / lastSyncedFloor / changeReason，诊断面能念出人话。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.641.0';

  const CODES = {
    ok: 'ok',
    init: 'init',
    no_change: 'no_change',
    'no_reason': 'no_reason',
    no_drift: 'no_drift',
    stale: 'stale'
  };
  const CODE_TEXT = {
    ok: '基线一致，规划可用',
    init: '初始化规划，永远放行',
    no_change: '期间无重大转折，规划可用',
    'no_reason': '转折标记无理由，按放行处理（不猜）',
    no_drift: '有转折标记但楼层未越过基线，规划可用',
    stale: '基线漂移：规划基于的楼层已被重大转折越过，作废'
  };

  function num(v) {
    return (typeof v === 'number' && isFinite(v)) ? v : null;
  }

  /**
   * @param {{baseFloor?:number, sig?:string}} plan 规划自带基线（哪一楼算的）
   * @param {{floor?:number, pendingTopologyChange?:boolean, changeReason?:string}} current 当前局面
   * @param {{isInit?:boolean}} opts
   * @returns {{accepted:boolean, code:string, reason:string, baseFloor:number|null, currentFloor:number|null}}
   */
  function guard(plan, current, opts) {
    const o = opts || {};
    const p = plan || {};
    const c = current || {};
    const baseFloor = num(p.baseFloor);
    const currentFloor = num(c.floor);
    const result = {
      accepted: true, code: CODES.ok, reason: CODE_TEXT.ok,
      baseFloor: baseFloor, currentFloor: currentFloor
    };
    if (o.isInit === true) {
      result.code = CODES.init; result.reason = CODE_TEXT.init; return result;
    }
    if (c.pendingTopologyChange !== true) {
      result.code = CODES.no_change; result.reason = CODE_TEXT.no_change; return result;
    }
    const reason = (typeof c.changeReason === 'string' ? c.changeReason : '').trim().slice(0, 200);
    if (!reason) {
      result.code = CODES.no_reason; result.reason = CODE_TEXT.no_reason; return result;
    }
    if (baseFloor === null || currentFloor === null || currentFloor <= baseFloor) {
      result.code = CODES.no_drift; result.reason = CODE_TEXT.no_drift; return result;
    }
    result.accepted = false;
    result.code = CODES.stale;
    result.reason = '基线漂移拦截：规划基于第 ' + baseFloor + ' 楼推演，期间第 ' + currentFloor
      + ' 楼已发生重大转折（' + reason + '），已丢弃过期规划避免语义撕裂。';
    return result;
  }

  function describe(code) {
    return CODE_TEXT[code] || String(code);
  }

  WA.planBaselineGuard = {
    VERSION: VERSION,
    CODES: CODES,
    guard: guard,
    describe: describe
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/plan-baseline-guard.js', { kind: 'engine', ver: VERSION });
  }
})();
