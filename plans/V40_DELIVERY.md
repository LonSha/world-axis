# WorldAxis V40 交付总表（v2.654.0）

> 本文件由「真源」生成，不是手抄：36 项表取自 `tests/v40-cross-v2654.js` 的 `ENGINE_ITEMS` / `PAGE_ITEMS`，
> 「覆盖它的锁」由扫描 `tests/v40-*.js` 里出现的项号得出；读数取自账本 / 契约串 / 门禁现场输出。
> 第 39 期把这份表与计划书尾部读数逐项对账（`tests/reconcile-v40-v2654.js`），不一致就红。

## 一、版本与锚点

| 锚点 | 值 | 判据 |
| :--- | :--- | :--- |
| `manifest.version` | **2.654.0** | 单一真源 |
| `index.js` VERSION | 2.654.0 | 与 manifest 逐字相等 |
| `module-registry-ledger.version` | 2.654.0 | 由 `--update` 重生成 |
| `engines/player-*.js`（39 台） | 全部 2.654.0 | 发行线同版（不是「最近一次实质改动」） |
| `tests/run.js` `__wantPin293` | 2.654.0 | 入口钉版唯一一处 |
| 版本锚点门禁 | **24 / 24 通过** | `node tools/version-consistency.js` |

## 二、36 项交付表（18 引擎 + 18 玩家面）

| 编号 | 项 | 载体 | 交叉锁里的读口 / 面标记 | 覆盖它的锁 |
| :--- | :--- | :--- | :--- | :--- |
| EXV40-01 | engines/threads.js listView() | `engines/threads.js` | `threads.listView()` | v40-cross · v40-op01-02 |
| EXV40-02 | 新文件 engines/thread-index.js（五源只读归一） | `engines/thread-index.js` | `threadIndex.build()` | v40-cross · v40-ex02-op03 |
| EXV40-03 | engines/thread-visibility.js 新增 byLine()（+65 行） | `engines/thread-visibility.js` | `threadVisibility.byLine()` | v40-cross · v40-ex03-op10 |
| EXV40-04 | engines/thread-deadline.js 只读合成四处到期读口 | `engines/thread-deadline.js` | `threadDeadline.build()` | v40-cross · v40-ex04-op04 |
| EXV40-05 | engines/thread-conflict.js 跨案矛盾 | `engines/thread-conflict.js` | `threadConflict.build()` | v40-cross · v40-ex05 |
| EXV40-06 | engines/thread-churn.js 四源戳按窗口重放 | `engines/thread-churn.js` | `threadChurn.build()` | v40-cross · v40-ex06-op06 |
| EXV40-07 | engines/thread-digest.js 每根线一句话（抄，不写） | `engines/thread-digest.js` | `threadDigest.build()` | v40-cross · v40-ex07-op14 |
| EXV40-08 | engines/thread-witness.js 亲历度引擎 | `engines/thread-witness.js` | `threadWitness.build()` | v40-cross · v40-ex08-op05 |
| EXV40-09 | engines/thread-drop-reason.js 理由码表（唯一真源）+ 现状盘点 | `engines/thread-drop-reason.js` | `threadDropReason.check()` | v40-cross · v40-ex09 |
| EXV40-10 | 合并守卫 thread-merge-guard | `engines/thread-merge-guard.js` | `threadMergeGuard.build()` | v40-cross · v40-ex10 |
| EXV40-11 | engines/thread-anchor.js 出处只钉第一次 | `engines/thread-anchor.js` | `threadAnchor.build()` | v40-cross · v40-ex11 |
| EXV40-12 | 新文件 engines/thread-receipt.js（写口结果归一器） | `engines/thread-receipt.js` | `threadReceipt.of()` | v40-cross · v40-ex12-ex16 |
| EXV40-13 | 线注入预算 thread-inject-budget | `engines/thread-inject-budget.js` | `threadInjectBudget.budgetView()` | v40-cross · v40-ex13-op09 |
| EXV40-14 | engines/thread-dedupe.js groups() | `engines/thread-dedupe.js` | `threadDedupe.groups()` | v40-cross · v40-ex14-ex15 |
| EXV40-15 | engines/thread-cooldown.js view() | `engines/thread-cooldown.js` | `threadCooldown.view()` | v40-cross · v40-ex14-ex15 |
| EXV40-16 | 新文件 engines/thread-settle.js（参数归一 + 回执，零 transact） | `engines/thread-settle.js` | `threadSettle.settle()` | v40-cross · v40-ex12-ex16 |
| EXV40-17 | 线健康 thread-health | `engines/thread-health.js` | `threadHealth.scan()` | v40-cross · v40-ex17-op13 |
| EXV40-18 | 新文件 engines/thread-export.js（只读快照 + 行内容指纹） | `engines/thread-export.js` | `threadExport.build()` | v40-cross · v40-ex18-op15 |
| OPV40-01 | ui/pages/player-thread-page.js + ui/journal.js 接线 | `ui/pages/player-thread-page.js` | `wa-thread-overview` | v40-cross · v40-op01-02-close · v40-op01-02 · v40-op17 |
| OPV40-02 | ui/panel.js 怪诞大盘 + 支线三栏 | `ui/pages/player-stitch-page.js` | `噪点` | v40-cross · v40-op01-02-close · v40-op01-02 |
| OPV40-03 | ui/pages/overview-world-pulse.js indexSect() | `ui/pages/overview-world-pulse.js` | `线轴：` | v40-cross · v40-ex02-op03 |
| OPV40-04 | ui/pages/player-thread-page.js 「到期压力」块 | `ui/pages/player-thread-page.js` | `到期压力` | v40-cross · v40-ex04-op04 |
| OPV40-05 | 线索页「我在这条线上知道多少」 | `ui/pages/player-thread-page.js` | `亲见` | v40-cross · v40-ex08-op05 |
| OPV40-06 | ui/pages/player-thread-page.js 「上一轮动过的线」 | `ui/pages/player-thread-page.js` | `上一轮` | v40-cross · v40-ex06-op06 |
| OPV40-07 | 人物页「他牵涉哪几条线」 | `ui/pages/people-page.js` | `wa-people-threads` | v40-cross · v40-op07-op08 |
| OPV40-08 | 世间页「本地的线」 | `ui/pages/player-world-page.js` | `本地的线` | v40-cross · v40-op07-op08 |
| OPV40-09 | 待办页「线的到期」 | `ui/pages/player-todo-page.js` | `线的到期` | v40-cross · v40-ex13-op09 |
| OPV40-10 | ui/pages/player-readfeel-page.js 「读者看见几条」 | `ui/pages/player-readfeel-page.js` | `线占的注入预算` | v40-cross · v40-ex03-op10 |
| OPV40-11 | ui/pages/player-stitch-page.js 支线三栏逐条 | `ui/pages/player-stitch-page.js` | `发芽` | v40-cross · v40-op11 |
| OPV40-12 | 余绪页「已收的线」 | `ui/pages/player-aftermath-page.js` | `wa-aftermath-settled` | v40-cross · v40-op12 |
| OPV40-13 | 底账页「线账健康」 | `ui/pages/player-ledger-page.js` | `threadHealth` | v40-cross · v40-ex17-op13 |
| OPV40-14 | ui/settings.js 「线轴说明」（讲口径，不给开关） | `ui/settings.js` | `线轴说明` | v40-cross · v40-ex07-op14 |
| OPV40-15 | ui/pages/tools-page.js 折叠段「线轴导出」+ ui/panel.js 绑定 | `ui/pages/tools-page.js` | `线轴导出` | v40-cross · v40-ex18-op15 |
| OPV40-16 | 诊断页「孤儿线 / 悬空引用」 | `ui/pages/tools-page.js` | `线账诊断` | v40-cross · v40-op16 |
| OPV40-17 | 窄屏线总览 | `ui/cyberpunk-responsive.js` | `线面统一窄屏` | v40-cross · v40-op17 |
| OPV40-18 | 线轴四态回归锁 | `tests/v40-op18-v2654.js` | `V40-OP18` | v40-cross · v40-op18 |

> 说明：引擎项的「读口」是交叉锁真调的那个函数；玩家面项的「面标记」是交叉锁核的字符串。
> 玩家面**不进交叉数值对账**（渲染层，其数值正确性由各期真渲染锁负责）—— 这是锁头写明的边界，不是漏项。

## 三、验收矩阵（交叉锁三类判据）

| 判据类 | 覆盖 | 读数 |
| :--- | :--- | :--- |
| ① 载体 + 读口 | 36 项逐项 | **36 / 36** |
| ② 真读者（契约串口径） | 18 个引擎 ns | **18 / 18**（缺：无） |
| ③ 交叉数值 | 13 组（X1～X13） | **13 / 13** |
| N 负控制 | 6 组（含两个真跑负控） | **6 / 6** |

## 四、全局读数

| 项 | 读数 |
| :--- | :--- |
| 装载账本 | **780 文件 / 788 ns / 766 装载边 / 1199 调用引用**（v2.655.0 重算：V41 两个新引擎入册） |
| 契约串 | **45,957 字符**（ns 712 / 读口 3922）（v2.655.0 重算：wbIndex / wbConstraints 两个新命名空间进契约面） |
| 拒收码 | 产品文件 **795** · 内联码 **2161**（见证 1216 / 死表 **59** / 基线 944）（v2.655.0 重算：两个新引擎文件 + 边界开关的 bad-mode） |
| V40 锁 | **24 把 / 1200 项**（逐把复跑 0 红）· 加对账器共 **25 把 / 1215 项** |
| 门禁 | 8 道 + 版本锚点门禁见 §5 |

## 五、复算命令（一条一条都能自己跑）

```bash
node tools/version-consistency.js          # 版本锚点 24 项
node tests/module-registry-gate.js --update  # 账本（只读门禁则不带 --update）
node tests/export-contract.js              # 契约串（比 FROZEN2800）
node tests/reject-code-gate.js             # 拒收码三账
node tests/v40-cross-v2654.js              # 36 项交叉回归（60 项）
node tests/reconcile-v40-v2654.js          # 读数对账（计划书 ↔ 现场）
node tests/run.js                          # 全量回归（隔离树，需 stdin=/dev/null）
```

## 六、全量回归

**v2.655.0 收尾趟（真跑，非转抄）：489 节 / 28,996 项 / 失败 0 / `status: passed` / `fullRun: true`。**

| 项 | 读数 | 取证 |
|---|---|---|
| 节数 | **489** | `/tmp/worldaxis-regression-luzQnn/completed-sections.jsonl` 行数 |
| 判据项 | **28,996 通 / 0 败** | 同一目录 `result.json` 的 `summary` |
| 退出码 | **0** | `result.json.code` |
| 全量标记 | `fullRun: true`、`unchanged: true` | 同上 |
| 首节 → 末节 | 第 1 节 → 第 489 节「v2.655.0（V41 §2）：世界书读取状态机 —— 六种出口各说各话」 | `lastCompletedSection` |
| 源码摘要 | `4f371b07b3f65d373426c14a4121445bd60db27f0abfce17df6e2cb4b66caf2d` | `result.json.sourceDigest`（＝本轮代码树，不是上一版） |

**这一趟之前的三趟读数（如实记，不当验收）**：

| 趟 | 节 | 结果 | 用途 |
|---|---|---|---|
| 第一趟 | 206（中途停） | 23 红 | 归因：§1 三档开关默认档抑掉六类暗线块 / 账本四数没跟 / `bad-mode` 没进面快照 |
| 第二趟 | 428（被我误杀） | 18 红 | 卡在 V11 端到端矩阵，实为 **13 分钟**长节，不是死锁（判死锁的两条证据见 `ITERATION_LOG` §10.3） |
| 第三趟 | 194（中途停） | 2 红 | 边跑边改导致读数混合，主动作废 |
| **终局趟** | **489** | **0 红** | **本表上方那一行** |

**为什么中途会有红，而终局是 0**：那几轮的红全是「记录没跟」（清单 / 索引 / 读数快照 / 达标线 / 行数基线），
没有一条是功能坏了。修法一律是**建前提 / 跟位 / 补清单**，判据形态一字未放宽 —— 逐条处置与证据见
`ITERATION_LOG.md` 第十节。**本轮不拿前几趟的红冒充「已修好」，也不拿它们冒充「验收通过」**：
终局趟是唯一验收读数，其余三趟只当归因材料。
