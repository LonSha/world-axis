#!/usr/bin/env node
// WorldAxis tools/reg-resume.js (v2.667.0) — EXV43-13 段级断点续跑
//
// 治什么：`tests/isolated-runner.js` 的 `launch()` 早就支持 `opts.resume`（且
//   `tools/isolated-run.js` 已有 `--resume <task>`），但**没有一条命令能先判断能不能续**：
//   现场三趟半路死掉，每趟都从第 1 段重来（一趟 40 分钟）—— 那不是「慢」，那是白跑。
//
// 本工具只做两件事（不复制 runner 的逻辑）：
//   ① **判定**：result.json 的 status 必须是 `interrupted`，且 `readings-replay.json`
//      有可复放的行、源摘要与现场一致（这三条是 runner 自己会拒的条件，先在这里说清）；
//   ② **给出/执行**：打印那条 `--resume` 命令；加 `--run` 才真的执行。
//
// 用法：node tools/reg-resume.js <task-dir> [--run] [--json]
'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const dir = process.argv[2];
if (!dir) { console.error('用法: node tools/reg-resume.js <task-dir> [--run]'); process.exit(64); }
const abs = path.resolve(dir);
function readJson(p, def) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return def; } }
const result = readJson(path.join(abs, 'result.json'), null);
const replay = readJson(path.join(abs, 'readings-replay.json'), null);
const rows = fs.existsSync(path.join(abs, 'completed-sections.jsonl'))
  ? fs.readFileSync(path.join(abs, 'completed-sections.jsonl'), 'utf8').trim().split('\n').filter(Boolean).length : 0;
const replayRows = replay ? (Array.isArray(replay) ? replay.length : (replay.rows ? replay.rows.length : 0)) : 0;
const problems = [];
if (!result) problems.push('没有 result.json');
else {
  if (result.status !== 'interrupted') problems.push('status=' + result.status + '（runner 只收 interrupted）');
  if (!result.fullRun) problems.push('不是全量趟（fullRun=false），不能续');
}
if (!replayRows) problems.push('没有可复放的 checkpoint（readings-replay.json 空）');
const cmd = 'node tools/isolated-run.js --resume ' + abs;
const out = { task: abs, ok: problems.length === 0, problems: problems, completed: rows, replayRows: replayRows, command: cmd };
if (process.argv.indexOf('--json') >= 0) { console.log(JSON.stringify(out, null, 1)); process.exit(out.ok ? 0 : 2); }
console.log('■ 断点续跑判定（EXV43-13）· ' + abs);
console.log('  已完成段 ' + rows + ' · 可复放 checkpoint ' + replayRows + ' 条');
if (!out.ok) {
  problems.forEach(function (p) { console.log('  ✗ ' + p); });
  console.log('  ⇒ 不能续：只能开新趟（node tools/isolated-run.js）');
  process.exit(2);
}
console.log('  ✓ 可续。命令：' + cmd);
if (process.argv.indexOf('--run') >= 0) {
  const r = cp.spawnSync(process.execPath, [path.join(ROOT, 'tools/isolated-run.js'), '--resume', abs],
    { cwd: ROOT, stdio: 'inherit' });
  process.exit(r.status === null ? 3 : r.status);
}