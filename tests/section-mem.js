'use strict';
// v2.666.0（R356 · OOM 定位）：**让 OOM 自己说清「死在哪一节、死的时候多胖」**。
//
// 为什么必须有这一层：现场（/tmp/worldaxis-regression-ZBZMTA，v2.665.0 全量）——
//   run.log 最后一行是 `■ v2.301.0 (V11 EXV11-9): 端到端验收矩阵…` 的横幅，
//   `completed-sections.jsonl` 有 428 行，result.json 停在 `status: running`，
//   外壳只留下一行 `Aborted`。也就是说：**能证明「跑到第 429 节」，但证不出
//   「当时堆是多少、是这一节自己胖，还是前面 428 节把它喂胖的」**——
//   而这两件事的修法完全相反（前者治该节，后者治泄漏）。
//
// 口径（三条）：
//   ① **不改变既有行的形态**。`⏱ 12.34s  ← 节名` 是 `tools/shard-runner.js`、
//      `tools/run-observer.js`、`tools/slow-sections.js` 三处的解析输入，
//      故内存读数**另起一行**（`  ⛁ heap …`），绝不拼在后面把节名撑脏。
//   ② **默认沉默**。只有「已用过堆 > 上限的 60%」才打印 —— 正常跑一趟不出现这一行，
//      输出逐字不变；而一旦逼近上限，每节都会报，增长曲线免费到手。
//   ③ **可覆盖**。`WA_SECTION_MEM_MB=<n>` 把阈值压到 n（诊断时用 500 就能看到早期曲线）；
//      读数只是读数，不参与任何判据，也不写存档。

const v8 = require('v8');

const DEFAULT_RATIO = 0.6;

/** 堆上限（MB）。取 V8 的 heap_size_limit，即 `--max-old-space-size` 的生效值。 */
function limitMB() {
  const s = v8.getHeapStatistics();
  return Math.round(s.heap_size_limit / 1048576);
}

/** 打印阈值（MB）：显式 env 优先，否则取上限的 60%。非法值一律退回默认，不静默变 0。 */
function thresholdMB() {
  const raw = String(process.env.WA_SECTION_MEM_MB == null ? '' : process.env.WA_SECTION_MEM_MB).trim();
  if (/^\d+$/.test(raw)) {
    const n = Number(raw);
    if (n > 0) return n;
  }
  return Math.round(limitMB() * DEFAULT_RATIO);
}

function mb(bytes) {
  return Math.round(Number(bytes) / 1048576);
}

/**
 * 本节边界的内存读数行。
 *   低于阈值 ⇒ 返回 `''`（调用方据此**一行都不打**，从而保证正常跑的输出逐字不变）。
 *   高于阈值 ⇒ `  ⛁ heap 3120 MB · rss 3800 MB / 上限 5120 MB`。
 * 两空格前缀与 `⏱` 行同族，便于 grep `⛁`。
 *
 * v2.666.0 追加（R356 二段）：`WA_SECTION_MEM_GC=1` 且 `--expose-gc` 时，读数前先强制一次 GC。
 *   为什么必须能这么做：`heapUsed` 是**含未回收垃圾**的数，它涨到上限只说明「V8 攒着没回收」，
 *   并不等于「有东西被活着引用」。判据「是泄漏还是懒 GC」只有一个可操作形态 ——
 *   在边界把垃圾清掉再看多高：清了以后掉下来 = 懒 GC（治上限/治分配），不掉 = 真泄漏（治持有者）。
 *   重 GC 每节一次会让整趟变慢，故**默认关闭**（不开就是一次都不调）。
 */
function forcedGC() {
  if (String(process.env.WA_SECTION_MEM_GC || '') !== '1') return false;
  if (typeof global.gc !== 'function') return false;
  try { global.gc(); return true; } catch (e) { return false; }
}

// v2.666.0（R356 三段）：`WA_SECTION_MEM_SNAPSHOT=<file>` —— 读数一旦越过阈值就**只抓一次**
//   堆快照（V8 自己的格式，`node --heapsnapshot` 可读）。为什么只抓一次：快照本身很贵
//   （几百 MB 文件 + 一次完整遍历），而「活集是从哪儿涨出来的」只需要一个时间点。
//   只抓一次的判据是模块级 `snapped`，不是「文件在不在」——文件写失败也必须只试一次。
let snapped = false;
function maybeSnapshot() {
  const p = String(process.env.WA_SECTION_MEM_SNAPSHOT || '').trim();
  if (!p || snapped) return '';
  snapped = true;
  try { require('v8').writeHeapSnapshot(p); return ' · snap'; } catch (e) { return ' · snap-failed'; }
}

function note(usage) {
  const gc = forcedGC();
  const u = usage || process.memoryUsage();
  const used = mb(u.heapUsed);
  if (used < thresholdMB()) return '';
  return '  ⛁ heap ' + used + ' MB · rss ' + mb(u.rss) + ' MB / 上限 ' + limitMB() + ' MB'
    + (gc ? ' · gc' : '') + maybeSnapshot();
}

module.exports = { note, thresholdMB, limitMB, DEFAULT_RATIO };
