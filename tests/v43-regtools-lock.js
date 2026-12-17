#!/usr/bin/env node
'use strict';
/**
 * WorldAxis tests/v43-regtools-lock.js (v2.667.0) — EXV43-13～18 回归器六件
 *
 * 用**合成趟目录**（os.tmpdir 下，跑完删）验六个工具的口径：
 *   13 断点续跑判定 · 14 死因分类 · 15 日志分段索引 · 16 红段单跑命令
 *   17 两趟 diff · 18 耗时账（**复用** tools/slow-sections.js，不新建）
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const BASE = path.join(__dirname, '..');
let n = 0, bad = 0;
function a(ok, msg) { n++; if (!ok) { bad++; console.log('  ✗ ' + msg); } }
function run(args) {
  return cp.spawnSync(process.execPath, args, { cwd: BASE, encoding: 'utf8', timeout: 300000 });
}
function mkTask(opts) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-v43-reg-'));
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify({
    status: opts.status, stopping: opts.stopping || null, signal: opts.signal || null, fullRun: true
  }, null, 1));
  fs.writeFileSync(path.join(dir, 'completed-sections.jsonl'),
    (opts.rows || []).map(function (r) { return JSON.stringify(r); }).join('\n') + '\n');
  if (opts.replay) fs.writeFileSync(path.join(dir, 'readings-replay.json'), JSON.stringify({ rows: opts.replay }));
  fs.writeFileSync(path.join(dir, 'run.log'), opts.log || '');
  return dir;
}
const A = mkTask({
  status: 'interrupted', stopping: 'timeout', replay: [1, 2],
  rows: [{ ordinal: 1, name: '节甲', pass: 5, fail: 0 }, { ordinal: 2, name: '节乙', pass: 1, fail: 2 }],
  log: '■ 节甲\n  ✓ a\n■ 节乙\n  ✗ b\n'
});
const B = mkTask({
  status: 'passed',
  rows: [{ ordinal: 1, name: '节甲', pass: 5, fail: 0 }, { ordinal: 2, name: '节乙', pass: 3, fail: 0 }, { ordinal: 3, name: '节丙', pass: 2, fail: 1 }],
  log: '■ 节甲\n■ 节乙\n■ 节丙\n'
});

console.log('■ A 组（EXV43-13）：断点续跑判定');
const r13 = run(['tools/reg-resume.js', A, '--json']);
a(r13.status === 0, '13 interrupted + 有 checkpoint ⇒ 可续（rc=' + r13.status + '）');
a(/--resume/.test(r13.stdout) && /isolated-run\.js/.test(r13.stdout), '13 给出的是真命令（--resume + isolated-run）');
const r13b = run(['tools/reg-resume.js', B, '--json']);
a(r13b.status === 2 && /status=passed/.test(r13b.stdout), '13 负控制：passed 的趟不许续（rc=' + r13b.status + '）');
const r13c = run(['tools/reg-resume.js', mkTask({ status: 'interrupted', replay: [] }), '--json']);
a(r13c.status === 2 && /checkpoint/.test(r13c.stdout), '13 负控制：没有 replay checkpoint 不许续');

console.log('■ B 组（EXV43-14）：死因分类');
const v1 = JSON.parse(run(['tools/reg-verdict.js', A, '--json']).stdout);
a(v1.cause === 'timeout', '14 stopping=timeout ⇒ 死因 timeout（实 ' + v1.cause + '）');
const oomDir = mkTask({ status: 'runner-failed', log: 'FATAL ERROR: JavaScript heap out of memory\n' });
a(JSON.parse(run(['tools/reg-verdict.js', oomDir, '--json']).stdout).cause === 'oom', '14 日志有堆爆 ⇒ 死因 oom');
const sigDir = mkTask({ status: 'interrupted', signal: 'SIGKILL', log: 'killed\n' });
a(JSON.parse(run(['tools/reg-verdict.js', sigDir, '--json']).stdout).cause === 'signal', '14 有信号 ⇒ 死因 signal');
const redDir = mkTask({ status: 'failed', rows: [{ ordinal: 1, name: 'x', pass: 0, fail: 3 }], log: '✗ x\n' });
a(JSON.parse(run(['tools/reg-verdict.js', redDir, '--json']).stdout).cause === 'assert', '14 有红段无超时 ⇒ 死因 assert');
a(JSON.parse(run(['tools/reg-verdict.js', B, '--json']).stdout).cause === 'assert', '14 有红段（节丙）仍归 assert 而不是 passed');
const passDir = mkTask({ status: 'passed', rows: [{ ordinal: 1, name: 'y', pass: 2, fail: 0 }], log: '✓ y\n' });
a(JSON.parse(run(['tools/reg-verdict.js', passDir, '--json']).stdout).cause === 'passed', '14 全绿 ⇒ passed');
const runningDir = mkTask({ status: 'running', log: '' });
a(JSON.parse(run(['tools/reg-verdict.js', runningDir, '--json']).stdout).cause === 'running', '14 还在跑 ⇒ running（不冒充结论）');

console.log('■ C 组（EXV43-15）：日志分段索引');
const r15 = run(['tools/reg-log-index.js', A, '--json']);
a(r15.status === 0, '15 可跑（rc=' + r15.status + '）');
const idxFile = path.join(A, 'sections', 'index.json');
a(fs.existsSync(idxFile), '15 落盘 sections/index.json');
const idx = JSON.parse(fs.readFileSync(idxFile, 'utf8'));
a(idx.sections === 2, '15 按节头切成 2 段（实 ' + idx.sections + '）');
a(idx.rows[0].name === '节甲' && idx.rows[1].name === '节乙', '15 段名照抄节头');
a(idx.rows[0].fromLine === 1 && idx.rows[1].fromLine === 3, '15 段起点行号正确（1 / 3）');
a(idx.rows[0].toLine + 1 === idx.rows[1].fromLine && idx.rows[1].toLine === 5, '15 段区间首尾相接且覆盖到最后一行（1..2 / 3..5）');
a(fs.readFileSync(path.join(A, 'run.log'), 'utf8').indexOf('■ 节甲') === 0, '15 原日志逐字不动');

console.log('■ D 组（EXV43-16）：红段单跑命令');
const r16 = JSON.parse(run(['tools/reg-single.js', A, '--json']).stdout);
a(r16.reds === 1 && r16.cmds[0].name === '节乙', '16 只列红段（节乙）');
a(r16.cmds[0].command.indexOf("--only-v-section '节乙'") > 0, '16 命令含 --only-v-section 与段名');
a(r16.cmds[0].command.indexOf('tools/isolated-run.js') > 0, '16 走隔离器入口（不落主树）');
const r16b = JSON.parse(run(['tools/reg-single.js', passDir, '--json']).stdout);
a(r16b.reds === 0, '16 全绿时如实报 0 红段');

console.log('■ E 组（EXV43-17）：两趟 diff');
const d17 = JSON.parse(run(['tools/reg-diff.js', A, B, '--json']).stdout);
a(d17.newRed.indexOf('节丙') >= 0, '17 新增段里的红段算「新红」（节丙）');
a(d17.fixed.indexOf('节乙') >= 0, '17 上趟红这趟绿 ⇒ 修好（节乙）');
a(d17.added.indexOf('节丙') >= 0, '17 新增段单列');
a(d17.sections.old === 2 && d17.sections.next === 3, '17 段数两侧各自如实');

console.log('■ F 组（EXV43-18）：耗时账 —— 复用 slow-sections（不新建第二套）');
const r18 = run(['tools/slow-sections.js', '--self-test']);
a(r18.status === 0, '18 既有 owner tools/slow-sections.js --self-test 通过（rc=' + r18.status + '）');
a(!fs.existsSync(path.join(BASE, 'tools', 'reg-timing.js')),
  '18 没有另建 reg-timing.js（同一件事两处判据就是漂移的源头）');

[A, B, oomDir, sigDir, redDir, passDir, runningDir].forEach(function (d) {
  try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* 清理失败不影响判据 */ }
});
console.log(bad ? 'V43-REGTOOLS: FAIL（' + bad + '/' + n + '）' : 'V43-REGTOOLS: pass（' + n + ' 项）');
process.exitCode = bad ? 1 : 0;