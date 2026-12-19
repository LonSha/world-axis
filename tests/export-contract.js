// WorldAxis tests/export-contract.js — 出口面契约生成器（只读审计基建）
//
// 用途：重新生成 tests/run.js 里 v2.8.0 块1 的冻结串（依赖面变动后需要显式更新）。
//   输出写入**仓库内** tests/export_contract.txt（v2.41.0 从 /tmp 迁入：共享临时目录
//   多副本并行会互相覆盖），并打印 ns / 成员数 / 字符数供核对。产物已在 .gitignore 忽略。
//   为什么需要显式更新：门禁是**双向**的——接口面任何增删都必须有人确认过，
//   否则「成员被悄悄改名/删掉、调用方静默降级」这类事会重新变成不可见的。
//   口径必须与测试块逐字一致（含排除名单：仅 UI 层三个模块依赖宿主 DOM）。

// 生成紧凑的「出口面契约」字符串：ns:m1 m2 m3|ns:m4 ...
// v2.41.0：BASE / mock / 产物路径此前**硬编码 `/tmp/wa_git`** —— 换目录或换机器跑
//   会直接 throw（可移植性缺陷）；且原产物路径 `/tmp/export_contract.txt` 是共享临时
//   目录，多副本并行时互相覆盖。现全部从 `__dirname` 推导（与其余门禁一致），
//   产物落在仓库内、被测的唯一真源就是**运行中的仓库本身**。
const fs = require('fs'), path = require('path'), vm = require('vm');
const BASE = path.join(__dirname, '..');
require(path.join(BASE, 'tests/mock.js'));
const runSrc = fs.readFileSync(path.join(BASE, 'tests/run.js'), 'utf8');
const li = runSrc.indexOf('const LOAD = ['); const lj = runSrc.indexOf('];', li);
const LOAD = vm.runInNewContext('(' + runSrc.slice(runSrc.indexOf('[', li), lj + 1) + ')');
const ctx = vm.createContext(global);
for (const rel of LOAD) vm.runInContext(fs.readFileSync(path.join(BASE, rel), 'utf8'), ctx, { filename: rel });
// 刻意**不**装载 UI 层：口径必须与 tests/run.js 的测试块一致（无头环境不装载 UI），
// 否则冻结串里会多出 ui/uiSettings/assistant 的成员，而测试块那里根本没有这些导出。
// OPV29-07：MODULE_EXPORTS / OPTIONAL_EXPORTS 已搬到 engines/tool-diag-tables.js（纯表），
//   本判据取的是**字面量声明表**，所以直接读表源（读合并面会先命中引擎里的取表赋值行）。
const diagSrc = require('./diag-source.js').tables();
const mi = diagSrc.indexOf('const MODULE_EXPORTS = {');
const mj = diagSrc.indexOf('\n  };', mi);
const MODULE_EXPORTS = vm.runInNewContext('(' + diagSrc.slice(diagSrc.indexOf('{', mi), mj + 4) + ')');
const OWNER = {}; Object.keys(MODULE_EXPORTS).forEach(function (f) { OWNER[MODULE_EXPORTS[f]] = f; });
const OPTIONAL = ['ui', 'uiSettings', 'assistant', 'renderPerf',
  // v2.535.0：ui/schema-view.js —— 与 tests/run.js 的 UI_NS2800 成对（两处同批）。
  'schemaView',
  // v2.209.0（优化 6）：ui/panel-nav.js —— 与 tests/run.js 的 UI_NS2800 成对（两处口径必须一致）。
  'panelNav',
  // v2.225.0(Q8):ui/panel-fold.js —— 与 tests/run.js 的 UI_NS2800 成对(两处口径必须一致)。
  'panelFold',
  // v2.400.0(V22 OPV22-4):ui/pages/overview-blocks.js —— 与 tests/run.js 的 UI_NS2800 成对。
  //   无头环境里 ui/*.js 不装载，故它是可选缺席（与 panelFold 同款）。
  'panelOverviewBlocks',
  // v2.401.0(OPV23-1~3):三段拆分 —— 与 tests/run.js 的 UI_NS2800 成对。
  //   无头环境里 ui/*.js 不装载，故可选缺席（与 panelOverviewBlocks 同款）。
  'panelOverviewMain',
  'panelToolsPage',
  'uiDashboards',
  // v2.517.0（V26 收口）：世界脉搏聚合块 —— 与 engines/tool-diag.js 的可选清单成对。
  //   无头环境里 ui/pages/*.js 不装载，故可选缺席（与 panelOverviewBlocks 同款）。
  'panelWorldPulse',
  // v2.522.0（本轮补齐）：玩家面两个页模块 —— 与 tests/run.js 的 UI_NS2800 成对（两处同批）。
  //   不登记的后果实测：本生成器会把 `panelNowPage:bind render|panelPeoplePage:bind render|`
  //   写进契约串（它不知道这两个 ns 在无头环境是合法缺席），于是产物多 48 字符，
  //   而 tests/run.js 本块永远不会收这两项 ⇒ 「产物与 FROZEN2800 逐字一致」恒假。
  'panelNowPage',
  'panelPeoplePage', 'panelFacesPage', 'panelMapPage',
      // v2.624.0（CF-1）：角色建档台页（ui/pages/char-forge.js）。与上面几条同批 ——
      //   本名单四处副本（tests/run.js UI_NS2800 / tests/export-contract.js OPTIONAL /
      //   engines/tool-diag-tables.js OPTIONAL_EXPORTS / tests/module-cycle-gate.js UI_NS）。
      'panelCharForgePage',
      // v2.648.0（V37 OPV37-14）：时间轴页（ui/pages/timeline-page.js）。与上面几条同批 ——
      //   不登记的话生成器会把 panelTimelinePage 写进契约串，而 run.js 本块永不收 ⇒ 恒假。
      'panelTimelinePage',
      // v2.670.0（A 方案第二阶段）：面板页面渲染段体。与 run.js 的 UI_NS2800 同批。
      'panelSegLogs',
      // v2.670.0（A 方案第二阶段）：六组页面渲染段体。与 run.js 的 UI_NS2800 同批。
      'panelSegPages1',
      'panelSegPages2',
      'panelSegPages3',
      'panelSegPages4',
      'panelSegPages5',
      'panelSegPages6',
      'panelWorldCollisionBlock',
      // v2.651.0（V38 B5）：三块新面（与 tests/run.js UI_NS2800 同批加，两处有互相比较的判据）。
      'panelTensionCurveBlock', 'panelPaceBlock', 'panelSuspenseBlock',
      // v2.651.0（V38 B6）：三块新面（与 tests/run.js UI_NS2800 同批加，两处有互相比较的判据）。
      'panelEraBlock', 'panelParallelBlock', 'panelTransplantBlock',
  // v2.542.0：ui/journal.js / ui/console.js —— 与 tests/run.js 的 UI_NS2800 成对（两处同批）。
  //   无头环境里 ui/*.js 不装载，故属可选缺席（与 panelNowPage 同款）。
  'journal',
  'console',
  // v2.623.0（R295 收尾）：玩家面逐本写入控件页模块 —— 与 tests/run.js 的 UI_NS2800 成对（两处同批）。
  //   无头环境里 ui/pages/*.js 不装载，故属可选缺席；不登记会被写进契约串，而冻结值不收它。
  'playerEntryForms',
  // v2.624.0（MY-1）：手札「我的」页签渲染段（ui/pages/journal-ledger-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席；
  //   不登记会被写进契约串，而冻结值不收它。
  'journalLedgerPage',
  // v2.625.0（EA-1）：手札「身家」页签渲染段（ui/pages/player-assets-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席；
  //   不登记会被写进契约串，而冻结值不收它。
  'playerAssetsPage',
  // v2.626.0（R311）：手札「行动」页签渲染段（ui/pages/player-action-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席；
  //   不登记会被写进契约串，而冻结值不收它。
  'playerActionPage',
  // v2.627.0（R312）：手札「待办」页签渲染段（ui/pages/player-todo-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席；
  //   不登记会被写进契约串，而冻结值不收它。
  'playerTodoPage',
  // v2.628.0（R313）：手札「存档」页签渲染段（ui/pages/player-saves-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席。
  'playerSavesPage',
  // v2.629.0（R314）：手札「所知」页签渲染段（ui/pages/player-know-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席。
  'playerKnowPage',
  // v2.631.0（R316）：手札「世间」页签渲染段（ui/pages/player-world-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席。
  'playerWorldPage',
  // v2.632.0（R317）：手札「运转」页签渲染段（ui/pages/player-works-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席。
  'playerWorksPage',
  // v2.644.0（R318）：手札「世道」页签渲染段（ui/pages/player-civic-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席。
  'playerCivicPage',
  // v2.644.0（R319）：手札「底账」页签渲染段（ui/pages/player-ledger-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席。
  'playerLedgerPage',
  // v2.644.0（R320）：手札「余绪」页签渲染段（ui/pages/player-aftermath-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席。
  'playerAftermathPage',
  // v2.644.0（R321）：手札「文面」页签渲染段（ui/pages/player-surface-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席。
  'playerSurfacePage',
  // v2.644.0（R322）：手札「场面」页签渲染段（ui/pages/player-bearing-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席。
  'playerBearingPage',
  // v2.644.0（R323）：手札「内务」页签渲染段（ui/pages/player-housekeep-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席。
  'playerHousekeepPage',
  // v2.644.0（R324）：手札「来路」页签渲染段（ui/pages/player-origin-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席。
  'playerOriginPage',
  // v2.644.0（R325）：手札「把关」页签渲染段（ui/pages/player-gatekeep-page.js）—— 与
  //   tests/run.js 的 UI_NS2800 成对（两处同批）。无头环境不装载 ⇒ 可选缺席。
  'playerGatekeepPage',
  // v2.644.0（R326）：手札「读感」页签渲染段（与 tests/run.js 的 UI_NS2800 成对）。
  'playerReadfeelPage',
  // v2.644.0（R327）：手札「推演」页签渲染段（与 run.js 的 UI_NS2800 成对）。
  'playerRehearsePage',
  'playerStitchPage',
  // v2.654.0（V40 OPV40-01）：手札「线索」页的线总览段（与 run.js 的 UI_NS2800 成对）。
  'playerThreadPage',
  // v2.669.0（R372 全量回归收口）：V44 缝合批两段读面（ui/pages/v43-faces.js 手札 18 块 /
  //   ui/pages/v44-faces.js 缝合批 8 块）。v2.668.0 把这两台登记进了 tool-diag-tables 的
  //   MODULE_EXPORTS 与 module-cycle-gate 的 UI_NS，**漏了本名单三处副本**（tests/run.js 的
  //   UI_NS2800 / tests/export-contract.js 的 OPTIONAL / 本表的 OPTIONAL_EXPORTS）——
  //   无头环境不装载 ui/pages/*.js，于是被读成「真缺席」：tool-diag 报「模块装载清单零缺失
  //   （缺 2 台：v43-faces → WA.v43Faces · v44-faces → WA.v44Faces）」连带四条判语红，
  //   出口契约串也多出 `v43Faces:ids render|v44Faces:ids render` 两项。四处副本同批补齐。
  'v43Faces',
  'v44Faces',
  // v2.670.0（A方案①）：UI组件契约 +局部刷新宿主（与 tests/run.js 的 UI_NS2800 同口径）。
  'uiHost',
  // v2.181.0：赛博朋克 UI 主题层 9 个 ns（与 tests/run.js 的 UI_NS2800 同口径）。
  'cyberUI',
  'cyberDashboard',
  'cyberPeople',
  'cyberLogs',
  'cyberAnimate',
  'cyberResponsive',
  'cyberpunkTheme',
  'themeStyles',
  'themeSwitch',
];   // 仅 UI 层依赖宿主；compat 无头可装载
// v2.152.0：新增 ui 模块（ui/render-perf.js）必须同步进本名单。口径与 tool-diag 的
//   OPTIONAL_EXPORTS 相同但**是第二份副本** —— 如实登记：这两处同属「无头环境缺席的命名空间」
//   这一事实，理想形态是收成一份（如 product-files.js 对文件面所做的那样）；本轮只做同步，
//   不在此处顺手重构（改口径会牵动契约串与冻结值，属于独立一次改动的事）。
const WA = global.WorldAxis;

function files() {
  // v2.43.0：口径统一——改用 tests/product-files.js 的 productFiles()（排 tests/ + tools/）。
  //   此前本文件自带一份遍历器、只排 tests/，于是 tools/ 下的诊断脚本被算进出口面扫描面。
  //   实测 tools/scan_drift.js 对 `WA.` 零引用，故统一后契约串逐字不变（回归段有逐字锁）。
  //   统一的意义：文件面的定义只剩一处，「两个遍历器排除名单不一致」这类漂移不可能再发生。
  return require(path.join(__dirname, 'product-files.js')).productFiles(BASE);
}
const RE = /WA\s*\.\s*([A-Za-z_$][\w$]*)\s*(?:\?\.|\.)\s*([A-Za-z_$][\w$]*)/g;
const map = {};
files().forEach(function (rel) {
  fs.readFileSync(path.join(BASE, rel), 'utf8').split('\n').forEach(function (line) {
    if (/^\s*(\/\/|\*|\/\*)/.test(line)) return;
    RE.lastIndex = 0; let m;
    while ((m = RE.exec(line))) {
      const ns = m[1], mem = m[2];
      if (!OWNER[ns] || mem.charAt(0) === '_' || OWNER[ns] === rel) continue;
      if (OPTIONAL.indexOf(ns) >= 0 && !WA[ns]) continue;      // UI 层未装载：按可选处理
      (map[ns] = map[ns] || new Set()).add(mem);
    }
  });
});
const parts = Object.keys(map).sort().map(function (ns) {
  return ns + ':' + Array.from(map[ns]).sort().join(' ');
});
const contract = parts.join('|');
const OUT = path.join(BASE, 'tests', 'export_contract.txt');
fs.writeFileSync(OUT, contract, 'utf8');
const names = Object.keys(map).reduce(function (a, ns) { return a + map[ns].size; }, 0);
console.log('ns=', Object.keys(map).length, 'members=', names, 'chars=', contract.length);
console.log('写入:', path.relative(process.cwd(), OUT) || OUT);
console.log('---');
console.log(contract);
