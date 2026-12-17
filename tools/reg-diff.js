#!/usr/bin/env node
// WorldAxis tools/reg-diff.js (v2.667.0) — EXV43-17 两趟回归的差
//
// 治什么：R369 前后跑了几趟（每趟都死在不同地方），但「这趟比上趟多红哪一段 / 少红哪一段」
//   没人能一眼说出来 —— 于是「修好了」与「换了个地方坏」长得一模一样。
//   本工具按段名对齐两趟的 completed-sections.jsonl，给出四张清单：
//     新红（上趟绿/没跑 → 这趟红）、修好（上趟红 → 这趟绿）、新增段、消失段。
//
// 口径：① 对齐键是**段名**（ordinal 会因增删段而漂）；② 缺席不是绿（上趟没跑到 ⇒ 不进「修好」）。
//
// 用法：node tools/reg-diff.js <taskA: 旧> <taskB: 新> [--json]
'use strict';
const fs = require('fs');
const path = require('path');
const [a, b] = process.argv.slice(2);
if (!a || !b) { console.error('用法: node tools/reg-diff.js <taskA-旧> <taskB-新>'); process.exit(64); }
function load(dir) {
  const f = path.join(dir, 'completed-sections.jsonl');
  if (!fs.existsSync(f)) throw new Error('没有 completed-sections.jsonl：' + dir);
  const m = new Map();
  fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).forEach(function (l) {
    try { const r = JSON.parse(l); if (r && r.name) m.set(r.name, r); } catch (e) { /* 坏行跳过 */ }
  });
  return m;
}
const A = load(a), B = load(b);
const newRed = [], fixed = [], added = [], gone = [];
B.forEach(function (r, name) {
  const prev = A.get(name);
  if (!prev) { added.push(name); if (r.fail > 0) newRed.push(name); return; }
  if (r.fail > 0 && !(prev.fail > 0)) newRed.push(name);
  if (!(r.fail > 0) && prev.fail > 0) fixed.push(name);
});
A.forEach(function (r, name) { if (!B.has(name)) gone.push(name); });
const out = { old: a, next: b, sections: { old: A.size, next: B.size }, newRed: newRed, fixed: fixed, added: added, gone: gone };
if (process.argv.indexOf('--json') >= 0) { console.log(JSON.stringify(out, null, 1)); process.exit(0); }
console.log('■ 两趟回归的差（EXV43-17）');
console.log('  旧 ' + A.size + ' 段 / 新 ' + B.size + ' 段');
console.log('  新红 ' + newRed.length + (newRed.length ? '：' + newRed.join(' | ') : ''));
console.log('  修好 ' + fixed.length + (fixed.length ? '：' + fixed.join(' | ') : ''));
console.log('  新增段 ' + added.length + ' · 消失段 ' + gone.length);