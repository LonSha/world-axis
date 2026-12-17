'use strict';
// WorldAxis tools/version-consistency.js — 版本锚点一致性门禁（OPV26-O3）
//
// ── 它治什么 ──────────────────────────────────────────────────────
//   版本升位要在 9 处锚点跟位：manifest.version、index.js VERSION、
//   module-registry-ledger.version、7 个 s3 历史专锁的版本白名单 + VERSION
//   正则交替。b994e69（v2.412.0）漏改 index.js VERSION；02abaca 之前
//   7 个 s3 白名单全部落后两版——两次都是「运行时全绿，账本悄悄漂移」。
//   病根：锚点分散在人工记忆里。本工具把「一致」变成机器判据。
//
// ── 判据 ────────────────────────────────────────────────────────
//   单一真源 = manifest.json 的 version。其余锚点必须与它逐字相等：
//   ① index.js `const VERSION = '<v>'`
//   ② tests/module-registry-ledger.json `"version": "<v>"`
//   ③ 每个 s3 专锁的 manifest 白名单**包含** <v>（历史白名单允许旧版本
//      在场——它们钉的是「本锁发布时的版本线」，不是「当前」）；
//   ④ 每个 s3 专锁的 index.js VERSION 正则交替**包含** <v> 的主版本段
//      （形如 |411|412|414) 的数字序列里必须含当前 minor）。
'use strict';
const fs = require('fs');
const path = require('path');
const BASE = path.join(__dirname, '..');
let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  \u2713 ' + name); }
  else { fail++; console.log('  \u2717 ' + name + (extra ? ' \u2014 ' + extra : '')); }
}
const manifest = JSON.parse(fs.readFileSync(path.join(BASE, 'manifest.json'), 'utf8'));
const V = manifest.version;
console.log('\n\u25a0 版本锚点一致性门禁（单一真源：manifest.version = ' + V + '）');
// ① index.js VERSION
const idx = fs.readFileSync(path.join(BASE, 'index.js'), 'utf8');
ok('index.js VERSION 与 manifest 一致', idx.indexOf("const VERSION = '" + V + "';") >= 0,
  'index.js 里找不到 const VERSION = \'' + V + '\';');
// ② ledger version
const ledger = JSON.parse(fs.readFileSync(path.join(BASE, 'tests/module-registry-ledger.json'), 'utf8'));
ok('module-registry-ledger version 与 manifest 一致', ledger.version === V, 'ledger=' + ledger.version);
// ③④ s3 专锁白名单与 VERSION 正则
const s3Files = fs.readdirSync(path.join(BASE, 'tests')).filter(function (f) {
  return /^s3-.*\.js$/.test(f);
});
s3Files.forEach(function (f) {
  const src = fs.readFileSync(path.join(BASE, 'tests', f), 'utf8');
  // 判据只对**确有版本锚点形态**的文件生效：文件里若根本没有「manifest 版本白名单
  //   indexOf(...) >= 0」的用法，就不该被要求含当前版本（历史锁不一定都钉版本）。
  const hasWl = /\.version\)\s*>=\s*0|indexOf\(MAN\.version\)|\.version\]\s*\.\s*some|version\)\.indexOf/.test(src);
  if (hasWl) ok(f + ' manifest 白名单含当前版本', src.indexOf("'" + V + "'") >= 0 || src.indexOf('"' + V + '"') >= 0,
    '升级版本时请把 ' + V + ' 加进本测试的版本白名单');
  // VERSION 正则交替段：形如 |411|412) 的 minor 段必须含当前 minor（仅在有该形态时查）
  const minor = V.split('.')[1];
  //   交替段任意位置含 |416 即算跟位（历史写法有 '|416|415)' 与 '|415|416)' 两种拼序，
  //   不能只看结尾 —— 否则「明明加了却判红」的假红会让下一次真漂移淹没在噪声里。
  const m = src.match(/\|4(\d\d)(?=[|)])/);
  if (m) ok(f + ' VERSION 正则含当前 minor ' + minor,
    new RegExp('\\|' + minor + '(?=[|)])').test(src),
    '升级版本时请把 |' + minor + ' 加进本测试的版本正则交替段');
});
// ⑤ run.js 入口版本钉版（OPV24-7）：__wantPin293 必须等于当前版本。
//   病史：v2.411~v2.415 五个版本只升 VERSION 不跟钉版，run.js:22839 停在 2.410.0 ——
//   全量没跑时锚点漂移无人察觉。本条把「升版只改一处」的注释口径变成机器判据。
const runSrc = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const pin = (runSrc.match(/const __wantPin293 = '([\d.]+)';/) || [])[1];
ok('tests/run.js 入口钉版 __wantPin293 与 manifest 一致', pin === V,
  'run.js 钉版=' + pin + '，当前=' + V + ' —— 升版时请同步修改 run.js 的 __wantPin293');
// ⑥ BUILD_ID 与 VERSION 同批推进（OPV24-7）：入口纪律的机器化。
//   病史：index.js:1484 的 BUILD_ID 停在 v2.411.0 提交，此后 4 个版本未跟 ——
//   「同版容灾」实际取的是旧代码。本条不验 40 位内容本身（那是 git 的职责），
//   只验「换版必换 BUILD_ID」这一条同批纪律：BUILD_ID 变更时间不得早于 VERSION 变更时间。
//
//   v2.624.0 修正（这条判据此前**从未真正跑过**）：
//     原实现用 `git log -S'const VERSION = "x.y.z"'` 找 VERSION 的引入提交 ——
//     只认**双引号**，而 index.js 写的是**单引号** ⇒ `-S` 恒空 ⇒ 外层
//     `if (bidDate && verDate)` 为假 ⇒ **整条判据静默跳过**，输出里只有一行「· 跳过」。
//     判据在场、结论缺席，比没有这条更坏：它让「同批推进」看起来一直被检查着。
//     现在：两种引号都查、取较晚的那个提交（同一版本串被两种形态写过时，晚者是现行引入点）。
//   另外补两条机器纪律：
//     · BUILD_ID 必须**解析得到真实提交**（`git log -1` 拿不到 = 这个 sha 在库里不存在，
//       那「回退源」其实是不存在的对象，比「旧代码」更糟）；
//     · N1 负控制：拿**根提交**（必然最早）复算同一条判据，它必须被判「早于」。
//       若负控制也绿，说明这条判据恒真（例如 epoch 两边都取到 0），红在负控制上而不是主判据上。
//   v2.663.0（C · 登记一条**自指成本**，本版不动判据）：
//     「BUILD_ID 提交不早于 VERSION 提交」有一个结构性结果：**提交写不了自己的 sha**，
//     所以版本提交那一刻 BUILD_ID 只能指向更早的提交 ⇒ 这条判据在版本提交之后必然红，
//     必须再补一次「跟位提交」。（v2.659.0 / v2.660.0 / v2.661.0 / v2.662.0 都是这么收的。）
//     即「每次发版两次提交」——这是自指的代价，不是失误，也不该靠放宽判据来抹平。
//     正解：把回退源从「某个 sha」换成「本版的 tag」（`...gh/LonSha/world-axis@vX.Y.Z`）。
//       tag 指向的提交本身含该版本 ⇒ 一次提交就够，且「回退源包含本版代码」的语义更强、
//       也不需要事后补一个只改一行的提交。代价是要改回退源形态与发布流程（打 tag + push --tags），
//       属于要拍板的事，故本版只登记在此，不擅自改。
const { spawnSync } = require('child_process');
const bid = (idx.match(/const BUILD_ID = '([^']+)';/) || [])[1];
ok('index.js BUILD_ID 形态是版本 tag（vX.Y.Z）', /^v\d+\.\d+\.\d+$/.test(String(bid || '')),
  '实际=' + bid + ' —— v2.664.0 起回退源用 tag，不再是提交 sha');
ok('BUILD_ID 等于当前版本 tag', bid === ('v' + V), 'BUILD_ID=' + bid + ' / 应为 v' + V);
// v2.666.0（R369）：git 面的查询回**源仓**跑。
//   为什么不是 BASE：全量回归把仓摊进隔离副本（`git archive` + `git init` + 一个 baseline 提交），
//   副本里**没有任何 tag**，于是「回退源 tag 存在」在副本里恒假 —— 那不是「tag 丢了」，
//   是「这个副本本来就不承载发布面」。源仓根由 tests/isolated-runner.js 以 WA_SOURCE_ROOT 交下来；
//   不传时（正常单跑）就是 BASE，行为逐字不变。
const GIT_ROOT = process.env.WA_SOURCE_ROOT || BASE;
function gitOut(args) {
  const r = spawnSync('git', args, { cwd: GIT_ROOT, encoding: 'utf8' });
  return (r.status === 0 && r.stdout) ? r.stdout.trim() : '';
}
function tagCommitOf(name) {
  const s = gitOut(['rev-parse', '-q', '--verify', 'refs/tags/' + name + '^{commit}']);
  return /^[0-9a-f]{40}$/.test(s) ? s : '';
}
const tagName = 'v' + V;
const tagSha = tagCommitOf(tagName);
// 回退源是 CDN 上的一条路径：tag 不存在 ⇒ `@vX.Y.Z` 就是 404。这不是「晚点补」而是「此刻不可用」，
//   所以这里当场红，而不是给一个「跳过」把自己藏起来。
ok('回退源 tag ' + tagName + ' 存在（否则 CDN @' + tagName + ' 是 404）', !!tagSha,
  '打 tag：git tag ' + tagName + ' && git push origin ' + tagName);
if (tagSha) {
  const tagIdx = gitOut(['show', tagSha + ':index.js']);
  const mVer = tagIdx.match(/const VERSION = '([\d.]+)';/);
  ok('tag 指向的提交里 VERSION 等于本版（tag 没指错提交）', !!mVer && mVer[1] === V,
    'tag 里 VERSION=' + (mVer ? mVer[1] : '(读不到)') + ' / 本版=' + V);
}
// N1 负控制：不存在的 tag 必须被判「缺失」。若它也能解析出提交，说明存在性判据恒真。
//   tag 不存在时同样要跑，否则「红」可能只是整条判据没执行。
const ghost = tagCommitOf('v0.0.0');
ok('N1 负控制：不存在的 tag（v0.0.0）被判缺失（判据非恒真）', !ghost,
  'v0.0.0 竟然解析到了 ' + ghost + ' —— 存在性判据取错了面');
// ⑦ v2.624.0：玩家面引擎（engines/player-*.js）的 `const VERSION` 全等于 manifest。
//   病史：口径一直是「碰了才抬」——只改实质动过的引擎。结果是 37 台引擎停在 2.623.0，
//   而库是 2.624.0：文件头写着「(v2.623.0)」，读的人无法判断这台引擎属于哪个发行线。
//   本批把口径改为「全量同版」：引擎的 VERSION 表示**发行线**，不表示「最近一次实质改动」。
//   代价（如实登记，并写进 ITERATION_LOG）：从此不能靠 VERSION 判断某引擎在这一版有没有改，
//   那是 `git log -- <file>` 的职责；VERSION 只回答「这份代码属于哪条发行线」。
function engineVersionMismatches(list, want) {
  const bad = [];
  list.forEach(function (rel) {
    let src;
    try { src = fs.readFileSync(path.join(BASE, rel), 'utf8'); } catch (e) { return; }
    const m = src.match(/const VERSION = '([\d.]+)';/);
    if (!m) return;          // 无 VERSION 行的引擎（engines/player-archive.js）不在本判据面内
    if (m[1] !== want) bad.push(rel + '=' + m[1]);
  });
  return bad;
}
const playerEngines = fs.readdirSync(path.join(BASE, 'engines'))
  .filter(function (f) { return /^player-.*\.js$/.test(f); })
  .map(function (f) { return 'engines/' + f; });
const engBad = engineVersionMismatches(playerEngines, V);
ok('engines/player-*.js 的 VERSION 全等于 manifest（' + playerEngines.length + ' 个文件）',
  engBad.length === 0, engBad.join(', '));
// N2 负控制：把同一批文件按「错版本」复算，必须报红 —— 否则「全等」可能只是没扫到文件。
const engBadNeg = engineVersionMismatches(playerEngines, '0.0.0');
ok('N2 负控制：错版本会被判红（扫描面非空）', engBadNeg.length > 0,
  '按 0.0.0 复算得到 0 处不符 —— 说明扫描面根本没读到 const VERSION');
console.log('\n版本锚点一致性：' + (fail ? '失败 ' + fail + ' / 通过 ' + pass : '通过 ' + pass) + ' 项' + (fail ? '' : ' \u2014 全部锚点与 manifest 同步'));
process.exit(fail ? 1 : 0);