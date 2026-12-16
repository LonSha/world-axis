#!/usr/bin/env node
/**
 * WorldAxis tests/host-listener-leak-v2665.js — 宿主监听表泄漏锁（v2.665.0 / R365）
 *
 * ── 它守的是哪一条（现场读数，不是估算）────────────────────────────
 *   `fresh()` 每建一代模块，都会往**两张模块级长活表**里挂回调：
 *     · `eventHandlers`（`SillyTavern.getContext().eventSource.on`）：每代 5 条
 *     · `__winHandlers`（`window.addEventListener`）：每代 1 条 `storage`
 *   回调挂在表上 ⇒ 闭包 ⇒ 它那一代的 vm Context ⇒ **一整代模块对象与脚本**。
 *   实测（`--expose-gc`、连续 fresh 24 轮、取后半段斜率）：
 *     都不清 **0.494 MB/iter** · 只清 eventHandlers 0.149 · 只清 __winHandlers 0.345 · 两张都清 **0.000**。
 *   ⇒ 这条泄漏的持有者**就是这两张表**（清完斜率为 0），R356 当年只截到 eventHandlers 那一段，
 *     所以才会有「截断后 8.9 → 8.6，仍不够」的读数。
 *
 * ── 为什么锁里要跑子进程 ─────────────────────────────────────────
 *   斜率要 `--expose-gc` 才量得准，而本仓测试是 CommonJS、父进程未必带 gc。
 *   于是把量测放进**子进程**（`node --expose-gc <临时探针>`），父进程只读它打印的那一行。
 *
 * ── 三条口径 ────────────────────────────────────────────────────
 *   ① 修好之后斜率必须掉到 0.12 MB/iter 以下（实测 0.001）；
 *   ② **负控制**：把 `resetHostListeners` 换成空函数（复刻修之前的行为）后，斜率必须回到 0.3 以上
 *      ——否则「这条判据能抓到回归」这句话是空的（量不出来却说清白，比红更坏）；
 *   ③ 清表不等于把表清成 0：新一代自己的回调必须在（每代 5 条 eventHandlers + 1 条 storage）。
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function A(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' —— ' + extra : '')); }
}

// ── A. 清空口存在，且**原地**清（不是换一张新表）──
console.log('A. `resetHostListeners`：存在、就地清空、两张表都覆盖');
const mock = require('./mock.js');
A(typeof mock.resetHostListeners === 'function',
  'A1 `tests/mock.js` 导出 `resetHostListeners()`（清表的单一出口）');
const evArr = mock.eventHandlers['probe'] = [];
evArr.push(function () { return 1; });
const winArr = global.__winHandlers['probe'] = [];
winArr.push(function () { return 2; });
mock.resetHostListeners();
A(evArr.length === 0 && mock.eventHandlers['probe'] === evArr,
  'A2 `eventHandlers` 被**原地**清空（数组对象不变，长度归零）——换新对象会让持有老数组的代码看不见这次清理');
A(winArr.length === 0 && global.__winHandlers['probe'] === winArr,
  'A3 `__winHandlers`（window 事件表）同样被原地清空');

// ── B. fresh() 真的调了它：两代之后监听表仍只是「一代的量」──
console.log('\nB. fresh() 连着建两代，监听表不许翻倍');
const gate = require('./ui-gate-sync.js');
function countAll(tbl) {
  const t = tbl || {};
  let n = 0;
  Object.keys(t).forEach(function (k) { n += (t[k] || []).length; });
  return n;
}
gate.fresh({});
const ev1 = countAll(mock.eventHandlers), win1 = countAll(global.__winHandlers);
gate.fresh({});
const ev2 = countAll(mock.eventHandlers), win2 = countAll(global.__winHandlers);
A(ev1 >= 5 && ev2 === ev1,
  'B1 第二代之后 `eventHandlers` 条数不变（' + ev1 + ' → ' + ev2 + '）——不清的话这正是「每代 +5」的入口');
A(win1 >= 1 && win2 === win1,
  'B2 第二代之后 `__winHandlers` 条数不变（' + win1 + ' → ' + win2 + '）');
A(ev2 > 0 && win2 > 0,
  'B3 但**不是清成 0**：新一代自己的回调必须在（eventHandlers ' + ev2 + ' · window ' + win2 + '）');

// ── C. 斜率：子进程里量（需要 --expose-gc）──
console.log('\nC. 斜率：修好之后 ≈ 0，且负控制能抓出「没修」的形态');
const PROBE = path.join(os.tmpdir(), 'wa-leak-probe-' + process.pid + '.js');
fs.writeFileSync(PROBE, [
  "'use strict';",
  "const B = " + JSON.stringify(BASE) + ";",
  "require(B + '/tests/mock.js');",
  "const MODE = process.argv[2];",
  "if (MODE === 'buggy') { const m = require(B + '/tests/mock.js'); m.resetHostListeners = function () {}; }",
  "const gate = require(B + '/tests/ui-gate-sync.js');",
  "const N = Number(process.argv[3] || 16);",
  "function mb() { global.gc(); global.gc(); return process.memoryUsage().heapUsed / 1048576; }",
  "const rows = [];",
  "for (let i = 0; i < N; i++) { gate.fresh({}); rows.push(mb()); }",
  "const seg = [];",
  "for (let i = 1; i < rows.length; i++) seg.push(rows[i] - rows[i - 1]);",
  "const half = seg.slice(Math.floor(seg.length / 2));",
  "const slope = half.reduce(function (a, b) { return a + b; }, 0) / half.length;",
  "console.log('SLOPE ' + slope.toFixed(4) + ' first ' + rows[0].toFixed(1) + ' last ' + rows[rows.length - 1].toFixed(1));"
].join('\n'));
function slope(mode) {
  const r = cp.spawnSync(process.execPath, ['--expose-gc', '--max-old-space-size=3072', PROBE, mode, '16'],
    { cwd: BASE, encoding: 'utf8', timeout: 300000 });
  const out = (r.stdout || '') + (r.stderr || '');
  const m = /SLOPE (-?\d+\.\d+) first ([\d.]+) last ([\d.]+)/.exec(out);
  return m ? { slope: Number(m[1]), first: Number(m[2]), last: Number(m[3]), rc: r.status } : { slope: NaN, rc: r.status, out: out.slice(-300) };
}
const fixed = slope('fixed');
A(fixed.rc === 0 && isFinite(fixed.slope) && fixed.slope < 0.12,
  'C1 修好后斜率 ' + (isFinite(fixed.slope) ? fixed.slope.toFixed(4) : '?') + ' MB/iter（< 0.12；修之前实测 0.494）',
  fixed.out || '');
const buggy = slope('buggy');
A(buggy.rc === 0 && isFinite(buggy.slope) && buggy.slope > 0.3,
  'C2 负控制：把 `resetHostListeners` 换成空函数（复刻修之前）⇒ 斜率 ' + (isFinite(buggy.slope) ? buggy.slope.toFixed(4) : '?')
  + ' MB/iter（> 0.3）——证明这条判据**量得出回归**，不是恒绿',
  buggy.out || '');
A(isFinite(fixed.slope) && isFinite(buggy.slope) && fixed.slope * 3 < buggy.slope,
  'C3 修好与没修差在三倍以上（' + (isFinite(fixed.slope) ? fixed.slope.toFixed(4) : '?') + ' vs '
  + (isFinite(buggy.slope) ? buggy.slope.toFixed(4) : '?') + '）——差值才是「这一条修了」的证据');

try { fs.unlinkSync(PROBE); } catch (e) {}
console.log('\nHOST-LISTENER-LEAK-V2665: ' + (fail ? 'FAIL ' + fail + '/' + (pass + fail) : 'pass (' + pass + ')'));
process.exitCode = fail ? 1 : 0;