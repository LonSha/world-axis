#!/usr/bin/env node
'use strict';
/**
 * tests/player-todo-v2627.js — R312 玩家待办面专锁（v2.627.0）
 *
 * ── 它治什么（缺口的现场量法）────────────────────────────────────────
 *   `core/unified-pending.js` 把七台引擎的 `pending()` 聚合成一份三态读数
 *   （state / hands / skipped / faults / total / items）。它的设计纪律写在文件头
 *   第 6–20 行：三态可分辨、三张名单无论什么态都全量给出、缺席必须点名。
 *   但 `ui/` 下搜「待办」零命中 —— 消费者只有 `engines/pending-recon.js` 与
 *   `ui/panel.js` 的开发者按钮。玩家面一次都够不到。
 *   本锁钉住「新开的那一页真的把世界的决策队列摆对了」，以及**它没有假装能替玩家决策**。
 *
 * ── 本锁钉六组 ────────────────────────────────────────────────────
 *   A 接线面：页面在 index.js 的 LOAD 且排在 ui/journal.js 之前；TABS / enums.tab /
 *     PAGES / IC 四处都有 todo；README 页名与 TABS 逐字逐序；页面用标准别名形态
 *     （静态图看得见）；页面文件里**一个 data-wj 写控件都没有**。
 *   B 渲染面（真调 page()）：按源分组；组内按 urgency 排序；三态横幅各说各的话；
 *     hands / skipped / faults 三张名单分别出现在对应分区里；截断如实说。
 *   C 缺口面（最要紧的一组）：聚合器缺席 ⇒ 点名 core/unified-pending.js 且不得说
 *     「没有待办」；collect 抛错 ⇒ 错误原文可见；返回非对象 ⇒ 报「没有返回值」；
 *     fault 态 ⇒ 横幅说「读面坏了」而不是「世界没事」，且已读到的条目照列。
 *   D 零写面：page() 期间 store 被碰 0 次、collect 恰好调 1 次、HTML 里零写控件。
 *   E 注入面：ctx 缺 esc/sec/empty ⇒ 可见降级行，不抛 TypeError、不半渲染。
 *   F 边界面：集合外的 state / urgency / module 原样回显；items 含 null 不崩；
 *     **ENTRY 表里点名的每一个函数名必须在真引擎导出面上存在**（不编造入口）。
 *   N 负控制（真源码破坏 ⇒ 在同一份副本上重跑真判据）：
 *     N1 往 ENTRY 里塞一个不存在的函数 ⇒ F6 必须现形；
 *     N2 删掉聚合器缺席守卫 ⇒ C1 必须现形；
 *     N3 关掉 faults 分区 ⇒ B7 必须现形；
 *     N4 把 fault 横幅改成 empty 分支 ⇒ C4 必须现形。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
let PASS = 0, FAIL = 0;
const a = (ok, msg) => { if (ok) PASS++; else { FAIL += 1; console.log('  ✗ ' + msg); } };
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const PAGE_REL = 'ui/pages/player-todo-page.js';
const JOURNAL_REL = 'ui/journal.js';
const INDEX_REL = 'index.js';
const README_REL = 'README.md';
// 七个数据源 → 引擎文件（与 core/unified-pending.js 的 PROBES 同源）
const ENGINE_FILE = {
  storyChoice: 'engines/story-choice.js',
  commission: 'engines/commission.js',
  investigation: 'engines/investigation.js',
  aftermath: 'engines/aftermath.js',
  operations: 'engines/operations.js',
  farfield: 'engines/farfield.js',
  diplomacy: 'engines/diplomacy.js'
};
// ══════════════ 装载页面模块（最小 vm；不自带 DOM 依赖）══════════════
function loadPage(code) {
  const WA = {};
  const sandbox = {
    window: {},
    console: { log() {}, warn() {}, error() {} },
    Math: Math, JSON: JSON, Object: Object, Array: Array, String: String, Number: Number,
    Boolean: Boolean, isFinite: isFinite, isNaN: isNaN, Date: Date, RegExp: RegExp,
    Error: Error, TypeError: TypeError
  };
  sandbox.window.WorldAxis = WA;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(code, ctx, { filename: PAGE_REL, timeout: 5000 });
  return WA;
}
// ctx 与 ui/journal.js 注入的一致
function makeCtx() {
  const esc = s => String(s == null ? '' : s).replace(/[<>&"]/g, c =>
    c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : '"');
  return {
    esc: esc,
    sec: (t, inner, extra) => '<section><h3>' + esc(t) + (extra || '') + '</h3>' + inner + '</section>',
    empty: t => '<div class="wj-empty">' + esc(t) + '</div>'
  };
}
// ══════════════ 假待办中心（形状严格按 core/unified-pending.js 的 collect() 返回体）══════════════
function makePending(over) {
  const o = over || {};
  const calls = { collect: 0 };
  return {
    calls: calls,
    collect: function () {
      calls.collect += 1;
      if (o.throwing) throw new Error('boom-collect');
      if ('ret' in o) return o.ret;
      return {
        at: 1, state: 'ok',
        hands: ['storyChoice', 'commission', 'investigation'],
        skipped: [{ module: 'aftermath', reason: 'absent', detail: 'WA.aftermath 不存在' }],
        faults: [],
        total: 3, highCount: 1,
        items: [
          { id: 'sc:1', module: 'storyChoice', kind: 'choice', title: '岔路', summary: '往左还是往右', urgency: 'high' },
          { id: 'cm:1', module: 'commission', kind: 'contract', title: '送信', summary: '', urgency: 'medium' },
          { id: 'iv:1', module: 'investigation', kind: 'investigation', title: '血迹', summary: '待定案', urgency: 'medium' }
        ]
      };
    }
  };
}
function render(code, pending, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  if (pending) WA.unifiedPending = pending;
  // 七台引擎的**影子面**：只把 ENTRY 表点名的那几个函数摆上去，用来检验
  // 「指路块怎么念在场/缺席」。这里刻意**不去执行**引擎源码 —— 真锁 F7 直接读源码
  // 核导出面（静态核对），执行引擎则会连带装载 store/clock，把「零写面」搅浑。
  const ent = parseEntry(code) || {};
  Object.keys(ENGINE_FILE).forEach(function (ns) {
    if (o.absent && o.absent.indexOf(ns) >= 0) { WA[ns] = null; return; }
    const stub = {};
    (ent[ns] || []).forEach(function (fn) { stub[fn] = function () {}; });
    WA[ns] = stub;
  });
  if (o.noStore !== true) {
    WA.store = {
      get: function () { throw new Error('页面不该碰 store'); },
      transact: function () { throw new Error('页面不该写 store'); }
    };
  }
  return { WA: WA, html: WA.playerTodoPage.page({}, o.ctx || makeCtx()) };
}
// ══════════════ 判据（同时被 N 组复用）：真源码版应满足 ══════════════
// 从页面源码里抠出 ENTRY 表（本锁要拿它去核对真引擎导出面 —— 不编造入口）
function parseEntry(code) {
  const m = code.match(/const ENTRY = \{([\s\S]*?)\n  \};/);
  if (!m) return null;
  const out = {};
  m[1].split('\n').forEach(function (line) {
    const g = line.match(/^\s*(\w+):\s*\{[^}]*fns:\s*\[([^\]]*)\]/);
    if (!g) return;
    out[g[1]] = Array.from(g[2].matchAll(/'([^']+)'/g)).map(x => x[1]);
  });
  return out;
}
// 抠出某引擎的 `WA.<ns> = { ... }` 导出对象字面（花括号配对，跳过引号内的括号）
function exportBlock(src, ns) {
  const hit = new RegExp('WA\\.' + ns + '\\s*=\\s*\\{').exec(src);
  if (!hit) return null;
  const start = src.indexOf('{', hit.index);
  let depth = 0, q = '', i = start;
  for (; i < src.length; i++) {
    const c = src[i];
    if (q) { if (c === '\\') { i++; continue; } if (c === q) q = ''; continue; }
    if (c === "'" || c === '"' || c === '`') { q = c; continue; }
    if (c === '{') depth++;
    else if (c === '}') { depth--; if (depth === 0) return src.slice(start, i + 1); }
  }
  return null;
}
function fnInBlock(block, fn) {
  if (!block) return false;
  return new RegExp('(^|[{,\\s])' + fn + '\\s*:', 'm').test(block)
    || new RegExp('(^|[{,\\s])' + fn + '\\s*,', 'm').test(block);
}
function critNoFabricatedEntry(code) {
  try {
    const ent = parseEntry(code);
    if (!ent || !Object.keys(ent).length) return false;
    return Object.keys(ent).every(function (ns) {
      const f = ENGINE_FILE[ns];
      if (!f) return false;
      const block = exportBlock(read(f), ns);
      if (!block) return false;
      return ent[ns].every(function (fn) { return fnInBlock(block, fn); });
    });
  } catch (e) { return false; }
}
function critNamesEngineWhenAbsent(code) {
  try {
    const r = render(code, null);
    return /core\/unified-pending\.js/.test(r.html) && /这项功能暂不可用/.test(r.html)
      && !/没有待办/.test(r.html) && !/等你 /.test(r.html);
  } catch (e) { return false; }
}
function critFaultsListed(code) {
  try {
    const r = render(code, makePending({
      ret: {
        at: 1, state: 'fault', hands: ['storyChoice'], skipped: [],
        faults: [{ module: 'operations', msg: 'boom-ops' }], total: 0, highCount: 0, items: []
      }
    }));
    return /读坏了（1）/.test(r.html) && /boom-ops/.test(r.html);
  } catch (e) { return false; }
}
function critFaultNotReadAsEmpty(code) {
  try {
    const r = render(code, makePending({
      ret: {
        at: 1, state: 'fault', hands: [], skipped: [], faults: [{ module: 'farfield', msg: 'x' }],
        total: 0, highCount: 0, items: []
      }
    }));
    return /读取有故障/.test(r.html) && !/世界此刻没有待办/.test(r.html);
  } catch (e) { return false; }
}

// ══════════════ A 接线面 ══════════════
console.log('A 接线面');
{
  const idx = read(INDEX_REL);
  const posPage = idx.indexOf("'" + PAGE_REL + "'");
  const posJournal = idx.indexOf("'ui/journal.js'");
  a(posPage > 0, 'A1 页面在 index.js 的 LOAD 里');
  a(posPage > 0 && posJournal > 0 && posPage < posJournal,
    'A2 页面排在 ui/journal.js 之前（journal 的 pageTodo 渲染期才读得到）');
  const jr = read(JOURNAL_REL);
  a(/\{ id: 'todo', label: '待办' \}/.test(jr), 'A3 TABS 里有「待办」页签');
  a(/todo: pageTodo/.test(jr), 'A4 PAGES 表里 todo → pageTodo');
  a(/function pageTodo\s*\(/.test(jr), 'A5 pageTodo 函数在位');
  a(/WA\.playerTodoPage\.page\(s, JCTX\)/.test(jr),
    'A6 pageTodo 真调页面模块（字面形态，static-only 判据需要）');
  a(/todo:\s*'<path/.test(jr), 'A7 IC 表有 todo 图标（缺了会渲染 undefined）');
  // README 与 TABS 逐字逐序
  const rd = read(README_REL);
  const tabsM = jr.match(/const TABS = \[([\s\S]*?)\];/);
  a(!!tabsM, 'A8 取到 TABS 表');
  if (tabsM) {
    // v2.652.0（R247）：README 描述的是玩家看到什么，故同源对象是 PLAYER_TABS
    //   （玩家可见十页），不是 TABS 全集 24 项 —— 后者含 14 条只在开发者档
    //   以体检清单出现的页。比全集会恒假，比「都在」会放过少写一页。
    //   取值法：按 id 定位后再往后取该项自己的 label（一行可含多项，不能按行切）。
    const ptM = jr.match(/const PLAYER_TABS = \[([^\]]+)\]/);
    const ptIds = ptM ? Array.from(ptM[1].matchAll(/'([a-z]+)'/g)).map(function (m) { return m[1]; }) : [];
    const labelOfId = function (id) {
      const at = tabsM[1].search(new RegExp("id: '" + id + "'"));
      if (at < 0) return '?' + id;
      const rest = tabsM[1].slice(at);
      const mm = rest.match(/label: '([^']+)'/);
      const nxt = rest.slice(1).search(/id: '[a-z]+'/);
      if (!mm) return '?' + id;
      return (nxt >= 0 && nxt < mm.index) ? '?' + id : mm[1];
    };
    const labels = ptIds.map(labelOfId);
    const lineM = rd.match(/\*\*([^*]+)\*\*。\n在「此刻」/);
    a(!!lineM, 'A9 README 的页名行可定位');
    if (lineM) {
      const rl = lineM[1].split(' / ').map(s => s.trim());
      a(JSON.stringify(rl) === JSON.stringify(labels),
        'A10 README 页名与顺序 == TABS 逐字（README ' + JSON.stringify(rl) + ' vs TABS ' + JSON.stringify(labels) + '）');
    }
    // A11/A12：TABS 的每个 id 都必须在 enums.tab 里（闭合集合归一回缺省）
    const tabIds = Array.from(tabsM[1].matchAll(/\{ id: '([^']+)'/g)).map(m => m[1]);
    const enumsM = jr.match(/tab:\s*\[([^\]]*)\]/);
    a(!!enumsM && tabIds.indexOf('todo') >= 0, 'A11 取到 enums.tab 且 todo 在 TABS 里');
    if (enumsM) {
      const enumIds = Array.from(enumsM[1].matchAll(/'([^']+)'/g)).map(m => m[1]);
      const missing = tabIds.filter(id => enumIds.indexOf(id) < 0);
      a(missing.length === 0,
        'A12 TABS 的每个 id 都在 enums.tab 里（缺 ' + JSON.stringify(missing) + ' ⇒ 该页签切过去会被归一回缺省）');
    }
  }
  const pg = read(PAGE_REL);
  a(/const WA = window\.WorldAxis = window\.WorldAxis \|\| \{\};/.test(pg),
    'A13 页面用标准别名形态（module-cycle-gate 的 ALIAS_RE 只认这一种；用 typeof 三元会让静态图看不见）');
  a(!/data-wj=/.test(pg), 'A14 页面文件里零 data-wj 写控件（本页只读 —— 这是契约①）');
  a(/WA\.unifiedPending\.collect\(\)/.test(pg),
    'A15 只调 collect()（字面形态，且是纯这一面）');
  a(!/\.transact\(|setItem\(|saveSettings\(/.test(pg), 'A16 页面不写 store / 不落盘 / 不改设置');
}

// ══════════════ B 渲染面 ══════════════
console.log('B 渲染面');
const pageCode = read(PAGE_REL);
{
  const WA0 = loadPage(pageCode);
  a(!!WA0.playerTodoPage && typeof WA0.playerTodoPage.page === 'function', 'B0 页面模块导出 page');
  const r = render(pageCode, makePending());
  const h = r.html;
  a(/世界在等你 3 件事/.test(h), 'B1 ok 态横幅报条数');
  a(/其中要紧 1 件/.test(h), 'B2 highCount 不为 0 时报「其中要紧 N 件」');
  a(/故事分支（1）/.test(h), 'B3 按源分组，组标题带条数与中文源名');
  a(/岔路/.test(h) && /往左还是往右/.test(h), 'B4 条目带 title 与 summary');
  a(/要紧/.test(h) && /该办/.test(h), 'B5 urgency 翻成中文标签（要紧 / 该办）');
  a(/现在能做（3）/.test(h), 'B6 hands 名单单列');
  a(/没接上（1）/.test(h) && /模块没装载/.test(h) && /地点后果 不存在/.test(h),
    'B7 skipped 名单带原因与细节（absent ≠ no-entry 仍分两句说，但不再上英文原因码）');
  a(!/WA\./.test(h) && !/\babsent\b/.test(h) && !/\bno-entry\b/.test(h),
    'B7b 正文不出现 `WA.xxx` / `absent` / `no-entry` 这类英文标识符');
  // 组内排序：同一源里 medium 在前、high 在后 ⇒ 渲染必须 high 先
  const r2 = render(pageCode, makePending({
    ret: {
      at: 1, state: 'ok', hands: ['commission'], skipped: [], faults: [], total: 2, highCount: 1,
      items: [
        { id: 'c-1', module: 'commission', title: '慢事', urgency: 'medium' },
        { id: 'c-2', module: 'commission', title: '急事', urgency: 'high' }
      ]
    }
  }));
  const iSlow = r2.html.indexOf('慢事'), iFast = r2.html.indexOf('急事');
  a(iFast >= 0 && iSlow >= 0 && iFast < iSlow, 'B8 组内按 urgency 排序（high 先于 medium）');
  // 截断提示
  const r3 = render(pageCode, makePending({
    ret: {
      at: 1, state: 'ok', hands: ['commission'], skipped: [], faults: [], total: 9, highCount: 0,
      items: [{ id: 'c-3', module: 'commission', title: '唯一列出的', urgency: 'low' }]
    }
  }));
  a(/还有 8 项没列/.test(r3.html), 'B9 total > items.length ⇒ 如实说「还有 N 项没列」');
  // empty 态
  const r4 = render(pageCode, makePending({
    ret: { at: 1, state: 'empty', hands: ['storyChoice', 'commission'], skipped: [], faults: [], total: 0, highCount: 0, items: [] }
  }));
  a(/世界此刻没有待办/.test(r4.html) && /2 个模块都接通/.test(r4.html),
    'B10 empty 态说「N 个模块都接通且正常读回，只是都没产出」');
  a(/现在能做（2）/.test(r4.html), 'B11 empty 态也给 hands 名单（三张名单不分态）');
}

// ══════════════ C 缺口面 ══════════════
console.log('C 缺口面');
{
  const r1 = render(pageCode, null);
  a(/core\/unified-pending\.js/.test(r1.html), 'C1 聚合器缺席 ⇒ 点名 core/unified-pending.js');
  a(/这项功能暂不可用/.test(r1.html), 'C2 并说明这是这项功能暂不可用');
  a(!/没有待办/.test(r1.html) && !/暂无/.test(r1.html),
    'C3 缺席时**不得**说「没有待办 / 暂无」（「没装载」与「真没事」必须长得不一样）');
  a(!/世界在等你/.test(r1.html), 'C4 缺席时不做半渲染');
  const r2 = render(pageCode, makePending({ throwing: true }));
  a(/待办中心读取失败/.test(r2.html) && /boom-collect/.test(r2.html),
    'C5 collect 抛错 ⇒ 报「待办中心读取失败」并带原始错误文本');
  a(/不是没有事要办/.test(r2.html), 'C6 抛错时明说「这是读取失败」');
  const r3 = render(pageCode, makePending({ ret: 'not-an-object' }));
  a(/没有返回值/.test(r3.html), 'C7 返回非对象 ⇒ 报「没有返回值」而不是当成没事');
  const r4 = render(pageCode, makePending({
    ret: {
      at: 1, state: 'fault', hands: ['storyChoice'], skipped: [],
      faults: [{ module: 'operations', msg: 'boom-ops' }], total: 1, highCount: 0,
      items: [{ id: 'sc:9', module: 'storyChoice', title: '还能读到的这条', urgency: 'low' }]
    }
  }));
  a(/读取有故障/.test(r4.html), 'C8 fault 态横幅说「读面坏了」');
  a(!/世界此刻没有待办/.test(r4.html), 'C9 fault 态不得落进 empty 的口径');
  a(/读坏了（1）/.test(r4.html) && /boom-ops/.test(r4.html), 'C10 faults 名单带模块名与错误原文');
  a(/还能读到的这条/.test(r4.html), 'C11 fault 态下已读到的条目照列（不整页吞掉）');
  a(/不完整/.test(r4.html), 'C12 fault 态明说「下面列的不完整」');
}

// ══════════════ D 零写面 ══════════════
console.log('D 零写面');
{
  const p = makePending();
  const r = render(pageCode, p);
  a(p.calls.collect === 1, 'D1 page() 期间 collect 恰好调 1 次（实 ' + p.calls.collect + '）');
  a(!/data-wj=/.test(r.html), 'D2 渲染结果里零写控件（本页不给「处理」按钮）');
  // store 的 get / transact 都会抛；能渲染完就说明一次没碰
  a(!!r.html && r.html.length > 0, 'D3 page() 全程未碰 store（碰了会抛）');
  // 二次渲染幂等：同样输入给同样输出
  const r2 = render(pageCode, makePending());
  a(r.html === r2.html, 'D4 同输入两次渲染逐字一致（纯函数，无隐藏状态）');
}

// ══════════════ E 注入面 ══════════════
console.log('E 注入面');
{
  const r = render(pageCode, makePending(), { ctx: {} });
  a(/页面未能加载/.test(r.html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行');
  a(/这项功能暂不可用/.test(r.html), 'E2 并说明这是这项功能暂不可用');
  a(!/世界在等你/.test(r.html), 'E3 降级时不做半渲染');
}

// ══════════════ F 边界面 ══════════════
console.log('F 边界面');
{
  const r1 = render(pageCode, makePending({
    ret: {
      at: 1, state: 'stale', hands: [], skipped: [], faults: [], total: 1, highCount: 0,
      items: [{ id: 'x-1', module: 'mysteryModule', title: '来历不明的一条', urgency: 'urgent' }]
    }
  }));
  a(/不认识的状态（原样：stale）/.test(r1.html), 'F1 集合外的 state 原值照留（不硬归三档），键名不上屏');
  a(/原样 urgent/.test(r1.html), 'F2 集合外的 urgency 原值照留（不猜成「不急」），键名不上屏');
  a(/mysteryModule/.test(r1.html), 'F3 不认识的源用原名（不编中文名）');
  const r2 = render(pageCode, makePending({
    ret: { at: 1, state: 'ok', hands: [], skipped: [], faults: [], total: 1, highCount: 0, items: [null, { id: 'y-1', module: 'commission', title: '好的那条', urgency: 'low' }] }
  }));
  a(/好的那条/.test(r2.html), 'F4 items 含 null 不崩，其余照列');
  // F5/F6：ENTRY 表不许编造入口
  const ent = parseEntry(pageCode);
  a(!!ent && Object.keys(ent).length === 7, 'F5 ENTRY 表覆盖七源（实 ' + (ent ? Object.keys(ent).length : 0) + '）');
  a(!!ent && Object.keys(ent).every(function (k) { return !!ENGINE_FILE[k]; }),
    'F6 ENTRY 的每个键都是七个真源之一');
  const bad = [];
  if (ent) {
    Object.keys(ent).forEach(function (ns) {
      const block = exportBlock(read(ENGINE_FILE[ns]), ns);
      ent[ns].forEach(function (fn) {
        if (!fnInBlock(block, fn)) bad.push(ns + '.' + fn);
      });
    });
  }
  a(bad.length === 0,
    'F7 ENTRY 点名的每个写口都真在该引擎导出面上（编造/改名的入口会现形：' + JSON.stringify(bad) + '）');
  // F8：指路块只点「这次真的出现过的源」，不整张表铺出来
  const r3 = render(pageCode, makePending({
    ret: {
      at: 1, state: 'ok', hands: ['commission'], skipped: [], faults: [], total: 1, highCount: 0,
      items: [{ id: 'c-9', module: 'commission', title: '只此一条', urgency: 'low' }]
    }
  }));
  a(/这些事怎么动/.test(r3.html), 'F8 有源时出现指路块');
  a(!/外交提案/.test(r3.html) && !/故事分支/.test(r3.html),
    'F9 未出现的源不进指路块（未启用的机制不能被说成待办）');
  // F10：写口缺失时如实点名「缺」，而不是假装可用
  const r4 = render(pageCode, makePending({
    ret: {
      at: 1, state: 'ok', hands: ['diplomacy'], skipped: [], faults: [], total: 1, highCount: 0,
      items: [{ id: 'dp:1', module: 'diplomacy', title: '条款待答', urgency: 'high' }]
    }
  }), { absent: ['diplomacy'] });
  a(/（写入操作一个都不在）|少了 /.test(r4.html),
    'F10 引擎不在场时指路块如实说「写入操作一个都不在」（不假装可用）');
}

// ══════════════ N 负控制 ══════════════
console.log('N 负控制');
function withBroken(mutator, fn) {
  const orig = read(PAGE_REL);
  const sha0 = crypto.createHash('sha256').update(orig).digest('hex');
  let out = null, changed = false;
  try {
    const broken = mutator(orig);
    changed = broken !== orig;
    if (changed) out = fn(broken);
  } finally {
    const sha1 = crypto.createHash('sha256').update(read(PAGE_REL)).digest('hex');
    a(sha0 === sha1, 'N0 真源码 sha256 还原（' + sha0.slice(0, 8) + '）');
  }
  return { out: out, changed: changed };
}
{
  // N1：往 ENTRY 里塞一个不存在的函数
  const r1 = withBroken(
    src => src.replace("storyChoice: { verb: '选择走向', fns: ['confirm'] }",
      "storyChoice: { verb: '选择走向', fns: ['confirm', 'noSuchEntryFn'] }"),
    critNoFabricatedEntry);
  a(r1.changed, 'N1a 破坏锚点（ENTRY 塞假函数）命中');
  a(r1.out === false, 'N1 破坏后 F7「不编造入口」判据必须现形（否则那条判据是假绿）');
  // N2：删掉聚合器缺席守卫
  const r2 = withBroken(
    src => src.replace("if (!WA.unifiedPending || typeof WA.unifiedPending.collect !== 'function') {",
      'if (false) {'),
    critNamesEngineWhenAbsent);
  a(r2.changed, 'N2a 破坏锚点（缺席守卫）命中');
  a(r2.out === false, 'N2 破坏后 C1「点名聚合器」判据必须现形');
  // N3：关掉 faults 分区
  const r3 = withBroken(
    src => src.replace('if (faults.length) {', 'if (false) {'),
    critFaultsListed);
  a(r3.changed, 'N3a 破坏锚点（faults 分区）命中');
  a(r3.out === false, 'N3 破坏后 C10「faults 名单」判据必须现形');
  // N4：把 fault 横幅整段关掉（fault 态于是落进 empty 分支）
  const r4 = withBroken(
    src => src.replace("if (st === 'fault') {", 'if (false) {'),
    critFaultNotReadAsEmpty);
  a(r4.changed, 'N4a 破坏锚点（三态分派）命中');
  a(r4.out === false, 'N4 破坏后 C8/C9「fault 不得读成 empty」判据必须现形');
}
// ══════════════ 汇总 ══════════════
console.log('\n通过 ' + PASS + ' / 失败 ' + FAIL);
if (FAIL) process.exit(1);
