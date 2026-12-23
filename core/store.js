/**
 * WorldAxis core/store.js
 * 按聊天隔离的 schema 化世界状态存储 + 恢复点 + 分支覆盖
 * 缝合来源：世界背面 store/schema/恢复点/branchOverrides 思路 + World引擎 chatcache
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const mainWin = WA.mainWin || window;
  // v2.15.0: 时间源单一出口。决策时间（进存档/参与判定）走 clockNow；测量时间（耗时/内存台账）走 clockWall。
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };

  const SCHEMA_VERSION = 1;
  // v0.1.36: draft 克隆 feature-detect——structuredClone 优先（原生实现快 1.5-2x 且保留类型），
  // 不可用时降级 JSON 往返（与旧版行为完全一致）
  const cloneDraft = (typeof structuredClone === 'function')
    ? (st) => structuredClone(st)
    : (st) => JSON.parse(JSON.stringify(st));
  const MAX_RECOVERY_POINTS = 3;

  // ── 模块注册表（v2.0.0）──────────────────────────────────
  //   契约下沉到数据层：此前定义在入口文件 index.js，凡不经 index.js 的加载路径
  //   （vm 测试链、TH 脚本按需加载）注册表都不存在，tool-diag 的 registeredModules 恒空。
  //   store 是加载序列第 2 位、且所有路径必经，故放这里；index.js 保留同名转发。
  WA.modules = WA.modules || {};
  if (typeof WA.registerModule !== 'function') {
    WA.registerModule = function (name, meta) {
      if (!name) return null;
      const rec = { name: name, at: clockNow('store.module'), ver: (meta && meta.ver) || WA.version || 'unknown', kind: (meta && meta.kind) || 'engine' };
      WA.modules[name] = rec;
      return rec;
    };
  }
  if (typeof WA.moduleRegistry !== 'function') {
    WA.moduleRegistry = function () { return Object.keys(WA.modules || {}).sort(); };
  }
  // ── 默认世界状态（纯框架：世界观由世界书/用户设定注入，此处只留结构）──
  function defaultWorldState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      // v2.669.0（R372 全量回归收口）：V44 八台引擎（writeCheck / promptPrefix / decisionState / changeBlast /
      //   factInterval / settleTicket / damperClamp / damperRuling）是**纯函数 / 零写**引擎，不持有任何状态
      //   容器。v2.668.0 走脚手架时顺手带出的 8 条骨架占位（items / _stats）无人写、无人挤 ——
      //   门禁 G18 报「8 个站点零调用」、registryParity.checked 304 ≠ 296，故整组撤除（同 v2.382.0 的死容器先例）。
      memoryWear: { "items": {} },   // 2.648.0（EXV37-12）：可磨损记忆条目；上限 200（见 __BOUNDED_CAPS / evict.SITES）
      memeContagion: { "memes": {} },   // 2.648.0（EXV37-11）：种子念头容器；上限 40 条（见 __BOUNDED_CAPS / evict.SITES）
      //   v2.650.0（V37 B5/B6 引擎侧）：三台引擎各有一份只属于自己的现场账。
      //   登记 ≠ 物化这条纪律的反面同样成立 —— **物化先行**：写完才发现在骨架外，
      //   `tests/world-state-materialization-regression.js` 会在第一次 transact 就断言失败
      //   （实测：`engines/era-shift.js::eraShift` 直接 ERR_ASSERTION 把进程带走）。
      eraShift: {},                          // 时代切换：{ current, shifts[] }（上限见引擎 maxShifts，写入侧自裁剪）
      intervention: {},                      // 干预账：{ denominat, numerator, ratio }（比率 0÷0 ⇒ null，不许冒充 0）
      payoffDeadline: {},                    // 埋了就要还：{ rows[], stat }（上限 maxRows，写入侧自裁剪）
      injuryState: { "items": {}, "_stats": { "calls": 0 } },   // 2.524.0: OPV29-25 脚手架生成（骨架出生在这里）
      haulRisk: { "items": {}, "_stats": { "calls": 0 } },   // 2.524.0: OPV29-25 脚手架生成（骨架出生在这里）
      insolvency: { "items": {}, "_stats": { "calls": 0 } },   // 2.524.0: OPV29-25 脚手架生成（骨架出生在这里）
      bargainSession: { "items": {}, "_stats": { "calls": 0 } },   // 2.524.0: OPV29-25 脚手架生成（骨架出生在这里）
      pursuitChain: { "items": {}, "_stats": { "calls": 0 } },   // 2.524.0: OPV29-25 脚手架生成（骨架出生在这里）
      institutionRepair: { "items": {}, "_stats": { "calls": 0 } },   // 2.524.0: OPV29-25 脚手架生成（骨架出生在这里）
      schismSeats: { "items": {}, "_stats": { "calls": 0 } },   // 2.524.0: OPV29-25 脚手架生成（骨架出生在这里）
      beastWill: { "items": {}, "_stats": { "calls": 0 } },   // 2.524.0: OPV29-25 脚手架生成（骨架出生在这里）
      inheritanceEvent: { "items": {}, "_stats": { "calls": 0 } },   // 2.524.0: OPV29-25 脚手架生成（骨架出生在这里）
      affectionDecay: { "items": {}, "_stats": { "calls": 0 } },   // 2.524.0: OPV29-25 脚手架生成（骨架出生在这里）
      rxTrendLog: { "items": {}, "_stats": { "calls": 0 } },   // 2.524.0: OPV29-25 脚手架生成（骨架出生在这里）
      trustRepair: { "items": {}, "_stats": { "calls": 0 } },   // 2.524.0: OPV29-25 脚手架生成（骨架出生在这里）
      scheduleLoop: { "items": {}, "_stats": { "calls": 0 } },   // 2.524.0: OPV29-25 脚手架生成（骨架出生在这里）
      commodityCirculation: {"stockpiles":{},"debts":{},"blacklists":{},"_stats":{"transfers":0,"debtsIssued":0,"debtsSettled":0,"defaultsCount":0,"lastReason":""}},
      somaticTrauma: {"wounds":{},"bloodLevels":{},"_stats":{"woundsInflicted":0,"triagesPerformed":0,"amputations":0,"shockEpisodes":0}},
      psycheDissociation: {"actors":{},"_stats":{"traumasInflicted":0,"flashbacksTriggered":0,"confabulationsGenerated":0}},
      mobStampede: {"places":{},"_stats":{"rumorsIgnited":0,"riotsTriggered":0,"stampedeIncidents":0,"quelledCount":0}},
      geophysicalReshaping: {"ruptures":{},"hydrology":{},"_stats":{"terrainShifts":0,"rupturesCount":0,"repairsCount":0}},
      artificeDegradation: {"items":{},"_stats":{"stressesApplied":0,"shattersOccurred":0,"jamsOccurred":0,"repairsDone":0}},
      shadowCouncil: {"agents":{},"deadDrops":{},"_stats":{"agentsInfiltrated":0,"lettersDropped":0,"lettersRetrieved":0,"sanitizations":0}},
      dynasticLineage: {"clans":{},"members":{},"_stats":{"lineagesBound":0,"successionsDecided":0,"privilegesClaimed":0}},
      worldSingularity: {"currentEpoch":"classical-era","singularityTension":0,"epochHistory":[],"convergenceTriggered":false,"_stats":{"tensionsAdvanced":0,"convergencesTriggered":0,"epochsShifted":0}},
      // ── v2.524.0（OPV28 治理面）：九个顶层键在这里**出生**（引擎不许凭空长键）──
      //   预设快照 / 产量排队 / 事实延后队列 / 票据环 / 整轮标记 / 开关审计 /
      //   输入去抖 / 成本选择 / 语气轨迹。全部有界（见 __BOUNDED_CAPS 与各引擎内的挤出）。
      narrativePresetSnapshot: null,        // {at, prev:{ns:settings}} —— 叙事优先预设的可还原点
      productionQueue: [],                  // 每轮世界自转超出产量上限的条目（排队不丢，下轮先出）
      factQueue: [],                        // 单轮新事实超出释放上限的条目（延后不丢）
      ticketRing: [],                       // 幂等票据环（同一张票重复推进会被拦下）
      roundMark: null,                      // {round, at, payload} —— 单轮回滚的标记点
      switchAudit: [],                      // 开关审计：谁、何时、关了哪个面
      inputDebounce: null,                  // {floorId, at} —— 同楼层不重复结算
      costChoice: null,                     // {option, at} —— 超预算三选项的选定
      toneTrail: [],                        // 近几轮的走向读数（语气突变判据）
      diceLog: [],                          // S1 判定票（同一票只掷一次；最近 32 票）
      diceSkills: {},                       // S1 技能表覆盖（格斗/射击/交谈…；空对象=用内置默认）
      //   v2.524.0：原来是 null，而登记表声明 kind:'object' ⇒ registryParity 报类型错配、
      //   干净库被记一条 warn 议题。读侧本来就 (`(m && typeof m==='object' && !Array.isArray(m)) ? m : {}`)
      //   把非对象当空表，故改成 {} 与既有语义逐字一致，只把“声明的类型”与“物化的类型”对齐。
      identityLedger: {},                   // EXV29-01 四元组基线（每人一条：称呼/口音/习惯/忌讳）
      addressForms: {},                     // EXV29-02 称呼随亲疏（每组关系一条：用的称呼 + 关系档）
      aging: {},                            // EXV29-03 年龄与体貌推进（每人一条：年龄 + 累计天数 + 体貌档）
      habitTells: {},                       // EXV29-04 习惯动作可认人（每人一条：小动作 + 三情绪频率）
      etiquette: {},                        // EXV29-05 忌讳与失礼（自定义忌讳 / 已学到的忌讳）
      etiquetteHits: [],                    // EXV29-05 最近 16 次踩忌讳（给一屏后果用）
      floorOrder: {},                       // EXV29-07 发言秩序（在场者 + 最近 16 轮谁说第一句）
      interruptCost: {},                    // EXV29-08 抢话代价（每组"谁抢谁"一条：记恨/跑偏/权威）
      quietRound: {},                       // EXV29-11 冷场账（最近 12 轮，含原因）
      finale: {},                           // EXV29-13/17 终局判据（最近 8 次判定 + 完结后限产读数）
      arcSettle: {},                        // EXV29-14 卷末结算（每卷一条：发生了什么/谁变了/留下什么）
      looseEnds: {},                        // EXV29-15 未收的线（每条一句 fate：它后来怎样）
      exitRites: {},                        // EXV29-16 退场名册（场面 + 见证人；不含删除）
      pastLife: {},                         // EXV29-18 前世继承（from={chatId,round}，不继承则删键）
      // v2.616.0（PLG-1）：楼层规划记录。每轮一条「这一轮排了什么、边界是什么、为什么」。
      //   **为什么不走 chat_metadata**（上游同型实现走那条路，本仓拒绝）：chat_metadata 会随
      //   ST 建分支整份复制，而 worldaxis_state_<chatId> 是另一个键 —— 分支后两边立刻不一致
      //   且无人报；且本仓存档真源是 store，在它之外再放一份按楼层的事实就是双真源。
      //   登记 ≠ 物化：这里物化成 []，`__BOUNDED_CAPS` 同批登记 kind:'array' 与写侧自裁剪，
      //   否则 registryParity 报「未在骨架物化」、冷启动直写会炸事务（v2.116.0 付过的价）。
      directorPlanLog: [],                  // [{floor, round, at, sig, picked[], held[], redline[], blockChars, sources[]}]
      //   v2.618.0（V30 建模读世界的人）：十台读者面容器**登记 ≠ 物化** —— 同 directorPlanLog
      //   处纪律，在 defaultWorldState 物化成 []，否则 registryParity 报「未在骨架物化」、
      //   容量治理对它们空转、冷启动直写会被回滚（v2.116.0 / v2.524.0 先后付过的价）。
      //   十台默认 enabled:false，关着时 buildBlock/note/record 全返回空且零写入。
      readerMemory: [],                     // [{key, grade, firstRound, lastRound, hits}]
      readerLoad: [],                       // [{round, bytes, total, band, top[], delta}]
      readerAttention: [],                  // [{round, zone, rows[{name, bytes, reach}], band}]
      recallCue: {},                        // Latest cue summary: { at, count, keys }
      jargonDebt: [],                       // [{w, at}]  已向读者交付过的词
      threadVisibility: [],                 // [{key, mentions, maxGap, peakProminence, band, reason?}]
      rewardLag: [],                        // [{key, plant, paid, rounds, band, reason?}]
      pacingFatigue: [],                    // [{round, intensity, F, band, at}]
      readerConfusion: [],                  // [{kind:'switch', round, from, to} | {kind:'seen', round, pov}]
      readerInjectTier: [],                 // [{round, band, rows[{source, act, rank, pinned}], advice}]
      //   v2.623.0（V35 玩家面 EXV35-1~17）：十七台玩家私有簿记。
      //   与 readerMemory 同纪律：登记 ≠ 物化 —— 这里物化成 []，__BOUNDED_CAPS 同批登记 kind:array，
      //   写侧自裁剪（超出 cap 丢最旧并报 evicted）。
      //   为什么它们配得上一个新顶层键：内容不存在于任何既有引擎（玩家私有、无世界侧副本），
      //   因此是**唯一真源**而不是第二真源。第十八台 player-index 只读、不建键，故不在此列。
      playerNote: [],                      // EXV35-1 玩家手记
      playerTodo: [],                      // EXV35-2 玩家待办
      playerWish: [],                      // EXV35-3 玩家心愿
      playerClue: [],                      // EXV35-4 玩家线索板
      playerGrudge: [],                    // EXV35-5 玩家记仇簿
      playerPraise: [],                    // EXV35-6 玩家感念簿
      playerQuestion: [],                  // EXV35-7 玩家待答问题
      playerOath: [],                      // EXV35-8 玩家誓言簿
      playerGift: [],                      // EXV35-9 玩家赠礼簿
      playerDebt: [],                      // EXV35-10 玩家人情账
      playerSecret: [],                    // EXV35-11 玩家机密簿
      playerRumorHeard: [],                // EXV35-12 玩家耳报簿
      playerMood: [],                      // EXV35-13 玩家心境流水
      playerGoal: [],                      // EXV35-14 玩家长志
      playerMapNote: [],                   // EXV35-15 玩家地图批注
      playerSupply: [],                    // EXV35-16 玩家补给簿
      playerSelfView: [],                  // EXV35-17 玩家自视簿

      //   v2.623.0（V36 玩家面 EXV36-1~14）：十四台玩家私有簿记在这里**出生**。
      //   EXV36-15~18（fade / contra / reckon / deck）是只读台 —— 零 store 写、不建键，故不在此列。
      //   与 V35 同纪律：登记 ≠ 物化；冷启动直写会炸事务（v2.116.0 / v2.524.0 已付过价）。
      playerUnknowns: [],                      // EXV36-1 玩家已知的未知
      playerUnspoken: [],                      // EXV36-2 玩家没说出口的话
      playerStake: [],                      // EXV36-3 玩家押注簿
      playerLeakMap: [],                      // EXV36-4 玩家泄密推演
      playerWindow: [],                      // EXV36-5 玩家机会窗
      playerLesson: [],                      // EXV36-6 玩家教训条
      playerTaboo: [],                      // EXV36-7 玩家雷区表
      playerKeepsake: [],                      // EXV36-8 玩家纪念物
      playerSilence: [],                      // EXV36-9 玩家沉默账
      playerProvenance: [],                      // EXV36-10 玩家来源分级
      playerTwoTell: [],                      // EXV36-11 玩家两套说法
      playerHypo: [],                      // EXV36-12 玩家假说板
      playerDeadline: [],                      // EXV36-13 玩家期限簿
      playerEcho: [],                      // EXV36-14 玩家复读簿
      //   v2.524.0：同上 —— 声明 kind:'object' 就必须物化成对象；读侧对非对象一律当空表，
      //   `decline` 仍是删键（零残留的判据看的是键数，不是 null）。
      reputationAfter: {},                  // EXV29-20 身后名（一人一票：subject|by 一条，含来源）
      posthumous: {},                       // EXV29-19/21/22/24 身后四事（债/遗物/遗嘱/翻案/记得的人）
      livelihood: {},                       // EXV29-26～30 生计五面（流水 32 笔 / 囤货记恨 / 旧债折算）
      worldBounds: {},                      // EXV29-33 世界暂停开关（paused/pausedAt/pausedBy）
      // 世界钟
      clock: { iso: '', label: '', dayIndex: 0, source: 'unset' }, // source: unset|user|text|engine
      // 世界背景（用户设定或世界书注入的自由文本，纯框架不预设内容）
      background: { text: '', updatedAt: 0 },
      // 权威世界事实（已结算，正文连续性约束）
      worldFacts: [],           // {id, key, value, scope, source, at, branchId}
      // 人物（NPC）状态：位置/行动/意图/身体/资源/认知边界
      // v2.51.0 新增（位于 people.<id>.profile 内部）：persona 人格机制（slot/locked/d1-d5/at/note）、
      //   relations 单向关系量值数组（target/intimacy/trust/hostility/vigilance/attachment/boundary_status/at）。
      //   与 profile 既有五节分开：五节是叙述性人设文本条，relations/persona 是带钳制的量值与机制面。
      people: {},               // id -> {id,name,avatar,location,action,intent,body,resources,knowledge:{},personalityAnchor,speakingStyle,behaviorBoundaries,innerVoice,lastSeenAt,updatedAt,profile:{...}}
      // v2.251.0 物化：场景频次账（scene-budget）与升级提醒账（followup-gate）。
      //   前者是每一场的静止 streak，后者是每一项的当日已提醒与当日计数；两者都是持久世界状态，
      //   须在骨架声明（登记不等于物化，冷启动直写会炸事务）。
      sceneBudget: {},        // sceneKey -> {sig, streak, at}
      followupGate: { items: {}, days: {} },  // item -> {lastDay, at, count} / dayKey -> n
      // v2.251.0 物化：借据账（credit-ledger）。同上，登记不等于物化。
      creditLedger: {},       // 借据 id -> {id,borrower,lender,principal,principalLeft,interest,rateMicroPct,dueAt,status,...}
      // v2.252.0 物化：兴趣面投递账（interest-face）。落位后才有格与 inbox，同样是持久世界状态。
      //   （登记不等于物化，冷启动直写会炸事务：本模块不直写 store，重启从 snapshot 回灌。）
      interestFace: {},       // observerId -> {x,y,radius,inbox:[],pending:[]}
      // v2.253.0 物化：摊位账（stall）。摊是**留在世界上**的东西，摊主走了它还在卖，
      //   故与人的在场状态分开存（与 interestFace 相反：那是人在哪，这是货在哪）。
      stalls: { rows: [] },   // rows: [{id,owner,place,sign,away,listings:[{resource,qty,price}],ledger:[]}]
      // v2.382.0：生产引擎已持久写入的容器必须在冷启动骨架物化。
      // 结构沿用各引擎 ensure/openStore 的既有默认值；旧存档由 ensureShape 补齐。
      actors: {},
      actionCostLogs: [],
      toxicologyLedger: { cases: {}, recipes: [] },
      autobiography: { actors: {} },
      blackmarketAccounts: { laundered: [], loans: [], auctions: [] },
      cityFolklore: { taboos: [], violations: [] },
      civilizationRelic: { relics: {}, breakthroughs: [] },
      forgedIntelLogs: [],
      collateralRecords: [],
      socialBlacklist: {},
      guarantorDebts: {},
      contraband: { routes: [], shipments: [], busts: [], confiscated: [] },
      counterfactualSandbox: { branches: {}, nextId: 1 },
      courierQueue: [],
      inboxes: {},
      courtIntrigue: { courts: {} },
      covenantLedger: { covenants: [], sanctions: [] },
      covertSpies: [],
      covertDispatches: [],
      pacts: [],
      routineDisruptions: [],
      epidemicOutbreaks: {},
      factionChronicle: { archives: {} },
      factions: {},
      schismLogs: [],
      activeCrises: [],
      foreshadowTree: { trees: [] },
      regionalInstitutions: {},
      institutionalReforms: [],
      legacyOaths: { oaths: [], enforcements: [] },
      maritimeVessels: [],
      socialIdeology: { articles: [], classIndices: {}, collectiveActions: [] },
      sanctuaries: {},
      sanctuaryLogs: [],
      sanctuaryOccupants: {},
      stagePresence: { lastSeenActors: {}, activeCast: [], offstageCast: [], currentRound: 0 },
      stealthTactics: { guards: [], infiltrators: {}, logs: [] },
      supplyChokes: [],
      cityMarkets: {},
      cityPanics: {},
      rumors: [],
      surgicalPatients: {},
      terrainHazard: { hazards: [], logs: [] },
      // v2.542.4（叙事脊柱 L3）：本幕意图环形 + 欠账单槽。records 的容量在本文件的容量表与
      //   core/evict.js 的 SITES 两侧同名登记（cap 20）；唯一写入方是 engines/arc-phase.js。
      //   物化在骨架里是硬要求：登记了却不在骨架，冷启动直写会炸事务（见 memory.smallSummaries 旧例）。
      sceneIntent: { records: [], debt: null },
      // 暗流（未结算事件链）
      currents: [],             // {id,title,summary,visibility:hidden|trace|public,public_trace,causes:[],participants:[],stage,createdAt,updatedAt,branchId}
      // 回声（已结算结果与正文的接触面）
      echoes: [],               // {id,refCurrent,result,exposure,at}
      // 纪事（归档历史）
      periodicals: { defs: [], issues: [] },
      chronicle: [],
      consequences: [],        // V28 EXV28-19: 选择后果排期
      // chronicle 条目形状：{id,kind,title,summary,at,refs}
      // 舆情（新闻/论坛/闲逛，闲逛=NON-CANON）
      opinion: { canon: [], forum: [], sandbox: [], updatedAt: 0 },
      // 记忆分层 L0-L3
      memory: {
        facts: [],              // 长期事实 {key,value,version,active,reason,at}
        pmem: [],               // v1.5.0 物化：个人主观记忆（登记 cap 60，pmem.js 写入方自此前置自愈，直写不再炸事务）
        foreshadows: [],        // 伏笔 {id,content,status:waiting|developing|triggered|recycled|dropped,links:[],at}
        // v2.13.0 物化：阶段纪要 / 大总述环形（登记 cap 24/8 此前未在骨架声明）。
        //   与 v1.6.0 补登 entityMemory 同类：登记了却不在骨架里，registryParity 会报
        //   「未在骨架物化」，冷启动直写也会炸事务——登记不等于物化，两件事都要做。
        smallSummaries: [], bigSummaries: [],
        l0: [], l1: [], l2: [], l3: []   // 分层经历摘要
      },
      // 事件演化（World引擎：冲突/进度阶段机 + 势力/声誉/经济/仇敌/黑盒/天下大势）
      evolution: {
        events: [], factions: [], winds: [], trends: [], enemies: [],
        blackbox: { secretActions: [], secretAssets: [] }, worldTrends: [], regionalIncident: null,
        // v2.645.0（R334）：`regionalSeen` 自 v2.544.0 起就被写，但**从未在骨架声明**——
        //   冷启动审计看不见它（registryParity 只认骨架键），属「登记不等于物化」的残留。
        //   `regionalSeenAt` 是本轮新增的具体条目冷却记录（id -> 轮）。两者都有真写入方
        //   （regional.applyIncident），不是「凭空多出来的容器」。
        regionalSeen: [], regionalSeenAt: {},
        // v1.6.0 物化：实体记忆库（登记四键 cap 30 此前未在骨架声明——冷启动审计不可见、直写即炸事务）
        entityMemory: { organization: [], object: [], ability: [], location: [] },
        // v2.35.0 物化：重大事件账本（ledger.js KEEP_ROUNDS=20；此前只在 evict.SITES 登记，骨架缺字段）
        ledger: [],
        reputation: { authority: '默默无闻', common: '默默无闻', shadow: '默默无闻', circuit: '默默无闻', lastChange: '' },
        economy: { climate: '平稳', signals: [] },
        round: 0, digest: '',
        // v0.5 远方/近端事件泳道
        horizon: {
          distant: { ledger: 0, cooldown: 0, pending: null, lastFired: 0 },
          near:    { ledger: 0, cooldown: 0, pending: null, lastFired: 0 }
        },
        // v0.5 world_digest叙事
        worldDigest: null
      },
      // 章节叙事（beat-tracker：章/节/故事线/关系）
      chapters: {
        active: false, current: null,  // {no,title,script,notes,startedAt}
        history: [],
        seq: 0                         // v0.1.43/45: 章号计数器，与 history 长度解耦
      },
      // 突发事件（direct-event：一轮生成多轮解封的小纸条）
      directEvents: [],         // {id,title,totalTurns,currentTurn,status:active|done|aborted,opponent,box,notes:[],createdAt}
      // v2.34.0 平行世界（parallel-world.js：主线之外的独立推演 —— NPC档案/关系网/事件模块）
      parallelWorld: { clock: '', npcs: [], relations: [], modules: [], round: 0, snapshots: [] },
      // v2.129.0（缝 A1/A2/A3/A4/A5/A6）：六个新引擎的顶层键。
      //   登记了却不在骨架里，registryParity 会报「未在骨架物化」，冷启动直写也会炸事务
      //   ——登记不等于物化，两件事都要做。
      //   ⚠ presetWorld / requestViewer / wbSearch **不在此列**：前者的数据存在自己的 localStorage 键里
      //   （不进世界状态），后两者是纯只读面（无状态、不写 store）。给它们加骨架键 = 凭空多出
      //   一个没有写入方的容器（registryParity 的「每项登记都要有写入方」对账会当场红灯）。
      userlock: { rows: [], seq: 0 },        // 用户锁定记忆（userlock.js）
      rhythm: { phase: 'unset', seq: 0, cycles: 0, devices: [] },   // 呼吸式节奏环（rhythm-loop.js）
      motif: { round: 0, rows: [] },         // 文体档案 / 意象登记（motif.js）
      beatMask: { round: 0, rows: [] },      // 信息迷雾 / 蓝图遮罩（beat-mask.js）
      powerAnchor: { round: 0, rows: [] },   // 战力锚（power-anchor.js）
      // v2.189.0（缝 A1/A3）：拍回报三档与拍账。四个新引擎的顶层键。
      //   登记了却不在骨架里，registryParity 会报「未在骨架物化」，冷启动直写也会炸事务
      //   ——登记不等于物化，两件事都要做。
      //   ⚠ planAudit / genGate **不在此列**：前者是**纯只读复验面**（绝不写 store，
      //   它的存在意义就是「只看不写」）；后者的闸门账存在自己的 localStorage 键里
      //   （同 presetWorld / perfLedger 两条先例：那些不是世界事实，不该进存档）。
      beatReport: { chapterKey: '', strikes: 0, redesigns: 0, lastRejectAt: -1, held: false, setupNeed: '', purpose: '', log: [] },   // 拍回报三档（beat-report.js）
      beatLedger: { seq: 0, round: 0, rows: [] },   // 拍账 / 拍号由引擎推进（beat-ledger.js）
      // v2.230.0（拓展 N12）：六个新引擎的顶层容器（登记了还要**物化**，两件事都要做）。
      //   登记了却不在骨架里：registryParity 报「未在骨架物化」，冷启动直写炸事务，
      //   且 sizeAudit / 容量议题 / 健康分一整片读数偏。
      //   ⚠ fate / compare / beat / portal **不在此列**：四者零 store 写（纯函数面与
      //   只读台账），给它们加骨架键 = 凭空多出一个没有写入方的容器，
      //   registryParity 的「每项登记都要有写入方」对账当场红灯（与 staleGuard 同款边界）。
      elsewhere: { rows: [] },                                   // 彼方档案（elsewhere.js）
      vitals: { rows: [] },                                      // 生理线（vitals.js）
      coordinate: { anchors: [], rows: [] },                     // 坐标台账（coordinate.js）
      dream: { threads: [], deviations: [], volumes: [] },       // 长梦（dream.js）
      backstageTone: { notes: [] },                              // 幕后风物（backstage-tone.js）
      modelink: { drafts: [] },                                  // 幕后工具草稿（modelink.js）
      // v2.231.0（优化 OPT-5）：楼层结算账（floor-settle.js）。
      //   记账必须**进存档**：`floorSnapshot` 的 RING 是模块内存，重载即归零，
      //   于是「重载后退得回去」这件事在它那里永远做不到（本项验收原文点名「明确重载后的
      //   可恢复范围」）。故本容器是唯一真源，`floorSettle` 也是唯一写入方。
      floorSettle: { entries: [] },                              // 楼层结算账（floor-settle.js）
      // v2.231.0（拓展 EXP-1）：能力成长台账（training.js）。
      //   `abilities` 是**声明面**（前置 + 阶段名表 + 进度制），`rows` 是**逐人进度**。
      //   能力的**定义处仍是 entities**（本模块只记进度，不建第二份真源）；
      //   故这里没有「能力表」，只有「进度表 + 这项能力怎么练」的声明。
      training: { abilities: [], rows: [] },                     // 能力成长台账（training.js）
      // v2.231.0（拓展 EXP-2）：唯一物件的生命史（gear.js）。
      //   `items` 是**逐件**的行（每件一个 id —— 同型号两件是两条行，这是与
      //   `economy.goods`（**堆叠资源**）的根本分野）；`slots` 是世界**声明**的装备槽
      //   （按需启用：没声明的槽不收）。物件的**名字真源仍是 entities**。
      gear: { items: [], slots: [] },                            // 唯一物件台账（gear.js）
      // v2.231.0（拓展 EXP-3）：生产工单与设施（production.js）。
      //   `jobs` 是**跨日运行**的工单（工期 / 已推进天数 / 预留料 / 班次 / 状态），
      //   `facilities` 是世界**声明**的生产设施（按需启用：没声明的设施上开不出工单）。
      //   产出与库存**不落在这里**：交货走 economy.stock（本模块只记「这一单走到第几天」）。
      production: { jobs: [], facilities: [] },                  // 生产工单与设施（production.js）
      // v2.231.0（拓展 EXP-4）：探索与地理发现的**认知层**（survey.js）。
      //   `spots` 是世界声明的可勘察点（按需启用，必须对应一个已登记地点）；
      //   `views` 是**逐人逐地点的认知行** `{who, place, know}` —— 客观地图真源
      //   仍然是 `world.places` / `world.roads`（本模块不建第二份地图，只记「谁知道」）；
      //   `scouts` 是跨日运行的勘察单（在途 / 缺补给暂停 / 已抵达 / 已中止）。
      survey: { spots: [], views: [], scouts: [] },              // 探索与地理发现（survey.js）
      // v2.231.0（拓展 EXP-5）：对抗场景的**过程层**（contest.js）。
      //   `scenes` 是一场对抗的场景行（参与方 / 阶段表 / 轮次 / 优势账 / 代价账 / 状态）；
      //   `rolls` 是**逐次判定**的台账行 —— 它是「这一格已经判过了」的唯一判据
      //   （重新打开面板 / 切聊天重载都不重掷）。
      //   数值本身**不在这里重算**：掷骰与 DC 走 fate，位置改动走 world。
      contest: { scenes: [], rolls: [] },                        // 对抗场景（contest.js）
      // v2.231.0（拓展 EXP-6）：案件裁决与处罚执行（ruling.js）。
      //   四本账分列：案子（cases）/ 证物（exhibits）/ 裁决（rulings）/ 处罚（penalties）。
      ruling: { cases: [], exhibits: [], rulings: [], penalties: [] },
      // v2.231.0（拓展 EXP-7）：公共活动的**组织层**（activity.js）。
      //   四本账分列：活动（activities）/ 报名（signups）/ 分轮结果（results）/
      //   奖品发放（awards）。报名行是「参与安排」的持久面 —— 延期只改活动行的
      //   剧情日，**不动报名行**，二者因此天然同步。
      activity: { activities: [], signups: [], results: [], awards: [] },
      research: { projects: [], discoveries: [] },
      family: { units: [] },
      // v2.231.0（优化 OPT-6）：关系图谱的**唯一持久真源**（relation-graph.js）。
      //   该模块的 GRAPH 此前是纯内存（重载即归零 ⇒ 「重载后关系仍连续」无出口）。
      //   edges 存边（含 directed 有向立场），events 存「同一件事不重复入账」的引用账。
      relationGraph: { edges: [], events: [], directed: [] },    // 关系图谱（relation-graph.js）
      // v2.231.0（拓展 IN-1～IN-9 / OP-1）：新引擎顶层容器物化声明
      actionDesk: { opportunities: {} },
      customLax: { candidates: [], rules: [], reviews: [] },
      envCapacity: { resources: {}, log: [] },
      epistemicStore: { beliefs: {} },
      familyOps: { budgets: {}, goals: {}, dispositions: {} },
      laborSchedule: { currentDay: 1, bookings: [] },
      phaseTransition: { regions: {}, history: [] },
      researchClues: [],
      serviceNetwork: { facilities: [], usage: [] },
      sharedAwareness: { meta: {}, pacts: {} },
      socialLegacy: { legacies: [], witnesses: [] },
      techLineage: { traditions: {} },
      // v2.233.0（拓展 EXV4-1～9）：9个新机制顶层容器物化声明
      aftermathImpact: { incidents: [], redressLog: [] },
      careChain: { commitments: [], referrals: [], breaches: [], publicQueue: [] },
      commonsGovernance: { assets: [], reservations: [], maintenanceDuties: [], disputes: [] },
      demographicFlow: { migrations: [], seasonalRecords: [], pendingObligations: [], placeCapacities: {} },
      institutionalInertia: { charters: [], handovers: [], successionRecords: [] },
      // v2.518.0（故事优先第一阶段）：正文推进后的单次回应窗口。
      // 这是编排账，不替代 world/livingWorld/act 的事实真源；只记录可追踪窗口、可见痕迹和玩家选择。
      storyWindow: { windows: [], pending: null },
      // v2.234.0 (Living World V5): 真实世界自治演化与偶遇痕迹中枢
      livingWorld: {
        tick: 0,
        encounters: [],
        livingTraces: [],
        npcMovements: [],
        characterStates: {},
        intersections: [],
        epistemicGaps: [],
        vignettes: [],
        // v2.237.0 (Living World V6 通用世界自治与深层人情):
        ripples: [],
        relationalDebts: []
      },
      // v2.245.0 (MAP-1): 具象物理坐标、角色落位追踪与生活圈透镜
      geoTracker: {
        places: {},
        characterLocations: {},
        locationHistory: []
      },
      // v2.519.0: 分形局部网格（场所 -> 区域 -> 地点，各区域独立坐標系）
      localGrid: {
        venues: {},
        zones: {},
        spots: {},
        links: [],
        overrides: {},
        solved: {}
      },
      // v2.522.0: 分形空间拓扑（region 〉sector 〉venue 〉subspace 四级树 + 门禁通道 + 角色所在子空间）
      //   为什么现在才进骨架：`engines/spatial-topology.js` 自 v2.328.0 起**自己持 `_memState`**
      //   —— `getState()` 在 store 里找不到 `spatialTopology` 这个键就退回进程态。后果不是「少个默认值」，
      //   而是三件事同时发生：重启后投影出来的节点全丢、分支复制带不走、`mirrorStatus()` 只能报
      //   `persisted:false`（诚实，但等于承认这半边地图是一次性的）。
      //   骨架键是**唯一**的持久化入口（`ensureShape` 会为旧存档补齐本键），engine 侧写路径改为
      //   `store.transact`，读路径仍是 `store.get()` —— 与 geoTracker / localGrid 同款三处结构。
      //   `transitLocks` 故意不进骨架：它按 nodeId 增删（解封即 `delete`），有界的对象不需要预置键。
      spatialTopology: {
        nodes: {},
        portals: [],
        activeScenes: {}
      },
      // v2.323.0: 通用退场角色跨题材自主生计与烟火生活流转 + 怪诞市井暗线
      offstageLife: {
        characters: {},
        log: []
      },
      eccentricThreads: {
        threads: [],
        history: []
      },
      // v2.324.0: 真实人物肉身生理、七情六欲、记恨小账本与同人豁免矩阵
      humanRealism: {
        actors: {},
        grudges: [],
        log: []
      },
      // v2.325.0: 剧情生活动线、身份世界观节律与个性经历偏离推进引擎
      routinePacing: {
        actors: {},
        worldFrame: { preset: 'general_freelance', currentSlot: null, dayType: 'unknown', slotIndex: -1 },
        history: []
      },
      // v2.250.0（拓展：从活跃开源伴侣生态里凿出来的四个真空区）。四个新引擎的顶层容器。
      //   登记了却不在骨架里：registryParity 报「未在骨架物化」，冷启动直写炸事务，
      //   且 sizeAudit / 容量议题 / 健康分一整片读数偏。
      //   ⚠ **outputGuard 不在此列**：它是纯函数面（`check(text, userMessages)` 进出，
      //   裁定与最近一次读数全在进程态），给骨架键 = 凭空多出一个没有写入方的容器。
      //   genTiming：渴望标量 p / 两次时间戳 / 决策台账（时机面）
      //   oneShotMod：只活一次或几轮的调制队列（消费即焚）
      //   moodGlide：每角色一条情绪坐标 + 各自的基线（回落的目标，性格使然，不是 0）
      genTiming: { p: null, lastTickAt: 0, lastSentAt: 0, ledger: [] },
      oneShotMod: { pending: [], round: 0 },
      moodGlide: { moods: {}, baselines: {} },
      //   personaAnchor：每角色一条性格锚（比对指纹 + 判定阈值），给正文加「性格绝对锚定」块
      personaAnchor: { anchors: {} },
      //   narrativeDeduction：推演结论时间线（哪一步是补偿/碰撞/番外切出来的，环形，per-call 上限）
      narrativeDeduction: { timeline: [] },
      knowledgePractice: { knowledges: [], licenses: [], practiceLogs: [], refinements: [] },
      publicAgenda: { agendas: {}, proposals: [], deliberations: [] },
      riskPooling: { pools: [], pledges: [], claims: [], disputes: [] },
      roleConflict: { affiliations: [], conflicts: [], resolutions: [] },
      // v2.130.0（拓展计划 B1/C1/C2/D3）：三个新引擎的顶层键。
      //   登记了却不在骨架里，registryParity 会报「未在骨架物化」，冷启动直写也会炸事务
      //   ——登记不等于物化，两件事都要做。
      //   ⚠ staleGuard / purifyScope / groupGuard / reasoning / archiveHide / wordBudget /
      //   rehearse / refine / polish **不在此列**：前六个是纯内存或纯函数（无持久状态），
      //   rehearse 只做预演与快照（不落存档），refine / polish 是纯文本变换。
      storyTone: { rows: [], seq: 0 },       // 剧情倾向档（story-tone.js）
      calendarPlan: { months: [], seq: 0, at: 0 },   // 自定义历法月表（calendar-custom.js）
      binding: { chat: {}, char: {}, default: {}, seq: 0 },   // 配置绑定三层（binding.js）

      // 一致性记录（冲突诊断，不静默覆盖）
      consistency: [],          // {kind, detail, at}
      // 世界脉搏（backstage结算）
      worldPulse: null,         // {pressure:0-3, trend:rising|falling|steady, note, at}
      // v2.40.0 物化：上轮注入打点快照（render/inject.js:293 写入方，诊断/撤销读）
      //   why：它与 worldPulse/nextTurnInjection 同族（默认 null、运行时变对象），
      //   store.js 下方 ensureShape 的注释也把它俩并列写成「默认为 null 的字段
      //   （lastInjection/worldPulse 等）」——但 worldPulse 在骨架里声明了、它没有。
      //   后果不是崩溃（读侧有 `|| null` 守卫），而是**骨架清单失真**：任何按骨架
      //   白名单裁剪/体检的路径都不认识它，ensureShape 也补齐不到（v2.39.0 同型的
      //   另一半：那轮修的是「读了骨架里没有的字段」，这里是「写了骨架里没有的字段」）。
      lastInjection: null,      // {at, injected, len, sources, budget, slots, slotErrors, clearedAt, clearedBy}
      // v2.40.0 物化：主动拉动的冷却轮次（engines/proactive.js:86 写入方）
      //   真源是 evolution.round（v2.39.0 收口），此字段只是「上次拉动时的轮次」留痕。
      proactiveLastRound: 0,    // 与 parallelWorld.round 同类：0 表示「从未拉动」
      // 下轮注入三列引用（after链产出，before链一次性消费）
      nextTurnInjection: null,  // {required:[], conditional:[], suppress:[], at, anchor}
      // v2.96.0（X3）传播与辟谣（rumor.js：事实 / 目击 / 转述 / 流言四层传播链）
      //   chains：每条链记「同一个事实被谁用什么动机传给了谁、值有没有被改过」。
      //   **本模块不改事实**——事实真源仍是 memory.facts（唯一写者 upsertFact）；
      //   这里只记「这一跳把哪个值递了出去」。结构：
      //   { id, factKey, factValue, factSource, note, layer, intact, hops:[], suppressed:[], at, updatedAt }
      rumor: { chains: [] },
      // v2.99.0（第五十六面）：原著幕目（canon.js：把长文本切成「幕 → 剧情点」骨架）
      //   outline：已采纳的幕目骨架（null = 未采纳）。**原著全文不落盘**——
      //   落盘的是可定位的骨架（逐幕题名 / 点数 / 字数 / 采纳时刻），体积与篇幅无关。
      //   为什么要有它：本仓的叙事状态清一色是「这个世界自己长出来的历史」
      //   （currents / echoes / chronicle / causal.chains），**没有一处记「原著本该长什么样」**，
      //   于是「现在演到原著哪一段了」在本仓不可答、只能靠人记，
      //   而「已偏离哪一段」「哪一段已不可能再发生」连输入面都没有（没有幕坐标就没有偏离基准）。
      //   注意：本键名 `canon` 与 opinion.canon（已核实舆情环形）**同词不同物**——
      //   前者是「原著骨架」，后者是「正史舆情」；层级不同（顶层 vs opinion 内），不构成占位冲突。
      //   v2.100.0（第五十七面）对位：本键**一个字段都没加**。对位面全部是**读**——
      //   它读这份骨架的题名、读世界侧历史（chronicle / currents / echoes / chapters），
      //   把读数与证据**返回给调用方**，不往存档里写任何东西（「你演到哪一幕了」是问你，
      //   不是记你）。故本骨架仍是 `{ outline }` 一项；对位结果也不进存档——
      //   理由是它会随世界侧历史变化而变化，落盘等于把一份**过期读数**固化下来。
      canon: { outline: null },
      // v2.62.0 因果结算（causal.js：原因→条件→行动→直接后果→延迟后果）
      //   chains ：在推进的因果链（含终态 settled/cancelled/expired —— **不删记录**，
      //            删了就答不出「为什么后来没发生」）
      //   settled：已结算后果的流水（与 echoes 分开：echoes 是正文触面，这里是结算台账）
      //   phoneOps（v2.97.0 X5）：手机侧交互动作的入站台账（**另立一张表**）。
      //     为什么不能并进 chains：把「世界里发生的事」与「手机上按下的按钮」放进同一个数组，
      //     状态里就再也分不出「这条链的因是世界里的一件事，还是外部插件的一笔上报」。
      //     骨架里必须有这个键——冷启动直写不存在的键会炸事务（v2.65.0 天气与在途情报踩过的同型坑）。
      causal: { chains: [], settled: [], phoneOps: [] },
      // v2.63.0 世界织体（world.js：社会生活 / 共同日程 / 地点与路途）
      //   places：已登记的地点（没登记的地方**不存在**，不是「大概很近」）
      //   roads ：已登记的道路（无向，带耗时分钟；没登记的路**走不通**）
      //   events：共同日程（集市/节庆/庭审/仪式/聚会），带 status planned→ongoing→done
      //   为什么三张表都要有界：它们都是「会被 AI 源源不断写进来」的容器，
      //   无界 = 存档体积被单机长跑拖垮；而**在场者名单不落盘**（由日程+地点现算，
      //   落盘就成了一份会过期的第二真源——「谁在场」必须永远能从证据重新推出来）。
      world: { places: [], roads: [], events: [], journeys: [],
        // v2.117.0（B2 后半）：新容器必须**物化**——登记了却不在默认状态里，
        //   registryParity 的「声明了但不存在」正是为此而设（默认状态就是那张表的物证）。
        blocks: [], shipments: [], messages: [] },
      // v2.65.0 天气与在途情报。登记了容量却不在骨架里，冷启动直写会炸事务。
      weather: { rows: [] },
      intelQueue: [],
      // v2.66.0 情绪通道 / 关系六型 / 假面。登记了容量却不在骨架里，冷启动直写会炸事务。
      affect: { channels: [], loads: {} },
      bonds: { rows: [] },
      masks: { rows: [] },
      // v2.67.0 时间锁 / 双层性格 / 好感审计 / 场外事件。登记了容量却不在骨架里，冷启动直写会炸事务。
      //   temporal.lock 用空对象表示未锁定（registryParity 对 kind:'object' 不认 null）。
      temporal: { lock: {} },
      temperament: { rows: [] },
      fondness: { rows: [] },
      parallelEvents: { rows: [] },
      // v2.68.0 资料片周期 / 生存三轴 / 通缉 / 驯兽。登记了容量却不在骨架里，冷启动直写会炸事务。
      eraCycle: { rows: [] },
      lostFound: { rows: [], seq: 0 },
      socialEncounter: { rows: [] },
      survival: { rows: [] },
      // v2.141.0（F2）：生理与照护真实层（lifeline.js）。
      //   登记了容量却不在骨架里，registryParity 会报「未在骨架物化」，冷启动直写会炸事务
      //   —— 登记不等于物化，两件事都要做。
      lifeline: { rows: [] },
      // v2.142.0（F3）：视角锁（perspective-lock.js）。登记了容量却不在骨架里，registryParity
      //   会报「未在骨架物化」，冷启动直写会炸事务——登记不等于物化，两件事都要做。
      perspective: { rows: [] },
      warrant: { rows: [] },
      beastBond: { rows: [] },
      // v2.69.0 外貌分级契约 / 原型阶梯。登记了容量却不在骨架里，冷启动直写会炸事务。
      appearance: { rows: [] },
      ladder: { rows: [] },
      // v2.411.0（R251 缝合批）：人体结构契约（body-anatomy.js）。登记了容量却不在骨架里，
      //   registryParity 会报「未在骨架物化」，冷启动直写会炸事务——登记不等于物化，两件事都要做。
      bodyAnatomy: { rows: [] },
      sceneSlice: { rows: [] },
      gauge: { rows: [] },
      rivalry: { rows: [] },
      // v2.149.0（X1）：世界沉积层（sediment.js）。登记了容量却不在骨架里，registryParity
      //   会报「未在骨架物化」，冷启动直写会炸事务——登记不等于物化，两件事都要做。
      sediment: { rows: [] },
      // v2.151.0（RX2+RX3）：跨会话记忆锚（offline-tick.js）与远方世界脉搏（farfield.js）。
      //   两条引擎各自的三容器都登记了容量，故必须在骨架里物化 —— 登记了却不在骨架里，
      //   registryParity 会报「未在骨架物化」，冷启动直写也会炸事务（登记 != 物化，两件事都要做）。
      offlineTick: { anchors: [], batches: [], skips: [], lastSettledAt: null, rounds: 0 },
      // v2.157.0（S2）：auto*/ 三个字段是自动推演游标 —— 与容器同骨架物化，
      //   否则 registryParity 报「未在骨架物化」、冷启动直写会炸事务。
      farfield: { pulses: [], pending: [], heard: [], lastTickAt: null, rounds: 0,
        autoDay: null, autoAt: null, autoReason: '' },
      // v2.153.0（RX5+RX6）：剧情深度仪 + 多结局分支树。
      //   plotGauge **不进骨架** —— 它的趋势环是进程态内存环（与 perfLedger 同口径，
      //     登记进骨架会让 registryParity 报「未在骨架物化」，也会把「重启清零」伪装成「有界容器」）。
      //   branchTree **必须进骨架** —— 分叉点账是玩家做过的选择，跨会话要留下；
      //     登记了容量却不在骨架里，冷启动直写会炸事务（v2.116.0 付过价的那条）。
      branchTree: { nodes: [] },
      // v2.154.0（RX4）：世界联网面（world-bridge.js）。三条容器都登记了容量，故必须在骨架里
      //   物化 —— 登记了却不在骨架里，registryParity 会报「未在骨架物化」，冷启动直写会炸事务。
      //   legends：收进来的别世界传说（本模块唯一写入口 importLegends）
      //   exported：已见过的来源签名环（**只记签名与条数，不记传说内容** —— 它是去重账，不是第二份传说环）
      //   seeds/title/player/sig：本世界的身份留痕（跨会话要留下：换了会话世界还是同一个世界）
      worldBridge: { legends: [], exported: [], seeds: 0, title: '', player: '', sig: '', seededAt: null, lastImportAt: null },
      // v2.155.0（RX8）：世界生成种子库（world-seed.js）。
      //   为什么它**进骨架**而 eco-audit 不进：种子库是**跨会话要留下**的世界资产
      //   （「重开一局想选上一局那个格局」要求它活过会话），而 eco-audit 是进程态只读面。
      //   登记了却不在骨架里，registryParity 会报「未在骨架物化」，冷启动直写也会炸事务。
      worldSeed: { library: [], seq: 0 },
      // v2.187.0（E4）：战役进度（campaign.js）。
      //   为什么**进骨架**：一局的场景、阶段、达成历史是**跨会话要留下的玩家资产**
      //   （「我打到哪一步了」不能因为关一次会话就归零）。与 worldSeed / diplomacy 同性质。
      //   容量与 evict 都**不登记** —— 它的规模由阶段数与 history 上限（logCap）自然封顶，
      //   不构成「会长大的容器」（登记进去反而会让 registryParity 要求一份并不存在的淘汰语义）。
      campaign: { scene: '', stage: 0, rounds: [], finished: false, verdict: null, history: [] },
      // v2.165.0（TX1）：势力外交事实（diplomacy.js）。
      //   pairs 是**成对条目**（key = pairId，稳定 ID），proposals 是提案链。
      //   进骨架的理由与 blueprint 同款：外交事实是**跨会话要留下**的世界资产
      //   （「我们之间签过什么、到没到期」不能因为关一次会话就消失）。
      diplomacy: { pairs: {}, proposals: {}, seq: 0 },
      // v2.173.0（TX4b）：TX3/TX4/TX6/TX7/TX8/TX9 六模块的世界状态容器。
      //   这六张表此前**一处都没进骨架**（也没有 __BOUNDED_CAPS / evict SITES 条目），
      //   而它们都是跨会话要留下的剧情资产 —— 与上面 diplomacy / blueprint / worldSeed
      //   同性质，待遇应当一致：
      //     freight.shipments          在途货运单（守恒运输三段）
      //     storyChoice.points         玩家见过的分歧点与选择（回执可追溯）
      //     commission.contracts       委托合同（分阶段交付与结算）
      //     investigation.clues        线索与证据（调查链）
      //     aftermath.effects          地点创伤（灾后余波与修复进度）
      //     operations.projects        运营项目（批准 → 立项 → 拨付）
      //   不进骨架的后果不是「少个默认值」，而是冷启动第一次 transact 就写在一个
      //   不存在的顶层键上（本仓 v2.116.0 为这条付过价）。
      freight: { shipments: [] },
      storyChoice: { points: [] },
      commission: { contracts: [] },
      investigation: { clues: [], evidence: [] },
      aftermath: { effects: [] },
      operations: { projects: [] },
      // v2.164.0（TX5）：版本化完整世界蓝图库（world-blueprint.js）。
      //   与 worldSeed 同款**进骨架**：蓝图库是**跨会话要留下**的世界资产（「把这局的世界
      //   原样搬到另一段聊天」要求它活过会话），而 importBlueprint 还会写 installed 留痕
      //   （跨会话知道这个世界从哪张蓝图来）。登记了却不在骨架里，registryParity 会报
      //   「未在骨架物化」，冷启动直写也会炸事务 —— 登记不等于物化，两件事都要做。
      //   installed：最近一次成功导入的留痕（bpVer / bpSig / worldKey / keep / at / counts）；
      //     它是**进度**不是结构，故不进库、不参与去重，只在 targetEmpty 清点时被认作「非空」。
      blueprint: { library: [], seq: 0, installed: null },
      // v2.160.0（TP4）：跨引擎提交回执（core/commit.js）。
      //   登记了却不在骨架里，registryParity 会报「未在骨架物化」，冷启动直写也会炸事务
      //   ——登记不等于物化，两件事都要做。
      // v2.212.0(优化 Q3):待恢复台账同步物化 —— 登记了精确键就必须在骨架里存在,
      //   否则 registryParity 报「未在骨架物化」、冷启动直写会炸事务(v2.116.0 events.res 同款)。
      // v2.216.0（优化 Q7）：commit 顶层键补 `digests` —— 摘要台账是**跨会话要留下**的
      //   幂等凭据（「这一笔做过没有」必须活过刷新），故与 receipts 同款进骨架。
      //   不进骨架的后果不是「少个默认值」，而是冷启动第一次 transact 就写在一个不存在的
      //   顶层键上（本仓 v2.116.0 为这条付过价）。形状是**对象映射**（哈希键 -> {opId, at}）。
      commit: { receipts: [], interrupted: [], digests: {} },
      // v2.154.0（RX7）：世界生态自洽审计（eco-audit.js）**不进骨架** ——
      //   它是纯只读审计面（零 store.transact），读数全在进程态（lastRow / stat）。
      //   登记进骨架会让 registryParity 报「未在骨架物化」，也会把「重启清零」伪装成「有界容器」
      //   （与 plotGauge / perfLedger.samples 同口径）。
      // v2.71.0 叙事纪律四件套。登记了容量却不在骨架里，冷启动直写会炸事务。
      enigma: { rows: [] },
      tempo: { gear: 'andante', shifts: [] },
      quota: { rows: [] },
      spotlight: { rows: [], pending: [] },
      // v2.72.0 叙事动力四件套。登记了容量却不在骨架里，冷启动直写会炸事务。
      karma: { rows: [] },
      hazard: { rows: [] },
      marginal: { rows: [] },
      tolerance: { round: 0, rows: [] },
      // v2.81.0 事件调度（events.js）。登记了容量却不在骨架里，冷启动直写会炸事务。
      // v2.116.0：回执台账 `events.res` 同步物化——容量表登记了精确键就必须在骨架里存在，
      //   否则 registryParity 报「未在骨架物化」、maintain 扣健康分，且冷启动直写会炸事务。
      events: { rows: [], failQueue: [], res: [] },
      // v2.117.0（计划二 B1）：行动执行（act.js）。登记了容量却不在骨架里，冷启动直写会炸事务。
      //   rows：候选与在执行的动作（目标来源 / 动作种类 / 时长与窗口 / 结果依据 / opId）
      //   res ：结算回执台账（已完成本地副作用 + 该 opId 的确认，答「重复结算不重复扣费」）
      //   两张表都必须有界：它们由 AI 一轮一轮写进来，无界 = 存档体积被长局拖垮。
      acts: { rows: [], res: [], digests: {} },
      // v2.63.0 社交漩涡（shadow.js：关系经历与承诺深化）
      //   rows       ：共同隐瞒（双方各持一行），带 severity 与 status active/faded
      //   experiences：关系经历流水（open/kept/broken 分开归因）
      //   为什么与 registry 的 relations 分开：量值可逆、经历不可逆。并表会让
      //   「你替他顶过一次罪」被几次数值变动抹平——那是这个世界最不该丢的东西。
      shadow: { rows: [], experiences: [] },
      // v2.63.0 悬案（threads.js：调查与情报玩法面）。数组根，每案自带 leads 环。
      //   为什么与 intel 分开：intel 是「某人以为」（可以错），本模块是「查到了哪」（必须有据）。
      threads: [],
      // v2.112.0（计划二 #31/#32/#33 + #36/#37/#38/#40）：因果链追踪与协作面。
      //   两个新容器都由对应模块**唯一写入**（各自 transact 回调里 `draft.chrono` / `draft.collab`），
      //   骨架里必须声明：v2.40.0 骨架归属门禁的规则②判的就是这件事 —— 写侧写了骨架里
      //   没有的顶层键 ⇒ 红灯（「登记了却不在骨架里」的反向形态：**写了却没人声明**）。
      //   后果与 v2.65.0 天气那轮同型：冷启动直写一个不存在的键会炸事务，
      //   而任何按骨架白名单裁剪/体检的路径都不认识它。
      //   · chrono：{ seq, entries[] }，entries 每行 = 一次锚点变更 + `base` 反向引用
      //     （不删事实：撤销只追加 kind:'revert' 的行，见 engines/chrono.js 边界①）。
      //   · collab：{ seq, sessions[], claims{}, queue[], conflicts[] }，四张表各自由模块
      //     的容量设置夹住（见 core/evict.js 的两条新站点登记）。
      chrono: { seq: 0, entries: [] },
      // E10: collab jia di-wu zhang biao tasks. gu-jia bi-xu sheng-ming ta.
      collab: { seq: 0, sessions: [], claims: {}, queue: [], conflicts: [], tasks: [] },
      // v2.117.0（计划二 B6）：机会形成（opportunity.js 唯一写入 `draft.opportunity`）。
      //   openings 每行 = 一个「此刻可参与的窗口」及其作答痕迹；四个必答项
      //   （由哪项变化产生 / 涉及谁 / 窗口多久 / 忽略会怎样）逐行落在行里。
      //   为什么是新顶层键而不是挂进既有容器：它既不是因果链（causal 答「为什么发生」），
      //   也不是伏笔（foreshadows 答「答应过什么」）——它答的是**可参与性本身**，
      //   而这一格此前**没有任何状态承载**（引擎各自报「世界上正在发生什么」，
      //   却没人把它们收敛成「此刻有一个窗口」）。
      opportunity: { openings: [] },
      // v2.118.0（计划二 B7）：统一试演与回滚范围（rehearsal.js 唯一写入 `draft.rehearsal`）。
      //   previews 每行 = 一次试演及其**世界指纹**（rev + 顶层键数 + JSON 长度）。
      //   指纹不是装饰：它是「旧预览不许覆盖新进度」唯一可判定的依据 ——
      //   只比 `meta.stateRev` 会漏掉「批内已改内存、尚未落盘」的那一类变化。
      rehearsal: { previews: [] },
      // v2.651.0（V38-B4 / EXV38-12）：显式提交的计划账（setup-commit.js 唯一写入 `draft.setupCommits`）。
      //   每行 = 一份**内容指纹去重**的方案（restore/save 的键值快照）+ 落地状态。
      //   为什么是新顶层键：`setup-plan` 是纯函数库（零 store 访问），方案原先只活在调用方的
      //   局部变量里 —— 「我提交过哪一版、后来落了没有」此前在世界状态里没有任何承载。
      setupCommits: { rows: [] },
      // v2.118.0（计划二 B8）：跨插件业务闭环（liaison.js 唯一写入 `draft.liaison`）。
      //   inbox 每行 = 一笔手机侧操作及其**阶段**（submitted…settled 五档逐个表达，
      //   不合并）；deals 每行 = 世界侧答应过的约定任务（真源是 acts.rows，本表只记 id 与状态）；
      //   evidence 每行 = 一条**带来源**的证据（opId + 时间 + 有效范围）。
      //   为什么是新顶层键：它答的是「这件事在世界里成不成立」，与 phone-bridge 的
      //   「手机侧按下过什么」是两件事 —— 合成一个容器，两者在状态里就长得一样了。
      liaison: { inbox: [], deals: [], evidence: [], scenes: [] },
      // v2.118.0（计划二 B9）：多人协作可靠性层。
      //   proposals 每行 = 一份**带基础版本**的待裁提议；archive 每行 = 一份终态提议（不删）。
      //   为什么是独立顶层键：它答的是「别人的提交该不该并进这个世界」，与 collab 的
      //   「谁此刻占着哪个角色」是两件事 —— 合成一个容器，「占用」与「裁决」就分不开了。
      coop: { proposals: [], archive: [] },
      // v2.119.0（拓展计划 ①）：人物多步计划（plan.js 唯一写入 `draft.plan`）。
      //   plans 每行 = 一个人的**有限步数计划**（步骤含 need / after / place / fallback 四个显式声明），
      //   答的是「这个人接下来打算做哪几步」。为什么是新顶层键：life.goals 只有一个字符串格子，
      //   答不出「这一步之后干什么、卡住了改走哪条路」——而计划一旦落进 goals 的同一个格子里，
      //   「已声明的意图」与「模型顺手编的后续」在状态里就长得一样了。
      //   计划行**不能完成后就删**（已放弃/已受阻都是复盘证据），故只能环形挤出。
      plan: { plans: [] },
      // v2.407.0（三缝①）：增量阅读书签（reading-bookmark.js 唯一写入 `draft.reading`）。
      //   marks 每行 = 一个分支（m{idx}_s{swipe}，与 backstage.anchorBranchId 同构）上
      //   「已读到哪」的锚。为什么是新顶层键：书签是**阅读进度资产**，既不是世界事实
      //   （worldFacts 答「发生了什么」），也不是记忆分层（memory 答「压缩后的结论」）
      //   ——它答「读到哪一层」，跨会话要留下，故进骨架。
      reading: { marks: [] },
      // v2.119.0（拓展计划 ②）：关系修复与破裂（mend.js 唯一写入 `draft.mend`）。
      //   threads 每行 = 一次**具体伤害**及其待履行的修复条件（四种手段各占一格，互不顶替）。
      //   为什么与 fondness 分表：fondness 记关系温度读数（可逆量值），本表记
      //   「伤到哪一步才算好」这件**不可逆的条件**。并表会让「她到底是原谅了还是在忍着」不可答。
      mend: { threads: [] },
      probe: { cases: [] },
      // v2.119.0（拓展计划 ⑥）：跨地域持续变化与传播链（region.js 唯一写入 `draft.region`）。
      //   places 每行 = 一处远方的“传播拓扑”（距离、渠道、是否受阻）；events 每行 = 一件事从发生到落地的过程。
      //   为什么与 world 分表：world 记“谁能不能到那里”，本表记“那边的消息要走多久才到”——
      //   合成一表，可达性与消息延迟就分不开了。
      region: { places: [], events: [] },
      // v2.119.0（拓展计划 ⑦）：题材玩法包与长篇阶段变化（stage.js 唯一写入 `draft.stage`）。
      //   为什么与 recipe 分表：recipe 记「怎么做」（槽位与政策），本表记「玩到哪一步了、什么时候该换」——
      //   合成一表，配方内容与进度就分不开了，而进度不是配方的一部分（同一配方可以玩到不同阶段）。
      stage: { pack: '', stage: '', metrics: {}, transitions: [] },
      // v2.119.0（拓展计划 ⑧）：多人共享世界的连接层（session.js 唯一写入 `draft.session`）。
      //   为什么与 coop 分表：coop 记「提议该不该并进这个世界」（裁决语义），本表记
      //   「人是谁、他持什么票、消息到第几条」（连接语义）——合成一表，身份与内容就分不开了。
      //   **凭证不入本表**：只存指纹（fp），日志里看不到能冒充人的东西。
      session: { seats: [], log: [], seq: 0, rev: 0, host: '' },
      // v2.119.0（拓展计划 ④）：组织制度与权力交接（inst.js 唯一写入 `draft.inst`）。
      //   为什么与 org 分表：org 记「谁在组织里、有多少资源」，本表记「这笔决策要不要批准、
      //   这个职位能拍什么板、他离任后在途的项目归谁」——合成一表，制度就与成员名单分不开了。
      inst: { orgs: [], pending: [], breaches: [], successions: [] },
      economy: { goods: [], orders: [], routes: [] },
      // 元信息
      // v2.158.0（S3）：初始化来源留痕（world-seed.js initConfirm 唯一写入方）。
      //   跨会话要留下：换会话仍知道「这个世界从哪颗种子来」。登记了却不在骨架里，
      //   registryParity 会报「未在骨架物化」，冷启动直写也会炸事务。
            meta: { createdAt: clockNow('store.meta'), updatedAt: clockNow('store.meta'), lastSettle: null, initFrom: null }
    };
  }

  // ── 存储键：聊天metadata优先，localStorage回退 ──
  function getCtx() {
    try { return mainWin.SillyTavern && mainWin.SillyTavern.getContext ? mainWin.SillyTavern.getContext() : null; }
    catch (e) { return null; }
  }
  function getChatId() {
    const ctx = getCtx();
    return (ctx && (ctx.chatId || ctx.chatMetadata?.file_name)) || 'wa_default';
  }
  function storageKey(chatId) { return 'worldaxis_state_' + (chatId || getChatId()); }
  // ── v2.30.0（分支世界不归零）: 聊天镜像回落 ──────────────────────
  // 病：ST 建分支（`mes_create_branch`）会**整份复制 chat_metadata**，而按聊天隔离的
  //   `worldaxis_state_<chatId>` 是新键、必然为空 ⇒ 分支里活世界**立刻归零**（人物/事件/记忆/
  //   纪事全没），而 chat_metadata 镜像里明明躺着一份完整存档，**没有任何代码去读它**——
  //   写入侧 engines/chatcache.js 一直在推镜像（live.data.state），读侧此前只认 localStorage。
  // 口径（保守五条）：
  //   ① **只在 miss 时回落**：本地键存在（哪怕解析失败）一律不走镜像——绝不覆盖本地真源；
  //   ② **命中即落盘**：把镜像那份用 writeVerified 写回本聊天键，后续所有路径统一走 localStorage
  //      （不新造第二条读路径）；写回失败如实记账，不假装继承成功；
  //   ③ **读不出来 ≠ 没有**：镜像在但读失败/解析失败 ⇒ mirrorErrors++，与「镜像也没有」
  //      （mirrorMisses++）分开报（本仓既有裁决：读失败掩盖缺失是重罪）；
  //   ④ **损坏现场要隔离**：镜像存在但解析不了时，原文另存隔离键再记账——否则用户的下一次
  //      保存会把这份唯一的可恢复现场冲掉（与 load() 本地解析失败同规格）；
  //   ⑤ **继承关系显式记账**：live.chatId !== 当前 chatId ⇒ 这份世界是**继承来的**（分支现场），
  //      台账 lastMirror.inherited=true + fromChatId 落证，用户能看见「世界是从哪个聊天接过来的」。
  //   ⑥ **自动回落仅分支**：branchParentId() 为空（同聊天空键）一律不写回 ——
  //      跨设备同聊天安装走 chatcache.installPack；用户主动补救走 rescueFromMirror。
  //      若此处无条件写回，LS.clear()+init() 会被持久 chatMetadata 镜像凭空重建 state 键。
  const MIRROR_NS = 'worldaxis';
  /**
   * 读聊天镜像。**三种结果必须可分**（本仓裁决：读失败掩盖缺失是重罪）：
   *   { raw }        镜像里有存档原文
   *   { absent:true } 镜像里确实没有（或没挂载镜像）
   *   { err }        镜像在/可能在上，但读不出来 —— **不等于没有**
   */
  function readChatMirror() {
    let md = null;
    try {
      const ctx = getCtx();
      md = ctx && ctx.chatMetadata;
    } catch (e) { return { err: e }; }
    if (!md || typeof md !== 'object') return { absent: true };
    let ns = null;
    try { ns = md[MIRROR_NS]; } catch (e) { return { err: e }; }
    if (!ns || typeof ns !== 'object') return { absent: true };
    const live = ns.live;
    if (!live || typeof live !== 'object') return { absent: true };
    const d = live.data;
    if (!d || typeof d !== 'object' || d.state == null) return { absent: true, live: live };
    const raw = d.state;
    if (typeof raw !== 'string' || !raw) return { absent: true, live: live };
    return { raw: raw, live: live };
  }
  /** 当前聊天是否是**分支**（ST 把母聊天 id 记在 chat_metadata.main_chat） */
  function branchParentId() {
    try {
      const ctx = getCtx();
      const md = ctx && ctx.chatMetadata;
      const p = md && md.main_chat;
      return (typeof p === 'string' && p) ? p : null;
    } catch (e) { return null; }
  }
  /** 镜像解析失败时的现场隔离（与本地 load 解析失败同规格，防下次保存冲掉唯一证据） */
  function quarantineMirror(cid, raw) {
    try {
      const key = storageKey(cid) + '_corrupt_' + clockNow('store.mirrorCorrupt');
      mainWin.localStorage.setItem(key, raw);
      return key;
    } catch (e) { return null; }
  }
  /** miss 回落：把镜像那份救回本地。仅分支才落盘（writeVerified），并记完整归因。 */
  function loadFromMirror(chatId) {
    const cid = chatId || getChatId();
    // 自动回落只对分支世界动手（ST 把母聊天记在 chat_metadata.main_chat）。
    // 同聊天空键由 chatcache.installPack / 用户显式 rescueFromMirror 负责，本函数不写盘。
    if (!branchParentId()) return null;
    const m = readChatMirror();
    if (m.err) {
      __loadStat.mirrorErrors++;
      __loadStat.lastError = 'mirror:' + String((m.err && m.err.message) || m.err);
      WA.log('error', 'store.load：本地键为空且聊天镜像**读取失败**——无法判定这个世界是「空白新分支」还是「有一份存档没读出来」（本地键：' + storageKey(cid) + '）', m.err);
      return null;
    }
    if (m.absent) { __loadStat.mirrorMisses++; return null; }
    let st = null;
    try { st = JSON.parse(m.raw); }
    catch (pe) {
      __loadStat.mirrorErrors++;
      const qk = quarantineMirror(cid, m.raw);
      __loadStat.lastError = 'mirror-parse:' + String((pe && pe.message) || pe);
      WA.log('error', 'store.load：聊天镜像存在但**解析失败**（本次未采用；原文已隔离到 ' + (qk || '（隔离失败）')
        + '，本地键仍为空）', pe);
      return null;
    }
    const live = m.live || {};
    const from = live.chatId || null;
    const inherited = !!(from && from !== cid);
    // 命中即落盘：后续读取路径统一走 localStorage（不新造第二条真源）
    const w = writeVerified(storageKey(cid), m.raw);
    __loadStat.mirrorHits++;
    __lastMirror = {
      at: clockWall(), chatId: cid, fromChatId: from, inherited: inherited,
      branchParent: branchParentId(), rev: (typeof live.rev === 'number') ? live.rev : null,
      bytes: byteLen(m.raw), writtenBack: !!(w && w.ok), writeReason: (w && w.ok) ? null : ((w && w.reason) || 'unknown'),
      manual: false
    };
    __loadStat.lastMirror = __lastMirror;
    if (w && w.ok) {
      WA.log('warn', 'store.load：本地键为空，已从聊天镜像救回世界状态（' + Math.round(__lastMirror.bytes / 1024) + 'KB'
        + (inherited ? '，继承自聊天 ' + from : '') + '）——若这是新分支，世界不该归零，本份即其起点');
    } else {
      WA.log('error', 'store.load：聊天镜像已读到（' + Math.round(__lastMirror.bytes / 1024) + 'KB）但**写回本地失败**（'
        + __lastMirror.writeReason + '）——本次仍以镜像内容工作，刷新后会再次回落到镜像');
    }
    return st;
  }
  function recoveryKey(chatId) { return 'worldaxis_recovery_' + (chatId || getChatId()); }
  // v2.108.0 (plan-1 #18): bakKey / recoveredKey + repair accounting.
  // bakKey: fixed per-chat backup key (never grows). recoveredKey: success mark.
  // Both MUST live in their own family - see KEY_FAMILIES.recover note.
  function bakKey(chatId) { return 'worldaxis_state_' + (chatId || getChatId()) + '_bak'; }
  function recoveredKey(chatId) { return 'worldaxis_state_' + (chatId || getChatId()) + '_recovered'; }
  const __loadRepairStat = { attempts: 0, repaired: 0, failed: 0, last: null };
  // v2.108.0: backup-key observability. Counters are deliberately distinct:
  //   baks    = backup generations successfully WRITTEN (the L2 feeder worked)
  //   bakHits = times the L2 fallback actually RESCUED a broken state key
  //   bakBad  = the backup key was unreadable / unparseable / foreign-shaped / unwritable
  //   marks   = `_recovered` markers successfully written
  //   recovers/recoversStage = repair events (any stage) with the last one's attribution
  // Merging these would recreate exactly the defect this repo keeps treating: one number
  //   that cannot tell "never written" from "written but unreadable".
  const __recoverStat = { baks: 0, bakHits: 0, bakBad: 0, recovers: 0, marks: 0, lastAt: 0, lastKey: null, lastStage: null };
  // v2.108.0: per-chat "backup already refreshed this session" memo (see save() hook).
  const __bakDone = {};
  function noteRecover(o) {
    try {
      __recoverStat.recovers++; __recoverStat.lastAt = clockWall();
      __recoverStat.lastKey = (o && o.key) || null; __recoverStat.lastStage = (o && o.stage) || null;
    } catch (e) {}
  }
  function writeRecoverMark(chatId, stage, droppedChars) {
    try {
      const w = writeVerified(recoveredKey(chatId), JSON.stringify({ at: clockNow('store.recovered'), stage: stage, droppedChars: droppedChars || 0 }));
      if (w && w.ok) __recoverStat.marks++;
      return !!(w && w.ok);
    } catch (e) { return false; }
  }
  /**
   * v2.108.0 (plan-1 #18) L1: truncate to the last complete object.
   *
   * Why first: the dominant failure shape of a half-written / quota-clipped /
   * GC-reaped state key is tail loss with an intact head. So the prefix up to the
   * last `}` is very likely a complete older save - repairing it needs no guessing.
   *
   * Two conditions, both required:
   *   1) the prefix parses into an OBJECT (not array/scalar);
   *   2) it LOOKS LIKE a world save (has schemaVersion, or an object meta) - otherwise an
   *      unrelated-but-valid JSON fragment would be resurrected as "the world", which is
   *      worse than zeroing: the user would believe the world survived.
   * Returns { ok, state, filled, conflicts, droppedChars } or null (hand off to L2).
   */
  function truncateToLastComplete(raw) {
    const s = String(raw == null ? '' : raw);
    if (!s) return null;
    let i = s.lastIndexOf('}');
    let hops = 0;
    const hasOwn = Object.prototype.hasOwnProperty;
    while (i > 0 && hops < 64) {
      const cand = s.slice(0, i + 1);
      try {
        const obj = JSON.parse(cand);
        if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
          const worldLike = hasOwn.call(obj, 'schemaVersion') || (obj.meta && typeof obj.meta === 'object');
          if (worldLike) {
            const r = ensureShape(obj, defaultWorldState());
            return { ok: true, stage: 'L1-truncate', state: obj, filled: r.filled, conflicts: r.conflicts, droppedChars: s.length - cand.length };
          }
          return null;
        }
      } catch (e) { /* still incomplete - step back one `}` */ }
      i = s.lastIndexOf('}', i - 1);
      hops++;
    }
    return null;
  }
  /**
   * v2.108.0 (plan-1 #18) L2: backup key `worldaxis_state_<chat>_bak`.
   *
   * Attribution must stay distinct from L1: L1 is the HEAD of this same payload,
   * L2 is a DIFFERENT payload (an independent, possibly older save). Diagnostics
   * must be able to say which one came back.
   *
   * Read failure and parse failure stay separate (repo rule: unreadable != absent):
   * a read failure goes to the read ledger bucket `recoverBak`, while a bad/foreign
   * parse only bumps __recoverStat.bakBad - neither counts as a successful repair.
   */
  function tryBackupRepair(chatId) {
    const key = bakKey(chatId);
    let bakRaw = null, bakErr = null;
    try { bakRaw = mainWin.localStorage.getItem(key); } catch (e) { bakRaw = null; bakErr = e; }
    if (bakErr) noteStoreReadFail('recoverBak', key, bakErr);
    if (!bakRaw) return null;
    let bObj = null;
    try { bObj = JSON.parse(bakRaw); } catch (e) { bObj = null; }
    const hasOwn = Object.prototype.hasOwnProperty;
    if (bObj && typeof bObj === 'object' && !Array.isArray(bObj)
        && (hasOwn.call(bObj, 'schemaVersion') || (bObj.meta && typeof bObj.meta === 'object'))) {
      const r = ensureShape(bObj, defaultWorldState());
      __recoverStat.bakHits++;
      return { ok: true, stage: 'L2-backup', state: bObj, filled: r.filled, conflicts: r.conflicts, droppedChars: 0 };
    }
    __recoverStat.bakBad++;
    return null;
  }
  /** Three-stage entry: L1 -> L2 -> null (L3 = caller falls back to defaultWorldState). */
  function tryRepair(raw, chatId) {
    const l1 = truncateToLastComplete(raw);
    if (l1) return l1;
    return tryBackupRepair(chatId);
  }
  /**
   * v2.108.0 (plan-1 #18) L2 feeder: write a fallback generation.
   *
   * Accepts either a live payload object or an already-serialized string -- save()
   *   has just serialized the state for the main key, so re-serializing it here would
   *   burn a second full stringify of a tens-of-KB payload for nothing.
   * Counters live here so "the fallback was never written" and "the fallback was written
   *   but could not be read back" stay distinguishable on the observability surface.
   * Never throws: the backup is auxiliary and must not be able to break a save.
   * @returns {boolean} whether the fallback generation is verified on disk
   */
  function writeBackup(chatId, payload) {
    try {
      const str = (typeof payload === 'string') ? payload : JSON.stringify(payload);
      const w = writeVerified(bakKey(chatId), str);
      if (w && w.ok) { __recoverStat.baks++; return true; }
      __recoverStat.bakBad++;
      return false;
    } catch (e) { try { __recoverStat.bakBad++; } catch (e2) {} return false; }
  }

  let memCache = {}; // 内存态（当前聊天的权威副本）
  // v2.113.0（计划一 A1）：**已确认落盘**的内存代 + 提交语义的落点。
  //   为什么必须有它：`memCache` 此前只回答「内存里现在是哪一份」，不回答「这一份到底写进去了没有」。
  //   于是「批退出落盘失败」与「批提交成功」在内存上完全不可分辨——未确认的候选留在 `memCache` 里，
  //   等下一次普通保存顺带落盘（E1 现场）。`__committed` 只在**写后读回校验通过**的那条路径上推进。
  //   不变式：`memCache !== __committed` ⇒ 本次会话存在未确认落盘的改动（可判定的错误态）。
  let __committed = memCache;

  /** v2.113.0：把内存态退回最后一个**已确认落盘**的代。绝不猜测内容，退不回去就如实返回 false。 */
  function rollbackMemory() {
    try {
      if (memCache === __committed) return true;      // 已是已确认态：无需退回，也不是「退不回去」
      if (__committed) { memCache = __committed; return true; }
    } catch (e) {}
    return false;
  }

  /**
   * v2.113.0（计划一 A1）：**变更之前**的授权检查（唯一会对内部写路径说「不」的检查点）。
   *   门控（缺省全关，行为与 v2.112.0 逐字一致）：
   *     · 已在事务中 → 关：提交延迟给最外层，最外层才是「变更之前」；
   *     · 未显式登记当前使用者 → 关：本仓主场景是单机，「有权限表 ⇒ 拦一切写」是灾难
   *       （permissions 文件头登记的同一条边界）；
   *     · 跨纪元僵尸批 → 关：那条路径由 v0.1.35 的 `stale` 分支逐字把住，字节不动。
   *   开启时同样**绝不抛**：闸门自身异常一律放行（与 permissions 的 fail-open 同纪律）。
   *   返回 `null` = 放行；非 null = 拒收体（不执行 mutator、不替换内存）。
   */
  function gateBeforeChange(opts) {
    try {
      // `atCommit:true` 是**提交点**的调用形态：此刻栈上恰好只应有本事务自己的 draft，
      //   而「已在事务中 ⇒ 关」那条规则是为了避免内层重复设闸（内层会被嵌套分支提前接管）。
      //   不区分这两个位置就是一个真缺陷：提交前复检会在自己的 draft 上短路成「放行」，
      //   于是它虽然写着、永不生效（专锁 B11 用它做反向证据：变更中登记的无权限使用者未被拦下）。
      if (!(opts && opts.atCommit) && __tx.length) return null;
      if (__batch.depth > 0 && __batch.orphaned) return null;
      if (!WA.permissions || typeof WA.permissions.gate !== 'function') return null;
      // 刻意**不**预读 `permissions.currentUser()` 做短路：闸门自己已经把「没人登记当前使用者」
      //   单独计到 `gateStat().off`，再读一次当前使用者会开出同一条决策的第二个读数口
      //   （本仓点名过的「同一件事两个真源」）。放行与否只由 `gate()` 回答。
      return WA.permissions.gate('write');
    } catch (e) { return null; }
  }
  /**
   * v2.124.0（P5）：**删除之前**的授权检查（唯一会对受控删除说「不」的检查点）。
   *
   *   治的病（计划书 P5 的字面目标**早已达成**，真实缺口在另一侧）：
   *     计划书原文写「`core/store.transact` 前置点接 `permissions` 判定」，但 `gateBeforeChange`
   *     自 v2.113.0 起已接在 `transact` 的两处（变更前 / 提交前）与 `save()` 一处，三处参数
   *     **一律是 `'write'`**；而 `permissions.ACTIONS` 里的 `delete` 位在全库**零消费** ——
   *     删除出口一个闸门都没过（`permissions.gate` 的 `required` 还被硬编码成 `'write'`，
   *     连按位判定都做不到）。也就是说：**改得动世界的写被拦了，删得掉世界的删没被拦**。
   *
   *   为什么落在这里（而不是在 store 外面另设一道）：
   *     · `removeVerified` 是受控删除的**唯一实现**，5 个内部调用点（冲突现场轮转 / 巡视自动
   *       回收 / dropConflict / sweepStaleKeys / dropQuarantine）与 4 个对外消费方（workflow
   *       resetHistory / render clearUninjectLedger / index clearEventLog 两键）**全部**经它 ——
   *       闸门长在这里，全部下游一并覆盖，且**不新增任何裸删除点**（G14 门禁只允许本文件里
   *       恰好 1 处裸 `localStorage.removeItem`，出口外新加删除点会同时打红正反两条断言）。
   *     · 与 `gateBeforeChange` 逐字同纪律：**缺省放行**（无当前使用者 = 单机主场景）、
   *       **闸门自身异常一律放行**（fail-open）——否则「审计失败」会升级成「删不掉用户的存档」，
   *       而清理策略正是最需要「删不掉也别崩」的那条路径。
   *     · 刻意**不**预读 `permissions.currentUser()` 做短路：闸门自己已经把「没人登记当前使用者」
   *       单独计到 `gateStat().off`，再读一次会开出同一条决策的第二个读数口
   *       （`gateBeforeChange` 里登记过的同一条裁决）。
   *   返回值：`null` = 放行；非 null = 拒收体（不执行任何删除、不记账）。
   *   边界（如实登记，不假装更宽）：`evict.array` 型数组收缩与 `dropRecoveryPoint` 的
   *   `splice + setItem` 改写式删除都是**写路径**（它们真写盘），由 `write` 位覆盖，
   *   不在本闸门面上。
   */
  function gateDelete() {
    try {
      if (!WA.permissions || typeof WA.permissions.gate !== 'function') return null;
      return WA.permissions.gate('delete');
    } catch (e) { return null; }
  }
  // ── v2.211.0(优化 Q1)· 启动完整性闸门(唯一真源)────────────────────────────
  // 【它治的病】本仓此前的形态是「加载失败 = 记一条 error 日志 + 把名字列进 WA.loadFailures」,
  //   然后 `init()` 照常往下走:store 初始化、拦截器安装、UI 挂载全部照做。
  //   而写路径(`transact` / `save`)此前对「谁的代码在跑」一无所知 —— 于是
  //   「core/commit.js 没装上」「core/permissions.js 没装上」的运行时里,任何引擎的写调用
  //   都只在**它自己**那层失败,彼此无关地各写一半。用户看到的是「某些功能行为怪」,
  //   而不是「你的扩展没装全」。
  //   真实触发面不止网络:扩展目录被部分同步、清理工具删掉一两个文件、用户手动改过目录
  //   —— 这些都不会让浏览器报错,只会让某个模块静默缺席。
  // 【为什么闸门在 store 里而不是入口文件】判定要能被执行得起来的上下文驱动。
  //   `tests/run.js` 的装载面**刻意不含 index.js**(入口文件靠切片取 loadScript 段),
  //   把「关键键表 + 判定」放 index.js 会让它结构上不可见证 —— 而一个不可见证的安全判据,
  //   与本仓反复点名的「躺在磁盘上的文件」是同一种东西。故:定义与闸门在此(唯一真源),
  //   index.js 只**转出**(供诊断/面板消费),并把装载面才知道的信息(失败表)喂进来。
  // 【关键模块表】判据不是「哪些模块重要」(那种表必然越写越长),而是**写入路径的依赖面**:
  //   · 什么时候算数 —— core/clock.js(决策时间单一出口)
  //   · 进来的东西怎么过边界 —— core/input-guard.js / core/settings-bus.js(设置读口)
  //   · 允不允许写 —— core/permissions.js
  //   · 写了能不能退、能不能原子提交 —— core/commit.js / core/interceptor.js(写拦截)
  //   刻意**不含**任何 engines/*:引擎缺席是「某块玩法没起」,应当如实报缺、读侧照常,
  //   而不是把整台机器的写全锁死(那会把一次局部故障升级成「用户存档不可用」)。
  //   本表的长度是有意的:六个,每一项都必须是**写入链路上被真正调用**的口。
  const LOAD_CRITICAL = [
    'core/clock.js', 'core/input-guard.js', 'core/settings-bus.js',
    'core/permissions.js', 'core/commit.js', 'core/interceptor.js'
  ];
  /**
   * 装载面失败表读口。三态,**不许把三态压成两态**:
   *   · present:false —— 装载面根本不在这套运行时里(无头测试壳 / TH 脚本按需加载)。
   *     此时完整性闸门**不适用**,放行;把它当「未知 ⇒ 拒写」会让本仓全部无头回归当场不可用,
   *     而那正是「一个判据把自己的测试环境判死」这类形态。
   *   · present:true, rels:数组 —— 入口把失败表投影到了 `WA.__loadFailed`(真源仍是入口
   *     `__loaderState.failed`,投影由入口在每次变更后同步)。
   *   · present:true, rels:null —— 入口在场却没写投影(init 还没跑到 / 投影被外部清掉)。
   *     这是**不可知**,故收紧:按「六个关键模块都没被证实装载」处理。
   *   为什么 present 的判据是这两个口而不是 `WA.loadScript`:后者在测试壳里也会被装上,
   *   拿它当「入口在场」会把无头回归读成「入口在场且表未知」⇒ 全量写路径被锁死。
   */
  function loaderFailureRels() {
    const hasEntryFace = (typeof WA.loaderStatus === 'function') || Array.isArray(WA.__loadFailed);
    if (!hasEntryFace) return { present: false, rels: [] };
    if (Array.isArray(WA.__loadFailed)) return { present: true, rels: WA.__loadFailed.slice() };
    // loaderStatus calls integrity(), which re-enters this reader.
    // Read the raw failure map when the projection is not yet published.
    const raw = WA.__loaderState && WA.__loaderState.failed;
    if (raw && typeof raw.keys === 'function') {
      try { return { present: true, rels: Array.from(raw.keys()) }; } catch (e) {}
    }
    return { present: true, rels: null };
  }
  /** 完整性缺口:applicable(闸门是否适用)/ known(失败表是否可读)/ missing(关键模块缺失项)。 */
  function loadGap() {
    const f = loaderFailureRels();
    if (!f.present) return { applicable: false, known: true, missing: [] };
    if (f.rels === null) return { applicable: true, known: false, missing: LOAD_CRITICAL.slice() };
    const seen = {};
    f.rels.forEach(function (r) { if (typeof r === 'string' && r) seen[r] = true; });
    return { applicable: true, known: true, missing: LOAD_CRITICAL.filter(function (r) { return seen[r] === true; }) };
  }
  /**
   * 写侧闸门。`null` = 放行;非 null = 拒收体(不产生候选、不落盘、不改内存)。
   *   两条纪律:
   *   1 **只挡写**。读、诊断、导出、恢复入口一律不受影响 —— 用户至少要能把现状读出来、
   *     把缺的文件补上;把整台机器锁死就把一次局部故障升级成了「存档不可用」。
   *   2 **闸门自身异常一律放行(fail-open)**。与 permissions 闸门同一条裁决,理由也是同一条:
   *     不能让「审计失败」升级成「用户的存档写不进去」。区别是这里额外记一笔日志,
   *     免得放行变成静默(本仓治过的「静默降级」形态)。
   *   拒收码 `load-integrity` 是**新增码**:新增即须在拒收码门禁里显式归属(见证 / 死表),
   *   本批用真 API 把它跑出来作见证(见 tests/q1-load-integrity-v2211.js)。
   */
  function gateLoadIntegrity() {
    try {
      const g = loadGap();
      if (!g.applicable || !g.missing.length) return null;
      return { ok: false, reason: 'load-integrity', missing: g.missing.slice(), critical: LOAD_CRITICAL.length,
        known: g.known,
        note: '关键模块未装载(' + g.missing.join('、') + '):本次世界写**未发生**。'
          + '读与诊断不受影响;先把文件补上,再用入口的 WA.loadRetry(rel) 重试装载' };
    } catch (e) {
      try { WA.log('error', '启动完整性闸门自身异常 ⇒ 本次放行(fail-open,不因审计失败堵住写入)', e); } catch (e2) {}
      return null;
    }
  }

  // v0.1.31: 写合并——批作用域内 transact 只推进内存，批退出统一落盘一次
  let __epoch = 0; // v0.1.35: 聊天纪元——init()（含切聊天）自增，在飞批跨纪元即作废

  // ── v2.159.0（TP1/TP2/TP4）：异步归属票据 ──────────────────────────
  //   病（本轮探针实证两处）：`worldSeed.initPreview` 的待确认计划住在**模块级变量**里、
  //     不带目标聊天 —— 在 A 聊天预览、切到 B 聊天确认，B 会被装上 A 的预览结果。
  //     同族的还有一批「await 之后直接对当前 store 开事务」的引擎（摘要 / 主观记忆 / 档案 /
  //     分层记忆 / 舆情）：请求在 A 发出，响应回来时已经是 B，迟到结果照写进 B。
  //     两者的共同点是**结果落地时没有任何一处问过「这还是当初那个局吗」**。
  //   本原语只做这一件事：`claimAsync` 取票（记下取票时的聊天、聊天纪元与读集版本），
  //     `settleAsync` 在落地前复核。**票据不落盘** —— 它描述的是「请求飞在半空」这一瞬，
  //     不是世界事实（与 staleGuard 的快照同口径）。因此也不进 __BOUNDED_CAPS：
  //     那张表是 **world state 容量登记表**，而这里根本没有存档键（同 perfLedger.samples /
  //     tapeStore.vols 两条注释的理由）。上界由本文件的 CLAIM_CAP / CLAIM_TTL_MS 承担。
  //   与 `WA.staleGuard` 的分工：staleGuard 是**可开关的观测拦截**（默认关，让用户选
  //     「迟到结果一律作废」）；本原语是**正确性约束**，默认生效、不可关 —— 因为
  //     「A 的结果写进 B 的世界」在任何开关状态下都是错的，不该交给用户去选。
  //   判据分级（这一条决定默认行为，取舍写在这里，避免以后被读成漏判）：
  //     · 聊天 / 纪元不一致 ⇒ **默认拒收**（`foreign-chat` / `stale-epoch`）。
  //       这是本轮实证的缺陷形态，也是唯一不可能有正当用法的情形。
  //     · 读集版本变化 ⇒ **默认只记账不拒收**（`claimStat().lastRevChanged`），要严格的调用方
  //       传 `strictRev:true`。为什么不能默认拒收：一轮生成里多个引擎各自写回，摘要请求在
  //       after 链中途发出、回来时同一聊天的 stateRev 早已推进 —— 默认拒收会让所有异步摘要
  //       **永久饿死**，而「什么都没记」与「记了但被判过期」在读数上同形（本仓反复治理的形态）。
  //       `strictRev` 留给能证明独立性的调用（如 worldSeed 的「只装空世界」）。
  const __claims = {};
  // v2.159.0（TP2）：**在飞去重键** —— key → 票据号。答的是「同一份输入是不是已经有一次请求飞在半空」。
  //   为什么不能只靠「读集版本变了」兜：并发两次同范围请求各自 await，回来时两条都会过归属检查，
  //   于是同一段被压两遍 —— 两条回执都合法、两笔入账都成功，读数上看不出任何异常。
  const __claimKeys = {};
  let __claimSeq = 0;
  const __claimStat = { issued: 0, passed: 0, blocked: 0, expired: 0, lastReason: '', lastRevChanged: false, lastDepChanged: false, byReason: {} };
  const CLAIM_CAP = 64;
  const CLAIM_TTL_MS = 30 * 60 * 1000;
  function pruneClaims() {
    const now = clockWall();
    const keys = Object.keys(__claims);
    for (let i = 0; i < keys.length; i++) {
      const c = __claims[keys[i]];
      if (c && CLAIM_TTL_MS > 0 && now - c.at > CLAIM_TTL_MS) { delete __claims[keys[i]]; __claimStat.expired++; }
    }
    const ks = Object.keys(__claims);
    if (ks.length > CLAIM_CAP) {
      ks.sort(function (a, b) { return (__claims[a].at || 0) - (__claims[b].at || 0); });
      for (let i = 0; i < ks.length - CLAIM_CAP; i++) delete __claims[ks[i]];
    }
  }
  function claimBlock(reason, detail, extra) {
    __claimStat.blocked++; __claimStat.lastReason = reason;
    __claimStat.byReason[reason] = (__claimStat.byReason[reason] || 0) + 1;
    return Object.assign({ ok: false, reason: reason, detail: detail }, extra || {});
  }

  // ── v2.159.0（TP2）：依赖读面基座 ────────────────────────────────────
  //   病：TP2 要求调用方交出「这次写回依赖的那几格」的指纹，而**全库没有内容指纹函数**。
  //     现场已有的两个都是各自私有的弱化版：core/interceptor.js 的 `roundSig` 只取
  //     `mes.length`（同长度换内容 ⇒ 签名不变），engines/backstage.js 的
  //     `latestAnchor().hash` 只取「长度 + 末 32 字」（同末 32 字改开头 ⇒ 不变）。
  //     拿它们当依赖指纹，就会出现「依赖读面明明变了、指纹说没变」的**假放行** ——
  //     正是 TP2 点名要挡的那一类（结论建立在过期输入上，且读数上看不出来）。
  //   收口：指纹函数只住一处（与同文件的 `sameId` 同纪律：判据住一处，调用方只消费）。
  //     `floorSig` 的形态与 core/settle-guard.js 的结算签名**同构**（floor + swipe + 内容指纹），
  //     因为两者问的是同一个问题：「这一楼还是当初那一楼吗」。
  //   为什么住在 store 而不是新开一个 util：TP2 的消费者（summarizer / pmem / profile）
  //     本来就只依赖 store，挂在这里不给它们引入新依赖；而 settle-guard 带开关语义，
  //     不该被当工具库取用（取用会让「守卫关了」与「指纹不可用」两件事混成一件）。
  function fnv1a(str) {
    const s = String(str == null ? '' : str);
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = (h * 0x01000193) >>> 0; }
    return h.toString(36);
  }
  /** 楼层指纹 `floor_s{swipe}:{len}:{hash}`；无聊天 / 空聊天 ⇒ `no-chat`（与「有聊天」可分）。 */
  function floorSig() {
    const ctx = getCtx();
    const chat = ctx && ctx.chat;
    if (!chat || !chat.length) return 'no-chat';
    const idx = chat.length - 1;
    const m = chat[idx] || {};
    const mes = String(m.mes == null ? '' : m.mes);
    return idx + '_s' + (Number(m.swipe_id) || 0) + ':' + mes.length + ':' + fnv1a(mes);
  }
  /** 近期正文指纹：最近 n 楼逐条 `u|a + 长度 + 内容指纹`。同长度换内容、换滑动都能分辨。 */
  function recentSig(n) {
    const ctx = getCtx();
    const chat = (ctx && ctx.chat) || [];
    const k = Math.max(0, chat.length - (n || 4));
    const parts = [];
    for (let i = k; i < chat.length; i++) {
      const m = chat[i] || {};
      const mes = String(m.mes == null ? '' : m.mes);
      parts.push((m.is_user ? 'u' : 'a') + mes.length + ':' + fnv1a(mes));
    }
    return parts.join('|');
  }
  /** 人物行指纹：`id:名字` 清单（排序后）。改名、增人、删人都算变化。 */
  function peopleSig() {
    const s = memCache || {};
    const p = s.people || {};
    return Object.keys(p).sort().map(function (k) { return k + ':' + ((p[k] && p[k].name) || ''); }).join(',');
  }
  // v2.113.0（A1）：`lastFlush` 是**上一次批退出落盘的结论**（ok / reason / safe / at）。
  //   为什么必须进只读视图：止步于「写进去」的字段正是本仓反复点名的功能级失效
  //   （有写入方、零读者）——批落盘失败只在日志里出现一次，面板与诊断都看不到。
  // Only the outermost batch knows the flush result. Never await this inside its callback.
  let batchDone = null;
  let finishBatch = null;
  function batchCompletion() {
    if (!batchDone) batchDone = new Promise(resolve => { finishBatch = resolve; });
    return batchDone;
  }
  const __batch = { depth: 0, dirty: false, flushes: 0, lastFlushAt: 0, epoch: 0, orphaned: false, lastFlush: null };
  // depth 归零后 save 还要同步调用 beforeSave。守卫只随本次写入，不传给插件或镜像包装器。
  let flushingGuard = null;
  function acceptsBatch(guard) {
    try { return guard.epoch === __epoch && guard.check() === true; }
    catch (e) { WA.log('warn', '批提交复核失败', e); return false; }
  }
  function rejectBatchSave() {
    __saveStat.at = clockWall(); __saveStat.ok = false; __saveStat.reason = 'batch-cancelled'; __saveStat.failCount++;
    __saveStat.face = 'failed';
    return false;
  }
  // v0.1.33: 嵌套事务栈——非空时内层 transact 直接在最外层 draft 上修改，提交延迟到最外层
  const __tx = [];
  // v0.1.30: 事务计量——按提交状态聚合计数与耗时
  // v2.185.0（计划 O2）：nestedErrors / nestedAborted / nestedRolled / lastNested —— 嵌套路径的二级读数。
  //   为什么要有：嵌套中止此前与顶层中止**同形**（都进 aborted），于是「一个模块在别人的草稿里
  //   被拒了」这件事在诊断里根本看不见，而它正是半写的入口。lastNested 记最近一次嵌套失败
  //   （threw / aborted）与 `rolledBack`（内层写入是否已被保存点撤回）。
  const __txStat = { count: 0, ok: 0, errors: 0, aborted: 0, saveFailed: 0, batched: 0, deferred: 0, totalMs: 0, lastMs: 0, lastAt: 0, lastStatus: null, nestedErrors: 0, nestedAborted: 0, nestedRolled: 0, lastNested: null };
  function recTx(ms, status) {
    try {
      __txStat.count++; __txStat.totalMs += ms; __txStat.lastMs = ms; __txStat.lastAt = clockWall(); __txStat.lastStatus = status;
      if (status === 'ok') __txStat.ok++;
      else if (status === 'error') __txStat.errors++;
      else if (status === 'aborted') __txStat.aborted++;
      else if (status === 'save-failed') __txStat.saveFailed++;
      else if (status === 'ok-batched') { __txStat.ok++; __txStat.batched++; }
      else if (status === 'ok-deferred') { __txStat.deferred++; }
      // v2.185.0（计划 O2）：嵌套路径的两个新状态。**同时**累计顶层同名计数（向后兼容 ——
      //   嵌套中止仍计 aborted、嵌套抛错仍计 errors，v0.1.33 / v0.1.34 的冻结断言原样成立），
      //   另外细分到 nested* 二级字段，让「在别人草稿里被拒」这件事可被诊断出来。
      else if (status === 'nested-aborted') { __txStat.aborted++; __txStat.nestedAborted++; }
      else if (status === 'nested-error') { __txStat.errors++; __txStat.nestedErrors++; }
    } catch (e) {}
  }
  // v0.1.22: 保存观测——最近一次 save 的结果与失败归因（配额耗尽不再静默）
  const __saveStat = { at: 0, ok: null, bytes: 0, reason: null, failCount: 0, face: 'unknown' };
  // v2.229.0（拓展 N11）：**保存四态**（缝合来源：SevenDaysCal 3.9.0「失败不许显示成功」）。
  //   现场：save() 的**配额救援成功**路径把 ok 置 true 并返回 true —— 而那次落盘是
  //   **有损**的（为了腾空间删掉了若干可回收键）。读数面只有一个布尔，于是「干净落盘」与
  //   「丢了东西才落盘」长得一模一样（本仓反复治的两态不可分）。
  //   四态语义互斥、**不许压成两态**：
  //     saved       干净落盘：写后读回校验通过，且本次没有为了腾空间删任何键；
  //     partial     有损落盘：落盘成功，但过程中回收过键（见 rescueStat.lastRemoved）；
  //     unconfirmed 落盘**未被证实**：写后读回校验失败（磁盘副本与内存不一致）——
  //                 **不许**读成成功，也不许读成失败（它确实不知道）；
  //     failed      落盘失败：闸门拦下 / 权限拒绝 / 插件拦下 / 配额救援失败 / 抛错。
  //   unknown = 本次会话还没保存过（与「失败」是两件事，不合并）。
  const SAVE_FACES = ['saved', 'partial', 'unconfirmed', 'failed'];
  const SAVE_FACE_NOTE = {
    saved: '干净落盘（写后读回校验通过，本次未回收任何键）',
    partial: '有损落盘（为腾空间回收过可回收键：落盘成功，但丢了东西）',
    unconfirmed: '落盘未被证实（写后读回校验失败：磁盘副本与内存不一致）',
    failed: '落盘失败（本次世界写未发生）',
    unknown: '本次会话尚未保存过'
  };
  // v0.3.0: 隔离现场处置审计（只读观测 + 恢复/丢弃动作留痕）
  const __quarantineStat = { restores: 0, drops: 0, lastRestoreAt: 0, lastDropAt: 0, lastKey: null };
  // v0.3.0: 配额救援审计——save 遇配额耗尽时的自动回收与重试结果
  // v0.4.0: lastOk = 「当前态」信号（最近一次救援是否成功），与累积 failed 分离——
  // 健康分只看当前态，否则历史一次配额失败会把健康分永久压低（与 integrity 同类裁决）。
  const __rescueStat = { attempts: 0, recovered: 0, failed: 0, lastFreedBytes: 0, lastAt: 0, lastRemoved: 0, lastOk: null, lastFailAt: 0 };
  // v0.4.0: 写入完整性审计——写后读回校验（检测静默截断/丢弃写入）
  // v0.4.0: lastOk/lastFailAt = 「当前态」信号（最近一次写后校验结果），
  // 与 writes/verified/mismatches 等「历史经历」计数分离——
  // 健康分只看当前态，否则一次瞬时毒化会把健康分永久压低（误报警）。
  const __integrityStat = { writes: 0, verified: 0, mismatches: 0, retried: 0, recoveredByRetry: 0, lastAt: 0, lastReason: null, lastOk: null, lastFailAt: 0 };
  // v2.10.0: 读侧计量（与 __integrityStat 的**写侧**、v2.9.0 的 __removeStat **删侧**构成三面）。
  //   现场：`keyBytes` 的 `catch (e) { return 0 }` 把「读失败」吞成「0 字节」——于是容量体检里
  //   「这个键是空的」与「这个键读不出来」长得一模一样；实测该路径的读失败会让 `totalBytes`
  //   少算、让 `sweepStaleKeys` 判不出体积、让面板报出一份**偏小**的占用表，而用户照着它清理
  //   永远清不出空间（与 v2.9.0 修掉的「删除计数虚高」是同一类「结论不实」）。
  const __readStat = { readFailed: 0, lastReadFail: null, bySource: { bytes: 0, activity: 0, enumerate: 0 } };
  /**
   * v2.10.0: 存储层读失败记账的**单一实现**——与 settings-bus 的 noteReadFail、
   *   noteFail（写侧）/ noteRemoveFail（删侧）同规格：一处实现、一处自增、一处归因。
   *   为什么必须单一实现：本仓库的写侧与删侧都因为「各点各写一份」漏过路径（写侧漏四条、
   *   删侧被包在空 catch 里），读侧若不收口必然重演——而读侧的漏点恰恰是最难发现的，
   *   因为读失败**不会产生任何可见症状**，它只让结论悄悄失真。
   *   语义：永不抛（记账本身不得打断读取）。
   * @param {string} source 来源（bytes / activity / enumerate）
   * @param {string} key 涉及的键（枚举失败用 '(enumerate)'）
   * @param {*} err 原始错误
   */
  function noteStoreReadFail(source, key, err) {
    try {
      const src = source || 'bytes';
      __readStat.readFailed++;
      __readStat.bySource[src] = (__readStat.bySource[src] || 0) + 1;
      __readStat.lastReadFail = { key: key, source: src, at: clockWall(), error: String((err && err.message) || err).slice(0, 120) };
    } catch (e) { /* 记账失败不影响读取 */ }
  }
  // ── v2.9.0: 删除侧完整性计量 ─────────────────────────────────
  // 背景（本版命题）：写入侧自 v0.4.0 就有 writeVerified（写后读回逐字符比对 + 一次重试），
  //   而**删除侧完全没有对应物**——全库 13 处 localStorage.removeItem 直调，清完之后谁也不复核
  //   「键是不是真的没了」。而删除与写入在失败模式上并不对称：写入失败通常至少能抛配额错，
  //   删除失败则可能**静默无效**（键仍在、无异常），此时清理策略会报「已释放 N 字节」而磁盘
  //   一个字节都没释放，用户按提示继续清理却永远清不出空间。
  //   判据与 writeVerified 同规格：删完立刻读回，仍能读到即视为**这次删除没有发生**。
  // v2.124.0（P5）：新增 `denied` —— 「被权限拦下」与「删不掉」是两件事，混在一个 failed 里
  //   会让用户照着「删不掉」去查存储权限，而真相是「当前使用者没有 delete 位」。
  //   它是**当次调用**即返回的形态（闸门在最前面），故不进 attempts —— attempts 的口径是
  //   「真的去碰了存储的受控删除次数」，被拦下的那次一个字节都没碰。
  const __removeStat = { attempts: 0, removed: 0, failed: 0, verified: 0, staged: 0, denied: 0, lastDenied: null, lastKey: null, lastAt: 0, lastReason: null };
  /**
   * v2.9.0: 受控删除（唯一实现）——删除后读回复核，失败分类留痕。
   *
   * 语义：与 writeVerified 对齐但不重试。理由：写入毒化常可被「立刻重写一遍」自愈，
   *   而删除失败（键仍在）重试同一动作通常无效——问题在存储层而非时序。故只如实报告。
   * @param {string} key
   * @returns {{ok:boolean, removed:boolean, reason:string|null}}
   *   removed=true 表示「本次调用确实把键删掉了」；键本来就不存在时 ok=true 但 removed=false。
   */
  function removeVerified(key) {
    // v2.124.0（P5）：**删除出口闸门**——受控删除的唯一入口，闸门站在最前面。
    //   放在 `attempts++` **之前**：被拦下的那次没有碰过存储，把它计进 attempts 会让
    //   「受控删除尝试 N 次」这个读数虚高（与 v2.9.0「删不掉不得计入 removes」同一条纪律）。
    //   放在 `lastKey/lastAt` **之前**：被拦下时用 `lastDenied` 点名，而不是污染 `lastKey`
    //   ——否则面板的「最近一次受控删除」会指向一次**根本没发生**的删除。
    const __deny = gateDelete();
    if (__deny) {
      __removeStat.denied++;
      __removeStat.lastDenied = { key: key, at: clockWall(), user: __deny.user || null,
        required: __deny.required || 'delete', reason: __deny.reason || 'permission-denied' };
      __removeStat.lastReason = 'permission-denied';
      return { ok: false, removed: false, reason: 'permission-denied', denied: true,
        required: __deny.required || 'delete', user: __deny.user || null };
    }
    __removeStat.attempts++;
    __removeStat.lastKey = key;
    __removeStat.lastAt = clockWall();
    // v2.9.0（当前态口径）: 与 settings-bus 的 rmRemove 同规格——每次调用先清「最近一次结果」，
    //   使维持健康分的判据是当前态而非历史累计（见 v0.4.0 的 lastOk/lastFailAt 裁决）。
    __removeStat.lastReason = null;
    let existed = false;
    // v2.11.0: 本行已是「读失败 ⇒ 结论为失败」的诚实实现，但**没有进读侧台账**——
    //   消费端 readStat() 看不到它，诊断只能从 removeStat 的 lastReason 间接猜。
    //   同一件事（一次失败的读取）必须只有一个记账入口。
    try { const cur = mainWin.localStorage.getItem(key); existed = (cur !== null && cur !== undefined); }
    catch (e) {
      noteStoreReadFail('verify', key, e);
      __removeStat.failed++; __removeStat.lastReason = 'read-failed';
      return { ok: false, removed: false, reason: 'read-failed' };
    }
    if (!existed) { __removeStat.verified++; return { ok: true, removed: false, reason: 'absent' }; }
    try { mainWin.localStorage.removeItem(key); }
    catch (e) { __removeStat.failed++; __removeStat.lastReason = 'remove-threw'; return { ok: false, removed: false, reason: 'remove-threw' }; }
    let back = null, backReadErr = null;
    try { back = mainWin.localStorage.getItem(key); } catch (e) { back = null; backReadErr = e; }
    if (backReadErr) {
      // v2.10.0: 删后复核失败（复核本身就是一次读取）**不能**与「键仍在」共用同一个结论——
      //   前者要查存储可读性，后者要查删除权限/策略。此前后者还会被当成 staged-still-present
      //   推进「静默无效删除」的计数与健康分扣分（归因不实）。
      noteStoreReadFail('verify', key, backReadErr);
      __removeStat.failed++; __removeStat.lastReason = 'readback-failed';
      return { ok: false, removed: false, reason: 'readback-failed' };
    }
    if (back !== null && back !== undefined) {
      // 静默无效：removeItem 没抛错，但键还在。这是删除侧最危险的形态——调用方会以为清掉了。
      __removeStat.staged++; __removeStat.failed++; __removeStat.lastReason = 'staged-still-present';
      return { ok: false, removed: false, reason: 'staged-still-present' };
    }
    __removeStat.removed++; __removeStat.verified++; __removeStat.lastReason = null;
    return { ok: true, removed: true, reason: null };
  }
  // ── v0.5.0: 多实例并发防护 ──────────────────────────────────
  // 背景：localStorage 为多标签页共享；两个窗口同时推进同一聊天时，后写会静默覆盖前写，
  // 且 save 返回 true、无任何告警——用户数轮进度永久丢失却无从察觉。
  // 对策：① 每次写入打上「写入者 + 全局单调序号」；② 写入前比对磁盘序号与本实例上次所见，
  //      不一致即判定「他实例已写过且本次将覆盖其改动」→ 先把对方 payload 存为冲突隔离键（不丢数据），
  //      再写入自己的版本，并计数/告警/进健康分。
  // 说明：浏览器 localStorage 无 CAS/锁原语，故不阻塞写入（阻塞会毁掉可用性），
  //      改为「覆盖前先保全 + 事后可观测 + 提供冲突现场出口」。
  const CONFLICT_KEEP = 3;   // 每聊天保留最近 N 个冲突现场
  let __conflictSeq = 0;
  // 键名必须唯一：仅用 Date.now() 时，同毫秒内的多次冲突会共用同一键 → 现场互相覆盖
  // （先发生的冲突被静默丢弃，与「不静默丢数据」的初衷相悖）。故追加单调序号。
  function conflictKey(chatId, ts) { return 'worldaxis_conflict_' + (chatId || getChatId()) + '_' + ts + '_' + (++__conflictSeq); }
  const __conflictStat = { detected: 0, quarantined: 0, lastAt: 0, lastChat: null, lastLostBytes: 0, lastKeptKey: null };
  let __writerId = null;      // 本实例标识（惰性生成，会话级稳定）
  let __lastConflict = null;  // 最近一次 save 检出的冲突（只读观测用）
  // v0.5.0: 跨实例实时感知——他实例写入本聊天 state 键时立即记录（不等本实例下次 save）
  const __externalWrite = { count: 0, lastAt: 0, lastKey: null, lastRev: 0, lastWriter: null, staleSince: 0 };
  let __storageHookInstalled = false;
  /** 判断某键是否为「本实例关心的聊天」的状态键 */
  function keyChatId(key) {
    const c = classifyKey(key);
    if (!c || !c.chat) return null;
    if (c.family === 'state' || c.family === 'stateDerived') return c.chat;
    return null;
  }
  function installStorageHook() {
    if (__storageHookInstalled) return;
    try {
      if (!mainWin.addEventListener) return;
      mainWin.addEventListener('storage', function (e) {
        try {
          if (!e || !e.key) return;
          const chat = keyChatId(e.key);
          if (!chat) return;
          // 只关心当前聊天的状态键（其他聊天落盘不影响本实例内存态）
          if (chat !== getChatId()) return;
          let rev = 0, writer = null;
          try {
            const st = JSON.parse(e.newValue || 'null');
            if (st && st.meta) { rev = st.meta.stateRev || 0; writer = st.meta.writer || null; }
          } catch (err) {}
          // 自己的写入不会产生 storage 事件；若 writer 与本实例相同则视为误触发（mock/兼容场景）
          if (writer && writer === __writerId) return;
          __externalWrite.count++;
          __externalWrite.lastAt = clockWall();
          __externalWrite.lastKey = e.key;
          __externalWrite.lastRev = rev;
          __externalWrite.lastWriter = writer;
          __externalWrite.staleSince = __externalWrite.staleSince || clockWall();
          WA.log('warn', '检测到另一实例更新了当前聊天的世界状态（序号 ' + rev + '）：'
            + '本窗口内存态可能已落后——继续推进会覆盖对方进度。建议刷新页面以载入最新状态'
            + '（若已覆盖，诊断面板「冲突现场」保留了对方快照）');
        } catch (err) {}
      });
      __storageHookInstalled = true;
    } catch (e) {}
  }
  let __writeSeq = 0;         // 本实例写入序号
  let __seenRev = 0;          // 本实例上次见到/写入的全局 stateRev（用于检出他方写入）
  function writerId() {
    if (__writerId) {
      // v0.5.0: 键被外部清除（清站点数据/配额回收）时重建——否则标识在存储侧永久消失
      // v2.10.0: 读失败同样归因——此前空 catch 吞掉，「标识被外部清除」与「读不出来」不可分辨。
      try { if (mainWin.localStorage.getItem('worldaxis_writer_id') !== __writerId) mainWin.localStorage.setItem('worldaxis_writer_id', __writerId); }
      catch (e) { noteStoreReadFail('writerId', 'worldaxis_writer_id', e); }
      return __writerId;
    }
    try {
      let w = mainWin.localStorage.getItem('worldaxis_writer_id');
      if (!w) {
        w = WA.rand.id('w', 6, 'writer');
        mainWin.localStorage.setItem('worldaxis_writer_id', w);
      }
      __writerId = w;
    } catch (e) { noteStoreReadFail('writerId', 'worldaxis_writer_id', e); __writerId = WA.rand.id('w-mem-', 6, 'writer'); }
    return __writerId;
  }
  /**
   * 读取磁盘上某聊天的 stateRev。
   * v2.10.0（逆向审计自纠）: 返回值改为结构化 `{ ok, rev }`。此前读失败与「键不存在」
   *   都返回 0，于是并发检测里 `dRev > __seenRev` 恒不成立——**多实例覆盖会静默发生**
   *   （用户数轮进度被另一个窗口覆盖而无任何告警），这比本版命题本身更严重，故当版修掉：
   *   读失败必须与「磁盘上确实没有」可分辨，且失败进读侧台账（诊断/健康分可见）。
   * @returns {{ok:boolean, rev:number, error?:*}}
   */
  function diskRev(chatId) {
    try {
      const raw = mainWin.localStorage.getItem(storageKey(chatId));
      if (!raw) return { ok: true, rev: 0 };
      const st = JSON.parse(raw);
      return { ok: true, rev: (st && st.meta && typeof st.meta.stateRev === 'number') ? st.meta.stateRev : 0 };
    } catch (e) {
      // 解析失败与读取抛错都算「磁盘序号不可知」——两者都不该被当成 rev=0 参与冲突判定。
      noteStoreReadFail('diskRev', String(chatId || ''), e);
      return { ok: false, rev: 0, error: e };
    }
  }
  /** 保全他实例 payload 为冲突现场（不覆盖已有同名键） */
  function quarantineConflict(chatId, disc, mine) {
    const ts = clockNow('store.conflict');
    const key = conflictKey(chatId, ts);
    let bytes = 0;
    try {
      bytes = byteLen(disc);
      mainWin.localStorage.setItem(key, disc);
      __conflictStat.quarantined++;
      __conflictStat.lastKeptKey = key;
      __conflictStat.lastLostBytes = bytes;
      // 环形保留
      let all = [];
      try {
        const ls = mainWin.localStorage;
        for (let i = 0; i < ls.length; i++) {
          const k = ls.key(i);
          if (k && k.indexOf('worldaxis_conflict_' + chatId + '_') === 0) all.push(k);
        }
      } catch (e) {}
      // 排序：先按时间戳段（第 4 段）再按序号段（第 5 段）——字符串序天然满足
      all.sort(function (a, b) {
        const pa = a.split('_'), pb = b.split('_');
        const ta = parseInt(pa[pa.length - 2], 10) || 0, tb = parseInt(pb[pb.length - 2], 10) || 0;
        if (ta !== tb) return ta - tb;
        return (parseInt(pa[pa.length - 1], 10) || 0) - (parseInt(pb[pb.length - 1], 10) || 0);
      });
      while (all.length > CONFLICT_KEEP) {
        // v2.9.0: 走受控删除并复核——此前裸调 + `catch(e){}`，删不掉时轮转静默失效
        //   （冲突现场会无限累积直到配额耗尽，而日志里什么都没有）。
        const r0 = removeVerified(all.shift());
        if (!r0.ok && WA.log) WA.log('warn', '并发冲突现场轮转：删除失败（' + r0.reason + '）——现场可能持续累积', null);
      }
    } catch (e) {
      // 保全失败绝不能阻断写入（否则一撞配额就写不进去）——如实留痕
      WA.log('warn', '并发冲突现场保全失败（空间不足？）：他实例改动可能被覆盖', e);
      return null;
    }
    return { key: key, bytes: bytes };
  }

  // v0.4.0: 自动治理巡视状态——上次巡视签名（防重复告警）+ 历次自动动作审计
  let __maintainSig = '';
  const __maintainStat = { scans: 0, lastAt: 0, lastScore: 100, lastLevel: 'ok', autoApplies: 0, lastAutoFreedKeys: 0, lastAutoFreedBytes: 0 };
  // v2.1.0: 巡视消费游标——工作流失败台账的**单调序号**（本轮末尾才推进）。
  //   ① 不能复用 __maintainStat.lastAt：它在巡视开头就被刷新，用它当 since 会把
  //      游标推成本轮开始时刻，使「上轮结束 → 本轮开始」窗口内的失败被永久漏检；
  //   ② 也不能用时间戳游标：毫秒同刻的失败会被下一轮重复计入，且系统时钟回拨
  //      （NTP 校时）会让游标回退、已发生的失败静默漏报。
  //   -1 = 尚未建立基线：首轮巡视只建立游标、不追溯存量失败（沿用 v1.9.0 存量不追溯原则）。
  let __lastPatrolSeq = -1;
  // v1.9.0: 世界逻辑瑕疵基线——载入期存量记为基线不扣分（避免历史脏数据把健康分永久锁死），
  //   基线之上的新增才扣分；codes 为 error 级 code 集合签名，用于识别「量不变但劣化项易主」。
  const __logicBaseline = { codes: null };
  /** v2.0.0: 标记巡视采集节降级（失败节不静默——否则 signals 归零伪装成健康） */
  function markDegraded(section, err) {
    try {
      __maintainDegraded.sections.push({ section: section, at: clockWall(), msg: String(err && (err.message || err)).slice(0, 120) });
      if (__maintainDegraded.sections.length > 12) __maintainDegraded.sections.splice(0, __maintainDegraded.sections.length - 12);
      __maintainDegraded.lastAt = clockWall(); __maintainDegraded.total++;
    } catch (e) { /* 台账自身失败不得影响巡视 */ }
  }
  // v1.9.0: 引擎故障观测快照（errorLog 巡视间增量 + 逻辑瑕疵计量），经 maintainStat() 透出
  const __faultWatch = { total: 0, recent: 0, recentCodes: [], logicErrors: 0, logicWarns: 0, logicNewErrors: 0, scansWithFault: 0, cursor: null, primed: false, primedAt: 0 };
  // v2.0.0: 巡视自身降级台账——采集节抛错即记录（此前裸 catch 使「巡视半瞎」与「一切正常」不可区分）
  const __maintainDegraded = { sections: [], lastAt: 0, total: 0 };
  // v0.1.38: 加载观测——状态键损坏时隔离原始 payload 而非静默丢弃
  const __loadStat = { loads: 0, hits: 0, misses: 0, errors: 0, healed: 0, shapeConflicts: 0, lastFix: { filled: 0, conflicts: 0, at: 0 }, lastError: null, lastAt: 0,
    // v2.30.0（分支世界不归零）: 镜像回落计量——「本地键空、但聊天镜像里躺着一份完整存档」此前
    //   完全不可观测：load() 只读 localStorage，miss 即返回 null，调用方拿到 defaultWorldState()。
    //   ST 建分支会**整份复制 chat_metadata**（镜像随分支走），而 `worldaxis_state_<新chatId>` 是新键、
    //   必然为空 ⇒ 新分支＝活世界当场归零，而镜像里那份存档无人读取。三个计数回答三件事：
    //     mirrorHits   = 本次确实从镜像救回了世界（带 from/rev/bytes 证据）
    //     mirrorMisses = 镜像里也没有（真·空白分支，归零是正确行为）
    //     mirrorErrors = 镜像在/可能在上，但**读不出来或解析不了**（绝不与「没有」同形）
    mirrorHits: 0, mirrorMisses: 0, mirrorErrors: 0, lastMirror: null,
    // v2.162.0（TP7）：未来档拒收的可见面——「拒收了」与「没迁移」绝不可同形（后者静默）。
    //   为什么必须有独立字段：migrateRefused 是**累计计数**，而 lastRefused 带 from/current/at，
    //   诊断要答得出「哪一份档、对哪一版代码、什么时候」。只有计数时两次拒收之间无法区分。
    migrateRefused: 0, lastRefused: null,
    // v2.553.0：**载入体检**（诊断先于治疗）。init() 的次序是 load → migrate → ensureShape，
    //   而 migrate 的第一行是 `Object.assign(defaultWorldState(), state)` —— 缺的键在这一步就被
    //   默认骨架**静默补齐**，ensureShape 随后什么也发现不了。实测（tests/load-audit-wire-v2553.js）：
    //   一份缺 30+ 键、含 1 处类型错、版本号 0 的旧档，载入后 lastFix.filled=0 / missingTotal=0
    //   —— 「这份档缺了哪几个键」**一个字都没有留下**，只有类型冲突那 1 处进了 shapeConflicts。
    //   所以体检必须跑在 migrate **之前**：治过之后再量，量到的永远是「健康」。
    lastAudit: null };
  // v2.553.0：载入体检告警的指纹（同一结论只报一次；理由见 init 里的调用点注释）。
  let __lastAuditSig = '';
  // v2.30.0: 镜像命中台账（最近一次回落的完整归因，UI/诊断据此说「这份世界从哪来」）
  let __lastMirror = null;
  // v0.1.46: 版本链迁移步注册表（fromVersion -> fn(state)）
  const __migrations = {};
  let __keyHygieneScanSig = null;    // v0.1.54: 上次 dry-run 扫描的清理计划指纹（纯指纹幂等：变化才告警，同指纹静默）
  // ── v0.1.51: 存储键卫生（key hygiene）────────────────────────
  // worldaxis_* 键空间分类：state/recovery/diagnostic/corrupt/settings/wb/other
  const KEY_FAMILIES = {
    state: /^worldaxis_state_(?!.+_(?:syncrev|corrupt_\d+)$)(.+)$/,
    // v0.2.3: state 派生键（同聊天的附属槽位，非独立聊天）——chatcache 同步修订号等
    stateDerived: /^worldaxis_state_(.+)_(syncrev)$/,
    recovery: /^worldaxis_recovery_(.+)$/,
    diag_eventLog: /^worldaxis_event_log_(.+)$/,
    diag_errorLog: /^worldaxis_error_log_(.+)$/,
    diag_wfHistory: /^worldaxis_wf_history_(.+)$/,
    diag_uninjectLedger: /^worldaxis_uninject_ledger_(.+)$/,
    // v0.5.0: 冲突现场键（另一实例被覆盖前的 payload）——key = worldaxis_conflict_<chat>_<ts>_<seq>
    conflict: /^worldaxis_conflict_(.+)_(\d+)_(\d+)$/,
    // v0.5.0: 本实例写入者标识（全局单键，非聊天隔离）
    writerId: /^worldaxis_writer_id$/,
    corrupt: /^worldaxis_state_(.+)_corrupt_(\d+)$/,
    corruptSettings: /^worldaxis_(?!state_)([a-z_0-9]+)_corrupt_\d+$/,
    wb: /^worldaxis_wb_selection_(.+)$/,
    // v2.108.0 (plan-1 #18): repair leftovers (backup save / recovery mark).
    // Why a SEPARATE family, not corrupt: corrupt has two hard count assertions
    //   (tests/run.js `families.corrupt === 9` and `=== 7`, pinning "7 hosts + 2
    //   current-chat copies" and the post-sweep value). Repair keys inside corrupt
    //   would make those two assertions drift with "did this session repair anything"
    //   -- yet what they pin is SWEEP semantics, which repair activity must not pollute.
    // Why not the state family: `worldaxis_state_<chat>_bak` would be swallowed by the
    //   state regex as "another chat named <chat>_bak" -- inflating `chats`, and letting
    //   that key take part in sweep/verifyAll as SOMEONE ELSE'S SAVE (real consequence:
    //   sweep believes a foreign chat exists, so that chat's recovery snapshot stops
    //   being classed orphan).
    recover: /^worldaxis_state_(.+)_(bak|recovered)$/,
    // v2.132.0（O19）: 跨会话轮转游标（life 的「这一轮从谁开始」）。
    //   为什么要单列一个家族，而不是让它落进兜底的 settingsUnregistered：
    //     ① 那个桶的语义是「**设置**家族里没人认领的幽灵键」（面板体检视图逐字显示
    //        「未登记设置 N」），而本键**根本不是设置**——它是进程记忆（见 engines/life.js
    //        的 TURN_KEY 注释：刻意不进世界存档）。混进去等于把一件进程态的事报成用户配置。
    //     ② sweepStaleKeys 对 settingsUnregistered 的口径是「默认保留，ghostSettings:true
    //        才纳入候选」——本键与那个出口的语义也不匹配（它既不该被当成幽灵设置清掉，
    //        也不该出现在「幽灵设置」的候选清单里）。
    //   与 v2.108.0 的 recover 家族同一裁决逻辑：单列是为了**不让它污染既有计数面**
    //     （`families.settingsUnregistered` 是面板与断言都读的读数，不得被新键悄悄加一）。
    lifeTurn: /^worldaxis_life_turn_v1$/,
    // v2.156.0（SP1）：每聊天的「真实活动基准」键（engines/playtime.js 的 DATA_KEY）。
    //   与 lifeTurn 同一裁决（见上）：它既**不是设置**、也**不是存档本体**——
    //   单列是为了不让它污染既有计数面（`families.settingsUnregistered` 是面板与断言
    //   都读的读数，不得被新键悄悄加一）。
    playtime: /^worldaxis_playtime_v1$/,
    // v2.381.0（收口）：engines/channel-probe.js 的渠道探针**账本**键。
    //   注意它**不是**该模块的设置键 —— 设置键是 `worldaxis_channel_probe_settings_v1`
    //   （已随 __REG 登记，走 settings 家族）。LEDGER_KEY 记的是「历次探针抽到的题干/判分」，
    //   属进程侧观测记忆：不进世界存档、不是用户配置。
    //   为什么要单列而不是让它落进兜底的 settingsUnregistered：
    //     ① 那个桶的面板语义是「**设置**家族里没人认领的幽灵键」（体检视图逐字显示
    //        「未登记设置 N」）。把一份探针账本报成「用户配置有问题」是错的归因。
    //     ② sweepStaleKeys 对 settingsUnregistered 的口径是「默认保留，ghostSettings:true
    //        才纳入候选清理」；本键真正该守的不变量是「账本可以丢（探针会重建），
    //        但绝不该被当成幽灵设置列在用户面前」。
    //   与 lifeTurn / playtime 同一裁决逻辑：单列是为了**不让它污染既有计数面**。
    channelProbe: /^worldaxis_channel_probe_ledger_v1$/,
    // v2.381.0（收口）：engines/inline-tags.js 的解析统计键（命中/畸形计数）。
    //   该模块**没有**设置键（不可配置，纯解析器），故本键 `worldaxis_inline_tags_v1`
    //   是它唯一的落盘点 —— 一份可丢可重建的运行时统计。
    //   同 lifeTurn / playtime / channelProbe 裁决：单列，不污染 settingsUnregistered。
    inlineTags: /^worldaxis_inline_tags_v1$/
  };
    // v2.5.0: 删除 `settingsSettings` 硬编码白名单。原因（实测口径）：
    //   ① 它是「12 个设置键」的第二份真源，必然漂移——实查已漏掉 calendar_settings_v1 与
    //      horizon_settings_v1 两个既存键（后者正是 v2.3.0 新加的）；
    //   ② 它唯一的产物标记 `settings: true` **全库无人消费**——classifyKey 的调用方只读
    //      `.family/.chat/.kind/.quarantine`，而白名单外的键走兜底 `return { family:'settings' }`
    //      **结果完全一致**。即：删掉它不改变任何行为，只消除一份会过期的副本。
    //   ③ 真源在 `WA.__settingsRegs`（各模块自持登记），需要「这个键是不是设置」时应查登记表，
    //      而不是维护第十三条清单。
  function classifyKey(key) {
    // v2.79.0（第十三面续 · 输入边界）：键必须先真的是字符串。
    //   此前 key=null/undefined/数字/对象/日期全会抛 TypeError（key.match is not a function）——
    //   实测 23 种坏输入里 19 种抛出。抛出的后果不止「报错」：调用方大多是扫描
    //   localStorage 的巡检路径（sweep 垃圾回收、体积审计、孤儿盘点），一个抛会把
    //   **整轮巡检**打断，于是「巡检没查出问题」与「巡检没跑完」在读数上不可分。
    //   非法键不属「未知家族」，而是「根本不可能是本扩展的键」：单列 invalid，一眼可辨。
    if (typeof key !== 'string' || !key) return { family: 'invalid', chat: null };
    let m;
    // v0.2.3: 隔离键必须保留 chat 归属——否则「当前聊天的键永不被清理」不变量对隔离副本失效
    // （当前聊天唯一幸存的可恢复现场被 sweep 当溢出删除），且隔离聊天的 recovery 快照被判孤儿删除
    // v0.5.0: 冲突现场与写入者标识须先于 state 判定（否则 worldaxis_conflict_* 不会被识别）
    if ((m = key.match(KEY_FAMILIES.conflict))) return { family: 'conflict', chat: m[1], at: parseInt(m[2], 10) || 0, seq: parseInt(m[3], 10) || 0 };
    if (KEY_FAMILIES.writerId.test(key)) return { family: 'writerId', chat: null };
    if ((m = key.match(KEY_FAMILIES.corrupt))) return { family: 'corrupt', chat: m[1], quarantine: 'state' };
    if (KEY_FAMILIES.corruptSettings.test(key)) return { family: 'corrupt', chat: null, quarantine: 'settings' };
    if ((m = key.match(KEY_FAMILIES.stateDerived))) return { family: 'stateDerived', kind: m[2], chat: m[1] };
    // v2.108.0 (plan-1 #18): repair leftovers MUST be classified BEFORE state --
    //   `worldaxis_state_X_bak` DOES satisfy the state regex (its negative lookahead
    //   only excludes syncrev / corrupt_\d+), so a later check would be swallowed.
    if ((m = key.match(KEY_FAMILIES.recover))) return { family: 'recover', chat: m[1], kind: m[2] };
    // v2.132.0（O19）: 必须在 settings 兜底**之前**判定——否则本键会落进
    //   settingsUnregistered（面板体检视图的「未登记设置」桶），把一件进程记忆报成用户配置。
    if (KEY_FAMILIES.lifeTurn.test(key)) return { family: 'lifeTurn', chat: null };
    // v2.156.0（SP1）：同上——必须在 settings 兜底**之前**判定，否则活动基准键
    //   会落进 settingsUnregistered，把一件进程侧记忆报成用户配置。
    if (KEY_FAMILIES.playtime.test(key)) return { family: 'playtime', chat: null };
    // v2.381.0（收口）：同上——必须在 settings 兜底**之前**判定，否则探针账本/
    //   内联标签统计会被报成「未登记设置」（面板体检视图里变成两条假告警）。
    if (KEY_FAMILIES.channelProbe.test(key)) return { family: 'channelProbe', chat: null };
    if (KEY_FAMILIES.inlineTags.test(key)) return { family: 'inlineTags', chat: null };
    if ((m = key.match(KEY_FAMILIES.state))) return { family: 'state', chat: m[1] };
    if ((m = key.match(KEY_FAMILIES.recovery))) return { family: 'recovery', chat: m[1] };
    if ((m = key.match(KEY_FAMILIES.diag_eventLog))) return { family: 'diagnostic', kind: 'event_log', chat: m[1] };
    if ((m = key.match(KEY_FAMILIES.diag_errorLog))) return { family: 'diagnostic', kind: 'error_log', chat: m[1] };
    if ((m = key.match(KEY_FAMILIES.diag_wfHistory))) return { family: 'diagnostic', kind: 'wf_history', chat: m[1] };
    if ((m = key.match(KEY_FAMILIES.diag_uninjectLedger))) return { family: 'diagnostic', kind: 'uninject_ledger', chat: m[1] };
    if ((m = key.match(KEY_FAMILIES.wb))) return { family: 'wb', chat: m[1] };
    // v2.5.0: 键卫生——settings 家族细分 `settings`(已登记) / `settingsUnregistered`(幽灵设置)。
    //   细分让「设置键 xx 个」不再把「功能已删除、却永久留在用户磁盘上的旧键」算成用户配置：
    //   后者此前**无人负责**——登记表管不到（从未登记），sweepStaleKeys 也管不到
    //   （白名单外的键一律兜底成 settings 家族，而 settings 家族「永不清理」）。
    //   实证：worldaxis_director_tags_v1 由 v0.1.0 写入、v0.2.0 功能移除，此后永久滞留。
    if (KEY_FAMILIES.wb.test(key)) return { family: 'wb', chat: key.match(KEY_FAMILIES.wb)[1] };
    if (isRegisteredSettingsKey(key)) return { family: 'settings', chat: null };
    return { family: 'settingsUnregistered', chat: null };
  }
  /**
   * v2.5.0: 该键是否在 settingsBus 登记表内（= 仍是本扩展在用的设置键）。
   *   真源是 `WA.__settingsRegs`（各模块自持），而非本文件的键名清单——
   *   此前那份硬编码白名单既漏了 calendar/horizon 两键，产物标记也无人消费，已删。
   */
  function isRegisteredSettingsKey(key) {
    try {
      const regs = WA.__settingsRegs || [];
      for (let i = 0; i < regs.length; i++) {
        if (regs[i] && regs[i].key === key) return true;
      }
    } catch (e) { /* 登记表不可用 → 保守视为未登记（只影响归类与诊断，不影响清理） */ }
    return false;
  }
  function listWorldAxisKeys() {
    const ls = mainWin.localStorage;
    const out = [];
    try {
      const n = typeof ls.length === 'number' ? ls.length : 0;
      for (let i = 0; i < n; i++) {
        const k = ls.key(i);
        if (typeof k === 'string' && k.indexOf('worldaxis_') === 0) out.push(k);
      }
    } catch (e) {
      // v2.10.0: 枚举失败回落空清单 —— 后果是**全部键都看不见**（体积 0、无孤儿、无可回收），
      //   而面板会照样报出一份「存储很干净」的结论。这是比单键读失败更严重的失真，必须归因。
      noteStoreReadFail('enumerate', '(enumerate)', e);
    }
    return out;
  }
  function keyBytes(key) {
    // v2.10.0: 读失败必须与「值就是空」可分辨——此前两者都返回 0。
    //   返回 0 的语义保持不变（不破坏容量表结构），但故障进 __readStat 并且调用方
    //   （storageStat）会把它计入 `readFailedKeys`，让「这份占用表是否可信」可判定。
    try { return byteLen(mainWin.localStorage.getItem(key) || ''); }
    catch (e) { noteStoreReadFail('bytes', key, e); return 0; }
  }
  /** 聊天活跃时间：读 state 键 payload 的 meta.updatedAt（无 state 键/解析失败回退 0 = 最冷） */
  function chatActivityAt(chat) {
    try {
      const raw = mainWin.localStorage.getItem('worldaxis_state_' + chat);
      if (!raw) return 0;
      const st = JSON.parse(raw);
      return (st && st.meta && typeof st.meta.updatedAt === 'number') ? st.meta.updatedAt : 0;
    } catch (e) {
      // v2.10.0: 读失败回落 0 = 「最冷」→ 该聊天的诊断键会被判为可回收。
      //   这是**破坏性后果**（读失败可能诱发误回收），必须与「确实没有 state 键」区分开归因。
      noteStoreReadFail('activity', 'worldaxis_state_' + chat, e);
      return 0;
    }
  }
  // v0.1.47: 最近一次 migrate 的报告（观测层承载，不写进 state，避免污染持久 payload）
  let __migrateReport = null;
  // v2.162.0（TP7）：未来档拒收计数（与 __migrateReport.refused 同源，供 loadStat 直读）
  function classifySaveError(e) {
    const name = (e && e.name) || '';
    const msg = String((e && e.message) || e);
    if (name === 'QuotaExceededError' || name === 'NS_ERROR_DOM_QUOTA_REACHED' || /quota|exceed|full/i.test(msg)) return 'quota';
    return 'error';
  }
  /**
   * v0.4.0: 写后读回校验——setItem 不抛错 ≠ 数据真的落盘。
   * 移动端浏览器/SillyTavern 在配额临界、写入毒化、后台回收等情况下可能静默截断或丢弃写入。
   * 此处写后立刻读回并逐字符比对，不一致则重试一次；两次都不一致 → 如实报告失败（不再假装成功）。
   * 返回 { ok, verified, retried, reason }
   */
  function writeVerified(key, payload) {
    __integrityStat.writes++;
    for (let attempt = 0; attempt < 2; attempt++) {
      try { mainWin.localStorage.setItem(key, payload); }
      catch (e) { __integrityStat.lastOk = false; __integrityStat.lastFailAt = clockWall(); return { ok: false, verified: false, retried: attempt > 0, reason: 'write', error: e }; }
      let back = null, backReadErr = null;
      try { back = mainWin.localStorage.getItem(key); } catch (e) { back = null; backReadErr = e; }
      // v2.10.0: 写后读回校验的「读」本身也会失败——此前与「读回内容不匹配」混成一个形态
      //   （missing-after-write），归因不实会把用户引向「写入被截断」而实际是读取被拒。
      if (backReadErr) noteStoreReadFail('verify', key, backReadErr);
      if (back === payload) {
        if (attempt > 0) { __integrityStat.retried++; __integrityStat.recoveredByRetry++; }
        __integrityStat.verified++; __integrityStat.lastAt = clockWall();
        __integrityStat.lastOk = true;   // 当前态：最近一次写入校验通过（含重试自愈）
        return { ok: true, verified: true, retried: attempt > 0, reason: null };
      }
      // 读回不一致：磁盘上的副本不是我们写的东西
      __integrityStat.mismatches++; __integrityStat.lastAt = clockWall();
      __integrityStat.lastReason = backReadErr ? 'readback-failed'
        : back === null ? 'missing-after-write'
          : (typeof back === 'string' && typeof payload === 'string' && back.length !== payload.length) ? 'length-mismatch' : 'content-mismatch';
      if (attempt === 0) continue;   // 重试一次（瞬时写入毒化/回收常可自愈）
    }
    __integrityStat.lastOk = false; __integrityStat.lastFailAt = clockWall();   // 当前态：最近一次写入校验失败
    return { ok: false, verified: false, retried: true, reason: 'verify' };
  }
  function byteLen(s) {
    try {
      if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
      return s.length * 3; // 中文兜底估算（UTF-8 最多 3 字节）
    } catch (e) { return s.length * 3; }
  }

  // v0.1.44: 有界容器登记表——path -> { cap: 裁剪后长度硬上限, site: 源码裁剪点 }
  // v2.13.0: 口径已换。原先注释写「tests/run.js 会反查源码」——那条**源码正则反查**
  //   只能证明字面量出现过，证明不了「运行时真按这个 cap 裁」（cap 改成变量、走函数、
  //   或同一容器第二个写入方各自裁剪，正则一概看不出来）。现由挤出侧单一出口接管：
  //   站点表 core/evict.js SITES 是可执行的 cap 真源，门禁做**运行时声明即执行实测**；
  //   本登记表保留为「体检/漂移检测」口径，与站点表逐键对账。
  /**
   * v0.1.45: 结构自愈——按默认状态递归补齐「缺失的嵌套字段」。
   * 背景：migrate() 是浅合并（Object.assign），旧存档整体替换顶层键后，
   *      后续版本新增的嵌套字段（memory.l0-l3 等）不会被补齐；而引擎侧
   *      存在 draft.memory.l1.push(...) 这类无守卫写入，会抛错并被 transact
   *      的 catch 吞成 {ok:false} —— 表现为「记忆巩固每轮静默丢失」且永不自愈
   *      （旧存档 schemaVersion 已等于当前值，根本不会走 migrate 分支）。
   * 语义：只填 undefined 的空位，绝不覆盖任何已有值；类型不符时保留原值。
   */
  // v2.524.0（OPV27-8）：sink/prefix 为可选第三四参——**只用于体检**，不传时行为与旧版逐字相同。
  //   为什么要 sink：此前 ensured 补齐只回一个 filled 计数，「补了哪几个键」不可见。
  //   老档导入时用户只能看到「载入状态缺失 N 个字段」这句总数，查不到缺的是 spatialTopology
  //   还是 memory.l3 —— 补是补了，但补的是什么、谁该写它、补齐了会影响哪块读数，一概不可查。
  function ensureShape(target, fresh, sink, prefix) {
    let filled = 0, conflicts = 0;
    if (!target || typeof target !== 'object' || Array.isArray(target)) return { state: target, filled: 0, conflicts: 0 };
    Object.keys(fresh || {}).forEach(function (k) {
      const dv = fresh[k], tv = target[k];
      const path = prefix ? (prefix + '.' + k) : k;
      if (tv === undefined) {
        try { target[k] = JSON.parse(JSON.stringify(dv)); } catch (e) { target[k] = dv; }
        filled++;
        if (sink) {
          const dArr0 = Array.isArray(dv);
          const dObj0 = dv !== null && typeof dv === 'object' && !dArr0;
          sink.push({ path: path, kind: dArr0 ? 'array' : (dObj0 ? 'object' : 'value') });
        }
        return;
      }
      const dArr = Array.isArray(dv), tArr = Array.isArray(tv);
      const dObj = dv !== null && typeof dv === 'object' && !dArr;
      const tObj = tv !== null && typeof tv === 'object' && !tArr;
      if (dObj && tObj) {
        const sub = ensureShape(tv, dv, sink, path);
        filled += sub.filled; conflicts += sub.conflicts;
        return;
      }
      // 仅当默认期望容器（对象/数组）而实测不是，才算污染；
      // 默认为 null 的字段（lastInjection/worldPulse 等）运行时变对象属正常演进，不判冲突
      if ((dObj || dArr) && !(tObj || tArr)) conflicts++;
    });
    return { state: target, filled: filled, conflicts: conflicts };
  }
  const __BOUNDED_CAPS = {
    // v2.669.0（R372 收口）：V44 八台纯函数引擎没有 items 容器 —— 与骨架侧同批撤除 8 条登记，
    //   checked 精确值回到 296（多算的 8 条 = 脚手架残留，没有写入方也没有挤出方）。
    'memoryWear.items': { cap: 'per-call', kind: 'object', site: 'memory-wear.js remember() 超限挤最旧' },   // 2.648.0（EXV37-12）
    'memeContagion.memes': { cap: 'per-call', kind: 'object', site: 'meme-contagion.js seed() 超限挤最旧' },   // 2.648.0（EXV37-11）
    'injuryState.items': { cap: 200, kind: 'object', site: 'injury-state.js trim()' },   // 2.524.0: OPV29-25 脚手架生成
    'haulRisk.items': { cap: 'per-call', kind: 'object', site: 'haul-risk.js trim()' },   // 2.524.0: OPV29-25 脚手架生成
    'insolvency.items': { cap: 200, kind: 'object', site: 'insolvency.js trim()' },   // 2.524.0: OPV29-25 脚手架生成
    'bargainSession.items': { cap: 200, kind: 'object', site: 'bargain-session.js trim()' },   // 2.524.0: OPV29-25 脚手架生成
    'pursuitChain.items': { cap: 200, kind: 'object', site: 'pursuit-chain.js trim()' },   // 2.524.0: OPV29-25 脚手架生成
    'institutionRepair.items': { cap: 200, kind: 'object', site: 'institution-repair.js trim()' },   // 2.524.0: OPV29-25 脚手架生成
    'schismSeats.items': { cap: 'per-call', kind: 'object', site: 'schism-seats.js trim()' },   // 2.524.0: OPV29-25 脚手架生成
    'beastWill.items': { cap: 200, kind: 'object', site: 'beast-will.js trim()' },   // 2.524.0: OPV29-25 脚手架生成
    'inheritanceEvent.items': { cap: 200, kind: 'object', site: 'inheritance-event.js trim()' },   // 2.524.0: OPV29-25 脚手架生成
    'affectionDecay.items': { cap: 200, kind: 'object', site: 'affection-decay.js trim()' },   // 2.524.0: OPV29-25 脚手架生成
    'rxTrendLog.items': { cap: 200, kind: 'object', site: 'rx-trend-log.js trim()' },   // 2.524.0: OPV29-25 脚手架生成
    'trustRepair.items': { cap: 200, kind: 'object', site: 'trust-repair.js trim()' },   // 2.524.0: OPV29-25 脚手架生成
    'scheduleLoop.items': { cap: 200, kind: 'object', site: 'schedule-loop.js trim()' },   // 2.524.0: OPV29-25 脚手架生成
    // v2.524.0（OPV28）：治理面的五个数组键，全部有界；引擎内挤出与这里逐条对齐。
    productionQueue: { cap: 60, kind: 'array', site: 'narrative-preset.js cap()/drain()' },
    factQueue: { cap: 40, kind: 'array', site: 'story-rhythm.js release()' },
    ticketRing: { cap: 64, kind: 'array', site: 'world-loop-log.js ticket()（ticketKeep 上界 64）' },
    switchAudit: { cap: 128, kind: 'array', site: 'controllability.js switchNote()（auditKeep 上界 128）' },
    toneTrail: { cap: 10, kind: 'array', site: 'story-rhythm.js tone()（recentRounds 上界 10）' },
    // v2.524.0（S1 单列可开关项）：判定票环，与 outcome-dice.js 内 CAP 对齐。
    diceLog: { cap: 32, kind: 'array', site: 'outcome-dice.js resolve()（CAP 上界 32）' },
    diceSkills: { cap: 64, kind: 'object', site: 'outcome-dice.js setSkill()（SKILL_CAP 上界 64）' },
    identityLedger: { cap: 48, kind: 'object', site: 'identity-ledger.js capIt()（CAP 上界 48）' },
    addressForms: { cap: 64, kind: 'object', site: 'address-form.js capIt()（CAP 上界 64）' },
    aging: { cap: 48, kind: 'object', site: 'aging.js capIt()（CAP 上界 48）' },
    habitTells: { cap: 48, kind: 'object', site: 'habit-tell.js capIt()（CAP 上界 48）' },
    etiquette: { cap: 64, kind: 'object', site: 'etiquette.js capIt()（CAP 上界 64）' },
    etiquetteHits: { cap: 16, kind: 'array', site: 'etiquette.js pushHit()（HIT_CAP 上界 16）' },
    floorOrder: { cap: 24, kind: 'object', site: 'floor-order.js rank()/note()（CAP 上界 24）' },
    interruptCost: { cap: 24, kind: 'object', site: 'interrupt-cost.js capIt()（CAP 上界 24）' },
        quietRound: { cap: 12, kind: 'object', site: 'quiet-round.js HIST_CAP（历史上界 12）' },
    finale: { cap: 8, kind: 'object', site: 'finale.js HIST_CAP（历史上界 8）' },
    arcSettle: { cap: 8, kind: 'object', site: 'arc-settle.js capIt()（ARC_CAP 上界 8）' },
    looseEnds: { cap: 32, kind: 'object', site: 'loose-ends.js capIt()（CAP 上界 32）' },
    exitRites: { cap: 24, kind: 'object', site: 'exit-rite.js capIt()（CAP 上界 24）' },
    pastLife: { cap: 3, kind: 'object', site: 'past-life.js CAP（继承项上界 3）' },
    // v2.616.0（PLG-1）：楼层规划记录。写侧自裁剪（环形，超出 cap 丢最旧并如实报 evicted），
    //   cap 与 engine 的 DEF.cap 同源 —— 两处不一致会让「登记的上界」与「真裁剪点」打架。
    directorPlanLog: { cap: 48, kind: 'array', site: 'director-plan-log.js note()（自裁剪环形，超出丢最旧并报 evicted）' },
    // v2.618.0（V30 读者面 EXV30-1~9）：九台读者面引擎各自的单一 store 键。
    //   九台全部 enabled:false 默认、关闭时零写入；开启后均为自裁剪环形
    //   （超出 cap 丢最旧并如实报 evicted），cap 与引擎 DEF.cap 逐字对齐。
    //   键名与引擎的 STORE_KEY 逐字对齐，写侧一律经 store.transact。
    readerMemory: { cap: 96, kind: 'array', site: 'reader-memory.js note()/touch()（自裁剪环形，超出丢最旧并报 evicted）' },
    readerLoad: { cap: 40, kind: 'array', site: 'reader-load.js record()（自裁剪环形，超出丢最旧并报 evicted）' },
    readerAttention: { cap: 24, kind: 'array', site: 'reader-attention.js score()/record()（自裁剪环形，超出丢最旧并报 evicted）' },
    recallCue: { cap: 3, kind: 'object', site: 'recall-cue.js require_()（最新摘要仅 at/count/keys 三字段，keys 至多 8 项）' },
    jargonDebt: { cap: 200, kind: 'array', site: 'jargon-debt.js note()/debtOf()（自裁剪环形，超出丢最旧并报 evicted）' },
    threadVisibility: { cap: 32, kind: 'array', site: 'thread-visibility.js observe()（自裁剪环形，超出丢最旧并报 evicted）' },
    rewardLag: { cap: 24, kind: 'array', site: 'reward-lag.js note()（同键更新，超出丢最旧并报 evicted）' },
    pacingFatigue: { cap: 40, kind: 'array', site: 'pacing-fatigue.js record()（自裁剪环形，超出丢最旧并报 evicted）' },
    readerConfusion: { cap: 40, kind: 'array', site: 'reader-confusion.js switchTo()（切换行 + seen 行混存，超出丢最旧并报 evicted）' },
    readerInjectTier: { cap: 40, kind: 'array', site: 'reader-inject-tier.js record()（自裁剪环形，超出丢最旧并报 evicted）' },
    // v2.623.0（V35 玩家面 EXV35-1~17）：十七个玩家簿记键，全部自裁剪环形；
    //   cap 与各引擎 DEF.maxRows 逐字对齐（改一处不改另一处 = 登记上界与真裁剪点打架）。
    playerNote: { cap: 80, kind: 'array', site: 'player-note.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerTodo: { cap: 60, kind: 'array', site: 'player-todo.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerWish: { cap: 40, kind: 'array', site: 'player-wish.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerClue: { cap: 60, kind: 'array', site: 'player-clue.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerGrudge: { cap: 40, kind: 'array', site: 'player-grudge.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerPraise: { cap: 40, kind: 'array', site: 'player-praise.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerQuestion: { cap: 40, kind: 'array', site: 'player-question.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerOath: { cap: 40, kind: 'array', site: 'player-oath.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerGift: { cap: 30, kind: 'array', site: 'player-gift.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerDebt: { cap: 40, kind: 'array', site: 'player-debt.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerSecret: { cap: 40, kind: 'array', site: 'player-secret.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerRumorHeard: { cap: 60, kind: 'array', site: 'player-rumor-heard.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerMood: { cap: 80, kind: 'array', site: 'player-mood.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerGoal: { cap: 20, kind: 'array', site: 'player-goal.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerMapNote: { cap: 60, kind: 'array', site: 'player-map-note.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerSupply: { cap: 60, kind: 'array', site: 'player-supply.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerSelfView: { cap: 40, kind: 'array', site: 'player-self-view.js add()（自裁剪环形，超出丢最旧并报 evicted）' },

    // ── v2.623.0（V36 玩家面 EXV36-1~14）：容量登记与各引擎 DEF.maxRows 逐字对齐 ──
    playerUnknowns: { cap: 60, kind: 'array', site: 'player-unknowns.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerUnspoken: { cap: 40, kind: 'array', site: 'player-unspoken.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerStake: { cap: 40, kind: 'array', site: 'player-stake.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerLeakMap: { cap: 40, kind: 'array', site: 'player-leak-map.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerWindow: { cap: 30, kind: 'array', site: 'player-window.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerLesson: { cap: 40, kind: 'array', site: 'player-lesson.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerTaboo: { cap: 40, kind: 'array', site: 'player-taboo.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerKeepsake: { cap: 30, kind: 'array', site: 'player-keepsake.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerSilence: { cap: 40, kind: 'array', site: 'player-silence.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerProvenance: { cap: 80, kind: 'array', site: 'player-provenance.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerTwoTell: { cap: 60, kind: 'array', site: 'player-two-tell.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerHypo: { cap: 40, kind: 'array', site: 'player-hypo.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerDeadline: { cap: 40, kind: 'array', site: 'player-deadline.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    playerEcho: { cap: 30, kind: 'array', site: 'player-echo.js add()（自裁剪环形，超出丢最旧并报 evicted）' },
    reputationAfter: { cap: 64, kind: 'object', site: 'reputation-after.js capIt()（CAP 上界 64）' },
    posthumous: { cap: 64, kind: 'object', site: 'posthumous.js capObj()（各路分桶：记忆 24/遗愿 24/翻案 16）' },
    livelihood: { cap: 64, kind: 'object', site: 'livelihood.js ENTRY_CAP（流水 32 笔 + 记恨/折算两份小表）' },
    worldBounds: { cap: 4, kind: 'object', site: 'world-bounds.js box()（只存暂停开关三项）' },
    'commodityCirculation.stockpiles': { cap: 128, kind: 'object', site: 'store.withOwnerState write capacity' },
    'commodityCirculation.debts': { cap: 50, kind: 'object', site: 'store.withOwnerState write capacity' },
    'commodityCirculation.blacklists': { cap: 128, kind: 'object', site: 'store.withOwnerState write capacity' },
    'somaticTrauma.wounds': { cap: 128, kind: 'object', site: 'store.withOwnerState write capacity' },
    'somaticTrauma.bloodLevels': { cap: 128, kind: 'object', site: 'store.withOwnerState write capacity' },
    'psycheDissociation.actors': { cap: 128, kind: 'object', site: 'store.withOwnerState write capacity' },
    'mobStampede.places': { cap: 128, kind: 'object', site: 'store.withOwnerState write capacity' },
    'geophysicalReshaping.ruptures': { cap: 128, kind: 'object', site: 'store.withOwnerState write capacity' },
    'geophysicalReshaping.hydrology': { cap: 128, kind: 'object', site: 'store.withOwnerState write capacity' },
    'artificeDegradation.items': { cap: 128, kind: 'object', site: 'store.withOwnerState write capacity' },
    'shadowCouncil.agents': { cap: 128, kind: 'object', site: 'store.withOwnerState write capacity' },
    'shadowCouncil.deadDrops': { cap: 128, kind: 'object', site: 'store.withOwnerState write capacity' },
    'dynasticLineage.clans': { cap: 128, kind: 'object', site: 'store.withOwnerState write capacity' },
    'dynasticLineage.members': { cap: 128, kind: 'object', site: 'store.withOwnerState write capacity' },
    'worldSingularity.epochHistory': { cap: 128, kind: 'array', site: 'store.withOwnerState write capacity' },
    'commodityCirculation.stockpiles.*': { cap: 64, kind: 'object', wildcard: true, site: 'store.withOwnerState write capacity' },
    'psycheDissociation.actors.*.triggers': { cap: 32, kind: 'array', wildcard: true, site: 'store.withOwnerState write capacity' },
    'shadowCouncil.deadDrops.*': { cap: 64, kind: 'array', wildcard: true, site: 'store.withOwnerState write capacity' },
    'dynasticLineage.clans.*.elders': { cap: 32, kind: 'array', wildcard: true, site: 'store.withOwnerState write capacity' },
    'dynasticLineage.clans.*.lineageTree': { cap: 128, kind: 'object', wildcard: true, site: 'store.withOwnerState write capacity' },
    'dynasticLineage.members.*.geneticMarkers': { cap: 32, kind: 'array', wildcard: true, site: 'store.withOwnerState write capacity' },
    'sceneIntent.records': { cap: 20, site: 'arc-phase.js evict.array(records, "sceneIntent.records")' },
    'periodicals.defs': { cap: 8, site: 'periodicals.js configure capacity guard' },
    'periodicals.issues': { cap: 48, site: 'periodicals.js evict.array' },
    'chronicle': { cap: 200, site: 'backstage.js slice(-200) + horizon.js CHRONICLE_CAP 同源（v1.3.0）' },
    'currents': { cap: 40, site: 'backstage.js slice(-40)' },
    'echoes': { cap: 40, site: 'backstage.js slice(-40)' },
    'consequences': { cap: 60, site: 'consequence-schedule.js due()' },
    'worldFacts': { cap: 100, site: 'backstage.js slice(-100)' },
    'consistency': { cap: 0, site: '当前无写入方' },
    'memory.l0': { cap: 20, site: 'memory.js slice(-CAP.l0)' },
    'memory.l1': { cap: 30, site: 'memory.js slice(-CAP.l1)' },
    'memory.l2': { cap: 40, site: 'memory.js slice(-CAP.l2)' },
    'memory.l3': { cap: 60, site: 'memory.js slice(-CAP.l3)' },
    'memory.facts': { cap: 100, site: 'memory.js slice(-CAP.facts)' },
    'memory.foreshadows': { cap: 30, site: 'memory.js slice(-CAP.foreshadows)' },
    'memory.pmem': { cap: 60, site: 'pmem.js CAP_TOTAL=60' },
    // v2.230.0（拓展 N12）：十枚新引擎的容器上限。
    //   ⚠ 本表与 core/evict.js 的 SITES 表**同名同值逐键对账**（G18）：
    //   任一侧单边增长，evict.array 会走 unknown-site 静默失败。
    'elsewhere.rows': { cap: 48, site: "elsewhere.js evict.array(rows, \"elsewhere.rows\")" },
    'livingWorld.characterStates': { cap: 48, kind: 'object', site: 'living-world.js WA.evict.object(characterStates, "livingWorld.characterStates")' },
    'livingWorld.encounters': { cap: 32, site: 'living-world.js evict.array(encounters, "livingWorld.encounters")' },
    'livingWorld.livingTraces': { cap: 32, site: 'living-world.js evict.array(livingTraces, "livingWorld.livingTraces")' },
    'livingWorld.npcMovements': { cap: 48, site: 'living-world.js evict.array(npcMovements, "livingWorld.npcMovements")' },
    'livingWorld.intersections': { cap: 32, site: 'living-world.js evict.array(intersections, "livingWorld.intersections")' },
    'livingWorld.epistemicGaps': { cap: 32, site: 'living-world.js evict.array(epistemicGaps, "livingWorld.epistemicGaps")' },
    'livingWorld.vignettes': { cap: 32, site: 'living-world.js evict.array(vignettes, "livingWorld.vignettes")' },
    'livingWorld.ripples': { cap: 32, site: 'living-world.js evict.array(ripples, "livingWorld.ripples")' },
    'livingWorld.relationalDebts': { cap: 48, site: 'living-world.js evict.array(relationalDebts, "livingWorld.relationalDebts")' },
    // v2.323.0: 退场角色生计与怪诞市井暗线容器上限
    'offstageLife.characters': { cap: 48, kind: 'object', site: 'offstage-life.js WA.evict.object(characters, "offstageLife.characters")' },
    'offstageLife.log': { cap: 32, site: 'offstage-life.js evict.array(log, "offstageLife.log")' },
    'eccentricThreads.threads': { cap: 32, site: 'eccentric-threads.js evict.array(threads, "eccentricThreads.threads")' },
    'eccentricThreads.history': { cap: 20, site: 'eccentric-threads.js evict.array(history, "eccentricThreads.history")' },
    // v2.324.0: 真实人物肉身生理、七情六欲与记恨小账本容器上限
    'humanRealism.actors': { cap: 48, kind: 'object', site: 'human-realism.js WA.evict.object(actors, "humanRealism.actors")' },
    'humanRealism.grudges': { cap: 48, site: 'human-realism.js evict.array(grudges, "humanRealism.grudges")' },
    // ⚠ v2.382.0：`humanRealism.log` 本条已**撤除**（此处曾登记 cap:32 + site 声明）。
    //   与 core/evict.js 的 SITE_DECLS 同名撤除**必须成对**——只改一边会让
    //   registryParity 继续按旧登记查骨架，而站点表里已经没有这条裁剪点，
    //   「登记 ↔ 站点」两侧就此错位（正是本仓库 v2.13.0 双集合门禁要防的形态）。
    //   根因：该容器全仓**零写入方**（只在 human-realism.js:70 兜底初始化为 `[]`），
    //   声明的裁剪点从来不执行 ⇒ 回归报「声明悬空站点」是在说真话。
    //   处置按 core/store.js:118-120 的既定口径：撤登记、不造假写入方。
    // v2.325.0: 剧情生活动线、身份世界观节律与个性经历偏离容器上限
    'routinePacing.actors': { cap: 48, kind: 'object', site: 'routine-pacing.js WA.evict.object(actors, "routinePacing.actors")' },
    // ⚠ v2.382.0：`routinePacing.history` 本条已**撤除**（曾登记 cap:32 + site 声明）。
    //   与 core/evict.js 的 SITE_DECLS 同名撤除成对（理由同上一条 humanRealism.log：
    //   单边改会让「登记 ↔ 站点」错位）。
    //   根因：全仓只在 routine-pacing.js 的兜底初始化里出现（250/290/335/364/388 行的
    //   `{ actors:{}, worldFrame:{}, history:[] }`），**零 push、零读**，
    //   `git log -S 'pacing.history.push'` 全历史无命中。
    'vitals.rows': { cap: 24, site: "vitals.js evict.array(rows, \"vitals.rows\")" },
    'coordinate.anchors': { cap: 64, site: "coordinate.js evict.array(rows, \"coordinate.anchors\")" },
    'coordinate.rows': { cap: 64, site: "coordinate.js evict.array(rows, \"coordinate.rows\")" },
    'dream.threads': { cap: 24, site: "dream.js evict.array(rows, \"dream.threads\")" },
    'dream.deviations': { cap: 24, site: "dream.js evict.array(rows, \"dream.deviations\")" },
    'dream.volumes': { cap: 40, site: "dream.js evict.array(rows, \"dream.volumes\")" },
    'backstageTone.notes': { cap: 48, site: "backstage-tone.js evict.array(rows, \"backstageTone.notes\")" },
    'modelink.drafts': { cap: 20, site: "modelink.js evict.array(rows, \"modelink.drafts\")" },
    // v2.529.0（OPV29-26 当场点名补登记）：reading.marks 此前只有 evict 侧与骨架两处登记，
    //   本表（容量体检的唯一真源）**缺这一条** —— 于是它有界、有站点、能被挤出，却不出现在
    //   任何容量读数里：一个正在被写、被截断、被落盘的容器，体检面看不见它。
    //   现场：reading-bookmark.js:102 `WA.evict.array(draft.reading.marks, 'reading.marks')`，
    //   cap 真源在 core/evict.js 的 SITES（24）；骨架 `reading: { marks: [] }`。
    //   点名它的正是 `tools/registry-audit.js` 的边 1（SITES 独有且无字面键、非通配、非 per-call）。
    'reading.marks': { cap: 24, site: "reading-bookmark.js evict.array(marks, \"reading.marks\")" },
    'opinion.canon': { cap: 20, site: 'opinion.js slice(-20)' },
    'opinion.forum': { cap: 20, site: 'opinion.js concat slice(-20)' },
    // v1.0.0 补登：有界但漏登 → sizeAudit 误报 unbounded
    'evolution.trends': { cap: 20, site: 'evolution.js slice(-20)' },
    'evolution.blackbox.secretActions': { cap: 15, site: 'enemies.js slice(-15)' },
    'evolution.blackbox.secretAssets': { cap: 15, site: 'enemies.js slice(-15)' },
    'opinion.sandbox': { cap: 4, site: 'opinion.js slice(0,4)' },
    // v1.0.0 新增：对象型容器（kind:'object'，len = Object.keys().length）
    'people': { cap: 48, kind: 'object', site: 'backstage.js 人物入账剪枝（v1.0.0）' },
    // 活跃 MAX_ACTIVE(24) + 终结保留 TERMINATED_MAX(20) → 总量硬上限 44
    'evolution.enemies': { cap: 44, site: 'enemies.js 活跃/终结双口径剪枝（v1.0.0）' },
    'evolution.winds': { cap: 12, site: 'evolution.js MAX_WINDS=12 + backstage splice' },
    'evolution.worldTrends': { cap: 12, site: 'backstage.js wtArr splice 12' },
    'evolution.economy.signals': { cap: 3, site: 'evolution.js applyEconomy slice(0,3)' },
    'evolution.events': { cap: 16, site: 'editor-events.js MAX_EVENTS=16' },
    'evolution.factions': { cap: 16, site: 'editor-faction.js MAX_FACTIONS=16' },
    'directEvents': { cap: 4, site: 'direct-event.js pruneDirect(KEEP_DONE=3 + 1 活跃)' },
    // v2.34.0 平行世界三容器（parallel-world.js 入账器环形剪枝，上限与引擎常量同源）
    'parallelWorld.npcs': { cap: 24, site: 'parallel-world.js CAP_NPCS=24' },
    'parallelWorld.relations': { cap: 120, site: 'parallel-world.js CAP_RELATIONS=120' },
    'parallelWorld.modules': { cap: 80, site: 'parallel-world.js CAP_MODULES=80' },
    'parallelWorld.snapshots': { cap: 12, site: 'parallel-world.js CAP_SNAPSHOTS=12（v2.35.0）' },
    // v2.148.0（RP1/RP2）：性能台账与磁带仓库**不进本表**。
    //   本条是实施自纠（第三刀）：两者初版曾被登记在此（perfLedger.samples / tapeStore.vols），
    //   但本表是 **world state 容量登记表**——它的另一半用途是 registryParity 的
    //   「每个登记键都在骨架里物化」判定。而这两个容器都不在世界状态里：
    //     · perfLedger.samples 是**进程态内存 Map**（不落盘、重启清零，与 causal 的进程态读数同口径）；
    //     · tapeStore.vols 住在**自己的 localStorage 键**（worldaxis_tape_store_v1），
    //       独立于聊天 state 键，一次会话的世界存档里根本没有它。
    //   登记它们会让 registryParity 报「未在骨架物化」，也会让 v2.13.0 的有界登记表门禁
    //   报「有界登记表每项都能被挤出侧解释」红灯（它们既不走 WA.evict，也不在世界状态里）。
    //   「有界」这件事仍如实可查：两个模块的 stat() 各自透出 caps（240/56 与 20/20）。
    // v2.149.0（X1）：世界沉积层三重上限（sediment.js 走 WA.evict 单一出口）。
    //   登记键必须描述真实状态路径：地点环是 sediment.rows；每地点事件环是
    //   sediment.rows.*.events（通配子容器不参与精确骨架物化计数，但参与容量查找）。
    //   旧键 sediment.places / sediment.events 同时造成「站点 path 无法解释」与
    //   registryParity 把虚构路径当成骨架键的双重漂移；站点名仍保留业务语义。
    //   三重上限缺一不可：单地点事件环（capEvents）、地点数环（capPlaces）、**跨地点总量**（capTotal）——
    //   只有前两者时「每个地点都不超、合起来撑爆存档」这条路仍然通着。
    'sediment.rows': { cap: 24, site: 'sediment.js WA.evict.array(sediment.rows)' },
    'sediment.rows.*.events': { cap: 48, kind: 'array', wildcard: true, site: 'sediment.js WA.evict.array(row.events)' },
    // v2.151.0（RX2+RX3）：两个新引擎的六条容器（cap 与 evict.SITES 同名同值，逐键对账）。
    //   offlineTick：锚环（保护名单）/ 批次环（你不在时那批次的账，注入块的唯一数据源）/ 跳过明细环。
    //   farfield：远方大事记环 / 在途传闻环（未到期不得落地）/ 已传到近场环（已落地、可转述）。
    //   三环必须分开：后者答远方自己记住了什么、中者答它还在路上、前者答我们听说了什么 ——
    //   合成一个 cap 就再也答不出是谁先撑爆的。
    'offlineTick.anchors': { cap: 24, site: 'offline-tick.js WA.evict.array(b.anchors)' },
    'offlineTick.batches': { cap: 12, site: 'offline-tick.js WA.evict.array(b.batches)' },
    'offlineTick.skips': { cap: 48, site: 'offline-tick.js WA.evict.array(b.skips)' },
    'farfield.pulses': { cap: 48, site: 'farfield.js WA.evict.array(b.pulses)' },
    // v2.157.0（SP4）：在途环的 cap 由 tick 的背压闸承担责任（满即暂停接新批次）——
    //   site 如实改成闸门所在，避免读者去找一处已经不存在的 evict 调用。
    'farfield.pending': { cap: 24, site: 'farfield.js tick 背压闸（pending-full ⇒ 暂停接新批次）' },
    'farfield.heard': { cap: 32, site: 'farfield.js WA.evict.array(b.heard)' },
    // v2.153.0（RX5+RX6）：分支树一条容器（cap 与 evict.SITES 同名同值，逐键对账）。
    //   plotGauge 的趋势环**不登记**：它是进程态内存环（自带 maxPulses cap），
    //   与 perfLedger.samples 同口径 —— 登记会让「重启清零」被读成「有界容器」。
    'branchTree.nodes': { cap: 40, site: 'branch-tree.js WA.evict.array(b.nodes)' },
    // v2.154.0（RX4）：世界联网面两条容器（cap 与 evict.SITES 同名同值，逐键对账）。
    //   legends：收进来的别世界传说环（注入块只念这一环）；
    //   exported：已见过的来源签名环（去重账 + 「别处的世界来过」的留痕，不记传说内容）。
    //   两条必须分开：合成一个 cap 就再也答不出是「传说攒多了」还是「来过的世界太多」。
    //   eco-audit **不登记**：它是纯只读审计面（零 store.transact、读数全在进程态），
    //   与 plotGauge / perfLedger.samples 同口径 —— 登记会把「重启清零」伪装成「有界容器」。
    // v2.155.0（RX8）：种子库环（cap 与 store 骨架的 libCap 设置同源）。
    'worldSeed.library': { cap: 12, site: 'world-seed.js save()（走 evict 单一出口；上限 = libCap 设置）' },
    // v2.164.0（TX5）：蓝图库环（cap 与 evict.SITES 同名同值，逐键对账）。
    //   与 worldSeed.library 同款 per-call：上限 = `libCap` 设置（用户可调），写入时传入 ——
    //   静态登记而设置另有一套，就会变成一个「点了没效果的开关」。
    //   `blueprint.installed` **不登记**：它是单值留痕（不是数组环），登记会把「一个字段」
    //   伪装成「一个有界容器」（与 worldBridge.title 同口径）。
    'blueprint.library': { cap: 8, site: 'world-blueprint.js save() WA.evict.array(b.library, blueprint.library, cfg.libCap)（per-call，取设置上界）' },
    // v2.165.0（TX1）：外交成对条目与提案链两环（diplomacy.js）。
    //   两处逐键同名同值登记：本表 + core/evict.js SITES —— SITES 缺键时
    //   evict.array 会走 unknown-site 静默失败，环就成了「登记了容量却没人执行」。
    //   v2.172.0（TX9 收尾修正）：两环都是**对象**（key = pairId / pid），走写入侧
    //   硬上界（满员拒写 `pairs-full` / `proposals-full`，不走 evict），与 stage.metrics
    //   同款 —— 故必须显式标 kind:'object'。缺它时 registryParity 按数组判型，
    //   对 `{}` 报「类型错配（应为数组）」⇒ 常态即红灯（TX1 遗留，本轮修正）。
    'diplomacy.pairs': { cap: 'per-call', kind: 'object', site: 'diplomacy.js sign() 入口 maxPairs 预检（per-call，取设置上界）' },
    'diplomacy.proposals': { cap: 'per-call', kind: 'object', site: 'diplomacy.js propose() 入口 maxProposals 预检（per-call，取设置上界）' },
    // v2.173.0（TX4b）：TX3/TX4/TX6/TX7/TX8/TX9 六模块的容器登记。
    //   它们此前是「登记也没有」的最坏形态：写在骨架里不存在的顶层键上，
    //   而 registryParity 只查本表登记过的键 ⇒ 查不到 ⇒ 永绿。
    //   cap 与各模块 DEF 的上界同源（per-call 由调用点传入设置值）。
    //   freight.shipments 与 world.shipments **不是同一张表**：world.shipments 是
    //   世界织体自己的货运环，freight.shipments 是守恒运输台账（源扣减 → 在途 → 到货）。
    'freight.shipments': { cap: 'per-call', site: 'freight.js dispatch() WA.evict.array(fr.shipments, freight.shipments, cfg.maxShipments)（per-call，取设置上界）' },
    'storyChoice.points': { cap: 'per-call', site: 'story-choice.js present() 入口 maxPending 预检（per-call，取设置上界）' },
    'commission.contracts': { cap: 'per-call', site: 'commission.js create() 入口 maxContracts 预检（per-call，取设置上界）' },
    'investigation.clues': { cap: 'per-call', site: 'investigation.js register() 入口 maxClues 预检（per-call，取设置上界）' },
    'investigation.evidence': { cap: 'per-call', site: 'investigation.js investigate() 入口 maxEvidence 预检（per-call，取设置上界）' },
    // v2.519.0: 分形局部网格（场所-区域-地点三层，各区域独立局部坐标系）。
    //   cap 与 engines/local-grid.js 的 DEF/bounds 同源，per-call 由调用点传设置值。
    'localGrid.venues': { cap: 'per-call', kind: 'object', site: 'local-grid.js registerVenue() 入口 maxVenues 预检（per-call，取设置上界）' },
    'localGrid.zones': { cap: 'per-call', kind: 'object', site: 'local-grid.js registerZone() 入口 maxZones 预检（per-call，取设置上界）' },
    'localGrid.spots': { cap: 'per-call', kind: 'object', site: 'local-grid.js registerSpot() 入口 maxSpots 预检（per-call，取设置上界）' },
    'localGrid.links': { cap: 'per-call', site: 'local-grid.js link() 入口 maxLinks 预检（per-call，取设置上界）' },
    'localGrid.solved': { cap: 'per-call', kind: 'object', site: 'local-grid.js getZone() 求解缓存写入（per-call，取 maxZones 上界）' },
    // v2.522.0: 分形空间拓扑三容器（本轮进骨架 ⇒ 必须同时登记容量，否则容量体检把它们报成 unbounded）。
    //   cap 是 engine 内的静态上界 `MAX`（拓扑树不是用户可调的设置项，故不走 per-call）。
    //   **不设挤出站点**：三处都是写入侧硬上界（满则 nodes-full / portals-full / activeScenes-full 拒写，
    //   既有节点一条不动）—— 与 diplomacy.pairs / region.places 同族，声明在 core/evict.js 的 NON_EVICT。
    //   登记为挤出站点会让 evict-meta 的 A 面当场红（零调用站点），那正是判据在说真话。
    'spatialTopology.nodes': { cap: 512, kind: 'object', site: 'spatial-topology.js registerNode()/importNodes() 入口 MAX.nodes 预检（满则 nodes-full 拒写，不走 evict）' },
    'spatialTopology.portals': { cap: 1024, site: 'spatial-topology.js connect() 入口 MAX.portals 预检（满则 portals-full 拒写，不走 evict）' },
    'spatialTopology.activeScenes': { cap: 64, kind: 'object', site: 'spatial-topology.js locateCharacter() 入口 MAX.activeScenes 预检（满则 activeScenes-full 拒写，不走 evict）' },
    'aftermath.effects': { cap: 'per-call', site: 'aftermath.js register() 入口 maxEffects 预检（per-call，取设置上界）' },
    'operations.projects': { cap: 'per-call', site: 'operations.js enact() 入口 maxProjects 预检（per-call，取设置上界）' },
    // v2.250.0（拓展）：三个新引擎的有界容器登记。与 core/evict.js 的 SITES 表
    //   **同名同值逐键对账**（G18）：任一侧单边增长，evict 会走 unknown-site 静默失败。
    //   cap 一律 'per-call'（上限 = 各自设置项，用户可调，写入时传入）——
    //   静态登记而设置另有一套 = 一个「点了没效果的开关」。
    'genTiming.ledger':   { cap: 'per-call', site: 'gen-timing.js WA.evict.array(b.ledger, genTiming.ledger, settings().maxLedger)（per-call，取设置上界）' },
    'oneShotMod.pending': { cap: 'per-call', site: 'one-shot-mod.js WA.evict.array(b.pending, oneShotMod.pending, settings().maxPending)（per-call，取设置上界）' },
    //   moods 是**对象容器**（kind:'object'）：registryParity 按对象校验类型，
    //   丢失 kind 会被报成「类型错配（应为数组）」。
    'moodGlide.moods':    { cap: 'per-call', kind: 'object', site: 'mood-glide.js 满即按 at 最旧（候选不含刚写的那条）+ WA.evict.object(m.moods, moodGlide.moods, ordered, cfg.maxMoods)（per-call，排序键由模块给）' },
'narrativeDeduction.timeline': { cap: 'per-call', kind: 'array', site: 'narrative-deduction.js noteTimeline() WA.evict.array(b.timeline, narrativeDeduction.timeline, cfg.maxTimelineNodes)（per-call，取设置上界）' },
    // v2.253.0（拓展 ST-1）：离线寄售摊三环（均 per-call：上限就是各自的设置项）。
    //   · 登记键必须是 **stalls.***，与 defaultWorldState 的顶层键 `stalls` 同名：
    //     本表是 **world state 容量登记表**，键会被当路径解析到存档里找容器。
    //     此前写成 `stall.*`（少一个 s）⇒ 存档里没有 `stall` 这个顶层键 ⇒
    //     registryParity 报「未在骨架物化」、maintain 扣分（干净库 100 → 97）、
    //     容量治理对这三环空转。骨架里物化的名字是 `stalls`，登记必须跟着骨架走。
    //   · rows / ledger 是「曾发生过什么」，故只能环形挤出；被挤出的摊没有任何别的痕迹留下，
    //     必须如实记账（谁被挤出了要能从 evict 台账读出来）。
    //   · listings 是当前许出去的货：被挤出 = 货退回可售（库存没动，锁量随行消失）；
    //     回执被挤 = 「那笔成交查不到了」，故同样要可见。
    'stalls.rows':     { cap: 'per-call', kind: 'array', site: 'stall.js lay() WA.evict.array(s.rows, stalls.rows, cfg.maxStalls)（per-call，取设置上界）' },
    //   listings / ledger 是**行内**数组（每一摊各自一把），骨架物化不出「行内成员」这种层级，
    //     故必须走 wildcard（与本仓 gauge.rows.*.history / karma.rows.*.notes 同形）。
    //     写成非通配的 `stalls.listings` 会被 registryParity 逐段落查找 ⇒ 永远「未在骨架物化」，
    //     而它其实一直有界 —— 报的是「判据面比现场窄」，不是产品有洞。
    'stalls.rows.*.listings': { cap: 'per-call', kind: 'array', wildcard: true, site: 'stall.js list() WA.evict.array(row.listings, stalls.listings, cfg.maxListings)（per-call，取设置上界）' },
    'stalls.rows.*.ledger':   { cap: 'per-call', kind: 'array', wildcard: true, site: 'stall.js buy() WA.evict.array(row.ledger, stalls.ledger, cfg.maxLedger)（per-call，取设置上界）' },
    // v2.253.0（收口）：借据还款幂等键台账（credit-ledger.js repay）。
    //   此前 `pays` 只 push、从不裁剪 —— 借据行 repaid 后仍留档，于是每行各自无界，
    //   sizeAudit 报 creditLedger.<id>.pays unbounded（与 gauge.history / karma.notes 同型）。
    //   creditLedger 是**对象映射**（借据 id → 行），行内 pays 是数组 ⇒ 必须走 wildcard，
    //   否则 registryParity 会按字面路径 `creditLedger.pays` 找不到容器而误报未物化。
    'creditLedger.*.pays': { cap: 32, kind: 'array', wildcard: true, site: 'credit-ledger.js repay() WA.evict.array(r.pays, creditLedger.pays, PAY_KEEP=32)（挤出老键不破幂等）' },
    'worldBridge.legends': { cap: 24, site: 'world-bridge.js WA.evict.array(b.legends, maxLegends)（per-call，取设置上界）' },
    'worldBridge.exported': { cap: 12, site: 'world-bridge.js WA.evict.array(b.exported)' },
    'evolution.ledger': { cap: 20, site: 'ledger.js KEEP_ROUNDS=20（v2.35.0 补登，与 evict.SITES 对齐）' },
    'chapters.history': { cap: 20, site: 'chapters.js pruneHistory(MAX_HISTORY=20)' },
    // v2.62.0 因果结算两容器（causal.js 走 WA.evict.array 单一出口，cap 与 evict.SITES 同源）。
    //   chains 是**含终态**的环形：settled/cancelled/expired 三种终态都保留记录，
    //   「记录被删掉」正是本仓库最贵的一类默认值——删了就再也答不出「这件事为什么没发生」。
    //   settled 与 echoes 分开：echoes 是正文触面（世界里的响动），settled 是结算台账。
    'causal.chains': { cap: 24, site: 'causal.js WA.evict.array(causal.chains)' },
    'causal.settled': { cap: 40, site: 'causal.js WA.evict.array(causal.settled)' },
    // v2.97.0 X5：跨插件因果桥的入站台账（cap 与 evict.SITES 同源）。
    //   满员走上游拒收（ops-full），这里的剪枝只是「有别的路径直写这张表」时的兜底。
    'causal.phoneOps': { cap: 40, site: 'phone-bridge.js WA.evict.array(c.phoneOps)' },
    // v2.63.0 世界织体三容器（world.js 走 WA.evict.array 单一出口，cap 与 evict.SITES 同源）。
    //   注意「在场者名单」**不在此表**：它由日程 + 地点现算，不落盘，
    //   落盘就会变成一份会过期的第二真源——「谁在场」必须永远能从证据重新推出来。
    'world.places': { cap: 24, site: 'world.js WA.evict.array(world.places)' },
    'world.roads': { cap: 40, site: 'world.js WA.evict.array(world.roads)' },
    'world.events': { cap: 12, site: 'world.js WA.evict.array(world.events)' },
    // v2.65.0 行程表与天气。cap 与 evict.SITES 同源；不登记会被 sizeAudit 报 unbounded。
    'world.journeys': { cap: 24, site: 'world.js WA.evict.array(world.journeys)' },
    // v2.117.0（B2 后半）：封锁投递 / 货运 / 消息三个新容器（与 evict.SITES 同值同源）。
    'world.blocks': { cap: 24, site: 'world.js WA.evict.array(world.blocks)' },
    'world.shipments': { cap: 16, site: 'world.js WA.evict.array(world.shipments)' },
    'world.messages': { cap: 24, site: 'world.js WA.evict.array(world.messages)' },
    // v2.117.0（B2 前半）：场所用途窗口。**每个地点各自的窗口环**，故走通配键；
    //   上限不是拍出来的数：用途是封闭集合（USE_KINDS），同一地点同一用途只有一行，
    //   故长度 ≤ USE_KINDS.length。cap 与执行同源（调用点显式传 USE_KINDS.length，per-call）。
    'world.places.*.uses': { cap: 8, kind: 'array', wildcard: true, site: 'world.js WA.evict.array(row.uses, world.placeUses, USE_KINDS.length)（per-call）' },
    'weather.rows': { cap: 24, site: 'weather.js WA.evict.array(weather.rows)' },
    'intelQueue': { cap: 24, site: 'intel.js WA.evict.array(intel.queue)' },
    // v2.66.0 情绪通道 / 关系六型 / 假面。cap 与 evict.SITES 同源；不登记会被 sizeAudit 报 unbounded。
    'affect.channels': { cap: 12, site: 'affect.js WA.evict.array(affect.channels)' },
    'affect.loads': { cap: 24, kind: 'object', site: 'affect.js WA.evict.object(affect.loads)' },
    'bonds.rows': { cap: 24, site: 'bonds.js WA.evict.array(bonds.rows)' },
    'masks.rows': { cap: 20, site: 'masks.js WA.evict.array(masks.rows)' },
    // v2.67.0 时间锁 / 双层性格 / 好感审计 / 场外事件。cap 与 evict.SITES 同源；不登记会被 sizeAudit 报 unbounded。
    'temporal.lock': { cap: 2, kind: 'object', site: 'temporal-lock.js WA.evict.object(temporal.lock)' },
    'temperament.rows': { cap: 12, site: 'temperament.js WA.evict.array(temperament.rows)' },
    'fondness.rows': { cap: 16, site: 'fondness.js WA.evict.array(fondness.rows)' },
    'parallelEvents.rows': { cap: 15, site: 'parallel-events.js WA.evict.array(parallelEvents.rows)' },
    // v2.77.0 好感行内两环（与 evict.SITES 同源；不登记会被 sizeAudit 报 unbounded）。
    'fondness.rows.*.history': { cap: 8, kind: 'array', wildcard: true, site: 'fondness.js WA.evict.array(hit.history)（每行各自有界）' },
    'fondness.rows.*.corrections': { cap: 8, kind: 'array', wildcard: true, site: 'fondness.js WA.evict.array(hit.corrections)（每行各自有界）' },
    // v2.68.0 资料片周期 / 生存三轴 / 通缉 / 驯兽。cap 与 evict.SITES 同源；不登记会被 sizeAudit 报 unbounded。
    'eraCycle.rows': { cap: 8, site: 'era-cycle.js WA.evict.array(eraCycle.rows)' },
    'lostFound.rows': { cap: 96, site: 'lost-and-found.js reportLoss enforces settings.maxRows' },
    'socialEncounter.rows': { cap: 40, site: 'social-encounter.js WA.evict.array(socialEncounter.rows)' },
    'survival.rows': { cap: 12, site: 'survival.js WA.evict.array(survival.rows)' },
    // v2.141.0（F2）：生理与照护真实层（lifeline.js 唯一写入 `draft.lifeline`）。
    //   形如 { rows: [ { who, cond, kind, course, limits[], care[], history[] } ] }。
    //   本键必须与 core/evict.js 的 SITES['lifeline.rows'] 同名同值（把门逐键对账）：
    //   两处只改一边 ⇒ 一边挤出、一边静默或报 unknown-site，正是本仓点名的漂移。
    'lifeline.rows': { cap: 12, site: 'lifeline.js WA.evict.array(lifeline.rows)' },
    // v2.142.0（F3）：视角锁（perspective-lock.js 唯一写入 `draft.perspective`）。
    //   本键必须与 core/evict.js 的 SITES['perspective.rows'] 同名同值（把门逐键对账）：
    //   不登记会被 sizeAudit 报 unbounded；两边名不一致会让挤出静默失败。
    'perspective.rows': { cap: 12, site: 'perspective-lock.js WA.evict.array(perspective.rows)' },
    'warrant.rows': { cap: 16, site: 'warrant.js WA.evict.array(warrant.rows)' },
    'beastBond.rows': { cap: 10, site: 'beast-bond.js WA.evict.array(beastBond.rows)' },
    // v2.69.0 外貌分级契约 / 原型阶梯。cap 与 evict.SITES 同源；不登记会被 sizeAudit 报 unbounded。
    'appearance.rows': { cap: 24, site: 'appearance.js WA.evict.array(appearance.rows)' },
    'ladder.rows': { cap: 16, site: 'ladder.js WA.evict.array(ladder.rows)' },
    // v2.411.0（R251 缝合批）：人体结构契约环形（左右映射/朝向/锚点/容量/禁令，每人一行）。
    //   cap 与 evict.SITES 同源（G18 双向门禁核对）；不登记会被 sizeAudit 报 unbounded。
    'bodyAnatomy.rows': { cap: 24, site: 'body-anatomy.js WA.evict.array(bodyAnatomy.rows)' },
    // v2.70.0 情境切片 / 阻尼量规 / 竞争焦点
    'sceneSlice.rows': { cap: 20, site: 'scene-slice.js WA.evict.array(sceneSlice.rows)' },
    'gauge.rows': { cap: 16, site: 'gauge.js WA.evict.array(gauge.rows)' },
    'rivalry.rows': { cap: 16, site: 'rivalry.js WA.evict.array(rivalry.rows)' },
    // v2.71.0 叙事纪律四件套。cap 与 evict.SITES 同源；不登记会被 sizeAudit 报 unbounded。
    'enigma.rows': { cap: 24, site: 'enigma.js WA.evict.array(enigma.rows)' },
    'tempo.shifts': { cap: 32, site: 'tempo.js WA.evict.array(tempo.shifts, maxShifts)（per-call，取设置上界）' },
    'quota.rows': { cap: 24, site: 'quota.js WA.evict.array(quota.rows)' },
    'spotlight.rows': { cap: 32, site: 'spotlight.js WA.evict.array(spotlight.rows)' },
    'spotlight.pending': { cap: 32, site: 'spotlight.js WA.evict.array(spotlight.pending)（per-call，取设置上界）' },
    'gauge.rows.*.history': { cap: 8, kind: 'array', wildcard: true, site: 'gauge.js WA.evict.array(hit.history)（每行各自有界）' },
    // v2.72.0 叙事动力四件套。cap 与 evict.SITES 同源；不登记会被 sizeAudit 报 unbounded。
    'karma.rows': { cap: 16, site: 'karma.js WA.evict.array(karma.rows)' },
    'karma.rows.*.notes': { cap: 8, kind: 'array', wildcard: true, site: 'karma.js WA.evict.array(row.notes)（每行各自有界）' },
    'hazard.rows': { cap: 16, site: 'hazard.js WA.evict.array(hazard.rows)' },
    'marginal.rows': { cap: 16, site: 'marginal.js WA.evict.array(marginal.rows)' },
    'tolerance.rows': { cap: 24, site: 'tolerance.js WA.evict.array(tolerance.rows)' },
    // v2.81.0 事件调度（events.js）。两容器 per-call：上限 = 设置上界（maxRows/maxFails，
    //   与 evict.SITES 同源；运行时由 events.js 显式传当前设置值，改设置不漂移）。
    'events.rows':      { cap: 24, site: 'events.js WA.evict.array(events.rows, maxRows)（per-call，取设置上界）' },
    'events.failQueue': { cap: 24, site: 'events.js WA.evict.array(events.failQueue, maxFails)（per-call，取设置上界）' },
    'events.res':       { cap: 24, site: 'events.js WA.evict.array(events.res, maxFails)（per-call，取设置上界；v2.116.0 回执台账）' },
    // v2.117.0（计划二 B1）：行动执行两容器（act.js 走 WA.evict.array 单一出口，cap 与 evict.SITES 同源）。
    //   同 events 口径：上限 = 设置上界（maxActs），运行时由 act.js 显式传当前设置值，改设置不漂移。
    'acts.rows':        { cap: 24, site: 'act.js WA.evict.array(acts.rows, maxActs)（per-call，取设置上界；v2.117.0）' },
    'acts.res':         { cap: 24, site: 'act.js WA.evict.array(acts.res, maxActs)（per-call，取设置上界；v2.117.0 回执台账）' },
    // v2.216.0（优化 Q7）：行动回执**凭据摘要**（对象形态：哈希键 -> {opId, at}）。
    //   与 commit.receiptDigests 同形同分工：完整回执被环形挤出后仍答得出「这一笔做过没有」。
    //   cap 与 act.js 的 DIGEST_CAP 同源（64）。
    'acts.digests':     { cap: 64, kind: 'object', site: 'act.js WA.evict.object(acts.digests, DIGEST_CAP)（v2.216.0 凭据摘要台账）' },
    // v2.119.0（拓展计划 ①②）：人物多步计划 / 关系修复（两模块各自走 WA.evict.array 单一出口）。
    //   两条 cap 与引擎设置同源（maxPlans / maxRows），运行时由调用点显式传当前设置值。
    //   **终态行不删**：已放弃的计划与已失败（或被拒）的修复都是复盘证据，
    //   「他求过一次、被拒了」与「他从没求过」必须可分辨——故只能环形挤出。
    'plan.plans':       { cap: 12, site: 'plan.js WA.evict.array(draft.plan.plans, maxPlans)（per-call，取设置上界；v2.119.0）' },
    // v2.189.0（缝 A1/A3）：拍回报日志与拍账两行。
    //   两处都走 evict 单一出口（无挤出登记就是无限膨胀）；cap 同为 per-call 之外的定值，
    //   且与 sites 表逐字同值（evict SITES ↔ __BOUNDED_CAPS 双向门禁 G18 会核对）。
    'beatReport.log':  { cap: 24, site: 'beat-report.js WA.evict.array(b.log, \'beatReport.log\', maxLog)（per-call，取 maxLog 上界；v2.189.0）' },
    'beatLedger.rows': { cap: 32, site: 'beat-ledger.js WA.evict.array(b.rows, \'beatLedger.rows\', maxRows)（per-call，取 maxRows 上界；v2.189.0）' },
    'mend.threads':     { cap: 12, site: 'mend.js WA.evict.array(draft.mend.threads, maxRows)（per-call，取设置上界；v2.119.0）' },
    'probe.cases':         { cap: 8, site: 'probe.js per-call' },
    // v2.119.0（拓展计划 ⑥）：远方传播两容器（均 per-call）。
    //   事件**不删行**：已落地的消息是纪事材料，“那边出过什么事”必须数得出来。
    'region.places':       { cap: 8,  site: 'region.js 写入侧硬上界（places-full 拒写，不走 evict；v2.119.0 优化③ 移出挤出站点）' },
    'region.events':       { cap: 24, site: 'region.js WA.evict.array(rg.events, maxEvents)（per-call）' },
    // v2.119.0（拓展计划 ⑦）：阶段迁移两容器（均 per-call）。迁移记录**不删行**（已走完的阶段是长篇骨架）。
    //   metrics 的 `kind` 是 **object**：骨架形态是 `metrics: {}`（指标名 → 值），
    //   原先按默认 array 登记 ⇒ store.registryParity() 报「类型错配（应为数组）」；
    //   它同时也不是挤出站点（写入侧 metrics-full 硬拒写），正确性是「两个字段都要对」。
    'stage.metrics':       { cap: 24, kind: 'object', site: 'stage.js 写入侧硬上界（metrics-full 拒写，不走 evict；v2.119.0 优化③ 移出挤出站点）' },
    'stage.transitions':   { cap: 12, site: 'stage.js WA.evict.array(st.transitions, maxTransitions)（per-call）' },
    // v2.119.0（拓展计划 ⑧）：多人连接两容器（均 per-call）。日志**不删行**（历史不可篡改）。
    'session.seats':       { cap: 8,  site: 'session.js WA.evict.array(ss.seats, maxSeats)（per-call）' },
    'session.log':         { cap: 64, site: 'session.js WA.evict.array(ss.log, maxLog)（per-call）' },
    'inst.orgs':       { cap: 8,  site: 'inst.js WA.evict.array(it.orgs, maxOrgs)（per-call）' },
    // v2.119.0（拓展计划 ④）：组织制度四容器（均 per-call）。
    //   待批与违约都**不删行**：撤回的提议、已结的违约都是复盘证据。
    'inst.successions':{ cap: 12, site: 'inst.js WA.evict.array(og.successions, maxPending)（per-call）' },
    'inst.pending':    { cap: 12, site: 'inst.js WA.evict.array(og.pending, maxPending)（per-call）' },
    'inst.breaches':   { cap: 12, site: 'inst.js WA.evict.array(og.breaches, maxBreaches)（per-call）' },
    // v2.119.0（拓展计划 ③）：经济循环三容器（均 per-call：上限就是各自的设置项）。
    //   三张表都**不能删行**：流水是台账（删了就算不出「这个月他赚了多少」），
    //   商路受阻是状态（删了世界就忘了曾经有条路）。故一律环形挤出。
    'economy.goods':    { cap: 16, site: 'economy.js WA.evict.array(ec.goods, maxGoods)（per-call）' },
    'economy.orders':   { cap: 12, site: 'economy.js WA.evict.array(ec.orders, maxOrders)（per-call）' },
    'economy.routes':   { cap: 8,  site: 'economy.js WA.evict.array(ec.routes, maxRoutes)（per-call）' },
    // v2.117.0（计划二 B5）：组织行动两容器（行内挂，故为通配键；cap 与 evict.SITES 同源）。
    //   通配键不参与 registryParity（按定义不在默认骨架里），但**必须登记**——
    //   否则 sizeAudit 会把它报成无界容器（v1.0.0「有界但漏登」那类误报的另一半）。
    'evolution.factions.*.projects': { cap: 6,  kind: 'array', wildcard: true, site: 'org.js WA.evict.array(row.projects)（per-call）' },
    'people.*.debts':                 { cap: 12, kind: 'array', wildcard: true, site: 'org.js WA.evict.array(person.debts)（per-call）' },
    // v2.96.0 传播与辟谣一容器（rumor.js）。cap 与 evict.SITES / rumor.js 三处同源；
    //   不登记会被 sizeAudit 报 unbounded。**跳与隐瞒不在此登记**：它们是每链自带的
    //   有界数组（maxHops / maxSuppressed，满员即拒收、不挤出），不是全局环形容器。
    'rumor.chains': { cap: 8, site: 'rumor.js WA.evict.array(rumor.chains)' },
    // v2.99.0（第五十六面）原著幕目。两处都要登记：幕数组与**幕内的点数组**——
    //   只登记幕会漏掉后者（sizeAudit 的 DFS 走得到 `canon.outline.acts.<n>.points`）。
    //   两条 cap 都不是「挤出上限」而是**构造上界**：截断发生在 buildOutline（还没落盘就已截），
    //   故本模块**不走 evict**——没有「对持久容器的破坏性截断」，截断由 `truncated` 如实报出。
    //   幕数组写成**通配形态**（`canon.outline.*.acts`）而不是直接写 `canon.outline.acts`：
    //   实测直接写精确键会被 registryParity 报 `未在骨架物化`——`canon.outline` 的初值是
    //   **null**（未采纳就是没有骨架，这是诚实表示，不该为了过自检而伪造一个空数组），
    //   而精确键分支要求整条路径可物化到底。通配键的语义正是「按定义不在默认状态」，
    //   与 people.*.profile.* 那批同一族。cap 语义一分不减：sizeAudit 的 DFS 照样走得到它。
    'canon.outline.*.acts': { cap: 200, wildcard: true, site: 'canon.js buildOutline 幕数截断（LIMITS.MAX_ACTS=200，超出报 truncated.acts）' },
    'canon.outline.acts.*.points': { cap: 1600, kind: 'array', wildcard: true, site: 'canon.js 每幕点数 = perAct²（perAct 上界 40 ⇒ 1600）' },
    // v2.63.0 社交漩涡两容器（shadow.js）+ 悬案两容器（threads.js）
    'shadow.rows': { cap: 12, site: 'shadow.js WA.evict.array(shadow.rows)' },
    'shadow.experiences': { cap: 20, site: 'shadow.js WA.evict.array(shadow.experiences)' },
    // 悬案是**数组根**（每案自带 leads 环），故登记键就是 'threads' 本身，
    //   与 evict.SITES 的 path:'threads' 逐字同名——G18 会拿站点 path 反查登记键，
    //   写成 'threads.cases' 会两边对不上（站点 path 不含通配段时只能全等）。
    'threads': { cap: 6, site: 'threads.js WA.evict.array(threads)' },
    // 通配登记：每案的线索环（精确键无法枚举；'*' 段吃 1 段）
    'threads.*.leads': { cap: 8, wildcard: true, site: 'threads.js WA.evict.array(thread.leads)' },
    // v1.4.0 补登：entityMemory 四类实体库（entities.js CAP_PER_TYPE=30 双处裁剪）——此前漏登致 sizeAudit 误报 unbounded、maintain 盲区
    'evolution.entityMemory.organization': { cap: 30, site: 'entities.js CAP_PER_TYPE=30' },
    'evolution.entityMemory.object': { cap: 30, site: 'entities.js CAP_PER_TYPE=30' },
    'evolution.entityMemory.ability': { cap: 30, site: 'entities.js CAP_PER_TYPE=30' },
    'evolution.entityMemory.location': { cap: 30, site: 'entities.js CAP_PER_TYPE=30' },
    // v1.4.0 新增：通配登记——嵌套动态路径（每实体 events 环，精确键无法枚举；'*' 段吃 1..n 段）
    'evolution.entityMemory.*.events': { cap: 8, wildcard: true, site: 'entities.js 实体事件环（保留最新 8 条）' },
    // v1.5.0 补登：people.<id>.profile 五节（profile.js 档案维护切片 cap）——此前漏登致深扫误报 unbounded、drifted/maintain 盲区
    'people.*.profile.personality': { cap: 15, wildcard: true, site: 'actors/registry.js 档案节写入（上限取自本登记表，v2.2.0 单一真源）' },
    'people.*.profile.worldview': { cap: 10, wildcard: true, site: 'actors/registry.js 档案节写入（上限取自本登记表，v2.2.0 单一真源）' },
    'people.*.profile.family': { cap: 10, wildcard: true, site: 'actors/registry.js 档案节写入（上限取自本登记表，v2.2.0 单一真源）' },
    'people.*.profile.memory': { cap: 25, wildcard: true, site: 'actors/registry.js 档案节写入（上限取自本登记表，v2.2.0 单一真源）' },
    'people.*.profile.relationships': { cap: 15, wildcard: true, site: 'actors/registry.js 档案节写入（上限取自本登记表，v2.2.0 单一真源）' },
    // v2.51.0 补登：单向关系量值（缝合万相锚典亲密度语义区间，压缩口径）。
    //   未登记会让 sizeAudit 把 people.<id>.profile.relations 报成 unbounded。
    //   persona 是对象且非顶层，不计入 maintain 的 rows7 盘点，故无需登记 cap。
    'people.*.profile.relations': { cap: 40, wildcard: true, site: 'actors/registry.js 关系量值写入（上限取自本登记表；单次变化±20 硬边界）' },
    // v1.5.0 补登：people.<id>.knowledge 对象键容器（backstage 按 at 排序逐出，保留 30 键）
    'people.*.knowledge': { cap: 30, kind: 'object', wildcard: true, site: 'backstage.js knowledge 容量30逐出' },
    // V8: verified owner write caps, not invented audit exemptions.
    'people.*.life.goals': { cap: 8, wildcard: true, site: 'life.js addGoal concat/slice(-8)' },
    'people.*.life.commitments': { cap: 12, wildcard: true, site: 'life.js addCommitment concat/slice(-12)' },
    'people.*.life.schedule': { cap: 12, wildcard: true, site: 'life.js addSchedule concat/slice(-12)' },
    // v2.13.0 补登（挤出侧广谱侦察发现的**真盲区**）：阶段纪要 / 大总述环形。
    //   此前这两条**根本没在本登记表上**，于是 sizeAudit 把它们报成 unbounded
    //   （全库唯一两条），而代码其实一直在 slice(-N) 静默裁剪——「被误判为无界」
    //   与「裁剪无人知晓」两个缺陷同时存在。上限与 summarizer.js 的 CAP_SMALL/CAP_BIG 同源。
    'memory.smallSummaries': { cap: 24, site: 'summarizer.js CAP_SMALL=24（v2.13.0 补登 + 接挤出台账）' },
    'memory.bigSummaries': { cap: 8, site: 'summarizer.js CAP_BIG=8（v2.13.0 补登 + 接挤出台账）' },
    // v2.114.0（收 v2.112.0 的容量欠账）：collab 三表 + chrono 日志。
    //   v2.112.0 只做了「准入闸」（maxSessions / maxQueue / maxConflicts / maxLayers），
    //   而关闭的会话、已交付的队列行、已裁决的冲突行、追加的 revert 行**没有任何挤出侧**：
    //   准入闸管「还能不能进」，本表管「进了的怎么出去」——两件事，缺一件就是无界增长。
    //   登记键与 evict.SITES 的 path 同名同值（上面的把门判据逐键对账）。
    'collab.sessions':  { cap: 64,  site: 'collab.js WA.evict.array(c.sessions)' },
    'collab.queue':     { cap: 128, site: 'collab.js WA.evict.array(c.queue)' },
    'collab.conflicts': { cap: 64,  site: 'collab.js WA.evict.array(c.conflicts)' },
    // E10: ren-wu-biao. cap 24 yu DEF.maxTasks tong-zhi.
    'collab.tasks':     { cap: 24,  site: "collab.js WA.evict.array(c.tasks, 'collab.tasks')" },
    'chrono.entries':   { cap: 128, site: 'chrono.js WA.evict.array(c.entries)' },
    // v2.117.0（计划二 B6）：机会窗口在途行。登记键与 evict.SITES 的 path 同名同值
    //   （上面的把门判据逐键对账）。cap 8 与引擎 DEF.maxOpen 同源。
    'opportunity.openings': { cap: 8, site: 'opportunity.js WA.evict.array(rs)' },
    'rehearsal.previews': { cap: 24, site: 'rehearsal.js WA.evict.array(draft.rehearsal.previews, keepPreviews)（per-call，取设置上界；DEF.keepPreviews 默认 6；v2.118.0）' },
    // v2.118.0（计划二 B8）：跨插件业务闭环三表。登记键与 evict.SITES 的 path 同名同值
    //   （上面的把门判据逐键对账）。三条 cap 与 engines/liaison.js 的 LIMITS 同源。
    'liaison.inbox':    { cap: 40, site: 'liaison.js WA.evict.array(n.inbox, \'liaison.inbox\')（LIMITS.ROWS=40）' },
    'liaison.scenes':   { cap: 40, site: 'liaison.sceneOpen explicit capacity refusal' },
    'liaison.deals':    { cap: 24, site: 'liaison.js WA.evict.array(n.deals, \'liaison.deals\')（LIMITS.DEALS=24）' },
    'liaison.evidence': { cap: 40, site: 'liaison.js WA.evict.array(n.evidence, \'liaison.evidence\')（LIMITS.ROWS=40）' },
    // v2.118.0（计划二 B9）：协作提议两表。登记键与 evict.SITES 的 path 同名同值
    //   （上面的把门判据逐键对账）。两条 cap 与 engines/coop.js 的 LIMITS 同源。
    'coop.proposals':   { cap: 24, site: "coop.js WA.evict.array(n.proposals, 'coop.proposals')（LIMITS.ROWS=24）" },
    'coop.archive':     { cap: 40, site: "coop.js WA.evict.array(n.archive, 'coop.archive')（LIMITS.ARCHIVE=40）" },
    // v2.129.0（缝 A1/A4/A5/A6/A8）：五个新引擎的有界容器。
    //   登记键与 evict.SITES 的 path 同名同值（G18 逐键对账）；cap 为设置上界，
    //   执行时由各自引擎以 per-call 传入（站点侧 cap:'per-call'，不在 G18 值比对面内）。
    'userlock.rows':   { cap: 200, site: 'userlock.js WA.evict.array(b.rows, \'userlock.rows\')（上限 = maxRows 设置上界）' },
    'rhythm.devices':  { cap: 64,  site: 'rhythm-loop.js WA.evict.array(b.devices, \'rhythm.devices\')（per-call，取 maxDevices 上界；v2.129.0）' },
    'motif.rows':      { cap: 120, site: 'motif.js WA.evict.array(b.rows, \'motif.rows\')（per-call，取 maxRows 上界；v2.129.0）' },
    'beatMask.rows':   { cap: 200, site: 'beat-mask.js WA.evict.array(b.rows, \'beatMask.rows\')（per-call，取 maxRows 上界；v2.129.0）' },
    'powerAnchor.rows':{ cap: 128, site: 'power-anchor.js WA.evict.array(b.rows, \'powerAnchor.rows\')（per-call，取 maxRows 上界；v2.129.0）' },
    // v2.130.0（拓展计划 C2/C1/D3）：三个新引擎的有界容器。
    //   登记键与骨架物化的顶层键逐个同源（registryParity 的「未在骨架物化」靠它过）。
    //   三条 cap 都是设置上界；写侧由各自引擎以 per-call 传入（站点侧 cap:'per-call'）。
    //   binding 的 kind 是 **object**：它按层存键值对，不是数组（登记成 array 会当场被报类型错配）。
    'storyTone.rows':    { cap: 64, site: 'story-tone.js WA.evict.array(b.rows, \'storyTone.rows\')（per-call，取 maxRows 上界；v2.130.0）' },
    'calendarPlan.months': { cap: 48, site: 'calendar-custom.js WA.evict.array(b.months, \'calendarPlan.months\')（per-call，取 maxMonths 上界；v2.130.0）' },
    'binding.chat':     { cap: 200, kind: 'object', site: 'binding.js 写入侧硬上界（maxKeys 满员拒写，不走 evict；v2.130.0）' },
    'binding.char':     { cap: 200, kind: 'object', site: 'binding.js 写入侧硬上界（maxKeys 满员拒写，不走 evict；v2.130.0）' },
    'binding.default':  { cap: 200, kind: 'object', site: 'binding.js 写入侧硬上界（maxKeys 满员拒写，不走 evict；v2.130.0）' },
    // v2.160.0（TP4）：跨引擎提交回执台账。登记键与 evict.SITES 的 path 同名同值
    //   （G18 逐键对账）。它是**环形容器**：回执答「这一笔世界操作做过没有」，
    //   而「做过没有」必须跨刷新仍答得出（故不能提交完就删），只能环形挤出。
    //   cap 与 core/commit.js 的 LIMITS.RECEIPTS 同源。
    'commit.receipts':  { cap: 64, site: 'commit.js WA.evict.array(draft.commit.receipts, \'commit.receipts\', LIMITS.RECEIPTS)' },
    // v2.212.0(优化 Q3):待恢复台账。与 core/evict.js SITES 同名同值(逐键对账),
    //   cap 与 core/commit.js 的 LIMITS.RESUME 同源。
    'commit.interrupted': { cap: 32, site: 'commit.js WA.evict.array(draft.commit.interrupted, \'commit.interrupted\', LIMITS.RESUME)' },
    // v2.216.0（优化 Q7）：回执凭据摘要（**对象形态**，键 -> {opId, at}）。cap 与
    //   core/commit.js 的 LIMITS.DIGESTS 同源；不登记会被 sizeAudit 报 unbounded。
    //   kind 必须是 object：登记成 array 会当场被 registryParity 报类型错配（与 binding 同族）。
    'commit.digests': { cap: 512, kind: 'object', site: 'commit.js WA.evict.object(draft.commit.digests, \'commit.receiptDigests\', Object.keys(draft.commit.digests))（登记键是状态路径 commit.digests，站点名是 commit.receiptDigests）' }
    // v2.13.0: 人物档案节（people.<id>.profile.<节>）的上限**逐节不同**，上面五条具名
    //   登记已足够说明「这些数组归谁管」；挤出侧站点 people.profile 的 path 是
    //   people.*.profile.*（per-call，写的时候才由 registry 逐节取值传入），
    //   不需要在登记表里再补一条通配键——补了反而会让 registryParity 的
    //   「每项登记都要有写入方」计数多算一项（实测触发 11 条既有断言失败）。
    //   （这条注释本身是留痕：撤掉的是**看起来更全**、实则会破坏既有对账的那条。）
  };
  // v1.4.0: 容量查找单一实现——精确键 → 下标归一化精确键 → 通配键 → null。
  // 通配键（wildcard:true）中 '*' 段匹配 1..n 个路径段（如 entityMemory.<type>.<idx>）；
  // sizeAudit（数组/对象分支）与 maintain 未登记判定共用本实现，防多路查找语义漂移。
  function matchWildcard(kSegs, pSegs) {
    const star = kSegs.indexOf('*');
    if (star < 0) return false;
    if (pSegs.length < kSegs.length) return false;   // '*' 至少吃 1 段
    const starExtra = pSegs.length - (kSegs.length - 1);
    for (let eat = 1; eat <= starExtra; eat++) {
      let ok = true;
      for (let si = 0; si < kSegs.length && ok; si++) {
        if (si === star) continue;
        const pi = si < star ? si : si + eat - 1;
        if (kSegs[si] !== pSegs[pi]) ok = false;
      }
      if (ok) return true;
    }
    return false;
  }
  // 只缓存静态登记路径，不缓存可变存档的值或体检结果。
  const capPaths = Object.keys(__BOUNDED_CAPS).map(function (key) {
    return { key: key, parts: key.split('.'), meta: __BOUNDED_CAPS[key] };
  });
  const exactCaps = capPaths.filter(row => !row.meta.wildcard);
  const wildcardCaps = capPaths.filter(row => row.meta.wildcard);
  function capsFor(pathStr) {
    if (!pathStr) return null;
    if (Object.prototype.hasOwnProperty.call(__BOUNDED_CAPS, pathStr)) return __BOUNDED_CAPS[pathStr];
    const norm = String(pathStr).replace(/\[(\d+)\]/g, '.$1');
    if (norm !== pathStr && Object.prototype.hasOwnProperty.call(__BOUNDED_CAPS, norm)) return __BOUNDED_CAPS[norm];
    const pSegs = norm.split('.');
    for (let i = 0; i < wildcardCaps.length; i++) {
      const row = wildcardCaps[i];
      if (matchWildcard(row.parts, pSegs)) return row.meta;
    }
    return null;
  }
  // v1.6.0: 登记表↔schema 物化一致性自检（单一实现）——找出「登记表声明但状态中不存在」的容器。
  // 通配键（按定义不在默认状态）不参与判定；精确键（array + object）一律纳入，
  // object 键同时校验「未物化」与「类型错配」（v1.7.0：与 array 同构收口，此前整体 continue 是盲区）。
  function registryParity() {
    const missing = [];
    for (let i = 0; i < exactCaps.length; i++) {
      const { key: k, meta, parts: segs } = exactCaps[i];
      const wantObj = meta.kind === 'object';
      let cur = memCache, okPath = true;
      for (let j = 0; j < segs.length; j++) {
        if (cur === null || cur === undefined || typeof cur !== 'object' || !(segs[j] in cur)) { okPath = false; break; }
        cur = cur[segs[j]];
      }
      let bad = false, reason = '';
      if (!okPath) { bad = true; reason = '未在骨架物化'; }
      else if (wantObj) {
        if (cur === null || typeof cur !== 'object' || Array.isArray(cur)) { bad = true; reason = '类型错配（应为普通对象）'; }
      } else if (!Array.isArray(cur)) { bad = true; reason = '类型错配（应为数组）'; }
      if (bad) missing.push({ path: k, cap: meta.cap, site: meta.site || '', kind: wantObj ? 'object' : 'array', reason: reason });
    }
    const checkedKeys = exactCaps.map(row => row.key);
    return { checked: checkedKeys.length, checkedKeys: checkedKeys, missing: missing, ok: missing.length === 0 };
  }
  // v0.1.48: 派生逻辑单一实现——sizeAudit 与 sizeAuditFull 共用，防两处语义单边漂移
  function memStateBytes() {
    try { return byteLen(JSON.stringify(memCache)); } catch (e) { return -1; }
  }
  function auditTotal() {
    const b = memStateBytes();
    return b >= 0 ? b : ((WA.store.saveStat ? WA.store.saveStat().bytes : 0) || 0);
  }
  // ── v2.275.0：瞬时快照行不参与容量盘点 ────────────────────────────────
  //   病（本轮实证）：真实跑完一轮注入后，`sizeAudit()` 的 unbounded 面恒带三条噪音：
  //     lastInjection.sources / lastInjection.slots.landed / lastInjection.slots.keys
  //   同族还有 nextTurnInjection.{required,conditional,suppress} 与顶层 slotErrors ——
  //   实测把这三族逐个塞进 store，各自都会新长出 unbounded 行（worldPulse 不会，它只有标量）。
  //
  //   根因不是「漏登记」：`__BOUNDED_CAPS` 是 **world state 容量登记表**，它的另一半用途是
  //   registryParity 的「每个登记键都在骨架里物化」判定。而这三族是**每轮整体覆盖的瞬时快照**
  //   （诊断/撤销读一次就过期），既不累积、也没有裁剪点可写 —— 给它们编一个 cap 等于凭空
  //   造一个假的「裁剪失效」判据，比噪音更糟。
  //
  //   为什么必须在本表里修而不是只改探针：这三族**会随 memCache 整份落盘**（core/store.js:599
  //   主键写、:4420 恢复点写都是 `JSON.stringify(memCache)`），且 `engines/chatcache.js` 的
  //   HEAVY_KEYS 已把三者列为「跨设备同步必须剥离」的名单 —— 也就是说产品自己就承认它们
  //   不是世界事实。既然如此，容量体检把它们报成「未见裁剪的持久数组」就是**读数本身在说错话**：
  //   真实用户每轮注入后，诊断面都会拿到这三条 unbounded（tool-diag 的 sizeAudit 段直接读它）。
  //
  //   判据与 chatcache 的 HEAVY_KEYS **同名同集合**（下方 TRANSIENT_SNAPSHOT_KEYS 是它的镜像，
  //   由 tests/settle-v2820.js 的成类锁盯着两处逐字相等，防单边漂移）。
  //   覆盖粒度：键本身及其全部子路径（`lastInjection.slots.landed` 这类由父键整体覆盖，
  //   父键既然不累积，子路径自然也不累积）。
  const TRANSIENT_SNAPSHOT_KEYS = ['lastInjection', 'slotErrors', 'nextTurnInjection'];
  /** 该路径是否落在瞬时快照键之下（含键本身） */
  function isTransientSnapshotPath(pathStr) {
    if (!pathStr) return false;
    const head = String(pathStr).replace(/\[(\d+)\]/g, '.$1').split('.')[0];
    return TRANSIENT_SNAPSHOT_KEYS.indexOf(head) >= 0;
  }
  /** 由数组明细派生 unbounded/suspects/drifted 结论 */
  function deriveAuditRows(arrays, minBytes, bloatBytes) {
    const BLOAT_MIN = (typeof bloatBytes === 'number' && bloatBytes > 0) ? bloatBytes : 65536;  // v1.8.0：字节膨胀告警阈值（默认 64KB）
    // 顶层路径才参与有界判定（a.b[0].c 这类元素内嵌数组由父容器隐式约束）
    const topRows = (arrays || []).filter(function (a) { return a.path.indexOf('[') < 0; });
    // v2.275.0：瞬时快照键整族摘除（理由见上方注释）。**只摘 unbounded 口径**——
    //   arrays（Top 容器排行）照旧保留它们，因为「这一轮注入快照多大」是有用的体积读数；
    //   被摘掉的只是「这条容器没有裁剪点 ⇒ 是容量洞」这个**结论**。两者不是一回事。
    const auditableRows = topRows.filter(function (a) { return !isTransientSnapshotPath(a.path); });
    const unregistered = auditableRows.filter(function (a) { return !a.bounded && a.len > 0; });
    // v0.1.48: 排序一律带 path 次级键——主键（bytes / 超容量）可能并列，
    // 而 sizeAudit(栈式DFS) 与 sizeAuditFull(分片合并) 的输入序不同，
    // 不稳定排序会让两入口结论逐字节不等。
    function byBytesDesc(x, y) { return (y.bytes - x.bytes) || (x.path < y.path ? -1 : x.path > y.path ? 1 : 0); }
    function byExcessDesc(x, y) { return ((y.len - y.cap) - (x.len - x.cap)) || (x.path < y.path ? -1 : x.path > y.path ? 1 : 0); }
    const suspects = unregistered.filter(function (a) { return a.bytes >= minBytes; }).sort(byBytesDesc);
    // v0.1.44 漂移：已登记容器长度超出 cap —— 白名单自身失效的信号
    const drifted = topRows.filter(function (a) { return a.bounded && a.cap !== null && a.len > a.cap; }).sort(byExcessDesc);
    // v1.8.0：字节膨胀维度——已登记容器条数合规（未进 drifted）但序列化字节超阈，体积风险此前静默
    const bloat = topRows.filter(function (a) { return a.bounded && typeof a.cap === 'number' && a.cap > 0 && a.len <= a.cap && a.bytes >= BLOAT_MIN; }).sort(byBytesDesc);
    return {
      unbounded: unregistered.map(function (a) { return a.path; }),
      suspects: suspects.map(function (a) { return { path: a.path, len: a.len, bytes: a.bytes }; }),
      drifted: drifted.map(function (a) { return { path: a.path, len: a.len, cap: a.cap, bytes: a.bytes, site: a.site }; }),
      bloat: bloat.map(function (a) { return { path: a.path, len: a.len, cap: a.cap, bytes: a.bytes, site: a.site }; })
    };
  }
// ── v2.553.0：载入体检（诊断先于治疗）──────────────────────────────
/**
 * 体检规格：以 `defaultWorldState()` 为「应该有什么」，不另抄一份键名单。
 * 为什么不能抄：抄一份 = 第三处真源；骨架加一个键而表没跟，体检就永远报「健康」，
 *   而且是**看起来正常的那种健康**（本仓反复治理的形态）。
 * 默认值是 null / undefined 的键**不猜类型**：null 的意思是「这里可以没有」，
 *   任何类型都不该被判成错（否则一载入就先冤枉一份好档）。
 */
function loadAuditSpec() {
  const d = defaultWorldState();
  const keys = Object.keys(d);
  const types = {};
  keys.forEach(function (k) {
    const v = d[k];
    if (v === null || typeof v === 'undefined') return;
    types[k] = Array.isArray(v) ? 'array' : typeof v;
  });
  return { require: keys, types: types, versionKey: 'schemaVersion', knownVersions: [SCHEMA_VERSION] };
}
/**
 * 载入体检：**只读、只记、不修**。
 *
 * 三条口径（缺一不可）：
 *   ① **在治疗之前**：调用点必须在 migrate / ensureShape 之前（顺序即语义，锁里用行号钉住）。
 *      治过之后再量，量到的永远是「健康」——这正是本仓既有 `lastFix` 的问题：
 *      它记的是「补了哪几个键」，而缺键在 migrate 的 `Object.assign` 里就被补完了，于是它恒报 0。
 *   ② **不在载入路径上做决定**：体检结论**不阻断**载入、不改 memCache、不写盘。
 *      `save-audit` 的设计边界是「只说话不动手」，这里也不许越界。
 *   ③ **缺席要明说**：`WA.saveAudit` 没装载时记 `source:'engine-absent'` 并**不**写 ok:true ——
 *      「没有体检」与「体检通过」在读数上必须可分，否则又是一个看起来正常的绿。
 */
function auditLoadedArchive(payload) {
  const rec = { at: clockWall(), ok: null, problemCount: 0, problems: [], codes: {},
    version: null, bytes: null, truncated: false, codesCapped: false, source: null, error: null };
  const A = WA.saveAudit;
  // 守卫用别名，调用**用全名**：本仓的调用点计数是按字面量扫的（v2.552.0 那把锁
  //   数的就是 `saveAudit.audit`），写成 `A.audit(...)` 会让「真调用」与「零调用」
  //   在读数上同形 —— 本批第一版正是这么写的，于是 v2552 的 B4 报 0 而实际已经接了线。
  if (!A || typeof A.audit !== 'function') {
    rec.source = 'engine-absent';
    __loadStat.lastAudit = rec;
    return rec;
  }
  try {
    const r = WA.saveAudit.audit(payload, loadAuditSpec());
    rec.source = 'save-audit';
    rec.ok = r.ok === true;
    rec.problemCount = r.problemCount;
    rec.version = r.version;
    rec.bytes = r.counts ? r.counts.bytes : null;
        rec.problems = (r.problems || []).slice(0, 12);   // 只留前 12 条：再多的档已经坏了，列几百行没人看
        // 归因取**全量**（r.codeCounts），不是从 problems 里数：
        //   明细会被 MAX_PROBLEMS 截断，而 missing 是**先**推入的，于是排后面的
        //   bad-type / unknown-version 会被整体挤出统计 ——「237项问题，全都是缺键」这种
        //   看起来很确定的错读数，比不报更坏。恒等式（各码之和 === problemCount）由锁钉住。
        const __cc = (r.codeCounts && typeof r.codeCounts === 'object') ? r.codeCounts : null;
        if (__cc) {
          Object.keys(__cc).forEach(function (c) { rec.codes[c] = __cc[c]; });
        } else {
          // 老引擎（无 codeCounts）：退回按明细数，并**明确记下这是截断口径**
          (r.problems || []).forEach(function (p) {
            const c = String(p.code || 'unknown');
            rec.codes[c] = (rec.codes[c] || 0) + 1;
          });
          rec.codesCapped = true;
        }
    rec.truncated = r.problemCount > rec.problems.length;
  } catch (e) {
    // 体检自身炸了：记下来但**不阻断载入**（载入是主路径，体检是观测）。
    rec.source = 'audit-error';
    rec.ok = null;
    rec.error = String((e && e.message) || e);
    try { WA.log('error', 'store.init：载入体检自身异常（本次不阻断载入，但「体检结论」不可用）', e); } catch (e2) {}
  }
  __loadStat.lastAudit = rec;
  return rec;
}

// ── v2.554.0：写前预演（只判「形态漂移」）──────────────────────────────
// 为什么落在这里：`engines/write-rehearsal.js`（v2.531.0）的契约是「把结构校验挪到落盘之前」，
//   而它到 v2.554.0 之前**零产品调用**。勘察时量到两件事，缺一不可：
//     ① `WA.schema.list() === []` —— 全仓没有任何 schema 登记，所以 rehearse 拿不到 validator，
//        直接接只会整单拒 `no-validator`（等于没接）；
//     ② 反过来，随手塞一个「永远放行」的 validator 会让它 `ok:true`（实测 accepted=['people.p1.name']）
//        —— **假接线长得和真接线一样绿**。这一条已在 tests/patch-rehearsal-wire-v2554.js 里钉成负控。
// 故本批先做两件最小的事：落下第一个真 schema（`storePatch`），再把预演接到**唯一的按路径写口**
//   `store.patch`（11 个产品调用点，路径形态都是 a.b）。
//
// 口径（写进注释，因为它就是判据）：
//   ① **只拦容器级形态漂移**：array / object / 标量 三类之间互改 ⇒ 拒。这才是 save-audit 在载入时
//      报的 `bad-type` 那类腐蚀（把分区写成字符串、把数组写成对象）的正身；**标量↔标量不拦** ——
//      宽松代码里 `''` → 0 到处都是，拦它会立刻引发一片误伤，那是另一件事，要单独量它有多少、该不该改。
//   ② **预演不判「值好不好」**：只判形态。字段级语义（长度 / 枚举 / 范围）不在本口，别在这里长。
//   ③ **缺席要如实标**：引擎没装载 / schema 没装载 / 路径形态不合法 / 预演自己炸了 ⇒ `skipped` 写明，
//      **放行**并保持旧行为（fail-open）。预演是新增的观测 + 闸门，不许把「原本能写」变成「写不了」；
//      `patch` 对坏 path 的旧契约是「不引入新的抛出路径」，这条就是守它。
//   ④ 只有 `code === 'type-conflict'` 才拒写；其余拒收一律走 skipped，不改行为。
const PATCH_SCHEMA = {
  type: 'object',
  fields: {
    path: { type: 'string', required: true, pattern: '^[A-Za-z_$][\\w$]*(\\.[A-Za-z_$][\\w$]*)*$' },
    value: { type: 'any' }
  },
  // 未知字段保留（本仓纪律：未知字段保留不执行，不因多字段而拒）
  unknown: 'keep'
};
/** 形态三分类。null / undefined 一律 **absent**：不存在的节点没有形态，故「缺席 → 任意」永远放行。 */
function patchClassOf(v) {
  if (v === null || v === undefined) return 'absent';
  if (Array.isArray(v)) return 'array';
  if (typeof v === 'object') return 'object';
  return 'scalar';
}
/** 让 `storePatch` 进注册表（幂等）。schema 模块缺席 ⇒ false，预演走 skipped，不假装通过。 */
function ensurePatchSchema() {
  const S = WA.schema;
  if (!S || typeof S.define !== 'function' || typeof S.list !== 'function') return false;
  try {
    const has = (S.list() || []).some(function (x) { return x && x.name === 'storePatch'; });
    if (!has) S.define('storePatch', PATCH_SCHEMA);
    return true;
  } catch (e) { return false; }
}
/**
 * 写前预演一次 `store.patch`。
 * 返回 `{skipped, ok, code, rejected}`：`skipped` 非空 = **没判**（放行）；`ok === false` 才是真拒。
 */
function rehearsePatch(path, value, before) {
  const rec = { skipped: '', ok: null, code: '', rejected: [] };
  try {
    const WR = WA.writeRehearsal;
    if (!WR || typeof WR.rehearse !== 'function') { rec.skipped = 'engine-absent'; return rec; }
    if (typeof WR.checkPath === 'function' && WR.checkPath(path)) { rec.skipped = 'bad-path'; return rec; }
    if (!ensurePatchSchema()) { rec.skipped = 'schema-absent'; return rec; }
    const was = patchClassOf(before);
    const now = patchClassOf(value);
    // 口径①：标量↔标量放行；任一侧缺席放行。
    const conflict = (was !== 'absent' && now !== 'absent' && was !== now
      && !(was === 'scalar' && now === 'scalar'));
    const verdict = function () {
      if (conflict) return { ok: false, errors: [{ field: '', code: 'type-conflict', expected: was, actual: now }] };
      return { ok: true };
    };
    const known = function (n) {
      try { return (WA.schema.list() || []).some(function (x) { return x && x.name === n; }); }
      catch (e) { return false; }
    };
    const r = WR.rehearse({ schema: 'storePatch', ops: [{ path: path, value: value }] },
      { validate: verdict, known: known });
    rec.ok = !!(r && r.ok === true);
    rec.rejected = (r && r.rejected) ? r.rejected.slice(0, 4) : [];
    rec.code = rec.rejected.length ? String(rec.rejected[0].code || '') : '';
    return rec;
  } catch (e) {
    // 预演自己炸了：如实标，放行（口径③）—— 观测不许把主路径拖死。
    rec.skipped = 'rehearse-error';
    rec.error = String((e && e.message) || e);
    return rec;
  }
}
  const store = WA.store = {
    SCHEMA_VERSION,
    /** v0.1.44: 有界容器登记表只读副本（测试反查源码一致性用）；v1.0.0: 透传 kind（array|object） */
    capsFor: capsFor,
    registryParity: registryParity,
    sizeCaps() { const c = {}; Object.keys(__BOUNDED_CAPS).forEach(function (k) { c[k] = { cap: __BOUNDED_CAPS[k].cap, site: __BOUNDED_CAPS[k].site, kind: __BOUNDED_CAPS[k].kind || 'array', wildcard: __BOUNDED_CAPS[k].wildcard === true ? true : undefined }; }); return c; },
    /**
     * v2.275.0：瞬时快照键名单只读副本（容量体检的豁免面）。
     *
     * 为什么必须**转出**而不是留在闭包里：这份名单是 `engines/chatcache.js` HEAVY_KEYS
     *   的镜像，两处必须逐字相等 —— 一处管「跨设备同步剥离什么」，一处管「容量体检豁免什么」。
     *   任何一边单独增删都会让同一批字段在两个面上得到相反结论（同步时被当脏数据剥掉、
     *   体检时被当容量洞上报）。测试侧靠本口拿到现场值，与 chatcache 导出面对账，
     *   不允许测试自己抄一份字面量（抄一份就等于第三处真源）。
     */
    /**
     * OPV23-4: 时空分支秒级差分试演（Time-Travel Fork）沙盒
     * 纯内存克隆一份不可变影子树，与当前生产 state 隔离，试演完毕直接丢弃。
     */
    forkBranch: function (branchId) {
      const live = (typeof getLiveState === 'function') ? getLiveState() : (window.WorldAxis && window.WorldAxis.store && window.WorldAxis.store.get ? window.WorldAxis.store.get() : {});
      let clone = null;
      try {
        clone = JSON.parse(JSON.stringify(live || {}));
      } catch (e) {
        clone = Object.assign({}, live || {});
      }
      clone.__forkId = branchId || (WA.rand ? WA.rand.id('fork_', 7, 'id') : 'fork_0000000');
      clone.__isShadowFork = true;
      clone.__forkedAt = clockNow('store.fork');
      return {
        ok: true,
        forkId: clone.__forkId,
        state: clone,
        diff: function (newState) {
          const s1 = clone, s2 = newState || {};
          const keys = Array.from(new Set(Object.keys(s1).concat(Object.keys(s2)))).filter(function (k) { return !k.startsWith('__'); });
          const changes = [];
          keys.forEach(function (k) {
            const v1 = JSON.stringify(s1[k]), v2 = JSON.stringify(s2[k]);
            if (v1 !== v2) changes.push({ key: k, before: s1[k], after: s2[k] });
          });
          return { ok: true, forkId: clone.__forkId, divergenceCount: changes.length, changes: changes };
        }
      };
    },

    /**
     * OPV23-6: 资源因果排他租约锁与并发竞态围栏
     * 悲观互斥锁，多引擎争夺同一关键资源（粮食/金库/军备）时仲裁配给，杜绝负库存。
     */
    acquireResourceLease: function (resourceUri, claimAmount, priority) {
      if (!window.__WA_RESOURCE_LEASES) window.__WA_RESOURCE_LEASES = {};
      const uri = String(resourceUri || 'global:resource');
      const amount = Math.max(0, Number(claimAmount) || 0);
      const prio = Number(priority) || 10;
      const existing = window.__WA_RESOURCE_LEASES[uri];

      if (existing && existing.active) {
        if (prio <= existing.priority) {
          return {
            ok: false,
            refusal: 'resource-lease-conflict-exhausted',
            hint: '资源已被更高/同等优先级租约锁定: ' + uri
          };
        }
        existing.active = false;
      }

      const token = WA.rand ? WA.rand.id('lease_', 7, 'id') : 'lease_0000000';
      window.__WA_RESOURCE_LEASES[uri] = {
        token: token,
        resourceUri: uri,
        amount: amount,
        priority: prio,
        active: true,
        at: clockNow('store.lease')
      };
      return { ok: true, leaseToken: token, resourceUri: uri, amount: amount, priority: prio };
    },

    releaseResourceLease: function (leaseToken) {
      if (!window.__WA_RESOURCE_LEASES) return { ok: false, refusal: 'no-active-leases' };
      const leases = window.__WA_RESOURCE_LEASES;
      for (const uri in leases) {
        if (leases[uri].token === leaseToken) {
          leases[uri].active = false;
          delete leases[uri];
          return { ok: true, releasedToken: leaseToken };
        }
      }
      return { ok: false, refusal: 'lease-not-found' };
    },

    transientSnapshotKeys() { return TRANSIENT_SNAPSHOT_KEYS.slice(); },
    //   v2.275.0 收口：`isTransientSnapshotPath` **不导出**。
    //     它一度跟着名单一起转出，死导出门禁当场判 self-only（core/store.js 内部自用、
    //     外部零引用）—— 也就是「过度导出」。判据说的没错：`deriveAuditRows` 是本模块的
    //     私有派生步骤，谁要判「某路径是否被豁免」应当问读数（unbounded 里有没有它），
    //     而不是自己再调一遍产品内部谓词 —— 那等于把判据建在产品实现上，两处一起漂。
    //     名单（transientSnapshotKeys）仍然转出：它是**契约**，要跟 chatcache 的 HEAVY_KEYS 对账；
    //     谓词是**实现**，转出只会长出第二个真源。
    defaultWorldState,
    chatId: getChatId,        // v0.9.1: 供导出/诊断读取当前聊天id
    /** v2.159.0（TP1/TP2/TP4）：当前聊天纪元。init()（含切聊天）自增，是「这还是当初那个局吗」的权威判据。 */
    epoch: function () { return __epoch; },
    /** v2.159.0（TP1）：已确认落盘态的读集版本（`__committed`，不是 `memCache`）。
     *   为什么取 `__committed` 而不是内存态：`meta.stateRev` 只在**写后读回校验通过**时推进，
     *   而 `memCache` 可能带着一批尚未落盘的候选。票据要回答的是「世界是否已经换了一代」，
     *   拿未落盘的中间态当版本，会让同一批里的多次写回互相判过期（TP2 注释里那条饿死路径）。 */
    committedRev: function () {
      try { return (__committed && __committed.meta && typeof __committed.meta.stateRev === 'number') ? __committed.meta.stateRev : 0; } catch (e) { return 0; }
    },
    /**
     * v2.159.0（TP1/TP2/TP4）：取一张**异步归属票据**。在发出请求**之前**调用。
     * @param {string} [site] 调用点名字（只进台账，不参与比对）
     * @param {{dep?:function, key?:string}} [opt]
     *   · `dep` —— **依赖读面指纹**：返回一个字符串，取票时算一次、结算时再算一次。
     *     它答的是「这次写回依赖的那些输入，还是当初那份吗」。为什么必须由调用方给：
     *     只有调用方知道自己的结论依赖哪几格（摘要依赖压缩游标、档案依赖人物行）；
     *     由 store 统一给一个「世界版本」会把无关更新也算进去 —— 那正是 TP2 点名的
     *     「一次无关状态更新使所有摘要永久饿死」。
     *   · `key` —— **相同输入去重键**：同一 key 已有在册票据时，本次取票直接拒
     *     （`duplicate-inflight`）。为什么要它：并发两次同范围请求各自 await，
     *     回来时两条都会过归属检查，于是同一段被压两遍（重复入账，读数还都对）。
     * @returns {ok, ticket, chatId, epoch, rev, at} 或 {ok:false, reason}
     */
    claimAsync: function (site, opt) {
      opt = opt || {};
      pruneClaims();
      const chatId = getChatId();
      const key = (typeof opt.key === 'string' && opt.key) ? opt.key.slice(0, 80) : null;
      if (key && __claimKeys[key]) {
        return claimBlock('duplicate-inflight', '同一输入已有在册票据（并发重复请求）—— 本次不重复受理',
          { key: key, holder: __claimKeys[key] });
      }
      let dep = null;
      if (typeof opt.dep === 'function') { try { const d = opt.dep(); dep = (d === null || d === undefined) ? '' : String(d); } catch (e) { dep = null; } }
      __claimSeq++;
      const ticket = 'c' + __claimSeq.toString(36) + '-' + clockWall().toString(36);
      __claims[ticket] = { at: clockWall(), chatId: chatId, epoch: __epoch, rev: this.committedRev(),
        site: String(site == null ? '' : site).slice(0, 40),
        dep: dep, depFn: (typeof opt.dep === 'function') ? opt.dep : null, key: key };
      if (key) __claimKeys[key] = ticket;
      __claimStat.issued++; __claimStat.lastReason = 'issued';
      return { ok: true, ticket: ticket, chatId: chatId, epoch: __epoch, rev: __claims[ticket].rev, at: __claims[ticket].at };
    },
    /**
     * v2.159.0：落地前复核。返回 `{ok:true}` 才允许写回；否则调用方**必须**丢弃这次结果。
     *   四条判据（聊天 / 纪元 / 读集版本 / 依赖读面），前两条默认拒收、第三条默认只记账
     *   （理由见上方常量段）、第四条按调用方给的指纹精确判（变了即拒收 —— 它本来就是为
     *   「这一次写回依赖的输入」定制的，比全局版本精确得多）。
     *   放行时票据即消费（一次票一次落地）；拒收时也消费 —— 一张废票不该被反复拿去试。
     * @param {string} ticket claimAsync 返回的票号
     * @param {{site?:string, strictRev?:boolean}} [opt]
     */
    settleAsync: function (ticket, opt) {
      opt = opt || {};
      if (ticket === undefined || ticket === null || typeof ticket !== 'string' || !ticket) {
        return claimBlock('missing-key', '票号必填（claimAsync 返回的那个）', { site: opt.site || null });
      }
      const c = __claims[ticket];
      if (!c) return claimBlock('missing-key', '票号不在册（已过期或被挤出）', { ticket: ticket, site: opt.site || null });
      delete __claims[ticket];
      if (c.key && __claimKeys[c.key] === ticket) delete __claimKeys[c.key];
      const nowChat = getChatId();
      if (c.chatId !== nowChat) {
        // 本轮实证的缺陷形态：A 的预览/响应落到 B。带上两面，调用方与用户都看得见「从哪来到哪去」。
        return claimBlock('foreign-chat', '请求发出后已切换聊天（' + c.chatId + ' → ' + nowChat + '）',
          { was: { chatId: c.chatId, epoch: c.epoch }, now: { chatId: nowChat, epoch: __epoch }, site: opt.site || c.site || null });
      }
      if (c.epoch !== __epoch) {
        // 同聊天但纪元已换（重载/重新 init）：内存里那些「请求发出时的现场」已经不是同一份了。
        return claimBlock('stale-epoch', '请求发出后聊天纪元已推进（' + c.epoch + ' → ' + __epoch + '）',
          { was: { epoch: c.epoch, rev: c.rev }, now: { epoch: __epoch, rev: this.committedRev() }, site: opt.site || c.site || null });
      }
      // 依赖读面：调用方给的指纹变了 ⇒ 这次的结论已经建立在过期的输入上。
      //   为什么排在 rev 之前：它比 rev 精确 —— rev 变了可能与本结论无关（只记账），
      //   而指纹变了就一定是本结论的输入被动过（拒收才是对的，不是饿死）。
      if (c.depFn) {
        let nowDep = null;
        try { const d = c.depFn(); nowDep = (d === null || d === undefined) ? '' : String(d); } catch (e) { nowDep = null; }
        if (c.dep !== nowDep) {
          __claimStat.lastDepChanged = true;
          return claimBlock('dep-changed', '写回所依赖的输入已变化（依赖读面指纹不一致）—— 这次结论建立在过期的输入上',
            { was: { dep: c.dep }, now: { dep: nowDep }, site: opt.site || c.site || null });
        }
      }
      const nowRev = this.committedRev();
      const revChanged = (c.rev !== nowRev);
      if (revChanged) {
        __claimStat.lastRevChanged = true;
        if (opt.strictRev) {
          return claimBlock('stale-rev', '世界读集版本已变化（' + c.rev + ' → ' + nowRev + '）且调用方要求严格',
            { was: { rev: c.rev }, now: { rev: nowRev }, site: opt.site || c.site || null });
        }
      }
      __claimStat.passed++; __claimStat.lastReason = revChanged ? 'passed-rev-changed' : 'passed';
      return { ok: true, revChanged: revChanged, was: { chatId: c.chatId, epoch: c.epoch, rev: c.rev }, now: { rev: nowRev }, site: opt.site || c.site || null };
    },
    /** v2.159.0：主动丢弃一张票（用户取消 / 请求失败）。只能丢自己的票号。 */
    dropAsync: function (ticket) {
      if (typeof ticket !== 'string' || !ticket || !__claims[ticket]) return { ok: false, reason: 'not-found' };
      const c = __claims[ticket];
      if (c && c.key && __claimKeys[c.key] === ticket) delete __claimKeys[c.key];
      delete __claims[ticket];
      return { ok: true, ticket: ticket };
    },
    /** v2.159.0（TP2）：**依赖读面基座**（指纹函数只住一处，消费者只消费）。 */
    fnv1a: fnv1a,
    floorSig: floorSig,
    recentSig: recentSig,
    peopleSig: peopleSig,
    /** v2.159.0：异步归属票据只读视图（tool-diag / 面板 / 专锁消费）。 */
    claimStat: function () {
      return { issued: __claimStat.issued, passed: __claimStat.passed, blocked: __claimStat.blocked,
        expired: __claimStat.expired, live: Object.keys(__claims).length, keys: Object.keys(__claimKeys).length,
        cap: CLAIM_CAP, ttlMs: CLAIM_TTL_MS,
        lastReason: __claimStat.lastReason, lastRevChanged: __claimStat.lastRevChanged,
        lastDepChanged: __claimStat.lastDepChanged,
        byReason: Object.assign({}, __claimStat.byReason) };
    },

    init() {
      // v0.1.35: 聊天切换/重载时，作废在飞写合并批——旧聊天的未落盘改动不再写向新聊天键
      __epoch++;
      if (__batch.depth > 0) {
        __batch.orphaned = true; __batch.dirty = false;
        WA.log('warn', '聊天切换时存在在飞写合并批：已作废其未落盘改动（防跨聊天污染）');
      }
      // v2.553.0：留下「这次是不是从盘上读出来的」——体检只对**真读出来的那份**做。
      //   全新聊天拿到的是 defaultWorldState()，对它体检恒绿，那条绿没有任何信息量，
      //   却会让面板上的「存档体检」显示「N 次」（把「新建」读成「体检过」）。
      const __loadedFromDisk = this.load();
      memCache = __loadedFromDisk || defaultWorldState();
      // v2.553.0：**诊断先于治疗**。这一行必须在下面 migrate / ensureShape **之前**跑完。
      //   病（实测）：migrate 的第一句是 `Object.assign(defaultWorldState(), state)`，缺的键在这一步
      //   就被默认骨架补齐；随后 ensureShape 面对的是「已经补齐的」对象，于是 lastFix 恒报
      //   filled=0 / missingTotal=0。一份缺 30+ 键的旧档载入之后，「它缺过键」这件事**零记录**——
      //   `save-audit` 的头注释把这种结构叫「既诊断又治疗的器官」，这里就是它最典型的一处。
      //   体检结论落 __loadStat.lastAudit（诊断面可读）+ 有议题时一行 warn（只报一次，不刷屏）。
      //   它不阻断载入、不改 memCache、不写盘：载入是主路径，体检只负责说话。
      try {
        if (__loadedFromDisk) {
          const __ar = auditLoadedArchive(__loadedFromDisk);
          // 同一条结论只报一次（指纹 = 聊天 + 版本 + 各项计数）。
          //   为什么必须节流：init() 在**每次切聊天**都会跑，而旧档在修好之前会一直报同一组数
          //   —— 本仓对存储卫生那条告警用的就是同一套指纹幂等（`__keyHygieneScanSig`）。
          //   不节流的后果不是「多一行日志」，是用户把整类告警当背景音（告警疲劳），
          //   于是真正的新议题也看不见了。
          const __sig = [getChatId(), String(__ar.version), __ar.problemCount,
            Object.keys(__ar.codes).sort().map(function (c) { return c + '=' + __ar.codes[c]; }).join(',')].join('|');
          if (__ar.problemCount > 0 && __sig !== __lastAuditSig) {
            __lastAuditSig = __sig;
            const __brief = Object.keys(__ar.codes).map(function (c) { return c + ':' + __ar.codes[c]; }).join(' / ');
            WA.log('warn', 'store.init：载入体检发现 ' + __ar.problemCount + ' 项存档结构问题（' + __brief + '）'
              + '，版本=' + String(__ar.version) + ' —— 这是**治疗前**的记录；接下来的 migrate / ensureShape 会把它们补好，'
              + '补好之后再次载入就看不到了（明细见 store.loadStat().lastAudit）');
          } else if (__ar.problemCount === 0) {
            __lastAuditSig = __sig;   // 干净档也记指纹：之后若同一聊天变脏，指纹变了才会报
          }
        }
      } catch (eAL2) { try { WA.log('error', 'store.init：载入体检调用点异常（不阻断载入）', eAL2); } catch (e3) {} }
      __committed = memCache;   // v2.113.0（A1）：新纪元以磁盘为准，内存与已确认态同步
      try {
        if (WA.plugin && typeof WA.plugin.fire === 'function') {
          WA.plugin.fire('afterLoad', { chatId: getChatId() });
        }
      } catch (eAL) {}
      // v2.108.0 (plan-1 #18): a fresh load starts a new backup cycle -- the first
      //   successful save of this session refreshes the `_bak` baseline once.
      try { __bakDone[getChatId()] = false; } catch (eB) {}
      __migrateReport = null;   // v0.1.47: 报告以「本次载入」为边界，不跨载入粘留（防议题永久挂红）
      // v0.5.0: 跨实例实时感知钩子（幂等安装）
      try { installStorageHook(); } catch (e) {}
      try { if (memCache && memCache.meta && typeof memCache.meta.stateRev === 'number') __seenRev = memCache.meta.stateRev; } catch (e) {}
      // v0.5.0: init = 以磁盘为准重新同步内存 → 「内存已落后」条件此刻消解，清零外部写入标记。
      // 否则用户按提示刷新/切换聊天后警告仍不消失（顽固误报）。冲突审计与现场列表属历史事实，保留。
      try { __externalWrite.count = 0; __externalWrite.lastAt = 0; __externalWrite.lastKey = null; __externalWrite.lastRev = 0; __externalWrite.lastWriter = null; __externalWrite.staleSince = 0; } catch (e) {}
      // v0.1.49: 恢复当前聊天的事件日志与工作流历史
      try { if (WA.loadEventLog) WA.loadEventLog(); } catch (e) {}
      try { if (WA.workflow && WA.workflow.loadHistory) WA.workflow.loadHistory(); } catch (e) {}
      // v0.1.50: 恢复当前聊天的撤销台账
      try { if (WA.render && WA.render.loadUninjectLedger) WA.render.loadUninjectLedger(); } catch (e) {}
      // v0.1.52→0.1.54: 存储键卫生静默巡检——init 时 dry-run 一次，大额可回收仅留痕告警（不自动删，删否属用户决策）。
      // 节流纯指纹幂等（v0.1.54 定稿）：每次 init 都 dry-run（枚举 <10ms，无需时间窗——时间窗会制造「窗内新垃圾不可见」陷阱），
      // 清理计划指纹变化（新垃圾集出现/清理后消失）才告警；同指纹重复 init 静默。
      try {
        if (WA.store.maintain) {
          // v0.4.0: 统一健康巡视——把分散信号收敛为健康分，并在体积超阈值时自动执行安全回收子集。
          // 自动边界（严格保守）：仅回收过期诊断/孤儿恢复点/隔离溢出；当前聊天、settings、wb、
          // state 本体、可解析隔离现场永不自动动。动作全部进 maintainStat 审计。
          const m = WA.store.maintain({ apply: true, deep: false, minFreedBytes: 256 * 1024 });
          // v0.5.0: 指纹只取「卫生范畴」议题——否则 diag.budget / integrity / concurrent / rescue
          // 等无关议题的等级抖动会改变签名，使同一垃圾集反复告警（告警疲劳）。
          const hySig = m.issues
            .filter(function (x) { return /^(hygiene|quarantine|state)\./.test(x.key); })
            .map(function (x) { return x.key + ':' + x.level; })
            .sort().join('|');
          const sig = (m.planKeys || []).join('|') + '#' + hySig;
          const changed = sig !== __keyHygieneScanSig;
          __keyHygieneScanSig = sig;
          // 分级（严格沿用 v0.1.52 告警门槛「可回收 >256KB」）：
          //   ① 已自动回收 → warn（动作必留痕）
          //   ② 大额可回收（>256KB）→ warn（v0.1.52 契约；指纹节流，首见一次）
          //   ③ 健康降级 → warn（新增能力；指纹节流）
          //   ④ 其余（小额可回收 / 轻微议题）→ info，不污染 warn 计数
          const bigReclaim = m.signals.reclaimable > 0 && m.signals.reclaimableBytes > 256 * 1024;
          if (m.applied && m.applied.removed > 0) {
            WA.log('warn', '存储键卫生：已自动回收 ' + m.applied.removed + ' 个「聊天已消失」的残留键 / ' + Math.round(m.applied.freedBytes / 1024) + 'KB（健康分 ' + m.score + '，' + m.level + '）——现有聊天/设置/世界书/隔离现场未动');
          } else if (changed && bigReclaim) {
            WA.log('warn', '存储键卫生：发现 ' + m.signals.reclaimable + ' 个过期键可回收 ' + Math.round(m.signals.reclaimableBytes / 1024) + 'KB（健康分 ' + m.score + '）——诊断面板「存储键体检」可执行清理');
          } else if (changed && m.level === 'degraded') {
            WA.log('warn', '存储键卫生：健康分 ' + m.score + '（降级），' + m.issues.length + ' 项议题' + (m.issues.length ? '——' + m.issues[0].detail : ''));
          } else if (changed && m.issues.length) {
            WA.log('info', '存储键卫生：健康分 ' + m.score + '，' + m.issues.length + ' 项议题——' + m.issues[0].detail);
          }
        } else if (WA.store.sweepStaleKeys) {
          const plan = WA.store.sweepStaleKeys({});   // 回退路径：仅在缺 maintain 时保留旧 dry-run 指纹告警
          const sig = (plan.remove || []).map(function (r) { return r.key; }).sort().join('|');
          const changed = sig !== __keyHygieneScanSig;
          __keyHygieneScanSig = sig;
          if (changed && plan.remove.length && plan.freedBytes > 256 * 1024) {
            WA.log('warn', '存储键卫生：发现 ' + plan.remove.length + ' 个过期键可回收 ' + Math.round(plan.freedBytes / 1024) + 'KB，诊断面板「存储键体检」可执行清理');
          }
        }
      } catch (e) {}
      // ── v2.162.0（TP7）：**未来档拒收**（载入路径的第一道门，与 migrate 内部守卫同源）──
      //   实测现场（无头）：把 schemaVersion=6 写入存档后调 init()，旧代码走的是
      //   「非空且低于当前版本」这条判断的**否分支** —— 于是未来档**压根不进 migrate**，
      //   而是直接跌到 ensureShape 并被 save() 写回磁盘：实测 3691 字节 → 3730 字节
      //   （旧代码拿**自己的骨架**补齐了一份未来存档）。
      //   同仓 tool-snapshot.validate 对同一件事的处置是**拒收**（'存档 schema 6 高于当前 1
      //   （请升级扩展）'），故此处对齐它：拒收、不写入、不归一版本号。
      //   为什么早退落在这里而不是 load 里：这是全函数**最后一个可能写盘的分支之前**的位置，
      //   且与下方迁移早退共用同一个读数面。放进 load 会让「载入失败」与「拒收」同形。
      const __futureV = (memCache && typeof memCache.schemaVersion === 'number') ? memCache.schemaVersion : null;
      if (__futureV !== null && __futureV > SCHEMA_VERSION) {
        __migrateReport = { from: __futureV, to: __futureV, path: [], steps: 0, failed: [],
          refused: 'future-schema', current: SCHEMA_VERSION, at: clockWall() };
        __loadStat.migrateRefused = (__loadStat.migrateRefused || 0) + 1;
        __loadStat.lastRefused = { from: __futureV, current: SCHEMA_VERSION, at: clockWall() };
        WA.log('error', 'store.init：存档 schema v' + __futureV + ' 高于当前代码 v' + SCHEMA_VERSION
          + '——**已拒收不降级**（请升级扩展；本次未改写任何存档字节）');
        return;
      }
      if (!memCache.schemaVersion || memCache.schemaVersion < SCHEMA_VERSION) {
        this.createRecoveryPoint(); // 升级前先留恢复点
        const __migIn = memCache;
        memCache = this.migrate(memCache);
        // v2.162.0（TP7）：迁移**拒收**（未来档）时不得落盘——旧代码无权把低版本号写回磁盘。
        //   （守卫在 migrate 内；此处的判据是「回来的对象还是同一个 / 版本号没被归一」。）
        const __migRep = __migrateReport;
        if (__migRep && __migRep.refused) {
          __loadStat.lastRefused = { from: __migRep.from, current: __migRep.current, at: __migRep.at };
          return;
        }
        this.save();
      }
      // v0.1.45: 结构自愈——版本号相同但字段较旧（分阶段演进的历史存档）同样补齐
      const __shapeSink = [];
      const shapeFix = ensureShape(memCache, defaultWorldState(), __shapeSink);
      // v0.1.45: lastFix 记录本次载入结果（议题据此报，避免状态恢复后永久挂红）；
      //   healed/shapeConflicts 为历史累计，供回溯「是否曾发生过」
      __loadStat.lastFix = { filled: shapeFix.filled, conflicts: shapeFix.conflicts, at: clockWall(),
        // v2.524.0（OPV27-8）：缺键清单——「补了哪几个键」不再只有一个总数。
        //   上限 40 条：再多的档已经坏了，列一张几百行的清单没有用，给总数即可。
        missing: __shapeSink.slice(0, 40), missingTotal: __shapeSink.length };
      if (shapeFix.filled > 0) {
        __loadStat.healed += shapeFix.filled;
        const __missBrief = __shapeSink.slice(0, 3).map(function (m) { return m.path; }).join('、');
        WA.log('warn', '载入状态缺失 ' + shapeFix.filled + ' 个字段，已按默认值补齐（旧存档兼容）'
          + (__missBrief ? '：' + __missBrief + (__shapeSink.length > 3 ? ' 等' : '') : '')
          + ' —— 缺键清单/谁写/补齐影响 见 WA.store.shapeAudit()');
        this.save();
      }
      // 类型冲突不擅自改写用户数据，但必须留下可见痕迹（否则又回到静默失败）
      if (shapeFix.conflicts > 0) {
        __loadStat.shapeConflicts += shapeFix.conflicts;
        WA.log('error', '载入状态有 ' + shapeFix.conflicts + ' 处字段类型与默认结构不符，已保留原值（查状态键是否被外部写入污染）');
      }
      WA.log('info', 'store就绪 chat=' + getChatId() + ' schema=' + memCache.schemaVersion);
      WA.livingWorld?.resumeAutonomy?.();
    },

    /**
     * v0.1.46: 版本链步进迁移——registerMigration(from, fn) 注册 from→from+1 的转换步，
     *        migrate() 沿链逐版本应用直到 SCHEMA_VERSION，再统一补齐嵌套缺字段。
     *        这样后续版本升 schema 时只需新增一步，老存档可跨多版本连续升级。
     */
    registerMigration(fromVersion, fn) {
      if (typeof fromVersion !== 'number' || typeof fn !== 'function') return false;
      __migrations[fromVersion] = fn;
      return function () { if (__migrations[fromVersion] === fn) delete __migrations[fromVersion]; };
    },
    migrations() { return Object.keys(__migrations).map(Number).sort(function (a, b) { return a - b; }); },
    /** v0.1.47: 最近一次跨版本迁移报告（tool-diag 消费） */
    migrateReport() { return __migrateReport ? JSON.parse(JSON.stringify(__migrateReport)) : null; },
    migrate(state, targetVersion) {
      // 起始版本必须读 state 原值：Object.assign 会让缺 schemaVersion 的远古存档
      // 继承默认值(SCHEMA_VERSION)，从而跳过整条版本链
      const fromV = (state && typeof state.schemaVersion === 'number') ? state.schemaVersion : 0;
      // ── v2.162.0（TP7）：**未来档拒收，不降级**─────────────────────────
      //   实测缺口（无头现场）：SCHEMA_VERSION=1 的代码上 migrate({schemaVersion:6}) 返回
      //   schemaVersion=1、零步、failed:[] —— 一次**静默降级**。同仓 tool-snapshot.validate
      //   对同一件事的处置却是「拒收」（'存档 schema 6 高于当前 1（请升级扩展）'），
      //   同一件事两本账（本仓最贵的一类漂移）。降级的后果：旧代码按旧结构读一份含未来
      //   字段的 payload（未来字段语义无保证），而下游若落盘则把低版本号**写回**存档。
      //   故对齐 tool-snapshot：拒收、不改写、原样交回；不补默认值、不归一版本号、不删残留。
      //   作用域：**仅当调用方未显式指定 targetVersion**（= init/载入的真实路径；
      //   显式 target 是文档写明的「跨多版本链测试与调试」口，那个口的语义由调用方拥有）。
      if (fromV > SCHEMA_VERSION && (typeof targetVersion !== 'number' || targetVersion < fromV)) {
        __migrateReport = { from: fromV, to: fromV, path: [], steps: 0, failed: [],
          refused: 'future-schema', current: SCHEMA_VERSION, at: clockWall() };
        __loadStat.migrateRefused = (__loadStat.migrateRefused || 0) + 1;
        WA.log('error', 'store.migrate：存档 schema v' + fromV + ' 高于当前代码 v' + SCHEMA_VERSION
          + '——**拒收不降级**（请升级扩展；本次不改写任何存档字节）');
        return state;
      }
      const out = Object.assign(defaultWorldState(), state);
      // targetVersion 可显式指定（默认当前版本）：便于跨多版本链的测试与调试
      const target = typeof targetVersion === 'number' && targetVersion >= 0 ? targetVersion : SCHEMA_VERSION;
      let v = fromV;
      const steps = [], failed = [];
      // 沿版本链步进（防死循环：步数不超过版本跨度）
      let guard = 0;
      while (v < target && guard++ <= target + 1) {
        const step = __migrations[v];
        if (step) {
          try { step(out); steps.push(v + '->' + (v + 1)); }
          // v0.1.47: 失败步也要进报告——否则「哪一步炸了」只存在于瞬时日志里
          catch (e) { failed.push({ at: v, error: String((e && e.message) || e) }); WA.log('error', '迁移步 ' + v + '->' + (v + 1) + ' 失败', e); }
        }
        v++;
      }
      ensureShape(out, defaultWorldState());   // v0.1.45: 升级路径同样补齐嵌套缺字段
      out.schemaVersion = SCHEMA_VERSION;
      // v0.1.47: 迁移结果不再落到 state（曾以 _migratedFrom 永久留在持久 payload 里，
      // 无人消费且每次载入都自我延续），改为写观测层并显式剥离历史残留
      __migrateReport = { from: fromV, to: SCHEMA_VERSION, path: steps, steps: steps.length, failed: failed, at: clockWall() };
      delete out._migratedFrom;
      return out;
    },

    load(chatId) {
      // v0.1.38: 解析失败不再静默——原始 payload 存入 *_corrupt_<ts> 隔离键，
      // 避免默认状态在下次 save 时覆盖可恢复现场（部分写入/扩展冲突等导致的状态键损坏）
      __loadStat.loads++; __loadStat.lastAt = clockWall();
      let raw = null;
      try { raw = mainWin.localStorage.getItem(storageKey(chatId)); }
      catch (e) {
        // v2.11.0: 载入失败此前只进 __loadStat.errors（载入域），而读侧台账（__readStat）
        //   查不到。后果：诊断报「存储读取全部成功」的同时，当前聊天其实**根本没载入**。
        //   载入失败是读失败里后果最重的一种（整份存档不可见），必须两个域都可见。
        noteStoreReadFail('load', String(chatId || ''), e);
        __loadStat.errors++; __loadStat.lastError = String((e && e.message) || e);
        WA.log('error', 'store.load读取失败', e); return null;
      }
      if (!raw) {
        __loadStat.misses++;
        // v2.30.0: 自动回落**只对分支世界**动手（母聊天 id 在 chat_metadata.main_chat）。
        //   同聊天空键由 chatcache 跨设备安装负责；若此处无条件写回，LS.clear()+init()
        //   会被持久 chatMetadata 镜像凭空重建 state 键（破坏「拒绝恢复未凭空创建」契约）。
        //   用户主动补救走 rescueFromMirror（无视本地键，必须显式调用）。
        if (branchParentId()) return loadFromMirror(chatId);
        return null;
      }
      try {
        const st = JSON.parse(raw);
        __loadStat.hits++;
        return st;
      } catch (pe) {
        __loadStat.errors++; __loadStat.lastError = String((pe && pe.message) || pe);
        try { mainWin.localStorage.setItem(storageKey(chatId) + '_corrupt_' + clockNow('store.corrupt'), raw); } catch (e2) {}
        WA.log('error', 'store.load解析失败：状态键已隔离（*_corrupt_*），下次保存不会覆盖原始现场', pe);
        // v2.108.0 (plan-1 #18): attempt REPAIR right after quarantine.
        // Before: the three lines above preserved the SCENE but never rescued the WORLD --
        //   callers got null, init() fell back to defaultWorldState(), and users watched
        //   their world reset to zero with ZERO repair attempts on record.
        // Three strictly conservative stages (L1 last-complete-object -> L2 backup key ->
        //   L3 honestly report un-repaired), each degrading and logging in turn. Three invariants:
        //   1) `errors++` and the `*_corrupt_*` quarantine stay EXACTLY as before (repair is
        //      appended, not a replacement: the v0138 contract byte-compares the quarantined
        //      payload, and diagnostics read `errors` to detect "was corrupted");
        //   2) a successful repair does NOT count as a hit -- it is not a clean load but a
        //      partial rescue, so it gets its own repairs/lastRepair counter instead of
        //      inflating "loaded N times";
        //   3) a failed WRITE-BACK is reported honestly (repaired does not increment,
        //      lastRepair.ok=false) -- never pretend the world came back.
        __loadRepairStat.attempts++;
        let rep = null;
        try { rep = tryRepair(raw, chatId); }
        catch (eR) { rep = null; __loadRepairStat.last = { ok: false, stage: 'none', error: String((eR && eR.message) || eR), at: clockWall() }; }
        if (rep && rep.ok) {
          // Write back to the main key (single write path: writeVerified).
          const w = writeVerified(storageKey(chatId), JSON.stringify(rep.state));
          if (w && w.ok) {
            const markOk = writeRecoverMark(chatId, rep.stage, rep.droppedChars);
            __loadStat.repairs = (__loadStat.repairs || 0) + 1;
            __loadStat.lastRepair = { ok: true, stage: rep.stage, droppedChars: rep.droppedChars, filled: rep.filled, conflicts: rep.conflicts, marked: markOk, at: clockWall() };
            __loadRepairStat.repaired++; __loadRepairStat.last = __loadStat.lastRepair;
            noteRecover({ key: storageKey(chatId), kind: 'state', stage: rep.stage });
            WA.log('warn', 'store.load：状态键损坏，已按 ' + rep.stage + ' 自动修复并落盘（丢弃尾部 ' + rep.droppedChars
              + ' 字符 / 补齐 ' + rep.filled + ' 字段 / 自愈标记' + (markOk ? '已建' : '**未建成**')
              + '）——原始现场仍在 *_corrupt_* 隔离键中，可人工比对');
            return rep.state;
          }
          // Parsed a repairable scene but could not persist it: report honestly
          // (memory is usable, disk is still broken -- do not pretend it is fixed).
          __loadRepairStat.failed++;
          __loadStat.lastRepair = { ok: false, stage: rep.stage, droppedChars: rep.droppedChars, filled: rep.filled, conflicts: rep.conflicts, marked: false, writeReason: (w && w.reason) || null, at: clockWall() };
          __loadRepairStat.last = __loadStat.lastRepair;
          WA.log('error', 'store.load：已按 ' + rep.stage + ' 解析出可修复现场，但**写回失败**（' + ((w && w.reason) || 'unknown')
            + '）——磁盘存档仍是损坏的，本次不返回该现场（避免「内存里看着好了、重启又坏」的假象）');
          return null;
        }
        // L3: all three stages failed -> report un-repaired; caller falls back to
        // defaultWorldState (unchanged pre-existing behaviour).
        __loadRepairStat.failed++;
        __loadStat.lastRepair = { ok: false, stage: 'none', droppedChars: 0, filled: 0, conflicts: 0, marked: false, at: clockWall() };
        __loadRepairStat.last = __loadStat.lastRepair;
        WA.log('error', 'store.load：三级修复（L1 截断 / L2 后备键 / L3 空世界）均未救回本次损坏——已留完整损坏报告，原始现场在 *_corrupt_* 隔离键中');
        return null;
      }
    },

    save(state, chatId) {
      // 批中直存或钩子重入都会绕过批主的复核。重载后的新纪元可以独立保存。
      const owner = flushingGuard?.epoch === __epoch ? flushingGuard : null;
      if (__batch.guard?.epoch === __epoch || owner?.saving) return rejectBatchSave();
      if (owner) owner.saving = true;
      let cidW;
      try {
        cidW = chatId || getChatId(); // 主键、后备键和配额重试共用本次保存的目标。
        const s = state || memCache;
        s.meta = s.meta || {};
        s.meta.updatedAt = clockNow('store.meta');
        // v2.112.0（计划二 #39/#70 收尾）：**写路径闸门**——v2.110.0 的 permissions 此前只被读
        //   （audit-log 用它取当前用户），没有任何一处拿它挡下一次写，那条边界是悬空的。
        //   这里是唯一的写入口，故闸门只落在这一处。
        //   默认放行：无人显式登记当前使用者时（本仓主场景＝单机）一律放行；登记了但没 write 位才拦。
        //   拦下的形态与其余失败路径一致：**返回 false + 记账 + 告警**，不抛（调用方按既有契约处理）。
        // v2.211.0(优化 Q1):启动完整性闸门。与 transact 的前置闸门同一真源、同一拒收码;
        //   此处是**最后一个出口** —— 即便将来某条路径绕过了 transact(例如直接调 save),
        //   半装的运行时也不至把候选写成权威落盘。
        const loadDeny2 = gateLoadIntegrity();
        if (loadDeny2) {
          __saveStat.at = clockWall(); __saveStat.ok = false;
          __saveStat.reason = 'load-integrity'; __saveStat.failCount++;
          __saveStat.face = 'failed';   // v2.229.0：闸门拦下 = 本次世界写**未发生**
          WA.log('error', 'store.save 被启动完整性闸门拦下:'
            + loadDeny2.missing.join('、') + ' 未装载 —— 本次世界写**未发生**'
            + '(读与诊断不受影响;补文件后用 WA.loadRetry(rel) 重试装载)');
          return false;
        }
        try {
          if (WA.permissions && typeof WA.permissions.gate === 'function') {
            const denied = WA.permissions.gate('write');
            if (denied) {
              __saveStat.at = clockWall(); __saveStat.ok = false; __saveStat.reason = 'permission-denied'; __saveStat.failCount++;
              __saveStat.face = 'failed';
              WA.log('error', 'store.save 被权限闸门拦下：当前使用者「' + (denied.user || '(未登记)')
                + '」没有 write 位（required=' + denied.required + '）——本次世界写**未发生**');
              return false;
            }
          }
        } catch (e) { /* 闸门自身异常不许变成「写不出去」：放行（fail-open），与 audit-log 同一条纪律 */ }
        // v2.114.0（计划二 #56）：beforeSave 钩子。快照冻结，钩子改不了即将落盘的对象。
        //   返回 ok:false ⇒ 拦保存（plugin-blocked）；钩子抛错不拦（观测失败 ≠ 写失败）。
        try {
          if (WA.plugin && typeof WA.plugin.fire === 'function') {
            const snap = (typeof Object.freeze === 'function') ? Object.freeze(Object.assign({}, s && s.meta ? { meta: s.meta } : {})) : { meta: s && s.meta };
            const hookR = WA.plugin.fire('beforeSave', { chatId: cidW, meta: s && s.meta, snap: snap });
            if (hookR && hookR.ok === false) {
              __saveStat.at = clockWall(); __saveStat.ok = false; __saveStat.reason = hookR.reason || 'plugin-blocked'; __saveStat.failCount++;
              __saveStat.face = 'failed';
              WA.log('error', 'store.save 被插件钩子拦下：' + (hookR.plugin || '') + '/' + (hookR.hook || 'beforeSave')
                + '（' + (hookR.detail || hookR.reason) + '）——本次世界写**未发生**');
              return false;
            }
          }
        } catch (eH) { /* 钩子调度异常 fail-open */ }
        // 钩子可以同步编辑、切档或重新初始化。未通过时不触碰冲突备份、序号和世界键。
        if (owner && (s !== memCache || !acceptsBatch(owner))) return rejectBatchSave();
        let conflict = null;
        try {
          const dRevRes = diskRev(cidW);
          const dRev = dRevRes.ok ? dRevRes.rev : 0;
          // v2.10.0: 磁盘序号读失败时**不做冲突判定**。此前 diskRev 把读失败返回成 0，
          //   而 0 > __seenRev 恒不成立 ⇒ 冲突检测被静默跳过 ⇒ 他实例 payload 不保全、
          //   本实例直接覆盖且无痕迹（**读失败掩盖并发覆盖**）。宁可本次不判定（故障已在
          //   读侧台账里可见），也不能把「不可知」当成「没有冲突」。
          // 磁盘序号与本实例上次所见不一致 → 他实例写过。若此刻直接写，其改动将被覆盖。
          if (dRevRes.ok && __seenRev > 0 && dRev > __seenRev) {
            // v2.11.0（结论不实 · 现场四）: 本分支已确认「他实例写过、本次保存将覆盖其改动」，
            //   保全对方的唯一手段就是读出其磁盘 payload。此处读失败此前被压成 rawDisc=null ⇒
            //   走「if (rawDisc)」的 else 路径，即**静默跳过保全**——他实例的进度就这么没了，
            //   而 __conflictStat.detected 也不计，诊断与面板上都看不到「有一次覆盖没保住对方」。
            //   与 v2.10.0 修的 diskRev 读失败同源，但后果更重：连保全机会都没有。
            let rawDisc = null, rawDiscErr = null;
            try { rawDisc = mainWin.localStorage.getItem(storageKey(cidW)); } catch (e) { rawDisc = null; rawDiscErr = e; }
            if (rawDiscErr) {
              noteStoreReadFail('saveConflict', storageKey(cidW), rawDiscErr);
              try { __conflictStat.unpreserved = (__conflictStat.unpreserved || 0) + 1; __conflictStat.lastUnpreservedAt = clockWall(); } catch (eU) {}
              WA.log('error', '检测到并发写入（对方序号 ' + dRev + ' > 本实例所见 ' + __seenRev
                + '）但对方 payload **读取失败**，本次覆盖**未能保全**其改动（键：' + storageKey(cidW) + '）', rawDiscErr);
            }
            if (rawDisc) {
              const kept = quarantineConflict(cidW, rawDisc, s);
              __conflictStat.detected++; __conflictStat.lastAt = clockWall(); __conflictStat.lastChat = cidW;
              conflict = { detected: true, otherRev: dRev, myRev: __seenRev, kept: kept };
              if (kept) {
                WA.log('warn', '检测到并发写入：另一实例已写入该聊天（序号 ' + dRev + ' > 本实例所见 ' + __seenRev
                  + '），本次保存将覆盖其改动——对方 payload 已保全为冲突现场（' + Math.round(kept.bytes / 1024)
                  + 'KB），诊断面板「冲突现场」可查看/提取');
              }
            }
          }
          if (dRev > __seenRev) __seenRev = dRev;
        } catch (e) {}
        s.meta.writer = writerId();
        s.meta.writeSeq = ++__writeSeq;
        s.meta.stateRev = (__seenRev || 0) + 1;
        __seenRev = s.meta.stateRev;
        const payload = JSON.stringify(s);
        if (conflict) __lastConflict = conflict;
        // v0.4.0: 写后读回校验（含一次重试）——替换裸 setItem，静默截断不再被当成成功
        const w = writeVerified(storageKey(cidW), payload);
        if (!w.ok && w.reason === 'verify') {
          __saveStat.at = clockWall(); __saveStat.ok = false; __saveStat.reason = 'verify'; __saveStat.failCount++;
          // v2.229.0：写后读回校验失败 ⇒ **未被证实**（不是成功也不是失败：确实不知道）。
          __saveStat.face = 'unconfirmed';
          memCache = s;
          WA.log('error', 'store.save 写后读回校验失败（' + __integrityStat.lastReason + '）：磁盘副本与内存不一致，重试一次仍失败——数据可能未真正落盘');
          return false;
        }
        if (!w.ok) throw (w.error || new Error('write failed'));
        memCache = s;
        __committed = s;   // 仅写后读回校验通过才确认；配额救援同理。
        __saveStat.at = clockWall(); __saveStat.ok = true; __saveStat.bytes = byteLen(payload); __saveStat.reason = null;
        // v2.229.0：写后读回校验已通过 ⇒ 干净落盘（本次没有为腾空间回收过键）。
        __saveStat.face = 'saved';
        // v2.111.0（计划二 #67）：写世界是**唯一**需要留痕的动作面。
        //   位置刻意的：只在写后读回校验**通过**之后记——“记了一条 save”与“这次 save 真的落盘了”
        //   必须是同一件事（失败路径上不许产出成功的审计行）。
        try {
          if (WA.auditLog && typeof WA.auditLog.record === 'function') {
            WA.auditLog.record('store.save', { chatId: chatId || null, bytes: __saveStat.bytes, stateRev: s.meta.stateRev },
              { result: 'ok', surface: 'core/store.js' });
          }
        } catch (e) { /* 审计不许改产品行为：记不上也照样返回成功 */ }
        // v2.112.0（计划二 #67 收尾）：**落盘点**。只在「一次已被验证落盘的世界写」之后 flush。
        //   为什么是这里而不是 `record()` 内部：见 core/audit-log.js 文件头的取舍段——
        //   把 I/O 挂在 record 上等于把「写盘失败」的风险接进每一条产品路径（record 在拒绝
        //   路径上会被调得很密），而世界写本身是低频动作，代价与风险都落在可解释的位置。
        //   为什么不是「每条都写盘」：那既违反 record 的「从不抛」纪律，也会把写放大约 2×。
        //   与上面那条 record 同理：**审计落盘失败不许让世界写失败**（返回体照旧是 true）。
        try {
          if (WA.auditLog && typeof WA.auditLog.flush === 'function') WA.auditLog.flush();
        } catch (e) { /* 同上：痕迹写不出去不是世界写失败的理由 */ }
        // v2.108.0 (plan-1 #18) L2 feeder: maintain the `_bak` fallback.
        //
        // Why here, and why the verified flag is the precondition: the ONLY thing worth
        //   putting in a fallback is a generation that we have PROVEN landed intact
        //   (`writeVerified` byte-compares the readback). If the main write had been
        //   truncated and the retry also failed, save() returns false above and we never
        //   reach this line -- so `_bak` keeps the previous good generation, which is
        //   precisely the target L2 needs.
        //
        // Why once per session (not per save): refreshing on every save would double the
        //   write traffic (payload is tens of KB) AND make the fallback byte-identical to
        //   the live key, so any corruption event correlated across both writes would take
        //   out the fallback too. A session-start baseline is a genuinely DIFFERENT, older,
        //   proven-good generation -- a strictly stronger recovery target. Bounded cost:
        //   one extra verified write per chat load.
        //
        // Failure is recorded, never fatal: the backup is auxiliary, so a failed backup
        //   write must not fail an otherwise-successful save (it does surface in
        //   __recoverStat so "the fallback silently never existed" stays visible).
        try {
          const cidB = cidW;
          if (!__bakDone[cidB]) {
            if (writeBackup(cidB, payload)) { __bakDone[cidB] = true; }
            else { WA.log('warn', 'store.save：后备存档（_bak）未能通过读回校验——本次保存仍算成功，但损坏修复的 L2 后备键本轮不可用'); }
          }
        } catch (eBak) { /* writeBackup 自身不抛；此处只防 memo 访问异常 */ }
        return true;
      } catch (e) {
        // v0.1.22: save 失败归因 + 计数；内存副本仍推进，避免本轮结算在半份状态里丢失
        __saveStat.at = clockWall(); __saveStat.ok = false; __saveStat.reason = classifySaveError(e); __saveStat.failCount++;
        // v2.229.0：抛错路径先记失败；若下面的配额救援成功，会被改写成 partial。
        __saveStat.face = 'failed';
        const s = state || memCache; if (s) memCache = s;
        // v0.3.0: 配额耗尽不再只记日志——先尝试安全回收（过期诊断/孤儿恢复点/隔离溢出），成功则立刻重试落盘。
        // 救援只动「可安全回收」的键（当前聊天/settings/wb/state 本体永不参与），失败则保持可见错误。
        if (__saveStat.reason === 'quota') {
          const rescued = this.__rescueQuota(state, cidW);
          if (rescued) {
            __saveStat.ok = true; __saveStat.reason = null;
            // v2.229.0：救援成功 ⇒ **有损**落盘（为腾空间删过键）。
            //   此前这条路径把 ok 置 true 就收工，读数面看不出「丢了东西才落盘」。
            __saveStat.face = 'partial';
            WA.log('warn', 'store.save 遇配额耗尽：已自动回收 ' + __rescueStat.lastRemoved + ' 个可回收键（释放 ' + Math.round(__rescueStat.lastFreedBytes / 1024) + 'KB）并重试落盘成功');
            return true;
          }
          WA.log('error', 'store.save失败：配额耗尽且自动回收未能释放足够空间（可回收 ' + __rescueStat.lastRemoved + ' 个键 / ' + Math.round(__rescueStat.lastFreedBytes / 1024) + 'KB 仍不足）——导出快照并手动清理旧聊天数据', e);
          return false;
        }
        WA.log('error', 'store.save失败', e);
        return false;
      }
    },
    /** v0.1.30: 事务计量只读视图（tool-diag 消费） */
    txStat() { return { count: __txStat.count, ok: __txStat.ok, errors: __txStat.errors, aborted: __txStat.aborted, saveFailed: __txStat.saveFailed, batched: __txStat.batched, deferred: __txStat.deferred, lastStatus: __txStat.lastStatus, nestedErrors: __txStat.nestedErrors, nestedAborted: __txStat.nestedAborted, nestedRolled: __txStat.nestedRolled, lastNested: __txStat.lastNested, avgMs: Math.round(__txStat.totalMs / Math.max(1, __txStat.count)), lastMs: __txStat.lastMs, lastAt: __txStat.lastAt }; },
    /** v0.1.30: 清零事务计量（诊断重置入口） */
    resetTxStat() { __txStat.count = 0; __txStat.ok = 0; __txStat.errors = 0; __txStat.aborted = 0; __txStat.saveFailed = 0; __txStat.batched = 0; __txStat.deferred = 0; __txStat.totalMs = 0; __txStat.lastMs = 0; __txStat.lastAt = 0; __txStat.lastStatus = null; __txStat.nestedErrors = 0; __txStat.nestedAborted = 0; __txStat.nestedRolled = 0; __txStat.lastNested = null; },
    /**
     * v0.1.31: 写合并批作用域——fn 内的 transact 只推进内存（保留每事务深拷贝隔离），
     * 批退出时统一落盘一次。异步安全：支持 async fn 与嵌套（depth 计数）。
     * canFlush 应是无副作用的同步判断：批退出检查，实际保存还会在 beforeSave 后复查。
     * 批退出 save 失败不抛（save 内部已归因 saveStat）。
     */
    async batch(fn, options) {
      if (__batch.depth === 0) {
        __batch.orphaned = false; __batch.epoch = __epoch;
        // 仅最外层能决定整批是否提交。嵌套批可能更晚退出，不能用最后退出者的局部变量。
        __batch.guard = options?.canFlush ? {
          check: options.canFlush, epoch: __epoch, base: memCache, committed: __committed, drain: batchCompletion()
        } : null;
      }
      __batch.depth++;
      try { return await fn(); }
      finally {
        __batch.depth--;
        if (__batch.depth === 0) {
          const finish = finishBatch;
          finishBatch = batchDone = null;
          const guard = __batch.guard;
          // 进入批之前可能已有可补存的失败稿。仅撤销本批，不能连它的对象身份也丢掉。
          function undoBatch() {
            if (!guard) return rollbackMemory();
            // 钩子里新载入的档可能已有独立的待补存稿，旧批无权回退它。
            if (guard.epoch !== __epoch || guard.committed !== __committed) return memCache === __committed;
            memCache = guard.base;
            return memCache === __committed;
          }
          const accepted = !guard || acceptsBatch(guard);
          __batch.guard = null;
          // v0.1.35: 批横跨了聊天纪元（init 发生在批进行中）→ 丢弃 flush
          if (__batch.orphaned || __batch.epoch !== __epoch) {
            __batch.dirty = false; __batch.orphaned = false;
            // v2.113.0（A1）：跨纪元批的候选**从内存里也丢掉**。此前只丢落盘（`dirty=false`），
            //   而候选是否已经替换过 `memCache` 取决于批走到哪一步——「已丢弃」那句话当时
            //   只对存储成立，对内存不成立（本仓对「声明与事实一致」的要求不允许这种含糊）。
            rollbackMemory();
            __batch.lastFlush = { ok: false, at: clockWall(), safe: true, reason: 'orphaned-epoch' };
            if (finish) finish(false);
            WA.log('warn', '写合并批跨聊天纪元退出：未落盘改动已丢弃');
          } else if (!accepted) {
            // 不能只停止后继节点：之前的事务已经替换了内存候选。
            const safe = undoBatch();
            __batch.dirty = false;
            __batch.lastFlush = { ok: false, at: clockWall(), safe, reason: 'batch-cancelled' };
            if (finish) finish(false);
          } else if (__batch.dirty) {
            __batch.dirty = false;
            let persisted = false;
            // v2.113.0（计划一 A1）：批的**完成状态必须可判断**。此前这一行忽略 `save()` 的
            //   返回值（`save` 失败是 `return false`，不抛），于是「批没写成」与「批写成了」
            //   在调用方看来一模一样，而未落盘的候选留在内存里，等下一次普通保存顺带提交。
            const previous = flushingGuard;
            if (guard) flushingGuard = guard;
            try { persisted = (this.save() === true); __batch.flushes++; __batch.lastFlushAt = clockWall(); }
            catch (e) { WA.log('error', 'batch 退出落盘失败', e); }
            finally { flushingGuard = previous; }
            if (finish) finish(persisted);
            if (!persisted) {
              const safe = undoBatch();
              __batch.lastFlush = { ok: false, at: clockWall(), safe: safe, reason: __saveStat.reason || 'error' };
              WA.log('error', '写合并批退出落盘失败（' + (__saveStat.reason || 'error') + '）：本批**未提交**'
                + (safe ? '——内存态已退回上一个已确认落盘的代' : '——内存仍有未确认的改动，需检查补存'));
            } else {
              __batch.lastFlush = { ok: true, at: clockWall(), safe: true, reason: null };
            }
          } else if (finish) finish(true); // 空批也要唤醒等待者
        }
      }
    },
    /** v0.1.31: 批深度只读视图（诊断用：>0 表示当前处于写合并作用域） */
    batchDepth() { return __batch.depth; },
    /** v0.1.32: 批健康只读视图——flushes 即「写合并后实际落盘次数」（对照 txStat.batched 观察合并率） */
    /** v2.113.0（A1）：批健康只读视图——flushes 即「写合并后实际落盘次数」（对照 txStat.batched 观察合并率）。
     *  `lastFlush` 给出**上一次批退出的结论**（`{ok, at, safe, reason}`）：ok:false 时 reason 取
     *  `permission-denied`（闸门拦下）/ `orphaned-epoch`（跨纪元丢弃）/ `batch-cancelled`（未通过提交复核）/ 落盘错误归因；safe 表示
     *  内存态是否已退回上一个确认落盘的代。此前这个结论只写在日志里，诊断与调用方都读不到 ——
     *  而那正是本仓点名过的「有写入方、零读者」。 */
    batchStat() {
      const stat = { depth: __batch.depth, dirty: __batch.dirty, flushes: __batch.flushes, lastFlushAt: __batch.lastFlushAt, orphaned: __batch.orphaned, lastFlush: __batch.lastFlush || null };
      // 与批内事务共享完成信号，不进入诊断快照。空批为 true，作废、取消或保存失败为 false。
      // beforeSave 内 depth 已归零，但回复仍可能作废。同步通知也必须等本次完成信号。
      const guard = __batch.guard || (flushingGuard?.epoch === __epoch ? flushingGuard : null);
      if (__batch.depth > 0 || guard) Object.defineProperty(stat, 'whenDrained', { value: guard?.drain || batchCompletion() });
      if (guard) Object.defineProperty(stat, 'guarded', { value: true });
      return stat;
    },
    /**
     * v2.670.0（R390 · 复核报告第四条）：事务回执的 `persisted` 是**三态**，判定只此一处。
     *   `true`  → 'saved'   ：已确认落盘
     *   `false` → 'failed'  ：落盘失败（v0.1.22 契约：内存不回滚，调用方必须如实报「没保存」）
     *   `null`  → 'pending' ：批内延迟——结论要到批退出才有，跟着回执上的 `whenPersisted` 走
     *   缺字段（嵌套事务 `{ok:true, deferred:true}`，写入随外层提交）同样算 'pending'；
     *   没提交的事务（`ok:false`，无落盘证据）算 'failed'。
     *
     * ── 为什么要收成一处 ───────────────────────────────────────────────
     *   此前仓里两种判法并存，对批内那一格 `null` 结论**恰好相反**：
     *     · `!tx.persisted`（engines/living-world.js 两处）⇒ 把「还没轮到落盘」读成「落盘失败」，
     *       于是停掉定时器、报「开关未保存 / 推进未确认落盘」；
     *     · `tx.persisted === false`（floor-settle / backstage / settle-guard）⇒ 视为没事。
     *   同一份回执、同一个字段，两个模块给出相反结论 —— 一份读数两个真值，必然有一个是错的。
     *   统一口径：**只有 false 是失败**；`null`/缺字段是「结论未出」，要看 whenPersisted 的终局。
     *   本函数是这条口径的唯一实现，判定不许再散回调用方各写一遍。
     *
     * 用法：`if (!tx.ok || WA.store.persistedState(tx) === 'failed') …`；
     *   'pending' 时**不许**在批回调里 await whenPersisted（批还没退出，会与批互等成死锁）。
     * @param tx 事务回执（任何带 `persisted` 字段的对象：tx / commit 回执 / 引擎回执皆可）
     * @returns {'saved'|'pending'|'failed'}
     */
    persistedState(tx) {
      const v = tx ? tx.persisted : undefined;
      if (v === true) return 'saved';
      if (v === false) return 'failed';
      if (v === null) return 'pending';
      return tx && tx.ok === true ? 'pending' : 'failed';
    },
    /**
     * v0.3.0: 配额救援（内部）——配额耗尽时回收可安全释放的键并重试一次落盘。
     * 安全边界：复用 sweepStaleKeys 的保守规则（绝不碰当前聊天/settings/wb/state 本体）。
     * 返回 true 表示重试成功。
     */
    __rescueQuota(state, chatId) {
      __rescueStat.attempts++; __rescueStat.lastAt = clockWall();
      let removed = 0, freed = 0;
      try {
        const plan = this.sweepStaleKeys({ apply: true });   // 只回收过期诊断/孤儿恢复点/隔离溢出
        removed = plan.remove.length; freed = plan.freedBytes;
      } catch (e) { removed = 0; freed = 0; }
      __rescueStat.lastRemoved = removed; __rescueStat.lastFreedBytes = freed;
      if (!removed) { __rescueStat.failed++; __rescueStat.lastOk = false; __rescueStat.lastFailAt = clockWall(); return false; }
      // 重试落盘
      try {
        const s = state || memCache;
        s.meta = s.meta || {};
        s.meta.updatedAt = clockNow('store.meta');
        const payload = JSON.stringify(s);
        const w2 = writeVerified(storageKey(chatId), payload);
        if (!w2.ok) { __rescueStat.failed++; __rescueStat.lastOk = false; __rescueStat.lastFailAt = clockWall(); return false; }
        memCache = s;
        __committed = s;   // 救援读回已通过，后续回滚和补存必须认这一代。
        __saveStat.bytes = byteLen(payload);
        __rescueStat.recovered++;
        __rescueStat.lastOk = true;   // 当前态：最近一次救援成功
        return true;
      } catch (e2) {
        __rescueStat.failed++; __rescueStat.lastOk = false; __rescueStat.lastFailAt = clockWall();
        return false;
      }
    },
    /**
     * v0.4.0: 统一健康巡视——把分散的治理信号（存储计量/键卫生/诊断预算/隔离现场/救援/写入完整性/全库状态）
     * 收敛为「一个健康分 + 分级议题 + 建议动作」。这是治理层从「各自出数」走向「统一裁决」的关键一步。
     * v1.9.0: 巡视范畴从「存储治理」扩展到「世界逻辑 + 引擎健康」——消费 inspectorState.inspect() 的
     * 10 组检查器（logic.consistency）与 errorLog 增量（engine.faultRate），两者均按基线/游标口径判定
     * 「是否恶化」，载入期存量不追溯扣分、同一恶化不重复惩罚。
     * v2.0.0: 巡视自身也可观测——采集节抛错进 __maintainDegraded 台账并出 patrol.degraded 议题
     * （此前五个采集点全为裸空 catch，任一节失败都会让 signals 归零、健康分保持 100 假绿，
     * 使「巡视半瞎」与「真健康」不可区分）；同时新增 module.integrity（模块装载失败/注册缺口）
     * 与 deep 专属的 engine.contract/engine.sampler/engine.purifier（三个自检能力此前零运行时消费）。
     * 只读（apply:false 默认）；apply:true 时仅执行安全子集（过期诊断/孤儿恢复点/隔离溢出回收）。
     */
    maintain(opts) {
      const o = opts || {};
      const apply = o.apply === true;
      __maintainStat.scans++; __maintainStat.lastAt = clockWall();
      __maintainDegraded.sections.length = 0;   // v2.0.0: 巡视降级台账按轮计，不跨轮粘留
      const issues = [];
      const actions = [];
      let score = 100;

      // ── 1. 存储计量 + 键卫生 ──
      let stat = null, plan = null;
      try { stat = this.storageStat(); } catch (e) { markDegraded('storageStat', e); }
      try { plan = this.sweepStaleKeys({}); } catch (e) { markDegraded('sweepStaleKeys', e); }
      if (plan && plan.remove.length) {
        const freedKB = Math.round(plan.freedBytes / 1024);
        if (plan.freedBytes > 512 * 1024) { score -= 12; issues.push({ level: 'warn', key: 'hygiene.reclaimable', detail: '可回收 ' + plan.remove.length + ' 键 / ' + freedKB + 'KB' }); }
        else { score -= 3; issues.push({ level: 'info', key: 'hygiene.reclaimable', detail: '可回收 ' + plan.remove.length + ' 键 / ' + freedKB + 'KB' }); }
        actions.push({ id: 'sweep', safe: true, detail: '回收过期诊断/孤儿恢复点/隔离溢出（' + plan.remove.length + ' 键）' });
      }

      // ── 2. 诊断体积预算 ──
      let db = null;
      try { db = this.diagBudget(); } catch (e) { markDegraded('diagBudget', e); }
      if (db && db.exceeded) { score -= 8; issues.push({ level: 'warn', key: 'diag.budget', detail: '当前聊天诊断 ' + db.diagPct + '% > ' + db.maxPct + '%' }); actions.push({ id: 'trim-diag', safe: true, detail: '诊断环自适应收紧（由 index.js logCaps 执行）' }); }
      else if (db && db.diagPct > 10) { issues.push({ level: 'info', key: 'diag.budget', detail: '诊断占比 ' + db.diagPct + '%' }); }

      // ── 3. 隔离现场（需人工决策，不可自动）──
      let qs = null;
      try { qs = this.quarantineStat(); } catch (e) { markDegraded('quarantineStat', e); }
      if (qs && qs.stateSites > 0) {
        score -= Math.min(10, qs.stateSites * 3);
        issues.push({ level: qs.parseable > 0 ? 'warn' : 'info', key: 'quarantine.sites', detail: qs.stateSites + ' 个 state 隔离现场（可解析 ' + qs.parseable + '）——面板「隔离现场」可恢复/丢弃' });
        if (qs.parseable > 0) actions.push({ id: 'restore-quarantine', safe: false, detail: '存在可解析现场，可能可恢复更多进度（需人工确认）' });
      }

      // ── 4. 全库状态健康 ──
      let va = null;
      try { va = this.verifyAll({ deep: o.deep === true }); } catch (e) { markDegraded('verifyAll', e); }
      if (va && va.problems.length) {
        score -= Math.min(20, va.problems.length * 6);
        issues.push({ level: 'error', key: 'state.corrupt', detail: va.problems.length + ' 个聊天状态有问题（' + va.problems.map(function (p) { return p.chat + ':' + p.reason; }).slice(0, 3).join(', ') + '）' });
      }

      // ── 5. 救援/完整性经历 ──
      const rs = (function () { try { return __rescueStat; } catch (e) { return null; } })();
      // v0.4.0 语义统一（与 integrity 同类裁决）：
      //   ① 最近一次救援失败 → 当前空间不足（扣分 warn）
      //   ② 历史失败但当前无碍 → info 议题（可追溯，不扣分、不污染分级）
      // 关键：rescue.lastOk 只在「救援被调用」时更新；历史失败后再未触发救援它会一直停在 false。
      // 故当前态必须叠加「最近一次 save 是否仍因配额失败」——save 成功即证明空间问题已缓解。
      const rescueNow = !!(rs && rs.lastOk === false && __saveStat.ok === false && __saveStat.reason === 'quota');
      if (rescueNow) {
        score -= Math.min(15, Math.max(5, rs.failed * 5));
        issues.push({ level: 'warn', key: 'rescue.failing', detail: '最近一次配额救援失败且落盘仍失败（空间不足）——历史失败累计 ' + rs.failed + ' 次' });
      } else if (rs && rs.failed > 0) {
        issues.push({ level: 'info', key: 'rescue.history', detail: '历史配额救援失败 ' + rs.failed + ' 次（曾空间不足），当前落盘正常' });
      }
      const is = (function () { try { return __integrityStat; } catch (e) { return null; } })();
      // v0.4.0 语义裁决：健康分 = 「当前状态」，审计计数 = 「历史经历」。
      //   ① 最近一次写入校验失败 → 当前缺陷（扣分 warn）：磁盘副本可能落后于内存
      //   ② 历史失败但当前正常 → info 议题（可追溯，不扣分、不污染告警分级）
      //   ③ 全部通过 → info 议题
      if (is && is.lastOk === false) {
        score -= 15;
        issues.push({ level: 'warn', key: 'integrity.failing', detail: '最近一次写入校验失败（' + (is.lastReason || 'unknown') + '）——磁盘副本可能落后于内存' });
      } else if (is && is.mismatches > 0) {
        issues.push({ level: 'info', key: 'integrity.history', detail: '历史写后校验不一致 ' + is.mismatches + ' 次（重试自愈 ' + is.recoveredByRetry + '），当前写入正常' });
      } else if (is && is.verified > 0) {
        issues.push({ level: 'info', key: 'integrity.ok', detail: '写入完整性校验 ' + is.verified + ' 次全部通过' });
      }

      // ── 5.5 v2.9.0 删除侧完整性 ──
      //   与写入侧对称的裁决：删除静默无效（removeItem 没抛错但键仍在）会让清理策略报出
      //   「已释放 N 字节」而磁盘一个字节没释放——用户按提示继续清理，永远清不出空间。
      //   属**当前态缺陷**（本会话内真实发生过），扣分并把处置写进 actions。
      const rmS = (function () { try { return __removeStat; } catch (e) { return null; } })();
      // v2.9.0（当前态口径）: 判据取自 lastReason（最近一次删除的结果），累计数只作展示。
      //   与写入侧 integrityStat 的 lastOk 同规格——历史经历过一次删除失败不应把健康分永久压低，
      //   而一旦**最近一次**删除静默无效，就必须当场是 error（当下正在骗人）。
      if (rmS && rmS.lastReason === 'staged-still-present') {
        score -= 12;
        issues.push({ level: 'error', key: 'storage.removeStaged', detail: '最近一次删除**静默无效**（removeItem 没报错但键仍在，键：' + String(rmS.lastKey || '').slice(0, 60) + '；本会话累计 ' + rmS.staged + ' 次）——清理报出的「已释放」与实际不符，释放空间请勿依赖计数' });
        actions.push({ id: 'review-storage', safe: true, detail: '存储写入/删除被环境静默丢弃，先导出诊断包留证，再考虑清理其他聊天' });
      } else if (rmS && rmS.lastReason) {
        score -= 9;
        issues.push({ level: 'warn', key: 'storage.removeFailed', detail: '最近一次受控删除未成功（原因：' + rmS.lastReason + '；本会话累计失败 ' + rmS.failed + ' 次，成功 ' + rmS.removed + ' 次）——' + (rmS.lastReason === 'remove-threw' ? '删除被拒（权限/策略）' : '删除未生效，相关键仍在磁盘上') });
      } else if (rmS && rmS.removed > 0) {
        issues.push({ level: 'info', key: 'storage.removeOk', detail: '受控删除 ' + rmS.removed + ' 次全部复核通过（键确已移除）' });
      }
      // ── 5.6 v2.10.0 读侧完整性 ──
      //   与前两面严格对偶：写侧判「写进去了吗」（integrity）、删侧判「真删掉了吗」（remove），
      //   读侧判「**拿到的是用户配置还是兜底值**」。这是唯一会被用户当成「设置被程序改回去」
      //   的故障，而它此前在诊断与健康分里完全不存在。
      //   ① `storageStat.readFailedKeys > 0` ⇒ 占用表偏小：容量结论不可用（warn）。
      //      注意判据用**本次盘点**引发的读失败数，而非累计——累计数只增不减，
      //      会让「存储修好后分数复原」无法成立（与 v2.9.0 删除侧同一裁决）。
      //   ② 活跃时间读失败 ⇒ 该聊天会被判「最冷」而进可回收候选 ⇒ 有**误删风险**（warn，更重）。
      const ssRead = stat; // 同轮读失败与占用表必须来自同一次盘点。
      if (ssRead && ssRead.readFailedKeys > 0) {
        score -= 7;
        const rdSrc = ssRead.readFailedDetail || {};
        // v2.10.0（逆向审计自纠第四轮）: 分桶明细**全量列出**（此前只列三个已知来源）。
        // v2.11.0: 来源标签必须覆盖**全部**归因点。本版把引擎侧 7 处裸读点接入同一台账
        //   （chatcacheState / chatcacheRev / worldbookSelection / workflowHistory /
        //   uninjectLedger / eventLog / errorLog），以及 core 侧 5 处（rmExisted / verifyBack /
        //   legacyRead / saveInherit / subkeyAudit / pendingOrphan / verifyDefaults / load /
        //   saveConflict / verifyState）。标签缺失会让这些来源在消费端退回裸桶名——
        //   与 v2.10.0 修掉的「有归因但看不见」是同一个坑。
        // v2.23.0: 本表标注的是 `readFailedDetail`（store 域 bySource），来源集合 = 21 个。
        //   此前它保留了 8 个 **settings-bus 域**的键（rmExisted/verifyBack/legacyRead/saveInherit/
        //   subkeyAudit/pendingOrphan/verifyDefaults/lsRaw）——这 8 个投递的是 settings-bus 自己的
        //   `noteReadFail`（进 stats.readFailedBy），**永不流入 store 的 bySource**（settings-bus 不向
        //   store 转发读失败），故在此表里是永不命中的幽灵键；同时又漏了 `readSpotCheck`。
        //   与 ui/panel.js 的 LAB_P（v2.22.0 已修）是同一条「跨域错放」线索的第二处现场。
        const LAB = { bytes: '按字节', activity: '活跃时间', enumerate: '枚举', diskRev: '磁盘序号',
          verify: '写后校验/删后复核读回', recovery: '恢复点清单', conflict: '冲突现场',
          quarantine: '隔离现场', writerId: '写入者标识',
          load: '存档载入（整份存档不可见）', saveConflict: '并发覆盖前的保全读回',
          verifyState: '存档巡检', readSpotCheck: '诊断抽查列目录',
          chatcacheState: '聊天快照', chatcacheRev: '同步修订号',
          chatcacheInstallBack: '快照安装回读', worldbookSelection: '世界书条目选择',
          workflowHistory: '工作流历史', uninjectLedger: '撤销注入账本',
          eventLog: '事件日志载入', errorLog: '错误日志载入',
          // v2.108.0 (plan-1 #18): L2 自愈取回后备键时的读失败归因来源。
          //   标签缺失会让这一格在诊断上退回裸桶名，而它恰好是「世界回不去」时最该被读懂的一格：
          //   读不到后备键 ≠ 没有后备键（后者是「从未写过」，前者是「写过但环境不让读」）。
          recoverBak: '后备存档读回（L2 自愈的取回路径）',
          // v2.294.0（V8 收口）：engines/player-archive.js 投递 reportReadFail('playerArchive')。
          //   三份真源（本表 / ui/panel.js 的 LAB_P / engines/tool-diag.js 的 SRC_LABEL）同键集。
          //   缺这一条时，「存储读失败」与「玩家还没归档过」在诊断上同形 —— 前者要查预处理，
          //   后者是正常态，两侧补救完全不同。
          playerArchive: '玩家归档读回（读失败 ⇒ 会答成「还没归档过」）',
          // v2.113.0（A1 收口）: 审计落盘面两处裸读补投归因（与 tool-diag 的 SRC_LABEL 同批）。
          auditlogFlush: '审计日志落盘前的历史读回（按「无历史」重建）',
          auditlogRestore: '审计日志历史读回（与「本次会话没有历史」同形）',
          // v2.132.0（O19）: 跨会话轮转游标的读回（engines/life.js 的 noteRead('lifeTurn')）。
          //   三份真源（本表 / ui/panel.js 的 LAB_P / engines/tool-diag.js 的 SRC_LABEL）同键集，
          //   缺一份那一份的消费端就退回裸桶名——「游标读不出来」与「游标本来就是 0」是两件事，
          //   而它们在没有标签时长得一模一样（life 读失败时刻意**不回落**、如实答「从 0 开始」）。
          lifeTurn: '跨会话轮转游标读回（读失败 ⇒ 本轮起点按 0 计，与「真的从 0 开始」同形）',
          // v2.156.0（SP1）：与上面三条同键集（三份真源一同登记）。
          //   缺这一份，「活动基准读不出来」与「本聊天从没记过」在读数上同形——
          //   而它们是「存储故障」与「正常开局」两种处置。
          playtime: '游玩活动基准读回（读失败 ⇒ 与「本聊天从没记过」同形）',
          // v2.203.0（读侧归因收口）：与 ui/panel.js 的 LAB_P / engines/tool-diag.js 的 SRC_LABEL 同键集。
          //   同族第四条（v2.11.0 readSpotCheck / v2.132.0 lifeTurn / v2.156.0 playtime）之后新增的两个来源。
          historySearch: '历史检索词库读回（读失败 ⇒ 与「从来没查过」同形）',
          worldSnapshot: '世界快照库读回（读失败 ⇒ 与「本地没有快照」同形）',
          tapeStore: '磁带仓库读回（读失败 ⇒ 空仓库与存储故障同形）',
          // v2.274.0（V6 收口）：能力档位报读面的键读回（engines/capability-audit.js 的 wroteFalse）。
          //   三份真源（本表 / ui/panel.js 的 LAB_P / engines/tool-diag.js 的 SRC_LABEL）同键集——
          //   缺这一份，『读不出玩家表过的态』与『玩家从没表过态』在诊断上同形。
          capabilityAudit: '能力档位表态读回（读失败 ⇒ 与「玩家没表过态」同形）',
          // v2.381.0 收口：v2.326.0 / v2.329.0 两个新引擎的裸读点补投归因（G16 排查）。
          //   与上面十条同键集（本表 / ui/panel.js 的 LAB_P / engines/tool-diag.js 的 SRC_LABEL 三份真源一同登记）。
          //   缺这一份，消费端退回裸桶名——「渠道账本读不出来」与「本渠道还没有任何结论」、
          //   「内联标签账读不出来」与「本聊天还没有任何内联标签」在诊断上同形，
          //   而前者要查存储可读性/隐私模式，后者是正常开局态。
          channelProbe: '渠道探针账本读回（读失败 ⇒ 与「本渠道还没有任何结论」同形）',
          inlineTags: '内联标签解析账读回（读失败 ⇒ 与「本聊天还没有任何内联标签」同形）' };
        const rTxt = Object.keys(rdSrc).filter(function (k) { return rdSrc[k] > 0; })
          .map(function (k) { return (LAB[k] || k) + ' ' + rdSrc[k]; }).join(' / ');
        issues.push({ level: 'warn', key: 'storage.readFailed',
          detail: '存储读取失败 ' + ssRead.readFailedKeys + ' 个键（' + rTxt + '）——读失败的键被按 0 字节计，占用表**偏小**，'
            + '据此判断「已释放多少 / 还剩多少」不可靠' });
        actions.push({ id: 'review-storage', safe: true, detail: '存储读取被环境静默拒绝，先导出诊断包留证（占用数据当前不完整）' });
      }
      if (ssRead && ssRead.readFailedDetail && ssRead.readFailedDetail.activity > 0) {
        score -= 5;
        issues.push({ level: 'warn', key: 'storage.readActivity',
          detail: '聊天活跃时间读取失败 ' + ssRead.readFailedDetail.activity + ' 次——回落 0 等于「最冷」，'
            + '这些聊天的诊断键会被列为可回收候选，清理时**可能误删仍在使用的聊天**' });
      }
      // v2.10.0（逆向审计自纠第四轮）: 「恢复点保护失效」——清单读失败时创建被跳过（保命优先），
      //   用户此刻**没有恢复点保护**，属当下缺陷（error 级，扣分重于容量失真）。
      //   判据用**最近一次读失败事件**（`lastFail.source`）而非累计数：累计数只增不减，会让
      //   「历史失败」把分数永久压低（v0.4.0 裁决；本版已因同型坑自纠三次）。
      //   注意也不可用 `readFailedDetail.recovery`——那是「本次盘点」差值，而盘点本身不读恢复点键，
      //   恒为 0（这正是本版第三次自纠踩过的同型口径错误）。
      if (__readStat.lastReadFail && __readStat.lastReadFail.source === 'recovery') {
        score -= 12;
        issues.push({ level: 'error', key: 'storage.readRecoveryBlocked',
          detail: '**最近一次**存储读取失败发生在恢复点清单上（本会话累计 '
            + ((ssRead && ssRead.readFailedCumulative && ssRead.readFailedCumulative.recovery) || 1)
            + ' 次）——为避免覆盖丢弃全部历史恢复点，恢复点创建已被跳过（读不到就不写），'
            + '当前**没有恢复点保护**，推进后无法回退' });
        actions.push({ id: 'export-diag', safe: true, detail: '先导出诊断包留证，再排查存储可读性（恢复点保护当前不可用）' });
      }
      // ── 5.7 v2.11.0 读侧完整性扩展：结论级读失败（比容量数字失真重得多）──
      //   ① 存档载入读失败 ⇒ **当前聊天整份存档不可见**（默认状态顶上）。这是读失败里
      //      后果最重的一种：用户看到的是一个空世界，而磁盘上他的进度还在。error。
      //   ② 存档巡检读失败 ⇒ 「所有聊天存档可解析」这句结论建立在失败的读取上。error。
      //   ③ 并发覆盖未保全 ⇒ 已确认他实例写过、本次保存将覆盖其改动，而对方 payload
      //      **读不出来** ⇒ 连保全机会都没有。他实例进度被静默吞掉，是本版修掉的最严重现场。
      //   ④ 快照安装回读失败 ⇒ 安装后无法确认内容一致（只有这一处能发现静默截断）。
      //   判据一律用**最近一次读失败事件**（lastFail.source）而非累计数——累计数只增不减，
      //   会让「历史失败」把分数永久压低（v0.4.0 裁决；本仓库已因同型坑自纠四次）。
      const lfSrc = (__readStat.lastReadFail && __readStat.lastReadFail.source) || null;
      if (lfSrc === 'load') {
        score -= 15;
        issues.push({ level: 'error', key: 'storage.readLoadBlocked',
          detail: '**最近一次**存储读取失败发生在存档载入上（当前聊天）：整份存档对本实例不可见，'
            + '界面呈现的是默认世界而磁盘上仍有你的进度——此时**不要保存**，任何保存都会用空状态覆盖真档。'
            + '请先导出诊断包留证并排查存储可读性' });
        actions.push({ id: 'export-diag', safe: true, detail: '存档未载入（读失败）——先导出诊断包留证，暂勿保存以免覆盖真档' });
      }
      if (lfSrc === 'saveConflict') {
        score -= 12;
        issues.push({ level: 'error', key: 'storage.coverageUnpreserved',
          detail: '**最近一次**存储读取失败发生在并发覆盖前的保全读回上：已确认另一实例写过该聊天、'
            + '本次保存将覆盖其改动，而对方的 payload 读不出来 ⇒ **本次覆盖未能保全对方进度**'
            + '（本会话累计 ' + ((__conflictStat && __conflictStat.unpreserved) || 1) + ' 次）。'
            + '他实例的改动已被静默吞掉，无现场可查' });
        actions.push({ id: 'review-conflict', safe: false, detail: '存在未能保全的并发覆盖（对方 payload 读失败），建议先导出诊断包留证' });
      }
      if (va && ((va.currentOk && va.currentOk.reason === 'read-failed') || va.problems.some(function (p) { return p.reason === 'read-failed'; }))) {
        score -= 6;
        issues.push({ level: 'error', key: 'storage.readVerifyBlocked',
          detail: '本轮存档巡检未能读取部分存档，无法确认这些聊天的状态可解析' });
      }
      if (lfSrc === 'chatcacheInstallBack') {
        score -= 6;
        issues.push({ level: 'warn', key: 'storage.readInstallBlocked',
          detail: '**最近一次**存储读取失败发生在快照安装回读上：安装后无法确认磁盘内容与安装值一致，'
            + '静默截断（写入被接受但只落了一部分）与读失败在本会话内不可分辨' });
      }
      // ── 6. 多实例并发一致性 ──
      //   ① 存在未处置的冲突现场 → 当前态缺陷（有他实例数据等待用户决策）→ 扣分 warn
      //   ② 本实例内存态已落后他实例（收到过 storage 事件）→ 提示刷新 → 扣分 warn
      //   ③ 历史曾冲突但现场已清 → info 可追溯（不扣分，与 v0.4.0 语义裁决一致）
      let conflictSites = [];
      try { conflictSites = this.listConflicts(); } catch (e) { conflictSites = []; }
      const extW = __externalWrite.count;
      if (conflictSites.length > 0) {
        score -= Math.min(12, conflictSites.length * 4);
        issues.push({ level: 'warn', key: 'concurrent.conflict', detail: '存在 ' + conflictSites.length + ' 个并发冲突现场（另一实例的进度快照未处置）——面板「冲突现场」可查看/提取/丢弃' });
        actions.push({ id: 'review-conflict', safe: false, detail: '另一实例的改动已被保全，确认无用后可丢弃（需人工判断保留哪一份）' });
      }
      if (__externalWrite.count > 0) {
        score -= 8;
        issues.push({ level: 'warn', key: 'concurrent.external', detail: '本会话期间另一实例更新过当前聊天 ' + extW + ' 次——本窗口内存态可能已落后，建议刷新页面' });
        actions.push({ id: 'reload-page', safe: false, detail: '刷新页面以载入他实例的最新状态（避免本窗口继续推进时覆盖）' });
      }
      if (conflictSites.length === 0 && __externalWrite.count === 0 && __conflictStat.detected > 0) {
        issues.push({ level: 'info', key: 'concurrent.history', detail: '历史检出并发写入 ' + __conflictStat.detected + ' 次（现场已处置），当前无冲突' });
      }

      // ── 7. 状态容量治理（v0.6.0）──
      // 轻量盘点：只枚举顶层与 4 个父对象的直接子键长度（不做全 state 序列化，init 高频路径零负担）。
      // 与 sizeAudit 的关系：sizeAudit 深扫（含 suspects 字节级明细），此处只做 maintain 高频可负担的
      // drifted/unregistered 判定；两者登记表同源（__BOUNDED_CAPS）。
      let capDrifted = 0, capUnregistered = 0, capBloat = 0, schemaPollution = 0;  // v1.8.0
      try {
        const st7 = memCache || {};
        const rows7 = [];
        Object.keys(st7).forEach(function (k) {
          if (Array.isArray(st7[k])) rows7.push({ path: k, len: st7[k].length });
          // v1.0.0: 对象型容器可见性——登记 kind:'object' 的顶层对象参与容量盘点
          else if (st7[k] && typeof st7[k] === 'object' && __BOUNDED_CAPS[k] && __BOUNDED_CAPS[k].kind === 'object') {
            rows7.push({ path: k, len: Object.keys(st7[k]).length });
          }
        });
        // v1.5.0: people 档案盘点——profile 五节数组 + knowledge 对象键容器（此前二/三层嵌套完全不可见）
        (function () {
          const ppl = st7.people;
          if (!ppl || typeof ppl !== 'object') return;
          Object.keys(ppl).forEach(function (pid) {
            const p = ppl[pid];
            if (!p || typeof p !== 'object') return;
            const prof = p.profile;
            if (prof && typeof prof === 'object') {
              ['personality', 'worldview', 'family', 'memory', 'relationships'].forEach(function (sec) {
                if (Array.isArray(prof[sec])) rows7.push({ path: 'people.' + pid + '.profile.' + sec, len: prof[sec].length });
              });
            }
            if (p.knowledge && typeof p.knowledge === 'object' && !Array.isArray(p.knowledge)) {
              rows7.push({ path: 'people.' + pid + '.knowledge', len: Object.keys(p.knowledge).length });
            }
          });
        })();
        ['memory', 'opinion', 'evolution', 'chapters'].forEach(function (pk) {
          const sub = st7[pk];
          if (sub && typeof sub === 'object' && !Array.isArray(sub)) {
            Object.keys(sub).forEach(function (k) {
              const v = sub[k];
              if (Array.isArray(v)) { rows7.push({ path: pk + '.' + k, len: v.length }); return; }
              // v1.4.0: 二层扩展——父键子对象（如 evolution.entityMemory）之下的数组纳入盘点，
              // 实体型孙节点（entityMemory.<type>[i]）的 events 环也纳入（通配 cap 8）
              if (v && typeof v === 'object' && !Array.isArray(v)) {
                Object.keys(v).forEach(function (k2) {
                  const v2 = v[k2];
                  if (Array.isArray(v2)) { rows7.push({ path: pk + '.' + k + '.' + k2, len: v2.length }); return; }
                  if (v2 && typeof v2 === 'object' && Array.isArray(v2.events)) rows7.push({ path: pk + '.' + k + '.' + k2 + '.events', len: v2.events.length });
                });
              }
            });
          }
        });
        const drift7 = [], unreg7 = [];
        rows7.forEach(function (r) {
          const reg = capsFor(r.path);
          if (reg) { if (typeof reg.cap === 'number' && reg.cap > 0 && r.len > reg.cap) drift7.push(r.path + '(' + r.len + '>' + reg.cap + ')'); }
          else if (r.len > 0) unreg7.push(r.path + '(' + r.len + '项)');
        });
        capDrifted = drift7.length; capUnregistered = unreg7.length;
        if (drift7.length) {
          // 已登记容器超出自身 cap = 裁剪站点失效（编辑器拒绝制被绕过/新路径未接入），最重扣分
          score -= Math.min(15, drift7.length * 5);
          issues.push({ level: 'error', key: 'capacity.drift', detail: drift7.length + ' 个已登记容器超出容量：' + drift7.slice(0, 4).join('、') + (drift7.length > 4 ? ' 等' : '') + '——下一次结算会自动挤出，或用编辑器手动清理' });
          actions.push({ id: 'trim-containers', safe: true, detail: '继续推进一轮（结算链尾部容量控制自动挤出超限部分）' });
        }
        // v1.6.0: 登记表↔schema 物化一致性——登记声明但状态中不存在的容器（审计空转隐患）
        try {
          const rp = registryParity();
          if (rp.missing.length) {
            score -= Math.min(6, rp.missing.length);
            issues.push({ level: 'warn', key: 'capacity.unmaterialized', detail: rp.missing.length + ' 个已登记容器与状态骨架不一致（容量治理对其空转、直写会回滚事务）：' + rp.missing.slice(0, 4).map(m => m.path + '[' + (m.reason || '未物化') + ']').join('、') + (rp.missing.length > 4 ? ' 等' : '') + '——数组请在 defaultWorldState 补 []、对象补 {}' });
          }
        } catch (e) { WA.log('warn', '物化一致性自检异常（不阻断巡视）', e); }
        if (unreg7.length) {
          // 未登记非空数组：要么登记表漏登（登记义务），要么运行时新演进容器（需要确认是否有界）
          score -= Math.min(10, unreg7.length * 2);
          issues.push({ level: 'warn', key: 'capacity.unregistered', detail: unreg7.length + ' 个非空数组未登记容量：' + unreg7.slice(0, 4).join('、') + (unreg7.length > 4 ? ' 等' : '') + '——若无界增长会拖垮存档，请确认后登记 __BOUNDED_CAPS' });
        }
        // v1.8.0 块2：schema 类型污染可观测——ensureShape 检出但刻意保守保留原值的冲突，此前只沉睡在 loadStat
        const ls8 = this.loadStat();
        schemaPollution = (ls8 && ls8.lastFix && ls8.lastFix.conflicts) || 0;
        if (schemaPollution > 0) {
          score -= Math.min(12, schemaPollution * 4);
          issues.push({ level: 'warn', key: 'schema.pollution', detail: '本次载入检出 ' + schemaPollution + ' 处字段类型与默认结构不符（已保留原值未自动改写，防误删用户数据）——请用编辑器或 WA.store 核对这些容器是否被外部写入污染' });
        }
        // v1.8.0 块3：字节膨胀巡视（deep 模式专属，避免高频路径全量序列化）——条数合规但体积超阈的登记容器
        if (o.deep === true) {
          const bz8 = this.sizeAudit({ minBytes: 0, maxDepth: 8, bloatBytes: o.bloatBytes });
          if (bz8.bloat && bz8.bloat.length) {
            capBloat = bz8.bloat.length;
            score -= Math.min(8, capBloat * 2);
            issues.push({ level: 'warn', key: 'capacity.bloat', detail: capBloat + ' 个登记容器条数合规但字节超阈（体积膨胀）：' + bz8.bloat.slice(0, 4).map(function (b) { return b.path + '(' + Math.round(b.bytes / 1024) + 'KB)'; }).join('、') + (capBloat > 4 ? ' 等' : '') + '——单条过大，考虑收紧条目体积或调低 cap' });
          }
        }
      } catch (e) { WA.log('warn', '容量盘点异常（不阻断巡视）', e); }

      // ── 8. 世界逻辑自洽（v1.9.0）──
      //   inspector-state 的 10 组只读检查器（事件/势力/脉搏/认知/记忆/引用/软引用/注入/主观记忆/突发）
      //   此前只有人工点面板「状态体检」才会跑，自动巡视完全不知道世界有没有逻辑矛盾——治理层
      //   与检查层的断链接入后消除：世界坏了，巡视必须有人知道。
      let logicErrors = 0, logicWarns = 0, logicNewErrors = 0;
      try {
        if (WA.inspectorState && typeof WA.inspectorState.inspect === 'function') {
          const repL = WA.inspectorState.inspect(memCache || undefined);
          const cL = (repL && repL.counts) || {};
          logicErrors = cL.error || 0; logicWarns = cL.warn || 0;
          // 按 code 聚合的出现次数多重集：可区分「同类变多」与「旧项修掉但新项顶替」两种劣化
          const tallyL = (function () {
            const t = {};
            (repL.sections || []).forEach(function (sec) {
              (sec.issues || []).forEach(function (it) {
                if (it.level !== 'error') return;
                const ck = sec.code + ':' + it.code;
                t[ck] = (t[ck] || 0) + 1;
              });
            });
            return t;
          })();
          if (__logicBaseline.codes === null) {
            __logicBaseline.codes = tallyL;                       // 首次可见：整份记为基线，不追溯扣分
          } else {
            const baseL = __logicBaseline.codes;
            Object.keys(tallyL).forEach(function (ck) {
              const prev = baseL[ck] || 0;
              if (tallyL[ck] > prev) logicNewErrors += tallyL[ck] - prev;
            });
          }
          const worstL = (function () {
            const flat = WA.inspectorState.flatten(repL).filter(function (it) { return it.level === 'error'; });
            return flat.length ? String(flat[0].detail || '').slice(0, 60) : '';
          })();
          if (logicErrors > 0) {
            if (logicNewErrors > 0) {
              score -= Math.min(15, logicNewErrors * 5);
              issues.push({ level: 'error', key: 'logic.consistency', detail: logicErrors + ' 处世界逻辑瑕疵（较载入基线新增 ' + logicNewErrors + '）：' + worstL + '——推演/注入正基于矛盾数据，面板「状态体检」有逐条定位与修法' });
              actions.push({ id: 'review-logic', safe: false, detail: '面板「状态体检」查看 ' + logicErrors + ' 条明细并逐条修正（涉及取值判断，不自动改写）' });
            } else {
              issues.push({ level: 'info', key: 'logic.consistency', detail: logicErrors + ' 处历史遗留逻辑瑕疵（自载入基线以来未恶化，不扣健康分）：' + worstL });
            }
          }
          __logicBaseline.codes = tallyL;  // 基线滚动：恶化按次计，不重复惩罚同一存量
        }
      } catch (e) { WA.log('warn', '世界逻辑巡视异常（不阻断巡视）', e); }

      // ── 9. 引擎故障率（v1.9.0）──
      //   errorLog 此前只在面板显示条数，巡视不看；55 处静默 catch 也吞掉了引擎异常。
      //   口径取「自上次巡视以来的新增」而非绝对存量：存量可能是载入期历史，重复扣分会让分数永久锁死。
      //   游标用条目对象身份而非时间戳：Date.now() 为毫秒精度，同一批故障会跨两次巡视重复计入。
      //   游标失位（环被裁剪到底/切换聊天重载入）时按「整环皆新增」处理——宁可多报一次也不静默丢故障。
      let errTotal = 0, errRecent = 0, errSamples = [];
      try {
        const el = Array.isArray(WA.errorLog) ? WA.errorLog : [];
        errTotal = el.length;
        let recent = el;
        if (!__faultWatch.primed) {
          recent = [];                                          // 从未巡视过：只建基线，不追溯载入期历史
          __faultWatch.primedAt = clockWall();
        } else {
          const ix = el.indexOf(__faultWatch.cursor);
          // 游标可用 → 精确切片；失位（上次环空/环被重建）→ 退到「基线时刻之后产生」的时间口径，
          //   这样 loadEventLog 恢复的历史条目（t 早于基线）不会被误判为本周期新增。
          // v2.529.0（真缺陷，全量里才现形）：**环为空时必须重建基线**。
          //   primedAt 原本只在「从没巡视过」时写一次，之后永不刷新；而空环会把 cursor 置 null，
          //   于是「空环 → 又来了条目」这一形态下游标必然失位，退化成拿一个**几十节之前**的
          //   旧 primedAt 去比 —— 载入期恢复的历史条目（t 早于这一轮，但晚于那个旧基线）
          //   就被算成本周期新增，判据「3 存量 / 1 新增」在单跑里绿、在全量里红。
          //   单跑绿不是判据松，而是单跑时基线恰好是刚建的（同一行代码，两种现场两个答案）。
          //   空环即基线重建：那一轮本来就没有条目可算，把基线挪到此刻是唯一自洽的选择；
          //   环非空时不动 primedAt（失位折算仍按上一次基线，宁可多报一次也不静默丢故障）。
          if (!el.length) { recent = []; __faultWatch.primedAt = clockWall(); }
          else if (ix >= 0) recent = el.slice(ix + 1);
          else recent = el.filter(function (x) { return x && Number(x.t) >= __faultWatch.primedAt; });
        }
        errRecent = recent.length;
        errSamples = recent.slice(0, 3).map(function (x) { return String((x && x.msg) || '').slice(0, 24); });
        if (errRecent >= 3) {
          score -= Math.min(15, errRecent * 3);
          issues.push({ level: 'error', key: 'engine.faultRate', detail: '自上次巡视以来新增 ' + errRecent + ' 次引擎异常（error 环共 ' + errTotal + ' 条）：' + errSamples.join('、') + '——引擎在失败而非仅变慢，世界可能未按预期推进' });
          actions.push({ id: 'review-faults', safe: true, detail: '面板「诊断」查看错误环明细与来源模块' });
        } else if (errRecent > 0) {
          score -= 2;
          issues.push({ level: 'warn', key: 'engine.faultRate', detail: '自上次巡视以来新增 ' + errRecent + ' 条引擎异常：' + errSamples[0] });
        }
        __faultWatch.cursor = el.length ? el[el.length - 1] : null;  // 推进游标（空环时不保留失效引用）
        __faultWatch.primed = true;   // 与 cursor 分离：空环也要记住「已建立过基线」
      } catch (e) { WA.log('warn', '引擎故障巡视异常（不阻断巡视）', e); }
      __faultWatch.total = errTotal; __faultWatch.recent = errRecent;
      __faultWatch.recentCodes = errSamples;
      __faultWatch.logicErrors = logicErrors; __faultWatch.logicWarns = logicWarns; __faultWatch.logicNewErrors = logicNewErrors;
      if (errRecent > 0 || logicErrors > 0) __faultWatch.scansWithFault++;

      // ── 11. 模块装载完整性（v2.0.0）──
      //   模块加载失败 = 该引擎整块缺席（render 失败则插图全丢），但此前对健康分毫无影响。
      //   注册表（v2.0.0 块1 建立）也要校验：已加载 / 已注册 / 清单声明 是否三方对齐。
      let modDeclared = 0, modLoaded = 0, modFailed = 0, modMissing = 0, modFailedList = [];
      try {
        const decl = Array.isArray(WA.__loadOrder) ? WA.__loadOrder : null;
        if (decl && decl.length) {
          modDeclared = decl.length;
          modFailedList = (Array.isArray(WA.__loadFailed) ? WA.__loadFailed : []).slice();
          modFailed = modFailedList.length;
          modLoaded = modDeclared - modFailed;
          const reg = WA.modules || {};
          const missing = decl.filter(function (rel) { return !reg[rel] && modFailedList.indexOf(rel) < 0; });
          modMissing = missing.length;
          if (modFailed > 0) {
            score -= Math.min(24, modFailed * 8);
            issues.push({ level: 'error', key: 'module.integrity', detail: modFailed + '/' + modDeclared + ' 个模块加载失败（' + modFailedList.slice(0, 5).join('、') + (modFailed > 5 ? ' 等' : '') + '）——对应引擎整块缺席，本世界可能功能残缺，健康分不能代表完整体检' });
            actions.push({ id: 'review-modules', safe: false, detail: '面板「诊断」查看加载失败模块与尝试来源（多为文件缺失或语法错误）' });
          }
          if (modMissing > 0) {
            score -= Math.min(9, modMissing * 3);
            issues.push({ level: 'warn', key: 'module.integrity', detail: modMissing + ' 个模块已加载却未登记注册表（' + missing.slice(0, 5).join('、') + (modMissing > 5 ? ' 等' : '') + '）——装载审计与实际不符，插件清单可能被外部改写' });
          }
        }
      } catch (e) { /* 装载信息读取失败不阻断巡视 */ }
      // ── 12. 引擎自检能力接入（v2.0.0，deep 专属）──
      //   三个自检能力此前零运行时消费：contractAudit（推演契约对账）、samplerCheck（采样器自检）、
      //   purifier（净化规则有效性）。它们正是「引擎自己的体检」，本该由巡视统一裁决。
      //   deep 专属：全量契约扫描与多轮采样有可观开销，高频巡视路径不跑。
      let contractErrors = 0, contractWarns = 0, samplerPass = 0, samplerTotal = 0, samplerOk = true, purifierBad = 0, selfCheckRan = false;
      let purifyRuns = 0, purifyChanged = 0, purifyRuleErrors = 0;   // v2.1.0
      if (o.deep === true) {
        try {
          if (WA.contractAudit && typeof WA.contractAudit.audit === 'function') {
            selfCheckRan = true;
            const ca = WA.contractAudit.audit();
            const v = (ca && ca.verdict) || {};
            contractErrors = v.errorCount || 0; contractWarns = v.warnCount || 0;
            if (contractErrors > 0) {
              score -= Math.min(15, contractErrors * 5);
              const ci = (ca.issues || []).filter(function (i) { return i.level === 'error'; }).slice(0, 3).map(function (i) { return i.code; }).join('、');
              issues.push({ level: 'error', key: 'engine.contract', detail: contractErrors + ' 项推演契约阻断（' + ci + '）——契约声明与消费端已漂移，推演可能读到未声明字段' });
              actions.push({ id: 'review-contract', safe: false, detail: '面板「诊断」查看契约对账明细（声明/实测消费/枚举/跨模块漂移）' });
            } else if (contractWarns > 0) {
              // 存量提醒不扣分（与 v1.9.0「载入期存量不追溯扣分」一致）：declared_not_consumed
              // 等属长期观察项，每轮 deep 扣分会成噪音并污染基线分。
              issues.push({ level: 'info', key: 'engine.contract', detail: contractWarns + ' 项契约提醒（可用但需留意）：' + (ca.issues || []).filter(function (i) { return i.level !== 'error'; }).slice(0, 3).map(function (i) { return i.code; }).join('、') });
            }
          }
        } catch (e) { markDegraded('contractAudit', e); }
        try {
          if (WA.samplerCheck && typeof WA.samplerCheck.runChecks === 'function') {
            selfCheckRan = true;
            const sc = WA.samplerCheck.runChecks({});
            const sv = (sc && sc.verdict) || {};
            samplerPass = sv.pass || 0; samplerTotal = sv.total || 0; samplerOk = sv.ok !== false;
            if (!samplerOk) {
              const bad = (sc.checks || []).filter(function (c) { return !c.ok; }).map(function (c) { return c.name; }).join('、');
              score -= Math.min(12, (samplerTotal - samplerPass) * 4);
              issues.push({ level: 'warn', key: 'engine.sampler', detail: '记忆采样器自检未通过（' + samplerPass + '/' + samplerTotal + '）：' + bad + '——注入的记忆挑选可能偏离预期（引用丢失/近期偏置失效）' });
            }
          }
        } catch (e) { markDegraded('samplerCheck', e); }
        try {
          if (WA.purifier && typeof WA.purifier.getRules === 'function') {
            selfCheckRan = true;
            const rules = WA.purifier.getRules() || [];
            rules.forEach(function (r) {
              if (!r || !r.enabled) return;
              try { new RegExp(r.find, r.flags || 'g'); } catch (e) { purifierBad++; }
            });
            // v2.1.0: 净化运行观测——规则存在但从未命中/规则异常，都要看得见
            const ps = (typeof WA.purifier.stat === 'function') ? WA.purifier.stat() : null;
            if (ps) { purifyRuns = ps.runs || 0; purifyChanged = ps.changed || 0; purifyRuleErrors = ps.ruleErrors || 0; }
            if (purifyRuleErrors > 0) {
              score -= Math.min(6, purifyRuleErrors * 2);
              issues.push({ level: 'warn', key: 'engine.purifier', detail: purifyRuleErrors + ' 次净化规则执行异常（正则非法或替换值异常）——该规则已跳过，输出未按其预期净化' });
            }
            if (purifierBad > 0) {
              score -= Math.min(9, purifierBad * 3);
              issues.push({ level: 'warn', key: 'engine.purifier', detail: purifierBad + ' 条启用中的净化规则正则非法——该规则在 apply() 时静默失效，输出文本未按预期净化' });
              actions.push({ id: 'review-purifier', safe: false, detail: '面板「净化规则」修正非法正则（转义遗漏最常见）' });
            }
          }
        } catch (e) { markDegraded('purifier', e); }
      }
      // ── 13. 世界钟自动推进（v2.1.0）──
      //   calendar.suggestAdvance 此前零消费 = 世界钟功能整体失效（只能手动设时间）。
      //   接入 after 链后：模块缺失（时钟永远不会自动走）与「跑了但从未推进」必须可区分。
      let calendarAuto = false, calendarAdvances = 0, calendarRuns = 0;
      try {
        if (WA.calendar && typeof WA.calendar.stat === 'function') {
          const cs = WA.calendar.stat();
          calendarAuto = !!cs.auto; calendarAdvances = cs.advanced || 0; calendarRuns = cs.runs || 0;
        } else {
          score -= 4;
          issues.push({ level: 'warn', key: 'engine.calendar', detail: '世界钟模块缺失——after 链无时间推进节点，世界时间只能手动设定（正文写「次日」也不会推进）' });
        }
      } catch (e) { markDegraded('calendar', e); }
      // ── 14. 剧情参谋（v2.1.0）──
      //   generatePlan 此前零调用 = AI 弧线能力形同虚设（面板只能手写节拍）。
      //   注意：judge 通道未配置属用户配置缺失，不是故障——不扣分，只提示。
      let oracleGenerated = 0, oracleFailed = 0, oracleLastReason = null;
      try {
        if (WA.oracle && typeof WA.oracle.stat === 'function') {
          const os = WA.oracle.stat();
          oracleGenerated = os.generated || 0; oracleFailed = os.failed || 0; oracleLastReason = os.lastReason || null;
          if (oracleFailed > 0 && oracleLastReason && oracleLastReason !== 'judge-not-configured' && oracleLastReason !== 'empty-goal') {
            score -= Math.min(4, oracleFailed * 2);
            issues.push({ level: 'warn', key: 'engine.oracle', detail: oracleFailed + ' 次剧情参谋生成失败（原因：' + oracleLastReason + '）——弧线只能手写节拍' });
          }
        }
      } catch (e) { markDegraded('oracle', e); }
      // ── 15. 事件总线死信号（v2.1.0）──
      //   广播出去无人接收 = 世界推进的痕迹丢失（曾有 9 个死事件长期存在且完全不可见）。
      //   计分门控：只在实际挂载 UI 的运行时计分——测试/无头环境不加载面板，
      //   否则会把「环境没装 UI」当成故障扣分（污染基线）。
      let busDead = 0, busDeadEvents = [];
      try {
        if (WA.ui && WA.ui.mounted === true && typeof WA.busStats === 'function') {
          const bs = WA.busStats(999);
          const rows = (bs && bs.events) || [];
          // 口径：「曾经无人接」不算病——dead 是累计计数，扩展加载期（UI 未挂载）的广播会被永久计入；
          //   真正的病是「现在仍然无人接」（dead>0 且 listeners===0）——否则挂载后永久误报。
          busDeadEvents = rows.filter(function (r) { return (r.dead || 0) > 0 && (r.listeners || 0) === 0; }).map(function (r) { return r.event + '(' + r.dead + ')'; });
          busDead = busDeadEvents.length;
          if (busDead > 0) {
            score -= Math.min(6, busDead * 2);
            issues.push({ level: 'warn', key: 'bus.dead', detail: busDead + ' 个事件只广播无接收（状态变了界面/引擎都不知情）：' + busDeadEvents.slice(0, 4).join('、') + (busDead > 4 ? ' 等' : '') });
          }
        }
      } catch (e) { markDegraded('busStats', e); }
      // ── 16. 工作流节点失败（v2.1.0）──
      //   非 critical 节点失败不中断链（设计如此），但此前**巡视完全看不见**：
      //   世界推演/记忆巩固/演化等节点静默失败时，健康分照样满分。
      //   口径：只对「本轮新增」失败扣分（存量不追溯——沿用 v1.9.0 原则，防历史失败永久挂红）。
      let wfNewFails = 0, wfFailNodes = [], wfFailSample = null;
      try {
        if (WA.workflow && typeof WA.workflow.fails === 'function') {
          // v2.1.0: 首轮（-1）只建立基线不追溯；此后只算「上一轮之后新增」的失败。
          const fl = (__lastPatrolSeq < 0) ? { items: [] } : WA.workflow.fails(6, __lastPatrolSeq);
          wfNewFails = (fl.items || []).length;
          wfFailNodes = Array.from(new Set((fl.items || []).map(function (f) { return f.id; })));
          wfFailSample = (fl.items && fl.items[0]) || null;
          if (wfNewFails > 0) {
            score -= Math.min(8, wfNewFails * 3);
            const who = (fl.items || []).slice(0, 3).map(function (f) { return f.label + '（' + f.msg.slice(0, 40) + '）'; }).join('；');
            issues.push({ level: 'warn', key: 'engine.workflow', detail: '本轮 ' + wfNewFails + ' 次工作流节点失败（单节点失败不中断链，但该环节本轮未生效）：' + who });
            actions.push({ id: 'review-workflow-fail', safe: false, detail: '面板「日志」页查看失败留痕，或「概览」关闭该节点' });
          }
        }
      } catch (e) { markDegraded('workflowFails', e); }
      // ── 17. 宿主兼容层（v2.2.0）──
      //   背景：compatMvu.sync / compatTH.expose 在 v2.0.0 才被 init 激活，但「桥是否真的接上」
      //        仍无巡视可见性——MVU 没同步、TH 桥没暴露，健康分照样满分。
      //   计分口径（关键）：只对**真故障**扣分。宿主未启用 MVU（mvu-not-enabled）或未跑在
      //        TH 沙箱（非 TH 环境）属环境差异，不是扩展的缺陷——与「环境差异不得当故障扣分」
      //        （v1.9.0 原则、块4 的 WA.ui.mounted 门控）保持一致，否则每台机器基线都被压低。
      let compatMvuActive = null, compatThActive = null, compatMvuReason = null, compatThReason = null, compatFails = 0;
      try {
        if (WA.compatMvu && typeof WA.compatMvu.status === 'function') {
          const ms = WA.compatMvu.status();
          compatMvuActive = !!ms.active; compatMvuReason = ms.lastReason || null;
          if (String(compatMvuReason || '').indexOf('error:') === 0) {
            compatFails++;
            issues.push({ level: 'error', key: 'engine.compat', detail: 'MVU 兼容层异常：' + compatMvuReason + '——世界状态不再镜像进 stat_data' });
          }
        }
        if (WA.compatTH && typeof WA.compatTH.status === 'function') {
          const ts = WA.compatTH.status();
          compatThActive = !!ts.active; compatThReason = ts.lastReason || null;
          if (String(compatThReason || '').indexOf('error:') === 0) {
            compatFails++;
            issues.push({ level: 'error', key: 'engine.compat', detail: 'TH 桥接异常：' + compatThReason + '——TH 脚本/正则读不到世界状态快照' });
          }
        }
        if (compatFails > 0) {
          score -= Math.min(6, compatFails * 3);
          actions.push({ id: 'review-compat', safe: false, detail: '面板「工具」→「宿主兼容层」查看激活原因与同步计数' });
        }
      } catch (e) { markDegraded('compat', e); }
      // ── 18. 人物档案覆盖率（v2.2.0）──
      //   背景：registry.setProfile 是唯一人设写入 API 却全库零调用，用户无从建档，
      //        独白/观测子agent 的「性格锚点」永远显示「未建立」而无人知晓。
      //   计分口径：不扣分——「不建档」是用户的合法选择（纯剧情流也可能不需要档案），
      //        这里只把「注册了 NPC 却零档案」这一可用性缺口报成 info 可行动信号。
      let profRegistered = 0, profWith = 0, profEntries = 0;
      try {
        if (WA.registry && typeof WA.registry.profileStat === 'function') {
          const ps = WA.registry.profileStat();
          profRegistered = ps.registered || 0; profWith = ps.withProfile || 0; profEntries = ps.entries || 0;
          if (profRegistered > 0 && profWith === 0) {
            issues.push({ level: 'info', key: 'actors.profile', detail: '已注册 ' + profRegistered + ' 个 NPC 但档案全空——独白/观测子agent 的性格锚点将退化为「未建立」，推演缺少人设约束' });
            actions.push({ id: 'edit-npc-profile', safe: false, detail: '面板「人物」页点某人「档案」录入性格/观念/家庭/关系/经历（供推演作为认知边界）' });
          } else if (profRegistered > 0) {
            issues.push({ level: 'info', key: 'actors.profile', detail: profWith + '/' + profRegistered + ' 个 NPC 已建档（共 ' + profEntries + ' 条档案条目）' });
          }
        }
      } catch (e) { markDegraded('actorsProfile', e); }
      // ── 19. 设置键卫生（v2.2.0）──
      //   背景：settingsBus.pendingOrphan / store.orphanSettingsKeys 零消费——模块自己声明废弃的
      //        幽灵设置键既不可见也不可清；隔离处置史（quarantineAudit）同样没有出口。
      //   计分口径：不扣分（幽灵键是历史残留、不占运行成本），报 info 并给出清理入口。
      let orphanKeys = [], quarantineRestores = 0, quarantineDrops = 0;
      let sbIncoherent = 0, sbDormant = 0;
      let evictsN = 0, evictFailedN = 0, evictSitesN = 0;   // v2.13.0: 挤出侧三计量
      let randDrawsN = 0, randFailedN = 0, randReproducible = false;   // v2.14.0: 随机源三计量
      // v2.15.0: 时间源三计量（与上面完全并列——可复现性的两个输入各占一组）
      let clockNowCallsN = 0, clockFailedN = 0, clockReproducible = false;
      try {
        if (typeof this.orphanSettingsKeys === 'function') orphanKeys = this.orphanSettingsKeys() || [];
        // v2.3.0: 登记表自洽性与休眠登记——只采集不产议题（同 orphan 口径：
        //   自洽问题只在登记表被改坏时出现，休眠登记是「声明废弃但从未落盘」的正常状态，
        //   二者对普通用户都不是可行动项，报议题会造成告警疲劳）
        try {
          if (WA.settingsBus && typeof WA.settingsBus.selfCheck === 'function') {
            sbIncoherent = (WA.settingsBus.selfCheck().issues || []).length;
          }
          if (WA.settingsBus && typeof WA.settingsBus.dormantGhosts === 'function') {
            sbDormant = (WA.settingsBus.dormantGhosts() || []).length;
          }
        } catch (eSb) {}
        if (typeof this.quarantineAudit === 'function') {
          const qa = this.quarantineAudit();
          quarantineRestores = qa.restores || 0; quarantineDrops = qa.drops || 0;
        }
        //   口径（关键）：这里**只采集、不产议题**。orphan 候选的含义是「orphan:true 且键尚未落盘」，
        //   而 preset/oracle 两处内置注册天然满足该条件（用户还没建自定义预设/还没设弧线）——
        //   把它报成议题会让每个新库永久挂一条不可消除的 info（告警疲劳，且非用户可行动项）。
        //   可见性改由按需路径承担：面板「工具」→「设置键」与诊断 runtime.settingsBus / verdict。
        //   隔离处置史同理：一旦处置过一次就永久 >0，属历史事实而非当前缺陷。
      } catch (e) { markDegraded('settingsHygiene', e); }
      // ── 9.5 挤出侧（v2.13.0）──
      //   为什么健康分要看它：挤出是本仓库唯一「按设计把数据丢掉」的路径，
      //   而它此前零计量——长局跑了 200 轮之后 NPC 只剩 48 个、伏笔被终态条目挤掉，
      //   面板/诊断/健康分上都没有出口，用户只能凭记忆发现「少了谁」。
      //   分级口径与写侧/删侧一致：**失败**是缺陷（未知站点/参数非法＝代码问题）报 error；
      //   正常挤出是设计行为，只报 info 并点名最近被丢的是谁。
      try {
        const es = (WA.evict && typeof WA.evict.evictStat === 'function') ? WA.evict.evictStat() : null;
        if (es) {
          evictsN = es.evicts; evictFailedN = es.evictFailed; evictSitesN = es.sites;
          if (es.evictFailed > 0) {
            score -= 6;
            issues.push({ level: 'error', key: 'evict.failed', detail: '挤出侧有 ' + es.evictFailed + ' 次失败（' + JSON.stringify(es.failedBy) + '）：未知站点/参数非法＝代码缺陷，数据未被截断而是继续超限增长——最近：' + ((es.lastFail || {}).site || '?') + '/' + ((es.lastFail || {}).reason || '?') });
            actions.push({ id: 'review-evict-fail', safe: false, detail: '面板「诊断」查看挤出失败明细（须改代码或补站点登记，不是清存储能解决的）' });
          } else if (es.evicts > 0) {
            const top = Object.keys(es.bySite).sort(function (a, b) { return es.bySite[b].dropped - es.bySite[a].dropped; })[0];
            // v2.13.0（端到端审计自纠）：取**该站点自己的**丢弃物摘要，而不是全局最近几条。
            //   全局环形 12 条在多站点场景下会被后发生的站点冲掉，于是「最频繁的那个站点
            //   到底丢了谁」反而看不到（实测：people 丢 32 人，报表里只剩「伏笔18、伏笔19」）。
            const topWhat = ((es.bySite || {})[top] || {}).lastWhat || [];
            const what = topWhat.slice(-2).join('、') || (es.lastDropped || []).slice(-2).map(function (x) { return x.what; }).join('、');
            issues.push({ level: 'info', key: 'evict', detail: '本轮已发生 ' + es.evicts + ' 次容量挤出，共丢弃 ' + es.evicted + ' 项（最频繁：' + (top || '?') + '，其最近丢弃：' + (what || '—') + '）——这是设计内的有界收纳，但「丢了什么」应当可见' });
          }
        }
      } catch (eEv) { markDegraded('evict', eEv); }
      let bridgePublishesN = 0, bridgeFailuresN = 0, bridgeExternalReadsN = 0, bridgeEnabledN = false; // v2.16.0: 对外桥
      // v2.94.0（O7）：资源账本异常笔——健康分此前对「库存被写坏」完全无感（O5 只把异常笔
      //   送进诊断与面板，体检结论仍可能报 ok）。计数与归因分开：只读，不调 grant/transfer。
      let orgAnomaliesN = 0, orgDriftN = 0, orgNegativeN = 0, orgOverpayN = 0, orgJournalDroppedN = 0;
      // v2.154.0（RX7）：世界生态自洽审计的读数位。**读上一轮扫描结果、本轮不重扫** ——
      //   巡视挂在每轮链路上，重扫会把审计器自己的开销塞进每一轮（正是本仓点名的「观测污染被观测者」）。
      //   `cohFresh` 区分「本轮之前真扫过」与「开着但从没扫过」——后者不是「四类都对得上」。
      let cohErrorsN = 0, cohWarnsN = 0, cohTruncatedN = 0, cohSweptAt = 0, cohByCode = {}, cohFresh = false;
      let cohEnabledN = false;
      // v2.17.0: 记忆桥消费面——上面那组信号答的是「我发得出去吗」，这组答「我读得进来吗」。
      //   两者是同一套互操作的两条边：只有发文没有读入，说明这个扩展只把世界摆在门口，
      //   却不看另一个插件记的那本账，「两个钟对不上」就永远没人发现。
      let lonshaAvailableN = false, lonshaVerdictN = '', lonshaDaysN = null;
      // [v2.18.0] 反向消费面扩到九本账：账本画像 + 对读面（环有没有被认出来 / 三本账可比几处 / 差集多大）
      let lonshaLedgersN = 0, lonshaAbsentLedgersN = 0, lonshaEchoPresentN = false;
      let lonshaBridgesComparableN = 0, lonshaBridgeDriftN = 0, lonshaBridgeConflictN = 0;
      // ── 9.6 随机源（v2.14.0）──
      //   为什么健康分要看随机源：它本身不是「世界坏了」，但它决定**其余所有体检结论能不能被复核**。
      //   v2.13.0 让「长局里丢的是谁」可见，而丢的那个「谁」正是随机采样挑中的——
      //   同一存档重放一次被挤出的就是另一批人，于是「我修好了吗」在原理上无法回答。
      //   分级：参数非法（非法种子被静默接受会让复现结论本身不可信）＝缺陷，报 error；
      //   未显式播种＝正常默认态，只报 info（它是「结果不可复核」的**根因说明**，不是故障）。
      try {
        const rs = (WA.rand && typeof WA.rand.randStat === 'function') ? WA.rand.randStat() : null;
        if (rs) {
          randDrawsN = rs.draws; randFailedN = rs.failed; randReproducible = !!rs.reproducible;
          if (rs.failed > 0) {
            score -= 6;
            issues.push({ level: 'error', key: 'rand.failed', detail: '随机源有 ' + rs.failed + ' 次参数非法（' + JSON.stringify(rs.failedBy) + '）：非法种子/区间未被静默接受（已归因并退回默认），但调用点是缺陷——若非法的是种子，「已复现」的结论不可信' });
          } else if (rs.draws > 0 && !rs.reproducible) {
            issues.push({ level: 'info', key: 'rand', detail: '本会话 ' + rs.draws + ' 次决策抽取来自**自动种子**（' + rs.channels + ' 个通道，最近：' + (rs.lastChannel || '?') + '）——「同样操作两次结果不同」是随机源头没定，不是引擎不稳定；要复现执行 `WA.rand.seed(<数字>)`' });
          }
        }
      } catch (eRd) { markDegraded('rand', eRd); }
      // ── 9.7 时间源（v2.15.0）──
      //   为什么健康分要看时间源：v2.14.0 把随机源收成单一出口，于是「掷骰」这一半可复现了，
      //   而可复现性要两个输入同时确定——第二个输入（时间）在此前一格未管。
      //   后果不是「世界坏了」，而是**其余所有体检结论都不能被复核**：
      //   同一份存档 + 同一个种子重放，写进磁盘的每一个时间戳仍然不同。
      //   分级与随机源同口径：参数非法（非法冻结时刻被静默接受）＝缺陷，报 error；
      //   未冻结＝正常默认态（跟墙钟走），只报 info——它是「明明播了种还是对不上」的根因说明。
      try {
        const ck = (WA.clock && typeof WA.clock.clockStat === 'function') ? WA.clock.clockStat() : null;
        if (ck) {
          clockNowCallsN = ck.nowCalls; clockFailedN = ck.failed; clockReproducible = !!ck.reproducible;
          if (ck.failed > 0) {
            score -= 6;
            issues.push({ level: 'error', key: 'clock.failed', detail: '时间源有 ' + ck.failed + ' 次参数非法（' + JSON.stringify(ck.failedBy) + '）：非法冻结时刻/步长未被静默接受（已归因并退回默认），但调用点是缺陷——若非法的是冻结时刻，「已冻结」的结论不可信，本轮复现结论同样不可信' });
          } else if (ck.nowCalls > 0 && !ck.reproducible) {
            issues.push({ level: 'info', key: 'clock', detail: '本会话 ' + ck.nowCalls + ' 次决策时间读取来自**墙钟**（' + ck.sites + ' 个站点，最近：' + (ck.lastSite || '?') + '）——「同样的种子两次跑出来的存档还是不一样」根因在此：随机源定了，时刻没定；要复现执行 `WA.clock.freeze(<时刻戳>)`' });
          }
        }
      } catch (eCk) { markDegraded('clock', eCk); }
      // ── 9.8 对外只读互操作桥（v2.16.0）──
      //   为什么健康分要看对外桥：本扩展此前全库零对外引用，是这套三插件里**唯一没有出口**的一个。
      //   于是「另两个插件看到的世界」与「真正的世界状态」是不是同一份，没有任何地方答得上来。
      //   分级与随机源/时间源同型——「休眠」是设计内默认态（info），「开闸却发不出去」才是缺陷：
      //     · 发布失败 > 0 ⇒ error（外部拿到 null 且不知道原因＝静默降级）；
      //     · 开闸但零发布 ⇒ warn（开关在，活儿没干）；
      //     · 闸关着外面却在一遍遍读 ⇒ warn（对方拿到的永远是 null，看起来像「世界是空的」）。
      try {
        const bd = (WA.bridge && typeof WA.bridge.stat === 'function') ? WA.bridge.stat() : null;
        if (bd) {
          bridgePublishesN = bd.publishes; bridgeFailuresN = bd.failures;
          bridgeExternalReadsN = bd.externalReads; bridgeEnabledN = (WA.bridge.settings() || {}).enabled === true;
          if (bd.failures > 0) {
            score -= 5;
            issues.push({ level: 'error', key: 'bridge.failed', detail: '对外桥有 ' + bd.failures + ' 次发布失败（最近：' + ((bd.lastFailure || {}).reason || '?') + '）：外部侧拿到的是 null 且分不清「世界是空的」与「投影坏了」——占位失败会静默持续' });
          } else if (bridgeEnabledN && bd.publishes === 0) {
            score -= 3;
            issues.push({ level: 'warn', key: 'bridge', detail: '对外桥已开闸（' + bd.refreshes + ' 次刷新请求）却一次也没发布——开关开着没在干活' });
          } else if (!bridgeEnabledN && bd.externalReads > 0) {
            // v2.382.0（历史欠账消红）：本格原判据是「闸关着 且 externalReads > 0 ⇒ warn -3」。
            //   它同时踩了两条本仓已确立的裁决，故改为 info（不扣分）：
            //   ① **健康分 = 当前状态缺陷，审计计数 = 历史经历**（v0.4.0 给 rescue / integrity
            //      定的口径）。`externalReads` 是进程级**累计**计数（engines/bridge.js 的模块级
            //      __stat，清 localStorage 清不掉）——它只增不减，用一条只增的计量去判「此刻
            //      有没有缺陷」，等于让健康分在第一次外部读取之后**永久**回不到 100。
            //      这正是 rescue 判据当初被改掉的同一种错法。
            //   ② **出厂默认值不构成缺陷**。桥的 def 就是 `enabled:false`（休眠是设计内默认态，
            //      下方 `else if (!bridgeEnabledN)` 分支自己写的就是「不是故障」）。
            //      本格真正想说的是「对方这个世界需要它，但闸关着」——那是**配置建议**，
            //      属 info/建议，不是本扩展的状态缺陷：本扩展此刻的行为（休眠、
            //      返回 null、把拒绝记进 refused 与 lastRefusal）**完全正确**。
            //   现场立据：v0.4.0「干净库健康分 100/ok」段实测 97/ok + warn:bridge，
            //      扣的正是这 3 分；而该段自己的 localStorage 是清空的（存储面干净），
            //      污染来自同进程内更早的 bridge 专锁真调过一次 snapshot() 记账。
            //   保留可追溯：读取次数、最近被拒时间、开闸写口全部如实给出。
            //   ⚠ 两条**真实**缺陷的扣分原样保留：`failures > 0`（发布失败 ⇒ 外部拿到 null
            //     且分不清原因，-5）与 `enabled && publishes === 0`（开关开着零产出，-3）。
            issues.push({ level: 'info', key: 'bridge.idleRead',
              detail: '对外桥休眠（出厂默认）期间被外部读取过 ' + bd.externalReads + ' 次'
                + (bd.lastRefusal && bd.lastRefusal.at ? '（最近一次 ' + Math.round((clockWall() - bd.lastRefusal.at) / 1000) + 's 前）' : '')
                + '：每次返回 null 并已如实记入 refused —— 本扩展行为正确，这是**配置建议**'
                + '（若确需互操作，开闸：WA.bridge.setSettings({ enabled: true })）'
                + '，不计入健康分（累计计量不是当前缺陷）' });
          } else if (!bridgeEnabledN) {
            issues.push({ level: 'info', key: 'bridge', detail: '对外桥休眠（默认）：RubyPhone 世界脉搏/TimeManager 与 LonSha 世界推进此刻各自描述世界——不是故障，但「两边对不上」的根因在此' });
          } else if (bd.publishes > 0) {
            issues.push({ level: 'info', key: 'bridge', detail: '对外桥已发布 ' + bd.publishes + ' 次快照（' + (bd.snapshotBytes || 0) + ' 字节，floor=' + bd.publishedFloor + '，外部读取 ' + bd.externalReads + ' 次，作废 ' + bd.invalidations + ' 次）' });
          }
        }
      } catch (eBd) { markDegraded('bridge', eBd); }
      // ── 9.9 记忆桥消费面（v2.17.0 → v2.18.0 扩到九本账）──
      //   与 9.8 是同一套互操作的两条边。分级：读不到＝info（对方未装是常见合法配置，
      //   且 reason 已可归因，不必扣分）；两钟不一致＝info（不是故障——正文校准的钟与
      //   推演钟本来就各自演化，但它必须可见，否则「两边对不上」永远只是用户的感觉）。
      try {
        if (WA.lonshaReader && typeof WA.lonshaReader.readLonshaSnapshot === 'function') {
          const lrd = WA.lonshaReader.readLonshaSnapshot({ refresh: false });
          lonshaAvailableN = !!lrd.ok;
          if (lrd.ok) {
            const ldf = WA.lonshaReader.diffWithLonsha(lrd.snapshot);
            lonshaVerdictN = ldf.verdict; lonshaDaysN = ldf.days;
            if (ldf.verdict === 'world-ahead' || ldf.verdict === 'world-behind') {
              issues.push({ level: 'info', key: 'lonsha.drift', detail: '记忆桥对账：两个钟相差 ' + ldf.days + ' 天（本扩展 ' + (ldf.worldDate || '?') + ' vs LonSha ' + (ldf.lonshaDate || '?') + '）——不是故障，是此前根本看不见的事实' });
            } else if (ldf.verdict === 'lonsha-empty') {
              issues.push({ level: 'info', key: 'lonsha', detail: '记忆桥已就绪，但对方尚未记录时间（等它即可，与本扩展的无公历钟是两件事）' });
            }
            // [v2.18.0] 反向消费面扩到九本账 + **环归因**：本侧真正吃进来的是三类读数——
            //   ① 对方给了几本账：`ledgers` 三态画像 + **上游键集自证**（`echoShape.missing` 非空
            //      即说明本侧读了一个上游并不外供的键；那种缺陷在真实联调下恒为 absent，
            //      却能靠手工夹具喂绿——正是「测试绿而生产不工作」）；
            //   ② 环：`worldLedgerRead` 是对方**读本扩展**所得的投影，`kind='echo'`，
            //      不是「对方的世界」——必须可见，否则会被当外部事实引用；
            //   ③ 三处对读面：**透传**对方已算好的差集结论（本侧不自算，自算等于拿投影跟自己对账），
            //      不可比时一律 0，绝不出现假的「我这边多出来 N 项」。
            try {
              const lsum = WA.lonshaReader.ledgerSummary(lrd.snapshot);
              lonshaLedgersN = lsum.total; lonshaAbsentLedgersN = lsum.absentList.length;
              lonshaEchoPresentN = !!lsum.echoPresent;
              if (lsum.absentList.length) {
                issues.push({ level: 'info', key: 'lonsha.ledgers',
                  detail: '记忆桥：对方未外供 ' + lsum.absentList.length + ' 本账（' + lsum.absentList.join('/') + '）——'
                    + '「没外供」与「显式为空」是两件事：前者本侧应降级，后者照常推演' });
              }
              const lb = WA.lonshaReader.ledgerBridges(lrd.snapshot);
              if (lsum.echoPresent) {
                issues.push({ level: 'info', key: 'lonsha.echo',
                  detail: '对方外供了对读读数（' + WA.lonshaReader.ECHO_SECTION + '）——它反映的是**对方眼里的本扩展**，'
                    + '不是「对方的世界」；引用前须认得这是环（kind=echo），别拿自己的投影当外部事实' });
                // 上游键集自证：本侧**认**的键里，哪些上游其实没给（真缺陷）；上游给了哪些本侧还没读（漏读）。
                const esh = lb.echoShape || {};
                if (esh.missing && esh.missing.length) {
                  issues.push({ level: 'warn', key: 'lonsha.echoKeys',
                    detail: '对读读数：本侧读了上游并不外供的键 ' + esh.missing.join('/')
                      + '——真实联调下这几处读数恒为空（测试夹具喂绿也改不了这一点）' });
                }
                if (esh.unknown && esh.unknown.length) {
                  issues.push({ level: 'info', key: 'lonsha.echoNew',
                    detail: '对读读数：上游多给了 ' + esh.unknown.length + ' 个本侧尚未消费的键（' + esh.unknown.join('/') + '）' });
                }
              }
              const cmpB = lb.items.filter(function (x) { return x.comparable; });
              lonshaBridgesComparableN = cmpB.length;
              lonshaBridgeDriftN = cmpB.reduce(function (a, x) { return a + (x.worldOnlyTotal || 0) + (x.localOnlyTotal || 0); }, 0);
              lonshaBridgeConflictN = lb.items.reduce(function (a, x) { return a + (x.conflicts || 0); }, 0);
              if (lonshaBridgeDriftN > 0) {
                issues.push({ level: 'info', key: 'lonsha.bridgeDrift',
                  detail: '两本账对不上：对读面 ' + cmpB.length + '/3 可比，差集共 ' + lonshaBridgeDriftN
                    + ' 项（明细由**对方**算出，本侧透传不重算）——只报差集，不合并、不覆盖' });
              }
              if (lonshaBridgeConflictN > 0) {
                issues.push({ level: 'info', key: 'lonsha.bridgeConflict',
                  detail: '对读面检出 ' + lonshaBridgeConflictN + ' 处**位置冲突**（两侧都记了、记的不一样）——'
                    + '「一边没记」（one-sided）不算冲突，本侧不把两者混报' });
              }
              if (cmpB.length === 0 && lb.items.length) {
                issues.push({ level: 'info', key: 'lonsha.bridgeUncomparable',
                  detail: '对读面 3 处**全部不可比**——对方未外供对读读数，或本侧 store 尚无对应账本；'
                    + '此时不得报「差集为 0」（那会被误读成「两边一致」）' });
              }
            } catch (eLb) { markDegraded('lonsha.ledgers', eLb); }
          } else {
            lonshaVerdictN = lrd.reason;
          }
        }
      } catch (eLs2) { markDegraded('lonsha', eLs2); }
      // ── 9.10 资源账本异常笔（v2.94.0 / O7）──
      //   为什么健康分要看它：v2.92.0 把逐笔流水与异常笔三类（前后值漂移 / 负库存 / 超额支付）
      //   算出来了，但只送进诊断与面板——**体检结论照样能报 ok**。于是「库存被写坏、账上一切正常」
      //   这件事在健康分层面仍然是不可见的：面板要用户主动点「资源账本」才看得到。
      //   分级与随机源/时间源同型——「没交易」是设计内默认态（不报），「有异常笔」才是缺陷：
      //     · 异常笔 > 0 ⇒ error（库存与流水对不上：这是账本自证「我被写坏了」）；
      //     · 流水挤出 > 0 ⇒ info（环形上限的设计内行为，但要说清「对账只核到带内」）。
      //   **观测不得改变被观测对象**：只读 anomalies() / journalStat，不调 grant / transfer。
      try {
        if (WA.org && typeof WA.org.ledgerView === 'function') {
          const ov = WA.org.ledgerView();
          const oa = (ov && ov.anomalies) || null;
          if (oa) {
            orgAnomaliesN = oa.count || 0;
            orgDriftN = (oa.stockDrift || []).length;
            orgNegativeN = (oa.negativeStock || []).length;
            orgOverpayN = (oa.overpay || []).length;
            orgJournalDroppedN = ov.dropped || 0;
            if (orgAnomaliesN > 0) {
              score -= Math.min(18, orgAnomaliesN * 6);
              issues.push({ level: 'error', key: 'org.anomalies', detail: '资源账本检出 ' + orgAnomaliesN + ' 笔异常（前后值漂移 ' + orgDriftN + ' / 负库存 ' + orgNegativeN + ' / 超额支付 ' + orgOverpayN + '）——库存与流水对不上，账本自证被写坏；面板「资源账本」看明细' });
              actions.push({ id: 'review-org-anomalies', safe: true, detail: '面板人物页「资源账本」查看逐笔异常明细' });
            } else if (orgJournalDroppedN > 0) {
              issues.push({ level: 'info', key: 'org.journal', detail: '资源流水已挤出 ' + orgJournalDroppedN + ' 笔（环形上限的设计内行为）——对账只核到**带内**，跨会话全量须显式导出流水卷（WA.org.exportJournal）' });
            }
          }
        }
      } catch (eOrg) { markDegraded('org.ledger', eOrg); }
      // ── 9.11 世界生态自洽审计（v2.154.0 / RX7）──
      //   为什么健康分要看它：eco-audit 把四本账（编年史 / 日程 / 传播链 / 因果链）**彼此之间**
      //   的矛盾算出来了，但只送进诊断与面板——**体检结论照样能报 ok**。于是「一个人同时被排在
      //   两处、一条链引用了它之后才发生的事」在健康分层面仍然不可见：面板要用户主动点「自洽审计」
      //   才看得到（与 v2.94.0 的资源账本异常笔同型）。
      //   分级：error 级问题 ⇒ 扣分并报 error 议题（世界自证「我这里前后对不上」）；
      //       只有 warn 级 ⇒ info 议题（可追溯，不扣分）；本轮已扫过、这次没重扫 ⇒ 如实标『读的是上一轮读数』
      //       （**观测不得改变被观测对象**：常规巡视不重扫，重扫会把它自己挂进每一轮的开销里）。
      //   空集（真干净）⇒ info 议题：**「扫过且干净」与「没扫」必须可分**。
      try {
        if (WA.ecoAudit && typeof WA.ecoAudit.stat === 'function') {
          const eaCfg = (typeof WA.ecoAudit.getSettings === 'function') ? WA.ecoAudit.getSettings() : null;
          const eaSt = WA.ecoAudit.stat();
          cohEnabledN = !!(eaCfg && eaCfg.enabled);
          if (eaCfg && eaCfg.enabled) {
            const last = (typeof WA.ecoAudit.lastSweep === 'function') ? WA.ecoAudit.lastSweep() : null;
            const fresh = !!(last && last.ok === true);
            cohErrorsN = fresh ? last.errors : 0;
            cohWarnsN = fresh ? last.warns : 0;
            cohTruncatedN = fresh ? last.truncated : 0;
            cohSweptAt = fresh ? last.at : 0;
            cohByCode = fresh ? Object.assign({}, last.byCode) : {};
            cohFresh = fresh;
            if (fresh && last.errors > 0) {
              score -= Math.min(18, last.errors * 6);
              issues.push({ level: 'error', key: 'ecology.incoherent', detail: '世界生态自洽审计检出 ' + last.errors + ' 条 error 级矛盾（共 ' + last.total + ' 条）——四本账前后对不上，世界自证不一致；面板「联网」页看逐条明细' });
              actions.push({ id: 'review-ecology', safe: true, detail: '面板「联网」页查看自洽审计逐条明细（本版只报不改）' });
            } else if (fresh && last.warns > 0) {
              issues.push({ level: 'info', key: 'ecology.warn', detail: '自洽审计 ' + last.warns + ' 条 warn 级议题（无 error）——可追溯，不扣分' });
            } else if (fresh) {
              issues.push({ level: 'info', key: 'ecology.clean', detail: '自洽审计四类全过（最近一次扫描于 ' + new Date(last.at).toLocaleTimeString() + '）' });
            } else if (last && last.reason === 'stale') {
              issues.push({ level: 'info', key: 'ecology.stale', detail: '世界或审计规则已变化，上一份自洽读数已过期，需重新扫描；旧读数不参与当前健康分' });
            } else {
              // 开着但**从没扫过**：这不是「干净」，是「没体检」——如实报，不冒充健康。
              issues.push({ level: 'info', key: 'ecology.unswept', detail: '自洽审计已启用但本轮之前从未扫描过——「没扫」不等于「四类都对得上」' });
            }
            if (cohTruncatedN > 0) {
              issues.push({ level: 'info', key: 'ecology.truncated', detail: '自洽审计有 ' + cohTruncatedN + ' 条超出本轮上限被截（调大 ecoAudit 的 maxIssues 可看全）' });
            }
          }
        }
      } catch (eEco) { markDegraded('ecology.audit', eEco); }
      // ── 10. 巡视自身完整性（v2.0.0）──
      //   采集节静默失败会让 signals 归零、健康分假绿——「体检没做」与「体检健康」必须可区分。
      let degradedN = 0;
      try {
        degradedN = __maintainDegraded.sections.length;
        if (degradedN > 0) {
          const names = __maintainDegraded.sections.map(function (x) { return x.section; });
          score -= Math.min(20, degradedN * 6);
          issues.push({ level: 'error', key: 'patrol.degraded', detail: degradedN + ' 个巡视采集节异常（' + names.join('、') + '）——本轮健康分不完整，对应信号已归零，不能据此判定世界健康' });
          actions.push({ id: 'review-degraded', safe: false, detail: '面板「诊断」查看生成器异常明细（采集节抛错通常意味着上游数据损坏）' });
          // v2.0.0 fix: 降级轮分数封顶——采集节失败会把该节 signals 归零，连带抹掉它本应产生的扣分
          // （曾出现「降级只扣 12，却抹掉 8 分 diag warn，净 Δ 仅 4」）。若被抹掉的是更大额扣分，
          // 分数会不降反升——巡视坏了反而更「健康」。故有降级时不得报 ok 档（≥90）。
          score = Math.min(score, 89);   // 封顶 89：保留降级分级粒度
        }
      } catch (e) { /* 台账读取失败不阻断 */ }
      score = Math.max(0, Math.min(100, score));
      const level = score >= 90 ? 'ok' : score >= 70 ? 'warn' : 'degraded';
      let applied = null;
      // v0.4.0: 自动回收门槛（保守优先，与 v0.1.52「删除属用户决策」契约兼容）——
      // 只自动回收「聊天已彻底消失」的键：既无 state 本体、也无 state 隔离副本。
      //   ① 该聊天的过期诊断键（宿主不存在，纯噪音）
      //   ② 该聊天的孤儿恢复点（无处可回滚）
      // 绝不自动回收：仍存在聊天的诊断键（用户可能要看日志）、隔离溢出（可能是唯一幸存现场）、
      // 当前聊天 / settings / wb / state 本体。
      const minFreed = typeof o.minFreedBytes === 'number' && o.minFreedBytes > 0 ? o.minFreedBytes : 0;
      let eligible = [];
      if (apply && plan && plan.remove.length) {
        const liveChats = {};
        listWorldAxisKeys().forEach(function (k) {
          const c = classifyKey(k);
          if (c.family === 'state' || (c.family === 'corrupt' && c.quarantine === 'state')) liveChats[c.chat] = true;
        });
        eligible = plan.remove.filter(function (r) {
          return r.reason !== 'corrupt-overflow' && r.chat && !liveChats[r.chat] && r.chat !== getChatId();
        });
        const eligibleBytes = eligible.reduce(function (acc, r) { return acc + (r.bytes || 0); }, 0);
        if (eligibleBytes < minFreed) eligible = [];
      }
      if (eligible.length) {
        let removed = 0, freed = 0;
        eligible.forEach(function (r) {
          // v2.9.0: 受控删除 + 只对**真的删掉**的键计数。此前 `removed++` 在裸调用之后无条件执行，
          //   删除失败也计入 removed / freedBytes → 巡视报「已自动释放 N KB」而实际一个字节没释放，
          //   用户按提示继续清理却永远清不出空间（与 v2.6.0 修掉的「writes 计尝试而非成功」同型）。
          const rr = removeVerified(r.key);
          if (rr.ok && rr.removed) { removed++; freed += (r.bytes || 0); }
        });
        applied = { removed: removed, freedBytes: freed };
        __maintainStat.autoApplies++; __maintainStat.lastAutoFreedKeys = removed; __maintainStat.lastAutoFreedBytes = freed;
      }
      __maintainStat.lastScore = score; __maintainStat.lastLevel = level;
      // v2.1.0: 游标推进到当前台账序号（下一轮的 since）。台账缺失时保持不动，避免误推。
      try { if (WA.workflow && typeof WA.workflow.failStats === 'function') { const _fsq = WA.workflow.failStats(); if (_fsq && typeof _fsq.seq === 'number') __lastPatrolSeq = _fsq.seq; } } catch (e) {}
      return {
        score: score, level: level, issues: issues, actions: actions, applied: applied,
        // v0.4.0: 可回收键名清单（供 init 指纹节流；与 v0.1.54「键名排序串」契约同粒度——
        // 只报议题名会让新垃圾集签名不变，导致指纹告警失效）
        planKeys: (plan && plan.remove ? plan.remove.map(function (r) { return r.key; }).sort() : []),
        signals: {
          totalKeys: stat ? stat.totalKeys : 0, totalBytes: stat ? stat.totalBytes : 0,
          reclaimable: plan ? plan.remove.length : 0, reclaimableBytes: plan ? plan.freedBytes : 0,
          diagPct: db ? db.diagPct : 0,
          quarantineSites: qs ? qs.stateSites : 0, quarantineParseable: qs ? qs.parseable : 0,
          chatsChecked: va ? va.total : 0, chatsProblem: va ? va.problems.length : 0,
          rescueFailed: rs ? rs.failed : 0, rescueFailing: rescueNow,
          conflictSites: conflictSites.length, conflictDetected: __conflictStat.detected,
          externalWrites: extW, conflictQuarantined: __conflictStat.quarantined,
          capacityDrifted: capDrifted, capacityUnregistered: capUnregistered,
          capacityBloat: capBloat, schemaPollution: schemaPollution,  // v1.8.0
          logicErrors: logicErrors, logicWarns: logicWarns, logicNewErrors: logicNewErrors,
          engineErrors: errTotal, engineErrorsRecent: errRecent,  // v1.9.0
          patrolDegraded: degradedN, patrolDegradedSections: __maintainDegraded.sections.map(function (x) { return x.section; }),  // v2.0.0
          moduleDeclared: modDeclared, moduleLoaded: modLoaded, moduleFailed: modFailed, moduleMissing: modMissing,  // v2.0.0
          moduleFailedList: modFailedList.slice(0, 12),
          contractErrors: contractErrors, contractWarns: contractWarns,  // v2.0.0
          samplerOk: samplerOk, samplerPass: samplerPass, samplerTotal: samplerTotal, purifierBadRules: purifierBad, selfCheckRan: selfCheckRan,
          purifyRuns: purifyRuns, purifyChanged: purifyChanged, purifyRuleErrors: purifyRuleErrors,  // v2.1.0
          calendarAuto: calendarAuto, calendarAdvances: calendarAdvances, calendarRuns: calendarRuns,  // v2.1.0
          oracleGenerated: oracleGenerated, oracleFailed: oracleFailed,  // v2.1.0
          busDead: busDead, busDeadEvents: busDeadEvents.slice(0, 8),  // v2.1.0
          wfNewFails: wfNewFails, wfFailNodes: wfFailNodes.slice(0, 6), wfFailSample: wfFailSample,  // v2.1.0
          compatMvuActive: compatMvuActive, compatThActive: compatThActive,  // v2.2.0
          compatMvuReason: compatMvuReason, compatThReason: compatThReason, compatFails: compatFails,
          profRegistered: profRegistered, profWith: profWith, profEntries: profEntries,  // v2.2.0
          orphanSettings: orphanKeys.length, quarantineRestores: quarantineRestores, quarantineDrops: quarantineDrops,  // v2.2.0
          sbIncoherent: sbIncoherent, sbDormant: sbDormant,  // v2.3.0
           // v2.13.0: 挤出侧（七面治理最后一面）——evicts>0 是设计内行为，evictFailed>0 是代码缺陷
           evicts: evictsN, evictFailed: evictFailedN, evictSites: evictSitesN,
           // v2.14.0: 随机源——randDraws>0 且 randReproducible=false 说明「本轮结论不可复核」（设计内默认态），
           //   randFailed>0 才是缺陷（非法种子被静默接受会让「已复现」的结论本身不可信）。
           randDraws: randDrawsN, randFailed: randFailedN, randReproducible: randReproducible,
            // v2.15.0: 时间源——与上面并列的两半。clockNowCalls>0 且 clockReproducible=false
            //   说明「本轮存档时间戳不可复核」（设计内默认态）；clockFailed>0 才是缺陷。
            clockNowCalls: clockNowCallsN, clockFailed: clockFailedN, clockReproducible: clockReproducible,
            // v2.16.0: 对外桥——「另两个插件看到的那个世界」是不是这一份，第一次有信号。
            //   bridgePublishes>0 = 外部集成在真跑；bridgeExternalReads>0 而 bridgeEnabled=false 是**失配**
            //   （对方拿到的永远是 null），bridgeFailures>0 才是缺陷。
            bridgePublishes: bridgePublishesN, bridgeFailures: bridgeFailuresN,
            bridgeExternalReads: bridgeExternalReadsN, bridgeEnabled: bridgeEnabledN,
            // v2.94.0（O7）：资源账本异常笔——orgAnomalies>0 是缺陷（库存与流水对不上），
            //   orgJournalDropped>0 是设计内行为但要说清「对账只核到带内」。
            orgAnomalies: orgAnomaliesN, orgDrift: orgDriftN, orgNegative: orgNegativeN,
            orgOverpay: orgOverpayN, orgJournalDropped: orgJournalDroppedN,
            // v2.154.0（RX7）：世界生态自洽审计——`cohErrors>0` 是缺陷（四本账前后对不上），
            //   `cohWarns>0` 是议题（可追溯、不扣分）；`cohFresh=false` 且 `cohEnabled=true`
            //   说明「开着但从没扫过」——它与「扫过且四类全过」是两种事实，不可合成一个 0。
            cohEnabled: cohEnabledN, cohErrors: cohErrorsN, cohWarns: cohWarnsN,
            cohTruncated: cohTruncatedN, cohFresh: cohFresh, cohSweptAt: cohSweptAt,
            cohByCode: Object.assign({}, cohByCode),
            // v2.17.0: 记忆桥消费面——lonshaAvailable=false 且 lonshaVerdict 为归因字符串时，
            //   说明「读不到」这件事本身是**可归因**的（未装/未就绪/契约不匹配各有其名），
            //   而不是一个无名的 null。lonshaDays 为真不一致时的天数。
            lonshaAvailable: lonshaAvailableN, lonshaVerdict: lonshaVerdictN, lonshaDays: lonshaDaysN,
            // [v2.18.0] 九本账面：对方给了几本 / 哪几本没给 / 对读面是不是环 / 三本账可比几处、差集多大、冲突几处。
            //   lonshaEchoPresent=true **不是缺陷**（对方在读我是设计如此），但必须可见——
            //   否则「对方眼里的我」会被当成「对方的世界」引用。
            lonshaLedgers: lonshaLedgersN, lonshaAbsentLedgers: lonshaAbsentLedgersN, lonshaEchoPresent: lonshaEchoPresentN,
            lonshaBridgesComparable: lonshaBridgesComparableN, lonshaBridgeDrift: lonshaBridgeDriftN,
            lonshaBridgeConflict: lonshaBridgeConflictN,
          rescueRecovered: rs ? rs.recovered : 0,
          integrityMismatches: is ? is.mismatches : 0, integrityOk: is ? is.lastOk !== false : true
        }
      };
    },
    /** v0.5.0: 并发冲突观测（detected=检出次数，quarantined=成功保全次数） */
    conflictStat() {
      const c = __conflictStat;
      return { detected: c.detected, quarantined: c.quarantined, lastAt: c.lastAt, lastChat: c.lastChat, lastLostBytes: c.lastLostBytes, lastKeptKey: c.lastKeptKey, writer: (function () { try { return writerId(); } catch (e) { return null; } })(), writeSeq: __writeSeq, seenRev: __seenRev };
    },
    /** v0.5.0: 跨实例外部写入观测（count>0 = 本会话期间他实例改过当前聊天） */
    externalWriteStat() {
      const x = __externalWrite;
      return { count: x.count, lastAt: x.lastAt, lastKey: x.lastKey, lastRev: x.lastRev, lastWriter: x.lastWriter, staleSince: x.staleSince, hookInstalled: __storageHookInstalled };
    },
    /** v0.5.0: 本实例内存态是否可能已落后他实例（供 UI 提示刷新） */
    staleSinceExternal() { return __externalWrite.count > 0; },
    /** v0.5.0: 最近一次 save 的冲突详情（null = 无冲突） */
    lastConflict() { return __lastConflict ? JSON.parse(JSON.stringify(__lastConflict)) : null; },
    /** v0.5.0: 冲突现场清单（只读）——含键/时间/体积/可解析性/摘要 */
    listConflicts(chatId) {
      const cid = chatId || getChatId();
      const out = [];
      try {
        const ls = mainWin.localStorage;
        const prefix = 'worldaxis_conflict_' + cid + '_';
        for (let i = 0; i < ls.length; i++) {
          const k = ls.key(i);
          if (!k || k.indexOf(prefix) !== 0) continue;
          let raw = '';
          try { raw = ls.getItem(k) || ''; } catch (eR) { noteStoreReadFail('conflict', k, eR); }
          let at = 0;
          const parts = k.split('_');
          at = parseInt(parts[parts.length - 2], 10) || 0;
          let parseable = false, head = '';
          try {
            const st = JSON.parse(raw);
            parseable = !!(st && typeof st === 'object');
            head = String((st && st.clock && st.clock.label) || '').slice(0, 60);
          } catch (e) { parseable = false; head = raw.slice(0, 60); }
          out.push({ key: k, chat: cid, at: at, bytes: byteLen(raw), parseable: parseable, head: head });
        }
      } catch (e) {}
      return out;
    },
    /** v0.5.0: 冲突现场丢弃（需显式指定键，防误用为通用删除器） */
    dropConflict(key) {
      try {
        if (typeof key !== 'string' || key.indexOf('worldaxis_conflict_') !== 0) return { ok: false, reason: '非冲突现场键，拒绝删除' };
        let cur = null, curErr = null;
        try { cur = mainWin.localStorage.getItem(key); } catch (e0) { curErr = e0; }
        if (curErr) {
          // v2.10.0: 读失败此前直接冒到外层 catch，被当成通用失败原因回显；且与「键不存在」
          //   不可分辨。归因后「读不出来」与「本来就没有」分开，前者不该被当成已丢弃。
          noteStoreReadFail('conflict', key, curErr);
          return { ok: false, reason: '读取冲突现场失败（无法确认其是否存在，本次未做任何删除）：' + ((curErr && curErr.message) || curErr) };
        }
        if (cur === null) return { ok: false, reason: '键不存在' };
        // v2.9.0: 受控删除 + 复核。此前删除若静默无效会返回 ok:true（界面报「已丢弃」而键仍在，
        //   用户以为处理完了、实际冲突现场永远不会消失）。
        const r = removeVerified(key);
        if (!r.ok) return { ok: false, reason: '删除失败：' + r.reason };
        return { ok: true, removed: r.removed };
      } catch (e) { noteStoreReadFail('conflict', key, e); return { ok: false, reason: String((e && e.message) || e) }; }
    },
    /** v0.5.0: 提取冲突现场全文（离机备份用） */
    exportConflict(key) {
      try {
        if (typeof key !== 'string' || key.indexOf('worldaxis_conflict_') !== 0) return { ok: false, reason: '非冲突现场键' };
        let raw = null, rawErr = null;
        try { raw = mainWin.localStorage.getItem(key); } catch (e0) { rawErr = e0; }
        if (rawErr) {
          // v2.10.0: 导出（离机备份）是用户处理冲突的最后手段——读失败必须与「键不存在」分开。
          noteStoreReadFail('conflict', key, rawErr);
          return { ok: false, reason: '读取冲突现场失败（导出未完成）：' + ((rawErr && rawErr.message) || rawErr) };
        }
        if (raw === null) return { ok: false, reason: '键不存在' };
        let st = null, parseable = false;
        try { st = JSON.parse(raw); parseable = true; } catch (e) {}
        return { ok: true, worldaxis: true, kind: 'conflict-site', key: key, exportedAt: new Date().toISOString(), bytes: byteLen(raw), parseable: parseable, raw: raw, state: st };
      } catch (e) { return { ok: false, reason: String((e && e.message) || e) }; }
    },
    /** v0.4.0: 巡视计量视图（面板/报告消费） */
    maintainStat() { const m = __maintainStat; const w = __faultWatch; return { scans: m.scans, lastAt: m.lastAt, lastScore: m.lastScore, lastLevel: m.lastLevel, autoApplies: m.autoApplies, lastAutoFreedKeys: m.lastAutoFreedKeys, lastAutoFreedBytes: m.lastAutoFreedBytes, patrol: { degraded: __maintainDegraded.total, lastSections: __maintainDegraded.sections.map(function (x) { return x.section; }) }, modules: { declared: (Array.isArray(WA.__loadOrder) ? WA.__loadOrder.length : 0), registered: Object.keys(WA.modules || {}).length, failed: (Array.isArray(WA.__loadFailed) ? WA.__loadFailed.length : 0) }, faultWatch: { total: w.total, recent: w.recent, recentCodes: w.recentCodes.slice(0, 5), logicErrors: w.logicErrors, logicWarns: w.logicWarns, logicNewErrors: w.logicNewErrors, scansWithFault: w.scansWithFault } }; },
    /**
     * v0.4.0: 完整性审计视图（只读）——writes 为写后校验次数，mismatches>0 说明本会话出现过静默写入失败
     */
    integrityStat() {
      const i = __integrityStat;
      return { writes: i.writes, verified: i.verified, mismatches: i.mismatches, retried: i.retried, recoveredByRetry: i.recoveredByRetry, lastAt: i.lastAt, lastReason: i.lastReason, lastOk: i.lastOk, lastFailAt: i.lastFailAt };
    },
    /**
     * v2.9.0: 删除侧完整性视图（只读）——integrityStat 的删除侧对偶。
     *   attempts 为受控删除调用次数；removed 为**真的删掉了**的次数；staged 为
     *   「removeItem 没抛错但键仍在」的静默无效次数（删除侧最危险形态）。
     */
    removeStat() {
      const r = __removeStat;
      // v2.124.0（P5）：新增 denied / lastDenied 两个**字段**（不新增导出成员）——
      //   没有它，「删不掉」与「不让删」在面板上仍是同一个数字。
      return { attempts: r.attempts, removed: r.removed, failed: r.failed, verified: r.verified, staged: r.staged,
        denied: r.denied, lastDenied: r.lastDenied, lastKey: r.lastKey, lastAt: r.lastAt, lastReason: r.lastReason };
    },
    /**
     * v2.9.0: 受控删除（对外）——清理类调用方应走这里而非裸 removeItem。
     * @param {string} key
     * @returns {{ok:boolean, removed:boolean, reason:string|null}}
     */
    removeVerified(key) { return removeVerified(key); },
    /**
     * v0.4.0: 单聊天状态体检（只读）——解析可用性 + 结构完整度 + 体积。
     * deep:true 时额外按默认结构比对缺失字段（不修改任何数据）。
     */
    verifyState(chatId, opts) {
      const o = opts || {};
      const cid = chatId || getChatId();
      const key = 'worldaxis_state_' + cid;
      let raw = null;
      // v2.11.0: 返回的 reason 已诚实区分 read-failed / missing，但没用计量出口——
      //   「存储巡检报告『所有聊天存档可解析』」这句话的可信度取决于读没读到，必须可见。
      try { raw = mainWin.localStorage.getItem(key); }
      catch (e) { noteStoreReadFail('verifyState', key, e); return { chat: cid, exists: false, ok: false, reason: 'read-failed' }; }
      if (raw === null) return { chat: cid, exists: false, ok: false, reason: 'missing' };
      let parsed = null;
      try { parsed = JSON.parse(raw); }
      catch (e) { return { chat: cid, exists: true, ok: false, parseable: false, bytes: byteLen(raw), reason: 'unparseable' }; }
      const out = { chat: cid, exists: true, ok: true, parseable: true, bytes: byteLen(raw), schemaVersion: parsed && parsed.schemaVersion };
      if (o.deep) {
        const fresh = defaultWorldState();
        const probe = JSON.parse(JSON.stringify(parsed));
        const r = ensureShape(probe, fresh);
        out.missingFields = r.filled;
        out.typeConflicts = r.conflicts;
        out.shapeOk = r.filled === 0;
      }
      return out;
    },
    /**
     * v0.4.0: 全库状态巡检（只读）——枚举所有聊天的 state 键，逐一验证解析与结构。
     * 这是「治理层能自证健康」的关键：单个聊天载入成功不代表整个键空间无腐坏。
     */
    verifyAll(opts) {
      const o = opts || {};
      const keys = listWorldAxisKeys();
      const chats = [];
      const problems = [];
      keys.forEach(function (k) {
        const c = classifyKey(k);
        if (c.family !== 'state') return;
        const r = this.verifyState(c.chat, { deep: o.deep === true });
        chats.push(r);
        if (!r.ok) problems.push({ chat: c.chat, reason: r.reason, bytes: r.bytes || 0 });
        else if (o.deep === true && r.shapeOk === false) problems.push({ chat: c.chat, reason: 'missing-fields', missingFields: r.missingFields, typeConflicts: r.typeConflicts });
      }, this);
      let bytes = 0;
      chats.forEach(function (r) { bytes += r.bytes || 0; });
      return {
        total: chats.length, healthy: chats.filter(function (r) { return r.ok; }).length,
        problems: problems, bytes: bytes, deep: o.deep === true,
        currentChat: getChatId(),
        currentOk: (function (self) { const r = self.verifyState(); return r; })(this)
      };
    },
    /** v0.3.0: 配额救援观测（tool-diag/面板消费）——attempts>0 表示本会话曾撞配额墙 */
    rescueStat() { const r = __rescueStat; return { attempts: r.attempts, recovered: r.recovered, failed: r.failed, lastRemoved: r.lastRemoved, lastFreedBytes: r.lastFreedBytes, lastAt: r.lastAt, lastOk: r.lastOk, lastFailAt: r.lastFailAt }; },
    /** v0.3.0: 隔离现场处置审计视图 */
    quarantineAudit() { const q = __quarantineStat; return { restores: q.restores, drops: q.drops, lastRestoreAt: q.lastRestoreAt, lastDropAt: q.lastDropAt, lastKey: q.lastKey }; },
    /** v0.1.22: 保存观测只读视图（tool-diag 消费）。bytes = 上次成功落盘的 UTF-8 体积 */
    saveStat() { return { at: __saveStat.at, ok: __saveStat.ok, bytes: __saveStat.bytes, reason: __saveStat.reason, failCount: __saveStat.failCount,
      // v2.229.0（拓展 N11）：四态读数（saved / partial / unconfirmed / failed；未保存过 = unknown）。
      //   ok 只答「这次调用返回了真还是假」，face 答「这次落盘到了哪一步」—— 两条不同的
      //   判据，合成一条会让「丢了东西才落盘」重新变成看不见（本仓反复治的两态不可分）。
      face: __saveStat.face, faceNote: SAVE_FACE_NOTE[__saveStat.face] || SAVE_FACE_NOTE.unknown,
      faces: SAVE_FACES.slice() }; },
    /** v2.211.0(优化 Q1):启动完整性的只读视图(供诊断 / 面板 / 专锁消费)。
     *   为什么单独开一个口而不复用 loadStat:`loadStat` 答的是「这一次 load 怎么了」,
     *   本口答的是「**当下这台机器是不是装全了**」 —— 两条不同的判据,合成一条会互相顶掉。
     *   零副作用:不写 store、不落盘、不改装载面状态(取证不得改变被取证对象)。 */
    integrity() {
      const g = loadGap();
      const f = loaderFailureRels();
      return { ok: g.missing.length === 0, applicable: g.applicable, known: g.known,
        armed: g.applicable && g.missing.length > 0,
        missing: g.missing.slice(), critical: LOAD_CRITICAL.slice(),
        failedModules: (f.rels || []).slice(),
        reason: g.missing.length ? 'load-integrity' : '' };
    },
    /** v2.211.0(优化 Q1):闸门本体转出 —— 供入口 / 诊断在**不重复实现**判定的前提下问「现在能不能写」。
     *   返回 `null` = 放行;非 null = 拒收体。调用方不得拿它当写前检查的**唯一**依据:
     *   真正拦住写的是 transact / save 里那两处,本口只回答「若此刻写会怎样」。
     *   【为什么不另开一个 loadGateStat】本版首轮曾写过一个 `loadGateStat()`(只报
     *   applicable/known/armed/missing/critical),被**死子面冻结门禁当场报红**:产品与测试
     *   均零引用 ⇒ 它是一条静默增长的过度导出。它的字段是 `integrity()` 的**子集**
     *   (后者另有 ok / failedModules / reason),两口径必然慢慢漂开 —— 本仓对此的裁决一贯是
     *   「一件事只留一个读口」,故删掉它而不是给它接一个凑数的消费方。
     *   信息量差在哪:`loadGateStat` 只答「要不要挡」;`integrity()` 另答「为什么挡」
     *   (`failedModules` 是真源投影、`reason` 是拒收码本身)—— 诊断/面板要的正是后半句。 */
    writeGate() { return gateLoadIntegrity(); },
    /** v0.1.38: 加载观测只读视图（tool-diag 消费）——errors>0 意味着发生过状态键损坏 */
    /** v2.30.0: 镜像回落视图（本次世界从哪来 / 是否分支继承 / 写回是否成功） */
    mirrorStat() {
      return { hits: __loadStat.mirrorHits, misses: __loadStat.mirrorMisses, errors: __loadStat.mirrorErrors,
        last: __lastMirror ? JSON.parse(JSON.stringify(__lastMirror)) : null,
        branchParent: branchParentId() };
    },
    /**
     * v2.30.0: 手动补救入口（对齐 ref_app branch-rescue-tool 的产品意图：用户主动把镜像里的世界装回来）。
     * 与自动回落的分工：自动回落**只在本地键为空时**动手（绝不覆盖活世界）；本入口**无视本地键存在与否**
     * 作出裁决，故必须由用户显式调用。返回体如实区分「没有镜像」「读不出来」「解析不了」「写不回」。
     * @param {string} [chatId]
     * @returns {{ok:boolean, reason?:string, bytes?:number, fromChatId?:string|null, inherited?:boolean}}
     */
    rescueFromMirror(chatId) {
      const cid = chatId || getChatId();
      const m = readChatMirror();
      if (m.err) return { ok: false, reason: '镜像读取失败（无法判定有没有）：' + String((m.err && m.err.message) || m.err) };
      if (m.absent) return { ok: false, reason: '聊天镜像里没有可恢复的存档' };
      let st = null;
      try { st = JSON.parse(m.raw); }
      catch (pe) {
        const qk = quarantineMirror(cid, m.raw);
        return { ok: false, reason: '镜像内容解析失败（原文已隔离到 ' + (qk || '（隔离失败）') + '）：' + String((pe && pe.message) || pe) };
      }
      const w = writeVerified(storageKey(cid), m.raw);
      if (!w || !w.ok) return { ok: false, reason: '写回失败：' + ((w && w.reason) || 'unknown') };
      const live = m.live || {};
      const from = live.chatId || null;
      __lastMirror = { at: clockWall(), chatId: cid, fromChatId: from, inherited: !!(from && from !== cid),
        branchParent: branchParentId(), rev: (typeof live.rev === 'number') ? live.rev : null,
        bytes: byteLen(m.raw), writtenBack: true, writeReason: null, manual: true };
      __loadStat.lastMirror = __lastMirror;
      memCache = st;
      return { ok: true, bytes: byteLen(m.raw), fromChatId: from, inherited: !!(from && from !== cid) };
    },
    loadStat() { return { loads: __loadStat.loads, hits: __loadStat.hits, misses: __loadStat.misses, errors: __loadStat.errors, healed: __loadStat.healed || 0, shapeConflicts: __loadStat.shapeConflicts || 0, migrateRefused: __loadStat.migrateRefused || 0, lastRefused: __loadStat.lastRefused ? { from: __loadStat.lastRefused.from, current: __loadStat.lastRefused.current, at: __loadStat.lastRefused.at } : null, lastFix: { filled: (__loadStat.lastFix && __loadStat.lastFix.filled) || 0, conflicts: (__loadStat.lastFix && __loadStat.lastFix.conflicts) || 0, at: (__loadStat.lastFix && __loadStat.lastFix.at) || 0,
        // v2.524.0（OPV27-8）：投影里必须带上缺键清单——否则 lastFix 存了、读口却只回三个数，
        //   「缺了哪几个键」又在出口处被抹掉一次（这正是本项要修的那种「存了但看不见」）。
        missing: (__loadStat.lastFix && __loadStat.lastFix.missing) || [],
        missingTotal: (__loadStat.lastFix && __loadStat.lastFix.missingTotal) || 0 }, migrated: __migrateReport ? { from: __migrateReport.from, to: __migrateReport.to, steps: __migrateReport.steps, failed: (__migrateReport.failed || []).length, refused: __migrateReport.refused || null, current: __migrateReport.current || null, at: __migrateReport.at } : null,
      // v2.553.0：载入体检结论（**治疗前**那份）。投影是**拷贝**不是引用：
      //   诊断面板拿到的东西不许能把账本改掉（本仓对取证面的一贯要求）。
      //   null 的含义是「本次载入不是从盘上读出来的」（新聊天），**不是**「体检通过」。
      lastAudit: __loadStat.lastAudit ? {
        at: __loadStat.lastAudit.at, ok: __loadStat.lastAudit.ok,
        problemCount: __loadStat.lastAudit.problemCount,
        codes: Object.assign({}, __loadStat.lastAudit.codes || {}),
        problems: (__loadStat.lastAudit.problems || []).map(function (p) { return { path: p.path, code: p.code, expected: p.expected, actual: p.actual }; }),
        truncated: __loadStat.lastAudit.truncated === true,
        codesCapped: __loadStat.lastAudit.codesCapped === true,
        version: __loadStat.lastAudit.version, bytes: __loadStat.lastAudit.bytes,
        source: __loadStat.lastAudit.source, error: __loadStat.lastAudit.error
      } : null,
      // v2.30.0: 镜像回落三计数同域可见——「本地 miss 但镜像救回」此前在诊断上全无痕迹
      mirrorHits: __loadStat.mirrorHits, mirrorMisses: __loadStat.mirrorMisses, mirrorErrors: __loadStat.mirrorErrors,
      // v2.108.0 (plan-1 #18): repair metrics visible in the same domain (zero new exports --
      //   consumers keep reading the same loadStat()).
      repairs: __loadStat.repairs || 0,
      lastRepair: __loadStat.lastRepair || null,
      lastError: __loadStat.lastError, lastAt: __loadStat.lastAt }; },
    /** v0.1.22: 体积画像——各顶层分区序列化字节数 Top N（长团膨胀排查入口） */
    sizeProfile(topN) {
      const rows = [];
      try {
        Object.keys(memCache || {}).forEach(function (k) {
          if (k === 'meta') return;
          let b = 0;
          try { b = byteLen(JSON.stringify(memCache[k])); } catch (e) { b = -1; }
          rows.push({ path: k, bytes: b });
        });
        rows.sort(function (a, b) { return b.bytes - a.bytes; });
      } catch (e) { return { error: String(e && e.message || e) }; }
      const n = topN && topN > 0 ? topN : 8;
      return { total: __saveStat.bytes, top: rows.slice(0, n) };
    },

    /**
     * v0.1.43: 无界增长审计——递归扫描 state 中所有数组路径，与「已核实有界」白名单比对。
     * v0.1.44: 白名单从纯文本升级为可运行时验证的 cap——登记每条容器的源码硬上限，
     *        长度超出 cap 即报「漂移」（裁剪代码被删 / 存在绕过写入 / 登记值有误），
     *        使守卫本身不再静默失效。cap:0 表示当前无写入方，一旦增长即需登记真实上限。
     * 只读：不写 store、不落盘。
     */
    sizeAudit(opts) {
      const o = opts || {};
      // v2.78.0: 选项面同样不得放过 NaN——修前 sizeAudit({minBytes:NaN}) 会把 suspects 滤成空集，
      //   于是「体检通过」与「体检没跑」在读数上不可分（两者都返回空 unbounded/suspects）。
      const minBytes = (typeof o.minBytes === 'number' && isFinite(o.minBytes)) ? o.minBytes : 256;
      const maxDepth = (typeof o.maxDepth === 'number' && isFinite(o.maxDepth)) ? o.maxDepth : 3;
      const maxNodes = (typeof o.maxNodes === 'number' && isFinite(o.maxNodes) && o.maxNodes > 0) ? o.maxNodes : 800;
      // path -> { cap: 裁剪后长度硬上限, site: 裁剪点出处 }
      const BOUNDED = __BOUNDED_CAPS;
      const arrays = [];
      let visited = 0;
      // v0.1.46: 游标化 DFS——预算耗尽时把待访路径写入 cursor，resumeCursor 可从断点续扫
      let truncated = false;
      const pending = [];   // 待访问路径栈（DFS 后进先出）
      function schedule(node, pathStr, depth) {
        if (depth > maxDepth) return;
        if (Array.isArray(node)) {
          let b = 0;
          try { b = byteLen(JSON.stringify(node)); } catch (e) { b = -1; }
          const meta = capsFor(pathStr);
          arrays.push({ path: pathStr, len: node.length, bytes: b, bounded: !!meta, cap: meta ? meta.cap : null, site: meta ? meta.site : null });
          if (depth < maxDepth) { for (let ix = Math.min(2, node.length - 1); ix >= 0; ix--) pending.push(pathStr + '[' + ix + ']'); }
          return;
        }
        if (node && typeof node === 'object') {
          // v1.0.0: 对象型容器可见性——登记为 kind:'object' 的对象参与容量盘点
          // （修复审计盲区：此前 schedule 只收集数组，people 等对象型容器膨胀对 sizeAudit 完全不可见）
          const metaO = capsFor(pathStr);
          if (metaO && metaO.kind === 'object' && pathStr.indexOf('[') < 0) {
            let b = 0;
            try { b = byteLen(JSON.stringify(node)); } catch (e) { b = -1; }
            arrays.push({ path: pathStr, len: Object.keys(node).length, bytes: b, bounded: true, cap: metaO.cap, site: metaO.site, kind: 'object' });
          }
          if (depth >= maxDepth) return;
          const ks = Object.keys(node);
          for (let i = ks.length - 1; i >= 0; i--) pending.push(pathStr ? pathStr + '.' + ks[i] : ks[i]);
        }
      }
      function resolvePath(root, pathStr) {
        if (!pathStr) return root;
        const segs = pathStr.replace(/\[(\d+)\]/g, '.$1').split('.');
        let cur = root;
        for (let i = 0; i < segs.length; i++) {
          if (cur === null || cur === undefined) return undefined;
          const k = segs[i];
          cur = /^\d+$/.test(k) && Array.isArray(cur) ? cur[Number(k)] : cur[k];
        }
        return cur;
      }
      // 初始化：resumeCursor 优先，其次 startCursor（供外部分片），否则从根开始
      const startPaths = (o.resumeCursor && Array.isArray(o.resumeCursor) && o.resumeCursor.length) ? o.resumeCursor.slice()
        : (o.startCursor && Array.isArray(o.startCursor) && o.startCursor.length) ? o.startCursor.slice() : [''];
      for (let pi = startPaths.length - 1; pi >= 0; pi--) pending.push(startPaths[pi]);
      try {
        while (pending.length) {
          if (visited >= maxNodes) { truncated = true; break; }
          const pth = pending.pop();
          const node = resolvePath(memCache || {}, pth);
          visited++;
          // schedule 会把子路径压栈；深度超限时内部直接忽略
          const depth = pth ? (pth.replace(/\[(\d+)\]/g, '.$1').split('.').length) : 0;
          schedule(node, pth, depth);
        }
      } catch (e) { return { error: String(e && e.message || e) }; }
      // 截断时剩余 pending 即断点游标（供下次续扫）
      const cursor = truncated ? pending.slice() : null;
      const concl = deriveAuditRows(arrays, minBytes, o.bloatBytes);
      return {
        total: auditTotal(),
        persisted: (WA.store.saveStat ? WA.store.saveStat().bytes : 0) || 0,
        scanned: arrays.length,
        scannedNodes: visited,
        nodeBudget: maxNodes,
        depthCap: maxDepth,
        truncated: truncated,
        cursor: cursor,                // v0.1.46: 断点游标，resumeCursor 续扫
        trackedBounded: Object.keys(BOUNDED).length,
        arrays: arrays.slice().sort(function (a, b) { return (b.bytes - a.bytes) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0); }).slice(0, (o.topN && o.topN > 0) ? o.topN : 12),
        unbounded: concl.unbounded,
        suspects: concl.suspects,
        drifted: concl.drifted,
        bloat: concl.bloat
      };
    },
    /**
     * v0.1.47: 分片扫描编排——自动用 cursor 接力 sizeAudit 直到扫完，调用方不必手写循环。
     * 收敛保证：每趟至少弹出一个待访路径（visited 递增、pending 严格递减），故必然收敛；
     *          另设 chunks 上限与「无进展」检测作双保险，异常时如实报告而非静默返回部分结果。
     * complete=false 表示未扫完（触顶或卡住），此时 unbounded/suspects 不可当作全量结论。
     */
    exportAuditReport(opts) {
      const audit = this.sizeAuditFull(opts);
      if (audit.error) return 'Error generating size audit report: ' + audit.error;
      const lines = [];
      lines.push('# WorldAxis 内存/持久化审计报告 (sizeAudit)');
      lines.push('生成时间: ' + new Date().toLocaleString());
      lines.push('总内存/状态体积: ' + (audit.total ? audit.total.bytes + ' Bytes' : '未知'));
      lines.push('扫描完整度: ' + (audit.complete ? '完全扫描 (' + audit.chunks + ' 分片 / ' + audit.visitedNodes + ' 节点)' : '部分扫描 (分片触顶/截断)'));
      lines.push('');
      lines.push('## 状态统计概览');
      lines.push('- 有界注册容器: ' + audit.registeredCount + ' 个');
      lines.push('- 异常超限 (drifted): ' + audit.drifted.length + ' 个');
      lines.push('- 未规整无界风险 (suspects): ' + audit.suspects.length + ' 个');
      lines.push('');
      if (audit.drifted.length > 0) {
        lines.push('## ⚠️ 异常超限容器 (Drifted)');
        audit.drifted.forEach(function (r) {
          lines.push('- **' + r.path + '**: 实际 ' + r.len + ' 项 / 上限 ' + r.cap + ' 项 (' + r.bytes + ' Bytes) | 出处: ' + r.site);
        });
        lines.push('');
      }
      if (audit.suspects.length > 0) {
        lines.push('## ⚠️ 未规整风险容器 (Suspects)');
        audit.suspects.forEach(function (r) {
          lines.push('- **' + r.path + '**: ' + r.len + ' 项 (' + r.bytes + ' Bytes)');
        });
        lines.push('');
      }
      lines.push('## 📦 存储键空间（localStorage）');
      try {
        const ss = this.storageStat();
        lines.push('- worldaxis_* 键总数: ' + ss.totalKeys + '（' + ss.totalBytes + ' Bytes）');
        lines.push('- state(存档): ' + ss.families.state + ' 键 / ' + ss.perFamilyBytes.state + 'B · 派生槽(同步修订号): ' + ss.families.stateDerived + ' 键 · recovery(恢复点): ' + ss.families.recovery + ' / ' + ss.perFamilyBytes.recovery + 'B');
        lines.push('- diagnostic(诊断): ' + ss.families.diagnostic + ' 键 / ' + ss.perFamilyBytes.diagnostic + 'B · corrupt(隔离): ' + ss.families.corrupt + ' / ' + ss.perFamilyBytes.corrupt + 'B');
        lines.push('- settings(设置): ' + ss.families.settings + ' 键 · wb(世界书): ' + ss.families.wb + ' 键' + (ss.currentChatQuarantines > 0 ? ' · 当前聊天隔离副本: ' + ss.currentChatQuarantines + ' 个（受保护，需人工处置）' : ''));
        lines.push('- recover(自愈痕迹): ' + (ss.families.recover || 0) + ' 键（后备存档/自愈标记，v2.108.0）');
        lines.push('- 跨聊天过期诊断键候选: ' + (ss.staleDiagCandidates || []).length + ' 个（store.sweepStaleKeys() 可清理）');
      } catch (e) { lines.push('- storageStat 不可用: ' + String(e && e.message)); }
      lines.push('');
      lines.push('## 📊 Top 容器内存占用排行');
      (audit.arrays || []).slice(0, 15).forEach(function (r, i) {
        lines.push((i + 1) + '. `' + r.path + '`: ' + r.len + ' 项 (' + r.bytes + 'B)' + (r.bounded ? ' [有界 cap=' + r.cap + ']' : ' [无界]'));
      });
      return lines.join('\n');
    },
    sizeAuditFull(opts) {
      const o = opts || {};
      const chunkNodes = (typeof o.chunkNodes === 'number' && isFinite(o.chunkNodes) && o.chunkNodes > 0) ? o.chunkNodes : 800;
      const maxChunks = (typeof o.maxChunks === 'number' && isFinite(o.maxChunks) && o.maxChunks > 0) ? o.maxChunks : 64;
      const minBytes = (typeof o.minBytes === 'number' && isFinite(o.minBytes)) ? o.minBytes : 256;
      const merged = {};   // path -> row（同路径取较大体积，保守上报）
      let cursor = null, chunks = 0, visitedSum = 0, truncated = false, stalled = false;
      let depthCap = null;
      for (;;) {
        const pass = WA.store.sizeAudit({
          minBytes: minBytes, maxNodes: chunkNodes,
          maxDepth: (typeof o.maxDepth === 'number' && isFinite(o.maxDepth)) ? o.maxDepth : 3,
          topN: 1000000, resumeCursor: cursor
        });
        if (pass && pass.error) return { error: pass.error };
        chunks++;
        if (depthCap === null) depthCap = pass.depthCap;
        (pass.arrays || []).forEach(function (r) {
          const prev = merged[r.path];
          if (!prev || r.bytes >= prev.bytes) merged[r.path] = r;
        });
        visitedSum += pass.scannedNodes;
        truncated = !!pass.truncated;
        cursor = pass.cursor;
        if (!cursor || !cursor.length) { cursor = null; break; }      // 扫完
        if (pass.scannedNodes === 0) { stalled = true; break; }        // 无进展（防御）
        if (chunks >= maxChunks) { stalled = true; break; }            // 片数触顶
      }
      const rows = Object.keys(merged).map(function (k) { return merged[k]; });
      const concl = deriveAuditRows(rows, minBytes, o.bloatBytes);   // v0.1.48: 与 sizeAudit 同一派生实现
      const complete = !truncated && !stalled;
      return {
        complete: complete,
        chunks: chunks,
        visitedNodes: visitedSum,
        chunkNodes: chunkNodes,
        maxChunks: maxChunks,
        depthCap: depthCap,
        stalled: stalled,
        total: auditTotal(),       // v0.1.48: 改读当前内存态（此前用 saveStat.bytes，写合并下滞后）
        persisted: (WA.store.saveStat ? WA.store.saveStat().bytes : 0) || 0,
        scanned: rows.length,
        trackedBounded: Object.keys(__BOUNDED_CAPS).length,
        arrays: rows.slice().sort(function (a, b) { return (b.bytes - a.bytes) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0); }).slice(0, (o.topN && o.topN > 0) ? o.topN : 12),
        unbounded: concl.unbounded,
        suspects: concl.suspects,
        drifted: concl.drifted,
        bloat: concl.bloat
      };
    },
    // Synchronous owner calls share the active transaction draft; readers get a clone.
    withOwnerState(key, operation, opts) {
      const ownerKeys = ["commodityCirculation","somaticTrauma","psycheDissociation","mobStampede","geophysicalReshaping","artificeDegradation","shadowCouncil","dynasticLineage","worldSingularity"];
      if (!ownerKeys.includes(key) || typeof operation !== 'function') return { ok: false, refusal: 'invalid-owner-operation' };
      const copy = function (value) { return value === undefined ? undefined : JSON.parse(JSON.stringify(value)); };
      const current = __tx.length ? __tx[__tx.length - 1] : memCache;
      if (opts && opts.readOnly) return copy(operation(copy((current || defaultWorldState())[key])));
      let output, refusal = null;
      const tx = this.transact(function (draft) {
        if (!draft[key]) draft[key] = defaultWorldState()[key];
        output = operation(draft[key]);
        if (output && typeof output.then === 'function') { refusal = 'async-owner-operation'; return false; }
        if (output === false || (output && output.ok === false)) return false;
        const inspect = function (node, parts, meta, path) {
          if (node == null) return;
          if (!parts.length) {
            if (typeof node !== 'object' || Array.isArray(node) !== (meta.kind !== 'object')) { refusal = 'owner-state-shape'; return; }
            if (Object.keys(node).length > meta.cap) refusal = 'owner-capacity-exceeded:' + path;
            return;
          }
          const part = parts[0], rest = parts.slice(1);
          if (part === '*') Object.keys(node).forEach(function (k) { inspect(node[k], rest, meta, path); });
          else inspect(node[part], rest, meta, path);
        };
        Object.keys(__BOUNDED_CAPS).filter(function (path) { return path.startsWith(key + '.'); }).forEach(function (path) {
          inspect(draft[key], path.split('.').slice(1), __BOUNDED_CAPS[path], path);
        });
        return refusal ? false : undefined;
      });
      if (!tx.ok) return output && output.ok === false ? copy(output) : { ok: false, refusal: refusal || tx.reason || 'owner-transaction-aborted', persisted: false };
      const result = copy(output);
      if (result && typeof result === 'object') return Object.assign(result, { persisted: tx.persisted, deferred: !!tx.deferred });
      return result;
    },
    get() { return memCache; },

    // 事务式更新：传入修改函数，成功才持久化（失败不留半份状态）
    transact(mutator, opts) {
      // v0.1.30: 事务计量——每轮生成触发多少次 transact、耗时多少（排查链式落盘）
      const t0 = clockWall();
      // v0.1.33: 嵌套事务——内层 mutator 直接在最外层 draft 上修改，提交延迟到最外层统一 save。
      // 修复：外层 save(draft) 用外层开始时的旧快照整体覆盖内层已提交改动
      // （backstage.applyResult → horizon.acceptResult/digest.generate 链路的静默丢失）
      if (__tx.length) {
        const outer = __tx[__tx.length - 1];
        // v2.185.0（计划 O2 · 跨模块原子提交）：**内层事务有保存点——被拒/抛错的内层原地撤回**。
        //   现场（本版立项探针 wa_probe_o2e.js 实证）：`freight.dispatch` 先扣源库存、再发现
        //   容量满而返回 false。它**单独跑**没事（顶层 draft 被 pop，世界一格不动）；一旦
        //   **嵌在**别人的 mutator 里跑，这条路径把它的修改留在**外层 draft** 上——外层若提交
        //   就是「源库存扣了、单据没建」。这正是 TP4「不可同草稿执行的公开写口不得嵌套调用」
        //   那条禁令背后真正的后果，也正是 O2 验收第一条「链中第二步抛错时世界不半写」。
        //   治法不是要求每个写口自己小心，而是让**嵌套这件事在框架层安全**：
        //     事务开始时留一份「进来时的 outer」当保存点；内层返回 false / 抛错 ⇒ 原地把 outer
        //     恢复成保存点（**同一个对象引用**，键差集 + 赋值，不动 `__tx` 栈）⇒ 内层写下的
        //     东西一格不留，而**外层自己此前的改动静默保留**（回滚到「内层开始前」，而不是
        //     「外层开始前」——后者会把外层自己的写入一起抹掉，那是另一个 bug）。
        //   为什么保存点用 `cloneDraft`（JSON 往返）而不是 structuredClone：保存点是候选快照，
        //     与提交时的 cloneDraft 同口径；JSON 顺带把不可序列化值归一到「与落盘一致」的形态。
        //   读数如实：`rolledBack:true` 明说「内层写过、已被撤回」；恢复失败时 `rolledBack:false`
        //     且带 `mutated:true` + `hint`（不假装成功）——诊断与面板据此能分辨两种形态。
        //   边界：不回滚内层**已发生的外部副作用**（那类走 `WA.commit.defer/flush`）；也不默认
        //     撤销已确立的世界事实（O2 边界，撤销仍走 core/undo.js 的协议）。
        // v2.185.0（O2）：保存点。`cloneDraft` 与提交时同口径；恢复是**原地**的
        //   （同一个 `outer` 引用），故 `__tx` 栈不被动过，外层后续写入照常落到同一对象上。
        const __sp = (function () { try { return cloneDraft(outer); } catch (e) {
          //   保存点建不出来**不是小事**：此刻若继续，内层被拒后就没有东西可恢复。
          //   故显式记一笔（下面是「取不到就退回当前状态、并把 rolledBack 如实报成 false」的路径）。
          WA.log('error', 'store.transact嵌套保存点创建失败（内层被拒时将无法撤回）', e);
          return null;
        } })();
        const __restoreOuter = function () {
          if (__sp === null || __sp === undefined) return false;   // 无保存点 ⇒ 不假称恢复成功
          try {
            for (const k of Object.keys(outer)) { if (!(k in __sp)) delete outer[k]; }
            for (const k of Object.keys(__sp)) { outer[k] = __sp[k]; }
            return true;
          } catch (e) {
            WA.log('error', 'store.transact嵌套保存点恢复失败（外层候选可能仍含内层部分写入）', e);
            return false;
          }
        };
        let result;
        try { result = mutator(outer); }
        catch (e) {
          const rolled = __restoreOuter();
          if (rolled) __txStat.nestedRolled++;
          recTx(clockWall() - t0, 'nested-error');
          // v2.185.0（O2）：诊断字段用 `why` 承载归因。**不用 `reason`** —— tests/reject-code-gate.js
          //   的扫描面是产品源码里的**内联字面量** `reason: 'x'`（正则不看接收者），诊断小结里的
          //   `reason: 'threw'` 会被当成一个新增拒收码而进「未分类」名单（实测：三集恒等式差 1）。
          //   同一个词在这里是两种东西：拒收码是「给调用方的业务归因」，这里是「给诊断的失败形态」。
          __txStat.lastNested = { at: clockWall(), why: 'threw', rolledBack: rolled, inner: __tx.length, seq: __txStat.count };
          WA.log('error', 'store.transact嵌套修改异常（内层写入已撤回，外层继续）', e);
          const re = { ok: false, error: e, deferred: true, nested: true, rolledBack: rolled, innerDepth: __tx.length };
          if (!rolled) { re.mutated = true; re.hint = '保存点恢复失败：外层候选可能仍含内层部分写入，跨模块链请改走 WA.commit.begin/commit'; }
          return re;
        }
        if (result === false) {
          // v2.194.0（U2）：`lastNested` 除 `at`（墙钟，测试常冻结 ⇒ 会给出相等读数）外再记 `seq`
          //   （= 本笔嵌套事务在 `__txStat.count` 上的序号）。消费方判「这个读数是不是我这一笔的」
          //   只能靠**单调序号** —— 比墙钟可靠，也不受无关事务推进 count 的干扰。
          const rolled = __restoreOuter();
          if (rolled) __txStat.nestedRolled++;
          recTx(clockWall() - t0, 'nested-aborted');
          __txStat.lastNested = { at: clockWall(), why: 'aborted', rolledBack: rolled, inner: __tx.length, seq: __txStat.count };
          const rb = { ok: false, aborted: true, deferred: true, nested: true, rolledBack: rolled, innerDepth: __tx.length };
          if (!rolled) { rb.mutated = true; rb.hint = '保存点恢复失败：外层候选可能仍含内层部分写入，跨模块链请改走 WA.commit.begin/commit'; }
          return rb;
        }
        // v0.1.34: 嵌套事务纳入计量（deferred=随外层提交的内层数）
        recTx(clockWall() - t0, 'ok-deferred');
        return { ok: true, deferred: true, state: outer, result };
      }
      // v2.113.0（计划一 A1）：**授权在变更之前**。此前唯一的闸门在 `save()` 里 ——
      //   批内 transact 已经把候选推进内存、闸门的拒绝只体现为「批退出那一次 save 返回 false」，
      //   而那个返回值此前被忽略、脏标记也早已清掉。改动后：被拒的候选**根本不产生**。
      // v2.211.0(优化 Q1):启动完整性闸门 —— 关键模块缺席时**不产生候选**。
      //   为什么排在权限闸门之前:权限回答「你有没有资格写」,
      //   而完整性回答「写下去还成不成立」:transact 回调里那些记账的人(clock)、
      //   把门的人(permissions)、能退回去的路(commit)—— 少一个,这个世界朝哪边变都不算数。
      const loadDeny1 = gateLoadIntegrity();
      if (loadDeny1) {
        recTx(clockWall() - t0, 'aborted');
        return { ok: false, denied: true, applied: false, persisted: false,
          reason: 'load-integrity', rejected: 'load-integrity',
          missing: loadDeny1.missing, note: loadDeny1.note, state: memCache };
      }

      const preDeny = gateBeforeChange();
      if (preDeny) {
        recTx(clockWall() - t0, 'aborted');
        return { ok: false, denied: true, applied: false, persisted: false,
          reason: 'permission-denied', required: preDeny.required || 'write',
          rejected: preDeny.reason || 'permission-denied', state: memCache };
      }
      const draft = cloneDraft(memCache);
      __tx.push(draft);
      let result, ret;
      try { result = mutator(draft); }
      catch (e) { __tx.pop(); recTx(clockWall() - t0, 'error'); WA.log('error', 'store.transact修改异常，未提交', e); return { ok: false, error: e }; }
      if (result === false) { __tx.pop(); recTx(clockWall() - t0, 'aborted'); return { ok: false, aborted: true }; }
      // v2.113.0（计划一 A1）：**提交前复检授权**。mutator 可以是异步的（本仓多处 `await`
      //   在 mutator 内），两次检查之间可能发生「退出会话」或「身份切换」。授权应当按
      //   **提交时**的权限态判定，而不是变更开始时的快照（否则「批中权限改变」这一段是漏洞）。
      const commitDeny = gateBeforeChange({ atCommit: true });
      if (commitDeny) {
        __tx.pop(); recTx(clockWall() - t0, 'aborted');
        return { ok: false, denied: true, applied: false, persisted: false,
          reason: 'permission-denied', required: commitDeny.required || 'write',
          rejected: commitDeny.reason || 'permission-denied', state: memCache };
      }
      // v2.113.0（计划一 A1）：提交前的**脏栈防御**——到达此处 `__tx` 只应含本事务自己的 draft。
      //   若不然（未来某处忘了 pop，或 mutator 内直接调了内部提交），继续走下去会把一个
      //   「不知道还有谁在改」的候选写成权威内存。宁可本次不提交（不改世界），也不静默污染。
      if (__tx.length !== 1 || __tx[0] !== draft) { __tx.pop(); recTx(clockWall() - t0, 'aborted'); return { ok: false, aborted: true, conflict: true, state: memCache }; }
      // v0.1.31: 批作用域内只推进内存，落盘延迟到批退出（写合并）
      if (__batch.depth > 0 && __batch.orphaned) {
        // v0.1.35: 跨纪元僵尸批——不执行 mutator（防旧轮逻辑改写新聊天状态）
        __tx.pop();
        recTx(clockWall() - t0, 'aborted');
        return { ok: false, aborted: true, stale: true };
      }
      if (__batch.depth > 0) {
        memCache = draft; __batch.dirty = true;
        recTx(clockWall() - t0, 'ok-batched');
        // v2.113.0（A1）：`applied:true` 与 `ok` 一并给出——调用方从此不必把
        //   「事务体执行成功」读成「世界已提交」（计划一 A1 点名的那条口径）。
        ret = { ok: true, persisted: null, batched: true, applied: true, state: draft, result };
        Object.defineProperty(ret, 'whenPersisted', { value: batchCompletion() });
      } else {
        const saved = this.save(draft);
        recTx(clockWall() - t0, saved ? 'ok' : 'save-failed');
        // ok=内存事务语义（v0.1.22 契约：落盘失败不回滚内存）；persisted=v0.1.30 新增落盘结果
        ret = { ok: true, persisted: saved, applied: true, state: draft, result };
        // 仅实际留在内存中的失败稿可补存。闸门拒收和批回滚都没有这张票。
        // 不把草稿重新交给 save：只能保存当前对象，不能借旧回执覆盖后来的世界。
        if (saved === false && memCache === draft && draft !== __committed) {
          const epoch = __epoch, chat = getChatId();
          Object.defineProperty(ret, 'retrySave', { value: () => {
            if (__epoch !== epoch || getChatId() !== chat || memCache !== draft || __batch.depth || __tx.length) return false;
            return __committed === draft || this.save() === true;
          } });
        }
      }
      __tx.pop();
      return ret;
    },

    // ── 恢复点 ──
    createRecoveryPoint(chatId) {
      try {
        const key = recoveryKey(chatId);
        let list = [];
        try {
          const rawList = mainWin.localStorage.getItem(key);
          if (rawList === null || rawList === undefined) list = [];
          else {
            const parsedList = JSON.parse(rawList);
            if (!Array.isArray(parsedList)) throw new Error('recovery-list-not-array（现有恢复点清单不是数组）');
            list = parsedList;
          }
        } catch (eR) {
          // v2.10.0（逆向审计自纠，保命优先）: 恢复点清单读取失败时**绝不覆盖写入**。
          //   此前写法 `JSON.parse(getItem(key) || '[]')`：读到损坏字节（或读被拒）时抛错 →
          //   外层 catch 只打一条 warn → 恢复点一个都不建；紧接着的 `setItem` 会把
          //   「只有新点的数组」整份覆盖上去 ⇒ **用户全部历史恢复点被静默丢弃**，
          //   且失败路径没有任何可检索痕迹。读不到就不写，并如实归因。
          noteStoreReadFail('recovery', key, eR);
          WA.log('error', '创建恢复点失败：现有恢复点清单读取失败，为避免覆盖丢弃全部历史恢复点，本次**不写入**（键：' + key + '）', eR);
          return null;
        }
        // v0.5.0: 记录来源实例与当时序号——多窗口并存时可辨认「这份点谁建的」
        list.unshift({
          at: clockNow('store.recovery'),
          by: (function () { try { return writerId(); } catch (e) { return null; } })(),
          rev: (function () { const g = memCache; return (g && g.meta && typeof g.meta.stateRev === 'number') ? g.meta.stateRev : 0; })(),
          state: JSON.parse(JSON.stringify(memCache || defaultWorldState()))
        });
        while (list.length > MAX_RECOVERY_POINTS) list.pop();
        mainWin.localStorage.setItem(key, JSON.stringify(list));
      } catch (e) { WA.log('warn', '创建恢复点失败', e); }
    },
    listRecoveryPoints(chatId) {
      try { return JSON.parse(mainWin.localStorage.getItem(recoveryKey(chatId)) || '[]'); }
      catch (e) {
        // v2.10.0: 此前读失败与「确实没有恢复点」都返回空数组，用户会以为「没有历史点可
        //   恢复」而实际是读不出来（诊断里也查不到）。归因后两者可分辨。
        noteStoreReadFail('recovery', recoveryKey(chatId), e);
        return [];
      }
    },
    /**
     * v0.1.51: 存储键卫生观测（只读）——枚举 worldaxis_* 键空间，按 family/chat 分类计量。
     * diagnostic 键按其聊天活跃时间（state.meta.updatedAt）标记 stale 候选。
     */
    /**
     * v2.10.0: 存储层读侧台账（只读）——与 integrityStat（写侧）/ removeStat（删侧）三面对称。
     *   `ok` 语义：本会话**存储层读取从未失败**。读失败在本仓库有两个破坏性后果：
     *     ① 体积表偏小（容量结论不实）；② 活跃时间回落 0 = 最冷（可能诱发误回收）。
     *   故这不是「统计好看不好看」的问题，而是**结论是否可用**的问题。
     */
    readStat() {
      // v2.10.0（逆向审计自纠）: bySource 改为**全量透出**。此前只列举 bytes/activity/enumerate
      //   三个已知来源，而 noteStoreReadFail 支持动态建桶 ⇒ 本版新增的来源（diskRev / verify /
      //   recovery / quarantine / conflict / writerId）会「有归因但看不见」，等于又一处声明面空转。
      const by = {};
      try {
        const src = __readStat.bySource || {};
        Object.keys(src).forEach(function (k) { by[k] = src[k]; });
      } catch (e) {}
      return { readFailed: __readStat.readFailed, ok: __readStat.readFailed === 0,
        bySource: by, lastFail: __readStat.lastReadFail };
    },
    /**
     * v2.11.0: **跨模块读侧归因出口**——其他模块（chatcache / worldbook / workflow /
     *   render.inject / index 宿主）有自己的裸读点，它们的读失败同样只让结论悄悄失真。
     *
     * 为什么不给每个模块发一份自己的计量：本仓库反复出现的同型缺陷是「各点各写一份」
     *   （写侧漏四条、删侧被包在空 catch 里、v2.10.0 读侧 15 处漏网）。**一份实现 + 一个计量**
     *   才是台账能对账的前提。本出口就是那个「一份实现」对外的那扇门。
     *
     * 语义：永不抛（记账本身不得打断读取），且**只投放**——不改变调用方的控制流。
     *   调用方仍须自己决定「读不到就不算没有」（本版已在各点落实）。
     * @param {string} source 来源标签（chatcache / worldbook / workflow / inject / host …）
     * @param {string} key 涉及的键
     * @param {*} err 原始错误
     */
    reportReadFail(source, key, err) { noteStoreReadFail(source, key, err); return true; },
    storageStat(opts) {
      const o = opts || {};
      const maxIdleMs = (typeof o.maxIdleDays === 'number' && o.maxIdleDays >= 0 ? o.maxIdleDays : 30) * 86400000;
      const cur = getChatId();
      // v2.10.0（逆向审计自纠）: 差值基线必须在**任何读取之前**取。`listWorldAxisKeys()` 本身
      //   就是一次读取（枚举），基线若取在它之后，枚举失败会被排除在「本次盘点」口径之外——
      //   而枚举失败恰恰是最严重的失真：全部键都看不见，`totalKeys/totalBytes` 全 0，
      //   面板却照样报出一份「存储很干净」的结论；消费端拿到的 `readFailedKeys` 也不含它。
      //   口径不一致（主计数与分桶明细不同源）是本版第三次踩到的同型坑，故当版修掉并加断言钉住。
      const __rfBefore = __readStat.readFailed;
      // v2.23.0: 基线快照改为**全来源**。bySource 是动态建桶（noteStoreReadFail / reportReadFail
      //   支持未知来源），此前这里与下面两处明细都硬编码成 3 键（bytes/activity/enumerate），
      //   于是本会话新增的 12+ 个来源（diskRev/verify/load/saveConflict/verifyState/recovery/
      //   quarantine/conflict/writerId/chatcache*/worldbookSelection/workflowHistory/uninjectLedger/
      //   eventLog/errorLog/readSpotCheck）在明细里**根本没有键**——消费端读它们恒得 undefined。
      //   现场：store.js:1200 读 `readFailedCumulative.recovery || 1` ⇒ 无论真实发生几十次，
      //   诊断永远报「本会话累计 1 次」（结论不实，正是本仓库反复治的那一类）。
      const __byBefore = {};
      Object.keys(__readStat.bySource).forEach(function (k) { __byBefore[k] = __readStat.bySource[k]; });
      const keys = listWorldAxisKeys();
      // v2.108.0: the recover family (backup/mark) MUST be registered alongside
      //   KEY_FAMILIES -- skipping it turns `families[cls.family]++` into NaN
      //   (an occupancy table that reports "NaN keys").
      // v2.381.0：channelProbe / inlineTags 两个进程记忆家族同批入表 —— 漏登记会让
      //   `families[cls.family]++` 变 NaN（正是 v2.108.0 给 recover 家族留注释的那一类）。
      const families = { state: 0, stateDerived: 0, recovery: 0, diagnostic: 0, corrupt: 0, conflict: 0, writerId: 0, settings: 0, settingsUnregistered: 0, wb: 0, recover: 0, lifeTurn: 0, playtime: 0, channelProbe: 0, inlineTags: 0, other: 0 };
      const perFamilyBytes = { state: 0, stateDerived: 0, recovery: 0, diagnostic: 0, corrupt: 0, conflict: 0, writerId: 0, settings: 0, settingsUnregistered: 0, wb: 0, recover: 0, lifeTurn: 0, playtime: 0, channelProbe: 0, inlineTags: 0, other: 0 };
      let totalBytes = 0, stateKeys = 0, stateDerivedKeys = 0, diagKeys = 0, corruptKeys = 0, curBytes = 0, curQuarantines = 0;
      let conflictKeys = 0, conflictBytes = 0;
      let keysReadFailed = 0;           // v2.10.0: 本次盘点中读失败的键数（体积表可信度判据）
      const staleDiagCandidates = [];   // 仅超期项（与 sweepStaleKeys 同阈值）：{ key, chat, kind, idleMs }
      const now = clockNow('store.stale');
      keys.forEach(function (k) {
        const cls = classifyKey(k);
        const b = keyBytes(k);
        totalBytes += b;
        families[cls.family]++; perFamilyBytes[cls.family] += b;
        if (cls.family === 'state') stateKeys++;
        if (cls.family === 'stateDerived') stateDerivedKeys++;
        if (cls.family === 'diagnostic') {
          diagKeys++;
          if (cls.chat !== cur) {
            const act = chatActivityAt(cls.chat);
            const idleMs = act > 0 ? now - act : Infinity;   // 无 state 键 = 冷透（聊天已删或从未落盘）
            if (idleMs > maxIdleMs) staleDiagCandidates.push({ key: k, chat: cls.chat, kind: cls.kind, lastActiveAt: act, idleMs: idleMs });
          }
        }
        if (cls.family === 'conflict') { conflictKeys++; conflictBytes += b; }
        if (cls.family === 'corrupt') {
          corruptKeys++;
          // v0.2.3: 当前聊天的隔离副本受保护（sweep 不清理）——单独计量以便面板透出与手动处置
          if (cls.chat === cur) curQuarantines++;
        }
        // v0.5.0: 活跃体积只计「活跃家族」——冲突现场是他实例副本（待处置），
        // 计入会让用户误判当前存档膨胀（实测虚高一倍）
        if (cls.chat === cur && cls.family !== 'conflict') curBytes += b;
      });
      keysReadFailed = __readStat.readFailed - __rfBefore;   // 本次盘点引发的读失败数
      return {
        totalKeys: keys.length,
        totalBytes: totalBytes,
        families: families,
        perFamilyBytes: perFamilyBytes,
        currentChat: cur,
        currentChatBytes: curBytes,
        chats: stateKeys,
        stateDerivedKeys: stateDerivedKeys,
        diagKeys: diagKeys,
        corruptKeys: corruptKeys,
        currentChatQuarantines: curQuarantines,
        conflictKeys: conflictKeys,
        conflictBytes: conflictBytes,
        // v2.10.0: 读侧完整性——本份占用表在生成过程中有多少个键**读失败**（按 0 字节计入）。
        //   `readFailedKeys > 0` 意味着 totalBytes / perFamilyBytes **偏小**，
        //   「已释放 / 剩余空间」这类结论在此数非零时不可信。
        readFailedKeys: keysReadFailed,
        // v2.10.0（逆向审计自纠）: 三个分桶必须与 keysReadFailed **同口径**（都是「本次盘点」的差值）。
        //   首版填的是累计值，于是消费端（store.maintain / tool-diag）拿它做 `activity > 0` 判据时，
        //   实际上是在读**历史累计**——一旦曾经发生过一次活跃时间读失败，健康分就会永久带着这个
        //   warn，而用户把存储问题修好后分数不会复原。这正是 v0.4.0 立下的裁决
        //   （「健康分只看当前态，否则历史一次失败会把分数永久压低」）所要禁止的形态，
        //   本版删除侧（P9）刚修过一次，store 读侧这里又踩了一遍，故当版修掉。
        // v2.23.0: 全来源动态枚举（此前硬编码 3 键 ⇒ 新增来源在明细里查无此键）。
        //   口径不变：detail = 本次盘点差值，cumulative = 本会话累计，二者同源同键集。
        readFailedDetail: (function () {
          const d = {};
          Object.keys(__readStat.bySource).forEach(function (k) { d[k] = __readStat.bySource[k] - (__byBefore[k] || 0); });
          return d;
        })(),
        readFailedCumulative: (function () {
          const c = {};
          Object.keys(__readStat.bySource).forEach(function (k) { c[k] = __readStat.bySource[k]; });
          return c;
        })(),
        staleDiagCandidates: staleDiagCandidates.sort(function (a, b2) { return a.idleMs - b2.idleMs; }),
        enumerable: typeof mainWin.localStorage.length === 'number' && mainWin.localStorage.length >= 0
      };
    },
    /**
     * v0.1.51: 过期存储键清理（默认 dry-run）。返回清理计划；apply:true 才真正删除。
     * 规则（保守优先，宁可漏删不可误删）：
     *  - diagnostic 键：所属聊天超过 maxIdleDays 天未活跃（state.meta.updatedAt 基准）→ 候选
     *  - corrupt 键：state 损坏隔离与 settingsBus 设置损坏隔离统一只保留最近 keepCorrupt 个（按键名时间戳排序），更老的候选
     *  - state/recovery：聊天既无 state 本体也无 state 隔离副本 → 一并清理（孤儿恢复点）
     *  - 隔离副本（*_corrupt_*）：与 state 本体同样受「当前聊天保护」约束
     *  - settings/wb：永不清理（用户数据）
     *  - settingsUnregistered（v2.5.0）：**默认保留**（可能是用户手改或旧版本写的，仍属用户数据），
     *    仅当显式 `o.ghostSettings === true` 时列为候选——「永不清理」与「无人可清理」是两回事，
     *    本参数给出真实出口，默认行为不变（宁可漏删不可误删）。
     *  - 当前聊天的任何键：永不清理
     */
    sweepStaleKeys(opts) {
      const o = opts || {};
      const apply = o.apply === true;
      const maxIdleMs = (typeof o.maxIdleDays === 'number' && o.maxIdleDays >= 0 ? o.maxIdleDays : 30) * 86400000;
      const keepCorrupt = typeof o.keepCorrupt === 'number' && o.keepCorrupt >= 0 ? o.keepCorrupt : 5;
      const cur = getChatId();
      const keys = listWorldAxisKeys();
      const now = clockNow('store.stale');
      const plan = { remove: [], keep: [], byFamily: { diagnostic: 0, corrupt: 0, orphanRecovery: 0 }, freedBytes: 0, apply: apply };
      // ── corrupt：state 隔离键与 settings 隔离键（settingsBus 损坏隔离产出）统一按键名时间戳排序，留最近 keepCorrupt 个 ──
      const corruptKeysSorted = keys.filter(function (k) { return classifyKey(k).family === 'corrupt'; })
        .sort(function (a, b2) { return (parseInt((b2.match(/_corrupt_(\d+)$/) || [])[1], 10) || 0) - (parseInt((a.match(/_corrupt_(\d+)$/) || [])[1], 10) || 0); });
      const corruptKeepSet = {};
      corruptKeysSorted.slice(0, keepCorrupt).forEach(function (k) { corruptKeepSet[k] = true; });
      // ── 每聊天活跃度缓存 ──
      const actCache = {};
      function act(chat) { if (!(chat in actCache)) actCache[chat] = chatActivityAt(chat); return actCache[chat]; }
      // ── 孤儿 recovery 判定：聊天无 state 键（state 被清/从未写）→ recovery 为孤儿 ──
      const stateChats = {};
      // v0.2.3: state 隔离键（corrupt/quarantine=state）视为该聊天存档仍存在——隔离是为保命而非删除，
      // 其 recovery 快照不得判为孤儿（否则用户唯一可回滚的数据被清理）
      keys.forEach(function (k) {
        const c = classifyKey(k);
        if (c.family === 'state' || (c.family === 'corrupt' && c.quarantine === 'state')) stateChats[c.chat] = true;
      });
      keys.forEach(function (k) {
        const c = classifyKey(k);
        if (c.chat === cur || c.family === 'settings' || c.family === 'wb') { plan.keep.push(k); return; }
        // v2.5.0: 未登记设置键（幽灵设置）——默认保留（保守），显式开启才纳入候选。
        //   这些键此前**责任真空**：不在登记表（登记表管不到），兜底成 settings 家族（清理规则也管不到）。
        if (c.family === 'settingsUnregistered') {
          if (o.ghostSettings === true) plan.remove.push({ key: k, reason: 'unregistered-setting', family: c.family, bytes: keyBytes(k) });
          else plan.keep.push(k);
          return;
        }
        if (c.family === 'corrupt') {
          if (corruptKeepSet[k]) { plan.keep.push(k); return; }
          plan.remove.push({ key: k, reason: 'corrupt-overflow', family: c.family, quarantine: c.quarantine || 'state', bytes: keyBytes(k) });
          return;
        }
        if (c.family === 'diagnostic') {
          const last = act(c.chat);
          const idleMs = last > 0 ? now - last : Infinity;
          if (idleMs > maxIdleMs) plan.remove.push({ key: k, reason: 'diag-idle', family: c.family, kind: c.kind, chat: c.chat, idleMs: idleMs, lastActiveAt: last, bytes: keyBytes(k) });
          else plan.keep.push(k);
          return;
        }
        if (c.family === 'recovery' && !stateChats[c.chat]) {
          plan.remove.push({ key: k, reason: 'orphan-recovery', family: c.family, chat: c.chat, bytes: keyBytes(k) });
          return;
        }
        if (c.family === 'stateDerived') { plan.keep.push(k); return; }   // v0.2.3: state 派生键跟随存档本体保留
        // v0.5.0: 冲突现场与写入者标识永不自动清理（前者是他实例唯一幸存的进度快照，
        // 后者是并发防护的身份基础；删除一律属用户经面板的显式决策）
        if (c.family === 'conflict' || c.family === 'writerId') { plan.keep.push(k); return; }
        plan.keep.push(k);   // state（其他聊天的存档本体，默认保留——清理属用户决策）与未过期 recovery
      });
      plan.remove.forEach(function (r) { plan.freedBytes += r.bytes; plan.byFamily[r.reason] = (plan.byFamily[r.reason] || 0) + 1; });
      // v2.9.0: apply 阶段走受控删除，并**逐条记录实际结果**。
      //   此前裸删 + 空 catch：删除失败既无返回也无计量，而调用方（面板「体检」）会照着
      //   plan.remove 的长度向用户报「已清理 N 项」——计划长度被当成了执行结果。
      //   现在 plan.applied 承载真实结果，plan.remove 保持「计划」语义不变（兼容既有断言）。
      let sweptRemoved = 0, sweptFailed = 0, sweptBytes = 0;
      if (apply) plan.remove.forEach(function (r) {
        const rr = removeVerified(r.key);
        if (rr.ok && rr.removed) { sweptRemoved++; sweptBytes += (r.bytes || 0); }
        else if (!rr.ok) sweptFailed++;
      });
      if (apply) plan.applied = { removed: sweptRemoved, failed: sweptFailed, freedBytes: sweptBytes };
      return plan;
    },
    /**
     * v0.2.0: 诊断体积预算——storageStat 现成计量上增加「当前聊天诊断键体积占比」。
     * 诊断环（eventLog/errorLog/wfHistory/uninjectLedger）随轮次增长，超阈值提示精简/扩容。
     */
    diagBudget(opts) {
      const o = opts || {};
      const maxPct = typeof o.maxPct === 'number' && o.maxPct > 0 ? o.maxPct : 20;
      const cur = getChatId();
      const keys = listWorldAxisKeys();
      let diagBytes = 0, stateBytes = 0;
      keys.forEach(function (k) {
        const c = classifyKey(k);
        if (c.chat !== cur) return;
        if (c.family === 'diagnostic') diagBytes += keyBytes(k);
        else if (c.family === 'state') stateBytes += keyBytes(k);
      });
      const total = diagBytes + stateBytes;
      const pct = total > 0 ? Math.round(diagBytes * 1000 / total) / 10 : 0;
      return { chat: cur, diagBytes: diagBytes, stateBytes: stateBytes, totalBytes: total, diagPct: pct, maxPct: maxPct, exceeded: pct > maxPct };
    },
    /** v0.2.0: orphan settings 候选——注册表标记 orphan 且键已不存在的项（幽灵配置，建议面板一键移除注册） */
    orphanSettingsKeys() {
      try { return WA.settingsBus && WA.settingsBus.pendingOrphan ? WA.settingsBus.pendingOrphan() : []; } catch (e) { return []; }
    },
    /**
     * v2.5.0: 键家族分类器导出（单一真源）。
     *
     * 为什么必须导出：本轮在 settings-bus.js 里新增了「未登记设置键」盘点（幽灵设置），它需要
     *   回答「这个键属于哪个家族」，而 KEY_FAMILIES/classifyKey 的真源就在本文件。若 settings-bus
     *   另存一份前缀清单，就与本轮刚从本文件删掉的 `settingsSettings` 白名单属**同型缺陷**
     *   （第二份真源必漂移）。故把分类器开出来，由 settings-bus 懒查（它先于本文件加载，
     *   顶层引用会踩 TDZ，所以只能懒查）。
     * 返回：{ family, chat?, kind?, at?, seq?, quarantine? }；`settingsUnregistered` 表示
     *   前缀是本扩展的、但不在 __settingsRegs 登记表里（幽灵设置）。
     */
    classifyKey(key) { return classifyKey(key); },
    /**
     * v0.3.0: 导出全部恢复点（可下载 JSON，离机备份出口）。
     * 缺陷背景：恢复点环形窗口仅 3 个且只存于 localStorage——一旦配额清理或用户清浏览器数据即全部丢失。
     */
    exportRecoveryPoints(chatId) {
      const cid = chatId || getChatId();
      const list = this.listRecoveryPoints(cid);
      let bytes = 0;
      try { bytes = JSON.stringify(list).length; } catch (e) { bytes = -1; }
      return {
        worldaxis: SCHEMA_VERSION,
        kind: 'recovery-points',
        exportedAt: new Date().toISOString(),
        chatId: cid,
        count: list.length,
        max: MAX_RECOVERY_POINTS,
        bytes: bytes,
        points: list
      };
    },
    /**
     * v0.3.0: 丢弃单个恢复点（按索引）——用户确认某点已无用时可腾出环形窗口，
     * 而不必等它被新点挤出（避免「想保留新点却被旧点占位」）。
     */
    dropRecoveryPoint(chatId, index) {
      const cid = chatId || getChatId();
      const list = this.listRecoveryPoints(cid);
      const i = (typeof index === 'number' && isFinite(index)) ? index : -1;
      if (i < 0 || i >= list.length) return { ok: false, reason: '索引越界（当前 ' + list.length + ' 个恢复点）' };
      const dropped = list.splice(i, 1)[0];
      try { mainWin.localStorage.setItem(recoveryKey(cid), JSON.stringify(list)); }
      catch (e) { return { ok: false, reason: '写入失败：' + ((e && e.message) || e) }; }
      WA.log('info', '已丢弃 1 个恢复点（' + new Date(dropped.at).toLocaleString() + '），剩余 ' + list.length + ' 个');
      return { ok: true, remaining: list.length, droppedAt: dropped.at };
    },
    /** v0.1.37: 恢复点计量只读视图（tool-diag 消费）——bytes 为序列化总体积，count===max 提示环形覆盖将发生 */
    recoveryStat(chatId) {
      const list = this.listRecoveryPoints(chatId);
      let bytes = 0;
      try { bytes = JSON.stringify(list).length; } catch (e) { bytes = -1; }
      // v0.5.0: 多实例可见性——累计出现过的来源实例数（>1 表示曾跨窗口留点）
      let writers = {};
      try { list.forEach(function (p) { if (p && p.by) writers[p.by] = 1; }); } catch (e) {}
      const wCount = Object.keys(writers).length;
      return { count: list.length, max: MAX_RECOVERY_POINTS, full: list.length >= MAX_RECOVERY_POINTS, bytes: bytes, lastAt: list.length ? list[0].at : 0, lastBy: list.length ? (list[0].by || null) : null, writers: wCount, multiInstance: wCount > 1 };
    },
    /**
     * v0.3.0: 隔离现场清单（只读）——state/settings 损坏时保存的原始字节现场。
     * 缺陷背景：隔离机制把损坏现场存进 *_corrupt_<ts> 后无任何读回通道，
     * 「数据被保存了」不等于「数据可恢复」。此处提供可发现性 + 内容摘要。
     */
    listQuarantineSites(opts) {
      const o = opts || {};
      const keys = listWorldAxisKeys();
      const out = [];
      keys.forEach(function (k) {
        const c = classifyKey(k);
        if (c.family !== 'corrupt') return;
        let raw = '';
        try { raw = mainWin.localStorage.getItem(k) || ''; }
        catch (e) {
          // v2.10.0: 读失败此前回落空串 ⇒ 隔离现场被显示成「0 字节、不可解析」，
          //   用户会据此判断「这个现场没内容、可以丢」，而实际只是读不出来。
          noteStoreReadFail('quarantine', k, e);
          raw = '';
        }
        const ts = parseInt((k.match(/_corrupt_(\d+)$/) || [])[1], 10) || 0;
        let parseable = null;   // state 隔离现场：损坏字节通常不可解析，但值得试探（部分写入可能仍可解析）
        if (c.quarantine === 'state') { try { JSON.parse(raw); parseable = true; } catch (e) { parseable = false; } }
        out.push({
          key: k, chat: c.chat, quarantine: c.quarantine, at: ts,
          bytes: byteLen(raw), parseable: parseable,
          isCurrentChat: c.chat === getChatId(),
          head: raw.slice(0, 120)   // 摘要（不泄露全文，供人工判断现场性质）
        });
      });
      out.sort(function (a, b) { return b.at - a.at; });
      return o.chat ? out.filter(function (x) { return x.chat === o.chat; }) : out;
    },
    /** v0.3.0: 隔离现场聚合计量（面板/报告消费） */
    quarantineStat() {
      const sites = this.listQuarantineSites();
      const byChat = {};
      sites.forEach(function (x) {
        const cid = x.chat || '(settings)';
        byChat[cid] = (byChat[cid] || 0) + 1;
      });
      const parseable = sites.filter(function (x) { return x.parseable === true; }).length;
      let bytes = 0;
      sites.forEach(function (x) { bytes += x.bytes; });
      return {
        total: sites.length, bytes: bytes, byChat: byChat,
        stateSites: sites.filter(function (x) { return x.quarantine === 'state'; }).length,
        settingsSites: sites.filter(function (x) { return x.quarantine === 'settings'; }).length,
        parseable: parseable,
        currentChatSites: sites.filter(function (x) { return x.isCurrentChat; }).length,
        restores: __quarantineStat.restores, drops: __quarantineStat.drops,
        lastRestoreAt: __quarantineStat.lastRestoreAt, lastDropAt: __quarantineStat.lastDropAt
      };
    },
    /**
     * v0.3.0: 从隔离现场恢复（数据救援出口）。
     * 现场可解析 → 写回 state 本体（写前自动留恢复点，防二次损坏无退路）；
     * 现场不可解析（真损坏字节）→ 拒绝写入并说明原因（不把垃圾灌回 state）。
     * 恢复成功后隔离现场保留（作为审计证据），由 dropQuarantine 显式丢弃。
     */
    restoreQuarantine(key, chatId) {
      if (typeof key !== 'string') return { ok: false, reason: '缺少隔离键' };
      const c = classifyKey(key);
      if (c.family !== 'corrupt' || c.quarantine !== 'state') {
        return { ok: false, reason: '非 state 隔离现场（settings 隔离现场请用设置面板重置）' };
      }
      let raw = null;
      // v2.11.0: 恢复隔离现场是**唯一的用户数据回滚手段**——读失败必须归因（此前只回显字符串）。
      try { raw = mainWin.localStorage.getItem(key); }
      catch (e) { noteStoreReadFail('quarantine', key, e); return { ok: false, reason: '读取隔离键失败：' + ((e && e.message) || e) }; }
      if (!raw) return { ok: false, reason: '隔离现场不存在' };
      let parsed = null;
      try { parsed = JSON.parse(raw); }
      catch (e) { return { ok: false, reason: '隔离现场为真损坏字节（无法解析），不可恢复——如确认放弃可 dropQuarantine 删除' }; }
      const target = chatId || c.chat;
      try {
        this.createRecoveryPoint(target);   // 写前留点：即使恢复的内容不对也有退路
        memCache = parsed;
        const saved = this.save(memCache, target);
        if (!saved) return { ok: false, reason: '恢复内容已载入内存，但落盘失败（配额？）——请先清理存储键空间' };
      } catch (e) {
        return { ok: false, reason: '恢复写入失败：' + ((e && e.message) || e) };
      }
      __quarantineStat.restores++; __quarantineStat.lastRestoreAt = clockWall(); __quarantineStat.lastKey = key;
      WA.log('warn', '已从隔离现场恢复 state（' + key + '，聊天 ' + target + '）——原隔离键保留作为审计证据');
      return { ok: true, chat: target, bytes: byteLen(raw) };
    },
    /** v0.3.0: 显式丢弃隔离现场（用户确认无需再恢复）——审计留痕，不静默删 */
    dropQuarantine(key) {
      if (typeof key !== 'string') return { ok: false, reason: '缺少隔离键' };
      const c = classifyKey(key);
      if (c.family !== 'corrupt') return { ok: false, reason: '非隔离键，拒绝删除（防误用成通用删除器）' };
      let existed = null, existReadErr = null;
      try { existed = mainWin.localStorage.getItem(key); } catch (e) { existReadErr = e; }
      if (existReadErr) {
        // v2.10.0: 读失败与「不存在」此前都报「隔离现场不存在（可能已被清理）」——
        //   用户会以为现场已被清理，实际是读不出来（且本次确实没做任何删除）。
        noteStoreReadFail('quarantine', key, existReadErr);
        return { ok: false, reason: '读取隔离现场失败（无法确认其是否存在，本次未做任何删除）：' + ((existReadErr && existReadErr.message) || existReadErr) };
      }
      if (existed === null) return { ok: false, reason: '隔离现场不存在（可能已被清理或键名有误）' };
      // v2.9.0: 受控删除 + 复核（此前只包住「抛错」，静默无效会被当成成功丢弃）。
      //   隔离现场的丢弃是**不可逆**操作（原键已不在），报「已丢弃」而实际没删是双重误导。
      const r = removeVerified(key);
      if (!r.ok) return { ok: false, reason: '删除失败：' + r.reason };
      __quarantineStat.drops++; __quarantineStat.lastDropAt = clockWall();
      WA.log('info', '已丢弃隔离现场（用户确认）: ' + key);
      return { ok: true, key: key, quarantine: c.quarantine };
    },

    restore(index, chatId) {
      const list = this.listRecoveryPoints(chatId);
      if (!list[index]) return false;
      this.createRecoveryPoint(chatId); // 恢复前也留点
      memCache = list[index].state;
      this.save(memCache, chatId);
      WA.log('info', '已恢复到 ' + new Date(list[index].at).toLocaleString());
      return true;
    },

    // ── 便捷读写 ──
    // ── 引用判据收口（v2.30.0，P1-1）──
    // why：全库 15 处 `x.id === y.id` 形态的实体匹配，此前各写各的——null 与 null 相等、
    // 数字 id 与字符串 id 不等、空串能匹配空串。judge 只住一处（ref_sw2 ref-rules 的
    // 核心纪律：判据住一处，调用方只消费）：所有 id/键身份判定都从这里走。
    // 三条裁决（都有判据钉住）：
    //   ① null/undefined 不参与匹配（两边都没有 ≠ 是同一个；实体查找语境下误配比漏配危险）
    //   ② 数字与字符串按字符串形态归一（id 类型漂移不该让匹配静默失效）
    //   ③ 空串不是 id（与 ① 同理）
    sameId(a, b) {
      if (a == null || b == null) return false;
      const sa = typeof a === 'string' ? a : String(a);
      const sb = typeof b === 'string' ? b : String(b);
      if (sa === '' || sb === '') return false;
      return sa === sb;
    },
    // v2.30.0（P0-2）：patch 是手动参数编辑的受控入口——写回成功后把「变更前」交给撤销栈。
    // 钩子只挂 patch 不挂 transact：transact 是引擎高频链路（每轮几十次），入栈会让
    // 撤销栈被自动演进淹没；patch 是面板/用户语义的编辑动作，才配得上「可撤销」。
    // 显式值优先：before 在改内存之前取好，写回成功后才 capture（写失败不入栈）。
    patch(path, value) {
      // before 的读取也必须包住：坏 path 时 read 会抛，不能让它在 transact 之外炸栈
      // （旧契约：patch 对坏输入如实返回 ok:false，绝不由钩子引入新的抛出路径）
      let before;
      try { before = this.read(path, undefined); }
      catch (_e) { before = undefined; }
      // v2.554.0：写前预演（口径见文件内 rehearsePatch 的注释）。
      //   只拒 `type-conflict` 一种；其余（坏 path / 引擎缺席 / schema 缺席 / 预演自己炸了）一律放行并保持旧行为。
      //   为什么拒在 transact **之前**：这一段一旦进 transact，draft 已经改了，写回也已经开始，
      //   「拒收」就只能是「写进去再道歉」——那正是本仓反复治的「读数不实」的写法。
      const pr = rehearsePatch(path, value, before);
      if (pr.ok === false && pr.code === 'type-conflict') {
        const why = pr.rejected[0] || {};
        try {
          WA.log('warn', 'store.patch 被写前预演拒绝：' + path + ' 现有形态 ' + why.expected
            + '，本次写入的是 ' + why.actual + '（未写入；要换形态请先清空该节点，或在 transact 里重建）');
        } catch (eLog) { /* 日志缺席不影响拒收本身 */ }
        return { ok: false, reason: 'type-conflict', path: path,
          expected: String(why.expected || ''), actual: String(why.actual || '') };
      }
      const r = this.transact(draft => {
        const segs = path.split('.');
        let node = draft;
        for (let i = 0; i < segs.length - 1; i++) { node[segs[i]] = node[segs[i]] || {}; node = node[segs[i]]; }
        node[segs[segs.length - 1]] = value;
      });
      if (r && r.ok === true && WA.undo && typeof WA.undo.capture === 'function') {
        try { WA.undo.capture('参数编辑', path, before); }
        catch (_e) { WA.log('warn', 'undo.capture 失败（编辑已生效，仅撤销栈未记）', _e); }
      }
      return r;
    },
    read(path, fallback) {
      // v2.79.0（第十三面续 · 输入边界）：同 classifyKey —— 此前非字符串 path 在 split 上抛。
      //   读接口对坏入参的正确语义是「没有这个节点」（即 fallback），而不是抛。
      if (typeof path !== 'string' || !path) return fallback;
      let node = memCache;
      for (const seg of path.split('.')) { if (node == null) return fallback; node = node[seg]; }
      return node === undefined ? fallback : node;
    },
    // v2.524.0（OPV27-8）：老档缺键体检——导入/续接前先能问「缺什么、谁写、补齐影响」。
    //   刻意**不写存档、不改入参**：在 JSON 深拷贝上跑 ensureShape dry-run。
    //   为什么必须 dry-run：体检面污染被体检对象是这条纪律里最不能犯的错——一跑就把用户档改了。
    //   writer 取 __BOUNDED_CAPS 的 site 声明（那是产品侧唯一的「谁按什么上限裁这个容器」真源）；
    //   查不到就如实写「未登记写方」，不编一个引擎名。
    shapeAudit(state, opts) {
      const o = opts || {};
      const src = (state && typeof state === 'object' && !Array.isArray(state)) ? state : memCache;
      let copy;
      try { copy = JSON.parse(JSON.stringify(src || {})); }
      catch (e) {
        return { ok: false, reason: 'unserializable', missing: [], text: '体检失败：存档无法序列化（' + String((e && e.message) || e) + '）' };
      }
      const sink = [];
      const r = ensureShape(copy, defaultWorldState(), sink);
      const maxRows = (typeof o.maxRows === 'number' && o.maxRows > 0) ? o.maxRows : 40;
      const rows = sink.slice(0, maxRows).map(function (m) {
        const reg = __BOUNDED_CAPS[m.path];
        const ev = (reg && reg.site) ? String(reg.site) : null;
        return {
          path: m.path, kind: m.kind, writer: ev,
          impact: (reg && typeof reg.cap === 'number')
            ? ('有界容器（上限 ' + reg.cap + '）：补齐后从空起，读数归 0 而不是保留旧值')
            : ('未登记写方：补齐只给默认空值（' + (m.kind === 'array' ? '空数组' : m.kind === 'object' ? '空对象' : '默认标量')
              + '），哪台引擎该写它体检查不出')
        };
      });
      const text = r.filled
        ? ('老档体检：缺 ' + r.filled + ' 键（列出 ' + rows.length + (sink.length > rows.length ? '/' + sink.length : '') + '）：'
          + rows.slice(0, 3).map(function (x) { return x.path; }).join('、') + (rows.length > 3 ? ' 等' : '')
          + (r.conflicts ? '；另 ' + r.conflicts + ' 处类型冲突（保留原值未改写）' : ''))
        : ('老档体检：骨架完整（缺 0 键；' + (r.conflicts ? r.conflicts + ' 处类型冲突保留原值' : '零冲突') + '）');
      return { ok: true, filled: r.filled, conflicts: r.conflicts, missing: rows,
        missingTotal: sink.length, truncated: sink.length > rows.length, text: text, at: clockWall() };
    },

    // 正文锚点/分支（swipe）隔离：当前分支id
    currentBranchId() {
      const ctx = getCtx();
      try {
        const chat = ctx && ctx.chat;
        if (!chat || !chat.length) return 'b0';
        const last = chat[chat.length - 1];
        return 'm' + (chat.length - 1) + '_s' + (last && last.swipe_id != null ? last.swipe_id : 0);
      } catch (e) { return 'b0'; }
    }
  };
})();
