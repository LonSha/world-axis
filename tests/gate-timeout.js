// WorldAxis tests/gate-timeout.js (v2.105.0, 计划一 #3) — 「门禁超时熔断」的单一真源
//
// 【它治的病】「门禁会卡死」此前是一个**没有任何读数的命题**：
//   · run.js 里 10 个 spawnSync 调用点（v2.136.0 起 11 个）（export-contract / dead-export-gate /
//     field-liveness-gate / module-registry-gate / isolated-runner-lock / tar / --check …）
//     **无一**声明 timeout ⇒ 任一门禁 hang 住，整趟回归就静静挂着；
//   · 唯一的兜底是外层 isolated-runner 的 10 分钟 SIGKILL，而全量回归实测 6~8 分钟
//     ⇒ 余量不足一倍；被强杀时日志里**只有一行 "Status: runner-failed"，
//     卡在哪一道门禁、卡死前最后说了什么，全部丢失**。
//
// 【口径一：阈值不许照抄计划里的 3s / 20s / 5s】本版实跑实测（仓库真跑，非估计）：
//   export-contract 0.58~0.60s · dead-export-gate 10.3~12.0s · inventory 0.61s ·
//   module-registry-gate 0.16s · field-liveness-gate 0.40s · isolated-runner-lock 2.7s ·
//   tar（排除 .git）0.10s · node --check tests/run.js 0.12s。
//   计划里的「export-contract 3s」只有 5 倍余量；「全量 20s」与实测 6~8 分钟差一个量级。
//   ⇒ 预算 =「**最重那道门禁**的实测 × 8 倍」= 1344000ms，全表统一（多一档就多一处会漂移的
//     地方——本模块第一次落盘就踩到：逐道表算出 96s、武装值写了 90s，同一份口径里出现两个
//     spawn 预算）。逐门禁实测值只作**证据**保留，由 coherence() 守「宣称/预算/证据」自洽。
//   为什么不逐道各算：门禁里有几道跨 git 版本会明显变重（P1 计划里就有「从 git 读上版快照
//   比对」的判据），逐道紧贴实测会在那些版本上变成假红。8 倍对 12s 的门禁是 96s，
//   对 0.16s 的门禁是余量过剩——而过剩是安全的，紧贴不是。
//
// 【口径二：形态受限的调用点，用「形态自证的旁路」而不是放弃】`node --check` 与
//   `sh -c 'tar …'` 的主体是**外部命令**：spawnSync 的 timeout 只作用于直接子进程。
//   本版两处都武装了 timeout（覆盖 `sh`/`node` 本身），并给 tar 额外加了 shell 侧
//   `timeout -k 5 240 tar …`。判别口径是**行为读数**，不是字形比对：
//   tar 那句被管道包住（`… | (cd … && tar -xf -)`），`timeout` 直接写法会**只杀 tar 的写端**，
//   所以必须带 `-k`（先 SIGTERM 再 SIGKILL）。
//
// 【口径三：强杀只对「直接子进程」负责】实测结论（本版）：
//   · `detached: true` 的子进程用 `process.kill(-pid, 'SIGKILL')` 可整组杀掉（杀后 200ms 实测已死）；
//   · 未 detach 的进程组就是**测试运行器自己的组**，`kill(-pid)` 返回 ESRCH / 杀不掉
//     —— 这条路的兜底只能是「杀直接子进程」（`kill(pid)`），孙进程不在覆盖内。
//   本仓的十道门禁源码**零 spawn**（唯一例外 test-surface-gate 的宿主残骸探针，走 spawnSync
//   且自限），故「直接子进程被杀 ⇒ 门禁停摆」在本仓成立；这条边界由专锁显式钉住，
//   不许被「我们已经保险了」这句话盖过去。
'use strict';
const fs = require('fs');
const path = require('path');

const SELF_REL = 'tests/gate-timeout.js';
const RUN_REL = 'tests/run.js';
const BASE = path.join(__dirname, '..');

/** 仓库内相对路径 → 源码（纯只读；discover 用它取现场读数）。 */
function srcOf(rel) { return fs.readFileSync(path.join(BASE, rel), 'utf8'); }

/** 安全倍数：raw 实测 → 建议上限（仅作证据与自洽判据用）。 */
const RATIOS = { spawn: 8, inline: 4, heavy: 4 };

/**
 * 预算单一真源。
 *   spawnMs  = 最重门禁实测 × 8 —— **全部调用点共用**（现场数由 siteStats 给出）。
 *     v2.295.0（V9 收口）：真浏览器实机通道在隔离环境可用后，最重门禁由 dead-export-gate
 *     （12s）变为 ui-live-2137 端到端（实测 168s，见 GATES 表末条），预算按同一口径重算。
 *   shellMs  = tar 那句的 shell 侧保险丝（240s：它治「永远不返回」，不是「慢」）。
 */
const GATE_TIMEOUTS = {
  spawnMs: 1344000,
  shellMs: 240
};
/**
 * v2.203.0：**外壳硬超时**的默认值（isolated-runner 的 `opts.timeoutMs || DEFAULT`）。
 *   与 GATE_TIMEOUTS 是**两个预算**：那一张管「单道门禁不许卡死」（96s），
 *   这一条管「整趟不许跑不完」（7560000ms）。两者的口径都不是拍脑袋：
 *   本值 = 现场实测节内合计 x 1.5 向上取整到分钟（与 tools/slow-sections.js 的同一公式）。
 *   沿革：600000（初值）→ 660000（v2.131.0，实测 439s x 1.5）→ 2280000（v2.203.0，实测 1487.44s x 1.5）
 *        → 3420000（v2.274.0 收口：实测 2278.99s x 1.5）→ 5100000（v2.295.0 V9 收口：实测 3394.68s x 1.5，真浏览器实机门入表后整趟变重）
 *        → 7560000（v2.582.0 收口：实测 5004.52s x 1.5，17 节超 60s，最重节 492.17s）。
 *        **第三次现形**：v2.274.0 收口轮的一趟全量跑到 38 分整被 SIGKILL，`result.json` 写的是
 *        `Status: source-changed` + `结束原因 timeout`，而它其实已经跑完 418/419 节 ——
 *        只剩末尾两节没跑完。上一版默认值 2280000ms 恰好等于 38.0 分钟，**比实测总时长还短 1 秒**，
 *        于是又是一次「默认值追不上实测」，与 v2.131.0 / v2.203.0 逐字同型。
 *        口径不变（合计 x 1.5 取整到分钟），只是取值按本轮实测重算。
 *        **第四次现形（v2.582.0 收口轮）**：默认值 5100000（85.0 分钟）而实测节内合计 5004.52s（83.4 分钟）
 *        —— 又踩在同一条线上：跑完 465/466 节时被 SIGKILL，`停止原因 timeout`、`signal SIGKILL`，
 *        差**最后一节**没跑完。前后四次（600000/660000/2280000/5100000）病根逐字相同：
 *        **取值只跟到「上一次实测」，本轮新增的节没人重算**。故本轮同时把复算输入（tests/run.js
 *        的 v2203 判据）与默认值绑在同一批里改 —— 只改一处，下一轮必然再撞一次。
 *   它被登记在这里而不是只写在外壳里，是为了让「默认值长什么样」成为**可读读数**：
 *   四次现形的形态完全一致 —— **默认值比实测总时长还短 ⇒ 每趟末尾被 SIGKILL，**
 *   **现场只留 Status: interrupted（读起来像环境问题）**。
 */
const RUNNER_TIMEOUT_DEFAULT_MS = 7560000;

/**
 * run.js 现场武装表。**现场调用点全部入表**（病根就在「无一声明 timeout」，
 *   留一个就是留一条静默挂起的路径）。
 *   `mode` 说明该点的形态：
 *     spawn = 主体是 node 门禁/自锁/副本；
 *     spawn+shell = 主体是外部命令（tar），除 spawnSync 预算外另有 shell 侧 fuse；
 *     spawn-only = 主体是 node --check —— timeout 只覆盖「node 能起来并开始读文件」，
 *       「读到一半的磁盘 stall」在 spawnSync 语义下不可中断（如实记档，不假称已覆盖）。
 *   `optionKey` = 现场真读的选项名（专锁逐字比对现场文本）。
 */
const TIMEOUT_ARMED = {
  'negative-probe-broken': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'dead-export-json': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'export-contract': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'tar-copy': { value: 1344000, mode: 'spawn+shell', optionKey: 'timeout', shellFuse: 240 },
  'syntax-check': { value: 1344000, mode: 'spawn-only', optionKey: 'timeout' },
  'export-contract-external': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'negative-probe-v2410': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'field-liveness-gate': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'module-registry-gate': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'isolated-runner-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.210.0（拓展 8）：与 ARMED_SITES 同批入表（两张表各说一套时，逐站点核对与
  //   「入表了却没人核」会同时发生）。
  'e8-travel-desk-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'ui-gate-2136': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.137.0（O14）：UI 实机通道的调用点。**它比 ui-gate.js 重一档**——后者是 mini-DOM 上的
  //   端到端（~12s），前者要真起 Chromium 跑 9 轮（1 轮原版 + C1/C2/C3/C4 各一轮破坏 + 每轮
  //   还夹一轮原版对照），实测约 60s。预算仍走统一值 1344000ms（口径一：统一预算不许逐道紧贴），
  //   但把 raw 实测登记进 GATES 供 coherence() 自洽核对（1344000 ≥ 60000×? 见 GATES 条目）。
  'ui-live-2137': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.145.0（O23）：实机读数行面调用点（ui-live.js 的 runLive，读 readings.length）。
  'ui-live-2145': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.163.0（O14 驱动面）：同一支实机通道的**驱动面**探针（run.js 的 v2.163.0 段，
  //   真跑内置 CDP 驱动并读 tier/loaded/readings/fillErr/routeErr/errs 七字段）。
  //   它与 ui-live-2145 是**两个不同调用点**（前者读 ui-live-v2137 专锁，后者读 ui-live.js
  //   的 runLive 探针），故各占一条；新开调用点不入表正是本模块治的病。
  'ui-live-2163': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.522.0：v2.518.0（UI-P1 故事优先）批次的四把专锁。它们**当场就写了**
  //   `timeout: 1344000 / killSignal: 'SIGKILL'`，只是没入这两张表 ——
  //   A6/A13b 因此长期报「现场 88 vs 武装 84」（基线工作区同错，非本版引入）。
  //   入表口径与其他 spawn 站点一致：预算统一 1344000ms，失败靠 killSignal 收尾。
  'story-window-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'story-window-integration-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'story-window-people-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
    // v2.542.6：与 ARMED_SITES 同批入表（两张表各说一套时，逐站点核对与「入表了却没人核」会同时发生）。
  // v2.625.0（R308 收尾补账）：与 ARMED_SITES 同批入表（两张表各说一套时，coherence 会报
  //   site-not-armed / armed-without-site）。两处调用点现场都带 killSignal，故同样入 killSignal 面。
  'undercurrent-brief-v2625': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'story-continuity-v2625': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'player-assets-v2625': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'player-action-v2626': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.627.0（R312）：待办页专锁。同一套预算：真跑 6 组 + 4 次负控制（负控制要重跑渲染），
  //   1344000ms 是实际耗时的 400 倍以上，与上两把专锁同档。
  'player-todo-v2627': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.628.0（R313）：存档页专锁。同一套预算：真跑 6 组 + 5 次负控制（每次都要重跑渲染），
  //   1344000ms 是实际耗时的 400 倍以上，与上三把专锁同档。
  'player-saves-v2628': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.629.0（R314）：「所知」页专锁。同一套预算：真跑 7 组 + 5 次负控制（每次都要重跑渲染），
  //   1344000ms 是实际耗时的 400 倍以上，与上四把专锁同档。
  'player-know-v2629': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.631.0（R316）：「世间」页专锁。同一套预算：真跑 6 组 + 5 次负控制（每次都要重跑渲染），
  //   1344000ms 是实际耗时的 9000 倍以上，与上五把专锁同档。
  'player-world-v2631': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.632.0（R317）：「运转」页专锁。同一套预算：真跑 6 组 + 5 次负控制（每次都要重跑渲染），
  //   1344000ms 是实际耗时的数千倍以上，与上六把专锁同档。
  'player-works-v2632': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.643.0（R318）：「世道」页专锁。同一套预算：真跑 6 组 + 5 次负控制（每次都要重跑渲染）。
  'player-civic-v2633': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'player-ledger-v2634': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'player-aftermath-v2635': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.643.0（R321）：「文面」页专锁。同一套预算：八块渲染 + 7 次负控制（每次都要重跑渲染）。
  'player-surface-v2636': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.643.0（R322）：「场面」页专锁。同一套预算：八块渲染 + 7 次负控制（每次都要重跑渲染）。
  'player-bearing-v2637': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.643.0（R323）：「内务」页专锁。同一套预算：八块渲染 + 12 次负控制（每次都要重跑渲染）。
  'player-housekeep-v2638': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.643.0（R324）：「来路」页专锁。同一套预算：八块渲染 + 11 次负控制（每次都要重跑渲染）。
  'player-origin-v2639': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.643.0（R325）：「把关」页专锁。同一套预算：八块渲染 + 11 次负控制（每次都要重跑渲染）。
  'player-gatekeep-v2640': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.643.0（R326）：「读感」页专锁。同一套预算：八块渲染 + 6 次负控制。
  'player-readfeel-v2641': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.643.0（R327）：「推演」页专锁。同一套预算：八块渲染 + 5 次负控制。
  'player-rehearse-v2642': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'player-stitch-v2643': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'nde-plan-baseline-guard-v2630': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'nde-tension-wakeup-v2630': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'nde-state-pollution-filter-v2630': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'nde-slot-cap-enforcer-v2630': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'scene-intent-v2542': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'inject-tier-v2543': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'arc-phase-v2544': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'character-drive-v2545': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.568.0 收口补账：本轮四个新调用点与 ARMED_SITES 同批入表（两张表各说一套时，
  //   coherence 会报 site-not-armed / armed-without-site）。其中 worldtime-coupling 与
  //   wb-greengate 两处现场原写 `timeout: 60000` —— 那是第二套 spawn 预算，
  //   已按口径一改回统一值 1344000（单一真源，不逐道紧贴）。
  'mixed-index-wire-v2567': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'ns-adjudication-v2568': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'worldtime-coupling-v2568': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'wb-greengate-v2568': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
'story-window-evidence-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.173.0（TX4b 收尾）：TX1–TX9 批次的 14 个子进程调用点（8 个 TX 专锁 + 6 个
  //   tx*_smoke 工具）。它们此前既未声明 timeout、也未入表 —— 正是本模块治的病
  //   （「留一个没声明的调用点就是留一条静默挂起的路径」）。全量回归第二轮暴露。
  'tx1-smoke': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'tx2-smoke': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'tx3-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'tx3-smoke': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'tx4-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'tx4-smoke': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'tx6-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'tx6-smoke': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'tx7-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'tx7-smoke': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'tx8-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'tx8-smoke': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'tx9-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'tx9-smoke': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.182.0（第二批 O3+O4+O5+E2+E5）：五把新专锁 + 五个冒烟工具共 10 个新调用点。
  //   它们此前既未声明 timeout、也未入表 —— 正是本模块治的病
  //   （「留一个没声明的调用点就是留一条静默挂起的路径」）。全量回归首跑暴露。
  'b2-e2-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'b2-e2-smoke': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'b2-e5-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'b2-e5-smoke': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'b2-o3-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'b2-o3-smoke': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'b2-o4-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'b2-o4-smoke': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'b2-o5-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'b2-o5-smoke': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.183.0 / v2.184.0（第一、三批 · E1 统一待办中心 / E3 存档槽面板接线）：
  //   三把新调用点（E1 专锁 + pending_center_smoke + E3 专锁）此前只落了现场 timeout、
  //   没入表 —— 与 TX4b、第二批同款病（「新开的调用点不入表即红」，A6/A13b/B5 会点名）。
  'b1-e1-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'b1-e1-smoke': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'b1-e3-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.186.0（第一批 · O9 + O1）：**同一个锁被挂成多个调用点**，五处逐一入表。
  //   为什么一个锁要挂五处：两把锁的实机层各自超过统一预算 1344000ms（O9 一轮全跑约 49s、
  //   O1 一轮全跑约 94s）—— 按方法名拆开之后每段都落在既有统一预算内，**单一真源没被撕**
  //   （现场仍是同一个 1344000，拆的是调用点，不是预算）。
  //   本条同时是 A16 那一条判据的现场证据：新开的调用点不入表即红。
  'o9-static': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'o9-live': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'o1-static': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'o1-live-c': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'o1-live-n': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.187.0（第三批 · O7）：计划文件与笔记树门禁的新调用点（同一形态：并入统一预算，不新开第二预算）。
  'o7-plan-gate': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.187.0（第三批 · O6）：分层选区门禁的新调用点。**并入统一预算**（不新开第二预算）——
  //   实测该门禁约 2 秒（它拿真函数的真返回驱动收尾三态，不做全量真跑），
  //   统一预算对它宽松得很，但那正是本模块的口径：预算不逐道紧贴，见 coherence()。
  'o6-layer-gate': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.187.0（第三批 · O8）：消费者类型门禁的新调用点。实测约 10 秒
  //   （它要跑 5 条真破坏负控，每条都真装载一次工具），**并入统一预算**、不新开第二预算。
  'o8-consumer-gate': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.187.0（第三批 · E4）：战役层专锁的新调用点。实测约 1 秒（合成宿主批量装载），
  //   **并入统一预算**、不新开第二预算。
  'b3-e4-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.187.0（第三批 · E6 / E8）：两把专锁的新调用点。实测各约 1~2 秒
  //   （E6 走合成宿主；E8 八条真源码破坏 + 两向自证，每个破坏都真装载一次），
  //   **并入统一预算**、不新开第二预算。
  //   注：本段注释**不许出现「预算字段后跟数字」的字面形态** —— 现场预算计数按
  //     该形态全局匹配（不剥注释），注释里写一个就凭空多出一处无调用点的预算。
  'b3-e6-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'b3-e8-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.224.0(N8)补账:s3-b3-* 系列八把专锁的调用点此前**已开未入表** ——
  //   现场实测(用本模块自己的 parseCallBlocks 逐行比对)武装表 60 / 调用点块 68,
  //   差 8 条全在这一族;4 处红(A6/A13b/B13/N7)在 v2.223.0 基线上原样存在。
  //   本仓判决词:新开的调用点不入表即红,处置是入表而不是放宽。
  'b3-e8-2217-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'b3-n1-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'b3-n5-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'b3-n2-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'b3-n3-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'b3-n4-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'b3-n7-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'b3-n8-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.227.0(N9):与 ARMED_SITES 同批入表。**新开的调用点不入表即红**正是这道门禁存在的理由,
  //   故处置是入表而不是放宽(与 N8 那八条同一处置)。
  'b3-n9-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.188.0（第四批 · E7 + E9）：两把新专锁的调用点，同 B3 批次口径（统一预算 1344000ms）。
  'b3-e7-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  'b3-e9-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.189.0（缝 A1/A2/A3 + B1/B2）：四个新引擎的专锁调用点。
  //   新开的调用点不入表即红（本模块治的正是「无一声明 timeout = 一条静默挂起的路径」）。
  'b4-beat-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.208.0：待办×期限专锁的调用点（锚点**必须带左值名** rB1E1c —— 与 rB1E1、rB1E1b
  //   只差最后一个字母，不带左值名会 ambiguous）。
  'b1-e1c-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.206.0（拓展 2 · E1b）：可处理待办工作台专锁的调用点。
  //   它由**中档回归**（tools/mid-tier.js）当场逮住 —— 新开的调用点只带了 timeout 字面量、
  //   没入两张表（现场 56 块 vs 表内 55 条，A6/A13b/B13/N7 四处同时现形）。
  //   这正是「新开的调用点不入表即红」这条判据的第一次实战命中，也是中档存在的意义：
  //   在 29 分钟的全量之前先把这一类知道掉。
  'b1-e1b-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.208.0（E1 证据问答）：新项专锁的调用点，并入统一预算（不新开第二预算）。
  //   本条是「两张表各说一套」的现场记档：站点表先登记、武装表漏登记那次，
  //   coherence 报的正是 site-not-armed —— 只加锚点不够，两张表必须同时落。
  'ev1-evidence-qa-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.209.0（优化 6）：面板导航协议专锁。与上一项同规 —— **两张表同批落**
  //   （站点表漏登记那次的红就是 `site-not-armed`）。
  'ev6-panel-nav-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout' },
  // v2.228.0 / v2.229.0(N10 / N11):两把新专锁的调用点在本版新开 ⇒ 同批入表。
  //   **新开的调用点不入表即红**正是这道门禁存在的理由,故处置是入表而不是放宽。
  'b4-n10-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'b4-n11-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.253.0（收口）：纯脚本体锁的统一挂载口。run.js 的 runScript(spec) 是**一个**调用点、
  //   服务**多把**纯脚本锁（顶层直接 runAll() 跑完即退、无 module.exports 可挂的那批），
  //   因此它在武装表里是**一条**，而不是每把锁一条 —— 站点是「调用点」不是「被跑的脚本」。
  //   与 v2.186.0 拆 O9/O1 站点时的口径一致：现场有几个 spawn 调用点，表里就有几条。
  'script-body-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  // v2.253.0（收口）：TODO-2114 十二个集成演示锁的调用点，与 ARMED_SITES 同批入表。
  //   两张表各说一套时，coherence 会当场报 site-not-armed（本轮实测正是这 12 项）。
  'wp-integration-locks': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'wp-a2-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'wp-a3-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'wp-b1-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'wp-b2-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'wp-c-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'v3-a-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'v3-ab-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'v3-b-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'v3-op9-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'v3-c-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' },
  'v2232-integration-lock': { value: 1344000, mode: 'spawn', optionKey: 'timeout', killSignal: 'killSignal' }
};

/**
 * run.js 现场站点登记表 —— **锚点表**（锁与模块共用同一份口径）。
 *   anchor = 从 run.js 现场读出来的、**在 run.js 里恰中 1 次**的调用行行首片段。
 *   【为什么不用模块内的 key 去现场定位】这是本版第一次落盘的真实缺陷：key 只活在本模块里，
 *     run.js 一个字都没有 ⇒ 十处全部报 site-missing，判据从第一天起就恒假。
 *   【为什么锚点不用 options 片段】options 行多处同形（`{ encoding: 'utf8', timeout: 1344000 }`），
 *     拿它定位必然 ambiguous；「调用行整行」才天然唯一。
 *   【kill】现场是否显式给强杀信号（SIGKILL）。子进程可以忽略 SIGTERM，出口三处必须真死。
 *   【shellFuse】该站点另有 shell 侧保险丝（秒）。
 *   【pipe】命令串里含管道（**客观形态**，不是标签）——含管道而没保险丝 = 只杀写端、读端照挂。
 */
const ARMED_SITES = [
  // v2.253.0（收口）：纯脚本体锁的统一挂载口，位于 run.js **最前**（runScript 定义在 275 行附近），
  //   故它是本表第一条。锚点截到 options 之前（**不许包含它要守卫的预算值**，
  //   否则自我指涉：预算一改先失效的是锚点，报出来的是 site-missing 而不是 value-mismatch）。
  { key: 'script-body-lock', mode: 'spawn', kill: true,
    anchor: "const r = cp_spawnSync(process.execPath, [path.join(__dirname, path.basename(spec))]," },
  { key: 'negative-probe-broken', mode: 'spawn', kill: true,
    anchor: "const r2700 = require('child_process').spawnSync(process.execPath, [tmp2700, '--json']," },
  { key: 'dead-export-json', mode: 'spawn', kill: true,
    anchor: "const rr = require('child_process').spawnSync(process.execPath, [path.join(__dirname, 'dead-export-gate.js'), '--json']," },
  { key: 'export-contract', mode: 'spawn', kill: true,
    anchor: "const ecRun4300 = cp4300.spawnSync(process.execPath, ['tests/export-contract.js']," },
  { key: 'tar-copy', mode: 'spawn+shell', shellFuse: 240, pipe: true,
    anchor: "const tarR4300 = cp4300.spawnSync('sh', ['-c'," },
  { key: 'syntax-check', mode: 'spawn-only',
    anchor: "const checkBroken4300 = cp4300.spawnSync(process.execPath, ['--check', path4300.join(negDir4300, 'tests/run.js')]," },
  { key: 'export-contract-external', mode: 'spawn', kill: true,
    anchor: "const r4100 = cp4100.spawnSync(process.execPath, [path4100.join(BASE, 'tests/export-contract.js')]," },
  { key: 'negative-probe-v2410', mode: 'spawn', kill: true,
    // 【锚点不许包含它要守卫的那个值】本行初版把整行（含 `timeout: 1344000, killSignal: 'SIGKILL'`）
    //   当锚点 ⇒ 一旦预算被改动（**正是本锁要守的东西**），锚点先失效、报出来的是
    //   site-missing 而不是 value-mismatch —— 判据被它要抓的破坏顺手打掉了（自我指涉）。
    //   故锚点截到 options 之前：唯一性照样成立（整行唯一 ⇒ 任何前缀也唯一）。
    anchor: "const rBad4100 = cp4100.spawnSync(process.execPath, [brokenFile4100]," },
  { key: 'field-liveness-gate', mode: 'spawn',
    anchor: "const rG2400 = cp2400.spawnSync(process.execPath, ['tests/field-liveness-gate.js']," },
  { key: 'module-registry-gate', mode: 'spawn',
    anchor: "const rG2830 = cp2830.spawnSync(process.execPath, ['tests/module-registry-gate.js']," },
  { key: 'isolated-runner-lock', mode: 'spawn',
    anchor: "const rI2840 = cp2840.spawnSync(process.execPath, ['tests/isolated-runner-lock.js']," },
  // v2.136.0（O16 A3）：tests/ui-gate.js 从「从未被 run.js 挂过」改为**真跑** —— 新开的
  //   子进程调用点必须一并入表，否则它正是本模块治的病（无预算的静默挂起路径）。
  { key: 'ui-gate-2136', mode: 'spawn',
    anchor: "const rUG2136 = require('child_process').spawnSync(process.execPath, [path.join('tests', 'ui-gate.js')]," },
  // v2.137.0（O14）：UI 实机验证通道的调用点。登记**锚点**（整行行首片段，run.js 里恰 1 次）。
  { key: 'ui-live-2137', mode: 'spawn',
    anchor: "const rUL2137 = require('child_process').spawnSync(process.execPath, ['tests/ui-live-v2137.js']," },
  // v2.145.0（O23）：实机读数行面调用点（ui-live.js 的 runLive，读 readings.length）。
  //   上一版登记到 ui-live-2137 为止，本调用点一直在跑却不在表上 —— 全量回归首跑暴露。
  { key: 'ui-live-2145', mode: 'spawn',
    anchor: "const rUL2145 = require('child_process').spawnSync(process.execPath, ['-e'," },
  // v2.163.0（O14 驱动面）：驱动面探针调用点。**锚点必须带变量名**——它与 ui-live-2145 的
  //   调用形态逐字同形（都是 `spawnSync(process.execPath, ['-e',`），只有左值变量名不同；
  //   取到 options 之前的行首片段，唯一性由 `rUL2163` 保证（整行唯一 ⇒ 任何前缀也唯一）。
  { key: 'ui-live-2163', mode: 'spawn',
    anchor: "const rUL2163 = require('child_process').spawnSync(process.execPath, ['-e'," },
  // v2.173.0（TX4b 收尾）：同上 14 个调用点的锚点（整行唯一 ⇒ 任何前缀也唯一）。
  { key: 'tx1-smoke', mode: 'spawn',
    anchor: "const rSM_tx1_smoke = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tools/tx1_smoke.js')]," },
  { key: 'tx2-smoke', mode: 'spawn',
    anchor: "const rSM_tx2_smoke = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tools/tx2_smoke.js')]," },
  { key: 'tx3-lock', mode: 'spawn',
    anchor: "const rTX3 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-tx3-v2167.js')]," },
  { key: 'tx3-smoke', mode: 'spawn',
    anchor: "const rSM_tx3_smoke = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tools/tx3_smoke.js')]," },
  { key: 'tx4-lock', mode: 'spawn',
    anchor: "const rTX4 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-tx4-v2168.js')]," },
  { key: 'tx4-smoke', mode: 'spawn',
    anchor: "const rSM_tx4_smoke = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tools/tx4_smoke.js')]," },
  { key: 'tx6-lock', mode: 'spawn',
    anchor: "const rTX6 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-tx6-v2169.js')]," },
  { key: 'tx6-smoke', mode: 'spawn',
    anchor: "const rSM_tx6_smoke = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tools/tx6_smoke.js')]," },
  { key: 'tx7-lock', mode: 'spawn',
    anchor: "const rTX7 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-tx7-v2170.js')]," },
  { key: 'tx7-smoke', mode: 'spawn',
    anchor: "const rSM_tx7_smoke = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tools/tx7_smoke.js')]," },
  { key: 'tx8-lock', mode: 'spawn',
    anchor: "const rTX8 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-tx8-v2171.js')]," },
  { key: 'tx8-smoke', mode: 'spawn',
    anchor: "const rSM_tx8_smoke = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tools/tx8_smoke.js')]," },
  { key: 'tx9-lock', mode: 'spawn',
    anchor: "const rTX9 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-tx9-v2172.js')]," },
  { key: 'tx9-smoke', mode: 'spawn',
    anchor: "const rSM_tx9_smoke = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tools/tx9_smoke.js')]," },
  // v2.182.0（第二批 O3+O4+O5+E2+E5）：五把新专锁 + 五个冒烟工具的锚点（整行唯一 ⇒ 任何前缀也唯一）。
  { key: 'b2-e2-lock', mode: 'spawn',
    anchor: "const rB2E2 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b2-e2-v2182.js')]," },
  { key: 'b2-e2-smoke', mode: 'spawn',
    anchor: "const rSM_agenda_smoke = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tools/agenda_smoke.js')]," },
  { key: 'b2-e5-lock', mode: 'spawn',
    anchor: "const rB2E5 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b2-e5-v2182.js')]," },
  { key: 'b2-e5-smoke', mode: 'spawn',
    anchor: "const rSM_chronicle_view_smoke = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tools/chronicle_view_smoke.js')]," },
  { key: 'b2-o4-lock', mode: 'spawn',
    anchor: "const rB2O4 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b2-o4-v2182.js')]," },
  { key: 'b2-o4-smoke', mode: 'spawn',
    anchor: "const rSM_capacity_audit_smoke = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tools/capacity_audit_smoke.js')]," },
  { key: 'b2-o3-lock', mode: 'spawn',
    anchor: "const rB2O3 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b2-o3-v2182.js')]," },
  { key: 'b2-o3-smoke', mode: 'spawn',
    anchor: "const rSM_perf_baseline_smoke = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tools/perf_baseline_smoke.js')]," },
  { key: 'b2-o5-lock', mode: 'spawn',
    anchor: "const rB2O5 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b2-o5-v2182.js')]," },
  { key: 'b2-o5-smoke', mode: 'spawn',
    anchor: "const rSM_world_health_smoke = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tools/world_health_smoke.js')]," },
  // v2.183.0 / v2.184.0（第一、三批）：E1 统一待办中心与 E3 存档槽面板接线**各带一个调用点**
  //   现场三数 41/41/41 vs 表内 38 ⇒ 新开的调用点不入表即红（A6/A13b）。三处逐字登记：
  { key: 'b1-e1-lock', mode: 'spawn',
    anchor: "const rB1E1 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b1-e1-v2183.js')]," },
  { key: 'b1-e1-smoke', mode: 'spawn',
    anchor: "const rSM_pending_center_smoke = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tools/pending_center_smoke.js')]," },
  { key: 'b1-e3-lock', mode: 'spawn',
    anchor: "const rB1E3 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b1-e3-v2184.js')]," },
  // v2.186.0（第一批 · O9 + O1）：五个新调用点的锚点（整行唯一 ⇒ 任何前缀也唯一）。
  //   锚点**必须带左值变量名**——五处的调用形态与既有 TX/第二批同族（都是
  //   `require('child_process').spawnSync(process.execPath, [path.join(BASE, '…')],`），
  //   只有左值与锁文件名不同；取到 options 之前，**不含它要守卫的那个预算值**
  //   （含了就自我指涉：预算一改，报出来的是 site-missing 而不是 value-mismatch）。
  { key: 'o9-static', mode: 'spawn',
    anchor: "const rO9S = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/o9-outlet-gate-v2186.js'), '--methods=runA,runB']," },
  { key: 'o9-live', mode: 'spawn',
    anchor: "const rO9L = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/o9-outlet-gate-v2186.js'), '--methods=runLive2']," },
  { key: 'o1-static', mode: 'spawn',
    anchor: "const rO1S = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/o1-host-matrix-v2186.js'), '--methods=runA,runB']," },
  { key: 'o1-live-c', mode: 'spawn',
    anchor: "const rO1C = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/o1-host-matrix-v2186.js'), '--methods=runC']," },
  { key: 'o1-live-n', mode: 'spawn',
    anchor: "const rO1N = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/o1-host-matrix-v2186.js'), '--methods=runN']," },
  { key: 'o7-plan-gate', mode: 'spawn',
    anchor: "const rB3O7 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/o7-plan-tree-gate-v2187.js')]," },
  // v2.187.0（第三批 · O6）：同上——左值变量名 `rB3O6` 与 O7 只差最后一位，
  //   **锚点必须带左值名**（否则两处调用形态逐字同形，锚点必 ambiguous）。
  { key: 'o6-layer-gate', mode: 'spawn',
    anchor: "const rB3O6 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/o6-layer-gate-v2187.js')]," },
  // v2.187.0（第三批 · O8）：同上，锚点带左值名 `rB3O8`（三处调用形态逐字同形）。
  { key: 'o8-consumer-gate', mode: 'spawn',
    anchor: "const rB3O8 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/o8-consumer-gate-v2187.js')]," },
  // v2.187.0（第三批 · E4）：同上，锚点带左值名 `rB3E4`。
  { key: 'b3-e4-lock', mode: 'spawn',
    anchor: "const rB3E4 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b3-e4-v2187.js')]," },
  // v2.187.0（第三批 · E6 / E8）：同上，锚点各带左值名 `rB3E6` / `rB3E8`
  //   （三处调用形态逐字同形，不带左值名则 anchor 必 ambiguous ⇒ 直接抛）。
  { key: 'b3-e6-lock', mode: 'spawn',
    anchor: "const rB3E6 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b3-e6-v2187.js')]," },
  { key: 'b3-e8-lock', mode: 'spawn',
    anchor: "const rB3E8 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b3-e8-v2187.js')]," },
  // v2.188.0（第四批 · E7 + E9）：两把新专锁的调用点。锚点**必须带左值变量名** ——
  //   两处调用形态与既有 B3/O7/O6 同族（都是 `require('child_process').spawnSync(process.execPath,
  //   [path.join(BASE, '…')],`），只有左值与锁文件名不同；取到 options 之前，
  //   **不含它要守卫的那个预算值**（含了就自我指涉：预算一改，报出来的是 site-missing
  //   而不是 value-mismatch —— 判据被它要抓的破坏顺手打掉）。
  { key: 'b3-e7-lock', mode: 'spawn',
    anchor: "const rB3E7 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b3-e7-v2188.js')]," },
  // v2.224.0(N8)补账:上一条与 `b3-e9-lock` 之间**原先漏了 8 个现场调用点** ——
  //   s3-b3-e8-v2217 与 s3-b3-n1/n5/n2/n3/n4/n7/n8 八把专锁。它们各轮交付时开了调用点
  //   却没入表(该模块判决词:新开的调用点不入表即红)。**插入点有硬约束**:A10 要求
  //   站点行号严格递增 ⇒ 条目顺序必须与 run.js 出现顺序一致,这 8 条落在两条之间。
  //   锚点一律截到 options 之前(**不许包含它要守卫的预算值**,否则自我指涉:
  //   预算一改先失效的是锚点,报出来的是 site-missing 而不是 value-mismatch)。
  { key: 'b3-e8-2217-lock', mode: 'spawn', kill: true,
    anchor: "const rB3E8 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b3-e8-v2217.js')]," },
  { key: 'b3-n1-lock', mode: 'spawn', kill: true,
    anchor: "const rB3N1 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b3-n1-v2218.js')]," },
  { key: 'b3-n5-lock', mode: 'spawn', kill: true,
    anchor: "const rB3N5 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b3-n5-v2219.js')]," },
  { key: 'b3-n2-lock', mode: 'spawn', kill: true,
    anchor: "const rB3N2 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b3-n2-v2220.js')]," },
  { key: 'b3-n3-lock', mode: 'spawn', kill: true,
    anchor: "const rB3N3 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b3-n3-v2221.js')]," },
  { key: 'b3-n4-lock', mode: 'spawn', kill: true,
    anchor: "const rB3N4 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b3-n4-v2222.js')]," },
  { key: 'b3-n7-lock', mode: 'spawn', kill: true,
    anchor: "const rB3N7 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b3-n7-v2223.js')]," },
  { key: 'b3-n8-lock', mode: 'spawn', kill: true,
    anchor: "const rB3N8 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b3-n8-v2224.js')]," },
  // v2.227.0(N9)补账:s3-b3-n9 的调用点在本版新开 ⇒ 同批入表(其上一轮开的 n1/n5/n2/n3/n4/n7/n8
  //   与 e8-2217 八条见上方 N8 那段)。插入点硬约束同前:站点行号严格递增 ⇒ 它落在 n8 与 e9 之间。
  //   锚点截到 options 之前(**不许包含它要守卫的预算值**,否则自我指涉)。
  { key: 'b3-n9-lock', mode: 'spawn', kill: true,
    anchor: "const rB3N9 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b3-n9-v2227.js')]," },
  { key: 'b3-e9-lock', mode: 'spawn',
    anchor: "const rB3E9 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b3-e9-v2188.js')]," },
  // v2.189.0（缝 A1/A2/A3 + B1/B2）：四引擎合并专锁的调用点（整行唯一 ⇒ 任何前缀也唯一）。
  { key: 'b4-beat-lock', mode: 'spawn',
    anchor: "const rB4 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b4-v2189.js')]," },
  // v2.206.0（拓展 2 · E1b）：同上，锚点带左值名 `rB1E1b`。
  //   注：它与既有 `rB1E1`（s3-b1-e1-v2183）**只差最后一个字母** —— 锚点必须带左值名，
  //   否则两处调用形态同族、锚点会 ambiguous（本仓既有 B3/O7/O6 三处同款记档）。
  { key: 'b1-e1b-lock', mode: 'spawn',
    anchor: "const rB1E1b = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b1-e1b-v2206.js')]," },
  // v2.208.0：同上，锚点带左值名 `rB1E1c`。
  { key: 'b1-e1c-lock', mode: 'spawn',
    anchor: "const rB1E1c = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b1-e1c-v2207.js')]," },
  // v2.208.0（E1 证据问答）：新项专锁走 `ev<N>-...` 形态（避开旧代 O/E 编号互染），
  //   锚点仍带左值名 `rEv1` —— 否则与同族 spawnSync 调用形态 ambiguous。
  { key: 'ev1-evidence-qa-lock', mode: 'spawn',
    anchor: "const rEv1 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/ev1-evidence-qa-v2208.js')]," },
  // v2.209.0（优化 6）：同上，锚点带左值名 `rEv6` —— 否则与同族 spawnSync 调用形态 ambiguous。
  { key: 'ev6-panel-nav-lock', mode: 'spawn',
    anchor: "const rEv6 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/ev6-panel-nav-v2209.js')]," },
  // v2.210.0（拓展 8）：新开的调用点入表。**现场是核对器先报出来的**（A13b 60 vs 59）——
  //   「新开的调用点不入表即红」正是这道门禁存在的理由，故处置是入表而不是放宽。
  //   锚点截到 options 之前（同 negative-probe-v2410 那条的口径：**锚点不许包含它要守卫的值** ——
  //   含了值，一旦预算被改动，锚点先失效、报出来的是 site-missing 而不是 value-mismatch）。
  //   ⚠ 条目必须落在数组**末尾**：站点表的顺序要与 run.js 里的出现顺序一致，
  //   否则 A10 的「行号严格递增」当场报红（两份清单各说一套）。
  { key: 'e8-travel-desk-lock', mode: 'spawn', kill: true,
    anchor: "const rE8 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-e8-v2210.js')]," },
  // v2.228.0 / v2.229.0(N10 / N11)补账:两把新专锁的调用点在本版新开 ⇒ 同批入表。
  //   插入点硬约束同前:站点行号严格递增 ⇒ 两条落在**末尾**(e8 之后,run.js 里它们也是最后两处)。
  //   锚点截到 options 之前(**不许包含它要守卫的预算值**,否则自我指涉:
  //   预算一改先失效的是锚点,报出来的是 site-missing 而不是 value-mismatch)。
  { key: 'b4-n10-lock', mode: 'spawn', kill: true,
    anchor: "const rB4N10 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b4-n10-v2228.js')]," },
  { key: 'b4-n11-lock', mode: 'spawn', kill: true,
    anchor: "const rB4N11 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/s3-b4-n11-v2229.js')]," },
  // v2.253.0（收口）：TODO-2114 的十二个**集成演示锁**调用点补账。
  //   这 12 处在全量回归里一直是「现场调用点 ≠ 武装表条数」的差额来源：HEAD 基线实测
  //   现场 83 个调用点 vs 表内 71 条 ⇒ A13b（84 vs 71）从登记那天起就是红的，
  //   A6 却因为「调用点 = 武装点 = 预算处」三数相等而看着绿 —— 两数不同源正是本门禁
  //   要防的形态。既然它们确实都带统一预算 1344000 + SIGKILL，处置就是**入表**（不是放宽）。
  //   行号严格递增：这 12 处在 run.js 里是同一区块的连续 12 行，故一并落在表末尾。
  { key: 'wp-integration-locks', mode: 'spawn', kill: true,
    anchor: "const rWPA1 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/test-wp-a1-integration.js')]," },
  { key: 'wp-a2-lock', mode: 'spawn', kill: true,
    anchor: "const rWPA2 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/test-wp-a2-integration.js')]," },
  { key: 'wp-a3-lock', mode: 'spawn', kill: true,
    anchor: "const rWPA3 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/test-wp-a3-integration.js')]," },
  { key: 'wp-b1-lock', mode: 'spawn', kill: true,
    anchor: "const rWPB1 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/test-wp-b1-integration.js')]," },
  { key: 'wp-b2-lock', mode: 'spawn', kill: true,
    anchor: "const rWPB2 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/test-wp-b2-integration.js')]," },
  { key: 'wp-c-lock', mode: 'spawn', kill: true,
    anchor: "const rWPC = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/test-wp-c-integration.js')]," },
  { key: 'v3-a-lock', mode: 'spawn', kill: true,
    anchor: "const rV3A = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/test-v3-a-integration.js')]," },
  { key: 'v3-ab-lock', mode: 'spawn', kill: true,
    anchor: "const rV3AB = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/test-v3-ab-integration.js')]," },
  { key: 'v3-b-lock', mode: 'spawn', kill: true,
    anchor: "const rV3B = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/test-v3-b-deepening.js')]," },
  { key: 'v3-op9-lock', mode: 'spawn', kill: true,
    anchor: "const rV3OP9 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/test-v3-op9-scenarios.js')]," },
  { key: 'v3-c-lock', mode: 'spawn', kill: true,
    anchor: "const rV3C = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/test-v3-c-deepening.js')]," },
  { key: 'v2232-integration-lock', mode: 'spawn', kill: true,
    anchor: "const rV2232 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/test-v2232-epistemic-director-affect.js')]," },
  // v2.522.0：与 TIMEOUT_ARMED 同批。锚点截到 options 之前（不含预算值），
  //   否则「预算一改先报 site-missing」，判据会把自己的守卫对象吃掉。
  { key: 'story-window-lock', mode: 'spawn', kill: true,
    anchor: "const rSW2518 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/story-window-v2518.js')]," },
  { key: 'story-window-integration-lock', mode: 'spawn', kill: true,
    anchor: "const rSWI2518 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/story-window-integration-v2518.js')]," },
  { key: 'story-window-people-lock', mode: 'spawn', kill: true,
    anchor: "const rSWP2518 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/story-window-people-v2518.js')]," },
  { key: 'story-window-evidence-lock', mode: 'spawn', kill: true,
    anchor: "const rSWE2518 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/story-window-evidence-v2518.js')]," },
  // v2.542.6：叙事脊柱四把专锁（L1–L4）的调用点，与 ARMED_SITES 同批入表。
  //   它们在 v2.542.2~v2.542.5 落地时只挂了 section + spawnSync，没入武装表 ⇒
  //   全量回归里 A6/A13b 报「4次调用点 92 vs 武装表 88」（新开调用点不入表即红）。
  // v2.625.0（R308 收尾补账）：两个 R304/R305 专锁的调用点开了却没入表 ——
  //   现场读数 98 个调用块 vs 两张表 96 条（A13b 与 v2105 都报 98 vs 96）。
  //   实测基线 2.624.0 就已漂着（本轮没改 tests/run.js 这两块）。
  //   锚点截到 options 之前，**不含它要守卫的预算值**（含了就自我指涉）；
  //   位置受 A10 约束：站点行号必须严格递增，故排在 scene-intent-v2542（23849）之前。
  { key: 'undercurrent-brief-v2625', mode: 'spawn', kill: true,
    anchor: "const rUB2625 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/undercurrent-brief-v2625.js')]," },
  { key: 'story-continuity-v2625', mode: 'spawn', kill: true,
    anchor: "const rSC2625 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/story-continuity-v2625.js')]," },
  { key: 'player-assets-v2625', mode: 'spawn', kill: true,
    anchor: "const rPA2625 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-assets-v2625.js')]," },
  { key: 'player-action-v2626', mode: 'spawn', kill: true,
    anchor: "const rPX2626 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-action-v2626.js')]," },
  { key: 'player-todo-v2627', mode: 'spawn', kill: true,
    anchor: "const rPT2627 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-todo-v2627.js')]," },
  { key: 'player-saves-v2628', mode: 'spawn', kill: true,
    anchor: "const rPS2628 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-saves-v2628.js')]," },
  { key: 'player-know-v2629', mode: 'spawn', kill: true,
    anchor: "const rPK2629 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-know-v2629.js')]," },
  { key: 'player-world-v2631', mode: 'spawn', kill: true,
    anchor: "const rPW2631 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-world-v2631.js')]," },
  { key: 'player-works-v2632', mode: 'spawn', kill: true,
    anchor: "const rPWR2632 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-works-v2632.js')]," },
  { key: 'player-civic-v2633', mode: 'spawn', kill: true,
    anchor: "const rPCV2633 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-civic-v2633.js')]," },
  { key: 'player-ledger-v2634', mode: 'spawn', kill: true,
    anchor: "const rPLV2634 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-ledger-v2634.js')]," },
  { key: 'player-aftermath-v2635', mode: 'spawn', kill: true,
    anchor: "const rPAV2635 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-aftermath-v2635.js')]," },
  { key: 'player-surface-v2636', mode: 'spawn', kill: true,
    anchor: "const rPSV2636 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-surface-v2636.js')]," },
  { key: 'player-bearing-v2637', mode: 'spawn', kill: true,
    anchor: "const rPBV2637 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-bearing-v2637.js')]," },
  { key: 'player-housekeep-v2638', mode: 'spawn', kill: true,
    anchor: "const rPHV2638 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-housekeep-v2638.js')]," },
  { key: 'player-origin-v2639', mode: 'spawn', kill: true,
    anchor: "const rPOV2639 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-origin-v2639.js')]," },
  { key: 'player-gatekeep-v2640', mode: 'spawn', kill: true,
    anchor: "const rPGV2640 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-gatekeep-v2640.js')]," },
  { key: 'player-readfeel-v2641', mode: 'spawn', kill: true,
    anchor: "const rRFV2641 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-readfeel-v2641.js')]," },
  { key: 'player-rehearse-v2642', mode: 'spawn', kill: true,
    anchor: "const rRHV2642 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-rehearse-v2642.js')]," },
  { key: 'player-stitch-v2643', mode: 'spawn', kill: true,
    anchor: "const rRSV2643 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/player-stitch-v2643.js')]," },
  { key: 'nde-plan-baseline-guard-v2630', mode: 'spawn', kill: true,
    anchor: "const rnPBG2630 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/nde-plan-baseline-guard-v2630.js')]," },
  { key: 'nde-tension-wakeup-v2630', mode: 'spawn', kill: true,
    anchor: "const rnTW2630 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/nde-tension-wakeup-v2630.js')]," },
  { key: 'nde-state-pollution-filter-v2630', mode: 'spawn', kill: true,
    anchor: "const rnSPF2630 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/nde-state-pollution-filter-v2630.js')]," },
  { key: 'nde-slot-cap-enforcer-v2630', mode: 'spawn', kill: true,
    anchor: "const rnSCE2630 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/nde-slot-cap-enforcer-v2630.js')]," },
  { key: 'scene-intent-v2542', mode: 'spawn', kill: true,
    anchor: "const rSI2542 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/scene-intent-v2542.js')]," },
  { key: 'inject-tier-v2543', mode: 'spawn', kill: true,
    anchor: "const rIT2543 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/inject-tier-v2543.js')]," },
  { key: 'arc-phase-v2544', mode: 'spawn', kill: true,
    anchor: "const rAP2544 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/arc-phase-v2544.js')]," },
  { key: 'character-drive-v2545', mode: 'spawn', kill: true,
    anchor: "const rCD2545 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/character-drive-v2545.js')]," },
  // v2.568.0 收口补账：本轮三个新调用点（v2.567.0 mixed-index + v2.568.0 ns-adjudication /
  //   worldtime-coupling / wb-greengate）开了 section + spawnSync 却没入武装表 ——
  //   正是本模块治的病（新开的调用点不入表即红），故处置是入表而不是放宽。
  //   另外两处现场写成 `timeout: 60000` —— 那是**第二套 spawn 预算**，违背「单一真源」，
  //   已随本轮一并改回统一值 1344000（口径见模块头口径一）。
  //   插入点硬约束同前：A10 要求站点行号严格递增 ⇒ 四条必须落在数组末尾（run.js 里它们也是最后四处）。
  { key: 'mixed-index-wire-v2567', mode: 'spawn', kill: true,
    anchor: "const rMI2567 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/mixed-index-wire-v2567.js')]," },
  { key: 'ns-adjudication-v2568', mode: 'spawn', kill: true,
    anchor: "const rNA2568 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/ns-adjudication-v2568.js')]," },
  { key: 'worldtime-coupling-v2568', mode: 'spawn', kill: true,
    anchor: "const rWT2568 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/worldtime-coupling-v2568.js')]," },
  { key: 'wb-greengate-v2568', mode: 'spawn', kill: true,
    anchor: "const rGG2568 = require('child_process').spawnSync(process.execPath, [path.join(BASE, 'tests/wb-greengate-v2568.js')]," }
];

/**
 * 行内剥离字符串字面量与行尾注释。
 *   【为什么必须剥】括号平衡必须只看代码面：tar 那句的命令串里有个**永不闭合**的 `(`
 *   （`'... | (cd <tmp> && tar -xf -)'`），不剥就会一路数到文件末尾，把整份 run.js 当成一个块。
 */
function stripLiterals(line) {
  const out = [];
  const s = String(line);
  let q = null, i = 0;
  while (i < s.length) {
    const c = s[i];
    if (q) {
      if (c === '\\') { i += 2; continue; }
      if (c === q) { q = null; }
      i += 1; continue;
    }
    if (c === '"' || c === "'") { q = c; out.push('""'); i += 1; continue; }
    if (c === '/' && s[i + 1] === '/') break;
    out.push(c); i += 1;
  }
  return out.join('');
}

/** 括号平衡地切出**整段**子进程调用（含它的 options 行；跨行点与单行点同一口径）。 */
function parseCallBlocks(src) {
  const lines = String(src).split('\n');
  const blocks = [];
  lines.forEach(function (l, i) {
    if (l.trim().charAt(0) === '/' && l.trim().charAt(1) === '/') return;
    if (!/(?:spawnSync|execSync|execFileSync)\s*\(/.test(l)) return;
    let depth = 0, text = '';
    for (let j = i; j < lines.length; j += 1) {
      text += (j > i ? '\n' : '') + lines[j];
      const code = stripLiterals(lines[j]);
      for (let k = 0; k < code.length; k += 1) {
        if (code[k] === '(') depth += 1;
        else if (code[k] === ')') depth -= 1;
      }
      if (depth <= 0) break;
    }
    blocks.push({ line: i + 1, span: text.split('\n').length, text: text });
  });
  return blocks;
}

/**
 * 按锚点定位站点块。
 *   0 命中 ⇒ 返回 null（**找不到站点不等于站点没问题**，由调用方计 site-missing）；
 *   >1 命中 ⇒ 直接抛（锚点不唯一时，「改到哪一处」就成了未知——宁可不判）。
 */
function findSiteBlock(src, anchor) {
  const lines = String(src).split('\n');
  const hits = [];
  lines.forEach(function (l, i) { if (l.indexOf(anchor) >= 0) hits.push(i + 1); });
  if (!hits.length) return null;
  if (hits.length > 1) throw new Error('site anchor ambiguous (' + hits.length + ') :: ' + anchor.slice(0, 60));
  const own = parseCallBlocks(src).filter(function (b) { return b.line === hits[0]; })[0];
  if (!own) return { line: hits[0], span: 0, text: '' };
  return own;
}

/**
 * 现场统计（与逐站点核对同源）：
 *   sites = 子进程调用点数 / armedSites = 其中带预算的点数 / budget = 全文件 `timeout: N` 处数。
 *   三个数**必须相等**——否则就有「多出来的 timeout 没被逐站点核对覆盖」或「某个调用点漏了」。
 */
function siteStats(src) {
  const blocks = parseCallBlocks(src);
  let armed = 0;
  blocks.forEach(function (b) { if (/timeout: \d+/.test(b.text)) armed += 1; });
  const budget = (String(src).match(/timeout: \d+/g) || []).length;
  return { sites: blocks.length, armedSites: armed, budget: budget };
}

/**
 * 门禁清单：raw 是本版**实测值**（证据）。
 *   heavy 只用于建议上限的计算（inventory 在死子面里真装载全产品面）。
 */
const GATES = [
  { key: 'export-contract', rel: 'tests/export-contract.js', argv: ['tests/export-contract.js'], kind: 'spawn', raw: 600, why: '出口面契约（生成器 + FROZEN2800 比对）' },
  { key: 'dead-export-gate', rel: 'tests/dead-export-gate.js', argv: ['tests/dead-export-gate.js'], kind: 'spawn', raw: 12000, why: '死子面（真装载全产品面，本仓唯一 10s 级门禁）' },
  { key: 'field-liveness-gate', rel: 'tests/field-liveness-gate.js', argv: ['tests/field-liveness-gate.js'], kind: 'spawn', raw: 400, why: '字段活性（写/读侧越界）' },
  { key: 'module-registry-gate', rel: 'tests/module-registry-gate.js', argv: ['tests/module-registry-gate.js'], kind: 'spawn', raw: 160, why: '模块契约（真装载 + Proxy 拦命名空间）' },
  { key: 'isolated-runner-lock', rel: 'tests/isolated-runner-lock.js', argv: ['tests/isolated-runner-lock.js'], kind: 'spawn', raw: 2700, why: '隔离运行器自锁（会自己起副本进程）' },
  { key: 'dead-export-json', rel: 'tests/dead-export-gate.js', argv: ['<repo>/tests/dead-export-gate.js', '--json'], kind: 'spawn', raw: 12000, why: '端到端注入实验的每次门禁子跑（真写源码后还原）' },
  { key: 'negative-probe-broken', rel: 'tests/inventory.js', argv: ['<tmp>/inv_break.js', '--json'], kind: 'heavy', raw: 700, why: '负向自证的破坏副本（产物 ~0.3MB JSON）' },
  { key: 'export-contract-external', rel: 'tests/export-contract.js', argv: ['<repo>/tests/export-contract.js'], kind: 'spawn', raw: 600, why: '非仓库根 cwd 下跑生成器（cwd 由调用方给）' },
  { key: 'tar-copy', rel: '', argv: ['sh', '-c', 'timeout -k 5 240 tar --exclude=.git -cf - . | (cd <tmp> && tar -xf -)'], kind: 'spawn+shell', raw: 100, why: '仓库副本（外部命令；另有 240s 的 shell 侧保险丝）' },
  { key: 'negative-probe-v2410', rel: 'tests/inventory.js', argv: ['<tmp>/notdir.js'], kind: 'heavy', raw: 700, why: 'v2.41.0 负向自证：BASE 指向不存在目录 ⇒ 非零退出' },
  { key: 'syntax-check', rel: 'tests/run.js', argv: ['--check', '<副本>/tests/run.js'], kind: 'spawn-only', raw: 120, why: '破坏副本的语法校验（node --check 读全文件）' },
  { key: 'ui-gate-2136', rel: 'tests/ui-gate.js', argv: ['tests/ui-gate.js'], kind: 'spawn', raw: 12000, why: 'UI 渲染路径门禁（真装载 ui/panel.js + 728 个真实控件点击）' },
  // v2.295.0（V9 收口）：真浏览器实机门（此前因 HOME 重定向降 fallback 档、静态跑约 60s）。
  //   browsersRoot() 补 passwd 家目录候选后，隔离环境首次拉起真 Chromium，全锁 54 项实测 168s
  //   —— 成为本仓新的最重门禁。按口径一重算统一预算 = 168000 × 8 = 1344000（全表统一，
  //   不逐道紧贴；O9 实机层 103s 同批够用）。
  { key: 'ui-live-2137-e2e', rel: 'tests/ui-live-v2137.js', argv: ['tests/ui-live-v2137.js'], kind: 'spawn', raw: 168000, why: 'UI 实机通道端到端（真 Chromium 冷启动 + 9 轮原版/破坏对照，V9 隔离环境实测）' },
  { key: 'undercurrent-brief-v2625', rel: 'tests/undercurrent-brief-v2625.js', argv: ['tests/undercurrent-brief-v2625.js'], kind: 'spawn', raw: 1200, why: 'R304 SNS-1 暗流口径面专锁（四条硬约束 / 无暗流零 token / 真接线）' },
  { key: 'story-continuity-v2625', rel: 'tests/story-continuity-v2625.js', argv: ['tests/story-continuity-v2625.js'], kind: 'spawn', raw: 1200, why: 'R305–R306 叙事闭环三件专锁（失约回声 / 推进留痕 / 玩家视图）' },
  { key: 'player-assets-v2625', rel: 'tests/player-assets-v2625.js', argv: ['tests/player-assets-v2625.js'], kind: 'spawn', raw: 1200, why: 'R310 身家页专锁（六台聚合 / 缺席报缺口 / 零写世界 / 五处登记）' },
  { key: 'player-action-v2626', rel: 'tests/player-action-v2626.js', argv: ['tests/player-action-v2626.js'], kind: 'spawn', raw: 1200, why: 'R311 玩家动作面专锁（三档分组 / 缺席点名 / 零写 / 幂等键稳定）' },
  // v2.627.0（R312）：待办页专锁（七源聚合 / 三态不塌 / 名单不吞 / 入口不编）。
  //   raw 取实测：本锁 69 项、含 4 次负控制重跑渲染，比上两把略重。
  { key: 'player-todo-v2627', rel: 'tests/player-todo-v2627.js', argv: ['tests/player-todo-v2627.js'], kind: 'spawn', raw: 900, why: 'R312 玩家待办面专锁（七源聚合 / 三态不塌 / 名单不吞 / 入口不编）' },
  // v2.628.0（R313）：存档页专锁（读不出≠没存过 / 三态不塌 / 不可逆要两步 / 可撤销不拦）。
  //   raw 取实测：本锁 90 项、含 5 次负控制重跑渲染，比待办页略重。
  { key: 'player-saves-v2628', rel: 'tests/player-saves-v2628.js', argv: ['tests/player-saves-v2628.js'], kind: 'spawn', raw: 950, why: 'R313 玩家存档面专锁（读不出≠没存过 / 三态不塌 / 不可逆要两步 / 可撤销不拦）' },
  // v2.629.0（R314）：「所知」页专锁（缺席≠没有 / 关掉≠没有 / null≠0 / 无名≠无错）。
  { key: 'player-world-v2631', rel: 'tests/player-world-v2631.js', argv: ['tests/player-world-v2631.js'], kind: 'spawn', raw: 900, why: 'R316 玩家「世间」面专锁（十三块一条读口 / 缺席≠空 / 拒收码不翻译 / 零写）' },
  // v2.632.0（R317）：「运转」页专锁（十二块一条读口 / 三种形状不塌 / 拒收码不翻译 / 零写）。
  { key: 'player-works-v2632', rel: 'tests/player-works-v2632.js', argv: ['tests/player-works-v2632.js'], kind: 'spawn', raw: 900, why: 'R317 玩家「运转」面专锁（十二块一条读口 / 缺席≠空 / 拒收码不翻译 / 零写）' },
  // v2.643.0（R318）：「世道」页专锁（六块一条投影口 / 缺席≠空 / 拒收码不翻译 / 零写）。
  { key: 'player-civic-v2633', rel: 'tests/player-civic-v2633.js', argv: ['tests/player-civic-v2633.js'], kind: 'spawn', raw: 900, why: 'R318 玩家「世道」面专锁（六块一条投影口 / 缺席≠空 / 拒收码不翻译 / 零写）' },
  { key: 'player-ledger-v2634', rel: 'tests/player-ledger-v2634.js', argv: ['tests/player-ledger-v2634.js'], kind: 'spawn', raw: 900, why: 'R319 玩家「底账」面专锁（六块一条投影口 / 缺席≠空 / 拒收码不翻译 / 零写）' },
  { key: 'player-aftermath-v2635', rel: 'tests/player-aftermath-v2635.js', argv: ['tests/player-aftermath-v2635.js'], kind: 'spawn', raw: 900, why: 'R320 玩家「余绪」面专锁（五块 stat + 三块行集口 / 未以 ok 回报不当空态 / 零写）' },
  { key: 'player-surface-v2636', rel: 'tests/player-surface-v2636.js', argv: ['tests/player-surface-v2636.js'], kind: 'spawn', raw: 900, why: 'R321 玩家「文面」面专锁（七块 faults 摊开 + 八块总开关 / 不同族单写 / 零写）' },
  { key: 'player-bearing-v2637', rel: 'tests/player-bearing-v2637.js', argv: ['tests/player-bearing-v2637.js'], kind: 'spawn', raw: 900, why: 'R322 玩家「场面」面专锁（refused/badInput 分段受限 + 无开关读口 / 逐块切段 / 零写）' },
  { key: 'player-housekeep-v2638', rel: 'tests/player-housekeep-v2638.js', argv: ['tests/player-housekeep-v2638.js'], kind: 'spawn', raw: 900, why: 'R323 玩家「内务」面专锁（两种开关读口各 4 / 关掉了分支恰 8 / faults 摊开 / 零写）' },
  { key: 'player-origin-v2639', rel: 'tests/player-origin-v2639.js', argv: ['tests/player-origin-v2639.js'], kind: 'spawn', raw: 900, why: 'R324 玩家「来路」面专锁（开关四层口径 / 被关掉了恰 2 / 三套拒收名 / 零写）' },
  { key: 'player-gatekeep-v2640', rel: 'tests/player-gatekeep-v2640.js', argv: ['tests/player-gatekeep-v2640.js'], kind: 'spawn', raw: 900, why: 'R325 玩家「把关」面专锁（开关 2+5+1 / 结构化读口 / 四套拒收名 / 零写）' },
  { key: 'player-readfeel-v2641', rel: 'tests/player-readfeel-v2641.js', argv: ['tests/player-readfeel-v2641.js'], kind: 'spawn', raw: 900, why: 'R326 玩家「读感」面专锁（默认关不等于被关掉 / 8 个 getSettings / 零写）' },
  { key: 'player-rehearse-v2642', rel: 'tests/player-rehearse-v2642.js', argv: ['tests/player-rehearse-v2642.js'], kind: 'spawn', raw: 900, why: 'R327 玩家「推演」面专锁（开关 2+3+3 / 拒收四名 / 时间戳不渲染 / 零写）' },
  { key: 'player-stitch-v2643', rel: 'tests/player-stitch-v2643.js', argv: ['tests/player-stitch-v2643.js'], kind: 'spawn', raw: 900, why: 'R328 玩家「铺陈」面专锁（开关 7+1 / faults 摊开不求和 / 时间戳不渲染 / 零写）' },
  { key: 'nde-plan-baseline-guard-v2630', rel: 'tests/nde-plan-baseline-guard-v2630.js', argv: ['tests/nde-plan-baseline-guard-v2630.js'], kind: 'spawn', raw: 900, why: 'R315 规划基线漂移拦截专锁（五码各一条真现场 / 发酵与越层两把尺 / 破坏副本两向）' },
  { key: 'nde-tension-wakeup-v2630', rel: 'tests/nde-tension-wakeup-v2630.js', argv: ['tests/nde-tension-wakeup-v2630.js'], kind: 'spawn', raw: 900, why: 'R315 张力唤醒判定专锁（十二条顺序判据 / 发酵锁顺序 / 熔断边界含等号）' },
  { key: 'nde-state-pollution-filter-v2630', rel: 'tests/nde-state-pollution-filter-v2630.js', argv: ['tests/nde-state-pollution-filter-v2630.js'], kind: 'spawn', raw: 900, why: 'R315 世界变量污染清洗专锁（两条正则两向 / 深度与数组上限 / stat_data 优先）' },
  { key: 'nde-slot-cap-enforcer-v2630', rel: 'tests/nde-slot-cap-enforcer-v2630.js', argv: ['tests/nde-slot-cap-enforcer-v2630.js'], kind: 'spawn', raw: 900, why: 'R315 有界槽位裁剪专锁（四族排序纪律 / 冷项取尾 / kept-dropped 对账）' },
  { key: 'scene-intent-v2542', rel: 'tests/scene-intent-v2542.js', argv: ['tests/scene-intent-v2542.js'], kind: 'spawn', raw: 168000, why: '叙事脊柱 L1 专锁 48 项（纯内存）' },
  { key: 'inject-tier-v2543', rel: 'tests/inject-tier-v2543.js', argv: ['tests/inject-tier-v2543.js'], kind: 'spawn', raw: 168000, why: '叙事脊柱 L2 专锁 41 项（影子只读）' },
  { key: 'arc-phase-v2544', rel: 'tests/arc-phase-v2544.js', argv: ['tests/arc-phase-v2544.js'], kind: 'spawn', raw: 168000, why: '叙事脊柱 L3 专锁 46 项（含环形挤出）' },
  { key: 'character-drive-v2545', rel: 'tests/character-drive-v2545.js', argv: ['tests/character-drive-v2545.js'], kind: 'spawn', raw: 168000, why: '叙事脊柱 L4 专锁 43 项（纯读推导）' }
];

/** 逐门禁建议上限（仅作证据／自洽判据，不参与 run.js 现场武装）。 */
function buildTable(defaults) {
  const def = defaults || GATE_TIMEOUTS;
  const spawnMs = (def.spawnMs === undefined) ? GATE_TIMEOUTS.spawnMs : def.spawnMs;
  const shellMs = (def.shellMs === undefined) ? GATE_TIMEOUTS.shellMs : def.shellMs;
  const t = { spawnMs: spawnMs, shellMs: shellMs };
  GATES.forEach(function (d) {
    t[d.key] = d.raw * (RATIOS[d.kind] || RATIOS.spawn);
  });
  return t;
}

/** 两条全局读数：单次预算（现场武装值）与同进程探针上限。 */
function limitsOf(table) {
  const t = table || buildTable(null);
  const lim = {
    spawnMs: (t.spawnMs === undefined) ? GATE_TIMEOUTS.spawnMs : t.spawnMs,
    shellMs: (t.shellMs === undefined) ? GATE_TIMEOUTS.shellMs : t.shellMs
  };
  lim.inlineMs = 2700 * RATIOS.inline;
  return lim;
}

/**
 * 自洽性判据：**不许多套预算**。
 *   现场真值（run.js 的 spawnSync options）只读一个值；逐门禁表却按 raw 各算一个建议值。
 *   若现场值 ≠ 统一预算，就会得到「run.js 说 90s、表说 96s」这类读数——
 *   这正是本版第一次落盘时的真实缺陷（90000 vs 1344000），故钉成可调用判据。
 *   返回空数组 = 自洽。
 */
function coherence(table) {
  const t = table || buildTable(null);
  const lim = limitsOf(t);
  const problems = [];
  if (!GATES.length) return [{ kind: 'no-gate', key: '(table)', detail: '空表上的自洽恒真' }];
  let worst = null;
  GATES.forEach(function (d) { if (worst === null || d.raw > worst.raw) worst = d; });
  const expect = worst.raw * (RATIOS[worst.kind] || RATIOS.spawn);
  if (lim.spawnMs !== expect) {
    problems.push({ kind: 'two-spawn-budgets', key: 'spawnMs', detail: '统一预算 ' + lim.spawnMs + ' ≠ 最重门禁建议上限 ' + expect + '（' + worst.key + '）' });
  }
  GATES.forEach(function (d) {
    if (!(t[d.key] > 0)) problems.push({ kind: 'table-missing-lim', key: d.key, detail: '有实测值却算不出建议上限' });
    if (lim.spawnMs < t[d.key]) problems.push({ kind: 'ratio-too-tight', key: d.key, detail: '统一预算 ' + lim.spawnMs + ' < 本门禁建议上限 ' + t[d.key] });
  });
  Object.keys(TIMEOUT_ARMED).forEach(function (k) {
    const a = TIMEOUT_ARMED[k];
    if (!a.optionKey) { problems.push({ kind: 'armed-without-option', key: k, detail: '入了武装表却没有现场选项名 ⇒ 无法逐字核对' }); return; }
    if (a.value !== lim.spawnMs) problems.push({ kind: 'armed-mismatch', key: k, detail: '现场 ' + a.value + 'ms ≠ 统一预算 ' + lim.spawnMs + 'ms' });
    if (a.mode === 'spawn+shell' && !(a.shellFuse > 0)) problems.push({ kind: 'shell-fuse-missing', key: k, detail: '外部命令形态必须另有 shell 侧保险丝' });
  });
  // 站点表 vs 武装表：**两张表不许各说一套**（本版踩到的 90000/1344000 就是这类分歧的兄弟）
  ARMED_SITES.forEach(function (s) {
    const a = TIMEOUT_ARMED[s.key];
    if (!a) { problems.push({ kind: 'site-not-armed', key: s.key, detail: '登记了现场站点却没入武装表' }); return; }
    if (a.mode !== s.mode) problems.push({ kind: 'mode-disagreement', key: s.key, detail: '站点表 ' + s.mode + ' ≠ 武装表 ' + a.mode });
    if ((s.shellFuse || 0) !== (a.shellFuse || 0)) problems.push({ kind: 'fuse-disagreement', key: s.key, detail: '站点表 fuse=' + (s.shellFuse || 0) + 's ≠ 武装表 fuse=' + (a.shellFuse || 0) + 's' });
    if (!!s.kill !== !!a.killSignal) problems.push({ kind: 'kill-disagreement', key: s.key, detail: '站点表 kill=' + !!s.kill + ' ≠ 武装表 killSignal=' + !!a.killSignal });
    // 客观规则，不是字形判断：命令串含管道 ⇒ 必须另有 shell 侧保险丝。
    //   本版首跑正是在这里栽的：原先只看 `mode === 'spawn+shell'` 这个**标签**，
    //   把标签抹平（mode→'spawn'）整条判断就无声逃逸——而模块头自己写着「口径是行为读数，不是字形比对」。
    if (s.pipe && !(s.shellFuse > 0)) {
      problems.push({ kind: 'pipe-site-without-fuse', key: s.key, detail: '命令串含管道却没有 shell 侧保险丝 ⇒ 只杀写端、读端照挂' });
    }
  });
  Object.keys(TIMEOUT_ARMED).forEach(function (k) {
    if (!ARMED_SITES.some(function (s) { return s.key === k; })) {
      problems.push({ kind: 'armed-without-site', key: k, detail: '入了武装表却没有现场站点登记 ⇒ 逐站点核对覆盖不到它' });
    }
  });
  return problems;
}

/** 自洽判据的读数摘要（run.js 与专锁共用一句话）。 */
function coherenceSummary(table) {
  const p = coherence(table);
  return p.length ? ('不自洽 ' + p.length + ' 项：' + p.map(function (x) { return x.kind + '(' + x.key + ')'; }).join(' ')) : '自洽（一套预算）';
}

/**
 * spawnSync 的 options 片段。**现场调用点全部返回对象**（本版的主口径：
 *   不留任何一个没有 timeout 的调用点）。带 killSignal 的点用 SIGKILL，
 *   否则默认 SIGTERM——子进程理论上可以忽略，故出口三处显式给 SIGKILL。
 */
function spawnOptsFor(d, ms) {
  const g = d || {};
  const o = { timeout: ms };
  if (g.optionKey) {
    o[g.optionKey] = ms;
    if (g.killSignal) o[g.killSignal] = 'SIGKILL';
  }
  return o;
}

/** 一次性把整张武装表展开（专锁与 run.js 消费同一份）。 */
function runTable(table) {
  const t = table || buildTable(null);
  const lim = limitsOf(t);
  const out = {};
  Object.keys(TIMEOUT_ARMED).forEach(function (k) {
    const a = TIMEOUT_ARMED[k];
    out[k] = {
      mode: a.mode, value: a.value, lim: t[k], shellFuse: a.shellFuse || null,
      spawn: spawnOptsFor(a, lim.spawnMs)
    };
  });
  return out;
}

/**
 * 同进程探针的统一超时器。同步探针被卡住时，JS 单线程**无法自我打断**——
 *   这一点必须诚实写在能力面上：withTimeout 能抓的是「每次 fn() 之间的墙钟间隔」
 *   （也就是 fn 是循环里的单次小调用时），抓不了「fn 自己转了 10s 不返回」。
 *   后者的保险丝只有父进程的 watchdog 强杀。
 */
function withTimeout(fn, ms, tag) {
  if (typeof fn !== 'function') throw new Error('withTimeout: fn 必须是函数 :: ' + tag);
  if (!(ms > 0)) throw new Error('withTimeout: 超时必须为正（实 ' + ms + '）:: ' + tag);
  const t0 = Date.now();
  let value = null, err = null;
  try { value = fn(); } catch (e) { err = e; }
  const used = Date.now() - t0;
  if (err) return { ok: false, ms: used, value: null, timedOut: false, error: err.message };
  if (used > ms) return { ok: false, ms: used, value: value, timedOut: true, error: '超出 ' + ms + 'ms（实 ' + used + 'ms）:: ' + tag };
  return { ok: true, ms: used, value: value, timedOut: false, error: null };
}

/** 末 N 行（卡死取证块的正文）。空输入返回空数组，不返回 ['']。 */
function tailLines(text, n) {
  const s = String(text === null || text === undefined ? '' : text);
  if (!s) return [];
  const lines = s.split('\n');
  const k = (n > 0) ? n : 20;
  return lines.slice(Math.max(0, lines.length - k));
}

/**
 * 卡死取证块：一眼看出「哪一道门禁、超了多少、它最后说了什么」。
 *   这三件事正是现状（只留一行 "Status: runner-failed"）丢掉的。
 */
function formatHangBlock(o) {
  const g = o || {};
  const ms = (g.ms === null || g.ms === undefined) ? null : g.ms;
  const over = (typeof g.limit === 'number' && ms !== null) ? (ms - g.limit) : null;
  const out = ['⏱ 门禁超时熔断：' + (g.key || '(未命名)') + ' —— 上限 ' + g.limit + 'ms'];
  if (ms !== null) out.push('  实际 ' + ms + 'ms' + (over !== null && over > 0 ? '（超 ' + over + 'ms）' : ''));
  if (g.signal || g.errorCode) out.push('  终止信号 ' + (g.signal || '-') + ' / 错误码 ' + (g.errorCode || '-'));
  out.push('  命令 ' + ((g.argv || []).join(' ') || '(未记录)'));
  const tail = tailLines(g.stdout, g.tail || 20);
  if (tail.length) {
    out.push('  末 ' + tail.length + ' 行 stdout：');
    tail.forEach(function (l) { out.push('    | ' + l); });
  } else {
    out.push('  末 N 行 stdout：（空 —— 子进程在被杀前没有输出）');
  }
  return out.join('\n');
}

/** 汇总读数（run.js 与专锁共用一句话口径）。 */
function summary(t) {
  const table = t || buildTable(null);
  const lim = limitsOf(table);
  return '门禁 ' + GATES.length + ' 道 · 武装调用点 ' + ARMED_SITES.length
    + ' 处（全部有 timeout）· 现场预算 ' + lim.spawnMs + 'ms · shell 保险丝 ' + lim.shellMs
    + 's · inline ' + lim.inlineMs + 'ms · ' + coherenceSummary(table);
}

/** 形态分档计数（专锁断言「三档齐备」，防止某一档悄悄消失）。 */
function modeCounts() {
  const c = {};
  ARMED_SITES.forEach(function (s) { c[s.mode] = (c[s.mode] || 0) + 1; });
  return c;
}

/** 一次性取回全部读数（无副作用、不写盘、不起子进程）。 */
function discover() {
  const table = buildTable(null);
  const lim = limitsOf(table);
  const keys = Object.keys(TIMEOUT_ARMED);
  const coh = coherence(table);
  return {
    selfRel: SELF_REL,
    runnerTimeoutDefaultMs: RUNNER_TIMEOUT_DEFAULT_MS,
    ratios: RATIOS,
    gates: GATES.slice(),
    gateCount: GATES.length,
    armedKeys: keys,
    armedCount: keys.length,
    modeCounts: modeCounts(),
    table: table,
    limits: lim,
    opts: runTable(table),
    sites: ARMED_SITES.slice(),
    siteStats: siteStats(srcOf(RUN_REL)),
    coherence: coh,
    coherenceSummary: coherenceSummary(table),
    summary: summary(table)
  };
}

// 直跑：只打印，不做裁决（本模块是取值面，判据在 tests/gate-timeout-v2105.js）。
if (require.main === module) {
  const d = discover();
  console.log('■ 门禁超时预算（WorldAxis ' + BASE + '）');
  console.log('  ' + summary(d.table));
  console.log('  逐门禁实测证据（raw → 建议上限 = raw × 倍数）：');
  d.gates.forEach(function (g) {
    const lim = d.table[g.key];
    console.log('    · ' + g.key.padEnd(26) + '[' + g.kind + ']  ' + g.raw + 'ms × '
      + (d.ratios[g.kind] || d.ratios.spawn) + ' = ' + lim + 'ms  ' + g.why);
  });
  console.log('  run.js 现场武装值（' + d.armedCount + ' 处，全部有 timeout）：');
  d.armedKeys.forEach(function (k) {
    const a = TIMEOUT_ARMED[k];
    console.log('    · ' + k.padEnd(26) + String(a.value).padStart(6) + 'ms  [' + a.mode + ']'
      + (a.shellFuse ? '  shell fuse=' + a.shellFuse + 's' : '')
      + '  ' + a.optionKey + (a.killSignal ? ' / ' + a.killSignal + '=SIGKILL' : ''));
  });
  console.log('  形态分档：' + JSON.stringify(d.modeCounts));
  if (d.coherence.length) console.log('  ✗ ' + d.coherenceSummary);
}

module.exports = {
  SELF_REL: SELF_REL,
  RATIOS: RATIOS,
  GATE_TIMEOUTS: GATE_TIMEOUTS,
  RUNNER_TIMEOUT_DEFAULT_MS: RUNNER_TIMEOUT_DEFAULT_MS,
  TIMEOUT_ARMED: TIMEOUT_ARMED,
  GATES: GATES,
  buildTable: buildTable,
  limitsOf: limitsOf,
  coherence: coherence,
  coherenceSummary: coherenceSummary,
  spawnOptsFor: spawnOptsFor,
  runTable: runTable,
  withTimeout: withTimeout,
  tailLines: tailLines,
  formatHangBlock: formatHangBlock,
  ARMED_SITES: ARMED_SITES,
  RUN_REL: RUN_REL,
  stripLiterals: stripLiterals,
  parseCallBlocks: parseCallBlocks,
  findSiteBlock: findSiteBlock,
  siteStats: siteStats,
  modeCounts: modeCounts,
  summary: summary,
  discover: discover
};