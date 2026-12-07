#!/usr/bin/env node
// WorldAxis tests/v37-op12-v2648.js (v2.648.0) — OPV37-12 伏笔台账（作者侧）专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   EXV37-16 把「埋了就要还」算成了一份**只有引擎自己看得见**的账（due / overdue /
//   unmeasured + 每条的 daysOver）。作者在设置页上从来没有地方能看到「我埋的哪几条
//   已经过期没还」。四处假绿都能骗过读源码：
//     ① **超期不置顶**：超期行混在普通行里，最该还的几条要翻着找；
//     ② **没定期限画成没超期**：`unmeasured` 并进「期内」，「算不出来」与「还没到」同形；
//     ③ **关着与没有同形**：`disabled` 时印「暂无伏笔」，读者以为本来就没埋；
//     ④ **点了不离场**：账记了、行还挂着，作者再点一次只会拿到 `already-paid`（看不见）。
//   本锁对四面各咬一条，并且**用真 payoff-deadline + 真设置页**渲染真 DOM。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：块存在 / 两个渲染分支都挂 / 缺席点名文件 / 不自己算超期 / 零 store 写。
//   D 页面行为：计数与引擎同源、超期整组置顶、daysOver 与引擎一致、没催收日单列、
//               点「标记回收」→ 引擎落账 + 行离场 + 计数改口。
//   E 边界：引擎缺席 / 引擎关着 / 没有超期 / 空台账。
//   N 负控制：不置顶 / 去掉没催收日组 / 关着与没有合并 / 点了不离场。
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const S_REL = 'ui/settings.js';
const S = fs.readFileSync(path.join(BASE, S_REL), 'utf8');
const ENG = fs.readFileSync(path.join(BASE, 'engines/payoff-deadline.js'), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const DAY = 24 * 60 * 60 * 1000;
console.log('=== v37-op12-v2648: OPV37-12 伏笔台账（作者侧）===');

// 块体：从 function payoffLedgerHtml() 到下一个顶层函数（playerSettingsHtml）
const I0 = S.indexOf('function payoffLedgerHtml()');
const I1 = S.indexOf('function playerSettingsHtml()');
const BLK = (I0 >= 0 && I1 > I0) ? S.slice(I0, I1) : '';
function cnt(s, n) { return s.split(n).length - 1; }

// ── A 装载面 ────────────────────────────────────────────────────
a(I0 >= 0 && I1 > I0 && BLK.length > 200, 'A1: ui/settings.js 里有 payoffLedgerHtml() 块（不是内联在别处的一段字符串）');
a(cnt(S, '      + payoffLedgerHtml()\n') === 1, 'A2: 玩家分支挂了块（作者默认看到的那个分支）');
a(cnt(S, '        ${payoffLedgerHtml()}\n') === 1, 'A3: 开发者分支挂了同一份块（单一真源，不写第二份 HTML）');
a(BLK.indexOf('engines/payoff-deadline.js') >= 0, 'A4: 引擎缺席时点名文件（说清是哪台没装载）');
a(BLK.indexOf('86400000') < 0 && BLK.indexOf('DAY_MS') < 0,
  'A5: 本块不自己换算「天」—— 超没超期只问引擎（页面不去猜日子）');
a(BLK.indexOf('.sort(') < 0, 'A6: 本块不重排超期行（引擎给什么顺序就画什么顺序，重排就是第二份判据）');
a(BLK.indexOf('store.transact') < 0 && BLK.indexOf('localStorage') < 0,
  'A7: 渲染面零 store 写（回收只走按钮 → 引擎的 pay）');
a(ENG.indexOf('function read(') >= 0 && ENG.indexOf('overdueRows') >= 0, 'A8: 引擎侧真有 read()/overdueRows 这一份读数（不是本页自造）');
a(IDX.indexOf("'ui/settings.js'") >= 0, 'A9: index.js 的 LOAD_ORDER 里有设置页（块跟着页走）');

// ── 夹具（真面板 + 真引擎，走本仓既有 tests/ui-gate-sync.js）────────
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
/** 种三棵种子：一棵超期、一棵期内、一棵没定催收日。走产品既有容器（foreshadowTree.trees）。 */
function seedThree(WA) {
  const now = Date.now();
  WA.store.transact(function (d) {
    d.foreshadowTree = d.foreshadowTree || {};
    d.foreshadowTree.trees = [
      { id: 'wit-live', title: '临期的约定', status: 'planted' },
      { id: 'wit-over', title: '断掉的剑', status: 'planted' },
      { id: 'wit-raw', title: '还没想好怎么还', status: 'dormant' }
    ];
  }, 'v37op12:seed');
  WA.payoffDeadline.deadline({ id: 'wit-over', days: 1, at: now - 5 * DAY });
  WA.payoffDeadline.deadline({ id: 'wit-live', days: 30, at: now });
  return now;
}
function settingsOf(env) { return pageHtml(env, 'settings'); }

// ── D 页面行为（真引擎 + 真设置页）────────────────────────────────
console.log('D 页面行为（真 payoff-deadline + 真设置页）');
{
  const env = freshEnv();
  const WA = env.WA;
  seedThree(WA);
  const r = WA.payoffDeadline.read();
  const p = settingsOf(env);
  a(p.html.indexOf('id="wa-set-payoff-counts"') >= 0, 'D1a: 设置页渲染出伏笔台账的计数行');
  const want = '共 ' + r.seeds + ' 棵种子 · 超期 ' + r.overdue + ' · 期内 ' + (r.due - r.overdue)
    + ' · 没定催收日 ' + r.unmeasuredCount + ' · 已还 ' + r.paid;
  a(p.html.indexOf(want) >= 0,
    'D1b: 计数与引擎 read() 逐项同源（期望「' + want + '」）');
}
{
  const env = freshEnv();
  const WA = env.WA;
  seedThree(WA);
  const p = settingsOf(env);
  const iOver = p.html.indexOf('id="wa-set-payoff-overdue"');
  const iUn = p.html.indexOf('id="wa-set-payoff-unmeasured"');
  a(iOver >= 0 && (iUn < 0 || iOver < iUn),
    'D2: 超期整组置顶 —— 超期组在「没定催收日」组之前（实 over=' + iOver + ' / un=' + iUn + '）');
  a(p.html.indexOf('data-overdue="1"') >= 0 && p.html.indexOf('data-overdue="1"') < (iUn < 0 ? 1e9 : iUn),
    'D2b: 每条超期行带 data-overdue="1"（置顶是可判的，不是靠顺序巧合）');
}
{
  const env = freshEnv();
  const WA = env.WA;
  seedThree(WA);
  const r = WA.payoffDeadline.read();
  const row = r.overdueRows[0] || {};
  const p = settingsOf(env);
  a(row.id === 'wit-over' && p.html.indexOf('超期 ' + row.daysOver + ' 天（期限 ' + row.days + ' 天）') >= 0,
    'D3: 超期天数取引擎的 daysOver（实 ' + row.daysOver + ' 天 / 期限 ' + row.days + ' 天），页面不自己减');
  a(p.html.indexOf('断掉的剑') >= 0, 'D3b: 超期行印的是种子标题（不是内部 id）');
}
{
  const env = freshEnv();
  const WA = env.WA;
  seedThree(WA);
  const p = settingsOf(env);
  const iUn = p.html.indexOf('id="wa-set-payoff-unmeasured"');
  a(iUn >= 0 && p.html.indexOf('data-overdue="0"') > iUn && p.html.indexOf('还没定催收日') > iUn,
    'D4: 没定催收日的种子单列一组，并明说「算不出来」（不并进期内）');
}
{
  const env = freshEnv();
  const WA = env.WA;
  seedThree(WA);
  settingsOf(env);
  const before = WA.payoffDeadline.read();
  const btn = env.dom.querySelector('[data-wa-payoff-pay="wit-over"]');
  a(!!btn, 'D5a: 超期行上有「标记回收」按钮（真 DOM 节点，不是字符串）');
  if (btn) btn.click();
  const after = WA.payoffDeadline.read();
  a(after.paid === before.paid + 1 && after.overdue === before.overdue - 1,
    'D5b: 点完引擎真的落账（已还 ' + before.paid + '→' + after.paid + ' · 超期 ' + before.overdue + '→' + after.overdue + '）');
  const body2 = env.dom.getElementById('wa-panel').querySelector('.wa-body');
  const h2 = String((body2 && body2.innerHTML) || '');
  a(h2.indexOf('data-wa-payoff-row="wit-over"') < 0,
    'D5c: 这一行当场离场（DOM 里不再有它 —— 「点了没反应」不许发生）');
  a(h2.indexOf('data-wa-payoff-row="wit-live"') >= 0 || h2.indexOf('data-wa-payoff-row="wit-raw"') >= 0,
    'D5d: 离场的是被点的那一条，别的行还在（不是整块清空）');
  const o = env.dom.getElementById('wa-set-payoff-out');
  const t = o ? String(o.textContent || '') : '';
  a(t.indexOf('已离场') >= 0 && t.indexOf('剩余超期') >= 0,
    'D5e: 结果出口回显「已离场」并用引擎重读的剩余数（实「' + t.slice(0, 60) + '」）');
}

// ── E 边界 ──────────────────────────────────────────────────────
console.log('E 边界');
{
  const env = freshEnv();
  const WA = env.WA;
  seedThree(WA);
  const keep = WA.payoffDeadline;
  WA.payoffDeadline = null;
  const p = settingsOf(env);
  WA.payoffDeadline = keep;
  a(p.html.indexOf('id="wa-set-payoff-absent"') >= 0 && p.html.indexOf('engines/payoff-deadline.js') >= 0,
    'E1: 引擎缺席 ⇒ 报「算不出来」并点名文件（不画成「没有超期」）');
}
{
  const env = freshEnv();
  const WA = env.WA;
  seedThree(WA);
  WA.settingsBus.save({ key: 'worldaxis_payoff_deadline_settings_v1', module: 'payoffDeadline', def: { enabled: true } },
    { enabled: false });
  const p = settingsOf(env);
  a(p.html.indexOf('id="wa-set-payoff-off"') >= 0 && p.html.indexOf('id="wa-set-payoff-none"') < 0,
    'E2: 引擎关着（disabled）⇒ 明说「被关着」，不与「没有超期」合并');
}
{
  const env = freshEnv();
  const WA = env.WA;
  const now = Date.now();
  WA.store.transact(function (d) {
    d.foreshadowTree = d.foreshadowTree || {};
    d.foreshadowTree.trees = [{ id: 'wit-far', title: '很久以后才还', status: 'planted' }];
  }, 'v37op12:far');
  WA.payoffDeadline.deadline({ id: 'wit-far', days: 30, at: now });
  const p = settingsOf(env);
  a(p.html.indexOf('id="wa-set-payoff-none"') >= 0 && p.html.indexOf('id="wa-set-payoff-off"') < 0,
    'E3: 定过催收日但都还没到期 ⇒ 明说「没有超期伏笔」，不是空白');
}
{
  const env = freshEnv();
  const p = settingsOf(env);
  a(p.html.indexOf('id="wa-set-payoff-counts"') >= 0 && p.html.indexOf('共 0 棵种子') >= 0,
    'E4: 一棵种子都没有 ⇒ 计数行如实报 0（不是不画这一块）');
}

// ── N 负控制 ────────────────────────────────────────────────────
console.log('N 负控制（同一份判据函数，破坏源码后应变红）');
function cut(src, from, to, tag) {
  const n = cnt(src, from);
  a(n === 1, 'N0-' + tag + ': 破坏锚点恰中 1 次（实 ' + n + '）');
  return src.split(from).join(to);
}
function withSrc(src, fn) {
  const env = freshEnv({ 'ui/settings.js': src });
  return fn(env);
}
// N1：超期组挪到没催收日组之后 ⇒ 「置顶」变红
{
  const s1 = cut(S, '      + (overRows\n',
    '      + (unRows ? \'<div class="wa-set-list" id="wa-set-payoff-unmeasured">\' + unRows + \'</div>\' : \'\')\n      + (overRows\n', 'top');
  const ok = withSrc(s1, function (env) {
    const WA = env.WA; seedThree(WA);
    const p = settingsOf(env);
    const iOver = p.html.indexOf('id="wa-set-payoff-overdue"');
    const iUn = p.html.indexOf('id="wa-set-payoff-unmeasured"');
    return iOver >= 0 && (iUn < 0 || iOver < iUn);
  });
  a(ok === false, 'N1: 超期组排到没催收日组之后 ⇒「超期整组置顶」变红');
}
// N2：把「没定催收日」整组拿掉 ⇒ 「单列一组」变红（并进看不见 = 与没有同形）
{
  const s2 = cut(S, "      + (unRows ? '<div class=\"wa-set-list\" id=\"wa-set-payoff-unmeasured\">' + unRows + '</div>' : '')\n", '', 'un');
  const ok = withSrc(s2, function (env) {
    const WA = env.WA; seedThree(WA);
    const p = settingsOf(env);
    return p.html.indexOf('id="wa-set-payoff-unmeasured"') >= 0 && p.html.indexOf('还没定催收日') >= 0;
  });
  a(ok === false, 'N2: 拿掉「没定催收日」组 ⇒ D4 变红（算不出来的那几条就没人看得见了）');
}
// N3：关着与没有合并（去掉 disabled 分支）⇒ E2 变红
{
  const s3 = cut(S, "    if (r.ok !== true) {\n      return H + '<div class=\"wa-dim\" id=\"wa-set-payoff-off\">",
    "    if (false) {\n      return H + '<div class=\"wa-dim\" id=\"wa-set-payoff-off\">", 'off');
  const ok = withSrc(s3, function (env) {
    const WA = env.WA; seedThree(WA);
    WA.settingsBus.save({ key: 'worldaxis_payoff_deadline_settings_v1', module: 'payoffDeadline', def: { enabled: true } },
      { enabled: false });
    const p = settingsOf(env);
    return p.html.indexOf('id="wa-set-payoff-off"') >= 0 && p.html.indexOf('id="wa-set-payoff-none"') < 0;
  });
  a(ok === false, 'N3: 去掉「关着」分支 ⇒ 与「没有超期」合并，E2 变红');
}
// N4：点了不离场（去掉摘行那一句）⇒ D5c 变红
{
  const s4 = cut(S, '          if (row && row.parentNode && row.parentNode.removeChild) row.parentNode.removeChild(row);\n', '', 'leave');
  const ok = withSrc(s4, function (env) {
    const WA = env.WA; seedThree(WA);
    settingsOf(env);
    const btn = env.dom.querySelector('[data-wa-payoff-pay="wit-over"]');
    if (btn) btn.click();
    const body2 = env.dom.getElementById('wa-panel').querySelector('.wa-body');
    const h2 = String((body2 && body2.innerHTML) || '');
    return h2.indexOf('data-wa-payoff-row="wit-over"') < 0;
  });
  a(ok === false, 'N4: 点了不摘行 ⇒「这一行当场离场」变红（账记了、行还挂着）');
}

console.log('---------------------------------------------');
console.log('pass=' + pass + ' fail=' + fail);
process.exit(fail ? 1 : 0);