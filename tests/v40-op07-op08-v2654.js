'use strict';
/**
 * V40 OPV40-07 + OPV40-08 专项锁（v2.654.0）· 第 24 + 25 期
 *   `thread-trace`：谁牵涉哪几条线 / 某地有哪些线 —— **精确匹配，绝不猜**。
 *   人物页「他牵涉哪几条线」+ 世间页「本地的线」：查不到与没有分开说。
 *
 * ── 它钉的六件事 ────────────────────────────────────────────────
 *   ① **不猜**：`byPerson('林')` 不许命中 `who:'林砚'`（子串匹配就是编造关联）；
 *      大小写 / 首尾空格归一，但**不做**去标点、去后缀、去子串；
 *   ② `withKey`（有几行真记了）与 `unjudged`（有几行没记）分开报 ——
 *      「这条线没记」不是「这个人和线无关」；
 *   ③ `catalog()` 逐 owner 摊开「记了哪些关联键」，让缺口本身可见；
 *   ④ 三态缺席（索引缺席 / 抛错 / 没给账）+ 两态空参（name-absent / place-absent）；
 *   ⑤ 两个页面四态不同形，且**没有一句**说成「本地没有线 / 他跟世界无关」；
 *   ⑥ 零写、零直读 store、`IDS` 仍是 17（本段不进 IDS）。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const TRACE_REL = 'engines/thread-trace.js';
const PP_REL = 'ui/pages/people-page.js';
const WP_REL = 'ui/pages/player-world-page.js';
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

/** 行构造：evidence 直接给（这是被反查的唯一入口）。 */
function row(owner, ref, evidence) {
  return {
    lineKey: owner + ':' + ref, owner: owner, ref: ref, title: owner + ' 的线',
    stage: 'x', stageWord: 'x', active: true, visibility: 'known', aware: 'seen',
    evidence: evidence == null ? null : evidence
  };
}
function ixOf(rows, opt) {
  const o = opt || {};
  return {
    OWNERS: ['foreshadow', 'threads', 'eccentric', 'sprout', 'current'],
    build: function () {
      if (o.throw) throw new Error(o.throw);
      if (o.ret !== undefined) return o.ret;
      return { ok: true, lines: rows, counts: { total: rows.length }, absent: [], truncated: false, hidden: 0 };
    }
  };
}
function loadTrace(opt) {
  const o = opt || {};
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.clock = { now: function () { return 1700000000000; } };
  if (!o.noStore) {
    WA.store = {
      gets: 0,
      get: function () { WA.store.gets += 1; return {}; },
      transact: function () { throw new Error('trace-must-not-transact'); }
    };
  }
  if (o.ix !== null) WA.threadIndex = o.ix || ixOf([]);
  vm.createContext(ctx);
  vm.runInContext(read(TRACE_REL), ctx, { filename: TRACE_REL });
  return WA;
}
function makeCtx() {
  const esc = s => String(s == null ? '' : s).replace(/[<>&]/g, c => c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;');
  return { esc: esc, sec: (t, body) => '<section><h3>' + esc(t) + '</h3>' + body + '</section>',
    empty: t => '<div class=wj-empty>' + esc(t) + '</div>' };
}
/** 装人物页：给最小 store + 假 trace。 */
function peopleHtml(trace, opt) {
  const o = opt || {};
  const WA = {};
  const sandbox = { console: console, window: { WorldAxis: WA }, WorldAxis: WA };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(read(PP_REL), ctx, { filename: PP_REL, timeout: 8000 });
  WA.store = { get: function () { return { people: { p1: { name: '老周', affinity: 40 } } }; },
    transact: function () { throw new Error('page-must-not-transact'); } };
  if (trace !== null) WA.threadTrace = trace;
  if (o.where) WA.whereabouts = { of: function () { return o.where; }, board: function () { return { places: [] }; } };
  return WA.panelPeoplePage.render();
}
function worldHtml(trace, opt) {
  const o = opt || {};
  const WA = {};
  const sandbox = { console: console, window: { WorldAxis: WA }, WorldAxis: WA };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(read(WP_REL), ctx, { filename: WP_REL, timeout: 8000 });
  WA.store = { get: function () { return {}; }, transact: function () { throw new Error('page-must-not-transact'); } };
  if (trace !== null) WA.threadTrace = trace;
  WA.mainWin = { SillyTavern: { getContext: function () { return { name1: o.noName ? '' : '我' }; } } };
  if (!o.noWhere) WA.whereabouts = { of: function () { return o.where === undefined ? { place: '城南' } : o.where; } };
  return WA.playerWorldPage.page({}, makeCtx());
}
function traceStub(o) {
  const p = o || {};
  return {
    catalog: function () { return p.cat || { ok: true, personOwners: [], placeOwners: [], owners: [] }; },
    byPerson: function () { return p.person || { ok: true, matched: [], withKey: 0, unjudged: 1, scanned: 1 }; },
    byPlace: function () { return p.place || { ok: true, matched: [], withKey: 0, unjudged: 1, scanned: 1 }; }
  };
}

// ===== A 引擎面 =====
console.log('A 引擎面');
{
  const WA = loadTrace({});
  a(!!WA.threadTrace && typeof WA.threadTrace.byPerson === 'function', 'A1 byPerson 已导出');
  a(typeof WA.threadTrace.byPlace === 'function' && typeof WA.threadTrace.catalog === 'function', 'A2 byPlace / catalog 已导出');
  a(WA.threadTrace.CAP === 40, 'A3 CAP = 40（有界）');
  a(WA.threadTrace.VERSION === '2.654.0', 'A4 自述版本');
  a(Array.isArray(WA.threadTrace.PERSON_KEYS) && WA.threadTrace.PERSON_KEYS.indexOf('who') >= 0, 'A5 PERSON_KEYS 含 who');
  a(Array.isArray(WA.threadTrace.PLACE_KEYS) && WA.threadTrace.PLACE_KEYS.indexOf('publicPlace') >= 0, 'A6 PLACE_KEYS 含 publicPlace');
}

// ===== B 不猜（精确匹配）=====
console.log('B 不猜');
{
  const WA = loadTrace({ ix: ixOf([row('threads', 't1', { who: '林砚' })]) });
  a(WA.threadTrace.byPerson('林砚').matched.length === 1, 'B1 全等 ⇒ 命中');
  a(WA.threadTrace.byPerson('林').matched.length === 0, 'B2 子串「林」**不**命中「林砚」（不猜）');
  a(WA.threadTrace.byPerson('林砚某').matched.length === 0, 'B3 长子串也不命中');

  const W2 = loadTrace({ ix: ixOf([row('threads', 't1', { who: 'Old Zhou' })]) });
  a(W2.threadTrace.byPerson('old zhou').matched.length === 1, 'B4 大小写归一后命中');
  a(W2.threadTrace.byPerson('  OLD ZHOU  ').matched.length === 1, 'B5 首尾空格归一后命中');

  const W3 = loadTrace({ ix: ixOf([row('threads', 't1', { participants: ['老周', '老李'] })]) });
  a(W3.threadTrace.byPerson('老李').matched.length === 1, 'B6 数组取值命中最末一个');
  a(W3.threadTrace.byPerson('老周').matched.length === 1, 'B7 数组取值命中第一个');

  // 跨账计数：两本不同的账各记了一个 person 键，逐 owner 各计 1
  const W4 = loadTrace({ ix: ixOf([
    row('threads', 't1', { who: '林砚' }),
    row('eccentric', 'e1', { actors: ['老周', '林砚'] })
  ]) });
  const r = W4.threadTrace.byPerson('林砚');
  a(r.matched.length === 2 && r.byOwner.threads === 1 && r.byOwner.eccentric === 1, 'B8 跨账命中并逐 owner 计数');
  // B8b/B8c：只记了地点（current.publicPlace 是**地点**键）不构成「人牵涉这条线」——
  //   同一个字符串走 byPlace 才命中。地点键不是人的关联键，这一分界绝不能含糊。
  const W5 = loadTrace({ ix: ixOf([row('current', 'c1', { publicPlace: '林砚' })]) });
  a(W5.threadTrace.byPerson('林砚').matched.length === 0, 'B8b 只记地点 ⇒ byPerson 不认（地点不是人）');
  a(W5.threadTrace.byPlace('林砚').matched.length === 1, 'B8c 同一个值走 byPlace 才命中');
}

// ===== C 没记 ≠ 无关 =====
console.log('C 没记');
{
  const WA = loadTrace({ ix: ixOf([
    row('threads', 't1', { leadCount: 2 }),
    row('foreshadow', 'f1', null),
    row('current', 'c1', { publicPlace: '城南' })
  ]) });
  const r = WA.threadTrace.byPerson('老周');
  a(r.ok === true && r.matched.length === 0, 'C1 没人记「牵涉谁」⇒ matched 空但 ok:true');
  a(r.withKey === 0, 'C2 withKey = 0（没有任何一行记了这一栏）');
  a(r.unjudged === 3, 'C3 unjudged = 3（三条都没记）');
  a(r.scanned === 3, 'C4 scanned 如实报扫了几行');

  const W2 = loadTrace({ ix: ixOf([row('threads', 't1', { who: '别人' })]) });
  const r2 = W2.threadTrace.byPerson('老周');
  a(r2.withKey === 1 && r2.matched.length === 0, 'C5 有记但不匹配 ⇒ withKey 1 / matched 0（两者必须分开）');
}

// ===== D catalog =====
console.log('D catalog');
{
  const WA = loadTrace({ ix: ixOf([
    row('threads', 't1', { leadCount: 1 }),
    row('current', 'c1', { publicPlace: '城南' }),
    row('sprout', 's1', { cost: 'x' })
  ]) });
  const c = WA.threadTrace.catalog();
  a(c.ok === true && c.scanned === 3, 'D1 catalog 扫描数与线轴一致');
  a(c.personOwners.length === 0, 'D2 personOwners 空（确实没人记「牵涉谁」）');
  a(c.placeOwners.join(',') === 'current', 'D3 placeOwners 只有 current（唯一带地点的一本）');
  const cur = c.owners.filter(function (x) { return x.owner === 'current'; })[0];
  a(!!cur && cur.placeKey === 1 && cur.placeKeys.indexOf('publicPlace') >= 0, 'D4 逐 owner 点名用了哪个键');
  a(cur.personKey === 0 && cur.personKeys.length === 0, 'D5 没记 person 键就如实报 0');
  a(c.owners.length === 5, 'D6 五本账全在清单里（含 foreshadow 的 0 行）');
}

// ===== E 三态缺席 + 两态空参 =====
console.log('E 拒收');
{
  const noIx = loadTrace({ ix: null });
  a(noIx.threadTrace.byPerson('老周').reason === 'index-absent', 'E1 索引缺席 ⇒ index-absent');
  a(noIx.threadTrace.catalog().reason === 'index-absent', 'E2 catalog 也报 index-absent');

  const thr = loadTrace({ ix: ixOf([], { throw: 'boom-trace' }) });
  const r2 = thr.threadTrace.byPerson('老周');
  a(r2.reason === 'index-throw' && /boom-trace/.test(r2.why), 'E3 索引抛错 ⇒ index-throw 带原文');

  const none = loadTrace({ ix: ixOf([], { ret: { ok: false } }) });
  a(none.threadTrace.byPlace('城南').reason === 'index-unavailable', 'E4 ok:false 无理由 ⇒ index-unavailable');

  const ok2 = loadTrace({});
  a(ok2.threadTrace.byPerson('').reason === 'name-absent', 'E5 空名字 ⇒ name-absent');
  a(ok2.threadTrace.byPlace('').reason === 'place-absent', 'E6 空地点 ⇒ place-absent');
  const r6 = ok2.threadTrace.byPlace('');
  a(r6.clean === false && /不是「这里没有线」/.test(r6.why), 'E7 place-absent 的说明明说不是「这里没有线」');
}

// ===== F 零写零直读 =====
console.log('F 零写');
{
  const WA = loadTrace({ ix: ixOf([row('threads', 't1', { who: '老周' })]) });
  WA.threadTrace.byPerson('老周');
  WA.threadTrace.byPlace('城南');
  WA.threadTrace.catalog();
  a(WA.store.gets === 0, 'F1 store.get 一次都没调（只读索引那一层）');
  const code = read(TRACE_REL);
  a(code.indexOf('WA.store') < 0 && code.indexOf('store.get') < 0, 'F2 源码里没有 store 读口');
  a(code.indexOf('.set(') < 0 && code.indexOf('createElement') < 0, 'F3 无 set 写口、不建 DOM');
  const bare = loadTrace({ noStore: true, ix: ixOf([row('threads', 't1', { who: '老周' })]) });
  a(bare.threadTrace.byPerson('老周').ok === true, 'F4 store 完全不在场也能查（不依赖 store）');
}

// ===== G 有界 =====
console.log('G 有界');
{
  const rows = [];
  for (let i = 0; i < 50; i++) rows.push(row('threads', 't' + i, { who: '老周' }));
  const r = loadTrace({ ix: ixOf(rows) }).threadTrace.byPerson('老周');
  a(r.matched.length === 40 && r.truncated === true && r.hidden === 10, 'G1 50 条命中 ⇒ 报 40 / 截断 / 藏 10');
}

// ===== H 人物页 =====
console.log('H 人物页');
{
  const h1 = peopleHtml(null);
  a(/他牵涉哪几条线/.test(h1), 'H1 段标题上屏');
  a(/engines\/thread-trace\.js/.test(h1), 'H2 引擎缺席点名文件');
  a(/他跟世界无关/.test(h1), 'H3 缺席时明说「不是他跟世界无关」');

  const h2 = peopleHtml(traceStub({ cat: { ok: true, personOwners: [], placeOwners: [], owners: [] } }));
  a(/都没记/.test(h2) && /这一栏空着/.test(h2), 'H4 没人记 ⇒ 明说这一栏空着');
  a(/那是猜/.test(h2), 'H5 并说明本口不按名字在标题里找');
  // 注意：段容器自己的类是 wa-people-threads-sec（含同样前缀），这里只钉**卡级**元素
  a(h2.indexOf('class="wa-people-threads"') < 0, 'H6 没人记时不逐卡输出空行（同一句缺口语不重复二十遍）');

  const h3 = peopleHtml({ catalog: function () { return { ok: false, reason: 'index-absent' }; } });
  a(/没判/.test(h3) && /谁都不牵涉/.test(h3), 'H7 catalog 没给账 ⇒ 说「没判」，不说「谁都不牵涉」');

  const h4 = peopleHtml(traceStub({
    cat: { ok: true, personOwners: ['threads'], placeOwners: [], owners: [] },
    person: { ok: true, matched: [{ lineKey: 'threads:t1', title: '谁在敲门' }], withKey: 1, unjudged: 0, scanned: 1 }
  }));
  a(/牵涉 1 条线/.test(h4) && /谁在敲门/.test(h4), 'H8 有记 ⇒ 逐卡列出线（未来生效路径）');
}

// ===== I 世间页 =====
console.log('I 世间页');
{
  const w1 = worldHtml(null);
  a(/本地的线/.test(w1), 'I1 段标题上屏');
  a(/engines\/thread-trace\.js/.test(w1), 'I2 引擎缺席点名文件');

  const w2 = worldHtml(traceStub({}), { noName: true });
  //   v2.669.0 R372 跟位：玩家面去黑话把「：unknown」改成「这一面没判（不是这里没事）」——
  //   判据真义是「说不清就明说没判、不冒充这里没事」，故钉中文新文案（不再要求英文 unknown 上屏）。
  a(/不知道你是谁/.test(w2) && /这一面没判/.test(w2), 'I3 拿不到玩家名 ⇒ 明说不知道你是谁 + 这一面没判');

  const w3 = worldHtml(traceStub({}), { where: null });
  a(/不知道你在哪/.test(w3) && /这一面没判/.test(w3), 'I4 地点缺失 ⇒ 明说不知道你在哪 + 这一面没判（计划书验收项）');

  const w4 = worldHtml(traceStub({}));
  a(/城南/.test(w4) && /都没记/.test(w4), 'I5 有地点但没人记「线在哪」⇒ 地名上屏 + 明说这一栏空着');
  a(/不是本地没有线/.test(w4), 'I6 并明说不是本地没有线');

  const w5 = worldHtml(traceStub({ place: { ok: true, matched: [], withKey: 2, unjudged: 1, scanned: 3 } }));
  a(/有 2 条线记了地点/.test(w5) && /没有一条落在你脚下/.test(w5), 'I7 有记但没命中 ⇒ 分开报数');

  const w6 = worldHtml(traceStub({ place: { ok: true, withKey: 1, unjudged: 0, scanned: 1,
    matched: [{ lineKey: 'current:c1', title: '河工欠饷', owner: 'current', stageWord: '延展' }] } }));
  a(/这里挂着/.test(w6) && /河工欠饷/.test(w6), 'I8 命中 ⇒ 标题与账名上屏');

  const w7 = worldHtml(traceStub({ place: { ok: false, reason: 'index-absent' } }));
  a(/没判/.test(w7) && /index-absent/.test(w7), 'I9 ok:false ⇒ 念码并说没判');
}

// ===== J 接线面 =====
console.log('J 接线面');
{
  const idx = read('index.js');
  const p = idx.indexOf("'engines/thread-trace.js'");
  a(p > 0 && p > idx.indexOf("'engines/thread-index.js'"), 'J1 index.js LOAD_ORDER 已登记且排在线轴之后');
  a(read('tests/run.js').indexOf("'engines/thread-trace.js'") > 0, 'J2 tests/run.js LOAD 已登记');
  a(/'engines\/thread-trace\.js': 'threadTrace'/.test(read('engines/tool-diag-tables.js')), 'J3 tool-diag MODULE_EXPORTS 已登记');
  a(read('ui/pages/people-page.js').indexOf('threadTraceBanner') >= 0, 'J4 人物页有 banner');
  a(read('ui/pages/player-world-page.js').indexOf('blockLocalLines') >= 0, 'J5 世间页有本地段');
  // 既有锁钉着 IDS = 17：本段不进 IDS
  const WA = {};
  const sandbox = { console: console, window: { WorldAxis: WA }, WorldAxis: WA };
  sandbox.globalThis = sandbox;
  vm.runInContext(read(WP_REL), vm.createContext(sandbox), { filename: WP_REL, timeout: 8000 });
  a(WA.playerWorldPage.IDS.length === 17, 'J6 IDS 仍是 17（本段不进锚点清单）');
  a(WA.playerWorldPage.IDS.indexOf('localthreads') < 0, 'J7 本段不在 IDS 里');
  a(WA.playerWorldPage.VERSION === '2.631.0', 'J8 自述版本仍是 R316 立页时的戳');
}

// ===== N 负控制 =====
console.log('N 负控制');
{
  const code = read(TRACE_REL);
  function broken(from, to) {
    const n = code.split(from).length - 1;
    a(n === 1, 'N0 破坏锚点恰中 1 次：' + from.slice(0, 40));
    return code.split(from).join(to);
  }
  function runCrit(src) {
    try {
      const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
      ctx.window = ctx; ctx.global = ctx;
      const WA = ctx.WorldAxis = {};
      WA.clock = { now: function () { return 1; } };
      WA.store = { get: function () { return {}; } };
      WA.threadIndex = ixOf([row('threads', 't1', { who: '林砚' })]);
      vm.createContext(ctx);
      vm.runInContext(src, ctx, { filename: TRACE_REL });
      return WA.threadTrace.byPerson('林').matched.length === 0;
    } catch (e) { return false; }
  }
  a(runCrit(code) === true, 'N1a 原版：「林」不命中「林砚」');
  a(runCrit(broken('if (norm(vs[i]) === target) { hit = true; break; }',
    'if (norm(vs[i]).indexOf(target) >= 0) { hit = true; break; }')) === false,
    'N1b 改成子串匹配 ⇒ 判据必须红（证明它真在管「不猜」）');

  const wk = function (src) {
    try {
      const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
      ctx.window = ctx; ctx.global = ctx;
      const WA = ctx.WorldAxis = {};
      WA.clock = { now: function () { return 1; } };
      WA.store = { get: function () { return {}; } };
      WA.threadIndex = ixOf([row('threads', 't1', { leadCount: 1 })]);
      vm.createContext(ctx);
      vm.runInContext(src, ctx, { filename: TRACE_REL });
      const r = WA.threadTrace.byPerson('老周');
      return r.withKey === 0 && r.unjudged === 1;
    } catch (e) { return false; }
  };
  a(wk(code) === true, 'N2a 原版：没记 ⇒ withKey 0 / unjudged 1');
  a(wk(broken('if (!hasAnyKey(ev, keys)) return;', 'if (false) return;')) === false,
    'N2b 去掉「没记」短路 ⇒ withKey 判据必须红');
}

console.log('\nV40-OP07-OP08: ' + (fail ? 'FAIL ' + fail + ' / ' : 'pass（') + pass + (fail ? '' : ' 项）'));
process.exitCode = fail ? 1 : 0;