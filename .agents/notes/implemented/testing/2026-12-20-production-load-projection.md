# Agent Note: 生产装载顺序投影到集成测试

Status: implemented

## Problem

`index.js` 和 headless 集成测试分别维护模块装载顺序。它们可以有相同成员但不同排列；此时测试可能在生产首帧尚未加载依赖前，就先装入依赖模块而掩盖冷启动缺陷。脚手架也需要把新模块接入生产序与测试序，同样可能写出两种顺序。

## Decision

`index.js` 是装载顺序的唯一来源。`tools/production-load.js` 只静态解析字面量 `LOAD_ORDER` 和 `LAZY_ORDER`，不执行入口；它按首次出现顺序构造 eager 首帧和去除 UI 的 headless 序，并验证 API vault 在 API router 之前。`tests/run.js` 保留供旧测试提取的字面量 `LOAD`，但该数组由生产序投影生成，运行时也逐项验证。需要冷启动证据的集成测试只装 eager 序。

`tools/new-engine.js` 在内存中应用全部接线，再从更新后的 `index.js` 生成 `tests/run.js` 投影；清单或锚点不一致时，在写盘前失败。新引擎插在 store 与 boot-report 之后，保留 clock 为首个模块。生成代码使用宿主实际暴露的 `WorldAxis` 全局。

## Alternatives considered

- 让各测试继续从 `index.js` 自行切片和解释数组：代码量最少，但每个消费者仍有独立解析与排序逻辑，容易在首帧和惰性序之间做出不同选择。
- 让 `tests/run.js` 在运行时直接 `require` 生产清单并移除字面量：运行时会更直接，但仓内多个旧专锁从源码提取 `const LOAD`；保留投影兼容面可以统一顺序而不同时迁移这些消费者。
- 动态执行 `index.js` 取得数组：能重用运行时定义，但入口会触碰浏览器宿主和初始化副作用，无法作为安全的静态检查与脚手架预演输入。

## Consequences

装载顺序漂移、缺项、重复声明、非静态路径和 API vault / router 逆序现在会在投影检查或测试启动处给出明确错误；脚手架预演与写盘使用相同清单生成过程。代价是 `tests/run.js` 仍保存一份生成后的字面量快照，必须在修改生产清单后运行 `node tools/production-load.js --write`，且测试文件更难手工定位其装载清单变化。

## 关联决定

[推演投递](../bug-fix/2026-12-20-turn-delivery.md) 规定如何确认宿主投递与推演落盘；这里只规定其模拟宿主测试装哪些模块。TX8 的 LOAD_ORDER 记录只描述单个引擎接线，不规定测试顺序。两项决定均保留。

## Verification

`node tools/production-load.js --check` 验证 794 个非 UI 模块按生产顺序投影。OPV29-Z5 锁覆盖幂等生成、首帧与 headless 去重、排序拒收、非静态路径、模拟宿主下的真实模块注册表及 CRLF。R379 定向复核通过投递、连接页、boot-report、segment-extract、module-registry、module-cycle 与 export-contract 检查；定向结果见 [R379 迭代记录](../../../../ITERATION_LOG.md)。全量回归与真实宿主验收仍待资源窗口恢复后执行。
