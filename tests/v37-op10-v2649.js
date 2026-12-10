#!/usr/bin/env node
// WorldAxis tests/v37-op10-v2649.js (v2.649.0) — OPV37-10 继承分家 专锁
//
// ── 它治什么（缺口）──────────────────────────────────────────────
//   `engines/inheritance-event.js`（EXV37-02）有 onDeath / claim / read / view，
//   `view()` 的注释写着「给玩家面『分家』用」；但 `ui/` 里对 `inheritanceEvent`
//   的引用**一处都没有**（`ui/panel.js` 那句只是模块名标签表，不是读口）。
//   于是「你爹走了，留下五栏东西、各归谁、凭什么」这件事：引擎记了、玩家一个字都看不见，
//   看见了也没地方认领。四处假绿都能骗过读源码：
//     ① **只念总条数**：知道「有 1 单」但不知道五栏各归谁 —— 等于没看见；
//     ② **栏名写死在页面里**：引擎改了栏（或改了栏序），页面还按旧的列念，玩家领着不存在的栏；
//     ③ **不念凭什么**：`contest` 里记着「候选是谁、按遗嘱还是按排行」，页面只念「归 X」，
//        被排掉的人不知道自己是怎么被排掉的；
//     ④ **必然失败的按钮**：别人名下的栏也摆「认下」，点了必吃 `already-awarded`。
//   本锁对四面各咬一条，并且**真装载 ui/pages/player-action-page.js + 真继承引擎**渲染。
//
// ── 判据分组 ───────────────────────────────────────────────────
//   A 装载面：块存在 / 两个渲染分支都挂 / 缺席点名文件 / 栏名不写死 / 零写 / 只读 view+read。
//   D 页面行为：单继承落定、多继承念争、空栏单说、我是赢家才有按钮、别人名下无按钮、
//               无人承接进彼方、零单说话、五栏名跟随引擎。
//   E 边界：引擎缺席 / 读口报错 / 引擎改栏名页面跟着改。
//   N 负控制：别人名下也摆按钮 / 状态不念争 / 空栏不说 / 零单不说话。
//   P 接线：do-claim 分支只认按钮上的三件 + 引擎真落账（claimedAt）。
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, msg) { if (cond) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg); } }
const P_REL = 'ui/pages/player-action-page.js';
const P = fs.readFileSync(path.join(BASE, P_REL), 'utf8');
const J = fs.readFileSync(path.join(BASE, 'ui/journal.js'), 'utf8');
const IDX = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
const ENG = fs.readFileSync(path.join(BASE, 'engines/inheritance-event.js'), 'utf8');
function cnt(s, n) { return s.split(n).length - 1; }
// 块体：从 function successionBlock( 到 function beastBlock(
const I0 = P.indexOf('function successionBlock(');
const I1 = P.indexOf('function beastBlock(');
const BLK = (I0 >= 0 && I1 > I0) ? P.slice(I0, I1) : '';
console.log('=== v37-op10-v2649: OPV37-10 继承分家 ===');

// ── A 装载面 ────────────────────────────────────────────────────
a(I0 >= 0 && I1 > I0 && BLK.length > 400, 'A1: 行动页里有 successionBlock() 块（不是内联在 page() 里的一段字符串）');
a(cnt(P, 'html += successionBlock(s, esc, sec, who);') === 1, 'A2: 行动桌有行的分支挂了块');
// A2b is checked below by rendering both empty-board paths, not by freezing concatenation syntax.
a(BLK.indexOf('engines/inheritance-event.js') >= 0, 'A3: 引擎缺席时点名文件（说清是哪台没装载）');
a(BLK.indexOf('名号信物') < 0 && BLK.indexOf('留下的产业') < 0 && BLK.indexOf('结下的仇') < 0,
  'A4: 本块不写死五栏中文名 —— 栏名只从引擎给的 labels 读');
a(BLK.indexOf('store.transact') < 0 && BLK.indexOf('localStorage') < 0
  && BLK.indexOf('.claim(') < 0 && BLK.indexOf('.onDeath(') < 0,
  'A5: 渲染面零写（认领只走按钮 → journal 的 do-claim → 引擎 claim）');
a(BLK.indexOf('WA.inheritanceEvent.view()') >= 0 && BLK.indexOf('WA.inheritanceEvent.read({ id: id })') >= 0,
  'A6: 只读引擎的两个读口（view 全量 / read 争的明细），字面形态');
a(BLK.indexOf('dynasticLineage') < 0,
  'A7: 不接 dynasticLineage —— 那台没有读口，且继承引擎头注明写「不写血脉拓扑」（铁律 7）');
a(J.indexOf("if (a === 'do-claim')") >= 0
  && J.indexOf('WA.inheritanceEvent.claim({ id: oid, heir: heir, column: column })') >= 0,
  'A8: 写口在 journal 的 do-claim 分支里，且三件都从按钮取');
a(IDX.indexOf("'ui/pages/player-action-page.js'") >= 0, 'A9: index.js 的 LOAD_ORDER 里有行动页');
a(ENG.indexOf('function view()') >= 0 && ENG.indexOf('function claim(') >= 0, 'A10: 引擎侧真有 view()/claim()（不是本页自造）');

// ── 夹具（真面板 + 真引擎，走本仓既有 tests/ui-gate-sync.js）────────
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
    d.people['p_兄长'] = { id: 'p_兄长', name: '兄长' };
    d.people['p_老爹'] = { id: 'p_老爹', name: '老爹' };
    d.people['p_路人'] = { id: 'p_路人', name: '路人' };
  }, 'v37op10:people');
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
function seedDeath(WA, o) {
  o = o || {};
  return WA.inheritanceEvent.onDeath({
    who: o.who || '老爹', day: o.day == null ? 120 : o.day,
    heirs: o.heirs || [{ who: '你', rank: 0, will: true }, { who: '兄长', rank: 1 }],
    keys: o.keys || ['一枚印'],
    debts: o.debts || ['欠账三十两'],
    estate: o.estate || ['城南的铺子', '三亩水田']
  });
}

function emptyBoardKeepsBlock(env) {
  return [0, 2].every(function (total) {
    env.WA.world = { where: function () { return { place: '广场' }; } };
    env.WA.actionDesk.board = function () { return { ok: true, rows: [], counts: { total: total } }; };
    const html = render(env);
    const body = blockOf(html, '分家');
    return html.indexOf('行动桌在册 ' + total + ' 项') >= 0 && body.indexOf('data-wj="do-claim"') >= 0;
  });
}
{
  const emptyEnv = freshEnv(null);
  seedDeath(emptyEnv.WA);
  a(emptyBoardKeepsBlock(emptyEnv), 'A2b: 两种空表分支都实际渲染本块与可操作按钮');
  const anchor = '+ off + pur + bar + heal + suc + bst';
  a(cnt(P, anchor) === 2, 'N0-empty: 两个空表返回的破坏锚点都在');
  for (let branch = 0; branch < 2; branch++) {
    let at = -1;
    for (let n = 0; n <= branch; n++) at = P.indexOf(anchor, at + 1);
    if (at < 0) continue;
    const ov = {};
    const broken = anchor.replace(' + suc', '');
    ov[P_REL] = P.slice(0, at) + broken + P.slice(at + anchor.length);
    const negativeEnv = freshEnv(ov);
    seedDeath(negativeEnv.WA);
    a(!emptyBoardKeepsBlock(negativeEnv), 'N-empty-' + branch + ': 移除任一空表返回的本块就失败');
  }
}

// ── D 页面行为 ──────────────────────────────────────────────────
let env = freshEnv(null);
seedDeath(env.WA);
let html = render(env);
let blk = blockOf(html, '分家');
a(blk.length > 100, 'D1a: 行动页真渲染出「分家」这一块');
a(blk.indexOf('有争') >= 0, 'D1b: 多继承人念「有争」（不把逐栏裁定说成「已落定」）');
a(blk.indexOf('候选 你 / 兄长') >= 0 && blk.indexOf('按遗嘱') >= 0,
  'D1c: 念出「凭什么归他」——候选名单与理由都来自引擎的 contest，不另编');
a(blk.indexOf('名号信物') >= 0 && blk.indexOf('欠下的债') >= 0 && blk.indexOf('结下的仇') >= 0
  && blk.indexOf('立过的约') >= 0 && blk.indexOf('留下的产业') >= 0,
  'D1d: 五栏名逐条念出来（全部来自引擎 labels）');
a(blk.indexOf('归 你') >= 0, 'D1e: 已裁定的栏念「归 谁」');
a(blk.indexOf('结下的仇：这一栏本来就没东西') >= 0,
  'D2: 空栏单说「这一栏本来就没东西」（与「有人接」不同形）');
a(cnt(blk, 'data-wj="do-claim"') === 3 && blk.indexOf('data-column="keys"') >= 0,
  'D3: 三栏有东西且都在我名下 ⇒ 三个「认下」按钮，栏名带在 data-column 上');

// D4 别人名下的栏：不出按钮，并当面说清
let env2 = freshEnv(null);
seedDeath(env2.WA, { heirs: [{ who: '兄长', rank: 0, will: true }, { who: '你', rank: 1 }] });
let blk2 = blockOf(render(env2), '分家');
a(blk2.indexOf('归 兄长') >= 0 && blk2.indexOf('data-wj="do-claim"') < 0,
  'D4a: 栏不在我名下 ⇒ 一个「认下」按钮都不摆（点了必吃 already-awarded）');
a(blk2.indexOf('不在你名下，这一栏不接你的领') >= 0, 'D4b: 并当面说清「这一栏不接你的领」');

// D5 单继承人：已落定
let env3 = freshEnv(null);
seedDeath(env3.WA, { heirs: [{ who: '你', rank: 0 }] });
let blk3 = blockOf(render(env3), '分家');
a(blk3.indexOf('已落定') >= 0 && blk3.indexOf('归 你') >= 0, 'D5: 单继承人念「已落定」并逐栏念归谁');

// D6 无人承接：进彼方，不摆按钮
let env4 = freshEnv(null);
seedDeath(env4.WA, { heirs: [] });
let blk4 = blockOf(render(env4), '分家');
a(blk4.indexOf('无人承接') >= 0 && blk4.indexOf('彼方') >= 0, 'D6a: 无人承接念「进了彼方」（不静默丢）');
a(blk4.indexOf('data-wj="do-claim"') < 0, 'D6b: 无人承接时一个按钮都不摆');

// D7 零单
let env5 = freshEnv(null);
a(blockOf(render(env5), '分家').indexOf('此刻没有待分的家') >= 0, 'D7: 一单都没有时说「此刻没有待分的家」（不是读不出）');

// D8 五栏之外的新栏：页面跟着引擎走（用 3 栏夹具）
let env6 = freshEnv(null);
seedDeath(env6.WA, { keys: ['印'], debts: [], estate: ['铺子'] });
let blk6 = blockOf(render(env6), '分家');
a(blk6.indexOf('欠下的债：这一栏本来就没东西') >= 0 && blk6.indexOf('归 你') >= 0,
  'D8: 栏内容变化时逐栏如实念（有东西的念归谁、空的念空）');

// ── E 边界 ─────────────────────────────────────────────────────
let envE = freshEnv(null);
envE.WA.inheritanceEvent = null;
a(blockOf(render(envE), '分家').indexOf('engines/inheritance-event.js') >= 0,
  'E1: 引擎缺席 ⇒ 点名文件（绝不说「没有家可分」）');
let envE2 = freshEnv(null);
seedDeath(envE2.WA);
const origView = envE2.WA.inheritanceEvent.view;
envE2.WA.inheritanceEvent.view = function () { return { ok: false, reason: 'boom' }; };
a(blockOf(render(envE2), '分家').indexOf('boom') >= 0, 'E2: 读口报错 ⇒ 原样念原因（不翻译成「暂无」）');
let envE3 = freshEnv(null);
seedDeath(envE3.WA);
const ov3 = envE3.WA.inheritanceEvent.view;
envE3.WA.inheritanceEvent.view = function () {
  const v = ov3();
  v.labels = Object.assign({}, v.labels, { keys: '引擎改过的栏名' });
  return v;
};
a(blockOf(render(envE3), '分家').indexOf('引擎改过的栏名') >= 0,
  'E3: 引擎改栏名 ⇒ 页面跟着改（栏名只有一个真源）');
envE2.WA.inheritanceEvent.view = origView;

// ── N 负控制（每条都必须把上面某条咬红）────────────────────────────
function broken(oldS, newS, tag) {
  if (P.indexOf(oldS) < 0) { a(false, tag + ': 破坏点没找到（锚点失效，负控制本身无效）'); return null; }
  const ov = {}; ov[P_REL] = P.replace(oldS, newS);
  return freshEnv(ov);
}
// N1 别人名下也摆按钮 ⇒ D4a 应变红
let n1 = broken('const mine = !!(who && award === who);', 'const mine = true;', 'N1');
if (n1) {
  seedDeath(n1.WA, { heirs: [{ who: '兄长', rank: 0, will: true }, { who: '你', rank: 1 }] });
  const nb = blockOf(render(n1), '分家');
  a(nb.indexOf('data-wj="do-claim"') >= 0, 'N1: 破坏「只在名下才摆按钮」⇒ 别人名下也冒出按钮（D4a 确实咬得住）');
}
// N2 状态不念争 ⇒ D1b 应变红
let n2 = broken("contested: '有争（不止一个继承人，逐栏按遗嘱 → 排行 → 在场 → 次序裁定）'",
  "contested: '已落定'", 'N2');
if (n2) {
  seedDeath(n2.WA);
  const nb = blockOf(render(n2), '分家');
  a(nb.indexOf('有争') < 0, 'N2: 破坏「念争」⇒ 页面把有争说成已落定（D1b 确实咬得住）');
}
// N3 空栏不说 ⇒ D2 应变红
let n3 = broken("if (!n) return head + '这一栏本来就没东西';", "if (!n) return '';", 'N3');
if (n3) {
  seedDeath(n3.WA);
  const nb = blockOf(render(n3), '分家');
  a(nb.indexOf('这一栏本来就没东西') < 0, 'N3: 破坏「空栏单说」⇒ 空栏静默消失（D2 确实咬得住）');
}
// N4 零单不说话 ⇒ D7 应变红
let n4 = broken("'<p class=\"wj-hint\">此刻没有待分的家 —— 没有谁走了、留下没交代完的东西。</p>'", "''", 'N4');
if (n4) {
  const nb = blockOf(render(n4), '分家');
  a(nb.indexOf('此刻没有待分的家') < 0, 'N4: 破坏「零单说话」⇒ 空台账一句话都没有（D7 确实咬得住）');
}

// ── P 接线 ─────────────────────────────────────────────────────
a(cnt(J, 'const oid = String(t.dataset.id') === 1
  && cnt(J, 'const heir = String(t.dataset.heir') === 1
  && cnt(J, 'const column = String(t.dataset.column') === 1,
  'P1: do-claim 只认按钮上的单号 / 名字 / 栏名（不认页面上的旧文案）');
let envP = freshEnv(null);
const sd = seedDeath(envP.WA);
// `read()` 故意不吐 claimedAt（那是账上的一笔，不是读口的一面）—— 故直接看账。
function claimAt(WA, id) {
  const d = WA.store.get() || {};
  const box = d.inheritanceEvent && d.inheritanceEvent.items ? d.inheritanceEvent.items : {};
  return box[id] ? box[id].claimedAt : undefined;
}
let r0 = envP.WA.inheritanceEvent.read({ id: sd.id });
a(r0.ok === true && !claimAt(envP.WA, sd.id), 'P2a: 种子里这一单还没人认领（账上没有 claimedAt）');
let rc = envP.WA.inheritanceEvent.claim({ id: sd.id, heir: '你', column: 'keys' });
a(rc.ok === true, 'P2b: claim() 收下了（同一栏同一人，was 记原样）');
a(!!claimAt(envP.WA, sd.id), 'P2c: 认领真落账 —— 账上写下 claimedAt，不是页面自己记的');
let rc2 = envP.WA.inheritanceEvent.claim({ id: sd.id, heir: '兄长', column: 'keys' });
a(rc2.ok !== true && rc2.reason === 'already-awarded',
  'P2d: 同一栏换人领 ⇒ 引擎拒 already-awarded（页面不摆这个按钮的理由有据）');
a(blockOf(render(envP), '分家').indexOf('归 你') >= 0, 'P2e: 认领之后重渲染，页面读数不变形');

console.log('\n=== v37-op10-v2649: ' + pass + '/' + (pass + fail) + ' ===');
process.exit(fail ? 1 : 0);