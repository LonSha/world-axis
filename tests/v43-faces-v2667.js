#!/usr/bin/env node
'use strict';
/**
 * WorldAxis tests/v43-faces-v2667.js (v2.667.0) — OPV43-01～18 十八块读面逐项四态
 *
 * 每块四条：缺席（点名引擎）/ 有读数（原样显示）/ 抛错（说读不出来）/ 空（说量过是空）。
 * 再加两组总账：① 18 个块与 30 台引擎的覆盖面；② 挂载点字面存在（journal 的 pageWithV43）。
 * 本锁**只跑 UI 段体**（vm 里给假 WA），不装载真引擎、不碰 store、不写盘。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const BASE = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(BASE, 'ui', 'pages', 'v43-faces.js'), 'utf8');
const JOURNAL = fs.readFileSync(path.join(BASE, 'ui', 'journal.js'), 'utf8');
let n = 0, bad = 0;
function a(ok, msg) { n++; if (!ok) { bad++; console.log('  ✗ ' + msg); } }

const CTX = {
  esc: function (s) { return String(s == null ? '' : s); },
  sec: function (t, b) { return 'SEC[' + t + ']' + b; },
  empty: function (t) { return 'EMPTY[' + t + ']'; }
};
function load(engines) {
  const sandbox = { window: {}, console: { log: function () {} }, Date: Date, String: String, Object: Object, Array: Array };
  sandbox.window.WorldAxis = { registerModule: function () {} };
  Object.keys(engines || {}).forEach(function (k) { sandbox.window.WorldAxis[k] = engines[k]; });
  vm.createContext(sandbox);
  vm.runInContext(SRC, sandbox, { timeout: 5000, filename: 'v43-faces.js' });
  return sandbox.window.WorldAxis.v43Faces;
}
// 块 → 引擎（与 ui/pages/v43-faces.js 的 BLOCKS 表同源；这里逐个点名，改名即红）
const OPS = {
  op01: ['actStep'], op02: ['affectionNexus'], op03: ['anonymousMass'],
  op04: ['bodyAnatomy', 'strangerFace', 'intimateArbiter'],
  op05: ['consequenceInterest', 'consequenceSchedule', 'coincidenceBudget'],
  op06: ['crowdContagion'], op07: ['epistemicMask'], op08: ['idleFill'],
  op09: ['karma', 'worldPromise', 'memoryConflict'], op10: ['ladder'],
  op11: ['massMemory'], op12: ['nostalgiaBias', 'timeDensity', 'tolerance'],
  op13: ['protagonistGravity'], op14: ['rhythmLoop'], op15: ['rumorWeather'],
  op16: ['samplerCheck', 'statePollutionFilter', 'storeMerge'],
  op17: ['saveMigrate', 'streamGate', 'userlock'], op18: ['witnessPool']
};
const base = load({});
a(base && typeof base.render === 'function', 'A 模块导出 render（18 块一份段体）');
a(base.ids.length === 18, 'A 块数 = 18（实 ' + base.ids.length + '）');
a(Object.keys(OPS).every(function (k) { return base.ids.indexOf(k) >= 0; }), 'A 18 个块号齐全（op01～op18）');

console.log('■ A 组：逐块四态');
Object.keys(OPS).forEach(function (id) {
  const engines = OPS[id];
  // ① 缺席：一个都不给 ⇒ 必须点名（不是「暂无」），而且**不把引擎内部名念给玩家**（v2.669.0）
  const absentHtml = base.render(id, CTX);
  a(absentHtml.indexOf('EMPTY[') === 0, id + ' 全缺席走 empty（不是空串）');
  a(engines.every(function (e) { return absentHtml.indexOf(e) < 0; }), id + ' 缺席时不把引擎内部名念给玩家（' + engines.join('/') + '）');
  a(absentHtml.indexOf('都没有装载') >= 0, id + ' 缺席说清「都没有装载」（点名的是中文块名）');
  // ② 有读数：每台 view 给一个字段
  const okEngines = {};
  engines.forEach(function (e) { okEngines[e] = { view: function () { return { enabled: true, total: 7 }; } }; });
  const okHtml = load(okEngines).render(id, CTX);
  a(okHtml.indexOf('已启用 是') >= 0 && okHtml.indexOf('总数 7') >= 0, id + ' 有读数翻成中文念（已启用 是 · 总数 7）');
  a(okHtml.indexOf('enabled') < 0 && okHtml.indexOf('shapeOk') < 0, id + ' 有读数时不念英文原字段名');
  a(okHtml.indexOf('★') < 0 && okHtml.indexOf('EMPTY[') < 0, id + ' 有读数时不走缺席分支');
  // ②b 未登记的字段：不许念英文原名，只报条数
  const unkEngines = {};
  engines.forEach(function (e) { unkEngines[e] = { view: function () { return { n: 7 }; } }; });
  const unkHtml = load(unkEngines).render(id, CTX);
  a(unkHtml.indexOf('另有 1 项读数') >= 0 && unkHtml.indexOf('n 7') < 0, id + ' 未登记字段只报「另有 1 项读数」，不念英文键名');
  // ③ 抛错：第一台读口抛
  const badEngines = {};
  engines.forEach(function (e, i) {
    badEngines[e] = i === 0 ? { view: function () { throw new Error('boom-' + id); } } : { view: function () { return { n: 7 }; } };
  });
  const badHtml = load(badEngines).render(id, CTX);
  a(badHtml.indexOf('读不出来') >= 0 && badHtml.indexOf('boom-' + id) >= 0, id + ' 抛错时说「读不出来」并带上原话');
  // ④ 空：第一台读口返回 null
  const emptyEngines = {};
  engines.forEach(function (e, i) { emptyEngines[e] = i === 0 ? { view: function () { return null; } } : { view: function () { return { n: 7 }; } }; });
  const emptyHtml = load(emptyEngines).render(id, CTX);
  a(emptyHtml.indexOf('量过：空') >= 0, id + ' 空时说「量过是空」（不折叠成没装载）');
});

console.log('■ B 组：纯函数族如实说明（不硬塞假读口）');
const pureHtml = load({ statePollutionFilter: {}, storeMerge: {}, streamGate: {} }).render('op16', CTX);
a(pureHtml.indexOf('纯函数件') >= 0, 'B 纯函数族说「没有可读状态」');
a(pureHtml.indexOf('ENOENT') < 0 && pureHtml.indexOf('undefined') < 0, 'B 纯函数族不把 undefined 甩给玩家');

console.log('■ C 组：覆盖面（30 台一台不漏）');
const all = [];
Object.keys(OPS).forEach(function (k) { OPS[k].forEach(function (e) { if (all.indexOf(e) < 0) all.push(e); }); });
a(all.length === 30, 'C 18 块覆盖 30 台引擎（实 ' + all.length + '）');
const srcHasAll = all.every(function (e) { return SRC.indexOf('WA.' + e) >= 0; });
a(srcHasAll, 'C 30 台都以字面 `WA.<ns>` 形态出现在读面里（module-cycle-gate 只认字面）');
const attr = JSON.parse(fs.readFileSync(path.join(BASE, 'tests', 'face-attribution.json'), 'utf8'));
const missing = attr.rows.filter(function (r) { return r.tier === 'missing-face'; }).map(function (r) { return r.ns[0]; });
a(missing.every(function (ns) { return all.indexOf(ns) >= 0; }), 'C 归因表里的「真缺读面」全部被这 18 块覆盖（' + missing.length + ' 台）');

console.log('■ D 组：挂载点（journal 的字面接线）');
a(JOURNAL.indexOf('pageWithV43') >= 0, 'D journal 有 pageWithV43 挂载器');
a(/V43_PAGE_BLOCKS\s*=/.test(JOURNAL), 'D 挂了「页 → 块」表');
Object.keys(OPS).forEach(function (id) {
  const re = new RegExp("'" + id + "'");
  a(re.test(JOURNAL), 'D 块 ' + id + ' 在挂载表里被指名');
});
a(JOURNAL.indexOf('pageWithV43(pref.tab, s)') >= 0, 'D 主渲染路径走 pageWithV43（不是只定义不用）');
// 负控制：v43Faces 缺席时页面逐字不变（老锁用假 WA 跑，靠的就是这条）
const guarded = /if \(!WA\.v43Faces \|\| typeof WA\.v43Faces\.render !== 'function'\) return h;/.test(JOURNAL);
a(guarded, 'D 缺席 v43Faces 时逐字返回原页（老页面锁不受牵动）');

console.log(bad ? 'V43-FACES: FAIL（' + bad + '/' + n + '）' : 'V43-FACES: pass（' + n + ' 项）');
process.exitCode = bad ? 1 : 0;