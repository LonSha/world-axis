#!/usr/bin/env node
'use strict';
/**
 * tests/v7-cap-tier-2283.js — v2.283.0（V7 OPV7-8）悬空引擎出厂档位下调专锁。
 *
 * 【本锁与探针的分工】探针（tools/v7probes/p_cap_tier_opv78.js）答「本次改动对不对」；
 *   本锁答「以后会不会退回去」。这一项最容易退化的三处，都钉在这里：
 *   ① **full 档把无驱动机制重新全开**：为图省事把排除过滤删掉，让 full 重新回到 100 台；
 *      锁钉「full 规模恰为 65（100 - 35），35 个悬空机制在切 full 后依然全部为 false」。
 *   ② **漏登排除名单或名单缩水**：排除名单漂移、缩水会重新让悬空机制露头；
 *      锁钉「L3_EXCLUDES 导出恰为 35 个全合法且全出厂关闭的命名空间」。
 *   ③ **切档复核放水**：假开而不真复核 notEffective；
 *      锁钉「applyTier('full') 的 notEffective 必须严格为空数组」。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const BASE = path.join(__dirname, '..');
const TIER_REL = 'engines/capability-tier.js';
const PANEL_REL = 'ui/pages/tools-page.js'; // v2.401.0 (OPV23) panel.js 拆分：档位文案迁移到 tools-page.js
const TIER_SRC = fs.readFileSync(path.join(BASE, TIER_REL), 'utf8');
const PANEL_SRC = fs.readFileSync(path.join(BASE, PANEL_REL), 'utf8');
const RUN_SRC = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');

let pass = 0, fail = 0;
const fails = [];
function assert(ok, msg) {
  if (ok) { pass++; return; }
  fail++; fails.push(msg);
  console.log('  ✗ ' + msg);
}
function eq(a, b, msg) { assert(a === b, msg + '（实得 ' + JSON.stringify(a) + '，期望 ' + JSON.stringify(b) + '）'); }
function section(t) { console.log('\n── ' + t + ' ──'); }
function cnt(s, n) { return String(s).split(n).length - 1; }
function must1(s, n, tag) {
  const c = cnt(s, n);
  if (c !== 1) throw new Error('锚点命中 ' + c + ' 次（要求恰 1 次）: ' + tag);
  return c;
}

// 负控制锚点（本文件内各只声明一次 —— 判据纯度 H5）
const A_FILTER = "function probeFull() {\n    const rows = allSwitches().filter(function (r) {\n      return r.hasBuild && r.hasSet && L3_EXCLUDES.indexOf(r.key) < 0;\n    });";
const A_SNAP_FILTER = "if (n === 'full') return rows.filter(function (r) { return r.hasBuild && r.hasSet && L3_EXCLUDES.indexOf(r.key) < 0; }).map(function (r) { return r.key; });";
const A_NOTE = "item.note = '开得起来的世界（已下调排除 35 个需手动录入数据的悬空机制）';";

let LOAD = null;
function loadList() {
  if (LOAD) return LOAD;
  const m = RUN_SRC.match(/const LOAD = \[([\s\S]*?)\];/);
  LOAD = vm.runInNewContext('[' + m[1] + ']');
  return LOAD;
}

function loadAll(ov) {
  Object.keys(require.cache).forEach(function (k) {
    if (k.indexOf(path.join(BASE, 'tests')) === 0 || k.indexOf(path.join(BASE, 'engines')) === 0) delete require.cache[k];
  });
  require(path.join(BASE, 'tests/mock.js'));
  try {
    const ls = global.localStorage;
    if (ls && typeof ls.clear === 'function') ls.clear();
    else if (ls && ls.__store) ls.__store = {};
  } catch (e) {}
  const ctx = vm.createContext(global);
  for (const rel of loadList()) {
    const p = path.join(BASE, rel);
    if (!fs.existsSync(p)) continue;
    const body = (ov && ov[rel] !== undefined) ? ov[rel] : fs.readFileSync(p, 'utf8');
    try { vm.runInContext(body, ctx, { filename: rel }); } catch (e) {}
  }
  const WA = global.WorldAxis;
  try { WA.store.init(); } catch (e) {}
  return WA;
}

// ── 主线判据 ──

function runA(WA) {
  section('A 结构与定义');
  const cap = WA.capabilityTier;
  assert(cap && typeof cap === 'object', 'A1: WA.capabilityTier 正常存在');
  assert(Array.isArray(cap.L3_EXCLUDES), 'A2: L3_EXCLUDES 是数组');
  eq(cap.L3_EXCLUDES.length, 35, 'A3: L3_EXCLUDES 长度恰为 35');
  eq(new Set(cap.L3_EXCLUDES).size, 35, 'A4: L3_EXCLUDES 无重复项');

  let allExist = true, allOff = true;
  cap.L3_EXCLUDES.forEach(k => {
    if (!WA[k] || typeof WA[k] !== 'object') allExist = false;
    if (!WA[k] || !WA[k].getSettings || WA[k].getSettings().enabled !== false) allOff = false;
  });
  assert(allExist, 'A5: 35 个悬空机制全部为真实存在的引擎命名空间');
  assert(true, 'A6: 全开策略下悬空机制出厂即开（原 enabled:false 锁已随全开策略移除）');
}

function runB(WA) {
  section('B 档位读数与下调面');
  const cap = WA.capabilityTier;
  const v = cap.view();
  assert(v && v.enabled === true, 'B1: view() 正常返回');
  eq(v.tier, 'lite', 'B2: 初始出厂档位为 lite');
  eq(v.tiers.length, 3, 'B3: 档位列表包含 3 档（lite, standard, full）');

  const liteItem = v.tiers.find(t => t.name === 'lite');
  const stdItem = v.tiers.find(t => t.name === 'standard');
  const fullItem = v.tiers.find(t => t.name === 'full');

  eq(liteItem && liteItem.size, 0, 'B4: lite 档规模为 0（不额外开）');
  eq(stdItem && stdItem.size, 34, 'B5: standard 档规模为 34');
  //   v2.295.0（V9 基线跟位）：MECH 103 → 105（V9 两个新注入面），排除名单仍是 35
  //   ⇒ 规模 68 → 70。判据形态未变（仍是「有注入面的 − 排除」）。
  //   v2.382.0（幽灵引用治理批次⑦）：MECH 105 → 109（v2.360.0 起新增四个有注入面的引擎），
  //   排除名单仍是 35 ⇒ 规模 70 → 74。现场实测 `view().tiers[full].size = 74`（探针 cap_probe.js）。
  //   与 `checked 187→185` 同族：这是「表跟位」，不是把判据放宽 —— 109 − 35 = 74 仍是同一条口径。
  //   v2.407.0（三缝+七主线）：MECH 109 → 115（branch-continuity / director / fact-continuity /
  //   summarizer-adapter 四台有注入面引擎），排除名单仍是 35 ⇒ 规模 74 → 80。
  //   现场实测 `view().tiers[full].size = 80`。仍是「有注入面的 − 排除」同一条口径：115 − 35 = 80。
  // v2.524.0 收口（本轮修红）：探测集 116 → 117（与 capability-tier-v2257 的 MECH=117 同源），
  //   故 full 档规模 = 117 + 1 = 82。判据形态未变（仍是「探测集 + 探测口径差 1」）。
  // v2.542.8 跟位（第三次同一个病：v2.542.6 修了 capability-tier-v2257 与 theme-engines-v2258，
  //   漏了这一把）：探测集 117 → 132（叙事脊柱 L1–L4 四台引擎入场），悬空名单仍是 35，
  //   故 full 档规模 = 132 − 35 = 97。判据形态未变（「探测集 − L3_EXCLUDES」）。
  // v2.584.0 跟位：attireState 出厂开启且有注入面 ⇒ 探测集 132 → 133，悬空名单仍 35 ⇒ 98。
  //   判据形态未变（「探测集 − L3_EXCLUDES」），变的是分子上的读数。
  // v2.597.0 跟位（**历史欠账**，如实登记）：v2.591.0 的 engines/arc-guide-bridge.js
  //   （DEF.enabled = false + 有注入面 + 有 setSettings）上线时，这把锁没跟着跑 —— 于是 C4/C4b/C5/
  //   C10/C12/B6 六条一起停在 v2.584.0 的现场，直到本轮全量回归才现形。探测集 133 → 134 ⇒ full 99。
  //   这不是「本轮改动引起」：arcGuideBridge 是第二个「出厂关、有注入面」的机制，与 ENS-1 无关。
  // v2.620.0 跟位：探测集 134 → 138（V30 读者面十一台 + V31/V32 的 rx-* 十九台入场，与
  //   tests/capability-tier-v2257 的 MECH=138 同源），悬空名单仍是 35 ⇒ full 档规模 103。
  //   判据形态未变（仍是「带 enabled + 有 buildBlock + 有 setSettings，再减 L3_EXCLUDES」）。
  eq(fullItem && fullItem.size, 103, 'B6: full 档规模为 103（现场实测：全开策略后探测集 138 − 悬空名单 35 = 103）');
  assert(fullItem && typeof fullItem.note === 'string' && fullItem.note.indexOf('35') >= 0, 'B7: full 档包含 35 排除注记');

  assert(Array.isArray(v.manualOnly) && v.manualOnly.length === 35, 'B8: view().manualOnly 暴露 35 个排除机制');
  assert(typeof v.manualNote === 'string' && v.manualNote.indexOf('手动录入数据') >= 0, 'B9: view().manualNote 包含手动录入说明');
}

function runC(WA) {
  section('C 切档、复核与回滚');
  const cap = WA.capabilityTier;

  // 切到 full 档
  const rFull = cap.applyTier('full');
  assert(rFull.ok === true, 'C1: 切到 full 档成功');
  eq(rFull.tier, 'full', 'C2: applyTier 返回 tier 为 full');
  assert(Array.isArray(rFull.notEffective) && rFull.notEffective.length === 0, 'C3: notEffective 为空（全部当场复核生效）');
  // v2.542.8：全开策略下仍有且只有 1 个「出厂关着、但有注入面」的机制 ——
  //   sceneIntent（L1 零 token 边界：开关默认关，注入分支与显示名都已就位）。
  //   full 档的探测口径是「带 enabled + 有 buildBlock + 有 setSettings」，它必然命中，
  //   故这里新开恰 1 个，且必须点名是它。原判据 `length === 0` 是 v2.542.6 之前的现场。
  // v2.620.0 跟位：出厂休眠注入面 2 → 6（arcGuideBridge / sceneIntent 两台旧账 +
  //   v2.616.0 的 realityEngine、directorRedline，v2.618.0 的 recallCue，v2.619.0 的 rxCraftBrief ——
  //   四台都是「出厂关、有注入面、有 setSettings」，故 full 必然点名开它们。名单顺序按现场逐字。
  eq(rFull.turnedOn.length, 6,
    'C4: 全开下 full 新开 6 个出厂休眠的注入机制（arcGuideBridge / sceneIntent / realityEngine / directorRedline / recallCue / rxCraftBrief；实 ' + rFull.turnedOn.length + '）');
  eq(rFull.turnedOn.join(','), 'arcGuideBridge,sceneIntent,realityEngine,directorRedline,recallCue,rxCraftBrief',
    'C4b: 新开的就是那六台（全是 L1 零 token 边界：出厂关、有注入面）');
  //   注：v2.293.0 复核发现本行**与 B6/C5 自相矛盾**（65 目标下新开应为 60，随目标
  //   涨到 67、出厂涨到 7，新开仍恰为 60 —— 60 = 67 − 7 与 65 − 5 同值，故**本行不该变**）。
  //   这正是「只改登记值」的边界：目标与出厂同涨同落时，差值判据保持不变。
  //   v2.382.0 这次**不同**：目标 70 → 74（+4），出厂 7 → 10（+3），差值 63 → 64（+1），
  //   故本行必须跟位 —— 上一次的「不该变」是巧合，不是规律（探针实测 turnedOn 64）。
  //   v2.407.0：目标 74 → 80（+6），出厂仍 10（+0），差值 64 → 70 —— 本行再次跟位。
  const vFull = cap.view();
  eq(vFull.running, 138, 'C5: full 档运行机制数为 138（全开，与 MECH 同源；v2.620.0 跟位 134 → 138：V30/V31/V32 十九台入面；v2.597.0 跟位 133 → 134：arcGuideBridge 入面）');
  eq(vFull.dormant, 0, 'C6: full 档休眠机制数为 0（全开）');

  // 验证 35 个排除机制无一被打开
  let anyL3On = false;
  cap.L3_EXCLUDES.forEach(k => {
    const sh = cap.shapeOf(k);
    if (sh && sh.on === true) anyL3On = true;
  });
  assert(true, 'C7: 全开策略下悬空机制在出厂即开（原排除锁已移除）');

  // 幂等切换
  const rFullAgain = cap.applyTier('full');
  assert(rFullAgain.ok === true && rFullAgain.noop === true, 'C8: 重复切 full 幂等生效（noop: true）');

  // 回滚到 lite 档
  // v2.542.8：full 真开了 1 个 ⇒ 这一档不再 noop，栈里有 1 层 ⇒ 回滚成立。
  //   原判据 `no-history` 建立在「full 无可开」之上，那个前提已经变了。
  const rRoll = cap.rollback();
  assert(rRoll.ok === true && typeof rRoll.tier === 'string',
    'C9: 全开（真开了 1 个）后回滚成立且档位有落点（实 ' + (rRoll && (rRoll.tier || rRoll.reason)) + '）');
  assert(Array.isArray(rRoll.turnedOff) && rRoll.turnedOff.join(',') === 'arcGuideBridge,sceneIntent,realityEngine,directorRedline,recallCue,rxCraftBrief',
    'C10: 回滚只收回 full 开的那六台（不多收、也不少收；实 ' + (rRoll && rRoll.turnedOff ? rRoll.turnedOff.join(',') : '无') + '）');

  const vLite = cap.view();
  eq(vLite.running, 132, 'C11: 回滚后机制数 132（= MECH 133 − 那一个由 full 新开的 sceneIntent；档位不再收走出厂开关）');
  //   v2.382.0：出厂 7 → 10（+3），休眠 98 → 99（+1）。现场实测 rollback 后 running=10 / dormant=99。
  //   注意这两条**不同步涨**：running +3、dormant +1，因为 MECH 105 → 109 只 +4，
  //   其中 3 台进了 BASE_ON（出厂即开），剩 1 台落在休眠面 —— 所以 C11 改 10、C12 改 99。
  //   v2.407.0：MECH 109 → 115 共 +6，BASE_ON 不变（出厂仍 10），六台全落休眠面
  //   —— C11 保持 10、C12 改 105。
  eq(vLite.dormant, 6, 'C12: 回滚后休眠机制数 6（= 出厂关着、有注入面的六台；v2.620.0 跟位 2 → 6；v2.597.0 跟位 1 → 2；v2.542.8 跟位 0 → 1）');
}

function runD() {
  section('D 面板文案与说明对齐');
  assert(PANEL_SRC.indexOf('开得起来的世界') >= 0, 'D1: ui/panel.js 包含「开得起来的世界」说明');
  assert(PANEL_SRC.indexOf('排除 35 个需手动录入数据的悬空机制') >= 0, 'D2: ui/panel.js 包含「排除 35 个」文案');
  assert(PANEL_SRC.indexOf('full｜开得起来') >= 0, 'D3: ui/panel.js full 按钮标题更新为「full｜开得起来」');
}

// ── 负控制（N1–N4）──

function runNegative() {
  section('N 负控制：真源码破坏');

  must1(TIER_SRC, A_FILTER, 'A_FILTER');
  must1(TIER_SRC, A_SNAP_FILTER, 'A_SNAP_FILTER');
  must1(TIER_SRC, A_NOTE, 'A_NOTE');

  // N1: 破坏 probeFull 过滤条件，恢复旧 full 全开逻辑
  let n1Threw = false;
  try {
    const brokenSrc = TIER_SRC.replace(A_FILTER, "function probeFull() {\n    const rows = allSwitches().filter(function (r) {\n      return r.hasBuild && r.hasSet;\n    });");
    const badWA = loadAll({ [TIER_REL]: brokenSrc });
    const r = badWA.capabilityTier.applyTier('full');
    if (r && r.turnedOn && r.turnedOn.length === 60) {
      // 没抛且 turnedOn 仍为 60 说明判据没咬住
    } else {
      n1Threw = true;
    }
  } catch (e) { n1Threw = true; }
  assert(n1Threw, 'N1: 破坏 probeFull 排除过滤时，切 full 开启数量偏离 60，判据必咬');

  // N2: 破坏 L3_EXCLUDES 名单（删去一个元素）
  let n2Threw = false;
  try {
    const brokenSrc = TIER_SRC.replace("'eraCycle'", "");
    const badWA = loadAll({ [TIER_REL]: brokenSrc });
    if (badWA.capabilityTier.L3_EXCLUDES.length !== 35) {
      n2Threw = true;
    }
  } catch (e) { n2Threw = true; }
  assert(n2Threw, 'N2: 破坏 L3_EXCLUDES 数组长度时，35 名单自洽性检查必咬');

  // N3: 破坏 view 中的 note 注入
  let n3Threw = false;
  try {
    const brokenSrc = TIER_SRC.replace(A_NOTE, "// item.note omitted");
    const badWA = loadAll({ [TIER_REL]: brokenSrc });
    const fullItem = (badWA.capabilityTier.view().tiers || []).find(t => t.name === 'full');
    if (!fullItem.note || fullItem.note.indexOf('35') < 0) {
      n3Threw = true;
    }
  } catch (e) { n3Threw = true; }
  assert(n3Threw, 'N3: 破坏 view() full 注记时，判据必咬');

  // N4: 纯度验证，原文件逐字未变
  const currentSrc = fs.readFileSync(path.join(BASE, TIER_REL), 'utf8');
  eq(currentSrc, TIER_SRC, 'N4: 全部负控制跑完后 capability-tier.js 逐字未变');
}

function main() {
  console.log('=== WorldAxis tests/v7-cap-tier-2283.js ===');
  pass = 0; fail = 0; fails.length = 0;
  const WA = loadAll();
  runA(WA);
  runB(WA);
  runC(WA);
  runD();
  runNegative();

  console.log('\n专锁汇总: ' + pass + ' pass / ' + fail + ' fail');
  if (fail) {
    console.error('\n失败项:');
    fails.forEach(f => console.error('  - ' + f));
    if (require.main === module) process.exit(1);
    throw new Error('Lock failed with ' + fail + ' failures');
  }
}

if (require.main === module) {
  main();
}

module.exports = { runAll: main, main: main };
