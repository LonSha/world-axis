#!/usr/bin/env node
// WorldAxis tools/retax-metrics.js (v2.667.0) — EXV43-06 跟位税度量
//
// 治什么：跟位税此前**没有读数**。每轮回归都在交这份税（改一圈锁里的字面数字），
//   但没人知道税基多大、在涨还是在落。没有读数 ⇒ 永远只能事后抱怨。
//   本工具把四个量落成一条时间序列（`tests/retax-metrics.json`）：
//     bare      —— 读数形裸数字条数（tools/bare-readings.js）
//     anchors   —— 字面锚点条数（tests/anchor-registry.js）
//     identity  —— 恒等式条数（tests/readings.js）
//     witness   —— 读数是否全部对平（identityReport().ok）
//   每条带时间与版本；打印与上一条的差额。**只追加不改历史**（与计划书同一条纪律）。
//
// 用法：
//   node tools/retax-metrics.js            # 取一次读数并追加
//   node tools/retax-metrics.js --dry-run  # 只打印，不追加
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'tests', 'retax-metrics.json');
const dry = process.argv.indexOf('--dry-run') >= 0;

const cp = require('child_process');
function run(rel, args) {
  const r = cp.spawnSync(process.execPath, [rel].concat(args || []), { cwd: ROOT, encoding: 'utf8', timeout: 300000 });
  return { code: r.status, out: String(r.stdout || ''), err: String(r.stderr || '') };
}
const b = run('tools/bare-readings.js', ['--json']);
let bareRows = null;
try { bareRows = JSON.parse(b.out).readingLike; } catch (e) { bareRows = null; }
const readings = require(path.join(ROOT, 'tests', 'readings.js'));
const idr = readings.identityReport();
const anchors = require(path.join(ROOT, 'tools', 'anchor-registry.js')).check();
const version = (function () {
  try {
    const m = fs.readFileSync(path.join(ROOT, 'index.js'), 'utf8').match(/VERSION\s*=\s*'([^']+)'/);
    return m ? m[1] : '';
  } catch (e) { return ''; }
})();
const row = {
  at: new Date().toISOString(), atVersion: version,
  bare: bareRows, anchors: anchors.total, identity: idr.rows.length, witness: idr.ok, anchorOk: anchors.ok
};
const series = fs.existsSync(FILE) ? (JSON.parse(fs.readFileSync(FILE, 'utf8')).series || []) : [];
const prev = series.length ? series[series.length - 1] : null;
console.log('■ 跟位税度量（v2.667.0 · EXV43-06）');
console.log('  裸数字 ' + row.bare + ' 处 · 锚点 ' + row.anchors + ' 条 · 恒等式 ' + row.identity + ' 条 · 全平 ' + row.witness);
if (prev) {
  const d = function (k) { return (typeof row[k] === 'number' && typeof prev[k] === 'number') ? (row[k] - prev[k]) : null; };
  console.log('  与上一条（' + prev.at + ' / v' + prev.atVersion + '）差：裸数字 '
    + (d('bare') === null ? '-' : (d('bare') > 0 ? '+' : '') + d('bare'))
    + ' / 锚点 ' + (d('anchors') === null ? '-' : (d('anchors') > 0 ? '+' : '') + d('anchors')));
}
if (!dry) {
  series.push(row);
  // 快照类文件**不是版本载体**：顶层不写 version/versionKind，否则
  //   tools/version-carrier-scan.js --strict 会把它当成「清单外且停在旧版本」的盲区。
  //   每条记录用 atVersion 记「测量时在哪一版」，语义是历史事实，不跟位。
  fs.writeFileSync(FILE, JSON.stringify({ series: series }, null, 1) + '\n');
  console.log('  已追加到 tests/retax-metrics.json（共 ' + series.length + ' 条）');
}