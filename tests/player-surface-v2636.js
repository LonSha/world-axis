#!/usr/bin/env node
'use strict';
/**
 * tests/player-surface-v2636.js — R321 玩家「文面」专锁（v2.636.0）
 *
 * ── 它治什么 ──────────────────────────────────────────
 *   ui/pages/player-surface-page.js 把八台**文面流水线**引擎的读口接到玩家手札：
 *   思考段被剥离 / 范围标签被解 / 前置筛选挡了谁 / 观察切片给了几条 /
 *   独角戏漏没漏设定 / 篇幅落到哪档 / 遮蔽层盖了几个秘密 / 注入增量的重复率。
 *
 *   本锁钉六件事：
 *     ① 八块**逐个拔掉**都要点名自己的 engines/*.js 并说「接线缺口」；
 *     ② **七块同族、一块不同族**：七台的 stat() 不带 ok 但带 faults 分布；
 *        faults 必须按「码×次数」摊开，**不许求和成一个数**（求和会掩掉是哪个码在刷）；
 *     ③ 拒收两向：refused/blocked > 0 时念双值与 lastReason，没有就明说没有；
 *     ④ 零写：页面对 store 写面的调用一次都没有；
 *     ⑤ **本页必须有「此项已关闭」分支**（八台都有总开关）—— 这与 R320「余绪」页
 *        正好互为反例：那边八台无开关、刻意无此分支，照抄过来就是漏一整个分支；
 *     ⑥ 读取失败 / 读口无返回 / 功能加载不完整 / 被关掉 / 在场但空 五种形态**互不冒充**。
 *
 * ── 负控制为何两向 ──
 *   每条判据先断「原版为真」，再断「破坏后为假」；否则「判据通过」可能只是它什么都没看。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const PAGE_REL = 'ui/pages/player-surface-page.js';
const JOURNAL_REL = 'ui/journal.js';
const INDEX_REL = 'index.js';
const README_REL = 'README.md';
let PASS = 0, FAIL = 0;
function a(cond, msg) { if (cond) { PASS++; } else { FAIL++; console.log('  \u2717 ' + msg); } }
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
/** 八台假引擎（形状严格按真引擎写：七台 stat 不带 ok 且带 faults，injectDelta 另一族）。
 *  七台都有 getSettings()；injectDelta 的开关叫 settings()（真引擎就是这样，不容许想当然）。 */
function makeAll() {
  const noF = function () { return {}; };
  return {
    reasoningStrip: { calls: 0,
      getSettings: function () { return { enabled: true, maxChars: 400000 }; },
      stat: function () { return { calls: 9, had: 4, held: 2, chars: 1234, refused: 0, blocked: 0, lastReason: '', faults: noF() }; } },
    scopeTag: { calls: 0,
      getSettings: function () { return { enabled: true, tags: [], maxDepth: 8 }; },
      stat: function () { return { parsed: 7, spans: 12, plainChars: 900, bad: 1, refused: 0, blocked: 0, lastReason: '', faults: noF() }; } },
    prefilterGate: { calls: 0,
      getSettings: function () { return { enabled: true, roleplayCap: 6 }; },
      stat: function () { return { screened: 20, picked: 5, dropped: 15, truncated: 3, refused: 0, blocked: 0, lastReason: '', faults: noF() }; } },
    observeSlice: { calls: 0,
      getSettings: function () { return { enabled: true, maxCast: 32 }; },
      stat: function () { return { slices: 6, perceived: 4, coPresent: 5, refused: 0, blocked: 0, lastReason: '', faults: noF() }; } },
    soloVoice: { calls: 0,
      getSettings: function () { return { enabled: true, maxChars: 400 }; },
      stat: function () { return { briefs: 2, checked: 3, leaked: 1, overlong: 1, questions: 2, labelHeavy: 1, refused: 0, blocked: 0, lastReason: '', faults: noF() }; } },
    lengthPolicy: { calls: 0,
      getSettings: function () { return { enabled: true, minTarget: 100 }; },
      stat: function () { return { parsed: 8, hit: 5, unspecified: 2, belowMin: 1, badNumber: 1, refused: 0, blocked: 0, lastReason: '', faults: noF() }; } },
    redactLayer: { calls: 0,
      getSettings: function () { return { enabled: true, placeholder: '[REDACTED]' }; },
      stat: function () { return { calls: 11, secrets: 3, headers: 2, fallback: 1, depthCut: 1, cycles: 0, refused: 0, blocked: 0, lastReason: '', faults: noF() }; } },
    injectDelta: { calls: 0,
      settings: function () { return { enabled: true, maxRows: 24, minLen: 4 }; },
      stat: function () { return { measures: 4, lastAt: 1, lastDupRate: 0.25, lastSources: 3, off: 1 }; } }
  };
}
const CELLS = [
  ['reasoningStrip', 'engines/reasoning-strip.js', '思考段剥离'],
  ['scopeTag', 'engines/scope-tag.js', '范围标签'],
  ['prefilterGate', 'engines/prefilter-gate.js', '前置筛选'],
  ['observeSlice', 'engines/observe-slice.js', '观察切片'],
  ['soloVoice', 'engines/solo-voice.js', '独角戏'],
  ['lengthPolicy', 'engines/length-policy.js', '篇幅策略'],
  ['redactLayer', 'engines/redact-layer.js', '遮蔽层'],
  ['injectDelta', 'engines/inject-delta.js', '注入增量']
];
/** 取某一块自己那一段 HTML（判据不得从墅外的块里拿证词）。 */
function segOf(html, title) {
  const i = html.indexOf('<h3>' + title + '</h3>');
  if (i < 0) return '';
  const j = html.indexOf('<section>', i + 1);
  return j < 0 ? html.slice(i) : html.slice(i, j);
}
function render(code, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  const all = 'all' in o ? o.all : makeAll();
  if (all) Object.keys(all).forEach(function (k) { WA[k] = all[k]; });
  const calls = { n: 0 };
  WA.store = { get: function () { return {}; }, transact: function () { calls.n += 1; throw new Error('\u9875\u9762\u4e0d\u8be5\u5199 store'); } };
  const html = WA.playerSurfacePage.page({}, o.ctx || makeCtx());
  return { WA: WA, html: html, transactCalls: calls.n };
}
/** 可复用判据（N 组两向复用） */
function critNamesAllWhenAbsent(code) {
  try {
    const r = render(code, { all: null });
    return CELLS.every(function (c) { return r.html.indexOf(c[1]) >= 0; }) && /\u8fd9\u9879\u529f\u80fd\u6682\u4e0d\u53ef\u7528/.test(r.html)
      && CELLS.every(function (c) { return r.html.indexOf(c[2]) >= 0; });
  } catch (e) { return false; }
}
function critFaultsSpread(code) {
  try {
    const all = makeAll();
    all.reasoningStrip.stat = function () { return { calls: 5, had: 2, held: 1, chars: 40, refused: 0, blocked: 0, lastReason: '', faults: { 'no-close': 2, 'bad-tag': 3 } }; };
    const r = render(code, { all: all });
    return /no-close\u00d72/.test(r.html) && /bad-tag\u00d73/.test(r.html) && !/\u6545\u969c\u7801\uff1a5/.test(r.html);
  } catch (e) { return false; }
}
function critRefusedBothWays(code) {
  try {
    const all = makeAll();
    all.reasoningStrip.stat = function () { return { calls: 3, had: 1, held: 1, chars: 9, refused: 2, blocked: 3, lastReason: 'no-tag-close', faults: {} }; };
    const r1 = render(code, { all: all });
    const r2 = render(code, {});
    return /\u62d2\u6536\u8fc7 2 \u6b21/.test(r1.html) && /\u6321\u4e0b 3 \u6b21/.test(r1.html) && /no-tag-close/.test(r1.html)
      && /\u8fd9\u4e00\u5c40\u8fd8\u6ca1\u62d2\u6536\u8fc7/.test(r2.html);
  } catch (e) { return false; }
}
function critEscActuallyUsed(code) {
  try {
    const all = makeAll();
    all.scopeTag.stat = function () { return { parsed: 1, spans: 1, plainChars: 1, bad: 0, refused: 0, blocked: 0, lastReason: '', faults: { '<img src=x>': 1 } }; };
    const r = render(code, { all: all });
    return /&lt;img src=x&gt;/.test(r.html) && r.html.indexOf('<img src=x>') < 0;
  } catch (e) { return false; }
}
function critSwitchHonoured(code) {
  try {
    const all = makeAll();
    all.redactLayer.getSettings = function () { return { enabled: false }; };
    const r = render(code, { all: all });
    return /\u6b64\u9879\u5df2\u5173\u95ed/.test(r.html) && !/\u76d6\u4f4f\u7684\u79d8\u5bc6 3/.test(r.html);
  } catch (e) { return false; }
}
function critDeltaSwitch(code) {
  try {
    const all = makeAll();
    all.injectDelta.settings = function () { return { enabled: false }; };
    const r = render(code, { all: all });
    return /\u6b64\u9879\u5df2\u5173\u95ed/.test(r.html) && !/\u91cf\u8fc7 4/.test(r.html);
  } catch (e) { return false; }
}
// ===== A 接线面 =====
console.log('A 接线面');
{
  const idx = read(INDEX_REL);
  const posPage = idx.indexOf("'ui/pages/player-surface-page.js'");
  const posJournal = idx.indexOf("'ui/journal.js'");
  a(posPage > 0, 'A1 页面在 index.js 的 LOAD 里');
  a(posPage > 0 && posJournal > 0 && posPage < posJournal, 'A2 页面排在 ui/journal.js 之前');
  const jr = read(JOURNAL_REL);
  a(/\{ id: 'surface', label: '\u6587\u9762' \}/.test(jr), 'A3 TABS 里有「文面」页签');
  a(/'world', 'works', 'civic', 'ledger', 'aftermath', 'surface', 'bearing', 'housekeep', 'origin', 'gatekeep', 'readfeel', 'rehearse', 'stitch', 'settings'\]/.test(jr), 'A4 enums.tab 里落在余绪与设置之间（闭合集合，漏了归一回 now 且零报错）');
  a(/surface: pageSurface/.test(jr), 'A5 PAGES 表里 surface -> pageSurface');
  a(/function pageSurface\s*\(/.test(jr), 'A6 pageSurface 函数在位');
  a(/surface: '<path/.test(jr), 'A7 IC 表有 surface 图标（缺 key 会渲染 undefined）');
  a(/WA\.playerSurfacePage\.page\(s, JCTX\)/.test(jr), 'A8 pageSurface 用字面形态真调页面');
  const rd = read(README_REL);
  const tabsIdx = jr.indexOf('const TABS');
  const labels = (jr.slice(tabsIdx, jr.indexOf('];', tabsIdx)).match(/label: '([^']+)'/g) || [])
    .map(function (x) { return x.replace(/label: '/, '').replace(/'$/, ''); });
  a(labels.length === 24 && rd.indexOf(labels.join(' / ')) >= 0,
    'A9 README 页名与 TABS 逐字逐序（实 ' + labels.length + ' 个：' + labels.join('/') + '）');
  const copies = [
    ['tests/run.js', /'playerSurfacePage'/],
    ['tests/export-contract.js', /'playerSurfacePage'/],
    ['tests/module-cycle-gate.js', /playerSurfacePage: /],
    ['engines/tool-diag-tables.js', /'ui\/pages\/player-surface-page\.js': 'playerSurfacePage'/]
  ];
  copies.forEach(function (c) {
    a(c[1].test(read(c[0])), 'A10 副本登记在位：' + c[0]);
  });
}
// ===== B 渲染面 =====
console.log('B 渲染面');
{
  const code = read(PAGE_REL);
  const r = render(code, {});
  a(CELLS.length === 8, 'B1 八块清单长度 = 8（实 ' + CELLS.length + '）');
  CELLS.forEach(function (c, i) {
    a(r.html.indexOf(c[2]) >= 0, 'B' + (i + 2) + ' 块渲染：' + c[2]);
  });
  a(/\u8fc7\u624b 9/.test(r.html) && /\u6263\u4f4f\u672a\u95ed\u5408\u7684 2/.test(r.html), 'B10 思考段：过手与扣住未闭合分开念');
  a(/\u89e3\u51fa\u7684\u6bb5 12/.test(r.html) && /\u6807\u7b7e\u4e0d\u6210\u5bf9\u7684 1/.test(r.html), 'B11 范围标签：段数与不成对分开念');
  a(/\u7b5b\u8fc7 20/.test(r.html) && /\u6321\u4e0b\u7684 15/.test(r.html), 'B12 前置筛选：筛过与挡下分开念');
  a(/\u771f\u770b\u5230\u7684 4/.test(r.html) && /\u540c\u573a\u7684 5/.test(r.html), 'B13 观察切片：真看到与同场分开念');
  a(/\u6f0f\u4e86\u8bbe\u5b9a\u7684 1/.test(r.html) && /\u63d0\u95ee\u8fc7\u591a 2/.test(r.html), 'B14 独角戏：漏设定与提问过多都上屏');
  a(/\u843d\u5230\u6863\u4e0a\u7684 5/.test(r.html) && /\u4f4e\u4e8e\u4e0b\u9650\u7684 1/.test(r.html), 'B15 篇幅：落档与低于下限分开念');
  a(/\u76d6\u4f4f\u7684\u79d8\u5bc6 3/.test(r.html) && /\u5faa\u73af\u5f15\u7528 0/.test(r.html), 'B16 遮蔽层：盖住的秘密与循环引用都上屏（0 也念）');
  a(/\u91cf\u8fc7 4/.test(r.html) && /\u6700\u8fd1\u4e00\u6b21\u91cd\u590d\u7387 0.25/.test(r.html), 'B17 注入增量：量过与重复率上屏（不同族单独一块）');
  a(/\u8fd9\u4e00\u5c40\u8fd8\u6ca1\u62d2\u6536\u8fc7/.test(r.html), 'B18 默认不拒收时明说没拒收过（不默绿也不默红）');
  a(/\u8fd8\u6ca1\u8bb0\u8fc7\u6545\u969c\u7801/.test(r.html), 'B19 默认无故障码时明说还没记过（空分布也是证词）');
}
// ===== C 缺口面 =====
console.log('C 缺口面');
{
  const code = read(PAGE_REL);
  CELLS.forEach(function (c, i) {
    const all = makeAll();
    delete all[c[0]];
    const r = render(code, { all: all });
    a(r.html.indexOf(c[1]) >= 0 && /\u8fd9\u9879\u529f\u80fd\u6682\u4e0d\u53ef\u7528/.test(r.html),
      'C' + (i + 1) + ' 拔掉 ' + c[0] + ' \u21d2 点名 ' + c[1] + ' 且说这项功能暂不可用');
  });
  const r0 = render(code, { all: null });
  a(!/\u8fd9\u4e00\u5c40\u8fd8\u6ca1\u62d2\u6536\u8fc7/.test(r0.html) && !/\u8fd8\u6ca1\u8bb0\u8fc7\u6545\u969c\u7801/.test(r0.html),
    'C9 八块全缺席时一句「还没拒收过」/「还没记过故障码」都不许出现（那是跑过的证词）');
  const thr = makeAll();
  thr.soloVoice.stat = function () { throw new Error('boom-solo'); };
  const r1 = render(code, { all: thr });
  a(/boom-solo/.test(r1.html) && /\u8bfb\u53d6\u5931\u8d25/.test(r1.html), 'C10 stat 抛错 \u21d2 念错误文本且明说读取失败');
  const raw = makeAll();
  raw.observeSlice.stat = function () { return null; };
  const r2 = render(code, { all: raw });
  a(r2.html.includes('暂时无法读取这项记录'), 'C11 stat 返回 null 时提示未读到内容');
  const part = makeAll();
  part.lengthPolicy = { getSettings: function () { return { enabled: true }; } };
  const r3 = render(code, { all: part });
  a(/\u529f\u80fd\u52a0\u8f7d\u4e0d\u5b8c\u6574/.test(r3.html) && /stat/.test(r3.html), 'C12 命名空间在但缺 stat \u21d2 说「功能加载不完整」并点名方法');
  const off = makeAll();
  off.prefilterGate.getSettings = function () { return { enabled: false }; };
  const r4 = render(code, { all: off });
  const seg13 = segOf(r4.html, '前置筛选');
  a(/\u6b64\u9879\u5df2\u5173\u95ed/.test(seg13) && !/\u8fd9\u4e00\u5c40\u8fd8\u6ca1\u62d2\u6536\u8fc7/.test(seg13),
    'C13 被关掉 ⇒ 该块只说「此项已关闭」，不当成跑过（不说「没拒收过」）');
  const off2 = makeAll();
  off2.injectDelta.settings = function () { return { enabled: false }; };
  const r5 = render(code, { all: off2 });
  a(/\u6b64\u9879\u5df2\u5173\u95ed/.test(r5.html) && !/\u91cf\u8fc7 4/.test(r5.html),
    'C14 注入增量也有开关（settings() 而非 getSettings()）\u21d2 同样说此项已关闭');
  const emp = makeAll();
  emp.redactLayer.stat = function () { return { calls: 0, secrets: 0, headers: 0, fallback: 0, depthCut: 0, cycles: 0, refused: 0, blocked: 0, lastReason: '', faults: {} }; };
  const r6 = render(code, { all: emp });
  a(/\u8fc7\u624b 0/.test(r6.html) && r6.html.indexOf('engines/redact-layer.js') < 0,
    'C15 在场但空 \u21d2 只念 0，不点名文件（空态与缺席不同形）');
}
// ===== D 零写面 =====
console.log('D 零写面');
{
  const code = read(PAGE_REL);
  const calls = render(code, {}).transactCalls;
  a(calls === 0, 'D1 page() 期间对 store.transact 的调用一次都没有（实 ' + calls + ' 次）');
  a(!/store\.transact/.test(code) && !/\.set\s*\(/.test(code), 'D2 页面源码里没有 transact / set 写口');
  a(!/createElement|appendChild|addEventListener/.test(code), 'D3 页面不建 DOM、不挂事件（零控件）');
  const n = (code.match(/if \(set && set\.enabled === false\)/g) || []).length;
  a(n === 8, 'D4 八块每块都有「此项已关闭」分支（真分支 ' + n + ' 处；八台都有总开关，漏一就是漏一整个分支）');
}
// ===== E 注入面 =====
console.log('E 注入面');
{
  const WA = loadPage(read(PAGE_REL));
  const html = WA.playerSurfacePage.page({}, {});
  a(/\u9875\u9762\u672a\u80fd\u52a0\u8f7d/.test(html), 'E1 ctx 缺 esc/sec/empty \u21d2 可见降级行');
  a(html.indexOf('\u601d\u8003\u6bb5\u5265\u79bb') < 0, 'E2 降级时不半渲染（一块都不出）');
  a(WA.playerSurfacePage.VERSION === '2.636.0', 'E3 页面自述版本 = 2.636.0');
  a(Array.isArray(WA.playerSurfacePage.IDS) && WA.playerSurfacePage.IDS.length === 8
    && Array.isArray(WA.playerSurfacePage.FILES) && WA.playerSurfacePage.FILES.length === 8,
    'E4 IDS/FILES 各 8 项（判据面的锚点清单不是手写的第二真源）');
}
// ===== N 负控制（真源码破坏，两向） =====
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
  const b1 = brokenAll('\u8fd9\u9879\u529f\u80fd\u6682\u4e0d\u53ef\u7528', '\u7f3a\u4ef6', 8);
  a(critNamesAllWhenAbsent(code) === true, 'N1a 原版：缺席时点名八台引擎 + 说这项功能暂不可用');
  a(critNamesAllWhenAbsent(b1) === false, 'N1b 破坏后：同款判据必须红');
  const b2 = broken("const parts = ks.sort().map(function (k) { return k + '\u00d7' + f[k]; });", "const parts = [String(ks.reduce(function (s, k) { return s + Number(f[k]); }, 0))];");
  a(critFaultsSpread(code) === true, 'N2a 原版：故障码按「码\u00d7次数」摊开，不求和');
  a(critFaultsSpread(b2) === false, 'N2b 破坏后：摊开判据必须红');
  const b3 = broken("if (!(n > 0) && !(b > 0)) return hint(ctx, '\u8fd9\u4e00\u5c40\u8fd8\u6ca1\u62d2\u6536\u8fc7\u3002');",
                     "if (false) return hint(ctx, 1);");
  a(critRefusedBothWays(code) === true, 'N3a 原版：拒收双值与没拒收过两向都对');
  a(critRefusedBothWays(b3) === false, 'N3b 破坏后：没拒收过那一向必须红');
  const b4 = broken('+ ctx.esc(t) +', '+ String(t) +');
  a(critEscActuallyUsed(code) === true, 'N4a 原版：故障码真的过 esc');
  a(critEscActuallyUsed(b4) === false, 'N4b 破坏后：转义判据必须红（注入口真的会被咬住）');
  const b5 = brokenAll('if (set && set.enabled === false)', 'if (false && set && set.enabled === false)', 8);
  a(critSwitchHonoured(code) === true, 'N5a 原版：总开关关掉时说此项已关闭');
  a(critSwitchHonoured(b5) === false, 'N5b 破坏后：七块开关判据必须红');
  const b6 = broken("if (set && set.enabled === false) return paint(ctx, cf.title, hint(ctx, '\u6b64\u9879\u5df2\u5173\u95ed\uff08settings().enabled === false\uff09\uff1b\u5173\u6389\u4e86\uff0c\u4e0d\u662f\u6ca1\u8dd1\u8fc7\u3002'));\n    let body = nums",
                     "let body = nums");
  a(critDeltaSwitch(code) === true, 'N6a 原版：注入增量的 settings() 开关也念此项已关闭');
  a(critDeltaSwitch(b6) === false, 'N6b 破坏后：注入增量那一块开关判据必须红');
  const b7 = broken("id: 'delta', ns: 'injectDelta'", "id: 'deltaX', ns: 'injectDelta'");
  const WA7 = loadPage(b7);
  a(WA7.playerSurfacePage.IDS.indexOf('delta') < 0, 'N7 改块 id \u21d2 IDS 立即跟变');
}
console.log('\nPLAYER-SURFACE-V2636: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' : 'pass（') + PASS + (FAIL ? '' : ' 项）'));
process.exitCode = FAIL ? 1 : 0;
