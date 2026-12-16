#!/usr/bin/env node
/**
 * WorldAxis tools/clock-source-scan.js (v2.666.0 / R364) — 时间源与随机源的「裸调归零」单独门禁件
 *
 * 为什么需要它（起因是现场，不是「再加一把锁」）：
 *   本仓早就把这两条纪律写成了判据 —— G19（随机源治理）与 G20（时间源治理），
 *   但它们**只活在 `tests/run.js` 的那一节里**，而那一节在本机被点名「不可单独跑」
 *   （`--only-v-section 'v2.22.0'` 实测：通过 2864 / 失败 0，收尾却是
 *   `✗ 拒绝收尾：被点名的节不可单独跑 —— v2.22.0 块：展示映射漂移（…含负向自证）`）。
 *   于是这条纪律的实际处境是：**只有当你能把 run.js 那一大节跑完时，它才成立**。
 *   上一轮记的「跑不完 ≠ 产品红」已经说清了：判据本身没问题，是承载它的运行路径不可靠。
 *   ⇒ 处置不是重写 G20（那是第二真源），而是把其中**可枚举**的那一半
 *     （「谁在裸调时间 / 谁在裸调随机」）搬到一件 0.3 秒就能单跑、能进发版门禁的件里；
 *     行为性那一半（冻结即确定、落盘字段等于虚拟时刻、守卫紧贴 fallback）留在 G20 原地。
 *
 * 两条口径：
 *   ① **判定规则逐字对齐 G20**（同一套去注释正则、同一套五分类）。两处口径漂移比不做更坏：
 *      同一份代码被一个判据说红、被另一个判据说绿时，人只会相信让自己舒服的那个。
 *   ② **不算出数来不许说通过**。`--check` 的通过条件是：扫描到了产品文件、产品文件数 > 300、
 *      并且每一类计数都真的数出来了；扫到 0 个文件时**报错退出**而不是「0 个裸调，真棒」。
 *
 * 用法：
 *   node tools/clock-source-scan.js            # 人读的一屏读数
 *   node tools/clock-source-scan.js --check    # 门禁用：裸调不为 0 / 唯一出口不唯一 ⇒ 退出码 1
 *   node tools/clock-source-scan.js --json     # 给别的工具与锁用的口径
 *   node tools/clock-source-scan.js --root DIR # 指向一份夹具树（锁里的负控制靠它，不抄仓库路径）
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ARGV = process.argv.slice(2);
function argValue(name) {
  const i = ARGV.indexOf(name);
  return i >= 0 ? ARGV[i + 1] : null;
}
const ROOT = path.resolve(argValue('--root') || path.join(__dirname, '..'));
const CHECK = ARGV.indexOf('--check') >= 0;
const JSONOUT = ARGV.indexOf('--json') >= 0;
const QUIET = ARGV.indexOf('--quiet') >= 0;

/** 产品面：与 G20 的 PROD_DIRS 同一份名单（顺序也一致）。 */
const PROD_DIRS = ['core', 'engines', 'actors', 'direction', 'render', 'compat', 'ui'];
/** 唯一允许的墙钟读取点与唯一允许的随机读取点。 */
const RAW_ALLOWED = 'core/clock.js';
const RAND_ALLOWED = 'core/rand.js';

function scanDir(relDir, out, base) {
  let ents = [];
  try { ents = fs.readdirSync(path.join(base, relDir)); } catch (e) { return; }
  ents.forEach(function (e) {
    const rel = relDir + '/' + e;
    let st = null;
    try { st = fs.statSync(path.join(base, rel)); } catch (e2) { return; }
    if (st.isDirectory()) { if (e !== 'node_modules') scanDir(rel, out, base); }
    else if (e.slice(-3) === '.js') out.push(rel);
  });
}

function listProductFiles(base) {
  const files = [];
  PROD_DIRS.forEach(function (d) { scanDir(d, files, base); });
  try {
    if (fs.statSync(path.join(base, 'index.js')).isFile()) files.push('index.js');
  } catch (e) {}
  return files.sort();
}

/**
 * 去注释。**逐字对齐 G20**：块注释整段删；行注释只在「前面不是 : ' " \ 」时删。
 * 为什么不去字符串：G20 也没去，而两处口径必须一致（见头注释①）。
 * 代价：字符串里的 `Date.now()` 会被算成一次出现 —— 那只会更严，不会放过漏改。
 * 注意：块注释**只清字符、保留换行**（不是整段删）。否则报出来的 `file:line` 是「去注释后的行号」，
 *   与编辑器里那一行对不上 —— 门禁点名点错行，比不点名更浪费人（v2.666.0 自纠：首版就是整段删，
 *   `core/rand.js` 的 `Math.random()` 在源码第 186 行，却报成第 90 行）。
 */
function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, function (m) { return m.replace(/[^\n]/g, ''); })
    .split('\n').map(function (l) { return l.replace(/(^|[^:'"\\])\/\/.*$/, '$1'); }).join('\n');
}

const RE_DECL_INLINE = /const (?:clock(?:Now|Wall)|wallNow|now) = function|function (?:now|wallNow|clockNow)\([^)]*\) \{ try \{ return WA\.clock(?:\.|\s*\?)/;
const RE_WALL_FB = /catch \(e\) \{ return Date\.now\(\); \}/;

/**
 * 逐行五分类（G20 原口径）：
 *   raw      —— core/clock.js 的 `function raw() { return Date.now(); }`（唯一出口）
 *   guard    —— 守卫的壁钟兜底；要求与 `WA.clock.` 同行或紧邻上一行
 *   ternary  —— `WA.clock ? WA.clock.xxx() : Date.now()`（装载器切片重编译场景）
 *   probe    —— `typeof Date !== 'undefined' && Date.now`（**不调用**）
 *   bare     —— 其余（必须为 0）
 * 另：`Date.random` 同理记 rnd；`Math.random()` 只允许 RAND_ALLOWED 一处。
 */
function classifyFile(rel, src) {
  const lines = stripComments(src).split('\n');
  const K = { raw: [], guard: [], guardBad: [], ternary: [], ternaryBad: [], probe: [], probeBad: [], bare: [], rnd: [] };
  let decl = 0;
  lines.forEach(function (l, i) {
    const at = rel + ':' + (i + 1);
    if (RE_DECL_INLINE.test(l) && RE_WALL_FB.test(l)) decl++;
    if (i + 1 < lines.length) {
      const head = /(?:const|let|var)\s+clock(?:Now|Wall)\s*=\s*function\s*\([^)]*\)\s*\{\s*$|function\s+(?:now|wallNow|clockNow)\s*\([^)]*\)\s*\{\s*$/.test(l)
        && /^\s*try\s*\{\s*return\s+WA\.clock(?:\.|\s*\?)/.test(lines[i + 1]);
      if (head && RE_WALL_FB.test(lines[i + 1])) decl++;
    }
    if (/Math\.random\(\)/.test(l)) K.rnd.push(at);
    if (/Date\.now\(\)/.test(l)) {
      if (rel === RAW_ALLOWED && /function raw\(\) \{ return Date\.now\(\); \}/.test(l)) { K.raw.push(at); return; }
      if (RE_WALL_FB.test(l)) {
        const ok = /WA\.clock(?:\.|\s*\?)/.test(l) || (i > 0 && /WA\.clock(?:\.|\s*\?)/.test(lines[i - 1]));
        if (ok) K.guard.push(at); else K.guardBad.push(at);
        return;
      }
      if (/WA\.clock \?/.test(l)) {
        if (/WA\.clock \? [^:]*: Date\.now\(\)/.test(l)) K.ternary.push(at); else K.ternaryBad.push(at);
        return;
      }
      K.bare.push(at + ' | ' + l.trim().slice(0, 96));
      return;
    }
    if (/Date\.now\b/.test(l)) {
      if (/typeof Date !== 'undefined' && Date\.now/.test(l)) K.probe.push(at); else K.probeBad.push(at + ' | ' + l.trim().slice(0, 96));
    }
  });
  K.decl = decl;
  return K;
}

function scan(root) {
  const base = path.resolve(root || ROOT);
  const files = listProductFiles(base);
  const acc = { raw: [], guard: [], guardBad: [], ternary: [], ternaryBad: [], probe: [], probeBad: [], bare: [], rnd: [], decl: 0 };
  files.forEach(function (rel) {
    const K = classifyFile(rel, fs.readFileSync(path.join(base, rel), 'utf8'));
    Object.keys(acc).forEach(function (k) {
      if (k === 'decl') acc.decl += K.decl;
      else acc[k] = acc[k].concat(K[k]);
    });
  });
  const rndAllowed = acc.rnd.filter(function (at) { return at.indexOf(RAND_ALLOWED + ':') === 0; });
  const rndStray = acc.rnd.filter(function (at) { return at.indexOf(RAND_ALLOWED + ':') !== 0; });
  return {
    root: base,
    files: files.length,
    raw: acc.raw,
    guard: acc.guard,
    guardBad: acc.guardBad,
    ternary: acc.ternary,
    ternaryBad: acc.ternaryBad,
    probe: acc.probe,
    probeBad: acc.probeBad,
    bare: acc.bare,
    randAllowed: rndAllowed,
    randStray: rndStray,
    decl: acc.decl,
    totals: {
      now: acc.raw.length + acc.guard.length + acc.guardBad.length + acc.ternary.length + acc.ternaryBad.length + acc.bare.length,
      guard: acc.guard.length,
      ternary: acc.ternary.length,
      probe: acc.probe.length,
      bare: acc.bare.length,
      rand: rndAllowed.length + rndStray.length
    }
  };
}

/** 判定：不算出数来不许说通过。返回 { ok, problems:[...] } */
function verdict(R) {
  const P = [];
  if (!(R.files > 300)) P.push('产品文件只扫到 ' + R.files + ' 个（< 300）——树不对或扫描面被砍，不能当作清白的读数');
  if (R.raw.length !== 1 || R.raw[0].indexOf(RAW_ALLOWED + ':') !== 0) {
    P.push('墙钟唯一出口不唯一：' + (R.raw.join('、') || '一处都没有'));
  }
  if (R.bare.length) P.push('裸调 Date.now() ' + R.bare.length + ' 处：' + R.bare.slice(0, 8).join('、'));
  if (R.guardBad.length) P.push('守卫兜底没紧贴 WA.clock. 的 ' + R.guardBad.length + ' 处：' + R.guardBad.slice(0, 8).join('、'));
  if (R.ternaryBad.length) P.push('内联三目不规范的 ' + R.ternaryBad.length + ' 处：' + R.ternaryBad.slice(0, 8).join('、'));
  if (R.probeBad.length) P.push('「Date.now」出现但既不是调用也不是能力探测的 ' + R.probeBad.length + ' 处：' + R.probeBad.slice(0, 8).join('、'));
  if (R.randAllowed.length !== 1 || R.randAllowed[0].indexOf(RAND_ALLOWED + ':') !== 0) {
    P.push('随机源唯一出口不唯一：' + (R.randAllowed.join('、') || '一处都没有'));
  }
  if (R.randStray.length) P.push('裸调 Math.random() ' + R.randStray.length + ' 处（只允许 ' + RAND_ALLOWED + '）：' + R.randStray.slice(0, 8).join('、'));
  return { ok: P.length === 0, problems: P };
}

function main() {
  const R = scan(ROOT);
  const V = verdict(R);
  R.ok = V.ok;
  R.problems = V.problems;
  if (JSONOUT) {
    process.stdout.write(JSON.stringify(R, null, 2) + '\n');
    process.exitCode = (CHECK && !V.ok) ? 1 : 0;
    return;
  }
  if (!QUIET || !V.ok) {
    console.log('时间源 / 随机源 · 产品面扫描（' + R.files + ' 个文件）');
    console.log('  Date.now() 分类：raw ' + R.raw.length + ' / guard ' + R.guard.length
      + ' / ternary ' + R.ternary.length + ' / probe ' + R.probe.length + ' / **bare ' + R.bare.length + '**');
    console.log('  守卫声明 ' + R.decl + ' · fallback ' + R.guard.length + ' · 未紧贴 ' + R.guardBad.length);
    console.log('  Math.random()：唯一出口 ' + R.randAllowed.length + '（' + (R.randAllowed[0] || '无') + '）· 越界 ' + R.randStray.length);
  }
  if (!V.ok) {
    console.log('✗ 不合格：');
    V.problems.forEach(function (p) { console.log('   · ' + p); });
  } else if (!QUIET) {
    console.log('✓ 裸调归零：墙钟只有 ' + R.raw[0] + '，随机源只有 ' + R.randAllowed[0]);
  }
  process.exitCode = (CHECK && !V.ok) ? 1 : 0;
}

if (require.main === module) main();

module.exports = { scan: scan, verdict: verdict, classifyFile: classifyFile, stripComments: stripComments, PROD_DIRS: PROD_DIRS, RAW_ALLOWED: RAW_ALLOWED, RAND_ALLOWED: RAND_ALLOWED };