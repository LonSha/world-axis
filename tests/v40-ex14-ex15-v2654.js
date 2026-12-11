'use strict';
/**
 * V40 EXV40-14 + EXV40-15 专项锁（v2.654.0）· 第 28 + 29 期
 *   `thread-dedupe`：同一件事被四本账各记一遍 ⇒ 注入时只念一次，并标「另有 N 处引用」。
 *   `thread-cooldown`：同一条线连着几轮没被世界改动 ⇒ 这一轮不注（不删，碰过就复位）。
 *
 * ── 它钉的八件事 ────────────────────────────────────────────────
 *   ① 判同源只认 `anchorRef` **逐字相等**：标题相同但锚不同**不算**同源，锚相同但标题不同**算**；
 *   ② 没锚 ≠ 没重复：锚账缺席/这行没钉锚 ⇒ 进 `unjudged[]`（判不了），不进任何组；
 *   ③ 去重**不合并**：`groups()` 只给「谁代表这一组」，`keep` 是第一条，线一条没删；
 *   ④ 锚断了要现形：`alive === false` 的组带 `aliveBroken`；
 *   ⑤ 冷却**不假装知道玩家碰过谁**：全仓没有「玩家触碰」的账 ⇒ `touchKnown:false` + 点名，
 *      降权依据是「世界最近 N 轮没改动它」；调用方给了 `touched` 才复位；
 *   ⑥ 窗口问不出来 ⇒ `unknown[]`（判不了这 N 轮），不是「没动过」；
 *   ⑦ 装配在注入预算里：去重 → 冷却 → 预算，两层缺席**降级**并在 `filters` 里说「没判」；
 *   ⑧ 三台引擎都零写（无 store 写口、无 `.set(`、无 DOM）。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const DEDUPE_REL = 'engines/thread-dedupe.js';
const COOL_REL = 'engines/thread-cooldown.js';
const IB_REL = 'engines/thread-inject-budget.js';
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

function ixStub(rows, opt) {
  const o = opt || {};
  return { OWNERS: ['foreshadow', 'threads', 'eccentric', 'sprout', 'current'],
    build: function () {
      if (o.throw) throw new Error(o.throw);
      if (o.ret !== undefined) return o.ret;
      return { ok: true, lines: rows, counts: { total: rows.length }, absent: [], truncated: false, hidden: 0 };
    } };
}
function line(lineKey, title) {
  return { lineKey: lineKey, owner: String(lineKey).split(':')[0], ref: lineKey.split(':')[1] || '',
    title: title, stage: 'x', stageWord: 'x', active: true, visibility: 'known', aware: 'seen', evidence: null };
}
function anchorStub(rows, opt) {
  const o = opt || {};
  return { build: function () {
    if (o.throw) throw new Error(o.throw);
    if (o.ret !== undefined) return o.ret;
    return { ok: true, rows: rows, counts: { pinned: rows.length }, broken: [], absent: [], truncated: false, hidden: 0 };
  } };
}
function churnStub(byRound, opt) {
  const o = opt || {};
  return { build: function (arg) {
    const R = arg && arg.round;
    if (o.throw) throw new Error(o.throw);
    if (o.ret !== undefined) return o.ret;
    const rows = (byRound && byRound[R]) || [];
    return { ok: true, rows: rows, counts: { touched: rows.length }, blind: o.blind || [], truncated: false, hidden: 0 };
  } };
}
function load(rel, setup, src) {
  const ctx = { console: console, JSON: JSON, Date: Date, Math: Math, Object: Object, Array: Array,
    String: String, Number: Number, Boolean: Boolean, Set: Set, Map: Map, RegExp: RegExp, Error: Error,
    isFinite: isFinite, isNaN: isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.clock = { now: function () { return 1700000000000; } };
  if (setup) setup(WA);
  vm.createContext(ctx);
  vm.runInContext(src || read(rel), ctx, { filename: rel });
  return WA;
}

// ===== A 引擎面 =====
console.log('A 引擎面');
{
  const W = load(DEDUPE_REL, function (WA) { WA.threadIndex = ixStub([]); });
  a(!!W.threadDedupe && typeof W.threadDedupe.groups === 'function', 'A1 threadDedupe.groups 已导出');
  a(W.threadDedupe.VERSION === '2.654.0' && W.threadDedupe.CAP === 40, 'A2 版本与 CAP');
  a(typeof W.threadDedupe.stat().builds === 'number', 'A3 stat() 给读数');
  const C = load(COOL_REL, function (WA) { WA.threadIndex = ixStub([]); });
  a(!!C.threadCooldown && typeof C.threadCooldown.view === 'function', 'A4 threadCooldown.view 已导出');
  a(C.threadCooldown.MAX_IDLE === 12 && C.threadCooldown.DEFAULT_IDLE === 6, 'A5 窗口常量（1..12 / 默认 6）');
  a(typeof C.threadCooldown.stat().views === 'number', 'A6 stat() 给读数');
}

// ===== B 同源：只认 anchorRef 逐字相等 =====
console.log('B 同源');
{
  const rows = [line('threads:t1', '谁在敲门'), line('foreshadow:f1', '谁在敲门')];
  const W = load(DEDUPE_REL, function (WA) {
    WA.threadIndex = ixStub(rows);
    WA.threadAnchor = anchorStub([{ lineKey: 'threads:t1', ref: 'floor:88', alive: true },
      { lineKey: 'foreshadow:f1', ref: 'floor:88', alive: true }]);
  });
  const r = W.threadDedupe.groups();
  a(r.ok === true && r.groups.length === 1, 'B1 同一个锚 ⇒ 合成一组');
  a(r.groups[0].count === 2 && r.groups[0].alsoCount === 1, 'B2 组里有两条，另有一处引用');
  a(r.groups[0].keep === 'threads:t1', 'B3 keep = 线轴给的第一条（不另排序）');
  a(r.counts.dups === 1 && r.clean === false, 'B4 dups = 1；有重复 ⇒ clean 为假');
  a(r.alsoIn.length === 1 && r.alsoIn[0].also[0] === 'foreshadow:f1', 'B5 alsoIn 标出「另有哪几条」');

  const W2 = load(DEDUPE_REL, function (WA) {
    WA.threadIndex = ixStub([line('threads:t1', '谁在敲门'), line('threads:t2', '谁在敲门')]);
    WA.threadAnchor = anchorStub([{ lineKey: 'threads:t1', ref: 'floor:88' }, { lineKey: 'threads:t2', ref: 'floor:89' }]);
  });
  const r2 = W2.threadDedupe.groups();
  a(r2.groups.length === 2 && r2.counts.dups === 0, 'B6 标题一样但锚不同 ⇒ **不算**同源（两件不同的事）');
  a(r2.clean === true, 'B7 没有同源 ⇒ clean');

  const W3 = load(DEDUPE_REL, function (WA) {
    WA.threadIndex = ixStub([line('threads:t1', '谁在敲门'), line('foreshadow:f1', '门外有人')]);
    WA.threadAnchor = anchorStub([{ lineKey: 'threads:t1', ref: 'floor:88' }, { lineKey: 'foreshadow:f1', ref: 'floor:88' }]);
  });
  const r3 = W3.threadDedupe.groups();
  a(r3.groups.length === 1, 'B8 标题不同但锚相同 ⇒ **算**同源（判据是锚，不是标题）');
}

// ===== C 没锚就不判 =====
console.log('C 没锚');
{
  const rows = [line('threads:t1', '甲'), line('threads:t2', '乙')];
  const W = load(DEDUPE_REL, function (WA) { WA.threadIndex = ixStub(rows); });   // 锚账完全不在场
  const r = W.threadDedupe.groups();
  a(r.ok === true && r.anchorJudged === false, 'C1 锚账缺席 ⇒ anchorJudged:false（仍给账）');
  a(r.unjudged.length === 2 && r.groups.length === 0, 'C2 两条都进 unjudged，不进任何组');
  a(/判不了同源/.test(r.unjudged[0].why), 'C3 说清是「判不了」而不是「没有同源」');

  const W2 = load(DEDUPE_REL, function (WA) {
    WA.threadIndex = ixStub(rows);
    WA.threadAnchor = anchorStub([{ lineKey: 'threads:t1', ref: 'floor:88' }]);    // 只钉了一条
  });
  const r2 = W2.threadDedupe.groups();
  a(r2.anchorJudged === true && r2.groups.length === 1, 'C4 有锚账 ⇒ 钉过锚的那条成组');
  a(r2.unjudged.length === 1 && r2.unjudged[0].lineKey === 'threads:t2', 'C5 没钉锚的那条单列进 unjudged');
  a(/没钉锚/.test(r2.unjudged[0].why), 'C6 并说清是「没钉锚」');

  const W3 = load(DEDUPE_REL, function (WA) {
    WA.threadIndex = ixStub(rows);
    WA.threadAnchor = anchorStub([], { throw: 'anchor-boom' });
  });
  const r3 = W3.threadDedupe.groups();
  a(r3.ok === true && r3.anchorJudged === false && r3.unjudged.length === 2, 'C7 锚账抛错 ⇒ 降级为「判不了」，不静默当无重复');
  const W4 = load(DEDUPE_REL, function (WA) {
    WA.threadIndex = ixStub([line('threads:t1', '甲'), line('threads:t2', '乙')]);
    WA.threadAnchor = anchorStub([], { ret: { ok: false, reason: 'store-absent' } });
  });
  a(W4.threadDedupe.groups().anchorJudged === false, 'C8 锚账 ok:false ⇒ 同样记「判不了」');
}

// ===== D 锚断了要现形 + 拒收 =====
console.log('D 断锚拒收');
{
  const W = load(DEDUPE_REL, function (WA) {
    WA.threadIndex = ixStub([line('threads:t1', '甲'), line('threads:t2', '乙')]);
    WA.threadAnchor = anchorStub([{ lineKey: 'threads:t1', ref: 'floor:88', alive: false },
      { lineKey: 'threads:t2', ref: 'floor:88', alive: true }]);
  });
  a(W.threadDedupe.groups().groups[0].aliveBroken === true, 'D1 组内任一条锚断了 ⇒ aliveBroken 现形');

  const r1 = load(DEDUPE_REL, function (WA) {}).threadDedupe.groups();
  a(r1.ok === false && r1.reason === 'index-absent', 'D2 线轴缺席 ⇒ index-absent');
  const r2 = load(DEDUPE_REL, function (WA) { WA.threadIndex = ixStub([], { throw: 'ix-boom' }); }).threadDedupe.groups();
  a(r2.reason === 'index-throw' && /ix-boom/.test(r2.why), 'D3 线轴抛错 ⇒ index-throw');
  const r3 = load(DEDUPE_REL, function (WA) { WA.threadIndex = ixStub([], { ret: { ok: false, reason: 'store-absent' } }); }).threadDedupe.groups();
  a(r3.reason === 'store-absent', 'D4 线轴自己给的 reason 原样透传');
}

// ===== E 冷却：世界没动过 ⇒ 不注；碰过 / 动过 ⇒ 复位 =====
console.log('E 冷却');
{
  const rows = [line('threads:t1', '刚动过'), line('threads:t2', '久未动'), line('threads:t3', '玩家碰过')];
  const churn = churnStub({ 10: [{ lineKey: 'threads:t1', round: 10 }], 9: [], 8: [] });
  const W = load(COOL_REL, function (WA) { WA.threadIndex = ixStub(rows); WA.threadChurn = churn; });
  const r = W.threadCooldown.view({ round: 10, idleRounds: 3 });
  a(r.ok === true && r.scannedRounds.length === 3, 'E1 逐轮问满窗口（3 次只读查询）');
  a(r.cooled.length === 2, 'E2 三轮没动过的两条进 cooled（t2 / t3）');
  a(r.warm.length === 1 && r.warm[0].lineKey === 'threads:t1' && r.warm[0].why === 'changed', 'E3 本轮动过的那条 warm(changed)');
  a(r.cooled[0].lastChangedRound === null && r.cooled[0].idleRounds === 3, 'E4 cooled 行带着「从没动过 / 窗口 3 轮」的原值');
  a(r.touchKnown === false && /没有「玩家触碰」的账/.test(r.touchWhy), 'E5 没给 touched ⇒ touchKnown:false 并点名缺口');
  a(r.clean === false, 'E6 有该冷的线 ⇒ clean 为假（不删，只是这轮不注）');

  const W2 = load(COOL_REL, function (WA) {
    WA.threadIndex = ixStub(rows); WA.threadChurn = churn;
  });
  const r2 = W2.threadCooldown.view({ round: 10, idleRounds: 3, touched: ['threads:t3'] });
  a(r2.touchKnown === true, 'E7 给了 touched ⇒ touchKnown:true（外部事实，不自造账）');
  a(r2.warm.filter(function (x) { return x.why === 'player-touched'; }).length === 1, 'E8 玩家碰过的那条复位（warm / player-touched）');
  a(r2.cooled.length === 1, 'E9 其余该冷的仍冷却');
}

// ===== F 冷却：问不出来的轮次不许当 0 =====
console.log('F 窗口缺口');
{
  const rows = [line('threads:t1', '甲')];
  const churn = { build: function (arg) {
    if (arg && arg.round === 8) return { ok: false, reason: 'no-window' };
    return { ok: true, rows: [], counts: {}, blind: [{ owner: 'eccentric', why: '只有毫秒戳' }] };
  } };
  const W = load(COOL_REL, function (WA) { WA.threadIndex = ixStub(rows); WA.threadChurn = churn; });
  const r = W.threadCooldown.view({ round: 10, idleRounds: 3 });
  a(r.scannedRounds.length === 2, 'F1 只问到 2 轮（第 8 轮没给账）');
  a(r.blind.length >= 1, 'F2 问不出来的轮次进 blind（带原因）');
  a(r.unknown.length === 1 && /判不了它这 N 轮/.test(r.unknown[0].why), 'F3 该线进 unknown 而不是 cooled（没问满 = 判不了）');

  const r1 = load(COOL_REL, function (WA) { WA.threadIndex = ixStub(rows); WA.threadChurn = churnStub({}); }).threadCooldown.view({ round: '第八轮' });
  a(r1.reason === 'round-absent', 'F4 轮次给了个非数值（第八轮）⇒ round-absent，不读成第 0 轮');
  const r1b = load(COOL_REL, function (WA) { WA.threadIndex = ixStub(rows); WA.threadChurn = churnStub({}); }).threadCooldown.view({ round: 10, idleRounds: 0 });
  a(r1b.idleRounds === 1, 'F4b idleRounds=0 抬到下限 1（不是「不查任何轮」）');
  const r2 = load(COOL_REL, function (WA) { WA.threadIndex = ixStub(rows); WA.threadChurn = churnStub({}); }).threadCooldown.view({});
  a(r2.reason === 'round-absent', 'F5 完全空参也不猜');
  const r3 = load(COOL_REL, function (WA) {}).threadCooldown.view({ round: 10 });
  a(r3.reason === 'churn-absent' && /thread-churn\.js/.test(r3.why), 'F6 变更日志缺席 ⇒ churn-absent 并点名文件');
  const r4 = load(COOL_REL, function (WA) { WA.threadChurn = churnStub({}); }).threadCooldown.view({ round: 10 });
  a(r4.reason === 'index-absent', 'F7 线轴缺席 ⇒ index-absent');
}

// ===== G 零写 =====
console.log('G 零写');
{
  [DEDUPE_REL, COOL_REL].forEach(function (rel, i) {
    const code = read(rel);
    a(code.indexOf('WA.store') < 0 && code.indexOf('store.get') < 0, 'G' + (i + 1) + ' ' + rel + ' 无 store 读口');
    a(code.indexOf('.set(') < 0 && code.indexOf('transact') < 0 && code.indexOf('createElement') < 0,
      'G' + (i + 2) + ' ' + rel + ' 无写口/无 DOM');
  });
}

// ===== H 装配：去重 → 冷却 → 预算 =====
console.log('H 装配');
{
  // 摘要两条 + 去重把它们判成同源 ⇒ 只注一条
  function puzzleSrc(extra) {
    const rows = [{ lineKey: 'threads:t1', owner: 'threads', title: '谁在敲门', stageWord: '活跃',
      sentence: '谁在敲门（活跃）', complete: true, missing: [] },
    { lineKey: 'foreshadow:f1', owner: 'foreshadow', title: '谁在敲门', stageWord: '悬着',
      sentence: '谁在敲门（悬着）', complete: true, missing: [] }];
    return function (WA) {
      WA.threadDigest = { build: function () { return { ok: true, rows: rows }; } };
      WA.threadDeadline = { build: function () { return { ok: true, rows: [] }; } };
      WA.injectBudget = { tokensOf: function (s) { return String(s == null ? '' : s).length; },
        resolveBudget: function () { return { budget: 1000, source: 'stub', mode: 'manual' }; } };
      if (extra) extra(WA);
    };
  }
  const W = load(IB_REL, puzzleSrc(function (WA) {
    WA.threadDedupe = { groups: function () {
      return { ok: true, counts: { dups: 1 }, alsoIn: [{ ref: 'floor:88', keep: 'threads:t1', also: ['foreshadow:f1'], alsoCount: 1 }], unjudged: [] };
    } };
    WA.threadCooldown = { view: function () { return { ok: true, cooled: [], warm: [], unknown: [], touchKnown: false }; } };
  }));
  const r = W.threadInjectBudget.budgetView({ round: 7 });
  a(r.ok === true && r.lines.length === 1, 'H1 同源两条 ⇒ 注入只出一条');
  a(r.filtered.length === 1 && r.filtered[0].by === 'dedupe', 'H2 被去重的那条记着 by: dedupe（可复算）');
  a(r.filters.dedupe.ok === true && r.filters.dedupe.dups === 1, 'H3 filters.dedupe 报重复几处');
  a(r.lines[0].lineKey === 'threads:t1', 'H4 留下的是组里的 keep');

  const W2 = load(IB_REL, puzzleSrc(function (WA) {
    WA.threadCooldown = { view: function () { return { ok: true, cooled: [{ lineKey: 'threads:t1' }, { lineKey: 'foreshadow:f1' }], warm: [], unknown: [], touchKnown: true }; } };
  }));
  const r2 = W2.threadInjectBudget.budgetView({ round: 7, touched: [] });
  a(r2.lines.length === 0 && r2.filtered.length === 2, 'H5 该冷的两条都不注，但一条线都没删');
  a(r2.filtered.every(function (x) { return x.by === 'cooldown'; }), 'H6 两处都记着 by: cooldown');
  a(r2.filters.cooldown.ok === true && r2.filters.cooldown.cooled === 2, 'H7 filters.cooldown 报冷却几条');

  const W3 = load(IB_REL, puzzleSrc(null));   // 三台过滤引擎都不在场
  const r3 = W3.threadInjectBudget.budgetView({ round: 7 });
  a(r3.lines.length === 2, 'H8 过滤器缺席 ⇒ 照旧注入（降级，不静默丢线）');
  a(r3.filters.dedupe.ok === false && r3.filters.dedupe.reason === 'absent', 'H9 dedupe 缺席记 absent');
  a(r3.filters.cooldown.ok === false && /thread-cooldown\.js/.test(r3.filters.cooldown.why), 'H10 cooldown 缺席记 absent 并点名文件');

  const W4 = load(IB_REL, puzzleSrc(function (WA) {
    WA.threadCooldown = { view: function () { return { ok: true, cooled: [], warm: [], unknown: [], touchKnown: false }; } };
  }));
  const r4 = W4.threadInjectBudget.budgetView({});      // 没给 round
  a(r4.filters.cooldown.ok === false && r4.filters.cooldown.reason === 'round-absent', 'H11 没给 round ⇒ 冷却这层「没判」，不是「都不冷」');
  a(r4.lines.length === 2, 'H12 且不因此丢线');
}

// ===== N 负控制（两向：破坏必须变红）=====
console.log('N 负控制');
{
  const rows = [line('threads:t1', '谁在敲门'), line('foreshadow:f1', '谁在敲门')];
  const mk = function (src) {
    return load(DEDUPE_REL, function (WA) {
      WA.threadIndex = ixStub(rows);
      WA.threadAnchor = anchorStub([{ lineKey: 'threads:t1', ref: 'floor:88' }, { lineKey: 'foreshadow:f1', ref: 'floor:89' }]);
    }, src).threadDedupe.groups();
  };
  a(mk(null).groups.length === 2, 'N1a 原版：锚不同 ⇒ 两组');
  const b1 = read(DEDUPE_REL).replace("const ref = refOf[k];", "const ref = String(l.title || '');");
  a(b1 !== read(DEDUPE_REL), 'N1b 破坏锚点命中（改用标题判同源）');
  a(mk(b1).groups.length === 1, 'N1c 破坏后 B6 判据会变红（按标题把它们并成一组）');

  const rows3 = [line('threads:t1', '甲'), line('threads:t2', '乙')];
  const churn = churnStub({ 10: [], 9: [], 8: [] });
  const mk2 = function (src) {
    return load(COOL_REL, function (WA) { WA.threadIndex = ixStub(rows3); WA.threadChurn = churn; }, src)
      .threadCooldown.view({ round: 10, idleRounds: 3, touched: ['threads:t1'] });
  };
  a(mk2(null).warm.length === 1, 'N2a 原版：碰过的那条复位');
  const b2 = read(COOL_REL).replace("if (touchedSet[key]) {", "if (false) {");
  a(b2 !== read(COOL_REL), 'N2b 破坏锚点命中（无视 touched）');
  a(mk2(b2).warm.length === 0, 'N2c 破坏后 E8 判据会变红（碰过也不复位）');

  const mk3 = function (src) {
    const W = load(IB_REL, (function (WA) {
      WA.threadDigest = { build: function () {
        return { ok: true, rows: [{ lineKey: 'threads:t1', owner: 'threads', title: '甲', stageWord: '活跃', sentence: '甲（活跃）', complete: true, missing: [] }] };
      } };
      WA.threadDeadline = { build: function () { return { ok: true, rows: [] }; } };
      WA.injectBudget = { tokensOf: function (s) { return String(s).length; }, resolveBudget: function () { return { budget: 1000, mode: 'manual' }; } };
      WA.threadCooldown = { view: function () { return { ok: true, cooled: [{ lineKey: 'threads:t1' }], warm: [], unknown: [], touchKnown: true }; } };
    }), src);
    return W.threadInjectBudget.budgetView({ round: 3 });
  };
  a(mk3(null).lines.length === 0, 'N3a 原版：该冷的线不注');
  const b3 = read(IB_REL).replace("if (skip[x.lineKey]) {", "if (false) {");
  a(b3 !== read(IB_REL), 'N3b 破坏锚点命中（不应用过滤器）');
  a(mk3(b3).lines.length === 1, 'N3c 破坏后 H5 判据会变红（冷却失效，线被注进去）');
}

console.log('');
console.log('V40-EX14-EX15: ' + (fail ? 'FAIL ' + fail + ' / ' + (pass + fail) : 'pass（' + pass + ' 项）'));
process.exitCode = fail ? 1 : 0;