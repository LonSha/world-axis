# Agent Note: 开发者面把墨色拿回来，手札补层次与触控区

Status: implemented

## Problem

v2.652.1 把 `#wa-panel.wc`（开发者面板）的整套变量也翻成了纸色，理由是「从纸色手札点进面板像屏幕突然变深」。这个理由是错的：面板里所有字色（`--wc-text-2/-3`、语义色、`.wa-dim`）都是按暖墨底定的浅色，底一变亮，满屏小字当场读不清 —— 要救就得把上百条字色规则一起重定。

同一版还有三处现场问题：手札的 `--wj-paper` 写得比 `--wj-ink` 更暗，卡片成了「陷进底里的凹坑」，三档亮度只差 6%，观感是「只剩一个颜色」；`.wj-list` / `.wj-hint-hot` / `.wj-pre` / `.wj-code` 在样式表里**一条规则都没有**，真宿主一带深色主题就现出黑底；待办页把 `advance()`、`absent`、`WA.aftermath` 这类标识符直接摆上屏。

## Decision

- 开发者面回到暖墨底（`--wc-ink:#14110d` 一套原值），手札仍是纸色。两套皮肤各管一面，「阅读面浅、工具面深」是刻意层级。**没有**再去动开发者档默认底色之外的东西。
- 手札纸色分三层：`--wj-ink` 底、`--wj-paper`（比底亮）抬起、`--wj-paper-2` 压下去，另加 `--wj-tray` 页签托盘。分档只靠底色方向 + 边框 + 字重，不加发光、不加玻璃。
- 黑块按来源逐类钉死，不靠改宿主：`code / pre / kbd / textarea / select / input / table / th / td / blockquote / hr / a` 全部走 `--wj-*`；`.wj-list`、`.wj-hint-hot`、`.wj-pre`、`.wj-code`、`.wj-dim`、`.wj-detail`、`.wj-blur`、`.wj-btn-danger`、`.wj-hit` 补上此前零规则的皮肤。
- 触控区：可点控件补到 ≥40px（页签按钮 46px、卡片 56px、诊断细链 40px、引用角标 36px）。开发者面页签、分类条、TOC、行内小按钮同步补 30–34px。
- 英文标识符改在**显示层**翻译：待办页加 `FN_LABEL`（写口名→动作名）与 `WHY_LABEL`（原因码→人话），`plainDetail()` 只换字面不动语义；集合外的 `state` / `urgency` / 原因码仍原值照留，只是不再带 `state=` / `urgency=` 这类键名。`ENTRY.fns` 保持英文原名 —— 专锁拿它核对引擎导出面。

## Alternatives considered

- 把开发者面的字色整体改深：能保住纸色面板，但要动上百条规则且每页视觉都要重审，代价远大于收益。
- 手札也回墨色：一条 `--wj-ink` 就能「只剩一个颜色」变回多色，但那与「手札纸色」的偏好相反，等于用一次回滚换掉上一版的产品决定。
- 只清 `code/pre` 两个元素：现场黑块不止一处（`.wj-list` 的 `li` 走宿主样式，`.wj-hint-hot` 无底），只修两个会留下同类洞。

## Consequences

开发者面回到浅字深底，`v2.652.1` 那版「面板变浅」的观感被撤销。手札保持纸色但三档分明。待办页与行动页的断言文案随显示层翻译跟位（`player-todo-v2627` 的 B7/F1/F2/F10、`player-action-v2626` 的 F2），并新增 B7b 断言：正文不出现 `WA.xxx` / `absent` / `no-entry`。`tests/player-todo-v2627.js` 的 N1 破坏锚点仍指 `storyChoice: { verb: '选择走向', fns: ['confirm'] }` 这一字面，故 `ENTRY` 结构不能改形。
