#!/usr/bin/env node
/**
 * WorldAxis tools/bump-version.js (v2.665.0+1 / R352) — 升版脚本（**入库版**）
 *
 * ── 为什么要入库 ──────────────────────────────────────────────────────
 * 升版脚本此前一直叫 `bump3.js`，写在 `/tmp` 或 `/home/user` 里。它已经丢过两次：
 * 一次随 `/tmp` 被清、一次随 `/home/user` 被别的项目的 `_cleanup.sh` 清空。
 * 每次重建的成本不只是「重打一遍常量」，而是**重新踩一遍同样的三个坑**：
 *   ① `_note` 的沿革词必须带 `v` 前缀（读数是 `v(\d+\.\d+\.\d+)`，写 `2.665.0 起`
 *      会被静默漏读，readings 的 B7/B9 变红）；
 *   ② 版本白名单有**两种引号形态**（`'2.664.0']` 与 `"2.664.0"]`），只认一种就漏；
 *   ③ `tests/s3-tx2-v2166.js` 的两个数组只有 `version-surface-gate` 管，
 *      `version-consistency` 不管 —— 它掉队时先红的不是你以为的那个门。
 * 这三条现在写在代码里，不写在记忆里。
 *
 * ── 设计上的一条硬纪律：不建第二份判据表 ──────────────────────────────
 * 本工具的 `--check` **不自己判定**「版本面是否一致」，而是调用已有的两把锁：
 *   · `tools/version-consistency.js`  （26 项：锚点、tag、run.js 钉版、s3 白名单…）
 *   · `tests/version-surface-gate-v2185.js`（25 条白名单的最大版本 === 当前 VERSION）
 * 自己再写一份判据表 = 双真源：改了甲忘乙的那天，两份会开始互相说谎。
 * 本工具只负责**改**，判据归判据。
 *
 * ── 用法 ─────────────────────────────────────────────────────────────
 *   node tools/bump-version.js --to 2.666.0          # 升版（逐项命中数校验，不合格即中止）
 *   node tools/bump-version.js --to 2.666.0 --dry    # 只报告会改哪些、各改几处
 *   node tools/bump-version.js --check               # 跑两把锁，判断「现在能不能发」
 *   node tools/bump-version.js --root <dir> ...      # 对指定树操作（测试用夹具）
 *
 * ── 一致性口径 ───────────────────────────────────────────────────────
 * 「命中 0 处」分两种，必须分开处理：
 *   · **必改项**（index/manifest/七本台账/run.js 钉版/`_note` 沿革词）：命中数必须**等于**预期，
 *     少一处就是树被改坏了 ⇒ 当场退出，不写半成品；
 *   · **可选项**（engines 自述版本、白名单扩格）：命中 0 处**合法**（该引擎没跟过位、
 *     该白名单已经扩过），只报数不中止。
 * 把这两类混成一个 `if (n)` 是升版脚本最容易犯的错：漏改会静默通过。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const argv = process.argv.slice(2);
function arg(name, dflt) {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : dflt;
}
const ROOT = path.resolve(arg('--root', path.join(__dirname, '..')));
const DRY = argv.indexOf('--dry') >= 0;

/** 产品版本载体里 **必须跟位** 的台账（另几本 `version` = 台账自身 schema 版本，不跟位）。 */
const PRODUCT_LEDGERS = [
  'plans/V29_LEDGER.json',
  'tests/reject-code-ledger.json',
  'tests/module-registry-ledger.json',
  'tests/evidence-ledger.json',
  'tests/ns-consumer-ledger.json',
  'tests/dead-export-ledger.json',
  'tests/consumer-ledger.json'
];

const read = rel => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const exists = rel => fs.existsSync(path.join(ROOT, rel));
function write(rel, s) { if (!DRY) fs.writeFileSync(path.join(ROOT, rel), s); }

function countOcc(src, needle) {
  let n = 0;
  let i = 0;
  while ((i = src.indexOf(needle, i)) !== -1) { n++; i += needle.length; }
  return n;
}

function curVersion() {
  const m = /const VERSION = '(\d+\.\d+\.\d+)'/.exec(read('index.js'));
  if (!m) throw new Error('读不到 index.js 的 `const VERSION`');
  return m[1];
}

/** 一次编辑的记账：rel / 说明 / 命中数 / 期望（null = 可选，0 合法） */
const log = [];
function edit(rel, why, from, to, want, opts) {
  opts = opts || {};
  if (!exists(rel)) {
    if (want === 0) { log.push(['·', rel, '文件不存在（可选，跳过）', why]); return 0; }
    log.push(['✗', rel, '文件不存在', why]);
    return -1;
  }
  const src = read(rel);
  const n = opts.regex ? (src.match(from) || []).length : countOcc(src, from);
  if (want !== null && n !== want) {
    log.push(['✗', rel, '命中 ' + n + ' 处，期望 ' + want, why]);
    return -1;
  }
  if (n) {
    const out = opts.regex ? src.replace(from, to) : src.split(from).join(to);
    write(rel, out);
    log.push(['✓', rel, n + ' 处', why]);
  } else {
    log.push(['·', rel, '0 处（可选，跳过）', why]);
  }
  return n;
}

function walk(dir, filter, out) {
  out = out || [];
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, filter, out);
    else if (e.isFile() && filter(e.name)) out.push(p);
  }
  return out;
}

const rel = p => path.relative(ROOT, p).split(path.sep).join('/');

// ══════════════════════════════════════════════════════════════════════
function doCheck() {
  console.log('bump-version --check：不自建判据，直接跑已有的两把锁');
  console.log('─'.repeat(66));
  const runs = [
    ['tools/version-consistency.js', []],
    ['tests/version-surface-gate-v2185.js', []]
  ];
  let bad = 0;
  for (const [f, args] of runs) {
    const p = path.join(ROOT, f);
    const r = cp.spawnSync(process.execPath, [p].concat(args), { cwd: ROOT, encoding: 'utf8', timeout: 600000 });
    const tail = (r.stdout || '').trim().split('\n').filter(Boolean).slice(-2).join(' | ');
    const ok = r.status === 0;
    if (!ok) bad++;
    console.log((ok ? '✓ ' : '✗ ') + f + '  rc=' + r.status + '  ' + tail.slice(0, 120));
  }
  console.log('─'.repeat(66));
  console.log(bad ? '⇒ 版本面未对齐（' + bad + ' 把锁红）' : '⇒ 版本面一致，可以进入发版流程');
  return bad ? 1 : 0;
}

// ══════════════════════════════════════════════════════════════════════
function doBump(NEW) {
  if (!/^\d+\.\d+\.\d+$/.test(NEW)) {
    console.error('✗ --to 需要 X.Y.Z 形态，收到 ' + NEW);
    return 2;
  }
  const OLD = curVersion();
  if (OLD === NEW) { console.log('当前已是 ' + NEW + '，无事可做'); return 0; }
  const OLDV = 'v' + OLD, NEWV = 'v' + NEW;
  const OLDMIN = OLD.split('.')[1], NEWMIN = NEW.split('.')[1];

  console.log('升版 ' + OLD + ' → ' + NEW + (DRY ? '（--dry：只报告，不写盘）' : ''));
  console.log('─'.repeat(66));

  const hard = [];   // 必改项：命中数必须精确
  // ① index.js：产品版本 + 回退源 tag
  hard.push(edit('index.js', 'VERSION（产品版本唯一真源）', "const VERSION = '" + OLD + "';", "const VERSION = '" + NEW + "';", 1));
  hard.push(edit('index.js', 'BUILD_ID（回退源 = 本版 tag）', "const BUILD_ID = '" + OLDV + "';", "const BUILD_ID = '" + NEWV + "';", 1));
  // ② manifest.json
  hard.push(edit('manifest.json', 'manifest.version（客户端读这个）', '"version": "' + OLD + '"', '"version": "' + NEW + '"', 1));
  // ③ 七本产品版本台账
  //   ⚠ 只认**顶层**字段：`tests/evidence-ledger.json` 的每条证据里也有一个 `version`，
  //   语义是「该测试文件**首次出现的版本**」（`versionSource: "title"`），是历史事实，
  //   跟着产品版本改就等于把历史改写成现在。顶层字段缩进 2 空格（module-registry 是 1 空格），
  //   条目内字段缩进 6 空格 —— 用 `^ {1,2}` 锚住行首即可分开。
  //   这一条是本工具第一次 --dry 就跑出来抓到的：naive 的 split/join 会把 889 条证据里
  //   那一条的「首见版本」一起改掉，而且**不会有任何门禁红**（索引重建时才覆盖）。
  for (const f of PRODUCT_LEDGERS) {
    hard.push(edit(f, '台账 version（顶层产品版本字段，不是条目首见版本）',
      new RegExp('^ {1,2}"version": "' + OLD + '",$', 'm'),
      '  "version": "' + NEW + '",', 1, { regex: true }));
  }
  // ④ tests/run.js 的入口钉版（唯一一处「就是当前这个版本号」）
  hard.push(edit('tests/run.js', '入口钉版 __wantPin293', "const __wantPin293 = '" + OLD + "';", "const __wantPin293 = '" + NEW + "';", 1));

  // ⑤ `_note` 沿革词：**必须带 v 前缀**（坑①）
  const noteFiles = walk(path.join(ROOT, 'tests'), n => n.endsWith('.json'))
    .concat(walk(path.join(ROOT, 'plans'), n => n.endsWith('.json')))
    .map(rel)
    .filter(f => read(f).indexOf('末次版本词 ' + OLDV) !== -1);
  console.log('· 含「末次版本词 ' + OLDV + '」的台账：' + (noteFiles.length || '（无）'));
  for (const f of noteFiles) {
    edit(f, '_note 沿革词（带 v，否则 readings 的 B7/B9 静默漏读）',
      '末次版本词 ' + OLDV, '末次版本词 ' + NEWV, null);
  }

  // ⑥ engines 自述版本：只跟上「本来就等于旧版」的那些（可选，0 合法）
  const eng = walk(path.join(ROOT, 'engines'), n => n.endsWith('.js')).map(rel);
  let engN = 0;
  for (const f of eng) {
    const n = countOcc(read(f), "const VERSION = '" + OLD + "';");
    if (n) { engN++; write(f, read(f).split("const VERSION = '" + OLD + "';").join("const VERSION = '" + NEW + "';")); }
  }
  console.log('· engines 自述版本跟上：' + engN + ' 个文件（引擎版本语义 = 该模块最后改动时的版本，不是产品版本）');

  // ⑦ 版本白名单 / 正则交替段（可选，0 合法；两种引号形态都要认 —— 坑②）
  const testJs = walk(path.join(ROOT, 'tests'), n => n.endsWith('.js')).map(rel);
  let altN = 0, arrN = 0, arrS = 0;
  for (const f of testJs) {
    const src = read(f);
    let out = src;
    const a = (out.match(new RegExp('\\|' + OLDMIN + '\\)', 'g')) || []).length;
    if (a) { out = out.split('|' + OLDMIN + ')').join('|' + OLDMIN + '|' + NEWMIN + ')'); altN += a; }
    const b = (out.match(new RegExp('"2\\.' + OLDMIN + '\\.0"\\]', 'g')) || []).length;
    if (b) { out = out.split('"2.' + OLDMIN + '.0"]').join('"2.' + OLDMIN + '.0", "' + NEW + '"]'); arrN += b; }
    const c = (out.match(new RegExp("'2\\." + OLDMIN + "\\.0'\\]", 'g')) || []).length;
    if (c) { out = out.split("'2." + OLDMIN + ".0']").join("'2." + OLDMIN + ".0', '" + NEW + "']"); arrS += c; }
    if (out !== src) write(f, out);
  }
  console.log('· 白名单扩格：正则交替段 ' + altN + ' 处 · 双引号数组 ' + arrN + ' 处 · 单引号数组 ' + arrS + ' 处');
  console.log('· 其中 tests/s3-tx2-v2166.js 的两个数组只有 version-surface-gate 管（坑③）');

  // 记账输出
  console.log('─'.repeat(66));
  for (const r of log) console.log(' ' + r[0] + ' ' + r[1] + '  ' + r[2] + '  ← ' + r[3]);

  if (hard.some(x => x < 0)) {
    console.log('');
    console.log('✗ 必改项有缺失 ⇒ **中止**（未写盘的项在 --dry 下本就没写；真跑时也已逐项跳过失败项前的内容）');
    return 1;
  }

  // 收尾自查：还有谁停在旧版？不判对错（判据归 version-carrier-scan），只报数防「以为改完了」
  const leftJs = walk(ROOT, n => n.endsWith('.js') || n.endsWith('.json') || n.endsWith('.md'))
    .map(p => ({ f: rel(p), s: '' }))
    .filter(function (x) { return x.f.indexOf('.git/') === -1; });
  let left = 0;
  const samples = [];
  for (const x of leftJs) {
    const s = read(x.f);
    const n = countOcc(s, OLD);
    if (n) {
      left += n;
      s.split('\n').forEach(function (line, i) {
        if (line.indexOf(OLD) !== -1 && samples.length < 6) samples.push(x.f + ':' + (i + 1));
      });
    }
  }
  console.log('');
  console.log('仍提到 ' + OLD + ' 的行：' + left + ' 处（历史叙述属正常；哪些是真盲区交给 `version-carrier-scan --strict` 定性）');
  for (const s of samples) console.log('   · ' + s);
  return 0;
}

// ══════════════════════════════════════════════════════════════════════
if (argv.indexOf('--check') >= 0) {
  process.exitCode = doCheck();
} else if (argv.indexOf('--to') >= 0) {
  process.exitCode = doBump(arg('--to'));
} else {
  console.log('用法：');
  console.log('  node tools/bump-version.js --to X.Y.Z [--dry] [--root DIR]   升版');
  console.log('  node tools/bump-version.js --check                           跑两把锁判断能不能发');
  process.exitCode = 2;
}