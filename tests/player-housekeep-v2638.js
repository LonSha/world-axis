#!/usr/bin/env node
'use strict';
/**
 * tests/player-housekeep-v2638.js — R323 玩家「内务」专锁（v2.638.0）
 *
 * ── 它治什么 ──────────────────────────────────────────
 *   ui/pages/player-housekeep-page.js 把八台「房子里的卫生」引擎接到玩家手札：
 *   深度清扫 / 旧消息收纳 / 社群便签 / 选项板 / 折叠时机 / 延迟令牌 / 梦的标记 / 临时条目。
 *
 *   本锁钉六件事：
 *     ① 八块**逐个拔掉**都要点名自己的 engines/*.js 并说「接线缺口」；
 *     ② 八台**都有总开关** ⇒ 「被关掉了」分支必须有，且**恰 8 处**（少一处就是漏一整个分支）；
 *     ③ 开关读口**分两种形态**：四台 getSettings()、四台 settings() ⇒ 各恰 4 处字面调用，
 *        多一处少一处都红（与「场面」页正相反：那一页一个都不许有）；
 *     ④ faults 只有四块有 ⇒ 必须按「码 × 次数」摊开，**不求和**（求和会掩掉是哪个码在刷）；
 *     ⑤ 零写：不碰 apply / scan / mount / scrub / push / clear 这些写口，不建 DOM；
 *     ⑥ 读取失败 / 读口无返回 / 功能加载不完整 / 在场但空 四形态**互不冒充**。
 *
 * ── 负控制为何两向 ──
 *   每条判据先断「原版为真」，再断「破坏后为假」；否则「判据通过」可能只是它什么都没看。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const PAGE_REL = 'ui/pages/player-housekeep-page.js';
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
/** 取某一块自己那一段 HTML（判据不得从别的块里拿证词）。 */
function segOf(html, title) {
  const i = html.indexOf('<h3>' + title + '</h3>');
  if (i < 0) return '';
  const j = html.indexOf('<section>', i + 1);
  return j < 0 ? html.slice(i) : html.slice(i, j);
}
/** 八台假引擎（形状严格按真引擎写：四台 getSettings / 四台 settings；八台都有 enabled）。 */
function makeAll() {
  return {
    deepClean: {
      getSettings: function () { return { enabled: true }; },
      stat: function () { return { frozen: 1, scanned: 2, prepared: 3, reviewed: 4, applied: 5, refused: 0, blocked: 2, lastReason: '', faults: { 'too-long': 2, 'no-target': 3 } }; }
    },
    autoHide: {
      getSettings: function () { return { enabled: true }; },
      stat: function () { return { planned: 6, hidden: 5, revoked: 1, evicted: 2, refused: 0, blocked: 1, lastReason: '', faults: {} }; }
    },
    communityNote: {
      getSettings: function () { return { enabled: true }; },
      stat: function () { return { pushed: 4, delivered: 4, acked: 3, covered: 1, evicted: 0, refused: 0, blocked: 0, lastReason: '', faults: {} }; }
    },
    choiceBoard: {
      getSettings: function () { return { enabled: true }; },
      stat: function () { return { mounts: 7, unmounts: 6, clicks: 12, confirms: 5, chosen: 4, applied: 4, rejects: 0, lastReason: '', lastAt: 0, faults: {} }; }
    },
    compactTiming: {
      settings: function () { return { enabled: true }; },
      stat: function () { return { plans: 9, folds: 3, holds: 2, nones: 4, bad: 0, lastReason: '' }; }
    },
    deferToken: {
      settings: function () { return { enabled: true }; },
      stat: function () { return { scheduled: 8, fired: 6, stale: 1, cancelled: 1, threw: 0, refused: 0, serialed: 3, lastReason: '', lastKey: '' }; }
    },
    dreamSettle: {
      settings: function () { return { enabled: true }; },
      stat: function () { return { screened: 5, tooShort: 2, templateOnly: 1, passed: 2, stamped: 2, badType: 0 }; }
    },
    ephemeralScrub: {
      settings: function () { return { enabled: true }; },
      stat: function () { return { registered: 6, scrubs: 4, removedTotal: 120, missingTotal: 2, overMatchTotal: 1, evicted: 1, badType: 0 }; }
    }
  };
}
const CELLS = [
  ['deepClean', 'engines/deep-clean.js', '深度清扫'],
  ['autoHide', 'engines/auto-hide.js', '旧消息收纳'],
  ['communityNote', 'engines/community-note.js', '社群便签'],
  ['choiceBoard', 'engines/choice-board.js', '选项板'],
  ['compactTiming', 'engines/compact-timing.js', '折叠时机'],
  ['deferToken', 'engines/defer-token.js', '延迟令牌'],
  ['dreamSettle', 'engines/dream-settle.js', '梦的标记'],
  ['ephemeralScrub', 'engines/ephemeral-scrub.js', '临时条目']
];
function render(code, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  const all = 'all' in o ? o.all : makeAll();
  if (all) Object.keys(all).forEach(function (k) { WA[k] = all[k]; });
  const calls = { n: 0 };
  WA.store = { get: function () { return {}; }, transact: function () { calls.n += 1; throw new Error('页面不该写 store'); } };
  const html = WA.playerHousekeepPage.page({}, o.ctx || makeCtx());
  return { WA: WA, html: html, transactCalls: calls.n };
}
function critNamesAllWhenAbsent(code) {
  try {
    const r = render(code, { all: null });
    return CELLS.every(function (c) { return r.html.indexOf(c[1]) >= 0; }) && /这项功能暂不可用/.test(r.html)
      && CELLS.every(function (c) { return r.html.indexOf(c[2]) >= 0; });
  } catch (e) { return false; }
}
/** 八台都有总开关：把任一台关掉，该块必须念「被关掉了」且**不念数字**（关着不等于没跑过）。 */
function critOffBranch(code) {
  try {
    let ok = true;
    CELLS.forEach(function (c, i) {
      const all = makeAll();
      const swName = i < 4 ? 'getSettings' : 'settings';
      all[c[0]][swName] = function () { return { enabled: false }; };
      const r = render(code, { all: all });
      const seg = segOf(r.html, c[2]);
      // 只判 body：<h3> 标签自带 '3'，整段扫数字会把自己咬住（本仓第七次同源坑）。
      const body = seg.slice(seg.indexOf('</h3>') + 5);
      if (!/被关掉了/.test(body)) ok = false;
      if (/[0-9]/.test(body.split('enabled = false').join(''))) ok = false;
    });
    return ok;
  } catch (e) { return false; }
}
/** 开关读口分两种形态：getSettings() 恰 4 处，settings() 恰 4 处（都必须是字面调用）。 */
function critSwMix(code) {
  try {
    const g = (code.match(/WA\.\w+\.getSettings\(\)/g) || []).length;
    const s = (code.match(/WA\.\w+\.settings\(\)/g) || []).length;
    return g === 4 && s === 4;
  } catch (e) { return false; }
}
/** faults 必须按「码 × 次数」摊开，不求和（求和会掩掉是哪个码在刷）。 */
function critFaultsSpread(code) {
  try {
    const r = render(code, {});
    const seg = segOf(r.html, '深度清扫');
    return seg.indexOf('too-long × 2') >= 0 && seg.indexOf('no-target × 3') >= 0 && seg.indexOf('× 5') < 0;
  } catch (e) { return false; }
}
function critEscActuallyUsed(code) {
  try {
    const all = makeAll();
    all.deferToken.stat = function () {
      return { scheduled: 1, fired: 0, stale: 0, cancelled: 0, threw: 0, refused: 1, serialed: 0, lastReason: '<img src=x>', lastKey: '' };
    };
    const r = render(code, { all: all });
    return /&lt;img src=x&gt;/.test(r.html) && r.html.indexOf('<img src=x>') < 0;
  } catch (e) { return false; }
}
// ===== A 接线面 =====
console.log('A 接线面');
{
  const idx = read(INDEX_REL);
  const posPage = idx.indexOf("'ui/pages/player-housekeep-page.js'");
  const posJournal = idx.indexOf("'ui/journal.js'");
  a(posPage > 0, 'A1 页面在 index.js 的 LOAD 里');
  a(posPage > 0 && posJournal > 0 && posPage < posJournal, 'A2 页面排在 ui/journal.js 之前');
  const jr = read(JOURNAL_REL);
  a(/\{ id: 'housekeep', label: '内务' \}/.test(jr), 'A3 TABS 里有「内务」页签');
  a(/'aftermath', 'surface', 'bearing', 'housekeep', 'origin', 'gatekeep', 'readfeel', 'rehearse', 'stitch', 'settings'\]/.test(jr), 'A4 enums.tab 里落在场面与设置之间（闭合集合，漏了归一回 now 且零报错）');
  a(/housekeep: pageHousekeep/.test(jr), 'A5 PAGES 表里 housekeep -> pageHousekeep');
  a(/function pageHousekeep\s*\(/.test(jr), 'A6 pageHousekeep 函数在位');
  a(/housekeep: '<path/.test(jr), 'A7 IC 表有 housekeep 图标（缺 key 会渲染 undefined）');
  a(/WA\.playerHousekeepPage\.page\(s, JCTX\)/.test(jr), 'A8 pageHousekeep 用字面形态真调页面');
  const rd = read(README_REL);
  const tabsIdx = jr.indexOf('const TABS');
  const labels = (jr.slice(tabsIdx, jr.indexOf('];', tabsIdx)).match(/label: '([^']+)'/g) || [])
    .map(function (x) { return x.replace(/label: '/, '').replace(/'$/, ''); });
  a(labels.length === 24 && rd.indexOf(labels.join(' / ')) >= 0,
    'A9 README 页名与 TABS 逐字逐序（实 ' + labels.length + ' 个：' + labels.join('/') + '）');
  const copies = [
    ['tests/run.js', /'playerHousekeepPage'/],
    ['tests/export-contract.js', /'playerHousekeepPage'/],
    ['tests/module-cycle-gate.js', /playerHousekeepPage: /],
    ['engines/tool-diag-tables.js', /'ui\/pages\/player-housekeep-page\.js': 'playerHousekeepPage'/]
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
  a(/冻结过 1/.test(r.html) && /扫过 2/.test(r.html), 'B10 深度清扫：冻结与扫过分开念');
  a(/藏过 5/.test(r.html) && /挤出去 2/.test(r.html), 'B11 旧消息：藏过与挤出去分开念');
  a(/贴过 4/.test(r.html) && /有人看过 3/.test(r.html), 'B12 便签：贴过与有人看过分开念');
  a(/点过 12/.test(r.html) && /选中 4/.test(r.html), 'B13 选项板：点过与选中分开念');
  a(/算过时机 9/.test(r.html) && /折过 3/.test(r.html), 'B14 折叠：算过时机与折过分开念');
  a(/排上 8/.test(r.html) && /真跑了 6/.test(r.html), 'B15 延迟令牌：排上与真跑了分开念');
  a(/筛过 5/.test(r.html) && /盖过印 2/.test(r.html), 'B16 梦标记：筛过与盖过印分开念');
  a(/扫过 4/.test(r.html) && /去掉的字数 120/.test(r.html), 'B17 临时条目：扫过与去掉的字数分开念');
  a(critFaultsSpread(code) === true, 'B18 faults 按「码 × 次数」摊开（too-long × 2；no-target × 3，不求和）');
  a(!/被关掉了/.test(r.html), 'B19 八台默认开着 ⇒ 页面上不出现「被关掉了」');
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
  thr.dreamSettle.stat = function () { throw new Error('boom-dream'); };
  const r1 = render(code, { all: thr });
  a(/boom-dream/.test(r1.html) && /读取失败/.test(r1.html), 'C10 stat 抛错 ⇒ 念错误文本且明说读取失败');
  const raw = makeAll();
  raw.ephemeralScrub.stat = function () { return null; };
  const r2 = render(code, { all: raw });
  a(/暂时无法读取这项记录/.test(r2.html), 'C11 stat 返回 null ⇒ 说「暂时无法读取这项记录」而不是 0');
  const part = makeAll();
  part.choiceBoard = {};
  const r3 = render(code, { all: part });
  a(/功能加载不完整/.test(r3.html) && /stat/.test(r3.html), 'C12 命名空间在但缺 stat ⇒ 说「功能加载不完整」并点名方法');
  const emp = makeAll();
  emp.dreamSettle.stat = function () { return { screened: 0, tooShort: 0, templateOnly: 0, passed: 0, stamped: 0, badType: 0 }; };
  const r4 = render(code, { all: emp });
  a(/筛过 0/.test(r4.html) && r4.html.indexOf('engines/dream-settle.js') < 0,
    'C13 在场但空 ⇒ 只念 0，不点名文件（空态与缺席不同形）');
  const one = makeAll();
  one.autoHide.getSettings = function () { return { enabled: false }; };
  const r5 = render(code, { all: one });
  a(/被关掉了/.test(segOf(r5.html, '旧消息收纳')) && !/被关掉了/.test(segOf(r5.html, '社群便签')),
    'C14 关掉一台 ⇒ 只有那一块念「被关掉了」（不得跳到别人的块里）');
  const one2 = makeAll();
  one2.compactTiming.settings = function () { return { enabled: false }; };
  const r6 = render(code, { all: one2 });
  a(/被关掉了/.test(segOf(r6.html, '折叠时机')) && /冻结过 1/.test(segOf(r6.html, '深度清扫')),
    'C15 关掉 settings() 那半 ⇒ 另一半（getSettings() 块）照常念账');
}
// ===== D 零写面 =====
console.log('D 零写面');
{
  const code = read(PAGE_REL);
  const calls = render(code, {}).transactCalls;
  a(calls === 0, 'D1 page() 期间对 store.transact 的调用一次都没有（实 ' + calls + ' 次）');
  a(!/store\.transact/.test(code), 'D2 页面源码里没有 store.transact');
  a(!/\.(apply|scan|prepare|review|freeze|digest|mount|unmount|choose|push|ack|mark|revoke|scrub|clear|register|stamp|schedule)\s*\(/.test(code),
    'D3 页面不调任何写口（apply / scan / mount / scrub / push / register 等）');
  a(!/createElement|appendChild|addEventListener/.test(code), 'D4 页面不建 DOM、不挂事件（零控件）');
  a(critSwMix(code) === true, 'D5 开关这一面分两种形态：getSettings() 恰 4 处、settings() 恰 4 处（照抄「场面」页的「一个都不许有」就是全页死码）');
}
// ===== E 注入面 =====
console.log('E 注入面');
{
  const WA = loadPage(read(PAGE_REL));
  const html = WA.playerHousekeepPage.page({}, {});
  a(/页面未能加载/.test(html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行');
  a(html.indexOf('深度清扫') < 0, 'E2 降级时不半渲染（一块都不出）');
  a(WA.playerHousekeepPage.VERSION === '2.638.0', 'E3 页面自述版本 = 2.638.0');
  a(Array.isArray(WA.playerHousekeepPage.IDS) && WA.playerHousekeepPage.IDS.length === 8
    && Array.isArray(WA.playerHousekeepPage.FILES) && WA.playerHousekeepPage.FILES.length === 8,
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
  const b2 = brokenAll('if (set && set.enabled === false)', 'if (false && set && set.enabled === false)', 8);
  a(critOffBranch(code) === true, 'N2a 原版：关掉哪台，哪块念「被关掉了」且不念数字');
  a(critOffBranch(b2) === false, 'N2b 破坏后：开关判据必须红（破坏打在行为上，不是改标签）');
  const b3 = broken("ks.map(function (k) { return k + ' × ' + nz(f[k]); }).join('；')",
    'String(ks.reduce(function (t, k) { return t + (Number(f[k]) || 0); }, 0))');
  a(critFaultsSpread(code) === true, 'N3a 原版：faults 按码摊开');
  a(critFaultsSpread(b3) === false, 'N3b 破坏后：摊开改成求和 ⇒ 判据必须红');
  const b4 = broken('+ ctx.esc(t) +', '+ String(t) +');
  a(critEscActuallyUsed(code) === true, 'N4a 原版：拒收理由真的过 esc');
  a(critEscActuallyUsed(b4) === false, 'N4b 破坏后：转义判据必须红');
  const b5 = broken("id: 'scrub', ns: 'ephemeralScrub'", "id: 'scrubX', ns: 'ephemeralScrub'");
  const WA5 = loadPage(b5);
  a(WA5.playerHousekeepPage.IDS.indexOf('scrub') < 0, 'N5 改块 id ⇒ IDS 立即跟变');
  const b6 = brokenAll('WA.', 'WA.', 8);
  a(b6.length === code.length, 'N6 恒等破坏（空操作）不会改变源码长度 —— 防止破坏面本身写错');
}
console.log('\nPLAYER-HOUSEKEEP-V2638: ' + (FAIL ? 'FAIL ' + FAIL + ' / ' : 'pass（') + PASS + (FAIL ? '' : ' 项）'));
process.exitCode = FAIL ? 1 : 0;
