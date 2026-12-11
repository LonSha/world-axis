'use strict';
/**
 * V40 EXV40-13 + OPV40-09 专项锁（v2.654.0）· 第 26 + 27 期
 *   `thread-inject-budget`：按「线」算 token、超限折叠最不紧迫的、折叠数量如实报。
 *   待办页的「线的到期」：**合流**进 `core/unified-pending.js`，不另立一块。
 *
 * ── 它钉的七件事 ────────────────────────────────────────────────
 *   ① **不另拼一句话**：token 只量 `thread-digest` 的 `sentence`（摘要缺字段就进 unjudged，不补半句）；
 *   ② **折叠不是删除**：放不下先折成「标题（阶段）」，`folded[]` 带省下的 token；折完仍放不下才 dropped；
 *   ③ **紧迫度不造词表**：只认 `thread-deadline` 的 `overdueMs` 原值；没有锚的线**不带 urgency 键**
 *      （不塞 `'low'` 冒充「不急」）；到期面缺席 ⇒ `urgencyKnown:false`（不是「都不紧迫」）；
 *   ④ **token 尺与预算都借人的**：`injectBudget.tokensOf` / `resolveBudget` 缺席就报缺席，不拿 `length/4` 冒充；
 *   ⑤ **零写**：没有 store 读口、没有 `.set(`、不建 DOM；
 *   ⑥ **有界**：`lines` 最多 CAP，超出报 `truncated/hidden`；
 *   ⑦ **合流在聚合器里、不在页面上**：待办页的 ENTRY 表仍是**七源**（写入口），
 *      线只是进来当第 8 条**只读**探针 —— 往写入口表里塞只读源，等于告诉玩家「这件事有个按钮」。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const IB_REL = 'engines/thread-inject-budget.js';
const UP_REL = 'core/unified-pending.js';
const TODO_REL = 'ui/pages/player-todo-page.js';
const READFEEL_REL = 'ui/pages/player-readfeel-page.js';
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

/** 摘要行（这是被估 token 的唯一来源）。 */
function drow(lineKey, title, stageWord, sentence, extra) {
  return Object.assign({
    lineKey: lineKey, owner: String(lineKey).split(':')[0], title: title,
    stageWord: stageWord, sentence: sentence, complete: true, missing: [], recent: null, recentKnown: false
  }, extra || {});
}
function digestStub(rows, opt) {
  const o = opt || {};
  return { build: function () {
    if (o.throw) throw new Error(o.throw);
    if (o.ret !== undefined) return o.ret;
    return { ok: true, version: '2.654.0', rows: rows, counts: { lines: rows.length }, insufficient: [], absent: [], truncated: false, hidden: 0 };
  } };
}
function deadlineStub(rows, opt) {
  const o = opt || {};
  return { build: function () {
    if (o.throw) throw new Error(o.throw);
    if (o.ret !== undefined) return o.ret;
    return { ok: true, version: '2.654.0', rows: rows, counts: {}, absent: [], truncated: false, hidden: 0 };
  } };
}
/** token 尺换成「字符数」——只为了让读数可以手算，不是要另立第二把尺。 */
function ibStub(cfg) {
  const c = cfg || {};
  return {
    tokensOf: function (s) { return String(s == null ? '' : s).length; },
    resolveBudget: function (req) {
      if (c.throw) throw new Error('rb-boom');
      const b = (req === null || req === undefined) ? (c.budget === undefined ? 1000 : c.budget) : Number(req);
      return { budget: b, source: 'stub', mode: c.mode || (b === 0 ? 'off' : 'manual') };
    }
  };
}
function loadIB(opt) {
  const o = opt || {};
  const ctx = { console: console, JSON: JSON, Date: Date, Math: Math, Object: Object, Array: Array,
    String: String, Number: Number, Boolean: Boolean, Set: Set, Map: Map, RegExp: RegExp, Error: Error,
    isFinite: isFinite, isNaN: isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.clock = { now: function () { return 1700000000000; } };
  if (o.digest !== null) WA.threadDigest = o.digest || digestStub([]);
  if (o.deadline !== null) WA.threadDeadline = o.deadline || deadlineStub([]);
  if (o.ib !== null) WA.injectBudget = o.ib || ibStub(o.ibCfg);
  const src = o.src || read(IB_REL);
  vm.createContext(ctx);
  vm.runInContext(src, ctx, { filename: IB_REL });
  return WA;
}

// ===== A 引擎面 =====
console.log('A 引擎面');
{
  const WA = loadIB({});
  a(!!WA.threadInjectBudget && typeof WA.threadInjectBudget.budgetView === 'function', 'A1 budgetView 已导出');
  a(WA.threadInjectBudget.VERSION === '2.654.0', 'A2 VERSION 2.654.0');
  a(typeof WA.threadInjectBudget.CAP === 'number' && WA.threadInjectBudget.CAP === 60, 'A3 CAP = 60');
  const st = WA.threadInjectBudget.stat();
  a(st && typeof st === 'object' && typeof st.plans === 'number', 'A4 stat() 给 plans 读数');
  a(st.faults && typeof st.faults === 'object', 'A5 stat().faults 是对象（缺席会现形）');
}

// ===== B 逐线估 token（只量 digest 的句子）=====
console.log('B 逐线估');
{
  const rows = [drow('threads:t1', '谁在敲门', '活跃', '谁在敲门（活跃）'),
    drow('foreshadow:f1', '旧信', '悬着', '旧信（悬着）')];
  const WA = loadIB({ digest: digestStub(rows), ibCfg: { budget: 1000 } });
  const r = WA.threadInjectBudget.budgetView();
  a(r.ok === true && r.lines.length === 2, 'B1 两条都在预算内 ⇒ 全留');
  a(r.lines.every(function (x) { return x.state === 'kept'; }), 'B2 没有折叠也没有丢弃');
  a(r.lines[0].tokens === '谁在敲门（活跃）'.length, 'B3 token = 摘要句子的长度（用注入预算裁判的尺）');
  a(r.used === r.lines.reduce(function (s, x) { return s + x.tokens; }, 0), 'B4 used = 各条 token 之和');
  a(r.tokensTotal === r.used, 'B5 tokensTotal = used（全留时两者相等）');
  a(r.clean === false, 'B6 有线在场上 ⇒ clean 为假');
  a(r.budget === 1000 && r.budgetFrom === 'stub/manual', 'B7 budget/budgetFrom 回显裁决结果');
  a(r.urgencyKnown === true, 'B8 到期面在场 ⇒ 紧迫度可判（哪怕是空表）');
}

// ===== C 折叠（保留标题+阶段，省下的 token 如实报）=====
console.log('C 折叠');
{
  const rows = [drow('threads:t1', '谁在敲门', '活跃', '谁在敲门（活跃）· 最近：昨夜有人敲了三下门又走开')];
  const WA = loadIB({ digest: digestStub(rows), ibCfg: { budget: 12 } });
  const r = WA.threadInjectBudget.budgetView();
  a(r.folded.length === 1 && r.folded[0].lineKey === 'threads:t1', 'C1 放不下 ⇒ 折叠一条');
  a(r.lines[0].state === 'folded' && r.lines[0].text === '谁在敲门（活跃）', 'C2 折叠形态 = 标题（阶段）—— 还认得出是哪条线');
  a(r.folded[0].saved === (r.folded[0].from - r.folded[0].to) && r.folded[0].saved > 0, 'C3 省下的 token 如实报');
  a(r.dropped.length === 0, 'C4 折叠成立就不丢弃（折叠不是删除）');
  a(r.lines[0].why.indexOf('预算不够') === 0, 'C5 折叠原因写在行上（不是只给个数）');
  a(r.used === r.lines[0].tokens, 'C6 used 按折叠后的 token 计');
}

// ===== D 丢弃（折完仍放不下才丢，且说清是预算问题）=====
console.log('D 丢弃');
{
  const rows = [drow('threads:t1', '谁在敲门', '活跃', '谁在敲门（活跃）· 最近：昨夜有人敲了三下门又走开')];
  const WA = loadIB({ digest: digestStub(rows), ibCfg: { budget: 5 } });
  const r = WA.threadInjectBudget.budgetView();
  a(r.dropped.length === 1 && r.folded.length === 0, 'D1 折完（8 token）仍超 5 ⇒ 丢弃');
  a(r.dropped[0].why === 'no-budget-after-fold', 'D2 丢弃原因 = 折叠后仍超预算（不是「线没了」）');
  a(r.lines[0].state === 'dropped' && r.lines[0].text === '', 'D3 丢弃行不留半句残文');
  a(r.lines[0].why.indexOf('折叠后仍超出预算') >= 0, 'D4 行上写着剩多少、折后多少');

  const WA2 = loadIB({ digest: digestStub([drow('threads:t9', '', '活跃', '有句子但没标题')]), ibCfg: { budget: 5 } });
  const r2 = WA2.threadInjectBudget.budgetView();
  a(r2.dropped.length === 1 && r2.dropped[0].why === 'no-title-to-fold', 'D5 没标题 ⇒ 折叠形态认不出，丢弃原因单列');
}

// ===== E 紧迫度（只认 overdueMs 原值）=====
console.log('E 紧迫度');
{
  const rows = [drow('threads:t1', '后到的', '活跃', '后到的（活跃）'),
    drow('foreshadow:f1', '先留的', '悬着', '先留的（悬着）')];
  const dl = [ { key: 'foreshadow:f1', overdueMs: 2 * 86400000, overdueDays: 2, title: '先留的', anchor: 'staleBy' } ];
  const WA = loadIB({ digest: digestStub(rows), deadline: deadlineStub(dl), ibCfg: { budget: 1000 } });
  const r = WA.threadInjectBudget.budgetView();
  a(r.urgencyKnown === true, 'E1 到期面在场 ⇒ urgencyKnown');
  a(r.lines[0].lineKey === 'foreshadow:f1', 'E2 已过期的线排在前面（紧迫度来自到期面的原值）');
  a(r.lines[0].urgency === undefined, 'E3 引擎自己不产 urgency 词 —— 不造第二份词表');

  const W2 = loadIB({ digest: digestStub(rows), deadline: null, ibCfg: { budget: 1000 } });
  const r2 = W2.threadInjectBudget.budgetView();
  a(r2.ok === true && r2.urgencyKnown === false, 'E4 到期面缺席 ⇒ urgencyKnown:false（仍能算预算）');
  a(/thread-deadline\.js/.test(r2.urgencyWhy), 'E5 缺席原因点名文件（不是「都不紧迫」）');
  a(r2.lines[0].lineKey === 'threads:t1', 'E6 紧迫度未知时退回摘要原序（不假装排过序）');

  const W3 = loadIB({ digest: digestStub(rows), deadline: deadlineStub([], { ret: { ok: false, reason: 'index-absent' } }), ibCfg: { budget: 1000 } });
  const r3 = W3.threadInjectBudget.budgetView();
  a(r3.urgencyKnown === false && /没给出账/.test(r3.urgencyWhy), 'E7 到期面没给账 ⇒ 也记「未知」，并说清是没给账');

  const W4 = loadIB({ digest: digestStub(rows), deadline: deadlineStub([], { throw: 'dl-boom' }), ibCfg: { budget: 1000 } });
  const r4 = W4.threadInjectBudget.budgetView();
  a(r4.urgencyKnown === false && /抛错/.test(r4.urgencyWhy), 'E8 到期面抛错 ⇒ 未知（不静默当 0）');
}

// ===== F 缺席与拒收（逐条点名，不合并成一句）=====
console.log('F 缺席拒收');
{
  const r1 = loadIB({ digest: null, deadline: null, ib: null }).threadInjectBudget.budgetView();
  a(r1.ok === false && r1.reason === 'digest-absent', 'F1 摘要缺席 ⇒ digest-absent');
  a(/thread-digest\.js/.test(r1.why), 'F2 缺席原因点名文件');

  const r2 = loadIB({ digest: digestStub([], { throw: 'boom' }), ib: null, deadline: null }).threadInjectBudget.budgetView();
  a(r2.reason === 'digest-throw' && /boom/.test(r2.why), 'F3 摘要抛错 ⇒ digest-throw（带原始错误文本）');

  const r3 = loadIB({ digest: digestStub([], { ret: { ok: false, reason: 'index-absent' } }), ib: null, deadline: null }).threadInjectBudget.budgetView();
  a(r3.reason === 'index-absent', 'F4 摘要自己给的 reason 原样透传（不吞成自家码）');

  const r4 = loadIB({ digest: digestStub([]), ib: null }).threadInjectBudget.budgetView();
  a(r4.reason === 'budget-absent' && /inject-budget\.js/.test(r4.why), 'F5 预算裁判缺席 ⇒ budget-absent（不拿 length/4 冒充尺）');

  const r5 = loadIB({ digest: digestStub([]), ib: ibStub({ throw: true }) }).threadInjectBudget.budgetView();
  a(r5.reason === 'budget-throw', 'F6 预算裁决抛错 ⇒ budget-throw');

  const r6 = loadIB({ digest: digestStub([]), ib: ibStub({ budget: 0, mode: 'manual' }) }).threadInjectBudget.budgetView();
  a(r6.ok === false && r6.reason === 'budget-unavailable', 'F7 裁决给了 0（manual）⇒ budget-unavailable（不是「线不占预算」）');

  const r7 = loadIB({ digest: digestStub([drow('threads:t1', '甲', '活跃', '甲（活跃）')]), ib: ibStub({ budget: 0, mode: 'off' }) }).threadInjectBudget.budgetView();
  a(r7.ok === true && r7.lines.length === 1 && r7.budget === Infinity, 'F8 mode:off（不限）⇒ 全留，不当成 0 预算');
  a(r7.ok && /不限/.test(r7.budgetFrom), 'F9 「不限」在 budgetFrom 上写着（不冒充一个具体数）');
}

// ===== G 零写 =====
console.log('G 零写');
{
  const rows = [drow('threads:t1', '谁在敲门', '活跃', '谁在敲门（活跃）')];
  const WA = loadIB({ digest: digestStub(rows), deadline: deadlineStub([]), ibCfg: { budget: 1000 } });
  WA.threadInjectBudget.budgetView();
  a(WA.store === undefined, 'G1 沙箱里根本没有 store（引擎也不需要它）');
  const code = read(IB_REL);
  a(code.indexOf('WA.store') < 0 && code.indexOf('store.get') < 0, 'G2 源码里没有 store 读口');
  a(code.indexOf('.set(') < 0 && code.indexOf('createElement') < 0, 'G3 无 set 写口、不建 DOM');
  a(code.indexOf('transact') < 0, 'G4 无 transact（连写事务的名字都不出现）');
}

// ===== H 有界 =====
console.log('H 有界');
{
  const rows = [];
  for (let i = 0; i < 70; i++) rows.push(drow('threads:t' + i, '线' + i, '活跃', '线' + i + '（活跃）'));
  const WA = loadIB({ digest: digestStub(rows), deadline: deadlineStub([]), ibCfg: { budget: 100000 } });
  const r = WA.threadInjectBudget.budgetView();
  a(r.lines.length === 60 && r.truncated === true && r.hidden === 10, 'H1 70 条 ⇒ 报 60 / 截断 / 藏 10');
  a(r.ok === true && r.kept.length === 70, 'H2 kept 仍按全部裁决计（截断只截上屏，不改裁决）');
}

// ===== I 没判（摘要缺字段的不补半句）=====
console.log('I 没判');
{
  const rows = [drow('threads:t1', '', '', '', { complete: false, missing: ['title'] }),
    drow('threads:t2', '谁在敲门', '活跃', '谁在敲门（活跃）')];
  const WA = loadIB({ digest: digestStub(rows), deadline: deadlineStub([]), ibCfg: { budget: 1000 } });
  const r = WA.threadInjectBudget.budgetView();
  a(r.unjudged.length === 1 && r.unjudged[0].lineKey === 'threads:t1', 'I1 缺字段的那行进 unjudged');
  a(/缺字段/.test(r.unjudged[0].why) && /不替它拼/.test(r.unjudged[0].why), 'I2 说清「不替它拼半句」');
  a(r.lines.length === 1 && r.lines[0].lineKey === 'threads:t2', 'I3 只有完整的那条进裁决');
  a(r.dropped.length === 0, 'I4 没判 ≠ 丢弃（两条账不能混）');
}

// ===== J 待办页合流（OPV40-09）=====
console.log('J 合流');
{
  const ctx = { console: console, JSON: JSON, Date: Date, Math: Math, Object: Object, Array: Array,
    String: String, Number: Number, Boolean: Boolean, Set: Set, Map: Map, RegExp: RegExp, Error: Error,
    isFinite: isFinite, isNaN: isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.threadDeadline = deadlineStub([
    { key: 'foreshadow:f1', title: '旧信', anchor: 'staleBy', overdueMs: 2 * 86400000, overdueDays: 2 },
    { key: 'threads:t1', title: '谁在敲门', anchor: 'none', overdueMs: null, overdueDays: null }
  ]);
  vm.createContext(ctx);
  vm.runInContext(read(UP_REL), ctx, { filename: UP_REL });
  const r = WA.unifiedPending.collect();
  const mine = (r.items || []).filter(function (x) { return x.module === 'threadDeadline'; });
  a(mine.length === 2, 'J1 线的到期进了统一清单（与七源同一份 items）');
  a(mine[0].kind === 'line-due' && mine[0].targetPage === 'ledger', 'J2 kind/targetPage 标明这是线的到期、跳底账');
  const over = mine.filter(function (x) { return x.urgency === 'high'; });
  a(over.length === 1 && over[0].id === 'td:foreshadow:f1', 'J3 已过期的那条是「要紧」');
  const noAnchor = mine.filter(function (x) { return x.id === 'td:threads:t1'; })[0];
  a(noAnchor && !('urgency' in noAnchor), 'J4 没有到期锚的线**不带** urgency 键（不塞 low 冒充不急）');
  a(noAnchor && /没有到期锚/.test(String(noAnchor.summary)), 'J5 并在摘要里说清算不出还剩几天');
  a((r.hands || []).indexOf('threadDeadline') >= 0, 'J6 hands 里点名了这条探针（接上并调用了）');

  const todo = read(TODO_REL);
  a(/threadDeadline: '线的到期'/.test(todo), 'J7 待办页给了显示名（不把英文源码名摆给玩家）');
  const ent = todo.match(/const ENTRY = \{([\s\S]*?)\n  \};/);
  const keys = ent ? (ent[1].match(/^\s{4}(\w+):/gm) || []) : [];
  a(keys.length === 7, 'J8 ENTRY 仍是七源（写入口表没被只读源污染，实 ' + keys.length + '）');
  a(ent && ent[1].indexOf('threadDeadline') < 0, 'J9 只读源不在写入口表里（否则等于说「这件事有个按钮」）');
}

// ===== K 真读者：「读感」页的第十段 =====
console.log('K 页接线');
{
  const esc = function (x) { return String(x == null ? '' : x).replace(/[<>&]/g, function (c) { return c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;'; }); };
  const ctx0 = { esc: esc, sec: function (t, b) { return '<section><h3>' + esc(t) + '</h3>' + b + '</section>'; },
    empty: function (t) { return '<div class="wj-empty">' + esc(t) + '</div>'; } };
  function readfeel(nsStub) {
    const c = { console: console, JSON: JSON, Date: Date, Math: Math, Object: Object, Array: Array,
      String: String, Number: Number, Boolean: Boolean, Set: Set, Map: Map, RegExp: RegExp, Error: Error,
      isFinite: isFinite, isNaN: isNaN };
    c.window = c; c.global = c;
    const W = c.WorldAxis = {};
    if (nsStub) W.threadInjectBudget = nsStub;
    vm.createContext(c);
    vm.runInContext(read(READFEEL_REL), c, { filename: READFEEL_REL });
    return W.playerReadfeelPage.page({}, ctx0);
  }
  const pageCode = read(READFEEL_REL);
  a(/WA\.threadInjectBudget\.budgetView\(/.test(pageCode), 'K1 页面用契约扫描认的形态真读（WA.threadInjectBudget.budgetView()）');
  a(/engines\/thread-inject-budget\.js/.test(pageCode), 'K2 缺席会点名文件');
  const h1 = readfeel(null);
  a(/线占的注入预算/.test(h1) && /不是「线不占预算」/.test(h1), 'K3 引擎缺席 ⇒ 点名 + 明说不是「线不占预算」');
  const h2 = readfeel({ stat: function () { return {}; }, budgetView: function () { return { ok: false, reason: 'digest-absent', why: '线摘要未装载' }; } });
  a(/这一面没判（digest-absent）/.test(h2), 'K4 ok:false ⇒ 报原因码并说「没判」');
  const h3 = readfeel({ stat: function () { return {}; }, budgetView: function () {
    return { ok: true, budget: 100, used: 12, saved: 0, lines: [{ lineKey: 'a:b' }], folded: [{ lineKey: 'a:c' }, { lineKey: 'a:d' }],
      dropped: [{ lineKey: 'a:e' }], clean: false, urgencyKnown: false, urgencyWhy: '到期面未装载', unjudged: [{ lineKey: 'a:f' }] }; } });
  a(/折了 2 条/.test(h3), 'K5 折叠数量如实上屏');
  a(/还有 1 条这一轮被挤出去/.test(h3), 'K6 被挤掉的条数也上屏（并说清不是线没了）');
  a(/紧迫度未知/.test(h3) && /不是「哪条不急」/.test(h3), 'K7 紧迫度未知必须说出来（否则折叠顺序像排过序）');
  a(/另有 1 条没判/.test(h3), 'K8 没判的条数单列');
  const h4 = readfeel({ stat: function () { return {}; }, budgetView: function () {
    return { ok: true, budget: Infinity, used: 0, saved: 0, lines: [], folded: [], dropped: [], clean: true, urgencyKnown: true }; } });
  a(/这一轮没有线进注入/.test(h4) && /不是预算为零/.test(h4), 'K9 空账 ⇒ 说清「没有线」而不是「预算为零」');
  a(/预算 不限/.test(h4), 'K10 不限档在页面上写着，不冒充一个具体数');
  const blk = pageCode.match(/const BLOCKS = \[([\s\S]*?)\n  \];/);
  const blkIds = blk ? (blk[1].match(/\{ id: '/g) || []) : [];
  a(blkIds.length === 8, 'K11 段没进 BLOCKS（八块仍是八块，实 ' + blkIds.length + '）—— 三张表与专锁对账不能破');
}
// ===== N 负控制（两向：破坏必须变红）=====
console.log('N 负控制');
{
  const rows = [drow('threads:t1', '谁在敲门', '活跃', '谁在敲门（活跃）· 最近：昨夜有人敲了三下门又走开')];
  const good = loadIB({ digest: digestStub(rows), ibCfg: { budget: 12 } });
  a(good.threadInjectBudget.budgetView().lines.some(function (x) { return x.state === 'folded'; }), 'N1a 原版：折叠确实发生');

  const broken = read(IB_REL).replace("state: 'folded'", "state: 'kept'");
  a(broken !== read(IB_REL), 'N1b 破坏锚点命中（state: folded → kept）');
  const bad = loadIB({ digest: digestStub(rows), ibCfg: { budget: 12 }, src: broken });
  a(!bad.threadInjectBudget.budgetView().lines.some(function (x) { return x.state === 'folded'; }),
    'N1c 破坏后 C2 判据会变红（折叠态没写出来）');

  const rows2 = [drow('threads:t1', '后到的', '活跃', '后到的（活跃）'), drow('foreshadow:f1', '先留的', '悬着', '先留的（悬着）')];
  const dl = [ { key: 'foreshadow:f1', overdueMs: 2 * 86400000, overdueDays: 2, title: '先留的', anchor: 'staleBy' } ];
  const good2 = loadIB({ digest: digestStub(rows2), deadline: deadlineStub(dl), ibCfg: { budget: 1000 } });
  a(good2.threadInjectBudget.budgetView().lines[0].lineKey === 'foreshadow:f1', 'N2a 原版：紧迫度排序生效');
  const broken2 = read(IB_REL).replace('const tier = function (x) {', 'const tier = function (x) { return 2;');
  a(broken2 !== read(IB_REL), 'N2b 破坏锚点命中（tier 恒 2 ⇒ 不排序）');
  const bad2 = loadIB({ digest: digestStub(rows2), deadline: deadlineStub(dl), ibCfg: { budget: 1000 }, src: broken2 });
  a(bad2.threadInjectBudget.budgetView().lines[0].lineKey === 'threads:t1', 'N2c 破坏后 E2 判据会变红（退回原序）');

  const up = read(UP_REL);
  const brokenUp = up.replace("if (ms !== null && Number.isFinite(ms)) item.urgency = over ? 'high' : 'medium';",
    "item.urgency = over ? 'high' : 'low';");
  a(brokenUp !== up, 'N3b 破坏锚点命中（无条件塞 urgency）');
  {
    const ctx2 = { console: console, JSON: JSON, Date: Date, Math: Math, Object: Object, Array: Array,
      String: String, Number: Number, Boolean: Boolean, Set: Set, Map: Map, RegExp: RegExp, Error: Error,
      isFinite: isFinite, isNaN: isNaN };
    ctx2.window = ctx2; ctx2.global = ctx2;
    const W2 = ctx2.WorldAxis = {};
    W2.threadDeadline = deadlineStub([{ key: 'threads:t1', title: '谁在敲门', anchor: 'none', overdueMs: null, overdueDays: null }]);
    vm.createContext(ctx2);
    vm.runInContext(brokenUp, ctx2, { filename: UP_REL });
    const m2 = (W2.unifiedPending.collect().items || []).filter(function (x) { return x.module === 'threadDeadline'; });
    a(m2.length === 1 && m2[0].urgency === 'low', 'N3c 破坏后 J4 判据会变红（无锚的线被塞了 low）');
  }
}

console.log('');
console.log('V40-EX13-OP09: ' + (fail ? 'FAIL ' + fail + ' / ' + (pass + fail) : 'pass（' + pass + ' 项）'));
process.exitCode = fail ? 1 : 0;
