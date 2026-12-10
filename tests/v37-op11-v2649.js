#!/usr/bin/env node
// WorldAxis tests/v37-op11-v2649.js (v2.649.0) — OPV37-11 兽契指令 专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   `engines/beast-will.js`（EXV37-03）有 order() 这个写口与 view() 读口，
//   `view()` 的注释写着「给玩家面『差遣』用」；但 `ui/` 里对 `beastWill` /
//   `beastBond` 的引用**一处都没有**。于是「你身边那头狼听不听你的」这件事：
//   引擎每次都算出来了，玩家一次都下不了令，也看不见上一次是听、是不听、还是听岔了。
//   四处假绿都能骗过读源码：
//     ① **三档合并成一句**：「它没听你的」把 refuse 与 misread 混成同一句 ——
//        玩家没法判断该哄它（喂 / 降压）还是该改口令；
//     ② **阈值写死在页面里**：引擎把听令线从 60 调到 70，页面还按 60 念，
//        玩家按错的线猜它；
//     ③ **查不到也摆按钮**：兽契账里没有这一头的忠诚，order() 必报 missing，
//        点了就是一次白点；
//     ④ **0 头不说话**：一头都没下过令时页面空着，分不清「没兽」与「没下过令」。
//   本锁对四面各咬一条，并且**真装载 ui/pages/player-action-page.js + 真兽契引擎**，
//   另外用真 mini-DOM + 真点击把「差遣」这条写链路走通一遍。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：块存在 / 两分支都挂 / 缺席点名 / 阈值不写死 / 零写 / 只读 view+read。
//   D 页面行为：阈值跟随引擎、三档各说各话且互不相同、兽契查不到不出按钮、零头说话。
//   E 边界：引擎缺席 / 读口报错 / beastBond 缺席。
//   N 负控制：三档合并 / 阈值写死 / 查不到也摆按钮 / 零头不说话。
//   P 接线：orderCmdOf 不拼选择器 + 真点击「差遣」⇒ 引擎真落账。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const P_REL = 'ui/pages/player-action-page.js';
const J_REL = 'ui/journal.js';
const P = fs.readFileSync(path.join(BASE, P_REL), 'utf8');
const J = fs.readFileSync(path.join(BASE, J_REL), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const ENG = fs.readFileSync(path.join(BASE, 'engines/beast-will.js'), 'utf8');
function cnt(s, n) { return s.split(n).length - 1; }
const I0 = P.indexOf('function beastBlock(');
const I1 = P.indexOf('WA.playerActionPage = {');
const BLK = (I0 >= 0 && I1 > I0) ? P.slice(I0, I1) : '';
console.log('=== v37-op11-v2649: OPV37-11 兽契指令 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(I0 >= 0 && I1 > I0 && BLK.length > 400, 'A1: 行动页里有 beastBlock() 块');
a(cnt(P, 'html += beastBlock(s, esc, sec, who);') === 1, 'A2: 行动桌有行的分支挂了块');
// A2b is checked below by rendering both empty-board paths, not by freezing concatenation syntax.
a(BLK.indexOf('engines/beast-will.js') >= 0, 'A3: 引擎缺席时点名文件');
a(BLK.indexOf('v.obeyAt') >= 0 && BLK.indexOf('v.refuseBelow') >= 0,
  'A4: 阈值从 view() 读（obeyAt / refuseBelow），不在页面写死');
a(BLK.indexOf('store.transact') < 0 && BLK.indexOf('localStorage') < 0 && BLK.indexOf('.order(') < 0,
  'A5: 渲染面零写（下令只走按钮 → journal 的 do-order → 引擎 order）');
a(BLK.indexOf('WA.beastWill.view()') >= 0 && BLK.indexOf('WA.beastBond.read(beast)') >= 0,
  'A6: 只读引擎的两个读口（view 全量 / beastBond 查忠诚），字面形态');
a(J.indexOf("if (a === 'do-order')") >= 0 && J.indexOf('WA.beastWill.order({ beast: beast, cmd: cmd })') >= 0,
  'A7: 写口在 journal 的 do-order 分支里');
a(IDX.indexOf("'ui/pages/player-action-page.js'") >= 0, 'A8: index.js 的 LOAD_ORDER 里有行动页');
a(ENG.indexOf('OBEY_AT') >= 0 && ENG.indexOf('function order(') >= 0, 'A9: 引擎侧真有阈值与 order()（不是本页自造）');

// ── 夹具 ───────────────────────────────────────────────────────
require(path.join(BASE, 'tests/mock.js'));
const gate = require(path.join(BASE, 'tests/ui-gate-sync.js'));
function freshEnv(ov) {
  try { if (global.localStorage && global.localStorage.clear) global.localStorage.clear(); } catch (e) { }
  const env = gate.fresh(ov ? { srcOverride: ov } : {});
  env.WA.store.init();
  try { if (global.localStorage && global.localStorage.clear) global.localStorage.clear(); } catch (e) { }
  env.WA.mainWin = { SillyTavern: { getContext: function () { return { name1: '你' }; } } };
  env.WA.store.transact(function (d) {
    d.people = d.people || {};
    d.people['p_你'] = { id: 'p_你', name: '你' };
  }, 'v37op11:people');
  return env;
}
const escFn = function (s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
};
const secFn = function (t, h) { return '<section><h3>' + escFn(t) + '</h3>' + h + '</section>'; };
const emptyFn = function (t) { return '<div class="wj-empty">' + escFn(t) + '</div>'; };
const CTX = { esc: escFn, sec: secFn, empty: emptyFn };
function render(env, who) {
  if (who !== undefined) {
    env.WA.mainWin = { SillyTavern: { getContext: function () { return { name1: who }; } } };
  }
  let h = '';
  try { h = env.WA.playerActionPage.page(env.WA.store.get() || {}, CTX); } catch (e) { h = '__THREW__' + e.message; }
  return String(h || '');
}
function blockOf(html, title) {
  const k = html.indexOf(title);
  if (k < 0) return '';
  const e = html.indexOf('</section>', k);
  return e < 0 ? html.slice(k) : html.slice(k, e);
}
/**
 * 三头兽，三档判决各占一头。
 * ⚠ 为什么不用「一头兽下三次令」：`view()` 只给**最近一次**（`last`），
 *   一头兽连下三令只看得到最后一档 —— 那样三档文案的判据会有一档恒缺，
 *   等于在空集上断言。故必须三头兽。
 */
function seedBeasts(WA) {
  WA.beastBond.register('灰', '你', 60);
  WA.beastBond.register('独眼', '你', 50);
  WA.beastBond.register('三眼', '你', 40);
  WA.beastWill.order({ beast: '灰', cmd: '咬他', loyalty: 30, hunger: 10, fear: 5 });       // refuse: 15 freeze
  WA.beastWill.order({ beast: '独眼', cmd: '去把人叼回来', loyalty: 45, hunger: 0, fear: 5 }); // misread: 40
  WA.beastWill.order({ beast: '三眼', cmd: '回来', loyalty: 75, hunger: 5, fear: 5 });      // obey: 65
}

function emptyBoardKeepsBlock(env) {
  return [0, 2].every(function (total) {
    env.WA.world = { where: function () { return { place: '广场' }; } };
    env.WA.actionDesk.board = function () { return { ok: true, rows: [], counts: { total: total } }; };
    const html = render(env);
    const body = blockOf(html, '差遣与兽契');
    return html.indexOf('行动桌在册 ' + total + ' 项') >= 0 && body.indexOf('data-wj="do-order"') >= 0;
  });
}
{
  const emptyEnv = freshEnv(null);
  seedBeasts(emptyEnv.WA);
  a(emptyBoardKeepsBlock(emptyEnv), 'A2b: 两种空表分支都实际渲染本块与可操作按钮');
  const anchor = '+ off + pur + bar + heal + suc + bst';
  a(cnt(P, anchor) === 2, 'N0-empty: 两个空表返回的破坏锚点都在');
  for (let branch = 0; branch < 2; branch++) {
    let at = -1;
    for (let n = 0; n <= branch; n++) at = P.indexOf(anchor, at + 1);
    if (at < 0) continue;
    const ov = {};
    const broken = anchor.replace(' + bst', '');
    ov[P_REL] = P.slice(0, at) + broken + P.slice(at + anchor.length);
    const negativeEnv = freshEnv(ov);
    seedBeasts(negativeEnv.WA);
    a(!emptyBoardKeepsBlock(negativeEnv), 'N-empty-' + branch + ': 移除任一空表返回的本块就失败');
  }
}

// ── D 页面行为 ──────────────────────────────────────────────────
let env = freshEnv(null);
seedBeasts(env.WA);
let blk = blockOf(render(env), '差遣与兽契');
a(blk.length > 100, 'D1a: 行动页真渲染出「差遣与兽契」这一块');
a(blk.indexOf('≥ 60 听令') >= 0 && blk.indexOf('< 20 不听') >= 0,
  'D1b: 阈值念的是引擎给的（≥ 60 / < 20），不是页面自己编的线');
a(blk.indexOf('上一次：不听（判 15）') >= 0 && blk.indexOf('它伏在原地，眼皮都不抬一下') >= 0,
  'D2a: refuse 一档念「不听」+ 它给的原文');
a(blk.indexOf('僵着') >= 0, 'D2b: refuse 还念出反噬形态（freeze → 僵着，中文由页面映码）');
a(blk.indexOf('上一次：听错了（判 40）') >= 0 && blk.indexOf('它以为是「') >= 0,
  'D3a: misread 一档念「听错了」+ 它以为是什么');
a(blk.indexOf('上一次：照做了（判 65）') >= 0, 'D4: obey 一档念「照做了」（三档确实都在）');
// D5 三档互不相同：把三条 line 抠出来比对
function lineOf(html, head) {
  const k = html.indexOf(head);
  if (k < 0) return '';
  const e = html.indexOf('</span>', k);
  return e < 0 ? html.slice(k, k + 120) : html.slice(k, e);
}
const L_OBEY = lineOf(blk, '上一次：照做了');
const L_REF = lineOf(blk, '上一次：不听');
const L_MIS = lineOf(blk, '上一次：听错了');
a(L_OBEY && L_REF && L_MIS && L_OBEY !== L_REF && L_REF !== L_MIS && L_OBEY !== L_MIS,
  'D5: 三档文案互不相同（不是一句「它没听你的」打天下）');
a(L_REF.indexOf('听错') < 0 && L_MIS.indexOf('不听') < 0,
  'D5b: 且「不听」与「听错」不互相串味（玩家要据此决定哄还是改口令）');
a(cnt(blk, 'data-wj="do-order"') === 3 && blk.indexOf('data-beast="灰"') >= 0,
  'D6: 兽契账里查得到的三头都摆「差遣」按钮（兽名带在 data-beast 上）');
a(cnt(blk, 'data-wb-cmd=') === 3, 'D6b: 每头兽配一个自己的令输入框（令不是全局一个）');

// D7 兽契账里查不到 ⇒ 不出按钮
let env2 = freshEnv(null);
env2.WA.beastWill.order({ beast: '野狐', cmd: '过来', loyalty: 70 });
let blk2 = blockOf(render(env2), '差遣与兽契');
a(blk2.indexOf('不替你现编一个忠诚') >= 0, 'D7a: 兽契账里查不到 ⇒ 当面说「不替你现编一个忠诚」');
a(blk2.indexOf('data-wj="do-order"') < 0, 'D7b: 且一个「差遣」按钮都不摆（点了必吃 missing）');

// D8 零头
let env3 = freshEnv(null);
a(blockOf(render(env3), '差遣与兽契').indexOf('下过令的兽 0 头') >= 0,
  'D8: 一头都没下过令时说清「0 头」（不是「你没有兽」）');

// D9 阈值跟随引擎（改 view 返回）
let env4 = freshEnv(null);
seedBeasts(env4.WA);
const ov4 = env4.WA.beastWill.view;
env4.WA.beastWill.view = function () {
  const v = ov4();
  v.obeyAt = 80; v.refuseBelow = 30;
  return v;
};
let blk4 = blockOf(render(env4), '差遣与兽契');
a(blk4.indexOf('≥ 80 听令') >= 0 && blk4.indexOf('< 30 不听') >= 0,
  'D9: 引擎改阈值 ⇒ 页面跟着改（阈值只有一个真源）');

// ── E 边界 ─────────────────────────────────────────────────────
let envE = freshEnv(null);
envE.WA.beastWill = null;
a(blockOf(render(envE), '差遣与兽契').indexOf('engines/beast-will.js') >= 0,
  'E1: 引擎缺席 ⇒ 点名文件（绝不说「你身边没有兽」）');
let envE2 = freshEnv(null);
seedBeasts(envE2.WA);
envE2.WA.beastWill.view = function () { return { ok: false, reason: 'boom' }; };
a(blockOf(render(envE2), '差遣与兽契').indexOf('boom') >= 0, 'E2: 读口报错 ⇒ 原样念原因');
let envE3 = freshEnv(null);
seedBeasts(envE3.WA);
envE3.WA.beastBond = null;
let blkE3 = blockOf(render(envE3), '差遣与兽契');
a(blkE3.indexOf('beast-bond 未装载') >= 0 && blkE3.indexOf('data-wj="do-order"') < 0,
  'E3: 兽契那台缺席 ⇒ 说明是哪台没装载，且不摆按钮');

// ── N 负控制 ───────────────────────────────────────────────────
function broken(oldS, newS, tag) {
  if (P.indexOf(oldS) < 0) { a(false, tag + ': 破坏点没找到（负控制本身无效）'); return null; }
  const ov = {}; ov[P_REL] = P.replace(oldS, newS);
  return freshEnv(ov);
}
// N1 三档合并
let n1 = broken("verdictLine = '上一次：不听（判 ' + score + '）：' + (why || '它没给理由')",
  "verdictLine = '上一次：它没听你的（判 ' + score + '）：' + (why || '它没给理由')", 'N1');
if (n1) {
  seedBeasts(n1.WA);
  const nb = blockOf(render(n1), '差遣与兽契');
  a(nb.indexOf('上一次：不听') < 0, 'N1: 破坏 refuse 的独立文案 ⇒ 「不听」这一档消失（D2a 确实咬得住）');
}
// N2 阈值写死
let n2 = broken("? '。判法是「忠诚 − 饥饿 − 恐惧」：≥ ' + String(obeyAt) + ' 听令，< ' + String(refuseBelow)",
  "? '。判法是「忠诚 − 饥饿 − 恐惧」：≥ ' + String(60) + ' 听令，< ' + String(20)", 'N2');
if (n2) {
  seedBeasts(n2.WA);
  const ovn = n2.WA.beastWill.view;
  n2.WA.beastWill.view = function () { const v = ovn(); v.obeyAt = 80; v.refuseBelow = 30; return v; };
  const nb = blockOf(render(n2), '差遣与兽契');
  a(nb.indexOf('≥ 80') < 0, 'N2: 破坏「阈值从引擎读」⇒ 页面还念 60/20（D9 确实咬得住）');
}
// N3 查不到也摆按钮
// ⚠ 按钮与输入框各受一处 bondOk 管（`const btn = bondOk ? …` 与 `+ (bondOk ? '<span>…`），
//   只破坏一处的话按钮仍然是空的 —— 那样负控制自己就是假红。两处都得破坏。
let n3 = null;
{
  const b1 = 'const btn = bondOk\n        ?';
  const b2 = "+ (bondOk\n          ? '<span><input class=\"wj-input\"";
  if (P.indexOf(b1) >= 0 && P.indexOf(b2) >= 0) {
    const ov = {};
    ov[P_REL] = P.replace(b1, 'const btn = true\n        ?')
      .replace(b2, "+ (true\n          ? '<span><input class=\"wj-input\"");
    n3 = freshEnv(ov);
  } else { a(false, 'N3: 破坏点没找到（负控制本身无效）'); }
}
if (n3) {
  n3.WA.beastWill.order({ beast: '野狐', cmd: '过来', loyalty: 70 });
  const nb = blockOf(render(n3), '差遣与兽契');
  a(nb.indexOf('data-wj="do-order"') >= 0, 'N3: 破坏「查不到不摆按钮」⇒ 野狐也冒出按钮（D7b 确实咬得住）');
}
// N4 零头不说话
let n4 = broken("'<p class=\"wj-hint\">下过令的兽 0 头 —— 这一页只报下过令的兽，'",
  "'<p class=\"wj-hint\">'", 'N4');
if (n4) {
  const nb = blockOf(render(n4), '差遣与兽契');
  a(nb.indexOf('下过令的兽 0 头') < 0, 'N4: 破坏「零头说话」⇒ 空账一句话都没有（D8 确实咬得住）');
}

// ── P 接线（真 mini-DOM + 真点击）────────────────────────────────
a(J.indexOf("querySelector('[data-wb-cmd=") < 0 && J.indexOf('dataset.wbCmd') >= 0,
  'P1: 取令不拼选择器（兽名是玩家数据，拼进选择器就是注入点）—— 按属性扫 + dataset 比对');
a(J.indexOf('function orderCmdOf(') >= 0 && cnt(J, 'orderCmdOf(t, beast)') === 2,
  'P1b: 取令是一个函数（定义 + do-order 里一处调用，不散装两套取法）');
{
  // 真手札 + 真点击：把 ui/journal.js 求值进 mini-DOM，切到「行动」页，点「差遣」。
  try { if (global.localStorage && global.localStorage.clear) global.localStorage.clear(); } catch (e) { }
  const envP = gate.fresh({});
  envP.WA.store.init();
  try { if (global.localStorage && global.localStorage.clear) global.localStorage.clear(); } catch (e) { }
  const dom = envP.dom;
  if (typeof dom.createDocumentFragment !== 'function') {
    dom.createDocumentFragment = function () { return dom.createElement('div'); };
  }
  const orbEl = dom.getElementById('wa-orb');
  if (orbEl && typeof orbEl.toggleAttribute !== 'function') orbEl.toggleAttribute = function () { };
  // mini-DOM 的文件元素缺 prepend（「此刻」页的 ferry 卡会用它）—— 补原型，
  //   让 innerHTML 造出来的节点也带上（基建缺口，不删手札的判据）。
  const proto = Object.getPrototypeOf(dom.createElement('div'));
  if (proto && typeof proto.prepend !== 'function') {
    proto.prepend = function (x) {
      if (typeof this.insertBefore === 'function') {
        try { this.insertBefore(x, this.firstChild || null); return; } catch (e) { }
      }
      if (typeof this.appendChild === 'function') this.appendChild(x);
    };
  }
  envP.WA.mainDoc = dom;
  envP.WA.mainWin = { SillyTavern: { getContext: function () { return { name1: '你' }; } } };
  envP.WA.store.transact(function (d) {
    d.people = d.people || {};
    d.people['p_你'] = { id: 'p_你', name: '你' };
  }, 'v37op11:people');
  envP.WA.beastBond.register('灰', '你', 60);
  envP.WA.beastBond.bond('灰', 70, {});
  // `view()` 只报**下过令**的兽 —— 光登记不产行。故先垫一令，页面才有按钮可点。
  envP.WA.beastWill.order({ beast: '灰', cmd: '趴下', loyalty: 75, hunger: 0, fear: 0 });
  try {
    global.localStorage.setItem('worldaxis_journal_v1',
      JSON.stringify({ tab: 'action', tone: 'ink', size: 'm' }));
  } catch (e) { }
  const ctx = {
    window: { WorldAxis: envP.WA }, document: dom, console: console,
    setTimeout: setTimeout, clearTimeout: clearTimeout, setInterval: setInterval, clearInterval: clearInterval,
    Date: Date, JSON: JSON, Math: Math, String: String, Object: Object, Array: Array, RegExp: RegExp,
    Number: Number, Boolean: Boolean, Error: Error, parseInt: parseInt, parseFloat: parseFloat, isNaN: isNaN,
    MutationObserver: undefined
  };
  vm.runInNewContext(J, ctx, { filename: 'journal.js' });
  envP.WA.journal.open(true);
  const root = dom.getElementById('wa-journal');
  // 手札偏好未必落在我们写的那个键上（它走 settingsBus）—— 故不赌初始页签：
  //   直接点页签按钮切到「行动」，走的就是玩家自己那条路。
  const tabBtn = root ? root.querySelector('[data-tab="act"]') : null;
  if (tabBtn) {
    if (typeof tabBtn.closest !== 'function') tabBtn.closest = function () { return tabBtn; };
    root.dispatchEvent({ type: 'click', target: tabBtn });
  }
  a(!!tabBtn, 'P2a0: 手札上有「行动」页签（真 mini-DOM）');
  const body = root && root.querySelector('.wj-body');
  const html = String((body && body.innerHTML) || '');
  const btn = root ? root.querySelector('[data-wj="do-order"]') : null;
  a(!!btn, 'P2a: 手札「行动」页真渲染出「差遣」按钮（真 mini-DOM）');
  // ⚠ `view().count` 是**兽的头数**，不是令的条数 —— 拿它数令会永远得 1（假红）。
  //   令的条数只在 `read({beast}).count`（log 长度）上。
  const before = envP.WA.beastWill.read({ beast: '灰' }).count;
  if (btn) {
    // 手札的事件委托挂在 root 上；mini-DOM 的元素缺 closest，补上（基建缺口，不删产品判据）
    if (typeof btn.closest !== 'function') btn.closest = function () { return btn; };
    // 往同一行（父节点）的输入框里写一句令
    let box = null;
    const pn = btn.parentNode;
    if (pn && typeof pn.querySelectorAll === 'function') {
      const all = pn.querySelectorAll('[data-wb-cmd]');
      if (all && all.length) box = all[0];
    }
    if (!box && typeof dom.querySelectorAll === 'function') {
      const all = dom.querySelectorAll('[data-wb-cmd]');
      if (all && all.length) box = all[0];
    }
    a(!!box, 'P2b: 按钮同行有令输入框（真 DOM 里取得到）');
    if (box) box.value = '回来';
    // ⚠ mini-DOM 的事件对象没有 preventDefault —— do-order 第一句就是它，
    //   缺了会抛 TypeError 并被 dispatchEvent 的 try/catch 吞掉（点击看起来「没反应」）。
    //   这是夹具缺的成员面，补在派发对象上，不删产品里那句 preventDefault。
    root.dispatchEvent({ type: 'click', target: btn, preventDefault: function () { } });
    const after = envP.WA.beastWill.read({ beast: '灰' });
    a(after.ok === true && after.count === before + 1,
      'P2c: 点「差遣」⇒ 引擎真落账（这一头的令从 ' + before + ' 条变 ' + after.count + ' 条）');
    const last = after.last || null;
    a(!!last && String(last.cmd) === '回来', 'P2d: 落账的令就是输入框里那句（不是页面预填的别的）');
    a(!!last && ['obey', 'refuse', 'misread'].indexOf(String(last.verdict)) >= 0,
      'P2e: 落账带三档判决之一（' + (last ? last.verdict : '?') + '）');
  }
}

console.log('\n=== v37-op11-v2649: ' + pass + '/' + (pass + fail) + ' ===');
process.exit(fail ? 1 : 0);