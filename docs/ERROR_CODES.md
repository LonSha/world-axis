# WorldAxis 拒收码手册（自动生成：`node tools/gen-error-codes.js`）

> 台账 version：`2.670.0`。**不要手改本文件** —— 生成源是 `reject-v2780.js`（见证/死表）、
> `reject-code-ledger.json`（基线）与产品源码扫描面，手改的内容下一次生成即被覆盖。

共 **2194** 个内联拒收码：见证 1187 / 死表 59 / 基线 948

三档的含义：**见证**=用产品真 API 把它跑出来过（行为改动会让见证失败，红灯）；
**死表**=已证结构不可达，且钉住「为何不可达」的锚点（锚点消失即红灯）；
**基线**=存量未分类（新增未分类码即红灯）。

## 见证（可执行）（1187）

| 码 | 出现之处 | 说明 |
| --- | --- | --- |
| `abilities-full` | engines/training.js | EXP-1：声明面到上限 ⇒ 如实报 abilities-full（不静默挤掉旧声明） |
| `act-absent` | engines/liaison.js, engines/rehearsal.js | rehearsal.run：改道要交给行动准入面真判 ⇒ 准入面缺席时这一步拒收（不自己算结论）（B7） |
| `action-refused` | engines/opportunity.js | opportunity.respond：行动侧拒绝 ⇒ 回滚阶段，不留「已接但没有动作」的悬空行（B6） |
| `action-throw` | engines/director-plan-log.js, engines/opportunity.js, engines/plot-gauge.js, compat/mvu.js | opportunity.respond：行动侧抛错 ⇒ 归因如实带出，不吞成「不可用」（B6） |
| `actor-claimed-by-other` | engines/coop.js | coop.confirm：这个角色被别的会话占着 ⇒ 拒收并带出持有者（不夺取）（拓展⑨） |
| `actor-missing` | engines/act-step.js, engines/appointment.js, engines/misbelief.js, engines/offstage-queue.js | V28 EXV28-01：给一个不在册的人查作息/生计/缺席 ⇒ actor-missing（不编一份生活） |
| `add-chain-threw` | engines/story-loop.js | N9:causal.addChain 抛错 ⇒ add-chain-threw 并报出断在 add-chain 那一步 |
| `adopt-budget-exhausted` | engines/plan.js | plan.adopt：同一轮内自动采用次数用尽 ⇒ 拒收（预算只在内存，不落盘）（N2） |
| `adopt-throw` | engines/canon.js | canon.adopt：落盘事务抛异常 ⇒ 如实归因，且**不留半份大纲**（v2.99.0） |
| `advanced` | engines/metabolism-clock.js | metabolismClock.worldTick：世界钟真前进 ⇒ 按小时推进已登记角色（advanced） |
| `affect-unavailable` | engines/action-desk-routes.js | action-desk 路由「affect.setChannel」在 owner affect 缺席时如实归因 affect-unavailable |
| `aftermath-wait` | engines/gen-gate.js | B1：收尾后余波不够 ⇒ 报哪一道闸门卡着与还要等几轮（wait 是「还要等」，不是「不许」） |
| `aftermathImpact-unavailable` | engines/action-desk-routes.js | action-desk 路由「aftermath.triggerIncident」在 owner aftermathImpact 缺席时如实归因 aftermathImpact-unavailable |
| `aged` | engines/parallel-world.js | R355：parallelWorld.ageBy 记下时间前进 ⇒ reason aged（带累计未推演天数与阈值） |
| `ahead-of-head` | engines/session.js | session.since：认的序号比服务端还多 ⇒ 这份客户端不是这条线上来的（拓展⑥） |
| `alias-cycle` | actors/registry.js | registry.bindAlias：自指登记（旧名就是现名 ⇒ 这条边没有意义，v2.97.0 O9） |
| `all-conflict` | engines/floor-settle.js | floorSettle.rollback：这一楼记的键全被后续楼层改过 ⇒ 无一可退，如实报 all-conflict |
| `all-duplicates` | engines/world-bridge.js | worldBridge.importLegends：同一包再收一次 ⇒ all-duplicates（ok:true / added:0 的读数，不是坏状态） |
| `all-steps-refused` | engines/rehearsal.js | rehearsal.preview：一步都没跑成 ⇒ 不登记预览（读的人会以为它被验证过）（B7） |
| `allowed` | engines/attire-state.js | R254 attire-state：已建档 + 换装理由在六理由内 ⇒ allowed（前置询问与 establish 同口径） |
| `already` | engines/coordinate.js, engines/world-blueprint.js, engines/world-seed.js | worldSeed.initConfirm：目标世界已带 meta.initFrom ⇒ 返回 already（ok:true 幂等，不是拒收）—— 确认后 _pending 已消费清空，再确认若先查 _pending 会误报 no-preview |
| `already-adopted` | engines/stage.js | stage.adopt：已经采纳了一套玩法 ⇒ 换玩法必须显式 replace（拓展⑦） |
| `already-answered` | engines/opportunity.js | opportunity.respond：已作废的行不得再作答（两态不可分）（B6） |
| `already-away` | engines/stall.js | stall：已经走开还再走一次 ⇒ already-away 且 ok（幂等，不重复搬货） |
| `already-back` | engines/stall.js | stall：本来就在还再回一次 ⇒ already-back 且 ok（幂等，不重复清标记） |
| `already-broken` | engines/world-promise.js | V39 EXV39-14：世界承诺对已违背的诺再兑现 ⇒ already-broken（不许洗白） |
| `already-chosen` | engines/story-window.js | 窗口：同一窗口只能选一次（第二次在委托 owner 之前就拒收） |
| `already-closed` | engines/arc-settle.js, engines/idle-fill.js, engines/interlude.js, engines/mend.js, engines/payoff-deadline.js, engines/probe.js, engines/witness-pool.js | V39 EXV39-17：空档填充对已收束的段再填 ⇒ already-closed |
| `already-consumed` | engines/offline-return.js | offlineReturn.consume：这一批早已经被消费过 ⇒ 幂等返回 already-consumed（重试不该把它记成两次消费） |
| `already-corrected` | engines/meme-contagion.js | V37 B4：同一念头纠偏两次 ⇒ 拒收 already-corrected |
| `already-covered` | engines/org.js | org.deliverToProject：精确档项收满即停 ⇒ 报 already-covered（B5） |
| `already-decided` | engines/inst.js, engines/social-legacy.js | inst.decide：同一项决策不许批两次（已决的案不能再决）（拓展④） |
| `already-delivered` | engines/region.js | region.deliver：同一件事不许落地两次（拓展⑥） |
| `already-enrolled` | engines/institution-repair.js | V37 B3：同一制度登记第二次 ⇒ 拒收 already-enrolled（不静默覆盖旧档） |
| `already-exists` | engines/city-folklore.js, engines/foreshadow-tree.js, engines/legacy-oath.js, engines/memory-wear.js | EXP-7：同一个活动 id 已经筹备过 ⇒ 如实报 already-exists（不静默覆盖既有活动行） |
| `already-handled` | engines/exit-rite.js, engines/livelihood.js, engines/loose-ends.js, engines/posthumous.js, engines/reputation-after.js, engines/world-bounds.js | V28 重复处置统一码：这条已交代 / 世界已定住 / 遗物已归人 ⇒ already-handled（「already」只留在 success 面） |
| `already-healed` | engines/injury-state.js | V37 B4：已愈的伤再治一次 ⇒ 拒收 already-healed |
| `already-hurt` | engines/injury-state.js | V37 B4：同部位同档再伤一次 ⇒ 拒收 already-hurt（不叠层，要更重才行） |
| `already-judged` | engines/letter-post.js | V28 EXV28-32：同一封信判两次 ⇒ already-judged（v2.529.0 改名：原 already-arrived 与 freight 的死码撞名） |
| `already-laid` | engines/stall.js | stall：一人一摊 ⇒ already-laid（第二张摊会把同一批货锁两遍） |
| `already-landed` | engines/intervention-meter.js | V37 EXV37-18：同一条指令落两次 ⇒ 第二次报 already-landed（分子不许重复计） |
| `already-linked` | engines/phone-bridge.js, engines/thread-merge-guard.js | V40 EXV40-10：同一对重复 link ⇒ already-linked（幂等，账不膨胀） |
| `already-live` | engines/thread-sprout.js | V28 EXV28-12：同一条线接第二次 ⇒ already-live（不重复占版面） |
| `already-named` | engines/stranger-face.js | V39 EXV39-11：陌生人脸已经有名字后再命名 ⇒ already-named（不许静默改名） |
| `already-netted` | engines/pursuit-chain.js | V37 B3：已收网的链再落一条线索 ⇒ 拒收 already-netted |
| `already-noted` | engines/interlude-tick.js | R355：同一伏笔再次到期 ⇒ 不在分支树上重复长格，进 gaps already-noted |
| `already-open` | engines/hazard.js | hazard.weatherTrigger 同地同天气**不堆行**（只累加触发计数，v2.138.0 E7） |
| `already-paid` | engines/payoff-deadline.js, engines/world-promise.js | V39 EXV39-14：世界承诺对已兑现的诺再违背 ⇒ already-paid（那叫翻案） |
| `already-pinned` | engines/thread-anchor.js | V40 EXV40-11：已钉过再钉 ⇒ already-pinned（不许改写出处） |
| `already-promised` | engines/world-promise.js | V39 EXV39-14：世界承诺重复许同一个诺 ⇒ already-promised（要重提请用 restate） |
| `already-ran` | engines/rule-pack.js | N6：同轮重复调用 ⇒ already-ran（lastRound 落盘去重，做过就是做过） |
| `already-recording` | core/rand.js | 录制中拒绝再开一卷（防一卷覆盖一卷、前一卷静默丢失） |
| `already-refunded` | engines/ruling.js | EXP-6：撤销处罚**不重复退款** ⇒ 第二次如实报 already-refunded（这一笔已经退过了） |
| `already-rejoined` | engines/schism-seats.js | V37 B3：同一势力合派第二次 ⇒ 拒收 already-rejoined |
| `already-replied` | engines/letter-post.js | V28 EXV28-32：同一封回两次 ⇒ already-replied |
| `already-revoked` | engines/flashbulb-lock.js | V39 EXV39-04：flashbulbLock 对已推翻的再推翻 ⇒ already-revoked |
| `already-seeded` | engines/meme-contagion.js | V37 B4：同一宿主同一句念头再种一次 ⇒ 拒收 already-seeded（不是新念头） |
| `already-settled` | engines/appointment.js, engines/commission.js, engines/consequence-schedule.js, engines/eccentric-threads.js, engines/inheritance-event.js, engines/inst.js, engines/story-window.js, engines/world-promise.js | inst.settle：同一笔违约不许结两次（不静默改判）（拓展④） |
| `already-sound` | engines/institution-repair.js | V37 B3：修一处还没坏的制度 ⇒ 拒收 already-sound（不假装收了钱修好了） |
| `already-split` | engines/schism-seats.js | V37 B3：同一势力分第二次 ⇒ 拒收 already-split（不覆盖第一次的分席账） |
| `already-today` | engines/followup-gate.js | followupGate：同日已提醒过 ⇒ already-today（fire 侧同样拒） |
| `already-transited` | engines/stage.js | stage.transit：同一条迁移不许换两次（阶段只能往前走一格）（拓展⑦） |
| `already-written` | engines/plan-audit.js | A2：已写过的章不进复验面 ⇒ 拒收（它不再是可以改的东西） |
| `ambiguous-label` | engines/world-graph.js | Y7：按显示名定位命中多个同名节点 ⇒ 报 ambiguous-label 并列出候选（**不猜**：猜一个就等于替用户在两个人里选了一个） |
| `anchored` | engines/vitals.js | vitals.sweep：首次见到世界钟 ⇒ 只记锚点、不追溯推进（不猜之前过了多久） |
| `anchors-full` | engines/offline-tick.js | offlineTick.anchor：活动锚达到配置上限后拒收新锚（v2.151.0 RX2） |
| `anonymous` | core/permissions.js | permissions.adopt：匿名即**收回**闸门当前使用者（退到未启用态），不是登记一个「什么都不许的座」（X6） |
| `apply-not-implemented` | engines/inject-tier.js | 注入分档：mode=apply 本版未实现 ⇒ 明说拒绝（不静默当 shadow 跑） |
| `apply-throw` | engines/offline-tick.js, engines/story-choice.js | offlineTick.tick：逐轮推演回调异常如实记入故障读数（v2.151.0 RX2） |
| `appointment-absent` | engines/schedule-loop.js | 约面整体缺席（appointment.settle 不在）⇒ 日程推进如实自报，不静默空转 |
| `archive-failed` | engines/events.js | EXV8-3 排期兑现：归档写口**当场抛错** ⇒ 该笔如实记 archive-failed（不吞成兑现成功，整批其余行照常） |
| `archive-tail-unavailable` | engines/player-archive.js | V9 real owner rejection: archive-tail-unavailable |
| `archive-too-big` | engines/player-archive.js | EXV8-6 作者私密归档：攒到上限份数后UTF-8 总量越过 524288 字节 ⇒ archive-too-big 并给出真实体量（长局不静默丢作品，也不写一份被截断的包） |
| `archive-write-failed` | engines/player-archive.js | EXV8-6 作者私密归档：本机存储写失败（配额/私隐模式）⇒ archive-write-failed 并带回错误（不许报 captured 而其实一份都没落下） |
| `archived` | core/commit.js | commit.replay：该 opId 提交过、但完整回执已按 cap 环形挤出 ⇒ 答 archived（凭据留在摘要台账，「做过」与「从未做过」不同形） |
| `assembled` | engines/assemble-write.js, engines/hearsay-ledger.js | V28 EXV28-11：维度够了才拼 ⇒ assembled |
| `attach-threw` | engines/summarizer-adapter.js | 摘要适配：attach 抛错如实归因 |
| `attenuated` | engines/noesis.js | noesis.perceive：人在场但感知容量被削弱 ⇒ 报 range:impaired + attenuated（「他没注意到」与「他不在场」是两回事：一个是叫他一声，一个是走开） |
| `attire-unavailable` | engines/disguise-write.js | V38 B1：disguise-write 在 attire-state 不在场时如实拒收（不假装换过衣服） |
| `attrs-empty` | engines/fate.js | OPT-8：声明了判定面却没有合法属性名（声明写坏了）⇒ 如实报 attrs-empty（与 attrs-off 分列：一个是关掉、一个是写坏了） |
| `attrs-off` | engines/fate.js | OPT-8：这一局声明关闭判定面（非数值叙事）⇒ 公式式 DC 一律拒收 attrs-off（不回落旧白名单） |
| `audit-absent` | engines/save-health.js | save-health：capacity-audit 整个不在场 ⇒ 水位/义务面报 audit-absent（同上，与 disabled 分列） |
| `audit-skipped` | engines/persona-anchor.js | PA：严格审查关掉后，下游正文审查直接跳过 ⇒ audit-skipped（并如实说跳过了） |
| `auto-adopt-off` | engines/plan.js | plan.adopt：自动采用开关默认关 ⇒ 一律拒收，一个字节都不写（N2） |
| `auto-off` | engines/farfield.js | farfield.auto：总开关开着而自动推进未开 ⇒ 拒收 auto-off（与 disabled 分列：一个是意图，一个是没要求） |
| `awaiting-after` | engines/plan.js | plan.current：剩下的步都被前置卡住 ⇒ 如实报「等前置」，不挑一步顶上（拓展①） |
| `backward` | engines/offline-return.js | offlineReturn.recover：now 早于活动基准（时钟回拨 / 同刻重入）⇒ 拒收 backward（不把负时长当 0） |
| `bad-action` | core/audit-log.js, engines/director-review.js | auditLog.record：动作名为空 ⇒ 如实拒收且**不进环**（不静默记一条无名事实，v2.111.0 plan-2 #67） |
| `bad-actor` | engines/collab.js | collab.claim/release/noteConflict：actor 为空 ⇒ bad-actor（缺字段不猜：不按次序编一个人名，v2.112.0 plan-2 #37） |
| `bad-after` | engines/plan.js | plan.expand：前置步指向自己或更后面的序号 ⇒ 会成环，拒收（拓展①） |
| `bad-anchor` | engines/chrono.js | chrono.record：锚点名为空 ⇒ 如实拒收（不记一条没有锚点的变更，v2.112.0 plan-2 #31） |
| `bad-args` | engines/causal.js | defer 传 0 或非数 |
| `bad-audience` | engines/observation-projection.js | observationProjection：要补缺席者却没给 audience ⇒ bad-audience |
| `bad-base` | engines/chrono.js, engines/consequence-interest.js, engines/rumor-weather.js, engines/weighted-draw.js | V39 EXV39-18：后果的息的初始分量 ≤ 0 ⇒ bad-base（0 等于它从不重要） |
| `bad-behavior` | engines/shadow.js | shadow.recordExperience：观察结果词必须在 NOTICE 里，不猜（B4） |
| `bad-blueprint` | engines/world-blueprint.js | worldBlueprint.previewImport：蓝图不是对象、或缺 ids 结构 ⇒ 拒收（形状不对就不谈内容） |
| `bad-bp-keys` | engines/world-blueprint.js | worldBlueprint.previewImport：蓝图含未知顶层键 ⇒ 拒收并列出（未来格式或恶意载荷 —— 静默收下等于把「不确定能装」伪装成「装下了」） |
| `bad-bp-ver` | engines/world-blueprint.js | worldBlueprint.previewImport：bpVer 对不上 ⇒ 拒收并给出 got/supported（不按 v1 猜着收 —— 未知版本的蓝图装下去会静默污染目标存档） |
| `bad-branches` | engines/schism-seats.js | V37 B3：同一个人同时出现在两派名单里 ⇒ 拒收 bad-branches 并报重叠人 |
| `bad-budget` | engines/rule-pack.js | E7：模板调用预算非法 ⇒ bad-budget（与轮次分开点名） |
| `bad-callback` | engines/defer-token.js | deferToken：回调非函数 ⇒ bad-callback（schedule 与 serial 同判） |
| `bad-cat` | ui/panel.js | V10 OPV10-9: ui.showCat 传入非法分类名 ⇒ bad-cat 拒收并返回 valid 列表 |
| `bad-cause` | engines/affection-decay.js | V37 B3：一次性断关系却没给原因 ⇒ 拒收 bad-cause（不许无由地掉一档） |
| `bad-cause-kind` | engines/attire-state.js | R254 attire-state：update 的 cause kind 不在 action/env/posture/time 内 ⇒ bad-cause-kind |
| `bad-chain` | core/commit.js | commit.commit / flush / retryEffects：链参数缺失或非对象 ⇒ 拒收 bad-chain（三条入口同一口径，不各自造一个码） |
| `bad-char` | engines/kaleidoscope.js | formula 写不认识的单字符 |
| `bad-choice` | engines/opportunity.js, engines/story-window.js | opportunity.respond：作答词必须落 take/decline/defer 之一（B6） |
| `bad-claims` | engines/memory-conflict.js | V39 EXV39-06：记忆冲突裁决的 claims 不是数组 ⇒ bad-claims |
| `bad-class` | engines/map-editor.js | 地图编辑：未知道路等级 |
| `bad-conflict` | engines/collab.js | collab.resolve：冲突 id 归一后为空 ⇒ bad-conflict（与 bad-session 分开：冲突与会话是两个对象，把前者报成后者会让排查查错表，v2.112.0） |
| `bad-continuation` | engines/world-seed.js | V9 real owner rejection: bad-continuation |
| `bad-continuation-current` | engines/world-seed.js | V9 real owner rejection: bad-continuation-current |
| `bad-continuation-pack` | engines/player-archive.js | V9 real owner rejection: bad-continuation-pack |
| `bad-continuation-person` | engines/world-seed.js | V9 real owner rejection: bad-continuation-person |
| `bad-continuation-relation` | engines/world-seed.js | V9 real owner rejection: bad-continuation-relation |
| `bad-coord` | engines/canon.js, ui/panel.js | canon.locate：坐标语法不对（`zz` / `A` / 空串一律照实拒收——人写的坐标往往不是坐标，v2.99.0） |
| `bad-count` | engines/anonymous-mass.js, engines/consequence-interest.js, engines/testimony-drift.js, engines/witness-pool.js | V39 EXV39-18：后果的息的发生次数非正整数 ⇒ bad-count |
| `bad-damage` | engines/institution-repair.js | V37 B3：登记制度时 damage 越界（9 > MAX_DAMAGE）⇒ 拒收 bad-damage，不夹到上限 |
| `bad-days` | engines/affection-decay.js, engines/interlude-tick.js, engines/memory-wear.js, engines/payoff-deadline.js | EXP-3：工期不是正整数 ⇒ 如实报 bad-days（不静默当成一天 —— 工期不静默） |
| `bad-defer` | core/commit.js | commit.defer：副作用不是函数 ⇒ 拒收 bad-defer（登记一个不可执行的东西等于把「事务后要做什么」变成空承诺） |
| `bad-delta` | engines/beast-bond.js, engines/era-cycle.js, engines/fondness.js, engines/gauge.js, engines/stage.js | gauge.step 传 NaN / ±Infinity（本版从 missing-fields 里拆出的独立根因） |
| `bad-diff` | engines/gauge.js | N11:gauge.bandOf 差值非有限 ⇒ bad-diff(不把「算不出来」读成第 0 档) |
| `bad-distance` | engines/map-editor.js, engines/protagonist-gravity.js | V39 EXV39-16：主角引力的距离不在封闭表 ⇒ bad-distance（越远送到面前代价越高） |
| `bad-doc` | engines/summarizer-adapter.js | 摘要适配：文档不是对象拒收 |
| `bad-edge-kind` | engines/world-graph.js | Y7：边来源名单里出现未知类名 ⇒ 整条拒收并带回 edgeKinds（与节点侧 bad-kind 同口径，不做静默忽略） |
| `bad-effect` | core/commit.js | U2 批次⑤：副作用登记给的不是函数（形状不合法）⇒ bad-effect —— 「这一步没做成」与「这一步做完了」在读数上必须分得开 |
| `bad-enabled` | engines/backstage.js | V9 real owner rejection: bad-enabled |
| `bad-epoch` | engines/era-shift.js | V37 EXV37-13：表外纪元整次拒收，并带出可选词表 |
| `bad-every` | engines/rule-pack.js | E7：模板轮次间隔非法 ⇒ bad-every（与预算分开点名） |
| `bad-evidence-kind` | engines/branch-continuity.js | 分支证据：证据种类非法拒收 |
| `bad-facing` | engines/body-anatomy.js | 朝向不在四表中（写错或拼错）⇒ bad-facing |
| `bad-faction` | engines/faction-graph.js | factionGraph.edgeOf 自环 / 未知势力名 ⇒ bad-faction（v2.139.0 E9 新增） |
| `bad-factor` | engines/map-editor.js, engines/perf-trace.js | perfTrace.setThresholds：factor <= 1 或非有限数 ⇒ 拒收（劣化与改进不可分辨，v2.109.0） |
| `bad-fail-policy` | engines/rule-pack.js | E7：失败策略不在封闭词表（stop/skip）⇒ 如实报出并把词表带回来 |
| `bad-fn` | engines/causal.js | causal.record / replayWith 收到非函数时如实拒收 |
| `bad-format` | core/audit-log.js, core/rand.js, engines/checkpoints.js, engines/dep-check.js, engines/org.js, engines/rule-pack.js, engines/tape-store.js | 信封格式号非有限值 / 不是 JSON / 没有 worldaxisCheckpoint 标记 |
| `bad-gap` | engines/idle-fill.js | V39 EXV39-17：空档填充的时长不可信 ⇒ bad-gap |
| `bad-guarantor` | engines/mend.js | mend.step：担保人就是当事人之一 ⇒ 第三方才叫担保（拓展②） |
| `bad-heirs` | engines/inheritance-event.js | V37 B3：继承名单不是数组 ⇒ 拒收 bad-heirs（可空数组，但不许给字符串） |
| `bad-host` | ui/ui-host.js | A① uiHost.mount/refresh/dispose：宿主不是对象 ⇒ bad-host（不假装挂上了） |
| `bad-id` | engines/chrono.js, engines/foreshadow.js, engines/kaleidoscope.js, engines/lingqi.js | setDerive/setRule 传含空格的 id |
| `bad-idle` | engines/followup-gate.js | followupGate：静止分钟非数或为负 ⇒ bad-idle（不拿 0 冒充） |
| `bad-impact` | engines/events.js | R333 静默轮：事件排期震级越界（99）⇒ 拒收 bad-impact 并报出域 0..9（不夹逼） |
| `bad-index` | engines/map-editor.js | 地图编辑：顶点下标越界 |
| `bad-items` | engines/inject-delta.js | V27 OPV27-9：信息增量账 measure() 入参不是数组 ⇒ bad-items（不把乱入参当空轮） |
| `bad-json` | engines/map-editor.js, engines/rule-pack.js, engines/world-snapshot.js, ui/panel.js | panel：依赖体检的输入框是空的 / JSON 语法坏 ⇒ 拒收说清是「JSON 坏了」（不并进引擎的 bad-shape） |
| `bad-key` | engines/defer-token.js | deferToken：键为空 ⇒ bad-key（无键就没法算代际） |
| `bad-kind` | engines/act.js, engines/events.js, engines/gen-gate.js, engines/insolvency.js, engines/inst.js, engines/karma.js, engines/life.js, engines/lifeline.js, engines/lingqi.js, engines/mend.js, engines/opportunity.js, engines/org.js, engines/region.js, engines/shadow.js, engines/time-density.js, engines/tolerance.js, engines/weather.js, engines/world-graph.js, engines/world-promise.js, engines/world.js | V39 EXV39-15：时间密度的时段类型不认识 ⇒ bad-kind（否则容量就成了调用方的参数） |
| `bad-lane` | engines/economy.js, engines/region.js | region.register：渠道名不在表里 ⇒ 拒收并带出允许值（拓展⑥） |
| `bad-layer` | engines/map-editor.js | 地图编辑：往不存在的图层加面 |
| `bad-layer-or-key` | engines/perf-trace.js | perfTrace.mark：层不在封闭集合（或键为空）⇒ 如实拒收、不计数（v2.102.0） |
| `bad-lens` | engines/perspective-lock.js | perspective.assign：视角名不在 LENSES 五档里 ⇒ bad-lens + allowed（自造视角等于自造判定，下一手无从接手） |
| `bad-mark` | engines/mass-memory.js, engines/stranger-face.js | V39 EXV39-11：陌生人脸的自由文本记号 ⇒ bad-mark（记号是封闭表） |
| `bad-medium` | engines/record-decay.js | V39 EXV39-05：记载衰减对不认识的载体（bamboo）⇒ bad-medium（不默认成纸） |
| `bad-minutes` | engines/difficulty.js, engines/time-density.js, engines/weather.js, engines/world.js | V39 EXV39-15：时间密度的时长不可信 ⇒ bad-minutes |
| `bad-mode` | render/inject.js | V41 §1：边界开关写入口收到 off / facts / facts+hints 以外的值 ⇒ 拒收 bad-mode 并带回 got（不静默回落默认档） |
| `bad-motive` | engines/rumor.js | rumor.relay 传四值以外的动机 ⇒ 拒收（不静默当 honest，v2.96.0 X3） |
| `bad-need` | engines/act.js, engines/gauge.js | act.add：写了资源却没给量 ⇒ 必要条件不完整（B1） |
| `bad-needs` | engines/org.js | org.parseNeeds：档位词表外的词不猜、不回落，照实拒收（B5） |
| `bad-number` | engines/kaleidoscope.js, engines/length-policy.js | formula 写 1.2.3 |
| `bad-offer` | engines/bargain-session.js | V37 B3：出价给了 0 ⇒ 拒收 bad-offer（不按「白拿」处理） |
| `bad-op` | engines/branch-continuity.js, engines/collab.js, engines/coop.js, engines/dream.js, engines/kaleidoscope.js | 分支证据：非对象操作拒收 |
| `bad-outline` | engines/canon.js, ui/panel.js | canon.adopt：收到不是大纲的东西（面板从没试算过就点采纳 / 外部传了空值，v2.99.0） |
| `bad-pack` | engines/player-archive.js, engines/world-seed.js | worldSeed.importPack：包是对象但缺 seed 字段 ⇒ 同一个 bad-pack（形状缺件，与「不是对象」同处置：重打包） |
| `bad-pack-ver` | engines/world-seed.js | worldSeed.importPack：包格式版本与支持的 PACK_VER 不符 ⇒ 拒收 bad-pack-ver（带 supported）—— 「包是好的只是旧」与「包是坏的」处置不同（等迁移器 vs 重打包） |
| `bad-pair` | engines/inst.js, engines/mend.js | mend.mark：自己和自己 ⇒ 这不是一段关系，不记这条账（拓展②） |
| `bad-part` | engines/injury-state.js | V37 B4：受伤报了一个不认的部位（tail）⇒ 拒收 bad-part 并报允许集 |
| `bad-path` | engines/coop.js, engines/kaleidoscope.js, engines/offline-tick.js | setDerive 传空白 path（resolvePath 首筛，内部可达） |
| `bad-pay` | engines/haul-risk.js, engines/institution-repair.js, engines/pursuit-chain.js | V37 B3：修的代价给了非数 ⇒ 拒收 bad-pay（不按 0 处理） |
| `bad-payload` | engines/intake-dispatch.js, engines/world-bridge.js | worldBridge.importLegends：legends 不是数组 ⇒ bad-payload（负载形态不对） |
| `bad-people` | engines/world.js | 空旅客名单 |
| `bad-perms` | engines/inst.js, engines/session.js | session.join：申请的权限不在具名表里 ⇒ 不给他一个编不出的权限（拓展⑥） |
| `bad-phase` | engines/phase-transition.js, engines/ruling.js | EXP-7：顺序不对（刚筹备完就直接报名，跳过了开放报名）⇒ 如实报 bad-phase（程序有先后 —— 不许跳段） |
| `bad-plan` | engines/campaign.js | campaign.planSave：传进来的不是对象（如实报 bad-plan，不当成空计划存下） |
| `bad-plan-id` | engines/campaign.js | campaign.planDelete：空 id 的删除（不猜「你想删哪一个」） |
| `bad-point` | engines/map-editor.js | 地图编辑：点查询的坐标不是数 |
| `bad-points` | engines/map-editor.js | 地图编辑：坐标不是数 |
| `bad-price` | engines/bargain-session.js, engines/economy.js | economy.price：价格非正数 ⇒ 这不是一个价（拓展③） |
| `bad-priority` | engines/events.js | events.schedule 传越界优先级 99（合法域 0..9） |
| `bad-projection` | engines/observation-projection.js | observationProjection：交给 sole 的东西不是投影 ⇒ bad-projection |
| `bad-proof-kind` | engines/meme-contagion.js | V37 B4：证据形态自造（rumor）⇒ 拒收 bad-proof-kind 并报允许集 |
| `bad-proposal` | engines/coop.js | coop：提议 id 是空的 ⇒ 不凭一个空 id 裁决（确认/拒绝/重试同一道闸）（拓展⑨） |
| `bad-qty` | engines/economy.js, engines/freight.js, engines/haul-risk.js | economy.stock：数量不是正整数 ⇒ 不记一笔说不清的到货（拓展③） |
| `bad-range` | engines/kaleidoscope.js | range 缺 min/max 或 max<=min |
| `bad-reason` | engines/anonymous-mass.js, engines/inst.js, engines/witness-pool.js | V39 EXV39-07：无名之众的理由不在封闭表里 ⇒ bad-reason（写不出来的理由不许用） |
| `bad-ref` | engines/kaleidoscope.js | formula 写 $+1（$ 后无名字） |
| `bad-relevance` | engines/protagonist-gravity.js | V39 EXV39-16：主角引力的相关性越界 ⇒ bad-relevance（0 = 无关却 cast） |
| `bad-resource` | engines/org.js | grant/transfer 空资源名或非正数量 |
| `bad-return` | engines/player-ledger.js | 簿子 remove 返回非对象 ⇒ 不伪装成「删成功」 |
| `bad-roll` | engines/success-grade.js | successGrade：骰点非 1..100 整数 ⇒ bad-roll |
| `bad-round` | engines/backstage.js, engines/beat-ledger.js, engines/gen-gate.js, engines/rule-pack.js | E7：轮次不是有限数 ⇒ 拒收（NaN 不得被当成某一轮） |
| `bad-rounds` | engines/crowd-contagion.js, engines/injury-state.js, engines/institution-repair.js, engines/interlude-tick.js, engines/meme-contagion.js | V39 EXV39-08：人群传染的轮数 1.5 ⇒ bad-rounds（轮数是整数） |
| `bad-scale` | engines/idle-fill.js, engines/protagonist-gravity.js | V39 EXV39-17：空档填充把大事当小事填 ⇒ bad-scale（大事请走 elsewhere） |
| `bad-scope` | engines/checkpoints.js, engines/coordinate.js | checkpoints.resolveScope 传不在白名单里的范围 |
| `bad-seats` | engines/schism-seats.js | V37 B3：分席给负数（-1）⇒ 拒收 bad-seats |
| `bad-seed` | core/rand.js | 非有限种子如实拒收复核（NaN/Infinity 不得被当成某个种子） |
| `bad-seed-keys` | engines/world-seed.js | worldSeed.importPack：种子里出现白名单外的键 ⇒ 拒收 bad-seed-keys（带 extra）—— 不认识的键 = 未来格式或恶意载荷，静默收下等于把「不确定能装」伪装成「装下了」 |
| `bad-segments` | engines/kaleidoscope.js | map 缺 segments / segments 里 max 非数 |
| `bad-seq` | engines/session.js | session.since：交上来的序号不是个数 ⇒ 不猜你要哪一段（拓展⑥） |
| `bad-session` | engines/collab.js | collab.open/close/claim：会话标识归一后为空 ⇒ bad-session（不建一个无名会话，v2.112.0 plan-2 #36） |
| `bad-sev` | engines/injury-state.js | V37 B4：受伤报了一个不认的严重度（scratch）⇒ 拒收 bad-sev 并报允许集 |
| `bad-shape` | engines/dep-check.js, engines/pending-center.js, engines/rule-pack.js, engines/world-snapshot.js, actors/registry.js | pendingCenter.items：来源在场但 pending() 返回形状归一不了 ⇒ 如实进 skipped（不猜字段） |
| `bad-side` | engines/body-anatomy.js | 画面侧只有左/右两种（写「中心」之类）⇒ bad-side |
| `bad-sig` | engines/world-seed.js | worldSeed.importPack：签名不是 8 位十六进制 ⇒ 拒收 bad-sig（带 got）—— 签名是去重的唯一依据，格式坏即无法判重 |
| `bad-size` | engines/map-editor.js, engines/map-generator.js | 地图编辑：拖框尺寸为负 |
| `bad-slot` | actors/registry.js | setPersonaDice 指定不存在的槽位 |
| `bad-snapshot-ver` | engines/world-snapshot.js | Y5：快照格式版本不在 ACCEPTED ⇒ 拒收并说明差异（不做「尽力而为」的降级） |
| `bad-source` | engines/world.js | world.addBlock：封锁来源必须是登记过的三种之一，不猜（B2） |
| `bad-step` | engines/plan.js | plan.expand：步骤不是对象 / 没有文本 ⇒ 不猜一步空白（拓展①） |
| `bad-stock` | engines/schism-seats.js | V37 B3：分库给负数（-1）⇒ 拒收 bad-stock |
| `bad-strategy` | engines/collab.js, engines/ensemble.js | collab.resolve：策略不在封闭集合里 ⇒ bad-strategy 并附可选策略（**不自动裁决**：分歧怎么判必须由人显式说出，v2.112.0 plan-2 #40） |
| `bad-tape` | core/rand.js, engines/tape-store.js | replay 收到不是磁带的入参时如实拒收（不按空卷假装走一遍） |
| `bad-target` | engines/success-grade.js | successGrade：目标非 1..100 整数 ⇒ bad-target（ladder 同判） |
| `bad-task` | engines/collab.js | collab.settle 任务号不存在 ⇒ bad-task（v2.139.0 E10 新增） |
| `bad-time` | engines/act.js, engines/events.js, engines/life.js, engines/scene-slice.js, engines/world.js | addSchedule end<=start |
| `bad-times` | engines/nostalgia-bias.js | V39 EXV39-03：怀旧偏置的想起次数 1.5 ⇒ 拒收 bad-times（次数必须是正整数） |
| `bad-token` | engines/session.js | session：票不对（指纹不符）⇒ 不认这张票（验票/发言/续传/卸座同一道闸）（拓展⑥） |
| `bad-trigger` | engines/events.js | events.schedule 排期参数不成形（repeat 缺正 intervalMs / delayed 缺 at\|inMs / conditional 缺 condition） |
| `bad-turn` | engines/body-anatomy.js | 换向理由码不在 turn 表里 ⇒ bad-turn |
| `bad-upgrade-cause` | engines/appearance.js | R254 appearance：动态升级原因不在三因白名单内 ⇒ bad-upgrade-cause |
| `bad-use` | engines/world.js | world.addUse：用途词必须在 USE_KINDS 里，不猜（B2） |
| `bad-verdict` | engines/beat-report.js, engines/letter-post.js | A1：档位不在四值白名单 ⇒ 整次拒收并带回 allowed（不做「宽容降级」） |
| `bad-version` | core/audit-log.js, core/rand.js, engines/org.js, engines/summarizer-adapter.js | 摘要适配：不支持的格式版本拒收 |
| `bad-view` | engines/attire-state.js | R254 attire-state：crop 的视角不在六档内 ⇒ bad-view（视角裁剪不静默退化） |
| `bad-weight` | engines/coincidence-budget.js, engines/rivalry.js, engines/time-density.js | V39 EXV39-15：时间密度的权重不在封闭表 ⇒ bad-weight |
| `bad-width` | engines/map-editor.js | 地图编辑：路宽为零 |
| `bad-word` | engines/kaleidoscope.js | formula 写裸单词 |
| `bad-zone` | engines/reader-attention.js | reader-attention.score：zone 不在 head/body/tail ⇒ 拒绝该源（猜一个分区等于给一个不存在的注意力发工资） |
| `batch-cancelled` | core/store.js | store.batch：最外层提交复核未通过，撤销批内候选 |
| `beat-ledger-absent` | engines/world-lab.js | Y9：拍账（beatLedger.view）缺席 ⇒ 拍引擎联动拒收，不自造一份拍序 |
| `beat-order-locked` | engines/beat-ledger.js | A3：模型自报的拍号与引擎账不符 ⇒ 拒收并留痕（拍号由引擎推进，模型自改不算数） |
| `beatLedger-unavailable` | engines/action-desk-routes.js | action-desk 路由「beatLedger.plan」在 owner beatLedger 缺席时如实归因 beatLedger-unavailable |
| `beatReport-unavailable` | engines/action-desk-routes.js | action-desk 路由「beat.report」在 owner beatReport 缺席时如实归因 beatReport-unavailable |
| `belief-not-found` | engines/misbelief.js | V28 EXV28-07：纠正一个他没信过的事 ⇒ belief-not-found（不顺手造一条） |
| `below-floor` | engines/identity-match.js | identityMatch：最高分仍低于地板 ⇒ status unknown 且 reason below-floor |
| `below-threshold` | engines/action-desk-routes.js, engines/flashbulb-lock.js, engines/hazard.js, engines/human-realism.js, engines/posthumous.js | V39 EXV39-04：flashbulbLock 对情绪 0.3（< 阈值 0.85）⇒ below-threshold（不越权锁） |
| `blank` | core/input-guard.js | 输入边界：纯空白串不是有效文本（v2.84.0 新增） |
| `blocked` | engines/agency.js, engines/plan.js | plan.current：当前步受阻 ⇒ 如实报「该决策了」（带出受阻步与原因）（拓展①） |
| `blocked-delivered` | engines/world.js | world.effectiveBlockOf：投递层封了该通道 ⇒ 报投递层（与天气层分列）（B2） |
| `blueprint-absent` | engines/campaign.js, engines/world-lab.js | campaign.templates：蓝图模块缺席（本模块不兜底模板） |
| `bonds-disabled` | engines/relation-temp.js | EXV7-4 六型图：bonds 登记模块关闭 ⇒ bonds-disabled（quiet）—— 「模块没开」与「一条关系都没登记」必须是两句话 |
| `bonds-unavailable` | engines/action-desk-routes.js | action-desk 路由「bonds.setBond」在 owner bonds 缺席时如实归因 bonds-unavailable |
| `branches-full` | engines/branch-tree.js | branchTree.fork：节点数达 maxNodes 上限 ⇒ 拒收（长局不许无界膨胀）（RX6） |
| `breaches-full` | engines/inst.js | inst.breach：违约记录达上限 ⇒ 不静默丢弃（拓展④） |
| `bridge-absent` | engines/liaison.js, engines/rehearsal.js | liaison.receive：桥缺席 ⇒ 这笔只算「本侧暂存待确认」，不假装对方已收到（拓展⑧） |
| `bridge-missing` | engines/events.js | EXV8-3 排期兑现：backstage.archiveScheduled 缺席 ⇒ fulfillDue 第一道门就报 bridge-missing（不许在没有归档写口时把待办标成已兑现） |
| `bridge-threw` | engines/liaison.js | liaison.receive：桥登记时抛错 ⇒ 同样只降级为待确认，并如实报因（拓展⑧） |
| `budget` | engines/act.js, engines/events.js | events.claim 本轮预算用尽 ⇒ 超额者进 deferred（显式留痕，不是静默跳过） |
| `budget-exceeded` | engines/world-snapshot.js | Y5：快照体积超预算 ⇒ budget-exceeded（拒收，绝不静默截断） |
| `budget-exhausted` | engines/rule-pack.js | N6：调度行预算跑满 ⇒ budget-exhausted（used 落盘跨刷新，不是静默跳过） |
| `build-throw` | engines/canon.js | canon.buildOutline：切分过程内部异常 ⇒ 与「你给的东西不对」分开报（引擎坏了是另一件事，v2.99.0） |
| `built` | engines/relation-temp.js | EXV6-3：关系温度正常生成 ⇒ built |
| `cannot-afford` | engines/economy.js, engines/stall.js | economy.buy：钱不够就是不够 ⇒ 不把欠款伪装成成交（拓展③） |
| `capacity-reached` | engines/bloodline-heritage.js, engines/dungeon-hazard-mesh.js, engines/ecosystem-cascade.js, engines/engineering-blueprint.js, engines/incarceration-jailbreak.js, engines/regiment-tactics.js, engines/theology-cult.js | 容量闸：已登记容量上限被读进注册入口 ⇒ 超限新建被拒并报 capacity-reached，而同 id 的存量仍可更新（不是「恒拒」） |
| `capped` | engines/interlude-tick.js | R355：幕间摘要已满（变化数到上限）⇒ 世界岔口不登记，如实进 gaps capped（变化被吞比不登记更坏） |
| `carries-world-facts` | engines/rule-pack.js | Y8：导入体顶层带着世界事实字段（人物/事件/地图）⇒ 写盘之前拒收并带回名单（不静默丢弃） |
| `case-closed` | engines/ruling.js | EXP-6：这桩案子已执行完毕 ⇒ 如实报 case-closed（除退款外不再收指令）—— 与 bad-phase 分列：一个「案结了」、一个「顺序不对」 |
| `case-not-ruled` | engines/ruling.js | EXP-6：还没裁决就执行不了 ⇒ 如实报 case-not-ruled（处罚只能来自定罪后的裁决） |
| `cases-full` | engines/probe.js, engines/ruling.js | probe.open：卷宗表已满 ⇒ 不静默丢弃旧案（先结案再立案）（拓展⑤） |
| `causal-absent` | engines/story-loop.js, engines/world-lab.js | OPV28-09：结算依据对不上账 ⇒ causal-absent（不套话） |
| `cause-scope` | engines/attire-state.js | R584 attire-state：cause 的类别解释不了被改的键（姿态改整洁度）⇒ cause-scope |
| `chain-effects-full` | core/commit.js | U2 批次⑤：单链副作用登记数达上限（8 是常量）⇒ chain-effects-full —— 无上限的「做完没」清单就是读不完的读数 |
| `chain-nested` | core/commit.js | U2：链嵌在链里（自己不嵌套自己）⇒ chain-nested 并报出外层那条的 opId |
| `chains-full` | engines/rumor.js | rumor.startChain 超出 maxChains ⇒ 拒收（满员拒收不挤出，v2.96.0 X3） |
| `change-not-applied` | engines/stage.js | stage.transit：迁移清单没逐项生效 ⇒ 换阶段不是一句宣告（拓展⑦） |
| `chat-changed` | engines/backstage.js, engines/world-changes.js | V9 real owner rejection: chat-changed |
| `chat-threw` | engines/rx-craft-brief.js | 宿主聊天上下文抛异常 ⇒ 记原因，不与“AI 还没说话”混为一谈 |
| `checksum-mismatch` | engines/checkpoints.js | 信封校验和与正文对不上（搬运途中被改写） |
| `chronicle-refused` | engines/world-autobiography.js | EXV7-8：chrono 在、没炸、但它 ok:false ⇒ reason=chronicle-refused（拒收与缺席分列：一个去开开关、一个去查装载） |
| `chrono-absent` | engines/world-autobiography.js | EXV7-8：chrono 整个不在场 ⇒ reason=chrono-absent（装载问题，与「关着」的 disabled 分列） |
| `chrono-threw` | engines/world-autobiography.js | EXV7-8：chrono 在、但 chronicle 读口抛错 ⇒ reason=chrono-threw（上游内部炸了，不吞成「没有条目」） |
| `claimed-by-other` | engines/collab.js | collab.claim：同一 actor 已被**另一个**会话占用 ⇒ claimed-by-other 并带出持有者（不夺取、不做超时夺锁 —— 让调用方自己决定，v2.112.0 plan-2 #36） |
| `clear-throw` | engines/canon.js | canon.clearOutline：清空事务抛异常 ⇒ 如实归因（v2.99.0） |
| `cleared` | engines/interest-face.js | interestFace：setFocus(null) 撤掉镜头焦点 ⇒ 正常返回并记 cleared（不是静默置空） |
| `closed` | engines/interlude.js, engines/plan.js, engines/thread-sprout.js, engines/world.js | V28 EXV28-23：销过账的据再销 ⇒ closed（销账只销一次） |
| `coalesced` | engines/offline-return.js | offlineReturn.recover：宿主对同一次回前台连发多拍 ⇒ 窗内只跑一次，后到的那拍如实拒收 coalesced。「合并了几拍」与「那一拍后来怎么了」必须分开报：合成一个码会让宿主重复通知与通知来了但没得跑在读数上同形，而两者处置不同。 |
| `collided` | engines/thread-sprout.js | V28 EXV28-12：两条线在同一处撞上 ⇒ collided（不是「合并」，是交汇） |
| `commit-absent` | engines/world-lab.js | Y9：选择性采纳必须走 U2 的统一提交 ⇒ 提交面缺席时拒收，不退回自己开事务（回执与世界写入同一 draft） |
| `commit-threw` | ui/ui-host.js | A① uiHost：commit 抛错 ⇒ commit-threw 并带出原因（调用方据此保留上一帧） |
| `common-overflow` | engines/jargon-debt.js | jargon-debt.candidates：COMMON 豁免表超过 COMMON_CAP ⇒ 整体拒收并报 common-overflow（表失控时宁可全面罢工，不可把常用词放进来充债） |
| `compact` | engines/inject-budget.js | V10 OPV10-8: injectBudget 超预算极端降档单行摘要折叠理由 compact |
| `compliant` | engines/persona-anchor.js | PA：正文没命中任何禁忌 ⇒ compliant（合规要能被说出口，不能只在违规时才出声） |
| `condition-unmet` | engines/consequence-schedule.js, engines/events.js | events.claim 时不传 metConditions（世界条件未足 ⇒ 状态零变化） |
| `conflict` | engines/rule-pack.js | OPV28-01：预设名单里出现叙事面 ⇒ conflict（叙事优先不许把叙事本身关掉） |
| `consume-failed` | engines/offline-return.js | offlineReturn.consume：账口抛错 ⇒ 如实归因 consume-failed（消费面故障与被消费不该同形） |
| `consumer-missing` | engines/story-loop.js | N9:trace 的第三段(上游记忆账本)消费方缺席 ⇒ consumer-missing,不把两段说成三段齐 |
| `continuation-seed-mismatch` | engines/player-archive.js | V9 real owner rejection: continuation-seed-mismatch |
| `continuation-tail-required` | engines/world-seed.js | V9 real owner rejection: continuation-tail-required |
| `continuity-lock` | engines/attire-state.js | R254 attire-state：已有一套时换装不带六理由之一 ⇒ continuity-lock（连续性锁，不自动顶掉） |
| `contract-cancelled` | engines/act.js | act.advance：挂钩的委托已取消 ⇒ 如实记成失败并给出 contract-cancelled |
| `contrast-failed` | render/inject.js | render.themeContrast：对照返回空 ⇒ 如实归因 contrast-failed（不把它读成「一致」）（X7） |
| `contrast-thrown` | render/inject.js | render.themeContrast：模块级对照抛错 ⇒ 不吞掉，如实记为 contrast-thrown（X7） |
| `coordinate-unavailable` | engines/action-desk-routes.js | action-desk 路由「coordinate.anchorAdd」在 owner coordinate 缺席时如实归因 coordinate-unavailable |
| `corrected` | engines/misbelief.js | V37 B4：已纠偏的念头再 spread ⇒ 拒收 corrected（不死灰复燃） |
| `cost-recorded` | engines/misbelief.js | V28 EXV28-07：把代价记在他错信的那一条上 ⇒ cost-recorded |
| `cost-short` | engines/haul-risk.js, engines/institution-repair.js, engines/pursuit-chain.js | V37 B3：修的代价不够 ⇒ 整笔拒收 cost-short 并报 need/short（不许修一半） |
| `court-capacity` | engines/court-intrigue.js | 朝堂数量闸：maxCourts 被读进 registerCourt ⇒ 超限报 court-capacity，同 id 可更新 |
| `current-missing` | engines/backstage.js | V9 real owner rejection: current-missing |
| `cycle` | engines/consequence-interest.js, engines/kaleidoscope.js | V39 EXV39-18：后果的息的绑定成环 ⇒ cycle（环会让计数爆炸） |
| `dangling-continuation-relation` | engines/world-seed.js | V9 real owner rejection: dangling-continuation-relation |
| `dangling-ref` | engines/world-blueprint.js | worldBlueprint.previewImport：关系边 / 道路端点指向不存在的 key ⇒ 拒收（悬空引用装进去就是一条指向虚空的边） |
| `deals-full` | engines/liaison.js | liaison.createDeal：约定表已满 ⇒ 不静默丢弃旧约定（先了结）（拓展⑧） |
| `debts-throw` | ui/panel.js | panel：欠账读数抛错 ⇒ 回执如实报 debts-throw（B5） |
| `deferred-full` | core/commit.js | commit.defer：单链副作用登记数达 LIMITS.DEFERRED ⇒ 拒收并给出 pending —— 无上限的待办列表等于把「事务后要做什么」变成不可预期的长尾 |
| `degenerate` | engines/map-editor.js | 地图编辑：三点共线，面积为零 |
| `denied` | engines/probe-write.js | V38 B2：辟谣落盘 —— 本人否认 + 逐人广播（每人一条） |
| `digest-unavailable` | engines/action-desk-routes.js | action-desk 路由「digest.generate」在 owner digest 缺席时如实归因 digest-unavailable |
| `directions-locked` | engines/world.js | 同向路标冲突 |
| `disabled` | core/rx-kit.js, engines/act-step.js, engines/act.js, engines/action-cost-feedback.js, engines/action-desk.js, engines/action-methods.js, engines/activity.js, engines/advance-idempotence.js, engines/affect.js, engines/affection-decay.js, engines/affection-dual-axis.js, engines/aftermath.js, engines/agency.js, engines/agenda.js, engines/anniversary-rites.js, engines/anonymous-mass.js, engines/appearance.js, engines/appointment.js, engines/arc-guide-bridge.js, engines/arc-phase.js, engines/archive-hide.js, engines/assemble-write.js, engines/atlas.js, engines/attire-state.js, engines/bargain-session.js, engines/bathhouse-laundry.js, engines/beast-bond.js, engines/beast-will.js, engines/beat-ledger.js, engines/beat-mask.js, engines/beat-report.js, engines/betrothal-alliance.js, engines/binding.js, engines/bloodline-heritage.js, engines/body-anatomy.js, engines/bonds.js, engines/branch-continuity.js, engines/branch-diff.js, engines/branch-transplant.js, engines/branch-tree.js, engines/bridge.js, engines/calendar-custom.js, engines/calendar.js, engines/call-timeline.js, engines/campaign.js, engines/capacity-audit.js, engines/capacity-read.js, engines/cartography-survey.js, engines/cataclysm-hazard.js, engines/causal.js, engines/celestial-omens.js, engines/character-drive.js, engines/checkpoints.js, engines/choice-board.js, engines/chronicle-view.js, engines/chrono.js, engines/cognitive-poisoning.js, engines/coincidence-budget.js, engines/collab.js, engines/collateral-rupture.js, engines/commission.js, engines/consequence-interest.js, engines/consequence-schedule.js, engines/contraband.js, engines/coop.js, engines/coordinate.js, engines/counterfactual-echo.js, engines/courier-dispatch.js, engines/covert-espionage.js, engines/credit-ledger.js, engines/crowd-contagion.js, engines/crowd-flow.js, engines/day-route.js, engines/degrade-audit.js, engines/dep-check.js, engines/dice-den.js, engines/difficulty.js, engines/dilemma-bargain.js, engines/director-plan-log.js, engines/director-redline.js, engines/director-review.js, engines/director.js, engines/disguise-write.js, engines/dormant-ladder.js, engines/dungeon-hazard-mesh.js, engines/eccentric-threads.js, engines/eco-audit.js, engines/economy.js, engines/ecosystem-cascade.js, engines/engineering-blueprint.js, engines/enigma.js, engines/ensemble.js, engines/environment-interference.js, engines/epidemic-contagion.js, engines/epistemic-mask.js, engines/epochal-transition.js, engines/era-cycle.js, engines/era-read.js, engines/era-shift.js, engines/events.js, engines/fact-continuity.js, engines/faction-graph.js, engines/faction-schism.js, engines/family.js, engines/far-account.js, engines/farfield.js, engines/first-run.js, engines/flashbulb-lock.js, engines/followup-gate.js, engines/fondness.js, engines/foreshadow-germination.js, engines/foreshadow.js, engines/freight.js, engines/gauge.js, engines/handoff-pack.js, engines/haul-risk.js, engines/hazard.js, engines/hearsay-ledger.js, engines/hearsay-trace.js, engines/history-batch-read.js, engines/history-provenance.js, engines/horizon.js, engines/identity-read.js, engines/idiosyncrasy.js, engines/idle-fill.js, engines/incarceration-jailbreak.js, engines/inheritance-event.js, engines/inject-delta.js, engines/inject-tier.js, engines/inject-value.js, engines/injury-state.js, engines/insolvency.js, engines/inst.js, engines/institution-repair.js, engines/institutional-schism.js, engines/intake-dispatch.js, engines/intel.js, engines/intent-board.js, engines/interlude-tick.js, engines/interlude.js, engines/intervention-meter.js, engines/investigation.js, engines/jargon-debt.js, engines/karma.js, engines/knowledge-map.js, engines/labor-schedule.js, engines/ladder.js, engines/letter-post.js, engines/levy-corvee.js, engines/liaison.js, engines/life-profile.js, engines/life.js, engines/lifeline.js, engines/lingua-broker.js, engines/living-world.js, engines/lost-and-found.js, engines/map-editor.js, engines/map-generator.js, engines/marginal.js, engines/masks.js, engines/mass-memory.js, engines/meme-contagion.js, engines/memory-conflict.js, engines/memory-entropy.js, engines/memory-wear.js, engines/mend.js, engines/military-levy.js, engines/misbelief.js, engines/model-catalog.js, engines/model-fingerprint.js, engines/model-pin.js, engines/model-receipt.js, engines/mood-glide.js, engines/mortuary-rites.js, engines/motif.js, engines/narrative-deduction.js, engines/narrative-dice.js, engines/narrow-consumers.js, engines/noesis.js, engines/nostalgia-bias.js, engines/nursing-care.js, engines/observation-projection.js, engines/offline-return.js, engines/offline-tick.js, engines/offstage-life.js, engines/offstage-queue.js, engines/one-shot-mod.js, engines/operations.js, engines/opportunity.js, engines/outsider-integration.js, engines/pace-write.js, engines/pacing-fatigue.js, engines/parallel-diff.js, engines/parallel-events.js, engines/parallel-world.js, engines/payoff-deadline.js, engines/pending-center.js, engines/perf-baseline.js, engines/perf-ledger.js, engines/persona-anchor.js, engines/perspective-lock.js, engines/phone-bridge.js, engines/pilgrim-flow.js, engines/plan-audit.js, engines/plan.js, engines/playable-seed.js, engines/player-archive.js, engines/player-clue.js, engines/player-contra.js, engines/player-deadline.js, engines/player-debt.js, engines/player-deck.js, engines/player-echo.js, engines/player-fade.js, engines/player-gift.js, engines/player-goal.js, engines/player-grudge.js, engines/player-hypo.js, engines/player-index.js, engines/player-keepsake.js, engines/player-knowledge.js, engines/player-leak-map.js, engines/player-lesson.js, engines/player-map-note.js, engines/player-mood.js, engines/player-note.js, engines/player-oath.js, engines/player-praise.js, engines/player-provenance.js, engines/player-question.js, engines/player-reckon.js, engines/player-rumor-heard.js, engines/player-secret.js, engines/player-self-view.js, engines/player-silence.js, engines/player-stake.js, engines/player-supply.js, engines/player-taboo.js, engines/player-todo.js, engines/player-two-tell.js, engines/player-unknowns.js, engines/player-unspoken.js, engines/player-window.js, engines/player-wish.js, engines/playtime.js, engines/plot-gauge.js, engines/polish.js, engines/populate.js, engines/postal-relay.js, engines/power-anchor.js, engines/preset-world.js, engines/probe-write.js, engines/probe.js, engines/protagonist-gravity.js, engines/pursuit-chain.js, engines/quota.js, engines/reader-attention.js, engines/reader-confusion.js, engines/reader-inject-tier.js, engines/reader-load.js, engines/reader-memory.js, engines/reading-bookmark.js, engines/recall-cue.js, engines/record-decay.js, engines/refine-bridge.js, engines/regiment-tactics.js, engines/region.js, engines/rehearsal.js, engines/rehearse.js, engines/relation-temp.js, engines/request-attrib.js, engines/request-viewer.js, engines/research-closure.js, engines/research.js, engines/reward-lag.js, engines/rewriter.js, engines/rhythm-loop.js, engines/rivalry.js, engines/round-cost.js, engines/round-drivers.js, engines/rule-pack.js, engines/rumor-cognition.js, engines/rumor-weather.js, engines/rumor.js, engines/sanctuary-scramble.js, engines/sartorial-regalia.js, engines/save-curve.js, engines/save-health.js, engines/save-throttle.js, engines/scene-budget.js, engines/scene-intent.js, engines/scene-slice.js, engines/schedule-loop.js, engines/schism-seats.js, engines/sediment.js, engines/session.js, engines/sim-rehearsal.js, engines/source-hints.js, engines/spotlight.js, engines/stage-presence.js, engines/stage.js, engines/stale-guard.js, engines/standing.js, engines/storage-forecast.js, engines/story-choice.js, engines/story-loop.js, engines/story-tone.js, engines/story-window.js, engines/storyclock.js, engines/storyline-advance.js, engines/stranger-face.js, engines/summarizer-adapter.js, engines/supply-choke.js, engines/surgical-triage.js, engines/survival.js, engines/suspense-ledger.js, engines/suspense-read.js, engines/takeover-yield.js, engines/tape-store.js, engines/temperament.js, engines/tempo.js, engines/temporal-lock.js, engines/tenancy-rent.js, engines/tension-curve.js, engines/terrain-hazard.js, engines/testimony-drift.js, engines/theology-cult.js, engines/thread-sprout.js, engines/thread-visibility.js, engines/time-density.js, engines/time-ledger.js, engines/token-budget.js, engines/tolerance.js, engines/trace-post.js, engines/transplant-write.js, engines/trust-repair.js, engines/undercurrent-calendar.js, engines/userlock.js, engines/warrant.js, engines/wb-inject.js, engines/weather.js, engines/whisper-backchannel.js, engines/witness-pool.js, engines/world-autobiography.js, engines/world-blueprint.js, engines/world-bridge.js, engines/world-diary.js, engines/world-graph.js, engines/world-health.js, engines/world-lab.js, engines/world-promise.js, engines/world-seed.js, engines/world.js, ui/render-perf.js | EXP-7：公共活动模块关着 ⇒ 一律如实报 disabled（不排期、不结算、不注入） |
| `dispersed` | engines/assemble-write.js | V38 B3：疏散按目标人数落盘（写转发 owner，回 dispersed） |
| `dispose-threw` | ui/ui-host.js | A① uiHost.dispose：组件 dispose 抛错 ⇒ dispose-threw（不静默当成已卸） |
| `distorted` | engines/noesis.js | noesis.fidelity：此人接到的是**被改写过的版本** ⇒ 答 faithful:false + distorted 并带出 drift（「他记岔了」与「他不该知道」是两回事：一个更正记录，一个拦住发言） |
| `div-zero` | engines/kaleidoscope.js | formula 除以 0 |
| `dnd` | engines/followup-gate.js | followupGate：全局免打扰开着时 due 一律 dnd（时段与已提醒都不再判） |
| `downgrade-coverage` | engines/appearance.js | R254 appearance：升级那次把已登记的层覆盖数改小 ⇒ downgrade-coverage（不得推翻已有描写） |
| `dream-unavailable` | engines/action-desk-routes.js | action-desk 路由「dream.weave」在 owner dream 缺席时如实归因 dream-unavailable |
| `dropped` | engines/thread-sprout.js | V28 EXV28-12：放着不跟的线降成噪点，但留一条「你当时没去」的痕 ⇒ dropped |
| `due-inference` | engines/interlude-tick.js | R355：平行世界累计未推演 ≥ 阈值 ⇒ 幕间 tick 出缺口 due-inference（结算里不插生成，保持可复现） |
| `duplicate` | engines/collab.js, engines/events.js | events.schedule 同 id 且仍在活动态（不静默覆盖既有排期） |
| `duplicate-blueprint` | engines/world-blueprint.js | worldBlueprint.save：同签名（换个名字仍是同一结构）存第二次 ⇒ 拒收并给出已有 id —— 库不是存档格，重复结构再多也只是噪声 |
| `duplicate-hypothesis` | engines/probe.js | probe.open：两条候选指向同一 id ⇒ 不把同一个人记两遍（拓展⑤） |
| `duplicate-id` | engines/world-blueprint.js | worldBlueprint.previewImport：同一稳定 ID 出现在两张表 / 同表两次 ⇒ 拒收（id 重复即「按 key 引用」这条地基塌了） |
| `duplicate-op` | core/commit.js | commit.begin：同一 opId 已有**落盘回执** ⇒ 拒收 duplicate-op 并回原回执（跨刷新可判，不靠进程态在册表） |
| `duplicate-project` | engines/org.js | org.openProject：同名未结项 ⇒ 拒收（否则账面答不出货进了哪一个）（B5） |
| `duplicate-receipt` | engines/act.js, engines/commission.js, engines/events.js, engines/investigation.js | events.complete 同一 opId 二次回报（重放不二次结算） |
| `duplicate-seed` | engines/world-seed.js | worldSeed.save：同签名（换个名字仍是同一榻局）存第二次 ⇒ 拒收并给出已有 id —— 库不是存档格，重复结构再多也只是噪声 |
| `duplicate-source` | engines/thread-sprout.js | V28 EXV28-11：同一条来源不许长出第二条线 ⇒ duplicate-source |
| `duplicate-tick` | engines/economy.js | economy.tick：同一时段戳重复结算 ⇒ 拒收（否则一次时段被消费两遍）（拓展③） |
| `duty-off` | engines/noesis.js | noesis.duty：本轴（dutyEnabled）被作者关掉 ⇒ 如实报 duty-off（**不回落成「在岗」也不回落成「不在岗」**：「没开这条闸」与「他在不在岗」是两回事，与 range-off 同规格） |
| `earliest-unlocked` | engines/chat-recycle.js | 回收站：待清清单里每项都标「最早移入且未锁定」这一顺序依据 |
| `eligible-for-deeptalk` | engines/bonds.js | bond：有共同经历 ⇒ eligible-for-deeptalk（放行要能跑出来，否则前一条恒真） |
| `elsewhere-absent` | engines/inheritance-event.js | V37 B3：无人继承且彼方池缺席 ⇒ out.pooled 如实记 elsewhere-absent（不静默丢遗物） |
| `elsewhere-unavailable` | engines/action-desk-routes.js | action-desk 路由「elsewhere.open」在 owner elsewhere 缺席时如实归因 elsewhere-unavailable |
| `empty-blueprint` | engines/world-blueprint.js | worldBlueprint.exportBlueprint：人物/势力/地点/时代四张表全空 ⇒ 拒收（空蓝图装出来的是空世界，与「还没开局」不可分） |
| `empty-graph` | engines/faction-graph.js | factionGraph 只有一个势力 ⇒ empty-graph（算出来是空的，与 no-factions 分列，v2.139.0 E9 新增） |
| `empty-input` | engines/plan-audit.js, engines/rule-pack.js | E7：导入空文本 ⇒ empty-input（不是「解析失败」，也不是「空的包」） |
| `empty-interlude` | engines/interlude.js | V28 EXV28-31：一句没写的插曲不算发生过 ⇒ empty-interlude |
| `empty-observation` | engines/inject-value.js | injectValue.settle：本轮观察到的源数为 0 ⇒ 如实拒答（不把「没收到东西」判成「都没被引用」）（v2.150.0 RP4） |
| `empty-path` | engines/world-lab.js | E9：路径一行都没有 ⇒ empty-path（与「步数超限」分列） |
| `empty-pool` | engines/weighted-draw.js | weightedDraw：空池或非数组 ⇒ empty-pool |
| `empty-post` | engines/inst.js | inst.vacate：这个职位本来就没人占 ⇒ 没有可离任的人（拓展④） |
| `empty-proof-ref` | engines/meme-contagion.js | V37 B4：有形态没凭据（ref 空）⇒ 拒收 empty-proof-ref |
| `empty-query` | engines/settings-index.js | V27 OPV27-6：设置搜索词为空 ⇒ empty-query（不把空串当成「全部命中」） |
| `empty-scene` | engines/inject-tier.js | 注入分档：场景实体一个都取不到 ⇒ 点名（不得在空场景上假装有焦点） |
| `empty-seed` | engines/world-seed.js | worldSeed.importPack：四结构面（势力 / 节点 / 地名 / 时代标题）全空 ⇒ 拒收 empty-seed（空种子播出来的是空世界，与「还没开局」在读数上不可分） |
| `empty-signature` | engines/scene-budget.js | sceneBudget：签名为空 ⇒ empty-signature，且 advance=true（照常往下走） |
| `empty-snapshot` | engines/world-snapshot.js | Y5：点名要导的面一个都不在场 ⇒ empty-snapshot 并逐项报缺席面 |
| `empty-source` | engines/summarizer-adapter.js | 摘要适配：空条目拒收 |
| `empty-surface` | engines/rule-pack.js | E7：规则面一个可读键都没有 ⇒ 如实拒收（不与「跑出个空包」混同） |
| `empty-tape` | engines/tape-store.js | tapeStore.save：rows 为空数组 ⇒ 如实拒收（存一卷零格 = 仓库里多一个既查不出问题也用不上的东西）（v2.148.0 RP2） |
| `empty-world` | engines/world-snapshot.js | Y5：世界一个键都没有 ⇒ exportSnapshot 如实报「读不出」，不拿空快照冒充 |
| `entity-absent` | engines/gear.js, engines/training.js | EXP-1：能力没在 entities 里登记过 ⇒ 如实报 entity-absent（本模块只记进度，不建第二份能力真源） |
| `entity-unavailable` | engines/gear.js, engines/training.js | EXP-1：entities 模块不在 ⇒ 如实报 entity-unavailable（不静默放行 —— 放行等于把「没有定义处」读成「定义过了」） |
| `entry-missing` | engines/appointment.js, engines/consequence-schedule.js, engines/dormant-ladder.js | V28 EXV28-13：标一条不存在的线 ⇒ entry-missing |
| `env-decides` | engines/first-run.js | first-run.mark：该步环境判得出时拒绝手勾（真读数优先，不许用确认盖住事实） |
| `etiquette-absent` | engines/era-shift.js | V37 EXV37-13：etiquette 缺席时忌栏如实报「没落地」 |
| `etiquette-threw` | engines/era-shift.js | V37 EXV37-13：etiquette 抛错时忌栏如实报 threw（不静默当成功） |
| `events-full` | engines/region.js | region.occur：传播队列已满 ⇒ 拒收并带出上限（拓展⑥） |
| `evidence-full` | engines/investigation.js, engines/probe.js | probe.addEvidence：本案证据已达上限 ⇒ 不静默丢弃（先定案或另立一案）（拓展⑤） |
| `evidence-missing` | engines/branch-continuity.js | 分支证据：SET 缺证据拒收 |
| `evidence-no-source` | engines/branch-continuity.js | 分支证据：缺出处拒收 |
| `exec-absent` | engines/rehearsal.js, engines/world-lab.js | rehearsal.run：执行面缺席 ⇒ 试演不做假装（没有执行面就没有「在快照上跑」）（B7） |
| `exhibits-full` | engines/ruling.js | EXP-6：证物行到上限 ⇒ 如实报 exhibits-full（不静默挤掉已提交的证物） |
| `export-failed` | engines/world-lab.js | E9：蓝图导出失败 ⇒ 拒收并把失败原因原样带回（不折成「导出了一份空的」） |
| `expr-too-long` | engines/kaleidoscope.js | formula 表达式超过长度闸 |
| `facilities-full` | engines/production.js | EXP-3：设施行到上限 ⇒ 如实报 facilities-full（不静默挤掉旧设施） |
| `facing-contradiction` | engines/body-anatomy.js | 同场同人换朝向却不给 turn ⇒ facing-contradiction（不许两边都算对） |
| `failed` | engines/campaign.js | campaign.advance：失败条件触发（与「没达成」不是一回事 —— 这一局输了，不是还没做到） |
| `faithful` | engines/noesis.js | noesis.fidelity：此人接到的是**原版** ⇒ 答 faithful:true + faithful（**正常归因，不是拒收码**；与 omniscient / on-duty 同规格：同一词法形状出现，故必须有归属） |
| `fault-handled` | core/fault-context.js | faultContext.wrap：被包装调用抛出且未声明 rethrow ⇒ 如实吞错并归因（v2.110.0 plan-1 #21） |
| `fidelity-off` | engines/noesis.js | noesis.fidelity：本轴（fidelityEnabled）被作者关掉 ⇒ 如实报 fidelity-off（**不回落成「他记的是原版」**：「没开这条闸」与「他记对了」是两回事，与 duty-off / range-off 同规格） |
| `finished` | engines/campaign.js | campaign.advance：这一局已结束（要重开请点清进度） |
| `first` | engines/offline-return.js | offlineReturn.recover：offlineTick 侧也没有结算点 ⇒ 只落基准（first）—— 「不知道你走了多久」≠「你走了零秒」 |
| `first-baseline` | engines/offline-return.js | offlineReturn.recover：没有活动基准 ⇒ 只落两本账的起点、不结算（first-baseline） |
| `first-establish` | engines/attire-state.js | R254 attire-state：canChange 时该角色还没有服装 ⇒ first-establish（首次建立本就不需换装理由） |
| `first-tick` | engines/metabolism-clock.js | metabolismClock.worldTick：换存档 / 手动对钟后 rebaseline ⇒ 只重设基准、不补算未知时长 |
| `flashbulb-absent` | engines/memory-entropy.js | V39 EXV39-01：闪光灯锁 owner 不在场 ⇒ decay 返回体如实记 cappedBy=flashbulb-absent |
| `flat-rounds` | engines/storage-forecast.js | storageForecast.forecast：样本够但最小二乘分母为零（数值退化，解不出斜率）⇒ 拒收（RP5） |
| `flush-failed` | core/audit-log.js | auditLog.flush：setItem 抛错 ⇒ 吞成 flush-failed（落盘失败不许把调用方搞挂，与 record() 的「从不抛」同一条纪律，v2.112.0） |
| `fold-module-missing` | ui/panel.js | Q8:折叠模块缺席时点折叠钮 ⇒ 面板绑定层如实报出(不静默当展开) |
| `fondness-missing` | engines/mend.js | mend.close：关系引擎整个缺席 ⇒ 如实报 fondness-missing，不假装改过（拓展②） |
| `forbidden-behavior-without-major-event` | engines/persona-anchor.js | PA：触碰禁忌且无重大事件驱动 ⇒ forbidden-behavior-without-major-event（判为性格漂移） |
| `forecaster-absent` | engines/save-health.js | save-health：storage-forecast 整个不在场 ⇒ 趋势面报 forecaster-absent（与「关着」的 disabled 分列：一个是装载问题、一个是配置） |
| `foreign-chat` | engines/world-blueprint.js, engines/world-seed.js | store.settleAsync：请求发出后已切换聊天 ⇒ 拒收 foreign-chat 并带出「从哪来到哪去」（A 的预览/响应不得落到 B） |
| `foreign-owner` | engines/events.js | EXV8-3 排期兑现：本轮存在**别的执行者**认领的活动行 ⇒ 让路并报 foreign-owner（不抢外部 owner 的租约，也不把自己的抢不到说成「没有待办」） |
| `foreshadow-unavailable` | engines/action-desk-routes.js | action-desk 路由「foreshadow.track」在 owner foreshadow 缺席时如实归因 foreshadow-unavailable |
| `fresh` | engines/vacancy-signal.js | R366 空位调度：没有槽位达到轻提醒阈值 ⇒ 不出信号（reason:fresh） |
| `gated-off` | engines/gen-gate.js | B1：总开关关闭 ⇒ gate 如实报 gated-off（不是「这一刻允许生成」） |
| `gauge-unavailable` | engines/action-desk-routes.js | action-desk 路由「gauge.create」在 owner gauge 缺席时如实归因 gauge-unavailable |
| `geo-absent` | engines/route-recompute.js | V37 EXV37-14：地貌引擎缺席 ⇒ 断点清单报 geo-absent（不猜哪条断） |
| `geography-locked` | engines/world.js | 既有布局冲突 |
| `goal-not-active` | engines/plan.js | plan.expand：目标已不是 active ⇒ 不给它排计划（拓展①） |
| `goods-full` | engines/economy.js | economy.stock：在册货品数达上限 ⇒ 不静默丢弃（拓展③） |
| `graded` | engines/success-grade.js | successGrade：开着时给五档，reason 记 graded 并带档名 |
| `group-absent` | engines/witness-pool.js | V39 EXV39-09：目击者池对没到场的群 leave ⇒ group-absent |
| `grudge-absent` | engines/bargain-session.js | V37 B3：谈崩时仇恨簿缺席 ⇒ out.grudge 如实记 grudge-absent |
| `grudge-threw` | engines/bargain-session.js | V37 B3：谈崩时仇恨簿抛错 ⇒ out.grudge 如实记 grudge-threw |
| `guard-capacity-or-store-unavailable` | engines/stealth-infiltration.js | 守卫数量闸：maxGuards 读进 registerGuard ⇒ 超限报 guard-capacity-or-store-unavailable，同 id 可更新 |
| `guarded-key` | engines/checkpoints.js | checkpoints 显式点名守卫键（schemaVersion）存快照 |
| `halted` | engines/world.js | world.where：中止过的行程位置**未知**（既不在出发地也不在目的地）（B2） |
| `hard-cut` | engines/beat-ledger.js | A3：换场不给过渡 ⇒ hard-cut（不许一句话从宿舍切到列车） |
| `haul-risk-absent` | engines/route-recompute.js | V37 EXV37-14：haul-risk 缺席 ⇒ 路照算、代价如实报 haul-risk-absent |
| `head-count` | engines/body-anatomy.js | 头数不为 1 ⇒ head-count（多头与无头都写不成立） |
| `hidden-leak` | engines/dormant-ladder.js | V28 EXV28-13：玩家不该看见的隐藏线不许被标成阶梯态 ⇒ hidden-leak |
| `hooked` | engines/thread-sprout.js | V28 EXV28-12：这条线接进正文了 ⇒ hooked |
| `hops-full` | engines/rumor.js | rumor.relay 超出 maxHops ⇒ 拒收（中间跳不许被挤掉，v2.96.0 X3） |
| `horizon-unavailable` | engines/action-desk-routes.js | action-desk 路由「horizon.rollLane」在 owner horizon 缺席时如实归因 horizon-unavailable |
| `human-realism-absent` | engines/trust-repair.js | 恩怨面缺席（listGrudges 不在）⇒ 信任修复自报，不假装「没有恩怨」 |
| `humanRealism-unavailable` | engines/action-desk-routes.js | action-desk 路由「human.setNeeds」在 owner humanRealism 缺席时如实归因 humanRealism-unavailable |
| `identity-incomplete` | engines/world-bridge.js | worldBridge.exportLegends：身份缺一半 ⇒ 拒收（「不知道你是谁」与「没有大事可传」是两件事） |
| `import-rejected-entities` | engines/map-editor.js | 地图编辑：有实体坏掉就整次拒收 |
| `in-replay` | core/rand.js | 回放中拒绝开新卷（v2.89.0 O2：取证期间不得改被取证对象） |
| `in-transit` | engines/act.js | act.replan：在途者不得改道（改道会把一段真走过的路抹成没发生）（B1） |
| `in-transit-full` | core/evict.js, engines/world.js | world.deliverGoods：在途货运已达容量上限 ⇒ 写入侧如实拒收 in-transit-full，不静默挤出未完成的货（同一码亦由 core/evict 的在途豁免回报：历史遗留的超限存档放弃截断，宁可超 cap 也不丢在途行）。它与既有容量码绝不可同形：这里丢的不是可回收历史，而是「还没到的那批货」。 |
| `inbound-bridge-missing` | engines/story-loop.js | N9:入站桥缺席 ⇒ candidates/confirm 如实拒 inbound-bridge-missing(「少一根边」不许读成「没事」) |
| `incomplete-dice` | actors/registry.js | setPersonaDice 骰面不完整 |
| `incomplete-dims` | engines/thread-visibility.js | thread-visibility.observe：mentions/maxGap/peakProminence 任一维缺失 ⇒ incomplete-dims（缺维就当这条线没人看，或当人人都看见，都是编造） |
| `index-absent` | engines/thread-digest.js | V40 EXV40-07：线摘要的线轴读口缺席 ⇒ index-absent（不是「没有线」） |
| `inertia-suppressed` | engines/persona-anchor.js | PA：核心特质偏离而无重大转折 ⇒ inertia-suppressed（性格惰性定律） |
| `input-limit` | engines/reality-engine.js | 真实引擎：当事人 >12 或证据 >256 ⇒ 整批不判（只看前半批会漏反证，不能放行） |
| `insufficient` | engines/degrade-audit.js, engines/org.js | transfer 资源不足（须两个不同持有方） |
| `insufficient-debt` | engines/living-world.js | livingWorld：手里没这笔人情债 ⇒ insufficient-debt 并报 have/need |
| `insufficient-progress` | engines/mend.js | mend.close：修复动作不够格就结案「好了」⇒ 条件不足不结案（拓展②） |
| `insufficient-samples` | engines/plot-gauge.js, engines/storage-forecast.js | storageForecast.forecast：样本数低于 minSamples ⇒ 拒收（绝不拿两个点外推出「还能玩一万轮」）（RP5） |
| `insufficient-shared-experience` | engines/bonds.js | bond：没有共同经历沉淀就深谈 ⇒ insufficient-shared-experience（维持社交边界） |
| `insufficient-support` | engines/probe.js | probe.confront：手上证据不够 minSupport 就别去对质（拓展⑤） |
| `intel-missing` | engines/probe.js | probe.confront：情报面（WA.intel）缺席 ⇒ 如实记 intel-missing，不假装记得（拓展⑤） |
| `intel-threw` | engines/evidence-board.js, engines/probe.js | probe.confront：情报面抛错不吞掉 ⇒ 记为 intel-threw（拓展⑤） |
| `interior-blocked` | engines/perspective-lock.js | perspective.allows：内心腔只属于视角人物本人 —— 不在视角里的人写内心 / 客观镜头写内心 / 用推断档冒充心声，三者各自拒收并带 via |
| `interlude-missing` | engines/interlude.js | V28 EXV28-31：往一段不存在的插曲里写 ⇒ interlude-missing |
| `interrupt-absent` | engines/event-collision.js | V37 EXV37-15：抢话引擎缺席 ⇒ 留痕如实报 interrupt-absent（不假装记了） |
| `invalid-bool` | engines/settings-desk.js | 设置面台：on 传字符串 "true" 一律不收（不做隐式转换） |
| `invalid-definition` | engines/periodicals.js | 期刊：刊物标识或排期形状不合法时拒绝配置 |
| `invalid-elapsed-time` | engines/cascade-bus.js | 经过时间不可为负 |
| `invalid-input` | core/schema.js | schema.validate：字段缺失或类型不符 ⇒ invalid-input + errors 数组（v2.110.0 plan-1 #22） |
| `invalid-key` | engines/settings-desk.js | 设置面台：勾一个不存在的面 ⇒ 明说键不在登记表（不静默当默认值处理） |
| `invalid-participant` | engines/reality-engine.js | 真实引擎：当事者无 id / 重复 / 角色不在该事件角色表 ⇒ 拒判（不把写错的人当未表态） |
| `invalid-plan` | engines/campaign.js | campaign.planSave：计划机械校验不过（谓词不在既有四类 / 缺参数 / 奖励越界）⇒ 整批拒收 |
| `invalid-shares` | engines/family.js | 继承：比例表里写了非继承人的名字（写错名字不许静默少分） |
| `invalid-zone` | engines/world.js | 非法时区 |
| `investigation-threw` | engines/evidence-board.js | N4：调查动作时线索面抛错 ⇒ 顶层的 investigation-threw（不折成编排层自造码，现场据此去查线索面） |
| `irreversible` | engines/consequence-schedule.js | V28 EXV28-20：不可逆的选择不许撤回 ⇒ irreversible |
| `items-full` | engines/gear.js | EXP-2：物件行到上限 ⇒ 如实报 items-full（不静默挤掉旧物件） |
| `jobs-full` | engines/production.js | EXP-3：工单行到上限 ⇒ 如实报 jobs-full（不静默挤掉旧工单） |
| `jump-noted` | engines/time-ledger.js | V28 EXV28-27：补一句「你离开了多久、错过什么」⇒ jump-noted |
| `knowledge-source-absent` | engines/agency.js | V43 P0-4：计划步声明了 step.know 而 noesis 整块缺席 ⇒ 不放行并如实报 knowledge-source-absent（缺判据比错判据更坏） |
| `knowledge-unknown` | engines/agency.js | V43 P0-4：noesis.knows 抛错或答非 ok 结果 ⇒ 拒收 knowledge-unknown 并带 detail（「查坏了」与「他真不知道」不可同形） |
| `landed` | engines/inject-budget.js | V27 OPV27-4：explain() 对被留下的源如实归因 landed（不是含糊的「未归类」） |
| `landed-immutable` | engines/beat-ledger.js | A3：已落的拍是既成事实 ⇒ 重排改写它的标题被拒收（演过的东西不得改写） |
| `last-one` | engines/weighted-draw.js | weightedDraw：池里只剩一个 ⇒ 仍走权重核一遍，reason 记 last-one |
| `leak` | engines/interlude.js | OPV28-20：不在场也没听过就说 ⇒ leak 并点名事实 |
| `ledger-unavailable` | engines/action-desk-routes.js | action-desk 路由「ledger.saveCheckpoint」在 owner ledger 缺席时如实归因 ledger-unavailable |
| `letter-missing` | engines/letter-post.js | V28 EXV28-32：判一封不存在的信 ⇒ letter-missing |
| `lib-unreadable` | engines/checkpoints.js | 快照库读不出时 save/read 一律拒收（绝不覆盖写） |
| `library-full` | engines/world-blueprint.js, engines/world-seed.js | worldSeed.save：库达上限 ⇒ 拒收并给出 cap（不静默挤掉旧种子 —— 旧种子挤掉的代价是玩家自己不知道） |
| `lined` | engines/interlude.js | V28 EXV28-31：写下一句（引用的事这场里都知道）⇒ lined |
| `lines-full` | engines/interlude.js | V28 EXV28-31：一段插曲的句数到上限 ⇒ lines-full（插曲不是长篇小说） |
| `link-off` | engines/hazard.js, engines/phone-bridge.js | hazard.roll 显式给了空地点 ⇒ 天气面照实报 link-off（不给 at 时回执里连 weather 字段都没有，v2.96.0 X6） |
| `link-threw` | engines/story-loop.js | N9:phoneBridge.linkChain 抛错 ⇒ link-threw(不假装整笔没发生,chainId 照样带回) |
| `linked` | engines/thread-merge-guard.js | V40 EXV40-10：相关性用双向 link 记（两侧原样留着）⇒ linked |
| `listed` | engines/world-brief.js | V28 EXV28-36：年表收下一条（有 owner、已发生）的回执码 listed |
| `listing-short` | engines/stall.js | stall：挂量不够买主所要 ⇒ listing-short（挂 5 买 6，货不摊薄） |
| `load-integrity` | index.js, core/store.js | Q1:入口侧完整性判定**自身异常** ⇒ 收紧为拒写(与 store 内部的 fail-open 取向相反:判定面已经不可信时还放行写,等于默默把闸门关掉) |
| `lower-priority-overrides-canonical` | engines/branch-continuity.js | 分支证据：低优先级证据不得覆盖已确立事实 |
| `ls-write-failed` | engines/history-search.js, engines/world-snapshot.js | Y5：快照库写入抛 ⇒ 如实报 ls-write-failed（不把「没存下」报成存下了） |
| `made` | engines/appointment.js | 邀约：建约回执对应一条能按人物读回的约定 |
| `manual-mode` | engines/backstage.js | 推演调度：手动模式下自动触发如实早退（不是失败，是没让它跑） |
| `mapped` | engines/body-anatomy.js | 左右映射：合法朝向 + 合法画面侧 ⇒ 给出角色自身侧（不是只回个 true） |
| `marked` | engines/dormant-ladder.js | V28 EXV28-13：把已知的线标成阶梯态 ⇒ marked |
| `masks-unavailable` | engines/disguise-write.js | V38 B1：disguise-write 在 masks 不在场时如实拒收（不假装戴上/摘下了面具） |
| `maxed` | engines/pursuit-chain.js | V37 B3：线索已封顶（3 级）再查实一级 ⇒ 拒收 maxed |
| `merge-forbidden` | engines/thread-merge-guard.js | V40 EXV40-10：两条不同 key 合并 ⇒ merge-forbidden（不因「看起来是同一条」而放行） |
| `message-missing` | engines/act.js | act.advance：行动钉着的世界消息已不在台账 ⇒ 如实报 message-missing（不重发） |
| `metrics-full` | engines/stage.js | stage.mark：指标槽已满 ⇒ 不静默挤掉别人的格子（先自己清点）（拓展⑦） |
| `missing` | core/input-guard.js, core/store.js, engines/act.js, engines/affect.js, engines/affection-decay.js, engines/appearance.js, engines/bargain-session.js, engines/beast-bond.js, engines/beast-will.js, engines/body-anatomy.js, engines/bonds.js, engines/checkpoints.js, engines/credit-ledger.js, engines/enigma.js, engines/era-cycle.js, engines/events.js, engines/fondness.js, engines/gauge.js, engines/haul-risk.js, engines/hazard.js, engines/injury-state.js, engines/insolvency.js, engines/institution-repair.js, engines/interest-face.js, engines/kaleidoscope.js, engines/karma.js, engines/ladder.js, engines/marginal.js, engines/masks.js, engines/mend.js, engines/org.js, engines/parallel-events.js, engines/pursuit-chain.js, engines/quota.js, engines/rivalry.js, engines/rumor.js, engines/rx-craft-brief.js, engines/scene-slice.js, engines/schism-seats.js, engines/stall.js, engines/survival.js, engines/temperament.js, engines/temporal-lock.js, engines/tolerance.js, engines/warrant.js, engines/weather.js, engines/world.js | OPV28-26：没 mark 就 rollback ⇒ missing（撤不回不装作撤了） |
| `missing-about` | engines/misbelief.js | V28 EXV28-06：没有「关于什么」的以为什么都不算 ⇒ missing-about |
| `missing-accepter` | engines/mend.js | mend.step：接受道歉的是谁必须写明，不给「有人说可以了」（拓展②） |
| `missing-action` | engines/act-step.js, engines/offstage-queue.js | V28 EXV28-01：推进退场人物却没给「他做了什么」⇒ missing-action |
| `missing-actor` | engines/action-cost-feedback.js, engines/bonds.js, engines/branch-transplant.js, engines/coop.js, engines/counterfactual-echo.js, engines/environment-interference.js, engines/tactical-combat.js | coop：没写操作者 ⇒ 不认这份提议（谁提的必须是个世界里存在的人）（拓展⑨） |
| `missing-aftermath` | engines/thread-sprout.js | V28 EXV28-12：收线必须说清余波 ⇒ missing-aftermath |
| `missing-anchor` | engines/body-anatomy.js, engines/reading-bookmark.js, engines/thread-anchor.js | V40 EXV40-11：钉出处缺线或缺 ref ⇒ missing-anchor |
| `missing-arguments` | engines/geo-tracker.js | geoTracker：缺人名或缺地点 ⇒ missing-arguments（不写一条无主坐标） |
| `missing-base` | engines/coop.js, engines/economy.js, engines/freight.js | economy.stock：首次登记这件货却没给基础价 ⇒ 无基础价不定价（拓展③） |
| `missing-baseline` | engines/mood-glide.js | moodGlide：基线里一个有效轴都没有 ⇒ missing-baseline |
| `missing-belief` | engines/misbelief.js | V28 EXV28-06：只有「关于什么」没有「他以为是什么」⇒ missing-belief |
| `missing-buyer` | engines/economy.js | economy.buy：买家不在册 ⇒ 这笔交易没有付款人（拓展③） |
| `missing-by` | engines/flashbulb-lock.js | V39 EXV39-04：flashbulbLock.revoke 缺 by ⇒ missing-by（不许静默解锁） |
| `missing-cast` | engines/interlude.js | V28 EXV28-31：插曲里一个人都没有 ⇒ missing-cast |
| `missing-chain` | engines/causal.js | causal 查无此链 |
| `missing-changes` | engines/stage.js | stage.plan：没写迁移清单 ⇒ 不换一个没人知道要改什么的阶段（拓展⑦） |
| `missing-choice` | engines/consequence-schedule.js | V28 EXV28-19：后果排期没说挂在哪次选择上 ⇒ missing-choice |
| `missing-claim` | engines/meme-contagion.js, engines/probe.js, engines/threads.js, engines/world-promise.js | V39 EXV39-14：世界承诺缺 claim ⇒ missing-claim（本台不发明设定） |
| `missing-columns` | engines/inheritance-event.js | V37 B3：身后五栏一栏都没给 ⇒ 拒收 missing-columns 并报五栏名 |
| `missing-commit` | ui/ui-host.js | A① uiHost.define：组件没给 commit 函数 ⇒ 具名拒挂 missing-commit（视角过滤必须在进 DOM 前由调用方做） |
| `missing-content` | engines/hearsay-ledger.js, engines/letter-post.js, engines/misbelief.js | V28 EXV28-08：故意误导却没给要传的内容 ⇒ missing-content |
| `missing-core-traits` | engines/persona-anchor.js | PA：登记锚点却没给核心特质 ⇒ missing-core-traits（不留一条空锚点） |
| `missing-corrector` | engines/meme-contagion.js | V37 B4：纠偏不带人 ⇒ 拒收 missing-corrector |
| `missing-cost` | engines/thread-sprout.js | V28 EXV28-12：收线必须说清代价 ⇒ missing-cost |
| `missing-crowd` | engines/crowd-contagion.js | V39 EXV39-08：人群传染缺人群 ⇒ missing-crowd（没有 crowd 的情绪无从附着） |
| `missing-deal` | engines/liaison.js | liaison.settleDeal：约定不存在（或 id 为空）⇒ 不凭一个 id 结算一笔没发生的约定（拓展⑧） |
| `missing-delta` | engines/mood-glide.js | moodGlide：冲击里一个有效轴都没有 ⇒ missing-delta（与基线缺失分列） |
| `missing-dimension` | engines/hearsay-ledger.js | V28 EXV28-11：碎片没说它是哪个维度（拼图按维度计数）⇒ missing-dimension |
| `missing-direction` | engines/probe.js | probe.addEvidence：不说支持还是反驳的线索不进卷宗（拓展⑤） |
| `missing-distance` | engines/region.js | region.register：没给距离就算不出消息要走多久 ⇒ 如实拒收（拓展⑥） |
| `missing-effect` | engines/consequence-schedule.js, engines/intel.js | explain 查无此后果 |
| `missing-emotion` | engines/crowd-contagion.js | V39 EXV39-08：人群传染缺情绪名 ⇒ missing-emotion（本台不自造情绪） |
| `missing-end` | engines/relation-graph.js | relationGraph.directedOf：任一端为空 ⇒ 如实报 missing-end（与 no-stance 分列） |
| `missing-event` | engines/era-cycle.js, engines/foreshadow.js, engines/gauge.js, engines/hearsay-ledger.js, engines/ladder.js, engines/mass-memory.js, engines/protagonist-gravity.js, engines/world.js | V39 EXV39-16：主角引力缺 event ⇒ missing-event（本台不产生剧情） |
| `missing-evidence` | engines/inst.js | inst.settle：结案没有依据 ⇒ 不许无据结案（拓展④） |
| `missing-face` | engines/stranger-face.js | V39 EXV39-11：陌生人脸缺 face ⇒ missing-face |
| `missing-fields` | core/store.js, engines/act.js, engines/action-desk-routes.js, engines/action-desk.js, engines/affect.js, engines/affection-decay.js, engines/aftermath.js, engines/appearance.js, engines/attire-state.js, engines/bargain-session.js, engines/beast-bond.js, engines/beast-will.js, engines/body-anatomy.js, engines/bonds.js, engines/branch-diff.js, engines/branch-tree.js, engines/causal.js, engines/checkpoints.js, engines/chronicle-view.js, engines/commission.js, engines/contraband.js, engines/coop.js, engines/custom-lax.js, engines/demographic-flow.js, engines/dep-check.js, engines/disguise-write.js, engines/economy.js, engines/enigma.js, engines/environmental-capacity.js, engines/epistemic-view.js, engines/era-cycle.js, engines/event-collision.js, engines/events.js, engines/faction-chronicle.js, engines/farfield.js, engines/fondness.js, engines/freight.js, engines/gauge.js, engines/haul-risk.js, engines/hazard.js, engines/hearsay-trace.js, engines/inheritance-event.js, engines/injury-state.js, engines/insolvency.js, engines/inst.js, engines/institution-repair.js, engines/institutional-inertia.js, engines/intel.js, engines/investigation.js, engines/karma.js, engines/labor-schedule.js, engines/ladder.js, engines/legacy-oath.js, engines/letter-post.js, engines/life.js, engines/lifeline.js, engines/map-editor.js, engines/marginal.js, engines/masks.js, engines/memory-wear.js, engines/mend.js, engines/misbelief.js, engines/noesis.js, engines/offline-tick.js, engines/operations.js, engines/parallel-events.js, engines/path-echo.js, engines/perspective-lock.js, engines/phase-transition.js, engines/phone-bridge.js, engines/plan.js, engines/posthumous.js, engines/probe-write.js, engines/probe.js, engines/pursuit-chain.js, engines/quota.js, engines/region.js, engines/research.js, engines/rivalry.js, engines/route-recompute.js, engines/rule-pack.js, engines/rumor.js, engines/scene-narrative.js, engines/scene-slice.js, engines/schism-seats.js, engines/sediment.js, engines/service-network.js, engines/session.js, engines/shadow.js, engines/shared-awareness.js, engines/social-legacy.js, engines/spotlight.js, engines/stage.js, engines/story-choice.js, engines/survival.js, engines/tech-lineage.js, engines/temperament.js, engines/temporal-lock.js, engines/terrain-hazard.js, engines/tolerance.js, engines/warrant.js, engines/weather.js, engines/whisper-backchannel.js, engines/world-blueprint.js, engines/world-bridge.js, engines/world-health.js, engines/world-seed.js, engines/world.js, engines/write-contract.js, actors/registry.js, ui/panel-fold.js, ui/render-perf.js | OPV28-15：离线预算不给轮数 ⇒ missing-fields |
| `missing-from` | engines/letter-post.js, engines/liaison.js | V28 EXV28-32：信没说谁写的 ⇒ missing-from |
| `missing-goal` | engines/act.js, engines/opportunity.js | act.add：没给目标 id ⇒ 行动没有来源（B1） |
| `missing-guarantor` | engines/collateral-rupture.js, engines/mend.js | mend.step：担保这件事没写谁担保 ⇒ 拒收（拓展②） |
| `missing-handover` | engines/inst.js | inst.succession：交接没写明在途项目数与旧承诺数 ⇒ 不许默认归零（拓展④） |
| `missing-holder` | engines/org.js | grant 持有方不存在 |
| `missing-hook` | engines/thread-sprout.js | V28 EXV28-11：支线没有「钩子」（读者为什么想跟）⇒ missing-hook |
| `missing-host` | engines/meme-contagion.js | V37 B4：种念头不带宿主 ⇒ 拒收 missing-host |
| `missing-hurt` | engines/mend.js | mend.mark：没说伤的是什么事 ⇒ 记一条「为什么受伤」都答不出的账（拓展②） |
| `missing-id` | engines/act-step.js, engines/appointment.js, engines/consequence-schedule.js, engines/dormant-ladder.js, engines/eccentric-threads.js, engines/flashbulb-lock.js, engines/hearsay-ledger.js, engines/interlude.js, engines/letter-post.js, engines/meme-contagion.js, engines/memory-conflict.js, engines/memory-entropy.js, engines/memory-wear.js, engines/misbelief.js, engines/nostalgia-bias.js, engines/offstage-queue.js, engines/one-shot-mod.js, engines/opportunity.js, engines/payoff-deadline.js, engines/player-ledger.js, engines/record-decay.js, engines/spatial-topology.js, engines/story-window.js, engines/tech-lineage.js, engines/testimony-drift.js, engines/thread-sprout.js, engines/world-graph.js, ui/ui-host.js | opportunity.respond：没给机会 id ⇒ 拒收（B6） |
| `missing-item` | engines/appearance.js, engines/followup-gate.js | R585 appearance：给了名单但该级必盖项没盖全 ⇒ missing-item（带中文名，人能读懂缺哪处） |
| `missing-key` | core/settings-bus.js, engines/beat-ledger.js, engines/beat-report.js, engines/binding.js, engines/consequence-interest.js, engines/ensemble.js, engines/history-search.js, engines/power-anchor.js, engines/preset-world.js, engines/request-viewer.js, engines/retrieval.js, engines/rewriter.js, engines/rhythm-loop.js, engines/stale-guard.js, engines/thread-merge-guard.js, engines/userlock.js, engines/wb-search.js, engines/world-promise.js | V39 EXV39-18：后果的息缺 key ⇒ missing-key |
| `missing-keys` | engines/checkpoints.js | checkpoints 取 module/scene 范围却不给键 |
| `missing-kind` | engines/pending-center.js | pendingCenter.describe：没填类型 ⇒ 拒收（缺参数与查不到必须不同因） |
| `missing-knows` | engines/interlude.js | V28 EXV28-31：没声明这场里的人知道什么 ⇒ missing-knows（否则第一句就可能越界） |
| `missing-listener` | engines/hearsay-ledger.js | V28 EXV28-09：一条版本没说谁听到的 ⇒ missing-listener |
| `missing-maker` | engines/economy.js | economy.craft：合成者不在册 ⇒ 这些原料没有主人（拓展③） |
| `missing-mark` | engines/stranger-face.js | V39 EXV39-11：陌生人脸 recall 不给记号 ⇒ missing-mark |
| `missing-marks` | engines/mass-memory.js, engines/stranger-face.js | V39 EXV39-12：众人之忆没有痕迹 ⇒ missing-marks（没有痕迹就进不了集体记忆） |
| `missing-name` | core/schema.js, engines/commons-governance.js, engines/geo-tracker.js, engines/living-world.js, engines/local-grid.js, engines/map-editor.js, engines/risk-pooling.js, engines/rule-pack.js, engines/stranger-face.js, engines/whereabouts.js, engines/world.js, actors/registry.js, ui/panel.js | registry 各入口空名 |
| `missing-need` | engines/beat-report.js | A1：缺铺垫却不说缺哪一步因 ⇒ 拒收且不按住（不说缺什么＝把一拍无限期悬起来） |
| `missing-op` | engines/coop.js, engines/liaison.js, engines/story-loop.js | phoneBridge.noteAction：没写这笔操作的编号 ⇒ 不收下（幂等的根就是它）（B8 入口） |
| `missing-operator` | engines/kaleidoscope.js | when 写 $n1（比较式缺比较符） |
| `missing-opid` | core/commit.js | commit.settle / replay：操作号为空 ⇒ 拒收 missing-opid（没有 opId 就没有「这一笔」可言，凭空键去重会把不同操作认成同一笔） |
| `missing-owner` | engines/liaison.js | liaison.createDeal：约定算不出发起方（世界不认这个人）⇒ 不凭空造人也不凭空建目标（拓展⑧） |
| `missing-penalty` | engines/inst.js | inst.breach：违约却没写罚则 ⇒ 本模块不自行判罚（拓展④） |
| `missing-perm` | core/permissions.js | permissions.grantDirect：权限位为空 ⇒ 如实拒收（不静默授一个空位，v2.110.0） |
| `missing-person` | engines/act.js, engines/action-desk.js, engines/action-methods.js, engines/agency.js, engines/coop.js, engines/liaison.js, engines/life.js, engines/mood-glide.js, engines/persona-anchor.js, engines/plan.js | agency：空人物名返回 missing-person（TX2） |
| `missing-place` | engines/appointment.js, engines/assemble-write.js, engines/capacity-read.js, engines/commons-governance.js, engines/demographic-flow.js, engines/far-account.js, engines/living-world.js, engines/public-agenda.js, engines/rumor-weather.js | V39 EXV39-10：谣言天气缺地点 ⇒ missing-place |
| `missing-preview` | engines/rehearsal.js | V28 EXV28-21：拿一条不存在的预览去对账 ⇒ missing-preview（预演不是保证） |
| `missing-proof` | engines/meme-contagion.js | V37 B4：纠偏不带证据 ⇒ 拒收 missing-proof（无证据的「纠正」只是另一种谣言） |
| `missing-provenance` | engines/summarizer-adapter.js | 摘要适配：条目缺来源或区间拒收 |
| `missing-purpose` | engines/beat-report.js | A1：调整档没给出这一拍要达到的结果 ⇒ 拒收（换场合可以，丢结果不行） |
| `missing-purse` | engines/stall.js | stall：买主没有钱包 ⇒ missing-purse（没钱也买不了，不假装收下了） |
| `missing-reason` | engines/anonymous-mass.js, engines/coop.js, engines/probe.js, engines/thread-drop-reason.js, engines/threads.js, engines/witness-pool.js, engines/write-contract.js | V39 EXV39-09：目击者池的离场不给理由 ⇒ missing-reason（人少了必须查得出为什么） |
| `missing-rel` | index.js | Q1:loadRetry 不传 rel ⇒ 如实拒收(不猜「你想重试哪一个」) |
| `missing-render` | ui/ui-host.js | A① uiHost.define：组件没给 render 函数 ⇒ 具名拒挂 missing-render（宿主不猜怎么画） |
| `missing-resource` | engines/assemble-write.js | V38 B3：不写征什么 ⇒ 如实拒收（不猜一个资源 id） |
| `missing-role` | core/permissions.js | permissions.defineRole：角色名为空 ⇒ 不注册并如实报（不静默建一个无名角色，v2.110.0） |
| `missing-round` | engines/beat-ledger.js, engines/beat-report.js, engines/call-timeline.js | A1：驳回档要记账与间隔，却没给决策轮号 ⇒ 拒收 |
| `missing-rounds` | engines/time-ledger.js | V28 EXV28-27：离线跳跃没说跨了多久 ⇒ missing-rounds |
| `missing-route` | engines/act.js, engines/intel.js | addIntel 只给了路程一端 |
| `missing-rumor` | engines/rumor-weather.js | V39 EXV39-10：谣言天气缺谣言名 ⇒ missing-rumor（本台不改写内容） |
| `missing-scene` | engines/coincidence-budget.js, engines/idle-fill.js, engines/interlude.js, engines/liaison.js, engines/time-density.js, engines/witness-pool.js | V39 EXV39-17：空档填充开段缺 scene ⇒ missing-scene |
| `missing-shard` | engines/hearsay-ledger.js | V28 EXV28-11：只有主题没有碎片内容 ⇒ missing-shard |
| `missing-signature` | engines/branch-continuity.js | 分支恢复：缺楼层签名拒收 |
| `missing-slot` | engines/idle-fill.js, engines/time-density.js | V39 EXV39-15：时间密度装事缺 slot ⇒ missing-slot |
| `missing-source-ref` | engines/thread-sprout.js | V28 EXV28-11：支线只说「从目标来」却没说哪一条 ⇒ missing-source-ref |
| `missing-stamp` | engines/economy.js | economy.tick：时段戳为空 ⇒ 这次结算没有时间依据（拓展③） |
| `missing-steps` | engines/plan.js | plan.expand：一步都没给 ⇒ 没有计划可排（拓展①） |
| `missing-tag` | engines/anonymous-mass.js, engines/witness-pool.js | V39 EXV39-07：无名之众的记账缺人群类 ⇒ missing-tag（没有 tag 的人群无法归账） |
| `missing-target` | engines/assemble-write.js, engines/care-chain.js, engines/far-account.js, actors/registry.js | V28 EXV28-27：问消息能不能到，却没说到哪 ⇒ missing-target |
| `missing-text` | engines/appointment.js, engines/flashbulb-lock.js, engines/interlude.js, engines/letter-post.js, engines/life.js, engines/memory-entropy.js, engines/nostalgia-bias.js, engines/quota.js, engines/record-decay.js, engines/testimony-drift.js | V28 EXV28-31：这一句没内容 ⇒ missing-text |
| `missing-title` | engines/beat-ledger.js, engines/eccentric-threads.js, engines/institutional-inertia.js, engines/knowledge-practice.js, engines/public-agenda.js | A3：拍标题必须非空 ⇒ 空标题拒收（否则「这一拍讲什么」只能靠读正文猜） |
| `missing-to` | engines/letter-post.js | V28 EXV28-32：信没说要送给谁 ⇒ missing-to |
| `missing-token` | engines/session.js | session：入座必须持票 ⇒ 没票连座位都排不上（主持与加入同一道闸）（拓展⑥） |
| `missing-topic` | engines/hearsay-ledger.js | V28 EXV28-11：一块碎片没说是关于什么的 ⇒ missing-topic |
| `missing-trigger` | engines/stage.js | stage.plan：没写触发条件（指标 + 门槛）⇒ 没触发条件的迁移不是迁移（拓展⑦） |
| `missing-user` | core/permissions.js | permissions：用户名为空 ⇒ 如实报 missing-user（与 unknown-user 分开：前者是调用方漏参，后者是人不在册，v2.110.0 plan-2 #39/#70） |
| `missing-verdict` | engines/act-step.js | V28 EXV28-02：裁决没给执行态 ⇒ missing-verdict |
| `missing-what` | engines/coincidence-budget.js, engines/far-account.js, engines/idle-fill.js, engines/protagonist-gravity.js, engines/shadow.js, engines/time-density.js, engines/trace-post.js | V39 EXV39-16：主角引力的台下事缺 what ⇒ missing-what |
| `missing-who` | engines/appointment.js, engines/economy.js, engines/offstage-life.js, engines/rehearsal.js, engines/risk-pooling.js, engines/role-conflict.js, engines/stage-presence.js, engines/world-lab.js | rehearsal.run：动作没写谁做的 ⇒ 不替任何人代办（拒绝并留痕在 trace 里）（B7） |
| `missing-why` | engines/coincidence-budget.js, engines/flashbulb-lock.js, engines/org.js, engines/world-promise.js | V39 EXV39-13：巧合配额的还款不给理由 ⇒ missing-why（必须说清为什么这不算巧合） |
| `missing-window` | engines/opportunity.js | opportunity.respond：延后必须显式给新窗口（先放着与没看见可分辨）（B6） |
| `missing-with` | engines/appointment.js, engines/liaison.js | liaison.createDeal：没写约定对象 ⇒ 不建一份不知道跟谁的约定（拓展⑧） |
| `mode-mismatch` | engines/training.js | EXP-1：进度行与声明面进度制对不上 ⇒ 如实报 mode-mismatch（两制不混，不猜一个出来） |
| `model-identity-mismatch` | engines/model-fingerprint.js | 同端点同模型名同问法下指纹不一致 ⇒ 报身份不符（不折叠成 match） |
| `module-absent` | engines/director-plan-log.js, engines/ensemble.js, engines/perf-trace.js, engines/plot-gauge.js, compat/mvu.js, ui/panel.js | perfTrace.runFace：面模块缺席 ⇒ 该面 absent（不是「跑了 0ms」也不编样本，v2.102.0） |
| `module-disabled` | engines/outcome-dice.js, engines/perspective-lock.js | perspective.outletAllowed：视角锁关闭时不设闸（如实报「为什么放行」） |
| `mourning-prohibited` | engines/mortuary-rites.js | mortuary-rites：服丧期内婚娶被禁且可告发（EXV22-4；违禁≠做不到，是可告发的社会后果） |
| `multi-anchor` | engines/body-anatomy.js | 同场同人换锚点却不给 move ⇒ multi-anchor |
| `name-as-key` | engines/char-forge.js | 姓名不许当归档关键词 —— 姓名提及 ≠ 在场 |
| `name-taken` | engines/session.js, actors/registry.js | registry.bindAlias：一个旧名只能有一个主人（两个主人 ⇒ 同一行解析出两种身份，v2.97.0 O9） |
| `narrative-only` | engines/org.js | org.projectView：只记了档位词 ⇒ 叙事档读数（B5） |
| `need-2-points` | engines/map-editor.js | 地图编辑：单点画不出路 |
| `need-3-points` | engines/map-editor.js | 地图编辑：两点画不出面 |
| `need-confirm` | engines/chrono.js, engines/collab.js | chrono.applyUndo：缺 `{confirm:true}` ⇒ need-confirm（「试算」与「真做」必须分开说：默认走 undo 的 dryRun，绝不默认落地，v2.112.0 plan-2 #33） |
| `need-cost` | engines/consequence-schedule.js | V28 EXV28-20：可付费撤回却没给代价凭证 ⇒ need-cost（不白撤） |
| `need-differs` | engines/theme-cycle-dedupe.js | R366 跨周期去重：同 root 但 need 不同 ⇒ new / reason:need-differs |
| `need-more` | engines/hearsay-ledger.js | V28 EXV28-11：碎片不够就不下结论 ⇒ need-more 并报出已有的维度 |
| `need-receipt` | engines/coop.js | coop.confirm：回执拿不到（面缺席 / 拒收 / 抛错）⇒ 整笔不提交：世界零改动、提议仍 pending、可原样重试（拓展⑨ / U2 批次⑥） |
| `need-resync` | engines/session.js | session.since：要的那段已挤出历史窗口 ⇒ 不假装没漏，先重同步（拓展⑥） |
| `need-steps` | engines/agency.js | agency：有目标无计划返回 need-steps（不编步骤）（TX2） |
| `need-two-ids` | engines/thread-sprout.js | V28 EXV28-12：交汇需要两条不同的线 ⇒ need-two-ids |
| `need-unmet` | engines/act.js, engines/plan.js | act.admit：资源不够就是不够，不把负数伪装成成功（B1） |
| `needs-real-device` | engines/perf-baseline.js | perfBaseline.gap：实机采样在无头环境结构不可达 ⇒ ok:true + 必测清单 + reason:needs-real-device（不留估算占位） |
| `needs-rounds` | engines/interlude-tick.js | V37 EXV37-17：没给轮数 ⇒ 伤病源如实记 needs-rounds 缺口（不按天瞎推） |
| `nested-deferred` | core/commit.js | commit.commit：被嵌在别人的 mutator 里（transact 走嵌套分支 ⇒ deferred:true）⇒ 拒收 nested-deferred 且 written:false —— 旧版此时照报「已提交」，而它其实随外层事务，外层一被拒就什么都没落 |
| `never-swept` | engines/eco-audit.js | ecoAudit.lastSweep：本会话从未扫过 ⇒ never-swept（空读数不得冒充「四类都对得上」） |
| `no-account` | engines/far-account.js | V28 EXV28-26：换到一个从来没走过账的地方 ⇒ no-account（不拿世界总轮次冒充） |
| `no-action` | engines/opportunity.js | opportunity.respond：行动侧缺席 ⇒ 把它的归因如实带进 actReason（B6） |
| `no-active-goal` | engines/agency.js | agency：无目标人物返回 no-active-goal（TX2） |
| `no-actor` | engines/epistemic-mask.js, engines/opportunity.js | opportunity.respond：take 必须点名谁来接（接了却没人做 = 悬空行）（B6） |
| `no-adapter` | engines/player-ledger.js | 台面报了一本本模块没有适配器的簿 ⇒ 逐本如实失败，不整体崩 |
| `no-advance` | engines/metabolism-clock.js | metabolismClock.worldTick：世界钟没前进 ⇒ 拒收 no-advance（不把零时长当推进） |
| `no-aftermath` | engines/gen-gate.js | B1：上一章还没有收尾时刻 ⇒ 拒收（不把「没有那一刻」当成「已经等了很久」，那会让它当场放行） |
| `no-agenda` | engines/director-redline.js, engines/scene-intent.js | 本幕：排期 / 延后 / 超编三档都空 ⇒ 如实报没有议程（不编一条出来） |
| `no-anchor` | engines/persona-anchor.js | PA：未登记锚点的人做正文审查 ⇒ no-anchor（放行但说明依据是「没锚」） |
| `no-anchor-registered` | engines/persona-anchor.js | PA：未登记锚点的人做转变判定 ⇒ no-anchor-registered（不猜性格） |
| `no-audit` | engines/save-curve.js | V27 OPV27-3：store 没有 sizeAudit 读口 ⇒ 如实 no-audit（不报一份 0B 的假曲线） |
| `no-authority` | engines/inst.js | inst.propose：这项决策需要的权限没人持有 ⇒ 不许挂起（挂起等于永远办不了）（拓展④） |
| `no-base` | engines/chrono.js | chrono.record：`base` 指向不存在的记录 ⇒ no-base（不静默降级成根节点：降级会把断链伪装成合法分层，v2.112.0） |
| `no-baseline` | engines/playtime.js, engines/world-changes.js | playtime.lastActive：这个聊天从没记过活动基准 ⇒ 拒收 no-baseline（「没记过」不等于「你走了零秒」） |
| `no-batch` | engines/offline-tick.js | offlineTick.summary：尚无离线批次时拒绝伪造空摘要（v2.151.0 RX2） |
| `no-blueprint` | engines/playable-seed.js | OPV7-6：世界里没有已安装的玩法蓝图 ⇒ no-blueprint —— 「没有输入」不是「播过了但世界还是空」 |
| `no-book` | engines/outline-inject.js | outlineInject.preview：配不出世界书 ⇒ 如实报 no-book（不猜一本、也不静默借用别人的） |
| `no-boot` | engines/perf-baseline.js | V27 OPV27-2：本进程没走 index.js 装载 ⇒ 装载面如实 no-boot（不编耗时数字） |
| `no-budget` | engines/coincidence-budget.js, engines/commission.js, engines/round-cost.js | V39 EXV39-13：巧合配额的余额不足 ⇒ no-budget（绝不先欠着） |
| `no-bus` | engines/gen-timing.js, engines/map-editor.js, engines/map-generator.js, engines/mood-glide.js, engines/one-shot-mod.js, engines/output-guard.js | oneShotMod：设置总线不在 ⇒ no-bus（不假装存下了） |
| `no-bytes` | engines/perf-baseline.js, engines/reader-load.js, engines/save-health.js, engines/storage-forecast.js | reader-load.record：bytes 取不到或非数 ⇒ 如实报 no-bytes，不默认成 0（0 会被判成 light，那是最危险的一档） |
| `no-calendar` | engines/time-ledger.js | V28 EXV28-28：没有历法也没有阶段真源 ⇒ no-calendar（不编一个节令） |
| `no-campaign` | engines/campaign.js | campaign.status：没有进行中的一局（读面如实报「还没开局」） |
| `no-cause` | engines/attire-state.js, engines/story-loop.js | N9:confirm 没给原因 ⇒ no-cause(手机侧按了一下不等于我替它编一个因) |
| `no-chars` | engines/rx-dialogue-ratio.js | 读数面零字数 ⇒ 对白占比拒判（分母为 0 时算出的比例不是比例） |
| `no-chronicle` | engines/world-bridge.js | worldBridge.exportLegends：编年史为空 ⇒ 拒收（推演几轮后才有大事可传） |
| `no-claims` | engines/memory-conflict.js | V39 EXV39-06：claims 空数组 ⇒ no-claims（没有说法可裁） |
| `no-climate` | engines/rumor-weather.js | V39 EXV39-10：谣言天气对没定过气候的地点 blow ⇒ no-climate（不默认太平年） |
| `no-clock` | engines/farfield.js, engines/inline-tags.js, engines/metabolism-clock.js, engines/playtime.js, engines/vitals.js, engines/weather.js | farfield.auto：世界钟未设定 ⇒ 拒收 no-clock（不拿真实时间顶替剧情时间） |
| `no-conflict` | engines/collab.js | collab.resolve：冲突 id 不在册 ⇒ no-conflict（不假称裁决了一条不存在的分歧，v2.112.0 plan-2 #40） |
| `no-consequence` | engines/thread-sprout.js | V28 EXV28-15：当初没写下「放着不管会怎样」⇒ no-consequence（现在补就是编事实） |
| `no-console` | core/boot-report.js | V27 OPV27-1：没有 console 可截获时开窗如实 no-console（不假装开成） |
| `no-core-person` | engines/populate.js | EXV7-9：建档口把本批人全拒 ⇒ 势力行记 no-core-person（不许拿一个不在册的人当 core_person） |
| `no-draft` | engines/farfield.js, engines/offline-tick.js, engines/region.js, engines/world-bridge.js | region.tickOffline：没拿到事务草稿 ⇒ 拒收（不把「我拿不到草稿」说成「你走了零秒」）（X3） |
| `no-economy` | engines/recipe.js | OPT-8：配方未声明经济面 ⇒ 如实报 no-economy（不回落成银元 —— 回落会让「声明了元」与「没声明」长得一样） |
| `no-elapsed` | engines/credit-ledger.js, engines/farfield.js, engines/offline-tick.js | offlineTick.tick：离线间隔为零时不伪装为一次结算（v2.151.0 RX2） |
| `no-enabled` | engines/settings-desk.js | 设置面台：纯参数面没有 enabled，给开关等于凭空发明一个语义 |
| `no-entry` | core/unified-pending.js, engines/chrono.js | chrono.undo：记录 id 不在图里 ⇒ no-entry（读面同样要如实归因，不返回空计划，v2.112.0） |
| `no-established-state` | engines/branch-continuity.js | 分支恢复：无既有状态时拒绝猜测 |
| `no-events-registered` | engines/foreshadow.js | V43 P0-7：世界面还没有任何事件 ⇒ eventCheck 答 unknown + no-events-registered，兑现照做但账上写「未核」（不把「没表」当「查无此事」） |
| `no-evidence` | engines/act-step.js, engines/consequence-schedule.js, engines/elapsed-evidence.js, engines/misbelief.js | 时间证据：模型声称时长却没有给出证据原文 ⇒ 拒收（不是补默认值） |
| `no-explicit-keys` | engines/char-forge.js | 归档条目的关键词必须由调用方按触发条件显式给出 |
| `no-factions` | engines/faction-graph.js | factionGraph.buildGraph 世界无势力 ⇒ no-factions（v2.139.0 E9 新增） |
| `no-far` | engines/farfield.js | farfield.tick：没有登记远方地区时不虚构脉搏（v2.151.0 RX3） |
| `no-field` | engines/character-drive.js | 人物驱动力：画像没有 intent / 边界 ⇒ 逐项点名 no-field（fear 更没有） |
| `no-goal` | engines/act.js, engines/liaison.js | act.admit：目标被撤销 ⇒ 挂在它下面的行动不得照常开工（B1） |
| `no-grounds` | engines/ruling.js | EXP-6：证据不足不能定罪 ⇒ 如实报 no-grounds（**「他在通缉名单上」是一条记录，不是一个证据** —— 不能仅凭通缉分值定罪） |
| `no-heirs` | engines/inheritance-event.js | V37 B3：对无主移交单认领 ⇒ 拒收 no-heirs |
| `no-history` | core/audit-log.js, engines/canon.js, engines/capability-tier.js, engines/director-plan-log.js, engines/rule-pack.js | canon.position：大纲已采纳但世界侧还没历史 ⇒ 照实说「还没得对」（不编读数，v2.100.0） |
| `no-hit` | engines/retrieval.js | N10:retrieval 三边皆无命中 ⇒ 看门显式报 no-hit(「没检索到」≠「没发生过」) |
| `no-intensity` | engines/pacing-fatigue.js | pacing-fatigue.record：intensity 取不到或越界 ⇒ no-intensity（不当 0：漏报强度会让 heavy/over 的保护一次都不触发） |
| `no-journey` | engines/world.js | where() 某人无任何行程记录 |
| `no-judge` | engines/recipe.js | OPT-8：配方未声明判定面 ⇒ 如实报 no-judge（不回落成旧六属性 —— 同理） |
| `no-key` | engines/reader-memory.js, engines/recall-cue.js, engines/reward-lag.js, engines/thread-visibility.js | thread-visibility.observe：键为空 ⇒ 拒收（没键的线无法被任何后续查表命中） |
| `no-lab` | engines/world-lab.js | E9：没跑过实验时读口报 no-lab（不用空数组/空对象冒充「什么都没有」） |
| `no-legends` | engines/world-bridge.js | worldBridge.importLegends：legends 是空数组 ⇒ no-legends（来源真的什么都没传） |
| `no-line` | engines/character-drive.js | 底线判据：画像没有底线 ⇒ 如实报 no-line（不把“想活”当底线） |
| `no-loader-state` | index.js | Q1:loadRetry 在装载面状态**整体缺席**时如实拒收(不假装重试过) |
| `no-mark` | engines/dream-settle.js | dreamSettle：印记串被清空 ⇒ stamp 报 no-mark（不凭空造一个标记） |
| `no-match` | engines/stranger-face.js | V39 EXV39-11：陌生人脸凭没有的记号 recall ⇒ no-match |
| `no-messages` | engines/time-ledger.js | timeLedger.read：拿不到楼层（宿主未就绪）⇒ no-messages，不塌成「正文没写」 |
| `no-migration` | engines/checkpoints.js, engines/dep-check.js | 信封版本更旧但没有登记对应迁移步骤（不猜） |
| `no-needs` | engines/org.js | org.parseNeeds：需求串为空 ⇒ 没有可对账的清单（B5） |
| `no-negative-step` | engines/liaison.js | liaison.applyRelation：失约只记认知与证据，好感不降（不降准则，不擅自代填负向）（拓展⑧） |
| `no-new-grounds` | engines/ruling.js | EXP-6：复核必须有**新证据**（裁决之后提交的证物）⇒ 否则如实报 no-new-grounds（不许同一批证据翻来覆去改判） |
| `no-new-remedy` | engines/shadow.js | shadow.offerRemedy：重复同类且未被接受的补救 ⇒ 零变化（B4） |
| `no-open-debt` | engines/interlude-tick.js | V37 EXV37-17：账上没有未结欠债 ⇒ 计息源如实记 no-open-debt 缺口 |
| `no-ops` | engines/coop.js, engines/phone-bridge.js | phoneBridge.linkChain：因果容器在但台账面不存在（旧存档 / 外部导入没带这一层，v2.97.0 X5） |
| `no-options` | engines/branch-tree.js, engines/story-choice.js | branchTree.fork：可选走法不足两条 ⇒ 拒收（一条走法的「选择」不是分叉，是流水账）（RX6） |
| `no-order-id` | engines/intervention-meter.js | V37 EXV37-18：落点没给指令 id ⇒ 报 no-order-id（说不清是哪条落地就不记） |
| `no-outline` | engines/canon.js, ui/panel.js | canon.locate：还没采纳任何大纲就按坐标定位 ⇒ 照实说「没有基准」（不编一份出来，v2.99.0） |
| `no-owner` | engines/world-brief.js | V28 EXV28-36：年表条目说不出是谁做的 ⇒ no-owner（年表不收来路不明的条） |
| `no-pack` | engines/rule-pack.js, engines/stage.js | stage：还没采纳任何玩法包 ⇒ 不凭空给一个指标记进度（记进度/声明迁移同一道闸）（拓展⑦） |
| `no-paragraph` | engines/rx-paragraph-mass.js | 读数面零段落 ⇒ 段落负担拒判（一段都没有时“均值段落长度”无意义） |
| `no-parser` | engines/prefix-replay-cache.js | R366 前缀重放缓存：scan 没有 parser ⇒ 明确拒收 / reason:no-parser |
| `no-path` | engines/far-account.js | OPV28-19：跨地点既没路也没花时间 ⇒ no-path（人不能瞬移） |
| `no-penalty` | engines/ruling.js | EXP-6：没有这条处罚可撤销 ⇒ 如实报 no-penalty（处罚只能来自 enforce 的落账 —— 不凭 id 编一笔出来退） |
| `no-people` | engines/day-route.js | EXV6-2：人物面空 ⇒ no-people（「没人可读」不是「今天谁都没动」） |
| `no-perf-trace` | engines/perf-baseline.js | perfBaseline.budget：perf-trace 缺席 ⇒ 预算表无从冻结，如实拒算（不自带副本） |
| `no-persons` | engines/event-collision.js | V37 EXV37-15：两件都没有在场者 ⇒ 裁决成立、留痕说清没人可记 |
| `no-phrase` | engines/reject-phrase.js | V27 OPV27-7：未覆盖的拒收码 ⇒ no-phrase（原样甩码，不统一兜「请重试」） |
| `no-place-names` | engines/map-generator.js | 底图生成：有素材但抽不出地名（如实报，不凭空造图） |
| `no-plan` | engines/agency.js, engines/plan.js | plan.current：这个人没有在册计划 ⇒ 如实说没有（拓展①） |
| `no-plan-engine` | engines/intent-board.js | EXV7-2 意图看板：plan 引擎缺席 ⇒ no-plan-engine（ok:false，且不给 rows）—— 「这台引擎没装」不能被合成一张空看板 |
| `no-plant-round` | engines/reward-lag.js | reward-lag.note：plant 轮号取不到 ⇒ no-plant-round（没有埋入点的「延迟」无从算起，不当 0） |
| `no-preview` | engines/world-blueprint.js, engines/world-seed.js | worldSeed.initConfirm：没预览过就直接确认 ⇒ 拒收 no-preview（带 hint）—— 「没预览过」与「装过了」（already，ok:true）绝不可同形：前者要补 initPreview()，后者是幂等成功 |
| `no-proposal` | engines/coop.js | coop：这份提议不存在（也没在归档里）⇒ 不凭一个 id 编出一次裁决（确认/拒绝/重试同一道闸）（拓展⑨） |
| `no-public-facts` | engines/char-forge.js | 除姓名外没有任何公开事实 ⇒ 不生成条目（不拿空档案占关键词位） |
| `no-reader` | engines/narrow-consumers.js | V27 OPV27-5：模块在、但既无 view 也无 stat ⇒ no-reader（不编一个读数） |
| `no-reading` | engines/inject-delta.js, engines/inject-value.js, engines/plot-gauge.js, engines/round-cost.js | injectValue.settle：没有待结算的观察 ⇒ 如实拒答（不拿别的轮次凑数）（v2.150.0 RP4） |
| `no-readings` | engines/world-brief.js | V28 EXV28-34：一条记录都没有还想说「世界近况」⇒ no-readings（不许空话） |
| `no-receipt` | core/commit.js, engines/evidence-board.js, engines/mend.js | commit.replay：该 opId 从未提交过 ⇒ 拒收 no-receipt（「没提交过」与「提交过但归档没了」不可同形） |
| `no-recent` | engines/theme-cycle-dedupe.js | R366 跨周期去重：近期档案为空 ⇒ unjudged / reason:no-recent（不猜） |
| `no-records` | engines/relation-temp.js | EXV6-3：无关系/好感记录 ⇒ no-records |
| `no-reference` | engines/model-fingerprint.js | 还没有参考指纹 ⇒ 如实 unknown（不把「没参考」读成「一致」） |
| `no-region` | engines/map-editor.js | 地图编辑：重算归属时那点不在任何区内 |
| `no-report` | engines/world-lab.js | Y9：还没跑过沙盒推进就来读结果 / 采纳 ⇒ 如实报没有报告（不凭空给原因） |
| `no-road-nearby` | engines/map-editor.js | 地图编辑：附近没有可贴的路 |
| `no-roads` | engines/map-editor.js | 地图编辑：一张没有路的图上贴路 |
| `no-room` | engines/populate.js | EXV7-9：地点容器满（24 格全占、地区根还要一格）⇒ no-room 且 site 点名满了的容器（不是「参数错了」） |
| `no-root` | engines/theme-cycle-dedupe.js | R366 跨周期去重：缺 root ⇒ unjudged / reason:no-root（不猜） |
| `no-rotation` | render/inject.js | 未注入过时照实拒答（不编一份空解释当答案，v2.90.0 O3） |
| `no-round` | engines/intervention-meter.js, engines/reader-confusion.js, engines/reader-memory.js, engines/reward-lag.js, engines/rule-pack.js | reader-confusion.switchTo：轮次取不到 ⇒ no-round（不拿墙钟充叙事时间——那会让「离开几轮」变成「离开几毫秒」） |
| `no-sample` | engines/model-fingerprint.js, engines/rx-craft-brief.js | 上一轮正文为空 ⇒ 不出块也不假装干净（空样本与“写得没问题”不是一回事） |
| `no-samples` | engines/char-forge.js | 素材为空 ⇒ 不生成字段格式（不拿零样本编一个模板） |
| `no-scene` | engines/campaign.js, engines/perspective-lock.js, engines/recipe.js | campaign.advance：还没开局时的推进 |
| `no-schedule` | engines/offstage-queue.js | V28 EXV28-03：人物在册但没有作息表 ⇒ 如实 no-schedule（place 取现位置，不猜他在做什么） |
| `no-seat` | engines/observation-projection.js | observationProjection：既无持版者又无观众 ⇒ no-seat（不产空投影） |
| `no-sections` | actors/registry.js | setProfileSafe 传空节（无任何变更） |
| `no-seed` | core/rand.js | 无种子的磁带如实拒收复核（不假装复核过） |
| `no-seeds` | engines/payoff-deadline.js | V37 EXV37-16：存档里一棵种子都没有 ⇒ 报 no-seeds（不凭空造种子来定期限） |
| `no-sentence` | engines/rx-clause-chain.js, engines/rx-de-run.js, engines/rx-dialogue-tag.js, engines/rx-image-repeat.js, engines/rx-question-load.js, engines/rx-sentence-length.js | 有字却切不出一句 ⇒ 拒判（分句器坏了与“文章无问题”不同） |
| `no-session` | engines/collab.js | collab.close/claim：会话 id 不在册（或已关闭）⇒ no-session（**不假称成功**：关闭一个不存在的会话若回 ok:true，调用方会以为自己关掉了什么，v2.112.0） |
| `no-settings-bus` | engines/act-step.js, engines/appointment.js, engines/consequence-schedule.js, engines/continuity-guard.js, engines/controllability.js, engines/cost-guard.js, engines/dormant-ladder.js, engines/epistemic-mask.js, engines/far-account.js, engines/hearsay-ledger.js, engines/interlude.js, engines/letter-post.js, engines/misbelief.js, engines/narrative-preset.js, engines/offstage-queue.js, engines/story-rhythm.js, engines/thread-sprout.js, engines/time-ledger.js, engines/trace-post.js, engines/world-brief.js, engines/world-loop-log.js | V28：设置总线不在这台机器上 ⇒ 拒收并如实说 no-settings-bus（不写进 localStorage 冒充已保存） |
| `no-shards` | engines/world-brief.js | V28 EXV28-33：一块碎片都没有就去开板 ⇒ no-shards（不是空板，是还没板） |
| `no-signal` | engines/canon.js, engines/plot-gauge.js | canon.position：有历史但一行都没撞上幕目题名 ⇒ 照实说没信号而**不给「最接近」的坐标**（v2.100.0） |
| `no-skip` | engines/injury-state.js | V37 B4：感染/残的伤再挨一下 ⇒ 拒收 no-skip（不许把感染洗回 hurt） |
| `no-source` | engines/inject-delta.js, engines/map-generator.js | V27 OPV27-9：explain() 查无此源 ⇒ no-source，原样报源名（不编「零重复」） |
| `no-stamp` | engines/time-ledger.js | timeLedger.read：扫过楼层但正文没有时间标签 ⇒ no-stamp（扫了几层也报出来） |
| `no-state` | engines/resistance-lease.js | R366 阻力租约：L=0 时 soften 如实拒收 / reason:no-state |
| `no-steps` | engines/rehearsal.js | rehearsal：一步都没给 ⇒ 没有什么可试演的（空步表不是「安全通过」）（B7） |
| `no-store` | engines/capacity-audit.js, engines/cataclysm-hazard.js, engines/chronicle-view.js, engines/covert-espionage.js, engines/epidemic-contagion.js, engines/relation-graph.js, engines/surgical-triage.js, engines/world-health.js, engines/world-lab.js | 聚合面读不到 store ⇒ 该栏如实拒算（E5 编年史 / O4 清点 / O5 健康中心共用；与「读到了是空」可分） |
| `no-story-clock` | engines/agenda.js | agenda.upcoming：剧情钟未设定 ⇒ 整表拒算，不猜日期（E2·边界5） |
| `no-story-context` | engines/periodicals.js | 期刊：没有真实聊天上下文时拒绝配置或出刊 |
| `no-story-round` | engines/time-ledger.js | V28 EXV28-29：正文时间给不出「现在第几轮」⇒ no-story-round（不拿世界轮顶替） |
| `no-storyclock` | engines/time-ledger.js | timeLedger.read：storyclock 未装载 ⇒ no-storyclock（缺依赖，不是「没写」） |
| `no-subject` | engines/observe-slice.js, engines/world-lab.js | N7:适配器取不到真目标主体(经济无被授者 / 物流无货运单)⇒ 如实不调,不编一个主体出来喂它 |
| `no-such-activity` | engines/activity.js | EXP-7：这场活动不在台账里（id 对不上）⇒ 如实报 no-such-activity（不新建一场去满足调用）—— 与 activity-closed 分列：一个「没这场」、一个「这场已收口」 |
| `no-such-case` | engines/ruling.js | EXP-6：这桩案子不在台账里（id 对不上）⇒ 如实报 no-such-case（不新建一案去满足调用）—— 与 case-closed 分列：一个「没这案」、一个「这案已结」 |
| `no-such-entity` | engines/map-editor.js | 地图编辑：改一个不存在的对象 |
| `no-such-experience` | engines/shadow.js | shadow.stanceOf：查无此事 ⇒ 不回落成「没看法」（B4） |
| `no-such-group` | engines/settings-index.js | V27 OPV27-6：entry() 查未登记组 ⇒ no-such-group（不返回一个空组糊过去） |
| `no-such-order` | engines/inheritance-event.js | V37 B3：认领一张不存在的移交单 ⇒ 拒收 no-such-order |
| `no-such-person` | engines/character-drive.js | 人物驱动力：查的人不在册 ⇒ 如实报 no-such-person（不凭空造一个） |
| `no-such-project` | engines/org.js, engines/research.js | org.deliverToProject：项目不存在 ⇒ 拒收（不新建一个空项目兜住）（B5） |
| `no-such-scene` | engines/contest.js | EXP-5：这张对抗场景不在台账里（id 对不上）⇒ 如实报 no-such-scene（不新建一场去满足调用）—— 与 scene-closed 分列：一个「没这场」、一个「这场不再收指令」 |
| `no-such-spot` | engines/survey.js | EXP-4：这个世界没有声明过这个可勘察点 ⇒ 如实报 no-such-spot（本模块不发明地点，只声明「这个地点上有可勘察的东西」）—— 与 unknown-place 分列：一个是「没声明勘察点」、一个是「地点本身不存在」 |
| `no-such-stage` | engines/contest.js | EXP-5：这个阶段没在这场对抗里声明过 ⇒ 如实报 no-such-stage（先声明后判定 —— 不许「先掷了再说这是什么阶段」） |
| `no-such-vol` | engines/tape-store.js | tapeStore.load/drop：仓库里没有该 id ⇒ 如实拒答（不静默成功、不返回空卷）（v2.148.0 RP2） |
| `no-support` | engines/body-anatomy.js | 无足站不住 ⇒ no-support（腿数为 0 不许登记） |
| `no-tape` | core/rand.js | tapeVol 在本侧无卷（无从调用的在卷、也没有留存卷）时如实拒答（v2.98.0 P2） |
| `no-templates` | engines/rule-pack.js | E7：模板表为空 ⇒ no-templates（不是「跑了 0 条 = 成功」） |
| `no-tension` | engines/arc-phase.js | 弧线：张力算不出 ⇒ ok:false + no-tension（不猜一个段位） |
| `no-terrain` | engines/route-recompute.js | V37 EXV37-14：路径上没有任何可识别地形 ⇒ 代价报 no-terrain |
| `no-text` | engines/character-drive.js, engines/rx-beat-density.js, engines/rx-chapter-beat.js, engines/rx-emotion-arc.js, engines/rx-foreshadow-debt.js, engines/rx-hook-load.js, engines/rx-info-density.js, engines/rx-paragraph-flow.js, engines/rx-promise-ledger.js, engines/rx-prose-voice.js, engines/rx-scene-cut.js, engines/rx-setup-payoff.js, engines/rx-stakes-ledger.js, engines/rx-tension-curve.js, engines/rx-transition-quality.js, engines/rx-translationese.js | 底线判据：文本为空 ⇒ no-text（空文本永不命中） |
| `no-to` | engines/reader-confusion.js | reader-confusion.switchTo：to（本轮在场视角）为空 ⇒ no-to（没有去向的「切换」不是事件，是噪声） |
| `no-trace` | engines/causal.js | traceGraph 查无此事实如实拒答（v2.147.0 W1） |
| `no-turn` | engines/intervention-meter.js | V37 EXV37-18：没给轮次就登记指令 ⇒ 报 no-turn（分母挂不上轮次就不记） |
| `no-unit-enabled` | engines/rx-craft-brief.js | 18 台一齐缺场 ⇒ 总台如实自报（而不是输出一个空注入块冒充“干净”） |
| `no-usable-keys` | engines/rule-pack.js | E7：导入的键在本侧一个都不认识 ⇒ 不写任何东西并如实点名 |
| `no-view` | engines/shadow.js | shadow.stanceOf：认知不对称 ⇒ 客观行为在案而此人没有看法（B4） |
| `no-window` | engines/thread-churn.js | V40 EXV40-06：线变更不给 round/since ⇒ no-window（不拿「最近改的」冒充「本轮动的」） |
| `noesis-missing` | engines/intel.js | EXV7-3 情报网：noesis 缺席时边界面如实报 noesis-missing —— 「没法判边界」绝不可回落成「没有泄露」 |
| `noesis-threw` | engines/evidence-board.js | N4：玩家图谱问知情面时抛错 ⇒ 行上如实记 noesis-threw（「问不出来」与「不知道」必须分得开） |
| `non-evict-site` | core/evict.js | core/evict 双表漂移：站点已在 NON_EVICT 声明「不走 evict」，写入清单又真的把它交来；这时应如实回报跳过（而不是报 unknown-site —— 那个码的意思是「参数错了 / 漏登记」，不是「表与调用点漂移」）。 |
| `non-finite` | core/input-guard.js | 输入边界：NaN/±Infinity 不得被升格成字面量（v2.84.0 新增） |
| `non-monotonic` | engines/storage-forecast.js | storageForecast.sample：本轮次不大于已入环的末次轮 ⇒ 拒收（序列无序即趋势无意义）（RP5） |
| `none-credible` | engines/memory-conflict.js | V39 EXV39-06：两份都只剩标点 ⇒ none-credible（不假装有赢家） |
| `none-developing` | engines/scene-intent.js | 本幕：伏笔表在、但没有 developing 的一条 ⇒ 点名（不当成“有回收”） |
| `noop` | engines/map-editor.js | 地图编辑：位移为零（那不算一次编辑） |
| `not-a-function` | core/fault-context.js, core/sandbox.js | faultContext.wrap：第二参数不是函数 ⇒ 如实拒收（不是「没抛所以成功」，v2.110.0） |
| `not-a-number` | engines/kaleidoscope.js | 非数值参与算术 / map 输入非数 |
| `not-a-party` | engines/appointment.js, engines/mend.js, engines/shadow.js | shadow.recordExperience：写了不在场的当事人 ⇒ 拒收（认知不能凭空产生）（B4） |
| `not-a-path` | engines/map-editor.js | 地图编辑：对 POI 拖顶点 |
| `not-a-string` | core/input-guard.js | 输入边界：对象/数组/函数不得被隐式字符串化（v2.84.0 新增） |
| `not-accepted` | engines/mend.js | mend.step：道歉对方没接受 ⇒ 这一步不算做过（拓展②） |
| `not-active` | engines/act.js, engines/aftermath.js, engines/commission.js, engines/events.js, engines/operations.js | events.cancel/replace 打在终态行上（已结束的排期不可再动） |
| `not-advancing` | engines/stage.js | stage.mark：增量为零或负数 ⇒ 成就不是可以往回拧的旋钮（拓展⑦） |
| `not-assignable` | engines/map-editor.js | 地图编辑：给主区本身重算归属 |
| `not-authorized` | engines/inst.js, engines/operations.js, engines/session.js | inst.decide：批准人不在 approve 名册上 ⇒ 批准不是「谁点一下都行」（拓展④） |
| `not-bound` | actors/registry.js | registry.bindAlias：规范名不在册（给不存在的人登记历史名 = 凭空造一个身份，v2.97.0 O9） |
| `not-claimed` | engines/events.js | events.complete 对未认领的行回报（没认领不许宣称做完） |
| `not-comparable` | engines/branch-tree.js, engines/world-lab.js | branchTree.replay：该分叉点没有可回放的预览 ⇒ 如实报不可比（不拿旧结论冒充可以回放）（RX6） |
| `not-done` | engines/production.js | EXP-3：工期没走完就交不出货 ⇒ 如实报 not-done（验收原文点名的「两日生产订单首日不出货」） |
| `not-due` | engines/checkpoints.js, engines/collab.js, engines/liaison.js, engines/rule-pack.js | N6：未到期 ⇒ not-due（如实记、不执行——与 already-ran 分列） |
| `not-empty` | engines/world-blueprint.js, engines/world-seed.js | worldSeed.initPreview：目标世界非空（带 what 清单）⇒ 拒收 not-empty —— 种子初始化只作用于空新局，不覆盖既有存档 |
| `not-entitled` | engines/opportunity.js | opportunity.respond：世界侧记了涉及谁 ⇒ 之外的人不受理（B6） |
| `not-equipped` | engines/gear.js | EXP-2：这一件没装在任何槽上 ⇒ 如实报 not-equipped（与「槽被占了」分列） |
| `not-equivalent` | engines/plan-audit.js | A2：小改引入了新的人 / 新地点 / 灾变口吻 ⇒ not-equivalent 并逐类报出命中项 |
| `not-failed` | index.js | Q1:loadRetry 收到**不在失败表里**的 rel ⇒ 如实说 not-failed(不替用户「清一下表」、不把一次白点记成一次修复) |
| `not-found` | core/plugin.js, core/settings-bus.js, core/store.js, engines/aftermath.js, engines/beat-mask.js, engines/binding.js, engines/branch-tree.js, engines/chatcache.js, engines/chronicle-view.js, engines/commission.js, engines/covert-espionage.js, engines/epidemic-contagion.js, engines/gen-gate.js, engines/investigation.js, engines/map-editor.js, engines/meme-contagion.js, engines/memory-relay.js, engines/memory-wear.js, engines/motif.js, engines/operations.js, engines/parallel-world.js, engines/pending-center.js, engines/polish.js, engines/power-anchor.js, engines/preset-world.js, engines/purify-scope.js, engines/pursuit-chain.js, engines/request-viewer.js, engines/rule-pack.js, engines/setup-commit.js, engines/stale-guard.js, engines/story-choice.js, engines/story-tone.js, engines/storyclock.js, engines/surgical-triage.js, engines/userlock.js, engines/world-graph.js, engines/world-health.js, engines/world-snapshot.js, render/purifier.js | V37 B4：操作一个不存在的念头 id ⇒ 拒收 not-found |
| `not-happened` | engines/address-form.js, engines/aging.js, engines/credit-ledger.js, engines/epistemic-view.js, engines/etiquette.js, engines/exit-rite.js, engines/habit-tell.js, engines/identity-ledger.js, engines/interrupt-cost.js, engines/loose-ends.js, engines/posthumous.js, engines/whisper-backchannel.js, engines/world-bounds.js, engines/world-brief.js | V28 EXV28-36：还没发生的事不许写进年表 ⇒ not-happened |
| `not-heir` | engines/inheritance-event.js | V37 B3：名单外的人来认领 ⇒ 拒收 not-heir |
| `not-holder` | engines/gear.js, engines/noesis.js | noesis.knows：事实已登记，但此人不在任一知情面 ⇒ 答 false 并把否决源逐条带出（不取平均不投票：不知是不可逆的，六源里一源铁证就足够） |
| `not-in-office` | engines/noesis.js | noesis.duty：此人不在该组织任任何职位 ⇒ 答 inOffice:false + not-in-office（**不回落成「在岗」**，也不与「在职但不在岗」合并） |
| `not-in-table` | core/permissions.js | permissions.adopt：人不在权限表 ⇒ adopted:false 且一位不授（不越权登记）（X6） |
| `not-injected` | engines/offline-return.js | offlineReturn.consume：这一轮真落地的源里没有本模块那一源 ⇒ 拒收 not-injected 且**不记消费**（宁可多注入一次，也不把没发生的事记成发生） |
| `not-kept` | engines/mend.js | mend.step：守约要有实际守约的证据，说了不算（拓展②） |
| `not-loaded` | engines/narrow-consumers.js | V27 OPV27-5：清单里那台模块根本没装载 ⇒ not-loaded（不把它算成「有账未长」） |
| `not-met` | engines/campaign.js | campaign.advance：判据读到了但还没达成（天数不足） |
| `not-needed` | engines/org.js | org.deliverToProject：只收清单上有的东西（把无关物资倒进来算进度 = 进度可伪造）（B5） |
| `not-negative` | engines/insolvency.js | V37 B3：净资产为正却要清算 ⇒ 拒收 not-negative（清算不是随手可用的武器） |
| `not-object` | core/evict.js, core/settings-bus.js, actors/registry.js, render/purifier.js | setProfileSafe/setPersonaDice 传非对象 |
| `not-on-agenda` | engines/public-agenda.js | 未排期不可议决 |
| `not-on-chain` | engines/noesis.js | noesis.fidelity：此人**不在该事实的传播链上**（没接到过）⇒ 如实报 not-on-chain（问不出来不等于问出来是原版：他压根没听过这件事，谈不上「他手里是哪一版」） |
| `not-on-roster` | engines/collab.js, engines/org.js | org.oweTo：不在名册上的人不能欠势力的账（B5） |
| `not-planned` | engines/act.js, engines/service-network.js | act.admit：已开工的行动不得二次准入（两态不可分）（B1） |
| `not-queued` | engines/one-shot-mod.js | oneShotMod：消费一条队列里没有的 id ⇒ not-queued（幂等，不报成消费了） |
| `not-ready` | engines/pursuit-chain.js | V37 B3：线索总量不到 NET_AT 就要收网 ⇒ 拒收 not-ready 并报 total/need |
| `not-received` | engines/letter-post.js | V28 EXV28-32：没收到就回信 ⇒ not-received（不凭空回） |
| `not-recording` | core/rand.js | 无在卷时收卷被如实拒收（不伪造一卷空磁带） |
| `not-registered` | engines/consequence-interest.js, engines/noesis.js, engines/plan.js, ui/ui-host.js | V39 EXV39-18：后果的息对未登记的发生 ⇒ not-registered |
| `not-replaying` | core/rand.js | 未在回放时退出被如实拒收（不谎报「刚结束了一次回放」） |
| `not-running` | engines/act.js, engines/plan.js | act.abort：只有 running 的行能被中止（否则「已结束」与「还能中止」两态不可分）（B1） |
| `not-seated` | engines/observation-projection.js | observationProjection：投影里没有这个人 ⇒ not-seated（不外借别人的座） |
| `not-secure-context` | engines/api-vault.js | api-vault：非安全上下文时拒绝预热并明说原因（不是静默空结果） |
| `not-tracked` | engines/anonymous-mass.js, engines/coincidence-budget.js, engines/crowd-contagion.js, engines/flashbulb-lock.js, engines/idle-fill.js, engines/mass-memory.js, engines/memory-conflict.js, engines/memory-entropy.js, engines/nostalgia-bias.js, engines/record-decay.js, engines/rumor-weather.js, engines/stranger-face.js, engines/testimony-drift.js, engines/time-density.js, engines/witness-pool.js, engines/world-promise.js | V39 EXV39-01：memory-entropy.refresh 对未登记的 id ⇒ not-tracked（不假装刷新成功） |
| `nothing-recorded` | engines/org.js | org.projectView：两样都没记 ⇒ 未知档，**不给词**（B5） |
| `nothing-scored` | engines/identity-match.js | identityMatch：候选都缺 who 或分 ⇒ nothing-scored |
| `nothing-to-accept` | engines/shadow.js | shadow.acceptRemedy：没有待接受的补救 ⇒ 不假装收到道歉（B4） |
| `nothing-to-choose` | engines/plan.js | plan.candidates：已无待选步（全 done）⇒ 没得改选（拓展①） |
| `nothing-to-continue` | engines/player-archive.js | V9 real owner rejection: nothing-to-continue |
| `nothing-to-correct` | engines/intel.js | intel.correct：辟谣只对收到过该说法的人生效（B3） |
| `nothing-to-do` | engines/trust-repair.js | 没有待修的恩怨 ⇒ 如实报无事可做（不空写一次存档，也不谎报修好了） |
| `nothing-to-export` | engines/world-bridge.js | worldBridge.exportLegends：一条大事都没沾上三类 ⇒ 拒收（「没发生过大事」不是「读不到世界」） |
| `nothing-to-extract` | engines/world-seed.js | worldSeed.extract：势力/关系网/地理/时代四张表全空 ⇒ 拒收（空种子播种出来的是空世界，与「还没开局」不可分） |
| `nothing-to-import` | engines/world-bridge.js | worldBridge.importLegends：整包一条都收不下（档位均不在闭集）⇒ 拒收并如实报剔除数 |
| `nothing-to-verify` | engines/intel.js | intel.verify：从没听说过就报 nothing-to-verify，不做「核实」旁路（B3） |
| `occupied` | engines/inst.js | inst.assign：职位已有人占着 ⇒ 换人必须显式 replace（拓展④） |
| `off-duty` | engines/noesis.js | noesis.duty：此人在职但此刻被日程占住 ⇒ 答 onDuty:false + off-duty（「在职但不在岗」与「压根不在职」是两回事：一个改日程，一个走任职流程） |
| `ok-empty` | engines/world-brief.js | V28 EXV28-35：0 条新增的回执码 ok-empty —— 安静是合法结果，不是错误 |
| `omniscient` | engines/perspective-lock.js | perspective.allows：全知档下任何笔都放行 ⇒ reason:omniscient（正常归因，不是拒收码；作者视角是唯一的例外） |
| `on-duty` | engines/noesis.js | noesis.duty：在职且此刻无日程占住 ⇒ 答 onDuty:true + on-duty（**正常归因，不是拒收码**；与 omniscient 同规格：同一词法形状出现，故必须有归属） |
| `one-sided` | engines/collab.js | collab.noteConflict：只有一侧改动 ⇒ one-sided（**单边改动不是冲突**：把它记成冲突会让复盘时到处是「谁跟谁冲突了」的假案，v2.112.0 plan-2 #38） |
| `oneShotMod-unavailable` | engines/action-desk-routes.js | action-desk 路由「oneShot.dose」在 owner oneShotMod 缺席时如实归因 oneShotMod-unavailable |
| `ops-full` | engines/phone-bridge.js | phoneBridge.noteAction：台账满 ⇒ 拒收而非静默挤掉（挤掉一笔 = 让「这条链的因」事后消失，v2.97.0 X5） |
| `order-closed` | engines/production.js | EXP-3：这张单已经收口（已交付）⇒ 如实报 order-closed（不再动它）—— 与「还没完工」分列 |
| `order-delivered` | engines/production.js | EXP-3：已经交过一次货 ⇒ 如实报 order-delivered（完工后**只入库一次**，不重复入库）—— 与 not-done 分列：一个太早、一个重复 |
| `orders-full` | engines/economy.js | economy.buy：成交流水达上限 ⇒ 拒收，不静默丢单（拓展③） |
| `org-missing` | engines/act.js, engines/plan.js | act.admit：要过资源闸却没有真源（org 缺席）⇒ 不猜库存（B1） |
| `orgs-full` | engines/inst.js | inst.charter：在册组织数达上限 ⇒ 不静默丢弃（拓展④） |
| `orphaned-epoch` | core/store.js | store.batch：批横跨聊天纪元（批进行中 init/切聊天）⇒ 该批退出不落盘、且其候选从内存一并丢弃（声明的「已丢弃」必须同时对存储与内存成立，v2.113.0 A1） |
| `out-of-lens` | engines/perspective-lock.js | perspective.allows：此人不在本视角里（第一/有限档）⇒ out-of-lens + pov 名单（补共视角，或换一个场景视角） |
| `out-of-order` | engines/beat-ledger.js, engines/session.js | session.post：楼号跳了 ⇒ 顺序是世界的一部分，不按你说的号补（拓展⑥） |
| `out-of-range` | engines/beat.js, engines/canon.js, engines/noesis.js | canon.locate：坐标语法对但号越界 ⇒ 照实说「不成立」而**不夹到边界**（幕号是标出来的，v2.99.0） |
| `over-capacity` | engines/body-anatomy.js, engines/time-density.js | V39 EXV39-15：时间密度超装 ⇒ over-capacity（葬礼 60 分钟装不下 1 件事） |
| `over-filled` | engines/idle-fill.js | V39 EXV39-17：空档填充超过过量上限 ⇒ over-filled（否则写成流水账） |
| `over-quota` | engines/salt-franchise.js | V27 EXV27-3：支盐超出引额 ⇒ over-quota（超出那部分就是私盐，不静默截断） |
| `overflow` | engines/kaleidoscope.js | formula 结果溢出（本版修复后新可达） |
| `overturned` | engines/hearsay-ledger.js | V28 EXV28-11：一条反证就能推翻整块拼图并留痕 ⇒ overturned |
| `owner-absent` | engines/assemble-write.js, engines/hearsay-trace.js, engines/pace-write.js, engines/probe-write.js, engines/transplant-write.js | V40 EXV40-16：写口未装载 ⇒ owner-absent（不是「结算失败」） |
| `owner-missing` | engines/storyline-advance.js | V9 real owner rejection: owner-missing |
| `owner-rejected` | engines/pace-write.js, engines/transplant-write.js | V38 EXV38-15：story-tone 拒收这一拨 ⇒ pace-write 原样透传 owner-rejected（不吞成成功） |
| `owner-threw` | engines/act-preflight.js, engines/assemble-write.js, engines/cost-preview.js, engines/hearsay-trace.js, engines/pace-write.js, engines/probe-write.js | V38 B2：owner 抛错 ⇒ 如实回 owner-threw（不许吞成 unheard） |
| `pack-too-big` | engines/world-seed.js | worldSeed.transferPack：库里那枚种子任一面超限 ⇒ 拒收 pack-too-big —— 门防的是「库里的种子被改大 / 未来格式」，不是活世界（活世界在提取侧已被截断） |
| `pages-full` | ui/render-perf.js | renderPerf.observe：已观测页数达 CAP_PAGES 上限且是新页 ⇒ 拒收（RP4） |
| `parent-cycle` | engines/world.js | 补全归属会让父子互相归属 ⇒ 拒收（v2.85.0 B2） |
| `parent-locked` | engines/world.js | 已有归属不得被冲突改写（v2.85.0 B2：无→有是补全、x→y 才是改写） |
| `pass` | engines/world.js | world.effectiveBlockOf：三层都放行时的正名（不是「没有理由」，是「可以过」）（B2） |
| `path-missing` | engines/coop.js | coop.coopSetPath：路径末段那一格不存在 ⇒ 不凭空补一格出来（不代造中间层）（拓展⑨） |
| `pathEcho-unavailable` | engines/action-desk-routes.js | action-desk 路由「pathEcho.record」在 owner pathEcho 缺席时如实归因 pathEcho-unavailable |
| `patient-capacity` | engines/surgical-triage.js | 病人数量闸：maxPatients 读进外科收治与毒理建病历两条路 ⇒ 超限报 patient-capacity，同 id 可更新 |
| `penalties-full` | engines/ruling.js | EXP-6：处罚行到上限 ⇒ 如实报 penalties-full（不静默挤掉已执行的处罚） |
| `pending` | engines/pursuit-chain.js | V37 B3：收网两段之间链上留的是 warrant.reason = pending（读口看得见，不是「已记上」） |
| `pending-mismatch` | engines/world-blueprint.js, engines/world-seed.js | worldSeed.initConfirm：预览票据已不在册（过期 / 被挤出 / 已被消费）⇒ 拒收 pending-mismatch 并给出「重新预览」提示 —— 它与 no-preview（从没预览过）绝不可同形：前者要重预览，后者要补预览 |
| `per-choice-cap` | engines/consequence-schedule.js | V28 EXV28-19：一次选择挂的后果到上限 ⇒ per-choice-cap（不让一个选择淹掉正文） |
| `permission-denied` | core/permissions.js, core/store.js | OPV28-28：删档没二次确认 ⇒ permission-denied（确认后再来） |
| `persona-drift-detected` | engines/persona-anchor.js | PA：正文里出现禁忌特征且无重大事件 ⇒ persona-drift-detected（点出命中的禁忌） |
| `personaAnchor-unavailable` | engines/action-desk-routes.js | action-desk 路由「persona.registerAnchor」在 owner personaAnchor 缺席时如实归因 personaAnchor-unavailable |
| `pick-failed` | engines/weighted-draw.js | weightedDraw：权重全为正但抽出的下标出界 ⇒ pick-failed |
| `pinned` | engines/thread-anchor.js | V40 EXV40-11：第一次钉出处 ⇒ pinned |
| `place-missing` | engines/far-account.js | V28 EXV28-26：这个世界里没有这个地点 ⇒ place-missing（要记野地得显式 force） |
| `places-full` | engines/region.js | region.register：远方地区数已达上限 ⇒ 不许静默丢弃（拓展⑥） |
| `plain` | engines/success-grade.js | successGrade：总开关关着时只给通过/失败，reason 记 plain |
| `plan-cap` | engines/campaign.js | campaign.planSave：自定义计划数已达 planCap（不是静默丢弃最旧那条） |
| `plans-full` | engines/plan.js | plan.expand：在册计划数已达上限 ⇒ 不静默丢弃（拓展①） |
| `planted` | engines/misbelief.js | V28 EXV28-08：误导交给 rumor 的传播链 ⇒ planted（传播由 rumor 拥有，本模块不改它） |
| `player-view` | engines/perspective-lock.js | perspective.outletAllowed：玩家视角下出口拦下（ok:true / allowed:false，不是异常） |
| `plugin-blocked` | core/plugin.js | plugin.register 的 beforeSave 钩子返回 ok:false ⇒ save 前拦下（plugin-blocked）；「钩子说不行」与「钩子没说话」必须分开（v2.114.0） |
| `pre-violation` | render/inject.js, render/purifier.js, render/theater.js | 渲染层防御式边界：公开入口的参数类型错 ⇒ 明确归因（与「合法但空」的 missing-find/no-id/empty-text 分开，v2.108.0） |
| `premature` | engines/consequence-schedule.js, engines/noesis.js | noesis.knows：这件事的成立时刻在决策时间之后 ⇒ 答 false + premature（「时辰未到」与「此人在界外」是两回事：一个要等，一个要拦） |
| `preset-world-absent` | engines/rule-pack.js | Y8：组合口取不到预设世界草稿面 ⇒ 如实拒一半（本模块不自己读一遍世界 —— 那是第二份真源） |
| `preview-throw` | engines/branch-tree.js, engines/story-choice.js, ui/panel.js | panel：配方预览抛错 ⇒ 回执如实报 preview-throw（B6） |
| `price-out-of-band` | engines/economy.js | economy.price：报价越出定价带宽 ⇒ 拒收并带出上下界（拓展③） |
| `probe-changed` | engines/model-fingerprint.js | 问法版本变了 ⇒ 旧参考一律 unknown（不拿旧参考判新问法） |
| `probed` | engines/probe-write.js | V38 B2：打探成功 —— 把对方那一版原样转成自己的版本（来源记成他） |
| `produce-failed` | engines/perf-trace.js | perfTrace.ensure：produce 抛错 ⇒ ok:false 且**不写缓存**（旧值不许连坐，v2.102.0） |
| `project-closed` | engines/coop.js, engines/org.js | org.deliverToProject：已结项不得再收货（B5） |
| `project-throw` | ui/panel.js | panel：项目读数抛错 ⇒ 回执如实报 project-throw（B5） |
| `projection-failed` | engines/player-archive.js | EXV8-6 作者私密归档：任一投影源抛错 ⇒ projection-failed 并点名坏掉的源（不许写进一份「缺了一路」的包冒充完整快照） |
| `proposals-full` | engines/coop.js | coop.propose：待裁队列已满 ⇒ 不静默丢弃旧提议（先裁完）（拓展⑨） |
| `purpose-changed` | engines/beat-report.js | A1：调整档把这一拍的目的换掉了 ⇒ 拒收（那是换了一拍，必须走 reject） |
| `queue-full` | engines/defer-token.js | deferToken：串行队列深度已满 ⇒ queue-full（resolve 拒收，不 reject） |
| `quiet` | engines/day-route.js | EXV6-2：有人但三段都无依据 ⇒ quiet（「读不到」不是「他们没有安排」） |
| `quiet-blocked` | engines/events.js | R333 静默轮：静默期内（until 9 > round 5）认领新事件 ⇒ 拒收 quiet-blocked（拒收即零变化） |
| `quiet-period` | engines/gen-gate.js | B1：刚换章先把主线立住 ⇒ 新章静默期未过时拒插支线 |
| `rand-absent` | engines/causal.js | 随机源缺席时如实拒收（不静默降级成「录了一卷空的」） |
| `range-off` | engines/noesis.js | noesis.perceive：感知半径开关关闭 ⇒ 如实报 range:unknown + range-off，不把它读成「可达」（「没开这条闸」与「人真不可达」是两回事） |
| `read` | engines/payoff-deadline.js | V37 EXV37-16：超期清单读成功时如实报 read（空清单也是读过了，不是没读） |
| `read-threw` | engines/narrow-consumers.js | V27 OPV27-5：读口自己抛错 ⇒ read-threw 并带错误摘要（不吞成「无数据」） |
| `reader-tier` | render/inject.js | 送达记录：显式应用读者分档后，本轮内部源被缩短或省略，不是拒收。 |
| `reason-table-absent` | engines/thread-sprout.js | V40 EXV40-09：码表读口不在 ⇒ reason-table-absent（拒收必须有可信码表） |
| `reasoning-only` | engines/reasoning.js, engines/word-budget.js | N11:reasoning.checkBody 正文全是思考段 ⇒ reasoning-only(与 empty-text 分列) |
| `record-failed` | core/audit-log.js, engines/request-attrib.js | auditLog.record：连「取属性即抛」的敌意 opts 都吞成归因 ⇒ 从不抛、不改产品行为（v2.111.0 plan-2 #67） |
| `recorded` | engines/org.js | org.projectView：至少一项记了刻数 ⇒ 精确档读数（B5） |
| `recording` | core/rand.js | 录制中拒绝进入回放（否则这一次推进既录又放、两边都不是） |
| `recovered` | engines/thread-sprout.js | V28 EXV28-15：拾回只拿到后果，且明说不能回到那个岔口 ⇒ recovered |
| `redesign-exhausted` | engines/beat-report.js | A1：同一章改篇章已到上限 ⇒ 如实拒收「再去改」，但这次计数照落（拒的是改篇章，不是「不严重」） |
| `redo-empty` | engines/map-editor.js | 地图编辑：没有可重做的编辑 |
| `refund-failed` | engines/commission.js | U2：取消失败（托管退不回来）⇒ refund-failed —— 合约状态不因本笔改变（v2.194.0 批次②：此前异常被静默吞掉，合约照样记 cancelled） |
| `registered` | engines/body-anatomy.js | 人体契约：首次登记一具身体 ⇒ registered（真落账，不是只过校验） |
| `rehearsal-absent` | engines/branch-tree.js, engines/story-choice.js, engines/world-lab.js | branchTree.fork：预演层缺席时如实标 rehearsal-absent（不假装预演过）（RX6） |
| `rehearsal-unavailable` | engines/action-desk-routes.js | action-desk 路由「rehearsal.preview」在 owner rehearsal 缺席时如实归因 rehearsal-unavailable |
| `relation-absent` | engines/liaison.js | liaison.applyRelation：关系面缺席 ⇒ 如实回报，不假装给过一步（拓展⑧） |
| `relation-not-authorized` | engines/mend.js | mend.close：结案要改关系必须显式授权，不代改（拓展②） |
| `relation-off` | engines/liaison.js | liaison.settleDeal：关系后果默认关 ⇒ 界面动作不无条件造成关系变化（B8 原文点名） |
| `relation-threw` | engines/liaison.js, engines/mend.js | liaison.applyRelation：关系面抛错 ⇒ 不吞掉，如实记为 relation-threw（拓展⑧） |
| `relay-absent` | engines/summarizer-adapter.js | 摘要适配：relay 缺席拒收 |
| `relay-threw` | engines/summarizer-adapter.js | 摘要适配：compose 抛错如实归因 |
| `rename-unsupported` | engines/world-snapshot.js | Q2:人物记录 id 与自身键不一致 ⇒ 改名导入如实拒收(不搬矛盾进新世界) |
| `render-not-string` | ui/ui-host.js | A① uiHost：组件 render 返回非字符串 ⇒ render-not-string 并带出类型（不静默拼 undefined） |
| `render-threw` | ui/ui-host.js | A① uiHost：组件 render 抛错 ⇒ render-threw 并带出原因（不吞成空串） |
| `replay` | engines/credit-ledger.js | creditLedger：同 key 重放 ⇒ replay 且带首次回执，不重复记账 |
| `replied` | engines/letter-post.js | V28 EXV28-32：收到之后能回 ⇒ replied |
| `requisitioned` | engines/assemble-write.js | V38 B3：征用转发 envCapacity.withdraw 并回 requisitioned |
| `restore-failed` | core/audit-log.js | auditLog.restore：getItem 抛错 ⇒ 吞成 restore-failed（与 bad-format 分开：前者是「没读到」，后者是「读到了但不认识」，v2.112.0） |
| `resume-write-failed` | core/commit.js | Q3:中断落盘时 store.transact 返回**未提交**(ok!==true)⇒ resume-write-failed —— 「事务没成」与「事务成了」在读数上必须分得开 |
| `resume-write-threw` | core/commit.js | Q3:中断落盘时 store.transact **抛错** ⇒ 吞成 resume-write-threw 并如实降级(不假装台账记上了,也不让异常穿出去把链的调用方搞挂) |
| `reuse` | engines/perf-trace.js | perfTrace.ensure：命中路径的正常归因（与 stale/forced 并列答「为什么是它」，v2.102.0） |
| `revoked` | engines/consequence-schedule.js, engines/flashbulb-lock.js, engines/session.js | session：座已卸但票还在手里 ⇒ 不再认这份票（不删历史，只是不再当他在座）（拓展⑥） |
| `rewind-denied` | engines/reading-bookmark.js | 书签：同族回退不得静默覆盖 |
| `road` | engines/far-account.js | V28 EXV28-27：两地之间记过一条路 ⇒ road（直达，一跳） |
| `road-closed` | engines/world.js | world.transit：到不了要答得出是**哪一层**断的——路段被封不是「路不存在」（B2） |
| `road-crowded` | engines/world.js | 路段容量满 ⇒ 拒收且不落盘（v2.85.0 B2：走得通 ≠ 现在走得动） |
| `roads-absent` | engines/route-recompute.js | V37 EXV37-14：atlas 与地图文档都没有路网端点 ⇒ 报 roads-absent（不编路） |
| `role-taken` | engines/session.js | session.join：这个角色已有人在座 ⇒ 不悄悄顶掉他（要顶得显式 takeover）（拓展⑥） |
| `root-differs` | engines/theme-cycle-dedupe.js | R366 跨周期去重：root 不同 ⇒ new / reason:root-differs |
| `round-absent` | engines/thread-inject-budget.js | V40 EXV40-15：线冷却不给 round ⇒ round-absent（不拿「哪轮都没动」冒充「该冷了」） |
| `round-not-recorded` | render/inject.js | 轮次坐标不符时照实拒答（不拿上一轮的当这一轮，v2.90.0 O3） |
| `round-rewound` | engines/world-changes.js | V9 real owner rejection: round-rewound |
| `route-blocked` | engines/economy.js, engines/freight.js, engines/region.js, engines/rumor.js, engines/supply-chain.js | region.deliver：路断了消息过不来 ⇒ 原地等，不许落地、也不许丢掉（拓展⑥） |
| `routes-full` | engines/economy.js | economy.route：在册商路数达上限 ⇒ 不静默丢弃（拓展③） |
| `rows-full` | engines/enigma.js, engines/hazard.js, engines/karma.js, engines/lifeline.js, engines/marginal.js, engines/mend.js, engines/motif.js, engines/perspective-lock.js, engines/power-anchor.js, engines/preset-world.js, engines/tolerance.js, engines/training.js | EXP-1：进度面到上限 ⇒ 如实报 rows-full（不静默挤掉别人的进度行） |
| `rulings-full` | engines/ruling.js | EXP-6：裁决行到上限 ⇒ 如实报 rulings-full（不静默覆盖历次裁决） |
| `rumor-absent` | engines/farfield.js, engines/world-bridge.js | farfield.relayToRumor：已有听闻但 rumor 消费者缺席时明确拒绝（v2.151.0 RX3） |
| `rumor-missing` | engines/misbelief.js | V28 EXV28-08：传播口不在（拿不到链）⇒ rumor-missing（不假装已经传开） |
| `rumor-threw` | engines/evidence-board.js | N4：撤回转述链时 rumor 面抛错 ⇒ 记 rumor-threw（层/完整位读不出来也不静默当没撤） |
| `same-cell` | engines/interest-face.js | interestFace：同格内移动 ⇒ same-cell 且不重算覆盖集合 |
| `same-epoch` | engines/era-shift.js | V37 EXV37-13：同纪元重复切换拒收（时间轴不许刷假标记） |
| `same-event` | engines/event-collision.js | V37 EXV37-15：同一件事跟自己裁 ⇒ same-event（不许自己挤自己） |
| `same-line` | engines/thread-merge-guard.js | V40 EXV40-10：与自身合并没有意义 ⇒ same-line |
| `same-place` | engines/far-account.js | V28 EXV28-27：问的两头是同一个地方 ⇒ same-place（不必绕路） |
| `same-root` | engines/theme-cycle-dedupe.js | R366 跨周期去重：同 root 同 need ⇒ dup / reason:same-root |
| `same-round` | engines/resistance-lease.js | R366 阻力租约：同一 seq 二次 tick ⇒ 幂等 / reason:same-round |
| `same-sign` | engines/stall.js | stall：招牌没变 ⇒ same-sign（不白改一次台账） |
| `same-visit` | engines/social-encounter.js | 同次到访不产生重复相遇 |
| `sanctuary-capacity` | engines/sanctuary-scramble.js | 庇护所数量闸：maxSanctuaries 读进 scramble ⇒ 批量与单发两条路的超限都报 sanctuary-capacity |
| `sandbox-failed` | engines/rehearsal.js, engines/world-lab.js | rehearsal.run：隔离快照建不起来 ⇒ 不拿真世界试演（宁可拒收）（B7） |
| `sandbox-throw` | core/sandbox.js | sandbox.run：脚本自己抛错 ⇒ 吞成 sandbox-throw（沙箱口不许把调用方搞挂；与「Access denied」分列——前者是脚本坏了，后者是边界挡下了，v2.114.0） |
| `sandbox-timeout` | core/sandbox.js | sandbox.run：同步体跑过 timeoutMs ⇒ sandbox-timeout（超时是读数不是崩：仍把已完成的返回值带出供调用方判，v2.114.0） |
| `save-failed` | core/rx-kit.js, engines/arc-phase.js, engines/attire-state.js, engines/branch-continuity.js, engines/character-drive.js, engines/director-plan-log.js, engines/director-redline.js, engines/director-review.js, engines/director.js, engines/fact-continuity.js, engines/gen-timing.js, engines/inject-tier.js, engines/jargon-debt.js, engines/mood-glide.js, engines/one-shot-mod.js, engines/output-guard.js, engines/pacing-fatigue.js, engines/reader-attention.js, engines/reader-confusion.js, engines/reader-inject-tier.js, engines/reader-load.js, engines/reader-memory.js, engines/reading-bookmark.js, engines/recall-cue.js, engines/reward-lag.js, engines/rx-craft-brief.js, engines/scene-intent.js, engines/summarizer-adapter.js, engines/thread-visibility.js | oneShotMod：总线写盘抛错 ⇒ save-failed 并带出原文（不吞成「成功」） |
| `save-threw` | engines/capability-tier.js, engines/epistemic-mask.js, engines/rule-pack.js, engines/theme.js | E7：设置写路径抛出 ⇒ 如实报 save-threw（不静默当成功） |
| `scene-closed` | engines/contest.js, engines/witness-pool.js | V39 EXV39-09：目击者池收场后仍要加人 ⇒ scene-closed（不许事后改写历史） |
| `scenes-full` | engines/contest.js | EXP-5：场景行到上限 ⇒ 如实报 scenes-full（不静默挤掉已开的场） |
| `schema-ahead` | engines/world-snapshot.js | Y5：快照 schema 高于当前世界 ⇒ schema-ahead（拒收，不拿旧世界硬装新存档） |
| `schema-too-new` | engines/map-editor.js | 地图编辑：更高 schema 一律不接 |
| `scope` | engines/floor-settle.js | floorSettle.onFloorEvent：中间楼被删（非末楼）⇒ 只出范围，不擅自回退（口径 ④） |
| `scout-closed` | engines/survey.js | EXP-4：这张勘察单已经收口（已抵达 / 已中止）⇒ 如实报 scout-closed（不再动它）—— 与 unknown-scout 分列：一个「没这张单」、一个「这张单不再收指令」 |
| `seats-full` | engines/session.js | session：座位已满 ⇒ 不挤掉先到的人（先有人卸座再进）（拓展⑥） |
| `sediment-absent` | engines/farfield.js | farfield.settlePulse：明确挂号的沉积消费者缺席时如实拒绝（v2.151.0 RX3） |
| `seed-missing` | engines/thread-sprout.js | V28 EXV28-12：接/丢/合一条不存在的线 ⇒ seed-missing |
| `seed-threw` | engines/playable-blueprint.js | OPV7-6：安装器里的播种被抛异常兜住 ⇒ seeded.reason = seed-threw，且安装本体仍 ok:true（「装好了」不因播种失败变假） |
| `seed-throw` | ui/panel.js | panel：取场景抛错 ⇒ 回执如实报 seed-throw（不吞成「未生效」）（B6） |
| `self-approve` | engines/coop.js | coop.confirm：权威世界维护者不得是提议人自己（allowSelfApprove 可显式打开）（拓展⑨） |
| `self-cause` | engines/intel.js | addLink cause === effect |
| `self-origin` | engines/world-bridge.js | worldBridge.importLegends：本世界自己的包回灌 ⇒ 硬拒收（「拒收」退化成「导入 0 条」，就与「别处刚好传了空的」长得一样） |
| `self-parent` | engines/world.js | 地点不得以自己为父级（v2.85.0 B2） |
| `sent` | engines/appointment.js, engines/letter-post.js | V28 EXV28-32：发信只写「在途」并给出到达轮次 ⇒ sent |
| `session-already-open` | engines/bargain-session.js | V37 B3：同一物同一卖主已有议价开着 ⇒ 拒收 session-already-open（与 hazard 成功面的 already-open 分名，v2.652.0 拆名） |
| `settings-bus-absent` | core/rx-kit.js, engines/anonymous-mass.js, engines/arc-guide-bridge.js, engines/arc-phase.js, engines/branch-continuity.js, engines/character-drive.js, engines/coincidence-budget.js, engines/consequence-interest.js, engines/crowd-contagion.js, engines/director-plan-log.js, engines/director-redline.js, engines/director-review.js, engines/director.js, engines/fact-continuity.js, engines/flashbulb-lock.js, engines/idle-fill.js, engines/inject-tier.js, engines/jargon-debt.js, engines/mass-memory.js, engines/memory-conflict.js, engines/memory-entropy.js, engines/nostalgia-bias.js, engines/pacing-fatigue.js, engines/protagonist-gravity.js, engines/reader-attention.js, engines/reader-confusion.js, engines/reader-inject-tier.js, engines/reader-load.js, engines/reader-memory.js, engines/reading-bookmark.js, engines/recall-cue.js, engines/record-decay.js, engines/reward-lag.js, engines/rule-pack.js, engines/rumor-weather.js, engines/rx-craft-brief.js, engines/scene-intent.js, engines/settings-desk.js, engines/stranger-face.js, engines/summarizer-adapter.js, engines/testimony-drift.js, engines/thread-visibility.js, engines/time-density.js, engines/witness-pool.js, engines/world-promise.js | E7：切换包时发现写入口缺席 ⇒ 不逐键半写，先整体拒收 |
| `settle-failed` | core/commit.js, engines/agency.js | commit.settle：事务外补记回执时写盘失败 ⇒ 拒收 settle-failed（如实报「补账没成功」，不粉饰成 ok） |
| `settle-not-here` | engines/liaison.js | liaison.advance：终档不许从推进面走 ⇒ 结算只有一个出口（拓展⑧） |
| `settle-threw` | engines/calendar.js | V43 P0-8：calendar.autoAdvance 已推进世界钟、而 world.advance 抛错 ⇒ travelSettled 落 ok:false + settle-threw（钟不退、结算失败如实落读数） |
| `settled` | engines/consequence-schedule.js | V28 EXV28-21：到点且条件满足、带证据才结算 ⇒ settled |
| `settlement-capacity` | engines/epidemic-contagion.js | 疫区数量闸：maxSettlements 读进 propagateDisease ⇒ 超限报 settlement-capacity，同地可推进 |
| `shape-bad` | engines/anonymous-mass.js, engines/coincidence-budget.js, engines/consequence-interest.js, engines/crowd-contagion.js, engines/flashbulb-lock.js, engines/idle-fill.js, engines/jargon-debt.js, engines/mass-memory.js, engines/memory-conflict.js, engines/memory-entropy.js, engines/nostalgia-bias.js, engines/pacing-fatigue.js, engines/protagonist-gravity.js, engines/reader-confusion.js, engines/reader-inject-tier.js, engines/reader-load.js, engines/reader-memory.js, engines/record-decay.js, engines/reward-lag.js, engines/rumor-weather.js, engines/stranger-face.js, engines/testimony-drift.js, engines/thread-visibility.js, engines/time-density.js, engines/witness-pool.js, engines/world-promise.js | thread-visibility.observe：store 里的 threadVisibility 不是数组（旧档污染或手改）⇒ shape-bad（读不出形状时报形状坏，不当空账继续算） |
| `short-cost` | engines/contest.js | EXP-5：要付的代价手里不够 ⇒ 如实报 short-cost（**先判后扣**：一克都不动，不出现「扣了一半又失败」） |
| `short-fine` | engines/ruling.js | EXP-6：罚款要扣的钱不够 ⇒ 如实报 short-fine（**先判后扣**：一克都不动，不出现「扣了一半又失败」） |
| `short-input` | engines/economy.js, engines/production.js | economy.craft：原料不够 ⇒ 拒收并列明缺哪几样（拓展③） |
| `short-material` | engines/gear.js | EXP-2：修理材料不够 ⇒ 如实报 short-material（不凭空修好）—— 与「没坏」分列：一个要凑料、一个不用修 |
| `short-stock` | engines/economy.js, engines/freight.js | stall：挂量超过手头可售 ⇒ short-stock 并报可售与所要（盐只有 5） |
| `short-supply` | engines/survey.js | EXP-4：要把补给调进勘察单、但这个人手里的量不够 ⇒ 如实报 short-supply（先判后扣：一克都不动，不出现「扣了一半又失败」） |
| `shortfall` | engines/org.js, engines/reasoning.js, engines/word-budget.js | OPV28-21：凭空多出来的东西说不出从谁来 ⇒ shortfall |
| `signal` | engines/vacancy-signal.js | R366 空位调度：同一槽位连续 4 轮同 id ⇒ 出轻提醒（reason:signal） |
| `slot-full` | engines/defer-token.js | deferToken：活槽位已满且是新键 ⇒ slot-full 并报上限（覆写老键不占新格） |
| `slot-taken` | engines/gear.js | EXP-2：槽被同一持有人的另一件占了 ⇒ 如实报 slot-taken（要换得先脱 —— 不静默顶掉） |
| `slot-unknown` | engines/offstage-queue.js | V28 EXV28-03：作息表里没有这个时段 ⇒ slot-unknown（不拿相邻时段顶替） |
| `slots-full` | engines/checkpoints.js, engines/gear.js | checkpoints.save：手动档已达 maxSlots ⇒ 拒收并交回现有清单（不替玩家丢档；自动档走环形保留不受此限） |
| `source-absent` | engines/intervention-meter.js, engines/plan.js, engines/player-reckon.js, engines/world-graph.js | Y7：bonds 的源头（store.bonds.rows）整个不在 ⇒ 如实报 source-absent（不是把空表读成「读不到」，也不是把读不到读成「本来就没有」） |
| `source-cap` | engines/perf-ledger.js | perfLedger 源数超 CAP_KNOWN 时如实拒收（台账是有界面，不许随世界长大而膨胀）（v2.148.0 RP1） |
| `source-closed` | engines/payoff-deadline.js | V37 EXV37-16：种子已离场（decayed）还去记回收 ⇒ 报 source-closed（不假装收回） |
| `source-threw` | engines/map-editor.js, engines/pending-center.js, engines/world-graph.js | pendingCenter.items：来源的 pending() 抛错 ⇒ 与「缺席」分开报（环境事实 vs 缺陷现场） |
| `spots-full` | engines/survey.js | EXP-4：可勘察点行到上限 ⇒ 如实报 spots-full（不静默挤掉已声明的点） |
| `stage-out-of-range` | engines/campaign.js | campaign.advance：阶段索引已越过最后一条（数据被外部改坏时的如实归因） |
| `stage-skip` | engines/liaison.js | liaison.advance：阶段只许逐档前言 ⇒ 不许从「已提交」跳到「对方已知晓」（拓展⑧） |
| `stale-base` | engines/coop.js | coop.confirm：基础版本与世界当前版本不一致 ⇒ 请基于当前版本重新提交（不自动合并）（拓展⑨） |
| `stale-baseline` | engines/offline-return.js | offlineReturn.recover：事务内复核发现结算点已被前移（并发的第二次恢复）⇒ 拒收 stale-baseline（宁可什么都不做，也不把同一段离线推两遍） |
| `stale-chat` | engines/offline-return.js | offlineReturn.recover：进门到真跑之间换了聊天 ⇒ 拒收 stale-chat（别人的票据推不了这个世界的演） |
| `stale-continuation` | engines/player-archive.js | V9 real owner rejection: stale-continuation |
| `stale-epoch` | engines/world-blueprint.js, engines/world-seed.js | store.settleAsync：同聊天但纪元已推进（重载/重新 init）⇒ 拒收 stale-epoch —— 内存里那些「请求发出时的现场」已经不是同一份了 |
| `stale-preview` | engines/rehearsal.js | rehearsal.apply：世界已不是预览时的那一份 ⇒ 拒收且零变化（旧预览不得覆盖新进度）（B7） |
| `stale-report` | engines/world-lab.js | Y9：跑完沙盒之后世界变过了 ⇒ 这份报告已不是当前结论，采纳它按 stale-report 拒收（不静默按旧结论写真世界） |
| `stale-rev` | engines/world-seed.js | store.settleAsync（strictRev）：世界已确认读集版本被推进且调用方要求严格 ⇒ 拒收 stale-rev —— 默认只记账（「无关更新不该让所有结论饿死」），严格档是调用方的显式选择 |
| `stale-round` | engines/inject-value.js, engines/plot-gauge.js | injectValue.settle：观察轮次与当前轮次不符 ⇒ 如实拒答（拿别的轮的正文凑数会让每轮读数都不成立）（v2.150.0 RP4） |
| `stale-step` | engines/plan.js | plan.advance：交出前发现当前步已被换掉 ⇒ 不把旧步标成 running（拓展①） |
| `stalls-full` | engines/stall.js | stall：总摊数到上限 ⇒ stalls-full（上限可配，下限 2） |
| `step-bad` | engines/pacing-fatigue.js | pacing-fatigue.record：上轮指数或 dt 形状坏 ⇒ step-bad（递推的输入不合法时停下来，不往下算） |
| `step-running` | engines/plan.js | plan.rechoose：正在做的步没结算就改选 ⇒ 拒收（否则「做了没有」无法判定）（拓展①） |
| `step-threw` | core/commit.js | U2：某一步抛错 ⇒ step-threw（世界未提交）—— 不把异常吞成「链成了」 |
| `steps-full` | core/commit.js | U2：单链步数超上限（16 是常量，不可配）⇒ steps-full 并报出断在第几步 |
| `still-in-transit` | engines/world.js | world.arrive：还没到点 ⇒ 位置未知，不提前落点（B2） |
| `still-live` | engines/thread-sprout.js | V28 EXV28-15：线还开着就要「拾回」⇒ still-live（接着跟就行，不用回放） |
| `storage-unavailable` | core/audit-log.js | auditLog.flush/restore：宿主没有 localStorage ⇒ 如实报 storage-unavailable（**不**返回 ok:true/written:0 —— 那会让「落盘成功」与「根本没落」同形，v2.112.0） |
| `store-absent` | core/commit.js, core/exec.js, engines/act.js, engines/anonymous-mass.js, engines/campaign.js, engines/causal.js, engines/coincidence-budget.js, engines/consequence-interest.js, engines/coop.js, engines/crowd-contagion.js, engines/director-plan-log.js, engines/flashbulb-lock.js, engines/idle-fill.js, engines/jargon-debt.js, engines/liaison.js, engines/mass-memory.js, engines/memory-conflict.js, engines/memory-entropy.js, engines/nostalgia-bias.js, engines/pacing-fatigue.js, engines/parallel-world.js, engines/phone-bridge.js, engines/player-clue.js, engines/player-contra.js, engines/player-deadline.js, engines/player-debt.js, engines/player-deck.js, engines/player-echo.js, engines/player-fade.js, engines/player-gift.js, engines/player-goal.js, engines/player-grudge.js, engines/player-hypo.js, engines/player-index.js, engines/player-keepsake.js, engines/player-leak-map.js, engines/player-lesson.js, engines/player-map-note.js, engines/player-mood.js, engines/player-note.js, engines/player-oath.js, engines/player-praise.js, engines/player-provenance.js, engines/player-question.js, engines/player-rumor-heard.js, engines/player-secret.js, engines/player-self-view.js, engines/player-silence.js, engines/player-stake.js, engines/player-supply.js, engines/player-taboo.js, engines/player-todo.js, engines/player-two-tell.js, engines/player-unknowns.js, engines/player-unspoken.js, engines/player-window.js, engines/player-wish.js, engines/protagonist-gravity.js, engines/reader-attention.js, engines/reader-confusion.js, engines/reader-inject-tier.js, engines/reader-load.js, engines/reader-memory.js, engines/recall-cue.js, engines/record-decay.js, engines/relation-temp.js, engines/reward-lag.js, engines/rumor-weather.js, engines/stranger-face.js, engines/summarizer-adapter.js, engines/testimony-drift.js, engines/thread-anchor.js, engines/thread-churn.js, engines/thread-conflict.js, engines/thread-drop-reason.js, engines/thread-index.js, engines/thread-merge-guard.js, engines/thread-settled.js, engines/thread-visibility.js, engines/time-density.js, engines/trust-repair.js, engines/witness-pool.js, engines/world-promise.js, engines/world-reader.js, engines/world.js | 摘要适配：存档读口缺席拒收 |
| `store-save-failed` | engines/backstage.js | 推演已有待补存稿，同楼重复触发不重推 |
| `store-unreadable` | engines/fact-continuity.js | 事实诊断：存档不可读不冒充空世界 |
| `storyclock-disabled` | engines/time-ledger.js | timeLedger.read：storyclock 总开关关 ⇒ storyclock-disabled（注桩没开，回读也不算） |
| `strayed` | engines/stall.js | stall：摊在人已不在的地方 ⇒ strayed 并就地收摊（回来的人不能对着空气改摊） |
| `style-drift` | engines/attire-state.js | R254 attire-state：换装时主色与版型双双不继承 ⇒ style-drift（风格防漂移） |
| `superseded` | engines/backstage.js | 只有被后续请求替换的手动排队项收到该回执 |
| `suppressed-full` | engines/rumor.js | rumor.conceal 超出 maxSuppressed ⇒ 拒收（隐瞒与跳分列计数，v2.96.0 X3） |
| `survival-unavailable` | engines/action-desk-routes.js | action-desk 路由「survival.set」在 owner survival 缺席时如实归因 survival-unavailable |
| `sweep-throw` | ui/panel.js | panel：机会扫描抛错 ⇒ 回执如实报 sweep-throw（B6） |
| `tape-open` | core/rand.js | 未收卷的磁带拒绝回放（它还在录，值不完整） |
| `tape-version-mismatch` | engines/tape-store.js | tapeStore.save：卷的 formatVersion 与本仓不同 ⇒ 如实拒收并不落盘（本版不做迁移器；与 bad-tape「这一卷本身坏了」是两回事）（v2.148.0 RP2） |
| `tape-without-values` | core/rand.js | 只记位置的磁带拒绝回放（无处取值就别假装能重放） |
| `target-unheard` | engines/probe-write.js | V38 B2：对方没听说过这件事 ⇒ 如实拒收（不替他编一段内容） |
| `template-only` | engines/dream-settle.js | dreamSettle：外挂复述模板命中 ⇒ template-only（不认它是一段梦） |
| `tension-insufficient` | engines/evolution.js | evolution：紧张度未过阈值且未强制 ⇒ tension-insufficient 并报当前分与阈值 |
| `text-too-short` | engines/inject-value.js | injectValue.settle：正文短于下限 ⇒ 如实拒答（空读数不是「零引用」）（v2.150.0 RP4） |
| `theme-absent` | render/inject.js | render.themeContrast：题材面缺席 ⇒ 如实归因，不假装「两题材一样」（X7） |
| `theme-refused` | engines/recipe.js | recipe.apply：题材被真源拒收 ⇒ 不留半截配方名（B6） |
| `theme-throw` | engines/recipe.js | recipe.apply：题材侧抛错 ⇒ 归因带进 themeReason，不冒充「题材不支持」（B6） |
| `threshold-unmet` | engines/stage.js | stage.transit：门槛未达 ⇒ 带出还差多少，不硬换阶段（拓展⑦） |
| `threw` | engines/director-plan-log.js, engines/director-redline.js, engines/kaleidoscope.js, engines/memory-entropy.js, engines/player-ledger.js, engines/posthumous.js, engines/rule-pack.js, engines/rx-craft-brief.js, engines/scene-intent.js, engines/tool-diag.js, engines/world-graph.js, engines/world-lab.js, engines/write-desk.js, ui/journal.js, ui/panel.js | setDerive 内部抛出 |
| `time-conflict` | engines/life.js | addSchedule 与已有活动重叠 |
| `too-deep` | engines/chrono.js, actors/registry.js | registry.bindAlias：链深超过 8 跳当场拒收（往表里放一条永远解析不出来的登记 = 在账上打个死结，v2.97.0 O9） |
| `too-early` | engines/freight.js, engines/letter-post.js, engines/region.js, engines/thread-sprout.js | V28 EXV28-23：没到期就去催 ⇒ too-early（提前打招呼不算催收） |
| `too-few` | engines/collab.js, engines/identity-match.js | OPV28-35：三个选项后果差集为空 ⇒ too-few（这其实是一个选项） |
| `too-few-fields` | engines/char-forge.js | 认出的规范字段 < 3 ⇒ 那是片段不是格式 |
| `too-few-hypotheses` | engines/probe.js | probe.open：单一假说（或空表）不是调查，是通知（拓展⑤） |
| `too-few-points` | engines/map-editor.js | 地图编辑：删到画不成面 |
| `too-few-samples` | engines/save-curve.js | V27 OPV27-3：少于两个采样点 ⇒ too-few-samples（不拿单点编出增长曲线） |
| `too-many` | engines/farfield.js, engines/kaleidoscope.js, engines/world-blueprint.js | farfield.transferPack：一次转述包超过容量 ⇒ 整批拒收 too-many（不做部分交付） |
| `too-many-candidates` | engines/thread-sprout.js | V28 EXV28-11：同时在跑的候选线到上限 ⇒ too-many-candidates（不许满世界撒线） |
| `too-many-claims` | engines/memory-conflict.js | V39 EXV39-06：说法超过 maxClaims ⇒ too-many-claims（有界） |
| `too-many-crowds` | engines/crowd-contagion.js | V39 EXV39-08：人群传染的人群数超上限 ⇒ too-many-crowds（有界） |
| `too-many-events` | engines/mass-memory.js | V39 EXV39-12：众人之忆的事件数超上限 ⇒ too-many-events（有界） |
| `too-many-faces` | engines/stranger-face.js | V39 EXV39-11：陌生人脸的脸数超上限 ⇒ too-many-faces（有界） |
| `too-many-groups` | engines/witness-pool.js | V39 EXV39-09：目击者池的在场群数超上限 ⇒ too-many-groups（有界） |
| `too-many-keys` | engines/char-forge.js, engines/consequence-interest.js | V39 EXV39-18：后果的息的种类数超上限 ⇒ too-many-keys（有界） |
| `too-many-listings` | engines/stall.js | stall：一户挂满 maxListings 项 ⇒ too-many-listings（上限可配，下限 1） |
| `too-many-ops` | engines/coop.js | coop.propose：一次改太多条（超上限）⇒ 不许一次动整个世界（拓展⑨） |
| `too-many-orders` | engines/intervention-meter.js | V37 EXV37-18：一轮 41 条指令超上限 40 ⇒ 报 too-many-orders（拒收而非截断） |
| `too-many-places` | engines/rumor-weather.js | V39 EXV39-10：谣言天气的地点数超上限 ⇒ too-many-places（有界） |
| `too-many-points` | engines/map-editor.js | 地图编辑：顶点数超过上限 |
| `too-many-promises` | engines/world-promise.js | V39 EXV39-14：世界承诺的诺数超上限 ⇒ too-many-promises（有界） |
| `too-many-rounds` | engines/crowd-contagion.js | V39 EXV39-08：人群传染的轮数超上限 ⇒ too-many-rounds（不许一次传一千轮） |
| `too-many-scenes` | engines/coincidence-budget.js, engines/witness-pool.js | V39 EXV39-13：巧合配额的场景数超上限 ⇒ too-many-scenes（有界） |
| `too-many-shards` | engines/hearsay-ledger.js | V28 EXV28-11：同一主题碎片堆到上限 ⇒ too-many-shards |
| `too-many-slots` | engines/idle-fill.js, engines/time-density.js | V39 EXV39-15：时间密度的时段数超上限 ⇒ too-many-slots（有界） |
| `too-many-steps` | engines/plan.js, engines/world-lab.js | plan.expand：步数超过上限 ⇒ 拒收并带出上限（拓展①） |
| `too-many-tags` | engines/anonymous-mass.js | V39 EXV39-07：无名之众的人群类超过上限 ⇒ too-many-tags（不许无界增长） |
| `too-many-tries` | engines/mend.js | mend.step：修复尝试次数用尽 ⇒ 停下（不做无上限的「努力」）（拓展②） |
| `too-many-versions` | engines/hearsay-ledger.js | V28 EXV28-09：同一件事的版本堆到上限 ⇒ too-many-versions |
| `too-new` | engines/checkpoints.js, engines/dep-check.js, engines/rule-pack.js | 信封格式号高于本引擎支持的 FORMAT |
| `too-short` | engines/dream-settle.js, engines/farfield.js, engines/offline-return.js, engines/offline-tick.js | offlineTick.tick：低于 minGapMs 的短间隔与零间隔分开归因（v2.151.0 RX2） |
| `too-small` | engines/ephemeral-scrub.js | ephemeralScrub：待洗文本短于 minLen ⇒ too-small 并报长度（不登记一条抓不住的） |
| `trailing-token` | engines/kaleidoscope.js | formula 尾部多余 |
| `transact-no-output` | engines/reading-bookmark.js | 书签：事务未执行回调时如实拒收 |
| `transaction-failed` | engines/backstage.js | V9 real owner rejection: transaction-failed |
| `transitions-full` | engines/stage.js | stage.plan：待换阶段清单已满 ⇒ 不静默丢弃旧迁移（先了结）（拓展⑦） |
| `travel-desk-off` | engines/schedule-loop.js | 出行台关闭 ⇒ 日程推进把「没能动身」如实写进这一步的依据，不假装已经出发 |
| `tries-exhausted` | engines/coop.js, engines/plan.js | plan.advance：尝试次数用尽 ⇒ 停下等人决定，不无限重试（拓展①） |
| `triggered` | engines/hazard.js | hazard.weatherTrigger 天气达阈值 ⇒ 自动建一行灾害账（X6 的反向，v2.138.0 E7） |
| `turn-unknown` | engines/memory-entropy.js | V39 EXV39-01：decay 未给轮号且 evolution 取不到 ⇒ 拒收 turn-unknown（不编 0） |
| `two-hops` | engines/far-account.js | V28 EXV28-27：没有直路但有一个已知中转 ⇒ two-hops 并点出经过哪里 |
| `two-too-close` | engines/identity-match.js | identityMatch：前二差距同时低于 margin 与相对硬线 ⇒ two-too-close |
| `tx-failed` | engines/living-world.js | livingWorld：事务没交出结果（out 恒 null）⇒ tx-failed，不是一句「没成」 |
| `type` | engines/inject-value.js, engines/perf-ledger.js, engines/tape-store.js | injectValue 观察口（items 非数组）与结算口（text 非字符串）的参数类型违约如实拒收并带 field（v2.150.0 RP4） |
| `ui-not-loaded` | engines/tool-diag.js | EXV8-8 控件活跃度：UI 面未装载 ⇒ secControlUsage 如实报 ui-not-loaded（「没装 UI」与「一个控件都没被点过」必须是两句话） |
| `unappliable` | engines/coop.js | coop.confirm：任一条路径应用不到 ⇒ 整份拒收（不做部分成功）（拓展⑨） |
| `unauthorized-trustee` | engines/social-legacy.js | socialLegacy：非登记受托人来兑现遗愿 ⇒ unauthorized-trustee（不许旁人代领） |
| `unbalanced-paren` | engines/kaleidoscope.js | formula 括号不配对 |
| `unchanged` | engines/payoff-deadline.js | V37 EXV37-16：同一条种子用同样天数再设一次 ⇒ 报 unchanged 且不推后 dueAt |
| `unconfirmed` | engines/act.js | act.advance：没有可用确认器 ⇒ 可见失败，不冒充完成（B1） |
| `undo-empty` | engines/map-editor.js, engines/map-generator.js | 地图编辑：还没改过就撤销 |
| `unexpected-end` | engines/kaleidoscope.js | formula 尾部缺操作数 |
| `unexpected-token` | engines/kaleidoscope.js | formula 位置不对的符号 |
| `unexplained` | engines/intel.js | explain 后果存在但无可用原因 |
| `unheard` | engines/hearsay-ledger.js, engines/hearsay-trace.js | V28 EXV28-09：问一个没听过这件事的人 ⇒ unheard（不拿别人的版本顶替） |
| `unjustified-flattery-blocked` | engines/persona-anchor.js | PA：无深羁绁下的突变式讨好 ⇒ unjustified-flattery-blocked（反 OOC 谄媚） |
| `unknown` | engines/attire-state.js, engines/thread-inject-budget.js | R254 attire-state：对未建档的角色 read/update/crop ⇒ unknown（不凭空造一份衣服） |
| `unknown-action` | engines/action-desk.js, engines/branch-continuity.js, engines/causal.js, engines/rule-pack.js | 分支证据：不认识的操作拒收 |
| `unknown-actor` | engines/coop.js | coop.propose：提议涉及的角色世界不认得 ⇒ 不凭空建人（拓展⑨） |
| `unknown-anchor` | engines/coordinate.js, engines/offline-tick.js | offlineTick.release：释放不存在的记忆锚明确拒收（v2.151.0 RX2） |
| `unknown-blueprint` | engines/world-blueprint.js | worldBlueprint.get/drop：蓝图 id 不在库内 ⇒ 拒收（不替世界编一张不存在的蓝图） |
| `unknown-book` | engines/player-ledger.js | 不在 32 本清单里的簿名 ⇒ 点名报错，不静默当成空簿 |
| `unknown-breach` | engines/inst.js | inst.settle：违约记录 id 不在册 ⇒ 不猜一条没登记的账（拓展④） |
| `unknown-case` | engines/probe.js | probe：案子不存在 ⇒ 不凭一个 id 猜出一张卷宗（举证/对质/误指同一道闸）（拓展⑤） |
| `unknown-cause` | engines/causal.js, engines/intel.js, engines/story-loop.js, engines/world-lab.js | addLink 传不存在的因 |
| `unknown-chain` | engines/phone-bridge.js | phoneBridge.linkChain：链必须**已存在**（接一条不存在的链 = 用桥给世界造一条因果，v2.97.0 X5） |
| `unknown-class` | engines/perf-trace.js | perfTrace.bench：未知档位 ⇒ 拒收并报出可选档（不默认跑一档，v2.102.0） |
| `unknown-code` | engines/thread-drop-reason.js | V40 EXV40-09：码表本身对未知码的判据 ⇒ unknown-code（与 drop 的 unknown-drop-reason 分开） |
| `unknown-decision` | engines/inst.js, engines/operations.js | inst.decide：决策 id 不在册 ⇒ 不猜一项没提过的事（拓展④） |
| `unknown-derive` | engines/kaleidoscope.js | formula 引用不存在的派生量 |
| `unknown-engine` | engines/driver-ledger.js | OPV7-5：why(ns) 查不到该引擎 ⇒ unknown-engine 并原样回显 ns —— 「这个引擎我不知道」与「这个引擎没有驱动者」必须是两句话 |
| `unknown-event` | engines/region.js | region.deliver：事件 id 不在册 ⇒ 不猜一件没有的事（拓展⑥） |
| `unknown-fact` | engines/rumor.js | rumor.startChain 点名一条没登记的事实 ⇒ 拒收（不凭空造一条链，v2.96.0 X3） |
| `unknown-format` | engines/perf-trace.js | perfTrace.flamegraph：未知形态 ⇒ 拒收并报出可选形态（不回默认形态，v2.109.0） |
| `unknown-goal` | engines/act.js, engines/plan.js | act.add：目标 id 不在册或已非 active ⇒ 悬空行动不得登记（B1） |
| `unknown-good` | engines/economy.js, engines/stall.js | economy.buy：这件货没登记过 ⇒ 不凭空交易（拓展③） |
| `unknown-hook` | core/plugin.js | plugin.fire：钩子名不在四钩子封闭集合里（init/beforeSave/afterLoad/onRender）⇒ unknown-hook，不把拼错的钩子名当成「没人监听」（v2.114.0） |
| `unknown-hypothesis` | engines/probe.js | probe：线索指的假说不在这张卷宗里 ⇒ 不新建一条假说兜住（拓展⑤） |
| `unknown-item` | engines/appearance.js, engines/gear.js | R585 appearance：子项 id 不在四层名单内（或挂错层）⇒ unknown-item（不按 id 全局认账） |
| `unknown-keys` | engines/checkpoints.js | checkpoints 点名了骨架里没有的顶层键 |
| `unknown-kind` | engines/act-step.js, engines/arc-settle.js, engines/dep-check.js, engines/habit-tell.js, engines/pending-center.js, engines/rehearsal.js, engines/world-lab.js, engines/world.js | pendingCenter.describe：未知来源类型 ⇒ 拒收并回带该类型（本中心不认识的类型不编路由） |
| `unknown-legend` | engines/world-bridge.js | worldBridge.toRumor：传说 id 不在传说链里 ⇒ 拒收（不替世界编一条事实） |
| `unknown-message` | engines/farfield.js | farfield.relayToRumor：在途或不存在的消息不能转交传闻链（v2.151.0 RX3） |
| `unknown-method` | engines/write-contract.js | OPV7-4：命名空间在、方法不在 ⇒ unknown-method（两者必须分开：前者是问错了引擎，后者是问错了方法） |
| `unknown-metric` | engines/stage.js | stage：这个指标不是本包声明的 ⇒ 不发明一个新成就（记进度/声明迁移同一道闸）（拓展⑦） |
| `unknown-name` | actors/registry.js | registry.aliasOf：对完全不在册的名字**不编**一个规范名（v2.97.0 O9） |
| `unknown-namespace` | engines/write-contract.js | OPV7-4：问了一个不存在的命名空间 ⇒ unknown-namespace（不是一句「查不到」） |
| `unknown-node` | core/workflow.js | R389 workflow.lateFail：节点 id 未登记 ⇒ 具名拒收 unknown-node（不许给不存在的节点记账） |
| `unknown-op` | engines/map-editor.js, engines/phone-bridge.js, engines/worldbook.js | phoneBridge.linkChain：台账里没有这笔操作（认不出是谁 ⇒ 不许凭空接上，v2.97.0 X5） |
| `unknown-opportunity` | engines/opportunity.js | opportunity.respond：机会不在册 ⇒ 拒收（不替人新建一条）（B6） |
| `unknown-order` | engines/intervention-meter.js, engines/production.js | EXP-3：这张工单不在台账里（id 对不上）⇒ 如实报 unknown-order（不静默当成一次成功推进） |
| `unknown-org` | engines/inst.js, engines/operations.js | inst.post：组织还没建档 ⇒ 无组织可设职位（拓展④） |
| `unknown-pack` | engines/stage.js | stage.adopt：包名不在具名表里 ⇒ 玩法不能凭空发明（拓展⑦） |
| `unknown-page` | ui/panel-fold.js, ui/render-perf.js | renderPerf.observe：页 id 不在 WA.ui.pages() 白名单内 ⇒ 拒收并带出允许集（RP4） |
| `unknown-parent` | engines/branch-tree.js, engines/world.js | 登记的父级必须已登记（v2.85.0 B2：不猜「大概同城」） |
| `unknown-participant` | engines/liaison.js | liaison.receive：世界不认得这个名字 ⇒ 不放进闭环（谁的手机不代表世界的谁）（拓展⑧） |
| `unknown-party` | engines/ruling.js | EXP-7：报名者不在世界里的人物册上 ⇒ 如实报 unknown-party（不建第二份名册）—— 报名、退赛、筹备时指定的主持人三处同规 |
| `unknown-policy` | engines/perf-trace.js, engines/rehearsal.js | perfTrace.setCachePolicy：未知淘汰策略 ⇒ 拒收并报出可选策略（不静默按 fifo，v2.109.0） |
| `unknown-post` | engines/inst.js | inst.assign：这个职位不存在 ⇒ 不凭空挂一个没定义过的人上去（拓展④） |
| `unknown-pulse` | engines/farfield.js | farfield.settlePulse：地点脉搏不存在时拒绝沉积（v2.151.0 RX3） |
| `unknown-rank` | engines/weighted-draw.js | weightedDraw：阶位不在权重表里 ⇒ unknown-rank（自造阶位不猜） |
| `unknown-recipe` | engines/economy.js, engines/recipe.js, engines/supply-chain.js | recipe：未知配方拒收且不回落（回落会让「启用了」与「没启用」长得一样）（B6） |
| `unknown-role` | core/permissions.js | permissions.grant：角色名不在册 ⇒ unknown-role 并附已知名单（**不静默接受**，v2.110.0） |
| `unknown-route` | engines/contraband.js, engines/economy.js, engines/freight.js | economy.ship：商路 id 不在册 ⇒ 不猜一条不存在的路（拓展③） |
| `unknown-scene` | engines/campaign.js | campaign.start：场景 id 不在蓝图 SCENES 里（本模块不兜底） |
| `unknown-schema` | core/schema.js | schema.validateNamed：名字没注册过 ⇒ unknown-schema（**不**按空 spec 静默放过，v2.110.0） |
| `unknown-scout` | engines/survey.js | EXP-4：这张勘察单不在台账里（id 对不上）⇒ 如实报 unknown-scout（不新建一张单去满足调用） |
| `unknown-seat` | engines/session.js | session：座上没有这个人 ⇒ 不凭一个名字凭空发他一条言（验票/发言/续传/卸座同一道闸）（拓展⑥） |
| `unknown-section` | ui/panel-fold.js | Q8:折叠面收到表外的段 id ⇒ unknown-section(与 unknown-page 分开报,处置不同) |
| `unknown-seed` | engines/payoff-deadline.js, engines/world-seed.js | worldSeed.get / drop：种子 id 不在库里 ⇒ 拒收（不凭空造一个种子出来，也不假装删掉了） |
| `unknown-span` | engines/perf-trace.js | perfTrace.noteSpan：未知分列名 ⇒ 拒收并报出可选项（不静默丢桶，v2.102.0） |
| `unknown-stage` | engines/liaison.js, engines/stage.js, engines/supply-chain.js | liaison.advance：阶段名不在五档表里 ⇒ 不猜你要推到哪一档（拓展⑧） |
| `unknown-state` | engines/dormant-ladder.js | V28 EXV28-13：阶梯态不在六档里 ⇒ unknown-state 并列出六档 |
| `unknown-step` | engines/first-run.js | first-run.mark：未知步骤名拒绝（与 env-decides 分列：一个是纪律、一个是调用方写错） |
| `unknown-subject` | engines/intel.js, engines/lifeline.js | addIntel 传未知 about 主体 |
| `unknown-terrain` | engines/haul-risk.js | V37 B3：走货报了一个不认的地形（火星）⇒ 拒收 unknown-terrain 并报允许集 |
| `unknown-theme` | engines/theme.js, ui/theme-switch.js | 未知题材拒收且不改设置（v2.87.0 B7：不静默当空集） |
| `unknown-transition` | engines/stage.js | stage.transit：这条迁移不存在 ⇒ 不凭一个 id 换阶段（拓展⑦） |
| `unknown-user` | core/permissions.js | permissions.has：用户未注册 ⇒ unknown-user（「谁都没说不行」不等于「说了行」，v2.110.0） |
| `unknown-verdict` | engines/act-step.js | V28 EXV28-02：执行态不在五档里（模型自造词）⇒ unknown-verdict 并列出允许值 |
| `unmeasured` | engines/interlude-tick.js | V37 EXV37-17：有种子没定期限 ⇒ 回收源记 unmeasured 缺口（不当作没超期） |
| `unplaced` | engines/interest-face.js | interestFace：坐标既非整数对又非可哈希地名 ⇒ unplaced（没有位置就没有兴趣面） |
| `unreadable` | engines/campaign.js, engines/write-contract.js | campaign.advance：判据读不到（引擎/字段不可读）—— 与「没达成」不是一回事，阶段不前进 |
| `unreciprocated` | engines/life.js | 单向宣布的合作不得被当作已建立的协作（v2.85.0 B1） |
| `unresolved-endpoint` | engines/map-editor.js | 地图编辑：量距两端有一个名字在图上找不到 |
| `unserializable` | core/store.js | V27 OPV27-8：存档无法序列化时体检如实报 unserializable（不静默补键） |
| `unsupported-stage` | engines/backstage.js | V9 real owner rejection: unsupported-stage |
| `unusable` | engines/handoff-pack.js | handoff-pack.restore：包里一块都没有 ⇒ 拒绝复原（与「不完整」分列，后者仍可复原） |
| `version-missing` | engines/hearsay-ledger.js, engines/hearsay-trace.js | V28 EXV28-10：对质一条不存在的版本 ⇒ version-missing |
| `vessel-capacity-or-store-unavailable` | engines/maritime-navigation.js | 船舶数量闸：maxVessels 读进 registerVessel ⇒ 超限报 vessel-capacity-or-store-unavailable，同 id 可更新 |
| `veto-hit` | engines/body-anatomy.js | 描写触碰该档体型禁令词 ⇒ veto-hit（禁写层单独成立，不被正面词库抵消） |
| `view-threw` | engines/reader-surface.js | reader-surface.snapshot：某台的 view() 抛异常 ⇒ 该台标 view-threw 且计入告警数（一台炸不当全场炸，也不当那台 calm——把异常吞成空读数会让整屏看着像没事） |
| `vitals-unavailable` | engines/action-desk-routes.js | action-desk 路由「vitals.register」在 owner vitals 缺席时如实归因 vitals-unavailable |
| `waiting-window-held` | engines/story-window.js | 窗口：等待入口无写口可委托时挂住窗口（ok:true，不产生完成事实） |
| `warrant-absent` | engines/pursuit-chain.js | V37 B3：收网时公罪簿缺席 ⇒ 回执如实记 warrant-absent（不假装记上了） |
| `warrant-threw` | engines/pursuit-chain.js | V37 B3：收网时公罪簿抛错 ⇒ 回执如实记 warrant-threw |
| `weak-evidence` | engines/intel.js | OPV28-22：关系一次跳太多又没事件 ⇒ weak-evidence |
| `weather-unavailable` | engines/action-desk-routes.js | action-desk 路由「weather.setWeather」在 owner weather 缺席时如实归因 weather-unavailable |
| `whole-reject` | engines/branch-continuity.js | 分支原子判据：任一校验失败整体拒绝 |
| `window-closed` | engines/opportunity.js, engines/story-window.js | opportunity.respond：过窗口末刻的作答一律拒收，且这次作废真落盘（B6） |
| `window-missing` | engines/story-window.js | 窗口：给的 id 在台账里不存在时如实拒收（不凭空开窗） |
| `window-too-short` | engines/plan.js, engines/world.js | world.canBeAt：窗口容不下这件事 ⇒ 报短多少，不硬塞（B2） |
| `world-missing` | engines/act.js, engines/action-desk-routes.js, engines/intel.js, engines/weather.js | travelOf 在 world 未装载时 |
| `world-unreadable` | engines/foreshadow.js | V43 P0-7：eventsBetween 抛错或返非数组 ⇒ eventCheck 答 unknown + world-unreadable（「世界答不了」与「世界说没有」不可同形） |
| `worn-out` | engines/gear.js | EXP-2：这一件已耗尽 ⇒ 如实报 worn-out（不静默当一次成功使用）—— 与「没持有」分列：一个要修、一个要拿回来 |
| `write-failed` | core/settings-bus.js, engines/appointment.js, engines/arc-phase.js, engines/checkpoints.js, engines/consequence-schedule.js, engines/floor-settle.js, engines/gen-gate.js, engines/interlude.js, engines/letter-post.js, engines/life.js, engines/playtime.js, engines/preset-world.js, engines/relation-graph.js, engines/rule-pack.js, engines/settings-desk.js, engines/thread-anchor.js, engines/thread-merge-guard.js, engines/thread-sprout.js, engines/trust-repair.js, engines/wb-inject.js, engines/world-snapshot.js, engines/worldbook.js, render/inject.js | life.tick：游标落盘时 setItem 抛错 ⇒ 吞成 write-failed 并如实进返回值（不假装落盘成功，也不让异常穿出去把调用方搞挂；v2.132.0 O19） |
| `write-threw` | engines/anonymous-mass.js, engines/coincidence-budget.js, engines/consequence-interest.js, engines/crowd-contagion.js, engines/flashbulb-lock.js, engines/idle-fill.js, engines/mass-memory.js, engines/memory-conflict.js, engines/memory-entropy.js, engines/nostalgia-bias.js, engines/populate.js, engines/protagonist-gravity.js, engines/record-decay.js, engines/rumor-weather.js, engines/settings-desk.js, engines/stranger-face.js, engines/testimony-drift.js, engines/time-density.js, engines/witness-pool.js, engines/world-promise.js | EXV7-9：写口抛错由 safe() 吞住并逐笔记 write-threw（整批不中断，也不吞成「播种成功」） |
| `write-unverified` | engines/settings-desk.js | 设置面台：写成功但读回不符 ⇒ 明说没存住（写成功 ≠ 存住了） |
| `writes-absent` | engines/populate.js | EXV7-9：写口缺席（摘掉 world.addRoad）⇒ writes-absent 且 missing 点名 addRoad（拒绝在半套写面上播种） |
| `wrongs-full` | engines/probe.js | probe.wrong：误指留痕达上限 ⇒ 不静默丢弃（查错人也要留下痕迹）（拓展⑤） |
| `year-unknown` | engines/mass-memory.js, engines/memory-conflict.js, engines/record-decay.js | V39 EXV39-12：众人之忆的年份不可信 ⇒ year-unknown（不推进世代） |
| `zero-days` | engines/interlude-tick.js, engines/parallel-world.js | V37 EXV37-17：推进 0 天 ⇒ 直接报 zero-days（一个源都不碰） |

## 死表（已证不可达）（59）

| 码 | 出现之处 | 说明 |
| --- | --- | --- |
| `act-unavailable` | engines/agency.js | agency.schedule: act module not loaded. Cannot trigger in standard boot (act always loaded). |
| `already-arrived` | engines/freight.js | freight.arrive: shipment already arrived. Needs prior dispatch + arrive. |
| `already-confirmed` | engines/story-choice.js | storyChoice.confirm: choice point already confirmed. Needs prior present + confirm. |
| `already-done` | engines/agency.js | agency.checkPrereqs: current step already done. Needs processReceipts to settle step then schedule again. |
| `already-revealed` | engines/investigation.js | investigation.reveal: clue already revealed to this person. |
| `already-running` | engines/agency.js | agency.checkPrereqs: current step already running. Needs schedule to be called once before. |
| `backup-corrupt` | core/settings-bus.js | v2.83.0（B6）cfgRollback 的备份解析出口，在当前设计下**结构上不可达**：cfgRollback 只在「写盘阶段中途失败」时被调用，而进入写盘阶段的前提是**导入前备份已成功写入**（备份失败会在写盘前以 backup-failed 拒收整次导入，见 settings-bus 的写盘前置条件）。而备份成功必然把同一个备份键覆写成合法 JSON ⇒ cfgRollback 读到的必是合法 JSON。故要走这条分支，得先有一个「存在但不是 JSON」的备份键，同时备份写入又失败——与前置条件互斥。不删：第三方脚本或外部工具若直接调用回滚入口（或未来备份环引入多源写入），它是第一道防线；届时本门禁会以 deadLeak 提醒「该码可能复活」。 |
| `bad-draft` | engines/collab.js, actors/registry.js | collab.enqueue（v2.196.0 U2 批次⑥）的**嵌套草稿**入参守卫，在现有调用面上结构不可达：产品面唯一调用点是 coop.apply（engines/coop.js:437），它在 mutate(function (draft) {...}) 回调里把 transact/mutate 交下来的骨架草稿原样传进 opts.draft —— 而 mutate 保证传的是对象。（v2.529.0 OPV29-14 复算时改正：此前本条 anchor 还指着 v2.86.0 的 registry.ensurePerson，那行源码早已不在；结论不变、锚点归位，tools/dead-table-triage.js 的 T5 就是抓这个的。）不删：唯一写者是导出面，越界调用时它是第一道防线；届时本门禁会以 deadLeak 提醒它可能复活。 |
| `bad-operator` | engines/kaleidoscope.js | parseCmp 的筛选形式是：取 tk，要求 tk.t === "op"，p++，v := tk.v；而 tokenize 产 op 的分支只输出 >=/<=/==/!=/>/<，该集合恰是下面 if/else 链的全部分支，故 else 永不取。穷举验证：6174 个长度≤3 的词法组合全跑一遍，该码零见证。不删：若未来新增比较符，它是第一道防线（本面门禁会在那时通过 deadLeak 提醒「该码可能复活」）。 |
| `bad-state` | engines/commission.js, engines/freight.js | freight.arrive/cancel/reroute: shipment not in transit state. Needs prior dispatch + state change. |
| `branchtree-absent` | engines/story-choice.js | storyChoice.present/confirm: branchTree module not loaded. Cannot trigger in standard boot (branchTree always loaded). |
| `choose-failed` | engines/story-choice.js | storyChoice.confirm: branchTree.choose returned failure. Needs branchTree to reject the choose call. |
| `clues-full` | engines/investigation.js | investigation.register: max clues reached. Needs 32+ existing clues in state. |
| `contracts-full` | engines/commission.js | commission.create: max contracts reached. Needs 24+ existing contracts in state. |
| `control-usage-unavailable` | engines/tool-diag.js | 同上：tool-diag.secControlUsage 的 safe() 第二实参。内层两条 return 都是对象（ui 缺席时 return {ok:false, reason: "ui-not-loaded"}，正常时 return 行表），异常被 safe 吃掉 ⇒ fallback 永不取。实测 /tmp/probe_v8_wit2.js：摘掉 WA.ui 得到的是ui-not-loaded（不是本码）。不删：safe() 契约若放宽，它是第一道防线。 |
| `duplicate-enact` | engines/operations.js | operations.enact: same decisionId already enacted. Needs 2nd enact with same decisionId. |
| `duplicate-event` | engines/aftermath.js | aftermath.register: same eventId already registered. Needs 2nd register with same eventId. |
| `duplicate-settle` | engines/operations.js | operations.settle: same cycleTag already settled. Needs 2nd settle with same cycleTag. |
| `effects-full` | engines/aftermath.js | aftermath.register: max effects reached. Needs 48+ existing effects in state. |
| `end-failed` | engines/causal.js | causal.record（v2.89.0 O2）的收卷失败出口，在现有设计下**结构不可达**：进入该分支的前提是 beginTape 成功，而 beginTape 成功必然把磁带置于 open=true；endTape 的拒收条件恰是“磁带不存在或已收卷”，两者互斥。唯一能造出“begin 成功但 end 拒绝”的路径是自己先把磁带收掉，而收卷发生在 finally 里、fn 体拿不到句柄。不删：将来若磁带面被改成可重入（外部可提前收卷），它是第一道防线；届时本门禁会以 deadLeak 提醒它可能复活。 |
| `enigma-failed` | engines/investigation.js | investigation.reveal: enigma.mark failed. Needs enigma to reject the mark call. |
| `enqueue-threw` | engines/coop.js | coop.confirm: collab.enqueue threw inside the confirm draft. Needs a collab face whose enqueue throws when handed a valid draft (no product caller does). |
| `floor-absent` | engines/event-collision.js | engines/event-collision.js rankOf 的缺席分支；score 为 null 时只影响排序，reason 不进返回体 |
| `floor-refused` | engines/event-collision.js | engines/event-collision.js rankOf 的拒收回执；同 floor-absent，只影响排序不透传 |
| `fork-failed` | engines/story-choice.js | storyChoice.present: branchTree.fork returned failure. Needs branchTree to reject the fork call. |
| `insufficient-budget` | engines/operations.js | operations.enact: org has insufficient resources for budget. Needs faction with low gold. |
| `insufficient-evidence` | engines/epistemic-view.js, engines/investigation.js | investigation.reveal: evidence verdict not verified/cannot-judge. Needs insufficient evidence. |
| `insufficient-funds` | engines/operations.js, engines/tech-lineage.js | operations.disburse: org cannot afford disbursement. 至此仍不可达 —— 拨付金额先过预算闸门（over-budget），而预算是 `org.grant` 按**同一资源项**发的（grant 50 ⇒ budget 50 ⇒ 同一项必然够）；要绕过它得直接改世界（造「资源被外部拿走而预算不动」这一局面），现无产品路径。 |
| `kind-locked` | engines/inst.js | inst.charter 两道守卫次序相扣：第一道 `seen && !o.replace ⇒ exists` 先返回；第二道 `seen && seen.kind !== kind && !o.replace ⇒ kind-locked` 的输入集合是第一道的子集，故 kind-locked 恒不可达。实测：先 charter(会甲, 公司) 再 charter(会甲, 帮派)，返回 exists 而非 kind-locked。不删：若 exists 的判据将来放宽，它是第一道防线（届时 deadLeak 会提醒它可能复活）。 |
| `livelihood-absent` | ui/journal.js | ui/journal.js 打点回执的兜底初值；WA.livelihood.ledger 在产品导出面恒在且该值只进本地 toast（不透传），产品面不可达 |
| `lock-absent` | engines/event-collision.js | engines/event-collision.js lockFit 的缺席分支；reason 只留在 keyOf 的内部 key 上，collide/order 的返回体从不透传 |
| `migration-loop` | engines/checkpoints.js | checkpoints.migrate 的自旋防护在 FORMAT=1 期**结构上不可达**：循环条件 f < FORMAT 要求 f<1，而唯一的迁移登记入口 registerMigration 收窄为 f<1 ⇒ missing-fields，0/-1/-2 全被拒。故循环体内永远拿不到 step，至多转 1 圈即走 no-migration 出口，guard 永不越 64。穷举验证（/tmp/diag7.js）：registerMigration(-2..0) 全返回 missing-fields；migrate({worldaxisCheckpoint:0}) 返回 no-migration。不删：将来若新增 format 2 与相应迁移，它是第一道防线（届时本门禁会以 deadLeak 提醒「该码可能复活」）。 |
| `missing-dest` | engines/freight.js | freight.dispatch: route has no destination. Needs route without to field. |
| `missing-transit-time` | engines/freight.js | freight.dispatch: no transit time given. Needs opts without transitDays. |
| `no-act-id` | engines/agency.js | agency.processReceipts: 回执既没有 actId 也没有 id。它由本模块在 v2.194.0 显式表达（此前两处字段都不认，整块被塌成 no-act-row）—— 标准 boot 下 act.receipt() 恒写 id ⇒ 不可达；将来若有非 act 来源往 acts.res 里投递回执，它是第一道防线。 |
| `no-act-row` | engines/agency.js | agency.processReceipts: receipt has no matching act row. Needs acts.res with receipt but acts.rows without matching id. |
| `no-localStorage` | engines/life.js, engines/playtime.js | life.turnStore（v2.132.0 O19）的「宿主没有 localStorage」出口，在现有设计下**结构上不可达**：进入该行的前提是 `turnCfg()` 已返回 true，而 `turnCfg()` 读的是`settingsBus.read(TURN_REG)` —— 与 `win()` 同一个真源（core/settings-bus.js 全库 10 处统一写作 `(WA.mainWin \|\| window).localStorage`）。宿主没有 localStorage 时，settingsBus 读不到盘、回落登记项的 `def`（`{ crossSession: false }`）⇒ `turnCfg()` 必为 false⇒ `turnStore()` 在**第一行**就以 `disabled` 返回，永远走不到本码。实测（/tmp/wa_probe_nols5.js）：把 `WA.mainWin` 换成 `{}` 后，`settingsBus.read(life 注册项)` 由 `{enabled:true,crossSession:true}` 变为`{enabled:false,maxPeople:4,maxItems:2}`（crossSession 键消失）；另一探针（/tmp/wa_probe_nols4.js，先写盘开双开关再摘掉宿主存储）给出的 tick 仍是`reason:"disabled"` —— 两向都指回同一个前置闸。不删：它与 `write-failed` 是**两件事**（「根本没落盘能力」vs「有盘但写失败」），将来若 `turnCfg()` 改为读缓存/内存镜像（不再依赖宿主存储），它是第一道防线；届时本门禁会以 deadLeak 提醒「该码可能复活」。 |
| `no-relation-face` | engines/liaison.js | liaison.settleDeal 的关系后果用一个三元兜底 `rel ? ... : no-relation-face`，但被调的 applyRelation 五条出口（relation-absent / missing-person / no-negative-step / 成功 / relation-threw）**每一条都返回真值对象**，无一返回假值 ⇒ `rel` 恒为真，else 分支恒不可达。不删：将来若 applyRelation 改成可能返回空值（例如把「没人可记」静默吞掉），它是那道兜底；届时本门禁会以 deadLeak 提醒它可能复活。 |
| `no-result` | engines/story-choice.js | storyChoice.confirm: branchTree.choose returned null/undefined (not ok:false). Cannot trigger in standard boot. |
| `no-stages` | engines/commission.js | commission.create: zero stages provided. Witnessed by passing empty stages array. |
| `no-step` | engines/agency.js | agency.checkPrereqs: plan has ok but step is null. Needs plan.current to return ok with empty step field. |
| `no-taboo` | engines/era-shift.js | engines/era-shift.js tabooColumn 的兜底初值；EPOCHS 四个纪元的 taboo 全部有值，产品面无分支能产出它 |
| `not-approved` | engines/director-review.js, engines/operations.js | operations.enact: decision not in approved state. Needs pending/rejected decision. |
| `not-in-text` | engines/elapsed-evidence.js | locate() 的内部定位码；autoMinutes 出口把它拼成 evidence-not-in-text，故产品面不可达 |
| `not-owner` | engines/operations.js | operations.handover: caller is not current owner. Needs wrong fromPerson. |
| `nothing-to-set` | engines/payoff-deadline.js | engines/payoff-deadline.js deadline() 的兜底档：走到该行时 targets 必非空（空则已 unknown-seed 返回），而每条 target 要么进 set、要么进 skipped ⇒ 两者不可能同时为空 |
| `over-budget` | engines/operations.js | operations.disburse: spending exceeds budget. Needs disburse amount over remaining budget. |
| `panel-yield-unavailable` | engines/tool-diag.js | tool-diag.secPanelYield 的 safe() 第二实参：内层函数体每条路径都 return 对象（末尾无条件 return，早退分支也 return 对象），异常被 safe 的 catch 转成 {error} —— 故「fn 返回 undefined」这一路没有任何输入能构造出来，兜底字面量结构不可达。实测见 /tmp/probe_v8_wit2.js / wit9.js：摘掉 WA.driverLedger（undefined）与换成 view() 抛错的对象两种破坏，返回的都是 {error}。不删：safe() 契约若放宽，它是第一道防线（deadLeak 会提醒它可能复活）。 |
| `plan-unavailable` | engines/agency.js | agency.processReceipts: plan module not loaded. Cannot trigger in standard boot (plan always loaded). |
| `preview-rejected` | engines/story-choice.js | storyChoice.confirm: option ops failed rehearsal.preview whitelist. Needs ops that get rejected by preview. |
| `projects-full` | engines/operations.js | operations.enact: max projects reached. Needs 32+ existing projects. |
| `shipments-full` | engines/freight.js | freight.dispatch: shipments array at capacity. Needs maxShipments prior shipments. |
| `step-not-running` | engines/agency.js | agency.processReceipts: receipt found act but step not in running state. |
| `too-many-stages` | engines/commission.js | commission.create: stages exceed maxStages cap. Needs >8 stages in spec. |
| `transfer-failed` | engines/commission.js, engines/operations.js | operations.disburse: org.transfer failed. Needs transfer to fail. |
| `unknown-shipment` | engines/freight.js | freight.arrive/cancel/reroute/view: shipment not found. Needs non-existent shipment ID. |
| `unknown-source` | engines/freight.js | freight.dispatch: source goods not found. Needs place/resource not in economy.goods. |
| `world-absent` | engines/foreshadow.js, engines/schedule-loop.js, engines/whereabouts.js | schedule-loop.where()/whereabouts.where() 在世界面缺席时构造它，但两者都不透传：schedule-loop 只拿 pos.ok 做动身决策（reason 不上 notes、不进 today()），whereabouts 把它折叠成 text() 的「位置读不到」。产品面无可观测出口 ⇒ 不可见证。 |
| `world-failed` | engines/schedule-loop.js, engines/whereabouts.js | 同上：world.where 抛错时由 catch 构造（schedule-loop:48），或由 whereabouts 的 safe() 兜底（engines/whereabouts.js:39）。两条路的返回值都不把 reason 交给调用方 —— schedule-loop 只看 pos.ok，whereabouts 只出「位置读不到」这句人话。 |

## 基线（存量未分类）（948）

| 码 | 出现之处 | 说明 |
| --- | --- | --- |
| `absent` | core/interceptor.js, core/settings-bus.js, core/store.js, core/unified-pending.js, engines/director-redline.js, engines/inject-tier.js, engines/interlude-tick.js, engines/scene-intent.js, engines/thread-inject-budget.js, engines/wb-inject.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `actFromScene-missing` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `actionCostFeedback-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `activeScenes-full` | engines/spatial-topology.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `actor-already-enqueued` | engines/spatial-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `actor-has-no-exposure-records` | engines/environmental-hazard.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `actor-not-in-shelter` | engines/disaster-evacuation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `actor-routine-not-registered` | engines/universal-routine.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `actor-unconfigured` | engines/routine-pacing.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `actor_possesses_stoic_sage_or_psychic_immunity` | engines/psyche-trauma.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `after-reply` | engines/bridge.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `alchemyToxicology-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `all-idle-in-scene` | engines/spotlight.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `all-rejected` | render/purifier.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-` | engines/causal.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-abandoned` | engines/dream.js, engines/threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-awarded` | engines/action-desk.js, engines/inheritance-event.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-cleared` | engines/floor-snapshot.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-defaulted` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-dismantled` | engines/service-network.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-fulfilled` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-fully-confessed` | engines/interrogation-tell.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-in-phase` | engines/phase-transition.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-in-target-layout` | engines/phase-transition.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-in-transit` | engines/world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-json` | core/settings-bus.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-locked` | actors/registry.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-pending` | engines/fondness.js, engines/hazard.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-proposed` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-redressed` | engines/aftermath-impact.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-resolved` | engines/dream.js, engines/institutional-inertia.js, engines/investigation.js, engines/role-conflict.js, engines/threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-terminal` | engines/foreshadow-tree.js, engines/foreshadow.js, engines/longline.js, engines/quota.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already-there` | engines/world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `already_unmasked` | engines/perception-manipulation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `ample-supplies-cannot-collapse` | engines/siege-attrition.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `anchor-not-found` | actors/observe.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `anomalyMutation-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `api-fail` | engines/opinion.js, engines/polish.js, engines/rewriter.js, actors/observe.js, actors/profile.js, direction/oracle.js, ui/assistant.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `applied` | engines/appearance.js, engines/attire-state.js, engines/beast-bond.js, engines/body-anatomy.js, engines/bonds.js, engines/era-cycle.js, engines/ladder.js, engines/masks.js, engines/survival.js, engines/tempo.js, engines/warrant.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `asset-already-exists` | engines/commons-governance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `asset-failing-unavailable` | engines/commons-governance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `asset-not-found` | engines/commons-governance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `autoHide-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `autobiographyEpiphany-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `backstage-running` | engines/act.js, engines/agency.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `backstageTone-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-amount` | engines/assemble-write.js, engines/collab.js, engines/economy.js, engines/insolvency.js, engines/karma.js, engines/marginal.js, engines/org.js, engines/shadow.js, engines/world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-anchor-json` | engines/observe-slice.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-axis` | engines/survival.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-borrower` | engines/credit-ledger.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-candidate-name` | actors/observe.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-cap` | core/evict.js, engines/world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-channel` | engines/group-refuse.js, engines/request-viewer.js, engines/world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-cost` | engines/difficulty.js, engines/economy.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-countdown` | engines/era-cycle.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-due` | engines/liaison.js, engines/longline.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-enum` | engines/difficulty.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-env` | engines/scene-slice.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-fallback` | engines/affect.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-floor` | engines/auto-hide.js, engines/floor-snapshot.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-form` | engines/appearance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-gear` | engines/tempo.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-governance-model` | engines/commons-governance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-layout-type` | engines/phase-transition.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-legacy-type` | engines/social-legacy.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-level` | engines/probe.js, engines/pursuit-chain.js, engines/warrant.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-load` | engines/affect.js, engines/survival.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-message` | engines/floor-snapshot.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-method` | engines/beast-bond.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-name` | core/plugin.js, engines/lingqi.js, engines/org.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-num` | engines/backstage-tone.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-order` | engines/wb-inject.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-outcome` | engines/custom-lax.js, engines/inst.js, engines/mend.js, engines/plan.js, engines/shadow.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-page` | ui/panel-nav.js, ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-patch` | engines/style.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-places` | engines/terrain-hazard.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-polarity` | engines/threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-pool` | engines/quota.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-reliability` | engines/threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-resource-type` | engines/environmental-capacity.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-response` | engines/parallel-world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-risk` | engines/lingqi.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-role` | engines/org.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-rows` | core/audit-log.js, engines/org.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-rule-type` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-rungs` | engines/ladder.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-sample` | engines/call-timeline.js, engines/token-budget.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-service-type` | engines/service-network.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-skill` | engines/lingqi.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-span` | engines/tempo.js, engines/temporal-lock.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-spec` | engines/covert-espionage.js, engines/surgical-triage.js, ui/ui-host.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-stakes` | engines/shadow.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-status` | engines/social-legacy.js, engines/story-window.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-syntax` | engines/fate.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-target-layout` | engines/phase-transition.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-text` | engines/foreshadow.js, engines/kaleidoscope.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-tier` | engines/affection-decay.js, engines/appearance.js, engines/body-anatomy.js, engines/institution-repair.js, engines/memory-tiers.js, engines/memory-wear.js, engines/power-anchor.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-time-domain` | engines/life.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-trust` | engines/fondness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-type` | engines/bonds.js, engines/dream-settle.js, engines/ephemeral-scrub.js, engines/gen-gate.js, engines/history-search.js, engines/polish.js, engines/preset-world.js, engines/purify-scope.js, engines/reasoning.js, engines/refine.js, engines/rehearse.js, engines/rule-pack.js, engines/wb-search.js, engines/word-budget.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-user-relation` | actors/observe.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-value` | engines/arc-guide-bridge.js, engines/beast-bond.js, engines/beast-will.js, engines/beat-mask.js, engines/beat.js, engines/binding.js, engines/branch-tree.js, engines/calendar-custom.js, engines/capability-tier.js, engines/collab.js, engines/ensemble.js, engines/fondness.js, engines/history-search.js, engines/lifeline.js, engines/offline-tick.js, engines/pace-write.js, engines/perspective-lock.js, engines/power-anchor.js, engines/purify-scope.js, engines/rehearse.js, engines/sediment.js, engines/story-choice.js, engines/story-tone.js, engines/style.js, engines/transplant-write.js, engines/wb-search.js, engines/world-seed.js, ui/panel-fold.js, ui/render-perf.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-volume` | core/audit-log.js, core/rand.js, engines/org.js, engines/tape-store.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bad-who` | engines/spotlight.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `band-cap` | engines/fondness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `beatFacade-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `belief-distorted-or-hostile` | engines/epistemic-view.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `below-min` | engines/length-policy.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `blackmarketUsury-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `blueprint-not-installed` | engines/playable-blueprint.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `board-threw` | engines/choice-board.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `booking-not-found` | engines/labor-schedule.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bottom` | engines/ladder.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `branch-not-found` | engines/counterfactual-sandbox.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `branch-not-simulated` | engines/counterfactual-sandbox.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `branchDiff-unavailable` | engines/action-desk-routes.js, engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `branchTransplant-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `branchTree-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bridge-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `bureaucracyAscension-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `burst` | engines/tolerance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `busy` | engines/act.js, engines/channel-probe.js, engines/model-fingerprint.js, engines/offline-return.js, engines/parallel-world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `busy-scene` | engines/spotlight.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `butterflyCascade-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `cancel-unavailable` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `candidate-not-found` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `cannot-clash-self` | engines/tactical-combat.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `cannot-conflict-with-self` | engines/spatial-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `cannot-distort-in-current-status` | engines/foreshadow-tree.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `cannot-encounter-self` | engines/social-encounter.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `capacity` | engines/chrono.js, engines/collab.js, engines/events.js, engines/parallel-events.js, engines/vacancy-signal.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `capacity-exhausted` | engines/commons-governance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `careChain-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `cascadeBus-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `cascade_bus_tick` | engines/cascade-bus.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `cataclysmHazard-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `chain-terminal` | engines/causal.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `channel-unconfigured` | ui/assistant.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `chapters-engine-unavailable` | engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `character-not-found` | engines/personal-inventory.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `character_not_found` | engines/metabolism-clock.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `charter-already-exists` | engines/institutional-inertia.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `charter-not-found` | engines/institutional-inertia.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `checked` | engines/tempo.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `checkpoint-blocked` | engines/service-network.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `checkpoints-unavailable` | engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `choke-triggered` | engines/supply-choke.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `chokepoint-not-found` | engines/spatial-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `cityFolklore-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `civilizationRelic-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `claim-not-found` | engines/risk-pooling.js, engines/social-legacy.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `claim-rejected` | engines/lost-and-found.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `clean` | engines/warrant.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `climate-throw` | engines/org.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `closed-thread` | engines/dream.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `closed_hours` | engines/spatial-topology.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `cognitivePoisoning-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `collateral-default` | engines/collateral-rupture.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `collateralRupture-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `commitment` | engines/life.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `commitment-fulfilled` | engines/life.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `commitment-not-found` | engines/care-chain.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `commonsGovernance-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `communityNote-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `compromised-cover-detected` | engines/covert-espionage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `confirm-threw` | engines/choice-board.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `conflict-existing-world` | engines/playable-blueprint.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `conflict-not-found` | engines/role-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `conflicts-unresolved` | engines/threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `conspiracyWeaver-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `container_full` | engines/personal-inventory.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `contraband-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `contrabandPipeline-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `contraband_smuggling_caught` | engines/contraband-pipeline.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `contract-mismatch` | engines/lonsha-reader.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `contract-unavailable` | engines/write-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `corrupt-overflow` | core/store.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `cost-applied` | engines/action-cost-feedback.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `counterfactual-echo-evoked` | engines/counterfactual-echo.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `counterfactualEcho-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `counterfactualSandbox-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `courierDispatch-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `covenantSanction-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `coverBallistics-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `covertEspionage-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `crisis` | engines/life.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `cross-venue` | engines/local-grid.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `cross-zone` | engines/local-grid.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `crowd` | engines/parallel-events.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `crowdPanic-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `daily-bookings-full` | engines/labor-schedule.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `debt-breach` | engines/collateral-rupture.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `deceased-not-found` | engines/family-ops.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `decide-missing` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `dedup` | engines/calendar.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `demand-below-threshold` | engines/institutional-schism.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `demographicFlow-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `destination-capacity-exhausted` | engines/demographic-flow.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `diag-idle` | core/store.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `dice-` | engines/act.js, engines/story-window.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `different_venues` | engines/environmental-occlusion.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `dilemmaBargain-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `direct_observation_rejects_illusion` | engines/perception-manipulation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `disabled-passthrough` | engines/reasoning-strip.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `disarmed-or-keyed-cannot-detonate` | engines/ruin-mechanism.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `disaster-not-found` | engines/disaster-evacuation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `disaster-not-found-or-inactive` | engines/disaster-evacuation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `dispatch-not-found` | engines/covert-espionage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `dispatched` | engines/courier-dispatch.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `dissatisfaction-threshold-reached` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `dramaticTension-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `dup` | engines/director-plan-log.js, engines/pacing-fatigue.js, engines/reader-confusion.js, engines/reader-inject-tier.js, engines/reader-load.js, engines/reader-memory.js, engines/reward-lag.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `dup-rung` | engines/ladder.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `dup-text` | engines/quota.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `dup-thread` | engines/dream.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `duplicated` | engines/advance-idempotence.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `eccentricThreads-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `economy-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `ecosystemPredation-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `emotion-word` | engines/affect.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty` | engines/chatcache.js, engines/director-plan-log.js, engines/director-redline.js, engines/economy.js, engines/ephemeral-scrub.js, engines/stall.js, engines/storyclock.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-applicants` | engines/sanctuary-scramble.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-candidates` | engines/motive-arbitration.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-content` | engines/courier-dispatch.js, engines/whisper-backchannel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-dc` | engines/fate.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-deviation` | engines/dream.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-draft` | engines/director-review.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-fake-claim` | engines/cognitive-poisoning.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-formula` | engines/fate.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-goal` | direction/oracle.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-label` | engines/fate.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-name` | engines/relation-graph.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-needle` | engines/director-plan-log.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-oplog` | engines/worldbook.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-question` | ui/assistant.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-rec` | ui/panel-nav.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-reply` | engines/channel-probe.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-response` | engines/ensemble.js, engines/parallel-world.js, engines/polish.js, engines/rewriter.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-roster` | engines/org.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-round` | engines/spotlight.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-rumor-text` | engines/rumor-cognition.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-shares` | engines/family-ops.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-state` | engines/dream.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-step` | engines/dream.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-string` | core/settings-bus.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-target` | ui/panel-nav.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-text` | engines/calendar-custom.js, engines/canon.js, engines/gen-gate.js, engines/history-search.js, engines/one-shot-mod.js, engines/player-lesson.js, engines/polish.js, engines/preset-world.js, engines/purify-scope.js, engines/reasoning.js, engines/request-viewer.js, engines/rewriter.js, engines/storyclock.js, engines/theme-cycle-dedupe.js, engines/wb-search.js, engines/word-budget.js, render/theater.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `empty-transition` | engines/dream.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `engine-absent` | engines/hazard.js, engines/org.js, engines/player-index.js, engines/player-ledger.js, engines/rule-pack.js, engines/world.js, ui/journal.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `engine-missing` | engines/write-desk.js, ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `entry-miss` | engines/modelink.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `entry-not-found` | engines/worldbook.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `entryRouter-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `environmentInterference-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `epidemicContagion-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `epistemic-leak-blocked` | engines/spotlight.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `epochTide-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `epochalTransition-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `error` | engines/wb-inject.js, render/inject.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `eval-failed` | engines/fate.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `evidence-not-found` | engines/knowledge-practice.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `evidence-too-weak` | engines/epistemic-view.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `evidenceBoard-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `evolve-key-mismatch` | actors/registry.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `evolve-needs-single-key` | actors/registry.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `exempted-from-grudge` | engines/human-realism.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `exempted-from-outburst` | engines/human-realism.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `exists` | engines/appearance.js, engines/beast-bond.js, engines/elsewhere.js, engines/enigma.js, engines/era-cycle.js, engines/gauge.js, engines/hazard.js, engines/inst.js, engines/ladder.js, engines/lifeline.js, engines/marginal.js, engines/mend.js, engines/perspective-lock.js, engines/plan.js, engines/populate.js, engines/probe.js, engines/rumor.js, engines/wb-inject.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `export-throw` | core/audit-log.js, core/rand.js, engines/org.js, ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `eye-face-clash` | engines/appearance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `facility-degraded` | engines/service-network.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `facility-not-found` | engines/service-network.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `facility-out-of-service` | engines/service-network.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `facility-unavailable-degraded` | engines/care-chain.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `faction-split-enacted` | engines/faction-schism.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `factionChronicle-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `factionSchism-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `fallback` | engines/portal.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `favor-not-found` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `fetch-failed` | engines/model-catalog.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `firm-belief-in-truth` | engines/epistemic-view.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `floorChanges-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `flow-incomplete` | engines/modelink.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `folded_too_small` | engines/inject-budget.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `followup-hold` | engines/spotlight.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `foreshadow-erupted` | engines/foreshadow-germination.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `foreshadowGermination-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `forgery-detected` | engines/cognitive-poisoning.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `formula-off` | engines/fate.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `frame-evicted` | engines/floor-snapshot.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `frozen` | engines/tempo.js, engines/temporal-lock.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `future-event` | engines/parallel-events.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `gear-engine-unavailable` | engines/research-closure.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `gear-not-ready` | engines/research-closure.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `gearWear-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `geoTracker-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `good-standing` | engines/credit-ledger.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `group-disabled` | engines/narrative-dice.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `group-distrust-blocked` | engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `groupGuard-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `guarantee-not-active` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `guarantee-not-found` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `gun-already-fired` | engines/dramatic-tension.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `hand-edited-conflict` | engines/worldbook.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `handover-closed` | engines/social-legacy.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `handover-not-found` | engines/institutional-inertia.js, engines/social-legacy.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `hazard-below-threshold` | engines/environment-interference.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `hazard-not-active-in-place` | engines/environmental-hazard.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `hazard-record-not-found` | engines/environmental-hazard.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `health-capacity-prohibited` | engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `healthPreflight-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `helper-schedule-conflict` | engines/family-ops.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `helper-traveling` | engines/family-ops.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `high-vigilance` | engines/life.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `housing-capacity-exhausted` | engines/demographic-flow.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `id-already-registered` | engines/care-chain.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `identical` | engines/masks.js, engines/probe-write.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `identityMatch-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `ideologyMemetics-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `incident-not-found` | engines/aftermath-impact.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `init` | render/inject.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `inlineTags-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `inst-not-available` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `inst-proposal-failed` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `institutionalSchism-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `insufficient-basis` | engines/shared-awareness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `insufficient-centrifugal-force` | engines/faction-schism.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `insufficient-contrib` | engines/org.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `insufficient-contribution-priority` | engines/commons-governance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `insufficient-evidence-cannot-execute` | engines/judicial-inquest.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `insufficient-merit-rejected` | engines/bureaucracy-ascension.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `insufficient-occurrences` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `insufficient-scrap` | engines/environmental-capacity.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `insufficient-skill` | engines/research-closure.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `insufficient-treasury` | engines/family-ops.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `insufficient-weight-for-prime-directive` | engines/cascade-bus.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `insufficient_cosmic_or_geological_disturbance` | engines/epoch-tide.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `insufficient_funds` | engines/personal-inventory.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `intercepted-by-physiological-circuit-breaker` | engines/motive-arbitration.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `interestFace-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `interrogationTell-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `interrupt-unavailable` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-actors` | engines/rivalry.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-amount` | engines/environmental-capacity.js, engines/personal-inventory.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-arbitration-input` | engines/motive-arbitration.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-bribe-amount` | engines/covert-espionage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-capacity` | engines/disaster-evacuation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-claim-amount` | engines/risk-pooling.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-conflict-intent` | engines/spatial-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-data` | engines/playable-blueprint.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-default-amount` | engines/collateral-rupture.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-disaster-kind` | engines/disaster-evacuation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-duration` | engines/environmental-hazard.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-favored-group` | engines/role-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-flow-type` | engines/demographic-flow.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-hazard-type` | engines/environmental-hazard.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-kind` | engines/eccentric-threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-layer` | engines/cascade-bus.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-outcome` | engines/custom-lax.js, engines/public-agenda.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-participants` | engines/whisper-backchannel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-path` | engines/institutional-inertia.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-ratio-sum` | engines/family-ops.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-recovery-points` | engines/environmental-hazard.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-slot` | engines/labor-schedule.js, engines/routine-pacing.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-solution` | engines/labor-schedule.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-stance` | engines/role-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-status-transition` | engines/foreshadow-tree.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-subtext-pack` | engines/subtext-tension.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-task-def` | engines/action-methods.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid-throughput` | engines/spatial-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `invalid_target` | engines/personal-inventory.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `judge-not-configured` | direction/oracle.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `judicialInquest-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `knowers-full` | engines/enigma.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `knowledge-already-exists` | engines/knowledge-practice.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `knowledge-not-found` | engines/knowledge-practice.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `knowledgePractice-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `laborSchedule-missing` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `layout-not-declared` | engines/phase-transition.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `ledger-throw` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `legacy-not-found` | engines/social-legacy.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `length-or-empty` | actors/registry.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `lenient` | engines/beat.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `lens-apply-threw` | engines/narrative-lens.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `liaison-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `lifecycle-missing` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `livingWorld-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `local-grid-absent` | engines/spatial-bridge.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `locked` | engines/flashbulb-lock.js, engines/fondness.js, engines/userlock.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `major-gate` | engines/warrant.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `maritimeNavigation-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `max-methods-exceeded` | engines/action-methods.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `memory-transplanted` | engines/branch-transplant.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `merged` | engines/portal.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `metabolism-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `method-not-available` | engines/action-methods.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `microclimatePhase-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `migration-not-found` | engines/demographic-flow.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-action-key` | engines/action-cost-feedback.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-action-or-spyId` | engines/covert-espionage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-actor-a` | engines/social-encounter.js, engines/spatial-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-actor-b` | engines/social-encounter.js, engines/spatial-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-actor-id` | engines/anomaly-mutation.js, engines/autobiography-epiphany.js, engines/disaster-evacuation.js, engines/environmental-hazard.js, engines/spatial-conflict.js, engines/tactical-combat.js, engines/universal-routine.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-actor-name` | actors/observe.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-actors` | engines/subtext-tension.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-anchor-relation` | actors/observe.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-answer` | engines/threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-article-fields` | engines/periodical-ideology.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-asset-id` | engines/commons-governance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-borrower` | engines/collateral-rupture.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-candidate-actor` | engines/sanctuary-scramble.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-caregiver` | engines/care-chain.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-cause` | engines/beast-bond.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-channel` | engines/call-timeline.js, engines/degrade-audit.js, engines/model-catalog.js, engines/model-pin.js, engines/model-receipt.js, engines/token-budget.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-charName` | engines/spatial-topology.js, engines/transit-scheduler.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-characterId` | engines/metabolism-clock.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-charter-id` | engines/institutional-inertia.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-chokepoint-id` | engines/spatial-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-claim-id` | engines/risk-pooling.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-claimant` | engines/commons-governance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-combatants` | engines/tactical-combat.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-commitment-id` | engines/care-chain.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-compensation` | engines/aftermath-impact.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-conflict-id` | engines/role-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-contributor` | engines/commons-governance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-coverage` | engines/appearance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-delayed` | engines/causal.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-destination` | engines/supply-choke.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-deviation-kind` | engines/universal-routine.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-disaster-id` | engines/disaster-evacuation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-disinformation-params` | engines/covert-espionage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-divergent-action` | engines/counterfactual-sandbox.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-effect-id` | engines/aftermath-impact.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-endpoint` | engines/spatial-topology.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-epicenter` | engines/disaster-evacuation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-epiphany-fields` | engines/autobiography-epiphany.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-event-id` | engines/faction-chronicle.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-fact` | engines/branch-transplant.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-failure-evidence` | engines/knowledge-practice.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-find` | render/purifier.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-foreshadow` | engines/foreshadow.js, engines/longline.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-fork-node` | engines/counterfactual-echo.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-fortress-id` | engines/siege-attrition.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-from-place` | engines/disaster-evacuation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-from-region` | engines/courier-dispatch.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-gate-proof` | engines/fondness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-gear-id` | engines/research-closure.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-group` | engines/public-agenda.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-group-id` | engines/role-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-handover-id` | engines/institutional-inertia.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-id-or-title` | engines/foreshadow-tree.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-incident-id` | engines/aftermath-impact.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-intent` | engines/liaison.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-knowledge-id` | engines/knowledge-practice.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-lead-text` | engines/eccentric-threads.js, engines/foreshadow-tree.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-leader` | engines/institutional-inertia.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-location` | engines/cataclysm-hazard.js, engines/covert-espionage.js, engines/environmental-occlusion.js, engines/epidemic-contagion.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-material-id` | engines/environmental-capacity.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-materials` | engines/service-network.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-model` | engines/model-catalog.js, engines/model-pin.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-node-id` | engines/ruin-mechanism.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-nodeId` | engines/spatial-topology.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-nodeId-or-type` | engines/spatial-trace.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-opposing-groups` | engines/role-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-org-id` | engines/bureaucracy-ascension.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-parameters` | engines/bureaucracy-ascension.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-params` | engines/epidemic-contagion.js, engines/idiosyncrasy.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-parent-faction` | engines/faction-schism.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-participants` | engines/liaison.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-party-a` | engines/dilemma-bargain.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-party-b` | engines/dilemma-bargain.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-path-summary` | engines/counterfactual-echo.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-patient-id` | engines/surgical-triage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-patient-or-procedure` | engines/surgical-triage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-place-id` | engines/disaster-evacuation.js, engines/environmental-hazard.js, engines/social-encounter.js, engines/spatial-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-plaintiff` | engines/commons-governance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-planter` | engines/cognitive-poisoning.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-pool-id` | engines/risk-pooling.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-practitioner` | engines/knowledge-practice.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-prerequisites` | engines/knowledge-practice.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-proposal-id` | engines/public-agenda.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-provider` | engines/care-chain.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-question` | engines/probe.js, engines/threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-rebel-leader` | engines/faction-schism.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-receipt` | engines/liaison.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-recipient` | engines/courier-dispatch.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-reform-type` | engines/institutional-schism.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-region` | engines/environment-interference.js, engines/rumor.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-region-id` | engines/ecosystem-predation.js, engines/institutional-schism.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-relic-id` | engines/civilization-relic.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-remedy-cost` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-required-engines` | engines/playable-blueprint.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-resolution` | engines/eccentric-threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-resource-kind` | engines/supply-choke.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-route-id` | engines/supply-choke.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-rumor-key` | engines/rumor-cognition.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-sanctuary-id` | engines/sanctuary-scramble.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-schedule-slot` | engines/research-closure.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-seed-id` | engines/foreshadow-germination.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-shelter-id` | engines/disaster-evacuation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-sound-event` | engines/lens-culling.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-source` | engines/intervention-meter.js, engines/shadow.js, engines/thread-sprout.js, engines/threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-source-branch` | engines/branch-transplant.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-source-evidence` | engines/public-agenda.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-source-or-nodes` | engines/aftermath-impact.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-span` | engines/tempo.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-specs` | engines/tech-lineage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-spy-identity` | engines/covert-espionage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-substitute` | engines/coop.js, engines/family-ops.js, engines/labor-schedule.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-subtext-fields` | engines/subtext-tension.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-suspect-id` | engines/interrogation-tell.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-taboo-fields` | engines/city-folklore.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-target-actor` | engines/cognitive-poisoning.js, engines/foreshadow-germination.js, engines/rumor-cognition.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-target-asset` | engines/covert-espionage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-target-room` | engines/spatial-acoustics.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-thread` | engines/threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-trace-item` | engines/lens-culling.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-venue` | engines/local-grid.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-violator` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-ward` | engines/care-chain.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-warrant-id` | engines/judicial-inquest.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-worker` | engines/environmental-capacity.js, engines/service-network.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `missing-zone` | engines/local-grid.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `model-drift` | engines/model-pin.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `modelink-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `module-missing` | engines/arc-guide-bridge.js, engines/branch-diff.js, engines/collab.js, engines/exit-rite.js, engines/faction-graph.js, engines/offline-return.js, engines/pending-center.js, engines/reader-surface.js, engines/refine-bridge.js, engines/relation-temp.js, engines/supply-chain.js, engines/tool-diag.js, engines/world-graph.js, engines/world-snapshot.js, ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `moodGlide-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `moralDilemma-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `mundane-environment-no-corruption` | engines/anomaly-mutation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `name-required` | engines/routine-pacing.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `nav-module-missing` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `near-dup` | engines/fate.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `need-two-participants` | engines/shared-awareness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `negative-span` | engines/tempo.js, engines/temporal-lock.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-active-chapter` | engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-active-conversation` | engines/spatial-acoustics.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-actors-in-scene` | engines/liaison.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-archive-found` | engines/faction-chronicle.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-available-shelters-with-capacity` | engines/disaster-evacuation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-back` | ui/panel-nav.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-basis` | engines/branch-diff.js, engines/liaison.js, engines/threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-bids` | engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-body` | ui/panel-fold.js, ui/panel-nav.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-cache` | engines/model-catalog.js, engines/prefix-replay-cache.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-candidates` | engines/identity-match.js, engines/opinion.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-capacity` | engines/survival.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-cast` | engines/director-redline.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-change` | engines/arc-phase.js, engines/branch-diff.js, engines/floor-settle.js, engines/shadow.js, actors/registry.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-channel` | engines/ensemble.js, engines/opinion.js, engines/polish.js, engines/rewriter.js, actors/profile.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-characters` | engines/offstage-life.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-chat` | core/settle-guard.js, engines/chatcache.js, engines/choice-board.js, engines/director-plan-log.js, ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-combat-clash-data` | engines/tactical-combat.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-companion` | engines/wb-inject.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-conclusion` | engines/channel-probe.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-debt` | engines/org.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-declared-compatibility` | engines/tech-lineage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-doc` | engines/choice-board.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-document` | engines/map-editor.js, engines/map-generator.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-dual-obligation` | engines/role-conflict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-edge` | engines/relation-graph.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-epoch-store` | engines/epochal-transition.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-estate-to-inherit` | engines/family-ops.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-facts` | engines/epistemic-mask.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-hazard-store` | engines/cataclysm-hazard.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-host` | engines/session.js, render/inject.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-id` | engines/community-note.js, engines/dream.js, engines/preset-world.js, render/purifier.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-idiosyncrasies` | engines/idiosyncrasy.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-idle-characters` | engines/spotlight.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-infection-source` | engines/epidemic-contagion.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-input-el` | engines/choice-board.js, render/theater.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-items` | engines/channel-probe.js, engines/inject-tier.js, engines/reader-inject-tier.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-knowledge-or-skill` | engines/tech-lineage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-merit` | engines/karma.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-message` | engines/choice-board.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-name` | engines/beat-mask.js, engines/char-forge.js, engines/motif.js, engines/parallel-world.js, engines/power-anchor.js, engines/userlock.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-offstage-record` | engines/stage-presence.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-outbreak` | engines/epidemic-contagion.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-page` | ui/panel-nav.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-page-table` | ui/panel-nav.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-pending` | engines/bargain-session.js, engines/beat-ledger.js, engines/choice-board.js, engines/director-review.js, engines/fondness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-prior-memory-in-group` | engines/social-legacy.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-progress` | engines/beat.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-record` | engines/director-plan-log.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-rules` | render/purifier.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-search-face` | ui/assistant.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-send-el` | engines/choice-board.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-shadow` | engines/shadow.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-signature` | engines/portal.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-slot-available` | engines/labor-schedule.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-snapshot` | engines/world-briefing.js, render/inject.js, ui/panel-fold.js, ui/panel-nav.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-stale-subkeys` | core/settings-bus.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-storage` | core/settings-bus.js, engines/checkpoints.js, render/inject.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-such-unit` | engines/family.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-terms` | ui/assistant.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-th` | engines/outline-inject.js, engines/wb-inject.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-time-word` | engines/calendar.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no-volume` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no_inventory` | engines/personal-inventory.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `no_sources` | engines/timeline.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `nodeList-must-be-array` | engines/spatial-topology.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `nodes-full` | engines/spatial-topology.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `non-positive-delta` | engines/fondness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `none` | engines/commission.js, engines/inject-tier.js, engines/operations.js, engines/parallel-world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-a-participant` | engines/shared-awareness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-a-practitioner` | engines/tech-lineage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-approved-by-inst` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-array` | core/evict.js, engines/arc-guide-bridge.js, engines/beat-mask.js, engines/storyclock.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-assigned` | actors/registry.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-at-cap` | engines/fondness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-available` | engines/service-network.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-blocked` | engines/terrain-hazard.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-defaulted` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-enabled` | core/settings-bus.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-enrolled-prior-to-disaster` | engines/risk-pooling.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-in-progress` | engines/tech-lineage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-interrupted` | engines/labor-schedule.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-mounted` | engines/lonsha-reader.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-offstage` | engines/offstage-life.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-on-desk` | engines/write-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-open` | core/boot-report.js, engines/bargain-session.js, engines/threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-pending` | engines/hazard.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-pinned` | engines/model-pin.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-proposed` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-recorded` | engines/player-knowledge.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-resolved` | engines/threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-under-review` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `not-undoable` | engines/fondness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `nothing-held` | engines/portal.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `nothing-to-offset` | engines/karma.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `oath-not-found` | engines/legacy-oath.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `observeSlice-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `occluded-in-secret-pocket-or-hidden-layer` | engines/lens-culling.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `off-step` | engines/fondness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `offstageLife-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `ok` | engines/address-form.js, engines/aging.js, engines/arc-settle.js, engines/auto-hide.js, engines/backstage-tone.js, engines/beat.js, engines/community-note.js, engines/compare.js, engines/continuity-guard.js, engines/controllability.js, engines/coordinate.js, engines/cost-guard.js, engines/credit-ledger.js, engines/deep-clean.js, engines/dream.js, engines/elapsed-evidence.js, engines/elsewhere.js, engines/epistemic-view.js, engines/etiquette.js, engines/exit-rite.js, engines/fate.js, engines/finale.js, engines/floor-order.js, engines/floor-settle.js, engines/floor-snapshot.js, engines/habit-tell.js, engines/identity-ledger.js, engines/interest-face.js, engines/interrupt-cost.js, engines/length-policy.js, engines/lingqi.js, engines/livelihood.js, engines/lonsha-reader.js, engines/loose-ends.js, engines/memory-tiers.js, engines/modelink.js, engines/narrative-preset.js, engines/noesis.js, engines/observe-slice.js, engines/outcome-dice.js, engines/outline-inject.js, engines/overhear-split.js, engines/past-life.js, engines/path-echo.js, engines/plot-gauge.js, engines/portal.js, engines/posthumous.js, engines/prefilter-gate.js, engines/price-voice.js, engines/quiet-round.js, engines/reasoning-strip.js, engines/redact-layer.js, engines/rehearsal.js, engines/relation-graph.js, engines/reputation-after.js, engines/scope-tag.js, engines/solo-voice.js, engines/spotlight.js, engines/stall.js, engines/story-rhythm.js, engines/tension-wakeup.js, engines/toxic-metabolism.js, engines/vitals.js, engines/whisper-backchannel.js, engines/world-bounds.js, engines/world-brief.js, engines/world-clock.js, engines/world-loop-log.js, engines/world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `opportunity-closed` | engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `opportunity-not-found` | engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `order-not-found` | engines/tech-lineage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `orphan-recovery` | core/store.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `out-of-earshot` | engines/rumor-cognition.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `out_of_service` | engines/transit-scheduler.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `outbid-or-slots-full` | engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `outfit-clash` | engines/appearance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `over-cap` | engines/fondness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `over-pace` | engines/tempo.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `over_budget` | engines/inject-budget.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `overdue-present` | engines/credit-ledger.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `overlap` | engines/affect.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `owner-unavailable` | engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `pact-not-found` | engines/shared-awareness.js, engines/social-legacy.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `parallelEvents-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `parse-fail` | render/purifier.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `passage-blocked` | engines/demographic-flow.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `passthrough` | engines/coordinate.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `payroll-throw` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `pending-dispatched` | engines/courier-dispatch.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `pending-full` | engines/inst.js, engines/spotlight.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `pending-threw` | engines/choice-board.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `pendingCenter-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `pending_dropped` | engines/horizon.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `perceptionManipulation-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `periodicalIdeology-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `permit-missing` | engines/service-network.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `person-already-traveling` | engines/demographic-flow.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `person-not-found` | engines/path-echo.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `person-traveling` | engines/action-desk.js, engines/labor-schedule.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `personalInventory-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `phaseTransition-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `physical_anchor_permanently_lost` | engines/dramatic-tension.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `pinned_over_budget` | engines/inject-budget.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `place-not-found` | engines/service-network.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `place-not-registered` | engines/environmental-hazard.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `plan-missing` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `platitude_blocked` | engines/subtext-tension.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `player-cancel` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `pool-already-exists` | engines/risk-pooling.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `pool-closed` | engines/risk-pooling.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `pool-full` | engines/quota.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `pool-insolvent` | engines/risk-pooling.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `pool-not-found` | engines/risk-pooling.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `portal_locked` | engines/spatial-topology.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `portal_sealed` | engines/spatial-topology.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `portals-full` | engines/spatial-topology.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `powerAnchor-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `precedent-not-found` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `prerequisite-open` | engines/life.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `preset-unconfigured` | engines/routine-pacing.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `privilege-suspended` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `probe-build-threw` | engines/channel-probe.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `probe-disabled` | engines/channel-probe.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `probe-judge-threw` | engines/channel-probe.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `probe-threw` | engines/evidence-board.js, engines/lonsha-reader.js, engines/model-fingerprint.js, engines/perf-trace.js, engines/player-reckon.js, engines/story-loop.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `project-already-exists` | engines/coop.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `project-not-active` | engines/coop.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `project-not-found` | engines/action-desk.js, engines/coop.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `project-suspended` | engines/coop.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `project-terminal` | engines/coop.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `projected` | engines/rumor-cognition.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `promise-not-found` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `promise-not-found-or-inactive` | engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `proposal-already-exists` | engines/public-agenda.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `proposal-not-found` | engines/public-agenda.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `psycheTrauma-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `pyroTelecom-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `rand-unavailable` | engines/dice-den.js, engines/hazard.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `rational-immunity-contentment` | engines/ideology-memetics.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `rational-immunity-enlightened` | engines/ideology-memetics.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `read-back-failed` | core/settings-bus.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `read-failed` | core/settings-bus.js, core/store.js, engines/gen-gate.js, engines/outline-inject.js, engines/preset-world.js, engines/relation-temp.js, engines/rule-pack.js, engines/worldbook.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `readback-failed` | core/store.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `ready` | engines/life.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `rec-ambiguous` | ui/panel-nav.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `rec-not-rendered` | ui/panel-nav.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `receipt-capacity` | engines/liaison.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `receipt-not-terminal` | engines/liaison.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `receipt-unrelated` | engines/liaison.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `reconcile-throw` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `record-not-found` | engines/demographic-flow.js, engines/path-echo.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `recoverAction-missing` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `reenter` | engines/portal.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `reform-enacted` | engines/institutional-schism.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `region-missing` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `registry-missing` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `relate-absent` | engines/spatial-bridge.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `relationGraph-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `relic-not-found` | engines/civilization-relic.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `remove-threw` | core/store.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `repair-limit` | engines/beat.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `replaced` | engines/lingqi.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `reschedule-conflict` | engines/labor-schedule.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `researchClosure-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `resource-missing` | engines/life.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `resource-not-found` | engines/environmental-capacity.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `resume-slot-conflict` | engines/labor-schedule.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `resume-unavailable` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `retrieval-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `retrofit-not-found` | engines/tech-lineage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `revivable` | core/settings-bus.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `riskPooling-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `room-empty-or-quiet` | engines/spatial-acoustics.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `room_partition` | engines/environmental-occlusion.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `roster-throw` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `route-threw` | engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `routine-disrupted-sheltered` | engines/environment-interference.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `ruin-already-collapsed` | engines/ruin-mechanism.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `ruinMechanism-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `rule-not-active` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `rule-not-found` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `rule-violation` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `rumorCognition-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `rupture-enacted` | engines/collateral-rupture.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `same-borrower-guarantor` | engines/collateral-rupture.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `same-day` | engines/era-cycle.js, engines/vitals.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `same-gear` | engines/tempo.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `same-layer` | engines/temperament.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `same-origin-destination` | engines/demographic-flow.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `same-party` | engines/dilemma-bargain.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `same-person` | engines/bonds.js, engines/event-collision.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `same-planter-target` | engines/cognitive-poisoning.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `same-tier` | engines/memory-tiers.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `sample-not-found` | engines/playable-blueprint.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `sanctuaryScramble-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `sated-beasts-repelled-by-fire` | engines/ecosystem-predation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `scene-capacity` | engines/liaison.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `sceneFlow-missing` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `sceneNarrative-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `sceneSlice-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `schedule` | engines/life.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `schedule-busy` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `schedule-engine-unavailable` | engines/research-closure.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `schedule-threw` | engines/agency.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `scheduled-elsewhere` | engines/plan.js, engines/world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `scramble-completed` | engines/sanctuary-scramble.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `secret-protected` | engines/rumor.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `secret-protected-cross-region` | engines/rumor.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `sediment-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `seed-not-matured` | engines/foreshadow-germination.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `self-guarantee-invalid` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `self-loop-or-missing-end` | engines/relation-graph.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `self-pair` | engines/shadow.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `self-road` | engines/world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `self-transfer` | engines/labor-schedule.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `send-threw` | engines/choice-board.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `service-not-provided` | engines/service-network.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `serviceNetwork-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `settle-` | engines/dream.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `settle-throw` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `severity-out-of-range` | engines/disaster-evacuation.js, engines/environmental-hazard.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `shadow-closed` | engines/shadow.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `sharedAwareness-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `shelter-not-found` | engines/disaster-evacuation.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `siegeAttrition-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `situation-unavailable` | engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `slot-conflict` | engines/labor-schedule.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `slots-exhausted` | actors/registry.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `socialEncounter-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `socialLegacy-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `spatialAcoustics-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `spatialConflict-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `spatialTrace-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `split-target-conflict` | engines/labor-schedule.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `split-unavailable` | ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `spy-captured-cannot-act` | engines/covert-espionage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `spy-not-found` | engines/covert-espionage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `stable-supply-no-shock` | engines/economy.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `stage-off` | engines/fondness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `stage-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `stagePresence-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `staged-still-present` | core/store.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `stale` | engines/backstage.js, engines/defer-token.js, engines/director-review.js, engines/eco-audit.js, engines/stale-guard.js, engines/tolerance.js, render/inject.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `stale-event` | engines/era-cycle.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `stale-proposal` | engines/fondness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `stealthInfiltration-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `step-too-large` | engines/gauge.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `store-` | engines/parallel-world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `store-fail` | engines/parallel-world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `store-threw` | engines/anonymous-mass.js, engines/coincidence-budget.js, engines/consequence-interest.js, engines/crowd-contagion.js, engines/director-plan-log.js, engines/flashbulb-lock.js, engines/idle-fill.js, engines/jargon-debt.js, engines/mass-memory.js, engines/memory-conflict.js, engines/memory-entropy.js, engines/nostalgia-bias.js, engines/pacing-fatigue.js, engines/player-clue.js, engines/player-contra.js, engines/player-deadline.js, engines/player-debt.js, engines/player-deck.js, engines/player-echo.js, engines/player-fade.js, engines/player-gift.js, engines/player-goal.js, engines/player-grudge.js, engines/player-hypo.js, engines/player-index.js, engines/player-keepsake.js, engines/player-leak-map.js, engines/player-lesson.js, engines/player-map-note.js, engines/player-mood.js, engines/player-note.js, engines/player-oath.js, engines/player-praise.js, engines/player-provenance.js, engines/player-question.js, engines/player-rumor-heard.js, engines/player-secret.js, engines/player-self-view.js, engines/player-silence.js, engines/player-stake.js, engines/player-supply.js, engines/player-taboo.js, engines/player-todo.js, engines/player-two-tell.js, engines/player-unknowns.js, engines/player-unspoken.js, engines/player-window.js, engines/player-wish.js, engines/protagonist-gravity.js, engines/reader-attention.js, engines/reader-confusion.js, engines/reader-inject-tier.js, engines/reader-load.js, engines/reader-memory.js, engines/recall-cue.js, engines/record-decay.js, engines/reward-lag.js, engines/rumor-weather.js, engines/spatial-topology.js, engines/stranger-face.js, engines/testimony-drift.js, engines/thread-visibility.js, engines/time-density.js, engines/witness-pool.js, engines/world-promise.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `store-unavailable` | engines/act.js, engines/action-desk.js, engines/affect.js, engines/affection-decay.js, engines/appearance.js, engines/appointment.js, engines/arc-guide-bridge.js, engines/atlas.js, engines/autobiography-epiphany.js, engines/bargain-session.js, engines/beast-bond.js, engines/beast-will.js, engines/beat-ledger.js, engines/beat-mask.js, engines/beat-report.js, engines/binding.js, engines/bonds.js, engines/calendar-custom.js, engines/canon.js, engines/care-chain.js, engines/causal.js, engines/checkpoints.js, engines/chrono.js, engines/city-folklore.js, engines/collab.js, engines/commons-governance.js, engines/contraband.js, engines/coop.js, engines/custom-lax.js, engines/economy.js, engines/enigma.js, engines/era-cycle.js, engines/era-shift.js, engines/events.js, engines/evolution.js, engines/faction-chronicle.js, engines/family.js, engines/fondness.js, engines/foreshadow-tree.js, engines/foreshadow.js, engines/freight.js, engines/gen-timing.js, engines/haul-risk.js, engines/hazard.js, engines/human-realism.js, engines/idiosyncrasy.js, engines/inheritance-event.js, engines/injury-state.js, engines/insolvency.js, engines/inst.js, engines/institution-repair.js, engines/institutional-inertia.js, engines/intel.js, engines/intervention-meter.js, engines/karma.js, engines/knowledge-practice.js, engines/labor-schedule.js, engines/ladder.js, engines/legacy-oath.js, engines/liaison.js, engines/life.js, engines/lifeline.js, engines/longline.js, engines/lost-and-found.js, engines/marginal.js, engines/masks.js, engines/meme-contagion.js, engines/memory-wear.js, engines/mend.js, engines/mood-glide.js, engines/motif.js, engines/offline-return.js, engines/offline-tick.js, engines/offstage-life.js, engines/one-shot-mod.js, engines/operations.js, engines/opportunity.js, engines/org.js, engines/parallel-events.js, engines/payoff-deadline.js, engines/periodical-ideology.js, engines/persona-anchor.js, engines/perspective-lock.js, engines/phone-bridge.js, engines/plan.js, engines/power-anchor.js, engines/probe.js, engines/public-agenda.js, engines/pursuit-chain.js, engines/quota.js, engines/region.js, engines/rehearsal.js, engines/research-closure.js, engines/research.js, engines/rhythm-loop.js, engines/risk-pooling.js, engines/role-conflict.js, engines/routine-pacing.js, engines/rumor.js, engines/schism-seats.js, engines/sediment.js, engines/session.js, engines/shadow.js, engines/shared-awareness.js, engines/social-encounter.js, engines/social-legacy.js, engines/spotlight.js, engines/stage-presence.js, engines/stage.js, engines/story-tone.js, engines/story-window.js, engines/survival.js, engines/temperament.js, engines/tempo.js, engines/temporal-lock.js, engines/terrain-hazard.js, engines/threads.js, engines/tolerance.js, engines/userlock.js, engines/warrant.js, engines/weather.js, engines/world-blueprint.js, engines/world-bridge.js, engines/world-seed.js, engines/world-snapshot.js, engines/world.js, actors/observe.js, ui/panel.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `story-choice-unavailable` | engines/choice-board.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `storyChoice-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `storyLoop-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `storyTone-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `storylineAdvance-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `stray` | engines/beat.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `stress-below-threshold` | engines/counterfactual-echo.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `stringify-failed` | core/settings-bus.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `strip-empty` | engines/compare.js, engines/modelink.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `substitute-conflict` | engines/family-ops.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `substitute-traveling` | engines/family-ops.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `subtextTension-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `sufficient_resources_or_alternative_path_exists` | engines/moral-dilemma.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `supplyChain-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `supplyChoke-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `surgicalTriage-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `taboo_violated` | engines/city-folklore.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `tacticalCombat-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `target-already-full` | engines/action-methods.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `target-entry-missing-on-rollback` | engines/worldbook.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `target-has-conflict` | engines/labor-schedule.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `target-not-found` | engines/action-methods.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `target-order-not-found` | engines/action-methods.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `target-order-paused` | engines/action-methods.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `target-traveling` | engines/custom-lax.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `tempo-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `temporalLock-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `tentative-belief` | engines/epistemic-view.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `terrainHazard-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `theme-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `thread-not-found` | engines/eccentric-threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `thread-terminal` | engines/threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `threshold-not-met` | engines/idiosyncrasy.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `throw` | engines/backstage.js, engines/offline-return.js, engines/production.js, engines/supply-chain.js, direction/oracle.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `thrown` | engines/lonsha-reader.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `tide-not-fever` | engines/periodical-ideology.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `tie` | engines/backstage-tone.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `tie-conflict` | engines/world-clock.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `time-unconfigured` | engines/routine-pacing.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `toll-required` | engines/service-network.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `too-long` | engines/binding.js, engines/calendar-custom.js, engines/canon.js, engines/chrono.js, engines/epistemic-mask.js, engines/rehearse.js, engines/temporal-lock.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `too-many-coverage` | engines/appearance.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `too-many-open` | engines/consequence-schedule.js, engines/credit-ledger.js, engines/interlude.js, engines/letter-post.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `too-many-pieces` | engines/sentence-split.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `too-soon` | engines/beat-report.js, engines/gen-gate.js, engines/hazard.js, engines/rhythm-loop.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `top` | engines/gauge.js, engines/ladder.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `top-role` | engines/org.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `top-stage` | engines/fondness.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `topology-absent` | engines/spatial-bridge.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `toxicMetabolism-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `tradition-not-found` | engines/tech-lineage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `training-engine-unavailable` | engines/research-closure.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `transact-failed` | engines/cataclysm-hazard.js, engines/covert-espionage.js, engines/eccentric-threads.js, engines/epidemic-contagion.js, engines/epochal-transition.js, engines/offstage-life.js, engines/stage-presence.js, engines/surgical-triage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `transaction-rejected` | engines/human-realism.js, engines/offstage-life.js, engines/routine-pacing.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `travelDesk-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `tree-not-found` | engines/foreshadow-tree.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `trigger-fired` | engines/temperament.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `trusted-person` | engines/life.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `tx-refused` | engines/anonymous-mass.js, engines/coincidence-budget.js, engines/consequence-interest.js, engines/crowd-contagion.js, engines/director-plan-log.js, engines/flashbulb-lock.js, engines/idle-fill.js, engines/jargon-debt.js, engines/mass-memory.js, engines/memory-conflict.js, engines/memory-entropy.js, engines/nostalgia-bias.js, engines/pacing-fatigue.js, engines/player-clue.js, engines/player-deadline.js, engines/player-debt.js, engines/player-echo.js, engines/player-gift.js, engines/player-goal.js, engines/player-grudge.js, engines/player-hypo.js, engines/player-keepsake.js, engines/player-leak-map.js, engines/player-lesson.js, engines/player-map-note.js, engines/player-mood.js, engines/player-note.js, engines/player-oath.js, engines/player-praise.js, engines/player-provenance.js, engines/player-question.js, engines/player-rumor-heard.js, engines/player-secret.js, engines/player-self-view.js, engines/player-silence.js, engines/player-stake.js, engines/player-supply.js, engines/player-taboo.js, engines/player-todo.js, engines/player-two-tell.js, engines/player-unknowns.js, engines/player-unspoken.js, engines/player-window.js, engines/player-wish.js, engines/protagonist-gravity.js, engines/reader-attention.js, engines/reader-confusion.js, engines/reader-inject-tier.js, engines/reader-load.js, engines/reader-memory.js, engines/recall-cue.js, engines/record-decay.js, engines/reward-lag.js, engines/rumor-weather.js, engines/stranger-face.js, engines/testimony-drift.js, engines/thread-visibility.js, engines/time-density.js, engines/witness-pool.js, engines/world-promise.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `type-conflict` | core/store.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `ui-missing` | ui/settings.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `ui-module-missing` | ui/panel-nav.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unauthorized-practice` | engines/knowledge-practice.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unaware-blindspot-cannot-parry` | engines/tactical-combat.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unaware-of-outcome` | engines/path-echo.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unaware-of-topic` | engines/epistemic-view.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unbound` | engines/floor-snapshot.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `uncontrolled-hemorrhage-stabilization-required` | engines/surgical-triage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `undercurrentCalendar-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unhandled-obligations` | engines/demographic-flow.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `uninformed` | engines/epistemic-view.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unit-not-found` | engines/family-ops.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `universalRoutine-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-attr` | engines/fate.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-basis` | engines/threads.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-draft` | engines/modelink.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-floor` | engines/floor-snapshot.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-group` | engines/narrative-dice.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-key` | engines/memory-tiers.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-person` | engines/action-desk.js, engines/economy.js, engines/elsewhere.js, engines/player-knowledge.js, engines/vitals.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-place` | engines/aftermath.js, engines/plan.js, engines/region.js, engines/world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-prereq-type` | engines/research-closure.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-round` | engines/call-timeline.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-site` | core/evict.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-solution` | engines/coop.js, engines/family-ops.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-spot` | engines/local-grid.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-task` | engines/action-methods.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-thread` | engines/dream.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-venue` | engines/local-grid.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-volume` | engines/dream.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unknown-zone` | engines/local-grid.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unlocked` | engines/temporal-lock.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unmet-env-conditions` | engines/tech-lineage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unparseable` | core/store.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unqualified-master` | engines/tech-lineage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unreachable` | engines/act.js, engines/intel.js, engines/route-recompute.js, engines/world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unrecognized-material` | engines/environmental-capacity.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unregistered-setting` | core/store.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unrepairable` | engines/beat.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unrouted` | engines/lingqi.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unsafe-expr` | engines/fate.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unskilled-reader` | engines/tech-lineage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unspecified` | engines/length-policy.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unsubstantiated-bluff-refused` | engines/interrogation-tell.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unsupported` | engines/action-desk-routes.js, engines/living-world.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unsupported-format-rejected` | engines/playable-blueprint.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unsupported-procedure` | engines/surgical-triage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `unsupported-spy-action` | engines/covert-espionage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `updated` | engines/body-anatomy.js, engines/dream.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `variant-not-found` | engines/tech-lineage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `variant-unconfirmed` | engines/tech-lineage.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `veracityArbitration-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `verbatim-broken` | engines/epistemic-mask.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `verify` | core/store.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `vital-exhaustion-blocked` | engines/action-desk.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `warrant-not-active` | engines/judicial-inquest.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `warrant-not-found` | engines/judicial-inquest.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `wear-failed` | engines/action-methods.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `whisperBackchannel-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `within-lock` | engines/temporal-lock.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `worldChanges-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `worldClock-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `worldGraph-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `worldHealth-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `worldLab-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `worldSnapshot-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `write` | core/store.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `write-fail` | engines/choice-board.js, actors/registry.js, render/theater.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `writeDesk-unavailable` | engines/action-desk-routes.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |
| `zone-unsolved` | engines/local-grid.js, engines/spatial-bridge.js | 存量未分类（v2.97.0 基线）；接上见证或列入死表即回收到前两档 |

