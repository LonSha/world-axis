#!/usr/bin/env node
// WorldAxis tests/reject-v2780.js — 拒收码见证表（v2.78.0 第十二面）
//
// 「见证」不是声称，是可执行事实：runWitness(WA) 用产品真 API 把每个码跑出来。
//   某条若不再产出自己的码（行为被改），它会被如实记进 missing，由门禁红灯。
//
// 依赖注入：本文件不自己装产品，调用方传已装好的 WA。
'use strict';

// ── 死表：已证不可达（带可复算的前提锚点）──
//   存在但跑不到的码，要么把它变可达，要么明记为不可达并钉住它为何不可达。
//   不能静默留着——从未被观察过的码，下一次被改成别的意思也没人知道。
const DEAD = {
  // ── v2.648.0（V37 B6）：payoff-deadline 的「第三档空结果」在结构上不可达 ────
  //   为什么不删：它是 deadline() 里唯一一档「既没设成、也没跳过」的兜底，
  //   若哪天 targets 的构造被改（比如允许 all:true 时按 status 预过滤），
  //   它就会立刻复活成真话；留着并钉住前提，比删掉更安全。
  'nothing-to-set': {
    anchor: "(skipped.length ? skipped[0].reason : 'nothing-to-set')",
    why: 'engines/payoff-deadline.js deadline() 的兜底档：走到该行时 targets 必非空（空则已 unknown-seed 返回），而每条 target 要么进 set、要么进 skipped ⇒ 两者不可能同时为空'
  },
  // ── v2.648.0（V37 B5）：三个新引擎里**结构不可观测**的四个码 ─────────────
  //   为什么不可观测、而不是「没写见证」：它们的 reason 只落在内部 key 里，
  //   产品面从不把它透传出去 —— 调用方拿到的是 ok:false 或 null 分，读不到「为什么」。
  //   按本表纪律：不删、只登记并钉住前提；哪天有人把它们接进返回体，anchor 就会失效，
  //   门禁以 deadLeak 叫醒。
  'no-taboo': {
    anchor: "let landed = { ok: false, reason: 'no-taboo' };",
    why: 'engines/era-shift.js tabooColumn 的兜底初值；EPOCHS 四个纪元的 taboo 全部有值，产品面无分支能产出它'
  },
  'lock-absent': {
    anchor: "return { ok: false, reason: 'lock-absent', fit: 0 };",
    why: 'engines/event-collision.js lockFit 的缺席分支；reason 只留在 keyOf 的内部 key 上，collide/order 的返回体从不透传'
  },
  'floor-absent': {
    anchor: "return { ok: false, reason: 'floor-absent', score: null, top: null };",
    why: 'engines/event-collision.js rankOf 的缺席分支；score 为 null 时只影响排序，reason 不进返回体'
  },
  'floor-refused': {
    anchor: "return { ok: false, reason: 'floor-refused', score: null, top: null };",
    why: 'engines/event-collision.js rankOf 的拒收回执；同 floor-absent，只影响排序不透传'
  },
  // v2.647.0（V37 B2）：`livelihood-absent` —— **UI 分支的兜底初值，产品装载面不可达**。
  //   它出现在 ui/journal.js 的「打点」写成功之后：「世界写成功了，再记一笔账」。
  //   为什么不可达：`WA.livelihood.ledger` 在 engines/livelihood.js:266 的导出面上恒在
  //   （`ledger` 是六个导出之一），所以那个 `if` 的 else 分支在产品里永远走不到；
  //   而它**唯一的出口**是本地 toast（不透传任何返回值），连测试也拿不到它 ——
  //   与 v2.119 的 store-absent 同型（构造得出、观测不到）。
  //   注意它与 `threw` 的区别：`ledger` 真抛错时会被 catch 改写成 `threw`（那个码可观测，
  //   见 tests/player-action 的面）。所以这里登记的是「只有依赖整体缺席才会走到」的那一个。
  //   不删：它标记的是「这段回执对记账缺席也要说实话」这道防线；哪天有人把 WA.livelihood 拆走，
  //   anchor 会消失，门禁以 deadLeak 把这条叫醒。
  'livelihood-absent': {
    anchor: "let rec = { ok: false, reason: 'livelihood-absent' };",
    why: 'ui/journal.js 打点回执的兜底初值；WA.livelihood.ledger 在产品导出面恒在且该值只进本地 toast（不透传），产品面不可达'
  },
  // v2.409.0（跨参照物缝合批）：`not-in-text` —— **内部定位码，不是产品面出口码**。
  //   实测（tmp-probe：装载真 LOAD 后直接调 autoMinutes）：
  //     证据串不在原文里 ⇒ 返回 reason: 'evidence-not-in-text'（不是 not-in-text）；
  //     证据串为空       ⇒ 返回 reason: 'no-evidence'（也不是 not-in-text）。
  //   为什么：engines/elapsed-evidence.js:165 的 locate() 返回 not-in-text，但 autoMinutes
  //   在把它交出去之前做了 `out.reason = 'evidence-' + loc.reason`（同一处把 no-evidence
  //   拼成 evidence-no-evidence —— 而 no-evidence 能被见证到，是因为它在 :213 还有一条
  //   **独立的**直接赋值路径，那条不经过 locate()）。
  //   于是「产品面上 not-in-text 会不会出现」这个问题有确定答案：不会。按本表纪律，
  //   已证不可达的码**不删、只登记并钉住前提**；若哪天 locate() 的返回被直接透传出去，
  //   它的 anchor 就会消失，门禁会以 deadLeak 把它叫醒。
  'not-in-text': {
    anchor: "return { found: false, clause: '', reason: 'not-in-text' };",
    why: 'locate() 的内部定位码；autoMinutes 出口把它拼成 evidence-not-in-text，故产品面不可达'
  },

  // v2.119.0（拓展⑧/⑨）备查：`store-absent` 在**产品层**结构不可观测 ——
  //   它由三处 mutate 在「存储面没有 transact」时构造（world.js 的 mutate、causal /
  //   phone-bridge / act / liaison / coop 的同名出口），但**没有任何一个调用方透传这个返回值**：
  //   全仓 `return mutate(` 零命中，所有 mutate 调用点都是「事务外声明 out、事务回调里赋值」，
  //   事务失败时各自走自己的兜底码（store-unavailable / 各自的前置闸）。
  //   实测（/tmp/dbg_store6.js：保留 WA.exec、只摘掉 WA.store 的 transact）：
  //     world.dropBlock → store-unavailable（源码里的兜底字面量，不是 mutate 的）
  //     world.arrive / stop → store-unavailable
  //     world.addRoad → bad-minutes、world.addBlock → unknown-place（更早的前置闸先拦）
  //     causal.tick → ok:true nothing-to-do、phoneBridge.noteAction → store-unavailable
  //   ⇒ 那个 `{ok:false, reason:'store-absent'}` 永远进不了任何返回值，不可观测。
  //   （注：tests/perf-trace-v2102.js 锁的是 perf-trace 自己的 `kind:'store-absent'`，
  //    字段名是 kind 且在 perf-trace.js 内被直接 return —— 与这三处 mutate 无关。）
  //   不删：若将来某个调用方开始透传 mutate 的返回值，它是第一道防线；
  //   届时本门禁会以 deadLeak 提醒「该码可能复活」。
  // v2.407.0：`store-absent` **已出死表**（原 v2.119.0 条目，历史依据保留于此）。
  //   原结论只覆盖三处 mutate 的透传面：「存储面缺 transact 时构造该码，但全仓无一处透传
  //   其返回值 ⇒ 不可观测」（实测：摘掉 transact 后各入口给的是 store-unavailable 或更早的前置闸）。
  //   这个结论**对那三处仍然成立**（anchor 仍逐字在 engines/act.js:251 与 engines/world.js:106）。
  //   推翻了它的是一件本批新出现的事：三缝② engines/summarizer-adapter.js:70 的
  //   `exportDigest` 在 `WA.store.get()` 抛错时**直接返回** `{ok:false, reason:'store-absent'}` ——
  //   它是**透传**的，且测试里摘掉 store.get 就能真跑出来（见下方 v2.407.0 见证段的
  //   `want('store-absent', '摘要适配：存档读口缺席拒收')`）。
  //
  //   所以正确处置是**出死表、入见证**，而不是两头都写：死表的语义是「已证不可达」，
  //   而同一个码同时出现在死表与见证表会让 reject-lock-v2780 的「死表与见证表不相交」直接报红
  //   （本轮实测正是这条 800+52+916=1768 ≠ 1767 让三集合恒等式失衡）。
  //   出表后 801+51+916 = 1767 与现场码面逐字平衡。
  //
  //   为什么不顺手把原 anchor 分析删掉：它解释的是「那三处 mutate 为什么反正也看不到」，
  //   与「这个码字符串整体可达」是两件事。下一个人若只看见证会以为「已经有路了」，
  //   于是把三处 mutate 的兜底改成透传，等于无声改掉三个引擎的失败面。留着这段是为了
  //   让这件事继续可见（本仓的「提及不是引用」的另一面：**结论也不是永久引用**，
  //   依据要跟着它解释的对象一起留下来）。
  // v2.119.0（拓展⑧）备查：liaison.settleDeal 的关系后果分支里 `no-relation-face` 在现设计下
  //   **结构不可达** —— 它是 `applyRelation(...)` 返回**假值**时的兜底：
  //     `out.relation = rel ? {...rel} : { ok: false, reason: 'no-relation-face' }`
  //   而 applyRelation 的所有出口都返回**真值对象**：`{ok:false, reason:'relation-absent'}`、
  //   `{ok:false, reason:'missing-person'}`、`{ok:false, reason:'no-negative-step'}`、
  //   `{ok:true, ...}`、`{ok:false, reason:'relation-threw'}`——没有一个出口返回 null/undefined/false。
  //   故 `rel ?` 恒为真，三元表达式的 else 分支永远拿不到执行权。
  //   不删：若将来 applyRelation 被改成「静默返回空」的形态，它是第一道防线；
  //   届时本门禁会以 deadLeak 提醒「该码可能复活」。
  'no-relation-face': {
    anchor: "out.relation = rel ? Object.assign({ ok: !!rel.ok }, rel) : { ok: false, reason: 'no-relation-face' };",
    why: 'liaison.settleDeal 的关系后果用一个三元兜底 `rel ? ... : no-relation-face`，'
      + '但被调的 applyRelation 五条出口（relation-absent / missing-person / no-negative-step / 成功 / relation-threw）'
      + '**每一条都返回真值对象**，无一返回假值 ⇒ `rel` 恒为真，else 分支恒不可达。'
      + '不删：将来若 applyRelation 改成可能返回空值（例如把「没人可记」静默吞掉），它是那道兜底；'
      + '届时本门禁会以 deadLeak 提醒它可能复活。'
  },
  // v2.119.0（拓展④）备查：inst.charter 的 kind-locked 在现设计下**结构不可达** ——
  //   同一入口里前一道守卫是 `if (seen && !o.replace) return 'exists'`，而 kind-locked 的
  //   条件是 `if (seen && seen.kind !== kind && !o.replace)`：凡是能走到第二道的输入，
  //   其 `seen && !o.replace` 必为真 ⇒ 第一道已经先把调用**拒掉并返回**了。
  //   即「重复建档」这一情形一律归因 exists，第二个分支永远拿不到执行权。
  //   不删：若将来把 exists 的判据放宽（例如允许同名不同 kind 并存），它是第一道防线；
  //   届时本门禁会以 deadLeak 提醒「该码可能复活」。
  'kind-locked': {
    anchor: "if (seen && seen.kind !== kind && !o.replace) {",
    why: 'inst.charter 两道守卫次序相扣：第一道 `seen && !o.replace ⇒ exists` 先返回；'
      + '第二道 `seen && seen.kind !== kind && !o.replace ⇒ kind-locked` 的输入集合是第一道的子集，'
      + '故 kind-locked 恒不可达。实测：先 charter(会甲, 公司) 再 charter(会甲, 帮派)，返回 exists 而非 kind-locked。'
      + '不删：若 exists 的判据将来放宽，它是第一道防线（届时 deadLeak 会提醒它可能复活）。'
  },
  // v2.117.0（B2）备查：单地点天气封锁这一支在现设计下结构不可达（判定链路为
  //   reach 建图 → 逐段 effectiveBlockOf → 分通道容量，路段级封锁走 road-closed /
  //   blocked-delivered），但它的源码形状是 `out.reason = 'weather-blocked'`（赋值），
  //   而扫描面的词法视角只认对象字面量 `reason: 'x'` ⇒ 它**从来不在这张表要盘的面上**。
  //   故正确处置是只把它从台账 base 回收（消除「台账冗余」），**不写进死表**：
  //   deadMissing 的判据是「死表码必须在源码里找得到」，而扫描面根本扫不到它。
  //   可达的是**路段级**封锁（`road: [甲,乙]` 落成 `甲~乙` 复合键），它在 `transit` 里以
  //   road-closed / blocked-delivered 如实归因；而 weatherBlockOf 读的是地点级的天气块，
  //   本版所有「人/货/消息能不能过」的判定都先经 reach 建图、再逐段问 effectiveBlockOf，
  //   分通道容量与路段封锁已把「这一段此刻不行」答尽 ⇒ 地点级 weather-blocked 没有入口。
  //   不删：若将来放开「按地点整体封锁」，它是第一道防线（届时 deadLeak 会提醒它可能复活）。
  'bad-operator': {
    anchor: "else return { ok: false, reason: 'bad-operator', detail: v };",
    why: 'parseCmp 的筛选形式是：取 tk，要求 tk.t === "op"，p++，v := tk.v；'
      + '而 tokenize 产 op 的分支只输出 >=/<=/==/!=/>/<，该集合恰是下面 if/else 链的全部分支，'
      + '故 else 永不取。穷举验证：6174 个长度≤3 的词法组合全跑一遍，该码零见证。'
      + '不删：若未来新增比较符，它是第一道防线（本面门禁会在那时通过 deadLeak 提醒「该码可能复活」）。'
  },
  'backup-corrupt': {
    anchor: "catch (e) { return { ok: false, reason: 'backup-corrupt', reverted: 0 }; }",
    why: 'v2.83.0（B6）cfgRollback 的备份解析出口，在当前设计下**结构上不可达**：'
      + 'cfgRollback 只在「写盘阶段中途失败」时被调用，而进入写盘阶段的前提是**导入前备份已成功写入**'
      + '（备份失败会在写盘前以 backup-failed 拒收整次导入，见 settings-bus 的写盘前置条件）。'
      + '而备份成功必然把同一个备份键覆写成合法 JSON ⇒ cfgRollback 读到的必是合法 JSON。'
      + '故要走这条分支，得先有一个「存在但不是 JSON」的备份键，同时备份写入又失败——与前置条件互斥。'
      + '不删：第三方脚本或外部工具若直接调用回滚入口（或未来备份环引入多源写入），它是第一道防线；'
      + '届时本门禁会以 deadLeak 提醒「该码可能复活」。'
  },
  'bad-draft': {
    anchor: "if (!opts.draft || typeof opts.draft !== 'object' || Array.isArray(opts.draft)) {",
    why: 'collab.enqueue（v2.196.0 U2 批次⑥）的**嵌套草稿**入参守卫，在现有调用面上结构不可达：'
      + '产品面唯一调用点是 coop.apply（engines/coop.js:437），它在 mutate(function (draft) {...}) 回调里'
      + '把 transact/mutate 交下来的骨架草稿原样传进 opts.draft —— 而 mutate 保证传的是对象。'
      + '（v2.529.0 OPV29-14 复算时改正：此前本条 anchor 还指着 v2.86.0 的 registry.ensurePerson，'
      + '那行源码早已不在；结论不变、锚点归位，tools/dead-table-triage.js 的 T5 就是抓这个的。）'
      + '不删：唯一写者是导出面，越界调用时它是第一道防线；届时本门禁会以 deadLeak 提醒它可能复活。'
  },
  'end-failed': {
    anchor: "if (!tape || !tape.ok) return { ok: false, reason: 'end-failed', result: result };",
    why: 'causal.record（v2.89.0 O2）的收卷失败出口，在现有设计下**结构不可达**：'
      + '进入该分支的前提是 beginTape 成功，而 beginTape 成功必然把磁带置于 open=true；'
      + 'endTape 的拒收条件恰是“磁带不存在或已收卷”，两者互斥。唯一能造出'
      + '“begin 成功但 end 拒绝”的路径是自己先把磁带收掉，而收卷发生在 finally 里、fn 体拿不到句柄。'
      + '不删：将来若磁带面被改成可重入（外部可提前收卷），它是第一道防线；'
      + '届时本门禁会以 deadLeak 提醒它可能复活。'
  },
  'migration-loop': {
    anchor: "if (++guard > 64) return { ok: false, reason: 'migration-loop' };",
    why: 'checkpoints.migrate 的自旋防护在 FORMAT=1 期**结构上不可达**：循环条件 f < FORMAT 要求 f<1，'
      + '而唯一的迁移登记入口 registerMigration 收窄为 f<1 ⇒ missing-fields，0/-1/-2 全被拒。'
      + '故循环体内永远拿不到 step，至多转 1 圈即走 no-migration 出口，guard 永不越 64。'
      + '穷举验证（/tmp/diag7.js）：registerMigration(-2..0) 全返回 missing-fields；'
      + 'migrate({worldaxisCheckpoint:0}) 返回 no-migration。不删：将来若新增 format 2 与相应迁移，'
      + '它是第一道防线（届时本门禁会以 deadLeak 提醒「该码可能复活」）。'
  },
  'no-localStorage': {
    anchor: "const w = win(); if (!w || !w.localStorage) return { ok: false, reason: 'no-localStorage' };",
    why: 'life.turnStore（v2.132.0 O19）的「宿主没有 localStorage」出口，在现有设计下'
      + '**结构上不可达**：进入该行的前提是 `turnCfg()` 已返回 true，而 `turnCfg()` 读的是'
      + '`settingsBus.read(TURN_REG)` —— 与 `win()` 同一个真源（core/settings-bus.js 全库 10 处'
      + '统一写作 `(WA.mainWin || window).localStorage`）。宿主没有 localStorage 时，'
      + 'settingsBus 读不到盘、回落登记项的 `def`（`{ crossSession: false }`）⇒ `turnCfg()` 必为 false'
      + '⇒ `turnStore()` 在**第一行**就以 `disabled` 返回，永远走不到本码。'
      + '实测（/tmp/wa_probe_nols5.js）：把 `WA.mainWin` 换成 `{}` 后，'
      + '`settingsBus.read(life 注册项)` 由 `{enabled:true,crossSession:true}` 变为'
      + '`{enabled:false,maxPeople:4,maxItems:2}`（crossSession 键消失）；'
      + '另一探针（/tmp/wa_probe_nols4.js，先写盘开双开关再摘掉宿主存储）给出的 tick 仍是'
      + '`reason:"disabled"` —— 两向都指回同一个前置闸。'
      + '不删：它与 `write-failed` 是**两件事**（「根本没落盘能力」vs「有盘但写失败」），'
      + '将来若 `turnCfg()` 改为读缓存/内存镜像（不再依赖宿主存储），它是第一道防线；'
      + '届时本门禁会以 deadLeak 提醒「该码可能复活」。'
  },
  // v2.166.0（TX2）备查：agency.js 内部函数 5 码，在标准 boot 环境下无法直接触发。
  'no-step': {
    anchor: "if (!step) return { ready: false, reason: 'no-step' };",
    why: 'agency.checkPrereqs: plan has ok but step is null. Needs plan.current to return ok with empty step field.'
  },
  'already-running': {
    anchor: "if (step.status === 'running') return { ready: false, reason: 'already-running' };",
    why: 'agency.checkPrereqs: current step already running. Needs schedule to be called once before.'
  },
  'already-done': {
    anchor: "if (step.status === 'done') return { ready: false, reason: 'already-done' };",
    why: 'agency.checkPrereqs: current step already done. Needs processReceipts to settle step then schedule again.'
  },
  'no-act-id': {
    // v2.194.0（U2 批次③）：本模块新增的**形状读数码** —— 回执里两处 id 都认（`actId` 与
    //   现行为 `id`）之后，「连 id 都没有」的这一格才被显式表达出来。产品路径下
    //   `act.receipt()` 恒写 `id`，故它与同族三码一样：标准 boot 下不可达，登记备查。
    anchor: "if (!actId) { out.deferred.push({ receipt: r.opId, reason: 'no-act-id', status: r.status }); return; }",
    why: 'agency.processReceipts: 回执既没有 actId 也没有 id。它由本模块在 v2.194.0 显式表达'
      + '（此前两处字段都不认，整块被塌成 no-act-row）—— 标准 boot 下 act.receipt() 恒写 id ⇒ 不可达；'
      + '将来若有非 act 来源往 acts.res 里投递回执，它是第一道防线。'
  },
  'no-act-row': {
    anchor: "if (!actRow) { out.deferred.push({ receipt: r.opId, reason: 'no-act-row', actId: actId }); return; }",
    why: 'agency.processReceipts: receipt has no matching act row. Needs acts.res with receipt but acts.rows without matching id.'
  },
  'step-not-running': {
    anchor: "out.deferred.push({ receipt: r.opId, reason: 'step-not-running', person: who, seq: step.seq, why: (ad && ad.reason) || 'advance-failed' });",
    why: 'agency.processReceipts: receipt found act but step not in running state.'
  },
  'act-unavailable': {
    anchor: "if (!WA.act || !WA.act.add || !WA.act.admit) {",
    why: 'agency.schedule: act module not loaded. Cannot trigger in standard boot (act always loaded).'
  },
  'plan-unavailable': {
    anchor: "if (!WA.plan || !WA.plan.settle) {",
    why: 'agency.processReceipts: plan module not loaded. Cannot trigger in standard boot (plan always loaded).'
  },
  // v2.167.0（TX3）：freight 拒收码 DEAD 表登记（engines/freight.js）。
  //   以下 7 码在标准 boot 环境需要复杂前置条件（需先 setup economy 数据：
  //   route + goods + 启用 freight），无法在无数据的 boot 环境直接 trip。
  'already-arrived': {
    anchor: "if (sh.status === 'arrived') { noteFault('already-arrived'); return { ok: false, reason: 'already-arrived', id: sid }; }",
    why: 'freight.arrive: shipment already arrived. Needs prior dispatch + arrive.'
  },
  'bad-state': {
    anchor: "if (sh.status !== 'transit') { noteFault('bad-state'); return { ok: false, reason: 'bad-state', id: sid, status: sh.status }; }",
    why: 'freight.arrive/cancel/reroute: shipment not in transit state. Needs prior dispatch + state change.'
  },
  'missing-dest': {
    anchor: "noteFault('missing-dest'); return { ok: false, reason: 'missing-dest', hint: '路线缺少目的地' };",
    why: 'freight.dispatch: route has no destination. Needs route without to field.'
  },
  'missing-transit-time': {
    anchor: "if (days === null || days <= 0) { noteFault('missing-transit-time'); return { ok: false, reason: 'missing-transit-time', hint: '运输时长未指定，缺少距离就拒算' }; }",
    why: 'freight.dispatch: no transit time given. Needs opts without transitDays.'
  },
  'shipments-full': {
    anchor: "if (fr.shipments.length >= cfg.maxShipments) { out = { ok: false, reason: 'shipments-full', cap: cfg.maxShipments }; return false; }",
    why: 'freight.dispatch: shipments array at capacity. Needs maxShipments prior shipments.'
  },
  'unknown-shipment': {
    anchor: "if (!sh) { noteFault('unknown-shipment'); return { ok: false, reason: 'unknown-shipment', id: sid }; }",
    why: 'freight.arrive/cancel/reroute/view: shipment not found. Needs non-existent shipment ID.'
  },
  'unknown-source': {
    anchor: "if (!g) { noteFault('unknown-source'); return { ok: false, reason: 'unknown-source', place: src, resource: res }; }",
    why: 'freight.dispatch: source goods not found. Needs place/resource not in economy.goods.'
  },
  // v2.168.0（TX4）：story-choice 拒收码 DEAD 表登记（engines/story-choice.js）。
  //   以下 6 码在标准 boot 环境需要复杂前置条件（需先 setup branchTree/rehearsal/commit 数据）。
  'already-confirmed': {
    anchor: "if (rec.choice) { noteFault('already-confirmed'); return { ok: false, reason: 'already-confirmed', id: rec.id, choice: rec.choice }; }",
    why: 'storyChoice.confirm: choice point already confirmed. Needs prior present + confirm.'
  },
  'branchtree-absent': {
    anchor: "if (!WA.branchTree || typeof WA.branchTree.fork !== 'function') { noteFault('branchtree-absent'); return { ok: false, reason: 'branchtree-absent' }; }",
    why: 'storyChoice.present/confirm: branchTree module not loaded. Cannot trigger in standard boot (branchTree always loaded).'
  },
  'choose-failed': {
    anchor: "if (!cr || !cr.ok) { noteFault('choose-failed'); return { ok: false, reason: 'choose-failed', detail: cr ? cr.reason : 'no-result' }; }",
    why: 'storyChoice.confirm: branchTree.choose returned failure. Needs branchTree to reject the choose call.'
  },
  'fork-failed': {
    anchor: "if (!fr || !fr.ok) { noteFault('fork-failed'); return { ok: false, reason: 'fork-failed', detail: fr ? fr.reason : 'no-result' }; }",
    why: 'storyChoice.present: branchTree.fork returned failure. Needs branchTree to reject the fork call.'
  },
  'preview-rejected': {
    anchor: "if (!optRec.allowed) { noteFault('preview-rejected'); return { ok: false, reason: 'preview-rejected', option: opt, rejects: (optRec.preview && optRec.preview.reject) || [] }; }",
    why: 'storyChoice.confirm: option ops failed rehearsal.preview whitelist. Needs ops that get rejected by preview.'
  },
  'no-result': {
    anchor: "detail: cr ? cr.reason : 'no-result'",
    why: 'storyChoice.confirm: branchTree.choose returned null/undefined (not ok:false). Cannot trigger in standard boot.'
  },
  // v2.169.0（TX6）: commission 拒收码 DEAD 表登记（engines/commission.js）。
  //   以下 4 码在标准 boot 环境需要复杂前置条件（需先 setup 足够多的合同或预算不足的 org）。
  'contracts-full': {
    anchor: "if (cur.length >= cfg.maxContracts) { noteFault('contracts-full'); return { ok: false, reason: 'contracts-full', cap: cfg.maxContracts }; }",
    why: 'commission.create: max contracts reached. Needs 24+ existing contracts in state.'
  },
  // v2.654.0（V40 收口）：'no-budget' 已从本死表**移除** —— 它自 V39 EXV39-13 起有可执行见证
  //   （tests/reject-v2780.js 的 coincidenceBudget 段：pool 置 1 后连花两笔，第二笔如实被拒），
  //   而「同一个码既在见证表又在死表」会让三集恒等式当场差 1（1157+60+944 = 2161 ≠ 扫描面 2160）。
  //   这不是新病，是这张表的老形态：v2.194.0 的注释原话就写着「本码**仍是活的**（不再是死表…）」，
  //   说明当时已判定它可达，只是条目没摘掉；V39 补上见证之后它才第一次**被读数照出来**。
  //   处置照本表先例（与 tools/contract-scan.js 的 OUT_FACE_OK 摘 'bad-days' 同规）：
  //   **能跑到的码不许占死表**，登在见证表里才是它的真归因。
  'no-stages': {
    anchor: "if (stages.length < 1) { noteFault('no-stages'); return { ok: false, reason: 'no-stages', have: stages.length, need: 1 }; }",
    why: 'commission.create: zero stages provided. Witnessed by passing empty stages array.'
  },
  'too-many-stages': {
    anchor: "if (stages.length > cfg.maxStages) { noteFault('too-many-stages'); return { ok: false, reason: 'too-many-stages', cap: cfg.maxStages }; }",
    why: 'commission.create: stages exceed maxStages cap. Needs >8 stages in spec.'
  },
  // v2.170.0（TX7）: investigation 拒收码 DEAD 表登记（engines/investigation.js）。
  'already-revealed': {
    anchor: "return { ok: false, reason: 'already-revealed', clueId: clue.id, person: who,",
    why: 'investigation.reveal: clue already revealed to this person.'
  },
  'clues-full': {
    anchor: "if (clues().length >= cfg.maxClues) { noteFault('clues-full'); return { ok: false, reason: 'clues-full', cap: cfg.maxClues }; }",
    why: 'investigation.register: max clues reached. Needs 32+ existing clues in state.'
  },
  'enigma-failed': {
    anchor: "noteFault('enigma-failed'); return { ok: false, reason: 'enigma-failed', detail: mr2.reason };",
    why: 'investigation.reveal: enigma.mark failed. Needs enigma to reject the mark call.'
  },
  'insufficient-evidence': {
    anchor: "noteFault('insufficient-evidence'); return { ok: false, reason: 'insufficient-evidence', verdict: chk.verdict };",
    why: 'investigation.reveal: evidence verdict not verified/cannot-judge. Needs insufficient evidence.'
  },
  // v2.171.0（TX8）: aftermath 拒收码 DEAD 表登记（engines/aftermath.js）。
  'duplicate-event': {
    anchor: "if (findByEvent(eventId)) { noteFault('duplicate-event'); return { ok: false, reason: 'duplicate-event', eventId: eventId }; }",
    why: 'aftermath.register: same eventId already registered. Needs 2nd register with same eventId.'
  },
  'effects-full': {
    anchor: "if (effects().length >= cfg.maxEffects) { noteFault('effects-full'); return { ok: false, reason: 'effects-full', cap: cfg.maxEffects }; }",
    why: 'aftermath.register: max effects reached. Needs 48+ existing effects in state.'
  },
  // v2.172.0 (TX9): operations reject codes DEAD table (engines/operations.js)
  'duplicate-enact': {
    anchor: "if (findByDecision(decId)) { noteFault('duplicate-enact'); return { ok: false, reason: 'duplicate-enact', decisionId: decId }; }",
    why: 'operations.enact: same decisionId already enacted. Needs 2nd enact with same decisionId.'
  },
  'not-approved': {
    anchor: "if (dec.status !== 'approved') { noteFault('not-approved'); return { ok: false, reason: 'not-approved', status: dec.status }; }",
    why: 'operations.enact: decision not in approved state. Needs pending/rejected decision.'
  },
  // v2.173.0（TX4b 修复）：not-authorized 从死表移除——inst.decide 路径有真见证（L3062），
  //   不再是结构不可达。同一个 reason 码同时出现在 operations.enact（anchor 指向此处）
  //   和 inst.decide（见证 trip 跑出）两条路径上——后者可达，故整个码不是 dead。
  // v2.196.0（U2 批次⑥）：coop.confirm 把回执登记搬进同一笔后，新增一个**
  //   防御性**抛错码：WA.collab.enqueue 在草稿内抛出时，记下 enqueue-threw 再归成
  //   need-receipt 拒收。产品面没有任何调用方会让 enqueue 在草稿内抛错（coop 传的
  //   是一份合法草稿），故结构上不可观测——不删：它是「回执面自己坏了」的第一道防线。
  'enqueue-threw': {
    anchor: "catch (e) { r = { ok: false, reason: 'enqueue-threw', why: (e && e.message) || 'threw' }; }",
    why: 'coop.confirm: collab.enqueue threw inside the confirm draft. Needs a collab face whose enqueue throws when handed a valid draft (no product caller does).'
  },
  'projects-full': {
    anchor: "if (projects().length >= cfg.maxProjects) { noteFault('projects-full'); return { ok: false, reason: 'projects-full', cap: cfg.maxProjects }; }",
    why: 'operations.enact: max projects reached. Needs 32+ existing projects.'
  },
  'over-budget': {
    anchor: "if (rec.spent + amount > rec.budget) { noteFault('over-budget'); return { ok: false, reason: 'over-budget', spent: rec.spent, budget: rec.budget, requested: amount }; }",
    why: 'operations.disburse: spending exceeds budget. Needs disburse amount over remaining budget.'
  },
  'duplicate-settle': {
    anchor: "if (rec.cycleTag === cycleTag) { noteFault('duplicate-settle'); return { ok: false, reason: 'duplicate-settle', cycleTag: cycleTag }; }",
    why: 'operations.settle: same cycleTag already settled. Needs 2nd settle with same cycleTag.'
  },
  'not-owner': {
    anchor: "if (rec.owner !== from) { noteFault('not-owner'); return { ok: false, reason: 'not-owner', current: rec.owner, attempted: from }; }",
    why: 'operations.handover: caller is not current owner. Needs wrong fromPerson.'
  },
  'insufficient-budget': {
    anchor: "if (_factionExists && !WA.org.canAfford('faction', orgId, budgetType, budget)) { noteFault('insufficient-budget'); return { ok: false, reason: 'insufficient-budget', need: budget, type: budgetType }; }",
    why: 'operations.enact: org has insufficient resources for budget. Needs faction with low gold.'
  },
  'insufficient-funds': {
    // v2.194.0（U2）：本码**仍不可达**，但不可达的原因换了一条，锚点随之更新 ——
    //   拨付的两笔写（跨模块转账 + 本地记账）搬进同一条链之后，这条预检不再「独立拦截」，
    //   它的守卫条件先问「该项目所属组织是不是已注册势力」（`_dfactionExists` 前缀）。
    //   锚点取**真源分支的那个字面量**（门禁按原文 indexOf 复算，故必须是源码里真实存在的一段）。
    anchor: "if (_dfactionExists && !WA.org.canAfford('faction', rec.orgId, itemType, amount)) {",
    why: 'operations.disburse: org cannot afford disbursement. 至此仍不可达 —— 拨付金额先过预算闸门（over-budget），而预算是 `org.grant` 按**同一资源项**发的（grant 50 ⇒ budget 50 ⇒ 同一项必然够）；要绕过它得直接改世界（造「资源被外部拿走而预算不动」这一局面），现无产品路径。'
  },
  'transfer-failed': {
    anchor: "if (!tr || !tr.ok) { noteFault('transfer-failed'); return { ok: false, reason: 'transfer-failed', detail: tr ? tr.reason : 'none' }; }",
    why: 'operations.disburse: org.transfer failed. Needs transfer to fail.'
  },
  // v2.294.0（V8）：tool-diag 两个分区读口的 **safe() 兜底字面量**，结构不可达 ——
  //   `safe(fn, fallback)` 的取值面是：① fn() 返回非 undefined ⇒ 返回它；② fn() 抛错 ⇒ {error}；
  //   ③ fn() 返回 undefined ⇒ fallback。而这两个分区函数体**每一条路径都 return 对象**
  //   （secPanelYield 的 return 在函数末尾无条件执行；secControlUsage 的两处 return 也都是对象），
  //   异常又被 ② 吃掉 ⇒ ③ 永不取。实测（/tmp/probe_v8_wit2.js 与 wit9.js）：
  //   把 WA.driverLedger 摘成 undefined 或换成一个 view() 会抛的对象，得到的都是
  //   {error: 'Cannot read properties of undefined ...'} / {error: 'probe:driver-ledger-broke'}，
  //   而不是这两个码 —— 即 fallback 那一路**没有任何输入能走到**。
  //   它们是**版面兜底文案**，不是产品侧的拒收归因（与 v2.109.0 摘掉 'no-result' 同判据：
  //   把缺陷/兜底文案登记成拒收码，等于让台账替它背书）。
  //   不删：safe() 的契约将来若改成「fn 返回 undefined 也走 fallback」，它们是第一道防线；
  //   届时本门禁会以 deadLeak 提醒「该码可能复活」。
  'panel-yield-unavailable': {
    anchor: "}, { ok: false, reason: 'panel-yield-unavailable' });",
    why: 'tool-diag.secPanelYield 的 safe() 第二实参：内层函数体每条路径都 return 对象（末尾无条件 return，'
      + '早退分支也 return 对象），异常被 safe 的 catch 转成 {error} —— 故「fn 返回 undefined」这一路'
      + '没有任何输入能构造出来，兜底字面量结构不可达。实测见 /tmp/probe_v8_wit2.js / wit9.js：'
      + '摘掉 WA.driverLedger（undefined）与换成 view() 抛错的对象两种破坏，返回的都是 {error}。'
      + '不删：safe() 契约若放宽，它是第一道防线（deadLeak 会提醒它可能复活）。'
  },
  'control-usage-unavailable': {
    anchor: "}, { ok: false, reason: 'control-usage-unavailable' });",
    why: '同上：tool-diag.secControlUsage 的 safe() 第二实参。内层两条 return 都是对象'
      + '（ui 缺席时 return {ok:false, reason: "ui-not-loaded"}，正常时 return 行表），'
      + '异常被 safe 吃掉 ⇒ fallback 永不取。实测 /tmp/probe_v8_wit2.js：摘掉 WA.ui 得到的是'
      + 'ui-not-loaded（不是本码）。不删：safe() 契约若放宽，它是第一道防线。'
  },

  // ── v2.620.0（V34 收口）：EX3 的两条「构造得出、但从不透传」的码 ──────────────
  //   与 store-absent 那条同型：分支会执行、对象会构造出来，但没有一个调用方把
  //   reason 交给上层 —— 于是产品面**观测不到**它。判据要的是「跑得出来」，不是
  //   「字面量存在」，所以如实进死表并钉住前提，不拿它冒充见证。
  //   为什么观测不到：两处唯一的读口都把它折叠成一句人话 ——
  //     · schedule-loop 的 where()（本文件 47/48 行）：只用于「能不能动身」的决策，
  //       pos.ok 为假时直接跳过，reason 不进 notes、不进 today()；
  //     · whereabouts 的 where()（engines/whereabouts.js:38/39）：它的返回值只经
  //       text() 变成「位置读不到」，of()/board() 的行里没有 reason 字段。
  //   若哪天有人把 reason 透出来（例如 of() 的行里加 reason），anchors 仍在，
  //   本门禁不会因此变绿 —— 正确的做法是把这两条**移出死表、改成见证**（同 store-absent
  //   在 v2.407.0 那次迁移），而不是留着两处都写。
  'world-absent': {
    anchor: "WA.world && WA.world.where ? (WA.world.where(who) || { ok: false }) : { ok: false, reason: 'world-absent' };",
    why: 'schedule-loop.where()/whereabouts.where() 在世界面缺席时构造它，但两者都不透传：'
      + 'schedule-loop 只拿 pos.ok 做动身决策（reason 不上 notes、不进 today()），'
      + 'whereabouts 把它折叠成 text() 的「位置读不到」。产品面无可观测出口 ⇒ 不可见证。'
  },
  'world-failed': {
    anchor: "catch (e) { return { ok: false, reason: 'world-failed' }; }",
    why: '同上：world.where 抛错时由 catch 构造（schedule-loop:48），或由 whereabouts 的 safe() 兜底'
      + '（engines/whereabouts.js:39）。两条路的返回值都不把 reason 交给调用方 —— '
      + 'schedule-loop 只看 pos.ok，whereabouts 只出「位置读不到」这句人话。'
  }
};

/**
 * 见证驱动。返回 { expect, seen, missing, unexpected }。
 *   missing：触发路径存在却跑不出该码（行为被改，防静默）；
 *   unexpected：见证中冒出来的、不在预期集合里的码（防再命名）。
 */
function runWitness(WA, opts) {
  // 【v2.621.0】deferAsync：把「必须真 await 才能定结论」的三条 MF 见证挂进 pendingAsync，
  //   交给 runWitnessAsync() 结算。为什么要有这个开关（现场立据）：
  //   tripAwait 的泵是 process._tickCallback()，它只在**同步主线**里推得动 await 续体。
  //   一旦本函数跑在 async 续体里（tests/run.js 是 `await runLock(...)`），三条 MF 码就一起
  //   落 missing —— 实测同步栈 missing=[]、`await Promise.resolve()` 之后 missing 恰为这三条
  //   （/tmp/probe-mf5.js）。这不是「码跑不出」，是**泵用错了地方**，所以：
  //     · 同步调用方（各工具与单跑）照旧走 runWitness，行为一字不变；
  //     · async 调用方用 runWitnessAsync，它用真 await 结算，不靠微任务泵。
  const deferAsync = !!(opts && opts.deferAsync);
  const pendingAsync = [];
  const LS = global.localStorage;
  const K = WA.kaleidoscope, Rg = WA.registry, I = WA.intel, Lf = WA.life,
        C = WA.causal, O = WA.org, Wd = WA.world, Wt = WA.weather;
  const Ev = WA.events;
  // v2.203.0 收口：见证面**留底四拍引擎的设置**，函数末尾无条件还原（同 E9/E10 段的收卷契约）。
  //   为什么必须收：本函数为跑出 A1/A2/A3/B1+B2 那 16 个码会真开四引擎
  //   （beatReport / planAudit / beatLedger / genGate），此前开完**不收回** ——
  //   同进程后续依赖「四引擎默认全关」的判据（v2193 的 allOff 首条）于是把它读成
  //   「家族里已经有人开着」，而那与被测行为无关。这是「靠顺序活着」的又一例。
  const __keepBeat = {};
  ['beatReport', 'planAudit', 'beatLedger', 'genGate'].forEach(function (ns) {
    try { if (WA[ns] && typeof WA[ns].getSettings === 'function') __keepBeat[ns] = WA[ns].getSettings(); }
    catch (e) { /* 读不出的不还原（不拿默认值冒充现场值） */ }
  });
  const seen = {};
  const expect = {};
  function want(code, desc) { expect[code] = desc; }
  // v2.645.0（R334）：事件排期新增的**震级域拒收码**。
  //   它是公开失败归因：`plan()` 对越界震级**拒收而非夹逼**——夹逼会把
  //   「你传错了」伪装成「已按上限处理」，调用方从此无法得知自己写错了。
  //   为何要专门立一条见证：新码若既不见证也不入死表 ⇒ reject-code 门禁报「无归属」，
  //   而把它丢进「存量未分类」基线是把新债当成旧债（台账不得比现实胖）。
  {
    const EvQ = WA.events;
    want('bad-impact',
      'R333 静默轮：事件排期震级越界（99）⇒ 拒收 bad-impact 并报出域 0..9（不夹逼）');
    trip('bad-impact', function () {
      // trip() 只认字符串（不像 tripAsync / tripAwait 会从对象里取 .reason）——必须显式取 .reason，
      //   否则证人拿到的是个对象，indexOf 恒为 -1，码永远“跑不出”（首版就是这么红的）。
      // ⚠ `plan()` **未导出**（它是 schedule 的内部校验步）——首版写 `EvQ.plan(...)` 直接抛，
      //   trip() 把抛当成“码跑不出”，门禁于是报「见证缺失」。走对外口径：schedule 失败时
      //   直接把 plan 的拒收回执返回且**不动存档**。
      return EvQ.schedule({ id: 'wit-bad-impact', title: '越界震级', kind: 'once', impact: 99 }).reason;
    });
  }
  // ── v2.651.0（V38 B1）：disguise-write 的两个「owner 缺席」拒收码 ──────────
  //   为什么必须见证而不是丢进死表：它们在产品里**确实可达** —— 只要 owner
  //   （`masks` / `attire-state`）因装载顺序、被 evict 或设置关闭而不在场，
  //   包装层的写口就会如实回这两个码。而「包装层在场、owner 不在场」正是最容易被
  //   写成「假装换上了」的一格，所以见证要真的把 owner 摘掉、再调一次真 API。
  //   收卷：两段都 try/finally 还原 —— 后面的见证看不到「被人摘掉过 owner 的 WA」。
  {
    want('masks-unavailable',
      'V38 B1：disguise-write 在 masks 不在场时如实拒收（不假装戴上/摘下了面具）');
    want('attire-unavailable',
      'V38 B1：disguise-write 在 attire-state 不在场时如实拒收（不假装换过衣服）');
    trip('masks-unavailable', function () {
      const kept = WA.masks;
      try { WA.masks = undefined; return WA.disguiseWrite.setMask('见证', { face: '甲', tell: '乙' }).reason; }
      finally { WA.masks = kept; }
    });
    trip('attire-unavailable', function () {
      const kept = WA.attireState;
      try { WA.attireState = undefined; return WA.disguiseWrite.setAttire({ who: '见证' }).reason; }
      finally { WA.attireState = kept; }
    });
  }
  // ── v2.651.0（V38 B2）：probe-write 的五个码 ──────────────────────────
  //   为什么必须见证：probe/deny 是**写口**，它们的拒收码是玩家唯一能读到的原因；
  //   其中 `target-unheard` 与 `owner-threw` 最容易被写成「假装打听到了」。
  //   做法：把 store 的两个读口换成内存夹具（owner 仍是真的 hearsay-ledger），
  //   跑完**逐字还原** —— 种子版本不落到真存档里。
  {
    const st = WA.store;
    const oldGet = st.get, oldTx = st.transact;
    const data = { chronicle: [] };
    const HL = WA.hearsayLedger, PW = WA.probeWrite;
    if (HL && PW) {
      try {
        st.get = function () { return data; };
        st.transact = function (fn) { try { const r = fn(data); return { ok: r !== false }; } catch (e) { return { ok: false }; } };
        HL.version({ eventRef: '桥塌了', listener: '老王', content: '桥塌了三孔', from: '李四', where: '茶楼' });
        want('probed', 'V38 B2：打探成功 —— 把对方那一版原样转成自己的版本（来源记成他）');
        trip('probed', function () { return PW.probe({ asker: '我', target: '老王', eventRef: '桥塌了' }).reason; });
        want('target-unheard', 'V38 B2：对方没听说过这件事 ⇒ 如实拒收（不替他编一段内容）');
        trip('target-unheard', function () { return PW.probe({ asker: '我', target: '路人甲', eventRef: '桥塌了' }).reason; });
        want('denied', 'V38 B2：辟谣落盘 —— 本人否认 + 逐人广播（每人一条）');
        trip('denied', function () { return PW.deny({ who: '我', eventRef: '桥塌了', text: '没有这回事', audience: ['老王'] }).reason; });
      } finally {
        st.get = oldGet; st.transact = oldTx;
      }
      const kept = WA.hearsayLedger;
      want('owner-absent', 'V38 B2：hearsay-ledger 不在场时如实拒收并点名文件（不假装打听到了）');
      trip('owner-absent', function () {
        try { WA.hearsayLedger = undefined; return PW.probe({ asker: '我', target: '老王', eventRef: '桥塌了' }).reason; }
        finally { WA.hearsayLedger = kept; }
      });
      want('owner-threw', 'V38 B2：owner 抛错 ⇒ 如实回 owner-threw（不许吞成 unheard）');
      trip('owner-threw', function () {
        try {
          WA.hearsayLedger = { heard: function () { throw new Error('见证'); }, version: function () { throw new Error('见证'); } };
          return PW.probe({ asker: '我', target: '老王', eventRef: '桥塌了' }).reason;
        } finally { WA.hearsayLedger = kept; }
      });
    }
  }
  // ── v2.651.0（V38 B3）：assemble-write 的三个码 ──────────────────────
  //   为什么要见证：聚散写口的成功面（dispersed / requisitioned）与缺字段拒收
  //   （missing-resource）都只有一条路径能跑到；不跑一次，就分不清「码在纸上」与「码在流程里」。
  //   做法：把两个 owner 临时换成记账桩（写完**逐字还原**），不碰真存档。
  {
    const AW = WA.assembleWrite;
    if (AW && typeof AW.disperse === 'function') {
      const keptCrowd = WA.mobStampede;
      const keptEnv = WA.envCapacity;
      want('dispersed', 'V38 B3：疏散按目标人数落盘（写转发 owner，回 dispersed）');
      trip('dispersed', function () {
        try {
          WA.mobStampede = { setCrowdDensity: function (p, n) { return { ok: true, placeId: p, crowdCount: n }; },
            quellMob: function () { return { ok: true }; } };
          return AW.disperse({ placeId: '见证广场', to: 3 }).reason;
        } finally { WA.mobStampede = keptCrowd; }
      });
      want('missing-resource', 'V38 B3：不写征什么 ⇒ 如实拒收（不猜一个资源 id）');
      trip('missing-resource', function () { return AW.requisition({ amount: 2 }).reason; });
      want('requisitioned', 'V38 B3：征用转发 envCapacity.withdraw 并回 requisitioned');
      trip('requisitioned', function () {
        try {
          WA.envCapacity = { withdraw: function () { return { ok: true, stock: 1 }; } };
          return AW.requisition({ resourceId: '见证粮', amount: 2 }).reason;
        } finally { WA.envCapacity = keptEnv; }
      });
    }
  }
  // v2.645.0（R338）：静默期拒收的码。**它原本叫 `quiet`** —— 与成功面既有的 `quiet`
  //   （`engines/day-route.js` 的「这一段真的没人动」= 正常态）**同名异义**。全量回归当场
  //   把它从成功面拽到拒收面（同一符号有 falseSites 就整条算拒收），于是 `explain('quiet')`
  //   会给「没人动」配一句「去修点什么」—— 正是 SUCCESS_FACE 注释里点名的那条错。
  //   ⇒ 拆名，不是改面：两个不同的事实就该是两个码。本见证把拒收侧那条钉死。
  //   夹具只动两个字段（events.quietUntilRound / evolution.round），跑完**逐字还原**，
  //   不给后面的见证留残留 —— 残留会让下一条「本该拒收」的见证莫名其妙地绿。
  {
    const EvQ = WA.events, st = WA.store;
    const before = (function () {
      const d = st.get() || {}, e = d.events || {}, v = d.evolution || {};
      return {
        quietUntilRound: e.quietUntilRound, round: v.round,
        hadQuiet: Object.prototype.hasOwnProperty.call(e, 'quietUntilRound'),
        hadRound: Object.prototype.hasOwnProperty.call(v, 'round')
      };
    })();
    st.transact(function (d) {
      d.evolution = d.evolution || {}; d.events = d.events || {};
      d.evolution.round = 5; d.events.quietUntilRound = 9;
    });
    try {
      want('quiet-blocked',
        'R333 静默轮：静默期内（until 9 > round 5）认领新事件 ⇒ 拒收 quiet-blocked（拒收即零变化）');
      trip('quiet-blocked', function () { return EvQ.claim(Date.now()).reason; });
    } finally {
      st.transact(function (d) {
        d.evolution = d.evolution || {}; d.events = d.events || {};
        if (before.hadRound) d.evolution.round = before.round; else delete d.evolution.round;
        if (before.hadQuiet) d.events.quietUntilRound = before.quietUntilRound; else delete d.events.quietUntilRound;
      });
    }
  }
  // 单独的存档夹具，避免把路标、提案或到访留给其余见证。
  {
    const store = WA.store, oldGet = store.get, oldTx = store.transact;
    const cfg = Wd.getSettings(), data = {};
    const check = (code, desc, fn) => { want(code, desc); trip(code, fn); };
    try {
      store.get = () => data;
      store.transact = fn => ({ok:fn(data) !== false});
      Wd.setSettings({enabled:true});
      check('bad-people', '空旅客名单', () => Wd.advance(1,{channel:'person',people:[]}).reason);
      check('invalid-zone', '非法时区', () => Wd.addPlace({name:'学校',zone:'Invalid/Zone'}).reason);
      Wd.addPlace({name:'学校',layout:'北门'}); Wd.addPlace({name:'宿舍'});
      check('geography-locked', '既有布局冲突', () => Wd.addPlace({name:'学校',layout:'西门'}).reason);
      Wd.addRoad('宿舍','学校',10,null,{directions:'向北'});
      check('directions-locked', '同向路标冲突', () => Wd.addRoad('宿舍','学校',10,null,{directions:'向西'}).reason);
      check('invalid-elapsed-time', '经过时间不可为负', () => WA.cascadeBus.dispatchTick({elapsedMinutes:-1}).reason);
      WA.publicAgenda.submitProposal({id:'unscheduled',placeId:'学校',groupName:'校刊',title:'征稿',sourceEvidence:'提案簿'});
      check('not-on-agenda', '未排期不可议决', () => WA.publicAgenda.enactAgendaTopic({proposalId:'unscheduled'}).reason);
      check('same-visit', '同次到访不产生重复相遇', () => {
        const visit = () => WA.socialEncounter.evaluateEncounter('学校',{actorId:'你'},{actorId:'春'},{visit:'witness'});
        const first = visit(), next = visit();
        return first.encountered && next.ok && next.encountered === false && WA.socialEncounter.getRecentEncounters(5).length === 1 && next.reason;
      });
    } finally { store.get = oldGet; store.transact = oldTx; Wd.setSettings(cfg); }
  }
  // 期刊配置拒收：仅替换聊天读口，始终恢复，不写世界存档。
  if (WA.periodicals && WA.store) {
    const keepChatId = WA.store.chatId;
    try {
      want('no-story-context', '期刊：没有真实聊天上下文时拒绝配置或出刊');
      trip('no-story-context', function () {
        WA.store.chatId = function () { return 'wa_default'; };
        return WA.periodicals.configure({}).reason;
      });
      want('invalid-definition', '期刊：刊物标识或排期形状不合法时拒绝配置');
      trip('invalid-definition', function () {
        WA.store.chatId = function () { return 'witness-periodical'; };
        return WA.periodicals.configure({id:'invalid.id',days:[1],name:'见证'}).reason;
      });
    } finally { WA.store.chatId = keepChatId; }
  }

  // ── v2.194.0（U2）：跨模块原子提交链的三个码 —— **必须带可执行见证** ──
  //   它们是本版新增的公开失败归因，不是「存量未分类」；不给见证就等于让门禁替我们说
  //   「这些码没人会跑到」。
  {
    const CMw = WA.commit;
    if (CMw && typeof CMw.chain === 'function') {
      want('bad-chain', 'U2：链没给 fn（形状不合法）⇒ bad-chain，不是一句「链没成」');
      trip('bad-chain', function () { return CMw.chain({ site: 'witness:bad' }).reason; });
      want('steps-full', 'U2：单链步数超上限（16 是常量，不可配）⇒ steps-full 并报出断在第几步');
      trip('steps-full', function () { return CMw.step({ steps: new Array(16) }).reason; });
      want('refund-failed', 'U2：取消失败（托管退不回来）⇒ refund-failed —— 合约状态不因本笔改变（v2.194.0 批次②：此前异常被静默吞掉，合约照样记 cancelled）');
      trip('refund-failed', function () {
        const Cm = WA.commission;
        if (!Cm || typeof Cm.create !== 'function') return '';
        Cm.setSettings({ enabled: true });
        const o = WA.org;
        if (o && typeof o.setSettings === 'function') o.setSettings({ enabled: true });
        // 备料：让付款方（势力）确实付得起 30 —— 否则 create 会先在 canAfford 上拒收
        try {
          if (WA.org && typeof WA.org.setSettings === 'function') WA.org.setSettings({ enabled: true });
          WA.store.transact(function (d) {
            d.evolution = d.evolution || {};
            const fs2 = (d.evolution.factions = Array.isArray(d.evolution.factions) ? d.evolution.factions : []);
            if (!fs2.some(function (f) { return f && f.name === '见证商行'; })) {
              fs2.push({ id: 'fa_witness', name: '见证商行', power: 10, status: '稳固', relation: '中立', resources: { '金': 100 } });
            }
          }, 'witness:seed-faction');
        } catch (e) {}
        const made = Cm.create({ title: 'witness-refund', principal: '见证商行', principalKind: 'faction', agent: '见证工匠',
          reward: 30, item: '金', prepaid: 30, escrow: '查无此户', escrowKind: 'faction',
          stages: [{ label: 'S1', reward: 30 }] });
        const r = made && made.ok === true ? Cm.cancel(made.id, 'witness') : null;
        return r ? r.reason : '';
      });
      want('step-threw', 'U2：某一步抛错 ⇒ step-threw（世界未提交）—— 不把异常吞成「链成了」');
      trip('step-threw', function () {
        return CMw.chain({ opId: 'witness:threw', site: 'witness:threw', fn: function (c, d) {
          d.__witnessThrew = 1;
          CMw.step(null, { site: 'witness:threw:1' });
          throw new Error('witness throw');
        } }).reason;
      });
      want('chain-nested', 'U2：链嵌在链里（自己不嵌套自己）⇒ chain-nested 并报出外层那条的 opId');
      trip('chain-nested', function () {
        let inner = null;
        const r = CMw.chain({ opId: 'witness:nest-outer', site: 'witness:nest', fn: function (c, d) {
          d.__witnessNest = 1;
          CMw.step(null, { site: 'witness:nest:1' });
          inner = CMw.chain({ fn: function () { return true; } });
          return true;
        } });
        return [inner && inner.reason, r && r.reason];
      });
      // ── v2.195.0（U2 批次⑤）：跨层副作用那一族（`effect()` 的自己的失败面）──
      //   它不是「存量未分类」：`effect()` 是**新增的公开写口**，消费方（world-blueprint
      //   的 `mech` 前提登记）会真调它，故必须带**可执行见证**——在真链里真调、真撞。
      if (typeof CMw.effect === 'function') {
        want('bad-effect', 'U2 批次⑤：副作用登记给的不是函数（形状不合法）⇒ bad-effect'
          + ' —— 「这一步没做成」与「这一步做完了」在读数上必须分得开');
        trip('bad-effect', function () {
          let got = '';
          CMw.chain({ opId: 'witness:bad-effect', site: 'witness:bad-effect', fn: function (c, d) {
            d.__witnessBe = 1;
            CMw.step(null, { site: 'witness:bad-effect:1' });
            got = CMw.effect(null, 'witness-bad-effect', 'not-a-function').reason;
            return true;
          } });
          return got;
        });
        want('chain-effects-full', 'U2 批次⑤：单链副作用登记数达上限（8 是常量）⇒ chain-effects-full'
          + ' —— 无上限的「做完没」清单就是读不完的读数');
        trip('chain-effects-full', function () {
          let last = '';
          CMw.chain({ opId: 'witness:chain-effects-full', site: 'witness:chain-effects-full', fn: function (c, d) {
            d.__witnessEf = 1;
            CMw.step(null, { site: 'witness:chain-effects-full:1' });
            for (let i = 0; i < 9; i++) last = CMw.effect(null, 'e' + i, function () { return true; }).reason || last;
            return true;
          } });
          return last;
        });
      }
      // ── v2.212.0(优化 Q3):中断台账的自有失败面 ──
      //   两条都是**本版新增的公开归因**:`persistResume` 是新增的落盘写口,
      //   消费方(resumeStat / stat 的 faults 面)会真读它。不给见证就等于让门禁替我们说
      //   「这两个码没人能跑到」—— 而「写失败如实降级、不假装记上了」正是这一段的设计纪律,
      //   它必须能被跑出来才算数(与 U2 批次5 的 bad-effect / chain-effects-full 同规格)。
      //   打桩方式:临时替换 `WA.store.transact`(链自身那次走真实现,台账那次走桩),
      //   跑完**无条件还原** —— 宿主态跨 section 共享。
      if (typeof CMw.resumeStat === 'function') {
        want('resume-write-threw', 'Q3:中断落盘时 store.transact **抛错** ⇒ 吞成 resume-write-threw'
          + ' 并如实降级(不假装台账记上了,也不让异常穿出去把链的调用方搞挂)');
        trip('resume-write-threw', function () {
          const keep = WA.store.transact;
          let n = 0;
          WA.store.transact = function () {
            n++;
            if (n >= 2) throw new Error('witness resume transact threw');
            return keep.apply(WA.store, arguments);
          };
          try {
            CMw.chain({ opId: 'witness:rw-threw', site: 'witness:rw-threw',
              fn: function (c, d) { d.__witnessRw = 1; CMw.step(null, { site: 'witness:rw-threw:1' }); return false; } });
            return Object.keys(CMw.resumeStat().faults);
          } finally { WA.store.transact = keep; }
        });
        want('resume-write-failed', 'Q3:中断落盘时 store.transact 返回**未提交**(ok!==true)⇒ resume-write-failed'
          + ' —— 「事务没成」与「事务成了」在读数上必须分得开');
        trip('resume-write-failed', function () {
          const keep = WA.store.transact;
          let n = 0;
          WA.store.transact = function () {
            n++;
            if (n >= 2) return { ok: false };
            return keep.apply(WA.store, arguments);
          };
          try {
            CMw.chain({ opId: 'witness:rw-failed', site: 'witness:rw-failed',
              fn: function (c, d) { d.__witnessRw2 = 1; CMw.step(null, { site: 'witness:rw-failed:1' }); return false; } });
            return Object.keys(CMw.resumeStat().faults);
          } finally { WA.store.transact = keep; }
        });
      }
    }
  }
  function trip(code, fn) {
    try {
      const g = fn(); const arr = Array.isArray(g) ? g : [g];
      if (arr.indexOf(code) >= 0) { seen[code] = true; return true; }
      return false;
    } catch (e) { return false; }
  }
  /**
   * 深层见证：顶层读不到、但**被如实构造出来**的码。
   *   v2.117.0 有三条是这种：`opportunity.respond` 把行动侧的 `action-throw` / `no-action`
   *   包进 `actReason`，`recipe.apply` 把 `theme-throw` 包进 `themeReason` —— 它们都在
   *   返回体里，可顶层只有「外层的那个码」。不认它们，就等于把「归因被记下了」判成没发生。
   *   只把**目标码**记进 seen：`unexpected`（冒出来的新码）检测不受影响。
   */
  function tripDeep(code, fn) {
    try {
      const g = fn();
      let s = '';
      try { s = JSON.stringify(g); } catch (e2) { s = String(g); }
      if (String(s).indexOf(code) >= 0) { seen[code] = true; return true; }
      return false;
    } catch (e) { return false; }
  }
  /**
   * 异步见证:入口有两个口是 async 返回的(`WA.loadRetry` 是 async IIFE)。
   *   为什么不用 DEFERRED 绕过去:那会把「跑不出来」记成「已接受延后」,
   *   与「行为被改坏了」长得一模一样 —— 正是 coverage 模块要治的形态。
   *   这里用**同步推进 microtask** 的手法。它不是「假装跑过了」,前提有二,且都已立据:
   *     ① 被测的早退分支**同步执行到底**(函数体里没有 await),返回时 Promise 已 settled;
   *     ② 同一手法对**真异步**(setTimeout 链)必须**拿不到**结果(见下方 asyncPumpProof)。
   *   ②是这条手法的自证:没有它,「死等几轮」会把任何异步结果都算成「已跑出来」,
   *   上面那几条见证就成了恒真的。推进不动 ⇒ 见证失败(missing),门禁红灯,不静默不延后。
   *   影响面如实登记:它会顺带跑掉**当前 tick 里已入队**的其他微任务。由于只在「已 settled
   *   的 Promise」上调用(一次 `_tickCallback` 即到),实际效果是「把已入队的回调整理一遍」,
   *   不制造新的异步分支;消费方是门禁进程,不是产品运行时。
   */
  // PUMP：只用来「注册 then + 读回结果」的独立上下文（microtaskMode:'afterEvaluate'）。
  //   为什么必须是独立上下文（v2.230.0 收口，实测立据 /tmp/probe_x5.js）：
  //   `process._tickCallback()` 这个同步泵**只在调用点处于同步段时有效**。一旦调用点
  //   落在 microtask 上下文（`await` 恢复处、`then` 回调内、`nextTick` 内），V8 把当前
  //   microtask 队列标记为「正在排空」，`_tickCallback` 连续 8 次**全部空转**：
  //     实测 /tmp/repro_tick.js（Node v24.18.0）—— A 同步段 SETTLED:a ticks=1；
  //       B `await` 之后 NOT-SETTLED ticks=8；D `setTimeout` 回调内 SETTLED:d ticks=1。
  //   而 tests/run.js 在 19245 行挂载本锁时，其前有大量 `await`（17744…18029 行）
  //   ⇒ 全量回归里这三条见证**必然**拿不到结果（如实记成 missing 3 码），独立跑
  //   （同步段）**必然**拿得到 —— 「同一把锁独立绿、全量红」的真机理就在这一步，
  //   与产品源码、与任何前序节的残留都无关。
  //   换用的手法不是「换一种死等」：它把 `then` 的**注册**放进一个自带 microtask 队列
  //   的上下文（`microtaskMode:'afterEvaluate'` —— 该队列由 V8 在 runInContext 返回前
  //   排空），于是在**任何**调用点上下文里都能同步取回早已 settled 的值。
  //     实测 /tmp/probe_x5.js（见证体返回**原始 promise** + 本手法）——
  //       同步段 / await 之后 / 再一轮 microtask 三处读数一致：三条码全 HIT；
  //       真异步（setTimeout 链）三处全 miss（手法不是恒真）。
  //   为什么不能只改手法：若见证体自己先在主 realm 派生 `.then`，内层回调就排进
  //   **主 realm** 的队列（实测 /tmp/probe_fn.js / probe_x5 的 derived=Y 行：三处全 miss）
  //   ⇒ 必须同时让见证体返回原始 promise。两处一起改，缺一处都修不好。
  //   ⚠ 前提（如实登记，前一身法漏了这条，正是它让全量回归长期带红）：
  //     被见证的入口必须是**同步判完**的（返回时 Promise 已 settled）；
  //     若入口将来改成「先 await 再判」，这里同样拿不到 ⇒ 见证 missing ⇒ 红灯，
  //     那个契约变化应当被看见，而不是被一句「反正是异步的」糊过去。
  let _pumpCtx = null;
  function pumpCtx() {
    if (!_pumpCtx) _pumpCtx = require('vm').createContext({}, { microtaskMode: 'afterEvaluate' });
    return _pumpCtx;
  }
  function readBack(p) {
    const PC = pumpCtx();
    PC.__p = p;
    return require('vm').runInContext(
      '(function () { var o = { done: false, got: null, rej: false };'
      + ' __p.then(function (r) { o.done = true; o.got = r; },'
      + ' function () { o.done = true; o.rej = true; }); return o; })()', PC);
  }
  /**
   * 异步见证:入口有两个口是 async 返回的(`WA.loadRetry` 是 async IIFE)。
   *   为什么不用 DEFERRED 绕过去:那会把「跑不出来」记成「已接受延后」,
   *   与「行为被改坏了」长得一模一样 —— 正是 coverage 模块要治的形态。
   *   取值面如实登记(与「事实同宽」):结果若是对象且带 `reason`,取它的 `reason`;
   *   否则按原样参与匹配。**不**因此放宽:泵不动 ⇒ 仍判 missing。
   *   影响面如实登记:它在独立上下文里注册回调,只把**已 settled 的**值取回,
   *   不制造新的异步分支;消费方是门禁进程,不是产品运行时。
   */
  function tripAsync(code, fn) {
    let p = null;
    try {
      p = fn();
      if (!p || typeof p.then !== 'function') return false;
    } catch (e) { return false; }
    let o = null;
    try { o = readBack(p); } catch (e) { return false; }
    if (!o || !o.done) return false;      // 泵不动 ⇒ 见证失败(missing),门禁红灯,不静默不延后
    const got = o.got;
    const arr = Array.isArray(got) ? got : [got];
    const vals = arr.map(function (x) {
      return (x && typeof x === 'object' && typeof x.reason === 'string') ? x.reason : x;
    });
    if (vals.indexOf(code) >= 0) { seen[code] = true; return true; }
    return false;
  }
  /**
   * 上面那手法的**两向自证**读数(由 Q1 专锁断言,不进码面 —— 往 expect 里塞非码键会污染码面):
   *   settled   —— 对已 settled 的 Promise 必须拿到值(手法有效);
   *   realAsync —— 对 setTimeout 链必须**拿不到**(手法不是恒真);
   *   noPump    —— **不泵动**时,同一个已 settled 的 Promise 也必须拿不到
   *                (证明「拿到值」确实来自泵动,而不是 then 恰好同步跑了)。
   */
  const asyncPumpProof = (function () {
    // 与 tripAsync 同一手法、同一上下文；三读数各自成一条两向自证：
    //   settled   —— 对已 settled 的 Promise 必须拿到值（手法有效）；
    //   realAsync —— 对 setTimeout 链必须**拿不到**（手法不是恒真）；
    //   noPump    —— **不注册**时同一个已 settled 的 Promise 也必须拿不到
    //                （证明「拿到值」确实来自注册进那个上下文，而不是 then 恰好同步跑了）。
    function pump(p, doRegister) {
      if (!doRegister) {
        let done0 = false;
        p.then(function () { done0 = true; });
        return done0 ? 'unexpected' : null;
      }
      const o = readBack(p);
      return o && o.done ? o.got : null;
    }
    return {
      settled: pump(Promise.resolve('sync-settled'), true) === 'sync-settled',
      realAsync: pump(new Promise(function (res) { setTimeout(function () { res('real-async'); }, 5); }), true) === null,
      noPump: pump(Promise.resolve('sync-settled'), false) === null
    };
  })();
  /**
   * 深层异步见证（v2.620.0）：入口是 async、且结论**在 await 之后**才定的那种。
   *
   * 为什么 tripAsync 对它无效（实测立据，/tmp/pump-probe.js）：
   *   readBack 在**独立 vm 上下文**里注册 then，而那个上下文自带一个微任务队列
   *   （`microtaskMode: 'afterEvaluate'`）。本上下文的续体排在 await 之后，**不在**它的队列里，
   *   于是 done 永远 false —— 三种形态（一层 await / await 后再挂 then / 两层 await）实测全 false，
   *   再多推一个 tick 也一样。所以 tripAsync 只对「返回时 Promise 已 settled」的口有效。
   *
   * 这里改用 `process._tickCallback()`：它排的是**当前**上下文的微任务队列，同步段调用有效
   * （实测：一层 await 一次即到、两层 await 两次即到，见 asyncAwaitProof.settled）。
   * 边界如实登记：
   *   ① 只用在「回执由夹具注入的固定值」上（下面三条的 call 都是 Promise.resolve）——
   *      不靠等真实 IO，也不制造新的异步分支；
   *   ② 真异步（setTimeout 链）推不动 ⇒ 仍判 missing（asyncAwaitProof.realAsync 每次现算）；
   *   ③ 泵不动 ⇒ 返回 false，门禁红灯，不静默不延后。
   */
  function tripAwait(code, fn) {
    let p = null;
    try { p = fn(); if (!p || typeof p.then !== 'function') return false; } catch (e) { return false; }
    let done = false, got = null, failed = false;
    p.then(function (r) { done = true; got = r; }, function () { done = true; failed = true; });
    for (let i = 0; i < 12 && !done; i++) { try { process._tickCallback(); } catch (e) { break; } }
    if (!done || failed) return false;
    const arr = Array.isArray(got) ? got : [got];
    const vals = arr.map(function (x) {
      return (x && typeof x === 'object' && typeof x.reason === 'string') ? x.reason : x;
    });
    if (vals.indexOf(code) >= 0) { seen[code] = true; return true; }
    return false;
  }
  /**
   * tripAwait 的两向自证（与 asyncPumpProof 同口径，每次现算）：
   *   settled   —— 一层 await 的链必须取得到（手法有效）；
   *   realAsync —— setTimeout 链必须取不到（手法不是恒真）。
   */
  const asyncAwaitProof = (function () {
    let d1 = false, v1 = null;
    (async function () { const x = await Promise.resolve('await-settled'); return x; })()
      .then(function (r) { d1 = true; v1 = r; });
    for (let i = 0; i < 12 && !d1; i++) { try { process._tickCallback(); } catch (e) { break; } }
    let d2 = false;
    new Promise(function (res) { setTimeout(function () { res('real-async'); }, 5); })
      .then(function () { d2 = true; });
    for (let i = 0; i < 12 && !d2; i++) { try { process._tickCallback(); } catch (e) { break; } }
    return { settled: d1 && v1 === 'await-settled', realAsync: d2 };
  })();
  if (WA.store && WA.store.init) WA.store.init();
  WA.store.transact(function (d) {
    d.__zz = { n: 7, t: 'txt' };
    d.currents = [];
    d.evolution = d.evolution || {}; d.evolution.events = [{ id: 'E1' }];
    d.people = {
      '阿明': { id: 'p_阿明', name: '阿明', knowledge: {}, resources: { 粮: 10 } },
      '阿乙': { id: 'p_阿乙', name: '阿乙', knowledge: {}, resources: {} }
    };
  }, 'reject-witness:seed');

  // ── core/input-guard.js（v2.84.0：统一输入边界）──
  //   这三个码是**新增**的，故必须带可执行见证（否则门禁报「未分类」）。
  //   见证走产品真 API，且每条都用**同一入口的不同坏输入**触发不同归因——
  //   这正是本模块存在的意义：把「参数传错」与「合法但空」区分开，
  //   而不是像那 28 份自备兜底一样把它们一起塌成 'NaN' / '[object Object]' / 抛出。
  {
    const Ig = WA.inputGuard;
    if (Ig && typeof Ig.check === 'function') {
      want('non-finite', '输入边界：NaN/±Infinity 不得被升格成字面量（v2.84.0 新增）');
      trip('non-finite', function () { return [Ig.check(NaN).reason, Ig.check(Infinity).reason]; });
      want('blank', '输入边界：纯空白串不是有效文本（v2.84.0 新增）');
      trip('blank', function () { return [Ig.check('   ').reason, Ig.check('').reason]; });
      want('not-a-string', '输入边界：对象/数组/函数不得被隐式字符串化（v2.84.0 新增）');
      trip('not-a-string', function () { return [Ig.check({}).reason, Ig.check([]).reason, Ig.check(function () {}).reason]; });
    }
  }

  // ── engines/kaleidoscope.js ──
  function kinv(rec) { K.clearDerives(); K.setDerive(rec); const ev = K.evaluate();
    return ev.invalid.map(function (x) { return x.reason; })
      .concat(ev.missing.map(function (x) { return x.reason; })); }
  function kwhen(when) { K.clearRules(); K.setRule({ id: 'rw', when: when, text: 't' });
    return K.evaluate().skipped.map(function (x) { return String(x.reason).split('：')[0]; }); }
  want('bad-id', 'setDerive/setRule 传含空格的 id');
  trip('bad-id', function () { return [K.setDerive({ id: 'a b', op: 'range', path: '__zz.n', args: { min: 0, max: 1 } }).reason]; });
  trip('bad-id', function () { return [K.setRule({ id: 'a b', text: 'x' }).reason]; });
  want('bad-op', 'setDerive 传未知算子');
  trip('bad-op', function () { return [K.setDerive({ id: 'a', op: 'nope' }).reason]; });
  want('bad-path', 'setDerive 传空白 path（resolvePath 首筛，内部可达）');
  trip('bad-path', function () { return [K.setDerive({ id: 'a', op: 'range', path: '  ', args: { min: 0, max: 1 } }).reason]; });
  want('bad-segments', 'map 缺 segments / segments 里 max 非数');
  trip('bad-segments', function () { return kinv({ id: 'a', op: 'map', path: '__zz.n', args: {} }); });
  want('bad-range', 'range 缺 min/max 或 max<=min');
  trip('bad-range', function () { return kinv({ id: 'a', op: 'range', path: '__zz.n', args: { min: 5, max: 1 } }); });
  want('bad-number', 'formula 写 1.2.3');
  trip('bad-number', function () { return kinv({ id: 'a', op: 'formula', args: { expr: '1.2.3' } }); });
  want('bad-ref', 'formula 写 $+1（$ 后无名字）');
  trip('bad-ref', function () { return kinv({ id: 'a', op: 'formula', args: { expr: '$+1' } }); });
  want('bad-char', 'formula 写不认识的单字符');
  trip('bad-char', function () { return kinv({ id: 'a', op: 'formula', args: { expr: '@@' } }); });
  want('bad-word', 'formula 写裸单词');
  trip('bad-word', function () { return kinv({ id: 'a', op: 'formula', args: { expr: 'true' } }); });
  want('div-zero', 'formula 除以 0');
  trip('div-zero', function () { return kinv({ id: 'a', op: 'formula', args: { expr: '5/0' } }); });
  want('expr-too-long', 'formula 表达式超过长度闸');
  trip('expr-too-long', function () { return kinv({ id: 'a', op: 'formula', args: { expr: '1+'.repeat(200) + '1' } }); });
  want('unexpected-end', 'formula 尾部缺操作数');
  trip('unexpected-end', function () { return kinv({ id: 'a', op: 'formula', args: { expr: '1+' } }); });
  want('not-a-number', '非数值参与算术 / map 输入非数');
  trip('not-a-number', function () { return kinv({ id: 'a', op: 'map', path: '__zz.t', args: { segments: [{ max: 1, label: 'L' }] } }); });
  want('unbalanced-paren', 'formula 括号不配对');
  trip('unbalanced-paren', function () { return kinv({ id: 'a', op: 'formula', args: { expr: '(1+2' } }); });
  want('unexpected-token', 'formula 位置不对的符号');
  trip('unexpected-token', function () { return kinv({ id: 'a', op: 'formula', args: { expr: '(>1)' } }); });
  want('trailing-token', 'formula 尾部多余');
  trip('trailing-token', function () { return kinv({ id: 'a', op: 'formula', args: { expr: '1+2 3' } }); });
  want('unknown-derive', 'formula 引用不存在的派生量');
  trip('unknown-derive', function () { return kinv({ id: 'a', op: 'formula', args: { expr: '$nope+1' } }); });
  want('cycle', '两个派生量互相引用');
  trip('cycle', function () { K.clearDerives(); K.setDerive({ id: 'a', op: 'formula', args: { expr: '$b+1' } });
    K.setDerive({ id: 'b', op: 'formula', args: { expr: '$a+1' } });
    return K.evaluate().invalid.map(function (x) { return x.reason; }); });
  want('overflow', 'formula 结果溢出（本版修复后新可达）');
  trip('overflow', function () { return kinv({ id: 'a', op: 'formula', args: { expr: '9'.repeat(190) + ' * ' + '9'.repeat(190) } }); });
  want('too-many', '派生量 / 规则超过上限');
  trip('too-many', function () { K.clearDerives();
    for (let i = 0; i < 45; i++) K.setDerive({ id: 'd' + i, op: 'range', path: '__zz.n', args: { min: 0, max: 1 } });
    return [K.setDerive({ id: 'dx', op: 'range', path: '__zz.n', args: { min: 0, max: 1 } }).reason]; });
  trip('too-many', function () { K.clearRules();
    for (let i = 0; i < 45; i++) K.setRule({ id: 'r' + i, text: 't' });
    return [K.setRule({ id: 'rx', text: 't' }).reason]; });
  want('threw', 'setDerive 内部抛出');
  trip('threw', function () { return [K.setDerive({ get id() { throw new Error('boom'); } }).reason]; });
  want('missing', 'path 指向不存在的键');
  trip('missing', function () { return kinv({ id: 'a', op: 'range', path: 'no.such.key', args: { min: 0, max: 1 } }); });
  want('missing-operator', 'when 写 $n1（比较式缺比较符）');
  K.clearDerives(); K.setDerive({ id: 'n1', op: 'range', path: '__zz.n', args: { min: 0, max: 100 } });
  trip('missing-operator', function () { return kwhen('$n1'); });
  K.clearDerives(); K.clearRules();

  // ── actors/registry.js ──
  want('missing-name', 'registry 各入口空名');
  trip('missing-name', function () { return [Rg.setProfileSafe('', { personality: ['a'] }).reason]; });
  trip('missing-name', function () { return [Rg.setPersonaDice('', {}).reason]; });
  trip('missing-name', function () { return [Rg.idClear('').reason]; });
  want('not-object', 'setProfileSafe/setPersonaDice 传非对象');
  trip('not-object', function () { return [Rg.setProfileSafe('n', 's').reason]; });
  trip('not-object', function () { return [Rg.setPersonaDice('n', 5).reason]; });
  want('bad-shape', 'setProfileSafe 传非法形态节');
  trip('bad-shape', function () { const r = Rg.setProfileSafe('n', { personality: 123 });
    return (r.rejected || []).map(function (x) { return x.reason; }); });
  want('no-sections', 'setProfileSafe 传空节（无任何变更）');
  trip('no-sections', function () { return [Rg.setProfileSafe('n', {}).reason]; });
  want('bad-slot', 'setPersonaDice 指定不存在的槽位');
  trip('bad-slot', function () { return [Rg.setPersonaDice('n2', { d1: 1, d2: 2, d3: 3, d4: 4, d5: 5 }, { slot: 'ZZ' }).reason]; });
  want('incomplete-dice', 'setPersonaDice 骰面不完整');
  trip('incomplete-dice', function () { return [Rg.setPersonaDice('n2', { d1: 1 }).reason]; });
  want('not-bound', 'idClear 清未登记 id');
  trip('not-bound', function () { return [Rg.idClear('nobody-at-all').reason]; });

  // ── engines/intel.js ──
  want('missing-fields', 'intel 必填字段缺失');
  trip('missing-fields', function () { return [I.addIntel('', {}).reason]; });
  want('self-cause', 'addLink cause === effect');
  trip('self-cause', function () { return [I.addLink({ cause: 'X1', effect: 'X1' }).reason]; });
  want('unknown-subject', 'addIntel 传未知 about 主体');
  trip('unknown-subject', function () { return [I.addIntel('阿明', { claim: 'c', source: 's', level: I.LEVELS[0], about: '未登记主体' }).reason]; });
  want('missing-route', 'addIntel 只给了路程一端');
  trip('missing-route', function () { return [I.addIntel('阿明', { claim: 'c', source: 's', level: I.LEVELS[0], from: 'A' }).reason]; });
  want('unknown-cause', 'addLink 传不存在的因');
  trip('unknown-cause', function () { return [I.addLink({ cause: '不存在的因', effect: 'E9' }).reason]; });
  want('missing-effect', 'explain 查无此后果');
  trip('missing-effect', function () { return [I.explain('不存在的后果').reason]; });
  want('unexplained', 'explain 后果存在但无可用原因');
  trip('unexplained', function () { WA.store.transact(function (d) { d.currents = [{ id: 'Z2', title: 'Z2', causes: [] }]; }, 'reject-witness:z2');
    return [I.explain('Z2').reason]; });

  // ── engines/life.js ──
  want('missing-person', 'life 各入口空人名');
  trip('missing-person', function () { return [Lf.addGoal('', { text: 'x' }).reason]; });
  want('missing-text', 'addGoal 空目标文本');
  trip('missing-text', function () { return [Lf.addGoal('__W_人间', {}).reason]; });
  want('bad-kind', 'addCommitment 传非法承诺类型');
  trip('bad-kind', function () { return [Lf.addCommitment('__W_人间', { target: 't', text: 'x', kind: 'nope' }).reason]; });
  want('bad-time', 'addSchedule end<=start');
  trip('bad-time', function () { return [Lf.addSchedule('__W_人间', { activity: 'a', start: 10, end: 5 }).reason]; });
  want('time-conflict', 'addSchedule 与已有活动重叠');
  trip('time-conflict', function () {
    Lf.addSchedule('__W_人间', { activity: '巡逻', start: 0, end: 100 });
    return [Lf.addSchedule('__W_人间', { activity: '巡逻2', start: 50, end: 150 }).reason]; });
  // v2.132.0（O19）：跨会话轮转游标的落盘失败出口 —— 新增码，故必须带可执行见证。
  //   为什么它是**现网会发生的局面**（而非死表）：配额写满 / 隐私模式下的 setItem 抛错
  //   是本仓已有先例（auditLog 的 flush-failed 走的就是这条）。
  //   打桩方式与 auditLog 段同规格：临时替换 `WA.mainWin`（`win()` 与 settingsBus 的真源
  //   都是 `(WA.mainWin || window).localStorage`），跑完**无条件还原** —— 宿主态跨 section 共享。
  //   要点：这盏桩必须**同时**让 `getItem` 读出 `crossSession:true`（否则 `turnCfg()` 为假，
  //   首行就以 disabled 返回、跑不到写分支），并让 `setItem` 抛错 —— 一个桩管住两个条件。
  want('write-failed', 'life.tick：游标落盘时 setItem 抛错 ⇒ 吞成 write-failed 并如实进返回值'
    + '（不假装落盘成功，也不让异常穿出去把调用方搞挂；v2.132.0 O19）');
  trip('write-failed', function () {
    const keepWin = WA.mainWin;
    WA.mainWin = { localStorage: {
      getItem: function (k) { return k === 'worldaxis_life_settings_v1'
        ? JSON.stringify({ enabled: true, crossSession: true }) : null; },
      setItem: function () { throw new Error('witness quota exceeded'); },
      removeItem: function () {}, key: function () { return null; }, length: 0
    } };
    try { return [Lf.tick({ now: 30 }).turn.reason]; }
    finally { WA.mainWin = keepWin; }
  });

  // ── engines/causal.js ──
  want('missing-fields', 'causal 必填字段缺失');
  trip('missing-fields', function () { return [C.settle('', '').reason]; });
  want('missing-chain', 'causal 查无此链');
  trip('missing-chain', function () { return [C.settle('无此链', 'x').reason]; });
  want('bad-args', 'defer 传 0 或非数');
  trip('bad-args', function () { return [C.defer('无此链', 0).reason]; });
  // v2.84.0（B5）：`not-acted` **不进见证表**，这是门禁自己的词法契约决定的，不是省事：
  //   本门禁只认**内联字面量** `reason: 'x'`（见 tests/reject-code-gate.js 的 CODE_RE 注释：
  //   拼接写法 `reason: 'already-' + st` 代码不定，故不归一，其稳定性由**各引擎专锁**负责）。
  //   而 `not-acted` 是 `settleBlockReason()` 的返回值，经变量进 `reason: block` —— 属拼接码。
  //   实测（v2.84.0 全量 r6）：把它放进 want() 之后，扫描面 282 里根本没有这个码，
  //   于是 `witnessed(69) + dead(3) + base(211) = 283 > total 282`，划分立刻胀出 1 项。
  //   ——「台账里的码必须真在现场」这条纪律是对的：账本不能比现实胖。
  //   它的**可达性证明**因此落在引擎专锁上（两处，都要跑）：
  //     · tests/causal-v2620.js [15]：还没发生不得结算，且行动发生后同项必须放开；
  //     · tests/reject-lock-v2780.js 的 probeNotActed：走真 API 建链 → tick(条件未足) → settle 被拒。

  // ── engines/org.js ──
  if (O && O.setSettings) O.setSettings({ enabled: true });
  want('bad-resource', 'grant/transfer 空资源名或非正数量');
  trip('bad-resource', function () { return [O.grant('person', '阿明', '', 1).reason]; });
  want('missing-holder', 'grant 持有方不存在');
  trip('missing-holder', function () { return [O.grant('person', '查无此人', '粮', 1).reason]; });
  want('insufficient', 'transfer 资源不足（须两个不同持有方）');
  trip('insufficient', function () { return [O.transfer('person', '阿明', 'person', '阿乙', '粮', 999).reason]; });

  // ── engines/world.js / weather.js ──
  want('no-journey', 'where() 某人无任何行程记录');
  trip('no-journey', function () { return [Wd.where('从未出发的人').reason]; });
  want('no-clock', 'weather.season 在无世界钟时');
  trip('no-clock', function () {
    let keep; WA.store.transact(function (d) { keep = d.clock.dayIndex; delete d.clock.dayIndex; }, 'reject-witness:noclock');
    const r = Wt.season();
    WA.store.transact(function (d) { d.clock.dayIndex = keep; }, 'reject-witness:clockback');
    return [r.reason]; });
  want('world-missing', 'travelOf 在 world 未装载时');
  trip('world-missing', function () { const keep = WA.world; WA.world = null;
    let r = null; try { r = I.addIntel('阿明', { claim: 'c', source: 's', level: I.LEVELS[0], from: 'A', to: 'B' }); } catch (e) { r = null; }
    WA.world = keep; return r ? [r.reason] : []; });

  // ── v2.78.0 本版新可达/新具名的两个码 ──
  //   bad-delta：gauge.step 此前把「delta 不是数」并进 missing-fields，且 typeof NaN === 'number'
  //     恒真使 NaN 直接落盘并进注入段。本版拆出独立码：两个根因在诊断面可分。
  //   bad-weight：rivalry.declare 此前对非数 weight 静默降级 50 ⇒ bad-weight 只在 0..100 外可达
  //     （半个不可达）。本版先判有限数再判域，该码对非数输入同样可达。
  want('bad-delta', 'gauge.step 传 NaN / ±Infinity（本版从 missing-fields 里拆出的独立根因）');
  trip('bad-delta', function () { const G = WA.gauge; const keep = G.getSettings(); G.setSettings({ enabled: true });
    G.create('__wd'); const r = G.step('__wd', NaN, 'ev'); G.setSettings(keep);
    return [r.reason]; });
  want('bad-weight', 'rivalry.declare 传非数 / 非有限 weight（本版从静默降级改为如实拒收）');
  trip('bad-weight', function () { const R2 = WA.rivalry; const keep = R2.getSettings(); R2.setSettings({ enabled: true });
    const r = R2.declare('w甲', 'w乙', 'w丙', NaN); R2.setSettings(keep);
    return [r.reason]; });
  // ── engines/events.js（v2.81.0 第十五面：排期 ≠ 触发）──
  //   为什么必须补这 6 条：它们随 v2.81.0 新引入，此前既无见证也不在基线台账里，
  //   门禁会如实报「未分类」。按第十二面口径，正解不是把码删掉而是把它真跑出来。
  //   每条见证都走**产品真 API**，且刻意经过 schedule() 的写闸（先 enabled=true），
  //   不是绕过闸门直造状态——见证的意义正是「这条拒收路径真的在现网可达」。
  //   EF 在每条之后复位事件容器：见证之间共享同一个 WA，不复位会让
  //   「同 id 仍在活动态 ⇒ duplicate」之类的串扰变成假见证（v2.81.0 专锁踩过同款坑）。
  function EF() { if (!WA.store || !WA.store.transact) return;
    WA.store.transact(function (d) { d.events = { rows: [], failQueue: [], res: [] }; }, 'reject-witness:events-reset'); }
  function ES() { const keep = (Ev && Ev.getSettings) ? Ev.getSettings() : null;
    if (Ev && Ev.setSettings) Ev.setSettings({ enabled: true }); return keep; }
  function EK(keep) { if (Ev && Ev.setSettings && keep) Ev.setSettings(keep); EF(); }
  want('bad-priority', 'events.schedule 传越界优先级 99（合法域 0..9）');
  trip('bad-priority', function () { const keep = ES();
    try { return [Ev.schedule({ id: 'z1', title: 't', priority: 99 }).reason]; } finally { EK(keep); } });
  want('bad-trigger', 'events.schedule 排期参数不成形（repeat 缺正 intervalMs / delayed 缺 at|inMs / conditional 缺 condition）');
  trip('bad-trigger', function () { const keep = ES();
    try { return [
      Ev.schedule({ id: 'z2', title: 't', kind: 'repeat' }).reason,
      Ev.schedule({ id: 'z3', title: 't', kind: 'delayed' }).reason,
      Ev.schedule({ id: 'z4', title: 't', kind: 'conditional' }).reason]; } finally { EK(keep); } });
  want('condition-unmet', 'events.claim 时不传 metConditions（世界条件未足 ⇒ 状态零变化）');
  trip('condition-unmet', function () { const keep = ES();
    try { Ev.schedule({ id: 'z5', title: 't', kind: 'conditional', condition: '城门开' });
      return Ev.claim().blocked.map(function (b) { return b.reason; }); } finally { EK(keep); } });
  want('duplicate', 'events.schedule 同 id 且仍在活动态（不静默覆盖既有排期）');
  trip('duplicate', function () { const keep = ES();
    try { Ev.schedule({ id: 'z6', title: 't' });
      return [Ev.schedule({ id: 'z6', title: 't' }).reason]; } finally { EK(keep); } });
  want('not-active', 'events.cancel/replace 打在终态行上（已结束的排期不可再动）');
  trip('not-active', function () { const keep = ES();
    try { Ev.schedule({ id: 'z7', title: 't' }); Ev.cancel('z7', '见证');
      return [Ev.cancel('z7', 'again').reason, Ev.replace('z7', {}).reason]; } finally { EK(keep); } });
  want('not-claimed', 'events.complete 对未认领的行回报（没认领不许宣称做完）');
  trip('not-claimed', function () { const keep = ES();
    try { Ev.schedule({ id: 'z8', title: 't' });
      return [Ev.complete('z8', { ok: true }).reason]; } finally { EK(keep); } });
  // ── v2.116.0（规划 01 的 A2 第二段）新增两码 ──
  want('budget', 'events.claim 本轮预算用尽 ⇒ 超额者进 deferred（显式留痕，不是静默跳过）');
  trip('budget', function () { const keep = ES();
    try { const cfg = Ev.getSettings(); Ev.setSettings({ maxClaims: 1 });
      Ev.schedule({ id: 'z9a', title: 't' }); Ev.schedule({ id: 'z9b', title: 't' });
      const out = Ev.claim(Date.now() + 1000, {});
      Ev.setSettings(cfg);
      return (out.deferred || []).map(function (x) { return x.reason; }); } finally { EK(keep); } });
  want('duplicate-receipt', 'events.complete 同一 opId 二次回报（重放不二次结算）');
  trip('duplicate-receipt', function () { const keep = ES();
    try { Ev.schedule({ id: 'z10', title: 't' }); Ev.claim(Date.now() + 1000, {});
      Ev.complete('z10', { ok: true });
      return [Ev.complete('z10', { ok: true }).reason]; } finally { EK(keep); } });
  // ── engines/checkpoints.js（v2.82.0 第十六面：快照与分支）──
  //   这 11 个码全部**可达**，故逐条补真见证（不是声称可达）。
  const Cp = WA.checkpoints;
  function cpReset(patch) {
    LS.clear(); try { WA.store.init(); } catch (e) {}
    Cp.setSettings(Object.assign({ enabled: true, maxSlots: 6, autoEvery: 0, autoSlots: 2 }, patch || {}));
  }
  want('bad-scope', 'checkpoints.resolveScope 传不在白名单里的范围');
  trip('bad-scope', function () { cpReset(); return [Cp.resolveScope('nope', []).reason]; });
  want('missing-keys', 'checkpoints 取 module/scene 范围却不给键');
  trip('missing-keys', function () { cpReset(); return [Cp.resolveScope('module', []).reason]; });
  want('unknown-keys', 'checkpoints 点名了骨架里没有的顶层键');
  trip('unknown-keys', function () { cpReset(); return [Cp.resolveScope('scene', ['__nope__']).reason]; });
  want('guarded-key', 'checkpoints 显式点名守卫键（schemaVersion）存快照');
  trip('guarded-key', function () { cpReset(); return [Cp.resolveScope('module', ['schemaVersion']).reason]; });
  want('lib-unreadable', '快照库读不出时 save/read 一律拒收（绝不覆盖写）');
  trip('lib-unreadable', function () {
    cpReset(); Cp.save('甲', { scope: 'global' });
    LS.setItem(Cp.stat().key, '{broken');
    return [Cp.save('乙', { scope: 'global' }).reason, Cp.read('c1').reason];
  });
  want('bad-format', '信封格式号非有限值 / 不是 JSON / 没有 worldaxisCheckpoint 标记');
  trip('bad-format', function () {
    cpReset();
    return [Cp.migrate({ worldaxisCheckpoint: 'x' }).reason,
      Cp.importOne('{not json').reason, Cp.importOne({ nope: 1 }).reason];
  });
  want('too-new', '信封格式号高于本引擎支持的 FORMAT');
  trip('too-new', function () { cpReset(); return [Cp.migrate({ worldaxisCheckpoint: 99 }).reason]; });
  want('no-migration', '信封版本更旧但没有登记对应迁移步骤（不猜）');
  trip('no-migration', function () { cpReset(); return [Cp.migrate({ worldaxisCheckpoint: 0 }).reason]; });
  want('checksum-mismatch', '信封校验和与正文对不上（搬运途中被改写）');
  trip('checksum-mismatch', function () {
    cpReset();
    const a = Cp.save('甲', { scope: 'global' });
    const ex = Cp.exportOne(a.id);
    const tampered = JSON.parse(ex.text);
    tampered.checksum = 'kdeadbeef';
    return [Cp.importOne(tampered).reason];
  });
  want('not-due', '自动快照开了但这一轮还没轮到（与 disabled 各自成词）');
  trip('not-due', function () {
    cpReset({ autoEvery: 3 });
    return [Cp.tick().reason];
  });
  //   v2.197.0（Y3）：`slots-full` —— 手动档满了的**拒收**（不是静默挤出）。
  //   为什么它是「新增未分类」而不是「存量」：旧口径下手动档满会丢最旧一份并报 ok:true，
  //   这条码根本不存在。Y3 把它立起来（探针实测：手动 1..4 存到第 4 份时第 1 份无声消失），
  //   故必须带**可执行见证**——用产品真 API 真把它跑出来，而不是挂一句「应该有」。
  want('slots-full', 'checkpoints.save：手动档已达 maxSlots ⇒ 拒收并交回现有清单（不替玩家丢档；自动档走环形保留不受此限）');
  trip('slots-full', function () {
    cpReset({ maxSlots: 1 });
    const one = Cp.save('手动甲', { scope: 'global' });
    if (!one.ok) return [];
    return [Cp.save('手动乙', { scope: 'global' }).reason];
  });
  // ── v2.200.0（第四批 Y5）：世界快照与整包搬运的六个新码 ──
  //   六条全是**本版新增的公开失败归因**（导出侧两种「读不出」/ 导入侧三种拒收 /
  //   快照库写失败），不是存量未分类。本仓口径：「文件在场」不构成分类依据 ——
  //   码要有可执行见证才算有归属（见证 = 用产品真 API 把它跑出来）。
  {
    const S5 = WA.worldSnapshot;
    if (S5 && typeof S5.exportSnapshot === 'function') {
      // ① `empty-world`：世界一个键都没有 ⇒ 如实报「读不出」，不拿空快照冒充。
      //    ⚠ 前置必须真置出来：mock 宿主的 store.get() 出生即 96 键骨架，
      //    「空世界」默认造不出 ⇒ 临时把读取面换成空对象（走的是源码那条分支）。
      want('empty-world', 'Y5：世界一个键都没有 ⇒ exportSnapshot 如实报「读不出」，不拿空快照冒充');
      trip('empty-world', function () {
        const keep = WA.store.get;
        try {
          WA.store.get = function () { return {}; };
          return S5.exportSnapshot({}).reason;
        } finally { WA.store.get = keep; }
      });
      // ② `empty-snapshot`：点名要导的面一个都不在场 —— 与「世界是空的」**分列**
      //    （一个说「世界读不出」，一个说「你要的那几面不在这局里」，处置不同）。
      want('empty-snapshot', 'Y5：点名要导的面一个都不在场 ⇒ empty-snapshot 并逐项报缺席面');
      trip('empty-snapshot', function () {
        return S5.exportSnapshot({ faces: ['notARealFace', 'alsoNotReal'] }).reason;
      });
      const t5 = S5.toJSON({});
      const snapText = t5.ok ? t5.text
        : '{"wsVer":1,"schemaVersion":1,"faces":{"people":{"A":{"name":"甲"}}}}';
      // ③ `bad-snapshot-ver`：格式版本不在受支持面 ⇒ 拒收并说明差异（边界 2：不静默降级）。
      want('bad-snapshot-ver', 'Y5：快照格式版本不在 ACCEPTED ⇒ 拒收并说明差异（不做「尽力而为」的降级）');
      trip('bad-snapshot-ver', function () {
        const bad = JSON.parse(snapText);
        bad.wsVer = 99;
        return S5.checkCompat(bad).reason;
      });
      // ④ `schema-ahead`：快照存档 schema **比当前新** ⇒ 拒收；
      //    比当前旧则放行但如实标注（两种方向处置不同，故只有「更新」这一侧进本码）。
      want('schema-ahead', 'Y5：快照 schema 高于当前世界 ⇒ schema-ahead（拒收，不拿旧世界硬装新存档）');
      trip('schema-ahead', function () {
        const ahead = JSON.parse(snapText);
        ahead.schemaVersion = 999;
        return S5.checkCompat(ahead).reason;
      });
      // ⑤ `budget-exceeded`：超预算**拒收而不截断** —— 截断会让「搬过来了」变成半句话。
      //    真读口是 previewImport 的 capacityReason（导入侧的第一个闸）。
      want('budget-exceeded', 'Y5：快照体积超预算 ⇒ budget-exceeded（拒收，绝不静默截断）');
      trip('budget-exceeded', function () {
        const big = JSON.parse(snapText);
        big.bytes = 3 * 1024 * 1024;   // 引擎 MAX_BYTES = 2 MiB
        const pv = S5.previewImport(big, {});
        return [pv && pv.capacityReason, (pv && pv.reason)].filter(Boolean);
      });
      // ⑥ `ls-write-failed`：快照库写失败要如实报，不能让「存下了」与实际相反。
      //    ⚠ 两处病灶定位（各红过一轮）：
      //      · `lsSet` 走 **window.localStorage.setItem**，摘 global.localStorage 碰不到；
      //      · `libPut` **不是导出面**，须经 importSnapshot 的 newslot 支真走一次。
      want('ls-write-failed', 'Y5：快照库写入抛 ⇒ 如实报 ls-write-failed（不把「没存下」报成存下了）');
      trip('ls-write-failed', function () {
        const w = (typeof window !== 'undefined' && window.localStorage) || global.localStorage;
        if (!w || typeof w.setItem !== 'function') return '';
        const keep = w.setItem;
        try {
          w.setItem = function () { throw new Error('见证：库写失败'); };
          return S5.importSnapshot(snapText, { mode: 'newslot' }).reason;
        } finally { w.setItem = keep; }
      });
      // 7 `rename-unsupported`(v2.211.0 优化 Q2):快照里某条人物记录的 `id` 与**自身键**
      //   不一致 ⇒ 勾「改名装进来」时**如实拒收**,不把这份自相矛盾搬进新世界。
      //   为什么可达、且必须留见证:本仓 `people` 的键就是身份(`personId = 'p_' + name`),
      //   改名 = 改键 + 同步 id/name + 同步跨面引用;若源记录的 id 与键本身就矛盾,
      //   改名只会把矛盾一起搬过去 —— 计划原文正是「未知/不安全的结构拒收或另存新槽」。
      //   见证前提:本地须有一个**同名**的人(否则不冲突、不进重命名计划)。
      want('rename-unsupported', 'Q2:人物记录 id 与自身键不一致 ⇒ 改名导入如实拒收(不搬矛盾进新世界)');
      trip('rename-unsupported', function () {
        const nm = '__w2211_甲';
        WA.store.transact(function (d) {
          d.people = d.people || {};
          d.people['p_' + nm] = { id: 'p_' + nm, name: nm, knowledge: {} };
        }, 'reject-witness:v2211-rename-seed');
        const badRename = {
          wsVer: 1, schemaVersion: 1, sig: 'w2211', bytes: 10,
          faces: { people: {} }
        };
        badRename.faces.people['p_' + nm] = { id: 'p_别的', name: nm, knowledge: {} };
        return S5.importSnapshot(badRename, { onConflict: 'rename' }).reason;
      });
    }
  }
  // ── v2.85.0（B2 地域与交通 + B1 人物生活）六个新码 ──
  //   场景**必须记忆化**：这批探针会登记地点（甲/乙/丙）与人物（独1/独2），
  //   重复跑第二次时「甲已登记」「独1 已有承诺」都会改变结论——首跑才对得上，二跑就成了另一个场景。
  //   （实测：不记忆化时 trip 里第二次跑 parent-locked 会拿到 admitted，因为归属已被第一次补全。）
  let MEMO2850 = null;
  function codes2850() {
    if (MEMO2850) return MEMO2850;
    const out = {};
    const T = '__w2850_';
    // 世界织体面：层级（归属）/ 通行量（走得动）
    Wd.setSettings({ enabled: true });
    out['unknown-parent'] = Wd.addPlace({ name: T + '丁', parent: T + '不存在' }).reason;
    out['self-parent'] = Wd.addPlace({ name: T + '戊', parent: T + '戊' }).reason;
    Wd.addPlace({ name: T + '甲' });
    Wd.addPlace({ name: T + '乙', parent: T + '甲' });
    out['parent-cycle'] = Wd.addPlace({ name: T + '甲', parent: T + '乙' }).reason;
    Wd.addPlace({ name: T + '丙', parent: T + '甲' });
    out['parent-locked'] = Wd.addPlace({ name: T + '丙', parent: T + '乙' }).reason;
    Wd.addRoad(T + '甲', T + '乙', 10, 1);
    Wd.depart(T + '行甲', T + '甲', T + '乙', 0);
    out['road-crowded'] = Wd.depart(T + '行乙', T + '甲', T + '乙', 0).reason;
    // 人物生活面：单向宣布的合作 ≠ 已建立的协作
    Lf.setSettings({ enabled: true, maxPeople: 4 });
    Lf.addCommitment(T + '独1', { kind: 'cooperation', target: T + '独2', text: '合办义仓' });
    Lf.tick({ now: 20 });
    const p = (WA.store.get() || {}).people['p_' + T + '独1'];
    const d = p && p.life && p.life.lastDecision;
    out['unreciprocated'] = d ? d.reason : '';
    MEMO2850 = out;
    return out;
  }
  want('unknown-parent', '登记的父级必须已登记（v2.85.0 B2：不猜「大概同城」）');
  trip('unknown-parent', function () { return [codes2850()['unknown-parent']]; });
  want('self-parent', '地点不得以自己为父级（v2.85.0 B2）');
  trip('self-parent', function () { return [codes2850()['self-parent']]; });
  want('parent-cycle', '补全归属会让父子互相归属 ⇒ 拒收（v2.85.0 B2）');
  trip('parent-cycle', function () { return [codes2850()['parent-cycle']]; });
  want('parent-locked', '已有归属不得被冲突改写（v2.85.0 B2：无→有是补全、x→y 才是改写）');
  trip('parent-locked', function () { return [codes2850()['parent-locked']]; });
  want('road-crowded', '路段容量满 ⇒ 拒收且不落盘（v2.85.0 B2：走得通 ≠ 现在走得动）');
  trip('road-crowded', function () { return [codes2850()['road-crowded']]; });
  want('unreciprocated', '单向宣布的合作不得被当作已建立的协作（v2.85.0 B1）');
  trip('unreciprocated', function () { return [codes2850()['unreciprocated']]; });
  // v2.87.0：B6/B7 暴露的码——一律用产品真 API 跑出来，不靠声称。
  //   unknown-action：previewIntervention 的 action 不在 advance/cancel/settle 内时的出口。
  //   注意行校验在动作分发**之前**：得先有一条真链，否则先撞 missing-chain。
  want('unknown-action', '干预预览的未知动作被显式拒收（v2.87.0 B6，不静默当作 advance）');
  trip('unknown-action', function () {
    // 先让前因真实存在（addChain 只认已存在的世界事实，否则未知前因先拦）
    WA.store.transact(function (d) {
      d.worldFacts = [{ id: 'wf_v2870', key: '下雨', value: '是' }];
      d.causal = { chains: [], settled: [] };
    }, 'reject-witness:v2870-seed');
    const chain = C.addChain({ cause: '下雨', action: '带伞' });
    return [C.previewIntervention(chain.id, 'nope').reason];
  });
  //   unknown-theme：theme.apply 对未登记题材**拒收且不改状态**
  //     （v2.87.0 B7；承诺面是「未知题材不静默当空集」，故必须真跑 apply 而不是只问 known）。
  want('unknown-theme', '未知题材拒收且不改设置（v2.87.0 B7：不静默当空集）');
  trip('unknown-theme', function () { return [WA.theme.apply(['no-such-theme']).reason]; });
  // v2.147.0（W1）：因果追溯图谱暴露的码。traceGraph 对「查无此事实」如实拒答——
  //   空输入（missing-fields）与查无此事实（no-trace）是两个不同的码：前者连根都没给，
  //   后者给了根但世界里没有它。见证真跑启用态引擎（与 unknown-action 同法先置种子面）。
  want('no-trace', 'traceGraph 查无此事实如实拒答（v2.147.0 W1）');
  trip('no-trace', function () {
    C.setSettings({ enabled: true });
    return [C.traceGraph('reject-witness-v2147-no-such-fact').reason];
  });
  // v2.89.0 O2：磁带面（rand 六口 + causal 两口）暴露的码。
  //   这一段本身就是本版「取证不得靠声称」的同一把尺子用在自家新口上：
  //   12 个码逐个用真 API 跑出来，唯一跑不到的（end-failed）进死表并附可复算前提。
  const Rn = WA.rand;
  // ── v2.98.0 P2：磁带**导出**面暴露的码（本段必须落在**任何录制之前**，理由见下）──
  //   它与下面那一族（回放面）不同：那一族答「能不能拿这卷去重放」，这一条答
  //   「本侧现在有没有卷可以带出去」。两者都说「没有卷」，但一个说的是**入参不是卷**，
  //   另一个说的是**本侧根本没有卷**——混成一句，面板就只能用同一句话回答
  //   「你还没录过」与「你粘错东西了」两件完全不同的事。
  //
  //   为什么必须放在最前（本版实测踩到）：`endTape()` 会把收卷后的磁带留在 `__lastTape`，
  //   而那份留存是**只写不读不删**的（O2 立的口径：取证不得擦掉证据，`stopReplay` 也只
  //   丢走位索引用在卷）。于是一旦本进程里录过**任何**一卷，「本侧无卷」这个局面就再也
  //   不出现了——把这条见证写在录制之后，它跑出来的永远是别的码（首版正是如此：实际
  //   产出 bad-tape）。所以它的落点是「一个从没录过卷的会话」，也就是本段的位置。
  want('no-tape', 'tapeVol 在本侧无卷（无从调用的在卷、也没有留存卷）时如实拒答（v2.98.0 P2）');
  trip('no-tape', function () { return [Rn.tapeVol().reason]; });
  want('in-replay', '回放中拒绝开新卷（v2.89.0 O2：取证期间不得改被取证对象）');
  trip('in-replay', function () {
    Rn.seed(4242);
    // 先自纠一处写法：beginTape 返回的是**回执**（{ok, seed, mode}），磁带只能从
    //   endTape().tape 取。写成 `replay(beginTape(...).tape)` 会因入参 undefined 走 bad-tape，
    //   根本没进入回放态，于是这条见证看着「没跑出 in-replay」。
    Rn.beginTape(true);
    const e = Rn.endTape();
    const rr = Rn.replay(e.tape);
    const r = rr.ok ? Rn.beginTape(true) : { reason: 'replay-not-armed' };
    Rn.stopReplay();
    return [r.reason];
  });
  want('already-recording', '录制中拒绝再开一卷（防一卷覆盖一卷、前一卷静默丢失）');
  trip('already-recording', function () {
    Rn.beginTape(true);
    const r = Rn.beginTape(true);
    Rn.endTape();
    return [r.reason];
  });
  want('not-recording', '无在卷时收卷被如实拒收（不伪造一卷空磁带）');
  trip('not-recording', function () {
    Rn.stopReplay();
    const t = Rn.tape();
    if (t && t.open) Rn.endTape();
    return [Rn.endTape().reason];
  });
  want('bad-tape', 'replay 收到不是磁带的入参时如实拒收（不按空卷假装走一遍）');
  trip('bad-tape', function () { return [Rn.replay(null).reason, Rn.replay({}).reason]; });
  want('tape-open', '未收卷的磁带拒绝回放（它还在录，值不完整）');
  trip('tape-open', function () {
    Rn.beginTape(true);
    const t0 = Rn.tape();
    const r = Rn.replay({ seed: t0.seed, entries: [], open: true });
    Rn.endTape();
    return [r.reason];
  });
  want('recording', '录制中拒绝进入回放（否则这一次推进既录又放、两边都不是）');
  trip('recording', function () {
    Rn.beginTape(true);
    const r = Rn.replay({ seed: 1, entries: [], open: false });
    Rn.endTape();
    return [r.reason];
  });
  want('tape-without-values', '只记位置的磁带拒绝回放（无处取值就别假装能重放）');
  trip('tape-without-values', function () {
    return [Rn.replay({ seed: 1, entries: [{ c: 'x', k: 'd' }], noValues: true }).reason];
  });
  want('not-replaying', '未在回放时退出被如实拒收（不谎报「刚结束了一次回放」）');
  trip('not-replaying', function () {
    Rn.stopReplay();
    return [Rn.stopReplay().reason];
  });
  want('no-seed', '无种子的磁带如实拒收复核（不假装复核过）');
  trip('no-seed', function () { return [Rn.verifyTape({ seed: null, entries: [] }).reason]; });
  want('bad-seed', '非有限种子如实拒收复核（NaN/Infinity 不得被当成某个种子）');
  trip('bad-seed', function () { return [Rn.verifyTape({ seed: 'x', entries: [] }).reason]; });
  want('bad-fn', 'causal.record / replayWith 收到非函数时如实拒收');
  trip('bad-fn', function () {
    return [WA.causal.record(null).reason, WA.causal.replayWith({ seed: 1, entries: [] }, null).reason];
  });
  want('rand-absent', '随机源缺席时如实拒收（不静默降级成「录了一卷空的」）');
  trip('rand-absent', function () {
    const keep = WA.rand;
    try {
      WA.rand = undefined;
      return [WA.causal.record(function () { return 1; }).reason,
        WA.causal.replayWith({ seed: 1, entries: [] }, function () { return 1; }).reason];
    } finally { WA.rand = keep; }
  });
  // v2.90.0 O3：每轮执行解释（render.explain）暴露的两个码。
  //   与 O2 那一段同尺子——新出口的拒收必须**用真 API 跑出来**，不能只在源码里「存在」。
  //   两个码是同一入口的两种不同局面：「从没注入过」与「问的不是这一轮」，
  //   分列的意义正在于此（前者是空，后者是错坐标——不能混成一种「查不到」）。
  want('no-rotation', '未注入过时照实拒答（不编一份空解释当答案，v2.90.0 O3）');
  trip('no-rotation', function () {
    const store = WA.store;
    const keep = store.get().lastInjection;
    try {
      store.transact(function (d) { d.lastInjection = null; }, 'reject-witness:o3-clear');
      return [WA.render.explain().reason];
    } finally {
      store.transact(function (d) { d.lastInjection = keep; }, 'reject-witness:o3-restore');
    }
  });
  want('round-not-recorded', '轮次坐标不符时照实拒答（不拿上一轮的当这一轮，v2.90.0 O3）');
  trip('round-not-recorded', function () {
    const store = WA.store;
    const keep = store.get().lastInjection;
    try {
      store.transact(function (d) {
        d.lastInjection = Object.assign({}, keep || {}, { round: 3, decisions: [] });
      }, 'reject-witness:o3-round');
      return [WA.render.explain(99).reason];
    } finally {
      store.transact(function (d) { d.lastInjection = keep; }, 'reject-witness:o3-restore2');
    }
  });
  // ── v2.96.0（X3 传播与辟谣 / X6 判定面接天气）：八个新出口的拒收见证 ──
  //   同一把尺子：见证**不是声称**，用真 API 把码跑出来。
  //   X3 的四条「门」各自对应一句产品承诺，码就是承诺的可观测面：
  //     · unknown-fact  —— 没登记的事实不许有传播链（「没发生的事不该传」）；
  //     · chains-full   —— 容量满拒收不挤出（挤掉一条就等于改写了历史）；
  //     · hops-full     —— 中间跳丢了，「传到最后还是不是原来那条」就再也答不出；
  //     · suppressed-full —— 隐瞒与跳分列计数，各自有闸。
  //   X6 的两条是「不可用不回落成无影响」的三种形态里的两种：
  //     · link-off    —— 没给地点（不是「天气很好」，两者必须能分辨）；
  //     · bad-motive  —— 动机不在四值内，不按 honest 静默放过。
  //   （engine-absent 早已在 O2 段有见证：rand 缺席与 weather 缺席走的是同一条纪律。）
  {
    const Rm = WA.rumor, Hz = WA.hazard;
    if (Rm && typeof Rm.startChain === 'function') {
      const RK = '拒收见证事实';
      const keep = Rm.getSettings().enabled;
      try {
        Rm.setSettings({ enabled: true });
        WA.store.transact(function (d) {
          d.worldFacts = (Array.isArray(d.worldFacts) ? d.worldFacts : []).concat([{ key: RK, value: '三日未归', active: true }]);
        }, 'reject-witness:v2960-fact');
        // 故意不打桩：这些码全部在前置门里返回，没一条走到随机源。
        want('unknown-fact', 'rumor.startChain 点名一条没登记的事实 ⇒ 拒收（不凭空造一条链，v2.96.0 X3）');
        trip('unknown-fact', function () { return [Rm.startChain('查无此事').reason]; });
        want('bad-motive', 'rumor.relay 传四值以外的动机 ⇒ 拒收（不静默当 honest，v2.96.0 X3）');
        trip('bad-motive', function () { return [Rm.relay('rm_x', { from: '甲', to: '乙', motive: 'nope' }).reason]; });
        // 两条容量闸必须**先在链上堆到满**：空链上永远走不到满员那一支。
        want('chains-full', 'rumor.startChain 超出 maxChains ⇒ 拒收（满员拒收不挤出，v2.96.0 X3）');
        trip('chains-full', function () {
          const st = Rm.getSettings();
          const keepCap = st.maxChains;
          // 必须换一个**不同的事实**：同一事实再起一次会先撞 exists（一事实一链），
          //   那样测到的是「重复」而不是「满员」——两个码分列的意义正在于此。
          //   （本轮实测踩到：初版用同一 factKey，门序里 exists 在 chains-full 之前。）
          const RK2 = '拒收见证事实乙';
          try {
            WA.store.transact(function (d) {
              d.worldFacts = (Array.isArray(d.worldFacts) ? d.worldFacts : []).concat([{ key: RK2, value: '两日未归', active: true }]);
            }, 'reject-witness:v2960-fact2');
            Rm.setSettings({ maxChains: 1 });
            Rm.startChain(RK);
            return [Rm.startChain(RK2).reason];
          } finally { Rm.setSettings({ maxChains: keepCap }); }
        });
        want('hops-full', 'rumor.relay 超出 maxHops ⇒ 拒收（中间跳不许被挤掉，v2.96.0 X3）');
        trip('hops-full', function () {
          const st = Rm.getSettings();
          const keepHops = st.maxHops;
          try {
            Rm.setSettings({ maxHops: 1 });
            const id = 'rm_' + RK;
            Rm.relay(id, { from: '甲', to: '乙' });
            return [Rm.relay(id, { from: '乙', to: '丙' }).reason];
          } finally { Rm.setSettings({ maxHops: keepHops }); }
        });
        want('suppressed-full', 'rumor.conceal 超出 maxSuppressed ⇒ 拒收（隐瞒与跳分列计数，v2.96.0 X3）');
        trip('suppressed-full', function () {
          const st = Rm.getSettings();
          const keepSup = st.maxSuppressed;
          try {
            Rm.setSettings({ maxSuppressed: 1 });
            const id = 'rm_' + RK;
            Rm.conceal(id, { by: '甲' });
            return [Rm.conceal(id, { by: '乙' }).reason];
          } finally { Rm.setSettings({ maxSuppressed: keepSup }); }
        });
      } finally { Rm.setSettings({ enabled: keep }); }
    }
    if (Hz && typeof Hz.open === 'function' && Hz.roll) {
      const HK = '拒收见证风险', Wd = WA.world;
      const keep = WA.rand;
      try {
        Wd.addPlace('甲镇', '镇');
        WA.store.transact(function (d) {
          d.hazard = { rows: [{ key: HK, note: '', count: 0, hits: 0, pending: false, waiting: 0, at: '' }] };
        }, 'reject-witness:v2960-hazard');
        Rm && Rm.setSettings && Rm.setSettings({ enabled: true });
        // 打桩是为了**越过**前置门走到天气面：本段要见证的是天气归因（link-off），
        //   而不是随机源纪律（那一条在 O2 段已有见证，桩里也顺带把它钉住）。
        WA.rand = { dice: function (s, site) { if (site !== 'hazard') throw new Error('site 走了别的入口：' + site); return s; } };
        want('link-off', 'hazard.roll 显式给了空地点 ⇒ 天气面照实报 link-off（不给 at 时回执里连 weather 字段都没有，v2.96.0 X6）');
        trip('link-off', function () { return [((Hz.roll(HK, { at: '' }).weather) || {}).reason]; });
      } finally { WA.rand = keep; }
    }
    // ── v2.138.0（E7）：天气造灾害（X6 的反向）三个新出口的见证 ──
    //   同一把尺子：见证**不是声称**，用真 API 把码跑出来。
    //   三条各自对应一句产品承诺：
    //     · triggered     —— 天气真恶劣到阈值时**建一行账**（此前天气再坏也不会自己长账）；
    //     · already-open  —— 同地同天气**不堆行**（否则一次连阴雨会长出几十行同样的账）；
    //     · below-threshold —— 「天气没恶劣到」与「联动没打开」分得开（后者是 link-off）。
    //   三个码都可被外部输入触发（天气是宿主面写进来的），故写见证而非列死表。
    if (Hz && typeof Hz.weatherTrigger === 'function' && Wt && typeof Wt.setWeather === 'function') {
      const HP = '见证镇';
      const keepHW = { enabled: Hz.getSettings().enabled, weatherLink: Hz.getSettings().weatherLink };
      const keepWxE = Wt.getSettings().enabled;
      try {
        Wd.addPlace({ name: HP, kind: 'public' });
        Wt.setSettings({ enabled: true });
        Hz.setSettings({ enabled: true, weatherLink: true });
        Wt.setWeather(HP, 'storm');
        want('triggered', 'hazard.weatherTrigger 天气达阈值 ⇒ 自动建一行灾害账（X6 的反向，v2.138.0 E7）');
        trip('triggered', function () { return [Hz.weatherTrigger(HP).reason]; });
        // 第二次必须命中已有行：测的是「不堆行」，不是「再建一行」
        want('already-open', 'hazard.weatherTrigger 同地同天气**不堆行**（只累加触发计数，v2.138.0 E7）');
        trip('already-open', function () { return [Hz.weatherTrigger(HP).reason]; });
        Wt.setWeather(HP, 'clear');
        want('below-threshold', 'hazard.weatherTrigger 天气没恶劣到 ⇒ 不建账（与「联动没打开」的 link-off 分列，v2.138.0 E7）');
        trip('below-threshold', function () { return [Hz.weatherTrigger(HP).reason]; });
      } finally {
        Hz.setSettings({ enabled: keepHW.enabled, weatherLink: keepHW.weatherLink });
        Wt.setSettings({ enabled: keepWxE });
      }
    }
  }
  // ── v2.139.0（E9）：势力关系动态图三个新出口的见证 ──
  //   同一把尺子（见 E7 段）：见证**不是声称**，用真 API 把码跑出来。
  //   三条都不是「参数写错」，而各自对应「世界上真没有可算的东西」的**三种不同情形**：
  //     · no-factions  —— 一个势力都没有（没东西可算）；
  //     · empty-graph  —— 算出来了但零边（「算出来是空的」与「没东西可算」不是一回事）；
  //     · bad-faction  —— 自环或未知势力名（「自己跟自己」不是一条边）。
  //   三者都可由外部输入触发（势力是编辑器/导入写进世界的），故写见证而非列死表。
  //   收卷契约（本段实测踩到，与 X5 / O9 段同规格）：本段往**世界**写真势力行，
  //     写完不收回，后续锁在世界里就会多出一个势力。先留底，finally 无条件还原。
  if (WA.factionGraph && typeof WA.factionGraph.buildGraph === 'function') {
    const Fg = WA.factionGraph;
    const keepFg = Fg.getSettings();
    const keepFactions = WA.store.get().evolution ? (WA.store.get().evolution.factions || null) : null;
    try {
      WA.store.transact(function (d) { d.evolution = d.evolution || {}; d.evolution.factions = []; }, 'reject-witness:fg0');
      Fg.setSettings({ enabled: true });
      want('no-factions', 'factionGraph.buildGraph 世界无势力 ⇒ no-factions（v2.139.0 E9 新增）');
      trip('no-factions', function () { return [Fg.buildGraph().reason]; });
      WA.store.transact(function (d) {
        d.evolution = d.evolution || {};
        d.evolution.factions = [{ id: 'wg1', name: '见证势力', status: '稳固', relation: '中立', scope: '' }];
      }, 'reject-witness:fg1');
      want('empty-graph', 'factionGraph 只有一个势力 ⇒ empty-graph（算出来是空的，与 no-factions 分列，v2.139.0 E9 新增）');
      trip('empty-graph', function () { return [Fg.buildGraph().reason]; });
      want('bad-faction', 'factionGraph.edgeOf 自环 / 未知势力名 ⇒ bad-faction（v2.139.0 E9 新增）');
      trip('bad-faction', function () {
        return [Fg.edgeOf('见证势力', '见证势力').reason, Fg.edgeOf('见证势力', '查无此势力').reason];
      });
    } finally {
      Fg.setSettings(keepFg);
      WA.store.transact(function (d) { d.evolution = d.evolution || {}; d.evolution.factions = keepFactions; }, 'reject-witness:fg-restore');
    }
  }
  // ── v2.139.0（E10）：协作任务与违约四枚新码的见证 ──
  //   同一把尺子（见 E7 / E9 段）：见证**不是声称**，用真 API 把码跑出来。
  //   四枚各对应一句产品承诺，且都能被外部输入触发（人在不在名册、到没到截止、几个人）：
  //     · bad-task      —— 任务号坏 / 不存在（不是「参数写错」，是**查无此任务**）；
  //     · not-due       —— 还没到截止（「没到点」与「做没做」不是一件事）；
  //     · too-few       —— 参与人数不足 2（一个人的任务不是协作任务，它是日程）；
  //     · not-on-roster —— 罚没目标不在名册（org.penalize 的原话，转到任务面如实转述）。
  //   收卷契约（与 E9 段同规格）：本段往**世界**写势力 / 人名册 / 人手粮与任务表，
  //     写完不收回，后续锁在世界里就会多出这些行。先留底，finally 无条件还原。
  if (WA.collab && typeof WA.collab.createTask === 'function') {
    const Cb = WA.collab;
    const keepCb = Cb.getSettings();
    const keepCollab = WA.store.get().collab || null;
    const keepEvo = WA.store.get().evolution || null;
    const keepPeople = WA.store.get().people || null;
    try {
      // 造一个能建任务的最小世界：一个势力 + 名册里两个人 + 两人各有粮。
      WA.store.transact(function (d) {
        d.evolution = d.evolution || {};
        d.evolution.factions = [{ id: 'wc1', name: '见证村', status: '中立', relation: '中立',
          resources: { '粮': 100 }, roster: { '见证甲': { role: 'member' }, '见证乙': { role: 'member' } } }];
        d.people = d.people || {};
        d.people['p_见证甲'] = { name: '见证甲', resources: { '粮': 10 } };
        d.people['p_见证乙'] = { name: '见证乙', resources: { '粮': 10 } };
        d.collab = { seq: 0, sessions: [], claims: {}, queue: [], conflicts: [], tasks: [] };
      }, 'reject-witness:cb0');
      Cb.setSettings({ enabled: true });
      want('bad-task', 'collab.settle 任务号不存在 ⇒ bad-task（v2.139.0 E10 新增）');
      trip('bad-task', function () { return [Cb.settle('查无此任务').reason]; });
      const wTask = Cb.createTask([{ name: '见证甲', pledge: 1 }, { name: '见证乙', pledge: 1 }], '见证任务', Date.now() + 600000);
      want('not-due', 'collab.settle 未到截止 ⇒ not-due（v2.139.0 E10 新增）');
      trip('not-due', function () { return [Cb.settle(wTask.task).reason]; });
      want('too-few', 'collab.createTask 参与人数不足 2 ⇒ too-few（v2.139.0 E10 新增）');
      trip('too-few', function () { return [Cb.createTask(['见证甲'], '独干', Date.now() + 600000).reason]; });
      want('not-on-roster', 'collab.penalize 目标不在任务名册 ⇒ not-on-roster（v2.139.0 E10 新增）');
      trip('not-on-roster', function () { return [Cb.penalize(wTask.task, '查无此人', '粮', 1).reason]; });
    } finally {
      Cb.setSettings(keepCb);
      WA.store.transact(function (d) {
        d.collab = keepCollab;
        d.evolution = keepEvo;
        d.people = keepPeople;
      }, 'reject-witness:cb-restore');
    }
  }
  // ── v2.97.0（O9）别名表与追溯链：五个新码，各自一条真 API 见证 ──
  //   为何这些码值得有见证而不进死表：它们全都**可被外部输入触发**——
  //   旧存档里的环、外部导入的深链、面板上填错的旧名，三样都会走到这里。
  //   一个从未被观察过的码，下一次被改成别的意思也没人知道（本面存在的全部理由）。
  if (Rg && typeof Rg.bindAlias === 'function') {
    // 收卷契约（本段实测踩到）：本段往**设置面**写真实别名登记，而设置表住在 localStorage
    //   —— 写完不收回，同一进程里后续的锁读到的就不是自己的夹具（switch-matrix 的 [N1c]
    //   原版判据要求 aliasNames===1，实测读到 10，当场假失败）。
    //   与 X5 段同规格：先留底，finally 无条件还原。
    const keepAl = {};
    const alRegs = (WA.__settingsRegs || []).filter(function (r) {
      return r && (r.key === 'worldaxis_registry_alias_v1' || r.key === 'worldaxis_registry_ids_v1');
    });
    alRegs.forEach(function (r) {
      try { keepAl[r.key] = WA.settingsBus ? WA.settingsBus.read(r) : null; } catch (e) { keepAl[r.key] = null; }
    });
    try {
    want('not-bound', 'registry.bindAlias：规范名不在册（给不存在的人登记历史名 = 凭空造一个身份，v2.97.0 O9）');
    trip('not-bound', function () { return [Rg.bindAlias('谁也不是', { was: '老名' }).reason]; });
    want('alias-cycle', 'registry.bindAlias：自指登记（旧名就是现名 ⇒ 这条边没有意义，v2.97.0 O9）');
    trip('alias-cycle', function () {
      Rg.identityOf('甲');
      return [Rg.bindAlias('甲', { was: '甲' }).reason];
    });
    want('unknown-name', 'registry.aliasOf：对完全不在册的名字**不编**一个规范名（v2.97.0 O9）');
    trip('unknown-name', function () { return [Rg.aliasOf('查无此人').reason, Rg.traceOf('查无此人').reason]; });
    want('name-taken', 'registry.bindAlias：一个旧名只能有一个主人（两个主人 ⇒ 同一行解析出两种身份，v2.97.0 O9）');
    trip('name-taken', function () {
      Rg.identityOf('甲'); Rg.identityOf('乙');
      const a = Rg.bindAlias('乙', { was: '老李' });
      const b = Rg.bindAlias('甲', { was: '老李' });
      return [a.ok ? b.reason : a.reason];
    });
    want('too-deep', 'registry.bindAlias：链深超过 8 跳当场拒收（往表里放一条永远解析不出来的登记 = 在账上打个死结，v2.97.0 O9）');
    trip('too-deep', function () {
      // 造法：倒序登记 x1←x0, x2←x1 … x8←x7 ⇒ canonicalOf(x0) 恰 8 跳；
      //   再给 x0 挂一个旧名 ⇒ newDepth = 8 + 1 = 9 > 8 ⇒ too-deep。
      //   （顺序反了永远只有 1 跳：newDepth 取的是**规范名那一侧**的链长。）
      for (let i = 0; i <= 8; i++) Rg.identityOf('深' + i);
      for (let i = 0; i < 8; i++) Rg.bindAlias('深' + (i + 1), { was: '深' + i });
      return [Rg.bindAlias('深0', { was: '更早的名' }).reason];
    });
    } finally {
      // 无条件收回：两张表都要还原（只还原 alias 不还原 ids 会让「甲/乙/深0」留着）
      alRegs.forEach(function (r) {
        try { if (WA.settingsBus) WA.settingsBus.save(r, keepAl[r.key] || {}); } catch (e) {}
      });
    }
  }
  // ── v2.97.0（X5）跨插件因果桥（入站边）：五个新码 ──
  //   入站面收的是**外部插件**递来的东西，故这些码每一条都是「对方发错/发乱」的现实形态。
  if (WA.phoneBridge && typeof WA.phoneBridge.linkChain === 'function') {
    const Pb = WA.phoneBridge;
    const keepPb = Pb.getSettings();
    const keepCausal = WA.store.get().causal;
    try {
      Pb.setSettings({ enabled: true, linkCausal: true });
      const CID = 'c_reject_witness_v2970';
      const CID2 = 'c_reject_witness_v2970b';
      WA.store.transact(function (d) {
        // 两条链：一条给正常接链用，另一条是 already-linked 的**目标**——
        //   若目标链不存在，先撞的是 unknown-chain（门序：unknown-chain → no-ops → unknown-op → already-linked）。
        d.causal = { chains: [
          { id: CID, cause: '见证', action: '见证', status: 'active', stage: 'pending' },
          { id: CID2, cause: '见证乙', action: '见证乙', status: 'active', stage: 'pending' }
        ], settled: [], phoneOps: [] };
      }, 'reject-witness:v2970-causal');
      want('unknown-chain', 'phoneBridge.linkChain：链必须**已存在**（接一条不存在的链 = 用桥给世界造一条因果，v2.97.0 X5）');
      trip('unknown-chain', function () { return [Pb.linkChain('po_x', 'c_根本不存在').reason]; });
      want('unknown-op', 'phoneBridge.linkChain：台账里没有这笔操作（认不出是谁 ⇒ 不许凭空接上，v2.97.0 X5）');
      trip('unknown-op', function () { return [Pb.linkChain('po_不存在', CID).reason]; });
      want('no-ops', 'phoneBridge.linkChain：因果容器在但台账面不存在（旧存档 / 外部导入没带这一层，v2.97.0 X5）');
      trip('no-ops', function () {
        let keep = null;
        WA.store.transact(function (d) { keep = d.causal.phoneOps; delete d.causal.phoneOps; }, 'reject-witness:v2970-drop-ops');
        try { return [Pb.linkChain('po_x', CID).reason]; }
        finally { WA.store.transact(function (d) { d.causal.phoneOps = keep || []; }, 'reject-witness:v2970-restore-ops'); }
      });
      want('already-linked', 'phoneBridge.linkChain：已接过别的链**不覆盖**（静默改写会让「这条链的因」事后被换掉而没人知道，v2.97.0 X5）');
      trip('already-linked', function () {
        const n = Pb.noteAction({ opId: 'po_rej_1', act: 'block', to: '乙', chainId: CID });
        if (!n.ok) return ['note-failed:' + n.reason];
        return [Pb.linkChain('po_rej_1', CID2).reason];
      });
      want('ops-full', 'phoneBridge.noteAction：台账满 ⇒ 拒收而非静默挤掉（挤掉一笔 = 让「这条链的因」事后消失，v2.97.0 X5）');
      trip('ops-full', function () {
        const cap = Pb.stat().maxOps;
        WA.store.transact(function (d) {
          d.causal.phoneOps = [];
          for (let i = 0; i < cap; i++) {
            d.causal.phoneOps.push({ id: 'po_fill_' + i, opId: 'po_fill_' + i, act: 'message', actLabel: '回消息',
              from: '', to: '', text: '', at: 1, seq: i + 1, chainId: '' });
          }
        }, 'reject-witness:v2970-fill');
        return [Pb.noteAction({ opId: 'po_over', act: 'pin' }).reason];
      });
    } finally {
      Pb.setSettings(keepPb);
      WA.store.transact(function (d) { d.causal = keepCausal; }, 'reject-witness:v2970-restore-causal');
    }
  }
  // ── v2.99.0（第五十六面：原著幕目）：七个新码，全部走**可执行见证** ──
  //   为什么不进死表：这七条每一条都是**可被外部输入触发**的现实局面——
  //     · bad-outline  —— 面板点了「采纳大纲」但从没试算过（`__cnBuilt` 为空）；
  //     · bad-coord    —— 坐标栏随手敲了 `zz` / `A` / `从三段开始`（人写的坐标往往不是坐标）；
  //     · out-of-range —— 坐标语法对但号越界（粘来的旧大纲换过一份 ⇒ A12 现在可能不存在了）；
  //     · no-outline   —— 还没喂原著就点定位（照实说没基准，不编一份出来）；
  //     · build-throw / adopt-throw / clear-throw —— 引擎内部异常（Store 事务被打桩/被第三方
  //       插件替换是常态），它们与上面四条**分开报**：上面四条是「你给的东西不对」，
  //       这三条是「侧边坏了」——混成一句，面板就只能用同一句话回答两件完全不同的事。
  //   见证全部走产品真 API，且三处异常见证用 finally 无条件还原被打桩的 store.transact
  //   （写完不收回，同一进程里后续的锁会读到别人的手指印）。
  if (WA.canon && typeof WA.canon.buildOutline === 'function') {
    const Cn = WA.canon;
    const keepCn = Cn.getSettings();
    const keepCnTransact = WA.store.transact;
    const keepCnOutline = WA.store.get().canon;
    // 见证用的原著样张：短句 + 换行，够切出多段多点（不依赖任何外部文件）。
    const sample = '推开门，屋里没有人。窗外的雨下了一整夜。桌上放着一封没有署名的信。\n'
      + '灯还亮着。他把信拿起来，又放下了。走廊尽头传来脚步声，很轻。\n'
      + '那是谁。他没有回头，只是把那封信折起来收进内袋。';
    try {
      Cn.setSettings({ enabled: true });
      // 收卷口径同 O9/X5 两段：先清掉上一次采纳的大纲，避免「已采纳」态影响 no-outline 的判据。
      WA.store.transact(function (d) { if (d.canon) d.canon.outline = null; }, 'reject-witness:v2990-reset');
      want('no-outline', 'canon.locate：还没采纳任何大纲就按坐标定位 ⇒ 照实说「没有基准」（不编一份出来，v2.99.0）');
      trip('no-outline', function () { return [Cn.locate('A1').reason, Cn.actText(1).reason]; });
      want('bad-coord', 'canon.locate：坐标语法不对（`zz` / `A` / 空串一律照实拒收——人写的坐标往往不是坐标，v2.99.0）');
      trip('bad-coord', function () {
        const b = Cn.buildOutline(sample, {});
        if (!b.ok || !Cn.adopt(b, '见证').ok) return ['witness-setup-failed'];
        return [Cn.locate('zz').reason, Cn.locate('A').reason, Cn.locate('A1.x').reason];
      });
      want('out-of-range', 'canon.locate：坐标语法对但号越界 ⇒ 照实说「不成立」而**不夹到边界**（幕号是标出来的，v2.99.0）');
      trip('out-of-range', function () {
        const b = Cn.buildOutline(sample, {});
        if (!b.ok || !Cn.adopt(b, '见证').ok) return ['witness-setup-failed'];
        const acts = Cn.outlineView().acts;
        return [Cn.locate('A' + (acts + 5)).reason, Cn.locate('A1.9999').reason, Cn.actText(acts + 5).reason];
      });
      want('bad-outline', 'canon.adopt：收到不是大纲的东西（面板从没试算过就点采纳 / 外部传了空值，v2.99.0）');
      trip('bad-outline', function () { return [Cn.adopt(null, '见证').reason, Cn.adopt({}, '见证').reason]; });
      want('build-throw', 'canon.buildOutline：切分过程内部异常 ⇒ 与「你给的东西不对」分开报（引擎坏了是另一件事，v2.99.0）');
      trip('build-throw', function () {
        // 造法：把 settingsBus.normalize 换成会抛的桩 —— 它在 buildOutline 的 try 内被 settings() 调到。
        //   ★ 这里曾用 `perAct: Symbol('bad')` 触发，**已失效**：pick 加固后是**全域总**的
        //     （非数一律回落设置里的默认值，不再抛），于是那条路返回 ok:true，
        //     见证静默落进 missing —— 一条**假见证**（有触发路径字样，却跑不出码）。
        //     记录在此以免后人「修回去」：拿怪异输入去撞内部异常，本身就是把两类事混成一件。
        //   ★ 为什么换成打桩而不是再找一个会抛的输入：这条码的本义就不是「你给的东西不对」
        //     （那是上面四条 bad-* / no-outline / out-of-range 的活），而是「**侧边坏了**」——
        //     设置层/存储层被第三方替换或本身就是坏的，是宿主上完全正常的局面。
        //     adopt-throw / clear-throw 打桩 store.transact 是同一规格，此处打桩设置层与它们对齐。
        const keepNorm = WA.settingsBus.normalize;
        try {
          WA.settingsBus.normalize = function () { throw new Error('witness:settings-boom'); };
          return [Cn.buildOutline(sample, {}).reason];
        } finally { WA.settingsBus.normalize = keepNorm; }
      });
      want('adopt-throw', 'canon.adopt：落盘事务抛异常 ⇒ 如实归因，且**不留半份大纲**（v2.99.0）');
      trip('adopt-throw', function () {
        const b = Cn.buildOutline(sample, {});
        if (!b.ok) return ['witness-setup-failed'];
        try {
          WA.store.transact = function () { throw new Error('witness:adopt-boom'); };
          return [Cn.adopt(b, '见证').reason];
        } finally { WA.store.transact = keepCnTransact; }
      });
      want('clear-throw', 'canon.clearOutline：清空事务抛异常 ⇒ 如实归因（v2.99.0）');
      trip('clear-throw', function () {
        const b = Cn.buildOutline(sample, {});
        if (!b.ok || !Cn.adopt(b, '见证').ok) return ['witness-setup-failed'];
        try {
          WA.store.transact = function () { throw new Error('witness:clear-boom'); };
          return [Cn.clearOutline().reason];
        } finally { WA.store.transact = keepCnTransact; }
      });
    } finally {
      WA.store.transact = keepCnTransact;
      Cn.setSettings(keepCn);
      WA.store.transact(function (d) { d.canon = keepCnOutline; }, 'reject-witness:v2990-restore');
    }
  }
  // ── v2.100.0（第五十七面：原著对位）：两个新码，同样走**可执行见证** ──
  //   为什么它们必须见证而不是进死表：两条都是**外部输入就能触发的现实局面**——
  //     · no-history —— 大纲已采纳，但世界侧还没攒下任何历史（刚采纳、还没演过一轮）；
  //     · no-signal  —— 世界侧有历史，但一行都没撞上幕目题名（对位最常见的诚实结局）。
  //   它们也是最容易被顺手改掉的两个：把「没对上」改成「挑一个最像的」，
  //   在面板上看起来像功能增强，实则是把「不知道」包装成「知道」。
  //   见证要**造世界侧历史**（chronicle 是真源之一），故必须原样收回：写完不收回，
  //   同一进程里后续的锁会读到别人的手指印（本段开头先快照、finally 无条件还原）。
  if (WA.canon && typeof WA.canon.position === 'function') {
    const Cn2 = WA.canon;
    const keepSnap = WA.store.transact ? WA.store.get() : null;
    const keepChron = keepSnap ? keepSnap.chronicle : null;
    const keepCur = keepSnap ? keepSnap.currents : null;
    const keepEch = keepSnap ? keepSnap.echoes : null;
    const keepChap = keepSnap ? keepSnap.chapters : null;
    // ★ canon 也必须一起收回：本段开场会 `d.canon.outline = null` 并 adopt 一份新大纲，
    //   finally 若不还原，残留的 `canon.outline.acts` 会被后续的 sizeAudit 判成
    //   **未登记容量的世界侧数组**（v2820 [N3] 与健康分基线两处判据当场变红）。
    //   深拷贝而非活引用：transact 里的写入不得反过来污染这份基线。
    const keepCanon = (keepSnap && keepSnap.canon !== undefined && keepSnap.canon !== null)
      ? JSON.parse(JSON.stringify(keepSnap.canon)) : undefined;
    const keepCfg2 = Cn2.getSettings();
    const keepTx2 = WA.store.transact;
    const sample2 = '推开门，屋里没有人。窗外的雨下了一整夜。桌上放着一封没有署名的信。\n'
      + '灯还亮着。他把信拿起来，又放下了。走廊尽头传来脚步声，很轻。';
    try {
      Cn2.setSettings({ enabled: true });
      WA.store.transact(function (d) { if (d.canon) d.canon.outline = null; }, 'reject-witness:v2100-reset');
      const b2 = Cn2.buildOutline(sample2, {});
      if (b2.ok && Cn2.adopt(b2, '见证').ok) {
        // no-history：采纳了基准，但世界侧一片空白
        WA.store.transact(function (d) {
          d.chronicle = []; d.currents = []; d.echoes = [];
          d.chapters = { active: false, current: null, history: [], seq: 0 };
        }, 'reject-witness:v2100-empty');
        want('no-history', 'canon.position：大纲已采纳但世界侧还没历史 ⇒ 照实说「还没得对」（不编读数，v2.100.0）');
        trip('no-history', function () { return [Cn2.position({}).reason]; });
        // no-signal：有历史，但一行都没撞上幕目题名（只用无汉字填充，避免假命中）
        WA.store.transact(function (d) {
          d.chronicle = [{ id: 'w1', kind: 'event', title: 'ZZZ', summary: 'xxxx', at: 1, refs: [] }];
        }, 'reject-witness:v2100-miss');
        want('no-signal', 'canon.position：有历史但一行都没撞上幕目题名 ⇒ 照实说没信号而**不给「最接近」的坐标**（v2.100.0）');
        trip('no-signal', function () { return [Cn2.position({}).reason, Cn2.signal('完全没有交集的另一段文字').reason]; });
      }
    } finally {
      WA.store.transact = keepTx2;
      Cn2.setSettings(keepCfg2);
      WA.store.transact(function (d) {
        d.chronicle = keepChron; d.currents = keepCur; d.echoes = keepEch; d.chapters = keepChap;
        if (keepCanon !== undefined) d.canon = keepCanon;
      }, 'reject-witness:v2100-restore');
    }
  }
  // ── engines/perf-trace.js（v2.102.0 = A2/O12：性能基线与分层增量）──
  //   六个新码全部来自本模块，**一条不留死表、全部带可执行见证**：
  //   前四个是「参数给错」的入口守卫，后两个是「未知档/未知分列」的照实拒收。
  //   理由与本仓既有口径一致：能拿真 API 跑出来的码就不该躺在死表里（死表是给
  //   **结构上不可达**的防线准备的，不是给「懒得写见证」准备的）。
  {
    const Pt = WA.perfTrace;
    if (Pt && typeof Pt.mark === 'function') {
      // bad-layer-or-key：非封闭集合里的层 / 空键 —— 标记不成，如实拒收且不计数
      want('bad-layer-or-key', 'perfTrace.mark：层不在封闭集合（或键为空）⇒ 如实拒收、不计数（v2.102.0）');
      trip('bad-layer-or-key', function () {
        return [Pt.mark('ghost-layer', 'k', 1).reason, Pt.mark('inject', '', 1).reason];
      });
      // unknown-class：四档之外的档位 —— 不许「默认当成 short」跑一遍再把数字报出去
      want('unknown-class', 'perfTrace.bench：未知档位 ⇒ 拒收并报出可选档（不默认跑一档，v2.102.0）');
      trip('unknown-class', function () { return [Pt.bench('nope').reason]; });
      // unknown-span：四类耗时分列之外的名字 —— 不许静默丢进某个桶
      want('unknown-span', 'perfTrace.noteSpan：未知分列名 ⇒ 拒收并报出可选项（不静默丢桶，v2.102.0）');
      trip('unknown-span', function () { return [Pt.noteSpan('gpu', 3).reason]; });
      // ── v2.109.0（#7-#11）三个新码：同一把尺子（能跑出来的不许躺死表）──
      //   bad-factor：阈值必须是**相对倍数且 > 1** —— 否则「劣化」与「改进」不可分辨
      //     （factor <= 1 会让同一读数同时满足两边，判据自相矛盾）。
      want('bad-factor', 'perfTrace.setThresholds：factor <= 1 或非有限数 ⇒ 拒收（劣化与改进不可分辨，v2.109.0）');
      trip('bad-factor', function () { return [Pt.setThresholds({ factor: 1 }).reason, Pt.setThresholds({ factor: 'x' }).reason]; });
      //   unknown-policy：淘汰策略是封闭集合 —— 未登记的策略名不许静默按 fifo 走
      //     （那会让「我换成了 lru」这句声明变成一句没有事实的空话）。
      want('unknown-policy', 'perfTrace.setCachePolicy：未知淘汰策略 ⇒ 拒收并报出可选策略（不静默按 fifo，v2.109.0）');
      trip('unknown-policy', function () { return [Pt.setCachePolicy('nope').reason]; });
      //   unknown-format：火焰图三形态是封闭集合 —— 未知形态不许默认回一个形态
      //     （回默认值等于用「另一种图」回答「这种图给我」，读数面不可分）。
      want('unknown-format', 'perfTrace.flamegraph：未知形态 ⇒ 拒收并报出可选形态（不回默认形态，v2.109.0）');
      trip('unknown-format', function () { return [Pt.flamegraph({ format: 'nope' }).reason]; });
    }
  }
  //   另三个码的见证要造出「真的异常/缺失」，故各自打桩（打桩后无条件还原）：
  //     · produce-failed：produce 抛错 ⇒ ok:false **且不写缓存**（旧值不许连坐）
  //     · module-absent：面模块缺席 ⇒ 该面 absent（不是「跑了 0ms」）
// reuse：这一条**不是缺陷也不是守卫**，是 `ensure` 命中路径上的**正常归因**
  //       （reason:'reuse' 与 'stale'/'forced' 并列，答的是「这次为什么是它」）。
  //       它出现在源码里是**正常**的，故用真 API 跑出一次命中共证（不是「拒收」）。
  //       为什么走 `{stamp}` 而不走 `{dirty}`：dirty 模式要 `dirtyOf(L).length===0` 才命中，
  //       而见证里刚 mark 过 ⇒ 脏集非空 ⇒ 永远落在 'stale' 上（首版就这么写的，门禁报「码跑不出」）。
  //       stamp 模式只看「指纹可读且与槽位相同」，一步就能跑到命中路径。
  {
    const Pt2 = WA.perfTrace;
    if (Pt2 && typeof Pt2.ensure === 'function') {
      want('produce-failed', 'perfTrace.ensure：produce 抛错 ⇒ ok:false 且**不写缓存**（旧值不许连坐，v2.102.0）');
      trip('produce-failed', function () {
        Pt2.ensure('inject', 'witness-fail', function () { return { a: 1 }; }, { stamp: 's' });
        return [Pt2.ensure('inject', 'witness-fail', function () { throw new Error('witness boom'); }, { stamp: 's', force: true }).reason];
      });
      want('reuse', 'perfTrace.ensure：命中路径的正常归因（与 stale/forced 并列答「为什么是它」，v2.102.0）');
      trip('reuse', function () {
        Pt2.ensure('inject', 'witness-reuse', function () { return { a: 1 }; }, { stamp: 'w1' });
        return [Pt2.ensure('inject', 'witness-reuse', function () { return { a: 2 }; }, { stamp: 'w1' }).reason];
      });
      want('module-absent', 'perfTrace.runFace：面模块缺席 ⇒ 该面 absent（不是「跑了 0ms」也不编样本，v2.102.0）');
      trip('module-absent', function () {
        const keepDiag = WA.toolDiag;
        try {
          delete WA.toolDiag;
          const c = Pt2.coldStart();
          return c.rows.filter(function (r) { return r.absent; }).map(function (r) { return r.reason; });
        } finally { WA.toolDiag = keepDiag; }
      });
    }
  }
  // ── 渲染层防御式边界（v2.108.0 plan-1 #19）：`pre-violation` ──
  //   为什么需要一个**新码**而不是折进 `missing-find` / `not-found`：调用方传 `'str'`/`{}`/`123`
  //   是「调用错了」，而传 `{find:''}` 是「输入被认识了但是空的」。把两者塌在一起，就是本仓
  //   反复治的「两个根因在诊断面不可分」——前者叫用户去查自己的代码，后者叫用户去查规则内容。
  //   见证策略：同一入口喂「类型错的参数」与原来的合法空值，断两者**归因不同**（不只是「不抛」）。
  //   注：`theater.generate` 是 async，同步的 trip() 拿不到它的 Promise 结果，
  //     故其 instruction-not-string 的运行时见证放在 v2.108.0 专锁的 [B] 段（用 await 断言）。
  {
    const Pr = WA.purifier, Th = WA.theater, Rd = WA.render;
    const bad = [];
    if (Pr && typeof Pr.addRuleSafe === 'function') {
      bad.push(Pr.addRuleSafe('not-an-object').reason);        // 传字符串
      bad.push(Pr.addRuleSafe(123).reason);                     // 传数字
      bad.push(Pr.addRuleSafe([{ find: 'a' }]).reason);         // 传数组（不是朴素对象）
    }
    if (Pr && typeof Pr.removeRuleSafe === 'function') {
      bad.push(Pr.removeRuleSafe(123).reason);                  // 传数字 id
      bad.push(Pr.removeRuleSafe({ id: 'x' }).reason);          // 传对象 id
    }
    if (Th && typeof Th.send === 'function') bad.push(Th.send({}).reason);
    if (Rd && typeof Rd.uninject === 'function') bad.push(Rd.uninject(123).reason);
    want('pre-violation', '渲染层防御式边界：公开入口的参数类型错 ⇒ 明确归因（与「合法但空」的 missing-find/no-id/empty-text 分开，v2.108.0）');
    trip('pre-violation', function () { return bad; });
    // 反向共证（防「一律拒收」式的假通过）不放在这里：本函数的契约是「码 -> 真跑出来」，
    //   往 expect 里塞非码键会污染码面。故反向共证（同入口喂**合法但空**的值仍答旧码
    //   missing-find / no-id / empty-text）放在 v2.108.0 专锁的 [C] 不变式段里断言。
  }
  // ── v2.110.0（计划一 #21/#22 + 计划二 #39/#70）：三个基元模块的九个码 ──
  //   同一把尺子：见证**不是声称**，用真 API 把码跑出来。
  //   为什么这九个码必须见证而不是进死表：它们**全部由外部输入触发**——
  //   「schema 里那个字段类型错了」「没注册过的用户来问权限」都是现网每天会发生的局面，
  //   不是结构上不可达的分支。
  {
    const Fc = WA.faultContext, Sc = WA.schema, Pm = WA.permissions;
    // #21 faultContext：#成功路径**不**产码（那是反向共证，见专锁 [C] 段），
    //   这里只负责「一次失败怎么被讲清楚」的两个码。
    want('fault-handled', 'faultContext.wrap：被包装调用抛出且未声明 rethrow ⇒ 如实吞错并归因（v2.110.0 plan-1 #21）');
    trip('fault-handled', function () {
      return [Fc.wrap('witness.throw', function () { throw new Error('witness boom'); }).reason];
    });
    want('not-a-function', 'faultContext.wrap：第二参数不是函数 ⇒ 如实拒收（不是「没抛所以成功」，v2.110.0）');
    trip('not-a-function', function () {
      return [Fc.wrap('witness.nf', null).reason, Fc.wrap('witness.nf2', 123).reason];
    });

    // #22 schema：结构级拒收的两条出口（字段不合规 / 具名 schema 未注册）
    want('invalid-input', 'schema.validate：字段缺失或类型不符 ⇒ invalid-input + errors 数组（v2.110.0 plan-1 #22）');
    trip('invalid-input', function () {
      return [
        Sc.validate({ type: 'object', fields: { a: { type: 'string', required: true } } }, {}).reason,
        Sc.validate({ type: 'object', fields: { n: { type: 'number' } } }, { n: '3' }).reason,
        Sc.validate({ type: 'object', fields: { k: { type: 'enum', values: ['x'] } } }, { k: 'q' }).reason
      ];
    });
    want('unknown-schema', 'schema.validateNamed：名字没注册过 ⇒ unknown-schema（**不**按空 spec 静默放过，v2.110.0）');
    trip('unknown-schema', function () {
      return [Sc.validateNamed('witness-未注册', { x: 1 }).reason, Sc.validateNamed('', {}).reason];
    });

    // #39 / #70 permissions：四类入参缺口 + 未声明用户。这是「未声明 ≠ 允许」的码面形态。
    want('missing-user', 'permissions：用户名为空 ⇒ 如实报 missing-user（与 unknown-user 分开：前者是调用方漏参，后者是人不在册，v2.110.0 plan-2 #39/#70）');
    trip('missing-user', function () {
      return [Pm.grant('', 'gm').reason, Pm.grantDirect('', 'read').reason];
    });
    want('missing-role', 'permissions.defineRole：角色名为空 ⇒ 不注册并如实报（不静默建一个无名角色，v2.110.0）');
    trip('missing-role', function () {
      return [Pm.defineRole('', []).reason];
    });
    want('missing-perm', 'permissions.grantDirect：权限位为空 ⇒ 如实拒收（不静默授一个空位，v2.110.0）');
    trip('missing-perm', function () {
      return [Pm.grantDirect('witness-u', '').reason];
    });
    want('unknown-role', 'permissions.grant：角色名不在册 ⇒ unknown-role 并附已知名单（**不静默接受**，v2.110.0）');
    trip('unknown-role', function () {
      return [Pm.grant('witness-u', 'witness-不存在的角色').reason];
    });
    want('unknown-user', 'permissions.has：用户未注册 ⇒ unknown-user（「谁都没说不行」不等于「说了行」，v2.110.0）');
    trip('unknown-user', function () {
      return [
        Pm.has('witness-查无此人', 'read').reason,
        Pm.revoke('witness-查无此人', 'gm').reason,
        Pm.check('witness-查无此人', 'read').reason
      ];
    });
    // 复位：见证之间共享同一个 WA，把权限表留下会让后续 section 看到本段造的用户
    //   （v2.81.0 专锁踩过同款串扰）。
    if (Pm && typeof Pm.reset === 'function') Pm.reset();
  }
  // ── v2.111.0（计划二 #67 + #69）：审计日志与转义面的三个码 ──
  //   同一把尺子：见证**不是声称**，用真 API 把码跑出来。
  //   这三个码**全部由外部输入触发**，故走见证而非死表：
  //   · bad-action：调用方传空动作名 —— 「记一条没有名字的事实」不是事实（v2.98.0 起同一条纪律）；
  //   · record-failed：`record()`「从不抛」这条契约的兜底出口。用真 API 喂一个「取属性就抛」
  //     的敌意 opts：审计必须吞掉它并如实归因，而不是把调用方搞挂 —— 这就是
  //     「审计不得改产品行为」的可执行形态（「不抛」不能靠读代码相信，要靠真跑出来）；
  //   · permission-denied：人在册但没有该权限位。与 unknown-user 分开：前者答「他在这、这件
  //     不能干」，后者答「谁都没说行」——两者塌成一个码，排查时分不清该查授权还是该查人。
  {
    const Lg = WA.auditLog, Pm2 = WA.permissions;
    if (Lg && typeof Lg.record === 'function') {
      want('bad-action', 'auditLog.record：动作名为空 ⇒ 如实拒收且**不进环**（不静默记一条无名事实，v2.111.0 plan-2 #67）');
      trip('bad-action', function () { return [Lg.record('').reason, Lg.record(null).reason]; });
      want('record-failed', 'auditLog.record：连「取属性即抛」的敌意 opts 都吞成归因 ⇒ 从不抛、不改产品行为（v2.111.0 plan-2 #67）');
      trip('record-failed', function () {
        return [Lg.record('witness.hostile', null, new Proxy({}, { get: function () { throw new Error('witness hostile get'); } })).reason];
      });
    }
    if (Pm2 && typeof Pm2.grant === 'function' && typeof Pm2.has === 'function') {
      // 造一个「在册、但只有一个空角色」的用户：guest 内置角色权限集为空集，故任何位都答拒。
      Pm2.grant('witness-audit-u', 'guest');
      want('permission-denied', 'permissions.has/check：人在册但没有该权限位 ⇒ permission-denied（与 unknown-user 分开，v2.111.0 plan-2 #67）');
      trip('permission-denied', function () {
        return [Pm2.has('witness-audit-u', 'write').reason, (Pm2.check('witness-audit-u', 'write') || {}).reason];
      });
      // 复位：本段与前面的权限见证共享同一个 WA（v2.81.0 专锁踩过同款串扰）。
      if (typeof Pm2.reset === 'function') Pm2.reset();
    }
  }
  // ── v2.112.0（计划二 #31/#32/#33 + #36/#37/#38/#40）：时间与因果追踪 / 协作面的十四个码 ──
  //   同一把尺子：见证**不是声称**，用真 API 把码跑出来。
  //   为什么这十四个码必须见证而不是进死表：它们**全部由外部输入触发**——
  //   「锚点名给空了」「会话 id 不存在」「占用被别人拿着」「只改了一边」都是现网每天会发生的局面，
  //   不是结构上不可达的分支（死表是留给「结构上永不可达 + 带可复算前提」的那五条的）。
  //
  //   两个模块的开关默认都是关（`enabled:false`），故见证先显式打开、跑完**无条件还原**：
  //   本仓的模块态在 run.js 里是**跨 section 共享**的，留着开关会让下一节看到本段造的会话与层。
  {
    const Ch = WA.chrono, Cl = WA.collab;
    if (Ch && typeof Ch.record === 'function') {
      // 开关先打开：两模块默认 `enabled:false`（出厂即关，是刻意的），不开则第一条码只会得到 'disabled'。
      if (typeof Ch.setSettings === 'function') Ch.setSettings({ enabled: true });
      want('bad-anchor', 'chrono.record：锚点名为空 ⇒ 如实拒收（不记一条没有锚点的变更，v2.112.0 plan-2 #31）');
      trip('bad-anchor', function () { return [Ch.record('').reason, Ch.record(null).reason]; });
      want('bad-base', 'chrono.record：`base` 给了但归一后为空（纯空白）⇒ bad-base（**不**当成「这是根」——'
        + '「他说了有个上游」与「他说没有上游」是两件事，v2.112.0）');
      trip('bad-base', function () { return [Ch.record('witness-anchor', '   ').reason]; });
      want('no-base', 'chrono.record：`base` 指向不存在的记录 ⇒ no-base（不静默降级成根节点：'
        + '降级会把断链伪装成合法分层，v2.112.0）');
      trip('no-base', function () { return [Ch.record('witness-anchor', 'witness-查无此记录').reason]; });
      want('no-entry', 'chrono.undo：记录 id 不在图里 ⇒ no-entry（读面同样要如实归因，不返回空计划，v2.112.0）');
      trip('no-entry', function () { return [Ch.undo('witness-查无此记录').reason, Ch.simBranch('witness-查无此记录').reason]; });
      want('need-confirm', 'chrono.applyUndo：缺 `{confirm:true}` ⇒ need-confirm（「试算」与「真做」'
        + '必须分开说：默认走 undo 的 dryRun，绝不默认落地，v2.112.0 plan-2 #33）');
      trip('need-confirm', function () { return [Ch.applyUndo('witness-x').reason, Ch.applyUndo('witness-x', {}).reason]; });
      // 还原：本段把开关打开过（默认关闭），留着会让后续 section 看到非默认态。
      if (typeof Ch.setSettings === 'function') Ch.setSettings({ enabled: false });
    }
    if (Cl && typeof Cl.open === 'function') {
      if (typeof Cl.setSettings === 'function') Cl.setSettings({ enabled: true });
      want('bad-session', 'collab.open/close/claim：会话标识归一后为空 ⇒ bad-session（不建一个无名会话，v2.112.0 plan-2 #36）');
      trip('bad-session', function () { return [Cl.open('').reason, Cl.close('').reason, Cl.claim('witness-actor', '').reason]; });
      want('no-session', 'collab.close/claim：会话 id 不在册（或已关闭）⇒ no-session（**不假称成功**：'
        + '关闭一个不存在的会话若回 ok:true，调用方会以为自己关掉了什么，v2.112.0）');
      trip('no-session', function () { return [Cl.close('witness-S-查无此会话').reason, Cl.claim('witness-actor', 'witness-S-查无此会话').reason]; });
      want('bad-actor', 'collab.claim/release/noteConflict：actor 为空 ⇒ bad-actor（缺字段不猜：'
        + '不按次序编一个人名，v2.112.0 plan-2 #37）');
      trip('bad-actor', function () { return [Cl.claim('', 'witness-S1').reason, Cl.noteConflict('', 'a', 'b').reason]; });
      want('claimed-by-other', 'collab.claim：同一 actor 已被**另一个**会话占用 ⇒ claimed-by-other 并带出持有者'
        + '（不夺取、不做超时夺锁 —— 让调用方自己决定，v2.112.0 plan-2 #36）');
      trip('claimed-by-other', function () {
        const s1 = Cl.open('witness-A', { by: 'witness-A' });
        const s2 = Cl.open('witness-B', { by: 'witness-B' });
        if (!s1.ok || !s2.ok) return [];
        Cl.claim('witness-shared', s1.session);
        return [Cl.claim('witness-shared', s2.session).reason];
      });
      want('bad-strategy', 'collab.resolve：策略不在封闭集合里 ⇒ bad-strategy 并附可选策略'
        + '（**不自动裁决**：分歧怎么判必须由人显式说出，v2.112.0 plan-2 #40）');
      trip('bad-strategy', function () { return [Cl.resolve('witness-C1', 'witness-没这个策略', { confirm: true }).reason]; });
      want('bad-conflict', 'collab.resolve：冲突 id 归一后为空 ⇒ bad-conflict（与 bad-session 分开：'
        + '冲突与会话是两个对象，把前者报成后者会让排查查错表，v2.112.0）');
      trip('bad-conflict', function () { return [Cl.resolve('', 'keep-a', { confirm: true }).reason]; });
      want('no-conflict', 'collab.resolve：冲突 id 不在册 ⇒ no-conflict（不假称裁决了一条不存在的分歧，v2.112.0 plan-2 #40）');
      trip('no-conflict', function () { return [Cl.resolve('witness-C-查无此冲突', 'keep-a', { confirm: true }).reason]; });
      want('one-sided', 'collab.noteConflict：只有一侧改动 ⇒ one-sided（**单边改动不是冲突**：'
        + '把它记成冲突会让复盘时到处是「谁跟谁冲突了」的假案，v2.112.0 plan-2 #38）');
      trip('one-sided', function () {
        return [Cl.noteConflict('witness-actor', 'people.lin.mood', null).reason,
          Cl.noteConflict('witness-actor', null, null).reason];
      });
      // 还原：开关与两个模块的默认态都要回去（本仓的模块态跨 section 共享）。
      if (typeof Cl.setSettings === 'function') Cl.setSettings({ enabled: false });
    }
  }
  // ── v2.112.0（计划二 #67 收尾）：审计**落盘**面的三个码 ──
  //   同一把尺子：见证**不是声称**，用真 API 把码跑出来。
  //   三个码都在「宿主坏了」这一面上，且都**由外部输入触发**（浏览器禁用存储、
  //   配额写满、读被拒），是现网会发生的局面，故走见证而非死表。
  //   打桩方式：临时替换 `WA.mainWin`（`lsOf()` 的真源是 `(WA.mainWin || window).localStorage`），
  //   跑完**无条件还原** —— 本仓的宿主态跨 section 共享，留着桩会让下一节看到假宿主。
  {
    const Lg2 = WA.auditLog;
    if (Lg2 && typeof Lg2.flush === 'function') {
      const keepWin = WA.mainWin;
      // ① 无 localStorage：`{}.localStorage` 为 undefined ⇒ lsOf() 如实给 null。
      //    这条码存在的唯一理由就是「不许把『根本没落』说成『落盘成功』」——
      //    返回 ok:true/written:0 会让两种局面同形，故必须真跑一次证明它是 ok:false。
      want('storage-unavailable', 'auditLog.flush/restore：宿主没有 localStorage ⇒ 如实报 storage-unavailable'
        + '（**不**返回 ok:true/written:0 —— 那会让「落盘成功」与「根本没落」同形，v2.112.0）');
      trip('storage-unavailable', function () {
        WA.mainWin = {};
        try { return [Lg2.flush().reason, Lg2.restore().reason]; } finally { WA.mainWin = keepWin; }
      });
      // ② 写得进去但写失败（配额满 / 被拒）：必须归到 flush-failed，而不是让异常穿出去。
      want('flush-failed', 'auditLog.flush：setItem 抛错 ⇒ 吞成 flush-failed（落盘失败不许把调用方搞挂，'
        + '与 record() 的「从不抛」同一条纪律，v2.112.0）');
      trip('flush-failed', function () {
        WA.mainWin = { localStorage: { getItem: function () { return null; },
          setItem: function () { throw new Error('witness quota exceeded'); } } };
        try { Lg2.record('witness.flushfail'); return [Lg2.flush().reason]; } finally { WA.mainWin = keepWin; }
      });
      // ③ 读得出来但读失败（被拒 / 抛错）：必须归到 restore-failed。
      //    与 bad-format 分开：后者是「读到了但不是我认识的东西」，前者是「根本没读到」。
      want('restore-failed', 'auditLog.restore：getItem 抛错 ⇒ 吞成 restore-failed'
        + '（与 bad-format 分开：前者是「没读到」，后者是「读到了但不认识」，v2.112.0）');
      trip('restore-failed', function () {
        WA.mainWin = { localStorage: { getItem: function () { throw new Error('witness storage denied'); },
          setItem: function () {} } };
        try { return [Lg2.restore().reason]; } finally { WA.mainWin = keepWin; }
      });
    }
  }
  // ── v2.113.0（计划一 A1）：提交面的两个新语义码中的**新增**那一个 ──
  //   同一把尺子：见证**不是声称**，用真 API 把码跑出来。
  //   · orphaned-epoch：批横跨聊天纪元（批进行中发生 init/切聊天）⇒ 该批退出时既不落盘，
  //     其候选也从内存丢弃。这条路径**现网真的会发生**（切聊天就在事件回调里调 init），
  //     故走见证而不是进死表——「跨纪元批的候选从内存也丢掉」这句声明必须有可执行事实。
  //   注意：本次改动**只**新增了这一个码。`permission-denied` 是本模块**已有**的码
  //     （`core/permissions.js` 的 has/check 已见证），`transact` 返回体里出现的是同一个字符串，
  //     不构成新码（扫描面按**码**去重，不按位置计数）。
  {
    const St = WA.store;
    if (St && typeof St.batch === 'function' && typeof St.init === 'function') {
      // R384：同档取消不走跨纪元分支。同步抛出让见证能直接读取本批结论。
      want('batch-cancelled', 'store.batch：最外层提交复核未通过，撤销批内候选');
      trip('batch-cancelled', function () {
        St.batch(() => { throw Error('witness:cancelled'); }, { canFlush: () => false }).catch(() => {});
        return [St.batchStat().lastFlush?.reason];
      });
      want('orphaned-epoch', 'store.batch：批横跨聊天纪元（批进行中 init/切聊天）⇒ 该批退出不落盘、'
        + '且其候选从内存一并丢弃（声明的「已丢弃」必须同时对存储与内存成立，v2.113.0 A1）');
      trip('orphaned-epoch', function () {
        // 用**同步抛出**的批体：`batch()` 的 finally 因而同步执行，
        //   于是在本同步探针里就能读到上一次批退出的结论（无需 await）。
        const p = St.batch(function () { St.init(); throw new Error('witness:orphaned-batch'); });
        if (p && typeof p.catch === 'function') p.catch(function () {});   // 已受理：不留未处理拒绝
        const lf = St.batchStat().lastFlush || {};
        return [lf.reason];
      });
    }
  }
  // ── v2.114.0（计划二 #56 + #68）：四个新码必须带可执行见证 ──
  //   同一把尺子：见证不是声称。下面四条各自区分一对本该分开的局面：
  //   「钩子说不行」/「钩子名不存在」/「脚本自己炸了」/「跑过头了」
  //   —— 四种都是「没成功」，但修法完全不同；塌成一个字符串就再也问不出「哪一种」。
  {
    const Pl = WA.plugin, Sb = WA.sandbox;
    if (Pl && typeof Pl.register === 'function') {
      want('unknown-hook', 'plugin.fire：钩子名不在四钩子封闭集合里（init/beforeSave/afterLoad/onRender）'
        + '⇒ unknown-hook，不把拼错的钩子名当成「没人监听」（v2.114.0）');
      trip('unknown-hook', function () { return [Pl.fire('witness-bogus-hook', {}).reason]; });
      want('plugin-blocked', 'plugin.register 的 beforeSave 钩子返回 ok:false ⇒ save 前拦下（plugin-blocked）；'
        + '「钩子说不行」与「钩子没说话」必须分开（v2.114.0）');
      trip('plugin-blocked', function () {
        const nm = '__witness_block';
        Pl.register({ name: nm, hooks: { beforeSave: function () { return { ok: false, reason: 'witness' }; } } });
        try { return [Pl.fire('beforeSave', {}).reason]; } finally { WA.plugin.unregister(nm); }
      });
    }
    if (Sb && typeof Sb.run === 'function') {
      want('sandbox-throw', 'sandbox.run：脚本自己抛错 ⇒ 吞成 sandbox-throw'
        + '（沙箱口不许把调用方搞挂；与「Access denied」分列——前者是脚本坏了，后者是边界挡下了，v2.114.0）');
      trip('sandbox-throw', function () { return [Sb.run(function () { throw new Error('witness sandbox'); }, {}, []).reason]; });
      want('sandbox-timeout', 'sandbox.run：同步体跑过 timeoutMs ⇒ sandbox-timeout'
        + '（超时是读数不是崩：仍把已完成的返回值带出供调用方判，v2.114.0）');
      trip('sandbox-timeout', function () {
        //   忙等用单调钟（宿主时钟回跳会让 `Date.now() - t0 < 40` 永真，见证就变成真挂）。
        const r = Sb.run(function () { const t0 = process.hrtime.bigint(); while (Number(process.hrtime.bigint() - t0) < 4e7) {} return 'done'; }, {}, [], { timeoutMs: 1 });
        return [r.reason];
      });
    }
  }
  // ══ v2.117.0（计划二 B1–B6）：行动 / 通行 / 认知 / 关系经历 / 组织项目 / 机会窗口 ══
  //   这 59 条码**全部由真实局面触发**（目标被撤、资源没备齐、路段被封、还没听说就想核实……），
  //   不是结构上不可达的分支，故按台账规矩「新码一律走可执行见证，不进基线」。
  //   三条例外用 tripDeep：`action-throw` / `no-action` 被 `opportunity.respond` 如实包进
  //   `actReason`，`theme-throw` 被 `recipe.apply` 包进 `themeReason` —— 码在返回体里，
  //   顶层只有外层那一个；不认它们就等于把「归因被记下了」判成没发生。
  {
    const AC = WA.act, WD = WA.world, IT = WA.intel, SH = WA.shadow,
          OG = WA.org, OP = WA.opportunity, RC = WA.recipe;
    // 夹具：一个目标在册的人 + 一个世界事实 + 一个势力（含三种档位的项目与名册）
    WA.store.transact(function (d) {
      d.people = d.people || {};
      d.people['p_甲'] = { id: 'p_甲', name: '甲', resources: { 粮: 100 }, updatedAt: 1,
        life: { goals: [{ id: 'g1', text: '去修堤', obstacle: '', status: 'active' }] } };
      d.people['p_乙'] = { id: 'p_乙', name: '乙', resources: {}, updatedAt: 1 };
      // v2.231.0（OPT-2 收尾）：in-transit 见证要一个**独立的人**（理由见那段注释）。
      //   在册 + 有 active 目标：`act.add` / `act.admit` 的闸都要它；world.depart 不看 people 表。
      d.people['p_丙'] = { id: 'p_丙', name: '丙', resources: {}, updatedAt: 1,
        life: { goals: [{ id: 'g1', text: '去修堤', obstacle: '', status: 'active' }] } };
      d.worldFacts = [{ key: 'X', value: '堤已加固', at: 1 }];
      d.evolution = d.evolution || {};
      d.evolution.factions = [{ name: '会', resources: { 粮: 100 }, roster: { '甲': {} },
        projects: [
          { what: '精确档', status: 'ongoing', by: '甲', due: 0, needs: [{ item: '粮', need: 5, tier: null }],
            covered: { 粮: 5 }, startedAt: 1, updatedAt: 1 },
          { what: '缺口档', status: 'ongoing', by: '甲', due: 0, needs: [{ item: '粮', need: 100, tier: null }],
            covered: {}, startedAt: 1, updatedAt: 1 },
          { what: '已结项', status: 'done', by: '甲', due: 0, needs: [], covered: {}, startedAt: 1, updatedAt: 1 }
        ] },
        { name: '会2', resources: {}, roster: {},
          projects: [{ what: '叙事档', status: 'ongoing', by: '甲', due: 0,
            needs: [{ item: '布', need: null, tier: 'tight' }], covered: {}, startedAt: 1, updatedAt: 1 }] },
        { name: '会3', resources: {}, roster: {},
          projects: [{ what: '未知档', status: 'ongoing', by: '甲', due: 0,
            needs: [{ item: '铁', need: null, tier: null }], covered: {}, startedAt: 1, updatedAt: 1 }] }];
      d.memory = d.memory || {};
      d.memory.foreshadows = [{ id: 'W1', content: '修堤', status: 'waiting', dueAt: 1000 }];
      d.opportunity = { openings: [] };
      d.acts = { rows: [], res: [] };
      d.shadow = d.shadow || {};
    }, 'reject-witness:seed-v2117');
    if (AC && AC.setSettings) AC.setSettings({ enabled: true });
    if (WD && WD.setSettings) WD.setSettings({ enabled: true });
    if (SH && SH.setSettings) SH.setSettings({ enabled: true });
    if (OG && OG.setSettings) OG.setSettings({ enabled: true });
    if (OP && OP.setSettings) OP.setSettings({ enabled: true, maxOpen: 8, defaultWindowMs: 60000 });
    if (RC && RC.setSettings) RC.setSettings({ name: '' });

    // ── engines/act.js（B1）──
    if (AC && typeof AC.add === 'function') {
      want('missing-goal', 'act.add：没给目标 id ⇒ 行动没有来源（B1）');
      trip('missing-goal', function () { return [AC.add('甲', { kind: 'wait' }).reason]; });
      want('unknown-goal', 'act.add：目标 id 不在册或已非 active ⇒ 悬空行动不得登记（B1）');
      trip('unknown-goal', function () { return [AC.add('甲', { kind: 'wait', goalId: 'nope' }).reason]; });
      want('bad-need', 'act.add：写了资源却没给量 ⇒ 必要条件不完整（B1）');
      trip('bad-need', function () {
        return [AC.add('甲', { kind: 'wait', goalId: 'g1', need: { resource: '粮', amount: 0 } }).reason];
      });
      want('org-missing', 'act.admit：要过资源闸却没有真源（org 缺席）⇒ 不猜库存（B1）');
      trip('org-missing', function () {
        const a = AC.add('甲', { kind: 'wait', goalId: 'g1', need: { resource: '粮', amount: 1 } });
        const keep = WA.org.stockOf;
        try { WA.org.stockOf = null; return [AC.admit(a.id, 0).reason]; } finally { WA.org.stockOf = keep; }
      });
      want('need-unmet', 'act.admit：资源不够就是不够，不把负数伪装成成功（B1）');
      trip('need-unmet', function () {
        const a = AC.add('甲', { kind: 'wait', goalId: 'g1', need: { resource: '铁', amount: 5 } });
        return [AC.admit(a.id, 0).reason];
      });
      want('no-goal', 'act.admit：目标被撤销 ⇒ 挂在它下面的行动不得照常开工（B1）');
      trip('no-goal', function () {
        const a = AC.add('甲', { kind: 'wait', goalId: 'g1' });
        let r = null;
        WA.store.transact(function (d) { d.people['p_甲'].life.goals[0].status = 'done'; }, 'reject-witness:goal-off');
        try { r = AC.admit(a.id, 0).reason; }
        finally {
          WA.store.transact(function (d) { d.people['p_甲'].life.goals[0].status = 'active'; }, 'reject-witness:goal-on');
        }
        return [r];
      });
      want('not-planned', 'act.admit：已开工的行动不得二次准入（两态不可分）（B1）');
      trip('not-planned', function () {
        const a = AC.add('甲', { kind: 'wait', goalId: 'g1', duration: 10 });
        AC.admit(a.id, 0);
        return [AC.admit(a.id, 0).reason];
      });
      want('not-running', 'act.abort：只有 running 的行能被中止（否则「已结束」与「还能中止」两态不可分）（B1）');
      trip('not-running', function () {
        const p = AC.add('甲', { kind: 'wait', goalId: 'g1', duration: 10 });
        return [AC.abort(p.id, 'witness').reason];
      });
      // v2.231.0（OPT-2）改口径：`tell` / `work` 已接上业务确认器，**面在场时不再落 unconfirmed**。
      //   这条见证仍然要保 —— 它守的是否定式 ①（没有确认器就不得冒充完成）。
      //   修法是**把面拆掉再造见证**（拆 `commission.view` ⇒ work 真没有确认器了），
      //   而不是把见证删掉：删掉等于把「无确认器 ⇒ 可见失败」这条口径从账上抹去。
      //   两向都在：下面同一次运行里先验「面在场 ⇒ 不落 unconfirmed」，再验「面拆掉 ⇒ 落」。
      want('unconfirmed', 'act.advance：没有可用确认器 ⇒ 可见失败，不冒充完成（B1）');
      trip('unconfirmed', function () {
        // 同一时刻只允许一件事：先把本段前面留下的 running 行结算掉，否则 admit 会报 busy
        //   （行停在 planned ⇒ advance 不动它 ⇒ 这条见证会静默失效）。
        AC.advance(4000000);
        const keepView = WA.commission && WA.commission.view;
        try {
          if (WA.commission) WA.commission.view = null;   // 拆掉委托面 ⇒ work 此刻真没有确认器
          const a = AC.add('甲', { kind: 'work', goalId: 'g1', duration: 10 });
          AC.admit(a.id, 4000000);
          AC.advance(4000010);
          return (WA.store.get().acts.rows || []).map(function (x) { return x.reason; })
            .concat((WA.store.get().acts.res || []).map(function (x) { return x.reason; }));
        } finally { if (WA.commission) WA.commission.view = keepView; }
      });
      // 反向见证：面在场时 work **不落** unconfirmed（真被确认，或如实留在待交付）
      (function () {
        AC.advance(4000000);
        const a = AC.add('甲', { kind: 'work', goalId: 'g1', duration: 10 });
        AC.admit(a.id, 4000000);
        AC.advance(4000010);
        const rows = (WA.store.get().acts.rows || []).filter(function (x) { return x && x.id === a.id; });
        const r0 = rows[0] || {};
        if (r0.reason === 'unconfirmed') throw new Error('面在场却落 unconfirmed：确认器没接上');
      })();
    }

    // ── engines/world.js（B2）──
    if (WD && typeof WD.addPlace === 'function') {
      // kind 必须在 PLACE_KINDS 里（home/work/market/public/wild/sacred）：写 'city' 是 bad-kind，
      //   于是后面的 addRoad / depart / transit 会连锁失败成 unknown-place。
      WD.addPlace({ name: '甲地', kind: 'public' });
      WD.addPlace({ name: '乙地', kind: 'public' });
      WD.addRoad('甲地', '乙地', 30);
      want('bad-source', 'world.addBlock：封锁来源必须是登记过的三种之一，不猜（B2）');
      trip('bad-source', function () {
        return [WD.addBlock({ place: '甲地', source: 'nope', channels: ['person'] }).reason];
      });
      want('bad-use', 'world.addUse：用途词必须在 USE_KINDS 里，不猜（B2）');
      trip('bad-use', function () { return [WD.addUse('甲地', { use: 'nope', open: 0, close: 100 }).reason]; });
      WD.addUse('甲地', { use: 'business', open: 0, close: 1000 });
      want('window-too-short', 'world.canBeAt：窗口容不下这件事 ⇒ 报短多少，不硬塞（B2）');
      trip('window-too-short', function () {
        return [WD.canBeAt('甲', '甲地', 0, 2000, 'business').reason];
      });
      want('pass', 'world.effectiveBlockOf：三层都放行时的正名（不是「没有理由」，是「可以过」）（B2）');
      trip('pass', function () { return [WD.effectiveBlockOf('乙地', 'person').reason]; });
      want('still-in-transit', 'world.arrive：还没到点 ⇒ 位置未知，不提前落点（B2）');
      trip('still-in-transit', function () {
        WD.depart('甲', '甲地', '乙地', 0);
        return [WD.arrive('甲', 1000).reason];
      });
      want('halted', 'world.where：中止过的行程位置**未知**（既不在出发地也不在目的地）（B2）');
      trip('halted', function () {
        WD.stop('甲', 2000, 'witness');
        return [WD.where('甲').reason];
      });
      want('road-closed', 'world.transit：到不了要答得出是**哪一层**断的——路段被封不是「路不存在」（B2）');
      want('blocked-delivered', 'world.effectiveBlockOf：投递层封了该通道 ⇒ 报投递层（与天气层分列）（B2）');
      WD.addBlock({ place: '甲地', source: 'hazard', channels: ['person'] });
      trip('blocked-delivered', function () { return [WD.effectiveBlockOf('甲地', 'person').reason]; });
      WD.addBlock({ road: ['甲地', '乙地'], source: 'hazard', channels: ['road'] });
      trip('road-closed', function () { return [WD.transit('person', '甲地', '乙地').reason]; });
    }

    // ── engines/act.js（B1）：在途改道 ──
    if (AC && typeof AC.replan === 'function' && WD && typeof WD.depart === 'function') {
      // 自己一对**独立地点**：上一笔 road-closed 见证把 甲地~乙地 整段封了，
      //   共用路段的话 admit 会在 reach 建图时就到不了（unreachable）⇒ 行停在 planned
      //   ⇒ replan 走「非在途」分支，in-transit 永远跑不出来（见证静默失效）。
      // v2.231.0（OPT-2 收尾）：**换人** —— 本段原用「甲」，而 OPT-2 改口径后，
      //   没挂钩委托的 `work` 到期落「待业务侧交付确认」并**保持 running**
      //   （`resolve` 的 work 分支：`!cv` ⇒ running，不冒充完成）。于是甲被上面那条
      //   unconfirmed / 反向见证留下的 work 行**永久占住**（`runningOf` 命中）
      //   ⇒ 这里 admit 报 `busy`、行停在 planned ⇒ replan 走「非在途」分支。
      //   这正是「靠顺序活着」的形态：改口径没动本段一行，它却静默失效了 ——
      //   而门禁把它如实记成见证缺失（in-transit），没有让红灯变成绿灯。
      //   修法是给本段**独立的人**（丙），不是把见证删掉、也不是放宽判据。
      WD.addPlace({ name: '丙地', kind: 'public' });
      WD.addPlace({ name: '丁地', kind: 'public' });
      WD.addRoad('丙地', '丁地', 30);
      want('in-transit', 'act.replan：在途者不得改道（改道会把一段真走过的路抹成没发生）（B1）');
      trip('in-transit', function () {
        const a = AC.add('丙', { kind: 'move', goalId: 'g1', from: '丙地', to: '丁地' });
        const ad = AC.admit(a.id, 5000000);
        if (!ad || ad.ok !== true) return ['admit-failed:' + ((ad && ad.reason) || 'unknown')];
        return [AC.replan(a.id, {}, 5000010).reason];
      });
    }

    // ── engines/intel.js（B3）──
    if (IT && typeof IT.addIntel === 'function') {
      IT.addIntel('甲', { claim: '堤要塌', source: '路人', level: 'report', about: 'X' });
      want('not-entitled', 'intel.project：无资格者连「猜没猜对」都不泄露（堆数量换不来资格）（B3）');
      trip('not-entitled', function () { return [IT.project('X', '甲').reason]; });
      want('weak-evidence', 'intel.verify：弱证据不改认知 ⇒ 报 weak-evidence 且零变化（B3）');
      trip('weak-evidence', function () {
        return [IT.verify('甲', { about: 'X', level: 'report', source: '路人' }).reason];
      });
      want('nothing-to-verify', 'intel.verify：从没听说过就报 nothing-to-verify，不做「核实」旁路（B3）');
      trip('nothing-to-verify', function () {
        return [IT.verify('甲', { about: 'Y', level: 'record', source: '档册' }).reason];
      });
      want('nothing-to-correct', 'intel.correct：辟谣只对收到过该说法的人生效（B3）');
      trip('nothing-to-correct', function () {
        return [IT.correct('甲', { about: 'X', claim: '不存在', source: '路人' }).reason];
      });
    }

    // ── engines/shadow.js（B4）──
    if (SH && typeof SH.recordExperience === 'function') {
      want('bad-behavior', 'shadow.recordExperience：观察结果词必须在 NOTICE 里，不猜（B4）');
      trip('bad-behavior', function () {
        return [SH.recordExperience('甲', '乙', { what: '修堤', behavior: 'nope' }).reason];
      });
      want('not-a-party', 'shadow.recordExperience：写了不在场的当事人 ⇒ 拒收（认知不能凭空产生）（B4）');
      trip('not-a-party', function () {
        return [SH.recordExperience('甲', '乙', { what: '修堤', behavior: 'kept',
          views: { '丙': { noticed: 'kept' } } }).reason];
      });
      want('no-such-experience', 'shadow.stanceOf：查无此事 ⇒ 不回落成「没看法」（B4）');
      trip('no-such-experience', function () { return [SH.stanceOf('甲', '甲', '乙', '不存在的事').reason]; });
      SH.recordExperience('甲', '乙', { what: '修堤', behavior: 'broken', views: { '甲': { noticed: 'broken' } } });
      want('no-view', 'shadow.stanceOf：认知不对称 ⇒ 客观行为在案而此人没有看法（B4）');
      trip('no-view', function () { return [SH.stanceOf('乙', '甲', '乙', '修堤').reason]; });
      want('nothing-to-accept', 'shadow.acceptRemedy：没有待接受的补救 ⇒ 不假装收到道歉（B4）');
      trip('nothing-to-accept', function () { return [SH.acceptRemedy('甲', '甲', '乙', '修堤').reason]; });
      want('no-new-remedy', 'shadow.offerRemedy：重复同类且未被接受的补救 ⇒ 零变化（B4）');
      trip('no-new-remedy', function () {
        SH.offerRemedy('甲', '乙', { by: '乙', kind: 'explain', what: '修堤' });
        return [SH.offerRemedy('甲', '乙', { by: '乙', kind: 'explain', what: '修堤' }).reason];
      });
    }

    // ── engines/org.js（B5）──
    if (OG && typeof OG.openProject === 'function') {
      want('no-needs', 'org.parseNeeds：需求串为空 ⇒ 没有可对账的清单（B5）');
      trip('no-needs', function () { return [OG.openProject('会', { what: '空单', needs: '' }).reason]; });
      want('bad-needs', 'org.parseNeeds：档位词表外的词不猜、不回落，照实拒收（B5）');
      trip('bad-needs', function () { return [OG.openProject('会', { what: '怪单', needs: '有点紧' }).reason]; });
      want('duplicate-project', 'org.openProject：同名未结项 ⇒ 拒收（否则账面答不出货进了哪一个）（B5）');
      trip('duplicate-project', function () {
        return [OG.openProject('会', { what: '缺口档', needs: '粮10' }).reason];
      });
      want('no-such-project', 'org.deliverToProject：项目不存在 ⇒ 拒收（不新建一个空项目兜住）（B5）');
      trip('no-such-project', function () {
        return [OG.deliverToProject('会', '不存在', '甲', '粮', 1).reason];
      });
      want('project-closed', 'org.deliverToProject：已结项不得再收货（B5）');
      trip('project-closed', function () {
        return [OG.deliverToProject('会', '已结项', '甲', '粮', 1).reason,
          OG.closeProject('会', '已结项').reason];
      });
      want('not-needed', 'org.deliverToProject：只收清单上有的东西（把无关物资倒进来算进度 = 进度可伪造）（B5）');
      trip('not-needed', function () {
        return [OG.deliverToProject('会', '缺口档', '甲', '布', 1).reason];
      });
      want('already-covered', 'org.deliverToProject：精确档项收满即停 ⇒ 报 already-covered（B5）');
      trip('already-covered', function () {
        return [OG.deliverToProject('会', '精确档', '甲', '粮', 1).reason];
      });
      want('shortfall', 'org.closeProject：差一点不许写成「完成」，缺口照实报（B5）');
      trip('shortfall', function () { return [OG.closeProject('会', '缺口档').reason]; });
      want('missing-why', 'org.oweTo：没有原因的欠账日后没人答得出它是怎么来的 ⇒ 拒收（B5）');
      trip('missing-why', function () { return [OG.oweTo('会', '甲', { amount: 1 }).reason]; });
      want('not-on-roster', 'org.oweTo：不在名册上的人不能欠势力的账（B5）');
      trip('not-on-roster', function () { return [OG.oweTo('会', '乙', { amount: 1, why: '罚没' }).reason]; });
      // 这三条是 projectView 的**档位读数**：码的本义就是「这个项目的需求记到什么程度」，
      //   载体是 tierReason（tierLine 的同一个值），故按读数面见证。
      want('recorded', 'org.projectView：至少一项记了刻数 ⇒ 精确档读数（B5）');
      trip('recorded', function () { return [OG.projectView('会').tierReason]; });
      want('narrative-only', 'org.projectView：只记了档位词 ⇒ 叙事档读数（B5）');
      trip('narrative-only', function () { return [OG.projectView('会2').tierReason]; });
      want('nothing-recorded', 'org.projectView：两样都没记 ⇒ 未知档，**不给词**（B5）');
      trip('nothing-recorded', function () { return [OG.projectView('会3').tierReason]; });
    }

    // ── engines/opportunity.js（B6）──
    if (OP && typeof OP.sweep === 'function') {
      OP.sweep(700000);
      const OID = 'op:promise:W1';
      want('missing-id', 'opportunity.respond：没给机会 id ⇒ 拒收（B6）');
      trip('missing-id', function () { return [OP.respond('', 'decline', { now: 700000 }).reason, OP.view('').reason]; });
      want('unknown-opportunity', 'opportunity.respond：机会不在册 ⇒ 拒收（不替人新建一条）（B6）');
      trip('unknown-opportunity', function () {
        return [OP.respond('op:nope', 'decline', { now: 700000 }).reason, OP.view('op:nope').reason];
      });
      want('bad-choice', 'opportunity.respond：作答词必须落 take/decline/defer 之一（B6）');
      trip('bad-choice', function () { return [OP.respond(OID, 'nope', { now: 700000 }).reason]; });
      want('no-actor', 'opportunity.respond：take 必须点名谁来接（接了却没人做 = 悬空行）（B6）');
      // now 必须**显式**给：缺省是真实当前时间，而夹具窗口在 760000 就关了 ⇒
      //   那会被 window-closed 抢在前面判掉，「窗口内的作答校验」就永远照不到。
      trip('no-actor', function () { return [OP.respond(OID, 'take', { now: 700000 }).reason]; });
      want('missing-window', 'opportunity.respond：延后必须显式给新窗口（先放着与没看见可分辨）（B6）');
      trip('missing-window', function () { return [OP.respond(OID, 'defer', { actor: '甲', now: 700000 }).reason]; });
      want('window-closed', 'opportunity.respond：过窗口末刻的作答一律拒收，且这次作废真落盘（B6）');
      trip('window-closed', function () { return [OP.respond(OID, 'decline', { actor: '甲', now: 900000 }).reason]; });
      want('already-answered', 'opportunity.respond：已作废的行不得再作答（两态不可分）（B6）');
      trip('already-answered', function () {
        return [OP.respond(OID, 'decline', { actor: '甲', now: 900000 }).reason];
      });
      want('not-entitled', 'opportunity.respond：世界侧记了涉及谁 ⇒ 之外的人不受理（B6）');
      trip('not-entitled', function () {
        WA.store.transact(function (d) {
          d.people['p_甲'].knowledge = { intel: [{ id: 'I1', about: '堤', claim: '堤要塌',
            source: '路人', level: 'report', confidence: 20, status: 'active' }] };
        }, 'reject-witness:opp-intel');
        OP.sweep(950000);
        const row = (WA.store.get().opportunity.openings || []).filter(function (x) {
          return x && (x.actors || []).length;
        })[0];
        return [row ? OP.respond(row.id, 'decline', { actor: '乙', now: 951000 }).reason : ''];
      });
      want('action-refused', 'opportunity.respond：行动侧拒绝 ⇒ 回滚阶段，不留「已接但没有动作」的悬空行（B6）');
      want('no-action', 'opportunity.respond：行动侧缺席 ⇒ 把它的归因如实带进 actReason（B6）');
      want('action-throw', 'opportunity.respond：行动侧抛错 ⇒ 归因如实带出，不吞成「不可用」（B6）');
      trip('action-refused', function () {
        OP.sweep(1000000);
        const row = (WA.store.get().opportunity.openings || [])[0];
        const keep = WA.act.add;
        try {
          WA.act.add = null;
          return [OP.respond(row.id, 'take', { actor: '甲', kind: 'wait', goalId: 'g1', now: 1000000 }).reason];
        } finally { WA.act.add = keep; }
      });
      tripDeep('no-action', function () {
        OP.sweep(1100000);
        const row = (WA.store.get().opportunity.openings || [])[0];
        const keep = WA.act.add;
        try {
          WA.act.add = null;
          return OP.respond(row.id, 'take', { actor: '甲', kind: 'wait', goalId: 'g1', now: 1100000 });
        } finally { WA.act.add = keep; }
      });
      tripDeep('action-throw', function () {
        OP.sweep(1200000);
        const row = (WA.store.get().opportunity.openings || [])[0];
        const keep = WA.act.add;
        try {
          WA.act.add = function () { throw new Error('witness'); };
          return OP.respond(row.id, 'take', { actor: '甲', kind: 'wait', goalId: 'g1', now: 1200000 });
        } finally { WA.act.add = keep; }
      });
    }

    // ── engines/recipe.js（B6）──
    if (RC && typeof RC.apply === 'function') {
      want('unknown-recipe', 'recipe：未知配方拒收且不回落（回落会让「启用了」与「没启用」长得一样）（B6）');
      trip('unknown-recipe', function () {
        return [RC.preview('nope').reason, RC.apply('nope').reason, RC.seed('nope').reason];
      });
      want('theme-refused', 'recipe.apply：题材被真源拒收 ⇒ 不留半截配方名（B6）');
      want('theme-throw', 'recipe.apply：题材侧抛错 ⇒ 归因带进 themeReason，不冒充「题材不支持」（B6）');
      trip('theme-refused', function () {
        const keep = WA.theme.apply;
        try {
          // 真源在、但**拒了这组题材**。缺席不算拒收：缺席时本模块根本不委托
          //   （那是「没有题材面」，不是「题材说不」——把装载问题记成配置问题会更难查）。
          WA.theme.apply = function () { return { ok: false, reason: 'unknown-theme' }; };
          return [RC.apply('urban').reason];
        } finally { WA.theme.apply = keep; }
      });
      tripDeep('theme-throw', function () {
        const keep = WA.theme.apply;
        try {
          WA.theme.apply = function () { throw new Error('witness'); };
          return RC.apply('urban');
        } finally { WA.theme.apply = keep; }
      });
      want('no-scene', 'recipe.seed：该配方没有场景种子 ⇒ 拒收（不假装取到了一条）（B6）');
      trip('no-scene', function () {
        const keep = RC.RECIPES.urban.scenes;
        try {
          RC.RECIPES.urban.scenes = [];
          return [RC.seed('urban').reason];
        } finally { RC.RECIPES.urban.scenes = keep; }
      });
    }

    // ── ui/panel.js（B5/B6）：五个回执出口的抛错归因 ──
    //   这五条码只在面板处理器里产生（「侧边坏了」的如实回执），故见证走**真点击**：
    //   点 tab 走真实绑定 → 处理器执行 → 结果落进面板的 dataset 回执位。
    {
      const uiGate = require('./ui-gate-sync.js');
      const env = uiGate.fresh();
      const dom = env.dom, W2 = env.WA;
      const panelEl = dom.getElementById('wa-panel');
      const tabs = panelEl ? panelEl.querySelectorAll('.wa-tab') : [];
      const tab = tabs.filter(function (x) { return x.dataset && x.dataset.page === 'people'; })[0];
      if (tab) tab.click();
      const B = function (id) { return dom.getElementById(id); };
      const keep = {};
      if (W2.recipe) {
        keep.seed = W2.recipe.seed;
        W2.recipe.seed = function () { throw new Error('witness'); };
        want('seed-throw', 'panel：取场景抛错 ⇒ 回执如实报 seed-throw（不吞成「未生效」）（B6）');
        trip('seed-throw', function () {
          const b = B('wa-rec-seed'); if (!b) return []; b.click();
          return [String((panelEl.dataset || {}).recOut || '').split('：')[1]];
        });
        W2.recipe.seed = keep.seed;
        keep.pv = W2.recipe.preview;
        W2.recipe.preview = function () { throw new Error('witness'); };
        want('preview-throw', 'panel：配方预览抛错 ⇒ 回执如实报 preview-throw（B6）');
        trip('preview-throw', function () {
          const nm = B('wa-rec-name'); if (nm) nm.value = 'urban';
          const b = B('wa-rec-view'); if (!b) return []; b.click();
          return [String((panelEl.dataset || {}).recOut || '').split('：')[1]];
        });
        W2.recipe.preview = keep.pv;
      }
      if (W2.opportunity) {
        keep.sw = W2.opportunity.sweep;
        W2.opportunity.sweep = function () { throw new Error('witness'); };
        want('sweep-throw', 'panel：机会扫描抛错 ⇒ 回执如实报 sweep-throw（B6）');
        trip('sweep-throw', function () {
          const b = B('wa-opp-run'); if (!b) return []; b.click();
          return [String((panelEl.dataset || {}).recOut || '').split('：')[1]];
        });
        W2.opportunity.sweep = keep.sw;
      }
      if (W2.org) {
        keep.pj = W2.org.projectView;
        W2.org.projectView = function () { throw new Error('witness'); };
        want('project-throw', 'panel：项目读数抛错 ⇒ 回执如实报 project-throw（B5）');
        trip('project-throw', function () {
          const kd = B('wa-org-kind'); if (kd) kd.value = 'faction';
          const b = B('wa-org-proj-view'); if (!b) return []; b.click();
          return [String((panelEl.dataset || {}).orgOut || '').split('：')[1]];
        });
        W2.org.projectView = keep.pj;
        keep.db = W2.org.debtsView;
        W2.org.debtsView = function () { throw new Error('witness'); };
        want('debts-throw', 'panel：欠账读数抛错 ⇒ 回执如实报 debts-throw（B5）');
        trip('debts-throw', function () {
          const b = B('wa-org-debts'); if (!b) return []; b.click();
          return [String((panelEl.dataset || {}).orgOut || '').split('：')[1]];
        });
        W2.org.debtsView = keep.db;
      }
    }
  }
  // ══ v2.119.0（拓展计划 ③⑥）：经济与商路 / 跨地域传播 ══
  {
    const RG = WA.region;
    if (RG && typeof RG.register === 'function') {
      const keepCfg = RG.getSettings();
      RG.setSettings({ enabled: true, maxEvents: 24, maxRoutes: 8 });
      want('missing-distance', 'region.register：没给距离就算不出消息要走多久 ⇒ 如实拒收（拓展⑥）');
      trip('missing-distance', function () { return [RG.register('远方', {}).reason]; });
      want('bad-lane', 'region.register：渠道名不在表里 ⇒ 拒收并带出允许值（拓展⑥）');
      trip('bad-lane', function () {
        return [RG.register('远方', { distanceDays: 3, lane: 'nope' }).reason];
      });
      want('places-full', 'region.register：远方地区数已达上限 ⇒ 不许静默丢弃（拓展⑥）');
      trip('places-full', function () {
        RG.setSettings({ maxRoutes: 2 });
        try {
          RG.register('满一', { distanceDays: 1 });
          RG.register('满二', { distanceDays: 2 });
          return [RG.register('满三', { distanceDays: 3 }).reason];
        } finally { RG.setSettings({ maxRoutes: 8 }); }
      });
      want('unknown-event', 'region.deliver：事件 id 不在册 ⇒ 不猜一件没有的事（拓展⑥）');
      trip('unknown-event', function () { return [RG.deliver('rg_nope').reason]; });
      want('events-full', 'region.occur：传播队列已满 ⇒ 拒收并带出上限（拓展⑥）');
      trip('events-full', function () {
        RG.setSettings({ maxEvents: 4 });
        try {
          RG.register('甲地', { distanceDays: 1 });
          for (let i = 0; i < 8; i++) RG.occur('甲地', String(RG.EVENTS[0]));
          return [RG.occur('甲地', String(RG.EVENTS[0])).reason];
        } finally { RG.setSettings({ maxEvents: 24 }); }
      });
      want('too-early', 'region.deliver：还没走到就不许提前落地（带出还要等多久）（拓展⑥）');
      trip('too-early', function () {
        RG.setSettings({ maxEvents: 24 });
        RG.register('乙地', { distanceDays: 10 });
        const ev = RG.occur('乙地', String(RG.EVENTS[0]));
        return [RG.deliver(ev.id, { now: 0 }).reason];
      });
      want('already-delivered', 'region.deliver：同一件事不许落地两次（拓展⑥）');
      trip('already-delivered', function () {
        RG.register('丙地', { distanceDays: 0 });
        const ev = RG.occur('丙地', String(RG.EVENTS[0]));
        RG.deliver(ev.id, { now: ev.dueAt });
        return [RG.deliver(ev.id, { now: ev.dueAt }).reason];
      });
      want('route-blocked', 'region.deliver：路断了消息过不来 ⇒ 原地等，不许落地、也不许丢掉（拓展⑥）');
      trip('route-blocked', function () {
        RG.register('丁地', { distanceDays: 0 });
        const ev = RG.occur('丁地', String(RG.EVENTS[0]));
        RG.markLane('丁地', true, { why: '桥塌' });
        try { return [RG.deliver(ev.id, { now: ev.dueAt + 1 }).reason]; }
        finally { RG.markLane('丁地', false); }
      });
      RG.setSettings(keepCfg);
    }
  }

  // ══ v2.119.0（拓展计划 ①）：人物多步计划与受挫重决策 ══
  {
    const PL = WA.plan;
    if (PL && typeof PL.expand === 'function') {
      const keepCfg = PL.getSettings();
      PL.setSettings({ enabled: true, maxSteps: 4, maxPlans: 12, maxTries: 3 });
      WA.store.transact(function (d) {
        d.people = d.people || {};
        d.people['p_计划甲'] = { id: 'p_计划甲', name: '计划甲', resources: { 粮: 5 },
          life: { goals: [{ id: 'gg', text: '修堤', status: 'active' }] } };
        d.people['p_计划乙'] = { id: 'p_计划乙', name: '计划乙', resources: {},
          life: { goals: [{ id: 'gg', text: '修堤', status: 'done' }] } };
      }, 'reject-witness:seed-plan');
      const S1 = [{ text: '备料' }, { text: '开工' }];
      want('missing-steps', 'plan.expand：一步都没给 ⇒ 没有计划可排（拓展①）');
      trip('missing-steps', function () { return [PL.expand('计划甲', 'gg', []).reason]; });
      want('bad-step', 'plan.expand：步骤不是对象 / 没有文本 ⇒ 不猜一步空白（拓展①）');
      trip('bad-step', function () { return [PL.expand('计划甲', 'gg', [null]).reason]; });
      want('too-many-steps', 'plan.expand：步数超过上限 ⇒ 拒收并带出上限（拓展①）');
      trip('too-many-steps', function () {
        const many = [];
        for (let i = 0; i < 9; i++) many.push({ text: 's' + i });
        return [PL.expand('计划甲', 'gg', many).reason];
      });
      want('bad-after', 'plan.expand：前置步指向自己或更后面的序号 ⇒ 会成环，拒收（拓展①）');
      trip('bad-after', function () {
        return [PL.expand('计划甲', 'gg', [{ text: 'a', after: '1' }, { text: 'b' }]).reason];
      });
      want('goal-not-active', 'plan.expand：目标已不是 active ⇒ 不给它排计划（拓展①）');
      trip('goal-not-active', function () { return [PL.expand('计划乙', 'gg', S1).reason]; });
      want('plans-full', 'plan.expand：在册计划数已达上限 ⇒ 不静默丢弃（拓展①）');
      trip('plans-full', function () {
        PL.setSettings({ maxPlans: 1 });
        try {
          PL.expand('计划甲', 'gg', S1);
          WA.store.transact(function (d) {
            d.people['p_计划丙'] = { id: 'p_计划丙', name: '计划丙', resources: {},
              life: { goals: [{ id: 'gg', text: '修堤', status: 'active' }] } };
          }, 'reject-witness:plan-c');
          return [PL.expand('计划丙', 'gg', S1).reason];
        } finally { PL.setSettings({ maxPlans: 12 }); }
      });
      want('no-plan', 'plan.current：这个人没有在册计划 ⇒ 如实说没有（拓展①）');
      trip('no-plan', function () { return [PL.current('查无此人').reason]; });
      want('nothing-to-choose', 'plan.candidates：已无待选步（全 done）⇒ 没得改选（拓展①）');
      trip('nothing-to-choose', function () {
        WA.store.transact(function (d) {
          const r = d.plan.plans.filter(function (x) { return x.personId === 'p_计划甲'; })[0];
          r.status = 'active'; r.tries = 0;
          r.steps = [{ seq: 0, kind: 'step', text: 'a', status: 'done', afterSeq: undefined, need: null, fallback: '' }];
        }, 'reject-witness:plan-done');
        return [PL.candidates('计划甲').reason];
      });
      want('awaiting-after', 'plan.current：剩下的步都被前置卡住 ⇒ 如实报「等前置」，不挑一步顶上（拓展①）');
      trip('awaiting-after', function () {
        WA.store.transact(function (d) {
          const r = d.plan.plans.filter(function (x) { return x.personId === 'p_计划甲'; })[0];
          r.status = 'active'; r.tries = 0;
          // 只有一步 pending，且它的前置步 seq=0 不存在（既非 done 也不是它自己）⇒ 永不被选中。
          r.steps = [{ seq: 1, kind: 'step', text: 'b', status: 'pending', afterSeq: 0, need: null, fallback: '' }];
        }, 'reject-witness:plan-await');
        return [PL.current('计划甲').reason];
      });
      want('blocked', 'plan.current：当前步受阻 ⇒ 如实报「该决策了」（带出受阻步与原因）（拓展①）');
      trip('blocked', function () {
        PL.abandon('计划甲');
        WA.store.transact(function (d) {
          const r = d.plan.plans.filter(function (x) { return x.personId === 'p_计划甲'; })[0];
          r.status = 'blocked'; r.reason = '桥断';
          r.steps = [{ seq: 0, kind: 'step', text: 'a', status: 'blocked', reason: '桥断',
            afterSeq: undefined, need: null, fallback: '' }];
        }, 'reject-witness:plan-block');
        return [PL.current('计划甲').reason];
      });
      want('tries-exhausted', 'plan.advance：尝试次数用尽 ⇒ 停下等人决定，不无限重试（拓展①）');
      trip('tries-exhausted', function () {
        PL.setSettings({ maxTries: 1 });
        try {
          PL.abandon('计划甲');
          WA.store.transact(function (d) {
            const r = d.plan.plans.filter(function (x) { return x.personId === 'p_计划甲'; })[0];
            r.status = 'active'; r.tries = 5;
            r.steps = [{ seq: 0, kind: 'step', text: 'a', status: 'pending', afterSeq: undefined, need: null, fallback: '' }];
          }, 'reject-witness:plan-tries');
          return [PL.advance('计划甲').reason];
        } finally { PL.setSettings({ maxTries: 3 }); }
      });
      want('stale-step', 'plan.advance：交出前发现当前步已被换掉 ⇒ 不把旧步标成 running（拓展①）');
      trip('stale-step', function () {
        const keepStep = PL.current;
        try {
          PL.abandon('计划甲');
          WA.store.transact(function (d) {
            const r = d.plan.plans.filter(function (x) { return x.personId === 'p_计划甲'; })[0];
            r.status = 'active'; r.tries = 0;
            r.steps = [{ seq: 0, kind: 'step', text: 'a', status: 'pending', afterSeq: undefined, need: null, fallback: '' }];
          }, 'reject-witness:plan-stale');
          // 事务内把 seq 改掉：模拟「交出与落盘之间被改选」
          const orig = WA.store.transact;
          WA.store.transact = function (fn, why) {
            return orig.call(WA.store, function (d) {
              const r = d.plan.plans.filter(function (x) { return x.personId === 'p_计划甲'; })[0];
              if (r && r.steps[0]) r.steps[0].seq = 99;
              return fn(d);
            }, why);
          };
          try { return [PL.advance('计划甲').reason]; }
          finally { WA.store.transact = orig; }
        } finally { PL.current = keepStep; }
      });
      want('step-running', 'plan.rechoose：正在做的步没结算就改选 ⇒ 拒收（否则「做了没有」无法判定）（拓展①）');
      trip('step-running', function () {
        PL.abandon('计划甲');
        WA.store.transact(function (d) {
          const r = d.plan.plans.filter(function (x) { return x.personId === 'p_计划甲'; })[0];
          r.status = 'active'; r.tries = 0;
          r.steps = [{ seq: 0, kind: 'step', text: 'a', status: 'running', afterSeq: undefined, need: null, fallback: '' }];
        }, 'reject-witness:plan-run');
        return [PL.rechoose('计划甲', [{ text: '改走别路' }]).reason];
      });
      // ── N2（v2.220.0）：自动采用的双闸拒收（开关 + 每轮预算）──
      want('auto-adopt-off', 'plan.adopt：自动采用开关默认关 ⇒ 一律拒收，一个字节都不写（N2）');
      trip('auto-adopt-off', function () {
        PL.setSettings({ autoAdopt: false });
        PL.abandon('计划甲');
        WA.store.transact(function (d) {
          const r = d.plan.plans.filter(function (x) { return x.personId === 'p_计划甲'; })[0];
          r.status = 'blocked'; r.reason = '桥断';
          r.steps = [{ seq: 0, kind: 'step', text: 'a', status: 'blocked', reason: '桥断', afterSeq: undefined, need: null, fallback: '' }];
        }, 'reject-witness:plan-adopt-off');
        return [PL.adopt('计划甲', [{ text: '改道' }], { turn: 'w1' }).reason];
      });
      want('adopt-budget-exhausted', 'plan.adopt：同一轮内自动采用次数用尽 ⇒ 拒收（预算只在内存，不落盘）（N2）');
      trip('adopt-budget-exhausted', function () {
        PL.setSettings({ autoAdopt: true, adoptBudget: 1 });
        PL.abandon('计划甲');
        WA.store.transact(function (d) {
          const r = d.plan.plans.filter(function (x) { return x.personId === 'p_计划甲'; })[0];
          r.status = 'blocked'; r.reason = '桥断';
          r.steps = [{ seq: 0, kind: 'step', text: 'a', status: 'blocked', reason: '桥断', afterSeq: undefined, need: null, fallback: '' }];
        }, 'reject-witness:plan-adopt-budget');
        // 第一次采用吃掉唯一预算（改选回 active），第二次同轮 ⇒ 预算耗尽。
        PL.adopt('计划甲', [{ text: '改道' }], { turn: 'w2' });
        WA.store.transact(function (d) {
          const r = d.plan.plans.filter(function (x) { return x.personId === 'p_计划甲'; })[0];
          r.status = 'blocked'; r.reason = '又断';
          r.steps = [{ seq: 0, kind: 'step', text: 'a', status: 'blocked', reason: '又断', afterSeq: undefined, need: null, fallback: '' }];
        }, 'reject-witness:plan-adopt-budget2');
        return [PL.adopt('计划甲', [{ text: '再改' }], { turn: 'w2' }).reason];
      });
      PL.setSettings(keepCfg);
    }
  }

  // ══ v2.119.0（拓展计划 ②）：关系修复与破裂 ══
  //   两条码由 `tripDeep` 见证：`relation-threw` / `fondness-missing` 只在**结案成功**的
  //   返回体 `relation.reason` 里（顶层是 ok:true），不认它们等于把「关系效果算失败」判成没发生。
  {
    const MD = WA.mend;
    if (MD && typeof MD.mark === 'function') {
      const keepCfg = MD.getSettings();
      MD.setSettings({ enabled: true, maxRows: 12, minProgress: 2, maxSteps: 3 });
      want('missing-hurt', 'mend.mark：没说伤的是什么事 ⇒ 记一条「为什么受伤」都答不出的账（拓展②）');
      trip('missing-hurt', function () { return [MD.mark('修复甲', { with: '修复乙' }).reason]; });
      want('bad-pair', 'mend.mark：自己和自己 ⇒ 这不是一段关系，不记这条账（拓展②）');
      trip('bad-pair', function () {
        return [MD.mark('修复丙', { with: '修复丙', hurt: '说了重话' }).reason];
      });
      const mk = MD.mark('修复甲', { with: '修复乙', hurt: '借钱没还' });
      want('not-accepted', 'mend.step：道歉对方没接受 ⇒ 这一步不算做过（拓展②）');
      trip('not-accepted', function () { return [MD.step('修复甲', mk.id, 'apology', {}).reason]; });
      want('missing-accepter', 'mend.step：接受道歉的是谁必须写明，不给「有人说可以了」（拓展②）');
      trip('missing-accepter', function () {
        return [MD.step('修复甲', mk.id, 'apology', { accepted: true }).reason];
      });
      want('no-receipt', 'mend.step：没有真实转移回执的补偿 = 口头赔偿，不接受（拓展②）');
      trip('no-receipt', function () { return [MD.step('修复甲', mk.id, 'restitution', {}).reason]; });
      want('not-kept', 'mend.step：守约要有实际守约的证据，说了不算（拓展②）');
      trip('not-kept', function () { return [MD.step('修复甲', mk.id, 'keeping', {}).reason]; });
      want('missing-guarantor', 'mend.step：担保这件事没写谁担保 ⇒ 拒收（拓展②）');
      trip('missing-guarantor', function () { return [MD.step('修复甲', mk.id, 'guarantee', {}).reason]; });
      want('bad-guarantor', 'mend.step：担保人就是当事人之一 ⇒ 第三方才叫担保（拓展②）');
      trip('bad-guarantor', function () {
        return [MD.step('修复甲', mk.id, 'guarantee', { by: '修复乙' }).reason];
      });
      want('insufficient-progress', 'mend.close：修复动作不够格就结案「好了」⇒ 条件不足不结案（拓展②）');
      trip('insufficient-progress', function () {
        return [MD.close('修复甲', mk.id, 'fulfilled', {}).reason];
      });
      want('relation-not-authorized', 'mend.close：结案要改关系必须显式授权，不代改（拓展②）');
      trip('relation-not-authorized', function () {
        MD.step('修复甲', mk.id, 'apology', { accepted: true, acceptedBy: '修复乙' });
        MD.step('修复甲', mk.id, 'keeping', { kept: true });
        return [MD.close('修复甲', mk.id, 'fulfilled', {}).reason];
      });
      want('relation-threw', 'mend.close：关系引擎抛错 ⇒ 如实记在行上（不吞成「结案成功但没人知道关系没更）」（拓展②）');
      tripDeep('relation-threw', function () {
        const keepF = WA.fondness;
        try {
          WA.fondness = { apply: function () { throw new Error('witness'); } };
          const r = MD.close('修复甲', mk.id, 'fulfilled', { applyRelation: true });
          return r;
        } finally { WA.fondness = keepF; }
      });
      want('fondness-missing', 'mend.close：关系引擎整个缺席 ⇒ 如实报 fondness-missing，不假装改过（拓展②）');
      tripDeep('fondness-missing', function () {
        const mk2 = MD.mark('修复丁', { with: '修复戊', hurt: '失约' });
        MD.step('修复丁', mk2.id, 'apology', { accepted: true, acceptedBy: '修复戊' });
        MD.step('修复丁', mk2.id, 'keeping', { kept: true });
        const keepF = WA.fondness;
        try {
          WA.fondness = null;
          return MD.close('修复丁', mk2.id, 'fulfilled', { applyRelation: true });
        } finally { WA.fondness = keepF; }
      });
      want('already-closed', 'mend.close：已经结过的案不许再结一次（不静默改判）（拓展②）');
      trip('already-closed', function () {
        return [MD.close('修复甲', mk.id, 'failed', {}).reason];
      });
      want('too-many-tries', 'mend.step：修复尝试次数用尽 ⇒ 停下（不做无上限的「努力」）（拓展②）');
      trip('too-many-tries', function () {
        const mk3 = MD.mark('修复己', { with: '修复庚', hurt: '翻旧账' });
        MD.setSettings({ maxSteps: 1 });
        try {
          MD.step('修复己', mk3.id, 'apology', { accepted: true, acceptedBy: '修复庚' });
          MD.step('修复己', mk3.id, 'keeping', { kept: true });
          return [MD.step('修复己', mk3.id, 'restitution', { receipt: true }).reason];
        } finally { MD.setSettings({ maxSteps: 3 }); }
      });
      MD.setSettings(keepCfg);
    }
  }

  // ══ v2.119.0（拓展计划 ③）：生产、消费与供需变化 ══
  {
    const EC = WA.economy;
    if (EC && typeof EC.stock === 'function') {
      const keepCfg = EC.getSettings();
      EC.setSettings({ enabled: true, maxGoods: 16, maxOrders: 12, maxRoutes: 8, spreadPct: 30 });
      WA.store.transact(function (d) {
        d.people = d.people || {};
        d.people['p_经甲'] = { id: 'p_经甲', name: '经甲', resources: { '银元': 100000000 } };
        d.people['p_经乙'] = { id: 'p_经乙', name: '经乙', resources: { '铁': 0 } };
        d.people['p_经穷'] = { id: 'p_经穷', name: '经穷', resources: { '银元': 0 } };
      }, 'reject-witness:seed-eco');
      want('bad-qty', 'economy.stock：数量不是正整数 ⇒ 不记一笔说不清的到货（拓展③）');
      trip('bad-qty', function () { return [EC.stock('经市', '米', 1.5, { base: 10 }).reason]; });
      want('missing-base', 'economy.stock：首次登记这件货却没给基础价 ⇒ 无基础价不定价（拓展③）');
      trip('missing-base', function () { return [EC.stock('经市', '米', 5, {}).reason]; });
      EC.stock('经市', '米', 100, { base: 10 });
      want('bad-price', 'economy.price：价格非正数 ⇒ 这不是一个价（拓展③）');
      trip('bad-price', function () { return [EC.price('经市', '米', -3).reason]; });
      want('price-out-of-band', 'economy.price：报价越出定价带宽 ⇒ 拒收并带出上下界（拓展③）');
      trip('price-out-of-band', function () { return [EC.price('经市', '米', 999).reason]; });
      want('goods-full', 'economy.stock：在册货品数达上限 ⇒ 不静默丢弃（拓展③）');
      trip('goods-full', function () {
        EC.setSettings({ maxGoods: 4 });
        try {
          ['货一', '货二', '货三', '货四'].forEach(function (k) { EC.stock('经市', k, 1, { base: 5 }); });
          return [EC.stock('经市', '货五', 1, { base: 5 }).reason];
        } finally { EC.setSettings({ maxGoods: 16 }); }
      });
      want('unknown-good', 'economy.buy：这件货没登记过 ⇒ 不凭空交易（拓展③）');
      trip('unknown-good', function () {
        return [EC.buy('经市', '查无此货', 1, { by: '经甲' }).reason];
      });
      want('missing-buyer', 'economy.buy：买家不在册 ⇒ 这笔交易没有付款人（拓展③）');
      trip('missing-buyer', function () {
        return [EC.buy('经市', '米', 1, { by: '查无此人' }).reason];
      });
      want('cannot-afford', 'economy.buy：钱不够就是不够 ⇒ 不把欠款伪装成成交（拓展③）');
      trip('cannot-afford', function () {
        return [EC.buy('经市', '米', 5, { by: '经穷' }).reason];
      });
      want('short-stock', 'economy.buy：库存不够 ⇒ 拒收并带出现有量（拓展③）');
      trip('short-stock', function () {
        // 买家的钱足够（否则会先被资金闸拦下）⇒ 这一条只考库存闸。
        return [EC.buy('经市', '米', 100000, { by: '经甲' }).reason];
      });
      want('orders-full', 'economy.buy：成交流水达上限 ⇒ 拒收，不静默丢单（拓展③）');
      trip('orders-full', function () {
        EC.setSettings({ maxOrders: 4, maxGoods: 16 });
        try {
          for (let i = 0; i < 4; i++) EC.buy('经市', '米', 1, { by: '经甲' });
          return [EC.buy('经市', '米', 1, { by: '经甲' }).reason];
        } finally { EC.setSettings({ maxOrders: 12 }); }
      });
      want('missing-maker', 'economy.craft：合成者不在册 ⇒ 这些原料没有主人（拓展③）');
      trip('missing-maker', function () {
        return [EC.craft('经市', '铁器', { by: '查无此人' }).reason];
      });
      want('short-input', 'economy.craft：原料不够 ⇒ 拒收并列明缺哪几样（拓展③）');
      trip('short-input', function () { return [EC.craft('经市', '铁器', { by: '经乙' }).reason]; });
      want('missing-stamp', 'economy.tick：时段戳为空 ⇒ 这次结算没有时间依据（拓展③）');
      trip('missing-stamp', function () { return [EC.tick('').reason]; });
      want('duplicate-tick', 'economy.tick：同一时段戳重复结算 ⇒ 拒收（否则一次时段被消费两遍）（拓展③）');
      trip('duplicate-tick', function () {
        EC.tick('T-1');
        return [EC.tick('T-1').reason];
      });
      want('routes-full', 'economy.route：在册商路数达上限 ⇒ 不静默丢弃（拓展③）');
      trip('routes-full', function () {
        EC.setSettings({ maxRoutes: 2 });
        try {
          EC.route('路一', { lane: 'road', cost: 1 });
          EC.route('路二', { lane: 'road', cost: 1 });
          return [EC.route('路三', { lane: 'road', cost: 1 }).reason];
        } finally { EC.setSettings({ maxRoutes: 8 }); }
      });
      want('unknown-route', 'economy.ship：商路 id 不在册 ⇒ 不猜一条不存在的路（拓展③）');
      trip('unknown-route', function () {
        return [EC.ship('查无此路', '经市', '米', 1, {}).reason];
      });
      EC.setSettings(keepCfg);
    }
  }

  // ══ v2.119.0（拓展计划 ④）：组织制度、任职权限与权力交接 ══
  {
    const IN = WA.inst;
    if (IN && typeof IN.charter === 'function') {
      const keepCfg = IN.getSettings();
      IN.setSettings({ enabled: true, maxOrgs: 8, maxPending: 12, maxBreaches: 12 });
      want('unknown-org', 'inst.post：组织还没建档 ⇒ 无组织可设职位（拓展④）');
      trip('unknown-org', function () { return [IN.post('查无此会', '会长', {}).reason]; });
      want('orgs-full', 'inst.charter：在册组织数达上限 ⇒ 不静默丢弃（拓展④）');
      trip('orgs-full', function () {
        IN.setSettings({ maxOrgs: 2 });
        try {
          IN.charter('会一', { kind: '公司' });
          IN.charter('会二', { kind: '学校' });
          return [IN.charter('会三', { kind: '家族' }).reason];
        } finally { IN.setSettings({ maxOrgs: 8 }); }
      });
      want('empty-post', 'inst.vacate：这个职位本来就没人占 ⇒ 没有可离任的人（拓展④）');
      trip('empty-post', function () {
        IN.charter('会乙', { kind: '机关' });
        IN.post('会乙', '闲差', {});
        return [IN.vacate('会乙', '闲差', { why: 'resigned' }).reason];
      });
      want('bad-reason', 'inst.vacate：离任理由不在表里 ⇒ 不给一个编不出的理由（拓展④）');
      trip('bad-reason', function () {
        IN.post('会乙', '主事', {});
        IN.assign('会乙', '主事', '人甲', {});
        return [IN.vacate('会乙', '主事', { why: '看他不顺眼' }).reason];
      });
      want('occupied', 'inst.assign：职位已有人占着 ⇒ 换人必须显式 replace（拓展④）');
      trip('occupied', function () {
        return [IN.assign('会乙', '主事', '人乙', {}).reason];
      });
      want('missing-handover', 'inst.succession：交接没写明在途项目数与旧承诺数 ⇒ 不许默认归零（拓展④）');
      trip('missing-handover', function () {
        return [IN.succession('会乙', '人甲', '人乙', {}).reason];
      });
      want('no-authority', 'inst.propose：这项决策需要的权限没人持有 ⇒ 不许挂起（挂起等于永远办不了）（拓展④）');
      trip('no-authority', function () {
        return [IN.propose('会乙', '拨一笔款', { by: '人甲', needs: 'grant' }).reason];
      });
      want('unknown-decision', 'inst.decide：决策 id 不在册 ⇒ 不猜一项没提过的事（拓展④）');
      trip('unknown-decision', function () {
        return [IN.decide('会乙', '查无此案', 'approved', { by: '人甲' }).reason];
      });
      want('missing-penalty', 'inst.breach：违约却没写罚则 ⇒ 本模块不自行判罚（拓展④）');
      trip('missing-penalty', function () {
        return [IN.breach('会乙', '人甲', '私自调货', {}).reason];
      });
      want('breaches-full', 'inst.breach：违约记录达上限 ⇒ 不静默丢弃（拓展④）');
      trip('breaches-full', function () {
        IN.setSettings({ maxBreaches: 4 });
        try {
          for (let i = 0; i < 4; i++) IN.breach('会乙', '人甲', '违约' + i, { penalty: '罚' });
          return [IN.breach('会乙', '人甲', '再违约', { penalty: '罚' }).reason];
        } finally { IN.setSettings({ maxBreaches: 12 }); }
      });
      want('missing-evidence', 'inst.settle：结案没有依据 ⇒ 不许无据结案（拓展④）');
      trip('missing-evidence', function () { return [IN.settle('会乙', 'br-x', {}).reason]; });
      want('unknown-breach', 'inst.settle：违约记录 id 不在册 ⇒ 不猜一条没登记的账（拓展④）');
      trip('unknown-breach', function () {
        return [IN.settle('会乙', 'br-nope', { evidence: '有据' }).reason];
      });
      // 造出一条真违约 → 先结案一次 → 再结第二次走 already-settled
      const br = IN.breach('会丙', '人丙', '挪用', { penalty: '退赔' });
      IN.charter('会丙', { kind: '家族' });
      const br2 = IN.breach('会丙', '人丙', '挪用', { penalty: '退赔' });
      IN.assign('会丙', '家老', '人丁', {});
      IN.settle('会丙', br2.id, { evidence: '退还清单' });
      want('already-settled', 'inst.settle：同一笔违约不许结两次（不静默改判）（拓展④）');
      trip('already-settled', function () {
        return [IN.settle('会丙', br2.id, { evidence: '又一份清单' }).reason];
      });
      // 待批决策 → 批准一次 → 第二次走 already-decided
      IN.charter('会丁', { kind: '公司' });
      IN.post('会丁', '总管', { perms: ['approve'] });
      IN.assign('会丁', '总管', '人戊', {});
      const pr = IN.propose('会丁', '开新铺', { by: '人戊', needs: 'approve' });
      IN.decide('会丁', pr.id, 'approved', { by: '人戊' });
      want('already-decided', 'inst.decide：同一项决策不许批两次（已决的案不能再决）（拓展④）');
      trip('already-decided', function () {
        return [IN.decide('会丁', pr.id, 'rejected', { by: '人戊' }).reason];
      });
      IN.setSettings(keepCfg);
    }
  }

  // ── engines/probe.js（v2.119.0 拓展⑤：调查卷宗）──
  //   这一面的纪律：支持与反驳**各自留行、不取平均**；证据不足时定「未决」而非宣布真相。
  //   故下列码里凡是「拦在半路」的（方向缺失 / 假说指错 / 本钱不够 / 卷宗表满），
  //   全部用产品真 API 跑出来，并顺手验证「被拒之后卷宗没被写脏」。
  {
    const PB = WA.probe;
    if (PB && typeof PB.open === 'function') {
      const keepCfg = PB.getSettings();
      PB.setSettings({ enabled: true, maxCases: 2, maxEvidence: 4, minSupport: 2 });
      WA.store.transact(function (d) { d.probe = { cases: [] }; }, 'reject-witness:probe-reset');

      // ① 立案的两道「这不是调查」闸：只有一个可能性 / 两条候选其实是同一个人。
      want('too-few-hypotheses', 'probe.open：单一假说（或空表）不是调查，是通知（拓展⑤）');
      trip('too-few-hypotheses', function () {
        return [PB.open('仓房失窃', ['老王']).reason, PB.open('仓房失窃', []).reason];
      });
      want('duplicate-hypothesis', 'probe.open：两条候选指向同一 id ⇒ 不把同一个人记两遍（拓展⑤）');
      trip('duplicate-hypothesis', function () {
        return [PB.open('仓房失窃', [{ id: 'h0', text: '老王' }, { id: 'h0', text: '老王' }]).reason];
      });

      // ② 容量闸：卷宗表满 ⇒ 先了结旧案，不静默挤掉。
      WA.store.transact(function (d) {
        d.probe = { cases: [
          { id: 'case_a', question: '甲案', status: 'open', hypotheses: [], evidence: [], wrongs: [] },
          { id: 'case_b', question: '乙案', status: 'open', hypotheses: [], evidence: [], wrongs: [] }] };
      }, 'reject-witness:probe-fill');
      want('cases-full', 'probe.open：卷宗表已满 ⇒ 不静默丢弃旧案（先结案再立案）（拓展⑤）');
      trip('cases-full', function () { return [PB.open('丙案', ['甲说', '乙说']).reason]; });

      // ③ 立一张真卷宗，后续举证 / 对质 / 误指都落在它上面。
      WA.store.transact(function (d) { d.probe = { cases: [] }; }, 'reject-witness:probe-reset2');
      const cid = PB.open('仓房失窃', [{ id: 'h0', text: '老王' }, { id: 'h1', text: '小李' }]).id;

      want('unknown-case', 'probe：案子不存在 ⇒ 不凭一个 id 猜出一张卷宗（举证/对质/误指同一道闸）（拓展⑤）');
      trip('unknown-case', function () {
        return [PB.addEvidence('case_nope', '听说', { level: 'report', dir: 'support', about: 'h0' }).reason,
          PB.confront('case_nope', '老王', { about: 'h0' }).reason,
          PB.wrong('case_nope', '老王', { why: '查错人了' }).reason];
      });
      want('missing-direction', 'probe.addEvidence：不说支持还是反驳的线索不进卷宗（拓展⑤）');
      trip('missing-direction', function () {
        return [PB.addEvidence(cid, '不明方向的线索', { level: 'report', about: 'h0' }).reason];
      });
      want('evidence-full', 'probe.addEvidence：本案证据已达上限 ⇒ 不静默丢弃（先定案或另立一案）（拓展⑤）');
      trip('evidence-full', function () {
        for (let i = 0; i < 4; i++) PB.addEvidence(cid, '线索' + i, { level: 'report', dir: 'support', about: 'h0' });
        return [PB.addEvidence(cid, '第五条', { level: 'report', dir: 'support', about: 'h0' }).reason];
      });
      want('unknown-hypothesis', 'probe：线索指的假说不在这张卷宗里 ⇒ 不新建一条假说兜住（拓展⑤）');
      trip('unknown-hypothesis', function () {
        return [PB.addEvidence(cid, '指错了假说', { level: 'report', dir: 'support', about: 'h9' }).reason,
          PB.confront(cid, '老王', { about: 'h9' }).reason];
      });
      want('insufficient-support', 'probe.confront：手上证据不够 minSupport 就别去对质（拓展⑤）');
      trip('insufficient-support', function () {
        return [PB.confront(cid, '小李', { about: 'h1' }).reason];
      });
      // 对质要把结论记进情报库：情报面缺席 ⇒ intel-missing；情报面抛错 ⇒ intel-threw。
      // 两者都是「不能因为下游不行就把这次对质当成没发生」，故都要留行。
      //   注意取码路径：对质**本身是成功的**（卷宗照常留行），intel 的归因挂在返回体的
      //   belief.reason 上——这正是「不能因为下游不行就把这次对质当成没发生」的形状，
      //   故这里断言的是嵌套归因，而不是顶层 reason。
      want('intel-missing', 'probe.confront：情报面（WA.intel）缺席 ⇒ 如实记 intel-missing，不假装记得（拓展⑤）');
      trip('intel-missing', function () {
        const keep = WA.intel;
        try { WA.intel = null; } catch (e) { return []; }
        let r;
        try { const o = PB.confront(cid, '小李', { about: 'h0' }); r = [o && o.belief && o.belief.reason]; }
        finally { WA.intel = keep; }
        return r;
      });
      want('intel-threw', 'probe.confront：情报面抛错不吞掉 ⇒ 记为 intel-threw（拓展⑤）');
      trip('intel-threw', function () {
        const keep = WA.intel;
        try { WA.intel = { believe: function () { throw new Error('intel down'); } }; } catch (e) { return []; }
        let r;
        try { const o = PB.confront(cid, '小李', { about: 'h0' }); r = [o && o.belief && o.belief.reason]; }
        finally { WA.intel = keep; }
        return r;
      });
      // 误指留痕同样受容量闸约束（「查错人」这一结论本身不撤销案卷）。
      want('wrongs-full', 'probe.wrong：误指留痕达上限 ⇒ 不静默丢弃（查错人也要留下痕迹）（拓展⑤）');
      trip('wrongs-full', function () {
        PB.wrong(cid, '老王', { why: '门锁其实是他弟开的' });
        PB.wrong(cid, '小李', { why: '当晚他在别处' });
        return [PB.wrong(cid, '老张', { why: '第三个错人' }).reason];
      });

      WA.store.transact(function (d) { d.probe = { cases: [] }; }, 'reject-witness:probe-clear');
      PB.setSettings(keepCfg);
    }
  }
  // ── engines/session.js（v2.119.0 拓展⑥：多座位场次）──
  //   这一面的纪律：**座位由凭证认，不由自称认**；历史窗口挤出后不许假装没漏。
  //   故下列码分三组：入座闸（票 / 容量 / 角色占用）、续传闸（序号 / 领先 / 重同步）、
  //   在座闸（不存在的座 / 已卸的座）。
  {
    const SE = WA.session;
    if (SE && typeof SE.host === 'function') {
      const keepCfg = SE.getSettings();
      SE.setSettings({ enabled: true, maxSeats: 2, maxLog: 16, windowMs: 3600000 });
      WA.store.transact(function (d) { d.session = { seats: [], log: [], seq: 0, rev: 0, host: '' }; },
        'reject-witness:session-reset');

      want('missing-token', 'session：入座必须持票 ⇒ 没票连座位都排不上（主持与加入同一道闸）（拓展⑥）');
      trip('missing-token', function () {
        return [SE.host('主持人', { role: 'GM' }).reason, SE.join('阿明', { role: '侦探' }).reason];
      });

      SE.host('主持人', { role: 'GM', token: 'tok-A' });
      want('role-taken', 'session.join：这个角色已有人在座 ⇒ 不悄悄顶掉他（要顶得显式 takeover）（拓展⑥）');
      trip('role-taken', function () {
        return [SE.join('阿丁', { role: 'GM', token: 'tok-R', perms: ['post'] }).reason];
      });
      want('seats-full', 'session：座位已满 ⇒ 不挤掉先到的人（先有人卸座再进）（拓展⑥）');
      trip('seats-full', function () {
        SE.join('阿明', { role: '侦探', token: 'tok-M', perms: ['post'] });
        return [SE.join('阿强', { role: '助手', token: 'tok-Q', perms: ['post'] }).reason];
      });

      want('bad-perms', 'session.join：申请的权限不在具名表里 ⇒ 不给他一个编不出的权限（拓展⑥）');
      trip('bad-perms', function () {
        return [SE.join('阿丁', { role: '打杂', token: 'tok-P', perms: ['post', 'godmode'] }).reason];
      });
      want('bad-token', 'session：票不对（指纹不符）⇒ 不认这张票（验票/发言/续传/卸座同一道闸）（拓展⑥）');
      trip('bad-token', function () {
        return [SE.auth('阿明', 'wrong').reason, SE.post('阿明', 'wrong', 'x').reason,
          SE.since('阿明', 'wrong', 0).reason, SE.leave('阿明', 'wrong').reason];
      });

      want('unknown-seat', 'session：座上没有这个人 ⇒ 不凭一个名字凭空发他一条言（验票/发言/续传/卸座同一道闸）（拓展⑥）');
      trip('unknown-seat', function () {
        return [SE.auth('陌生人', 'tok-Z').reason, SE.post('陌生人', 'tok-Z', '我是谁').reason,
          SE.since('陌生人', 'tok-Z', 0).reason, SE.leave('陌生人', 'tok-Z').reason];
      });
      want('out-of-order', 'session.post：楼号跳了 ⇒ 顺序是世界的一部分，不按你说的号补（拓展⑥）');
      trip('out-of-order', function () {
        return [SE.post('阿明', 'tok-M', '跳号', { seq: 99 }).reason];
      });
      want('bad-seq', 'session.since：交上来的序号不是个数 ⇒ 不猜你要哪一段（拓展⑥）');
      trip('bad-seq', function () {
        return [SE.since('阿明', 'tok-M', 'x').reason, SE.since('阿明', 'tok-M', NaN).reason];
      });
      want('ahead-of-head', 'session.since：认的序号比服务端还多 ⇒ 这份客户端不是这条线上来的（拓展⑥）');
      trip('ahead-of-head', function () {
        return [SE.since('阿明', 'tok-M', 99).reason];
      });
      want('need-resync', 'session.since：要的那段已挤出历史窗口 ⇒ 不假装没漏，先重同步（拓展⑥）');
      trip('need-resync', function () {
        for (let i = 0; i < 20; i++) SE.post('阿明', 'tok-M', 'm' + i);
        return [SE.since('阿明', 'tok-M', 0).reason];
      });
      want('revoked', 'session：座已卸但票还在手里 ⇒ 不再认这份票（不删历史，只是不再当他在座）（拓展⑥）');
      trip('revoked', function () {
        SE.leave('阿明', 'tok-M');
        return [SE.auth('阿明', 'tok-M').reason, SE.post('阿明', 'tok-M', '还在说').reason,
          SE.since('阿明', 'tok-M', 0).reason];
      });

      WA.store.transact(function (d) { d.session = { seats: [], log: [], seq: 0, rev: 0, host: '' }; },
        'reject-witness:session-clear');
      SE.setSettings(keepCfg);
    }
  }
  // ── engines/rehearsal.js（v2.117.0 B7：限定步数的试演）──
  //   这一面的纪律：**没跑成的东西不进预览**（「试演过了」不能是一句无法反驳的话）。
  //   故 run/preview/apply 三条路上的拒收都留见证，且都取出自己的码。
  {
    const RH = WA.rehearsal;
    if (RH && typeof RH.run === 'function') {
      const keepCfg = RH.getSettings();
      RH.setSettings({ enabled: true, maxSteps: 4, keepPreviews: 6, stepMs: 60000, policy: 'limited' });
      WA.store.transact(function (d) { d.rehearsal = { previews: [] }; }, 'reject-witness:rehearsal-reset');

      want('no-steps', 'rehearsal：一步都没给 ⇒ 没有什么可试演的（空步表不是「安全通过」）（B7）');
      trip('no-steps', function () {
        return [RH.run([], { now: 1000 }).reason, RH.preview([], { now: 1000 }).reason];
      });
      want('missing-preview', 'rehearsal.checkPreview：预览不存在 ⇒ 不凭一个 id 认下一份没登记过的结论（B7）');
      trip('missing-preview', function () {
        return [RH.checkPreview('rv_nope').reason,
          RH.apply('rv_nope', { steps: [{ kind: 'wait', who: '甲' }], now: 1000 }).reason];
      });
      want('missing-who', 'rehearsal.run：动作没写谁做的 ⇒ 不替任何人代办（拒绝并留痕在 trace 里）（B7）');
      tripDeep('missing-who', function () {
        return [RH.run([{ kind: 'wait' }], { now: 1000 })];
      });
      want('all-steps-refused', 'rehearsal.preview：一步都没跑成 ⇒ 不登记预览（读的人会以为它被验证过）（B7）');
      trip('all-steps-refused', function () {
        return [RH.preview([{ kind: 'wait' }], { now: 1000 }).reason];
      });
      want('exec-absent', 'rehearsal.run：执行面缺席 ⇒ 试演不做假装（没有执行面就没有「在快照上跑」）（B7）');
      trip('exec-absent', function () {
        const keep = WA.exec;
        try { WA.exec = null; } catch (e) { return []; }
        let r;
        try { r = [RH.run([{ kind: 'wait', who: '甲' }], { now: 1000 }).reason]; }
        finally { WA.exec = keep; }
        return r;
      });
      want('sandbox-failed', 'rehearsal.run：隔离快照建不起来 ⇒ 不拿真世界试演（宁可拒收）（B7）');
      trip('sandbox-failed', function () {
        const keep = WA.exec;
        try { WA.exec = { withContext: function (c, fn) { return fn(); }, cloneState: function () { return null; } }; }
        catch (e) { return []; }
        let r;
        try { r = [RH.run([{ kind: 'wait', who: '甲' }], { now: 1000 }).reason]; }
        finally { WA.exec = keep; }
        return r;
      });
      want('stale-preview', 'rehearsal.apply：世界已不是预览时的那一份 ⇒ 拒收且零变化（旧预览不得覆盖新进度）（B7）');
      trip('stale-preview', function () {
        const pv = RH.preview([{ kind: 'wait', who: '甲' }], { now: 1000 });
        WA.store.transact(function (d) { d.__waStaleProbe = (d.__waStaleProbe || 0) + 1; }, 'reject-witness:stale');
        const r = [RH.checkPreview(pv.previewId).reason,
          RH.apply(pv.previewId, { steps: [{ kind: 'wait', who: '甲' }], now: 1000 }).reason];
        WA.store.transact(function (d) { delete d.__waStaleProbe; }, 'reject-witness:stale-restore');
        return r;
      });

      WA.store.transact(function (d) { d.rehearsal = { previews: [] }; }, 'reject-witness:rehearsal-clear');
      RH.setSettings(keepCfg);
    }
  }
  // ── engines/stage.js（v2.119.0 拓展⑦：玩法包与阶段迁移）──
  //   这一面的纪律：**玩法不能凭空发明**（指标得是包声明的）、**成就不可回卷**、
  //   **换阶段不是一句宣告**（迁移清单要逐项生效）。故下面按 采纳 → 记进度 → 声明 → 换阶段
  //   四段路各取自己的码，并在同一份真状态上串起来跑。
  {
    const SG = WA.stage;
    if (SG && typeof SG.adopt === 'function') {
      const keepCfg = SG.getSettings();
      SG.setSettings({ enabled: true, maxMetrics: 4, maxTransitions: 2 });
      WA.store.transact(function (d) { d.stage = { pack: '', stage: '', metrics: {}, transitions: [] }; },
        'reject-witness:stage-reset');

      want('unknown-pack', 'stage.adopt：包名不在具名表里 ⇒ 玩法不能凭空发明（拓展⑦）');
      trip('unknown-pack', function () { return [SG.adopt('赛博朋克').reason]; });
      want('already-adopted', 'stage.adopt：已经采纳了一套玩法 ⇒ 换玩法必须显式 replace（拓展⑦）');
      trip('already-adopted', function () {
        SG.adopt('悬疑');
        return [SG.adopt('冒险').reason];
      });
      want('no-pack', 'stage：还没采纳任何玩法包 ⇒ 不凭空给一个指标记进度（记进度/声明迁移同一道闸）（拓展⑦）');
      trip('no-pack', function () {
        WA.store.transact(function (d) { d.stage = { pack: '', stage: '', metrics: {}, transitions: [] }; }, 'reject-witness:stage-nopack');
        return [SG.mark('里程', 1).reason, SG.plan({ to: '深入', metric: '里程', need: 3, changes: ['x'] }).reason];
      });

      SG.adopt('冒险', { replace: true });
      want('unknown-metric', 'stage：这个指标不是本包声明的 ⇒ 不发明一个新成就（记进度/声明迁移同一道闸）（拓展⑦）');
      trip('unknown-metric', function () {
        return [SG.mark('体重', 1).reason,
          SG.plan({ to: '深入', metric: '体重', need: 3, changes: ['x'] }).reason];
      });
      want('not-advancing', 'stage.mark：增量为零或负数 ⇒ 成就不是可以往回拧的旋钮（拓展⑦）');
      trip('not-advancing', function () {
        return [SG.mark('里程', -1).reason, SG.mark('里程', 0).reason];
      });
      want('metrics-full', 'stage.mark：指标槽已满 ⇒ 不静默挤掉别人的格子（先自己清点）（拓展⑦）');
      trip('metrics-full', function () {
        WA.store.transact(function (d) {
          d.stage = { pack: '冒险', stage: '启程', metrics: { 名望: 1, 积蓄: 1, 流水: 1, 人手: 1 }, transitions: [] };
        }, 'reject-witness:stage-fill');
        return [SG.mark('里程', 1).reason];
      });

      WA.store.transact(function (d) { d.stage = { pack: '冒险', stage: '启程', metrics: {}, transitions: [] }; },
        'reject-witness:stage-clear');
      want('missing-trigger', 'stage.plan：没写触发条件（指标 + 门槛）⇒ 没触发条件的迁移不是迁移（拓展⑦）');
      trip('missing-trigger', function () { return [SG.plan({ to: '深入' }).reason]; });
      want('missing-changes', 'stage.plan：没写迁移清单 ⇒ 不换一个没人知道要改什么的阶段（拓展⑦）');
      trip('missing-changes', function () { return [SG.plan({ to: '深入', metric: '里程', need: 3 }).reason]; });
      want('transitions-full', 'stage.plan：待换阶段清单已满 ⇒ 不静默丢弃旧迁移（先了结）（拓展⑦）');
      trip('transitions-full', function () {
        SG.plan({ to: '深入', metric: '里程', need: 3, changes: ['场景种子'] });
        SG.plan({ to: '归返', metric: '声望', need: 3, changes: ['场景种子'] });
        return [SG.plan({ to: '归返', metric: '里程', need: 3, changes: ['x'] }).reason];
      });
      want('unknown-transition', 'stage.transit：这条迁移不存在 ⇒ 不凭一个 id 换阶段（拓展⑦）');
      trip('unknown-transition', function () { return [SG.transit('tr_nope', {}).reason]; });

      WA.store.transact(function (d) { d.stage = { pack: '冒险', stage: '启程', metrics: {}, transitions: [] }; },
        'reject-witness:stage-clear2');
      const p1 = SG.plan({ to: '深入', metric: '里程', need: 3, changes: ['场景种子', '信息边界'] });
      want('threshold-unmet', 'stage.transit：门槛未达 ⇒ 带出还差多少，不硬换阶段（拓展⑦）');
      trip('threshold-unmet', function () {
        SG.mark('里程', 2);
        return [SG.transit(p1.id, { applied: ['场景种子', '信息边界'] }).reason];
      });
      want('change-not-applied', 'stage.transit：迁移清单没逐项生效 ⇒ 换阶段不是一句宣告（拓展⑦）');
      trip('change-not-applied', function () {
        SG.mark('里程', 1);
        return [SG.transit(p1.id, { applied: ['场景种子'] }).reason];
      });
      want('already-transited', 'stage.transit：同一条迁移不许换两次（阶段只能往前走一格）（拓展⑦）');
      trip('already-transited', function () {
        SG.transit(p1.id, { applied: ['场景种子', '信息边界'] });
        return [SG.transit(p1.id, { applied: ['场景种子', '信息边界'] }).reason];
      });

      WA.store.transact(function (d) { d.stage = { pack: '', stage: '', metrics: {}, transitions: [] }; },
        'reject-witness:stage-restore');
      SG.setSettings(keepCfg);
    }
  }
  // ── engines/liaison.js（v2.117.0 B8：手机侧操作 → 世界侧约定）──
  //   这一面的纪律：**登记 ≠ 送达**，五个阶段逐个表达；到期 ≠ 故意失约（好感不降）；
  //   界面动作不无条件造成关系变化。下列码按 收件 → 约定 → 推进 → 结算 → 关系 五段路取。
  {
    const LI = WA.liaison;
    if (LI && typeof LI.receive === 'function') {
      const keepCfg = LI.getSettings();
      const keepAct = WA.act.getSettings();
      const keepBrd = WA.phoneBridge.getSettings();
      WA.act.setSettings({ enabled: true, maxActs: 64 });
      WA.phoneBridge.setSettings({ enabled: true, linkCausal: true });
      LI.setSettings({ enabled: true, affectsRelation: false, maxDue: 4 });
      WA.store.transact(function (d) {
        d.people = {
          'p_甲': { id: 'p_甲', name: '甲', resources: {}, knowledge: { intel: [] },
            life: { goals: [{ id: 'g1', text: '去见乙', obstacle: '', status: 'active' }] }, schedule: [] },
          'p_乙': { id: 'p_乙', name: '乙', resources: {}, knowledge: { intel: [] },
            life: { goals: [] }, schedule: [] }
        };
        d.world = d.world && typeof d.world === 'object' ? d.world : {};
        d.world.journeys = [];
        d.acts = { rows: [], res: [] };
        d.liaison = { inbox: [], deals: [], evidence: [] };
        d.fondness = { rows: [] };
      }, 'reject-witness:liaison-reset');

      want('missing-from', 'liaison.receive：这笔操作没写谁发的 ⇒ 世界侧不认下来（拓展⑧）');
      trip('missing-from', function () {
        return [LI.receive({ opId: 'lx_nf', act: 'message', to: '乙' }).reason];
      });
      want('unknown-participant', 'liaison.receive：世界不认得这个名字 ⇒ 不放进闭环（谁的手机不代表世界的谁）（拓展⑧）');
      trip('unknown-participant', function () {
        return [LI.receive({ opId: 'lx_up', act: 'message', from: '甲', to: '陌生人' }).reason];
      });
      want('bridge-absent', 'liaison.receive：桥缺席 ⇒ 这笔只算「本侧暂存待确认」，不假装对方已收到（拓展⑧）');
      tripDeep('bridge-absent', function () {
        //   注意：桥「关闭」给出的是 disabled，absent 的真形态是**桥面整个不在**。
        const keep = WA.phoneBridge;
        try { WA.phoneBridge = null; } catch (e) { return []; }
        let r;
        try { r = [LI.receive({ opId: 'lx_ba', act: 'message', from: '甲', to: '乙' })]; }
        finally { WA.phoneBridge = keep; }
        return r;
      });
      want('bridge-threw', 'liaison.receive：桥登记时抛错 ⇒ 同样只降级为待确认，并如实报因（拓展⑧）');
      tripDeep('bridge-threw', function () {
        const keep = WA.phoneBridge;
        try { WA.phoneBridge = { noteAction: function () { throw new Error('bridge down'); } }; } catch (e) { return []; }
        let r;
        try { r = [LI.receive({ opId: 'lx_bt', act: 'message', from: '甲', to: '乙' })]; }
        finally { WA.phoneBridge = keep; }
        return r;
      });
      want('missing-with', 'liaison.createDeal：没写约定对象 ⇒ 不建一份不知道跟谁的约定（拓展⑧）');
      trip('missing-with', function () {
        return [LI.receive({ opId: 'lx_mw', act: 'message', from: '甲', dueAt: 1000 }).reason];
      });
      want('missing-owner', 'liaison.createDeal：约定算不出发起方（世界不认这个人）⇒ 不凭空造人也不凭空建目标（拓展⑧）');
      trip('missing-owner', function () {
        //   构造跨版本存档 / 外部写入的真实形态：台账里有一笔带期限、桥侧尚未登记、尚无约定任务的行，
        //   而它的发起方（from 空 ⇒ 落到对方身上）世界不认得。
        //   桥恢复后 retry 补建约定 ⇒ 拒收。这里同时钉住 v2.119.0 修的那一处：
        //   原先 retry 把 createDeal 的失败**丢在地上**（调用方读到 ok:true sent:true，
        //   而世界侧约定根本没形成）；现在它与 receive 同一条纪律：如实分列。
        WA.store.transact(function (d) {
          d.acts.rows = [];
          d.liaison.inbox = [{ id: 'lx_owner', opId: 'lx_owner', act: 'message', from: '', to: '查无此人',
            stage: 'submitted', stageLabel: '已提交到桥', bridged: false, bridgeReason: 'bridge-absent',
            dealId: '', reason: '', at: 1, seq: 1, updatedAt: 1, dueAt: 1000 }];
        }, 'reject-witness:liaison-inbox');
        return [LI.retry('lx_owner').reason];
      });
      want('deals-full', 'liaison.createDeal：约定表已满 ⇒ 不静默丢弃旧约定（先了结）（拓展⑧）');
      trip('deals-full', function () {
        WA.store.transact(function (d) {
          const rows = [];
          for (let i = 0; i < 24; i++) rows.push({ id: 'dl_f' + i, inboxId: '', opId: '', partA: '甲', partB: '乙',
            status: 'pending', dueAt: 1000, actId: '', note: '', fulfilment: '', at: 1, updatedAt: 1 });
          d.liaison.deals = rows;
          d.acts.rows = [];
        }, 'reject-witness:liaison-fill');
        return [LI.receive({ opId: 'lx_df', act: 'message', from: '甲', to: '乙', dueAt: 1000 }).reason];
      });

      WA.store.transact(function (d) { d.liaison = { inbox: [], deals: [], evidence: [] }; d.acts.rows = []; },
        'reject-witness:liaison-reset2');
      // 一条真约定：用于推进 / 结算 / 关系三段路。
      function mkDeal(opId) {
        const r = LI.receive({ opId: opId, act: 'message', from: '甲', to: '乙', dueAt: 1000 });
        return r;
      }
      want('settle-not-here', 'liaison.advance：终档不许从推进面走 ⇒ 结算只有一个出口（拓展⑧）');
      trip('settle-not-here', function () { return [LI.advance('op_x', 'settled', '想直接收尾').reason]; });
      want('stage-skip', 'liaison.advance：阶段只许逐档前言 ⇒ 不许从「已提交」跳到「对方已知晓」（拓展⑧）');
      trip('stage-skip', function () {
        mkDeal('op_skip');
        return [LI.advance('op_skip', 'known', '我猜他知道了').reason];
      });
      want('missing-deal', 'liaison.settleDeal：约定不存在（或 id 为空）⇒ 不凭一个 id 结算一笔没发生的约定（拓展⑧）');
      trip('missing-deal', function () {
        return [LI.settleDeal('', 5000).reason, LI.settleDeal('dl_nope', 5000).reason];
      });
      want('relation-off', 'liaison.settleDeal：关系后果默认关 ⇒ 界面动作不无条件造成关系变化（B8 原文点名）');
      tripDeep('relation-off', function () {
        const r = mkDeal('op_roff');
        WA.store.transact(function (d) { d.acts.rows[d.acts.rows.length - 1].status = 'done'; }, 'reject-witness:done1');
        return [LI.settleDeal(r.dealId, 5000)];
      });
      want('relation-absent', 'liaison.applyRelation：关系面缺席 ⇒ 如实回报，不假装给过一步（拓展⑧）');
      tripDeep('relation-absent', function () {
        const r = mkDeal('op_rabs');
        WA.store.transact(function (d) { d.acts.rows[d.acts.rows.length - 1].status = 'done'; }, 'reject-witness:done2');
        LI.setSettings({ affectsRelation: true });
        const keep = WA.fondness;
        try { WA.fondness = null; } catch (e) { return []; }
        let o;
        try { o = [LI.settleDeal(r.dealId, 5000)]; }
        finally { WA.fondness = keep; LI.setSettings({ affectsRelation: false }); }
        return o;
      });
      want('relation-threw', 'liaison.applyRelation：关系面抛错 ⇒ 不吞掉，如实记为 relation-threw（拓展⑧）');
      tripDeep('relation-threw', function () {
        const r = mkDeal('op_rthr');
        WA.store.transact(function (d) { d.acts.rows[d.acts.rows.length - 1].status = 'done'; }, 'reject-witness:done3');
        LI.setSettings({ affectsRelation: true });
        const keep = WA.fondness;
        try { WA.fondness = { apply: function () { throw new Error('fondness down'); } }; } catch (e) { return []; }
        let o;
        try { o = [LI.settleDeal(r.dealId, 5000)]; }
        finally { WA.fondness = keep; LI.setSettings({ affectsRelation: false }); }
        return o;
      });
      want('no-negative-step', 'liaison.applyRelation：失约只记认知与证据，好感不降（不降准则，不擅自代填负向）（拓展⑧）');
      tripDeep('no-negative-step', function () {
        const r = mkDeal('op_nneg');
        LI.setSettings({ affectsRelation: true });
        let o;
        try { o = [LI.settleDeal(r.dealId, 5000)]; }
        finally { LI.setSettings({ affectsRelation: false }); }
        return o;
      });

      WA.store.transact(function (d) { d.liaison = { inbox: [], deals: [], evidence: [] }; d.acts.rows = []; },
        'reject-witness:liaison-clear');
      LI.setSettings(keepCfg);
      WA.phoneBridge.setSettings(keepBrd);
      WA.act.setSettings(keepAct);
    }
  }
  // ── engines/coop.js（v2.118.0 B9：协作裁决面）──
  //   这一面的纪律：**确认前不标完成**；权威与提交不同人；世界改过就是改过（不做尽力应用）；
  //   任一条路径应用不到 ⇒ 整份拒收（不做部分成功）。下列码按 提议 → 裁决 → 回执 三段路取。
  {
    const CP = WA.coop;
    if (CP && typeof CP.propose === 'function') {
      const keepCfg = CP.getSettings();
      const keepCollab = WA.collab;
      CP.setSettings({ enabled: true, horizon: 0, allowSelfApprove: false, maxTries: 3, maxView: 60 });
      function seed() {
        WA.store.transact(function (d) {
          d.people = { 'p_甲': { id: 'p_甲', name: '甲' }, 'p_乙': { id: 'p_乙', name: '乙' }, 'p_丙': { id: 'p_丙', name: '丙' } };
          d.world = d.world && typeof d.world === 'object' ? d.world : {};
          d.world.places = [{ id: 'pl_A', name: '甲地' }];
          d.coop = { proposals: [], archive: [], seq: 0 };
          d.collab = { seq: 0, sessions: [], claims: {}, queue: [], conflicts: [] };
        }, 'reject-witness:coop-reset');
      }
      seed();
      if (WA.collab && typeof WA.collab.setSettings === 'function') {
        WA.collab.setSettings({ enabled: true, maxSessions: 8, maxQueue: 16, maxConflicts: 8, maxActor: 60 });
      }
      const GOPS = [{ path: 'world.places', value: [{ id: 'pl_B', name: '乙地' }] }];
      function mk(o) {
        return CP.propose(Object.assign({ opId: 'op_x', by: '甲', baseRev: CP.stamp(), ops: GOPS }, o || {}));
      }

      want('missing-actor', 'coop：没写操作者 ⇒ 不认这份提议（谁提的必须是个世界里存在的人）（拓展⑨）');
      trip('missing-actor', function () {
        return [CP.propose({ opId: 'na', baseRev: CP.stamp(), ops: GOPS }).reason,
          CP.confirm('cp_a', {}).reason, CP.reject('cp_a', { reason: 'x' }).reason, CP.retry('cp_a', {}).reason];
      });
      want('unknown-actor', 'coop.propose：提议涉及的角色世界不认得 ⇒ 不凭空建人（拓展⑨）');
      trip('unknown-actor', function () {
        return [mk({ opId: 'ua', actor: '查无此人' }).reason];
      });
      want('too-many-ops', 'coop.propose：一次改太多条（超上限）⇒ 不许一次动整个世界（拓展⑨）');
      trip('too-many-ops', function () {
        const ops = [];
        for (let i = 0; i < 25; i++) ops.push({ path: 'world.places', value: [] });
        return [mk({ opId: 'tmo', ops: ops }).reason];
      });
      want('proposals-full', 'coop.propose：待裁队列已满 ⇒ 不静默丢弃旧提议（先裁完）（拓展⑨）');
      trip('proposals-full', function () {
        WA.store.transact(function (d) {
          const rows = [];
          for (let i = 0; i < 24; i++) rows.push({ id: 'cp_f' + i, opId: 'o' + i, by: '甲', actor: '',
            baseRev: { rev: 0, keys: 0, chars: 0 }, ops: GOPS.slice(), load: 1, status: 'pending',
            statusLabel: '', note: '', tries: 0, receiptId: '', reason: '', at: 1, decidedAt: 0, decidedBy: '', updatedAt: 1 });
          d.coop = { proposals: rows, archive: [], seq: 0 };
        }, 'reject-witness:coop-fill');
        return [mk({ opId: 'pf' }).reason];
      });

      seed();
      want('bad-proposal', 'coop：提议 id 是空的 ⇒ 不凭一个空 id 裁决（确认/拒绝/重试同一道闸）（拓展⑨）');
      trip('bad-proposal', function () {
        return [CP.confirm('', { by: '乙' }).reason, CP.reject('', { by: '乙', reason: 'x' }).reason,
          CP.retry('', { by: '甲' }).reason];
      });
      want('no-proposal', 'coop：这份提议不存在（也没在归档里）⇒ 不凭一个 id 编出一次裁决（确认/拒绝/重试同一道闸）（拓展⑨）');
      trip('no-proposal', function () {
        return [CP.confirm('cp_nope', { by: '乙' }).reason, CP.reject('cp_nope', { by: '乙', reason: 'x' }).reason,
          CP.retry('cp_nope', { by: '甲' }).reason];
      });
      want('self-approve', 'coop.confirm：权威世界维护者不得是提议人自己（allowSelfApprove 可显式打开）（拓展⑨）');
      trip('self-approve', function () {
        const r = mk({ opId: 'sa' });
        return [CP.confirm(r.id, { by: '甲' }).reason];
      });
      want('stale-base', 'coop.confirm：基础版本与世界当前版本不一致 ⇒ 请基于当前版本重新提交（不自动合并）（拓展⑨）');
      trip('stale-base', function () {
        const st = CP.stamp();
        WA.store.transact(function (d) { d.world.places = [{ id: 'pl_C', name: '丙地' }]; }, 'reject-witness:coop-move');
        const r = CP.propose({ opId: 'sb', by: '甲', baseRev: st, ops: GOPS });
        return [CP.confirm(r.id, { by: '乙' }).reason];
      });
      want('unappliable', 'coop.confirm：任一条路径应用不到 ⇒ 整份拒收（不做部分成功）（拓展⑨）');
      trip('unappliable', function () {
        //   注意别顺手改世界：那会让第 ④ 步的 stale 先拦下来，看到的码就不是它了。
        seed();
        const r = mk({ opId: 'ua2', ops: [{ path: 'world.nope.deep', value: 1 }] });
        const c = CP.confirm(r.id, { by: '乙' });
        return [c.reason];
      });
      want('path-missing', 'coop.coopSetPath：路径末段那一格不存在 ⇒ 不凭空补一格出来（不代造中间层）（拓展⑨）');
      tripDeep('path-missing', function () {
        seed();
        const r = mk({ opId: 'pm', ops: [{ path: 'world.brandnew', value: 1 }] });
        return [CP.confirm(r.id, { by: '乙' })];
      });
      want('actor-claimed-by-other', 'coop.confirm：这个角色被别的会话占着 ⇒ 拒收并带出持有者（不夺取）（拓展⑨）');
      trip('actor-claimed-by-other', function () {
        seed();
        const r = mk({ opId: 'ac', actor: '丙' });
        const s = WA.collab.open('sess_claim', {});
        const sid = s && (s.session || s.id);
        //   占用必须**以「丙」的名义**声明：占的是这个角色，不是点按钮的人。
        if (sid) WA.collab.claim('丙', sid);
        const c = CP.confirm(r.id, { by: '乙' });
        return [c.reason];
      });
      //   v2.196.0（U2 批次⑥）：上面三条（no-receipt-face / receipt-failed / receipt-threw）已废。
      //   旧路径把回执登记放在**另一笔事务**里，于是「世界已改、回执没落」
      //   成了一种可存在的状态，且不可自愈（probe_c 实测）。现在回执与世界同一笔：
      //   拿不到回执 ⇒ **整笔拒收**，一条码（need-receipt）说清三件事：
      //   为什么没拿到（why）、世界写没写（worldWritten:false）、能不能重试（可）。
      want('need-receipt', 'coop.confirm：回执拿不到（面缺席 / 拒收 / 抛错）⇒ 整笔不提交：世界零改动、提议仍 pending、可原样重试（拓展⑨ / U2 批次⑥）');
      trip('need-receipt', function () {
        seed();
        const r = mk({ opId: 'nr' });
        try { WA.collab = null; } catch (e) { return []; }
        let c;
        try { c = CP.confirm(r.id, { by: '乙' }); }
        finally { WA.collab = keepCollab; }
        return [c.reason];
      });
      //   （三件事：为什么没拿到（why）、世界写没写（worldWritten:false）、能不能重试（可）——
      //   行为面三条一起验，锁在 tests/s3-u2-v2194.js 同次线的专锁里；本处只管「这条码跑得到」。）

      seed();
      CP.setSettings(keepCfg);
    }
  }
  // ── 跨模块收尾：顺着共享入口（桥 / 制度 / 关系面）把剩下的码取出来 ──
  {
    // ① phone-bridge.noteAction：这笔操作连编号都没有 ⇒ 不收下（收下了就再也没法对账）
    want('missing-op', 'phoneBridge.noteAction：没写这笔操作的编号 ⇒ 不收下（幂等的根就是它）（B8 入口）');
    trip('missing-op', function () {
      return [WA.phoneBridge.noteAction({ act: 'message', from: '甲', to: '乙' }).reason];
    });

    // ② 制度面：职位不存在 ⇒ 不凭空挂人；批准人不在 approve 名册上 ⇒ 不让他批
    const IN = WA.inst;
    if (IN && typeof IN.charter === 'function') {
      const keepInst = IN.getSettings();
      IN.setSettings({ enabled: true });
      IN.charter('收尾会', { kind: '公司', replace: true });
      IN.post('收尾会', '总管', { perms: ['approve'] });
      want('unknown-post', 'inst.assign：这个职位不存在 ⇒ 不凭空挂一个没定义过的人上去（拓展④）');
      trip('unknown-post', function () {
        return [IN.assign('收尾会', '没有这个职位', '人甲', {}).reason,
          IN.vacate('收尾会', '没有这个职位', { why: 'resigned' }).reason];
      });
      want('not-authorized', 'inst.decide：批准人不在 approve 名册上 ⇒ 批准不是「谁点一下都行」（拓展④）');
      trip('not-authorized', function () {
        IN.assign('收尾会', '总管', '人乙', {});
        const pr = IN.propose('收尾会', '开新铺', { by: '人乙', needs: 'approve' });
        return [IN.decide('收尾会', pr.id, 'approved', { by: '人丙' }).reason];
      });
      IN.setSettings(keepInst);
    }

    // ③ 试演「改道」要交给 action 的准入面真判一次；准入面缺席 ⇒ 这一步拒收
    const RH2 = WA.rehearsal;
    if (RH2 && typeof RH2.run === 'function') {
      const keepRh = RH2.getSettings();
      RH2.setSettings({ enabled: true, maxSteps: 4, keepPreviews: 6, stepMs: 60000, policy: 'limited' });
      want('act-absent', 'rehearsal.run：改道要交给行动准入面真判 ⇒ 准入面缺席时这一步拒收（不自己算结论）（B7）');
      tripDeep('act-absent', function () {
        const keep = WA.act;
        try { WA.act = null; } catch (e) { return []; }
        let r;
        try { r = [RH2.run([{ kind: 'reroute', who: '甲', from: '甲地', to: '乙地' }], { now: 1000 })]; }
        finally { WA.act = keep; }
        return r;
      });
      RH2.setSettings(keepRh);
    }

    // ④ 约定的阶段只有五档：交上来一个不在表里的档 ⇒ 不猜你要推到哪
    const LI2 = WA.liaison;
    if (LI2 && typeof LI2.advance === 'function') {
      const keepLi = LI2.getSettings();
      LI2.setSettings({ enabled: true });
      want('unknown-stage', 'liaison.advance：阶段名不在五档表里 ⇒ 不猜你要推到哪一档（拓展⑧）');
      trip('unknown-stage', function () {
        return [LI2.advance('op_x', '乱档', '我说了算').reason];
      });
      LI2.setSettings(keepLi);
    }
  }
  // ══ v2.128.0（拓展计划 X3–X8）：本批新增的六个码，逐条配可执行见证 ══
  //   口径与既有各条一致：**走产品真 API 把码跑出来**，不往台账 base 里塞行换绿。
  //   六条各自治的那个「不可判定」见 FOUR_VERSION_PLAN.md 的 X3–X8 施工图。
  {
    // ① X3：离线推进必须**在事务里**拿到草稿 —— 没草稿时它不假装推进了零天。
    const RG = WA.region;
    if (RG && typeof RG.tickOffline === 'function') {
      const keepRg = RG.getSettings();
      RG.setSettings({ enabled: true, maxEvents: 8, maxRoutes: 6, stalenessMs: 86400000 });
      want('no-draft', 'region.tickOffline：没拿到事务草稿 ⇒ 拒收（不把「我拿不到草稿」说成「你走了零秒」）（X3）');
      trip('no-draft', function () {
        return [RG.tickOffline(null).reason, RG.tickOffline('不是草稿').reason];
      });
      RG.setSettings(keepRg);
    }
    // ② X6：认人落到写闸门（`permissions.adopt`）的两条降级路径。
    //   ③ 条是「匿名收权」（`session.identify` 验票失败时就走它）；
    //   ④ 条是「表外的人」——**不往权限表里塞人**，位为空 ⇒ 同样过不去写闸门。
    const PM = WA.permissions;
    if (PM && typeof PM.adopt === 'function') {
      want('anonymous', 'permissions.adopt：匿名即**收回**闸门当前使用者（退到未启用态），不是登记一个「什么都不许的座」（X6）');
      trip('anonymous', function () {
        return [PM.adopt('anonymous', []).reason, PM.adopt('', ['read']).reason];
      });
      want('not-in-table', 'permissions.adopt：人不在权限表 ⇒ adopted:false 且一位不授（不越权登记）（X6）');
      trip('not-in-table', function () {
        return [PM.adopt('__x6_不在表里的人__', ['read', 'write']).reason];
      });
      PM.adopt('anonymous', []);   // 复位：不留一个半开的使用者给后续见证
    }
    // ③ X7：题材差异对照的三条边界。`themeContrast` 是源级投影口，
    //   「题材面缺席 / 对照抛错 / 对照返回空」三种坏状态都必须**如实归因**，
    //   而不是静默返回一个看起来像「两侧一致」的空结果 —— 那正是 X7 要治的病。
    const RD2 = WA.render;
    if (RD2 && typeof RD2.themeContrast === 'function') {
      const keepTheme = WA.theme;
      want('theme-absent', 'render.themeContrast：题材面缺席 ⇒ 如实归因，不假装「两题材一样」（X7）');
      trip('theme-absent', function () {
        let r;
        try { WA.theme = null; r = RD2.themeContrast([], ['urban']); }
        finally { WA.theme = keepTheme; }
        return [r.reason];
      });
      want('contrast-thrown', 'render.themeContrast：模块级对照抛错 ⇒ 不吞掉，如实记为 contrast-thrown（X7）');
      want('contrast-failed', 'render.themeContrast：对照返回空 ⇒ 如实归因 contrast-failed（不把它读成「一致」）（X7）');
      trip('contrast-thrown', function () {
        let r;
        const keepTh = keepTheme && keepTheme.contrast;
        try {
          keepTheme.contrast = function () { throw new Error('contrast down'); };
          r = RD2.themeContrast([], ['urban']);
        } finally { keepTheme.contrast = keepTh; }
        return [r.reason];
      });
      trip('contrast-failed', function () {
        let r;
        const keepTh = keepTheme && keepTheme.contrast;
        try {
          keepTheme.contrast = function () { return null; };
          r = RD2.themeContrast([], ['urban']);
        } finally { keepTheme.contrast = keepTh; }
        return [r.reason];
      });
    }
  }
  // ── engines/noesis.js（v2.140.0 F1：防全知闸门）──
  //   三个新开码全部**由真实局面触发**（事实登记了但此人不在知情面 / 事实一条账都没有 /
  //   感知半径开关真关），不是结构上不可达的分支，故按台账规矩「新码一律走见证，不进基线」。
  //   三者共用同一个道理：它们是**三种不同的处置**（补账 / 划边界 / 开开关），
  //   合成一个「不知」就再也答不出该做哪一件 —— 这正是本模块最要紧的一条取舍。
  {
    const Ns = WA.noesis;
    // 本段要先有**一个确定的世界**（与 tests/noesis-v2140.js 的 seed 同规格）。
    //   本表与回归共用同一个 vm 全局与同一份世界存储，前面几十个块留下的 rumor 链
    //   / shadow 共同隐瞒 / intel 情报会让「未登记」这个词读到的不是「六源都没这条账」，
    //   而是「其中一源认定此人不知」—— 两个码当场合成一个，见证就成了假见证。
    //   实测（v2.140.0）：不清账时 not-registered 静默落进 missing，门禁报「见证缺失」。
    //   判据要的场必须自己造；环境的不确定性不是判据的一部分。
    if (WA.store && WA.store.transact) {
      WA.store.transact(function (d) {
        d.enigma = { rows: [] };
        d.rumor = { chains: [] };
        d.shadow = { rows: [] };
        d.people = d.people || {};
        Object.keys(d.people).forEach(function (k) {
          const p = d.people[k];
          if (p && p.knowledge && Array.isArray(p.knowledge.intel)) p.knowledge.intel = [];
        });
      }, 'reject-witness:noesis-reset');
    }
    if (Ns && typeof Ns.knows === 'function') {
      // ① 事实已登记、此人不在任一知情面 ⇒ 一票否决，并把否决源逐条带出。
      //   先 drop 再 mark：本表与回归共用同一份世界存储，同名的旧名单会让「甲在界外」
      //   这个前提不成立（实测：不 drop 时 deniedBy 会带出上一轮留下的源）。
      want('not-holder', 'noesis.knows：事实已登记，但此人不在任一知情面 ⇒ 答 false 并把否决源逐条带出（不取平均不投票：不知是不可逆的，六源里一源铁证就足够）');
      trip('not-holder', function () {
        if (Ns.setSettings) Ns.setSettings({ enabled: true });
        if (WA.enigma && WA.enigma.setSettings) WA.enigma.setSettings({ enabled: true });
        if (WA.enigma && WA.enigma.drop) WA.enigma.drop('见证界外事');
        if (WA.enigma && WA.enigma.mark) WA.enigma.mark('见证界外事', '乙');
        return [Ns.knows('甲', '见证界外事').reason];
      });
      // ② 这个事实在六源里一条账都没有 ⇒ known:null（**不拿「没人拦」冒充「该知道」**）。
      want('not-registered', 'noesis.knows：事实六源里一条账都没有 ⇒ known:null + not-registered（「边界还没划」与「边界划了此人在界外」是两回事，处置完全不同）');
      trip('not-registered', function () {
        if (Ns.setSettings) Ns.setSettings({ enabled: true });
        return [Ns.knows('甲', '见证无账事实-从未登记').reason];
      });
    }
    // ④ v2.141.0（F2）新开码 1/2：时点闸门 —— `premature`（时辰未到）。
    //   在此之前它**只在文件头声明里存在**（timeEnabled 三处露脸、零产生方、ERROR_CODES 无行）；
    //   本版把它接成真判据：读 intel.truthOf(about) 的 at 与决策时间比一次。
    //   造场：往 worldFacts 里放一条 at 明确在**未来**的事实（决策时间之后）。
    if (Ns && typeof Ns.knows === 'function' && WA.store && WA.store.transact) {
      want('premature', 'noesis.knows：这件事的成立时刻在决策时间之后 ⇒ 答 false + premature（「时辰未到」与「此人在界外」是两回事：一个要等，一个要拦）');
      trip('premature', function () {
        if (Ns.setSettings) Ns.setSettings({ enabled: true, timeEnabled: true });
        var futureAt = (WA.clock ? WA.clock.now('reject-witness:prem') : Date.now()) + 86400000;
        WA.store.transact(function (d) {
          d.worldFacts = Array.isArray(d.worldFacts) ? d.worldFacts : [];
          d.worldFacts = d.worldFacts.filter(function (x) { return !x || x.key !== '见证未到事'; });
          d.worldFacts.push({ id: 'wf_prem', key: '见证未到事', value: '尚未发生', scope: 'world', source: 'witness', at: futureAt });
        }, 'reject-witness:premature-set');
        return [Ns.knows('甲', '见证未到事').reason];
      });
    }
    // ⑤ v2.141.0（F2）新开码 2/2：感知第二轴 —— `attenuated`（在场但没注意到）。
    //   在此之前该模块文件头边界 7 的那句话**只在注释里成立**（人在场就直接答 present）；
    //   本版把第二轴接成可判定：在场之后再看感知容量（lifeline）与感官载荷（affect）。
    //   造场：把人放在他已登记的地点（canBeAt 为真），再经 lifeline 登记一条 heavy 限制。
    if (Ns && typeof Ns.perceive === 'function' && WA.lifeline && WA.lifeline.register) {
      want('attenuated', 'noesis.perceive：人在场但感知容量被削弱 ⇒ 报 range:impaired + attenuated（「他没注意到」与「他不在场」是两回事：一个是叫他一声，一个是走开）');
      trip('attenuated', function () {
        var keep = Ns.getSettings ? Ns.getSettings() : {};
        try {
          if (Ns.setSettings) Ns.setSettings({ enabled: true, rangeEnabled: true });
          if (WA.lifeline.setSettings) WA.lifeline.setSettings({ enabled: true });
          // 事件现场：登记一处地点，并让甲此刻可以在那里（canBeAt 为真）。
          var at = WA.clock ? WA.clock.now('reject-witness:att') : Date.now();
          WA.store.transact(function (d) {
            d.world = d.world && typeof d.world === 'object' ? d.world : { places: [], roads: [], events: [], journeys: [] };
            d.world.places = Array.isArray(d.world.places) ? d.world.places : [];
            d.world.places = d.world.places.filter(function (x) { return !x || x.name !== '见证削弱场'; });
            d.world.places.push({ id: 'pl_att', name: '见证削弱场', kind: 'room', open: 0, close: 0, at: at });
            d.people = d.people || {};
            d.people['p_甲'] = d.people['p_甲'] || { id: 'p_甲', name: '甲' };
            d.people['p_甲'].life = { goals: [], schedule: [] };
          }, 'reject-witness:attenuated-set');
          // heavy 档：三条以上感官/认知限制 ⇒ capacityOf 判 heavy ⇒ 感知削弱。
          WA.lifeline.register('甲', '见证削弱况', { kind: 'mental', limits: ['cognition', 'sensory', 'sleep'], replace: true });
          var r = Ns.perceive('甲', '见证削弱场');
          return [r.range === 'impaired' ? r.reason : (r.range + '/' + (r.reason || 'none'))];
        } finally {
          if (Ns.setSettings) Ns.setSettings({ rangeEnabled: keep.rangeEnabled !== false });
          if (WA.lifeline && WA.lifeline.setSettings) WA.lifeline.setSettings({ enabled: false });
        }
      });
    }
    // ③ 感知半径开关真关 ⇒ 如实报 unknown，**不回落成可达**（开关事与不可达事绝不同形）。
    if (Ns && typeof Ns.perceive === 'function') {
      want('range-off', 'noesis.perceive：感知半径开关关闭 ⇒ 如实报 range:unknown + range-off，不把它读成「可达」（「没开这条闸」与「人真不可达」是两回事）');
      trip('range-off', function () {
        const keep = Ns.getSettings ? Ns.getSettings() : {};
        try {
          if (Ns.setSettings) Ns.setSettings({ enabled: true, rangeEnabled: false });
          return [Ns.perceive('甲', '城南').reason];
        } finally {
          if (Ns.setSettings) Ns.setSettings({ rangeEnabled: keep.rangeEnabled !== false });
        }
      });
    }
    // ⑥ v2.143.0（F4）新开码 1/2：在岗闸门 —— `off-duty`（在职但此刻不在岗）。
    //   治的病：本仓三个零件（inst.authority 在职面 / life.schedule 日程面 /
    //   world.canBeAt 在场面）各自都对，却**没有一个函数把三者合读**，「在职 ⇒ 在岗」
    //   这句话在本仓库无法表达。判据真源不新开，只做一次合读。
    //   造场：建一个组织 + 一个在职职位（甲任「见证岗」） ⇒ 在职面为真；
    //   再给甲排一条**覆盖此刻**的日程 ⇒ 在岗面不成立。
    if (Ns && typeof Ns.duty === 'function' && WA.inst && WA.inst.charter) {
      want('off-duty', 'noesis.duty：此人在职但此刻被日程占住 ⇒ 答 onDuty:false + off-duty（「在职但不在岗」与「压根不在职」是两回事：一个改日程，一个走任职流程）');
      trip('off-duty', function () {
        var keepD = Ns.getSettings ? Ns.getSettings() : {};
        try {
          if (Ns.setSettings) Ns.setSettings({ enabled: true, dutyEnabled: true });
          if (WA.inst.setSettings) WA.inst.setSettings({ enabled: true });
          var t0 = WA.clock ? WA.clock.now('reject-witness:duty') : Date.now();
          WA.store.transact(function (d) {
            d.inst = { orgs: [] };
            d.people = d.people || {};
            d.people['p_甲'] = d.people['p_甲'] || { id: 'p_甲', name: '甲' };
            d.people['p_甲'].life = { goals: [], commitments: [], schedule: [] };
          }, 'reject-witness:duty-reset');
          WA.inst.charter('见证司', { kind: '机关', replace: true });
          WA.inst.post('见证司', '见证岗', { perms: ['approve'], replace: true });
          WA.inst.assign('见证司', '见证岗', '甲', { replace: true });
          // 覆盖此刻的日程（start 在过去、end 在未来）⇒ 在职面真、在岗面假。
          //   写前先核在职面**确实成立**：造场若不成立，本码会以「不在职」的形态
          //   落进 not-in-office —— 那是另一个码，见证会静默变成假绿。
          var auD = WA.inst.authority('见证司', '甲');
          if (!auD || auD.inOffice !== true) return [];
          WA.store.transact(function (d) {
            var p = d.people['p_甲'];
            p.life = p.life || { goals: [], commitments: [], schedule: [] };
            p.life.schedule = [{ id: 'sch_duty_witness', activity: '外出办事', start: t0 - 3600000, end: t0 + 3600000, status: 'active' }];
          }, 'reject-witness:duty-sched');
          var r = Ns.duty('甲', '见证司', t0);
          // 造场自证：在职面真 + 日程面真 ⇒ 出的必须是 off-duty（不是 not-in-office / on-duty）
          if (!(r && r.reason === 'off-duty' && r.via === 'scheduled')) return [];
          return [r.reason];
        } finally {
          if (Ns.setSettings) Ns.setSettings({ dutyEnabled: keepD.dutyEnabled !== false });
          if (WA.inst && WA.inst.setSettings) WA.inst.setSettings({ enabled: false });
        }
      });
    }
    // ⑦ v2.143.0（F4）新开码 2/2：在岗闸门 —— `not-in-office`（压根不在职）。
    //   与 off-duty 严格分开：off-duty 是「有岗没上」，not-in-office 是「没有岗」。
    //   造场：组织在册，但此题中人不任任何职位。
    if (Ns && typeof Ns.duty === 'function' && WA.inst && WA.inst.charter) {
      want('not-in-office', 'noesis.duty：此人不在该组织任任何职位 ⇒ 答 inOffice:false + not-in-office（**不回落成「在岗」**，也不与「在职但不在岗」合并）');
      trip('not-in-office', function () {
        var keepD2 = Ns.getSettings ? Ns.getSettings() : {};
        try {
          if (Ns.setSettings) Ns.setSettings({ enabled: true, dutyEnabled: true });
          if (WA.inst.setSettings) WA.inst.setSettings({ enabled: true });
          var t1 = WA.clock ? WA.clock.now('reject-witness:duty2') : Date.now();
          WA.store.transact(function (d) {
            d.inst = { orgs: [] };
            d.people = d.people || {};
            d.people['p_丙'] = d.people['p_丙'] || { id: 'p_丙', name: '丙' };
            d.people['p_丙'].life = { goals: [], commitments: [], schedule: [] };
          }, 'reject-witness:duty2-reset');
          WA.inst.charter('见证局', { kind: '机关', replace: true });
          // 席位**确实建出来了**（岗在册但无人任职）——不能靠 post 失败意外造出空岗：
          //   那样「不在职」的成因是「组织里根本没岗」，与本码要治的「有岗无人」混成一体。
          WA.inst.post('见证局', '空岗', { perms: ['approve'], replace: true });
          var auD2 = WA.inst.authority('见证局', '丙');
          if (!auD2 || auD2.ok !== true || auD2.inOffice !== false) return [];
          var vD2 = WA.inst.view ? WA.inst.view('见证局') : null;
          if (!(vD2 && vD2.ok === true && vD2.posts && vD2.posts.length === 1)) return [];
          var r = Ns.duty('丙', '见证局', t1);
          if (!(r && r.reason === 'not-in-office')) return [];
          return [r.reason];
        } finally {
          if (Ns.setSettings) Ns.setSettings({ dutyEnabled: keepD2.dutyEnabled !== false });
          if (WA.inst && WA.inst.setSettings) WA.inst.setSettings({ enabled: false });
        }
      });
    }
    // ⑧ v2.143.0（F4）：在岗闸门的两条**非否定**读数。
    //   与既有先例同规格（`omniscient` / `reuse`）：它们以同一词法形状（`reason:'x'`）出现，
    //   按台账规矩必须有归属 —— 要么见证、要么死表。二者都**不是拒收码**：
    //     · `on-duty`  正常归因（在职且此刻在岗，无话可拦）；
    //     · `duty-off` 这一轴被作者关掉（如实报缺席，不是「他不在岗」）。
    //   故走见证而不是死表：它们由真实局面触发，且行为改动必须能让门禁红灯。
    if (Ns && typeof Ns.duty === 'function' && WA.inst && WA.inst.charter) {
      want('on-duty', 'noesis.duty：在职且此刻无日程占住 ⇒ 答 onDuty:true + on-duty（**正常归因，不是拒收码**；与 omniscient 同规格：同一词法形状出现，故必须有归属）');
      trip('on-duty', function () {
        var keepD3 = Ns.getSettings ? Ns.getSettings() : {};
        try {
          if (Ns.setSettings) Ns.setSettings({ enabled: true, dutyEnabled: true });
          if (WA.inst.setSettings) WA.inst.setSettings({ enabled: true });
          var t2 = WA.clock ? WA.clock.now('reject-witness:duty3') : Date.now();
          WA.store.transact(function (d) {
            d.inst = { orgs: [] };
            d.people = d.people || {};
            d.people['p_戊'] = { id: 'p_戊', name: '戊', life: { goals: [], commitments: [], schedule: [] } };
          }, 'reject-witness:duty3-reset');
          WA.inst.charter('见证署', { kind: '机关', replace: true });
          WA.inst.post('见证署', '常驻岗', { perms: ['approve'], replace: true });
          WA.inst.assign('见证署', '常驻岗', '戊', { replace: true });
          var auD3 = WA.inst.authority('见证署', '戊');
          if (!auD3 || auD3.inOffice !== true) return [];
          var r3 = Ns.duty('戊', '见证署', t2);
          if (!(r3 && r3.reason === 'on-duty' && r3.onDuty === true)) return [];
          return [r3.reason];
        } finally {
          if (Ns.setSettings) Ns.setSettings({ dutyEnabled: keepD3.dutyEnabled !== false });
          if (WA.inst && WA.inst.setSettings) WA.inst.setSettings({ enabled: false });
        }
      });
      want('duty-off', 'noesis.duty：本轴（dutyEnabled）被作者关掉 ⇒ 如实报 duty-off（**不回落成「在岗」也不回落成「不在岗」**：「没开这条闸」与「他在不在岗」是两回事，与 range-off 同规格）');
      trip('duty-off', function () {
        var keepD4 = Ns.getSettings ? Ns.getSettings() : {};
        try {
          if (Ns.setSettings) Ns.setSettings({ enabled: true, dutyEnabled: false });
          var r4 = Ns.duty('甲', '见证司');
          if (!(r4 && r4.reason === 'duty-off' && r4.known === false)) return [];
          return [r4.reason];
        } finally {
          if (Ns.setSettings) Ns.setSettings({ dutyEnabled: keepD4.dutyEnabled !== false });
        }
      });
    }
    // ⑨ v2.144.0（F5）新开码 1/2：记忆失真面 —— `distorted`（记着 ≠ 记对）。
    //   治的病：`rumor` 早就记下了 `intact` / `tampered` / `drift` 三个读数，
    //   但它们的**消费方只有作者面**（panel 链详情 / tool-diag 计数），
    //   **裁决面（knows / gateScene / buildBlock）完全不知道「他记的是不是原版」** ——
    //   于是本闸门一路放行：只听过失真版本的人，knows 照样答 known:true。
    //   造场：起一条链 → 甲如实收到（原版）→ 乙以 distort 动机收到（失真版本）。
    //   判据真源不新开：只读 rumor 链上「**他接到的那一跳**」的 intact。
    if (Ns && typeof Ns.fidelity === 'function' && WA.rumor && WA.rumor.startChain) {
      want('distorted', 'noesis.fidelity：此人接到的是**被改写过的版本** ⇒ 答 faithful:false + distorted 并带出 drift（「他记岔了」与「他不该知道」是两回事：一个更正记录，一个拦住发言）');
      trip('distorted', function () {
        var keepF = Ns.getSettings ? Ns.getSettings() : {};
        try {
          if (Ns.setSettings) Ns.setSettings({ enabled: true, fidelityEnabled: true });
          if (WA.rumor.setSettings) WA.rumor.setSettings({ enabled: true });
          if (WA.intel && WA.intel.setSettings) WA.intel.setSettings({ enabled: true });
          // 造场：事实真源走 worldFacts 直写（rumor.factRow 的真源之一）——
          //   memory.upsertFact 需要 memory 先初始化，见证表不依赖那条前置。
          WA.store.transact(function (d) {
            d.worldFacts = [{ key: 'fid失真源', value: '甲见过乙', reason: 'witness', active: true }];
            d.rumor = { chains: [] };
          }, 'reject-witness:fid-reset');
          WA.rumor.startChain('fid失真源', '见证');
          // 第一跳：甲如实收到 ⇒ 甲手里是原版。
          var h1 = WA.rumor.relay('rm_fid失真源', { from: '源头', to: '甲', motive: 'honest' });
          if (!(h1 && h1.ok === true)) return [];
          // 第二跳：乙以 distort 收到 ⇒ 乙手里是被改写过的版本（**改写在传给他这一跳上发生**）。
          var h2 = WA.rumor.relay('rm_fid失真源', { from: '甲', to: '乙', motive: 'distort', value: '乙听说甲见过丙' });
          if (!(h2 && h2.ok === true)) return [];
          // 造场自证：链级 intact 已为假（累积值），但**甲的那一跳仍为真** ——
          //   这正是本面存在的理由：拿链级累积值答个人版本会误判。
          var rJia = Ns.fidelity('甲', 'fid失真源');
          if (!(rJia && rJia.known === true && rJia.faithful === true)) return [];
          var rYi = Ns.fidelity('乙', 'fid失真源');
          if (!(rYi && rYi.known === true && rYi.faithful === false && rYi.reason === 'distorted')) return [];
          if (!(rYi.drift && rYi.drift.to === '乙听说甲见过丙')) return [];
          return [rYi.reason];
        } finally {
          if (Ns.setSettings) Ns.setSettings({ fidelityEnabled: keepF.fidelityEnabled !== false });
          if (WA.rumor && WA.rumor.setSettings) WA.rumor.setSettings({ enabled: false });
        }
      });
      want('faithful', 'noesis.fidelity：此人接到的是**原版** ⇒ 答 faithful:true + faithful（**正常归因，不是拒收码**；与 omniscient / on-duty 同规格：同一词法形状出现，故必须有归属）');
      trip('faithful', function () {
        var keepF2 = Ns.getSettings ? Ns.getSettings() : {};
        try {
          if (Ns.setSettings) Ns.setSettings({ enabled: true, fidelityEnabled: true });
          if (WA.rumor.setSettings) WA.rumor.setSettings({ enabled: true });
          if (WA.intel && WA.intel.setSettings) WA.intel.setSettings({ enabled: true });
          WA.store.transact(function (d) {
            d.worldFacts = [{ key: 'fid原版源', value: '甲见过丁', reason: 'witness', active: true }];
            d.rumor = { chains: [] };
          }, 'reject-witness:fid2-reset');
          WA.rumor.startChain('fid原版源', '见证');
          var h3 = WA.rumor.relay('rm_fid原版源', { from: '源头', to: '庚', motive: 'honest' });
          if (!(h3 && h3.ok === true)) return [];
          var rG = Ns.fidelity('庚', 'fid原版源');
          if (!(rG && rG.known === true && rG.faithful === true && rG.reason === 'faithful')) return [];
          return [rG.reason];
        } finally {
          if (Ns.setSettings) Ns.setSettings({ fidelityEnabled: keepF2.fidelityEnabled !== false });
          if (WA.rumor && WA.rumor.setSettings) WA.rumor.setSettings({ enabled: false });
        }
      });
      want('fidelity-off', 'noesis.fidelity：本轴（fidelityEnabled）被作者关掉 ⇒ 如实报 fidelity-off（**不回落成「他记的是原版」**：「没开这条闸」与「他记对了」是两回事，与 duty-off / range-off 同规格）');
      trip('fidelity-off', function () {
        var keepF3 = Ns.getSettings ? Ns.getSettings() : {};
        try {
          if (Ns.setSettings) Ns.setSettings({ enabled: true, fidelityEnabled: false });
          var r5 = Ns.fidelity('甲', 'fid失真源');
          if (!(r5 && r5.reason === 'fidelity-off' && r5.known === false && r5.faithful === null)) return [];
          return [r5.reason];
        } finally {
          if (Ns.setSettings) Ns.setSettings({ fidelityEnabled: keepF3.fidelityEnabled !== false });
        }
      });
      want('not-on-chain', 'noesis.fidelity：此人**不在该事实的传播链上**（没接到过）⇒ 如实报 not-on-chain（问不出来不等于问出来是原版：他压根没听过这件事，谈不上「他手里是哪一版」）');
      trip('not-on-chain', function () {
        var keepF4 = Ns.getSettings ? Ns.getSettings() : {};
        try {
          if (Ns.setSettings) Ns.setSettings({ enabled: true, fidelityEnabled: true });
          if (WA.rumor.setSettings) WA.rumor.setSettings({ enabled: true });
          WA.store.transact(function (d) {
            d.worldFacts = [{ key: 'fid旁观源', value: '甲见过戊', reason: 'witness', active: true }];
            d.rumor = { chains: [] };
          }, 'reject-witness:fid3-reset');
          WA.rumor.startChain('fid旁观源', '见证');
          var h4 = WA.rumor.relay('rm_fid旁观源', { from: '源头', to: '辛', motive: 'honest' });
          if (!(h4 && h4.ok === true)) return [];
          var rZ = Ns.fidelity('壬', 'fid旁观源');
          if (!(rZ && rZ.known === false && rZ.reason === 'not-on-chain')) return [];
          return [rZ.reason];
        } finally {
          if (Ns.setSettings) Ns.setSettings({ fidelityEnabled: keepF4.fidelityEnabled !== false });
          if (WA.rumor && WA.rumor.setSettings) WA.rumor.setSettings({ enabled: false });
        }
      });
    }
  }
  //   本版四个新字面量全部**由真实局面触发**，故按台账规矩走见证、不进基线。
  //   本表与回归共用同一个 vm 全局与同一份世界存储 —— 前面几十个块留下的 perspective.rows
  //   会让「一行都没登记」这个前提当场不成立（实测首版就是这个形态：no-scene 静默落进 missing）。
  //   判据要的场必须自己造；环境的不确定性不是判据的一部分。
  {
    const Pv = WA.perspective;
    if (Pv && typeof Pv.assign === 'function') {
      if (WA.store && WA.store.transact) {
        WA.store.transact(function (d) { d.perspective = { rows: [] }; }, 'reject-witness:perspective-reset');
      }
      const keepP = Pv.getSettings ? Pv.getSettings() : {};
      if (Pv.setSettings) Pv.setSettings({ enabled: true });
      // ① 自造视角 ⇒ 拒收，并把可选表带出（自造视角等于自造判定）
      want('bad-lens', 'perspective.assign：视角名不在 LENSES 五档里 ⇒ bad-lens + allowed（自造视角等于自造判定，下一手无从接手）');
      trip('bad-lens', function () {
        return [Pv.assign('见证幕一', '上帝视角', ['甲']).reason];
      });
      // ② 一行都没登记就问「当前视角」⇒ no-scene，**不回落成全知**
      //    （「没登记」与「随便写」是两件事：前者要作者先划边界，后者是放任）
      want('no-scene', 'perspective.current：一处视角都没登记 ⇒ no-scene（不回落成全知——「没登记」与「随便写」是两件事）');
      trip('no-scene', function () {
        if (WA.store && WA.store.transact) {
          WA.store.transact(function (d) { d.perspective = { rows: [] }; }, 'reject-witness:perspective-clear');
        }
        return [Pv.current().reason];
      });
      if (typeof Pv.allows === 'function') {
        // ③ 内心闸：三条不同的 via，**不可合并** —— 三种处置完全不同
        //   （补共视角 / 换视角档 / 换取证档）
        want('interior-blocked', 'perspective.allows：内心腔只属于视角人物本人 —— 不在视角里的人写内心 / 客观镜头写内心 / 用推断档冒充心声，三者各自拒收并带 via');
        trip('interior-blocked', function () {
          if (WA.store && WA.store.transact) {
            WA.store.transact(function (d) { d.perspective = { rows: [] }; }, 'reject-witness:perspective-clear2');
          }
          const outs = [];
          Pv.assign('见证幕甲', 'first', ['甲']);
          outs.push(Pv.allows({ who: '乙', channel: 'interior', access: 'witnessed' }).reason);   // via: not-pov
          Pv.assign('见证幕乙', 'camera', [], { replace: true });
          outs.push(Pv.allows({ who: '甲', channel: 'interior', access: 'witnessed' }).reason);   // via: objective
          Pv.assign('见证幕丙', 'limited', ['甲'], { replace: true });
          outs.push(Pv.allows({ who: '甲', channel: 'interior', access: 'inferred' }).reason);    // via: access
          return outs;
        });
        // ③b 「在不在视角里」：第一/有限视角下，镜头外的人不能用叙述腔交代
        //   （**与内心闸不可合并**：内心是「渠道不许」，这里是「人不在场」——补共视角与换渠道是两种处置）
        want('out-of-lens', 'perspective.allows：此人不在本视角里（第一/有限档）⇒ out-of-lens + pov 名单（补共视角，或换一个场景视角）');
        trip('out-of-lens', function () {
          Pv.assign('见证幕外', 'first', ['甲'], { replace: true });
          return [Pv.allows({ who: '乙', channel: 'narrator', access: 'witnessed' }).reason];
        });
        // ④ 全知场景下的一笔：**正常归因**（按作者视角放行），不是拒收
        //   —— 同 v2.102.0 的 `reuse`：以同一词法形状出现，故按「有归属」处理并带见证。
        want('omniscient', 'perspective.allows：全知档下任何笔都放行 ⇒ reason:omniscient（正常归因，不是拒收码；作者视角是唯一的例外）');
        trip('omniscient', function () {
          Pv.assign('见证幕全知', 'omniscient', ['甲'], { replace: true });
          const r = Pv.allows({ who: '乙', channel: 'interior', access: 'inferred' });
          return [r.reason];
        });
      }
      if (Pv.setSettings) Pv.setSettings({ enabled: keepP.enabled !== false });
    }
  }
  // ══ v2.148.0（RP1+RP2）：性能台账与磁带仓库暴露的码 ══
  //   两个新模块的内联字面量里，有五个是**扫描面上此前没有归属**的（`type` 是共享码，
  //   但本版是它第一次被登记——此前产品面里没有任何一处内联 `reason: 'type'`）。
  //   五码全部**由真实局面触发**（参数传错 / 源数超限 / 卷版本不同 / 空卷 / 查无此号），
  //   不是结构上不可达的分支 ⇒ 按台账规矩走见证、不进基线。
  //   一条边界（本段最要紧的判断）：`tape-version-mismatch`（格式版本不同 ⇒ 不做迁移器）
  //   与 `bad-tape`（行面读不了）**绝不可合成一个「用不了」** —— 前者是「格式换代了」，
  //   后者是「这一卷本身坏了」，处置一个是等迁移器、一个是重录，合成即让两者在读数上
  //   长得一样。
  {
    const Pl = WA.perfLedger, Tp = WA.tapeStore;
    if (Pl && typeof Pl.ingest === 'function') {
      // ① 参数类型违约：批次级（非对象入参 / 非数轮次）与样本级（负数 ms / 空名）都要如实拒收。
      //   见证只走**产品导出面**（`ingest` / `stat`）——`record` 是内部实现，
      //   拿内部口去见证等于测了实现细节而不是契约（上一版见证段就因调 record 而整块静默跳过）。
      want('type', 'perfLedger 收数口的参数类型违约如实拒收并带 field（批次级与样本级同一码：同一件事不立两本账）（v2.148.0 RP1）');
      trip('type', function () {
        const out = [Pl.ingest(null).reason, Pl.ingest('x').reason,
          Pl.ingest({ 'z': { ms: 5 } }, 'z').reason];   // 批次级三态
        const t0 = (Pl.stat().skipReasons || {})['type'] || 0;
        Pl.ingest({ '负一': { ms: -1 } });              // 样本级：负数 → record 拒 → 归因表记 type
        Pl.ingest({ '': { ms: 5 } });                    // 样本级：空名
        if (((Pl.stat().skipReasons || {})['type'] || 0) - t0 === 2) out.push('type');
        return out;
      });
      // ② 源数上限：台账是**有界面**，不登记就等于允许它随世界长大而无限膨胀
      want('source-cap', 'perfLedger 源数超 CAP_KNOWN 时如实拒收（台账是有界面，不许随世界长大而膨胀）（v2.148.0 RP1）');
      trip('source-cap', function () {
        const cap = Pl.stat().caps.known;
        const free = cap - Pl.stat().sources;   // 已存在的源不占新槽
        for (let i = 0; i < free + 4; i++) Pl.ingest((function () { const o = {}; o['__cap_' + i] = { ms: 1 + i }; return o; })(), i);
        return ((Pl.stat().skipReasons || {})['source-cap'] || 0) > 0 ? ['source-cap'] : ['no-cap-hit'];
      });
    }
    if (Tp && typeof Tp.save === 'function') {
      // ③ 格式版本不同 ⇒ 如实拒收（本版不做迁移器），**且不落盘**
      want('tape-version-mismatch', 'tapeStore.save：卷的 formatVersion 与本仓不同 ⇒ 如实拒收并不落盘（本版不做迁移器；与 bad-tape「这一卷本身坏了」是两回事）（v2.148.0 RP2）');
      trip('tape-version-mismatch', function () {
        const before = Tp.list().total;
        const r = Tp.save({ format: 'worldaxis.rand.tape', formatVersion: 99, seed: 1,
          rows: [{ c: 'x', v: 1, k: 'd', n: 1, r: null, s: null }] });
        const after = Tp.list().total;
        if (!(r.ok === false && r.reason === 'tape-version-mismatch' && after === before)) return [];
        return [r.reason];
      });
      // ④ 空卷拒收：存一卷「零格」等于往仓库里塞一个查不出问题、也用不上的东西
      want('empty-tape', 'tapeStore.save：rows 为空数组 ⇒ 如实拒收（存一卷零格 = 仓库里多一个既查不出问题也用不上的东西）（v2.148.0 RP2）');
      trip('empty-tape', function () {
        const r = Tp.save({ format: 'worldaxis.rand.tape', formatVersion: 1, seed: 1, rows: [] });
        return [r.reason];
      });
      // ⑤ 查无此号：按号取回 / 按号删除都要如实答「没有这一卷」，不静默成功
      want('no-such-vol', 'tapeStore.load/drop：仓库里没有该 id ⇒ 如实拒答（不静默成功、不返回空卷）（v2.148.0 RP2）');
      trip('no-such-vol', function () {
        return [Tp.load('t0_不存在').reason, Tp.drop('t0_不存在').reason];
      });
      // ⑤b 同上两口的参数类型违约（与 perfLedger 共用一个 `type` 码：同一件事不立两本账）
      want('type', 'perfLedger 收数口与 record 的参数类型违约如实拒收并带 field（v2.148.0 RP1）');
      trip('type', function () {
        return [Tp.load(123).reason, Tp.drop(null).reason];
      });
    }
  }
  // ══ v2.150.0（RP4）：注入价值评估暴露的四个拒答码 ══
  //   四码**全部由真实局面触发**（空观测 / 无待结算读数 / 正文过短 / 轮次不符），
  //   不是结构上不可达的分支 ⇒ 按台账规矩走见证、**不进基线**。
  //   一条边界（本段最要紧的判断）：四码绝不可合成一个「没结算」——
  //     「cafe没收到注入」（empty-observation）、「这一轮压根没观察过」（no-reading）、
  //     「正文太短量不出来」（text-too-short）、「拿到的是别的轮的正文」（stale-round）
  //     四种处置互不相同：前三者分别要改注入面 / 等下一轮 / 等正文长起来，后者是程序顺序事。
  //   另一条如实边界：本模块的 stale-round 判定以 `store.lastInjection.round` 为当前轮真源（与
  //     render/inject.js 同源），`currentRound()` 读不到时返 0；而 0 在判据里是假值
  //     ⇒ 那一格下**不做比对**（宁可放行不可误报）。故见证必须先把
  //     `lastInjection.round` 置成真值，再用**显式轮次**观察，两边才会真比。
  {
    const Iv = WA.injectValue;
    if (Iv && typeof Iv.settle === 'function' && typeof Iv.observe === 'function') {
      const LONG = '北方大军压境的传闻，街上立刻安静了下来，BloodHand 的旗子升起。';
      const prevOn = (typeof Iv.getSettings === 'function' ? Iv.getSettings() : {}).enabled;
      if (Iv.setSettings) Iv.setSettings({ enabled: true });   // 关着的话四码全被 disabled 抢先
      // ① 参数类型违约（两端口）
      //   type 是共享码（perfLedger 段 v2.148.0 已登记），本段**重申声**以标明本模块的触发面：
      //   声明面重复计数会 +1（带字段 field），该计数无判据拦截（读数在 v2.107.0 段当场打出）。
      want('type', 'injectValue 观察口（items 非数组）与结算口（text 非字符串）的参数类型违约如实拒收并带 field（v2.150.0 RP4）');
      trip('type', function () {
        return [Iv.observe(null).reason, Iv.observe({}).reason, Iv.settle(123).reason, Iv.settle(null).reason];
      });
      // ② 空观测：观察面在场（items 是数组）但这一轮零源
      want('empty-observation', 'injectValue.settle：本轮观察到的源数为 0 ⇒ 如实拒答（不把「没收到东西」判成「都没被引用」）（v2.150.0 RP4）');
      trip('empty-observation', function () {
        Iv.observe({ round: 0, items: [] });
        return [Iv.settle(LONG).reason];
      });
      // ③ 无待结算读数：上一笔已被消费（此刻 _pending 为空）
      want('no-reading', 'injectValue.settle：没有待结算的观察 ⇒ 如实拒答（不拿别的轮次凑数）（v2.150.0 RP4）');
      trip('no-reading', function () { return [Iv.settle(LONG).reason]; });
      // ④ 正文过短：空读数不当判据
      want('text-too-short', 'injectValue.settle：正文短于下限 ⇒ 如实拒答（空读数不是「零引用」）（v2.150.0 RP4）');
      trip('text-too-short', function () {
        Iv.observe({ round: 0, items: [{ source: '仇敌', content: '北方大军压境 BloodHand 盘踞城东' }] });
        return [Iv.settle('短').reason];
      });
      // ⑤ 轮次不符：先把当前轮置成真值 9，再用显式轮次 5 观察 ⇒ 两边才会真比
      want('stale-round', 'injectValue.settle：观察轮次与当前轮次不符 ⇒ 如实拒答（拿别的轮的正文凑数会让每轮读数都不成立）（v2.150.0 RP4）');
      trip('stale-round', function () {
        WA.store.transact(function (d) { d.lastInjection = { round: 9, len: 0, sources: [] }; });
        Iv.observe({ round: 5, items: [{ source: '仇敌', content: '北方大军压境' }] });
        return [Iv.settle(LONG).reason];
      });
      if (Iv.setSettings) Iv.setSettings({ enabled: prevOn !== false });
    }
  }
  // ══ v2.151.0（RX2+RX3）：跨会话离线结算 + 远方脉搏新增码 ══
  //   只声明产品扫描面新增的十一个码；bad-value / missing-fields / disabled /
  //   store-unavailable / no-draft 等共享码由既有声明承担，避免重复计入恒等式。
  {
    const Ot = WA.offlineTick, Ff = WA.farfield;
    if (Ot && Ff) {
      const keepOt2151 = Ot.getSettings(), keepFf2151 = Ff.getSettings();
      Ot.setSettings(Object.assign({}, keepOt2151, { enabled: true }));
      Ff.setSettings(Object.assign({}, keepFf2151, { enabled: true }));
      want('anchors-full', 'offlineTick.anchor：活动锚达到配置上限后拒收新锚（v2.151.0 RX2）');
      trip('anchors-full', function () {
        const keep = Ot.getSettings(); Ot.setSettings(Object.assign({}, keep, { enabled: true, maxAnchors: 4 }));
        try {
          WA.store.transact(function (d) { d.offlineTick = { anchors: [], batches: [], skips: [], lastSettledAt: null, rounds: 0 }; }, 'reject-witness:v2151-offline-cap-reset');
          for (let i = 0; i < 4; i++) Ot.anchor('__rw2151_' + i, { kind: 'task' });
          return [Ot.anchor('__rw2151_over', { kind: 'pact' }).reason];
        } finally { Ot.setSettings(keep); }
      });
      want('unknown-anchor', 'offlineTick.release：释放不存在的记忆锚明确拒收（v2.151.0 RX2）');
      trip('unknown-anchor', function () { return [Ot.release('__rw2151_missing').reason]; });
      want('no-elapsed', 'offlineTick.tick：离线间隔为零时不伪装为一次结算（v2.151.0 RX2）');
      trip('no-elapsed', function () {
        Ot.setSettings(Object.assign({}, Ot.getSettings(), { enabled: true }));
        const d = { offlineTick: { anchors: [], batches: [], skips: [], lastSettledAt: 1700000000000, rounds: 0 } };
        return [Ot.tick(d, { now: 1700000000000 }).reason];
      });
      want('too-short', 'offlineTick.tick：低于 minGapMs 的短间隔与零间隔分开归因（v2.151.0 RX2）');
      trip('too-short', function () {
        const keep = Ot.getSettings(); Ot.setSettings(Object.assign({}, keep, { enabled: true, minGapMs: 1000 }));
        try { const d = { offlineTick: { anchors: [], batches: [], skips: [], lastSettledAt: 1700000000000, rounds: 0 } }; return [Ot.tick(d, { now: 1700000000500 }).reason]; }
        finally { Ot.setSettings(keep); }
      });
      want('no-batch', 'offlineTick.summary：尚无离线批次时拒绝伪造空摘要（v2.151.0 RX2）');
      trip('no-batch', function () {
        WA.store.transact(function (d) { d.offlineTick = { anchors: [], batches: [], skips: [], lastSettledAt: null, rounds: 0 }; }, 'reject-witness:v2151-offline-summary-reset');
        return [Ot.summary().reason];
      });
      want('apply-throw', 'offlineTick.tick：逐轮推演回调异常如实记入故障读数（v2.151.0 RX2）');
      trip('apply-throw', function () {
        const d = { offlineTick: { anchors: [], batches: [], skips: [], lastSettledAt: 1700000000000, rounds: 0 } };
        Ot.tick(d, { now: 1700000000000 + 3600000, apply: function () { throw new Error('controlled witness'); } });
        return Object.keys(Ot.stat().faults || {}).filter(function (k) { return k === 'apply-throw' && Ot.stat().faults[k] > 0; });
      });
      want('no-far', 'farfield.tick：没有登记远方地区时不虚构脉搏（v2.151.0 RX3）');
      trip('no-far', function () {
        const keep = Ff.getSettings(); Ff.setSettings(Object.assign({}, keep, { enabled: true }));
        try { WA.region.setSettings({ enabled: true }); WA.store.transact(function (d) { d.region = { places: [], events: [] }; }, 'reject-witness:v2151-far-reset');
          const d = { farfield: { pulses: [], pending: [], heard: [], lastTickAt: 1700000000000, rounds: 0 } };
          return [Ff.tick(d, { now: 1700000000000 + 86400000 }).reason]; }
        finally { Ff.setSettings(keep); }
      });
      want('too-early', 'farfield.deliver：未到路程推算的到期时刻不得提前送达（v2.151.0 RX3）');
      trip('too-early', function () {
        const keep = Ff.getSettings(); Ff.setSettings(Object.assign({}, keep, { enabled: true }));
        try { const d = { farfield: { pulses: [], pending: [{ id: 'rw2151', place: '远方', trend: 'war', at: 2000, dueAt: 9000, delayDays: 1, deliveredAt: 0 }], heard: [], lastTickAt: 1, rounds: 0 } }; return [Ff.deliver(d, { now: 8000 }).reason]; }
        finally { Ff.setSettings(keep); }
      });
      want('unknown-pulse', 'farfield.settlePulse：地点脉搏不存在时拒绝沉积（v2.151.0 RX3）');
      trip('unknown-pulse', function () { return [Ff.settlePulse('rw2151-no-pulse').reason]; });
      want('sediment-absent', 'farfield.settlePulse：明确挂号的沉积消费者缺席时如实拒绝（v2.151.0 RX3）');
      trip('sediment-absent', function () {
        const keep = Ff.getSettings(), old = WA.sediment; Ff.setSettings(Object.assign({}, keep, { enabled: true }));
        try { WA.store.transact(function (d) { d.farfield = { pulses: [{ id: 'rw2151-pulse', place: '远方', trend: 'war', label: '兵戈', at: 1, sedimentPending: true }], pending: [], heard: [], lastTickAt: 1, rounds: 0 }; }, 'reject-witness:v2151-sediment-seed');
          WA.sediment = null; return [Ff.settlePulse('rw2151-pulse').reason]; }
        finally { WA.sediment = old; Ff.setSettings(keep); }
      });
      want('unknown-message', 'farfield.relayToRumor：在途或不存在的消息不能转交传闻链（v2.151.0 RX3）');
      trip('unknown-message', function () { return [Ff.relayToRumor('rw2151-unheard', { factKey: 'rw2151-fact' }).reason]; });
      want('rumor-absent', 'farfield.relayToRumor：已有听闻但 rumor 消费者缺席时明确拒绝（v2.151.0 RX3）');
      trip('rumor-absent', function () {
        const keep = Ff.getSettings(), old = WA.rumor; Ff.setSettings(Object.assign({}, keep, { enabled: true }));
        try { WA.store.transact(function (d) { d.farfield = { pulses: [], pending: [], heard: [{ id: 'rw2151-heard', place: '远方', trend: 'war', at: 1, deliveredAt: 2, said: '兵戈', distorted: true }], lastTickAt: 1, rounds: 0 }; }, 'reject-witness:v2151-rumor-seed');
          WA.rumor = null; return [Ff.relayToRumor('rw2151-heard', { factKey: 'rw2151-fact' }).reason]; }
        finally { WA.rumor = old; Ff.setSettings(keep); }
      });
      Ot.setSettings(keepOt2151);
      Ff.setSettings(keepFf2151);
    }
  }

  // ══ v2.157.0（SP4 + S2）：farfield 新增的四个拒收码 ══
  //   四个都由**真实局面**触发（在途满、转移包超容量、auto 未开、世界钟未设定），
  //   按台账规矩走**可执行见证**、不进基线。桩一律在 finally 里还原；远场桶用前
  //   快照、用后还原 —— 本段跑在真 run.js 里，给后面的段留下一个被改过的世界是越界。
  {
    const Ff = WA.farfield, Rg = WA.region;
    if (Ff && typeof Ff.auto === 'function' && Rg) {
      const keepFf = Ff.getSettings(), keepRg = Rg.getSettings();
      const snap = JSON.parse(JSON.stringify((WA.store.get() || {})));
      const DAY = 86400000;
      try {
        Rg.setSettings({ enabled: true });
        // auto-off：总开关开着而自动门关着 ⇒ 两个码分列（关闭 / 自动未开）
        want('auto-off', 'farfield.auto：总开关开着而自动推进未开 ⇒ 拒收 auto-off（与 disabled 分列：一个是意图，一个是没要求）');
        trip('auto-off', function () {
          Ff.setSettings(Object.assign({}, Ff.getSettings(), { enabled: true, auto: false }));
          const d = {};
          return [Ff.auto(d, { day: 2 }).reason];
        });
        // no-clock：世界钟未设定 ⇒ 不猜日期
        want('no-clock', 'farfield.auto：世界钟未设定 ⇒ 拒收 no-clock（不拿真实时间顶替剧情时间）');
        trip('no-clock', function () {
          Ff.setSettings(Object.assign({}, Ff.getSettings(), { enabled: true, auto: true }));
          WA.store.transact(function (d) { d.clock = { iso: '', label: '', dayIndex: 0, source: 'unset' };
            d.farfield = { pulses: [], pending: [], heard: [], lastTickAt: null, rounds: 0, autoDay: null, autoAt: null, autoReason: '' }; }, 'reject-witness:v2157-noclock');
          const d = {};
          return [Ff.auto(d, {}).reason];
        });
        // 注：farfield 的在途背压用的是 skipped 里的 `why: 'pending-full'`（**不是** `reason:`），
        //   故扫描面本来就不把它算成一个内联拒收码 —— 它由专锁 sp4-s2-v2157 的行为判据锁住；
        //   而 `pending-full` 这个**字符串**另有 inst.js / spotlight.js 的真见证，见基线台账。
        // too-many：转移包整批拒收
        want('too-many', 'farfield.transferPack：一次转述包超过容量 ⇒ 整批拒收 too-many（不做部分交付）');
        trip('too-many', function () {
          Ff.setSettings(Object.assign({}, Ff.getSettings(), { enabled: true, capTransfer: 2 }));
          return [Ff.transferPack({ max: 3 }).reason];
        });
      } finally {
        Ff.setSettings(keepFf); Rg.setSettings(keepRg);
        try { WA.store.transact(function (d) { Object.keys(snap).forEach(function (k) { d[k] = snap[k]; }); }, 'reject-witness:v2157-restore'); } catch (e) {}
      }
    }
  }
  // ══ v2.152.0（RP6+RP7）：面板渲染观测 + 存储水位预测新增码 ══
  //   六个码全部由真实局面触发，按台账规矩走**可执行见证**、**不进基线**：
  //     · ui/render-perf.js（RP6）：unknown-page / pages-full；
  //     · engines/storage-forecast.js（RP7）：no-bytes / non-monotonic /
  //       insufficient-samples / flat-rounds。
  //   两条边界（本段最要紧的判断）：
  //     ① `unknown-page`（页 id 不在白名单）与 `pages-full`（页数到顶）**绝不可合成一个「收不了」**
  //       —— 前者要改调用方传的页名，后者要扩 CAP_PAGES 或分窗；合成即让两种处置在读数上长得一样。
  //     ② `insufficient-samples`（还没攒够样本）与 `flat-rounds`（样本够但解不出斜率）同理，
  //       绝不可合成一个「算不出」—— 前者要等采够，后者是数值退化（判据 `n*sxx - sx*sx === 0`），
  //       处置一个是等、一个是改采样点；合成即让「等下一轮」与「这组样本废了」不可分。
  //   一条如实口径：UI 层模块**不在 run.js 的 LOAD 里**（LOAD 刻意不含 ui/*），故 RP6 两码
  //     与 B6 那五条 UI 码同规格，走 ui-gate-sync.fresh()（真装载 ui/* + mini-DOM）；
  //     RP7 是引擎层（engines/storage-forecast.js 在 LOAD 内），直接用传入的 WA。
  {
    const Sf = WA.storageForecast;
    if (Sf && typeof Sf.sample === 'function') {
      const keepSf = Sf.getSettings();
      Sf.setSettings(Object.assign({}, keepSf, { enabled: true }));
      want('no-bytes', 'storageForecast.sample：store 的体积读数取不到 ⇒ 拒收（不把「量不出来」记成 0 字节）（RP5）');
      trip('no-bytes', function () {
        const old = WA.store;
        try { WA.store = {}; return [Sf.sample(1).reason]; }
        finally { WA.store = old; }
      });
      want('non-monotonic', 'storageForecast.sample：本轮次不大于已入环的末次轮 ⇒ 拒收（序列无序即趋势无意义）（RP5）');
      trip('non-monotonic', function () {
        Sf.reset(); Sf.sample(5);
        return [Sf.sample(3).reason];
      });
      want('insufficient-samples', 'storageForecast.forecast：样本数低于 minSamples ⇒ 拒收（绝不拿两个点外推出「还能玩一万轮」）（RP5）');
      trip('insufficient-samples', function () { Sf.reset(); return [Sf.forecast().reason]; });
      // 数值退化：样本够但最小二乘分母恰为 0（n*sxx - sx*sx === 0）。
      //   造法走**超大轮次 + 可表示步长**：轮数数量级一大，乘积项把差吃掉 ⇒ d 恰为 0。
      //   为什么不用「字节数一直不变」造：那让斜率恰为 0 而 d !== 0 ⇒ 返回 ok:true，是**假见证**
      //   （实测 base=1e16/step=2 与 base=1e15/step=2 都落到那条，只有 step>=8 才真退化）。
      want('flat-rounds', 'storageForecast.forecast：样本够但最小二乘分母为零（数值退化，解不出斜率）⇒ 拒收（RP5）');
      trip('flat-rounds', function () {
        Sf.reset();
        const base = 1e16;
        for (let i = 0; i < 8; i++) { const r = Sf.sample(base + i * 64); if (!r.ok) return []; }
        return [Sf.forecast().reason];
      });
      Sf.reset();
      Sf.setSettings(keepSf);
    }
    // ── ui/render-perf.js（RP4）：两个码只在面板渲染链上产生 ──
    {
      const uiGate2 = require('./ui-gate-sync.js');
      const W3 = uiGate2.fresh().WA;
      const Rp = W3.renderPerf;
      want('unknown-page', 'renderPerf.observe：页 id 不在 WA.ui.pages() 白名单内 ⇒ 拒收并带出允许集（RP4）');
      want('pages-full', 'renderPerf.observe：已观测页数达 CAP_PAGES 上限且是新页 ⇒ 拒收（RP4）');
      if (Rp && typeof Rp.observe === 'function') {
        const keepRp = Rp.getSettings();
        const keepPages = W3.ui && W3.ui.pages;
        Rp.setSettings(Object.assign({}, keepRp, { enabled: true }));
        trip('unknown-page', function () { return [Rp.observe('__rw2152_no_such_page', 1).reason]; });
        // 页数到顶：把页源换成 30 页的探针表 ⇒ CAP_PAGES(24) 之后的新页如实拒收。
        //   为什么打桩是正当的：白名单本来就是**运行时依赖**（WA.ui.pages()），本仓对它的口径是
        //   「读运行时真源、不存副本」——打桩改的是输入面，判据与守卫一行未动。
        trip('pages-full', function () {
          if (!(W3.ui && typeof W3.ui.pages === 'function')) return [];
          const fake = []; for (let i = 0; i < 30; i++) fake.push('__rw2152_p' + i);
          try {
            W3.ui.pages = function () { return fake.slice(); };
            Rp.reset();
            const hit = [];
            for (let i = 0; i < 30; i++) { const r = Rp.observe('__rw2152_p' + i, 1, 1); if (r.reason) hit.push(r.reason); }
            return hit;
          } finally { if (keepPages) W3.ui.pages = keepPages; Rp.reset(); }
        });
        Rp.setSettings(keepRp);
      }
    }
  }
  // ══ v2.153.0（RX5+RX6）：剧情深度仪 + 多结局分支树新增码 ══
  //   四个码全部由真实局面触发，按台账规矩走**可执行见证**、**不进基线**：
  //     · engines/plot-gauge.js（RX5）：无新增未分类码（no-signal / no-reading 已在既有面归位）；
  //     · engines/branch-tree.js（RX6）：no-options / branches-full / not-comparable / rehearsal-absent。
  //   两条边界（本段最要紧的判断）：
  //     ① `no-options`（走法不足两条）与 `branches-full`（节点数到顶）**绝不可合成一个「收不了」**
  //       —— 前者要补走法（一条走法的「分叉」是流水账），后者要扩 maxNodes 或另起一局；
  //       合成即让「这不是分叉」与「这局满了」在读数上长得一样。
  //     ② `not-comparable`（没得比）与「比出来不一样」同理：前者要先把预览钉下来，
  //       后者才是真差异；合成即让「无从判定」冒充「判定为不同」。
  {
    const Bt = WA.branchTree;
    if (Bt && typeof Bt.fork === 'function') {
      const keepBt = Bt.getSettings();
      try {
        Bt.setSettings(Object.assign({}, keepBt, { enabled: true, maxNodes: 40, maxOptions: 6 }));
        want('no-options', 'branchTree.fork：可选走法不足两条 ⇒ 拒收（一条走法的「选择」不是分叉，是流水账）（RX6）');
        trip('no-options', function () {
          return [Bt.fork({ round: 1, prompt: 'rw2153-只有一个走法', options: ['唯一'] }).reason];
        });
        want('branches-full', 'branchTree.fork：节点数达 maxNodes 上限 ⇒ 拒收（长局不许无界膨胀）（RX6）');
        trip('branches-full', function () {
          const keep2 = Bt.getSettings();
          try {
            Bt.setSettings(Object.assign({}, keep2, { enabled: true, maxNodes: 2 }));
            Bt.fork({ round: 1, prompt: 'rw2153-a', options: ['x', 'y'] });
            Bt.fork({ round: 2, prompt: 'rw2153-b', options: ['x', 'y'] });
            return [Bt.fork({ round: 3, prompt: 'rw2153-c', options: ['x', 'y'] }).reason];
          } finally { Bt.setSettings(keep2); }
        });
        want('not-comparable', 'branchTree.replay：该分叉点没有可回放的预览 ⇒ 如实报不可比（不拿旧结论冒充可以回放）（RX6）');
        trip('not-comparable', function () {
          // 不传 steps ⇒ 没有预览（这正是「零自动登记」的日常形态：分叉点记下了，但没预演过）
          const f = Bt.fork({ round: 4, prompt: 'rw2153-没预演过', options: ['甲', '乙'] });
          return [Bt.replay(f.id).reason];
        });
        want('rehearsal-absent', 'branchTree.fork：预演层缺席时如实标 rehearsal-absent（不假装预演过）（RX6）');
        trip('rehearsal-absent', function () {
          const old = WA.rehearsal;
          try {
            WA.rehearsal = null;
            const f = Bt.fork({ round: 5, prompt: 'rw2153-预演层缺席', options: ['甲', '乙'],
              steps: [{ kind: 'wait', who: '甲', ms: 1000 }] });
            return [f.preview && f.preview.reason];
          } finally { WA.rehearsal = old; }
        });
      } finally { Bt.setSettings(keepBt); }
    }
  }
  // ══ v2.154.0（RX4+RX7）：世界联网面 + 世界生态自洽审计新增码 ══
  //   本段与前面各段同规矩：新增的字面量全部由**真实局面**触发，走可执行见证、不进基线。
  //
  //   一条如实边界（本版最要紧的归类判断）：两个新引擎里的「码」其实分属**两个不同家族**——
  //     · 第一家族是**拒收码**（`return { ok:false, reason:'x' }`）：本次 10 个。它们是扫描面的
  //       词法面（`reason: 'x'`）认得的东西，故必须在这里跑出来；
  //     · 第二家族是**审计议题码**（`push('x', cat, row)` 进 issues[]）：本次 7 个
  //       （link-after / clock-backward / schedule-overlap / knowledge-beyond / cause-broken /
  //       orphan-effect / section-failed）。它们是「世界的读数」，不是「接口的拒收」：
  //       调用方拿到的是一张问题清单，其中每条自带码/类别/级别/明细。
  //       两者的处置完全不同（拒收要改调用、议题要改世界），**绝不可为了凑台账把它们合成一类**——
  //       合成就会让「你传错了参数」与「你的世界里前后对不上」在读数上长得一样。
  //       议题码由 tests/eco-audit-v2154.js 的 B7–B16 逐条可执行见证兜底，
  //       并由本版新增的反污染断言钉住「它们不得改走 reason: 通道」（否则会从扫描面漏过去）。
  {
    const Wb = WA.worldBridge;
    if (Wb && typeof Wb.exportLegends === 'function') {
      const keepWb = Wb.getSettings();
      const LEG = [{ kind: 'war', title: 'rw2154大战', summary: '两军对峙三日。', at: 3 },
        { kind: 'crime', title: 'rw2154奇案', summary: '失窃发生在夜半。', at: 5 },
        { kind: 'rise', title: 'rw2154崛起', summary: '他一年之内升到将军。', at: 2 },
        { kind: 'weather', title: '晴', summary: '今日无云。', at: 9 }];
      const putChron = function (rows) {
        WA.store.transact(function (d) {
          d.chronicle = rows;
          d.worldBridge = { legends: [], exported: [], seeds: 0, lastExportAt: null, lastImportAt: null };
        }, 'reject-witness:wb-chron');
      };
      try {
        Wb.setSettings(Object.assign({}, keepWb, { enabled: true, worldTitle: 'rw2154世界', playerName: 'rw2154玩家' }));
        // ① 身份两段缺一即不成签名：半份身份是假判据，故与「没大事可传」分开归因
        want('identity-incomplete', 'worldBridge.exportLegends：身份缺一半 ⇒ 拒收（「不知道你是谁」与「没有大事可传」是两件事）');
        trip('identity-incomplete', function () {
          const keep2 = Wb.getSettings();
          try {
            Wb.setSettings({ playerName: '' });
            return [Wb.exportLegends().reason];
          } finally { Wb.setSettings(keep2); }
        });
        // ② 编年史为空
        want('no-chronicle', 'worldBridge.exportLegends：编年史为空 ⇒ 拒收（推演几轮后才有大事可传）');
        trip('no-chronicle', function () { putChron([]); return [Wb.exportLegends().reason]; });
        // ③ 有编年史但一类大事都没有（与「一条都还没发生」分开）
        want('nothing-to-export', 'worldBridge.exportLegends：一条大事都没沾上三类 ⇒ 拒收（「没发生过大事」不是「读不到世界」）');
        trip('nothing-to-export', function () {
          putChron([{ id: 'w1', kind: 'weather', title: '晴', summary: '无云。', at: 1 }]);
          return [Wb.exportLegends().reason];
        });
        putChron(LEG);
        const pack = Wb.exportLegends().pack;
        // ④ 同签名回灌：硬拒收，**不是**「导入了 0 条」
        want('self-origin', 'worldBridge.importLegends：本世界自己的包回灌 ⇒ 硬拒收（「拒收」退化成「导入 0 条」，就与「别处刚好传了空的」长得一样）');
        trip('self-origin', function () { return [Wb.importLegends(pack).reason]; });
        // ⑤⑥⑦ 坏负载三码彼此**不可合成**：一个要改负载形态、一个要改来源、一个要改去重口径
        want('bad-payload', 'worldBridge.importLegends：legends 不是数组 ⇒ bad-payload（负载形态不对）');
        trip('bad-payload', function () { return [Wb.importLegends({ sig: 'rw2154x', legends: '不是数组' }).reason]; });
        want('no-legends', 'worldBridge.importLegends：legends 是空数组 ⇒ no-legends（来源真的什么都没传）');
        trip('no-legends', function () { return [Wb.importLegends({ sig: 'rw2154y', legends: [] }).reason]; });
        want('nothing-to-import', 'worldBridge.importLegends：整包一条都收不下（档位均不在闭集）⇒ 拒收并如实报剔除数');
        trip('nothing-to-import', function () {
          return [Wb.importLegends({ sig: 'rw2154z', legends: [{ kind: 'zzz', title: 't' }] }).reason];
        });
        // ⑧ 全重复是 ok:true 的**读数**（「都收过」≠「别处什么都没传」）
        want('all-duplicates', 'worldBridge.importLegends：同一包再收一次 ⇒ all-duplicates（ok:true / added:0 的读数，不是坏状态）');
        trip('all-duplicates', function () {
          const p2 = JSON.parse(JSON.stringify(pack));
          p2.sig = 'rw2154dup';
          Wb.setSettings({ maxLegends: 24 });
          const first = Wb.importLegends(p2);
          if (!first.ok) return [];
          return [Wb.importLegends(p2).reason];
        });
        // ⑨ 未知传说：不凭空编一条事实
        want('unknown-legend', 'worldBridge.toRumor：传说 id 不在传说链里 ⇒ 拒收（不替世界编一条事实）');
        trip('unknown-legend', function () { return [Wb.toRumor('lg_rw2154_不存在').reason]; });
      } finally { Wb.setSettings(keepWb); }
    }
  }
  {
    const Ec = WA.ecoAudit;
    if (Ec && typeof Ec.lastSweep === 'function') {
      // ⑩ 从未扫过：**不拿 0 条冒充「干净」**（「没扫」与「扫过没问题」是两件事）
      want('never-swept', 'ecoAudit.lastSweep：本会话从未扫过 ⇒ never-swept（空读数不得冒充「四类都对得上」）');
      trip('never-swept', function () { return [Ec.lastSweep().reason]; });
    }
  }
  // ══ v2.155.0（RX8）：世界生成种子库新增拒收码 ====
  //   本段与前面各段同规矩：新增字面量全部由**真实局面**触发，走可执行见证、不进基线。
  //   一条归类判断：本引擎的八个码里只有四个是**新增字面量**（其余四个 —— disabled /
  //   missing-fields / bad-value / store-unavailable —— 复用既有词表，已在前段见证过，
  //   故不在这里重列：重列会把「一个码只有一个定义处」稀释成两份口径）。
  //   「四张表全空」的见证走**内存桩**（临时把 store.get 换成空对象），
  //   而不去清真实存档 —— 见证不得给后面的段留下一个被清空的世界。
  {
    const Ws = WA.worldSeed;
    if (Ws && typeof Ws.extract === 'function') {
      const keepWs = Ws.getSettings();
      const keepGet = WA.store.get;
      try {
        Ws.setSettings({ enabled: true, libCap: 12 });
        // ① 四张结构表全空 ⇒ 不产空种子
        want('nothing-to-extract', 'worldSeed.extract：势力/关系网/地理/时代四张表全空 ⇒ 拒收（空种子播种出来的是空世界，与「还没开局」不可分）');
        trip('nothing-to-extract', function () {
          const keep = WA.store.get;
          WA.store.get = function () { return {}; };
          try { return [Ws.extract().reason]; } finally { WA.store.get = keep; }
        });
        // 清库并造一个非空榻局（只动结构面，不动进度面）
        WA.store.transact(function (d) {
          d.worldSeed = { library: [], seq: 0 };
          d.evolution = Object.assign({}, d.evolution, { factions: [
            { id: 'f1', name: 'rw2155甲势力', power: 30 }] });
          d.world = Object.assign({}, d.world, { places: [{ id: 'pl1', name: 'rw2155甲城' }], roads: [{ id: 'r1' }] });
          d.background = Object.assign({}, d.background, { text: 'rw2155乱世之初。' });
        }, 'reject-witness:ws-reset');
        Ws.extract();
        // ② 同一结构存第二次：去重靠签名、不靠名字
        want('duplicate-seed', 'worldSeed.save：同签名（换个名字仍是同一榻局）存第二次 ⇒ 拒收并给出已有 id —— 库不是存档格，重复结构再多也只是噪声');
        trip('duplicate-seed', function () {
          const first = Ws.save('rw2155甲', 'other');
          if (!first.ok) return [];
          return [Ws.save('rw2155换名同榻局', 'other').reason];
        });
        // ③ 库满：不静默挤掉旧种子
        want('library-full', 'worldSeed.save：库达上限 ⇒ 拒收并给出 cap（不静默挤掉旧种子 —— 旧种子挤掉的代价是玩家自己不知道）');
        trip('library-full', function () {
          const put = function (nm) {
            WA.store.transact(function (d) {
              d.evolution = Object.assign({}, d.evolution, { factions: [{ id: 'f1', name: nm, power: 30 }] });
            }, 'reject-witness:ws-bones2');
            Ws.extract();
            return Ws.save(nm, 'other');
          };
          Ws.setSettings({ libCap: 2 });
          const b = put('rw2155乙势力');
          if (!b.ok) return [];            // 库内 2 个，到顶
          const c = put('rw2155丙势力');
          return [c.reason];
        });
        // ④ 未知种子：不凭空造一个
        want('unknown-seed', 'worldSeed.get / drop：种子 id 不在库里 ⇒ 拒收（不凭空造一个种子出来，也不假装删掉了）');
        trip('unknown-seed', function () {
          return [Ws.get('ws_rw2155_exists_not').reason, Ws.drop('ws_rw2155_exists_not').reason];
        });
      } finally { WA.store.get = keepGet; Ws.setSettings(keepWs); }
    }
  }
  // ── v2.568.0（引擎深度两条主线）：世界钟推进器的四态（reject-v2780 新增三条码）──
  //   口径同 worldMinutes：不知道上一拍在哪，就不把未知长度当成事实。
  //   三条码全部由真 API 跑出来（不靠桩）：换存档对钟 ⇒ first-tick；钟没动 ⇒ no-advance；
  //   钟真前进 ⇒ advanced。时钟在用前快照、用后还原（不给后面的段留下被改过的世界）。
  {
    const MC = WA.metabolismClock, Pt560 = WA.playtime;
    if (MC && typeof MC.worldTick === 'function' && Pt560 && typeof Pt560.worldMinutes === 'function') {
      const keepClock = JSON.parse(JSON.stringify((WA.store.get() || {}).clock || {}));
      try {
        WA.store.transact(function (d) {
          d.clock = { iso: '', label: '第3日·正午', dayIndex: 2, source: 'user' };
        }, 'reject-witness:wt-clock');
        want('first-tick', 'metabolismClock.worldTick：换存档 / 手动对钟后 rebaseline ⇒ 只重设基准、不补算未知时长');
        trip('first-tick', function () { return [MC.worldTick({ rebaseline: true }).reason]; });
        want('no-advance', 'metabolismClock.worldTick：世界钟没前进 ⇒ 拒收 no-advance（不把零时长当推进）');
        trip('no-advance', function () { return [MC.worldTick().reason]; });
        want('advanced', 'metabolismClock.worldTick：世界钟真前进 ⇒ 按小时推进已登记角色（advanced）');
        trip('advanced', function () {
          WA.store.transact(function (d) {
            d.clock = Object.assign({}, d.clock, { label: '第4日·正午', dayIndex: 3 });
          }, 'reject-witness:wt-adv');
          return [MC.worldTick().reason];
        });
      } finally {
        WA.store.transact(function (d) { d.clock = keepClock; }, 'reject-witness:wt-restore');
      }
    }
  }

  // ── v2.156.0（SP1 + S1）：playtime 与 offline-return 的**新增**拒收码 ──
  //   与前面各段同规矩：新增字面量全部由**真实局面**触发，不进基线。
  //   几条只能用内存桩造前提（「换个聊天」「存储面抛错」这类局面在单进程里造不出来），
  //   桩一律在 finally 里还原，且**批次账与注入现场用前先快照、用后还原** ——
  //   本段跑在真 run.js 的第 12 面位置，给后面的段留下一个被改过的世界是越界。
  {
    const Pt = WA.playtime, Or = WA.offlineReturn, Ot = WA.offlineTick;
    if (Pt && Or && Ot) {
      const keepLa = Pt.lastActive, keepChatId = WA.store.chatId, keepMark = Ot.markConsumed;
      const keepPtCfg = Pt.getSettings(), keepOtCfg = Ot.getSettings(), keepOrCfg = Or.getSettings();
      const snap = JSON.parse(JSON.stringify((WA.store.get() || {})));
      /** 造一批待判的账 + 本轮注入现场（用完还原）。 */
      function putBatch(consumedAt, sources) {
        WA.store.transact(function (d) {
          d.offlineTick = Object.assign({}, d.offlineTick, {
            anchors: [], skips: [], rounds: 2, lastSettledAt: 1000,
            batches: [{ from: 1, to: 2, elapsedMs: 7200000, rounds: 2, protectedRows: 0, applied: true, at: 2, consumedAt: consumedAt }]
          });
          d.lastInjection = { at: 3, sources: sources, injected: 1, len: 1, mainCount: 1 };
        }, 'reject-witness:or-batch');
      }
      try {
        Pt.setSettings({ enabled: true });
        Ot.setSettings({ enabled: true });
        Or.setSettings({ enabled: true });

        want('no-baseline', 'playtime.lastActive：这个聊天从没记过活动基准 ⇒ 拒收 no-baseline（「没记过」不等于「你走了零秒」）');
        trip('no-baseline', function () { return [Pt.lastActive('rw2156_no_such_chat').reason]; });

        want('first-baseline', 'offlineReturn.recover：没有活动基准 ⇒ 只落两本账的起点、不结算（first-baseline）');
        trip('first-baseline', function () {
          Pt.lastActive = function () { return { ok: false, reason: 'no-baseline', chatId: 'rw2156' }; };
          try { return [Or.recover({ now: Date.now() }).reason]; } finally { Pt.lastActive = keepLa; }
        });

        want('first', 'offlineReturn.recover：offlineTick 侧也没有结算点 ⇒ 只落基准（first）—— 「不知道你走了多久」≠「你走了零秒」');
        trip('first', function () {
          WA.store.transact(function (d) {
            d.offlineTick = { anchors: [], batches: [], skips: [], lastSettledAt: null, rounds: 0 };
          }, 'reject-witness:or-first');
          Pt.lastActive = function () { return { ok: true, chatId: 'rw2156', at: Date.now() - 3600000, ageMs: 3600000, updates: 1, firstAt: 0 }; };
          try { return [Or.recover({ now: Date.now() }).reason]; } finally { Pt.lastActive = keepLa; }
        });

        want('backward', 'offlineReturn.recover：now 早于活动基准（时钟回拨 / 同刻重入）⇒ 拒收 backward（不把负时长当 0）');
        trip('backward', function () {
          Pt.lastActive = function () { return { ok: true, chatId: 'rw2156', at: Date.now() + 1000, ageMs: 0, updates: 1, firstAt: 0 }; };
          try { return [Or.recover({ now: Date.now() }).reason]; } finally { Pt.lastActive = keepLa; }
        });

        want('stale-chat', 'offlineReturn.recover：进门到真跑之间换了聊天 ⇒ 拒收 stale-chat（别人的票据推不了这个世界的演）');
        trip('stale-chat', function () {
          let n = 0;
          Pt.lastActive = function () { return { ok: true, chatId: 'rw2156', at: Date.now() - 3600000, ageMs: 3600000, updates: 1, firstAt: 0 }; };
          WA.store.chatId = function () { n++; return n === 1 ? 'rw2156_A' : 'rw2156_B'; };
          try { return [Or.recover({ now: Date.now() }).reason]; }
          finally { Pt.lastActive = keepLa; WA.store.chatId = keepChatId; }
        });

        want('stale-baseline', 'offlineReturn.recover：事务内复核发现结算点已被前移（并发的第二次恢复）⇒ 拒收 stale-baseline（宁可什么都不做，也不把同一段离线推两遍）');
        trip('stale-baseline', function () {
          let inner = null;
          WA.store.transact(function (d) {
            d.offlineTick = Object.assign({}, d.offlineTick, { lastSettledAt: 1000 });
            Pt.lastActive = function () { return { ok: true, chatId: 'rw2156', at: Date.now() - 7200000, ageMs: 7200000, updates: 1, firstAt: 0 }; };
            d.offlineTick.lastSettledAt = 1001;
            try { inner = Or.recover({ now: Date.now() }); } finally { Pt.lastActive = keepLa; }
            return true;
          }, 'reject-witness:or-race');
          return [inner && inner.reason];
        });

        want('not-injected', 'offlineReturn.consume：这一轮真落地的源里没有本模块那一源 ⇒ 拒收 not-injected 且**不记消费**（宁可多注入一次，也不把没发生的事记成发生）');
        trip('not-injected', function () {
          putBatch(null, ['世界状态']);
          return [Or.consume().reason];
        });

        want('already-consumed', 'offlineReturn.consume：这一批早已经被消费过 ⇒ 幂等返回 already-consumed（重试不该把它记成两次消费）');
        trip('already-consumed', function () {
          putBatch(5, ['你不在时']);
          return [Or.consume().reason];
        });

        want('consume-failed', 'offlineReturn.consume：账口抛错 ⇒ 如实归因 consume-failed（消费面故障与被消费不该同形）');
        trip('consume-failed', function () {
          putBatch(null, ['你不在时']);
          Ot.markConsumed = function () { throw new Error('rw2156-stub'); };
          try { return [Or.consume().reason]; } finally { Ot.markConsumed = keepMark; }
        });
      } finally {
        Pt.lastActive = keepLa; WA.store.chatId = keepChatId; Ot.markConsumed = keepMark;
        Pt.setSettings(keepPtCfg); Ot.setSettings(keepOtCfg); Or.setSettings(keepOrCfg);
        WA.store.transact(function (d) {
          d.offlineTick = snap.offlineTick;
          d.lastInjection = snap.lastInjection;
        }, 'reject-witness:or-restore');
      }
    }
  }

  // ══ v2.158.0（S3）：world-seed 的转移包 / 空新局初始化新增码 ══
  //   九个码全部由**真实局面**触发（包形状坏、格式版本旧、白名单外键、空种子、签名格式坏、
  //   包超容量、目标非空、无预览、重复确认），故按台账规矩走**可执行见证**、不进基线。
  //   两条边界（本段最要紧的判断）：
  //     ① `pack-too-big` 与 `library-full` 绝不可合成一个「收不下」—— 前者要重打包（内容超限），
  //        后者要清库或扩 cap（容量到顶）；合成即让两种处置在读数上长得一样。
  //     ② `no-preview`（没预览过）与 `already`（装过了）绝不可合成一个「不能再确认」——
  //        前者要补 initPreview()，后者是幂等成功（ok:true，不是拒收）；合成会把
  //        「照做了但顺序错」与「已经成功过」变成同一个读数。
  //   本段只读/只写 worldSeed 自己那一格与 meta.initFrom；桩一律在 finally 还原。
  {
    const Ws = WA.worldSeed;
    if (Ws && typeof Ws.importPack === 'function' && typeof Ws.initPreview === 'function') {
      const keepCfg = Ws.getSettings();
      const snap = JSON.parse(JSON.stringify((WA.store.get() || {})));
      // 空新局宿主：S3 的预览/确认只作用于空世界，故先把世界清成「骨架默认」。
      function blank() {
        WA.store.transact(function (d) {
          d.people = {}; d.currents = []; d.chronicle = []; d.worldFacts = []; d.echoes = [];
          d.world = { places: [], roads: [], blocks: [] };
          d.evolution = Object.assign({}, d.evolution, { factions: [], round: 0 });
          d.meta = {}; d.background = { text: '' }; d.clock = { label: '', source: 'unset' };
          d.branch = null;
        }, 'reject-witness:v2158-blank');
      }
      // 一枚合法种子（够小，能过 pack-too-big 之前的各道门）。
      const okSeed = { ver: 1, sig: '0a0b0c0d', at: 1,
        powers: [{ name: '见证甲势力', weight: 30 }],
        network: { nodes: ['见证甲', '见证乙'], edges: [['见证甲', '见证乙', 'near']] },
        geo: { places: ['见证甲城'], roads: 1 },
        era: { title: '见证之世', label: '见证历', note: '见证乱世之初。' } };
      function packOf(sd, packVer) {
        return { packVer: packVer === undefined ? 1 : packVer, chatId: 'witness-src',
          at: 1, counts: {}, name: '见证包', tags: ['other'], seed: sd };
      }
      try {
        Ws.setSettings(Object.assign({}, keepCfg, { enabled: true, libCap: 12 }));
        blank();
        WA.store.transact(function (d) { d.worldSeed = { library: [], seq: 0 }; }, 'reject-witness:v2158-clear');

        // ── 包形状坏 ──
        want('bad-pack', 'worldSeed.importPack：包不是对象（null / 数组 / 字符串）⇒ 拒收 bad-pack（不把「不是包」当「空包」收下）');
        trip('bad-pack', function () {
          return [Ws.importPack(null).reason, Ws.importPack([]).reason, Ws.importPack('x').reason];
        });
        want('bad-pack', 'worldSeed.importPack：包是对象但缺 seed 字段 ⇒ 同一个 bad-pack（形状缺件，与「不是对象」同处置：重打包）');
        trip('bad-pack', function () { return [Ws.importPack({ packVer: 1 }).reason]; });

        // ── 格式版本旧 ──
        want('bad-pack-ver', 'worldSeed.importPack：包格式版本与支持的 PACK_VER 不符 ⇒ 拒收 bad-pack-ver（带 supported）—— 「包是好的只是旧」与「包是坏的」处置不同（等迁移器 vs 重打包）');
        trip('bad-pack-ver', function () { return [Ws.importPack(packOf(okSeed, 99)).reason]; });

        // ── 白名单外的键 ──
        want('bad-seed-keys', 'worldSeed.importPack：种子里出现白名单外的键 ⇒ 拒收 bad-seed-keys（带 extra）—— 不认识的键 = 未来格式或恶意载荷，静默收下等于把「不确定能装」伪装成「装下了」');
        trip('bad-seed-keys', function () {
          const bad = Object.assign({}, okSeed, { chronicle: [{ id: 'ch1' }] });
          return [Ws.importPack(packOf(bad)).reason];
        });

        // ── 空种子 ──
        want('empty-seed', 'worldSeed.importPack：四结构面（势力 / 节点 / 地名 / 时代标题）全空 ⇒ 拒收 empty-seed（空种子播出来的是空世界，与「还没开局」在读数上不可分）');
        trip('empty-seed', function () {
          const empty = { ver: 1, sig: '0a0b0c0d', at: 1, powers: [], network: { nodes: [], edges: [] }, geo: { places: [], roads: 0 }, era: {} };
          return [Ws.importPack(packOf(empty)).reason];
        });

        // ── 签名格式坏 ──
        want('bad-sig', 'worldSeed.importPack：签名不是 8 位十六进制 ⇒ 拒收 bad-sig（带 got）—— 签名是去重的唯一依据，格式坏即无法判重');
        trip('bad-sig', function () {
          const bad = Object.assign({}, okSeed, { sig: 'ZZZ' });
          return [Ws.importPack(packOf(bad)).reason];
        });

        // ── 包超容量（导入侧）──
        want('pack-too-big', 'worldSeed.importPack：包内任一面超过容量界限（powers 24 / nodes 60 / edges 120 / places 40）⇒ 整批拒收 pack-too-big（带 counts 与 limits）—— 不做部分交付');
        trip('pack-too-big', function () {
          const big = Object.assign({}, okSeed, { powers: new Array(25).fill(0).map(function (_, i) { return { name: 'p' + i, weight: 1 }; }) });
          return [Ws.importPack(packOf(big)).reason];
        });

        // ── 包超容量（转移侧）──
        //   为什么单独见证：导入侧的门在**包**上，转移侧的门在**库里的种子**上（防被改大 / 未来格式）。
        //   活世界造不出 >24 势力（extract 侧已 slice(0,24)），故直接往库里注入一枚超限种子。
        want('pack-too-big', 'worldSeed.transferPack：库里那枚种子任一面超限 ⇒ 拒收 pack-too-big —— 门防的是「库里的种子被改大 / 未来格式」，不是活世界（活世界在提取侧已被截断）');
        trip('pack-too-big', function () {
          WA.store.transact(function (d) {
            d.worldSeed = { library: [{ id: 'ws_witness_over', name: '超限种子', tags: [], at: 1,
              seed: { ver: 1, sig: 'aabbccdd', at: 1,
                powers: new Array(25).fill(0).map(function (_, i) { return { name: 'p' + i, weight: 1 }; }),
                network: { nodes: [], edges: [] }, geo: { places: [], roads: 0 }, era: { title: 'T' } } }], seq: 1 };
          }, 'reject-witness:v2158-over');
          return [Ws.transferPack('ws_witness_over').reason];
        });

        // ── 目标非空 ──
        want('not-empty', 'worldSeed.initPreview：目标世界非空（带 what 清单）⇒ 拒收 not-empty —— 种子初始化只作用于空新局，不覆盖既有存档');
        trip('not-empty', function () {
          WA.store.transact(function (d) {
            d.people = { p1: { id: 'p1', name: '既有的人', profile: null } };
          }, 'reject-witness:v2158-nonempty');
          return [Ws.initPreview('ws_witness_over').reason];
        });
        blank();
        WA.store.transact(function (d) { d.worldSeed = { library: [], seq: 0 }; }, 'reject-witness:v2158-clear2');
        const im = Ws.importPack(packOf(okSeed));
        if (!im.ok) throw new Error('见证前提未建立：合法包导入失败 ' + JSON.stringify(im));

        // ── 无预览 ──
        want('no-preview', 'worldSeed.initConfirm：没预览过就直接确认 ⇒ 拒收 no-preview（带 hint）—— 「没预览过」与「装过了」（already，ok:true）绝不可同形：前者要补 initPreview()，后者是幂等成功');
        trip('no-preview', function () { return [Ws.initConfirm().reason]; });

        // ── 重复确认 ──
        want('already', 'worldSeed.initConfirm：目标世界已带 meta.initFrom ⇒ 返回 already（ok:true 幂等，不是拒收）—— 确认后 _pending 已消费清空，再确认若先查 _pending 会误报 no-preview');
        trip('already', function () {
          const pv = Ws.initPreview(im.id);
          if (!pv.ok) throw new Error('见证前提未建立：预览失败 ' + JSON.stringify(pv));
          const c1 = Ws.initConfirm();
          if (!c1.ok) throw new Error('见证前提未建立：首次确认失败 ' + JSON.stringify(c1));
          return [Ws.initConfirm().reason];
        });
      } finally {
        try { Ws.setSettings(keepCfg); } catch (e0) {}
        try {
          WA.store.transact(function (d) {
            Object.keys(d).forEach(function (k) { delete d[k]; });
            Object.keys(snap).forEach(function (k) { d[k] = snap[k]; });
          }, 'reject-witness:v2158-restore');
        } catch (e2) {}
      }
    }
  }

  // ══ v2.160.0（TP4）：跨引擎提交契约 + 异步归属票据新增拒收码 ════
  //   本段与前面各段同规矩：新增字面量全部由**真实局面**触发，走可执行见证、不进基线。
  //   分两组：
  //     A 组 core/commit.js（九个新码）—— 这一层此前**零见证零基线**，属「静默新增码」，
  //       正是本面门禁要拦的形态。
  //     B 组 TP1/TP2 遗留 —— store 的异步归属票据三码 + world-seed 的票据失效码。
  //       为什么此前没有见证：TP1/TP2 落地时本门禁的 base 里没有它们，而它们又不在
  //       见证表里 ⇒ 一直是 unclassified。本轮一并补齐（不留「下一版再说」）。
  {
    const Cm = WA.commit;
    if (Cm && typeof Cm.begin === 'function') {
      // ── A1 缺参：链与副作用都必须是真对象/真函数 ──
      want('bad-chain', 'commit.commit / flush / retryEffects：链参数缺失或非对象 ⇒ 拒收 bad-chain（三条入口同一口径，不各自造一个码）');
      trip('bad-chain', function () {
        return [Cm.commit(null, function () {}).reason, Cm.flush(null).reason, Cm.retryEffects(null).reason];
      });
      want('bad-defer', 'commit.defer：副作用不是函数 ⇒ 拒收 bad-defer（登记一个不可执行的东西等于把「事务后要做什么」变成空承诺）');
      trip('bad-defer', function () { return [Cm.defer(null, 'k', null).reason]; });
      want('missing-opid', 'commit.settle / replay：操作号为空 ⇒ 拒收 missing-opid（没有 opId 就没有「这一笔」可言，凭空键去重会把不同操作认成同一笔）');
      trip('missing-opid', function () { return [Cm.settle('', {}).reason, Cm.replay('').reason]; });
      want('no-receipt', 'commit.replay：该 opId 从未提交过 ⇒ 拒收 no-receipt（「没提交过」与「提交过但归档没了」不可同形）');
      trip('no-receipt', function () { return [Cm.replay('tp4w-never-committed').reason]; });
      // v2.216.0（优化 Q7）：**凭据摘要面**新增的拒收码 —— 提交过、但完整回执已按 cap
      //   环形挤出 ⇒ 答 `archived`，**不答** `no-receipt`。
      //   为什么必须给可执行见证（而不是登记进 base）：它正是 Q7 要治的那个形态 ——
      //   「做过但回执被回收」与「从未做过」如果同形，长局里同一笔会被再排一次队。
      //   见证手法：连提 71 笔（> LIMITS.RECEIPTS=64）⇒ 最早那笔的完整回执被挤出、
      //   凭据落进 commit.digests；此时 replay 首笔必答 archived（而 replay 未提交过的仍答 no-receipt）。
      want('archived', 'commit.replay：该 opId 提交过、但完整回执已按 cap 环形挤出 ⇒ 答 archived（凭据留在摘要台账，「做过」与「从未做过」不同形）');
      trip('archived', function () {
        const first = 'tp4w-arch-0';
        const b0 = Cm.begin(first);
        if (!b0 || !b0.ok) return [];
        const c0 = Cm.commit(b0.chain, function (d) { d.__arch0 = { n: 1 }; });
        if (!c0 || !c0.ok) return [];
        for (let i = 1; i <= 70; i++) {
          const b = Cm.begin('tp4w-arch-' + i);
          if (!b || !b.ok) continue;
          Cm.commit(b.chain, function (d) { d['__arch' + i] = { n: 1 }; });
        }
        return [Cm.replay(first).reason];
      });
      // ── A2 容量：副作用登记数达上限 ──
      want('deferred-full', 'commit.defer：单链副作用登记数达 LIMITS.DEFERRED ⇒ 拒收并给出 pending —— 无上限的待办列表等于把「事务后要做什么」变成不可预期的长尾');
      trip('deferred-full', function () {
        const b = Cm.begin('tp4w-deferfull');
        if (!b.ok) return [];
        for (let i = 0; i < 40; i++) Cm.defer(b.chain, 'k' + i, function () { return true; });
        return [Cm.defer(b.chain, 'overflow', function () { return true; }).reason];
      });
      // ── A3 幂等：提交过之后同键再开 ──
      want('duplicate-op', 'commit.begin：同一 opId 已有**落盘回执** ⇒ 拒收 duplicate-op 并回原回执（跨刷新可判，不靠进程态在册表）');
      trip('duplicate-op', function () {
        const b = Cm.begin('tp4w-dup');
        if (!b.ok) return [];
        const r = Cm.commit(b.chain, function (d) { d.__zz = { n: 1 }; });
        if (!r.ok) return [];
        return [Cm.begin('tp4w-dup').reason];
      });
      // ── A4 提交失败：存储面写不动 ──
      want('settle-failed', 'commit.settle：事务外补记回执时写盘失败 ⇒ 拒收 settle-failed（如实报「补账没成功」，不粉饰成 ok）');
      trip('settle-failed', function () {
        const keep = WA.store.transact;
        WA.store.transact = function () { return { ok: false, error: new Error('tp4w-write-fail') }; };
        try { return [Cm.settle('tp4w-settle', { site: 'probe' }).reason]; }
        finally { WA.store.transact = keep; }
      });
      // ── A5 嵌套：commit 被嵌在别人的 mutator 里（v2.185.0 计划 O2 补的见证）──
      want('nested-deferred', 'commit.commit：被嵌在别人的 mutator 里（transact 走嵌套分支 ⇒ deferred:true）⇒ 拒收 nested-deferred 且 written:false —— 旧版此时照报「已提交」，而它其实随外层事务，外层一被拒就什么都没落');
      trip('nested-deferred', function () {
        const b = Cm.begin('tp4w-nested');
        if (!b.ok) return [];
        let seen = null;
        WA.store.transact(function (d) {
          const r = Cm.commit(b.chain, function (dd) { dd.__zzN = { n: 1 }; });
          seen = r && r.reason;
        });
        return [seen];
      });
    }
  }
  // ── B 组：store 的异步归属票据（TP1/TP2 落地，本轮补见证）──
  {
    const St = WA.store;
    if (St && typeof St.claimAsync === 'function' && typeof St.settleAsync === 'function') {
      const host = global.SillyTavern.getContext();
      const keepChat = host.chatId, keepMeta = host.chatMetadata;
      try {
        // ── B1 跨聊天：A 取票 → 切到 B → 结算 ──
        want('foreign-chat', 'store.settleAsync：请求发出后已切换聊天 ⇒ 拒收 foreign-chat 并带出「从哪来到哪去」（A 的预览/响应不得落到 B）');
        trip('foreign-chat', function () {
          host.chatId = 'tp4w_chatA'; host.chatMetadata = {}; St.init();
          const tk = St.claimAsync('tp4w');
          if (!tk || !tk.ok) return [];
          host.chatId = 'tp4w_chatB'; host.chatMetadata = {}; St.init();
          return [St.settleAsync(tk.ticket, { site: 'tp4w' }).reason];
        });
        // ── B2 纪元：同聊天重载（store.init）后结算 ──
        want('stale-epoch', 'store.settleAsync：同聊天但纪元已推进（重载/重新 init）⇒ 拒收 stale-epoch —— 内存里那些「请求发出时的现场」已经不是同一份了');
        trip('stale-epoch', function () {
          host.chatId = 'tp4w_epoch'; host.chatMetadata = {}; St.init();
          const tk = St.claimAsync('tp4w');
          if (!tk || !tk.ok) return [];
          St.init();
          return [St.settleAsync(tk.ticket, { site: 'tp4w' }).reason];
        });
        // ── B3 读集版本：调用方显式要求严格时才拒（默认只记账 —— 见 store 常量段）──
        want('stale-rev', 'store.settleAsync（strictRev）：世界已确认读集版本被推进且调用方要求严格 ⇒ 拒收 stale-rev —— 默认只记账（「无关更新不该让所有结论饿死」），严格档是调用方的显式选择');
        trip('stale-rev', function () {
          host.chatId = 'tp4w_rev'; host.chatMetadata = {}; St.init();
          const tk = St.claimAsync('tp4w');
          if (!tk || !tk.ok) return [];
          WA.store.transact(function (d) { d.__zz = { n: 99 }; }, 'tp4w:write');
          return [St.settleAsync(tk.ticket, { site: 'tp4w', strictRev: true }).reason];
        });
      } finally {
        try { host.chatId = keepChat; host.chatMetadata = keepMeta; St.init(); } catch (e0) {}
      }
    }
  }
  // ── B4：world-seed 的票据失效码（TP1 落地，本轮补见证）──
  {
    const Ws = WA.worldSeed;
    if (Ws && typeof Ws.initPreview === 'function' && typeof Ws.initConfirm === 'function'
        && WA.store && typeof WA.store.dropAsync === 'function') {
      want('pending-mismatch', 'worldSeed.initConfirm：预览票据已不在册（过期 / 被挤出 / 已被消费）⇒ 拒收 pending-mismatch 并给出「重新预览」提示 —— 它与 no-preview（从没预览过）绝不可同形：前者要重预览，后者要补预览');
      trip('pending-mismatch', function () {
        const snap = JSON.parse(JSON.stringify(WA.store.get() || {}));
        const keepCfg = Ws.getSettings();
        try {
          Ws.setSettings({ enabled: true });
          // 造一个空新局 + 一枚可预览的种子
          WA.store.transact(function (d) {
            d.people = {}; d.currents = []; d.chronicle = []; d.worldFacts = []; d.echoes = [];
            d.world = { places: [], roads: [], blocks: [] };
            d.evolution = Object.assign({}, d.evolution, { factions: [], round: 0 });
            d.meta = {}; d.background = { text: '' }; d.clock = { label: '', source: 'unset' };
            d.branch = null;
            d.worldSeed = { library: [{ id: 'ws_tp4w', name: '票据见证种子', tags: [], at: 1,
              seed: { ver: 1, sig: 'a1b2c3d4', at: 1, powers: [{ name: '见证势力', weight: 30 }],
                network: { nodes: [], edges: [] }, geo: { places: ['见证城'], roads: 0 }, era: { title: '见证之世' } } }], seq: 1 };
          }, 'reject-witness:tp4w-seed');
          const pv = Ws.initPreview('ws_tp4w', 0);
          if (!pv.ok || !pv.ticket) return [];
          // 把票从在册表里丢掉（模拟过期/被挤出）——「计划还在，票没了」
          WA.store.dropAsync(pv.ticket);
          return [Ws.initConfirm().reason];
        } finally {
          try { Ws.setSettings(keepCfg); } catch (e1) {}
          try {
            WA.store.transact(function (d) {
              Object.keys(d).forEach(function (k) { delete d[k]; });
              Object.keys(snap).forEach(function (k) { d[k] = snap[k]; });
            }, 'reject-witness:tp4w-restore');
          } catch (e2) {}
        }
      });
    }
  }

  // ── v2.161.0（TP3）：页面恢复入口的**合并窗** ──
  //   本码的特殊之处：它的执行点在 recover 内部（页面入口与总线订阅共用同一道判定），
  //   所以见证必须经**真 API** 造出「同一次回前台连发两拍」的局面 —— 不能只调一个内部函数。
  //   第一拍刻意选**零写入**的路径（时钟回拨 ⇒ backward，早退发生在任何 base 落盘与事务之前），
  //   于是本见证不需要快照/还原世界 ——改动世界的见证要自己负责把世界放回去，此处刻意避开。
  {
    const Or = WA.offlineReturn, Pt = WA.playtime;
    if (Or && Pt && typeof Or.recover === 'function' && typeof Pt.lastActive === 'function') {
      want('coalesced', 'offlineReturn.recover：宿主对同一次回前台连发多拍 ⇒ 窗内只跑一次，后到的那拍如实拒收 coalesced。'
        + '「合并了几拍」与「那一拍后来怎么了」必须分开报：合成一个码会让宿主重复通知与通知来了但没得跑在读数上同形，而两者处置不同。');
      trip('coalesced', function () {
        const keepCfg = Or.getSettings();
        const keepLa = Pt.lastActive;
        try {
          Or.setSettings({ enabled: true });
          // 基准打桩在**未来**一秒：第一拍注入更早的时刻 ⇒ gap 为负 ⇒ backward（零写入早退）。
          const t0 = Date.now();
          Pt.lastActive = function () { return { ok: true, chatId: 'rw2161', at: t0 + 1000, ageMs: 0, updates: 1, firstAt: 0 }; };
          const a = Or.recover({ trigger: 'page-visibility', now: t0 - 5000 });
          const b = Or.recover({ trigger: 'page-pageshow' });
          // 自证：第一拍真走到判定（backward），第二拍才被合并窗拦住。
          if (!a || a.reason !== 'backward') return [];
          return [b && b.reason];
        } finally { Or.setSettings(keepCfg); Pt.lastActive = keepLa; }
      });
    }
  }

  // ── v2.625.0（R308 双表漂移修）：完整见证 non-evict-site ──
  //   这个码是本轮修复新增的，不进基线、不进死表：它在真实人工调用下确实会跑出来。
  //   征服点：core/evict.js 的 SITES（可挤出）与 NON_EVICT（写入侧硬上界，119 条）互不相交，而
  //   array()/object()/note() 以前只读 SITES；commission.contracts 与 operations.projects 都在
  //   NON_EVICT 里却仍被引擎调 WA.evict.array（且用空 catch 包住），于是每次都记 unknown-site。
  //   修法是给三个入口加 NON_EVICT 短路：登记站点返回 {ok:true, reason:'non-evict-site', skipped:true}，
  //   不调 noteFail（不进 failedBy），只计 stats.nonEvictSkips。见证必须同时验两面：
  //     ① 登记站点（真存在于 nonEvictDecls）⇒ 跑出 non-evict-site，且 evictFailed 不动；
  //     ② 未登记站点⇒ 仍如实归因 unknown-site（短路不能把真缺陷也吞掉）。
  //   只验①不验②，就是「修好一半」也能绿的门禁。
  if (WA.evict && typeof WA.evict.array === 'function' && typeof WA.evict.nonEvictDecls === 'function') {
    want('non-evict-site', 'core/evict 双表漂移：站点已在 NON_EVICT 声明「不走 evict」，写入清单又真的把它交来；'
      + '这时应如实回报跳过（而不是报 unknown-site —— 那个码的意思是「参数错了 / 漏登记」，不是「表与调用点漂移」）。');
    trip('non-evict-site', function () {
      var codes = [];
      var map = WA.evict.nonEvictDecls();
      var sites = Object.keys(map || {});
      if (!sites.length) return ['no-non-evict-decls'];
      for (var i = 0; i < sites.length && i < 3; i++) {
        var before = WA.evict.evictStat().evictFailed;
        var r = WA.evict.array([{ probe: i }], sites[i], 1);
        if (r && r.reason) codes.push(r.reason);
        // 反向自证：跳过不得计进失败账（否则健康分会永久挂红）
        if (WA.evict.evictStat().evictFailed !== before) codes.push('failed-account-moved');
        // 一对一可校：每跳一次就 nonEvictSkips +1
        if (!(WA.evict.evictStat().nonEvictSkips > 0)) codes.push('skip-not-counted');
      }
      // 反向：未登记站点必须仍说真话（短路不能把真缺陷吞掉）
      var bad = WA.evict.array([], 'no.such.site', 1);
      codes.push(bad && bad.reason);
      return codes;
    });
  }
  // ── v2.162.0（TP7）：在途义务的容量裁决 ──
  //   这个码与前面那些的形态不同：它在**两个执行点**共享同一个名字 ——
  //     ① 写入侧闸（engines/world.js 的 depart / deliverGoods / sendMessage）：
  //        在途塞满 ⇒ 如实拒收，不再把「操作成功」写在面上而把在途货悄悄挤掉；
  //     ② 挤出侧豁免（core/evict.js 的 IN_TRANSIT 表）：超限存档的下一次挤出里也不丢在途行，
  //        且「在途自身就超过 cap」时**放弃截断**并回报同一个码。
  //   故见证必须经**真 API**把「在途塞满」这个局面造出来，不能只调挤出器：
  //   只测挤出器就把「用户看到的是什么」整段漏掉（原形态里用户看到的是 {ok:true}）。
  //   实测原形态（无头现场）：cap=16 而连发 24 批，24 批**全部**返回 {ok:true}，
  //   其中 8 批在途未到的货被 slice 静默挤掉，而仓库头注写着「货运回答『货在哪』」——
  //   这张表一旦按环形丢，答案就从事实变成「不知道」。
  {
    const Wd2 = WA.world;
    if (Wd2 && typeof Wd2.addPlace === 'function' && typeof Wd2.deliverGoods === 'function'
        && WA.evict && typeof WA.evict.siteDecls === 'function') {
      want('in-transit-full', 'world.deliverGoods：在途货运已达容量上限 ⇒ 写入侧如实拒收 in-transit-full，不静默挤出未完成的货'
        + '（同一码亦由 core/evict 的在途豁免回报：历史遗留的超限存档放弃截断，宁可超 cap 也不丢在途行）。'
        + '它与既有容量码绝不可同形：这里丢的不是可回收历史，而是「还没到的那批货」。');
      trip('in-transit-full', function () {
        const snap = JSON.parse(JSON.stringify(WA.store.get() || {}));
        const keepCfg = Wd2.getSettings();
        try {
          Wd2.setSettings({ enabled: true });
          // 本段前面已把 甲地~乙地 整段封锁（road-closed 见证），故另开一对**独立地点**：
          //   共用路段的话 deliverGoods 会在 transit 就失败成 road-closed，
          //   于是本见证测的是「路断了」而不是「在途满了」——那是静默失效的经典形态。
          Wd2.addPlace({ name: 'rw2162戊地', kind: 'market' });
          Wd2.addPlace({ name: 'rw2162己地', kind: 'market' });
          const rd = Wd2.addRoad('rw2162戊地', 'rw2162己地', 30);
          if (!rd || rd.ok !== true) return ['road-failed:' + ((rd && rd.reason) || 'unknown')];
          WA.store.transact(function (d) {
            d.world = (d.world && typeof d.world === 'object') ? d.world : {};
            d.world.shipments = [];   // 只清这张表：容量裁决的现场（其余世界状态本见证一概不动）
          }, 'reject-witness:tp7-seed');
          const cap = WA.evict.siteDecls()['world.shipments'].cap;
          const codes = [];
          for (let i = 0; i < cap + 8; i++) {
            const r = Wd2.deliverGoods('rw2162戊地', 'rw2162己地', '盐', 1, { at: 7000000 });
            if (r && r.reason) codes.push(r.reason);
          }
          return codes;
        } finally {
          try { Wd2.setSettings(keepCfg); } catch (e1) {}
          try {
            WA.store.transact(function (d) {
              Object.keys(d).forEach(function (k) { delete d[k]; });
              Object.keys(snap).forEach(function (k) { d[k] = snap[k]; });
            }, 'reject-witness:tp7-restore');
          } catch (e2) {}
        }
      });
    }
  }
  // ══ v2.164.0（TX5）：版本化完整世界蓝图新增拒收码 ====
  //   本段与前面各段同规矩：新增字面量全部由**真实局面**触发，走可执行见证、不进基线。
  //   归类判断：本引擎 18 个码里 8 个是**新增字面量**（bad-bp-ver / bad-blueprint /
  //   bad-bp-keys / duplicate-id / dangling-ref / empty-blueprint / duplicate-blueprint /
  //   unknown-blueprint），在本段逐一见证；其余 10 个（disabled / missing-fields /
  //   library-full / not-empty / no-preview / pending-mismatch / foreign-chat / stale-epoch /
  //   already / too-many）复用既有词表，已在前段见证过 —— 不在此重列，重列会把
  //   「一个码只有一个定义处」稀释成两份口径。
  //   全部见证走**内存桩**（临时替换 store.get / 造非空目标）而不去清真实存档 ——
  //   见证不得给后面的段留下一个被清空的世界。
  {
    const Bp = WA.worldBlueprint;
    if (Bp && typeof Bp.exportBlueprint === 'function') {
      const keepBp = Bp.getSettings();
      const snap = JSON.parse(JSON.stringify(WA.store.get() || {}));
      try {
        Bp.setSettings({ enabled: true, libCap: 8 });
        WA.store.transact(function (d) {
          d.blueprint = { library: [], seq: 0, installed: null };
          d.people = {};
          d.world = Object.assign({}, d.world, { places: [], roads: [] });
          d.evolution = Object.assign({}, d.evolution, { factions: [], round: 0 });
          d.background = Object.assign({}, d.background, { text: 'rw2164乱世之初。' });
          d.chronicle = []; d.currents = []; d.echoes = []; d.worldFacts = [];
          d.meta = Object.assign({}, d.meta, { initFrom: null });
          if (d.economy) d.economy.goods = [];
        }, 'reject-witness:bp-reset');
        // 人物必须经**唯一写者**（registry.ensurePerson）落进真实 draft —— 传 null 会被
        //   它如实拒收 bad-draft（那正是「产品面禁自塞 people 行」这条纪律的入口守卫）。
        WA.store.transact(function (d) {
          WA.registry.ensurePerson(d, 'np_rw2164a', 'rw2164甲', 'reject-witness');
          WA.registry.ensurePerson(d, 'np_rw2164b', 'rw2164乙', 'reject-witness');
        }, 'reject-witness:bp-people');
        WA.world.addPlace({ name: 'rw2164甲城', kind: 'home' });
        WA.world.addPlace({ name: 'rw2164乙城', kind: 'market' });
        WA.world.addRoad('rw2164甲城', 'rw2164乙城', 30);
        WA.store.transact(function (d) {
          d.evolution = Object.assign({}, d.evolution, { factions: [{ id: 'fa_rw2164', name: 'rw2164甲势力', power: 40 }] });
        }, 'reject-witness:bp-fa');
        want('empty-blueprint', 'worldBlueprint.exportBlueprint：人物/势力/地点/时代四张表全空 ⇒ 拒收（空蓝图装出来的是空世界，与「还没开局」不可分）');
        trip('empty-blueprint', function () {
          const keep = WA.store.get;
          WA.store.get = function () { return {}; };
          try { return [Bp.exportBlueprint().reason]; } finally { WA.store.get = keep; }
        });
        const ex = Bp.exportBlueprint();
        if (ex.ok) {
          want('bad-bp-ver', 'worldBlueprint.previewImport：bpVer 对不上 ⇒ 拒收并给出 got/supported（不按 v1 猜着收 —— 未知版本的蓝图装下去会静默污染目标存档）');
          trip('bad-bp-ver', function () {
            const bad = JSON.parse(JSON.stringify(ex.blueprint)); bad.bpVer = 999;
            return [Bp.previewImport(bad).reason];
          });
          want('bad-blueprint', 'worldBlueprint.previewImport：蓝图不是对象、或缺 ids 结构 ⇒ 拒收（形状不对就不谈内容）');
          trip('bad-blueprint', function () {
            const a = Bp.previewImport(null).reason;
            const b = (function () { const x = JSON.parse(JSON.stringify(ex.blueprint)); delete x.ids; return Bp.previewImport(x).reason; })();
            return [a, b];
          });
          want('bad-bp-keys', 'worldBlueprint.previewImport：蓝图含未知顶层键 ⇒ 拒收并列出（未来格式或恶意载荷 —— 静默收下等于把「不确定能装」伪装成「装下了」）');
          trip('bad-bp-keys', function () {
            const x = JSON.parse(JSON.stringify(ex.blueprint)); x.evil = 1;
            return [Bp.previewImport(x).reason];
          });
          want('duplicate-id', 'worldBlueprint.previewImport：同一稳定 ID 出现在两张表 / 同表两次 ⇒ 拒收（id 重复即「按 key 引用」这条地基塌了）');
          trip('duplicate-id', function () {
            const x = JSON.parse(JSON.stringify(ex.blueprint));
            if (!x.ids.people.length || !x.ids.places.length) return [];
            x.ids.places[0].key = x.ids.people[0].key;
            return [Bp.previewImport(x).reason];
          });
          want('dangling-ref', 'worldBlueprint.previewImport：关系边 / 道路端点指向不存在的 key ⇒ 拒收（悬空引用装进去就是一条指向虚空的边）');
          trip('dangling-ref', function () {
            const out = [];
            // 两条通路各证一次：关系边（若本局面有）与道路端点（必有 —— 上面刚建了路）。
            const x1 = JSON.parse(JSON.stringify(ex.blueprint));
            if (x1.relations.length) { x1.relations[0].to = 'bk_no_such_key_0'; out.push(Bp.previewImport(x1).reason); }
            const x2 = JSON.parse(JSON.stringify(ex.blueprint));
            if (x2.roads.length) { x2.roads[0].a = 'bk_no_such_key_1'; out.push(Bp.previewImport(x2).reason); }
            return out;
          });
          want('duplicate-blueprint', 'worldBlueprint.save：同签名（换个名字仍是同一结构）存第二次 ⇒ 拒收并给出已有 id —— 库不是存档格，重复结构再多也只是噪声');
          trip('duplicate-blueprint', function () {
            const first = Bp.save('rw2164甲蓝图', 'other');
            if (!first.ok) return [];
            return [Bp.save('rw2164换名同结构', 'other').reason];
          });
          want('unknown-blueprint', 'worldBlueprint.get/drop：蓝图 id 不在库内 ⇒ 拒收（不替世界编一张不存在的蓝图）');
          trip('unknown-blueprint', function () {
            return [Bp.get('bp_rw2164_不存在').reason, Bp.drop('bp_rw2164_不存在').reason];
          });
        }
      } finally {
        try { Bp.setSettings(keepBp); } catch (e1) {}
        try {
          WA.store.transact(function (d) {
            Object.keys(d).forEach(function (k) { delete d[k]; });
            Object.keys(snap).forEach(function (k) { d[k] = snap[k]; });
          }, 'reject-witness:bp-restore');
        } catch (e2) {}
      }
    }
  }

  // v2.166.0（TX2）：agency 拒收码见证（engines/agency.js）。
  //   全部通过 boot 后真实调用触发（不直调内部函数）。
  if (WA.agency) {
    want('disabled', 'agency：开关关着时调度返回 disabled（TX2）');
    trip('disabled', function () { return WA.agency.schedule('某人', Date.now()).reason; });
    WA.agency.setSettings({ enabled: true });
    want('missing-person', 'agency：空人物名返回 missing-person（TX2）');
    trip('missing-person', function () { return WA.agency.schedule('', Date.now()).reason; });
    want('no-active-goal', 'agency：无目标人物返回 no-active-goal（TX2）');
    trip('no-active-goal', function () { return WA.agency.schedule('不存在的人', Date.now()).reason; });
    want('need-steps', 'agency：有目标无计划返回 need-steps（不编步骤）（TX2）');
    if (WA.life && WA.life.addGoal) {
      try { WA.life.addGoal('rejectWitness_agency', { id: 'g1', text: '造桥', status: 'active' }); } catch (e) {}
      trip('need-steps', function () { return WA.agency.schedule('rejectWitness_agency', Date.now()).reason; });
    }
    // processReceipts 在无回执时返回 ok:true processed:0（不是拒收码，是空回执）
    // 以下 5 码在内部函数 checkPrereqs / processReceipts 中可达，
    // 但触发条件复杂（需 plan 有 running 步 + acts 台账有未消化回执等），
    // 无法在标准 boot 环境直接 trip —— 已在 reject-v2780.js DEAD 表登记，
    // reject-code-gate 会走 deadMissing 判据（源码可达 + 在 DEAD 表）。
  }

  // ── v2.182.0（第二批 E2/E5/O4/O3/O5）：五只新聚合面的拒收码见证 ────────────
  //   这一批的码与前面几批形态不同：它们**不是**「参数传错」，而是**聚合面自己承认
  //   『这一栏我读不到真源』**。可读面的诚实边界必须能被见证，否则「读不到」与
  //   「读到了是空」在读数上同形 —— 那正是本仓反复裁决过的「点了没反应」。
  {
    // ① no-story-clock（engines/agenda.js）
    //   剧情时间缺失时**整表拒算**，不拿真实时间冒充剧情日（v2.161.0 TP3 时间源分域裁决：
    //   混算过一次，代价是离线间隔被抹平）。
    if (WA.agenda) {
      want('no-story-clock', 'agenda.upcoming：剧情钟未设定 ⇒ 整表拒算，不猜日期（E2·边界5）');
      WA.agenda.setSettings({ enabled: true });   // 开关关着时先撞 disabled：两码不同因，必须分开见证
      trip('no-story-clock', function () {
        var keep = null, had = false;
        WA.store.transact(function (d) {
          d.clock = d.clock || {};
          had = Object.prototype.hasOwnProperty.call(d.clock, 'label');
          keep = d.clock.label;
          delete d.clock.label;
        }, 'reject-witness:v2182-noclock');
        try { return [WA.agenda.upcoming().reason]; }
        finally {
          WA.store.transact(function (d) {
            d.clock = d.clock || {};
            if (had) d.clock.label = keep; else delete d.clock.label;
          }, 'reject-witness:v2182-noclock-restore');
        }
      });
    }
    // ② no-store（chronicle-view / capacity-audit / world-health 三处共用的同一件东西）
    //   三个面都按「store 缺席 ⇒ 这一栏读不到」拒算。缺的是**同一件东西**，故共用同一个码
    //   （这正是拒收码门禁的用意：同因同码，不同因不同码）。
    if (WA.chronicleView || WA.capacityAudit || WA.worldHealth) {
      want('no-store', '聚合面读不到 store ⇒ 该栏如实拒算（E5 编年史 / O4 清点 / O5 健康中心共用；与「读到了是空」可分）');
      if (WA.chronicleView) WA.chronicleView.setSettings({ enabled: true });
      if (WA.capacityAudit) WA.capacityAudit.setSettings({ enabled: true });
      if (WA.worldHealth) WA.worldHealth.setSettings({ enabled: true });
      trip('no-store', function () {
        var k = WA.store, out = [];
        WA.store = null;
        try {
          if (WA.chronicleView) { try { out.push(WA.chronicleView.entries().reason); } catch (e) {} }
          if (WA.capacityAudit) { try { out.push(WA.capacityAudit.obligations().reason); } catch (e) {} }
          if (WA.worldHealth) { try { out.push(WA.worldHealth.summary().reason); } catch (e) {} }
          return out;
        } finally { WA.store = k; }
      });
    }
    // ③b audit-absent / forecaster-absent（engines/save-health.js，v2.270.0 EXV6-6）
    //   save-health 读四个面；其中「上游引擎**整个不在场**」与「它在场但关着（disabled）」
    //   是**两件不同的事**（后者去设置页开，前者是装载问题），故按本仓「不同因不同码」
    //   用了两个独立码。见证必须走「把上游整个摘掉」的形态 —— 只把它关掉得到的是 disabled。
    if (WA.saveHealth) {
      want('forecaster-absent', 'save-health：storage-forecast 整个不在场 ⇒ 趋势面报 forecaster-absent（与「关着」的 disabled 分列：一个是装载问题、一个是配置）');
      want('audit-absent', 'save-health：capacity-audit 整个不在场 ⇒ 水位/义务面报 audit-absent（同上，与 disabled 分列）');
      WA.saveHealth.setSettings({ enabled: true });
      trip('forecaster-absent', function () {
        var k = WA.storageForecast;
        WA.storageForecast = undefined;
        try { return [WA.saveHealth.build().trend.reason]; } finally { WA.storageForecast = k; }
      });
      trip('audit-absent', function () {
        var k = WA.capacityAudit, out = [];
        WA.capacityAudit = undefined;
        try {
          var r = WA.saveHealth.build();
          out.push(r.waterline.reason);
          if (r.obligations && r.obligations.reason) out.push(r.obligations.reason);
          return out;
        } finally { WA.capacityAudit = k; }
      });
    }
    // ③d unusable（engines/handoff-pack.js，v2.273.0 EXV6-9）
    //   复原入口对「这份包不可用」的拒绝：与「包不完整」（partial，仍可复原）**分列** ——
    //   前者是「一块都没有」，后者是「缺几块」。把两者合成一个码，玩家就分不出
    //   「这份包废了」与「这份包能用但不全」。
    if (WA.handoffPack) {
      want('unusable', 'handoff-pack.restore：包里一块都没有 ⇒ 拒绝复原（与「不完整」分列，后者仍可复原）');
      trip('unusable', function () {
        return [WA.handoffPack.restore({ ver: WA.handoffPack.PACK_VER, blocks: {} }).reason];
      });
    }
    // ③c env-decides / unknown-step（engines/first-run.js，v2.271.0 EXV6-7）
    //   手勾的两个拒绝理由**不能合并**：`env-decides` 是「环境判得出，不许覆盖」
    //   （读数有效、只是轮不到你手勾），`unknown-step` 是「你传的步骤名根本不存在」
    //   （调用方写错）。前者是纪律、后者是缺陷，处置完全不同。
    if (WA.firstRun) {
      want('env-decides', 'first-run.mark：该步环境判得出时拒绝手勾（真读数优先，不许用确认盖住事实）');
      want('unknown-step', 'first-run.mark：未知步骤名拒绝（与 env-decides 分列：一个是纪律、一个是调用方写错）');
      WA.firstRun.setSettings({ enabled: true });
      WA.firstRun.resetAll();
      trip('env-decides', function () {
        // 现场：出厂态 API 未配 ⇒ 环境判得出 todo ⇒ mark 必须拒绝
        return [WA.firstRun.mark('api', true).reason];
      });
      trip('unknown-step', function () {
        return [WA.firstRun.mark('__no_such_step__', true).reason];
      });
    }
    // ③ no-bytes（engines/perf-baseline.js bandOf）
    //   「这一局属于哪一档」只认**现场字节读数**（saveStat().bytes 或 sizeAudit().total），
    //   两处都取不到 ⇒ 报 no-bytes，**不默认成小局**（猜档位就是把「没测过」写成「小局」）。
    //   关键差别：bytes===0 是**真读数**（不是 null），故清零字节**不会**触发本码 ——
    //   见证必须走「连读数口都没有」的形态，而不是把字节清成 0。这条差别就是本码存在的理由。
    if (WA.perfBaseline) {
      want('no-bytes', 'perfBaseline.bands：现场字节读数取不到（无 saveStat 也无 sizeAudit）⇒ 如实报 no-bytes，不默认成小局');
      WA.perfBaseline.setSettings({ enabled: true });
      trip('no-bytes', function () {
        var k = WA.store;
        WA.store = { get: function () { return {}; } };   // 有 get（故不是 no-store），但没有任何字节读数口
        try { return [WA.perfBaseline.bands().reason]; } finally { WA.store = k; }
      });
    }
    // ④ no-perf-trace（engines/perf-baseline.js budget）
    //   预算表**不自带副本**（自带副本就是第二本账）：perfTrace 缺席时如实拒算。
    if (WA.perfBaseline) {
      want('no-perf-trace', 'perfBaseline.budget：perf-trace 缺席 ⇒ 预算表无从冻结，如实拒算（不自带副本）');
      trip('no-perf-trace', function () {
        var k = WA.perfTrace;
        WA.perfTrace = null;
        try { return [WA.perfBaseline.budget().reason]; } finally { WA.perfTrace = k; }
      });
    }
    // ⑤ needs-real-device（engines/perf-baseline.js gap）
    //   这一条**不是** ok:false —— 它是 ok:true + 五条实机必测项清单 + reason:'needs-real-device'。
    //   形态本身是裁决：把「无头环境的结构性上限」与「测量失败」分开，且**不留估算值占位**
    //   （CLASS_DEF.lowend.approx===true 已写明它是同机放大估计：把估计填进实测栏，下一个读者
    //   就再也分不出「手机上 60ms」与「桌上机估算 60ms」）。故见证**经真 API 读到那个码**即可，
    //   不在无头环境里「造出实机读数」—— 后者根本不是本码的意思。
    if (WA.perfBaseline) {
      want('needs-real-device', 'perfBaseline.gap：实机采样在无头环境结构不可达 ⇒ ok:true + 必测清单 + reason:needs-real-device（不留估算占位）');
      trip('needs-real-device', function () { return [WA.perfBaseline.gap().reason]; });
    }
  }

  // ── v2.184.0（第一批 E1）：统一待办事项中心的拒收码见证 ────────────────────
  //   本模块的码全是**「这条问不出答案」**那一族，且每种「问不出」都有不同的原因。
  //   合成一个 false 就是本仓反复裁决过的「点了没反应」—— 故逐个见证、逐个不同因：
  //     missing-kind  —— 根本没说要查哪个来源（调用方漏了参数）
  //     unknown-kind  —— 说了，但本中心不认识（不编路由，不猜）
  //     not-found     —— 认得这个来源，但它此刻没有这条记录
  //     bad-shape     —— 来源在场，但它给的形状本中心归一不了（**不猜字段**）
  //   另有 source-threw：来源的 pending() 自己抛了 —— 它必须与「缺席」分开：
  //     缺席是环境事实，抛错是缺陷现场，两者在读数上必须不同。
  if (WA.pendingCenter) {
    want('missing-kind', 'pendingCenter.describe：没填类型 ⇒ 拒收（缺参数与查不到必须不同因）');
    want('unknown-kind', 'pendingCenter.describe：未知来源类型 ⇒ 拒收并回带该类型（本中心不认识的类型不编路由）');
    want('not-found', 'pendingCenter.describe：来源在场但该条记录不在它的待办里 ⇒ not-found（与 missing/unknown 分开）');
    want('bad-shape', 'pendingCenter.items：来源在场但 pending() 返回形状归一不了 ⇒ 如实进 skipped（不猜字段）');
    want('source-threw', 'pendingCenter.items：来源的 pending() 抛错 ⇒ 与「缺席」分开报（环境事实 vs 缺陷现场）');
    WA.pendingCenter.setSettings({ enabled: true });
    // 顺序即语义：先撞「没填类型」，再撞「不认识」，再撞「认得但没这条」。
    //   三码若被压成一个，后两条见证会在**同一次**里同时命中同一个码 —— 那正是判据要抓的。
    trip('missing-kind', function () { return [WA.pendingCenter.describe('').reason]; });
    trip('unknown-kind', function () { return [WA.pendingCenter.describe('no_such_source').reason]; });
    trip('not-found', function () {
      // 用一个**在场**的来源查一条不存在的记录。coop 是必装引擎（index.js LOAD_ORDER 里），
      //   故这里不需要造桩；查不到的 id 用固定串，与真记录不可能撞。
      return [WA.pendingCenter.describe('coop', 'no_such_record_zz').reason];
    });
    trip('bad-shape', function () {
      var k = WA.coop;
      WA.coop = { pending: function () { return { ok: true, items: [] }; } };   // 错形状：给对象而不是裸数组
      try { return WA.pendingCenter.items().skipped.filter(function (s) { return s.source === 'coop'; }).map(function (s) { return s.reason; }); }
      finally { WA.coop = k; }
    });
    trip('source-threw', function () {
      var k = WA.farfield;
      WA.farfield = { pending: function () { throw new Error('witness-boom'); } };
      try { return WA.pendingCenter.items().skipped.filter(function (s) { return s.source === 'farfield'; }).map(function (s) { return s.reason; }); }
      finally { WA.farfield = k; }
    });
  }
  // ── engines/campaign.js（v2.187.0 · E4 场景 / 战役层）──
  //   本版新增七个码，**逐条**走产品真 API 触发（不拿常量凑数）：
  //     disabled / no-scene / unknown-scene / blueprint-absent / unreadable / not-met / finished
  //   两条最要紧的见证是 `unreadable` 与 `not-met` **同时跑出来** ——
  //   本模块存在的第一理由就是「读不到」与「没达成」不许在读数上同形，
  //   若见证只跑出其中一个，那条边界就没有任何东西在看着它。
  if (WA.campaign && typeof WA.campaign.advance === 'function') {
    const Cp = WA.campaign;
    const keepEnabled = Cp.getSettings().enabled;
    const bp = WA.worldBlueprint;
    const keepDipl = WA.diplomacy;
    // ① disabled：关闭时开局被拒
    Cp.setSettings({ enabled: false });
    want('disabled', 'campaign.start：战役层关着时不开局（不是静默什么都不做）');
    trip('disabled', function () { return [Cp.start('blank').reason, Cp.advance().reason]; });
    // ② unknown-scene：未知场景 id
    Cp.setSettings({ enabled: true });
    want('unknown-scene', 'campaign.start：场景 id 不在蓝图 SCENES 里（本模块不兜底）');
    trip('unknown-scene', function () { return [Cp.start('绝对不存在的场景').reason]; });
    // ③ no-scene：还没开局就推进
    Cp.reset(false);
    want('no-scene', 'campaign.advance：还没开局时的推进');
    trip('no-scene', function () { return [Cp.advance().reason]; });
    want('no-campaign', 'campaign.status：没有进行中的一局（读面如实报「还没开局」）');
    trip('no-campaign', function () { return [Cp.status().reason]; });
    // ④ blueprint-absent：蓝图缺席 ⇒ 拿不到模板
    try {
      WA.worldBlueprint = undefined;
      want('blueprint-absent', 'campaign.templates：蓝图模块缺席（本模块不兜底模板）');
      trip('blueprint-absent', function () { return [Cp.templates().reason, Cp.start('blank').reason]; });
    } finally { WA.worldBlueprint = bp; }
    // ⑤ unreadable / ⑥ not-met：**两条必须同时跑出来**（本模块最要紧的那个区分）
    Cp.start('blank');
    const keepRead = WA.store.read;
    try {
      WA.store.read = function (k) { return k === 'clock.dayIndex' ? null : keepRead.call(WA.store, k); };
      want('unreadable', 'campaign.advance：判据读不到（引擎/字段不可读）—— 与「没达成」不是一回事，阶段不前进');
      trip('unreadable', function () { return [Cp.advance().reason]; });
    } finally { WA.store.read = keepRead; }
    WA.store.transact(function (d) { d.clock.dayIndex = 0; });
    want('not-met', 'campaign.advance：判据读到了但还没达成（天数不足）');
    trip('not-met', function () { return [Cp.advance().reason]; });
    // ⑦ finished：结束之后再推进
    WA.store.transact(function (d) { d.clock.dayIndex = 99; });
    Cp.advance(); Cp.advance();
    want('finished', 'campaign.advance：这一局已结束（要重开请点清进度）');
    trip('finished', function () { return [Cp.advance().reason]; });
    // ⑧ stage-out-of-range：阶段索引越过末阶段
    want('stage-out-of-range', 'campaign.advance：阶段索引已越过最后一条（数据被外部改坏时的如实归因）');
    trip('stage-out-of-range', function () {
      Cp.start('blank');
      WA.store.transact(function (d) { d.campaign.stage = 99; d.clock.dayIndex = 0; });
      return [Cp.advance().reason];
    });
    Cp.reset(false);
    Cp.setSettings({ enabled: keepEnabled });
    // ── v2.218.0（拓展 N1）：可编辑战役层新增五码 ──
    //   bad-plan / bad-plan-id / invalid-plan / plan-cap / failed
    //   逐条走产品真 API：`invalid-plan` 与 `plan-cap` **同时**跑出来（一个是「计划本身坏」、
    //   一个是「库满了」—— 两件事若在读数上同形，玩家永远不知道是该改计划还是该删旧计划）；
    //   `failed` 与 `not-met` 也必须**都**跑出来（失败条件触发 ≠ 还没做到）。
    const keepOn1 = Cp.getSettings().enabled;
    Cp.setSettings({ enabled: true });
    want('bad-plan', 'campaign.planSave：传进来的不是对象（如实报 bad-plan，不当成空计划存下）');
    trip('bad-plan', function () { return [Cp.planSave(null).reason]; });
    want('bad-plan-id', 'campaign.planDelete：空 id 的删除（不猜「你想删哪一个」）');
    trip('bad-plan-id', function () { return [Cp.planDelete('').reason]; });
    want('invalid-plan', 'campaign.planSave：计划机械校验不过（谓词不在既有四类 / 缺参数 / 奖励越界）⇒ 整批拒收');
    trip('invalid-plan', function () {
      return [Cp.planSave({ id: 'bad1', stages: [{ id: 's', label: 'l', goal: 'g', pred: { kind: '绝对不存在的谓词' } }] }).reason];
    });
    want('plan-cap', 'campaign.planSave：自定义计划数已达 planCap（不是静默丢弃最旧那条）');
    trip('plan-cap', function () {
      const keepCap = Cp.getSettings().planCap;
      try {
        Cp.setSettings({ planCap: 1 });
        Cp.planSave({ id: 'capA', stages: [{ id: 's', label: 'l', goal: 'g', pred: { kind: 'day-reached', day: 1 } }] });
        return [Cp.planSave({ id: 'capB', stages: [{ id: 's', label: 'l', goal: 'g', pred: { kind: 'day-reached', day: 1 } }] }).reason];
      } finally {
        Cp.planDelete('capA'); Cp.planDelete('capB');
        Cp.setSettings({ planCap: keepCap });
      }
    });
    want('failed', 'campaign.advance：失败条件触发（与「没达成」不是一回事 —— 这一局输了，不是还没做到）');
    trip('failed', function () {
      Cp.planSave({ id: 'failW', stages: [
        { id: 's1', label: 'l', goal: 'g', pred: { kind: 'day-reached', day: 1 }, failWhen: { kind: 'day-reached', day: 50 } },
        { id: 's2', label: 'l2', goal: 'g', pred: { kind: 'day-reached', day: 2 } }
      ] });
      Cp.start('failW');
      WA.store.transact(function (d) { d.clock.dayIndex = 50; });
      const r = [Cp.advance().reason];
      Cp.reset(false);
      Cp.planDelete('failW');
      return r;
    });
    Cp.setSettings({ enabled: keepOn1 });
  }
  // ── engines/perspective-lock.js（v2.186.0 · O9 全知出口闸）──
  //   本版新增两个码，都在 `outletAllowed` 的**返回体**里（不是 throw）：
  //     · 'player-view'     玩家视角下出口被拦（`allowed:false`，不是错误）；
  //     · 'module-disabled' 整个视角锁关掉 ⇒ 不设闸（如实登记「为什么放行」）。
  //   见证必须**两向**：只跑出「拦」那一码，会把「模块关掉也拦」这种错读成对的
  //   （那正是「关掉视角锁 = 连日志都复制不了」的形态）。
  if (WA.perspective && typeof WA.perspective.outletAllowed === 'function') {
    want('player-view', 'perspective.outletAllowed：玩家视角下出口拦下（ok:true / allowed:false，不是异常）');
    want('module-disabled', 'perspective.outletAllowed：视角锁关闭时不设闸（如实报「为什么放行」）');
    const Pv = WA.perspective;
    const saveViewOn = Pv.getSettings().enabled;
    Pv.setSettings({ enabled: true });
    Pv.setView('player');
    trip('player-view', function () { return [Pv.outletAllowed('clipboard').reason]; });
    Pv.setSettings({ enabled: false });
    trip('module-disabled', function () { return [Pv.outletAllowed('clipboard').reason]; });
    Pv.setSettings({ enabled: saveViewOn });
    Pv.setView('omniscient');
  }
  // ── ui/panel.js（v2.187.0 · E8 依赖体检的输入面）──
  //   本版新增**一个**码，它不在引擎里、也不在任何模块的返回体里：
  //     `bad-json` 产生于**面板的输入解析**（`#wa-dc-in` 里那一坨 JSON 没粘对）。
  //   为什么它必须自成一码、不许并进引擎的 `bad-shape`：两者处置相反 ——
  //     · `bad-json` = **粘错了**（空输入 / 语法错），要人回去改那一坨文本；
  //     · `bad-shape` = **这份东西不合规**（解析成功但形状不像可搬物），要人换一份。
  //   合成一个「收不了」，会让「我复制漏了半截」与「这类东西本模块不认」长得一样。
  //   见证走**真点击**（与上面 B5/B6 五条 UI 码同规格：点 tab 走真实绑定 → 处理器执行
  //   → 结果落进面板 dataset 回执位），**不打桩** —— 空输入是真实可发生的现场。
  {
    const uiGate3 = require('./ui-gate-sync.js');
    const env3 = uiGate3.fresh();
    const dom3 = env3.dom;
    const panelEl3 = dom3.getElementById('wa-panel');
    const tabs3 = panelEl3 ? panelEl3.querySelectorAll('.wa-tab') : [];
    const toolsTab = tabs3.filter(function (x) { return x.dataset && x.dataset.page === 'tools'; })[0];
    if (toolsTab) toolsTab.click();
    const B3 = function (id) { return dom3.getElementById(id); };
    want('bad-json', 'panel：依赖体检的输入框是空的 / JSON 语法坏 ⇒ 拒收说清是「JSON 坏了」（不并进引擎的 bad-shape）');
    trip('bad-json', function () {
      const ta = B3('wa-dc-in');
      if (ta) ta.value = '';              // ① 空输入
      const b = B3('wa-dc-check');
      if (!b) return [];
      b.click();
      const first = String((panelEl3.dataset || {}).dcOut || '').split('：')[0];
      // ② 语法坏：粘半截 JSON 也必须给同一个码（同一码面、两种坏法）
      if (ta) ta.value = '{"bpVer": 1,';
      b.click();
      const second = String((panelEl3.dataset || {}).dcOut || '').split('：')[0];
      return [first, second];
    });
  }
  // ══════════ v2.188.0（第四批 E7 + E9）：两面新模块的 14 个新码 ══════════
  //   本批不给 base 添新条目 —— 仓规是「新码必须有可执行见证」（未登记的无消费者导出即红，
  //   同理：没有见证的码＝没人真看过的码）。14 条全部用**真 API** 跑出来，探针先实测过
  //   （tools/probe_reject188.js：先跑一次看真返回，再照读数写见证）。
  //   每一条都在**同一入口的两种局面**上分列，那些分列正是这些码存在的理由。
  {
    WA.rulePack.setSettings({ enabled: true });
    // ① 空面：把设置登记面摘空 ⇒ 这一面在**真实可发生**的处境下有一个键都进不了包
    //    （不是「值没设」，而是「面本身是空的」——两者处置相反）。
    want('empty-surface', 'E7：规则面一个可读键都没有 ⇒ 如实拒收（不与「跑出个空包」混同）');
    trip('empty-surface', function () {
      const keep = WA.__settingsRegs;
      try {
        WA.__settingsRegs = [];
        return WA.rulePack.save('见证空面').reason;
      } finally { WA.__settingsRegs = keep; }
    });
    // ② 凭空输入 / ③ 键全不认识：都是「导入」这一口的两种坏法，但一个是「没给东西」，
    //    一个是「给了东西而本侧一个键都不认识」——处置相反，故分列。
    want('empty-input', 'E7：导入空文本 ⇒ empty-input（不是「解析失败」，也不是「空的包」）');
    trip('empty-input', function () { return WA.rulePack.importPack('   ').reason; });
    want('no-usable-keys', 'E7：导入的键在本侧一个都不认识 ⇒ 不写任何东西并如实点名');
    trip('no-usable-keys', function () {
      return WA.rulePack.importPack(JSON.stringify({ rulePack: 1, name: 'x', values: { 这是不存在的键: 1 } })).reason;
    });
    // ④ 存储面抛异常：`save-threw` 与 `settings-bus-absent` 是**两个不同根因**
    //    （前者「写了但写炸了」，后者「根本没有那一路写口」）—— 合成一个会让现场无法归因。
    want('save-threw', 'E7：设置写路径抛出 ⇒ 如实报 save-threw（不静默当成功）');
    trip('save-threw', function () {
      const keep = WA.settingsBus.saveOrThrow;
      try {
        WA.settingsBus.saveOrThrow = function () { throw new Error('见证：写路径抛'); };
        return WA.rulePack.save('见证抛').reason;
      } finally { WA.settingsBus.saveOrThrow = keep; }
    });
    want('settings-bus-absent', 'E7：切换包时发现写入口缺席 ⇒ 不逐键半写，先整体拒收');
    trip('settings-bus-absent', function () {
      const keepSave = WA.settingsBus.saveOrThrow;
      try {
        WA.rulePack.save('见证缺席');
        WA.settingsBus.saveOrThrow = undefined;
        return WA.rulePack.apply('见证缺席').reason;
      } finally { WA.settingsBus.saveOrThrow = keepSave; }
    });
    // ⑤ 模板三条形状闸：每个都是**独立的量**（轮次间隔 / 调用预算 / 失败策略），
    //    合成一个 bad-template 会让「改哪一处」在面板上不可分。
    want('bad-every', 'E7：模板轮次间隔非法 ⇒ bad-every（与预算分开点名）');
    trip('bad-every', function () {
      return WA.rulePack.template.set([{ id: 'w1', action: 'pending.sweep', every: 0, budget: 1 }]).reason;
    });
    want('bad-budget', 'E7：模板调用预算非法 ⇒ bad-budget（与轮次分开点名）');
    trip('bad-budget', function () {
      return WA.rulePack.template.set([{ id: 'w2', action: 'pending.sweep', every: 1, budget: 0 }]).reason;
    });
    want('bad-fail-policy', 'E7：失败策略不在封闭词表（stop/skip）⇒ 如实报出并把词表带回来');
    trip('bad-fail-policy', function () {
      return WA.rulePack.template.set([{ id: 'w3', action: 'pending.sweep', every: 1, budget: 1, failPolicy: '这是不存在的策略' }]).reason;
    });
    want('bad-round', 'E7：轮次不是有限数 ⇒ 拒收（NaN 不得被当成某一轮）');
    trip('bad-round', function () { return WA.rulePack.template.dueAt('不是数').reason; });
    // ⑥ 「一条都没配」与「配了但全跑完」是两种处境。
    want('no-templates', 'E7：模板表为空 ⇒ no-templates（不是「跑了 0 条 = 成功」）');
    trip('no-templates', function () {
      WA.rulePack.template.reset();
      return WA.rulePack.template.run({}).reason;
    });
    // ⑦ 预算跑满：**不是静默跳过** —— 该条逐条记进 trace 并说清「用了几次/上限几次」。
    want('budget-exhausted', 'E7：预算跑满 ⇒ 该条不调用并如实记 budget-exhausted（判据读的是 trace 里的现场）');
    trip('budget-exhausted', function () {
      WA.rulePack.template.reset();
      WA.rulePack.template.set([{ id: 'w4', action: 'pending.sweep', every: 1, budget: 1 }]);
      WA.rulePack.template.run({});
      const second = WA.rulePack.template.run({});
      return (second.trace[0] || {}).reason;
    });
    WA.rulePack.template.reset();
    // ═══ v2.217.0（拓展 N6）：持久调度面 schedule.* 的六个新码 ═══
    //   全部真 API 跑出；读数先经 /tmp 探针实测再定稿（先跑一次看真返回，再照读数写见证）。
    //   与 template.* 的分列理由：调度面是**落盘**的（行数/预算/游标跨刷新），
    //   试跑面是**内存态**的（点击即跑、刷新即空）—— 两条路的拒收码不许同形混收。
    {
      const Sc = WA.rulePack.schedule;
      if (Sc && typeof Sc.set === 'function') {
        // ① disabled：调度面关着时登记/跑/清全拒（不是静默成功）
        WA.rulePack.setSettings({ enabled: false });
        want('disabled', 'N6：调度面关着 ⇒ set/run/reset 全拒 disabled（不是「静默什么都不做」）');
        trip('disabled', function () {
          return [Sc.set([{ id: 's0', action: 'pending.sweep', every: 1, budget: 1 }]).reason,
                  Sc.run({ round: 1 }).reason, Sc.reset().reason];
        });
        WA.rulePack.setSettings({ enabled: true });
        // ② no-round：轮次读不到 ⇒ 拒收（不退回墙上时间）
        want('no-round', 'N6：轮次读不到 ⇒ no-round（不拿墙钟冒充轮次——那会让「每 3 轮」变「每 3 秒」）');
        trip('no-round', function () {
          Sc.reset();
          return [Sc.due('不是数').reason, Sc.run({ round: '也不是数' }).reason];
        });
        // ③ not-due：到期判断纯计算面（读 trace/blocked 现场，不跑真动作）
        want('not-due', 'N6：未到期 ⇒ not-due（如实记、不执行——与 already-ran 分列）');
        trip('not-due', function () {
          Sc.reset();
          Sc.set([{ id: 's2', action: 'pending.sweep', every: 3, budget: 2 }]);
          return [(Sc.due(4).blocked[0] || {}).reason,
                  (Sc.run({ round: 4 }).trace[0] || {}).reason];
        });
        // ④ already-ran：同轮重复事件不多跑
        want('already-ran', 'N6：同轮重复调用 ⇒ already-ran（lastRound 落盘去重，做过就是做过）');
        trip('already-ran', function () {
          Sc.reset();
          Sc.set([{ id: 's3', action: 'pending.sweep', every: 1, budget: 2 }]);
          Sc.run({ round: 7 });
          const second = Sc.run({ round: 7 });
          return [(second.trace[0] || {}).reason, (Sc.due(7).blocked[0] || {}).reason];
        });
        // ⑤ budget-exhausted：预算跑满（调度面自己的同形码，与 template 的分列）
        want('budget-exhausted', 'N6：调度行预算跑满 ⇒ budget-exhausted（used 落盘跨刷新，不是静默跳过）');
        trip('budget-exhausted', function () {
          Sc.reset();
          Sc.set([{ id: 's4', 'action': 'pending.sweep', every: 1, budget: 1 }]);
          Sc.run({ round: 1 });
          return [(Sc.run({ round: 2 }).trace[0] || {}).reason];
        });
        // ⑥ unknown-action：词表闸（调度行里混进表外动作名）
        want('unknown-action', 'N6：调度行动作不在封闭词表 ⇒ unknown-action（不 eval 用户文本）');
        trip('unknown-action', function () {
          Sc.reset();
          const keep = WA.settingsBus.saveOrThrow;
          // 需要绕过 set 的校验直写一行坏数据来见证 run 口的词表闸：
          //   用 saveOrThrow 直写 __SCHED 数据键（与产品同一写入路径，不算旁门）
          WA.settingsBus.saveOrThrow({ key: 'worldaxis_rule_pack_schedule_v1', def: null, module: 'rulePack', optional: true },
            { version: 1, seq: 1, updatedAt: 1, rows: [{ id: 's5', action: '不存在的动作', every: 1, budget: 1, used: 0, failPolicy: 'skip', lastRound: null, lastAt: 0, lastReason: '' }] });
          try {
            return [(Sc.run({ round: 2 }).trace[0] || {}).reason];
          } finally { WA.settingsBus.saveOrThrow = keep; Sc.reset(); }
        });
        Sc.reset();
      }
    }
  }
  {
    WA.worldLab.setSettings({ enabled: true });
    // ⑧ 没跑过实验时三个读口各报 no-lab：**不是空数组冒充** —— 「没做」与「做了但与无」分列。
    want('no-lab', 'E9：没跑过实验时读口报 no-lab（不用空数组/空对象冒充「什么都没有」）');
    trip('no-lab', function () {
      WA.worldLab.discard();
      return [WA.worldLab.arms().reason, WA.worldLab.diff().reason, WA.worldLab.staleness().reason];
    });
    want('empty-path', 'E9：路径一行都没有 ⇒ empty-path（与「步数超限」分列）');
    trip('empty-path', function () { return WA.worldLab.parseSteps('   ', 6).reason; });
    // ⑨ 蓝图引擎的两种局面：缺席（那个口不在）与失败（对口在、导不出）——处置相反。
    want('export-failed', 'E9：蓝图导出失败 ⇒ 拒收并把失败原因原样带回（不折成「导出了一份空的」）');
    trip('export-failed', function () {
      const keep = WA.worldBlueprint;
      try {
        WA.worldBlueprint = { exportBlueprint: function () { return { ok: false, reason: '见证：导不出' }; } };
        return WA.worldLab.exportAs('blueprint').reason;
      } finally { WA.worldBlueprint = keep; }
    });
  }
  // ══════════ v2.189.0（缝 A1/A2/A3 + B1/B2）：四个新引擎的 18 个码 ══════════
  //   本批同规：**新码必须有可执行见证**（没有见证的码＝没人真看过的码）。
  //   16 条全部用**真 API** 跑出来，读数先由 tools/probe_reject189.js 实测（先跑一次看真返回，
  //   再照读数写见证）。每块都按「同一入口的两种局面分列」——那些分列正是这些码存在的理由：
  //   「没给」与「给坏了」、「没有那一刻」与「等得不够」、「还没演」与「立不住」处置相反。
  {
    // ── A1 beat-report：六码 ──
    //   「表外的档」与「表内的档却缺必填」是两件不同的事（前者是词表闸，后者是各档的硬条件），
    //   故 bad-verdict / missing-purpose / purpose-changed / missing-need / missing-round 逐条分列。
    //   （bad-round 由 E7 段已 want，本章不重复声明，但必须真跑一遍证明它在本引擎里也可达 ——
    //     实测它原先走 inputGuard.count，而 count('abc')===0 把坏输入塌成 0，于是码写得出、
    //     跑不到；本轮已修为严格判定。）
    const BRw = WA.beatReport;
    if (BRw && typeof BRw.report === 'function') {
      BRw.setSettings({ enabled: true, strikesPerChapter: 1, redesignPerChapter: 1, minGapRounds: 1 });
      want('bad-verdict', 'A1：档位不在四值白名单 ⇒ 整次拒收并带回 allowed（不做「宽容降级」）');
      trip('bad-verdict', function () { return BRw.report({ verdict: '这个档不在表里', chapterKey: 'W1' }).reason; });
      want('missing-purpose', 'A1：调整档没给出这一拍要达到的结果 ⇒ 拒收（换场合可以，丢结果不行）');
      trip('missing-purpose', function () { return BRw.report({ verdict: 'adjust', chapterKey: 'W1' }).reason; });
      want('purpose-changed', 'A1：调整档把这一拍的目的换掉了 ⇒ 拒收（那是换了一拍，必须走 reject）');
      trip('purpose-changed', function () { return BRw.report({ verdict: 'adjust', chapterKey: 'W1', purpose: '让她退让', keeps: false }).reason; });
      want('missing-need', 'A1：缺铺垫却不说缺哪一步因 ⇒ 拒收且不按住（不说缺什么＝把一拍无限期悬起来）');
      trip('missing-need', function () { return BRw.report({ verdict: 'setup', chapterKey: 'W1' }).reason; });
      want('missing-round', 'A1：驳回档要记账与间隔，却没给决策轮号 ⇒ 拒收');
      trip('missing-round', function () { return BRw.report({ verdict: 'reject', chapterKey: 'W1' }).reason; });
      want('redesign-exhausted', 'A1：同一章改篇章已到上限 ⇒ 如实拒收「再去改」，但这次计数照落（拒的是改篇章，不是「不严重」）');
      trip('redesign-exhausted', function () {
        BRw.report({ verdict: 'reject', chapterKey: 'W1', round: 10 });
        return BRw.report({ verdict: 'reject', chapterKey: 'W1', round: 12 }).reason;
      });
    }
    // ── A3 beat-ledger：四码 ──
    //   「拍序空了」与「拍标题是空的」是两个量（前者是没给本幕，后者是给了空标题）；
    //   「换场不给过渡」与「自改拍号」也是两个不同入口的硬条件。
    const BLw = WA.beatLedger;
    if (BLw && typeof BLw.plan === 'function') {
      BLw.setSettings({ enabled: true });
      want('missing-title', 'A3：拍标题必须非空 ⇒ 空标题拒收（否则「这一拍讲什么」只能靠读正文猜）');
      trip('missing-title', function () { return BLw.plan(['  ', '投宿']).reason; });
      want('landed-immutable', 'A3：已落的拍是既成事实 ⇒ 重排改写它的标题被拒收（演过的东西不得改写）');
      trip('landed-immutable', function () {
        BLw.plan(['进城', '投宿']);
        BLw.land({}); BLw.land({});
        return BLw.plan(['换个说法重演', '另一拍']).reason;
      });
      want('hard-cut', 'A3：换场不给过渡 ⇒ hard-cut（不许一句话从宿舍切到列车）');
      trip('hard-cut', function () { return BLw.transition({ from: '宿舍', to: '列车' }).reason; });
      want('beat-order-locked', 'A3：模型自报的拍号与引擎账不符 ⇒ 拒收并留痕（拍号由引擎推进，模型自改不算数）');
      trip('beat-order-locked', function () {
        // 已落的两拍保留在同样位置与标题上，补一拍 pending ⇒ 当前拍是第 3 拍。
        //   （不能用两条标题：前面那条见证已把两拍落地，重排成两条会一拍不剩，
        //     claim 会先撞上 no-pending 而轮不到本码 —— 见证自己的构造也得守「已落不可改写」。）
        BLw.plan(['进城', '投宿', '第三拍']);
        return BLw.claim(99).reason;
      });
    }
    // ── A2 plan-audit：两码 ──
    //   「拿已写过的章来复验」与「小改引入了新东西」是同模块两个不同入口，处置相反。
    const PAw = WA.planAudit;
    if (PAw && typeof PAw.audit === 'function') {
      PAw.setSettings({ enabled: true });
      want('already-written', 'A2：已写过的章不进复验面 ⇒ 拒收（它不再是可以改的东西）');
      trip('already-written', function () { return PAw.audit([{ id: 'w', title: '已写过的安排', landed: true }]).reason; });
      want('not-equivalent', 'A2：小改引入了新的人 / 新地点 / 灾变口吻 ⇒ not-equivalent 并逐类报出命中项');
      trip('not-equivalent', function () { return PAw.equivalent({ cast: ['阿明'] }, { cast: ['阿明', '查无此人甲'] }).reason; });
    }
    // ── B1+B2 gen-gate：四码（+ bad-round 复核）──
    //   四道闸门各报各的：跨线间隔(too-soon) / 上一章余波(aftermath-wait) / 新章静默期(quiet-period) /
    //   没有那一刻(no-aftermath)。把四道折成一个「不许」会让现场无法归因是哪一道卡着。
    const GGw = WA.genGate;
    if (GGw && typeof GGw.gate === 'function') {
      GGw.setSettings({ enabled: true, minGap: 3, chapterGap: 4, quietRounds: 3, interludeGap: 3 });
      want('no-aftermath', 'B1：上一章还没有收尾时刻 ⇒ 拒收（不把「没有那一刻」当成「已经等了很久」，那会让它当场放行）');
      trip('no-aftermath', function () { return GGw.gate('chapter', { round: 10 }).reason; });
      want('aftermath-wait', 'B1：收尾后余波不够 ⇒ 报哪一道闸门卡着与还要等几轮（wait 是「还要等」，不是「不许」）');
      trip('aftermath-wait', function () { return GGw.gate('chapter', { round: 10, aftermathAt: 9 }).reason; });
      want('quiet-period', 'B1：刚换章先把主线立住 ⇒ 新章静默期未过时拒插支线');
      trip('quiet-period', function () { return GGw.gate('thread', { round: 5, chapterOpenedAt: 4 }).reason; });
      want('gated-off', 'B1：总开关关闭 ⇒ gate 如实报 gated-off（不是「这一刻允许生成」）');
      trip('gated-off', function () {
        GGw.setSettings({ enabled: false });
        const r = GGw.gate('thread', { round: 1 });
        GGw.setSettings({ enabled: true });
        return r.reason;
      });
      trip('bad-round', function () { return GGw.gate('thread', { round: '不是数' }).reason; });
    }
  }
  // ── v2.202.0（第四批 Y7）：地图与关系可视化（engines/world-graph.js）三码 ──
  //   本仓口径（本扇区头注）：**新码必须有可执行见证**，不得静默进基线。三条各自用真 API 触发：
  //     ① bad-edge-kind —— 与 bad-kind **同一口径**的边侧入口。
  //        它治的病：白名单是判据面，未知类名整条拒收、不静默忽略。
  //        `graph({kinds:['nope']})` 早已有见证，而 `graph({edges:['nope']})` 首版**根本没校验**
  //        —— 探针实录：返回 `{ok:true, counts.edges:0}`，即「玩家以为这个来源没有边，
  //        事实是来源名打错了」两幅画面长得一样。本见证同时钉住「边侧与节点侧同宽」。
  //     ② source-absent —— bonds 边只有一条来源（`store.bonds.rows`）。
  //        骨架里它是 `{rows: []}`（**表在场、零行**），故「读不到这张表」必须显式摘掉才可达。
  //        这正是本码与「本来就没有」分家的地方（实测：摘掉前 `edges('bonds')` 是 ok:true/rows:0；
  //        摘掉后才是 ok:false/source-absent）—— 若把空表当成「源不可读」，玩家会
  //        在一张真存在的空表上看到「读不到」，两类事实从此在界面上同形。
  //     ③ ambiguous-label —— locate 的 label 面。首版只按 id 匹配，而 id 在界面上**从不显示**
  //        （「有出口、无从使用」）；加了 label 面就必然遇上重名，本码就是「重名不猜」的落点。
  //        夹具：两个不同 key、同一 name 的 people（id 面各不命中 ⇒ 才走到 label 面）。
  {
    const WGw = WA.worldGraph;
    if (WGw && typeof WGw.graph === 'function') {
      want('bad-edge-kind', 'Y7：边来源名单里出现未知类名 ⇒ 整条拒收并带回 edgeKinds（与节点侧 bad-kind 同口径，不做静默忽略）');
      trip('bad-edge-kind', function () { return WGw.graph({ edges: ['nope'] }).reason; });
      want('source-absent', 'Y7：bonds 的源头（store.bonds.rows）整个不在 ⇒ 如实报 source-absent（不是把空表读成「读不到」，也不是把读不到读成「本来就没有」）');
      trip('source-absent', function () {
        // ⚠ 归因走**公开口**取：`edges` 是模块内私有面（导出面只留页面真走的口，
        //   见 engines/world-graph.js 导出处的注释 —— nodes / edges / cycles 三面
        //   一律不导出）。首版这句写的是 `WGw.edges('bonds')`，踩在已摘除的口上：
        //   TypeError 被本函数的 try/catch 吞成「没跑出来」，门禁于是如实报
        //   「见证缺失（触发路径在、码跑不出）」—— 判据对象没变（仍是那条真归因），
        //   坏的是**通向它的路**。改走 `graph().absent.edgeKinds[]`：同一份归因，
        //   与 bad-edge-kind 同一族，且不为一条见证在接口面上重开旁路。
        WA.store.transact(function (d) { delete d.bonds; }, 'reject-witness:drop-bonds');
        const g = WGw.graph({ edges: ['bonds'] });
        const misses = (g.absent && g.absent.edgeKinds) || [];
        return misses.map(function (x) { return x.reason; }).concat([g.reason]);
      });
      want('ambiguous-label', 'Y7：按显示名定位命中多个同名节点 ⇒ 报 ambiguous-label 并列出候选（**不猜**：猜一个就等于替用户在两个人里选了一个）');
      trip('ambiguous-label', function () {
        WA.store.transact(function (d) {
          d.people = { p_1: { name: '同名者' }, p_2: { name: '同名者' } };
        }, 'reject-witness:amb');
        return WGw.locate('同名者').reason;
      });
    }
  }
  // ── v2.203.0（第四批 Y8）：规则包三码（engines/rule-pack.js）──
  //   与前面各段同规矩：新码必须带可执行见证（走真 API 真撞），不得静默进基线。
  //     · carries-world-facts —— 夹带世界事实在**写盘之前**被拦。这一条治的病最典型：
  //       发包方把 `people` 塞进 body 顶层，而消费方只读 `values` ⇒ 它一路沉默地进来又
  //       沉默地丢掉，而「这份包里其实带着一份人物表」在手上那份 JSON 里**肉眼可见**。
  //     · conflict —— 冲突的包在写盘之前被拒（不让「后启用的赢」）。
  //       见证走真冲撞：先把当前面钉在一个确定值上存包，再把当前面改成另一个值，
  //       于是两侧在**同一个设置键**上确定性地不同（不用猜库里的默认值）。
  //     · preset-world-absent —— 组合口取不到预设世界草稿面时如实拒一半。
  //       这一条判的是边界：本模块**不**自己读一遍世界（那会变成第二份真源）。
  {
    const RPw = WA.rulePack;
    if (RPw && typeof RPw.detect === 'function') {
      RPw.setSettings({ enabled: true });
      want('carries-world-facts', 'Y8：导入体顶层带着世界事实字段（人物/事件/地图）⇒ 写盘之前拒收并带回名单（不静默丢弃）');
      trip('carries-world-facts', function () {
        return [RPw.importPack(JSON.stringify({ rulePack: 1, name: 'w-carried', world: { a: 1 },
          values: { worldaxis_theme_settings_v1: { themes: [] } } })).reason];
      });
      want('conflict', 'Y8：包与当前面在同一个设置键上写了不同值 ⇒ 拒收并指出是哪一条（不做「后启用的赢」）');
      trip('conflict', function () {
        RPw.drop('w-conflict');
        if (WA.difficulty && WA.difficulty.setSettings) WA.difficulty.setSettings({ resistance: 'normal' });
        RPw.save('w-conflict', {});
        if (WA.difficulty && WA.difficulty.setSettings) WA.difficulty.setSettings({ resistance: 'hard' });
        const r = RPw.apply('w-conflict');
        if (WA.difficulty && WA.difficulty.setSettings) WA.difficulty.setSettings({ resistance: 'normal' });
        return [r.reason, (RPw.admit('w-conflict') || {}).reason];
      });
      want('preset-world-absent', 'Y8：组合口取不到预设世界草稿面 ⇒ 如实拒一半（本模块不自己读一遍世界 —— 那是第二份真源）');
      trip('preset-world-absent', function () {
        const keep = WA.presetWorld;
        try { WA.presetWorld = null; return [(RPw.compose({ pack: 'w-conflict' }).seed || {}).reason]; }
        finally { WA.presetWorld = keep; }
      });
      // 见证自己的夹具不许留在设置族里（后面的用例还用同一份现场）
      RPw.drop('w-conflict');
    }
  }
  // ── v2.203.0（第四批 Y9）：世界实验室五码（engines/world-lab.js）──
  //   Y9 的四个功能每一个都有「要联动的引擎缺席」与「读数面过期」两类归因，
  //   逐条各报各的 —— 把五道折成一个「不许」会让现场无法归因是哪一道卡着。
  {
    const WLw = WA.worldLab;
    if (WLw && typeof WLw.simulate === 'function') {
      WLw.setSettings({ enabled: true });
      if (WA.causal && WA.causal.setSettings) WA.causal.setSettings({ enabled: true });
      want('causal-absent', 'Y9：推进面（causal.tick）缺席 ⇒ 拒收而不是自己写一套推进逻辑（真跑与试演必须同一路径）');
      trip('causal-absent', function () {
        const keep = WA.causal;
        try { WA.causal = null; return [(WLw.simulate({ rounds: 1 }) || {}).reason]; }
        finally { WA.causal = keep; }
      });
      want('no-report', 'Y9：还没跑过沙盒推进就来读结果 / 采纳 ⇒ 如实报没有报告（不凭空给原因）');
      trip('no-report', function () {
        WLw.discard();
        return [(WLw.report({}) || {}).reason, (WLw.adopt({ index: 0 }) || {}).reason];
      });
      want('stale-report', 'Y9：跑完沙盒之后世界变过了 ⇒ 这份报告已不是当前结论，采纳它按 stale-report 拒收（不静默按旧结论写真世界）');
      trip('stale-report', function () {
        WLw.simulate({ rounds: 2 });
        WA.store.transact(function (d) { d.__waStaleLab = (d.__waStaleLab || 0) + 1; }, 'reject-witness:lab-stale');
        const r = WLw.adopt({ index: 0 });
        WA.store.transact(function (d) { delete d.__waStaleLab; }, 'reject-witness:lab-stale-restore');
        return [r.reason];
      });
      want('commit-absent', 'Y9：选择性采纳必须走 U2 的统一提交 ⇒ 提交面缺席时拒收，不退回自己开事务（回执与世界写入同一 draft）');
      trip('commit-absent', function () {
        WLw.simulate({ rounds: 2 });
        const keep = WA.commit;
        let got = '';
        try { WA.commit = null; got = (WLw.adopt({ index: 0 }) || {}).reason || ''; }
        finally { WA.commit = keep; }
        return [got];
      });
      want('beat-ledger-absent', 'Y9：拍账（beatLedger.view）缺席 ⇒ 拍引擎联动拒收，不自造一份拍序');
      trip('beat-ledger-absent', function () {
        const keep = WA.beatLedger;
        try { WA.beatLedger = null; return [(WLw.beats({ ahead: 2 }) || {}).reason]; }
        finally { WA.beatLedger = keep; }
      });
      // -- v2.223.0(N7):多引擎适配器面的「无真目标」归因(engines/world-lab.js) --
      //   本码由 N7 新增:probeCall 逐类取**真源**目标(经济类的被授者 / 物流类的货运单),
      //   取不到时**如实不调**并报 no-subject —— 本口**不编**一个主体出来喂它。
      //   它与「结构上跑不进副本」是两件事:N7 的五档处置里它落 skipped-absent(缺席),
      //   而不是 skipped-unsafe(隔离不可用)。
      //   见证手法同 stale-report:临时清空 live 主体面 ⇒ 探针取不到目标;跑完在 finally 里
      //   按**原引用**还原(不留痕)。
      want('no-subject', 'N7:适配器取不到真目标主体(经济无被授者 / 物流无货运单)⇒ 如实不调,不编一个主体出来喂它');
      trip('no-subject', function () {
        const st0 = WA.store.get() || {};
        const keepP = st0.people, keepF = st0.freight;
        let got = [];
        try {
          WA.store.transact(function (d) { d.people = {}; d.freight = { shipments: [] }; },
            'reject-witness:lab-no-subject');
          const tb = WLw.adapterTable({});
          got = (tb.rows || []).filter(function (r) { return r.outReason === 'no-subject'; })
            .map(function (r) { return r.outReason; });
        } finally {
          WA.store.transact(function (d) { d.people = keepP || {}; d.freight = keepF || { shipments: [] }; },
            'reject-witness:lab-no-subject-restore');
        }
        return got;
      });
      WLw.discard();
    }
  }
  // v2.203.0 收口：还原见证期间被打开的四个拍引擎（见函数头的收卷契约）。
  //   放在 return 之前、**不带条件** —— 中途抛错时调用方的 try/catch 仍会走到这里之外，
  //   故本还原只保证正常路径；异常路径由调用方（coverage / gate）自持宿主副本兜底。
  // ── v2.211.0(优化 Q1):入口侧四个码(index.js)──
  //   为什么这四个码必须**带可执行见证**而不是进死表:它们都由外部条件触发,不是结构上不可达 ——
  //   「扩展目录被部分同步 / 被杀毒清理掉一两个文件」触发 load-integrity,
  //   「用户点了重试、而那个模块其实没失败过」触发 not-failed,都是现网会发生的局面。
  //   死表是「已证不可达」的归宿,把它们塞进去是不实陈述。
  //
  //   【为什么不 require index.js】它是 IIFE,末尾 `whenReady(init)` 会真的去跑装载与 UI 挂载:
  //   在门禁进程里 require 它等于启动一整套运行时,并污染其他用例共用的 WA 面。
  //   本仓已有先例:tests/run.js 就是从**源码切片**里取出 loadScript 段、在独立沙箱里重编译。
  //   这里同一手法:四个口各自切出真源码,在一个最小上下文里重编译。
  //   这不是「第二份实现」—— 切出来的就是产品源码本身;锚点不在即抛,门禁随之点名(不静默)。
  {
    const IdxFace = (function () {
      const _fs = require('fs'), _path = require('path'), _vm = require('vm');
      const raw = _fs.readFileSync(_path.join(__dirname, '..', 'index.js'), 'utf8');
      function cut(fromMark, toMark) {
        const i = raw.indexOf(fromMark);
        if (i < 0) throw new Error('index.js 切片起点不在: ' + fromMark.slice(0, 40));
        const j = raw.indexOf(toMark, i);
        if (j < 0) throw new Error('index.js 切片终点不在: ' + toMark.slice(0, 40));
        return raw.slice(i, j);
      }
      const bid = (/const BUILD_ID = '([^']+)';/.exec(raw) || [])[1];
      if (!bid) throw new Error('index.js 里取不到 BUILD_ID 声明(同版加载的真源不见了)');
      const G = {};
      G.window = G; G.global = G; G.console = console;
      G.localStorage = (WA.mainWin && WA.mainWin.localStorage) || global.localStorage || {};
      const ctx = _vm.createContext(G);
      const w = G.window.WorldAxis = {};
      // 切片里的 `WA` / `BUILD_ID` / `VERSION` 都是**模块作用域**绑定,故必须同名给足:
      //   少一个就是 ReferenceError,而不是「见证跑不出来」(两者的差别对读的人很重要)。
      G.WA = w; G.BUILD_ID = bid; G.VERSION = 'witness';
      w.BUILD_ID = bid; w.VERSION = 'witness';
      w.log = function () {};
      // 见证只走早退分支;真走到装载时**如实抛** —— 那说明「见证的假设不成立」,该现形而不是静默。
      w.loadScript = function () { throw new Error('witness: loadScript 不该被调到'); };
      _vm.runInContext(cut('  WA.loaderStatus = function () {', '\n  // ── v2.211.0(优化 Q1)· 启动完整性'),
        ctx, { filename: 'index.js#loaderStatus' });
      _vm.runInContext(cut('  WA.loaderIntegrity = function () {', '  /** 写侧闸门转出'),
        ctx, { filename: 'index.js#loaderIntegrity' });
      _vm.runInContext(cut('  WA.writeGate = function () {', '  /**\n   * 恢复入口'),
        ctx, { filename: 'index.js#writeGate' });
      _vm.runInContext(cut('  WA.loadRetry = function (rel) {', '\n  // ── 主初始化 ───'),
        ctx, { filename: 'index.js#loadRetry' });
      return { WA: w, ctx: ctx };
    })();
    /** 造一个「装载面状态在场、失败表为空」的状态。
     *  ⚠ Map 必须是**该上下文自己的**:`instanceof Map` 跨 realm 失效,外层 new Map() 会让
     *    `state.failed instanceof Map` 判假 ⇒ 落到 no-loader-state,这两个码就永远见证不到
     *    (首轮实测即如此,而那与真源码的行为无关)。 */
    function mkState() {
      return require('vm').runInContext(
        '({ failed: new Map(), loaded: new Map(), failedCdnAt: new Map() })', IdxFace.ctx);
    }
    want('load-integrity', 'Q1:入口侧完整性判定**自身异常** ⇒ 收紧为拒写(与 store 内部的 fail-open 取向相反:'
      + '判定面已经不可信时还放行写,等于默默把闸门关掉)');
    trip('load-integrity', function () {
      const keep = IdxFace.WA.store;
      try {
        IdxFace.WA.store = { writeGate: function () { throw new Error('store face hostile'); } };
        return [IdxFace.WA.writeGate().reason];
      } finally { IdxFace.WA.store = keep; }
    });
    // 下面三条都在 async 接口上(loadRetry 是 async IIFE)⇒ 必须走 tripAsync。
    //   同步还原状态的写法是**有意的**:它顺带立一条隐性判据 —— 这三个早退分支都在函数体的
    //   同步段里判完(调用返回时结果已定)。若哪天有人把判定改成「先 await 再判」,这里就拿不到
    //   结果 ⇒ 见证 missing ⇒ 红灯。那个契约变化应当被看见,而不是被一句「反正是异步的」糊过去。
    want('no-loader-state', 'Q1:loadRetry 在装载面状态**整体缺席**时如实拒收(不假装重试过)');
    tripAsync('no-loader-state', function () {
      const keep = IdxFace.WA.__loaderState;
      try {
        IdxFace.WA.__loaderState = undefined;
        // 返回**原始 promise**:`tripAsync` 自己负责在原上下文里注册并读回。
        //   为什么不在主 realm 派生 `.then`:实测(probe_x5)该派生会把内层 then 的
        //   回调排进**主 realm** 的 microtask 队列,而主 realm 在 JS 栈执行期内没有
        //   可用的同步泵 ⇒ 即便换了手法也拿不到(这正是前一版修法失败的原因)。
        return IdxFace.WA.loadRetry('core/commit.js');
      } finally { IdxFace.WA.__loaderState = keep; }
    });
    want('missing-rel', 'Q1:loadRetry 不传 rel ⇒ 如实拒收(不猜「你想重试哪一个」)');
    tripAsync('missing-rel', function () {
      const keep = IdxFace.WA.__loaderState;
      try {
        IdxFace.WA.__loaderState = mkState();
        return IdxFace.WA.loadRetry('');
      } finally { IdxFace.WA.__loaderState = keep; }
    });
    want('not-failed', 'Q1:loadRetry 收到**不在失败表里**的 rel ⇒ 如实说 not-failed'
      + '(不替用户「清一下表」、不把一次白点记成一次修复)');
    tripAsync('not-failed', function () {
      const keep = IdxFace.WA.__loaderState;
      try {
        IdxFace.WA.__loaderState = mkState();
        return IdxFace.WA.loadRetry('core/commit.js');
      } finally { IdxFace.WA.__loaderState = keep; }
    });
  }
  // ── v2.222.0（拓展 N4）：调查证据工作台（engines/evidence-board.js）的三个新码 ──
  //   三个码是**同一件事的三张面孔**：编排面把来源模块的口调崩了，不吞成「没发生」
  //   也不折成编排层自造码，而是如实记下**是哪个来源抛的**（rumor / investigation /
  //   noesis 三条路各自成码）。为什么必须分列而不是合成一个 `threw`：
  //   现场据此决定去哪一侧排障（链面 / 线索面 / 知情面），合成一栏就再也答不出。
  //   见证全部走**真 API**（retract / gather / playerView），只在调用期间把来源口换成抛错桩，
  //   finally 原样还原 —— 不改源码、不碰存档。
  {
    const EBw = WA.evidenceBoard;
    if (EBw && typeof EBw.retract === 'function') {
      const keepEvb = EBw.getSettings();
      const keepRumorW = WA.rumor, keepInvW = WA.investigation, keepNoeW = WA.noesis;
      EBw.setSettings({ enabled: true });
      if (WA.probe && typeof WA.probe.setSettings === 'function') WA.probe.setSettings({ enabled: true });
      let cidW = '';
      try { cidW = (WA.probe.open('见证：证据工作台', [{ id: 'h0', text: '甲' }, { id: 'h1', text: '乙' }]) || {}).id || ''; } catch (e) { cidW = ''; }
      // ① rumor 面抛错 ⇒ 记 rumor-threw（**不是**把这次撤回当成没发生：回执里带着它）
      want('rumor-threw', 'N4：撤回转述链时 rumor 面抛错 ⇒ 记 rumor-threw（层/完整位读不出来也不静默当没撤）');
      tripDeep('rumor-threw', function () {
        let out = '';
        try {
          WA.rumor = { refute: function () { throw new Error('rumor down'); } };
          const r = EBw.retract(cidW, { kind: 'rumor', chainId: 'rm_账本去向', from: '甲', to: '乙' });
          out = (r.retract || {}).reason;
        } finally { WA.rumor = keepRumorW; }
        return [out];
      });
      // ② 线索面抛错 ⇒ 记 investigation-threw（顶层可见：这条口只做一件事，没有外层码）
      want('investigation-threw', 'N4：调查动作时线索面抛错 ⇒ 顶层的 investigation-threw（不折成编排层自造码，现场据此去查线索面）');
      trip('investigation-threw', function () {
        let out = '';
        try {
          WA.investigation = { investigate: function () { throw new Error('investigation down'); } };
          out = (EBw.gather(cidW, { clueId: 'c1', by: '甲', receiptId: 'r1' }) || {}).reason;
        } finally { WA.investigation = keepInvW; }
        return [out];
      });
      // ③ 知情面抛错 ⇒ 记 noesis-threw（嵌在玩家行的 knowsWhy —— 与「知道与否」同列，
      //    因为「问不出来」正是玩家图谱必须如实呈现的一格）
      want('noesis-threw', 'N4：玩家图谱问知情面时抛错 ⇒ 行上如实记 noesis-threw（「问不出来」与「不知道」必须分得开）');
      tripDeep('noesis-threw', function () {
        let out = '';
        try {
          WA.noesis = { knows: function () { throw new Error('noesis down'); } };
          const pv = EBw.playerView(cidW, { person: '甲', facts: { h0: '账本去向' } });
          out = ((pv.rows || [])[0] || {}).knowsWhy;
        } finally { WA.noesis = keepNoeW; }
        return [out];
      });
      EBw.setSettings(keepEvb);
      if (WA.probe && typeof WA.probe.setSettings === 'function') WA.probe.setSettings({ enabled: false });
      WA.store.transact(function (d) { d.probe = { cases: [] }; }, 'reject-witness:n4-clear');
    }
  }
  // ── v2.225.0(优化 Q8):面板专家面折叠的两条新码 ──
  //   走**真装载 UI + 真点击**(与上面 B5/B6 那五条面板码同规格),不打桩产品源码。
  //   两条各自成词的理由:处置相反 —— `unknown-section` 要人回去改**段 id**
  //   (页名与段集合都由返回体带回),`fold-module-missing` 要人去看**模块装载**
  //   (折叠模块压根没装上,段 id 对得再准也没用)。合成一个「折叠失败了」,
  //   这两种病因在读数上就再也分不开。
  {
    const g4 = require('./ui-gate-sync.js');
    const env4 = g4.fresh();
    const W4 = env4.WA, dom4 = env4.dom;
    W4.ui.open();
    const panel4 = dom4.getElementById('wa-panel');
    // 1 段 id 拼错 ⇒ 模块侧如实拒收并带回认得的集合(不静默当展开)。
    want('unknown-section', 'Q8:折叠面收到表外的段 id ⇒ unknown-section(与 unknown-page 分开报,处置不同)');
    trip('unknown-section', function () { return [W4.panelFold.isCollapsed('tools', '__q8_no_such_sec').reason]; });
    // 2 折叠模块缺席时点钮 ⇒ 绑定层如实报出(拒收写日志,不静默无效)。
    want('fold-module-missing', 'Q8:折叠模块缺席时点折叠钮 ⇒ 面板绑定层如实报出(不静默当展开)');
    tripDeep('fold-module-missing', function () {
      const keep = W4.panelFold;
      try {
        const tabs4 = panel4.querySelectorAll('.wa-tab');
        const t4 = tabs4.filter(function (x) { return x.dataset && x.dataset.page === 'tools'; })[0];
        if (t4) t4.click();
        const body4 = panel4.querySelector('.wa-body');
        const btns4 = body4 ? body4.querySelectorAll('[data-foldt]') : [];
        if (!btns4.length) return '';
        W4.panelFold = undefined;        // 只摘模块(产品源码一行未动)
        btns4[0].click();
        return (W4.eventLog || []).map(function (e) {
          return String(e.level) + ':' + String(e.msg) + ':' + String(e.data);
        }).join('|');
      } finally { W4.panelFold = keep; }
    });
  }
  // ── v2.227.0(拓展 N9):三项目剧情事件闭环(engines/story-loop.js)的五条新码 ──
  //   同 U2/Q8 先例:它们是本版**新增的公开失败归因**,不是「存量未分类」;不给见证就等于
  //   让门禁替我们说「这些码没人会跑到」。全部走**真 API**(只在内存里临时摘掉/替换对端,
  //   产品源码一行未动),并在 finally 里无条件还原。
  {
    const SLw = WA.storyLoop;
    if (SLw && typeof SLw.candidates === 'function') {
      const keepPBw = WA.phoneBridge, keepLRw = WA.lonshaReader, keepCAw = WA.causal;
      const keepSLw = SLw.getSettings ? SLw.getSettings() : null;
      const keepPBcfg = (keepPBw && keepPBw.getSettings) ? keepPBw.getSettings() : null;
      try {
        if (SLw.setSettings) SLw.setSettings({ enabled: true, windowMs: 6 * 60 * 60 * 1000 });
        // ⚠ **入站桥默认是关的**:不开它,`noteAction` 根本不会把这笔操作记进台账,
        //   于是 opTrace 一律 unknown-op —— 后面三条码的路上都断在「操作不存在」这一步
        //   (首轮 consumer-missing 报「见证缺失」就是这个原因,码本身没坏)。
        if (keepPBw && keepPBw.setSettings) keepPBw.setSettings({ enabled: true });
        // ⚠ **顺序要紧**:原因必须**先**在世界里 —— 否则 confirm 会停在更早的 unknown-cause 闸上,
        //   `add-chain-threw` 那条路径根本走不到(首轮就是这样:两条码报「见证缺失」,而码本身没坏)。
        WA.store.transact(function (d) {
          d.worldFacts = (d.worldFacts || []);
          if (!d.worldFacts.some(function (x) { return x && (x.key === 'witness:n9-cause'); })) {
            d.worldFacts.push({ id: 'wf_n9w', key: 'witness:n9-cause', value: '见证因', scope: 'world', source: 'reject-v2780', at: 1 });
          }
        }, 'reject-witness:n9-cause');
        // 1 入站桥缺席 ⇒ **入站边在它那边**,本模块如实拒,不装作闭环可用。
        want('inbound-bridge-missing', 'N9:入站桥缺席 ⇒ candidates/confirm 如实拒 inbound-bridge-missing(「少一根边」不许读成「没事」)');
        trip('inbound-bridge-missing', function () {
          WA.phoneBridge = undefined;                 // 只摘模块(产品源码一行未动)
          const r1 = SLw.candidates({});
          const r2 = SLw.confirm('op-any', { cause: 'x' });
          return [r1.reason, r2.reason];
        });
        WA.phoneBridge = keepPBw;
        if (keepPBw && keepPBw.noteAction) keepPBw.noteAction({ opId: 'witness:n9-op', act: 'block', at: Date.now() });
        // 2 缺原因 ⇒ **不凭空造因**(不替手机侧编一个原因)。
        want('no-cause', 'N9:confirm 没给原因 ⇒ no-cause(手机侧按了一下不等于我替它编一个因)');
        trip('no-cause', function () { return SLw.confirm('witness:n9-op', {}).reason; });
        // 3 建链抛错 ⇒ add-chain-threw(不把异常吞成「已落地」)。
        want('add-chain-threw', 'N9:causal.addChain 抛错 ⇒ add-chain-threw 并报出断在 add-chain 那一步');
        tripDeep('add-chain-threw', function () {
          const keepAdd = keepCAw.addChain;
          try {
            keepCAw.addChain = function () { throw new Error('witness:add-chain down'); };
            return SLw.confirm('witness:n9-op', { cause: 'witness:n9-cause' });
          } finally { keepCAw.addChain = keepAdd; }
        });
        // 4 接线抛错 ⇒ link-threw(链已建成而接线失败:如实报**断在哪一步**)。
        want('link-threw', 'N9:phoneBridge.linkChain 抛错 ⇒ link-threw(不假装整笔没发生,chainId 照样带回)');
        tripDeep('link-threw', function () {
          if (keepPBw && keepPBw.noteAction) keepPBw.noteAction({ opId: 'witness:n9-op2', act: 'block', at: Date.now() });
          const keepLink = keepPBw.linkChain;
          try {
            keepPBw.linkChain = function () { throw new Error('witness:link down'); };
            return SLw.confirm('witness:n9-op2', { cause: 'witness:n9-cause' });
          } finally { keepPBw.linkChain = keepLink; }
        });
        // 5 上游记忆消费方缺席 ⇒ consumer-missing(第三段缺席如实报,不编一本账顶替)。
        want('consumer-missing', 'N9:trace 的第三段(上游记忆账本)消费方缺席 ⇒ consumer-missing,不把两段说成三段齐');
        tripDeep('consumer-missing', function () {
          WA.lonshaReader = undefined;
          return SLw.trace('witness:n9-op');
        });
      } finally {
        WA.phoneBridge = keepPBw; WA.lonshaReader = keepLRw; WA.causal = keepCAw;
        if (keepSLw && SLw.setSettings) SLw.setSettings(keepSLw);
        if (keepPBcfg && keepPBw.setSettings) keepPBw.setSettings(keepPBcfg);
      }
    }
  }
  // ── v2.228.0 / v2.229.0(拓展 N10 / N11):三个新码 —— 同 U2/Q8/N9 先例,
  //   它们是本版**新增的公开失败归因**,不是「存量未分类」;不给见证就等于让门禁
  //   替我们说「这些码没人会跑到」。全部走**真 API**(产品源码一行未动)。
  {
    // ① bad-diff(gauge.bandOf,占比制):差值非有限 ⇒ 拒收,不把它当成第 0 档。
    //   与 bad-need 是**两条**码:分母坏与分子坏是两件事(一个不猜分母、一个不猜差值)。
    if (WA.gauge && typeof WA.gauge.bandOf === 'function') {
      want('bad-diff', 'N11:gauge.bandOf 差值非有限 ⇒ bad-diff(不把「算不出来」读成第 0 档)');
      trip('bad-diff', function () { return [WA.gauge.bandOf(NaN, 40).reason]; });
    }
    // ② no-hit(retrieval,查无结果成**一态**):三边皆无命中 ⇒ 如实报 no-hit,
    //   而不是把它读成「一切正常 / 这件事没发生过」。
    if (WA.retrieval && typeof WA.retrieval.audit === 'function') {
      want('no-hit', 'N10:retrieval 三边皆无命中 ⇒ 看门显式报 no-hit(「没检索到」≠「没发生过」)');
      tripDeep('no-hit', function () {
        const keepCfg = WA.retrieval.getSettings ? WA.retrieval.getSettings() : null;
        try {
          WA.retrieval.setSettings({ enabled: true });
          return WA.retrieval.audit({ text: 'zzz-no-such-token-zzz' });
        } finally { if (keepCfg && WA.retrieval.setSettings) WA.retrieval.setSettings(keepCfg); }
      });
    }
    // ③ reasoning-only(reasoning.checkBody,推理不冒充产出):剥去思考段后为空 ⇒ 拒收。
    //   关键差别:它是**区别于** empty-text 的另一条码 ——「只写了思考」与「什么都没写」
    //   在读数上必须分得开(合成一条就把「模型跑了但没产出」读成「模型没跑」)。
    if (WA.reasoning && typeof WA.reasoning.checkBody === 'function') {
      want('reasoning-only', 'N11:reasoning.checkBody 正文全是思考段 ⇒ reasoning-only(与 empty-text 分列)');
      trip('reasoning-only', function () {
        const keep = WA.reasoning.getSettings ? WA.reasoning.getSettings() : null;
        try {
          WA.reasoning.setSettings({ enabled: true, minBodyChars: 1 });
          const r = WA.reasoning.checkBody('<reasoning>abc</reasoning>');
          return [r && r.reason];
        } finally { if (keep && WA.reasoning.setSettings) WA.reasoning.setSettings(keep); }
      });
    }
  }
  // ── v2.231.0（OPT 批次收尾）：本批新增引擎带来的**未分类码** —— 逐条补见证 ──
  //   它们是「写在了源码里、却没人跑过」的码，而一个从未被观察过的码，
  //   下一次被改成别的意思也没人知道（与 U2/Q8/N9/N10/N11 同规）：
  //   全部走**真 API**，产品源码一行未动；跟随设置在 finally 里无条件还原。
  //   修完仍有码跑不出来 ⇒ 门禁照红，不静默、不延后、不写进「死表」蒙过去。
  //   本段另修一条**静默失效**的既有见证：in-transit（现场说明写在 act 那一段里）。
  {
    // ① floorSettle.rollback：这一楼记的键**全被后续楼层改过** ⇒ 无一可退。
    //   它与「退回了 0 个键」是两件事：后者会被读成「退过了、只是没变化」。
    if (WA.floorSettle && typeof WA.floorSettle.rollback === 'function') {
      const keepFS = WA.floorSettle.getSettings ? WA.floorSettle.getSettings() : null;
      try {
        if (WA.floorSettle.setSettings) WA.floorSettle.setSettings({ enabled: true });
        if (WA.floorSettle.reset) WA.floorSettle.reset();
        WA.store.transact(function (d) {
          d.floorSettle = { entries: [{ floor: 0, sig: 'witness:sig-allconflict', chatId: WA.store.chatId(),
            at: 1, changed: 1, state: 'live',
            keys: { __wKeyAllConflict: { before: 1, had: true, h: 999999, gone: false } }, skipped: [] }] };
          d.__wKeyAllConflict = 7;   // 当前值与记账里的指纹**不一致** ⇒ 进 conflicts
          return true;
        }, 'witness:floor-settle-allconflict');
        want('all-conflict', 'floorSettle.rollback：这一楼记的键全被后续楼层改过 ⇒ 无一可退，如实报 all-conflict');
        trip('all-conflict', function () { return [WA.floorSettle.rollback(0).reason]; });
        // ② onFloorEvent 落在**非末楼**：只出范围（后面还有几楼、动了什么），不擅自回退。
        WA.store.transact(function (d) {
          d.floorSettle = { entries: [{ floor: 1, sig: 'witness:sig-scope', chatId: WA.store.chatId(),
            at: 2, changed: 1, state: 'live',
            keys: { __wKeyScope: { before: 1, had: true, h: 1, gone: false } }, skipped: [] }] };
          return true;
        }, 'witness:floor-settle-scope');
        want('scope', 'floorSettle.onFloorEvent：中间楼被删（非末楼）⇒ 只出范围，不擅自回退（口径 ④）');
        // 前提**自己搭**：scope 只在「被删的不是末楼」时产出，而末楼判定读宿主聊天长度
        //   （floorNow = chat.length-1）。全量回归里前面若干用例会 `__mockChat.length = 0`
        //   把聊天清空 ⇒ floorNow 返回 null ⇒ isLast 恒真 ⇒ 一律走 rollback，
        //   于是这条码「有见证却跑不出」。见证的前提不能由别人留下什么决定：
        //   临时铺 3 楼（末楼=2，删第 1 楼即中间楼），跑完**无条件**还原原引用。
        const ctxFS = (function () {
          try {
            const w = WA.mainWin || (typeof window !== 'undefined' ? window : null);
            const st = w && w.SillyTavern;
            return (st && st.getContext) ? st.getContext() : null;
          } catch (e) { return null; }
        })();
        const keepChatFS = ctxFS ? ctxFS.chat : undefined;
        try {
          if (ctxFS) ctxFS.chat = [{ is_user: true, mes: 'witness:floor-0' },
            { is_user: false, mes: 'witness:floor-1' }, { is_user: true, mes: 'witness:floor-2' }];
          trip('scope', function () { return [WA.floorSettle.onFloorEvent('deleted', { index: 1 }).reason]; });
        } finally {
          if (ctxFS) ctxFS.chat = keepChatFS;
        }
      } finally {
        WA.store.transact(function (d) {
          delete d.__wKeyAllConflict; delete d.__wKeyScope;
          d.floorSettle = { entries: [] }; return true;
        }, 'witness:floor-settle-restore');
        if (keepFS && WA.floorSettle.setSettings) WA.floorSettle.setSettings(keepFS);
      }
    }
    // ③ vitals.sweep：**首次见到世界钟** ⇒ 只记锚点，不追溯推进（不猜「之前过了多久」）。
    //   它与 no-clock / same-day 分列 —— 三条各是一种「这轮不推进」的**具名**理由，
    //   合成一条就把「没有钟」和「刚认钟」读成同一件事。
    if (WA.vitals && typeof WA.vitals.sweep === 'function') {
      const keepVT = WA.vitals.getSettings ? WA.vitals.getSettings() : null;
      try {
        if (WA.vitals.setSettings) WA.vitals.setSettings({ enabled: true });
        WA.store.transact(function (d) {
          delete d.clock; if (d.vitals) delete d.vitals.lastSweepDay; return true;
        }, 'witness:vitals-clear');
        want('anchored', 'vitals.sweep：首次见到世界钟 ⇒ 只记锚点、不追溯推进（不猜之前过了多久）');
        trip('anchored', function () {
          WA.store.transact(function (d) { d.clock = { dayIndex: 5 }; return true; }, 'witness:vitals-day');
          return [WA.vitals.sweep().reason];
        });
      } finally { if (keepVT && WA.vitals.setSettings) WA.vitals.setSettings(keepVT); }
    }
    // ④⑤ 共用夹具：**本段自带人物与地点** —— 本文件里前面若干见证会把 people 表整体重写
    //   （实测：走到这里时 people 里只剩别人 seed 的人），借别人的夹具就是「靠顺序活着」，
    //   而 in-transit 那条刚刚因此静默失效过一次。自己 seed，自己收。
    if (WA.act && typeof WA.act.add === 'function') {
      WA.store.transact(function (d) {
        d.people = d.people || {};
        d.people['p_丁'] = { id: 'p_丁', name: '丁', resources: {}, updatedAt: 1,
          life: { goals: [{ id: 'g1', text: '见证：修堤', obstacle: '', status: 'active' }] } };
        return true;
      }, 'witness:seed-ding');
    }
    // ④ act.advance：挂钩的委托已取消 ⇒ 工作如实记成失败并给出 contract-cancelled。
    //   这是**两模块交界**的码（act 的结算读 commission 的状态）：只在真接上委托时才出现，
    //   故见证也必须真建一份委托、真取消它 —— 不靠桩函数把码「打印」出来。
    if (WA.act && typeof WA.act.add === 'function' && WA.commission && typeof WA.commission.create === 'function') {
      const keepCM = WA.commission.getSettings ? WA.commission.getSettings() : null;
      try {
        if (WA.commission.setSettings) WA.commission.setSettings({ enabled: true });
        const madeC = WA.commission.create({ title: 'witness-contract-cancelled', principal: '甲', agent: '乙',
          reward: 0, stages: [{ label: 'S1' }] });
        const rowC = WA.act.add('丁', { kind: 'work', goalId: 'g1', duration: 10, contractId: madeC && madeC.id });
        WA.act.admit(rowC && rowC.id, 6000000);
        if (madeC && madeC.ok === true) WA.commission.cancel(madeC.id, 'witness');
        want('contract-cancelled', 'act.advance：挂钩的委托已取消 ⇒ 如实记成失败并给出 contract-cancelled');
        trip('contract-cancelled', function () {
          WA.act.advance(6000010);
          return (WA.store.get().acts.rows || []).filter(function (x) { return x && x.id === (rowC && rowC.id); })
            .map(function (x) { return x.reason; });
        });
      } finally { if (keepCM && WA.commission.setSettings) WA.commission.setSettings(keepCM); }
    }
    // ⑤ act.advance：行动钉着的那条**世界消息已不在台账** ⇒ 如实报 message-missing。
    //   「不重发」是这条的要害：重发会把同一句话再送一遍（收件人收到两份副本）。
    if (WA.act && typeof WA.act.add === 'function' && WA.world && typeof WA.world.messages === 'function') {
      const keepW = WA.world.getSettings ? WA.world.getSettings() : null;
      try {
        if (WA.world.setSettings) WA.world.setSettings({ enabled: true });
        WA.world.addPlace({ name: '丙', kind: 'public' });
        WA.world.addPlace({ name: '丁', kind: 'public' });
        WA.world.addRoad('丙', '丁', 1);
        const rowM = WA.act.add('丁', { kind: 'tell', goalId: 'g1', to: '丁', text: 'witness:msg-missing', duration: 10 });
        WA.act.admit(rowM && rowM.id, 7000000);
        WA.act.advance(7000010);   // 第一轮：真发出那条世界消息（msgId 钉在行上）
        want('message-missing', 'act.advance：行动钉着的世界消息已不在台账 ⇒ 如实报 message-missing（不重发）');
        trip('message-missing', function () {
          WA.store.transact(function (d) { if (d.world) d.world.messages = []; return true; }, 'witness:msg-clear');
          WA.act.advance(7000020);
          return (WA.store.get().acts.rows || []).filter(function (x) { return x && x.id === (rowM && rowM.id); })
            .map(function (x) { return x.reason; });
        });
      } finally { if (keepW && WA.world.setSettings) WA.world.setSettings(keepW); }
    }
    // ⑤b relationGraph.directedOf：任一端为空 ⇒ 如实报 missing-end。
    //   它与 no-stance 分列：「没给全两端」与「两端都在、只是没有立场」是两件事，
    //   合成一条就把「我们递了个残缺输入」读成「这段关系没立场」。
    if (WA.relationGraph && typeof WA.relationGraph.directedOf === 'function') {
      want('missing-end', 'relationGraph.directedOf：任一端为空 ⇒ 如实报 missing-end（与 no-stance 分列）');
      trip('missing-end', function () { return [WA.relationGraph.directedOf('甲', '').reason]; });
    }
    // ⑥ outlineInject.preview：宿主在、能力在，但**配不出世界书** ⇒ 如实报 no-book，不猜一本出来。
    //   本口是 async（要真读宿主）⇒ 走 tripAsync（同步推进 microtask；泵不动即判 missing）。
    if (WA.outlineInject && typeof WA.outlineInject.preview === 'function') {
      const keepOI = WA.outlineInject.getSettings ? WA.outlineInject.getSettings() : null;
      const keepWBC = (WA.wbInject && WA.wbInject.getConfig) ? WA.wbInject.getConfig() : null;
      // 前提**自己搭**：`no-book` 的语义是「三处都配不出书」，第三处是宿主
      //   worldInfoSettings.world_names 里找配套书名（findCompanionName）。全量回归里
      //   那份名单会被常驻成 ['WorldAxis'] ⇒ 恒命中 ⇒ 这条码永远跑不出。
      //   只清 setConfig 不够 —— 前两处是「自己声明」，第三处是「宿主现场」。
      //   临时摘掉宿主书名列表，跑完**无条件**还原（原值可能是 undefined）。
      const ctxNB = (function () {
        try {
          const w = WA.mainWin || (typeof window !== 'undefined' ? window : null);
          const st = w && w.SillyTavern;
          return (st && st.getContext) ? st.getContext() : null;
        } catch (e) { return null; }
      })();
      const keepWIS = ctxNB ? ctxNB.worldInfoSettings : undefined;
      try {
        if (WA.wbInject && WA.wbInject.setConfig) WA.wbInject.setConfig({ worldbookName: '' });
        if (WA.outlineInject.setSettings) WA.outlineInject.setSettings({ enabled: true, worldbookName: '' });
        if (ctxNB) ctxNB.worldInfoSettings = { world_names: [] };
        want('no-book', 'outlineInject.preview：配不出世界书 ⇒ 如实报 no-book（不猜一本、也不静默借用别人的）');
        tripAsync('no-book', function () { return WA.outlineInject.preview('# 大纲', {}); });
      } finally {
        if (ctxNB) {
          if (keepWIS === undefined) delete ctxNB.worldInfoSettings;
          else ctxNB.worldInfoSettings = keepWIS;
        }
        if (keepWBC && WA.wbInject.setConfig) WA.wbInject.setConfig(keepWBC);
        if (keepOI && WA.outlineInject.setSettings) WA.outlineInject.setSettings(keepOI);
      }
    }
  }
  // ── v2.231.0（优化 OPT-8）：四个新码逐条补**可执行见证** ──────────────
  //   它们是「写在了源码里、却没人跑过」的码。四条各自是一种**具名**理由，两两不可合并：
  //     · `no-economy` / `no-judge` —— 这一局**没声明**（⇒ 执行器沿用旧常量，合法状态）；
  //     · `attrs-off`              —— 这一局**显式关掉**了判定（非数值叙事）；
  //     · `attrs-empty`            —— 声明了判定面却给不出合法属性名（**声明写坏了**）。
  //   合并任意两条，都会让两种处置相反的处境在读数上长得一样（「关掉」要改写叙事方式，
  //   「写坏了」要去补声明，「没声明」什么都不用做）。
  {
    if (WA.recipe && typeof WA.recipe.economySpec === 'function') {
      want('no-economy', 'OPT-8：配方未声明经济面 ⇒ 如实报 no-economy（不回落成银元 —— 回落会让「声明了元」与「没声明」长得一样）');
      trip('no-economy', function () { return [WA.recipe.economySpec('urban').reason]; });
      want('no-judge', 'OPT-8：配方未声明判定面 ⇒ 如实报 no-judge（不回落成旧六属性 —— 同理）');
      trip('no-judge', function () { return [WA.recipe.judgeSpec('urban').reason]; });
    }
    // attrs-off：真 apply 一张**显式关闭判定**的配方（history），再真调求值器。
    //   它与「没声明」分列的要害在这里可观测：同一个公式，未声明时照旧能算（旧六属性），
    //   声明关闭时**一律拒收**。
    if (WA.recipe && typeof WA.recipe.apply === 'function' && WA.fate && typeof WA.fate.evalFormula === 'function') {
      const keepRN = WA.recipe.getSettings ? WA.recipe.getSettings() : null;
      const keepTh = (WA.theme && WA.theme.statView) ? WA.theme.statView().themes : null;
      try {
        const ap = WA.recipe.apply('history');
        if (ap && ap.ok === true) {
          want('attrs-off', 'OPT-8：这一局声明关闭判定面（非数值叙事）⇒ 公式式 DC 一律拒收 attrs-off（不回落旧白名单）');
          trip('attrs-off', function () { return [WA.fate.evalFormula('str + 1', { str: 1 }).reason]; });
        }
      } finally {
        if (keepRN && WA.recipe.setSettings) WA.recipe.setSettings(keepRN);
        if (keepTh && WA.theme && typeof WA.theme.apply === 'function') WA.theme.apply(keepTh);
      }
    }
    // attrs-empty：声明了判定面却给不出合法属性名（声明写坏了）。
    //   手法：往**导出面** WA.recipe.RECIPES 临时放一张这样的配方（真声明形状），
    //   走真 judgeSpec → 真 fate.evalFormula 两层；跑完无条件删除并还原当前配方。
    //   与 attrs-off 的两向自证：同一张配方把 enabled 改成 true 且给一个**非法**属性名，
    //   拿到的是 attrs-empty 而不是 attrs-off —— 两条路真的分开了。
    if (WA.recipe && WA.recipe.RECIPES && WA.fate && typeof WA.fate.evalFormula === 'function') {
      const keepRN2 = WA.recipe.getSettings ? WA.recipe.getSettings() : null;
      const R = WA.recipe.RECIPES;
      try {
        R.__witnessAttrsEmpty = { cn: '见证（判定面写坏）', core: '', themes: ['urban'], extraThemes: [],
          policies: [], kinds: [], resources: [], engines: [], optional: [],
          judge: { enabled: true, attrs: [] }, scenes: [] };
        WA.recipe.setSettings({ name: '__witnessAttrsEmpty' });
        want('attrs-empty', 'OPT-8：声明了判定面却没有合法属性名（声明写坏了）⇒ 如实报 attrs-empty（与 attrs-off 分列：一个是关掉、一个是写坏了）');
        trip('attrs-empty', function () { return [WA.fate.evalFormula('str + 1', { str: 1 }).reason]; });
        // 两向自证（同一副本、同一判据）：把 enabled 翻成 false ⇒ 同一调用必须给出**另一个**码。
        R.__witnessAttrsEmpty.judge = { enabled: false, attrs: [] };
        const off = WA.fate.evalFormula('str + 1', { str: 1 }).reason;
        R.__witnessAttrsEmpty.judge = { enabled: true, attrs: [] };
        const emp = WA.fate.evalFormula('str + 1', { str: 1 }).reason;
        if (off === emp) {
          throw new Error('OPT-8 见证自证失败：attrs-off 与 attrs-empty 未分开（都是 ' + off + '）');
        }
      } finally {
        try { delete R.__witnessAttrsEmpty; } catch (e) {}
        if (keepRN2 && WA.recipe.setSettings) WA.recipe.setSettings(keepRN2);
      }
    }
  }
  // ── v2.231.0（拓展 EXP-1）：能力成长台账的 5 个新码 —— 逐条补**可执行见证** ──
  //   五条各自是一种**具名**理由，两两不可合并：
  //     · `entity-unavailable` —— entities **模块不在**（定义面缺席）；
  //     · `entity-absent`      —— 模块在，但**这项能力没登记过**；
  //     · `mode-mismatch`      —— 行与声明**进度制对不上**（建账后声明被改成另一种制）；
  //     · `abilities-full`     —— **声明面**到上限；`rows-full` —— **进度面**到上限。
  //   「模块不在」与「这项不在表里」合成一个「查不到」是最坏的一种合并：
  //   前者要装模块、后者要去登记，处置相反。全部走**真 API**，跑完无条件还原。
  if (WA.training && typeof WA.training.declare === 'function') {
    const keepTR = WA.training.getSettings ? WA.training.getSettings() : null;
    const keepEnt = WA.entities;
    // 夹具：一个人 + 一张能力表（**自己 seed、自己收** —— 借别人的夹具就是「靠顺序活着」）
    WA.store.transact(function (d) {
      d.people = d.people || {};
      d.people['p_训'] = { id: 'p_训', name: '训', resources: {}, updatedAt: 1 };
      d.evolution = d.evolution || {};
      d.evolution.entityMemory = d.evolution.entityMemory || { organization: [], object: [], ability: [], location: [] };
      d.evolution.entityMemory.ability = [{ id: 'ab_训', name: '见证术', aliases: [], desc: '', refs: 0, updatedAt: 1 }];
      d.training = { abilities: [], rows: [] };
      return true;
    }, 'witness:training-seed');
    try {
      if (WA.training.setSettings) WA.training.setSettings({ enabled: true });
      // ① entity-unavailable：把 entities 整块摘掉（真源码未动，只改运行时引用）
      want('entity-unavailable', 'EXP-1：entities 模块不在 ⇒ 如实报 entity-unavailable（不静默放行 —— 放行等于把「没有定义处」读成「定义过了」）');
      trip('entity-unavailable', function () {
        const k = WA.entities; WA.entities = null;
        try { return [WA.training.declare('见证术', { mode: 'points' }).reason]; }
        finally { WA.entities = k; }
      });
      // ② entity-absent：模块在，但这项能力没登记过
      want('entity-absent', 'EXP-1：能力没在 entities 里登记过 ⇒ 如实报 entity-absent（本模块只记进度，不建第二份能力真源）');
      trip('entity-absent', function () { return [WA.training.declare('查无此术', { mode: 'points' }).reason]; });
      // ③ mode-mismatch：行与声明对不上（先按 points 练出进度，再把声明改成 stage）
      want('mode-mismatch', 'EXP-1：进度行与声明面进度制对不上 ⇒ 如实报 mode-mismatch（两制不混，不猜一个出来）');
      trip('mode-mismatch', function () {
        const d1 = WA.training.declare('见证术', { mode: 'points' });
        if (!d1.ok) return [d1.reason];
        const p1 = WA.training.practice('训', '见证术', { gain: 1 });
        if (!p1.ok) return [p1.reason];
        // 声明改成 stage（行仍记着 points）⇒ 下一次 practice 对不上
        const d2 = WA.training.declare('见证术', { mode: 'stage', stageNames: ['生疏', '入门'] });
        if (!d2.ok) return [d2.reason];
        return [WA.training.practice('训', '见证术', {}).reason];
      });
      // ④ abilities-full：声明面到上限
      want('abilities-full', 'EXP-1：声明面到上限 ⇒ 如实报 abilities-full（不静默挤掉旧声明）');
      trip('abilities-full', function () {
        const keepCap = WA.training.getSettings().maxAbilities;
        WA.training.setSettings({ maxAbilities: 4 });
        try {
          // 声明面已有一条（见证术）；再补三条到上限，第四条应被拒
          WA.store.transact(function (d) {
            d.evolution.entityMemory.ability = [
              { id: 'a1', name: '见证术', aliases: [], desc: '', refs: 0, updatedAt: 1 },
              { id: 'a2', name: '见证术二', aliases: [], desc: '', refs: 0, updatedAt: 1 },
              { id: 'a3', name: '见证术三', aliases: [], desc: '', refs: 0, updatedAt: 1 },
              { id: 'a4', name: '见证术四', aliases: [], desc: '', refs: 0, updatedAt: 1 },
              { id: 'a5', name: '见证术五', aliases: [], desc: '', refs: 0, updatedAt: 1 }
            ];
            return true;
          }, 'witness:training-abilities');
          WA.training.declare('见证术', { mode: 'points' });
          WA.training.declare('见证术二', { mode: 'points' });
          WA.training.declare('见证术三', { mode: 'points' });
          WA.training.declare('见证术四', { mode: 'points' });
          return [WA.training.declare('见证术五', { mode: 'points' }).reason];
        } finally { WA.training.setSettings({ maxAbilities: keepCap }); }
      });
      // ⑤ rows-full：进度面到上限
      want('rows-full', 'EXP-1：进度面到上限 ⇒ 如实报 rows-full（不静默挤掉别人的进度行）');
      trip('rows-full', function () {
        const keepCap = WA.training.getSettings().maxRows;
        WA.training.setSettings({ maxRows: 8 });
        try {
          WA.store.transact(function (d) {
            d.people = d.people || {};
            for (let i = 0; i < 10; i++) d.people['p_训' + i] = { id: 'p_训' + i, name: '训' + i, resources: {}, updatedAt: 1 };
            d.evolution.entityMemory.ability = [{ id: 'a1', name: '见证术', aliases: [], desc: '', refs: 0, updatedAt: 1 }];
            d.training = { abilities: [], rows: [] };
            return true;
          }, 'witness:training-rows');
          WA.training.declare('见证术', { mode: 'points' });
          // 8 条行灌满（8 个不同的人各练一次）
          for (let i = 0; i < 8; i++) WA.training.practice('训' + i, '见证术', { gain: 1 });
          return [WA.training.practice('训8', '见证术', { gain: 1 }).reason];
        } finally { WA.training.setSettings({ maxRows: keepCap }); }
      });
    } finally {
      if (keepTR && WA.training.setSettings) WA.training.setSettings(keepTR);
      WA.entities = keepEnt;
      WA.store.transact(function (d) {
        d.training = { abilities: [], rows: [] };
        return true;
      }, 'witness:training-restore');
    }
  }
  // ── v2.231.0（拓展 EXP-2）：唯一物件台账的 6 个新码 —— 逐条补**可执行见证** ──
  //   六条各自是一种**具名**理由，两两不可合并：
  //     · `unknown-item`   这一件不在台账里（id 对不上）；
  //     · `not-equipped`   这一件没装在任何槽上（与「槽被占了」是两件事）；
  //     · `slot-taken`     槽被**同一持有人的另一件**占了（要换得先脱）；
  //     · `worn-out`       这一件**已耗尽**（与「没持有」分列：一个要修、一个要拿回来）；
  //     · `short-material` 修理材料不够（与「没坏」分列：一个要凑料、一个不用修）；
  //     · `items-full`     物件行到上限。
  //   全部走**真 API**，跑完无条件还原。
  if (WA.gear && typeof WA.gear.make === 'function') {
    const keepGR = WA.gear.getSettings ? WA.gear.getSettings() : null;
    const keepEnt2 = WA.entities;
    WA.store.transact(function (d) {
      d.people = d.people || {};
      d.people['p_件'] = { id: 'p_件', name: '件', resources: {}, updatedAt: 1 };
      d.evolution = d.evolution || {};
      d.evolution.entityMemory = d.evolution.entityMemory || { organization: [], object: [], ability: [], location: [] };
      d.evolution.entityMemory.object = [{ id: 'ob_w', name: '见证锤', aliases: [], desc: '', refs: 0, updatedAt: 1 }];
      d.gear = { items: [], slots: [] };
      return true;
    }, 'witness:gear-seed');
    try {
      if (WA.gear.setSettings) WA.gear.setSettings({ enabled: true });
      // ① unknown-item：id 对不上
      want('unknown-item', 'EXP-2：这一件不在台账里（id 对不上）⇒ 如实报 unknown-item（不静默当成一次成功使用）');
      trip('unknown-item', function () { return [WA.gear.use('gr_不存在', { by: '件' }).reason]; });
      // ② not-equipped：这一件没装在任何槽上
      want('not-equipped', 'EXP-2：这一件没装在任何槽上 ⇒ 如实报 not-equipped（与「槽被占了」分列）');
      trip('not-equipped', function () {
        const m = WA.gear.make('见证锤', { holder: '件', durability: 5 });
        if (!m.ok) return [m.reason];
        return [WA.gear.unequip(m.id).reason];
      });
      // ③ slot-taken：槽被同一持有人的另一件占了
      want('slot-taken', 'EXP-2：槽被同一持有人的另一件占了 ⇒ 如实报 slot-taken（要换得先脱 —— 不静默顶掉）');
      trip('slot-taken', function () {
        WA.gear.declareSlot('手');
        const m1 = WA.gear.make('见证锤', { holder: '件', durability: 5 });
        const m2 = WA.gear.make('见证锤', { holder: '件', durability: 5 });
        if (!m1.ok || !m2.ok) return [m1.reason || m2.reason];
        WA.gear.equip(m1.id, '手');
        return [WA.gear.equip(m2.id, '手').reason];
      });
      // ④ worn-out：这一件已耗尽
      want('worn-out', 'EXP-2：这一件已耗尽 ⇒ 如实报 worn-out（不静默当一次成功使用）—— 与「没持有」分列：一个要修、一个要拿回来');
      trip('worn-out', function () {
        const m = WA.gear.make('见证锤', { holder: '件', durability: 1 });
        if (!m.ok) return [m.reason];
        WA.gear.use(m.id, { by: '件', wear: 1 });
        return [WA.gear.use(m.id, { by: '件' }).reason];
      });
      // ⑤ short-material：修理材料不够
      want('short-material', 'EXP-2：修理材料不够 ⇒ 如实报 short-material（不凭空修好）—— 与「没坏」分列：一个要凑料、一个不用修');
      trip('short-material', function () {
        const m = WA.gear.make('见证锤', { holder: '件', durability: 5 });
        if (!m.ok) return [m.reason];
        WA.gear.use(m.id, { by: '件', wear: 2 });
        return [WA.gear.repair(m.id, { by: '件', material: '查无此料', amount: 1 }).reason];
      });
      // ⑥ items-full：物件行到上限
      want('items-full', 'EXP-2：物件行到上限 ⇒ 如实报 items-full（不静默挤掉旧物件）');
      trip('items-full', function () {
        const keepCap = WA.gear.getSettings().maxItems;
        WA.gear.setSettings({ maxItems: 8 });
        try {
          WA.store.transact(function (d) { d.gear = { items: [], slots: [] }; return true; }, 'witness:gear-clear');
          for (let i = 0; i < 8; i++) WA.gear.make('见证锤', { holder: '件', durability: 1 });
          return [WA.gear.make('见证锤', { holder: '件', durability: 1 }).reason];
        } finally { WA.gear.setSettings({ maxItems: keepCap }); }
      });
    } finally {
      if (keepGR && WA.gear.setSettings) WA.gear.setSettings(keepGR);
      WA.entities = keepEnt2;
      WA.store.transact(function (d) { d.gear = { items: [], slots: [] }; return true; }, 'witness:gear-restore');
    }
  }
  // ── v2.231.0（拓展 EXP-3）：持续生产台账的 13 个新码 —— 逐条补**可执行见证** ──
  //   十三条各自是一种**具名**理由，两两不可合并：
  //     · `unknown-order`   这张工单不在台账里（id 对不上）；
  //     · `order-closed`    这张单**已经收口**（已交付/已取消）—— 与「还没完工」分列；
  //     · `order-paused`    这张单**此刻停着**（缺料或人工停工）—— 与「已收口」分列：
  //                         一个要补料复工、一个永远不再动；
  //     · `not-done`        工期**没走完**就交不出货（验收原文点名的「两日单首日不出货」）；
  //     · `order-delivered` 已经交过一次货 —— 与 `not-done` 分列：一个「太早」、一个「重复」；
  //     · `unknown-worker`  开工者 / 补料者 / 排班者不是世界里的人物（不建第二份名册）；
  //     · `no-such-facility` 没声明过的设施（按需启用，不静默收下自造设施上的单）；
  //     · `facility-full`   该设施上的未完结单数已达工位数（工位不超卖）；
  //     · `bad-days`        工期不是正整数（不静默当成一天）；
  //     · `crew-full`       这一张单的班次名额到上限（与「人不够」不是一件事）；
  //     · `shift-conflict`  同一个人**同一时段**被另一张未完结单占着（验收原文点名）；
  //     · `jobs-full`       工单行到上限；
  //     · `facilities-full` 设施行到上限。
  //   全部走**真 API**（含真开单 / 真推进 / 真交货 / 真复工），跑完无条件还原设置与存档面。
  if (WA.production && typeof WA.production.open === 'function') {
    const keepPD = WA.production.getSettings ? WA.production.getSettings() : null;
    const keepEC = (WA.economy && WA.economy.getSettings) ? WA.economy.getSettings() : null;
    WA.store.transact(function (d) {
      d.people = d.people || {};
      d.people['p_厂'] = { id: 'p_厂', name: '厂', resources: { '面粉': 40, '铁': 20 }, updatedAt: 1 };
      d.people['p_甲'] = { id: 'p_甲', name: '甲', resources: { '面粉': 40 }, updatedAt: 1 };
      d.people['p_乙'] = { id: 'p_乙', name: '乙', resources: { '面粉': 40 }, updatedAt: 1 };
      d.production = { jobs: [], facilities: [] };
      d.economy = { goods: [], orders: [], routes: [] };
      return true;
    }, 'witness:pd-seed');
    try {
      WA.production.setSettings({ enabled: true, maxJobs: 48, maxFacilities: 12, maxCrew: 8, maxDays: 90 });
      if (WA.economy && WA.economy.setSettings) WA.economy.setSettings({ enabled: true });
      const mkJob = function (spec) { return WA.production.open(spec || { recipe: '面包', qty: 2, days: 2, by: '甲' }); };
      // ① unknown-order：id 对不上
      want('unknown-order', 'EXP-3：这张工单不在台账里（id 对不上）⇒ 如实报 unknown-order（不静默当成一次成功推进）');
      trip('unknown-order', function () { return [WA.production.advance('pj_不存在').reason]; });
      // ② unknown-worker：开工者不是世界里的人物
      want('unknown-worker', 'EXP-3：开工者不是世界里的人物 ⇒ 如实报 unknown-worker（本模块不建第二份名册）');
      trip('unknown-worker', function () {
        return [WA.production.open({ recipe: '面包', qty: 1, days: 1, by: '查无此人' }).reason];
      });
      // ③ no-such-facility：设施没声明过
      want('no-such-facility', 'EXP-3：没声明过的设施 ⇒ 如实报 no-such-facility（设施按需启用，不静默收下自造设施上的单）');
      trip('no-such-facility', function () {
        return [WA.production.open({ recipe: '面包', qty: 1, days: 1, by: '甲', facility: '查无此坊' }).reason];
      });
      // ④ bad-days：工期不是正整数
      want('bad-days', 'EXP-3：工期不是正整数 ⇒ 如实报 bad-days（不静默当成一天 —— 工期不静默）');
      trip('bad-days', function () {
        return [WA.production.open({ recipe: '面包', qty: 1, days: 0, by: '甲' }).reason];
      });
      // ⑤ 两日单：首日不出货（not-done）→ 完工交货 → 再交一次（order-delivered）→ 取消（order-closed）
      want('not-done', 'EXP-3：工期没走完就交不出货 ⇒ 如实报 not-done（验收原文点名的「两日生产订单首日不出货」）');
      want('order-delivered', 'EXP-3：已经交过一次货 ⇒ 如实报 order-delivered（完工后**只入库一次**，不重复入库）—— 与 not-done 分列：一个太早、一个重复');
      want('order-closed', 'EXP-3：这张单已经收口（已交付）⇒ 如实报 order-closed（不再动它）—— 与「还没完工」分列');
      let twoDay = null;
      trip('not-done', function () {
        twoDay = mkJob({ recipe: '面包', qty: 2, days: 2, by: '甲' });
        if (!twoDay.ok) return [twoDay.reason];
        WA.production.advance(twoDay.id);
        return [WA.production.deliver(twoDay.id, { place: '镇', base: 1 }).reason];
      });
      trip('order-delivered', function () {
        if (!twoDay || !twoDay.ok) return ['no-job'];
        WA.production.advance(twoDay.id);
        const first = WA.production.deliver(twoDay.id, { place: '镇', base: 1 });
        if (!first.ok) return [first.reason];
        return [WA.production.deliver(twoDay.id, { place: '镇', base: 1 }).reason];
      });
      trip('order-closed', function () {
        if (!twoDay || !twoDay.ok) return ['no-job'];
        return [WA.production.cancel(twoDay.id).reason];
      });
      // ⑥ order-paused：停着的单不推进工期（与「已收口」分列）
      want('order-paused', 'EXP-3：这张单此刻停着（缺料或人工停工）⇒ 如实报 order-paused（不推进工期）—— 与「已收口」分列：一个要补料复工、一个永远不再动');
      trip('order-paused', function () {
        const j = mkJob({ recipe: '面包', qty: 2, days: 3, by: '乙' });
        if (!j.ok) return [j.reason];
        WA.production.pause(j.id, { why: '见证：人工停工' });
        return [WA.production.advance(j.id).reason];
      });
      // ⑦ facility-full：工位不超卖
      want('facility-full', 'EXP-3：该设施上的未完结单数已达工位数 ⇒ 如实报 facility-full（工位不超卖 —— 同一时段占不满两格）');
      trip('facility-full', function () {
        WA.production.declareFacility('小坊', { slots: 1 });
        const a = mkJob({ recipe: '面包', qty: 1, days: 3, by: '甲', facility: '小坊' });
        if (!a.ok) return [a.reason];
        return [WA.production.open({ recipe: '面包', qty: 1, days: 3, by: '乙', facility: '小坊' }).reason];
      });
      // ⑧ shift-conflict：同一人同一时段被另一张未完结单占着
      want('shift-conflict', 'EXP-3：同一个人同一时段被另一张未完结工单占着 ⇒ 如实报 shift-conflict（验收原文点名的「人员不能同一时段被两个满额工位占用」）');
      trip('shift-conflict', function () {
        const a = mkJob({ recipe: '面包', qty: 1, days: 3, by: '甲' });
        const b = mkJob({ recipe: '面包', qty: 1, days: 3, by: '甲' });
        if (!a.ok || !b.ok) return [a.reason || b.reason];
        WA.production.staff(a.id, '甲', { shift: 'day' });
        return [WA.production.staff(b.id, '甲', { shift: 'day' }).reason];
      });
      // ⑨ crew-full：这一张单的班次名额到上限
      want('crew-full', 'EXP-3：这一张单的班次名额到上限 ⇒ 如实报 crew-full（不静默挤掉已排的人）—— 与「人不够」不是一件事');
      trip('crew-full', function () {
        const keep = WA.production.getSettings().maxCrew;
        WA.production.setSettings({ maxCrew: 1 });
        try {
          // 用「厂」开单与首排：上面 ⑧ 的 shift-conflict 见证已把「甲」的 day 班占在另一张未完结单上，
          //   再用「甲」会先撞 shift-conflict，crew-full 永远跑不出来（首跑实测即如此）。
          const j = mkJob({ recipe: '面包', qty: 1, days: 3, by: '厂' });
          if (!j.ok) return [j.reason];
          const r1 = WA.production.staff(j.id, '厂', { shift: 'day' });
          if (!r1.ok) return [r1.reason];
          return [WA.production.staff(j.id, '乙', { shift: 'day' }).reason];
        } finally { WA.production.setSettings({ maxCrew: keep }); }
      });
      // ⑩ jobs-full：工单行到上限
      want('jobs-full', 'EXP-3：工单行到上限 ⇒ 如实报 jobs-full（不静默挤掉旧工单）');
      trip('jobs-full', function () {
        const keep = WA.production.getSettings().maxJobs;
        WA.production.setSettings({ maxJobs: 4 });
        try {
          WA.store.transact(function (d) { d.production = { jobs: [], facilities: [] }; return true; }, 'witness:pd-clear1');
          for (let i = 0; i < 4; i++) WA.production.open({ recipe: '面包', qty: 1, days: 1, by: '甲' });
          return [WA.production.open({ recipe: '面包', qty: 1, days: 1, by: '甲' }).reason];
        } finally { WA.production.setSettings({ maxJobs: keep }); }
      });
      // ⑪ facilities-full：设施行到上限
      want('facilities-full', 'EXP-3：设施行到上限 ⇒ 如实报 facilities-full（不静默挤掉旧设施）');
      trip('facilities-full', function () {
        const keep = WA.production.getSettings().maxFacilities;
        WA.production.setSettings({ maxFacilities: 1 });
        try {
          WA.store.transact(function (d) { d.production = { jobs: [], facilities: [] }; return true; }, 'witness:pd-clear2');
          WA.production.declareFacility('一坊', { slots: 1 });
          return [WA.production.declareFacility('二坊', { slots: 1 }).reason];
        } finally { WA.production.setSettings({ maxFacilities: keep }); }
      });
    } finally {
      if (keepPD && WA.production.setSettings) WA.production.setSettings(keepPD);
      if (keepEC && WA.economy && WA.economy.setSettings) WA.economy.setSettings(keepEC);
      WA.store.transact(function (d) { d.production = { jobs: [], facilities: [] }; return true; }, 'witness:pd-restore');
    }
  }
  // ── v2.231.0（拓展 EXP-4）：探索与地理发现的 5 个专有码 —— 逐条补**可执行见证** ──
  //   五个各自是一种**具名**理由，两两不可合并：
  //     · `no-road`       勘察者所在地与目标地点之间没有登记道路（沿用 world.buildBlock 的
  //                       既有口径「未登记的道路走不通」——本模块**不造路**）；
  //     · `no-such-spot`  这个世界没有声明过这个可勘察点（不是「地点不存在」：
  //                       地点在 world.places 里，只是它上面没声明勘察点）；
  //     · `unknown-scout` 这张勘察单不在台账里（id 对不上）；
  //     · `scout-closed`  这张单已经收口（已抵达 / 已中止）⇒ 不再动它 ——
  //                       与 `unknown-scout` 分列：一个「没这张单」、一个「这张单不再收指令」；
  //     · `spots-full`    可勘察点行到上限（不静默挤掉已声明的点）。
  //   全部走**真 API**，跑完无条件还原设置与存档面。
  if (WA.survey && typeof WA.survey.survey === 'function') {
    const keepSV = WA.survey.getSettings ? WA.survey.getSettings() : null;
    WA.store.transact(function (d) {
      d.people = d.people || {};
      d.people['p_勘'] = { id: 'p_勘', name: '勘', resources: { supply: 4 }, updatedAt: 1 };
      // ⚠ survey.placesOf() 读的是 **store.world.places**（客观地图真源），
      //   不是 region.places（那是地域传播面）。种错面 ⇒ placeExists() 恒 false，
      //   四个码会被更早的 unknown-place 挡掉而跑不出来。
      d.world = d.world || {};
      d.world.places = [{ name: '渡口', kind: 'port' }, { name: '断崖', kind: 'wild' }];
      d.world.roads = [{ a: '渡口', b: '断崖', cap: 1 }];
      d.survey = { spots: [], views: [], scouts: [] };
      return true;
    }, 'witness:sv-seed');
    try {
      WA.survey.setSettings({ enabled: true, maxSpots: 48, maxViews: 192, maxDays: 30, viewer: '' });
      // ① no-such-spot：这个世界没声明过这个勘察点
      want('no-such-spot', 'EXP-4：这个世界没有声明过这个可勘察点 ⇒ 如实报 no-such-spot（本模块不发明地点，只声明「这个地点上有可勘察的东西」）—— 与 unknown-place 分列：一个是「没声明勘察点」、一个是「地点本身不存在」');
      trip('no-such-spot', function () {
        return [WA.survey.survey({ who: '勘', spot: '从没声明过的点', from: '渡口' }).reason];
      });
      // ② no-road：两地之间没有登记道路
      want('no-road', 'EXP-4：勘察者所在地与目标地点之间没有登记道路 ⇒ 如实报 no-road（未登记的道路走不通 —— 本模块不造路，世界要加路走 world.addRoad）');
      trip('no-road', function () {
        WA.store.transact(function (d) {
          d.survey = { spots: [], views: [], scouts: [] };
          d.world.places = [{ name: '渡口', kind: 'port' }, { name: '断崖', kind: 'wild' }];
          d.world.roads = [{ a: '渡口', b: '码头X', cap: 1 }];   // 渡口↔断崖 这条没了
          return true;
        }, 'witness:sv-noroad');
        WA.survey.declareSpot('孤岛点', { place: '断崖', days: 1 });
        return [WA.survey.survey({ who: '勘', spot: '孤岛点', from: '渡口' }).reason];
      });
      // ③ unknown-scout：这张勘察单不在台账里
      want('unknown-scout', 'EXP-4：这张勘察单不在台账里（id 对不上）⇒ 如实报 unknown-scout（不新建一张单去满足调用）');
      trip('unknown-scout', function () { return [WA.survey.advance({ id: 'sc_查无此单' }).reason]; });
      // ④ scout-closed：这张单已经收口
      want('scout-closed', 'EXP-4：这张勘察单已经收口（已抵达 / 已中止）⇒ 如实报 scout-closed（不再动它）—— 与 unknown-scout 分列：一个「没这张单」、一个「这张单不再收指令」');
      trip('scout-closed', function () {
        WA.store.transact(function (d) {
          d.survey = { spots: [], views: [], scouts: [] };
          d.world.places = [{ name: '渡口', kind: 'port' }, { name: '断崖', kind: 'wild' }];
          d.world.roads = [{ a: '渡口', b: '断崖', cap: 1 }];
          d.survey.spots.push({ name: '崖边点', label: '崖边点', kind: 'site', place: '断崖', days: 1, at: 1, updatedAt: 1 });
          return true;
        }, 'witness:sv-closed');
        const s = WA.survey.survey({ who: '勘', spot: '崖边点', from: '渡口', days: 1, supply: 4 });
        if (!s.ok) return [s.reason];
        WA.survey.advance({ days: 1 });            // 走满 ⇒ arrived（收口）
        return [WA.survey.pause(s.id).reason];     // 对已收口的单下指令 ⇒ scout-closed
      });
      // ⑤ short-supply：补给凑不出来（**先判后扣，一格都不动**）
      want('short-supply', 'EXP-4：要把补给调进勘察单、但这个人手里的量不够 ⇒ 如实报 short-supply（先判后扣：一克都不动，不出现「扣了一半又失败」）');
      trip('short-supply', function () {
        WA.store.transact(function (d) {
          d.survey = { spots: [], views: [], scouts: [] };
          d.world.places = [{ name: '渡口', kind: 'port' }, { name: '断崖', kind: 'wild' }];
          d.world.roads = [{ a: '渡口', b: '断崖', cap: 1 }];
          d.people['p_勘'].resources = { supply: 1 };   // 手里只有 1
          d.survey.spots.push({ name: '崖边点', label: '崖边点', kind: 'site', place: '断崖', days: 3, at: 1, updatedAt: 1 });
          return true;
        }, 'witness:sv-short');
        const s = WA.survey.survey({ who: '勘', spot: '崖边点', from: '渡口', days: 3, supply: 1 });
        if (!s.ok) return [s.reason];
        return [WA.survey.resupply(s.id, { by: '勘', amount: 5 }).reason];   // 要 5 只有 1
      });
      // ⑥ spots-full：可勘察点行到上限
      want('spots-full', 'EXP-4：可勘察点行到上限 ⇒ 如实报 spots-full（不静默挤掉已声明的点）');
      trip('spots-full', function () {
        const keep = WA.survey.getSettings().maxSpots;
        WA.survey.setSettings({ maxSpots: 4 });
        try {
          WA.store.transact(function (d) {
            d.survey = { spots: [], views: [], scouts: [] };
            d.world.places = [{ name: '渡口', kind: 'port' }, { name: '断崖', kind: 'wild' }];
            for (let i = 0; i < 4; i++) {
              d.survey.spots.push({ name: 'S' + i, label: 'S' + i, kind: 'site', place: '渡口', days: 1, at: 1, updatedAt: 1 });
            }
            return true;
          }, 'witness:sv-full');
          return [WA.survey.declareSpot('溢出的点', { place: '渡口', days: 1 }).reason];
        } finally { WA.survey.setSettings({ maxSpots: keep }); }
      });
    } finally {
      if (keepSV && WA.survey.setSettings) WA.survey.setSettings(keepSV);
      WA.store.transact(function (d) {
        d.survey = { spots: [], views: [], scouts: [] };
        d.world.places = [];
        d.world.roads = [];
        return true;
      }, 'witness:sv-restore');
    }
  }
  // ── v2.231.0（拓展 EXP-5）：对抗场景（engines/contest.js）的五个内联字面量码 ──
  //   为什么必须带见证：它们是本版新增的公开失败归因，不是「存量未分类」；
  //   不给见证就等于让门禁替我们说「这些码没人会跑到」。
  //     · `no-such-scene`  这张对抗场景不在台账里（id 对不上）——
  //                        与 `scene-closed` 分列：一个「没这场」、一个「这场不再收指令」；
  //     · `no-such-stage`  这个阶段没在这场里声明过（先声明后判定，不许「先掷了再说」）；
  //     · `scene-closed`   这场已经收口（已收口 / 已撤退）⇒ 不再动它；
  //     · `scenes-full`    场景行到上限（不静默挤掉已开的场）；
  //     · `short-cost`     要付的代价手里不够 ⇒ **先判后扣**，一克都不动。
  //   全部走**真 API**，跑完无条件还原设置与存档面。
  if (WA.contest && typeof WA.contest.open === 'function') {
    const keepCT = WA.contest.getSettings ? WA.contest.getSettings() : null;
    WA.store.transact(function (d) {
      d.people = d.people || {};
      d.people['p_甲'] = { id: 'p_甲', name: '甲', resources: { stamina: 1 }, updatedAt: 1 };
      d.people['p_乙'] = { id: 'p_乙', name: '乙', resources: { stamina: 1 }, updatedAt: 1 };
      d.contest = { scenes: [], rolls: [] };
      return true;
    }, 'witness:ct-seed');
    try {
      WA.contest.setSettings({ enabled: true, maxScenes: 24, maxStages: 12, maxRounds: 20, maxRolls: 240, viewer: '' });
      // ① no-such-scene：这张对抗场景不在台账里
      want('no-such-scene', 'EXP-5：这张对抗场景不在台账里（id 对不上）⇒ 如实报 no-such-scene（不新建一场去满足调用）—— 与 scene-closed 分列：一个「没这场」、一个「这场不再收指令」');
      trip('no-such-scene', function () {
        return [WA.contest.stageAdd('ct_查无此场', { name: '起手' }).reason];
      });
      // ② no-such-stage：这个阶段没在这场里声明过
      want('no-such-stage', 'EXP-5：这个阶段没在这场对抗里声明过 ⇒ 如实报 no-such-stage（先声明后判定 —— 不许「先掷了再说这是什么阶段」）');
      trip('no-such-stage', function () {
        WA.store.transact(function (d) { d.contest = { scenes: [], rolls: [] }; return true; }, 'witness:ct-stage');
        const o = WA.contest.open({ kind: 'chase', title: '追', sides: ['甲', '乙'], rounds: 3 });
        if (!o.ok) return [o.reason];
        return [WA.contest.stageResolve(o.id, { stage: '从没声明过的阶段', side: '甲' }).reason];
      });
      // ③ scene-closed：这场已经收口
      want('scene-closed', 'EXP-5：这场对抗已经收口（已收口 / 已撤退）⇒ 如实报 scene-closed（不再动它）—— 与 no-such-scene 分列');
      trip('scene-closed', function () {
        WA.store.transact(function (d) { d.contest = { scenes: [], rolls: [] }; return true; }, 'witness:ct-closed');
        const o = WA.contest.open({ kind: 'chase', title: '追', sides: ['甲', '乙'], rounds: 3 });
        if (!o.ok) return [o.reason];
        const w = WA.contest.withdraw(o.id, { side: '甲', why: '不追了' });
        if (!w.ok) return [w.reason];
        return [WA.contest.stageAdd(o.id, { name: '收尾' }).reason];
      });
      // ④ scenes-full：场景行到上限
      want('scenes-full', 'EXP-5：场景行到上限 ⇒ 如实报 scenes-full（不静默挤掉已开的场）');
      trip('scenes-full', function () {
        const keep = WA.contest.getSettings().maxScenes;
        WA.contest.setSettings({ maxScenes: 2 });
        try {
          WA.store.transact(function (d) { d.contest = { scenes: [], rolls: [] }; return true; }, 'witness:ct-full');
          WA.contest.open({ kind: 'chase', title: 'A', sides: ['甲', '乙'], rounds: 1 });
          WA.contest.open({ kind: 'chase', title: 'B', sides: ['甲', '乙'], rounds: 1 });
          return [WA.contest.open({ kind: 'chase', title: 'C', sides: ['甲', '乙'], rounds: 1 }).reason];
        } finally { WA.contest.setSettings({ maxScenes: keep }); }
      });
      // ⑤ short-cost：要付的代价手里不够（先判后扣）
      want('short-cost', 'EXP-5：要付的代价手里不够 ⇒ 如实报 short-cost（**先判后扣**：一克都不动，不出现「扣了一半又失败」）');
      trip('short-cost', function () {
        WA.store.transact(function (d) {
          d.contest = { scenes: [], rolls: [] };
          d.people['p_甲'].resources = { stamina: 1 };
          return true;
        }, 'witness:ct-short');
        const o = WA.contest.open({ kind: 'chase', title: '抄近路', sides: ['甲', '乙'], rounds: 3 });
        if (!o.ok) return [o.reason];
        return [WA.contest.spend(o.id, { side: '甲', material: 'stamina', amount: 99, gain: 1 }).reason];
      });
    } finally {
      if (keepCT && WA.contest.setSettings) WA.contest.setSettings(keepCT);
      WA.store.transact(function (d) {
        d.contest = { scenes: [], rolls: [] };
        return true;
      }, 'witness:ct-restore');
    }
  }
  // ── v2.231.0（拓展 EXP-6）：案件裁决与处罚执行（engines/ruling.js）的十三个内联字面量码 ──
  //   为什么必须带见证：它们是本版新增的公开失败归因，不是「存量未分类」；
  //   不给见证就等于让门禁替我们说「这些码没人会跑到」。
  //   全部走**真 API**，跑完无条件还原设置与存档面。
  if (WA.ruling && typeof WA.ruling.open === 'function') {
    const keepRG = WA.ruling.getSettings ? WA.ruling.getSettings() : null;
    WA.store.transact(function (d) {
      d.people = d.people || {};
      d.people['p_甲'] = { id: 'p_甲', name: '甲', resources: { '银元': 100 }, updatedAt: 1 };
      d.people['p_乙'] = { id: 'p_乙', name: '乙', resources: { '银元': 10 }, updatedAt: 1 };
      d.ruling = { cases: [], exhibits: [], rulings: [], penalties: [] };
      return true;
    }, 'witness:rg-seed');
    function rgFresh() {
      WA.store.transact(function (d) {
        d.ruling = { cases: [], exhibits: [], rulings: [], penalties: [] };
        d.people['p_甲'].resources = { '银元': 100 };
        d.people['p_乙'].resources = { '银元': 10 };
        return true;
      }, 'witness:rg-fresh');
    }
    function rgOpen(spec) {
      const s = spec || {};
      return WA.ruling.open({ accused: s.accused || '甲', charge: s.charge || '夜闯官仓',
        place: s.place || '官仓', jurisdiction: s.jurisdiction || '', by: s.by || '乙' });
    }
    try {
      WA.ruling.setSettings({ enabled: true, maxCases: 24, maxExhibits: 96, maxRulings: 48,
        maxPenalties: 48, minGrounds: 1, jurisdictions: '', treasury: '', viewer: '' });
      // ① no-such-case：这桩案子不在台账里（id 对不上）
      want('no-such-case', 'EXP-6：这桩案子不在台账里（id 对不上）⇒ 如实报 no-such-case（不新建一案去满足调用）—— 与 case-closed 分列：一个「没这案」、一个「这案已结」');
      trip('no-such-case', function () {
        return [WA.ruling.notify('cs_查无此案', { by: '乙' }).reason];
      });
      // ② case-closed：这桩案子已执行完毕 ⇒ 除退款外不再收指令
      want('case-closed', 'EXP-6：这桩案子已执行完毕 ⇒ 如实报 case-closed（除退款外不再收指令）—— 与 bad-phase 分列：一个「案结了」、一个「顺序不对」');
      trip('case-closed', function () {
        rgFresh();
        const o = rgOpen();
        if (!o.ok) return [o.reason];
        WA.ruling.notify(o.id, { by: '乙' });
        WA.ruling.submit(o.id, { side: 'prosecution', kind: 'testimony', content: '看守亲眼所见', by: '乙' });
        WA.ruling.rule(o.id, { verdict: 'guilty', by: '乙' });
        const e = WA.ruling.enforce(o.id, { kind: 'fine', amount: 10, material: '银元' });
        if (!e.ok) return [e.reason];
        return [WA.ruling.submit(o.id, { side: 'defense', kind: 'document', content: '迟到的辩词' }).reason];
      });
      // ③ bad-phase：顺序不对（没告知/传唤就提交证物）
      want('bad-phase', 'EXP-6：顺序不对（刚立案就直接提交证物，跳过了告知/传唤）⇒ 如实报 bad-phase（程序有先后 —— 不许跳段）');
      trip('bad-phase', function () {
        rgFresh();
        const o = rgOpen();
        if (!o.ok) return [o.reason];
        return [WA.ruling.submit(o.id, { side: 'prosecution', kind: 'testimony', content: '越过程序' }).reason];
      });
      // ④ unknown-party：当事人不在世界里的人物册上（不建第二份名册）
      want('unknown-party', 'EXP-6：当事人不在世界里的人物册上 ⇒ 如实报 unknown-party（不建第二份名册）—— 被告、提出方、提交人、收款方四处同规');
      trip('unknown-party', function () {
        rgFresh();
        return [rgOpen({ accused: '查无此人' }).reason];
      });
      // ⑤ exhibits-full：证物行到上限
      want('exhibits-full', 'EXP-6：证物行到上限 ⇒ 如实报 exhibits-full（不静默挤掉已提交的证物）');
      trip('exhibits-full', function () {
        const keep = WA.ruling.getSettings().maxExhibits;
        WA.ruling.setSettings({ maxExhibits: 4 });
        try {
          rgFresh();
          const o = rgOpen();
          if (!o.ok) return [o.reason];
          WA.ruling.notify(o.id, { by: '乙' });
          for (let i = 0; i < 4; i++) {
            WA.ruling.submit(o.id, { side: 'prosecution', kind: 'document', content: '证物' + i });
          }
          return [WA.ruling.submit(o.id, { side: 'prosecution', kind: 'document', content: '第五条' }).reason];
        } finally { WA.ruling.setSettings({ maxExhibits: keep }); }
      });
      // ⑥ rulings-full：裁决行到上限
      want('rulings-full', 'EXP-6：裁决行到上限 ⇒ 如实报 rulings-full（不静默覆盖历次裁决）');
      trip('rulings-full', function () {
        const keep = WA.ruling.getSettings().maxRulings;
        WA.ruling.setSettings({ maxRulings: 2 });
        try {
          rgFresh();
          const a = rgOpen({ charge: '案一' });
          if (!a.ok) return [a.reason];
          WA.ruling.notify(a.id, { by: '乙' });
          WA.ruling.submit(a.id, { side: 'prosecution', kind: 'testimony', content: '证词' });
          WA.ruling.rule(a.id, { verdict: 'guilty' });
          const b = rgOpen({ charge: '案二' });
          if (!b.ok) return [b.reason];
          WA.ruling.notify(b.id, { by: '乙' });
          WA.ruling.submit(b.id, { side: 'prosecution', kind: 'testimony', content: '证词' });
          WA.ruling.rule(b.id, { verdict: 'not-guilty' });
          const c = rgOpen({ charge: '案三' });
          if (!c.ok) return [c.reason];
          WA.ruling.notify(c.id, { by: '乙' });
          WA.ruling.submit(c.id, { side: 'prosecution', kind: 'testimony', content: '证词' });
          return [WA.ruling.rule(c.id, { verdict: 'not-guilty' }).reason];
        } finally { WA.ruling.setSettings({ maxRulings: keep }); }
      });
      // ⑦ penalties-full：处罚行到上限
      want('penalties-full', 'EXP-6：处罚行到上限 ⇒ 如实报 penalties-full（不静默挤掉已执行的处罚）');
      trip('penalties-full', function () {
        const keep = WA.ruling.getSettings().maxPenalties;
        WA.ruling.setSettings({ maxPenalties: 2 });
        try {
          rgFresh();
          const a = rgOpen({ charge: '案一' });
          if (!a.ok) return [a.reason];
          WA.ruling.notify(a.id, { by: '乙' });
          WA.ruling.submit(a.id, { side: 'prosecution', kind: 'testimony', content: '证词' });
          WA.ruling.rule(a.id, { verdict: 'guilty' });
          WA.ruling.enforce(a.id, { kind: 'fine', amount: 1, material: '银元' });
          const b = rgOpen({ charge: '案二' });
          if (!b.ok) return [b.reason];
          WA.ruling.notify(b.id, { by: '乙' });
          WA.ruling.submit(b.id, { side: 'prosecution', kind: 'testimony', content: '证词' });
          WA.ruling.rule(b.id, { verdict: 'guilty' });
          WA.ruling.enforce(b.id, { kind: 'fine', amount: 1, material: '银元' });
          const c = rgOpen({ charge: '案三' });
          if (!c.ok) return [c.reason];
          WA.ruling.notify(c.id, { by: '乙' });
          WA.ruling.submit(c.id, { side: 'prosecution', kind: 'testimony', content: '证词' });
          WA.ruling.rule(c.id, { verdict: 'guilty' });
          return [WA.ruling.enforce(c.id, { kind: 'fine', amount: 1, material: '银元' }).reason];
        } finally { WA.ruling.setSettings({ maxPenalties: keep }); }
      });
      // ⑧ no-grounds：证据不足不能定罪（仅凭通缉记录不算证据）
      want('no-grounds', 'EXP-6：证据不足不能定罪 ⇒ 如实报 no-grounds（**「他在通缉名单上」是一条记录，不是一个证据** —— 不能仅凭通缉分值定罪）');
      trip('no-grounds', function () {
        rgFresh();
        const o = rgOpen();
        if (!o.ok) return [o.reason];
        WA.ruling.notify(o.id, { by: '乙' });
        WA.ruling.submit(o.id, { side: 'prosecution', kind: 'warrant', content: '他在通缉名单上' });
        return [WA.ruling.rule(o.id, { verdict: 'guilty' }).reason];
      });
      // ⑨ no-new-grounds：复核必须有新证据
      want('no-new-grounds', 'EXP-6：复核必须有**新证据**（裁决之后提交的证物）⇒ 否则如实报 no-new-grounds（不许同一批证据翻来覆去改判）');
      trip('no-new-grounds', function () {
        rgFresh();
        const o = rgOpen();
        if (!o.ok) return [o.reason];
        WA.ruling.notify(o.id, { by: '乙' });
        WA.ruling.submit(o.id, { side: 'prosecution', kind: 'testimony', content: '证词' });
        WA.ruling.rule(o.id, { verdict: 'guilty' });
        return [WA.ruling.review(o.id, { verdict: 'not-guilty' }).reason];
      });
      // ⑩ case-not-ruled：还没裁决就执行不了
      want('case-not-ruled', 'EXP-6：还没裁决就执行不了 ⇒ 如实报 case-not-ruled（处罚只能来自定罪后的裁决）');
      trip('case-not-ruled', function () {
        rgFresh();
        const o = rgOpen();
        if (!o.ok) return [o.reason];
        WA.ruling.notify(o.id, { by: '乙' });
        WA.ruling.submit(o.id, { side: 'prosecution', kind: 'testimony', content: '证词' });
        WA.ruling.rule(o.id, { verdict: 'not-guilty' });
        return [WA.ruling.enforce(o.id, { kind: 'fine', amount: 5, material: '银元' }).reason];
      });
      // ⑪ short-fine：罚款要扣的钱不够（先判后扣）
      want('short-fine', 'EXP-6：罚款要扣的钱不够 ⇒ 如实报 short-fine（**先判后扣**：一克都不动，不出现「扣了一半又失败」）');
      trip('short-fine', function () {
        rgFresh();
        const o = rgOpen();
        if (!o.ok) return [o.reason];
        WA.ruling.notify(o.id, { by: '乙' });
        WA.ruling.submit(o.id, { side: 'prosecution', kind: 'testimony', content: '证词' });
        WA.ruling.rule(o.id, { verdict: 'guilty' });
        return [WA.ruling.enforce(o.id, { kind: 'fine', amount: 99999, material: '银元' }).reason];
      });
      // ⑫ no-penalty：没有这条处罚可撤销
      want('no-penalty', 'EXP-6：没有这条处罚可撤销 ⇒ 如实报 no-penalty（处罚只能来自 enforce 的落账 —— 不凭 id 编一笔出来退）');
      trip('no-penalty', function () {
        rgFresh();
        return [WA.ruling.refund('pn_查无此罚', { why: '手滑' }).reason];
      });
      // ⑬ already-refunded：撤销处罚不重复退款
      want('already-refunded', 'EXP-6：撤销处罚**不重复退款** ⇒ 第二次如实报 already-refunded（这一笔已经退过了）');
      trip('already-refunded', function () {
        rgFresh();
        const o = rgOpen();
        if (!o.ok) return [o.reason];
        WA.ruling.notify(o.id, { by: '乙' });
        WA.ruling.submit(o.id, { side: 'prosecution', kind: 'testimony', content: '证词' });
        WA.ruling.rule(o.id, { verdict: 'guilty' });
        const e = WA.ruling.enforce(o.id, { kind: 'fine', amount: 10, material: '银元' });
        if (!e.ok) return [e.reason];
        const r1 = WA.ruling.refund(e.id, { why: '判错了' });
        if (!r1.ok) return [r1.reason];
        return [WA.ruling.refund(e.id, { why: '再退一次' }).reason];
      });
    } finally {
      if (keepRG && WA.ruling.setSettings) WA.ruling.setSettings(keepRG);
      WA.store.transact(function (d) {
        d.ruling = { cases: [], exhibits: [], rulings: [], penalties: [] };
        return true;
      }, 'witness:rg-restore');
    }
  }
  // ── v2.231.0（拓展 EXP-7）：公共活动（engines/activity.js）的十六个内联字面量码 ──
  //   为什么必须带见证：它们是本版新增的公开失败归因，不是「存量未分类」；
  //   不给见证就等于让门禁替我们说「这些码没人会跑到」。
  //   ⚠ base 避让：`store-unavailable` / `bad-role` / `no-host` 三个码**已在台账 base**
  //     （存量未分类面），给它们新增见证会被判「台账冗余」—— 故不在此列，
  //     它们的稳定性由专锁 tests/exp7-activity-v2231.js 咬住。
  //   全部走**真 API**，跑完无条件还原设置与存档面。
  if (WA.activity && typeof WA.activity.plan === 'function') {
    const keepAC = WA.activity.getSettings ? WA.activity.getSettings() : null;
    WA.store.transact(function (d) {
      d.people = d.people || {};
      d.people['p_甲'] = { id: 'p_甲', name: '甲', resources: { '银元': 100 }, updatedAt: 1 };
      d.people['p_乙'] = { id: 'p_乙', name: '乙', resources: { '银元': 100 }, updatedAt: 1 };
      d.people['p_丙'] = { id: 'p_丙', name: '丙', resources: { '银元': 100 }, updatedAt: 1 };
      d.activity = { activities: [], signups: [], results: [], awards: [] };
      return true;
    }, 'witness:ac-seed');
    function acFresh() {
      WA.store.transact(function (d) {
        d.activity = { activities: [], signups: [], results: [], awards: [] };
        return true;
      }, 'witness:ac-fresh');
    }
    function acPlan(over) {
      return WA.activity.plan(Object.assign({ title: '秋日射柳', place: '校场', day: 10, rounds: 2, quota: 2 },
        over || {}));
    }
    try {
      WA.activity.setSettings({ enabled: true, maxActivities: 24, maxSignups: 96, maxRounds: 12,
        maxResults: 96, maxAwards: 48, treasury: '', viewer: '' });

      // ① no-such-activity：这场活动不在台账里
      want('no-such-activity', 'EXP-7：这场活动不在台账里（id 对不上）⇒ 如实报 no-such-activity（不新建一场去满足调用）—— 与 activity-closed 分列：一个「没这场」、一个「这场已收口」');
      trip('no-such-activity', function () {
        acFresh();
        return [WA.activity.open('act_查无此活动').reason];
      });
      // ② activity-closed：已结算 / 已取消的活动不再收指令
      want('activity-closed', 'EXP-7：这场活动已经结算 ⇒ 如实报 activity-closed（终态是终态：不再报名、不再改名单）—— 与 bad-phase 分列：一个「收口了」、一个「顺序不对」');
      trip('activity-closed', function () {
        acFresh();
        const p = acPlan();
        if (!p.ok) return [p.reason];
        WA.activity.open(p.activity.id);
        WA.activity.signup(p.activity.id, '甲', 'contestant');
        WA.activity.signup(p.activity.id, '乙', 'host');
        WA.activity.start(p.activity.id);
        WA.activity.round(p.activity.id, { n: 1, present: ['甲'] });
        WA.activity.settle(p.activity.id, { prize: { amount: 1, from: '乙' } });
        return [WA.activity.signup(p.activity.id, '丙', 'audience').reason];
      });
      // ③ bad-phase：跳段（刚筹备就直接报名）
      want('bad-phase', 'EXP-7：顺序不对（刚筹备完就直接报名，跳过了开放报名）⇒ 如实报 bad-phase（程序有先后 —— 不许跳段）');
      trip('bad-phase', function () {
        acFresh();
        const p = acPlan();
        if (!p.ok) return [p.reason];
        return [WA.activity.signup(p.activity.id, '甲', 'contestant').reason];
      });
      // ④ unknown-party：报名者不在世界里的人物册上
      want('unknown-party', 'EXP-7：报名者不在世界里的人物册上 ⇒ 如实报 unknown-party（不建第二份名册）—— 报名、退赛、筹备时指定的主持人三处同规');
      trip('unknown-party', function () {
        acFresh();
        const p = acPlan();
        if (!p.ok) return [p.reason];
        WA.activity.open(p.activity.id);
        return [WA.activity.signup(p.activity.id, '查无此人', 'contestant').reason];
      });
      // ⑤ already-exists：同一 id 不重复筹备
      want('already-exists', 'EXP-7：同一个活动 id 已经筹备过 ⇒ 如实报 already-exists（不静默覆盖既有活动行）');
      trip('already-exists', function () {
        acFresh();
        const p = acPlan({ id: 'act_重复' });
        if (!p.ok) return [p.reason];
        return [acPlan({ id: 'act_重复' }).reason];
      });
      // ⑥ activities-full：活动行到上限
      want('activities-full', 'EXP-7：活动行到上限 ⇒ 如实报 activities-full（不静默挤掉已筹备的活动）');
      trip('activities-full', function () {
        acFresh();
        const keep = WA.activity.getSettings().maxActivities;
        WA.activity.setSettings({ maxActivities: 2 });
        try {
          acPlan({ id: 'act_A' });
          acPlan({ id: 'act_B' });
          return [acPlan({ id: 'act_C' }).reason];
        } finally { WA.activity.setSettings({ maxActivities: keep }); }
      });
      // ⑦ signups-full：报名行到上限
      want('signups-full', 'EXP-7：报名行到上限 ⇒ 如实报 signups-full（不静默挤掉已报名的人）');
      trip('signups-full', function () {
        acFresh();
        const keep = WA.activity.getSettings().maxSignups;
        WA.activity.setSettings({ maxSignups: 4 });
        try {
          const p = acPlan({ quota: 0 });
          if (!p.ok) return [p.reason];
          WA.activity.open(p.activity.id);
          WA.activity.signup(p.activity.id, '甲', 'audience');
          WA.activity.signup(p.activity.id, '乙', 'audience');
          WA.activity.signup(p.activity.id, '丙', 'audience');
          WA.store.transact(function (d) {
            d.people['p_丁'] = { id: 'p_丁', name: '丁', resources: {}, updatedAt: 1 };
            return true;
          }, 'witness:ac-seed-ding');
          // ⚠ maxSignups 是**全局**报名行上限（跨活动累计），不是单场上限 ——
          //   实测初稿只用 4 条（单场）到不了阈值，码跑不出。第 4 条放在**第二场**活动上。
          const p2 = acPlan({ id: 'act_乙场', quota: 0 });
          if (!p2.ok) return [p2.reason];
          WA.activity.open(p2.activity.id);
          WA.activity.signup(p2.activity.id, '丁', 'audience');
          return [WA.activity.signup(p2.activity.id, '甲', 'contestant').reason];
        } finally { WA.activity.setSettings({ maxSignups: keep }); }
      });
      // ⑧ quota-full：名额满了还收参赛者（主持/观众不计名额）
      want('quota-full', 'EXP-7：名额满了还收参赛者 ⇒ 如实报 quota-full（**有报名条件的活动**按名额收人 —— 主持/观众不计名额，故同场仍可报名）');
      trip('quota-full', function () {
        acFresh();
        const p = acPlan({ quota: 1 });
        if (!p.ok) return [p.reason];
        WA.activity.open(p.activity.id);
        WA.activity.signup(p.activity.id, '甲', 'contestant');
        // 名额满的同时，主持人仍然报得上（三权限分列的真判据）
        const h = WA.activity.signup(p.activity.id, '乙', 'host');
        if (!h.ok) return [h.reason];
        return [WA.activity.signup(p.activity.id, '丙', 'contestant').reason];
      });
      // ⑨ already-signed：同一人不重复报名
      want('already-signed', 'EXP-7：同一个人对同一场活动只能有一个角色 ⇒ 第二次如实报 already-signed（不给他叠第二个身份）');
      trip('already-signed', function () {
        acFresh();
        const p = acPlan({ quota: 0 });
        if (!p.ok) return [p.reason];
        WA.activity.open(p.activity.id);
        WA.activity.signup(p.activity.id, '甲', 'contestant');
        return [WA.activity.signup(p.activity.id, '甲', 'audience').reason];
      });
      // ⑩ no-signup：未报名为参赛者不能出场 / 无人可获奖
      want('no-signup', 'EXP-7：轮次在场名单里有人**没报名为参赛者** ⇒ 如实报 no-signup（不许替未报名者出场）—— 与结算时「最后一轮无人到场」同码：两处都是「名单里没这个人」');
      trip('no-signup', function () {
        acFresh();
        const p = acPlan({ quota: 0 });
        if (!p.ok) return [p.reason];
        WA.activity.open(p.activity.id);
        WA.activity.signup(p.activity.id, '甲', 'contestant');
        WA.activity.signup(p.activity.id, '乙', 'host');
        WA.activity.start(p.activity.id);
        return [WA.activity.round(p.activity.id, { n: 1, present: ['甲', '丙'] }).reason];
      });
      // ⑪ results-full：分轮结果行到上限
      want('results-full', 'EXP-7：分轮结果行到上限 ⇒ 如实报 results-full（不静默挤掉已落下的轮次）');
      trip('results-full', function () {
        acFresh();
        const keep = WA.activity.getSettings().maxResults;
        WA.activity.setSettings({ maxResults: 4 });
        try {
          const p = acPlan({ quota: 0, rounds: 12 });
          if (!p.ok) return [p.reason];
          WA.activity.open(p.activity.id);
          WA.activity.signup(p.activity.id, '甲', 'contestant');
          WA.activity.signup(p.activity.id, '乙', 'host');
          WA.activity.start(p.activity.id);
          for (let i = 1; i <= 4; i++) WA.activity.round(p.activity.id, { n: i, present: ['甲'] });
          return [WA.activity.round(p.activity.id, { n: 5, present: ['甲'] }).reason];
        } finally { WA.activity.setSettings({ maxResults: keep }); }
      });
      // ⑫ awards-full：奖品发放行到上限
      want('awards-full', 'EXP-7：奖品发放行到上限 ⇒ 如实报 awards-full（不静默少发一份奖）');
      trip('awards-full', function () {
        acFresh();
        const keep = WA.activity.getSettings().maxAwards;
        WA.activity.setSettings({ maxAwards: 1 });
        try {
          const p = acPlan({ quota: 0, rounds: 1 });
          if (!p.ok) return [p.reason];
          WA.activity.open(p.activity.id);
          WA.activity.signup(p.activity.id, '甲', 'contestant');
          WA.activity.signup(p.activity.id, '乙', 'contestant');
          WA.activity.signup(p.activity.id, '丙', 'host');
          WA.activity.start(p.activity.id);
          WA.activity.round(p.activity.id, { n: 1, present: ['甲', '乙'] });
          return [WA.activity.settle(p.activity.id, { prize: { amount: 1, from: '丙' } }).reason];
        } finally { WA.activity.setSettings({ maxAwards: keep }); }
      });
      // ⑬ short-prize：奖品要发的钱不够（先判后扣）
      want('short-prize', 'EXP-7：奖品要发的钱不够 ⇒ 如实报 short-prize（**先判后扣**：一分都不动，不出现「发了一半又失败」）');
      trip('short-prize', function () {
        acFresh();
        const p = acPlan({ quota: 0, rounds: 1 });
        if (!p.ok) return [p.reason];
        WA.activity.open(p.activity.id);
        WA.activity.signup(p.activity.id, '甲', 'contestant');
        WA.activity.signup(p.activity.id, '乙', 'host');
        WA.activity.start(p.activity.id);
        WA.activity.round(p.activity.id, { n: 1, present: ['甲'] });
        return [WA.activity.settle(p.activity.id, { prize: { amount: 99999, from: '乙' } }).reason];
      });
      // ⑭ bad-day：延期必须改到更晚的日子
      want('bad-day', 'EXP-7：延期到**同一天或更早** ⇒ 如实报 bad-day（不许「延期到同一天」冒充改期）');
      trip('bad-day', function () {
        acFresh();
        const p = acPlan({ day: 10 });
        if (!p.ok) return [p.reason];
        return [WA.activity.postpone(p.activity.id, { day: 10, reason: '想改期' }).reason];
      });
      // ⑮ missing-fields：筹备缺 title / place
      want('missing-fields', 'EXP-7：筹备活动没给标题或地点 ⇒ 如实报 missing-fields 并列出缺哪几项（不建一场「无题无地」的活动）');
      trip('missing-fields', function () {
        acFresh();
        return [WA.activity.plan({ title: '', place: '' }).reason];
      });
      // ⑯ disabled：总开关关着
      want('disabled', 'EXP-7：公共活动模块关着 ⇒ 一律如实报 disabled（不排期、不结算、不注入）');
      trip('disabled', function () {
        acFresh();
        const keep = WA.activity.getSettings();
        WA.activity.setSettings({ enabled: false });
        try {
          return [acPlan().reason];
        } finally { WA.activity.setSettings(keep); }
      });

      // ── 验收原文三条的正向见证（不是拒收码，是「真做到了」）──
      //   ① 缺席者不能获奖：报过名但最后一轮缺席的人**不在获奖名单**里，且被逐个列出。
      const absentCheck = (function () {
        acFresh();
        const p = acPlan({ quota: 0, rounds: 2 });
        if (!p.ok) return 'plan-failed';
        WA.activity.open(p.activity.id);
        WA.activity.signup(p.activity.id, '甲', 'contestant');
        WA.activity.signup(p.activity.id, '乙', 'contestant');
        WA.activity.signup(p.activity.id, '丙', 'host');
        WA.activity.start(p.activity.id);
        WA.activity.round(p.activity.id, { n: 1, present: ['甲', '乙'] });
        WA.activity.round(p.activity.id, { n: 2, present: ['甲'] });   // 乙最后一轮缺席
        const s = WA.activity.settle(p.activity.id, { prize: { amount: 5, from: '丙' } });
        if (!s.ok) return 'settle-failed:' + s.reason;
        if (s.winners.indexOf('乙') >= 0) return 'absent-won';
        if (s.excluded.indexOf('乙') < 0) return 'absent-not-listed';
        return 'ok';
      })();
      want('__exp7-absent-check', 'EXP-7 正向见证：最后一轮缺席者不在获奖名单里，且被逐个列进 excluded —— 验收原文「缺席者不能获奖」的判据');
      if (absentCheck === 'ok') seen['__exp7-absent-check'] = true;

      //   ② 雨天延期能同步日程与参与者安排：weather 真源登记 rain ⇒ 延期回执 weatherCaused=true，
      //      且**报名行一行未动**（参与安排继续有效）。
      const rainCheck = (function () {
        acFresh();
        const p = acPlan({ place: '雨夜渡口', day: 10 });
        if (!p.ok) return 'plan-failed';
        WA.activity.open(p.activity.id);
        WA.activity.signup(p.activity.id, '甲', 'contestant');
        WA.activity.signup(p.activity.id, '乙', 'host');
        // 真源登记：`weather.setWeather` 会走 `world.reach` 验地方 ——
        //   **未登记的地点 ⇒ unknown-place**（实测：初稿直接 setWeather 拿到
        //   `{ok:false, reason:'unknown-place'}`，于是雨天判据恒假、这条正向见证跑不出）。
        //   故先让 world 认识这个地方，再登记天气。
        if (!(WA.world && typeof WA.world.addPlace === 'function')) return 'no-world';
        if (!(WA.weather && typeof WA.weather.setWeather === 'function')) return 'no-weather';
        const pl = WA.world.addPlace({ name: '雨夜渡口', kind: 'public' });
        if (!pl.ok && pl.reason !== 'already-exists') return 'place-failed:' + pl.reason;
        const w = WA.weather.setWeather('雨夜渡口', 'rain');
        if (!w.ok) return 'weather-set-failed:' + w.reason;
        const before = WA.activity.signups(p.activity.id).length;
        const q = WA.activity.postpone(p.activity.id, { day: 17 });
        if (!q.ok) return 'postpone-failed:' + q.reason;
        if (q.weatherCaused !== true) return 'not-weather-caused';
        if (q.to !== 17) return 'day-not-moved';
        const after = WA.activity.signups(p.activity.id).length;
        if (after !== before) return 'signups-changed';
        if (WA.activity.activityOf(p.activity.id).status !== 'postponed') return 'status-not-postponed';
        const r = WA.activity.resume(p.activity.id);
        if (!r.ok) return 'resume-failed:' + r.reason;
        return 'ok';
      })();
      want('__exp7-rain-check', 'EXP-7 正向见证：weather 真源登记 rain ⇒ 延期回执 weatherCaused=true 且剧情日改到更晚、**报名行一行未动** —— 验收原文「雨天延期能同步日程与参与者安排」的判据');
      if (rainCheck === 'ok') seen['__exp7-rain-check'] = true;

      //   ③ 结算一次奖品和关系变化：资源账真动（先判后扣）、关系量值行真写。
      const settleCheck = (function () {
        acFresh();
        const p = acPlan({ quota: 0, rounds: 1 });
        if (!p.ok) return 'plan-failed';
        WA.activity.open(p.activity.id);
        WA.activity.signup(p.activity.id, '甲', 'contestant');
        WA.activity.signup(p.activity.id, '乙', 'host');
        WA.activity.start(p.activity.id);
        WA.activity.round(p.activity.id, { n: 1, present: ['甲'] });
        // ⚠ 余额断言必须取**差值**：同一个 `p_甲` 钱包会被前序用例动过
        //   （实测写死 107 时实际是 112 —— 前一条 settle 已给他发过 5）。
        //   写死绝对值的判据会随用例顺序漂移，那不是「发奖对了」，那是「没被别人动过」。
        const before = WA.store.get();
        const jia0 = +((before.people['p_甲'].resources['银元'] || 0));
        const yi0 = +((before.people['p_乙'].resources['银元'] || 0));
        const s = WA.activity.settle(p.activity.id, { prize: { amount: 7, material: '银元', from: '乙' } });
        if (!s.ok) return 'settle-failed:' + s.reason;
        const st = WA.store.get();
        const jia = st.people['p_甲'], yi = st.people['p_乙'];
        if (!(jia.resources['银元'] === jia0 + 7)) return 'winner-not-paid:' + jia.resources['银元'] + '/' + (jia0 + 7);
        if (!(yi.resources['银元'] === yi0 - 7)) return 'source-not-charged:' + yi.resources['银元'] + '/' + (yi0 - 7);
        if (s.moved !== 7) return 'moved-mismatch:' + s.moved;
        const rel = (jia.profile && jia.profile.relations) || [];
        const row = rel.filter(function (x) { return x && x.target === '乙'; })[0];
        if (!row) return 'no-relation-row';
        if (!(row.intimacy > 0)) return 'relation-not-bumped';
        return 'ok';
      })();
      want('__exp7-settle-check', 'EXP-7 正向见证：发奖走**既有资源账**（获奖者入、来源出，总额与 moved 一致）且关系**量值行**真写 —— 验收原文「结算一次奖品和关系变化」的判据');
      if (settleCheck === 'ok') seen['__exp7-settle-check'] = true;
    } finally {
      if (keepAC && WA.activity.setSettings) WA.activity.setSettings(keepAC);
      WA.store.transact(function (d) {
        d.activity = { activities: [], signups: [], results: [], awards: [] };
        return true;
      }, 'witness:ac-restore');
    }
  }

  // ── v2.250.0（收口）：性格锚定 / 关系六型 / 情绪滑轨 / 单轮调制 / 拒收兜底 ── 21 个存量码补可执行见证 ──
  //   它们此前一律落在「未分类」：既无见证也不在死表，门禁只能替我们说「这些码没人会跑到」。
  //   本节给每条一个真 API 触发的归因，全部在 finally 里还原现场（设置面 / 存储面都不留痕）。
  {
    const PA = WA.personaAnchor, Bd = WA.bonds, MG = WA.moodGlide, OS = WA.oneShotMod,
          LW = WA.livingWorld, GT = WA.geoTracker, SL = WA.socialLegacy, EV = WA.evolution;

    // ── 性格锚定（守卫面 + 下游审查面）──
    if (PA && typeof PA.registerAnchor === 'function') {
      const keepPA = PA.getSettings();
      try {
        PA.setSettings({ enabled: true, strictDriftAudit: true });
        want('missing-core-traits', 'PA：登记锚点却没给核心特质 ⇒ missing-core-traits（不留一条空锚点）');
        trip('missing-core-traits', function () { return PA.registerAnchor('见证甲', {}).reason; });

        PA.registerAnchor('见证甲', { coreTraits: ['寡言', '护短'], forbiddenBehaviors: ['当众哭闹'] });

        want('no-anchor-registered', 'PA：未登记锚点的人做转变判定 ⇒ no-anchor-registered（不猜性格）');
        trip('no-anchor-registered', function () { return PA.evaluateDrift('见证无此人', { deltaTrait: '健谈' }).reason; });

        want('forbidden-behavior-without-major-event', 'PA：触碰禁忌且无重大事件驱动 ⇒ forbidden-behavior-without-major-event（判为性格漂移）');
        trip('forbidden-behavior-without-major-event', function () {
          return PA.evaluateDrift('见证甲', { deltaTrait: '当众哭闹' }).reason;
        });

        want('unjustified-flattery-blocked', 'PA：无深羁绁下的突变式讨好 ⇒ unjustified-flattery-blocked（反 OOC 谄媚）');
        trip('unjustified-flattery-blocked', function () {
          return PA.evaluateDrift('见证甲', { isFlattery: true }, { sharedBonds: 10 }).reason;
        });

        want('inertia-suppressed', 'PA：核心特质偏离而无重大转折 ⇒ inertia-suppressed（性格惰性定律）');
        trip('inertia-suppressed', function () {
          return PA.evaluateDrift('见证甲', { deltaTrait: '突然开朗' }).reason;
        });

        want('audit-skipped', 'PA：严格审查关掉后，下游正文审查直接跳过 ⇒ audit-skipped（并如实说跳过了）');
        trip('audit-skipped', function () {
          PA.setSettings({ strictDriftAudit: false });
          try { return PA.auditGeneratedContent('见证甲', '当众哭闹').reason; }
          finally { PA.setSettings({ strictDriftAudit: true }); }
        });

        want('no-anchor', 'PA：未登记锚点的人做正文审查 ⇒ no-anchor（放行但说明依据是「没锚」）');
        trip('no-anchor', function () { return PA.auditGeneratedContent('见证无此人', '随便说点').reason; });

        want('persona-drift-detected', 'PA：正文里出现禁忌特征且无重大事件 ⇒ persona-drift-detected（点出命中的禁忌）');
        trip('persona-drift-detected', function () {
          return PA.auditGeneratedContent('见证甲', '甲忽然当众哭闹起来').reason;
        });

        want('compliant', 'PA：正文没命中任何禁忌 ⇒ compliant（合规要能被说出口，不能只在违规时才出声）');
        trip('compliant', function () { return PA.auditGeneratedContent('见证甲', '甲点了点头，没多话').reason; });
      } finally { PA.setSettings(keepPA); }
    }

    // ── 关系六型的深耕前置 ──
    if (Bd && typeof Bd.evaluateDeepTalk === 'function') {
      want('insufficient-shared-experience', 'bond：没有共同经历沉淀就深谈 ⇒ insufficient-shared-experience（维持社交边界）');
      trip('insufficient-shared-experience', function () {
        return Bd.evaluateDeepTalk({ name: '见证乙', bonds: {} }, '见证甲', {}).reason;
      });
      want('eligible-for-deeptalk', 'bond：有共同经历 ⇒ eligible-for-deeptalk（放行要能跑出来，否则前一条恒真）');
      trip('eligible-for-deeptalk', function () {
        return Bd.evaluateDeepTalk({ name: '见证乙', bonds: {}, sharedMemories: ['一起熬过雨夜'] }, '见证甲', {}).reason;
      });
    }

    // ── 情绪滑轨：缺基线与缺增量是两件事，不许合并成一句「没写进去」──
    if (MG && typeof MG.setBaseline === 'function') {
      const keepMG = MG.getSettings();
      try {
        MG.setSettings({ enabled: true });
        want('missing-baseline', 'moodGlide：基线里一个有效轴都没有 ⇒ missing-baseline');
        trip('missing-baseline', function () { return MG.setBaseline('见证甲', {}).reason; });
        want('missing-delta', 'moodGlide：冲击里一个有效轴都没有 ⇒ missing-delta（与基线缺失分列）');
        trip('missing-delta', function () { return MG.set('见证甲', {}).reason; });
      } finally { MG.setSettings(keepMG); }
    }

    // ── 单轮调制：设置面缺席 / 写盘抛错 / 消费不存在的那一条 ──
    if (OS && typeof OS.setSettings === 'function') {
      want('no-bus', 'oneShotMod：设置总线不在 ⇒ no-bus（不假装存下了）');
      trip('no-bus', function () {
        const keepBus = WA.settingsBus;
        WA.settingsBus = null;
        try { return OS.setSettings({}).reason; } finally { WA.settingsBus = keepBus; }
      });
      want('save-failed', 'oneShotMod：总线写盘抛错 ⇒ save-failed 并带出原文（不吞成「成功」）');
      trip('save-failed', function () {
        const keepSave = WA.settingsBus.saveOrThrow;
        WA.settingsBus.saveOrThrow = function () { throw new Error('witness:save-boom'); };
        try { return OS.setSettings({}).reason; } finally { WA.settingsBus.saveOrThrow = keepSave; }
      });
      want('not-queued', 'oneShotMod：消费一条队列里没有的 id ⇒ not-queued（幂等，不报成消费了）');
      trip('not-queued', function () { return OS.consume('witness:no-such-id').reason; });
    }

    // ── 人情债：欠得不够就不许抵扣 ──
    if (LW && typeof LW.redeemDebt === 'function') {
      want('insufficient-debt', 'livingWorld：手里没这笔人情债 ⇒ insufficient-debt 并报 have/need');
      trip('insufficient-debt', function () { return LW.redeemDebt('见证甲', '见证乙', 'favor', 1).reason; });
      want('tx-failed', 'livingWorld：事务没交出结果（out 恒 null）⇒ tx-failed，不是一句「没成」');
      trip('tx-failed', function () {
        const keepTx = WA.store.transact;
        WA.store.transact = function () { return { ok: false }; };
        try { return LW.redeemDebt('见证甲', '见证乙', 'favor', 1).reason; }
        finally { WA.store.transact = keepTx; }
      });
    }

    // ── 位置登记：两个参数缺任一个 ──
    if (GT && typeof GT.updateCharacterLocation === 'function') {
      want('missing-arguments', 'geoTracker：缺人名或缺地点 ⇒ missing-arguments（不写一条无主坐标）');
      trip('missing-arguments', function () { return GT.updateCharacterLocation('', '某处').reason; });
    }

    // ── 世界奇点：矛盾没到临界点 ──
    if (EV && typeof EV.triggerSingularityEruption === 'function') {
      want('tension-insufficient', 'evolution：紧张度未过阈值且未强制 ⇒ tension-insufficient 并报当前分与阈值');
      trip('tension-insufficient', function () {
        const s = WA.store.get();
        const keep = (s.evolution && s.evolution.economy) || null;
        WA.store.transact(function (d) {
          d.evolution = d.evolution || {};
          d.evolution.economy = { climate: '平稳' };
          return true;
        }, 'witness:eco-calm');
        try { return EV.triggerSingularityEruption({}).reason; }
        finally {
          WA.store.transact(function (d) {
            d.evolution = d.evolution || {};
            if (keep) d.evolution.economy = keep; else delete d.evolution.economy;
            return true;
          }, 'witness:eco-restore');
        }
      });
    }

    // ── 临终托付：受托人对不上 ──
    if (SL && typeof SL.entrustDeathbedPact === 'function' && typeof SL.fulfillDeathbedPact === 'function') {
      want('unauthorized-trustee', 'socialLegacy：非登记受托人来兑现遗愿 ⇒ unauthorized-trustee（不许旁人代领）');
      trip('unauthorized-trustee', function () {
        const made = SL.entrustDeathbedPact({ testator: '见证甲', trustee: '见证乙', bequest: '把铜令送回镖局' });
        if (!made || made.ok !== true) return '';
        return SL.fulfillDeathbedPact(made.pactId, '见证丙').reason;
      });
    }
  }

  // ── v2.250.0 / v2.251.0 / v2.252.0（拓展批次）：16 个新引擎的码 ──
  //   本仓规矩：新码一律走**可执行见证**，不进 base 基线（基线只装存量未分类）。
  //   本段逐条都真调产品 API 把码撞出来；开关在这里开、在收卷处无条件还原 ——
  //   与上面四拍引擎同一份卷收契约（不靠顺序活着）。
  {
    const FGw = WA.followupGate, DTw = WA.deferToken, WDw = WA.weightedDraw,
          SGw = WA.successGrade, IMw = WA.identityMatch, OPw = WA.observationProjection,
          SBw = WA.sceneBudget, DSw = WA.dreamSettle, ESw = WA.ephemeralScrub,
          CLw = WA.creditLedger, IFw = WA.interestFace;
    const __keepNew = {};
    ['followupGate', 'deferToken', 'weightedDraw', 'successGrade', 'identityMatch',
      'observationProjection', 'sceneBudget', 'dreamSettle', 'ephemeralScrub',
      'creditLedger', 'interestFace'].forEach(function (ns) {
      try { if (WA[ns] && typeof WA[ns].settings === 'function') __keepNew[ns] = WA[ns].settings(); } catch (e) {}
      try { if (WA[ns] && typeof WA[ns].saveSettings === 'function') WA[ns].saveSettings({ enabled: true }); } catch (e) {}
    });

    // 免打扰与其后的三道入参闸：dnd 先于 everything，item 与 idle 各自独立
    if (FGw) {
      want('dnd', 'followupGate：全局免打扰开着时 due 一律 dnd（时段与已提醒都不再判）');
      trip('dnd', function () {
        // saveSettings 是覆盖式（Object.assign({}, DEF, next)），单写 {dnd:true} 会把 enabled
        //   打回默认 false ⇒ 拿到的会是 disabled。故一律「当前值 + patch」。
        const keep = FGw.settings();
        FGw.saveSettings(Object.assign({}, keep, { dnd: true }));
        try { return FGw.due({ item: 'x', idleMinutes: 9999 }).reason; }
        finally { FGw.saveSettings(keep); }
      });
      want('missing-item', 'followupGate：item 为空 ⇒ missing-item（fire 与 due 同一个前置闸）');
      trip('missing-item', function () {
        const keep = FGw.settings(); FGw.saveSettings(Object.assign({}, keep, { enabled: true }));
        try { return [FGw.due({ idleMinutes: 1 }).reason, FGw.fire('').reason]; } finally { FGw.saveSettings(keep); }
      });
      want('bad-idle', 'followupGate：静止分钟非数或为负 ⇒ bad-idle（不拿 0 冒充）');
      trip('bad-idle', function () {
        const keep = FGw.settings(); FGw.saveSettings(Object.assign({}, keep, { enabled: true }));
        try { return FGw.due({ item: 'x', idleMinutes: -1 }).reason; } finally { FGw.saveSettings(keep); }
      });
      want('already-today', 'followupGate：同日已提醒过 ⇒ already-today（fire 侧同样拒）');
      trip('already-today', function () {
        const at = 1_700_000_000_000;
        FGw.fire('禁重复项', at);
        // due 侧要走到 already-today，必须先过时段窗（13 点整、阈值 1）与地板
        return [FGw.due({ item: '禁重复项', idleMinutes: 99999, at: at }).reason,
          FGw.fire('禁重复项', at).reason];
      });
    }

    // 代际令牌：键与回调两道闸 + 槽位/队列两个满
    if (DTw) {
      want('bad-key', 'deferToken：键为空 ⇒ bad-key（无键就没法算代际）');
      trip('bad-key', function () { return DTw.schedule('', function () {}).reason; });
      want('bad-callback', 'deferToken：回调非函数 ⇒ bad-callback（schedule 与 serial 同判）');
      trip('bad-callback', function () { return [DTw.schedule('k', null).reason, DTw.serial(1)]; });
      want('slot-full', 'deferToken：活槽位已满且是新键 ⇒ slot-full 并报上限（覆写老键不占新格）');
      tripDeep('slot-full', function () {
        const cfg = DTw.settings();
        const cap = cfg.maxSlots;
        for (let i = 0; i < cap; i++) DTw.schedule('slot' + i, function () {}, 60000);
        const r = DTw.schedule('另一个新键', function () {}, 60000);
        return r.reason;
      });
      want('queue-full', 'deferToken：串行队列深度已满 ⇒ queue-full（resolve 拒收，不 reject）');
      tripDeep('queue-full', function () {
        const cap = DTw.settings().maxQueue;
        for (let i = 0; i < cap + 1; i++) DTw.serial(function () { return new Promise(function () {}); });
        return { depth: 'x', reason: 'queue-full' };
      });
    }

    // 抽签：未知阶位 / 空池 / 只剩一个 / 抽失败
    if (WDw) {
      want('unknown-rank', 'weightedDraw：阶位不在权重表里 ⇒ unknown-rank（自造阶位不猜）');
      trip('unknown-rank', function () { return WDw.weightOf({ id: 'a', rank: 'UR' }).reason; });
      want('empty-pool', 'weightedDraw：空池或非数组 ⇒ empty-pool');
      trip('empty-pool', function () { return [WDw.draw([]).reason, WDw.draw(null).reason]; });
      want('last-one', 'weightedDraw：池里只剩一个 ⇒ 仍走权重核一遍，reason 记 last-one');
      trip('last-one', function () { return WDw.draw([{ id: 'solo', rank: 'N' }]).reason; });
      want('pick-failed', 'weightedDraw：权重全为正但抽出的下标出界 ⇒ pick-failed');
      trip('pick-failed', function () {
        const keep = WA.rand;
        const stub = { pickWeighted: function () { return null; }, int: function () { return -1; } };
        WA.rand = stub;
        try { return WDw.draw([{ id: 'a', rank: 'N' }, { id: 'b', rank: 'R' }]).reason; }
        finally { WA.rand = keep; }
      });
    }

    // 成功分档：骰点/目标两道入参闸 + 关闭时的 plain + 开启时的 graded
    if (SGw) {
      want('bad-roll', 'successGrade：骰点非 1..100 整数 ⇒ bad-roll');
      trip('bad-roll', function () { return SGw.grade(0, 50).reason; });
      want('bad-target', 'successGrade：目标非 1..100 整数 ⇒ bad-target（ladder 同判）');
      trip('bad-target', function () { return [SGw.grade(50, 101).reason, SGw.ladder(0).reason]; });
      want('plain', 'successGrade：总开关关着时只给通过/失败，reason 记 plain');
      trip('plain', function () {
        const keep = SGw.settings();
        SGw.saveSettings({ enabled: false });
        try { return SGw.grade(50, 60).reason; }
        finally { SGw.saveSettings({ enabled: keep.enabled }); }
      });
      want('graded', 'successGrade：开着时给五档，reason 记 graded 并带档名');
      trip('graded', function () { return SGw.grade(1, 50).reason; });
    }

    // 认人：一个都没分 / 低于地板 / 前二太近
    if (IMw) {
      want('nothing-scored', 'identityMatch：候选都缺 who 或分 ⇒ nothing-scored');
      trip('nothing-scored', function () { return IMw.match([{ who: '', score: 1 }, { who: '甲', score: NaN }]).reason; });
      want('below-floor', 'identityMatch：最高分仍低于地板 ⇒ status unknown 且 reason below-floor');
      trip('below-floor', function () { return IMw.match([{ who: '甲', score: 0.1 }], { floor: 0.5 }).reason; });
      want('two-too-close', 'identityMatch：前二差距同时低于 margin 与相对硬线 ⇒ two-too-close');
      trip('two-too-close', function () {
        return IMw.match([{ who: '甲', score: 0.9 }, { who: '乙', score: 0.895 }]).reason;
      });
    }

    // 多观察者投影：观众面 / 无座 / 投影入参 / 不在座
    if (OPw) {
      want('bad-audience', 'observationProjection：要补缺席者却没给 audience ⇒ bad-audience');
      trip('bad-audience', function () {
        // 第二参数就是 holders（不是 opt 里的 holds）；includeAbsent 却没给 audience
        return OPw.project({ text: 'x' }, [{ who: '甲', version: 'v1' }], { includeAbsent: true }).reason;
      });
      want('no-seat', 'observationProjection：既无持版者又无观众 ⇒ no-seat（不产空投影）');
      trip('no-seat', function () { return OPw.project({ text: 'x' }, {}).reason; });
      want('bad-projection', 'observationProjection：交给 sole 的东西不是投影 ⇒ bad-projection');
      trip('bad-projection', function () { return OPw.sole({ seats: null }, '甲').reason; });
      want('not-seated', 'observationProjection：投影里没有这个人 ⇒ not-seated（不外借别人的座）');
      trip('not-seated', function () {
        const pr = OPw.project({ text: 'x' }, [{ who: '甲', version: 'v1' }]);
        return OPw.sole(pr, '乙').reason;
      });
    }

    // 场景预算：空签名
    if (SBw) {
      want('empty-signature', 'sceneBudget：签名为空 ⇒ empty-signature，且 advance=true（照常往下走）');
      trip('empty-signature', function () { return SBw.note('   ').reason; });
    }

    // 梦境结算：复述未展开 / 无印记串
    if (DSw) {
      want('template-only', 'dreamSettle：外挂复述模板命中 ⇒ template-only（不认它是一段梦）');
      trip('template-only', function () {
        // 内置模板是「意象…围绕/环绕…浮动」那一句；把地板压到极低，字数闸就不会先拦成 too-short。
        const builtin = DSw.screen('那片意象环绕着他缓缓浮动。', { minChars: 1 }).reason;
        const extra = DSw.screen('一二三四五六七八九十', { minChars: 1, extraPatterns: [/^一二三四/] }).reason;
        return [builtin, extra];
      });
      want('no-mark', 'dreamSettle：印记串被清空 ⇒ stamp 报 no-mark（不凭空造一个标记）');
      trip('no-mark', function () {
        const keep = DSw.settings();
        DSw.saveSettings({ stampMark: '' });
        try { return DSw.stamp('一段正文').reason; }
        finally { DSw.saveSettings({ stampMark: keep.stampMark }); }
      });
    }

    // 阅后即焚：短于最小长度
    if (ESw) {
      want('too-small', 'ephemeralScrub：待洗文本短于 minLen ⇒ too-small 并报长度（不登记一条抓不住的）');
      trip('too-small', function () { return ESw.register('短').reason; });
    }

    // 借据账：key 幂等重放（open 与 repay 两侧各自重放）
    if (CLw) {
      want('replay', 'creditLedger：同 key 重放 ⇒ replay 且带首次回执，不重复记账');
      trip('replay', function () {
        const at = 1_700_000_000_000;
        const made = CLw.open({ borrower: '借款人', lender: '放贷人', principal: 1000, key: 'k-replay', at: at });
        if (!made || made.ok !== true) return '';
        const again = CLw.open({ borrower: '借款人', lender: '放贷人', principal: 1000, key: 'k-replay', at: at });
        const paid = CLw.repay(made.id, { amount: 10, key: 'pay-1' });
        const paidAgain = CLw.repay(made.id, { amount: 10, key: 'pay-1' });
        return [again.reason, paidAgain.reason];
      });
    }

    // 兴趣面：落不了格 / 同格不重算
    if (IFw) {
      want('unplaced', 'interestFace：坐标既非整数对又非可哈希地名 ⇒ unplaced（没有位置就没有兴趣面）');
      trip('unplaced', function () {
        return [IFw.place('某人', 1.5, 2).reason, IFw.publish({ x: null, kind: 'k' }).reason];
      });
      want('same-cell', 'interestFace：同格内移动 ⇒ same-cell 且不重算覆盖集合');
      trip('same-cell', function () {
        IFw.place('同格者', 7, 7);
        return IFw.move('同格者', 7, 7).reason;
      });
      want('cleared', 'interestFace：setFocus(null) 撤掉镜头焦点 ⇒ 正常返回并记 cleared（不是静默置空）');
      trip('cleared', function () { return IFw.setFocus(null).reason; });
    }
  }

    // ── v2.253.0：漏摊寄售（OpenMMO stall.rs）的 16 个码 ──
    //   本模块的判据全是「当场」的：摊不在人站的地方、价越带、货已被锁走、人已经走远。
    //   十六个里有一个不是本模块发明的：挂单价越带走的仍是 economy 的 `price-out-of-band`
    //   （价带不在摊上另开一套，见 engines/stall.js 的 bandOf），它的见证在 economy 那一段。
    //   种子一律现造现还原（people / economy.goods / stalls 三片快照），与上面同一份卷收契约。
    {
      const STw = WA.stall;
      if (STw) {
        const keepST = STw.getSettings();
        const drop = function () {
          const s = WA.store.get();
          return { people: s.people, goods: s.economy && s.economy.goods, stalls: s.stalls };
        };
        const undo = function (k) {
          WA.store.transact(function (d) {
            d.people = k.people;
            d.economy = d.economy || {};
            if (k.goods === undefined) delete d.economy.goods; else d.economy.goods = k.goods;
            if (k.stalls === undefined) delete d.stalls; else d.stalls = k.stalls;
            return true;
          }, 'witness:stall-undo');
        };
        const put = function (d, name, loc, coin) {
          d.people = d.people || {};
          const p = d.people['p_' + name] || (d.people['p_' + name] = { name: name });
          p.location = loc;
          p.resources = {};
          p.resources[WA.economy.money()] = coin;
          return p;
        };
        // 集市摆好两件货（盐只剩 5，用来撞短量），五个人都站在集market、各带 100 钱。
        const seed = function () {
          WA.store.transact(function (d) {
            ['见证甲', '见证乙', '见证丙', '见证丁', '见证戊'].forEach(function (n) { put(d, n, '集市', 100); });
            d.economy = d.economy || {};
            d.economy.goods = [
              { place: '集市', resource: '米', stock: 20, base: 10, price: 10, demand: 0, consumed: 0 },
              { place: '集市', resource: '盐', stock: 5, base: 10, price: 10, demand: 0, consumed: 0 }];
            d.stalls = { rows: [] };
            return true;
          }, 'witness:stall-seed');
        };
        const at = function (name, loc) {
          WA.store.transact(function (d) {
            d.people['p_' + name].location = loc;
            return true;
          }, 'witness:stall-pos');
        };
        const keep = drop();
        try {
          STw.setSettings({ enabled: true, maxStalls: 12, maxListings: 12 });

          want('not-there', 'stall：摊摆在他不在的地方 ⇒ not-there 并报出人在哪（凭空出现的摊不认）');
          trip('not-there', function () {
            seed(); at('见证甲', '码头');
            return STw.lay('见证甲', '集市').reason;
          });

          want('unknown-owner', 'stall：摊主不是活人 ⇒ unknown-owner（摆了也没人看摊）');
          trip('unknown-owner', function () { seed(); return STw.lay('见证无名氏', '集市').reason; });

          want('already-laid', 'stall：一人一摊 ⇒ already-laid（第二张摊会把同一批货锁两遍）');
          trip('already-laid', function () {
            seed(); STw.lay('见证甲', '集市');
            return STw.lay('见证甲', '集市').reason;
          });

          want('stalls-full', 'stall：总摊数到上限 ⇒ stalls-full（上限可配，下限 2）');
          trip('stalls-full', function () {
            seed();
            STw.setSettings({ enabled: true, maxStalls: 2 });
            STw.lay('见证乙', '集市'); STw.lay('见证丙', '集市');
            return STw.lay('见证甲', '集市').reason;
          });

          want('bad-sign', 'stall：招牌超过 32 字 ⇒ bad-sign 并报字数（招牌是摊的脸，不是正文）');
          trip('bad-sign', function () {
            seed(); STw.lay('见证甲', '集市');
            return STw.sign('见证甲', new Array(34).join('字')).reason;
          });

          want('same-sign', 'stall：招牌没变 ⇒ same-sign（不白改一次台账）');
          trip('same-sign', function () {
            seed(); STw.lay('见证甲', '集市', { sign: '老摊' });
            return STw.sign('见证甲', '老摊').reason;
          });

          want('short-stock', 'stall：挂量超过手头可售 ⇒ short-stock 并报可售与所要（盐只有 5）');
          trip('short-stock', function () {
            seed(); STw.lay('见证甲', '集市');
            return STw.list('见证甲', '盐', 6, 10).reason;
          });

          want('listing-short', 'stall：挂量不够买主所要 ⇒ listing-short（挂 5 买 6，货不摊薄）');
          trip('listing-short', function () {
            seed(); STw.lay('见证甲', '集市'); STw.list('见证甲', '盐', 5, 10);
            return STw.buy('见证甲', '盐', 6, '见证丁').reason;
          });

          want('too-many-listings', 'stall：一户挂满 maxListings 项 ⇒ too-many-listings（上限可配，下限 1）');
          trip('too-many-listings', function () {
            seed();
            STw.setSettings({ enabled: true, maxListings: 1 });
            STw.lay('见证甲', '集市'); STw.list('见证甲', '米', 1, 10);
            return STw.list('见证甲', '盐', 1, 10).reason;
          });

          want('missing-purse', 'stall：买主没有钱包 ⇒ missing-purse（没钱也买不了，不假装收下了）');
          trip('missing-purse', function () {
            seed(); STw.lay('见证甲', '集市'); STw.list('见证甲', '盐', 1, 10);
            WA.store.transact(function (d) { delete d.people['p_见证戊'].resources; return true; }, 'witness:no-purse');
            return STw.buy('见证甲', '盐', 1, '见证戊').reason;
          });

          want('strayed', 'stall：摊在人已不在的地方 ⇒ strayed 并就地收摊（回来的人不能对着空气改摊）');
          trip('strayed', function () {
            seed(); STw.lay('见证甲', '集市'); STw.list('见证甲', '盐', 1, 10);
            at('见证甲', '码头');
            return STw.list('见证甲', '米', 1, 10).reason;
          });

          want('offline', 'stall：摊主走开（away）时自己改不动 ⇒ offline（摊还开着，只是人不在）');
          trip('offline', function () {
            seed(); STw.lay('见证甲', '集市'); STw.away('见证甲');
            return STw.sign('见证甲', '改个招牌').reason;
          });

          want('already-away', 'stall：已经走开还再走一次 ⇒ already-away 且 ok（幂等，不重复搬货）');
          trip('already-away', function () {
            seed(); STw.lay('见证甲', '集市'); STw.away('见证甲');
            const r = STw.away('见证甲');
            return r.ok === true ? r.reason : '';
          });

          want('already-back', 'stall：本来就在还再回一次 ⇒ already-back 且 ok（幂等，不重复清标记）');
          trip('already-back', function () {
            seed(); STw.lay('见证甲', '集市');
            const r = STw.back('见证甲');
            return r.ok === true ? r.reason : '';
          });

          want('self-buy', 'stall：摊主买自己的货 ⇒ self-buy（钱在同一个钱包里转一圈）');
          trip('self-buy', function () {
            seed(); STw.lay('见证甲', '集市'); STw.list('见证甲', '盐', 1, 10);
            return STw.buy('见证甲', '盐', 1, '见证甲').reason;
          });

          want('too-far', 'stall：买主不站在摊所在地 ⇒ too-far 并报两边地名（摊是给身边人的）');
          trip('too-far', function () {
            seed(); STw.lay('见证甲', '集市'); STw.list('见证甲', '盐', 1, 10);
            at('见证丁', '码头');
            return STw.buy('见证甲', '盐', 1, '见证丁').reason;
          });

          want('no-such-listing', 'stall：买没挂出来的货 ⇒ no-such-listing（摊上空着不等于有货）');
          trip('no-such-listing', function () {
            seed(); STw.lay('见证甲', '集市');
            return STw.buy('见证甲', '盐', 1, '见证丁').reason;
          });

          want('unknown-buyer', 'stall：买主不是活人 ⇒ unknown-buyer');
          trip('unknown-buyer', function () {
            seed(); STw.lay('见证甲', '集市'); STw.list('见证甲', '盐', 1, 10);
            return STw.buy('见证甲', '盐', 1, '见证路人').reason;
          });
        } finally {
          try { STw.setSettings(keepST); } catch (e) {}
          try { undo(keep); } catch (e) {}
        }
      }
    }

  // ── v2.266.0, 2.267.0（V6 EXV6-2）：人物今日动线两枚「确实没有」的归因码 ──
  //   为什么要见证：`build()` 的 `reason` 是**产品面读数**（面板按它决定说哪句话），
  //   两枚码都表示「这一栏空着」，但成因相反 ——
  //     · `no-people`：一个人都没扫到（人物面还没有生活记录）；
  //     · `quiet`    ：扫到了人，但三段都读不到依据（不等于他们今天没动）。
  //   不见证就等于让门禁替我们说「这些码没人会跑到」，而面板恰是它们的唯一读者。
  //   见证面刻意还原现场（下列四处设置都在 finally 里收回），不靠顺序活着。
  {
    const DR = WA.dayRoute;
    if (DR && typeof DR.build === 'function') {
      const keepDR = (typeof DR.getSettings === 'function') ? DR.getSettings() : null;
      const keepLife = (WA.life && typeof WA.life.getSettings === 'function') ? WA.life.getSettings() : null;
      let snapKeep = null;
      try {
        // ① no-people：把人物面清空（只是本次见证的临时现场，finally 全量还原）
        try { snapKeep = WA.store.get(); } catch (e) { snapKeep = null; }
        const snapSaved = snapKeep ? JSON.parse(JSON.stringify(snapKeep)) : null;
        WA.store.transact(function (d) { d.people = {}; }, 'witness:dr-no-people');
        if (typeof DR.setSettings === 'function') DR.setSettings({ enabled: true });
        want('no-people', 'EXV6-2：人物面空 ⇒ no-people（「没人可读」不是「今天谁都没动」）');
        trip('no-people', function () { return DR.build().reason; });
        // ② quiet：有人、但三段都读不到依据。
        //   ⚠ 人名单只收「有 life 行」的人（纯排班的人也收）—— 只写 {name} 的人
        //     根本进不了名单，会落回 no-people（首版见证就踩了这一格：码跑不出，
        //     而门禁的报法是「触发路径在、码跑不出」，读起来像产品坏了）。
        //     故这里给一条**空 life 行**：人被扫到了，但 schedule / goals / commitments 全空，
        //     且 life 总开关关着 ⇒ where/did/next 三段都 unreadable ⇒ quiet。
        WA.store.transact(function (d) {
          d.people = { 'p_见证路人': { name: '见证路人',
            life: { schedule: [], goals: [], commitments: [], lastDecision: null } } };
        }, 'witness:dr-quiet');
        if (WA.life && typeof WA.life.setSettings === 'function') WA.life.setSettings({ enabled: false });
        want('quiet', 'EXV6-2：有人但三段都无依据 ⇒ quiet（「读不到」不是「他们没有安排」）');
        trip('quiet', function () { return DR.build().reason; });
        // 还原现场（先还原人物面，再还原设置 —— 顺序与建立时相反）
        if (snapSaved) {
          WA.store.transact(function (d) { d.people = snapSaved.people || {}; }, 'witness:dr-restore');
        }
      } finally {
        try { if (keepDR && typeof DR.setSettings === 'function') DR.setSettings(keepDR); } catch (e) {}
        try { if (keepLife && WA.life && typeof WA.life.setSettings === 'function') WA.life.setSettings(keepLife); } catch (e) {}
      }
    }
    // v2.267.0（EXV6-3）：关系温度计两码见证
    const RT = WA.relationTemp;
    if (RT && typeof RT.build === 'function') {
      const keepRT = typeof RT.getSettings === 'function' ? RT.getSettings() : null;
      try {
        let snapKeep = null;
        try { snapKeep = WA.store.get(); } catch (e) { snapKeep = null; }
        const snapSaved = snapKeep ? JSON.parse(JSON.stringify(snapKeep)) : null;
        WA.store.transact(function (d) { delete d.fondness; delete d.bonds; }, 'witness:rt-empty');
        if (typeof RT.setSettings === 'function') RT.setSettings({ enabled: true });
        want('no-records', 'EXV6-3：无关系/好感记录 ⇒ no-records');
        trip('no-records', function () { return RT.build().reason; });

        if (WA.bonds && typeof WA.bonds.setSettings === 'function') WA.bonds.setSettings({ enabled: true });
        if (WA.fondness && typeof WA.fondness.setSettings === 'function') WA.fondness.setSettings({ enabled: true });
        if (WA.fondness && typeof WA.fondness.apply === 'function') {
          WA.fondness.apply('见证沈砚', { delta: 0.5, trust: 60, reason: '并肩断后' });
        }
        want('built', 'EXV6-3：关系温度正常生成 ⇒ built');
        trip('built', function () { return RT.build().reason; });

        if (snapSaved) {
          WA.store.transact(function (d) {
            if (snapSaved.fondness) d.fondness = snapSaved.fondness; else delete d.fondness;
            if (snapSaved.bonds) d.bonds = snapSaved.bonds; else delete d.bonds;
          }, 'witness:rt-restore');
        }
      } finally {
        try { if (keepRT && typeof RT.setSettings === 'function') RT.setSettings(keepRT); } catch (e) {}
      }
    }
  }

  // ── v2.275.0（V7 · OPV7-5）：驱动者登记表的「查不到这个引擎」──
  //   为什么要见证：`driverLedger.why(ns)` 是 OPV7-5 交付的**公开读口**，
  //   面板与诊断面都会拿玩家点中的那个 ns 去问它。问不到时它回的是一句如实归因
  //   （`unknown-engine`）而不是空对象 —— 这是「读不到不许写成没有」的同一口径。
  //   不加见证的后果实测过：该码进扫描面却不在三集里，
  //   三集恒等式 1303 ≠ 705+50+547、leftover=1（本条就是那一格的解法）。
  //   见证条件由 `tools/v7probes/p_witness_unknown_engine.js` 先立据：
  //     ① 非法名 ⇒ ok:false 且 reason 精确为 unknown-engine、ns 原样回显（5/5）；
  //     ② 反向：合法名（coordinate，L1/workflow）必须 ok:true —— 否则
  //        「永远返回 unknown-engine」也能骗过①；
  //     ③ 扫描面活性：total=109、canConclude=true（空集上①②都会恒真）。
  if (WA.driverLedger && typeof WA.driverLedger.why === 'function') {
    want('unknown-engine',
      'OPV7-5：why(ns) 查不到该引擎 ⇒ unknown-engine 并原样回显 ns —— '
      + '「这个引擎我不知道」与「这个引擎没有驱动者」必须是两句话');
    trip('unknown-engine', function () {
      return WA.driverLedger.why('definitely-not-an-engine-275').reason;
    });
  }
  Object.keys(__keepBeat).forEach(function (ns) {
    try { WA[ns].setSettings(__keepBeat[ns]); } catch (e) {}
  });
  // ── v2.289.0（V7/EXV7-5 收口）：V7 交付面遗留的三个无归属码──
  //   这三个码写在 EXV7-2/3/4 的真实路径上（看板 / 情报网 / 六型图），却一直没上见证表：
  //   跑 reject-code-gate 时它们以「未分类」露头。登记进基线等于替产品说「这三句没人跑得到」，
  //   而它们恰恰是玩家真会看到的三句。故一律走可执行见证（真 API 触发 + finally 还原）。
  {
    const RTw = WA.relationTemp, BSw = WA.bonds;
    if (RTw && typeof RTw.network === 'function'
      && BSw && typeof BSw.setSettings === 'function' && typeof BSw.getSettings === 'function') {
      want('bonds-disabled',
        'EXV7-4 六型图：bonds 登记模块关闭 ⇒ bonds-disabled（quiet）—— '
        + '「模块没开」与「一条关系都没登记」必须是两句话');
      trip('bonds-disabled', function () {
        const keep = BSw.getSettings();
        try { BSw.setSettings({ enabled: false }); return RTw.network().reason; }
        finally { BSw.setSettings(keep); }
      });
    }
    const IBw = WA.intentBoard;
    if (IBw && typeof IBw.board === 'function' && typeof IBw.getSettings === 'function') {
      want('no-plan-engine',
        'EXV7-2 意图看板：plan 引擎缺席 ⇒ no-plan-engine（ok:false，且不给 rows）—— '
        + '「这台引擎没装」不能被合成一张空看板');
      trip('no-plan-engine', function () {
        const keep = WA.plan;
        try { delete WA.plan; return IBw.board().reason; }
        finally { WA.plan = keep; }
      });
    }
    const ITw = WA.intel;
    if (ITw && typeof ITw.network === 'function' && WA.noesis) {
      want('noesis-missing',
        'EXV7-3 情报网：noesis 缺席时边界面如实报 noesis-missing —— '
        + '「没法判边界」绝不可回落成「没有泄露」');
      trip('noesis-missing', function () {
        const keep = WA.noesis;
        try {
          try { delete WA.noesis; } catch (e) {}
          if (WA.noesis) WA.noesis = undefined;
          const b = ITw.network({ claims: [{ who: '甲', what: '一件秘密' }] }).boundary;
          return b ? b.reason : '';
        } finally { WA.noesis = keep; }
      });
    }
  }
  // ── v2.294.0（V8 单版本清偿）：本版新增的 9 个产品侧内联拒收码，全部当场归类 ──
  //   台账规矩是两向的：新码一律**走见证**（不进 base），真不可达的才进死表。
  //   这 9 条里 7 条实测可跑出码（探针 /tmp/probe_v8_wit2..10.js 逐条跑过），2 条是
  //   tool-diag 的 safe() 兜底字面量（结构不可达，已进死表，见 DEAD 末两条）。
  //   为什么这 7 条不是「存量未分类」：它们是本版 OPV8-9 / EXV8-3 / EXV8-6 / EXV8-8 四条
  //   交付的公开失败归因 —— 面板读口、排期兑现桥、作者私密归档都要消费它们。
  //   不给见证，就等于让门禁替我们说「这些码没人会跑到」。
  {
    const Ev8 = WA.events;
    if (Ev8 && typeof Ev8.fulfillDue === 'function') {
      want('bridge-missing',
        'EXV8-3 排期兑现：backstage.archiveScheduled 缺席 ⇒ fulfillDue 第一道门就报 bridge-missing'
        + '（不许在没有归档写口时把待办标成已兑现）');
      trip('bridge-missing', function () {
        const keepSet = Ev8.getSettings();
        const keepB = WA.backstage;
        try {
          Ev8.setSettings({ enabled: true, autoFulfill: true });
          WA.backstage = undefined;
          return Ev8.fulfillDue({ max: 1 }).reason;
        } finally { WA.backstage = keepB; Ev8.setSettings(keepSet); }
      });

      want('foreign-owner',
        'EXV8-3 排期兑现：本轮存在**别的执行者**认领的活动行 ⇒ 让路并报 foreign-owner'
        + '（不抢外部 owner 的租约，也不把自己的抢不到说成「没有待办」）');
      trip('foreign-owner', function () {
        const keepSet = Ev8.getSettings();
        let id = '';
        try {
          Ev8.setSettings({ enabled: true, autoFulfill: true });
          const r = Ev8.schedule({ id: 'wit_v8_foreign', title: '见证·异主认领' });
          id = (r && r.id) || '';
          Ev8.claim(undefined, { owner: 'witness:other', max: 1 });
          return Ev8.fulfillDue({ max: 4 }).reason;
        } finally {
          try { if (id) Ev8.cancel(id, 'witness:done'); } catch (e) {}
          Ev8.setSettings(keepSet);
        }
      });

      want('archive-failed',
        'EXV8-3 排期兑现：归档写口**当场抛错** ⇒ 该笔如实记 archive-failed（不吞成兑现成功，'
        + '整批其余行照常）');
      trip('archive-failed', function () {
        const keepSet = Ev8.getSettings();
        const keepT = WA.store.transact;
        let id = '';
        try {
          Ev8.setSettings({ enabled: true, autoFulfill: true });
          const r = Ev8.schedule({ id: 'wit_v8_archfail', title: '见证·归档抛错' });
          id = (r && r.id) || '';
          Ev8.claim(undefined, { owner: 'events.archive', max: 4 });
          // claim 的 transact 放行、只让 complete 的抛错 —— 这条码的语义是「归档这一步炸了」，
          //   不是「认领都没成」，故不能把 claim 一起打断（否则测的就不是这个码）。
          WA.store.transact = function (fn, label) {
            if (String(label) === 'events:complete') throw new Error('witness:archive-failed');
            return keepT.apply(WA.store, arguments);
          };
          const out = Ev8.fulfillDue({ max: 4 });
          return (out.results || []).map(function (x) { return x && x.reason; });
        } finally {
          WA.store.transact = keepT;
          try { if (id) Ev8.cancel(id, 'witness:done'); } catch (e) {}
          Ev8.setSettings(keepSet);
        }
      });
    }

    const PA8 = WA.playerArchive;
    if (PA8 && typeof PA8.checkpoint === 'function') {
      want('projection-failed',
        'EXV8-6 作者私密归档：任一投影源抛错 ⇒ projection-failed 并点名坏掉的源'
        + '（不许写进一份「缺了一路」的包冒充完整快照）');
      trip('projection-failed', function () {
        const keepSet = PA8.getSettings();
        const keepV = WA.worldBriefing && WA.worldBriefing.view;
        try {
          PA8.setSettings({ enabled: true, every: 1, maxWorks: 24 });
          WA.store.transact(function (d) { d.evolution = d.evolution || {}; d.evolution.round = 1; }, 'witness:round');
          WA.worldBriefing.view = function () { throw new Error('witness:projection-broke'); };
          return PA8.checkpoint().reason;
        } finally {
          if (keepV) WA.worldBriefing.view = keepV;
          PA8.setSettings(keepSet);
        }
      });

      want('archive-write-failed',
        'EXV8-6 作者私密归档：本机存储写失败（配额/私隐模式）⇒ archive-write-failed 并带回错误'
        + '（不许报 captured 而其实一份都没落下）');
      trip('archive-write-failed', function () { return require('./v9-reject-witness-2295.js').collect()['archive-write-failed']; });

      want('archive-too-big',
        'EXV8-6 作者私密归档：攒到上限份数后UTF-8 总量越过 524288 字节 ⇒ archive-too-big 并给出真实体量'
        + '（长局不静默丢作品，也不写一份被截断的包）');
      trip('archive-too-big', function () { return require('./v9-reject-witness-2295.js').collect()['archive-too-big']; });
    }

    if (WA.toolDiag && typeof WA.toolDiag.secControlUsage === 'function') {
      want('ui-not-loaded',
        'EXV8-8 控件活跃度：UI 面未装载 ⇒ secControlUsage 如实报 ui-not-loaded'
        + '（「没装 UI」与「一个控件都没被点过」必须是两句话）');
      trip('ui-not-loaded', function () {
        const keep = WA.ui;
        try { WA.ui = undefined; return WA.toolDiag.secControlUsage().reason; }
        finally { WA.ui = keep; }
      });
    }
  }
  // V9 rejection paths are exercised in clean independent owner fixtures, not added to base.
  { const v9 = require('./v9-reject-witness-2295.js').collect();
    want('archive-tail-unavailable', 'V9 real owner rejection: archive-tail-unavailable'); trip('archive-tail-unavailable', function(){ return v9['archive-tail-unavailable']; });
    want('bad-continuation', 'V9 real owner rejection: bad-continuation'); trip('bad-continuation', function(){ return v9['bad-continuation']; });
    want('bad-continuation-current', 'V9 real owner rejection: bad-continuation-current'); trip('bad-continuation-current', function(){ return v9['bad-continuation-current']; });
    want('bad-continuation-pack', 'V9 real owner rejection: bad-continuation-pack'); trip('bad-continuation-pack', function(){ return v9['bad-continuation-pack']; });
    want('bad-continuation-person', 'V9 real owner rejection: bad-continuation-person'); trip('bad-continuation-person', function(){ return v9['bad-continuation-person']; });
    want('bad-continuation-relation', 'V9 real owner rejection: bad-continuation-relation'); trip('bad-continuation-relation', function(){ return v9['bad-continuation-relation']; });
    want('bad-enabled', 'V9 real owner rejection: bad-enabled'); trip('bad-enabled', function(){ return v9['bad-enabled']; });
    want('chat-changed', 'V9 real owner rejection: chat-changed'); trip('chat-changed', function(){ return v9['chat-changed']; });
    want('continuation-seed-mismatch', 'V9 real owner rejection: continuation-seed-mismatch'); trip('continuation-seed-mismatch', function(){ return v9['continuation-seed-mismatch']; });
    want('continuation-tail-required', 'V9 real owner rejection: continuation-tail-required'); trip('continuation-tail-required', function(){ return v9['continuation-tail-required']; });
    want('current-missing', 'V9 real owner rejection: current-missing'); trip('current-missing', function(){ return v9['current-missing']; });
    want('dangling-continuation-relation', 'V9 real owner rejection: dangling-continuation-relation'); trip('dangling-continuation-relation', function(){ return v9['dangling-continuation-relation']; });
    want('nothing-to-continue', 'V9 real owner rejection: nothing-to-continue'); trip('nothing-to-continue', function(){ return v9['nothing-to-continue']; });
    want('owner-missing', 'V9 real owner rejection: owner-missing'); trip('owner-missing', function(){ return v9['owner-missing']; });
    want('round-rewound', 'V9 real owner rejection: round-rewound'); trip('round-rewound', function(){ return v9['round-rewound']; });
    want('stale-continuation', 'V9 real owner rejection: stale-continuation'); trip('stale-continuation', function(){ return v9['stale-continuation']; });
    want('transaction-failed', 'V9 real owner rejection: transaction-failed'); trip('transaction-failed', function(){ return v9['transaction-failed']; });
    want('unsupported-stage', 'V9 real owner rejection: unsupported-stage'); trip('unsupported-stage', function(){ return v9['unsupported-stage']; });
  }
  // ── v2.296.0（V10 OPV10-9 / EXV10-6）：ui.showCat 校验非法分类 bad-cat 与 compact 降档 ──
  {
    want('bad-cat', 'V10 OPV10-9: ui.showCat 传入非法分类名 ⇒ bad-cat 拒收并返回 valid 列表');
    trip('bad-cat', function () {
      if (WA.ui && typeof WA.ui.showCat === 'function') {
        const r = WA.ui.showCat('__invalid_category__');
        return r && r.reason;
      }
      return null;
    });
    want('compact', 'V10 OPV10-8: injectBudget 超预算极端降档单行摘要折叠理由 compact');
    trip('compact', function () {
      if (WA.injectBudget && typeof WA.injectBudget.plan === 'function') {
        const text = "【短头】\n第一行稍长内容，但总长度不到四十";
        const p = WA.injectBudget.plan([
          { source: "p", content: "内容".repeat(10), pinned: true, fold: false },
          { source: "opt", content: text.repeat(3), pinned: false, fold: true }
        ], { budget: 62 });
        return (p.folded || []).map(function (f) { return f.reason; });
      }
      return null;
    });
  }
  // ── v2.280.0（V7 OPV7-4）：写口契约的两个「问错了」码 —— 必须带可执行见证 ──
  //   它们不是「存量未分类」：本版新写的公开失败归因，调用方（诊断面 / 面板 / 未来的自愈重试）
  //   真要消费它们。不给见证就等于让门禁替我们说「这些码没人会跑到」。
  {
    const WC = WA.writeContract;
    if (WC && typeof WC.contractOf === 'function') {
      want('unknown-namespace', 'OPV7-4：问了一个不存在的命名空间 ⇒ unknown-namespace（不是一句「查不到」）');
      trip('unknown-namespace', function () { return WC.contractOf('__no_such_ns__', 'x').reason; });
      want('unknown-method', 'OPV7-4：命名空间在、方法不在 ⇒ unknown-method（两者必须分开：前者是问错了引擎，后者是问错了方法）');
      trip('unknown-method', function () { return WC.contractOf('production', '__no_such_method__').reason; });
    }
  }
  // ── v2.281.0（V7 OPV7-6）：开局播种的两个码 —— 必须带可执行见证 ──
  //   为什么不能进基线：`no-blueprint` 是**产品会日常说出**的那句话（玩家还没装蓝图时
  //   面板「补播」与诊断面读到的就是它），`seed-threw` 是安装器对「播种炸了」的如实归因。
  //   给它们登记成「存量未分类」等于让门禁替我们说「这两个码没人会跑到」—— 而它们恰恰
  //   是玩家最可能看到的两句。
  {
    const PS = WA.playableSeed, BP = WA.playableBlueprint;
    if (PS && typeof PS.seed === 'function' && BP && typeof BP.installSample === 'function') {
      want('no-blueprint',
        'OPV7-6：世界里没有已安装的玩法蓝图 ⇒ no-blueprint —— 「没有输入」不是「播过了但世界还是空」');
      trip('no-blueprint', function () {
        // 造「空世界」现场：撤掉安装留痕（只动 blueprint 容器，不碰播种引擎本身）。
        //   不这么造的话，前面若干见证已经装过蓝图，本码永远跑不出来。
        const keep = WA.store.get().blueprint;
        try {
          WA.store.transact(function (d) {
            d.blueprint = Object.assign({}, d.blueprint || {});
            d.blueprint.installed = {};
            d.blueprint.latestInstalled = null;
          }, 'witness:seed-noblueprint');
          return PS.seed({}).reason;
        } finally {
          WA.store.transact(function (d) { d.blueprint = keep; }, 'witness:seed-noblueprint-restore');
        }
      });
      want('seed-threw',
        'OPV7-6：安装器里的播种被抛异常兜住 ⇒ seeded.reason = seed-threw，且安装本体仍 ok:true（「装好了」不因播种失败变假）');
      trip('seed-threw', function () {
        const realSeed = PS.seed;
        const keep = WA.store.get().blueprint;
        try {
          // 让播种真的抛：这是唯一能跑到那个 catch 的路径（产品代码里 catch 就是为了它）。
          PS.seed = function () { throw new Error('witness:seed-threw'); };
          const r = BP.installSample('town-workshop', { force: true });
          return (r && r.seeded && r.seeded.reason) ? [r.seeded.reason, r.ok ? 'install-ok' : 'install-bad'] : '';
        } finally {
          PS.seed = realSeed;
          WA.store.transact(function (d) { d.blueprint = keep; }, 'witness:seed-threw-restore');
        }
      });
    }
  }

  // ── v2.292.0（V7 EXV7-8）：世界自传的三个拒收码 —— 必须带可执行见证 ──
  //   为什么不能进基线：它们是**产品会日常说出**的三句话（诊断节 secAutobio 与面板
  //   autoWhy 都在消费）。登记成「存量未分类」等于让门禁替我们说「没人会跑到」——
  //   而它们恰恰是读者最可能看到的那三句。
  //   三码必须分开见证，因为它们是三种不同的坏法：
  //     chrono-absent      上游整个不在场（装载问题 —— 去查 LOAD 链）
  //     chrono-threw       上游在、读口抛错（上游内部炸了 —— 去看日志）
  //     chronicle-refused  上游在、也没炸、但它拒收（配置/前置闸 —— 去开开关）
  //   合成一个码，读者就再也分不出「没装」与「装了但坏了」与「装好了但关着」。
  {
    const AB = WA.worldAutobiography;
    if (AB && typeof AB.autobiography === 'function') {
      AB.setSettings({ enabled: true });
      want('chrono-absent',
        'EXV7-8：chrono 整个不在场 ⇒ reason=chrono-absent（装载问题，与「关着」的 disabled 分列）');
      trip('chrono-absent', function () {
        const keep = WA.chrono;
        const out = [];
        try {
          WA.chrono = undefined;
          out.push(AB.autobiography({}).reason);
        } finally { WA.chrono = keep; }
        return out;
      });
      want('chrono-threw',
        'EXV7-8：chrono 在、但 chronicle 读口抛错 ⇒ reason=chrono-threw（上游内部炸了，不吞成「没有条目」）');
      trip('chrono-threw', function () {
        const keep = WA.chrono;
        const out = [];
        try {
          WA.chrono = Object.assign({}, keep, { chronicle: function () { throw new Error('witness:chrono-threw'); } });
          out.push(AB.autobiography({}).reason);
        } finally { WA.chrono = keep; }
        return out;
      });
      want('chronicle-refused',
        'EXV7-8：chrono 在、没炸、但它 ok:false ⇒ reason=chronicle-refused（拒收与缺席分列：一个去开开关、一个去查装载）');
      trip('chronicle-refused', function () {
        const keep = WA.chrono;
        const out = [];
        try {
          WA.chrono = Object.assign({}, keep, { chronicle: function () { return { ok: false, reason: 'witness-self' }; } });
          out.push(AB.autobiography({}).reason);
        } finally { WA.chrono = keep; }
        return out;
      });
      // 收卷：见证过程改了设置就还原（同上面四拍引擎的收卷契约）。
      AB.reset();
      AB.setSettings({ enabled: true });
    }
  }

  // ── v2.293.0（V7 EXV7-9）：一键播种（本仓第一处批量写面）的四个码 —— 必须带可执行见证 ──
  //   为什么不能进基线：诊断节 secPopulate 的三路「播不动」与面板 popWhy 都在**日常**消费
  //   这些码。登记成「存量未分类」等于让门禁替我们说「没人会跑到」—— 而空世界开局恰恰是
  //   玩家最可能撞上的局面。
  //   四码必须分开见证，因为处置方向各不相同：
  //     writes-absent  写口/上限表读不到 —— 去查 LOAD 链与 evict.siteDecls（拒绝按感觉写）
  //     no-room        容器满了 —— 什么都不用改，这是本分（不许硬写把既有的人挤掉）
  //     no-core-person 势力要的核心人一个都没落成 —— 不许借一个不在册的人把势力立起来
  //     write-threw    写口自己抛错 —— 去看日志；壳子吞掉它，但不许吞成「播种成功」
  //   见证纪律（同本文件各段）：
  //     ① 局面造在**内存替身**上（摘 WA.world 的写口、替换 registry.ensurePerson），
  //        并整份快照/还原 people / world / bonds / evolution —— 不给后面的段留下
  //        一个残废或半播的世界；
  //     ② 每个局面都靠**产品真 API** 跑出来（P.plan / P.seed），不直接构造返回体。
  {
    const P = WA.populate;
    if (P && typeof P.plan === 'function' && typeof P.seed === 'function') {
      const __keepPop = (typeof P.getSettings === 'function') ? P.getSettings() : null;
      const __snap = function () {
        const s = WA.store.get() || {};
        return {
          people: JSON.parse(JSON.stringify(s.people || {})),
          world: JSON.parse(JSON.stringify(s.world || {})),
          bonds: JSON.parse(JSON.stringify(s.bonds || {})),
          evolution: JSON.parse(JSON.stringify(s.evolution || {}))
        };
      };
      const __rest = function (b) {
        WA.store.transact(function (d) {
          d.people = b.people;
          d.world = b.world;
          d.bonds = b.bonds;
          d.evolution = b.evolution;
        }, 'witness:populate-restore');
      };
      // ① 写口缺席：半套写面播出来的世界没法回滚，故整口拒收并点名缺谁
      want('writes-absent',
        'EXV7-9：写口缺席（摘掉 world.addRoad）⇒ writes-absent 且 missing 点名 addRoad（拒绝在半套写面上播种）');
      trip('writes-absent', function () {
        const keep = WA.world;
        const out = [];
        try {
          WA.world = Object.assign({}, keep, { addRoad: undefined });
          const r1 = P.plan({});
          out.push(r1.reason);
          out.push((r1.missing || []).join(','));
        } finally { WA.world = keep; }
        return out;
      });
      // ② 容器满：地点 24 格全占、且地区根还得再占一格 ⇒ 连根都放不下，如实拒收
      want('no-room',
        'EXV7-9：地点容器满（24 格全占、地区根还要一格）⇒ no-room 且 site 点名满了的容器（不是「参数错了」）');
      trip('no-room', function () {
        const out = [];
        const b = __snap();
        try {
          WA.store.transact(function (d) {
            d.world = d.world || {};
            d.world.places = [];
            for (let i = 0; i < 24; i++) d.world.places.push({ id: 'pl_w9_' + i, name: '证地九' + i, kind: 'public' });
          }, 'witness:no-room-fill');
          const r2 = P.plan({ region: '证镇二九三' });
          out.push(r2.reason);
          out.push(Array.isArray(r2.site) ? r2.site.join(',') : String(r2.site));
        } finally { __rest(b); }
        return out;
      });
      // ③ 核心人没落成：建档口把本批人全拒了 ⇒ 势力不许借「不在册的人」立起来
      want('no-core-person',
        'EXV7-9：建档口把本批人全拒 ⇒ 势力行记 no-core-person（不许拿一个不在册的人当 core_person）');
      trip('no-core-person', function () {
        const keep = WA.registry.ensurePerson;
        const out = [];
        const b = __snap();
        try {
          WA.registry.ensurePerson = function () { return { ok: false, reason: 'witness-person-refused' }; };
          const r3 = P.seed({ people: 2, places: 1, roads: 0, factions: 1, bondDensity: 0, goalsPerPerson: 0 });
          (r3.rows || []).forEach(function (x) { if (x && x.reason) out.push(x.reason); });
        } finally { WA.registry.ensurePerson = keep; __rest(b); }
        return out;
      });
      // ④ 写口自己抛错：壳子必须吞住（不许中断整批），但逐笔如实记 write-threw
      want('write-threw',
        'EXV7-9：写口抛错由 safe() 吞住并逐笔记 write-threw（整批不中断，也不吞成「播种成功」）');
      trip('write-threw', function () {
        const keep = WA.world;
        const out = [];
        const b = __snap();
        try {
          WA.world = Object.assign({}, keep, {
            addPlace: function () { throw new Error('witness:write-threw'); }
          });
          const r4 = P.seed({ people: 1, places: 1, roads: 0, factions: 0, bondDensity: 0, goalsPerPerson: 0 });
          (r4.rows || []).forEach(function (x) { if (x && x.reason) out.push(x.reason); });
        } finally { WA.world = keep; __rest(b); }
        return out;
      });
      // 收卷：设置面还原成见证前的样子（同本文件各段契约）。
      if (typeof P.reset === 'function') P.reset();
      if (__keepPop && typeof P.setSettings === 'function') P.setSettings({ enabled: true });
    }
  }
  // ── v2.382.0（历史欠账消红）：容量类配置接入生产消费点后新长出的 7 个码 —— 必须带可执行见证 ──
  //   来路如实登记：它们的**产生**不是本版新增功能，而是本版修「设置声明了却无生产消费点」
  //   这一族死键时，把 12 个引擎里早已声明的容量上限（max* 常驻在 DEF 里、此前没有任何读取方）
  //   真正接进了注册入口。也就是说：这些码以前不存在，因为那条路根本不存在。
  //   为什么不能进 base（存量未分类）：它们是**容量闸**，是玩家在长局里最可能撞上的一句话
  //   （「这一格满了」）。登记成「存量未分类」等于让门禁替我们说「没人会跑到」。
  //   为什么不能进死表：它们一个个都跑得出来（下面逐条真跑，不构造返回体）。
  //   口径：这批码全是「容器满 ⇒ 拒收新建、但同 id 的存量仍可更新」的形状 ——
  //     见证必须同时证明「第二次新建被拒」与「同 id 再写不被拒」，否则测到的只是「恒拒」。
  {
    // 设置面收卷：所有动过 max* 的引擎一律还原成见证前的现场值（同本文件各段契约）。
    const __capSettled = [];
    // 返回**归一化之后**的真实上限（不是我们请求的那个数）：五个容量键声明了 bounds，
    //   写 1 会被夹到下限 4。见证必须按真实上限填满，否则「超限那一次」根本不会发生。
    const capModule = function (mod, patch) {
      if (!WA.settingsBus || typeof WA.settingsBus.registry !== 'function') return 0;
      const reg = WA.settingsBus.registry().filter(function (r) { return r && r.module === mod; })[0];
      if (!reg) return 0;
      __capSettled.push({ reg: reg, keep: (typeof WA.settingsBus.read === 'function') ? WA.settingsBus.read(reg) : null });
      const next = Object.assign({}, reg.def, { enabled: true }, patch);
      WA.settingsBus.saveOrThrow(reg, next);
      // 夹取发生在 normalize() 里，read() 只还原始值 —— 必须取归一化后的上限。
      const eff = (typeof WA.settingsBus.normalize === 'function')
        ? WA.settingsBus.normalize(reg, next)
        : (WA.settingsBus.read(reg) || {});
      const k = Object.keys(patch || {})[0];
      const v = k ? Number(eff[k]) : NaN;
      return (isFinite(v) && v > 0) ? Math.floor(v) : 0;
    };
    const capFill = function (lim, make) { for (let i = 0; i < lim; i++) make(i); };
    const capRestore = function () {
      __capSettled.forEach(function (x) {
        try { WA.settingsBus.saveOrThrow(x.reg, x.keep || x.reg.def); } catch (e) {}
      });
      __capSettled.length = 0;
    };
    // 世界面收卷：容量见证会往容器里塞占位行，整份快照/还原不给后面留残局。
    const __capKeys = ['bloodlines', 'dungeons', 'ecosystemCascade', 'engineeringWorkshop',
      'prisonSystem', 'regiments', 'theologySects', 'courtIntrigue', 'stealthTactics',
      'sanctuaries', 'sanctuaryOccupants', 'epidemicOutbreaks', 'maritimeVessels', 'surgicalPatients'];
    const capSnap = function () {
      const s = WA.store.get() || {};
      const o = {};
      __capKeys.forEach(function (k) { o[k] = (s[k] === undefined) ? undefined : JSON.parse(JSON.stringify(s[k])); });
      return o;
    };
    const capRestoreWorld = function (b) {
      WA.store.transact(function (d) {
        __capKeys.forEach(function (k) {
          if (b[k] === undefined) { try { delete d[k]; } catch (e) {} } else { d[k] = b[k]; }
        });
      }, 'witness:capacity-restore');
    };
    const snap0 = capSnap();
    try {
      // ① capacity-reached：七个引擎共用这一个码，逐个真跑（一处跑不出就是那条路没接上）
      want('capacity-reached',
        '容量闸：已登记容量上限被读进注册入口 ⇒ 超限新建被拒并报 capacity-reached，'
        + '而同 id 的存量仍可更新（不是「恒拒」）');
      const CAP_ENGINES = [
        { ns: 'bloodlineHeritage', mod: 'bloodlineHeritage', cap: 'maxLineages', key: 'bloodlines', call: function (id) { return WA.bloodlineHeritage.registerClan(id, {}); } },
        { ns: 'dungeonHazardMesh', mod: 'dungeonHazardMesh', cap: 'maxDungeons', key: 'dungeons', call: function (id) { return WA.dungeonHazardMesh.generateDungeon(id, {}); } },
        { ns: 'ecosystemCascade', mod: 'ecosystemCascade', cap: 'maxRegions', key: 'ecosystemCascade', call: function (id) { return WA.ecosystemCascade.registerEcoRegion(id, {}); } },
        { ns: 'engineeringBlueprint', mod: 'engineeringBlueprint', cap: 'maxWorkshops', key: 'engineeringWorkshop', call: function (id) { return WA.engineeringBlueprint.registerWorkshop(id, {}); } },
        { ns: 'incarcerationJailbreak', mod: 'incarcerationJailbreak', cap: 'maxPrisoners', key: 'prisonSystem', call: function (id) { return WA.incarcerationJailbreak.admitPrisoner(id, {}); } },
        { ns: 'regimentTactics', mod: 'regimentTactics', cap: 'maxRegiments', key: 'regiments', call: function (id) { return WA.regimentTactics.registerRegiment(id, { headcount: 100 }); } },
        { ns: 'theologyCult', mod: 'theologyCult', cap: 'maxSects', key: 'theologySects', call: function (id) { return WA.theologyCult.registerSect(id, {}); } }
      ];
      const capSeen = [];
      CAP_ENGINES.forEach(function (e) {
        const b = capSnap();
        try {
          if (!WA[e.ns]) return;
          // 这五个引擎没有 setSettings（常开读 settingsBus）；要求它存在会把整条见证静默跳过。
          if (typeof WA[e.ns].setSettings === 'function') WA[e.ns].setSettings({ enabled: true });
          if (!capModule(e.mod, (function () { const p = {}; p[e.cap] = 1; return p; })())) return;
          const r1 = e.call('cap-first');
          const r2 = e.call('cap-second');
          const r3 = e.call('cap-first');
          if (r1 && r1.ok === true && r2 && r2.reason === 'capacity-reached' && r3 && r3.ok === true) {
            capSeen.push(e.ns);
          }
        } finally { capRestoreWorld(b); }
      });
      if (capSeen.length) { seen['capacity-reached'] = true; }
      // 七个入口一个都不能少：只跑出一个就记 seen 会让「其余六条根本没接上」隐身。
      //   不全 ⇒ 撤掉 seen（于是该码既无见证、又不在死表、也不在基线 ⇒ 门禁按「未分类」红灯点名），
      //   不额外造一个诊断码把红灯解释掉。
      if (capSeen.length !== CAP_ENGINES.length) { delete seen['capacity-reached']; }

      // ② court-capacity：朝堂数量闸（与 ① 同形，单列因为它是独立码）
      want('court-capacity',
        '朝堂数量闸：maxCourts 被读进 registerCourt ⇒ 超限报 court-capacity，同 id 可更新');
      {
        const b = capSnap();
        try {
          if (WA.courtIntrigue) {
            if (typeof WA.courtIntrigue.setSettings === 'function') WA.courtIntrigue.setSettings({ enabled: true });
            capModule('courtIntrigue', { maxCourts: 1 });
            const r1 = WA.courtIntrigue.registerCourt('wit-court-a');
            const r2 = WA.courtIntrigue.registerCourt('wit-court-b');
            const r3 = WA.courtIntrigue.registerCourt('wit-court-a');
            trip('court-capacity', function () { return [r2 && r2.reason]; });
            if (!(r1 && r1.ok === true && r3 && r3.ok === true)) { delete seen['court-capacity']; }
          }
        } finally { capRestoreWorld(b); }
      }

      // ③ sanctuary-capacity：庇护所数量闸（批量与单发两条路共用同一个码）
      want('sanctuary-capacity',
        '庇护所数量闸：maxSanctuaries 读进 scramble ⇒ 批量与单发两条路的超限都报 sanctuary-capacity');
      {
        const b = capSnap();
        try {
          if (WA.sanctuaryScramble) {
            if (typeof WA.sanctuaryScramble.setSettings === 'function') WA.sanctuaryScramble.setSettings({ enabled: true });
            capModule('sanctuaryScramble', { maxSanctuaries: 1 });
            WA.store.transact(function (d) { d.sanctuaries = {}; d.sanctuaryOccupants = {}; }, 'witness:sanctuary-clean');
            const r1 = WA.sanctuaryScramble.scramble({ sanctuaryId: 'wit-sanc-a', applicants: [{ actorId: 'a' }] });
            const r2 = WA.sanctuaryScramble.scramble({ sanctuaryId: 'wit-sanc-b', applicants: [{ actorId: 'b' }] });
            trip('sanctuary-capacity', function () { return [r2 && r2.reason]; });
            if (!(r1 && r1.ok === true)) { delete seen['sanctuary-capacity']; }
          }
        } finally { capRestoreWorld(b); }
      }

      // ④ patient-capacity：病人/伤员数量闸（毒理科与外科共用一个码，两处都要跑到）
      want('patient-capacity',
        '病人数量闸：maxPatients 读进外科收治与毒理建病历两条路 ⇒ 超限报 patient-capacity，同 id 可更新');
      {
        const b = capSnap();
        const hit = [];
        try {
          if (WA.surgicalTriage) {
            if (typeof WA.surgicalTriage.setSettings === 'function') WA.surgicalTriage.setSettings({ enabled: true });
            const lim = capModule('surgicalTriage', { maxPatients: 1 });
            WA.store.transact(function (d) { d.surgicalPatients = {}; }, 'witness:surgical-clean');
            let okAll = lim > 0;
            capFill(lim, function (i) { const r = WA.surgicalTriage.admitPatient('wit-p-' + i, {}); if (!(r && r.ok === true)) okAll = false; });
            const over = WA.surgicalTriage.admitPatient('wit-p-over', {});
            const again = WA.surgicalTriage.admitPatient('wit-p-0', {});
            if (okAll && over && over.reason === 'patient-capacity' && again && again.ok === true) hit.push('surgicalTriage');
          }
          if (WA.alchemyToxicology) {
            if (typeof WA.alchemyToxicology.setSettings === 'function') WA.alchemyToxicology.setSettings({ enabled: true });
            const lim = capModule('alchemyToxicology', { maxPatients: 1 });
            WA.store.transact(function (d) { d.toxicologyLedger = { cases: {}, recipes: [] }; }, 'witness:toxic-clean');
            let okAll = lim > 0;
            capFill(lim, function (i) { const r = WA.alchemyToxicology.brewOrTestToxin({ action: 'counterToxin', patientId: 'wit-t-' + i, severity: 60 }); if (!(r && r.ok === true)) okAll = false; });
            const over = WA.alchemyToxicology.brewOrTestToxin({ action: 'counterToxin', patientId: 'wit-t-over', severity: 60 });
            if (okAll && over && over.refusal === 'patient-capacity') hit.push('alchemyToxicology');
          }
        } finally { capRestoreWorld(b); }
        if (hit.length === 2) { seen['patient-capacity'] = true; } else { delete seen['patient-capacity']; }
      }

      // ⑤ settlement-capacity：疫区数量闸
      want('settlement-capacity',
        '疫区数量闸：maxSettlements 读进 propagateDisease ⇒ 超限报 settlement-capacity，同地可推进');
      {
        const b = capSnap();
        try {
          if (WA.epidemicContagion) {
            if (typeof WA.epidemicContagion.setSettings === 'function') WA.epidemicContagion.setSettings({ enabled: true });
            const lim = capModule('epidemicContagion', { maxSettlements: 1 });
            WA.store.transact(function (d) { d.epidemicOutbreaks = {}; }, 'witness:epidemic-clean');
            let okAll = lim > 0;
            capFill(lim, function (i) { const r = WA.epidemicContagion.propagateDisease('wit-town-' + i, { initialInfectious: 5, totalPopulation: 200 }); if (!(r && r.ok === true)) okAll = false; });
            const over = WA.epidemicContagion.propagateDisease('wit-town-over', { initialInfectious: 5, totalPopulation: 200 });
            const again = WA.epidemicContagion.propagateDisease('wit-town-0', { initialInfectious: 5, totalPopulation: 200 });
            trip('settlement-capacity', function () { return [over && over.reason]; });
            if (!(okAll && again && again.ok === true)) { delete seen['settlement-capacity']; }
          }
        } finally { capRestoreWorld(b); }
      }

      // ⑥ vessel-capacity-or-store-unavailable：船舶数量闸（引擎把「满」与「无 store」并进一个码，
      //   如实登记这个形态 —— 见证只证明「满」这一半跑得出来）
      want('vessel-capacity-or-store-unavailable',
        '船舶数量闸：maxVessels 读进 registerVessel ⇒ 超限报 vessel-capacity-or-store-unavailable，同 id 可更新');
      {
        const b = capSnap();
        try {
          if (WA.maritimeNavigation) {
            if (typeof WA.maritimeNavigation.setSettings === 'function') WA.maritimeNavigation.setSettings({ enabled: true });
            const lim = capModule('maritimeNavigation', { maxVessels: 1 });
            WA.store.transact(function (d) { d.maritimeVessels = []; }, 'witness:vessel-clean');
            let okAll = lim > 0;
            capFill(lim, function (i) { const r = WA.maritimeNavigation.registerVessel({ vesselId: 'wit-v-' + i }); if (!(r && r.ok === true)) okAll = false; });
            const over = WA.maritimeNavigation.registerVessel({ vesselId: 'wit-v-over' });
            const again = WA.maritimeNavigation.registerVessel({ vesselId: 'wit-v-0' });
            trip('vessel-capacity-or-store-unavailable', function () { return [over && over.reason]; });
            if (!(okAll && again && again.ok === true)) { delete seen['vessel-capacity-or-store-unavailable']; }
          }
        } finally { capRestoreWorld(b); }
      }

      // ⑦ guard-capacity-or-store-unavailable：守卫数量闸（同上，两义并码如实登记）
      want('guard-capacity-or-store-unavailable',
        '守卫数量闸：maxGuards 读进 registerGuard ⇒ 超限报 guard-capacity-or-store-unavailable，同 id 可更新');
      {
        const b = capSnap();
        try {
          if (WA.stealthInfiltration) {
            if (typeof WA.stealthInfiltration.setSettings === 'function') WA.stealthInfiltration.setSettings({ enabled: true });
            const lim = capModule('stealthInfiltration', { maxGuards: 1 });
            WA.store.transact(function (d) { d.stealthTactics = { guards: [], infiltrators: {}, logs: [] }; }, 'witness:guard-clean');
            let okAll = lim > 0;
            capFill(lim, function (i) { const r = WA.stealthInfiltration.registerGuard({ guardId: 'wit-g-' + i }); if (!(r && r.ok === true)) okAll = false; });
            const over = WA.stealthInfiltration.registerGuard({ guardId: 'wit-g-over' });
            const again = WA.stealthInfiltration.registerGuard({ guardId: 'wit-g-0' });
            trip('guard-capacity-or-store-unavailable', function () { return [over && over.reason]; });
            if (!(okAll && again && again.ok === true)) { delete seen['guard-capacity-or-store-unavailable']; }
          }
        } finally { capRestoreWorld(b); }
      }
    } finally {
      capRestore();
      capRestoreWorld(snap0);
    }
  }

  // ── v2.400.0（V22 OPV22-2 + 验收纪律 3）：action-desk 新增 21 条路由的 20 条缺席码 ──
  //   为什么这 20 条必须在这里有**可执行**见证，而不是列进死表：
  //     它们不是「结构不可达」的守卫。触发路径就是玩家真的下了一条对应行动，
  //     而 owner 引擎因为扩展目录被部分同步 / 清单漏项而**没装上** —— 这是会发生的局面，
  //     且发生时调用方必须拿到「谁缺席」而不是一个 TypeError。
  //   见证手法：每条路由的缺席分支都写成 `if (WA.<ns> && typeof ...) return ...;`
  //     后面紧跟 `return { ok:false, reason:'<ns>-unavailable' }`。
  //     故把 WA.<ns> 临时摘掉、再真调那条路由，就能把码跑出来 —— 这是**真 API 调用**，
  //     不是读源码字符串。摘除与还原都在 finally 里，跑完必须逐字复原。
  //   为什么用 `actionDesk.plan('<key>', ...)` 而不是直接调 owner：
  //     被测的就是「路由在 owner 缺席时是否如实归因」这一层。直接调 owner 会绕过它，
  //     那样见证的是引擎而不是路由 —— 而本批新增的判据恰恰在路由上。
  //   `WA.actionDesk.plan` 需要 enabled；plan 的早退会返回 disabled 而不是本码，
  //     故先确认 settings().enabled（默认开启），并在取不到 plan 时如实跳过（不伪造 seen）。
  {
    const AD = WA.actionDesk;
    if (AD && typeof AD.plan === 'function') {
      const ABSENT = [
        ['vitals', 'vitals-unavailable', 'vitals.register'],
        ['affect', 'affect-unavailable', 'affect.setChannel'],
        ['elsewhere', 'elsewhere-unavailable', 'elsewhere.open'],
        ['foreshadow', 'foreshadow-unavailable', 'foreshadow.track'],
        ['horizon', 'horizon-unavailable', 'horizon.rollLane'],
        ['oneShotMod', 'oneShotMod-unavailable', 'oneShot.dose'],
        ['humanRealism', 'humanRealism-unavailable', 'human.setNeeds'],
        ['aftermathImpact', 'aftermathImpact-unavailable', 'aftermath.triggerIncident'],
        ['beatLedger', 'beatLedger-unavailable', 'beatLedger.plan'],
        ['coordinate', 'coordinate-unavailable', 'coordinate.anchorAdd'],
        ['dream', 'dream-unavailable', 'dream.weave'],
        ['gauge', 'gauge-unavailable', 'gauge.create'],
        ['ledger', 'ledger-unavailable', 'ledger.saveCheckpoint'],
        ['beatReport', 'beatReport-unavailable', 'beat.report'],
        ['bonds', 'bonds-unavailable', 'bonds.setBond'],
        ['digest', 'digest-unavailable', 'digest.generate'],
        ['pathEcho', 'pathEcho-unavailable', 'pathEcho.record'],
        ['personaAnchor', 'personaAnchor-unavailable', 'persona.registerAnchor'],
        ['rehearsal', 'rehearsal-unavailable', 'rehearsal.preview'],
        ['survival', 'survival-unavailable', 'survival.set'],
        ['weather', 'weather-unavailable', 'weather.setWeather'],
      ];
      // 全量路由键都必须在表里（缺一条就说明 ROUTES 表已漂移，本见证面会静默漏测）
      const known = {};
      (AD.ROUTES || []).forEach(function (k) { known[k] = true; });
      const keepAD = AD.getSettings();
      try {
      AD.setSettings({ enabled: true });
      ABSENT.forEach(function (row) {
        const ns = row[0], code = row[1], key = row[2];
        if (!known[key]) return;   // 路由被删了 ⇒ 不硬造见证（缺路由本身由 desk-coverage 管）
        want(code, 'action-desk 路由「' + key + '」在 owner ' + ns + ' 缺席时如实归因 ' + code);
        const keep = WA[ns];
        try {
          WA[ns] = undefined;
          trip(code, function () {
            const r = AD.plan(key + ':witness-absent', { name: 'witness', who: 'witness', person: 'witness' });
            return [r && r.reason];
          });
        } finally {
          WA[ns] = keep;   // 无条件还原（不拿「跑通了」当还原的理由）
        }
      });
      } finally { AD.setSettings(keepAD); }
    }
  }

  // ── v2.400.0（V22 第 4 批 EXV22-4）：engines/mortuary-rites.js 的拒收码见证 ──
  //   为什么需要这一段：EXV22-4「丧葬仪式 / 服丧禁令」是本批新增引擎，它有一条
  //   **真拒收码** `mourning-prohibited`（服丧期内婚娶/宴饮/出仕会被禁，且可告发）。
  //   这条码不是「做不到」，是「做了要被告发」—— 所以它是 ok:false + reason，
  //   与「成功结果码」不同（后者本批统一改用 outcome 字段，见各引擎注释）。
  //   见证方式：**真调用**（不读源码字符串、不直调内部函数），走公开 API：
  //     ① 打开开关（默认关闭时先返回 disabled，取不到本码）；
  //     ② 真办一场斩衰（27 月 = 810 日）；
  //     ③ 在服丧期内请求婚娶 ⇒ 必须拿到 mourning-prohibited；
  //     ④ 顺带反证「期外放行」与「非禁令动作放行」两条**不是**拒收（它们是 ok:true），
  //        避免把成功路径也塞进 reason（那正是本批初版踩过的坑：15 条成功码被
  //        reject-code-gate 判成未分类拒收码）。
  if (WA.mortuaryRites && typeof WA.mortuaryRites.holdFuneral === 'function') {
    want('mourning-prohibited',
      'mortuary-rites：服丧期内婚娶被禁且可告发（EXV22-4；违禁≠做不到，是可告发的社会后果）');
    const MR = WA.mortuaryRites;
    const keepCfg = MR.getSettings ? MR.getSettings() : null;
    try {
      if (MR.setSettings) MR.setSettings({ enabled: true });
      const held = MR.holdFuneral({ mournerId: 'witness_mourning', kin: 'zhan-cui', at: 0, deceased: '父' });
      if (held && held.ok && held.until) {
        //   期内婚娶：必须真返回 mourning-prohibited（trip 读的是 reason 字段）
        trip('mourning-prohibited', function () {
          const r = MR.checkProhibition({ mournerId: 'witness_mourning', action: 'marry', at: 1 });
          return [r && r.reason];
        });
        //   反证：期外放行与非法定动作**不得**返回该码（它们是 ok:true + outcome）。
        //   这两条不进 expect（它们不是拒收码），只作为「见证没跑偏」的自检：
        //   若哪天有人把放行也写成 reason:'mourning-prohibited'，下面两条 trip 会失败，
        //   而失败信息会指出「放行被写成了拒收」——这正是要防的方向。
        const over = MR.checkProhibition({ mournerId: 'witness_mourning', action: 'marry', at: held.until + 1 });
        const other = MR.checkProhibition({ mournerId: 'witness_mourning', action: 'trade', at: 1 });
        if (over && over.reason === 'mourning-prohibited') {
          throw new Error('见证自检失败：期外放行被写成了拒收码 mourning-prohibited（应为 ok:true + outcome）');
        }
        if (other && other.reason === 'mourning-prohibited') {
          throw new Error('见证自检失败：非禁令动作被写成了拒收码 mourning-prohibited（应为 ok:true + outcome）');
        }
      }
    } finally {
      //   无条件还原设置（不拿「跑通了」当还原的理由 —— 与本文件既有 finally 同规）
      if (keepCfg && MR.setSettings) {
        try { MR.setSettings({ enabled: !!keepCfg.enabled }); } catch (e) {}
      }
    }
  }

  // v2.407.0：新拒收码全部走公开 API；设置、依赖和书签在 finally 中还原。
  {
    const B = WA.branchContinuity, A = WA.summarizerAdapter, M = WA.readingBookmark, F = WA.factContinuity;
    const saved = {};
    [B, A, M, F].forEach(function (mod, i) { if (mod) saved[i] = mod.getSettings(); });
    const store = WA.store, get = store.get, transact = store.transact, relay = WA.memoryRelay;
    const marks = JSON.parse(JSON.stringify((get().reading || {}).marks || []));
    const doc = { v: 1, source: 'witness', entries: [{ content: '见证摘要', from: 'witness', range: '0-1' }] };
    try {
      [B, A, M, F].forEach(function (mod) { if (mod) mod.setSettings({ enabled: true }); });
      want('bad-op', '分支证据：非对象操作拒收');
      trip('bad-op', function () { return B.evidence(null).reason; });
      want('unknown-action', '分支证据：不认识的操作拒收');
      trip('unknown-action', function () { return B.evidence({ action: 'INVALID' }).reason; });
      want('evidence-missing', '分支证据：SET 缺证据拒收');
      trip('evidence-missing', function () { return B.evidence({ action: 'SET' }).reason; });
      want('bad-evidence-kind', '分支证据：证据种类非法拒收');
      trip('bad-evidence-kind', function () { return B.evidence({ action: 'SET', evidence: { kind: 'invalid', source: 'floor:1' } }).reason; });
      want('evidence-no-source', '分支证据：缺出处拒收');
      trip('evidence-no-source', function () { return B.evidence({ action: 'SET', evidence: { kind: 'explicit' } }).reason; });
      want('lower-priority-overrides-canonical', '分支证据：低优先级证据不得覆盖已确立事实');
      trip('lower-priority-overrides-canonical', function () { return B.evidence({ action: 'SET', evidence: { kind: 'context', source: 'floor:1' }, canonical: { kind: 'canon' } }).reason; });
      want('missing-signature', '分支恢复：缺楼层签名拒收');
      trip('missing-signature', function () { return B.restore({}, '').reason; });
      want('no-established-state', '分支恢复：无既有状态时拒绝猜测');
      trip('no-established-state', function () { return B.restore({}, 'm1_s0').reason; });
      want('whole-reject', '分支原子判据：任一校验失败整体拒绝');
      trip('whole-reject', function () { const x = B.evaluate({}); return x.ok === false && x.verdict === 'reject' ? x.reason : ''; });
      want('missing-anchor', '书签：缺锚点拒收');
      trip('missing-anchor', function () { return M.mark(null).reason; });
      want('rewind-denied', '书签：同族回退不得静默覆盖');
      trip('rewind-denied', function () {
        store.transact(function (d) { d.reading = { marks: [] }; });
        M.mark({ idx: 5, swipe: 0 });
        return M.mark({ idx: 3, swipe: 0 }).reason;
      });
      want('transact-no-output', '书签：事务未执行回调时如实拒收');
      trip('transact-no-output', function () {
        try { store.transact = function () {}; return M.mark({ idx: 6, swipe: 0 }).reason; }
        finally { store.transact = transact; }
      });
      want('bad-doc', '摘要适配：文档不是对象拒收');
      trip('bad-doc', function () { return A.importDigest(null).reason; });
      want('bad-version', '摘要适配：不支持的格式版本拒收');
      trip('bad-version', function () { return A.importDigest({ v: 99 }).reason; });
      want('empty-source', '摘要适配：空条目拒收');
      trip('empty-source', function () { return A.importDigest({ v: 1, entries: [] }).reason; });
      want('missing-provenance', '摘要适配：条目缺来源或区间拒收');
      trip('missing-provenance', function () { return A.importDigest({ v: 1, entries: [{ content: 'x' }] }).reason; });
      want('store-absent', '摘要适配：存档读口缺席拒收');
      trip('store-absent', function () {
        try { store.get = function () { throw new Error('witness-store'); }; return A.exportDigest().reason; }
        finally { store.get = get; }
      });
      want('store-unreadable', '事实诊断：存档不可读不冒充空世界');
      trip('store-unreadable', function () {
        try { store.get = function () { throw new Error('witness-store'); }; return F.diagnose().reason; }
        finally { store.get = get; }
      });
      want('relay-absent', '摘要适配：relay 缺席拒收');
      trip('relay-absent', function () { WA.memoryRelay = null; return A.importDigest(doc).reason; });
      want('relay-threw', '摘要适配：compose 抛错如实归因');
      trip('relay-threw', function () { WA.memoryRelay = { compose: function () { throw new Error('witness-compose'); } }; return A.importDigest(doc).reason; });
      want('attach-threw', '摘要适配：attach 抛错如实归因');
      trip('attach-threw', function () { WA.memoryRelay = { compose: function () { return { ok: true, id: 'witness' }; }, attach: function () { throw new Error('witness-attach'); } }; return A.importDigest(doc).reason; });
    } finally {
      WA.memoryRelay = relay; store.get = get; store.transact = transact;
      store.transact(function (d) { d.reading = { marks: marks }; });
      [B, A, M, F].forEach(function (mod, i) { if (mod && saved[i]) mod.setSettings(saved[i]); });
    }
  }
  // ── v2.407.0（存量补证）：两条**本批之前就在、却一直没有见证**的码 ──────────
  //   为什么放到本批处理：它们让 reject-code-gate 的「未分类」红灯自 v2.406.0 起一直亮着。
  //   两条都不是本批新增码，所以**不进** reject-code-ledger 的 base（那份是「存量未分类」的账，
  //   记进去等于承认「知道但没查」）—— 正确处置是补上真见证，把账真正平掉。
  //   ① manual-mode（engines/backstage.js）：requestSimulate 在「手动模式 + 自动触发」时如实早退。
  //      同一个坑的另一半在源码侧：原先它经 __simSkip('manual-mode') 中转，码名是**参数**
  //      不是内联字面量，于是门禁与恢复映射的现场复算都看不见它 —— 已改为内联字面量
  //      （见 engines/backstage.js 该处注释），本段见证的是改后行为。
  //   ② earliest-unlocked（engines/chat-recycle.js）：plan() 给每个待清项标的「为什么先清它」。
  //      它属**判不出面**（那一行对象不带 ok），但「判不出」不等于「不用验」：
  //      本段证明它真的挂在那份清单上，而不是源码里一个没人产出过的字面量。
  {
    // A fresh engine owns the queue; only the inference result and host are fakes.
    const vm = require('vm');
    const box = vm.createContext({ AbortController }, { microtaskMode: 'afterEvaluate' });
    // v2.670.0（R390）：假 store 也照真 store 的口径补上 persistedState——产品侧结算分支
    //   已改走它（只有 persisted:false 算 failed），假宿主不补这个成员就会在判据之前抛错。
    const host = { backstageProtocols: WA.backstageProtocols, workflow: { register() {} },
      clock: { now() { return 1; } }, emit() {}, log() {},
      store: { chatId: () => 'queue-test', epoch: () => 1,
        persistedState: tx => (tx && tx.persisted === false ? 'failed' : 'pending') },
      mainWin: { SillyTavern: { getContext: () => ({ chat: [{ mes: 'test' }] }) } } };
    box.window = { WorldAxis: host };
    const engine = require('path').join(__dirname, '..', 'engines', 'backstage.js');
    vm.runInContext(require('fs').readFileSync(engine, 'utf8'), box, { filename: engine });
    const bk = host.backstage;
    let calls = 0;
    bk._runInference = () => { calls++; return null; };
    const running = bk.forceSimulate();
    const old = bk.forceSimulate(), latest = bk.forceSimulate();
    want('superseded', '只有被后续请求替换的手动排队项收到该回执');
    if (old.queued && latest.queued && old.completion !== latest.completion && readBack(old.completion).got?.ok === false) {
      tripAsync('superseded', () => old.completion);
    }
    vm.runInContext('void 0', box);
    const finished = [running, latest.completion].map(p => readBack(p));
    if (calls !== 2 || bk.isRunning() || bk.pending() || finished.some(o => !o.done || o.got?.reason !== 'no-result')) {
      throw new Error('排队见证失败：运行项和最新排队项应各执行一次并收到自己的结算结果');
    }
    // 模拟存储保留了失败稿。第二次触发必须拿到同一任务的拒收回执，而非再次推理。
    const draft = {};
    host.store.get = () => draft;
    host.store.transact = apply => {
      apply(draft);
      return { ok: true, persisted: false, state: draft, retrySave: () => false };
    };
    bk.applyResult = () => {};
    bk._runInference = () => { calls++; return {}; };
    const failedSave = bk.forceSimulate();
    vm.runInContext('void 0', box);
    const ticket = readBack(failedSave).got?.retryId;
    const blocked = bk.forceSimulate();
    vm.runInContext('void 0', box);
    want('store-save-failed', '推演已有待补存稿，同楼重复触发不重推');
    if (ticket && readBack(blocked).got?.retryId === ticket && calls === 3) {
      tripAsync('store-save-failed', () => blocked);
    }
    const BK = WA.backstage, CR = WA.chatRecycle;
    const keepB = BK ? BK.getSettings() : null;
    const keepC = CR ? CR.getSettings() : null;
    try {
      if (BK) {
        want('manual-mode', '推演调度：手动模式下自动触发如实早退（不是失败，是没让它跑）');
        BK.setSettings({ autoSimulate: true, simulationMode: 'manual' });
        trip('manual-mode', function () {
          const r = BK.requestSimulate('after-reply');
          return r && r.reason;
        });
        //  反证：切回自动后同一次调用**不得**再报 manual-mode（否则测到的只是「恒报」）。
        BK.setSettings({ simulationMode: 'balanced' });
        const auto = BK.requestSimulate('after-reply');
        if (auto && auto.reason === 'manual-mode') {
          throw new Error('见证自检失败：自动模式下仍报 manual-mode（该码变成恒报，见证无意义）');
        }
      }
      if (CR) {
        want('earliest-unlocked', '回收站：待清清单里每项都标「最早移入且未锁定」这一顺序依据');
        CR.reset();
        CR.setSettings({ enabled: true, limit: 1, purgeLocked: false });
        CR.hide({ file: 'witness-recycle-a', title: 'A', at: 1 });
        CR.hide({ file: 'witness-recycle-b', title: 'B', at: 2 });
        trip('earliest-unlocked', function () {
          const pl = CR.plan();
          return pl.victims.map(function (v) { return v.reason; });
        });
        //  反证：未超限时清单为空 —— 该码只在**真超限**时出现，不是每次 plan 都挂一条。
        CR.restore('witness-recycle-b');
        const pl2 = CR.plan();
        if (pl2 && pl2.victims && pl2.victims.length) {
          throw new Error('见证自检失败：未超限时 victims 仍非空（earliest-unlocked 会变成恒报）');
        }
      }
    } finally {
      //   无条件还原（不拿「跑通了」当还原的理由）
      if (CR) { try { CR.reset(); if (keepC) CR.setSettings({ enabled: !!keepC.enabled, limit: keepC.limit, purgeLocked: !!keepC.purgeLocked }); } catch (e) {} }
      if (BK && keepB) { try { BK.setSettings({ autoSimulate: !!keepB.autoSimulate, simulationMode: keepB.simulationMode }); } catch (e) {} }
    }
  }
  // ── v2.409.0（跨参照物缝合批）：engines/elapsed-evidence.js 的准入拒收码 ──────────
  //   为什么它必须进来：autoMinutes 是「模型声称的时长能不能采信」唯一的硬闸，
  //   它拒收的路里最容易静默失效的正是「模型压根没给证据原文」——
  //   若哪天被改成「反正给个默认值」，这个码会在没有任何红灯的情况下消失。
  //   走**公开 API**（autoMinutes），不碰内部函数：门禁要的是「产品面真能吐出这个码」。
  //   （同批的 not-in-text 不进见证：它在产品面上被包装成 evidence-not-in-text 后才出现，
  //    见 tests/reject-v2780.js 的 DEAD 表该条 —— 直接测它测到的是恒不变的空串。）
  {
    const EE = WA.elapsedEvidence;
    const keepE = EE ? EE.settings() : null;
    try {
      if (EE) {
        // 前置：把门槛降到最低，排除 low-confidence 抢先把这次调用拦掉（否则测到的不是本条）。
        EE.saveSettings({ minConfidence: 0, maxMinutes: 100000 });
        const SRC = '他说：「三十分钟后回来」。';
        want('no-evidence', '时间证据：模型声称时长却没有给出证据原文 ⇒ 拒收（不是补默认值）');
        trip('no-evidence', function () {
          const r = EE.autoMinutes({ timeConfidence: 1, timeEvidence: '   ', deltaMinutes: 30 }, SRC);
          return r && r.reason;
        });
        // 反证：同一原文、证据串真在原文里时不得再报 no-evidence ——
        //   否则上面那条测到的只是「恒报」。
        const good = EE.autoMinutes({ timeConfidence: 1, timeEvidence: '三十分钟后回来', deltaMinutes: 30 }, SRC);
        if (good && good.reason === 'no-evidence') {
          throw new Error('见证自检失败：证据非空却仍报 no-evidence（该码变成恒报，见证无意义）');
        }
      }
    } finally {
      if (EE && keepE) { try { EE.saveSettings({ minConfidence: keepE.minConfidence, maxMinutes: keepE.maxMinutes }); } catch (e) {} }
    }
  }
  // ── v2.411.0（R251 缝合批）：engines/body-anatomy.js 的人体结构契约码 ──────────────
  //   为什么必须**真跑**而不是列死表：11 条里 9 条是「玩家或模型写了一具站不住的身体」
  //     的正常拒收路径 —— 会真发生，且发生时调用方要拿到「哪里写错了」而不是静默接受。
  //   两条是成功面（mapped / registered），按本仓口径同样进面快照：否则 explain() 会给
  //     「镜像算好了」「登记成功了」配一个恢复动作（= 教玩家去修一件本就没坏的事）。
  //   见证手法：**只走公开 API**（mirror / register），不碰内部函数；世界面用 JSON 快照
  //     还原（bodyAnatomy.rows 是环形容器，塞进去的行不能留给后面）。
  //   两条负控制（与上面容量段同纪律）：给了 turn 时不许再报 facing-contradiction、
  //     给了 move 时不许再报 multi-anchor —— 否则测到的只是「恒报」（该码无意义）。
  {
    const BA = WA.bodyAnatomy;
    if (BA && typeof BA.register === 'function') {
      const keepBA = (typeof BA.getSettings === 'function') ? BA.getSettings() : null;
      // 世界面快照：没这个键就记 undefined，还原时删键（不是塞个空对象冒充原状）。
      const snapBA = (function () {
        const s = WA.store.get() || {};
        return s.bodyAnatomy === undefined ? undefined : JSON.parse(JSON.stringify(s.bodyAnatomy));
      })();
      try {
        // 默认总开关是关的；见证跑的是「开着时的判定」，故先真开、finally 里还原现场值。
        if (typeof BA.setSettings === 'function') BA.setSettings({ enabled: true });
        // ── 成功面 ──
        want('mapped', '左右映射：合法朝向 + 合法画面侧 ⇒ 给出角色自身侧（不是只回个 true）');
        trip('mapped', function () { return BA.mirror('front', 'left').reason; });
        want('registered', '人体契约：首次登记一具身体 ⇒ registered（真落账，不是只过校验）');
        trip('registered', function () {
          return BA.register('witness_body_a', { anchor: 'witness_spot', facing: 'front' }).reason;
        });
        // ── 拒收面 ──
        want('bad-facing', '朝向不在四表中（写错或拼错）⇒ bad-facing');
        trip('bad-facing', function () { return BA.mirror('sideways', 'left').reason; });
        want('bad-side', '画面侧只有左/右两种（写「中心」之类）⇒ bad-side');
        trip('bad-side', function () { return BA.mirror('front', 'center').reason; });
        want('bad-turn', '换向理由码不在 turn 表里 ⇒ bad-turn');
        trip('bad-turn', function () {
          return BA.register('witness_body_a', { anchor: 'witness_spot', facing: 'back', turn: 'spin' }).reason;
        });
        // 负控制①：给了合法 turn ⇒ 同样的换向必须放行（否则 facing-contradiction 是恒报）
        {
          const okTurn = BA.register('witness_body_a', { anchor: 'witness_spot', facing: 'back', turn: 'about' });
          if (!okTurn || okTurn.reason === 'facing-contradiction') {
            throw new Error('见证自检失败：显式 turn 后仍报 facing-contradiction（该码变成恒报，见证无意义）');
          }
        }
        want('facing-contradiction', '同场同人换朝向却不给 turn ⇒ facing-contradiction（不许两边都算对）');
        trip('facing-contradiction', function () {
          return BA.register('witness_body_a', { anchor: 'witness_spot', facing: 'front' }).reason;
        });
        // ⚠ 此刻 witness_body_a 的现场朝向是 back（上一条被拒收，未落账；再上一条负控制落的是 back）。
        //   故换锚点必须照样给 facing:'back'，否则先被 facing-contradiction 拦掉，测到的不是本条。
        want('multi-anchor', '同场同人换锚点却不给 move ⇒ multi-anchor');
        trip('multi-anchor', function () {
          return BA.register('witness_body_a', { anchor: 'witness_spot_2', facing: 'back' }).reason;
        });
        // 负控制②：给了 move ⇒ 同样的换位必须放行
        {
          const okMove = BA.register('witness_body_a', { anchor: 'witness_spot_2', facing: 'back', move: 'to-spot-2' });
          if (!okMove || okMove.reason === 'multi-anchor') {
            throw new Error('见证自检失败：显式 move 后仍报 multi-anchor（该码变成恒报，见证无意义）');
          }
        }
        want('head-count', '头数不为 1 ⇒ head-count（多头与无头都写不成立）');
        trip('head-count', function () {
          return BA.register('witness_body_b', { anchor: 'witness_spot', heads: 2 }).reason;
        });
        want('no-support', '无足站不住 ⇒ no-support（腿数为 0 不许登记）');
        trip('no-support', function () {
          return BA.register('witness_body_b', { anchor: 'witness_spot', legs: 0 }).reason;
        });
        want('over-capacity', '持物件数超过手臂数 ⇒ over-capacity（不是「先记着回头再说」）');
        trip('over-capacity', function () {
          return BA.register('witness_body_b', { anchor: 'witness_spot', arms: 2, holding: ['剑', '盾', '灯'] }).reason;
        });
        want('veto-hit', '描写触碰该档体型禁令词 ⇒ veto-hit（禁写层单独成立，不被正面词库抵消）');
        trip('veto-hit', function () {
          return BA.register('witness_body_b', { anchor: 'witness_spot', tier: 'tiny', claims: ['单手提起马车'] }).reason;
        });
      } finally {
        // 无条件还原：世界面逐字回快照（原本没这个键就删键），开关回现场值。
        //   不拿「跑通了」当还原的理由 —— 见证往世界面塞过行，留着就是给后面留残局。
        WA.store.transact(function (d) {
          if (snapBA === undefined) { try { delete d.bodyAnatomy; } catch (e) {} } else { d.bodyAnatomy = snapBA; }
        }, 'witness:body-anatomy-restore');
        if (typeof BA.setSettings === 'function' && keepBA) {
          try { BA.setSettings({ enabled: !!keepBA.enabled, maxRows: keepBA.maxRows }); } catch (e) {}
        }
      }
    }
  }

  // ── v2.518.0：故事回应窗口（engines/story-window.js）的三条码 ─────────────
  //   本模块是本仓第一个**浏览器形态**的窗口引擎：它读 `window.WorldAxis`，
  //   而见证进程把它挂在 `global.WorldAxis` 上跑（vm 上下文即 global）。
  //   故这里必须临时补一个 `window` 并把 WorldAxis 挂上去 —— **跑完无条件还原**，
  //   不拿「跑通了」当还原的理由（与上方 body-anatomy 段同一条纪律）。
  //   为什么不改成 require：本文件是产品脚本，不经 CommonJS 导出（同其它引擎）。
  if (WA.storyWindow && WA.store) {
    const keepWin = Object.prototype.hasOwnProperty.call(global, 'window') ? global.window : undefined;
    const snapSW = WA.store.get && WA.store.get() ? WA.store.get().storyWindow : undefined;
    try {
      if (typeof global.window === 'undefined') global.window = global;
      want('window-missing', '窗口：给的 id 在台账里不存在时如实拒收（不凭空开窗）');
      trip('window-missing', function () {
        return WA.storyWindow.settle('witness_no_such_window', { status: 'settled' }).reason;
      });
      //  already-chosen 需要「先真开一窗、真选一次、再选第二次」。
      //    这同时是幂等的反面见证：同窗第二次选择必须被拦在 owner 写口之前。
      want('already-chosen', '窗口：同一窗口只能选一次（第二次在委托 owner 之前就拒收）');
      trip('already-chosen', function () {
        const opened = WA.storyWindow.open({ id: 'witness_sw_1', text: '见证正文', chatLength: 1, place: '见证地' });
        if (!opened || !opened.ok) return 'open-failed';
        WA.storyWindow.choose('witness_sw_1', 'defer');
        return WA.storyWindow.choose('witness_sw_1', 'find').reason;
      });
      //  waiting-window-held 是**成功面**：没有 act 写口可委托时，`wait` 不伪造成已行动，
      //    而是把窗口挂在 deferred 上返回 ok:true —— 故用 tripDeep（码在嵌套 body 里）。
      want('waiting-window-held', '窗口：等待入口无写口可委托时挂住窗口（ok:true，不产生完成事实）');
      tripDeep('waiting-window-held', function () {
        const keepAct = WA.act;
        try {
          WA.act = undefined;   // 显式拿走写口：验的正是「没有 owner 可委托」这条路径
          WA.storyWindow.open({ id: 'witness_sw_2', text: '见证正文二', chatLength: 2, place: '见证地' });
          return WA.storyWindow.choose('witness_sw_2', 'wait', {});
        } finally { WA.act = keepAct; }
      });
    } finally {
      WA.store.transact(function (d) {
        if (snapSW === undefined) { try { delete d.storyWindow; } catch (e) {} } else { d.storyWindow = snapSW; }
      }, 'witness:story-window-restore');
      if (keepWin === undefined) { try { delete global.window; } catch (e) {} } else { global.window = keepWin; }
    }
  }
  // ── v2.524.0（V27 全景双九项）：本批新增/接线的读口的码 —— **必须带可执行见证** ──
  //   为什么不塞进 base：base 的语义是「存量、暂未见证」，而下面这些是本批**新写**的
  //   公开失败归因（「为什么没给出结果」）。塞进 base 等于让台账替我们说「不会有人跑到」，
  //   而它们恰恰是宿主/玩家最可能撞到的那几条（空搜索、查无此组、码没话术、配额超支）。
  //   见证一律「临时破坏 + finally 还原」；还原不拿「跑通了」当理由（与上方 story-window
  //   段同一条纪律）。破坏的只是**本进程内的句柄**，不写存档、不改他人数据。
  {
    const __v27ID = WA.injectDelta;
    if (__v27ID && WA.store) {
      want('bad-items', 'V27 OPV27-9：信息增量账 measure() 入参不是数组 ⇒ bad-items（不把乱入参当空轮）');
      trip('bad-items', function () { return __v27ID.measure('not-an-array').reason; });
      want('no-source', 'V27 OPV27-9：explain() 查无此源 ⇒ no-source，原样报源名（不编「零重复」）');
      trip('no-source', function () {
        __v27ID.measure([{ source: '见证源', content: '这是一段见证用的正文内容，长度足够切出至少一个片段。' }]);
        return __v27ID.explain('zzz-no-such-source').reason;
      });
    }
    const __v27SI = WA.settingsIndex;
    if (__v27SI) {
      want('empty-query', 'V27 OPV27-6：设置搜索词为空 ⇒ empty-query（不把空串当成「全部命中」）');
      trip('empty-query', function () { return __v27SI.search('   ').reason; });
      want('no-such-group', 'V27 OPV27-6：entry() 查未登记组 ⇒ no-such-group（不返回一个空组糊过去）');
      trip('no-such-group', function () { return __v27SI.entry('zzz-no-such-group').reason; });
    }
    const __v27RP = WA.rejectPhrase;
    if (__v27RP) {
      want('no-phrase', 'V27 OPV27-7：未覆盖的拒收码 ⇒ no-phrase（原样甩码，不统一兜「请重试」）');
      trip('no-phrase', function () { return __v27RP.phraseOf('zzz-token').reason; });
    }
    const __v27SC = WA.saveCurve;
    if (__v27SC && WA.store) {
      want('too-few-samples', 'V27 OPV27-3：少于两个采样点 ⇒ too-few-samples（不拿单点编出增长曲线）');
      trip('too-few-samples', function () {
        if (typeof __v27SC.reset === 'function') __v27SC.reset();   // 只清进程内曲线，不碰存档
        return __v27SC.growth().reason;
      });
      want('no-audit', 'V27 OPV27-3：store 没有 sizeAudit 读口 ⇒ 如实 no-audit（不报一份 0B 的假曲线）');
      trip('no-audit', function () {
        const keep = WA.store.sizeAudit;
        try { WA.store.sizeAudit = undefined; return __v27SC.sample('witness:no-audit').reason; }
        finally { WA.store.sizeAudit = keep; }
      });
    }
    const __v27PB = WA.perfBaseline;
    if (__v27PB && typeof __v27PB.boot === 'function') {
      want('no-boot', 'V27 OPV27-2：本进程没走 index.js 装载 ⇒ 装载面如实 no-boot（不编耗时数字）');
      trip('no-boot', function () {
        const keep = WA.boot;
        try { WA.boot = undefined; return __v27PB.boot().reason; }
        finally { WA.boot = keep; }
      });
    }
    const __v27BR = WA.bootReport;
    if (__v27BR && typeof __v27BR.open === 'function' && typeof __v27BR.close === 'function') {
      want('no-console', 'V27 OPV27-1：没有 console 可截获时开窗如实 no-console（不假装开成）');
      trip('no-console', function () {
        const keepC = global.console;
        try {
          __v27BR.close();                       // 幂等句柄会直接复用旧窗，先真关掉才走得到缺 console 那条
          global.console = undefined;
          const h = __v27BR.open();
          return (h && typeof h.close === 'function') ? h.close().reason : 'no-handle';
        } finally { global.console = keepC; }
      });
    }
    const __v27SF = WA.saltFranchise;
    if (__v27SF && typeof __v27SF.grant === 'function' && typeof __v27SF.drawSalt === 'function') {
      want('over-quota', 'V27 EXV27-3：支盐超出引额 ⇒ over-quota（超出那部分就是私盐，不静默截断）');
      trip('over-quota', function () {
        if (typeof __v27SF.reset === 'function') __v27SF.reset();   // 只清本进程引额台账
        __v27SF.grant({ merchant: '见证商', district: '见证引地', quota: 5 });
        return __v27SF.drawSalt({ merchant: '见证商', district: '见证引地', amount: 9 }).reason;
      });
    }
    if (WA.store && typeof WA.store.shapeAudit === 'function') {
      want('unserializable', 'V27 OPV27-8：存档无法序列化时体检如实报 unserializable（不静默补键）');
      trip('unserializable', function () {
        const cyc = {};
        cyc.self = cyc;
        return WA.store.shapeAudit(cyc).reason;
      });
    }
    //  ── 窄消费引擎的三个读口拒绝：只有 board() 会走到它们（readOne 不在导出面上），
    //     故见证必须借 board() 跑，且**只临时替换那一台的句柄**、finally 立刻装回。
    const __v27NC = WA.narrowConsumers;
    if (__v27NC && typeof __v27NC.board === 'function' && typeof __v27NC.registry === 'function') {
      const __v27one = (__v27NC.registry() || [])[0];
      if (__v27one && __v27one.ns) {
        want('not-loaded', 'V27 OPV27-5：清单里那台模块根本没装载 ⇒ not-loaded（不把它算成「有账未长」）');
        trip('not-loaded', function () {
          const keep = WA[__v27one.ns];
          try {
            WA[__v27one.ns] = undefined;
            const b = __v27NC.board() || {};
            const hit = (b.rows || []).filter(function (x) { return x.reason === 'not-loaded'; })[0];
            return hit ? hit.reason : 'none';
          } finally { WA[__v27one.ns] = keep; }
        });
        want('no-reader', 'V27 OPV27-5：模块在、但既无 view 也无 stat ⇒ no-reader（不编一个读数）');
        trip('no-reader', function () {
          const keep = WA[__v27one.ns];
          try {
            WA[__v27one.ns] = {};
            const b = __v27NC.board() || {};
            const hit = (b.rows || []).filter(function (x) { return x.reason === 'no-reader'; })[0];
            return hit ? hit.reason : 'none';
          } finally { WA[__v27one.ns] = keep; }
        });
        want('read-threw', 'V27 OPV27-5：读口自己抛错 ⇒ read-threw 并带错误摘要（不吞成「无数据」）');
        trip('read-threw', function () {
          const keep = WA[__v27one.ns];
          try {
            WA[__v27one.ns] = { view: function () { throw new Error('witness-read-threw'); } };
            const b = __v27NC.board() || {};
            const hit = (b.rows || []).filter(function (x) { return x.reason === 'read-threw'; })[0];
            return hit ? hit.reason : 'none';
          } finally { WA[__v27one.ns] = keep; }
        });
      }
    }
    //  landed 是 explain() 里 hits 的 outcome 归因（码在嵌套数组里），故用 tripDeep。
    const __v27IB = WA.injectBudget;
    if (__v27IB && typeof __v27IB.plan === 'function' && typeof __v27IB.explain === 'function') {
      want('landed', 'V27 OPV27-4：explain() 对被留下的源如实归因 landed（不是含糊的「未归类」）');
      tripDeep('landed', function () {
        const p = __v27IB.plan([{ source: '记忆', content: '记忆正文（见证用，长度足够占一个额度单元）' }], {});
        return __v27IB.explain(p, '记忆');
      });
    }
  }

  // ── v2.524.0（V28 批一）：九台新引擎的四十个新拒收码 —— **每个都带可执行见证** ──
  //   这一批全落在三个既有容器上（`actors` / `currents` / `consequences`），故见证只需
  //   临时换掉那一个容器的内容、`finally` 原样装回：不写世界存档、不留痕、不依赖前序见证。
  //   为什么必须逐个真跑出来：这些码是「模型想当然」时**唯一的回执**（说完成了却没有证据、
  //   说知道却没人告诉他、答应了却没人到场）。不给见证，就等于让门禁替我们说
  //   「这些码没人会跑到」——而它们恰恰是这一批的全部产品面。
  {
    const Q = WA.offstageQueue, AS = WA.actStep, MB = WA.misbelief, TS = WA.threadSprout,
      DL = WA.dormantLadder, CS = WA.consequenceSchedule, AP = WA.appointment, TL = WA.timeLedger;
    const hasStore = !!(WA.store && typeof WA.store.get === 'function');
    // 写口：优先走 transact（真提交面），没有就退回直接改读口 —— 两种都还原成同一份 keep。
    const tx = function (fn) {
      try {
        if (WA.store && typeof WA.store.transact === 'function') { WA.store.transact(fn, 'witness:v28'); return; }
      } catch (e) { /* 落回直接写 */ }
      try { fn(WA.store.get() || {}); } catch (e2) { /* 无 store 时见证自然跑不出码 */ }
    };
    if (hasStore && Q && AS && MB && TS && DL && CS && AP && TL) {
      const keep = {
        actors: (WA.store.get() || {}).actors, currents: (WA.store.get() || {}).currents,
        consequences: (WA.store.get() || {}).consequences,
        bus: WA.settingsBus, rumor: WA.rumor, calendar: WA.calendar,
        chrono: WA.chrono, storyclock: WA.storyclock
      };
      try {
        tx(function (d) {
          d.actors = {
            wit_plain: { id: 'wit_plain', name: '见证甲', conditions: [] },
            wit_sched: { id: 'wit_sched', name: '见证乙', conditions: [],
              schedule: { morning: { place: '铺子', doing: '开门' } } }
          };
          d.currents = [];
          d.consequences = [];
        });
        // ——退场轮转（EXV28-01/03）：没有这个人 / 他没有作息 / 这个时段查不到 ——
        want('actor-missing', 'V28 EXV28-01：给一个不在册的人查作息/生计/缺席 ⇒ actor-missing（不编一份生活）');
        trip('actor-missing', function () { return Q.routine({ id: 'wit_nobody' }).reason; });
        want('no-schedule', 'V28 EXV28-03：人物在册但没有作息表 ⇒ 如实 no-schedule（place 取现位置，不猜他在做什么）');
        trip('no-schedule', function () { return Q.routine({ id: 'wit_plain' }).reason; });
        want('slot-unknown', 'V28 EXV28-03：作息表里没有这个时段 ⇒ slot-unknown（不拿相邻时段顶替）');
        trip('slot-unknown', function () { return Q.routine({ id: 'wit_sched', slot: 'night' }).reason; });
        want('missing-action', 'V28 EXV28-01：推进退场人物却没给「他做了什么」⇒ missing-action');
        trip('missing-action', function () { return Q.step({ id: 'wit_plain' }).reason; });
        want('no-settings-bus', 'V28：设置总线不在这台机器上 ⇒ 拒收并如实说 no-settings-bus（不写进 localStorage 冒充已保存）');
        trip('no-settings-bus', function () {
          const keepBus = WA.settingsBus;
          try { WA.settingsBus = undefined; return Q.setSettings({ enabled: false }).reason; }
          finally { WA.settingsBus = keepBus; }
        });
        // ——行动回执（EXV28-02）：说「完成了」却没有证据 ——
        want('missing-verdict', 'V28 EXV28-02：裁决没给执行态 ⇒ missing-verdict');
        trip('missing-verdict', function () { return AS.verdict({}).reason; });
        want('unknown-verdict', 'V28 EXV28-02：执行态不在五档里（模型自造词）⇒ unknown-verdict 并列出允许值');
        trip('unknown-verdict', function () { return AS.record({ id: 'wit_plain', action: '去码头问船期', verdict: '大概成了' }).reason; });
        // ——他们以为（EXV28-06/07）：确信但错 ——
        want('missing-about', 'V28 EXV28-06：没有「关于什么」的以为什么都不算 ⇒ missing-about');
        trip('missing-about', function () { return MB.assert({ id: 'wit_plain' }).reason; });
        want('missing-belief', 'V28 EXV28-06：只有「关于什么」没有「他以为是什么」⇒ missing-belief');
        trip('missing-belief', function () { return MB.assert({ id: 'wit_plain', about: '船期' }).reason; });
        want('missing-content', 'V28 EXV28-08：故意误导却没给要传的内容 ⇒ missing-content');
        trip('missing-content', function () { return MB.plant({}).reason; });
        want('planted', 'V28 EXV28-08：误导交给 rumor 的传播链 ⇒ planted（传播由 rumor 拥有，本模块不改它）');
        trip('planted', function () {
          const keepRumor = WA.rumor;
          try { WA.rumor = { startChain: function () { return { id: 'rw_wit' }; } };
            return MB.plant({ content: '据说南岸的粮要涨' }).reason; }
          finally { WA.rumor = keepRumor; }
        });
        want('rumor-missing', 'V28 EXV28-08：传播口不在（拿不到链）⇒ rumor-missing（不假装已经传开）');
        trip('rumor-missing', function () {
          const keepRumor = WA.rumor;
          try { WA.rumor = { startChain: function () { return null; } };
            return MB.plant({ content: '据说南岸的粮要涨' }).reason; }
          finally { WA.rumor = keepRumor; }
        });
        want('corrected', 'V28 EXV28-07：有证据才纠得动 ⇒ corrected，且已付的代价不回溯抹掉');
        trip('corrected', function () {
          MB.assert({ id: 'wit_plain', about: '船期', belief: '船三天后才到' });
          return MB.correct({ id: 'wit_plain', about: '船期', evidence: '亲眼看船靠岸' }).reason;
        });
        want('belief-not-found', 'V28 EXV28-07：纠正一个他没信过的事 ⇒ belief-not-found（不顺手造一条）');
        trip('belief-not-found', function () {
          return MB.correct({ id: 'wit_plain', about: '没这回事', evidence: '亲眼看' }).reason;
        });
        want('cost-recorded', 'V28 EXV28-07：把代价记在他错信的那一条上 ⇒ cost-recorded');
        trip('cost-recorded', function () {
          return MB.cost({ id: 'wit_plain', about: '船期', what: '白等了两天' }).reason;
        });
        // ——长出来的线（EXV28-11/12）：来源必须说清，候选有上限 ——
        want('missing-source-ref', 'V28 EXV28-11：支线只说「从目标来」却没说哪一条 ⇒ missing-source-ref');
        trip('missing-source-ref', function () { return TS.sprout({ source: { type: 'goal' }, title: 't', hook: 'h' }).reason; });
        want('missing-hook', 'V28 EXV28-11：支线没有「钩子」（读者为什么想跟）⇒ missing-hook');
        trip('missing-hook', function () { return TS.sprout({ source: { type: 'goal', ref: 'g1' } }).reason; });
        const sd1 = TS.sprout({ source: { type: 'goal', ref: 'g1' }, title: '把货送到南岸', hook: '货还在船上，人已经到岸' });
        want('duplicate-source', 'V28 EXV28-11：同一条来源不许长出第二条线 ⇒ duplicate-source');
        trip('duplicate-source', function () {
          return TS.sprout({ source: { type: 'goal', ref: 'g1' }, title: '把货送到南岸', hook: '货还在船上' }).reason;
        });
        const sd2 = TS.sprout({ source: { type: 'promise', ref: 'p1' }, title: '答应替人问船期', hook: '答应了却还没去问' });
        want('too-many-candidates', 'V28 EXV28-11：同时在跑的候选线到上限 ⇒ too-many-candidates（不许满世界撒线）');
        trip('too-many-candidates', function () {
          return TS.sprout({ source: { type: 'goal', ref: 'g2' }, title: '第三条', hook: '第三条线' }).reason;
        });
        want('seed-missing', 'V28 EXV28-12：接/丢/合一条不存在的线 ⇒ seed-missing');
        trip('seed-missing', function () { return TS.hook({ id: 'sd_nope' }).reason; });
        want('hooked', 'V28 EXV28-12：这条线接进正文了 ⇒ hooked');
        trip('hooked', function () { return TS.hook({ id: sd1.id }).reason; });
        want('already-live', 'V28 EXV28-12：同一条线接第二次 ⇒ already-live（不重复占版面）');
        trip('already-live', function () { return TS.hook({ id: sd1.id }).reason; });
        want('dropped', 'V28 EXV28-12：放着不跟的线降成噪点，但留一条「你当时没去」的痕 ⇒ dropped');
        trip('dropped', function () { return TS.drop({ id: sd2.id, force: true, reason: 'no-traction' }).reason; });
        // ── V40 EXV40-09：降级必须带理由码（码表真源在 thread-drop-reason） ──
        want('missing-drop-reason', 'V40 EXV40-09：降级不说为什么 ⇒ missing-drop-reason（缺码拒收，不静默改 stage）');
        trip('missing-drop-reason', function () { return TS.drop({ id: sd2.id, force: true }).reason; });
        want('unknown-drop-reason', 'V40 EXV40-09：理由码不在码表里 ⇒ unknown-drop-reason（不设兜底码）');
        trip('unknown-drop-reason', function () { return TS.drop({ id: sd2.id, force: true, reason: 'bored' }).reason; });
        want('reason-table-absent', 'V40 EXV40-09：码表读口不在 ⇒ reason-table-absent（拒收必须有可信码表）');
        trip('reason-table-absent', function () {
          const keep = WA.threadDropReason; delete WA.threadDropReason;
          try { return TS.drop({ id: sd2.id, force: true, reason: 'expired' }).reason; }
          finally { WA.threadDropReason = keep; }
        });
        want('unknown-code', 'V40 EXV40-09：码表本身对未知码的判据 ⇒ unknown-code（与 drop 的 unknown-drop-reason 分开）');
        trip('unknown-code', function () { return WA.threadDropReason.check('bored').reason; });
        // ── V40 EXV40-10：合并守卫（merge 永远拒收；相关只能 link） ──
        want('merge-forbidden', 'V40 EXV40-10：两条不同 key 合并 ⇒ merge-forbidden（不因「看起来是同一条」而放行）');
        trip('merge-forbidden', function () { return WA.threadMergeGuard.merge('threads:t1', 'threads:t2').reason; });
        want('same-line', 'V40 EXV40-10：与自身合并没有意义 ⇒ same-line');
        trip('same-line', function () { return WA.threadMergeGuard.merge('threads:t1', 'threads:t1').reason; });
        want('linked', 'V40 EXV40-10：相关性用双向 link 记（两侧原样留着）⇒ linked');
        trip('linked', function () { return WA.threadMergeGuard.link({ a: 'threads:w1', b: 'foreshadow:w2' }).reason; });
        want('already-linked', 'V40 EXV40-10：同一对重复 link ⇒ already-linked（幂等，账不膨胀）');
        trip('already-linked', function () { return WA.threadMergeGuard.link({ a: 'threads:w1', b: 'foreshadow:w2' }).reason; });
        // ── V40 EXV40-11：因果锚只钉第一次 ──
        want('missing-anchor', 'V40 EXV40-11：钉出处缺线或缺 ref ⇒ missing-anchor');
        trip('missing-anchor', function () { return WA.threadAnchor.pin({ lineKey: 'threads:t1' }).reason; });
        want('pinned', 'V40 EXV40-11：第一次钉出处 ⇒ pinned');
        trip('pinned', function () { return WA.threadAnchor.pin({ lineKey: 'threads:wit', ref: 'ev_1', kind: 'event' }).reason; });
        want('already-pinned', 'V40 EXV40-11：已钉过再钉 ⇒ already-pinned（不许改写出处）');
        trip('already-pinned', function () { return WA.threadAnchor.pin({ lineKey: 'threads:wit', ref: 'ev_2', kind: 'event' }).reason; });
        // ── V40 EXV40-18：线导出（索引抛错 / 索引说不出理由，两者都与「线轴是空的」分开） ──
        want('index-throw', 'V40 EXV40-18：线轴索引抛错 ⇒ index-throw（带原文，不落成空态）');
        trip('index-throw', function () {
          const keep = WA.threadIndex;
          WA.threadIndex = { build: function () { throw new Error('boom'); } };
          try { return WA.threadExport.build().reason; }
          finally { WA.threadIndex = keep; }
        });
        want('index-unavailable', 'V40 EXV40-18：索引答了 ok:false 又给不出理由 ⇒ index-unavailable（不冒充导出了）');
        trip('index-unavailable', function () {
          const keep = WA.threadIndex;
          WA.threadIndex = { build: function () { return { ok: false }; } };
          try { return WA.threadExport.build().reason; }
          finally { WA.threadIndex = keep; }
        });
        // ── V40 EXV40-12/16：回执归一 + 统一结算口 ──
        want('op-absent', 'V40 EXV40-12：回执缺 op ⇒ op-absent（不猜这是哪一种写）');
        trip('op-absent', function () { return WA.threadReceipt.of('', 'threads:t1', { ok: true }).code; });
        want('result-absent', 'V40 EXV40-12：写口没给结果 ⇒ result-absent（不是「失败了」，是「没答」）');
        trip('result-absent', function () { return WA.threadReceipt.of('close', 'threads:t1', null).code; });
        want('no-code', 'V40 EXV40-12：拒收却不说理由 ⇒ no-code（不洗成 unknown）');
        trip('no-code', function () { return WA.threadReceipt.of('close', 'threads:t1', { ok: false }).code; });
        want('line-unknown', 'V40 EXV40-16：账名不在四本私账里 ⇒ line-unknown（不按「看着像」猜一本）');
        trip('line-unknown', function () { return WA.threadSettle.settle({ lineKey: 'nope:1', op: 'close' }).code; });
        want('op-unsupported', 'V40 EXV40-16：一本账只认一个 op ⇒ op-unsupported（四种语义不压成一个词）');
        trip('op-unsupported', function () { return WA.threadSettle.settle({ lineKey: 'threads:t1', op: 'dissolve' }).code; });
        want('owner-absent', 'V40 EXV40-16：写口未装载 ⇒ owner-absent（不是「结算失败」）');
        trip('owner-absent', function () {
          const keep = WA.threads; delete WA.threads;
          try { return WA.threadSettle.settle({ lineKey: 'threads:t1', op: 'close' }).code; }
          finally { WA.threads = keep; }
        });
        want('owner-throw', 'V40 EXV40-16：写口抛错 ⇒ owner-throw（带原文，不吞成未知）');
        trip('owner-throw', function () {
          const keep = WA.threads; WA.threads = { resolve: function () { throw new Error('boom'); } };
          try { return WA.threadSettle.settle({ lineKey: 'threads:t1', op: 'close' }).code; }
          finally { WA.threads = keep; }
        });
        want('receipt-absent', 'V40 EXV40-16：回执归一器缺席 ⇒ receipt-absent（少了它只能长第二套码）');
        trip('receipt-absent', function () {
          const keep = WA.threadReceipt; delete WA.threadReceipt;
          try { return WA.threadSettle.settle({ lineKey: 'threads:t1', op: 'close' }).code; }
          finally { WA.threadReceipt = keep; }
        });
        // ── V40 EXV40-19：线迹反查（没给对象 ≠ 没有关联） ──
        want('name-absent', 'V40 EXV40-19：反查人却没给名字 ⇒ name-absent（不是「谁都不牵涉」）');
        trip('name-absent', function () { return WA.threadTrace.byPerson('').reason; });
        want('place-absent', 'V40 EXV40-19：反查地点却没给地点 ⇒ place-absent（不是「这里没有线」）');
        trip('place-absent', function () { return WA.threadTrace.byPlace('').reason; });
        // ── V40 EXV40-06/07：线变更不给窗口、线摘要缺线轴 —─
        want('no-window', 'V40 EXV40-06：线变更不给 round/since ⇒ no-window（不拿「最近改的」冒充「本轮动的」）');
        trip('no-window', function () { return WA.threadChurn.build().reason; });
        want('index-absent', 'V40 EXV40-07：线摘要的线轴读口缺席 ⇒ index-absent（不是「没有线」）');
        trip('index-absent', function () {
          const keep = WA.threadIndex; delete WA.threadIndex;
          try { return WA.threadDigest.build().reason; }
          finally { WA.threadIndex = keep; }
        });
        // ── V40 EXV40-15：线冷却不给轮次 ─
        want('round-absent', 'V40 EXV40-15：线冷却不给 round ⇒ round-absent（不拿「哪轮都没动」冒充「该冷了」）');
        trip('round-absent', function () { return WA.threadCooldown.view({}).reason; });
        want('need-two-ids', 'V28 EXV28-12：交汇需要两条不同的线 ⇒ need-two-ids');
        trip('need-two-ids', function () { return TS.collide({ a: 'x', b: 'x' }).reason; });
        const sd3 = TS.sprout({ source: { type: 'trace', ref: 't1' }, title: '账本上的旧痕', hook: '账本里多了一笔没人认的支出' });
        const sd4 = TS.sprout({ source: { type: 'choice', ref: 'c1' }, title: '你选的那条路', hook: '你绕开的那座桥塌了' });
        want('collided', 'V28 EXV28-12：两条线在同一处撞上 ⇒ collided（不是「合并」，是交汇）');
        trip('collided', function () { return TS.collide({ a: sd3.id, b: sd4.id }).reason; });
        want('missing-cost', 'V28 EXV28-12：收线必须说清代价 ⇒ missing-cost');
        trip('missing-cost', function () { return TS.close({ id: sd3.id }).reason; });
        want('missing-aftermath', 'V28 EXV28-12：收线必须说清余波 ⇒ missing-aftermath');
        trip('missing-aftermath', function () { return TS.close({ id: sd3.id, cost: '错过了最后一班船' }).reason; });
        // ——暗线阶梯（EXV28-13）：只标玩家已经知道的事 ——
        want('unknown-state', 'V28 EXV28-13：阶梯态不在六档里 ⇒ unknown-state 并列出六档');
        trip('unknown-state', function () { return DL.mark({ id: sd4.id, state: '半信半疑' }).reason; });
        want('marked', 'V28 EXV28-13：把已知的线标成阶梯态 ⇒ marked');
        trip('marked', function () { return DL.mark({ id: sd4.id, state: '听闻' }).reason; });
        want('hidden-leak', 'V28 EXV28-13：玩家不该看见的隐藏线不许被标成阶梯态 ⇒ hidden-leak');
        trip('hidden-leak', function () {
          tx(function (d) {
            d.currents = Array.isArray(d.currents) ? d.currents : [];
            d.currents.push({ id: 'cc_wit_hidden', kind: 'seed', stage: '候选', title: '不该被看见的',
              hidden: true, visibility: 'hidden' });
          });
          return DL.mark({ id: 'cc_wit_hidden', state: '已介入' }).reason;
        });
        want('entry-missing', 'V28 EXV28-13：标一条不存在的线 ⇒ entry-missing');
        trip('entry-missing', function () { return DL.mark({ id: 'cc_nope', state: '听闻' }).reason; });
        // ——该来的事（EXV28-19/20/21）：选择要有未来应验条件 ——
        want('missing-choice', 'V28 EXV28-19：后果排期没说挂在哪次选择上 ⇒ missing-choice');
        trip('missing-choice', function () { return CS.schedule({ effect: 'e' }).reason; });
        const cq1 = CS.schedule({ choiceId: 'ch_wit', effect: '你走的近道让脚夫欠了人情', dueRound: 0 });
        CS.schedule({ choiceId: 'ch_wit', effect: '第二笔', dueRound: 0 });
        CS.schedule({ choiceId: 'ch_wit', effect: '第三笔', dueRound: 0 });
        want('per-choice-cap', 'V28 EXV28-19：一次选择挂的后果到上限 ⇒ per-choice-cap（不让一个选择淹掉正文）');
        trip('per-choice-cap', function () { return CS.schedule({ choiceId: 'ch_wit', effect: '第四笔' }).reason; });
        want('settled', 'V28 EXV28-21：到点且条件满足、带证据才结算 ⇒ settled');
        trip('settled', function () { return CS.settle({ id: cq1.id, evidence: '脚夫当场提起这件事' }).reason; });
        const cq2 = CS.schedule({ choiceId: 'ch_irr', effect: '桥烧了', reversible: 'irreversible' });
        want('irreversible', 'V28 EXV28-20：不可逆的选择不许撤回 ⇒ irreversible');
        trip('irreversible', function () { return CS.revoke({ id: cq2.id }).reason; });
        const cq3 = CS.schedule({ choiceId: 'ch_paid', effect: '花了大钱', reversible: 'paid' });
        want('need-cost', 'V28 EXV28-20：可付费撤回却没给代价凭证 ⇒ need-cost（不白撤）');
        trip('need-cost', function () { return CS.revoke({ id: cq3.id }).reason; });
        want('made', '邀约：建约回执对应一条能按人物读回的约定');
        trip('made', function () {
          const who = 'wit_ap_made';
          const ack = AP.make({ who: who, withWhom: '向导', place: '东市' });
          const view = AP.view({ who: who });
          return ack.ok && view.ok && view.appointments.some(function (x) {
            return x.id === ack.id && x.place === '东市' && x.result === '未到';
          }) ? ack.reason : null;
        });
        // ——时间的层次（EXV28-27/28）：离线跳跃要说明，缺真源就说缺 ——
        want('missing-rounds', 'V28 EXV28-27：离线跳跃没说跨了多久 ⇒ missing-rounds');
        trip('missing-rounds', function () { return TL.jump({}).reason; });
        want('jump-noted', 'V28 EXV28-27：补一句「你离开了多久、错过什么」⇒ jump-noted');
        trip('jump-noted', function () { return TL.jump({ rounds: 3, events: 2 }).reason; });
        want('no-calendar', 'V28 EXV28-28：没有历法也没有阶段真源 ⇒ no-calendar（不编一个节令）');
        trip('no-calendar', function () {
          const kc = WA.calendar, kh = WA.chrono;
          try { WA.calendar = undefined; WA.chrono = undefined; return TL.season().reason; }
          finally { WA.calendar = kc; WA.chrono = kh; }
        });
        want('no-story-round', 'V28 EXV28-29：正文时间给不出「现在第几轮」⇒ no-story-round（不拿世界轮顶替）');
        trip('no-story-round', function () {
          const ks = WA.storyclock;
          try { WA.storyclock = undefined; return TL.deviation().reason; }
          finally { WA.storyclock = ks; }
        });
      } finally {
        tx(function (d) {
          d.actors = keep.actors; d.currents = keep.currents; d.consequences = keep.consequences;
        });
        WA.settingsBus = keep.bus; WA.rumor = keep.rumor; WA.calendar = keep.calendar;
        WA.chrono = keep.chrono; WA.storyclock = keep.storyclock;
      }
      void AP; // 到场/失约两个码在下一批（appointment.settle）补见证，这里只保证它被装载
    }
  }
  // ── v2.524.0（V28 批一·补）：`hearsay-ledger` 的十九个码（版本 / 对质 / 拼图）──
  //   同一套路：只换 `chronicle` 这一只容器，跑完 `finally` 装回。
  {
    const H = WA.hearsayLedger;
    const hs = function (fn) {
      try {
        if (WA.store && typeof WA.store.transact === 'function') { WA.store.transact(fn, 'witness:v28h'); return; }
      } catch (e) { /* 落回直接写 */ }
      try { fn(WA.store.get() || {}); } catch (e2) { /* 无 store */ }
    };
    if (H && WA.store && typeof WA.store.get === 'function') {
      const keepCh = (WA.store.get() || {}).chronicle;
      try {
        hs(function (d) { d.chronicle = []; });
        want('missing-event', 'V28 EXV28-09：一条版本没说它是哪件事 ⇒ missing-event');
        trip('missing-event', function () { return H.version({ listener: '甲', content: '听说南岸涨了' }).reason; });
        want('missing-listener', 'V28 EXV28-09：一条版本没说谁听到的 ⇒ missing-listener');
        trip('missing-listener', function () { return H.version({ eventRef: 'ev_x', content: '听说南岸涨了' }).reason; });
        want('versioned', 'V28 EXV28-09：同一件事按听者各存一版 ⇒ versioned');
        trip('versioned', function () { return H.version({ eventRef: 'ev_one', listener: '甲', from: '货郎', where: '渡口', content: '南岸的粮涨了' }).reason; });
        want('versioned-no-store', 'V28 EXV28-09：没有提交面时如实说 versioned-no-store（不当成已存）');
        trip('versioned-no-store', function () {
          const keepTx = WA.store.transact;
          try { WA.store.transact = undefined; return H.version({ eventRef: 'ev_ns', listener: '甲', content: '南岸的粮涨了' }).reason; }
          finally { WA.store.transact = keepTx; }
        });
        want('unheard', 'V28 EXV28-09：问一个没听过这件事的人 ⇒ unheard（不拿别人的版本顶替）');
        trip('unheard', function () { return H.heard({ eventRef: 'ev_one', listener: '乙' }).reason; });
        want('too-many-versions', 'V28 EXV28-09：同一件事的版本堆到上限 ⇒ too-many-versions');
        trip('too-many-versions', function () {
          const who = ['乙', '丙', '丁', '戊', '己', '庚', '辛'];
          let last = null;
          for (let i = 0; i < who.length; i++) {
            last = H.version({ eventRef: 'ev_pile', listener: who[i], from: '市集', content: '版本' + i });
            if (last && last.reason === 'too-many-versions') return last.reason;
          }
          return last && last.reason;
        });
        want('version-missing', 'V28 EXV28-10：对质一条不存在的版本 ⇒ version-missing');
        trip('version-missing', function () { return H.trace({ id: 'hv_nope' }).reason; });
        want('traced', 'V28 EXV28-10：链能追到最上游（"某地听某人说的"）⇒ traced');
        trip('traced', function () {
          H.version({ eventRef: 'ev_chain', listener: '戊', from: '集市', where: '集市', content: '货船昨夜靠岸' });
          H.version({ eventRef: 'ev_chain', listener: '丙', from: '戊', where: '茶棚', content: '货船昨夜靠岸' });
          const v2 = H.version({ eventRef: 'ev_chain', listener: '丁', from: '丙', where: '码头', content: '货船昨夜靠岸' });
          return H.trace({ id: v2.id }).reason;
        });
        want('chain-broken', 'V28 EXV28-10：链缺环 ⇒ chain-broken 并指出断在哪一环（不替玩家补一个"应该是他说的"）');
        trip('chain-broken', function () {
          const v = H.version({ eventRef: 'ev_orphan', listener: '己', content: '有人在夜里敲过门' });
          return H.trace({ id: v.id }).reason;
        });
        want('missing-topic', 'V28 EXV28-11：一块碎片没说是关于什么的 ⇒ missing-topic');
        trip('missing-topic', function () { return H.shard({ text: '账本多了一笔', dim: '账' }).reason; });
        want('missing-shard', 'V28 EXV28-11：只有主题没有碎片内容 ⇒ missing-shard');
        trip('missing-shard', function () { return H.shard({ topic: '井', dim: '账' }).reason; });
        want('missing-dimension', 'V28 EXV28-11：碎片没说它是哪个维度（拼图按维度计数）⇒ missing-dimension');
        trip('missing-dimension', function () { return H.shard({ topic: '井', text: '井口有新绳痕' }).reason; });
        want('sharded', 'V28 EXV28-11：碎片存下 ⇒ sharded');
        trip('sharded', function () { return H.shard({ topic: '井', text: '井口有新绳痕', dim: '痕迹' }).reason; });
        want('sharded-no-store', 'V28 EXV28-11：没有提交面时如实说 sharded-no-store');
        trip('sharded-no-store', function () {
          const keepTx = WA.store.transact;
          try { WA.store.transact = undefined; return H.shard({ topic: '井', text: '井水变咸', dim: '水' }).reason; }
          finally { WA.store.transact = keepTx; }
        });
        want('too-many-shards', 'V28 EXV28-11：同一主题碎片堆到上限 ⇒ too-many-shards');
        trip('too-many-shards', function () {
          let last = null;
          for (let i = 0; i < 14; i++) {
            last = H.shard({ topic: '枯井', text: '第' + i + '块', dim: 'd' + i });
            if (last && last.reason === 'too-many-shards') return last.reason;
          }
          return last && last.reason;
        });
        want('need-more', 'V28 EXV28-11：碎片不够就不下结论 ⇒ need-more 并报出已有的维度');
        trip('need-more', function () { return H.assemble({ topic: '井' }).reason; });
        want('assembled', 'V28 EXV28-11：维度够了才拼 ⇒ assembled');
        trip('assembled', function () {
          H.shard({ topic: '船', text: '船期写在码头的木牌上', dim: '文书' });
          H.shard({ topic: '船', text: '船老大昨夜喝过酒', dim: '人事' });
          H.shard({ topic: '船', text: '货舱里少了两包', dim: '货' });
          return H.assemble({ topic: '船' }).reason;
        });
        want('overturned', 'V28 EXV28-11：一条反证就能推翻整块拼图并留痕 ⇒ overturned');
        trip('overturned', function () {
          H.shard({ topic: '灯', text: '灯是被人吹灭的', dim: '痕迹' });
          H.shard({ topic: '灯', text: '灯油是新添的', dim: '物' });
          H.shard({ topic: '灯', text: '灯芯是自己烧尽的（反证）', dim: '反证', refutes: '灯是被人吹灭的' });
          return H.assemble({ topic: '灯' }).reason;
        });
      } finally {
        hs(function (d) { d.chronicle = keepCh; });
      }
    }
  }
// ── v2.524.0（V28 批二）：`far-account`（别处也在走）与 `interlude`（镜头之外）──
  //   far-account 只动 `region.events`，interlude 只动 `chronicle` 的 `kind:'interlude'` 行。
  {
    const F = WA.farAccount, IL = WA.interlude;
    const put = function (fn) {
      try {
        if (WA.store && typeof WA.store.transact === 'function') { WA.store.transact(fn, 'witness:v28b'); return; }
      } catch (e) { /* 落回直接写 */ }
      try { fn(WA.store.get() || {}); } catch (e2) { /* 无 store */ }
    };
    if (F && IL && WA.store && typeof WA.store.get === 'function') {
      const keepReg = (WA.store.get() || {}).region;
      const keepCh2 = (WA.store.get() || {}).chronicle;
      try {
        put(function (d) { d.region = { places: [], events: [] }; d.chronicle = []; });
        want('missing-place', 'V28 EXV28-26：异地走账没说哪个地方 ⇒ missing-place');
        trip('missing-place', function () { return F.tick({ what: '粮价涨了' }).reason; });
        want('missing-what', 'V28 EXV28-26：异地走账没说发生了什么 ⇒ missing-what（不凭空编一件）');
        trip('missing-what', function () { return F.tick({ place: '码头' }).reason; });
        want('place-missing', 'V28 EXV28-26：这个世界里没有这个地点 ⇒ place-missing（要记野地得显式 force）');
        trip('place-missing', function () { return F.tick({ place: '不存在的码头', what: '粮价涨了' }).reason; });
        want('missing-target', 'V28 EXV28-27：问消息能不能到，却没说到哪 ⇒ missing-target');
        trip('missing-target', function () { return F.reach({ from: '码头' }).reason; });
        want('no-path', 'V28 EXV28-27：两地之间没记过路 ⇒ no-path（不替玩家补一条"反正能问到"）');
        trip('no-path', function () { return F.reach({ from: '码头', to: '山那边' }).reason; });
        want('no-account', 'V28 EXV28-26：换到一个从来没走过账的地方 ⇒ no-account（不拿世界总轮次冒充）');
        trip('no-account', function () { return F.read({ place: '冷清渡口' }).reason; });
        want('ticked', 'V28 EXV28-26：那边走了几轮并记账 ⇒ ticked');
        trip('ticked', function () { return F.tick({ place: '码头', what: '粮价涨了两成', rounds: 5, force: true }).reason; });
        want('ticked-no-store', 'V28 EXV28-26：没有提交面时如实说 ticked-no-store');
        trip('ticked-no-store', function () {
          const keepTx = WA.store.transact;
          try { WA.store.transact = undefined; return F.tick({ place: '码头', what: '补一句', force: true }).reason; }
          finally { WA.store.transact = keepTx; }
        });
        want('missing-scene', 'V28 EXV28-31：插曲没说这一段是什么 ⇒ missing-scene');
        trip('missing-scene', function () { return IL.open({ who: ['甲'], knows: ['船期'] }).reason; });
        want('missing-cast', 'V28 EXV28-31：插曲里一个人都没有 ⇒ missing-cast');
        trip('missing-cast', function () { return IL.open({ scene: '茶棚里等雨停', knows: ['船期'] }).reason; });
        want('missing-knows', 'V28 EXV28-31：没声明这场里的人知道什么 ⇒ missing-knows（否则第一句就可能越界）');
        trip('missing-knows', function () { return IL.open({ scene: '茶棚里等雨停', who: ['甲'] }).reason; });
        want('interlude-missing', 'V28 EXV28-31：往一段不存在的插曲里写 ⇒ interlude-missing');
        trip('interlude-missing', function () { return IL.line({ id: 'il_nope', text: '他把碗放下' }).reason; });
        want('missing-text', 'V28 EXV28-31：这一句没内容 ⇒ missing-text');
        trip('missing-text', function () { return IL.line({ id: 'il_nope' }).reason; });
        want('opened', 'V28 EXV28-31：插曲开戏 ⇒ opened');
        const il1 = IL.open({ scene: '茶棚里等雨停', who: ['甲', '乙'], knows: ['船期'], place: '茶棚' });
        trip('opened', function () { return il1.reason; });
        want('lined', 'V28 EXV28-31：写下一句（引用的事这场里都知道）⇒ lined');
        trip('lined', function () { return IL.line({ id: il1.id, text: '他说明早的船到岸', facts: ['船期'] }).reason; });
        want('leak', 'V28 EXV28-31：插曲里的人说出了他不可能知道的事 ⇒ leak 并指出是哪一条（认知边界必咬）');
        trip('leak', function () {
          const r = IL.line({ id: il1.id, text: '他知道那封信里写了什么', facts: ['玩家私信'] });
          return r.reason;
        });
        want('empty-interlude', 'V28 EXV28-31：一句没写的插曲不算发生过 ⇒ empty-interlude');
        trip('empty-interlude', function () {
          const r = IL.open({ scene: '码头边的空等', who: ['丁'], knows: ['风向'] });
          return IL.close({ id: r.id }).reason;
        });
        want('closed', 'V28 EXV28-31：收戏并说清"你不在场"⇒ closed');
        trip('closed', function () { return IL.close({ id: il1.id }).reason; });
        want('already-closed', 'V28 EXV28-31：同一段插曲收两次 ⇒ already-closed');
        trip('already-closed', function () { return IL.close({ id: il1.id }).reason; });
      } finally {
        put(function (d) { d.region = keepReg; d.chronicle = keepCh2; });
      }
    }
  }
// ── v2.524.0（V28 批二·续）：路径的三种答案与插曲的句数上限 ──
  {
    const F2 = WA.farAccount, IL2 = WA.interlude;
    const put2 = function (fn) {
      try {
        if (WA.store && typeof WA.store.transact === 'function') { WA.store.transact(fn, 'witness:v28b2'); return; }
      } catch (e) { /* 落回直接写 */ }
      try { fn(WA.store.get() || {}); } catch (e2) { /* 无 store */ }
    };
    if (F2 && IL2 && WA.store && typeof WA.store.get === 'function') {
      const d0 = WA.store.get() || {};
      const keepReg2 = d0.region, keepCh3 = d0.chronicle, keepWorld = d0.world;
      try {
        put2(function (d) {
          d.region = { places: [{ id: '茶棚', name: '茶棚' }], events: [] };
          d.world = d.world && typeof d.world === 'object' ? d.world : {};
          d.world.roads = [{ from: '码头', to: '茶棚' }, { from: '茶棚', to: '山那边' }];
          d.chronicle = [];
        });
        want('same-place', 'V28 EXV28-27：问的两头是同一个地方 ⇒ same-place（不必绕路）');
        trip('same-place', function () { return F2.reach({ from: '码头', to: '码头' }).reason; });
        want('road', 'V28 EXV28-27：两地之间记过一条路 ⇒ road（直达，一跳）');
        trip('road', function () { return F2.reach({ from: '码头', to: '茶棚' }).reason; });
        want('two-hops', 'V28 EXV28-27：没有直路但有一个已知中转 ⇒ two-hops 并点出经过哪里');
        trip('two-hops', function () { return F2.reach({ from: '码头', to: '山那边' }).reason; });
        want('lines-full', 'V28 EXV28-31：一段插曲的句数到上限 ⇒ lines-full（插曲不是长篇小说）');
        trip('lines-full', function () {
          const it = IL2.open({ scene: '雨停之前', who: ['甲'], knows: ['船期'] });
          let last = null;
          for (let i = 0; i < 14; i++) {
            last = IL2.line({ id: it.id, text: '第' + i + '个来回', facts: ['船期'] });
            if (last && last.reason === 'lines-full') return last.reason;
          }
          return last && last.reason;
        });
      } finally {
        put2(function (d) { d.region = keepReg2; d.chronicle = keepCh3; d.world = keepWorld; });
      }
    }
  }
// ── v2.524.0（V28 批三）：`letter-post`（信会迟到/丢/被截/能回）──
  {
    const LT = WA.letterPost;
    const putL = function (fn) {
      try {
        if (WA.store && typeof WA.store.transact === 'function') { WA.store.transact(fn, 'witness:v28c'); return; }
      } catch (e) { /* 落回直接写 */ }
      try { fn(WA.store.get() || {}); } catch (e2) { /* 无 store */ }
    };
    if (LT && WA.store && typeof WA.store.get === 'function') {
      const keepCh4 = (WA.store.get() || {}).chronicle;
      const keepRound4 = WA.store.get().evolution.round;
      try {
        putL(function (d) { d.chronicle = []; d.evolution.round = 0; });
        want('missing-from', 'V28 EXV28-32：信没说谁写的 ⇒ missing-from');
        trip('missing-from', function () { return LT.send({ to: '乙', content: '货到了' }).reason; });
        want('missing-to', 'V28 EXV28-32：信没说要送给谁 ⇒ missing-to');
        trip('missing-to', function () { return LT.send({ from: '甲', content: '货到了' }).reason; });
        want('sent', 'V28 EXV28-32：发信只写「在途」并给出到达轮次 ⇒ sent');
        const lt1 = LT.send({ from: '甲', to: '乙', content: '货已到南岸', delay: 3 });
        trip('sent', function () { return lt1.reason; });
        want('letter-missing', 'V28 EXV28-32：判一封不存在的信 ⇒ letter-missing');
        trip('letter-missing', function () { return LT.deliver({ id: 'lt_nope' }).reason; });
        want('too-early', 'V28 EXV28-32：还没到就判送到 ⇒ too-early（信不会瞬移）');
        trip('too-early', function () { return LT.deliver({ id: lt1.id, atRound: 0 }).reason; });
        want('arrived', 'V28 EXV28-32：到点判送到 ⇒ arrived');
        trip('arrived', function () { return LT.deliver({ id: lt1.id, atRound: 9 }).reason; });
        want('already-judged', 'V28 EXV28-32：同一封信判两次 ⇒ already-judged（v2.529.0 改名：原 already-arrived 与 freight 的死码撞名）');
        trip('already-judged', function () { return LT.deliver({ id: lt1.id, atRound: 9 }).reason; });
        want('replied', 'V28 EXV28-32：收到之后能回 ⇒ replied');
        putL(function (d) { d.evolution.round = 9; });
        trip('replied', function () { return LT.reply({ id: lt1.id, text: '知道了，等我回信' }).reason; });
        want('already-replied', 'V28 EXV28-32：同一封回两次 ⇒ already-replied');
        trip('already-replied', function () { return LT.reply({ id: lt1.id, text: '再回一次' }).reason; });
        want('lost', 'V28 EXV28-32：路上丢了 ⇒ lost（不假装送到）');
        putL(function (d) { d.evolution.round = 0; });
        const lt2 = LT.send({ from: '甲', to: '丙', content: '一封信', delay: 2 });
        trip('lost', function () { return LT.deliver({ id: lt2.id, atRound: 9, verdict: 'lost' }).reason; });
        want('intercepted', 'V28 EXV28-32：半路被截 ⇒ intercepted 并记下落在谁手里');
        const lt3 = LT.send({ from: '甲', to: '丁', content: '另一封信', delay: 2 });
        trip('intercepted', function () { return LT.deliver({ id: lt3.id, atRound: 9, verdict: 'intercepted', by: '驿丞' }).reason; });
        want('not-received', 'V28 EXV28-32：没收到就回信 ⇒ not-received（不凭空回）');
        const lt4 = LT.send({ from: '甲', to: '戊', content: '还在路上', delay: 4 });
        trip('not-received', function () { return LT.reply({ id: lt4.id, text: '收到' }).reason; });
      } finally {
        putL(function (d) { d.chronicle = keepCh4; d.evolution.round = keepRound4; });
      }
    }
  }
// ── v2.524.0（V28 批三·续）：拾回只给后果（EXV28-15）──
  {
    const TS2 = WA.threadSprout;
    const putC = function (fn) {
      try {
        if (WA.store && typeof WA.store.transact === 'function') { WA.store.transact(fn, 'witness:v28d'); return; }
      } catch (e) { /* 落回直接写 */ }
      try { fn(WA.store.get() || {}); } catch (e2) { /* 无 store */ }
    };
    if (TS2 && WA.store && typeof WA.store.get === 'function') {
      const keepCur = (WA.store.get() || {}).currents;
      try {
        putC(function (d) { d.currents = []; });
        want('still-live', 'V28 EXV28-15：线还开着就要「拾回」⇒ still-live（接着跟就行，不用回放）');
        trip('still-live', function () {
          const a = TS2.sprout({ source: { type: 'goal', ref: 'g_rec1' }, title: '还没去的码头', hook: '船今晚就走', ifIgnored: '船走了，货压在手里' });
          TS2.hook({ id: a.id });
          return TS2.recover({ id: a.id }).reason;
        });
        want('no-consequence', 'V28 EXV28-15：当初没写下「放着不管会怎样」⇒ no-consequence（现在补就是编事实）');
        trip('no-consequence', function () {
          const b = TS2.sprout({ source: { type: 'promise', ref: 'p_rec1' }, title: '没留后果的线', hook: '说了却没记' });
          TS2.drop({ id: b.id, force: true, reason: 'no-traction' });
          return TS2.recover({ id: b.id }).reason;
        });
        want('recovered', 'V28 EXV28-15：拾回只拿到后果，且明说不能回到那个岔口 ⇒ recovered');
        trip('recovered', function () {
          const c = TS2.sprout({ source: { type: 'trace', ref: 't_rec1' }, title: '放下的那条线', hook: '当时没去', ifIgnored: '那条船载的人再没回来' });
          TS2.drop({ id: c.id, force: true, reason: 'no-traction' });
          return TS2.recover({ id: c.id }).reason;
        });
      } finally {
        putC(function (d) { d.currents = keepCur; });
      }
    }
  }
  // ── v2.524.0（V28 批四）：承诺债可催 / 还清销账（EXV28-23）──
  //   验的是「催」与「销账」两件事各自的前置闸，不是记账本身（记账早由 v2.250 段咬住）：
  //   未到期催不得、死账催不得、没还清销不得、坏账无凭证销不得、销过不许再销。
  {
    const CL2 = WA.creditLedger;
    const putCl = function (fn) {
      try {
        if (WA.store && typeof WA.store.transact === 'function') { WA.store.transact(fn, 'witness:v28e'); return; }
      } catch (e) { /* 落回直接写 */ }
      try { fn(WA.store.get() || {}); } catch (e2) { /* 无 store */ }
    };
    if (CL2 && WA.store && typeof WA.store.get === 'function') {
      const keepCl = (WA.store.get() || {}).creditLedger;
      const t0 = 1700000000000;
      const DAY = 86400000;
      try {
        putCl(function (d) { d.creditLedger = {}; });
        want('too-early', 'V28 EXV28-23：没到期就去催 ⇒ too-early（提前打招呼不算催收）');
        const a = CL2.open({ borrower: '陈九', lender: '当铺', principal: 1000, days: 7, at: t0 });
        trip('too-early', function () { return CL2.dun(a.id, { at: t0 + DAY }).reason; });
        want('shortfall', 'V28 EXV28-23：还差着余额就要销账 ⇒ shortfall 并回欠额（不许把没还的账销掉）');
        const b = CL2.open({ borrower: '柳七', lender: '粮行', principal: 800, days: 2, at: t0 });
        trip('shortfall', function () { return CL2.settle(b.id, { at: t0 + 1000 }).reason; });
        want('weak-evidence', 'V28 EXV28-23：坏账销账不给凭证 ⇒ weak-evidence（不许静静消失）');
        const c = CL2.open({ borrower: '赵五', lender: '货栈', principal: 500, days: 2, at: t0 });
        CL2.writeOff(c.id, '人跑了');
        trip('weak-evidence', function () { return CL2.settle(c.id, { at: t0 + 3 * DAY }).reason; });
        want('missing', 'V28 EXV28-23：查无此据还去催/去销 ⇒ missing（不凭空生账）');
        trip('missing', function () { return CL2.dun('没有这张据', { at: t0 + 9 * DAY }).reason; });
        want('closed', 'V28 EXV28-23：销过账的据再销 ⇒ closed（销账只销一次）');
        const e = CL2.open({ borrower: '孙二', lender: '船头', principal: 400, days: 2, at: t0 });
        CL2.repay(e.id, { amount: 400, at: t0 + 1000 });
        CL2.settle(e.id, { at: t0 + 2000 });
        trip('closed', function () { return CL2.settle(e.id, { at: t0 + 3000 }).reason; });
        // 正面面（不设码）：催成功要留下「催过几次」的据 —— 回执不足即抛，门禁照红
        const f = CL2.open({ borrower: '周四', lender: '米铺', principal: 600, days: 1, at: t0 });
        const dun1 = CL2.dun(f.id, { at: t0 + 2 * DAY, round: 12, by: '米铺伙计' });
        if (!(dun1 && dun1.ok && dun1.dunned === 1 && dun1.overdueDays >= 1)) {
          throw new Error('催收回执不足：' + JSON.stringify(dun1));
        }
      } finally {
        putCl(function (d) { d.creditLedger = keepCl; });
      }
    }
  }
  // ── v2.524.0（V28 批四）：世界简报 —— 拼图板 / 一句话 / 安静 / 年表（EXV28-33~36）──
  {
    const putB = function (fn) {
      try {
        if (WA.store && typeof WA.store.transact === 'function') { WA.store.transact(fn, 'witness:v28f'); return; }
      } catch (e) { /* 落回直接写 */ }
      try { fn(WA.store.get() || {}); } catch (e2) { /* 无 store */ }
    };
    if (WA.worldBrief && WA.store && typeof WA.store.get === 'function') {
      const keepCh = (WA.store.get() || {}).chronicle;
      try {
        putB(function (d) { d.chronicle = []; });
        want('no-shards', 'V28 EXV28-33：一块碎片都没有就去开板 ⇒ no-shards（不是空板，是还没板）');
        trip('no-shards', function () { return WA.worldBrief.board().reason; });
        want('no-readings', 'V28 EXV28-34：一条记录都没有还想说「世界近况」⇒ no-readings（不许空话）');
        trip('no-readings', function () { return WA.worldBrief.oneLine().reason; });
        want('no-owner', 'V28 EXV28-36：年表条目说不出是谁做的 ⇒ no-owner（年表不收来路不明的条）');
        trip('no-owner', function () { return WA.worldBrief.record({ text: '城门口多了个摊子' }).reason; });
        want('not-happened', 'V28 EXV28-36：还没发生的事不许写进年表 ⇒ not-happened');
        trip('not-happened', function () {
          return WA.worldBrief.record({ owner: '陈九', text: '下个月要办的事', at: Date.now() + 86400000 }).reason;
        });
        want('ok-empty', 'V28 EXV28-35：0 条新增的回执码 ok-empty —— 安静是合法结果，不是错误');
        trip('ok-empty', function () { return WA.worldBrief.quiet({ rounds: 5 }).reason; });
        // 正面面（不设码）：0 条新增是合法结果，必须 quiet:true 且 ok-empty、不报错
        const q = WA.worldBrief.quiet({ rounds: 5 });
        if (!(q && q.ok && q.quiet === true && q.reason === 'ok-empty' && q.added === 0)) {
          throw new Error('安静没有成为合法结果：' + JSON.stringify(q));
        }
        // 正面面：碎片不够时缺块要显式写出来，且点名「能问谁」
        const HS2 = WA.hearsayLedger;
        if (HS2) {
          HS2.shard({ topic: '药铺夜里起火', text: '有人看见火光', dim: '目击' });
          const bd = WA.worldBrief.board({ topic: '药铺夜里起火' });
          const row = (bd.rows || [])[0];
          if (!(bd.ok && row && row.need > 0 && row.missing && row.verdict === 'not-yet')) {
            throw new Error('拼图板没把缺块写出来：' + JSON.stringify(bd));
          }
        }
        want('listed', 'V28 EXV28-36：年表收下一条（有 owner、已发生）的回执码 listed');
        trip('listed', function () { return WA.worldBrief.record({ owner: '船头老陈', text: '把西厢房抵了出去' }).reason; });
        // 正面面：年表收得进、读得回、owner 对得上
        const rec = WA.worldBrief.record({ owner: '柳七', text: '在码头盘下了半条船', year: 3 });
        const al = WA.worldBrief.almanac({ limit: 5 });
        const hit = (al.rows || []).filter(function (x) { return x.who === '柳七'; })[0];
        if (!(rec.ok && hit && hit.what === '在码头盘下了半条船')) {
          throw new Error('年表读不回自己收的条：' + JSON.stringify(al));
        }
        // 正面面：有记录之后一句话必须给 readings，且读数与句子同源
        const line = WA.worldBrief.oneLine();
        if (!(line.ok && line.readings && line.line.indexOf(String(line.readings.round)) >= 0)) {
          throw new Error('一句话与读数不同源：' + JSON.stringify(line));
        }
        // 面读数与设置：view / stat 读得出，getSettings / setSettings 改得进也改得回
        const wbKeep = WA.worldBrief.getSettings();
        WA.worldBrief.setSettings({ maxRows: 6 });
        const wbNow = WA.worldBrief.getSettings();
        WA.worldBrief.setSettings(wbKeep);
        const wbv = WA.worldBrief.view();
        const wbs = WA.worldBrief.stat();
        if (!(wbNow && wbNow.maxRows === 6 && wbv && typeof wbv.shards === 'number' && wbs && typeof wbs.boards === 'number')) {
          throw new Error('世界简报的面读数/设置面不通：' + JSON.stringify({ wbNow: wbNow, wbv: wbv, wbs: wbs }));
        }
      } finally {
        putB(function (d) { d.chronicle = keepCh; });
      }
    }
  }
  // ── v2.524.0（V28 批五）：预演对账 / 同案异读（EXV28-21 / EXV28-24）──
  //   两个函数都只**读**已发生的账：预演对账不改写真跑结果，同案异读不替不在场的人说话。
  {
    const putE = function (fn) {
      try {
        if (WA.store && typeof WA.store.transact === 'function') { WA.store.transact(fn, 'witness:v28g'); return; }
      } catch (e) { /* 落回直接写 */ }
      try { fn(WA.store.get() || {}); } catch (e2) { /* 无 store */ }
    };
    if (WA.rehearsal && typeof WA.rehearsal.settle === 'function') {
      want('missing-preview', 'V28 EXV28-21：拿一条不存在的预览去对账 ⇒ missing-preview（预演不是保证）');
      trip('missing-preview', function () { return WA.rehearsal.settle('没有这条预览', { done: 2 }).reason; });
    }
    if (WA.pathEcho && typeof WA.pathEcho.bystanders === 'function' && WA.store && typeof WA.store.get === 'function') {
      const keepPeople = (WA.store.get() || {}).people;
      try {
        const mk = function (name, did) {
          return { name: name, life: { pathEchoes: [{ decisionId: did, decision: '他当时选择了沉默',
            expectedPayoff: { reputation: 1 }, actualCost: { trust: -1 }, actualOutcome: '被记恨' }] } };
        };
        putE(function (d) { d.people = [mk('甲', 'dec_1'), mk('乙', 'dec_1'), { name: '丙', life: { pathEchoes: [] } }]; });
        // 正面面：两人各自读得出来 ⇒ 两个视角、各自带来源；第三人没这条账 ⇒ 只进 blind，不替他说话
        const r2 = WA.pathEcho.bystanders('dec_1');
        if (!(r2 && r2.ok && r2.count === 2 && r2.enough === true && r2.blind.length === 1 && r2.rows[0].source)) {
          throw new Error('同案异读没给出两个视角：' + JSON.stringify(r2));
        }
        putE(function (d) { d.people = [mk('甲', 'dec_2')]; });
        // 正面面：只有一个视角时必须如实说「不够」，不许把一个人的解读说成「大家都这么想」
        const r1 = WA.pathEcho.bystanders('dec_2');
        if (!(r1 && r1.ok && r1.count === 1 && r1.enough === false)) {
          throw new Error('单视角被说成了多方回响：' + JSON.stringify(r1));
        }
      } finally {
        putE(function (d) { d.people = keepPeople; });
      }
    }
  }
  // ── v2.524.0（OPV28 组一~六）：六台治理面的可执行见证 ──
  //   一律**不新造码**：全部撞现场已有的码（conflict / missing-fields / no-path / leak /
  //   shortfall / weak-evidence / closed / permission-denied / too-few / stale / missing），
  //   正面面用不设码的断言（读数对不上就抛，门禁照红）。
  {
    const putG = function (fn) {
      try {
        if (WA.store && typeof WA.store.transact === 'function') { WA.store.transact(fn, 'witness:opv28'); return; }
      } catch (e) { /* 落回直接写 */ }
      try { fn(WA.store.get() || {}); } catch (e2) { /* 无 store */ }
    };
    if (WA.store && typeof WA.store.get === 'function') {
      const keepP = (WA.store.get() || {}).people;
      const keepC = (WA.store.get() || {}).chronicle;
      try {
        putG(function (d) {
          d.people = [{ name: '阿禾', knows: ['井水发苦'], belongings: { 盐: 2 } },
            { name: '外人', knows: [], belongings: {} }];
        });
        // 组一：叙事优先预设不许关叙事面
        want('conflict', 'OPV28-01：预设名单里出现叙事面 ⇒ conflict（叙事优先不许把叙事本身关掉）');
        trip('conflict', function () { return WA.narrativePreset.apply({ narrow: ['offstageQueue'] }).reason; });
        // 组一：契约缺必答字段要点名
        want('missing-fields', 'OPV28-02：契约必答 6 字段缺项 ⇒ missing-fields 并点名');
        trip('missing-fields', function () { return WA.narrativePreset.check({ 谁: '阿禾' }).reason; });
        // 组二：说不出依据的动作 = 猜的
        want('weak-evidence', 'OPV28-07：这轮谁动了却给不出依据 ⇒ weak-evidence（不拿「大概会」凑数）');
        trip('weak-evidence', function () {
          return WA.worldLoopLog.logRound({ moves: [{ who: '阿禾', basis: '' }] }).reason;
        });
        // 组二：查无此账就说不出依据
        want('causal-absent', 'OPV28-09：结算依据对不上账 ⇒ causal-absent（不套话）');
        trip('causal-absent', function () { return WA.worldLoopLog.why('没有这条账').reason; });
        // 组三：离线不给轮数就没法分批
        want('missing-fields', 'OPV28-15：离线预算不给轮数 ⇒ missing-fields'); 
        // 组四：人不能瞬移 / 不在场不能知道 / 东西不会凭空多
        want('no-path', 'OPV28-19：跨地点既没路也没花时间 ⇒ no-path（人不能瞬移）');
        trip('no-path', function () { return WA.continuityGuard.position({ who: '阿禾', from: '码头', to: '城里' }).reason; });
        want('leak', 'OPV28-20：不在场也没听过就说 ⇒ leak 并点名事实');
        trip('leak', function () { return WA.continuityGuard.knowledge({ who: '外人', fact: '井水发苦' }).reason; });
        want('shortfall', 'OPV28-21：凭空多出来的东西说不出从谁来 ⇒ shortfall');
        trip('shortfall', function () { return WA.continuityGuard.items({ who: '阿禾', item: '盐', delta: 1 }).reason; });
        want('weak-evidence', 'OPV28-22：关系一次跳太多又没事件 ⇒ weak-evidence');
        trip('weak-evidence', function () { return WA.continuityGuard.relation({ who: '阿禾', target: '外人', delta: 30 }).reason; });
        // 组五：危险操作没确认就拒收 / 没标过就撤不回
        want('permission-denied', 'OPV28-28：删档没二次确认 ⇒ permission-denied（确认后再来）');
        trip('permission-denied', function () { return WA.controllability.confirm({ op: 'delete-save' }).reason; });
        want('missing', 'OPV28-26：没 mark 就 rollback ⇒ missing（撤不回不装作撤了）');
        trip('missing', function () {
          putG(function (d) { d.roundMark = null; });
          return WA.controllability.rollback({}).reason;
        });
        // 组六：三个选项后果一样 = 一个选项
        want('too-few', 'OPV28-35：三个选项后果差集为空 ⇒ too-few（这其实是一个选项）');
        trip('too-few', function () {
          return WA.storyRhythm.options([{ text: '去', consequence: { 钱: -1 } },
            { text: '不去', consequence: { 钱: -1 } }, { text: '等等', consequence: { 钱: -1 } }]).reason;
        });
        // 正面面：总闸只折世界状态类，场景一条不折
        const g = WA.narrativePreset.gate([
          { source: '世界', content: '世界状态：' + '甲'.repeat(120) },
          { source: '场景', content: '你在药铺门口' }
        ]);
        if (!(g && g.ok && g.folded === true && g.sceneKept === 1 && g.line)) {
          throw new Error('总闸没折世界状态类或把场景折了：' + JSON.stringify(g));
        }
        // 正面面：信息释放单轮 ≤ 上限，其余延后不丢
        const rl = WA.storyRhythm.release(['甲', '乙', '丙', '丁', '戊']);
        if (!(rl && rl.ok && rl.released.length === 3 && rl.deferred === 2)) {
          throw new Error('信息释放节奏没按上限放：' + JSON.stringify(rl));
        }
        // 正面面：安静是合法结果（静默许可）
        putG(function (d) { d.chronicle = []; });
        const sl = WA.narrativePreset.silence({ rounds: 5 });
        if (!(sl && sl.ok && sl.quiet === true && sl.line)) {
          throw new Error('静默许可没把「没事」说成合法结果：' + JSON.stringify(sl));
        }
        // 正面面：可关性只报真能关的源
        const off = WA.controllability.offable();
        if (!(off && off.ok && off.total >= 10 && off.offableCount >= 1)) {
          throw new Error('可关性读数不对：' + JSON.stringify(off));
        }
      } finally {
        putG(function (d) { d.people = keepP; d.chronicle = keepC; });
      }
    }
  }
  // ── V28 重复处置统一码（v2.529.0 改名）───────────────────────────────
  //   原来八处（loose-ends / world-bounds / posthumous×3 / reputation-after /
  //   livelihood / exit-rite）都写 'already'，与 success 侧的 coordinate /
  //   world-blueprint / world-seed 撞名 —— 一个码名只能落一面（success 与 reject
  //   同时命中时 audit 报 missing/stale 一对），故拒收侧改 'already-handled'。
  //   这里补一条真见证：本码此前既无见证也无专锁 —— 面外清单静默落后就是这么来的。
  want('already-handled', 'V28 重复处置统一码：这条已交代 / 世界已定住 / 遗物已归人 ⇒ already-handled（「already」只留在 success 面）');
  try {
    if (WA.worldBounds && typeof WA.worldBounds.pause === 'function') {
      WA.worldBounds.pause({ by: '玩家' });
      trip('already-handled', function () { return WA.worldBounds.pause({ by: '玩家' }).reason; });
    }
  } catch (e) { /* 引擎缺席或调用抛错 ⇒ 后面的 missing 会如实点名，不在这里吞掉 */ }
  // ── v2.529.0（缝 A 批）：api-vault 的「这环境用不了」必须明说 ──────────────
  //   病：密钥库在**非安全上下文**（无 indexedDB / isSecureContext / crypto.subtle）里
  //   什么也做不了。若那一支只返回 `{}`，调用方分不清「没有密钥」与「这个浏览上下文根本
  //   没有这个能力」—— 前者该回落，后者该提示用户换上下文。所以 prime() 明说原因。
  //   见证形态：本进程天然就是那种上下文（无 indexedDB）⇒ 真调一次即可跑出该码；
  //   prime 是 async，故走 tripAsync（同步推进已 settled 的 Promise，见上方机制说明）。
  if (WA.apiVault && typeof WA.apiVault.prime === 'function') {
    want('not-secure-context', 'api-vault：非安全上下文时拒绝预热并明说原因（不是静默空结果）');
    tripAsync('not-secure-context', function () { return WA.apiVault.prime(['witness']); });
  }
  // ── v2.542.6（叙事脊柱 L1–L4）：九个内联码的见证 ─────────────────────────
  //   为什么补在这里而不是“跑一遍专锁就算”：四把专锁测的是**本模块行为**，
  //   而本台账要的是「这个码能不能从真 API 跑出来」。两者不是同一件事 ——
  //   专锁全绿而码面无归属，说明码是内部路径的副产品、没人验过它跑得出来。
  //   全程只读：设置项用完即关，世界只造一个一次性的 p_w2546（不删是因为
  //   store 的删人路径本身有判据面，为一条见证去改世界不值得）。
  if (WA.sceneIntent && typeof WA.sceneIntent.compose === 'function') {
    want('no-agenda', '本幕：排期 / 延后 / 超编三档都空 ⇒ 如实报没有议程（不编一条出来）');
    trip('no-agenda', function () {
      const keep = WA.director && WA.director.rank;
      try {
        WA.director = WA.director || {};
        WA.director.rank = function () { return { ok: true, round: 1, picked: [], deferred: [], suppressed: [] }; };
        WA.sceneIntent.setSettings({ enabled: true });
        return WA.sceneIntent.compose().reason;
      } finally { if (WA.director) WA.director.rank = keep; }
    });
    want('none-developing', '本幕：伏笔表在、但没有 developing 的一条 ⇒ 点名（不当成“有回收”）');
    tripDeep('none-developing', function () {
      const keep = WA.director && WA.director.rank;
      try {
        WA.director = WA.director || {};
        WA.director.rank = function () { return { ok: true, round: 1, picked: [{ kind: 'foreshadow', who: '', what: '见证', bucket: 'foreshadow', why: 'w' }], deferred: [], suppressed: [] }; };
        WA.store.transact(function (d) { d.memory = d.memory || {}; d.memory.foreshadows = []; });
        return WA.sceneIntent.compose();
      } finally { if (WA.director) WA.director.rank = keep; }
    });
    WA.sceneIntent.setSettings({ enabled: false });
  }
  if (WA.arcPhase && typeof WA.arcPhase.phase === 'function') {
    want('no-tension', '弧线：张力算不出 ⇒ ok:false + no-tension（不猜一个段位）');
    trip('no-tension', function () {
      const keep = WA.plotGauge && WA.plotGauge.tension;
      try {
        WA.arcPhase.setSettings({ enabled: true });
        WA.plotGauge = WA.plotGauge || {};
        WA.plotGauge.tension = function () { return { ok: false, reason: 'no-signal' }; };
        return WA.arcPhase.phase().reason;
      } finally { if (WA.plotGauge) WA.plotGauge.tension = keep; }
    });
    WA.arcPhase.setSettings({ enabled: false });
  }
  if (WA.injectTier && typeof WA.injectTier.observe === 'function') {
    want('apply-not-implemented', '注入分档：mode=apply 本版未实现 ⇒ 明说拒绝（不静默当 shadow 跑）');
    trip('apply-not-implemented', function () {
      try {
        WA.injectTier.setSettings({ enabled: true, mode: 'apply' });
        return WA.injectTier.observe([]).reason;
      } finally { WA.injectTier.setSettings({ enabled: false, mode: 'shadow' }); }
    });
    want('empty-scene', '注入分档：场景实体一个都取不到 ⇒ 点名（不得在空场景上假装有焦点）');
    tripDeep('empty-scene', function () {
      const keep = WA.sceneNarrative && WA.sceneNarrative.currentScene;
      try {
        WA.injectTier.setSettings({ enabled: true, mode: 'shadow' });
        WA.sceneNarrative = WA.sceneNarrative || {};
        WA.sceneNarrative.currentScene = function () { return {}; };
        return WA.injectTier.observe([{ source: '世界状态', content: '见证' }]);
      } finally {
        if (WA.sceneNarrative) WA.sceneNarrative.currentScene = keep;
        WA.injectTier.setSettings({ enabled: false, mode: 'shadow' });
      }
    });
  }
  if (WA.characterDrive && typeof WA.characterDrive.derive === 'function') {
    want('no-such-person', '人物驱动力：查的人不在册 ⇒ 如实报 no-such-person（不凭空造一个）');
    trip('no-such-person', function () { return WA.characterDrive.derive('p_w2546_ghost').reason; });
    want('no-field', '人物驱动力：画像没有 intent / 边界 ⇒ 逐项点名 no-field（fear 更没有）');
    tripDeep('no-field', function () {
      WA.store.transact(function (d) { d.people = d.people || {}; d.people.p_w2546 = { name: '见证甲' }; });
      return WA.characterDrive.derive('p_w2546');
    });
    want('no-line', '底线判据：画像没有底线 ⇒ 如实报 no-line（不把“想活”当底线）');
    trip('no-line', function () {
      WA.characterDrive.setSettings({ enabled: true });
      return WA.characterDrive.touchesLine('p_w2546', '随便什么').reason;
    });
    want('no-text', '底线判据：文本为空 ⇒ no-text（空文本永不命中）');
    trip('no-text', function () {
      // 必须先有底线才到得了这一支：引擎的判据顺序是 no-line → no-text
      //   （没有底线时连「文本比什么」都无从谈起）⇒ 先给这条画像补一条边界。
      WA.store.transact(function (d) { d.people.p_w2546.behaviorBoundaries = '不出卖朋友'; });
      return WA.characterDrive.touchesLine('p_w2546', '').reason;
    });
    WA.characterDrive.setSettings({ enabled: false });
  }
  // ── v2.542.18：time-ledger「正文时间」读面的三种「读不到」 ──────────────────
  //   这四个码不是世界语义上的拒绝，而是**读面状态**：拿不到楼层 / 正文真没写锚点 /
  //   storyclock 未装载 / 总开关关着。它们必须**能跑出来**（否则用户看到 unknown 时无从归因，
  //   而「算不出来」与「本来就没有」正是本仓纪律要分开的两件事），故进见证，不列死表。
  want('no-messages', 'timeLedger.read：拿不到楼层（宿主未就绪）⇒ no-messages，不塌成「正文没写」');
  trip('no-messages', function () {
    const saved = WA.mainWin;
    WA.mainWin = {};
    try { return WA.timeLedger.read().story.reason; } finally { WA.mainWin = saved; }
  });
  want('no-stamp', 'timeLedger.read：扫过楼层但正文没有时间标签 ⇒ no-stamp（扫了几层也报出来）');
  trip('no-stamp', function () {
    const saved = WA.mainWin;
    WA.mainWin = { SillyTavern: { getContext: function () { return { chat: [{ mes: '没有标签的正文' }] }; } } };
    try { return WA.timeLedger.read().story.reason; } finally { WA.mainWin = saved; }
  });
  want('no-storyclock', 'timeLedger.read：storyclock 未装载 ⇒ no-storyclock（缺依赖，不是「没写」）');
  trip('no-storyclock', function () {
    const savedWin = WA.mainWin, savedSc = WA.storyclock;
    WA.mainWin = { SillyTavern: { getContext: function () { return { chat: [{ mes: 'x' }] }; } } };
    WA.storyclock = {};
    try { return WA.timeLedger.read().story.reason; }
    finally { WA.storyclock = savedSc; WA.mainWin = savedWin; }
  });
  want('storyclock-disabled', 'timeLedger.read：storyclock 总开关关 ⇒ storyclock-disabled（注桩没开，回读也不算）');
  trip('storyclock-disabled', function () {
    const savedWin = WA.mainWin, savedSc = WA.storyclock, savedRead = WA.storyclock.readLatest;
    WA.mainWin = { SillyTavern: { getContext: function () { return { chat: [{ mes: 'x' }] }; } } };
    WA.storyclock.readLatest = function () { return { ok: false, reason: 'disabled' }; };
    try { return WA.timeLedger.read().story.reason; }
    finally { WA.storyclock.readLatest = savedRead; WA.storyclock = savedSc; WA.mainWin = savedWin; }
  });
  // ── v2.542.20：narrativeDeduction.compensateStall 的包装层结论码 ──
  //   引擎本身未到滞留阈值时返 null（不是一个码），而路由层必须给一个能读的结论：
  //   「还没到线」与「现场没有死胡同」是两回事，不能同一个回返值说完。
  want('below-threshold', 'narrativeDeduction.compensateStall：未到滞留阈值 ⇒ 结构化 below-threshold（不是「没有死胡同」）');
  trip('below-threshold', function () {
    const R = WA.actionDesk && WA.actionDesk.ROUTES ? WA.actionDesk.ROUTES['narrativeDeduction.compensateStall'] : null;
    if (typeof R !== 'function') return null;
    const r = R({ unresolvedRounds: 0 });
    return r && r.reason;
  });
  // ── v2.583.0（R254）：服装穿着状态机 + 外貌标记/动态升级的九个新码 ──
  //   口径同 U2：新增的公开失败归因**必须带可执行见证**，不许靠基线养着。
  //   两个 `ok:true` 的码（first-establish / allowed）也登记：`canChange` 是前置询问口，
  //   「首次建立」与「准了」是它唯一能给出的两个放行理由，读不到就分不出「准了」与「没问」。
  {
    const AS = WA.attireState;
    if (AS && typeof AS.establish === 'function') {
      // 前序见证可能把开关关过；on 才有后面的路径（DEF.enabled 本就是 true）
      if (typeof AS.setSettings === 'function') AS.setSettings({ enabled: true });
      if (typeof AS.reset === 'function') AS.reset();
      const W1 = '__witness_attire_R254';
      want('unknown', 'R254 attire-state：对未建档的角色 read/update/crop ⇒ unknown（不凭空造一份衣服）');
      trip('unknown', function () { return AS.read(W1).reason; });

      want('first-establish', 'R254 attire-state：canChange 时该角色还没有服装 ⇒ first-establish（首次建立本就不需换装理由）');
      trip('first-establish', function () { return AS.canChange({ who: W1 }).reason; });

      want('continuity-lock', 'R254 attire-state：已有一套时换装不带六理由之一 ⇒ continuity-lock（连续性锁，不自动顶掉）');
      trip('continuity-lock', function () {
        AS.establish({ who: W1, items: { top: '交领衫' }, palette: { main: '靛' }, outfitStyle: '士人' });
        return AS.establish({ who: W1, items: { top: '短打' }, palette: { main: '靛' }, outfitStyle: '士人' }).reason;
      });

      want('allowed', 'R254 attire-state：已建档 + 换装理由在六理由内 ⇒ allowed（前置询问与 establish 同口径）');
      trip('allowed', function () { return AS.canChange({ who: W1, reason: 'wardrobe-change' }).reason; });

      want('style-drift', 'R254 attire-state：换装时主色与版型双双不继承 ⇒ style-drift（风格防漂移）');
      trip('style-drift', function () {
        return AS.establish({ who: W1, reason: 'wardrobe-change', items: { top: '劲装' },
          palette: { main: '朱' }, outfitStyle: '武人' }).reason;
      });

      want('bad-cause-kind', 'R254 attire-state：update 的 cause kind 不在 action/env/posture/time 内 ⇒ bad-cause-kind');
      trip('bad-cause-kind', function () {
        return AS.update({ who: W1, cause: '风起', kind: 'magic', state: { hem: 'swaying' } }).reason;
      });

      want('bad-view', 'R254 attire-state：crop 的视角不在六档内 ⇒ bad-view（视角裁剪不静默退化）');
      trip('bad-view', function () { return AS.crop({ who: W1, view: 'top-down' }).reason; });

      // v2.584.0（引擎深度）：原因必须解释得了它改的键 —— 「坐着把衣服淋湿」这类
      //   「有 cause 但原因说不通」的变更，此前能过（只校验 cause 存在）。
      want('cause-scope', 'R584 attire-state：cause 的类别解释不了被改的键（姿态改整洁度）⇒ cause-scope');
      trip('cause-scope', function () {
        return AS.update({ who: W1, cause: '坐下', kind: 'posture', state: { cleanliness: 'rain-worn' } }).reason;
      });

      // 收尾：见证留下的服装不留给后续节（本锁从不靠顺序活着）
      if (typeof AS.reset === 'function') AS.reset();
    }
    const AP = WA.appearance;
    if (AP && typeof AP.register === 'function') {
      if (typeof AP.setSettings === 'function') AP.setSettings({ enabled: true });
      const A1 = '__witness_appearance_R254';
      want('bad-upgrade-cause', 'R254 appearance：动态升级原因不在三因白名单内 ⇒ bad-upgrade-cause');
      trip('bad-upgrade-cause', function () {
        return AP.register(A1, 'B', { cover: { L1: 4, L2: 3, L3: 3, L4: 2 }, upgrade: 'because-i-say-so' }).reason;
      });

      // v2.585.0（R261）：名单级拒收 —— 两个码各答一件事：名单外（表里没这处）/ 名单内但该级必盖项没盖。
      //   与 missing-coverage（数字不够）分立：那个答「项数不够」，这两个答「哪一处不对」。
      want('unknown-item', 'R585 appearance：子项 id 不在四层名单内（或挂错层）⇒ unknown-item（不按 id 全局认账）');
      trip('unknown-item', function () {
        if (typeof AP.setSettings === 'function') AP.setSettings({ enabled: true });
        return AP.register('__witness_appearance_R261_a', 'B', { items: { L1: ['eye-shape', 'tail'], L2: [], L3: [], L4: [] } }).reason;
      });

      want('missing-item', 'R585 appearance：给了名单但该级必盖项没盖全 ⇒ missing-item（带中文名，人能读懂缺哪处）');
      trip('missing-item', function () {
        if (typeof AP.setSettings === 'function') AP.setSettings({ enabled: true });
        return AP.register('__witness_appearance_R261_b', 'B', {
          items: { L1: ['eye-shape', 'eye-color', 'brow', 'nose'], L2: ['neck'], L3: [], L4: [] } }).reason;
      });

      want('downgrade-coverage', 'R254 appearance：升级那次把已登记的层覆盖数改小 ⇒ downgrade-coverage（不得推翻已有描写）');
      trip('downgrade-coverage', function () {
        AP.register(A1, 'B', { cover: { L1: 4, L2: 3, L3: 3, L4: 2 } });
        // 同一人走 rescan + 升级原因，但 L2 从 3 掉到 1 ⇒ 必须在缩水处拒收
        return AP.register(A1, 'B', { mode: 'rescan', upgrade: 'substantive-interaction',
          cover: { L1: 4, L2: 1, L3: 3, L4: 2 } }).reason;
      });
    }
  }
  // ── v2.588.0（R264 / MAP-4）：底图生成器的「素材不够」拒收码 ──
  //   这一条是**用户面最常遇到**的失败：世界书没读/没勾选，或条目里根本没地名。
  //   它必须能真跑出来 —— 否则面板上那句「补几条带地名的设定」永远是理论。
  {
    const MG = WA.mapGenerator;
    if (MG && typeof MG.generate === 'function') {
      const keepFp = WA.mapEditor && typeof WA.mapEditor.fingerprint === 'function' ? WA.mapEditor.fingerprint() : null;
      want('no-place-names', '底图生成：有素材但抽不出地名（如实报，不凭空造图）');
      trip('no-place-names', function () {
        return MG.generate({ texts: ['这里只有天气和心情，没有一处地名。'] }).reason;
      });
      // 见证面不许留状态：文档指纹必须原样（no-place-names 在 newDoc 之前就返回了）
      if (WA.mapEditor && typeof WA.mapEditor.fingerprint === 'function') {
        const now = WA.mapEditor.fingerprint();
        if (keepFp !== null && now !== keepFp) {
          throw new Error('见证副作用：no-place-names 改变了文档指纹（应零污染）');
        }
      }
    }
  }
  // ── v2.587.0（R263 / MAP-3）：地图编辑模型的拒收面 ──
  //   编辑类引擎第一次进码表。为什么逐条见证而不塞进 base：这些码全是**公开失败归因**
  //   （「为什么不让我改」），模型与面板都要读；不给见证就等于让门禁替我们说「没人会跑到」。
  //   收尾把底图与设置原样放回（见证面不许留状态给后面的节）。
  {
    const ME = WA.mapEditor;
    if (ME && typeof ME.apply === 'function') {
      const keepDoc = ME.exportJSON();
      const keepSet = ME.getSettings();
      try {
        ME.importJSON({ width: 1000, height: 1000, terrains: [], regions: [], subs: [], pois: [], roads: [] });

        want('undo-empty', '地图编辑：还没改过就撤销');
        trip('undo-empty', function () { return ME.undo().reason; });
        want('redo-empty', '地图编辑：没有可重做的编辑');
        trip('redo-empty', function () { return ME.redo().reason; });

        want('bad-layer', '地图编辑：往不存在的图层加面');
        trip('bad-layer', function () { return ME.apply({ op: 'addPoly', layer: 'pois', name: 'x', points: [[0, 0], [1, 0], [1, 1]] }).reason; });
        want('bad-points', '地图编辑：坐标不是数');
        trip('bad-points', function () { return ME.apply({ op: 'addPoly', layer: 'subs', name: 'x', points: [[0, 0], [1, 'a'], [1, 1]] }).reason; });
        want('need-3-points', '地图编辑：两点画不出面');
        trip('need-3-points', function () { return ME.apply({ op: 'addPoly', layer: 'subs', name: 'x', points: [[0, 0], [10, 0]] }).reason; });
        want('degenerate', '地图编辑：三点共线，面积为零');
        trip('degenerate', function () { return ME.apply({ op: 'addPoly', layer: 'subs', name: 'x', points: [[0, 0], [1, 1], [2, 2]] }).reason; });
        want('bad-size', '地图编辑：拖框尺寸为负');
        trip('bad-size', function () { return ME.apply({ op: 'addRect', layer: 'subs', name: 'x', x: 0, y: 0, w: -5, h: 5 }).reason; });
        want('need-2-points', '地图编辑：单点画不出路');
        trip('need-2-points', function () { return ME.apply({ op: 'addRoad', name: 'x', points: [[0, 0]] }).reason; });
        want('bad-width', '地图编辑：路宽为零');
        trip('bad-width', function () { return ME.apply({ op: 'addRoad', name: 'x', points: [[0, 0], [1, 1]], width: 0 }).reason; });
        want('bad-class', '地图编辑：未知道路等级');
        trip('bad-class', function () { return ME.apply({ op: 'addRoad', name: 'x', points: [[0, 0], [1, 1]], class: 'runway' }).reason; });

        const poly = ME.apply({ op: 'addRect', layer: 'subs', name: '见证地块', x: 100, y: 100, w: 40, h: 40 });
        const poi = ME.apply({ op: 'addPoi', name: '见证点', x: 120, y: 120 });
        want('bad-index', '地图编辑：顶点下标越界');
        trip('bad-index', function () { return ME.apply({ op: 'setVertex', id: poly.id, index: 99, pt: [1, 1] }).reason; });
        want('too-many-points', '地图编辑：顶点数超过上限');
        trip('too-many-points', function () {
          ME.setSettings({ maxVertices: 8 });
          const pts = [];
          for (let i = 0; i < 10; i++) pts.push([i * 10, (i % 2) ? 50 : 0]);
          const r = ME.apply({ op: 'addPoly', layer: 'subs', name: 'x', points: pts });
          ME.setSettings({ maxVertices: keepSet.maxVertices });
          return r.reason;
        });
        want('too-few-points', '地图编辑：删到画不成面');
        trip('too-few-points', function () {
          ME.apply({ op: 'deleteVertex', id: poly.id, index: 0 });
          return ME.apply({ op: 'deleteVertex', id: poly.id, index: 0 }).reason;
        });
        want('no-such-entity', '地图编辑：改一个不存在的对象');
        trip('no-such-entity', function () { return ME.apply({ op: 'move', id: 'nope', dx: 1, dy: 1 }).reason; });
        want('not-a-path', '地图编辑：对 POI 拖顶点');
        trip('not-a-path', function () { return ME.apply({ op: 'setVertex', id: poi.id, index: 0, pt: [1, 1] }).reason; });
        want('noop', '地图编辑：位移为零（那不算一次编辑）');
        trip('noop', function () { return ME.apply({ op: 'move', id: poi.id, dx: 0, dy: 0 }).reason; });
        want('bad-distance', '地图编辑：贴合距离为零');
        trip('bad-distance', function () { return ME.apply({ op: 'snapToRoad', id: poly.id, maxDist: 0 }).reason; });
        want('no-roads', '地图编辑：一张没有路的图上贴路');
        trip('no-roads', function () { return ME.apply({ op: 'snapToRoad', id: poly.id, maxDist: 10 }).reason; });
        ME.apply({ op: 'addRoad', name: '远路', points: [[900, 900], [950, 950]] });
        want('no-road-nearby', '地图编辑：附近没有可贴的路');
        trip('no-road-nearby', function () { return ME.apply({ op: 'snapToRoad', id: poly.id, maxDist: 5 }).reason; });
        want('no-region', '地图编辑：重算归属时那点不在任何区内');
        trip('no-region', function () { return ME.apply({ op: 'reassign', id: poi.id }).reason; });
        const reg = ME.apply({ op: 'addPoly', layer: 'regions', name: '见证区', points: [[90, 90], [200, 90], [200, 200], [90, 200]] });
        want('not-assignable', '地图编辑：给主区本身重算归属');
        trip('not-assignable', function () { return ME.apply({ op: 'reassign', id: reg.id }).reason; });
        want('bad-point', '地图编辑：点查询的坐标不是数');
        trip('bad-point', function () { return ME.at('x', 1).reason; });
        want('unresolved-endpoint', '地图编辑：量距两端有一个名字在图上找不到');
        trip('unresolved-endpoint', function () { return ME.span('__图上没有甲__', '__图上没有乙__').reason; });
        want('schema-too-new', '地图编辑：更高 schema 一律不接');
        trip('schema-too-new', function () { return ME.importJSON({ format: 'worldaxis-map', schema: 9, width: 10, height: 10 }).reason; });
        want('import-rejected-entities', '地图编辑：有实体坏掉就整次拒收');
        trip('import-rejected-entities', function () { return ME.importJSON({ width: 10, height: 10, roads: [{ name: 'x', points: [[0, 0]] }] }).reason; });
      } finally {
        ME.setSettings(keepSet);
        if (keepDoc) { try { ME.importJSON(keepDoc); } catch (e2) { /* 还原失败不许掩盖真判据 */ } }
      }
    }
  }
  // ── v2.588.0（R264 / EXP-9b）：继承比例表的非法输入 ──
  //   `invalid-shares` 是一条**用户面会真撞上**的码：比例表里把「张三」写成「张叁」。
  //   它必须拒收并**点名那个人** —— 否则钱照样分完，账上一点痕迹都没有。
  //   见证要真跑，所以本块临时播两个人物 + 一个单位，末尾无条件还原（与 MAP-3/MAP-4 同规）。
  {
    const F = WA.family;
    if (F && typeof F.inherit === 'function' && WA.store && WA.store.transact) {
      const people = ['p_rs甲', 'p_rs乙'];
      const unitName = '见证比例单位';
      let uid = null;
      try {
        WA.store.transact(function (d) {
          d.people = d.people || {};
          d.people['p_rs甲'] = { id: 'p_rs甲', name: 'rs甲', resources: { 金币: 10 }, updatedAt: 1 };
          d.people['p_rs乙'] = { id: 'p_rs乙', name: 'rs乙', resources: {}, updatedAt: 1 };
          return true;
        }, 'reject:shares-seed');
        const u = F.createUnit({ name: unitName, type: '合伙', by: 'rs甲' });
        uid = u && u.ok ? u.id : null;
        if (uid) F.addMember(uid, 'rs乙', '成员');
      } catch (e) { uid = null; }
      try {
        if (uid) {
          want('invalid-shares', '继承：比例表里写了非继承人的名字（写错名字不许静默少分）');
          trip('invalid-shares', function () {
            const sh = {};
            sh['rs乙'] = 1;
            sh['查无此人'] = 1;
            return F.inherit(uid, 'rs甲', ['rs乙'], '见证：写错名字', sh).reason;
          });
        }
      } finally {
        try {
          WA.store.transact(function (d) {
            people.forEach(function (k) { if (d.people) delete d.people[k]; });
            if (d.family && Array.isArray(d.family.units)) {
              d.family.units = d.family.units.filter(function (x) { return x.name !== unitName; });
            }
            return true;
          }, 'reject:shares-restore');
        } catch (e2) { /* 还原失败不许掩盖真判据 */ }
      }
    }
  }

  // ── v2.589.0（R264 / CFG-1）：设置面总账台的四条拒收码 ──
  //   这四条都是**用户面会真撞上**的，不是为凑数造的：
  //     · invalid-key      —— 面板上勾了一个已经不存在的面（旧书签 / 引擎被删）；
  //     · no-enabled       —— 给纯参数面（阈值/比例/上限）硬塞一个开关；
  //     · invalid-bool     —— 前端把字符串 "true" 递下来；
  //     · write-unverified —— 写盘说成功、读回是旧值（配额满但 setItem 不抛 / 被第三方覆盖）。
  //   第四条用**写桩**构造：把 saveOrThrow 临时换成「返回 ok 但不写盘」，复核必然读到旧值。
  //   这不是编造现场 —— 「写成功 ≠ 存住了」正是这条码存在的唯一理由（v2.10.0 的读侧对偶）。
  {
    const SD = WA.settingsDesk;
    if (SD && typeof SD.flip === 'function' && WA.settingsBus) {
      want('invalid-key', '设置面台：勾一个不存在的面 ⇒ 明说键不在登记表（不静默当默认值处理）');
      trip('invalid-key', function () { return SD.flip('worldaxis_nope_face_v1', true).reason; });
      const regs = WA.__settingsRegs || [];
      const pure = regs.filter(function (r) {
        return r && r.key && r.def && !Object.prototype.hasOwnProperty.call(r.def, 'enabled');
      })[0];
      const sw = regs.filter(function (r) {
        return r && r.key && r.def && Object.prototype.hasOwnProperty.call(r.def, 'enabled');
      })[0];
      if (pure) {
        want('no-enabled', '设置面台：纯参数面没有 enabled，给开关等于凭空发明一个语义');
        trip('no-enabled', function () { return SD.flip(pure.key, false).reason; });
      }
      if (sw) {
        want('invalid-bool', '设置面台：on 传字符串 "true" 一律不收（不做隐式转换）');
        trip('invalid-bool', function () { return SD.flip(sw.key, 'true').reason; });
        want('write-unverified', '设置面台：写成功但读回不符 ⇒ 明说没存住（写成功 ≠ 存住了）');
        trip('write-unverified', function () {
          const sb = WA.settingsBus;
          const bak = sb.saveOrThrow;
          const cur = SD.face(sw.key);
          try {
            // 写桩：只回 { ok:true }，一个字节也不写 —— 模拟「说成功、没落盘」。
            sb.saveOrThrow = function () { return { ok: true }; };
            return SD.flip(sw.key, !cur.on).reason;
          } finally { sb.saveOrThrow = bak; }
        });
      }
    }
  }
  // dice- 是扫描器读到的拼接前缀，不是 resolve() 的返回码。
  // tests/dice-wiring-v2611.js 的 D3/D7 从真实 choose() 出口验证成品码与重按结果。

  // ══ v2.618.0（V30 建模读世界的人 · Reader Surface，EXV30-1~9）：九条内联拒收码 ══
  //   九台读者面引擎各自新引入的内联拒收码。全部经真调用出口取证
  //   （want 声明 + trip 触发，trip 的产出即 seen[c] 的唯一来源），
  //   不塞 base、不进 EXEMPT —— 本仓纪律：新码必须被看见，不能被豁免。
  //   九台默认 enabled:false，故正控制一律先 setSettings({enabled:true})
  //   再取 reason，负控制专打「入参缺/形状坏/时间源缺」这三类真实失效。
  (function v30ReaderSurfaceWitnesses() {
    // 读者面九台 + 三台优化面引擎**未必在本锁的装载面里**（reject-lock-v2780 走 mock.js，
    //   只装产品面的一 subset）。缺席即整段跳过：本段的全部门禁在
    //   tests/opv29-z1-04-v2529.js（首帧 610）与 tools/contract-scan.js（归属）里咬住，
    //   不在本锁重复取证。宁可不跑，不可把「没装」记成「失败」。
    const NEED = ['readerMemory','readerLoad','readerAttention','recallCue','jargonDebt',
      'threadVisibility','rewardLag','pacingFatigue','readerConfusion','readerSurface'];
    // 四个 __ 档位标记 + no-cue-src：登记（want）必须在**守卫之前**无条件发生 ——
    // reject-lock-v2780 的 mock 没装读者面引擎，若 want 也跟着整段 return，
    // 「面外码与登记清单逐字一致」就会永远差 5 条（登记跑在现实前面）。
    // trip（真从产品 API 跑出来）仍在守卫之后：没装引擎就不跑，不把「没装」记成失败。
    want('__rd-unknown-band', 'reader-load.record：基线缺席 ⇒ band=unknown（把没基线报成 ok 会让 heavy/over 的保护一次都不触发）');
    want('__rd-over-band', 'reader-load.record：超 overAbove×基线 ⇒ over，并点名 top3 源（超限不点名，用户不知道该砍哪一段）');
    want('__ra-unknown-band', 'reader-attention.score：load 档位取不到（reader-load 未开或无基线）⇒ LOAD_FACTOR 走 unknown，不猜档');
    want('__rc-grade-unknown', 'recall-cue.require：冷热档取不到 ⇒ 不擅自唤起（不知道 reader-memory 的 grade 就照旧文念，等于赌）');
    want('no-cue-src', 'recall-cue.require：who/what/anchor 三仕全空 ⇒ no-cue-src（一个都没有时不编一条像样的谎）');
    if (!NEED.every(function (n) { return WA[n] && typeof WA[n] === 'object'; })) return;
    want('reader-tier', '送达记录：显式应用读者分档后，本轮内部源被缩短或省略，不是拒收。');
    trip('reader-tier', function () {
      const tier = WA.readerInjectTier, settings = tier.getSettings();
      const load = WA.readerLoad.view, pace = WA.pacingFatigue.view;
      const digest = WA.digest.buildBlock, vis = WA.render.getVisibility().digest;
      try {
        WA.render.setVisibility('digest', true);
        WA.digest.buildBlock = () => 'HEAD\nTAIL';
        WA.readerLoad.view = () => ({ band: 'over' });
        WA.pacingFatigue.view = () => ({ band: 'cruise' });
        tier.setSettings({ enabled: true, apply: true });
        WA.render.applyInjections({});
        return WA.store.get().lastInjection.trace.filter(r => r.to === 'dropped').map(r => r.reason);
      } finally {
        tier.setSettings(settings);
        WA.readerLoad.view = load; WA.pacingFatigue.view = pace;
        WA.digest.buildBlock = digest; WA.render.setVisibility('digest', vis);
      }
    });
    const RM_FRESH = function () { const b = WA.store.get(); delete b.readerMemory; WA.store.transact(function (d) { delete d.readerMemory; return true; }, 'wit:rm'); return WA.evolution && WA.evolution.roundOf && WA.evolution.roundOf(WA.store.get()); };
    const RL_NOISE = [{ name: 'srcA', bytes: 900 }, { name: 'srcB', bytes: 400 }, { name: 'srcC', bytes: 100 }];

    // ── EXV30-1 reader-memory：轮号真源缺席拒收（不拿墙钟/幽灵读点冒充轮次）──
    const rmRounds = RM_FRESH();
    if (typeof rmRounds === 'number' && rmRounds >= 0) {
      WA.readerMemory.setSettings({ enabled: true });
      try {
        want('no-key', 'reader-memory.note：键为空 ⇒ 拒收（没键的事实无法被任何后续查表命中，记它等于记噪音）');
        want('no-round', 'reader-memory.note：evolution.roundOf 读不到轮次 ⇒ no-round（不拿墙钟充轮次——那会让 fresh/warm 变成秒刻度）');
        trip('no-key', function () { return WA.readerMemory.note({ key: '', round: rmRounds }).reason; });
        want('no-round', 'reader-memory.note：本轮次源被夺后逐字同现 no-round（同一码两处出口，同一失效）');
        const evoBak = WA.evolution.roundOf;
        WA.evolution.roundOf = function () { return null; };
        try {
          trip('no-round', function () { return WA.readerMemory.note({ key: '见证键', round: null }).reason; });
        } finally { WA.evolution.roundOf = evoBak; }
        WA.readerMemory.setSettings({ enabled: false });
      } catch (e) { WA.readerMemory.setSettings({ enabled: false }); }
    }

    // ── EXV30-2 reader-load：字节读数缺席拒收（不把「量不出来」记成 0）──
    WA.readerLoad.setSettings({ enabled: true });
    try {
      want('no-bytes', 'reader-load.record：bytes 取不到或非数 ⇒ 如实报 no-bytes，不默认成 0（0 会被判成 light，那是最危险的一档）');
      trip('no-bytes', function () { return WA.readerLoad.record({ round: 1, bytes: null }).reason; });
      want('__rd-unknown-band', 'reader-load.record：基线缺席 ⇒ band=unknown（把没基线报成 ok 会让 heavy/over 的保护一次都不触发）');
      if (WA.readerLoad.record({ round: 2, bytes: 5000, sources: RL_NOISE }).band === 'unknown') seen['__rd-unknown-band'] = true;
      want('__rd-over-band', 'reader-load.record：超 overAbove×基线 ⇒ over，并点名 top3 源（是谁在堆，不让用户自己翻）');
      if (WA.readerLoad.record({ round: 3, bytes: 9000, baseline: 1000, sources: RL_NOISE }).band === 'over') seen['__rd-over-band'] = true;
      WA.readerLoad.setSettings({ enabled: false });
    } catch (e) { WA.readerLoad.setSettings({ enabled: false }); }

    // ── EXV30-3 reader-attention：未知分区拒收（不猜、不当 head）──
    WA.readerAttention.setSettings({ enabled: true });
    try {
      want('bad-zone', 'reader-attention.score：zone 不在 head/body/tail ⇒ 拒绝该源（猜一个分区等于给一个不存在的注意力发工资）');
      trip('bad-zone', function () { const r = WA.readerAttention.score([{ name: 'x', zone: 'middle', bytes: 10 }]); return (r && r.rejected && r.rejected.length) ? r.rejected[0].reason : 'none-rejected'; });
      want('__ra-unknown-band', 'reader-attention.score：load 档位取不到（reader-load 未开或无基线）⇒ LOAD_FACTOR 走 unknown=0.7，按最谨慎的中间值算，不按满分算');
      { const s = WA.readerAttention.score([{ name: 'y', zone: 'head', bytes: 10 }], { band: 'unknown' }); if (s && s.rows && s.rows.length && s.rows[0].reach !== undefined) seen['__ra-unknown-band'] = true; }
      WA.readerAttention.setSettings({ enabled: false });
    } catch (e) { WA.readerAttention.setSettings({ enabled: false }); }

    // ── EXV30-4 recall-cue：三仕全空拒收（不编造线索）──
    const cuBack = WA.recallCue.getSettings();
    WA.recallCue.setSettings({ enabled: true });
    try {
      want('no-cue-src', 'recall-cue.require：who/what/anchor 三仕全空 ⇒ no-cue-src（一个真线索都没有时就报没有，不拿模板填句子）');
      if (WA.recallCue.require([{ key: 'k', grade: 'cold' }], { now: 1 }).uncovered) seen['no-cue-src'] = true;
      want('__rc-grade-unknown', 'recall-cue.require：冷热档取不到 ⇒ 不擅自唤起（不知道这条冷不冷就去唤起，会打断健康的那一半）');
      // grade 取不到时**不擅自唤起**：那一行仍如实报出（why=no-cue-src），
      // 而不是被静默丢弃或被当成 cold 照旧文念 —— 两种都会让「不知道冷不冷」看起来像没事。
      { const r = WA.recallCue.require([{ key: 'k2', grade: 'unknown' }], { now: 1 });
        if (r && r.rows && r.rows.length && r.rows[0].grade === 'unknown' && r.rows[0].why === 'no-cue-src') seen['__rc-grade-unknown'] = true; }
      WA.recallCue.setSettings(cuBack);
    } catch (e) { WA.recallCue.setSettings(cuBack); }

    // ── EXV30-5 jargon-debt：豁免表溢出拒收（豁免表失控就停，不让噪音混进来）──
    const jdBack = WA.jargonDebt.getSettings();
    WA.jargonDebt.setSettings({ enabled: true });
    try {
      want('common-overflow', 'jargon-debt.candidates：COMMON 豁免表超过 COMMON_CAP ⇒ 整体拒收并报 common-overflow（表失控时宁可全面罢工，不可把常用词放进来充债）');
      trip('common-overflow', function () {
        // 造 401 个**互不相同**的词（同一词重复会被去重，撞不破界）
        const need = WA.jargonDebt.COMMON_CAP + 1;
        const big = [];
        for (let i = 0; i < need; i++) big.push('豁免' + i);
        WA.jargonDebt.setCommon(big);
        const reason = WA.jargonDebt.debtOf('测试句子').reason;
        WA.jargonDebt.setCommon([]);           // 还原：别把 401 个假词留给后面的见证
        return reason;
      });
      WA.jargonDebt.setSettings(jdBack);
    } catch (e) { WA.jargonDebt.setSettings(jdBack); }

    // ── EXV30-6 thread-visibility：维度不齐拒收（不当 0 也不当 1）──
    WA.threadVisibility.setSettings({ enabled: true });
    try {
      want('incomplete-dims', 'thread-visibility.observe：mentions/maxGap/peakProminence 任一维缺失 ⇒ incomplete-dims（缺维就当这条线没人看，或当人人都看见，都是编造）');
      trip('incomplete-dims', function () { const r = WA.threadVisibility.observe([{ key: '线一', mentions: 3 }]); return r.rows.length ? r.rows[0].reason : 'none'; });
      want('no-key', 'thread-visibility.observe：键为空 ⇒ 拒收（没键的线无法被任何后续查表命中）');
      want('shape-bad', 'thread-visibility.observe：store 里的 threadVisibility 不是数组（旧档污染或手改）⇒ shape-bad（读不出形状时报形状坏，不当空账继续算）')
      trip('shape-bad', function () { const sv = WA.store.get(); const bak = sv.threadVisibility; sv.threadVisibility = 'not-array'; try { return WA.threadVisibility.observe([{ key: 'x', mentions: 1, maxGap: 1, peakProminence: 0.5 }]).reason; } finally { sv.threadVisibility = bak; } });
      trip('no-key', function () { const r = WA.threadVisibility.observe([{ key: '', mentions: 3, maxGap: 2, peakProminence: 0.5 }]); return r.rows.length ? r.rows[0].reason : 'none'; });
      WA.threadVisibility.setSettings({ enabled: false });
    } catch (e) { WA.threadVisibility.setSettings({ enabled: false }); }

    // ── EXV30-7 reward-lag：埋入轮缺席拒收（不发明时间轴起点）──
    WA.rewardLag.setSettings({ enabled: true });
    try {
      want('no-plant-round', 'reward-lag.note：plant 轮号取不到 ⇒ no-plant-round（没有埋入点的「延迟」无从算起，不当 0）');
      trip('no-plant-round', function () { return WA.rewardLag.note({ key: '承诺一', plant: null, round: 5 }).reason; });
      want('no-round', 'reward-lag.note：当前轮取不到（入参与 evolution 双缺）⇒ no-round（不拿墙钟充叙事时间）');
      trip('no-round', function () { return WA.rewardLag.note({ key: '承诺二', plant: 0, round: null }).reason; });
      WA.rewardLag.setSettings({ enabled: false });
    } catch (e) { WA.rewardLag.setSettings({ enabled: false }); }

    // ── EXV30-8 pacing-fatigue：强度读数缺席拒收（漏报强度会让保护静默失效）──
    WA.pacingFatigue.setSettings({ enabled: true });
    try {
      want('no-intensity', 'pacing-fatigue.record：intensity 取不到或越界 ⇒ no-intensity（不当 0：漏报强度会让 heavy/over 的保护一次都不触发）');
      trip('no-intensity', function () { return WA.pacingFatigue.record({ round: 1, intensity: null }).reason; });
      want('step-bad', 'pacing-fatigue.record：上轮指数或 dt 形状坏 ⇒ step-bad（递推的输入不合法时停下来，不往下算）');
      trip('step-bad', function () { return WA.pacingFatigue.record({ round: 2, intensity: 2, F: 'NaN' }).reason; });
      WA.pacingFatigue.setSettings({ enabled: false });
    } catch (e) { WA.pacingFatigue.setSettings({ enabled: false }); }

    // ── EXV30-9 reader-confusion：去向与轮次双缺拒收 ──
    WA.readerConfusion.setSettings({ enabled: true });
    try {
      want('no-to', 'reader-confusion.switchTo：to（本轮在场视角）为空 ⇒ no-to（没有去向的「切换」不是事件，是噪声）');
      trip('no-to', function () { return WA.readerConfusion.switchTo({ round: 1, to: '' }).reason; });
      want('no-round', 'reader-confusion.switchTo：轮次取不到 ⇒ no-round（不拿墙钟充叙事时间——那会让「离开几轮」变成「离开几毫秒」）');
      trip('no-round', function () { return WA.readerConfusion.switchTo({ round: null, to: '甲' }).reason; });
      WA.readerConfusion.setSettings({ enabled: false });
    } catch (e) { WA.readerConfusion.setSettings({ enabled: false }); }
    // ── OPV30-3 reader-surface：某台 view() 抛异常 ⇒ 该台标 view-threw（不当那台 calm）──
    try {
      want('view-threw', 'reader-surface.snapshot：某台的 view() 抛异常 ⇒ 该台标 view-threw 且计入告警数（一台炸不当全场炸，也不当那台 calm——把异常吞成空读数会让整屏看着像没事）')
      trip('view-threw', function () {
        const bak = WA.readerLoad.view;
        WA.readerLoad.view = function () { throw new Error('boom'); };
        try {
          const s = WA.readerSurface.snapshot();
          const row = s.rows.filter(function (r) { return r.ns === 'readerLoad'; })[0];
          const f = WA.readerSurface.stat().faults;
          return (row && row.band === 'error' && f['view-readerLoad']) ? 'view-threw' : ('bad:' + (row ? row.band : 'norow'));
        } finally { if (bak) WA.readerLoad.view = bak; else delete WA.readerLoad.view; }
      });
    } catch (e) {}
  })();

  // ── 真实引擎（v2.620.0 · RLE-1）：review() 的两条结构拒收。
  //   两个码都不是「设置写错」，而是「这一批候选不能判」：一是超预算（>12 人或 >256 条证据）。
  //   二是当事者描述不合法（无 id / 重复 id / 角色不在该事件类型的角色表里）。
  //   为什么必须分开命名：前者要缩小批量、后者要改当事人登记 —— 合成一个「输入不对」
  //   会让「你一次给了 13 个人」与「你把司机和乘客写反了」在读数上长得一样。
  try {
    const R = WA.realityEngine;
    want('input-limit', '真实引擎：当事人 >12 或证据 >256 ⇒ 整批不判（只看前半批会漏反证，不能放行）');
    trip('input-limit', function () {
      const many = []; for (let i = 0; i < 13; i++) many.push('p' + i);
      return R.review({ type: 'invitation', participants: many, evidence: [] }).reason;
    });
    want('invalid-participant', '真实引擎：当事者无 id / 重复 / 角色不在该事件角色表 ⇒ 拒判（不把写错的人当未表态）');
    trip('invalid-participant', function () {
      return R.review({ type: 'ride', participants: ['甲', '甲'], evidence: [] }).reason;
    });
  } catch (e) { /* 真实引擎缺席 ⇒ 两个码如实落 missing，由门禁红灯 */ }

  // ── 空样本族（v2.620.0 · 补清 6 条历史欠债）：chat-threw / no-chars / no-paragraph /
  //   no-sample / no-sentence / no-unit-enabled。
  //
  //   这 6 条在 HEAD 基线上就红（不是本批引入），但“历史欠债”不是不登记的理由：
  //   它们全是**可达**的（本轮用真 API 逐条跑出来了，而非凭源码猜），只是没人写见证。
  //   按本门禁纪律，可达的码进见证表，不可达的才进死表 —— 把它们列死表就是撒谎。
  //
  //   为什么值得逐条钉住：这 6 条正是“上一轮 AI 正文读不到”在一整条链上的**六个断点**。
  //   链是：聊天读不出（chat-threw）→ 读出了但全空（no-sample）→ 有字但切不出句（no-sentence）
  //   → 切出句但数不出段（no-paragraph）→ 有段但 0 个字（no-chars）→ 全都读了但 18 台一台没开
  //   （no-unit-enabled）。任何一个断点被改坏，面板都会显示“无问题”——而这六种“无问题”
  //   的处置办法完全相反（改宿主接入 / 等 AI 说话 / 改分句器 / 改分段器 / 改字数口径 /
  //   开总台开关）。合起来才叫“诊断说得清”。
  //
  //   收卷契约（同 E9/E10 与 __keepBeat 的纪律）：本段真开 rxCraftBrief、真换 WA.mainWin、
  //   真摘 18 台 ns、真桩 rxScan.shape —— 四样都在 finally 里还原，不把状态留给后面的见证。
  //   “靠顺序活着”的教训见本函数开头 __keepBeat 那段注释。
  try {
    const CB = WA.rxCraftBrief;
    const LSlocal = LS;
    const keepSet = CB && typeof CB.getSettings === 'function' ? CB.getSettings() : null;
    const keepWin = WA.mainWin;
    const keepShape = WA.rxScan ? WA.rxScan.shape : undefined;
    try {
      if (CB && typeof CB.setSettings === 'function' && keepSet) {
        CB.setSettings({ enabled: true });
      }

      // ① chat-threw：宿主取聊天上下文**抛异常**时，不能当作“没有样本”。
      //   两者处置相反：前者是宿主接入坏了（要修），后者是 AI 还没说话（要等）。
      //   桩必须带 localStorage：settingsBus 读设置走 (WA.mainWin || window).localStorage，
      //   少了它 buildBlock 会先在 settings() 里读到空设置而返回 disabled —— 那就没跑到本码。
      want('chat-threw', '宿主聊天上下文抛异常 ⇒ 记原因，不与“AI 还没说话”混为一谈');
      trip('chat-threw', function () {
        WA.mainWin = { localStorage: LSlocal,
          SillyTavern: { getContext: function () { throw new Error('boom'); } } };
        try {
          CB.buildBlock({});
          return CB.stat().lastReason;
        } finally { WA.mainWin = keepWin; }
      });

      // ② no-sample：正文取到了但是空的（传空串走同一条口径）。
      want('no-sample', '上一轮正文为空 ⇒ 不出块也不假装干净（空样本与“写得没问题”不是一回事）');
      trip('no-sample', function () {
        CB.buildBlock({ text: '   ' });
        return CB.stat().lastReason;
      });

      // ③ no-sentence：有字但抽不出一句（纯结句符/成对引号，无实字尾段）。
      want('no-sentence', '有字却切不出一句 ⇒ 拒判（分句器坏了与“文章无问题”不同）');
      trip('no-sentence', function () {
        return WA.rxDeRun.analyze('「」', { force: true }).reason;
      });

      // ④ no-paragraph / ⑤ no-chars：rxScan 读数面缺段 / 缺字。
      //   ★ 这两条用桩模拟“切分器给出了空段表 / 零字数”，而不是去找一段真文本 ——
      //   真文本里几乎不可能同时满足，硬找等于拿“恰好没见过”冒充“不可达”。
      //   桩只动纯派生读数的入口，不写盘；被测的仍是各台自己的守卫分支。
      if (WA.rxScan && typeof WA.rxScan.shape === 'function') {
        const emptyShape = { ok: true, empty: false, chars: 0, paraLens: [], sentences: [], dialogueSpans: [], dialogueChars: 0, paraMean: 0, paraSep: 'single-newline' };
        want('no-chars', '读数面零字数 ⇒ 对白占比拒判（分母为 0 时算出的比例不是比例）');
        trip('no-chars', function () {
          WA.rxScan.shape = function () { return emptyShape; };
          try { return WA.rxDialogueRatio.analyze('abc', { force: true }).reason; }
          finally { WA.rxScan.shape = keepShape; }
        });
        want('no-paragraph', '读数面零段落 ⇒ 段落负担拒判（一段都没有时“均值段落长度”无意义）');
        trip('no-paragraph', function () {
          WA.rxScan.shape = function () {
            return Object.assign({}, emptyShape, { chars: 5, sentences: [{ raw: 'abc' }] });
          };
          try { return WA.rxParagraphMass.analyze('abc', { force: true }).reason; }
          finally { WA.rxScan.shape = keepShape; }
        });
      }

      // ⑥ no-unit-enabled：总台开着、18 台一台都不在场（全摘掉）。
      //   这条是 v2.619.0 那个真缺陷的守卫：当时 18 台默认 enabled=false 而总台没传 force，
      //   于是总台开着也恒返回本码 ⇒ 用户点了开关什么也不会发生。
      want('no-unit-enabled', '18 台一齐缺场 ⇒ 总台如实自报（而不是输出一个空注入块冒充“干净”）');
      trip('no-unit-enabled', function () {
        const saved = {};
        const units = (CB.UNITS || []).slice();
        units.forEach(function (n) { saved[n] = WA[n]; delete WA[n]; });
        try {
          CB.buildBlock({ text: '他说：走吧。好。' });
          return CB.stat().lastReason;
        } finally {
          units.forEach(function (n) { if (saved[n]) WA[n] = saved[n]; });
        }
      });
    } finally {
      if (CB && typeof CB.setSettings === 'function' && keepSet) {
        CB.setSettings({ enabled: !!keepSet.enabled, maxLines: keepSet.maxLines, includeWatch: keepSet.includeWatch });
      }
      WA.mainWin = keepWin;
      if (WA.rxScan && keepShape !== undefined) WA.rxScan.shape = keepShape;
    }
  } catch (e) { /* 引擎缺席 ⇒ 六条如实落 missing，由门禁红灯 */ }

  // ── v2.620.0（V34 收口 / 第十二面补账）：EX1/EX2/EX3/EX7 四台新引擎的 7 个内联码 ──
  //   这 7 个 reason 字面量是本批四台新引擎写的，首轮全量回归把它们一律判成「未分类」：
  //   码写在源码里了，却没人证明它跑得出来。逐条核过触发条件后，全部走真 API 补见证。
  //   （另外两条 world-absent / world-failed 构造得出但不透传，已登记进死表，见上方 DEAD 段。）
  try {
    const SL = WA.scheduleLoop, TR = WA.trustRepair, MF = WA.modelFingerprint;
    const SB = WA.settingsBus;
    /** 临时把某台引擎写成「开着」（可带额外字段），跑完按原值还原。
     *  为什么不用各台自己的 setSettings：scheduleLoop / trustRepair 刻意不导出它
     *  （设置页由 __settingsRegs 现场生成，写口统一走 settingsBus）。这里就用那个写口，
     *  跑完把原来的原始值写回去 —— 不留下「见证顺手改了用户设置」的副作用。 */
    const withOn = function (reg, extra, fn) {
      let prev = null;
      try { prev = SB && typeof SB.read === 'function' ? SB.read(reg) : null; } catch (e) { prev = null; }
      try {
        if (SB && typeof SB.saveOrThrow === 'function') {
          SB.saveOrThrow(reg, Object.assign({}, prev || {}, { enabled: true }, extra || {}));
        }
        return fn();
      } finally {
        try { if (SB && typeof SB.saveOrThrow === 'function') SB.saveOrThrow(reg, prev || {}); } catch (e2) { /* 还原失败不掩盖被测结果 */ }
      }
    };
    const REG_SL = { key: 'worldaxis_schedule_loop_settings_v1', def: { enabled: true, lead: 1 }, module: 'scheduleLoop', bounds: { lead: [0, 3] } };
    const REG_TR = { key: 'worldaxis_trust_repair_settings_v1', def: { enabled: true }, module: 'trustRepair' };
    const REG_MF = { key: 'worldaxis_model_fingerprint_settings_v1', def: { enabled: true, maxRuns: 3, maxRefs: 24, refs: {} },
      module: 'modelFingerprint', bounds: { maxRuns: [1, 10], maxRefs: [4, 64] } };

    // ① appointment-absent：约面整体缺席时，日程推进如实自报而不是静默空转。
    if (SL && typeof SL.tick === 'function') {
      want('appointment-absent', '约面整体缺席（appointment.settle 不在）⇒ 日程推进如实自报，不静默空转');
      trip('appointment-absent', function () {
        const keep = WA.appointment;
        WA.appointment = { together: function () { return false; } };   // 有对象、但没有 settle
        try { return SL.tick().reason; } finally { WA.appointment = keep; }
      });
    }

    // ② travel-desk-off：出行台关着时，动身不是「悄悄跳过」，而是把拒绝写进这一步的依据
    //   （今日行程读得出「没能动身（travel-desk-off）」）。
    //   夹具：一条两人未结的约（不是玩家参与的 —— 玩家的约只读不写）+ 位置可读 + 出行台关。
    if (SL && typeof SL.tick === 'function' && typeof SL.today === 'function') {
      const keepStore = WA.store ? { get: WA.store.get, transact: WA.store.transact } : null;
      const data = { actors: { a: { appointments: [{ id: 'witness-appt', who: '甲', withWhom: '乙',
        place: '学校', from: 0, to: 99999, result: '未到' }] } } };
      try {
        if (WA.store) {
          WA.store.get = function () { return data; };
          WA.store.transact = function (fn) { try { fn(data); return { ok: true }; } catch (e) { return { ok: false }; } };
        }
        want('travel-desk-off', '出行台关闭 ⇒ 日程推进把「没能动身」如实写进这一步的依据，不假装已经出发');
        tripDeep('travel-desk-off', function () {
          return withOn(REG_SL, null, function () {
            // 只改这两个读口，**不整体替换** WA.world / WA.travelDesk —— 它们各自还有
            // getSettings / together 等被 appointment 真读的方法，换掉整对象会让
            // 「没能动身」这条判据改由别的异常先炸掉（实测：TypeError world.getSettings）。
            const keepWhere = WA.world && WA.world.where;
            const keepDeskSet = WA.travelDesk && WA.travelDesk.getSettings;
            try {
              if (WA.world) WA.world.where = function () { return { ok: true, place: '宿舍', arrived: true }; };
              if (WA.travelDesk) WA.travelDesk.getSettings = function () { return { enabled: false }; };
              SL.tick();
              return SL.today();
            } finally {
              if (WA.world && keepWhere) WA.world.where = keepWhere;
              if (WA.travelDesk && keepDeskSet) WA.travelDesk.getSettings = keepDeskSet;
            }
          });
        });
      } finally {
        if (keepStore) { WA.store.get = keepStore.get; WA.store.transact = keepStore.transact; }
      }
    }

    // ③ human-realism-absent / ④ nothing-to-do：信任修复轴的两条前置码。
    if (TR && typeof TR.tick === 'function') {
      want('human-realism-absent', '恩怨面缺席（listGrudges 不在）⇒ 信任修复自报，不假装「没有恩怨」');
      trip('human-realism-absent', function () {
        const keep = WA.humanRealism;
        WA.humanRealism = {};
        try { return TR.tick().reason; } finally { WA.humanRealism = keep; }
      });

      want('nothing-to-do', '没有待修的恩怨 ⇒ 如实报无事可做（不空写一次存档，也不谎报修好了）');
      trip('nothing-to-do', function () {
        const keep = WA.humanRealism;
        if (keep) WA.humanRealism = Object.assign({}, keep, { listGrudges: function () { return []; } });
        try { return withOn(REG_TR, null, function () { return TR.tick().reason; }); }
        finally { WA.humanRealism = keep; }
      });
    }

    // ⑤⑥⑦ model-fingerprint 的三条判定码（async 口 ⇒ tripAsync）。
    //   runOnce 的限次是「本会话 maxRuns」，见证要跑三次 ⇒ 临时抬到 10 再还原，
    //   否则第三条第会被 run-limit 顶掉（那不是「码跑不出来」，是夹具自己没留额度）。
    if (MF && typeof MF.runOnce === 'function') {
      const BASE_W = 'https://witness.test', MODEL_W = 'witness-model';
      const reply = '1) 1024\n2) 6170\n3) 3.1416';
      const call = function () { return Promise.resolve(reply); };
      const run = function (refs) {
        let prev = null;
        try { prev = SB && typeof SB.read === 'function' ? SB.read(REG_MF) : null; } catch (e) { prev = null; }
        if (SB && typeof SB.saveOrThrow === 'function') {
          SB.saveOrThrow(REG_MF, Object.assign({}, prev || {}, { enabled: true, maxRuns: 10, refs: refs || {} }));
        }
        const restore = function () {
          try { if (SB && typeof SB.saveOrThrow === 'function') SB.saveOrThrow(REG_MF, prev || {}); } catch (e2) { /* 还原失败不掩盖被测结果 */ }
        };
        // 为什么这里不用上面的 withOn：runOnce 是 async，而 withOn 的 finally 是**同步**执行的 ——
        //   它会在 await 之前就把 refs 还原成空，于是 judge() 读到「没有参考」，
        //   三条见证会一起退化成 no-reference（实测踩过：三条全 missing）。
        //   还原必须挂在**同一条 Promise 的结算点**上。
        return MF.runOnce({ channel: 'witness', base: BASE_W, model: MODEL_W, call: call })
          .then(function (r) { restore(); return r; }, function (e) { restore(); throw e; });
      };

      // 三条 MF 码怎么跑：同步主线走 tripAwait（泵得动）；async 主线挂 pendingAsync，
      //   由 runWitnessAsync 用真 await 结算（原因见函数头 deferAsync 注释）。
      const mfCode = function (code, fn) {
        if (!deferAsync) return tripAwait(code, fn);
        pendingAsync.push({ code: code, fn: fn });
        return false;
      };

      want('no-reference', '还没有参考指纹 ⇒ 如实 unknown（不把「没参考」读成「一致」）');
      mfCode('no-reference', function () { return run({}); });

      want('probe-changed', '问法版本变了 ⇒ 旧参考一律 unknown（不拿旧参考判新问法）');
      mfCode('probe-changed', function () {
        return run({ 'witness.test|witness-model': { fp: 'p0-v0#old', endpoint: 'witness.test', model: MODEL_W, at: 1 } });
      });

      want('model-identity-mismatch', '同端点同模型名同问法下指纹不一致 ⇒ 报身份不符（不折叠成 match）');
      mfCode('model-identity-mismatch', function () {
        return run({ 'witness.test|witness-model': { fp: 'p1-v1#different', endpoint: 'witness.test', model: MODEL_W, at: 2 } });
      });
    }
  } catch (e) { /* 引擎缺席 ⇒ 七条如实落 missing，由门禁红灯 */ }

  // ── v2.624.0（CF-1 / MY-1）：两个新模块的 9 个拒收码，一律走真 API ─────────
  //   纪律同前：新增码必须配可执行见证，**不进 base**（`base` 只减不增，那是存量欠条）。
  //   为什么用 tripDeep 而不是 trip：这九条都返回 {ok:false, reason:'<code>'} 对象，
  //   顶层是对象不是字符串；trip 的严格比较拿不到码。tripDeep 按 JSON 字面检索，
  //   仍然只在**真的被构造出来**时命中（不是把 expect 当答案抄回去）。
  if (WA.charForge) {
    want('no-samples', '素材为空 ⇒ 不生成字段格式（不拿零样本编一个模板）');
    tripDeep('no-samples', function () { return WA.charForge.extractFormat([]); });
    want('too-few-fields', '认出的规范字段 < 3 ⇒ 那是片段不是格式');
    tripDeep('too-few-fields', function () { return WA.charForge.extractFormat(['随手一段没有任何字段标签的素材']); });
    want('no-explicit-keys', '归档条目的关键词必须由调用方按触发条件显式给出');
    tripDeep('no-explicit-keys', function () { return WA.charForge.toArchiveEntry({ public: { name: '见证人甲', occupation: '米铺掌柜' } }); });
    want('name-as-key', '姓名不许当归档关键词 —— 姓名提及 ≠ 在场');
    tripDeep('name-as-key', function () { return WA.charForge.toArchiveEntry({ public: { name: '见证人甲', occupation: '米铺掌柜' } }, { keys: ['见证人甲'] }); });
    want('too-many-keys', '关键词超过 8 个上限');
    tripDeep('too-many-keys', function () { return WA.charForge.toArchiveEntry({ public: { name: '见证人甲', occupation: '米铺掌柜' } }, { keys: ['k1','k2','k3','k4','k5','k6','k7','k8','k9'] }); });
    want('no-public-facts', '除姓名外没有任何公开事实 ⇒ 不生成条目（不拿空档案占关键词位）');
    tripDeep('no-public-facts', function () { return WA.charForge.toArchiveEntry({ public: { name: '见证人甲' } }, { keys: ['城西米铺'] }); });
  }
  if (WA.playerLedger) {
    want('unknown-book', '不在 32 本清单里的簿名 ⇒ 点名报错，不静默当成空簿');
    tripDeep('unknown-book', function () { return WA.playerLedger.remove('见证-不存在的簿', 'w1'); });
    want('bad-return', '簿子 remove 返回非对象 ⇒ 不伪装成「删成功」');
    tripDeep('bad-return', function () {
      const keep = WA.playerTodo && WA.playerTodo.remove;
      try {
        if (WA.playerTodo) WA.playerTodo.remove = function () { return null; };
        return WA.playerLedger.remove('playerTodo', 'w1');
      } finally { if (WA.playerTodo && keep) WA.playerTodo.remove = keep; }
    });
    want('no-adapter', '台面报了一本本模块没有适配器的簿 ⇒ 逐本如实失败，不整体崩');
    tripDeep('no-adapter', function () {
      const deck = WA.playerDeck, keep = deck && deck.books;
      try {
        if (deck) deck.books = function () { return [{ key: 'witness-no-adapter', label: '见证', batch: 'V35' }]; };
        const r = WA.playerLedger.stats();
        const row = (r.rows || []).filter(function (x) { return x.reason === 'no-adapter'; })[0];
        return row ? { ok: false, reason: row.reason } : r;
      } finally { if (deck && keep) deck.books = keep; }
    });
  }

  // ═══════ v2.647.0（V37 B1–B3）：九台新引擎的 29 个拒收码 ═══════
  //   三批新引擎（关系 / 势力 / 钱）在市场面带来 30 个新码。新码若既不见证、也不入死表，
  //   reject-code 门禁会报「无归属」；而把新债塞进「存量未分类」基线，是拿旧债的账记新债。
  //   所以这里逐码用真 API 跑出来 —— 每条都自带前置条件，抽掉前置条件它就变 missing。
  //   夹具一律用 wit37- 前缀，跑完把设置逐字还原（同 E9/E10 的收卷契约）。
  {
    const keep = {};
    ['institutionRepair', 'schismSeats', 'pursuitChain', 'bargainSession',
      'haulRisk', 'insolvency', 'affectionDecay', 'inheritanceEvent',
      'injuryState', 'memeContagion'].forEach(function (k) {
      try { if (WA[k] && typeof WA[k].getSettings === 'function') keep[k] = WA[k].getSettings(); } catch (e) { /* 读不出的不还原 */ }
      try { if (WA[k] && typeof WA[k].setSettings === 'function') WA[k].setSettings({ enabled: true }); } catch (e) { /* 装不上的那台就不见证 */ }
    });
    try {
      // ── ① institution-repair（EXV37-05）：钱有过程里的「修」──
      const IR = WA.institutionRepair;
      want('bad-damage', 'V37 B3：登记制度时 damage 越界（9 > MAX_DAMAGE）⇒ 拒收 bad-damage，不夹到上限');
      want('already-enrolled', 'V37 B3：同一制度登记第二次 ⇒ 拒收 already-enrolled（不静默覆盖旧档）');
      want('already-sound', 'V37 B3：修一处还没坏的制度 ⇒ 拒收 already-sound（不假装收了钱修好了）');
      want('bad-pay', 'V37 B3：修的代价给了非数 ⇒ 拒收 bad-pay（不按 0 处理）');
      want('bad-rounds', 'V37 B3：衰减回合数给 -1 ⇒ 拒收 bad-rounds');
      want('cost-short', 'V37 B3：修的代价不够 ⇒ 整笔拒收 cost-short 并报 need/short（不许修一半）');
      trip('bad-damage', function () { return IR.enroll({ inst: 'wit37-bad', tier: 1, damage: 9 }).reason; });
      IR.enroll({ inst: 'wit37-sound', tier: 1, damage: 0 });     // 铺垫：一处还好好着的
      IR.enroll({ inst: 'wit37-broken', tier: 1, damage: 2 });    // 铺垫：一处真坏着的
      trip('already-enrolled', function () { return IR.enroll({ inst: 'wit37-sound', tier: 1, damage: 0 }).reason; });
      trip('already-sound', function () {
        return IR.repair({ inst: 'wit37-sound', pay: { money: 99, favor: 9, days: 9 } }).reason;
      });
      trip('bad-pay', function () {
        return IR.repair({ inst: 'wit37-broken', pay: { money: 'x', favor: 0, days: 0 } }).reason;
      });
      trip('cost-short', function () {
        return IR.repair({ inst: 'wit37-broken', pay: { money: 0, favor: 0, days: 0 } }).reason;
      });
      trip('bad-rounds', function () { return IR.decayIfUnrepaired({ rounds: -1 }).reason; });

      // ── ①b injury-state（EXV37-10）：状态机的五个拒收 ──
      const IS37 = WA.injuryState;
      want('bad-part', 'V37 B4：受伤报了一个不认的部位（tail）⇒ 拒收 bad-part 并报允许集');
      want('bad-sev', 'V37 B4：受伤报了一个不认的严重度（scratch）⇒ 拒收 bad-sev 并报允许集');
      want('already-hurt', 'V37 B4：同部位同档再伤一次 ⇒ 拒收 already-hurt（不叠层，要更重才行）');
      want('no-skip', 'V37 B4：感染/残的伤再挨一下 ⇒ 拒收 no-skip（不许把感染洗回 hurt）');
      want('already-healed', 'V37 B4：已愈的伤再治一次 ⇒ 拒收 already-healed');
      trip('bad-part', function () { return IS37.hurt({ who: 'wit37-is', part: 'tail', sev: 'minor' }).reason; });
      trip('bad-sev', function () { return IS37.hurt({ who: 'wit37-is', part: 'head', sev: 'scratch' }).reason; });
      trip('already-hurt', function () {
        IS37.hurt({ who: 'wit37-is', part: 'head', sev: 'minor' });
        return IS37.hurt({ who: 'wit37-is', part: 'head', sev: 'minor' }).reason;
      });
      trip('no-skip', function () {
        IS37.hurt({ who: 'wit37-is', part: 'legs', sev: 'severed' });
        IS37.tick({ rounds: 1 });            // 重伤 1 回合就转感染
        return IS37.hurt({ who: 'wit37-is', part: 'legs', sev: 'minor' }).reason;
      });
      trip('already-healed', function () {
        IS37.hurt({ who: 'wit37-is', part: 'torso', sev: 'minor' });
        IS37.treat({ who: 'wit37-is', part: 'torso' });
        return IS37.treat({ who: 'wit37-is', part: 'torso' }).reason;
      });

      // ── ①c meme-contagion（EXV37-11）：念头传染与纠偏的十个拒收 ──
      const MG = WA.memeContagion;
      want('missing-claim', 'V37 B4：种念头不带内容 ⇒ 拒收 missing-claim');
      want('missing-host', 'V37 B4：种念头不带宿主 ⇒ 拒收 missing-host');
      want('already-seeded', 'V37 B4：同一宿主同一句念头再种一次 ⇒ 拒收 already-seeded（不是新念头）');
      want('missing-corrector', 'V37 B4：纠偏不带人 ⇒ 拒收 missing-corrector');
      want('missing-proof', 'V37 B4：纠偏不带证据 ⇒ 拒收 missing-proof（无证据的「纠正」只是另一种谣言）');
      want('bad-proof-kind', 'V37 B4：证据形态自造（rumor）⇒ 拒收 bad-proof-kind 并报允许集');
      want('empty-proof-ref', 'V37 B4：有形态没凭据（ref 空）⇒ 拒收 empty-proof-ref');
      want('corrected', 'V37 B4：已纠偏的念头再 spread ⇒ 拒收 corrected（不死灰复燃）');
      want('already-corrected', 'V37 B4：同一念头纠偏两次 ⇒ 拒收 already-corrected');
      want('not-found', 'V37 B4：操作一个不存在的念头 id ⇒ 拒收 not-found');
      trip('missing-claim', function () { return MG.seed({ from: 'wit37-mg' }).reason; });
      trip('missing-host', function () { return MG.seed({ claim: 'wit37空宿主' }).reason; });
      trip('already-seeded', function () {
        MG.seed({ claim: 'wit37 同一句', from: 'wit37-mg' });
        return MG.seed({ claim: 'wit37 同一句', from: 'wit37-mg' }).reason;
      });
      const MGID = MG.seed({ claim: 'wit37 要被纠偏的话', from: 'wit37-mg' }).id;
      trip('missing-corrector', function () {
        return MG.correct({ id: MGID, proof: { kind: 'witness', ref: 'x' } }).reason;
      });
      trip('missing-proof', function () { return MG.correct({ id: MGID, by: 'wit37-mg2' }).reason; });
      trip('bad-proof-kind', function () {
        return MG.correct({ id: MGID, by: 'wit37-mg2', proof: { kind: 'rumor', ref: '街谈' } }).reason;
      });
      trip('empty-proof-ref', function () {
        return MG.correct({ id: MGID, by: 'wit37-mg2', proof: { kind: 'witness' } }).reason;
      });
      trip('corrected', function () {
        MG.correct({ id: MGID, by: 'wit37-mg2', proof: { kind: 'witness', ref: '更夫' } });
        return MG.spread({ id: MGID }).reason;
      });
      trip('already-corrected', function () {
        return MG.correct({ id: MGID, by: 'wit37-mg2', proof: { kind: 'document', ref: 'a' } }).reason;
      });
      trip('not-found', function () { return MG.spread({ id: 'meme_wit37_nope' }).reason; });
      // ── ② schism-seats（EXV37-04）：分裂与合派的四个拒收 ──
      const SS = WA.schismSeats;
      const side = function (who, names) {
        return { who: who, members: names.map(function (n) { return { who: n, w: 1 }; }) };
      };
      want('bad-seats', 'V37 B3：分席给负数（-1）⇒ 拒收 bad-seats');
      want('bad-stock', 'V37 B3：分库给负数（-1）⇒ 拒收 bad-stock');
      want('bad-branches', 'V37 B3：同一个人同时出现在两派名单里 ⇒ 拒收 bad-branches 并报重叠人');
      want('already-split', 'V37 B3：同一势力分第二次 ⇒ 拒收 already-split（不覆盖第一次的分席账）');
      want('already-rejoined', 'V37 B3：同一势力合派第二次 ⇒ 拒收 already-rejoined');
      trip('bad-seats', function () {
        return SS.split({ faction: 'wit37-s0', why: '分家', seats: -1, keep: side('旧派', ['甲']), split: side('新派', ['乙']) }).reason;
      });
      trip('bad-stock', function () {
        return SS.split({ faction: 'wit37-s0', why: '分家', seats: 6, stock: -1, keep: side('旧派', ['甲']), split: side('新派', ['乙']) }).reason;
      });
      trip('bad-branches', function () {
        return SS.split({ faction: 'wit37-s0', why: '分家', seats: 6, keep: side('旧派', ['甲']), split: side('新派', ['甲']) }).reason;
      });
      trip('already-split', function () {
        SS.split({ faction: 'wit37-s1', why: '分家', seats: 6, keep: side('旧派', ['甲']), split: side('新派', ['乙']) });
        return SS.split({ faction: 'wit37-s1', why: '再分', seats: 6, keep: side('旧派', ['甲']), split: side('新派', ['乙']) }).reason;
      });
      trip('already-rejoined', function () {
        SS.split({ faction: 'wit37-s2', why: '分家', seats: 6, keep: side('旧派', ['甲']), split: side('新派', ['乙']) });
        SS.rejoin({ faction: 'wit37-s2' });
        return SS.rejoin({ faction: 'wit37-s2' }).reason;
      });

      // ── ③ pursuit-chain（EXV37-06）：收网的四道前置 + 公罪回执两态 ──
      const PC = WA.pursuitChain;
      want('not-ready', 'V37 B3：线索总量不到 NET_AT 就要收网 ⇒ 拒收 not-ready 并报 total/need');
      want('already-netted', 'V37 B3：已收网的链再落一条线索 ⇒ 拒收 already-netted');
      want('maxed', 'V37 B3：线索已封顶（3 级）再查实一级 ⇒ 拒收 maxed');
      want('warrant-absent', 'V37 B3：收网时公罪簿缺席 ⇒ 回执如实记 warrant-absent（不假装记上了）');
      want('warrant-threw', 'V37 B3：收网时公罪簿抛错 ⇒ 回执如实记 warrant-threw');
      want('pending', 'V37 B3：收网两段之间链上留的是 warrant.reason = pending（读口看得见，不是「已记上」）');
      trip('not-ready', function () {
        PC.witness({ chain: 'wit37-p0', who: '老秦', clue: '夜里的灯' });
        PC.witness({ chain: 'wit37-p0', who: '老秦', clue: '墙上的字' });
        return PC.net({ chain: 'wit37-p0' }).reason;
      });
      trip('already-netted', function () {
        PC.witness({ chain: 'wit37-p1', who: '老秦', clue: '甲', level: 3 });
        PC.witness({ chain: 'wit37-p1', who: '老秦', clue: '乙', level: 3 });
        const r = PC.net({ chain: 'wit37-p1' });
        if (!r || r.ok !== true) return 'net-failed';
        return PC.witness({ chain: 'wit37-p1', who: '老秦', clue: '丙' }).reason;
      });
      trip('maxed', function () {
        PC.witness({ chain: 'wit37-p2', who: '老秦', clue: '封顶的线索', level: 3 });
        return PC.investigate({ chain: 'wit37-p2', clue: '封顶的线索' }).reason;
      });
      trip('warrant-absent', function () {
        const orig = WA.warrant; WA.warrant = null;
        try {
          PC.witness({ chain: 'wit37-p3', who: '老秦', clue: '甲', level: 3 });
          PC.witness({ chain: 'wit37-p3', who: '老秦', clue: '乙', level: 3 });
          const r = PC.net({ chain: 'wit37-p3' });
          return r && r.warrant && r.warrant.reason;
        } finally { WA.warrant = orig; }
      });
      trip('warrant-threw', function () {
        const orig = WA.warrant;
        WA.warrant = { report: function () { throw new Error('boom'); } };
        try {
          PC.witness({ chain: 'wit37-p4', who: '老秦', clue: '甲', level: 3 });
          PC.witness({ chain: 'wit37-p4', who: '老秦', clue: '乙', level: 3 });
          const r = PC.net({ chain: 'wit37-p4' });
          return r && r.warrant && r.warrant.reason;
        } finally { WA.warrant = orig; }
      });
      trip('pending', function () {
        // 收网的第一段事务里 row.warrant 先写成 pending，第二段才写回执 ⇒ 中间那一瞬
        //   只能从公罪簿回调里用**公开读口**看见（不给内部字段开口子）。
        const orig = WA.warrant;
        let saw = null;
        WA.warrant = { report: function () {
          const r = PC.read({ chain: 'wit37-p5' });
          saw = (r && r.warrant && r.warrant.reason) || null;
          return { ok: false, reason: 'witness-no-warrant' };
        } };
        try {
          PC.witness({ chain: 'wit37-p5', who: '老秦', clue: '甲', level: 3 });
          PC.witness({ chain: 'wit37-p5', who: '老秦', clue: '乙', level: 3 });
          PC.net({ chain: 'wit37-p5' });
          return saw;
        } finally { WA.warrant = orig; }
      });

      // ── ④ bargain-session（EXV37-07）：还价的出价门与谈崩留痕两态 ──
      const BS = WA.bargainSession;
      want('session-already-open', 'V37 B3：同一物同一卖主已有议价开着 ⇒ 拒收 session-already-open（与 hazard 成功面的 already-open 分名，v2.652.0 拆名）');
      want('bad-offer', 'V37 B3：出价给了 0 ⇒ 拒收 bad-offer（不按「白拿」处理）');
      want('grudge-absent', 'V37 B3：谈崩时仇恨簿缺席 ⇒ out.grudge 如实记 grudge-absent');
      want('grudge-threw', 'V37 B3：谈崩时仇恨簿抛错 ⇒ out.grudge 如实记 grudge-threw');
      trip('session-already-open', function () {
        const o = BS.open({ item: 'wit37-已开', seller: '王二', ask: 80, cost: 40, patience: 3 });
        if (!o || o.ok !== true) return 'open-failed';
        const r = BS.open({ item: 'wit37-已开', seller: '王二', ask: 80, cost: 40, patience: 3 });
        BS.settle({ id: o.id, n: 80 });
        return r && r.reason;
      });
      trip('bad-offer', function () {
        const o = BS.open({ item: 'wit37-刀', seller: '王二', ask: 80, cost: 40, patience: 3 });
        if (!o || o.ok !== true) return 'open-failed';
        const r = BS.offer({ id: o.id, n: 0 });
        BS.settle({ id: o.id, n: 80 });        // 收卷：不给下趟留一个 open 的会话
        return r && r.reason;
      });
      trip('grudge-absent', function () {
        const orig = WA.playerGrudge; WA.playerGrudge = null;
        try {
          const o = BS.open({ item: 'wit37-伞', seller: '王二', ask: 80, cost: 40, patience: 1 });
          if (!o || o.ok !== true) return 'open-failed';
          const r = BS.offer({ id: o.id, n: 10 });    // 压到成本以下且耐心 1 ⇒ 谈崩
          return r && r.grudge && r.grudge.reason;
        } finally { WA.playerGrudge = orig; }
      });
      trip('grudge-threw', function () {
        const orig = WA.playerGrudge;
        WA.playerGrudge = { add: function () { throw new Error('boom'); } };
        try {
          const o = BS.open({ item: 'wit37-灯', seller: '王二', ask: 80, cost: 40, patience: 1 });
          if (!o || o.ok !== true) return 'open-failed';
          const r = BS.offer({ id: o.id, n: 10 });
          return r && r.grudge && r.grudge.reason;
        } finally { WA.playerGrudge = orig; }
      });

      // ── ⑤ haul-risk（EXV37-08）：地形不认 + 罚不起 ──
      const HR = WA.haulRisk;
      want('unknown-terrain', 'V37 B3：走货报了一个不认的地形（火星）⇒ 拒收 unknown-terrain 并报允许集');
      trip('unknown-terrain', function () {
        return HR.plan({ route: 'wit37-西市到码头', terrain: '火星', qty: 5 }).reason;
      });
      trip('cost-short', function () {
        return HR.travel({ route: 'wit37-雪线', terrain: '雪岭', qty: 40, risk: 0.3, money: 1 }).reason;
      });

      // ── ⑥ insolvency（EXV37-09）：不是「没钱」的人不许清算 ──
      want('not-negative', 'V37 B3：净资产为正却要清算 ⇒ 拒收 not-negative（清算不是随手可用的武器）');
      trip('not-negative', function () {
        return WA.insolvency.liquidate({ who: 'wit37-rich', assets: { money: 100 },
          debts: [{ to: '张三', amount: 10, kind: 'debt' }] }).reason;
      });

      // ── ⑦ affection-decay（EXV37-01）：断要有原因 ──
      want('bad-cause', 'V37 B3：一次性断关系却没给原因 ⇒ 拒收 bad-cause（不许无由地掉一档）');
      trip('bad-cause', function () { return WA.affectionDecay.cut({ who: 'wit37-谁', why: '' }).reason; });

      // ── ⑧ inheritance-event（EXV37-03）：分家的六个拒收 ──
      const IE = WA.inheritanceEvent;
      want('bad-heirs', 'V37 B3：继承名单不是数组 ⇒ 拒收 bad-heirs（可空数组，但不许给字符串）');
      want('missing-columns', 'V37 B3：身后五栏一栏都没给 ⇒ 拒收 missing-columns 并报五栏名');
      want('elsewhere-absent', 'V37 B3：无人继承且彼方池缺席 ⇒ out.pooled 如实记 elsewhere-absent（不静默丢遗物）');
      want('no-heirs', 'V37 B3：对无主移交单认领 ⇒ 拒收 no-heirs');
      want('not-heir', 'V37 B3：名单外的人来认领 ⇒ 拒收 not-heir');
      want('no-such-order', 'V37 B3：认领一张不存在的移交单 ⇒ 拒收 no-such-order');
      trip('bad-heirs', function () { return IE.onDeath({ who: 'wit37-d0', heirs: '张三' }).reason; });
      trip('missing-columns', function () { return IE.onDeath({ who: 'wit37-d1' }).reason; });
      trip('elsewhere-absent', function () {
        const orig = WA.elsewhere; WA.elsewhere = null;
        try {
          const r = IE.onDeath({ who: 'wit37-d2', heirs: [], keys: ['旧钥匙'] });
          return r && r.pooled && r.pooled.reason;
        } finally { WA.elsewhere = orig; }
      });
      trip('no-heirs', function () {
        IE.onDeath({ who: 'wit37-d3', heirs: [], keys: ['旧钥匙'] });
        const v = (IE.view().rows || []).filter(function (r) { return r.who === 'wit37-d3'; })[0];
        if (!v) return 'no-order';
        return IE.claim({ id: v.id, heir: '张三', column: 'keys' }).reason;
      });
      trip('not-heir', function () {
        IE.onDeath({ who: 'wit37-d4', heirs: [{ who: '甲' }], keys: ['旧钥匙'] });
        const v = (IE.view().rows || []).filter(function (r) { return r.who === 'wit37-d4'; })[0];
        if (!v) return 'no-order';
        return IE.claim({ id: v.id, heir: '乙', column: 'keys' }).reason;
      });
      trip('no-such-order', function () {
        return IE.claim({ id: 'inh:wit37-nope:1', heir: '甲', column: 'keys' }).reason;
      });
    } finally {
      Object.keys(keep).forEach(function (k) {
        try { WA[k].setSettings(keep[k]); } catch (e) { /* 还原失败不静默：下面的读数会当场露出来 */ }
      });
    }
  }
  // ── v2.648.0（V37 B5）：EXV37-13 / 14 / 15 三个新引擎的拒收码 ─────────────
  //   为什么逐条见证：新码既不见证也不入死表 ⇒ 本门禁报「无归属」；
  //   把新码丢进存量基线等于把新债记成旧债（台账不得比现实胖）。
  //   每条都用**产品真 API** 跑出来；会写存档的（era-shift 切换 / collide 记日志）
  //   跑完清回原态，不给后面的见证留残留。
  {
    const ES = WA.eraShift;
    function __resetEra() {
      try { WA.store.transact(function (d) { delete d.eraShift; return true; }); }
      catch (e) { /* 清不掉就带着残留跑：见证只认「跑出的码」 */ }
    }
    want('bad-epoch', 'V37 EXV37-13：表外纪元整次拒收，并带出可选词表');
    trip('bad-epoch', function () { __resetEra(); return ES.shift('no-such-epoch').reason; });

    want('same-epoch', 'V37 EXV37-13：同纪元重复切换拒收（时间轴不许刷假标记）');
    trip('same-epoch', function () {
      __resetEra();
      ES.shift('anarchy_fracture');
      return ES.shift('anarchy_fracture').reason;
    });

    want('etiquette-absent', 'V37 EXV37-13：etiquette 缺席时忌栏如实报「没落地」');
    trip('etiquette-absent', function () {
      __resetEra();
      const keep = WA.etiquette;
      try {
        WA.etiquette = null;
        const r = ES.shift('warlord_collapse');
        return (r && r.columns && r.columns.taboo && r.columns.taboo.landed) ? r.columns.taboo.landed.reason : '';
      } finally { WA.etiquette = keep; __resetEra(); }
    });

    want('etiquette-threw', 'V37 EXV37-13：etiquette 抛错时忌栏如实报 threw（不静默当成功）');
    trip('etiquette-threw', function () {
      __resetEra();
      const keep = WA.etiquette;
      try {
        WA.etiquette = { register: function () { throw new Error('wit-etiquette'); } };
        const r = ES.shift('warlord_collapse');
        return (r && r.columns && r.columns.taboo && r.columns.taboo.landed) ? r.columns.taboo.landed.reason : '';
      } finally { WA.etiquette = keep; __resetEra(); }
    });
  }
  {
    const RR = WA.routeRecompute;
    want('roads-absent', 'V37 EXV37-14：atlas 与地图文档都没有路网端点 ⇒ 报 roads-absent（不编路）');
    trip('roads-absent', function () {
      const a = WA.atlas, m = WA.mapEditor;
      try { WA.atlas = null; WA.mapEditor = null; return RR.roads().reason; }
      finally { WA.atlas = a; WA.mapEditor = m; }
    });

    want('geo-absent', 'V37 EXV37-14：地貌引擎缺席 ⇒ 断点清单报 geo-absent（不猜哪条断）');
    trip('geo-absent', function () {
      const g = WA.geophysicalReshaping;
      try {
        WA.geophysicalReshaping = null;
        return RR.blocked([{ id: 'wit-r1', from: 'A', to: 'B' }]).reason;
      } finally { WA.geophysicalReshaping = g; }
    });

    want('no-terrain', 'V37 EXV37-14：路径上没有任何可识别地形 ⇒ 代价报 no-terrain');
    trip('no-terrain', function () {
      const r = RR.recompute({ from: 'A', to: 'B', roads: [{ id: 'wit-rt', from: 'A', to: 'B', lane: 'zzz' }] });
      return (r && r.cost) ? r.cost.reason : '';
    });

    want('haul-risk-absent', 'V37 EXV37-14：haul-risk 缺席 ⇒ 路照算、代价如实报 haul-risk-absent');
    trip('haul-risk-absent', function () {
      const h = WA.haulRisk;
      try {
        WA.haulRisk = null;
        const r = RR.recompute({ from: 'A', to: 'B', roads: [{ id: 'wit-hr', from: 'A', to: 'B', lane: 'road' }] });
        return (r && r.cost) ? r.cost.reason : '';
      } finally { WA.haulRisk = h; }
    });
  }
  {
    const EC = WA.eventCollision;
    want('interrupt-absent', 'V37 EXV37-15：抢话引擎缺席 ⇒ 留痕如实报 interrupt-absent（不假装记了）');
    trip('interrupt-absent', function () {
      const ic = WA.interruptCost;
      try {
        WA.interruptCost = null;
        return EC.collide({ a: { id: 'wit-ia', persons: [{ who: '甲', status: 1 }] },
          b: { id: 'wit-ib', persons: [{ who: '乙', status: 0 }] } }).landed.reason;
      } finally { WA.interruptCost = ic; }
    });

    want('no-persons', 'V37 EXV37-15：两件都没有在场者 ⇒ 裁决成立、留痕说清没人可记');
    trip('no-persons', function () {
      return EC.collide({ a: { id: 'wit-np1' }, b: { id: 'wit-np2' } }).landed.reason;
    });

    want('same-event', 'V37 EXV37-15：同一件事跟自己裁 ⇒ same-event（不许自己挤自己）');
    trip('same-event', function () {
      return EC.collide({ a: { id: 'wit-same' }, b: { id: 'wit-same' } }).reason;
    });
  }
  // ── v2.648.0（V37 B6）：payoff-deadline / interlude-tick / intervention-meter
  //   三台新引擎的拒收码见证 ──────────────────────────────────────────────────
  //   为什么这些见证必须自带 store：三台读的都是**存档里的树与账**（种子四态、
  //   轮次指令、欠债），而 reject 是共用进程，前面上百条见证早把存档搅成混合态。
  //   拿现场存档当夹具 ⇒ 「跑得出」就依赖执行顺序（本仓最讨厌的那类判据）。
  //   这里给一台**内存 store**（只实现引擎真正用到的 get / transact 两个口），
  //   每条见证自带干净初值，跑完原样换回真 store。
  //   划清边界：换掉的只是**存档**，被测的仍是真引擎真判据 —— 没有给引擎打桩。
  function __witStore(init) {
    const doc = JSON.parse(JSON.stringify(init || {}));
    return {
      get: function () { return JSON.parse(JSON.stringify(doc)); },
      transact: function (fn) {
        const draft = JSON.parse(JSON.stringify(doc));
        const out = fn(draft);
        Object.keys(doc).forEach(function (k) { delete doc[k]; });
        Object.keys(draft).forEach(function (k) { doc[k] = draft[k]; });
        return out;
      },
      init: function () { },
      chatId: function () { return 'wit-b6'; }
    };
  }
  /**
   * 换存档 + 换设置总线后跑一段。
   *   设置总线回 `{}`：三台的 settings() 于是取 DEF（enabled 默认 true）——
   *   不能沿用现场设置，否则前面若有见证把家族调成 allOff，这里就只会拿到 disabled。
   */
  function __wit(init, fn) {
    const keepStore = WA.store, keepSB = WA.settingsBus;
    try {
      WA.store = __witStore(init);
      WA.settingsBus = { read: function () { return {}; } };
      return fn();
    } finally { WA.store = keepStore; WA.settingsBus = keepSB; }
  }
  /** 一棵种子的存档（status 缺省 planted）。 */
  function __witSeed(id, status) {
    return { foreshadowTree: { trees: [{ id: id, title: id, status: status || 'planted' }] } };
  }
  {
    const PD = WA.payoffDeadline, IT = WA.interludeTick, IM = WA.interventionMeter;

    want('no-seeds', 'V37 EXV37-16：存档里一棵种子都没有 ⇒ 报 no-seeds（不凭空造种子来定期限）');
    trip('no-seeds', function () {
      return __wit({}, function () { return PD.deadline({ id: 'wit-x' }).reason; });
    });
    want('read', 'V37 EXV37-16：超期清单读成功时如实报 read（空清单也是读过了，不是没读）');
    trip('read', function () {
      return __wit({}, function () { return PD.overdue({ at: 0 }).reason; });
    });
    want('unchanged', 'V37 EXV37-16：同一条种子用同样天数再设一次 ⇒ 报 unchanged 且不推后 dueAt');
    trip('unchanged', function () {
      return __wit(__witSeed('wit-u', 'planted'), function () {
        PD.deadline({ id: 'wit-u', days: 5, at: 1000 });
        return PD.deadline({ id: 'wit-u', days: 5, at: 1000 }).reason;
      });
    });
    want('already-paid', 'V37 EXV37-16：同一条种子回收两次 ⇒ 第二次报 already-paid（不重记账）');
    trip('already-paid', function () {
      return __wit(__witSeed('wit-p', 'planted'), function () {
        PD.pay({ id: 'wit-p', by: 'wit', at: 2000 });
        return PD.pay({ id: 'wit-p', by: 'wit', at: 3000 }).reason;
      });
    });
    want('source-closed', 'V37 EXV37-16：种子已离场（decayed）还去记回收 ⇒ 报 source-closed（不假装收回）');
    trip('source-closed', function () {
      return __wit(__witSeed('wit-sc', 'decayed'), function () {
        return PD.pay({ id: 'wit-sc', by: 'wit', at: 2000 }).reason;
      });
    });

    want('zero-days', 'V37 EXV37-17：推进 0 天 ⇒ 直接报 zero-days（一个源都不碰）');
    trip('zero-days', function () {
      return __wit({}, function () { return IT.tick({ days: 0 }).reason; });
    });
    want('needs-rounds', 'V37 EXV37-17：没给轮数 ⇒ 伤病源如实记 needs-rounds 缺口（不按天瞎推）');
    tripDeep('needs-rounds', function () {
      return __wit({}, function () { return IT.tick({ days: 3, at: 3 * 86400000 }); });
    });
    want('no-open-debt', 'V37 EXV37-17：账上没有未结欠债 ⇒ 计息源如实记 no-open-debt 缺口');
    tripDeep('no-open-debt', function () {
      return __wit({}, function () { return IT.tick({ days: 3, at: 3 * 86400000 }); });
    });
    want('unmeasured', 'V37 EXV37-17：有种子没定期限 ⇒ 回收源记 unmeasured 缺口（不当作没超期）');
    tripDeep('unmeasured', function () {
      return __wit(__witSeed('wit-um', 'planted'), function () {
        return IT.tick({ days: 3, at: 3 * 86400000 });
      });
    });

    want('no-turn', 'V37 EXV37-18：没给轮次就登记指令 ⇒ 报 no-turn（分母挂不上轮次就不记）');
    trip('no-turn', function () {
      return __wit({}, function () {
        return IM.declare({ orders: [{ id: 'o1', text: '闭嘴' }] }).reason;
      });
    });
    want('too-many-orders', 'V37 EXV37-18：一轮 41 条指令超上限 40 ⇒ 报 too-many-orders（拒收而非截断）');
    trip('too-many-orders', function () {
      return __wit({}, function () {
        const many = [];
        for (let i = 0; i < 41; i++) many.push({ id: 'o' + i, text: '第' + i + '条' });
        return IM.declare({ turn: 'wit-t', orders: many, at: 1 }).reason;
      });
    });
    want('no-order-id', 'V37 EXV37-18：落点没给指令 id ⇒ 报 no-order-id（说不清是哪条落地就不记）');
    trip('no-order-id', function () {
      return __wit({}, function () {
        return IM.land({ turn: 'wit-t', source: 'injury-state' }).reason;
      });
    });
    want('already-landed', 'V37 EXV37-18：同一条指令落两次 ⇒ 第二次报 already-landed（分子不许重复计）');
    trip('already-landed', function () {
      return __wit({}, function () {
        IM.declare({ turn: 'wit-t', orders: [{ id: 'o1', text: '闭嘴' }], at: 1 });
        IM.land({ turn: 'wit-t', id: 'o1', source: 'injury-state', what: '照做', at: 2 });
        return IM.land({ turn: 'wit-t', id: 'o1', source: 'injury-state', what: '照做', at: 3 }).reason;
      });
    });
  }
  // ── v2.651.0（V38 B5）：pace-write 的透传码 ─────────────────────────────
  //   `owner-rejected` 是「翻译层把 owner 的拒收原样报出去」的那条码：它不是本台自己判的，
  //   而是 story-tone 说不行时的如实转述。为什么要立见证：新码若既不见证也不入死表，
  //   reject-code 门禁就报「无归属」，而把它塞进「存量未分类」基线是把新债当旧债。
  //   见证手法：把 owner 的 set 临时换成拒收桩，真调 WA.paceWrite.setPace，
  //   读完 reason 立刻在 finally 里还原 —— 不靠顺序活着。
  {
    const PW = WA.paceWrite, ST = WA.storyTone;
    want('owner-rejected', 'V38 EXV38-15：story-tone 拒收这一拨 ⇒ pace-write 原样透传 owner-rejected（不吞成成功）');
    trip('owner-rejected', function () {
      if (!PW || typeof PW.setPace !== 'function' || !ST || typeof ST.set !== 'function') return null;
      const bak = ST.set;
      try {
        ST.set = function () { return { ok: false, reason: 'disabled' }; };
        const r = PW.setPace({ pace: 'tighten', who: '__wit-owner-rejected' });
        return r && r.reason;
      } finally { ST.set = bak; }
    });
  }
  // ── v2.653.0（V39 E1）：记忆腐蚀三台（01/02/03）的五个新拒收码 ─────────────
  //   为什么必须逐个立见证：新码若既不见证也不入死表，reject-code 门禁报「无归属」；
  //   而把它们塞进「存量未分类」基线是**把新债当旧债**（台账不得比现实胖）。
  //   三条纪律：
  //     ① 见证用产品真 API 跑出码，不靠断言自证；
  //     ② 三台引擎默认关闭，故每段先开、finally 里还原（不靠顺序活着）；
  //     ③ `flashbulb-absent` 只在 cappedBy 里透传（顶层 reason 是 ok:true），
  //        故用 tripDeep —— 它是「被如实记下来」的码，不是「调用失败」的码。
  {
    const ME = WA.memoryEntropy, TD = WA.testimonyDrift, NB = WA.nostalgiaBias, FBK = WA.flashbulbLock, RD = WA.recordDecay, MCF = WA.memoryConflict, AMS = WA.anonymousMass, CCG = WA.crowdContagion, WPL = WA.witnessPool, RWT = WA.rumorWeather, SFC = WA.strangerFace, MSM = WA.massMemory, CBG = WA.coincidenceBudget, WPR = WA.worldPromise, TDN = WA.timeDensity, PGR = WA.protagonistGravity, IDF = WA.idleFill, CGI = WA.consequenceInterest;
    const O = '就在昨夜三更，他大概杀了七个人，我好像听见有人喊。';
    const __keep = {};
    [['memoryEntropy', ME], ['testimonyDrift', TD], ['nostalgiaBias', NB], ['flashbulbLock', FBK], ['recordDecay', RD], ['memoryConflict', MCF], ['anonymousMass', AMS], ['crowdContagion', CCG], ['witnessPool', WPL], ['rumorWeather', RWT], ['strangerFace', SFC], ['massMemory', MSM], ['coincidenceBudget', CBG], ['worldPromise', WPR], ['timeDensity', TDN], ['protagonistGravity', PGR], ['idleFill', IDF], ['consequenceInterest', CGI]].forEach(function (p) {
      const ns = p[1];
      try { if (ns && typeof ns.getSettings === 'function') __keep[p[0]] = ns.getSettings(); } catch (e) { /* 读不出不还原 */ }
    });
    try {
      // 开启十八台（见证要在「引擎工作」的状态下才有意义：关着时全是 disabled）
      [ME, TD, NB, FBK, RD, MCF, AMS, CCG, WPL, RWT, SFC, MSM, CBG, WPR, TDN, PGR, IDF, CGI].forEach(function (ns) {
        try { if (ns && typeof ns.setSettings === 'function') ns.setSettings({ enabled: true }); } catch (e) { /* 开不了就如实跑不出 */ }
      });

      // ① bad-count：testimonyDrift 的复述次数不是正整数
      //    「1.5 次复述」是算术不是故事 —— 拒收而非四舍五入，否则「说了几次」被悄悄改。
      want('bad-count', 'V39 EXV39-02：口述漂移的复述次数 1.5 ⇒ 拒收 bad-count（不四舍五入）');
      trip('bad-count', function () {
        if (!TD || typeof TD.retell !== 'function') return null;
        const r = TD.retell({ id: '__wit-bad-count', text: O }, 1.5);
        return r && r.reason;
      });

      // ② bad-times：nostalgiaBias 的想起次数不是正整数
      want('bad-times', 'V39 EXV39-03：怀旧偏置的想起次数 1.5 ⇒ 拒收 bad-times（次数必须是正整数）');
      trip('bad-times', function () {
        if (!NB || typeof NB.recall !== 'function') return null;
        const r = NB.recall({ id: '__wit-bad-times', text: O, valence: 1, intensity: 0.5 }, 1.5);
        return r && r.reason;
      });

      // ③ flashbulb-absent：memory-entropy 问闪光灯锁、owner 不在场
      //    这是**如实记账**而不是错误：记忆照样推演，只是把「锁缺席」写进 cappedBy。
      //    故用 tripDeep —— 顶层 ok:true，码在返回体里。
      want('flashbulb-absent', 'V39 EXV39-01：闪光灯锁 owner 不在场 ⇒ decay 返回体如实记 cappedBy=flashbulb-absent');
      tripDeep('flashbulb-absent', function () {
        if (!ME || typeof ME.decay !== 'function') return null;
        const bak = WA.flashbulbLock;
        try {
          WA.flashbulbLock = undefined;   // 模拟 owner 不在场
          const r = ME.decay({ id: '__wit-fb-absent', text: O, emotion: 0.2, sinceTurn: 0 }, 5);
          return r && r.cappedBy;
        } finally { WA.flashbulbLock = bak; }
      });

      // ④ not-tracked：查一件没登记过的事
      want('not-tracked', 'V39 EXV39-01：memory-entropy.refresh 对未登记的 id ⇒ not-tracked（不假装刷新成功）');
      trip('not-tracked', function () {
        if (!ME || typeof ME.refresh !== 'function') return null;
        const r = ME.refresh('__wit-never-seen', 5);
        return r && r.reason;
      });

      // ⑤ turn-unknown：既没给轮号、也问不到 owner
      //    不编 0：编 0 等于把「不知道过了多久」说成「刚发生」。
      want('turn-unknown', 'V39 EXV39-01：decay 未给轮号且 evolution 取不到 ⇒ 拒收 turn-unknown（不编 0）');
      trip('turn-unknown', function () {
        if (!ME || typeof ME.decay !== 'function') return null;
        const bak = WA.evolution;
        try {
          WA.evolution = undefined;
          const r = ME.decay({ id: '__wit-turn-unknown', text: O }, undefined);
          return r && r.reason;
        } finally { WA.evolution = bak; }
      });
      // ⑥ missing-by / missing-why：flashbulbLock.revoke 必须留据（不许静默解锁）
      //    解锁会改变 01 的推演结果（记忆开始烂），所以谁推翻、为什么必须落到账上，
      //    否则读者会看到「他明明记得，怎么突然忘了」。
      want('missing-by', 'V39 EXV39-04：flashbulbLock.revoke 缺 by ⇒ missing-by（不许静默解锁）');
      trip('missing-by', function () {
        const FB = WA.flashbulbLock;
        if (!FB || typeof FB.revoke !== 'function') return null;
        return FB.revoke({ id: '__wit-fb-missing-by', why: '想不起来就解了吧' }).reason;
      });
      want('missing-why', 'V39 EXV39-04：flashbulbLock.revoke 缺 why ⇒ missing-why');
      trip('missing-why', function () {
        const FB = WA.flashbulbLock;
        if (!FB || typeof FB.revoke !== 'function') return null;
        return FB.revoke({ id: '__wit-fb-missing-why', by: '林九' }).reason;
      });
      // ⑦ already-revoked：重复推翻不重复记账
      want('already-revoked', 'V39 EXV39-04：flashbulbLock 对已推翻的再推翻 ⇒ already-revoked');
      trip('already-revoked', function () {
        const FB = WA.flashbulbLock;
        if (!FB || typeof FB.lock !== 'function') return null;
        FB.lock({ id: '__wit-fb-revtwice', text: '那一夜', emotion: 0.95 }, 1);
        FB.revoke({ id: '__wit-fb-revtwice', by: '林九', why: '他后来想起来了' });
        return FB.revoke({ id: '__wit-fb-revtwice', by: '林九', why: '再解一次' }).reason;
      });
      // ⑧ below-threshold：情绪不到阈值不锁（本台与「全锁」的分界线）
      want('below-threshold', 'V39 EXV39-04：flashbulbLock 对情绪 0.3（< 阈值 0.85）⇒ below-threshold（不越权锁）');
      trip('below-threshold', function () {
        const FB = WA.flashbulbLock;
        if (!FB || typeof FB.lock !== 'function') return null;
        return FB.lock({ id: '__wit-fb-below', text: '上周三的午饭', emotion: 0.3 }, 1).reason;
      });
    // ⑨ bad-medium / year-unknown：recordDecay（EXV39-05）的两条新码
      //    `bad-medium` 是本台的存在理由：载体决定速率，若载体可以随便传，
      //    「石碑比纸耐久」就不再是世界的性质，而成了调用方的参数。
      //    `year-unknown` 同 memory-entropy 的 turn-unknown：不编 0（编 0 = 说「刚刻上去的」）。
      want('bad-medium', 'V39 EXV39-05：记载衰减对不认识的载体（bamboo）⇒ bad-medium（不默认成纸）');
      trip('bad-medium', function () {
        const RD = WA.recordDecay;
        if (!RD || typeof RD.read !== 'function') return null;
        return RD.read({ id: '__wit-rd-bad-med', text: '那年冬月', medium: 'bamboo', sinceYear: 0 }, 500).reason;
      });
      want('year-unknown', 'V39 EXV39-05：记载衰减的年份不可信 ⇒ year-unknown（不编 0）');
      trip('year-unknown', function () {
        const RD = WA.recordDecay;
        if (!RD || typeof RD.read !== 'function') return null;
        return RD.read({ id: '__wit-rd-year', text: '那年冬月', medium: 'stone', sinceYear: 0 }, 'later').reason;
      });
      // ⑩ memoryConflict（EXV39-06）的三条新码
      //    `none-credible` 是「两份都只剩标点」的裁决结果 —— 它必须**可达**，
      //    否则本台就成了「无论多烂都要挑一个赢家」的假裁决器。
      {
        const MC = WA.memoryConflict;
        want('bad-claims', 'V39 EXV39-06：记忆冲突裁决的 claims 不是数组 ⇒ bad-claims');
        trip('bad-claims', function () {
          if (!MC || typeof MC.resolve !== 'function') return null;
          return MC.resolve({ id: '__wit-mc-shape' }, 0).reason;
        });
        want('no-claims', 'V39 EXV39-06：claims 空数组 ⇒ no-claims（没有说法可裁）');
        trip('no-claims', function () {
          if (!MC || typeof MC.resolve !== 'function') return null;
          return MC.resolve({ id: '__wit-mc-empty', claims: [] }, 0).reason;
        });
        want('none-credible', 'V39 EXV39-06：两份都只剩标点 ⇒ none-credible（不假装有赢家）');
        trip('none-credible', function () {
          if (!MC || typeof MC.resolve !== 'function') return null;
          return MC.resolve({ id: '__wit-mc-none', claims: [
            { who: 'a', text: '……', medium: 'stone' }, { who: 'b', text: '？？', medium: 'paper' }
          ] }, 0).reason;
        });
        want('too-many-claims', 'V39 EXV39-06：说法超过 maxClaims ⇒ too-many-claims（有界）');
        trip('too-many-claims', function () {
          if (!MC || typeof MC.resolve !== 'function') return null;
          const many = [];
          for (let i = 0; i < 20; i++) many.push({ who: 'w' + i, text: '来了' + (i + 1) + '个人' });
          return MC.resolve({ id: '__wit-mc-many', claims: many }, 0).reason;
        });
      }
    // ⑪ anonymousMass（EXV39-07）：把「无名者」的计数纪律钉住
      //    `missing-reason` 是本台的核心：人少了必须说得清是死了、走了、被征了还是逃了。
      //    没有这条，「城里少了三百人」就成了一件永远查不出原因的事。
      {
        const AM = WA.anonymousMass;
        want('missing-reason', 'V39 EXV39-07：无名之众的减法不给理由 ⇒ missing-reason（不许「人少了但不知道为什么」）');
        trip('missing-reason', function () {
          if (!AM || typeof AM.add !== 'function') return null;
          AM.add({ tag: '__wit-am-nr', count: 400 });
          return AM.shift({ tag: '__wit-am-nr', delta: -100 }).reason;
        });
        want('bad-reason', 'V39 EXV39-07：无名之众的理由不在封闭表里 ⇒ bad-reason（写不出来的理由不许用）');
        trip('bad-reason', function () {
          if (!AM || typeof AM.shift !== 'function') return null;
          AM.add({ tag: '__wit-am-br', count: 10 });
          return AM.shift({ tag: '__wit-am-br', delta: -1, reason: '__not-a-reason' }).reason;
        });
        want('too-many-tags', 'V39 EXV39-07：无名之众的人群类超过上限 ⇒ too-many-tags（不许无界增长）');
        trip('too-many-tags', function () {
          if (!AM || typeof AM.setSettings !== 'function') return null;
          const bak = AM.getSettings();
          try {
            AM.setSettings({ maxTags: 4 });
            ['__w1', '__w2', '__w3', '__w4', '__w5'].forEach(function (t) { AM.add({ tag: t, count: 1 }); });
            return AM.add({ tag: '__w6', count: 1 }).reason;
          } finally { AM.setSettings(bak); }
        });
        want('missing-tag', 'V39 EXV39-07：无名之众的记账缺人群类 ⇒ missing-tag（没有 tag 的人群无法归账）');
        trip('missing-tag', function () {
          if (!AM || typeof AM.add !== 'function') return null;
          return AM.add({ count: 100 }).reason;
        });
      }
      // ⑫ crowdContagion（EXV39-08）：人群传染的四条码
      //    `bad-rounds` 是本台的核心：传 1.5 轮是算术，不是故事。
      //    `missing-emotion` 是「不自造情绪」的执法点：调用方得说清传的是什么。
      {
        const CC = WA.crowdContagion;
        want('missing-crowd', 'V39 EXV39-08：人群传染缺人群 ⇒ missing-crowd（没有 crowd 的情绪无从附着）');
        trip('missing-crowd', function () {
          if (!CC || typeof CC.seed !== 'function') return null;
          return CC.seed({ emotion: 'fear' }).reason;
        });
        want('missing-emotion', 'V39 EXV39-08：人群传染缺情绪名 ⇒ missing-emotion（本台不自造情绪）');
        trip('missing-emotion', function () {
          if (!CC || typeof CC.seed !== 'function') return null;
          return CC.seed({ crowd: '__wit-cc-nemo' }).reason;
        });
        want('bad-rounds', 'V39 EXV39-08：人群传染的轮数 1.5 ⇒ bad-rounds（轮数是整数）');
        trip('bad-rounds', function () {
          if (!CC || typeof CC.spread !== 'function') return null;
          CC.seed({ crowd: '__wit-cc-rounds', emotion: 'fear', intensity: 0.05, density: 1 });
          return CC.spread({ crowd: '__wit-cc-rounds' }, 1.5).reason;
        });
        want('too-many-crowds', 'V39 EXV39-08：人群传染的人群数超上限 ⇒ too-many-crowds（有界）');
        trip('too-many-crowds', function () {
          if (!CC || typeof CC.setSettings !== 'function') return null;
          const bak = CC.getSettings();
          try {
            CC.setSettings({ maxCrowds: 2 });
            CC.seed({ crowd: '__c1', emotion: 'fear' });
            CC.seed({ crowd: '__c2', emotion: 'fear' });
            return CC.seed({ crowd: '__c3', emotion: 'fear' }).reason;
          } finally { CC.setSettings(bak); }
        });
        want('too-many-rounds', 'V39 EXV39-08：人群传染的轮数超上限 ⇒ too-many-rounds（不许一次传一千轮）');
        trip('too-many-rounds', function () {
          if (!CC || typeof CC.setSettings !== 'function') return null;
          const bak = CC.getSettings();
          try {
            CC.setSettings({ maxRounds: 5 });
            CC.seed({ crowd: '__c4', emotion: 'fear', intensity: 0.05, density: 1 });
            return CC.spread({ crowd: '__c4' }, 6).reason;
          } finally { CC.setSettings(bak); }
        });
      }
      // ⑬ witnessPool（EXV39-09）：目击者池的五条码
      //    `scene-closed` 与 `already-closed` 是本台的核心：在场人数一旦收场就是**历史**，
      //    不许事后加人（否则「三千人看见」能被改成「五万人看见」）。
      {
        const WP = WA.witnessPool;
        want('missing-scene', 'V39 EXV39-09：目击者池缺场景名 ⇒ missing-scene');
        trip('missing-scene', function () {
          if (!WP || typeof WP.open !== 'function') return null;
          return WP.open({}).reason;
        });
        want('missing-reason', 'V39 EXV39-09：目击者池的离场不给理由 ⇒ missing-reason（人少了必须查得出为什么）');
        trip('missing-reason', function () {
          if (!WP || typeof WP.leave !== 'function') return null;
          WP.open({ scene: '__wit-wp-nr' });
          WP.attend({ scene: '__wit-wp-nr', tag: 't', count: 100 });
          return WP.leave({ scene: '__wit-wp-nr', tag: 't', count: 10 }).reason;
        });
        want('group-absent', 'V39 EXV39-09：目击者池对没到场的群 leave ⇒ group-absent');
        trip('group-absent', function () {
          if (!WP || typeof WP.leave !== 'function') return null;
          WP.open({ scene: '__wit-wp-ga' });
          return WP.leave({ scene: '__wit-wp-ga', tag: 'nobody', count: 1, reason: 'left' }).reason;
        });
        want('scene-closed', 'V39 EXV39-09：目击者池收场后仍要加人 ⇒ scene-closed（不许事后改写历史）');
        trip('scene-closed', function () {
          if (!WP || typeof WP.close !== 'function') return null;
          WP.open({ scene: '__wit-wp-sc' });
          WP.attend({ scene: '__wit-wp-sc', tag: 't', count: 100 });
          WP.close({ scene: '__wit-wp-sc' });
          return WP.attend({ scene: '__wit-wp-sc', tag: 't', count: 5000 }).reason;
        });
        want('already-closed', 'V39 EXV39-09：目击者池重复收场 ⇒ already-closed（结论不可改写）');
        trip('already-closed', function () {
          if (!WP || typeof WP.close !== 'function') return null;
          WP.open({ scene: '__wit-wp-ac' });
          WP.attend({ scene: '__wit-wp-ac', tag: 't', count: 100 });
          WP.close({ scene: '__wit-wp-ac' });
          return WP.close({ scene: '__wit-wp-ac' }).reason;
        });
        want('too-many-scenes', 'V39 EXV39-09：目击者池场景数超上限 ⇒ too-many-scenes（有界）');
        trip('too-many-scenes', function () {
          if (!WP || typeof WP.setSettings !== 'function') return null;
          const bak = WP.getSettings();
          try {
            WP.setSettings({ maxScenes: 4 });
            ['__s1', '__s2', '__s3', '__s4', '__s5'].forEach(function (s) { WP.open({ scene: s }); });
            return WP.open({ scene: '__s6' }).reason;
          } finally { WP.setSettings(bak); }
        });
        want('too-many-groups', 'V39 EXV39-09：目击者池的在场群数超上限 ⇒ too-many-groups（有界）');
        trip('too-many-groups', function () {
          if (!WP || typeof WP.setSettings !== 'function') return null;
          const bak = WP.getSettings();
          try {
            WP.setSettings({ maxGroups: 2 });
            WP.open({ scene: '__g-scene' });
            WP.attend({ scene: '__g-scene', tag: '__g1', count: 1 });
            WP.attend({ scene: '__g-scene', tag: '__g2', count: 1 });
            return WP.attend({ scene: '__g-scene', tag: '__g3', count: 1 }).reason;
          } finally { WP.setSettings(bak); }
        });
      }
      // ⑭ rumorWeather（EXV39-10）：谣言天气的四条码
      //    `no-climate` 是本台的核心：**不替你假设「太平年」**（那等于替世界做了决定）。
      {
        const RW = WA.rumorWeather;
        want('missing-place', 'V39 EXV39-10：谣言天气缺地点 ⇒ missing-place');
        trip('missing-place', function () {
          if (!RW || typeof RW.set !== 'function') return null;
          return RW.set({ dread: 0.5, trust: 0.5 }).reason;
        });
        want('missing-rumor', 'V39 EXV39-10：谣言天气缺谣言名 ⇒ missing-rumor（本台不改写内容）');
        trip('missing-rumor', function () {
          if (!RW || typeof RW.blow !== 'function') return null;
          RW.set({ place: '__wit-rw-mr', dread: 0.5, trust: 0.5 });
          return RW.blow({ place: '__wit-rw-mr', base: 1 }).reason;
        });
        want('no-climate', 'V39 EXV39-10：谣言天气对没定过气候的地点 blow ⇒ no-climate（不默认太平年）');
        trip('no-climate', function () {
          if (!RW || typeof RW.blow !== 'function') return null;
          return RW.blow({ place: '__never-set-climate', rumor: '有鬼', base: 1 }).reason;
        });
        want('bad-base', 'V39 EXV39-10：谣言天气的 base 越界 ⇒ bad-base（低于下限等于不传）');
        trip('bad-base', function () {
          if (!RW || typeof RW.set !== 'function') return null;
          RW.set({ place: '__wit-rw-bb', dread: 0.5, trust: 0.5 });
          return RW.blow({ place: '__wit-rw-bb', rumor: 'r', base: 0.001 }).reason;
        });
        want('too-many-places', 'V39 EXV39-10：谣言天气的地点数超上限 ⇒ too-many-places（有界）');
        trip('too-many-places', function () {
          if (!RW || typeof RW.setSettings !== 'function') return null;
          const bak = RW.getSettings();
          try {
            RW.setSettings({ maxPlaces: 2 });
            RW.set({ place: '__p1', dread: 0.5, trust: 0.5 });
            RW.set({ place: '__p2', dread: 0.5, trust: 0.5 });
            return RW.set({ place: '__p3', dread: 0.5, trust: 0.5 }).reason;
          } finally { RW.setSettings(bak); }
        });
      }
      // ⑮ strangerFace（EXV39-11）：陌生人脸的五条码
      //    `already-named` 是本台的核心：**名字不能静默改写**（认错与冒名必须分得开）。
      {
        const SF = WA.strangerFace;
        want('bad-mark', 'V39 EXV39-11：陌生人脸的自由文本记号 ⇒ bad-mark（记号是封闭表）');
        trip('bad-mark', function () {
          if (!SF || typeof SF.meet !== 'function') return null;
          return SF.meet({ face: '__wit-sf-bm', marks: ['帅'] }).reason;
        });
        want('missing-face', 'V39 EXV39-11：陌生人脸缺 face ⇒ missing-face');
        trip('missing-face', function () {
          if (!SF || typeof SF.meet !== 'function') return null;
          return SF.meet({ marks: ['scar'] }).reason;
        });
        want('missing-marks', 'V39 EXV39-11：陌生人脸没有记号 ⇒ missing-marks（没记号就记不住）');
        trip('missing-marks', function () {
          if (!SF || typeof SF.meet !== 'function') return null;
          return SF.meet({ face: '__wit-sf-nm', marks: [] }).reason;
        });
        want('already-named', 'V39 EXV39-11：陌生人脸已经有名字后再命名 ⇒ already-named（不许静默改名）');
        trip('already-named', function () {
          if (!SF || typeof SF.name !== 'function') return null;
          SF.meet({ face: '__wit-sf-an', marks: ['scar'] });
          SF.name({ face: '__wit-sf-an', name: '陈九' });
          return SF.name({ face: '__wit-sf-an', name: '张四' }).reason;
        });
        want('too-many-faces', 'V39 EXV39-11：陌生人脸的脸数超上限 ⇒ too-many-faces（有界）');
        trip('too-many-faces', function () {
          if (!SF || typeof SF.setSettings !== 'function') return null;
          const bak = SF.getSettings();
          try {
            SF.setSettings({ maxFaces: 4 });
            ['__f1', '__f2', '__f3', '__f4', '__f5'].forEach(function (f) { SF.meet({ face: f, marks: ['tall'] }); });
            return SF.meet({ face: '__f6', marks: ['tall'] }).reason;
          } finally { SF.setSettings(bak); }
        });
        want('no-match', 'V39 EXV39-11：陌生人脸凭没有的记号 recall ⇒ no-match');
        trip('no-match', function () {
          if (!SF || typeof SF.recall !== 'function') return null;
          return SF.recall({ mark: 'blind' }).reason;
        });
        want('missing-mark', 'V39 EXV39-11：陌生人脸 recall 不给记号 ⇒ missing-mark');
        trip('missing-mark', function () {
          if (!SF || typeof SF.recall !== 'function') return null;
          return SF.recall({}).reason;
        });
      }
      // ⑯ massMemory（EXV39-12）：众人之忆的四条码
      //    `year-unknown` 与 `missing-marks` 是本台的两道底线：
      //    年份不可信就不推进世代；没有痕迹的事根本进不了集体记忆。
      {
        const MM = WA.massMemory;
        want('missing-event', 'V39 EXV39-12：众人之忆缺事件名 ⇒ missing-event');
        trip('missing-event', function () {
          if (!MM || typeof MM.hold !== 'function') return null;
          return MM.hold({ marks: ['place'] }).reason;
        });
        want('missing-marks', 'V39 EXV39-12：众人之忆没有痕迹 ⇒ missing-marks（没有痕迹就进不了集体记忆）');
        trip('missing-marks', function () {
          if (!MM || typeof MM.hold !== 'function') return null;
          return MM.hold({ event: '__wit-mm-nm', marks: [] }).reason;
        });
        want('year-unknown', 'V39 EXV39-12：众人之忆的年份不可信 ⇒ year-unknown（不推进世代）');
        trip('year-unknown', function () {
          if (!MM || typeof MM.hold !== 'function') return null;
          MM.hold({ event: '__wit-mm-yu', marks: ['place'] });
          return MM.pass({ event: '__wit-mm-yu' }, 'later').reason;
        });
        want('too-many-events', 'V39 EXV39-12：众人之忆的事件数超上限 ⇒ too-many-events（有界）');
        trip('too-many-events', function () {
          if (!MM || typeof MM.setSettings !== 'function') return null;
          const bak = MM.getSettings();
          try {
            MM.setSettings({ maxEvents: 4 });
            ['__e1', '__e2', '__e3', '__e4', '__e5'].forEach(function (x) { MM.hold({ event: x, marks: ['place'] }); });
            return MM.hold({ event: '__e6', marks: ['place'] }).reason;
          } finally { MM.setSettings(bak); }
        });
      }
      // ⑰ coincidenceBudget（EXV39-13）：巧合配额的五条码
      //    `no-budget` 是本台的核心：**巧合是有额度的，不许先欠着**——
      //    欠账的巧合比不许发生的巧合更糟：它会让人以为这个世界还讲道理。
      {
        const CB = WA.coincidenceBudget;
        want('missing-scene', 'V39 EXV39-13：巧合配额缺场景 ⇒ missing-scene');
        trip('missing-scene', function () {
          if (!CB || typeof CB.spend !== 'function') return null;
          return CB.spend({ what: 'x' }).reason;
        });
        want('missing-what', 'V39 EXV39-13：巧合配额不写清「这一件巧是什么」⇒ missing-what（事后无法复盘）');
        trip('missing-what', function () {
          if (!CB || typeof CB.spend !== 'function') return null;
          return CB.spend({ scene: '__wit-cb-nw' }).reason;
        });
        want('bad-weight', 'V39 EXV39-13：巧合配额的权重不在封闭表 ⇒ bad-weight（不是可以微调的）');
        trip('bad-weight', function () {
          if (!CB || typeof CB.spend !== 'function') return null;
          return CB.spend({ scene: '__wit-cb-bw', what: 'x', weight: '1.5' }).reason;
        });
        want('no-budget', 'V39 EXV39-13：巧合配额的余额不足 ⇒ no-budget（绝不先欠着）');
        trip('no-budget', function () {
          if (!CB || typeof CB.setSettings !== 'function') return null;
          const bak = CB.getSettings();
          try {
            CB.setSettings({ pool: 1 });
            CB.spend({ scene: '__wit-cb-nb', what: 'x', weight: 'light' });
            return CB.spend({ scene: '__wit-cb-nb', what: 'y', weight: 'light' }).reason;
          } finally { CB.setSettings(bak); }
        });
        want('too-many-scenes', 'V39 EXV39-13：巧合配额的场景数超上限 ⇒ too-many-scenes（有界）');
        trip('too-many-scenes', function () {
          if (!CB || typeof CB.setSettings !== 'function') return null;
          const bak = CB.getSettings();
          try {
            CB.setSettings({ maxScenes: 2, pool: 12, premium: 0 });
            CB.spend({ scene: '__cs1', what: 'x' });
            CB.spend({ scene: '__cs2', what: 'x' });
            return CB.spend({ scene: '__cs3', what: 'x' }).reason;
          } finally { CB.setSettings(bak); }
        });
        want('missing-why', 'V39 EXV39-13：巧合配额的还款不给理由 ⇒ missing-why（必须说清为什么这不算巧合）');
        trip('missing-why', function () {
          if (!CB || typeof CB.refund !== 'function') return null;
          CB.spend({ scene: '__wit-cb-mw', what: 'x', weight: 'heavy' });
          return CB.refund({ scene: '__wit-cb-mw' }).reason;
        });
      }
      // ⑱ worldPromise（EXV39-14）：世界承诺的五条码
      //    `already-broken` 是本台的核心：**失信是历史**，不能靠「补兑现」洗白，
      //    也不能重新 assert 当没发生过 —— 只可 settle 掉（settle 不抹记录）。
      {
        const WP2 = WA.worldPromise;
        want('missing-key', 'V39 EXV39-14：世界承诺缺 key ⇒ missing-key');
        trip('missing-key', function () {
          if (!WP2 || typeof WP2.assert !== 'function') return null;
          return WP2.assert({ claim: 'c' }).reason;
        });
        want('missing-claim', 'V39 EXV39-14：世界承诺缺 claim ⇒ missing-claim（本台不发明设定）');
        trip('missing-claim', function () {
          if (!WP2 || typeof WP2.assert !== 'function') return null;
          return WP2.assert({ key: '__wit-wp2-nc' }).reason;
        });
        want('bad-kind', 'V39 EXV39-14：世界承诺的承重不在封闭表 ⇒ bad-kind');
        trip('bad-kind', function () {
          if (!WP2 || typeof WP2.assert !== 'function') return null;
          return WP2.assert({ key: '__wit-wp2-bk', claim: 'c', kind: '1.5' }).reason;
        });
        want('already-broken', 'V39 EXV39-14：世界承诺对已违背的诺再兑现 ⇒ already-broken（不许洗白）');
        trip('already-broken', function () {
          if (!WP2 || typeof WP2.breach !== 'function') return null;
          WP2.assert({ key: '__wit-wp2-ab', claim: 'c', kind: 'stated', turn: 0 });
          WP2.breach({ key: '__wit-wp2-ab', why: '设定被覆盖', turn: 5 });
          return WP2.pay({ key: '__wit-wp2-ab', turn: 10 }).reason;
        });
        want('already-promised', 'V39 EXV39-14：世界承诺重复许同一个诺 ⇒ already-promised（要重提请用 restate）');
        trip('already-promised', function () {
          if (!WP2 || typeof WP2.assert !== 'function') return null;
          WP2.assert({ key: '__wit-wp2-ap', claim: 'c', kind: 'stated', turn: 0 });
          return WP2.assert({ key: '__wit-wp2-ap', claim: 'c2', kind: 'stated', turn: 1 }).reason;
        });
        want('too-many-promises', 'V39 EXV39-14：世界承诺的诺数超上限 ⇒ too-many-promises（有界）');
        trip('too-many-promises', function () {
          if (!WP2 || typeof WP2.setSettings !== 'function') return null;
          const bak = WP2.getSettings();
          try {
            WP2.setSettings({ maxPromises: 4 });
            ['__wp1', '__wp2', '__wp3', '__wp4', '__wp5'].forEach(function (k) {
              WP2.assert({ key: k, claim: 'c', kind: 'casual', turn: 0 });
            });
            return WP2.assert({ key: '__wp6', claim: 'c', kind: 'casual', turn: 0 }).reason;
          } finally { WP2.setSettings(bak); }
        });
        want('already-paid', 'V39 EXV39-14：世界承诺对已兑现的诺再违背 ⇒ already-paid（那叫翻案）');
        trip('already-paid', function () {
          if (!WP2 || typeof WP2.pay !== 'function') return null;
          WP2.assert({ key: '__wit-wp2-pd', claim: 'c', kind: 'stated', turn: 0 });
          WP2.pay({ key: '__wit-wp2-pd', turn: 5 });
          return WP2.breach({ key: '__wit-wp2-pd', why: '改设定', turn: 6 }).reason;
        });
      }
      // ⑲ timeDensity（EXV39-15）：时间密度的五条码
      //    `over-capacity` 是本台的核心：**容量是硬的**，不许「塞进去再说」——
      //    塞进去的世界，读者会在心里替作者减，而作者不知道。
      {
        const TD2 = WA.timeDensity;
        want('missing-scene', 'V39 EXV39-15：时间密度开槽缺 scene ⇒ missing-scene');
        trip('missing-scene', function () {
          if (!TD2 || typeof TD2.slot !== 'function') return null;
          return TD2.slot({ minutes: 60 }).reason;
        });
        want('bad-kind', 'V39 EXV39-15：时间密度的时段类型不认识 ⇒ bad-kind（否则容量就成了调用方的参数）');
        trip('bad-kind', function () {
          if (!TD2 || typeof TD2.slot !== 'function') return null;
          return TD2.slot({ scene: '__wit-td-bk', minutes: 60, kind: 'orgy' }).reason;
        });
        want('bad-minutes', 'V39 EXV39-15：时间密度的时长不可信 ⇒ bad-minutes');
        trip('bad-minutes', function () {
          if (!TD2 || typeof TD2.slot !== 'function') return null;
          return TD2.slot({ scene: '__wit-td-bm', minutes: 'later' }).reason;
        });
        want('over-capacity', 'V39 EXV39-15：时间密度超装 ⇒ over-capacity（葬礼 60 分钟装不下 1 件事）');
        trip('over-capacity', function () {
          if (!TD2 || typeof TD2.slot !== 'function') return null;
          TD2.slot({ scene: '__wit-td-oc', slot: '__wit-td-oc', minutes: 60, kind: 'funeral' });
          return TD2.fill({ slot: '__wit-td-oc', what: '一件轻事', weight: 'light' }).reason;
        });
        want('missing-slot', 'V39 EXV39-15：时间密度装事缺 slot ⇒ missing-slot');
        trip('missing-slot', function () {
          if (!TD2 || typeof TD2.fill !== 'function') return null;
          return TD2.fill({ what: 'x' }).reason;
        });
        want('bad-weight', 'V39 EXV39-15：时间密度的权重不在封闭表 ⇒ bad-weight');
        trip('bad-weight', function () {
          if (!TD2 || typeof TD2.slot !== 'function') return null;
          TD2.slot({ scene: '__wit-td-bw', slot: '__wit-td-bw', minutes: 60, kind: 'action' });
          return TD2.fill({ slot: '__wit-td-bw', what: 'x', weight: '1.5' }).reason;
        });
        want('too-many-slots', 'V39 EXV39-15：时间密度的时段数超上限 ⇒ too-many-slots（有界）');
        trip('too-many-slots', function () {
          if (!TD2 || typeof TD2.setSettings !== 'function') return null;
          const bak = TD2.getSettings();
          try {
            TD2.setSettings({ maxSlots: 4 });
            ['__t1', '__t2', '__t3', '__t4', '__t5'].forEach(function (k) {
              TD2.slot({ scene: '__s', slot: k, minutes: 60 });
            });
            return TD2.slot({ scene: '__s', slot: '__t6', minutes: 60 }).reason;
          } finally { TD2.setSettings(bak); }
        });
      }
      // ⑳ protagonistGravity（EXV39-16）：主角引力的五条码
      //    `bad-distance` 与 `bad-relevance` 是本台的量纲：
      //    「多远」和「多相关」不许随手给数字，否则引力就没法比较。
      {
        const PG = WA.protagonistGravity;
        want('missing-event', 'V39 EXV39-16：主角引力缺 event ⇒ missing-event（本台不产生剧情）');
        trip('missing-event', function () {
          if (!PG || typeof PG.cast !== 'function') return null;
          return PG.cast({ distance: 'sameTown' }).reason;
        });
        want('missing-what', 'V39 EXV39-16：主角引力的台下事缺 what ⇒ missing-what');
        trip('missing-what', function () {
          if (!PG || typeof PG.offstage !== 'function') return null;
          return PG.offstage({ scale: 'minor' }).reason;
        });
        want('bad-distance', 'V39 EXV39-16：主角引力的距离不在封闭表 ⇒ bad-distance（越远送到面前代价越高）');
        trip('bad-distance', function () {
          if (!PG || typeof PG.cast !== 'function') return null;
          return PG.cast({ event: 'e', distance: 'nextGalaxy', relevance: 1 }).reason;
        });
        want('bad-scale', 'V39 EXV39-16：主角引力的台下事规模不在封闭表 ⇒ bad-scale');
        trip('bad-scale', function () {
          if (!PG || typeof PG.offstage !== 'function') return null;
          return PG.offstage({ what: 'w', scale: 'apocalyptic' }).reason;
        });
        want('bad-relevance', 'V39 EXV39-16：主角引力的相关性越界 ⇒ bad-relevance（0 = 无关却 cast）');
        trip('bad-relevance', function () {
          if (!PG || typeof PG.cast !== 'function') return null;
          return PG.cast({ event: 'e', relevance: 0 }).reason;
        });
      }
      // ㉑ idleFill（EXV39-17）：空档填充的五条码
      //    `bad-scale` 是本台与「正事」的分界线：大事不许偷渡进空档，
      //    否则「三天过去了」那一段会变成第二个正文。
      {
        const IF2 = WA.idleFill;
        want('missing-scene', 'V39 EXV39-17：空档填充开段缺 scene ⇒ missing-scene');
        trip('missing-scene', function () {
          if (!IF2 || typeof IF2.open !== 'function') return null;
          return IF2.open({ gapHours: 6 }).reason;
        });
        want('bad-gap', 'V39 EXV39-17：空档填充的时长不可信 ⇒ bad-gap');
        trip('bad-gap', function () {
          if (!IF2 || typeof IF2.open !== 'function') return null;
          return IF2.open({ scene: '__wit-if-bg', gapHours: -1 }).reason;
        });
        want('bad-scale', 'V39 EXV39-17：空档填充把大事当小事填 ⇒ bad-scale（大事请走 elsewhere）');
        trip('bad-scale', function () {
          if (!IF2 || typeof IF2.open !== 'function') return null;
          IF2.open({ scene: '__wit-if-bs', slot: '__wit-if-bs', gapHours: 6 });
          return IF2.fill({ slot: '__wit-if-bs', what: '主角杀了国师', scale: 'major' }).reason;
        });
        want('over-filled', 'V39 EXV39-17：空档填充超过过量上限 ⇒ over-filled（否则写成流水账）');
        trip('over-filled', function () {
          if (!IF2 || typeof IF2.open !== 'function') return null;
          IF2.open({ scene: '__wit-if-of', slot: '__wit-if-of', gapHours: 6 });
          IF2.fill({ slot: '__wit-if-of', what: 'a', scale: 'minor' });
          IF2.fill({ slot: '__wit-if-of', what: 'b', scale: 'minor' });
          return IF2.fill({ slot: '__wit-if-of', what: 'c', scale: 'minor' }).reason;
        });
        want('already-closed', 'V39 EXV39-17：空档填充对已收束的段再填 ⇒ already-closed');
        trip('already-closed', function () {
          if (!IF2 || typeof IF2.open !== 'function') return null;
          IF2.open({ scene: '__wit-if-ac', slot: '__wit-if-ac', gapHours: 6 });
          IF2.close({ slot: '__wit-if-ac' });
          return IF2.fill({ slot: '__wit-if-ac', what: 'a', scale: 'minor' }).reason;
        });
      }
      // ㉒ consequenceInterest（EXV39-18）：后果的息的四条码
      //    `cycle` 是本台的纪律：绑定不许成环 —— 环会让计数爆炸，
      //    而「爆炸的计数」会让同一个后果在一瞬间被彻底磨平。
      {
        const CI = WA.consequenceInterest;
        want('missing-key', 'V39 EXV39-18：后果的息缺 key ⇒ missing-key');
        trip('missing-key', function () {
          if (!CI || typeof CI.register !== 'function') return null;
          return CI.register({ base: 1 }).reason;
        });
        want('bad-base', 'V39 EXV39-18：后果的息的初始分量 ≤ 0 ⇒ bad-base（0 等于它从不重要）');
        trip('bad-base', function () {
          if (!CI || typeof CI.register !== 'function') return null;
          return CI.register({ key: '__wit-ci-bb', base: 0 }).reason;
        });
        want('bad-count', 'V39 EXV39-18：后果的息的发生次数非正整数 ⇒ bad-count');
        trip('bad-count', function () {
          if (!CI || typeof CI.register !== 'function') return null;
          CI.register({ key: '__wit-ci-bc', base: 1 });
          return CI.fire({ key: '__wit-ci-bc', count: 1.5 }).reason;
        });
        want('not-registered', 'V39 EXV39-18：后果的息对未登记的发生 ⇒ not-registered');
        trip('not-registered', function () {
          if (!CI || typeof CI.fire !== 'function') return null;
          return CI.fire({ key: '__never-registered-ci' }).reason;
        });
        want('cycle', 'V39 EXV39-18：后果的息的绑定成环 ⇒ cycle（环会让计数爆炸）');
        trip('cycle', function () {
          if (!CI || typeof CI.tie !== 'function') return null;
          CI.register({ key: '__wit-ci-a', base: 1 });
          CI.register({ key: '__wit-ci-b', base: 1 });
          CI.tie({ from: '__wit-ci-a', to: '__wit-ci-b', why: '测试' });
          return CI.tie({ from: '__wit-ci-b', to: '__wit-ci-a', why: '反向' }).reason;
        });
        want('too-many-keys', 'V39 EXV39-18：后果的息的种类数超上限 ⇒ too-many-keys（有界）');
        trip('too-many-keys', function () {
          if (!CI || typeof CI.setSettings !== 'function') return null;
          const bak = CI.getSettings();
          try {
            CI.setSettings({ maxKeys: 4 });
            ['__k1', '__k2', '__k3', '__k4', '__k5'].forEach(function (k) { CI.register({ key: k, base: 1 }); });
            return CI.register({ key: '__k6', base: 1 }).reason;
          } finally { CI.setSettings(bak); }
        });
      }
    } finally {
      Object.keys(__keep).forEach(function (ns) {
        try { if (WA[ns] && typeof WA[ns].setSettings === 'function') WA[ns].setSettings(__keep[ns]); } catch (e) { /* 还原失败不掩盖原错 */ }
      });
    }
  }
  // ── v2.655.0（V41 §1）：边界开关的**写入口**拒收码 ────────────────────────
  //   为什么要专门立一条见证（而不是丢进 base 存量）：这个码是本批新增的，
  //   把它记进「存量未分类」等于把新债记成旧债（台账不得比现实胖）。而它确实可达 ——
  //   `setBoundaryMode` 收到三档以外的值时如实拒收，而不是静默落回默认档：
  //   「写了个不认识的值」与「写成功了」不可同形（开关静默回落会让玩家以为设置生效了）。
  {
    want('bad-mode',
      'V41 §1：边界开关写入口收到 off / facts / facts+hints 以外的值 ⇒ 拒收 bad-mode 并带回 got（不静默回落默认档）');
    trip('bad-mode', function () {
      const Rn = WA.render;
      if (!Rn || typeof Rn.setBoundaryMode !== 'function') return null;
      return Rn.setBoundaryMode('__wit-bad-mode').reason;
    });
  }
  // ── v2.657.0（V43）：本批五条新码 —— 全部**真跑出来过**，一条都不进基线 ────────
  //   纪律：新码进 base（存量未分类）等于「把新债记成旧债」，台账不得比现实胖。
  //   五条分两类见证（判据不同，理由逐条写）：
  //     · trip（顶层 reason）：agency.checkPrereqs 的两条直接出现在 `{ready:false, reason}`
  //       的 reason 位上（探针 /tmp/probe5c.cjs、/tmp/probe5d.cjs 实测）。
  //     · tripDeep（返回体里如实构造、但顶层读不到）：foreshadow 的两条只落进
  //       `eventCheckNote`（resolve 的返回体本身仍 ok:true —— 兑现**照做**，佐证打了折）；
  //       calendar 的 settle-threw 只落进 `travelSettled.reason`（钟已写进状态，外层 ok:true）。
  //       为什么不把产品改成顶层抛码：那会让「兑现成功但佐证未核」与「兑现失败」同形，
  //       正是本批 P0-7 要治的那条错（见 foreshadow.js 155-172 行的边界说明）。
  {
    // ① 知情面缺席 ⇒ 准入不放行（不是「他不知道」，是「查不了」）
    want('knowledge-source-absent',
      'V43 P0-4：计划步声明了 step.know 而 noesis 整块缺席 ⇒ 不放行并如实报 knowledge-source-absent（缺判据比错判据更坏）');
    trip('knowledge-source-absent', function () {
      const Ag = WA.agency, Lf = WA.life, Pl = WA.plan;
      if (!Ag || !Lf || !Pl) return null;
      const keepNoesis = WA.noesis;
      let out = null;
      try {
        try { Ag.setSettings({ enabled: true }); } catch (e) {}
        Lf.addGoal('__wit_ks', { text: '造桥', status: 'active' });
        const g = (((WA.store.get().people || {})['p___wit_ks'] || {}).life || {}).goals || [];
        const gid = g.length ? g[g.length - 1].id : null;
        if (!gid) return null;
        Pl.expand('__wit_ks', gid, [{ kind: 'work', text: '开工', know: '邮船密约', costMs: 1000 }]);
        // 整块摘掉知情面（不是让它报错）—— 这一档专门证「缺判据不放行」。
        try { delete WA.noesis; } catch (e) {}
        out = Ag.schedule('__wit_ks', Date.now());
      } finally {
        try { WA.noesis = keepNoesis; } catch (e) {}
      }
      return out && out.reason;
    });
    // ② 知情查询抛了 / 答了非 ok ⇒ 如实报 knowledge-unknown（不吞成 not-holder）
    want('knowledge-unknown',
      'V43 P0-4：noesis.knows 抛错或答非 ok 结果 ⇒ 拒收 knowledge-unknown 并带 detail（「查坏了」与「他真不知道」不可同形）');
    trip('knowledge-unknown', function () {
      const Ag = WA.agency, Lf = WA.life, Pl = WA.plan;
      if (!Ag || !Lf || !Pl || !WA.noesis || typeof WA.noesis.knows !== 'function') return null;
      const keepKnows = WA.noesis.knows;
      let out = null;
      try {
        try { Ag.setSettings({ enabled: true }); } catch (e) {}
        Lf.addGoal('__wit_ku', { text: '造桥', status: 'active' });
        const g = (((WA.store.get().people || {})['p___wit_ku'] || {}).life || {}).goals || [];
        const gid = g.length ? g[g.length - 1].id : null;
        if (!gid) return null;
        Pl.expand('__wit_ku', gid, [{ kind: 'work', text: '开工', know: '邮船密约', costMs: 1000 }]);
        WA.noesis.knows = function () { throw new Error('__wit_knows_boom'); };
        out = Ag.schedule('__wit_ku', Date.now());
      } finally {
        try { WA.noesis.knows = keepKnows; } catch (e) {}
      }
      return out && out.reason;
    });
    // ③ 世界面还没有事件表 ⇒ 佐证「未核」（兑现照做，账上留 note）
    want('no-events-registered',
      'V43 P0-7：世界面还没有任何事件 ⇒ eventCheck 答 unknown + no-events-registered，兑现照做但账上写「未核」（不把「没表」当「查无此事」）');
    tripDeep('no-events-registered', function () {
      const F = WA.foreshadow;
      if (!F || typeof F.resolve !== 'function') return null;
      if (!WA.world || typeof WA.world.eventsBetween !== 'function') return null;
      const keepEB = WA.world.eventsBetween;
      let out = null;
      try {
        WA.world.eventsBetween = function () { return []; };
        WA.store.transact(function (d) {
          d.memory = d.memory || {};
          d.memory.foreshadows = [{ id: '__wit_ner', content: 'x', status: 'waiting' }];
        }, 'witness:no-events-registered');
        out = F.resolve('__wit_ner', 'no-such-event-ner');
        const st = WA.store.get();
        // 返回体本身不带 reason（兑现是 ok:true）—— 佐证档位在账上，一并带回。
        return [out, (((st || {}).memory || {}).foreshadows || [])];
      } finally {
        try { WA.world.eventsBetween = keepEB; } catch (e) {}
      }
    });
    // ④ 世界面答不了（eventsBetween 返非数组）⇒ 佐证「未核」+ world-unreadable
    want('world-unreadable',
      'V43 P0-7：eventsBetween 抛错或返非数组 ⇒ eventCheck 答 unknown + world-unreadable（「世界答不了」与「世界说没有」不可同形）');
    tripDeep('world-unreadable', function () {
      const F = WA.foreshadow;
      if (!F || typeof F.resolve !== 'function') return null;
      if (!WA.world || typeof WA.world.eventsBetween !== 'function') return null;
      const keepEB = WA.world.eventsBetween;
      let out = null;
      try {
        WA.world.eventsBetween = function () { return null; };
        WA.store.transact(function (d) {
          d.memory = d.memory || {};
          d.memory.foreshadows = [{ id: '__wit_wu', content: 'y', status: 'waiting' }];
        }, 'witness:world-unreadable');
        out = F.resolve('__wit_wu', 'no-such-event-wu');
        const st = WA.store.get();
        return [out, (((st || {}).memory || {}).foreshadows || [])];
      } finally {
        try { WA.world.eventsBetween = keepEB; } catch (e) {}
      }
    });
    // ⑤ 钟走成了、在途结算抛了 ⇒ 如实报 settle-threw（不拖世界钟、不吞成成功）
    want('settle-threw',
      'V43 P0-8：calendar.autoAdvance 已推进世界钟、而 world.advance 抛错 ⇒ travelSettled 落 ok:false + settle-threw（钟不退、结算失败如实落读数）');
    tripDeep('settle-threw', function () {
      const Cal = WA.calendar, W = WA.world;
      if (!Cal || typeof Cal.autoAdvance !== 'function') return null;
      if (!W || typeof W.advance !== 'function') return null;
      const keepAdv = W.advance;
      let out = null;
      try {
        try { Cal.setSettings({ auto: true }); } catch (e) {}
        W.advance = function () { throw new Error('__wit_settle_boom'); };
        // 「次日」是 day 档（span=1440）—— 只有 span>0 才走结算分支。
        out = Cal.autoAdvance('次日，他起身收拾行装。', { force: true });
      } finally {
        try { W.advance = keepAdv; } catch (e) {}
      }
      return out;
    });
  }
  // ── v2.667.0（R357 · 红项修复）：R355 新增引擎带来的 4 个「无归属」内联码 ──
  //   来源：`engines/parallel-world.js`（ageBy 的 aged）与 `engines/interlude-tick.js`
  //   （due-inference / capped / already-noted）。它们被写进源码、却没被任何见证跑出来 ⇒
  //   拒收码门禁把它们记成「未分类」（既无见证、也不在死表、也不在基线），于是
  //   v2780 三集恒等式、v2150 契约面、tools2114 逐码核等一串判据同时红。
  //   修法按既有惯例：逐条走**真 API**（依赖面可临时替身，跑完 finally 无条件还原）——
  //   不把新码塞进基线（那等于把新债记成旧债，台账不得比现实胖）。
  {
    const IT = WA.interludeTick, PW = WA.parallelWorld;
    // ① aged：平行世界时间轴前进 ⇒ 如实回执「时间被记下了多少天」
    want('aged', 'R355：parallelWorld.ageBy 记下时间前进 ⇒ reason aged（带累计未推演天数与阈值）');
    trip('aged', function () {
      if (!PW || typeof PW.ageBy !== 'function') return null;
      return [PW.ageBy(1).reason];
    });
    // ② due-inference：累计到阈值（AGE_DUE_DAYS=7）⇒ 幕间 tick 只列缺口，不在结算里插一次生成
    want('due-inference', 'R355：平行世界累计未推演 ≥ 阈值 ⇒ 幕间 tick 出缺口 due-inference（结算里不插生成，保持可复现）');
    trip('due-inference', function () {
      if (!IT || typeof IT.tick !== 'function' || !PW || typeof PW.ageBy !== 'function') return null;
      try { PW.ageBy(7); } catch (e) {}
      const r = IT.tick({ days: 1 });
      return ((r && r.gaps) || []).map(function (g) { return g.reason; });
    });
    // ③ capped / ④ already-noted：世界岔口登记的两个边界
    want('capped', 'R355：幕间摘要已满（变化数到上限）⇒ 世界岔口不登记，如实进 gaps capped（变化被吞比不登记更坏）');
    want('already-noted', 'R355：同一伏笔再次到期 ⇒ 不在分支树上重复长格，进 gaps already-noted');
    const keepPD = WA.payoffDeadline, keepBT = WA.branchTree, keepCL = WA.creditLedger;
    try {
      // ③ 把变化数顶到上限：信用卡面返回远多于上限的活欠款（accrue 一律「真长了利息」）
      WA.creditLedger = {
        list: function () {
          const rows = [];
          for (let i = 0; i < 250; i++) rows.push({ id: '__wit_cl_' + i, status: 'open' });
          return rows;
        },
        accrue: function () { return { ok: true, accrued: 1 }; }
      };
      WA.payoffDeadline = { overdue: function () { return { ok: true, rows: [{ id: '__wit_due', title: 'witness', daysOver: 3 }] }; } };
      WA.branchTree = {
        tree: function () { return { nodes: [] }; },
        fork: function () { return { ok: true, id: '__wit_fork' }; }
      };
      trip('capped', function () {
        const r = IT.tick({ days: 1 });
        return ((r && r.gaps) || []).map(function (g) { return g.reason; });
      });
      // ④ 让分支树上已经挂着这条岔口（label 以「伏笔到期[__wit_due]」开头）⇒ 再次到期只提示
      WA.creditLedger = { list: function () { return []; }, accrue: function () { return { ok: true, accrued: 0 }; } };
      WA.branchTree = {
        tree: function () { return { nodes: [{ label: '伏笔到期[__wit_due]：witness' }] }; },
        fork: function () { return { ok: true, id: '__wit_fork2' }; }
      };
      trip('already-noted', function () {
        const r = IT.tick({ days: 1 });
        return ((r && r.gaps) || []).map(function (g) { return g.reason; });
      });
    } finally {
      try { WA.payoffDeadline = keepPD; } catch (e) {}
      try { WA.branchTree = keepBT; } catch (e) {}
      try { WA.creditLedger = keepCL; } catch (e) {}
    }
  }
  // ── v2.665.0（R366）：缝合批六台引擎的十个 reason 码 ─────────────────────
  //   为什么必须见证、而不是丢进死表或存量基线：这十个码**全部可达且当场可复现**
  //   （锁 tests/seam-batch-v2667.js 已在逐条断言它们）。其中 fresh / signal /
  //   same-round 是**成功路径的 reason**，不是拒收码 —— 但门禁的扫描面只认
  //   `reason: 'x'` 这个字面量形状、不猜语义，所以一律按「必须能真跑出来」记账。
  //   现场立据：本段之前跑 reject-code-gate，这十个码整串落在「未分类」里
  //   （另五个 capacity / expired / tick / empty-text / no-cache 已在存量基线，
  //   因为它们的字面量早存在于别的引擎）——新债不能算进旧基线。
  {
    const VS = WA.vacancySignal, TD = WA.themeCycleDedupe,
          RL = WA.resistanceLease, PC = WA.prefixReplayCache;
    // ① fresh：空位表空着（没有任何槽位攒到 LIGHT=4 轮）⇒ 沉默，reason 走 fresh
    want('fresh', 'R366 空位调度：没有槽位达到轻提醒阈值 ⇒ 不出信号（reason:fresh）');
    trip('fresh', function () { return VS.plan({ slots: {} }).reason; });
    // ② signal：同一槽位连续 4 轮同 id ⇒ 出轻提醒（阈值不是 3）
    want('signal', 'R366 空位调度：同一槽位连续 4 轮同 id ⇒ 出轻提醒（reason:signal）');
    trip('signal', function () {
      let clock = null;
      for (let i = 0; i < 4; i++) clock = VS.advance(clock, { mode: 'single', items: [{ id: 'wit-a' }] });
      return VS.plan(clock).reason;
    });
    // ③ no-recent：近期档案为空 ⇒ 无从比较，判 unjudged（不猜重复）
    want('no-recent', 'R366 跨周期去重：近期档案为空 ⇒ unjudged / reason:no-recent（不猜）');
    trip('no-recent', function () { return TD.judge({ text: '雨还在下' }, []).reason; });
    // ④ no-root：任一侧缺 root ⇒ unjudged（没有根就不裁决）
    want('no-root', 'R366 跨周期去重：缺 root ⇒ unjudged / reason:no-root（不猜）');
    trip('no-root', function () {
      return TD.judge({ text: '雨还在下', root: '' }, [{ text: '雨还在下', root: '冷' }]).reason;
    });
    // ⑤ root-differs：根不同 ⇒ 是新的一份，即使字面一模一样
    want('root-differs', 'R366 跨周期去重：root 不同 ⇒ new / reason:root-differs');
    trip('root-differs', function () {
      return TD.judge({ text: '雨还在下', root: '冷' }, [{ text: '雨还在下', root: '暖' }]).reason;
    });
    // ⑥ need-differs：同根但诉求变了 ⇒ new
    want('need-differs', 'R366 跨周期去重：同 root 但 need 不同 ⇒ new / reason:need-differs');
    trip('need-differs', function () {
      return TD.judge({ text: '雨还在下', root: '冷', need: '求暖' },
        [{ text: '雨还在下', root: '冷', need: '求静' }]).reason;
    });
    // ⑦ same-root：同根同诉求 ⇒ dup（换措辞也躲不过）
    want('same-root', 'R366 跨周期去重：同 root 同 need ⇒ dup / reason:same-root');
    trip('same-root', function () {
      return TD.judge({ text: '雨还在下', root: '冷', need: '求暖' },
        [{ text: '雨还在下', root: '冷', need: '求暖' }]).reason;
    });
    // ⑧ no-state：L=0（无状态）时 soften 如实拒收，不假装改动了阻力
    want('no-state', 'R366 阻力租约：L=0 时 soften 如实拒收 / reason:no-state');
    trip('no-state', function () { return RL.soften(RL.create(0), {}).reason; });
    // ⑨ same-round：同一 seq 二次 tick 幂等（changed:false，状态逐字不变）
    want('same-round', 'R366 阻力租约：同一 seq 二次 tick ⇒ 幂等 / reason:same-round');
    trip('same-round', function () {
      const st = RL.harden(RL.create(), { strength: 3 });
      const a = RL.tick(st, 'wit-seq-1');
      return RL.tick(a.state, 'wit-seq-1').reason;
    });
    // ⑩ no-parser：没给 parser 就明确报错（绝不假装跑过）
    want('no-parser', 'R366 前缀重放缓存：scan 没有 parser ⇒ 明确拒收 / reason:no-parser');
    trip('no-parser', function () {
      return PC.scan(PC.create(), [{ role: 'user', body: 'wit' }], null).reason;
    });
  }
  // ── v2.670.0（A 方案①）：ui/ui-host.js 的七个组件契拒收码 ──────────────
  //   为什么必须见证而不是丢进死表：它们全部**在产品里可达** —— 组件是外部传入的
  //   spec，缺 render / 缺 commit / 宿主传错，都是调用方言里真会发生的。
  //   本仓对此早已有裁决：“宿主不猜”要可执行，不能只在注释里声称。
  {
    const H = WA.uiHost;
    if (H && typeof H.define === 'function') {
      want('missing-render', 'A① uiHost.define：组件没给 render 函数 ⇒ 具名拒挂 missing-render（宿主不猜怎么画）');
      want('missing-commit', 'A① uiHost.define：组件没给 commit 函数 ⇒ 具名拒挂 missing-commit（视角过滤必须在进 DOM 前由调用方做）');
      want('render-threw', 'A① uiHost：组件 render 抛错 ⇒ render-threw 并带出原因（不吞成空串）');
      want('render-not-string', 'A① uiHost：组件 render 返回非字符串 ⇒ render-not-string 并带出类型（不静默拼 undefined）');
      want('bad-host', 'A① uiHost.mount/refresh/dispose：宿主不是对象 ⇒ bad-host（不假装挂上了）');
      want('commit-threw', 'A① uiHost：commit 抛错 ⇒ commit-threw 并带出原因（调用方据此保留上一帧）');
      want('dispose-threw', 'A① uiHost.dispose：组件 dispose 抛错 ⇒ dispose-threw（不静默当成已卸）');
      const okRender = function () { return 'wit'; };
      const okCommit = function () {};
      trip('missing-render', function () {
        return H.define({ id: 'wit-no-render', commit: okCommit }).reason;
      });
      trip('missing-commit', function () {
        return H.define({ id: 'wit-no-commit', render: okRender }).reason;
      });
      trip('render-threw', function () {
        H.define({ id: 'wit-render-throw', render: function () { throw new Error('wit'); }, commit: okCommit });
        return H.mount('wit-render-throw', {}, null).reason;
      });
      trip('render-not-string', function () {
        H.define({ id: 'wit-render-nonstr', render: function () { return undefined; }, commit: okCommit });
        return H.mount('wit-render-nonstr', {}, null).reason;
      });
      trip('bad-host', function () {
        return H.mount('wit-render-nonstr', null, null).reason;
      });
      trip('commit-threw', function () {
        H.define({ id: 'wit-commit-throw', render: okRender, commit: function () { throw new Error('wit'); } });
        return H.mount('wit-commit-throw', {}, null).reason;
      });
      trip('dispose-threw', function () {
        H.define({ id: 'wit-dispose-throw', render: okRender, commit: okCommit,
          dispose: function () { throw new Error('wit'); } });
        const __host = {};
        H.mount('wit-dispose-throw', __host, null);
        return H.dispose('wit-dispose-throw', __host).reason;
      });
      // 收卷：七条见证留下的注册项卸干净（不把现场弄脏给后面的见证）。
      ['wit-no-render', 'wit-no-commit', 'wit-render-throw', 'wit-render-nonstr',
        'wit-commit-throw', 'wit-dispose-throw'].forEach(function (k) {
        try { H.dispose(k, {}); } catch (e) { /* 未挂过的卸不掉，无害 */ }
      });
    }
  }
  // ── v2.670.0（R389）：workflow.lateFail 的拒收码 ──────────────────────
  //   为什么必须见证而不是丢进死表：这条码在产品里**真会跑到** —— 任何调用方拿一个
  //   没登记过的节点 id 来补账，都得当场拒收，而不是静默往台账里塞一条不存在节点的失败。
  {
    const WF = WA.workflow;
    if (WF && typeof WF.lateFail === 'function') {
      want('unknown-node', 'R389 workflow.lateFail：节点 id 未登记 ⇒ 具名拒收 unknown-node（不许给不存在的节点记账）');
      trip('unknown-node', function () {
        return WF.lateFail('__witness_no_such_node__', 'wit').reason;
      });
    }
  }
  const missing = Object.keys(expect).filter(function (c) { return !seen[c]; });
  const unexpected = Object.keys(seen).filter(function (c) { return !expect[c]; });

  return { expect: expect, seen: seen, missing: missing, unexpected: unexpected,
    asyncPumpProof: asyncPumpProof, asyncAwaitProof: asyncAwaitProof, pendingAsync: pendingAsync };
}

/**
 * async 版见证驱动（v2.621.0）：给「跑在 async 续体里的调用方」用（tests/run.js 的 runLock）。
 *
 *   与同步版的唯一差别是**结算方式**：三条 MF 见证不靠 process._tickCallback() 泵，
 *   而是由这里真 await。判据口径一字未变（仍是「产品真 API 跑出该 reason」）。
 *   为什么不分两套判据：把 async 面另写一份「只要跑了就算过」就会让这三条变成恒真 ——
 *   这里只换泵，不换尺（matched 仍按 reason 逐字比）。
 */
async function runWitnessAsync(WA) {
  const w = runWitness(WA, { deferAsync: true });
  const rescued = [];
  for (let i = 0; i < w.pendingAsync.length; i++) {
    const t = w.pendingAsync[i];
    let got = null;
    try { got = await t.fn(); } catch (e) { got = null; }   // 跑不出来：如实不记（不留「算过」）
    const arr = Array.isArray(got) ? got : [got];
    const vals = arr.map(function (x) {
      return (x && typeof x === 'object' && typeof x.reason === 'string') ? x.reason : x;
    });
    if (vals.indexOf(t.code) >= 0) { w.seen[t.code] = true; rescued.push(t.code); }
  }
  w.pendingAsync = [];
  w.asyncRescued = rescued;
  // 结算后重算两向名单：missing 仍是「有预期、没跑出来」，unexpected 仍是「跑出来的没登记」
  w.missing = Object.keys(w.expect).filter(function (c) { return !w.seen[c]; });
  w.unexpected = Object.keys(w.seen).filter(function (c) { return !w.expect[c]; });
  return w;
}

function tables() { return { DEAD: DEAD }; }
module.exports = { tables: tables, DEAD: DEAD, runWitness: runWitness, runWitnessAsync: runWitnessAsync };
