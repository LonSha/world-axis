#!/usr/bin/env node
'use strict';
/**
 * tests/player-ledger-v2634.js — R319 玩家「底账」专锁（v2.634.0）
 *
 * ── 它治什么 ──────────────────────────────────────────
 *   ui/pages/player-ledger-page.js 把八条**宿主管道**的 stat() 读口接到玩家手札：
 *   历史批读 / 存档节流 / 历史戳记 / 模型回执 / 模型钉住 / 调用时间线 / 降级审计 / 来源提示。
 *   本锁钉五件事：
 *     ① 八块**逐个拔掉**都要点名自己的 engines/*.js 并说「接线缺口」；
 *     ② **被关掉 ≠ 没跑过**：enabled === false 时必须说「此项已关闭」；
 *     ③ 拒收：refused > 0 时念次数与 lastReason，没拒收过就明说没拒收过（两向）；
 *     ④ 零写：页面对 store 写面的调用一次都没有；
 *     ⑤ 读取失败 / 读口无返回 / 功能加载不完整 三种形态**不同形**（不互相冒充）。
 *
 * ── 负控制为何两向 ──
 *   每条判据先断「原版为真」，再断「破坏后为假」；否则「判据通过」可能只是它什么都没看。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const PAGE_REL = 'ui/pages/player-ledger-page.js';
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
/** 八台假日管道（形状严格按真引擎 stat() / getSettings() 写：stat 不带 ok）。 */
function makeAll() {
  return {
    historyBatch: { calls: 0, getSettings: function () { return { enabled: true, maxPlan: 64 }; },
      stat: function () { this.calls += 1; return { plans: 3, reads: 7, skippedSegs: 2, skippedLayers: 1, refused: 0, lastReason: '' }; } },
    saveThrottle: { calls: 0, getSettings: function () { return { enabled: true }; },
      stat: function () { this.calls += 1; return { dirty: 0, noted: 9, merged: 4, flushes: 5, flushedKeys: 9, trailingFlushes: 1, refused: 0, lastReason: '' }; } },
    historyProv: { calls: 0, getSettings: function () { return { enabled: true }; },
      stat: function () { this.calls += 1; return { stamps: 2, stamped: 6, verified: 5, drifted: 1, patched: 1, refused: 0, lastReason: '' }; } },
    modelReceipt: { calls: 0, getSettings: function () { return { enabled: true }; },
      stat: function () { this.calls += 1; return { rows: 4, records: 4, drifts: 0, respModelAbsent: 1, refused: 0, lastReason: '' }; } },
    modelPin: { calls: 0, getSettings: function () { return { enabled: true }; },
      stat: function () { this.calls += 1; return { pins: 2, unpins: 1, checks: 8, matches: 7, drifts: 1, incomparable: 0, refused: 0, lastReason: '' }; } },
    callTimeline: { calls: 0, getSettings: function () { return { enabled: true }; },
      stat: function () { this.calls += 1; return { rounds: 3, spans: 11, closed: 3, trimmed: 0, refused: 0, lastReason: '' }; } },
    degradeAudit: { calls: 0, getSettings: function () { return { enabled: true }; },
      stat: function () { this.calls += 1; return { baselines: 2, audits: 5, tpsDrops: 1, tokenDrops: 2, modelDrifts: 0, insufficient: 1, refused: 0, lastReason: '' }; } },
    sourceHints: { calls: 0, getSettings: function () { return { enabled: true }; },
      stat: function () { this.calls += 1; return { scans: 6, hits: 4, rendered: 3, refused: 0, lastReason: '' }; } }
  };
}
const CELLS = [
  ['historyBatch', 'engines/history-batch-read.js', '历史批读'],
  ['saveThrottle', 'engines/save-throttle.js', '存档节流'],
  ['historyProv', 'engines/history-provenance.js', '历史戳记'],
  ['modelReceipt', 'engines/model-receipt.js', '模型回执'],
  ['modelPin', 'engines/model-pin.js', '模型钉住'],
  ['callTimeline', 'engines/call-timeline.js', '调用时间线'],
  ['degradeAudit', 'engines/degrade-audit.js', '降级审计'],
  ['sourceHints', 'engines/source-hints.js', '来源提示']
];
function render(code, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  const all = 'all' in o ? o.all : makeAll();
  if (all) Object.keys(all).forEach(function (k) { WA[k] = all[k]; });
  const calls = { n: 0 };
  WA.store = { get: function () { return {}; }, transact: function () { calls.n += 1; throw new Error('页面不该写 store'); } };
  const html = WA.playerLedgerPage.page({}, o.ctx || makeCtx());
  return { WA: WA, html: html, transactCalls: calls.n };
}
/** 可复用判据（N 组两向复用） */
function critNamesAllWhenAbsent(code) {
  try {
    const r = render(code, { all: null });
    return CELLS.every(function (c) { return r.html.indexOf(c[1]) >= 0; }) && /这项功能暂不可用/.test(r.html)
      && CELLS.every(function (c) { return r.html.indexOf(c[2]) >= 0; });
  } catch (e) { return false; }
}
function critOffIsNotUnrun(code) {
  try {
    const all = makeAll();
    all.historyBatch.getSettings = function () { return { enabled: false }; };
    const r = render(code, { all: all });
    return /此项已关闭/.test(r.html) && !/在账的批读计划/.test(r.html);
  } catch (e) { return false; }
}
function critRefusedBothWays(code) {
  try {
    const all = makeAll();
    all.modelReceipt.stat = function () { return { rows: 1, records: 1, drifts: 0, respModelAbsent: 0, refused: 2, lastReason: 'no-receipt-key' }; };
    const r1 = render(code, { all: all });
    const r2 = render(code, {});
    return /拒收过 2 次/.test(r1.html) && /no-receipt-key/.test(r1.html)
      && /这一局还没拒收过/.test(r2.html);
  } catch (e) { return false; }
}
function critEscActuallyUsed(code) {
  try {
    const all = makeAll();
    all.modelReceipt.stat = function () { return { rows: 1, records: 1, drifts: 0, respModelAbsent: 0, refused: 1, lastReason: '<img src=x>' }; };
    const r = render(code, { all: all });
    return /&lt;img src=x&gt;/.test(r.html) && r.html.indexOf('<img src=x>') < 0;
  } catch (e) { return false; }
}
// ===== A 接线面 =====
console.log('A 接线面');
{
  const idx = read(INDEX_REL);
  const posPage = idx.indexOf("'ui/pages/player-ledger-page.js'");
  const posJournal = idx.indexOf("'ui/journal.js'");
  a(posPage > 0, 'A1 页面在 index.js 的 LOAD 里');
  a(posPage > 0 && posJournal > 0 && posPage < posJournal, 'A2 页面排在 ui/journal.js 之前');
  const jr = read(JOURNAL_REL);
  a(/\{ id: 'ledger', label: '底账' \}/.test(jr), 'A3 TABS 里有「底账」页签');
  a(/'world', 'works', 'civic', 'ledger', 'aftermath', 'surface', 'bearing', 'housekeep', 'origin', 'gatekeep', 'readfeel', 'rehearse', 'stitch', 'settings'\]/.test(jr), 'A4 enums.tab 里落在世道与设置之间（闭合集合，漏了归一回 now 且零报错；v2.644.0 起含铺陈）');
  a(/ledger: pageLedger/.test(jr), 'A5 PAGES 表里 ledger -> pageLedger');
  a(/function pageLedger\s*\(/.test(jr), 'A6 pageLedger 函数在位');
  a(/ledger: '<path/.test(jr), 'A7 IC 表有 ledger 图标（缺 key 会渲染 undefined）');
  a(/WA\.playerLedgerPage\.page\(s, JCTX\)/.test(jr), 'A8 pageLedger 用字面形态真调页面');
  const rd = read(README_REL);
  const tabsIdx = jr.indexOf('const TABS');
  const labels = (jr.slice(tabsIdx, jr.indexOf('];', tabsIdx)).match(/label: '([^']+)'/g) || [])
    .map(function (x) { return x.replace(/label: '/, '').replace(/'$/, ''); });
  a(labels.length === 24 && rd.indexOf(labels.join(' / ')) >= 0,
    'A9 README 页名与 TABS 逐字逐序（实 ' + labels.length + ' 个：' + labels.join('/') + '）');
  const copies = [
    ['tests/run.js', /'playerLedgerPage'/],
    ['tests/export-contract.js', /'playerLedgerPage'/],
    ['tests/module-cycle-gate.js', /playerLedgerPage: /],
    ['engines/tool-diag-tables.js', /'ui\/pages\/player-ledger-page\.js': 'playerLedgerPage'/]
  ];
  copies.forEach(function (c) {
    a(c[1].test(read(c[0])), 'A10 副本登记在位：' + c[0]);
  });
  a(/'playerLedgerPage'/.test(read('engines/tool-diag-tables.js')), 'A11 tool-diag 的 OPTIONAL_EXPORTS 也有 playerLedgerPage');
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
  a(/在账的批读计划 3/.test(r.html) && /真读过的段 7/.test(r.html), 'B10 历史批读把原数上屏');
  a(/记过的脏键 9/.test(r.html) && /真落盘次数 5/.test(r.html), 'B11 存档节流把合并/落盘分开念');
  a(/盖过的戳 6/.test(r.html) && /漂过的 1/.test(r.html), 'B12 历史戳记把盖过与漂过分念');
  a(/记下的回执 4/.test(r.html) && /没带模型名的 1/.test(r.html), 'B13 模型回执把缺名回执单列');
  a(/钉住过 2/.test(r.html) && /没法比的 0/.test(r.html), 'B14 模型钉住把 0 也如实念 0（不是省略）');
  a(/在账的轮次 3/.test(r.html) && /记的跨度 11/.test(r.html), 'B15 调用时间线把轮次与跨度分开');
  a(/基线 2/.test(r.html) && /样本不够的 1/.test(r.html), 'B16 降级审计把样本不足单列');
  a(/扫过 6/.test(r.html) && /上屏的 3/.test(r.html), 'B17 来源提示把扫/中/上屏三段念出来');
  a(/这一局还没拒收过/.test(r.html), 'B18 默认不拒收时明说没拒收过（不默绿也不默红）');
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
  a(!/还没拒收过/.test(r0.html), 'C9 八块全缺席时一句「还没拒收过」都不许出现（那是跑过的证词）');
  const off = makeAll();
  off.saveThrottle.getSettings = function () { return { enabled: false }; };
  const r1 = render(code, { all: off });
  a(/此项已关闭/.test(r1.html) && !/记过的脏键/.test(r1.html), 'C10 enabled=false ⇒ 说此项已关闭，且一个计数都不上屏');
  const thr = makeAll();
  thr.historyProv.stat = function () { throw new Error('boom-prov'); };
  const r2 = render(code, { all: thr });
  a(/boom-prov/.test(r2.html) && /不是没戳过/.test(r2.html), 'C11 stat 抛错 ⇒ 念错误文本且仍说「不是没戳过」');
  const raw = makeAll();
  raw.modelPin.stat = function () { return null; };
  const r3 = render(code, { all: raw });
  a(/这一面没有返回内容/.test(r3.html) && /不是没钉过/.test(r3.html), 'C12 stat 返回 null ⇒ 说「这一面没有返回内容」而不是 0');
  const part = makeAll();
  part.callTimeline = { getSettings: function () { return { enabled: true }; } };
  const r4 = render(code, { all: part });
  a(/功能加载不完整/.test(r4.html) && /stat/.test(r4.html), 'C13 命名空间在但缺 stat ⇒ 说「功能加载不完整」并点名方法');
}
// ===== D 零写面 =====
console.log('D 零写面');
{
  const code = read(PAGE_REL);
  const calls = render(code, {}).transactCalls;
  a(calls === 0, 'D1 page() 期间对 store.transact 的调用一次都没有（实 ' + calls + ' 次）');
  a(!/store\.transact/.test(code) && !/\.set\s*\(/.test(code), 'D2 页面源码里没有 transact / set 写口');
  a(!/createElement|appendChild|addEventListener/.test(code), 'D3 页面不建 DOM、不挂事件（零控件）');
}
// ===== E 注入面 =====
console.log('E 注入面');
{
  const WA = loadPage(read(PAGE_REL));
  const html = WA.playerLedgerPage.page({}, {});
  a(/页面未能加载/.test(html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行');
  a(html.indexOf('历史批读') < 0, 'E2 降级时不半渲染（一块都不出）');
  a(WA.playerLedgerPage.VERSION === '2.634.0', 'E3 页面自述版本 = 2.634.0');
  a(Array.isArray(WA.playerLedgerPage.IDS) && WA.playerLedgerPage.IDS.length === 8
    && Array.isArray(WA.playerLedgerPage.FILES) && WA.playerLedgerPage.FILES.length === 8,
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
  const b1 = brokenAll('这项功能暂不可用', '缺件', 8);
  a(critNamesAllWhenAbsent(code) === true, 'N1a 原版：缺席时点名八台引擎 + 说这项功能暂不可用');
  a(critNamesAllWhenAbsent(b1) === false, 'N1b 破坏后：同款判据必须红');
  const b2 = brokenAll('set.enabled === false', 'false', 8);
  a(critOffIsNotUnrun(code) === true, 'N2a 原版：被关掉就说此项已关闭');
  a(critOffIsNotUnrun(b2) === false, 'N2b 破坏后：被关掉的判据必须红');
  const b3 = broken("if (!(n > 0)) return hint(ctx, '这一局还没拒收过。');", 'if (false) return hint(ctx, 1);');
  a(critRefusedBothWays(code) === true, 'N3a 原版：拒收两向都对');
  a(critRefusedBothWays(b3) === false, 'N3b 破坏后：没拒收过那一向必须红');
  const b4 = broken('+ ctx.esc(t) +', '+ String(t) +');
  a(critEscActuallyUsed(code) === true, 'N4a 原版：lastReason 真的过 esc');
  a(critEscActuallyUsed(b4) === false, 'N4b 破坏后：转义判据必须红（注入口真的会被咬住）');
  const b5 = broken("id: 'hints', ns: 'sourceHints'", "id: 'hintsX', ns: 'sourceHints'");
  const WA5 = loadPage(b5);
  a(WA5.playerLedgerPage.IDS.indexOf('hints') < 0, 'N5 改块 id ⇒ IDS 立即跟变');
}
console.log('\nPLAYER-LEDGER-V2634: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' : 'pass（') + PASS + (FAIL ? '' : ' 项）'));
process.exitCode = FAIL ? 1 : 0;
