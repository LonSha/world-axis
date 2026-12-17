#!/usr/bin/env node
// WorldAxis tools/face-attribution.js (v2.667.0) — EXV43-07 不可见引擎归因表
//
// 治什么：修完 nsOf 盲区后，现场读数是「有自述 746 · 玩家面可见 502 · 不可见 244」。
//   但 244 这个数**只说明「看不见」，不说明「看不见对不对」**：
//     · 基础设施类（inject-channel / chatcache / floor-*）本来就不该出现在玩家面；
//     · 有些引擎是被别的引擎消费的内部件（internal-consumer），玩家通过上游看见；
//     · 剩下的才是**真的缺读面**（missing-face）—— 那才是要补的产品工作。
//   把三者混成一个「不可见 244」⇒ 覆盖率可以靠「给内部件硬塞假读口」刷上去，
//   那正是本仓反复拒绝的那种「把门禁当内容」。
//
// ── 三档（否定式口径）────────────────────────────────────────────
//   real-internal    基础设施族（face-coverage 的 INFRA_PATTERNS 显式枚举）+ **必须写理由**
//   internal-consumer 被 N 台引擎消费（`WA.<ns>` 出现在别的引擎里），玩家经上游看见
//   missing-face     既非基础设施、又没人消费、玩家面也零读点 —— 真缺口
//
// ── 用法 ────────────────────────────────────────────────────────
//   node tools/face-attribution.js            # 生成/覆盖 tests/face-attribution.json
//   node tools/face-attribution.js --check    # 只校验（不写盘）：档位齐全、理由非空、条数对得上
//   node tools/face-attribution.js --json
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const FILE = path.join(ROOT, 'tests', 'face-attribution.json');
const TIERS = ['real-internal', 'internal-consumer', 'missing-face'];

function engineSources() {
  const dir = path.join(ROOT, 'engines');
  const out = {};
  fs.readdirSync(dir).filter(function (f) { return /\.js$/.test(f); }).forEach(function (f) {
    out[f] = fs.readFileSync(path.join(dir, f), 'utf8');
  });
  return out;
}

function build() {
  const fc = require(path.join(ROOT, 'tools/face-coverage.js'));
  const m = fc.measure();
  const srcs = engineSources();
  const names = Object.keys(srcs);
  const rows = m.invisible.map(function (row) {
    const base = row.file.replace(/\.js$/, '');
    const isInfra = fc.INFRA_PATTERNS.some(function (re) { return re.test(base); });
    if (isInfra) {
      return { file: row.file, ns: row.ns, tier: 'real-internal',
        reason: '基础设施族（face-coverage 的 INFRA_PATTERNS 显式枚举）：玩家面不该出现' };
    }
    let consumers = 0;
    const probes = row.ns.map(function (n) { return 'WA.' + n; });
    names.forEach(function (f) {
      if (f === row.file) return;
      const s = srcs[f];
      if (probes.some(function (p) { return s.indexOf(p) >= 0; })) consumers++;
    });
    if (consumers > 0) {
      return { file: row.file, ns: row.ns, tier: 'internal-consumer',
        reason: '被 ' + consumers + ' 台引擎消费，玩家面零读点（经上游看见）' };
    }
    return { file: row.file, ns: row.ns, tier: 'missing-face',
      reason: '可玩类引擎：玩家面零读点，也没有别的引擎消费它' };
  });
  const tiers = {};
  TIERS.forEach(function (t) { tiers[t] = 0; });
  rows.forEach(function (r) { tiers[r.tier]++; });
  return {
    version: '2.667.0', at: new Date().toISOString(),
    source: { engines: m.engines, withNs: m.withNs, visible: m.visibleCount, invisible: m.invisibleCount },
    tiers: tiers, total: rows.length, rows: rows
  };
}

/** 校验（不写盘）：条数对得上、档位合法、理由非空、real-internal 必须有理由。 */
function check(obj) {
  const problems = [];
  if (!obj || !Array.isArray(obj.rows)) return { ok: false, problems: ['无 rows'] };
  const fc = require(path.join(ROOT, 'tools/face-coverage.js'));
  const live = fc.measure();
  if (obj.total !== obj.rows.length) problems.push('total(' + obj.total + ') ≠ rows.length(' + obj.rows.length + ')');
  if (obj.rows.length !== live.invisibleCount) {
    problems.push('归因 ' + obj.rows.length + ' 条 ≠ 现场不可见 ' + live.invisibleCount + ' 台（归因表过期）');
  }
  const seen = {};
  obj.rows.forEach(function (r) {
    if (seen[r.file]) problems.push('重复登记：' + r.file);
    seen[r.file] = true;
    if (TIERS.indexOf(r.tier) < 0) problems.push(r.file + ' 档位非法：' + r.tier);
    if (!r.reason || !String(r.reason).trim()) problems.push(r.file + ' 缺理由');
  });
  const sum = TIERS.reduce(function (a, t) { return a + (obj.tiers && obj.tiers[t] || 0); }, 0);
  if (sum !== obj.rows.length) problems.push('三档合计 ' + sum + ' ≠ 条数 ' + obj.rows.length);
  return { ok: problems.length === 0, problems: problems, total: obj.rows.length, tiers: obj.tiers };
}

module.exports = { build: build, check: check, TIERS: TIERS, FILE: FILE };

if (require.main === module) {
  const checkOnly = process.argv.indexOf('--check') >= 0;
  if (checkOnly) {
    const obj = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    const r = check(obj);
    if (process.argv.indexOf('--json') >= 0) { console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 2); }
    console.log('■ 归因表校验（EXV43-08）');
    console.log('  条数 ' + r.total + ' · 三档 ' + JSON.stringify(r.tiers));
    r.problems.slice(0, 20).forEach(function (p) { console.log('  ✗ ' + p); });
    console.log(r.ok ? 'FACE-ATTRIBUTION: pass' : 'FACE-ATTRIBUTION: FAIL（' + r.problems.length + ' 条）');
    process.exit(r.ok ? 0 : 2);
  }
  const obj = build();
  if (process.argv.indexOf('--json') >= 0) { console.log(JSON.stringify(obj, null, 1)); process.exit(0); }
  fs.writeFileSync(FILE, JSON.stringify(obj, null, 1) + '\n');
  console.log('■ 不可见引擎归因表（EXV43-07）');
  console.log('  不可见 ' + obj.total + ' 台 → 真内部 ' + obj.tiers['real-internal']
    + ' · 引擎内消费 ' + obj.tiers['internal-consumer'] + ' · 真缺读面 ' + obj.tiers['missing-face']);
  console.log('  已写入 tests/face-attribution.json');
}