#!/usr/bin/env node
/**
 * WorldAxis tools/version-carrier-scan.js (v2.665.0 / R351 EV-3) — 版本载体的**发现**（不是核对）
 *
 * ── 它和 release-manifest.js 分工在哪 ──────────────────────────────────
 *   `release-manifest.js` 有一张手写清单 `VERSION_SURFACE`，逐条写明「怎么读」，然后**核对**。
 *   这个设计是对的（宁可少认，也不许把历史注释算进来），但它有一个结构性盲点：
 *   **清单是枚举出来的**。清单里没有的载体，它永远看不见。
 *   实证（v2.664.0）：它报出三处停在 2.657.0 的载体 —— 而这三处本来就在清单里；
 *   真正的问题是前面几轮升版只跟了 `bump3.js` 覆盖的面。反过来说：
 *   如果某个载体**从来不在清单里**，那它停在哪一版都不会有人知道。
 *
 *   本工具补这一面：**扫**出「形态上像版本位」的位置，与清单求差集，把「清单外候选」列出来。
 *   平时它不判红（是不是版本位要人拍板）；加 `--strict` 时，清单外且停在旧版本的一律记红，
 *   给发版门禁用 —— 那是真正「没有任何门禁看得见」的盲区。
 *
 * ── 口径（否定式）──────────────────────────────────────────────────
 *   · 不把「历史上提到过」算进来：`v2.524.0 跟位：…` 这类**带 v 前缀的叙述**一律跳过
 *     （那是历史注释，改它就是篡改历史 —— 与 release-manifest 的同一条纪律）。
 *   · 不扫 `archive/`、`ITERATION_LOG.md`、`.git`：那里本来就该有旧版本号。
 *   · 只认**产品版本位**：`index.js` 的 VERSION / BUILD_ID、JSON 的 `"version"` 字段、md 台账行。
 *     `engines/*.js` 里的 `const VERSION` 是**模块自述版本**（`registerModule(…, { ver })`），
 *     不是产品版本 —— 第一版没排除它，扫出 298 处「漏跟位」，全是误报。
 *
 * 用法：
 *   node tools/version-carrier-scan.js            # 人读：清单外候选 + 位置
 *   node tools/version-carrier-scan.js --strict   # 判红：清单外盲区必须为 0（发版门禁用）
 *   node tools/version-carrier-scan.js --all      # 连清单内的一起列（核对清单是否还有效）
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const ARGV = process.argv.slice(2);
const ALL = ARGV.indexOf('--all') >= 0;
const STRICT = ARGV.indexOf('--strict') >= 0;

/** 当前版本：唯一来源是 index.js 的 VERSION（不读 manifest，免得两处不一致时以错为准）。 */
function currentVersion() {
  try {
    const m = /const VERSION = '([0-9]+\.[0-9]+\.[0-9]+)'/.exec(
      fs.readFileSync(path.join(ROOT, 'index.js'), 'utf8'));
    return m ? m[1] : null;
  } catch (e) { return null; }
}

/** 已登记的载体（与 release-manifest.js 的 VERSION_SURFACE 同一份名单，这里只取 file 字段）。 */
function registeredFiles() {
  const out = {};
  try {
    const src = fs.readFileSync(path.join(ROOT, 'tools/release-manifest.js'), 'utf8');
    const block = src.slice(src.indexOf('const VERSION_SURFACE'), src.indexOf('];', src.indexOf('const VERSION_SURFACE')));
    const re = /file:\s*'([^']+)'/g;
    let m;
    while ((m = re.exec(block))) out[m[1]] = true;
  } catch (e) { /* 读不到就当全都没登记 —— 只会多报，不会漏报 */ }
  return out;
}

const SKIP_DIR = { '.git': 1, node_modules: 1, archive: 1 };
const SKIP_FILE = { 'ITERATION_LOG.md': 1, 'CHANGELOG.md': 1 };

const PATTERNS = [
  { kind: 'json:version', re: /"version"\s*:\s*"(\d+\.\d+\.\d+)"/g },
  { kind: 'js:VERSION', re: /const VERSION = '(\d+\.\d+\.\d+)'/g, only: 'index.js' },
  { kind: 'js:BUILD_ID', re: /const BUILD_ID = 'v(\d+\.\d+\.\d+)'/g, only: 'index.js' },
  { kind: 'md:台账version', re: /台账\s*version\s*[：:]\s*`?(?:v)?(\d+\.\d+\.\d+)/gi }
];

/** 历史叙述的形态：整行里带叙述词 ⇒ 跳过。
 *  为什么按行判：`v2.524.0 跟位：…` 与 `"version": "2.524.0"` 的区别不在数字，在**整行的语义**。 */
const NARRATIVE = /(跟位|已改|旧值|停在|历史|此前|当时|以前|v[0-9]+\.[0-9]+\.[0-9]+\s*(跟位|起|之后|以前))/;

/** 已知豁免：形态像版本位、但**不是产品版本面**。每条必须写清「为什么不是」——
 *  写不出理由的就该跟位，不许拿豁免当消音器。
 *
 *  ⚠ 这张表本身暴露出一处**口径不一致**（记为 R351 的发现，不在本版改）：
 *  五本台账（module-registry / consumer / evidence / dead-export / ns-consumer）的 `version`
 *  = **产品版本**（必须跟位，已在 release-manifest 清单里）；而下面这几个台账的 `version`
 *  = **台账自身的修订版本**（不跟位）。同一个字段名两种含义，只靠文件名区分 ——
 *  人读代码时没有任何线索能分辨。将来动这块，正解是拆成 `productVersion` / `schemaVersion`。 */
const EXEMPT = {
  'tests/reject-code-ledger.json': '每个拒收码的**首次出现版本**，是历史记录，不是产品版本位',
  'tests/readings-v2106.js': '负控制夹具里的假版本号（9.9.9 / 2.9.9），故意不合法',
  'tests/u9-fact-report-v2190.js': '同上，负控制夹具',
  'tests/opv29-z5-27-v2529.js': '同上，负控制夹具',
  // v2.665.0+1（R352）：以下五条**已删** —— 它们不再靠文件名豁免，而靠台账自己声明的
  //   `"versionKind": "ledger"` 分流（见 main() 里的 ledgerKind）。留下这行是为了让
  //   「为什么少了五条」有据可查：豁免从「扫描器记得哪些文件特殊」变成「文件自己说它是哪一种」。
  //   tests/dead-table-triage.json · tests/field-liveness-ledger.json · tests/loose-readings.json
  //   tests/mock-boundary-ledger.json · tests/phrase-coverage-ledger.json
  'tests/v10-eighteen-acceptance.json': '验收记录：记的是「当时在哪一版验收的」，历史事实，不该改',
  'tests/v10-host-acceptance.json': '同上（另有一处 1.19.0 是**宿主** SillyTavern 的版本）',
  'tests/v10-r3-acceptance.json': '同上',
  'tests/v8-host-acceptance.json': '同上'
};

function walk(dir, out) {
  let list = [];
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
  for (const e of list) {
    if (SKIP_DIR[e.name]) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { walk(p, out); continue; }
    if (SKIP_FILE[e.name]) continue;
    const ext = path.extname(e.name);
    if (!['.json', '.js', '.md'].includes(ext)) continue;
    out.push(p);
  }
  return out;
}
function main() {
  const V = currentVersion();
  if (!V) { console.log('✗ 读不到 index.js 的 VERSION，不做任何结论'); return 1; }
  const files = walk(ROOT, []);
  const reg = registeredFiles();
  // v2.665.0+1（R352，无人值守队列 #2）：`versionKind` 数据驱动。
  //   此前「哪些台账的 version 不是产品版本位」靠 EXEMPT 里的五条硬编码文件名
  //   （都写着「台账自身的修订版本」），这份知识漂在扫描器里，而**台账自己不知道自己是哪一种**。
  //   现在每本台账显式声明 `"versionKind": "product" | "ledger"`：
  //     · product ⇒ 必须跟位，是本扫描要监视的载体；
  //     · ledger  ⇒ 该台账自身的修订版本，不跟产品升版 ⇒ 它的 version 命中直接记账为「按声明豁免」。
  //   这样「哪本该跟位」由台账自己回答，扫描器不再持有第二份清单。
  const kindCache = {};
  function ledgerKind(rel) {
    if (rel in kindCache) return kindCache[rel];
    let k = null;
    if (/\.json$/.test(rel)) {
      try { const o = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8')); k = o && o.versionKind ? String(o.versionKind) : null; } catch (e) { k = null; }
    }
    kindCache[rel] = k;
    return k;
  }
  const byKind = { product: 0, ledger: 0 };
  const hits = [];
  for (const abs of files) {
    const rel = path.relative(ROOT, abs).split(path.sep).join('/');
    let text = '';
    try { text = fs.readFileSync(abs, 'utf8'); } catch (e) { continue; }
    const lines = text.split('\n');
    for (const p of PATTERNS) {
      if (p.only && rel !== p.only) continue;     // index.js 专属形态，别的文件里同形不算版本位
      p.re.lastIndex = 0;
      let m;
      while ((m = p.re.exec(text))) {
        const val = m[1];
        const lineNo = text.slice(0, m.index).split('\n').length;
        const line = lines[lineNo - 1] || '';
        if (NARRATIVE.test(line)) continue;
        // 台账自己声明的口径：ledger 类不算产品版本位
        const lk = ledgerKind(rel);
        if (lk === 'ledger') { byKind.ledger++; continue; }
        if (lk === 'product') byKind.product++;
        hits.push({ rel: rel, line: lineNo, kind: p.kind, val: val, stale: val !== V, reg: !!reg[rel] });
      }
    }
  }
  console.log('   · 按台账声明分流：product 命中 ' + byKind.product + ' 处 · ledger 命中 ' + byKind.ledger + ' 处（后者不跟位，记账豁免）');


  const exempted = hits.filter(function (h) { return !!EXEMPT[h.rel]; });
  const live = hits.filter(function (h) { return !EXEMPT[h.rel]; });
  const stale = live.filter(function (h) { return h.stale && !h.reg; });
  const staleReg = live.filter(function (h) { return h.stale && h.reg; });
  const sameUnreg = live.filter(function (h) { return !h.stale && !h.reg; });

  console.log('版本载体扫描 · 当前 ' + V + ' · 扫了 ' + files.length + ' 个文本文件');
  console.log('命中版本位 ' + hits.length + ' 处 · 已豁免 ' + exempted.length + ' 处'
    + '（理由见 EXEMPT）· 待判 ' + live.length + ' 处（其中清单外 ' + (stale.length + sameUnreg.length) + '）');

  console.log('\n■ 清单外且**停在旧版本**（这是真盲区：没有任何门禁看得见它）');
  if (!stale.length) console.log('  （无）');
  stale.forEach(function (h) { console.log('  ✗ ' + h.rel + ':' + h.line + '  ' + h.kind + ' = ' + h.val + '（当前 ' + V + '）'); });

  console.log('\n■ 清单外但已是当前版本（形态像版本位；要不要收进清单，由人拍板）');
  if (!sameUnreg.length) console.log('  （无）');
  sameUnreg.slice(0, 25).forEach(function (h) { console.log('  · ' + h.rel + ':' + h.line + '  ' + h.kind); });
  if (sameUnreg.length > 25) console.log('  …另有 ' + (sameUnreg.length - 25) + ' 处');

  if (ALL) {
    console.log('\n■ 清单内且停在旧版本（这些 release-manifest 会报）');
    if (!staleReg.length) console.log('  （无）');
    staleReg.forEach(function (h) { console.log('  ! ' + h.rel + ':' + h.line + ' = ' + h.val); });
  }

  // 平时不判红：产出的是候选表，判定在 release-manifest（清单内）与人的 review（清单外）。
  // `--strict`：清单外且停在旧版本必须为 0 —— 那是真盲区，发版门禁要能拦住。
  if (STRICT && stale.length) {
    console.log('\n✗ --strict：清单外仍有 ' + stale.length + ' 处停在旧版本（上面的真盲区）');
    return 1;
  }
  return 0;
}

process.exitCode = main();