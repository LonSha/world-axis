/**
 * WorldAxis engines/slot-cap-enforcer.js (v2.644.0) — 有界槽位裁剪（纯函数）
 *
 * 【缝合来源】NDE-V5 的 enforceSlotCaps / SLOT_CAPS：
 *   只取"活/休眠/冷分层 + 上限截断 + 优先级排序"的有界纪律，不搬它的 macro 状态形状。
 *
 * 【它治什么】世界叙事里的线程/伏笔/时钟/引子会无限增长，注入预算却被撑爆。
 *   WA 的 core/evict 管 store 顶层键挤出，但不管"叙事对象内部按状态分层截断"。
 *   本模块补这一层：给定一组带 status/stage/depth 的对象，返回裁剪后的有界集合。
 *
 * 【裁剪规则（四层，各层独立上限）】
 *   ① threads：active 在前、dormant 次之，其它状态丢弃，截到 cap.threads；
 *   ② seeds：非 retired/anchored 的活种子按 updatedFloor 倒序，截到 cap.seeds；
 *   ③ clocks：status !== resolved 的活时钟，截到 cap.clocks；
 *   ④ sparks：available 按 urgency(ready>brewing>casual) + createdFloor 倒序截到
 *      cap.sparks；cold 只保留最近 cap.cold 条。
 *
 * 【边界】纯函数：不改入参、不读 WA.store/localStorage、不写盘、零模型调用；
 *   每层分别报 kept/dropped 计数（不静默吞）；缺字段按最保守处理（不猜优先级）。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.645.0';
  const DEFAULT_CAPS = { threads: 12, seeds: 20, clocks: 12, sparks: 24, cold: 4 };
  const URGENCY_RANK = { ready: 3, brewing: 2, casual: 1 };

  function num(v, dflt) { return (typeof v === 'number' && isFinite(v)) ? v : dflt; }
  function cap(caps, key) {
    const n = num(caps && caps[key], DEFAULT_CAPS[key]);
    return n > 0 ? Math.floor(n) : DEFAULT_CAPS[key];
  }
  function arr(v) { return Array.isArray(v) ? v.slice() : []; }

  function enforce(groups, caps) {
    const c = caps || {};
    const g = groups || {};
    const report = {};
    // ① threads
    const threads = arr(g.threads);
    const active = threads.filter(function (t) { return t && t.status === 'active'; });
    const dormant = threads.filter(function (t) { return t && t.status === 'dormant'; });
    const tCap = cap(c, 'threads');
    const tOut = active.concat(dormant).slice(0, tCap);
    report.threads = { kept: tOut.length, dropped: threads.length - tOut.length };
    // ② seeds
    const seeds = arr(g.seeds).filter(function (s) {
      return s && s.stage !== 'retired' && s.stage !== 'anchored';
    }).sort(function (a, b) {
      return num(b.updatedFloor, num(b.createdFloor, 0)) - num(a.updatedFloor, num(a.createdFloor, 0));
    });
    const sCap = cap(c, 'seeds');
    const sOut = seeds.slice(0, sCap);
    report.seeds = { kept: sOut.length, dropped: arr(g.seeds).length - sOut.length };
    // ③ clocks
    const clocks = arr(g.clocks).filter(function (x) { return x && x.status !== 'resolved'; });
    const kCap = cap(c, 'clocks');
    const kOut = clocks.slice(0, kCap);
    report.clocks = { kept: kOut.length, dropped: arr(g.clocks).length - kOut.length };
    // ④ sparks
    const sparks = arr(g.sparks);
    const available = sparks.filter(function (s) { return s && s.status === 'available'; }).sort(function (a, b) {
      return (URGENCY_RANK[b.urgency] || 0) - (URGENCY_RANK[a.urgency] || 0)
        || num(b.createdFloor, 0) - num(a.createdFloor, 0);
    });
    const cold = sparks.filter(function (s) { return s && s.status === 'cold'; }).slice(-cap(c, 'cold'));
    const pCap = cap(c, 'sparks');
    const pOut = available.slice(0, pCap).concat(cold);
    report.sparks = { kept: pOut.length, dropped: sparks.length - pOut.length };
    return {
      threads: tOut, seeds: sOut, clocks: kOut, sparks: pOut, report: report
    };
  }

  WA.slotCapEnforcer = {
    VERSION: VERSION,
    DEFAULT_CAPS: DEFAULT_CAPS,
    URGENCY_RANK: URGENCY_RANK,
    enforce: enforce
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/slot-cap-enforcer.js', { kind: 'engine', ver: VERSION });
  }
})();