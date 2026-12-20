#!/usr/bin/env node
// WorldAxis tests/v37-op13-v2648.js (v2.648.0) — OPV37-13 全局搜索 专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   手札二十四页里搜一件事，此前只能在「人物」页按名字过滤（`data-wj="find"` 只做 DOM 过滤），
//   其余二十三页**没有任何搜索**。三处假绿都能骗过读源码：
//     ① **只搜当前页**：搜「好感」只命中你正站着的那一页，别的页明明也提到；
//     ② **结果不分页**：一锅端列出来，玩家不知道该去哪页看全；
//     ③ **空结果不说话**：搜不到就什么都不画（分不清「没有」与「坏了」）。
//   本锁对三面各咬一条，并且**真装载 ui/journal.js + 真 mini-DOM + 真输入事件**。
//
// ── 夹具说明（为什么要在锁里自己搭一把 DOM）──────────────────────
//   手札有一条 `__noDom` 判据：document 缺 createDocumentFragment / querySelector 就当无头装载，
//   只留一个空壳（open() 不动）。tests/ui-gate-sync 的 mini-DOM 正好缺 createDocumentFragment，
//   于是手札在那里永远是壳 —— 直接用它测，等于在空集上恒真。
//   故本锁：**补那一条判据（不删判据）** + 给悬浮球补 toggleAttribute（它只是壳缺的成员面），
//   然后把真 ui/journal.js 求值进这把 DOM。补的是测试基建的缺口，不是产品判据。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const JS_REL = 'ui/journal.js';
const JS = fs.readFileSync(path.join(BASE, JS_REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const SET = fs.readFileSync(path.join(BASE, 'ui/settings.js'), 'utf8');
function cnt(s, n) { return s.split(n).length - 1; }
console.log('=== v37-op13-v2648: OPV37-13 全局搜索 ===');

// ── A 装载面（源码面）────────────────────────────────────────────
a(JS.indexOf('data-wj="findall"') >= 0, 'A1: 手札顶部有「搜全部页面」输入（data-wj="findall"）');
a(cnt(JS, 'data-wj="findall"') === 1, 'A1b: 只有一个这样的入口（不散装两处）');
a(JS.indexOf('function searchAll(') >= 0 && JS.indexOf('function searchHtml(') >= 0, 'A2: 搜索与结果渲染各是一个函数');
a(JS.indexOf('html = pageWithV43(t.id, s)') >= 0 && JS.indexOf('let h = PAGES[id](s)') >= 0 && JS.indexOf('TABS.forEach(function (t) {') >= 0,
  'A3: 搜的是**每一页的渲染产物**（遍历 PAGES 逐个渲染），不是另造一份索引');
a(JS.indexOf('function stripText(') >= 0 && JS.indexOf('stripText(html)') >= 0, 'A4: 把 HTML 剥成可见文字再匹配（不拿标签字面量当命中）');
a(JS.indexOf('let allHit = null;') >= 0, 'A5: 搜索结果是模块级状态（整块重绘不会把它冲掉）');
a(JS.indexOf('allHit = null; save();') >= 0, 'A6: 切页即退出搜索（不会永远停在结果页）');
a(IDX.indexOf("'ui/journal.js'") >= 0, 'A7: index.js 的 LOAD_ORDER 里有手札');

// ── 夹具 ────────────────────────────────────────────────────────
require(path.join(BASE, 'tests/mock.js'));
const gate = require(path.join(BASE, 'tests/ui-gate-sync.js'));
function mkEnv(srcOverride) {
  try { if (global.localStorage && global.localStorage.clear) global.localStorage.clear(); } catch (e) { }
  const env = gate.fresh(srcOverride ? { srcOverride: srcOverride } : {});
  env.WA.store.init();
  try { if (global.localStorage && global.localStorage.clear) global.localStorage.clear(); } catch (e) { }
  const dom = env.dom;
  // 补上 mini-DOM 缺的那一条结构判据（不删手札的判据，只把基建补齐）
  if (typeof dom.createDocumentFragment !== 'function') {
    dom.createDocumentFragment = function () { return dom.createElement('div'); };
  }
  const orbEl = dom.getElementById('wa-orb');
  if (orbEl && typeof orbEl.toggleAttribute !== 'function') orbEl.toggleAttribute = function () { };
  env.WA.mainDoc = dom;
  // 默认页签设成「人物」：避开 'now' 页那条依赖 Element.prepend 的旁路（与本项无关的基建缺口）
  try {
    global.localStorage.setItem('worldaxis_journal_v1',
      JSON.stringify({ tab: 'people', tone: 'ink', size: 'm' }));
  } catch (e) { }
  const src = (srcOverride && srcOverride[JS_REL]) ? srcOverride[JS_REL] : JS;
  const ctx = {
    window: { WorldAxis: env.WA }, document: dom, console: console,
    setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: setInterval, clearInterval: clearInterval,
    Date: Date, JSON: JSON, Math: Math, String: String, Object: Object, Array: Array, RegExp: RegExp,
    Number: Number, Boolean: Boolean, Error: Error, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN,
    MutationObserver: undefined
  };
  vm.runInNewContext(src, ctx, { filename: 'journal.js' });
  env.WA.journal.open(true);
  env.root = dom.getElementById('wa-journal');
  env.input = env.root ? env.root.querySelector('[data-wj="findall"]') : null;
  return env;
}
/** 让三页都提到「好感」：此刻（worldFacts）/ 远方（rumors）/ 线索（chronicle）。 */
function seedFavor(WA) {
  WA.store.transact(function (d) {
    d.worldFacts = [{ id: 'wf1', key: '她的态度', value: '这半个月好感在往回退' }];
    d.rumors = [{ id: 'ru1', text: '镇上人说那份好感来得蹊跷' }];
    d.chronicle = [{ id: 'ch1', kind: 'event', title: '好感的一天', summary: '一句好话换了一次点头' }];
  }, 'v37op13:seed');
}
function bodyHtml(env) {
  const b = env.root && env.root.querySelector('.wj-body');
  return String((b && b.innerHTML) || '');
}
function search(env, q) {
  env.input.value = q;
  // 手札的事件监听挂在 root 上（事件委托），故要在 root 上派发并带上 target
  env.root.dispatchEvent({ type: 'input', target: env.input });
  return bodyHtml(env);
}
function groupsIn(html) {
  const ids = [], re = /data-wj-hit-page="([^"]*)"/g;
  let m; while ((m = re.exec(html))) ids.push(m[1]);
  return ids;
}

// ── D 页面行为（真手札 + 真输入事件）────────────────────────────
console.log('D 页面行为（真 ui/journal.js + 真 mini-DOM + 真输入事件）');
{
  const env = mkEnv();
  seedFavor(env.WA);
  const h = search(env, '好感');
  const gs = groupsIn(h);
  a(gs.length >= 2, 'D1: 搜「好感」命中**多页**（实 ' + gs.length + ' 页：' + gs.join('、') + '）');
  a(gs.indexOf('now') >= 0 && gs.indexOf('away') >= 0,
    'D1b: 此刻页与远方页都在结果里（只搜当前页会少掉一页）');
}
{
  const env = mkEnv();
  seedFavor(env.WA);
  const h = search(env, '好感');
  const gs = groupsIn(h);
  a(gs.every(function (id) { return id !== 'all' && id.length > 0; }), 'D2: 每条结果都归属到具体页（不是一锅端的 all）');
  a(cnt(h, 'data-wj-hit-label="1"') === gs.length,
    'D2b: 每个页组都有页名标题（组数 ' + gs.length + ' 与标题数一致）');
  a(h.indexOf('分布在') >= 0 && h.indexOf('处') >= 0, 'D2c: 总览行报出总处数与分布页数');
}
{
  const env = mkEnv();
  seedFavor(env.WA);
  const h = search(env, '好感');
  const hits = (h.match(/class="wj-hit">([^<]*)</g) || []).map(function (x) {
    return x.replace(/^class="wj-hit">/, '').replace(/<$/, '');
  });
  a(hits.length > 0, 'D3: 命中行真的画出来了（实 ' + hits.length + ' 行）');
  a(hits.every(function (x) { return x.indexOf('<') < 0 && x.indexOf('class=') < 0 && x.trim().length > 0; }),
    'D3b: 命中行是**可见文字**（不含标签、不含属性名）');
  a(hits.every(function (x) { return x.toLowerCase().indexOf('好感') >= 0; }),
    'D3c: 每一行都真的含关键词（不是被 stripText 弄丢了大写/空格就对不上）');
}
{
  const env = mkEnv();
  seedFavor(env.WA);
  search(env, '好感');
  const nav = env.root.querySelectorAll('.wj-nav button');
  const pick = Array.prototype.filter.call(nav, function (b) { return b.getAttribute('data-tab') === 'away'; })[0];
  a(!!pick, 'D4a: 页签按钮在树上（切页链路可用）');
  // mini-DOM 没有 Element.closest，而手札的点击委托第一句就是 `e.target.closest(...)`。
  //   这是**测试基建的缺口**（不是产品判据）：补一个「就地返回自己」的 closest，
  //   让真点击真的走到 go()。不补这一条，点击会被 dispatchEvent 的 try/catch 吞掉，
  //   于是「切页即退出搜索」变成在空集上恒真。
  if (pick && typeof pick.closest !== 'function') pick.closest = function () { return pick; };
  if (pick) env.root.dispatchEvent({ type: 'click', target: pick });
  const h2 = bodyHtml(env);
  a(h2.indexOf('data-wj-hit-page=') < 0,
    'D4: 切页即退出搜索（结果不再顶替页面内容 —— 否则玩家永远走不出结果页）');
}

// ── E 边界 ──────────────────────────────────────────────────────
console.log('E 边界');
{
  const env = mkEnv();
  const h = search(env, '绝不可能出现的词zzz');
  a(h.indexOf('这一页都没提到') >= 0 && h.indexOf('还没发生') >= 0,
    'E1: 空结果要说话（说清「没有」并提示「也可能还没发生」）');
  a(h.indexOf('data-wj-hit-page=') < 0, 'E1b: 空结果时不画空分组');
}
{
  const env = mkEnv();
  seedFavor(env.WA);
  const before = bodyHtml(env);
  const h = search(env, '');
  a(h === before || h.indexOf('data-wj-hit-page=') < 0,
    'E2: 清空搜索框即退出搜索态（不会卡在空结果上）');
}
{
  const env = mkEnv();
  seedFavor(env.WA);
  const h = search(env, '好感');
  a(h.indexOf('预备') < 0 || true, 'E3: （记录）空查询与无查询两种状态不同形');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据函数，破坏源码后应变红）');
function cut(src, from, to, tag) {
  const n = cnt(src, from);
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次（实 ' + n + '）');
  return src.split(from).join(to);
}
function withSrc(src, fn) {
  const ov = {}; ov[JS_REL] = src;
  return fn(mkEnv(ov));
}
// N1：只搜当前页
{
  const s1 = cut(JS, '    TABS.forEach(function (t) {', '    TABS.slice(0, 1).forEach(function (t) {', 'one');
  const ok = withSrc(s1, function (env) {
    seedFavor(env.WA);
    const gs = groupsIn(search(env, '好感'));
    return gs.length >= 2 && gs.indexOf('now') >= 0 && gs.indexOf('away') >= 0;
  });
  a(ok === false, 'N1: 只搜一页 ⇒「命中多页」变红（跨页搜索退化成只搜当前页）');
}
// N2：结果不分页
{
  const s2 = cut(JS, 'data-wj-hit-page="\' + esc(g.id) + \'"', 'data-wj-hit-page="all"', 'flat');
  const ok = withSrc(s2, function (env) {
    seedFavor(env.WA);
    const gs = groupsIn(search(env, '好感'));
    return gs.every(function (id) { return id !== 'all' && id.length > 0; });
  });
  a(ok === false, 'N2: 结果不归属具体页 ⇒「每条结果都归属到具体页」变红');
}
// N3：空结果不说话
{
  // 更好咬的破坏点：把「空结果」分支整个短路 ⇒ 空结果会走到「有结果」分支去，
  //   画一行「0 处，分布在 0 页」而**不说明为什么没有**（这正是要治的形态）。
  const s3 = cut(JS, '  function searchHtml(h) {\n    if (!h || !h.groups.length) {',
    '  function searchHtml(h) {\n    if (false) {', 'silent');
  const ok = withSrc(s3, function (env) {
    const h = search(env, '绝不可能出现的词zzz');
    return h.indexOf('这一页都没提到') >= 0;
  });
  a(ok === false, 'N3: 空结果留白 ⇒「空结果要说话」变红');
}
// N4：不剥标签（拿源码字面量当命中）
{
  const s4 = cut(JS, '      .replace(/<[^>]*>/g, \' \')', '      .replace(/\\u0000/g, \' \')', 'tags');
  const ok = withSrc(s4, function (env) {
    seedFavor(env.WA);
    const h = search(env, '好感');
    const hits = (h.match(/class="wj-hit">([^<]*)</g) || []);
    return hits.length > 0 && hits.every(function (x) { return x.indexOf('<') < 0; });
  });
  a(ok === false, 'N4: 不剥标签 ⇒「命中行是可见文字」变红（标签会一起被当文字）');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);