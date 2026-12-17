#!/usr/bin/env node
// WorldAxis tools/engine-triad-check.js (v2.667.0) — EXV43-10 新引擎「三样齐」门禁
//
// 治什么：加一台引擎现在有 7 处接线（tools/new-engine.js 管），但**没有一处判据**在问
//   「这台引擎到底有没有自述 / 有没有进账 / 有没有人读得到」。现场三种漏法都发生过：
//     · 文件在、nsOf 读不到（EXV43-09 之前 82 台就是这么被漏掉的）
//     · 没进 module-registry 账本 ⇒ 装载面看不见它
//     · 玩家面零读点、又不属基础设施 ⇒ 算出来的账没人看
//   本门禁对**基线之后新增**的引擎要求三样齐：自述 ns / 账本登记 / 读点（玩家面或显式 infra）。
//   基线（tests/engine-triad-baseline.json）是既有 746 台的清单：**不追认历史**（不逼着旧引擎补），
//   只拦新的 —— 这正是本仓「抬线不降线、但历史不重写」的同一条口径。
//
// 用法：
//   node tools/engine-triad-check.js                 # 校验（新增引擎必须三样齐）
//   node tools/engine-triad-check.js --write-baseline # 重建基线（把当前全部引擎记为既有）
//   node tools/engine-triad-check.js --json
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const BASE_FILE = path.join(ROOT, 'tests', 'engine-triad-baseline.json');

function engineFiles() {
  return fs.readdirSync(path.join(ROOT, 'engines')).filter(function (f) { return /\.js$/.test(f); }).sort();
}
function ledgerModules() {
  const l = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'module-registry-ledger.json'), 'utf8'));
  return l.modules || {};
}
function check() {
  const fc = require(path.join(ROOT, 'tools', 'face-coverage.js'));
  const m = fc.measure();
  const visible = new Set(m.visible.map(function (r) { return r.file; }));
  const all = engineFiles();
  const base = fs.existsSync(BASE_FILE)
    ? new Set(JSON.parse(fs.readFileSync(BASE_FILE, 'utf8')).files || [])
    : new Set(all);
  const mods = ledgerModules();
  const fresh = all.filter(function (f) { return !base.has(f); });
  const rows = fresh.map(function (f) {
    const src = fs.readFileSync(path.join(ROOT, 'engines', f), 'utf8');
    const ns = fc.nsOf(src);
    const inLedger = Object.prototype.hasOwnProperty.call(mods, 'engines/' + f);
    const isInfra = fc.INFRA_PATTERNS.some(function (re) { return re.test(f.replace(/\.js$/, '')); });
    const read = visible.has(f) || isInfra;
    return {
      file: f, ns: ns, hasNs: ns.length > 0, inLedger: inLedger,
      read: read, infra: isInfra,
      ok: ns.length > 0 && inLedger && read
    };
  });
  return {
    ok: rows.every(function (r) { return r.ok; }),
    baseline: base.size, engines: all.length, fresh: fresh.length,
    problems: rows.filter(function (r) { return !r.ok; }).map(function (r) {
      return r.file + '：' + [r.hasNs ? '' : '无自述 ns', r.inLedger ? '' : '未进账本', r.read ? '' : '玩家面零读点且非 infra']
        .filter(Boolean).join(' / ');
    }),
    rows: rows
  };
}
if (require.main === module) {
  if (process.argv.indexOf('--write-baseline') >= 0) {
    const files = engineFiles();
    // v2.668.0：基线是**快照**，不带顶层 version/versionKind（否则 version-carrier-scan --strict
    //   判它是清单外的旧版本位）—— 测量时在哪一版记在 atVersion 里，语义是「测量时点」。
    const curVer = (fs.readFileSync(path.join(ROOT, 'index.js'), 'utf8').match(/const VERSION = '(\d+\.\d+\.\d+)'/) || [])[1] || '';
    fs.writeFileSync(BASE_FILE, JSON.stringify({ atVersion: curVer, at: new Date().toISOString(), count: files.length, files: files }, null, 1) + '\n');
    console.log('已写基线：' + files.length + ' 台 → tests/engine-triad-baseline.json');
    process.exit(0);
  }
  const r = check();
  if (process.argv.indexOf('--json') >= 0) { console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 2); }
  console.log('■ 新引擎三样齐门禁（EXV43-10）');
  console.log('  基线 ' + r.baseline + ' 台 · 现场 ' + r.engines + ' 台 · 新增 ' + r.fresh + ' 台');
  r.problems.forEach(function (p) { console.log('  ✗ ' + p); });
  console.log(r.ok ? 'ENGINE-TRIAD: pass（新增 ' + r.fresh + ' 台三样齐）'
    : 'ENGINE-TRIAD: FAIL（' + r.problems.length + ' 台不齐）');
  process.exit(r.ok ? 0 : 2);
}
module.exports = { check: check };