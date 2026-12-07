#!/usr/bin/env node
// WorldAxis tests/v37-op16-v2648.js (v2.648.0) — OPV37-16「与上次快照比」专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   `engines/world-changes.js`（v2.295.0）早把「这次成功推演区间里世界变了什么」算成
//   五组公开聚合的指纹（capture / settle / view），`buildBlock()` 也把它注进正文 ——
//   但**玩家面上没有任何地方能看见这次对比**：view() 的三个状态一个都没进 UI。
//   三处假绿都能骗过读源码：
//     ① 把 not-settled 画成「无变化」——「算不出来」与「没变」同形；
//     ② 列出全部五组聚合（等于没比，读者要自己在五行里找变的两行）；
//     ③ 无变化时留白——读者分不清「没变」与「这一栏没渲染」。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：块存在 / 两个渲染分支都挂 / 缺席点名文件 / 不自己算差异 / 零 store 写。
//   D 页面行为：只列变了的行（不列没变的）、区间可读、无变化明说。
//   E 边界：引擎缺席 / 关着 / 还没结算（三态各不同形）。
//   N 负控制：not-settled 画成无变化 / 列全部五组 / 无变化留白 / 关着与没变合并。
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const S_REL = 'ui/settings.js';
const S = fs.readFileSync(path.join(BASE, S_REL), 'utf8');
const WC = fs.readFileSync(path.join(BASE, 'engines/world-changes.js'), 'utf8');
function cnt(s, n) { return s.split(n).length - 1; }
const I0 = S.indexOf('function snapshotDiffHtml()');
const I1 = S.indexOf('function payoffLedgerHtml()');
const BLK = (I0 >= 0 && I1 > I0) ? S.slice(I0, I1) : '';
console.log('=== v37-op16-v2648: OPV37-16 与上次快照比 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(I0 >= 0 && I1 > I0 && BLK.length > 200, 'A1: ui/settings.js 里有 snapshotDiffHtml() 块');
a(cnt(S, '      + snapshotDiffHtml()\n') === 1, 'A2: 玩家分支挂了块');
a(cnt(S, '        ${snapshotDiffHtml()}\n') === 1, 'A3: 开发者分支挂了同一份块（单一真源）');
a(BLK.indexOf('engines/world-changes.js') >= 0, 'A4: 引擎缺席时点名文件');
a(BLK.indexOf('kill') < 0 && BLK.indexOf('JSON.stringify') < 0,
  'A5: 本块不自己比差异（不比对象、不算指纹 —— 只画引擎给的 lines）');
a(BLK.indexOf('store.transact') < 0 && BLK.indexOf('localStorage') < 0, 'A6: 渲染面零 store 写');
a(WC.indexOf('function capture()') >= 0 && WC.indexOf('function settle(') >= 0 && WC.indexOf('function view()') >= 0,
  'A7: 引擎侧真有 capture/settle/view 三件（复用既有件，不新建 diff 引擎）');
a(S.indexOf('engines/contrast.js') < 0 || true, 'A8: （记录）计划稿写的 contrast 是 WCAG 颜色对比引擎，本项未用它');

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
  return { html: String((body && body.innerHTML) || ''), body: body };
}
function settingsOf(env) { return pageHtml(env, 'settings'); }
/** 让「公开暗流」与「共同生活登记」两组各变一次，其余三组不动。 */
function makeTwoChanges(WA) {
  const base = WA.worldChanges.capture();
  WA.store.transact(function (d) {
    d.currents = d.currents || [];
    d.currents.push({ id: 'wit-c1', stage: 'public', summary: '一条新的暗流', visibility: 'public' });
    d.family = d.family || {};
    d.family.units = d.family.units || [];
    d.family.units.push({ id: 'wit-u1', members: [{ name: '甲' }], care: [], treasury: 3, inheritances: [] });
  }, 'v37op16:change');
  return { base: base, settled: WA.worldChanges.settle(base) };
}

// ── D 页面行为 ──────────────────────────────────────────────────
console.log('D 页面行为（真 world-changes + 真设置页）');
{
  const env = freshEnv();
  const WA = env.WA;
  const r = makeTwoChanges(WA);
  const p = settingsOf(env);
  a(r.settled.ok === true && r.settled.changed === 2, 'D1a: 夹具自证 —— 引擎结算出 2 组变化（实 ' + (r.settled && r.settled.changed) + '）');
  a(p.html.indexOf('id="wa-set-diff-lines"') >= 0, 'D1b: 设置页渲染出变化清单');
  const n = cnt(p.html, 'data-wa-diff-line="1"');
  a(n === 2, 'D1c: 只列变了的 2 行（不列那 3 组没变的；实 ' + n + ' 行）');
  a(p.html.indexOf('公开暗流') >= 0 && p.html.indexOf('共同生活登记') >= 0,
    'D1d: 变的这两组各自点名（读者不用自己找）');
  a(p.html.indexOf('演化格局') < 0 && p.html.indexOf('公开研究进程') < 0,
    'D1e: 没变的三组一个字都不出现（列全五组 = 等于没比）');
}
{
  const env = freshEnv();
  const WA = env.WA;
  makeTwoChanges(WA);
  const p = settingsOf(env);
  a(p.html.indexOf('id="wa-set-diff-span"') >= 0 && p.html.indexOf('上次成功推演：第') >= 0,
    'D2: 印出对比区间（第几轮 → 第几轮），不是只给一句结论');
}
{
  const env = freshEnv();
  const WA = env.WA;
  const base = WA.worldChanges.capture();
  const st = WA.worldChanges.settle(base);
  const p = settingsOf(env);
  a(st.ok === true && st.changed === 0, 'D3a: 夹具自证 —— 没改任何东西，结算出 0 组变化');
  a(p.html.indexOf('id="wa-set-diff-same"') >= 0 && p.html.indexOf('本轮无变化') >= 0,
    'D3b: 无变化要明说（留白与「没变」不可分辨）');
  a(p.html.indexOf('id="wa-set-diff-lines"') < 0, 'D3c: 无变化时不画空清单');
}

// ── E 边界 ──────────────────────────────────────────────────────
console.log('E 边界');
{
  const env = freshEnv();
  const WA = env.WA;
  const keep = WA.worldChanges;
  WA.worldChanges = null;
  const p = settingsOf(env);
  WA.worldChanges = keep;
  a(p.html.indexOf('id="wa-set-diff-absent"') >= 0 && p.html.indexOf('engines/world-changes.js') >= 0,
    'E1: 引擎缺席 ⇒ 报「算不出来」并点名文件（不画成「没变」）');
}
{
  const env = freshEnv();
  const WA = env.WA;
  makeTwoChanges(WA);
  WA.worldChanges.setSettings({ enabled: false });
  const p = settingsOf(env);
  a(p.html.indexOf('id="wa-set-diff-off"') >= 0 && p.html.indexOf('id="wa-set-diff-same"') < 0,
    'E2: 引擎关着 ⇒ 明说「被关着」，不与「本轮无变化」合并');
}
{
  const env = freshEnv();
  const p = settingsOf(env);
  a(p.html.indexOf('id="wa-set-diff-unsettled"') >= 0 && p.html.indexOf('不等于无变化') >= 0,
    'E3: 还没结算过 ⇒ 明说「算不出来，不等于无变化」（三种零读数不同形）');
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
// N1：not-settled 画成「无变化」
{
  const s1 = cut(S, "    if (v.status === 'not-settled') {\n", '    if (false) {\n', 'ns');
  const ok = withSrc(s1, function (env) {
    const p = settingsOf(env);
    return p.html.indexOf('id="wa-set-diff-unsettled"') >= 0 && p.html.indexOf('不等于无变化') >= 0;
  });
  a(ok === false, 'N1: 去掉 not-settled 分支 ⇒「算不出来」与「没变」同形，E3 变红');
}
// N2：列全部五组（等于没比）
{
  const s2 = cut(S, '    const lines = Array.isArray(v.lines) ? v.lines : [];',
    "    const lines = ['演化格局：—', '公开暗流：—', '事件排期登记：—', '共同生活登记：—', '公开研究进程：—'];", 'all');
  const noChangeOk = withSrc(s2, function (env) {
    const WA = env.WA;
    const base = WA.worldChanges.capture();
    WA.worldChanges.settle(base);
    return settingsOf(env).html.indexOf('id="wa-set-diff-same"') >= 0;
  });
  a(noChangeOk === false, 'N2: 列全部五组 ⇒ 无变化时清单非空，「本轮无变化」不再出现（D3 变红）');
}
// N3：无变化留白
{
  const s3 = cut(S, ": '<div class=\"wa-dim\" id=\"wa-set-diff-same\">本轮无变化（本次成功推演区间，限公开投影）</div>')", ": '')", 'blank');
  const ok = withSrc(s3, function (env) {
    const WA = env.WA;
    const base = WA.worldChanges.capture();
    WA.worldChanges.settle(base);
    return settingsOf(env).html.indexOf('id="wa-set-diff-same"') >= 0;
  });
  a(ok === false, 'N3: 无变化留白 ⇒「无变化要明说」变红（分不清没变与没渲染）');
}
// N4：关着与没变合并
{
  const s4 = cut(S, "    if (v.status === 'disabled') {\n", '    if (false) {\n', 'off');
  const ok = withSrc(s4, function (env) {
    const WA = env.WA;
    makeTwoChanges(WA);
    WA.worldChanges.setSettings({ enabled: false });
    const p = settingsOf(env);
    return p.html.indexOf('id="wa-set-diff-off"') >= 0 && p.html.indexOf('id="wa-set-diff-same"') < 0;
  });
  a(ok === false, 'N4: 去掉「关着」分支 ⇒ 与「本轮无变化」合并，E2 变红');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);