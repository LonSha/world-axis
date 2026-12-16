#!/usr/bin/env node
/**
 * WorldAxis tools/family-suite.js (v2.665.0+1 / R360) —— 族套件（候选 D 第一刀）
 *
 * ── 为什么要有它 ──────────────────────────────────────────────
 *  `tools/worldline-suite.js` 已经证明了一件事：把「一族锁」从 `tests/run.js` 里单独拉出来，
 *  用**受控并发 + 单文件超时 + 逐条读数**跑，才是这一族真正能进门的形态
 *  （全量在本机跑不通：隔离副本起来就被 SIGABRT 打死，于是挂在里面的锁等于没人跑）。
 *  本文件把那条模式从世界线一族**复制成通用件**：`族 → 名单`，一族一列。
 *
 * ── 纪律（与 worldline-suite 逐条同规，一条都不放宽）──────────────
 *   ① **名单只有这一份**：`FAMILIES` 是唯一真源，别处不许再写一遍；加锁 = 往数组里加一行。
 *   ② 读数必须**逐条**给出（文件名 + 通过数 + 秒数），汇总行不许替代明细。
 *   ③ 拿不到通过数 ⇒ 记 `unparsed` 并**判红**：判据是「这条锁真的说话了」，不是「进程退了 0」。
 *   ④ 超时记 `timeout` 并判红；不当 pass，也不混进 fail（两种坏法处置不同：一个要加超时，一个要修锁）。
 *   ⑤ rc=0 但输出里根本没有汇总 ⇒ 仍是 `unparsed`（「没读数」比「读到坏数」更该红）。
 *
 * ── 用法 ─────────────────────────────────────────────────────
 *   node tools/family-suite.js --list          # 有哪些族、各几条锁
 *   node tools/family-suite.js economy         # 跑一族（--jobs N 并发，默认 3）
 *   node tools/family-suite.js economy --json  # 机器可读（给门禁/别的工具用）
 * 退出码：全绿 0；任一非 pass 1；族名不存在 2（**不静默跑全族**：猜错的绿比红更坏）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const BASE = path.join(__dirname, '..');

/**
 * 族名单。**这是唯一真源**（见纪律 ①）。
 * 每条的 `why` 必须说清「它在测这一族的哪一面」—— 写不出来就说明它不该在这儿。
 */
const FAMILIES = {
  economy: {
    title: '经济面（钱 / 成本 / 债）',
    when: 'R360（候选 D 第一刀）：这一族 6 条锁原来只挂在 run.js 里，全量跑不通 ⇒ 实际是「挂着没人跑」',
    locks: [
      { file: 'tests/economy-v2119.js', why: '经济引擎本体：账目 / 交易 / 违约三段' },
      { file: 'tests/eco-audit-v2154.js', why: '经济审计面：钱从哪来、到哪去、谁欠谁' },
      { file: 'tests/costguard-timeledger-v2529.js', why: '成本守卫 × 时间台账：悬空成员收口（64 项）' },
      { file: 'tests/round-cost-ui-v2269.js', why: '轮次成本的屏上读数（面板与账同源）' },
      { file: 'tests/scenario-v14-credit-rupture.js', why: '场景 12：信用断裂的整条链（含 4 项真负控制）' },
      { file: 'tests/scenario-v14-cost-foreshadow.js', why: '场景 13：代价与伏笔的先后（含 4 项真负控制）' }
    ]
  }
};

const JOB_TIMEOUT = 180000;

/** 从锁的输出里取「通过数 / 失败数」。**不带 /g**：带 /g 的 `match` 不给捕获组（踩过两遍）。 */
function parseSummary(out) {
  const s = String(out || '');
  const pats = [
    { re: /通过\s*(\d+)\s*[\/／]\s*失败\s*(\d+)/, map: function (m) { return { pass: Number(m[1]), fail: Number(m[2]) }; } },
    { re: /pass\s*(\d+)\s*[\/／]\s*fail\s*(\d+)/i, map: function (m) { return { pass: Number(m[1]), fail: Number(m[2]) }; } },
    { re: /pass\s*[(（]\s*(\d+)\s*项?\s*[)）]/i, map: function (m) { return { pass: Number(m[1]), fail: 0 }; } },
    { re: /全部通过[（(]\s*(\d+)\s*项[）)]/, map: function (m) { return { pass: Number(m[1]), fail: 0 }; } },
    // 「PASS 15 / 15」的第二个数是**总数**不是失败数：fail = 总数 − 通过数（当成失败数会把全绿的锁判红，踩过）
    { re: /PASS\s+(\d+)\s*[\/／]\s*(\d+)/, map: function (m) { const p = Number(m[1]), t = Number(m[2]); return { pass: p, fail: Math.max(0, t - p) }; } },
    { re: /pass=(\d+)\s+fail=(\d+)/i, map: function (m) { return { pass: Number(m[1]), fail: Number(m[2]) }; } }
  ];
  for (let i = 0; i < pats.length; i += 1) {
    const m = s.match(pats[i].re);
    if (m) {
      const v = pats[i].map(m);
      if (Number.isFinite(v.pass) && Number.isFinite(v.fail)) return v;
    }
  }
  return null;
}

/**
 * 一条锁的结果分类（纯函数：不跑进程，便于负控制直接喂假输入）。
 * @param {{out?:string, code?:number, timeout?:boolean}} r
 */
function classify(r) {
  const o = r || {};
  const summed = parseSummary(o.out);
  if (o.timeout) return { state: 'timeout', detail: JOB_TIMEOUT / 1000 + 's 未结束', pass: null, fail: null };
  if (!summed) return { state: 'unparsed', detail: '输出里没有可解析的汇总', pass: null, fail: null };
  if (summed.fail > 0) return { state: 'fail', detail: '失败 ' + summed.fail, pass: summed.pass, fail: summed.fail };
  if (o.code !== 0) {
    return { state: 'fail', detail: 'rc=' + o.code + ' 但汇总说零失败（读数不一致）', pass: summed.pass, fail: summed.fail };
  }
  return { state: 'pass', detail: '', pass: summed.pass, fail: summed.fail };
}

function runOne(entry, timeoutMs) {
  return new Promise(function (resolve) {
    const started = Date.now();
    let out = '', err = '', killedByTimeout = false;
    const child = cp.spawn(process.execPath, [entry.file], { cwd: BASE });
    const timer = setTimeout(function () { killedByTimeout = true; try { child.kill('SIGKILL'); } catch (e) {} }, timeoutMs || JOB_TIMEOUT);
    child.stdout.on('data', function (d) { out += d.toString(); });
    child.stderr.on('data', function (d) { err += d.toString(); });
    child.on('close', function (code) {
      clearTimeout(timer);
      const c = classify({ out: out, code: code, timeout: killedByTimeout });
      resolve(Object.assign({}, entry, c, { ms: Date.now() - started,
        tail: (out + (err ? '\n' + err : '')).split('\n').filter(function (l) { return l.trim(); }).slice(-3).join(' ⏎ ') }));
    });
  });
}

/**
 * 跑一族。族名不在名单里 ⇒ `{ ok:false, reason:'unknown-family' }`（**不静默跑全族**）。
 * @param {string} name
 * @param {{jobs?:number, quiet?:boolean}} opt
 */
async function runFamily(name, opt) {
  const fam = FAMILIES[name];
  if (!fam) return { ok: false, reason: 'unknown-family', name: String(name), known: Object.keys(FAMILIES) };
  const o = opt || {};
  const jobs = Math.max(1, Number(o.jobs) || 3);
  const rows = [];
  let i = 0;
  if (!o.quiet) console.log(fam.title + ' · ' + fam.locks.length + ' 条锁 · 并发 ' + jobs + ' · 单条超时 ' + (JOB_TIMEOUT / 1000) + 's');
  async function worker() {
    while (i < fam.locks.length) {
      const idx = i++;
      const r = await runOne(fam.locks[idx], JOB_TIMEOUT);
      rows[idx] = r;
      if (!o.quiet) {
        const mark = r.state === 'pass' ? '✓' : (r.state === 'timeout' ? '⏱' : '✗');
        console.log('  ' + mark + ' ' + (idx + 1 + '').padStart(2) + '. ' + r.file
          + '  ' + (r.state === 'pass' ? '通过 ' + r.pass : r.state + '（' + r.detail + '）')
          + ' · ' + (r.ms / 1000).toFixed(1) + 's');
      }
    }
  }
  const workers = [];
  for (let k = 0; k < jobs; k += 1) workers.push(worker());
  await Promise.all(workers);

  const bad = rows.filter(function (r) { return r.state !== 'pass'; });
  const totalPass = rows.reduce(function (n, r) { return n + (r.pass || 0); }, 0);
  if (!o.quiet) {
    console.log('\n──────────────');
    console.log('套件合计：' + (rows.length - bad.length) + ' / ' + rows.length + ' 条锁通过 · 判据 ' + totalPass + ' 项');
    bad.forEach(function (r) { console.log('  ✗ ' + r.file + ' ⇒ ' + r.state + '（' + r.detail + '）'); });
    const slowest = rows.slice().sort(function (a, b) { return b.ms - a.ms; })[0];
    if (slowest) console.log('最慢：' + slowest.file + ' · ' + (slowest.ms / 1000).toFixed(1) + 's');
    console.log(bad.length ? '⇒ ✗ ' + fam.title + '**不干净**' : '⇒ ✓ ' + fam.title + '全绿');
  }
  return { ok: !bad.length, name: name, rows: rows, totalPass: totalPass, bad: bad };
}

async function main(argv) {
  const args = argv.slice(2);
  if (args.indexOf('--list') >= 0) {
    Object.keys(FAMILIES).forEach(function (k) {
      const f = FAMILIES[k];
      console.log('· ' + k + ' —— ' + f.title + ' · ' + f.locks.length + ' 条锁');
      f.locks.forEach(function (x) { console.log('    ' + x.file + '  ' + x.why); });
    });
    return 0;
  }
  const name = args.filter(function (a) { return a.indexOf('--') !== 0; })[0];
  if (!name) {
    console.log('用法：node tools/family-suite.js <族名> [--jobs N] [--json] | --list');
    console.log('已知族：' + Object.keys(FAMILIES).join(' / '));
    return 2;
  }
  const jobsAt = args.indexOf('--jobs');
  const r = await runFamily(name, {
    jobs: jobsAt >= 0 ? Number(args[jobsAt + 1]) : 3,
    quiet: args.indexOf('--json') >= 0
  });
  if (args.indexOf('--json') >= 0) console.log(JSON.stringify(r, null, 2));
  if (r.reason === 'unknown-family') {
    console.log('✗ 不认识的族：' + r.name + '（已知：' + r.known.join(' / ') + '）—— 不静默跑全族');
    return 2;
  }
  return r.ok ? 0 : 1;
}

if (require.main === module) {
  main(process.argv).then(function (code) { process.exitCode = code; }, function (e) {
    console.error('族套件异常：' + (e && e.stack || e));
    process.exitCode = 1;
  });
}

module.exports = { FAMILIES: FAMILIES, parseSummary: parseSummary, classify: classify, runFamily: runFamily };
