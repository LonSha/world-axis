#!/usr/bin/env node
// WorldAxis tests/v37-op17-v2648.js (v2.648.0) — OPV37-17 使用读数面升级 专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   `core/usage-meter.js`（R339）已经在本机记下「哪几页被打开过、各自几次」，
//   但设置页那段读数**只报聚合数**（打开过几页 / 最多的一页几次）—— 玩家读完仍然
//   不知道自己常用哪几页、哪几页从没打开过。四处假绿都能骗过读源码：
//     ① **页名另造一份映射表**：页 id → 中文名抄第二份，PAGES 一改就静默漂移；
//     ② **「没记」画成「0」**：读数模块缺席时显示「你从不打开任何页」；
//     ③ **只报不改变成偷偷改**：渲染顺手记一笔 / 顺手关掉冷页（玩家没同意）；
//     ④ **两张名单有交集**：既在「常用」又在「从没打开过」，自相矛盾。
//   本锁对四面各咬一条，并且**用真 usage-meter + 真面板页签 + 真设置页**。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：块存在 / 两分支都挂 / 缺席点名文件 / 零写 / 页名不来自第二份表。
//   D 页面行为：常用榜排序与中文页名、冷页名单 = 页签 − 已打开、两名单互斥、
//               只报不改（渲染前后 usageMeter.read() 一字不差 + 页签数不变）。
//   E 边界：读数模块缺席 / 一次都没切页 / 页签读不到。
//   N 负控制：常用不排序 / 冷页不减已打开 / 渲染偷记一笔 / 缺席显示成「从不打开」。
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const S_REL = 'ui/settings.js';
const S = fs.readFileSync(path.join(BASE, S_REL), 'utf8');
const UM = fs.readFileSync(path.join(BASE, 'core/usage-meter.js'), 'utf8');
const PANEL = fs.readFileSync(path.join(BASE, 'ui/panel.js'), 'utf8');
function cnt(s, n) { return s.split(n).length - 1; }
const I0 = S.indexOf('function usageWhatIUseHtml()');
const I1 = S.indexOf('function snapshotDiffHtml()');
const I2 = S.indexOf('function tabLabelMap()');
const BLK = (I0 >= 0 && I1 > I0) ? S.slice(I0, I1) : '';
const TBLK = (I2 >= 0 && I0 > I2) ? S.slice(I2, I0) : '';
console.log('=== v37-op17-v2648: OPV37-17 我常用什么 / 我从不打开什么 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(I0 >= 0 && BLK.length > 300, 'A1: ui/settings.js 里有 usageWhatIUseHtml() 块');
a(cnt(S, '      + usageWhatIUseHtml()\n') === 1, 'A2: 玩家分支挂了块');
a(cnt(S, '        ${usageWhatIUseHtml()}\n') === 1, 'A3: 开发者分支挂了同一份块（单一真源）');
a(BLK.indexOf('core/usage-meter.js') >= 0, 'A4: 读数模块缺席时点名文件');
a(BLK.indexOf('store.transact') < 0 && BLK.indexOf('localStorage') < 0 && BLK.indexOf('bumpPage') < 0,
  'A5: 本块零写：不写存档、不写本机读数、不自己记一笔');
a(TBLK.indexOf('.wa-tab[data-page]') >= 0 && TBLK.indexOf('label:') < 0 && TBLK.indexOf("'概览'") < 0,
  'A6: 页名只从面板页签（.wa-tab[data-page]）读 —— 不抄第二份 id→中文名映射表');
a(PANEL.indexOf('data-page="${p.id}"') >= 0, 'A7: 页签确实带 data-page 属性（A6 的读法有落点）');
a(UM.indexOf('function read()') >= 0 && UM.indexOf('pages: Object.assign') >= 0, 'A8: 引擎侧真有 read()/pages 直方图（不是本页自造）');

// ── 夹具 ────────────────────────────────────────────────────────
require(path.join(BASE, 'tests/mock.js'));
const gate = require(path.join(BASE, 'tests/ui-gate-sync.js'));
function freshEnv(ov) {
  try { if (global.localStorage && global.localStorage.clear) global.localStorage.clear(); } catch (e) { }
  const env = gate.fresh(ov ? { srcOverride: ov } : {});
  env.WA.store.init();
  try { if (global.localStorage && global.localStorage.clear) global.localStorage.clear(); } catch (e) { }
  return env;
}
function pageHtml(env, page) {
  const WA = env.WA, dom = env.dom;
  const panel = dom.getElementById('wa-panel');
  if (WA.ui && typeof WA.ui.open === 'function') WA.ui.open();
  if (WA.ui && typeof WA.ui.goPage === 'function') WA.ui.goPage(page);
  const body = panel.querySelector('.wa-body');
  return { html: String((body && body.innerHTML) || ''), body: body, panel: panel };
}
function settingsOf(env) { return pageHtml(env, 'settings'); }
/** 从渲染产物里取某个 id 的整行文字（到下一个 '</div>' 为止）。 */
function lineOf(html, id) {
  const i = html.indexOf('id="' + id + '"');
  if (i < 0) return '';
  const j = html.indexOf('</div>', i);
  return html.slice(i, j < 0 ? html.length : j);
}
/** 页签 id 清单：与产品同一个选择器（.wa-tab[data-page]），不用正则数 class
    —— 有些页签会被控制台加上 wc-pinned 之类的附加 class，正则 `class="wa-tab"` 会漏数。 */
function tabIds(env) {
  const panel = env.dom.getElementById('wa-panel');
  const out = [];
  try {
    Array.prototype.forEach.call(panel.querySelectorAll('.wa-tab[data-page]'), function (t) {
      out.push(t.getAttribute('data-page'));
    });
  } catch (e) { /* 取不到就当空表 */ }
  return out;
}

// ── D 页面行为 ──────────────────────────────────────────────────
console.log('D 页面行为（真 usage-meter + 真面板页签 + 真设置页）');
{
  const env = freshEnv();
  const WA = env.WA;
  WA.usageMeter.bumpPage('people');
  WA.usageMeter.bumpPage('people');
  WA.usageMeter.bumpPage('people');
  WA.usageMeter.bumpPage('overview');
  WA.usageMeter.bumpPage('overview');
  const p = settingsOf(env);
  const hot = lineOf(p.html, 'wa-set-use-hot');
  a(hot.indexOf('人物（3 次）') >= 0 && hot.indexOf('概览（2 次）') >= 0,
    'D1a: 常用榜用中文页名 + 次数（实「' + hot.replace(/^[^>]*>/, '').slice(0, 60) + '」）');
  a(hot.indexOf('人物（3 次）') < hot.indexOf('概览（2 次）'),
    'D1b: 按次数降序（3 次的排在 2 次的前面）');
  a(hot.indexOf('overview') < 0 && hot.indexOf('people') < 0, 'D1c: 不拿内部 id 冒充页名');
}
{
  const env = freshEnv();
  const WA = env.WA;
  WA.usageMeter.bumpPage('people');
  const p = settingsOf(env);
  const cold = lineOf(p.html, 'wa-set-use-cold');
  const m = WA.usageMeter.read();
  const total = Number((cold.match(/从没打开过 (\d+) 页/) || [])[1]);
  const wantCold = tabIds(env).length - Object.keys(m.pages).length;
  a(total > 0 && total === wantCold,
    'D2a: 冷页条数 = 页签总数(' + tabIds(env).length + ') − 已打开(' + Object.keys(m.pages).length + ') = ' + wantCold + '（实 ' + total + ' 条）');
  a(cold.indexOf('人物') < 0, 'D2b: 刚打开过的「人物」不在冷页名单里（名单真的减过）');
  a(cold.indexOf('概览') >= 0, 'D2c: 一次没打开的「概览」在冷页名单里');
}
{
  const env = freshEnv();
  const WA = env.WA;
  WA.usageMeter.bumpPage('people');
  WA.usageMeter.bumpPage('overview');
  const p = settingsOf(env);
  const hot = lineOf(p.html, 'wa-set-use-hot');
  const cold = lineOf(p.html, 'wa-set-use-cold');
  a(hot.length > 0 && cold.length > 0 && hot.indexOf('人物') >= 0 && cold.indexOf('人物') < 0
    && hot.indexOf('概览') >= 0 && cold.indexOf('概览') < 0,
    'D3a: 两张名单互斥 —— 常用里的页一个都不出现在「从没打开过」里');
  a(p.html.indexOf('这里只报不改') >= 0 && p.html.indexOf('不会自动关掉或隐藏任何一页') >= 0,
    'D3b: 建议里明说「只报不改」（不替玩家关页）');
}
{
  const env = freshEnv();
  const WA = env.WA;
  WA.usageMeter.bumpPage('people');
  const before = JSON.stringify(WA.usageMeter.read());
  const tabsBefore = tabIds(env).length;
  settingsOf(env);
  const after = JSON.stringify(WA.usageMeter.read());
  const tabsAfter = tabIds(env).length;
  a(before === after,
    'D3c: 渲染这一栏**没有动读数**（前后一字不差 —— 只报不改的真判据）');
  a(tabsBefore === tabsAfter && tabsAfter > 0,
    'D3d: 页签数量不变（没有偷偷藏页 / 关页）');
}

// ── E 边界 ──────────────────────────────────────────────────────
console.log('E 边界');
{
  const env = freshEnv();
  const WA = env.WA;
  const keep = WA.usageMeter;
  WA.usageMeter = null;
  const p = settingsOf(env);
  WA.usageMeter = keep;
  const l = lineOf(p.html, 'wa-set-use-absent');
  a(l.indexOf('core/usage-meter.js') >= 0 && l.indexOf('读不到') >= 0 && l.indexOf('从来不打开') >= 0,
    'E1: 读数模块缺席 ⇒ 点名文件并说「读不到」，不写成「你从不打开任何页」');
}
{
  const env = freshEnv();
  const p = settingsOf(env);
  const hot = lineOf(p.html, 'wa-set-use-hot');
  const cold = lineOf(p.html, 'wa-set-use-cold');
  a(hot.indexOf('还没有切换过页面') >= 0, 'E2a: 一次都没切过页 ⇒ 常用榜说「算不出来」，不画空榜');
  a(cold.indexOf('还没有切过页') >= 0 && cold.indexOf('从没打开过') < 0,
    'E2b: 「一次都没切」≠「每一页都没打开」（两件事不同形）');
}
{
  const env = freshEnv();
  const WA = env.WA;
  WA.usageMeter.bumpPage('people');
  const keepDoc = WA.mainWin.document;
  WA.mainWin.document = { getElementById: function () { return null; } };
  let html = '';
  try { html = WA.uiSettings.render(); } finally { WA.mainWin.document = keepDoc; }
  const cold = lineOf(html, 'wa-set-use-cold');
  const hot = lineOf(html, 'wa-set-use-hot');
  a(cold.indexOf('页名读不到') >= 0, 'E3a: 页签读不到 ⇒ 明说「页名读不到」，不退回内部 id 冒充页名');
  a(hot.indexOf('people') >= 0, 'E3b: 但次数仍然照报（读不到的是页名，不是读数）');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据函数，破坏源码后应变红）');
function cut(src, from, to, tag) {
  const n = cnt(src, from);
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次（实 ' + n + '）');
  return src.split(from).join(to);
}
function withSrc(src, fn) {
  return fn(freshEnv({ 'ui/settings.js': src }));
}
// N1：常用不排序（按 id 字母序）
{
  const s1 = cut(S, "    const hot = openedIds.slice().sort(function (x, y) {\n      return (pages[y] - pages[x]) || (x < y ? -1 : 1);\n    }).slice(0, 3);",
    "    const hot = openedIds.slice().sort().slice(0, 3);", 'sort');
  const ok = withSrc(s1, function (env) {
    const WA = env.WA;
    WA.usageMeter.bumpPage('people'); WA.usageMeter.bumpPage('people'); WA.usageMeter.bumpPage('overview');
    const hot = lineOf(settingsOf(env).html, 'wa-set-use-hot');
    return hot.indexOf('人物（2 次）') >= 0 && hot.indexOf('人物（2 次）') < hot.indexOf('概览（1 次）');
  });
  a(ok === false, 'N1: 常用不排序 ⇒「按次数降序」变红');
}
// N2：冷页不减已打开
{
  const s2 = cut(S, '      const cold = allIds.filter(function (id) { return !Object.prototype.hasOwnProperty.call(pages, id); });',
    '      const cold = allIds.slice();', 'cold');
  const ok = withSrc(s2, function (env) {
    const WA = env.WA;
    WA.usageMeter.bumpPage('people');
    const cold = lineOf(settingsOf(env).html, 'wa-set-use-cold');
    return cold.indexOf('人物') < 0;
  });
  a(ok === false, 'N2: 冷页不减已打开 ⇒「两张名单互斥」变红（人都用过还在冷页里）');
}
// N3：渲染顺手记一笔（只报不改被破）
{
  const s3 = cut(S, '    const labels = tabLabelMap();\n',
    "    const labels = tabLabelMap();\n    try { WA.usageMeter.bumpPage('overview'); } catch (e) { }\n", 'mutate');
  const ok = withSrc(s3, function (env) {
    const WA = env.WA;
    WA.usageMeter.bumpPage('people');
    const before = JSON.stringify(WA.usageMeter.read());
    settingsOf(env);
    return before === JSON.stringify(WA.usageMeter.read());
  });
  a(ok === false, 'N3: 渲染时顺手记一笔 ⇒「前后读数一字不差」变红（改数据了）');
}
// N4：缺席显示成「从不打开」
{
  const s4 = cut(S, "id=\"wa-set-use-absent\">读数模块未装载（core/usage-meter.js 缺席）", 'id="wa-set-use-absent">你从来不打开任何页', 'absent');
  const ok = withSrc(s4, function (env) {
    const WA = env.WA;
    const keep = WA.usageMeter;
    WA.usageMeter = null;
    const l = lineOf(settingsOf(env).html, 'wa-set-use-absent');
    WA.usageMeter = keep;
    return l.indexOf('core/usage-meter.js') >= 0 && l.indexOf('读不到') >= 0;
  });
  a(ok === false, 'N4: 缺席画成「你从不打开任何页」⇒ E1 变红（「没记」与「记了是 0」同形）');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);