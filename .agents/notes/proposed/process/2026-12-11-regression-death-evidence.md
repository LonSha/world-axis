# Agent Note: 两趟全量回归的死亡现场证据（不是「内存不够」）

Status: proposed（evidence 存档；待查项未实现）

## Problem

我在 v2.655.0 的日志第一版里，把 `Wk8Bx1` 的死因写成「并发跑重门禁抢内存」。
那是**从现象倒推的猜测**，不是读数。把 `run.log` 尾部真读出来之后，现场是另一回事：

**Wk8Bx1**：`result.json` 记 `status: running`、`childPid: 23910`、`fullRun: true`；
`completed-sections.jsonl` 记 **111 节，最后一节 `ordinal 111 / pass 43 / fail 0`**。log 尾部原样：

```
  ✓ v2300: sameId null/空串不参与匹配（读失败不与缺失同形同源纪律）

  #  Node.js[23910]: void node::ResetStdio() at ../src/node.cc:670
  #  Assertion failed: ((*__errno_location ())) == (9)

----- Native stack trace -----
 1: 0x8eb890 node::Assert(node::AssertionInfo const&) [/usr/bin/node]
 2: 0x88bf24  [/usr/bin/node]
 3: 0x79e7dcf228  [/lib/aarch64-linux-gnu/libc.so.6]
 4: 0x79e7dcf30c  [/lib/aarch64-linux-gnu/libc.so.6]
 5: 0x7e8680 node::DefaultProcessExitHandlerInternal(node::Environment*, node::ExitCode) [/usr/bin/node]
 6: 0x84e330 node::Environment::Exit(node::ExitCode) [/usr/bin/node]
 7: 0x18af918  [/usr/bin/node]
```

读法：`errno 9` 是 `EBADF`（bad file descriptor），断在 `node::ResetStdio()`——该函数在**进程退出**时
复位 stdio 三件套，断言成立意味着它要复位的 fd 已经不在了。栈形是 `Environment::Exit` →
`DefaultProcessExitHandlerInternal` → `ResetStdio`，即崩在退出路径上，不是测试体内。
**这排除 OOM**：OOM 由 SIGKILL / ENOMEM / `Reached heap limit` 表达，不会给出 V8 之外的 native assertion。

**3e5Gzi**：`result.json` 记 `status: running`、`childPid: 26820`；`completed-sections.jsonl` 记
**167 节，最后一节 `ordinal 167 / pass 100 / fail 0`**；`run.log` 尾部是正常加载行与 ✓ 判据
（`N5` / `N5b` / `N6` 全绿），**没有崩溃栈**。这形态更像进程被外部终止，不是自己崩。

## Decision

**两趟不合并成一个结论**：一趟是 Node 退出路径的 stdio 断言，一趟是尾部无栈。
死因表述改为读数，不讲因果猜测：

- `Wk8Bx1` 死于 `ResetStdio` 的 EBADF 断言（退出路径），**与内存无直接证据**。
- `3e5Gzi` 形态不同，**待定**。
- 待查方向（只记不实现）：回归 runner 的 stdio 生命周期——后台 `setsid` + 日志重定向到文件时，
  父侧或 pipe 一侧先关，子进程退出时 `ResetStdio` 拿到已关闭的 fd。可能的修法：
  不把 stdio 挂到会在退出前被关闭的管道上；或在 runner 退出路径上不主动 destroy stdio。

## Consequences

- `plans/V41_MASTER_PLAN.md` §4 的「两次都是内存」整段改写；新增待办「回归 runner 的 stdio 生命周期」。
- `ITERATION_LOG.md` R341 §六 保留「我第一版给出的死因是错的」这段自述——**错误的推理过程也是记录**，
  删掉它等于把一次差点写进日志的假因果洗干净。
- 「回归跑动期间不并发跑装载 700 模块的门禁」这条纪律**保留**：它降内存峰值、降风险，是对的工程习惯；
  但它**不是**这两趟的死因，不能拿「我做过的事」当「事情的原因」。
- 现场目录已删（`3e5Gzi` / `LImkSA` / `Wk8Bx1` / 残留 lock），证据只此一份。

## Alternatives considered

- **「并发重门禁抢内存」当死因**：被否决。我在并发跑 `export-contract` / `dead-export-gate` 时确实见
  可用内存从 3.7 G 掉到 800 M，两件事时间上相邻——但相邻不是因果，而 log 里有确定的 native assertion。
  采纳它会让下一个人去查内存，而真正该查的是 stdio 关闭顺序。
- **把两趟合成一条「回归跑不完」**：被否决。两趟尾部的形态完全不同（有栈 / 无栈），
  合并会丢掉「`3e5Gzi` 根本不像自己崩」这条线索。
- **只写在日志里、不留单独 note**：被否决。日志是叙述，会被后续轮次压在下面；
  这里要的是**可以再被引用的原始读数**。