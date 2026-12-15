#!/usr/bin/env node
/**
 * WorldAxis tests/selfrun-worldline-v2665.js — 「世界自己转」把平行世界与世界线也带上（v2.665.0+1 · R355）
 *
 * ── 它治什么（缺口，先用现场说清）────────────────────────────────────────
 *  `tests/self-running-world-v2657.js` 已经证明「推一天，主线的账会自己动」：
 *  债生息、伤恶化、伏笔到期。但那条判据只覆盖**主线**。当时的世界是这样的：
 *
 *    玩家停三个月回来：主线账目全动了 —— 而**平行世界**还停在离开那一刻的钟上，
 *    **世界线**上一个岔口都没长出来。世界自己转，只转了半台机器。
 *
 *  于是本批（R355）给 `interludeTick` 加了第 4、5 个源：
 *    · `parallel-world`：只推**时间轴**（`ageBy`，不调模型），到阈值把 `due-inference` 列成缺口；
 *    · `branch-tree`：伏笔到期 = 世界自己走到岔口 ⇒ 登记一格 `origin:'world'` 的分叉（不给 choice）。
 *
 * ── 判据分组（逐条两向）─────────────────────────────────────────────
 *  A 时间轴：零天零写 / 累加 / 阈值两向（6 天不 due、7 天 due）/ 读数与账一致 / 关着时拒收
 *  B 幕间带平行世界：有 clock 变化 / 零天不写 / 到阈值点名 due-inference
 *  C 世界岔口：伏笔到期长出 `origin:'world'` 一格、无 choice、与玩家分叉分开计数
 *  D 两向与去重：同一伏笔不重复长格 / 没有到期不长格 / 分支树关着要点名而不是静默 / 读的是真账
 *
 *  C 段用**替身**顶掉 `payoffDeadline`（返回一条到期）：本锁要验的是「幕间拿到到期之后做了什么」，
 *  而不是「payoff 自己判得对不对」—— 后者由 `tests/v39-ex17-v2653.js` / `payoff` 自己的锁负责。
 */
'use strict';

const path = require('path');
const fs = require('fs');

const ROOT = path.join(__dirname, '..');

let pass = 0, fail = 0;
function A(c, m, extra) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m + (extra ? ' —— ' + extra : '')); } }

function boot() {
  const sync = require('./ui-gate-sync.js');
  try { global.localStorage.clear(); } catch (e) { /* 无宿主 */ }
  return sync.fresh({}).WA;
}
function snapshotOf(WA) {
  // 逐字快照：判「零写」时必须比字节，不能比「字段还在不在」
  return JSON.stringify((WA.store.get() || {}).parallelWorld || null);
}

(async function run() {
  // ══════════ A. 平行世界时间轴 ══════════
  console.log('\nA. 平行世界时间轴（ageBy：只推时间，不调模型）');
  let WA = boot();
  A(!!(WA.parallelWorld && typeof WA.parallelWorld.ageBy === 'function'), 'A0 真仓引擎里 ageBy 存在（本批新增的口）');

  const before = snapshotOf(WA);
  const z = WA.parallelWorld.ageBy(0);
  A(z.ok === true && z.days === 0 && z.due === false && snapshotOf(WA) === before,
    'A1 零天：不写一个字节（前后快照逐字相同）');

  const a3 = WA.parallelWorld.ageBy(3);
  A(a3.ok === true && a3.agedDays === 3 && a3.due === false,
    'A2 累加：3 天后 agedDays=3、未到阈值不 due（实 ' + JSON.stringify({ aged: a3.agedDays, due: a3.due }) + '）');

  const a4 = WA.parallelWorld.ageBy(4);
  A(a4.agedDays === 7 && a4.due === true && a4.threshold === 7,
    'A3 阈值两向：3+4=7 天 ⇒ due 为真，阈值为 7（实 ' + JSON.stringify({ aged: a4.agedDays, due: a4.due, th: a4.threshold }) + '）');

  const st = WA.parallelWorld.stat();
  A(st.agedDays === 7 && st.due === true,
    'A4 读数与账一致：stat() 报 agedDays=7 / due=true（不是另一份缓存）');

  // 读的是真账：直改存储后立刻反映（防「内部变量当账」）
  WA.store.transact(function (d) { d.parallelWorld = d.parallelWorld || {}; d.parallelWorld.agedDays = 99; }, 'test-set-aged');
  const a99 = WA.parallelWorld.ageBy(1);
  A(a99.agedDays === 100, 'A5 读的是真账：存储里写 99 之后 ageBy(1) 得 100（实 ' + a99.agedDays + '）');

  WA.parallelWorld.setSettings({ enabled: false });
  const agedBefore = snapshotOf(WA);
  const off = WA.parallelWorld.ageBy(5);
  A(off.ok === false && off.reason === 'disabled' && snapshotOf(WA) === agedBefore,
    'A6 关着：拒收（reason=disabled）且一个字节都不写');
  WA.parallelWorld.setSettings({ enabled: true });

  // ══════════ B. 幕间带平行世界 ══════════
  console.log('\nB. 幕间结算 ×平行世界');
  WA = boot();
  const t1 = WA.interludeTick.tick({ days: 2, at: Date.now() });
  const clk = t1.changes.filter(function (c) { return c.source === 'parallel-world' && c.kind === 'clock'; });
  A(clk.length === 1 && t1.sources.indexOf('parallel-world') >= 0,
    'B1 推 2 天 ⇒ 摘要里有一条「平行世界时间前进」且该源在 sources 名单内');
  A(WA.parallelWorld.stat().agedDays === 2, 'B2 账跟着走：agedDays=2（实 ' + WA.parallelWorld.stat().agedDays + '）');

  const agedBefore0 = WA.parallelWorld.stat().agedDays;
  const t0 = WA.interludeTick.tick({ days: 0 });
  A(t0.changes.length === 0 && WA.parallelWorld.stat().agedDays === agedBefore0,
    'B3 零天：零变化，且 agedDays 不动（' + agedBefore0 + ' ⇒ ' + WA.parallelWorld.stat().agedDays + '）');

  const t7 = WA.interludeTick.tick({ days: 5, at: Date.now() });
  const dueGap = t7.gaps.filter(function (g) { return g.source === 'parallel-world' && g.reason === 'due-inference'; });
  A(WA.parallelWorld.stat().agedDays === 7 && dueGap.length === 1,
    'B4 到阈值：累计 7 天 ⇒ 缺口里点名 due-inference（该推演了，不是静默）',
    JSON.stringify({ aged: WA.parallelWorld.stat().agedDays, gaps: t7.gaps.map(function (g) { return g.source + ':' + g.reason; }) }));

  // ══════════ C. 世界线：世界自己走到岔口 ══════════
  console.log('\nC. 幕间 ×世界线（伏笔到期 = 世界自己的岔口）');
  WA = boot();
  const realPD = WA.payoffDeadline;
  WA.payoffDeadline = {
    overdue: function () { return { ok: true, rows: [{ id: 'fs-old-house', title: '老宅房契', daysOver: 5 }], unmeasuredCount: 0 }; }
  };
  const nodes0 = WA.branchTree.stat().nodes;
  const tc = WA.interludeTick.tick({ days: 1, at: Date.now() });
  WA.payoffDeadline = realPD;

  const forkChange = tc.changes.filter(function (c) { return c.source === 'branch-tree' && c.kind === 'world-fork'; });
  const tree = WA.branchTree.tree();
  const node = tree.nodes[0] || null;
  A(forkChange.length === 1 && WA.branchTree.stat().nodes === nodes0 + 1,
    'C1 伏笔到期 ⇒ 摘要里一条 world-fork，分支树多一格（' + nodes0 + ' ⇒ ' + WA.branchTree.stat().nodes + '）');
  A(node && node.origin === 'world' && node.choice === '' && node.options === 3,
    'C2 那一格是 `origin:world`、三条走法、**没有 choice**（世界还没裁定）',
    JSON.stringify(node));
  A(WA.branchTree.stat().world === 1 && WA.branchTree.stat().player === 0,
    'C3 两种分叉分开计数：world=1 / player=0');

  // ══════════ D. 两向与去重 ══════════
  console.log('\nD. 去重 / 反向 / 关着时点名 / 读真账');
  // D1 同一伏笔仍到期 ⇒ 不长新格，且如实说「已经记过」
  WA.payoffDeadline = {
    overdue: function () { return { ok: true, rows: [{ id: 'fs-old-house', title: '老宅房契', daysOver: 6 }], unmeasuredCount: 0 }; }
  };
  const nodesBeforeDup = WA.branchTree.stat().nodes;
  const td = WA.interludeTick.tick({ days: 1, at: Date.now() });
  WA.payoffDeadline = realPD;
  const noted = td.gaps.filter(function (g) { return g.source === 'branch-tree' && g.reason === 'already-noted'; });
  A(WA.branchTree.stat().nodes === nodesBeforeDup && noted.length === 1,
    'D1 同一伏笔再次到期：不重复长格（节数 ' + nodesBeforeDup + ' 不变），缺口点名 already-noted');

  // D2 没有到期 ⇒ 一格都不长
  WA.payoffDeadline = { overdue: function () { return { ok: true, rows: [], unmeasuredCount: 0 }; } };
  const nodesBeforeNone = WA.branchTree.stat().nodes;
  const tn = WA.interludeTick.tick({ days: 1, at: Date.now() });
  WA.payoffDeadline = realPD;
  A(WA.branchTree.stat().nodes === nodesBeforeNone
    && !tn.changes.some(function (c) { return c.source === 'branch-tree'; }),
    'D2 没有到期伏笔 ⇒ 不长格（空登记会让树长假节点）');

  // D3 分支树关着 ⇒ 拒收要**点名**，不许静默
  WA.branchTree.setSettings({ enabled: false });
  WA.payoffDeadline = {
    overdue: function () { return { ok: true, rows: [{ id: 'fs-2', title: '另一条伏笔', daysOver: 2 }], unmeasuredCount: 0 }; }
  };
  const nodesBeforeOff = WA.branchTree.stat().nodes;
  const toff = WA.interludeTick.tick({ days: 1, at: Date.now() });
  WA.payoffDeadline = realPD;
  const offGap = toff.gaps.filter(function (g) { return g.source === 'branch-tree' && g.reason === 'disabled'; });
  A(offGap.length === 1 && WA.branchTree.stat().nodes === nodesBeforeOff,
    'D3 分支树关着：拒收并点名 `branch-tree:disabled`（不静默当成功）');
  WA.branchTree.setSettings({ enabled: true });

  // D4 负控制：本测试全程没改真源码
  const srcBranch = fs.readFileSync(path.join(ROOT, 'engines/branch-tree.js'), 'utf8');
  const srcInter = fs.readFileSync(path.join(ROOT, 'engines/interlude-tick.js'), 'utf8');
  A(srcBranch.indexOf("origin: (n.origin === 'world')") >= 0
    && srcInter.indexOf('tickParallel(days, changes, gaps, cap);') >= 0,
    'D4 负控制：真源码里两处接线都在（读源码而不是读内存副本）');


  // ══════════ E. 平行世界：高影响事件回灌主线（R358）══════════
  console.log('\nE. backflow：把已经发生的 high/critical 搬回主线（不调模型）');
  WA = boot();
  A(!!(WA.parallelWorld && typeof WA.parallelWorld.backflow === 'function'),
    'E0 真仓引擎里 backflow 存在（R358 新增的口）');

  // E1 账上什么都没有 ⇒ 零条、零写
  const b0 = snapshotOf(WA);
  const r0 = WA.parallelWorld.backflow({ at: Date.now() });
  A(r0.ok === true && r0.moved.length === 0 && snapshotOf(WA) === b0,
    'E1 账上没有高影响事件 ⇒ moved 0 且一个字节都不写（零条不许编成「搬过了」）');

  // E2 只有 high/critical 被搬，mid 一个都不动
  const seedModules = function () {
    WA.store.transact(function (d) {
      d.parallelWorld = d.parallelWorld || { clock: '', npcs: [], relations: [], modules: [], round: 0 };
      d.parallelWorld.modules = [
        { id: 'pwmd_a', title: '老宅夜里塌了', impact_level: 'critical', perspective: '账房', detail: '压死了三个', at: 1 },
        { id: 'pwmd_b', title: '米价翻倍', impact_level: 'high', perspective: '', detail: '', at: 2 },
        { id: 'pwmd_c', title: '街口换了招牌', impact_level: 'mid', perspective: '掌柜', detail: '', at: 3 }
      ];
    }, 'test-seed-modules');
  };
  seedModules();
  const r1 = WA.parallelWorld.backflow({ at: Date.now() });
  const movedIds = r1.moved.map(function (m) { return m.id; }).sort().join(',');
  A(r1.ok === true && movedIds === 'pwmd_a,pwmd_b',
    'E2 只搬 high/critical：critical + high 各一条，mid 留在原地（实 ' + movedIds + '）',
    JSON.stringify(r1.moved.map(function (m) { return m.id + ':' + m.impact_level; })));

  // E3 一条只搬一次：再搬一次是零条（戳盖在模块自己身上，不新开第二份账）
  const b1 = snapshotOf(WA);
  const r2 = WA.parallelWorld.backflow({ at: Date.now() });
  A(r2.moved.length === 0 && snapshotOf(WA) === b1,
    'E3 同一条不搬第二次（moved 0、零写）—— 去重的戳在模块自己身上');

  // E4 幕间真的带上了这一台：变化里有 backflow，年表里多出条目（注入面才叫「渗回主线」）
  WA = boot();
  seedModules();
  const chro0 = ((WA.store.get() || {}).chronicle || []).length;
  const tb = WA.interludeTick.tick({ days: 3, at: Date.now() });
  const flows = tb.changes.filter(function (c) { return c.source === 'parallel-world' && c.kind === 'backflow'; });
  const chro1 = ((WA.store.get() || {}).chronicle || []).length;
  A(flows.length === 2 && chro1 === chro0 + 2 && tb.sources.indexOf('world-brief') >= 0,
    'E4 幕间结算把两条高影响事件搬进年表（变化 2 条 / 年表 ' + chro0 + ' ⇒ ' + chro1 + '）',
    JSON.stringify({ flows: flows.length, chro: [chro0, chro1], gaps: tb.gaps.map(function (g) { return g.source + ':' + g.reason; }) }));

  // E5 关着 ⇒ 拒收且零写
  WA.parallelWorld.setSettings({ enabled: false });
  const b2 = snapshotOf(WA);
  const r3 = WA.parallelWorld.backflow({ at: Date.now() });
  A(r3.ok === false && r3.reason === 'disabled' && snapshotOf(WA) === b2,
    'E5 关着：拒收（disabled）且一个字节都不写');
  WA.parallelWorld.setSettings({ enabled: true });

  // E6 负控制：搬运不许调模型（幕间里插一次生成会让结算不可复现）
  const srcPW = fs.readFileSync(path.join(ROOT, 'engines/parallel-world.js'), 'utf8');
  const bfBody = srcPW.slice(srcPW.indexOf('function backflow(o)'), srcPW.indexOf('const pw = WA.parallelWorld = {'));
  A(bfBody.length > 200 && bfBody.indexOf('apiRouter') < 0 && bfBody.indexOf('advance(') < 0,
    'E6 负控制：backflow 函数体内零 apiRouter / 零 advance —— 它只搬，不生成');

  // ══════════ F. 世界线：世界自己把岔口走完（裁定闭环，R358）══════════
  console.log('\nF. 世界岔口的裁定闭环（规则来源 = causal.endingsTree，不新造打分）');
  WA = boot();
  const realCausal = WA.causal;
  const mkWorldFork = function (seed) {
    return WA.branchTree.fork({ prompt: '伏笔到期[' + seed + ']：测试用岔口',
      options: ['兑现', '延后', '作废'], origin: 'world', source: 'test' });
  };

  // F1 待裁的岔口被走完一次（choice 落在三条词表里）
  const fk1 = mkWorldFork('fs-a');
  WA.causal = { endingsTree: function () { return { ok: true, roots: 0, leaves: [], blocked: 0 }; } };
  const tr1 = WA.interludeTick.tick({ days: 1, at: Date.now() });
  WA.causal = realCausal;
  const n1 = (WA.branchTree.tree().nodes || []).filter(function (n) { return n.id === fk1.id; })[0];
  const ch1 = tr1.changes.filter(function (c) { return c.source === 'branch-tree' && c.kind === 'world-choice'; });
  A(!!n1 && n1.choice !== '' && ['兑现', '延后', '作废'].indexOf(n1.choice) >= 0 && ch1.length === 1,
    'F1 一 tick 之后那格有了 choice（实 ' + (n1 && n1.choice) + '），摘要里一条 world-choice');

  // F2 零在途链 ⇒ 作废（世界没有下文）
  const fk2 = mkWorldFork('fs-b');
  WA.causal = { endingsTree: function () { return { ok: true, roots: 0, leaves: [], blocked: 0 }; } };
  WA.interludeTick.tick({ days: 1, at: Date.now() });
  WA.causal = realCausal;
  const n2 = (WA.branchTree.tree().nodes || []).filter(function (x) { return x.id === fk2.id; })[0];
  A(!!n2 && n2.choice === '作废', 'F2 causal 现场零在途链 ⇒ 世界判「作废」（实 ' + (n2 && n2.choice) + '）');

  // F3 有链被阻断 ⇒ 延后（世界自己还卡着）
  const fk3 = mkWorldFork('fs-c');
  WA.causal = { endingsTree: function () {
    return { ok: true, roots: 1, blocked: 1, leaves: [{ id: 'cs_1', reachable: ['cancelled'], blocked: true }] };
  } };
  WA.interludeTick.tick({ days: 1, at: Date.now() });
  WA.causal = realCausal;
  const n3 = (WA.branchTree.tree().nodes || []).filter(function (x) { return x.id === fk3.id; })[0];
  A(!!n3 && n3.choice === '延后', 'F3 causal 说这条链 blocked ⇒ 世界判「延后」（实 ' + (n3 && n3.choice) + '）');

  // F4 有在途链、零阻断 ⇒ 兑现（世界能走完）
  const fk4 = mkWorldFork('fs-d');
  WA.causal = { endingsTree: function () {
    return { ok: true, roots: 1, blocked: 0, leaves: [{ id: 'cs_2', reachable: ['cancelled', 'settled'], blocked: false }] };
  } };
  WA.interludeTick.tick({ days: 1, at: Date.now() });
  WA.causal = realCausal;
  const n4 = (WA.branchTree.tree().nodes || []).filter(function (x) { return x.id === fk4.id; })[0];
  A(!!n4 && n4.choice === '兑现', 'F4 causal 说可达 settled ⇒ 世界判「兑现」（实 ' + (n4 && n4.choice) + '）');

  // F5 一 tick 至多裁一条（两格待裁 ⇒ 还剩一格空 choice）
  const fk5 = mkWorldFork('fs-e');
  const fk6 = mkWorldFork('fs-f');
  WA.causal = { endingsTree: function () { return { ok: true, roots: 0, leaves: [], blocked: 0 }; } };
  WA.interludeTick.tick({ days: 1, at: Date.now() });
  WA.causal = realCausal;
  const nodes5 = WA.branchTree.tree().nodes || [];
  const left = [fk5, fk6].map(function (k) {
    return (nodes5.filter(function (x) { return x.id === k.id; })[0] || {}).choice;
  });
  A(left.filter(function (c) { return c === ''; }).length === 1,
    'F5 一 tick 只裁一条（两格里只剩一格待裁，实 ' + JSON.stringify(left) + '）');

  // F6 本趟刚长出来的不裁：先结旧账、再走新路（顺序不是随口定的）
  WA = boot();
  const realPD2 = WA.payoffDeadline;
  WA.payoffDeadline = { overdue: function () { return { ok: true, rows: [{ id: 'fs-new', title: '新房契', daysOver: 3 }], unmeasuredCount: 0 }; } };
  const tf = WA.interludeTick.tick({ days: 1, at: Date.now() });
  WA.payoffDeadline = realPD2;
  const newNode = (WA.branchTree.tree().nodes || [])[0] || null;
  A(tf.changes.some(function (c) { return c.kind === 'world-fork'; })
    && !!newNode && newNode.origin === 'world' && newNode.choice === '',
    'F6 本趟新长出来的岔口**不给 choice**（刚走到岔口就自己走完，那是过场不是分叉）',
    JSON.stringify(newNode));

  // F7 causal 缺席 ⇒ 点名而不是静默，且不落子
  const fk7 = mkWorldFork('fs-g');
  WA.causal = {};   // 空对象 ≈ 本环境没有这个引擎：宁可「口不在」，也不把别的源一起弄崩
  const tr7 = WA.interludeTick.tick({ days: 1, at: Date.now() });
  WA.causal = realCausal;
  const n7 = (WA.branchTree.tree().nodes || []).filter(function (x) { return x.id === fk7.id; })[0];
  const g7 = tr7.gaps.filter(function (g) { return g.source === 'causal' && g.reason === 'absent'; });
  A(g7.length === 1 && !!n7 && n7.choice === '',
    'F7 causal 缺席：点名 `causal:absent`，那格保持未裁（不静默、也不瞎裁）');

  // F8 负控制：读的是真源码里的顺序（裁定在长岔口之前）
  const srcInter2 = fs.readFileSync(path.join(ROOT, 'engines/interlude-tick.js'), 'utf8');
  A(srcInter2.indexOf('tickWorldResolve(at, changes, gaps, cap);') > 0
    && srcInter2.indexOf('tickWorldResolve(at, changes, gaps, cap);') < srcInter2.indexOf('tickWorldFork(at, changes, gaps, cap);'),
    'F8 负控制：真源码里 tickWorldResolve 在 tickWorldFork **之前**（先结旧账再走新路）');

  console.log('\nSELFRUN-WORLDLINE-V2665: ' + (fail ? 'FAIL ' + fail + '/' + (pass + fail) : 'pass (' + pass + ')'));
  process.exitCode = fail ? 1 : 0;
})();