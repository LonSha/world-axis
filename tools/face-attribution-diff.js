#!/usr/bin/env node
// WorldAxis tools/face-attribution-diff.js (v2.667.0) — EXV43-12 归因 diff
//
// 治什么：归因表是**快照**。没有 diff 时，「这轮把 3 台从真缺读面挪到真内部」这件事
//   没人看得见 —— 而档位被悄悄改写，正是「覆盖率靠刷」的唯一路径。
//   本工具把「当前现场算出来的档位」与「盘上的归因表」逐台比，打印三类变化：
//     新增不可见 / 消失不可见 / 档位变化。**只报不改**。
//
// 用法：node tools/face-attribution-diff.js [--json]
// 退出码：0 无变化；2 有变化（作为锁时红，作为人工检查时看输出）。
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const mod = require(path.join(ROOT, 'tools', 'face-attribution.js'));

function diff() {
  const live = mod.build();
  const stored = JSON.parse(fs.readFileSync(mod.FILE, 'utf8'));
  const old = {};
  (stored.rows || []).forEach(function (r) { old[r.file] = r.tier; });
  const now = {};
  live.rows.forEach(function (r) { now[r.file] = r.tier; });
  const added = Object.keys(now).filter(function (f) { return !(f in old); });
  const gone = Object.keys(old).filter(function (f) { return !(f in now); });
  const moved = Object.keys(now).filter(function (f) { return (f in old) && old[f] !== now[f]; })
    .map(function (f) { return { file: f, from: old[f], to: now[f] }; });
  return {
    ok: added.length === 0 && gone.length === 0 && moved.length === 0,
    storedAt: stored.at, added: added, gone: gone, moved: moved,
    counts: { live: live.rows.length, stored: (stored.rows || []).length }
  };
}

module.exports = { diff: diff };

if (require.main === module) {
  const d = diff();
  if (process.argv.indexOf('--json') >= 0) { console.log(JSON.stringify(d, null, 1)); process.exit(d.ok ? 0 : 2); }
  console.log('■ 归因 diff（EXV43-12）· 盘上快照 ' + d.storedAt);
  console.log('  现场 ' + d.counts.live + ' 台 / 盘上 ' + d.counts.stored + ' 台');
  d.added.forEach(function (f) { console.log('  + 新增不可见 ' + f); });
  d.gone.forEach(function (f) { console.log('  - 已不再不可见 ' + f); });
  d.moved.forEach(function (m) { console.log('  ~ 档位变化 ' + m.file + '：' + m.from + ' → ' + m.to); });
  console.log(d.ok ? 'FACE-ATTRIBUTION-DIFF: pass（无变化）'
    : 'FACE-ATTRIBUTION-DIFF: 有变化（新增 ' + d.added.length + ' / 消失 ' + d.gone.length + ' / 挪档 ' + d.moved.length + '）');
  process.exit(d.ok ? 0 : 2);
}