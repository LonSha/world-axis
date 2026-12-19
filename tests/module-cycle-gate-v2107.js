'use strict';
/**
 * tests/module-cycle-gate-v2107.js — 模块依赖静态图（计划一 #20）四段专锁。
 *   A 静态契约：导出面形状、五张登记面形态、形态表不许放宽、锚点纯度。
 *   B 运行时：真跑 module-cycle-gate，拿现场读数（覆盖率 / 三类边 / 恒等式 / 交叉验证）。
 *   C 不变式：判据纯只读（连调不变量、不改被取证文件）。
 *   N 负控制：**真源码破坏 → 装载破坏副本 → 在副本上重跑同款真判据**。
 *
 * 为什么负控制走「装载破坏副本」而不是改真文件：本门禁要治的病之一正是
 *   「0 条边」与「扫描器全瞎了」长得一模一样；若验证判据真会现形要靠改真文件，
 *   验证者自己就成了新的风险源。副本装载用 vm.runInNewContext 包 CommonJS 外壳，
 *   `__dirname` 指到 tests/，故相对 require 与 path.join(__dirname,'..') 照原样工作
 *   （这是「装载」而不是「字符串匹配」：破坏必须在**真模块**上现形）。
 *
 * 本锁自证（H 系列口径）：
 *   H5 每个锚点字面量在其目标文件里恰中 1 次、且在本文件里恰声明 1 次（缺失与重复同罪）。
 *   H6 判据两向自证：原版上必须为真（A/B 组），破坏副本上必须为假（N 组）；
 *      且每处破坏必须**真的改变源码**（breakOnce 会抛，不许静默）。
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const BASE = path.join(__dirname, '..');
const SELF_REL = 'tests/module-cycle-gate-v2107.js';
const MOD_REL = 'tests/module-cycle-gate.js';
const RUN_REL = 'tests/run.js';
const LEDGER_REL = 'tests/module-registry-ledger.json';

/**
 * 统一锚点表（{rel, txt}；txt 在目标文件里恰中 1 次）。
 * 一律取**不含反斜杠**的行首片段——含非换行反斜杠的锚点在统一纯度口径下结构性不可满足（R87 H7）。
 */
const ANCHORS = {
  aAlias: { rel: MOD_REL, txt: 'const ALIAS_RE = (function () {' },
  aExternal: { rel: MOD_REL, txt: 'const EXTERNAL = {};' },
  aEntry: { rel: MOD_REL, txt: 'const ENTRY_NS = {' },
  aSkip: { rel: MOD_REL, txt: 'if (refs[rel] !== undefined) return;' },
  aOrder: { rel: MOD_REL, txt: 'if (pi > ci) orderViolation.push(' },
  aAlive: { rel: MOD_REL, txt: 'scanAlive: g.coverage.nsProvided > 0' },
  aLeak: { rel: MOD_REL, txt: 'const deadNs = Object.keys(g.nsOwner).filter(' },
  aWire: { rel: RUN_REL, txt: "const mcg = require('./module-cycle-gate.js');" }
};

/** 现场破坏：**全部**出现处一次改掉（字符串版 replace 只改第一处——v2.105.0 的 D2 教训）。 */
function allReplace(src, from, to) { return src.split(from).join(to); }

function rd(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

/** 真源码破坏，并证明破坏真的发生（没打中 ⇒ 抛，不许静默）。 */
function breakOnce(src, from, to, label) {
  const out = allReplace(src, from, to);
  if (out === src) throw new Error('破坏未生效（锚点没打中）:: ' + label + ' :: ' + from);
  return out;
}

/** 装载破坏副本（CommonJS 外壳 + 原目录 __dirname）。 */
function loadCopy(rel, src) {
  const dir = path.dirname(path.join(BASE, rel));
  const m = { exports: {} };
  // require 解析必须与 Node 同规矩：裸模块名（fs / path / vm）走模块查找，
  // 只有相对路径才补 dir。若一律 path.resolve(dir, p)，`fs` 会被拼成 <dir>/fs ⇒
  // Cannot find module（副本装载失败会被误读成「判据在破坏下也没反应」）。
  const req = function (p) {
    if (p.charAt(0) !== '.') return require(p);
    return require(path.resolve(dir, p));
  };
  // shebang 不是合法 JS：包进 CommonJS 外壳后 `#!...` 会变成 SyntaxError
  // （Invalid or unexpected token），而 `.js` 带 shebang 本身是对的（可执行入口）。
  // 装载副本前必须先剥掉——本锁锚点一律取函数体/常量区，不取首行，故此剥离不影响破坏落点。
  const body = src.replace(/^#![^\n]*\n/, '');
  const fn = vm.runInNewContext(
    '(function (module, exports, require, __filename, __dirname) {\n' + body + '\n})',
    { console: console, process: process, Buffer: Buffer });
  fn(m, m.exports, req, path.join(BASE, rel), dir);
  return m.exports;
}

/** 锚点纯度（H5）。 */
function auditAnchors(A) {
  const self = rd(SELF_REL);
  Object.keys(ANCHORS).forEach(function (k) {
    const a = ANCHORS[k];
    const nTarget = rd(a.rel).split(a.txt).length - 1;
    const nSelf = self.split(a.txt).length - 1;
    A(nTarget === 1, 'A5 锚点 ' + k + ' 在 ' + a.rel + ' 里恰 1 次（实 ' + nTarget + '）');
    A(nSelf === 1, 'A5 锚点 ' + k + ' 在本锁里恰声明 1 次（实 ' + nSelf + '，缺失与重复同罪）');
  });
}

/** 造一份最小假产品面（负控制用：不改真文件，全部走 opt.read 注入）。 */
function fakeProduct(over) {
  const d = {
    'index.js': 'const WA = (function () { return (typeof G !== "undefined" ? (G.WorldAxis = G.WorldAxis || {}) : {}); })();\n',
    'core/a.js': "const WA = window.WorldAxis = window.WorldAxis || {};\nWA.alpha = function () {};\nWA.beta = 1;\nWA.alpha();\n",
    'core/b.js': 'const WA = (window.WorldAxis = window.WorldAxis || {});\nWA.gamma = 1;\nWA.alpha();\n'
  };
  return Object.assign(d, over || {});
}

function runAll(A) {
  const S = rd(MOD_REL);
  const M = require('./module-cycle-gate.js');

  // ── A 静态契约 ──
  const EXPORTS = ['scan', 'audit', 'summary', 'loadOrder', 'loadOrderSrc', 'productFiles',
    'acyclic', 'readLedger', 'EXTERNAL', 'ENTRY_NS', 'UI_NS', 'CONTRACT_NS', 'SELF_REF_NS',
    'NS_FACE_EXPECT', 'ALIAS_HOST_NS', 'OPTIONAL_NS', 'EXTERNAL_PREFIX', 'NS_FIELD_MAP', 'ALIAS_RE', 'LEDGER'];
  const keys = Object.keys(M).sort();
  A(keys.join(',') === EXPORTS.slice().sort().join(','),
    'A1 导出面恰为 ' + EXPORTS.length + ' 项（实 ' + keys.length + '：' + keys.join(',') + '）');
  // 形态表必须**真宽**（三种 alias 形态都在同一正则里）
  A(M.ALIAS_RE instanceof RegExp && !M.ALIAS_RE.global,
    'A2 ALIAS_RE 是正则且非全局（逐文件 match 用）');
  const reSrc = M.ALIAS_RE.source;
  A(reSrc.indexOf('\\(?') >= 0 && reSrc.indexOf('\\)?') >= 0,
    'A2b ALIAS_RE 允许外层括号（第二种形态：const WA = (window.WorldAxis = ...));');
  A(reSrc.indexOf('WorldAxis') >= 0 && reSrc.indexOf('\\|\\|') >= 0,
    'A2c ALIAS_RE 认 `HOST.WorldAxis || {}` 本体（宿主变量名不限，第三种形态靠它兜）');
  // 五张登记面必须是对象（逐条理由表）
  ['EXTERNAL', 'ENTRY_NS', 'UI_NS', 'CONTRACT_NS', 'SELF_REF_NS'].forEach(function (t) {
    A(M[t] && typeof M[t] === 'object' && !Array.isArray(M[t]),
      'A3 ' + t + ' 是「名字 -> 理由」的对象表（不是数组：每条必须给理由）');
  });
  A(Object.keys(M.CONTRACT_NS).length >= 1 && M.CONTRACT_NS.digest,
    'A3b digest 的跨文件替换已登记在 CONTRACT_NS 并附理由（try/finally 成对，不是第二个提供方）');
  A(Object.keys(M.EXTERNAL).length === 0,
    'A4 EXTERNAL 显式为空 —— 本仓没有「由宿主提供、且以 A.ns 形态被读」的外名'
    + '（别名宿主名走 ALIAS_HOST_NS，不进这条判据）');
  A(M.EXTERNAL_PREFIX.length === 0,
    'A4b EXTERNAL_PREFIX 为空 —— 不放宽到「凡下划线一律放行」（那是掩盖而非覆盖）');
  A(Object.keys(M.NS_FACE_EXPECT).length === 3
    && Array.isArray(M.NS_FACE_EXPECT.onlyStatic) && Array.isArray(M.NS_FACE_EXPECT.onlyLedger)
    && Array.isArray(M.NS_FACE_EXPECT.internalPrefixed),
    'A4c ns 面差集的三张登记面齐备（onlyStatic / onlyLedger / internalPrefixed）');
  // 边界必须真写在实现里
  A(S.indexOf('EXTERNAL_PREFIX.some') >= 0, 'A6 外名前缀真的参与了「未提供」判定');
  A(S.indexOf('if (rel.indexOf(\'ui/\') === 0) return false;') >= 0,
    'A6b notInOrder 跳过 ui/（UI 层由运行时外壳挂载，不进 LOAD_ORDER）');
  A(S.indexOf(ANCHORS.aLeak.txt) >= 0 && S.indexOf('return !readAll[ns];') >= 0,
    'A6c 零读 ns 的判据按 readAll（产品源面读集合）而不是「文件里出现过」');
  A(S.indexOf('恒等式') >= 0 && S.indexOf('覆盖率') >= 0,
    'A7 summary 同时给出覆盖率与恒等式态（缺一都无法区分「真没有」与「瞎了」）');
  A(S.indexOf('if (mods) {') >= 0 && S.indexOf('refUnseen: true') >= 0,
    'A8 账本有 requires 而静态面没扫到时不许静默丢边（补 refUnseen）');
  A(S.indexOf("if (!led) return false;") >= 0 || S.indexOf('ledNs[ns]') >= 0,
    'A9 ns 面差集读账本（账本不可用时整面跳过）');
  auditAnchors(A);

  // ── B 运行时（现场真跑） ──
  const a = M.audit();
  // v2.140.0（F1 防全知闸门）：新增 engines/noesis.js（noesis 命名空间）⇒ 文件面 165 → 167、
  //   解析出别名 165 → 167、有引用 163 → 164（零引用仍恰 core/input-guard.js / core/sanitize.js
  //   两个声明过的纯函数基元——noesis 读 store（登记自己）故有引用，不落零引用名单）。
  //   现场读数由 M.audit() 采，非估算；增量逐条可核（+1 文件、+1 别名、+1 有引用）。
  // v2.141.0（F2）：新增 engines/lifeline.js（lifeline 命名空间）⇒ 文件面 167 → 167、
  //   解析出别名 167 → 167、有引用 164 → 165（零引用仍恰 core/input-guard.js / core/sanitize.js
  //   两个声明过的纯函数基元——lifeline 读 store（登记自己）故有引用，不落零引用名单）。
  // v2.142.0（F3）：新增 engines/perspective-lock.js（perspective 命名空间）⇒ 文件面 167 → 168、
  //   解析出别名 167 → 168、有引用 165 → 167（零引用仍恰 core/input-guard.js / core/sanitize.js
  //   两个声明过的纯函数基元 —— perspective-lock 读 store（登记自己）故有引用，不落零引用名单）。
  //   现场读数由 M.audit() 采，非估算；增量逐条可核（+1 文件、+1 别名、+1 有引用）。
  // v2.153.0（RX5+RX6）：新增 engines/plot-gauge.js 与 engines/branch-tree.js ⇒
  //   文件面 176 → 178、解析出别名 176 → 178、有引用 174 → 176（两模块都读 store（登记自己）
  //   故有引用，零引用仍恰 core/input-guard.js / core/sanitize.js 两个声明过的纯函数基元）。
  // v2.154.0（RX4+RX7）：新增 engines/world-bridge.js 与 engines/eco-audit.js ⇒
  //   文件面 178 → 180、解析出别名 178 → 180、有引用 176 → 178（两模块都读 store（登记自己）
  //   故有引用，零引用仍恰 core/input-guard.js / core/sanitize.js 两个声明过的纯函数基元）。
  // v2.165.0（TX1）：新增 engines/diplomacy.js ⇒ 文件面 185 → 186、解析出别名 185 → 186、
  //   有引用 183 → 184（diplomacy 读 store（登记自己）故有引用；零引用名单不变）。
  // v2.167.0（TX2）：新增 engines/agency.js ⇒ 文件面 186 → 187、解析出别名 186 → 187、
  //   有引用 184 → 185（agency 读 store/plan/act/life 故有引用；零引用名单不变）。
  // v2.187.0（E4）：新增 engines/campaign.js ⇒ 文件面 207 → 208、解析出别名 207 → 208、
  //   有引用 205 → 206（campaign 读 store / settingsBus / inputGuard / worldBlueprint /
  //   diplomacy / factionGraph / freight 七个 ns，故「有引用」）。
  // v2.192.0（U5）：新增 engines/reject-recovery.js（rejectRecovery 命名空间），它尾部调 WA.registerModule 登记自己 ⇒ 文件面 216 → 217、解析出别名 216 → 217、有引用 214 → 215、装载期边 106 → 107（合计 1777 → 1778）；它不读任何既有 ns（只用 registerModule 登记）⇒ 调用期 1671 不变；命名空间面：静态提供方 249 → 250、账本 211 → 212、读面 224 不变（rejectRecovery 的读者是专锁与核对器，静态扫描下不进读面 —— 与既有 static-only 差同性质）。
  // v2.193.0（第二批 · U1）：新增 engines/beat-facade.js（beatFacade 命名空间），它尾部调 WA.registerModule 登记自己 ⇒ 文件面 217 → 218、解析出别名 217 → 218、有引用 215 → 216、装载期边 107 → 108；它不在装载期读任何 ns，但**在调用期**读四个家族成员（beatReport / planAudit / beatLedger / genGate）与 rejectRecovery，并在 tool-diag 的诊断表里被登记 ⇒ 调用期 1671 → 1674、合计 1778 → 1782；LOAD_ORDER 216 → 217；命名空间面：静态提供方 250 → 251、账本 212 → 213（由 module-registry-gate --update 重写）、读面 224 → 225（beatFacade 在 tool-diag 被真读）。
  // v2.194.0（第三批 · U2 批次①）：跨模块链接线 —— 无新文件、无新命名空间；两条调用期边：
  //   operations → commit（chain / step）与 diplomacy → commit（inflight / active）
  //   ⇒ 调用期 1674 → 1676、合计 1782 → 1784；装载期 108 不变（两模块本就在装载期读 store）。
  // v2.228.0(N10):新增 engines/retrieval.js(retrieval 命名空间),它尾部调 WA.registerModule
  //   登记自己 ⇒ 文件面 228 → 229、解析出别名 228 → 229、有引用 226 → 227;装载期边 116 → 117
  //   (registerModule 由 store 提供);调用期 1789 → 1800(它读 store/clock/causal/chrono/
  //   history-search/injectBudget 六个 ns,并新增一个命名空间面);
  //   LOAD_ORDER 227 → 228(见 A10 与 orderLen 回填)。
  // v2.229.0(N11 + N10 收口):现场逐条 diff(HEAD 树 vs 工作区,取 scan().edges 的
  //   (from, ns, kind) 三元组、集合去重)实测恰好 **14 条新增、0 条消失**,全部为调用期边:
  //     · engines/retrieval.js 读 9 个 ns(store / clock / causal / chrono / historySearch /
  //       injectBudget / log / settingsBus / __settingsRegs);
  //     · engines/tool-diag.js 新增读 gauge 与 retrieval(secGauge / secRetrieval 两节);
  //     · engines/word-budget.js 新增读 reasoning(count 走 officialOnly 单一真源);
  //     · render/inject.js 与 ui/panel.js 各新增读 retrieval(注入块与面板读数页)。
  //   装载期 117 不变(实测:HEAD 树同为 117 —— N10 注释里记的 116 与现场不符,
  //   本版以实测回填:差全在调用期,不在装载期)。
  // v2.230.0（拓展 N12 收口）：本门禁四组期望值**逐条按现场实测回填** ——
  //   此前它们停在 v2.203.0 时代（229/229/227 · 117+1803=1920 · orderLen 228 · 267/222/240），
  //   而现场已推进到 255/255/253 · 146+1964=2110 · 254 · 292/248/267。
  //   为什么必须回填而不是「放宽成 >=」：本门禁验的是**静态图的读数面**，
  //   放宽下限会让「新增文件忘了入图」与「新增 ns 忘了登记账本」静默通过 —— 那正是它防的两件事。
  //   真相源：本文件 runB 里的 `scan()` 现场复算；回填口径与 v2.203.0 那次相同（实测回填，不改判据形态）。
  // v2.277.0（V7 OPV7-1）：**新增一个引擎文件** engines/intake-dispatch.js（intake 命名空间）
  //   ⇒ 文件面 326 → 327、解析出别名 326 → 327、有引用 324 → 325、LOAD_ORDER 325 → 326、
  //   命名空间三面 367/320/329 → 367/321/330（差仍 46：intake 三面同时长）。
  //   装载期边 195 **不变**（intake-dispatch 不调 registerModule）；调用期 2520 → **2524**（+4）：
  //     · engines/backstage.js → intake（分发器唯一调用方，两处：run 与「有没有装」的探测）
  //     · engines/intake-dispatch.js → __settingsRegs / log / settingsBus（三处本就同族，集合去重后 3 条）
  //   ⚠ 本版在这里**先踩过一次判据**：分发器初版把别名写成
  //     `const WA = (typeof window !== 'undefined' ? window.WorldAxis : global.WorldAxis) || ...`，
  //     而 ALIAS_RE 只认 `const X = (HOST.WorldAxis = HOST.WorldAxis || {})`（仓内 326 个文件的统一写法）。
  //     后果不是「多一条红」，是**整条链读歪**：本文件既不进提供方（`intake` 落 nsLedger-only 漂移），
  //     也不进引用方，于是 backstage.js 读 intake 变成「读了一个没人提供的 ns」（B9 problems 2）。
  //     修法不是放宽 ALIAS_RE（那是把判据改弱），是把源码改回仓内统一形态 —— 判据没动，源码动了。
  // v2.280.0（V7 OPV7-4）：**新增一个引擎文件** engines/write-contract.js（writeContract 命名空间）
  //   ⇒ 文件面 327 → 328、别名 327 → 328、有引用 325 → 326、LOAD_ORDER 326 → 327、
  //   命名空间三面 367/321/330 → 368/322/331（差仍 46：三面同时长）。
  //   装载期 195 **不变**（不调 registerModule）；调用期 2526 → **2531**（+5，逐条可核）：
  //     · engines/write-contract.js → settingsBus（settingsBus.read / normalize / saveOrThrow，
  //       集合去重后 1 条）
  //     · engines/write-contract.js → clock（读写时刻，1 条）
  //     · engines/tool-diag.js → writeContract（诊断节 secWriteContract，1 条）
  //     · ui/panel.js → writeContract（wcLine 提示行，1 条）
  //     · engines/write-contract.js → __settingsRegs（自注册，与全仓同形态，1 条）
  //   五条全部是调用期边：本模块装载期零上游读。
  // v2.281.0（V7 OPV7-6）：**新增一个引擎文件** engines/playable-seed.js（playableSeed 命名空间）
  //   ⇒ 文件面 328 → 329、别名 328 → 329、有引用 326 → 327、LOAD_ORDER 327 → 328、
  //   命名空间三面 368/322/331 → 369/323/332（差仍 46：三面同时长）。
  //   装载期 195 → **196**（+1：尾调 WA.registerModule，registerModule 由 store 提供 —— 与仓内统一形态一致）。
  //   调用期 2531 → **2544**（+13，逐条可核）：
  //     · engines/playable-seed.js → store / clock / settingsBus / log / __settingsRegs（自身装载与记账，5 条）
  //     · engines/playable-seed.js → life / bonds / org / evolution / playableBlueprint（读蓝图与调四个真写口，5 条）
  //     · engines/playable-blueprint.js → evolution（applyFactions，势力真源改走唯一合法写口，1 条）
  //     · engines/playable-blueprint.js → playableSeed（installSample 末尾播种，1 条）
  //     · engines/tool-diag.js → playableSeed（诊断节 secPlayableSeed，1 条）
  //     · ui/panel.js → playableSeed（播种读数行与两个按钮，1 条）
  //   ⚠ 本版在这里**再次**踩到 v2.277.0 记过的同一条坑：playable-seed 初稿的别名写法若不套
  //     `const WA = (HOST.WorldAxis = HOST.WorldAxis || {})`，本文件既不进提供方也不进引用方，
  //     而 blueprint 读 playableSeed 会变成「读了一个没人提供的 ns」。修法同上：改源码，不放宽 ALIAS_RE。
  // v2.287.0（EXV7-3 情报网）：本轮新增情报网产品消费链仅接入既有 engines/intel.js，
  //   不新增模块文件；但版本面已吸收此前尚未回填的工作区模块，因此现场基线为
  //   文件/别名/有引用 331/331/329。这里钉现场读数，不放宽覆盖率判据。
  // v2.293.0（EXV7-4~9 收口跟位）：EXV7-5~8 各新增 1 个模块文件 ⇒ 文件/别名/有引用
  //   331/331/329 → 333/333/331（实测回填；此后各版新增文件照此口径续记）。
  // v2.294.0（V8 EXV8-2）：文件/别名/有引用 333/333/331 → 335/335/333
  //   （新增 engines/round-drivers.js 与 engines/write-desk.js，两文件都有真引用）。
  // v2.294.0（V8 收口）：335/335/333 -> 337/337/335（新增 inject-collector 与
  //   player-archive 两文件，两者都被产品面真引用）。
  // v2.297.0（V11 立项轮跟位）：339/339/337 → 340/340/338。
  //   +1 文件来自 core/unified-pending.js（V10 OPV10-7 落地时漏进本表）。
  //   **同一轮还修了它的一处真缺陷**：该文件初版把 WA 取成
  //   `(window.WorldAxis) ? window.WorldAxis : (global.WA ? global.WA : {})`
  //   —— 与全仓 `const WA = window.WorldAxis = window.WorldAxis || {};` 不同形态，
  //   于是静态别名扫描认不出它（unreflected 报 registerModule 那条装载边为「扫不到」），
  //   且 `WA.unifiedPending = ...` 没进 nsOwner（nsFaceDrift 报 ledger-only）。
  //   更严重的是顺序依赖：window.WorldAxis 尚不存在时它落进一份游离空对象，
  //   产品面静默拿不到聚合器。改回统一形态后三处读数同时归零。
  // v2.299.0（V11 OPV11-3/4）：文件/别名/有引用 340/340/338 → 342/342/340
  //   （新增 engines/l3-registry.js 与 engines/push-api-registry.js，两文件都被 round-drivers 真引用）。
  // v2.299.0：装载期 208 → 212（两文件尾调 registerModule）、调用期 2676 → 2678、合计 2874 → 2880。
  // v2.299.0：命名空间三面 380/334/342 → 382/336/344（两个新 ns 同步入账、入读面）。
  // v2.401.0(OPV23):实测回填（node -e audit 直读——三段拆分 4 个段文件入产品面 ⇒ 文件/别名 453、有引用 451）
  // v2.524.0（V27 拓展线）：EXV27-1~9 九台引擎入场 ⇒ 文件面 507→516、别名 516、有引用 514（实测回填；
  //   九台都尾调 registerModule 且都被 tool-diag 登记表引用，故「有引用」同步 +9）。
  // v2.524.0（V27 优化线）：OPV27 五个新模块（inject-delta / reject-phrase / settings-index /
  //   save-curve / narrow-consumers）入场 ⇒ 文件面 517→522、别名 522、有引用 520（实测回填）。
  //   五个模块都被产品源面真读（render/inject.js 两处、engines/action-desk.js 一处、
  //   engines/tool-diag.js 两处），故「有引用」同步 +5 —— 不是「新增文件但没人读」。
  // v2.529.0（V29 优化线 OPV29-10 / OPV29-09）：两个**纯数据表文件**入场
  //   （engines/inject-budget-tables.js 600 行、engines/reject-recovery-tables.js 1198 行），
  //   都尾调 registerModule 且都被各自的算法引擎静态读（WA.injectBudgetTables /
  //   WA.rejectRecoveryTables）⇒ 文件面 / 别名各 +2、「有引用」同步 +2。
  //   实测回填：562/562/560 → 564/564/562（node -e audit 直读）。
  // v2.529.0（V29 OPV29-11）：三个表文件入场（backstage-protocols 167 行 / world-lab-tables 67 行 /
  //   world-tables 61 行），都尾调 registerModule 且都被各自的引擎静态读 ⇒ 562/562/560 → 564/564/562
  //   → 本轮 567/567/565（三件各 +1 文件、+1 别名、+1 有引用）。实测回填。
  // v2.529.0（V29 OPV29-07 + OPV29-08）：两个表文件连续入场 ——
  //   engines/tool-diag-tables.js（诊断面端口表）与 engines/action-desk-routes.js（1328 条动作路由），
  //   各 +1 文件 / +1 别名 / +1 有引用。实测 HEAD~2 ⇒ HEAD ⇒ 工作区 两档复算：
  //   567/567/565 ⇒ 568/568/567 ⇒ 569/569/567 ⇒ **589/589/587**。
  //   v2.529.0（缝合批 19 件）：每件一个新引擎文件 + 一条 registerModule 尾调 ⇒ 文件面与别名面各 +19；
  //   19 件全是纯函数（不读别人的账），故「有引用」三项同步 +19。实测回填，非估算。
  // v2.530.0（OPV30-R1/R2）：副本族与上下文边界各 +1 文件 / +1 别名 / +1 有引用 ⇒ 592/592/590 → 594/594/592。
  // v2.531.0（OPV30-R3）：写前预演 +1 文件 / +1 别名 / +1 有引用 ⇒ 594/594/592 → 595/595/593。
  // v2.532~533（OPV30-R4/R5）：引导弧 + 存档体检各 +1 文件 / +1 别名 / +1 有引用 ⇒ 595/595/593 → 597/597/595。
  // v2.539.7（账本工程 · 一次说清七处 +1）：v2.535.0 新增 ui/schema-view.js（声明式视图层）后，
  //   本门禁的六处读数同批漂移，病根有三条、各自都不在读数本身：
  //    ① 文件面 +1（598）：磁盘上多一个模块文件 —— 这是事实，读数本就该跟；
  //    ② 别名面 +1（598）：该文件写的是 `var WA = window.WorldAxis = …`，而 ALIAS_RE 只认
  //       const（全仓 489 个模块里只有它用 var）⇒ 整个文件从静态图里隐形。已把 ALIAS_RE
  //       改成 const|let|var（口径不变：仍只认那一种自举形态，不对声明关键字挑食）；
  //    ③ 提供方 +1（641）：ui/schemaView 的提供方在 ui/ 下，模块账本按设计不收 ui 面，
  //       于是它被判成「读了无人提供的 ns」。已登记进 UI_NS（第 17 条，与 panelNav /
  // v2.542.0（UI 移植跟位）：ui/journal.js + ui/console.js 两个 UI 层文件进装载面与登记表。
  //   七条数字同批跟位（实测回填，不是放宽）：文件面/别名/有引用 598→600/600→600/595→597；
  //   调用期边 3971→3987（+16：两文件的产品读点按 (file, ns) 去重后的真实并集）、合计 4439→4455；
  //   LOAD_ORDER 575→577；静态提供方 641→643、读面 576→578（账本 586 不动 —— ui 层不入账）；
  //   B6 差 55→57（两条新的 static-only 差，正是「UI 层刻意不进 LOAD」那条口径）；
  //   登记面 37/44→39/46（两个 ns 都由 index.js 的 wa_diag_v1 装载面真读，故计入在用）；
  //   账本缺项 23→25（ui 面仍不入账，如实报出）。口径零变化。
  //       panelFold / panelOverviewBlocks 等前 16 条完全同型）。
  //   下面七条断言里的数字是**实测回填**，逐条对应：文件面/render 面 +1、调用期边 +1
  //   （schema-view 的 stat 读点）、记账文件面 +1、ns 提供方 +1、ns 面差 54→55、
  //   登记面 36/43→37/44（UI 层 ns 登记表多一条）、账本缺项 22→23（ui 面仍不入账，如实报）。
  // v2.542.2（叙事脊柱 L1）：新增 engines/scene-intent.js 一文件 ⇒ 文件面 / 别名面 +1、
  //   有引用 +1（它读 director / plotGauge / dramaticTension / store 四个既有 ns，均在读面内）。
  //   600/600/597 → 601/601/598，实测回填；覆盖率口径（有人引用即算）零变化。
  // v2.542.2（叙事脊柱 L1）：新增 engines/scene-intent.js 一文件 ⇒ 文件面 / 别名面 +1、
  //   有引用 +1（它读 director / plotGauge / dramaticTension / store 四个既有 ns，均在读面内）。
  //   600/600/597 → 601/601/598，实测回填；覆盖率口径（有人引用即算）零变化。
  // v2.542.3（叙事脊柱 L2）：新增 engines/inject-tier.js ⇒ 文件面 / 别名面 +1、有引用 +1
  //   （它读 sceneNarrative / sceneIntent / injectBudgetTables / store / evolution 五个既有 ns，均已在读面内）。
  //   601/601/598 → 602/602/599，实测回填；覆盖率口径零变化。
  // v2.542.4（叙事脎柱 L3）：新增 engines/arc-phase.js ⇒ 文件面 / 别名面 +1、有引用 +1
  //   （它读 plotGauge / chapters / evolution / store 四个既有 ns；另外 L1 读它）。602/602/599 → 603/603/600，实测回填。
  // v2.542.5（L4）：engines/character-drive.js 进文件面 ⇒ 603/603/600 → 604/604/601（三数同步 +1，实测回填）。
  // v2.583.0（R254）：新增 engines/attire-state.js 一文件 ⇒ 文件面 / 别名面 / 有引用三数同步 +1。
  //   605/605/602 是实测回填（覆盖率口径「有人引用即算」零变化：它被 render/inject.js 的注入分支真读）。
  // v2.585.0（R261）：engines/appearance-lexicon.js 进文件面（data-only 也是产品文件，装载在案）
  //   ⇒ 605/605/602 → 606/606/602（三数同步 +1）。有引用数不变：没有任何产品文件 require 它
  //   —— 这正是「词表不参与判定」的可读出后果，不是漏接线。
  // v2.604.0（R279 TLX-1）跟位：新增 engines/time-axis-bridge.js 一个文件、一个 ns（timeAxisBridge）、
  //   尾部一条 registerModule 装载期边，调用期读 store / clock / calendarPlan / calendar 四 ns
  //   （共 +3 个 (file,ns) 对；调用期 4135 → 4138）。
  //   ⇒ B1 623/623/619 → 624/624/620；B2 490 + 4135 = 4625 → 491 + 4138 = 4629；B5 666/607/629 → 667/608/630。
  //   B7 零读 ns 41 不动 —— timeAxisBridge 有产品读点（工具页时间轴对账段），它不进零读清单；
  //   桥读的三台（calendar / calendarPlan / undercurrentCalendar）本来就在产品面上。不动也是结论。
  //   B3 LOAD_ORDER 596 与 B6 漂移（667 - 608 = 59）两处照旧不动：新桥进的是惰性档，不是首帧。
// v2.616.0（RTL-1 / RVW-1 / PLG-1）四处同批跟位（三件新引擎进装载面与注册面）：
//   B1 624/624/620 → 627/627/623（+3 文件；三个都 require 别的模块 ⇒ 有引用数同步 +3）；
//   B2 492 + 4192 = 4684 → 498 + 4210 = 4708（装载期 +6 = 三模块尾部 registerModule 各 +1
//     与 index.js 的装载序两条；调用期 +18 = 读 store / clock / evolution / settingsBus /
//     characterDrive / director / directorRedline 的 (file,ns) 去重对）；
//   B5 667/608/630 → 670/611/632（静态提供方 +3、账本 +3 由 module-registry --update 落定、
//     读面 +2 —— directorPlanLog 暂无产品读点，已按纪律在 ns-consumer-ledger 登记 pending-wire）；
//   B7 41 → 42（多出的那一条就是 directorPlanLog：如实报零读，不塞进 EXEMPT 冒充有消费方）。
// v2.620.0（V32 曲线12台）实测回填：638/638/634 → 677/677/673。
  //   口径未改（DIRS = core/engines/actors/direction/render/compat/ui 的产品源文件）。
  //   增量 = 12 台新引擎 + 6 个 V32 第一批文件 + 此前未跟位的存量；B2/B3/B5 同批回填：
  //   519/4254/4773 → 593/4329/4922（恒等式 593+4329=4922 成立）、orderLen 610 → 649、
  //   ns 三面 681/622/637 → 720/661/676（账本 661 与 module-registry-gate 实测一致）。
  // v2.620.0（V34 交付期实测回填，八台引擎与接线批）：
  //   B1 679/679/675 → 687/687/683（八台引擎所在文件全部进入产品面并有 require）；
  //   B2 597 + 4337 = 4934 → 611 + 4405 = 5016（装载期 +14 = 八台引擎尾部 registerModule 与
  //     index.js 首帧位次；调用期 4405 是**现场复算**——较冻结值少 14，因为 schedule-loop /
  //     trust-repair 的轮次主循环改走 tick 收口，旧成员不再被跨文件读，同时其余新读点已计入）；
  //   B3 orderLen 651 → 659（LOAD_ORDER 现场 659 行，order-violation 仍 0）；
  //   B5 722/663/678 → 730/671/686（账本 671 由 module-registry-gate --update 落定）。
  //   口径一字未改：全部是 `node tests/module-cycle-gate-v2107.js` 的现场读数，不是放宽判据。
  // v2.623.0（V35 玩家面十八台 + V36 玩家面十八台）跟位：687/687/683 → 723/723/719（三数同步 +36）。
  //   +36 是这 36 个 engines/player-*.js 全部进产品面（engines/ 目录本来就在 DIRS 里），且每个都 require
  //   core/store.js 等既有模块 ⇒ 有引用数同步 +36。口径一字未改（「有人引用即算」）。
  // v2.623.0（R295 收尾 · 玩家面写入控件）：723/723/719 → 724/724/720（三数同步 +1）。
  //   +1 就是新建的 ui/pages/player-entry-forms.js：它进产品面（ui/ 在 DIRS 里）、有自己的别名形态、
  //   且真读 WA.registerModule ⇒ 「有引用」也 +1。口径不变。
   // v2.624.0 跟位（CF-1 角色建档页 + MY-1 玩家簿投手）：724/724/720 → 728/728/724（三数同步 +4）。
   //   +4 = 本轮四个新产品源文件的现场实测：engines/char-forge.js、engines/player-ledger.js、
   //   ui/pages/char-forge.js、ui/pages/journal-ledger-page.js —— 四者都在 DIRS 里（engines/ 与 ui/）、
   //   各自有别名形态、且都真 require 既有模块 ⇒ 「有引用」同步 +4。口径一字未改。
   // v2.625.0（EA-1 玩家资产面）跟位：728/728/724 → 729/729/725（三数同步 +1）。
   //   +1 = 新建的 ui/pages/player-assets-page.js：它进产品面（ui/ 在 DIRS 里）、
   //   有自己的别名形态、尾部真调 WA.registerModule ⇒ 「有引用」同步 +1。口径一字未改。
   // v2.626.0（R311 玩家动作面）跟位：729/729/725 → 730/730/726（三数同步 +1）。
  //   +1 = 新建的 ui/pages/player-action-page.js：它进产品面（ui/ 在 DIRS 里）、
  //   别名形态与既有两个页一致（`const WA = window.WorldAxis = window.WorldAxis || {};`）、
  //   且真读 WA.actionDesk / WA.world ⇒ 「有引用」同步 +1。口径一字未改。
  // v2.627.0（R312 待办页）跟位：730/730/726 → 731/731/727（三数同步 +1）。
  //   +1 = 新建的 ui/pages/player-todo-page.js：它进产品面（ui/ 在 DIRS 里）、
  //   别名形态与既有两个页逐字一致、且真读 WA.unifiedPending ⇒ 「有引用」同步 +1。口径一字未改。
  //   ⚠ 首版曾写成 typeof 三元形态，现场报 730/729/726（文件面认它、ALIAS_RE 不认它）——
  //   那是让静态图瞎一只眼，不是判据放宽；改成标准形态后三数归位。
  // v2.628.0（R313 存档页）跟位：731/731/727 → 732/732/728（三数同步 +1）。
  //   +1 = 新建的 ui/pages/player-saves-page.js：它进产品面（ui/ 在 DIRS 里）、
  //   别名形态与既有三个页逐字一致、且真读 WA.checkpoints ⇒ 「有引用」同步 +1。
  //   口径一字未改。
  // v2.629.0（R314 所知页）跟位：732/732/728 → 733/733/729（三数同步 +1）。
  //   +1 = 新建的 ui/pages/player-know-page.js：它进产品面（ui/ 在 DIRS 里）、
  //   别名形态与既有四个页逐字一致、且真读 WA.dormantLadder / WA.misbelief ⇒ 有引用同步 +1。
  // v2.630.0（NDE 缝合批 · 四个纯函数引擎）：733/733/729 → 737/737/733（三数同步 +4）。
  //   +4 = 新建的 engines/plan-baseline-guard.js / engines/tension-wakeup.js /
  //   engines/state-pollution-filter.js / engines/slot-cap-enforcer.js：四者都在 DIRS 里（engines/）、
  //   各自的别名形态与既有引擎逐字一致、尾部各调 WA.registerModule ⇒ 「有引用」同步 +4。口径一字未改。
  // v2.631.0（R316 世间页）跟位：737/737/733 -> 738/738/734（三数同步 +1）。
  //   +1 = 新建的 ui/pages/player-world-page.js：它进产品面（ui/ 在 DIRS 里）、
  //   别名形态与既有五个页逐字一致、且真读 WA.<ns>（十三个读口全是字面调用）⇒
  //   「有引用」同步 +1。口径一字未改。
  // v2.632.0（R317 运转页）跟位：738/738/734 -> 739/739/735（三数同步 +1）。
  //   +1 = 新建的 ui/pages/player-works-page.js：它进产品面（ui/ 在 DIRS 里）、
  //   别名形态与既有六个页逐字一致、且真读 WA.<ns>（十二个读口全是字面调用）⇒
  //   「有引用」同步 +1。口径一字未改。
  // v2.644.0（R318 世道页）跟位：739/739/735 -> 740/740/736（三数同步 +1，新页面 ui/pages/player-civic-page.js 真读 WA.<ns>）。
  // v2.644.0（R319 底账页）跟位：740/740/736 -> 741/741/737（新页面 ui/pages/player-ledger-page.js 真读 WA.<ns>；三数同步 +1）。
  // v2.644.0（R320 余绪页）跟位：741/741/737 -> 742/742/738（新页面 ui/pages/player-aftermath-page.js 真读 WA.<ns>；三数同步 +1）。
  // v2.655.0 跟位（V41 §2 第二批）：两个新引擎（wb-index / wb-constraints）进产品面 ⇒ 三数同步 +2（832/832/828 -> 834/834/830）。
//   口径一字未改：三数一起报，不许只报边数。
// v2.656.0 跟位（V42）：三个新引擎（sentence-split / epistemic-graph / epistemic-mask）进产品面
//   ⇒ 三数同步 +3（834/834/830 -> 837/837/833）。三台都被产品读点真读（遮罩读句界与图，
//   注入链接遮罩），不是「登记了但没人读」。
// v2.665.0（R366 缝合批）跟位：六台纯函数引擎（vacancy / protocol-repair / quote / theme-dedupe /
//   resistance-lease / prefix-replay）进产品面 ⇒ B1 三数 +6（837/837/833 -> 843/843/839）；
//   B2 装载期 +6（每台尾部 registerModule 一条硬边）、调用期 +8（六台 stat 路由 + 两份门禁读取），
//   恒等式 769 + 5438 = 6207 当场核对（R367 五段消费点 + 1 处 intentBoard 真源引用）；B3 LOAD_ORDER 776 -> 782（六行，均排在 core/store.js 之后）；
//   B5 三面 +6（六台 ns 在 engines/action-desk-routes.js 各有一条只读 stat 路由 ⇒ 读面不是零）。口径一字未改。
// v2.670.0（A 方案①）跟位：853/853/849 -> 854/854/850（+1 = ui/ui-host.js，且被 ui/panel.js 真读）。
// v2.670.0（A 方案②）跟位：854/854/850 -> 861/861/857（+7 = ui/pages/panel-seg-logs.js +
//   panel-seg-pages1..6.js；七本都被 ui/panel.js 真读（refFiles 同步 +7），不是「登记了没人读」）。
A(a.files === 861 && a.aliasFiles === 861 && a.refFiles === 857,
    'B1 文件面 ' + a.files + ' / 解析出别名 ' + a.aliasFiles + ' / 有引用 ' + a.refFiles
    + '（覆盖率三数一起报，不许只报边数）');
  // v2.124.0（R4 · 补 v2.123.0 欠账）：1054 / 1091 → 1057 / 1094。
  //   现场逐条 diff（`git show 73be9de^:<file>` 对照工作区，只算 WA.<ns>.<mem> 形态的
  //   静态引用，排除注释行与自引用）得到**恰好三条新增**，与 +3 逐条对得上：
  //     · render/inject.js +timeline.hashText        （P3 的键级指纹复用既有实现）
  //     · render/inject.js +injectBudget.incrementalCost（P3 的观测面真调用）
  //     · engines/tool-diag.js +perfTrace.bandCompare（P4 的诊断结构面）
  //   三条都在调用期（无一条落在装载期）⇒ 装载期 37 不变、调用期 1054→1057、总 1091→1094。
  //   再叠上 v2.124.0（P5 + P6）本版自己新增的两条：
  //     · core/settings-bus.js +permissions.gate（rmRemove 的删除闸门 —— `permissions` 这个
  //       命名空间此前只有 core/store.js 一处消费方，现在多了设置总线这一处）
  //     · ui/panel.js +permissions.gateStat（心跳块的删除闸门那一格）
  //   ⇒ 调用期 1057→1059、总 1094→1096。两条都由现场 diff 逐条核对过，不是「+2 就对了」。
  //   ui/panel.js 的 `perfTrace.bandCompare` 与 tool-diag 同属**同一命名空间同一成员**，
  //   集合去重后只算一条 —— 这也是为什么「文件改了两处、边只多一条」。
  // v2.140.0（F1）：engines/noesis.js 尾部真调 WA.registerModule('engines/noesis.js', …)
  //   （registerModule 由 store 提供）⇒ 装载期边 63 → 64；调用期 1215 不变——
  //   它读的 store / clock / settingsBus 三个 ns 早在调用期面内，集合去重后不新增边
  //   （同 v2.124.0 记过的「文件改两处、边只多一条」：边是 (file, ns) 对，不是站点数）。
  // v2.141.0（F2）：两条新硬边，逐条可核——
  //   ① engines/lifeline.js 尾部真调 WA.registerModule（registerModule 由 store 提供）
  //      ⇒ 装载期边 64 → 65；
  //   ② 调用期 1215 → 1225（+10）：它读的 ns 里 store / clock / settingsBus / inputGuard / evict
  //      早已在调用期面内（集合去重后不新增边），真正新增的 (file, ns) 对来自**五处新读者**：
  //      render/inject.js（注入分支读 lifeline.buildBlock）、engines/tool-diag.js（secLifeline 读 boundary）、
  //      ui/panel.js（13 枚控件真读 register / advance / capacityOf / careGap / view / getSettings / setSettings）、
  //      engines/noesis.js（attenuationOf 读 lifeline.capacityOf，感知第二轴的真源）
  //      —— 同 v2.124.0 记过的「边是 (file, ns) 对，不是站点数」，故 +11 而非按控件数膨胀。
  // v2.142.0（F3）：两条新硬边，逐条可核——
  //   ① engines/perspective-lock.js 尾部真调 WA.registerModule（registerModule 由 store 提供）
  //      ⇒ 装载期边 65 → 67；
  //   ② 调用期 1225 → 1234（+9）：它读的 ns 里 store / clock / settingsBus / inputGuard / evict
  //      早已在调用期面内（集合去重后不新增边），真正新增的 (file, ns) 对来自**四处新读者**：
  //      render/inject.js（注入分支读 perspective.buildBlock）、engines/tool-diag.js（secPerspective 读 boundary）、
  //      ui/panel.js（8 枚控件真读 assign / current / allows / boundary / buildBlock / leakScan / getSettings / setSettings）、
  //      engines/probe.js（`view` 的第二参读 intel.project —— 这正是 D2 信息生态收口那条口）
  //      —— 同 v2.124.0 记过的「边是 (file, ns) 对，不是站点数」，故 +9 而非按控件数膨胀。
  // v2.153.0（RX5+RX6）：两条新硬边，逐条可核——
  //   ① 两个新引擎尾部各真调 WA.registerModule（registerModule 由 store 提供）⇒ 装载期边 71 → 73；
  //   ② 调用期 1297 → 1313（+16）：它们读的 ns 里 store / clock / settingsBus / inputGuard / evict
  //      早已在调用期面内（集合去重后不新增边），真正新增的 (file, ns) 对来自**五处新读者**：
  //      engines/rehearsal.js（branch-tree 经 rehearsal.preview / checkPreview 反读，指纹面同批）
  //      —— 实为 tools 侧；render/inject.js 无（两者都不产注入块）、engines/tool-diag.js
  //      （secPlotGauge / secBranchTree 两节）、ui/panel.js（11 枚控件真读）、
  //      engines/branch-tree.js 与 engines/plot-gauge.js 各读彼此无关的 ns。
  //      —— 同 v2.124.0 记过的「边是 (file, ns) 对，不是站点数」。
  // v2.154.0（RX4+RX7）：两条新硬边 + 调用期 1313 → 1335（+22）——逐条可核：
  //   ① 两个新引擎尾部各真调 WA.registerModule（registerModule 由 store 提供）⇒ 装载期边 73 → 75；
  //   ② 调用期 1313 → 1335：真正新增的 (file, ns) 对来自五处新读者（world-bridge 读 store/rumor/chronicle，
  //      eco-audit 读 causal/chrono/people/rumor，两者都不产注入块）—— 同 v2.124.0 记过的
  //      「边是 (file, ns) 对，不是站点数」，故不按控件数膨胀。
  // v2.187.0（E4）：装载期 97 → 98（campaign 尾部调 WA.registerModule，registerModule 由 store
  //   提供 ⇒ +1）；调用期 1584 → 1594（十处新 (file, ns) 对，逐条可核：
  //     · engines/campaign.js 读 store / settingsBus / inputGuard（三个 ns 早已在面内，去重后不新增）
  //       —— 真正新增的来自战役层**自己的写口与读口**在别的文件里被读：
  //     · engines/tool-diag.js → campaign（secCampaign 诊断节，+1）
  //     · ui/panel.js → campaign（六枚控件 + 读数出口，+1）
  //     · __settingsRegs（设置注册槽，全仓同一形态，+1）
  //   其余为 run.js / tool-diag 的登记面读数在同 (file, ns) 对上去重后的净增。
  // v2.192.0（U5）：新增 engines/reject-recovery.js（rejectRecovery 命名空间），它尾部调 WA.registerModule 登记自己 ⇒ 文件面 216 → 217、解析出别名 216 → 217、有引用 214 → 215、装载期边 106 → 107（合计 1777 → 1778）；它不读任何既有 ns（只用 registerModule 登记）⇒ 调用期 1671 不变；命名空间面：静态提供方 249 → 250、账本 211 → 212、读面 224 不变（rejectRecovery 的读者是专锁与核对器，静态扫描下不进读面 —— 与既有 static-only 差同性质）。
  // v2.193.0（第二批 · U1）：新增 engines/beat-facade.js（beatFacade 命名空间），它尾部调 WA.registerModule 登记自己 ⇒ 文件面 217 → 218、解析出别名 217 → 218、有引用 215 → 216、装载期边 107 → 108；它不在装载期读任何 ns，但**在调用期**读四个家族成员（beatReport / planAudit / beatLedger / genGate）与 rejectRecovery，并在 tool-diag 的诊断表里被登记 ⇒ 调用期 1671 → 1674、合计 1778 → 1782；LOAD_ORDER 216 → 217；命名空间面：静态提供方 250 → 251、账本 212 → 213（由 module-registry-gate --update 重写）、读面 224 → 225（beatFacade 在 tool-diag 被真读）。
  // v2.194.0（第三批 · U2 批次①）：**不新增文件**（链面住在既有的 core/commit.js 里），
  //   只多两条**调用期** (file, ns) 边 —— 边是 (file, ns) 对、不是站点数：
  //   ① engines/operations.js 真读 `WA.commit.chain` / `WA.commit.step`（拨付自己开链）；
  //   ② engines/diplomacy.js 真读 `WA.commit.inflight` / `WA.commit.active`（单一漏斗 rx 的在途标注）。
  //   装载期边 108 不变（两模块本就在装载期读 store），合计 1782 → 1784。
  // v2.194.0（U2 批次②）：freight / commission 接链 —— 两条调用期边：
  //   freight → commit（inflight / active，在途如实标注）与 commission → commit（chain / step / active / inflight）。
  //   装载期 108 不变；调用期 1676 → 1678、合计 1784 → 1786。
  // v2.194.0（U2 批次③）：agency + investigation 接链 —— 逐条 diff（HEAD 树 vs 工作区，
  //   取 scan().refs 的 (file, ns) 对、集合去重）实测恰好 **3 条新增、0 条消失**，全部调用期：
  //     ① engines/agency.js → commit（processReceipts 自己开链 digest→advance→settle）
  //     ② engines/agency.js → org（advanceStepOnDraft 逐条镜像 plan.stockOf 的资源闸门）
  //     ③ engines/investigation.js → commit（reveal 三写同链一次提交）
  //   装载期 108 不变（两模块本就在装载期读 store）；调用期 1678 → 1681、合计 1786 → 1789。
  // v2.194.0（U2 批次④）：调用期 1681 → **1682**、合计 1789 → **1790**（实测值，逐条 diff 取证）。
  //   **恰一条新增边**：`engines/story-choice.js → commit` —— 它此前读的是
  //   `commit.begin` / `commit.commit`，本批为在途标注与链内读面新增读
  //   `commit.inflight` / `commit.chain`（`aftermath` 同样新增这两口，但它在**装载期**就已
  //   计入 `store` 面，(file, ns) 集合里 `aftermath → commit` **本就是新边**？实测回答：
  //   回退两文件到 HEAD 后调用期读数为 1681 ⇒ 本批合计只 +1，说明 `aftermath → commit`
  //   在 HEAD 上**已经存在**（它对 `WA.commit` 的引用来自 v2.171.0 起的 `WA.commit` 判空读，
  //   只是此前没有真正的**调用**点）。逐条 diff 结论：新增 1 条、消失 0 条。）
  //   置信方式：`git checkout HEAD -- engines/{aftermath,story-choice}.js` 后实跑门禁得 1681。
  // v2.195.0（U2 批次⑤）：world-blueprint + world-seed 接链 —— 调用期 1682 → **1684**、
  //   合计 1790 → **1792**（实测值，逐条 diff 取证）。**恰两条新增边**，全部调用期：
  //     ① engines/world-blueprint.js → commit（`mech` 前提经 `effect()` 当场登记；
  //        另读 `commit.inflight` / `commit.step`）
  //     ② engines/world-seed.js → commit（装种子时的在途标注读 `commit.inflight`）
  //   装载期 108 不变（两模块本就在装载期读 store）；逐条 diff 结论：新增 6 条、消失 0 条，
  //   其中 aftermath / agency / investigation 三条已计入批次③④ 的 1790。
  // v2.231.0（WP/WX 切片交付收口）：调用期 2175 → **2191**、合计 2345 → **2361**（实测回填）。
  //   跨引擎（activity/laborSchedule、techLineage/production、sceneNarrative/aftermathImpact 等）真实调用接线。
  // v2.276.0（V7 OPV7-7）：调用期 2519 -> 2520、合计 2714 -> 2715（实测回填，逐条 diff 取证）。
  //   新增 **1 条**调用期边：engines/health-preflight.js -> store（yieldAttrib 多挂载点扫描读
  //   store.get()，探测 people[*][key] / world[key] / evolution[key] 三处非同名挂载点）。
  //   装载期 195 **不变**：health-preflight 在运行期账本里 requires 为空（它不在装载期读任何 ns），
  //   这 1 条由静态引用面扫出、由运行期账本定案为调用期 —— 与 B2 判据口径一致。
  //   同一批次 OPV7-5 的 10 条（driver-ledger 自身 8 条 + tool-diag/panel 各一条读 driverLedger）
  //   已在上一版入账（2509/2704 -> 2519/2714），本次只补这 1 条。
  // v2.278.0（V7 OPV7-2）：调用期 2524 → **2525**、合计 2719 → **2720**（实测回填，逐条 diff 取证）。
  //   新增恰好 **1 条**调用期边：engines/health-preflight.js → driverLedger
  //   （第四道门槛 `drive` 读 `WA.driverLedger.view()`，取 L3 名单与扫描口径）。
  //   装载期 195 **不变**：health-preflight 运行期 requires 为空，这条边由静态引用面扫出、
  //   由运行期账本定案为调用期 —— 与 B2 判据口径一致。
  //   文件面 / 别名 / 有引用 / LOAD_ORDER / 命名空间三面**全部不变**：本版零新文件、零新 ns。
  // v2.279.0（V7 OPV7-3）：调用期 2525 → **2526**、合计 2720 → **2721**（实测回填）。
  //   新增恰好 **1 条**调用期边：engines/health-preflight.js → evolution
  //   （产出面的轮次真源回落 `WA.evolution.roundOf()`；`store` 那条边早已在面内）。
  //   装载期 195 不变；文件面 / 别名 / 有引用 / LOAD_ORDER / 命名空间三面全部不变。
  // v2.287.0（EXV7-3）：现场运行期账本复测为装载期 198、调用期 2565、合计 2763；
  //   198 + 2565 = 2763，identityOk 仍由底层扫描器独立证明。
  // v2.293.0（EXV7-4~9 收口跟位）：装载期 198 → 200（EXV7-8 新增 world-autobiography /
  //   EXV7-9 新增 populate 一键播种，两模块尾部各调 WA.registerModule ⇒ 各 +1 装载期边）；
  //   调用期 2565 → 2597（新引擎族调用接线累积，实测回填）⇒ 合计 2763 → 2797。
  // v2.294.0（V8 EXV8-2）：装载期 200 → 202（新增 engines/round-drivers.js 与
  //   engines/write-desk.js，两文件尾部各调 WA.registerModule ⇒ 各 +1 装载期边）；
  //   调用期 2597 → 2604、合计 2797 → 2806（roundDrivers 被 backstage 调、writeDesk
  //   读 writeContract 与 33 台引擎面，实测回填）。LOAD_ORDER 332 → 334；
  //   命名空间三面 373/327/336 → 375/329/338（roundDrivers / writeDesk 双双入账）。
  // v2.294.0（V8 收口跟位）：装载期 202 → 205、调用期 2604 → 2636、合计 2806 → 2841。
  //   增量来自 V8 新增的三台引擎（inject-collector / player-archive / round-drivers 等）：
  //   尾部各调 WA.registerModule ⇒ 装载期各 +1；它们在调用期读 store / clock /
  //   injectCollector / writeDesk 等既有命名空间。恒等式仍然成立，B4 零次序违规不动。
  // v2.297.0（V11 立项轮跟位）：装载期 207 → 208、调用期 2658 → 2676、合计 2865 → 2874。
  //   装载期 +1：core/unified-pending.js 尾部 registerModule 那条边，在别名形态修正后才被静态扫到。
  //   调用期 +8：unifiedPending 修正别名后，它真读的 store / clock / storyChoice / commission /
  //   investigation / aftermath / operations / farfield 等命名空间引用现在都被计入
  //   （此前整个文件对扫描器不可见 ⇒ 这 8 条 (file, ns) 边一条都没算）。
  // v2.380.0（历史欠账消红跟位）：装载期 280 不变、调用期 3260 → 3323、合计 3540 → 3603。
  //   增量归因：68 文件 clockNow 守卫改写带来的调用期引用（含 epoch-tide 的 clock 边）
  //   与 action-desk 等真读者，静态面已逐文件归因闭合（/tmp/refs_attr.js 同轮取证）。
  // v2.401.0(OPV23):实测回填（4 段文件尾调 registerModule ⇒ 装载期 280→296；调用期 3323→3407；合计 3703）
  // v2.524.0（V27 拓展线）：九台引擎各尾调 registerModule ⇒ 装载期 +9（364→373）；
  //   九台在调用期读 store/clock/settingsBus/__settingsRegs/rand 且被 tool-diag 诊断节引用
  //   ⇒ 调用期 +19（3695→3714）；合计 4059→4087，恒等式由本判据当场核对。
  // v2.524.0（V27 优化线）：实测回填 374/3717/4091 → 384/3736/4120（装载期 +10、调用期 +19、
  //   合计 +29）。归因口径与前几批逐字相同：新文件尾调 registerModule 计装载期边；
  //   它们读 store / settingsBus / clock / __settingsRegs 计调用期 (file, ns) 去重边。
  //   恒等式由本判据当场核对（不靠人算）。
  // v2.529.0（V29 OPV29-10/09）：两个表文件都被算法引擎静态读（+2 调用期边），
  //   且各尾调 registerModule（+2 装载期边，见 module-registry-gate 账本 430）⇒ 实测回填
  //   426/3936/4362 → 430/3938/4368。恒等式仍由本判据当场核对（不靠人算）。
  // v2.529.0（V29 OPV29-11）：三表登记各 +1 装载期边、三引擎读表各 +1 ⇒ 430 → 436；
  //   调用期不变（3938）；合计 4368 → 4374。恒等式仍由判据当场核对。
  // v2.529.0（V29 OPV29-07）：诊断面端口表出闸 ⇒ 装载期 436 → 438（表登记 +1、引擎读表 +1）、
//   调用期 3938 → 3940（表内 99 处探针里跨 ns 的那一条 + 引擎仍读旧面）；合计 4374 → 4378。
  //   实测 HEAD~2 ⇒ HEAD 两档复算。恒等式由本判据当场核对。
  // v2.529.0（V29 OPV29-08）：路由表出闸 ⇒ 装载期 438 → 440；调用期 3940 → 3961（+21，逐条闭合：
  //   路由表读到 274 个 ns，其中 **20 个在引擎剩余 1643 行里也读到** ⇒ 每个多一条 (file,ns) 去重边；
  //   再加「引擎读新命名空间 actionDeskRoutes」1 条 = 21）；合计 4378 → 4401。
  //   v2.529.0（缝合批 19 件）：装载期边 +19（每件的 registerModule 尾调 1 条）；
  //   调用期 +1（新件合计 2×19 条调用期引用里，1 条落到已有命名空间... 实测为 3961 → 3962）。
  //   合计 4401 → 4422。恒等式仍成立（460 + 3962 = 4422）。
  //   v2.529.0 收口：store-merge 的墓碑老化改走 clockWall ⇒ 多一条 WA.clock.wallNow() 调用期读
  //   ⇒ 调用期 3963 → 3964、合计 4426 → 4427（恒等式 463 + 3964 = 4427 当场核对）。
  // v2.530.0（OPV30-R1/R2）：两件各尾调 registerModule ⇒ 装载期边 463 → 465、合计 4427 → 4429；
  //   调用期 3964 **不动**（两件都只读 store 的 registerModule，与既有 (file, ns) 对同源去重）。
  // v2.531.0（OPV30-R3）：写前预演尾调 registerModule ⇒ 装载期 466 / 合计 4430（调用期 3964 仍不动）。
  // v2.532~533（OPV30-R4/R5）：两件各尾调 registerModule ⇒ 装载期 468；同轮五台缝合件接进面板台账
  //   （ui/settings.js 新增 5 条 (file, ns) 调用期边、另两件各读 store ⇒ 3964 → 3970）、合计 4438。
  // v2.542.2（叙事脊柱 L1）：装载期 468 → 470 —— scene-intent 尾部真调 WA.registerModule
  //   （registerModule 由 store 提供）+ 它另读 store 一 ns，与既有 (file, ns) 对去重后 +1；
  //   render/inject.js 的注入分支在装载期读 sceneIntent ⇒ +1。
  //   调用期 3987 → 3994（+7）：scene-intent 读 director / plotGauge / dramaticTension（+3，store 已计）、
  //   render/inject.js 注入分支读 sceneIntent（+1）、ui/panel.js 的 VIS_NAMES（+1，ui 面计入调用期）、
  //   engines/tool-diag-tables.js 的 MODULE_EXPORTS（+1）、tests 侧读数不计。
  //   恒等式 470 + 3994 = 4464 当场核对。
  // v2.542.2（叙事脊柱 L1）：装载期 468 → 470 —— scene-intent 尾部真调 WA.registerModule
  //   （registerModule 由 store 提供）+ 它另读 store 一 ns，与既有 (file, ns) 对去重后 +1；
  //   render/inject.js 的注入分支在装载期读 sceneIntent ⇒ +1。
  //   调用期 3987 → 3994（+7）：scene-intent 读 director / plotGauge / dramaticTension（+3，store 已计）、
  //   render/inject.js 注入分支读 sceneIntent（+1）、ui/panel.js 的 VIS_NAMES（+1，ui 面计入调用期）、
  //   engines/tool-diag-tables.js 的 MODULE_EXPORTS（+1）、tests 侧读数不计。
  //   恒等式 470 + 3994 = 4464 当场核对。
  // v2.542.3（叙事脊柱 L2）：装载期 470 → 472 —— inject-tier 尾调 WA.registerModule（+1），
  //   且 render/inject.js 的注入面在装载期读 injectTier（+1）。
  //   调用期 3994 → 4001（+7）：inject-tier 读 sceneNarrative / sceneIntent / injectBudgetTables（+3）、
  //   render/inject.js 注入面读 injectTier（+1）、engines/tool-diag-tables.js 的 MODULE_EXPORTS（+1），
  //   另 +2 是它读 store（registerModule 之外的 store.get 站点归为同一 (file, ns) 对，与既有对去重后
  //   仍是 +1）与 evolution（roundOf）各一条。恒等式 472 + 4001 = 4473 当场核对。
  // v2.542.4（叙事脎柱 L3）：装载期 472 → 474（arc-phase 尾调 registerModule +1；
  //   scene-intent 在装载期多读一个 ns（arcPhase）+1）；调用期 4001 → 4009（+8：
  //   arc-phase 读 plotGauge / chapters / evolution / store（4）、scene-intent 读 arcPhase（1）、
  //   tool-diag-tables 的 MODULE_EXPORTS（1）、两处 store.transact 与 evict 归同一 ns对（1）、
  //   scene-intent 新增的 measure/record 路径（1）。恒等式 474 + 4009 = 4483 当场核对。
  // v2.542.5（L4）：装载期 474 → 476（character-drive 尾调 registerModule +1；scene-intent 在装载期
  //   多读一个 ns（characterDrive）+1）；调用期 4009 → 4012（+3：character-drive 读 store / settingsBus /
  //   __settingsRegs 三个 ns 各一条边，集合去重后按文件计；scene-intent 新增的 stakes/line 路径同文件不重复计）。
  // v2.542.12（UI 读引擎）：调用期 4016 -> 4017（+1：人物页结论卡新增 WA.characterDrive.derive
  //   一处真调用，属“UI 直接读引擎字段”的首例；装载期不变 476）；恒等式 476 + 4017 = 4493 当场核对。
  // v2.542.12（UI 接 jsonRepair）：调用期 4017 -> 4018（+1：面板 dcPayload 的 catch 改走
  //   engines/json-repair.js 的阶梯）；装载期不变 476；恒等式 476 + 4018 = 4494 当场核对。
  // v2.542.14（引擎互校）：调用期 4018 -> 4019（+1：engines/toxic-metabolism.js 真读
  //   WA.elapsedEvidence 的 parse/verify，把「这一轮推进了多久」交回证据判定）；装载期不变 476；
  //   恒等式 476 + 4019 = 4495 当场核对。
  // v2.542.16（引擎互校③）：调用期 4019 -> 4020（+1：engines/mood-glide.js 真读
  //   WA.elapsedEvidence 的 parse/verify —— 与 toxic-metabolism 同一阶梯，同族不再分裂）；
  //   装载期不变 476；恒等式 476 + 4020 = 4496 当场核对。
  // v2.542.18（引擎互校③：time-ledger 接真锚点）：调用期 4020 -> 4021（+1：engines/time-ledger.js 新增
  //   hostChat()，真读 WA.mainWin —— (engines/time-ledger.js, mainWin) 是一对**新**的 (file, ns) 边；
  //   同批新增的 WA.storyclock.readLatest / audit 只加**成员引用**（refs +3），storyclock 这个 ns 与 time-ledger
  //   的边在旧版就已存在（discipline），集合去重后不再计边 —— 这正与 v2.124.0 记过的「改了两处、边只多一条」同款）。
  //   装载期不变 476；恒等式 476 + 4021 = 4497 当场核对。
  // v2.542.20（narrative-deduction 五个导出接入 routes）：调用期 4021 -> 4022（+1：
  //   (engines/action-desk-routes.js, narrativeDeduction) 是一对**新**的 (file, ns) 边；五个成员引用
  //   只计进 refs，边以 ns 对去重）。装载期不变 476；恒等式 476 + 4022 = 4498 当场核对。
  // v2.542.21（choice-board 接进 interceptor 的已有监听位 + json-repair 回首帧）：
  //   调用期 4022 -> 4023（+1：(core/interceptor.js, choiceBoard) 新边）；装载期仍 476（json-repair 的
  //   registerModule 边在惰性档时就已计入，移回首帧不增）；恒等式 476 + 4023 = 4499 当场核对。
  // v2.542.23（导出正文接进面板）：调用期 4023 -> 4024（+1：(ui/panel.js, storyExport) 是一对**新**的
  //   (file, ns) 边 —— 该 ns 自 v2.529.0 入库后产品面零读，本版起有真消费者）。装载期仍 476
  //   （story-export 在 LOAD_ORDER 里的 registerModule 边早就计入）；恒等式 476 + 4024 = 4500 当场核对。
  // v2.542.24（API Key 迁进加密仓）：调用期 4024 -> 4025（+1：(core/api-router.js, apiVault) 新边）；
  //   装载期仍 476（api-vault 的 registerModule 边在惰性档时就已计入）；恒等式 476 + 4025 = 4501。
  // v2.543.0~v2.545.0（引擎深度第一批，逐条是 (file, ns) 对，不是站点数）：
  //   +1 (engines/dream.js, dreamSettle)              入卷口空稿闸
  //   +1 (engines/spatial-acoustics.js, lensCulling)  partial 档借隔墙叙事句
  //   +1 (engines/regional.js, weightedDraw)          区域抽签走 draw/weightOf
  //   +1 (engines/spotlight.js, followupGate)         轻提静默闸
  //   = 4025 + 4 = 4029。另：HEAD 65713bc 实测已是 4027（v2.542.25/2.542.26 有两条未跟位），
  //   本版一并补账 ⇒ 4031；恒等式 476 + 4031 = 4507。
  // v2.546.0：调用期 4031 → 4032（+1：(engines/inject-collector.js, compactTiming) 是一对**新**的
  //   (file, ns) 边 —— compactTiming.plan 自入库起产品面零读，本版在装配后真判一次折叠时机）。
  //   装载期仍 476；恒等式 476 + 4032 = 4508。
  // v2.547.0：调用期 4032 → 4035（+3 对**新**的 (file, ns) 边，逐条可核）：
  //   · (core/interceptor.js, msgAlign)          —— roundSig 的松散指纹借 loose/textOf，alignRound 借 align/stat
  //   · (core/interceptor.js, ephemeralScrub)    —— scrubReply 真调 scrub（只采用「真删且无多处命中」的结果）
  //   · (render/inject.js,    ephemeralScrub)    —— 注入落地前登记 finalItems 的结构性块
  //   装载期仍 476；恒等式 476 + 4035 = 4511。
// v2.569.0 跟位：调用期 4046 → 4050（+4 对新的 (file, ns) 边，全量回归 B2 实测
//   装载期 476 / 调用期 4050 / 合计 4526，逐条可核）：
//   · (render/inject.js,    mixedIndex)      —— v2.567.0 常驻索引注入分支真读 mixedIndex
//                                              （1998 行 `if (vis.mixedIndex && WA.mixedIndex)`）
//   · (render/inject.js,    greenKeys)       —— v2.568.0 关键词闸经 greenKeys.deriveGreenKeys 派生短键
//   · (core/interceptor.js, metabolismClock) —— v2.568.0 moodGlide.glide 之后同一点调 worldTick()
//   · (engines/mood-glide.js, playtime)      —— v2.568.0 情绪回落优先读世界钟 worldMinutes()
//   四条都是真调用点（不是「文件里出现过」），集合去重后各算一对；装载期仍 476
//   （四个文件都不在装载期读 WA）。恒等式 476 + 4050 = 4526。
//   v2.579.0 复算补账（**上一批漏跟位的既有欠账，不是本批新增**）：v2.570.0 天气直方图名额批
//   给 engines/weather.js 加了 sceneSlice 读（第 134 行 `WA.sceneSlice.read()`，注入面按玩家所在
//   地点取切片）⇒ 调用期边 +1。当时只登记了那条直方图截断，没回填本常量，于是 B2 在 v2.570.0
//   之后就一直红着（本批发现时 HEAD 的实测已是 4051 / 4527，而常量还写着 4050 / 4526）。
//   置信方式：`git worktree` 取 cdb0f32（常量最后一次写入）与 HEAD 各扫一遍，逐条 diff 得**恰好
//   一条新增、零条消失**：`engines/weather.js -> sceneSlice [call]`；order-violation 仍 0、unprovided 仍 0。
//   恒等式 476 + 4051 = 4527。供者 core/scene-slice.js 不在此边的装载期面上（weather 尾部才读）。
// v2.583.0（R254）跟位：调用期 4051 → 4054（+3 对新的 (file, ns) 边，逐条可核，用
//   `tests/module-cycle-gate.js` 的 scan() 在 4ebf0e7 与当前工作区各扫一遍、集合 diff 得到，
//   零条消失）：
//   · (engines/attire-state.js, settingsBus)    —— stateText/read 走 settingsBus.read
//   · (engines/attire-state.js, __settingsRegs) —— 设置面登记（与其余引擎同一形态）
//   · (render/inject.js,        attireState)     —— 注入分支 `if (vis.attireState && WA.attireState)`
//   装载期仍 476（该文件不在装载期读 WA：它不碰 store、不调 registerModule）。
//   恒等式 476 + 4054 = 4530。
// v2.600.0（BND-1）跟位：本锁自 v2.587.0 起十三个版本未跟位，本轮一次结清 ——
//   B2 边恒等式 477 / 4059 / 4536 → 487 / 4120 / 4607；B3 LOAD_ORDER 588 → 596；
//   B5 命名空间三面 650 / 593 / 599 → 663 / 604 / 623；B6 漂移口径 57 → 59；
//   B7 零读 ns 55 → 44（本轮 BND-1 销的是 binding 一条，其余是这十三版累积）；
//   B10 登记面 39/46 → 41/48（未在用 7 个）；B11 账本缺项 25 → 27。
//   口径一字未改：这些都是现场复算读数，不是放宽判据。
// v2.602.0（PSC-1）跟位：新增 engines/purify-scope-bridge.js 一个文件、五个调用期 ns 对
//   （purifyScope / settingsBus / __settingsRegs / clock / Date）⇒ B1 621/621/617 → 622/622/618；
//   B2 489 + 4131 = 4620；B5 664/605/623 → 665/606/627；B7 零读 ns 43 → 42（本轮销 purifyScope）。
//   v2.603.0（R278 CAL-1）跟位：calendar-custom-bridge 新增一个文件、一个 ns（calendarPlanBridge）、尾部一条 registerModule 装载期边、读 store / settingsBus / __settingsRegs / clock 四 ns 的调用期边（共 +4）
//   ⇒ B1 622/622/618 → 623/623/619；B2 489 + 4131 = 4620 → 490 + 4135 = 4625；B5 665/606/627 → 666/607/629；
//   B7 零读 ns 42 → 41（本轮销 calendarPlan）。B3 LOAD_ORDER 596 与 B6 漂移两处不动 —— 它进的是惰性档。
//   B3 LOAD_ORDER 596 与 B6 漂移（665 - 606 = 59）两处不动 —— 不动也是结论（它进的是惰性档）。
// v2.601.0（PLS-1）跟位：新增 engines/polish-bridge.js 一个文件、六个调用期 ns 对
//   （apiRouter / settingsBus / __settingsRegs / polish / clock / Date）⇒
//   B1 文件面 620/620/616 → 621/621/617；B2 488 + 4126 = 4614；B3 LOAD_ORDER 596 不动；
//   B5 三面 663/604/623 → 664/605/625；B7 零读 ns 44 → 43（本轮销的就是 polish 一条）。
//   PS：polish-bridge 进的是**惰性档**（LAZY_ORDER，与 binding/contrast/byte 同口径），不是首帧，
//   故 LOAD_ORDER 不动 —— 我第一版把它放进首帧，是照着「供者相邻」写的，现场口径不是那样。
//   B6 漂移（664 - 605 = 59）与 B10 登记面（41/48，本桥不注册 settings）两处不动 —— 不动也是结论。
// v2.620.0（V32 正文度量分台与趋势底座）跟位：新增 core/rx-kit.js 与 engines/rx-craft-brief.js 两文件
//   （调用期读 WA.clock / WA.rxKit.BANDS / store 等）⇒ B2 调用期 4335 → 4337、合计 4932 → 4934；装载期 597 不动
//   （rx-kit 进 core 首帧但零 registerModule 尾读，craft-brief 引擎进惰性档，两者都不产生装载期边）。
//   口径一字未改：现场复算读数，不是放宽判据。
// v2.623.0 跟位：611 + 4405 = 5016 → 647 + 4679 = 5326。拆解逐项可核：
  //   装载期 +36 = 36 台尾部各一次 `WA.registerModule('engines/player-*.js', …)`（与 module-registry-gate
  //     报的装载期边 647 同源，不是一个仓两套口径）；
  //   调用期 +274 = 238 + 36：238 是这 36 台自己读的 (file,ns) 去重对（每台读 store / clock / settingsBus /
  //     evolution / modules / playerIndex 等约 7 个，38 个 player 文件中 36 台新文件合计 238 对）；
  //     36 是 ui/pages/overview-blocks.js 新增的 36 个 player ns 读点（V36 双块 + V35 块各读 18 台）。
  //   两边分开记：装载期是尾调 registerModule 的一对一，调用期是「谁真读了谁」，不许用一个数替另一个。
  // v2.623.0（R295 收尾 · 玩家面写入控件）跟位：调用期 4679 → 4713（+34），装载期 647 不动、恒等式仍平。
  //   +34 逐条可核（用 audit 的差分实验复算，不是估数）：
  //     · +31 = 31 台可写簿子的尾部自登记读 `WA.playerEntryForms.slot`（每台文件 1 条）
  //     · +1  = ui/pages/overview-main.js 真调 `WA.playerEntryForms.render()`
  //     · +1  = ui/panel.js 真调 `WA.playerEntryForms.bind(panelEl)`
  //     · +1  = 新模块自身 1 条 `WA.registerModule('ui/pages/player-entry-forms.js', …)`
  //   复核方式：把新模块从文件面摘掉 ⇒ 4713→4679（差 34，=33 条跨文件消费边 + 该文件自身 1 条出边）；
  //   只剪 registerModule 那段 ⇒ 4713→4712（差恰好 1）。
  // v2.623.0（补录二 · 就地重绘 + 多格行）再跟位：调用期 4713 → 4715（+2），装载期 647 不动。
  //   +2 同样是差分实验复算出来的，不是估数：
  //     · +1 = engines/player-knowledge.js 尾部自登记读 `WA.playerEntryForms.slot`（第 32 台）
  //            —— 只摘这段 ⇒ 4715→4714；
  //     · +1 = ui/pages/player-entry-forms.js 新增读 `WA.ui`（goPage / currentPage）
  //            —— 把该文件里 `WA.ui` 全部换名 ⇒ 4715→4714；两段都摘 ⇒ 4713（回到上一批的读数）。
  //   注意这两条是**不同方向**的边：一条是引擎→控件（自登记），一条是控件→面板（就地重绘的单一入口）。
  // v2.624.0 跟位（了解账上读数面）：调用期 4715 → 4716（+1），装载期 647 不动、恒等式仍平。
  //   +1 的差分实测：ui/pages/overview-blocks.js 的 V36 块新增一条静态字面读点
  //   WA.playerKnowledge.view() ⇒ 摘掉那一行（连同它的 label 行）后调用期回 4715。
  //   只此一条：playerDeck 新增 BOOKS 条目走的是 WA.store 直读、按键名取数，
  //   不产生未有的 (file,ns) 对（store 边早已在基线里，集合去重后计数不动）。
  // v2.624.0 收尾（R296b）：调用期 4716 → 4717（+1），装载期 647 不动。
//   +1 = engines/player-index.js 的 `WA.playerDeck.books()` —— 清单单源化（index 不再自带一份
//   写死的 17 行清单，改为从跨批台面派生）。这是**新增的 (file,ns) 对**
//   （player-index → playerDeck），与 R296 那条 `WA.playerKnowledge.view()` 不同：
//   后者是已有 (ui/pages/overview-blocks.js, playerKnowledge) 对上的**新增引用点**，
//   集合去重后不动；这一条是新的一对，故边数与恒等式一起 +1。
// panel.js now reads scheduleLoop and journal; now-page already read appointment.
// v2.625.0 补账（R308 收尾；先回填漂移、再记本轮新增）：2.624.0 之后多轮功能提交未回填本常量，
//   实测基线已为 649 / 4769 / 5418（恒等式本身成立，只是常量还停在 4759）。用 worktree 各引一份
//   2.624.0（12574c1d）与 HEAD 各跑一次 audit，按 (from, to, ns) 三元组集合差分：+56 / −1，净 +55，
//   5363 → 5418（+56 里有 21 条是 engines/player-ledger.js 尾部串接 21 台玩家簿，每台一条（file,ns）对；
//   另有 char-forge / journal-ledger-page / player-ledger 三处 registerModule 自登记（记到装载期，故 649 不动）与
//   ui/pages、ui/panel.js 上的接线读点；消失的 1 条是 inject-collector → offstage-life。
//   口径仍是「边是 (file,ns) 对，不是站点数」。
// 本轮（R308 键修）再加 3 条，且逐条可核（差分实验）：649 / 4769 / 5418 → 649 / 4772 / 5421。
//   +3 = engines/aftermath.js / commission.js / operations.js 各多一条读 WA.journal.refresh（pokeJournal），
//   三份文件各一个新的 (file,ns) 对；把三处 pokeJournal 全摘掉就回到 4769。装载期边 649 不动。
// v2.624.0 跟位：647 / 4719 / 5366 → 649 / 4759 / 5408
//   （装载期 +2、调用期 +40、合计 +42；恒等式 649 + 4759 = 5408 当场成立）。
//   装载期 +2 = 两个新引擎尾部各调一次 WA.registerModule（registerModule 由 store 提供 ⇒ 各多 1 条装载期边）。
//   调用期 +40 = 两批接线的真读点按 (file, ns) 对去重后的净增（CF-1 的角色建档页与面板接线、
//   MY-1 的投手与「我的」页读口）；口径仍是「边是 (file,ns) 对，不是站点数」，故 40 与改动行数无关。
// v2.625.0（EA-1 玩家资产面）跟位：649 / 4772 / 5421 → 649 / 4780 / 5429（调用期 +8、装载期不动）。
//   装载期不动的理由：新页面尾部的 WA.registerModule 与它的读者在同一次装载里被算作
//   已经存在的 registerModule 站点的同一 (file,ns) 对；现场复算确认 649 未变。
//   调用期 +8 的构成（按 (file,ns) 对去重，不是站点数）：
//     ui/pages/player-assets-page.js → livelihood / creditLedger / pawnRedemption /
//       silverAssay / economy / commodityCirculation（六台管钱引擎）    = +6
//     ui/journal.js → playerAssetsPage（pageAssets 真调 page(s, JCTX)） = +1
//     ui/journal.js → 无新 ns 的第二条不计（PAGES/TABS 是同文件内部表）
//   恒等式 649 + 4780 = 5429 当场成立。
// v2.626.0（R311）跟位：649 / 4780 / 5429 → 649 / 4786 / 5435（调用期 +6、装载期不动）。
  //   装载期不动的理由：新页面在**装载期一个 ns 都不读**（全部读取都发生在 page() /
  //   点击回调里），故装载期边增量 0；它也**没有**调 WA.registerModule（这一条与本仓
  //   早期 ui/pages 页不同 —— 那些页尾部调了，本页没有，因为 refFiles 的 +1 来自
  //   WA.actionDesk / WA.world 两处真读）。现场复算确认 649 未变。
  //   调用期 +6 的构成（**用 git worktree 把 HEAD 与工作区各跑一遍 audit() 求边集差**，
  //   不是按改了几处代码猜；实测新增 6 条、消失 0 条）：
  //     ui/journal.js → engines/action-desk.js [actionDesk]              （do-action 分支真读 board/actFromScene）
  //     ui/journal.js → index.js [mainWin]                              （取 SillyTavern 上下文）
  //     ui/journal.js → ui/pages/player-action-page.js [playerActionPage]（pageAct 真调 page(s, JCTX)）
  //     ui/pages/player-action-page.js → engines/action-desk.js [actionDesk]（board / sources）
  //     ui/pages/player-action-page.js → index.js [mainWin]             （同上，读玩家身份）
  //     ui/pages/player-action-page.js → engines/world.js [world]       （where 取地点）
  //   恒等式 649 + 4786 = 5435 当场成立。
  // v2.627.0（R312 待办页）跟位：649 / 4786 / 5435 → 649 / 4788 / 5437（调用期 +2、装载期不动）。
  //   装载期不动的理由与 R311 同款：新页面在装载期一个 ns 都不读，也不调 WA.registerModule。
  //   调用期 +2 的构成（**用 git worktree 把 HEAD 与工作区各跑一遍 audit() 求边集差**，
  //   实测新增 2 条、消失 0 条）：
  //     ui/journal.js → ui/pages/player-todo-page.js [playerTodoPage]（pageTodo 真调 page(s, JCTX)）
  //     ui/pages/player-todo-page.js → core/unified-pending.js [unifiedPending]（collect() 纯读）
  //   恒等式 649 + 4788 = 5437 当场成立。
  // v2.628.0（R313 存档页）跟位：649 + 4788 = 5437 → 649 + 4791 = 5440。
  //   求法照旧不猜：`git worktree add --detach /tmp/wa_head313 HEAD` 建干净树，两侧各
  //   M.audit() 取 graph.edges，序列化成 from|to|ns 做集合差 —— 实测**新增 3 条、消失 0 条**：
  //     ui/journal.js → ui/pages/player-saves-page.js [playerSavesPage]（pageSaves 真调 page）
  //     ui/pages/player-saves-page.js → engines/checkpoints.js [checkpoints]（读 stat/list）
  //     ui/journal.js → engines/checkpoints.js [checkpoints]（点击分支真调 save/restore/remove）
  //   三条全在调用期（装载期 649 不动：新页面不 require 任何模块，尾部也不调 registerModule）
  //   ⇒ 调用期 4788 → 4791、合计 5437 → 5440。
  // v2.629.0（R314 所知页）跟位：649 + 4791 = 5440 → 649 + 4795 = 5444。
  //   求法照旧：worktree 建干净树，两侧各 M.audit() 取 graph.edges 做 from|to|ns 集合差 ——
  //   实测**新增 4 条、消失 0 条**：
  //     ui/journal.js → ui/pages/player-know-page.js [playerKnowPage]（pageKnow 真调 page）
  //     ui/pages/player-know-page.js → engines/dormant-ladder.js [dormantLadder]（读 view()）
  //     ui/pages/player-know-page.js → engines/misbelief.js [misbelief]（读 view({id})）
  //     ui/pages/player-know-page.js → compat/host.js [compat]（读宿主上下文的 name1）
  //   四条全在调用期（装载期 649 不动：新页面不 require 任何模块、尾部也不调 registerModule）
  //   ⇒ 调用期 4791 → 4795、合计 5440 → 5444。
  // v2.630.0（NDE 缝合批）：649 + 4795 = 5444 → 653 + 4795 = 5448。
  //   装载期 +4 = 四个新引擎尾部各调 WA.registerModule（registerModule 由 core/store.js 提供，
  //   供者在装载清单前段、新引擎排在其后 ⇒ order-violation 仍 0）⇒ 各多 1 条装载期硬边。
  //   调用期 +4（4795 → 4799，本批**真实接线**后的实测增量）：四个引擎各接一个真实产品读点 ——
  //     · engines/director-plan-log.js → WA.planBaselineGuard.guard（baseline() 与 view().baseline）
  //     · engines/plot-gauge.js → WA.tensionWakeup.evaluate / checkBreaker（wakeOf() 与 tension().wake）
  //     · engines/thread-sprout.js → WA.slotCapEnforcer.enforce（封顶判据由引擎裁，行为逐字不变）
  //     · compat/mvu.js → WA.statePollutionFilter.sanitize（stat_data 污染点数进 compatMvu.status()）
  //   四台引擎自身仍是纯函数（零 store.transact / 零 store.patch / 零 settingsBus），
  //   故装载期一分不动、调用期只多这四条 (file, ns) 对。
  //   ⚠ 首版口径（已作废，留档）：先只建四文件、只出 readonly 裁决时实测 653 + 4795 = 5448；
  //   本批把四个读点真接上后才是 4799 —— 按实测跟位，不按「改了四处」猜。
  // v2.631.0（R316 世间页）：653 + 4799 = 5452 -> 653 + 4814 = 5467（装载期一分不动，
  //   调用期 +15）。逐条可核，全部是新页带来的**新 (file, ns) 对**：
  //     · ui/pages/player-world-page.js -> 八个 stdView 引擎（festivalFair / nightWatch /
  //       fireWatch / brokerHouse / divinationCraft / wardCompact / saltFranchise /
  //       identityLedger）各一条：BLOCKS 里每块一个 read()，函数体是 WA.<ns>.view() 字面调用
  //       （**不是** WA[cfg.ns] 动态取：动态取任何静态扫描器都看不见，读面与零读账都会失真）；
  //     · 五个定制块 aftermathImpact / cityFolklore / publicAgenda / customLax / routinePacing
  //       各一条，读口形状与 stdView 不同，各自如实处理；
  //     · ui/pages/player-world-page.js -> store 一条（cityFolklore 那块只能读只读快照，见 D 面）；
  //     · ui/journal.js -> playerWorldPage 一条（pageWorld 字面调 WA.playerWorldPage.page）。
  //   装载期 653 不变：新页面排 ui/journal.js 之前，尾部没有 registerModule（UI 层不登记）。
  // v2.632.0（R317 运转页）：653 + 4814 = 5467 -> 653 + 4827 = 5480（装载期一分不动，
  //   调用期 +13）。+13 逐条可核，全部是新页带来的**新 (file, ns) 对**：
  //     · ui/pages/player-works-page.js -> 十二台引擎各一条：worldClock / portal / liaison /
  //       arcPhase / factContinuity / branchContinuity / settingsIndex / saveCurve /
  //       worldSingularity / worldLoopLog / narrativePreset / costGuard —— 每块一个
  //       blockXxx()，函数体是 WA.<ns>.view()（或 coverage/report/getSingularityState）字面调用
  //       （**不是** WA[cfg.ns] 动态取：动态取任何静态扫描器都看不见 —— R316 首版即因此返工）；
  //     · ui/journal.js -> playerWorksPage 一条（pageWorks 字面调 WA.playerWorksPage.page）。
  //   装载期 653 不变：新页面排 ui/journal.js 之前，尾部没有 registerModule（UI 层不登记）。
  //   ⚠ 本批 12 台引擎并没有「从零读面离场」：它们在静态读面里早已有产品读者
  //   （engines/action-desk-routes.js 的路由表与 engines/tool-diag-tables.js 的诊断表），
  //   故 B7 零读面 39 **不动**；本批的增量是「玩家手上第一次有读口」，不是「静态面新读者」。
  // v2.644.0（R318 世道页）：653 + 4827 = 5480 -> 653 + 4834 = 5487（装载期一分不动，调用期 +7）。
  // v2.644.0（R319 底账页）：653 + 4834 = 5487 -> 653 + 4843 = 5496（装载期不动；
  //   调用期 +9 = 八台引擎各一条边 + journal → playerLedgerPage 一条边；同一 ns 的
  //   stat() 与 getSettings() 两次调用只算一条 ns 边，所以不是 +16）。
  //   +7 = 六台引擎各一条（demographicFlow / commonsGovernance / knowledgePractice /
  //   riskPooling / roleConflict / institutionalInertia，全是 *Projection() 字面调用）
  //   + ui/journal.js -> playerCivicPage 一条（pageCivic 字面调 page）。
  // v2.644.0（R320 余绪页）：653 + 4843 = 5496 -> 653 + 4852 = 5505（装载期一分不动，调用期 +9：
//   八台引擎各一条边 + journal -> playerAftermathPage 一条；同一 ns 的
//   stat() 与行集口（list/residue/remembrance）多次调用只算一条 ns 边，故不是 +16）。
  // v2.655.0 跟位（V41 §2 第二批）：758/5393/6151 -> 760/5396/6156。
//   装载期 +2 = 两个新引擎尾部各调一次 registerModule；调用期 +3 = worldbook.js 读 wbIndex、
//   worldbook.js 读 wbConstraints、backstage.js 读 wbConstraints 各一条 (file, ns) 边
//   （同一文件对同一 ns 多次调用只算一条，故不是 +9）。恒等式 760 + 5396 = 6156 当场核对。
// v2.656.0 跟位（V42）：三台新引擎尾部各调一次 WA.registerModule ⇒ 装载期边 +3（760 -> 763）；
//   调用期 +9 是 epistemic-mask 真读 sentenceSplit / epistemicGraph / noesis / antiOmniscience /
//   store / settingsBus / __settingsRegs（(file, ns) 对去重后实测九条）。恒等式 763+5405=6168。
// V43 与 V42 的调用期差集为 foreshadow → world、agency → noesis、monologue → store。
// v2.657.0（V44 自运转）：763 不变，5408 -> 5418 / 6171 -> 6181（+10 条调用期 (file, ns) 边，逐条可核）：
//   core/store.js|livingWorld（store 就绪后 resumeAutonomy）、engines/living-world.js|{calendar,elsewhere,emit,farfield,offlineTick,world}
//   （逐日结算链 + 面板读数）、ui/pages/overview-main.js|panelWorldPulse、
//   ui/pages/overview-world-pulse.js|livingWorld、ui/panel.js|livingWorld（委托绑定）。
//   装载期一分不动：新调度全部发生在运行时，没有一个在装载期读 ns 成员做求值。恒等式 763 + 5418 = 6181 当场核对。
// v2.670.0（A 方案①）跟位：调用期 5490 -> 5492（+2：ui/panel.js|uiHost 与 ui/ui-host.js|store），
//   装载期 777 不动（新文件尾部的 registerModule 读 store，与既有 ui 文件同形 —— 已计入基线口径）。
//   恒等式 777 + 5492 = 6269 当场核对。
// v2.670.0（A 方案②）跟位：777 / 5492 / 6269 -> 777 / 5633 / 6410。装载期一分不动（七本段文件
//   装载期零上游读，尾部 registerModule 不计边）；调用期 +141 = 七本段体里逐字搬过来的 WA.* 读点
//   （同一 (file, ns) 去重后的净增量）。恒等式 777 + 5633 = 6410 当场核对。
A(a.edgesLoad === 777 && a.edgesCall === 5633 && a.edgesAll === 6410 && a.identityOk,
  // v2.652.0（本轮 · O8 设置口收口）：5239 + 5943 → 5242 + 5946（装载期一分不动，调用期 +3：
  //   三块新面各自新增一条 `settingsBus` 边 —— era-block / parallel-block / transplant-block
  //   在 render 的设置区里读 `WA.settingsBus.boundsOf(key)`（区间取自登记表声明），
  //   三块各算一条 (file, ns) 边。同一文件里 setSettings/getSettings 多次调用只算一条，
  //   故不是 +6 或 +9。装载期不动是因为本块仍不读任何 ns 的成员做装载期求值。）
  //   恒等式 476 + 4012 = 4488 当场核对。
    'B2 边恒等式：装载期 ' + a.edgesLoad + ' + 调用期 ' + a.edgesCall + ' = ' + a.edgesAll
    + '（v2.117.0（计划二 B1–B6）：新增 engines/act.js / engines/opportunity.js /'
    + ' engines/recipe.js 三文件（act / opportunity 尾读 registerModule ⇒ 装载期边 +1；'
    + '三者调用期读 store/clock/evict/org/intel/theme ⇒ 调用期 +33）'
    + '（v2.123.0（优化计划 P3 + P4）：render/inject.js 真调 injectBudget.incrementalCost 与'
    + ' timeline.hashText、engines/tool-diag.js 真读 perfTrace.bandCompare（面板那一处同成员去重）'
    + ' ⇒ 调用期 +3，37 / 1054 / 1091 → 37 / 1057 / 1094；本常量在 v2.123.0 漏回填，v2.124.0 补账）'
    + '（运行期定案 37 条装载期读；静态引用 1091 条里 1054 条是调用期，'
    + '拿 909 判次序会报 281 条噪声；v2.110.0（计划一 #21/#22 + 计划二 #39/#70）新增 core/fault-context.js / core/schema.js / core/permissions.js 三文件后：装载期边 23 不变、调用期 +9（归因为提供方）、文件面 +3）'
    + ' v2.111.0（计划二 #67/#69）新增 core/audit-log.js（auditLog）与 core/sanitize.js（sanitize）两文件后：装载期边 23 不变、调用期 +5（store 的审计写入 + permissions 两处拒绝留痕 + 面板字面调用 sanitize）、文件面 +2）'
    + ' v2.112.0（计划二 #31/#32/#33 + #36/#37/#38/#40）新增 engines/chrono.js（chrono）与 engines/collab.js（collab）两文件后：装载期边 23 不变、调用期 +15（chrono 只读 store/clock、collab 只读 store/inputGuard，两者都不在装载期读 WA）、文件面 +2）' + ' v2.114.0（计划二 #56/#68）新增 core/sandbox.js（sandbox）与 core/plugin.js（plugin）两文件后：装载期边 23 → 25（两模块尾部都调 WA.registerModule 登记自己，而 registerModule 由 store 提供 ⇒ 各多 1 条装载期硬边；两者初版排在 store 之前，现场报 2 条 order-violation，已移到 store 之后修正）、调用期 +12（store 两处 WA.plugin.fire + tool-diag 诊断节 + 面板字面调用）、文件面 +2） v2.114.0 收口：engines/collab.js（prune 三处）与 engines/chrono.js（entries 落盘后挤出）各接 WA.evict.array ⇒ 调用期再 +2（915 / 940，2 条新站点引用 core/evict.js）'
    + ' v2.129.0（拓展计划 A1–A10）：新增十个引擎文件（userlock / rewriter / storyclock / rhythm-loop / motif /'
    + ' beat-mask / preset-world / power-anchor / request-viewer / wb-search）⇒ 文件面 140 → 150、有引用 148。'
    + '装载期边 37 → 47：十个文件尾部各调 WA.registerModule（registerModule 由 store 提供）⇒ 各 +1；'
    + '它们分三组插在 render/inject.js 之前与之后，全部排在 store 之后，现场 order-violation 0。'
    + '调用期 1072 → 1125（+53）：五条产注入块的引擎（userlock / rhythm-loop / motif / beat-mask / power-anchor）'
    + '在 render/inject.js 真调 buildBlock；rewriter / storyclock 为旁路；preset-world / request-viewer /'
    + ' wb-search 三条旁路只在 tests/run.js 与 ui/panel.js 接读者。LOAD_ORDER 139 → 149（同十个文件）。'
    + ' v2.136.0（E6）：新增 engines/foreshadow.js（foreshadow 命名空间）⇒ 文件面 162 → 163、有引用 160 → 161、LOAD_ORDER 161 → 162；装载期边 59 → 60（尾部调 WA.registerModule，registerModule 由 store 提供）；调用期 1178 → 1185（它读 store / clock / inputGuard / settingsBus 四 ns，并经 tool-diag 的诊断节与 render/inject.js 的注入分支各被读一次）；命名空间面：静态提供方 191 → 192、账本 167 → 167、读面 170 → 171。'
    + ' v2.138.0（E7 + E5）：文件面 163 → 164、有引用 161 → 162、LOAD_ORDER 162 → 163；'
    + '装载期边 60 → 62、调用期 1185 → 1191、合计 1245 → 1253；命名空间面：静态提供方 192 → 193、'
    + '账本 167 → 168、读面 171 不变（新增的 apiRouter / inputGuard / workflow 三个 ns 都早已在读面内）。'
    + ' **逐条 diff（HEAD 树 256aead vs 工作区，只算 (file, ns) 对、集合去重）实测恰好 8 条新增、0 条消失**：'
    + ' E7 给 engines/hazard.js 加 workflow 节点（chain after / order 13），尾部真调 `WA.workflow.register`'
    + ' ⇒ +1 装载期边（workflow 由 core/workflow.js 提供，供者 LOAD_ORDER 下标在前，order-violation 仍 0）；'
    + ' 另有 ui/settings.js → hazard 一条**调用期**边 —— E7 的面板读数行（wa-hzwx-view）真读'
    + ' hazard.getSettings / hazard.stat，这也是那两个成员从死导出面离场的原因（人真读了）。'
    + ' E7 自身**没有再添调用期边**：rollAll 新读的 settingsBus（联动开关）与 clock（上轮结算时刻）'
    + '在基线就已作为 (engines/hazard.js, ns) 对存在（E6 的结算链同读这两个 ns），集合去重后计数不动 ——'
    + ' 这正与 v2.124.0 记过的「文件改了两处、边只多一条」同款：边是 (file, ns) 对，不是站点数。'
    + ' E5 新增 engines/ensemble.js（ensemble 命名空间）⇒ 尾部同样调 WA.registerModule'
    + '（registerModule 由 store 提供）⇒ +1 装载期边；调用期 +5：apiRouter（并发取模型通道）/'
    + ' clock（超时与耗时刻度）/ inputGuard（入参净化，与 hazard 同款口径）/ settingsBus（配置面）'
    + ' / __settingsRegs（设置注册槽，全仓同一形态）。合计装载期 +2、调用期 +6、总计 +8 = 实测 8 条，'
    + ' 恒等式 62 + 1191 = 1253。专锁 tests/ensemble-v2138.js 的 N 面另钉「它零 store.transact / 零 store.patch」'
    + '（本门禁的 store 边只算 ns 对，读不出这一层；两条判据互补，不互相代替）。');
    // v2.161.0（TP3 页面恢复入口）：调用期 1382 → 1383（+1）、装载期 81 不变。
    //   新增的唯一一条 (file, ns) 对是 **engines/offline-return.js → index.js 的 mainWin** ——
    //   页面恢复入口要拿宿主窗口挂 `visibilitychange` / `pageshow`（与 playtime.win() 同规：
    //   `WA.mainWin || window`，故「真实宿主存在」时这条边在）。其余读面（clock / store /
    //   playtime / offlineTick / evolution / world / life / rand / inputGuard / settingsBus / log）
    //   在基线就已作为 (file, ns) 对存在，集合去重后不动。恒等式 81 + 1383 = 1464。
    //   为什么页面入口不新增**装载期**边：它不调 WA.registerModule、也不调 WA.workflow.register
    //   （入口是事件面的，不是链上的）—— 这一点由 tests/s3-tp3-v2161.js 的 A 段单独钉住。
    // v2.165.0（TX1）：装载期 82 → 83（diplomacy 尾部真调 WA.registerModule，registerModule 由
    //   store 提供）；调用期 1395 → 1404（+9）：diplomacy 自身读 store/clock/inputGuard/settingsBus/
    //   evolution/inst 六 ns（部分在基线内集合去重后不新增，真正新增的 (file, ns) 对来自它的
    //   三处新读者 —— render/inject.js 注入分支、ui/panel.js 控件（含 getSettings 初值渲染与
    //   setSettings 开关）、engines/tool-diag.js 诊断节（secDiplomacy 读 pairId/diagnose））。
    //   恒等式 83 + 1404 = 1487。
    // v2.167.0（TX2）：装载期 83 → 84（agency 尾部真调 WA.registerModule，registerModule 由
    //   store 提供）；调用期 1404 → 1415（+11）：agency 自身读 store/plan/act/life/inputGuard/
    //   settingsBus/clock 七 ns（部分在基线内集合去重后不新增，真正新增的 (file, ns) 对来自
    //   它的三处新读者 —— render/inject.js 注入分支、ui/panel.js 控件（含 getSettings 初值渲染
    //   与 setSettings 开关）、engines/tool-diag.js 诊断节（secAgency 读 diagnose/stat））。
    //   恒等式 84 + 1415 = 1499。
  // v2.173.0（TX4b）：装载期 90 不变、调用期 1481 → 1486、合计 1571 → 1576。
  //   归因**实证而非估计**：把 HEAD 与工作区的边集各自 dump 成 `from|ns|kind` 行再逐行 diff，
  //   实测恰好 5 条新增、0 条消失，且全部同族 —— ui/panel.js → aftermath / commission /
  //   investigation / operations / storyChoice（各 1 条 call 边）。即本轮把 TX4/TX6/TX7/TX8/TX9
  //   五段面板接上真消费方后，面板第一次读这五个模块的命名空间；这与 TX1/TX2 记过的
  //   「diplomacy / agency 自身读七 ns，真正新增的 (file, ns) 对来自它的三处新读者（含 ui/panel.js）」
  //   是同款。**装载期 90 不变**：本轮不新增模块，故没有新的 registerModule 尾调边
  //   （TX3 freight 的装载期边在 v2.167.0 就已入账）。恒等式 90 + 1486 = 1576。
  // v2.140.0（F1）：LOAD_ORDER 164 → 165（engines/noesis.js 入序）。
  // v2.141.0（F2）：LOAD_ORDER 165 → 167（engines/lifeline.js 入序，紧随 noesis）。
  // v2.142.0（F3）：LOAD_ORDER 167 → 167（engines/perspective-lock.js 入序，紧随 lifeline）。
  // v2.153.0（RX5+RX6）：LOAD_ORDER 175 → 177（两个新引擎入序，紧随 storage-forecast）。
  // v2.154.0（RX4+RX7）：LOAD_ORDER 177 → 179（两个新引擎入序，紧跟 branch-tree）。
  // v2.165.0（TX1）：LOAD_ORDER 184 → 185（engines/diplomacy.js 入序）。
  // v2.167.0（TX2）：LOAD_ORDER 185 → 186（engines/agency.js 入序）。
  // v2.187.0（E4）：LOAD_ORDER 206 → 207（新增 engines/campaign.js）。
  // v2.192.0（U5）：新增 engines/reject-recovery.js（rejectRecovery 命名空间），它尾部调 WA.registerModule 登记自己 ⇒ 文件面 216 → 217、解析出别名 216 → 217、有引用 214 → 215、装载期边 106 → 107（合计 1777 → 1778）；它不读任何既有 ns（只用 registerModule 登记）⇒ 调用期 1671 不变；命名空间面：静态提供方 249 → 250、账本 211 → 212、读面 224 不变（rejectRecovery 的读者是专锁与核对器，静态扫描下不进读面 —— 与既有 static-only 差同性质）。
  // v2.193.0（第二批 · U1）：新增 engines/beat-facade.js（beatFacade 命名空间），它尾部调 WA.registerModule 登记自己 ⇒ 文件面 217 → 218、解析出别名 217 → 218、有引用 215 → 216、装载期边 107 → 108；它不在装载期读任何 ns，但**在调用期**读四个家族成员（beatReport / planAudit / beatLedger / genGate）与 rejectRecovery，并在 tool-diag 的诊断表里被登记 ⇒ 调用期 1671 → 1674、合计 1778 → 1782；LOAD_ORDER 216 → 217；命名空间面：静态提供方 250 → 251、账本 212 → 213（由 module-registry-gate --update 重写）、读面 224 → 225（beatFacade 在 tool-diag 被真读）。
  // v2.287.0（EXV7-3）：LOAD_ORDER 现场长度为 330；仍只对运行期定案的装载边判序。
  // v2.293.0（EXV7-4~9 收口跟位）：world-autobiography 与 populate 两模块入序 ⇒ LOAD_ORDER 330 → 332。
  // v2.294.0（V8 收口）：LOAD_ORDER 334 → 336（新增两台入序引擎）。
  // v2.297.0（V11 立项轮跟位）：LOAD_ORDER 338 → 339（core/unified-pending.js 入序）。
  // v2.401.0(OPV23):实测回填（LOAD_ORDER 440 → 452，ui/pages 四段文件与关联模块入序）
  // v2.524.0（V27 拓展线）：LOAD_ORDER 506 → 515（九台引擎入序，实测回填）。
  // v2.524.0（V27 优化线）：LOAD_ORDER 516 → 521（本批新增的五个 OPV27 模块入序，实测回填）。
  // v2.529.0（V29 OPV29-10/09）：两个表文件入序（LOAD_ORDER 561 → 563，实测回填）。
  // v2.529.0（V29 OPV29-07 + OPV29-08）：两个表文件各入序一档 ⇒ 567 ⇒ 567 ⇒ 568（实测回填）。
  // v2.529.0（缝合批 19 件）：index.js LOAD_ORDER 与 tests/run.js LOAD 双登记各 +19 ⇒ **587**（实测）。
  // v2.533.0（OPV30 收口）：五台缝合件入首帧面 ⇒ LOAD_ORDER 569 → 574（实测回填）。
  // v2.542.2（叙事脊柱 L1）：index.js LOAD_ORDER 与 tests/run.js LOAD 双登记各 +1（紧跟 dramatic-tension、
  //   早于 render/inject.js）⇒ 577 → 578，实测回填。order-violation 仍 0（它读的三个 ns 前置都在其前）。
  // v2.542.2（叙事脊柱 L1）：index.js LOAD_ORDER 与 tests/run.js LOAD 双登记各 +1（紧跟 dramatic-tension、
  //   早于 render/inject.js）⇒ 577 → 578，实测回填。order-violation 仍 0（它读的三个 ns 前置都在其前）。
  // v2.542.3（叙事脊柱 L2）：index.js LOAD_ORDER 与 tests/run.js LOAD 双登记各 +1 ⇒ 578 → 579（实测回填）。
  // v2.542.4（叙事脎柱 L3）：LOAD_ORDER 与 run.js LOAD 双登记各 +1 ⇒ 579 → 580。
  // v2.542.5（L4）：LOAD_ORDER 与 run.js LOAD 双登记各 +1 ⇒ 580 → 581。
  // v2.542.21：L OAD_ORDER 581 -> 582（json-repair 从惰性档回首帧：面板真读它，不能迟装）。
  // v2.542.23：LOAD_ORDER 582 -> 583（story-export 从惰性档回首帧：工具页两个按钮真调它）。
  // v2.542.24：LOAD_ORDER 583 -> 584（api-vault 从惰性档回首帧：api-router 首帧就调它）。
  // v2.545.0 跟位：584 -> 585（HEAD 65713bc 实测已 585，存量 +1 未跟位；本版按实测补账）
  // v2.583.0（R254）：index.js LOAD_ORDER 与 tests/run.js LOAD 双登记各 +1（attire-state 紧跟
  //   appearance、早于 render/inject.js）⇒ 585 → 586。order-violation 仍 0（它读的 settingsBus 在前）。
  // v2.585.0：appearance-lexicon 紧跟 appearance 装载 ⇒ LOAD_ORDER 586 → 587（order-violation 仍 0）。
  // v2.616.0：三件导演引擎从惰性档回首帧（ui/panel.js 真读 WA.directorReview，
  //   director-redline / director-plan-log 同批进首帧，紧跟 engines/director.js 之后）
  //   ⇒ LOAD_ORDER 596 → 599、LAZY_ORDER 30 → 27，惰性档非空约束未被破坏。
  // v2.623.0（R295 收尾）：LOAD_ORDER 659 → 660 —— ui/pages/player-entry-forms.js 进首帧面
  //   （必须在 overview-blocks 之后、ui/panel.js 之后：前者提供 render 的块、后者真调 bind）。
  // v2.624.0 跟位：LOAD_ORDER 660 → 664 —— 上述四个新文件全部进首帧面
   //   （两个引擎须在 store 之后、两个 ui 页须在 ui/panel.js 与 ui/pages/overview-blocks.js 之后；
   //   现场 order-violation 仍为 0，B4 不动）。
   // v2.625.0（EA-1）：LOAD_ORDER 664 → 665（index.js 的装载清单多一行
//   'ui/pages/player-assets-page.js'）。order-violation 仍 0：新页面排在 ui/journal.js 之前，
//   而它只读六台早已在前的引擎 ⇒ 无逆序。
// v2.626.0（R311）：LOAD_ORDER 665 → 666（index.js 的装载清单多一行
  //   'ui/pages/player-action-page.js'）。order-violation 仍 0：新页面排在 ui/journal.js 之前，
  //   而它只读早已在前的 action-desk 与 core/world ⇒ 无逆序。
  // v2.627.0（R312）：LOAD_ORDER 666 → 667（index.js 的装载清单多一行
  //   'ui/pages/player-todo-page.js'）。order-violation 仍 0：新页面排在 ui/journal.js 之前，
  //   而它只读早已在前的 core/unified-pending ⇒ 无逆序。
  // v2.628.0（R313）：LOAD_ORDER 667 → 668（index.js 的装载清单多一行
  //   'ui/pages/player-saves-page.js'）。order-violation 仍 0：新页面排在 ui/journal.js 之前，
  //   而它只读早已在前的 engines/checkpoints.js ⇒ 无逆序。
  // v2.629.0（R314）：LOAD_ORDER 668 → 669（index.js 的装载清单多一行
  //   'ui/pages/player-know-page.js'）。order-violation 仍 0：新页面排在 ui/journal.js 之前，
  //   而它只读早已在前的 dormant-ladder / misbelief / compat ⇒ 无逆序。
  // v2.630.0（NDE 缝合批）：LOAD_ORDER 669 → 673（index.js 装载清单多四行，
  //   紧跟 engines/director-plan-log.js 之后）。四个引擎只依赖 registerModule ⇒ 排在 store 之后
  //   即无逆序，现场 order-violation 仍 0（B4 不动）。
  // v2.631.0（R316）：LOAD_ORDER 673 -> 674（index.js 的装载清单多一行
  //   'ui/pages/player-world-page.js'）。order-violation 仍 0：新页面排在 ui/journal.js 之前，
  //   而它只读早已在前的 store 与十三个引擎 ⇒ 无逆序。
  // v2.632.0（R317）：LOAD_ORDER 674 -> 675（index.js 的装载清单多一行
  //   'ui/pages/player-works-page.js'）。order-violation 仍 0：新页面排在 ui/journal.js 之前，
  //   而它只读早已在前的十二台引擎 ⇒ 无逆序。
  // v2.644.0（R318）：LOAD_ORDER 675 -> 676（index.js 装载清单多一行 'ui/pages/player-civic-page.js'）。
  // v2.644.0（R320）跟位：LOAD_ORDER 677 -> 678（+1 = ui/pages/player-aftermath-page.js）。
  // v2.655.0 跟位（V41 §2 第二批）：LOAD_ORDER 771 -> 773（两个新引擎各一行，且都在 worldbook 之前）。
// v2.656.0 跟位（V42）：LOAD_ORDER 773 -> 776（三台新引擎各一行，且都在 render/inject.js 之前）。
// v2.670.0（A 方案①）跟位：LOAD_ORDER 792 -> 793（index.js 装载清单多一行 'ui/ui-host.js'，排在 ui/panel.js 之前）。
A(a.edgesLoad >= 20 && a.orderLen === 800,
    'B3 次序判据只在运行时定案的 ' + a.edgesLoad + ' 条装载期边上判（LOAD_ORDER ' + a.orderLen + ' 条）');
  A(a.orderViolation.length === 0,
    'B4 装载期边零次序违规（供者 LOAD_ORDER 下标恒 < 消费方）');
  // v2.141.0（F2）：静态提供方 195 → 196、账本 170 → 171、读面 173 → 174（lifeline 由
  //   module-registry-gate --update 落进账本，读面含上面那五处新读者）。
  // v2.142.0（F3）：静态提供方 196 → 197、账本 171 → 172、读面 174 → 175（perspective 由
  //   module-registry-gate --update 落进账本，读面含上面那四处新读者）。
  // v2.153.0（RX5+RX6）：静态提供方 205 → 207、账本 179 → 181、读面 183 → 186
  //   （plotGauge / branchTree 由 module-registry-gate --update 落进账本，
  //   读面含 tool-diag 两节与 ui/panel.js 的 11 枚控件）。
  // v2.154.0（RX4+RX7）：静态提供方 207 → 209、账本 181 → 183、读面 186 → 188
  //   （worldBridge / ecoAudit 由 module-registry-gate --update 落进账本，
  //   读面含 tool-diag 两节与 ui/panel.js 的联网页控件）。
  // v2.165.0（TX1）：静态提供方 214 → 216、账本 188 → 189、读面 193 → 194
  //   （diplomacy 与新消费面 render/inject.js 注入分支 + ui/panel.js 控件 + tool-diag 诊断节；
  //   静态 +2 = diplomacy 命名空间与 __settingsRegs 之外的引擎面新增，账本经 --update 落定）。
  // v2.167.0（TX2）：静态提供方 216 → 218、账本 189 → 190、读面 194 → 195
  //   （agency 与新消费面 render/inject.js 注入分支 + ui/panel.js 控件 + tool-diag 诊断节；
  //   静态 +2 = agency 命名空间与 clock 消费面新增，账本经 --update 落定）。
  // v2.187.0（E4）：命名空间三面各 +1（静态提供方 240 → 241 / 账本 202 → 203 /
  //   读面 217 → 218）—— campaign 是一个新命名空间，且**三面同时 +1**：
  //   它自己提供 ns、登记进 module-registry 账本、又被 tool-diag 与面板读到。
  // v2.192.0（U5）：新增 engines/reject-recovery.js（rejectRecovery 命名空间），它尾部调 WA.registerModule 登记自己 ⇒ 文件面 216 → 217、解析出别名 216 → 217、有引用 214 → 215、装载期边 106 → 107（合计 1777 → 1778）；它不读任何既有 ns（只用 registerModule 登记）⇒ 调用期 1671 不变；命名空间面：静态提供方 249 → 250、账本 211 → 212、读面 224 不变（rejectRecovery 的读者是专锁与核对器，静态扫描下不进读面 —— 与既有 static-only 差同性质）。
  // v2.193.0（第二批 · U1）：新增 engines/beat-facade.js（beatFacade 命名空间），它尾部调 WA.registerModule 登记自己 ⇒ 文件面 217 → 218、解析出别名 217 → 218、有引用 215 → 216、装载期边 107 → 108；它不在装载期读任何 ns，但**在调用期**读四个家族成员（beatReport / planAudit / beatLedger / genGate）与 rejectRecovery，并在 tool-diag 的诊断表里被登记 ⇒ 调用期 1671 → 1674、合计 1778 → 1782；LOAD_ORDER 216 → 217；命名空间面：静态提供方 250 → 251、账本 212 → 213（由 module-registry-gate --update 重写）、读面 224 → 225（beatFacade 在 tool-diag 被真读）。
  // v2.194.0（U2 批次③）：**静态提供方 251 → 252**（+1）—— 不新增文件、不新增账本位；
  //   新增的那一个 ns 是 `engines/agency.js` 的模块内自证槽 `__agencyStepShapeWarn`
  //   （读口形状偏差时点亮，与同族的 `__agencyWarn` / `__diplomacyWarn` / `__freightWarn`
  //   **完全同形态**，后者本来就在静态提供方里、也本就在零读名单里）⇒ 账本 213 与读面 225 不动。
  // v2.194.0（U2 批次④）：**三面均不变**（252 / 213 / 225）—— 本批零新增命名空间：
  //   两个模块的新增记号全部是**模块内函数**（`nestedTx` / `chainInflight` / `inChainDraft` /
  //   `readEffects` / `markInflight` / `rowForWrite` / `laneBlocked` / `_clearLaneIfBlocked`），
  //   不挂 `WA.*`。**这一点是刻意选的**：上一批（批次③）为「形状偏差」加了自证槽
  //   `__agencyStepShapeWarn`，本批一度照抄加了 `__aftermathWarn` / `__storyChoiceWarn`，
  //   但实测发现**它们的点亮条件不可达**（读口 `find` 与写口 `rowForWrite` 查的是同一层同一份，
  //   find 通过 ⇒ rowForWrite 也必通过）⇒ 那是一个零调用的死自证位，按本仓口径**不该留**。
  //   撤掉后：静态提供方不涨（252 与批次③持平）、零读名单不涨（27）、账本与读面一动不动。
  // v2.287.0（EXV7-3）：现场命名空间三面复测为静态提供方/账本/读面 371/325/334；
  //   提供方与账本仍保持 46 项有理由差集，nsFaceDrift 另行钉零。
  // v2.293.0（EXV7-4~9 收口跟位）：新 ns 三面同步生长 ⇒ 371/325/334 → 373/327/336
  //   （差集 46 不变，B6 判据不动；实测回填）。
  // v2.294.0（V8 收口）：三面 375/329/338 → 377/331/340（新增 ns 同步入账、入读面）。
  //   差集 46 不变 ⇒ B6 判据不动。
  // v2.297.0（V11 立项轮跟位）：三面 379/333/342 → 380/334/342。
  //   unifiedPending 从「账本有、静态无」归位为「两面都有」（差集 46 不变）。
  // v2.401.0(OPV23):实测回填（三面 483/437/452 → 495/445/464——段 ns 同步入账本与读面）
  // v2.524.0（V27 拓展线）：九台新引擎的命名空间同步进静态提供方与账本（549/496/515 → 558/505/515）；
  //   读面不动（515）—— 它们目前只有专锁与 tool-diag 登记表在读，产品侧消费面见 OPV27-5。
  // v2.524.0（V27 优化线）：三面 560/506/517 → 565/511/522（实测回填）。本批五个新 ns 同时进
  //   静态提供方、账本（module-registry-gate --update 落定）与读面 —— 读面也 +5 正是 OPV27-5
  //   那件事的旁证：它们不再是「只有专锁在读」的零消费面。
  // v2.529.0（V29 OPV29-10/09）：两个表 ns 同时进静态提供方、账本（module-registry-gate
  //   --update 落定 553）与读面（各自的算法引擎静态读）⇒ 三面 605/551/562 → 607/553/564。
  //   差额 607-553=54 与回填前**相同**：两个 ns 三面同步增长，漂移口径不动（B6 常量不改）。
  // v2.529.0（V29 OPV29-11）：三个表 ns 同时进静态提供方、账本（--update 落定 556）与读面
  //   ⇒ 607/553/564 → 610/556/567。差额 610-556=54 与回填前**相同**（三面同步增长，B6 常量不动）。
  // v2.529.0（V29 OPV29-07 + OPV29-08）：两个表 ns（toolDiagTables / actionDeskRoutes）连续三面同步增长
  //   ⇒ 610/556/567 ⇒ 611/557/568 ⇒ **612/558/569**。差额 612-558 = 54 与回填前**相同**
  //   （三面同步增长，漂移口径不动 ⇒ B6 常量不改）。
  // v2.530.0（OPV30-R1/R2）：replicaFamily / ctxBoundary 同时进静态提供方与账本 ⇒ 635/581 → 637/583；
  //   读面 570 不变（两件都还没有产品读点，定性登记在零读账本 pending-wire）——B6 差 54 不动。
  // v2.531.0（OPV30-R3）：writeRehearsal 进静态提供方与账本 ⇒ 638 / 584；读面 570 不动（仍是 pending-wire）。
  // v2.532~533（OPV30-R4/R5）：两件进静态提供方与账本 ⇒ 640/586；五台缝合件接进面板 ⇒ 读面 570 → 575。
  //   B6 差仍是 640 - 586 = 54（三面同步增长，漂移口径不动）。
  // v2.542.2（叙事脊柱 L1）：sceneIntent 进静态提供方 ⇒ 643 → 644；module-registry-gate --update 后入账 ⇒
  //   账本 586 → 587；产品读点（render/inject.js + ui/panel.js + tool-diag-tables）⇒ 读面 578 → 579。
  //   三面同步 +1，漂移口径（静态提供方 - 账本）不动 ⇒ B6 常量不改。
  // v2.542.2（叙事脊柱 L1）：sceneIntent 进静态提供方 ⇒ 643 → 644；module-registry-gate --update 后入账 ⇒
  //   账本 586 → 587；产品读点（render/inject.js + ui/panel.js + tool-diag-tables）⇒ 读面 578 → 579。
  //   三面同步 +1，漂移口径（静态提供方 - 账本）不动 ⇒ B6 常量不改。
  // v2.542.3（叙事脊柱 L2）：injectTier 进静态提供方 ⇒ 644 → 645；--update 后入账 ⇒ 587 → 588；
  //   产品读点（render/inject.js + tool-diag-tables）⇒ 读面 579 → 580。三面同步 +1，漂移口径不动。
  // v2.542.4（叙事脎柱 L3）：arcPhase 进静态提供方、账本、读面各 +1 ⇒ 646/589/581。
  // v2.542.5（L4）：characterDrive 进静态提供方、账本、读面各 +1 ⇒ 646/589/581 → 647/590/582。
  //   读面之所以也 +1（而不是像 v2.192.0 那样只涨提供方）：scene-intent 在产品面真读它，
  //   不是在测试里读 —— 故差恒等式 647 - 590 = 57 不变，漂移口径不动。
  // v2.542.12：读面 582 -> 583（面板 dcPayload 真读 jsonRepair ⇒ 它从零读面进读面）。
  //   提供方与账本不变（647/590），漂移口径不动。
  // v2.542.20：读面 584 -> 585（narrativeDeduction 从零读面进读面：它的五个导出被
  //   action-desk-routes 真调）。提供方与账本不变（647/590），差恒等式不动。
  // v2.542.23：读面 585 -> 586（storyExport 从零读面进读面：panel 的导出正文按钮真调
  //   storyExport.build）。提供方与账本不变（647/590），差恒等式 647 - 590 = 57 不动 ——
  //   注意「账本」这一格**没动**：nsLedger 是静态提供清单，不是零读定性账（后者是
  //   tests/ns-consumer-ledger.json，storyExport 那一条已按纪律④删除，66 -> 65）。
  // v2.542.24：读面 586 -> 587（apiVault 从零读面进读面：core/api-router.js 真调它）。
  //   提供方与账本不变（647/590），差恒等式不动。
  // v2.545.0 跟位：读面 587 → 592。HEAD 65713bc 实测 588（存量 +1 未跟位）；
  //   本会话 +4：dreamSettle / lensCulling / weightedDraw / followupGate 各一对新 (file, ns) 边。
  // v2.546.0：读面 592 → 593（compactTiming 由 inject-collector 真读）。
  // v2.547.0：读面 593 → 595（msgAlign / ephemeralScrub 两个 ns 由零读进读面；
//   提供方 647 与账本 590 不动 —— 账本条目会在「接到真读点」时注销，见 ns-consumer-ledger.json）。
// v2.569.0 跟位：读面 595 → 596（mixedIndex 接线：render/inject.js 的注入分支真读它）。
//   全量回归里 B5 实测 597，比本常量多 1 —— 与 v2.545.0 那次同型：HEAD 有一处未跟位。
//   逐条核：v2.567.0 的 mixedIndex 只有一对 (file, ns) 边（render/inject.js → mixedIndex，
//   1998 行 `if (vis.mixedIndex && WA.mixedIndex)`），另 +1 来自 v2.568.0 的
//   core/interceptor.js 调 metabolismClock.worldTick（`WA.metabolismClock.worldTick()`）。
//   两者都是真读点，非噪声，故一并入账：596 → 597。
// v2.583.0（R254）：三面各 +1 —— 静态提供方 648（attireState 命名空间）、账本 591
//   （module-registry-gate --update 落定）、读面 598（render/inject.js 的注入分支真读它）。
// v2.585.0（R261）：appearanceLexicon 命名空间入库（静态提供方 +1）且无产品读点（读面不动）
//   ⇒ 静态提供方 648 → 649、账本 591 → 592、读面仍 598。差额 649−592=57 与回填前**同量**
//   （三面同步记账，B6 漂移口径不动）。
// v2.623.0 跟位：730/671/686 → 766/707/722（三面各 +36）。静态提供方 +36 = 36 台各一个命名空间；
  //   账本 707 的真源是 tests/module-registry-ledger.json（与 module-registry-gate 报的「命名空间 707」同值），
  //   本常量必须跟账本走而不是跟上一版自己的冻结值走；读面 +36 = overview-blocks 的 36 个读点（同上条）。
  // v2.623.0（R295 收尾）：766/707/722 → 767/707/723。静态提供方 +1 = 新模块提供 WA.playerEntryForms；
  //   读面 +1 = 它的真读者（ui/panel.js 的 bind）。账本 707 不动 —— 这不是漏登记：
  //   tests/module-registry-ledger.json 只收 core/engines/actors/… 的命名空间（ui 层有意不进账本，
  //   uiCount 另算），故 UI 层新 ns 的正确登记面是 UI_NS（四处副本），已同批补齐、现场漂移归零。
  // v2.624.0 跟位：767/707/723 → 771/709/727（静态提供方 +4、账本 +2、读面 +4）。
   //   提供方 +4 = 四个新文件各一个命名空间；账本 +2 = 其中两个引擎层的（charForge / playerLedger，
   //   由 node tests/module-registry-gate.js --update 落定），两个 ui 层的按既有口径不进账本（uiCount 另算）；
   //   读面 +4 = 四者都有真读者（index 的装载面 + 面板/手札「我的」页的读口）。
   // v2.625.0（EA-1）跟位：771/709/727 → 772/709/730（静态提供方 +1、账本不动、读面 +3）。
//   提供方 +1 = 新模块提供 WA.playerAssetsPage；
//   账本 709 不动 —— ui 层新 ns 按既有口径不进 module-registry-ledger.json（同 v2.623.0 的
//     playerEntryForms 一条），它登记在 UI_NS（四处副本），已同批补齐；
//   读面 +3 = pageAssets「真被读到」的三面向：journal.js 的 pageAssets、index.js 的装载面、
//     tool-diag-tables 的登记面（静态扫描按 (file,ns) 去重后的净增）。
// v2.626.0（R311）跟位：772/709/730 → 773/709/731。
  //   提供方 +1 = 新页面提供 WA.playerActionPage；
  //   账本 709 不动 —— ui 层新 ns 按既有口径不进 module-registry-ledger.json，
  //     它登记在 UI_NS（四处副本），已同批补齐；
  //   读面 +1 = pageAct 在 ui/journal.js 里真调它（其余两处登记面不新增 (file,ns) 对）。
  // v2.627.0（R312）跟位：773/709/731 → 774/709/732。
  //   提供方 +1 = 新页面提供 WA.playerTodoPage；
  //   账本 709 不动 —— ui 层新 ns 按既有口径不进 module-registry-ledger.json，
  //     它登记在 UI_NS（四处副本），已同批补齐；
  //   读面 +1 = pageTodo 在 ui/journal.js 里真调它（其余登记面不新增 (file,ns) 对）。
  // v2.628.0（R313）跟位：774/709/732 → 775/709/733。
  //   提供方 +1 = 新页面提供 WA.playerSavesPage；
  //   账本 709 不动 —— ui 层新 ns 按既有口径不进 module-registry-ledger.json，
  //     它登记在 UI_NS（四处副本），已同批补齐；
  //   读面 +1 = pageSaves 在 ui/journal.js 里真调它（同文件另一条 checkpoints 边不算新 ns 对，
  //     checkpoints 早已在读面内）。
  // v2.629.0（R314）跟位：775/709/733 → 776/709/734。
  //   提供方 +1 = 新页面提供 WA.playerKnowPage；
  //   账本 709 不动 —— ui 层新 ns 按既有口径不进 module-registry-ledger.json；
  //   读面 +1 = pageKnow 在 ui/journal.js 里真调它（dormantLadder / misbelief 早已在读面内）。
  // v2.630.0（NDE 缝合批）：776/709/734 → 780/713/734。
  //   提供方 +4 = 四个新引擎各自提供 WA.planBaselineGuard / WA.tensionWakeup /
  //     WA.statePollutionFilter / WA.slotCapEnforcer；
  //   账本 709 → 713 = **引擎层** ns 按既有口径由 module-registry-gate --update 真落进
  //     module-registry-ledger.json（R312–R314 那四个 ui 页面是 UI_NS 口径、不进账本，两者不同）；
  //   读面 734 → 738 = 四个引擎各自被一个**产品源文件**真读（director-plan-log / plot-gauge /
  //     thread-sprout / compat-mvu），零读 ns 50 → 46 是同一件事的两面（门禁现场读数）。
  //   四个 ns 因此**不进** tests/ns-consumer-ledger.json 的零读账本 —— 进了就是「账本说零读、
  //   现场已读」的过期登记（纪律④）。
  // v2.631.0（R316 世间页）跟位：780/713/738 -> 781/713/746。
  //   提供方 +1 = 新页面提供 WA.playerWorldPage；
  //   账本 713 不动 —— ui 层新 ns 按既有口径不进 module-registry-ledger.json；
  //   读面 +8 = 八个 stdView 引擎从零读名单里真离场（七台原本在零读名单上，identityLedger
  //     虽已在读面内但也是本页新读），加 playerWorldPage 自身进读面。
  //   七个旧的零读 ns 因此**不进** tests/ns-consumer-ledger.json（那里本批销掉七条），
  //   进了就是「账本说零读、现场已读」的过期登记（纪律④）。
  // v2.632.0（R317 运转页）跟位：781/713/746 -> 782/713/747。
  //   提供方 +1 = 新页面提供 WA.playerWorksPage；
  //   账本 713 不动 —— ui 层新 ns 按既有口径不进 module-registry-ledger.json；
  //   读面 +1 = playerWorksPage 自身进读面；十二台引擎本就在读面内（action-desk-routes /
  //   tool-diag-tables 早已读），故读面不再随块数 +12。
  // v2.644.0（R318 世道页）跟位：782/713/747 -> 783/713/748（提供方 +1 = playerCivicPage；账本不动；读面 +1 = playerCivicPage）。
  // v2.644.0（R319 底账页）跟位：783/713/748 -> 784/713/749（提供方 +1 = playerLedgerPage；
  //   账本 713 不动（ui 层 ns 不进 module-registry-ledger.json）；读面 +1 = playerLedgerPage；
  //   八台管道本就在读面内，故不随块数 +8）。
  // v2.644.0（R320 余绪页）跟位：784/713/749 -> 785/713/750（提供方 +1 = playerAftermathPage，
//   读面 +1 = 同一个 ns 被 ui/journal.js 真读；账本 713 不动）。
  // v2.655.0 跟位（V41 §2 第二批）：875/786/837 -> 877/788/839。提供方 +2 与账本 +2 是两个新命名空间
//   （wbIndex / wbConstraints，账本由 module-registry-gate --update 实测落盘），读面 +2 是这两个 ns
//   真有产品读点（worldbook.js / backstage.js）；不是「登记了但没人读」。
// v2.656.0 跟位（V42）：877/786/837 -> 880/791/842。提供方 +3（sentenceSplit / epistemicGraph /
//   epistemicMask），账本 +3 由 module-registry-gate --update 实测落盘，读面 +3 是这三个 ns
//   真有产品读点（epistemic-mask.js 与 render/inject.js）。
// v2.670.0（A 方案①）跟位：提供方 896 -> 897（uiHost）；读面 875 -> 876（ui/panel.js 惰性读 define/refresh）；
//   账本 805 不动（ui 层 ns 刻意不进 module-registry 账本）。
// v2.670.0（A 方案②）跟位：提供方 897 -> 904（七本段文件各导出一个 ns）；读面 876 -> 883
//   （ui/panel.js 的 __segBind_* 在渲染期惰性读）；账本 805 不动（ui 层 ns 刻意不进 module-registry）。
A(a.nsProvided === 904 && a.nsLedger === 805 && a.nsRead === 883,
    'B5 命名空间面：静态提供方 ' + a.nsProvided + ' / 账本 ' + a.nsLedger + ' / 读面 ' + a.nsRead);
  // v2.529.0（缝合批 19 件）：静态提供方 +19、账本（module-registry --update 后）+19；
  //   读面不变 569 —— 19 件目前没有产品读点，这是**如实读数**，不是判据放宽
  //   （它们的零读定性逐条登记在 tests/ns-consumer-ledger.json 的 pending-wire 类）。
  // v2.152.0（RP6+RP7）：ui/render-perf.js 的 renderPerf 是 static-only 差（UI 层刻意不进
  //   LOAD，静态扫不到它的消费者）⇒ 差 25 → 26。
  // v2.153.0（RX5+RX6）：差仍为 26 —— 两个新 ns 都进了账本（引擎层不是 static-only 差）。
  // v2.165.0（TX1）：差 26 → 27（diplomacy 已入账本；差 +1 来自静态提供方面新增，
  //   登记理由同前——入口/内部前缀类，非未登记漂移）。
  // v2.167.0（TX2）：差 27 → 28（agency 已入账本；差 +1 来自静态提供方面新增，
  //   登记理由同前——入口/内部前缀类，非未登记漂移）。
  // （v2.187.0 E4：241 - 203 = 38，差值不变 —— 新 ns 三面同时增长，漂移口径不动。）
  // v2.194.0（U2 批次④）：差**仍为 39**（与批次③持平）—— 本轮一度写成 41（照抄批次③
  //   的自证槽增量），但两个自证槽实测不可达已撤除 ⇒ 静态提供方没涨，差自然也不涨。
  // v2.401.0(OPV23):实测回填（差 46 → 50——静态提供方 +12 / 账本 +8，差额仍全有登记理由：入口/UI/内部前缀）
  // v2.623.0（R295 收尾）实测：差 59 → 60（静态提供方 +1、账本不动 ⇒ 差 +1）。这一条 +1 与
  //   v2.152.0 的 renderPerf 完全同型：**UI 层刻意不进 LOAD、也不进账本**，它的 ns 只在
  //   UI_NS 登记 ⇒ 差值天然 +1，不是「未登记漂移」（nsFaceDrift.length 仍为 0 就是这条的实证）。
  // v2.624.0 跟位：差 60 → 62（提供方 +4、账本 +2 ⇒ 差 +2）。+2 与 v2.152.0 的 renderPerf 同型：
   //   两个 ui 层 ns 刻意不进 LOAD、也不进账本，只在 UI_NS（四处副本）登记 ⇒ 差值天然 +2。
   //   强约束未动：nsFaceDrift.length 仍必须为 0（未登记漂移一个都不许有）。
      // v2.625.0（EA-1）跟位：差 62 → 63（提供方 +1、账本不动 ⇒ 差 +1）。
   //   与 v2.152.0 的 renderPerf / v2.623.0 的 playerEntryForms 同型：ui 层 ns 刻意不进账本，
   //   只在 UI_NS（四处副本）登记 ⇒ 差值天然 +1。强约束未动：nsFaceDrift 仍必须为 0。
// v2.626.0（R311）跟位：差 63 → 64（提供方 +1、账本不动 ⇒ 差 +1）。
  //   与 renderPerf / playerEntryForms / playerAssetsPage 三条完全同型：ui 层 ns 刻意不进账本，
  //   只在 UI_NS（四处副本）登记 ⇒ 差值天然 +1。强约束未动：nsFaceDrift 仍必须为 0。
  // v2.627.0（R312）跟位：差 64 → 65（提供方 +1、账本不动 ⇒ 差 +1）。
  //   与 renderPerf / playerEntryForms / playerAssetsPage / playerActionPage 四条完全同型：
  //   ui 层 ns 刻意不进账本，只在 UI_NS（四处副本）登记 ⇒ 差值天然 +1。
  //   强约束未动：nsFaceDrift 仍必须为 0。
// v2.628.0（R313）跟位：差 65 → 66（提供方 +1、账本不动 ⇒ 差 +1）。
//   与 renderPerf / playerEntryForms / playerAssetsPage / playerActionPage / playerTodoPage
//   五条完全同型：ui 层 ns 刻意不进账本，只在 UI_NS（四处副本）登记 ⇒ 差值天然 +1。
//   强约束未动：nsFaceDrift 仍必须为 0。
// v2.629.0（R314）跟位：差 66 → 67（提供方 +1、账本不动 ⇒ 差 +1）。
//   与 renderPerf / playerEntryForms / playerAssetsPage / playerActionPage / playerTodoPage /
//   playerSavesPage 六条完全同型：ui 层 ns 刻意不进账本 ⇒ 差值天然 +1。强约束未动：nsFaceDrift 为 0。
  // v2.631.0（R316）跟位：差 67 -> 68（提供方 +1、账本不动 ⇒ 差 +1）。
  //   与 renderPerf / playerEntryForms / playerAssetsPage / playerActionPage / playerTodoPage /
  //   playerSavesPage / playerKnowPage 七条完全同型：ui 层 ns 刻意不进账本 ⇒ 差值天然 +1。
  //   强约束未动：nsFaceDrift 为 0。
  // v2.632.0（R317）跟位：差 68 -> 69（提供方 +1、账本不动 ⇒ 差 +1）。
  //   与 renderPerf / playerEntryForms / playerAssetsPage / playerActionPage / playerTodoPage /
  //   playerSavesPage / playerKnowPage / playerWorldPage 八条完全同型：ui 层 ns 刻意不进账本
  //   ⇒ 差值天然 +1。强约束未动：nsFaceDrift 为 0。
  // v2.644.0（R318）跟位：差 69 -> 70（ui 层 ns 刻意不进账本，同型 +1）。
  // v2.644.0（R320）跟位：差 71 -> 72（ui 层 ns 刻意不进账本，同型 +1）。
  A(a.nsFaceDrift.length === 0 && a.nsProvided - a.nsLedger === 99,
    'B6 ns 面差 ' + (a.nsProvided - a.nsLedger) + ' 个全部有登记理由（入口/UI/内部前缀），零未登记漂移');
  // v2.153.0（RX5+RX6）：零读 ns 22 → 21（plotGauge 与 branchTree 都被 tool-diag 与面板真读，
  //   从零读名单里离场）。
  // v2.165.0（TX1）：零读 ns 21 → 22（diplomacy 的新消费面在 render/inject.js 注入分支 /
  //   ui/panel.js 控件 / tool-diag 诊断节，但静态扫描下其 __settingsRegs 等内部槽面新增
  //   一项未被读出的 ns —— 与 v2.153.0 前的 static-only 差同性质，只报不红）。
  // v2.167.0（TX2）：零读 ns 22 → 23（agency 的新消费面同上）。
  // v2.192.0（U5）：新增 engines/reject-recovery.js（rejectRecovery 命名空间），它尾部调 WA.registerModule 登记自己 ⇒ 文件面 216 → 217、解析出别名 216 → 217、有引用 214 → 215、装载期边 106 → 107（合计 1777 → 1778）；它不读任何既有 ns（只用 registerModule 登记）⇒ 调用期 1671 不变；命名空间面：静态提供方 249 → 250、账本 211 → 212、读面 224 不变（rejectRecovery 的读者是专锁与核对器，静态扫描下不进读面 —— 与既有 static-only 差同性质）。
  // v2.194.0（U2 批次④）：零读 **仍为 27**（与批次③持平）—— 本轮一度写成 29（那两个
  //   自证槽），但它们实测不可达已撤除，产品源面本就没有这两个记号。
  // v2.297.0（V11 立项轮跟位）：零读 ns 37 → 38。
  //   +1 是 unifiedPending 自己：修正别名形态后它终于进入静态提供方面，
  //   而它的读者是 ui/panel.js 的待办页与 core/unified-pending.js 自身的 diagnose ——
  //   静态扫描下 `WA.unifiedPending` 只在面板里出现一次（<A>.<ns> 形态读得出），
  //   但 B7 数的是「提供方有、读面零」的命名空间，本轮实测为 38。
  // v2.300.0（V11 OPV11-6）：零读 ns 38 → 39（fieldWriters 目前只有测试与面板候选消费，
  //   产品面静态读集合里还没出现；这是如实增长，不是判据放宽）。
  // v2.524.0（V27 拓展线）：零读 ns 38 → 47（九台新引擎的命名空间目前只有专锁与 tool-diag 登记表
  //   在读，产品面静态读集合里还没出现 —— 这是**如实增长**，不是判据放宽；消费面登记见 OPV27-5）。
  // v2.530.0（OPV30-R1/R2）：副本族与上下文边界都还没有产品读点 ⇒ 零读 ns 69 → 71
  //   （与 tests/ns-consumer-ledger.json 的 BASE_DEAD_NS 同源，两处必须一起动）。
  // v2.542.12：69 -> 68（jsonRepair 接线后出零读面；账本同批出表，见 ns-consumer-ledger.json）。
  // v2.542.20：零读 ns 67 -> 66（narrativeDeduction 已接线，按纪律四从 ns 账本删行出表）。
  // v2.542.23：66 -> 65（storyExport 出零读面：panel 的「导出正文」两个按钮真调 storyExport.build）。
  // v2.542.24：65 -> 64（apiVault 出零读面：api-router 的读写链真调它）。
  // v2.545.0 跟位：零读 ns 64 → 59。HEAD 65713bc 实测 63（存量 -1 未跟位）；
  //   本会话 -4：dreamSettle（dream.archive）/ lensCulling（eavesdrop）/ weightedDraw（regional.roll）/
  //   followupGate（spotlight.resolveIntervention）四条零读 ns 出表。
  // v2.546.0：零读 ns 59 → 58（compactTiming 出表）。
  // v2.547.0：58 → 56（msgAlign / ephemeralScrub 两口真接了产品消费点；零读定性账本同步注销两条）。
  // v2.567.0：56 → 55（mixedIndex 出零读面：engines/mixed-index.js 增 buildBlock()，render/inject.js
//   的注入分支真读 `WA.mixedIndex`；README 式零点同时从 ns-consumer-ledger.json 注销 ——
//   两处必须一起动，否则账本多一条就是「过期登记」）。
// v2.569.0 跟位：55 → 54（metabolismClock 出零读面：core/interceptor.js 在 moodGlide.glide
//   之后同一处世界推进点真调 `WA.metabolismClock.worldTick()`；该 ns 的零读定性条目
//   已在 v2.568.0 从 ns-consumer-ledger.json 注销，两处同源，故本常量跟着降到 54。
// v2.585.0（R261）：零读 ns 54 → 55 —— appearanceLexicon 入库后产品面零读。这不是漏接线，
//   而是本版要钉住的事实：词表 data-only、引擎不消费（appearance.js 源码不出现 appearanceLexicon，
//   由 tests/appearance-items-v2585.js 的 C5 静态锁住）。
// v2.625.0（EA-1）：零读 ns 48 → 46。本轮**销掉两条**（pawnRedemption / silverAssay）：
//   它们原本是「产品面零读」，登记账 tests/ns-consumer-ledger.json 里写的收口条件正是
//   「留到 OPV27-5 的窄消费面接线批」。本批就是那一批 —— 身家页真读两者 ⇒ 同时从
//   零读名单与定性账本里离场（两处必须同批，否则账本有、门禁无 = expiredNs 红）。
// v2.631.0（R316）：「世间」页七台真接线 ⇒ 零读 46 -> 39，与 tests/ns-consumer-ledger.json
//   销掉的那七条逐条同名（两处必须同批，否则账本有、门禁无 = expiredNs 红）。
// v2.632.0（R317）：「运转」页十二台引擎真接线，但零读面 **仍为 39**（不动也是结论）——
//   这十二台在静态读面里早已有产品读者（engines/action-desk-routes.js 的路由表、
//   engines/tool-diag-tables.js 的诊断表），本来就不在零读名单上；本批让玩家看见它们，
//   不改变静态读面的记账。tests/ns-consumer-ledger.json 因此一条也不用销（实跑 pass 72）。
A(a.deadNs.length === 25, 'B7 零读 ns ' + a.deadNs.length + ' 个（只报不红：消费者可能是 tests/宿主）');
  A(a.crossFileWrite.length === 0 && a.staleRegistration.length === 0
    && a.unreflected.length === 0 && a.ownerMismatch.length === 0,
    'B8 四条硬判据全绿（跨文件写 ' + a.crossFileWrite.length + ' / 过期登记 '
    + a.staleRegistration.length + ' / 静态漏扫 ' + a.unreflected.length
    + ' / 归属错配 ' + a.ownerMismatch.length + '）');
  A(a.problems === 0 && a.ok && a.scanAlive && !a.cycle && !a.cycleWithProv && !a.notInOrder.length,
    'B9 总判据：problems ' + a.problems + ' / ok ' + a.ok + ' / 扫描面活着 ' + a.scanAlive
    + ' / 环 无 / 悬空文件 ' + a.notInOrder.length);
    // v2.153.0（RX5+RX6）：**B10 不变**（16/21）—— 本表数的是入口 ns（17）+ UI 层 ns（4），
  //   两个新引擎是普通引擎模块（进的是账本，不是这张表）。改动本项前先看这一行，
  //   否则会把「引擎进账本」误读成「登记表多两项」（本轮实测过一次）。
  // v2.225.0(优化 Q8):registeredUsed 27 -> 28、registeredTotal 34 -> 35 ——
  //   新增第六个 UI 层命名空间 panelFold(ui/panel-fold.js),它**有真读者**
  //   (ui/panel.js 的 foldSec() 直写 `WA.panelFold.isCollapsed(...)`),故计入「在用」而非零读。
  // v2.401.0(OPV23):实测回填（28/35 → 32/39——panelOverviewMain/panelToolsPage/uiDashboards 三段 ns 接上真读者）
  // v2.624.0 跟位：42/49 → 44/51（登记表 +2 项，两项都有真读者，不是零读占位）。
   //   两个 ui 页面的命名空间由 UI_NS 四处副本登记：charForge 由 ui/panel.js 的角色建档页真读、
   //   journalLedgerPage 由 ui/journal.js 的手札「我的」页真读 ⇒ 两者都计入「在用」。
   // v2.625.0（EA-1）跟位：44/51 → 45/52。登记表 +1 项 = playerAssetsPage（由 UI_NS 四处副本登记），
//   且它有真读者（ui/journal.js 的 pageAssets）⇒ 计入「在用」而非零读。
// v2.626.0（R311）跟位：45/52 → 46/53。登记表 +1 项 = playerActionPage（由 UI_NS 四处副本登记），
  //   且它有真读者（ui/journal.js 的 pageAct）⇒ 计入「在用」而非零读。
  // v2.627.0（R312）跟位：46/53 → 47/54。登记表 +1 项 = playerTodoPage（由 UI_NS 四处副本登记），
  //   且它有真读者（ui/journal.js 的 pageTodo）⇒ 计入「在用」而非零读。
  // v2.628.0（R313）跟位：47/54 → 48/55。登记表 +1 项 = playerSavesPage（由 UI_NS 四处副本登记），
  //   且它有真读者（ui/journal.js 的 pageSaves）⇒ 计入「在用」而非零读。
  // v2.629.0（R314）跟位：48/55 → 49/56。登记表 +1 项 = playerKnowPage（由 UI_NS 四处副本登记），
  //   且它有真读者（ui/journal.js 的 pageKnow）⇒ 计入「在用」而非零读。
  // v2.631.0（R316）跟位：49/56 -> 50/57。登记表 +1 项 = playerWorldPage（由 UI_NS 四处副本登记），
  //   且它有真读者（ui/journal.js 的 pageWorld）⇒ 计入「在用」而非零读。
  // v2.632.0（R317）跟位：50/57 -> 51/58。登记表 +1 项 = playerWorksPage（由 UI_NS 四处副本登记），
  //   且它有真读者（ui/journal.js 的 pageWorks）⇒ 计入「在用」而非零读。
  // v2.644.0（R318）跟位：51/58 -> 52/59（登记表 +1 = playerCivicPage，有真读者 pageCivic）。
  // v2.644.0（R320）跟位：53/60 -> 54/61（登记表 +1 = playerAftermathPage，有真读者 pageAftermath）。
  // v2.670.0（A 方案①）跟位：87/94 -> 88/95（登记表 +1 = uiHost，四处副本同批；它有真读者 ui/panel.js）。
// v2.670.0（A 方案②）跟位：88/95 -> 95/102（登记表 +7 = 七本段文件，四处副本同批；
//   七本都有真读者 ui/panel.js，故计入「在用」而非零读）。
A(a.registeredUsed === 95 && a.registeredTotal === 102,
    'B10 登记面在用 ' + a.registeredUsed + '/' + a.registeredTotal
    + '（v2.600.0 实测：未在用的 7 个均属取数型入口 ns，只在 index.js 内部自用；v2.181.0：UI 主题层 9 个 ns 全部接上真读者）');
  // v2.153.0（RX5+RX6）：两个新引擎进账本 ⇒ 账本缺项文件面收缩，缺项 5 不变（UI 层仍 4 文件）。
  // v2.401.0(OPV23):实测回填（缺项 15 → 19——ui/pages 四段文件入账本外文件面）
  // v2.529.0（V29 OPV29-10/09）：实测仍是 **22**，且 22 条逐条未变（index.js + 21 个
  //   ui 文件）。两个新表文件曾一度使缺项变 24（它们进文件面、账本还没收），
  //   `node tests/module-registry-gate.js --update` 把账本落定后即回到 22 ——
  //   这一轮记下这个中间态，是因为「+2 就该把常量写 24」会让判据在 --update 之后反而红。
  // v2.623.0（R295 收尾）：27 → 28。缺项清单 = index.js + 28 个 ui 文件里**不进账本**的那一本，
  //   新增的正是 ui/pages/player-entry-forms.js（ui 层有意不进 module-registry 账本）。
  //   这一条与 B5 的账本 707 不动同源：都是「ui 层不在这个账本的面上」这件事的如实读数。
  // v2.624.0 跟位：28 → 30。缺项 = index.js + 30 个 ui 文件里不进账本的那一本；
   //   新增两项正是 ui/pages/char-forge.js 与 ui/pages/journal-ledger-page.js（ui 层有意不进
   //   module-registry 账本，与 B5「账本 +2 而不是 +4」同源）。两个 engines/ 文件进了账本，不计缺项。
   // v2.625.0（EA-1）跟位：30 → 31。缺项 = index.js + 31 个 ui 文件里不进账本的那一本；
//   新增的正是 ui/pages/player-assets-page.js（ui 层有意不进 module-registry 账本，
//   与 B5「账本 709 不动」同源）。
// v2.626.0（R311）跟位：31 → 32。缺项 = index.js + 32 个 ui 文件里不进账本的那一本；
  //   新增的正是 ui/pages/player-action-page.js（ui 层有意不进 module-registry 账本，
  //   与 B5「账本 709 不动」同源）。
  // v2.627.0（R312）跟位：32 → 33。缺项 = index.js + 33 个 ui 文件里不进账本的那一本；
  //   新增的正是 ui/pages/player-todo-page.js（ui 层有意不进 module-registry 账本，
  //   与 B5「账本 709 不动」同源）。
  // v2.628.0（R313）跟位：33 → 34。缺项 = index.js + 34 个 ui 文件里不进账本的那一本；
  //   新增的正是 ui/pages/player-saves-page.js（ui 层有意不进 module-registry 账本，
  //   与 B5「账本 709 不动」同源）。
  // v2.629.0（R314）跟位：34 → 35。缺项 = index.js + 35 个 ui 文件里不进账本的那一本；
  //   新增的正是 ui/pages/player-know-page.js（ui 层有意不进 module-registry 账本）。
  // v2.631.0（R316）跟位：35 -> 36。缺项 = index.js + 36 个 ui 文件里不进账本的那一本；
  //   新增的正是 ui/pages/player-world-page.js（ui 层有意不进 module-registry 账本）。
  // v2.632.0（R317）跟位：36 -> 37。缺项 = index.js + 37 个 ui 文件里不进账本的那一本；
  //   新增的正是 ui/pages/player-works-page.js（ui 层有意不进 module-registry 账本）。
  // v2.644.0（R318）跟位：37 -> 38（新增 ui/pages/player-civic-page.js，ui 层有意不进账本）。
  // v2.644.0（R320）跟位：账本缺项 39 -> 40（+1 = ui/pages/player-aftermath-page.js；入口 + 十三个 ui 文件）。

  // v2.670.0（A 方案①）跟位：59 -> 60（+1 = ui/ui-host.js，ui 层有意不进 module-registry 账本）。
A(a.runtimeMissing === 67 && a.ledgerAvailable,
    'B11 账本缺项文件 ' + a.runtimeMissing + ' 个（入口 + 十二个 ui 文件，如实报出）');
  // 次序判据方向的两向自证（用假产品面，不碰真文件）
  const fakeOk = M.audit({
    read: function (rel) { return fakeProduct()[rel] || ''; },
    files: Object.keys(fakeProduct()),
    indexSrc: 'const LOAD_ORDER = [\n  \'core/a.js\',\n  \'core/b.js\'\n];',
    // 注入面必须与真源同构：readLedger 返回的是**账本对象**（含 modules 一层）。
    // 少写一层 ⇒ 交叉验证面静默全空，「0 条违规」会在空集上恒真（不可用 ≠ 健康）。
    runtime: { modules: { 'core/a.js': { requires: [], requiresFiles: [] },
      'core/b.js': { requires: ['alpha'], requiresFiles: ['core/a.js'] } } },
    ledgerText: null
  });
  A(fakeOk.orderViolation.length === 0 && fakeOk.unprovided.length === 0,
    'B12 假面上「供者先装」不报违规（实 ' + fakeOk.orderViolation.length + '）—— 判据不是恒真');
  const fakeBad = M.audit({
    read: function (rel) { return fakeProduct()[rel] || ''; },
    files: Object.keys(fakeProduct()),
    indexSrc: 'const LOAD_ORDER = [\n  \'core/b.js\',\n  \'core/a.js\'\n];',
    // 注入面必须与真源同构：readLedger 返回的是**账本对象**（含 modules 一层）。
    // 少写一层 ⇒ 交叉验证面静默全空，「0 条违规」会在空集上恒真（不可用 ≠ 健康）。
    runtime: { modules: { 'core/a.js': { requires: [], requiresFiles: [] },
      'core/b.js': { requires: ['alpha'], requiresFiles: ['core/a.js'] } } },
    ledgerText: null
  });
  A(fakeBad.orderViolation.length === 1
    && fakeBad.orderViolation[0].from === 'core/b.js' && fakeBad.orderViolation[0].to === 'core/a.js',
    'B12b 假面上把装载序倒过来 ⇒ 恰报 1 条次序违规（用者先装 b@0 → 供者 a@1）—— 判据真在测方向');
  // 「未提供」判据的两向自证
  const fakeGhost = M.audit({
    read: function (rel) {
      const f = fakeProduct({ 'core/b.js': 'const WA = window.WorldAxis = window.WorldAxis || {};\nWA.nobody = 1;\nWA.ghostNs();\n' });
      return f[rel] || '';
    },
    files: Object.keys(fakeProduct()),
    indexSrc: 'const LOAD_ORDER = [\n  \'core/a.js\',\n  \'core/b.js\'\n];',
    runtime: { modules: { 'core/a.js': { requires: [], requiresFiles: [] },
      'core/b.js': { requires: [], requiresFiles: [] } } },
    ledgerText: null
  });
  A(fakeGhost.unprovided.length === 1 && fakeGhost.unprovided[0].ns === 'ghostNs',
    'B13 假面上读一个无人提供的 ns ⇒ 恰报 1 条未提供（'
    + fakeGhost.unprovided.map(function (u) { return u.ns; }).join(',') + '）');
  // 跨文件写判据的两向自证
  const fakeDup = M.audit({
    read: function (rel) {
      const f = fakeProduct({ 'core/b.js': 'const WA = window.WorldAxis = window.WorldAxis || {};\nWA.alpha = function () {};\n' });
      return f[rel] || '';
    },
    files: Object.keys(fakeProduct()),
    indexSrc: 'const LOAD_ORDER = [\n  \'core/a.js\',\n  \'core/b.js\'\n];',
    runtime: { modules: { 'core/a.js': { requires: [], requiresFiles: [] },
      'core/b.js': { requires: [], requiresFiles: [] } } },
    ledgerText: null
  });
  A(fakeDup.crossFileWrite.length === 1 && fakeDup.crossFileWrite[0].ns === 'alpha',
    'B14 假面上两文件都赋值 alpha ⇒ 恰报 1 条跨文件写（'
    + fakeDup.crossFileWrite.map(function (c) { return c.ns; }).join(',') + '）');
  void fakeOk;

  // ── C 不变式 ──
  const before = { mod: rd(MOD_REL), led: rd(LEDGER_REL) };
  const a1 = M.audit(), a2 = M.audit(), a3 = M.audit();
  A(JSON.stringify(a1) === JSON.stringify(a2) && JSON.stringify(a2) === JSON.stringify(a3),
    'C1 audit 连调幂等（三次同值）');
  A(M.summary() === M.summary(), 'C1b summary 连调幂等');
  A(JSON.stringify(M.loadOrder()) === JSON.stringify(M.loadOrder()), 'C1c loadOrder 连调幂等');
  A(rd(MOD_REL) === before.mod && rd(LEDGER_REL) === before.led,
    'C2 判据纯只读：连调后模块与账本逐字未变（取证不得改变被取证对象）');
  A(M.productFiles().length === a.files,
    'C2b productFiles 连调同长且与现场文件面同源（' + M.productFiles().length
    + ' === ' + a.files + '）');
}

function runNegative(A) {
  const S = rd(MOD_REL);
  let n = 0;
  const done = function (label) { n += 1; return label; };

  // ── N1 真源码破坏：ALIAS_RE 窄到只认一种形态 ⇒ 别名覆盖率塌陷 ──
  const narrow = 'const ALIAS_RE = new RegExp("const\\\\s+([A-Za-z_$][A-Za-z0-9_$]*)\\\\s*=\\\\s*window\\\\.WorldAxis\\\\s*=\\\\s*window\\\\.WorldAxis\\\\s*\\\\|\\\\|\\\\s*\\\\{\\\\s*\\\\}\\\\s*;");';
  // 破坏必须换掉**整个 IIFE 块**：只换首行会留下孤立的 `})();`，破坏副本变成 SyntaxError，
  // 于是「判据没反应」与「副本根本没装载起来」长得一模一样（本锁要治的正是这类混淆）。
  // 块文本由切片取得（不是字面量），故锚点整串在本锁里仍只出现 1 次（锚点表那行）。
  const n1i = S.indexOf(ANCHORS.aAlias.txt);
  const n1j = S.indexOf('})();', n1i) + 5;
  const aliasBlock = S.slice(n1i, n1j);
  const n1src = breakOnce(S, aliasBlock, narrow, 'N1');
  const n1 = loadCopy(MOD_REL, n1src);
  const n1a = n1.audit();
  A(n1a.aliasFiles < n1a.files,
    done('N1b 装载破坏副本 ⇒ 别名面塌陷（' + n1a.aliasFiles + '/' + n1a.files
      + ' < 119）—— 证明 B1 的下限判据真在测覆盖率，而不是恒真'));

  // ── N2 真源码破坏：EXTERNAL 表填一个假外名 ⇒ 「过期登记」判据必须现形 ──
  const n2src = breakOnce(S, ANCHORS.aExternal.txt, "const EXTERNAL = { ghostExternal: '假外名' };", 'N2');
  const n2 = loadCopy(MOD_REL, n2src);
  const n2a = n2.audit();
  A(n2a.staleRegistration.some(function (s) { return s.ns === 'ghostExternal'; }),
    done('N2b 装载破坏副本 ⇒ 报出过期登记 ' + n2a.staleRegistration.map(function (s) { return s.ns; }).join(',')
      + '（原版为空）—— 证明 B8 的「无过期登记」不是恒真'));

  // ── N3 真源码破坏：次序方向写反（pi < ci）⇒ 真源码上必须报违规 ──
  const n3src = breakOnce(S, ANCHORS.aOrder.txt, 'if (pi < ci) orderViolation.push(', 'N3');
  const n3 = loadCopy(MOD_REL, n3src);
  const n3a = n3.audit();
  A(n3a.orderViolation.length > 20,
    done('N3b 装载破坏副本 ⇒ 方向写反后报出 ' + n3a.orderViolation.length
      + ' 条「违规」（真源码上恒 0）—— 证明判据方向是现场测出来的，不是恒真'));

  // ── N4 真源码破坏：恒真保护被抽掉 ⇒ 空扫描面也会判绿 ──
  const n4src = breakOnce(S, ANCHORS.aAlive.txt, 'scanAlive: false && g.coverage.nsProvided > 0', 'N4');
  const n4 = loadCopy(MOD_REL, n4src);
  const n4a = n4.audit({ read: function () { return ''; }, files: ['index.js'], indexSrc: 'const LOAD_ORDER = [];' });
  A(n4a.scanAlive === false && n4a.ok === false,
    done('N4b 装载破坏副本 + 空扫描面 ⇒ ok 为假（恒真保护生效；原版上 scanAlive 为真）'
      + '—— 证明「0 问题」不会被空集伪装'));

  // ── N5 真源码破坏：账本漏扫不再补边 ⇒ 有 requires 却扫不到的边被静默丢掉 ──
  const n5src = breakOnce(S, ANCHORS.aSkip.txt, 'if (true) return;', 'N5');
  const n5 = loadCopy(MOD_REL, n5src);
  const n5a = n5.audit({ read: function (rel) { return rel === 'core/a.js' ? fakeProduct()['core/a.js'] : ''; },
    files: ['core/a.js'], indexSrc: "const LOAD_ORDER = ['core/a.js', 'core/b.js'];",
    runtime: { modules: { 'core/a.js': { requires: [], requiresFiles: [] },
      'core/b.js': { requires: ['alpha'], requiresFiles: ['core/a.js'] } } } });
  A(n5a.unreflected.length === 0 && n5a.edgesLoad === 0,
    done('N5b 装载破坏副本 ⇒ 账本里 b→a 的装载期边整条消失（漏扫补丁失效，实装载期边 '
      + n5a.edgesLoad + ' 条）—— 证明 A8 锁的「不许静默丢边」真在生效'));

  // ── N6 假锚点（v2.107.0 开发期占位串，从未落进模块）⇒ breakOnce 必抛 ──
  let threw = false;
  try { breakOnce(S, 'const fld = s.raw || s.field;', 'X', 'N6'); } catch (e) { threw = true; }
  A(threw, done('N6 破坏锚点不存在时 breakOnce 抛（不许静默通过）'
    + '—— 证明「破坏没发生也会报绿」这条假路径被堵死'));

  // ── N7 反向自证（H6）：原版上同款判据必须为真 ──
  const M = require('./module-cycle-gate.js');
  A(M.audit().aliasFiles === M.audit().files,
    done('N7 原版上别名覆盖率满格为真，破坏副本上塌陷（N1b）—— 两向自证成立'));
  A(M.audit().orderViolation.length === 0,
    done('N7b 原版上零次序违规为真，方向反转后报 ' + '20+' + ' 条（N3b）—— 两向自证成立'));

  // ── N8 破坏落点全部可核（不靠改真文件） ──
  A([n1src, n2src, n3src, n4src, n5src].every(function (x) { return x !== S; }) && n >= 6,
    done('N8 五处真源码破坏 + 一处「锚点不存在必抛」全部可核（本组共 ' + n + ' 项断言），'
      + '且全部是内存副本，真文件逐字未动'));
  A(rd(MOD_REL) === S, done('N8b 真文件在全部负控制跑完后逐字未变（负控制不得改真文件）'));
}

module.exports = { ANCHORS: ANCHORS, runAll: runAll, runNegative: runNegative };

if (require.main === module) {
  let P = 0, F = 0;
  const A = function (c, m) { if (c) { P += 1; } else { F += 1; console.log('  ✗ ' + m); } };
  try { runAll(A); } catch (e) { F += 1; console.log('  ✗ 异常：' + e.message); }
  try { runNegative(A); } catch (e) { F += 1; console.log('  ✗ 负控制异常：' + e.message); }
  console.log('MODULE-CYCLE-V2107: ' + (F === 0 ? 'pass（' + P + ' 项）' : 'FAIL ' + F + ' / ' + (P + F)));
  process.exit(F === 0 ? 0 : 1);
}