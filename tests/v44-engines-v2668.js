#!/usr/bin/env node
'use strict';
/**
 * WorldAxis tests/v44-engines-v2668.js (v2.668.0) — V44 缝合批专锁
 *
 * ── 它治什么（为什么这批需要一把自己的锁）────────────────────────────
 *   V44 从九个外部仓库只缝**机制**（8 台引擎 + 8 块读面）。这批有两个别处咬不住的
 *   漏法：
 *     ① 「引擎在、但没人读」：8 台都通过了三样齐（自述 ns / 进账本 / 有读点），但
 *        「读得到」不等于「读数对」—— 读面可能把抛错写成空白、把空写成坏掉。
 *     ② 「机制接了、其实没咬住」：阻尼器接进 affection-nexus 之后，如果 opts.ruling
 *        这条路径没生效，**现场不会有任何报错**，只是好感照老样子一路涨。
 *   所以本锁四组：A 读面四态；B 接入面真咬住（行为，不是字面）；C 挂载点字面；
 *   D 来源登记（版权口径：只取机制、自己写实现、头注释登记出处）。
 *
 * ── 口径（与 v43 那四把同一条，不另立）──────────────────────────────
 *   · 判据读数必须等于现场实测：本文件里每个期望值都来自当前代码，不改就被咬。
 *   · 不写盘、不装载真引擎进产品面：A/C/D 组只读源码 + 假 WA；B 组在 vm 里真跑
 *     两台引擎（damper-ruling / affection-nexus），跑完即弃，不碰 store。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(BASE, 'ui', 'pages', 'v44-faces.js'), 'utf8');
const JOURNAL = fs.readFileSync(path.join(BASE, 'ui', 'journal.js'), 'utf8');
let n = 0, bad = 0;
function a(ok, msg) { n++; if (!ok) { bad++; console.log('  ✗ ' + msg); } }
const CTX = {
  esc: function (s) { return String(s == null ? '' : s); },
  sec: function (t, b) { return 'SEC[' + t + ']' + b; },
  empty: function (t) { return 'EMPTY[' + t + ']'; }
};
function load(engines) {
  const sandbox = { window: {}, console, Date: Date, String: String, Object: Object, Array: Array, Math: Math, Number: Number, JSON: JSON };
  sandbox.window.WorldAxis = { registerModule: function () {} };
  Object.keys(engines || {}).forEach(function (k) { sandbox.window.WorldAxis[k] = engines[k]; });
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox, { timeout: 5000, filename: 'v44-faces.js' });
  return sandbox.window.WorldAxis.v44Faces;
}
// 块 → 引擎（与 ui/pages/v44-faces.js 的 BLOCKS 表同源；改名即红）
const OPS = {
  op01: 'damperRuling', op02: 'damperClamp', op03: 'settleTicket', op04: 'factInterval',
  op05: 'changeBlast', op06: 'decisionState', op07: 'writeCheck', op08: 'promptPrefix'
};
const IDS = Object.keys(OPS);

console.log('■ A 组：八块读面逐块四态');
IDS.forEach(function (id) {
  const ns = OPS[id];
  // ① 缺席：点名的是中文块名，且**不把引擎内部名念给玩家**（v2.669.0）
  const f0 = load({});
  const html0 = f0.render(id, CTX);
  a(/缺席/.test(html0) && /不是没有/.test(html0) && html0.indexOf(ns) < 0,
    'A ' + id + ' 缺席时说清不是「没有」，且不念引擎内部名 ' + ns);
  // ② 有读数：字段名翻成中文念（值取引擎原值）
  const eng = {}; eng[ns] = { view: function () { return { total: 3, ok: false }; } };
  const html1 = load(eng).render(id, CTX);
  a(html1.indexOf('总数 3') >= 0 && html1.indexOf('可读 否') >= 0, 'A ' + id + ' 有读数时翻成中文念字段');
  a(html1.indexOf('total 3') < 0 && html1.indexOf('false') < 0, 'A ' + id + ' 有读数时不念英文原字段名与 true/false');
  // ②b 未登记字段：只报条数，不念英文键名
  const engU = {}; engU[ns] = { view: function () { return { a: 1, b: 'x' }; } };
  const html1u = load(engU).render(id, CTX);
  a(html1u.indexOf('另有 2 项读数') >= 0 && html1u.indexOf('a 1') < 0 && html1u.indexOf('b x') < 0,
    'A ' + id + ' 未登记字段只报「另有 2 项读数」，不念英文键名');
  // ③ 抛错：说「读不出来」，不是「空」
  const engT = {}; engT[ns] = { view: function () { throw new Error('boom-' + id); } };
  const html2 = load(engT).render(id, CTX);
  a(/读不出来/.test(html2) && html2.indexOf('boom-' + id) >= 0, 'A ' + id + ' 抛错时说读不出来并带原错');
  // ④ 空：读口量过是空，且与「没装载」分得开
  const engN = {}; engN[ns] = { view: function () { return null; } };
  const html3 = load(engN).render(id, CTX);
  a(/量过：空/.test(html3) && !/缺席/.test(html3), 'A ' + id + ' 空读数说「量过是空」且不误报缺席');
});
// ⑤ 无读口（view/stat 都没有）：说缺的是读口
const htmlNo = load({ damperRuling: { VERSION: 'x' } }).render('op01', CTX);
a(/缺的是读口/.test(htmlNo), 'A 无 view/stat 时说「缺的是读口，不是数据」');
// ⑥ ctx 不完整：整块说「打不开」，不抛
let threw = false, htmlCtx = '';
try { htmlCtx = load({ damperRuling: { view: function () { return {}; } } }).render('op01', null); } catch (e) { threw = true; }
a(!threw && /打不开/.test(htmlCtx), 'A ctx 缺失时整块说「打不开」（功能暂不可用，不是抛错）');

console.log('■ B 组：阻尼器真的咬住了好感引擎（行为，不是字面）');
function nest() {
  const sandbox = { window: {}, console: { log: function () {} }, Date: Date, Math: Math, Object: Object, Array: Array, String: String, Number: Number, JSON: JSON, isFinite: isFinite, RegExp: RegExp };
  sandbox.window.WorldAxis = { registerModule: function () {} };
  vm.createContext(sandbox);
  ['engines/damper-ruling.js', 'engines/affection-nexus.js'].forEach(function (f) {
    vm.runInContext(fs.readFileSync(path.join(BASE, f), 'utf8'), sandbox, { filename: f });
  });
  return sandbox.window.WorldAxis;
}
const W = nest();
a(!!W.damperRuling && !!W.affectionNexus, 'B 两台引擎都能在 vm 里装载');
// ① 老形状（不递裁定）：单轮涨幅一字不动
const raw = W.affectionNexus.evolveAffection(null, 30, { turn: 1 });
a(Math.abs(raw.appliedDelta - 12.01) < 0.011 && raw.message.indexOf('单轮配额') < 0,
  'B 不递裁定 ⇒ 老行为逐字保留（实 ' + raw.appliedDelta + '）');
// ② micro_step（±5）：30 的提案被钳到 5
const rMicro = W.damperRuling.normalize({ leverageScore: 2 });
a(rMicro.budget === 'micro_step' && rMicro.cap === 5, 'B 筹码 2 分 ⇒ micro_step / ±5');
const mMicro = W.affectionNexus.evolveAffection(null, 30, { turn: 1, ruling: rMicro });
a(mMicro.appliedDelta === 5 && mMicro.message.indexOf('单轮配额') >= 0,
  'B micro_step 把 30 钳到 5 并如实报（实 ' + mMicro.appliedDelta + '）');
// ③ backfire（越权）：正向指标只许下调或持平
const rBack = W.damperRuling.normalize({ leverageScore: 0, godmode: 0.9 });
a(rBack.budget === 'backfire' && rBack.overreach === true, 'B 越权 ⇒ backfire');
const mBack = W.affectionNexus.evolveAffection(null, 20, { turn: 1, ruling: rBack });
a(mBack.appliedDelta <= 0, 'B backfire 下正向涨幅不得为正（实 ' + mBack.appliedDelta + '）');
// ④ 白名单外的路径不钳（经费/回合这类非态度量不归阻尼器管）
a(W.damperRuling.deltaBounds(rMicro, 'wallet.gold', 0) === null, 'B 非态度量（金钱）不被钳');
a(W.damperRuling.deltaBounds(rMicro, 'affection.fondness', 50) !== null, 'B 态度量（好感）才被钳');

console.log('■ C 组：挂载点（journal 的字面接线）');
a(JOURNAL.indexOf('V44_PAGE_BLOCKS') >= 0, 'C journal 有「页 → 块」表 V44_PAGE_BLOCKS');
IDS.forEach(function (id) {
  a(JOURNAL.indexOf("'" + id + "'") >= 0, 'C 块 ' + id + ' 在挂载表里被指名');
});
a(/if \(!WA\.v44Faces \|\| typeof WA\.v44Faces\.render !== 'function'\) return h;/.test(JOURNAL),
  'C 缺席 v44Faces 时逐字返回原页（与 v43 同形守卫）');
a(/if \(!WA\.v43Faces \|\| typeof WA\.v43Faces\.render !== 'function'\) return h;/.test(JOURNAL),
  'C 老守卫一字未动（v43 页面锁继续有效）');
// 负控制：把挂载表里的一块摘掉 ⇒ 上面的「被指名」必须红（这条是自证，不是断言）
const doctored = JOURNAL.split("'op07'").join("'opXX'");
a(doctored.indexOf("'op07'") < 0, 'C 负控制：摘掉 op07 后 JOURNAL 里确实不再出现该字面');

console.log('■ D 组：来源登记（版权口径：只取机制，不搬代码）');
const ENGINES = ['damper-ruling', 'damper-clamp', 'settle-ticket', 'fact-interval', 'change-blast', 'decision-state', 'write-check', 'prompt-prefix'];
ENGINES.forEach(function (f) {
  const src = fs.readFileSync(path.join(BASE, 'engines', f + '.js'), 'utf8');
  a(/来源登记/.test(src), 'D engines/' + f + '.js 写了来源登记');
  a(/AGPL-3\.0|Apache-2\.0|无许可/.test(src), 'D engines/' + f + '.js 登记了上游许可');
  // v2.669.1（R373 全量回归收口）：原先写的是**精确等于 2.668.0**，而 bump-version 会把
  //   `const VERSION = '<旧>'` 的引擎一起升到新版本（这八台就是），于是 v2.669.0 一升这八条就红。
  //   改成**地板比较**（不早于 2.668.0）——与 tests/run.js 的 verAtLeast 同口径：
  //   版本面不许往回退，但升版不该把锁拽红。
  const vm = /const VERSION = '(\d+)\.(\d+)\.(\d+)'/.exec(src);
  a(!!vm && Number(vm[1]) === 2 && Number(vm[2]) >= 668,
    'D engines/' + f + '.js 版本不早于 2.668.0（实 ' + (vm ? vm[1] + '.' + vm[2] + '.' + vm[3] : '读不到') + '）');
});
a(/来源登记/.test(SRC) || /只取机制/.test(SRC), 'D ui/pages/v44-faces.js 说明了只取机制的口径');

console.log(bad ? 'V44-ENGINES: FAIL（' + bad + '/' + n + '）' : 'V44-ENGINES: pass（' + n + ' 项）');
process.exit(bad ? 1 : 0);
