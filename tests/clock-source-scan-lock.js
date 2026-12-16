#!/usr/bin/env node
/**
 * WorldAxis tests/clock-source-scan-lock.js — 时间源/随机源「裸调归零」门禁件的锁（v2.665.0 / R364）
 *
 * 锁的是 `tools/clock-source-scan.js`。为什么要锁它：
 *   这件是把 G19/G20 里**可枚举**的那一半搬到能单跑的门禁里（G20 只活在 run.js 那个
 *   「不可单独跑」的大节里 —— 实测 `--only-v-section v2.22.0` 收尾报
 *   `✗ 拒绝收尾：被点名的节不可单独跑`）。搬家时最容易出的两种坏法：
 *     ① 搬错口径 —— 同一份代码，门禁说绿、G20 说红（两处判定漂移比不做更坏）；
 *     ② 读不到数却说通过 —— 扫描面被砍成 0 个文件时，裸调当然也是 0 处。
 *   两种都在下面各有一组判据。
 *
 * 断言分组：
 *   A 夹具树（`--root`）：五分类逐类咬住 + 负控制（注释里的提及不算、守卫兜底分家要红）
 *   B 小树必须报「扫到的文件数不足」而不是「0 处裸调，真棒」
 *   C 真仓库：`--check` rc=0；`--json` 读数齐备；**报出来的行号是源码行号**（真去那一行读）
 *   D `verdict` 是纯函数：喂假读数要能判红，且理由点到具体文件
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const BASE = path.join(__dirname, '..');
const TOOL = path.join(BASE, 'tools/clock-source-scan.js');
const S = require(TOOL);
let pass = 0, fail = 0;
function A(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' —— ' + extra : '')); }
}

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-clockscan-'));
function W(rel, body) {
  const p = path.join(TMP, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, body);
}
W('core/clock.js', 'function raw() { return Date.now(); }\n');
W('core/rand.js', 'var s = (Math.floor(Math.random() * 0xFFFFFFFF) >>> 0) || 1;\n');
W('engines/ok-guard.js',
  'const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };\n');
W('engines/cross-guard.js',
  'const clockNow = function (site) {\n  try { return WA.clock.now(site); } catch (e) { return Date.now(); }\n};\n');
W('engines/bad-guard.js',
  'const f = function () {\n  var x = 1;\n  try { return 1; } catch (e) { return Date.now(); }\n};\n');
W('engines/ternary-ok.js', 'var t = WA.clock ? WA.clock.now("x") : Date.now();\n');
W('engines/probe.js', "var hasDate = typeof Date !== 'undefined' && Date.now;\n");
W('engines/comment-only.js',
  '// 这里以前是 Date.now()，已改走 WA.clock\n/* 以及 Math.random() 也搬走了 */\nvar keep = 1;\n');
W('engines/bare.js', 'var a = Date.now();\n');
W('engines/rand-stray.js', 'var r = Math.random();\n');

console.log('A. 夹具树：五分类 + 负控制');
const R = S.scan(TMP);
const V = S.verdict(R);
A(R.bare.length === 1 && R.bare[0].indexOf('engines/bare.js:1') === 0,
  'A1 裸调 Date.now() 被抓到且点对文件行（实 ' + (R.bare[0] || '无') + '）');
A(R.guard.length === 2 && R.guardBad.length === 1 && R.guardBad[0].indexOf('engines/bad-guard.js:3') === 0,
  'A2 守卫兜底：同行式 + 跨行式都认（2 处）；**分家的那处判红**并点对行（实 ' + R.guardBad.join('、') + '）');
A(R.ternary.length === 1 && R.ternaryBad.length === 0, 'A3 内联三目形如 `WA.clock ? … : Date.now()` 认得出（1 处）');
A(R.probe.length === 1 && R.probeBad.length === 0, 'A4 能力探测（不调用）单独归一类，不算裸调');
A(R.bare.concat(R.guard, R.ternary, R.probe).every(function (x) { return x.indexOf('engines/comment-only.js') !== 0; }),
  'A5 负控制：注释里提到的 Date.now() / Math.random() **一处都不算**（去注释是逐字对齐 G20 的那套）');
A(R.randStray.length === 1 && R.randStray[0].indexOf('engines/rand-stray.js:1') === 0 && R.randAllowed.length === 1,
  'A6 越界 Math.random() 判红（1 处）；core/rand.js 里那 1 处算唯一出口');
A(V.ok === false && V.problems.some(function (p) { return /裸调 Date\.now\(\) 1 处/.test(p); })
  && V.problems.some(function (p) { return /没紧贴/.test(p); }),
  'A7 夹具树必须判不合格，且理由点名「裸调 1 处」「守卫兜底没紧贴」', V.problems.join(' | '));

console.log('\nB. 不算出数来不许说通过');
A(V.problems.some(function (p) { return /只扫到 \d+ 个（< 300）/.test(p); }),
  'B1 只扫到 10 个文件时先报「树不对或扫描面被砍」，不拿「0 处裸调」当清白');
const V0 = S.verdict({ files: 0, raw: [], guard: [], guardBad: [], ternary: [], ternaryBad: [], probe: [], probeBad: [], bare: [], randAllowed: [], randStray: [], decl: 0, totals: {} });
A(V0.ok === false && V0.problems.length >= 3,
  'B2 空读数（0 文件 / 0 出口）判红且理由不止一条（实 ' + V0.problems.length + ' 条）', V0.problems.join(' | '));

console.log('\nC. 真仓库：--check 与 --json 的读数');
const chk = cp.spawnSync(process.execPath, [TOOL, '--check'], { cwd: BASE, encoding: 'utf8', timeout: 120000 });
A(chk.status === 0, 'C1 真仓库 `--check` rc=0（rc=' + chk.status + '）',
  ((chk.stdout || '') + (chk.stderr || '')).split('\n').slice(-6).join(' ⏎ '));
const js = cp.spawnSync(process.execPath, [TOOL, '--json', '--check'], { cwd: BASE, encoding: 'utf8', timeout: 120000 });
let J = null;
try { J = JSON.parse((js.stdout || '').trim()); } catch (e) { J = null; }
A(!!J && js.status === 0 && J.ok === true, 'C2 `--json --check` 可解析且 ok=true（给门禁与别的工具用的口径）');
A(!!J && J.totals.bare === 0 && J.bare.length === 0,
  'C3 产品面裸调 Date.now() 归零（bare=' + (J ? J.totals.bare : '?') + '）');
A(!!J && J.raw.length === 1 && J.raw[0].indexOf('core/clock.js:') === 0,
  'C4 全库唯一墙钟读取点在 core/clock.js 的 raw()（实 ' + (J ? J.raw.join('、') : '?') + '）');
A(!!J && J.randAllowed.length === 1 && J.randAllowed[0].indexOf('core/rand.js:') === 0 && J.randStray.length === 0,
  'C5 随机源唯一出口在 core/rand.js（实 ' + (J ? J.randAllowed.join('、') : '?') + '），越界 0');
A(!!J && J.guardBad.length === 0 && J.ternaryBad.length === 0 && J.probeBad.length === 0,
  'C6 守卫兜底 / 内联三目 / 能力探测三类**全部可解释**（未紧贴 0 · 异常 0 · 越界 0）');
A(!!J && J.files > 300 && J.decl > 0 && J.guard.length > 0,
  'C7 扫描面是真的（' + (J ? J.files : '?') + ' 个产品文件 · 守卫声明 ' + (J ? J.decl : '?')
  + ' · fallback ' + (J ? J.guard.length : '?') + '）——不是空树上的假绿');
// totals.now 的口径是「Date.now() 被**调用**的次数」：raw + guard + guardBad + ternary + ternaryBad + bare。
//   能力探测（probe）不调用它，所以**不算在调用数里**——一个数只能有一种含义（首版这条判据把 probe 也算进去，
//   于是自己和自己对不上：失败的理由是「两份数不同」，而不是「产品有问题」）。
A(!!J && J.totals.now === J.raw.length + J.guard.length + J.guardBad.length + J.ternary.length + J.ternaryBad.length + J.bare.length,
  'C8 totals.now 与「调用类」四格自洽（raw+guard+ternary+bare，探测不计入调用数）');
// 行号必须是源码行号：门禁点名点错行比不点名更浪费人（首版整段删块注释，core/rand.js 报成 90 行）
function lineAt(rel, at) {
  const ln = Number(String(at).split(':').pop());
  const src = fs.readFileSync(path.join(BASE, rel), 'utf8').split('\n');
  return src[ln - 1] || '';
}
const rawLine = J && J.raw[0] ? lineAt('core/clock.js', J.raw[0]) : '';
const rndLine = J && J.randAllowed[0] ? lineAt('core/rand.js', J.randAllowed[0]) : '';
A(/function raw\(\) \{ return Date\.now\(\); \}/.test(rawLine) && /Math\.random\(\)/.test(rndLine),
  'C9 报出来的行号是**源码行号**（core/clock.js 那一行是 raw()、core/rand.js 那一行含 Math.random()）',
  JSON.stringify(rawLine.slice(0, 80)) + ' / ' + JSON.stringify(rndLine.slice(0, 80)));

console.log('\nD. verdict 是纯函数（喂假读数判红）');
const good = { files: 400, raw: ['core/clock.js:80'], guard: ['a:1'], guardBad: [], ternary: [], ternaryBad: [], probe: [], probeBad: [], bare: [], randAllowed: ['core/rand.js:186'], randStray: [], decl: 1, totals: {} };
A(S.verdict(good).ok === true, 'D1 干净的假读数判绿（负控制的反面：别把判据写成恒红）');
const bad1 = Object.assign({}, good, { bare: ['engines/x.js:7 | var t = Date.now();'] });
A(S.verdict(bad1).ok === false && S.verdict(bad1).problems.join(' ').indexOf('engines/x.js:7') >= 0,
  'D2 塞一处裸调 ⇒ 判红且理由点到 engines/x.js:7');
const bad2 = Object.assign({}, good, { randStray: ['engines/y.js:3'] });
A(S.verdict(bad2).ok === false && S.verdict(bad2).problems.join(' ').indexOf('engines/y.js:3') >= 0,
  'D3 塞一处越界 Math.random() ⇒ 判红且点名');
const bad3 = Object.assign({}, good, { raw: ['core/clock.js:80', 'engines/z.js:9'] });
A(S.verdict(bad3).ok === false, 'D4 墙钟出口变成两处 ⇒ 判红（唯一出口被复制就不叫唯一）');

try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) {}
console.log('\nCLOCK-SOURCE-SCAN-LOCK: ' + (fail ? 'FAIL ' + fail + '/' + (pass + fail) : 'pass (' + pass + ')'));
process.exitCode = fail ? 1 : 0;