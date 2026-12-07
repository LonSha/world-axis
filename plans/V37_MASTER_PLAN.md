# WorldAxis V37 超大更新纲领（36 项：EXV37-01～18 引擎线 + OPV37-01～18 玩家面线）

> **基线**：`v2.646.0` · 663 引擎 / 581 有自述命名空间 / 573 测试文件 / 24 页签 / 30 页面模块。
> **目标**：**v2.647.0 单点收口**，36 项一次做完，不给半成品单开版本号。
> **立项纪律（沿用 V29，用户口径）**：**门禁是默认项，不是内容**。36 项一律是产品能力；
> 专锁/账本只作配套验收，**不计入 36 项**。**在 36 项全部完成之前，不跑全量回归**
> （每项只跑自己的专锁 + 被它牵动的门禁）。
> **能复用不新建（铁律 7）**：每项必须先写「为什么既有 owner 接不住」，写不出来就只做扩展、不新建模块。
> **读数纪律**：每项开工前用 `node tools/face-coverage.js --grep <族>` 取一次现场；
> 完工后同一个命令必须**变读数**（从不可见 → 可见），否则不算交付。

---

## 零、缺失地图（六个空洞 + 现场可复算读数）

复算命令（全仓唯一口径，`tools/face-coverage.js` 是 V37 的度量底座）：

```sh
node tools/face-coverage.js | head -4            # → 引擎 663 · 有 ns 581 · 可见 403 · 不可见 178
```

| # | 空洞 | 现场读数（2026-12-06 实测） | 后果 |
| :--- | :--- | :--- | :--- |
| **G1** | **关系只有数值，没有走向** | 可玩类不可见 **134** 台，其中关系/情感族 `affect` `affection-dual` `affection-nexus` `bonds` `family` `karma` `rivalry` `social-legacy` `intimate-arbiter` `temperament` `tolerance` `mood-glide` `masks` `persona-anchor` `idiosyncrasy` **15 台全部零读口** | 好感是个数字，不会凉、不会修、不会因为「谁在场」而变 |
| **G2** | **势力只会裂，不会分、不会修** | `faction-schism` `institutional-schism` `ruling` `shadow-council` `warrant` `covert-espionage` `contraband` `service-network` `mob-stampede` **9 台零读口**；`pursuit\|追查\|收网` 0 命中 | 派系裂了就散了，席位、制度、追查链全无账 |
| **G3** | **钱只有价，没有过程** | `price-voice` `interest-face` `far-account` `collateral-rupture` `ladder` `artifice-degradation` `tech-lineage` **7 台零读口**；`讨价\|还价\|bargain` 0 命中；`破产\|清算\|insolven` 0 命中 | 物价是个常数，不能还价、不会破产、运输不会折损 |
| **G4** | **身体与认知只有结构，没有状态** | `vitals` `body-anatomy` `somatic-trauma` `surgical-triage` `survival` `lingqi` `cognitive-poisoning` `psyche-dissociation` `memory-tiers` **9 台零读口**；`伤病\|伤残\|wound-state` 0 命中 | 受伤不落状态，记忆不会磨损，污染不会传染 |
| **G5** | **时间会走，世界不会跟着变** | `era-cycle` `geophysical-reshaping` `storyclock` `time-ledger` `temporal-lock` `phase-transition` `parallel-events` `elsewhere` `dream` `interlude` **10 台零读口** | 换纪元、改地貌、两条线相撞，世界都不重算 |
| **G6** | **叙事有机制，没有到期** | `director` `director-redline` `arc-guide` `beat` `story-rhythm` `story-tone` `foreshadow-germination` `suspense-ledger` `controllability` **9 台零读口** | 伏笔永不催收，玩家能改多少也没实测 |

**一句话**：本仓不缺引擎（663 台），缺的是**引擎之间的那条「然后呢」**——以及**玩家看得见、做得到、找得到**的那一层。V37 补的就是这两层。

---

## 一、引擎线 18 项（EXV37-01～18 · 六组）

### Y1 关系有走向（3 项）· 命题：**好感是个过程，不是个数字**

| 编号 | 项 | 为什么既有 owner 接不住 | 机制落点 | 验收 |
| :--- | :--- | :--- | :--- | :--- |
| **EXV37-01** | 好感衰减与修复 | `affection-dual-axis` 算当前双轴值、`affection-nexus` 算多源合成，两者都是**无状态求值**：给定今天的事实返回今天的数，**不知道上次见面是哪天**，故「久不见面好感会凉」无处落 | `engines/affection-decay.js`：`tick(days)` 按 `storyclock` 天数推进；`cut(why)` 记一次性事件（背约/救命）；`repair(how)` 记修复；衰减速率按 `temperament` 取档 | 30 天不见 ⇒ 双轴各降一档；同一人物连降两次不再降（有下限）；`repair` 后回一档且留痕 |
| **EXV37-02** | 继承事件 | `dynastic-lineage` 只维护血脉拓扑（谁是谁的谁），**没有「人死了怎么办」**：名号、债、仇、约、产业一样都不转移，等于血脉图只是个族谱 | `engines/inheritance-event.js`：`onDeath(id)` → 产出 `{ keys, debts, feuds, pacts, estate }` 五栏移交单；多继承人时走 `contest` 裁定 | 单继承人零冲突直过；双继承人必产出争产行且带 `contest` 记录；无继承人 ⇒ 五栏进 `elsewhere` 池（不静默丢） |
| **EXV37-03** | 兽契反噬 | `beast-bond` 只有「绑上了」与「忠诚度」两个字段，**兽不会违令**：忠诚低也只是数字，玩家写什么它就做什么 | `engines/beast-will.js`：`order(cmd)` 按忠诚/饥饿/恐惧三源算 `obey|refuse|misread`；`refuse` 产出反噬（伤/逃/惊群），`misread` 产出「照做了但不是你要的那个」 | 满忠诚必执行；低忠诚必出 `refuse` 或 `misread` 之一；`misread` 的结果与指令**不同**（否则等于没读） |

### Y2 势力会分、会修、会追（3 项）· 命题：**裂开之后还有下半场**

| 编号 | 项 | 为什么既有 owner 接不住 | 机制落点 | 验收 |
| :--- | :--- | :--- | :--- | :--- |
| **EXV37-04** | 分裂后席位再分配 | `faction-schism` 判「会不会裂」，产出一个 `split` 结论；**席位、资源、人手归谁完全不判**，裂完两派属性一样 | `engines/schism-seats.js`：`split(faction, why)` → 按威望/血缘/地域三源给每派分席位与库存；`rejoin()` 反向合并 | 分裂后两派席位数之和 = 原数（守恒）；零威望派至少得 0 席而不是负；`rejoin` 后回到原表 |
| **EXV37-05** | 制度修复成本 | `institutional-schism` 只会裂，**没有修复动作**：制度坏了就永远是坏的那个读数 | `engines/institution-repair.js`：`cost(what)` 算出修复代价（钱/人望/时间）；`repair()` 消耗后回一档；`decayIfUnrepaired()` 每 N 回合掉 | 未修复必按回合掉档；代价不足时 `repair` 必须拒收（不许净增）；修复后掉档计时器归零 |
| **EXV37-06** | 追查链 | `covert-espionage` 管暗面行动、`contraband` 管违禁品、`warrant` 管通缉，**三者之间没有「线索 → 收网」的链条**：玩家做了暗事，官府不会查 | `engines/pursuit-chain.js`：`witness(ev)` 落线索；`investigate()` 升级线索等级；`net()` 达阈值收网（产出 `warrant`） | 无线索必不收网；线索达阈值必收网；收网后 `warrant` 有对应记录；玩家可 `cover()` 消一条线索（有代价） |

### Y3 钱有过程（3 项）· 命题：**价格是谈出来的，货物是走过来的**

| 编号 | 项 | 为什么既有 owner 接不住 | 机制落点 | 验收 |
| :--- | :--- | :--- | :--- | :--- |
| **EXV37-07** | 讨价还价会话 | `price-voice` 只按供需给一个价，**没有来回**：玩家出价、对方还价、成交或翻脸，一步都不存在 | `engines/bargain-session.js`：`open(item, seller)` → `offer(n)` → `counter()` → `settle()`；耐心值随回合掉 | 出价低于成本必被还价；耐心耗尽必谈崩且记 `grudge`；成交价必落在 `[成本, 标价]` 内 |
| **EXV37-08** | 破产清算 | `collateral-rupture` 只判抵押物是否爆掉，**没有清算**：债主拿不走东西，人也不会上门 | `engines/insolvency.js`：`assess()` 算净资产；`liquidate()` 按优先级（债→税→人情）分配；`visit()` 债主上门 | 净资产为负必进清算；清算后净资产 ≥ 0 或标记 `bankrupt`（不许负数漂着）；`visit` 至少产出一条场面事实 |
| **EXV37-09** | 运输风险与损耗 | `supply-choke` 只算「供应被掐」，`contraband` 只管「卖违禁品」；**货在路上会怎样没人算**：翻车、查扣、变潮，一律没有 | `engines/haul-risk.js`：`plan(route)` 按 `terrain-hazard` 与 `pursuit-chain` 风险算期望损耗；`travel()` 产出实际结果 | 高风险路必有损耗 > 0；零风险路损耗必为 0（双侧）；被查扣时货物数量与钱**同时**变，不许只扣一样 |

### Y4 身体与认知有状态（3 项）· 命题：**伤会留，记会淡**

| 编号 | 项 | 为什么既有 owner 接不住 | 机制落点 | 验收 |
| :--- | :--- | :--- | :--- | :--- |
| **EXV37-10** | 伤病状态机 | `body-anatomy` 是部位表、`vitals` 是数值表、`somatic-trauma` 是创伤事件表——**三张表之间没有状态迁移**：受伤之后不会变病、不会致残 | `engines/injury-state.js`：`hurt(part, sev)` → 状态机 `伤 → 感染 → 残 → 愈`；每态有回合上限 | 重伤不处理必转感染；感染不处理必留残；治疗后回「愈」且残标记保留；状态机不可跳级（负控） |
| **EXV37-11** | 认知污染传染与纠偏 | `cognitive-poisoning` 只判「某人被污染」，**不会传染也不会纠正**：一个人的疯念头传不出他本人 | `engines/meme-contagion.js`：`spread(seed)` 沿 `service-network`/同场关系扩散；`correct(by, proof)` 反向消除 | 同场 ≥1 回合必传染（有概率但非零）；`correct` 必须带证据，无证据必拒收；传染不上限（负控：不许一次全城） |
| **EXV37-12** | 记忆磨损 | `memory-tiers` 只有层级（l0～l3），**没有时间导致的丢失**：三年前的细节和昨天一样清楚 | `engines/memory-wear.js`：`wear(days)` 按层级算衰减；细节字段先糊（人/地/数），结论字段后糊 | 同级同天数衰减幅度一致（可复算）；l0 永不磨损（负控）；磨损后仍能答「发生过什么」但答不出细节 |

### Y5 时间走了世界跟着变（3 项）· 命题：**换纪元不是换个名字**

| 编号 | 项 | 为什么既有 owner 接不住 | 机制落点 | 验收 |
| :--- | :--- | :--- | :--- | :--- |
| **EXV37-13** | 纪元切换后果 | `era-cycle` 只判「该换纪元了」，**切换时世界怎么变完全不判**：物价、称谓、技术、禁忌一夜之间全不变 | `engines/era-shift.js`：`shift(to)` 产出四栏变更（价/称/技/忌）；每栏给出前后对照 | 必产出四栏且四栏都非空；物价方向与纪元类型一致（如乱世涨）；禁忌变化必须落到 `taboo` |
| **EXV37-14** | 地貌重塑后路网重算 | `geophysical-reshaping` 改地形，**没有重算路网**：路断了，人还照原路走 | `engines/route-recompute.js`：`recompute()` 按新地形重排最短路；`blocked()` 列出断点；绕行代价入 `haul-risk` | 断点必进 `blocked`；重算后最短路不经过断点（负控）；绕行必增耗时 |
| **EXV37-15** | 并行事件交汇裁决 | `parallel-events` 只维护「多条线同时在跑」，**两条线撞上时谁先谁后没人裁** | `engines/event-collision.js`：`collide(a, b)` 按 `temporal-lock` 与在场者优先级裁决；产出 `order` 与 `winner` | 必产出全序（不许并列）；同一对事件重复裁决结果稳定（幂等）；败方必须有「被打断」留痕 |

### Y6 叙事会催收（3 项）· 命题：**埋了就要还**

| 编号 | 项 | 为什么既有 owner 接不住 | 机制落点 | 验收 |
| :--- | :--- | :--- | :--- | :--- |
| **EXV37-16** | 伏笔到期催收 | `foreshadow-germination` 只判「该萌芽了」，**没有「到期未回收」**：伏笔可以埋一辈子 | `engines/payoff-deadline.js`：`deadline(set)` 给每条伏笔定期限；`overdue()` 列出超期；`pay(by)` 记回收 | 超期必进 `overdue`；`pay` 后必离场；同一伏笔不许重复回收（幂等负控） |
| **EXV37-17** | 休止期世界推进 | `interlude` 只提供「幕间」这个容器，**幕间里世界是静止的**：一停三个月，账目不动、债不生息 | `engines/interlude-tick.js`：`tick(days)` 在幕间推进利息/伤病/传闻/季节；产出「你不在的这些天」摘要 | 幕间必产出 ≥1 条变化；零天必零变化（双侧）；摘要里的每一条都能在会上被追问到源 |
| **EXV37-18** | 玩家可干预度实测 | `controllability` 是**声明式**的（「这局可控」），没有实测：玩家这一轮到底能改什么，没有任何读数 | `engines/intervention-meter.js`：`measure(turn)` 统计「玩家指令 → 世界实际变化」的落点比例；`blind()` 列出「说了但没进正文」的项 | 每轮必给分子分母（不许只有一个比率）；`blind` 非空时必须点名具体项；零干预的轮次要如实报 0 而不是跳过 |

---

## 二、玩家面线 18 项（OPV37-01～18 · 六组）

> 口径：**看得见 / 做得到 / 找得到**。每项都必须让 `node tools/face-coverage.js` 的读数**变**——
> 对应引擎从「不可见」移到「可见」，否则不算交付。
>
> **落点文件名已按现场校正**（初稿写的 `journal-mine-page.js` / `journal-world-page.js` /
> `journal-people-page.js` / `journal-act-page.js` / `journal-know-page.js` / `journal-assets-page.js`
> **六个文件在 `ui/pages/` 里都不存在**——初稿是按主题猜的名。现场真实页面只有：
> `people-page.js`（人物）· `player-world-page.js`（世间）· `player-action-page.js`（动作）·
> `player-know-page.js`（所知）· `player-assets-page.js`（身家）· `player-surface-page.js`（文面）·
> `journal-ledger-page.js`（手札「我的」）· `player-todo-page.js` / `player-saves-page.js` /
> `player-ledger-page.js` / `player-bearing-page.js` / `player-origin-page.js` 等 30 个。
> 本表下面一律用真实文件名，改名字前先 `ls ui/pages/`。）

### Z1 看得见（6 项）

| 编号 | 项 | 接哪几台（当前状态：玩家面零读口） | 落点 | 验收 |
| :--- | :--- | :--- | :--- | :--- |
| **OPV37-01** | 关系网 | `bonds` `family` `rivalry` `social-legacy` | `ui/pages/people-page.js` 新增「关系网」块（可点切换焦点人物） | 关系网必须由四个源合成而非单源；点一个人只显示与他有关的边 |
| **OPV37-02** | 好感曲线 | `affect` `affection-dual` `affection-nexus` `mood-glide` + EXV37-01 | 同上页「好感」块（双轴 + 近 30 天走向） | 曲线至少三点；两轴分开画；衰减/修复事件要有标记 |
| **OPV37-03** | 势力席次表 | `faction-schism` `ruling` `shadow-council` + EXV37-04 | `ui/pages/player-world-page.js` 新增「席位」块 | 席位数之和守恒；分裂后的两派同屏可比 |
| **OPV37-04** | 物价与账目 | `price-voice` `interest-face` `far-account` + EXV37-07/08 | `ui/pages/player-assets-page.js` 新增「价与债」块 | 同物不同卖主价格必须不同（否则等于没接）；负债一栏带到期日 |
| **OPV37-05** | 伤病与身体 | `vitals` `body-anatomy` `somatic-trauma` + EXV37-10 | `ui/pages/people-page.js` 新增「身体」块 | 部位级显示；状态机当前档位可见；残留标记常驻 |
| **OPV37-06** | 记忆与认知 | `memory-tiers` `psyche-dissociation` + EXV37-11/12 | `ui/pages/player-know-page.js` 新增「我知道什么」块 | 分层可见；磨损处显式标「记不清」而不是留空 |

### Z2 做得到（6 项）

| 编号 | 项 | 接哪几台 | 落点 | 验收 |
| :--- | :--- | :--- | :--- | :--- |
| **OPV37-07** | 讨价还价 | EXV37-07 | `ui/pages/player-action-page.js` 新增「还价」动作 | 三步内可成交或谈崩；谈崩留 `grudge` 可见 |
| **OPV37-08** | 求医疗伤 | `surgical-triage` + EXV37-10 | 同上「求医」动作 | 拒收要有理由（没钱/没医/太重）；治疗后状态机前进 |
| **OPV37-09** | 打点行贿 | `warrant` + EXV37-06 | 同上「打点」动作 | 成功必减线索；失败必加线索（对称） |
| **OPV37-10** | 继承分家 | `dynastic-lineage` + EXV37-02 | 同上「分家」动作 | 五栏移交单完整可见；争产必须走 `contest` |
| **OPV37-11** | 兽契指令 | `beast-bond` + EXV37-03 | 同上「差遣」动作 | 三档结果（听/不听/听错）各有独立文案 |
| **OPV37-12** | 伏笔催收（作者侧） | `foreshadow-germination` + EXV37-16 | `ui/settings.js` 新增「伏笔台账」段 | 超期伏笔必须置顶；一键标记回收后离场 |

### Z3 找得到（6 项）

| 编号 | 项 | 接哪几台 | 落点 | 验收 |
| :--- | :--- | :--- | :--- | :--- |
| **OPV37-13** | 全局搜索 | 24 页签全部 | `ui/journal.js` 顶部搜索框 + 结果按页分组 | 搜「好感」必须命中所有相关页；空结果要说话 |
| **OPV37-14** | 时间轴 | `storyclock` `time-ledger` + EXV37-13 | 新增页 `timeline` | 三种时间同屏对照；纪元切换点有标记 |
| **OPV37-15** | 事件回放 | `parallel-events` + EXV37-15 | `ui/pages/player-world-page.js` 新增「这几天同时发生了什么」 | 必须按裁决后的全序排；被打断项可见 |
| **OPV37-16** | 状态差异对比 | `contrast` `store-merge` | `ui/settings.js` 新增「与上次快照比」段 | 只列变化项；无变化要明说 |
| **OPV37-17** | 使用读数面升级 | `core/usage-meter.js`（R339 已装） | `ui/settings.js` 现有读数段扩为「我常用什么/我从不打开什么」 | 冷页要给建议但**不许自动关**（只报不改） |
| **OPV37-18** | 空态与引导 | 24 页全部 | 每页空态一句「这里该有什么、怎么才会有」 | 24 页空态全覆盖（缺一即红）；文案禁内部术语 |

---

## 三、执行纪律（无人值守模式）

1. **每项一个提交单位**：`feat(v2.647.0/V37-ex01): …`，正文写「为什么既有 owner 接不住」+ 复算命令 ⇒ 读数。
2. **门禁是默认项**：每项必须配一把专锁（`tests/v37-*.js`），锁内**两向自证**（原版绿 + 破坏副本红）。
3. **不跑全量回归**（36 项完成前）。每项只跑：自己那把专锁 + 被它牵动的门禁
   （`module-registry-gate` / `dead-export-gate` / `export-contract` / `readings-v2106` / `precommit-chain-v2646`）。
4. **读数必须变**：每项前后各取一次 `node tools/face-coverage.js --grep <族>`，写进提交正文。
5. **36 项全绿后再统一收口**：升版 `2.647.0` → `version-consistency` → 全量回归 → R 归档。

## 四、批次（无人值守推进顺序）

| 批 | 项 | 主题 | 状态 |
| :--- | :--- | :--- | :--- |
| B1 | EXV37-01/02/03 + OPV37-01/02 | 关系有走向（人最先被看见） | ✅ 已收口（5/5；专锁 ex01 44/44 · ex02 43/43 · ex03 35/35；player-world 69/69；people 页两块 + 世界页第十三块） |
| B2 | EXV37-04/05/06 + OPV37-03/09 | 势力会分、会修、会追 | ✅ 已收口（5/5；专锁 ex04 38/38 · ex05 37/37 · ex06 42/42；player-action 141/141；世界页第十四块 + 打点动作） |
| B3 | EXV37-07/08/09 + OPV37-04/07 | 钱有过程 | ✅ 已收口（5/5；专锁 ex07 47/47 · ex08 44/44 · ex09 40/40；op04 71/71 · op07 69/69；player-world 78/78；资产页「价与债」+ 动作页「还价」+ 世界页第十五块「制度与修复」） |
| B4 | EXV37-10/11/12 + OPV37-05/06/08 | 身体与认知有状态 | ✅ 已收口（6/6；专锁 ex10 ✅ · ex11 65/65 · ex12 58/58 · op05 34/34 · op06 59/59 · op08 92/92） |
| B5 | EXV37-13/14/15 + OPV37-14/15 | 时间走了世界跟着变 | ✅ 已收口（5/5；专锁 ex13 30/30 · ex14 **41/41**（含 F1–F4 产品读面 + N6 负控制）· ex15 34/34 · op14 30/30 · op15 26/26；时间轴页 + 世界页同时事件块 + 地图页「路网与断点」块） |
| B6 | EXV37-16/17/18 + OPV37-10/11/12/13/16/17/18 | 叙事会催收 + 找得到 | ✅ **完成（10/10）**：三台引擎（还款期限 / 章回推进 / 干预计量）+ 七项玩家面（继承分家 · 兽契指令 · 还账按钮 · 找得到（四路检索）· 设置页还账账本 · 快照差异 · 用量自己看），专锁 ex16 37/37 · ex17 31/31 · ex18 34/34 · op10 38/38 · op11 39/39 · op12 33/33 · op13 30/30 · op16 28/28 · op17 31/31 · op18 19/19 |

> 状态列纪律：只有「专锁全绿 + 被牵动门禁全绿 + face-coverage 前后读数已取」三条同时成立才许打 ✅。
> B1/B2 的收口读数：引擎 669 / 有 ns 587 / 玩家面可见 **413** / 不可见 174（可玩类 397 / 130）；
> `--grep schism-seats` 与 `--grep pursuit-chain` 均 **0 台不可见**。
> B3 的收口读数（v2.647.0 起点；上排是 B2 收口值）：引擎 672 / 有 ns 590 / 玩家面可见 **420** / 不可见 170（可玩类 404 / 126；基础设施类 16 / 44）；读面 33 个文件 / 530 个 ns。
> 逐台 `--grep` 归零：`price-voice` · `insolvency` · `haul-risk` · `interest-face` · `far-account` · `bargain-session` · `schism-seats` · `pursuit-chain` · `institution-repair` 全部 **0 台不可见**（B3 开工前的 `institution-repair` 1 台已归零）。
> B4 中途读数（op05 落地后）：引擎 675 / 有 ns 593 / 玩家面可见 **421** / 不可见 172（可玩类 405 / 128；基础设施类 16 / 44）；读面 33 个文件 / 531 个 ns。
> `--grep injury-state` **0 台不可见**（op05 开工前 1 台）；`--grep meme-contagion` / `--grep memory-wear` 仍各 1 台，留待 op06 的「我知道什么」块接通。
> B4 读数（op06 落地后，上排是 op05 收口值）：引擎 675 / 有 ns 593 / 玩家面可见 **425** / 不可见 168（可玩类 409 / 124；基础设施类 16 / 44）。
> 逐台 `--grep` 归零：`injury-state` · `memory-tiers` · `memory-wear` · `meme-contagion` · `psyche-dissociation` 全部 **0 台不可见**（op06 开工前后三台各 1 台）。
> op08 落地读数（上排是同批 op06 收口值）：引擎 675 / 有 ns 593 / 玩家面可见 **426** / 不可见 **167**（可玩类 410 / 123；基础设施类 16 / 44）；读面 33 个文件 / 536 个 ns。
> `--grep economy` 与 `--grep injury-state` **各 0 台不可见**（op08 开工前 economy 仍有 1 台：`purse`/`charge` 两个口子没有玩家面路径）。
> op08 专锁 92 条：A 10（装载面）· B 15（渲染面：没伤不摆块 / 念四个数 / 已愈不摆按钮 / 关着与缺席分开 / 钱囊读不出来就不写那一行 / 两处伤两个按钮 / 有行分支也挂 / 零写）· D 12（引擎行为：诊金与严重度同集、表外 null、不倒挂、charge 扣对与拒绝赊账、purse 同源、treat 前进且留疤、已愈不重复计）· E 8（四条拒收理由 + 两条缺口，且四道闸有次序：没医 → 太重 → 无价 → 扣款）· F 5（回执三态）· G 10（真引擎穿页面）· H 10（**把 do-heal 分支切出来真跑**：没医 / 分诊关着 / 断肢 / 没钱 / 正常 / 钱扣了没治成 / 已愈 / 伤不在了 / 没带部位）· N 12（顺序倒置两次 / 表外给 0 / 赊账 / 洗掉疤 / 已愈也列 / 诊金写死 / 拿掉无价闸 / 放行断肢 / 不检查收款结果）。
> op08 的两个真缺口（都是**门禁先咬出来的**，不是我想到的）：① `economy.purse` 一开始只有页面代码在写、产品面零读 —— dead-export 把它判成「新增死导出」，于是补进求医块（念「你身上有 N」）并加 A10/B14/B15/G10 四条判据；② 测试用 `injuryState.setSettings` 关开关，被 o8 读成「已登记的设置口出现过期消费者」——改为注入 `settingsBus` 形态（生产里就是这条路），登记表零改动。
> 被牵动门禁（全绿）：reject-code-gate ✓（产品 733 / 码 2067 / 见证 1110 / 死表 55 / 基线 947，**零新码**）· module-registry-gate pass（文件 715 / ns 726 / 装载期边 665 / 硬边 0 / 调用期引用 1069 / 结构问题 32）· module-cycle-gate ✓（文件 763 / 提供方 806 / 读面 782 / 边 5726 = 665 + 5061 / LOAD_ORDER 699 / 环 无 / 恒等式 平）· dead-export-gate ✓（dead **2242** / uiDead 6 / dataOnly 1044 / 证据 2248）· export-contract EXIT=0 · consumer-types 513 条（重建后核对通过）· o8-consumer-gate 38/38 · loose-readings 全绿。
## 五、B5 落地读数（v2.648.0）

> 三项引擎 + 两个页面件，**五项专锁全绿 + 被牵动门禁全绿 + face-coverage 前后读数已取**才打 ✅。

### 5.1 产出

| 项 | 文件 | 行数 | 专锁 | 读数 |
| :--- | :--- | ---: | :--- | :--- |
| EXV37-13 纪元切换后果 | `engines/era-shift.js` | 224 | `tests/v37-ex13-v2648.js` | **30/30**（A 7 · D 12 · E 3 · N 4 + 4 条 N0） |
| EXV37-14 地貌重塑后路网重算 | `engines/route-recompute.js` | 189 | `tests/v37-ex14-v2648.js` | **41/41**（A 7 · D 15 · E 3 · F 4 · N 5 + 6 条 N0） |
| EXV37-15 并行事件交汇裁决 | `engines/event-collision.js` | 252 | `tests/v37-ex15-v2648.js` | **34/34**（A 6 · D 14 · E 4 · N 5 + 5 条 N0） |
| OPV37-14 时间轴页 | `ui/pages/timeline-page.js` | 239 | `tests/v37-op14-v2648.js` | **30/30**（A 9 · D 8 · E 5 · N 4 + 4 条 N0） |
| OPV37-15 同时事件块 | `ui/pages/world-collision-block.js` | 138 | `tests/v37-op15-v2648.js` | **26/26**（A 8 · D 7 · E 3 · N 4 + 4 条 N0） |

接线（六处 + 两处表）：`index.js` LOAD_ORDER（三引擎 + 两件，排在 `haul-risk` / `char-forge` 之后）·
`tests/run.js` 的 `const LOAD`（三引擎）与调用清单（五把锁）· `ui/panel.js` RENDERERS/bindBody/renderWorld/PAGES/PAGE_CAT ·
`engines/tool-diag-tables.js` OPTIONAL_EXPORTS · `tests/module-cycle-gate.js` UI_NS · `tests/export-contract.js` OPTIONAL ·
`tests/run.js` UI_NS2800。

### 5.2 face-coverage

- 全量读数（本批收口）：**引擎 678 · 有自述 ns 596 · 玩家面可见 431 · 玩家面不可见 165**（可玩类 415 / 121 · 基础设施类 16 / 44）；**读面 35 个文件 / 544 个 ns**。
- 上排（B4 收口）：引擎 675 / 593 / 426 / 167；读面 33 个文件 / 536 个 ns。
- 逐台 `--grep` 全部 **0 台不可见**：`era-shift` · `route-recompute` · `event-collision`。

### 5.3 被牵动门禁（全绿）

`export-contract` EXIT=0 · `reject-code-gate` ✓ EXIT=0（产品 736 / 码 2082 / 见证 **1121** / 死表 **59** / 基线 947，**零新码、零未分类**）·
`module-registry-gate` pass（文件 718 / ns 729 / 装载期边 668 / 硬边 0 / 调用期引用 1075 / 结构问题 32；账本按 `--update` 重生成，只增 5 条 + 计数跟位）·
`module-cycle-gate` ✓（文件 768 / 提供方 811 / 读面 **787** / 边 5759 = 665 + 5094 / LOAD_ORDER 704 / 未提供 0 / 次序违规 0 / 跨文件写 0 / 过期登记 0 / 零读 ns 定性 **28/28** / ns 面漂移 0 / 不在装载序 0 / 环 无 / 恒等式 平）·
`dead-export-gate` ✓（dead **2241** / uiDead 6 / dataOnly 1045 / test-only 628 / 证据 2247；账本 `--update` 后新增三项按 test-only 登记、消失四项收敛）·
`readings-v2106` pass（61 项；`tests/inventory-readings.json` 跟位到现场：refs 15700 / ns 739 / 成员 7368 / 死 2241/6/1045 / 仅测试 628）·
`loose-readings` 全绿（11 处字面量；`settle-v2830` 与 `opv29-z1-04` 两处散装读数跟位到 704 / 718 / 49）·
`consumer-types` 通过 · `face-coverage` EXIT=0 · `o8-consumer-gate` 38/38 · `ns-consumer-ledger-v2400` 72 项 · `impact-select` EXIT=0。

### 5.4 本批咬出来的四个坑（写下来给 B6 复用）

1. **`count` 报过滤前条数会让两条判据同时假绿**。`roads()` 的 atlas 分支原来 `count: r.roads.length`，几何边（无 `from/to`）被 filter 掉但 count 仍算它 ⇒ D2「count===3」与 E1「count===1」同时假。**过滤与计数必须同一口径**（先 `kept` 再 `count: kept.length`）。
2. **只比两次的幂等判据挡不住 50/50 随机**。ex15 的 N2 把末层改成掷骰后仍绿，因为 `idempotent()` 只裁两次；改**连裁 24 次逐字比对**后立刻变红。**负控制的强度要按被测随机的分母定**。
3. **破坏锚点必须切在可编译的整行上**。op14 的 N1 切在 `gap(` 调用与参数串之间，切出来的半截源码直接 `SyntaxError`（红的是语法不是判据）。破坏点选**单行、可独立编译**的表达式。
4. **新引擎不进 `tests/run.js` 的 `const LOAD` 就永远跑不出见证**。reject-code 先装载 run.js 的 LOAD 再跑见证，漏装一个引擎，它那 11 条码全报「见证缺失」。**新增引擎要同时进 LOAD_ORDER 与 LOAD**。

### 5.5 一个判据形态（B6 沿用）

`routeRecompute` 一度是「刀在、账本无」的零读 ns。**正确处置不是写一句「合法零读」，而是给它一个真读面** ——
放进地图页的「路网与断点」块（`roadBoard()`），再在 ex14 锁里补 F1–F4（真挂进 render 返回体 / 导出存在 / 在网报真数 / 缺席报缺口）+ N6（不读引擎即变红）。
登记 `UI_NS` 只让门禁看得见；**看得见的读边才是接线**：module-cycle 读面 786 → 787、边 5758 → 5759 就是这一条的实际增量。

> B4 开工时的门禁基线（ex10 开工前，留着对照）：dead-export-gate ✓（dead 2232 / uiDead 6 / dataOnly 1022）· module-cycle-gate ✓（文件 760 / 提供方 803 / 账本 723 / 边 5692 · 装载期 662 / 调用期 5030 / ns 面漂移 0 / 环 无 / 恒等式 平）· module-registry-gate pass（文件 712 / ns 723 / 装载期边 662 / 硬边 0 / 调用期引用 1063 / 结构问题 32）· export-contract EXIT=0 · o8-consumer-gate 38/38 · ns-consumer-ledger-v2400 pass（72）。

## 六、B6 落地读数（v2.649.0 · 十项全完成）

### 6.1 产出（三台引擎 + 两处读面 + 七项玩家面）

| 项 | 引擎 | 命题落到哪一行 | 专锁 |
|---|---|---|---|
| EXV37-16 | `engines/payoff-deadline.js`（227 行） | 埋了就要还：`deadline()` 定期限、`overdue()` 列超期（**另单列 `unmeasured`**）、`pay()` 记回收（幂等）、`read()` 汇总 | `tests/v37-ex16-v2648.js` **37/37** |
| EXV37-17 | `engines/interlude-tick.js`（179 行） | 时间走了世界跟着变：`tick({days,at,rounds})` 一次汇总三源（计息 / 伤病 / 催收），产出 `changes[]` + `gaps[]`，`summary()` 一行人话 | `tests/v37-ex17-v2648.js` **31/31** |
| EXV37-18 | `engines/intervention-meter.js`（238 行） | 玩家干预要能算账：`declare()` 记分母、`land()` 记分子（校验源在线）、`measure()` 给比率（0/0 ⇒ null）、`read()` **每轮都给分子分母** | `tests/v37-ex18-v2648.js` **34/34** |

读面接线（两条，都进了 render 返回体而不是只登记）：

- `ui/pages/timeline-page.js`：`payoffBlock()`（种子 / 期限 / 已还 / 超期 / **未定期限计数** + 超期清单带 `data-due`）+ `interludeBlock()`（天数输入 + 推进按钮 + 上次结论行）。→ op14 **30/30** 不变。
- `ui/pages/world-collision-block.js`：`interventionLine()`（这一轮落地 X / 说了 Y（Z%）· 全账 · 零干预轮数；引擎缺席**点名** `engines/intervention-meter.js`）。挂进 render 的**四条返回路径**。→ op15 **26/26** 不变。

另七项玩家面（B6 后段一次落地，全部走既有读面，不新建真源）：

| 项 | 命题落到哪一行 | 专锁 |
|---|---|---|
| OPV37-10 继承分家 | `ui/pages/player-action-page.js` `successionBlock()` + `ui/journal.js` `do-claim`：栏名栏序只认引擎的 `columns`/`labels`；争的明细念「候选 X / Y，按遗嘱」；按钮只在 `awards[k]===who` 时摆「认下」，否则明说这一栏不接你的领；无人承接念「进了彼方」 | `tests/v37-op10-v2649.js` **38/38** |
| OPV37-11 兽契指令 | 同页 `beastBlock()` + `journal.js` `orderCmdOf()` / `do-order`：阈值只认 `view().obeyAt`/`refuseBelow`；三档各说各话（照做了 / 不听+原文+反噬形态 / 听错了+它以为是什么）；账查不到就不摆按钮，**不替你现编一个忠诚** | `tests/v37-op11-v2649.js` **39/39**（含真 mini-DOM + 真点击的写链路） |
| OPV37-12 还账按钮 | `ui/settings.js` `payoffLedgerHtml()`：设置页列出种子 / 期限 / 已还 / 超期，`wa-set-payoff-out` 收结论 | `tests/v37-op12-v2648.js` **33/33** |
| OPV37-13 找得到 | `ui/journal.js` `allHit` / `searchAll` / `searchHtml` / `stripText`：四路检索（页名 / 正文 / 数据属性 / 引导语），命中带上下文而不是只给页码 | `tests/v37-op13-v2648.js` **30/30** |
| OPV37-16 快照差异 | `ui/settings.js` `snapshotDiffHtml()`：两份快照只列**变的**，没变的说「这一栏没动」 | `tests/v37-op16-v2648.js` **28/28** |
| OPV37-17 用量自己看 | `ui/settings.js` `usageWhatIUseHtml()` + `tabLabelMap()`：把「我在用什么」摆成一张表，而不是让人去翻代码 | `tests/v37-op17-v2648.js` **31/31** |
| OPV37-18 空态与引导 | `journal.js` `EMPTY_GUIDE`（24 页）+ `GUIDE_INTERNAL` 黑名单 + `emptyGuide()`，**接进 `empty()` 本身**（不是页面尾部拼一行） | `tests/v37-op18-v2649.js` **19/19** |

### 6.2 face-coverage（B5 → B6）

- 引擎文件 678 → **681**（十项落地后不变：七项玩家面全走既有读面，**没有一台新引擎** —— 这正是铁律 7 的效果）。
- 有自述 ns 596 → **599** · 玩家面可见 431 → 434 → **437** · 不可见 165 → 162。
- 分族：可玩类 415/121 → 418/121 → **421/118** · 基础设施类 16/44（不变）。
- 读面 35 文件 / 544 → 547 → **550 ns**。
- `--grep successionBlock` / `beastBlock` / `emptyGuide` 均 **0 台不可见**：新块挂进的是 render 的**全部返回路径**（有行 / 空表两条都挂），不是其中一条。
- `--grep payoff-deadline` / `interlude-tick` / `intervention-meter` 均 **0 台不可见** —— 三台都是「接线时就已经被读到」，不是先登记后补读。

### 6.3 被牵动门禁（全绿）

`export-contract` EXIT=0（chars **44452** ＝ frozenChars 44452，drift 0）· `reject-code` ✓ EXIT=0（产品 **739** / 码 **2096** / 见证 **1134** / 死表 **60** / 基线 947 —— **十项落地未新增一个静默码**）· `module-cycle` ✓ MC=0（文件 **771** / 提供方 **814**（账本 732）/ 读面 **790** / 边 **5779** → **5788**（装载期 674 / 调用期 5114）/ LOAD_ORDER **710** / 定性 28/28 / 漂移 0 / 环 无 / 恒等式 平）· `module-registry` ✓ MR=0（`--update` 后跟位）· `dead-export` ✓ DE=0（dead 2241 / uiDead 6 / dataOnly 1045 → **1044** / 证据 2247）· `readings-v2106` ✓ **pass 61 项**（refs 15726 → **15746** / ns 739 / 成员 7368）· `ledger-audit` ✓ **LA=0**（四道全 PASS：module-registry / module-cycle / sync-hardcoded（`readingsDrift:[]`）/ export-contract / UI_BINDINGS 100%）· `loose-readings` ✓ 全绿（`settle-v2830.js` 55 / `opv29-z1-04-v2529.js` 46/46）· `consumer-types` 0 · `o8-consumer-gate` 38/38 · `ns-consumer-ledger` 72 项 · `impact-select` EXIT=0。

### 6.4 本批咬出来的四个坑

1. **新引擎要同时进两处装载清单**：`index.js` 的 `LOAD_ORDER` 与 `tests/run.js` 的 `const LOAD`。只进一处 ⇒ 引擎在 reject 进程里根本没被加载，见证永远「跑不出」，而红报告只会说「码没有归属」——**归因指向错的地方**。
2. **`tests/run.js` 的 `const LOAD` 行带行内注释**（`'engines/x.js',   // 注释`，两空格缩进）。按四空格无注释写锚点 ⇒ `count=0`，脚本断言当场拦住。锚点必须逐字对，包括注释。
3. **`--update` 账本必须连带跟位散装读数**：`settle-v2830.js` / `opv29-z1-04-v2529.js` 里有 4 处硬编码读数（两处 `a()` 条件、两处注释、`eager.length`），不跟位 ⇒ `loose-readings` 红，而它红的位置与被改的账本**看起来无关**。
4. **`inventory-readings.json` 的键集合必须与 `readings.js` 的 `FIELDS` 一字不差**：跟位脚本先 `assert` 键集相等、再按旧键序写回，否则「跟位」会悄悄把某个读数族从台账里挤掉。

### 6.5 见证侧的一次判断（写下来给后面复用）

`payoff-deadline` 里 `nothing-to-set` 这档 **结构上不可达**（走到该行时 `targets` 必非空，而每条 target 要么进 `set` 要么进 `skipped`）。处置不是删掉，而是**进死表并钉住前提**：`anchor` 钉在 `(skipped.length ? skipped[0].reason : 'nothing-to-set')` 这行上，`why` 写清「两空不可同现」。哪天有人把 `targets` 的构造改了（比如 `all:true` 时按 status 预过滤），`anchor` 失效 ⇒ `deadLeak` 叫醒 —— 这正是死表存在的意义：**删了就没人知道这里原本有一道防御**。

另：13 个码的见证全部自带**内存 store**（只实现引擎真正用到的 `get` / `transact`），因为三台读的都是存档里的树与账，而 reject 是共用进程、存档早被前面上百条见证搅成混合态 —— 拿现场存档当夹具，「跑得出」就依赖执行顺序。**换掉的只是存档，不是引擎**：被测的仍是真引擎真判据。

### 6.6 B6 收口（十项 10/10）

**十把专锁全绿，无一把是「改判据凑绿」**：ex16 37/37 · ex17 31/31 · ex18 34/34 · op10 38/38 · op11 39/39 · op12 33/33 · op13 30/30 · op16 28/28 · op17 31/31 · op18 19/19。十把锁**各自带负控制**（N1 断锚点恰中 1 次 · N2 改文案必红 · N3 拆产品必红 · N4 假数据不冒充真读数），三把新锁已登记进 `tests/run.js`。

十项落地后**引擎总数 681 一台没涨** —— 七项玩家面全走既有读面（`inheritanceEvent.view()/read()`、`beastWill.view()/read()`、`beastBond.read()`），一处新真源都没立。这是铁律 7 在这一批里最直接的读数。

#### 后段咬出来的三个坑（都值得复用）

1. **计划稿的落点会错，必须现场核对导出面**。OPV37-10 计划写「接 `dynastic-lineage`」，可那台只导出 `bindLineage`/`conveneSuccession`/`claimPrivilege`/`reset`/`getSettings` —— **一个读口都没有**；而 `inheritance-event.js` 头注第 26 行明写「**不写血脉拓扑**：dynastic-lineage 的父子关系一个字都不动（那台是结构账，本台是事件账）」。硬接就是给「谁是谁家的人」立第二个真源。改接 `inheritanceEvent.view()` / `read()`。**教训：计划里写的「接某台」只是意图，能不能接要看那台的导出面，以及它自己怎么划边界。**
2. **`view()` 只给「最近一次」，拿它连测多档是假测**。`beastWill.view()` 每头兽只吐 `last`，所以「一头兽连下三令看三档判决」三档里会有一档恒缺 —— 这不是产品缺文案，是夹具错。必须**三头兽各占一档**（灰=refuse 15 freeze / 独眼=misread 40 / 三眼=obey 65）。同类还有：`view().count` 是**兽的头数不是令的条数**（拿它数令永远得 1，假红），令的条数只在 `read({beast}).count` 上；`read()` **不吐 `claimedAt`**（认领真落账只能看账 `store.get().inheritanceEvent.items[id].claimedAt`）；`view()` **不含 `backlash`**（不听还得判咬人/逃走/僵着，只能在 `read().last.backlash` 上取）。**读面故意省掉的字段，是它划的边界，不是它漏了。**
3. **空态引导要接在 `empty()` 出口上，不是页面尾部拼一行**。第一版接在 `render` 尾部（`if (!allHit && looksEmpty(html)) html += emptyGuide(...)`），19 条判据里 `D4c` 报「实 1 页跳了」—— 因为有些页的空态走的不是那一条 `return`。改成接进 `empty()` 本身（`'<div class="wj-empty">' + esc(t) + '</div>' + (allHit ? '' : emptyGuide(pref.tab))`）后 24 页只要走 empty 就都带上，`looksEmpty()` 一并删掉。**判据「逐页扫」而不是「抽查两页」，才逼出了这个改法。**

#### 另外两处真缺口（不是本批功能，是本批照出来的）

- `dead-export` 报 **DE=1**：`beastBond.bond` / `beastBond.register` 的 `tref` 证据失实（账本 8/13，复算 9/17）—— 新锁开始调它们。`--update` 后 DE=0。
- `ledger-audit` 报 **FAIL UI_BINDINGS**：新控件 `wa-set-payoff-out`（OPV37-12）与 timeline 页四枚（`wa-tl-refresh` / `wa-tl-gaps` / `wa-tl-interlude-run` / `wa-tl-interlude-days`，B6 引擎侧接时间轴页时漏登记）不在 `engines/tool-diag-tables.js` 的守卫表里。补登后 100%。**新控件「渲染出来」不等于「被登记」——守卫表是独立账。**
- `ledger-audit` 报 **FAIL export-contract**（`chars 44452` vs `frozenChars 43726`）：`tests/run.js` 里的 `const FROZEN2800 = …` 未跟位。跟位后 drift 0。**`export-contract` 这道闸的冻结值有两份：`tests/export_contract.txt` 与 `tests/run.js` 里的常量，改一处不够。**

## 七、V37 收口（v2.650.0 · 36/36）

**36 项全部交付**：18 台引擎（EXV37-01～18）+ 18 项玩家面（OPV37-01～18），六批。
表内状态列三条纪律（专锁全绿 · 被牵动门禁全绿 · face-coverage 前后读数已取）逐批成立。

### 7.1 收口读数

- 引擎 **681**（V37 前 669 → 681，+12 台；B1–B6 每批的净增都是真引擎，玩家面一律不新建真源）
- 玩家面可见 **437** / 不可见 **162**（V37 前 413 / 174）· 可玩类 **421/118** · 基础设施 16/44
- 读面 35 文件 / **550 ns**（V37 前 530）
- `reject-code` RJ=0（739/2096/1134/60/947）· `module-cycle` MC=0（边 5788，环 无）· `module-registry` MR=0
- `dead-export` DE=0（dead **2260** / uiDead 6 / dataOnly **1052** / 证据 **2266**）· `readings-v2106` pass 61（refs **15768** / ns **745** / 成员 **7404**）
- `export-contract` EXIT=0（**44573** ＝ 冻结值，两份冻结值同步）· `ledger-audit` LA=0 · `face-coverage` FC=0 · `impact-select` IS=0
- `version-surface-gate` **pass 14** · `version-consistency` **24 项全过**

### 7.2 升版（2.646.0 → 2.650.0）

逐项提交的标号已用到 2.649.0，manifest 却停在 2.646.0（升版只在收口做）⇒ 收口版取 **2.650.0**，
不回退已用过的标号。九类锚点一次对齐：manifest / `index.js` VERSION / 账本 version /
`run.js` `__wantPin293` / BUILD_ID / 39 台 `engines/player-*.js` / 25 条 s3 白名单 /
12 处 VERSION 交替段 / 本文件状态列。

清掉两条**收口前就存在的**旧账：`version-surface-gate` 三条白名单停在 2.645.0（N4 同红）；
`version-consistency` 的 BUILD_ID 早于 VERSION 引入提交。

### 7.3 全量回归（收口后重跑）

- `node --max-old-space-size=8192 tests/run.js` ⇒ **`status: passed` · `code 0` · 通过 52 / 失败 0** · 187 节 · `fullRun: true` · 约 28 分钟 · `signal: null`。
- 第一次跑的日志咬出一处真缺口：**六台引擎（era-shift / event-collision / route-recompute / interlude-tick / intervention-meter / payoff-deadline）漏进 `engines/tool-diag-tables.js` 的 `MODULE_EXPORTS`** —— 装载面登记了、诊断面看不见。补登记 + 连锁跟位（ns 745 / 成员 7404 / refs 15768 / dead 2260 / chars 44573 / 三本台账版本词）后重跑，「诊断清单覆盖全部磁盘模块」由 ✗ 转 ✓。
- **仍在的一条 ✗（如实登记，不写成全绿）**：「模块装载清单零缺失」。静差 0（745 条 ns 全部有 `WA.<ns> =`），红在无头环境下宿主模块不加载这一档 —— **收口前即存在**，属环境缺席；`run.js` 的硬判据（脚本 rc / `failures[]`）不受它影响。
- 真宿主验收项（需真 SillyTavern 实例）不在本仓可决范围内，以 `run.js` 的跳过清单为准。
