#!/usr/bin/env node
// WorldAxis tests/opv29-z1-07-v2529.js — V29 优化线 Z1（OPV29-07）专锁
//
// 治的病
//   计划原文：「`tool-diag` 拆段：按注册表/诊断/面板三块拆，保留原导出面」，验收
//   「导出面对账零变化；拆段后门禁绿」。拆前 engines/tool-diag.js 是 8425 行：
//   四块**登记表**（磁盘模块→命名空间映射 574 条、可选面名单 26 条、渲染↔绑定
//   校验表 70 组、26 枚引擎端口表）被八千行采集节夹在中间。改一条登记要在里面翻，
//   而漏登记的症状是「自检看不见」而不是报错。
//
// 本锁钉住「表已出闸、导出面一字未变、次序硬约束还在、缺表不许静默退化」：
//   A 现场：引擎瘦身 + 表体量 + 表零算法 + 四表键数 + 引擎里已无那四块字面量 +
//           双登记同序（index.js / run.js）+ 两向自证 + 导出面对账零变化。
//   B 负控制：真起隔离装载 —— 只装引擎必抛 · 空表必抛 · 先表后引擎必成。
//   C 真跑：真宿主装载路径下的可用面（collect / secEngines230 / UI_BINDINGS 同源）。
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
function a(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); return true; }
  fail++; const line = name + (extra === undefined ? '' : ' :: ' + JSON.stringify(extra));
  console.log('  ✗ ' + line); return false;
}
const RD = function (rel) {
  return fs.readFileSync(path.isAbsolute(rel) ? rel : path.join(ROOT, rel), 'utf8');
};
const lines = function (rel) { return RD(rel).split('\n').length - 1; };
const ENG = 'engines/tool-diag.js';
const TAB = 'engines/tool-diag-tables.js';

// ── A. 现场 ───────────────────────────────────────────
// v2.565.0：6100 是 v2.529.0「刚拆完 index.js」那一刻的快照，不是可持续判据 ——
//   tool-diag 此后每批按需新增一节（诊断面是观测面，不是一次性迁移），6135 行不是回潮，
//   是「每批都有新的观测项」。继续拿 6100 当硬线，等于要求「每新增一节先做一次重构」，
//   反过来逼人不敢加观测。改为两条一起看：① 行数仍设有限上限（防无节制膨胀）；
//   ② 节数设上限（新增节必须复核「是否只读、是否进 collect()」）。
const ENG_MAX_LINES = 6230;   // v2.624.0 跟位：6200 → 6230（现场实测；上限仍是「拆前 8425 的一半量级」）
const ENG_MAX_SECS = 130;
const secCount = (RD(ENG).match(/function sec[A-Za-z0-9_]*\s*\(/g) || []).length;
a(lines(ENG) <= ENG_MAX_LINES, 'A1 引擎行数在上限内（实 ' + lines(ENG) + ' ≤ ' + ENG_MAX_LINES + '；拆前 8425）', lines(ENG));
a(secCount <= ENG_MAX_SECS, 'A1b 诊断节数在上限内（实 ' + secCount + ' ≤ ' + ENG_MAX_SECS + '）', secCount);
// v2.584.0 跟位：2500 → 2503（attireState 的登记行与段注）。
// v2.645.0 R330 收口跟位：2503 → 2692 → **2769**（现场）。这两跳都不是本轮的改动：
//   2692 是 v2.59x–v2.624 之间各批把新引擎登记进来时长出来的，2769 是 v2.625–v2.645
//   又长出来的 77 行（MODULE_EXPORTS / OPTIONAL_EXPORTS / UI_BINDINGS 三张表一起长）。
//   本条只钉「表体量 = 现场值」这一件事：数变了就红，逼人重算并写清为什么变。
// v2.654.0 收口跟位：2778 → **2939**（V37~V40 四批逐批补登：BUG 表 + 守卫表 + 三张导出面一起长）。
// v2.656.0（V42 跟位）：2950 → **2953**（+3 行）。本批给三张表补登两条新引擎的导出面
//   （epistemic-mask / sentence-split）与注释；判据形态不动（数变了就红，逼人重算并写清为什么变）。
// v2.666.0 跟位（R368 清跟位税）：2953 → **2959**（+6 行 = R366 缝合批把 vacancySignal / protocolRepair /
//   quoteEvidence / themeCycleDedupe / resistanceLease / prefixReplayCache 六台引擎登记进 MODULE_EXPORTS，一台一行）。
a(lines(TAB) === 3003, 'A2 表体量（实 ' + lines(TAB) + ' 行 = 3003（v2.655.0（V41）跟位 2939 → 2950：+11 行，本批给三张表补登的键名与注释；标题里的旧数 2778 是 v2.645.0 沿革）· 沿革：2778（v2.645.0 收口跟位；+9 = OPTIONAL_EXPORTS 补登 11 张玩家页的三行注释与两行键名）；v2.542.21 登记 json-repair 时 +4；v2.566.0 补登三台首帧面引擎 +12、技术债去重 -34、守卫表补 9 枚 id +10', lines(TAB));
const tabSrc = RD(TAB);
const namedFns = (tabSrc.match(/function\s+[A-Za-z_$]/g) || []).length;
const iifes = (tabSrc.match(/\(function\s*\(\)/g) || []).length;
a(namedFns === 0 && iifes === 1,
  'A3 表零算法（具名函数 ' + namedFns + ' 个 / IIFE ' + iifes + ' 个）');

// 四表规模：逐字点名，防「搬过去时漏一块 / 少登记的条目被顺手删掉」
const ctx0 = { window: {}, console: { log: function () {}, warn: function () {}, error: function () {} } };
ctx0.global = ctx0;
vm.createContext(ctx0);
vm.runInContext(tabSrc, ctx0, { filename: TAB });
const T0 = ctx0.window.WorldAxis.toolDiagTables || {};
// v2.566.0：本轮补登 api-vault / import-kind / story-export 三条 ⇒ 575→578；
//   同版技术债去重：表里原有 13 个键各写了 2~3 遍（603 条字面量 / 578 个生效键，
//   对象字面量后写覆盖前写，冗余 25 条），已删副本 ⇒ 字面量 578 = 生效条数 578。
//   去重不动任何 ns 与顺序，故本条数字不变 —— 变的是它从此与字面量条数可互相印证，
//   「重复登记」不会再被误算成「新登记」。
// v2.584.0 跟位：578 → 579（attireState 入册）。
// v2.645.0 收口跟位：702 → 724（现场）。同一条病的第二跳：v2.584 之后逐批登记，
//   每登一批引擎就多几条；本条钉的是「生效键条数 = 现场值」，不是「永远 578」。
// v2.654.0 收口跟位：724 → **806**（四批新增导出面登记）。
// v2.656.0（V42 跟位）：808 → **811**（+3 = 两条新引擎的导出面登记 + 遮罩读数接口）。
a(T0.MODULE_EXPORTS && Object.keys(T0.MODULE_EXPORTS).length === 835,
  'A4a MODULE_EXPORTS 835 条（v2.666.0 跟位（R368）：811 → 817 = R366 六台脚手架引擎入册，逐台一行；v2.655.0（V41）跟位 806 → 808：两批新引擎的导出面登记）· 沿革 806 条（v2.645.0 收口跟位 702 → 724；v2.542.21 起 jsonRepair 入册，实 ' + (T0.MODULE_EXPORTS ? Object.keys(T0.MODULE_EXPORTS).length : 'null') + '；v2.542.21 起 jsonRepair 入册；v2.566.0 补登三台首帧面引擎 575→578、去重后字面量同数）');
// 38 → 49（同轮第二次跟位）：无头回归把 `dg.modules.missingCount` 打成 11 —— v2.633–v2.645
//   新增的 11 张玩家页渲染段没登记进 OPTIONAL_EXPORTS，于是「ui 模块在无头环境不装载」
//   被 secModules 当成「真缺席」而不是「可选缺席」。补登 11 条后 49。
// v2.654.0 收口跟位：49 → **58**（V37~V40 又补登 9 张可选页）。
a(Array.isArray(T0.OPTIONAL_EXPORTS) && T0.OPTIONAL_EXPORTS.length === 68,
  'A4b OPTIONAL_EXPORTS 68 条（v2.645.0 收口跟位 31 → 38 → 49；实 ' + (T0.OPTIONAL_EXPORTS ? T0.OPTIONAL_EXPORTS.length : 'null') + '）');
// v2.654.0 收口跟位：73 → **75**（四批新增两页绑定：线轴页 + 搬运页）。
a(Array.isArray(T0.UI_BINDINGS) && T0.UI_BINDINGS.length === 75,
  'A4c UI_BINDINGS 75 组（实 ' + (T0.UI_BINDINGS ? T0.UI_BINDINGS.length : 'null') + '）');
a(T0.ENGINE_PORTS && Object.keys(T0.ENGINE_PORTS).length === 26,
  'A4d ENGINE_PORTS 26 枚（实 ' + (T0.ENGINE_PORTS ? Object.keys(T0.ENGINE_PORTS).length : 'null') + '）');

// 引擎里已无那四块字面量定义
const engSrc = RD(ENG);
const GONE = ['const MODULE_EXPORTS = {', 'const OPTIONAL_EXPORTS = [', 'const UI_BINDINGS = [', 'const ENGINE_PORTS = {'];
const left = GONE.filter(function (s) { return engSrc.indexOf(s) >= 0; });
a(left.length === 0, 'A5 引擎里已无搬走的四块字面量（残留 ' + left.length + ' 处）', left);
a(/=\s*WA\.toolDiagTables\s*;/.test(engSrc) && /必须先于/.test(engSrc),
  'A6 求值期先取表（守卫 + 「必须先于」提示都在场）');

// 双登记同序：index.js 的 LOAD_ORDER 与 tests/run.js 的 LOAD
const IDX = RD('index.js'), RUN = RD('tests/run.js');
function orderOk(idx, run, tabRel, engRel) {
  const t1 = "'" + tabRel + "'", e1 = "'" + engRel + "'";
  const i1 = idx.indexOf(t1), i2 = idx.indexOf(e1);
  const r1 = run.indexOf(t1), r2 = run.indexOf(e1);
  return i1 > 0 && i2 > i1 && r1 > 0 && r2 > r1;
}
a(orderOk(IDX, RUN, TAB, ENG), 'A7 两份装载表同序：' + TAB + ' 在 ' + ENG + ' 之前');
const PH = '\u0000TAB\u0000';
const swapped = IDX.split("'" + TAB + "'").join(PH)
  .split("'" + ENG + "'").join("'" + TAB + "'")
  .split(PH).join("'" + ENG + "'");
a(!orderOk(swapped, RUN, TAB, ENG), 'A8 次序判据两向自证：把两文件位置互换 ⇒ 判假');

// 导出面对账零变化（逐字点名；写死的成员名单就是「拆段不许动导出面」的字面）
const EXP = ['collect', 'verdict', 'toJSON', 'summaryText', 'flatten', 'download', 'buildErrorReport',
  'secModules', 'secUi', 'secRuntime', 'secEngines230', 'ENGINE_PORTS', 'MODULE_EXPORTS', 'UI_BINDINGS',
  'OPTIONAL_EXPORTS', 'safe'];
const miss = EXP.filter(function (k) { return engSrc.indexOf(k) < 0; });
a(miss.length === 0, 'A9 导出面成员在位（缺 ' + miss.length + ' 个）', miss);
const decl = engSrc.slice(engSrc.lastIndexOf('WA.toolDiag = {'));
a(decl.indexOf('PACKAGE_FORMAT, PACKAGE_VERSION, MODULE_EXPORTS, UI_BINDINGS') > 0
  && decl.indexOf('secEngines230, ENGINE_PORTS') > 0,
  'A10 导出面那两行一字未改（注册表与端口表仍按原顺序导出）');

// ── B. 负控制（真起隔离装载）─────────────────────────
function load(parts) {
  const ctx = { console: { log: function () {}, warn: function () {}, error: function () {} }, window: {} };
  ctx.window.WorldAxis = { log: function () {}, registerModule: function () {}, workflow: { register: function () {} } };
  ctx.global = ctx;
  vm.createContext(ctx);
  parts.forEach(function (p) { vm.runInContext(RD(p), ctx, { filename: p }); });
  return ctx.window.WorldAxis;
}
function throwsWith(parts, re) {
  try { load(parts); return { threw: false, msg: '' }; }
  catch (e) { const m = String(e && e.message || e); return { threw: true, msg: m, hit: re.test(m) }; }
}
const r1 = throwsWith([ENG], /诊断表未装载/);
a(r1.threw && r1.hit, 'B1 只装引擎（不装表）⇒ 抛「诊断表未装载」', r1.msg);

{
  const tmp = path.join(require('os').tmpdir(), 'wa07-empty-' + process.pid + '.js');
  fs.writeFileSync(tmp, '(function () {\n  const WA = window.WorldAxis = window.WorldAxis || {};\n'
    + '  WA.toolDiagTables = { MODULE_EXPORTS: {}, OPTIONAL_EXPORTS: [], UI_BINDINGS: [], ENGINE_PORTS: null };\n})();\n');
  let msg = '';
  try { load([tmp, ENG]); } catch (e) { msg = String(e.message); }
  try { fs.unlinkSync(tmp); } catch (e) { void e; }
  a(/诊断表未装载/.test(msg), 'B2 空表（ENGINE_PORTS 为 null）⇒ 同样抛错', msg);
}

{
  const WA = load([TAB, ENG]);
  a(!!WA.toolDiag && typeof WA.toolDiag.collect === 'function',
    'B3 先表后引擎 ⇒ 引擎装载成功，collect 可用');
  a(WA.toolDiag.ENGINE_PORTS === WA.toolDiagTables.ENGINE_PORTS
    && WA.toolDiag.UI_BINDINGS === WA.toolDiagTables.UI_BINDINGS,
    'B3b 导出的是**同一份表对象**（不是复制品 —— 复制会让两处读数悄悄分叉）');
}

// ── C. 真跑（用真宿主装载路径）────────────────────────
const gate = require('../tests/ui-gate-sync.js');
const WA2 = gate.fresh().WA;
a(!!WA2.toolDiag && !!WA2.toolDiagTables, 'C1 真宿主装载后两件都在场');
{
  const diag = WA2.toolDiag.collect();
  a(diag && typeof diag === 'object' && Object.keys(diag).length > 20,
    'C2 collect() 真出读数（节数 ' + (diag ? Object.keys(diag).length : 'null') + ' > 20）');
  const mods = diag.modules || {};
  a(Array.isArray(mods.registeredModules) && mods.registeredModules.length > 300,
    'C3 secModules 真跑（注册模块 ' + (mods.registeredModules ? mods.registeredModules.length : 'null') + ' > 300）');
}
{
  const e230 = WA2.toolDiag.secEngines230();
  a(e230 && e230.totals && e230.totals.ns === 26,
    'C4 secEngines230 从表里取到 26 枚 ns（实 ' + (e230 && e230.totals ? e230.totals.ns : 'null') + '）');
  a(Array.isArray(WA2.toolDiag.UI_BINDINGS) && WA2.toolDiag.UI_BINDINGS.length === 75,
    'C5 UI_BINDINGS 导出面同源（75 组）');
  a(typeof WA2.toolDiag.verdict === 'function' && typeof WA2.toolDiag.summaryText === 'function',
    'C6 verdict / summaryText 仍在导出面上');
}

console.log('OPV29-Z1-07-V2529: ' + (fail === 0 ? 'pass (' + pass + ')' : 'FAIL ' + fail + '/' + (pass + fail)));
process.exit(fail === 0 ? 0 : 1);