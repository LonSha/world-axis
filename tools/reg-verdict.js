#!/usr/bin/env node
// WorldAxis tools/reg-verdict.js (v2.667.0) — EXV43-14 回归死因分类
//
// 治什么：R369 三趟全量回归全部**死在半路**，而三次的 result.json 都是同一个词
//   （`interrupted` / `runner-failed` / `running`）—— 死因只能靠人翻日志猜：
//   是撞墙钟超时？被 OOM 杀？被信号打断？还是测试真红？
//   三种死因的处置完全不同（调超时 / 降并发 / 查断言），压成一个词就等于没诊断。
//
// 口径（四类 + 两类正常态，互斥）：
//   timeout   撞总时长上限（result.stopping === 'timeout'）
//   oom       V8 堆爆 / 被内核 OOM kill（日志里 heap out of memory / FATAL ERROR / Killed）
//   signal    被信号打断（result.signal 或日志尾的 SIGTERM/SIGINT/SIGKILL）
//   assert    跑完了但测试红（completed-sections 里有 fail>0）
//   passed    跑完且全绿
//   running   还在跑（不是死因，别当成结论）
//
// 用法：node tools/reg-verdict.js <task-dir> [--json]
'use strict';
const fs = require('fs');
const path = require('path');
const dir = process.argv[2];
if (!dir) { console.error('用法: node tools/reg-verdict.js <task-dir>'); process.exit(64); }
function readJson(p, def) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return def; } }
const result = readJson(path.join(dir, 'result.json'), null);
if (!result) { console.error('没有 result.json：' + dir); process.exit(4); }
const logPath = path.join(dir, 'run.log');
const log = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : '';
const rows = fs.existsSync(path.join(dir, 'completed-sections.jsonl'))
  ? fs.readFileSync(path.join(dir, 'completed-sections.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(function (l) {
    try { return JSON.parse(l); } catch (e) { return null; }
  }).filter(Boolean)
  : [];
const reds = rows.filter(function (r) { return r.fail > 0; });
const tail = log.slice(-4000);
let cause = 'passed';
if (result.status === 'running') cause = 'running';
else if (result.stopping === 'timeout') cause = 'timeout';
else if (/heap out of memory|FATAL ERROR|JavaScript heap|Killed process|Out of memory/i.test(log)) cause = 'oom';
else if (result.signal || /SIGKILL|SIGTERM|SIGINT/.test(tail)) cause = 'signal';
else if (reds.length) cause = 'assert';
else if (result.status !== 'passed') cause = result.status || 'unknown';
const out = {
  task: dir, status: result.status || null, stopping: result.stopping || null,
  signal: result.signal || null, cause: cause,
  sections: rows.length, reds: reds.length, redNames: reds.slice(0, 20).map(function (r) { return r.name; }),
  lastSection: rows.length ? rows[rows.length - 1].name : null
};
if (process.argv.indexOf('--json') >= 0) { console.log(JSON.stringify(out, null, 1)); process.exit(0); }
console.log('■ 回归死因（EXV43-14）· ' + dir);
console.log('  状态 ' + out.status + (out.stopping ? ' · stopping=' + out.stopping : '')
  + (out.signal ? ' · signal=' + out.signal : ''));
console.log('  死因 **' + out.cause + '** · 已完成段 ' + out.sections + ' · 红段 ' + out.reds
  + (out.lastSection ? ' · 停在「' + out.lastSection + '」' : ''));
if (out.redNames.length) console.log('  红段名：' + out.redNames.join(' | '));