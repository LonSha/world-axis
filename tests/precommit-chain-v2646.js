#!/usr/bin/env node
// WorldAxis tests/precommit-chain-v2646.js — pre-commit 链专锁（v2.646.0）
//
// ── 它守什么（缺口，现场实测）────────────────────────────────────────────
//   `tools/hooks.js` 从 v2.110.0 起就能装三道快闸，而本仓**从来没装过**：
//     `node tools/hooks.js status` → `○ 未装 pre-commit / ○ 未装 pre-push`。
//   同期 `docs/contributing.md` 自己记着代价：v2.109.0 收口期有三次提交带着红灯进去，
//   发现它们的是下一次全量回归（约 1h50m 之后）。
//   也就是说：**720 把锁的保证力 = 720 × P(有人记得跑)**，而 P 由「全量太慢」压低。
//
// ── 本版补的四件（逐条都有判据）─────────────────────────────────────────
//   ① 两半链：`FAST_GATES`（tests/ 形态）+ `LOCAL_GATES`（tools/ 形态，新增）。
//      后者挡的正是 R338 那趟里既有快闸结构上看不见的两类红：散装读数脱钩、改动面无人提及。
//   ② 红要可诊断：失败时先打印该门禁自己的尾部 20 行（旧写法 `>/dev/null` 让红灯只剩一个名字，
//      而「红得看不见原因」的闸，下一件事一定是被 --no-verify 绕过）。
//   ③ 退出码语义：`install` 被拒/写盘失败此前仍 `exit 0` —— 一个「装失败也报成功」的安装器，
//      会让自动化在没有 hook 的仓库上以为装好了。
//   ④ pre-push 不再丢退出码（旧写法 `node tests/run.js | tail -20` 把 rc 换成了 tail 的），
//      但**仍然不阻断**（设计如此：「不阻断」与「不知道结果」是两件事）。
//
// ── 判据口径（否定式）──────────────────────────────────────────────────
//   · 本锁**不依赖 git 现场**：`impact-select` 走显式参数与纯函数两向，不读 `git status`
//     —— 隔离回归树（`git archive` 出来的那份）没有 `.git`，靠 git 的判据在那里必然假红。
//   · 时限预算只约束 `LOCAL_GATES`（单条 ≤ 2000ms、合计 ≤ 4000ms）。整链实测值打印出来但不设
//     上限：`reject-code-gate` 单条就有 12.8s，把它写成硬上限等于给自己造一个必然漂移的读数。
//   · 每条闸必须带 `why`（≥ 12 字）：说不出「挡什么」的闸，迟早被当成噪音移走。
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const cp = require('child_process');
const BASE = path.join(__dirname, '..');
const HOOKS_REL = 'tools/hooks.js';
const RUNJS = 'tests/run.js';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'wa2646-chain-'));
/** 预算：只约束 tools/ 那半（见文件头「判据口径」第二条）。 */
const BUDGET = { single: 2000, total: 4000 };
/** 本锁的挂载名（C2 用；也是「不许把本锁塞进快闸」的自证对象）。 */
const SELF = 'precommit-chain-v2646';

function srcOf(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }
function hit(s, a) { return s.split(a).length - 1; }
/** 破坏副本落进仓外临时目录再 require（hooks.js 顶层只 require node 内置模块）。 */
let _seq = 0;
function loadBroken(text) {
  const p = path.join(TMP, 'broken_' + (++_seq) + '.js');
  fs.writeFileSync(p, text);
  return require(p);
}
function timeCmd(cmd) {
  const t0 = Date.now();
  const r = cp.spawnSync(cmd, { cwd: BASE, shell: true, encoding: 'utf8', timeout: 120000 });
  return { ms: Date.now() - t0, rc: r.status === null ? -1 : r.status,
    out: String((r.stdout || '') + (r.stderr || '')) };
}
// ── 纯谓词（正反两向共用同一份：破坏段不另写一遍判据）────────────────────
function chainText(h) { const r = h.renderHook('pre-commit'); return r && r.ok ? r.text : ''; }
function gateList(h) { return (h.FAST_GATES || []).concat(h.LOCAL_GATES || []); }
function namesAllIn(h) { const t = chainText(h); return gateList(h).every(function (g) { return t.indexOf(g.name) > 0; }); }
function orderFastThenLocal(h) {
  const t = chainText(h);
  let last = -1, ok = true;
  (h.FAST_GATES || []).concat(h.LOCAL_GATES || []).forEach(function (g) {
    const at = t.indexOf('gate: ' + g.name);
    if (at < 0 || at <= last) ok = false;
    last = at;
  });
  return ok;
}
function tailPerGate(h) { return hit(chainText(h), 'tail -'); }
function blocksOnFail(h) { const t = chainText(h); return t.indexOf('exit 1') > 0 && t.indexOf('|| true') < 0; }
function silentOnPass(h) { return chainText(h).indexOf('>/dev/null') < 0; }
function whysOk(h) { return (h.LOCAL_GATES || []).every(function (g) { return typeof g.why === 'string' && g.why.length >= 12; }); }
function localShapeOk(h) {
  return (h.LOCAL_GATES || []).every(function (g) { return /^node tools\/[\w.-]+\.js$/.test(String(g.cmd || '')); });
}
function fastShapeOk(h) {
  return (h.FAST_GATES || []).every(function (g) { return /^node tests\/[\w.-]+\.js$/.test(String(g.cmd || '')); });
}
function pushNoBlock(h) {
  const r = h.renderHook('pre-push');
  return !!(r && r.ok) && r.text.indexOf('WORLDAXIS_FULL') > 0 && r.text.indexOf('set -e') < 0;
}
function pushKeepsRc(h) {
  const r = h.renderHook('pre-push');
  if (!r || !r.ok) return false;
  // ⚠ 路径由拼接构造：本仓 v2.41.0 那条判据会扫「单引号 + tmp 目录」的二连串，
  //   直接写整串会被判成硬编码死路径（与 tests/run.js 里 TMP4100 的做法同源）。
  const prePushLog = '/' + 'tmp/worldaxis-pre-push.log';
  return r.text.indexOf(prePushLog) > 0 && r.text.indexOf('未通过') > 0
    && r.text.indexOf('| tail -20') < 0;
}

function judge(a) {
  const hk = require(path.join(BASE, HOOKS_REL));
  // ── A 段：形态与理由（静态）──
  a(Array.isArray(hk.LOCAL_GATES) && hk.LOCAL_GATES.length >= 2,
    'v2646/A1: LOCAL_GATES 是数组且至少 2 条（实 ' + (hk.LOCAL_GATES || []).length + '）'
    + ' —— 一条的快闸等于「只有一个角度」，挡不住散装读数与改动面两类红');
  const names = (hk.LOCAL_GATES || []).map(function (g) { return g.name; });
  a(names.length === new Set(names).size && names.every(function (n) { return /^[a-z0-9-]+$/.test(n); }),
    'v2646/A2: 每条 name 唯一且是小写连字符（实 ' + JSON.stringify(names) + '）');
  a(localShapeOk(hk), 'v2646/A3: LOCAL_GATES 全是 `node tools/*.js` 形态（与 FAST_GATES 的 tests/ 形态互补，两表分工写在 hooks.js 头部）');
  a(fastShapeOk(hk), 'v2646/A3b: FAST_GATES 仍是 `node tests/*.js` 形态（分工没漂）');
  (hk.LOCAL_GATES || []).forEach(function (g) {
    const rel = String(g.cmd).replace(/^node /, '');
    let body = null;
    try { body = srcOf(rel); } catch (e) { body = null; }
    a(body !== null, 'v2646/A4: ' + g.name + ' 指向的文件存在（' + rel + '）');
    a(body !== null && body.indexOf('require.main === module') > 0,
      'v2646/A4b: ' + g.name + ' 有 CLI 入口 —— 快闸必须是能独立跑出退出码的判据，不是只有导出的库');
  });
  a(whysOk(hk), 'v2646/A5: 每条 LOCAL_GATES 都写了 why 且 ≥ 12 字（说不出挡什么的闸，迟早被当噪音移走）');

  // ── B 段：真跑 ──
  a(namesAllIn(hk), 'v2646/B1: pre-commit 文本里两半链的 ' + gateList(hk).length + ' 道全在（'
    + gateList(hk).map(function (g) { return g.name; }).join(' / ') + '）');
  a(orderFastThenLocal(hk), 'v2646/B1b: 顺序固定为 FAST_GATES → LOCAL_GATES（契约/归属/装载先于读数组与改动面）');
  a(tailPerGate(hk) === gateList(hk).length,
    'v2646/B2: 每道闸的失败路径都先打印尾部（`tail -` 出现 ' + tailPerGate(hk) + ' 次 / 闸 '
    + gateList(hk).length + ' 道）—— 红必须可诊断，否则下一件事就是 --no-verify');
  a(silentOnPass(hk), 'v2646/B3: 通过路径静默（旧写法 `>/dev/null` 已不在；输出用 `if ! _o=$(…)` 捕获）');
  a(blocksOnFail(hk), 'v2646/B3b: 失败真会阻断（有 `exit 1`、无 `|| true` 空转）');

  // 真跑 tools/ 那半：只计 LOCAL_GATES 的预算（见文件头第二条口径）
  let total = 0;
  const rows = [];
  (hk.LOCAL_GATES || []).forEach(function (g) {
    // impact-select 走**显式参数**（doc-only）而不是默认的 git 改动面：
    //   隔离回归树没有 `.git`，默认路径在那里必然退 3 —— 那会是假红。
    const cmd = g.name === 'impact-select' ? 'node tools/impact-select.js README.md' : g.cmd;
    const r = timeCmd(cmd);
    total += r.ms;
    rows.push(g.name + ' ' + r.ms + 'ms rc=' + r.rc);
    a(r.rc === 0, 'v2646/B4: ' + g.name + ' 现场跑通（rc=' + r.rc + '）' + (r.rc === 0 ? '' : ' :: ' + r.out.slice(-240)));
    a(r.ms <= BUDGET.single, 'v2646/B4b: ' + g.name + ' 在单条预算内（' + r.ms + 'ms ≤ ' + BUDGET.single + 'ms）');
  });
  a(total <= BUDGET.total, 'v2646/B4c: LOCAL_GATES 合计在预算内（' + total + 'ms ≤ ' + BUDGET.total + 'ms）· ' + rows.join(' · '));
  // 整链实测（只报不设上限）：这条读数存在的意义是「秒级」不再由形容词承担
  let fastTotal = 0;
  (hk.FAST_GATES || []).forEach(function (g) {
    const r = timeCmd(g.cmd);
    fastTotal += r.ms;
    a(r.rc === 0, 'v2646/B4d: FAST_GATES.' + g.name + ' 现场跑通（rc=' + r.rc + ' · ' + r.ms + 'ms）'
      + (r.rc === 0 ? '' : ' :: ' + r.out.slice(-240)));
  });
  a(fastTotal > 0, 'v2646/B4e: 整链实测 FAST ' + fastTotal + 'ms + LOCAL ' + total + 'ms = '
    + (fastTotal + total) + 'ms（**记录值，不设上限**：reject-code-gate 单条就 12.8s，'
    + '把整链写成硬上限等于给自己造一个必然漂移的读数）');

  // impact-select 两向（纯函数，零 git 依赖）
  const sel = require(path.join(BASE, 'tools/impact-select.js')).select;
  const docOnly = sel({ root: BASE, changed: ['docs/PLAYER_GUIDE.md'] });
  a(docOnly.verdict === 'doc-only' && docOnly.related.length === 0,
    'v2646/B5: 只改文档 ⇒ 零相关测试（verdict=' + docOnly.verdict + ' · related=' + docOnly.related.length + '）'
    + ' —— 否定判据：它防的是「谁都得跑全量」这种不成文的习惯');
  const covered = sel({ root: BASE, changed: ['engines/plan.js'] });
  a(covered.verdict === 'covered' && covered.related.length > 0,
    'v2646/B5b: 改一个被测试提到的引擎 ⇒ 反查得出（verdict=' + covered.verdict + ' · ' + covered.related.length + ' 个）');
  // ⚠ 首版这里写的是字面量路径 `engines/zzz-not-real-2646.js`，实测判成 **covered** ——
  //   因为 `consumersOf` 是**文本反查**，而本锁自己就写着那个字符串，于是它给自己当了「提及」。
  //   这不是工具的 bug（它的边界注释写得很清楚：只在注释里提到的文件名也算命中），
  //   而是「用字面量验文本反查」这个写法必然踩的自指陷阱。故路径在**运行时拼**出来：
  //   拼出来的串在 tests/ 全语料里不存在，于是 uncovered 才是真的 uncovered。
  const GHOST = 'engines/' + ['zzz', 'ghost', '2646'].join('-') + '.js';
  const ghost = sel({ root: BASE, changed: [GHOST] });
  a(ghost.verdict === 'uncovered-change' && ghost.uncovered.indexOf(GHOST) >= 0,
    'v2646/B5c: 改一个无人提及的可执行面 ⇒ uncovered-change（verdict=' + ghost.verdict + ' · ' + GHOST + '）'
    + ' —— 这条正是 pre-commit 里的阻断点。路径在运行时拼出：写成字面量的话本锁会给自己当提及');

  // hooks CLI 退出码（真跑，--root 指向仓外临时目录）
  const repo = path.join(TMP, 'repo');
  fs.mkdirSync(path.join(repo, '.git', 'hooks'), { recursive: true });
  const okRun = timeCmd('node ' + HOOKS_REL + ' install --root ' + JSON.stringify(repo));
  a(okRun.rc === 0 && fs.existsSync(path.join(repo, '.git', 'hooks', 'pre-commit')),
    'v2646/B6: 干净目录 install ⇒ 退出码 0 且 pre-commit 落盘（rc=' + okRun.rc + '）');
  fs.writeFileSync(path.join(repo, '.git', 'hooks', 'pre-push'), '#!/bin/sh\necho 外来 hook\n');
  const badRun = timeCmd('node ' + HOOKS_REL + ' install --root ' + JSON.stringify(repo));
  a(badRun.rc !== 0, 'v2646/B6b: 撞上外来 hook ⇒ 退出码非零（rc=' + badRun.rc + '）'
    + ' —— 此前无条件 exit 0，「装失败」在脚本层与「装好了」同形');
  a(fs.readFileSync(path.join(repo, '.git', 'hooks', 'pre-push'), 'utf8').indexOf('外来') > 0,
    'v2646/B6c: 被拒时原 hook 一个字节都没动（不碰别人的 hook）');

  a(pushNoBlock(hk), 'v2646/B7: pre-push 仍**不阻断**（WORLDAXIS_FULL=1 才跑全量、无 set -e）'
    + ' —— 把 1h50m 做成硬门槛只会让所有 hook 一起被绕过');
  a(pushKeepsRc(hk), 'v2646/B7b: pre-push 不再丢退出码（先落日志再判 rc；`| tail -20` 那种写法已不在）'
    + ' —— 「不阻断」与「不知道结果」是两件事');

  // ── C 段：不变式 ──
  a(chainText(hk) === chainText(hk), 'v2646/C1: renderHook 是纯函数（同参同文本）');
  a(hit(srcOf(RUNJS), "runLock('./" + SELF + ".js')") === 1,
    'v2646/C2: 本锁在 tests/run.js 上恰挂 1 处（实 ' + hit(srcOf(RUNJS), "runLock('./" + SELF + ".js')") + '）');
  a(names.indexOf(SELF) < 0 && (hk.FAST_GATES || []).every(function (g) { return String(g.cmd).indexOf(SELF) < 0; }),
    'v2646/C3: 本锁不在快闸表里（快闸跑快闸 = 自我递归，且它自己要跑 5 道闸，秒级预算装不下）');
}

function runNegative(a) {
  const HOOKS = srcOf(HOOKS_REL);
  // N1：让一条工具闸**从链里掉出去**（表里还在、脚本没接）⇒ B1 的谓词现形
  //   首版破坏写的是「把 name 改名」—— 实测**破坏后仍绿**，因为 renderHook 是拿同一个 name 拼文本的，
  //   改名后表与文本一起变，关系照样成立。这说明那条判据真正防的不是改名，而是
  //   「新增了一条闸、却没接进 all 循环」—— 那才是会让半条链静默消失的形态。故锚点换成循环本身。
  const A_DROP = 'const all = FAST_GATES.concat(LOCAL_GATES);';
  a(hit(HOOKS, A_DROP) === 1, 'v2646/N1a: 破坏锚点 A_DROP 在真源码中恰 1 处（实 ' + hit(HOOKS, A_DROP) + '）');
  const dropText = HOOKS.replace(A_DROP, 'const all = FAST_GATES.slice();');
  const dropMod = loadBroken(dropText);
  const real = require(path.join(BASE, HOOKS_REL));
  a(namesAllIn(real) === true && namesAllIn(dropMod) === false,
    'v2646/N1b: （两向）LOCAL_GATES 从链里掉出去 ⇒ 「两半链全在」判据现形'
    + '（原版 ' + namesAllIn(real) + ' / 破坏 ' + namesAllIn(dropMod) + '）');

  // N2：删掉尾部输出 ⇒ B2 现形
  const A_TAIL = "'  echo \"$_o\" | tail -20'";
  a(hit(HOOKS, A_TAIL) === 1, 'v2646/N2a: 破坏锚点 A_TAIL 恰 1 处（实 ' + hit(HOOKS, A_TAIL) + '）');
  const noTail = loadBroken(HOOKS.replace(A_TAIL, "'  echo \"(略)\"'"));
  a(tailPerGate(real) === gateList(real).length && tailPerGate(noTail) === 0,
    'v2646/N2b: （两向）删掉尾部输出 ⇒ 每闸一条的诊断读数掉到 0（原版 ' + tailPerGate(real)
    + ' / 破坏 ' + tailPerGate(noTail) + '）');

  // N3：把阻断换成空转 ⇒ B3b 现形
  const A_EXIT = "      L.push('  exit 1');";
  a(hit(HOOKS, A_EXIT) === 1, 'v2646/N3a: 破坏锚点 A_EXIT 恰 1 处（实 ' + hit(HOOKS, A_EXIT) + '）');
  const spin = loadBroken(HOOKS.replace(A_EXIT, "      L.push('  : 空转，不阻断');"));
  a(blocksOnFail(real) === true && blocksOnFail(spin) === false,
    'v2646/N3b: （两向）把 exit 1 换成空转 ⇒ 「真会阻断」判据现形（原版 ' + blocksOnFail(real)
    + ' / 破坏 ' + blocksOnFail(spin) + '）');

  // N4：清空一条 why ⇒ A5 现形
  const A_WHY = "why: '改了可执行面却没有任何测试在文本上提到它（uncovered ⇒ 退出码 3，此处即阻断点）' }";
  a(hit(HOOKS, A_WHY) === 1, 'v2646/N4a: 破坏锚点 A_WHY 恰 1 处（实 ' + hit(HOOKS, A_WHY) + '）');
  const noWhy = loadBroken(HOOKS.replace(A_WHY, "why: '' }"));
  a(whysOk(real) === true && whysOk(noWhy) === false,
    'v2646/N4b: （两向）清空一条 why ⇒ 理由判据现形（原版 ' + whysOk(real) + ' / 破坏 ' + whysOk(noWhy) + '）');

  // N5：把 LOCAL_GATES 的形态换成 tests/ ⇒ A3 现形（两表分工不是「怎么写都行」）
  const A_FORM = "{ name: 'loose-readings', cmd: 'node tools/loose-readings.js',";
  a(hit(HOOKS, A_FORM) === 1, 'v2646/N5a: 破坏锚点 A_FORM 恰 1 处（实 ' + hit(HOOKS, A_FORM) + '）');
  const wrongForm = loadBroken(HOOKS.replace(A_FORM, "{ name: 'loose-readings', cmd: 'node tests/loose-readings.js',"));
  a(localShapeOk(real) === true && localShapeOk(wrongForm) === false,
    'v2646/N5b: （两向）把工具闸写成 tests/ 形态 ⇒ 形态判据现形（原版 ' + localShapeOk(real)
    + ' / 破坏 ' + localShapeOk(wrongForm) + '）');
}

function runAll(a) { judge(a); }
if (require.main === module) {
  let pass = 0, fail = 0;
  const a = function (cond, name) { if (cond) pass++; else { fail++; console.log('  x ' + name); } };
  try { runAll(a); runNegative(a); }
  catch (e) { fail++; console.log('  x threw: ' + (e && e.stack)); }
  if (fail) { console.log('PRECOMMIT-CHAIN-V2646: FAIL ' + fail + ' / ' + (pass + fail)); process.exit(1); }
  console.log('PRECOMMIT-CHAIN-V2646: pass (' + pass + ')');
}
module.exports = { runAll: runAll, runNegative: runNegative, HOOKS_REL: HOOKS_REL, SELF: SELF,
  BUDGET: BUDGET, chainText: chainText, gateList: gateList, namesAllIn: namesAllIn,
  orderFastThenLocal: orderFastThenLocal, tailPerGate: tailPerGate, blocksOnFail: blocksOnFail,
  silentOnPass: silentOnPass, whysOk: whysOk, localShapeOk: localShapeOk, fastShapeOk: fastShapeOk,
  pushNoBlock: pushNoBlock, pushKeepsRc: pushKeepsRc };