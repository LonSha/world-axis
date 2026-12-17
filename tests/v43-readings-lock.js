#!/usr/bin/env node
'use strict';
/**
 * WorldAxis tests/v43-readings-lock.js (v2.667.0)
 *   EXV43-01 单一读数源 / EXV43-02 恒等式对账 / EXV43-03 闸门回填
 *   EXV43-05 裸数字清单 / EXV43-06 跟位税度量
 *
 * 口径：本锁**不写死任何读数**（那正是这几项要治的病）。
 *   A 组：读数源可用且与现场同源（与账本、与覆盖读数器各自算一遍，两边必须相等）
 *   B 组：四条恒等式全部成立，且每条都能独立算出来（不是 0 === 0 的空转）
 *   C 组：闸门（identityGate）成立时才放行；回填工具命中 0 处必须拒绝（负控制）
 *   D 组：裸数字清单与跟位税度量能跑出读数（不写死条数，只要求 > 0 且与自报一致）
 */
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const BASE = path.join(__dirname, '..');
let n = 0, bad = 0;
function a(ok, msg) { n++; if (!ok) { bad++; console.log('  ✗ ' + msg); } else console.log('  ✓ ' + msg); }
const readings = require(path.join(BASE, 'tests', 'readings.js'));

console.log('■ A 组：单一读数源与现场同源');
const snap = readings.liveSnapshot();
['files', 'ns', 'loadOrder', 'lazy', 'loaded', 'ui', 'engines', 'withNs', 'visible', 'invisible'].forEach(function (k) {
  a(Number.isSafeInteger(snap[k]) && snap[k] > 0, 'A 读数 ' + k + ' 是正整数（实 ' + snap[k] + '）');
});
// 与账本各自算一遍
const led = JSON.parse(fs.readFileSync(path.join(BASE, 'tests/module-registry-ledger.json'), 'utf8'));
a(snap.loaded === led.loadedCount, 'A loaded 与账本同源（' + snap.loaded + '）');
a(snap.ns === led.nsCount, 'A ns 与账本同源（' + snap.ns + '）');
// 与覆盖读数器各自算一遍
const fc = require(path.join(BASE, 'tools/face-coverage.js')).measure();
a(snap.visible === fc.visibleCount && snap.invisible === fc.invisibleCount,
  'A 覆盖读数与读数器同源（可见 ' + snap.visible + ' / 不可见 ' + snap.invisible + '）');

console.log('■ B 组：四条恒等式独立成立');
const rep = readings.identityReport();
a(rep.rows.length === readings.IDENTITIES.length, 'B 恒等式条数与登记表一致（' + rep.rows.length + '）');
rep.rows.forEach(function (r) {
  a(r.ok, 'B [' + r.id + '] lhs=' + r.lhs + ' rhs=' + r.rhs);
});
// 独立算一遍第一条（防「两边都读同一个字段」的假等式）
const s2 = readings.ledgerSnapshot();
a(s2.loaded === s2.loadOrder - s2.ui + s2.lazy, 'B 独立复算 loaded = loadOrder − ui + lazy（'
  + s2.loaded + ' = ' + s2.loadOrder + ' − ' + s2.ui + ' + ' + s2.lazy + '）');
a(s2.loaded !== s2.loadOrder, 'B 两边不是同一个字段（否则等式恒真、等于没对账）');

console.log('■ C 组：闸门与负控制');
const gate = readings.identityGate();
a(gate.ok === true, 'C 恒等式成立时闸门放行（why=' + gate.why + '）');
const probeNum = String(Date.now()) + '77'; // 运行期造一个本文件里不可能出现的数
const r3 = cp.spawnSync(process.execPath, ['tools/readings-heal.js', '--file=tests/v43-readings-lock.js', '--from=' + probeNum, '--to=1'],
  { cwd: BASE, encoding: 'utf8', timeout: 300000 });
a(r3.status === 3, 'C 命中 0 处必须拒绝改写（rc=' + r3.status + '，期望 3）');
a(/命中 0 处/.test(r3.stderr || ''), 'C 拒绝理由说清「命中 0 处」');
const healSrc = fs.readFileSync(path.join(BASE, 'tools/readings-heal.js'), 'utf8');
a(healSrc.indexOf('readings.identityGate()') > 0, 'C 回填工具真的先过恒等式闸门（不是文档里说过了）');
a(healSrc.indexOf('src.split(from).join(String(to))') > 0,
  'C 回填写盘用 split/join（v2.667.0 教训：replace 的 $ 转义会把文件写坏）');

console.log('■ D 组：裸数字清单与跟位税度量');
const bare = cp.spawnSync(process.execPath, ['tools/bare-readings.js', '--json'], { cwd: BASE, encoding: 'utf8', timeout: 300000 });
a(bare.status === 0, 'D 裸数字清单可跑（rc=' + bare.status + '）');
const bj = JSON.parse(bare.stdout);
a(bj.readingLike > 0 && bj.readingLike <= bj.comparisons, 'D 读数形裸数字 ' + bj.readingLike + ' 处 ≤ 整数比较 ' + bj.comparisons + ' 处');
a(Array.isArray(bj.byFile) && bj.byFile.length > 0, 'D 清单能给出「集中在哪几个文件」');
const retax = cp.spawnSync(process.execPath, ['tools/retax-metrics.js', '--dry-run'], { cwd: BASE, encoding: 'utf8', timeout: 300000 });
a(retax.status === 0 && /跟位税度量/.test(retax.stdout || ''), 'D 跟位税度量可跑（dry-run）');
const metrics = JSON.parse(fs.readFileSync(path.join(BASE, 'tests/retax-metrics.json'), 'utf8'));
a(Array.isArray(metrics.series) && metrics.series.length >= 1, 'D 度量序列已落盘（' + (metrics.series || []).length + ' 条）');
a(metrics.series[metrics.series.length - 1].witness === true, 'D 度量里记的「全平」是真值（witness=true）');

console.log(bad ? 'V43-READINGS: FAIL（' + bad + '/' + n + '）' : 'V43-READINGS: pass（' + n + ' 项）');
process.exitCode = bad ? 1 : 0;