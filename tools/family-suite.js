#!/usr/bin/env node
/**
 * WorldAxis tools/family-suite.js (v2.665.0+3 / R363) —— 族套件（候选 D：第三刀 · 退场族）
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
 *   ⑥ 每条锁带 `sample` —— **它上一次真实跑出来的最后一行**。加了这一列，`tests/family-suite-tool.js`
 *      就能在**不 spawn 全部族**的情况下常守「这族的读数形态解析器认得」；样本写错 / 形态变了，当场红。
 *      （样本必须真跑出来的，不许编：编出来的样本只是把我的解析器自己再念一遍。）
 *
 * ── 族怎么进来的（一条硬规矩）────────────────────────────────
 *  候选是 grep 出来的，但**进不进名单看读数**：读不出汇总的锁**不收**（塞进来 = 整族永远 unparsed
 *  = 自己造一把永红的锁），并在 `tests/family-suite-tool.js` 里逐条点名「为什么排除」。
 *  R360/R361 时退场一族**没收**：它散落在 finale / life-boundary / offstage 等混合锁里，
 *  其中 3 条读不出读数。R363 先把那 3 条**各补一行真读数**（断言包一层只做计数，断言一条没改），
 *  再按内容成族 —— 顺序很重要：先造读数，后收族；反过来就是拿「跑过一遍」冒充读数。
 *
 * ── 用法 ─────────────────────────────────────────────────────
 *   node tools/family-suite.js --list          # 有哪些族、各几条锁
 *   node tools/family-suite.js economy         # 跑一族（--jobs N 并发，默认 3）
 *   node tools/family-suite.js economy --json  # 机器可读（给门禁/别的工具用）
 * 退出码：全绿 0；任一非 pass 1；族名不存在 2（**不静默跑全族**：猜错的绿比红更坏）。
 */
'use strict';
const path = require('path');
const cp = require('child_process');
const BASE = path.join(__dirname, '..');

/**
 * 族名单。**这是唯一真源**（见纪律 ①）。
 * 每条的 `why` 必须说清「它在测这一族的哪一面」；`sample` 是它上一次真实跑出的最后一行。
 */
const FAMILIES = {
  economy: {
    title: '经济面（钱 / 成本 / 债）',
    when: 'R360（候选 D 第一刀）：这一族 6 条锁原来只挂在 run.js 里，全量跑不通 ⇒ 实际是「挂着没人跑」',
    locks: [
      { file: 'tests/economy-v2119.js', why: '经济引擎本体：账目 / 交易 / 违约三段',
        sample: 'ECONOMY-V2119: pass (76)' },
      { file: 'tests/eco-audit-v2154.js', why: '经济审计面：钱从哪来、到哪去、谁欠谁',
        sample: 'ECO-AUDIT-V2154: pass 44 / fail 0' },
      { file: 'tests/costguard-timeledger-v2529.js', why: '成本守卫 × 时间台账：悬空成员收口（64 项）',
        sample: 'exv529 悬空成员收口: 全部通过（64 项）' },
      { file: 'tests/round-cost-ui-v2269.js', why: '轮次成本的屏上读数（面板与账同源）',
        sample: '通过 48 / 失败 0' },
      { file: 'tests/scenario-v14-credit-rupture.js', why: '场景 12：信用断裂的整条链（含 4 项真负控制）',
        sample: 'PASS 15 / 15' },
      { file: 'tests/scenario-v14-cost-foreshadow.js', why: '场景 13：代价与伏笔的先后（含 4 项真负控制）',
        sample: 'PASS 17 / 17' }
    ]
  },
  relationship: {
    title: '关系面（好感 / 关系网 / 关系温度）',
    when: 'R361（候选 D 第二刀）：5 条候选里 4 条读得出读数，1 条（relation-temp-v2267）只打「全部通过」不带数 ⇒ 不收',
    locks: [
      { file: 'tests/b4-relation-v2117.js', why: '关系本体（b4 批）：好感 / 羁绊的加减与边界',
        sample: 'B4-RELATION-V2117: pass (59)' },
      { file: 'tests/opt6-relation-v2231.js', why: '关系面的优化项（opt6 批）：关系读数与消费口',
        sample: 'OPT6-V2231: 59 / 失败 0' },
      { file: 'tests/relation-temp-ui-v2267.js', why: '关系温度的屏上读数（面板与引擎同源）',
        sample: '通过 29 / 失败 0' },
      { file: 'tests/v7-relation-network-2288.js', why: '关系网：一张网上的双向边与「谁认识谁」',
        sample: 'EXV7-4 RELATION NETWORK LOCK: pass (17)' }
    ]
  },
  timeline: {
    title: '时间轴面（世界钟 / 时长 / 时间桥）',
    when: 'R361（候选 D 第二刀）：7 条候选里 5 条读得出读数；action-duration-clock 与 cascade-elapsed-time 只打 PASS 不带数 ⇒ 不收',
    locks: [
      { file: 'tests/playtime-v2156.js', why: '游玩时长 / 世界时间的基本读数',
        sample: 'PLAYTIME-V2156: pass 31 / fail 0' },
      { file: 'tests/time-axis-bridge-v2604.js', why: '时间轴桥：世界钟与回合钟之间的换算',
        sample: 'TLX-1 专锁: pass (30)' },
      { file: 'tests/worldtime-coupling-v2568.js', why: '世界时间耦合：时间走了，谁跟着走',
        sample: 'WORLDTIME-COUPLING-V2568: pass（5 组 · 断言 24 条）' },
      { file: 'tests/opv32-r1-memory-timeline-v2537.js', why: '记忆时间轴（opv32 批 R1）：记忆挂在哪一刻',
        sample: '合计：31 / 31' },
      { file: 'tests/exp30-time-negotiation-v2233.js', why: '时间协商（exp30 批）：时长谈不拢时怎么算',
        sample: 'EXP30-OPV4-3: 22 / 失败 0' }
    ]
  },
  offstage: {
    title: '退场面（退场 · 终局 · 余波）',
    when: 'R363（候选 D 第三刀）：前三把锁原来只打「PASS」不带数，先各补一行真读数再成族',
    locks: [
      { file: 'tests/offstage-mood-v2665.js', why: '退场名册的那一层「心里」：出处面 / 世界线面 / 面板面',
        sample: 'OFFSTAGE-MOOD-V2665: pass (24)' },
      { file: 'tests/scenario-v38-stage-presence-offstage-living.js', why: '场景 38：在场与退场共处（含 4 项破坏性负控制）',
        sample: 'SCENARIO-V38: pass (65)' },
      { file: 'tests/life-boundary-batch-regression.js', why: '生死边界批：豁免 / 节律 / 注入不串味',
        sample: 'LIFE-BOUNDARY-BATCH: pass (37)' },
      { file: 'tests/finale-batch3-v2524.js', why: '终局批：收场时的世界状态与余留',
        sample: 'PASS 80/80 (finale-batch3-v2524)' },
      { file: 'tests/player-aftermath-v2635.js', why: '余波：玩家离开之后世界还剩什么',
        sample: 'PLAYER-AFTERMATH-V2635: pass（70 项）' }
    ]
  }
};

const JOB_TIMEOUT = 180000;

/**
 * 从锁的输出里取「通过数 / 失败数」。**不带 /g**：带 /g 的 `match` 不给捕获组（踩过两遍）。
 * 顺序 = 从最具体到最宽；每条 `map` 自己解释「两个数分别是什么」—— 因为**第二个数不总是失败数**：
 *   `PASS 15 / 15`、`合计：31 / 31` 的第二格是**总数**（fail = 总数 − 通过）。
 *   本轮之前把 `PASS 15 / 15` 当失败数读过一次 ⇒ 两条全绿的锁被判红（`fail（失败 15）`），已钉成 A5。
 */
function parseSummary(out) {
  const s = String(out || '');
  const pats = [
    { re: /通过\s*(\d+)\s*[\/／]\s*失败\s*(\d+)/,
      map: function (m) { return { pass: Number(m[1]), fail: Number(m[2]) }; } },
    { re: /(\d+)\s*通过\s*[\/／]\s*(\d+)\s*失败/,
      map: function (m) { return { pass: Number(m[1]), fail: Number(m[2]) }; } },
    { re: /pass\s*(\d+)\s*[\/／]\s*fail\s*(\d+)/i,
      map: function (m) { return { pass: Number(m[1]), fail: Number(m[2]) }; } },
    { re: /(\d+)\s*[\/／]\s*失败\s*(\d+)/,
      map: function (m) { return { pass: Number(m[1]), fail: Number(m[2]) }; } },
    { re: /pass\s*[（(]\s*(\d+)\s*项?\s*[)）]/i,
      map: function (m) { return { pass: Number(m[1]), fail: 0 }; } },
    { re: /pass\s*[（(][^()（）]*?断言\s*(\d+)\s*条/i,
      map: function (m) { return { pass: Number(m[1]), fail: 0 }; } },
    { re: /全部通过[（(]\s*(\d+)\s*项[）)]/,
      map: function (m) { return { pass: Number(m[1]), fail: 0 }; } },
    { re: /PASS\s+(\d+)\s*[\/／]\s*(\d+)/,
      map: function (m) { const p = Number(m[1]), t = Number(m[2]); return { pass: p, fail: Math.max(0, t - p) }; } },
    { re: /合计[：:]\s*(\d+)\s*[\/／]\s*(\d+)/,
      map: function (m) { const p = Number(m[1]), t = Number(m[2]); return { pass: p, fail: Math.max(0, t - p) }; } },
    { re: /pass=(\d+)\s+fail=(\d+)/i,
      map: function (m) { return { pass: Number(m[1]), fail: Number(m[2]) }; } }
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
