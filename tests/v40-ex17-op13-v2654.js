'use strict';
/**
 * V40 EXV40-17 + OPV40-13 专项锁（v2.654.0）· 第 32 + 33 期
 *   EXV40-17 `thread-health`：线账**自己**有没有病 —— 五类账面缺陷 + 一个「没判」清单。
 *   OPV40-13 底账页第九段「线账健康」：四态各说各的，**没判 ≠ 没病**。
 *
 * ── 它钉的七件事 ────────────────────────────────────────────────
 *   ① 五类缺陷**逐个**能触发（dup-line / no-ref / stage-out / cap-hit / source-absent）；
 *   ② **不造第二份阶段词表**：源码里一个中文阶段名、一个 owner 阶段枚举都没有；
 *   ③ **判不出就报没判**：整本账认不出阶段词的 owner 进 `unjudged[]`，**不逐行报假缺陷**；
 *   ④ 缺席 / 抛错 / 没给账 三态不同形，且 `ok:false` 时 `clean` 永不为真；
 *   ⑤ 零写**且零直读**：不 transact、不读 store（连 store.get 都不调）；
 *   ⑥ 页面第九段**不进** BLOCKS / IDS / FILES（那三样仍是八条宿主管道的锚点）；
 *   ⑦ 负控制两向：破坏锚点后每条判据必须真的变红。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const HEALTH_REL = 'engines/thread-health.js';
const PAGE_REL = 'ui/pages/player-ledger-page.js';
let pass = 0, fail = 0;
function a(ok, label) { if (ok) pass++; else { fail++; console.error('FAIL ' + label); } }
function source(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

/** 行构造：`stageWord` 省略 ⇒ 与 stage 相同（这正是「词表里没这个词」的可判信号）。 */
function row(owner, ref, stage, stageWord) {
  return {
    lineKey: owner + ':' + (ref || '?'),
    owner: owner,
    ref: String(ref || ''),
    title: 't',
    stage: String(stage == null ? '' : stage),
    stageWord: String(stageWord == null ? (stage == null ? '' : stage) : stageWord),
    active: true,
    visibility: 'known',
    aware: 'seen',
    evidence: null
  };
}
/** 假日索引：只给 build()，形状严格按真索引的返回体。 */
function fakeIx(rows, opt) {
  const o = opt || {};
  return {
    OWNERS: ['foreshadow', 'threads', 'eccentric', 'sprout', 'current'],
    build: function () {
      if (o.throw) throw new Error(o.throw);
      if (o.ret !== undefined) return o.ret;
      return {
        ok: true,
        lines: rows || [],
        counts: { total: o.total == null ? (rows || []).length : o.total },
        absent: o.absent || [],
        truncated: !!o.truncated,
        hidden: o.hidden || 0
      };
    }
  };
}
/** 装载 health；`ix` 传 null 表示「线轴索引不在场」。 */
function loadHealth(opt) {
  const o = opt || {};
  const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
  ctx.window = ctx; ctx.global = ctx;
  const WA = ctx.WorldAxis = {};
  WA.clock = { now: function () { return 1700000000000; } };
  if (!o.noStore) {
    WA.store = {
      gets: 0,
      get: function () { WA.store.gets += 1; return {}; },
      transact: function () { throw new Error('health-must-not-transact'); }
    };
  }
  if (o.ix !== null) WA.threadIndex = o.ix || fakeIx([]);
  vm.createContext(ctx);
  vm.runInContext(source(HEALTH_REL), ctx, { filename: HEALTH_REL });
  return WA;
}
function makeCtx() {
  const esc = s => String(s == null ? '' : s).replace(/[<>&]/g, c => c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;');
  return {
    esc: esc,
    sec: (t, inner) => '<section><h3>' + esc(t) + '</h3>' + inner + '</section>',
    empty: t => '<div class=wj-empty>' + esc(t) + '</div>'
  };
}
function loadPage(code, health) {
  const WA = {};
  const sandbox = { console: console, window: { WorldAxis: WA }, WorldAxis: WA };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx, { filename: PAGE_REL, timeout: 5000 });
  if (health !== null) WA.threadHealth = health;
  WA.store = { get: function () { return {}; }, transact: function () { throw new Error('page-must-not-transact'); } };
  return WA;
}
function pageWith(health, code) {
  const WA = loadPage(code || source(PAGE_REL), health);
  return WA.playerLedgerPage.page({}, makeCtx());
}

// ===== A 引擎面 =====
console.log('A 引擎面');
{
  const WA = loadHealth({});
  a(!!WA.threadHealth && typeof WA.threadHealth.scan === 'function', 'A1 threadHealth.scan 已导出');
  a(typeof WA.threadHealth.stat === 'function', 'A2 stat 已导出');
  a(Array.isArray(WA.threadHealth.CODES) && WA.threadHealth.CODES.join(',') ===
    'dup-line,no-ref,stage-out,cap-hit,source-absent', 'A3 五类缺陷码逐字逐序');
  a(WA.threadHealth.CAP === 200 && WA.threadHealth.FAULT_CAP === 40, 'A4 CAP / FAULT_CAP 有界');
  const r = WA.threadHealth.scan();
  a(r.ok === true && r.version === '2.654.0', 'A5 空账也 ok:true（空不是病）');
  a(r.clean === true && r.total === 0 && r.faults.length === 0, 'A6 空账 clean / total 0 / faults 空');
  a(WA.threadHealth.stat().scans === 1, 'A7 stat().scans 跟涨');
}

// ===== B 五类缺陷逐个触发 =====
console.log('B 五类缺陷');
{
  const clean = loadHealth({ ix: fakeIx([
    row('foreshadow', 'f1', 'waiting', '埋下'),
    row('threads', 't1', 'open', '还在查')
  ]) }).threadHealth.scan();
  a(clean.clean === true && clean.total === 0, 'B1 干净账：五类全 0');

  const dup = loadHealth({ ix: fakeIx([
    row('threads', 't1', 'open', '还在查'),
    row('threads', 't1', 'open', '还在查')
  ]) }).threadHealth.scan();
  a(dup.counts.dupLine === 1, 'B2 dup-line：同一 lineKey 第二次即记 1');
  a(dup.faults.some(f => f.code === 'dup-line' && /不合并/.test(f.detail)), 'B3 dup-line 明细明说不合并');

  const noRef = loadHealth({ ix: fakeIx([row('foreshadow', '', 'waiting', '埋下')]) }).threadHealth.scan();
  a(noRef.counts.noRef === 1, 'B4 no-ref：ref 空即记 1');
  a(noRef.faults.some(f => f.code === 'no-ref' && f.lineKey === 'foreshadow:?'), 'B5 no-ref 点出退化后的 lineKey');

  const both = loadHealth({ ix: fakeIx([
    row('foreshadow', '', 'waiting', '埋下'),
    row('foreshadow', '', 'waiting', '埋下')
  ]) }).threadHealth.scan();
  a(both.counts.noRef === 2 && both.counts.dupLine === 1, 'B6 两条都没编号 ⇒ no-ref 2 + dup-line 1（撞死是必然）');

  const out = loadHealth({ ix: fakeIx([
    row('foreshadow', 'f1', 'waiting', '埋下'),
    row('foreshadow', 'f2', 'bogus', 'bogus')
  ]) }).threadHealth.scan();
  a(out.counts.stageOut === 1, 'B7 stage-out：词表外的词记 1');
  a(out.faults.some(f => f.code === 'stage-out' && f.sub === 'unlisted'), 'B8 stage-out 的 unlisted 档');
  a(!out.faults.some(f => f.code === 'stage-out' && f.lineKey === 'foreshadow:f1'), 'B9 词表内的那条不报（不冤枉）');

  const empty = loadHealth({ ix: fakeIx([
    row('foreshadow', 'f1', 'waiting', '埋下'),
    row('foreshadow', 'f2', '', '')
  ]) }).threadHealth.scan();
  a(empty.counts.stageOut === 1 && empty.faults.some(f => f.sub === 'empty'), 'B10 stage 空 ⇒ empty 档（没填不是词表外）');

  const cap = loadHealth({ ix: fakeIx([row('threads', 't1', 'open', '还在查')], { truncated: true, hidden: 5, total: 6 }) }).threadHealth.scan();
  a(cap.counts.capHit === 1, 'B11 cap-hit：索引报截断即记 1');
  a(cap.faults.some(f => f.code === 'cap-hit' && /另有 5 条没看/.test(f.detail)), 'B12 cap-hit 明说还有几条没看');

  const abs = loadHealth({ ix: fakeIx([], { absent: [{ source: 'threads', why: 'WA.threads.listView 缺席' }] }) }).threadHealth.scan();
  a(abs.counts.absent === 1, 'B13 source-absent：缺席源记 1');
  a(abs.faults.some(f => f.code === 'source-absent' && /这不是「那个源没有线」/.test(f.detail)), 'B14 source-absent 明说不是「那个源没有线」');
  a(abs.clean === false, 'B15 有缺席源时 clean 不为真');

  const many = [];
  for (let i = 0; i < 60; i++) many.push(row('threads', 'same', 'open', '还在查'));
  const big = loadHealth({ ix: fakeIx(many) }).threadHealth.scan();
  a(big.counts.dupLine === 59, 'B16 60 条同 key ⇒ dup-line 59');
  a(big.faults.length === 40 && big.dropped === 19, 'B17 逐条缺陷有界：报 40、丢 19');
}

// ===== C 三态（缺席 / 抛错 / 没给账）=====
console.log('C 三态');
{
  const noIx = loadHealth({ ix: null }).threadHealth.scan();
  a(noIx.ok === false && noIx.reason === 'index-absent', 'C1 索引缺席 ⇒ index-absent');
  a(noIx.clean === false && noIx.faults.length === 0, 'C2 没判时 clean 不为真、faults 空（不是没病）');

  const thr = loadHealth({ ix: fakeIx([], { throw: 'boom-health' }) }).threadHealth.scan();
  a(thr.ok === false && thr.reason === 'index-throw' && /boom-health/.test(thr.why), 'C3 索引抛错 ⇒ index-throw 且带原文');

  const none = loadHealth({ ix: fakeIx([], { ret: { ok: false } }) }).threadHealth.scan();
  a(none.reason === 'index-unavailable', 'C4 ok:false 无理由 ⇒ index-unavailable');

  const passthru = loadHealth({ ix: fakeIx([], { ret: { ok: false, reason: 'store-absent' } }) }).threadHealth.scan();
  a(passthru.reason === 'store-absent', 'C5 ok:false 有理由 ⇒ 透传上游码');

  const nul = loadHealth({ ix: fakeIx([], { ret: null }) }).threadHealth.scan();
  a(nul.ok === false && nul.reason === 'index-unavailable', 'C6 build 返回 null ⇒ index-unavailable');
}

// ===== D 不造第二份词表 =====
console.log('D 不造词表');
{
  const code = source(HEALTH_REL);
  ['埋下', '发展中', '已触发', '已回收', '已弃', '还在查', '悬置', '已结案', '已放下',
    '风声起端', '噪点', '候选', 'rumor_spark', 'entanglement', 'farce_climax', 'settled',
    'waiting', 'developing', 'triggered', 'recycled'].forEach(function (w, i) {
    a(code.indexOf(w) < 0, 'D' + (i + 1) + ' 源码里没有阶段词：' + w);
  });
  a(code.indexOf('WA.eccentricThreads') < 0 && code.indexOf('WA.foreshadow') < 0
    && code.indexOf('WA.threads') < 0 && code.indexOf('WA.threadSprout') < 0,
    'D21 不直接读任何 owner 命名空间（只读索引）');

  const uj = loadHealth({ ix: fakeIx([
    row('current', 'c1', '延展', '延展'),
    row('current', 'c2', '成形', '成形')
  ]) }).threadHealth.scan();
  a(uj.unjudged.length === 1 && uj.unjudged[0] === 'current', 'D22 整本认不出阶段词 ⇒ 进 unjudged');
  a(uj.counts.stageOut === 0, 'D23 unjudged 的账本**不逐行报** stage-out（不冤枉 owner）');
  a(uj.clean === true, 'D24 只报「没判」不算缺陷（clean 仍为真，页面另有说明）');

  const mixed = loadHealth({ ix: fakeIx([
    row('current', 'c1', '延展', '延展'),
    row('foreshadow', 'f1', 'waiting', '埋下')
  ]) }).threadHealth.scan();
  a(mixed.unjudged.join(',') === 'current' && mixed.total === 0, 'D25 逐本判：current 没判、foreshadow 判过');
}

// ===== E 零写零直读 =====
console.log('E 零写');
{
  const WA = loadHealth({ ix: fakeIx([row('threads', 't1', 'open', '还在查')]) });
  const r = WA.threadHealth.scan();
  a(r.ok === true, 'E1 transact 一开就炸的 store 在场，scan 仍成功（零写）');
  a(WA.store.gets === 0, 'E2 store.get 一次都没调（零直读：只读索引那一层）');

  const bare = loadHealth({ ix: fakeIx([row('threads', 't1', 'open', '还在查')]), noStore: true });
  a(bare.threadHealth.scan().ok === true, 'E3 store 完全不在场也能判（判据不依赖 store）');

  const code = source(HEALTH_REL);
  a(code.indexOf('WA.store') < 0 && code.indexOf('store.get') < 0, 'E4 源码里没有 store 读口');
  a(code.indexOf('.set(') < 0, 'E5 源码无 set 写口');
  a(code.indexOf('createElement') < 0 && code.indexOf('appendChild') < 0, 'E6 引擎不建 DOM');
}

// ===== F 页面第九段 =====
console.log('F 页面');
{
  const clean = loadHealth({ ix: fakeIx([row('threads', 't1', 'open', '还在查')]) }).threadHealth;
  const h1 = pageWith(clean);
  a(h1.indexOf('线账健康') >= 0, 'F1 第九段标题「线账健康」上屏');
  a(/五类缺陷一条都没有/.test(h1), 'F2 干净 ⇒ 明说五类缺陷一条都没有');
  a(/扫过的线 1/.test(h1), 'F3 扫过几条线上屏');

  const h2 = pageWith(null);
  a(/engines\/thread-health\.js/.test(h2) && /这项功能暂不可用/.test(h2), 'F4 引擎缺席 ⇒ 点名文件 + 这项功能暂不可用');
  a(/不是线都健康/.test(h2), 'F5 缺席时明说「不是线都健康」');

  const bad = { scan: function () { return { ok: false, reason: 'store-absent' }; } };
  const h3 = pageWith(bad);
  a(/这一面没判/.test(h3) && /store-absent/.test(h3), 'F6 ok:false ⇒ 说「这一面没判」并念码');
  a(h3.indexOf('五类缺陷一条都没有') < 0, 'F7 没判时绝不说「五类缺陷一条都没有」');

  const dirty = loadHealth({ ix: fakeIx([
    row('threads', 't1', 'open', '还在查'),
    row('threads', 't1', 'open', '还在查')
  ]) }).threadHealth;
  const h4 = pageWith(dirty);
  a(/重复的 1/.test(h4) && /五类缺陷合计 1 条/.test(h4), 'F8 有病 ⇒ 逐类数 + 合计上屏');
  a(/threads:t1（dup-line）/.test(h4), 'F9 头几条点名 lineKey 与缺陷码');

  const uj = loadHealth({ ix: fakeIx([row('current', 'c1', '延展', '延展')]) }).threadHealth;
  const h5 = pageWith(uj);
  a(/不归本口判/.test(h5) && /current/.test(h5), 'F10 unjudged ⇒ 点名哪本账不归本口判');
  a(/不造第二份阶段表/.test(h5), 'F11 并说明本口不造第二份阶段表');

  const boom = { scan: function () { throw new Error('boom-scan'); } };
  const h6 = pageWith(boom);
  a(/boom-scan/.test(h6) && /不是线都健康/.test(h6), 'F12 scan 抛错 ⇒ 念错误文本且仍说不是线都健康');

  const nul = { scan: function () { return null; } };
  const h7 = pageWith(nul);
  a(/这一面没有返回内容/.test(h7), 'F13 scan 返回 null ⇒ 说没有返回内容而不是 0');

  const WA = loadPage(source(PAGE_REL), clean);
  a(WA.playerLedgerPage.IDS.length === 8 && WA.playerLedgerPage.FILES.length === 8,
    'F14 IDS / FILES 仍是 8（第九段没污染宿主管道锚点清单）');
  a(WA.playerLedgerPage.IDS.indexOf('lineHealth') < 0, 'F15 第九段不在 IDS 里');
  a(WA.playerLedgerPage.VERSION === '2.634.0', 'F16 自述版本仍是 R319 立页时的戳');
}

// ===== G 接线面 =====
console.log('G 接线面');
{
  const idx = source('index.js');
  const posHealth = idx.indexOf("'engines/thread-health.js'");
  a(posHealth > 0, 'G1 index.js LOAD_ORDER 有 thread-health');
  a(posHealth > idx.indexOf("'engines/thread-index.js'"), 'G2 排在 thread-index 之后（读它）');
  a(source('tests/run.js').indexOf("'engines/thread-health.js'") > 0, 'G3 tests/run.js LOAD 已登记');
  a(/'engines\/thread-health\.js': 'threadHealth'/.test(source('engines/tool-diag-tables.js')),
    'G4 tool-diag MODULE_EXPORTS 已登记');
  const jr = source('ui/journal.js');
  a(/WA\.playerLedgerPage\.page\(s, JCTX\)/.test(jr), 'G5 journal 的 pageLedger 仍只调 page（第九段随页面上屏，不另接线）');
}

// ===== N 负控制（两向）=====
console.log('N 负控制');
{
  const hCode = source(HEALTH_REL);
  function hBroken(from, to) {
    const n = hCode.split(from).length - 1;
    a(n === 1, 'N0 引擎破坏锚点恰中 1 次：' + from.slice(0, 40));
    return hCode.split(from).join(to);
  }
  const ujCrit = function (code) {
    try {
      const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
      ctx.window = ctx; ctx.global = ctx;
      const WA = ctx.WorldAxis = {};
      WA.clock = { now: function () { return 1; } };
      WA.store = { get: function () { return {}; } };
      WA.threadIndex = fakeIx([row('current', 'c1', '延展', '延展')]);
      vm.createContext(ctx);
      vm.runInContext(code, ctx, { filename: HEALTH_REL });
      const r = WA.threadHealth.scan();
      return r.counts.stageOut === 0 && r.unjudged.join(',') === 'current';
    } catch (e) { return false; }
  };
  a(ujCrit(hCode) === true, 'N1a 原版：整本认不出 ⇒ 进 unjudged 且不报 stage-out');
  a(ujCrit(hBroken('if (judgeable[ow]) {', 'if (true) {')) === false,
    'N1b 破坏后：逐本判的开关塌了 ⇒ unjudged 判据必须红');

  const noRefCrit = function (code) {
    try {
      const ctx = { console, JSON, Date, Math, Object, Array, String, Number, Boolean, Set, Map, RegExp, Error, isFinite, isNaN };
      ctx.window = ctx; ctx.global = ctx;
      const WA = ctx.WorldAxis = {};
      WA.clock = { now: function () { return 1; } };
      WA.store = { get: function () { return {}; } };
      WA.threadIndex = fakeIx([row('foreshadow', '', 'waiting', '埋下')]);
      vm.createContext(ctx);
      vm.runInContext(code, ctx, { filename: HEALTH_REL });
      return WA.threadHealth.scan().counts.noRef === 1;
    } catch (e) { return false; }
  };
  a(noRefCrit(hCode) === true, 'N2a 原版：ref 空 ⇒ no-ref 1');
  a(noRefCrit(hBroken('if (!ref) {', 'if (false) {')) === false, 'N2b 破坏后：no-ref 判据必须红');

  const pCode = source(PAGE_REL);
  function pBroken(from, to) {
    const n = pCode.split(from).length - 1;
    a(n === 1, 'N3 页面破坏锚点恰中 1 次：' + from.slice(0, 40));
    return pCode.split(from).join(to);
  }
  const notJudgedCrit = function (code) {
    try {
      const h = pageWith({ scan: function () { return { ok: false, reason: 'store-absent' }; } }, code);
      return /这一面没判/.test(h) && h.indexOf('五类缺陷一条都没有') < 0;
    } catch (e) { return false; }
  };
  a(notJudgedCrit(pCode) === true, 'N4a 原版：没判与没病分开说');
  a(notJudgedCrit(pBroken("if (r.ok !== true) {", 'if (false) {')) === false,
    'N4b 破坏后：没判分支塌了 ⇒ 判据必须红');

  const cleanCrit = function (code) {
    try {
      const h = pageWith(loadHealth({ ix: fakeIx([row('threads', 't1', 'open', '还在查')]) }).threadHealth, code);
      return /五类缺陷一条都没有/.test(h);
    } catch (e) { return false; }
  };
  a(cleanCrit(pCode) === true, 'N5a 原版：干净时明说五类缺陷一条都没有');
  a(cleanCrit(pBroken("'五类缺陷一条都没有。'", "'（略）'")) === false, 'N5b 破坏后：干净证词判据必须红');
}

console.log('\nV40-EX17-OP13: ' + (fail ? 'FAIL ' + fail + ' / ' : 'pass（') + pass + (fail ? '' : ' 项）'));
process.exitCode = fail ? 1 : 0;