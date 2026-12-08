# WorldAxis V38 双计划（36 项：EXV38-01～18 引擎线 + OPV38-01～18 玩家面线）

> **基线**：`v2.650.0` · 引擎 **681** / 有自述命名空间 **599** / 玩家面可见 **437** / 不可见 **162**（可玩类 118 / 基础设施 44）
> · 入口面 **680 文件 / 1044 唯一路由 / routable 242（35.6%）/ wired 364 / readonlyOnly 60 / orphan 14**
> · **38 页签 / 32 页面模块** / 读面 35 文件 · 550 ns。
> **目标**：`v2.651.0` 单点收口，36 项一次做完，不给半成品单开版本号。
> **立项纪律（沿用 V29/V37，用户口径）**：**门禁是默认项，不是内容**。36 项一律是产品能力，
> 专锁/账本只作配套验收，**不计入 36 项**。**36 项全部完成之前不跑全量回归**（每项只跑自己的专锁 + 被它牵动的门禁）。
> **能复用不新建（铁律 7）**：每项先写「为什么既有 owner 接不住」，写不出来就只做扩展、不新建模块。
> **读数纪律**：每项开工前用 `node tools/face-coverage.js --grep <族>` 与 `node tools/desk-coverage.js` 各取一次现场；
> 完工后必须**变读数**（不可见 → 可见 / wired → routable），否则不算交付。

---

## 零、缺失地图（三条结构性缺口 + 现场可复算读数）

复算命令（全仓唯一口径）：
```sh
node tools/face-coverage.js | head -4     # → 引擎 681 · 有 ns 599 · 可见 437 · 不可见 162
node tools/desk-coverage.js  | head -20   # → routable 242 / wired 364 / readonlyOnly 60 / orphan 14
```

| # | 缺口 | 现场读数（2026-12-07 实测） | 后果 |
| :--- | :--- | :--- | :--- |
| **K1** | **读不到**：世界在算，玩家看不见 | 不可见 **162** 台，其中可玩类 **118**：`appearance` `attire-state` `masks` `persona-anchor` `hearsay-ledger` `rumor-cognition` `shared-awareness` `fact-age` `mob-stampede` `ensemble` `envCapacity` `tension-wakeup` `suspense-ledger` `era-cycle` `phase-transition` `elsewhere` `path-echo` `counterfactual-echo`… | 玩家看到的是几个数字，看不到「我长什么样、别人怎么看我、谁知道什么、人群会不会失控、剧情张不张」 |
| **K2** | **做不了**：能算不能动 | **438/680** 台引擎没有玩家入口：wired **364**（只有叙事/总线驱动）+ readonlyOnly **60** + orphan **14**；routable 仅 **242（35.6%）** | 玩家只能通过少数几页改世界；绝大多数引擎玩家一辈子碰不到 |
| **K3** | **说不清**：数字没有来路 | 24 页签里绝大多数格子只显示「值」，不显示「这个值是哪几台引擎合出来的、这一轮为什么变」 | 数字一跳，玩家不知道为什么；出问题只能整库通读（正是本仓反复付过的价） |

**一句话**：本仓**不缺模拟**——司法（`judicial-inquest` / `incarceration-jailbreak`）、战役（`campaign` / `regiment-tactics`）、
报刊（`periodical-ideology` / `opinion`）、学艺（`tech-lineage` / `knowledge-practice`）、商贸（`commodity-circulation` /`price-voice`）、
战术（`tactical-combat`）**都在**。缺的是**玩家面这一层**：把不可见变可见、把 wired 变可做、把数字变解释。

---

## 一、引擎线 18 项（EXV38-01～18 · 六组）

六组各 3 项，每组的落点都是**派生读/写口**（复用既有 owner，**不重建模拟**）。
表头「现有东家」是**候选**，开工前必须 `node tools/face-coverage.js --grep <族>` 现场核实「它确实没读口」。

### E1 形象与身份（3 项）· 命题：**你在别人眼里不是一串属性**
| 编号 | 项 | 现有东家 · 为什么接不住 | 机制落点 | 验收读数 |
| :--- | :--- | :--- | :--- | :--- |
| EXV38-01 | 形象合读 `identity-read` | `appearance` `appearance-lexicon` `attire-state` `masks` `persona-anchor` 各存一段，**没有一台把五段合成「我此刻的一张脸」** | 新增派生读口：五台现场态 → `{ look, attire, mask, personaNote, since }`，只读不写 | 五台从「不可见」变「经 identity-read 可见」 |
| EXV38-02 | 观感/名声 `standing` | `power-anchor` `spotlight` 只管「谁有分量/被谁注视」，答不出「在场者对我的评价」 | 派生：把 power/spotlight × 最近互动 → `{ standing, watchers[], trend }` | 不可见 → 可见 |
| EXV38-03 | 换装/易容写口 `disguise-write` | `attire-state` `masks` **只有读没有写**（玩家改不了自己穿什么/遮什么） | 写口：改 attire/mask → 触发他人认知刷新（接 `shared-awareness` 的事件） | wired → routable |

### E2 传闻与认知（3 项）· 命题：**「知道」是有时间、有来路、会过期的**
| 编号 | 项 | 现有东家 · 为什么接不住 | 机制落点 | 验收读数 |
| :--- | :--- | :--- | :--- | :--- |
| EXV38-04 | 认知地图 `knowledge-map` | `shared-awareness` `fact-age` `elapsed-evidence` 各记一段（谁知道/多旧/多久前），**没有一台按「人 × 事实」出表** | 派生读口：人×事实矩阵 `{ who, fact, since, age, confidence }` | 三台 → 一张表 |
| EXV38-05 | 传闻溯源 `hearsay-trace` | `hearsay-ledger` 记账、`rumor-cognition` 算信不信，**答不出一条传闻从哪来、经过谁、失真几次** | 派生：沿 hearsay 链回溯 `{ root, path[], distortion }` | 不可见 → 可见 |
| EXV38-06 | 打探/辟谣写口 `probe-write` | 玩家现在**无法主动打听一条消息，也无法公开辟谣** | 写口：probe(向某人问某事) / deny(公开否认) → 落 hearsay + 广播 | wired → routable |

### E3 群体与场所（3 项）· 命题：**人一多，规则就变了**
| 编号 | 项 | 现有东家 · 为什么接不住 | 机制落点 | 验收读数 |
| :--- | :--- | :--- | :--- | :--- |
| EXV38-07 | 人群态势 `crowd-flow` | `mob-stampede` 只在「已经 Stampede」时算一次，`ensemble` 管演出阵容，**没有一台给出现场人群的密度/情绪/失控阈值** | 派生：在场人数×情绪×出口 → `{ density, mood, threshold, risk }` | 不可见 → 可见 |
| EXV38-08 | 场所承载 `capacity-read` | `envCapacity` `environment-interference` `service-network` 各算一段，玩家读不到「这地方装得下多少、缺什么服务」 | 派生：场所 → `{ cap, used, shortOf[] }` | 不可见 → 可见 |
| EXV38-09 | 聚散/征用写口 `assemble-write` | 玩家**不能主动聚众、疏散、征用场所** | 写口：assemble/disperse/requisition → 落 crowd 与 capacity | wired → routable |

### E4 行动与演练（3 项）· 命题：**先试算，再落子**
| 编号 | 项 | 现有东家 · 为什么接不住 | 机制落点 | 验收读数 |
| :--- | :--- | :--- | :--- | :--- |
| EXV38-10 | 行动预演 `preflight` | `rehearsal` `rehearse`(preflight) 只服务「推演分支」，**不作为玩家「这一下会发生什么」的通用预演口** | 派生：在深拷贝上跑一轮该动作涉及的引擎，逐账报 from→to | 不可见 → 可见 |
| EXV38-11 | 代价预估 `cost-preview` | `action-cost-feedback` `act-step` 各记代价，**没有一台把「这次行动花什么、谁受损」合起来先说** | 派生：动作 → `{ spends[], hurts[], whoObjects[] }` | 不可见 → 可见 |
| EXV38-12 | 计划落地 `setup-commit` | `setup-plan` `rehearsal` 能算不能显式提交；玩家预演完**没有「就按这个来」的写口** | 写口：把预演方案显式 commit（幂等，重复提交不叠加） | wired → routable |

### E5 节奏与悬念（3 项）· 命题：**张弛是能看见、能调的**
| 编号 | 项 | 现有东家 · 为什么接不住 | 机制落点 | 验收读数 |
| :--- | :--- | :--- | :--- | :--- |
| EXV38-13 | 张力曲线 `tension-curve` | `tension-wakeup` `suspense-ledger` `story-rhythm` 各算一段，**没有一台把最近 N 轮读成一条曲线 + 当前档** | 派生：`{ curve[], band, since }` | 三台 → 一条曲线 |
| EXV38-14 | 未爆的雷 `suspense-read` | `suspense-ledger` `foreshadow-germination` 埋了线，**玩家看不到「哪些线埋了还没回收」** | 派生：`{ planted[], overdue[], due }` | 不可见 → 可见 |
| EXV38-15 | 调张弛写口 `pace-write` | `story-tone` `arc-guide` 只有内部档位，**玩家不能显式说「这里我要缓一缓/紧一紧」** | 写口：setTone(缓/紧) → 落 story-tone（写侧自裁剪） | wired → routable |

### E6 世界演化与平行（3 项）· 命题：**世界在变，而且不止一条**
| 编号 | 项 | 现有东家 · 为什么接不住 | 机制落点 | 验收读数 |
| :--- | :--- | :--- | :--- | :--- |
| EXV38-16 | 纪元迁移 `era-read` | `era-cycle` `phase-transition` `geophysical-reshaping` 各算一段，**玩家读不到「现在第几纪元、变了什么」** | 派生：`{ era, since, changed[], nextAt }` | 不可见 → 可见 |
| EXV38-17 | 平行对照 `parallel-diff` | `elsewhere` `path-echo` `counterfactual-echo` `branch-transplant` 各留一段，**没有一台做「别处/另一支此刻和我这边差在哪」的并排** | 派生：并排 diff `{ here, there, delta[] }` | 不可见 → 可见 |
| EXV38-18 | 支线搬运写口 `transplant-write` | `branch-transplant` 有算法没有玩家写口 | 写口：显式搬运/对照一支（带确认与回退） | wired → routable |

---

## 二、玩家面线 18 项（OPV38-01～18 · 三对六组：每 E 组给「看得见/做得到/找得到」各 1）

| 编号 | 组 | 面 | 读/写谁 | 落点页 | 验收 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| OPV38-01 | E1 | 我的形象（看得见） | `identity-read` | 人物页 / 概览 | 页上出现「我此刻的样子」，五台经它可见 |
| OPV38-02 | E1 | 换装·易容（做得到） | `disguise-write` | 行动桌 | 点按钮改 attire/mask，落盘并可回退 |
| OPV38-03 | E1 | 查别人的观感（找得到） | `standing` | 人物页·单人行 | 点一个人，出「他眼里的我」 |
| OPV38-04 | E2 | 认知地图（看得见） | `knowledge-map` | 记忆页 | 人×事实表，标注「谁几时知道」 |
| OPV38-05 | E2 | 打探·辟谣（做得到） | `probe-write` | 行动桌 | 输入「问谁什么」→ 落传闻并改认知 |
| OPV38-06 | E2 | 传闻溯源（找得到） | `hearsay-trace` | 检索页 | 一条消息展开出源头→路径→失真 |
| OPV38-07 | E3 | 人群态势（看得见） | `crowd-flow` | 世界页 | 在场人数/情绪/失控阈值一屏 |
| OPV38-08 | E3 | 聚散·征用（做得到） | `assemble-write` | 行动桌 | 聚众/疏散/征用落盘 |
| OPV38-09 | E3 | 查场所承载力（找得到） | `capacity-read` | 地图页 | 点一处场所，出「装得下多少、缺什么」 |
| OPV38-10 | E4 | 预演结果（看得见） | `preflight`+`cost-preview` | 行动桌·预演区 | 选一动作，逐账报将变什么、花什么 |
| OPV38-11 | E4 | 预演→提交（做得到） | `setup-commit` | 行动桌 | 「就按这个来」按钮，幂等提交 |
| OPV38-12 | E4 | 查历史计划（找得到） | `setup-commit` 计划账 | 待办页 | 列出已提交计划与其结果 |
| OPV38-13 | E5 | 张力曲线（看得见） | `tension-curve` | 拍页/章节页 | 最近 N 轮曲线 + 当前档 |
| OPV38-14 | E5 | 调张弛（做得到） | `pace-write` | 导演页 | 升/降紧张度，落盘可查 |
| OPV38-15 | E5 | 未爆的雷（找得到） | `suspense-read` | 事件闭环页 | 埋了没回收的线，按逾期排序 |
| OPV38-16 | E6 | 纪元变迁（看得见） | `era-read` | 时间轴页 | 第几纪元、变了什么、下次何时 |
| OPV38-17 | E6 | 支线搬运（做得到） | `transplant-write` | 平行世界页 | 显式搬运/对照，带确认与回退 |
| OPV38-18 | E6 | 平行对照（找得到） | `parallel-diff` | 分支比较页 | 别处/另一支与这边的并排差异 |

---

## 三、执行纪律（无人值守模式）

1. **一项一锁**：每个 EX/OPV 项配一把专锁，**必带负控制**（先断锚点恰中 1 次再转绿）。可复用既有锁文件时复用（铁律 7）。
2. **读数先取后改**：开工前 `face-coverage` / `desk-coverage` 取基线；完工后必须变读数。
3. **门禁是默认项**：每项跑被牵动的门禁（MR/MC/EC/RD/DE/RJ/MG/LA/VC/VS/DG/CT/O8/NS/GS/IS/LR/FC/SH）+ ledger-audit。
4. **36 项完成前不跑全量回归**：收口时统一跑两次（首跑 + 补丁后复跑）。
5. **生成物不许手改**：账本/冻结串跟位一律走 `--update` / `--write`；两处真缺口按门禁报错里的处置口径修，不加豁免。

## 四、批次（六组各一批，无人值守推进顺序）

| 批 | 引擎（3） | 玩家面（3） | 主题 | 状态 |
| :--- | :--- | :--- | :--- | :--- |
| **B1** | EXV38-01/02/03 | OPV38-01/02/03 | 形象与身份：你在别人眼里不是一串属性 | **已交付 6/6**（引擎 `identity-read` / `standing` / `disguise-write`；玩家面 形象块 + 行动桌换装·易容三按钮 + 人物页「谁眼里的我」；六把专锁 41/43/51/30/25 项全绿） |
| **B2** | EXV38-04/05/06 | OPV38-04/05/06 | 传闻与认知：知道有时间、有来路、会过期 | **已交付 6/6**（引擎 `knowledge-map` / `hearsay-trace` / `probe-write`；玩家面 记忆页「谁知道什么」+ 行动桌「打听·辟谣」+ 检索页「传闻来路」；六把专锁 43/37/40/29/29/26 项全绿） |
| **B3** | EXV38-07/08/09 | OPV38-07/08/09 | 群体与场所：人一多规则就变 | **已交付 6/6**（引擎 `crowd-flow` / `capacity-read` / `assemble-write`；玩家面 世界页「人群态势」+ 行动桌聚散·征用三按钮 + 地图页承载力；六把专锁 全绿） |
| **B4** | EXV38-10/11/12 | OPV38-10/11/12 | 行动与演练：先试算再落子 | **已交付 6/6**（引擎 `cost-preview` / `act-preflight` / `setup-commit`；玩家面 行动桌预演区（逐账 from→to）+ 「就按这个来」幂等提交 + 待办页计划历史；六把专锁 28/21/27/21/14/19 项全绿） |
| **B5** | EXV38-13/14/15 | OPV38-13/14/15 | 节奏与悬念：张弛能看见能调 | **已交付 6/6**（引擎 `tension-curve` / `suspense-read` / `pace-write`；玩家面 拍页张力曲线（四段权重·缺席不计 0 分）+ 人物页「调张弛」三档旋钮（透传 story-tone，刻意不给 tragic）+ 检索页「未爆的雷」四栏分列；六把专锁 36/33/34/30/30/37 项全绿） |
| **B6** | EXV38-16/17/18 | OPV38-16/17/18 | 世界演化与平行：世界在变且不止一条 | **已交付 6/6**（引擎 `era-read` / `parallel-diff` / `transplant-write`；玩家面 时间轴页「纪元与换档」（`nextAt` 恒 null，缺口段单独成节）+ 平行世界页「并排对照」（五面比，**一侧缺值不进 delta**）+ 分支比较页「搬运与撤回」（两步确认：先对照看代价，再点才落笔；回退按回执精确摘回，**不回滚世界线**）；六把专锁 37/36/43/36/36/43 = 231 项全绿） |

## 五、版本口径

- 收口版取 **`2.651.0`**（当前 `2.650.0`，不回退已用标号；单点收口）。
- 九类锚点一次对齐：`manifest` / `index.js VERSION` / `tests/module-registry-ledger.json` / `tests/run.js __wantPin` /
  新增引擎 `VERSION` / s3 白名单 / s3 交替段 / 计划书状态列 / `BUILD_ID`（二次提交指向引入 2.651.0 的那次提交）。

## 六、留面（如实登记，不冒充已完成）

- **真宿主验收**：`face-coverage` 与专锁都只能在无头环境证明「读口/写口存在且行为正确」；
  面板真在 SillyTavern 里长什么样、按钮真点起来顺不顺，需真机证据 —— 本计划不把它算进 36 项。
- **只做扩展不新建**：每组若核实发现既有 owner 已能接住，则本组相应项改判 `already-done` 并记录读数，
  不为了凑 36 项而造重复模块（铁律 7 优先于项数）。
- **K3（说不清）** 的完整「归因链」不在本 36 项内：本计划只在每项读口里带上「这个值来自哪几台」的一行 `sources[]`，
  完整的跨引擎因果解释留待 V39。

## 七、进度台账（每批收口回填，只写现场读数）

### B1 · 形象与身份（v2.651.0）

| 项 | 交付物 | 现场读数（可复算） |
| :--- | :--- | :--- |
| EXV38-01 | `engines/identity-read.js` + `tests/v38-ex01-v2651.js`（41 项，5 条负控制） | 四台（appearance / attire-state / masks / persona-anchor）从「各存一段」变「经 `identityRead.view()` 可合成一张卡」；零 transact（源码无 `store.transact`），合读前后 store 快照逐字节相同 |
| EXV38-02 | `engines/standing.js` + `tests/v38-ex02-v2651.js`（43 项，5 条负控制） | `powerAnchor.get` 的 band 0…5 派生成六档措辞；返回体固定带 `derivedFrom:'powerAnchor'` 与「真评价属 K3（V39）」，查无/未装载都如实报，不补默认档 |
| EXV38-03 | `engines/disguise-write.js` + `tests/v38-ex03-v2651.js`（51 项，5 条负控制） | `masks` / `attire-state` 从「只有读」变「玩家有写口」：`setMask` / `dropMask` / `setAttire` 透传 owner（零 transact、零 draft.），owner 拒收码原样透传，成功带 `rebroadcast:'pending'`（他人认知刷新留 V39） |
| OPV38-01 | `ui/pages/player-world-page.js` 的 `blockV38Faces`（`IDS` 加 `faces38`，块数 15 → 16） | 人物页出现「形象与观感」块：三台各一行字面读点，四态（缺席 / 读不出 / 拒收 / 在场）逐台判；`tests/player-world-v2631.js` 87 项绿 |
| OPV38-02 | 未接 | 行动桌的换装/易容按钮（写口已 routable，UI 入口留 B1 尾批） |
| OPV38-03 | 未接 | 人物页单人行的「他眼里的我」（`standing.view(who)` 已可调，UI 入口留 B1 尾批） |

**装载面跟位**（本轮真动到的读数，逐条取法可复算）：
`tests/module-registry-ledger.json` → loadOrderCount 713 / lazyCount 63 / loadedCount 727 / nsCount 735 / callRefs 1093；
`tests/opv29-z1-04-v2529.js`（eager 713 / loaded 727）、`tests/settle-v2830.js`（nsCount 735 / loaded 727 / loadEdges 686 / callRefs 1093）同步跟位；
`tests/dead-export-ledger.json` 与 `tests/consumer-ledger.json`（+3 条 getSettings，如实登记为 settings-registry-only）走 `--update` / `--register` 重建，未手改。

**顺带跟位（并如实记账，不掩盖）**：`tests/segment-extract-v2400.js` 的四条读数（测试文件面 773 → 808、面板面 19925 → 19962、panel.js 17258 → 17295、run.js 阈值 1583 → 1506）与 `tests/u4-export-lifecycle-v2191.js` 的 `KNOWN_OVERDUE_DEBT` 460 → 488 —— 其中大部分差额**发生在 HEAD 上**（V37 交付批落了文件但本锁未跟位），本批一次按实测跟到位，理由逐条写在常量上方。

### B2 · 传闻与认知（v2.651.0）

| 项 | 交付物 | 现场读数（可复算） |
| :--- | :--- | :--- |
| EXV38-04 | `engines/knowledge-map.js` + `tests/v38-ex04-v2651.js`（43 项，4 条负控制） | 把 `sharedAwareness.meta` 与 `chronicle` 的 `kind:'hearsay'` 两处来源摊成「人 × 事实」表：每格带 `since / age / certainty / evidences[]`；同一格两来源合并时 **certainty 取更弱那档**（confirmed+heard ⇒ heard）；meta 的键**只读字段不拆字符串**（缺 `other` 就跳过，不按 key 猜人名）；`fact-age` 在惰性档缺席时一律 `unclassified` 且 `levelOwner` 点名文件；零 transact、合读前后 store 快照逐字节相同 |
| EXV38-05 | `engines/hearsay-trace.js` + `tests/v38-ex05-v2651.js`（37 项，3 条负控制） | 按 `(eventRef, listener)` 定位版本 → **链只认 owner** 的 `hearsayLedger.trace({id})`（本模块零重写链规则）→ 翻成「你 → 源头」并逐跳算失真 `{changed, driftChars}`；`unheard / missing-fields / owner-absent / owner-threw / chain-broken` 五态各自可辨，缺环原样转发 `brokenAt`；不放话「谁在撒谎」（K3 留 V39）；零 transact |
| EXV38-06 | `engines/probe-write.js` + `tests/v38-ex06-v2651.js`（40 项，3 条负控制） | `probe({asker,target,eventRef})` 先 `heard()` 再 `version()`：对方没听说过回 `target-unheard` **且一条都不写**；同一版回 `identical` 不落盘（幂等）；`deny({who,eventRef,text,audience})` 落本人否认并逐人广播（跳过自己、超上限 `capped` 如实报）；源码零 transact / 零 draft，store 快照 `Object.freeze` 仍跑通（自己不写） |
| OPV38-04 | `ui/pages/player-know-page.js` 的 `knowledgeBlock`（第四节「谁知道什么」） | 记忆页新增人×事实表：逐人一行、每人最多 3 件（多的写「还有 N 件没列」）、每格标来路（我以为了解 / 听来的）+ 几轮前 + 老化档，「你」单独标出；老化档缺席时**明写未装载且说明「未分档 ≠ 很旧」**；页面零写零控件 |
| OPV38-05 | `ui/pages/player-action-page.js` 的 `probeBlock`（三处返回路径都挂）+ `ui/journal.js` 的 `do-probe` / `do-deny` 分派 | 行动桌新增「打听 · 辟谣」两块（五个 `data-wd-field` 输入 + 两个按钮）；**页面零写**，写全在 journal 分派；五种拒收（target-unheard / missing-fields / owner-absent / disabled / too-many-versions）各一句回话，三种成功（identical / probed / denied）各一句；`rebroadcast:'pending'` 照实说；广播名单按中文逗号 / 顿号 / 空格拆 |
| OPV38-06 | `ui/panel.js` 检索页新增「传闻来路」一节（`wa-ht-ev/who/go/list/out`）+ 两处绑定 | 检索页填「哪件事 + 谁听说的」即可追出一条链：逐跳念（第几轮 / 在哪 / 听谁说 / 比源头差几字）、头部给「源头 + 共几跳 + 几人改口」；`unheard` 与 `chain-broken` 分开说，缺环带断点（第几轮、谁）并明写「不替你补一个」；真调用写全限定名（`WA.hearsayTrace.trace({`）以便引用面认定 |

**装载面跟位**（本轮真动到的读数，逐条取法可复算）：
`tests/module-registry-ledger.json` → loadOrderCount 716 / lazyCount 63 / loadedCount 730 / nsCount 738 / loadEdges 692 / callRefs 1099；
`tests/opv29-z1-04-v2529.js`（eager 716 / 契约面 730 = 716 − 49 + 63）、`tests/settle-v2830.js`（nsCount 738 / loaded 730 / loadEdges 692 / callRefs 1099）同步跟位；
`tests/consumer-ledger.json` +2 条（`knowledgeMap.version` / `hearsayTrace.version`，如实登记为 version-const）、`tests/dead-export-ledger.json`（dead 2264 → 2277，走 `--update` 重建，未手改）。

**顺带跟位（并如实记账，不掩盖）**：`tests/segment-extract-v2400.js` 四条（测试文件面 810 → 816、面板面 19962 → 20028、panel.js 17295 → 17361、run.js 阈值 1502 → 1490）；`tests/reject-v2780.js` 新增五条见证（`probed` / `denied` / `target-unheard` / `owner-absent` / `owner-threw`），见证里把 store 读口换成内存夹具并逐字还原 —— 种子版本不落真存档。
**B1 尾批补记**：OPV38-02 / OPV38-03 在本轮一并交付（行动桌三按钮 + 人物页「谁眼里的我」逐人前 3 位 + 3/N 覆盖数），B1 因此从 1/3 变为 3/3。


---

## 八、V38 收口（v2.651.0 · 36/36）

**交付口径**：36 项 = E1–E6 六组各 3 台引擎（EXV38-01～18）+ 六批各 3 块玩家面（OPV38-01～18）。
专锁与门禁不计入 36 项（立项纪律），只作配套验收。

**九类版本锚点一次对齐**（本轮全部走脚本 + 断言命中数，无手改）

| # | 锚点 | 落点 | 现值 |
| :--- | :--- | :--- | :--- |
| 1 | `manifest` | `manifest.json` | `2.651.0` |
| 2 | 入口 VERSION | `index.js` `const VERSION` | `2.651.0` |
| 3 | 装载台账 | `tests/module-registry-ledger.json` `version` | `2.651.0` |
| 4 | 入口钉版 | `tests/run.js` `__wantPin293` | `2.651.0` |
| 5 | 新增引擎 VERSION | `engines/player-*.js`（version-consistency 要求全等于 manifest） | 38 台 → `2.651.0` |
| 6 | s3 白名单 | 交替段 8 处 + 数组段 8 处（7 个文件；数组旧项保留） | → `651` / `'2.651.0'` |
| 7 | s3 交替段 | 同上（`version-surface-gate` 25 条全跟上） | 交替项尾段 650 → 650 + 651 |
| 8 | 计划书状态列 | 本文档 B1–B6 六批状态块 | 全部交付态 |
| 9 | `BUILD_ID` | `index.js` 指向「引入 2.651.0 的那次提交」 | 见收口提交 |

**另外三本台账同步 `version`**：`tests/consumer-ledger.json` / `tests/ns-consumer-ledger.json` / `tests/reject-code-ledger.json`；
`tests/dead-export-ledger.json` 的 `version` 字段与 `_note` **末次版本词**同步（该面是门禁**读**的元数据，不是注释）。

**验收读数（可复算）**

- 六把 B6 专锁：`v38-ex16` 37 / `v38-ex17` 36 / `v38-ex18` 43 / `v38-op16` 36 / `v38-op17` 36 / `v38-op18` 43 = **231 项全绿**。
- 装载面：`文件 742 / 命名空间 750 / 装载期边 710 / 调用期引用 1123`；`opv29` B1 清单 **734** 条、B10 等式 `742 = 734 − 55 + 63`。
- 死子面：`dead 2330 · uiDead 6 · dataOnly 1072`（抬版不动导出面，三数复核后同值）。
- 门禁：16 道（export-contract / module-registry / module-cycle / loose-readings / dead-export / ns-consumer / settle / opv29 /
  contract-scan / o8-consumer / segment / reject-code / member-surface / engines-ns / field-liveness / dup-decl）全绿；
  `version-consistency` 26 项、`version-surface-gate` 25 条全跟上。
- 全量回归：见 `ITERATION_LOG.md` R246 的终读数（首跑 + BUILD_ID 补丁后复跑两趟）。
