#!/usr/bin/env node
/**
 * WorldAxis tools/orphan-test-scan.js (v2.665.0 / R351 EV-4) — 孤儿测试扫描
 *
 * ── 它要回答的问题 ────────────────────────────────────────────────────
 * `tests/` 下有多少个 `.js` 是**没有任何入口点名过**的？
 * 一个测试文件即使写满了断言，只要 `tests/run.js` 不点它、也没有别的
 * 测试 `require` 它，它在 CI 里的通过率就是 0 —— 它不会红，它只是不存在。
 *
 * ── 口径（这版把上一轮的错误口径钉死）────────────────────────────────
 * 上一轮我在对话里报过「889 个文件 / 212 个被点名 / 106 个孤儿」，三个数全错。
 * 换成本版口径后**真实读数**是：
 *     tests/*.js 总文件 890 · 内部件 1 · 候选 889 · 被点名 889 · 孤儿 0
 * 错在哪：我当时拿 `tests/x.js` 这个字符串去 `run.js` 里 grep，可 `run.js`
 * 写的是 `runLock('./x.js')` —— 前缀是 `./`，不是 `tests/`。于是：
 *   · 被点名的数被严重低估（只有极少数注释里出现完整路径的才命中）
 *   · 孤儿数被严重高估（把正常测试算成了孤儿）
 * 连带「孤儿 1（budget-source.js）」也是假的：它被三个 s3-tx 测试 require 着。
 * 所以这版改成：**按 basename 在整棵仓库的 .js 文本里找引用**，前缀不限
 * （`./`、`/`、裸引号都认），不再假设某一种写法。
 *
 * 顺带一个更值得看的读数：**被点名的 889 里有 646 个只被一处引用**，而且那一处
 * 几乎都是 `run.js`。也就是说删掉 `run.js` 里任意一行，就立刻多出一个孤儿 ——
 * 「孤儿 0」是单点结构撑出来的，不是冗余保护撑出来的。
 *
 * ── 引用来源分三类 ───────────────────────────────────────────────────
 *   1. `run.js` 的 `runLock('./x.js')` —— 主入口
 *   2. 任意其它 `.js` 的 `require('./x.js')` —— 被别的测试/工具当配件用
 *   3. `run.js` 之外的 runner（如 `run-all.js`，若存在）
 * 三类任一命中即「非孤儿」。命中数按**引用它的文件数**记，便于查「只被一处引用」的脆弱件。
 *
 * ── 为什么允许有孤儿 ─────────────────────────────────────────────────
 * 本仓存在一类**配件型测试文件**：它自己不应该被当成一个测试跑（没有
 * `module.exports = { run }`），而是给别的测试提供读数装配。现在已知的孤儿
 * 就是这种（见 KNOWN_ORPHANS）。所以判据不是「孤儿必须为 0」，而是
 * 「孤儿必须在这张表里，且表里每条都写了为什么」——新孤儿出现即红。
 *
 * 用法：
 *   node tools/orphan-test-scan.js            # 人读报告
 *   node tools/orphan-test-scan.js --json     # 机器读
 *   node tools/orphan-test-scan.js --strict   # 出现未登记的孤儿 → 退出码 1
 */

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const TESTS = path.join(ROOT, 'tests');

/**
 * 已登记的孤儿：文件名 → 为什么它不是漏挂的测试。
 * 每加一条都要写清「它被谁以 require 之外的方式使用」，否则就是在给漏挂开绿灯。
 *
 * ⚠️ 现在是**空的**，而且这是本工具第一次跑出来的真实结果，不是「暂时没查」。
 * 上一轮我在这里登记过 `budget-source.js`（口径：只认 `run.js` 点名），
 * 换成全仓 basename 引用后它立刻被排除了 —— 它被 `s3-tx2-v2166.js`、
 * `s3-tx4-v2168.js`、`s3-tx6-v2169.js` 三个测试 `require` 当读数装配件。
 * 也就是说，我上一轮报的「孤儿 1」也不是真孤儿，是我的口径第二次骗了我。
 *
 * 这条留在这里当反面教材：**登记表空着是健康的**，为了让表看起来有点内容
 * 而塞条目，比表空更糟。工具会主动检查过期条目（staleKnown），塞不进去。
 */
const KNOWN_ORPHANS = {};

/** 不当测试看、也不当孤儿的目录/文件名模式（harness、夹具、日志快照等）。 */
const NON_TEST_PATTERNS = [
  /^_/,                 // `_harness.js` 一类内部件
  /^fixture/i,          // 夹具
  /^mock/i,             // 假件
  /^helper/i,
  /\.d\.js$/            // 类型声明
];

function isNonTest(name) {
  return NON_TEST_PATTERNS.some(re => re.test(name));
}

function walkJs(dir, out) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walkJs(p, out);
    else if (e.isFile() && e.name.endsWith('.js')) out.push(p);
  }
  return out;
}

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function main(argv) {
  const STRICT = argv.includes('--strict');
  const JSON_OUT = argv.includes('--json');

  const allJs = walkJs(ROOT, []);
  const testFiles = fs.readdirSync(TESTS)
    .filter(n => n.endsWith('.js') && !isNonTest(n))
    .sort();

  // 预读全文（2150 个文件规模，几十 MB，一次性读比逐文件 re-scan 快）
  const corpus = allJs.map(p => ({
    rel: path.relative(ROOT, p).split(path.sep).join('/'),
    text: fs.readFileSync(p, 'utf8')
  }));

  const refs = {};   // basename → [{from, kind}]
  for (const f of testFiles) {
    refs[f] = [];
  }

  for (const doc of corpus) {
    for (const f of testFiles) {
      // 自己引用自己不算（自测文件里通常会有自己的名字）
      if (doc.rel === 'tests/' + f) continue;
      // 引用形式：以引号/斜杠/反引号包裹的 basename（不带 tests/ 前缀，也不要求前缀）
      const re = new RegExp('[\'"`/]' + esc(f) + '[\'"`]');
      if (re.test(doc.text)) {
        const kind = doc.rel === 'tests/run.js' ? 'run.js'
          : (doc.rel.startsWith('tests/') ? 'test' : 'tool');
        refs[f].push({ from: doc.rel, kind });
      }
    }
  }

  const named = testFiles.filter(f => refs[f].length > 0);
  const orphans = testFiles.filter(f => refs[f].length === 0);
  const nonTest = fs.readdirSync(TESTS).filter(n => n.endsWith('.js') && isNonTest(n));

  // 只被一处引用的：最脆的一批（那唯一一处删掉就变孤儿）
  const single = named.filter(f => refs[f].length === 1);

  const unregistered = orphans.filter(f => !KNOWN_ORPHANS[f]);
  const staleKnown = Object.keys(KNOWN_ORPHANS).filter(f => !orphans.includes(f));

  if (JSON_OUT) {
    console.log(JSON.stringify({
      testFiles: testFiles.length,
      nonTest: nonTest.length,
      named: named.length,
      orphans: orphans.length,
      single: single.length,
      unregistered,
      staleKnown,
      orphanList: orphans
    }, null, 2));
    return STRICT && unregistered.length ? 1 : 0;
  }

  console.log('孤儿测试扫描（v2.665.0）');
  console.log('─'.repeat(64));
  console.log('  tests/*.js 总文件      ' + (testFiles.length + nonTest.length));
  console.log('  ├ 内部件/夹具（不计）  ' + nonTest.length);
  console.log('  └ 候选测试             ' + testFiles.length);
  console.log('       被点名             ' + named.length);
  console.log('       孤儿               ' + orphans.length);
  console.log('  仅一处引用（最脆）     ' + single.length);
  console.log('');

  if (orphans.length) {
    console.log('孤儿明细：');
    for (const f of orphans) {
      const why = KNOWN_ORPHANS[f];
      console.log('  · ' + f + (why ? '  〔已登记〕' : '  〔未登记 ✗〕'));
      if (why) console.log('      ' + why);
    }
    console.log('');
  }

  if (single.length) {
    console.log('仅一处引用的测试（前 10）：');
    for (const f of single.slice(0, 10)) {
      console.log('  · ' + f + '  ← ' + refs[f][0].from + '（' + refs[f][0].kind + '）');
    }
    if (single.length > 10) console.log('  … 共 ' + single.length + ' 个');
    console.log('');
  }

  let bad = 0;
  if (unregistered.length) {
    bad++;
    console.log('✗ 未登记的孤儿 ' + unregistered.length + ' 个：' + unregistered.join(', '));
    console.log('  要么挂进 tests/run.js，要么写进 KNOWN_ORPHANS 并说明为什么它不该被点名。');
  }
  if (staleKnown.length) {
    bad++;
    console.log('✗ KNOWN_ORPHANS 里有过期条目（已不再是孤儿）：' + staleKnown.join(', '));
    console.log('  过期条目会让这张表慢慢变成垃圾桶，必须删掉。');
  }
  if (!bad) console.log('✓ 无未登记孤儿');

  return STRICT && bad ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
