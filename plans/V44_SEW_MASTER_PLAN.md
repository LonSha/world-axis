# WorldAxis V44 缝合批（8 台引擎 + 8 块读面：九家外部仓只取机制）

> **基线**：`v2.667.0` · 引擎 **746** / 有自述 **746** / 玩家面可见 **532** / 不可见 **214** / 真缺读面 **0**。
> **目标**：`v2.668.0` 单版本收口：把九家外部仓里**可缝的机制**全部缝进来，只取机制不搬代码。
> **口径（版权）**：dsh-tavern / neuro-book / OpenNovelWriter / CicaTavern = AGPL-3.0；
> Tavern-In-AGY / silky = Apache-2.0；LoomStudio / galgame-with-comfyUI = **无许可**；
> 本仓 `LICENSE` 写「尚未授予开源许可」。故一律**只取机制、自己写实现、头注释登记来源与许可**，
> 不复制任何上游源码（GB 引擎逐台在文件头 `── 来源登记` 段落里点名上游文件与许可）。
> **纪律（沿用 V29/V37/V38/V40/V43）**：门禁是配套不是内容；能复用不新建（铁律 7）；
> 判据读数必须等于现场实测；改历史读数等于伪造记录（只追加新节）；红时必须给单跑命令。
---

## 零、九家各缝了什么（读完源码之后的口径，不是读完 README）

| 上游 | 我读到的东西 | 本批缝成 |
| :--- | :--- | :--- |
| dsh-tavern | `narrative-damper.js`（1544 行）：前置裁定槽 + 前置注入 + 后置硬钳制，四档额度（backfire/frozen/micro_step/breakthrough）、严苛档收紧、超时 2500ms 不阻塞、R18 三级脱敏、`NON_ATTITUDE_PATH_RE` 白名单 | `damper-ruling`（裁定）+ `damper-clamp`（钳制） |
| dsh-tavern | `mvu-write-gate.js`：属主白名单 + `$meta.limits` 校验，越权一律 `OWNER_REFUSED` | `write-check`（**不叫 writeGate**，见 §二） |
| dsh-tavern | `mvu-settlement-{engine,reconciler,resume}.js`：事务 / 收据 / 续跑 | `settle-ticket` |
| neuro-book | `nb-canon/.../incremental.ts`（951 行）：增量重算 + 不可变快照 + 每 8 事件一份折叠点 | `settle-ticket` 的幂等与老化口径 |
| neuro-book | `world/blast.ts`：波及面四张清单；`world/decisions.ts`：转换表唯一真源 | `change-blast` + `decision-state` |
| OpenNovelWriter | `story-state-model.ts`：`storyFactPhase` 七态 / `storyFactHolds` | `fact-interval` |
| CicaTavern | `server/context.mjs`：固定前缀 + `RESERVE`（压缩本身要再发一次全历史） | `prompt-prefix` |
| Tavern-In-AGY | `story-turn-handoff.ts` turnId 幂等 / `analyzer-scheduler.ts` 按轮次位置调度 | `settle-ticket.issue` 的幂等键 |
| silky | `motion/spring.rs`：「按时间求值，不做逐帧累积」 | `prompt-prefix.measure` 的「按块求值」口径 |
| LoomStudio | `narrative/sampling.ts`：「读权限归宿主、不进 Agent 参数」 | 已由既有 `inject-*` 七件覆盖，**不重复新建** |
| galgame-with-comfyUI | `vector-service`（Chroma + embedding） | **不缝**：本仓无向量库依赖，缝了是空壳 |
| SillyClient | 实例管理器：可运行性检查通过才算建好 | **不缝**：本仓无实例管理面 |

## 一、A 线：8 台引擎（各自一个 ns，一条真实判据）

| # | 引擎 | ns | 一句机制 | 上游许可 |
| :--- | :--- | :--- | :--- | :--- |
| A1 | `engines/damper-ruling.js` | `damperRuling` | 筹码评分 → 五档响应 + 四档额度；越权一律 `backfire`；`deltaBounds` 只对态度量给界，非态度量返回 `null`（不钳） | AGPL-3.0 |
| A2 | `engines/damper-clamp.js` | `damperClamp` | 逐条 `report`（requested/applied/dropped）；夹成 0 就整条丢弃，不静默改数 | AGPL-3.0 |
| A3 | `engines/settle-ticket.js` | `settleTicket` | `issue`(幂等) → `begin` → `step` → `commit`/`fail`；收据可查、可续跑、Map 保序做老化 | AGPL-3.0 |
| A4 | `engines/fact-interval.js` | `factInterval` | 事实七态 + `holds` + `factsAt` + `overlaps`：**「这条设定这时成立吗」**是一个区间问题 | AGPL-3.0 |
| A5 | `engines/change-blast.js` | `changeBlast` | 改一条设定的波及面预览；`changed:false` 恒真 —— **只答不落修订** | AGPL-3.0 |
| A6 | `engines/decision-state.js` | `decisionState` | 决策状态转换表是**唯一真源**；`can`/`required`/`apply` 回新对象 | AGPL-3.0 |
| A7 | `engines/write-check.js` | `writeCheck` | 单一写闸：属主 / 限值 / 依赖三查，`OWNER` 不认得 ⇒ 拒 | AGPL-3.0 |
| A8 | `engines/prompt-prefix.js` | `promptPrefix` | 前缀经济：以「最长稳定前缀」比率为准，告诉宿主复用什么 | Apache-2.0 |

**真接入（这一步才算缝上）**：`engines/affection-nexus.js` 的 `evolveAffection` 第 5 步接 `damperRuling` ——
只在宿主递了 `opts.ruling` 时才钳；没递 ⇒ 老行为逐字保留（既有测试与读数一字不动）。
实测三条：不递裁定 30 → `appliedDelta 12.01`；`micro_step`(±5) → **5**；`backfire` → **0**（正向只许下调）。

## 二、命名坑（开工记录，别再踩）

本机原本想把 A7 叫 `writeGate`，**撞了两个已在用的名字**：`index.js` 的 `WA.writeGate()`（写侧闸门转出）
与 `core/store.js` 的 `store.writeGate()`（load-integrity 那条闸）。同名会让新引擎**覆盖那两处的对外口**，
**现场不会报错**，只会「闸门不再挡写」。处置：删掉 `engines/write-gate.js` 与六处接线（index LOAD_ORDER、
tests/run LOAD、tool-diag MODULE_EXPORTS、store 骨架与 cap、evict SITES、action-desk 路由），
用 `tools/new-engine.js --name=write-check --ns=writeCheck` 重生成并覆盖为真实实现。
`writeGate` 判**存档加载完整性**，`writeCheck` 判**单次写入是否合规矩** —— 两件事，两个名字。
`tests/ns-consumer-ledger.json` 里 `writeGate` 那条（`readonly-api`，零产品面读）**保持不动**：
本批没有替它加读点，它的定性仍然准确。

## 三、B 线：8 块只读读面（`ui/pages/v44-faces.js`）

`op01` 裁定 · `op02` 钳制 · `op03` 结算票据 · `op04` 事实区间 · `op05` 波及面 · `op06` 决策状态 ·
`op07` 写闸 · `op08` 前缀经济。五条边界与 v43 同一套（零写 · 四态各一句话 · 不发明数字 ·
字面 `WA.<ns>` 读口 · 未装载时页面逐字不变）。

**挂载**：`ui/journal.js` 的 `pageWithV43` 里，v44 段体**挂在 v43 同一守卫之后**：
```js
if (!WA.v43Faces || typeof WA.v43Faces.render !== 'function') return h;
...
if (!WA.v44Faces || typeof WA.v44Faces.render !== 'function') return h;
```
为什么不让 v44 独立成层：段体追加顺序是「v43 块 → v44 块」，独立成层会把顺序翻过来；
两条缺席路径都逐字返回原页，v43 老锁的字面继续咬得住。

## 四、配套锁（一把）与跟位

- 新锁 `tests/v44-engines-v2668.js`（79 项）：A 读面四态 · B **行为**（阻尼器真咬住好感，三条）·
  C 挂载点字面 · D 来源登记（许可 / 版本 / 只取机制）。
- 挂进 `tests/run.js` 新一节（否则它是**未豁免孤儿** —— 实测门禁 N1b/N1h/C4b/C4e 会红）。
- 跟位：`BASE_SECTION_CC 519 → 520` · `BASE_TEST_FILES 911 → 912` ·
  A6b 调用点上限 `2600 → 2610 → 2620` · A11 阈值 `1067 → 1059 → 1046`（26001 − 24955）。
- 装载位置：八台引擎的 LOAD 行**不能留在头部** —— 它们在装载期就读 `WA.store`（`registerModule` 走 store），
  而 `core/store.js` 在第 17 位；放头部 = 「供的人后装」⇒ `module-cycle-gate` 装载期次序违规红。
  实测：移回**引擎段尾**后该条转绿。
- 账本：`module-registry-gate --update`（文件 797 / 命名空间 805 / 装载期边 783 / 调用期引用 1233）。
- 读数跟位：`engine-triad-check --write-baseline`（746 → 754，**只在前 8 台三样齐之后**才追认）、
  `dead-export-gate --update`（dead 2610 → 2647）、`sync-hardcoded --write`（refs/namespaces/members/dead/dataOnly 五项）、
  `opv23_backfill_frozen2800.js`（出口契约 46281 → 46434）、`evidence-index --write`（908 条 · stale 0）。
- 收口读数：引擎 **746 → 754** · 有自述 **746 → 754** · 玩家面可见 **532 → 540** ·
  `loaded 797 = loadOrder 792 − ui 58 + lazy 63`。

## 五、未缝（如实登记，不装作缝了）

- 向量检索（galgame）：本仓无 embedding / 向量库依赖，缝进来是空壳。
- 实例管理（SillyClient）：本仓无多实例面。
- LoomStudio 的读权限归宿主：已被 `inject-*` 七件覆盖，**不新建第二套**（铁律 7）。
