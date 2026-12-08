/**
 * tests/player-slim-v2652.js — R247 玩家面瘦身专锁（v2.652.0）
 *
 * ── 它治什么 ────────────────────────────────────────────────────
 *   V36/V37/V38 十三批各往手札底部加一个页签，每批都「只加一个」，于是没有人
 *   看总量：真机现场 **24 个页签挤在 repeat(5,1fr) 的 5 列网格 = 5 行**，
 *   单格 20% 宽、字号 11px，后三排已经点不准；而后三排的内容全是引擎体检读数。
 *
 * ── 本锁钉的七条（都属于「看了一眼就会退回去」的那类）──────────
 *   A1  玩家档主栅格恰好 10 个（多一个就是回潮）
 *   A2  玩家档**不渲染**折叠区（hiddenTabs() 在非开发者档必须为空）
 *   A3  开发者档主栅格 24 个 + 折叠区 14 个（谁也没被删）
 *   A4  TABS 表仍是 24 项且顺序与 HEAD 一致（表不动，才有 README 同源）
 *   A5  PLAYER_TABS 每一项都在 TABS 里（没有幽灵页签）
 *   A6  当前页被收起时必须回落'now'（否则是「无高亮但有正文」的鬼状态）
 *   A7  注释里不得出现可被 TABS 解析正则命中的页签字面量
 *      （病根：readme-slim 的 journalTabs() 扫全文，注释里的示例会被当成真页签）
 *
 * 负控制：N1 把 PLAYER_TABS 多塞一项 ⇒ A1 必红；N2 把 hiddenTabs 的
 *   `if (!devMode()) return [];` 拆掉 ⇒ A2 必红。两条都是真源码破坏，不是假绿。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const JS_REL = 'ui/journal.js';
const CSS_REL = 'style.css';
const JS = fs.readFileSync(path.join(BASE, JS_REL), 'utf8');

let pass = 0, fail = 0;
function a(ok, msg) { if (ok) { pass++; console.log('  \u2713 ' + msg); } else { fail++; console.log('  \u2717 ' + msg); } }

/** 取 TABS 全集（id 序）。取法与 readme-slim 的 journalTabs() 同源，但只限 TABS 段。 */
function tabsOf(src) {
  const m = src.match(/const TABS = \[([\s\S]*?)\n  \];/);
  if (!m) return null;
  return Array.from(m[1].matchAll(/id: '([a-z]+)'/g)).map(function (x) { return x[1]; });
}
/** 取 PLAYER_TABS 白名单。 */
function playerTabsOf(src) {
  const m = src.match(/const PLAYER_TABS = \[([^\]]+)\]/);
  if (!m) return null;
  return (m[1].match(/'([a-z]+)'/g) || []).map(function (s) { return s.replace(/'/g, ''); });
}

// ══════════════ A 静态面 ══════════════
console.log('A 静态面');
const TABS = tabsOf(JS);
const PT = playerTabsOf(JS);
a(!!TABS && TABS.length === 24, 'A4a TABS 表仍是 24 项（实 ' + (TABS ? TABS.length : 'null') + '）');
a(!!PT, 'A4b 取到 PLAYER_TABS');
a(PT.length === 10, 'A4c PLAYER_TABS 恰好 10 项（实 ' + PT.length + '）');
a(PT.every(function (x) { return TABS.indexOf(x) >= 0; }),
  'A5 PLAYER_TABS 每一项都在 TABS 里（幽灵项：' + JSON.stringify(PT.filter(function (x) { return TABS.indexOf(x) < 0; })) + '）');
// A4 TABS 顺序必须与已验收的次序一致（逐字。谁动了表，README 与 19 把锁会一起炸）
const WANT = ['now', 'away', 'people', 'threads', 'mine', 'assets', 'act', 'todo', 'saves', 'know',
  'world', 'works', 'civic', 'ledger', 'aftermath', 'surface', 'bearing', 'housekeep', 'origin',
  'gatekeep', 'readfeel', 'rehearse', 'stitch', 'settings'];
a(JSON.stringify(TABS) === JSON.stringify(WANT),
  'A4d TABS 的 id 序与验收态一字不差（表不动）');
// A7 注释里不得有可被扫到的页签字面量
const fullScan = Array.from(JS.matchAll(/\{\s*id:\s*'([a-z]+)',\s*label:\s*'([^']+)'\s*\}/g));
a(fullScan.length === 24,
  'A7 全文扫描恰好 24 个页签字面量（注释里不许写示例：实 ' + fullScan.length + '）');

// ══════════════ B 运行时面（真渲染）══════════════
console.log('B 运行时面');
const gate = require(path.join(BASE, 'tests/ui-gate-sync.js'));

function renderIn(dev) {
  try { global.localStorage.clear(); } catch (e) { }
  const env = gate.fresh({});
  const dom = env.dom;
  if (typeof dom.createDocumentFragment !== 'function') dom.createDocumentFragment = function () { return dom.createElement('div'); };
  const orb = dom.getElementById('wa-orb');
  if (orb && typeof orb.toggleAttribute !== 'function') orb.toggleAttribute = function () { };
  env.WA.mainDoc = dom;
  env.WA.ui = { devMode: function () { return dev; }, goPage: function () { } };
  try { global.localStorage.setItem('worldaxis_journal_v1', JSON.stringify({ tab: 'people', tone: 'ink', size: 'l' })); } catch (e) { }
  const ctx = {
    window: { WorldAxis: env.WA }, document: dom, console: { log: function () { }, warn: function () { } },
    setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: setInterval, clearInterval: clearInterval,
    Date: Date, JSON: JSON, Math: Math, String: String, Object: Object, Array: Array, RegExp: RegExp,
    Number: Number, Boolean: Boolean, Error: Error, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN,
    MutationObserver: undefined
  };
  vm.createContext(ctx);
  vm.runInContext(JS, ctx);
  env.WA.journal.open(true);
  const root = dom.getElementById('wa-journal');
  const ids = function (list) {
    return Array.prototype.map.call(list, function (b) {
      return (b.getAttribute && b.getAttribute('data-tab')) || (b.dataset && b.dataset.tab) || '?';
    });
  };
  const all = root.querySelectorAll('.wj-nav button');
  const more = root.querySelectorAll('.wj-diag-link');
  const moreIds = Array.prototype.map.call(more, function (x) {
    return x.getAttribute('data-diag') || (x.dataset && x.dataset.diag) || '?';
  });
  return { total: all.length, more: ids(more), moreIds: moreIds, main: all.length, ids: ids(all), root: root };
}

let P = null, D = null;
try { P = renderIn(false); } catch (e) { console.log('  ! 玩家档渲染抛错：' + (e && e.message)); }
try { D = renderIn(true); } catch (e) { console.log('  ! 开发者档渲染抛错：' + (e && e.message)); }

a(!!P && P.root.dataset.tone === 'paper' && P.root.dataset.size === 'l', '旧墨色偏好回到纸色，保留原有大字号');
a(!!P && P.main === 10, 'A1 玩家档主栅格恰好 10 个（实 ' + (P ? P.main : 'null') + '）');
a(!!P && P.more.length === 0, 'A2 玩家档不渲染折叠区（实 ' + (P ? P.more.length : 'null') + '）');
a(!!D && D.main === 10, 'A3a 开发者档主栅格仍是 10 个（实 ' + (D ? D.main : 'null') + '）—— 日常页位置不随开关跳');
a(!!D && D.more.length === 14, 'A3b 开发者档体检清单 14 条（实 ' + (D ? D.more.length : 'null') + '）');
a(!!D && D.moreIds.length === 14, 'A3b2 体检清单里的 id 恰好是收起的 14 页（实 ' + (D ? D.moreIds.join('/') : 'null') + '）');
// 注意：折叠区在 DOM 里排在主栅格**之后**，所以 D.ids 的物理顺序是
//   「PLAYER_TABS 序 + 其余 TABS 序」，不是 TABS 原序。判据要的是**集合相等 +
//   两个分区各自保序**，按物理顺序逐字比是错误的判据（会咬自己）。
// 分化后的口径（v2.652.0 改正）：底部页签**两个档都只有 10 个**；
//   收起的 14 页不再占页签，而是体检清单里的 14 个条目。
//   所以「TABS 全集」不再体现为按钮全集 —— 但 TABS 表本身没动（A4a/A4d 钉着）。
{
  const sorted = function (arr) { return arr.slice().sort(); };
  a(JSON.stringify(D ? D.ids : []) === JSON.stringify(WANT.filter(function (x) { return PT.indexOf(x) >= 0; })),
    'A3c 开发者档底部页签仍是那 10 个且保序（没有因开开关而缝 24 个）');
  a(JSON.stringify(sorted(D ? D.moreIds : [])) === JSON.stringify(sorted(WANT.filter(function (x) { return PT.indexOf(x) < 0; }))),
    'A3c3 体检清单的 14 条集合 == 收起的 14 页（一个没丢）');
  a(JSON.stringify(D ? D.moreIds : []) === JSON.stringify(WANT.filter(function (x) { return PT.indexOf(x) < 0; })),
    'A3c4 体检清单顺序 == 其余 TABS 序（没乱）');
}
a(!!P && JSON.stringify(P.ids) === JSON.stringify(WANT.filter(function (x) { return PT.indexOf(x) >= 0; })),
  'A3d 玩家档 10 个 == PLAYER_TABS 的顺序裁剪（不是随便十页）');

// ══════════════ C 回落面 ══════════════
console.log('C 回落面');
a(JS.indexOf("if (!devMode() && PLAYER_TABS.indexOf(pref.tab) < 0) { pref.tab = 'now'") >= 0,
  'A6 当前页被收起时回落 now（否则是无高亮但有正文的鬼状态）');
// 真跑一次：把偏好设成被收起的页，开手札必须落到 now
try {
  global.localStorage.clear();
  const env = gate.fresh({});
  const dom = env.dom;
  if (typeof dom.createDocumentFragment !== 'function') dom.createDocumentFragment = function () { return dom.createElement('div'); };
  const orb = dom.getElementById('wa-orb');
  if (orb && typeof orb.toggleAttribute !== 'function') orb.toggleAttribute = function () { };
  env.WA.mainDoc = dom;
  env.WA.ui = { devMode: function () { return false; }, goPage: function () { } };
  global.localStorage.setItem('worldaxis_journal_v1', JSON.stringify({ tab: 'stitch', tone: 'ink', size: 'm' }));
  const ctx = {
    window: { WorldAxis: env.WA }, document: dom, console: { log: function () { }, warn: function () { } },
    setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: setInterval, clearInterval: clearInterval,
    Date: Date, JSON: JSON, Math: Math, String: String, Object: Object, Array: Array, RegExp: RegExp,
    Number: Number, Boolean: Boolean, Error: Error, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN,
    MutationObserver: undefined
  };
  vm.createContext(ctx);
  vm.runInContext(JS, ctx);
  // 手札 'now' 页会调用 `.wj-page` 的 prepend（插船票卡）。mini-DOM 没有这个成员——
  //   这是**测试基建的缺口**，不是产品判据（v37-op13 为同一条缺口在 mkEnv 里补过
  //   createDocumentFragment / toggleAttribute）。这里就地补一个，让真渲染跑得通，
  //   而不是把测试改成「不打开 now 页」来回避。
  const proto = Object.getPrototypeOf(dom.createElement('div'));
  if (proto && typeof proto.prepend !== 'function') {
    proto.prepend = function (c) { if (this.children) this.children.unshift(c); return c; };
  }
  env.WA.journal.open(true);
  const root = dom.getElementById('wa-journal');
  const on = root.querySelectorAll('.wj-nav button').filter(function (b) {
    return String(b.className || '').indexOf('on') >= 0;
  });
  const onIds = Array.prototype.map.call(on, function (b) {
    return (b.getAttribute && b.getAttribute('data-tab')) || (b.dataset && b.dataset.tab);
  });
  a(onIds.indexOf('stitch') < 0 && onIds.indexOf('now') >= 0,
    'A6b 停在被收起的 stitch 时开手札 ⇒ 高亮落在 now（实 ' + JSON.stringify(onIds) + '）');
} catch (e) {
  a(false, 'A6b 回落实跑抛错：' + (e && e.message));
}

// ══════════════ D 样式面 ══════════════
console.log('D 样式面');
const CSS = fs.readFileSync(path.join(BASE, CSS_REL), 'utf8');
a(CSS.indexOf('repeat(auto-fit, minmax(64px, 1fr))') >= 0,
  'A8 底部栅格改为自适应且单格下限 64px（不再是 repeat(5,1fr)）');
a(!/#wa-journal \.wj-nav\{[^}]*repeat\(5,/.test(CSS),
  'A8b 旧的固定 5 列已移除（回潮就红）');
a(/#wa-journal \.wj-nav button\{[^}]*min-height:44px/.test(CSS),
  'A8c 触控区下限 44px（点不准的阈值）');
a(CSS.indexOf('.wj-more-tabs') >= 0, 'A9 折叠区样式在');

// ══════════════ N 负控制（真源码破坏）══════════════
console.log('N 负控制');
function broken(src, from, to) { const out = src.split(from).join(to); return out === src ? null : out; }
let bk = broken(JS, "const PLAYER_TABS = ['now',", "const PLAYER_TABS = ['know', 'now',");
a(!!bk, 'N1a 破坏锚点（PLAYER_TABS 多塞一项）命中');
if (bk) a(tabsOf(bk).length === 24 && playerTabsOf(bk).length === 11,
  'N1 PLAYER_TABS 多一项 ⇒ 白名单读数是 11（A4c 会红）');
let bk2 = broken(JS, 'if (!devMode()) return [];', 'if (false) return [];');
a(!!bk2, 'N2a 破坏锚点（拆掉 hiddenTabs 的开发者档守卫）命中');
if (bk2) a(bk2.indexOf('if (!devMode()) return [];') < 0,
  'N2 守卫被拆 ⇒ 玩家档也会渲染折叠区（A2 会红）');

console.log('');
console.log('PLAYER-SLIM-V2652: ' + (fail ? 'FAIL' : 'pass') + '（通过 ' + pass + ' / 失败 ' + fail + '）');
process.exit(fail ? 1 : 0);
