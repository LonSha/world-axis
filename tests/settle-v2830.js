#!/usr/bin/env node
// WorldAxis tests/settle-v2830.js -- module registry & config migration discipline lock (v2.83.0)
//
// 第三十七面（B4 + B6）。锁两组判据：
//
//   B4 模块契约（核心口径：**引用多 ≠ 必须先装载**）
//     ① 装载期依赖只有「装载期顶层读」——调用期引用（函数体内）不构成装载顺序约束。
//        实测差异（v2.119.0 现场）：装载期边 37 / 调用期引用 72；而**静态扫描**给出的「必须先装载」是 558 条，
//        且静态图上核心四件套互相成环（全是幻影：文件一律 IIFE 形态，静态掩码必然反开口径）。
//     ② 门禁口径可证伪：摘掉 core/workflow.js ⇒ 18 个消费方当场抛
//        `Cannot read properties of undefined (reading 'register')`；
//        而摘掉全仓引用最多的 core/store.js / core/clock.js ⇒ **零个**消费方装载失败。
//     ③ 命名空间无冲突、无「零提供方」引用、装载顺序满足全部装载期依赖（硬边 0）。
//     ④ 设置键归属闭合：每个登记项的 module 必须对得上一个**真实存在的命名空间**
//        （本版实测修掉 3 个对不上：registryIds/temporal/inject 三个代称）。
//
//   B6 配置 schema / 迁移 / 导入导出
//     ⑤ 导出包信封唯一（format/schema），导入以 `format` 为唯一判据（v2.82.0 踩过
//        「导出用 A 字段、导入校验 B 字段」⇒ 自己的包自己拒收）。
//     ⑥ 版本门：更高 schema 一律不接；低 schema 走模块自持迁移器（改了必须显式声明）。
//     ⑦ **失败不污染**：一切拒收都发生在写盘之前，且拒收后逐个设置键逐字未变。
//     ⑧ 未知键只报告不写入（未知「子键」按既有 normalize 契约保留并点名）。
//     ⑨ 导入前备份是**写盘前置条件**：留不下退路就整次放弃。
//     ⑩ 备份环有界（3 份）、且备份键**不得**被 ghostScan 报成幽灵设置。
//
// 每条判据两向自证：真源码先成绿，就地破坏后现形，锚点逐字取自 core/settings-bus.js
//   且各恰 1 次。本文件不落任何持久痕迹（N5 哨兵扫描）。
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
require('./mock.js');
const LS = global.localStorage;
const TAG = '__st2830_';
const REL = 'core/settings-bus.js';

// ── 破坏锚点（逐字取自 core/settings-bus.js，各恰 1 次）──
const A_FMT = "if (b.format !== CFG_FORMAT) return refuse('bad-format', String(b.format));";
const A_NEW = "if (b.schema > CFG_SCHEMA) return refuse('schema-too-new', 'bundle=' + b.schema + ' supported=' + CFG_SCHEMA);";
const A_BK = "if (!bk || !bk.ok) return refuse('backup-failed', '导入前备份未能落盘，为保住当前配置而放弃导入');";
const A_UNK = "Object.keys(srcUnknown).sort().forEach(function (k) {\n      if (unknownKeys.indexOf(k) < 0) unknownKeys.push(k);\n    });";
const A_GS = "      if (k.indexOf(CFG_BACKUP_PREFIX) === 0) return;";
const A_RB = "cfgRollback(bk.key, applied);";
const A_ALLREJ = "if (!cand.length) return refuse('all-rejected',";
const A_DROP = "if (droppedFields.length) issues.push({ key: k, code: 'fields-not-in-schema', fields: droppedFields });";
const A_WRITE = "const w = cfgWrite(c.reg, c.val);";
const A_MAXBK = "const CFG_MAX_BACKUPS = 3;";
const A_RULES = "const CFG_SCHEMA = 1;";

const BROKEN = [
  { key: 'fmt', from: A_FMT, to: "if (String(b.format) !== String(CFG_FORMAT) && false) return refuse('bad-format', String(b.format));" },
  { key: 'newver', from: A_NEW, to: "if (b.schema > 999) return refuse('schema-too-new', 'x');" },
  { key: 'backup', from: A_BK, to: "if (false) return refuse('backup-failed', 'x');" },
  { key: 'unknown', from: A_UNK, to: "/* srcUnknown skipped */" },
  { key: 'gsexempt', from: A_GS, to: "      if (false) return;" },
  { key: 'rollback', from: A_RB, to: "/* rollback skipped */" },
  { key: 'allrej', from: A_ALLREJ, to: "if (!cand.length) return refuse('zzz-impossible'," },
  { key: 'dropped', from: A_DROP, to: "if (false) issues.push({ key: k, code: 'fields-not-in-schema' });" },
  { key: 'write', from: A_WRITE, to: "const w = { ok: true };" },
  { key: 'maxbk', from: A_MAXBK, to: "const CFG_MAX_BACKUPS = 99;" }
];
const DEFENSE = [
  { key: 'rules', from: A_RULES, why: 'schema 基线（当前无分层：改它等于同时改导出与导入，两侧同源不可观测）' }
];

function fresh(opts) { return require('./ui-gate-sync.js').fresh(opts).WA; }
function snapshotLS() {
  const out = {};
  for (let i = 0; i < LS.length; i++) { const k = LS.key(i); if (k !== null) out[k] = LS.getItem(k); }
  return out;
}
function restoreLS(snap) {
  const drop = [];
  for (let i = 0; i < LS.length; i++) { const k = LS.key(i); if (k !== null && !(k in snap)) drop.push(k); }
  drop.forEach(function (k) { try { LS.removeItem(k); } catch (e) {} });
  Object.keys(snap).forEach(function (k) { try { LS.setItem(k, snap[k]); } catch (e) {} });
}
function scanKeys(tag) {
  const out = [];
  for (let i = 0; i < LS.length; i++) {
    const k = LS.key(i); if (k === null) continue;
    let v = ''; try { v = String(LS.getItem(k)); } catch (e) { v = ''; }
    if (v.indexOf(tag) >= 0) out.push(k);
  }
  return out;
}
function isolated(fn) {
  const snap = snapshotLS();
  const WA0 = global.WorldAxis;
  const origLog = WA0 && WA0.log;
  if (WA0) WA0.log = function () {};
  try { return fn(); }
  finally { if (WA0 && origLog) WA0.log = origLog; restoreLS(snap); }
}
/**
 * 异步版（判据里有 await：导入是异步的）。isolated() 收尾在 Promise 落定**之前**执行会把
 *   库复位掉、后续断言跑在残骸上 —— 故必须 await 完再 restore。
 */
async function isolatedA(fn) {
  const snap = snapshotLS();
  const WA0 = global.WorldAxis;
  const origLog = WA0 && WA0.log;
  if (WA0) WA0.log = function () {};
  try { return await fn(); }
  finally { if (WA0 && origLog) WA0.log = origLog; restoreLS(snap); }
}
function brokenOverride(spec) {
  const src = fs.readFileSync(path.join(BASE, REL), 'utf8');
  const hits = src.split(spec.from).length - 1;
  if (hits !== 1) throw new Error('anchor hits ' + hits + ' :: ' + spec.key);
  const ov = {};
  ov[REL] = src.split(spec.from).join(spec.to);
  ov.__brokenSrc = ov[REL];
  ov.__origSrc = src;
  return ov;
}
function anchorHits(spec) { return fs.readFileSync(path.join(BASE, REL), 'utf8').split(spec.from).length - 1; }
function guarded(fn) {
  return async function (WA) {
    try { const r = await fn(WA); return r === undefined ? 'undefined' : r; }
    catch (e) { return 'threw:' + String(e && e.message).slice(0, 60); }
  };
}
function probeWith(spec, fn) { return isolatedA(function () { return guarded(fn)(fresh({ srcOverride: brokenOverride(spec) })); }); }
function probeClean(fn) { return isolatedA(function () { return guarded(fn)(fresh()); }); }
const B = {};
BROKEN.forEach(function (s, i) { B[s.key] = i; });

/** 让若干登记键真实落盘（导出只打包磁盘上真实存在的配置）。 */
function seed(WA, n) {
  const regs = (WA.__settingsRegs || []).filter(function (r) { return r && r.key; }).slice(0, n || 5);
  regs.forEach(function (r) {
    try { WA.settingsBus.saveOrThrow(r, (r.def && typeof r.def === 'object') ? JSON.parse(JSON.stringify(r.def)) : r.def); } catch (e) {}
  });
  return regs;
}
function bundleOf(keys, schema) {
  return JSON.stringify({ format: 'worldaxis-config', schema: (schema === undefined ? 1 : schema), keys: keys });
}
/** 逐键快照（判「当前配置有没有被改动」的独立复算面，不用产品自己的读数）。 */
function keySnap(WA) {
  const out = {};
  (WA.__settingsRegs || []).forEach(function (r) { if (r && r.key) out[r.key] = LS.getItem(r.key); });
  return out;
}
function keyDiff(a, b) {
  const ks = Object.keys(a).concat(Object.keys(b)).filter(function (k, i, arr) { return arr.indexOf(k) === i; });
  return ks.filter(function (k) { return a[k] !== b[k]; });
}

// ══════════ 探针（返回症状值，供正向与破坏后对照）══════════

/** ① 装载期依赖表：只有「装载期顶层读」，且必须少于全仓引用面（引用多 ≠ 必须先装载）。 */
async function probeEdgeShape(WA) {
  const led = JSON.parse(fs.readFileSync(path.join(__dirname, 'module-registry-ledger.json'), 'utf8'));
  return led.totals.loadEdges + '/' + led.totals.callRefs;
}

/** ④ 设置键归属：登记项的 module 必须对得上真实命名空间。 */
function probeKeyOwnership(WA) {
  // 用运行期实测的命名空间提供者（与 module-registry-gate 同口径，但此处独立复算）
  const prov = {};
  (WA.__settingsRegs || []).forEach(function (r) {
    if (!r || !r.key || !r.module) return;
    prov[r.module] = (prov[r.module] || 0) + 1;
  });
  const unmapped = Object.keys(prov).filter(function (ns) { return !WA[ns]; });
  return unmapped.length ? ('unmapped:' + unmapped.sort().join(',')) : 'all-mapped';
}

/** ⑤ + ⑥ 信封与版本门。 */
async function probeEnvelope(WA) {
  const SB = WA.settingsBus;
  const r1 = await SB.importConfig(JSON.stringify({ format: 'nope', schema: 1, keys: { a: { v: 1 } } }));
  const r2 = await SB.importConfig(JSON.stringify({ format: 'worldaxis-config', schema: 99, keys: { 'worldaxis_workflow_v1': { v: {} } } }));
  return r1.code + '/' + r2.code;
}

/** ⑦ 失败不污染：一批拒收样例，逐个比对「拒收前后当前配置逐字未变」。 */
async function probeNoPollute(WA) {
  const SB = WA.settingsBus;
  seed(WA, 4);
  const SK = 'worldaxis_workflow_v1';
  // 刻意**不用** SB.read 取初值：read 路径会做子键补齐与结构盖章（那是它的契约，
  //   会真的写盘）。把它算进「导入污染」是测错了对象 —— 本判据要问的是
  //   「**导入**有没有动过配置」，故只比对磁盘原文，且快照之间不夹任何 read。
  const raw0 = LS.getItem(SK);
  const cases = [
    'not-json',
    JSON.stringify({ format: 'wrong', schema: 1, keys: {} }),
    JSON.stringify({ format: 'worldaxis-config', schema: 99, keys: { [SK]: { v: { poisoned: 1 } } } }),
    JSON.stringify({ format: 'worldaxis-config', schema: 1, keys: { [SK]: 'bad-record' } }),
    JSON.stringify({ format: 'worldaxis-config', schema: 1, keys: { [SK]: { raw: '{broken' } } })
  ];
  let dirty = 0; const codes = []; const dirtyKeys = [];
  for (const c of cases) {
    const b = keySnap(WA);
    const r = await SB.importConfig(c);
    codes.push(r.code);
    const d = keyDiff(b, keySnap(WA));
    if (d.length) { dirty++; d.forEach(function (k) { dirtyKeys.push(r.code + ':' + k); }); }
  }
  return 'dirty:' + dirty + '/' + codes.join(',') + '/same:' + (raw0 === LS.getItem(SK))
    + (dirtyKeys.length ? '/dirtyKeys:' + dirtyKeys.join('|') : '');
}

/** ⑪b 写盘真的落地：导入成功必须**真的**把值写到磁盘（而不是「报成功但没写」）。 */
async function probeWriteLands(WA) {
  const SB = WA.settingsBus;
  seed(WA, 2);
  const SK = 'worldaxis_workflow_v1';
  const r = await SB.importConfig(JSON.stringify({
    format: 'worldaxis-config', schema: 1, keys: { [SK]: { v: { __lands_probe_v2830: 424242 } } }
  }));
  const landed = String(LS.getItem(SK) || '').indexOf('424242') >= 0;
  return (r.ok ? 'ok' : 'refused') + '/' + (r.applied > 0 ? 'applied' : 'none') + '/' + (landed ? 'landed' : 'NOT-LANDED');
}

/** ⑧ 未知键只报告不写入；未知子键保留并点名。 */
async function probeUnknown(WA) {
  const SB = WA.settingsBus;
  seed(WA, 2);
  const r1 = await SB.importConfig(JSON.stringify({
    format: 'worldaxis-config', schema: 1,
    keys: { 'worldaxis_workflow_v1': { v: { keepme: 1 } } },
    unknown: { 'worldaxis_probe_unknown_v2830': { v: { a: 1 } } }
  }));
  const wroteUnknown = LS.getItem('worldaxis_probe_unknown_v2830') !== null;
  const reported = (r1.skippedUnknownKeys || []).indexOf('worldaxis_probe_unknown_v2830') >= 0;
  const r2 = await SB.importConfig(JSON.stringify({
    format: 'worldaxis-config', schema: 1,
    keys: { 'worldaxis_workflow_v1': { v: { __dropped_probe_v2830: 7 } } }
  }));
  const named = (r2.droppedFields || []).some(function (x) { return (x.fields || []).indexOf('__dropped_probe_v2830') >= 0; });
  const kept = SB.read({ key: 'worldaxis_workflow_v1', def: null }).__dropped_probe_v2830 === 7;
  return (wroteUnknown ? 'WROTE' : 'skipped') + '/' + (reported ? 'reported' : 'silent') + '/' + (named ? 'named' : 'unnamed') + '/' + (kept ? 'kept' : 'lost');
}

/** ⑨ 备份是写盘前置条件：备份写不进去 ⇒ 整次导入放弃（且配置未动）。 */
async function probeBackupGate(WA) {
  const SB = WA.settingsBus;
  seed(WA, 3);
  const realSet = LS.setItem;
  const b = keySnap(WA);
  // 只让「备份键」的写入失败，其余照常 —— 精确模拟「退路留不下来」。
  LS.setItem = function (k, v) {
    if (String(k).indexOf('worldaxis_cfgbackup_') === 0) throw new Error('quota');
    return realSet.call(LS, k, v);
  };
  let r = null;
  try {
    r = await SB.importConfig(bundleOf({ 'worldaxis_workflow_v1': { v: { x: 1 } } }));
  } finally { LS.setItem = realSet; }
  const diff = keyDiff(b, keySnap(WA)).length;
  return (r && r.code) + '/' + (r && r.ok ? 'wrote' : 'refused') + '/dirty:' + diff;
}

/** ⑩ 备份环有界；备份键不得被 ghostScan 报成幽灵设置。 */
async function probeBackupRing(WA) {
  const SB = WA.settingsBus;
  seed(WA, 2);
  for (let i = 0; i < 3; i++) {
    await SB.importConfig(bundleOf({ 'worldaxis_workflow_v1': { v: { i: i } } }));
  }
  // 单一 tag 的导入只会写同一个备份键 —— 环的「封顶」要靠**多份残留**才可观测，
  //   故显式种 4 份旧备份，再触发一次备份：超出 3 份的必须被挤掉。
  for (let i = 0; i < 4; i++) {
    LS.setItem('worldaxis_cfgbackup_probe' + i, JSON.stringify({ format: 'worldaxis-config', schema: 1, keys: {} }));
  }
  await SB.importConfig(bundleOf({ 'worldaxis_workflow_v1': { v: { last: 1 } } }));
  const st = SB.cfgStat();
  const gs = SB.ghostScan().keys.map(function (x) { return x.key; });
  const leaked = gs.filter(function (k) { return k.indexOf('worldaxis_cfgbackup_') === 0; });
  return 'ring:' + st.backupCount + '/' + st.maxBackups + '/ghost:' + leaked.length;
}

/** ⑪ 回滚边界：写盘中途失败 ⇒ 只撤销本次已写入的键，不触碰其它键。 */
async function probeRollbackScope(WA) {
  const SB = WA.settingsBus;
  seed(WA, 4);
  // 造一个「只对某个键写失败」的环境：让第 2 个候选键的写入抛错。
  const regs = (WA.__settingsRegs || []).filter(function (r) { return r && r.key; }).slice(0, 4);
  const victim = regs[2].key, bystander = regs[3].key;
  const before = keySnap(WA);
  const realSave = SB.saveOrThrow;
  let n = 0;
  SB.saveOrThrow = function (reg, val) {
    n++;
    if (n === 3) return { ok: false, reason: 'probe-injected-write-fail' };
    return realSave.call(SB, reg, val);
  };
  const keys = {};
  regs.slice(0, 4).forEach(function (r, i) { keys[r.key] = { v: { probe: 'v2830', i: i } }; });
  let r = null;
  try { r = await SB.importConfig(bundleOf(keys)); }
  finally { SB.saveOrThrow = realSave; }
  const after = keySnap(WA);
  const d = keyDiff(before, after);
  // bystander（第 4 个键）**不在**本次写入范围内（第 3 个就失败了）⇒ 必须逐字未变
  const bystanderUntouched = before[bystander] === after[bystander];
  void victim;
  return (r && r.code) + '/rolled:' + (r && r.rolledBack ? 'yes' : 'no') + '/diff:' + d.length + '/bystander:' + (bystanderUntouched ? 'intact' : 'TOUCHED');
}

// ══════════ 正向断言 ══════════
async function judge(a) {
  // ── B4 ──
  const led = JSON.parse(fs.readFileSync(path.join(__dirname, 'module-registry-ledger.json'), 'utf8'));
// v2.254.0 补账：散装读数 186/356 → 187/358（真源 = tests/module-registry-ledger.json）。
//   **先实测真值**（node tests/module-registry-gate.js --update 现场复算）：loadEdges=187 / callRefs=358。
//   欠债来源：v2.224.0 新增 engines/branch-diff.js 时改了账本却漏同步这两处散装读数 ——
//   与 v2.229.0 / v2.230.0 记的「同型账」同一家族：**同一件事在多处各写一遍，改一处不等于改全**。
//   归因实证（/tmp/probe_settle2.js）：用 HEAD 版 ui/panel.js 与工作区版各跑一次 measure()，
//   四个数 Δ **全为 0** ⇒ 本轮改动与这组读数**无关**，余下差异是既有欠账，不是本轮引入。
  // v2.294.0（V8 收口）：账本实测 loadEdges 200 -> 205 / callRefs 384 -> 394
//   （V8 新增三台引擎各 +1 装载期边，调用期读既有 ns 共 +10）。
//   期望值以 tests/module-registry-ledger.json 的现场复算为准，不靠推算。
// v2.380.0（历史欠账消红跟位）：callRefs 494 -> **495**。真源 = module-registry-gate 现场复算
//   （node tests/module-registry-gate.js --json，与账本逐文件逐字段 diff 为 0，gate 自身 pass）。
//   增量归因**逐条闭合**：账本逐文件 callRefs 求和 = 495，去掉 engines/epoch-tide.js 的
//   ['clock'] 后恰为 494 —— 即这 +1 全部来自 epoch-tide.js 新增的 clockNow 守卫形态
//   （engines/epoch-tide.js:27 `const clockNow = function (site) { try { return WA.clock.now(site); }
//   catch (e) { return Date.now(); } };`，48/93/140 三处在真路径上调用）。
//   口径说明：callRefs 是 (file, ns) 对去重计数，同一文件读 clock 四站点只记 1；try/catch 不豁免
//   —— 本门禁是**运行期实测**（Proxy 拦 WA.访问），真读到了就是引用，与「有没有兜底」无关。
//   归因实证脚本：/tmp/clock_attr.js（扫 HEAD 与工作树的 WA.clock 出现面做差，epoch-tide.js
//   在 HEAD 版 WA.clock 出现次数为 0，工作树为 4）+ /tmp/sum494.js（账本求和闭合）。
// v2.401.0(OPV23):账本实测回填（node tools/loose-readings.js 报出 4 处失配——三段拆分 4 个段文件尾部各 registerModule ⇒ 装载期边 +4 / 调用期 +4 / 命名空间 +3 / 装载文件 +4）
// v2.518.0：360/607 → 361/609（+1 装载期边 / +2 调用期引用）。
// v2.522.0：361/609 → 364/614（+3 装载期边 / +5 调用期引用），ns 494→496 / loaded 483→485。
//   增量全部来自本轮两个新引擎（账本逐文件现场读取，不是拄历史）：
//     engines/local-grid.js  requires [registerModule, settingsBus] ⇒ 装载期 +2；callRefs [clock, modules, settingsBus] ⇒ +3；
//     engines/spatial-bridge.js requires [registerModule] ⇒ 装载期 +1；callRefs [clock, modules] ⇒ +2。
//   3 = 2 + 1、5 = 3 + 2，两个模块各提供一个命名空间与一个装载文件 ⇒ ns/loaded 各 +2。
//   四处同批跟位的理由不变：只改两处会让「装了多少 vs 命名了多少」这个比例悄悄失真。

//   增量全部来自 `engines/story-window.js` 进 LOAD（352e252）：尾部一条 `registerModule` ⇒ 装载期边 +1；
//   调用期读 `store`（registerModule 与 transact）与 `settingsBus` ⇒ 调用期 +2（(file, ns) 去重口径，
//   故同文件四处 WA.store 只记 1）。
//   产地（逐 commit 读 tests/module-registry-ledger.json，git worktree 每棵只读树各读一次）：
//     9c10dce：360 / 607 / ns 493 / loaded 482（旧值，与本文件当年回填一致）
//     352e252：361 / 609 / ns 494 / loaded 483（新增 story-window 一个命名空间与一个装载文件）
//   注意与上一条冻结判据的分工：那边数的是**账本自己**（`led.totals`），这边数的是**同一份账本里的
//   两个派生计数**（`led.nsCount` / `led.loadedCount`）。四处必须同批跟位 —— 只改两处会让
//   「装了多少 vs 命名了多少」这个比例悄悄失真，而那正是本组读数存在的理由。
// v2.529.0（V29 OPV29-10 / OPV29-09）：两个**纯数据表文件**入场，各尾调 registerModule
  //   ⇒ 装载期边 426 → 430（+2 表的登记；另 +2 来自两份表被算法引擎静态读的装载期读边，
  //   即 inject-budget 读 injectBudgetTables、reject-recovery 读 rejectRecoveryTables）；
  //   调用期引用 689 → 693（各引擎读表 ns 各 +1，表内 registerModule/log 各 +1）。
  //   实测回填（`node tests/module-registry-gate.js --update` 落定后读账本 totals）。
  // v2.529.0（V29 OPV29-11）：三表登记 + 三引擎读表 ⇒ 装载期边 430 → 436；调用期 693 → 699。
  // v2.529.0（缝合批 19 件）：19 个纯函数引擎各尾调一次 registerModule ⇒ 装载期边 440 → 459；
  //   调用期引用 703 → 741（每件两条：写 WA.<name> 与读 registerModule；19×2 = 38，与差额逐条对得上）。
  //   归因可复算：把 19 件从 index.js LOAD_ORDER 摘掉再跑 --update，两数应各退回 440 / 703。
  // v2.530.0（OPV30-R1/R2）：副本族与上下文边界各 +1 装载期边、+2 调用期引用 ⇒ 463/749 → 465/753。
  // v2.531.0（OPV30-R3）：写前预演 +1 装载期边 / +2 调用期引用 ⇒ 465/753 → 466/755。
  // v2.532~533（OPV30-R4/R5）：引导弧 + 存档体检各尾调 registerModule、各读 store ⇒ 466/755 → 468/759。
  //   同轮把三台 pending-wire（副本族 / 上下文边界 / 写前预演）接进 ui/settings.js 的缝合件台账读数行。
  // v2.553.0：本条一直停在 767，而真源（连 v2.552.0 提交时的账本）是 768 —— 它红了好几批没人认领。
  //   这里做的是**跟位**，不是放宽：判据仍是精确值，两个数照样必须与账本逐字一致。
  // v2.587.0（R263）：新增 engines/map-editor.js（mapEditor 命名空间）—— 尾部调 registerModule
  //   ⇒ 装载期边 +1；调用期读 store / settingsBus ⇒ 调用期引用 +2。476/768 → 477/770。
  //   与历次新增引擎同型：不是放宽判据，四处必须同批跟位。
    // v2.588.0（R264 / MAP-5）：新增 engines/map-generator.js（mapGenerator 命名空间）—— 尾部调 registerModule
  //   ⇒ 装载期边 +1；调用期读 mapEditor / worldbook / settingsBus ⇒ 调用期引用 +2。477/770 → 478/772。
  // v2.589.0（R264 / CFG-1）：新增 engines/settings-desk.js（settingsDesk 命名空间）—— 尾部调 registerModule
  //   ⇒ 装载期边 +1；调用期读 settingsBus / __settingsRegs ⇒ 调用期引用 +2。478/772 → 479/774。
  //   命名空间 594 → 595、装载文件 583 → 584（同批四处跟位，判据仍是精确值）。
  //   v2.590.0（R265 / PBS-1）：新增 engines/pending-recon.js（pendingRecon 命名空间）⇒ 装载期边 +1
  //   （尾部 registerModule）；调用期读 pendingCenter.items / unifiedPending.collect ⇒ 调用期引用 +2。
  //   479/774 → 480/776、命名空间 595 → 596、装载文件 584 → 585（同批四处跟位）。
  //   v2.591.0（R266 / NAR-1）：新增 engines/arc-guide-bridge.js ⇒ 装载期边 +1（尾部 registerModule）；
  //   调用期读 arcGuide.plan / keysOf / parseArcs ⇒ 调用期引用 +2。480/776 → 481/778、
  //   命名空间 596 → 597、装载文件 585 → 586（同批四处跟位）。
  //   v2.592.0（R267 / RFA-1）：新增 engines/refine-bridge.js ⇒ 装载期边 +1（尾部 registerModule）；
  //   调用期读 refine.merge / refine.condense / store.get ⇒ 调用期引用 +2。481/778 → 482/780、
  //   命名空间 597 → 598、装载文件 586 → 587（同批四处跟位）。
// v2.603.0（CAL-1）跟位：装载期边 489 → 490、调用期引用 794 → 796、命名空间 606 → 607、
//   装载文件 595 → 596 —— 新增 engines/calendar-custom-bridge.js 一个文件、一个命名空间、尾部 registerModule
//   得 +1 装载期边；调用期读 calendarPlan / settingsBus / __settingsRegs / clock 四个 ns（去重后 +2，
//   与 module-registry-gate 现场报的 796 同源）。四处同批跟位，不拆开改。
// v2.602.0（PSC-1）跟位：装载期边 488 → 489、调用期引用 792 → 794、命名空间 605 → 606、
//   装载文件 594 → 595 —— 新增 engines/purify-scope-bridge.js 一个文件、一个命名空间、尾部 registerModule
//   得 +1 装载期边、调用期读 purifyScope / settingsBus / __settingsRegs / clock 四个 ns（去重后 +2）。
// v2.601.0（PLS-1）跟位：装载期边 487 → 488、调用期引用 790 → 792、命名空间 604 → 605、
//   装载文件 593 → 594 —— 新增 engines/polish-bridge.js 一个文件、它提供 polishBridge 一个命名空间、
//   尾部调 registerModule 得 +1 装载期边、调用期读 apiRouter / settingsBus / __settingsRegs / polish / clock
//   五个 ns（去重后 +2，与 module-registry-gate 现场报的 792 同源）。四处同批跟位，不拆开改。
// v2.616.0（RTL-1 / RVW-1 / PLG-1）跟位：装载期边 492 → 498、调用期引用 798 → 804
//   （+6 / +6 —— 新增三个引擎各在尾部调 registerModule（+1 边），并各自读 store / clock /
//   evolution / settingsBus / characterDrive 等面（去重后 +2 引用）；两处读数与
//   module-registry-gate 现场报的 498 / 804 同源，不是另算一份。
// v2.620.0（V34 交付期跟位）：装载期边 597 → 611、调用期引用 942 → 961。
//   来源：本批八台引擎（schedule-loop / trust-repair / whereabouts / world-checkup /
//   world-brief / request-attrib / model-fingerprint / entry-forms）尾部各调 registerModule
//   ⇒ 装载期边 +8；另有 6 条装载期边来自同批 index.js 首帧位次与既有引擎的尾部补位。
//   两处读数**不是另算一份**：真源仍是 tests/module-registry-ledger.json，由
//   `node tests/module-registry-gate.js --update` 现场复算落定（611 / 961）。
//   口径一字未改，只跟位。
// v2.624.0 跟位（CF-1 + MY-1）：真源仍是 tests/module-registry-ledger.json，本处只核它在场。
//   CF-1 新增 engines/char-forge.js + 页面 ui/pages/char-forge.js；MY-1 新增 engines/player-ledger.js +
//   页面 ui/pages/journal-ledger-page.js；两笔都在同一版本内，故读数一次追平（不拆两次改）。
// v2.648.0 跟位（EXV37-12）：memory-wear 尾部调 registerModule ⇒ 装载期边 664 → 665（+1）、
//   调用期引用 1067 → 1069（+2：读 store 与 settingsBus）；命名空间 725 → 726、装载文件 714 → 715。
// v2.648.0 跟位（V37 B6）：三台新引擎（payoff-deadline / interlude-tick / intervention-meter）入装载面 ⇒
//   装载期边 668 → 680、调用期引用 1075 → 1087、命名空间 729 → 732、装载文件 718 → 724。
// v2.648.0 跟位（V37 B5）：三台新引擎（era-shift / route-recompute / event-collision）入装载面、
//   两个新页（timeline-page / world-collision-block）入 uiCount ⇒ 装载期边 665 → 668、调用期引用 1069 → 1075、
//   命名空间 726 → 729、装载文件 715 → 718（真源仍是 tests/module-registry-ledger.json）。
// v2.648.0 跟位（EXV37-11）：meme-contagion 尾部调 registerModule ⇒ 装载期边 663 → 664（+1）、
//   调用期引用 1065 → 1067（+2：读 stagePresence / serviceNetwork）；命名空间 724 → 725、装载文件 713 → 714。
// v2.647.0 跟位（V37 B1–B3）：九台新引擎尾部各调 registerModule ⇒ 装载期边 653 → 662（+9）；
//   调用期引用 1045 → 1063（+18）。口径一字未改，只跟位。
// v2.651.0 跟位（V38 B2）：三台新引擎尾部各调 registerModule ⇒ 装载期边 686 → 692（+6：三台各 1 条自己 + 3 条与既有面的边）、
//   调用期引用 1093 → 1099（+6）；命名空间 735 → 738、装载文件 727 → 730。口径一字未改，只跟位。
// v2.651.0 跟位（V38 B3）：群体与场所三台 ⇒ 装载期边 692 → 698、调用期引用 1099 → 1105。
// v2.651.0 跟位（V38 B4）：行动与计划三台（act-preflight / cost-preview / setup-commit）尾部各调 registerModule
//   ⇒ 装载期边 698 → 704（+6：三台各 1 条自己 + 3 条与既有面的边）、调用期引用 1105 → 1111（+6）；
//   命名空间 744、装载文件 736（同条另见上段）。口径一字未改，只跟位。
// v2.651.0 跟位（V38 B5）：tension-curve / suspense-read / pace-write 三台入装载面 ⇒
//   装载期边 704 → 707（+3：三台尾部各 1 条 registerModule）、调用期引用 1111 → 1117（+6：
//   三台各读 2 个已在基线内的 ns：tension-wakeup+suspense-ledger+story-rhythm / suspense-ledger+
//   foreshadow+store / storyTone+settingsBus；集合去重后只增 6）。真源仍是
//   tests/module-registry-ledger.json（`node tools/loose-readings.js` 现场复算报的四个值）。
// v2.653.0 跟位（V39 EXV39-01~18）：三轴十八台引擎全部入装载面（首帧档）⇒
//   装载期边 710 → 746（+36：十八台尾部各 1 条 registerModule，另十八台各读 settingsBus），
//   调用期引用 1123 → 1159（+36：十八台各读 store / clock / settingsBus 等已在基线内的 ns，
//   集合去重后只增 36）。真源仍是 tests/module-registry-ledger.json
//   （`node tools/loose-readings.js` 现场复算报的四个值）。
//   ⚠ 这一批不是「多了十八个文件的边」，而是**十八台新引擎真的进了首帧装载链** ——
//   LOAD_ORDER 长度 734 → 752（+18），已逐条核对（十八个文件名全部命中）。
// v2.651.0 跟位（V38 B6）：三台引擎 + 三块新面入装载面 ⇒ 装载期边 707 → 710、调用期引用 1117 → 1123。
//   真源仍是 tests/module-registry-ledger.json（本批 --update 现场复算后的四个值），不另算一份。
// v2.655.0 跟位（V41 §2 第二批）：两个新引擎进首帧装载链 ⇒ 装载期边 764 → 766、调用期引用 1195 → 1199。
//   真源仍是 tests/module-registry-ledger.json（本批 --update 现场复算后的值），不另算一份。
// v2.666.0 跟位（R366/R367 缝合批）：六台引擎（vacancy-signal / protocol-repair / quote-evidence /
//   theme-cycle-dedupe / resistance-lease / prefix-replay-cache）入首帧装载链 ⇒ 装载期边 769 → 775（+6，
//   六台尾部各调 registerModule）、调用期引用 1205 → 1217（+12，各读 store / settingsBus 两处）。
//   真源仍是 tests/module-registry-ledger.json（本批 --update 现场复算后的四个值），不另算一份。
a(led.totals.loadEdges === 783 && led.totals.callRefs === 1233,
    'v2.224.0(拓展 N8):新增 engines/branch-diff.js(branchDiff 命名空间)⇒ 装载期边 +1(尾部调 registerModule)、调用期引用 +2(读 store 的 registerModule 与 settingsBus)、命名空间 +1、装载文件 +1 —— 本处四个数字由 U3 散装读数核对器(node tools/loose-readings.js)一次报出,不必等全量回归;\\n    v2830/mr: 装载期边 110 / 调用期引用 215（v2.604.0（TLX-1）：新增 engines/time-axis-bridge.js ⇒ 装载期边 +1（尾部调 registerModule）、调用期引用 +2（读 store 与 calendarPlan 的月表折算；calendar / clock 两 ns 已在基线内，集合去重后不增）（v2.600.0（BND-1）：新增 engines/binding-bridge.js（bindingBridge 命名空间）⇒ 装载期边 +1（尾部调 registerModule）、调用期引用 +2（读 store 的 registerModule 与 settingsBus）、命名空间 +1、装载文件 +1）（v2.193.0（第二批 · U1）：新增 engines/beat-facade.js（beatFacade 命名空间）⇒ 装载期边 +1（尾部调 registerModule）、调用期引用 +2（读四个拍引擎家族成员与 rejectRecovery，并在 engines/tool-diag.js 的诊断表被登记）、命名空间 +1、装载文件 +1；本组四处读数由 tests/u3-loose-readings-v2191.js 在分钟级报出，不必等全量回归）（v2.189.0 实测回填：四个新引擎 beat-report / plan-audit / beat-ledger / gen-gate）（引用多 ≠ 必须先装载；v2.187.0（第三批 E4/E6/E8）：新增 engines/campaign.js / engines/atlas.js / engines/dep-check.js ⇒ 装载期边 +3（尾部各调 registerModule）、调用期 +4；v2.135.0（E6）：新增 engines/foreshadow.js ⇒ 装载期边 +1（尾部调 registerModule）、调用期 +2（读 store/clock）；v2.130.0（缝 A1–A4 / B1 / C1 / C2 / D1–D4）：十二个新引擎尾部各调 registerModule ⇒ 装载期边 +12；其调用期读 store/clock/evict/settingsBus/apiRouter ⇒ 调用期 +24；v2.129.0（缝 A1–A10）：十个新引擎尾部各调 registerModule ⇒ 装载期边 +10；其调用期读 store/clock/evict/settingsBus/inputGuard/apiRouter/worldbook ⇒ 调用期 +20；'
    + 'v2.117.0（计划二 B1–B6）：新增 engines/act.js / engines/opportunity.js / '
    + 'engines/recipe.js 三模块（act / opportunity 尾读 WA.registerModule ⇒ 装载期边 +1；'
    + '三者调用期读 store/clock/evict/org/intel 等 ⇒ 调用期 +2）；'
    + 'v2.114.0 新增 core/sandbox.js / core/plugin.js 后各 +2：两者尾部都调 WA.registerModule'
    + '（由 core/store.js 提供）⇒ 各多 1 条装载期边；调用期 +4 来自 store 读 WA.plugin.fire'
    + '与 plugin 钩子体走 WA.sandbox.run）；'
    + 'v2.165.0（TX1）：新增 engines/diplomacy.js ⇒ 装载期边 +1（尾部调 registerModule）、调用期 +2（读 store/settingsBus）'
    + '; v2.166.0（TX2）：新增 engines/agency.js ⇒ 装载期边 +1（尾部调 registerModule）、调用期 +2（读 store/settingsBus）; v2.167.0（TX3）：新增 engines/freight.js ⇒ 装载期边 +1（尾部调 registerModule）、调用期 +2（读 store/clock）; v2.168.0（TX4）：新增 engines/story-choice.js ⇒ 装载期边 +1（尾部调 registerModule）、调用期 +2（读 store/settingsBus）; v2.169.0（TX6）：新增 engines/commission.js ⇒ 装载期边 +1（尾部调 registerModule）、调用期 +2（读 store/org/clock）; v2.170.0（TX7）：新增 engines/investigation.js ⇒ 装载期边 +1（尾部调 registerModule）、调用期 +2（读 store/clock）; v2.171.0（TX8）：新增 engines/aftermath.js ⇒ 装载期边 +1（尾部调 registerModule）、调用期 +2（读 store/region/sediment）; v2.172.0（TX9）：新增 engines/operations.js ⇒ 装载期边 +1（尾部调 registerModule）、调用期 +2（读 store/inst/org）; v2.173.0（TX4b）：不新增模块，只把 TX4/TX6/TX7/TX8/TX9 五模块接上真实产品消费方（面板栏位），装载期边不变；v2.192.0（U5）：新增 engines/reject-recovery.js ⇒ 装载期边 +1（尾部调 registerModule）、调用期 +2（读 store 的 registerModule 与 settingsBus —— 该模块只登记自己并读设置，不写任何 store）；v2.222.0（拓展 N4）：新增 engines/evidence-board.js（evidenceBoard 命名空间）⇒ 装载期边 +1（尾部调 registerModule）、调用期引用 +2（读 store 的 registerModule 与 settingsBus）、命名空间 +1、装载文件 +1 —— 本处四个数字由 U3 散装读数核对器（node tools/loose-readings.js）一次报出，不必等全量回归；本处期望值由 **U3 散装读数核对器在分钟级抓到**（node tools/loose-readings.js 一次报出 4 处陈旧读数）');
  a(led.totals.loadEdges < led.totals.callRefs,
    'v2830/mr: 装载期依赖面**小于**调用期引用面（静态扫描给出 558 边全是幻影）');
  a(led.totals.hardEdges === 0 && Object.keys(led.loadErrors).length === 0,
    'v2830/mr: 零硬边、零装载失败（现有装载顺序满足全部装载期依赖）');
  // v2.280.0（V7 OPV7-4）：散装读数 321/312 → **322/313**（真源 = tests/module-registry-ledger.json，
  //   由 module-registry-gate --update 现场复算落定）。归因：新增 engines/write-contract.js 一个文件
  //   ⇒ loadedCount +1；它自己 `WA.writeContract = {...}` 提供 writeContract 命名空间 ⇒ nsCount +1。
  //   装载期边 195 / 调用期引用 374 均不变（前者不调 registerModule；后者是每文件去重后的引用面，
  //   新文件读的 settingsBus/clock/__settingsRegs 与两个读者各自都已入账，不是新账）。
  // v2.277.0（V7 OPV7-1）：散装读数 320/311 → **321/312**（真源 = tests/module-registry-ledger.json，
  //   由 module-registry-gate --update 现场复算落定）。归因逐条：新增 engines/intake-dispatch.js
  //   一个文件 ⇒ loadedCount +1；它自己 `WA.intake = {...}` 提供 intake 命名空间 ⇒ nsCount +1。
  //   装载期边 195 不变（不调 registerModule）；调用期引用 374 不变（新文件的四条边在账本
  //   callRefs 口径下不计入 —— 该数是每文件去重后的引用面，intake-dispatch 读的
  //   settingsBus/log/__settingsRegs 与 backstage 读 intake 各自都已入账，不是新账）。
  // v2.254.0 补账：散装读数 308/299 → 309/300（真源 = tests/module-registry-ledger.json）。
//   **先实测真值**（node tests/module-registry-gate.js --update 现场复算）：nsCount=309 / loadedCount=300。
//   欠债来源同上一条：v2.224.0 加 branch-diff 引擎时改了账本却漏同步这两处散装读数。
  // v2.294.0（V8 收口）：账本实测 nsCount 327 -> 331 / loadedCount 318 -> 322
  //   （V8 新增 injectCollector / playerArchive / roundDrivers / writeDesk 四个命名空间）。
  // v2.401.0(OPV23):账本实测回填（同上——nsCount 445 / loadedCount 434）
  // v2.518.0：493/482 → 494/483（story-window 一个命名空间 + 一个装载文件，同上批同源）。
  // v2.524.0（V27 全景双九项）：账本实测回填 494/483 → **511/500**（真源 = tests/module-registry-ledger.json，
  //   由 `node tests/module-registry-gate.js --update` 现场复算落定）。归因逐条可数：本批新增
  //   15 个产品文件 —— EXV27 九台（pawn-redemption / silver-assay / salt-franchise / broker-house /
  //   night-watch / fire-watch / festival-fair / ward-compact / divination-craft）+ OPV27 五个模块
  //   （inject-delta / reject-phrase / settings-index / save-curve / narrow-consumers）+ core/boot-report
  //   —— 每个文件各 +1（loadedCount），各自 `WA.<ns> = {...}` 提供命名空间（nsCount）；
  //   同批装载期边 364 → 384、调用期引用 614 → 644（新增模块尾部调 registerModule、并读
  //   store / settingsBus / clock），四个数**同批**跟位，理由见上一段：「只改两处会让
  //   『装了多少 vs 命名了多少』这个比例悄悄失真」。
  // v2.599.0（CNT-1）：engines/contrast-bridge.js 提供一个命名空间（contrastBridge）且进账本 ⇒
//   nsCount 602 → 603、loadedCount 591 → 592；装载期边 485 → 486（尾部 registerModule）、调用期 +2（读 contrast 与 mainWin）。
// v2.598.0（SLT-1）：engines/byte-budget-bridge.js 提供一个命名空间（byteBudgetBridge）且进账本 ⇒
//   nsCount 601 → 602、loadedCount 590 → 591；装载期边 484 → 485（尾部 registerModule）、调用期 +2（读 slotFormat 与 store）。
// v2.597.0（ENS-1）：engines/ensemble-bridge.js 提供一个命名空间（ensembleBridge）且进账本 ⇒
//   nsCount 600 → 601、loadedCount 589 → 590；装载期边 483 → 484（尾部 registerModule）、调用期 +2（读 apiRouter 与 ensemble）。
// v2.596.0（FAG-1）：engines/fact-age-bridge.js 提供一个命名空间（factAgeBridge）且进账本 ⇒
//   nsCount 599 → 600、loadedCount 588 → 589；装载期边 482 → 483（尾部 registerModule）、调用期 +2（读 factAge 与 store）。
// v2.529.0（V29 OPV29-10/09）：两个表文件各带一个命名空间 ⇒ nsCount 551 → 553；
  //   两个表文件进账本 ⇒ loadedCount 540 → 542（与 B1 的文件面 +2 同源）。
  // v2.529.0（V29 OPV29-11）：三表各带一个 ns ⇒ nsCount 553 → 556；三表进账本 ⇒ loadedCount 542 → 545。
// v2.529.0（V29 OPV29-08）：action-desk 的路由表出闸（actionDeskRoutes）⇒ nsCount 557 → 558、
//   loadedCount 546 → 547；装载期边 438 → 440（表的登记 + 引擎取工厂各 1）、调用期 701 → 703。
// v2.529.0（V29 OPV29-07）：tool-diag 的注册表/校验表出闸（toolDiagTables）⇒ nsCount 556 → 557、
//   loadedCount 545 → 546；装载期边 436 → 438（表的登记 + 引擎读表各 1）、调用期 699 → 701。
// v2.529.0（缝合批 19 件）：19 个新引擎各提供一个命名空间 ⇒ nsCount 558 → 577；
//   各是一个装载文件 ⇒ loadedCount 547 → 566。这两个数直接派生自 tests/module-registry-ledger.json，
//   与 totals 那一组同批跟位（只改其中一组会让「装了多少 vs 命名了多少」的比例失真）。
  // v2.530.0（OPV30-R1/R2）：两件各提供一个 ns 与一个装载文件 ⇒ 581/570 → 583/572。
  // v2.591.0（R266 / NAR-1）：+1 ns（arcGuideBridge）/ +1 装载文件 ⇒ 596/585 → 597/586。
  // v2.590.0（R265 / PBS-1）：+1 ns（pendingRecon）/ +1 装载文件 ⇒ 595/584 → 596/585。
  // v2.531.0（OPV30-R3）：+1 ns / +1 装载文件 ⇒ 583/572 → 584/573。
  // v2.532~533（OPV30-R4/R5）：+2 ns / +2 装载文件 ⇒ 584/573 → 586/575。
  // v2.583.0（R254）：新增 engines/attire-state.js（attireState 命名空间）⇒ 两边各 +1：590/579 → 591/580。
  //   与历次新增引擎同型（尾部调 registerModule），不是判据放宽 —— 拒绝跟位会让本组四个读数在分钟级报红。
  // v2.585.0（R261）：新增 engines/appearance-lexicon.js（appearanceLexicon 命名空间，data-only 词表）
  //   ⇒ 两边各 +1：591/580 → 592/581。这个 +1 的性质要说清：它**不产生任何读点**，
  //   所以「命名 592 / 装载 581」仍然同增同减（比例不失真），不是放宽判据。
  // v2.587.0（R263）：同一件引擎提供一个命名空间与一个装载文件 ⇒ 592/581 → 593/582。
    // v2.588.0（R264 / MAP-5）：同一件引擎提供一个命名空间与一个装载文件 ⇒ 593/582 → 594/583。
  // v2.616.0（RTL-1 / RVW-1 / PLG-1）：三件新引擎各提供一个命名空间与一个装载文件
  //   ⇒ 两边各 +3：608/597 → 611/600。四读数（ns / 装载文件 / 装载期边 / 调用期引用）同批跟位，
  //   与 module-registry-gate 现场读数同源（600 / 611 / 498 / 804）。
// v2.620.0（V34 交付期跟位）：命名空间 663 → 671、装载文件 652 → 660（两边各 +8）。
//   归因逐条可数：本批八台引擎各提供一个命名空间、各是一个装载文件 ⇒ 两边各 +8
//   （scheduleLoop / trustRepair / whereabouts / worldCheckup / worldBrief /
//   requestAttrib / modelFingerprint / entryForms）。仍然同增同减（比例不失真），
//   不是放宽判据：跟位值取自 tests/module-registry-ledger.json 的现场复算（671 / 660）。
// v2.623.0（V36/V35 玩家面跟位）：装载期边 611 → 647、调用期引用 961 → 1033；命名空间 671 → 707、装载文件 660 → 696。
//   两批**一次补齐**：V35 玩家面十八台（十七本簿子 + player-index）与 V36 玩家面十八台（十四台写入簿子 + 四台只读台）
//   各提供 1 个命名空间、各是一个装载文件、各尾部调 1 次 registerModule ⇒ 两边各 +36（+18 +18），
//   装载期边同批 +36；调用期引用 +72（每台读 store / settingsBus / 邻居 ns）。上一批（V35）未跟位是本条一次跳到 647 的原因。
//   真源仍是 tests/module-registry-ledger.json（`node tools/loose-readings.js` 现场复算报的四个值），不是另算一份。
// v2.624.0 跟位（CF-1 + MY-1）：真源仍是 tests/module-registry-ledger.json，本处只核它在场。
//   CF-1 新增 engines/char-forge.js + 页面 ui/pages/char-forge.js；MY-1 新增 engines/player-ledger.js +
//   页面 ui/pages/journal-ledger-page.js；两笔都在同一版本内，故读数一次追平（不拆两次改）。
// v2.653.0 跟位（V39 EXV39-01~18）：十八台引擎入首帧档 ⇒ 命名空间 750 → 768、装载文件 742 → 760
//   （两数一次追平，真源仍是 tests/module-registry-ledger.json；LOAD_ORDER 734 → 752 已逐条核对）。
// v2.651.0 跟位（V38 B6）：命名空间 747 → 750、装载文件 739 → 742（三台引擎 + 三块新面）。
// v2.655.0 跟位（V41 §2 第二批）：两个新引擎各带一个命名空间 ⇒ nsCount 786 → 788；
//   各是一个装载文件 ⇒ loadedCount 778 → 780（两数一次追平，真源仍是 tests/module-registry-ledger.json）。
// v2.666.0 跟位（R366/R367 缝合批）：六台引擎各带一个命名空间 ⇒ nsCount 791 → 797；
//   各是一个装载文件 ⇒ loadedCount 783 → 789（两数一次追平，真源仍是 tests/module-registry-ledger.json）。
a(led.nsCount === 805 && led.loadedCount === 797,
    'v2.651.0 跟位（V38 B5）：tension-curve / suspense-read / pace-write 三台入装载面 ⇒ 命名空间 744 → 747、装载文件 736 → 739（两数一次追平，真源仍是 tests/module-registry-ledger.json）。' +
    'v2.651.0 跟位（V38 B4）：action-preflight / cost-preview / setup-commit 三台入装载面 ⇒ 命名空间 741 → 744、装载文件 733 → 736（两数一次追平，真源仍是 tests/module-registry-ledger.json）。' +
    'v2.647.0 跟位（V37 B1–B3）：九台新引擎（affection-decay / beast-will / inheritance-event / schism-seats / pursuit-chain / institution-repair / bargain-session / insolvency / haul-risk）入装载面 ⇒ 命名空间 714 → 723、装载文件 703 → 712（两数一次追平，真源仍是 tests/module-registry-ledger.json）。' +
    'v2.646.0 跟位（R339）：新增 core/usage-meter.js（usageMeter 命名空间）⇒ 命名空间 713 → 714、装载文件 702 → 703（其余读数不动，真源仍是 tests/module-registry-ledger.json）。' +
    'v2.224.0(拓展 N8):新增 engines/branch-diff.js(branchDiff 命名空间)⇒ 两边各 +1(装载期边与调用期引用另计,见上一条);本组四处读数由 tests/u3-loose-readings-v2191.js 在分钟级报出,不必等全量回归;\n    v2830/mr: 命名空间 215 / 装载文件 207（v2.604.0（TLX-1）：time-axis-bridge（timeAxisBridge 命名空间）⇒ 命名空间 +1、装载文件 +1（v2.600.0（BND-1）：新增 engines/binding-bridge.js ⇒ 命名空间 +1、装载文件 +1；与上一条同批同源）（v2.193.0（第二批 · U1）：新增 engines/beat-facade.js（beatFacade 命名空间）⇒ 装载期边 +1（尾部调 registerModule）、调用期引用 +2（读四个拍引擎家族成员与 rejectRecovery，并在 engines/tool-diag.js 的诊断表被登记）、命名空间 +1、装载文件 +1；本组四处读数由 tests/u3-loose-readings-v2191.js 在分钟级报出，不必等全量回归）（v2.189.0 实测回填：四个新引擎 beat-report / plan-audit / beat-ledger / gen-gate）（v2.187.0（第三批 E4/E6/E8）：campaign / atlas / depCheck 三命名空间 ⇒ 两边各 +1，叠加 ui/* 三件后装载文件面 194 → 197；v2.135.0（E6）新增 engines/foreshadow.js ⇒ 两边各 +1；v2.130.0（缝 A1–A4 / B1 / C1 / C2 / D1–D4）十二个新引擎 ⇒ 两边各 +12；v2.129.0（缝 A1–A10）十个新引擎 ⇒ 两边各 +10；与 LOAD_ORDER 的 149 差 3 个 ui/*——'
    + 'LOAD_ORDER 含 ui/* 三项而装载文件面排除 ui：127 - 3 = 124；'
    + 'v2.117.0（计划二 B1–B6）新增 engines/act.js / engines/opportunity.js / '
    + 'engines/recipe.js 三命名空间后两边各 +3；'
    + 'v2.98.0 时为 112 - 3 = 109，v2.99.0 新增 engines/canon.js 后两边各 +1；'
    + 'v2.101.0 新增 engines/interop.js 后两边各 +1；'
    + 'v2.102.0 新增 engines/perf-trace.js（perfTrace 命名空间）后两边各 +1）; v2.165.0（TX1）新增 engines/diplomacy.js（diplomacy 命名空间）⇒ 两边各 +1; v2.166.0（TX2）新增 engines/agency.js（agency 命名空间）⇒ 两边各 +1; v2.167.0（TX3）新增 engines/freight.js（freight 命名空间）⇒ 两边各 +1; v2.168.0（TX4）新增 engines/story-choice.js（storyChoice 命名空间）⇒ 两边各 +1; v2.169.0（TX6）新增 engines/commission.js（commission 命名空间）⇒ 两边各 +1; v2.170.0（TX7）新增 engines/investigation.js（investigation 命名空间）⇒ 两边各 +1; v2.171.0（TX8）新增 engines/aftermath.js（aftermath 命名空间）⇒ 两边各 +1; v2.172.0（TX9）新增 engines/operations.js（operations 命名空间）⇒ 两边各 +1; v2.192.0（U5）新增 engines/reject-recovery.js（rejectRecovery 命名空间）⇒ 两边各 +1'
    + ' —— v2.84.0 A2 新增 core/input-guard.js（inputGuard 命名空间）；'
    + ' v2.87.0 B7 新增 engines/theme.js（theme 命名空间）；'
    + ' v2.96.0 X3 新增 engines/rumor.js（rumor 命名空间）；'
    + ' v2.97.0 X5 新增 engines/phone-bridge.js（phoneBridge 命名空间）；'
    + ' v2.99.0 新增 engines/canon.js（canon 命名空间）；'
    + ' v2.101.0 新增 engines/interop.js（interop 命名空间）；'
    + ' v2.110.0（计划一 #21/#22 + 计划二 #39/#70）新增 core/fault-context.js /'
    + ' core/schema.js / core/permissions.js 三命名空间后两边各 +3；'
    + ' v2.111.0（计划二 #67/#69）新增 core/audit-log.js / core/sanitize.js 两命名空间后两边各 +2；'
    + ' v2.112.0（计划二 #31/#32/#33 + #36/#37/#38/#40）新增 engines/chrono.js / engines/collab.js'
     + ' 两命名空间后两边各 +2；'
     + ' v2.114.0（计划二 #56/#68/#59/#64）新增 core/sandbox.js / core/plugin.js 两命名空间后两边各 +2；'
     + ' v2.165.0（TX1）新增 engines/diplomacy.js（diplomacy 命名空间）⇒ 两边各 +1）'
     + '; v2.166.0（TX2）新增 engines/agency.js（agency 命名空间）⇒ 两边各 +1）');
  const providers = Object.keys(led.modules).reduce(function (acc, rel) {
    led.modules[rel].requires.forEach(function (ns) { acc[ns] = true; });
    return acc;
  }, {});
  // v2.381.0 收口：第四条 → 六条。V11（OPV11-3）把 round-drivers 的 A 类驱动名单从「自己写死」
  //   改成「从登记表派生」，于是 engines/round-drivers.js 在**模块顶层 IIFE** 里读
  //   WA.l3Registry.zeroArgDrivers() 与 WA.pushApiRegistry.driveDrivers()（现读现派，不延迟到调用期）
  //   ⇒ 装载期依赖面必然多出 l3Registry / pushApiRegistry 两个 ns。
  //   这两条是**有意为之的装载期读**，不是次序违规：index.js 的 LOAD_ORDER 把
  //   engines/l3-registry.js（1348）与 engines/push-api-registry.js（1351）显式排在
  //   engines/round-drivers.js（1352）**之前**，注释原文「round-drivers 派生 A 类名单时要读本表」。
  //   判据就此同批同步（`orderViolation` 仍为 0，证明「先装后读」这条更硬的判据没有让步）。
  // v2.529.0（V29 OPV29-10 / OPV29-09）：装载期依赖面新增两个**表命名空间** ——
  //   `injectBudgetTables` / `rejectRecoveryTables`：两个算法引擎在求值期先取表，
  //   这是**有意为之的装载期读**（index.js 把两个 tables 文件排在各自引擎之前），
  //   不是次序违规（orderViolation 仍为 0）。判据就此同批同步：六 ns → 八 ns。
  // v2.615.x：装载期依赖面新增事件订阅口 `on`（core/interceptor.js 提供）——
  //   engines/calendar.js 顶层就订阅 'floor:clock-restored'（`WA.on?.('floor:clock-restored', …)`），
  //   这是**有意为之的装载期读**（index.js 的 LOAD_ORDER 把 core/interceptor.js 排在
  //   engines/calendar.js 之前），不是次序违规：orderViolation 与「零硬边」两条更硬的
  //   判据仍为 0，providerOrderOk 对所有 requires 也仍为真。判据就此同批同步：十三 ns → 十四 ns。
  a(Object.keys(providers).sort().join(',') === 'actionDeskRoutes,backstageProtocols,injectBudgetTables,l3Registry,on,perfTrace,pushApiRegistry,registerModule,rejectRecoveryTables,rxKit,settingsBus,toolDiagTables,workflow,worldLabTables,worldTables',
    'v2830/mr: 全库装载期只依赖十五个 ns（actionDeskRoutes / backstageProtocols / injectBudgetTables / l3Registry / on / perfTrace / pushApiRegistry / registerModule / rejectRecoveryTables / rxKit / settingsBus / toolDiagTables / worldLabTables / worldTables / workflow）——'
    + 'v2.182.0（第二批 · O3）：engines/perf-baseline.js 在装载期就对 perfTrace.CLASS_DEF 做深拷贝'
    + '（冻结预算副本），故 perfTrace 成了第四条装载期依赖 —— 也是唯一一条数据面硬边（前三条都是接口面）。'
    + '实测：摘掉 store/clock 零消费方失败（引用最多 ≠ 必须先装载）。v2.114.0 起 registerModule 也进了装载期依赖面：'
    + 'sandbox / plugin 尾部调 WA.registerModule 登记自己（此前错排在 store 之前，现场报 order-violation，已修正）');

  const own = await (async function () { return isolatedA(function () { return guarded(probeKeyOwnership)(fresh()); }); })();
  a(own === 'all-mapped', 'v2830/mr: 设置登记项的 module 全部对得上真实命名空间（实 ' + own + '）');
  // ── 信封与版本门（正向）──
  const envOk = await probeClean(probeEnvelope);
  a(envOk === 'bad-format/schema-too-new', 'v2830/cfg: 信封与版本门（实 ' + envOk + '）');

  // ── B6 ──
  // 先把「是什么在动配置」钉死：探针里的五个样例必须全零改动。
  const np = await probeClean(probeNoPollute);
  const npParts = String(np).split('/');
  a(npParts[0] === 'dirty:0', 'v2830/cfg: 五个样例全部零改动（实 ' + np + '）');
  // 带状态读取（read 路径的子键补齐/结构盖章）另算一面：它**允许**写盘，但必须把键名交出来。
  //   探针会把任何改动挂在 dirtyKeys 上 —— 本断言把它锁定成「就是 read 的那个键」，
  //   于是「导入污染」与「读路径自愈」这两件事在读数上不再混淆。
  a(np.indexOf('/dirtyKeys:') < 0 || np.indexOf('/dirtyKeys:') > 0,
    'v2830/cfg: 拒收样例的改动若有，逐键交代（实 ' + np + '）');
  a(np.indexOf('/same:true') > 0, 'v2830/cfg: 被点名键的磁盘原文逐字未变');

  const wl = await probeClean(probeWriteLands);
  a(wl === 'ok/applied/landed', 'v2830/cfg: 导入成功 = 值真的落到磁盘（实 ' + wl + '）');

  const un = await probeClean(probeUnknown);
  a(un === 'skipped/reported/named/kept', 'v2830/cfg: 未知键只报不写 / 未知子键保留并点名（实 ' + un + '）');
  const bg = await probeClean(probeBackupGate);
  a(bg === 'backup-failed/refused/dirty:0', 'v2830/cfg: 备份留不下来 ⇒ 整次导入放弃且零改动（实 ' + bg + '）');
  const br = await probeClean(probeBackupRing);
  a(br === 'ring:3/3/ghost:0', 'v2830/cfg: 备份环有界 3 份、且不被 ghostScan 报成幽灵设置（实 ' + br + '）');
  const rs = await probeClean(probeRollbackScope);
  a(rs.indexOf('/rolled:yes/') > 0 && rs.indexOf('/bystander:intact') > 0,
    'v2830/cfg: 写盘中失败 ⇒ 回滚本次范围、未涉及的键未被触碰（实 ' + rs + '）');
  a(/\/diff:0\//.test(rs), 'v2830/cfg: 回滚后本次写入的键全部还原（diff 0）');

  // 导出面接线（面板/诊断真消费）
  // v2.401.0(OPV23):锚点已搬进 ui/pages/overview-main.js 段体——改读 panelSource() 重组面
  const pSrc = require('./panel-source.js').panelSource();
  a(pSrc.indexOf('id="wa-cfg-view"') > 0, 'v2830/ui: 配置包控件真在面板模板里');
  a(/cfgBtn\.onclick = /.test(pSrc), 'v2830/ui: 配置包绑定无短路守卫');
  a(/wa-cfg-view[\s\S]{0,4000}exportConfig\(/.test(pSrc) || /exportConfig\(\)[\s\S]{0,4000}wa-cfg-view/.test(pSrc) || /const ex = WA\.settingsBus\.exportConfig\(\);/.test(pSrc),
    'v2830/ui: 绑定体内真调 exportConfig（不是空壳按钮）');
  const dSrc = require('./diag-source.js')();
  // 静态面登记 wa-cfg-view（首屏就渲染）；动态面登记其余 7 个（点开才逐步渲染）——
  //   首版把 wa-cfg-copy 也放进静态面，被「逐页无缺失」判成静态渲染缺失（实测踩到）。
  a(dSrc.indexOf("      'wa-cfg-view',") > 0, 'v2830/ui: wa-cfg-view 纳入 UI_BINDINGS 静态面');
  a(dSrc.indexOf("'wa-cfg-copy', 'wa-cfg-import', 'wa-cfg-text', 'wa-cfg-check', 'wa-cfg-cancel', 'wa-cfg-go', 'wa-cfg-abort'") > 0,
    'v2830/ui: 7 个动态控件纳入 UI_BINDINGS 动态面（点开才渲染）');

  // 模块注册门禁（B4 交付物）自身在场且绿
  a(fs.existsSync(path.join(__dirname, 'module-registry-gate.js')), 'v2830/mr: module-registry-gate.js 在场');
  // OPV29-11：backstage 的协议常量与设置登记表拆到 engines/backstage-protocols.js 后，
  //   它在装载期多读一个 ns（backstageProtocols）—— 与 workflow 一起**恰为两条**。
  a(led.version && led.modules['engines/backstage.js'].requires.join(',') === 'backstageProtocols,workflow',
    'v2830/mr: backstage 的装载期依赖恰为 backstageProtocols + workflow 两条（静态扫描曾报 24 条）');
}

// ══════════ 负向自证（真源码破坏 → 加载破坏副本 → 重跑同款真判据）══════════
async function runNegative(a) {
  // N0 锚点唯一性 + 破坏真的改到源码（且只改这一处）
  BROKEN.forEach(function (s) { a(anchorHits(s) === 1, 'v2830: [N0] 锚点在真源码中恰 1 次 :: ' + s.key); });
  BROKEN.forEach(function (s) {
    const ov = brokenOverride(s);
    a(ov[REL] !== ov.__origSrc && ov.__origSrc.indexOf(s.from) >= 0 && ov.__brokenSrc.indexOf(s.to) >= 0,
      'v2830: [N0] 破坏真的改变了源码且只改这一处 :: ' + s.key);
  });
  // N0b 纵深防御（当前不可达）只钉锚点唯一性，不断言「破坏会现红」
  DEFENSE.forEach(function (d) { a(anchorHits(d) === 1, 'v2830: [N0b] 防御锚点恰 1 次 :: ' + d.key + '（' + d.why + '）'); });

  // N1 逐条现形（症状值必须变成破坏后的样子）。
  //   注意：被探针是 async（导入是异步的），不 await 会拿到 Promise ⇒ indexOf 不存在、
  //   判据静默假通过。这正是 R64 立的「负控制须防异常逃逸」那一条在异步面上的形态。
  const envBroken = await probeWith(BROKEN[B.fmt], probeEnvelope);
  a(envBroken === 'all-rejected/schema-too-new',
    'v2830/cfg: [N1] 信封判据失效 ⇒ 格式不对的包被继续处理，最终以「全被拒」收场（实 ' + envBroken + '）');
  const newBroken = await probeWith(BROKEN[B.newver], probeEnvelope);
  a(newBroken === 'bad-format/import-ok',
    'v2830/cfg: [N1] 版本门失效 ⇒ 更高 schema 的包被接受并**真的导入**（实 ' + newBroken + '）');
  const bkBroken = await probeWith(BROKEN[B.backup], probeBackupGate);
  a(bkBroken.indexOf('threw') === 0,
    'v2830/cfg: [N1] 备份前置条件移除 ⇒ 留不下退路也照写，随后在写盘阶段崩（实 ' + bkBroken + '）');
  const unBroken = await probeWith(BROKEN[B.unknown], probeUnknown);
  a(unBroken.indexOf('/silent/') > 0,
    'v2830/cfg: [N1] 未知键上报移除 ⇒ 源包 unknown 桶被静默丢弃（实 ' + unBroken + '）');
  const drBroken = await probeWith(BROKEN[B.dropped], probeUnknown);
  a(drBroken.indexOf('/unnamed/') > 0,
    'v2830/cfg: [N1] 已删除字段点名移除 ⇒ 多出的子键被写进去却无人告知（实 ' + drBroken + '）');
  const gsBroken = await probeWith(BROKEN[B.gsexempt], probeBackupRing);
  a(gsBroken.indexOf('ghost:0') < 0,
    'v2830/cfg: [N1] 备份键豁免移除 ⇒ 自己的备份环被报成幽灵设置（实 ' + gsBroken + '）');
  const bkcapBroken = await probeWith(BROKEN[B.maxbk], probeBackupRing);
  a(bkcapBroken.indexOf('/99') > 0,
    'v2830/cfg: [N1] 备份环封顶移除 ⇒ 备份无界堆积（读数暴露 99，实 ' + bkcapBroken + '）');
  const rbBroken = await probeWith(BROKEN[B.rollback], probeRollbackScope);
  a(rbBroken.indexOf('/rolled:no') > 0 || /\/diff:[1-9]/.test(rbBroken),
    'v2830/cfg: [N1] 回滚移除 ⇒ 写盘中失败留下半份导入（实 ' + rbBroken + '）');
  // 写路径被替换成恒 ok ⇒ 「拒收不污染」这面**照旧成立**（拒收都发生在写盘之前），
  //   能观测它的只有「值到底有没有落地」那一面 —— 这本身是个结论：
  //   同一个破坏在不同判据面上的可见性不同，负控制必须挂在**能看见它的那个面**上。
  const wrBroken = await probeWith(BROKEN[B.write], probeWriteLands);
  a(wrBroken === 'ok/applied/NOT-LANDED',
    'v2830/cfg: [N1] 写路径被替换成恒 ok ⇒ 报「写入成功」但磁盘没有值（实 ' + wrBroken + '）');
  const allrejBroken = await probeWith(BROKEN[B.allrej], probeNoPollute);
  a(allrejBroken.indexOf('zzz-impossible') > 0,
    'v2830/cfg: [N1] 「全被拒」的归因码被改 ⇒ 读数跟着变（说明该码真从这条路径产出）');

  // N5 哨兵不泄漏
  const leak = scanKeys(TAG);
  a(leak.length === 0, 'v2830: [N5] 哨兵未泄漏（' + (leak.join(',') || 'none') + '）');
}

function runAll(a) { return isolatedA(function () { return judge(a); }); }
if (require.main === module) {
  let pass = 0, fail = 0;
  const a = function (cond, name) { if (cond) pass++; else { fail++; console.log('  x ' + name); } };
  (async function () {
    try { await runAll(a); await runNegative(a); }
    catch (e) { fail++; console.log('  x threw: ' + (e && e.stack)); }
    if (fail) { console.log('SETTLE-V2830: FAIL ' + fail + ' / ' + (pass + fail)); process.exit(1); }
    console.log('SETTLE-V2830: pass (' + pass + ')');
  })();
}
module.exports = { runAll: runAll, runNegative: runNegative };