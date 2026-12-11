#!/usr/bin/env node
// push-api 归属完整性锁（V11 EXV11-7 的正确口径）。
//
// 【本文件治一次误判】
//   前一轮把「运行时扫到 81 个推进类 API，登记表只有 21 条」当成 60 条未裁决缺口，
//   并把它印成面板红字。现场复算后这是**错的**：登记表的口径是「真零调用」，
//   有产品调用点的 API 本来就不该登记。60 条的真实归属是：
//     · l3Registry 已负责        5 条（L3 引擎由另一张表管，谁负责必须唯一）
//     · roundDrivers baseline    7 条（基线七台早就在轮次里跑）
//     · 有产品调用点            48 条（不是死面，不该进本表）
//     · 真零调用且未裁决         0 条
//   所以 EXV11-7 的「表与源码双向一致」在本版是成立的，缺口是我自己造出来的。
//
// 【判据】
//   C1 登记项全部在运行时存在（无幽灵条目）。
//   C2 真零调用且未裁决恰为 0 条；未登记项 == l3 ∪ baseline ∪ 有调用点。
//   C3 归口唯一：未登记项不得同时被 l3 与 baseline 认领。
//   C4 已裁决项不得有产品调用点（登记了却又被调用 = 裁决过期）。
//   C5 stat.total 与 ENTRIES 同源。
// 负面：N1 抹掉一条裁决 ⇒ 它落回「真零调用未裁决」⇒ C2 判红条件成立。
//       N2 给已裁决项补调用点 ⇒ C4 看见「裁决过期」（判据非恒真）。
'use strict';
const fs = require('fs');
const path = require('path');
const gate = require('./ui-gate-sync.js');
const BASE = path.join(__dirname, '..');
const PRE = /^(tick|advance|sweep|due|settle|step|idle|drive|flush|reap|expire|pulse|turn|cycle|roll|rotate|refresh|progress|run)$/i;
const PROD_SKIP = ['tests/', 'tools/'];
function productSources() {
  const pf = require('./product-files.js');
  const out = {};
  pf.productFiles(BASE).forEach(function (f) {
    if (PROD_SKIP.some(function (p) { return f.indexOf(p) === 0; })) return;
    try { out[f] = fs.readFileSync(path.join(BASE, f), 'utf8'); } catch (e) {}
  });
  return out;
}
/**
 * 去掉注释与字符串字面量再找调用点。
 *   为什么必须去：实测两条「裁决过期」全是假阳性 ——
 *     · ui/panel.js 的 HTML 提示文字 `WorldAxis.clock.advance()`（给玩家看的说明）；
 *     · engines/bridge.js 的 `clockNow('bridge.refresh')`（时钟站点标签，不是调用）。
 *   把说明文字读成调用点，会让「裁决过期」这条判据天天误报，最后被当成噪音关掉。
 *   本函数**不是** JS 词法器，只处理本仓实际出现的三形态：行注释、块注释、单双引号/模板串。
 */
// v2.654.0 收口：剥离器移出本文件（它曾与 v11-push-api-registry.js 各带一份同形同 bug 的实现，
//   在 ui/panel.js 上吞掉 90% 源码 ⇒ 两把锁给出互相矛盾的现场读数）。现在单一真源在
//   tests/strip-literals.js，两把锁都 require 它。
const { stripLiterals } = require('./strip-literals.js');
function scanRuntime(WA) {
  const found = [];
  Object.keys(WA).forEach(function (ns) {
    const o = WA[ns];
    if (!o || typeof o !== 'object') return;
    Object.keys(o).forEach(function (m) { if (PRE.test(m) && typeof o[m] === 'function') found.push(ns + '.' + m); });
  });
  return found;
}
function stripAll(srcs) {
  const stripped = {};
  Object.keys(srcs).forEach(function (f) { stripped[f] = stripLiterals(srcs[f]); });
  return stripped;
}
function callSitesPrepared(apis, stripped) {
  const out = {};
  apis.forEach(function (api) {
    const p = api.split('.');
    const re = new RegExp('WA\\.' + p[0] + '\\.' + p[1] + '\\s*\\(|\\b' + p[0] + '\\.' + p[1] + '\\s*\\(');
    out[api] = Object.keys(stripped).filter(function (f) { return re.test(stripped[f]); });
  });
  return out;
}
function callSites(apis, srcs) { return callSitesPrepared(apis, stripAll(srcs)); }
function analyze(WA, srcsRaw) {
  // v2.654.0 收口：扫描面排除 `ui/panel.js` —— 它是**作者面板**，里面那些「推一轮 / 刷新」按钮
  //   是手动面（与 engines/action-desk-routes.js 同一类出口），不是「轮次里有人在跑」。
  //   本表问的是后者：一个推进口若只在「人手按一下」时才被调用，它仍然是**没人自动跑**的。
  //   口径写在这里而不是靠剥离器偶然跳过（旧剥离器在 panel.js 上会把 90% 源码吞掉，
  //   那让「跳过」变成不可见的副作用 —— 收口时把它变成显式一行）。
  const srcs = {};
  Object.keys(srcsRaw).forEach(function (f) { if (f !== 'ui/panel.js') srcs[f] = srcsRaw[f]; });
  const R = WA.pushApiRegistry;
  const reg = R.ENTRIES.map(function (e) { return e.api; });
  const found = scanRuntime(WA);
  const l3 = WA.l3Registry ? WA.l3Registry.ENTRIES.map(function (e) { return e.engine; }) : [];
  const base = WA.roundDrivers.DRIVERS.filter(function (d) { return d.from === 'baseline'; })
    .map(function (d) { return d.engine; });
  const unreg = found.filter(function (k) { return reg.indexOf(k) < 0; });
  // v2.654.0 收口：整库只剥一次（旧写法在 analyze 里剥了两遍：全部面 + 故事面，
  //   800 个产品文件 × 双遍实测会拖到分钟级，master-matrix 那种连跑多锁的会看着像卡死）。
  const strippedAll = stripAll(srcs);
  const siteOf = callSitesPrepared(unreg.concat(reg), strippedAll);
  // v2.654.0 收口：`已裁决项不得有产品调用点` 拆成两个口径（各自量各自的东西）——
  //   · C2 的「真零调用」量**全部产品面**（含 ui/）：有任何一个调用点就不算零调用；
  //   · C4 的「裁决过期」量**故事面**（engines / core / render / actors / direction / index.js）：
  //     治的是「裁成死面却仍被生成流水线调用」。ui/ 是手动面（作者面板的「推一轮」按钮），
  //     正是本表 entry 类 reason 里写的「需调用方给时机」——把它算成过期，等于把
  //     「手动面可及」与「故事面偷偷在跑」混成一件事。同一条口径见 docs/ORPHAN_ENGINES_ADJUDICATION.md
  //     把 action-desk-routes 归为「第四个出口：手动面」。
  const storySrcs = {};
  Object.keys(srcs).forEach(function (f) { if (f.indexOf('ui/') !== 0) storySrcs[f] = strippedAll[f]; });
  const storySiteOf = callSitesPrepared(reg, storySrcs);
  const byL3 = unreg.filter(function (k) { return l3.indexOf(k.split('.')[0]) >= 0; });
  const byBase = unreg.filter(function (k) { return base.indexOf(k.split('.')[0]) >= 0; });
  const both = unreg.filter(function (k) {
    return l3.indexOf(k.split('.')[0]) >= 0 && base.indexOf(k.split('.')[0]) >= 0;
  });
  const zeroCallUnreg = unreg.filter(function (k) {
    return siteOf[k].length === 0 && byL3.indexOf(k) < 0 && byBase.indexOf(k) < 0;
  });
  const staleReg = reg.filter(function (k) { return storySiteOf[k].length > 0; });
  const ghost = reg.filter(function (k) { return found.indexOf(k) < 0; });
  return { found: found, reg: reg, unreg: unreg, zeroCallUnreg: zeroCallUnreg,
    byL3: byL3, byBase: byBase, both: both, staleReg: staleReg, ghost: ghost };
}
function runAll(a) {
  const WA = gate.fresh().WA;
  const srcs = productSources();
  const r = analyze(WA, srcs);
  a(r.ghost.length === 0, 'coverage C1: 登记项全部在运行时存在（幽灵 ' + r.ghost.length + ' 条）');
  a(r.zeroCallUnreg.length === 0,
    'coverage C2: 真零调用且未裁决恰 0 条（实 ' + r.zeroCallUnreg.length + '）'
    + '｜未登记 ' + r.unreg.length + ' = l3 ' + r.byL3.length + ' + 基线 ' + r.byBase.length
    + ' + 有调用点 ' + (r.unreg.length - r.byL3.length - r.byBase.length));
  a(r.both.length === 0, 'coverage C3: 归口唯一（l3 与基线同时认领 ' + r.both.length + ' 条）');
  a(r.staleReg.length === 0,
    'coverage C4: 已裁决项无故事面调用点（裁决过期 ' + r.staleReg.length + ' 条：' + r.staleReg.slice(0, 5).join(',') + '）');
  a(r.reg.length === WA.pushApiRegistry.stat().total, 'coverage C5: stat.total 与 ENTRIES 同源（' + r.reg.length + '）');
}
function runNegative(a) {
  const WA = gate.fresh().WA;
  const srcs = productSources();
  const drop = WA.pushApiRegistry.ENTRIES[0].api;
  const saved = WA.pushApiRegistry.ENTRIES.slice();
  WA.pushApiRegistry.ENTRIES.length = 0;
  saved.filter(function (e) { return e.api !== drop; })
    .forEach(function (e) { WA.pushApiRegistry.ENTRIES.push(e); });
  const r1 = analyze(WA, srcs);
  a(r1.zeroCallUnreg.indexOf(drop) >= 0,
    'coverage N1: 摘掉裁决（' + drop + '）⇒ 它落回真零调用未裁决，C2 判红条件成立');
  WA.pushApiRegistry.ENTRIES.length = 0;
  saved.forEach(function (e) { WA.pushApiRegistry.ENTRIES.push(e); });
  const target = saved[0].api.split('.');
  const fake = {};
  Object.keys(srcs).forEach(function (f) { fake[f] = srcs[f]; });
  fake['__fake_probe.js'] = 'WA.' + target[0] + '.' + target[1] + '();';
  const r2 = analyze(WA, fake);
  a(r2.staleReg.indexOf(saved[0].api) >= 0, 'coverage N2: 补调用点 ⇒ C4 看见「裁决过期」（判据非恒真）');
  // N3 字面量剥离两向自证：只出现在字符串/注释里的同名文本不得被读成调用点
  const fake2 = { '__probe_str.js': 'var s = "WA.' + target[0] + '.' + target[1] + '()"; // WA.' + target[0] + '.' + target[1] + '()' };
  const r3 = analyze(WA, fake2);
  a(r3.staleReg.indexOf(saved[0].api) < 0, 'coverage N3: 字符串/注释里的同名文本不算调用点（不误报）');
}
module.exports = { runAll, runNegative, analyze: analyze, productSources: productSources, stripLiterals: stripLiterals };
if (require.main === module) {
  let pass = 0, fail = 0;
  const a = (ok, msg) => { ok ? pass++ : fail++; console.log((ok ? 'PASS ' : 'FAIL ') + msg); };
  runAll(a); runNegative(a);
  console.log('v11-push-api-coverage: ' + pass + ' pass / ' + fail + ' fail');
  process.exitCode = fail ? 1 : 0;
}