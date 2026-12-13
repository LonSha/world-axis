#!/usr/bin/env node
/**
 * WorldAxis tests/self-running-world-v2657.js — 「世界能不能自己转」端到端锁（v2.657.0 · V43）
 *
 * ── 它治什么（缺口）───────────────────────────────────────────────
 *  本仓有 740 台引擎，每一台都各自有判据证明「它单独工作是对的」。但**没有任何一条判据
 *  回答这个整体问题**：把时间推一天，这些引擎会不会自己动起来？动了以后，变化会不会
 *  落到账上？落到账上以后，外部（手机/记忆插件）读得到吗？
 *  缺这条判据的现场后果很具体：引擎可以「各自都对、合起来不动」—— 每台单测都绿，
 *  但世界是静止的。这与本仓反复治理的「绿得没有意义」同族，只是它发生在**系统层**。
 *
 * ── 四条判据（S1–S4），逐条两向 ─────────────────────────────────────
 *  S1 时间真的推得动：`calendar.advanceDay()` 同时改 label / dayIndex / iso；
 *     且**零引擎参与**也能成立（推进子系统本身不依赖其他引擎）。
 *  S2 推了时间就会自己结算：`interludeTick.tick({days, at, rounds})` 返回**非空** changes，
 *     且每条变化都带 `source`（能追问到是哪台引擎报的）—— 不许出现「无源之变」。
 *  S3 变化真的落在账上并留下痕迹：欠款利息增长、伤口按轮从 hurt → infected。
 *     判据核**账本本身**，不核 tick 的返回值（返回值可以编，账不会）。
 *  S4 落账的变化外部读得到：`bridge.snapshot()` 里的世界钟就是推进后的那一天，
 *     且 `bridge.stat().failures === 0`（发布链路一次都没失败）。
 *
 * ── D 段负控制：把「自己转」弄停，同款判据必须红 ──────────────────────
 *     破坏 `calendar.advanceDay` 的 iso 推进（只改 label 不改 iso）⇒ S1 必红；
 *     破坏 interludeTick 的 days===0 守卫（零天也去调引擎）⇒ S5 必红。
 *     两处都是**内存副本**，真文件逐字未动（末条判据自证）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const VER = '2.657.0';
const DAY = 86400000;
const T0 = Date.parse('2026-01-01T08:00:00.000Z');

let pass = 0, fail = 0;
const seen = [];
function A(c, m) { if (c) { pass++; seen.push('✓ ' + m); } else { fail++; seen.push('✗ ' + m); } }

/** 装一套新世界（与 tests/ui-gate-sync.js 同一装载面：真产品模块 + 真 store）。
 *
 *  ── 隔离：每次 boot 必须是一套**干净**的世界（v2.657.0）────────────────────────
 *   `fresh()` 会重新求值全部产品模块，但它复用的是**同一个宿主 localStorage**
 *   （tests/mock.js 里那个模块级 `store`）。于是同一个进程里第二次 `fresh()` 起来的
 *   世界会**读到上一套世界留下的账** —— 本锁 D 段的负控就是这么被坑的第一次：
 *   S 段开了欠款、推了两轮，负控世界 boot 起来时那份账还在盘上，于是
 *   「破坏 push 之后出现无源之变」变成 0 条（tick 把那份老账按已逾期处理，
 *   不再产生新的计息变化）—— 负控因此**假失败**，而判据本身没问题。
 *   这与本仓「取证不得改变被取证对象」是同族：装载面自己带状态，判据就不可复现。
 *   口径：boot 前清空宿主 localStorage，让每套世界从零开始（真产品写入口由判据自己造）。
 *   为什么敢 clear：本锁是**独立进程**跑的锁（node tests/self-running-world-v2657.js），
 *   不与其他块共享上下文；清空只影响本进程内先前那套世界的残留。
 */
function boot(opts) {
  const sync = require('./ui-gate-sync.js');
  try { global.localStorage.clear(); } catch (_e) { /* 没挂 localStorage 的宿主：无所谓 */ }
  return sync.fresh(opts || {}).WA;
}

/** 全部走**真写入口**造起点，绝不手写存储结构（手写就是另一个真源）。 */
function seed(WA) {
  WA.store.transact(function (d) {
    d.clock = { iso: '2026-01-01T08:00:00.000Z', label: '第1日·清晨', dayIndex: 1, source: 'user' };
  }, 'seed-clock');
  const open = WA.creditLedger.open({ borrower: 'p1', lender: 'p2', principal: 1000, rateMicroPct: 5000, at: T0, days: 10 });
  const hurt = WA.injuryState.hurt({ who: '阿青', part: 'offHand', sev: 'laceration' });
  return { open: open, hurt: hurt };
}

// ══════════ S 段：真跑 ══════════
async function runAll() {
  const WA = boot({});
  const s0 = seed(WA);
  A(s0.open && s0.open.ok === true, 'S0a 欠款经真入口开成一笔（' + ((s0.open && s0.open.reason) || 'threw') + '）');
  // 判据不止看 ok：`hurt()` 的返回是**行为回执**（state/cap），ok:true 但 state 不是 hurt
  //   就等于「登记了但没记成伤」。这里直接核它自报的状态，而不是核「有没有抛」。
  A(s0.hurt && s0.hurt.ok === true && s0.hurt.state === 'hurt',
    'S0b 伤经真入口登记并真进 hurt 态（state=' + (s0.hurt && s0.hurt.state) + ' · cap=' + (s0.hurt && s0.hurt.cap) + '）');

  // ── S1 时间真的推得动（零引擎参与）──
  const c0 = Object.assign({}, WA.store.get().clock);
  const d1 = WA.calendar.advanceDay({ source: 'engine' });
  const c1 = WA.store.get().clock;
  A(d1 === 2 && c1.dayIndex === 2 && c1.iso !== c0.iso,
    'S1a 推一天同时改 label/dayIndex/iso（' + c0.label + ' → ' + c1.label + ' · ' + c1.iso + '）');
  A(String(c1.label).indexOf('第2日') === 0, 'S1b 标签跟着走（实「' + c1.label + '」）—— 只改 iso 不改标签就是两张时间');

  // ── S2 推了时间就会自己结算 ──
  const tick = WA.interludeTick.tick({ days: 30, at: T0 + 30 * DAY, rounds: 2 });
  A(tick && Array.isArray(tick.changes), 'S2a 幕间推进返回可数摘要');
  A((tick.changes || []).length > 0,
    'S2b ★ 30 天/2 轮推进真的产生了变化（实 ' + ((tick.changes || []).length) + ' 条，不是「世界没动」）');
  A((tick.changes || []).every(function (r) { return r && typeof r.source === 'string' && r.source; }),
    'S2c 每条变化都带 source（能追问到哪台引擎报的，不许「无源之变」）');
  A((tick.gaps || []).every(function (g) { return g && typeof g.reason === 'string' && g.reason; }),
    'S2d 每条差口都带 reason（读不出也要说清为什么）');

  // ── S3 变化真的落在账上（核账本，不核返回值）──
  const cred = WA.creditLedger.list();
  const rows = Array.isArray(cred) ? cred : ((cred && (cred.rows || cred.list)) || []);
  const row = rows.filter(function (r) { return r && r.id === s0.open.id; })[0];
  A(!!row, 'S3a 那笔欠款还在账上（没被别的引擎推丢）');
  A(!!row && Number(row.interest) > 0,
    'S3b ★ 利息真增长了（实 ' + (row && row.interest) + '）—— 「时间流逝」进到了钱上');
  const inj1 = WA.injuryState.read();
  A(inj1 && inj1.count === 1, 'S3c 伤账恰一条');

  // 再推一轮：证明是**持续运转**而不是一次性
  const tick2 = WA.interludeTick.tick({ days: 30, at: T0 + 60 * DAY, rounds: 2 });
  const row2 = (WA.creditLedger.list().rows || []).filter(function (r) { return r && r.id === s0.open.id; })[0];
  A(!!row2 && Number(row2.interest) > Number(row && row.interest),
    'S3d ★ 第二轮利息继续长（' + (row && row.interest) + ' → ' + (row2 && row2.interest) + '）—— 世界在**持续**转，不是转一次就停');
  const inj2 = WA.injuryState.read();
  const advanced = inj2 && inj2.states && (inj2.states.infected + inj2.states.crippled + inj2.states.healed) > 0;
  A(!!advanced, 'S3e ★ 伤口按轮向前走（hurt ' + (inj1.states.hurt) + ' → ' +
    (inj2 && inj2.states ? '感染 ' + inj2.states.infected + ' / 残 ' + inj2.states.crippled + ' / 愈 ' + inj2.states.healed : '?') + '）');
  A((tick2.changes || []).length > 0, 'S3f 第二轮同样产出变化（实 ' + ((tick2.changes || []).length) + ' 条）');

  // ── S4 外部读得到 ──
  WA.bridge.setSettings({ enabled: true });
  WA.bridge.invalidate('selfrun');
  const snap = WA.bridge.snapshot({ reason: 'selfrun' });
  A(!!(snap && snap.worldClock), 'S4a 桥快照带世界钟');
  A(snap && snap.worldClock && snap.worldClock.dayIndex === 2,
    'S4b ★ 外部读到的是**推进后**的那一天（实 ' + (snap && snap.worldClock && snap.worldClock.dayIndex) + '）');
  const st = WA.bridge.stat();
  A(st && st.failures === 0, 'S4c 桥发布一次都没失败（failures=' + (st && st.failures) + '）');
  A(snap && snap.version === 1, 'S4d 契约版本仍是 1');

  // ── S5 零天必须零变化，且一个引擎都不碰（与 S2 互为两向）──
  const calls = [];
  const realAccrue = WA.creditLedger.accrue;
  WA.creditLedger.accrue = function () { calls.push('accrue'); return realAccrue.apply(this, arguments); };
  const zero = WA.interludeTick.tick({ days: 0, at: T0, rounds: 0 });
  WA.creditLedger.accrue = realAccrue;
  A(zero && (zero.changes || []).length === 0, 'S5a 零天 ⇒ 零变化（实 ' + ((zero && zero.changes || []).length) + ' 条）');
  A(calls.length === 0, 'S5b 零天 ⇒ 一个引擎都不碰（accrue 调用 ' + calls.length + ' 次）—— 调用本身就有副作用');
  // ── S6 每一「轮」也要自己转（轮次驱动器：14 个零参口，与幕间推进是两条不同的时间轴）──
  //   为什么这一节必须单独立：S2–S3 证的是「幕间（天/轮）推进」这条链会动；
  //   而产品里真正每轮被调的是 roundDrivers.tickAll()（backstage 结算后副作用）。
  //   它此前只证明过「调了 13 项」，没有任何判据证明**它自己记账**——
  //   实测 stat 里 calls/disabled/threw 三个计数器声明了却从没人写：返回值说
  //   「这一轮试了 13 项」，而账上恒为「每轮 0 次尝试」。面板读的就是账，于是
  //   面板永远显示「零尝试」。下面把这条变成跑不掉的门槛。
  const RD = WA.roundDrivers;
  A(!!RD && Array.isArray(RD.DRIVERS) && RD.DRIVERS.length > 0,
    'S6a 轮次驱动器名单非空（实 ' + (RD && RD.DRIVERS ? RD.DRIVERS.length : 0) + ' 台）');
  A(!!RD && RD.DRIVERS.every(function (d) { return d && d.engine && d.method; }),
    'S6b 名单每项都写明 engine+method（不许「有个名字但不知道调什么」）');
  const tol0 = WA.tolerance.stat();
  const rd1 = RD.tickAll();
  const rd2 = RD.tickAll();
  const rdSt = RD.stat();
  A(rd1 && rd1.ok === true && rd1.driven > 0,
    'S6c 一轮真驱动了引擎（called=' + (rd1 && rd1.called) + ' driven=' + (rd1 && rd1.driven) + '）');
  A(rdSt.runs === 2, 'S6d 账上记了两轮（runs=' + rdSt.runs + '）');
  A(rdSt.calls === (rd1.called + rd2.called),
    'S6e ★ 账上的尝试次数必须等于返回值累计（账 ' + rdSt.calls + ' vs 返回 ' + (rd1.called + rd2.called)
    + '）—— 修前 stat.calls 恒 0，面板因此永远显示「每轮零尝试」');
  A(rdSt.disabled === (rd1.disabled + rd2.disabled) && rdSt.threw === (rd1.threw + rd2.threw),
    'S6f ★ disabled/threw 同样进账（实 disabled=' + rdSt.disabled + ' threw=' + rdSt.threw + '）');
  const tol1 = WA.tolerance.stat();
  A(Number(tol1.ticks) === Number(tol0.ticks) + 2,
    'S6g ★ 被驱动的那台引擎**自己**也记了账（tolerance.ticks ' + tol0.ticks + ' → ' + tol1.ticks
    + '）——「叫了它一声」与「它真的动了」不是一件事');
  // 两向：关掉之后一轮都不许跑（且不许把 runs 记成涨了）
  RD.setSettings({ enabled: false });
  const rdOff = RD.tickAll();
  const rdStOff = RD.stat();
  A(rdOff && rdOff.ok === false && rdOff.reason === 'disabled' && rdStOff.runs === 2,
    'S6h 关掉后一轮都不跑（ok=false reason=' + (rdOff && rdOff.reason) + ' · runs=' + rdStOff.runs + '）');
  RD.setSettings({ enabled: true });
  A(RD.DRIVERS.filter(function (d) { return d.needsDays; }).every(function (d) {
    return d.engine === 'eraCycle';
  }), 'S6i 需要日历证据的（needsDays）本轮不被裸调 —— 名单里只有 eraCycle 走写口台');
  A(rdSt.refused === rd1.refused + rd2.refused && [rd1, rd2].every(r =>
    r.called === r.driven + r.disabled + r.refused), 'S6j 正常返回按成功、关闭、拒绝分别累计');
  // S7 只取引擎文件的统计。core 的 unifiedPending.stat 会重新扫描待办，
  // 使三处查询计数增加，且返回采样时刻。先在静止世界复读，发现干扰直接报错。
  const registry = require('./module-registry-ledger.json').modules;
  const files = fs.readdirSync(path.join(ROOT, 'engines')).filter(f => f.endsWith('.js')).map(f => 'engines/' + f);
  const names = f => (registry[f] && registry[f].ns) || [];
  const all = [...new Set(files.flatMap(names))];
  const statNs = all.filter(n => WA[n] && typeof WA[n].stat === 'function');
  function sample() {
    return new Map(statNs.map(n => {
      const v = WA[n].stat();
      if (!v || typeof v !== 'object') throw new Error('无效统计 ' + n);
      return [n, JSON.stringify(n === "bridge" ? { ...v, ageMs: undefined } : v)];
    }));
  }
  const first = sample(), before = sample();
  const drift = statNs.filter(n => first.get(n) !== before.get(n));
  A(files.length > 0 && files.every(f => names(f).length && names(f).every(n => WA[n])) && !drift.length,
    'S7a 逐文件核对挂载并静止复读，漂移 ' + drift.join(','));
  for (let d = 1; d <= 3; d++) {
    WA.calendar.advanceDay({ source: 'engine' });
    WA.interludeTick.tick({ days: 3, at: T0 + (60 + d * 3) * DAY, rounds: 1 });
    WA.roundDrivers.tickAll();
  }
  const after = sample();
  const moved = statNs.filter(n => before.get(n) !== after.get(n));
  const changed = [], quiet = [], unmeasured = [];
  for (const f of files) {
    if (names(f).some(n => moved.includes(n))) changed.push(f);
    else if (names(f).some(n => before.has(n))) quiet.push(f);
    else unmeasured.push(f);
  }
  A(changed.length > 0, 'S7b 统计变化 ' + changed.length + ' / ' + files.length + ' 个引擎文件');
  A(moved.includes('creditLedger') && moved.includes('injuryState'), 'S7c 钱与伤两项统计均变化，事实核验见 S3');
  A(RD.DRIVERS.every(d => all.includes(d.engine)), 'S7d 轮次名单均有引擎来源');
  A(!moved.some(n => ['unifiedPending', 'foreshadow', 'threadDeadline', 'suspenseLedger'].includes(n)),
    'S7e 无伏笔和悬念的夹具中，待办扫描不计入推进');
  const partition = [...changed, ...quiet, ...unmeasured];
  A(partition.length === files.length && new Set(partition).size === files.length && quiet.every(f =>
    names(f).filter(n => before.has(n)).every(n => before.get(n) === after.get(n))),
    'S7f 分组互斥且完整，统计未变 ' + quiet.length + '，无统计 ' + unmeasured.length);
  return { pass, fail, WA, lines: seen, moved, statNs: statNs.length, changed, quiet, unmeasured };
}
// ══════════ D 段：负控制（内存副本破坏，真文件不动）══════════
function runNegative() {
  const n0 = pass, f0 = fail;
  const calPath = path.join(ROOT, 'engines/calendar.js');
  const calSrc = fs.readFileSync(calPath, 'utf8');
  // 破坏一：advanceDay 只改 label 不改 iso（「时间在走」与「日期在走」被拆成两张）
  const badCal = calSrc.replace(
    "dayIndex: day, iso:shifted(clock.iso,1440) });",
    "dayIndex: day, iso: clock.iso });");
  A(badCal !== calSrc, 'D1 破坏锚点在真源码上恰中一次（锚点不存在则本组作废）');
  if (badCal !== calSrc) {
    const WA2 = boot({ srcOverride: { 'engines/calendar.js': badCal } });
    WA2.store.transact(function (d) {
      d.clock = { iso: '2026-01-01T08:00:00.000Z', label: '第1日·清晨', dayIndex: 1, source: 'user' };
    }, 'neg-seed');
    const before = WA2.store.get().clock.iso;
    WA2.calendar.advanceDay({ source: 'engine' });
    const after = WA2.store.get().clock;
    A(after.dayIndex === 2 && after.iso === before,
      'D2 ★ 破坏后 iso 真的不走了（第 ' + after.dayIndex + ' 日但 iso 仍是 ' + after.iso + '）'
      + ' ⇒ S1a 那类判据在同一份源码上必然红 —— 判据咬得住');
  }
  // 破坏二：把「每条变化都带 source」做成空串
  const itPath = path.join(ROOT, 'engines/interlude-tick.js');
  const itSrc = fs.readFileSync(itPath, 'utf8');
  const badIt = itSrc.replace(
    'function push(list, row, cap) {',
    'function push(list, row, cap) { if (row) row.source = "";');
  A(badIt !== itSrc, 'D3 第二处破坏锚点恰中一次');
  if (badIt !== itSrc) {
    const WA3 = boot({ srcOverride: { 'engines/interlude-tick.js': badIt } });
    WA3.store.transact(function (d) {
      d.clock = { iso: '2026-01-01T08:00:00.000Z', label: '第1日·清晨', dayIndex: 1, source: 'user' };
    }, 'neg-seed2');
    WA3.creditLedger.open({ borrower: 'p1', lender: 'p2', principal: 1000, rateMicroPct: 5000, at: T0, days: 10 });
    const t = WA3.interludeTick.tick({ days: 30, at: T0 + 30 * DAY, rounds: 2 });
    const bad = (t.changes || []).filter(function (r) { return !r.source; });
    A(bad.length > 0, 'D4 ★ 破坏后真出现「无源之变」（' + bad.length + ' 条）⇒ S2c 必然红 —— 判据咬得住');
  }
  // D5 真文件在全部负控制跑完后逐字未变
  A(fs.readFileSync(calPath, 'utf8') === calSrc && fs.readFileSync(itPath, 'utf8') === itSrc,
    'D5 真文件在负控制跑完后逐字未变（负控制不得改真文件）');
  // 破坏三：把轮次驱动器的三个计数器写回改回「只进返回值、不进账」（即修复前的写法）
  const rdPath = path.join(ROOT, 'engines/round-drivers.js');
  const rdSrc = fs.readFileSync(rdPath, 'utf8');
  const ANCHOR = '    stat.calls += called;\n    stat.disabled += disabled;\n    stat.threw += threw;\n';
  const badRd = rdSrc.replace(ANCHOR, '');
  A(badRd !== rdSrc, 'D7 第三处破坏锚点恰中一次（三个计数器的进账语句）');
  if (badRd !== rdSrc) {
    const WA4 = boot({ srcOverride: { 'engines/round-drivers.js': badRd } });
    const q1 = WA4.roundDrivers.tickAll();
    const q2 = WA4.roundDrivers.tickAll();
    const qs = WA4.roundDrivers.stat();
    A(qs.calls === 0 && q1.called > 0,
      'D8 ★ 破坏后「返回值说试了 ' + q1.called + ' 项、账上却是 ' + qs.calls + ' 次」'
      + ' ⇒ S6e 必然红 —— 判据咬得住（这正是修复前的现场）');
    A(qs.runs === 2, 'D9 破坏只影响计数口径，不影响轮次本身（runs=' + qs.runs + '）—— 证明 S6e 咬的是那一处');
  }
  A(fs.readFileSync(rdPath, 'utf8') === rdSrc, 'D10 轮次驱动器真文件逐字未变');
  const probe = boot();
  const drivers = probe.roundDrivers;
  A(!drivers.DRIVERS.some(d => d.engine === "farfield"), "D12 普通轮不调用需要事务草稿的远方引擎");
  const active = drivers.DRIVERS.filter(d => !d.needsDays);
  active.forEach((d, i) => {
    probe[d.engine][d.method] = () => i === 0 ? { ok: true, reason: 'disabled' }
      : i === 1 ? { ok: false, reason: 'no-draft' } : { ok: true };
  });
  const reply = drivers.tickAll(), totals = drivers.stat();
  A(reply.disabled === 1 && reply.refused === 1 && totals.disabled === 1 && totals.refused === 1 &&
    totals.byEngine['no-draft:' + active[1].engine] === 1, 'D11 关闭与缺少草稿各记一次');
  const gained = (pass - n0) + (fail - f0);
  A(gained >= 7, 'D6 负控制本组真跑出 ' + gained + ' 条断言（不是空跑）');
}

// 单独造一封已在途的消息，只通过 after 链推进和投递。
async function checkFarfieldDelivery() {
  const W = boot();
  W.store.init();
  W.farfield.setSettings({ enabled: true, auto: true });
  W.region.setSettings({ enabled: true });
  const place = '远方A';
  W.region.register(place, { distanceDays: 20, lane: 'road' });
  W.store.transact(d => {
    d.farfield = { pending: [{ id: 'm1', place, trend: 'war', at: 1, window: 1,
      dueAt: 2 * DAY, delayDays: 1, deliveredAt: 0 }], heard: [], pulses: [],
      lastTickAt: null, rounds: 0, autoDay: null };
  }, 'test:in-transit');
  let deliveredAt;
  for (const day of [1, 3, 4, 4]) {
    W.region.markLane(place, day < 4, {});
    W.store.transact(d => {
      d.clock = { iso: '', label: '第' + day + '日', dayIndex: day, source: 'user' };
    }, 'test:clock');
    await W.workflow.run('after', {});
    const f = W.store.get().farfield;
    const heard = f.heard.filter(m => m.id === 'm1');
    A(f.autoDay === day, '远方经 after 链推进至第 ' + day + ' 日');
    if (day < 4) {
      A(!heard.length && f.pending.some(m => m.id === 'm1' && m.deliveredAt === 0),
        '第 ' + day + ' 日封路保留在途消息');
    } else {
      A(heard.length === 1 && heard[0].deliveredAt > 0 && !f.pending.some(m => m.id === 'm1' && !m.deliveredAt),
        '解封后只投递一次并结清在途消息');
      if (deliveredAt) A(heard[0].deliveredAt === deliveredAt, '同日重放保留原投递时间');
      deliveredAt = heard[0].deliveredAt;
    }
  }
}
function checkIdleWorld() {
  const W = boot(), panel = W.__uiDoc.getElementById('wa-panel');
  const state = () => W.store.get(), read = () => W.livingWorld.autonomyStatus();
  const original = [global.setTimeout, global.clearTimeout, W.clock.wallNow];
  const H = 3600000;
  let time = T0, pending = null;
  W.clock.wallNow = () => time;
  global.setTimeout = (fn, ms, ...args) => {
    if (ms !== 1000 && ms !== 30000) return original[0](fn, ms, ...args);
    pending = fn; return fn;
  };
  global.clearTimeout = id => { if (pending === id) pending = null; else original[1](id); };
  function wake() {
    const fn = pending;
    if (!fn) throw Error('未调度：' + read().blocked);
    pending = null; fn();
    if (read().blocked) throw Error(read().blocked);
  }
  try {
    W.calendar.setClock('第1日', { dayIndex: 1, iso: '2026-01-01' });
    W.elsewhere.open('阿茶');
    W.elsewhere.update('阿茶', { place: '南镇', doing: '开店', status: '在场' });
    W.economy.stock('南镇', '粮食', 1, { base: 4 });
    W.economy.stock('北镇', '粮食', 20, { base: 4 });
    W.economy.route('南北', { from: '北镇', to: '南镇', cost: 1 });
    W.region.register('南镇', { distanceDays: 2, lane: 'road' });
    W.region.markLane('南镇', true);
    W.store.transact(d => {
      W.evolution.applyFactions(d, [{ name: '商会', scope: '南镇' }]);
      d.world.events.push({ id: 'fair', start: T0, end: T0 + DAY, status: 'planned' });
    });
    panel.querySelectorAll('.wa-tab').find(t => t.dataset.page === 'overview').click();
    const button = panel.querySelector('[data-wa-autonomy]');
    button.click();
    A(read().enabled && !!pending, '自主运行：普通概览开关启动定时器');
    time += 7 * H; wake();
    const market = () => state().economy.goods.find(g => g.place === '南镇');
    const guild = () => state().evolution.factions.find(f => f.name === '商会');
    A(read().days === 7 && state().world.events.find(e => e.id === 'fair').status === 'done', '无消息推进日程');
    // v2.657.0（V44 修复）：救济从「表态」变成「沿守恒链真搬粮」之后，封路的后果不再表现为
    // 「镇子饿到断粮、库存掉到 0」，而是「邻镇出粮、被围的镇子被补住」。所以这里判的是
    // **救济真的动了粮、粮从邻镇来、被围的镇子没人缺粮**；旧的「stock 必须为 0 且涨价」是修复前
    // 的缺陷行为（`autoRelief` 只把商贩补货从 1 提到 2，粮不动）。封路确实造成稀缺这件事，
    // 由 `guild().autoRelief`（压力到阈值）与 90 天验收（库存被打到 1、粮价顶到许可带上限）覆盖。
    const north = () => state().economy.goods.find(g => g.place === '北镇').stock;
    A(market().stock > 0 && guild().autoRelief && read().last.relief > 0 && north() < 20 && read().last.unmet === 0,
      '封路 → 救济真搬粮（北镇 20 → ' + north() + '，搬 ' + read().last.relief + '），被围的镇子没垮（库存 ' +
      market().stock + '，缺粮 ' + read().last.unmet + '）');
    const cursor = read().cursor;
    wake(); A(read().cursor === cursor && read().days === 7, '重复回调不重复推进');
    W.region.markLane('南镇', false);
    time += H; wake();
    A(read().last.shipped > 0 && read().last.meals === 1 && market().stock > 0, '道路恢复 → 调粮与用餐');
    const before = state().clock.dayIndex;
    time += 22 * H;
    W.store.init();
    wake(); A(state().clock.dayIndex === before + 7, '重载恢复且每批最多七日');
    for (const target of [30, 365, 3650]) {
      time = T0 + target * H;
      for (let i = 0; read().days < target && i <= Math.ceil(target / 7); i++) wake();
      const date = new Date(Date.UTC(2026, 0, 1 + target)).toISOString().slice(0, 10);
      A(read().days === target && state().clock.dayIndex === target + 1 && state().clock.iso === date,
        '无人输入 ' + target + ' 日：日期与游标一致');
      A(market().stock >= 0 && market().consumed > target / 2 && !guild().autoRelief &&
        state().livingWorld.characterStates['阿茶'].vitalStrain.hunger < 60, '第 ' + target + ' 日：生计持续、救济退出');
    }
    button.click();
    A(!read().enabled && !pending, '面板暂停撤销定时器');
    time += 10 * H;
    W.livingWorld.setAutonomy(true); wake();
    A(read().days === 3650, '暂停期间不追补');
    const stale = pending;
    W.store.init(); time += H; stale();
    A(read().days === 3650, '旧纪元回调不得推进重载存档');
    W.livingWorld.setAutonomy(false);
  } finally {
    [global.setTimeout, global.clearTimeout, W.clock.wallNow] = original;
  }
}
async function main() {
  const t0 = Date.now();
  const r = await runAll();
  await checkFarfieldDelivery();
  checkIdleWorld();
  runNegative();
  r.lines.forEach(function (l) { console.log('  ' + l); });
  const ms = Date.now() - t0;
  if (fail) throw new Error('self-running-world-v2657：' + fail + ' 条判据未过');
  return { ok: true, pass: pass, fail: fail, ms: ms, version: VER };
}

module.exports = { runAll: function () { return main(); } };
if (require.main === module) {
  main().then(function (r) {
    console.log('self-running-world-v2657: ' + r.pass + ' 通过 / ' + r.fail + ' 失败（' + r.ms + 'ms）');
  }).catch(function (e) {
    console.error(e && e.message ? e.message : e);
    process.exitCode = 1;
  });
}
