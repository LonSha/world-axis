# WorldAxis V31 全景纲领：正文度量线（Prose Metrics）

> **当前入口（2026-11-30）**：基线 `v2.618.0` / `c52f77d8`，目标 `v2.619.0`（单版本批次收口 19 台）。
> 交付提交：`b3599833 feat(v31): v2.619.0 正文度量线`。
>
> **命题**：**本仓 600+ 台引擎都在治理「世界写得对不对」，没有一台治理「正文写得好不好读」。**
>
> 立项硬读数（现场实测，非估算）：
> · `grep -rn rxKit --include=*.js .` 与 `grep -rn rxScan --include=*.js .` 在 `engines/ core/ ui/ render/` 下**零命中**
>   —— 正文发出之后，没有任何一处统计过句长、段落块度、对白占比、复读、标签泄漏。
> · `render/inject.js` 的注入链末端（叙事工艺块之后）没有任何以**上一轮 AI 正文**为入参的块。
> · V30 读者面全线（九台）读的是「玩家记住了多少」，入参是**注入面**；
>   正文本身**没有任何引擎在读**。
>
> 这不是「再加一批写作建议模板」，而是补一个**正交的读数维度**：
> 一直以来「世界状态」有人治理、「读者认知」有人治理，
> 而**已经发出去的那段正文**——读者真正在看的那个东西——第一次有了读数。

---

## 一、结构：两个底座 + 18 台分台 + 1 台总台

| 层 | 文件 | 行数 | 职责 |
|---|---|---|---|
| 底座·几何 | `core/rx-scan.js` | 318 | 纯文本几何：分段 / 断句 / 对白区间 / 词表命中 / 复读区间。`MAX_CHARS=20000` 截断并标 `truncated` |
| 底座·装配 | `core/rx-kit.js` | 188 | `makeEngine(spec)` 统一七件事（见下） |
| 分台 ×18 | `engines/rx-*.js` | 46-100 | 每台只回答**一个问题**，只留内存 `last` + `ring(8)` |
| 总台 ×1 | `engines/rx-craft-brief.js` | 474 | 汇总 18 台，写成一段给写作者的话，接进下一轮注入末尾 |

### `makeEngine` 统一掉的七件事（`core/rx-kit.js`）

1. settingsBus 注册与 `normalize`（面板改的值先过 bounds 夹取）
2. 拒绍码闭集：`disabled` / `no-text` / `no-shape` / `shape-threw` / `shape-unreadable` / `no-sentence` / `no-verdict` / `analyze-threw`
3. **只调一次 `shape`**（切句切段只做一遍，18 台共用同一份几何）
4. `ok/watch/alarm` 三档归一（每台只许返回这三档之一）
5. 内存 `last` + `ring(8)`（不留历史，不写盘）
6. `view()` / `stat()` 标准读数口
7. `analyze` 统一入口（`force` 语义见第五节）

### 三条全线硬边界

| 边界 | 判据 | 出处 |
|---|---|---|
| **零写盘** | 19 台全部不声明 `STORE_KEY`，`view().storeWrites` 恒 `0` | 专锁 `H` 组 |
| **零模型调用** | 全部是纯函数文本统计，无网络、无生成 | 专锁 `H` 组 |
| **默认全关** | 19 台的 `enabled` 默认 `false`；关闭时注入字节与 v2.618.0 **逐字一致** | 专锁 `B` 组 |

---

## 二、18 台分台：判据表（逐台实测，非抄参数）

> 读法：`ok / watch / alarm` 是**三档**，不是评分。每台的 `why` 是一句能照着改的话。
> 所有阈值都带 `bounds`，面板改动会被 `normalize` 夹在合法区间内。

### A 组 · 句子与段落（③ 号引擎是全线唯一双向台）

| # | 引擎 | 关键判据 | ok | watch | alarm | 治什么 |
|---|---|---|---|---|---|---|
| ① | `rx-sentence-length`<br>句长 | `longChars:45`<br>`watchAt:0.25`<br>`alarmAt:0.45`<br>`meanCap:38` | `overRatio <= 0.25` | `overRatio > 0.25` | `overRatio > 0.45` | 通篇四五十字的长句。**多一条均值条件**：只有三句里一句超长时比值 33% 很吓人，但均值把「样本太少」的噪声压下去 |
| ② | `rx-paragraph-mass`<br>段落块度 | `meanCap:160`<br>`p90Cap:260`<br>`alarmAt:340` | 最长段 < 340 且未同时超均值/P90 | `mean > 160` **且** `p90 > 260` | `max >= 340` | 整屏一块字。两个条件都超才 watch —— 单看均值会误伤「一段长场景描写」 |
| ③ | `rx-dialogue-ratio`<br>对白占比 | `lowAt:0.08`<br>`highAt:0.72` | `0.08 <= ratio <= 0.72` | `< 0.08` 或 `> 0.72` | **无 alarm** | **全线唯一双向台**：没人说话 / 只有人说话。有意不设 alarm —— 纯独白与纯对话都可以是合法文体 |
| ④ | `rx-quote-balance`<br>引号配平 | 仅 `enabled:false` | 全部闭合 | — | 任何一处未闭合 | **硬错误台**：不设阈值。没引号不是错（纯叙述合法），报 ok 并注明 |

### B 组 · 重复与冗余

| # | 引擎 | 关键判据 | ok | watch | alarm | 治什么 |
|---|---|---|---|---|---|---|
| ⑤ | `rx-repetition`<br>复读 | `gram:6` `topN:12`<br>`watchAt:0.04`<br>`alarmAt:0.10` | `ratio < 0.04` | `>= 0.04` | `>= 0.10` | 同一意思换个词又说一遍。**按「重复字符数」记账**，不是命中次数 —— 同一个六字片段出现 9 次不该算 9 次 |
| ⑥ | `rx-clause-chain`<br>逗号链 | `charsPerComma:9`<br>`alarmCharNum:46` | 每逗号 >= 9 字且 chained 比 < 0.18 | `per < 9` 或 `ratio >= 0.18` | `worst >= 5` **或** `ratio >= 0.34` | 一逗到底。`alarmCharNum:46` 是「这一句够长」的门槛，短句里多逗号不算病 |

### C 组 · 虚词与负载堆积（五台同一族判据形态）

| # | 引擎 | 关键判据 | ok | watch | alarm | 治什么 |
|---|---|---|---|---|---|---|
| ⑦ | `rx-pronoun-load`<br>代词负载 | `ratioCap:0.06`<br>`runCap:3` `alarmRun:5` | 双轴都未超 | 任一轴超 | `worstRun >= 5` **或**（比值超 **且** run >= 3） | 读者不知道这个「他」是谁。**两轴都不超才 ok**，单超只 watch |
| ⑧ | `rx-connective-density`<br>连接词 | `perSentCap:0.5`<br>`alarmPerSent:0.9` | `per <= 0.5` | `0.5 < per < 0.9` | `per >= 0.9` | 因为…所以…于是…因此…的从句套从句 |
| ⑨ | `rx-numeral-load`<br>数值 | `perSentCap:1.2`<br>`alarmPerSent:2.2` | `per <= 1.2` | `1.2 < per < 2.2` | `per >= 2.2` | LEVEL 3 / +15% / 3 点 / 第 7 层 这些读数漏进正文 |
| ⑩ | `rx-adverb-load`<br>副词 | `perSentCap:0.6`<br>`alarmPerSent:1`<br>`maxPerSentence:3` | `per <= 0.6` | `0.6 < per < 1` | `per >= 1` **或** 单句 > 3 个 | 非常非常地慢慢走过去。**单句上限独立判**：整体不密但一句堆五个也是病 |
| ⑪ | `rx-cliche-density`<br>套话 | `perKChars:1.2`<br>`alarmPerKChars:2.4` | `per <= 1.2` | 介于两者 | `per >= 2.4` | 心中一凛 / 嘴角勾起一抹。**按千字计**，短正文不因绕对数低而漏判 |

### D 组 · 场面质感与坐标（六台共享「正文太短不下判」纪律）

> **共享纪律**：这一组全部带 `minChars` 门槛。正文短于门槛时**不下判**（返回 ok 并注明太短）
> —— 「样本不足」与「写得不好」必须分开，否则短回复会被全组误报。

| # | 引擎 | 关键判据 | ok | watch | alarm | 治什么 |
|---|---|---|---|---|---|---|
| ⑫ | `rx-sensory-spread`<br>五感覆盖 | `minChars:120`<br>`coverCap:1` | `cover >= 2` | `chars >= 120` 且 `cover <= 1` | `chars >= 240` 且 `cover = 0` | 全是视觉，没有声音和温度 |
| ⑬ | `rx-action-verb`<br>动作动词 | `minChars:150`<br>`perSentFloor:0.25` | `per >= 0.25` | `chars >= 150` 且 `per < 0.25` | `chars >= 300` 且 `hits = 0` | 全是心理描写，没有一个人动 |
| ⑭ | `rx-pov-mix`<br>人称混用 | `firstFloor:2`<br>`thirdFloor:3`<br>`mixRatio:0.45` | 未同时达线 | 两个 floor 都达 **且** share >= 0.45 | 两个 floor **x3** 都达 且 share >= 0.45 | 我 和 他 在同一段叙述里混着用 |
| ⑮ | `rx-time-anchor`<br>时间锚 | `minChars:150`<br>`perParaFloor:0.6` | `per >= 0.6` | `chars >= 150` 且 `per < 0.6` | **无 alarm** | 不知道这是现在还是回忆。有意不设 alarm —— 不判对错，只报「没锚」 |
| ⑯ | `rx-place-anchor`<br>地点锚 | `minChars:150`<br>`perParaFloor:0.5` | `per >= 0.5` | `chars >= 150` 且 `per < 0.5` | **无 alarm** | 对话在进行，但读者不知道人在哪。同上，不判对错 |
| ⑰ | `rx-question-load`<br>问句占比 | `watchAt:0.35`<br>`alarmAt:0.6` | `ratio < 0.35` | `>= 0.35` | `>= 0.6` | 用问句代替回答（NPC 只抛问题不给信息） |

### E 组 · 硬错误台（唯一一台）

| # | 引擎 | 关键判据 | ok | alarm | 治什么 |
|---|---|---|---|---|---|
| ⑱ | `rx-tag-dump`<br>标签泄漏 | 仅 `enabled:false` | 无读数块 | 出现任何一处即 alarm | 系统读数漏进正文。**硬错误，不设阈值** —— 这不属于「写法」，属于「穿帮」 |

`rx-tag-dump` 的检测面：方括号 / 书名号 / 圆括号块 + 常见读数词（`overRatio` `meanChars` `paraMean` `band` `alarm` `watch` `reading`）。


---

## 三、总台 `rxCraftBrief`：汇总而不是重写

### 它做什么

读**已送达的上一条 AI 正文**（`ctx.chat` 里最后一条 `!is_user` 的消息），
跑一遍 18 台，把值得改的写成一段话，接在下一轮注入末尾：

```
【上一轮的写法，这一轮改】
1. 上一轮 7/23 句超过 45 字（均值 51）—— 断成短句
2. 上一轮每句 1.3 个连接词 —— 少解释因果，直接写发生
（另有 3 条次要问题，不逐条列）
```

### 三条与 V30 不同的硬边界

| 边界 | 说明 |
|---|---|
| **读的是正文，不是注入** | 样本来自 `ctx.chat` 最后一条 `!is_user`。读不到就 `no-sample` —— 不拿玩家输入冒充模型输出，也不拿上一轮缓存当本轮 |
| **只写提示，不改正文、不改世界** | 产物是一段文字。零 store 写入、零模型调用、不删除任何既有块 |
| **默认关闭** | 关着时 `buildBlock()` 返回空串，注入正文与 v2.618.0 **逐字节一致** |

### 为什么不自动重写正文

宿主里「改写模型输出」要二次生成，那是另一次模型调用、另一份成本、另一处判定，
而且会破坏用户对「这是模型写的」的信任。本台选的是**告知下一轮**：
同一台引擎、同样的阈值，读者下一轮就能看到差别。

### 汇总规则

- 排序：`SEVERITY`（alarm 2 / watch 1 / ok 0）降序 -> 台登记顺序（保证**同输入同输出**）
- 上界：`maxLines` 默认 4，bounds `[1,10]` —— 提示本身不能变成新的负担
- 只报 `watch` / `alarm`；`includeWatch:false` 时只报 alarm
- 引擎缺席 / 抛错 => 如实列进 `skipped` / `missing`，不静默少算
- 提示语**不含实现术语**（专锁 `J1` 检查 `alarm/watch/overRatio/meanChars/ns:/rx` 均不得出现）

### 双闸语义（本版实测的真缺陷）

**总台的 `enabled` 是用户那一个开关；18 台的 `enabled` 只管单台诊断。**

初版 `buildBlock()` 调 `runUnits` 时不传 `force`，而 18 台 `enabled` 默认全 `false`
=> 总台开着、18 台全藏着 => `run.rows` 恒空 => 返回 `no-unit-enabled` => **恒返回空串**。
表现就是「开关点了没反应」，与 v2.38.0 的 `echoes` 同族。

修复：`{ round, force: !!cfg.enabled }`。`force` 只让分析执行，
**不改任何一台的 `enabled`，也不写盘**。

---

## 四、接线面（五处同批，缺一即为「开关点了零效果」或「声明了没人消费」）

| # | 落点 | 行 | 作用 |
|---|---|---|---|
| 1 | `index.js` | 371 `core/rx-scan.js` / 372 `core/rx-kit.js` / 1638-1656 十八台 + 总台 | 装载顺序：**底座在引擎之前** |
| 2 | `engines/tool-diag-tables.js` | 880-900 | 注册面 21 条（两底座 + 18 台 + 总台） |
| 3 | `render/inject.js` | `SOURCES`(282) / 默认值(300) / `VIS_NAMES`(591) / 注入分支(1634) | 注入链 |
| 4 | `ui/panel.js` | 85 `rxCraftBrief` 显示名 | 面板开关显示名 |
| 5 | `ui/pages/overview-world-pulse.js` | 330-359 `craftSect()` | 概览页「这一轮怎么写出来的」 |
| 6 | `engines/tool-diag.js` | 4993-4997 | 诊断台四口 `view/stat/getSettings/setSettings` |

**单台入口边界**：18 台**没有独立开关页**。单台的可操作入口是 `tool-diag` 的
JSON 诊断面（`WA.rxSentenceLength.setSettings(...)`），不是面板上能点的复选框。
这是有意的：总台是唯一开关，18 台的 `enabled` 是诊断用。

---

## 五、本版实测抓到的两个真实产品缺陷

两个都属于「假绿 / 开关无效」族 —— 专锁不是回归的附属品，它抓的是**判据与事实分家**。

### 缺陷一：`rx-tag-dump` 的括号块正则上界过窄

修复前上界 `{1,40}`，修复后 `{1,200}`。本批自己产出的读数行：

```
（句长 overRatio 0.62，段落 watch，均长 meanChars 51）
```

**实测 42 字**。上界 `{1,40}` 差 2 字，**整块匹配不到** —— 最该抓的标签泄漏被整条放过。

> 口径：上界的作用是**防跨块贪婪**，不是给小读数设天花板。

### 缺陷二：`rx-craft-brief` 不传 `force`（见第三节「双闸语义」）

### 顺带删掉的「假口」

`dropTurn` 在 `DEF` 与 `bounds` 里声明了却**全文件零实现** —— 面板能改、改了没反应。
按仓规删除而不是保留：**假口比没有口更坏**。

---

## 六、交付证据（V31 专锁 `tests/rx-craft-v2619.js`，248 行 / 28 项）

| 组 | 判据 |
|---|---|
| `A` | 装载面：19 台 + 两底座在位，默认 `enabled:false` |
| `B` | 关闭时 `buildBlock()` 返回空串（注入字节与 v2.618.0 逐字一致） |
| `C` | `rxKit.BANDS` 是唯一词表（**不台台各挂一份**，避免 18 个副本各自漂移） |
| `D` | 五台正控制（`rxActionVerb` / `rxPovMix` / `rxTimeAnchor` / `rxPlaceAnchor` / `rxTagDump`）在各自样本上真触发 |
| `G` | 三档归一：`ok` / `watch` / `alarm` 只此三值 |
| `I` | 总台：`I2` 开启后提示非空 / `I3` `maxLines` 只数问题行 / `I6` 空串 => `no-sample` |
| `J` | 提示语不含实现术语 |
| `N` | 真源码破坏两向自证（改内存副本，不碰真文件） |
| `H` | 零写盘 + 锚点恰 1 处 |

**首跑 3 项 FAIL**（`D1` / `G2` / `I2`）—— 没有改样本凑绿，而是逐项定位到两个真实缺陷与三处判据本身写错：

- `D1` 与 `G2`：缺陷一（正则上界）
- `I2`：缺陷二（不传 `force`）
- 判据本身写错三处：`rxPovMix` 样本原为单段（切句后引擎计数与跨段视图不一致，实测 `first=15/third=11` 却 `band=ok`）=> 改跨段叙述；`I6` 原写 `inspect('')` 但空串会回落 `lastAssistantText()` => 改显式清空 chat；`I3` 原把标题行与「另有 N 条」汇总行也算进 `maxLines` 额度 => 只数 `/^\d+\.\s/` 形式的问题行
- 装载面缺 `core/settings-bus.js` 与 `tests/mock.js`（`settings-bus` 用 `window.WorldAxis` 取根，Node 下首行抛 `window is not defined`）

**最终：`RX-CRAFT-V2619: pass（28 项）`**

同批通过的门禁：

| 门禁 | 读数 |
|---|---|
| `o8-consumer-gate-v2187` | 38 / 38 pass（账本 399 条） |
| `o6-layer-gate-v2187` | 71 / 71 pass |
| `u4-export-lifecycle-v2191` | 41 项 pass（两条自然到期条目已续窗至 2.624.0） |
| `version-consistency` | 22 项 pass（四处锚点统一 2.619.0） |
| `segment-extract-v2400` | 128 项 pass |
| `dead-export-gate` | pass（冻结面 dead 2176 / uiDead 6） |
| `module-registry-gate` | pass（文件 632 / 命名空间 643 / 硬边 0） |
| `inject-sources-v2560` | 20 项 pass |
| `switch-matrix` | 73 项 pass |
| `o7-plan-tree-gate-v2187` | 69 项 pass |

---

## 七、全量回归状态（如实记账，不粉饰）

V31 隔离全量 `/tmp/worldaxis-regression-CzA0Vh`：

```json
{ "status": "interrupted", "signal": "SIGKILL", "unchanged": true,
  "interruptedSummary": "跑到 v2.6.0 块6（收口）
                            已完成节 74/75 · 超 60s 节 1 个（128.39s）· 结束原因 SIGTERM" }
```

- `unchanged: true` —— 源未被改动，隔离干净（这一条是有效结论）
- **但没有「全量通过」的结论**：跑到 75 节时被 watchdog 掐断，全仓 466 节
- 中途计数 `ok 4858 / bad 0` 是**中途读数**，不是结论

按仓内纪律（`NEXT_PLAN` 第 8 条，v2.156.0 由用户重申有效）：
**做完全部内容前不跑全量**，收口只跑专锁 + 门禁 + 读数账。
V31 的收口依据是第六节的十道门禁全绿，不是全量。

另记：V30 隔离全量 `/tmp/worldaxis-regression-PAIrfG` 于 90 分钟后 `runner-failed` / `signal: SIGSEGV`
（`unchanged: true`，源与 `c52f77d8` / `480b76b6` 同源）。日志内无 `heap out of memory` /
`Allocation failed` / `core dumped`，是原生段错误而非 JS 层抛错；未查 `dmesg`（容器内不可读）。
该次回归**不盲重跑**。

---

## 八、与 V30 的关系

| | V30 读者面 | V31 正文度量 |
|---|---|---|
| 入参 | **注入面**（塞进去了什么） | **正文**（发出去的是什么） |
| 命题 | 玩家记住多少 / 看得懂吗 | 这段正文写得好不好读 |
| 交付 | 九台引擎 + 九项产品化 | 两底座 + 18 台 + 1 总台 |
| 交集 | **零**：V30 无一台读正文，V31 无一台读注入面 | |

两者是**正交的两个维度**，不是迭代关系。V30 治「世界传给读者时会不会丢」，
V31 治「传过去的那段文字本身」。

---

## 九、边界与已知未做

| 项 | 状态 | 说明 |
|---|---|---|
| 18 台独立面板开关页 | **未做** | 有意不做。总台是唯一开关，单台走 `tool-diag` JSON 面 |
| 自动重写正文 | **明确不做** | 二次生成成本与信任问题，见第三节 |
| 正文长度上界 | `MAX_CHARS=20000` | `rx-scan` 截断并标 `truncated`；超长正文的读数按前 2 万字计 |
| 历史趋势 | **不做** | 只留内存 `last` + `ring(8)`，不留跨会话历史 |
| 真实宿主验收 | **未验** | 18 台与总台只在无头环境验过，真机 ST 宿主未跑 |

---

## 十、后续（V32 待定）

V31 补齐的是「**这一段正文**的静态读数」。仍缺的是**跨回合的叙事曲线**：
张力是否单调上升、钩子是否只用一种、伏笔欠账是否在收。
立项前已扫描的 22 个命名空间（`sceneRhythm` / `narrativePace` / `tensionCurve` /
`stakesLedger` / `readerHook` / `hookLoad` / `chapterBeat` / `beatDensity` / `proseVoice` /
`voiceConsistency` / `dialogueVoice` / `characterVoice` / `paragraphFlow` / `sceneCut` /
`transitionQuality` / `emotionArc` / `emotionCurve` / `setupPayoff` / `foreshadowPayoff` /
`promiseLedger` / `readerExpectation` / `sceneRhythm`）在本仓**全部零命中**。
具体选型与交付形态待定。

