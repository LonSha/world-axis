# V34 拓展与优化双计划

从 `01075951` 起算。done 指功能已接入、通过本项定向回归，不代表整仓验收通过。每项均须能指出玩家入口或既有业务调用者；不把门禁、提交、分支算作产品。

| 项 | 交付目标 | 验收 | 状态 |
|---|---|---|---|
| EX1 即将到站 | 地图汇总跨地点在途者 | 剩余分钟升序；已到、未知、无有效时长者不入队 | done · `tests/whereabouts-v33.js` |
| EX2 同行名单 | 人物页列同地角色 | 不含本人；目的地相同但尚未到达的不算 | done · `tests/whereabouts-v33.js`「EX2」 |
| EX3 约定复盘 | 今日行程按约定展开履约步骤 | 读既有步骤记录，全量展开，失约与兑现不混淆 | done · `tests/schedule-loop-v33.js`「EX3」 |
| EX4 信任依据 | 人物页按事件展示修复或破裂过程 | 旧事件与本轮状态分行可区分；依据按轮次全量 | done · `tests/trust-repair-v33.js`「EX4」 |
| EX5 知情来源筛选 | 人物页按目击、收信、事实、判断分组 | 分组只是排版：不写存档、不改镜头权限 | done · `tests/lens-knows-v33.js`「J」 |
| EX6 文风对照 | 概览并排看最近两个有记录轮次 | 缺测与零值分开；不足两轮如实说 | done · `tests/rx-trend-log-v33.js` |
| EX7 请求耗时榜 | 工具页按发起功能看最长调用 | 只聚合同一轮；取单笔最长而非跨轮相加 | done · `tests/request-attrib-v33.js`「H」 |
| EX8 体检定位 | 从体检结果跳到对应设置或诊断页 | 只走 `WA.ui.goPage`，跳转不改设置 | done · `tests/world-checkup-v33.js`「H」 |
| EX9 表单回执 | 行动桌显示本次提交的业务编号和结果 | 拒收不写成功；成功/拒收/异常三态都带编号 | done · `tests/entry-forms-v33.js` |
| OP1 地图地点索引 | whereabouts 一次分组代替逐地扫描全员 | 保持登记顺序、人物顺序及未知分组 | done · `tests/whereabouts-v33.js`（V34 段） |
| OP2 地图世界钟快照 | 同次地图构建共用世界钟 | 跨日按世界钟进位；缺时钟不推测 | done · `tests/whereabouts-v33.js`「OP2」 |
| OP3 人物名单去重 | 人表与行程名单线性合并 | 同名只出现一次且保序 | done · `tests/whereabouts-v33.js`「OP3」 |
| OP4 下一站读口 | 区分路线未知和超出读数范围 | `known / unknown / outside-limit` 三态，地图分开写 | done · `tests/whereabouts-v33.js`「OP4」 |
| OP5 行程回收 | 日程过限走统一回收记录 | 淘汰顺序稳定，`WA.evict` 站点账与诊断面可查 | done · `tests/schedule-loop-v33.js`「OP5」 |
| OP6 信任回收 | 信任过限走统一回收记录 | 保留最近变化者并登记淘汰 | done · `tests/trust-repair-v33.js`「OP6」 |
| OP7 重复表单提交 | 业务调用进行时抑制重复请求 | 重绘后不重复写；异常后锁释放可重试 | done · `tests/entry-forms-v33.js`「OP7」 |
| OP8 文风缺测 | 趋势模块显式保留缺测轮 | 不把缺测画成好转；`measured / missing` 逐轮读出 | done · `tests/rx-trend-log-v33.js` |
| OP9 请求账单归并 | 聚合同一次调用的多来源读数 | 一次调用一行、token 只算一次；缺 token 不估算 | done · `tests/request-attrib-v33.js`「I」 |

补充：`tests/test-surface-gate.js` 的 EXEMPT 表登记了 `tests/section-progress.js`（回归进度记录器，无独立执行入口），修掉 V33 遗留的 orphan 红灯。

首批验证：`node tests/whereabouts-v33.js`。旧 V33 全量回归另记，不作为 V34 通过证据。