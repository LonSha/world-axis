#!/usr/bin/env node
/**
 * WorldAxis tests/bump-version-tool.js — 升版脚本（`tools/bump-version.js`）的锁
 *
 * ── 为什么一个「改字面量」的脚本值得单写一把锁 ──────────────────────────
 * 因为它改的是**版本载体**，而这些载体散布在 7 本台账、40 个引擎文件、25 条白名单里。
 * 上一版之前，这件事是靠 `/tmp/bump3.js` + 一串 `sed` 按**行号**改的：行号一变就改错行，
 * 而错了**没有任何门禁会红**（改坏的是历史事实与首见版本，索引重建时才覆盖）。
 *
 * 本测试全部在 `os.tmpdir()` 里搭夹具树，不碰真仓库 —— 升版脚本不该在验证阶段动真代码。
 *
 * ── 断言分组 ─────────────────────────────────────────────────────────
 *  A 正常路径：--dry 不写盘；--to 真改；改完逐项核对
 *  B **关键回归**：台账里「条目级 version（该测试首次出现的版本）」必须**原样不动**，
 *    只有顶层 version 跟位。这条正是工具第一次 --dry 就抓到的坑：naive 的 split/join
 *    会把 889 条证据里那一条的「首见版本」改写成当前版本 —— 历史被改写，且无门禁可查。
 *  C 负控制：必改项缺失必须**拒绝执行**（不是跳过）；非法版本形态拒绝；--to 同版本无操作
 *  D `--check` 不自己造判据：它调的必须是已有的两把锁（对真仓库跑，只验「两把锁都在」）
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');

const BASE = path.join(__dirname, '..');
const TOOL = path.join(BASE, 'tools/bump-version.js');

let pass = 0, fail = 0;
function A(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' —— ' + extra : '')); }
}

// ── 夹具树 ────────────────────────────────────────────────────────────
const OLD = '2.665.0', NEW = '2.700.0';

function mkTree(opts) {
  opts = opts || {};
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-bump-'));
  const w = (rel, s) => {
    const p = path.join(root, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, s);
  };
  w('index.js', "const VERSION = '" + OLD + "';\nconst BUILD_ID = 'v" + OLD + "';\n");
  w('manifest.json', '{\n  "version": "' + OLD + '",\n  "minimum_client_version": "1.12.0"\n}\n');
  const ledgers = [
    'plans/V29_LEDGER.json', 'tests/reject-code-ledger.json', 'tests/module-registry-ledger.json',
    'tests/ns-consumer-ledger.json', 'tests/dead-export-ledger.json', 'tests/consumer-ledger.json'
  ];
  for (const f of ledgers) {
    w(f, '{\n  "_note": "……本段末次版本词 v' + OLD + '。",\n  "version": "' + OLD + '",\n  "rows": {}\n}\n');
  }
  // 证据台账：顶层 version + **条目级 version**（首见版本，不许动）
  w('tests/evidence-ledger.json',
    '{\n  "version": "' + OLD + '",\n  "files": [\n    {\n      "file": "tests/foo-v2665.js",\n' +
    '      "version": "' + OLD + '",\n      "versionSource": "title"\n    }\n  ]\n}\n');
  // run.js：入口钉版（opts.noPin 时故意缺）
  w('tests/run.js', opts.noPin
    ? '// 夹具：故意没有钉版行\n'
    : "const __wantPin293 = '" + OLD + "';\n");
  // 白名单：单引号数组 + 双引号数组 + 正则交替段
  w('tests/s3-fixture.js',
    "a(['2.660.0', '2." + OLD.split('.')[1] + ".0']);\n" +
    'b(["2.660.0", "' + OLD + '"]);\n' +
    "c(/2\\.(660|" + OLD.split('.')[1] + ")\\.0$/);\n");
  // 引擎自述版本：一个跟得上、一个故意停在更老（后者不许被当成「漏跟位」）
  w('engines/on-track.js', "const VERSION = '" + OLD + "';\n");
  w('engines/behind.js', "const VERSION = '2.653.0';\n");
  return root;
}

function run(root, args) {
  return cp.spawnSync(process.execPath, [TOOL].concat(args, ['--root', root]), {
    encoding: 'utf8', timeout: 120000, cwd: root
  });
}
const rd = (root, rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const rm = root => { try { fs.rmSync(root, { recursive: true, force: true }); } catch {} };

// ══════════ A. 正常路径 ══════════
console.log('\nA. 正常路径');
{
  const root = mkTree();
  const before = rd(root, 'index.js');
  const dry = run(root, ['--to', NEW, '--dry']);
  A(dry.status === 0, 'A1 --dry 退出码 0');
  A(rd(root, 'index.js') === before, 'A2 --dry 一个字节都不写盘');
  A(/VERSION/.test(dry.stdout) && dry.stdout.indexOf(NEW) !== -1, 'A3 --dry 报告里出现目标版本');

  const real = run(root, ['--to', NEW]);
  A(real.status === 0, 'A4 --to 真跑退出码 0', (real.stderr || '').slice(0, 200));
  A(rd(root, 'index.js').indexOf("const VERSION = '" + NEW + "';") !== -1, 'A5 index.js VERSION 跟位');
  A(rd(root, 'index.js').indexOf("const BUILD_ID = 'v" + NEW + "';") !== -1, 'A6 BUILD_ID 跟位且带 v 前缀');
  A(rd(root, 'manifest.json').indexOf('"version": "' + NEW + '"') !== -1, 'A7 manifest 跟位');
  A(rd(root, 'tests/consumer-ledger.json').indexOf('末次版本词 v' + NEW) !== -1,
    'A8 _note 沿革词改成 v' + NEW + '（带 v，否则 readings 静默漏读）');
  A(rd(root, 'tests/consumer-ledger.json').indexOf('末次版本词 ' + OLD) === -1, 'A9 旧沿革词不残留');
  A(rd(root, 'tests/run.js').indexOf("'" + NEW + "'") !== -1, 'A10 run.js 入口钉版跟位');
  A(rd(root, 'engines/on-track.js').indexOf("'" + NEW + "'") !== -1, 'A11 跟得上的引擎自述版本一起走');
  A(rd(root, 'engines/behind.js').indexOf("'2.653.0'") !== -1,
    'A12 停在更老版本的引擎**不被**顺手抬上来（自述版本不是产品版本）');
  const fx = rd(root, 'tests/s3-fixture.js');
  A(fx.indexOf("'2.700.0']") !== -1, 'A13 单引号白名单数组扩格');
  A(fx.indexOf('"2.700.0"]') !== -1, 'A14 双引号白名单数组扩格');
  A(fx.indexOf('|665|700)') !== -1, 'A15 正则交替段扩格');
  rm(root);
}

// ══════════ B. 关键回归：条目级 version 不许动 ══════════
console.log('\nB. 条目级 version（首见版本）必须原样保留');
{
  const root = mkTree();
  const r = run(root, ['--to', NEW]);
  const led = rd(root, 'tests/evidence-ledger.json');
  A(r.status === 0, 'B1 证据台账有两条 version 时仍能跑通（不是「命中 2 处，期望 1」而中止）');
  A(/"version": "2\.700\.0"/.test(led), 'B2 顶层 version 跟位');
  A(/"version": "2\.665\.0"/.test(led),
    'B3 条目级 version（该测试首次出现的版本）**保持 2.665.0** —— 它是历史事实，不是版本载体');
  A(/"versionSource": "title"/.test(led), 'B4 条目结构未被破坏');
  rm(root);
}

// ══════════ C. 负控制 ══════════
console.log('\nC. 负控制（拒绝执行，而不是跳过）');
{
  const root = mkTree({ noPin: true });
  const r = run(root, ['--to', NEW]);
  A(r.status !== 0, 'C1 必改项缺失 ⇒ 非零退出（不是静默跳过）', 'rc=' + r.status);
  A((r.stdout + r.stderr).indexOf('命中 0 处') !== -1 || (r.stdout + r.stderr).indexOf('期望 1') !== -1,
    'C2 输出里点名是哪一项没命中（可定位）');
  rm(root);
}
{
  const root = mkTree();
  const r = run(root, ['--to', '2.7']);
  A(r.status === 2, 'C3 非法版本形态 ⇒ rc=2', 'rc=' + r.status);
  A(rd(root, 'index.js').indexOf(OLD) !== -1, 'C4 非法形态时一个字节都没改');
  rm(root);
}
{
  const root = mkTree();
  const r = run(root, ['--to', OLD]);
  A(r.status === 0 && rd(root, 'index.js').indexOf(OLD) !== -1, 'C5 --to 同版本 ⇒ 无事可做（rc=0）');
  rm(root);
}
{
  const r = run(BASE, []);
  A(r.status === 2, 'C6 无参数 ⇒ 打印用法并 rc=2', 'rc=' + r.status);
}

// ══════════ D. --check 不自己造第二份判据 ══════════
console.log('\nD. --check 复用已有两把锁');
{
  const src = fs.readFileSync(TOOL, 'utf8');
  A(src.indexOf('tools/version-consistency.js') !== -1 && src.indexOf('version-surface-gate-v2185.js') !== -1,
    'D1 --check 调的是 version-consistency + version-surface-gate（不建第二份判据表）');
  const r = run(BASE, ['--check']);
  A(r.status === 0, 'D2 真仓库上 --check 通过（版本面一致）', 'rc=' + r.status + ' ' + (r.stdout || '').slice(-160));
}

console.log('\n通过 ' + pass + ' / 失败 ' + fail);
process.exitCode = fail ? 1 : 0;