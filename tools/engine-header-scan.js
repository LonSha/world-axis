#!/usr/bin/env node
/**
 * WorldAxis tools/engine-header-scan.js (v2.665.0+1 / R354)
 *
 * ── 它守的是哪一面 ────────────────────────────────────────────────
 * 每个 `engines/*.js`、`core/*.js`、`ui/*.js` 的文件头都有一句自述：
 *
 *     WorldAxis engines/affect.js (v2.66.0 ...)
 *                               ^^^^^^^ 这是「这个文件最后一次实质改动时的**产品版本**」
 *
 * 它**不是**产品版本本体（真源只有 `index.js:VERSION`），也**不是**台账修订版本
 * （那由 `versionKind: "ledger"` 声明）。三种版本同名不同义，是本仓最容易误读的地方：
 * 有人把 `engines/xxx.js (v2.66.0)` 当成「产品现在是 2.66.0」，就会得出错的结论。
 *
 * 以前这件事只靠注释解释。本工具把它变成**可判的**：既然头部版本记的是
 * 「改到哪一版为止」，它就**永远不可能高于**当前产品版本 —— 一旦高了，只可能是
 * 写错了（手抖多打一位）或者有人真把它当产品版本在往前推。两种都该红。
 *
 * ── 判据 ──────────────────────────────────────────────────────────
 *   ① 头部版本必须可解析：`^v\d+(\.\d+){1,2}$`；
 *   ② **三段式**（产品版本形态，如 `v2.651.0`）必须 ≤ 当前 VERSION —— 不许声称未来版本；
 *   ③ **二段式**（`v0.2` 这类早期引擎自述）与**无版本头**是历史遗留，只许减不许增
 *      （`--legacy-lock`，默认 102 = 二段式 21 + 括号内无版本记号 22 + 无版本头 59；
 *      新增一个就要显式把锁抬高，而不是悄悄混进来）。
 *
 * ── 用法 ──────────────────────────────────────────────────────────
 *   node tools/engine-header-scan.js              # 读数
 *   node tools/engine-header-scan.js --strict     # 有违规即非零退出（进门禁用这个）
 *   node tools/engine-header-scan.js --json
 *   node tools/engine-header-scan.js --root <dir> --version 2.665.0 [--legacy-lock N]
 *
 * 测试 `tests/engine-header-version.js` 用 `--root` 在临时树里造负控制 —— 真仓一个字不动。
 */
'use strict';

const fs = require('fs');
const path = require('path');

const BASE = path.join(__dirname, '..');
const DIRS = ['engines', 'core', 'ui'];
/** 头部只读前 6 行：本仓的自述句一律在第 1~3 行，读更多反而会撞上正文里的示例。 */
const HEAD_LINES = 6;
const VER_OK = /^v\d+(\.\d+){1,2}$/;
/** 遗留（二段式 + 无版本头）上限。**只许减不许增** —— 增了就得显式改这个数并说明原因。 */
const LEGACY_LOCK = 102;

function parseArgs(argv) {
  const o = { strict: false, json: false, root: BASE, version: null, legacyLock: LEGACY_LOCK };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--strict') o.strict = true;
    else if (a === '--json') o.json = true;
    else if (a === '--root') o.root = path.resolve(argv[++i]);
    else if (a === '--version') o.version = String(argv[++i] || '').trim();
    else if (a === '--legacy-lock') o.legacyLock = Number(argv[++i]);
  }
  return o;
}

function versionOf(root) {
  const p = path.join(root, 'index.js');
  if (!fs.existsSync(p)) return null;
  const src = fs.readFileSync(p, 'utf8');
  const m = src.match(/const\s+VERSION\s*=\s*'([0-9]+\.[0-9]+\.[0-9]+)'/);
  return m ? m[1] : null;
}

function cmp(a, b) {
  const pa = String(a).replace(/^v/, '').split('.').map(Number);
  const pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] || 0;
    const y = pb[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/** 从一个文件头里取出自述版本；取不到返回 null。 */
function headerVersion(src) {
  const head = src.split('\n').slice(0, HEAD_LINES).join('\n');
  const m = head.match(/WorldAxis\s+(\S+?\.js)\s*\(([^)]*)\)/);
  if (!m) return null;
  const inner = m[2].trim();
  const vm = inner.match(/^(v\d+(?:\.\d+){0,2})/);
  return vm ? { raw: vm[1], rest: inner.slice(vm[1].length).trim() } : null;
}

function scan(opts) {
  const dirs = opts.dirs || DIRS;
  const out = {
    files: 0, productShaped: 0, legacy2: 0, noHeader: 0, noVersion: 0,
    bad: [], future: [], legacyList: [], samples: []
  };
  dirs.forEach(function (d) {
    const dir = path.join(opts.root, d);
    if (!fs.existsSync(dir)) return;
    fs.readdirSync(dir).filter(function (f) { return /\.js$/.test(f); }).sort().forEach(function (f) {
      out.files++;
      const rel = d + '/' + f;
      const src = fs.readFileSync(path.join(dir, f), 'utf8');
      const head = src.split('\n').slice(0, HEAD_LINES).join('\n');
      if (!/WorldAxis\s+\S+?\.js\s*\(/.test(head)) {
        out.noHeader++;
        out.legacyList.push(rel + '（无版本头）');
        return;
      }
      const v = headerVersion(src);
      if (!v) {
        out.noVersion++;
        out.legacyList.push(rel + '（括号里没有版本记号）');
        return;
      }
      if (!VER_OK.test(v.raw)) { out.bad.push(rel + ' → ' + v.raw); return; }
      const parts = v.raw.replace(/^v/, '').split('.');
      if (parts.length >= 3) {
        out.productShaped++;
        if (opts.version && cmp(v.raw, opts.version) > 0) out.future.push(rel + ' → ' + v.raw + ' > ' + opts.version);
        if (out.samples.length < 5) out.samples.push(rel + ' → ' + v.raw);
      } else {
        out.legacy2++;
        out.legacyList.push(rel + ' → ' + v.raw);
      }
    });
  });
  out.legacy = out.legacy2 + out.noVersion + out.noHeader;
  out.violations = out.bad.length + out.future.length + Math.max(0, out.legacy - opts.legacyLock);
  return out;
}

function main(argv) {
  const opts = parseArgs(argv);
  const ver = opts.version || versionOf(opts.root);
  if (!ver) { console.error('读不到产品版本：给 --version，或让 --root 里有 index.js:VERSION'); return 2; }
  const r = scan(Object.assign({ version: ver }, opts));

  if (opts.json) { console.log(JSON.stringify({ version: ver, legacyLock: opts.legacyLock, result: r }, null, 2)); }
  else {
    console.log('引擎自述版本扫描 · 产品版本 ' + ver + ' · 目录 ' + (opts.dirs || DIRS).join('/'));
    console.log('  文件 ' + r.files + ' · 三段式（产品版本形态，实为「最后改动于」）' + r.productShaped
      + ' · 二段式遗留 ' + r.legacy2 + ' · 无版本记号 ' + r.noVersion + ' · 无版本头 ' + r.noHeader);
    console.log('  遗留合计 ' + r.legacy + '（锁 ' + opts.legacyLock + '，只许减不许增）');
    console.log('  样本：' + r.samples.join(' | '));
    if (r.bad.length) {
      console.log('  ✗ 不可解析 ' + r.bad.length + ' 条：');
      r.bad.slice(0, 8).forEach(function (x) { console.log('      · ' + x); });
    }
    if (r.future.length) {
      console.log('  ✗ 高于当前产品版本 ' + r.future.length + ' 条（头部记的是「改到哪一版为止」，不可能在未来）：');
      r.future.slice(0, 8).forEach(function (x) { console.log('      · ' + x); });
    }
    if (r.legacy > opts.legacyLock) {
      console.log('  ✗ 遗留形态 ' + r.legacy + ' 条 > 锁 ' + opts.legacyLock + '：新增的头部请直接写三段式产品版本');
      r.legacyList.slice(0, 8).forEach(function (x) { console.log('      · ' + x); });
    }
    console.log(r.legacyList.length && r.legacy <= opts.legacyLock && !r.bad.length && !r.future.length
      ? '  （遗留清单：' + r.legacyList.slice(0, 6).join(' | ') + (r.legacyList.length > 6 ? ' …等 ' + r.legacyLock + ' 条' : '') + '）'
      : '');
    console.log('\n' + (r.violations ? '⇒ ✗ ' + r.violations + ' 项违规' : '⇒ ✓ 全部合规（自述版本一律 ≤ 产品版本，遗留只在减少）'));
  }
  return r.violations ? 1 : 0;
}

module.exports = { scan: scan, headerVersion: headerVersion, versionOf: versionOf, cmp: cmp, LEGACY_LOCK: LEGACY_LOCK, VER_OK: VER_OK };

if (require.main === module) process.exitCode = main(process.argv.slice(2));
