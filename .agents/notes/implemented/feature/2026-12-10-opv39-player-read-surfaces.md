# Agent Note: OPV39 玩家面只读记忆读口

Status: implemented

## Problem

V39 的记忆熵、口述漂移和记载衰减引擎已有可验证状态，但玩家页面尚未消费它们。把状态推进 API 用在页面展示中会让打开页面本身改变世界；把缺席、关闭和读失败合并成空状态，也会把未知伪装成正常。

## Decision

OPV39-01 将 `WA.memoryEntropy.view()` 接入记忆页，只呈现聚合账本与阶段分布；渲染绝不调用 `decay()`。OPV39-02 将 `WA.testimonyDrift.view()` 接入人物页，并以 `trace(id)` 查询同一人物已有的复述轨迹；渲染不调用 `retell()`。OPV39-03 将 `WA.recordDecay.view()` 接入历史检索页，并以 `trace(id, medium)` 查询既有载体记录；渲染不调用会执行衰减读取的 `read()`。

每个区块分别表达引擎缺席、读口抛错或形状无效、引擎关闭、正常读数四种状态。轨迹控件只负责查询既存条目，并将拒收原因或异常如实回显。新增静态控件和条件状态节点登记在 `UI_BINDINGS`；消费者账本只登记产品源面仍为零读的命名空间，因此这三个已接线引擎必须从零读账本删除。`recordDecay` 仍保留在 `module-cycle-gate.js` 的提供方映射中，以支持静态引用归属复算。

回归还暴露了两处悬空接口：`flashbulbLock` 和 `memoryConflict` 曾尝试调用不存在的 `clock.turn` / `clock.year`。叙事轮次和年份由调用方显式提供，不以毫秒时钟、标签文本或隐式强制转换猜测；缺轮次保留 null，未知年份拒收。有限数字及非空数字字符串有效，null、空白、布尔值和容器不折叠为 0。

## Alternatives considered

### 使用推进型 API 让页面顺便刷新状态

推进 API 可以让页面展示最新阶段，但页面访问频率会改变世界状态，且重绘可能重复执行。玩家读口必须维持纯查询，所以选择 `view()` 与 `trace()`。

### 把关闭、缺席和读失败统一显示成空账

统一空态能缩短渲染代码，但会将配置关闭或接口故障误报为“没有记忆/记录”。分别呈现状态可以保留事实边界并方便诊断。

### 只更新账本 evidence，不移除零读条目

这会与门禁定义冲突：命名空间已有产品真读口后，不再属于零读消费者账本。实际模块依赖门禁以过期登记判据拒绝这种双重口径，因此销除三条并同步基线。
## Narrative time boundary

回归暴露的 `clock.turn` / `clock.year` 没有提供方。`core/clock.js` 提供的是毫秒时钟，不是叙事时间；这两处调用删除，而不是把不存在的成员冻结进契约。`flashbulbLock.lock(spec, turn)` 的轮次和 `memoryConflict.resolve(spec, nowYear)` 的年份由调用方显式提供：缺轮次保留 null，未知年份拒收为 year-unknown，均不从 null、空白、布尔值或容器强制转换出 0。显式数值 0、有限数字及非空数字字符串保持有效。未知叙事时间不以墙钟或标签字符串推断。

`memoryEntropy` / `testimonyDrift` 的提供方归属表与零读账本是两张不同的表：它们已被产品页读取，故只从零读账本销行；提供方映射保留，用于静态归属复算。人物子页面新增的七个 drift 控件同时登记在 `outside-hard-controls.json`，保留旧三文件采集面的差集负控制。

EX04 / EX06 参数边界测试通过。OPV39 测试转义桩补上属性引号转义，并明确只有记忆页四态是动态执行，其余人物页和历史页检查仍为静态检查。之前的隔离回归因源码变更以 source-changed 中断，不代表全量通过。

## Consequences


收益：三个引擎首次在真实玩家页面呈现；页面读取不推进或持久化引擎状态；玩家能区分未安装、读口故障、关闭和有效读数；轨迹查询保留原始历史。

代价：跨页面的只读消费契约需要由专项测试、UI 绑定表和消费者门禁共同维护；页面仅展示引擎已有信息，不替代角色认知或记录生成流程。

验证：`tests/v39-opv01-03-v2653.js` 通过 33/33，验证页面读口、只读 API、UI_BINDINGS 与记忆熵四态渲染；`tests/v39-ex04-v2653.js` 通过 79/79，`tests/v39-ex06-v2653.js` 通过 82/82；`tests/module-cycle-gate.js`、`tests/ui-binding-coverage.js`、`tests/isolated-runner-lock.js`、`tests/v11-l3-registry.js` 均以退出码 0 结束，模块图报告零读 ns 42/42、过期登记 0，隔离锁报告 50/0；`tests/ns-consumer-ledger-v2400.js` 通过 72 项，`tests/ns-adjudication-v2568.js` 通过 150 项，`tests/v8-round-drivers-2294.js` 通过 20/0，`tests/v11-push-api-coverage.js` 通过 8/0。`tests/v11-master-matrix.js` 在当前环境超过 5 分钟且只停在引擎装载输出，没有产生汇总或失败断言，故不宣称全量通过；改动文件已逐个通过 `node --check`，差异卫生仍需以工作区最终检查为准。
