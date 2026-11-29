# WorldAxis V30 全景双九项纲领：读者面（Reader Surface）

> **当前入口（2026-11-29）**：基线 `v2.616.0` / `ee12e8f`，目标 `v2.618.0`（单版本批次收口 18 项）。
>
> **命题**：**本仓 600 台引擎全在治理「世界」，没有一个治理「读世界的人」。**
>
> 立项硬读数（现场实测，非估算）：
> · `grep -rho 'WA\.[a-zA-Z_]*' engines/ core/ ui/ tests/` ⇒ 725 个命名空间，
>   其中 `forget` / `decay` / `recallCue` / `priming` / `comprehension` /
>   `readerLag` / `skimScan` / `attentionBudget` / `readDebt` **全部 0 命中**。
> · 注入面是**盲发**：`engines/inject-budget.js` 的 PRIORITY/ACCOUNTS 只按
>   token 预算与耗时分档裁源，从不问「玩家这几轮记住过什么」。
> · `render/inject.js` 的 SOURCES 45 个源，无一源以**读者侧状态**为入参。
> · NPC 有认知边界（`noesis`）、有情绪衰减（`affect`）、有作息（`life`）；
>   **玩家侧是零建模**——系统默认玩家是一个逐字读完、永不遗忘、无限注意力的完美读者。
>
> 这不是「再加一批观测模块」，而是补一个**正交维度**：世界状态有了「谁在看、
> 看到多少、记住多少、什么时候会忘」才第一次闭环。同类方案（酒馆世界书 /
> 角色卡预设）无一做到这一层——它们的注入永远是同一份静态文本。

---

## 拓展线 EXV30-1～9：读者认知基建

| 项 | 引擎 | 答的问题 | 不做什么（否定式边界） |
|---|---|---|---|
| EXV30-1 | `engines/reader-memory.js`（readerMemory） | 这条世界事实，玩家现在还记得吗？ | 不做玩家记忆的**自动**写入；只登记**已注入过**的事实 |
| EXV30-2 | `engines/reader-fatigue.js`（readerFatigue） | 玩家被信息埋到哪一线了？ | 不因疲劳而**删**世界内容；只做注入侧的分档保护 |
| EXV30-3 | `engines/reader-attention.js`（readerAttention） | 这一轮玩家实际在看哪个源？ | 不采集任何真实网页行为；只用本仓已有的显式信号 |
| EXV30-4 | `engines/recall-cue.js`（recallCue） | 模型要引用旧事实时，怎么保证读者接得上？ | 不重写正文；只出**唤起线索**要求，写不写由模型 |
| EXV30-5 | `engines/jargon-debt.js`（jargonDebt） | 有哪些专有名词，读者从未见过解释？ | 不发明设定；只在自己仓的既有文本面查 |
| EXV30-6 | `engines/thread-visibility.js`（threadVisibility） | 这条线在读者眼里，是显眼还是隐埋？ | 不改世界推进；只给导演排序用 |
| EXV30-7 | `engines/reward-lag.js`（rewardLag） | 玩家上次得到回报是几轮前？ | 不自动制造事件补偿；只如实报账 |
| EXV30-8 | `engines/pacing-fatigue.js`（pacingFatigue） | 现在这段是不是拖了？ | 不改剧情走向；只报分档 |
| EXV30-9 | `engines/reader-confusion.js`（readerConfusion） | 读者现在最可能困惑的是什么？ | 不给「正确答案」；只点名「哪一对事实可能打架」 |

## 优化线 OPV30-1～9：读者面的产品化

| 项 | 落点 | 答的问题 |
|---|---|---|
| OPV30-1 | `engines/inject-value.js` 扩展 | 每个源的**被引用率**（读者读到了吗，不只是塞进去了） |
| OPV30-2 | `render/inject.js` 分档 | 疲劳高时自动降档非核心源（可关） |
| OPV30-3 | `ui/panel.js` 读者面页 | 九个模块的统一可见面（一屏一图） |
| OPV30-4 | `engines/tool-diag.js` 九诊断节 | 每个模块的现场读数与 skipped 点名 |
| OPV30-5 | LOAD_ORDER / MODULE_EXPORTS / action-desk 路由 | 装配与路由四件套 |
| OPV30-6 | 专锁九把 | 每模块 N0–N4 负控制 + 破坏两向自证 |
| OPV30-7 | `__BOUNDED_CAPS` 九条 | 容量登记与引擎内裁剪逐条对齐 |
| OPV30-8 | inject-budget ACCOUNTS 九源 | 科目表成类锁（costView().unclassified 零） |
| OPV30-9 | NEXT_PLAN / ITERATION_LOG / README | 三面文档同批跟位 |

---

## 共同纪律（十八项一律适用）

1. **默认关闭**：九台引擎全部 `enabled:false`，关闭时注入字节与本批之前逐字节一致。
2. **单一写面收敛**：每台的 store 写只碰自己那一键；`contract-scan` 可静态判。
3. **零模型调用**：十八项全部是本地规则，不花一次 token（理由同 director-redline 第③条）。
4. **不发明**：读不到就进 `skipped` 并点名（哪个 face / 什么 reason），不猜不补。
5. **有界 + 截断可见**：所有容器入 `__BOUNDED_CAPS`，超出丢最旧且报条数。
6. **失败如实标**：某面抛异常报 `faces[x]='error'`，缺读不等于没有。
7. **不替别人写状态**：只读，动作永远由原引擎做。
8. **零落盘**：结果只经返回值传递（store 那一键除外）。

## 与本仓既有模块的分工（正交性声明）

* `director` 排「该演什么」· `directorRedline` 排「不许怎么演」·
  `directorReview` 管时机 · `directorPlanLog` 管留档 —— **四条管世界的导演**。
* 本批九台管**读者**：记不记得、累不累、在看哪、接不接得上。
* 两者唯一的接点是 `reader-memory` 向 `inject-budget` 报「这源读者已冷」——
  而这是**只读**的（分档建议，不减世界内容）。
