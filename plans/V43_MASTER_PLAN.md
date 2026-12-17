# WorldAxis V43 双计划（36 项：EXV43-01～18 判据与装置线 + OPV43-01～18 真缺读面线）

> **基线**：`v2.665.0` · 引擎 **746** / 有自述 ns **664**（← v2.667.0 查出这是读数器盲区，实为 **746**）/
> 玩家面可见 **473** / 不可见 **191**（同一处盲区：实为可见 **502** / 不可见 **244**）。
> **目标**：`v2.667.0` 单版本收口 36 项（本仓「不把门禁当内容」口径下，A 线是**降低后续成本**的装置，B 线是玩家产品能力）。
> **立项读数（开工现场，2026-12-17）**：
>   · 读数跟位面：直读 `module-registry-ledger.json` 的锁 **15** 把、引用 `MODULE_EXPORTS` 的 **86** 把；
>   · R369 三趟全量回归全死在半路（跟位税 → 锚点签名 `#177` → OOM/信号），**没有一趟拿到干净结论**；
>   · 不可见 244 台**没有一台被判定过「该不该可见」**；其中真正「既非 infra、也没人消费、玩家面零读点」的 **30 台**。
> **纪律（沿用 V29/V37/V38/V40）**：门禁是配套不是内容；能复用不新建（铁律 7）；判据读数必须等于现场实测；
> 改历史读数等于伪造记录（只追加新节）。

---

## 零、缺口地图（一句话）

**判据还在背数字，而「看不见」这个数还没被归因 —— 所以先治账，再补面。**

| # | 现场读数 | 后果 |
| :--- | :--- | :--- |
| **L1** | 46 把锁把读数写死成字面整数（读数形裸数字 **426** 处，见 `tools/bare-readings.js`） | 一个引擎真实增长 ⇒ 一圈锁逐处手改；改漏一处红得看不出**哪一边**变 |
| **L2** | 账本三分法没有恒等式（`loaded 789 = loadOrder 782 − ui 56 + lazy 63` 只写在人脑里） | 字段漂了只能靠人肉对账；R369 三趟回归的死法全在这里 |
| **L3** | 244 台不可见没有归因 | 「覆盖 473/191」这个数只能说明「看不见」，不能说明「看不见对不对」；拿它当立项依据会逼人给内部件硬塞假读口 |
| **L4** | 回归器死在半路时只有一个词（`running`/`interrupted`），没有死因、没有分段索引、没有续跑入口 | 三趟 40 分钟的重复劳动；「修好了」与「换了个地方坏」长得一样 |

**本计划的答案**：给「读数」加**双边恒等式**并让回填**先过闸门**；给「不可见」加**三档归因**；给「回归器」加**六件读侧工具**；
给「真缺读面 30 台」加 **18 块只读读面**（一块一个页面，四态各一句话，零写零控件）。

---

## 一、判据与装置线 18 项（EXV43-01～18）

### E1 判据不再背数字（01–06）· 命题：**读数要有两边，回填要过闸门**

| 编号 | 项 | 落点 | 验收读数 |
| :--- | :--- | :--- | :--- |
| EXV43-01 | 单一读数源 | `tests/readings.js`（既有 owner，**扩展不新建**）加 `liveSnapshot()` / `ledgerSnapshot()` / `faceSnapshot()` | 锁可以 `require` 取读数，不各自 `readFileSync` |
| EXV43-02 | 恒等式对账 | 同上 `IDENTITIES` + `identityReport()`；CLI `tools/readings-verify.js` | 4 条恒等式全平：`loaded 789 = 782 − 56 + 63` · `withNs 746 = visible + invisible` · `engines 746 = withNs` · `visible 502 = playable 486 + infra 16` |
| EXV43-03 | 闸门回填 | `tools/readings-heal.js`：恒等式不成立 ⇒ 拒绝（rc=2）；命中 0 处 ⇒ 拒绝（rc=3）；默认 dry-run | 负控制：一个不存在的数 ⇒ rc=3 |
| EXV43-04 | **锚点签名登记表** | `tools/anchor-registry.js`（4 条锚点，各带「谁在按它定位」） | `#177` 那种改法（`const r =` → `const one =`）命中归零 ⇒ 立刻可见 |
| EXV43-05 | 裸数字清单 | `tools/bare-readings.js` | 测试 904 个文件 / 整数比较 1357 处 / 读数形 426 处（`tests/run.js` 33 处最集中） |
| EXV43-06 | 跟位税度量 | `tools/retax-metrics.js` → `tests/retax-metrics.json`（只追加） | 首条：裸数字 426 · 锚点 4 · 恒等式 4 · 全平 true |

### E2 账要诚实（07–12）· 命题：**先归因，再补面**

| 编号 | 项 | 落点 | 验收读数 |
| :--- | :--- | :--- | :--- |
| EXV43-07 | 191→244 台逐台归因 | `tools/face-attribution.js` → `tests/face-attribution.json` | 三档：真内部 **44** / 引擎内消费 **170** / 真缺读面 **30** |
| EXV43-08 | 理由必填校验 | 同 `--check` | 空理由 ⇒ 报「缺理由」（负控制进锁） |
| EXV43-09 | **读数器盲区**（原定「82 台补自述」） | `tools/face-coverage.js` 的 `nsOf` 加 `WA.<ns> = <标识符>;` 形态 | 有自述 ns **664 → 746**（82 台全补回，一台不差） |
| EXV43-10 | 新引擎三样齐门禁 | `tools/engine-triad-check.js` + `tests/engine-triad-baseline.json`（746 台既有基线，不追认历史） | 新增 0 台 ⇒ pass；以后新引擎缺自述/缺账/缺读点即红 |
| EXV43-11 | 可见性恒等式锁 | `tests/v43-attribution-lock.js` C 组 | `withNs = visible + invisible` · `engines = withNs` |
| EXV43-12 | 归因 diff | `tools/face-attribution-diff.js` | 现场 244 = 盘上 244，零变化 |

> **EXV43-09 的翻案（本批最重要的一条）**：原立项写「82 台无自述，要补 82 个产品改动」。
> 开工后先看现场：那 82 台都有自述（`WA.theologyCult = theologyCult;` 这类**标识符右值**），
> 是 `nsOf` 的正则读不到 ⇒ 它们被**排除在分母外**（既不算可见也不算不可见）。
> 这不是「82 台没写自述」，是**读数器瞎了**。修一条正则，82 台一台不差地回到分母。

### E3 回归器让它能读完（13–18）· 命题：**死因要能说，续跑要能判**

| 编号 | 项 | 落点 | 验收读数 |
| :--- | :--- | :--- | :--- |
| EXV43-13 | 段级断点续跑判定 | `tools/reg-resume.js`（runner 的 `--resume` 早就有，缺的是**能不能续**的判定） | interrupted + checkpoint ⇒ 可续；passed ⇒ rc=2 |
| EXV43-14 | 死因分类 | `tools/reg-verdict.js` | timeout / oom / signal / assert / passed / running 六态互斥 |
| EXV43-15 | 日志分段落盘 + 索引 | `tools/reg-log-index.js` → `<task>/sections/index.json` | 按节头切段，行号区间与现场同源，原日志逐字不动 |
| EXV43-16 | 红段单跑命令 | `tools/reg-single.js` | 每条红段给出一条 `--only-v-section '<段名>'` 命令 |
| EXV43-17 | 两趟 diff | `tools/reg-diff.js` | 新红 / 修好 / 新增段 / 消失段 四张清单（缺席不是绿） |
| EXV43-18 | 耗时账 | **复用** `tools/slow-sections.js`（不新建 reg-timing.js） | `--self-test` 通过；锁里钉住「没有第二套」 |

---

## 二、真缺读面线 18 项（OPV43-01～18）

段体一份：`ui/pages/v43-faces.js`（18 块 / 覆盖 30 台 / 四态 / 零写零控件）；挂载：`ui/journal.js` 的 `pageWithV43`（按页分发）。

| 编号 | 页 | 读的引擎（开工时：玩家面零读点） | 怎么说（四态） |
| :--- | :--- | :--- | :--- |
| OPV43-01 | 行动 | `actStep` | 缺席点名引擎 / 抛错说读不出来 / 空说量过是空 / 有读数原样列 |
| OPV43-02 | 人物 | `affectionNexus` | 同上 |
| OPV43-03 | 世间 | `anonymousMass` | 同上 |
| OPV43-04 | 人物 | `bodyAnatomy` · `strangerFace` · `intimateArbiter` | 三台一行一台 |
| OPV43-05 | 待办 | `consequenceInterest` · `consequenceSchedule` · `coincidenceBudget` | 同上 |
| OPV43-06 | 世间 | `crowdContagion` | 同上 |
| OPV43-07 | 所知 | `epistemicMask` | 同上 |
| OPV43-08 | 此刻 | `idleFill` | 同上 |
| OPV43-09 | 底账 | `karma` · `worldPromise` · `memoryConflict` | 同上 |
| OPV43-10 | 此刻 | `ladder` | 同上 |
| OPV43-11 | 世间 | `massMemory` | 同上 |
| OPV43-12 | 读感 | `nostalgiaBias` · `timeDensity` · `tolerance` | 同上 |
| OPV43-13 | 此刻 | `protagonistGravity` | 同上 |
| OPV43-14 | 此刻 | `rhythmLoop` | 同上 |
| OPV43-15 | 世间 | `rumorWeather` | 同上 |
| OPV43-16 | 内务 | `samplerCheck` · `statePollutionFilter` · `storeMerge` | 后两台是纯函数件 ⇒ **如实说「没有可读状态」**，不硬塞假读口 |
| OPV43-17 | 存档 | `saveMigrate` · `streamGate` · `userlock` | 同上（`streamGate` 纯函数件） |
| OPV43-18 | 线索 | `witnessPool` | 同上 |

**收口读数（v2.667.0 现场）**：可见 **502 → 532** · 不可见 **244 → 214** · 真缺读面 **30 → 0**。

---

## 三、排期与收口

| 批 | 内容 |
| :--- | :--- |
| A | EXV43-01～06（读数源 / 恒等式 / 闸门 / 锚点表 / 裸数字 / 度量） |
| B | EXV43-07～12（归因三档 / 理由必填 / 读数器盲区 / 三样齐 / 恒等式 / diff） |
| C | EXV43-13～18（回归器六件，18 复用既有） |
| D | OPV43-01～18（18 块读面 + journal 挂载 + index.js 登记） |

**配套锁**：`tests/v43-readings-lock.js`（31）· `tests/v43-attribution-lock.js`（28）· `tests/v43-faces-v2667.js`（138）· `tests/v43-regtools-lock.js`（28）。
**版本**：`v2.667.0`（`index.js` / manifest / 39 台 player-* / run.js 钉版 同步，见 `tools/version-consistency.js`）。
**全量回归**：本计划不跑（36 项完成前不跑）—— 收口后单跑一趟，见 `ITERATION_LOG.md` 的 R370 节。