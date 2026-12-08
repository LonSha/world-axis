#!/usr/bin/env node
'use strict';
/**
 * tests/player-origin-v2639.js — R324 玩家「来路」专锁（v2.639.0）
 *
 * ── 它治什么 ──────────────────────────────────────────
 *   ui/pages/player-origin-page.js 把八台「时间沉下来的东西」引擎接到玩家手札：
 *   年岁 / 遗誓 / 自传顿悟 / 旧物 / 故事弧 / 时代思潮 / 研究收束 / 叙事推演。
 *
 *   本锁钉六件事：
 *     ① 八块**逐个拔掉**都要点名自己的 engines/*.js 并说「接线缺口」；
 *     ② 开关语义**分四层**：只有 researchClosure / narrativeDeduction 有 `getSettings()` 读口
 *        ⇒ 页面上「被关掉了」恰 2 处、`getSettings()` 恰 2 处、`.settings()` **一处都不许有**；
 *        legacyOath / autobiographyEpiphany / periodicalIdeology 虽有 DEF.enabled 但读口未导出
 *        ⇒ 页面不得为它们编开关行为（专锁 C12 两向钉）；
 *     ③ 拒收字段三套名字：refused（遗誓/顿悟/思潮）/ rejected（故事弧/研究）/ badInput（年岁/故事弧）
 *        ⇒ 逐块按真字段写，谁有念谁、谁没有不许编，且**不合并**；
 *     ④ faults 只有研究收束一台有 ⇒ 按「码 × 次数」摊开，不求和；
 *     ⑤ 零写：不碰 advance / bindLegacyOath / open / close / verifyPrereq 这些写口；
 *     ⑥ 读取失败 / 读口无返回 / 功能加载不完整 / 在场但空 四形态**互不冒充**。
 *
 * ── 负控制为何两向 ──
 *   每条判据先断「原版为真」，再断「破坏后为假」；否则「判据通过」可能只是它什么都没看。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const PAGE_REL = 'ui/pages/player-origin-page.js';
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
/** 取 body：<h3> 自带数字，整段扫数字会把自己咬住（R323 踩过）。 */
function bodyOf(seg) { return seg.slice(seg.indexOf('</h3>') + 5); }
/** 八台假引擎：只有 researchClosure / narrativeDeduction 有 getSettings（其余无开关读口）。 */
function makeAll() {
  return {
    aging: { stat: function () { return { registered: 3, advanced: 5, yearsUp: 12, clamped: 1, badInput: 0 }; } },
    legacyOath: { stat: function () { return { oathsBound: 4, enforced: 2, sanctioned: 1, refused: 0, lastReason: '' }; } },
    autobiographyEpiphany: { stat: function () { return { epiphanies: 3, views: 6, refused: 0, lastReason: '' }; } },
    civilizationRelic: { stat: function () { return { discovered: 2, attempts: 5, failures: 3, breakthroughs: 2 }; } },
    arcSettle: { stat: function () { return { opened: 4, added: 9, closed: 3, rejected: 0, badInput: 0 }; } },
    periodicalIdeology: { stat: function () { return { articlesPublished: 7, tidesAssessed: 4, actionsTriggered: 2, refused: 0, lastReason: '' }; } },
    researchClosure: {
      getSettings: function () { return { enabled: true }; },
      stat: function () { return { verified: 6, passed: 4, rejected: 0, cluesSaved: 3, lastReason: '', faults: { 'no-prereq': 2, 'too-vague': 1 } }; }
    },
    narrativeDeduction: {
      getSettings: function () { return { enabled: true }; },
      stat: function () { return { evaluatedRounds: 11, dualTrackEnforced: 3, compensationsTriggered: 2, ruleClashesDetected: 1, spinOffGenerations: 4 }; }
    }
  };
}
const CELLS = [
  ['aging', 'engines/aging.js', '年岁'],
  ['legacyOath', 'engines/legacy-oath.js', '遗誓'],
  ['autobiographyEpiphany', 'engines/autobiography-epiphany.js', '自传顿悟'],
  ['civilizationRelic', 'engines/civilization-relic.js', '旧物'],
  ['arcSettle', 'engines/arc-settle.js', '故事弧'],
  ['periodicalIdeology', 'engines/periodical-ideology.js', '时代思潮'],
  ['researchClosure', 'engines/research-closure.js', '研究收束'],
  ['narrativeDeduction', 'engines/narrative-deduction.js', '叙事推演']
];
function render(code, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  const all = 'all' in o ? o.all : makeAll();
  if (all) Object.keys(all).forEach(function (k) { WA[k] = all[k]; });
  const calls = { n: 0 };
  WA.store = { get: function () { return {}; }, transact: function () { calls.n += 1; throw new Error('页面不该写 store'); } };
  const html = WA.playerOriginPage.page({}, o.ctx || makeCtx());
  return { WA: WA, html: html, transactCalls: calls.n };
}
function critNamesAllWhenAbsent(code) {
  try {
    const r = render(code, { all: null });
    return CELLS.every(function (c) { return r.html.indexOf(c[1]) >= 0; }) && /这项功能暂不可用/.test(r.html)
      && CELLS.every(function (c) { return r.html.indexOf(c[2]) >= 0; });
  } catch (e) { return false; }
}
/** 开关只在两块：关掉 researchClosure 只影响自己，narrativeDeduction 照常念账；反之亦然。 */
function critOffOnlyTwo(code) {
  try {
    const a1 = makeAll();
    a1.researchClosure.getSettings = function () { return { enabled: false }; };
    const r1 = render(code, { all: a1 });
    const ok1 = /被关掉了/.test(bodyOf(segOf(r1.html, '研究收束')))
      && !/被关掉了/.test(r1.html.replace(bodyOf(segOf(r1.html, '研究收束')), ''))
      && /评过轮次 11/.test(segOf(r1.html, '叙事推演'));
    const a2 = makeAll();
    a2.narrativeDeduction.getSettings = function () { return { enabled: false }; };
    const r2 = render(code, { all: a2 });
    const ok2 = /被关掉了/.test(bodyOf(segOf(r2.html, '叙事推演')))
      && /验过 6/.test(segOf(r2.html, '研究收束'));
    return ok1 && ok2;
  } catch (e) { return false; }
}
/** refused 只在三块（遗誓/顿悟/思潮）；其余五块一块都不许念。 */
function critRefusedScoped(code) {
  try {
    const all = makeAll();
    all.legacyOath.stat = function () { return { oathsBound: 1, enforced: 0, sanctioned: 0, refused: 3, lastReason: 'unbound' }; };
    const r = render(code, { all: all });
    const hit = /拒收过 3 次/.test(segOf(r.html, '遗誓'));
    const leak = /拒收/.test(segOf(r.html, '年岁')) || /拒收/.test(segOf(r.html, '旧物')) || /拒收/.test(segOf(r.html, '故事弧'));
    const zero = render(code, {});
    const zeroOk = /这一局还没拒收过/.test(segOf(zero.html, '遗誓'));
    return hit && !leak && zeroOk;
  } catch (e) { return false; }
}
/** rejected 只在两块（故事弧/研究）；其余六块一块都不许念。 */
function critRejectedScoped(code) {
  try {
    const all = makeAll();
    all.arcSettle.stat = function () { return { opened: 1, added: 2, closed: 0, rejected: 4, badInput: 0 }; };
    const r = render(code, { all: all });
    const hit = /验不过 4 次/.test(segOf(r.html, '故事弧'));
    const leak = /验不过/.test(segOf(r.html, '年岁')) || /验不过/.test(segOf(r.html, '遗誓'));
    const zero = render(code, {});
    const zeroOk = /这一局还没有验不过的弧/.test(segOf(zero.html, '故事弧'));
    return hit && !leak && zeroOk;
  } catch (e) { return false; }
}
/** badInput 只在两块（年岁/故事弧）。 */
function critBadInputScoped(code) {
  try {
    const all = makeAll();
    all.aging.stat = function () { return { registered: 1, advanced: 0, yearsUp: 0, clamped: 0, badInput: 5 }; };
    const r = render(code, { all: all });
    const hit = /参数给错过 5 次/.test(segOf(r.html, '年岁'));
    const leak = /参数给错/.test(segOf(r.html, '旧物')) || /参数给错/.test(segOf(r.html, '研究收束'));
    const zero = render(code, {});
    const zeroOk = /还没有人给错过参数/.test(segOf(zero.html, '年岁'));
    return hit && !leak && zeroOk;
  } catch (e) { return false; }
}
function critFaultsSpread(code) {
  try {
    const r = render(code, {});
    const seg = segOf(r.html, '研究收束');
    return seg.indexOf('no-prereq × 2') >= 0 && seg.indexOf('too-vague × 1') >= 0 && seg.indexOf('× 3') < 0;
  } catch (e) { return false; }
}
function critEscActuallyUsed(code) {
  try {
    const all = makeAll();
    all.periodicalIdeology.stat = function () {
      return { articlesPublished: 1, tidesAssessed: 0, actionsTriggered: 0, refused: 1, lastReason: '<img src=x>' };
    };
    const r = render(code, { all: all });
    return /&lt;img src=x&gt;/.test(r.html) && r.html.indexOf('<img src=x>') < 0;
  } catch (e) { return false; }
}
// ===== A 接线面 =====
console.log('A 接线面');
{
  const idx = read(INDEX_REL);
  const posPage = idx.indexOf("'ui/pages/player-origin-page.js'");
  const posJournal = idx.indexOf("'ui/journal.js'");
  a(posPage > 0, 'A1 页面在 index.js 的 LOAD 里');
  a(posPage > 0 && posJournal > 0 && posPage < posJournal, 'A2 页面排在 ui/journal.js 之前');
  const jr = read(JOURNAL_REL);
  a(/\{ id: 'origin', label: '来路' \}/.test(jr), 'A3 TABS 里有「来路」页签');
  a(/'bearing', 'housekeep', 'origin', 'gatekeep', 'readfeel', 'rehearse', 'stitch', 'settings'\]/.test(jr), 'A4 enums.tab 里落在内务与设置之间（闭合集合，漏了归一回 now 且零报错）');
  a(/origin: pageOrigin/.test(jr), 'A5 PAGES 表里 origin -> pageOrigin');
  a(/function pageOrigin\s*\(/.test(jr), 'A6 pageOrigin 函数在位');
  a(/origin: '<path/.test(jr), 'A7 IC 表有 origin 图标（缺 key 会渲染 undefined）');
  a(/WA\.playerOriginPage\.page\(s, JCTX\)/.test(jr), 'A8 pageOrigin 用字面形态真调页面');
  const rd = read(README_REL);
  const tabsIdx = jr.indexOf('const TABS');
  const labels = (jr.slice(tabsIdx, jr.indexOf('];', tabsIdx)).match(/label: '([^']+)'/g) || [])
    .map(function (x) { return x.replace(/label: '/, '').replace(/'$/, ''); });
  a(labels.length === 24 && rd.indexOf(labels.join(' / ')) >= 0,
    'A9 README 页名与 TABS 逐字逐序（实 ' + labels.length + ' 个：' + labels.join('/') + '）');
  const copies = [
    ['tests/run.js', /'playerOriginPage'/],
    ['tests/export-contract.js', /'playerOriginPage'/],
    ['tests/module-cycle-gate.js', /playerOriginPage: /],
    ['engines/tool-diag-tables.js', /'ui\/pages\/player-origin-page\.js': 'playerOriginPage'/]
  ];
  copies.forEach(function (c) { a(c[1].test(read(c[0])), 'A10 副本登记在位：' + c[0]); });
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
  a(/长过岁 5/.test(r.html) && /岁了 12/.test(r.html), 'B10 年岁：长过岁与岁了分开念');
  a(/绑过 4/.test(r.html) && /行过罚 1/.test(r.html), 'B11 遗誓：绑过与行过罚分开念');
  a(/顿悟过 3/.test(r.html) && /翻过自传 6/.test(r.html), 'B12 自传：顿悟与翻过分开念');
  a(/扒出来 2/.test(r.html) && /仿成了 2/.test(r.html), 'B13 旧物：扒出来与仿成了分开念');
  a(/开过弧 4/.test(r.html) && /结过弧 3/.test(r.html), 'B14 故事弧：开过与结过分开念');
  a(/登过 7/.test(r.html) && /真的动了 2/.test(r.html), 'B15 思潮：登过与真的动了分开念');
  a(/验过 6/.test(r.html) && /存下线索 3/.test(r.html), 'B16 研究收束：验过与存下线索分开念');
  a(/评过轮次 11/.test(r.html) && /查出规则打架 1/.test(r.html), 'B17 叙事推演：轮次与规则打架分开念');
  a(critFaultsSpread(code) === true, 'B18 faults 按「码 × 次数」摊开（no-prereq × 2；too-vague × 1，不求和）');
  a(!/被关掉了/.test(r.html), 'B19 两块开关默认开着 ⇒ 页面上不出现「被关掉了」');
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
  thr.narrativeDeduction.stat = function () { throw new Error('boom-ded'); };
  const r1 = render(code, { all: thr });
  a(/boom-ded/.test(r1.html) && /读取失败/.test(r1.html), 'C10 stat 抛错 ⇒ 念错误文本且明说读取失败');
  const raw = makeAll();
  raw.civilizationRelic.stat = function () { return null; };
  const r2 = render(code, { all: raw });
  a(/暂时无法读取这项记录/.test(r2.html), 'C11 stat 返回 null ⇒ 说「暂时无法读取这项记录」而不是 0');
  const part = makeAll();
  part.legacyOath = {};
  const r3 = render(code, { all: part });
  a(/功能加载不完整/.test(r3.html) && /stat/.test(r3.html), 'C12 命名空间在但缺 stat ⇒ 说「功能加载不完整」并点名方法');
  const emp = makeAll();
  emp.aging.stat = function () { return { registered: 0, advanced: 0, yearsUp: 0, clamped: 0, badInput: 0 }; };
  const r4 = render(code, { all: emp });
  a(/登记过 0/.test(r4.html) && r4.html.indexOf('engines/aging.js') < 0,
    'C13 在场但空 ⇒ 只念 0，不点名文件（空态与缺席不同形）');
  // 三台「有 enabled 语义但读口未导出」的块：不许出现开关行为（两向）
  const onlyOath = makeAll();
  onlyOath.legacyOath.getSettings = function () { return { enabled: false }; };
  const r5 = render(code, { all: onlyOath });
  a(!/被关掉了/.test(r5.html) && /绑过 4/.test(segOf(r5.html, '遗誓')),
    'C14 给遗誓硬塞一个 getSettings ⇒ 页面照样念账（它本就没有开关这一面，不得为它编分支）');
}
// ===== D 零写面 =====
console.log('D 零写面');
{
  const code = read(PAGE_REL);
  const calls = render(code, {}).transactCalls;
  a(calls === 0, 'D1 page() 期间对 store.transact 的调用一次都没有（实 ' + calls + ' 次）');
  a(!/store\.transact/.test(code), 'D2 页面源码里没有 store.transact');
  a(!/\.(advance|register|bindLegacyOath|enforceInheritedDebt|triggerEpiphany|discoverRelic|reverseEngineer|open|add|close|publishIdeologyArticle|assessSocialTide|verifyPrereq|evaluateReadiness)\s*\(/.test(code),
    'D3 页面不调任何写口（advance / bindLegacyOath / open / close / verifyPrereq 等）');
  a(!/createElement|appendChild|addEventListener/.test(code), 'D4 页面不建 DOM、不挂事件（零控件）');
  const gs = (code.match(/WA\.\w+\.getSettings\(\)/g) || []).length;
  const st = (code.match(/\.settings\(\)/g) || []).length;
  a(gs === 2 && st === 0, 'D5 只有两块有开关这一面 ⇒ getSettings() 恰 2 处、settings() 0 处（实 ' + gs + '/' + st + '）');
  const off = (code.match(/set\.enabled === false/g) || []).length;
  a(off === 2, 'D6 「被关掉了」分支恰 2 处（实 ' + off + '）—— 与「文面」8 处、「场面」0 处都不同');
}
// ===== E 注入面 =====
console.log('E 注入面');
{
  const WA = loadPage(read(PAGE_REL));
  const html = WA.playerOriginPage.page({}, {});
  a(/页面未能加载/.test(html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行');
  a(html.indexOf('年岁') < 0, 'E2 降级时不半渲染（一块都不出）');
  a(WA.playerOriginPage.VERSION === '2.639.0', 'E3 页面自述版本 = 2.639.0');
  a(Array.isArray(WA.playerOriginPage.IDS) && WA.playerOriginPage.IDS.length === 8
    && Array.isArray(WA.playerOriginPage.FILES) && WA.playerOriginPage.FILES.length === 8,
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
  const b2 = brokenAll('if (set && set.enabled === false)', 'if (false && set && set.enabled === false)', 2);
  a(critOffOnlyTwo(code) === true, 'N2a 原版：开关只在两块，各关各的互不串');
  a(critOffOnlyTwo(b2) === false, 'N2b 破坏后：开关判据必须红（破坏打在行为上）');
  const b3 = broken("if (!(n > 0)) return hint(ctx, '这一局还没拒收过。');", 'if (false) return hint(ctx, 1);');
  a(critRefusedScoped(code) === true, 'N3a 原版：refused 只在三块里念');
  a(critRefusedScoped(b3) === false, 'N3b 破坏后：refused 判据必须红');
  const b4 = broken("ks.map(function (k) { return k + ' × ' + nz(f[k]); }).join('；')",
    'String(ks.reduce(function (t, k) { return t + (Number(f[k]) || 0); }, 0))');
  a(critFaultsSpread(code) === true, 'N4a 原版：faults 按码摊开');
  a(critFaultsSpread(b4) === false, 'N4b 破坏后：摊开改求和 ⇒ 判据必须红');
  const b5 = broken('+ ctx.esc(t) +', '+ String(t) +');
  a(critEscActuallyUsed(code) === true, 'N5a 原版：拒收理由真的过 esc');
  a(critEscActuallyUsed(b5) === false, 'N5b 破坏后：转义判据必须红');
  const b6 = broken("if (!(n > 0)) return hint(ctx, '还没有人给错过参数。');", 'if (false) return hint(ctx, 1);');
  a(critBadInputScoped(code) === true, 'N6a 原版：badInput 只在两块里念');
  a(critBadInputScoped(b6) === false, 'N6b 破坏后：badInput 判据必须红');
  const b7 = broken("id: 'aging', ns: 'aging'", "id: 'agingX', ns: 'aging'");
  const WA7 = loadPage(b7);
  a(WA7.playerOriginPage.IDS.indexOf('aging') < 0, 'N7 改块 id ⇒ IDS 立即跟变（清单不是手写第二真源）');
}
console.log('\nPLAYER-ORIGIN-V2639: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' : 'pass（') + PASS + (FAIL ? '' : ' 项）'));
process.exitCode = FAIL ? 1 : 0;
