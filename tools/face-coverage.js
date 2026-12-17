#!/usr/bin/env node
// WorldAxis tools/face-coverage.js (v2.646.0 / R340 FC-0) — 玩家面覆盖读数器
//
// ── 它治什么（缺口，开工前先看现场）────────────────────────────────
//   本仓有 663 个引擎文件、178 个「玩家面一个都不读」的引擎。此前**没有任何读数器**能回答
//   「哪些引擎玩家永远看不见」，于是每一轮补玩家面都靠人翻 `ui/pages/` 猜，猜完还得靠记性
//   记住「这个我接过了」。两种失效形态都真发生过：
//     · 接了但没人知道（同一台引擎两轮各接一次，第二遍白做）
//     · 以为接了（页面读了 `WA.x` 的一个成员，而 x 的主体读口根本没接）
//
// ── 口径（三条，都是否定式）──────────────────────────────────────
//   ① **不判对错，只报读数**。本工具不是门禁：它不 exit 1，不给达标线。
//      理由：可见性不是一个可以通过/不通过的判据 —— 基础设施类引擎（chatcache / inject-channel /
//      api-vault / floor-*）**本来就不该**出现在玩家面。把「全部可见」设成达标线，
//      等于逼人给每个内部模块硬塞一个假读口。
//   ② **读面只认玩家面**：`ui/pages/*.js` + `ui/journal.js` + `ui/settings.js` + `ui/panel.js`。
//      不认 `render/inject.js`、不认 `engines/*`、不认 `tests/*` —— 那些是产品内部消费，
//      玩家看不见。「有人读过」与「玩家看得见」是两件事，本仓已多次把它们混为一谈。
//   ③ **命名空间只认文件自述**：`WA.<ns> = ...` 与 `registerModule('<ns>')` 两种形态。
//      不按文件名猜（`player-mood.js` 提供的不是 `mood` 而是 `playerMood`）。
//
// ── 用法 ────────────────────────────────────────────────────────
//   node tools/face-coverage.js            # 人读：分类清单 + 三档计数
//   node tools/face-coverage.js --json     # 机读：{ total, visible, invisible, byFamily }
//   node tools/face-coverage.js --grep 家族 # 只看某一族（如 affection / floor / inject）
'use strict';
const fs = require('fs');
const path = require('path');

const BASE = path.join(__dirname, '..');
const PLAYER_FACE = ['ui/journal.js', 'ui/settings.js', 'ui/panel.js', 'ui/appearance.js'];

/** 基础设施族：这些引擎**不该**出现在玩家面。清单是显式枚举，不靠正则猜。 */
const INFRA_PATTERNS = [
  /^api-/, /^inject-/, /^chat-/, /^floor-/, /^reader-/, /^output-/, /^msg-/, /^ctx-/,
  /^quota/, /^pmem/, /^modelink/, /^gen-timing/, /^one-shot-mod/, /^preset/, /^card-file/,
  /^macro-guard/, /^plan-baseline-guard/, /^green-keys/, /^purify-scope/, /^mixed-index/,
  /^narrow-consumers/, /^inline-tags/, /^chatcache/, /^backstage-protocols/, /^binding/,
  /^compare/, /^coordinate/, /^limits/, /^marginal/, /^gauge/, /^digest/, /^contract-audit/,
  /^action-desk-routes/, /^calendar-custom/, /^continuity-guard/, /^chat-guard/
];

function rd(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

/** 一个引擎文件自述的命名空间（去重、保序）。 */
function nsOf(src) {
  const out = [];
  const seen = Object.create(null);
  const push = function (n) {
    if (!n || seen[n]) return;
    if (['__settingsRegs', 'log', 'settings', 'state', 'store', 'clock'].indexOf(n) >= 0) return;
    seen[n] = true; out.push(n);
  };
  let m;
  const reDecl = /WA\.([A-Za-z_$][\w$]*)\s*=\s*(?:\{|Object\.assign|function|\(|\[)/g;
  while ((m = reDecl.exec(src))) push(m[1]);
  // ── v2.667.0（EXV43-09 读数器盲区）：`WA.<ns> = <标识符>;` 这一形态旧正则读不到 ──
  //   现场：82 台引擎被判「无自述 ns」，于是被**排除在分母之外**（既不算可见也不算不可见），
  //   而它们其实都有自述：`WA.theologyCult = theologyCult;` / `WA.rxSentenceLength = api;`。
  //   这不是「82 台没写自述」，是读数器瞎了 —— 两者后果完全不同：前者要补 82 个产品改动，
  //   后者只需修一条正则。判据面读错方向，整条计划的立项依据就都是假的。
  //   只收**标识符右值**（`= foo;` / `= foo` 行尾），不吞 `WA.x = y.z`、`WA.x = 1` 这类形态。
  const reIdent = /WA\.([A-Za-z_$][\w$]*)\s*=\s*([A-Za-z_$][\w$]*)\s*(?:;|\n)/g;
  while ((m = reIdent.exec(src))) push(m[1]);
  const reReg = /registerModule\(\s*'([A-Za-z_$][\w$]*)'/g;
  while ((m = reReg.exec(src))) push(m[1]);
  return out;
}

/** 玩家面读过哪些命名空间。 */
function playerReads() {
  const files = [];
  const pageDir = path.join(BASE, 'ui/pages');
  if (fs.existsSync(pageDir)) {
    fs.readdirSync(pageDir).forEach(function (f) { if (/\.js$/.test(f)) files.push('ui/pages/' + f); });
  }
  PLAYER_FACE.forEach(function (rel) { if (fs.existsSync(path.join(BASE, rel))) files.push(rel); });
  const reads = Object.create(null);
  files.forEach(function (rel) {
    const src = rd(rel);
    const re = /WA\.([A-Za-z_$][\w$]*)/g;
    let m;
    while ((m = re.exec(src))) reads[m[1]] = (reads[m[1]] || 0) + 1;
  });
  return { reads: reads, files: files };
}

/** 全量读数。 */
function measure() {
  const engDir = path.join(BASE, 'engines');
  const engines = fs.readdirSync(engDir).filter(function (f) { return /\.js$/.test(f); }).sort();
  const pr = playerReads();
  const visible = [], invisible = [];
  engines.forEach(function (f) {
    const ns = nsOf(rd('engines/' + f));
    if (!ns.length) return;                       // 无自述命名空间（纯表/纯工具）：不计入分母
    const read = ns.filter(function (n) { return pr.reads[n]; });
    const row = { file: f, ns: ns, read: read };
    if (read.length) visible.push(row); else invisible.push(row);
  });
  const famOf = function (f) {
    const base = f.replace(/\.js$/, '');
    const isInfra = INFRA_PATTERNS.some(function (re) { return re.test(base); });
    return isInfra ? 'infra' : 'playable';
  };
  const byFamily = { playable: { visible: 0, invisible: 0 }, infra: { visible: 0, invisible: 0 } };
  visible.forEach(function (r) { byFamily[famOf(r.file)].visible++; });
  invisible.forEach(function (r) { byFamily[famOf(r.file)].invisible++; });
  return {
    engines: engines.length,
    withNs: visible.length + invisible.length,
    visibleCount: visible.length,
    invisibleCount: invisible.length,
    playerFaceFiles: pr.files.length,
    playerNsRead: Object.keys(pr.reads).length,
    byFamily: byFamily,
    visible: visible,
    invisible: invisible
  };
}

function main() {
  const argv = process.argv.slice(2);
  const m = measure();
  if (argv.indexOf('--json') >= 0) {
    console.log(JSON.stringify(m, null, 1));
    return;
  }
  const grep = argv.indexOf('--grep') >= 0 ? argv[argv.indexOf('--grep') + 1] : null;
  console.log('■ 玩家面覆盖读数（读面：' + m.playerFaceFiles + ' 个文件 / 读了 ' + m.playerNsRead + ' 个 ns）');
  console.log('  引擎文件 ' + m.engines + ' · 有自述 ns ' + m.withNs + ' · 玩家面可见 ' + m.visibleCount
    + ' · 玩家面不可见 ' + m.invisibleCount);
  console.log('  分族：可玩类 可见 ' + m.byFamily.playable.visible + ' / 不可见 ' + m.byFamily.playable.invisible
    + ' · 基础设施类 可见 ' + m.byFamily.infra.visible + ' / 不可见 ' + m.byFamily.infra.invisible);
  const list = m.invisible.filter(function (r) { return !grep || r.file.indexOf(grep) >= 0; });
  console.log('■ 玩家面不可见清单' + (grep ? '（筛 ' + grep + '）' : '') + '：' + list.length + ' 台');
  list.forEach(function (r) {
    const fam = INFRA_PATTERNS.some(function (re) { return re.test(r.file.replace(/\.js$/, '')); })
      ? 'infra ' : 'PLAY  ';
    console.log('  ' + fam + r.file + '  -> ' + r.ns.join(','));
  });
}

if (require.main === module) main();
module.exports = { measure: measure, nsOf: nsOf, playerReads: playerReads, INFRA_PATTERNS: INFRA_PATTERNS };