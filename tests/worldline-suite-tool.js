#!/usr/bin/env node
/**
 * WorldAxis tests/worldline-suite-tool.js — 世界线/平行世界套件（`tools/worldline-suite.js`）的锁
 * （v2.665.0+1 / R355）
 *
 * ── 为什么要锁一个「跑测试的工具」────────────────────────────────────
 * 因为它自己的第一版就把读数搞错了两次，而两次都**看起来像正常**：
 *   ① 只认半角括号 `pass (50)` ⇒ 8 条锁被判「没说话」，其实全绿；
 *   ② 复用带 `/g` 的正则去取捕获组 ⇒ `match` 返回整串、没有分组，读到 `pass: NaN`。
 * 一个报读数的工具报错了数，比测试本身红更危险：**它会让红的看起来绿、绿的看起来红**。
 *
 * ── 断言分组 ─────────────────────────────────────────────────────
 *  A 汇总解析：本仓七种汇总形态逐一咬住；拿不到汇总必须是 `null`（不是 0，也不是 NaN）
 *  B 名单：9 条、去重、文件真实存在（名单是唯一真源，写错路径当场红）
 *  C 端到端：真跑一次套件，必须 rc=0 且汇总行是「9 / 9」
 */
'use strict';

const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const BASE = path.join(__dirname, '..');
const TOOL = path.join(BASE, 'tools/worldline-suite.js');
const S = require(TOOL);

let pass = 0, fail = 0;
function A(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra ? ' —— ' + extra : '')); }
}
const eq = (x, p, f) => !!(x && x.pass === p && x.fail === f);

// ══════════ A. 汇总解析 ══════════
console.log('\nA. 七种汇总形态（少一种就可能把绿的读成红的）');
A(eq(S.parseSummary('通过 49 / 失败 0'), 49, 0), 'A1 `通过 49 / 失败 0`');
A(eq(S.parseSummary('PARALLEL-V2640: pass（50 项）'), 50, 0), 'A2 `X: pass（50 项）`（全角括号）');
A(eq(S.parseSummary('V38-EX18: pass 43 / 43'), 43, 0), 'A3 `X: pass 43 / 43`（第二格是总数，不是失败数）');
A(eq(S.parseSummary('s3: pass=26 fail=0'), 26, 0), 'A4 `pass=26 fail=0`');
A(eq(S.parseSummary('exp35: 41 项断言全部通过（含真源码负控制）'), 41, 0), 'A5 `41 项断言全部通过`（只有一组数）');
A(eq(S.parseSummary('N8 s3-b3-n8-v2224 344 / 失败 0'), 344, 0), 'A6 `344 / 失败 0`（不带「通过」二字）');
A(eq(S.parseSummary('X: pass 49 / fail 0'), 49, 0), 'A7 `X: pass 49 / fail 0`');

// 负控制：说不清就是说不清 —— 不许返回 0（那会把「没说话」读成「零失败」）
A(S.parseSummary('一切正常') === null && S.parseSummary('') === null,
  'A8 没有汇总 ⇒ 返回 null（「没说话」不许读成「零失败」）');
A(S.parseSummary('pass（50 项）') && !isNaN(S.parseSummary('pass（50 项）').pass),
  'A9 解析结果不许是 NaN（NaN 比 null 更坏：它看起来像读数）');

// ══════════ B. 名单 ══════════
console.log('\nB. 名单（唯一真源）');
const L = S.LOCKS;
A(Array.isArray(L) && L.length === 10, 'B1 名单 10 条（实 ' + (L && L.length) + '）');
A(new Set(L.map(function (x) { return x.file; })).size === L.length, 'B2 名单无重复');
const missing = L.filter(function (x) { return !fs.existsSync(path.join(BASE, x.file)); });
A(missing.length === 0, 'B3 名单里的文件全部真实存在（缺 ' + missing.length + '）', missing.map(function (x) { return x.file; }).join(', '));
A(L.every(function (x) { return /^tests\/[\w.-]+\.js$/.test(x.file) && String(x.why || '').length > 6; }),
  'B4 每条都带路径形态与「守哪一面」的说明');

// ══════════ C. 端到端 ══════════
console.log('\nC. 端到端：真跑一次（并发 3）');
const r = cp.spawnSync(process.execPath, [TOOL, '--jobs', '3'], { cwd: BASE, encoding: 'utf8', timeout: 300000 });
const out = (r.stdout || '') + (r.stderr || '');
A(r.status === 0, 'C1 套件退出码 0（rc=' + r.status + '）', out.split('\n').slice(-6).join(' ⏎ '));
A(/套件合计：10 \/ 10/.test(out), 'C2 汇总行是「10 / 10 条锁通过」');
A(/判据\s+(\d+)\s*项/.test(out) && Number(out.match(/判据\s+(\d+)\s*项/)[1]) > 600,
  'C3 判据总数 > 600（实 ' + (out.match(/判据\s+(\d+)\s*项/) || [])[1] + '）—— 防「9 条都跑了但每条只跑一项」');
A(/世界线\/平行世界面全绿/.test(out), 'C4 末行给出结论（全绿 / 不干净），不是只有明细');

console.log('\nWORLDLINE-SUITE-TOOL: ' + (fail ? 'FAIL ' + fail + '/' + (pass + fail) : 'pass (' + pass + ')'));
process.exitCode = fail ? 1 : 0;