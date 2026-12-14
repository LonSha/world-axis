#!/usr/bin/env node
/**
 * WorldAxis tests/engine-header-version.js — 引擎文件头「自述版本」的锁（v2.665.0+1 / R354）
 *
 * ── 它守的是哪一面 ──────────────────────────────────────────────────
 * 本仓同时存在**三种**都长得像版本号的东西，语义完全不同：
 *
 *   ① 产品版本：`index.js:VERSION`（真源唯一），跟位到 tag / manifest / 台账顶层声明为
 *      `versionKind: "product"` 的那几本；
 *   ② 台账修订版本：`"versionKind": "ledger"` 的那几本，记的是**这本台账自己**改了几版；
 *   ③ 引擎文件头自述：`WorldAxis engines/affect.js (v2.66.0 ...)` ——
 *      记的是「这个文件最后一次实质改动时的产品版本」。
 *
 * 第 ③ 种最容易被误读成 ①：有人看到 `(v2.66.0)` 会以为「产品现在 2.66.0」。
 * 以前这件事只靠注释解释（`docs/VERSIONING.md` 之前并不存在）。本锁把它变成可判的：
 *
 *   **既然头部记的是「改到哪一版为止」，它就永远不可能高于当前产品版本。**
 *
 * 高了只有两种可能：手抖多打一位，或者有人真把它当产品版本往前推。两种都该红。
 *
 * ── 断言分组 ───────────────────────────────────────────────────────
 *  A 真仓读数：面非空、全部可解析、无「未来版本」、遗留形态恰为锁值（只许减）
 *  B 负控制（`os.tmpdir()` 夹具树，真仓一个字不动）：未来版本 / 不可解析 / 遗留超锁，三种都必须红
 *  C 语义：三种版本不是同一个东西 —— 头部读数确实有大量 ≠ 当前 VERSION 的样本
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');

const BASE = path.join(__dirname, '..');
const TOOL = path.join(BASE, 'tools/engine-header-scan.js');
const S = require(TOOL);

let pass = 0, fail = 0;
function A(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' —— ' + extra : '')); }
}

/** 造一棵只有引擎文件的夹具树。文件头故意用真仓同款形态。 */
function mkTree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-enghead-'));
  fs.mkdirSync(path.join(root, 'engines'), { recursive: true });
  Object.keys(files).forEach(function (name) {
    fs.writeFileSync(path.join(root, 'engines', name), files[name]);
  });
  return root;
}
function hdr(name, ver, tail) {
  return '/**\n * WorldAxis engines/' + name + ' (' + ver + (tail ? ' ' + tail : '') + ')\n * 夹具\n */\n\nmodule.exports = {};\n';
}

// ══════════ A. 真仓读数 ══════════
console.log('\nA. 真仓读数（面非空 / 可解析 / 无未来版本 / 遗留只许减）');
const ver = S.versionOf(BASE);
A(/^\d+\.\d+\.\d+$/.test(String(ver || '')), 'A1 产品版本从 index.js 真源读到（' + ver + '）');

const real = S.scan({ root: BASE, version: ver, legacyLock: S.LEGACY_LOCK });
A(real.files >= 700 && real.productShaped >= 600,
  'A2 扫描面非空（文件 ' + real.files + ' · 三段式 ' + real.productShaped + '）—— 空面上后面全是恒真');
A(real.bad.length === 0, 'A3 头部版本全部可解析（坏值 ' + real.bad.length + ' 条）', real.bad.slice(0, 3).join(' | '));
A(real.future.length === 0,
  'A4 无「未来版本」（高于 ' + ver + ' 的 ' + real.future.length + ' 条）—— 头部记的是「改到哪一版为止」',
  real.future.slice(0, 3).join(' | '));

const breakdown = '二段式 ' + real.legacy2 + ' + 无版本记号 ' + real.noVersion + ' + 无版本头 ' + real.noHeader;
A(real.legacy === S.LEGACY_LOCK,
  'A5 遗留形态恰为锁值 ' + S.LEGACY_LOCK + '（' + breakdown + '）—— 多一条 = 新头部写成了遗留形态；少一条 = 必须下调锁',
  '实 ' + real.legacy + '（' + breakdown + '）');

// ══════════ B. 负控制（夹具树） ══════════
console.log('\nB. 负控制：三种违规都必须红（夹具树，不碰真仓）');

// B1 未来版本
const t1 = mkTree({ 'a.js': hdr('a.js', 'v9.9.9', '夹具') });
const r1 = S.scan({ root: t1, version: ver, legacyLock: 0 });
const rc1 = cp.spawnSync(process.execPath, [TOOL, '--strict', '--root', t1, '--version', ver, '--legacy-lock', '0'], { encoding: 'utf8' });
A(r1.future.length === 1 && r1.violations >= 1 && rc1.status !== 0,
  'B1 头部写成 v9.9.9 ⇒ 报「高于当前版本」且 --strict 非零（rc=' + rc1.status + '）',
  JSON.stringify(r1.future));

// B2 不可解析
const t2 = mkTree({ 'b.js': hdr('b.js', 'v2.a', '夹具') });
const r2 = S.scan({ root: t2, version: ver, legacyLock: 0 });
A(r2.bad.length === 1, 'B2 头部写成 v2.a ⇒ 报「不可解析」（坏值 ' + r2.bad.length + ' 条）', JSON.stringify(r2.bad));

// B3 遗留超锁（两向：锁 1 时红、锁 2 时绿）
const t3 = mkTree({
  'c.js': hdr('c.js', 'v2.100.0', '夹具'),
  'd.js': hdr('d.js', 'v0.2', '夹具'),
  'e.js': '/**\n * 没有自述头的夹具文件\n */\nmodule.exports = {};\n'
});
const r3a = S.scan({ root: t3, version: ver, legacyLock: 1 });
const r3b = S.scan({ root: t3, version: ver, legacyLock: 2 });
A(r3a.violations === 1 && r3b.violations === 0,
  'B3 遗留超锁必须红、锁够必须绿（锁 1 → ' + r3a.violations + ' 项 · 锁 2 → ' + r3b.violations + ' 项）',
  'legacy 实 ' + r3b.legacy);

// B4 头部解析本身的两向：括号里的版本形态
const hv1 = S.headerVersion('/**\n * WorldAxis engines/x.js (v2.66.0 完整版)\n */\n');
const hv2 = S.headerVersion('/**\n * WorldAxis engines/x.js (v0.2 完整版)\n */\n');
A(hv1 && hv1.raw === 'v2.66.0' && hv2 && hv2.raw === 'v0.2',
  'B4 头部解析两向：`(v2.66.0 完整版)` → v2.66.0；`(v0.2 完整版)` → v0.2',
  JSON.stringify([hv1 && hv1.raw, hv2 && hv2.raw]));

// ══════════ C. 语义：三种版本不是同一个东西 ══════════
console.log('\nC. 语义：引擎头自述 ≠ 产品版本（这正是本条队列要统一的那件事）');
A(S.cmp('v2.66.0', 'v2.665.0') < 0 && S.cmp('v2.666.0', 'v2.665.0') > 0 && S.cmp('v2.665.0', '2.665.0') === 0,
  'C1 版本比较按段比、且 `v` 前缀不影响（v2.66.0 < 2.665.0 < v2.666.0）');

// 真仓里必须存在「头部版本 ≠ 当前产品版本」的样本 —— 否则「两种东西」这句话没有实证
const differs = (function () {
  let n = 0;
  ['engines', 'core', 'ui'].forEach(function (d) {
    const dir = path.join(BASE, d);
    if (!fs.existsSync(dir)) return;
    fs.readdirSync(dir).filter(function (f) { return /\.js$/.test(f); }).forEach(function (f) {
      const v = S.headerVersion(fs.readFileSync(path.join(dir, f), 'utf8'));
      if (v && /^v\d+\.\d+\.\d+$/.test(v.raw) && v.raw !== 'v' + ver) n++;
    });
  });
  return n;
})();
A(differs > 500,
  'C2 真仓里头部版本 ≠ 产品版本的样本有 ' + differs + ' 个 —— 「它们是两种东西」不是说法，是读数');

// C3 负控制：整个过程没改真文件
const probe = path.join(BASE, 'engines/affect.js');
const before = fs.readFileSync(probe, 'utf8');
S.scan({ root: BASE, version: ver, legacyLock: S.LEGACY_LOCK });
A(fs.readFileSync(probe, 'utf8') === before, 'C3 负控制：扫描全程未改真文件（engines/affect.js 逐字未变）');

// 清理夹具
[t1, t2, t3].forEach(function (d) { try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* 忽略 */ } });

console.log('\nENGINE-HEADER-VERSION: ' + (fail ? 'FAIL ' + fail + '/' + (pass + fail) : 'pass (' + pass + ')'));
process.exitCode = fail ? 1 : 0;