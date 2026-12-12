# V41 主计划 —— 正文与插件的边界（已交付）＋ 世界书候选层（第一批已落地，C1–C11 未开工）

状态：§1 已交付（v2.655.0）｜§2 设计定稿、代码零行｜§3 §4 为本轮现场记录
版本：`index.js VERSION = 2.655.0`（manifest 同点）
相关 note：
- `.agents/notes/proposed/architecture/2026-12-11-one-way-boundary-and-switch.md`
  （Status 仍为 `proposed`：§1 的决策已落地，但同一篇里 §2 世界书候选层尚未开工 —— 整篇转 implemented 会谎报）
- `.agents/notes/proposed/process/2026-12-11-regression-death-evidence.md`（两趟回归死因的现场证据：`ResetStdio` / EBADF，不是内存）

---

## §0 一句话

**正文是唯一事实源，插件只读；插件 → 正文 只有一个物理入口，且开多大由玩家决定。**

这条不是新机制，是把一件本仓一直在做、但从未成文也从未被守住的事写成判据：
全仓静态扫描证明生产面**零改正文**，但「今天没人写」不等于「写不进来」——
V41 的第一件事就是把它变成会红的锁。

---

## §1 已交付：边界开关（v2.655.0）

### 1.1 三档

`wa.boundary.mode`（localStorage `worldaxis_boundary_mode_v1`，默认 `facts`）

| 档 | 名称 | 投什么 | 默认 |
|---|---|---|---|
| `off` | 只读账房 | 一条都不投；**显式写空串清槽**；账照记、面板照显示 | 可切 |
| `facts` | 事实供给 | 只投「已经发生过的事」 | **是** |
| `facts+hints` | 事实与暗线 | 额外投「尚未发生 / 待兑现」的六类方向感块 | 可切 |

`BD_HINT_LABELS`（六条，逐条在注入链里真有 `source:` 生产点）：
`长线伏笔` `因果结算` `暗线阶梯` `该来的事` `说好的事` `悬念簿`

### 1.2 闸门位置（行号硬约束）

`render/inject.js · applyInjections`：

```
ctxInj.forEach(...)               ← 全部 items 生产点结束
  ↓  闸门（bdFilter + echo + off 清槽）
let finalItems = items;           ← 唯一被投真源
  ↓  预算裁决 / 分档 / 使用面读数
setExtensionPrompt('WorldAxis', …)  ← 唯一送达点
```

三条理由（代码注释里同样写着）：① 闸门早一行 ⇒ 未筛项绕过开关；② 晚一行 ⇒ 读数统计
「试图注入」，与 v2.646.0 口径矛盾；③ off 档**不是 early-return** —— 探测（dirtyKeys /
probeDefault / 台账窗口）在函数尾部，提前返回会把「关了开关」变成「插件没在跑」。

### 1.3 照构画（ST-SevenDaysCal）的三条口径

| 构画的做法 | 出处 | 我们的落地 |
|---|---|---|
| 关档时 `setExtensionPrompt(key, '')` 显式清槽，而不是「不调用」 | 四个 `createXxxInjectionController` 的 `clear()` + `applyPluginEnabled(false)` | `bdClearLanded(c)` + `setBoundaryMode('off')` 里同步 `uninject('boundary-off')` |
| 记账与注入是两个开关 | `ledgerCaptureEnabled !== true \|\| ledgerInject !== true` | `off` 只停注入：记账、面板、存档全部照旧 |
| `get echo(){ return r }` 留本轮读数 | 每个 controller 都有 | `boundaryEcho()` → `{mode, supplied[], suppressed[], cleared, at}` |

**没有照抄的一处**：它按源逐个开（十来个源）。本仓 180 个源，逐源开关等于没有开关 ⇒ 改成三档。
`no-supply`（某条账不许投）也相应改成**账本侧标记** `it.noSupply === true`，
而不是玩家手写源名 —— 后者在 180 个源面前不可用，且会产生两个只写不读的导出（实测被
`dead-export-gate` 判红过一次）。

### 1.4 落点与锁

| 文件 | 改动 |
|---|---|
| `render/inject.js` | +154 行：常量 / bdFilter / bdClearLanded / 闸门 / 六个玩家面方法（`WA.render.*`） |
| `ui/settings.js` | 设置页「边界开关」一节：三档下拉 + 保存 + 本轮读数回显 |
| `engines/tool-diag-tables.js` | 四个控件登记进 `UI_BINDINGS` 的 settings 组 |
| `tests/one-way-gate-v2655.js` | **新增**，22 项：A 静态 7 / B 行为 5 / C 契约 4 / D 负控制 6 |
| `tests/run.js` | 注册该节 + 冻结契约串补 `boundaryEcho` / `setBoundaryMode` |

门禁读数（本轮实测）：`one-way-gate-v2655` 22 项全绿；`dead-export-gate` ✓；
`export-contract` 冻结串逐字一致；`inject-sources-v2560` 20 项 pass；
`ui-binding-coverage` / `test-surface-gate` / `orphan-lock-v2750` 全 exit 0；
`version-surface-gate-v2185` 14 项 pass。

---

## §2 世界书候选层

**两批均已落地，版本面 2.655.0：第一批读取状态机（六种空各说各话），第二批候选层（C1–C11 十一条判据）。**

### 2.0 已落地：读取状态机（`engines/worldbook.js`）

治的缺口：四个空出口（没选条目 / 全禁用 / 无命中 / 宿主不支持）加两种真毛病（读失败、读期间聊天变了）
**投出来的一模一样**。八态：`IDLE` / `READY` / `NO_SELECTION` / `ALL_DISABLED` / `NO_ACTIVE` /
`UNSUPPORTED` / `READ_FAILED` / `STALE`，前六种里只有 `READ_FAILED` 是真错误。
出口两个：`readState()` 只读、`noteRead(status, reason, detail)` 写流水（`{status, reason, at, detail}`，`at` 走 `clockNow`）。
**判定一律在投出之前，四个空出口各自先 `noteRead()` 再 `return ''` 且紧贴。**
分级声明三条：与正文冲突以正文为准 / 传闻与未兑现安排不得当已发生 / 不附带全知权。
**不做类别猜测**（条目无 `fact`/`claim`/`veil` 字段，猜就是造）——三种声音的分类必须由数据给。
专锁 `tests/wb-readstate-v2655.js` 28 项（A 静态 7 / B 行为 10 / C 接线 3 / D 负控制 8，负控制全判红）。

### 2.1 设计要点（五条全部落地，逐条对应到实现）

1. **三源分层**：世界书 = 候选（只读 · 逐字 · hash 锚）；正文 = 唯一事实源；账本 = 债。
   索引的是**自己的账**（786 命名空间 / 1195 引用），不是他方世界书。
2. **`keys` 不能认人**：珞珈（大）/ 不辞而别版 / 炮友青梅版共享 `珞珈/珈珈`，
   身份只在 `comment` / `character` 里 ⇒ `keys-not-identity` 门禁。
3. **否定式约束表**（一票否决，0.99 分也否）：朱城≠私下接触、≠接送、钱经珞曼、
   珞花≠以本名出现、珞珈≠点破正房……
4. **三种声音**：`fact`（可做约束）/ `claim`（只做语气候选，**落账率必须 0**）/
   `veiled`（只证明「这里有空白」，禁止填空）。
5. **全知分工**：插件全知用于镜头外推演；正文不全知；插件不得改写正文（§1 已锁）。

### 2.2 已落地：十一条判据（C1–C11）

| 判据 | 治什么 | 落在哪 |
|---|---|---|
| C1 `worldbook-verbatim` | 读进来那一刻就把原文修剪了 | `wb-index.verbatimOf`（不 trim）；映射面不 trim |
| C2 `worldbook-never-facts` | 世界书被当成已有事实投出去 | 三个模块零账本写口，声明面在 payload |
| C3 `keys-not-identity` | 身份与命中条件同形 | `identityOf` 只认 comment/character；`getEntryTitle` 去掉 keys 与正文回落 |
| C4 `stale-as-absent` | 读期间换聊天被静默采用 | 先 `noteRead(STALE)` 再抛，索引不建 |
| C5 `unknown-is-not-absent` | 「不知道」被补成默认值 | `pick()` 一律 `null`；`verbatimOf` 的不认识与本来就空分开 |
| C6 `claim-not-fact` | 传闻被写成已发生 | `route()` 分道；claim 只进「语气候选」，只出标题 |
| C7 `veil-stays-empty` | 空白的设定被填空 | veiled 只进「此处是空白」，只出标题 |
| C8 `two-frame-min` | 设定帧与正文帧混成一件事 | `FRAMES` 两名；空帧不出标题（`worldbookSection &&` 守卫） |
| C9 `position-fidelity` | 位置读完就丢、注入顺序被重排 | 四字段全 `pick`；索引不排序；注入序 = 宿主序 |
| C10 `source-two-kinds` | 没书名的条目被并进假书 | `sourceOf` 读 `worldRaw`；缺名记 `world-name-absent` |
| C11 `visibility-in-heading` | 标题用正文截断冒充名字 | 标题去声明标记、无正文截断 |

计划落点全部交付：`engines/wb-index.js`（167 行）、`engines/wb-constraints.js`（122 行）、
`tests/wb-constraint-gate-v2655.js`（36 项：A 静态 11 / B 行为 11 / C 接线 3 / D 负控制 11，负控制全判红）。
已挂进 `tests/run.js` 聚合器，不加豁免表。

### 2.3 一条写错的产品面（C9 现场抓出，不是测试构造问题）

首跑 4 红，全部指向同一件事：**索引此前跟着「这一轮注入了哪几条」走**。
没命中就提前返回的那行在建索引之前就 return，于是「一条都没命中」的轮次里
`previewActivation` 拿不到位置，如实显示成「位置未知」—— 那不是未知，是没人问过。
修法：建索引下沉到 `seedEntries()`（**缓存变 = 索引变**），`buildPromptSection` 只读 `stat()`，不建第二份。

### 2.4 同一条病第三次：判据的输入面必须与结论面同宽

- 第一次：帧名写进段头 ⇒ `wb-readstate-v2655` A5/B5 双红（段头是既有契约字面量）。
- 第二次：D7 变异样本同时命中注释里的同名串，而 `payloadOf()` 只切 payload ⇒ 判据咬不动。
- 第三次：`worldbook.js` 用局部别名调 stripMarker / route，静态面看不见 ⇒ 两条被判 self-only。

三次修法都不是改判据：① 帧名另起一行；② 注释不再含有被测字面量；③ 调用写成直读形态。
⇒ **扫描器看窄了，不能拿账本去补；账本记的应该是裁决，不是扫描器的盲区。**

### 2.5 跟位读数（现场）

`module-registry-gate --update`：文件 778 → **780**、命名空间 786 → **788**；`module-cycle-gate` 的 ns 面漂移 2 → **0**；
出口面契约 45866 → **45957**（两个新名字空间登记进出口表后进串，`FROZEN2800` 逐字回填）；
死子面 **零新增**（dead 2557 / uiDead 6 · dataOnly 1175 → 1180，五个全是常量面）；
读数快照 `refs 16477 → 16499` / `namespaces 806 → 808` / `members 7931 → 7946`；`test-surface-gate` 测试面 **890**。
`tools/ledger-audit.js` 全绿，`tools/sync-hardcoded.js` 两侧 drift 均为空。

---

## §3 版本与跟随型判据（本轮现场）

升到 `2.655.0` 要动的东西比看上去多，这里是实测清单：

- `index.js` 的 `const VERSION`、`manifest.json` 的 `version`（单一真源 + 一致性段）。
- **25 条跟随型版本白名单**（`tests/` + `tools/`，11 个文件）：两种形态 ——
  `2\.(…|654)\.0` alternation 13 条、`['2.x.0', …, '2.654.0']` 数组 12 条。
  漏跟的表现是**判据恒假**：锁照跑、只有那一条红，看着像「判据写错了」而不是「版本面漏了」。
- **四个计划文件的现场读数块**（`plans/O_OPTIMIZATION.md` / `E_EXPANSION.md` /
  `TP_OPTIMIZATION.md` / `TX_EXPANSION.md`）：它们同样是跟随版本的**生成物**，本轮第一版漏了，
  被 `o7-plan-tree-gate-v2187` 当场判红（`stale-block` × 4，块里写 `v2.654.0`、现场 2.655.0）。
  修法**不是手改**（块头写着「勿手改」，手改与生成器不一致时同一把锁照样红），
  而是 `node tools/gen-plan-status.js --write`（325ms，只读文件与文件名，不装载模块）。
  ⇒ **升版清单 = 双真源 + 25 条白名单 + 4 个生成块**，缺一类就会在别处现形。

### 3.1 第六类构件：五本账本 + 一份快照（§2 第一批现场抓出）

§2 第一批一次撞出五处红，源头都是 §1 升版时漏掉的同一类东西：

| 红 | 现场 | 定性 |
|---|---|---|
| `dead-export-gate` | `tests/dead-export-ledger.json` version 停 2.654.0 | §1 升版就漏了（`git show HEAD:` 就是 2.654.0） |
| `ns-consumer-ledger-v2400` A10 | `tests/ns-consumer-ledger.json` version 2.654.0 | 同类 |
| `module-registry-gate` | `tests/module-registry-ledger.json` version 2.654.0 | 同类，且它先挡住 `gen-gates-doc --write` |
| `readings-v2106` B8/B9 | `reject-code-ledger` / `dead-export-ledger` 的 `_note` 末次版本词 | 同类 |
| `readings-v2106` 漂移 | 冻结快照 `tests/inventory-readings.json` 四数 | 账本改了，快照必须跟 |
| `tools/version-consistency.js` 2 红 | `tests/run.js` 的 `__wantPin293` 与 39 台 `engines/player-*.js` 的 `VERSION` 仍 2.654.0 | 同类（这一步是写完账后才补枪抓到，见下） |

⇒ **升版清单 = 双真源 + 25 条白名单 + 4 个生成块 + 五本账本 `version` + 一份读数快照 + 39 台玩家面引擎 `VERSION` + `run.js` 入口钉版。**

更准确的说法不是「几类构件」，而是：**凡是把版本号写成字面量的地方，都要能被一条工具列全**。
`tools/version-consistency.js` 就是那份清单本身——所以**升版后该跑的第一件东西是它，不是回归**。

两个操作约束（都是本轮踩出来的）：

- **账本的末次版本词只能追加在尾部**：`dead-export-gate.js` 的 `carryNote()` 会把旧尾巴整段 carry 到新账本，改写头部会被下一轮 `--update` 抹掉（v2.552.0 教训：787 字历史被抹成 197 字模板原文）。
- **改快照不能走 `create_file`**（已存在文件整篇覆盖会被拒），走 `fs.writeFileSync` 或逐字段 `replace`。

归因方法（写下来比记住可靠）：**不能凭印象改**。先全仓数目标版本号出现处（本轮 27 + 16 处，多数不可改），再用 `git worktree add -f /tmp/wa-head HEAD` 拉干净基线，把「我改红的」与「本来就红的」分开。实测：`reject-code-gate` / `readings-v2106` / `module-registry-gate` 基线均绿 ⇒ 三红均本轮引起；`dead-export-gate` 的账本 version 基线就是 2.654.0 ⇒ 真欠账。**两件事必须分开说。**

> **本轮踩过的坑（留证）**：第一次批量补白名单时把 `2.655.0` 写成了 `2.255.0`，
> 又用「全仓替换 2.255.0」去修 —— 而 `2.255.0` 是本仓**真实的历史版本**，于是 34 处历史引用
> 被改坏，涉及 `tests/run.js`（含本节新注册的节与冻结串）、`tests/segments/settings-write-v2600.js`、
> `tests/simplify-nav-v2255.js`、`tests/ui-gate.js`。处置：`git checkout --` 一次性回滚全部受影响
> 文件（15 个），再按「只对 max 项追加」的精确规则重做（alt 13 + arr 12），gate 复跑 pass。
> 教训与 v2.185.0 那条同源：**跟随型判据的修法必须是「只动最大项」，任何全仓字符串替换都会
> 打到同名历史值。**

---

## §4 验收纪律（本轮现场记录）

- 全量回归**单跑**：本轮 `3e5Gzi` 死在第 167 节、`Wk8Bx1` 死在 111 节。**两趟死因不同，且都不是内存** ——
  `Wk8Bx1` 的 log 尾部是 Node 原生断言 `node::ResetStdio()` / `errno 9`（EBADF，坏 fd，出在退出路径），
  OOM 不会给出 native stack；`3e5Gzi` 尾部是正常 ✓ 行、无栈，形态像被外部终止。
  原始证据：`.agents/notes/proposed/incidents/2026-12-11-regression-death-evidence.md`。
  ⇒ 待查方向是 **runner 的 stdio 生命周期**（后台 `setsid` + 日志重定向，退出时复位已关闭的 fd），不是内存。
- 仍然保留的工程习惯：**回归跑动期间不要并发跑装载 700 模块的门禁**（`export-contract` /
  `dead-export-gate` 这类）。它降内存峰值、降风险，是对的 —— 但**它不是这两趟的死因**，
  不能拿「我做过的事」当「事情的原因」。改完代码 → 跑门禁 → 再起回归，顺序不能反。
- 长跑前看 `free -m` 与外部 node 进程；`--recover-lock` 回收 stale lock；
  `WA_REGRESSION_TIMEOUT_MS` + `--timeout-ms` 双管。

---

## §5 待办

- [x] 边界开关三档 + 闸门 + 清槽 + echo
- [x] `tests/one-way-gate-v2655.js`（22 项，含 6 条负控制）进聚合器
- [x] 版本 2.655.0 + 25 条跟随型白名单同步
- [x] `CHANGELOG.md` / `ITERATION_LOG.md` 各一条（R341）；`user-face-v2646` 29 项仍绿（A4 黑名单不许出现「判据/门禁」）
- [x] `docs/gates.md` 的 `module-cycle-gate` 行复核：现场 `文件 832 · 边 6151`，与文档记录**逐字一致**，不需手改
- [x] 清理旧任务目录 `3e5Gzi` / `LImkSA` / `Wk8Bx1` 与残留 lock `88036cb…lock`（`MEwkrS` / `BmQ5rx` 已不在；证据先摘进 incidents note 再删）
- [ ] **回归 runner 的 stdio 生命周期**（`Wk8Bx1` 的 `ResetStdio` / EBADF：后台 setsid + 日志重定向下，退出时复位已关闭的 fd）
- [ ] **全量回归单跑一趟**（不跑的原因不是我们的代码，是同机另有两个项目在全量；启动权在用户）
- [ ] `plans/V40_DELIVERY.md` 第六节「全量回归」回填（只能填真跑出来的读数，不许拿上一趟冒充）
- [x] `docs/gates.md` **整表**重生成：`node tools/gen-gates-doc.js --write` 已跑（8 道现场），
      `--check` rc=0；读数表全部跟位（`export-contract 710/3912/45841`、`dead-export 2557/6`、
      `readings-v2106 16477/806/7931`）。**一只字都没有手改。**
- [x] `docs/ERROR_CODES.md` 重生成：2161 码（见证 1158 / 死表 59 / 基线 944），`--check` rc=0
- [x] **§2 第一批（读取状态机）**：`READ_STATUS` 八态 + `readState()` + `noteRead()` + 分级声明三句；
      专锁 `tests/wb-readstate-v2655.js` 28 项进聚合器（两次自纠：A5 输入面收窄到 payload、快照还原取真对象）
- [x] 五本账本 `version` + 冻结快照跟位（升版清单第六类构件；`dead-export` 那本是 §1 的真欠账）
- [x] `bad-mode` 补见证并入死表（`tests/reject-v2780.js` +14 行，见证 1215→1216）
- [x] `CHANGELOG.md` §2 段落（同一版第二批）+ `ITERATION_LOG.md` R341「八」全章
- [x] `tools/version-consistency.js` 补齐 2 红：`tests/run.js` 的 `__wantPin293` 与 39 台 `engines/player-*.js` 的 `VERSION` → **24 / 24 全部锚点与 manifest 同步**
- [x] **§2 第二批：C1–C11 十一条判据**（已落地）。C9/C10/C11 三条新增均配现场实证：
      B9 三条 order 30/10/20 断言注入序不被重排；B10 断言 `worldAbsent:1` 且 `byWorld` 只有真名书；
      B11 用 100 字正文断言标题是「条目 7」。专锁首跑 32/4，4 红修完 36/36
- [x] `engines/wb-index.js`（167 行）/ `engines/wb-constraints.js`（122 行）：两处装载面各恰一处且早于 worldbook；
      两个命名空间都有产品读点（`worldbook.js` / `backstage.js`），不是「只加登记不加消费点」
- [x] 版本面决策：§2 两批均并入 `2.655.0`，不另起 `2.656.0`
- [x] 账本跟位（第二批）：`module-registry --update`（文件 780 / 命名空间 788）、`module-cycle` ns 面漂移 0、
      出口契约 45866 → 45957 逐字回填 `FROZEN2800`、死子面零新增、读数快照 16499/808/7946/668/2557/6/1180、
      `test-surface-gate` 890、`gen-gates-doc --write` / `gen-error-codes --write` 重生成、`ledger-audit` 全绿
- [x] `CHANGELOG.md` 「同一版第三批」段落 + `ITERATION_LOG.md` R341「九」全章