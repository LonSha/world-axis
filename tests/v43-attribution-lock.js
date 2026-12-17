#!/usr/bin/env node
'use strict';
/**
 * WorldAxis tests/v43-attribution-lock.js (v2.667.0)
 *   EXV43-04 锚点签名登记表
 *   EXV43-07 不可见引擎归因表 / EXV43-08 理由必填校验
 *   EXV43-10 新引擎三样齐门禁 / EXV43-11 可见性恒等式 / EXV43-12 归因 diff
 */
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
let n = 0, bad = 0;
function a(ok, msg) { n++; if (!ok) { bad++; console.log('  ✗ ' + msg); } }

console.log('■ A 组（EXV43-04）：锚点签名登记表');
const reg = require(path.join(BASE, 'tools', 'anchor-registry.js'));
const rc = reg.check();
a(rc.total >= 4, 'A 登记锚点 ≥ 4 条（实 ' + rc.total + '）');
a(rc.ok, 'A 每条锚点命中数都不少于下限');
rc.rows.forEach(function (r) {
  a(!!r.why && r.why.length > 10, 'A ' + r.id + ' 写了「谁在按它定位」（理由非空）');
  a(r.min > 0 && r.hits >= r.min, 'A ' + r.id + ' 命中 ' + r.hits + ' ≥ 下限 ' + r.min);
});
// 负控制：把 v2.1050 那条签名改名，命中必须归零（证明表真的在盯字面）
const renamed = reg.countIn('tests/run.js', 'const one = cp_spawnSync(process.execPath, [path');
a(renamed === 0, 'A 负控制：改名后的签名命中 0（实 ' + renamed + '）⇒ 这张表能咬住 #177 那种改法');
// 依赖方确实存在（不是自说自话）
const gt = fs.readFileSync(path.join(BASE, 'tests', 'gate-timeout.js'), 'utf8');
a(gt.indexOf('cp_spawnSync(process.execPath, [path') >= 0, 'A 依赖方 tests/gate-timeout.js 真的按这条字面定位');

console.log('■ B 组（EXV43-07/08）：归因表与理由必填');
const att = require(path.join(BASE, 'tools', 'face-attribution.js'));
const obj = JSON.parse(fs.readFileSync(path.join(BASE, 'tests', 'face-attribution.json'), 'utf8'));
const chk = att.check(obj);
a(chk.ok, 'B 归因表校验通过（' + (chk.problems || []).join('；') + '）');
a(obj.rows.length === obj.total, 'B 条数 = total（' + obj.total + '）');
const sum = att.TIERS.reduce(function (x, t) { return x + obj.tiers[t]; }, 0);
a(sum === obj.rows.length, 'B 三档合计 ' + sum + ' = 条数 ' + obj.rows.length);
a(obj.tiers['real-internal'] > 0, 'B 真内部档非空（' + obj.tiers['real-internal'] + ' 台）');
// v2.667.0 收口口径（抬线不降线）：B 线 18 块把「真缺读面 30 台」全部接上 ⇒ 这一档必须为 0。
// 以后若又出现「既非 infra、又没人消费、玩家面零读点」的引擎，这条就红 —— 那是该补读面了。
a(obj.tiers['missing-face'] === 0, 'B 真缺读面已清零（实 ' + obj.tiers['missing-face'] + ' 台）');
a(obj.rows.every(function (r) { return !!String(r.reason || '').trim(); }), 'B 每台都写了理由（没有空理由）');
// 负控制：抹掉一条理由 ⇒ 校验必须报出来
const doctored = JSON.parse(JSON.stringify(obj));
doctored.rows[0].reason = '';
const chk2 = att.check(doctored);
a(!chk2.ok && chk2.problems.some(function (p) { return /缺理由/.test(p); }), 'B 负控制：空理由必须报「缺理由」');

console.log('■ C 组（EXV43-11）：可见性恒等式');
const fc = require(path.join(BASE, 'tools', 'face-coverage.js')).measure();
a(fc.withNs === fc.visibleCount + fc.invisibleCount, 'C 有自述 = 可见 + 不可见（' + fc.withNs + ' = ' + fc.visibleCount + ' + ' + fc.invisibleCount + '）');
a(fc.visibleCount === fc.byFamily.playable.visible + fc.byFamily.infra.visible, 'C 可见 = 可玩可见 + infra 可见');
a(fc.engines === fc.withNs, 'C 引擎数 = 有自述数（' + fc.engines + '）⇒ 没有文件被 nsOf 漏读');
const readings = require(path.join(BASE, 'tests', 'readings.js'));
const idr = readings.identityReport();
a(idr.ok, 'C 读数源的四条恒等式全平');

console.log('■ D 组（EXV43-10）：新引擎三样齐');
const triad = require(path.join(BASE, 'tools', 'engine-triad-check.js')).check();
a(fs.existsSync(path.join(BASE, 'tests', 'engine-triad-baseline.json')), 'D 基线文件在盘上');
a(triad.ok, 'D 新增引擎三样齐（新增 ' + triad.fresh + ' 台）');
a(triad.baseline === triad.engines, 'D 基线 = 现场引擎数（' + triad.baseline + ' / ' + triad.engines + '）');

console.log('■ E 组（EXV43-12）：归因 diff');
const diffMod = require(path.join(BASE, 'tools', 'face-attribution-diff.js'));
const d = diffMod.diff();
a(d.ok, 'E 归因 diff 无变化（新增 ' + d.added.length + ' / 消失 ' + d.gone.length + ' / 挪档 ' + d.moved.length + '）');
a(d.counts.live === d.counts.stored, 'E 现场条数 = 盘上条数（' + d.counts.live + '）');

console.log(bad ? 'V43-ATTRIBUTION: FAIL（' + bad + '/' + n + '）' : 'V43-ATTRIBUTION: pass（' + n + ' 项）');
process.exitCode = bad ? 1 : 0;