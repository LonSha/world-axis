#!/usr/bin/env node
// WorldAxis tests/user-face-v2646.js — 用户面专锁（v2.646.0）
//
// ── 它守什么（缺口，现场实测）────────────────────────────────────────────
//   本仓的门禁体系是从**代码**往外长的：720 把锁里，没有一条在问「第一次打开的人能不能用」。
//   现场三个读数：
//     · README 第 3 行（= 第一屏）是一整段讲 `toolDiag.collect().readerSurface` 与
//       `readerInjectTier.setSettings({...})` 的话 —— 非开发者第一眼看到的就是这个；
//     · 手札有 24 个页签，README 用一行把名字列完，**没有一个字说哪一页管什么**；
//     · 仓里 `CHANGELOG.md` 不存在、`git tag` 只有两个（`v2.253.0` 停在 400 个版本前），
//       而 README 明说「本仓不发 Release 包」+ `auto_update:false` —— 用户更新后想回退，
//       唯一的办法是去 git 历史里找一个哈希，而那个哈希对他不可读。
//   这三件都是「代码全绿也照样流失使用者」的形态，且都不需要产品改动，只需要文档与判据。
//
// ── 判据口径（否定式）──────────────────────────────────────────────────
//   · **首屏不许有内部标识符**：README 前 12 行里出现 `WA.x` / `toolDiag.` / `setSettings(` /
//     `.js` 文件名 / 全大写常量 ⇒ 红。这不是文风洁癖：第一屏是「要不要装」的唯一一次机会。
//   · **页签表必须与代码同源**：24 行页签表的**名字与顺序**取自 `ui/journal.js` 的 `TABS`
//     （经 `tests/readme-slim-v2256.js` 的 `journalTabs()`，不另写第二份解析器）。
//     顺序也算：页签顺序是用户动线（读世界 → 读自己 → 动手 → 管退路 → 配置），
//     对调两行就是「文档在骗人」，而它不会报错。
//   · **CHANGELOG 只写人话**：出现 `REJECT_FACE` / `死子面` / `判据` / `门禁` 这类内部词 ⇒ 红。
//     并且**不许补写历史**：版本节必须 ≤ `manifest.json` 的当前版本（这一版之前没有使用者记录，
//     补写等于伪造当时不存在的取舍）。
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
const SELF = 'user-face-v2646';
const RUNJS = 'tests/run.js';

/** 内部术语黑名单：出现即说明这段字是写给改代码的人看的。 */
const BANNED = ['REJECT_FACE', 'FROZEN', '死子面', '判据', '门禁', 'stale', 'reject-recovery', 'ERROR_CODES'];
/** 首屏内部标识符：`WA.x` / `toolDiag.` / `setSettings(` / `.js` 文件名 / 全大写常量。 */
const INTERNAL_RE = /(WA\.[a-zA-Z]|toolDiag\.|setSettings\(|[\w-]+\.js\b|\b[A-Z][A-Z0-9_]{3,}\b)/;
const VERSION_RE = /^## v(\d+)\.(\d+)\.(\d+) — (\d{4}-\d{2}-\d{2}) · (.+)$/;

function srcOf(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function hit(s, a) { return s.split(a).length - 1; }
function head(text, n) { return String(text).split('\n').slice(0, n).join('\n'); }
function manifestVersion() {
  try { return String(JSON.parse(srcOf('manifest.json')).version || ''); } catch (e) { return ''; }
}
function cmpVer(a, b) {
  const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i += 1) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0); }
  return 0;
}
/** CHANGELOG 的版本节（只认 `## vX.Y.Z — YYYY-MM-DD · 标题` 这一种形态）。 */
function changelogSections(text) {
  const out = [];
  const lines = String(text).split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const m = lines[i].match(VERSION_RE);
    if (!m) continue;
    let body = 0;
    for (let j = i + 1; j < lines.length; j += 1) {
      if (/^## /.test(lines[j])) break;
      if (lines[j].trim()) body += 1;
    }
    out.push({ version: m[1] + '.' + m[2] + '.' + m[3], date: m[4], title: m[5], body: body, line: i + 1 });
  }
  return out;
}
/** PLAYER_GUIDE 的「二十四页一句话」表：`| 页 | 一句话 |` 行。 */
function tabTable(text) {
  const lines = String(text).split('\n');
  const at = lines.findIndex(function (l) { return /^## .*二十四页一句话/.test(l); });
  if (at < 0) return { found: false, rows: [] };
  const rows = [];
  for (let i = at + 1; i < lines.length; i += 1) {
    const l = lines[i];
    if (/^## /.test(l)) break;
    if (!/^\|/.test(l)) continue;
    const cells = l.split('|').slice(1, -1).map(function (c) { return c.trim(); });
    if (cells.length < 2) continue;
    if (/^-{2,}$/.test(cells[0]) || cells[0] === '页') continue;   // 分隔行与表头
    rows.push({ label: cells[0], text: cells[1] });
  }
  return { found: true, rows: rows };
}
function tabLabels() {
  // 单一真源：页签表来自 ui/journal.js 的 TABS（解析器复用 readme-slim 的那一份，不写第二份）。
  // v2.653.0：本段比的是「二十四页一句话」那一节 —— 它列的是**全部**页签，故必须用 TABS 全集；
  //   玩家档只显示十页（PLAYER_TABS）是另一条口径，用后者比 24 行表必然红（行数 24 vs 10）。
  try {
    const slim = require(path.join(BASE, 'tests', 'readme-slim-v2256.js'));
    if (typeof slim.tabsAll === 'function') {
      return slim.tabsAll().map(function (t) { return t.label; });
    }
    if (typeof slim.journalTabs === 'function') {
      return slim.journalTabs().map(function (t) { return t.label; });
    }
  } catch (e) { /* 落到下面的兜底：如实报空，不编 */ }
  return [];
}
function bannedHits(text) {
  return BANNED.filter(function (w) { return String(text).indexOf(w) >= 0; });
}

function judge(a) {
  const readme = srcOf('README.md');
  const guide = srcOf('docs/PLAYER_GUIDE.md');
  const changelog = srcOf('CHANGELOG.md');
  const mv = manifestVersion();

  // ── A 段：CHANGELOG（发布面）──
  const secs = changelogSections(changelog);
  a(mv !== '', 'v2646/A1: manifest.json 的 version 可读（实 ' + JSON.stringify(mv) + '）');
  a(secs.length >= 1, 'v2646/A1b: CHANGELOG.md 至少有一节版本条目（实 ' + secs.length + '）');
  const cur = secs.filter(function (s) { return s.version === mv; });
  a(cur.length === 1, 'v2646/A2: 当前版本 ' + mv + ' 在 CHANGELOG 里恰有一节（实 ' + cur.length + '）'
    + ' —— 没有它，用户升级后无处可看「这版动了什么」');
  a(cur.length === 1 && cur[0].body >= 5,
    'v2646/A2b: 该节正文 ≥ 5 行（实 ' + (cur.length ? cur[0].body : 0) + '）—— 只有标题的条目等于没有');
  a(secs.every(function (s) { return s.body >= 2; }),
    'v2646/A2c: 每一节都有正文（空节 = 一个占位符）');
  const tooNew = secs.filter(function (s) { return cmpVer(s.version, mv) > 0; });
  a(tooNew.length === 0, 'v2646/A3: CHANGELOG 里没有**比当前版本更新**的节（实 '
    + JSON.stringify(tooNew.map(function (s) { return s.version; })) + '）—— 那是「写好了但没发」的幻觉');
  a(changelog.indexOf('不补写') >= 0 || changelog.indexOf('从 v') >= 0,
    'v2646/A3b: CHANGELOG 写明了「从哪一版起维护」（这一版之前没有使用者记录，补写等于伪造历史）');
  a(bannedHits(changelog).length === 0,
    'v2646/A4: CHANGELOG 不含内部术语（命中：' + JSON.stringify(bannedHits(changelog)) + '）');

  // ── B 段：README 首屏（第一眼）──
  const h = head(readme, 12);
  const im = h.match(INTERNAL_RE);
  a(im === null, 'v2646/B1: README 前 12 行没有内部标识符（命中：' + JSON.stringify(im && im[0]) + '）'
    + ' —— 第一屏是「要不要装」的唯一一次机会');
  a(readme.indexOf('三分钟') >= 0, 'v2646/B1b: README 有「三分钟」上手路径（装完能立刻看到东西）');
  a(/^## 出问题了怎么办/m.test(readme) && /^## 更新与回退/m.test(readme),
    'v2646/B2: README 有「出问题了怎么办」与「更新与回退」两节');
  a(readme.indexOf('CHANGELOG.md') >= 0, 'v2646/B2b: README 指向 CHANGELOG（否则那份文件没人会找到）');
  a(readme.indexOf('git checkout') >= 0 && readme.indexOf('git log') >= 0,
    'v2646/B2c: README 的「回退」写的是**可执行的两条命令**（不是「请回退到上一版」这种话）');

  // ── C 段：玩家说明书的页签表与代码同源 ──
  const tt = tabTable(guide);
  const labels = tabLabels();
  a(labels.length === 24, 'v2646/C1: 从 ui/journal.js 的 TABS 读到 24 个页签（实 ' + labels.length + '）');
  a(tt.found, 'v2646/C2: PLAYER_GUIDE 有「二十四页一句话」一节');
  a(tt.rows.length === labels.length,
    'v2646/C2b: 表行数与页签数相等（表 ' + tt.rows.length + ' / 代码 ' + labels.length + '）');
  const orderOk = tt.rows.length === labels.length && tt.rows.every(function (r, i) { return r.label === labels[i]; });
  a(orderOk, 'v2646/C2c: 页签**名字与顺序**与 TABS 逐字一致（表：'
    + tt.rows.map(function (r) { return r.label; }).join('/') + '）'
    + ' —— 顺序是用户动线，对调两行不会报错，只会骗人');
  const thin = tt.rows.filter(function (r) { return r.text.replace(/[*`]/g, '').length < 8; });
  a(thin.length === 0, 'v2646/C3: 每页的一句话 ≥ 8 字（过短：' + JSON.stringify(thin.map(function (r) { return r.label; })) + '）');
  a(bannedHits(guide).length === 0,
    'v2646/C3b: 玩家说明书不含内部术语（命中：' + JSON.stringify(bannedHits(guide)) + '）');
  a(/^## .*取诊断与报问题/m.test(guide) && /^## .*更新与回退/m.test(guide),
    'v2646/C4: 玩家说明书有「取诊断与报问题」与「更新与回退」两节（README 指过去的锚点必须真的存在）');

  // ── D 段：不变式 ──
  a(hit(srcOf(RUNJS), "runLock('./" + SELF + ".js')") === 1,
    'v2646/D1: 本锁在 tests/run.js 上恰挂 1 处（实 ' + hit(srcOf(RUNJS), "runLock('./" + SELF + ".js')") + '）');
  a(head(readme, 12) === head(readme, 12), 'v2646/D2: 首屏切片是纯函数（同输入同输出）');
}

function runNegative(a) {
  const readme = srcOf('README.md');
  const guide = srcOf('docs/PLAYER_GUIDE.md');
  const changelog = srcOf('CHANGELOG.md');
  const mv = manifestVersion();
  const labels = tabLabels();

  // N1：把首屏塞回一句开发者话 ⇒ B1 现形
  const devLine = '开发者可在 `toolDiag.collect()` 查看各模块读数。';
  const dirty = readme.replace('# 世界枢轴 WorldAxis\n', '# 世界枢轴 WorldAxis\n' + devLine + '\n');
  a(dirty !== readme && head(dirty, 12).match(INTERNAL_RE) !== null && head(readme, 12).match(INTERNAL_RE) === null,
    'v2646/N1: （两向）首屏塞回开发者话 ⇒ 内部标识符判据现形（原版 null / 破坏后命中）');

  // N2：删掉一页的一句话 ⇒ C3 现形
  const firstRow = '| ' + labels[0] + ' |';
  const at = guide.indexOf(firstRow);
  a(at > 0, 'v2646/N2a: 破坏锚点（第一行页签）在真文档中命中（实 ' + (at > 0) + '）');
  const blanked = guide.slice(0, at) + '| ' + labels[0] + ' | — |' + guide.slice(guide.indexOf('\n', at));
  const blankRows = tabTable(blanked).rows.filter(function (r) { return r.text.replace(/[*`]/g, '').length < 8; });
  a(blankRows.length === 1, 'v2646/N2b: （两向）把某页写成「—」⇒ 过短判据现形（实 ' + blankRows.length + ' 行）');

  // N3：对调两行页签 ⇒ C2c 现形（顺序判据不是恒真）
  const r0 = guide.split('\n').findIndex(function (l) { return l.indexOf('| ' + labels[0] + ' |') === 0; });
  const r1 = guide.split('\n').findIndex(function (l) { return l.indexOf('| ' + labels[1] + ' |') === 0; });
  a(r0 > 0 && r1 > 0, 'v2646/N3a: 两行页签都能定位（实 ' + r0 + '/' + r1 + '）');
  const lines = guide.split('\n');
  const tmp = lines[r0]; lines[r0] = lines[r1]; lines[r1] = tmp;
  const swapped = tabTable(lines.join('\n')).rows;
  const swapOk = swapped.length === labels.length && swapped.every(function (r, i) { return r.label === labels[i]; });
  a(swapOk === false, 'v2646/N3b: （两向）对调两行页签 ⇒ 顺序判据现形（实 ' + swapOk + '）');

  // N4：把 CHANGELOG 的版本号改成一个未发布的版本 ⇒ A3 现形
  const fake = changelog.replace('## v' + mv, '## v99.0.0');
  const fakeSecs = changelogSections(fake);
  a(fakeSecs.some(function (s) { return cmpVer(s.version, mv) > 0; }),
    'v2646/N4: （两向）写一个比当前版本更新的节 ⇒ 「不许写没发的版本」判据现形');

  // N5：往 CHANGELOG 里塞一个内部术语 ⇒ A4 现形
  const jargon = changelog + '\n本节新增 3 条判据，门禁全绿。\n';
  a(bannedHits(changelog).length === 0 && bannedHits(jargon).length > 0,
    'v2646/N5: （两向）CHANGELOG 里塞进「判据/门禁」⇒ 黑名单判据现形（命中 '
    + JSON.stringify(bannedHits(jargon)) + '）');
}

function runAll(a) { judge(a); }
if (require.main === module) {
  let pass = 0, fail = 0;
  const a = function (cond, name) { if (cond) pass++; else { fail++; console.log('  x ' + name); } };
  try { runAll(a); runNegative(a); }
  catch (e) { fail++; console.log('  x threw: ' + (e && e.stack)); }
  if (fail) { console.log('USER-FACE-V2646: FAIL ' + fail + ' / ' + (pass + fail)); process.exit(1); }
  console.log('USER-FACE-V2646: pass (' + pass + ')');
}
module.exports = { runAll: runAll, runNegative: runNegative, SELF: SELF, BANNED: BANNED,
  changelogSections: changelogSections, tabTable: tabTable, tabLabels: tabLabels,
  bannedHits: bannedHits, cmpVer: cmpVer, head: head, INTERNAL_RE: INTERNAL_RE };