#!/usr/bin/env node
/**
 * WorldAxis tools/worldline-suite.js (v2.665.0+1 / R355)
 *
 * ── 为什么单独开一个套件（而不是继续挂在 tests/run.js 里）───────────────
 * 世界线（`branch-*` / `transplant-write` / `*-diff`）与平行世界（`parallel-*`）这一族
 * 一共 9 条专锁，本轮之前它们**只**挂在 `tests/run.js` 里。而 `run.js` 全量在本机
 * 跑不通（隔离副本起来就被 SIGABRT 打死：`Isolated regression: … / Aborted`），
 * 于是这 9 条锁的实际处境是「挂在那里，但没人跑」—— 门禁 19 项里一条都没有它们。
 *
 * 「挂在全量回归里」和「真的会被跑」不是一回事。本套件把这一族单独拉出来，
 * 用**受控并发 + 单文件超时**跑，绕开 run.js 整体内存压力：
 *   · 并发默认 3（不是 8：每条锁自己会起 jsdom 宿主，堆压力比纯逻辑锁大得多）；
 *   · 单文件超时默认 180s，超时**如实记 timeout**，不当 pass 也不当 fail 混过去；
 *   · 任何一条非零 ⇒ 整个套件非零退出（进发版门禁用这个）。
 *
 * ── 纪律 ──────────────────────────────────────────────────────────
 *   ① 名单只有这一份（不在别处再写一遍）；加锁 = 往 LOCKS 里加一行。
 *   ② 读数必须逐条给出（文件名 + 通过数 + 秒数），汇总行不许替代明细。
 *   ③ 拿不到通过数（输出里没有可解析的汇总）⇒ 记 `unparsed` 并**判红**：
 *      判据是「这条锁真的说话了」，而不是「进程退出了 0」。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const BASE = path.join(__dirname, '..');

/** 名单：世界线 + 平行世界这一族。顺序按「引擎 → 屏 → 端到端」。 */
const LOCKS = [
  { file: 'tests/parallel-world-v2640.js', why: '平行世界引擎：NPC/关系网/事件/注入分级/快照' },
  { file: 'tests/branch-tree-v2153.js', why: '多结局分支树 RX6：分叉点/走法/预演/悬空边' },
  { file: 'tests/s3-b3-n8-v2224.js', why: 'N8 分支语义比较与选择性移植' },
  { file: 'tests/v37-op15-v2648.js', why: '世界页「这几天同时发生了什么」（平行事件外供）' },
  { file: 'tests/v38-ex17-v2651.js', why: 'EXV38-17 平行对照（并排 diff）' },
  { file: 'tests/v38-op17-v2651.js', why: '平行世界页并排对照块（含「没读」与「一样」两向）' },
  { file: 'tests/v38-ex18-v2651.js', why: 'EXV38-18 搬运与撤回的引擎侧事务' },
  { file: 'tests/v38-op18-v2651.js', why: '分支比较页搬运/撤回按钮（拒收不打成功样式）' },
  { file: 'tests/exp35-chapter-branch-play-v2233.js', why: '章节/事件/分支的连续游玩（长局进退 + 分支比对 + 快照恢复）' },
  // R355 加深：世界自己转的时候，这两面也要跟着转（第 10 条）
  { file: 'tests/selfrun-worldline-v2665.js', why: '幕间 ×平行世界时间轴 / 幕间 ×世界自长岔口（origin:world）' }
];

const JOB_TIMEOUT = 180000;

function parseSummary(out) {
  // 本仓测试的汇总形态不止一种，**而且不止一套括号**（这一步踩过两遍：
  //   ① 只认半角括号 ⇒ 8 条锁被判「没说话」，其实全绿；
  //   ② 复用带 /g 的正则去取捕获组 ⇒ `match` 返回的是整串、没有分组，
  //      于是拿到 `pass: NaN` —— 「NaN」比「没说话」更坏，它看起来像读数）。
  //   所以这里用**不带 /g** 的模式 + 自己扫最后一条，捕获组才拿得到。
  const pats = [
    { re: /通过\s*(\d+)\s*[\/／]\s*失败\s*(\d+)/, total: false },
    { re: /(\d+)\s*[\/／]\s*失败\s*(\d+)/, total: false },       // `N8 …: 344 / 失败 0`（不带「通过」二字）
    { re: /pass\s*[(（]\s*(\d+)\s*项?\s*[)）]/, total: false },
    { re: /pass=(\d+)\s+fail=(\d+)/, total: false },             // `pass=26 fail=0`
    { re: /pass\s+(\d+)\s*[\/／]\s*fail\s+(\d+)/, total: false },
    { re: /pass\s+(\d+)\s*[\/／]\s*(\d+)(?!\s*项)/, total: true },
    { re: /(\d+)\s*项断言全部通过/, total: false }                // `41 项断言全部通过（含真源码负控制）`
  ];
  for (let i = 0; i < pats.length; i++) {
    let last = null, m;
    const re = new RegExp(pats[i].re.source, 'g');
    while ((m = re.exec(out)) !== null) last = m;
    if (last) {
      const a = Number(last[1]);
      // 只有单组的形态（`N 项断言全部通过`）没有第二个数 ⇒ 失败数就是 0
      if (last[2] === undefined) return { pass: a, fail: 0 };
      const b = Number(last[2]);
      // `pass N / N` 的第二个数是**总数**：失败数 = 总数 − 通过数
      return { pass: a, fail: pats[i].total ? Math.max(0, b - a) : b };
    }
  }
  return null;
}

function runOne(entry) {
  const started = Date.now();
  const abs = path.join(BASE, entry.file);
  if (!fs.existsSync(abs)) {
    return Promise.resolve(Object.assign({}, entry, { state: 'missing', ms: 0, detail: '文件不存在' }));
  }
  return new Promise(function (resolve) {
    let out = '', err = '', killedByTimeout = false;
    const ch = cp.spawn(process.execPath, [abs], { cwd: BASE, env: process.env });
    const timer = setTimeout(function () {
      killedByTimeout = true;
      try { ch.kill('SIGKILL'); } catch (e) { /* 已退出 */ }
    }, JOB_TIMEOUT);
    ch.stdout.on('data', function (d) { if (out.length < 400000) out += d.toString(); });
    ch.stderr.on('data', function (d) { if (err.length < 40000) err += d.toString(); });
    ch.on('close', function (code) {
      clearTimeout(timer);
      const summed = parseSummary(out);
      const ms = Date.now() - started;
      let state, detail = '';
      if (killedByTimeout) { state = 'timeout'; detail = JOB_TIMEOUT / 1000 + 's 未结束'; }
      else if (!summed) { state = 'unparsed'; detail = '输出里没有可解析的汇总'; }
      else if (summed.fail > 0) { state = 'fail'; detail = '失败 ' + summed.fail; }
      else if (code !== 0) { state = 'fail'; detail = 'rc=' + code + ' 但汇总说零失败（读数不一致）'; }
      else state = 'pass';
      resolve(Object.assign({}, entry, { state: state, ms: ms, detail: detail,
        pass: summed ? summed.pass : null, fail: summed ? summed.fail : null,
        tail: (out + (err ? '\n' + err : '')).split('\n').filter(function (l) { return l.trim(); }).slice(-3).join(' ⏎ ') }));
    });
  });
}

async function main(argv) {
  const jobs = (function () {
    const i = argv.indexOf('--jobs');
    return i >= 0 ? Math.max(1, Number(argv[i + 1]) || 3) : 3;
  })();
  const rows = [];
  let i = 0;
  console.log('世界线 / 平行世界套件 · ' + LOCKS.length + ' 条锁 · 并发 ' + jobs + ' · 单条超时 ' + (JOB_TIMEOUT / 1000) + 's');
  async function worker() {
    while (i < LOCKS.length) {
      const idx = i++;
      const r = await runOne(LOCKS[idx]);
      rows[idx] = r;
      const mark = r.state === 'pass' ? '✓' : (r.state === 'timeout' ? '⏱' : '✗');
      console.log('  ' + mark + ' ' + (idx + 1 + '').padStart(2) + '. ' + r.file
        + '  ' + (r.state === 'pass' ? '通过 ' + r.pass : r.state + '（' + r.detail + '）')
        + ' · ' + (r.ms / 1000).toFixed(1) + 's');
    }
  }
  const workers = [];
  for (let k = 0; k < jobs; k++) workers.push(worker());
  await Promise.all(workers);

  // 明细之后必须有汇总：判据是「每一条都真的说话了」，不是「进程退了 0」
  const bad = rows.filter(function (r) { return r.state !== 'pass'; });
  const totalPass = rows.reduce(function (n, r) { return n + (r.pass || 0); }, 0);
  console.log('\n──────────────');
  console.log('套件合计：' + (rows.length - bad.length) + ' / ' + rows.length + ' 条锁通过 · 判据 ' + totalPass + ' 项');
  bad.forEach(function (r) { console.log('  ✗ ' + r.file + ' ⇒ ' + r.state + '（' + r.detail + '）'); });
  const slowest = rows.slice().sort(function (a, b) { return b.ms - a.ms; })[0];
  if (slowest) console.log('最慢：' + slowest.file + ' · ' + (slowest.ms / 1000).toFixed(1) + 's');
  console.log(bad.length ? '⇒ ✗ 世界线/平行世界面**不干净**' : '⇒ ✓ 世界线/平行世界面全绿');
  return bad.length ? 1 : 0;
}

module.exports = { LOCKS: LOCKS, parseSummary: parseSummary };

if (require.main === module) main(process.argv.slice(2)).then(function (rc) { process.exitCode = rc; });