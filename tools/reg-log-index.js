#!/usr/bin/env node
// WorldAxis tools/reg-log-index.js (v2.667.0) — EXV43-15 回归日志分段落盘 + 索引
//
// 治什么：一趟全量回归的 run.log 是 15MB 单文件（现场实测 251633 行）—— 只能 `tail`。
//   想查「第 180 段那次红说了什么」得先知道第 180 段在第几行，而没有任何索引。
//   本工具按 run.js 的节头行（`\n■ <节名>`）把日志切成一段一文件，落成
//   `<task>/sections/NNN-<slug>.txt` + `<task>/sections/index.json`（含行号区间与字节数）。
//
// 口径：
//   ① **只切不改**：原 run.log 逐字不动；
//   ② 切点只认节头（`^■ `），别的一律留在所属段里；
//   ③ 幂等：再跑一遍覆盖 sections/，索引行号与现场同源。
//
// 用法：node tools/reg-log-index.js <task-dir> [--json]
'use strict';
const fs = require('fs');
const path = require('path');
const dir = process.argv[2];
if (!dir) { console.error('用法: node tools/reg-log-index.js <task-dir>'); process.exit(64); }
const logPath = path.join(dir, 'run.log');
if (!fs.existsSync(logPath)) { console.error('没有 run.log：' + dir); process.exit(4); }
const lines = fs.readFileSync(logPath, 'utf8').split('\n');
const cuts = [];
for (let i = 0; i < lines.length; i++) {
  if (lines[i].indexOf('■ ') === 0) cuts.push({ at: i, name: lines[i].replace(/^■\s*/, '').slice(0, 120) });
}
const outDir = path.join(dir, 'sections');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
const idx = [];
for (let k = 0; k < cuts.length; k++) {
  const from = cuts[k].at;
  const to = k + 1 < cuts.length ? cuts[k + 1].at : lines.length;
  const body = lines.slice(from, to).join('\n');
  const slug = String(k + 1).padStart(4, '0') + '-' + cuts[k].name.replace(/[^\w\u4e00-\u9fa5.-]+/g, '_').slice(0, 60);
  const file = path.join(outDir, slug + '.txt');
  fs.writeFileSync(file, body);
  idx.push({ ordinal: k + 1, name: cuts[k].name, fromLine: from + 1, toLine: to, bytes: Buffer.byteLength(body), file: path.basename(file) });
}
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify({ log: logPath, lines: lines.length, sections: idx.length, rows: idx }, null, 1) + '\n');
if (process.argv.indexOf('--json') >= 0) { console.log(JSON.stringify({ sections: idx.length, lines: lines.length, dir: outDir }, null, 1)); process.exit(0); }
console.log('■ 回归日志分段（EXV43-15）· ' + logPath);
console.log('  共 ' + lines.length + ' 行 → ' + idx.length + ' 段 · 落盘 ' + outDir);
console.log('  索引：' + path.join(outDir, 'index.json'));