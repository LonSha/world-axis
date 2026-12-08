#!/usr/bin/env node
'use strict';
/**
 * tests/player-saves-v2628.js — R313 玩家存档管理员专锁（v2.628.0）
 *
 * ── 它治什么（缺口的现场量法）────────────────────────────────────────
 *   `engines/checkpoints.js` 是「存档 ≠ 保存过 = 分支」这一面的唯一实现：
 *   具名槽位 / 父链 / 手动档满**拒收** `slots-full`（不静默挤掉最旧）/ 版本迁移 /
 *   导出导入 / 分支计划。`ui/journal.js` 里搜「存档」零命中 —— 玩家够不到；
 *   `ui/panel.js` 的 `#wa-par-*` 是 playerArchive 的作品归档，不是这台的槽位。
 *   本锁钉住「新开的那一页真的把退路交给了玩家」，以及**它没有让一步就把世界换掉**。
 *
 * ── 本锁钉六组 ────────────────────────────────────────────────────
 *   A 接线面：页面在 index.js 的 LOAD 且排在 ui/journal.js 之前；TABS / enums.tab /
 *     PAGES / IC 四处都有 saves；README 页名与 TABS 逐字逐序；页面用标准别名形态；
 *     三个写口（save-now / restore-save / remove-save）都在 onClick 里，且都走字面形态。
 *   B 渲染面（真调 page()）：水位三件事分开报（手动 X/上限 Y/还能存 Z）；槽位表带
 *     名字 / 范围中文 / 时间 / 自动标 / 父链；空表说「库读得出来，是空的」。
 *   C 缺口面（最要紧的一组）：引擎缺席 ⇒ 点名 engines/checkpoints.js 且不得说
 *     「还没有存档」；stat 抛错 / list 抛错 / list 返回非对象 / ls.ok=false 带 err
 *     —— 四种「读不出来」各自有话说，且都不落进「空表」的口径。
 *   D 零写面：page() 期间 save / restore / remove 调用数全 0、store 未被碰、
 *     stat 与 list 各恰好 1 次。
 *   E 注入面：ctx 缺 esc/sec/empty ⇒ 可见降级行，不抛 TypeError、不半渲染。
 *   F 两向面：gate() 未上膛 ⇒ 'arm'、已上膛 ⇒ 'run'（两步确认的唯一判据）；
 *     槽位缺 id ⇒ 不给按钮且如实说明；scope 集合外原样回显；manualOver / libErr 各自出提示。
 *   N 负控制（真源码破坏 ⇒ 在同一份副本上重跑真判据）：
 *     N1 删掉引擎缺席守卫 ⇒ C1 现形；
 *     N2 把 gate() 改成恒返 'run'（一步就换世界）⇒ F 现形；
 *     N3 删掉「库读不出来」那段 ⇒ C5 现形；
 *     N4 关掉超额手动档提示 ⇒ F11 现形；
 *     N5 让「库读不出来」的空表落回「还没有存档」⇒ C10 现形。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const ROOT = path.resolve(__dirname, '..');
let PASS = 0, FAIL = 0;
const a = (ok, msg) => { if (ok) PASS++; else { FAIL += 1; console.log('  ✗ ' + msg); } };
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const PAGE_REL = 'ui/pages/player-saves-page.js';
const JOURNAL_REL = 'ui/journal.js';
const INDEX_REL = 'index.js';
const README_REL = 'README.md';
function loadPage(code) {
  const WA = {};
  const sandbox = {
    window: {}, console: { log() {}, warn() {}, error() {} },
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
function makeCtx() {
  const esc = s => String(s == null ? '' : s).replace(/[<>&"]/g, c =>
    c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '&' ? '&amp;' : '"');
  return {
    esc: esc,
    sec: (t, inner, extra) => '<section><h3>' + esc(t) + (extra || '') + '</h3>' + inner + '</section>',
    empty: t => '<div class="wj-empty">' + esc(t) + '</div>'
  };
}
// 假存档引擎（形状严格按 engines/checkpoints.js 的读口 / 写口返回体）
function makeCk(over) {
  const o = over || {};
  const calls = { stat: 0, list: 0, save: 0, restore: 0, remove: 0 };
  return {
    calls: calls,
    stat: function () {
      calls.stat += 1;
      if (o.statThrows) throw new Error('boom-stat');
      if ('stat' in o) return o.stat;
      return { slots: 2, manual: 1, autoSlotsUsed: 1, manualLimit: 12, manualFree: 11, manualOver: 0,
        libErr: null, saved: 1, restored: 0, removed: 0 };
    },
    list: function () {
      calls.list += 1;
      if (o.listThrows) throw new Error('boom-list');
      if ('list' in o) return o.list;
      return {
        ok: true, err: null, count: 2,
        slots: [
          { id: 'ck_2', name: '临行前', scope: 'global', keys: [], at: 1767000000000,
            auto: false, label: '第三年·秋', parent: 'ck_1', root: '开局', parents: ['ck_1'], note: '' },
          { id: 'ck_1', name: '开局', scope: 'global', keys: [], at: 1766000000000,
            auto: true, label: '', parent: '', root: '开局', parents: [], note: '' }
        ]
      };
    },
    save: function (nm) { calls.save += 1; return { ok: true, id: 'ck_3', name: nm, count: 3 }; },
    restore: function () { calls.restore += 1; return { ok: true }; },
    remove: function () { calls.remove += 1; return { ok: true, name: '开局', remaining: 1, orphans: [] }; }
  };
}
function render(code, ck, opt) {
  const o = opt || {};
  const WA = loadPage(code);
  if (ck) WA.checkpoints = ck;
  if (o.noStore !== true) {
    WA.store = {
      get: function () { throw new Error('页面不该碰 store'); },
      transact: function () { throw new Error('页面不该写 store'); }
    };
  }
  return { WA: WA, html: WA.playerSavesPage.page({}, o.ctx || makeCtx()) };
}
// ══════════════ 判据（同时被 N 组复用）：真源码版应满足 ══════════════
function critNamesEngineWhenAbsent(code) {
  try {
    const r = render(code, null);
    return /engines\/checkpoints\.js/.test(r.html) && /接线缺口/.test(r.html)
      && !/还没有存档/.test(r.html) && !/手动档 /.test(r.html);
  } catch (e) { return false; }
}
function critGateTwoStep(code) {
  try {
    const WA = loadPage(code);
    if (!WA.playerSavesPage || typeof WA.playerSavesPage.gate !== 'function') return false;
    const g = WA.playerSavesPage.gate;
    return g('restore-save', false) === 'arm' && g('restore-save', true) === 'run'
      && g('remove-save', false) === 'arm' && g('remove-save', true) === 'run';
  } catch (e) { return false; }
}
function critLibErrShown(code) {
  try {
    const r = render(code, makeCk({
      stat: { slots: 0, manual: 0, autoSlotsUsed: 0, manualLimit: 12, manualFree: 12, manualOver: 0, libErr: 'parse-threw' },
      list: { ok: false, err: 'parse-threw', count: 0, slots: [] }
    }));
    return /存档库读不出来/.test(r.html) && /parse-threw/.test(r.html);
  } catch (e) { return false; }
}
function critOverWarned(code) {
  try {
    const r = render(code, makeCk({
      stat: { slots: 15, manual: 15, autoSlotsUsed: 0, manualLimit: 12, manualFree: 0, manualOver: 3, libErr: null },
      list: { ok: true, err: null, count: 0, slots: [] }
    }));
    return /3 份手动档超出上限/.test(r.html);
  } catch (e) { return false; }
}

// C10 的同源判据：库读不出来且表是空的 —— 不许说「还没有存档」，必须另有一句话。
function critUnreadableNotEmpty(code) {
  try {
    const r = render(code, makeCk({
      stat: { slots: 0, manual: 0, autoSlotsUsed: 0, manualLimit: 12, manualFree: 12, manualOver: 0, libErr: 'parse-threw' },
      list: { ok: false, err: 'parse-threw', count: 0, slots: [] }
    }));
    return !/还没有存档/.test(r.html) && /存档表读不出来/.test(r.html);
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
    'A2 页面排在 ui/journal.js 之前（journal 的 pageSaves 渲染期才读得到）');
  const jr = read(JOURNAL_REL);
  a(/\{ id: 'saves', label: '存档' \}/.test(jr), 'A3 TABS 里有「存档」页签');
  a(/saves: pageSaves/.test(jr), 'A4 PAGES 表里 saves → pageSaves');
  a(/function pageSaves\s*\(/.test(jr), 'A5 pageSaves 函数在位');
  a(/WA\.playerSavesPage\.page\(s, JCTX\)/.test(jr),
    'A6 pageSaves 真调页面模块（字面形态，static-only 判据需要）');
  a(/saves:\s*'<path/.test(jr), 'A7 IC 表有 saves 图标（缺了会渲染 undefined）');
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
    const tabIds = Array.from(tabsM[1].matchAll(/\{ id: '([^']+)'/g)).map(m => m[1]);
    const enumsM = jr.match(/tab:\s*\[([^\]]*)\]/);
    a(!!enumsM && tabIds.indexOf('saves') >= 0, 'A11 取到 enums.tab 且 saves 在 TABS 里');
    if (enumsM) {
      const enumIds = Array.from(enumsM[1].matchAll(/'([^']+)'/g)).map(m => m[1]);
      const missing = tabIds.filter(id => enumIds.indexOf(id) < 0);
      a(missing.length === 0,
        'A12 TABS 的每个 id 都在 enums.tab 里（缺 ' + JSON.stringify(missing) + ' ⇒ 该页签切过去会被归一回缺省）');
    }
  }
  const pg = read(PAGE_REL);
  a(/const WA = window\.WorldAxis = window\.WorldAxis \|\| \{\};/.test(pg),
    'A13 页面用标准别名形态（module-cycle-gate 的 ALIAS_RE 只认这一种）');
  a(/WA\.checkpoints\.list\(\)/.test(pg) && /WA\.checkpoints\.stat\(\)/.test(pg),
    'A14 只调 stat() / list() 两个读口（字面形态）');
  a(!/\.transact\(|setItem\(|saveSettings\(/.test(pg), 'A15 页面不写 store / 不落盘 / 不改设置');
  a(!/checkpoints\.save\(|checkpoints\.restore\(|checkpoints\.remove\(/.test(pg),
    'A16 页面自己不调三个写口（写全在接线层，渲染零副作用）');
  // A17-A21：接线层三个分支 + 两步确认
  const sv = jr.match(/if \(a === 'save-now'\) \{[\s\S]*?\n    \}\n/);
  a(!!sv, 'A17 onClick 有 save-now 分支');
  if (sv) {
    a(/WA\.checkpoints\.save\(nm, \{\}\)/.test(sv[0]), 'A18 save 走导出面（字面形态）');
    // v2.644.0：取数口收回渲染方（ui/pages/player-saves-page.js 的 readName）。
    //   本层既不许自己造名字，也不许跨文件摸 DOM —— 那在 ui-wire-audit 里是幽灵引用。
    a(/WA\.playerSavesPage\.readName\(root\)/.test(sv[0]) && !/wj-sv-name/.test(sv[0]),
      'A19 名字从渲染方的取数口取（不在本层造名字，也不跨文件摸 DOM）');
  }

  const rs = jr.match(/if \(a === 'restore-save' \|\| a === 'remove-save'\) \{[\s\S]*?\n    \}\n/);
  a(!!rs, 'A20 onClick 有 restore-save / remove-save 分支');
  if (rs) {
    const b = rs[0];
    a(/WA\.playerSavesPage\.gate\(/.test(b), 'A21 两步确认的判据来自页面模块的 gate()（逻辑只许有一份）');
    a(/t\.dataset\.armed === '1'/.test(b), 'A22 上膛状态挂在 DOM 的 data-armed 上（重绘即下膛）');
    a(/if \(g !== 'run'\)/.test(b) && /t\.dataset\.armed = '1'/.test(b),
      'A23 第一次点只上膛（不调引擎），第二次才执行');
    a(/WA\.checkpoints\.restore\(id, \{\}\)/.test(b), 'A24 恢复走导出面 restore(id, opts)');
    a(/WA\.checkpoints\.remove\(id\)/.test(b), 'A25 删除走导出面 remove(id)');
    a(/reason\) \|\| 'unknown'/.test(b), 'A26 拒收码原样念（不翻译成「失败了」）');
    a(/orphans/.test(b), 'A27 删档后如实报悬空父链（引擎不替你补，本层也不瞒）');
  }
}

// ══════════════ B 渲染面 ══════════════
console.log('B 渲染面');
const pageCode = read(PAGE_REL);
{
  const WA0 = loadPage(pageCode);
  a(!!WA0.playerSavesPage && typeof WA0.playerSavesPage.page === 'function', 'B0 页面模块导出 page');
  a(typeof WA0.playerSavesPage.gate === 'function', 'B0b 页面模块导出 gate（两步确认的唯一判据）');
  const r = render(pageCode, makeCk());
  const h = r.html;
  a(/手动档 1 \/ 12/.test(h) && /还能存 11 份/.test(h), 'B1 水位把「已有 / 上限 / 还能存」分开报');
  a(/自动档 1 份/.test(h), 'B2 自动档份数单独报');
  a(/存档（2）/.test(h), 'B3 槽位表带条数');
  a(/临行前/.test(h) && /开局/.test(h), 'B4 槽位名字都在');
  a(/整个世界/.test(h), 'B5 scope 翻成中文（global ⇒ 整个世界）');
  a(/自动/.test(h), 'B6 自动档有标记（auto:true ⇒ 「自动」）');
  a(/源自「开局」/.test(h), 'B7 root 与 name 不同时报「源自…」（父链是事实）');
  a(/父档 ck_1/.test(h), 'B8 有 parent 时报父档 id');
  a(/data-wj="restore-save"/.test(h) && /data-wj="remove-save"/.test(h), 'B9 每行都有恢复 / 删掉');
  a(/data-wj="save-now"/.test(h), 'B10 顶部有「存一档」');
  a(/恢复会换掉当前世界/.test(h), 'B11 页尾知会玩家这两个动作的代价');
  // 空表：库读得出来、就是没档
  const r2 = render(pageCode, makeCk({ stat: { slots: 0, manual: 0, autoSlotsUsed: 0, manualLimit: 12, manualFree: 12, manualOver: 0, libErr: null },
    list: { ok: true, err: null, count: 0, slots: [] } }));
  a(/还没有存档（库读得出来，是空的）/.test(r2.html), 'B12 空表说「库读得出来，是空的」（与缺席 / 读不出区分）');
  a(/手动档 0 \/ 12/.test(r2.html), 'B13 空表也给水位');
}

// ══════════════ C 缺口面 ══════════════
console.log('C 缺口面');
{
  const r1 = render(pageCode, null);
  a(/engines\/checkpoints\.js/.test(r1.html), 'C1 引擎缺席 ⇒ 点名 engines/checkpoints.js');
  a(/接线缺口/.test(r1.html), 'C2 并说明这是接线缺口');
  a(!/还没有存档/.test(r1.html) && !/暂无/.test(r1.html),
    'C3 缺席时**不得**说「还没有存档 / 暂无」（「没装载」与「库是空的」必须长得不一样）');
  a(!/手动档 /.test(r1.html), 'C4 缺席时不做半渲染');
  const r2 = render(pageCode, makeCk({ statThrows: true }));
  a(/存档水位读不出来/.test(r2.html) && /boom-stat/.test(r2.html),
    'C5 stat 抛错 ⇒ 报「水位读不出来」并带原始错误文本');
  const r3 = render(pageCode, makeCk({ listThrows: true }));
  a(/存档列表读取时抛错/.test(r3.html) && /boom-list/.test(r3.html),
    'C6 list 抛错 ⇒ 报「读取时抛错」并带原文');
  const r4 = render(pageCode, makeCk({ list: 'nope' }));
  a(/没有返回值/.test(r4.html), 'C7 list 返回非对象 ⇒ 报「没有返回值」');
  const r5 = render(pageCode, makeCk({
    stat: { slots: 0, manual: 0, autoSlotsUsed: 0, manualLimit: 12, manualFree: 12, manualOver: 0, libErr: 'parse-threw' },
    list: { ok: false, err: 'parse-threw', count: 0, slots: [] }
  }));
  a(/存档库读不出来（parse-threw）/.test(r5.html), 'C8 ls.ok=false 带 err ⇒ 报「库读不出来」');
  a(/这不是你没有存过档/.test(r5.html), 'C9 并明说这不是「没存过」');
  a(!/还没有存档/.test(r5.html), 'C10 读不出来不得落进「还没有存档」的口径');
  a(/下面的表可能不是真相/.test(r5.html), 'C11 stat.libErr 时提醒表可能不是真相');
}

// ══════════════ D 零写面 ══════════════
console.log('D 零写面');
{
  const ck = makeCk();
  const r = render(pageCode, ck);
  a(ck.calls.save === 0 && ck.calls.restore === 0 && ck.calls.remove === 0,
    'D1 page() 期间 save/restore/remove 调用数全 0（实 '
    + ck.calls.save + '/' + ck.calls.restore + '/' + ck.calls.remove + '）');
  a(ck.calls.stat === 1, 'D2 stat 读一次（实 ' + ck.calls.stat + '）');
  a(ck.calls.list === 1, 'D3 list 读一次（实 ' + ck.calls.list + '）');
  a(!!r.html && r.html.length > 0, 'D4 page() 全程未碰 store（碰了会抛）');
  const r2 = render(pageCode, makeCk());
  a(r.html === r2.html, 'D5 同输入两次渲染逐字一致（纯函数）');
}

// ══════════════ E 注入面 ══════════════
console.log('E 注入面');
{
  const r = render(pageCode, makeCk(), { ctx: {} });
  a(/缺注入符号/.test(r.html), 'E1 ctx 缺 esc/sec/empty ⇒ 可见降级行');
  a(/接线缺口/.test(r.html), 'E2 并说明这是接线缺口');
  a(!/手动档 /.test(r.html), 'E3 降级时不做半渲染');
}

// ══════════════ F 两向面（gate 与边界）══════════════
console.log('F 两向面');
{
  const WA = loadPage(pageCode);
  const g = WA.playerSavesPage.gate;
  a(g('restore-save', false) === 'arm', 'F1 restore 未上膛 ⇒ arm（第一次点不许动世界）');
  a(g('restore-save', true) === 'run', 'F2 restore 已上膛 ⇒ run');
  a(g('remove-save', false) === 'arm', 'F3 remove 未上膛 ⇒ arm');
  a(g('remove-save', true) === 'run', 'F4 remove 已上膛 ⇒ run');
  a(g('save-now', false) === 'run', 'F5 存一档不需要确认（不是不可逆动作）');
  // 缺 id 的槽位：不给按钮、不崩、如实说明
  const r1 = render(pageCode, makeCk({
    stat: { slots: 1, manual: 1, autoSlotsUsed: 0, manualLimit: 12, manualFree: 11, manualOver: 0, libErr: null },
    list: { ok: true, err: null, count: 1, slots: [{ name: '没有 id 的孤儿档', scope: 'global', at: 0 }] }
  }));
  a(/没有 id 的孤儿档/.test(r1.html), 'F6 缺 id 的槽位照列（不静默吞掉）');
  a(/本页动不了它/.test(r1.html), 'F7 缺 id 时如实说明动不了');
  a(!/data-wj="restore-save"/.test(r1.html) && !/data-wj="remove-save"/.test(r1.html),
    'F8 缺 id 不给按钮（点了也只会拿到 reason:missing-fields）');
  // 集合外的 scope 原样回显
  const r2 = render(pageCode, makeCk({
    stat: { slots: 1, manual: 1, autoSlotsUsed: 0, manualLimit: 12, manualFree: 11, manualOver: 0, libErr: null },
    list: { ok: true, err: null, count: 1, slots: [{ id: 'x1', name: '怪范围', scope: 'multiverse', at: 0 }] }
  }));
  a(/multiverse/.test(r2.html), 'F9 集合外的 scope 原样回显（不猜成「整个世界」）');
  a(!/整个世界/.test(r2.html), 'F10 不认识的 scope 不冒充已知三档');
  // 超额手动档
  const r3 = render(pageCode, makeCk({
    stat: { slots: 15, manual: 15, autoSlotsUsed: 0, manualLimit: 12, manualFree: 0, manualOver: 3, libErr: null },
    list: { ok: true, err: null, count: 0, slots: [] }
  }));
  a(/3 份手动档超出上限/.test(r3.html), 'F11 超额手动档如实提示（引擎不替你删）');
  a(/请自己决定删哪份/.test(r3.html), 'F12 并把处置权交回玩家');
  // 时间戳为 0 / 缺失 ⇒ 不编造时间
  const r4 = render(pageCode, makeCk({ list: { ok: true, err: null, count: 1, slots: [{ id: 'z1', name: '无时间', scope: 'scene', at: 0 }] } }));
  a(!/1970/.test(r4.html), 'F13 at=0 时不编造 1970 时间行');
  a(/一场戏/.test(r4.html), 'F14 scope=scene ⇒ 一场戏');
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
  const r1 = withBroken(
    src => src.replace("if (!WA.checkpoints || typeof WA.checkpoints.list !== 'function' || typeof WA.checkpoints.save !== 'function') {", 'if (false) {'),
    critNamesEngineWhenAbsent);
  a(r1.changed, 'N1a 破坏锚点（引擎缺席守卫）命中');
  a(r1.out === false, 'N1 破坏后 C1「点名引擎」判据必须现形');

  const r2 = withBroken(
    src => src.replace("    if (armed === true) return 'run';\n    return 'arm';", "    return 'run';"),
    critGateTwoStep);
  a(r2.changed, 'N2a 破坏锚点（gate 两步判据）命中');
  a(r2.out === false, 'N2 破坏后 F1/F2「两步确认」判据必须现形');

  const r3 = withBroken(
    src => src.replace(
      "if (ls.ok !== true && ls.err) {\n      html += '<p class=\"wj-hint wj-hint-hot\">存档库读不出来（'",
      "if (false) {\n      html += '<p class=\"wj-hint wj-hint-hot\">存档库读不出来（'"),
    critLibErrShown);
  a(r3.changed, 'N3a 破坏锚点（库读不出来那段）命中');
  a(r3.out === false, 'N3 破坏后 C8「库读不出来」判据必须现形');

  const r4 = withBroken(
    src => src.replace("if (over > 0) {", 'if (false) {'),
    critOverWarned);
  a(r4.changed, 'N4a 破坏锚点（超额手动档提示）命中');
  a(r4.out === false, 'N4 破坏后 F11「超额如实提示」判据必须现形');
  // 空表两分那一段：把「读不出来」的守卫关掉，它就会落回「还没有存档」。
  const r5 = withBroken(
    src => src.replace(
      "      if (ls.ok !== true && ls.err) {\n        html += sec('存档', empty('存档表读不出来（'",
      "      if (false) {\n        html += sec('存档', empty('存档表读不出来（'"),
    critUnreadableNotEmpty);
  a(r5.changed, 'N5a 破坏锚点（空表两分）命中');
  a(r5.out === false, 'N5 破坏后 C10「读不出来不得说没存过」判据必须现形');
}
// ══════════════ 汇总 ══════════════
console.log('\n通过 ' + PASS + ' / 失败 ' + FAIL);
if (FAIL) process.exit(1);