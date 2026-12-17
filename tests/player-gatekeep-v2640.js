#!/usr/bin/env node
'use strict';
/**
 * tests/player-gatekeep-v2640.js — R325 玩家「把关」专锁（v2.640.0）
 *
 * ── 它治什么 ──────────────────────────────────────────
 *   ui/pages/player-gatekeep-page.js 把八台「过不过得去」引擎接到玩家手札：
 *   推进幂等 / 身份核实 / 来源对账 / 计划名册 / 故障上下文 / 令牌预算 / 场面预算 / 跟进闸。
 *
 *   本锁钉六件事：
 *     ① 八块**逐个拔掉**都要点名自己的文件（七台 engines/，一台 core/）并说「接线缺口」；
 *     ② 开关是 **2 + 5 + 1**：advanceIdem / tokenBudget 叫 `getSettings()`；
 *        identityMatch / sourceReconcile / planRoster / sceneBudget / followupGate 叫 `settings()`；
 *        faultContext（core/）**没有开关读口** ⇒ 「被关掉了」恰 **7 处**（不是 8 处）；
 *     ③ **faultContext 是结构化读口**：`lastCtx` 是对象或 null、`retriable` 是数组、
 *        还有 `ring` / `cap`。⇒ 页面**不许**出现 `[object Object]`，也不许把数组当数字；
 *     ④ 拒收四套名字：refused（推进/令牌）/ rejected（名册）/ badInput（场面）/ blocked（跟进），
 *        逐块按真字段写，不合并；
 *     ⑤ 零写：不碰 begin / commit / match / admit / note / fire 这些写口；
 *     ⑥ 读取失败 / 读口无返回 / 功能加载不完整 / 在场但空 四形态**互不冒充**。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const PAGE_REL = 'ui/pages/player-gatekeep-page.js';
const JOURNAL_REL = 'ui/journal.js';
const INDEX_REL = 'index.js';
const README_REL = 'README.md';
let PASS = 0, FAIL = 0;
function a(cond, msg) { if (cond) { PASS++; } else { FAIL++; console.log('  ✗ ' + msg); } }
function read(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function loadPage(code) {
  const WA = {};
  const sandbox = { console: console, window: { WorldAxis: WA }, WorldAxis: WA };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx, { filename: PAGE_REL, timeout: 5000 });
  return WA;
}
function makeCtx() {
  const esc = s => String(s == null ? '' : s).replace(/[<>&]/g, c =>
    c === '<' ? '&lt;' : c === '>' ? '&gt;' : '&amp;');
  return {
    esc: esc,
    sec: (t, inner) => '<section><h3>' + esc(t) + '</h3>' + inner + '</section>',
    empty: t => '<div class=wj-empty>' + esc(t) + '</div>'
  };
}
function segOf(html, title) {
  const i = html.indexOf('<h3>' + title + '</h3>');
  if (i < 0) return '';
  const j = html.indexOf('<section>', i + 1);
  return j < 0 ? html.slice(i) : html.slice(i, j);
}
function bodyOf(seg) { return seg.slice(seg.indexOf('</h3>') + 5); }
/** 八台假引擎：二 getSettings / 五 settings / 一台无开关（faultContext）。 */
function makeAll() {
  return {
    advanceIdem: {
      getSettings: function () { return { enabled: true }; },
      stat: function () { return { begins: 5, dups: 2, commits: 4, aborts: 1, refused: 0, lastReason: '' }; }
    },
    identityMatch: {
      settings: function () { return { enabled: true }; },
      stat: function () { return { matches: 7, matched: 5, ambiguous: 1, unknown: 1, dropped: 0, calibrated: 2 }; }
    },
    sourceReconcile: {
      settings: function () { return { enabled: true }; },
      stats: function () { return { captures: 6, verdicts: 6, discards: 1, reconciles: 3, undos: 0, lastReason: '' }; }
    },
    planRoster: {
      settings: function () { return { enabled: true }; },
      stats: function () { return { admits: 4, rejected: 0, picks: 3, knownBys: 2, lastReason: '' }; }
    },
    faultContext: {
      stat: function () {
        return { wraps: 9, caught: 3, rethrown: 1, recovered: 2, retried: 4, retryOk: 3, retryFail: 1,
          annotated: 2, annotateFailed: 0, ring: 2, cap: 20,
          retriable: ['network', 'transient'], lastCtx: { operation: 'op-x', kind: 'network', seq: 7 } };
      }
    },
    tokenBudget: {
      getSettings: function () { return { enabled: true }; },
      stat: function () { return { observed: 8, trimmed: 3, refused: 0, lastReason: '', samples: 5 }; }
    },
    sceneBudget: {
      settings: function () { return { enabled: true }; },
      stat: function () { return { notes: 6, stalls: 2, holds: 1, resets: 1, evicted: 0, badInput: 0, lastReason: '' }; }
    },
    followupGate: {
      settings: function () { return { enabled: true }; },
      stat: function () { return { dues: 5, fires: 4, blocked: 0, evicted: 1, lastReason: '' }; }
    }
  };
}
const CELLS = [
  ['advanceIdem', 'engines/advance-idempotence.js', '推进重复不叠加'],
  ['identityMatch', 'engines/identity-match.js', '身份核实'],
  ['sourceReconcile', 'engines/source-reconcile.js', '来源对账'],
  ['planRoster', 'engines/plan-roster.js', '计划名册'],
  ['faultContext', 'core/fault-context.js', '故障上下文'],
  ['tokenBudget', 'engines/token-budget.js', '令牌预算'],
  ['sceneBudget', 'engines/scene-budget.js', '场面预算'],
  ['followupGate', 'engines/followup-gate.js', '跟进闸']
];
function render(code, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  const all = 'all' in o ? o.all : makeAll();
  if (all) Object.keys(all).forEach(function (k) { WA[k] = all[k]; });
  const calls = { n: 0 };
  WA.store = { get: function () { return {}; }, transact: function () { calls.n += 1; throw new Error('页面不该写 store'); } };
  const html = WA.playerGatekeepPage.page({}, o.ctx || makeCtx());
  return { WA: WA, html: html, transactCalls: calls.n };
}
function critNamesAllWhenAbsent(code) {
  try {
    const r = render(code, { all: null });
    return CELLS.every(function (c) { return r.html.indexOf(c[1]) >= 0; }) && /这项功能暂不可用/.test(r.html)
      && CELLS.every(function (c) { return r.html.indexOf(c[2]) >= 0; });
  } catch (e) { return false; }
}
/** 开关恰七块：逐台关掉都要念「被关掉了」且不念数字；fault 块永不受影响、也永不念这句。 */
function critOffSeven(code) {
  try {
    const SW = ['advanceIdem', 'identityMatch', 'sourceReconcile', 'planRoster', 'tokenBudget', 'sceneBudget', 'followupGate'];
    let ok = true;
    SW.forEach(function (ns) {
      const all = makeAll();
      const fname = (ns === 'advanceIdem' || ns === 'tokenBudget') ? 'getSettings' : 'settings';
      all[ns][fname] = function () { return { enabled: false }; };
      const r = render(code, { all: all });
      const cell = CELLS.filter(function (c) { return c[0] === ns; })[0];
      const body = bodyOf(segOf(r.html, cell[2]));
      if (!/被关掉了/.test(body)) ok = false;
      if (/[0-9]/.test(body.split('enabled = false').join(''))) ok = false;
      if (!/环上限 20/.test(segOf(r.html, '故障上下文'))) ok = false;
    });
    const r2 = render(code, {});
    if (/被关掉了/.test(segOf(r2.html, '故障上下文'))) ok = false;
    return ok;
  } catch (e) { return false; }
}
/** 开关读口形状：getSettings() 恰 2、settings() 恰 5。 */
function critSwMix(code) {
  try {
    const g = (code.match(/WA\.\w+\.getSettings\(\)/g) || []).length;
    const s = (code.match(/WA\.\w+\.settings\(\)/g) || []).length;
    return g === 2 && s === 5;
  } catch (e) { return false; }
}
/** 结构化读口：lastCtx 渲染成人话、retriable 念成字串，绝不出 [object Object]。 */
function critStructured(code) {
  try {
    const r = render(code, {});
    const body = bodyOf(segOf(r.html, '故障上下文'));
    return body.indexOf('op-x / 网络') >= 0 && /\u7b2c 7 \u6b21/.test(body)
      && body.indexOf('网络 / 一时波动') >= 0 && body.indexOf('network') < 0
      && r.html.indexOf('[object Object]') < 0 && /环上限 20/.test(body);
  } catch (e) { return false; }
}
function critRefusedScoped(code) {
  try {
    const all = makeAll();
    all.advanceIdem.stat = function () { return { begins: 1, dups: 0, commits: 0, aborts: 0, refused: 3, lastReason: 'dupe' }; };
    const r = render(code, { all: all });
    const hit = /拒收过 3 次/.test(segOf(r.html, '推进重复不叠加'));
    const leak = /拒收/.test(segOf(r.html, '身份核实')) || /拒收/.test(segOf(r.html, '故障上下文'));
    const zero = render(code, {});
    return hit && !leak && /这一局还没拒收过/.test(segOf(zero.html, '令牌预算'));
  } catch (e) { return false; }
}
function critRejectedScoped(code) {
  try {
    const all = makeAll();
    all.planRoster.stats = function () { return { admits: 1, rejected: 4, picks: 0, knownBys: 0, lastReason: 'no-slot' }; };
    const r = render(code, { all: all });
    const hit = /名册拒过 4 次/.test(segOf(r.html, '计划名册'));
    const leak = /名册拒过/.test(segOf(r.html, '推进重复不叠加')) || /名册拒过/.test(segOf(r.html, '跟进闸'));
    const zero = render(code, {});
    return hit && !leak && /这一局还没拒过名册/.test(segOf(zero.html, '计划名册'));
  } catch (e) { return false; }
}
function critBadInputScoped(code) {
  try {
    const all = makeAll();
    all.sceneBudget.stat = function () { return { notes: 1, stalls: 0, holds: 0, resets: 0, evicted: 0, badInput: 2, lastReason: '' }; };
    const r = render(code, { all: all });
    const hit = /参数给错过 2 次/.test(segOf(r.html, '场面预算'));
    const leak = /参数给错/.test(segOf(r.html, '身份核实')) || /参数给错/.test(segOf(r.html, '计划名册'));
    const zero = render(code, {});
    return hit && !leak && /还没有人给错过参数/.test(segOf(zero.html, '场面预算'));
  } catch (e) { return false; }
}
function critBlockedScoped(code) {
  try {
    const all = makeAll();
    all.followupGate.stat = function () { return { dues: 3, fires: 1, blocked: 5, evicted: 0, lastReason: 'too-soon' }; };
    const r = render(code, { all: all });
    const hit = /闸门拦过 5 次/.test(segOf(r.html, '跟进闸'));
    const leak = /闸门拦过/.test(segOf(r.html, '推进重复不叠加')) || /闸门拦过/.test(segOf(r.html, '场面预算'));
    const zero = render(code, {});
    return hit && !leak && /这一局还没被拦过/.test(segOf(zero.html, '跟进闸'));
  } catch (e) { return false; }
}
function critEscActuallyUsed(code) {
  try {
    const all = makeAll();
    all.tokenBudget.stat = function () { return { observed: 1, trimmed: 0, refused: 1, lastReason: '<img src=x>', samples: 0 }; };
    const r = render(code, { all: all });
    return /&lt;img src=x&gt;/.test(r.html) && r.html.indexOf('<img src=x>') < 0;
  } catch (e) { return false; }
}
// ===== A 接线面 =====
console.log('A 接线面');
{
  const idx = read(INDEX_REL);
  const posPage = idx.indexOf("'ui/pages/player-gatekeep-page.js'");
  const posJournal = idx.indexOf("'ui/journal.js'");
  a(posPage > 0, 'A1 页面在 index.js 的 LOAD 里');
  a(posPage > 0 && posJournal > 0 && posPage < posJournal, 'A2 页面排在 ui/journal.js 之前');
  const jr = read(JOURNAL_REL);
  a(/\{ id: 'gatekeep', label: '把关' \}/.test(jr), 'A3 TABS 里有「把关」页签');
  a(/'housekeep', 'origin', 'gatekeep', 'readfeel', 'rehearse', 'stitch', 'settings'\]/.test(jr), 'A4 enums.tab 里落得来路与设置之间（闭合集合，漏了归一回 now）');
  a(/gatekeep: pageGatekeep/.test(jr), 'A5 PAGES 表里 gatekeep -> pageGatekeep');
  a(/function pageGatekeep\s*\(/.test(jr), 'A6 pageGatekeep 函数在位');
  a(/gatekeep: '<path/.test(jr), 'A7 IC 表有 gatekeep 图标（缺 key 会渲染 undefined）');
  a(/WA\.playerGatekeepPage\.page\(s, JCTX\)/.test(jr), 'A8 pageGatekeep 用字面形态真调页面');
  const rd = read(README_REL);
  const tabsIdx = jr.indexOf('const TABS');
  const labels = (jr.slice(tabsIdx, jr.indexOf('];', tabsIdx)).match(/label: '([^']+)'/g) || [])
    .map(function (x) { return x.replace(/label: '/, '').replace(/'$/, ''); });
  a(labels.length === 24 && rd.indexOf(labels.join(' / ')) >= 0,
    'A9 README 页名与 TABS 逐字逐序（实 ' + labels.length + ' 个）');
  const copies = [
    ['tests/run.js', /'playerGatekeepPage'/],
    ['tests/export-contract.js', /'playerGatekeepPage'/],
    ['tests/module-cycle-gate.js', /playerGatekeepPage: /],
    ['engines/tool-diag-tables.js', /'ui\/pages\/player-gatekeep-page\.js': 'playerGatekeepPage'/]
  ];
  copies.forEach(function (c) { a(c[1].test(read(c[0])), 'A10 副本登记在位：' + c[0]); });
}
// ===== B 渲染面 =====
console.log('B 渲染面');
{
  const code = read(PAGE_REL);
  const r = render(code, {});
  a(CELLS.length === 8, 'B1 八块清单长度 = 8（实 ' + CELLS.length + '）');
  CELLS.forEach(function (c, i) { a(r.html.indexOf(c[2]) >= 0, 'B' + (i + 2) + ' 块渲染：' + c[2]); });
  a(/开过 5/.test(r.html) && /重了 2/.test(r.html), 'B10 推进重复不叠加：开过与重了分开念');
  a(/核过 7/.test(r.html) && /说不准 1/.test(r.html), 'B11 身份核实：核过与说不准分开念');
  a(/收过 6/.test(r.html) && /对过账 3/.test(r.html), 'B12 来源对账：收过与对过账分开念');
  a(/收进名册 4/.test(r.html) && /选中 3/.test(r.html), 'B13 计划名册：收进与选中分开念');
  a(critStructured(code) === true, 'B14 故障上下文：结构化这一面渲染成人话（含环上限与可重试两类）');
  a(/看过 8/.test(r.html) && /裁过 3/.test(r.html), 'B15 令牌预算：看过与裁过分开念');
  a(/记过 6/.test(r.html) && /押过 1/.test(r.html), 'B16 场面预算：记过与押过分开念');
  a(/到期过 5/.test(r.html) && /真放行 4/.test(r.html), 'B17 跟进闸：到期与真放行分开念');
  a(!/被关掉了/.test(r.html), 'B18 七台默认开着 ⇒ 页面上不出现「被关掉了」');
}
// ===== C 缺口面 =====
console.log('C 缺口面');
{
  const code = read(PAGE_REL);
  CELLS.forEach(function (c, i) {
    const all = makeAll();
    delete all[c[0]];
    const r = render(code, { all: all });
    a(r.html.indexOf(c[1]) >= 0 && /这项功能暂不可用/.test(r.html),
      'C' + (i + 1) + ' 拔掉 ' + c[0] + ' ⇒ 点名 ' + c[1] + ' 且说这项功能暂不可用');
  });
  const r0 = render(code, { all: null });
  a(!/被关掉了/.test(r0.html) && !/这一局还没拒收过/.test(r0.html),
    'C9 八块全缺席时一句「被关掉了」/「还没拒收过」都不许出现');
  const thr = makeAll();
  thr.faultContext.stat = function () { throw new Error('boom-fault'); };
  const r1 = render(code, { all: thr });
  a(/boom-fault/.test(r1.html) && /读取失败/.test(r1.html), 'C10 stat 抛错 ⇒ 念错误文本且明说读取失败');
  const raw = makeAll();
  raw.tokenBudget.stat = function () { return null; };
  const r2 = render(code, { all: raw });
  a(/暂时无法读取这项记录/.test(r2.html), 'C11 stat 返回 null ⇒ 说「暂时无法读取这项记录」而不是 0');
  const part = makeAll();
  part.planRoster = {};
  const r3 = render(code, { all: part });
  a(/功能加载不完整/.test(r3.html) && /stat/.test(r3.html), 'C12 命名空间在但缺 stat ⇒ 说「功能加载不完整」并点名方法');
  const emp = makeAll();
  emp.identityMatch.stat = function () { return { matches: 0, matched: 0, ambiguous: 0, unknown: 0, dropped: 0, calibrated: 0 }; };
  const r4 = render(code, { all: emp });
  a(/核过 0/.test(r4.html) && r4.html.indexOf('engines/identity-match.js') < 0,
    'C13 在场但空 ⇒ 只念 0，不点名文件（空态与缺席不同形）');
  const nullCtx = makeAll();
  nullCtx.faultContext.stat = function () {
    return { wraps: 1, caught: 0, rethrown: 0, recovered: 0, retried: 0, retryOk: 0, retryFail: 0,
      annotated: 0, annotateFailed: 0, ring: 0, cap: 20, retriable: [], lastCtx: null };
  };
  const r5 = render(code, { all: nullCtx });
  const b5 = bodyOf(segOf(r5.html, '故障上下文'));
  a(/还没捕过异常/.test(b5) && /当前没有可重试的故障类/.test(b5) && r5.html.indexOf('[object Object]') < 0,
    'C14 lastCtx=null / retriable=[] ⇒ 各念自己的空态句，且不出 [object Object]');
}
// ===== D 零写面 =====
console.log('D 零写面');
{
  const code = read(PAGE_REL);
  const calls = render(code, {}).transactCalls;
  a(calls === 0, 'D1 page() 期间对 store.transact 的调用一次都没有（实 ' + calls + ' 次）');
  a(!/store\.transact/.test(code), 'D2 页面源码里没有 store.transact');
  a(!/\.(begin|claim|commit|abort|match|calibrate|admit|pick|note|reset|fire|due|trim|wrap|retry)\s*\(/.test(code),
    'D3 页面不调任何写口（begin / commit / match / admit / note / fire 等）');
  a(!/createElement|appendChild|addEventListener/.test(code), 'D4 页面不建 DOM、不挂事件（零控件）');
  a(critSwMix(code) === true, 'D5 开关是 2 + 5：getSettings() 恰 2 处、settings() 恰 5 处');
  const off = (code.match(/set\.enabled === false/g) || []).length;
  a(off === 7, 'D6 「被关掉了」分支恰 7 处（实 ' + off + '）—— faultContext 无开关这一面，不许编第 8 处');
}
// ===== C2 形态同源 =====
console.log('C2 mock 形态与真源同形');
{
  // v2.644.0 教训：上一版本锁把 sourceReconcile / planRoster 的读数口写成 `stat`，
  //   而真源导出的是 `stats` —— 页面照 mock 写，专锁 70 项全绿，真宿主里那两块却永远
  //   落进「读取失败（... is not a function）」。判据测的是假引擎，假引擎又是照着
  //   「我以为它会怎么写」造的，于是锁绿而功能死。这条把假引擎钉回真源。
  const mock2 = makeAll();
  CELLS.forEach(function (c, i) {
    const ns = c[0], rel = c[1];
    const src = read(rel);
    const keys = Object.keys(mock2[ns]).filter(function (k) { return k === 'stat' || k === 'stats'; });
    a(keys.length === 1, 'C2.' + (i + 1) + 'a ' + ns + ' 假引擎恰有一个读数口（实 ' + JSON.stringify(keys) + '）');
    if (keys.length !== 1) return;
    a(src.indexOf(keys[0] + ':') >= 0,
      'C2.' + (i + 1) + 'b ' + ns + ' 的这一面名 ' + keys[0] + ' 在真源 ' + rel + ' 中存在（不许凭印象造接口）');
  });
}
// ===== E 注入面 =====
console.log('E 注入面');
{
  const WA = loadPage(read(PAGE_REL));
  const html = WA.playerGatekeepPage.page({}, {});
  a(/页面未能加载/.test(html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行');
  a(html.indexOf('推进重复不叠加') < 0, 'E2 降级时不半渲染（一块都不出）');
  a(WA.playerGatekeepPage.VERSION === '2.640.0', 'E3 页面自述版本 = 2.640.0');
  a(Array.isArray(WA.playerGatekeepPage.IDS) && WA.playerGatekeepPage.IDS.length === 8
    && Array.isArray(WA.playerGatekeepPage.FILES) && WA.playerGatekeepPage.FILES.length === 8,
    'E4 IDS/FILES 各 8 项');
}
// ===== N 负控制 =====
console.log('N 负控制');
{
  const code = read(PAGE_REL);
  function broken(from, to) {
    const n = code.split(from).length - 1;
    a(n === 1, 'N0 破坏锚点恰中 1 次：' + from.slice(0, 34));
    return code.split(from).join(to);
  }
  function brokenAll(from, to, min) {
    const n = code.split(from).length - 1;
    a(n >= min, 'N0 多点破坏锚点命中 ' + n + ' 次（期望 >= ' + min + '）：' + from.slice(0, 20));
    return code.split(from).join(to);
  }
  const b1 = brokenAll('这项功能暂不可用', '缺件', 8);
  a(critNamesAllWhenAbsent(code) === true, 'N1a 原版：缺席时点名八台 + 说这项功能暂不可用');
  a(critNamesAllWhenAbsent(b1) === false, 'N1b 破坏后：同款判据必须红');
  const b2 = brokenAll('if (set && set.enabled === false)', 'if (false && set && set.enabled === false)', 7);
  a(critOffSeven(code) === true, 'N2a 原版：七台各自关掉都只影响自己，fault 块照常');
  a(critOffSeven(b2) === false, 'N2b 破坏后：开关判据必须红（破坏打在行为上）');
  const b3 = broken("return hint(ctx, '最近一次：' + nz(c.operation) + ' / ' + kindZh(c.kind) + '（第 ' + nz(c.seq) + ' 次）');",
    "return hint(ctx, String(c));");
  a(critStructured(code) === true, 'N3a 原版：lastCtx 渲染成人话');
  a(critStructured(b3) === false, 'N3b 破坏后（改成 String(c)）⇒ 结构化判据必须红（会出 [object Object]）');
  const b4 = broken("return hint(ctx, '可重试的两类：' + r.map(kindZh).join(' / '));", "return hint(ctx, '可重试的两类：' + String(r.length));");
  a(critStructured(code) === true && critStructured(b4) === false, 'N4 把数组改成数组长度 ⇒ 结构化判据必须红');
  const b5 = broken("if (!(n > 0)) return hint(ctx, '这一局还没拒收过。');", 'if (false) return hint(ctx, 1);');
  a(critRefusedScoped(code) === true, 'N5a 原版：refused 只在两块里念');
  a(critRefusedScoped(b5) === false, 'N5b 破坏后：refused 判据必须红');
  // 跟进闸的零值分支是三元表达式的后一半（没有 if 形式）—— 破坏要打在这个形状上。
  const b6 = broken(": hint(ctx, '这一局还没被拦过。')", ": hint(ctx, 'x')");
  a(critBlockedScoped(code) === true, 'N6a 原版：blocked 只在跟进闸里念');
  a(critBlockedScoped(b6) === false, 'N6b 破坏后：blocked 判据必须红');
  const b7 = broken('+ ctx.esc(t) +', '+ String(t) +');
  a(critEscActuallyUsed(code) === true, 'N7a 原版：拒收理由真的过 esc');
  a(critEscActuallyUsed(b7) === false, 'N7b 破坏后：转义判据必须红');
  const b8 = broken("id: 'fault', ns: 'faultContext'", "id: 'faultX', ns: 'faultContext'");
  const WA8 = loadPage(b8);
  a(WA8.playerGatekeepPage.IDS.indexOf('fault') < 0, 'N8 改块 id ⇒ IDS 立即跟变');
}
console.log('\nPLAYER-GATEKEEP-V2640: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' : 'pass（') + PASS + (FAIL ? '' : ' 项）'));
process.exitCode = FAIL ? 1 : 0;
