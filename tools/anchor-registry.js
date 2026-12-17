'use strict';
/**
 * WorldAxis tests/anchor-registry.js (v2.667.0) — EXV43-04 锚点签名登记表
 *
 * ── 它治什么（本轮真事故，不是假想）────────────────────────────────
 *   R369 终轮回归跑到第 180 段被 `#177 gate-timeout` 咬红：我在 `tests/run.js` 里把
 *   `const r = cp_spawnSync(...)` 的变量名从 `r` 改成了 `one`，而 `tests/gate-timeout.js`
 *   是按**字面签名**数「武装调用点」的 ⇒ 站点全部消失（site-missing / script-body-lock）。
 *   页面看不出「改名」，只看出「120 处武装点不见了」。
 *
 * ── 这就是「字面锚点」的代价 ────────────────────────────────────────
 *   本仓有一批判据靠**源码字面**定位站点（不是 AST）：好用、便宜、跨文件可靠，
 *   但没有任何一处登记「谁在用哪条字面」。于是每次重构都在赌。
 *   本表把「已知被别处按字面定位」的签名集中登记：改这些字面前，先来这里看一眼。
 *
 * ── 纪律 ────────────────────────────────────────────────────────
 *   ① **只登记已知被依赖的**，不登记全部代码形态（那会变成第二套 lint）。
 *   ② `min` 是**下限**：多几处不算错（新增站点是好事），少一处就是「有判据瞎了」。
 *   ③ 每条必须写 `why`：说不出「谁在按它定位」的不许进表。
 *   ④ 本表**不改任何文件**，只报读数；红了由人来决定是改判据还是改签名。
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..'); // tools/ 的上一级就是仓库根（与 tests/ 同深）

const ANCHORS = [
  {
    id: 'runscript-spawn-var',
    file: 'tests/run.js',
    pattern: 'const r = cp_spawnSync(process.execPath, [path',
    min: 2,
    why: 'tests/gate-timeout.js 按此字面统计「武装调用点」（v2.1050 门禁超时锁）；改名即 site-missing'
  },
  {
    id: 'runscript-call',
    file: 'tests/run.js',
    pattern: "await runScript('./",
    min: 395,
    why: '段体/锁的调用形态；test-surface 面表与段体计数按此形态数调用点'
  },
  {
    id: 'load-order-entry',
    file: 'index.js',
    pattern: "'engines/",
    min: 737,
    why: '装载序账本（LOAD_ORDER）按此行形态统计装载边；漏登记 = 「文件在、从不装载」'
  },
  {
    id: 'journal-page-read',
    file: 'ui/journal.js',
    pattern: 'WA.playerTodoPage.page(s, JCTX)',
    min: 1,
    why: 'module-cycle-gate 的读面只认 `WA.<ns>.<mem>` 字面形态；换成变量即读不到'
  }
];

function countIn(rel, pattern) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return -1;
  const src = fs.readFileSync(abs, 'utf8');
  let n = 0, i = 0;
  while (true) {
    const hit = src.indexOf(pattern, i);
    if (hit < 0) break;
    n++; i = hit + pattern.length;
  }
  return n;
}

function check() {
  const rows = ANCHORS.map(function (a) {
    const hits = countIn(a.file, a.pattern);
    return {
      id: a.id, file: a.file, pattern: a.pattern, min: a.min, hits: hits,
      ok: hits >= a.min, why: a.why
    };
  });
  return { ok: rows.every(function (r) { return r.ok; }), rows: rows, total: ANCHORS.length };
}

module.exports = { ANCHORS: ANCHORS, check: check, countIn: countIn };

if (require.main === module) {
  const r = check();
  console.log('■ 字面锚点登记表（v2.667.0 · EXV43-04）');
  r.rows.forEach(function (x) {
    console.log('  ' + (x.ok ? '✓' : '✗') + ' ' + x.id + '  ' + x.file
      + '  命中 ' + x.hits + '（下限 ' + x.min + '）');
    if (!x.ok) console.log('      依赖方：' + x.why);
  });
  console.log(r.ok ? 'ANCHORS: pass（' + r.total + ' 条）'
    : 'ANCHORS: FAIL（' + r.rows.filter(function (x) { return !x.ok; }).length + ' 条少于下限）');
  process.exitCode = r.ok ? 0 : 2;
}