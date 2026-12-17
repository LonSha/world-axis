#!/usr/bin/env node
// WorldAxis tools/readings-heal.js (v2.667.0) — EXV43-03 恒等式闸门下的回填
//
// 治什么：跟位税里最贵的不是「改数字」，是**把真缺陷当成数字旧了抹平** —— 那个动作没有痕迹。
//   既有 `tools/sync-hardcoded.js` 回填的是「清册面」那一族（`r2106.<字段> === N`），
//   它的一致性判据是「多处同值」，**不是**「两边算得上」。所以它放行不了也拦不住
//   「账本字段漂了」这种红。本工具只做一件事：**先过恒等式闸门，再改字面**。
//
// 三条纪律：
//   ① 闸门不过一律拒绝（rc=2），并打印不成立的恒等式与 delta —— 那时该修的是账，不是锁。
//   ② 命中 0 处拒绝改写（rc=3）—— 悄悄「改好了」比报错更坏。
//   ③ 默认 dry-run；只有显式 `--write` 才落盘，且写前复判一次。
//
// 用法：
//   node tools/readings-heal.js --file=tests/xxx.js --from=473 --to=502 [--write]
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const readings = require(path.join(ROOT, 'tests', 'readings.js'));
function arg(name) {
  const hit = process.argv.slice(2).find(function (a) { return a.indexOf('--' + name + '=') === 0; });
  return hit ? hit.slice(name.length + 3) : null;
}
const file = arg('file'), from = arg('from'), to = arg('to');
const write = process.argv.indexOf('--write') >= 0;
if (!file || from === null || to === null) {
  console.error('用法: node tools/readings-heal.js --file=<rel> --from=<旧值> --to=<新值> [--write]');
  process.exit(64);
}
const gate = readings.identityGate();
if (!gate.ok) {
  console.error('REFUSED: 恒等式不成立（' + gate.why + '），不回填。');
  gate.rows.forEach(function (r) {
    console.error('  ✗ ' + r.id + '  lhs=' + r.lhs + '  rhs=' + r.rhs + '  delta=' + r.delta);
  });
  console.error('  → 先把账修平（或查清是哪一边真变了）；这一步拒绝是为了不让真缺陷被数字盖住。');
  process.exit(2);
}
const abs = path.join(ROOT, file);
if (!fs.existsSync(abs)) { console.error('REFUSED: 文件不存在 ' + file); process.exit(4); }
const src = fs.readFileSync(abs, 'utf8');
const re = new RegExp('(?<![0-9])' + String(from).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![0-9])', 'g');
const hits = src.match(re) || [];
if (!hits.length) {
  console.error('REFUSED: 在 ' + file + ' 里没找到 ' + from + '（命中 0 处不改写）');
  process.exit(3);
}
if (!write) {
  console.log('DRY-RUN: ' + file + ' 里 ' + hits.length + ' 处 ' + from + ' → ' + to + '（加 --write 落盘）');
  process.exit(0);
}
const gate2 = readings.identityGate();
if (!gate2.ok) { console.error('REFUSED: 写前复判恒等式不成立'); process.exit(2); }
fs.writeFileSync(abs, src.split(from).join(String(to)));
console.log('HEALED: ' + file + ' ' + hits.length + ' 处 ' + from + ' → ' + to);