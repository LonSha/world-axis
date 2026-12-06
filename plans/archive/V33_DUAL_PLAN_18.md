# V33 拓展/优化双计划（18 项 · 2026-12-01 现场）

> 口径沿用 V30：门禁是默认项，不算交付。每项的交付物必须是**引擎、模块或玩家面**之一，
> 并写明闭环（谁写、谁读、玩家在哪看到）。只有判据没有产品的不算完成。
> 本文件是 18 项状态的单一真源；状态词定义见文末。

## 现场基线（可复算）

- `git log -1 --format=%h` → 01cbf5e8（feat/reality-engine，恢复重建提交，已推送）
- `manifest.json` version → 2.620.0
- `find engines -maxdepth 1 -type f | wc -l` → 613
- `find tests -maxdepth 1 -name "*.js" | wc -l` → 724
- `find tools -maxdepth 1 -name "*.js" | wc -l` → 103
- `git status --short | wc -l` → 40（12-01 批次：30 个改动文件 + 10 个新文件，未提交）
- 全量回归（含未提交批次）：被 30 分钟超时截断时 ✓ 9357 / ✗ 20

## 排序原则

1. 先止损：OP1（收口未提交批次）和 OP8（仓库对象防护）排最前。2026-11-30 到 12-01
   实际丢过 12 个提交的对象，未提交批次也正让全量回归红 20 条。
2. 再补 V30 留下的 planned / partial 项，它们的底座已在位，补的是闭环。
3. 新引擎只在已有读点或写点的前提下立项，不造没人读的台。

## 优化计划（9 项）

| # | 项 | 类型 | 状态 | 现场依据 | 交付与完成标志 |
|---|---|---|---|---|---|
| OP1 | 12-01 批次收口 | 模块收口 | done（7edb8955 + c303c3b9） | 20 条红里：出口契约漂移（新增 `appointment.excuse` / `letterPost.reply` / `pmem.CAP_TOTAL` / `pmem.recall` / `sceneNarrative.encounterMemory`）、`memorySampler` 未受 `memory` 统管开关守卫、开关开时 `memory,farAccount,retrieval` 未进产物、清册读数（refs 14045 / dead 2180 / dataOnly 927 / 仅测试 628）未跟位 | 修守卫与注入两条真缺陷；出口契约重冻结；清册走 `tools/sync-hardcoded.js --write`；批次分题提交。完成标志：全量回归中这 20 条转绿，`git status` 干净 |
| OP2 | store maintain 热点 | 引擎优化 | done（巡视 settingsBus.selfCheck 热路径跳过空值域；v1.9.0 原场景三批 2.67 / 2.43 / 2.43ms，原阈值不变） | 「接入后 maintain 平均」两趟实测 5.03 / 5.10ms，阈值 5ms，处在边缘反复翻红 | 定位 maintain 内最贵的一步并降本，不放宽阈值。完成标志：三批取最小值 ≤ 4.5ms，留出余量 |
| OP3 | 请求→功能归因表 | 模块 + 玩家面 | done（98b82a05） | `round-cost` 只有 build/stat，`call-timeline`（2.517.0）、`request-viewer`（2.129.0）各记各的，没有「这次请求是哪个功能发的」 | 新模块 `request-attrib` 把 apiRouter 调用、call-timeline 条目、round-cost 源合成一张表；工具页加「本轮请求去哪了」卡。完成标志：任意一次请求能读出发起功能、token、耗时 |
| OP4 | 账本毕业 | 模块 | done（清册与产品引用交叉复核；activity.settle 由 EX9 接通，dead 2178 → 2177；node tools/ledger-graduate.js） | `tests/dead-export-ledger.json` 553,779 字节，dead 2180 行只增不减 | 新工具 `tools/ledger-graduate.js`：与 ns-consumer 真读点对账，有真读点的行销账并留沿革。完成标志：dead 行数净减，且有复算命令 |
| OP5 | 状态所有权补审 | 引擎改造 | done（3c2d17e3；tests/state-ownership-v33.js 62 项，7 台逐台退回即红） | V30 #15 只审完 `human-realism`（事务外返回快照） | 把其余多写者模块按同一规矩改：事务外读返回快照、写只走事务。完成标志：清单逐台打勾，每台有「改读结果不污染存档」的回归 |
| OP6 | 读数单一真源 | 模块 | done（25 处断言共用快照；旧锁 61 项通过；`node tools/sync-hardcoded.js --check`） | 20 条红里 12 条是同一组清册读数（refs / 命名空间 / 成员 / dead / dataOnly）写死在多把锁里，每加一个出口就要改十处 | 生成一份 `tests/inventory-readings.json`，各锁改读它，不再各写一份数字。完成标志：新增一个出口后只需 `--write` 一次，无需手改锁 |
| OP7 | 全量回归可续跑 | 模块 | done（节进度账本 + `--resume <任务目录>`：仅复用只读清册检查并保留其失败；摘要/仓库/模式不符即拒） | 本轮 wa_opt1 那趟跑到第 163 / 164 节被截断，只能整趟重来（30+ 分钟） | `tests/isolated-runner.js` 记录已完成节，`--resume` 从断点续跑，源码摘要变了则拒绝续跑。完成标志：截断后续跑的结果与整趟跑一致 |
| OP8 | 仓库对象防护 | 模块 | done（251077c4；hook 已装，首个 bundle 已验） | proot link2symlink 把 loose object 写成悬空符号链接，丢了 master 1 个、reality 11 个提交的对象；设了 `core.createObject=rename` 后仍生成 520 个 `.l2s` 链接 | `tools/git-store-guard.js`：提交前查悬空对象、写失败自动重试、每次提交后增量写 bundle 到仓外。完成标志：人为造一个悬空对象，提交被拦下并能自愈 |
| OP9 | 真宿主验收入口 | 模块 | done（真 SillyTavern 1.19.1 @8000，宿主自装载 2.620.0；两组 PASS：`docs/evidence/v33-op9-2026-12-01T15-52-29-336Z.json`；首跑 FAIL 证据同目录保留，病因是 `v10-ui-pills` 写死 32 页，现场 36 页，改读 `WA.ui.pages()`） | V30 #9：`v10-ui-pills` / `v10-r3-persist-hosted` 仍缺真 SillyTavern @8000 证据 | 一条命令连真宿主跑这两组场景，证据落 `docs/evidence/`。完成标志：两组都有带时间戳的真宿主证据；没有宿主时如实报 blocked，不拿 headless 结果顶替 |

## 拓展计划（9 项）

| # | 项 | 类型 | 状态 | 现场依据 | 交付与闭环 |
|---|---|---|---|---|---|
| EX1 | 人物日程闭环 | 引擎 + 玩家面 | done（c587d039） | V30 #4：`day-route` / `routine-pacing` 有候选与日程，`appointment` 有约定；确认→位移→结算→后果没接成一条链 | 新引擎 `schedule-loop`：确认回执写行程，抵达或失约时结算并写后果（痕迹、人情、信件）。玩家面：手札「此刻 → 今日行程」。完成标志：一条约定从确认走到后果，每步都能在存档和手札读回 |
| EX2 | 信任修复轴 | 引擎 | done（eddda22d） | `settleGrudge` 只写 `compensationAccepted` / `truceAgreed` / `heartForgiven` 三个布尔值，没有信任恢复的写入与读回 | 新引擎 `trust-repair`：按双方后续守约、补偿兑现的事件逐步恢复信任，可回落。人物页显示「信任：在修复中 / 已恢复 / 又破了」及依据事件。完成标志：停火不等于信任，守约三次后信任才上升，并可复现 |
| EX3 | 地图三账合一 | 玩家面 | done（13f03791） | `world.where()` 被 now-page / people-page / journal 读，`map-page.js` 不读；地图上看不到人在哪、下一站去哪 | 地图页按地点列出在场的人（`where`）、在途的人和下一站（`day-route`）、到站时间（日历），每条带来源。完成标志：同一人在地图、人物页、此刻页三处位置一致 |
| EX4 | 世界体检页 | 玩家面 | done（7208c707；健康页顶部「世界体检」） | V30 #8：读数散在 tool-diag / 连接页 / round-cost / health-preflight | 新页「世界体检」：存档体积、注入源产出、空产出台数、最近错误码，每项给一句玩家能执行的建议。完成标志：读数与各源模块现场值一致，不另算一份 |
| EX5 | 角色知情页 | 玩家面 | done（c48535ad；人物页「他知道什么」） | 12-01 批次已有 `sceneNarrative.perceivedHorizon`，按 `witness` / `inbox` / `fact` / `author` 区分来源，但只进正文，玩家看不到 | 人物页加「他知道什么」：列出该角色实得的消息及来源（目击、收信、事实），在途或遗失的信标出来。完成标志：同一事件，切换角色后可见内容不同，且与注入正文一致 |
| EX6 | 镜头选择面 | 玩家面 | done（c175061d；此刻页「镜头」卡；tests/lens-knows-v33.js 62 项） | 12-01 批次规定只有显式登记的单人或全知镜头才放行场外内容；未登记视角的旧对话不再看到 horizon 记录，玩家却没有地方登记镜头 | 此刻页加镜头切换：第一人称 / 单人限知 / 全知，显示当前镜头和它放行了什么。完成标志：切换后下一次注入按新镜头读取，切换本身不推进世界 |
| EX7 | 模型数值指纹探针 | 引擎 | done（f8abeba1；engines/model-fingerprint.js + 连接页「数值指纹」；tests/model-fingerprint-v33.js 45 项） | `docs/MODEL_IDENTITY_PROBE.md`：身份面只有 `data.model` 一个证人；R289 落地的是能力指纹，P1 数值指纹仍为储备方案 | 新引擎 `model-fingerprint`，按设计稿 §4 人工触发、限次，与 `model-receipt` 对证，结果进连接页。完成标志：同一模型两次探测结论一致，换模型后能报不一致 |
| EX8 | 文风趋势持久化 | 模块 + 玩家面 | done（after 收集本聊天带轮次的 ring 档位 → 200 轮存档 → 概览「文风曲线」；测试覆盖跨聊天隔离、驱逐、复算和恢复） | `rx-trend` 只读内存里的 ring，R294 写明「趋势读数不跨进程，重启后需重新积累」 | 有上限、有驱逐点地把每轮 36 台读数摘要存入存档（登记进 `__BOUNDED_CAPS`），概览页加近 N 轮文风曲线。完成标志：重启后趋势还在，存档增量有上限并可复算 |
| EX9 | entry 入口面框架 | 模块 + 玩家面 | done（registry 声明 → 行动桌 5 张表单 → 原业务写口 → 中文回执；entry-forms-v33） | V30 #2：35 条 entry 需要业务对象入参，R10 裁决为先设计入口再逐条接 | 新模块 `entry-forms`：按 entry 声明的参数生成表单，提交只走现有写口，不造第二条写路径；先接 5 条最常用的。完成标志：5 条 entry 可在面板填写提交，拒收码有中文提示 |

## 依赖与批次

- **第一批（止损）**：OP1、OP8。不做完不开别的项。
- **第二批（补 V30 闭环）**：EX1 → EX2（EX2 要读 EX1 的守约事件）、EX3、OP3、OP5。
- **第三批（玩家面）**：EX4、EX5、EX6（EX5 和 EX6 共用 12-01 批次的视角读口，须在 OP1 之后）。
- **第四批**：EX7、EX8、EX9、OP2、OP4、OP6、OP7、OP9。
- 每批结束跑一次全量回归。OP7 落地前，全量回归要留足 40 分钟窗口，不用短超时。

## 不做的事

- `ui/panel.js`（17,124 行）本轮不拆，维持 V30 #12 的裁决：只在有独立可回退窗口时拆。
- 不为凑数新增读正文的 rx-* 台；V31 / V32 已有 36 台，缺的是持久化与玩家面（EX8）。

## 状态词定义

- `done`：本轮有可复算交付物。
- `partial`：底座在位，仍有明确未完成的闭环。
- `planned`：需求清楚，产品闭环尚未实现。
- `evidence-gap`：代码和判据替代不了真宿主证据。
- `adjudicated`：已裁决现在不做，并写明改判条件。
