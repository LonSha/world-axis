# Agent Note: 连接请求按通道判断密钥仓就绪

Status: implemented

## Problem

装载顺序正确也不能证明 IndexedDB 可读。数据库打不开时，旧 `prime()` 把读取失败当作空记录，导致路由报告 `ready`。两条请求路径各自解释缺失的 Key，诊断不一致；一个慢迁移还会挡住其他通道。

## Decision

`engines/api-vault.js` 的内部读取区分空记录与失败，外部 `read()` 仍返回字符串。`prime()` 汇总失败数，路由仅在明确成功时报告 `ready`。`unavailable`、`warming`、`prime-failed` 描述共享预热状态，不代表所有通道都不能用。

`core/api-router.js` 的 `channelForRequest` 供已保存配置的模型列表和生成共用。遇到 `@vault` 时先等预热，再等实际通道的写入，两段共用 10 秒期限。取消生成只结束该请求的等待。结束时核对继承关系与去除尾斜线的地址；变化则返回 `not-configured`，无法解析占位符则返回 `vault-not-ready` 并附 `vaultBoot`。草稿不借用已保存的 Key。

存量迁移与新写入在同一通道内串行。只有写仓明确成功才把存量明文换成占位符。保存新配置先确认设置总线接受，再安排写仓；换地址不隐式保留原 Key。

独立连接测试的依赖由 `tests/dependency-guard.js` 的 `STANDALONE_DEPS` 按文件和包名登记。`tools/dep-audit.js` 优先单列这类引用。该脚本需要完整的 jsdom 和 fake-indexeddb，常规回归不加载它，不把缺包算作替身覆盖。

## Alternatives considered

- 把 fake-indexeddb 加到全局可选表只需一条声明，但仓库没有对应的零依赖替身，而且这会让产品模块误引它也能过审。

- 让共享启动 Promise 包含所有迁移：启动完成时所有配置都已处理，调用方更简单，但一个通道的慢写会让其他已可用通道一起超时。
- 仅按 `available()` 和 `read()` 的空串判断：不改变读取接口，代码最少，但既不能区分首次使用与数据库故障，也解释不了预热为何失败。

## Consequences

已预热通道不再等待其他通道迁移，但 `ready` 不保证指定通道有记录。路由保留既有写仓失败时回写明文的兼容策略，不能保证所有环境都加密落盘。两处写入都失败时，当前路由实例阻止复用旧缓存；写队列与失败标记不跨重载，配置与仓也不是跨存储原子事务。

## 关联决定

[生产装载顺序](../testing/2026-12-20-production-load-projection.md) 规定模块进入首帧的先后，本篇规定进入首帧之后如何判断可用。离线恢复和内联标签笔记只提到取消事件或多通道能力，不涉及就绪规则。

## Verification

`node tests/api-vault-wire-v2542.js` 覆盖 57 项，包括取消、拒写、继承变更与同通道串行。`node tools/api-connect-smoke.js` 通过 jsdom、fake-indexeddb 与回环 HTTP 验证冷启动、生成和存储打不开时零请求。真实浏览器与酒馆宿主不在这两项验证范围内。

`node tests/opv29-z5-dep-v2529.js` 检查工具路径与包名必须同时匹配，并核对人读和 JSON 输出。只提供 jsdom 时，独立脚本明确因缺少 fake-indexeddb 退出 1；不提供 `NODE_PATH` 时常规依赖守卫仍通过。工具改名时必须同步更新登记。
