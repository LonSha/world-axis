#!/usr/bin/env node
/**
 * WorldAxis tests/section-mem-v2666.js — 「OOM 定位」那两件工具的判据（v2.665.0 · R356）
 *
 * ── 它治什么 ────────────────────────────────────────────────
 *  全量回归在本机被 V8 上限打死（现场：`/tmp/worldaxis-regression-ZBZMTA` 只留 `Aborted`，
 *  日志停在 `■ v2.301.0 (V11 EXV11-9)`，`completed-sections.jsonl` 有 428 行）。
 *  「跑到第 429 节」证得出来，「那节多胖 / 是它自己胖还是前面 428 节把它喂胖的」证不出来。
 *  本轮补的两件：`tests/section-mem.js`（节边界内存读数，默认沉默）、
 *  `tools/oom-probe.js`（按序号切一段、只认 `⛁` 行算斜率）。
 *
 * ── 判据分组（逐条两向）─────────────────────────────────────
 *  A 读数：低于阈值 ⇒ 返回空串（**一行都不打**，正常跑的输出逐字不变）/ 高于阈值 ⇒ 形态含三段
 *  B 阈值：env 覆盖生效 / 非法值（非数字、0、负数、空）退回上限 60%（不静默变 0）
 *  C GC 开关：默认不调 / 只有「env=1 **且** global.gc 存在」才调 —— 少任何一个都必须不调
 *  D 接线（读真源码）：run.js 把内存读数**另起一行**打印，`⏱` 行形态未被动过；
 *    且 `tools/shard-runner.js` 的 timings() 不会把 `⛁` 行吃成一条耗时
 *  E 探测工具：`heapSeries` 只认 `⛁ heap N MB`；斜率在少于两个读数时返回 null（不许拿 0 顶）
 *  F 本轮修的那个假绿：`selfrun-worldline-v2665.js` 是纯脚本体（无 module.exports），
 *    run.js 必须用 `runScript` 挂它 —— 写成 `runLock` 会让该节在 run.js 里恒红一条、
 *    而套件里恒绿（套件按脚本 spawn）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const probe = require('../tools/oom-probe.js');

function runAll(assert) {
  // 在独立上下文执行真实探针，不能删除 --expose-gc 注入的不可配置属性。
  // 快照也放进小进程，避免给已装载全仓的 worker 做堆转储。
  const env = {};
  const root = {};
  const context = { module: { exports: {} }, require, process: { env }, global: root };
  require('vm').runInNewContext(fs.readFileSync(require.resolve('./section-mem.js'), 'utf8'), context);
  const mem = context.module.exports;
  const MB = 1048576;

  // ── A 读数 ─────────────────────────────────────────────
  env.WA_SECTION_MEM_MB = '9999';
  assert(mem.note({ heapUsed: 10 * MB, rss: 20 * MB }) === '',
    'A1 低于阈值 ⇒ 空串（调用方据此一行都不打 ⇒ 正常跑的输出逐字不变）');
  env.WA_SECTION_MEM_MB = '1';
  const line = mem.note({ heapUsed: 137 * MB, rss: 210 * MB });
  assert(line.indexOf('  ⛁ heap 137 MB') === 0, 'A2 高于阈值 ⇒ 行首形态 `  ⛁ heap N MB`（两空格，与 ⏱ 行同族）');
  assert(line.indexOf('rss 210 MB') > 0 && line.indexOf('/ 上限 ') > 0,
    'A3 一段读数里必须同时给 rss 与上限（只有 heap 数说不出「离上限还有多远」）');
  assert(/\/ 上限 \d+ MB$/.test(line), 'A4 上限段落在行尾且无 gc 后缀（未开 GC 开关时形状稳定）');

  // ── B 阈值 ─────────────────────────────────────────────
  env.WA_SECTION_MEM_MB = '777';
  assert(mem.thresholdMB() === 777, 'B1 env WA_SECTION_MEM_MB 生效');
  const dflt = Math.round(mem.limitMB() * mem.DEFAULT_RATIO);
  env.WA_SECTION_MEM_MB = 'abc';
  const bad1 = mem.thresholdMB() === dflt;
  env.WA_SECTION_MEM_MB = '0';
  const bad2 = mem.thresholdMB() === dflt;
  env.WA_SECTION_MEM_MB = '-3';
  const bad3 = mem.thresholdMB() === dflt;
  delete env.WA_SECTION_MEM_MB;
  const bad4 = mem.thresholdMB() === dflt;
  assert(bad1 && bad2 && bad3 && bad4,
    'B2 非法/零/负/缺省一律退回「上限的 60%」（0 会把阈值变 0 ⇒ 每节都刷屏，且看起来仍像读数）');
  assert(mem.limitMB() >= 200, 'B3 上限读得到（v8 heap_size_limit 换算成 MB，非 0）');

  // ── C GC 开关 ──────────────────────────────────────────
  env.WA_SECTION_MEM_MB = '1';
  delete env.WA_SECTION_MEM_GC;
  let calls = 0;
  root.gc = function () { calls += 1; };
  const noEnv = mem.note({ heapUsed: 137 * MB, rss: 210 * MB });
  assert(calls === 0 && noEnv.indexOf('· gc') < 0,
    'C1 默认（无 WA_SECTION_MEM_GC）一节都不调 GC —— 读数不得改被观测行为');
  env.WA_SECTION_MEM_GC = '1';
  const withEnv = mem.note({ heapUsed: 137 * MB, rss: 210 * MB });
  assert(calls === 1 && withEnv.indexOf('· gc') > 0,
    'C2 env=1 且 root.gc 在位 ⇒ 先清一次再读，并在行尾留 `· gc` 印记（否则读数是垃圾不是活集）');
  delete root.gc;
  calls = 0;
  const noFn = mem.note({ heapUsed: 137 * MB, rss: 210 * MB });
  assert(calls === 0 && noFn.indexOf('· gc') < 0,
    'C3 env=1 但没 --expose-gc（root.gc 不在）⇒ 不假装清了：无印记、不抛');
  delete env.WA_SECTION_MEM_GC;
  delete env.WA_SECTION_MEM_MB;

  // ── D 接线（读真源码）──────────────────────────────────
  const runSrc = fs.readFileSync(path.join(ROOT, 'tests/run.js'), 'utf8');
  assert(runSrc.indexOf('const __mem119 = __sectionMem.note();') > 0
    && runSrc.indexOf('if (__mem119) console.log(__mem119);') > 0,
    'D1 run.js 的 section() 真的调用读数并**单独打印一行**（不拼进 ⏱ 行）');
  assert(runSrc.indexOf("console.log('  ⏱ ' + (__el119 / 1000).toFixed(2) + 's  ← ' + __secName + (__el119 > 60000 ? '  ⚠ 超 60s' : ''));") > 0,
    'D2 ⏱ 行形态逐字未动（三处解析方靠它：shard-runner / run-observer / slow-sections）');
  const shard = require('../tools/shard-runner.js');
  const t = shard.timings('  ⏱ 12.34s  ← 某节\n  ⛁ heap 900 MB · rss 1200 MB / 上限 5120 MB');
  assert(Object.keys(t).length === 1 && t['某节'] === 12340,
    'D3 ⛁ 行不会被 shard-runner 的 timings() 读成一条耗时（否则「节表」会多出一个假节名）');

  // ── E 探测工具 ─────────────────────────────────────────
  const s = probe.heapSeries('  ⛁ heap 411 MB · rss 587 MB / 上限 2692 MB\n  ⛁ heap 2475 MB · rss 2004 MB / 上限 2692 MB');
  assert(s.length === 2 && s[0] === 411 && s[1] === 2475, 'E1 heapSeries 只认 `⛁ heap N MB` 两行读数');
  assert(probe.heapSeries('⏱ 1.00s ← x').length === 0, 'E2 没有 ⛁ 行 ⇒ 空数组（不是 [0]）');
  assert(probe.slopeMBPerSection([500]) === null && probe.slopeMBPerSection([]) === null,
    'E3 少于两个读数 ⇒ null（算不出来不得当作算过）');
  assert(probe.slopeMBPerSection([400, 1000, 1600]) === 600,
    'E4 三个读数 400→1600 ⇒ 斜率 600 MB/节');

  // ── G 堆快照（只抓一次）────────────────────────────────
  const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'wa-snap-lock-'));
  const snapFile = path.join(dir, 'probe.heapsnapshot');
  try {
    const child = require('child_process').spawnSync(process.execPath, ['-e', `
      const mem = require('./section-mem.js');
      console.log(JSON.stringify([137, 200].map(n => mem.note({heapUsed:n*1048576,rss:210*1048576}))));
    `], { cwd: __dirname, timeout: 60000, encoding: 'utf8',
      env: { ...process.env, WA_SECTION_MEM_MB: '1', WA_SECTION_MEM_GC: '0', WA_SECTION_MEM_SNAPSHOT: snapFile } });
    if (child.status !== 0) throw child.error || new Error(child.stderr || 'snapshot child failed');
    const [n1, n2] = JSON.parse(child.stdout);
    assert(n1.endsWith('· snap') && fs.statSync(snapFile).size > 0, 'G1 首次越阈值时真写快照');
    assert(n2.includes('heap 200 MB') && !n2.includes('· snap'), 'G2 第二次只读数，不再写快照');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  // ── F 本轮修的假绿 ─────────────────────────────────────
  const selfSrc = fs.readFileSync(path.join(ROOT, 'tests/selfrun-worldline-v2665.js'), 'utf8');
  assert(selfSrc.indexOf('module.exports') < 0,
    'F1 selfrun-worldline-v2665.js 确实是纯脚本体（无导出面）⇒ 它不是锁，不能 runLock');
  assert(runSrc.indexOf("await runScript('./selfrun-worldline-v2665.js')") > 0
    && runSrc.indexOf("await runLock('./selfrun-worldline-v2665.js')") < 0,
    'F2 run.js 用 runScript 挂它（原来的 runLock 会让该节恒红一条「不是函数」）');
}

module.exports = { runAll };

if (require.main === module) {
  let pass = 0, fail = 0;
  const A = function (c, m) { if (c) { pass++; console.log('  ✓ ' + m); } else { fail++; console.log('  ✗ ' + m); } };
  runAll(A);
  console.log('\nSECTION-MEM-V2666: ' + (fail ? 'FAIL ' + fail + '/' + (pass + fail) : 'pass (' + pass + ')'));
  process.exitCode = fail ? 1 : 0;
}