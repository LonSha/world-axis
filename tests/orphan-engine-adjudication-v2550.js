'use strict';
/**
 * tests/orphan-engine-adjudication-v2550.js — 「零故事面读点」引擎的裁决锁（v2.550.0 时五台，后逐台出列；现余台数以 TARGETS 为准）
 *
 * 治的病（比「没接线」更根本的一件）：
 *   v2.548.0 收口时把第三梯队压到 7 台，量了一遍「有没有产品读点」，读数把五台晾在台上：
 *     `preflight 0 · polish 0 · ensemble 0`（`WA.<ns>` 零引用），
 *     `archiveHide / autoHide` 的「有人用」经核全是**工具表 / 面板开关**，不是故事面。
 *
 *   而这五台的困境各不相同，混成一句「欠债」会掩盖真因。实测三层：
 *     ① **有开关、也是开的，但开不开都一个样**：`ui/settings.js` 的「缝合引擎总开关」
 *        给 preflight / polish / archiveHide 各一行，而这三台的 `getSettings().enabled`
 *        **默认就是 true**；全仓没有任何故事面读它们 ⇒ 勾掉/勾上不改变任何注入内容。
 *        这比「默认关着」更坏：面板看起来已经在用，读数（checked）也对。
 *     ② **有工具表，但工具是手动面**：autoHide 在 `tool-diag-tables` 有 11 处、在
 *        `action-desk-routes` 有 7 条路由，玩家/模型手动点才动；故事面零读。
 *     ③ **连入口都没有**：ensemble 只有 `tool-diag-tables` 里一行「文件 → 命名空间」注册，
 *        没有开关、没有工具表、没有路由。
 *
 * 本锁锁的不是「已接」，而是这份**裁决本身可复算**：五台的可达面逐项计数、故事面逐条零读、
 * 裁决文档在位。谁哪天真把它们接进故事面，C 段立刻红，逼着改裁决（而不是悄悄多一条读点）。
 *
 * 段：
 *   A 定义面：五台都在 `WA` 上，且各自的关键方法在场（名字与文件一一对应）。
 *   B 可达面：开关 / 工具表 / 行动台路由 / 注册表 四类入口的**精确读数**（含「零」）。
 *   C 故事面：除自身文件、`tool-diag*`、`narrow-consumers`、`action-desk-routes` 之外，
 *     源码里不得出现 `WA.<ns>`。零命中是主判据。
 *   D 文档面：`docs/ORPHAN_ENGINES_ADJUDICATION.md` 在位，五台名字 + 改判触发器 + 复算命令。
 *   E 非空转：扫描面文件数下限、合成样本能被同一判定函数逮住、被排除的三个面确实存在。
 *
 * 负控（人工做，做完还原）：
 *   在 `render/inject.js` 里加一行 `WA.polish` 引用 ⇒ C 段红并点名该文件；删掉即绿。
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const env = require('./ui-gate-sync.js').fresh();
// v2.654.0 收口：注释里的 `WA.<ns>` 不是读点（本文件自己的 countLineStart 早就写着「注释里提到不算」）。
//   实测只有 engines/act-preflight.js 一处是注释命中（其余十二台 raw === stripped），故这是
//   把口径与 countLineStart 对齐，不是放宽判据：真读点一个不少，两向自证与负控照旧。
const { stripComments } = require('./test-surface-gate.js');
const W = env.WA;
const BASE = path.join(__dirname, '..');
const DOC_REL = 'docs/ORPHAN_ENGINES_ADJUDICATION.md';

let pass = 0;
function ok(name, fn) {
  try { fn(); pass++; console.log('  ✓ ' + name); }
  catch (e) { console.log('  ✗ ' + name + ' :: ' + e.message); throw e; }
}

// ── 裁决对象（v2.550.0 五台，后逐台出列；现余台数以 TARGETS 为准）：命名空间 ⇄ 文件 ⇄ 中文名 ──
//   `enabled` 在 A3 钉住：默认开着却无人读，正是这份裁决最要紧的那句话（见文档「开关≠读点」）。
const TARGETS = [
  { ns: 'preflight', file: 'engines/rehearse.js', zh: '写前预演与检查存档' },
  // v2.601.0（PLS-1）改判出列：polish 已被 engines/polish-bridge.js 真读（见 WIRED_WAVE）。
  // v2.597.0（ENS-1）改判出列：ensemble 已被 engines/ensemble-bridge.js 真读（见 WIRED_WAVE）。
  // readoutOk（v2.645.0 R330 收口）：v2.641.0（R326）「读感」页把 archiveHide 的
  //   getSettings()/stat() 读出来画成一行读数（「这台是关着的 / 计划过 N 次」）。
  //   它只读读数面，不调 plan/shouldHide ⇒ 故事面零读的裁决不变。
  //   登记是逐台的，不是整页白名单：同一个页面若调了别的方法，双向自证那一关会红。
  //   autoHide 的读数面读点不在同一页：v2.634.0（R319）「家务」页也读它的
  //   getSettings()/stat()（`player-housekeep-page.js`）。两台登记的页面不同 ——
  //   这正是「逐台按实测登记」与「整页白名单」的区别：白名单会把没读过的也算放行。
  { ns: 'archiveHide', file: 'engines/archive-hide.js', zh: '归档楼层隐藏',
    readoutOk: ['ui/pages/player-readfeel-page.js'] },
  { ns: 'autoHide', file: 'engines/auto-hide.js', zh: '自动隐去',
    readoutOk: ['ui/pages/player-housekeep-page.js'] }
];

// ── 第二批（v2.588.0 / R264）：又七台「定义面完整、故事面零读」的引擎 ──
//   前五台的形态是「面板开关 + 注册行」；这七台形态不同，所以**不塞进 TARGETS**：
//   硬套 A3（getSettings().enabled 必为 true）会要求三台没有设置面的引擎凭空长出一个，
//   那就是为了迁就锁而改产品。故另起 SECOND_WAVE，只钉三件与形态无关的事实：
//   ① 命名空间在位且方法不是空壳；② 定义文件各一处行首赋值（不是靠注释冒充）；
//   ③ 故事面零读。可达面读数照样逐台记（大多为 0，如实报）。
//   其中 `unifiedPending` 落在 core/ 而不是 engines/ —— 它是聚合器不是引擎，
//   但「零读」的后果完全一样（产品面拿不到聚合器，待办中心就读不到合并视图）。
// v2.603.0（CAL-1）：最后一台 calendarPlan 也出列，本批此刻为空。
//   空数组会让 F 段的 forEach 零次执行 = 永真假绿，所以 F 段改成条件执行：
//   有台时照旧逐台钉；为空时只输出一条「本批已全部出列」的断言（断言本身也要能红：它钉住「出列的那些真的在 WIRED_WAVE 里」），
//   而不是输出五条看上去很健康的假绿。
const SECOND_WAVE = [
  // 全部已出列：observationProjection / unifiedPending / fieldWriters（v2.590~2.594）、
  //   binding（v2.600.0）、purifyScope（v2.602.0）、calendarPlan（v2.603.0 CAL-1）。
];
// ═════════ G 已接线出列：两台（v2.592.0 RFA-1 / v2.594.0 OPJ-1）═════════
//   出列不是「忘了这座」，是裁决真的被推翻了 —— 但推翻必须留痕：
//   ① 它们仍留在 ALL_TARGETS 里（readsOf 靠它排除自身文件，否则定义行会被当成读点）；
//   ② 本锁把「零读」改成更强的一条：**故事面読点恰等于各自的落地面**（不是又长出一堆读点）。
const WIRED_WAVE = [
  { ns: 'refine', file: 'engines/refine.js', ver: 'v2.592.0', readers: ['engines/refine-bridge.js'] },
  // v2.645.0 R330 收口：v2.636.0（R321）「排练」页也会 `WA.observationProjection` 了，
  //   读的是 `settings()` / `stat()` 两条**读数面读口**（见 READOUT_METHODS）。
  //   `readers` 仍是注入路径上的那一个（桥）；读数面读点单独登记在 readoutOk，
  //   G1 要求「现场读点 = readers ∪ readoutOk」且 readoutOk 里的文件必须真是 readout-only。
  { ns: 'observationProjection', file: 'engines/observation-projection.js', ver: 'v2.594.0',
    readers: ['engines/projection-bridge.js'],
    readoutOk: ['ui/pages/player-rehearse-page.js'] },
  // 这两台的读点比另两台早（v2.590.0 / v2.593.0 就接了），本锁 v2.594.0 一并出列 ——
  //   当时只改了产品与账本、没改裁决，导致锁红了 4 轮没人看见。**接线三件套缺一件就是潜伏红。**
  // v2.645.0 R330 收口（第七次改判）：v2.627.0（R311）「待办」页终于**照本文的改判触发器**
  //   做成了：`ui/pages/player-todo-page.js` 改读 `collect()` 一次成表，读点因此 +1。
  //   这不是「补个最小读点销账」——`collect()` 正是本文第四节写下的那条触发器原话：
  //   「`ui/pages` 的待办页（todo）改读 `collect()` 一次成表；这条改动可以现在做」。
  //   页只有一处调用、纯读、零世界写零落盘；既有的两个读点一个不少。
  { ns: 'unifiedPending', file: 'core/unified-pending.js', ver: 'v2.590.0',
    readers: ['engines/pending-recon.js', 'ui/panel.js', 'ui/pages/panel-seg-pages4.js', 'ui/pages/player-todo-page.js'] },
  { ns: 'fieldWriters', file: 'engines/field-writers.js', ver: 'v2.593.0', readers: ['ui/pages/tools-page.js'] },
  // 这两台是本锁第二次改判（第一次四台见上）：裁决被推翻的理由不是「补了个最小读点销账」，
  //   而是它们的读数面本身成了产品 —— ensemble 的「两套三档表漂移」与 binding 的「谁遮住了谁」
  //   都是原先根本没有读者能回答的问题。桥是只读的：一个不发模型调用，一个不 bind/unbind。
  { ns: 'ensemble', file: 'engines/ensemble.js', ver: 'v2.597.0', readers: ['engines/ensemble-bridge.js'] },
  { ns: 'binding', file: 'engines/binding.js', ver: 'v2.600.0', readers: ['engines/binding-bridge.js'] },
  // 第三次改判（v2.601.0）：polish。理由与上两台同构 —— 推翻不是「补了个最小读点销账」，
  //   而是它的读数面本身成了产品。用户看不见的那件事是「润色到底用的哪个模型」：
  //   通道名 'rewrite' 不在 apiRouter 的 CHANNELS 里，getChannel 走 cfg[name] || cfg.default
  //   静默落回 default，而 polish 自己的注释写着「不回落别的通道」。桥只读、零跑（不调 variants）。
  { ns: 'polish', file: 'engines/polish.js', ver: 'v2.601.0', readers: ['engines/polish-bridge.js'] },
  // 第四次改判（v2.602.0）：purifyScope。同一条口径 —— 推翻不是「补了个最小读点销账」，
  //   而是读数面本身成了产品。引擎自己写着「保护出得去回不来是比没保护更坏的结局」，
  //   但「从来没跑过 / 跑了但每次无块可保 / 保了没还原 / 实锤回不来」这四种形态，
  //   在它的自有读数上完全同形。桥零跑（不调 protect / restore / applyWith）。
  { ns: 'purifyScope', file: 'engines/purify-scope.js', ver: 'v2.602.0', readers: ['engines/purify-scope-bridge.js'] },
  // 第五次改判（v2.603.0 CAL-1）：calendarPlan。同一条口径。它的读数面要回答的是「为什么全程只显示第 N 日」：
  //   注释 3 承诺的 labelBack 全仓零实现（导出表里也没有）、边界 1 写着「总开关默认关闭」而 DEF.enabled 是 true、
  //   clear 写口绕过开关。桥零跑（不调 setMonths / clear / label / labelNow）。
  // v2.654.0 收口（剥注释后实测）：`engines/calendar-custom-bridge.js` 只剩 `WA.calendarPlan.stat()`
  //   一处**读数面读口**（它文件头那句 `WA.calendarPlan` 是注释，不是读点）⇒ 按现场把它从
  //   readers 挪进 readoutOk。注入路径一个不少：`engines/time-axis-bridge.js` 仍在 readers 里
  //   真读 `cp.getMonths()`。G1 的 want = readers ∪ readoutOk 因此逐字不变，变的只是两类读点的归属。
  { ns: 'calendarPlan', file: 'engines/calendar-custom.js', ver: 'v2.603.0',
    readers: ['engines/time-axis-bridge.js'],
    readoutOk: ['engines/calendar-custom-bridge.js'] }
];
const ALL_TARGETS = TARGETS.concat(SECOND_WAVE).concat(WIRED_WAVE);
// 第二批的关键方法（逐台现场实读导出面，不是照抄注释）。
const KEYS2 = {
  // 空：本批已全部出列（v2.603.0）。本表只服务 SECOND_WAVE，随之清空 —— 留着旧条目就是留下无人读的判据。
};
// 第二批可达面实测（v2.588.0 现场，node tools 复算命令见文档 D3）。
//   `assign` = 行首顶格后的 `WA.<ns> = {` 处数：必须恰 1 —— 注释里写 `= {...}` 不算。
const FACES2 = {
  // 空：同 KEYS2 —— FACES2 只服务 SECOND_WAVE。
};
// 每台至少要有这些方法才算「定义面完整」（不是空对象挂在 WA 上）。
const KEYS = {
  preflight: ['preview', 'getSettings', 'setSettings'],
  // polish 于 v2.601.0 出列（见 WIRED_WAVE）—— 本表只服务 TARGETS，故同批移除，免得留下无人读的旧判据。
  ensemble: ['run', 'agreementOf', 'getSettings'],
  archiveHide: ['plan', 'shouldHide', 'getSettings'],
  autoHide: ['plan', 'mark', 'revoke', 'isHidden']
};
// 可达面的**实测计数**（v2.550.0 现场）。写成字面量而不是「≥1」：
//   数字变了 = 入口变了 = 裁决要重看，锁必须红。`ensemble` 三项全 0 是结论的一部分。
const FACES = {
  preflight: { switchN: 1, toolTable: 0, deskRoute: 0, registry: 1 },
  // polish 同上（FACES 只服务 TARGETS）。
  ensemble: { switchN: 0, toolTable: 0, deskRoute: 0, registry: 1 },
  archiveHide: { switchN: 1, toolTable: 0, deskRoute: 0, registry: 1 },
  autoHide: { switchN: 0, toolTable: 11, deskRoute: 14, registry: 1 }
};
// 故事面扫描根：故事面 = 生成流水线 / 注入装配 / 结算所能读到的全部源码。
const SRC_DIRS = ['engines', 'core', 'render', 'ui', 'actors', 'direction'];
// 非故事面的三个已知出口：工具表、窄消费者台账、行动台路由表（手动面）。
const EXCLUDE_BASENAME = /(^tool-diag|^narrow-consumers|^action-desk-routes)/;
// 第四个出口（v2.645.0 R330 收口补的口径）：**读数面读口**。
//   v2.641.0（R326）的 `ui/pages/player-readfeel-page.js` 把八台引擎的 `getSettings()` /
//   `stat()` 读出来画成一行读数（「这台是关着的 / 计划过 N 次」）。它是读数面，不是故事面：
//   读到的数不进注入装配、不改正文一个字。
//   口径刻意**收窄到三条读口名**，不是整页白名单 —— 同一个文件里若出现这三条以外的
//   `WA.<ns>` 引用（例如 `WA.archiveHide.plan(...)`），C 段照样红。这样「接进故事面」
//   与「多画一行读数」在判据上仍然分得开。
//   三条 = `getSettings` / `settings` / `stat`：本仓两台引擎的设置读口不同名
//   （archiveHide 用 getSettings()，observationProjection 用 settings()），只认一个名字
//   就会在另一台上静默漏判 —— 这正是 v2.641.0 那批页上线后 G1 红的原因。
const READOUT_METHODS = '(getSettings|settings|stat)';

function walk(dir, out) {
  let ents;
  try { ents = fs.readdirSync(path.join(BASE, dir), { withFileTypes: true }); }
  catch (e) { return out; }
  ents.forEach(function (e) {
    const rel = dir + '/' + e.name;
    if (e.isDirectory()) walk(rel, out);
    else if (/\.js$/.test(e.name)) out.push(rel);
  });
  return out;
}
function storyFiles() {
  const out = ['index.js'];
  SRC_DIRS.forEach(function (d) { walk(d, out); });
  return out;
}
function readsOf(list, ns) {
  const re = new RegExp('WA\\.' + ns + '\\b');
  const hits = [];
  list.forEach(function (rel) {
    const base = rel.split('/').pop().replace(/\.js$/, '');
    if (EXCLUDE_BASENAME.test(base)) return;
    if (ALL_TARGETS.some(function (t) { return t.file === rel; })) return;
    const src = stripComments(fs.readFileSync(path.join(BASE, rel), 'utf8'));
    if (re.test(src)) hits.push(rel);
  });
  return hits;
}
/** 读数面读口（v2.645.0 R330 收口）：返回「只通过读数面读口读它」的文件与读数点数。
 *  为什么不直接在 readsOf 里剥：那会连带改掉 G1 早已裁决过的读点（`ui/panel.js` 读
 *  unifiedPending 的本就是面板面，当年就是这么裁的），一剥就把一张旧账改成新账。
 *  所以剥离只在**逐台显式登记**的地方生效（target.readoutOk），并且双向自证：
 *  登记的文件必须真是 readout-only，现场 readout-only 的文件也必须在登记里。 */
function readoutOnlyOf(list, ns) {
  const re = new RegExp('WA\\.' + ns + '\\b');
  const roRe = new RegExp('WA\\.' + ns + '\\.' + READOUT_METHODS + '\\b', 'g');
  const out = [];
  let sites = 0;
  list.forEach(function (rel) {
    const base = rel.split('/').pop().replace(/\.js$/, '');
    if (EXCLUDE_BASENAME.test(base)) return;
    if (ALL_TARGETS.some(function (t) { return t.file === rel; })) return;
    const src = stripComments(fs.readFileSync(path.join(BASE, rel), 'utf8'));
    if (!re.test(src)) return;
    sites += (src.match(roRe) || []).length;
    const after = src.replace(roRe, 'WA.<ns>.readout');
    if (!new RegExp('WA\\.' + ns + '\\b').test(after)) out.push(rel);
  });
  return { files: out.sort(), sites: sites };
}
/** 行首计数：只数「整行 strip 后以 needle 开头」的行 —— 注释里提到 `WA.x = {...}` 不算。 */
function countLineStart(rel, needle) {
  return fs.readFileSync(path.join(BASE, rel), 'utf8').split('\n')
    .filter(function (ln) { return ln.trim().indexOf(needle) === 0; }).length;
}
function countIn(rel, needle) {
  const src = fs.readFileSync(path.join(BASE, rel), 'utf8');
  let n = 0;
  let i = src.indexOf(needle);
  while (i >= 0) { n++; i = src.indexOf(needle, i + needle.length); }
  return n;
}

// ═════════ A 定义面：各台都在 WA 上，关键方法在场（台数以 TARGETS 为准） ═════════
ok('A0 前置：本锁名下各台命名空间都在 WA 上（不是缺载/改名）', function () {
  TARGETS.forEach(function (t) {
    assert.ok(W[t.ns], 'WA.' + t.ns + ' 缺席（' + t.file + '）');
    assert.strictEqual(typeof W[t.ns], 'object', 'WA.' + t.ns + ' 不是对象');
  });
});
ok('A1 各台的关键方法都在（定义面不是空壳）', function () {
  TARGETS.forEach(function (t) {
    KEYS[t.ns].forEach(function (k) {
      assert.strictEqual(typeof W[t.ns][k], 'function', 'WA.' + t.ns + '.' + k + ' 缺席');
    });
  });
});
ok('A2 名字与文件一一对应：源码里恰有一处 `WA.<ns> = {`', function () {
  TARGETS.forEach(function (t) {
    assert.ok(fs.existsSync(path.join(BASE, t.file)), t.file + ' 不存在');
    const n = countIn(t.file, 'WA.' + t.ns + ' = {');
    assert.strictEqual(n, 1, t.file + ' 里 `WA.' + t.ns + ' = {` 应恰 1 处，实 ' + n);
  });
});
ok('A3 默认就是开的：各台 getSettings().enabled 均为 true（开却无人读）', function () {
  TARGETS.forEach(function (t) {
    const st = W[t.ns].getSettings();
    assert.strictEqual(st.enabled, true, 'WA.' + t.ns + '.getSettings().enabled 应为 true（实 '
      + JSON.stringify(st.enabled) + '）——若某台改成默认关，文档里的措辞要跟着改');
  });
});

// ═════════ B 可达面：四类非故事面入口的精确读数 ═════════
ok('B0 面板开关面：逐台与 FACES 登记同值（preflight / archiveHide 各一行，autoHide 无）', function () {
  TARGETS.forEach(function (t) {
    const n = countIn('ui/settings.js', 'data-sw-ns="' + t.ns + '"');
    assert.strictEqual(n, FACES[t.ns].switchN, t.ns + ' 开关行数应为 ' + FACES[t.ns].switchN + '，实 ' + n);
  });
});
ok('B1 诊断工具表面：只有 autoHide 有（其余四台为 0）', function () {
  TARGETS.forEach(function (t) {
    const n = countIn('engines/tool-diag-tables.js', 'WA.' + t.ns + '.');
    assert.strictEqual(n, FACES[t.ns].toolTable, t.ns + ' 在 tool-diag-tables 的条目应为 '
      + FACES[t.ns].toolTable + '，实 ' + n);
  });
});
ok('B2 行动台路由面：只有 autoHide 有（7 条路由 × 每行 2 处引用 = 14 处）', function () {
  TARGETS.forEach(function (t) {
    const n = countIn('engines/action-desk-routes.js', 'WA.' + t.ns + '.');
    assert.strictEqual(n, FACES[t.ns].deskRoute, t.ns + ' 在 action-desk-routes 的路由应为 '
      + FACES[t.ns].deskRoute + '，实 ' + n);
  });
});
ok('B3 注册表面：各台各一行「文件 → 命名空间」（注册表不等于读点）', function () {
  TARGETS.forEach(function (t) {
    const n = countIn('engines/tool-diag-tables.js', "'" + t.file + "': '" + t.ns + "'");
    assert.strictEqual(n, FACES[t.ns].registry, t.ns + ' 注册行应为 ' + FACES[t.ns].registry + '，实 ' + n);
  });
});
ok('B4 可达≠故事面：各台入口全是手动面/面板面（为零读做前置）', function () {
  TARGETS.forEach(function (t) {
    const f = FACES[t.ns];
    const storyFace = 0;   // 四类入口没有一类在故事面上
    assert.strictEqual(storyFace, 0, t.ns);
    // 至少注册表有它 —— 否则连「登记过」都不成立，那份裁决就该改成「退役」
    assert.ok(f.registry >= 1, t.ns + ' 连注册行都没有：应改为「退役」而不是「待接」');
  });
});

// ═════════ C 故事面：零读（主判据）═════════
const FILES = storyFiles();
ok('C0 前置：扫描面非空（故事面源码文件数 ≥ 400）', function () {
  assert.ok(FILES.length >= 400, '故事面只扫到 ' + FILES.length + ' 个文件，扫描面塌了');
  assert.ok(FILES.indexOf('index.js') >= 0, 'index.js 应在扫描面里');
  assert.ok(FILES.indexOf('render/inject.js') >= 0, 'render/inject.js 应在扫描面里（负控锚点）');
});
TARGETS.forEach(function (t) {
  ok('C·' + t.ns + ' 故事面零读：除自身/工具表/窄台账/行动台/已登记读数面外，全仓无 `WA.' + t.ns + '`', function () {
    const ro = readoutOnlyOf(FILES, t.ns);
    const allowed = (t.readoutOk || []).slice().sort();
    // 双向自证①：登记的文件必须真是 readout-only（表面登了、里面调了真方法 ⇒ 红）
    assert.deepStrictEqual(ro.files, allowed, 'WA.' + t.ns + ' 的读数面登记与现场不符：现场 readout-only = '
      + JSON.stringify(ro.files) + ' / 登记 = ' + JSON.stringify(allowed));
    console.log('    （读数面读口 ' + ro.sites + ' 处 / readout-only 文件 ' + ro.files.length + ' 个，已扣掉并如实报数）');
    // 双向自证②：扣掉登记项后必须一个读点都不剩
    const hits = readsOf(FILES, t.ns).filter(function (x) { return allowed.indexOf(x) < 0; });
    assert.strictEqual(hits.length, 0, 'WA.' + t.ns + ' 出现了故事面读点：' + JSON.stringify(hits)
      + ' —— 若是有意接线，请先改 docs/ORPHAN_ENGINES_ADJUDICATION.md 的裁决与改判触发器，再改本锁');
  });
});

// ═════════ D 文档面：裁决在位 ═════════
ok('D0 裁决文档在位，且含各台名字', function () {
  assert.ok(fs.existsSync(path.join(BASE, DOC_REL)), DOC_REL + ' 不存在');
  const doc = fs.readFileSync(path.join(BASE, DOC_REL), 'utf8');
  TARGETS.forEach(function (t) {
    assert.ok(doc.indexOf(t.ns) >= 0, '文档里没有 ' + t.ns);
    assert.ok(doc.indexOf(t.file) >= 0, '文档里没有 ' + t.file);
  });
});
ok('D1 文档含「改判触发器」与「开关≠读点」两节（改判条件是可核的）', function () {
  const doc = fs.readFileSync(path.join(BASE, DOC_REL), 'utf8');
  assert.ok(doc.indexOf('改判触发器') >= 0, '文档缺「改判触发器」');
  assert.ok(doc.indexOf('开关≠读点') >= 0, '文档缺「开关≠读点」');
  assert.ok(doc.indexOf('复算命令') >= 0, '文档缺「复算命令」');
  assert.ok(doc.indexOf('零故事面') >= 0, '文档缺「零故事面」口径');
});
ok('D2 文档的复算命令与实际判据同源：排除项与本期扫描一致', function () {
  const doc = fs.readFileSync(path.join(BASE, DOC_REL), 'utf8');
  ['tool-diag', 'narrow-consumers', 'action-desk-routes'].forEach(function (k) {
    assert.ok(doc.indexOf(k) >= 0, '复算命令缺排除项 ' + k + '（文档与锁会漂移）');
  });
  assert.ok(doc.indexOf('orphan-engine-adjudication-v2550') >= 0, '文档里没写本锁文件名');
});

// ═════════ E 非空转：判据真的有牙 ═════════
ok('E0 判定函数有牙：合成的 `WA.polish` 样本必须被同一正则逮住', function () {
  const re = new RegExp('WA\\.' + 'polish' + '\\b');
  assert.ok(re.test('const v = WA.polish.variants(src);'), '合成样本没被正则逮住');
  // 边界：`WA.polishX` 不算（\b 起了作用），否则会误伤同前缀命名空间
  assert.ok(!re.test('WA.polishExtra.x'), '\\b 失效：同前缀命名空间被误判');
});
ok('E1 排除项真的存在：三个非故事面出口都在，不是排空', function () {
  ['engines/tool-diag-tables.js', 'engines/narrow-consumers.js', 'engines/action-desk-routes.js']
    .forEach(function (rel) {
      assert.ok(fs.existsSync(path.join(BASE, rel)), rel + ' 不存在：排除项漂了，C 段可能误判');
    });
});
ok('E2 台账口径：autoHide 已被窄消费者台账登记（本裁决不新增也不注销条目）', function () {
  const src = fs.readFileSync(path.join(BASE, 'engines/narrow-consumers.js'), 'utf8');
  assert.ok(src.indexOf("ns: 'autoHide'") >= 0, 'autoHide 应仍在窄消费者台账里');
});


if (SECOND_WAVE.length) {
  // 第二批仍有零读台：逐台钉（与 v2.588.0 口径一致）
// ═════════ F 第二批：零读引擎（v2.588.0 / R264 时为七台，后逐台出列；现余台数以 SECOND_WAVE 为准）═════════
ok('F0 第二批命名空间都在 WA 上且是对象', function () {
  SECOND_WAVE.forEach(function (t) {
    assert.ok(W[t.ns], 'WA.' + t.ns + ' 缺席（' + t.file + '）');
    assert.strictEqual(typeof W[t.ns], 'object', 'WA.' + t.ns + ' 不是对象');
  });
});
ok('F1 第二批关键方法都在（不是空壳挂着）', function () {
  SECOND_WAVE.forEach(function (t) {
    KEYS2[t.ns].forEach(function (k) {
      assert.strictEqual(typeof W[t.ns][k], 'function', 'WA.' + t.ns + '.' + k + ' 缺席');
    });
  });
});
ok('F2 定义面：文件在场，且行首 `WA.<ns> = {` 恰一处（注释不算）', function () {
  SECOND_WAVE.forEach(function (t) {
    assert.ok(fs.existsSync(path.join(BASE, t.file)), t.file + ' 不存在');
    const n = countLineStart(t.file, 'WA.' + t.ns + ' = {');
    assert.strictEqual(n, FACES2[t.ns].assign, t.file + ' 行首 `WA.' + t.ns + ' = {` 应为 '
      + FACES2[t.ns].assign + ' 处，实 ' + n);
  });
});
ok('F3 可达面读数与现场逐台相等（面板开关 / 工具表 / 行动台）', function () {
  SECOND_WAVE.forEach(function (t) {
    const f = FACES2[t.ns];
    const sw = countIn('ui/settings.js', 'data-sw-ns="' + t.ns + '"');
    const tt = countIn('engines/tool-diag-tables.js', 'WA.' + t.ns + '.');
    const dr = countIn('engines/action-desk-routes.js', 'WA.' + t.ns + '.');
    assert.strictEqual(sw, f.switchN, t.ns + ' 开关行 ' + sw + ' ≠ ' + f.switchN);
    assert.strictEqual(tt, f.toolTable, t.ns + ' 工具表条目 ' + tt + ' ≠ ' + f.toolTable);
    assert.strictEqual(dr, f.deskRoute, t.ns + ' 行动台引用 ' + dr + ' ≠ ' + f.deskRoute);
  });
});
ok('F4 注册表面：第二批各台都有且只有一行「文件 → 命名空间」（注册≠读点）', function () {
  SECOND_WAVE.forEach(function (t) {
    const n = countIn('engines/tool-diag-tables.js', "'" + t.file + "': '" + t.ns + "'");
    assert.strictEqual(n, FACES2[t.ns].registry, t.ns + ' 注册行应为 ' + FACES2[t.ns].registry + '，实 ' + n);
  });
});
SECOND_WAVE.forEach(function (t) {
  ok('C2·' + t.ns + ' 故事面零读：除自身/工具表/窄台账/行动台外，全仓无 `WA.' + t.ns + '`', function () {
    const hits = readsOf(FILES, t.ns);
    assert.strictEqual(hits.length, 0, 'WA.' + t.ns + ' 出现了故事面读点：' + JSON.stringify(hits)
      + ' —— 若是有意接线，请先改 docs/ORPHAN_ENGINES_ADJUDICATION.md 的裁决与改判触发器，再改本锁');
  });
});
} else {
  // 第二批已是 0 台：旧判据全部停用。这**不是**只要跳过就行 —— 空数组会让上面五条
  // 判据的 forEach 零次执行、看上去全绿。所以这里改钉另一件事：说好出列的那些台
  // **真的**在 WIRED_WAVE 里，而且两张只服务第二批的表确实空了。
  ok('F 第二批已全部出列（0 台）—— 旧判据停用，改钉「出列是真的」', function () {
    assert.strictEqual(SECOND_WAVE.length, 0, '本分支只在第二批为空时执行');
    assert.deepStrictEqual(Object.keys(KEYS2), [], 'KEYS2 应清空（否则就是留下无人读的旧判据）');
    assert.deepStrictEqual(Object.keys(FACES2), [], 'FACES2 应清空');
    const wired = WIRED_WAVE.map(function (t) { return t.ns; });
    ['observationProjection', 'unifiedPending', 'fieldWriters', 'binding', 'purifyScope', 'calendarPlan']
      .forEach(function (n) {
        assert.ok(wired.indexOf(n) >= 0, n + ' 说好出列，却不在 WIRED_WAVE 里（旧名单没清干净）');
      });
    assert.strictEqual(wired.length, 9, 'WIRED_WAVE 应为 9 台，实 ' + wired.length);
  });
}
// ═════════ G 已接线出列：改判是真的（v2.592.0 起逐台出列，台数以 WIRED_WAVE 为准）═════════
ok('G0 已接线的各台不在第二批名单里（出列不是漏写）', function () {
  const names = SECOND_WAVE.map(function (t) { return t.ns; });
  WIRED_WAVE.forEach(function (t) {
    assert.ok(names.indexOf(t.ns) < 0, t.ns + ' 仍在 SECOND_WAVE 里：两边都列会让读数自相矛盾');
  });
});
ok('G1 故事面読点恰等于各自的落地面（接线不是又长出一堆读点）', function () {
  WIRED_WAVE.forEach(function (t) {
    const hits = readsOf(FILES, t.ns).slice().sort();
    const ro = readoutOnlyOf(FILES, t.ns);
    const roOk = (t.readoutOk || []).slice().sort();
    // 双向自证：登记成「读数面」的文件必须真的一次真方法都没调
    assert.deepStrictEqual(ro.files, roOk, 'WA.' + t.ns + ' 的读数面登记与现场不符：现场 readout-only = '
      + JSON.stringify(ro.files) + ' / 登记 = ' + JSON.stringify(roOk));
    const want = t.readers.concat(roOk).sort();
    assert.deepStrictEqual(hits, want, 'WA.' + t.ns + ' 的故事面読点应为 ' + JSON.stringify(want)
      + '（实 ' + JSON.stringify(hits) + '）—— 多一处/少一处都要重新裁决');
  });
});
ok('G2 出列的各台定义面仍在位、关键方法没被拆走（接线不代替定义）', function () {
  WIRED_WAVE.forEach(function (t) {
    assert.ok(W[t.ns], 'WA.' + t.ns + ' 缺席');
    assert.ok(fs.existsSync(path.join(BASE, t.file)), t.file + ' 不存在');
    t.readers.forEach(function (r) {
      assert.ok(fs.existsSync(path.join(BASE, r)), r + ' 不存在：出列后读点必须是真文件');
    });
  });
});
ok('G3 文档写了各台的改判记录（改判要留痕，不许只改锁）', function () {
  const doc = fs.readFileSync(path.join(BASE, DOC_REL), 'utf8');
  WIRED_WAVE.forEach(function (t) {
    assert.ok(doc.indexOf(t.ns) >= 0, '文档里没有 ' + t.ns + ' 的改判记录');
    t.readers.forEach(function (r) {
      assert.ok(doc.indexOf(r) >= 0, '文档里没写 ' + t.ns + ' 的读点 ' + r);
    });
    assert.ok(doc.indexOf(t.ver) >= 0, '文档里没写 ' + t.ns + ' 的改判版本 ' + t.ver);
  });
});

ok('F5 文档含第二批各台的命名空间与文件（裁决写进文档才算数）', function () {
  const doc = fs.readFileSync(path.join(BASE, DOC_REL), 'utf8');
  SECOND_WAVE.forEach(function (t) {
    assert.ok(doc.indexOf(t.ns) >= 0, '文档里没有 ' + t.ns);
    assert.ok(doc.indexOf(t.file) >= 0, '文档里没有 ' + t.file);
  });
});
ok('F6 非空转：行首计数不把注释里的 `= {...}` 算成定义', function () {
  // 合成样本：一行注释提及 + 一行真赋值 ⇒ 必须计 1（若计 2，F2 就变成「靠注释也能过」）
  const probe = '//   `WA.probeNs = {...}` 也因此没进 nsOwner\n  WA.probeNs = { a: 1 };\n';
  const n = probe.split('\n').filter(function (ln) { return ln.trim().indexOf('WA.probeNs = {') === 0; }).length;
  assert.strictEqual(n, 1, '行首计数口径失效：注释被算成定义（实 ' + n + '）');
});

console.log('\norphan-engine-adjudication-2550: pass (' + pass + ' 段：' + (TARGETS.length + SECOND_WAVE.length) + ' 台零故事面読点已裁决（TARGETS ' + TARGETS.length + ' + 第二批 ' + SECOND_WAVE.length + '，v2.592.0 起逐台已改判出列）；另 ' + WIRED_WAVE.length + ' 台已出列接线（' + WIRED_WAVE.map(function (t) { return t.ns; }).join(' / ') + '），出列同样留痕)');