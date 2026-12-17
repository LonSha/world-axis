#!/usr/bin/env node
// WorldAxis tools/readings-verify.js (v2.667.0) — EXV43-02 恒等式对账 CLI
//
// 治什么：R369 三次全量回归全死在「判据背数字」上 —— 一个数字漂了，十几把锁各报各的红，
// 而红里看不出**哪一边**变。本工具把账本三分法（loaded = loadOrder − ui + lazy）与玩家面
// 覆盖读数（withNs = visible + invisible / engines = withNs / visible = playable + infra）
// 逐条对账，一条一行，漂了打印 delta。
//
// 用法：
//   node tools/readings-verify.js          # 人读
//   node tools/readings-verify.js --json   # 机读
// 退出码：0 全平；2 有恒等式不成立（不许当门禁绿）。
'use strict';
const path = require('path');
const r = require(path.join(__dirname, '..', 'tests', 'readings.js'));
const rep = r.identityReport();
if (process.argv.indexOf('--json') >= 0) {
  console.log(JSON.stringify(rep, null, 1));
  process.exit(rep.ok ? 0 : 2);
}
console.log('■ 读数恒等式对账（v2.667.0 · EXV43-02）');
rep.rows.forEach(function (row) {
  console.log('  ' + (row.ok ? '✓' : '✗') + ' ' + row.id
    + '  lhs=' + row.lhs + '  rhs=' + row.rhs
    + (row.ok ? '' : '  delta=' + row.delta)
    + (row.missing ? '  [缺项]' : ''));
  if (!row.ok) console.log('      为什么必须相等：' + row.why);
});
console.log(rep.ok ? 'READINGS-IDENTITY: pass（' + rep.rows.length + ' 条）'
  : 'READINGS-IDENTITY: FAIL（' + rep.rows.filter(function (x) { return !x.ok; }).length + ' 条不成立）');
process.exit(rep.ok ? 0 : 2);