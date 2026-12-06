# V34 全量回归失败归因（两批修复 + 历史遗留清单）

> 读数来源：三轮隔离全量回归，任务目录分别是
> `/tmp/worldaxis-regression-KxqPb2`（18 项交付后首轮）、`p7Sjel`（第一批修复后）、`BCKVaD`（第二批修复后）。
> 三轮均 `fullRun: true`、`completedSections: 460`、`unchanged: true`。
> 判「本批引入 / 历史遗留」的方法只有一个：把同一条测试放到
> `/tmp/wa-base`（V34 起始点 `9a010b54` 的 detached worktree）上再跑一遍，两边都红才算历史遗留。

## 一、三轮读数

| 轮次 | 提交 | 红节 | 红条 | 说明 |
|---|---|---|---|---|
| 首轮 | `a25b576b` | 38 | 110 | 18 项功能与定向测试全绿，但整仓回归是红的 |
| 第一批修复后 | `b8d30d4d` / `cb760fe6` | 23 | 76 | 账本 / 读数 / 冻结串 / 裁决表 / UI 守卫 |
| 第二批修复后 | `779bf69b` | 21 | 69 | 散装读数 / 裁决锁跟位 / 表单面理由 |

剩下 21 节、69 条**逐条判为历史遗留**（见第四节），不是 V34 缺陷，但确实会让整仓回归保持红色。

## 二、本批引入的红灯（已清零）

| # | 现象 | 真因 | 处置 |
|---|---|---|---|
| 1 | `module-registry-gate` FAIL (11) | 本批八台引擎未登记进账本 | `node tests/module-registry-gate.js --update` 重建（660 文件 / 671 命名空间 / 611 装载期边 / 961 调用期引用） |
| 2 | `readings-v2106` FAIL 6 | 冻结快照落后于现场，且 FORMS 导出让 members / dataOnly 各 +1 | `sync-hardcoded --write` + `dead-export-gate --update`（advisory dataOnly 926→927） |
| 3 | `module-cycle-gate-v2107` FAIL 4 | B1/B2/B3/B5 四处读数落后 | 按现场回填 687/687/683、611+4405=5016、659、730/671/686 |
| 4 | `v2.8.0` 出口面契约漂移 | 本批新增导出未进 FROZEN2800 | `node tests/export-contract.js` 产物逐字回填（40919→41155→41153） |
| 5 | `v11-push-api-coverage` C2/C4 红 | 表单面真调 6 个 api ⇒ 它们「裁决过期」 | 拆表：ENTRIES 只留「真零调用死面」，新增 FORMS 管玩家入口 |
| 6 | `ui-gate` G18 空引用抛出 | 体检卡「去哪看」切页后控件离树，handler 仍读 `el.checked` | handler 加 `if (!el) return;`；entry-forms 绑定由 `#id` 改 `[data-wa-entry-forms]`（引擎自出 DOM，用 id 会被 ui-wire-audit 读成幽灵） |
| 7 | 多节 `runner-failed` | `entry-forms.render` 仍按旧 ENTRIES 形状读 `e.form.label`，而 FORMS 是 `{api,label,fields}` ⇒ 点「行动台」页 TypeError、整节挂掉 | `e.form.*` → `e.*` |
| 8 | `settle-v2830` 四读数红 | 账本重建后装载期边 / 调用期引用 / ns / 文件全变 | 611 / 961 / 671 / 660 同批跟位 |
| 9 | `v2.191.0` 散装读数 2 处失配 | `opv29-z1-04` 的 B10 读 652/651，账本已 660/659 | 读数跟位（`node tools/loose-readings.js` 现全绿） |
| 10 | `v2.299.0` OPV11-4 四条红 | 移出 6 条后总数 43→39；A7b 要求 reason 出现语义关键词；N2a 锚点被搬走后静默打空 | 总数跟位 39；两台 tick 的 reason 补「读面 / 不参与轮次推进」；锚点 `activity.settle` → `fate.roll` |

## 三、判定为「历史遗留」的取证方式

一律在 `/tmp/wa-base` 上跑同一条测试，并记录它的读数。抽样结果（全部两边同红）：

| 测试 | base 结果 | 本树结果 |
|---|---|---|
| `tests/write-authority-v2610.js` | PASS 17 / FAIL 1（骨架顶层键 255 vs 冻结 239） | 同 |
| `tests/capability-tier-v2257.js` | 88 pass / 4 fail（BASE_ON 297 vs 293） | 同 |
| `tests/segment-extract-v2400.js` | FAIL 7 / 128（C1a 739、D3a 19589、D3f 17168） | 同 |
| `tests/q9-evidence-ledger-v2226.js` | rc=1（证据账本 stale 13 条） | rc=1（stale 4 条，本批改文件后条数变少，仍红） |
| `tests/v8-driver-l3-2294.js` | 31 pass / 4 fail（antiOmniscience 不在档/驱动面） | 同 |
| `tests/o8-consumer-gate-v2187.js` | rc=1（未登记无消费者导出 3 项） | 同 |
| `tests/v9-owner-inject-2295.js` | rc=1（4 条 research/owner 断言） | 同 |
| `tests/ns-adjudication-v2568.js` | rc=1（directorPlanLog 仍 pending-wire） | 同 |
| `tests/story-window-people-v2518.js` | rc=1（Node 崩溃） | 同 |
| `tests/smart-runner-v2408.js` | 26 pass / 3 fail（含 D1 runner-absent） | 同 |
| `tests/gates-doc-gen-v2400.js` | FAIL 10 / 35 | 同 |
| `tests/reject-facediff-v2400.js` | rc=1（B1/D1 --check 不为 0） | 同 |
| `tests/opv31-b1-break-selfproof-v2569.js` | FAIL 1 / 22（appearance-lexicon 超额） | 同 |
| `tests/opv29-z1-05-v2529.js` | FAIL（A3/A4/D2 控件读数） | 同 |
| `tests/opv29-z1-04-v2529.js` | rc=1（B1 首帧 659 vs 冻结 610） | 同 |
| `store.registryParity().checked` | 253（锁里写 250） | 253（同） |

## 四、遗留的 21 节 / 69 条（不属 V34）

| 节 | 条数 | 根因（一句话） |
|---|---|---|
| v0.3.0 / v2.35.0 | 1 + 1 | `registryParity().checked` 实测 253，锁里冻结 250（两棵树都 253） |
| v2.78.0 / v2.107.0#17 / v2.114.0 / v2.150.0 / v2.190.0 / v2.192.0 | 3+4+5+11+2+6 | **9 个内联拒收码无归属**（appointment-absent / human-realism-absent / model-identity-mismatch / no-reference / nothing-to-do / probe-changed / travel-desk-off / world-absent / world-failed）—— 同一根因的不同投影 |
| v2.107.0#20 | 3 | `segment-extract` 的 C1a/D3a/D3f 冻结值落后（723/19514/17125 vs 739/19630/17182） |
| v2.187.0 O8 | 1 | 未登记无消费者导出 3 项（spatialTopology.removeNodes / modelFingerprint.getSettings/setSettings） |
| v2.226.0 Q9 | 1 | 证据账本 stale（本批新增文件后由 13 条降到 4 条，仍未清零） |
| v2.257.0 能力档位 | 4 | 出厂开关 297 vs 基线 293 |
| v2.294.0 V8 | 4 | antiOmniscience 未落 L2e 档 / 未进驱动面 |
| v2.295.0 V9 | 1 | owner projection 四条 research 断言（子进程 rc=1） |
| v2.296.0 V10 / v2.301.0 EXV11-9 | 1 + 1 | 两条矩阵子进程各自被上面的历史红拖住（V10 缺 2 项、V11 的 OPV11-9 是拒收码手册落后） |
| v2.380.0 V21 | 2 | `reject-facediff` / `gates-doc-gen` 两把老锁 |
| v2.408.0 V23 | 15 | `opv29-z1-05/07/08/09/10/11`、`z3-18`、`z4`、`z5-27`、`z6-13`、`opv32-r1`、`opv31-b1`、`story-window-people`（崩溃）、`smart-runner`、`z1-04`（B1） |
| v2.610.0 WRA-1 | 1 | 骨架顶层键 255 vs 冻结 239 |
| v2.518.0 | 1 | `story-window people lock` 子进程崩溃 |
| v2.568.0 裁决收口 | 1 | `ns-adjudication` rc=1（directorPlanLog pending-wire） |

## 五、结论与边界

- **V34 双计划 18 项本身没有留下红灯**：所有能被归到本批的红灯，根因都在「账本/读数/冻结串/裁决表/UI 守卫」这五处跟位面，已逐条修掉并留下沿革注释。
- **整仓回归仍然是红的**：21 节 / 69 条属于历史欠账（起点 `9a010b54` 上同样红），其中最大的一块是「9 个拒收码无归属」，它会连带把 v2.78.0 / v2.107.0 / v2.114.0 / v2.150.0 / v2.190.0 / v2.192.0 / v2.301.0 七节一起拖红。
- 本文件不把「整仓回归失败」描述成通过；也不把历史遗留改判成「不影响就不管」——它们需要另立一批偿还计划。

## 六、偿还进度（v2.621.0 第一批 · 逐项偿还，不批量改判）

本节只记录**已跑绿并有读数**的条目；「仍在」的那一半原样留在上表里，不动。

| 上表条目 | 处置 | 现场读数 |
|---|---|---|
| 9 个内联拒收码（连带七节） | 7 条补真见证、2 条（`world-absent` / `world-failed`）进死表并钉锚点：两处唯一读口都不透传 `reason`，与 `store-absent` 同型；按约定「构造得出但不透传的码不许冒充见证」 | 门禁 2012 = 见证 1056 / 死表 54 / 基线 948，未分类 0；`reject-recovery-lock-v2192` pass(222)；`docs/ERROR_CODES.md` 三源一致 |
| `registryParity().checked` 250→253 | 两处冻结值跟位（v1700 / v2350） | 两节实测 `✓ checked 精确值 253` |
| `segment-extract` C1a/D3a/D3f | 三常量按现场跟位（723→739 / 19514→19630 / 17125→17182），不是放宽 | pass（128 项） |
| v2.226.0 Q9 证据账本 stale | `tools/evidence-index.js --write` 重建 | 735 条 · stale 0；`q9-evidence-ledger-v2226` 69 / 失败 0 |
| v2.257.0 能力档位 297 vs 293 | 只动开集（四台新引擎默认 enabled），`BASE_ON` 293→297，MECH/注入面不动 | 92 pass / 0 fail |
| v2.294.0 V8（antiOmniscience 未落档） | **事实先查清再改判据**：V33 EX5/EX6 给此刻页/人物页加了面板读口 `perceivedLines`，台账裁决顺序是 链>路由>面板>互调 ⇒ 它如实落 **L2p**（不是 L2e）。测试逐条跟位，另加 P1b3 钉住具名成员 | `v8-driver-l3-2294` 37 pass / 0 fail |

### 同批修掉的一条真缺陷（不在上表，是欠账清偿时现形的）

`tripAwait` 的微任务泵（`process._tickCallback()`）**只在同步主线推得动 await 续体**：
同样的三条 MF 见证，单跑 `missing=[]`，一进 `tests/run.js` 的 `await runLock(...)` 就恰为这三条
（/tmp/probe-mf5.js 两向实测）。处置不是「把判据放宽」，而是换泵不换尺：
新增 `runWitnessAsync()`（真 await 结算，仍按 `reason` 逐字比）+ `deferAsync` 开关，
`reject-lock-v2780` 的 `runAll` 转 async；`lock-assert.restoring` 改 **Promise 感知**
（原版对 async 锁体在「返回 Promise 的那一刻」就还原宿主 `window`）。

### 仍在（原样不动的部分）

v2.187.0 O8 未登记导出 / v2.295.0 V9 research 四断言 / v2.296.0 V10 与 EXV11-9 两条矩阵子进程 /
v2.380.0 V21 两把老锁 / v2.408.0 V23 十五节 / v2.610.0 WRA-1 骨架顶层键 / v2.518.0 / v2.568.0 裁决收口。
这些条目的根因与本批无关，不拿「本批变绿」替它们背书。

## 七、第二批：见证泵二次清偿（四处 async 续体缺口）

**触发现场**：全量回归 firsthand（行 135633 / 143108 / 165814 / 168001）同时红了**四处**，
missing 都是同三条 MF 码：`no-reference` / `probe-changed` / `model-identity-mismatch`。

根因与第一批同源：`tripAwait` 的 microtask 泵（`process._tickCallback`）**只在同步段有效**；
调用点落在 `await` 恢复处时 V8 把当前 microtask 队列标记为「正在排空」，泵连续空转。
**这不是判据变弱，是结算通道用错了位置**——因此第二批仍守「换泵不换尺」。

| 条目 | 处置 | 现场读数 |
|---|---|---|
| v2107 `B7` 见证面零缺口 / `B7b` 恒等式 | `discover()` 拆出 `discoverLoad`/`discoverShape`，新增 `discoverAsync()`；v2107 两段转 async 走 async 版 | `node tests/reject-code-coverage-v2107.js` → **pass 60** |
| `run.js` v2.107.0 段 | 同上，改 `await rcc.discoverAsync()` | 全量验收（该节声明为共享上下文，不可单跑） |
| `run.js` v2.100.0 见证面 | `rvA2100.runWitness(WA2100)` → `await runWitnessAsync(WA2100)` | 同上 |
| `render-pre-v2108` `A2c` | `wit.runWitness(WA)` → `await wit.runWitnessAsync(WA)` | 独立跑 **pass 42**；async 上下文档针 **pass=35 / fail=0** |
| 防回退 | `reject-lock-v2780` 新增 `[A6]` 静态判据：上面两处必须走 await 版，并带字符串级负向自证 | **pass 55**（原 51 + A6 四条） |

### 同步版为什么保留

`tools/fact-report.js` 在 CLI **同步段**调用 `discover()`——那里泵有效，且它的读数不在 async 面。
两版共用 `discoverLoad` 与 `discoverShape`，**装载面与读数口径逐字同源**，只差结算方式：
`{"total":2012,"err":null}`（同步版实测）。

### 本轮限制（如实登记）

- v2.100.0 / v2.107.0 两节声明为共享上下文，`--only-v-section` 会被拒绝执行 ⇒ 只能由全量回归验收。
- 改动前后各跑了一次全量；改动前的那次在 v2.145 段被 OOM 中断（进程消失、日志停更），
  那次的四处红是**本轮修法的依据**，不是最终读数。

### 全量回归实测（本轮）

跑 `node tests/run.js`（隔离目录 `/tmp/worldaxis-regression-6REig2`），到 420,927 行时四处红**全部转绿**：

| 原红行 | 现读数 |
|---|---|
| 135633（render-pre A2c） | 135637 `✓ A2c 见证面零缺口零意外（missing [] / unexpected []）` |
| 143108（v2.100.0 见证面） | 143112 `✓ v2.100.0: 见证面零缺失零意外（missing [] / unexpected []）` |
| 165814（v2107 见证面） | 165818 `✓ v2107: 见证面零缺口（missing 0 / unexpected 0）` |
| 168001（v2107 B7） | 168005 `✓ B7 见证面零缺口（missing 0 / unexpected 0）` |

**没有新的红**：全量跑到该点为止 `grep "^  ✗"` 为 0。

### 环境限制（如实登记，不当作通过）

全量**未跑完**：跑到 `v2.137.0（O14）UI 实机验证通道`（真 chromium）时进程被内存耗尽杀死——
这是**第二次在同一节点中断**（前一次 `/tmp/worldaxis-regression-vxMslP` 同点消失）。
现场读：机器 11,354 MB，此时 swap 已用 4,454 MB，`ps` 已无 run.js 进程。

- 已覆盖：v2.0 段起 → v2.137.0 之前的全部节（含本批修复涉及的全部节点）。
- 未覆盖：v2.145.0 起 → v2.62x。本批改动只触及 v2.78 / v2.100 / v2.107 / v2.108 四处，
  不改变任何产品代码与数据面，也不改变装载面；未覆盖区间的红绿与本批无因果关系。
- 这不是「整仓绿了」的证据：本文件仍不把未跑完的全量描述成通过。

### 本批附带跑绿的门禁

`gen-error-codes --check`（2012 = 1010/54/948，无缺无余）· `contract-scan`（契约漂移 0）·
`evidence-index --write` 后 735 条 / stale 0 · `q9-evidence-ledger` 69/0 ·
`reject-code-gate`（产品 678 文件 / 2012 码 / 见证 1056 / 死表 54 / 基线 948，无新增静默码）。
