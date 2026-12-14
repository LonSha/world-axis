#!/usr/bin/env node
'use strict';
/**
 * tools/oom-probe.js (v2.666.0 · R356) —— 把「全量回归死在哪一节/是不是漏的」变成可量的一段。
 *
 * 为什么单独写一个探测入口而不是直接 `node tests/run.js --only-v-section X`：
 *   ① 选区只能按**名**打点，而要做的是「按**序号**取一段」（第 380~428 节），
 *      序号的真源是上一次真跑留下的 `completed-sections.jsonl`（节在**实际跑序**里的名字）；
 *   ② 每段必须以**自己的堆上限**跑：诊断时上限越小，泄漏越快变成读数而不是变成 Aborted；
 *   ③ 每段必须落一个独立日志，且**只认 `⛁` 行**做斜率 —— 不把整份日志读进内存再算。
 *
 * 口径：本工具只**量**，不改产品、不下结论。它给出的三个数（段内首个/末个 heap 读数、
 *   斜率 MB/节）是给人看的读数，不是门禁判据；没读到就报 null，不拿 0 顶上。
 *
 * 用法：
 *   node tools/oom-probe.js --journal=<jsonl> --from=380 --to=428 --cap=3000 --mem=400
 *   node tools/oom-probe.js --list          # 只打节序号表
 */
const fs = require('fs');
const path = require('path');
const cp = require('child_process');

const BASE = path.join(__dirname, '..');
const DEFAULT_JOURNAL = '/tmp/worldaxis-regression-ZBZMTA/completed-sections.jsonl';

function argvMap(argv) {
  const o = {};
  argv.forEach(function (a) {
    const m = /^--([a-z-]+)(?:=(.*))?$/.exec(a);
    if (m) o[m[1]] = m[2] == null ? true : m[2];
  });
  return o;
}

/** 从 journal 读节名（真跑序）。返回 [{ordinal,name}]；文件不在 ⇒ null（不编造顺序）。 */
function journalOrder(file) {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
  return text.split('\n').slice(0, -1).map(function (line) {
    const row = JSON.parse(line);
    return { ordinal: row.ordinal, name: row.name };
  });
}

/** 从日志里取所有 `⛁ heap N MB` 读数（流式读，不整份进内存是过头了 —— 日志只有几 MB）。 */
function heapSeries(text) {
  const out = [];
  const re = /⛁ heap (\d+) MB/g;
  let m;
  while ((m = re.exec(text))) out.push(Number(m[1]));
  return out;
}

/** 段内斜率：末值与首值之差 / (读数个数 - 1)；少于两个读数 ⇒ null（算不出来不许当算过）。 */
function slopeMBPerSection(series) {
  if (!Array.isArray(series) || series.length < 2) return null;
  return Math.round(((series[series.length - 1] - series[0]) / (series.length - 1)) * 10) / 10;
}

function main() {
  const o = argvMap(process.argv.slice(2));
  const file = o.journal || DEFAULT_JOURNAL;
  const rows = journalOrder(file);
  if (!rows) { console.error('journal 不存在：' + file + '（先跑一趟全量，或用 --journal= 指定）'); return 2; }
  if (o.list) {
    rows.forEach(function (r) { console.log(r.ordinal + '  ' + r.name); });
    return 0;
  }
  const from = Number(o.from || 1), to = Number(o.to || rows.length);
  if (!(from >= 1 && to >= from)) { console.error('--from/--to 不合法'); return 2; }
  const slice = rows.filter(function (r) { return r.ordinal >= from && r.ordinal <= to; });
  const cap = Number(o.cap || 3000);
  const mem = Number(o.mem || 400);
  const out = String(o.out || ('/tmp/oom-probe-' + from + '-' + to + '.log'));

  const args = ['--max-old-space-size=' + cap, path.join(BASE, 'tests/run.js')];
  slice.forEach(function (r) { args.push('--only-v-section', r.name); });

  const fd = fs.openSync(out, 'w');
  const t0 = Date.now();
  const r = cp.spawnSync(process.execPath, args, {
    cwd: BASE, stdio: ['ignore', fd, fd], timeout: 3600000,
    env: Object.assign({}, process.env, { WA_SECTION_MEM_MB: String(mem) })
  });
  fs.closeSync(fd);
  const text = fs.readFileSync(out, 'utf8');
  // 读数在**隔离树里**的 run.log：`node tests/run.js` 在源树里跑时不是 worker（isWorker 为假），
  //   它会把活儿交给 tests/isolated-runner.js —— 于是 stdout 只留两行，真正的节边界读数
  //   落在 `/tmp/worldaxis-regression-XXXX/run.log`。不解析这一层，本探测只会报“0 个读数”。
  const m = /Isolated regression: (\S+)/.exec(text);
  const workerLog = m ? path.join(m[1], 'run.log') : out;
  let workerText = '';
  try { workerText = fs.readFileSync(workerLog, 'utf8'); } catch (e) { workerText = ''; }
  const series = heapSeries(workerText);
  const report = {
    slice: [from, to], sections: slice.length,
    cap, memThreshold: mem, log: out, workerLog,
    workerLines: workerText ? workerText.split('\n').length : 0,
    ms: Date.now() - t0,
    rc: r.status === null ? -1 : r.status,
    signal: r.signal || null,
    heapReadings: series.length,
    firstHeapMB: series.length ? series[0] : null,
    lastHeapMB: series.length ? series[series.length - 1] : null,
    maxHeapMB: series.length ? Math.max.apply(null, series) : null,
    slopeMBPerSection: slopeMBPerSection(series)
  };
  console.log(JSON.stringify(report, null, 2));
  return r.status === 0 ? 0 : 1;
}

module.exports = { journalOrder, heapSeries, slopeMBPerSection };

if (require.main === module) process.exit(main());
