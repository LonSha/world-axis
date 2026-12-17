#!/usr/bin/env node
// WorldAxis tools/reg-single.js (v2.667.0) — EXV43-16 红段单跑命令
//
// 治什么：本仓的规矩写了「红时必须给单跑命令」，但那条规矩一直靠人记 ——
//   现场三趟回归红过四五段，每次都得人肉翻节名、拼 `--only-v-section`。
//   本工具从 completed-sections.jsonl 里把**红段**逐个翻成可直接粘贴的命令。
//
// 口径：
//   ① 只认 `fail > 0` 的段；全绿时如实说「没有红段」（不假装什么都没查）；
//   ② 命令用 `tools/isolated-run.js --only-v-section '<段名>'`（经过隔离器，不落主树）；
//   ③ 段名里有单引号/空白时用双引号包，且提示「名字照抄日志」。
//
// 用法：node tools/reg-single.js <task-dir> [--json]
'use strict';
const fs = require('fs');
const path = require('path');
const dir = process.argv[2];
if (!dir) { console.error('用法: node tools/reg-single.js <task-dir>'); process.exit(64); }
const f = path.join(dir, 'completed-sections.jsonl');
if (!fs.existsSync(f)) { console.error('没有 completed-sections.jsonl：' + dir); process.exit(4); }
const rows = fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(function (l) {
  try { return JSON.parse(l); } catch (e) { return null; }
}).filter(Boolean);
const reds = rows.filter(function (r) { return r.fail > 0; });
const cmds = reds.map(function (r) {
  const q = /['"]/.test(r.name) ? null : (/\s/.test(r.name) ? '"' + r.name + '"' : "'" + r.name + "'");
  return { name: r.name, ordinal: r.ordinal, fail: r.fail, pass: r.pass, command: "node tools/isolated-run.js --only-v-section " + (q || "'" + r.name.replace(/'/g, "'\\''") + "'") };
});
if (process.argv.indexOf('--json') >= 0) { console.log(JSON.stringify({ reds: cmds.length, cmds: cmds }, null, 1)); process.exit(0); }
console.log('■ 红段单跑命令（EXV43-16）· ' + dir);
if (!cmds.length) { console.log('  没有红段（' + rows.length + ' 段全绿）。'); process.exit(0); }
cmds.forEach(function (c) { console.log('  #' + c.ordinal + ' ' + c.name + '（失败 ' + c.fail + ' / 通过 ' + c.pass + '）'); console.log('    ' + c.command); });