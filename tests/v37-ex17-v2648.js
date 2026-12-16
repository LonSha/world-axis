#!/usr/bin/env node
// WorldAxis tests/v37-ex17-v2648.js (v2.648.0) — EXV37-17 休止期世界推进 专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────────
//   `interlude` 只是幕间的容器；幕间里世界静止：停三个月，债不生息、伤不好、伏笔不到期。
//   本锁盯三类假绿：
//     ① **零天也在推**：days=0 仍去调 accrue（写 lastAccrualAt），「没走的时间」也长了利息；
//     ② **拿天数顶轮数**：伤病引擎按轮推进，天→轮是臆造换算（本仓明令不许）；
//     ③ **空摘要装作有变化 / 有缺口装作没缺口**：无息也编一条、unmeasured 被吞掉。
//   每条破坏都「恰中 1 次」。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：两个口 / **五个**源名钉死（R355 由三源扩到五源）/ 零 localStorage / 零天分支在源调用之前。
//   D 引擎行为：零天零变化且零调用、利息、伤病（需要轮）、伏笔到期、缺口单列、reason 三档、
//              平行世界时间轴跟着走、伏笔到期长世界岔口。
//   E 边界：坏天数、坏轮数、disabled、三源全缺席（此时平行世界仍跟着走、且不登记空岔口）。
//   N 负控制：零天不早返回 / 天数顶轮 / 无息编变化 / 吞 unmeasured / 变化丢源 / 结束时刻不换算。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }

const SRC = fs.readFileSync(path.join(BASE, 'engines/interlude-tick.js'), 'utf8');
const DAY = 24 * 60 * 60 * 1000;
const T0 = 1700000000000;
console.log('=== v37-ex17-v2648: EXV37-17 休止期世界推进 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(SRC.indexOf('function tick(') >= 0 && SRC.indexOf('function summary(') >= 0,
  'A1: tick / summary 各有自己的口');
  // R360 修（R359 漏跟）：R359 又加了两个源（`world-brief` 年表 / `causal` 结局树），
  //   产品代码改了、这把锁里**钉死的字面量**没跟 ⇒ A2 红。这里改成「剥空白后整张表逐字比对」：
  //   仍然钉死（名字与顺序都不许自由发挥），只是不再依赖源码怎么折行。
  const flatSrc = SRC.replace(/\s+/g, ' ');
  const wantSrc = "sources: ['credit-ledger', 'injury-state', 'payoff-deadline', 'parallel-world', 'branch-tree', 'world-brief', 'causal']";
  a(flatSrc.indexOf(wantSrc) >= 0,
    'A2: 七个源名钉死且顺序固定（R355 五源 → R359 七源：加「年表」与「结局树」，仍不许自由发挥）');
a(SRC.indexOf('localStorage') < 0,
  'A3: 零 localStorage（设置走 settingsBus）');
{
  const iZero = SRC.indexOf('if (days === 0) {');
  const iCredit = SRC.indexOf('tickCredit(at, changes, gaps, cap);');
  a(iZero > 0 && iCredit > iZero,
    'A4: 零天分支**排在所有源调用之前**（不是先调后清）');
}

// ── 夹具：真源换成 spy ──────────────────────────────────────────
function mkWA(opt) {
  const o = opt || {};
  const calls = { accrue: [], injuryTick: [], overdue: [] };
  const WA = {
    clock: { now: function () { return o.now == null ? T0 : o.now; } }
  };
  if (o.noCredit !== true) {
    WA.creditLedger = {
      list: function () {
        return (o.debts || []).map(function (d) { return { id: d.id, status: d.status || 'open' }; });
      },
      accrue: function (id, at) {
        calls.accrue.push({ id: id, at: at });
        const d = (o.debts || []).filter(function (x) { return x.id === id; })[0] || {};
        if (d.refuse) return { ok: false, reason: d.refuse };
        return { ok: true, accrued: (d.accrued == null ? 7 : d.accrued) };
      }
    };
  }
  if (o.noInjury !== true) {
    WA.injuryState = {
      tick: function (spec) {
        calls.injuryTick.push(spec);
        return { ok: true, rounds: spec.rounds, advanced: (o.advances || []).slice(), count: (o.advances || []).length };
      }
    };
  }
  if (o.noPayoff !== true) {
    WA.payoffDeadline = {
      overdue: function (spec) {
        calls.overdue.push(spec);
        return { ok: true, at: spec.at, count: (o.overdue || []).length, rows: (o.overdue || []).slice(),
          unmeasured: [], unmeasuredCount: o.unmeasuredCount || 0 };
      }
    };
  }
  WA.__calls = calls;
  return WA;
}
function load(src, WA) { vm.runInNewContext(src, { window: { WorldAxis: WA } }, { filename: 'interlude-tick.js' }); return WA; }
function scene(opt) { return load(SRC, mkWA(opt)); }

// ── D 引擎行为 ──────────────────────────────────────────────────
{
  const WA = scene({ debts: [{ id: 'c1', accrued: 12 }], advances: [{ who: '阿岚', part: '左手', from: 'hurt', to: 'scarred' }],
    overdue: [{ id: 't_ring', title: '指环', daysOver: 3 }] });
  const r = WA.interludeTick.tick({ days: 0, rounds: 2 });
  a(r.ok === true && r.reason === 'zero-days' && r.count === 0 && r.changes.length === 0 && r.gaps.length === 0,
    'D1a: 零天 ⇒ 一条变化、一条缺口都没有');
  a(WA.__calls.accrue.length === 0 && WA.__calls.injuryTick.length === 0 && WA.__calls.overdue.length === 0,
    'D1b: 零天时**一个源都没被调用**（双侧判据：不是「调完再清空」）');
}
{
  const WA = scene({ debts: [{ id: 'c1', accrued: 12 }] });
  const r = WA.interludeTick.tick({ days: 30, at: T0 + 30 * DAY });
  const c = r.changes.filter(function (x) { return x.source === 'credit-ledger'; })[0];
  a(r.ok === true && r.count >= 1 && c && c.id === 'c1' && c.kind === 'interest'
    && c.text.indexOf('计息 12') >= 0 && c.text.indexOf('creditLedger.accrue') >= 0,
    'D2: 利息变化带源头与行号级 id（text 里写明是哪一笔、从哪个口算出来的）');
}
{
  const WA = scene({ debts: [{ id: 'c1' }], advances: [{ who: '阿岚', part: '左手', from: 'hurt', to: 'scarred' }] });
  const r = WA.interludeTick.tick({ days: 30, at: T0 + 30 * DAY });
  const g = r.gaps.filter(function (x) { return x.source === 'injury-state'; })[0];
  a(g && g.reason === 'needs-rounds' && WA.__calls.injuryTick.length === 0,
    'D3: 没给 rounds ⇒ 伤病进 gaps 写 needs-rounds，**且不调用 tick**（不拿天数顶轮数）');
}
{
  const WA = scene({ debts: [], advances: [{ who: '阿岚', part: '左手', from: 'hurt', to: 'scarred' }] });
  const r = WA.interludeTick.tick({ days: 30, rounds: 2, at: T0 + 30 * DAY });
  const c = r.changes.filter(function (x) { return x.source === 'injury-state'; })[0];
  a(c && c.id === '阿岚/左手' && c.text.indexOf('rounds=2') >= 0 && WA.__calls.injuryTick[0].rounds === 2,
    'D4: 给了 rounds 才推进伤病，摘要里写明用的是轮数（可追问到源）');
}
{
  const WA = scene({ debts: [], overdue: [{ id: 't_ring', title: '指环的来路', daysOver: 5 }] });
  const r = WA.interludeTick.tick({ days: 10, at: T0 + 10 * DAY });
  const c = r.changes.filter(function (x) { return x.source === 'payoff-deadline'; })[0];
  a(c && c.id === 't_ring' && c.kind === 'overdue' && c.text.indexOf('逾期 5 天') >= 0,
    'D5: 伏笔到期进摘要（不重复判超期：读的是 payoff-deadline 的清单）');
}
{
  const WA = scene({ debts: [], unmeasuredCount: 2 });
  const r = WA.interludeTick.tick({ days: 10, at: T0 + 10 * DAY });
  const g = r.gaps.filter(function (x) { return x.source === 'payoff-deadline' && x.reason === 'unmeasured'; })[0];
  a(g && g.count === 2 && r.count === 0,
    'D6: 没定期限的伏笔只进 gaps 不进变化（没量过 ≠ 已还清）');
}
{
  const WA = scene({ debts: [{ id: 'c1', accrued: 0 }] });
  const r = WA.interludeTick.tick({ days: 10, at: T0 + 10 * DAY });
  a(r.count === 0 && r.reason === 'nothing-to-advance',
    'D7: 一分利息都没长 ⇒ 一条变化都不编（reason 如实说 nothing-to-advance）');
}
{
  const WA = scene({ debts: [{ id: 'c1', accrued: 9 }] });
  const r = WA.interludeTick.summary({ days: 45, at: T0 + 45 * DAY });
  a(r.ok === true && r.text.indexOf('这 45 天') >= 0 && r.text.indexOf('计息 9') >= 0,
    'D8: summary 把「多少天 + 哪几条变化」说成一行人话');
}
{
  const WA = scene({ debts: [], overdue: [] });
  const r = WA.interludeTick.tick({ days: 3 });
  a(r.ok === true && r.at === T0 + 3 * DAY,
    'D9: 不给 at 时，幕间结束时刻 = 现在 + days×DAY');
}
{
  const WA = scene({ debts: [{ id: 'c1', accrued: 3 }], advances: [{ who: '阿岚', part: '左手', from: 'hurt', to: 'scarred' }],
    overdue: [{ id: 't_ring', title: '指环', daysOver: 1 }] });
  const r = WA.interludeTick.tick({ days: 7, rounds: 1, at: T0 + 7 * DAY });
  const allSourced = r.changes.length >= 3 && r.changes.every(function (c) {
    return typeof c.source === 'string' && c.source && typeof c.id === 'string' && c.id && typeof c.text === 'string' && c.text;
  });
  a(allSourced, 'D10: 每条变化都带 source + id + text（能被逐条追问到源，不许只有一句话）');
}

// ── E 边界 ──────────────────────────────────────────────────────
{
  const WA = scene({});
  const neg = WA.interludeTick.tick({ days: -1 });
  const frac = WA.interludeTick.tick({ days: 1.5 });
  const big = WA.interludeTick.tick({ days: 99999 });
  a(neg.reason === 'bad-days' && frac.reason === 'bad-days' && big.reason === 'bad-days'
    && Array.isArray(big.allowed) && big.allowed[0] === 0,
    'E1: 坏天数（负 / 小数 / 超上限）全部拒收，并交回 allowed 区间');
}
{
  const WA = scene({});
  const r = WA.interludeTick.tick({ days: 5, rounds: -2 });
  a(r.ok === false && r.reason === 'bad-rounds' && r.rounds === -2,
    'E2: 坏轮数拒收（负轮不许悄悄当 0）');
}
{
  const WA = mkWA({});
  WA.settingsBus = { read: function () { return { enabled: false }; }, normalize: function (r, v) { return v; } };
  const W2 = load(SRC, WA);
  const r = W2.interludeTick.tick({ days: 10, at: T0 });
  a(r.ok === false && r.reason === 'disabled' && WA.__calls.accrue.length === 0,
    'E3: 关着的时候拒收，且不碰任何源');
}
{
  const WA = scene({ noCredit: true, noInjury: true, noPayoff: true });
  const r = WA.interludeTick.tick({ days: 10, at: T0 });
  a(r.ok === true && r.gaps.slice(0, 3).map(function (g) { return g.source; }).join(',') === 'credit-ledger,injury-state,payoff-deadline',
    'E4: 三源全缺席 ⇒ 仍 ok，但三条缺口逐条点名（不静默报「世界没变化」）');
  // R355 的两向：主线三源缺席时，平行世界**要么照样跟着走、要么被点名缺席**——
  //   两种都不许静默（本夹具的 scene 只装三台引擎，所以这里走的是「点名缺席」那一路；
  //   真仓里平行世界在，走的是「clock 变化」那一路，两路由 tests/selfrun-worldline-v2665.js 覆盖）。
  const hasPW = !!(WA.parallelWorld && typeof WA.parallelWorld.ageBy === 'function');
  const pwChanges = r.changes.filter(function (c) { return c.source === 'parallel-world'; });
  const pwGap = r.gaps.filter(function (g) { return g.source === 'parallel-world'; });
  // R360 修（R359 漏跟）：平行世界现在有**两个消费者** —— 时间轴（tickParallel）与回灌（tickParallelBackflow）。
  //   它缺席时两处各点一次「absent」，所以这里是 **2** 条缺口，不是 1 条：
  //   合成一条的话，「回灌没跑」会被时间轴那条缺口盖住 —— 那正是本仓最忌的静默。
  a(hasPW ? pwChanges.length >= 1 : (pwGap.length === 2 && pwGap.every(function (g) { return g.reason === 'absent'; })),
    'E4b: 平行世界在 ⇒ 时间轴前进一条；不在 ⇒ **两条**缺口各点一次（时间轴 + 回灌，原因都写 absent）'
      + '（两种都不许静默；实 hasPW=' + hasPW + ' / changes=' + pwChanges.length + ' / gaps=' + pwGap.length + '）');
  a(!r.changes.some(function (c) { return c.source === 'branch-tree'; }),
    'E4c: 没有到期伏笔 ⇒ 不登记世界岔口（不许长假节点）');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据函数，破坏源码后应变红）');
function cut(src, from, to, tag) {
  const n = src.split(from).length - 1;
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次');
  return src.split(from).join(to);
}
// 共用判据：零天时一个源都不许被调用
function zeroDaysNoCalls(src) {
  const WA = load(src, mkWA({ debts: [{ id: 'c1', accrued: 5 }] }));
  WA.interludeTick.tick({ days: 0, rounds: 1 });
  return WA.__calls.accrue.length === 0 && WA.__calls.injuryTick.length === 0 && WA.__calls.overdue.length === 0;
}
{
  const s = cut(SRC, "    if (days === 0) {\n      stati.zeroDays++;\n      stati.lastReason = 'zero-days';\n      return { ok: true, reason: 'zero-days', days: 0, at: null, count: 0, changes: [], gaps: [], capped: false };\n    }\n",
    '', 'zero-days');
  a(zeroDaysNoCalls(s) === false, 'N1: 拿掉零天早返回 ⇒「零天零调用」变红（没走的时间也长了利息）');
}
{
  const s = cut(SRC, "    if (rounds == null) { gaps.push({ source: 'injury-state', reason: 'needs-rounds' }); return; }",
    '    if (rounds == null) rounds = 0;', 'rounds');
  const WA = load(s, mkWA({ debts: [], advances: [{ who: '阿岚', part: '左手', from: 'hurt', to: 'scarred' }] }));
  const r = WA.interludeTick.tick({ days: 30, at: T0 + 30 * DAY });
  const g = r.gaps.filter(function (x) { return x.source === 'injury-state'; })[0];
  a(!(g && g.reason === 'needs-rounds'), 'N2: 天数顶轮数 ⇒「needs-rounds」变红（臆造换算）');
}
{
  const s = cut(SRC, '      if (!hit.accrued) return;   // 真没长利息就不许编一条「变化」（零变化也是读数）',
    '', 'zero-interest');
  const WA = load(s, mkWA({ debts: [{ id: 'c1', accrued: 0 }] }));
  const r = WA.interludeTick.tick({ days: 10, at: T0 + 10 * DAY });
  a(!(r.count === 0 && r.reason === 'nothing-to-advance'),
    'N3: 无息也编一条变化 ⇒「空摘要不装变化」变红');
}
{
  const s = cut(SRC, "    if (o.unmeasuredCount) gaps.push({ source: 'payoff-deadline', reason: 'unmeasured', count: o.unmeasuredCount });",
    '', 'unmeasured');
  const WA = load(s, mkWA({ debts: [], unmeasuredCount: 2 }));
  const r = WA.interludeTick.tick({ days: 10, at: T0 + 10 * DAY });
  a(!r.gaps.some(function (g) { return g.reason === 'unmeasured'; }),
    'N4: 吞掉 unmeasured ⇒「没量过 ≠ 已还清」变红');
}
{
  const s = cut(SRC, "source: 'credit-ledger', kind: 'interest', id: r.id,", "source: 'credit-ledger', kind: 'interest', id: '',", 'id');
  const WA = load(s, mkWA({ debts: [{ id: 'c1', accrued: 4 }] }));
  const r = WA.interludeTick.tick({ days: 10, at: T0 + 10 * DAY });
  a(!(r.changes.length && r.changes.every(function (c) { return !!c.id; })),
    'N5: 变化丢掉行号级 id ⇒「每条都能追问到那一笔」变红');
}
{
  const s = cut(SRC, 'const DAY_MS = 24 * 60 * 60 * 1000;', 'const DAY_MS = 1;', 'dayms');
  const WA = load(s, mkWA({ debts: [], overdue: [] }));
  const r = WA.interludeTick.tick({ days: 3, at: null });
  a(r.at !== T0 + 3 * 24 * 60 * 60 * 1000, 'N6: 天→毫秒不换算 ⇒「结束时刻 = 现在 + days×DAY」变红');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);