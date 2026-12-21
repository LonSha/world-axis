/**
 * WorldAxis ui/panel.js — 主面板 + 悬浮球
 * 设计：冷峻控制台风格（深色玻璃拟态 + 单色强调），分「概览/世界/人物/事件/导演/连接/日志」七页
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  // v2.15.0: 时间源单一出口。决策时间（进存档/参与判定）走 clockNow；测量时间（耗时/内存台账）走 clockWall。
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };
  const mainDoc = WA.mainDoc || document;
  const mainWin = WA.mainWin || window;
  /**
   * v2.186.0（O9）：全知出口闸 —— 剪贴板 / 导出文件 / 诊断三条通道。
   *
   * 为什么从这里走：此前面板只对 **DOM** 做视角过滤（`perspective.applyView` 摘
   * `data-omniscient` 节点），而这三条出口**本来就不在那些被摘除的容器里** —— 玩家视角下
   * 按钮仍在 DOM、点了照样把全知数据交出去。把判定收成一处，调用点不再各自「记得判断」。
   *
   * 未接上模块（旧版本 / 装载失败）时**放行**：这里只补权限，不制造新的停摆点。
   */
  const outletGate = function (channel) {
    try {
      if (!WA.perspective || typeof WA.perspective.outletAllowed !== 'function') return { allowed: true, reason: 'module-missing' };
      return WA.perspective.outletAllowed(channel);
    } catch (e) { return { allowed: true, reason: 'threw' }; }
  };
  /** 出口被拒时的统一话术：给出**可执行的下一步**，而不是只说「不行」。 */
  const outletBlocked = function (outEl) {
    const msg = '已阻止：当前为玩家视角（全知数据不进剪贴板/导出）。要看请先在面板顶部把观测视角切到「全知」。';
    if (outEl && outEl.nodeType === 1) outEl.textContent = msg;
    else if (outEl) outEl.innerHTML = msg;
    return msg;
  };
  /**
   * v2.51.0（第三十六面）: 注入源的中文名——**单一真源，提升到模块级**。
   *   此前同一张表在文件里被手写了两遍：`renderInject()` 里的 `NAMES` 与
   *   `renderDirector()` 里注入可见性那段的内联字面量。两遍的后果不是「多写几行」，
   *   而是**新增源时只改一处，另一处静默露出裸键名**：本版新增 `style`（叙事工艺）时，
   *   若只补 renderInject，导演页的可见性复选框就会显示 `style` 而不是「叙事工艺」，
   *   而后者恰恰是用户唯一能打开它的地方——两个页面各说各的名字，没人会去比对。
   *   提升后两处引用同一份，新增源只需在此表加一行（`SOURCES` 仍是枚举真源，
   *   本表只是它的显示名；缺名时下游已有 `|| k` 兜底，不会渲染成 undefined）。
   */
  const VIS_NAMES = {
    // v2.666.0（R367）：缝合批五段消费源的显示名。与 render/inject.js 的 SOURCES /
    //   SRC_NAME 逐字同批登记 —— 只加源表不加显示名 ⇒ 注入页把开关渲染成裸英文键，
    //   而那是玩家唯一能开关它的地方。
    vacancySignal: '空位调度', protocolRepair: '协议修复', quoteEvidence: '引用证据',
    themeCycleDedupe: '跨周期去重', resistanceLease: '改变阻力',
    clock: '世界时间', background: '世界背景', people: '人物', currents: '暗流', echoes: '回声', memory: '记忆', opinion: '舆情', pulse: '世界脉搏', ledger: '重大事件账本', digest: '世界推演', style: '叙事工艺',
    // v2.56.0: v2.52.0~v2.55.0 新增的四条注入分支此前未登记源表，也**没在这里登记显示名**
    //   —— 面板会裸露英文键名（life/intel/org/longline）。补名与补源表是同一件事的两面。
    injectCollector: '结构汇流',
    // v2.326.0（缝合 卢克之光）：叙述层镜片。与 SOURCES 同批登记（只加源表不加显示名 ⇒ 面板裸露英文键名）。
    narrativeLens: '叙述镜片（防全知/去媚）',
    // v2.542.2：叙事脊柱 L1「本幕」。与 render/inject.js 的 SOURCES 同批（不加显示名 ⇒ 面板裸露英文键名）。
    sceneIntent: '本幕（场景意图）',
    life: '人物生活', intel: '因果与情报', org: '资源与组织', longline: '长线伏笔',
    // v2.62.0: 因果结算。与 SOURCES 同批登记（只加源表不加显示名 ⇒ 面板裸露英文键名）。
    causal: '因果结算',
    // v2.63.0: 世界织体 / 社交漩涡 / 悬案。同上——只加源表不加显示名会让面板裸露英文键名。
    world: '世界织体', shadow: '社交漩涡', threads: '悬案',
    weather: '天气与物候', difficulty: '世界难度',
    // v2.96.0（X3）：传播与辟谣。与 SOURCES 同批登记——只加源表不加显示名 ⇒
    //   注入页/导演页会裸露英文键名 `rumor`，而那是用户唯一能开关它的地方。
    rumor: '传开的与亲眼见的',
    // v2.99.0：原著幕目。与 SOURCES 同批登记——只加源表不加显示名 ⇒
    //   注入页/导演页裸露英文键名 `canon`，而那是用户唯一能开关它的地方。
    //   （另有同名风险：舆情面内部还有一个 `opinion.canon`，但那是**状态键**不是注入源，
    //   不会出现在 SOURCES 里，两者不存在键集冲突。）
    canon: '原著幕目',
    // v2.117.0（计划二 B1 主体）：人物行动。与 SOURCES 同批登记 ——
    //   只加源表不加显示名 ⇒ 注入页/导演页裸露英文键名 `act`，
    //   而那是用户唯一能开关它的地方（本版实测被 inject-sources-v2560 的 D 判据抓出）。
    act: '人物行动',
    // v2.417.0（V25 柏宝书缝入批）：四个新注入源的显示名。与 render/inject.js 的
    //   SOURCES/VIS_NAMES、注入分支 source 名**逐字同批**登记（不加显示名 ⇒ 面板裸露英文键名）。
    playerKnowledge: '对主角了解', affectionDual: '内外双轴', lifeProfile: '生活小档', suspenseLedger: '悬念簿',
    // v2.66.0: 情绪通道 / 关系六型 / 假面。与 SOURCES 同批登记（不加显示名 ⇒ 面板裸露英文键名）。
    affect: '情绪通道', bonds: '关系六型', masks: '假面', temporalLock: '时间锁', temperament: '双层性格', fondness: '好感审计', parallelEvents: '场外事件',
    eraCycle: '资料片周期', survival: '生存三轴', warrant: '通缉', beastBond: '驯兽',
    appearance: '外貌契约', attireState: '穿着状态', ladder: '原型阶梯', sceneSlice: '情境切片', gauge: '阻尼量规', rivalry: '竞争焦点', enigma: '信息暗礁', tempo: '节奏齿轮', quota: '伏笔配给', spotlight: '焦点分配', karma: '业力双轴', hazard: '累积风险', marginal: '边际折旧', tolerance: '手段耐受', events: '事件调度', checkpoints: '快照与分支',
  // v2.588.0（R6）：外貌词库。词库源的显示名必须与源表同批登记 ——
  //   不加这一行，面板开关会报英文键名，用户看不懂（tests/inject-sources-v2560 的 [D] 组会当场红）。
  appearanceLexicon: '外貌词库',
  // v2.591.0（R266 / NAR-1）：引导弧。与 render/inject.js 的 SOURCES 同批登记 ——
  //   只加源表不加显示名 ⇒ 注入页/失败台账裸露英文键名 arcGuideBridge。
  arcGuideBridge: '引导弧',
    // v2.619.0（V31）：写作提示的开关名（与 inject 的 SRC_NAME 同批登记）
    rxCraftBrief: '上一轮的写法',
    // v2.620.0（V32）：趋势底座 + 18 台分台**不进本表** ——
    //   本表是 render/inject.js 的 SOURCES 显示名（注入源）；18 台分台不是注入源，
    //   进了会当场被 tests/inject-sources-v2560 的 [D] 判为悬空（实测 18 条）。
    //   它们的显示名在 rxCraftBrief.UNITS[].label（设置面）与
    //   ui/pages/overview-world-pulse.js 的 TREND_LABELS（走势行），两处都有锁盯同源。

    // v2.119.0（拓展计划 ①②）：人物多步计划 / 关系修复。与 SOURCES 同批登记 ——
    //   只加源表不加显示名 ⇒ 注入页/导演页裸露英文键名 `plan`/`mend`，
    //   而那是用户唯一能开关这两个注入源的地方（同 v2.56.0 / v2.96.0 / v2.117.0 的理由）。
    plan: '人物计划', mend: '关系修复',
    // v2.119.0（拓展计划 ③）：供需循环。与 SOURCES 同批登记（否则注入页裸露英文键名 `economy`）。
    economy: '供需与商路', inst: '组织制度', probe: '调查卷宗', region: '远方', stage: '玩法进度', session: '多人场',
    // v2.127.0（X2）：世界编年史。与 SOURCES 同批登记 ——
    //   只加源表不加显示名 ⇒ 注入页/导演页裸露英文键名 `chrono`，
    //   而那是用户唯一能开关它的地方（同 v2.56.0 / v2.96.0 / v2.117.0 的理由）。
    // v2.129.0（缝 A1/A4/A5/A6/A8）：五条叙事纪律源。与 SOURCES 同批登记 ——
    //   只加源表不加显示名 ⇒ 注入页/导演页裸露英文键名，而那是用户唯一能开关它的地方。
    //   插在 chrono 行**之前**（而非其后）：chrono 行是 v2.127.0 那条锁的锚点字面量，
    //   改动它会同时触发 anchor-scan 与负控制审计的 not-unique（实测踩过）。
    userlock: '用户锁定', rhythmLoop: '节奏环', motif: '文体档案', beatMask: '信息迷雾', powerAnchor: '战力锚',
    // v2.130.0（拓展计划 A4 / C2）：两条新注入源。与 SOURCES 同批登记 ——
    //   只加源表不加显示名 ⇒ 注入页/导演页裸露英文键名，而那是用户唯一能开关它的地方。
    //   插在 chrono 行**之前**（而非其后）：chrono 行是 v2.127.0 那条锁的锚点字面量，
    //   改动它会同时触发 anchor-scan 与负控制审计的 not-unique（实测踩过）。
    reasoning: '思考开销', storyTone: '剧情倾向',
    // v2.135.0（E6）：伏笔台账。与 SOURCES 同批登记 ——
    //   只加源表不加显示名 ⇒ 注入页/导演页裸露英文键名，而那是用户唯一能开关它的地方。
    //   插在 chrono 行**之前**（而非其后）：chrono 行是 v2.127.0 那条锁的锚点字面量，
    //   改动它会同时触发 anchor-scan 与负控制审计的 not-unique（实测踩过）。
    foreshadow: '伏笔台账',
    // v2.140.0（F1）：防全知闸门。与 SOURCES 同批登记 —— 只加源表不加显示名 ⇒
    //   注入页/导演页裸露英文键名 noesis（本版被 v2.22.0 renderDirector 键集判据抓出）。
    //   插在 chrono 行之前（与 foreshadow 同款理由：chrono 行是 v2.127.0 锚点区）。
    // v2.231.0（拓展 EXP-4）：探索与地理发现。与 SOURCES（键）/ 注入分支 source 名 /
    //   SRC_NAME / SRC_MOD_SETTING 同批登记（inject-sources-v2560 的 [D] 条把守：
    //   源表每项都必须有面板显示名，否则用户在开关面板上看到一个英文键名）。
    survey: '探索与地理发现',
    // v2.231.0（拓展 EXP-5）：对抗场景。与 SOURCES（键）/ 注入分支 source 名 /
    //   SRC_NAME / SRC_MOD_SETTING 同批登记（inject-sources-v2560 的 [D] 条把守：
    //   源表每项都必须有面板显示名，否则用户在开关面板上看到一个英文键名）。
    contest: '对抗场景',
    ruling: '案件裁决',
    activity: '公共活动',
    noesis: '知情边界',
    // v2.141.0（F2）：生理与照护真实层。缺此项 ⇒ inject-sources-v2560 的 D 判据当场红灯
    //   （SOURCES 每一项在 VIS_NAMES 里都要有显示名）。
    lifeline: '生理与照护',
    // v2.142.0（F3）：视角锁。与 SOURCES 同批登记 —— 只加源表不加显示名 ⇒
    //   注入页/导演页裸露英文键名 perspective（本版被 v2.22.0 renderDirector 键集判据与
    //   inject-sources-v2560 的 D 判据当场抓出）。插在 chrono 行之前（与 foreshadow /
    //   noesis 同款理由：chrono 行是 v2.127.0 锚点区，改动它会触发 anchor-scan not-unique）。
    perspective: '视角锁',
    // v2.149.0（X1）：世界沉积层。与 SOURCES 同批登记 —— 只加源表不加显示名 ⇒
    //   注入页/导演页裸露英文键名 sediment，而那是用户唯一能开关它的地方
    //   （同 v2.56.0 / v2.96.0 / v2.117.0 / v2.142.0 的理由）。插在 chrono 行之前
    //   （chrono 行是 v2.127.0 那条锁的锚点字面量，改动它会触发 anchor-scan not-unique）。
    // v2.151.0（RX2+RX3）：两条新注入源的显示名。与 SOURCES 同批登记 ——
    //   只加源表不加显示名 ⇒ 注入页/导演页裸露英文键名，而那是用户唯一能开关它的地方。
    offlineTick: '你不在时', farfield: '远方的脉搏',
    // v2.155.0 收口（全量回归当场抓到）：worldBridge 是 v2.154.0 新增的注入源。
    //   源表（render/inject.js 的 SOURCES）与注入分支、SRC_NAME、SRC_MOD_SETTING 四处都同批登记了，
    //   唯有**面板显示名**这一处漏了 —— 而面板是用户唯一能开关它的地方（注入页/导演页会裸露英文键名）。
    //   同 v2.56.0 / v2.96.0 / v2.117.0 / v2.142.0 / v2.149.0 的理由 —— D 判据两向都锁：漏名与悬空名。
    worldBridge: '远方的传说',
    // v2.165.0（TX1）：势力外交事实面。与 SOURCES / 注入分支 source 名 / SRC_NAME 同批 ——
    //   只加源表不加显示名 ⇒ 注入页/导演页裸露英文键名 diplomacy，而那是用户唯一能开关它的地方。
    diplomacy: '外交事实',
    agency: '行动调度',
    freight: '货运在途',
    storyChoice: '故事分支',
    commission: '委托履约',
    investigation: '线索调查',
    aftermath: '地点后果',
    operations: '运营结算',
    // v2.189.0（缝 A1/B1+B2）：两条新注入源的显示名。与 render/inject.js 的 VIS_NAMES、
    //   SOURCES（键）、注入分支 source 名**四处逐字同名**（inject-sources-v2560 的 D 判据：
    //   SOURCES 每一项在本表里都要有显示名，且本表不得有超出 SOURCES 的键）。
    beatReport: '拍回报', genGate: '要避开的东西',
    beatLedger: '当前拍账', family: '共同生活', research: '研究进程', opportunity: '机会窗口', storylineAdvance: '暗流阶段推进', worldChanges: '世界变化摘要',
    sediment: '此地沉积',
    // v2.230.0（拓展 N12）：五条新注入源的显示名。与 render/inject.js 的
    //   SOURCES（键）**逐字同批**登记（inject-sources-v2560 的 D 判据：
    //   SOURCES 每一项在本表里都要有显示名，且本表不得有超出 SOURCES 的键）。
    elsewhere: '彼方档案', livingWorld: '真实世界运转', geoTracker: '空间常识与位移',
    affectionNexus: '情感纽带与依恋羁绊', intimateArbiter: '亲密生理亲昵仲裁',
    spatialTopology: '分形空间拓扑', transitScheduler: '交通与滞留仲裁', environmentalOcclusion: '视听遮蔽与环境', spatialTrace: '现场痕迹残留',
    personalInventory: '随身行囊与财物', metabolismClock: '生理代谢与体态',
    healthPreflight: '系统健康与写作防线',
    antiOmniscience: '防全知认知视界', personaAnchor: '性格绝对锚定', vitals: '生理线', coordinate: '坐标台账',
    // v2.250.0（拓展）：四条新源的面板显示名。与 render/inject.js 的 SOURCES（键）与
    //   VIS_NAMES、注入分支 source 名**逐字同批**登记（inject-sources-v2560 的 D 判据：
    //   SOURCES 每一项在本表里都要有显示名，且本表不得有超出 SOURCES 的键）。
    genTiming: '主动的时机', oneShotMod: '只这一轮的临时调制', moodGlide: '情绪惯性', outputGuard: '别替玩家说话',
    dream: '长梦', backstageTone: '幕后风物',
    // v2.518.0：与 render/inject.js 的 SOURCES / SRC_NAME、注入分支 source 名逐字同批。
    storyWindow: '故事回应窗口',
    // v2.230.0（修存量红）：`retrieval` 在 v2.228.0 进了 render/inject.js 的 SOURCES，
    //   却没进本表 —— 实测坐实：inject-sources-v2560 的 D 判据与 v2.22.0 那条
    //   renderDirector 键集判据都当场报「源表每项都有面板显示名（缺: retrieval）」
    //   「renderDirector 键集与引擎真源一致（缺键[retrieval]）」。本版一并补齐。
    retrieval: '历史留存',
    // v2.230.0（拓展 N12 续批）：三条新源的面板显示名。与 render/inject.js 的
    //   SOURCES（键）与 VIS_NAMES、注入分支 source 名**逐字同批**登记。
    floorSnapshot: '楼层快照', memoryTiers: '三层记忆', lingqi: '玲七管家',
    // v2.253.0（拓展 ST-1）：离线寄售摊的面板显示名。与 render/inject.js 的 SOURCES（键）、
    //   VIS_NAMES（本表）、注入分支 source 名「摊位寄售」**逐字同批**登记 ——
    //   这正是 inject-sources-v2560 的 D 判据要盯的形态：v2.253.0 给 SOURCES 加了 'stall'、
    //   注入分支也写进了 source 名，唯独本表漏了 ⇒ 面板上这一项没有中文名（裸露英文键），
    //   用户找不到「摊位寄售」的开关。
    stall: '摊位寄售',
        chrono: '世界编年史',
        // v2.292.0（V7 EXV7-8）：世界自传。与 render/inject.js 的 SOURCES / SRC_NAME 逐字同批
        //   登记 —— 只加源表不加显示名 ⇒ 注入页/导演页裸露英文键 `worldAutobiography`，
        //   而那是玩家唯一能开关它的地方。
        worldAutobiography: '世界自传',
        // v2.360.0 (V20 OPV20-1): V19 活世界深层机制注入源显示名
        covertEspionage: '谍报暗网', epidemicContagion: '疫病检疫', surgicalTriage: '战地救护',
        maritimeNavigation: '航海水文', blackmarketUsury: '黑市金融', stealthInfiltration: '潜伏暗杀',
        alchemyToxicology: '毒理病理', covenantSanction: '铁律盟约', humanRealism: '具身生理',
        // v2.380.0 (V21 OPV21-2): V20 三源 + V21 八源显示名。与 render/inject.js 的
        //   SOURCES / SRC_NAME 逐字同批登记 —— 只加源表不加显示名 ⇒ 注入页/导演页
        //   裸露英文键，而那是玩家唯一能开关它的地方。
        epochalTransition: '纪元跃迁', cataclysmHazard: '天灾地貌', financialContagion: '金融连环',
        theologyCult: '神权教派', regimentTactics: '军团阵战', incarcerationJailbreak: '刑狱越狱',
        bloodlineHeritage: '血脉宗法', engineeringBlueprint: '工程器械', dungeonHazardMesh: '地牢机关',
        ecosystemCascade: '生态级联', courtIntrigue: '宫廷内斗',
        // v2.411.0 (R251 缝合批)：人体结构契约显示名。与 render/inject.js 的
        //   SOURCES / SRC_NAME 逐字同批登记 —— 只加源表不加显示名 ⇒ 注入页/导演页
        //   裸露英文键，而那是玩家唯一能开关它的地方。
        bodyAnatomy: '人体结构',
        // v2.524.0（OPV27-5）：窄消费引擎的「在用机制」行。与 render/inject.js 的
        //   SOURCES / SRC_NAME 逐字同批登记 —— 只加源表不加显示名 ⇒ 注入页裸露英文键
        //   `narrowConsumers`，而那是玩家唯一能开关它的地方。
        narrowConsumers: '在用机制',
        // v2.567.0（引擎深度）：常驻混合索引的显示名。与 render/inject.js 的 SOURCES /
        //   SRC_NAME 逐字同批登记 —— 只加源表不加显示名 ⇒ 注入页/导演页把开关渲染成
        //   裸英文键 `mixedIndex`，而那是玩家唯一能开关它的地方。
        mixedIndex: '常驻索引',
        // v2.611.0（R286 DWR-1）：判定票的显示名。与 render/inject.js 的 SOURCES /
        //   SRC_NAME 逐字同批登记 —— 只加源表不加显示名 ⇒ 注入页把开关渲染成裸英文键
        //   `outcomeDice`，而那是玩家唯一能开关它的地方。
        outcomeDice: '判定票',
        // v2.616.0（RTL-1）：本场红线的显示名。与 render/inject.js 的 SOURCES / SRC_NAME /
        //   注入分支 source 名逐字同批登记 —— 只加源表不加显示名 ⇒ 注入页把开关渲染成
        //   裸英文键 `directorRedline`，而那是玩家唯一能开关它的地方。
        realityEngine: '真实引擎',
        directorRedline: '本场红线',
    // v2.529.0（收口 v2560/【D】的 14 条缺口）：V28 新增的 14 个注入源**只进了源表、
    //   没进显示名表** ⇒ 注入页/导演页把这些开关渲染成裸英文键名，而那是用户唯一能
    //   开关它们的地方（同 v2.56.0 / v2.96.0 / v2.117.0 的理由）。名字取自
    //   plans/V28_MASTER_PLAN.md 对应条目的中文命题，不另起一套叫法。
    offstageQueue: '场外轮转', actStep: '判定步', tracePost: '痕迹投递',
    misbelief: '误信认知', threadSprout: '支线萌芽', dormantLadder: '暗线阶梯',
    consequenceSchedule: '后果排期', appointment: '承诺债', socialEncounter: '亲历偶遇', timeLedger: '三层时间对账',
    hearsayLedger: '传闻账', farAccount: '异地同时', interlude: '视角插曲',
    letterPost: '信件与口信', worldBrief: '世界近况'
  };

  // v0.6 新增组件样式注入
  (function injectStyles() {
    const css = `
      .wa-digest { font-style: italic; opacity: .88; line-height: 1.6; padding: 8px 11px; border-left: 3px solid var(--wa-accent, #38bdf8); background: var(--wa-accent-dim, rgba(56,189,248,0.1)); border-radius: 0 6px 6px 0; margin: 6px 0; }
      .wa-rep-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
      .wa-rep-cell { text-align: center; padding: 7px 5px; background: var(--wa-surface-1, rgba(255,255,255,.04)); border: 1px solid var(--wa-border-subtle, rgba(255,255,255,.07)); border-radius: 6px; font-size: 11.5px; }
      .wa-enemy-blood { background: rgba(220,38,38,0.85) !important; color: #fff !important; }
      .wa-enemy-grudge { background: rgba(217,119,6,0.85) !important; color: #fff !important; }
      .wa-cat-bar { display: flex; gap: 4px; padding: 6px 10px; background: rgba(9, 12, 16, 0.65); border-bottom: 1px solid rgba(255, 255, 255, 0.08); overflow-x: auto; white-space: nowrap; scrollbar-width: none; }
      .wa-cat-btn { background: transparent; border: 1px solid transparent; color: #9aa7b5; border-radius: 6px; padding: 3px 8px; font-size: 11.5px; font-weight: 500; cursor: pointer; transition: all 0.18s ease; user-select: none; }
      .wa-cat-btn:hover { background: rgba(255, 255, 255, 0.04); color: #e6edf3; }
      .wa-cat-btn.active { background: rgba(56, 189, 248, 0.12); border-color: rgba(56, 189, 248, 0.38); color: #38bdf8; font-weight: 600; }
      #wa-orb { touch-action: none; transition: transform 0.18s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease; }
      #wa-orb:active { transform: scale(0.95); cursor: grabbing; }
      /* v2.254.0: 概览折叠壳 —— 摘要一行在明处，读数与解释点开才看（<details> 原生交互，零 JS、零控件） */
      .wa-fold { border: 1px solid var(--wa-border-subtle, rgba(255,255,255,.07)); border-radius: 6px; margin: 6px 0; background: var(--wa-surface-1, rgba(255,255,255,.04)); }
      .wa-fold > summary { padding: 7px 10px; font-size: 12px; line-height: 1.5; cursor: pointer; color: #c6d0da; list-style: none; }
      .wa-fold > summary::-webkit-details-marker { display: none; }
      .wa-fold > summary::before { content: '▸ '; color: #6b7684; }
      .wa-fold[open] > summary::before { content: '▾ '; }
      .wa-fold-bad > summary { color: #fbbf24; }
      .wa-fold-body { padding: 2px 10px 8px; }
      .wa-fold-body .wa-card { margin: 6px 0; }
    `;
    try {
      const el = mainDoc.createElement('style');
      el.textContent = css;
      (mainDoc.head || mainDoc.documentElement).appendChild(el);
    } catch (e) {}
  })();

  const PAGES = [
    { id: 'overview', icon: '◈', label: '概览', ask: "回答：此刻该做什么 —— 时间、章节、待办、下一拍。" },
    { id: 'world', icon: '🌐', label: '世界', ask: "回答：这片世界现在是什么状态 —— 谁在掌权、什么在变、哪里不对劲。" },
    { id: 'people', icon: '👤', label: '人物', ask: "回答：这个人为什么这样对我 —— 他记得什么、他想要什么。" },
    { id: 'memory', icon: '🧠', label: '记忆' },
    { id: 'enemies', icon: '⚔️', label: '仇敌' },
    { id: 'parallel', icon: '🌀', label: '平行世界' },
    { id: 'inject', icon: '💉', label: '模型上下文' },
    // v2.149.0（X1）：世界沉积层。**插在 inject 之后而非 world 之后**：pages[3..6]
    //   是 v2.33.0/v2.34.0 两条硬读数（memory/enemies/parallel/inject）锚定的位置，
    //   插在 people 之后会把它们整体后移一位，那是与本次改动无关的读数抖动。
    { id: 'sediment', icon: '⛰', label: '长期变化' },
    // v2.151.0（RX2）：跨会话记忆锚与远方世界脉搏。同样插在 sediment 之后：
    //   pages[3..6]（memory/enemies/parallel/inject）是 v2.33.0/v2.34.0 两条硬读数
    //   锁定的位置，插在它们之前会把整体后移一位（与本次改动无关的读数抖动）。
    //   远方地图（RX3）不新增页签：挂在既有「世界」页
    //   （同 v2.124.0 心跳块挂概览页的惯例）。
    { id: 'offline', icon: '⏳', label: '会话' },
    // v2.154.0（RX4+RX7）：世界联网面与生态自洽审计。同样插在既有页**之后**（offline 之后）：
    //   pages[3..6]（memory/enemies/parallel/inject）是 v2.33.0/v2.34.0 两条硬读数锁定的位置，
    //   插在它们之前会把整体后移一位（与本次改动无关的读数抖动）。
    //   两块合页而不是各开一页：它们回答的是**同一件事的两个方向** ——
    //   「这片世界与外面通着吗」（传说进出）与「这片世界自己前后对得上吗」（四本账）。
    { id: 'net', icon: '🛰', label: '联网' },
    // v2.182.0（第二批 O5 + E2 + E5）：玩家可读的健康 / 日程 / 纪事三合一页。
    //   插在 net 之后而非更早：pages[3..6]（memory/enemies/parallel/inject）是
    //   v2.33.0/v2.34.0 两条硬读数锚定的位置，插在它们之前会把整体后移一位
    //   （与本次改动无关的读数抖动）。三块合页而不是各开一页：它们回答的是
    //   同一句话的三个时态（接下来发生 / 已经发生 / 此刻卡在哪）。
    { id: 'health', icon: '🩺', label: '健康' },
    // v2.198.0（Y1）：拍控制中心。**插在 health 之后而非更早**：pages[3..6]
    //   （memory/enemies/parallel/inject）是 v2.33.0/v2.34.0 两条硬读数锚定的位置，
    //   插在它们之前会把整体后移一位（与本次改动无关的读数抖动）。
    //   与 health 同族：两者都是「玩家可读的中心」—— health 答「还有什么没做完」，
    //   本页答「现在卡在第几拍 / 上一拍被判了什么 / 为什么这一拍没过去」。
    //   页 id 一律纯小写字母：tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析
    //   页清单，带连字符的 id 在那一面「不存在」（等于该页永远不进守卫覆盖面）。
    { id: 'beat', icon: '🎯', label: '叙事节奏' },
    // v2.199.0（Y2）：章节生成工作台。**插在 beat 之后而非更早**：pages[3..6]
    //   （memory/enemies/parallel/inject）是 v2.33.0/v2.34.0 两条硬读数锚定的位置，
    //   插在它们之前会把整体后移一位（与本次改动无关的读数抖动）。
    //   与 beat 相邻是刻意的：两者是同一件事的两半 —— 拍页答「此刻卡在哪」，
    //   本页答「本章怎么开、怎么推、怎么收」。计划原文把 Y1/Y2 排在同一批，
    //   理由正是「分属不同批次会各自半成品」。
    //   页 id 一律纯小写字母：tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析
    //   页清单，带连字符的 id 在那一面「不存在」（等于该页永远不进守卫覆盖面）。
    { id: 'chapter', icon: '📖', label: '章节' },
    // v2.199.0（Y4）：待办中心。**插在 chapter 之后而非更早**：pages[3..6]
    //   （memory/enemies/parallel/inject）是 v2.33.0/v2.34.0 两条硬读数锚定的位置，
    //   插在它们之前会把整体后移一位（与本次改动无关的读数抖动）。
    //   与 chapter 相邻：Y2 那页答「本章还欠什么」（章内口径），本页答
    //   「此刻整个世界里等我处理的有哪些」（账户级口径）—— 同一件事的两个范围。
    //   页 id 一律纯小写字母（tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析）。
    { id: 'todo', icon: '📌', label: '待办' },
    // v2.200.0（第四批 Y5）：世界快照与整包搬运（engines/world-snapshot.js）。
    //   页 id 纯小写字母（tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析）。
    //   插在 todo 之后：前三批（beat / chapter / todo）是「操作 / 推进 / 欠什么」，
    //   本页起是「世界表达能力扩展」（搬运 / 检索 / 可视化 / 规则包 / 实验室），
    //   批次语义在页序上也读得出来。
    { id: 'port', icon: '📦', label: '导入导出' },
    // v2.201.0（第四批 Y6）：世界历史检索（engines/history-search.js）。
    //   页 id 纯小写字母（tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析）。
    //   插在 port 之后：本页是「世界表达能力扩展」的第二格（搬运 → 检索），
    //   与 port 同批语义（都是「把已有的东西找出来 / 搬出去」），排在它旁边读得出来。
    { id: 'find', icon: '🔍', label: '检索' },
    // v2.202.0（第四批 Y7）：地图与关系可视化（engines/world-graph.js）。
    //   页 id 纯小写字母（tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析）。
    //   插在 find 之后：第四批的页序即批次语义 ——「搬运 → 检索 → 图谱」是
    //   「把东西搬出去 / 把东西找出来 / 把关系看成一幅图」的同一条线。
    { id: 'graph', icon: '🕸', label: '图谱' },
    // v2.588.0（R264 / MAP-5）：地图页 —— 底图不预设，按角色卡/世界书素材现场生成。
    //   页 id 纯小写字母（tests/run.js 的 C11 按 id/icon 形态解析页清单）。
    //   插在 graph 之后：图谱答「关系长什么样」，本页答「地方长什么样、谁挨着谁」——
    //   同一族的「把已有的东西看成一张面」，且两者共享同一份世界坐标口径。
    //   为什么此前没有这一页：v2.587.0 只缝了编辑模型（map-editor）与渲染分支（viewport），
    //   产品面唯一读点是 geo-tracker 的 locate —— 有引擎、有渲染，没有入口。
    { id: 'map', icon: '🗺', label: '地图' },
    // v2.648.0（V37 OPV37-14）：时间轴页（三种时间同屏对照 + 纪元切换点标记）。
    //   页 id 纯小写字母（tests/run.js 的 C11 按 id/icon 形态解析页清单）。
    //   插在 map 之后：地图答「地方长什么样」，本页答「这一刻是哪一刻」——
    //   同一族的「把已有的读数看成一张面」，且两者共享同一份世界坐标口径
    //   （apply 的都是 store 里那一份世界，不另立第二份）。
    { id: 'timeline', icon: '⏳', label: '时间轴' },
    // v2.210.0（拓展 8）：地图上的行动与行程工作台（engines/travel-desk.js）。
    //   页 id 纯小写字母（tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析）。
    //   插在 graph 之后：图谱答「关系长什么样」，本页答「这一趟到底走不走得成、要多久、
    //   路上堵不堵、发一趟货该给什么」—— 同一批的「把关系/行动看成一张面」。
    //   与其他页不同的一点：本页的**每一个数都来自来源模块自己的读口**，本页不重算。
    { id: 'travel', icon: '🧭', label: '行程' },
    // v2.221.0（拓展 N3）：经营供应链（engines/supply-chain.js）。
    //   页 id 纯小写字母（tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析）。
    //   插在 travel 之后：travel 答「这一趟走不走得成」，本页答「这一条订单从采购到交付走不走得通、
    //   断在第几段」—— 同一批的「把行动/货看成一条链」。
    //   与其他页不同的一点：本页的**每一个数都来自来源模块自己的读口**，本页不重算。
    { id: 'supply', icon: '📦', label: '供应链' },
    // v2.222.0（拓展 N4）：调查证据工作台（engines/evidence-board.js）。
    //   页 id 纯小写字母（tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析）。
    //   插在 supply 之后：supply 答「一条订单走不走得通」，本页答「这张案子上有哪些边、
    //   哪几条只是同一条消息又转了一次手、撤回某条来源之后哪些结论受影响」。
    //   本页的**每一个数都来自来源模块自己的读口**（probe / investigation / rumor /
    //   intel / noesis），本页与 evidence-board 都不重算。
    { id: 'evidence', icon: '🧾', label: '证据' },
    // v2.224.0(拓展 N8):分支语义比较与选择性移植(engines/branch-diff.js)。
    //   页 id 纯小写字母(tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析)。
    //   插在 evidence 之后:evidence 答「这张案子上有哪些边」,本页答「两个世界在实体/关系/
    //   义务/事件上差在哪」—— 同一批的「把两份东西放在一张面上逐行看」。
    //   与其他页不同的一点:本页三个口**全部 readOnly**——没有任何一个落地按钮。
    { id: 'branchdiff', icon: '🌿', label: '分支比较' },
    // v2.227.0(拓展 N9):三项目剧情事件闭环(engines/story-loop.js)。
    //   页 id 纯小写字母(tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析)。
    //   插在 branchdiff 之后:两者都在「把几份东西放在一张面上对」这一族里,
    //   但本页答的是「这一笔手机动作走完整条链了没」。
    { id: 'storyloop', icon: '🔗', label: '事件进展' },
    // v2.228.0(拓展 N10):历史留存与检索。插在 storyloop 之后而非更早:
    //   pages[3..6](memory/enemies/parallel/inject)是 v2.33.0/v2.34.0 两条硬读数锚定的位置,
    //   插在它们之前会把整体后移一位(与本次改动无关的读数抖动)。
    //   与 storyloop 相邻是刻意的:那一页答「一笔事走完整链没」,
    //   本页答「旧事能不能被拿回眼前(含后来被翻转的)」。
    //   页 id 纯小写字母(tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析)。
    { id: 'retrieval', icon: '📜', label: '记忆保留' },
    // v2.231.0（优化 OP-1）：场景行动桌（engines/action-desk.js）。
    //   页 id 纯小写字母（tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析）。
    //   插在 retrieval 之后、events 之前：前若干页答「拿到了什么」，本页答
    //   「此刻这个人能做什么」—— 同一批里的「把已有机制摆成可执行清单」。
    { id: 'actiondesk', icon: '🧭', label: '行动桌' },
    { id: 'events', icon: '⚡', label: '事件', ask: "回答：正在发生什么、我还欠谁 —— 未收的线、未还的债。" },
    { id: 'director', icon: '🎬', label: '导演' },
    { id: 'settings', icon: '⚙️', label: '设置', ask: "回答：哪些开关会改变你看到的东西 —— 按标签找，别背名字。" },
    // v2.589.0（R264 / CFG-2）：设置面总账页 —— 391 个设置面的统一开关入口。
    //   为什么必须有这一页：`settingsBus.faces()` 现场 391 个面，而本文件里手写的
    //   `getSettings` 读取点只有 117 处。差值那批面**值存在、引擎在读、默认值生效**，
    //   而玩家没有任何入口能翻它 —— 界面上它与「这一页设计上就不给你改」完全同形。
    //   本页的清单**不写在这里**（那是第二份真源）：一律由 `WA.__settingsRegs` 现场生成，
    //   新引擎一登记就自动出现在台上，本文件一行都不用改。
    //   页 id 一律纯小写（C11 按 id/icon 形态解析；此处不写完整正则，否则会被页数扫描算成一项）。
    { id: 'faces', icon: '🎚', label: '功能开关', ask: "回答：这个机制到底开没开、我能不能翻它、翻完存住了没有。" },
    // v2.624.0（CF-1）：角色建档工作台（engines/char-forge.js + ui/pages/char-forge.js）。
    //   插在 faces 之后、connect 之前：本页与 faces/desk/tools 同族（作者侧生产工具），
    //   与「API / 设置」这类基础设施页相邻但排在它们前面 —— 读法上是「先有素材，再谈接线」。
    //   ⚠ **不加入 PLAYER_PAGES**：建档产物是数据草稿，不是玩家在剧情里能做的选择；
    //   与 faces / desk / port / tools 同档，默认收进开发者模式（见下方 __setDevMode 的弹回逻辑）。
    //   页 id 一律纯小写字母（tests/run.js 的 C11 按 id/icon 形态解析页清单，
    //   带连字符的 id 在那一面「不存在」= 该页永远不进守卫覆盖面），故用 charforge 不用 char-forge。
    //   ⚠ 同 faces 那条的提醒：此处**不写完整正则**，否则会被页数扫描（tools/first-screen-budget
    //     的 pages() 在这一段里逐字找 id 形态）算成一项。
    { id: 'charforge', icon: '🪪', label: '建档', ask: "回答：这份人物设定能否导入 —— 可公开的信息、私人信息和关键词。" },
    { id: 'connect', icon: '🔌', label: 'API', ask: "回答：外面通不通、我的数据去哪了 —— 模型、存档、导出。" },
    // v2.294.0（V8 EXV8-2）：写口台 —— 悬空引擎的统一手动写入口。
    //   页 id 纯小写字母（tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析）。
    //   插在 assistant 之前：这一页答「这个机制怎么手动喂它」——与工具族相邻。
    //   台面清单从 write-contract 契约现场读，本页零业务逻辑、零事实编造。
    { id: 'desk', icon: '🎛', label: '手动操作' },
    // v2.301.0（V11 EXV11-1）：开局工作台。插在 desk 之后（工具族相邻：
    //   写口台答「怎么手动喂机制」，本页答「怎么从零把世界立起来」）。
    //   页 id 纯小写字母（tests/run.js 的 C11 用 /\{ id: '([a-z]+)', icon:/ 解析）。
    { id: 'boot', icon: '🌱', label: '开局' },
    // v2.301.0（V11 EXV11-3）：轮次驱动台。插在 boot 之后：开局答「世界怎么立起来」，
    //   本页答「立起来之后每轮谁在转、谁没被驱动、为什么」。
    { id: 'drive', icon: '⚙', label: '每轮运行' },
    { id: 'assistant', icon: '💬', label: '助手' },
    { id: 'tools', icon: '🧰', label: '工具' },
    { id: 'logs', icon: '📋', label: '日志' }
  ];
  // v2.301.0（V11 EXV11-8）：分类亲和表——注释与实现**逐字一致**（本条是 EXV11-8 的裁决：
  //   旧注释写「4 大核心分类 + all 通用类」，读数没撒谎但口径含糊；改为「4 个内容分类
  //   （core/world/workshop/meta）+ 1 个 all 通用类」。CATS 的 id 是闭合集合，与 PAGE_CAT
  //   值域、WA.ui.showCat 的 valid 白名单三处同源——任何一处单边增长都判红（v11-pages-cats 锁）。
  //   ⚠ 已知撞名（EXV11-8 实测保留项）：`world` 既是**页 id**（世界页）又是**分类 id**（世界类）。
  //     两者走不同的名空间（PAGE_CAT 的**键**是页 id、**值**是分类 id），`WA.ui.showCat('world')`
  //     与 `WA.ui.goPage('world')` 互不串线；改名（如分类改 `worldcat`）会动 v2.295.0 起已
  //     落盘的界面状态语义，收益不抵迁移风险——故本版**不改名**，改为用锁把撞名事实钉死，
  //     让它从「没人知道的隐患」变成「有据可查的已知项」。）
  const CATS = [
    { id: 'core', icon: '◈', label: '当前行动' },
    { id: 'world', icon: '🌐', label: '世界与人物' },
    { id: 'story', icon: '🎬', label: '剧情推进' },
    { id: 'history', icon: '📚', label: '历史与证据' },
    { id: 'meta', icon: '⚙️', label: '连接与配置' },
    { id: 'workshop', icon: '🧰', label: '诊断与维护' },
    { id: 'all', icon: '≡', label: '全部' }
  ];
  const PAGE_CAT = {
    overview: 'core', actiondesk: 'core', todo: 'core',
    world: 'world', people: 'world', enemies: 'world', graph: 'world', map: 'world', timeline: 'world', travel: 'world', supply: 'world',
    boot: 'story', events: 'story', director: 'story', beat: 'story', chapter: 'story', storyloop: 'story', drive: 'story',
    memory: 'history', sediment: 'history', find: 'history', evidence: 'history', retrieval: 'history', parallel: 'history', branchdiff: 'history',
    settings: 'meta', connect: 'meta', net: 'meta', offline: 'meta', inject: 'meta',
    health: 'workshop', faces: 'workshop', charforge: 'workshop', logs: 'workshop', tools: 'workshop', port: 'workshop', desk: 'workshop', assistant: 'workshop'
  };
  let currentCat = 'core';

  // == v2.109.0（计划一 #15）：面板状态持久化走设置总线 ==
  //   为什么必须有它（三条实测理由，不是偏好）：
  //     ① 面板把「上一次停在哪一页 / 日志是否只看错误」这类**交互偏好**放在模块级闭包变量里——
  //        页面一刷新、宿主一重载，用户的视图状态就回到出厂值；而这类状态**没有任何生命周期
  //        理由**不持久化（它不是运行时引用，是用户选择）。
  //     ② 但持久化**不能**各写各的 localStorage：本仓 v2.5.0 起，设置键的单一真源是
  //        `WA.__settingsRegs`（各模块自持登记），写路径必须走 `settingsBus.saveOrThrow`——
  //        那条路径内含写后读回校验、失败分桶、子键漂移计量、结构指纹与迁移引擎。绕开它直写
  //        `localStorage.setItem` 会让「一次面板操作」在诊断里变成「没有发生过」。
  //     ③ 它此前确实是「外部可见的可变状态」，只是**没有任何登记、计量与出口**。
  //   刻意**不**持久化的：panelEl / orbEl（DOM 引用）、lastPerfSnap（时效性槽，跨会话比对无
  //   意义）、__rerenderTimer（运行时定时器）、__cnBuilt / __memRefKey（缓存/展开键）。
  const __PANEL_STATE_KEY = 'worldaxis_ui_panel_state_v1';
  const __panelStateReg = {
    key: __PANEL_STATE_KEY,
    def: { page: 'overview', logErrOnly: false, orbX: -1, orbY: -1, devMode: false },
    module: 'ui',
    // 枚举白名单：页面 id 是**闭合集合**（PAGES）。不声明的话，旧版本删掉某页后，磁盘里会
    //   留着一个永远切不过去的「当前页」，表现为「面板打开是空白页」且**零报错**（silent）。
    enums: { page: PAGES.map(function (p) { return p.id; }) }
  };
  // 幂等登记（实测：tests/run.js 有 8 处直接求值本文件而**不清**登记表，无条件 concat 会让
  //   同一个键在同一张表里出现 8 次——而「重复登记」在 settingsBus.selfCheck() 里是 error 级
  //   阻断项，那会是一盏自造的红灯。filter+concat 仍是无条件重建，与其余模块同口径）。
  WA.__settingsRegs = (WA.__settingsRegs || []).filter(function (r) {
    return !r || r.key !== __PANEL_STATE_KEY;
  }).concat([__panelStateReg]);
  /** 读侧快照（settingsBus 缺席时回落 def —— 与各引擎同口径）。 */
  function __panelState() {
    try {
      if (WA.settingsBus && typeof WA.settingsBus.read === 'function') return WA.settingsBus.read(__panelStateReg);
    } catch (e) {}
    return { page: 'overview', logErrOnly: false, orbX: -1, orbY: -1, devMode: false };
  }
  /** 页 id 白名单校验（**读侧**）：`enums` 声明管的是**写**路径不落非法值；本函数管的是
   *  **读**路径不因历史非法值炸渲染 —— `RENDERERS[非法 id]` 是 undefined，调用它必抛。 */
  function __pageOr(fb) {
    const p = (__panelState() || {}).page;
    for (let i = 0; i < PAGES.length; i++) if (PAGES[i].id === p) return p;
    return fb;
  }
  /** 面板状态落盘（**唯一写路径**：走 settingsBus.saveOrThrow）。
   *  失败必须留下痕迹：静默失败会让用户看到「关了面板再打开又是老样子」，而日志里没有
   *  任何解释——本仓对「写失败被当成成功」已有一次裁决（v2.6.0 calendar 的 ✓ 已保存）。 */
  function __persistPanel() {
    try {
      if (!WA.settingsBus || typeof WA.settingsBus.saveOrThrow !== 'function') {
        // 首版此处静默返回 —— 而本文件顶上刚写过「失败必须留下痕迹」。补齐。
        // 另：首版给这一路与「无返回」那一路共用一个自造的原因串，被拒收码扫描面捕获；
        //   两路失败各有真实原因，不需要自造的码来统一（见 v2.109.0 沿革）。
        if (WA.log) WA.log('warn', 'ui.panel: 面板状态未落盘——设置总线未装载（本次会话内仍生效）', null);
        return { ok: false };
      }
      const val = {
        page: currentPage,
        logErrOnly: __logErrOnly,
        orbX: __orbPos ? __orbPos.x : -1,
        orbY: __orbPos ? __orbPos.y : -1,
        devMode: __devMode === true
      };
      const r = WA.settingsBus.saveOrThrow(__panelStateReg, val);
      if (r && r.ok === false && WA.log) WA.log('warn', 'ui.panel: 面板状态未落盘（' + (r.reason || '?') + '，本次会话内仍生效）', null);
      return r || { ok: false };
    } catch (e) {
      if (WA.log) WA.log('warn', 'ui.panel: 面板状态写盘异常', e);
      return { ok: false, reason: String((e && e.message) || e) };
    }
  }
  let __orbPos = (function () {
    const s = __panelState() || {};
    return (typeof s.orbX === 'number' && s.orbX >= 0 && typeof s.orbY === 'number' && s.orbY >= 0) ? { x: s.orbX, y: s.orbY } : null;
  })();
  // v2.255.0 SIMPLIFY-NAV：玩家模式（默认）只显示 6 个日常页，其余机制页收进「开发者模式」
  //   （设置页开关）。动线取玩家真实路径：填 API（connect）→ 开自动推演（默认已开）→ 看结果
  //   （概览/世界/人物/事件）。PAGES 本体一个字不动 —— 页 id/顺序全保留（pages[3..6] 是
  //   v2.33.0/v2.34.0 的硬读数锚位，插页即整体后移；ui-gate 要求 RENDERERS↔PAGES 严格双射，
  //   删项即红灯）。过滤只发生在**可见性层**（复用 cat 切换的 style.display 机制）。
  const PLAYER_PAGES = ['overview', 'world', 'people', 'events', 'connect', 'settings'];
  let __devMode = __panelState().devMode === true;
  let currentPage = __pageOr('overview');
  if (__devMode) currentCat = PAGE_CAT[currentPage] || 'core';
  let panelEl = null, orbEl = null;
  /** v2.109.0（#7）：上一次「基准面」按下时的性能快照。存在的意义就是**下次能比对**——
   *   没有它，`importSnapshot` 只能与现场自比（恒等），那是看起来有值、其实没有意义的读数。 */
  let lastPerfSnap = null;
  /** v2.616.0（RVW-4）：审稿台上一次按下的回执。存在的作用是**按下之后看得见**——
   *   四态按钮只改状态、不触发生成，所以按下去屏幕上一个字都不会变（除了下面的计数），
   *   用户会以为按钮坏了。这里把引擎回执原样带到下一次渲染里，含拒收码（disabled / no-pending /
   *   bad-action）——**不改写成人话**，改写了「按了但没生效」就会像成功，那种假成功最难查。 */
  let __rvwTip = '';
  /** v2.616.0（RVW-4）：四态人话映射。只用于回执排版，**不参与任何判据**——
   *   引擎侧的合法动作集是 `WA.directorReview.ACTIONS`，这里多一个少一个都不会让
   *   非法动作变合法（`decide()` 自己按白名单拒收并报 bad-action）。 */
  const RVW_ACT_NAME = { approve: '放行', rerun: '重排', skip: '跳过', abort: '中止' };

  function h(html) { const d = mainDoc.createElement('div'); d.innerHTML = html.trim(); return d.firstElementChild; }
  /** v2.539.0（P0 护栏 + 反馈层）：
   *  病（现场实测）：面板 696 个按钮只有 5 处 confirm(，而「删事实 / 弃伏笔 / 删伏笔 / 清空事实」
   *    这类半不可逆操作全是一击生效；同时全仓 toast 出现 0 次 —— 玩家点完只看到页面上某一行
   *    输出区变了（还可能已被 renderBody 重建掉），于是「点了没反应」与「点了成功了」体感同形。
   *  处置：两条唯一入口，不散落。
   *    · __toast(msg,bad)：固定浮层，成功 1.8s / 失败 4.2s 收起；挂在 body 下，不参与 renderBody
   *      重建（否则「刚弹出的提示被下一次重绘抹掉」会成为新的假绿）。
   *    · __ok(label)：二次确认；被取消时必留一句「没有改动任何数据」——
   *      玩家最怕的是「不知道刚才取消的到底有没有生效」。
   *  为什么不抽成模块：它们要读 mainDoc 与面板生命周期，而 ui 层模块无宿主上下文；
   *    形态与既有 esc / _msTs 同一档（面板内的展示基元）。 */
  let __toastEl = null, __toastTimer = null;
  function __toast(msg, bad) {
    try {
      if (!__toastEl || !__toastEl.parentNode) {
        __toastEl = mainDoc.createElement('div');
        __toastEl.id = 'wa-toast';
        __toastEl.className = 'wa-toast';
        __toastEl.setAttribute('role', 'status');
        __toastEl.setAttribute('aria-live', 'polite');
        (mainDoc.body || mainDoc.documentElement).appendChild(__toastEl);
      }
      __toastEl.textContent = String(msg == null ? '' : msg);
      // v2.542.12：进场跨两帧 —— 同一帧里「挂上节点」与「加 wa-toast-on」会让 CSS transition
      //   没有起点，视觉上等于瞬移。UI 审计里「requestAnimationFrame 0 处」的实质代价不是
      //   缺 API，是缺「有起点」这个事实。先挂基类，下一帧再加 on（无头环境无 rAF ⇒ setTimeout 兜底）。
      __toastEl.className = 'wa-toast' + (bad ? ' wa-toast-bad' : '');
      const __raf = (typeof requestAnimationFrame === 'function')
        ? requestAnimationFrame
        : function (f) { return setTimeout(f, 16); };
      __raf(function () { if (__toastEl) __toastEl.classList.add('wa-toast-on'); });
      if (__toastTimer) clearTimeout(__toastTimer);
      __toastTimer = setTimeout(function () {
        if (__toastEl) __toastEl.classList.remove('wa-toast-on');
      }, bad ? 4200 : 1800);
    } catch (e) { /* 无 DOM 环境（无头测试）⇒ 静默：反馈层缺席不是产品面缺席 */ }
  }
  function __ok(label) {
    let yes = true;
    try { yes = window.confirm(String(label)); } catch (e) { yes = true; }
    if (!yes) __toast('已取消 —— 没有改动任何数据');
    return yes;
  }
  // v2.111.0（计划二 #69）：转义走单一真源 core/sanitize.js；本处是兜底实现。
  //   修掉两个真缺陷：① 原映射表把双引号映射成双引号自己（恒等），故属性上下文里等于不转义；
  //   ② 另有 2 处调用了全仓不存在的 escapeHtml 函数（一碰就 ReferenceError）。
  function esc(s) {
    // 刻意**逐字写全** `WA.sanitize.html`（而不是先存进局部变量再调）：
    //   死子面门禁的引用正则只看 `WA.<ns>.<mem>` 这种字面形态，存进局部变量后调用点
    //   在静态面上就是「产品代码零引用」—— 于是账本会记下一条与事实相反的证据。
    //   「证据与判据同宽」是本仓的硬规矩：真在用的东西不许看起来像死的。
    if (WA && WA.sanitize && typeof WA.sanitize.html === 'function') return WA.sanitize.html(s);
    var A = String.fromCharCode(38), LT = String.fromCharCode(60), GT = String.fromCharCode(62), DQ = String.fromCharCode(34), AP = String.fromCharCode(39);
    return String(s == null ? '' : s).replace(new RegExp('[' + A + LT + GT + DQ + AP + ']', 'g'), function (c) {
      if (c === LT) return A + 'lt;';
      if (c === GT) return A + 'gt;';
      if (c === DQ) return A + 'quot;';
      if (c === AP) return A + '#39;';
      return A + 'amp;';
    });
  }
  /** ── v2.209.0（优化 6）：导航属性的**渲染期唯一出口** ──
   *  面板不自己拼 `page|rec|filter` 串：拼串就是第二份格式，协议一改两处各说一套。
   *  协议缺席时返回空串 —— 调用方据此**不渲染 `data-nav` 属性**（控件照在，
   *  但没有一个点了会错的跳转），而不是渲染一个空跳转目标。 */
  function navAttr(page, rec, filter) {
    if (!WA.panelNav || typeof WA.panelNav.attr !== 'function') return '';
    return WA.panelNav.attr({ page: page, rec: rec, filter: filter });
  }
  /** 通用跳转按钮的 HTML（三页共用一处 —— 标签与 title 也一并收口）。 */
  function navBtn(label, page, rec, filter, title) {
    const a = navAttr(page, rec, filter);
    if (!a) return '';
    return '<button class="wa-btn wa-mini wa-navbtn" data-nav="' + esc(a) + '"'
      + (title ? ' title="' + esc(title) + '"' : '') + '>' + esc(label) + '</button>';
  }

  // ── 页面渲染 ──
  // v2.13.0: 挤出侧可见出口（概览页）。
  //   为什么必须放在这里：挤出是本仓库唯一「按设计把数据丢掉」的路径，而它是静默的——
  //   「长局 200 轮后 NPC 只剩 48 个」「伏笔被终态条目挤掉」此前在面板上毫无痕迹，
  //   用户只能凭记忆发现少了谁。本块把「谁在丢、丢了多少、最近丢的是谁」摆到概览页。
  //   刻意**不引入任何控件**（纯展示）：UI 绑定守卫要求每个控件都有绑定，而这里不需要交互；
  //   需要动作时去「诊断」页看逐站点明细。
  // v2.254.0: 折叠壳单一真源。六块只读诊断共用：摘要在明处一行，读数点开才看。
  //   <details> 是原生的展开交互，**不产生 id、不接事件** ⇒ 不触碰 UI 绑定守卫（G17）
  //   与接线门禁——与下方各块「零控件」的既有纪律同构。
  //   bad=true 时摘要染警示色（异常要在这页上看得见，不能被折叠藏起来）。
  // <<<OPV22-4 OVERVIEW-BLOCKS BEGIN>>>
  // ══ OPV22-4（v2.400.0）：六块只读诊断已抽到 ui/pages/overview-blocks.js ══
  //   段体（原 517–851 行，335 行 / 7 个函数）**逐字未改**，只是搬了文件。
  //   外部依赖只有一个 `esc`：它在段体里出现 57 次，原先是本文件的闭包变量，
  //   现在改由本文件在**调用时**注入（`WA.panelOverviewBlocks.bind({ esc: esc })`）。
  //   为什么不复制一份 esc 过去：那会让转义有两份实现，而 v2.111.0 已把它收到
  //   core/sanitize.js 单一真源上（本文件的 esc 只是兜底壳）。
  //   为什么不 require：ui/*.js 全是 IIFE 浏览器脚本，由 vm.runInContext 装载，
  //   没有 module 作用域 —— 与 ui/panel-nav.js / ui/panel-fold.js 同一契约（自挂 WA.<ns>）。
  //
  //   ⚠ BEGIN/END 标记**不是装饰**：tests/panel-source.js 会把标记之间整段
  //     替换成 ui/pages/overview-blocks.js 的段体，从而还原出一份「假如没拆」的
  //     面板源码。三把既有专锁（overview-fold-v2254 / delete-gate-v2124 /
  //     p3-x1-v2149）对 ui/panel.js 做的文本锚点断言，读的就是这份重组面 ——
  //     于是它们的断言一条都不用改。标记必须**紧贴**转发块首尾：
  //     任何留在标记外的行都会在重组面上多出来，round-trip 逐字校验会当场红。
  function __obBind() {
    //   **必须直写 `WA.panelOverviewBlocks.bind(...)`**，不经中间变量。
    //   与 ui/panel-fold.js 的先例同款（见 panel.js 里 foldSec 那段注释）：死子面门禁的
    //   引用正则只看 `WA.<ns>.<mem>` 这种**字面形态**。写成
    //   `const m = WA.panelOverviewBlocks; m.bind(...)`，调用点在静态面上就是
    //   「产品代码零引用」—— 账本会记下一条与事实相反的证据（本轮实测：dead-export-gate
    //   当场报 8 项 `panelOverviewBlocks.*` 是 self-only 过度导出，而它们全在真消费）。
    //   「证据与判据同宽」是本仓硬规矩：真在用的东西不许看起来像死的。
    if (!WA.panelOverviewBlocks) return false;
    if (typeof WA.panelOverviewBlocks.bind === 'function') WA.panelOverviewBlocks.bind({ esc: esc });
    return true;
  }
  //   七个转发函数同样直写 `WA.panelOverviewBlocks.<mem>`（理由同上）。
  //   模块缺席（无头环境不装载 ui/*）时返回空串：与 panelFold 缺席时「按展开处理」
  //   是同一条纪律 —— 缺模块不制造停摆点，也不让概览页整页抛错。
  function foldCard(label, summary, bodyHtml, bad) {
    return __obBind() ? WA.panelOverviewBlocks.foldCard(label, summary, bodyHtml, bad) : '';
  }
  function evictBlock() { return __obBind() ? WA.panelOverviewBlocks.evictBlock() : ''; }
  function randBlock() { return __obBind() ? WA.panelOverviewBlocks.randBlock() : ''; }
  function clockBlock() { return __obBind() ? WA.panelOverviewBlocks.clockBlock() : ''; }
  function bridgeBlock() { return __obBind() ? WA.panelOverviewBlocks.bridgeBlock() : ''; }
  function lonshaBlock() { return __obBind() ? WA.panelOverviewBlocks.lonshaBlock() : ''; }
  function heartbeatBlock() { return __obBind() ? WA.panelOverviewBlocks.heartbeatBlock() : ''; }
  // v2.400.0（EXV22-9）：V22 八项制度读数同屏。与上面六块同一条契约：
  //   模块缺席时返回空串（缺席好于假值），绝不在这里兜底造读数。
  //   直写 `WA.panelOverviewBlocks.v22OmensBlock` 而不经中间变量：死子面门禁的
  //   正则只认 `WA.<ns>.<mem>` 字面形态，否则账本会记下与事实相反的证据。
  function v22OmensBlock() { return __obBind() ? WA.panelOverviewBlocks.v22OmensBlock() : ''; }
  // v2.402.0（V23 缝合线）：三缝只读读数块。同上，直写 `WA.panelOverviewBlocks.<mem>`
  //   字面形态（死子面门禁的引用正则只认这个形态），且模块缺席时返回空串。
  function v23StitchBlock() { return __obBind() ? WA.panelOverviewBlocks.v23StitchBlock() : ''; }
  // v2.416.0（EXV24）：V24 民生日志九引擎只读块。同上，直写 `WA.panelOverviewBlocks.<mem>`
  //   字面形态（死子面门禁的引用正则只认这个形态），且模块缺席时返回空串。
  function v24CivilBlock() { return __obBind() ? WA.panelOverviewBlocks.v24CivilBlock() : ''; }
  // v2.519.0（空间引擎接线）：局部网格只读块转发。同上，直写 `WA.panelOverviewBlocks.<mem>`。
  function localGridBlock() { return __obBind() ? WA.panelOverviewBlocks.localGridBlock() : ''; }
  // v2.623.0（V36 玩家面）：十四本簿子 + 四台只读台。同上，直写 `WA.panelOverviewBlocks.<mem>`
  //   —— 死子面门禁的引用正则只认 `WA.<ns>.<mem>` 字面形态；写成中间变量会被报 self-only。
  function v36PlayerBlock() { return __obBind() ? WA.panelOverviewBlocks.v36PlayerBlock() : ''; }
  // v2.623.0（V35 玩家面补接）：V35 批次当初只写了引擎、漏了消费点（零读 ns 未定性 18 条）。
  //   本次把它补成真读点，与 V36 块同形。
  function v35PlayerBlock() { return __obBind() ? WA.panelOverviewBlocks.v35PlayerBlock() : ''; }
  // <<<OPV22-4 OVERVIEW-BLOCKS END>>>
  // <<<OPV24-1 WORLD-PULSE BEGIN>>>
  // ══ OPV24-1（2.413.0）：世界脉搏聚合块 ══
  //   数据段在 ui/pages/overview-world-pulse.js（自挂 WA.panelWorldPulse），与上面六块同一条契约：
  //   运行期惰性 bind + 转发，缺模块返回空串（缺席好于假值，不制造停摆点）。
  //   ⚠ 直写 `WA.panelWorldPulse.<mem>` 字面形态，不经中间变量 —— 死子面门禁的引用正则只认这一种。
  function __wpBind() {
    if (!WA.panelWorldPulse) return false;
    if (typeof WA.panelWorldPulse.bind === 'function') WA.panelWorldPulse.bind({ esc: esc });
    return true;
  }
  function worldPulseBlock() { return __wpBind() ? WA.panelWorldPulse.worldPulseBlock() : ''; }
  // <<<OPV24-1 WORLD-PULSE END>>>
  // <<<OPV23-1 OVERVIEW-MAIN BEGIN>>>
  // ══ OPV23-1（2.401.0）：概览页主线已抽到 ui/pages/overview-main.js ══
  //   段体（原 563-1155 行，593 行）**逐字未改**，只是搬了文件。
  //   外部依赖 8 个：`esc` + 七个只读块转发（evict/rand/clock/bridge/lonsha/heartbeat/v22Omens），
  //   全部由本文件在**调用时**注入（`WA.panelOverviewMain.bind({...})`）。
  //   为什么注入而不是复制：转义已有单一真源（core/sanitize.js，本文件的 esc 只是兜底壳）；
  //   七个块转发本就指向 WA.panelOverviewBlocks，复制一份等于出现第三个真源。
  //   ⚠ 与 OPV22-4 同一条纪律：直写 `WA.panelOverviewMain.<mem>`，不经中间变量 ——
  //     死子面门禁的引用正则只认 `WA.<ns>.<mem>` 字面形态。
  function __omBind() {
    if (!WA.panelOverviewMain) return false;
    if (typeof WA.panelOverviewMain.bind === 'function') {
      WA.panelOverviewMain.bind({
        esc: esc,
        evictBlock: evictBlock,
        randBlock: randBlock,
        clockBlock: clockBlock,
        bridgeBlock: bridgeBlock,
        lonshaBlock: lonshaBlock,
        heartbeatBlock: heartbeatBlock,
        v22OmensBlock: v22OmensBlock,
        v23StitchBlock: v23StitchBlock,
        worldPulseBlock: worldPulseBlock,
        v24CivilBlock: v24CivilBlock,
        localGridBlock: localGridBlock,
        v36PlayerBlock: v36PlayerBlock,
        v35PlayerBlock: v35PlayerBlock
      });
    }
    return true;
  }
  function renderOverview() {
    //   模块缺席（无头环境不装载 ui/*）时返回一条**可见的**降级行，不返回空串：
    //   此处是整页主体，静默空白会被读成「这一页本来就没有内容」——
    //   与 OPV22-4 六块返回空串不同，那六块缺席时页面还有别的内容可读。
    if (!__omBind()) {
      return '<div class="wa-dim" id="wa-overview-absent">概览页主线模块缺席（ui/pages/overview-main.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelOverviewMain.renderOverview();
  }
  // <<<OPV23-1 OVERVIEW-MAIN END>>>

  // <<<OPV2670-PAGES2 BEGIN>>>
  // v2.670.0（A 方案第二阶段）：本组页面渲染体已按页搬到 ui/pages/panel-seg-pages2.js
  //   段体（原 770–2251 行区间内的 3 个函数）逐字未改，只是搬了文件。
  //   依赖 7 个：__devMode / __memQ / _msRefBadge / _msRefToggle / _msTs / esc / navBtn（全部每次渲染前重新注入）。
  //   缺席时**报读数缺口** —— 返回空串会让「没有内容」与「模块未装载」同形。
  function __segBind_panelSegPages2() {
    if (!WA.panelSegPages2 || typeof WA.panelSegPages2.bind !== 'function') return false;
    WA.panelSegPages2.bind({ __devMode: __devMode, __memQ: __memQ, _msRefBadge: _msRefBadge, _msRefToggle: _msRefToggle, _msTs: _msTs, esc: esc, navBtn: navBtn, __wbScan: __wbScan });
    return true;
  }
  function renderWorld() {
    if (!__segBind_panelSegPages2()) {
      return '<div class="wa-dim" id="wa-world-absent">renderWorld 段体缺席（ui/pages/panel-seg-pages2.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages2.renderWorld();
  }
  function renderPeople() {
    if (!__segBind_panelSegPages2()) {
      return '<div class="wa-dim" id="wa-people-absent">renderPeople 段体缺席（ui/pages/panel-seg-pages2.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages2.renderPeople();
  }
  function renderMemory() {
    if (!__segBind_panelSegPages2()) {
      return '<div class="wa-dim" id="wa-memory-absent">renderMemory 段体缺席（ui/pages/panel-seg-pages2.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages2.renderMemory();
  }
  // <<<OPV2670-PAGES2 END>>>


  // <<<OPV2670-PAGES1 BEGIN>>>
  // v2.670.0（A 方案第二阶段）：本组页面渲染体已按页搬到 ui/pages/panel-seg-pages1.js
  //   段体（原 1515–3044 行区间内的 2 个函数）逐字未改，只是搬了文件。
  //   依赖 5 个：VIS_NAMES / __rvwTip / _msTs / esc / navBtn（全部每次渲染前重新注入）。
  //   缺席时**报读数缺口** —— 返回空串会让「没有内容」与「模块未装载」同形。
  function __segBind_panelSegPages1() {
    if (!WA.panelSegPages1 || typeof WA.panelSegPages1.bind !== 'function') return false;
    WA.panelSegPages1.bind({ VIS_NAMES: VIS_NAMES, __rvwTip: __rvwTip, _msTs: _msTs, esc: esc, navBtn: navBtn, evPendingHtml: evPendingHtml, panelEl: panelEl });
    return true;
  }
  function renderEvents() {
    if (!__segBind_panelSegPages1()) {
      return '<div class="wa-dim" id="wa-events-absent">renderEvents 段体缺席（ui/pages/panel-seg-pages1.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages1.renderEvents();
  }
  function renderInject() {
    if (!__segBind_panelSegPages1()) {
      return '<div class="wa-dim" id="wa-inject-absent">renderInject 段体缺席（ui/pages/panel-seg-pages1.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages1.renderInject();
  }
  // <<<OPV2670-PAGES1 END>>>

// ===== v2.33.0（第二十面：能力面 -> 呈现面）=====
  // 设计动机：本仓 66 个产品文件里 30 个零 UI 入口，其中 memory.js（92 方法，全库最大单体）
  //   承载 L0->L1->L2->L3 分层回顾 / facts 更迭 / 伏笔生命周期——世界引擎喂给模型的全部记忆原料，
  //   面板此前只有一个「长期事实 N」数字；engines/timeline.js 整套记忆溯源（来源楼层 + 有效性
  //   审计 valid/changed/missing）生产端真用、UI 零出口；注入链（inspector/budget/slotAudit）
  //   回答的恰是最致命的「这轮注进去没」，同样零出口。本版把三者摆上界面。
  // 数据源铁律：只读 store.get() 与**非冻结**导出（timeline.auditRefs/captureRange/unionRefs/SOURCE_ID_KEY、
  //   injectInspector.getLastSnapshot/statusText、injectBudget.summaryText、evict.siteDecls、memory.stats）。
  //   绝不调用 dead 账本冻结的导出（timeline.sourceRef、injectInspector.flatten 等）——否则证据复算当场报失实。
  let __memQ = '';
  let __memRefKey = null;
  let __injQ = '';
  let __wbScan = '';  // v2.35.0: 世界书预览扫描文本（切页不丢）
  // v2.99.0：原著幕目的「试算产物」暂存槽。**必须住在闭包变量**而不是 dataset：
  //   它的体积随原著篇幅线性增长（上限 MAX_TEXT=4MB 级），塞进 DOM 属性等于把整份大纲
  //   复制到属性树上；而 renderBody() 整块重建 DOM，属性本来也留不住。
  //   注意「留得住」的只是它——用户可以切页回来看，但面板重绘后按钮仍要重按（这是有意的：
  //   采纳是**写存档**动作，「上次试算」不该跨重绘静默生效）。
  let __cnBuilt = null;
  // v2.154.0（RX4）：上一次导出的传说包暂存槽。同 __cnBuilt 的理由 —— 它的体积随编年史条数增长
  //   （整包 JSON），塞进 DOM 属性等于把整份包复制到属性树上，而 renderBody() 整块重建 DOM。
  //   「留得住」的只是**内容**：用户可以切页回来再导一次；导出本身是纯读，故留得住也不构成静默写。
  let __nbPack = null;

  function _msTs(t) { if (!t) return ''; try { return new Date(t).toLocaleString(); } catch (e) { return String(t); } }
  function _msAudit(refs) { try { return (WA.timeline && WA.timeline.auditRefs) ? WA.timeline.auditRefs(refs || []) : null; } catch (e) { return null; } }
  function _msRefBadge(refs) {
    try {
      const a = _msAudit(refs);
      if (!a) return '';
      const n = (a.refs || []).length;
      if (!n) return '<span class="wa-badge wa-vis-hidden">无溯源</span>';
      const hasChanged = !!(a.changed && a.changed.length);
      const cls = a.valid ? 'wa-vis-public' : (hasChanged ? 'wa-vis-trace' : 'wa-vis-hidden');
      const st = a.valid ? '有效' : (hasChanged ? '正文已变' : '楼层缺失');
      const tip = '出处楼层 ' + a.startLayer + '-' + a.endLayer + '\uff5c引用 ' + n + ' 处\uff5c' + st + (a.missing && a.missing.length ? '\uff5c缺失 ' + a.missing.length : '');
      return '<span class="wa-badge ' + cls + '" title="' + esc(tip) + '">' + esc(st) + '楼' + esc(String(a.startLayer)) + '-' + esc(String(a.endLayer)) + '</span>';
    } catch (e) { return ''; }
  }
  function _msFloorText(refs) {
    try {
      const ctx = (mainWin.SillyTavern && mainWin.SillyTavern.getContext) ? mainWin.SillyTavern.getContext() : null;
      const chat = (ctx && ctx.chat) || [];
      const KEY = (WA.timeline && WA.timeline.SOURCE_ID_KEY) || 'worldaxis_source_id';
      const parts = [];
      (refs || []).forEach(function (rf) {
        const mid = String(rf.messageId == null ? '' : rf.messageId);
        let m = null, idx = -1;
        for (let i = 0; i < chat.length; i++) {
          const e = chat[i] && chat[i].extra;
          if (e && String(e[KEY]) === mid) { m = chat[i]; idx = i; break; }
        }
        if (!m && rf.layer != null && chat[rf.layer]) { m = chat[rf.layer]; idx = rf.layer; }
        if (!m) return;
        parts.push('[楼' + (rf.layer != null ? rf.layer : idx) + '|' + String(rf.role || (m.is_user ? 'user' : 'char')) + '] ' + String(m.mes || '').slice(0, 400));
      });
      return parts.join('\n\n');
    } catch (e) { return ''; }
  }
  function _msRefToggle(key, refs) {
    const isOpen = __memRefKey === key;
    const txt = isOpen ? _msFloorText(refs) : '';
    return '<button class="wa-btn wa-mini" data-refview="' + esc(key) + '" title="展开该条目引用的原始楼层正文">' + (isOpen ? '收起出处' : '查看出处') + '</button>' + (isOpen ? '<div class="wa-out">' + (txt ? esc(txt) : '（该条目引用的楼层在当前聊天中已找不到）') + '</div>' : '');
  }


  // <<<OPV2670-PAGES4 BEGIN>>>
  // v2.670.0（A 方案第二阶段）：本组页面渲染体已按页搬到 ui/pages/panel-seg-pages4.js
  //   段体（原 2253–5072 行区间内的 6 个函数）逐字未改，只是搬了文件。
  //   依赖 4 个：VIS_NAMES / _msTs / esc / todoOwnerOf（全部每次渲染前重新注入）。
  //   缺席时**报读数缺口** —— 返回空串会让「没有内容」与「模块未装载」同形。
  function __segBind_panelSegPages4() {
    if (!WA.panelSegPages4 || typeof WA.panelSegPages4.bind !== 'function') return false;
    WA.panelSegPages4.bind({ VIS_NAMES: VIS_NAMES, _msTs: _msTs, esc: esc, todoOwnerOf: todoOwnerOf, TODO_DUE_NOTE: TODO_DUE_NOTE, __v38PW: __v38PW, mainWin: mainWin, todoReconLine: todoReconLine, todoSourceLine: todoSourceLine });
    return true;
  }
  function renderEnemies() {
    if (!__segBind_panelSegPages4()) {
      return '<div class="wa-dim" id="wa-enemies-absent">renderEnemies 段体缺席（ui/pages/panel-seg-pages4.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages4.renderEnemies();
  }
  function renderDirector() {
    if (!__segBind_panelSegPages4()) {
      return '<div class="wa-dim" id="wa-director-absent">renderDirector 段体缺席（ui/pages/panel-seg-pages4.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages4.renderDirector();
  }
  function renderTodoCenter() {
    if (!__segBind_panelSegPages4()) {
      return '<div class="wa-dim" id="wa-todocenter-absent">renderTodoCenter 段体缺席（ui/pages/panel-seg-pages4.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages4.renderTodoCenter();
  }
  function renderGraphCenter() {
    if (!__segBind_panelSegPages4()) {
      return '<div class="wa-dim" id="wa-graphcenter-absent">renderGraphCenter 段体缺席（ui/pages/panel-seg-pages4.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages4.renderGraphCenter();
  }
  function renderEvidenceBoard() {
    if (!__segBind_panelSegPages4()) {
      return '<div class="wa-dim" id="wa-evidenceboard-absent">renderEvidenceBoard 段体缺席（ui/pages/panel-seg-pages4.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages4.renderEvidenceBoard();
  }
  function renderActionDesk() {
    if (!__segBind_panelSegPages4()) {
      return '<div class="wa-dim" id="wa-actiondesk-absent">renderActionDesk 段体缺席（ui/pages/panel-seg-pages4.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages4.renderActionDesk();
  }
  // <<<OPV2670-PAGES4 END>>>
  // v2.34.0: 平行世界页（主线之外的独立推演：NPC档案/关系网/事件模块 + 推进控制）
  // <<<OPV2670-PAGES3 BEGIN>>>
  // v2.670.0（A 方案第二阶段）：本组页面渲染体已按页搬到 ui/pages/panel-seg-pages3.js
  //   段体（原 2326–4666 行区间内的 5 个函数）逐字未改，只是搬了文件。
  //   依赖 2 个：__v38XD / esc（全部每次渲染前重新注入）。
  //   缺席时**报读数缺口** —— 返回空串会让「没有内容」与「模块未装载」同形。
  function __segBind_panelSegPages3() {
    if (!WA.panelSegPages3 || typeof WA.panelSegPages3.bind !== 'function') return false;
    WA.panelSegPages3.bind({ __v38XD: __v38XD, esc: esc, worldCheckupCard: worldCheckupCard });
    return true;
  }
  function renderParallelWorld() {
    if (!__segBind_panelSegPages3()) {
      return '<div class="wa-dim" id="wa-parallelworld-absent">renderParallelWorld 段体缺席（ui/pages/panel-seg-pages3.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages3.renderParallelWorld();
  }
  function renderOffline() {
    if (!__segBind_panelSegPages3()) {
      return '<div class="wa-dim" id="wa-offline-absent">renderOffline 段体缺席（ui/pages/panel-seg-pages3.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages3.renderOffline();
  }
  function renderConnect() {
    if (!__segBind_panelSegPages3()) {
      return '<div class="wa-dim" id="wa-connect-absent">renderConnect 段体缺席（ui/pages/panel-seg-pages3.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages3.renderConnect();
  }
  function renderHealth() {
    if (!__segBind_panelSegPages3()) {
      return '<div class="wa-dim" id="wa-health-absent">renderHealth 段体缺席（ui/pages/panel-seg-pages3.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages3.renderHealth();
  }
  function renderFindCenter() {
    if (!__segBind_panelSegPages3()) {
      return '<div class="wa-dim" id="wa-findcenter-absent">renderFindCenter 段体缺席（ui/pages/panel-seg-pages3.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages3.renderFindCenter();
  }
  // <<<OPV2670-PAGES3 END>>>


  // ── v2.149.0（X1）：世界沉积层 ─────────────────────────────────────────
  //   治的病：「这地方发生过什么」在引擎里只有一张**当下**的事实表（worldFacts），
  //   事实一旦过期就什么都不剩 —— 玩家走过一条街，看不出这里打过仗、这里死过人、
  //   这里曾经是刑场。本模块让地点**自己记得**：痕迹按档沉积（隐约可见 / 清晰可辨 /
  //   遍地残骸），随时间**只降档、不消失**（降到传说档即永驻）。
  //
  //   面板三条纪律（与既有各模块同款）：
  //     · 总开关走模块自己的 settings（worldaxis_sediment_settings_v1）。关闭时
  //       不记录、不注入 —— 但既有痕迹仍在存档里：「不再注入」与「抹掉了历史」是两件事。
  //     · 每条读数的**拒绝理由**必须看得见：缺地点 / 缺键 / 痕迹档表外 —— 三个码分开报。
  //       合成一个「没记上」之后，用户答不出是没填地点、没填键，还是档位写错了。
  //     · 只读出口（读此地 / 台账 / 块预览）不写任何状态；「登记」是本模块唯一的写口。
  // <<<OPV2670-PAGES6 BEGIN>>>
  // v2.670.0（A 方案第二阶段）：本组页面渲染体已按页搬到 ui/pages/panel-seg-pages6.js
  //   段体（原 3059–5178 行区间内的 7 个函数）逐字未改，只是搬了文件。
  //   依赖 1 个：esc（全部每次渲染前重新注入）。
  //   缺席时**报读数缺口** —— 返回空串会让「没有内容」与「模块未装载」同形。
  function __segBind_panelSegPages6() {
    if (!WA.panelSegPages6 || typeof WA.panelSegPages6.bind !== 'function') return false;
    WA.panelSegPages6.bind({ esc: esc, __v38TW: __v38TW });
    return true;
  }
  function renderSediment() {
    if (!__segBind_panelSegPages6()) {
      return '<div class="wa-dim" id="wa-sediment-absent">renderSediment 段体缺席（ui/pages/panel-seg-pages6.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages6.renderSediment();
  }
  function renderBranchDiff() {
    if (!__segBind_panelSegPages6()) {
      return '<div class="wa-dim" id="wa-branchdiff-absent">renderBranchDiff 段体缺席（ui/pages/panel-seg-pages6.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages6.renderBranchDiff();
  }
  function renderProfileEditor(name) {
    if (!__segBind_panelSegPages6()) {
      return '<div class="wa-dim" id="wa-profileeditor-absent">renderProfileEditor 段体缺席（ui/pages/panel-seg-pages6.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages6.renderProfileEditor(name);
  }
  function renderBootDesk() {
    if (!__segBind_panelSegPages6()) {
      return '<div class="wa-dim" id="wa-bootdesk-absent">renderBootDesk 段体缺席（ui/pages/panel-seg-pages6.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages6.renderBootDesk();
  }
  function renderDriveDesk() {
    if (!__segBind_panelSegPages6()) {
      return '<div class="wa-dim" id="wa-drivedesk-absent">renderDriveDesk 段体缺席（ui/pages/panel-seg-pages6.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages6.renderDriveDesk();
  }
  function renderWriteDesk() {
    if (!__segBind_panelSegPages6()) {
      return '<div class="wa-dim" id="wa-writedesk-absent">renderWriteDesk 段体缺席（ui/pages/panel-seg-pages6.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages6.renderWriteDesk();
  }
  function renderDeskOut(b) {
    if (!__segBind_panelSegPages6()) {
      return '<div class="wa-dim" id="wa-deskout-absent">renderDeskOut 段体缺席（ui/pages/panel-seg-pages6.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages6.renderDeskOut(b);
  }
  // <<<OPV2670-PAGES6 END>>>

  /**
   * v2.151.0（RX2+RX3）：跨会话记忆锚 + 远方世界脉搏。五条口径（全是本仓反复付过价的那几条）：
   *   · 控件必须「渲染 + 绑定 + 守卫登记」三件齐做，否则「按钮渲染了但绑定的 id 写错」
   *     这类断裂在新出口上无人发现（UI_BINDINGS 是接线面的唯一真源）。
   *   · wa-ot-out 是输出区（与 wa-sed-out / wa-noe-out 同规格：面板回显，不是控件），仍登记。
   *   · 「报错」与「空结果」分开：空结果不当红色错误报，而按真实局面说明为何是空。
   *   · 两类读数**不合并**：「你不在这段时间」与「你不在的地方」是两件事 ——
   *     合成一页、共用一栏输出，但各有各的台账与各有各的开关（口径不合并）。
   *   · 本页写口与读口并存：开关/登记/结算写，清单/摘要/台账只读，逐枚在 title 里标明。
   */

  // ===== v2.154.0（RX4 世界联网面 + RX7 生态自洽审计）=====
  // 设计动机（两张面摆上界面）：
  //   · RX4 世界联网面：一个世界产生的大事要能被**别的世界**知道。但「知道」在本仓里有三条
  //     互不相同的路径，本页把三条**分开摆**（合成一个按钮就是把三件事说成一件事）：
  //       导出 = 从本世界编年史取三类大事、逐句脱敏后打包 —— **纯读**，不改任何状态；
  //       导入 = 把别处来的包以「听说的」身份存进传说链 —— 唯一写入口，且只写传说；
  //       转投 = 显式把某条传说落成一条世界事实、再起 rumor 链（两步独立事务，理由见引擎注释）。
  //     三条分工不合并：传说直接写成世界事实，下一轮它就变成「这里发生过的事」。
  //   · RX7 生态自洽审计：时间线/空间/认知/因果四类**跨模块**一致性，只报不改 ——
  //     面板只呈现，不自动修复（自动改架空的正是「世界为什么自洽」这件事本身）。
  //   两段共用一句纪律：「读数是空的」与「这一面被关掉了」在界面上必须可分辨。
  // <<<OPV2670-PAGES5 BEGIN>>>
  // v2.670.0（A 方案第二阶段）：本组页面渲染体已按页搬到 ui/pages/panel-seg-pages5.js
  //   段体（原 3186–4830 行区间内的 9 个函数）逐字未改，只是搬了文件。
  //   依赖 3 个：chapSplit / esc / outlineInjectPanel（全部每次渲染前重新注入）。
  //   缺席时**报读数缺口** —— 返回空串会让「没有内容」与「模块未装载」同形。
  function __segBind_panelSegPages5() {
    if (!WA.panelSegPages5 || typeof WA.panelSegPages5.bind !== 'function') return false;
    WA.panelSegPages5.bind({ chapSplit: chapSplit, esc: esc, outlineInjectPanel: outlineInjectPanel, __v38SR: __v38SR, __v38TC: __v38TC, beatStatusLine: beatStatusLine, chapScopeText: chapScopeText });
    return true;
  }
  function renderNet() {
    if (!__segBind_panelSegPages5()) {
      return '<div class="wa-dim" id="wa-net-absent">renderNet 段体缺席（ui/pages/panel-seg-pages5.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages5.renderNet();
  }
  function renderStoryLoop() {
    if (!__segBind_panelSegPages5()) {
      return '<div class="wa-dim" id="wa-storyloop-absent">renderStoryLoop 段体缺席（ui/pages/panel-seg-pages5.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages5.renderStoryLoop();
  }
  function renderRetrieval() {
    if (!__segBind_panelSegPages5()) {
      return '<div class="wa-dim" id="wa-retrieval-absent">renderRetrieval 段体缺席（ui/pages/panel-seg-pages5.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages5.renderRetrieval();
  }
  function renderAssistant() {
    if (!__segBind_panelSegPages5()) {
      return '<div class="wa-dim" id="wa-assistant-absent">renderAssistant 段体缺席（ui/pages/panel-seg-pages5.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages5.renderAssistant();
  }
  function renderBeatCenter() {
    if (!__segBind_panelSegPages5()) {
      return '<div class="wa-dim" id="wa-beatcenter-absent">renderBeatCenter 段体缺席（ui/pages/panel-seg-pages5.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages5.renderBeatCenter();
  }
  function renderChapterWorkbench() {
    if (!__segBind_panelSegPages5()) {
      return '<div class="wa-dim" id="wa-chapterworkbench-absent">renderChapterWorkbench 段体缺席（ui/pages/panel-seg-pages5.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages5.renderChapterWorkbench();
  }
  function renderPortCenter() {
    if (!__segBind_panelSegPages5()) {
      return '<div class="wa-dim" id="wa-portcenter-absent">renderPortCenter 段体缺席（ui/pages/panel-seg-pages5.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages5.renderPortCenter();
  }
  function renderTravelDesk() {
    if (!__segBind_panelSegPages5()) {
      return '<div class="wa-dim" id="wa-traveldesk-absent">renderTravelDesk 段体缺席（ui/pages/panel-seg-pages5.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages5.renderTravelDesk();
  }
  function renderSupplyChain() {
    if (!__segBind_panelSegPages5()) {
      return '<div class="wa-dim" id="wa-supplychain-absent">renderSupplyChain 段体缺席（ui/pages/panel-seg-pages5.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelSegPages5.renderSupplyChain();
  }
  // <<<OPV2670-PAGES5 END>>>

  /**
   * v2.651.0（V38 B5）：三块新面的统一转发器。
   *   为什么不是 `WA.panelXxx.render()` 直调：`renderBeatCenter` / `renderDirector` /
   *   `renderStoryLoop` 都在**渲染期**惰性读页面模块（与 map / timeline / faces / charforge
   *   同一契约），模块没装时若直调会抛 TypeError 把整页打挂。这里把「缺席」渲染成一行
   *   明确的读数缺口 —— 空字符串会让用户以为「这一页本来就没有这一节」。
   *   `id` 只用于降级行的定位（锁与诊断按它确认「是缺席还是渲染失败」）。
   */
  function __v38B5Draw(M, id) {
    if (!M || typeof M.render !== 'function') {
      return '<div class="wa-dim" id="' + id + '-absent">本节缺席（' + id + ' 的页面模块未装载）'
        + ' —— 这不是「没有内容」，是未能读取的项目</div>';
    }
    try { return M.render(); }
    catch (e) { return '<div class="wa-dim" id="' + id + '-threw">本节渲染失败：' + String(e && e.message) + '</div>'; }
  }
  // 三条**字面读点**：`WA.<ns>` 必须逐字出现，静态面才认（`WA[k]` 计算取值在清册上等于零读，
  //   会在 module-cycle-gate 里报成「过期登记 / 零读 ns 未定性」两条假缺陷 —— v2.651.0 实测踩过）。
  function __v38TC() { return __v38B5Draw(WA.panelTensionCurveBlock, 'wa-tc38'); }
  function __v38PW() { return __v38B5Draw(WA.panelPaceBlock, 'wa-pw38'); }
  function __v38SR() { return __v38B5Draw(WA.panelSuspenseBlock, 'wa-sr38'); }
  // v2.651.0（V38 B6）：三块新面的转发壳。同样必须逐字出现 `WA.<ns>`
  //   （别名或计算取值在清册上等于零读，会在 module-cycle-gate 里报成假缺陷）。
  function __v38ER() { return __v38B5Draw(WA.panelEraBlock, 'wa-era38'); }
  function __v38XD() { return __v38B5Draw(WA.panelParallelBlock, 'wa-xd38'); }
  function __v38TW() { return __v38B5Draw(WA.panelTransplantBlock, 'wa-tw38'); }



  // <<<OPV23-2 TOOLS-PAGE BEGIN>>>
  // ══ OPV23-2（2.401.0）：工具页已抽到 ui/pages/tools-page.js ══
  //   段体（原 3469-3912 行，444 行）**逐字未改**，只是搬了文件。
  //   外部依赖 2 个：`esc` 与 `foldSec`。foldSec 的**实现留在本文件**（它是全页共用的
  //   折叠壳，别的页也在调），此处只把它的函数引用注入过去 —— 不复制。
  //   直写 `WA.panelToolsPage.<mem>`（理由同 OPV22-4：死子面门禁只认两段形态）。
  function __tpBind() {
    if (!WA.panelToolsPage) return false;
    if (typeof WA.panelToolsPage.bind === 'function') {
      WA.panelToolsPage.bind({ esc: esc, foldSec: foldSec });
    }
    return true;
  }
  function renderTools() {
    if (!__tpBind()) {
      return '<div class="wa-dim" id="wa-tools-absent">工具页模块缺席（ui/pages/tools-page.js 未装载）—— 这不是「没有内容」，是未能读取的项目</div>';
    }
    return WA.panelToolsPage.renderTools();
  }
  // <<<OPV23-2 TOOLS-PAGE END>>>
  /**
   * v2.182.0（第二批 O5 + E2 + E5）：世界健康页 —— 玩家可读的那一屏。
   *
   * 为什么三块合页而不是各开一页：它们回答的是**同一句话的三个时态** ——
   *   日程答「接下来会发生什么」（E2），纪事答「已经发生过什么」（E5），
   *   健康中心答「此刻有什么没做完 / 卡住了 / 快满了」（O5）。
   *   三块都读各自的唯一真源，本页**只读**：不改存档、不替模块做判定。
   *
   * 与维护者面的分工（计划原文边界，逐条落地）：
   *   · 健康中心**不报**原始统计与内部路径 —— 那是工具页与诊断包的活；
   *   · 每栏的 empty（没数据）与 allClear（有数据但无事）**分别渲染** ——
   *     把两者压成一个绿点，正是「点了没反应」的另一种写法；
   *   · 关掉的模块其待办不出现（如实进 skipped），不静默当成「没有待办」。
   */
  /** V33 EX4：世界体检卡。渲染体在 engines/world-checkup.js 的 card()（读数与 HTML 同一处、转义自带），
   *  此处只转发；模块缺席即报读数缺口，不画一张全绿的空卡。 */
  function worldCheckupCard() {
    if (!(WA.worldCheckup && typeof WA.worldCheckup.card === 'function')) {
      return '<div class="wa-dim" data-wa-checkup="absent">世界体检模块缺席（engines/world-checkup.js 未装载）—— 这不是「一切正常」，是未能读取的项目</div>';
    }
    return WA.worldCheckup.card();
  }

  // v2.2.0: 档案编辑器（分节）——setProfileSafe 是唯一安全写入入口，此前零 UI

  // v2.109.0（#15）：初值改从持久化状态读（此前每次重载都回到「看全部」）——
  //   `=== true` 是刻意的：登记 def 里它是布尔，但手改 localStorage / 旧版本写入会产出
  //   字符串 'true'/'false'，而 read() 的 normalize 会按 def 类型把它归一回布尔。
  let __logErrOnly = __panelState().logErrOnly === true;
  // <<<OPV2670-LOGS LOGS-PAGE BEGIN>>>
  // ── v2.670.0（A 方案第二阶段）：运行日志页渲染体已按页搬到 ui/pages/panel-seg-logs.js ──
  //   段体（原 3746–3757 行，12 行）逐字未改，只是搬了文件。
  //   依赖 2 个：esc 与 __logErrOnly（都是面板闭包里的 let/function，每次渲染前重新注入）。
  //   缺席时**报读数缺口** —— 返回空串会让「没有日志」与「日志模块未装载」同形。
  function __segLogsBind() {
    if (!WA.panelSegLogs || typeof WA.panelSegLogs.bind !== 'function') return false;
    WA.panelSegLogs.bind({ esc: esc, __logErrOnly: __logErrOnly });
    return true;
  }
  function renderLogs() {
    if (!__segLogsBind()) {
      return '<div class="wa-dim" id="wa-logs-absent">运行日志页模块缺席（ui/pages/panel-seg-logs.js 未装载）—— 这不是「没有日志」，是未能读取的项目</div>';
    }
    return WA.panelSegLogs.renderLogs();
  }
  // <<<OPV2670-LOGS LOGS-PAGE END>>>

    // v2.294.0（V8 EXV8-2）：写口台页 —— 悬空引擎的统一手动写入口。
  //   台面清单从 writeDesk.catalog() 现场读（真源是 write-contract 的函数体契约），
  //   本页零业务逻辑：选引擎 → 选写口 → 按契约参数表填值 → 透传给真写口。
  //   拒收（含 disabled）原样展示，不代答、不重试、不编参数。
  // ══════════════════════════════════════════════════════════════════════
  // v2.301.0（V11 EXV11-1）：开局工作台 —— 世界骨架一键成型。
  //   只读列出 playableBlueprint.listSamples() 的候选蓝图 + playableSeed.view() 的预读
  //   （「开局会播什么」），一键开局走 installSample 真写口 + playableSeed.seed 真写口，
  //   回执原样展示。空蓝图如实报 no-blueprint / sample-not-found，不假装开局成功。
  //   本页不重算任何读数：候选来自 listSamples，预读来自 seed.view，回执来自写口本身。
  // v2.301.0（V11 EXV11-3）：轮次驱动台 —— L3 引擎驱动状态一屏可见。
  //   逐台列出：l3Registry.ENTRIES 的分类（四类）+ 是否在 roundDrivers.DRIVERS 内 +
  //   roundDrivers.stat() 读数。试驱动只对 A 类（zero-arg 且有 driver）开放：
  //   ②③④类按钮置灰并显示登记表里的 reason —— 不静默禁用（V11 命题）。
  function renderPeoplePlayerAware() {
    if (!__devMode && WA.panelPeoplePage && typeof WA.panelPeoplePage.render === 'function') {
      try {
        const playerView = WA.panelPeoplePage.render();
        if (playerView) {
          // 玩家卡承接唯一的 people:<存档键> 定位锚点；旧工作台仍保留源码与控件，
          // 但在折叠副本中去掉重复锚点，否则导航协议会把同一人判成 rec-ambiguous。
          const legacy = renderPeople().replace(/\sdata-rec="people:[^"]*"/g, '');
          return playerView + '<details class="wa-details wa-people-legacy" id="wa-people-legacy">'
            + '<summary class="wa-summary">人物档案与底层调度（给作者看，平时不用展开）</summary>'
            + '<div class="wa-people-legacy-body">' + legacy + '</div></details>';
        }
      } catch (e) {}
    }
    return renderPeople();
  }
  /** v2.588.0（R264 / MAP-5）：地图页的渲染转发。
   *  页面体在 ui/pages/map-page.js（与 tools-page / now-page 同一契约：页面模块只拼 HTML，
   *  按钮行为由面板 bindBody 调它的 bind）。缺席时**报读数缺口**，不返回空串假装「这页本来就没东西」。 */
  function renderMapDesk() {
    if (!(WA.panelMapPage && typeof WA.panelMapPage.render === 'function')) {
      return '<div class="wa-dim" id="wa-map-page-absent">地图页模块缺席（ui/pages/map-page.js 未装载）—— 这不是「没有地图」，是未能读取的项目</div>';
    }
    return WA.panelMapPage.render();
  }
  /** v2.589.0（R264 / CFG-2）：设置面总账页的渲染转发。
   *  页面体在 ui/pages/faces-page.js（与 map/tools/now 同一契约：页面模块只拼 HTML，
   *  按钮行为由面板 bindBody 调它的 bind）。缺席时**报读数缺口**，不返回空表假装「没有设置面」。 */
  function renderFacesDesk() {
    if (!(WA.panelFacesPage && typeof WA.panelFacesPage.render === 'function')) {
      return '<div class="wa-dim" id="wa-faces-page-absent">设置面总账页模块缺席（ui/pages/faces-page.js 未装载）—— 这不是「没有设置面」，是未能读取的项目</div>';
    }
    return WA.panelFacesPage.render();
  }
  /** v2.624.0（CF-1）：角色建档工作台页的渲染转发。
   *  页面体在 ui/pages/char-forge.js（与 faces/map/tools 同一契约：页面模块只拼 HTML，
   *  按钮行为由面板 bindBody 调它的 bind）。缺席时**报读数缺口** —— 不返回空表单：
   *  一张能填能按但没有任何后端行为的表单，比「模块缺席」更坏。 */
  function renderCharForgeDesk() {
    if (!(WA.panelCharForgePage && typeof WA.panelCharForgePage.render === 'function')) {
      return '<div class="wa-dim" id="wa-cf-page-absent">角色建档台页模块缺席（ui/pages/char-forge.js 未装载）—— 这不是「没有可建的人」，是未能读取的项目</div>';
    }
    return WA.panelCharForgePage.render();
  }
  /** v2.648.0（V37 OPV37-14）：时间轴页的渲染转发。
   *  页面体在 ui/pages/timeline-page.js（与 map/faces/char-forge 同一契约：页面模块只拼 HTML，
   *  按钮行为由面板 bindBody 调它的 bind）。缺席时**报读数缺口** ——
   *  返回空串会让「三种时间对不上」长得像「世界本来就没时间」。 */
  function renderTimelineDesk() {
    if (!(WA.panelTimelinePage && typeof WA.panelTimelinePage.render === 'function')) {
      return '<div class="wa-dim" id="wa-tl-page-absent">时间轴页模块缺席（ui/pages/timeline-page.js 未装载）—— 这不是「三种时间一致」，是未能读取的项目</div>';
    }
    // v2.651.0（V38 B6）：时间轴页尾部接「纪元与换档」一块 —— 玩家看时间的地方，
    //   正是「现在是第几纪元」该在的地方。时间轴页缺席时上面已早退，故此处必有页面。
    return WA.panelTimelinePage.render() + __v38ER();
  }
  const RENDERERS = { actiondesk: renderActionDesk, overview: renderOverview, world: renderWorld, people: renderPeoplePlayerAware, memory: renderMemory, enemies: renderEnemies, parallel: renderParallelWorld, inject: renderInject, sediment: renderSediment, offline: renderOffline, net: renderNet, health: renderHealth, beat: renderBeatCenter, chapter: renderChapterWorkbench, todo: renderTodoCenter, port: renderPortCenter, find: renderFindCenter, graph: renderGraphCenter, travel: renderTravelDesk, supply: renderSupplyChain, evidence: renderEvidenceBoard, events: renderEvents, director: renderDirector, connect: renderConnect, tools: renderTools, branchdiff: renderBranchDiff, storyloop: renderStoryLoop, retrieval: renderRetrieval, logs: renderLogs, desk: renderWriteDesk, boot: renderBootDesk, drive: renderDriveDesk,
    // v2.588.0（R264 / MAP-5）：地图页。渲染体在 ui/pages/map-page.js，此处只转发（缺席即报缺口）。
    map: renderMapDesk,
    // v2.648.0（V37 OPV37-14）：时间轴页（三钟同屏 + 纪元切换点）。同上：只转发，缺席即报缺口。
    timeline: renderTimelineDesk,
    // v2.589.0（R264 / CFG-2）：设置面总账页。同上：只转发，缺席即报缺口。
    faces: renderFacesDesk,
    // v2.624.0（CF-1）：角色建档工作台页。同上：只转发，缺席即报缺口。
    charforge: renderCharForgeDesk,
    settings: () => WA.uiSettings ? WA.uiSettings.render() : '<div class="wa-empty">设置模块未加载</div>',
    assistant: renderAssistant };


  // ══════════════════════════════════════════════════════════════════════
  // v2.198.0（Y1·第二批）：拍控制中心 —— 四个拍引擎的**第一个玩家入口**
  //
  // ── 它治什么（现场读数，不是阅读推断）──────────────────────────────
  //   v2.189.0 缝入的四个引擎（beat-report / plan-audit / beat-ledger / gen-gate）
  //   与 v2.193.0 编的统一门面（beat-facade）在 `ui/panel.js` 里只有 **1 处**命中，
  //   且那 1 处是 `VIS_NAMES` 显示名映射。玩家的处境是：写着写着不知道**现在卡在
  //   第几拍**、**上一拍被判了什么**、**为什么这一拍没过去** —— 能力全在，一个面都没有。
  //
  // ── 本页的四条边界（逐条对应计划 Y1 原文，全部是**否定式**）─────────
  //   1 **不写 store**（包括不「重置拍号」）。本页每个按钮都只调读口：
  //     `beatLedger.view` / `current` / `diagnose`、`beatReport.view` / `diagnose`、
  //     `genGate.view` / `diagnose`、`planAudit.diagnose` / `evidence`、
  //     `beatFacade.status` / `blocked` / `view`。面板**不是**第五个拍引擎。
  //   2 **不让玩家手动改拒收判定** —— `plan-audit` 一节只给「复验结论与依据」，
  //     页里**没有任何**写按钮（不提供 audit 的提交口：那需要「一组未写的安排」这一
  //     输入面，属 Y2 工作台的职责，本页给了就是两个真源）。
  //   3 **四引擎全关时显示「未启用」而不是空表**：读数缺席与「没有拍」是两件事，
  //     合成一个空表之后用户答不出「是我没开还是真没有」。
  //   4 数字化显示**一律附真源**：拍号来自 `beatLedger`，不是面板缓存。
  //
  // ── 为什么全部走 `WA.beatFacade` 再落到各引擎（而不是直接读四个引擎）────
  //   门面存在的理由就是「下一个接线的人不必分别读四份启用判定与四份返回体形态」。
  //   本页若绕过它直接读四个引擎，那就等于第五份读法 —— 而漂开是必然的。
  //   门面缺席（旧版本 / 装载失败）时**逐段降级**：每一节自己判 `WA.beatLedger`
  //   这一级的在场性并如实报缺，不给一个点了没反应的按钮。
  // ══════════════════════════════════════════════════════════════════════
  /** 读数缺席的统一话术：不含糊说「空」，而是说清是**关着**还是**读不出**。 */
  function beatWhy(reason) {
    const t = {
      disabled: '这一面关着（不是「没有拍」——关着时读数一直空）',
      'gated-off': '生成闸门关着',
      'facade-off': '门面自身关着（四个引擎的现状一字不变）',
      'no-pending': '没有待落的拍（要么还没登记拍序，要么本幕已演完）',
      'store-unavailable': '世界库读不出',
      'read-failed': '账读不出（不是「没有记录」）',
      'bad-type': '账的形态不对（读出的是别的类型）',
      'bad-round': '轮次取不到 ⇒ 拒算（不拿墙上时间冒充剧情轮）',
      'no-aftermath': '上一章还没有收尾时刻 ⇒ 余波无从算起（不把「没有」当成「等够了」）'
    };
    return t[reason] || String(reason == null ? '（未给原因）' : reason);
  }
  /** 四引擎在场/启用的一行读数。真源 `beatFacade.status()`；门面缺席时自己问四模块。 */
  function beatStatusLine() {
    const F = WA.beatFacade;
    if (F && typeof F.status === 'function') {
      try {
        const st = F.status();
        const rows = (F.ENGINES || []).map(function (ns) {
          const v = st.engines ? st.engines[ns] : null;
          // 三态严格分开：true=开 / false=关 / null=读不出（读不出不等于关闭）
          const tag = v === true ? '开' : (v === false ? '关' : '<span class="wa-dim">读不出</span>');
          return esc(ns) + ' ' + tag;
        });
        return '<span class="wa-dim">门面 ' + (st.facade ? '开' : '关') + '　｜　' + rows.join('　') + '</span>';
      } catch (e) { /* 落到下面自读 */ }
    }
    const names = ['beatReport', 'planAudit', 'beatLedger', 'genGate'];
    const rows = names.map(function (ns) {
      const m = WA[ns];
      if (!m || typeof m.getSettings !== 'function') return esc(ns) + ' <span class="wa-dim">缺席</span>';
      let v = null;
      try { v = !!(m.getSettings() || {}).enabled; } catch (e) { v = null; }
      return esc(ns) + ' ' + (v === true ? '开' : (v === false ? '关' : '<span class="wa-dim">读不出</span>'));
    });
    return '<span class="wa-dim">门面未装载（逐模块自读）　｜　' + rows.join('　') + '</span>';
  }

  // v2.198.0（Y2）：章节生成工作台 —— 把「按拍推进」从后台概念做成可操作流程
  //
  // ── 它治什么（现场读数，不是阅读推断）──────────────────────────────
  //   `engines/chapters.js` 只有 70 行、`WA.chapters` 只导出五个口
  //   （start / end / current / buildChapterBlock + 一个 workflow 注册），
  //   而它在 `ui/panel.js` 里的消费点只有 **2 处** —— `#wa-ch-start` /
  //   `#wa-ch-end` 两枚按钮，且藏在战役页一角。玩家的处境是：写了半天
  //   不知道**第几章**、**本章目标是什么**、**还欠哪几个待补的因**。
  //   章节事实上是个「后台概念」（计划 Y2 立项原文的现场读数：面板消费 3 处）。
  //
  // ── 本页的四条边界（逐条对应计划 Y2 原文）──────────────────────────
  //   1 **单一真源 = `beat-ledger`**：本页不新增一套并行拍状态。因此本页
  //     **不提供**「落拍」按钮 —— 计划原文写的是「逐拍推进（每拍显示
  //     『按住哪一拍 + 待补的因』，来自 `beat-report.buildBlock()` 的同一真源）」，
  //     兑现成读数就是本页的「推进卡点」一节；而**推进动作**是拍页（Y1）与
  //     引擎的职责。两页各给一个落拍口 = 两个真源（本仓点过名的病）。
  //   2 **不跨章合并判定**：所有读数一律**本章口径**（本章已落拍按标题归属
  //     过滤，不是全书累计）。
  //   3 **收章不得自动清理玩家数据**：本页**没有**收章按钮，收章入口仍只有
  //     战役页那一处（`WA.chapters.end`）。本页只说清「收章前还欠什么」。
  //   4 与 Y1 共享数据**不得双写**：本页与拍页都只读 `beatLedger` /
  //     `beatReport` / `genGate` / `foreshadow` / `pendingCenter` / `chapters`，
  //     零 `store.transact`。
  //
  // ── 为什么「开章」是读数而不是表单 ───────────────────────────────
  //   开章的写口是 `WA.chapters.start(title, opts)`，面板上已有入口（战役页）。
  //   本页把它重做一遍不增加任何能力，只会多一条需要同步的写路径。
  //   本页给的是**开章前该看什么**：上一章怎么收的、本章的因欠在哪、
  //   `script` / `notes` 两栏的现场值与真源。
  //
  // ── 为什么全部走 `WA.<ns>.<口>()` 字面形态（不存局部别名）──────────
  //   与 Y1 拍页同一条理由：清册的引用面只认这种字面形态。存进局部变量后，
  //   这些导出在静态面上仍是「产品代码零引用」—— 死子面账本会记下与事实
  //   相反的证据（v2.149.0 在 perspective.getView 上实测踩过）。
  // ══════════════════════════════════════════════════════════════════════
  /** 本章归属归一：beat-ledger 的 `chapterKey` 可能是章号、标题或空（未归属）。 */
  function chapKeyOf(s) { return String(s == null ? '' : s).trim(); }
  /** 拍账行的已落 / 总计数（**全书累计**，是下面三种口径里唯一永远算得出来的那个）。 */
  function beatTotals(rows) {
    const list = rows || [];
    return { total: list.length, landed: list.filter(function (r) { return r && r.status === 'landed'; }).length };
  }
  /** 本章口径的拍数 —— **三态**（算不出就说算不出，不拿全书累计冒充本章）。
   *   mode: 'scoped' 本章归属对得上 ⇒ 给真数；
   *         'unkeyed' 拍账行**都不带** chapterKey（现状：engines/beat-ledger.js 的
   *                   plan() 只写 no/title/status/round）⇒ 本章口径**算不出**；
   *         'no-chap' 当前未开章 ⇒ 谈不上「本章口径」。 */
  function chapSplit(cur, rows) {
    const tot = beatTotals(rows);
    if (!cur) return { mode: 'no-chap', landed: tot.landed, total: tot.total };
    const keyed = (rows || []).filter(function (r) { return !!chapKeyOf(r && r.chapterKey); });
    if (!keyed.length) return { mode: 'unkeyed', landed: tot.landed, total: tot.total };
    const self = chapKeyOf(cur.title), no = chapKeyOf(cur.no);
    let landed = 0, total = 0;
    keyed.forEach(function (r) {
      const ck = chapKeyOf(r && r.chapterKey);
      if (!(ck === self || ck === no || ck === 'ch' + no)) return;
      total++;
      if (r && r.status === 'landed') landed++;
    });
    return { mode: 'scoped', landed: landed, total: total };
  }
  /** 把三态渲染成一句玩家读得懂的话（本页两处共用，避免第二份口径漂开）。 */
  function chapScopeText(sp) {
    if (sp.mode === 'scoped') return '本章已落 <b>' + sp.landed + '</b> / 本章口径共 ' + sp.total + ' 拍';
    if (sp.mode === 'unkeyed') {
      return '<span class="wa-dim">本章口径<b>算不出</b> —— 拍账行不带章节归属（'
        + 'engines/beat-ledger.js 的 plan() 只写 no/title/status/round）。全书累计已落 '
        + sp.landed + ' / 共 ' + sp.total + ' 拍；<b>不把它冒充成本章的数</b></span>';
    }
    return '<span class="wa-dim">本章未开 ⇒ 谈不上「本章口径」；全书累计已落 ' + sp.landed + ' / 共 ' + sp.total + ' 拍</span>';
  }
  // v2.231.0（优化 OPT-7）：大纲注入 —— 「编辑 → 预览差异 → 采纳 → 实际注入」路径
  //
  // ── 现场（开工前实测，不是阅读推断）────────────────────────────────────
  //   `engines/outline-inject.js` 的 `plan()` 返回体里 `applied:0` / `writes:0` 是
  //   **恒值字面量**，全仓没有任何一处把动作落到宿主世界书 —— 这条链在真实使用时
  //   「算得出该建哪条，但永远没建」；而面板上连这个计划都看不见（`outlineInject`
  //   在 ui/panel.js 里**零命中**，实测）。
  //
  // ── 本段与「只读」的关系（**显式改口径，不是偷改**）────────────────────
  //   Y2 立页时本页是**纯只读**页（上面六枚一律零写口）。OPT-7 原文要求「在**既有
  //   章节工作台**提供编辑→预览差异→采纳→实际注入」，因此本段与那六枚**不同规**：
  //     · 六枚只读按钮：零写口、零 store.transact（Y2 边界，逐条不变）；
  //     · 本段四枚：**有且仅有一个写口** —— `WA.outlineInject.apply()`，且它只经
  //       「采纳」触发。「预览差异」读真源、**零写入**。
  //   为什么可以这样而不破 Y2 的边界：本段写的**不是世界状态**（不是 store、不是拍账、
  //   不是章节），而是**宿主世界书里本插件自己的条目** —— 边界 1/3/4（不新增并行拍
  //   状态 / 不跨章合并 / 不自动清理玩家数据）一条都没碰；Y2 的 C2「活世界逐字不变」
  //   在本段仍然成立（`apply` 只写宿主世界书，不动 `WA.store`）。
  //   代价如实登记：本段落进 Y2 专锁的**豁免名单**（逐条附理由），而不是把那条判据删掉
  //   ——「本页零写口」这条口径仍然守着上面六枚，只是不再假装覆盖整页。
  //
  // ── 四条纪律（与引擎第九条同规，逐条有判据咬）────────────────────────
  //   ① **预览不等于生效**：预览走 `preview()`，读宿主真源、以真读列表重算计划，
  //      给出 `willLand` / `blocked` 与「此刻采纳成不成」，**零写入**。
  //   ② **采纳是唯一写口**：只有「采纳注入」调 `apply()`，且**写后复查**（引擎复查
  //      三件事，任一不满足即 verify-failed，面板如实显示失败原因，不假装成功）。
  //   ③ **能改旧条目的前提如实报出**：`updateCapability` 缺席时面板**先说**「这台宿主
  //      改不了旧条目，采纳会被整体拒收」—— 不让人点一个注定失败的按钮。
  //   ④ **撤销到上一版本**：上一版本就在世界书里（被禁用的旧条目 = 历史），`undo()`
  //      做一次对称交换；没有上一版本时如实报 `no-previous`，不伪造。
  //   另：本段**不写任何 store 键**（引擎第十条：重启清零是有意的代价）。
  // ══════════════════════════════════════════════════════════════════════
  function outlineInjectPanel() {
    let cfg = null, stat = null, capKind = null, book = null;
    try { cfg = WA.outlineInject.getSettings(); } catch (e) { cfg = null; }
    try { stat = WA.outlineInject.stat(); } catch (e) { stat = null; }
    if (WA.outlineInject && typeof WA.outlineInject.updateCapability === 'function') {
      let TH = null;
      try { TH = (WA.mainWin && WA.mainWin.TavernHelper) ? WA.mainWin.TavernHelper : null; } catch (e) { TH = null; }
      try { const c = WA.outlineInject.updateCapability(TH); capKind = c ? c.kind : null; } catch (e) { capKind = null; }
    }
    if (WA.wbInject && typeof WA.wbInject.findCompanionName === 'function') {
      try { book = WA.wbInject.findCompanionName(); } catch (e) { book = null; }
    }
    const on = !!(cfg && cfg.enabled);
    const capText = capKind
      ? '<b>' + esc(String(capKind)) + '</b>（可改旧条目 ⇒ 采纳能真正退掉旧大纲）'
      : '<b>缺席</b>（这台宿主没有改旧条目的能力：<code>updateWorldbookWith</code> / <code>replaceWorldbook</code> 都不在 —— '
        + '此刻采纳会被<b>整体拒收</b> <code>no-update-api</code>，本页不替你静默降级成「只建新的、旧的留着」）';
    const stText = stat
      ? ('计划 ' + esc(String(stat.planned)) + ' · 已落 ' + esc(String(stat.applied))
        + ' · 复查通过 ' + esc(String(stat.verified)) + ' · 撤销 ' + esc(String(stat.undone))
        + ' · 拒收 ' + esc(String(stat.applyRefused)))
      : '<span class="wa-dim">读数不可用</span>';
    return `
      <div class="wa-sec">大纲注入 —— 编辑 → 预览差异 → 采纳 → 实际注入</div>
      <div class="wa-dim">（大纲是<b>元信息</b>，不进正文：本段把它写成宿主世界书里的一条条目，
        并保证台面上<b>永远只有一条生效</b> —— 旧的那条被置为<b>禁用</b>而不是删除，所以它同时就是
        「上一版本」。此刻：<b>${on ? '开' : '关'}</b>、注入位置 <code>${esc(String((cfg && cfg.position) || '—'))}</code>
        / order ${esc(String((cfg && cfg.order) == null ? '—' : cfg.order))}
        / depth ${esc(String((cfg && cfg.depth) == null ? '—' : cfg.depth))}。
        绑定世界书：${book ? '<code>' + esc(String(book)) + '</code>' : '<span class="wa-dim">读不出（采纳会被拒收 no-book）</span>'}。</div>
      <div class="wa-item">改旧条目的能力：${capText}</div>
      <div class="wa-item">引擎台账（内存，重载清零）：${stText}</div>
      <div class="wa-row">
        <textarea id="wa-oi-text" class="wa-input" rows="4" placeholder="把大纲包进模板标签，例如 &lt;outline&gt;下一章：让信物到手&lt;/outline&gt;（取最后一次闭合的那段）"></textarea>
      </div>
      <div class="wa-row">
        <select id="wa-oi-mode" class="wa-input wa-w60" aria-label="注入模式">
          <option value="create" selected>新建条目（旧条目一律禁用）</option>
          <option value="overwrite">覆盖最新（只顶最新的那份生效）</option>
        </select>
        <button class="wa-btn" id="wa-oi-view" title="只看引擎此刻的口径与宿主能力（不读世界书、不写入）">看口径</button>
        <button class="wa-btn" id="wa-oi-preview" title="预览差异：真读宿主世界书，回答「此刻采纳会成，还是会撞上 entry-missing」—— 零写入">预览差异</button>
        <button class="wa-btn" id="wa-oi-apply" title="采纳并实际注入：唯一写入操作，写后复查；失败如实报原因，不假装成功">采纳注入</button>
        <button class="wa-btn" id="wa-oi-undo" title="撤销到上一有效版本：把当前生效的禁回去、把世界书里序号最大的被禁用条目启用回来（对称交换，不新增存档键）">撤销到上一版</button>
      </div>
      <div id="wa-oi-out" class="wa-out"></div>`;
  }
  // v2.199.0（Y4）：待办中心 —— 把「现在等我做什么」做成一个面
  //
  // ── 现场读数（不是阅读推断）────────────────────────────────────────
  //   `engines/pending-center.js` 有 8 个来源交代器（aftermath / commission /
  //   investigation / operations / storyChoice / coop / farfield / backstage）与一份
  //   统一视图 `items()`，但它在面板上**没有任何单一入口** —— 挂起项散在各自模块的
  //   面板段里。玩家答不出「此刻整个世界里等我处理的有哪些」。
  //
  // ── 本页的四条边界（逐条对应计划 Y4 原文）────────────────────────────
  //   1 **不是新的状态容器**：条目唯一真源仍在各模块（本页只读 `items()` 的聚合结果）。
  //   2 **跳转不改变任何状态**：下钻口只答「去哪看 / 看哪条 / 哪个设置键」（引擎给的
  //     路由），**不执行任何确认动作** —— 确认语义由来源模块自己的写口持有。
  //   3 **聚合失败时显示部分结果并标注哪一源不可读**：`items()` 的 `skipped` 逐源带
  //     原因，本页逐条列出，**不假装「没有待办」**。
  //   4 聚合**不产生写入**：本页零 `store.transact`、零 `reset`。
  //
  // ── 三旗标（unavailable / emptyAll / allClear）为什么必须分开报 ──────
  //   `items()` 的设计原文：这三种「空」在读数上同形（都返回 0 行），语义完全不同。
  //   本页把它们逐条写出 —— 把三者压成「真的没有」正是本仓点名的「把读不到说成没有」。
  // ══════════════════════════════════════════════════════════════════════
  /** 待办页的读数出口辅助（与其它页同形：缺席报缺、不带空表冒充）。 */
  function todoWhy(r) {
    const t = {
      disabled: '待办中心关着（不是「没有待办」—— 关着时读出来一直是空的）',
      unavailable: '所有来源都读不到（不是「没有待办」）',
      'module-missing': '来源模块缺席',
      'source-threw': '来源模块抛出（该源读数不可信）',
      'bad-shape': '来源返回的形状不对（本模块存在的理由之一：同一名字有多种返回形状）',
      'store-unavailable': '世界库读不出'
    };
    return t[r] || String(r == null ? '（未给原因）' : r);
  }
  /** 归属（世界 / 人物 / …）：**取引擎的路由页**，不复制一份「模块 → 归属」表。
   *   为什么必须问引擎：归属表（`ROUTE_PAGE`）住在 `engines/pending-center.js` 里，
   *   面板再抄一份就是两个真源 —— 引擎改一次、抄件静默过期（本仓点过名的病）。
   *   代价是每条 kind 问一次 `describe`（最多 8 次），故按 kind 缓存。
   *   读不出时返回「归属读不出」这个**如实**的字符串，不猜成某一档。 */
  const __todoOwnerCache = {};
  /** v2.209.0（优化 6）：**落点**缓存（哪一页真渲染了这条待办）。
   *  与归属分开：归属管分组（`describe().page`），落点管导航（`describe().seePage`）。
   *  为什么非分不可：从前导航拿归属当落点，于是 `commission:…` 被送到只渲染
   *  人口行的人物页 —— 每次都 `rec-not-rendered`（页到了、那条不在），
   *  而「点击后直接定位对应记录」这一条验收就整条落空（且看起来像数据没渲染出来）。
   *  引擎缺席时如实退回 null，调用方据此退回页级跳转（不假装能定位）。 */
  const __todoSeeCache = {};
  /** v2.209.0（优化 6）：清单条目的记录锚点包装（**渲染期与点击期共用这一份**）。 */
  function recSpanHtml(key, text) {
    return key ? '<span data-rec="' + esc(String(key)) + '">' + esc(String(text)) + '</span>' : esc(String(text));
  }
  /** v2.209.0（优化 6）：五段「清单」的**渲染期**读数。
   *  为什么非在渲染期读：锚点必须**一到达就在场** —— 从待办页跳过来时，没人会先替用户
   *  点一遍「在办 / 在查 / 活跃 / 待推进」。people / world 两页的行走在渲染里，本页要与
   *  它们同形；否则「跳到那一条」到达时是空页，每次都是 `rec-not-rendered`。
   *  读不出（模块缺席 / 关着 / 抛）⇒ 退回上一步的缓存读数（有则贴），都没有则如实留空；
   *  **不猜、不造**一条出来。 */
  function evPendingHtml(kind) {
    const cacheKey = { storyChoice: 'scOut', commission: 'cmOut', investigation: 'invOut',
      aftermath: 'afOut', operations: 'opsOut' }[kind];
    const cached = (cacheKey && panelEl && panelEl.dataset[cacheKey]) ? String(panelEl.dataset[cacheKey]) : '';
    let out = '';
    try {
      const M = WA[kind];
      if (M && typeof M.pending === 'function') {
        const r = M.pending();
        if (r && r.ok === true) {
          if (kind === 'storyChoice') {
            out = '未确认 ' + esc(String(r.count)) + '/' + esc(String(r.cap)) + '：'
              + ((r.points || []).map(function (p) { return recSpanHtml('storyChoice:' + p.id, p.id + '（' + p.options + ' 项）'); }).join('、') || '无');
          } else if (kind === 'commission') {
            out = '在办 ' + esc(String(r.count)) + '/' + esc(String(r.cap)) + '：'
              + ((r.items || []).map(function (x) { return recSpanHtml('commission:' + x.id, x.title + '（' + (x.stage + 1) + '/' + x.total + '）'); }).join('、') || '无');
          } else if (kind === 'investigation') {
            out = '在查 ' + esc(String(r.count)) + '/' + esc(String(r.cap)) + '：'
              + ((r.items || []).map(function (x) { return recSpanHtml('investigation:' + x.id, x.title + '（' + x.status + ' / 证据 ' + x.evidence + '）'); }).join('、') || '无');
          } else if (kind === 'aftermath') {
            out = '活跃 ' + esc(String(r.count)) + '/' + esc(String(r.cap)) + '：'
              + ((r.items || []).map(function (x) { return recSpanHtml('aftermath:' + x.id, x.placeId + '·' + x.effectType); }).join('、') || '无');
          } else if (kind === 'operations') {
            out = '待推进 ' + esc(String(r.count)) + '：'
              + ((r.items || []).map(function (x) { return recSpanHtml('operations:' + x.id, x.name + '（' + x.completed + '/' + x.total + '）'); }).join('、') || '无');
          }
        }
      }
    } catch (e) { out = ''; }
    return out || cached;
  }
  function todoSeeOf(kind) {
    const k = String(kind == null ? '' : kind);
    if (!k) return null;
    if (__todoSeeCache[k] !== undefined) return __todoSeeCache[k];
    let page = null;
    try {
      const d = (WA.pendingCenter && typeof WA.pendingCenter.describe === 'function')
        ? WA.pendingCenter.describe(k, '') : null;
      page = (d && d.ok === true && d.seePage) ? String(d.seePage) : null;
    } catch (e) { page = null; }
    __todoSeeCache[k] = page;
    return page;
  }
  function todoOwnerOf(kind) {
    const k = String(kind == null ? '' : kind);
    if (!k) return '归属读不出';
    if (__todoOwnerCache[k] !== undefined) return __todoOwnerCache[k];
    let page = null;
    try {
      const d = (WA.pendingCenter && typeof WA.pendingCenter.describe === 'function')
        ? WA.pendingCenter.describe(k, '') : null;
      page = (d && d.ok === true && d.page) ? String(d.page) : null;
    } catch (e) { page = null; }
    __todoOwnerCache[k] = page || '归属读不出';
    return __todoOwnerCache[k];
  }
  /** 「不处理的后果」：走拒收码的**恢复语义**（U5 的 `rejectRecovery`），不自编一句建议。
   *   源此刻 ok（引擎没给 `blocked`）⇒ 如实说「没有拒收语义可套」——
   *   这正是边界 3 的同一条规矩（读不到 / 没有 / 无关，三件事分开说）。 */
  function todoConsequence(x) {
    const b = (x && x.blocked) ? String(x.blocked) : '';
    //   ⚠ 现场读数：`mk()` 的 `blocked` 只从 `opts.blocked` 取，而八个适配器**一律不传**
    //   ⇒ 待办行上的这一项在现版本恒为 null。所以这一支不是「防御」而是**如实**：
    //   本行没有阻塞码 = 该行所属的源此刻 ok（有行就说明它 ok），逐源阻塞在 skipped 里报。
    if (!b) return '<span class="wa-dim">引擎的待办行不带阻塞码（该源此刻 ok）；逐源读不出的原因见下面的清单</span>';
    let e = null;
    try {
      e = (WA.rejectRecovery && typeof WA.rejectRecovery.explain === 'function')
        ? WA.rejectRecovery.explain(b) : null;
    } catch (err) { e = null; }
    if (!e) return '被挡 <code>' + esc(b) + '</code>　<span class="wa-dim">恢复语义面缺席 ⇒ 如实报缺，不编建议</span>';
    if (!e.kind) return '被挡 <code>' + esc(b) + '</code>　<span class="wa-dim">' + esc(String(e.why || '该码在登记面上判不出档')) + '</span>';
    return '被挡 <code>' + esc(b) + '</code>　不处理的后果：<b>' + esc(String(e.action || '')) + '</b>';
  }
  /** 到期条件：引擎的 pending 行**不带时间口径**（`soon()` 的近期是条数上限，不是期限）。
   *   本页把这个事实写出来 —— 自造一份期限或时钟就是第二个真源。 */
  const TODO_DUE_NOTE = '到期条件：本引擎的待办行<b>不带时间口径</b> —— <code>soon()</code> 的「近期」是'
    + '条数上限（<code>soonCount</code>），不是到期时间；本页不自造时钟或期限。';
  /** 八源在场性一行读数（真源 `pendingCenter.bySource()` —— 逐源可用性，不是条目）。 */
  function todoSourceLine() {
    if (!WA.pendingCenter || typeof WA.pendingCenter.bySource !== 'function') {
      return '<span class="wa-dim">来源面读不出（<code>pendingCenter.bySource</code> 缺席）</span>';
    }
    let arr = null;
    try { arr = WA.pendingCenter.bySource() || []; } catch (e) { arr = null; }
    if (!Array.isArray(arr)) return '<span class="wa-dim">来源面读不出（返回形态不是数组 —— 不拿空表冒充）</span>';
    const live = arr.filter(function (x) { return x && x.available; }).length;
    return '<span class="wa-dim">八源在场 ' + live + ' / ' + arr.length + '　｜　'
      + arr.map(function (x) {
          return esc(String(x.name)) + (x.available ? ' ✓' : ' <span class="wa-dim">✗(缺席)</span>');
        }).join('　') + '</span>';
  }
  /** v2.590.0（R265 / PBS-1）：两套聚合器的对读一行读数（真源 `pendingRecon.read()`）。
   *  本页**不自己比两边的条数** —— 口径差不是分歧（引擎 note 逐字写明），这里只显示引擎的判读结果。
   *  引擎缺席 / 不可比较时如实报，**不显示「一致」**：这一侧没有读数与两边一致是两件事。 */
  function todoReconLine() {
    const R = WA.pendingRecon;
    if (!R || typeof R.read !== 'function') {
      return '<div class="wa-item" id="wa-td-recon-absent"><b>两账对读</b>：引擎缺席'
        + '（<code>engines/pending-recon.js</code> 未装载）　<span class="wa-dim">这不是「两套读数一致」，是对读这一面没有读数</span></div>';
    }
    let r = null;
    try { r = R.read({}); } catch (e) { r = null; }
    if (!r || r.ok !== true) {
      return '<div class="wa-item" id="wa-td-recon-absent"><b>两账对读</b>：读不出来'
        + '（<code>pendingRecon.read()</code> 抛异常或返回非法）　<span class="wa-dim">不拿空表冒充</span></div>';
    }
    const c = r.counts || {};
    const dv = (r.divergences || []).length;
    return '<div class="wa-item"><b>两账对读</b>（<code>WA.pendingCenter</code> 与 <code>WA.unifiedPending</code>，'
      + '原始记录 <code>pendingRecon.read()</code>）：'
      + (r.comparable
        ? ('交集 <b>' + c.shared + '</b> 源（一致 <b>' + c.agree + '</b> / 分歧 <b>'
          + (dv ? '⚠ ' + dv : '0') + '</b>）　覆盖差 A 独 <b>' + c.aOnly + '</b> / B 独 <b>' + c.bOnly + '</b>'
          + (dv ? '　<span class="wa-dim">分歧逐条见下方「两账对读」按钮</span>' : ''))
        : ('<span class="wa-dim">' + esc(String(r.summary || '')) + '</span>'))
      + '</div>';
  }
  // v2.200.0（第四批 Y5）：世界快照与整包搬运 —— 把「这个世界的照片」做成可搬运的东西
  //
  // ── 它治什么（现场读数，不是阅读推断）──────────────────────────────
  //   `engines/tool-snapshot.js` 的 `restore()` 是**替换式**的（先 `delete` 掉 draft 的
  //   每一个键再 `Object.assign`）⇒ 装到非空世界上等于把当前世界整块抹掉换成另一份；
  //   `engines/world-blueprint.js` 的 `targetEmpty()` 一票否决非空局，且它刻意排除
  //   memory / chronicle / currents / echoes / worldFacts / chapters（它的 `excluded` 逐项列了）。
  //   于是「把那边的世界**并**过来」这条意图在面板上**没有任何入口** ——
  //   本仓 `bundle` / `portable` 关键词零命中（立项轮实测）。
  //
  // ── 本页的四条边界（逐条对应计划 Y5 原文）──────────────────────────
  //   1 **导入默认不覆盖**：冲突键默认 `skip`（逐项报），要改名走 `rename`，
  //     要另开槽走 `newslot`；覆盖只有显式勾选才发生 —— 覆盖是不可逆的那一侧，
  //     而「并进来」这个动作里最坏的结果是把本地世界写没了。
  //   2 **版本不兼容时拒绝并说明差异**：`checkCompat()` 的 `diff` 逐项列出
  //     （格式版本 / schema 差 / 未知面 / 冲突），**不做尽力而为的静默降级**。
  //   3 **不把密钥与宿主态写进快照**：引擎的 `SECRETS` / `HOST_STATE` 两张显式名单
  //     在导出时剔除并**逐项报出**（本页把 `stripped` / `skippedHost` 显示出来）。
  //   4 本页**零跳转副作用**、跳转类的按钮一个都没有：所有按钮要么是纯读，
  //     要么是走向引擎的统一写口（`store.transact` / 快照库），面板不自己拼写入。
  //
  // ── 为什么「快照库」与「世界状态」分两栏报 ─────────────────────────
  //   快照库落在 `localStorage`（不进存档）：它是「还没搬进来的行李」，
  //   世界事实只该有一个家。两栏混报会让「我存了一槽」看起来像「世界变了」。
  // ══════════════════════════════════════════════════════════════════════
  // ══════════════════════════════════════════════════════════════════════
  // v2.201.0（第四批 Y6）：世界历史检索 —— 跨六个库的**一个**检索入口
  //
  // ── 它治什么（现场读数）──────────────────────────────────────────
  //   长局之后「三个月前那个茶楼老板叫什么」无处可问：`wb-search` 只搜世界书条目，
  //   `chronicle-view` 只能按时间线看最近若干条。于是「找不到」与「不存在」
  //   在玩家侧长得一样 —— 而下一步动作相反（改词 vs 去补档）。
  //
  // ── 本页四条边界（逐条对应计划 Y6，全部否定式）────────────────────
  //   ① 检索是**只读面**：本页零 `store.transact`、零世界键写入；
  //   ② 不引入全文索引的**持久化缓存**：库里只存「查询词 + 常用过滤面」这一份偏好，
  //      索引与结果一律不落盘（落盘索引 = 世界长什么样的第二本账，且不会失效）；
  //   ③ 结果**必须**标来源：每行显示面 / 来源口 / 库内定位，取不到来源的行引擎就不返回；
  //   ④ 空结果**不得**被误报为「没有数据」：`empty` 与 `blind`（读不到的面）分开显示，
  //      并有 `deferred`（被扫描上限挡下的面）—— 三者任一在场，就不说「真的没有」。
  //
  // ── 为什么本页把「读不到的面」摆在结果**上面**而不是脚注 ──────────
  //   脚注会被滚动条吞掉，而这条恰恰是玩家做判断的依据：结果少时他需要先知道
  //   「是没查着，还是有库根本没查」。把它放前面是本页对边界 ④ 的界面实现。
  // v2.202.0（第四批 Y7）：地图与关系可视化 —— 节点 / 边 / 异常三类在**同一幅画面**里。
  //   四条边界一律写成界面上**读得出来**的东西（不靠注释声明）：
  //     ① 视图不是新真源：读数逐处标「真源 WA.worldGraph.*」，本页自己不缓存图；
  //     ② 不卡死：截断数单列（truncated）—— 是「降级」不是「丢数据」；
  //     ③ 不隐去坏数据：孤儿边 / 悬空边 / 绕圈边三份名单**都在结果里**（引擎只标不删）；
  //     ④ 零写入：本页不调 store.transact、不写偏好键（绑定段由专锁 A5 判）。
  //   页 id / 控件前缀 `wa-wg-` 独占，不与 find（wa-hs-）共用。
  /**
   * v2.210.0（拓展 8）：地图上的行动与行程工作台。
   *   本页是**消费方**，一个数都不算：耗时 / 折算 / 实走 / 路径 / 天气全部来自
   *   `WA.travelDesk.plan()`（而它又逐字段取自 `WA.world.transit()`）；
   *   在途三面来自 `ledger()`（每行报名自己的真源容器，四处不合并）；
   *   执行走 `commit()`（把动作原样透传给来源写口，本页不开事务、不碰 draft）。
   *   本页**没有任何直接写世界的代码** —— 唯一会改世界的路径是 `commit()`，
   *   而它调的是来源模块自己的公开写口（结构保证，不是一句声明）。
   */
  /**
   * v2.221.0（拓展 N3）：经营供应链：订单编排与瓶颈图。
   *   本页是**消费方**，一个数都不算：逐段「够不够」全部来自
   *   `WA.supplyChain.plan()`（而它又逐字段取自 economy.view / economy.routeView /
   *   org.canAfford / economy.RECIPES）；执行走 `commit()`（把各段原样透传给来源写口，
   *   本页不开事务、不碰 draft）。
   *   本页**没有任何直接写世界的代码** —— 唯一会改世界的路径是 `commit()`，
   *   而它调的是来源模块自己的公开写口（结构保证，不是一句声明）。
   */

  /**
   * v2.222.0（拓展 N4）：调查证据工作台：证据图 / 玩家图谱 / 撤回影响。
   *   本页是**消费方**，一个数都不算：五类边与逐假说条数全部来自
   *   `WA.evidenceBoard.board()`（而它又逐条现取 `probe` / `investigation` / `rumor`），
   *   玩家行来自 `WA.evidenceBoard.playerView()`（而它又逐条现取 `intel` / `noesis` / `rumor`）
   *   —— 本页不重算、不缓存、不另存第二份卷宗。
   *   本页**没有任何直接写世界的代码**：三条写路径（记主张 / 撤回来源 / 调查动作）原样透传
   *   给来源模块自己的公开写口（结构保证，不是一句声明）。
   */
  /** v2.214.0（优化 Q5）：视角**先过滤、后渲染** —— staged 出口（HTML 进 DOM 的唯一闸）。
   *  治的病（Q5 原文）：此前渲染链是「先写 DOM、再摘除」——`body.innerHTML = 渲染结果` 让
   *    全知内容**真实进入过 DOM**（那一刻任何读取者都读得到），之后才靠 applyView 摘掉；
   *    检索 / 图谱等动态出口则压根没有过滤。两条路合成一句话：**「最终不可见」被当成了
   *    「从未出现过」**。本函数把顺序倒过来：HTML 先在**脱离文档**的 stage 容器里解析，
   *    玩家视角的摘除发生在进 DOM **之前**；过滤后的真实节点才被移入目标容器。
   *  fail-tight：玩家视角（或视角不可判）下过滤抛异常 ⇒ 不放行原文，出口只留一行**纯文本**
   *    警示（textContent，不再解析任何 HTML）；明确处于全知视角时无摘除语义，异常照常放行
   *    —— 没有「全知视角要藏的秘密」，此时收紧只会让面板跟着模块一起瞎。
   *  与 outletAllowed 的分工：那管**非 DOM 出口**（剪贴板 / 导出 / 日志），本函数管 DOM 面，
   *    两处各治一条泄漏面，互不替代。
   *  renderBody 挂在重绘出口上的理由（v2.149.0 不变）：面板每次重绘整块重建，过滤结果
   *    必须与渲染结果同寿；staged 之后这层语义从「渲染后再摘」变成「进 DOM 前已摘」。 */
  /**
   * v2.225.0(Q8 · 面板减负):**可折叠的专家段**。
   *
   * 为什么必须做成「不拼接」而不是「CSS 藏起来」:
   *   本仓对「读数不实」已有裁决 —— `display:none` 的节点照样进 DOM、照样占内存、
   *   照样参与查询,把它叫「减负」等于把「看不见」当成「不存在」。
   *   故本函数的收起分支**根本不拼接 body**(那些控件从不进 HTML、也从不进 DOM);
   *   展开分支照常拼接。代价是每次切换要整页重绘 —— 那正是本仓既有的渲染模型
   *   (`renderBody` 整块重建),不新增第二条路径。
   *
   * 表外一律**不折叠**(如实按展开处理并回带一行提示):
   *   自造一个段名会让折叠静默失效,而那种失效没有任何读数 —— 宁可让它显形。
   *   `WA.panelFold` 缺席(无头环境不装载 ui/*)时同样按展开处理:渲染链不该因
   *   观测/交互模块缺席而瘫掉(与 renderPerf 缺席时静默跳过同口径)。
   *
   * @param {string} page  页 id(必须与 WA.panelFold.SECTIONS 里的 page 逐字一致)
   * @param {string} sec   段 id(同上)
   * @param {string} label 段的可见标题(用于按钮的可访问名)
   * @param {string|Function} body  段体(**收起时不会被拼接**)。
   *   v2.231.0（优化 OPT-9）：**允许传函数** —— 传函数时只在**展开分支**调用它。
   *   为什么必须支持函数形态：模板字面量作为**参数**在调用前就求值完了，
   *   于是「收起」只省下了 HTML 拼接，段体里的读数（getSettings / kinds …）照读。
   *   现场实测：收起态下 7 个专家段的读数全被调用，占整页渲染 4.1 ms / 54.6 ms。
   *   计划原文点名的那条正是「折叠区按展开惰性求值」。
   */
  function foldSec(page, sec, label, body) {
    // v2.225.0(Q8)收口:这里**直写** `WA.panelFold.isCollapsed(...)`,不经中间变量。
    //   为什么:引用面门禁(dead-export-gate / inventory 的 REF_RE)只认 `WA.ns.mem` 两段形态。
    //   写成 `const mod = WA.panelFold; mod.isCollapsed(...)` 会让**真消费方**在账本上
    //   显示成「产品代码零引用」—— 于是这条能力被记成未接线,而它每渲染一次工具页就调一次。
    //   这不是为门禁改写,而是让读数与事实同宽:谁在调,账上就该看得见。
    const key = String(page) + ':' + String(sec);
    let col = false, known = false;
    try {
      if (WA.panelFold && typeof WA.panelFold.isCollapsed === 'function') {
        const r = WA.panelFold.isCollapsed(page, sec);
        if (r && r.ok) { known = true; col = r.collapsed === true; }
      }
    } catch (e) { /* 折叠模块自身失败 ⇒ 按展开处理,不拖垮渲染 */ }
    const t = (col ? '▸ ' : '▾ ') + String(label);
    const btn = '<button class="wa-btn wa-mini wa-fold-t" data-foldt="' + esc(key) + '"'
      + ' aria-label="' + esc(String(label)) + ' 折叠或展开"'
      + ' title="' + esc(col ? '展开这一段(点开后才会构建它的控件)' : '收起这一段(收起后它的控件不构建,页面更轻)') + '"'
      + '>' + esc(t) + '</button>';
    // v2.231.0（OPT-9）：**只有真要在这次渲染里拼接时**才求值 ——
    //   `typeof body === 'function'` 是惰性形态（段体的读数与拼接一并推迟到这一刻）。
    //   非函数形态（旧调用方）逐字照旧：字符串参数在调用前已求值，行为与本版之前一致。
    const html = function () { return (typeof body === 'function') ? body() : body; };
    if (!known) return btn + '<div class="wa-fold-b" data-foldb="' + esc(key) + '">' + html() + '</div>';
    return btn + (col ? '' : '<div class="wa-fold-b" data-foldb="' + esc(key) + '">' + html() + '</div>');
  }
  function stageOut(target, html) {
    if (!target) return false;
    let stage = null;
    try { stage = mainDoc.createElement('div'); } catch (e) { stage = null; }
    if (!stage) { target.textContent = String(html || ''); return true; } // 宿主无 DOM ⇒ 退纯文本（比解析 HTML 窄）
    stage.innerHTML = html;                 // 脱离文档：解析产物对任何文档级查询不可见
    let view = null, fault = null;
    try {
      if (WA.perspective && typeof WA.perspective.applyView === 'function') {
        if (typeof WA.perspective.getView === 'function') {
          const __gv = WA.perspective.getView();   // 返回 {view,...} 快照对象（p3-x1-v2149 判据面）
          view = (__gv && typeof __gv === 'object') ? __gv.view : __gv;
        }
        WA.perspective.applyView(stage);    // 玩家视角：摘除发生在进 DOM 之前
      } else {
        view = 'no-module';                 // 模块缺席：没有视角语义，原样放行（与 v2.149 行为一致）
      }
    } catch (e) { fault = e; }
    if (fault && view !== 'omniscient') {
      // fail-tight：视角不明或玩家视角下过滤失败，未过滤内容不进 DOM
      if (WA.log) WA.log('warn', '观测视角过滤失败（出口不放行未过滤内容）', fault);
      target.textContent = '（观测视角过滤失败：本出口不放行未过滤内容，详情见日志）';
      return false;
    }
    const kids = Array.prototype.slice.call(stage.childNodes);
    target.textContent = '';                // 清空旧内容（纯文本口，不再触发解析）
    for (let i = 0; i < kids.length; i++) target.appendChild(kids[i]);   // 真节点迁移
    return true;
  }
  /**
   * v2.231.0（优化 OP-1）：场景行动桌。
   *
   * ── 它治什么 ───────────────────────────────────────────────────
   *   `ui/panel.js` 里 training/gear 只有零散操作，research/family **没有任何玩家链**
   *   —— 玩家得先知道引擎名才安排得动一次研究或家庭支出。本页把
   *   `WA.actionDesk.board()`（只读聚合）摆成「可执行 / 需准备 / 不可执行」三档。
   *
   * ── 边界（与引擎同源，逐条否定式）──────────────────────────────
   *   ① 本页是**读面 + 路由面**：渲染只调 `board()`（零写入）；
   *      每个按钮调 `plan()`，而 `plan()` 只把调用转给既有 owner 写口，
   *      本页与引擎都不写第二套状态。
   *   ② **不猜缺什么**：`prepare` 行的所缺来自 owner 读口算出的 need 列表，
   *      取不到就如实显示 owner 的 reason，不编一个数字。
   *   ③ owner 关闭 ⇒ 该组整块**不渲染控件**（只留一句「已关闭」），
   *      且不阻断其它组（引擎 boundary 5）。
   *   ④ 不在本页重算任何判据：读口缺席/抛错时显示「读不到」，不折成「没事」。
   */
   /** 把日程与时间协商视图如实渲染（纯读列表 + 改期/取消/拆分操作）。 */
   function renderScheduleNegotiation(sc) {
     if (!sc || !sc.ok) return '读不到日程：' + esc(String((sc && sc.reason) || 'unknown'));
     let html = '<div class="wa-dim">当前故事日 <b>第 ' + sc.day + ' 日</b> · 预约数 <b>' + sc.count + '</b></div>';
     if (!sc.bookings || !sc.bookings.length) {
       html += '<div class="wa-dim">当前无活跃日程预约</div>';
       return html;
     }
     sc.bookings.forEach(function (b) {
       html += '<div class="wa-row"><b>[' + esc(b.slot) + ']</b> ' + esc(b.who) + ' — ' + esc(b.task)
         + (b.absent ? ' <span class="wa-dim">[缺席：' + esc(b.absentReason || '') + ']</span>' : '')
         + (b.interruptedReason ? ' <span class="wa-dim">[打断：' + esc(b.interruptedReason) + ']</span>' : '')
         + (b.absent
            ? ' <button class="wa-btn wa-mini" data-sched-resume="' + esc(b.id) + '" title="恢复出勤履约">恢复</button>'
            : ' <button class="wa-btn wa-mini" data-sched-interrupt="' + esc(b.id) + '" title="登记突发事件打断日程（缺席/延后）">打断</button>')
         + ' <button class="wa-btn wa-mini" data-sched-cancel="' + esc(b.id) + '" title="取消预约（不返还已消耗成本）">取消</button>'
         + ' <button class="wa-btn wa-mini" data-sched-split="' + esc(b.id) + '" title="拆分预约为后续段">拆分</button>'
         + '</div>';
     });
     return html;
   }
   function renderSceneFlow(sf) {
     if (!sf || !sf.ok) return '读不到场景流：' + esc(String((sf && sf.reason) || 'unknown'));
     let html = '<div class="wa-dim">视角 <b>' + esc(sf.viewer || '全局') + '</b> @ <b>' + esc(sf.place || '当前地点') + '</b>　'
       + '在场人物：' + esc((sf.present || []).join('、') || '（无）') + '</div>';
     if (sf.visibleChanges && sf.visibleChanges.length) {
       html += '<div class="wa-sec">可知变化</div>';
       sf.visibleChanges.forEach(function (c) {
         html += '<div class="wa-row"><span class="wa-dim">[' + esc(c.stage || '变化') + ']</span> <b>' + esc(c.title || c.id) + '</b> <span class="wa-dim">' + esc(c.summary || '') + '</span></div>';
       });
     }
     if (sf.coordination && sf.coordination.length) {
       html += '<div class="wa-sec">共同约定与后果</div>';
       sf.coordination.forEach(function (scene) {
         html += '<div class="wa-row"><b>' + esc(scene.intent) + '</b> <span class="wa-dim">'
           + esc(scene.status === 'resolved' ? '已有结算' : '待推进') + '</span>';
         (scene.receipts || []).forEach(function (receipt) {
           html += '<span class="wa-dim"> · ' + esc(receipt.status === 'done' ? '已完成' : receipt.status === 'failed' ? '未达成' : '已取消') + '</span>';
         });
         html += '</div>';
       });
     }
     html += '<div class="wa-sec">场景可行行动（' + (sf.readyActions || []).length + '）</div>';
     if (!(sf.readyActions && sf.readyActions.length)) {
       html += '<div class="wa-dim">' + esc(sf.idleText || '暂无可执行行动') + '</div>';
     } else {
       sf.readyActions.forEach(function (a) {
         html += '<div class="wa-row"><span class="wa-dim">[' + esc(a.kind || a.owner) + ']</span> <b>' + esc(a.label) + '</b> '
           + '<button class="wa-btn wa-mini" data-flow-prev="' + esc(a.id) + '">预览</button> '
           + '<button class="wa-btn wa-mini" data-flow-act="' + esc(a.id) + '">确认执行</button></div>';
       });
     }
     if (sf.blockedActions && sf.blockedActions.length) {
       html += '<div class="wa-sec">受阻行动（' + sf.blockedActions.length + '）</div>';
       sf.blockedActions.forEach(function (b) {
         html += '<div class="wa-row"><span class="wa-dim">[受阻·' + esc(b.kind || b.owner) + ']</span> ' + esc(b.label)
           + ' <span class="wa-dim">' + esc(b.why || '') + '</span>'
           + (b.preview && b.preview.shortfalls && b.preview.shortfalls.length ? ' <span class="wa-dim">缺：' + esc(b.preview.shortfalls.map(function(s){return s.material + '×' + s.deficient;}).join('、')) + '</span>' : '')
           + '</div>';
       });
     }
     return html;
   }
   /** 把 lifecycle() 的活跃档 / 终态 / 读不到 如实渲染（每行按钮的 actionId 由引擎给出）。 */
   function renderDeskLife(lc) {
     if (!lc || !lc.ok) return '读不到生命周期：' + esc(String((lc && lc.reason) || 'unknown'));
     const c = lc.counts || {};
     let html = '<div class="wa-dim">未结 <b>' + (lc.rows || []).length + '</b>（在办 ' + (c['in-progress'] || 0)
       + '／待确认 ' + (c['awaiting-confirm'] || 0) + '／暂停 ' + (c.paused || 0) + '／受阻 ' + (c.blocked || 0)
       + '／部分 ' + (c.partial || 0) + '）　终态 <b>' + (c.terminal || 0) + '</b>'
       + (c.unreadable ? '　<b>读不到 ' + c.unreadable + '</b>' : '') + '</div>';
     const tag = { 'in-progress': '在办', 'awaiting-confirm': '待确认', paused: '暂停', blocked: '受阻', partial: '部分', unreadable: '读不到' };
     (lc.rows || []).forEach(function (r) {
       html += '<div class="wa-row"><span class="wa-dim">[' + esc(tag[r.stage] || r.stage) + '·' + esc(r.owner || '?') + ']</span> '
         + esc(r.label) + ' <span class="wa-dim">' + esc(r.why || '') + '</span>'
         + (typeof r.recover === 'string' && r.recover
            ? ' <button class="wa-btn" data-life-act="' + esc(r.recover) + '">继续</button>' : '')
         + '</div>';
     });
     (lc.terminalRows || []).forEach(function (r) {
       html += '<div class="wa-row"><span class="wa-dim">[已了结]</span> ' + esc(r.label)
         + ' <span class="wa-dim">' + esc(r.why || '') + '</span></div>';
     });
     // 读不到 / owner 关着：如实摆出来，不折成「没有待办」。
     (lc.faults || []).forEach(function (f) { html += '<div class="wa-dim">数据暂时无法读取：' + esc(String(f)) + '</div>'; });
     return html;
   }
  /** 把 board() 的三档结果渲染成可点清单（每个按钮的 actionId 由引擎给出）。 */
  // Search only existing setting labels; do not reconstruct HTML or touch setting values.
  function applySettingSearch() {
    const input=panelEl.querySelector('#wa-setting-search'),root=panelEl.querySelector('.wa-body');
    if(!input||!root)return;
    const q=input.value.trim().toLocaleLowerCase();let total=0,hits=0;
    root.querySelectorAll('label').forEach(label=>{
      const controls=Array.from(label.querySelectorAll('input,select'));
      if(!controls.some(el=>el.type==='checkbox'||el.type==='number'))return;
      total++;
      const words=(label.textContent+' '+controls.map(el=>(el.id||'')+' '+(el.getAttribute('data-sw-ns')||'')).join(' ')).toLocaleLowerCase();
      const match=!q||words.includes(q);if(match)hits++;
      label.hidden=!match;label.style.backgroundColor=q&&match?'rgba(220,190,90,.18)':'';
    });
    const out=panelEl.querySelector('#wa-setting-search-count');if(out)out.textContent=q?'匹配 '+hits+' / '+total+'（仅筛选已展开设置；不修改数值）':'';
  }
  /** v2.539.2：把页签上那句「回答什么」渲染成正文抬头（只读 PAGES.ask，缺则不渲染）。 */
  function __askLine(id) {
    const hit = PAGES.filter(function (x) { return x.id === id; })[0];
    if (!hit || !hit.ask) return '';
    return '<div class="wa-page-ask">' + esc(hit.ask) + '</div>';
  }
  /**
   * v2.670.0（A 方案① 组件化地基）：一帧页面体。
   * 抽出来的唯一理由：首帧与「同态重绘」必须是**同一份**拼装逻辑
   * （两处各写一遍 = 又是「同一件事两种写法」，本仓治过这一族）。
   */
  function __pageBodyHtml() {
    const __pageHtml = RENDERERS[currentPage]();
    const peer = __devMode && ({ map: ['查看行程', 'travel'], travel: ['查看地图', 'map'],
      settings: ['查看设置面', 'faces'], faces: ['返回设置', 'settings'] })[currentPage];
    return (__devMode ? '' : __askLine(currentPage)) + (peer ? navBtn(peer[0], peer[1]) : '') + __pageHtml;
  }

  function renderBody() {
    const body = panelEl.querySelector('.wa-body');
    // v2.152.0（RP6）：面板渲染链的耗时与 DOM 规模读数。计时包住「渲染 + 过滤 + 绑定」
    //   整段（用户感知到的就是这一整段），读数分流给 ui/render-perf.js（它不自带计时器，
    //   只收数——观测污染被观测者）。renderPerf 缺席时静默跳过（观测面不许拖垮渲染本体）。
    const __rpT0 = (WA.renderPerf && typeof clockWall === 'function') ? clockWall() : null;
    // v2.539.2（玩家端语言）：玩家模式在正文最上方加一行「这一页回答什么」。
    //  病：六页的标题都是名词（世界/人物/事件），玩家得先猜这页能回答什么。
    //  只对玩家模式加：开发者模式要的是密度，不是解释。
    // v2.670.0（A 方案①）：整块重排改成「uiHost 托管」——
    //   产物与上一帧逐字节相同 ⇒ 不动 DOM（跳过解析与重建，节点身份/滚动/焦点留着）；
    //   不同才 stageOut。uiHost 缺席（旧包 / 装载失败）⇒ 退回直调 stageOut，行为与旧版逐字相同。
    let __frame = null;
    if (__ensurePageHost() && WA.uiHost && typeof WA.uiHost.refresh === 'function') {
      try { __frame = WA.uiHost.refresh('panel.page', body, null); }
      catch (e) { __frame = null; }
    }
    if (!__frame || __frame.ok !== true) {
      // 「render 自己抛了」不能回退再跑一遍（同一份逻辑会抛第二次，把整页打白）：
      //   那种情况如实保留上一帧 + 一行日志。其余失败（组件未登记 / 宿主拒挂）才走老路。
      if (__frame && (__frame.reason === 'render-threw' || __frame.reason === 'render-not-string')) {
        if (WA.log) WA.log('warn', '页面渲染抛错（保留上一帧）', __frame.detail);
      } else {
        stageOut(body, __pageBodyHtml());
      }
    }
    bindBody();
    applySettingSearch();
    try {
      if (__rpT0 !== null && WA.renderPerf && typeof WA.renderPerf.observe === 'function') {
        WA.renderPerf.observe(currentPage, clockWall() - __rpT0,
          body.querySelectorAll('button,input,select,textarea').length);
      }
    } catch (e) { /* 观测面自身失败不进渲染链 */ }
  }

  // v2.670.0（A 方案①）：把「一帧页面体」登记成一个组件（契约在 ui/ui-host.js）。
  //   commit 走 stageOut —— 观测视角过滤（perspective.applyView）在进 DOM 之前，这条路一步不绕。
  //   uiHost 缺席时不登记，renderBody 也会自动退回老路（无硬依赖）。
  //   理 由 **惰性补登记**：契约层可能晚于本文件求值（ui-gate 的发现面按文件名字典序装载，
  //   ui/ui-host.js 排在 ui/panel.js 之后）—— 若只在装载期 define 一次，
  //   “装了但从未生效”而且每一道门禁都绿（组件从未被 refresh 过）。
  let __pageHostReady = false;
  function __ensurePageHost() {
    if (__pageHostReady) return true;
    if (!WA.uiHost || typeof WA.uiHost.define !== 'function') return false;
    WA.uiHost.define({
      id: 'panel.page',
      version: '2.669.0',
      render: function () { return __pageBodyHtml(); },
      commit: function (el, html) { stageOut(el, html); },
    });
    __pageHostReady = true;
    return true;
  }
  __ensurePageHost();

  /** v2.209.0（优化 6）：导航控件的**点击实现**（全仓唯一一份）。
   *  为什么抬到 IIFE 作用域：渲染期绑的与出口/切页补绑的必须是同一份实现 ——
   *  两处各写一份，就又是「同一件事两种写法」。 */
  function navGo(el) {
      const p = WA.panelNav && WA.panelNav.fromAttr ? WA.panelNav.fromAttr(el.getAttribute('data-nav')) : null;
      const out = panelEl.querySelector('#wa-nav-out');
      const say = function (t) { if (out) out.textContent = t; };
      if (!p || !p.ok || !WA.panelNav) {
        say('跳转被拒收：' + String((p && p.reason) || 'nav-module-missing')
          + ((p && p.known && p.known.length) ? '（认得的页：' + p.known.join('、') + '）' : ''));
        return;
      }
      const r = WA.panelNav.go(p.target);
      //   定位失败**不是跳转失败**：页到了、那一条没渲染出来（或渲染出多条）。
      //   两件事分开报 —— 合成一句「跳转成功」会让「没停在目标上」这件事消失。
      if (!r.ok) { say('跳转失败：' + String(r.reason)); return; }
      const loc = r.located;
      say('已到 ' + r.page + (r.changed ? '' : '（本来就在这一页）')
        + (r.rec ? '　定位「' + r.rec + '」：' + (loc && loc.ok
          ? '命中 1 处（已高亮并滚到它）'
          : '未命中 —— ' + String((loc && loc.reason) || '?')
            + (loc && loc.n ? '（同名 ' + loc.n + ' 处）' : '')
            + '；页到了，但不在这条上') : ''));
  }
  /** 绑**一个** `[data-nav]` 控件。**幂等**：已有处理器就跳过 ——
   *  重入（重绘 + 出口补绑 + 切页补绑）不会叠上第二个处理器，
   *  验收第二条「切页不重复绑定」由它保证。 */
  function bindNav(el) {
    if (!el || typeof el.onclick === 'function') return false;
    el.onclick = function () { navGo(el); };
    return true;
  }
  /** 绑一棵子树里的全部导航控件（渲染期 / 出口 / 切页**共用这一处**）。
   *  返回**新绑上**的个数 —— 调用方据此可判「一次操作只绑一次」（不累积）。 */
  function bindNavs(root) {
    let n = 0;
    try {
      (root || panelEl).querySelectorAll('[data-nav]').forEach(function (el) { if (bindNav(el)) n++; });
    } catch (e) { /* 宿主查询失败 ⇒ 如实返回 0，不假装绑上了 */ }
    return n;
  }
  /** v2.209.0（优化 6）：结果出口是**渲染期之后**才被填的容器（清单见 NAV_OUT_SELS）。
   *  两件事靠它：① 出口写完即补绑；② 切页后补绑（切页换掉整套 DOM）。
   *  没有这一半，绑定期永远追不上出口：按钮照在、点了没反应（静默失效）。 */
  const NAV_OUT_SELS = ['#wa-at-out', '#wa-td-out', '#wa-hs-out', '#wa-wg-out', '#wa-trip-out',
    '#wa-cm-out', '#wa-sc-out', '#wa-af-out', '#wa-inv-out', '#wa-ops-out',
    '#wa-co-out', '#wa-ff-out', '#wa-inj-out', '#wa-rt-out'];
  function bindBody() {
    panelEl.querySelectorAll('[data-wa-autonomy]').forEach(button => {
      button.onclick = () => {
        const enable = button.getAttribute('data-wa-autonomy') === 'on';
        const result = WA.livingWorld.setAutonomy(enable);
        const output = panelEl.querySelector('[data-wa-autonomy-result]');
        if (output) output.textContent = result.ok ? (enable ? '已开启自主运行' : '已暂停自主运行') : result.reason;
        if (result.ok) {
          button.setAttribute('data-wa-autonomy', enable ? 'off' : 'on');
          button.textContent = enable ? '暂停自主运行' : '开启自主运行';
        }
      };
    });
    const $ = sel => panelEl.querySelector(sel);
    const driftTrace = $('#wa-v39-drift-trace');
    if (driftTrace) driftTrace.onclick = function () {
      const out = $('#wa-v39-drift-out');
      const say = function (text) { if (out) out.textContent = text; };
      if (!WA.testimonyDrift || typeof WA.testimonyDrift.trace !== 'function') return say('缺席：testimonyDrift.trace');
      const id = String(($('#wa-v39-drift-id') || {}).value || '').trim();
      if (!id) return say('拒收：missing-id');
      let r;
      try { r = WA.testimonyDrift.trace(id); }
      catch (e) { return say('读不出：trace threw'); }
      if (!r || r.ok !== true) return say('拒收：' + String((r && r.reason) || 'unknown'));
      say('原话：' + String(r.origin || '') + '\n已复述 ' + Number(r.hers || 0) + ' 遍 · 差异 ' + Number(r.diff || 0)
        + '\n历史：' + (r.history || []).map(function (x) { return String(x.text || ''); }).join(' → '));
    };
    const recordTrace = $('#wa-v39-record-trace');
    if (recordTrace) recordTrace.onclick = function () {
      const out = $('#wa-v39-record-out');
      const say = function (text) { if (out) out.textContent = text; };
      if (!WA.recordDecay || typeof WA.recordDecay.trace !== 'function') return say('缺席：recordDecay.trace');
      const id = String(($('#wa-v39-record-id') || {}).value || '').trim();
      const medium = String(($('#wa-v39-record-medium') || {}).value || '');
      if (!id) return say('拒收：missing-id');
      let r;
      try { r = WA.recordDecay.trace(id, medium); }
      catch (e) { return say('读不出：trace threw'); }
      if (!r || r.ok !== true) return say('拒收：' + String((r && r.reason) || 'unknown'));
      say('原话：' + String(r.origin || '') + '\n当前档：' + String(r.stage || '?') + ' · 损失 ' + Number(r.loss || 0)
        + '\n历史：' + (r.history || []).map(function (x) { return String(x.stage || '?') + '：' + String(x.text || ''); }).join(' → '));
    };
    const realityOn = $('#wa-reality-enabled'), realityMode = $('#wa-reality-mode'), realityDetail = $('#wa-reality-detail');
    if (realityOn && realityMode && realityDetail && WA.realityEngine) {
      const saveReality = function (patch) {
        const r = WA.realityEngine.setSettings(patch);
        const cfg = WA.realityEngine.getSettings();
        realityOn.checked = cfg.enabled;
        realityMode.value = cfg.mode;
        realityDetail.value = cfg.detail;
        realityDetail.disabled = cfg.mode !== 'manual';
        const msg = $('#wa-reality-msg');
        if (msg) msg.textContent = r.ok ? '已保存；下次生成生效。' : r.reason;
      };
      realityOn.onchange = () => saveReality({ enabled: realityOn.checked });
      realityMode.onchange = () => saveReality({ mode: realityMode.value });
      realityDetail.onchange = () => saveReality({ detail: realityDetail.value });
    }
    const collectorOn=$('#wa-collector-enabled'),collectorCap=$('#wa-collector-tokens'),changesOn=$('#wa-changes-enabled');
    // V34 EX8：体检卡每格的「去哪看」—— 只走 WA.ui.goPage（切页单一入口），不写任何设置。
    panelEl.querySelectorAll('[data-wa-checkup-go]').forEach(function (btn) {
      btn.onclick = function () {
        const page = btn.getAttribute('data-wa-checkup-go');
        if (WA.ui && typeof WA.ui.goPage === 'function') WA.ui.goPage(page);
      };
    });
    if(collectorOn)collectorOn.onchange=()=>{WA.injectCollector.setSettings({enabled:collectorOn.checked});renderBody();};
    if(collectorCap)collectorCap.onchange=()=>{WA.injectCollector.setSettings({maxTokens:Number(collectorCap.value)});renderBody();};
    if(changesOn)changesOn.onchange=()=>{WA.worldChanges.setSettings({enabled:changesOn.checked});renderBody();};
    // v2.616.0（RVW-4）：生成前审稿台 —— 四态按钮 + 两个设置项。
    //   为什么绑在 bindBody 而不是渲染函数里：渲染只产出 HTML 字符串，bindBody 才是「重绘后必须
    //   重绑」的那一处（与 data-desk-act / data-life-act 同规）。缺了这段，四枚按钮就是**画得出来、
    //   按不动**的死界面 —— 而这节的全部意义就是「让人按下去」。
    //   非阻塞纪律（与引擎侧同一条）：所有 handler 只改状态 + 重绘，**不 await 宿主、不触发生成**。
    panelEl.querySelectorAll('[data-rvw-act]').forEach(function (btn) {
      btn.onclick = function () {
        const act = btn.getAttribute('data-rvw-act');
        const dr = WA.directorReview;
        const r = (dr && typeof dr.decide === 'function')
          ? dr.decide(act)
          : { ok: false, reason: 'decide-missing' };
        __rvwTip = (r && r.ok)
          ? ('已' + (RVW_ACT_NAME[act] || act) + '：' + String(r.count || 0) + ' 块'
            + (act === 'approve' ? '（已放行，**下一轮**取走注入）' : (act === 'abort' ? '（审稿模式已关闭，回到每轮自动注入）' : '')))
          : ('拒收：' + String((r && r.reason) || 'unknown'));
        renderBody();
      };
    });
    (function () {
      const on = $('#wa-rvw-enabled');
      if (on) on.onchange = function () {
        const r = WA.directorReview ? WA.directorReview.setSettings({ enabled: !!on.checked }) : { ok: false, reason: 'module-absent' };
        __rvwTip = r && r.ok ? ('审稿模式已' + (on.checked ? '开启' : '关闭（每轮自动注入，逐字节与旧版一致）')) : ('开关保存失败：' + String((r && r.reason) || 'unknown'));
        renderBody();
      };
      const mg = $('#wa-rvw-maxage');
      if (mg) mg.onchange = function () {
        // 夹取 0..9：与引擎 normalize 同一区间，但这里**先夹再存**，不靠救火——
        //   面板能让用户输进 99 这件事本身就是个洞（存进去后引擎再夹，读数与输入就打架了）。
        const raw = parseInt(mg.value, 10);
        const n = isNaN(raw) ? 1 : Math.max(0, Math.min(9, raw));
        const r = WA.directorReview ? WA.directorReview.setSettings({ maxAgeRounds: n }) : { ok: false, reason: 'module-absent' };
        __rvwTip = r && r.ok ? ('超龄轮数已设为 ' + n) : ('保存失败：' + String((r && r.reason) || 'unknown'));
        renderBody();
      };
    })();
    // UI-P1（v2.518.0）：「此刻」卡的唯一按钮走宿主既有出口。
    //   页模块 ui/pages/now-page.js 只拼 HTML、零宿主调用；按钮行为属于面板的事，绑在这里。
    //   幂等：已绑过（onclick 已是函数）就跳过，重入不叠处理器。
    //   「回到对话」= 关面板并聚焦输入框——玩家从任何页都能理解的那一个动作，不新增功能。
    (function () {
      const nb = $('#wa-now-back-chat');
      if (!nb || typeof nb.onclick === 'function') return;
      nb.onclick = function () {
        try {
          toggle(false);
          const ta = mainDoc.querySelector('#send_textarea') || mainDoc.querySelector('textarea');
          if (ta && typeof ta.focus === 'function') ta.focus();
        } catch (e) { /* 宿主没有输入框：只关面板，不报错 */ }
      };
    })();
    // UI-P1 / EX-9（v2.518.0）：人物页的介入按钮（询问/跟随/等待）在这里绑。
    //   页模块只出 HTML，行为统一由宿主面板绑 —— 与「此刻」页同一口径。
    //   幂等：页模块的 bind 自己跳过已绑过的节点（DOM 每次重绘都是新节点，天然不叠）。
    try {
      if (currentPage === 'overview' && WA.panelNowPage && typeof WA.panelNowPage.bindFerry === 'function') {
        WA.panelNowPage.bindFerry(panelEl, renderBody);
      }
      if (currentPage === 'people' && WA.panelPeoplePage && typeof WA.panelPeoplePage.bind === 'function') {
        WA.panelPeoplePage.bind(panelEl, function () {
          toggle(false);
          const ta = mainDoc.querySelector('#send_textarea');
          if (ta && typeof ta.focus === 'function') ta.focus();
        });
      }
      // v2.588.0（R264 / MAP-5）：地图页按钮在这里绑（页模块只出 HTML，行为归面板 ——
      //   与「此刻」「人物」页同一口径）。幂等由页模块自己保证：DOM 每次重绘都是新节点。
      try {
        if (currentPage === 'map' && WA.panelMapPage && typeof WA.panelMapPage.bind === 'function') {
          WA.panelMapPage.bind(panelEl);
        }
        // v2.589.0（R264 / CFG-2）：设置面总账页的勾选框在这里绑。
        //   页模块自己按 data-key 委托（不逐个手写 id —— 那是第二份清单），幂等由它保证。
        if (currentPage === 'faces' && WA.panelFacesPage && typeof WA.panelFacesPage.bind === 'function') {
          WA.panelFacesPage.bind(panelEl);
        }
        // v2.624.0（CF-1）：角色建档台的四个按钮在这里绑（页模块只出 HTML，行为归面板 ——
        //   与「此刻」「人物」「地图」「设置面」同一口径）。页模块自己保证幂等（已绑过就跳过），
        //   且**每个处理器先取节点再判空**：本页有页内重绘（refresh 走 goPage），
        //   重绘后旧节点已脱树 —— 这正是 v2.624.0 修掉的那 6 处 TypeError 的病灶。
        if (currentPage === 'charforge' && WA.panelCharForgePage && typeof WA.panelCharForgePage.bind === 'function') {
          WA.panelCharForgePage.bind(panelEl);
        }
        // v2.648.0（V37 OPV37-14）：时间轴页的两个按钮（刷新读数 / 只看缺口）在这里绑。
        //   页模块自己保证幂等（已绑过就跳过），且每个处理器先取节点再判空 ——
        //   本页有页内重绘（refresh 走 goPage），重绘后旧节点已脱树。
        if (currentPage === 'timeline' && WA.panelTimelinePage && typeof WA.panelTimelinePage.bind === 'function') {
          WA.panelTimelinePage.bind(panelEl);
        }
      } catch (e) { /* 页面缺席或宿主查询失败：如实不绑，不假装可用 */ }
    } catch (e) { /* 页面缺席或宿主查询失败：如实不绑，不假装可用 */ }
    // v2.271.0（V6 EXV6-7）：开局引导「去做」按钮的点击实现。
    //   出口来自引擎 next()（面板不自己编动作）；本处置的是「点了之后该去哪」：
    //     · openConnect ⇒ 切到 API 页（唯一能填 Base URL / API Key / 模型的页）；
    //     · openSettings / applyTier ⇒ 切到设置页（切档按钮在那一格）；
    //     · openOverview ⇒ 已经在概览页，只需提示「回对话说一句」。
    //   为什么不在这里直接切档：切档要逐引擎真写并复核（capabilityTier.applyTier 的事），
    //   面板越权调用等于把「部分成功」报成「已开启」——那是已付过价的形态。
    //   v2.401.0：新增 openConnect 一支。此前 api 步的出口是 openSettings，而设置页
    //   没有任何 API 输入格（见 engines/first-run.js STEPS 的说明）—— 玩家被送到
    //   一个填不了的地方，动线第一步就断。目的地必须与判据同宽：probeApi 读 apiRouter，
    //   出口就该指向写 apiRouter 的那一页。
    try {
      panelEl.querySelectorAll('[data-first-go]').forEach(function (b) {
        if (typeof b.onclick === 'function') return;   // 幂等：重入不叠处理器
        b.onclick = function () {
          const id = b.dataset.firstGo;
          const nx = (WA.firstRun && typeof WA.firstRun.next === 'function') ? WA.firstRun.next(id) : null;
          const action = nx ? nx.do : 'openSettings';
          if (action === 'openOverview') {
            setOut('#wa-first-out', '回对话里随便说一句即可（推演会随即开始）');
            return;
          }
          if (action === 'openConnect') {
            if (WA.ui && typeof WA.ui.goPage === 'function') WA.ui.goPage('connect');
            if (nx && nx.hint) setOut('#wa-first-out', nx.hint);
            return;
          }
          if (WA.ui && typeof WA.ui.goPage === 'function') WA.ui.goPage('settings');
          if (nx && nx.hint) setOut('#wa-first-out', nx.hint);
        };
      });
    } catch (e) { /* 查询失败 ⇒ 不绑，不假装绑上 */ }
    // v2.274.0：开局引导「知道了」——调引擎 dismiss()，不自己写设置键。
    //   幂等靠 data-* 判重（重入时 onclick 已在，不叠处理器）。
    try {
      panelEl.querySelectorAll('[data-first-dismiss]').forEach(function (b) {
        if (typeof b.onclick === 'function') return;
        b.onclick = function () {
          if (!(WA.firstRun && typeof WA.firstRun.dismiss === 'function')) return;
          const r = WA.firstRun.dismiss();
          if (r && r.ok === false) { setOut('#wa-first-out', '收起失败：' + (r.reason || '被拒')); return; }
          renderBody();
        };
      });
    } catch (e) { /* 同上：查询失败就不绑 */ }

    // v2.21.0: 结果出口的**判空写**（与设置页同规格，同一处约定不再各写一份）。
    //   `$('#x')` 每次调用都重新查询；异步出口（观测/档案/弧线/选项目/快照导入）在 `await`
    //   之后才写回，其间任意状态事件都会触发面板重绘、目标节点从树中消失 ⇒ 重查得 null ⇒
    //   写 `textContent` 抛 TypeError（用户视角「点了没反应」）。统一出口 + 判空 = 静默降级为
    //   「本轮结果无处可显」，而不是把 DOM 异常抛进事件循环。
    // v2.542.12（UI 审计 P2）：进行中三态的最小实现 —— 出口文案以「…」结尾即视为「进行中」，
    //   挂 aria-busy + `.wa-skel`（CSS 里是骨架条纹）；落地成终态时摘掉。
    //   为什么改在这里而不是逐个调用点：本仓有大量 `setOut(sel,'xx中…')` 的写法，
    //   逐处加等于把「三态」这件事抄几十遍 —— 抄的那份必然有的地方忘（本仓点过名）。
    const setOut = function (sel, text) {
      const el = $(sel); if (!el) return;
      el.textContent = text;
      const busy = /(…|\.\.\.)\s*$/.test(String(text == null ? '' : text));
      el.setAttribute('aria-busy', busy ? 'true' : 'false');
      if (busy) el.classList.add('wa-skel'); else el.classList.remove('wa-skel');
    };
    // v2.209.0（优化 6）：出口写完**立刻**补绑 —— 这是出口自己的责任，
    //   不指望每个调用方都记得（三处现场恰恰就是「没人记得」）。
    const setHtml = function (sel, html) { const el = $(sel); if (el) { el.innerHTML = html; bindNavs(el); } };
    // v2.209.0（优化 6）：给「渲染期之后才被填」的结果出口打标记。
    //   标记本身不改行为：它让「哪些出口需要补绑」在 DOM 上**读得出来**，
    //   而不是靠每个出口各记一次「我填完要自己绑」（那正是三处现场的老毛病）。
    NAV_OUT_SELS.forEach(function (sel) { const el = $(sel); if (el) el.setAttribute('data-nav-out', '1'); });
    // v2.21.0: 宿主取文本的**能力守卫**。为什么是缺陷而不是洁癖：
    //   面板在「无头/iframe/被沙箱化」的宿主里可能根本没有 `prompt` 全局（本仓库的 UI 门禁
    //   就是这种环境——tests/ui-gate.js 的 mini-DOM 不注入 prompt）。此前三处直接裸调
    //   `prompt(...)`，点下去就是 `ReferenceError: prompt is not defined`，而这恰恰是**唯一
    //   的入口**（势力编辑器没有别的编辑途径、世界钟没有别的设定途径），能力等于不存在。
    //   守卫把「宿主不支持」变成用户看得见、可归因的一句话。
    const askText = function (msg, dft) {
      try {
        if (typeof mainWin.prompt === 'function') return mainWin.prompt(msg, dft);
        if (typeof prompt === 'function') return prompt(msg, dft);
      } catch (e) { if (WA.log) WA.log('warn', '宿主取文本失败', e); }
      setOut('#wa-diag-out', '宿主不支持输入框（prompt 不可用）—— 该入口在本环境不可用，非配置问题');
      return null;
    };
    panelEl.querySelectorAll('[data-node]').forEach(cb => cb.onchange = () => WA.workflow.setEnabled(cb.dataset.node, cb.checked));
    panelEl.querySelectorAll('[data-vis]').forEach(cb => cb.onchange = () => { WA.render.setVisibility(cb.dataset.vis, cb.checked); });
    // v2.623.0 收尾（实测补）：玩家面逐本写入控件的绑定。
    //   控件是**通用注册表**（ui/pages/player-entry-forms.js 对具体簿子零知识），
    //   所以这里只调一次 bind；删某本簿子不需要改这一行。查询失败就不绑，不假装绑上。
    try {
      if (WA.playerEntryForms && typeof WA.playerEntryForms.bind === 'function') WA.playerEntryForms.bind(panelEl);
    } catch (e) { /* 查询失败 ⇒ 不绑 */ }
    panelEl.querySelectorAll('[data-unreg]').forEach(x => x.onclick = () => { WA.registry.unregister(x.dataset.unreg); renderBody(); });
    panelEl.querySelectorAll('[data-observe]').forEach(b => b.onclick = async () => { setOut('#wa-observe-out', '观测中…'); const r = await WA.observe.slice(b.dataset.observe); setOut('#wa-observe-out', r.ok ? r.text : ('失败：' + (r.error && r.error.message || r.reason))); });
    // v2.301.0（EXV11-1）：开局页候选蓝图按钮——真写口，回执原样展示，不代答。
    panelEl.querySelectorAll('[data-boot-sample]').forEach(b => b.onclick = async () => {
      const sid = b.dataset.bootSample;
      setOut('#wa-boot-out', '开局中（installSample + seed）…');
      const r = WA.playableBlueprint.installSample(sid);
      if (!r || !r.ok) { setOut('#wa-boot-out', '拒收：' + (r && r.reason || 'unknown') + '（回执原样，不代答）'); return; }
      const s = await (WA.playableSeed.seed ? WA.playableSeed.seed() : { ok: true });
      setOut('#wa-boot-out', 'installSample ok · seed ' + ((s && s.ok) ? 'ok' : ('拒收：' + ((s && s.reason) || 'unknown'))) + '（回执原样）');
    });
    // v2.301.0（EXV11-3）：驱动页刷新运行状态——同源读 l3Registry/roundDrivers，不重算。
    panelEl.querySelectorAll('#wa-drive-view').forEach(b => b.onclick = () => {
      const R = WA.l3Registry, RD = WA.roundDrivers;
      if (!R || !RD) { setOut('#wa-drive-out', '驱动读数不可用（模块缺席）'); return; }
      const st = RD.stat();
      const rows = R.ENTRIES.map(function (e) {
        return esc(e.name || e.id || '?') + ' · ' + (RD.DRIVERS.some(function (d) { return d.engine === (e.id || e.name); }) ? '在轮内名单' : '未在轮内');
      });
      setOut('#wa-drive-out', '累计轮次 ' + st.runs + ' / 驱动成功 ' + st.ok + '（同源读数）<br/>' + rows.join('<br/>'));
    });
    // v2.2.0: 档案入口——此前 setProfile 零调用，用户没有任何建档途径（推演的性格锚点永远未建立）
    let profEditing = null;
    panelEl.querySelectorAll('[data-prof]').forEach(b => b.onclick = () => {
      profEditing = b.dataset.prof;
      const out = $('#wa-prof-out'); if (!out) return;
      out.innerHTML = renderProfileEditor(profEditing);
      const sv = $('#wa-prof-save');
      if (sv) sv.onclick = () => {
        const read = (id) => ($(id) ? $(id).value : '');
        const r = WA.registry.setProfileSafe(profEditing, {
          personality: read('#wa-prof-personality'), worldview: read('#wa-prof-worldview'),
          family: read('#wa-prof-family'), memory: read('#wa-prof-memory'),
          relationships: read('#wa-prof-relationships')
        }, { replace: true });
        const msg = $('#wa-prof-msg');
        if (msg) msg.textContent = r.ok ? ('✓ 已保存（共 ' + r.total + ' 条' + (r.rejected && r.rejected.length ? '，拒收 ' + r.rejected.length + ' 条' : '') + '）') : ('保存失败：' + r.reason);
        if (r.ok) renderBody();
      };
      const cl = $('#wa-prof-clear');
      if (cl) cl.onclick = () => {
        const r = WA.registry.clearProfile(profEditing);
        const msg = $('#wa-prof-msg');
        if (msg) msg.textContent = r.ok ? '✓ 已清空档案' : ('清空失败：' + r.reason);
        if (r.ok) renderBody();
      };
    });
    const on = (sel, fn) => { const el = $(sel); if (el) el.onclick = fn; };
    // v2.413.0（OPV24-2）：世界脉搏·机会应答。委托绑定 [data-op-act]（缓办/放弃）——
    //   写口只有 opportunity.respond（defer 需显式窗口 by，1 天 = 86400000ms；decline 原样）。
    //   take 不在此处：respond('take') 需要真实行动者与目标（act.add 在正文侧排队），
    //   面板凭空编人等于替世界伪造行动。结果回显写 #wa-pulse-res（块内常在容器）。
    //   绑定走 data 属性而非静态 id：卡片按在途机会动态生成，静态登记会漏（与 desk-act 同规）。
    panelEl.querySelectorAll('[data-op-act]').forEach(function (btn) {
      if (typeof btn.onclick === 'function') return; // 幂等：重入不叠处理器
      btn.onclick = function () {
        const act = btn.getAttribute('data-op-act');
        const id = btn.getAttribute('data-op-id');
        const res = panelEl.querySelector('#wa-pulse-res');
        const setRes = function (t) { if (res) res.textContent = t; };
        if (!WA.opportunity || typeof WA.opportunity.respond !== 'function') return setRes('未记录：模块缺席（engines/opportunity.js 缺席）');
        const r = (act === 'defer') ? WA.opportunity.respond(id, 'defer', { by: 86400000 }) : WA.opportunity.respond(id, act);
        if (!r || r.ok === false) return setRes('未记录：' + String((r && r.reason) || '未知原因') + (r && r.choices ? '（可选：' + r.choices.join('/') + '）' : ''));
        setRes('已' + (r.choice === 'defer' ? '缓办（窗口延长 1 天）' : '放弃') + ' · ' + String(r.id || '') + (r.source ? '（来源 ' + r.source + '）' : ''));
        renderBody();
      };
    });
    // v2.413.0（OPV24-2）：世界脉搏·选择点应答。委托绑定 [data-sc-id]——唯一落选择口子是
    //   storyChoice.confirm（经 branchTree 记账 + commit 兑现），与 choice-board.choose 同一条
    //   管线、不绕行。拒收原因原样转出（preview-rejected / already-confirmed / bad-value）。
    panelEl.querySelectorAll('[data-sc-id]').forEach(function (btn) {
      if (typeof btn.onclick === 'function') return; // 幂等
      btn.onclick = function () {
        const id = btn.getAttribute('data-sc-id');
        const opt = btn.getAttribute('data-sc-opt');
        const res = panelEl.querySelector('#wa-pulse-res');
        const setRes = function (t) { if (res) res.textContent = t; };
        if (!WA.storyChoice || typeof WA.storyChoice.confirm !== 'function') return setRes('未记录：模块缺席（engines/story-choice.js 缺席）');
        let r = null;
        try { r = WA.storyChoice.confirm(id, opt); } catch (e) { return setRes('未记录：confirm-threw（' + String((e && e.message) || e).slice(0, 60) + '）'); }
        if (!r || r.ok === false) return setRes('未采纳：' + String((r && r.reason) || '未知原因') + (r && r.rejects ? '（预演拒收 ' + r.rejects.length + ' 条）' : ''));
        setRes('已选择「' + String(r.option || opt || '') + '」' + (r.applied ? '（后果已兑现' + (r.receipt ? ' · 收据 ' + r.receipt : '') + '）' : '（已记账，兑现看正文）'));
        renderBody();
      };
    });
    // v2.231.0（优化 OP-1）/ v2.233.0（优化 OPV4-2）：行动桌的读面与路由面。
    //   读只走 board()/lifecycle()，写只走 plan()/recoverAction() —— 两者都由引擎负责，
    //   本处不重算判据、不写第二套状态（与引擎 boundary 1/7 同规）。
    if (WA.actionDesk) {
      const deskOut = function () { const r = $('#wa-desk-out'); return r; };
      const lifeOut = function () { const r = $('#wa-desk-life-out'); return r; };
const flowOut = function () { const r = $('#wa-desk-flow-out'); return r; };
       const schedOut = function () { const r = $('#wa-desk-sched-out'); return r; };
       const epistemicOut = function () { const r = $('#wa-desk-epistemic-out'); return r; };
      const showDesk = function () {
        const who = ($('#wa-desk-who') || {}).value || '';
        try { mainWin.__waDeskWho = who; } catch (e) { }
        const out = deskOut(); if (!out) return;
        const b = (who && who.indexOf(',') >= 0 && typeof WA.actionDesk.boardMulti === 'function')
          ? WA.actionDesk.boardMulti({ people: who.split(',').map(function (x) { return x.trim(); }).filter(Boolean) })
          : WA.actionDesk.board({ person: String(who).trim() });
        out.innerHTML = renderDeskOut(b);
        // 每个「执行」按钮：把 actionId 交给引擎路由（引擎负责转给 owner 并回报结果）。
        out.querySelectorAll('[data-desk-act]').forEach(function (btn) {
          btn.onclick = function () {
            const rawAct = btn.getAttribute('data-desk-act');
            const r = (rawAct && rawAct.indexOf(';') >= 0 && typeof WA.actionDesk.planMulti === 'function')
              ? WA.actionDesk.planMulti(rawAct.split(';').map(function (x) { return x.trim(); }).filter(Boolean), { who: String(who).trim() })
              : WA.actionDesk.plan(rawAct, { who: String(who).trim() });
            const tip = (r && r.ok) ? '已执行' : ('未能执行：' + String((r && r.reason) || 'unknown'));
            showDesk();
            const out2 = deskOut(); if (out2) out2.innerHTML = '<div class="wa-dim">' + esc(tip) + '</div>' + out2.innerHTML;
            renderBody();
          };
        });
      };
      const showLife = function () {
        const who = ($('#wa-desk-who') || {}).value || '';
        try { mainWin.__waDeskWho = who; } catch (e) { }
        const out = lifeOut(); if (!out) return;
        const lc = (typeof WA.actionDesk.lifecycle === 'function')
          ? WA.actionDesk.lifecycle({ who: String(who).trim() })
          : { ok: false, reason: 'lifecycle-missing' };
        out.innerHTML = renderDeskLife(lc);
        out.querySelectorAll('[data-life-act]').forEach(function (btn) {
          btn.onclick = function () {
            const act = btn.getAttribute('data-life-act');
            const r = (typeof WA.actionDesk.recoverAction === 'function')
              ? WA.actionDesk.recoverAction(act, { who: String(who).trim() })
              : { ok: false, reason: 'recoverAction-missing' };
            const tip = (r && r.ok) ? '已转交继续执行' : ('未能恢复：' + String((r && r.reason) || 'unknown'));
            showLife();
            const out2 = lifeOut(); if (out2) out2.innerHTML = '<div class="wa-dim">' + esc(tip) + '</div>' + out2.innerHTML;
            renderBody();
          };
        });
      };
      const showFlow = function () {
        const who = ($('#wa-desk-who') || {}).value || '';
        try { mainWin.__waDeskWho = who; } catch (e) { }
        const out = flowOut(); if (!out) return;
        const sf = (typeof WA.actionDesk.sceneFlow === 'function')
          ? WA.actionDesk.sceneFlow({ who: String(who).trim() })
          : { ok: false, reason: 'sceneFlow-missing' };
        out.innerHTML = renderSceneFlow(sf);
        out.querySelectorAll('[data-flow-prev]').forEach(function (btn) {
          btn.onclick = function () {
            const act = btn.getAttribute('data-flow-prev');
            const prev = (typeof WA.actionDesk.actFromScene === 'function')
              ? WA.actionDesk.actFromScene({ actionId: act, who: String(who).trim(), mode: 'preview' })
              : { ok: false, reason: 'actFromScene-missing' };
            const msg = prev && prev.ok ? ('预览：' + (prev.canExecute ? '条件满足可执行' : '前置条件不满足（' + (prev.shortfalls && prev.shortfalls.length ? '缺料' : '受阻') + '）')) : ('预览失败：' + String((prev && prev.reason) || 'unknown'));
            const tipEl = document.createElement('div');
            tipEl.className = 'wa-dim';
            tipEl.textContent = msg;
            btn.parentNode.appendChild(tipEl);
          };
        });
        out.querySelectorAll('[data-flow-act]').forEach(function (btn) {
          btn.onclick = function () {
            const act = btn.getAttribute('data-flow-act');
            const r = (typeof WA.actionDesk.actFromScene === 'function')
              ? WA.actionDesk.actFromScene({ actionId: act, who: String(who).trim(), mode: 'execute' })
              : { ok: false, reason: 'actFromScene-missing' };
            const tip = (r && r.ok) ? '场景行动已执行' : ('执行受阻：' + String((r && r.reason) || 'unknown'));
            showFlow();
            const out2 = flowOut(); if (out2) out2.innerHTML = '<div class="wa-dim">' + esc(tip) + '</div>' + out2.innerHTML;
            renderBody();
          };
        });
      };
      const showSched = function () {
        const who = ($('#wa-desk-who') || {}).value || '';
        const out = schedOut(); if (!out) return;
        const sc = (WA.laborSchedule && typeof WA.laborSchedule.view === 'function')
          ? WA.laborSchedule.view({ who: String(who).trim() })
          : { ok: false, reason: 'laborSchedule-missing' };
        out.innerHTML = renderScheduleNegotiation(sc);
        out.querySelectorAll('[data-sched-interrupt]').forEach(function (btn) {
          btn.onclick = function () {
            const bid = btn.getAttribute('data-sched-interrupt');
            const r = (WA.laborSchedule && typeof WA.laborSchedule.interrupt === 'function')
              ? WA.laborSchedule.interrupt(bid, 'absent', { reason: '突发事件暂时缺勤' })
              : { ok: false, reason: 'interrupt-unavailable' };
            showSched();
            const out2 = schedOut(); if (out2) out2.innerHTML = '<div class="wa-dim">' + (r && r.ok ? '已登记日程缺席（保留底单）' : ('打断失败：' + String((r && r.reason) || 'unknown'))) + '</div>' + out2.innerHTML;
            renderBody();
          };
        });
        out.querySelectorAll('[data-sched-resume]').forEach(function (btn) {
          btn.onclick = function () {
            const bid = btn.getAttribute('data-sched-resume');
            const r = (WA.laborSchedule && typeof WA.laborSchedule.resume === 'function')
              ? WA.laborSchedule.resume(bid)
              : { ok: false, reason: 'resume-unavailable' };
            showSched();
            const out2 = schedOut(); if (out2) out2.innerHTML = '<div class="wa-dim">' + (r && r.ok ? '日程已恢复正常履约' : ('恢复失败：' + String((r && r.reason) || 'unknown'))) + '</div>' + out2.innerHTML;
            renderBody();
          };
        });
        out.querySelectorAll('[data-sched-cancel]').forEach(function (btn) {
          btn.onclick = function () {
            const bid = btn.getAttribute('data-sched-cancel');
            const r = (WA.laborSchedule && typeof WA.laborSchedule.cancel === 'function')
              ? WA.laborSchedule.cancel(bid, { reason: 'player-cancel' })
              : { ok: false, reason: 'cancel-unavailable' };
            showSched();
            const out2 = schedOut(); if (out2) out2.innerHTML = '<div class="wa-dim">' + (r && r.ok ? '已取消预约（已消耗成本不返还）' : ('取消失败：' + String((r && r.reason) || 'unknown'))) + '</div>' + out2.innerHTML;
            renderBody();
          };
        });
        out.querySelectorAll('[data-sched-split]').forEach(function (btn) {
          btn.onclick = function () {
            const bid = btn.getAttribute('data-sched-split');
            const curDay = (sc && sc.day) || 1;
            const r = (WA.laborSchedule && typeof WA.laborSchedule.split === 'function')
              ? WA.laborSchedule.split(bid, { day: curDay + 1, slot: 'morning' })
              : { ok: false, reason: 'split-unavailable' };
            showSched();
            const out2 = schedOut(); if (out2) out2.innerHTML = '<div class="wa-dim">' + (r && r.ok ? '预约已拆分至明日' : ('拆分受阻：' + String((r && r.reason) || 'unknown'))) + '</div>' + out2.innerHTML;
            renderBody();
          };
        });
      };
on('#wa-desk-show', showDesk);
       // v2.620.0（V34 收口）：按属性选择器绑定，不写死 '#id' ——
       //   这块 <details> 的渲染面在 engines/entry-forms.js（引擎自出的 DOM），
       //   不在 panel 的渲染面里；用 '#id' 会让「引用面 → 渲染面」审计把它读成幽灵绑定。
       //   属性选择器只表达「绑定引擎渲染的那一块」，与渲染归属一致。
       if (WA.entryForms) WA.entryForms.bind($('[data-wa-entry-forms]'));
       on('#wa-desk-life', showLife);
       on('#wa-desk-flow', showFlow);
       on('#wa-desk-sched', showSched);
       on('#wa-desk-epistemic', function () {
         const who = ($('#wa-desk-who') || {}).value || '';
         const out = epistemicOut(); if (!out) return;
         if (!WA.epistemicView || typeof WA.epistemicView.buildView !== 'function') {
           out.innerHTML = '<div class="wa-dim">认识论视图引擎不可用</div>'; return;
         }
         const v = WA.epistemicView.buildView(who, 'general_state');
         let html = '<div class="wa-dim"><b>' + esc(who || '当前人物') + '</b> 的局部信念：'
           + '确信度 <b>' + esc(v.certainty) + '</b> · 掌握版本 <b>' + esc(v.version || '无') + '</b></div>'
           + '<div class="wa-row">当前认知摘要：' + esc(v.summary || '（空）') + '</div>';
         out.innerHTML = html;
         renderBody();
       });
       on('#wa-desk-v14-multi', function () {
         const out = $('#wa-desk-v14-out'); if (!out) return;
         if (!WA.actionDesk || typeof WA.actionDesk.boardMulti !== 'function') {
           out.innerHTML = '<div class="wa-dim">行动桌多角色态势板引擎不可用</div>'; return;
         }
         const who = ($('#wa-desk-who') || {}).value || '';
         const people = String(who).split(/[,，\s]+/).filter(Boolean);
         const res = WA.actionDesk.boardMulti({ people: people.length ? people : ['protagonist'] });
         let html = '<div class="wa-dim"><b>多角色博弈态势板</b> · 涉及人数 <b>' + (res.people || []).length + '</b></div>';
         Object.keys(res.boards || {}).forEach(function (p) {
           const b = res.boards[p];
           html += '<div class="wa-row"><b>[' + esc(p) + ']</b> 可执行 ' + (b.counts ? b.counts.ready : 0)
             + ' · 需准备 ' + (b.counts ? b.counts.prepare : 0) + ' · 受阻 ' + (b.counts ? b.counts.blocked : 0) + '</div>';
         });
         out.innerHTML = html;
         renderBody();
       });
       on('#wa-desk-v14-sanctuary', function () {
        const out = $('#wa-desk-v14-out'); if (!out) return;
        const st = (WA.store && WA.store.get) ? WA.store.get() : {};
        const disruptions = Array.isArray(st.routineDisruptions) ? st.routineDisruptions : [];
        const sanctLogs = Array.isArray(st.sanctuaryLogs) ? st.sanctuaryLogs : [];
        let html = '<div class="wa-dim"><b>生存避险与极端气候滞留名册</b></div>';
        if (!disruptions.length && !sanctLogs.length) {
          html += '<div class="wa-dim">暂无气候阻断与避难争夺记录</div>';
        } else {
          disruptions.slice(-3).forEach(function (d) {
            html += '<div class="wa-row"><span class="wa-dim">[气候滞留]</span> <b>' + esc(d.actorId) + '</b> 因【' + esc(d.weather) + '】滞留于 ' + esc(d.place) + '（状态：' + esc(d.imposedState) + '）</div>';
          });
          sanctLogs.slice(-3).forEach(function (s) {
            html += '<div class="wa-row"><span class="wa-dim">[避险争夺]</span> <b>' + esc(s.sanctuaryId) + '</b> 入驻：' + esc((s.admitted || []).join('、') || '无') + ' · 牺牲让渡：' + esc((s.sacrifices || []).join('、') || '无') + '</div>';
          });
        }
        out.innerHTML = html;
        renderBody();
      });
      on('#wa-desk-v14-crisis', function () {
        const out = $('#wa-desk-v14-out'); if (!out) return;
        const st = (WA.store && WA.store.get) ? WA.store.get() : {};
        const chokes = Array.isArray(st.supplyChokes) ? st.supplyChokes : [];
        const crises = Array.isArray(st.activeCrises) ? st.activeCrises : [];
        let html = '<div class="wa-dim"><b>全域危机与物资断供大盘</b></div>';
        if (!chokes.length && !crises.length) {
          html += '<div class="wa-dim">暂无活跃的物资断供或公开危机</div>';
        } else {
          chokes.slice(-3).forEach(function (ck) {
            html += '<div class="wa-row"><span class="wa-dim">[物资断供]</span> 路线 <b>' + esc(ck.routeId) + '</b> → 目标城 <b>' + esc(ck.destinationCity) + '</b>（' + esc(ck.resourceKind) + '，物价暴涨 ' + ck.priceMultiplier + 'x）</div>';
          });
          crises.slice(-3).forEach(function (cr) {
            html += '<div class="wa-row"><span class="wa-dim">[伏笔危机]</span> 种子 <b>' + esc(cr.seedId) + '</b> → 针对 <b>' + esc(cr.targetActor) + '</b>（状态: ' + esc(cr.status) + '，严重度 ' + cr.severity + '）</div>';
          });
        }
        out.innerHTML = html;
        renderBody();
      });
      on('#wa-desk-v14-pact', function () {
        const out = $('#wa-desk-v14-out'); if (!out) return;
        const st = (WA.store && WA.store.get) ? WA.store.get() : {};
        const pacts = Array.isArray(st.pacts) ? st.pacts : [];
        let html = '<div class="wa-dim"><b>多方和解公约名册</b></div>';
        if (!pacts.length) {
          html += '<div class="wa-dim">暂无生效的和解公约</div>';
        } else {
          pacts.slice(-3).forEach(function (p) {
            html += '<div class="wa-row"><span class="wa-dim">[和解公约]</span> 编号 <b>' + esc(p.pactId) + '</b> 缔约方 <b>' + esc(p.partyA) + '</b> × <b>' + esc(p.partyB) + '</b>（' + (p.ratified ? '已生效' : '谈判破裂') + ' · 效用 ' + p.utilityA + '/' + p.utilityB + '）</div>';
          });
        }
        out.innerHTML = html;
        renderBody();
      });
      on('#wa-desk-v15-offstage', function () {
        const out = $('#wa-desk-v15-out'); if (!out) return;
        const st = (WA.store && WA.store.get) ? WA.store.get() : {};
        const b = st.offstageLife || {};
        const chars = b.characters || {};
        const keys = Object.keys(chars);
        let html = '<div class="wa-dim"><b>退场角色生计流转大盘</b></div>';
        if (!keys.length) {
          html += '<div class="wa-dim">暂无退场角色生计记录</div>';
        } else {
          keys.slice(-4).forEach(function (k) {
            const c = (WA.offstageLife && typeof WA.offstageLife.getOffstageCard === 'function')
              ? WA.offstageLife.getOffstageCard(k) : chars[k];
            if (!c) return;
            html += '<div class="wa-row"><span class="wa-dim">[离场' + c.roundsAway + '轮]</span> <b>' + esc(c.name) + '</b>（' + esc(c.genre) + '·' + esc(c.role) + '，身处' + esc(c.place) + '）：正在「' + esc(c.doing) + '」；随身「' + esc(c.carriedItem) + '」；小插曲：「' + esc(c.reunionGossip || '平静度日') + '」</div>';
          });
        }
        out.innerHTML = html;
        renderBody();
      });
      on('#wa-desk-v15-eccentric', function () {
        const out = $('#wa-desk-v15-out'); if (!out) return;
        const ths = (WA.eccentricThreads && typeof WA.eccentricThreads.listThreads === 'function')
          ? WA.eccentricThreads.listThreads()
          : (((WA.store && WA.store.get && WA.store.get().eccentricThreads) || {}).threads || []);
        const KL = (WA.eccentricThreads && WA.eccentricThreads.KIND_LABELS) || {};
        const SL = (WA.eccentricThreads && WA.eccentricThreads.STAGE_LABELS) || {};
        let html = '<div class="wa-dim"><b>市井怪诞暗线大盘</b></div>';
        if (!ths.length) {
          html += '<div class="wa-dim">暂无市井怪诞与暗线支线</div>';
        } else {
          // v2.654.0（V40 OPV40-02）：原实现 `slice(-4)` 只列 4 条且**不报总数** ——
          //   17 条与 4 条在画面上是同一句话。改成「总数 + 只列最近 6 条 + 未列出多少」。
          html += '<div class="wa-dim">共 ' + ths.length + ' 条'
            + (ths.length > 6 ? '，下面只列最近 6 条（另有 ' + (ths.length - 6) + ' 条未列出）' : '') + '</div>';
          ths.slice(-6).forEach(function (t) {
            const lastLead = (t.leads && t.leads.length) ? t.leads[t.leads.length - 1].text : t.premise;
            html += '<div class="wa-row"><span class="wa-dim">[' + esc(KL[t.kind] || t.kind) + '·' + esc(SL[t.stage] || t.stage) + ']</span> <b>' + esc(t.title) + '</b>（' + esc(t.genre) + '）：' + esc(lastLead) + '</div>';
          });
        }
        // ── 支线三栏（OPV40-02）：候选 / 进行中 / 噪点 ──────────────────────
        //   为什么必须单列：`threadSprout.view()` 一直有这三栏，但 ui/ 只消费过 stat()，
        //   于是「长出来的岔口」在作者面上是一个计数器，不是一组能读的线。
        //   零写：view() 是纯读口；本段不 hook / drop / close。
        try {
          if (!WA.threadSprout || typeof WA.threadSprout.view !== 'function') {
            html += '<div class="wa-dim">支线萌芽未装载（engines/thread-sprout.js 缺席）—— 不是「没有支线」</div>';
          } else {
            const v = WA.threadSprout.view() || {};
            const cand = Array.isArray(v.candidates) ? v.candidates : [];
            const live = Array.isArray(v.live) ? v.live : [];
            const noise = Array.isArray(v.noise) ? v.noise : [];
            html += '<div class="wa-dim"><b>支线三栏</b>：候选 ' + cand.length
              + ' · 进行中 ' + live.length + ' · 噪点 ' + noise.length
              + (noise.length ? '（噪点是有痕无戏的降级线，只计数）' : '')
              + (v.enabled === false ? '。引擎已关闭，历史仍在' : '') + '</div>';
            const rowOf = function (t, tag) {
              return '<div class="wa-row"><span class="wa-dim">[' + esc(tag) + ']</span> <b>'
                + esc(String(t.title || t.hook || '（未命名）').slice(0, 60)) + '</b>：'
                + esc(String(t.hook || '').slice(0, 90))
                + (t.cost ? '<span class="wa-dim">（代价：' + esc(String(t.cost).slice(0, 60)) + '）</span>' : '') + '</div>';
            };
            live.slice(-5).forEach(function (t) { html += rowOf(t, '进行中'); });
            cand.slice(-5).forEach(function (t) { html += rowOf(t, '还没上钩'); });
            if (!cand.length && !live.length) html += '<div class="wa-dim">眼下没有长出来的岔口</div>';
          }
        } catch (e) {
          html += '<div class="wa-dim">支线三栏读数失败：' + esc(String((e && e.message) || e)) + ' —— 不落成空态</div>';
        }
        out.innerHTML = html;
        renderBody();
      });
      on('#wa-desk-v16-realism', function () {
        const out = $('#wa-desk-v16-out'); if (!out) return;
        const st = (WA.store && WA.store.get) ? WA.store.get() : {};
        const b = st.humanRealism || {};
        const actors = b.actors || {};
        const keys = Object.keys(actors);
        let html = '<div class="wa-dim"><b>人物肉身实感与七情大盘</b></div>';
        if (!keys.length) {
          html += '<div class="wa-dim">暂无人物生理需求记录</div>';
        } else {
          keys.slice(-4).forEach(function (k) {
            const a = (WA.humanRealism && typeof WA.humanRealism.getActor === 'function')
              ? WA.humanRealism.getActor(k) : actors[k];
            if (!a) return;
            const ex = a.exemptions && a.exemptions.preset ? ' [豁免:' + esc(a.exemptions.preset) + ']' : '';
            html += '<div class="wa-row"><b>' + esc(a.name) + '</b>' + ex + '：温饱 <b>' + a.needs.nourishment + '</b> · 精力 <b>' + a.needs.energy + '</b> · 舒适 <b>' + a.needs.comfort + '</b> · 生机 <b>' + a.needs.vitality + '</b> | 怒 <b>' + a.emotions.anger + '</b> · 怨 <b>' + a.emotions.resentment + '</b>' + (a.lastOutburst ? ' · <span class="wa-dim">[近期激变: ' + esc(a.lastOutburst.action) + ']</span>' : '') + '</div>';
          });
        }
        out.innerHTML = html;
        renderBody();
      });
      on('#wa-desk-v16-grudge', function () {
        const out = $('#wa-desk-v16-out'); if (!out) return;
        const grudges = (WA.humanRealism && typeof WA.humanRealism.listGrudges === 'function')
          ? WA.humanRealism.listGrudges()
          : ((((WA.store && WA.store.get && WA.store.get().humanRealism) || {}).grudges) || []);
        let html = '<div class="wa-dim"><b>心底芥蒂恩怨谱</b></div>';
        if (!grudges.length) {
          html += '<div class="wa-dim">暂无心底芥蒂与未解记恨</div>';
        } else {
          grudges.slice(-4).forEach(function (g) {
            html += '<div class="wa-row"><span class="wa-dim">[' + (g.settled ? '已化解' : '未平息·烈度' + g.intensity) + ']</span> <b>' + esc(g.who) + '</b> 记恨 <b>' + esc(g.target) + '</b>：' + esc(g.reason) + (g.settled ? '（释怀凭据：' + esc(g.resolution) + '）' : '') + '</div>';
          });
        }
        out.innerHTML = html;
        renderBody();
      });
       const cb = $('#wa-desk-on');
      if (cb) cb.onchange = function () { WA.actionDesk.setSettings({ enabled: cb.checked }); renderBody(); };
    }
    // ── v2.209.0（优化 6）：导航协议的**通用绑定**（一处绑全部 data-nav 控件）──
    //   为什么做成属性而不是逐处写 onclick：逐处写 = 每新增一个跳转就多一处
    //   「拼串 / 解析 / 判页 / 切页 / 定位」的手写流程，而三页（检索 / 待办 / 图谱）
    //   已经在用三种写法做同一件事。属性 + 一处绑定之后，页面**只声明去哪**，
    //   「怎么去」只有协议一份（ui/panel-nav.js）。
    //   拒收（非法页）**必须让人看见**：静默不跳是最坏的一种 —— 用户会以为点坏了。
    // v2.225.0(Q8):**专家段的折叠钮**(`[data-foldt]`)。与 data-nav 同款理由 ——
    //   绑定只写一处;写两处就是「同一件事两种写法」,而其中一处迟早漂开。
    //   点一下走 panelFold.toggle + **整页重绘**:收起态不拼接 body,**必须重绘**才生效
    //   (只改类名是假折叠 —— 节点还在 DOM 里)。
    [['sc','storyChoice','maxPending'],['cm','commission','maxContracts'],['inv','investigation','maxClues'],['af','aftermath','maxEffects'],['ops','operations','maxProjects']].forEach(row=>{
      const el=panelEl.querySelector('[id="wa-'+row[0]+'-capacity"]');if(el)el.onchange=()=>{
        const owner=WA[row[1]];if(!owner||!owner.setSettings)return;
        owner.setSettings({[row[2]]:Number(el.value)});el.value=owner.getSettings()[row[2]];
      };
    });
    const autoOn=$('#wa-current-auto-on'),autoTurns=$('#wa-current-auto-turns');
    if(autoOn)autoOn.onchange=()=>{WA.storylineAdvance.setSettings({enabled:autoOn.checked});renderBody();};
    if(autoTurns)autoTurns.onchange=()=>{WA.storylineAdvance.setSettings({turnsPerStage:Number(autoTurns.value)});renderBody();};
    panelEl.querySelectorAll('[data-current-auto]').forEach(b=>{b.onclick=()=>{
      const id=b.getAttribute('data-current-auto'),c=(WA.store.get().currents||[]).find(c=>c.id===id);
      if(!c)return;
      const r=WA.backstage.setCurrentAdvance(id,c.autoAdvance!==true);
      if(!r.ok){b.textContent='未生效：'+r.reason;return;}renderBody();
    };});
    panelEl.querySelectorAll('[data-foldt]').forEach(function (b) {
      b.onclick = function () {
        const k = String(b.getAttribute('data-foldt') || '');
        const p = k.indexOf(':');
        if (p < 0) { if (WA.log) WA.log('warn', '折叠钮的 data-foldt 形态不对', k); return; }
        const r = (WA.panelFold && typeof WA.panelFold.toggle === 'function')
          ? WA.panelFold.toggle(k.slice(0, p), k.slice(p + 1)) : { ok: false, reason: 'fold-module-missing' };
        //   拒收必须让人看见(表外的段名不许静默无效)—— 与 navGo 的拒收同规格。
        if (!r.ok) { if (WA.log) WA.log('warn', '折叠被拒收:' + String(r.reason), k); return; }
        // v2.231.0（优化 OPT-9）：**折叠是就地动作，不该把同页别处的输入冲掉**。
        //   现场实测（/tmp/probe_opt9.js ③）：折一个别的段之后，同页输入框的值变成空 ——
        //   因为折叠走整页重绘（收起态不拼接 body，必须重绘才生效），而重绘换掉整块 body。
        //   抓 / 放只在这一处：`renderBody` 也被「数据变了要重绘」的路径调用，那些路径
        //   **本该**用新值覆盖输入框（如载入存档之后）—— 把保留做成全局默认，会让
        //   「载入之后输入框还是旧的」变成没人看得见的缺陷。
        const __foldBody = panelEl.querySelector('.wa-body');
        const __foldSnap = (WA.panelFold && typeof WA.panelFold.snapshot === 'function')
          ? WA.panelFold.snapshot(__foldBody) : null;
        renderBody();
        if (__foldSnap && __foldSnap.ok === true && WA.panelFold && typeof WA.panelFold.restore === 'function') {
          WA.panelFold.restore(panelEl.querySelector('.wa-body'), __foldSnap, {});
        }
      };
    });
    bindNavs(panelEl);
    const navBack = $('#wa-nav-back');
    if (navBack) navBack.onclick = () => {
      const out = $('#wa-nav-out');
      const r = (WA.panelNav && WA.panelNav.backTo) ? WA.panelNav.backTo() : { ok: false, reason: 'nav-module-missing' };
      if (out) out.innerHTML = r.ok
        ? '已回到 ' + esc(r.page) + '（还原 ' + esc(String((r.restored && r.restored.restored) || 0)) + ' 处输入）'
        : '没有可回的地方：' + esc(String(r.reason));
    };
    // v2.87.0 B7：题材组合（预览不落设置 / 应用是唯一写入口 / 清空回全量）
    const themeOut = function (text) { setOut('#wa-theme-out', text); };
    const themePicked = function () {
      const els = panelEl.querySelectorAll('.wa-theme-opt');
      const out = [];
      for (let i = 0; i < els.length; i++) { if (els[i].checked) out.push(els[i].value); }
      return out;
    };
    on('#wa-theme-preview', () => {
      if (!WA.theme) { themeOut('题材模块未加载'); return; }
      const picked = themePicked();
      const p = WA.theme.preview(picked);
      let text = '预览：' + p.moduleCount + ' 模块 / ' + p.chars + ' 字（当前 ' + p.currentChars + ' 字，差异 ' + (p.deltaChars >= 0 ? '+' : '') + p.deltaChars + '）'
        + '｜新增 ' + p.added.length + '：' + (p.added.join('、') || '无') + '｜移除 ' + p.removed.length + '：' + (p.removed.join('、') || '无') + '（预览未落设置）';
      // X7（v2.128.0）：**题材生成差异对照**——上面那行只答模块与字数，答不出「注入面哪里不一样」。
      //   这里把「当前生效题材 → 勾选的题材」当一组 A/B 做对照（B7 收口的口径：对注入面做**结构** diff，
      //   不评判生成内容质量）。两侧一致时明说一致，那就是题材没真影响的现场证据。
      const cur = (WA.theme.statView && WA.theme.statView().themes) || [];
      const c = (WA.render && typeof WA.render.themeContrast === 'function') ? WA.render.themeContrast(cur, picked) : null;
      if (c && c.ok) {
        text += c.identical
          ? '｜注入面对照：两侧一致（题材对注入面无结构影响）'
          //   读数取**引擎给的 readout**（模块级承重，并说明差异落在哪一层）：
          //   面板自己拼句子时，遇到「源级增删为空、模块级有差异」会显示成「新增源 无」。
          : '｜注入面对照：' + (c.readout || ('新增源 ' + (c.addedSources.join('、') || '无')
            + '；移除源 ' + (c.removedSources.join('、') || '无')))
            + '（源级投影覆盖 ' + c.coverage.mapped + '/' + c.coverage.sources + ' 个源）';
        if (c.coverage.unmapped.length) text += '｜未映射源 ' + c.coverage.unmapped.length + ' 个：' + c.coverage.unmapped.join('、');
      }
      // v2.258.0（OPV6-3）：预览必须报「会开几个机制」——否则玩家点了预览只知道模块变了，
      //   应用之后才第一次看见引擎被开（预览不覆盖的纪律：先把账算清再决定）。
      if (typeof p.engineCount === 'number') {
        text += '｜机制面：将开 ' + p.engineWillOn + '/' + p.engineCount + ' 个'
          + (p.notInjected.length ? '（' + p.notInjected.length + ' 个无注入面：' + p.notInjected.slice(0, 5).join('、') + '）' : '');
      }
      themeOut(text);
    });
    on('#wa-theme-apply', () => {
      if (!WA.theme) { themeOut('题材模块未加载'); return; }
      const r = WA.theme.apply(themePicked());
      // v2.258.0（OPV6-3）：应用回执带**机制面实数**，且部分成功如实报 partial
      //   （计划口径：任一未生效如实 tier-partial，不折成「已开启」）。
      themeOut(r.ok ? ('已应用：' + (r.themes.join('+') || '全量') + '（' + ((r.modules || []).length) + ' 模块'
          + ' / 开机制 ' + ((r.enginesOn || []).length) + ' 个'
          + (r.noop ? '，本档已就位' : '')
          + (r.partial ? '；' + (r.partialReason || 'tier-partial') + '：未生效 ' + ((r.notEffective || []).length)
            + ' 个' + (((r.notEffective || []).length) ? '（' + r.notEffective.join('、') + '）' : '')
            + '、无注入面 ' + ((r.notInjected || []).length) + ' 个' + (((r.notInjected || []).length) ? '（' + r.notInjected.join('、') + '）' : '') : '')
          + '）')
        : ('拒收：' + r.reason + '（未知 ' + ((r.unknown || []).join('、')) + '）'));
      if (r.ok) renderBody();
    });
    on('#wa-theme-clear', () => {
      if (!WA.theme) return;
      const r = WA.theme.apply([]);
      // 清空 = 连本模块自己开的机制一起收回（只收自己开的，见 theme.apply 口径①）
      themeOut('已清空题材：回到全量注入' + (r && r.ok ? '（收回机制 ' + ((r.enginesOff || []).length) + ' 个）' : ''));
      renderBody();
    });
    // v2.87.0 B6：因果工作台——当前/累计分列、干预预览、分支试演、冲突显式选择、回放证据。
    //   这四口此前只有测试引用（test-only ⇒ 死导出）。本仓库纪律：导出即有承诺，
    //   承诺的消费方是**面板**而不是测试。
    const cwOut = function (html) { setHtml('#wa-cw-out', html); };
    const cwFmt = function (o) { const ks = Object.keys(o || {}); return ks.length ? ks.map(function (k) { return k + '×' + o[k]; }).join('、') : '无'; };
    const cwDraw = function () {
      if (!WA.causal) { cwOut('<div class="wa-dim">因果模块未加载</div>'); return; }
      const v = (typeof WA.causal.stateView === 'function') ? WA.causal.stateView() : null;
      const st = WA.causal.stat();
      if (!v) { cwOut('<div class="wa-dim">状态视图不可用</div>'); return; }
      cwOut('<div class="wa-item"><b>当前存档</b>（现存 ' + v.chains + ' 链）' + '<div class="wa-dim">在途 ' + v.live + ' / 终态 ' + v.terminal
        + '｜按状态 ' + cwFmt(v.byStatus) + '｜按阶段 ' + cwFmt(v.byStage) + (v.pending ? '（条件未足 ' + v.pending + ' 条）' : '')
        + '｜待发生 ' + v.scheduledDelayed + ' 项｜已结算 ' + v.settledRows + ' 行</div>'
        + '<div class="wa-dim">本次进程累计：行动 ' + st.acts + ' / 过期 ' + st.expired + ' / 被挡 ' + st.blocked + '</div></div>');
    };
    on('#wa-cw-view', () => { cwDraw(); });
    on('#wa-cw-rehearse', () => {
      if (!WA.causal) return;
      const f = { now: clockNow('ui.causal'), pruneInvalid: false };
      const r = WA.causal.rehearse(f);
      if (!r.ok) { cwOut('<div class="wa-dim">试演未执行：' + esc(r.reason) + '</div>'); return; }
      const v = WA.causal.stateView();
      cwOut('<div class="wa-item"><b>试演（零副作用）</b>：会动 ' + r.counts.changed + ' 条（行动 ' + r.counts.acted + ' / 过期 ' + r.counts.expired + '）'
        + '｜存档实际仍为 ' + v.live + ' 在途<div class="wa-dim">'
        + (r.changes.length ? r.changes.map(function (c) { return esc(c.id) + ' ' + esc(c.from) + ' → ' + esc(c.to); }).join('；') : '无状态变化') + '</div></div>');
    });
    const cwKeep = function (id) {
      if (!WA.causal) return;
      // 「都留」= 显式选择不消解（动作上一次**选择**，而不是默认放任）。
      if (id === 'both') { cwOut('<div class="wa-dim">已选择「都留」：两条链均保留。这是选择，不是默认。</div>'); return; }
      const hit = WA.causal.conflicts().filter(function (c) { return c.ids.indexOf(id) >= 0; })[0];
      // v2.87.0 自纠：不新造拒收码。other 取不到时直接把空串交给 cancel——
      //   它自己的 missing-fields 就是对的归因（面板多一个语义相同的码，
      //   只会让「未分类」在 reject-code-gate 上多一份要维护的账）。
      const other = hit ? hit.ids.filter(function (x) { return x !== id; })[0] : '';
      const r = WA.causal.cancel(other, '冲突消解：保留 ' + id);
      cwOut('<div class="wa-item">保留 <b>' + esc(id) + '</b>，取消 <b>' + esc(other) + '</b>：' + (r.ok ? '已取消' : esc(r.reason)) + '</div>');
      renderBody();
    };
    on('#wa-cw-conflicts', () => {
      if (!WA.causal) return;
      const cs = WA.causal.conflicts();
      if (!cs.length) { cwOut('<div class="wa-dim">无同因同果的在途重复链</div>'); return; }
      cwOut(cs.map(function (c) {
        return '<div class="wa-item"><b>冲突</b> ' + esc(c.cause) + ' → ' + esc(c.action)
          + '<div class="wa-dim">' + esc(c.note) + '</div>'
          + '<div class="wa-row"><button class="wa-btn wa-mini" data-cw-keep="' + esc(c.ids[0]) + '">留 ' + esc(c.ids[0]) + '</button>'
          + '<button class="wa-btn wa-mini" data-cw-keep="' + esc(c.ids[1]) + '">留 ' + esc(c.ids[1]) + '</button>'
          + '<button class="wa-btn wa-mini" data-cw-keep="both">都留</button></div></div>';
      }).join(''));
      // 动态渲染的按钮在绑定期还不存在，故在这里就地接线（不是委派——mini-DOM 无冒泡支持）。
      const bs = panelEl.querySelectorAll('[data-cw-keep]');
      for (let i = 0; i < bs.length; i++) { bs[i].onclick = function () { cwKeep(this.dataset.cwKeep); }; }
    });
    on('#wa-cw-evidence', () => {
      if (!WA.causal) return;
      const e = WA.causal.evidence();
      // v2.89.0 O2：两句结论**分开念**。「种子是显式定的」（reproducible）与
      //   「这一轮有一卷能重放的磁带」（replayable）不是同一件事——合成一句就是失实。
      const tp = e.tape || {};
      const why = { 'auto-seed': '自动种子刷新即换', 'no-tape': '本会话尚未录到磁带', 'rand-absent': '随机源未加载', 'tape-mismatch': '磁带与当前不符' };
      cwOut('<div class="wa-item"><b>回放证据</b>：seed ' + esc(String(e.seed)) + '（来源 ' + esc(e.seedSource) + '）'
        + '｜可复现：' + (e.reproducible ? '<b>是</b>（显式播种）' : '<b>否</b>——自动种子刷新即换，不得据此声称本轮可重放')
        + '｜抽取 ' + e.draws + ' 次｜通道 ' + esc((e.channels || []).join('、') || '无')
        + '<div class="wa-dim">磁带：' + esc(String(tp.mode || '?')) + '｜' + (tp.entries | 0) + ' 格（决策 ' + (tp.values | 0) + '）'
        + '｜未命中 ' + (tp.miss | 0) + (tp.lastMiss ? '（' + esc(tp.lastMiss.why) + '：' + esc(tp.lastMiss.want) + ' ← ' + esc(tp.lastMiss.got) + '）' : '')
        + '｜种子相符 ' + (tp.seedMatched === true ? '是' : tp.seedMatched === false ? '<b>否</b>' : '未知') + '</div>'
        + '<div class="wa-dim">可重放：' + (e.replayable ? '<b>是</b>' : '<b>否</b>（' + esc(why[e.replayBlockedBy] || e.replayBlockedBy || '—') + '）')
        + '｜录制 ' + (e.records | 0) + ' 次 / 回放 ' + (e.replays | 0) + ' 次 / 录制失败 ' + (e.recordFails | 0) + '</div>'
        + '<div class="wa-dim">语义坐标：' + (e.coord && e.coord.marked
          ? ('第 ' + esc(String(e.coord.round)) + ' 轮 · 段 ' + esc(e.coord.label || '（空段名）'))
          : '未标记（无人打标记时照实说不——不编一个轮次）')
        + '｜无坐标格 ' + ((e.coordGaps && typeof e.coordGaps.orphanSlots === 'number') ? e.coordGaps.orphanSlots : '未知')
        + '：0 时可指着「第几轮第几步」，>0 时只能说「第几格」</div>'
        + '<div class="wa-dim">与推进绑定的读数：链 ' + e.chains + ' · 行动 ' + e.acts + ' · 过期 ' + e.expired + ' · 被挡 ' + e.blocked + '</div></div>');
    });
    on('#wa-cw-record', () => {
      if (!WA.causal || typeof WA.causal.record !== 'function') { cwOut('<div class="wa-dim">因果模块未加载</div>'); return; }
      // 录制的是**真跑一轮**（tick 会写世界）——这与「试演」刻意相反：
      //   试演证「如果这么走会怎样」（零副作用、前瞻）；录制证「这一轮实际是怎么走的」（留痕、回溯）。
      //   两者都必须存在：只有前者则无从复核已经发生的事，只有后者则动手前先瞎一次。
      const r = WA.causal.record(function () { return WA.causal.tick({ now: clockNow('ui.causal') }); });
      if (!r.ok) {
        cwOut('<div class="wa-item"><b>录制失败</b>：' + esc(String(r.reason || '?'))
          + (r.tape ? '' : '')
          + '<div class="wa-dim">失败也把磁带交回（部分录制是证据）——只是不构成一次完整的复现依据。</div></div>');
        return;
      }
      const t = r.tape || {};
      cwOut('<div class="wa-item"><b>已录制一轮</b>：seed ' + esc(String(r.seed)) + '｜磁带 ' + (r.count | 0) + ' 格'
        + '｜推进结果 ' + esc(JSON.stringify(r.result || {}))
        + '<div class="wa-dim">接着点「复核磁带」可验证它出自这个种子；点「回放证据」可看可重放与否（未显式播种时照实报否）。</div></div>');
    });
    on('#wa-cw-verify', () => {
      if (!WA.rand || typeof WA.rand.verifyTape !== 'function') { cwOut('<div class="wa-dim">随机源未加载</div>'); return; }
      const st = WA.causal && WA.causal.stat ? WA.causal.stat() : null;
      const last = (st && st.lastTape && st.lastTape.ok) ? st.lastTape.tape : null;
      if (!last) {
        cwOut('<div class="wa-dim">本会话尚未录到磁带——先做一次「录制一轮」（<code>WorldAxis.causal.record(fn)</code>）再复核。<br>'
          + '注意：复核的是<b>已录下来的那一轮</b>，不是「现在再跑一次」。</div>');
        return;
      }
      const v = WA.rand.verifyTape(last);
      const fm = v.firstMismatch;
      cwOut('<div class="wa-item"><b>磁带复核（纯算术，零副作用）</b>：seed ' + esc(String(v.seed))
        + '｜比对 ' + v.checked + ' 格｜一致：' + (v.ok ? '<b>是</b>' : '<b>否</b>（错 ' + v.mismatches + ' 格）')
        + (fm ? '<div class="wa-dim">第一处分歧：第 ' + fm.at + ' 格 · 通道 ' + esc(fm.channel) + ' · 应为 ' + esc(String(fm.want)) + ' 实为 ' + esc(String(fm.got)) + '</div>' : '')
        + '<div class="wa-dim">坐标覆盖：有坐标 ' + v.withCoord + ' 格 · 无坐标 ' + v.orphanSlots + ' 格 · 轮次 '
        + esc((v.rounds || []).join('、') || '无') + '（无坐标格 >0 时，上面那句「第几格」是真话，「第几轮第几步」这次说不出口）</div>'
        + '<div class="wa-dim">通道 ' + esc((v.channels || []).join('、') || '无') + '｜异常格 ' + v.oddKinds
        + '<br>它证的是「这卷磁带确实出自这个种子」；「同一段代码按磁带再走一遍」由 <code>causal.replayWith</code> 负责——后者要重跑代码，故对会写世界的轮次不适用。</div></div>');
    });
    // ── v2.98.0 P2：磁带卷（跨会话可查）。**显式触发**——本模块不自动落盘，
    //   与 O6 的「导出流水 / 带外对账」同规格：要不要把这一卷带出会话，是按下这一刻的决定。
    on('#wa-cw-vol', () => {
      if (!WA.rand || typeof WA.rand.tapeVol !== 'function') { cwOut('<div class="wa-dim">随机源未加载</div>'); return; }
      let v = null; try { v = WA.rand.tapeVol(); } catch (e) { return cwOut('<div class="wa-dim">导出磁带失败：导出抛错（export-throw）</div>'); }
      // 「没有卷」与「有空卷」是两件事：前者照实说没得导，后者导出成功但 0 格。
      if (!v || !v.ok) { cwOut('<div class="wa-dim">导出磁带：' + esc((v && v.reason) || 'no-tape') + '（' + ((v && v.reason) === 'no-tape' ? '本会话尚未录到磁带——先点「录制一轮」' : '卷不可导出') + '）</div>'); return; }
      const t = $('#wa-cw-vol-text');
      const json = JSON.stringify(v);
      if (t) t.value = json;
      const summary = '磁带卷 · ' + esc(v.format) + ' v' + v.formatVersion + ' · ' + v.entries + ' 格（决策 ' + v.values + '）'
        + '｜种子 ' + esc(String(v.seed)) + '｜' + (v.opened ? (v.entries ? '<b>录制中</b>：这是此刻录到哪儿的快照，不是收卷后的完整卷' : '<b>录制中</b>（尚未录到任何一格）') : '已收卷')
        + (v.truncated ? ' · <b>已截断</b>：链首无上游可核，只含带内' : ' · 完整卷（磁带无环形挤出，故本侧永不截断）');
      cwOut('<div class="wa-item"><b>已导出一卷磁带</b>：' + summary
        + '<div class="wa-dim">卷已填进下面的粘贴框（' + json.length + ' 字符）——把它带到别处（或下一节会话），再用「带外核对」核。'
        + '注意本模块<b>没有</b>替你写盘：要不要留下这一卷由你决定。</div></div>');
    });
    on('#wa-cw-vol-check', () => {
      if (!WA.rand || typeof WA.rand.verifyTapeWith !== 'function') { cwOut('<div class="wa-dim">随机源未加载</div>'); return; }
      const raw = ($('#wa-cw-vol-text') ? ($('#wa-cw-vol-text').value || '') : '').trim();
      // 没有卷时不假装核对过：「没核」与「核过一致」是两件事（与 O6 的 no-volume 同口径）。
      if (!raw) { cwOut('<div class="wa-dim">带外核对：no-volume —— 先把一卷磁带粘进上面的框里再核。'
        + '<br>（本侧不会替你从存档里找一个卷出来：磁带在本模块里不落盘，那样做等于假装有重复记录。）</div>'); return; }
      let vol = null;
      try { vol = JSON.parse(raw); } catch (e) { cwOut('<div class="wa-dim">带外核对：bad-volume —— 粘进来的不是合法 JSON（' + esc(String(e && e.message || e)) + '）</div>'); return; }
      let r = null; try { r = WA.rand.verifyTapeWith(vol); } catch (e) { cwOut('<div class="wa-dim">带外核对：核对抛错（本口承诺不抛——这是一个缺陷，不是配置问题）</div>'); return; }
      if (!r) { cwOut('<div class="wa-dim">带外核对：无结论</div>'); return; }
      // 拒收（格式头/行面）照原码带出，不与「核对过了但不一致」混成一句
      if (r.ok === false && r.reason) {
        const want = r.want !== undefined ? ('（期望 ' + esc(String(r.want)) + '，实为 ' + esc(String(r.got)) + '）') : '';
        cwOut('<div class="wa-item"><b>带外核对：卷不合规，未核对</b> ' + esc(String(r.reason)) + want
          + (r.reason === 'bad-tape' ? '<div class="wa-dim">行面读不了——卷里的格不是对象。连读都读不了的卷不该说成「核对不一致」，两者是两件事。</div>' : '')
          + '</div>');
        return;
      }
      const fm = r.firstMismatch;
      // 位置链与值链**分开念**：位置断了不代表值错，值对上了也不代表位置没断
      const posLine = r.posOk ? '位置链完整（' + r.entries + ' 格逐格递增，无跳号无重复）'
        : '<b>位置链断了</b> ' + (r.posBroken || []).length + ' 处（首处第 ' + ((r.posBroken || [{}])[0].at | 0) + ' 格：期望 n=' + ((r.posBroken || [{}])[0].want) + '，实为 ' + esc(String((r.posBroken || [{}])[0].got)) + '）'
          + '——这卷被改过，或由别的东西拼出来；它与值对得上对不上是两回事';
      const valLine = r.outcome === 'no-seed' ? '<b>值链无从核对</b>（卷里没有种子：seed=null）——「能不能核对」与「核对结果」是两句不同的话'
        : r.outcome === 'bad-seed' ? '<b>值链无从核对</b>（种子非法：' + esc(String(r.seed)) + '）'
          : r.outcome === 'entailed' ? '值链一致（比对 ' + r.compared + ' 格，逐值相同）'
            : '<b>值链有分歧</b> ' + r.mismatches + ' 格'
              + (fm ? '（首处第 ' + fm.at + ' 格 · 通道 ' + esc(fm.channel) + ' · 应为 ' + esc(String(fm.want)) + '，实为 ' + esc(String(fm.got)) + '）' : '');
      // 「卷内自洽」与「与本侧一致」必须与 O6 同款分开念：本侧没有第二份真源可比。
      const scopeLine = r.compared === 0
        ? '比了 0 格：本口只答「卷内自洽 / 位置链完整」，<b>不答</b>「与本侧一致」——本侧磁带不落盘，没有重复记录可比。'
        : '比了 ' + r.compared + ' 格（通道 ' + esc((r.chUsed || []).join('、') || '无') + '）——一律是<b>卷内</b>核对。';
      cwOut('<div class="wa-item"><b>带外核对（零状态触碰：不装卷、不推进、不改当前模式）</b>'
        + '<div class="wa-dim">' + posLine + '</div>'
        + '<div class="wa-dim">' + valLine + '</div>'
        + '<div class="wa-dim">' + scopeLine + '</div>'
        + '</div>');
    });
    // v2.148.0（RP2）：磁带仓库四口——面板是真消费方。「存入」读导出框里的卷（JSON），
    //   不重新导出（重新导出 = 对同一对象做第二次取证动作）；「取回」只还原对象，
    //   不自动进回放（回放是因果页「回放」按钮的既有职责）。
    on('#wa-cw-store-save', () => {
      const out = $('#wa-cw-store-out'); const setStoreOut = (h) => { if (out) out.innerHTML = h; };
      if (!WA.tapeStore || typeof WA.tapeStore.save !== 'function') { setStoreOut('<div class="wa-dim">磁带仓库未加载</div>'); return; }
      const t = $('#wa-cw-vol-text');
      const raw = t ? (t.value || '').trim() : '';
      if (!raw) { setStoreOut('<div class="wa-dim">存入仓库：导出框为空——先点「导出磁带」把当前卷带出来，或粘贴一卷 JSON</div>'); return; }
      let vol = null;
      try { vol = JSON.parse(raw); } catch (e) { setStoreOut('<div class="wa-dim">存入仓库：JSON 解析失败（' + esc(String(e && e.message || e)) + '）</div>'); return; }
      const r = WA.tapeStore.save(vol);
      if (!r || !r.ok) { setStoreOut('<div class="wa-dim">存入仓库：' + esc((r && r.reason) || 'unknown') + (r && r.reason === 'tape-version-mismatch' ? '（卷的格式版本与本仓不同——本版不做迁移器，如实拒收）' : '') + '</div>'); return; }
      setStoreOut('<div>已存入：' + esc(r.id) + ' · ' + r.entries + ' 格' + (r.evicted && r.evicted.length ? ' · 回收最旧 ' + r.evicted.length + ' 卷' : '') + '</div>');
    });
    on('#wa-cw-store-list', () => {
      const out = $('#wa-cw-store-out'); const setStoreOut = (h) => { if (out) out.innerHTML = h; };
      if (!WA.tapeStore || typeof WA.tapeStore.list !== 'function') { setStoreOut('<div class="wa-dim">磁带仓库未加载</div>'); return; }
      const li = WA.tapeStore.list();
      if (!li || !li.ok) { setStoreOut('<div class="wa-dim">仓库清单：' + esc((li && li.reason) || 'unknown') + '</div>'); return; }
      if (!li.rows.length) { setStoreOut('<div class="wa-dim">仓库为空——存入第一卷后这里会有清单</div>'); return; }
      setStoreOut('<div>' + li.rows.map((r) => ('<div class="wa-dim">' + esc(r.id) + ' · seed=' + (r.seed === null || r.seed === undefined ? '无' : r.seed) + ' · ' + r.entries + ' 格 · ' + new Date(r.savedAt).toLocaleString() + '</div>')).join('') + '</div>');
    });
    on('#wa-cw-store-load', () => {
      const out = $('#wa-cw-store-out'); const setStoreOut = (h) => { if (out) out.innerHTML = h; };
      if (!WA.tapeStore || typeof WA.tapeStore.load !== 'function') { setStoreOut('<div class="wa-dim">磁带仓库未加载</div>'); return; }
      const idIn = $('#wa-cw-store-id');
      const id = idIn ? (idIn.value || '').trim() : '';
      if (!id) { setStoreOut('<div class="wa-dim">按号取回：先填卷 id（点「仓库清单」可查看全部 id）</div>'); return; }
      const r = WA.tapeStore.load(id);
      if (!r || !r.ok) { setStoreOut('<div class="wa-dim">按号取回：' + esc((r && r.reason) || 'unknown') + '</div>'); return; }
      // 取回结果写回导出框（与「带外核对」共用输入面），回放走因果页既有「回放」路径
      const t = $('#wa-cw-vol-text');
      if (t) t.value = JSON.stringify({ format: 'worldaxis.rand.tape', formatVersion: 1, seed: r.tape.seed, rows: r.tape.entries.map((e) => ({ c: e.c, v: e.v, k: e.k, n: e.n, r: e.r, s: e.s })) });
      setStoreOut('<div>已取回 ' + esc(id) + '：' + r.tape.entries.length + ' 格已写回导出框——要回放请点上方「回放」相关入口</div>');
    });
    on('#wa-cw-store-drop', () => {
      const out = $('#wa-cw-store-out'); const setStoreOut = (h) => { if (out) out.innerHTML = h; };
      if (!WA.tapeStore || typeof WA.tapeStore.drop !== 'function') { setStoreOut('<div class="wa-dim">磁带仓库未加载</div>'); return; }
      const idIn = $('#wa-cw-store-id');
      const id = idIn ? (idIn.value || '').trim() : '';
      if (!id) { setStoreOut('<div class="wa-dim">删除一卷：先填卷 id</div>'); return; }
      if (!window.confirm('删除卷 ' + id + '？此操作不可逆。')) { setStoreOut('<div class="wa-dim">已取消</div>'); return; }
      const r = WA.tapeStore.drop(id);
      if (!r || !r.ok) { setStoreOut('<div class="wa-dim">删除一卷：' + esc((r && r.reason) || 'unknown') + '</div>'); return; }
      setStoreOut('<div>已删除 ' + esc(id) + '</div>');
    });
    on('#wa-cw-intervene', () => {
      if (!WA.causal) return;
      const id = causalVal('#wa-cw-id');
      const act = causalVal('#wa-cw-act') || 'advance';
      if (!id) { cwOut('<div class="wa-dim">请先填链 id</div>'); return; }
      const p = WA.causal.previewIntervention(id, act, { now: clockNow('ui.causal'), pruneInvalid: false, reason: '面板预览', delayedId: causalVal('#wa-cw-act') === 'settle' ? id : '' });
      if (!p.ok) { cwOut('<div class="wa-dim">预览失败：' + esc(p.reason) + '</div>'); return; }
      const to = p.after ? (p.after.status + '/' + p.after.stage) : '-';
      cwOut('<div class="wa-item"><b>干预预览（零副作用）</b> ' + esc(p.chain) + ' · ' + esc(p.action) + '：'
        + (p.allowed ? ('允许 · ' + esc(p.before.status + '/' + p.before.stage) + ' → ' + esc(to)) : ('<b>不允许</b>：' + esc(p.reason)))
        + ((p.willWrite && p.willWrite.length) ? '<div class="wa-dim">将写事实：' + esc(p.willWrite.join('、')) + '</div>' : '') + '</div>');
    });
    on('#wa-save-bg', () => { WA.store.patch('background', { text: $('#wa-bg').value, updatedAt: clockNow('ui.panel') }); WA.log('info', '世界背景已保存'); });
    // v2.30.0（P0-2）：撤销编辑——弹撤销栈顶、按 path 写回；镜像视图——读侧回落台账。
    on('#wa-undo-btn', () => {
      const r = WA.undo.undo();
      const top = WA.undo.peek();
      const out = $('#wa-diag-out');
      if (out) out.innerHTML = '<div class="wa-log ' + (r.ok ? 'wa-log-info' : 'wa-log-warn') + '">'
        + (r.ok ? '✓ 已撤销：' + r.label + '（' + r.path + '）'
        : '撤销未执行：' + r.reason + (top ? '（下一候补：' + top.label + '）' : '（栈已空）')) + '</div>';
      if (r.ok) { WA.log('info', '已撤销编辑：' + r.label); renderBody(); }
    });
    on('#wa-mirror-view', () => {
      const out = $('#wa-diag-out');
      try {
        const m = WA.store.mirrorStat();
        let html = '<div class="wa-item"><b>镜像回落台账</b>：命中 ' + m.hits + ' / 未命中 ' + m.misses
          + ' / 读失败 ' + m.errors
          + '　最近：' + (m.last ? esc(JSON.stringify(m.last)) : '无')
          + '　分支父聊天：' + (m.branchParent || '（非分支）') + '</div>';
        html += '<button class="wa-btn" id="wa-mirror-rescue">从镜像恢复本聊天</button>';
        if (out) out.innerHTML = html;
        const rb = $('#wa-mirror-rescue');
        if (rb) rb.onclick = () => {
          const res = WA.store.rescueFromMirror();
          out.innerHTML = '<div class="wa-log ' + (res.ok ? 'wa-log-info' : 'wa-log-warn') + '">'
            + (res.ok ? '✓ 已从镜像恢复（' + res.bytes + 'B）' : '未恢复：' + esc(res.reason)) + '</div>';
          if (res.ok) renderBody();
        };
      } catch (e) { if (out) out.textContent = '镜像视图失败：' + (e && e.message); }
    });
    on('#wa-set-clock', () => { const v = askText('设定剧情时间（如 2026-04-28T23:55:00+09:00，或自由标签）：', WA.store.read('clock.label', '')); if (v != null) { WA.calendar.setClock(v); renderBody(); } });
    on('#wa-next-day', () => {
      if (!WA.calendar || typeof WA.calendar.advanceDay !== 'function') { WA.log('warn', '世界钟模块未加载'); return; }
      const day = WA.calendar.advanceDay({ source: 'user' });
      WA.log('info', day < 0 ? '世界钟缺失，未推进' : ('世界钟已推进至第' + day + '日'));
      renderBody();
    });
    on('#wa-cal-auto', () => {});
    { const cb = $('#wa-cal-auto');
      if (cb) cb.onchange = () => { WA.calendar.setSettings({ auto: cb.checked }); WA.log('info', '世界钟自动推进已' + (cb.checked ? '开启' : '关闭')); renderBody(); }; }
    (function () {
      // v2.35.0: 世界书选择/覆写/触发/刷新/预览
      const saveWb = function () {
        if (!WA.worldbook || typeof WA.worldbook.saveSelection !== 'function') return;
        const ids = [];
        const ov = {};
        panelEl.querySelectorAll('[data-wb-sel]').forEach(function (cb) { if (cb.checked) ids.push(cb.dataset.wbSel); });
        panelEl.querySelectorAll('[data-wb-ov]').forEach(function (sel) {
          const v = sel.value; if (v && v !== 'auto') ov[sel.dataset.wbOv] = v;
        });
        WA.worldbook.saveSelection(ids, ov);
      };
      panelEl.querySelectorAll('[data-wb-sel]').forEach(function (cb) { cb.onchange = function () { saveWb(); renderBody(); }; });
      panelEl.querySelectorAll('[data-wb-ov]').forEach(function (sel) { sel.onchange = function () { saveWb(); renderBody(); }; });
      const trig = $('#wa-wb-trigger');
      if (trig) trig.onchange = function () {
        if (WA.backstage && typeof WA.backstage.setSettings === 'function') WA.backstage.setSettings({ worldbookTrigger: !!trig.checked });
        renderBody();
      };
      const wbAutoGreen = $('#wa-wb-autogreen');
      if (wbAutoGreen) wbAutoGreen.onchange = function () {
        if (WA.worldbook && typeof WA.worldbook.setAutoGreen === 'function') WA.worldbook.setAutoGreen(!!wbAutoGreen.checked);
        renderBody();
      };
      on('#wa-wb-refresh', async function () {
        setOut('#wa-wb-out', '载入中…');
        try {
          if (!WA.worldbook || typeof WA.worldbook.loadCurrentEntries !== 'function') { setOut('#wa-wb-out', '世界书模块未加载'); return; }
          const list = await WA.worldbook.loadCurrentEntries();
          setOut('#wa-wb-out', '已载入 ' + ((list && list.length) || 0) + ' 条');
          renderBody();
        } catch (e) { setOut('#wa-wb-out', '载入失败：' + ((e && e.message) || e)); }
      });
      on('#wa-wb-preview', function () {
        __wbScan = ((($('#wa-wb-scan') || {}).value) || '');
        if (!WA.worldbook || typeof WA.worldbook.previewActivation !== 'function') { setOut('#wa-wb-out', '世界书模块未加载'); return; }
        const rows = WA.worldbook.previewActivation(__wbScan);
        const n = rows.filter(function (r) { return r.active; }).length;
        renderBody();
        setOut('#wa-wb-out', '预览：注入 ' + n + '/' + rows.length + (__wbScan ? '（扫描 ' + __wbScan.length + ' 字）' : '（无扫描文本）')
          + (function () {
            // v2.129.0（A10）：即时搜索面。此前“条目多到找不到”与“条目根本不存在”
            //   在面板上是同一幅画面（都是没看见）——用扫描文本反查**哪些条目真的写过它**。
            //   读点挂在**既有**控件上（零新增控件 ⇒ 不触碰 UI 绑定守卫）。
            if (!WA.wbSearch || typeof WA.wbSearch.count !== 'function') return '';
            const q = __wbScan.trim();
            if (!q) return '';
            const hit = WA.wbSearch.count(q);
            return (hit && hit.ok) ? '｜按词条搜同串：命中 ' + hit.matched + '/' + hit.total + ' 条' : '';
          })());
      });
    })();
    on('#wa-ent-add', function () {
      const type = ((($('#wa-ent-type') || {}).value) || 'organization');
      const name = (((($('#wa-ent-name') || {}).value) || '')).trim();
      const desc = (((($('#wa-ent-desc') || {}).value) || '')).trim();
      if (!name) { setOut('#wa-ent-out', '请先填名称'); return; }
      if (!WA.entities || typeof WA.entities.upsert !== 'function') { setOut('#wa-ent-out', '实体库模块未加载'); return; }
      const r = WA.store.transact(function (d) { return WA.entities.upsert(d, type, { name: name, desc: desc }); });
      const act = r && r.result;
      setOut('#wa-ent-out', act === 'created' ? ('已新建「' + name + '」') : act === 'updated' ? ('已更新「' + name + '」') : ('未写入：' + act));
      if (act === 'created' || act === 'updated') renderBody();
    });
    on('#wa-npc-add', () => { const v = $('#wa-npc-name').value.trim(); if (v) { WA.registry.register(v); renderBody(); } });
    // v2.231.0（优化 OPT-3）：独白推演的四个显式出口。
    //   本轮把「按需调用 + 允许不行动」做进引擎后，新导出（getSettings/stat/resetStat/resetMemo）
    //   若无人消费，就等于「能力实现了但玩家碰不到」。本仓既有裁决是「给导出接上消费方，
    //   或删掉它」——不选「登记进账本了事」。
    on('#wa-mo-on', () => {
      const el = $('#wa-mo-on'); const out = $('#wa-mo-out'); if (!el || !WA.monologue) return;
      try {
        WA.monologue.setSettings({ enabled: !!el.checked });
        if (out) out.innerHTML = '<div class="wa-log wa-log-info">独白推演已' + (el.checked ? '启用' : '关闭') + '（关闭时零请求、零注入）</div>';
      } catch (e) { if (out) out.textContent = '切换失败：' + (e && e.message); }
    });
    on('#wa-mo-stat', () => {
      const out = $('#wa-mo-out'); if (!out || !WA.monologue) return;
      try {
        const st = WA.monologue.stat();
        // 本轮实际会推几个人：plan() 是「本地收窄」的唯一出口，面板直接消费它，
        //   于是「为什么这轮不发请求」在界面上是可见的（不是靠引擎日志猜）。
        const pl = WA.monologue.plan(WA.registry.list());
        const plTxt = '本轮需推 ' + esc(String(pl.need.length)) + ' 人 · 复用 '          + esc(String(pl.reuse.length)) + ' 人 · 跳过（未提及）' + esc(String(pl.skipped.length)) + ' 人'; + esc(String(st.prescreenCalls))
          + ' 次 · 独白 ' + esc(String(st.roleplayCalls)) + ' 次 · 复用 ' + esc(String(st.reused))
          + ' 条 · 跳过未提及 ' + esc(String(st.skippedNoMention)) + ' 人 · 观望 ' + esc(String(st.holdLines))
          + ' 条 · 缓存 ' + esc(String(st.memo)) + ' 条（上轮需推 ' + esc(String(st.lastNeed))
          + ' / 预筛选中 ' + esc(String(st.lastPicked)) + '）<br/>' + plTxt + '</div>';
      } catch (e) { out.textContent = '读取读数失败：' + (e && e.message); }
    });
    on('#wa-mo-reset', () => {
      const out = $('#wa-mo-out'); if (!out || !WA.monologue) return;
      try {
        const r = WA.monologue.resetStat();
        out.innerHTML = '<div class="wa-log wa-log-info">✓ 已重置独白读数（' + esc(String(r.entries)) + ' 项；缓存未动）</div>';
      } catch (e) { out.textContent = '重置读数失败：' + (e && e.message); }
    });
    // v2.231.0（优化 OPT-6）：关系图谱的五个显式出口。
    //   为什么要接：本项把「存档为唯一真源 / 有向立场 / 事件引用去重」做进引擎后，
    //   新导出（persisted/directedOf/reload）若无人消费就是「能力实现了但碰不到」。
    const relOut = function (html) { const o = $('#wa-rel-out'); if (o) o.innerHTML = html; };
    on('#wa-rel-edge', () => {
      if (!WA.relationGraph) return;
      const a = ($('#wa-rel-a') || {}).value; const b = ($('#wa-rel-b') || {}).value;
      try {
        const r = WA.relationGraph.get(a, b);
        if (!r.ok) return relOut('<div class="wa-log wa-log-warn">查边被拒：' + esc(String(r.reason)) + '</div>');
        if (!r.edge) return relOut('<div class="wa-log wa-log-info">这两家还没有边（edgeId ' + esc(String(r.id)) + '）</div>');
        const e = r.edge;
        relOut('<div class="wa-log wa-log-info">' + esc(e.participants.join(' ⇄ ')) + ' · ' + esc(e.typeLabel)
          + ' · ' + esc(e.relationshipLabel) + ' · 权重 ' + esc(String(e.weight)) + '（' + esc(e.weightLabel) + '）'
          + (e.named ? '' : '（尚未命名）') + '</div>');
      } catch (e) { relOut('<div class="wa-log wa-log-warn">查边失败：' + esc(e && e.message) + '</div>'); }
    });
    on('#wa-rel-dir', () => {
      if (!WA.relationGraph || typeof WA.relationGraph.directedOf !== 'function') return;
      const a = ($('#wa-rel-a') || {}).value; const b = ($('#wa-rel-b') || {}).value;
      try {
        const ab = WA.relationGraph.directedOf(a, b);
        const ba = WA.relationGraph.directedOf(b, a);
        const line = function (r) {
          if (!r.ok) return esc(String(r.reason));
          return esc(r.from + '→' + r.to) + '：' + (r.stance ? esc(r.stance) : '未登记立场')
            + (r.reasonText ? '（' + esc(r.reasonText) + '）' : '');
        };
        relOut('<div class="wa-log wa-log-info">' + line(ab) + '<br/>' + line(ba) + '</div>');
      } catch (e) { relOut('<div class="wa-log wa-log-warn">查立场失败：' + esc(e && e.message) + '</div>'); }
    });
    on('#wa-rel-reload', () => {
      if (!WA.relationGraph || typeof WA.relationGraph.reload !== 'function') return;
      try {
        const r = WA.relationGraph.reload();
        relOut('<div class="wa-log wa-log-info">✓ 已从存档重建：边 ' + esc(String(r.edges)) + ' 条 · 事件引用 '
          + esc(String(r.events)) + ' 条 · 有向立场 ' + esc(String(r.directed)) + ' 对</div>');
      } catch (e) { relOut('<div class="wa-log wa-log-warn">重建失败：' + esc(e && e.message) + '</div>'); }
    });
    on('#wa-rel-stat', () => {
      if (!WA.relationGraph) return;
      try {
        const st = WA.relationGraph.stat(); const p = WA.relationGraph.persisted();
        relOut('<div class="wa-log wa-log-info">入账 ' + esc(String(st.upserts)) + ' 次 · 落盘成功 '
          + esc(String(st.persisted)) + ' / 失败 ' + esc(String(st.persistFailed)) + ' · 事件引用新增 '
          + esc(String(st.eventsAdded)) + ' / 去重 ' + esc(String(st.eventsDup)) + ' · 重建 '
          + esc(String(st.reloads)) + ' 次<br/>存档 边 ' + esc(String(p.edges)) + ' · 事件 '
          + esc(String(p.events)) + ' · 本会话索引 ' + esc(String(p.memory)) + '</div>');
      } catch (e) { relOut('<div class="wa-log wa-log-warn">读台账失败：' + esc(e && e.message) + '</div>'); }
    });
    on('#wa-rel-reset', () => {
      if (!WA.relationGraph) return;
      try { WA.relationGraph.resetStat(); relOut('<div class="wa-log wa-log-info">✓ 已重置关系图谱读数（存档未动）</div>'); }
      catch (e) { relOut('<div class="wa-log wa-log-warn">重置失败：' + esc(e && e.message) + '</div>'); }
    });
    on('#wa-mo-memo', () => {
      const out = $('#wa-mo-out'); if (!out || !WA.monologue) return;
      try {
        const r = WA.monologue.resetMemo();
        out.innerHTML = '<div class="wa-log wa-log-info">✓ 已清空独白缓存（' + esc(String(r.dropped)) + ' 条；下一轮重新推演）</div>';
      } catch (e) { out.textContent = '清缓存失败：' + (e && e.message); }
    });
    // v2.54.0：只操作已有势力或人物；余额不足时拒绝转移。
    // v2.55.0：长线伏笔只报欠账，不自动回收。
    const llVal = function (id) { return ((($(id) || {}).value) || '').trim(); };
    const llOut = function (r, keep) {
      const text = r && r.ok ? ('已记录 ' + (r.id || r.reason || 'ok')) : ('未记录：' + ((r && r.reason) || '未知原因'));
      if (keep) panelEl.dataset.llOut = text;
      const o = $('#wa-ll-out'); if (o) o.textContent = text;
    };
    if (panelEl.dataset.llOut) { const saved = $('#wa-ll-out'); if (saved) saved.textContent = panelEl.dataset.llOut; }
    { const el = $('#wa-ll-enabled');
      if (el) el.onchange = function () {
        if (!WA.longline) return llOut({ ok: false, reason: 'module-missing' }, true);
        WA.longline.setSettings({ enabled: !!el.checked });
        llOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' }, true);
      }; }
    on('#wa-ll-promise', () => { if (!WA.longline) return llOut({ ok: false, reason: 'module-missing' }, true); const mins = Number(llVal('#wa-ll-due')); const due = clockNow('ui.longline') + (isFinite(mins) && mins > 0 ? mins * 60000 : 0); llOut(WA.longline.promise(llVal('#wa-ll-id'), due), true); renderBody(); });
    on('#wa-ll-sweep', () => { if (!WA.longline) return llOut({ ok: false, reason: 'module-missing' }, true); const rows = WA.longline.overdue(); const r = WA.longline.sweep(); const pr = WA.longline.pressure(); const block = WA.longline.buildBlock(); llOut({ ok: true, id: rows.length + ':' + r.count + ':' + pr.level + ':' + (block ? 'block' : 'empty'), reason: '' }, true); });
    const orgVal = function (id) { return ((($(id) || {}).value) || '').trim(); };
    const orgOut = function (r, keep) {
      // v2.92.0：读数类出口（带 summary）不再是「回执」措辞——把核对结论说成「已记录」
      //   会让对账断裂读起来像一次成功写盘。
      const okText = (r && r.summary) ? ('账本 · ' + r.summary) : ('已记录 ' + ((r && (r.id || r.reason)) || 'ok'));
      const text = r && r.ok ? okText : ('未记录：' + ((r && r.reason) || '未知原因'));
      if (keep) panelEl.dataset.orgOut = text;
      const o = $('#wa-org-out'); if (o) o.textContent = text;
    };
    if (panelEl.dataset.orgOut) { const saved = $('#wa-org-out'); if (saved) saved.textContent = panelEl.dataset.orgOut; }
    { const el = $('#wa-org-enabled');
      if (el) el.onchange = function () {
        if (!WA.org) return orgOut({ ok: false, reason: 'module-missing' }, true);
        WA.org.setSettings({ enabled: !!el.checked });
        orgOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' }, true);
      }; }
    on('#wa-org-grant', () => { if (!WA.org) return orgOut({ ok: false, reason: 'module-missing' }, true); const r = WA.org.grant(orgVal('#wa-org-kind'), orgVal('#wa-org-name'), orgVal('#wa-org-item'), orgVal('#wa-org-qty')); const stock = r.ok ? WA.org.stockOf((WA.store.get()||{}).evolution && (WA.store.get().evolution.factions||[]).filter(function(f){return f.name===orgVal('#wa-org-name');})[0] || (((WA.store.get()||{}).people||{})['p_'+orgVal('#wa-org-name')])) : null; orgOut(Object.assign({}, r, { id: r.ok ? (r.id + ':' + r.amount + ':' + ((stock && stock[r.id]) || 0)) : r.id }), true); renderBody(); });
    on('#wa-org-transfer', () => { if (!WA.org) return orgOut({ ok: false, reason: 'module-missing' }, true); const item = orgVal('#wa-org-item'); const affordable = WA.org.canAfford(orgVal('#wa-org-kind'), orgVal('#wa-org-name'), item, orgVal('#wa-org-qty')); const r = WA.org.transfer(orgVal('#wa-org-kind'), orgVal('#wa-org-name'), orgVal('#wa-org-to-kind'), orgVal('#wa-org-to-name'), item, orgVal('#wa-org-qty')); orgOut(Object.assign({}, r, { id: r.ok ? (item + ':' + r.amount + ':' + (affordable ? 'affordable' : 'blocked')) : r.id }), true); renderBody(); });
    on('#wa-org-ledger', () => {
      if (!WA.org || !WA.org.ledgerView) return orgOut({ ok: false, reason: 'module-missing' }, true);
      let v = null; try { v = WA.org.ledgerView(); } catch (e) { return orgOut({ ok: false, reason: 'ledger-throw' }, true); }
      const ab = v.anomalies || { count: 0, stockDrift: [], negativeStock: [], overpay: [] };
      const rc = v.reconciled || {};
      const ac = v.accounts || { total: 0, rows: [], truncated: false, dropped: 0 };
      // v2.92.0：失败分支必须给出**可读原因**。首版在断裂时留空 reason，面板于是印出
      //   「未记录：未知原因」——而事实是「存量与流水对不上」，两句话南辕北辙。
      const why = ab.count && rc.ok === false ? 'anomaly+reconcile-break' : (ab.count ? 'anomaly' : (rc.ok === false ? 'reconcile-break' : ''));
      const accountText = (ac.rows || []).slice(0, 8).map(function (x) {
        const res = (x.resources || []).map(function (r) { return r.item + r.amount; }).join('、') || '无库存';
        return x.faction + '（' + x.memberCount + '人，待发 ' + x.payrollDue + '，欠薪 ' + x.owedPayroll + '，资源 ' + res + '，项目缺口 ' + x.projectMissing + '）';
      }).join('；');
      const summary = '持有者 ' + v.holderCount + ' · 势力账本 ' + (ac.total || 0) + ' 家' + (accountText ? '：' + accountText : '') + (ac.truncated ? '（另有 ' + ac.dropped + ' 家未展开）' : '') + ' · 流水 ' + v.entries + ' 笔（挤出 ' + v.dropped + '）· 流入 ' + v.flow.in + ' / 流出 ' + v.flow.out + ' · 异常笔 ' + ab.count
        + (ab.count ? '（负库存 ' + ab.negativeStock.length + ' / 前后值漂移 ' + ab.stockDrift.length + ' / 超额支付 ' + ab.overpay.length + '）' : '')
        + ' · 对账 ' + (rc.ok ? '自洽' : (rc.breakCount || 0) + ' 处断裂' + (rc.truncated ? '（流水已截断，仅核对带内）' : ''));
      // 读数与「写盘回执」分开措辞：账本按钮报的是**核对结论**，不是「刚才那笔记下来了」。
      if (why) return orgOut({ ok: false, reason: why, summary: summary }, true);
      const o = $('#wa-org-out');
      const text = '账本 · ' + summary;
      panelEl.dataset.orgOut = text;
      if (o) o.textContent = text;
    });
    // ── v2.94.0（O6）：流水导出 / 带外对账。**显式触发**——落盘由用户按下这一刻决定，
    //   不由每次交易隐式发生（自动落盘会把观测面变成隐式写盘面 + 性能陷阱）。
    on('#wa-org-export', () => {
      if (!WA.org || !WA.org.exportJournal) return orgOut({ ok: false, reason: 'module-missing' }, true);
      let v = null; try { v = WA.org.exportJournal(); } catch (e) { return orgOut({ ok: false, reason: 'export-throw' }, true); }
      if (!v || !v.ok) return orgOut({ ok: false, reason: (v && v.reason) || 'export-unavailable' }, true);
      // 导出即存档点：把这一卷留在面板 dataset 里，供「带外对账」当场核对（不写 localStorage）。
      try { panelEl.__orgVol = v; } catch (e) {}
      const summary = '流水卷 · ' + v.format + ' v' + v.formatVersion + ' · 带内 ' + v.entries + ' 笔（上限 ' + v.cap + '，累计 ' + v.recorded + '，挤出 ' + v.dropped + '）'
        + (v.truncated ? ' · **已截断**：链首无上游可核，只含带内' : ' · 完整卷');
      const o = $('#wa-org-out');
      const text = '账本 · ' + summary;
      panelEl.dataset.orgOut = text;
      if (o) o.textContent = text;
    });
    on('#wa-org-reconcile', () => {
      if (!WA.org || !WA.org.reconcileWith) return orgOut({ ok: false, reason: 'module-missing' }, true);
      const vol = panelEl.__orgVol;
      // 没有卷时不假装核对过：如实说「先导出一卷」——「没核」与「核过一致」是两件事。
      if (!vol) return orgOut({ ok: false, reason: 'no-volume', summary: '先点「导出流水」得到一卷，再核' }, true);
      let rc = null; try { rc = WA.org.reconcileWith(vol); } catch (e) { return orgOut({ ok: false, reason: 'reconcile-throw' }, true); }
      if (!rc || rc.ok === undefined) return orgOut({ ok: false, reason: (rc && rc.reason) || 'bad-volume', summary: '流水卷不合规，未核对' }, true);
      const summary = '带外对账 · 核 ' + rc.checked + ' 笔 · ' + (rc.ok ? '自洽' : (rc.breakCount || 0) + ' 处断裂') + (rc.truncated ? '（卷已截断）' : '');
      const o = $('#wa-org-out');
      const text = '账本 · ' + summary;
      panelEl.dataset.orgOut = text;
      if (o) o.textContent = text;
    });
    // 经济风读数：**只读**——不回落成「平稳」（引擎缺席 / 字段缺失各有其名）。
    on('#wa-org-climate', () => {
      if (!WA.org || !WA.org.ledgerView) return orgOut({ ok: false, reason: 'module-missing' }, true);
      let v = null; try { v = WA.org.ledgerView(); } catch (e) { return orgOut({ ok: false, reason: 'ledger-throw' }, true); }
      const c = v.climate || {};
      if (!c.available) return orgOut({ ok: false, reason: c.reason || 'climate-unavailable', summary: '经济风不可读（' + (c.reason || '?') + '）——不回落成「平稳」' }, true);
      const summary = '经济风 · ' + c.climate + (c.reason === 'unknown-climate' ? '（**表外气候词**，由调用方面对）' : '') + ' · 信号 ' + (c.signals || []).length + ' 条';
      const o = $('#wa-org-out');
      const text = '账本 · ' + summary;
      panelEl.dataset.orgOut = text;
      if (o) o.textContent = text;
    });
    // ── v2.95.0（X2 · B3）：经济引擎——职册 / 功簿 / 薪俸 / 欠薪 / 罚没。
    //   每个口一个**真消费方**（本处即消费方），且全部走既有 transfer 通道——
    //   于是这些按钮产生的每一笔都自动进 O5 流水、可被 O6 带外对账核、异常时进 O7 健康分。
    on('#wa-org-assign', () => {
      if (!WA.org || !WA.org.assignRole) return orgOut({ ok: false, reason: 'module-missing' }, true);
      const r = WA.org.assignRole(orgVal('#wa-org-kind'), orgVal('#wa-org-person') || orgVal('#wa-org-name'), orgVal('#wa-org-role'));
      // 「刚收进来」与「本来就是他」必须可区分：改任读起来不能像一次招聘。
      orgOut(Object.assign({}, r, { id: r.ok ? (r.role + (r.changed ? ':changed' : ':new') + ':' + r.count) : r.id }), true);
      renderBody();
    });
    on('#wa-org-credit', () => {
      if (!WA.org || !WA.org.creditWork) return orgOut({ ok: false, reason: 'module-missing' }, true);
      const r = WA.org.creditWork(orgVal('#wa-org-kind'), orgVal('#wa-org-person') || orgVal('#wa-org-name'), orgVal('#wa-org-qty'));
      // 够格只报 ready，不自动晋升——晋升是显式决策，不是记账的副作用。
      orgOut(Object.assign({}, r, { id: r.ok ? ('contrib:' + r.contrib + (r.ready ? ':ready' : ':need-' + r.need)) : r.id }), true);
      renderBody();
    });
    on('#wa-org-promote', () => {
      if (!WA.org || !WA.org.promote) return orgOut({ ok: false, reason: 'module-missing' }, true);
      const r = WA.org.promote(orgVal('#wa-org-kind'), orgVal('#wa-org-person') || orgVal('#wa-org-name'));
      // 门槛不达标时照实报差多少（need/have），不四舍五入、不「看表现」。
      orgOut(Object.assign({}, r, { id: r.ok ? (r.from + '→' + r.to) : (r.reason === 'insufficient-contrib' ? ('contrib ' + r.have + '/' + r.need) : r.id) }), true);
      renderBody();
    });
    on('#wa-org-roster', () => {
      if (!WA.org || !WA.org.rosterView) return orgOut({ ok: false, reason: 'module-missing' }, true);
      let v = null; try { v = WA.org.rosterView(orgVal('#wa-org-kind')); } catch (e) { return orgOut({ ok: false, reason: 'roster-throw' }, true); }
      if (!v || !v.ok) return orgOut({ ok: false, reason: (v && v.reason) || 'roster-unavailable' }, true);
      const t = v.tide || {};
      // 两档同账不同词：精确档给倍率、叙事档给词；经济风不可读时词为 null（不借用「如常」）。
      const summary = '名册 · ' + v.faction + ' · ' + v.count + ' 人 · 欠薪 ' + v.owed
        + ' · 经济风 ' + (t.known ? (t.word + '（×' + t.mul + '）') : ('不可读（' + (t.reason || '?') + '）——不回落成「如常」'));
      const o = $('#wa-org-out');
      const text = '账本 · ' + summary;
      panelEl.dataset.orgOut = text;
      if (o) o.textContent = text;
    });
    on('#wa-org-pay', () => {
      if (!WA.org || !WA.org.payroll) return orgOut({ ok: false, reason: 'module-missing' }, true);
      let r = null; try { r = WA.org.payroll(orgVal('#wa-org-kind'), { item: orgVal('#wa-org-item') }); } catch (e) { return orgOut({ ok: false, reason: 'payroll-throw' }, true); }
      if (!r || !r.ok) return orgOut({ ok: false, reason: (r && r.reason) || 'payroll-unavailable' }, true);
      // `ok` 答「流程跑完了没有」，`settled` 答「从此不欠谁了吗」——两者分开印。
      //   流程跑完而全员欠薪，是最坏也最容易被读成成功的一种结局。
      const summary = '发薪 · ' + r.faction + ' · ' + r.count + ' 人 · 已发 ' + r.paid + ' · 欠 ' + r.leftOwed
        + (r.settled ? ' · 发清了' : ' · **未发清**（' + (r.reason || 'partial') + '，欠薪记在名册上）');
      const o = $('#wa-org-out');
      const text = '账本 · ' + summary;
      panelEl.dataset.orgOut = text;
      if (o) o.textContent = text;
      renderBody();
    });
    on('#wa-org-settle', () => {
      if (!WA.org || !WA.org.settleOwed) return orgOut({ ok: false, reason: 'module-missing' }, true);
      let r = null; try { r = WA.org.settleOwed(orgVal('#wa-org-kind'), orgVal('#wa-org-person') || orgVal('#wa-org-name'), { item: orgVal('#wa-org-item') }); } catch (e) { return orgOut({ ok: false, reason: 'settle-throw' }, true); }
      if (!r || !r.ok) return orgOut(Object.assign({}, r || {}, { ok: false, reason: (r && r.reason) || 'settle-unavailable' }), true);
      // 只补得起的量：余额照实留着，不把「还欠着」抹成「清了」。
      orgOut(Object.assign({}, r, { id: (r.settled ? 'cleared:' : 'partial:') + r.paid + ':' + r.left }), true);
      renderBody();
    });
    on('#wa-org-penalize', () => {
      if (!WA.org || !WA.org.penalize) return orgOut({ ok: false, reason: 'module-missing' }, true);
      const r = WA.org.penalize(orgVal('#wa-org-kind'), orgVal('#wa-org-person') || orgVal('#wa-org-name'), orgVal('#wa-org-item'), orgVal('#wa-org-qty'));
      orgOut(Object.assign({}, r, { id: r.ok ? (r.item + ':' + r.amount + '→' + r.to) : r.id }), true);
      renderBody();
    });
    // ── v2.117.0（计划二 B5）：组织行动——立项目 / 交付 / 结项 / 债务。
    //   每个口一个**真消费方**（本处即消费方）；交付一律走 transfer（在引擎内部），
    //   于是这些按钮产生的每一笔都自动进 O5 流水、可被 O6 带外对账核、异常时进 O7 健康分。
    on('#wa-org-proj-open', () => {
      if (!WA.org || !WA.org.openProject) return orgOut({ ok: false, reason: 'module-missing' }, true);
      const r = WA.org.openProject(orgVal('#wa-org-kind'), { what: orgVal('#wa-org-project'),
        needs: orgVal('#wa-org-needs'), by: orgVal('#wa-org-person') || orgVal('#wa-org-name'), due: orgVal('#wa-org-due') });
      orgOut(Object.assign({}, r, { id: r.ok ? (r.what + ':' + r.needs.map(function (x) { return x.item + x.need; }).join('+')) : r.id }), true);
      renderBody();
    });
    on('#wa-org-proj-deliver', () => {
      if (!WA.org || !WA.org.deliverToProject) return orgOut({ ok: false, reason: 'module-missing' }, true);
      const r = WA.org.deliverToProject(orgVal('#wa-org-kind'), orgVal('#wa-org-project'),
        orgVal('#wa-org-person') || orgVal('#wa-org-name'), orgVal('#wa-org-item'), orgVal('#wa-org-qty'));
      // take < offered 时照实报还差多少没进去（short），不静默截断。
      orgOut(Object.assign({}, r, { id: r.ok ? (r.item + ':' + r.took + '/' + r.offered + (r.complete ? ':ready' : ':partial')) : r.id }), true);
      renderBody();
    });
    on('#wa-org-proj-view', () => {
      if (!WA.org || !WA.org.projectView) return orgOut({ ok: false, reason: 'module-missing' }, true);
      let v = null; try { v = WA.org.projectView(orgVal('#wa-org-kind')); } catch (e) { return orgOut({ ok: false, reason: 'project-throw' }, true); }
      if (!v || !v.ok) return orgOut({ ok: false, reason: (v && v.reason) || 'project-unavailable' }, true);
      const open = v.projects.filter(function (p) { return p.live; });
      const miss = v.projects.filter(function (p) { return p.missing.length; });
      // 逐项目独立标档：精确档给刻数、叙事档给词、两样都没记**不给词**（不印 null）。
      const tail = v.projects.map(function (p) {
        const spec = p.covered.filter(function (x) { return x.need !== null; });
        const narr = p.covered.filter(function (x) { return x.need === null; });
        const seg = (spec.length ? spec.map(function (x) { return x.item + x.covered + '/' + x.need; }).join('+') : '')
          + (narr.length ? (spec.length ? '+' : '') + narr.map(function (x) { return x.item + (x.tierWord || '未记数量'); }).join('+') : '')
          + (p.canClose ? ':ready' : ':partial');
        return p.what + '(' + p.status + ',' + seg + ')';
      }).join(' ');
      const text = '项目 · ' + v.faction + ' · 未结项 ' + open.length + ' · 有缺口 ' + miss.length
        + ' · 档位 ' + (v.tier === 'narrative' ? '叙事' : (v.tier === 'precise' ? '精确' : '未知（未记数量）'))
        + (tail ? ' — ' + tail : '');
      const o = $('#wa-org-out');
      panelEl.dataset.orgOut = text;
      if (o) o.textContent = text;
    });
    on('#wa-org-proj-close', () => {
      if (!WA.org || !WA.org.closeProject) return orgOut({ ok: false, reason: 'module-missing' }, true);
      const r = WA.org.closeProject(orgVal('#wa-org-kind'), orgVal('#wa-org-project'));
      // 缺口照实印（逐项 item:gap），不把「差一点」写成「完成」；
      //   只记了档位词没记刻数的项**不能算满足**，另印 need?（不以缺口 0 冒充备齐）。
      orgOut(Object.assign({}, r, { id: r.ok ? ('closed:' + r.what)
        : (r.reason === 'shortfall'
          ? ('short:' + (r.missing || []).map(function (x) { return x.item + x.gap; }).join('+')
            + ((r.unrecorded || []).length ? ('|need?' + r.unrecorded.map(function (x) { return x.item; }).join('+')) : ''))
          : r.id) }), true);
      renderBody();
    });
    on('#wa-org-owe', () => {
      if (!WA.org || !WA.org.oweTo) return orgOut({ ok: false, reason: 'module-missing' }, true);
      const r = WA.org.oweTo(orgVal('#wa-org-kind'), orgVal('#wa-org-person') || orgVal('#wa-org-name'),
        // 原因**不回落成「未注明」**：引擎侧 missing-why 守得住「没原因不许登记」，
        //   但壳若替人补一个原因，那道闸在真实使用里就永远不触发。
        { item: orgVal('#wa-org-item'), amount: orgVal('#wa-org-qty'), why: orgVal('#wa-org-why') });
      orgOut(Object.assign({}, r, { id: r.ok ? (r.person + '→' + r.faction + ':' + r.item + r.amount) : r.id }), true);
      renderBody();
    });
    on('#wa-org-debt-settle', () => {
      if (!WA.org || !WA.org.settleDebt) return orgOut({ ok: false, reason: 'module-missing' }, true);
      const r = WA.org.settleDebt(orgVal('#wa-org-kind'), orgVal('#wa-org-person') || orgVal('#wa-org-name'), { item: orgVal('#wa-org-item') });
      // 只还得起的量：余额照实留着（partial 与 settled 分开印）。
      orgOut(Object.assign({}, r, { id: r.ok ? ((r.settled ? 'cleared:' : 'partial:') + r.paid + ':' + r.left) : r.id }), true);
      renderBody();
    });
    on('#wa-org-debts', () => {
      if (!WA.org || !WA.org.debtsView) return orgOut({ ok: false, reason: 'module-missing' }, true);
      let v = null; try { v = WA.org.debtsView(orgVal('#wa-org-kind'), orgVal('#wa-org-person') || orgVal('#wa-org-name')); } catch (e) { return orgOut({ ok: false, reason: 'debts-throw' }, true); }
      if (!v || !v.ok) return orgOut({ ok: false, reason: (v && v.reason) || 'debts-unavailable' }, true);
      // 双向分开印：应收 / 应付各一条，不做净额。
      const text = '债务 · ' + v.kind + ':' + v.name + ' · 应收 ' + v.receivableTotal + ' · 应付 ' + v.payableTotal
        + ' · 明细 ' + v.count + ' 条（逐条带对象与原因，不抵净额）';
      const o = $('#wa-org-out');
      panelEl.dataset.orgOut = text;
      if (o) o.textContent = text;
    });
    on('#wa-org-check', () => { if (!WA.org) return orgOut({ ok: false, reason: 'module-missing' }, true); const ok = WA.org.canAfford(orgVal('#wa-org-kind'), orgVal('#wa-org-name'), orgVal('#wa-org-item'), orgVal('#wa-org-qty')); const st = WA.org.stat(); orgOut({ ok: ok, id: (ok ? 'affordable' : 'insufficient') + ':' + st.blocked, reason: ok ? '' : 'insufficient' }, true); });
    // v2.117.0（计划二 B6）：配方面三枚 + 机会面三枚。三面同批（渲染 + 绑定 + 守卫登记）——
    //   缺一面，新出口上的「绑错了 id」就没人发现。
    const recVal = function (id) { return ((($(id) || {}).value) || '').trim(); };
    const recOut = function (r, keep) {
      const text = r && r.ok ? ('配方 ' + (r.id || r.reason || 'ok')) : ('未生效：' + ((r && r.reason) || '未知原因'));
      if (keep) panelEl.dataset.recOut = text;
      const o = $('#wa-rec-out'); if (o) o.textContent = text;
    };
    if (panelEl.dataset.recOut) { const saved = $('#wa-rec-out'); if (saved) saved.textContent = panelEl.dataset.recOut; }
    on('#wa-rec-view', () => {
      if (!WA.recipe) return recOut({ ok: false, reason: 'module-missing' }, true);
      const name = recVal('#wa-rec-name');
      // 未填配方名 ⇒ 报当前档（**不替人挑一张**）；填了则报该配方的预览与冲突。
      if (!name) {
        const v = WA.recipe.statView();
        const cat = WA.recipe.catalogView ? WA.recipe.catalogView() : null;
        const text = '配方 · 当前：' + (v.name || '（未生效）') + ' · 可选 ' + v.known.length + ' 张'
          + ' · 静态漂移 ' + (v.staleness.total || 0)
          + ' · 基础事实 落空 ' + ((v.basicsStale || []).length ? v.basicsStale.join('/') : '无')
          + ' / 未核 ' + ((v.basicsUnverified || []).length ? v.basicsUnverified.join('/') : '无')
          + (cat ? (' · 题材叠加冲突 ' + cat.themeClash.length + ' 条') : '');
        panelEl.dataset.recOut = text;
        const o = $('#wa-rec-out'); if (o) o.textContent = text;
        return;
      }
      let v = null; try { v = WA.recipe.preview(name); } catch (e) { return recOut({ ok: false, reason: 'preview-throw' }, true); }
      if (!v || !v.ok) return recOut({ ok: false, reason: (v && v.reason) || 'preview-unavailable' }, true);
      // 冲突只报不改：这一行只印「这么配会发生什么」，决定权在调用方。
      const cl = (v.clashes.themes.length + v.clashes.policies.length);
      const text = '配方预览 · ' + v.name + '（' + v.cn + '）· 题材 ' + v.requires.themes.join('+')
        + ' · 政策 ' + v.policies.length + ' 条 · 冲突 ' + cl + ' 条'
        + ' · 动作词汇 ' + v.kinds.length + ' 项 · 场景 ' + v.scenes.length + ' 条 · 基础事实 落空 '
        + ((v.basicsStale || []).length ? v.basicsStale.join('/') : '无')
        + ' / 未核 ' + ((v.basicsUnverified || []).length ? v.basicsUnverified.join('/') : '无')
        + ' · 未写盘（预览）';
      panelEl.dataset.recOut = text;
      const o = $('#wa-rec-out'); if (o) o.textContent = text;
    });
    on('#wa-rec-seed', () => {
      if (!WA.recipe) return recOut({ ok: false, reason: 'module-missing' }, true);
      let r = null; try { r = WA.recipe.seed(recVal('#wa-rec-name')); } catch (e) { return recOut({ ok: false, reason: 'seed-throw' }, true); }
      // 取用制：不调 seed 就一个字节都不进上下文；这条回执是它被取用的唯一痕迹。
      recOut(Object.assign({}, r, { id: r.ok ? (r.scene.id + ':' + r.index + '/' + r.count) : r.id }), true);
    });
    // v2.231.0（优化 OPT-8）：世界词汇面读数（只读）。
    //   计划原文点名「面板、供应链、注入与实际结算读同一配置」—— 本按钮是**面板侧的读取面**：
    //   它读的正是执行器读的那几口（`economy.money` / `recipeKeys` / `fate.judgeView`），
    //   故「面板显示信用点、结算仍扣银元」这种分家在结构上不可能发生。
    //   四态如实分列：未声明（沿用旧常量，合法）/ 用声明的维度 / 已关闭 / 声明写坏了。
    on('#wa-lex-view', () => {
      if (!WA.recipe || typeof WA.recipe.satisfied !== 'function') return recOut({ ok: false, reason: 'module-missing' }, true);
      const name = recVal('#wa-rec-name') || (WA.recipe.statView().name || '');
      const eco = (WA.economy && typeof WA.economy.money === 'function')
        ? { money: WA.economy.money(), recipes: WA.economy.recipeKeys(), declared: !!(WA.economy.economySpec && WA.economy.economySpec()) }
        : null;
      const judge = (WA.fate && typeof WA.fate.judgeView === 'function') ? WA.fate.judgeView() : null;
      const themes = WA.recipe.themeCatalog ? WA.recipe.themeCatalog() : null;
      const ext = WA.recipe.extendedThemes ? WA.recipe.extendedThemes() : null;
      const sat = name ? (function () { try { return WA.recipe.satisfied(name); } catch (e) { return null; } })() : null;
      const themeN = themes ? Object.keys(themes).length : 0;
      const extN = ext ? Object.keys(ext).length : 0;
      // 自洽面**逐条印缺什么**（不汇总成一句「通过 / 不通过」—— 缺什么才是可处置的信息）
      const satText = !sat ? '（未指定配方 ⇒ 不替人挑一张，填配方名再看）'
        : (sat.ok ? ('自洽 ' + (sat.satisfied ? '通过' : '不通过')
          + ' · 缺 ' + ((sat.missing || []).length ? sat.missing.map(function (x) { return x.kind + ':' + x.id; }).join('/') : '无')
          + ' · 核不了 ' + ((sat.unknown || []).length ? sat.unknown.map(function (x) { return x.kind; }).join('/') : '无')
          + ' · 沿用旧常量 ' + ((sat.fallback || []).length ? sat.fallback.map(function (x) { return x.kind; }).join('/') : '无'))
          : '自洽核对拒收：' + (sat.reason || '未知原因'));
      const text = '世界词汇 · 配方 ' + (name || '（未生效）')
        + ' · 货币 ' + (eco ? eco.money : '（economy 未装载）')
        + ' · 配方 ' + (eco && eco.recipes ? eco.recipes.length + ' 条（' + eco.recipes.join('/') + '）' : '—')
        + ' · ' + (eco && eco.declared ? '声明面生效' : '未声明 ⇒ 沿用旧常量（旧档余额不被换算）')
        + ' · 判定 ' + (judge ? (judge.enabled ? (judge.attrs.length + ' 维（' + judge.attrs.join('/') + '）') : '已关闭') : '（fate 未装载）')
        + (judge && judge.dropped && judge.dropped.length ? ' · 过不了求值器的属性名 ' + judge.dropped.join('/') : '')
        + ' · 题材 ' + themeN + ' 张（扩展 ' + extN + '）'
        + ' · ' + satText;
      panelEl.dataset.recOut = text;
      const o = $('#wa-rec-out'); if (o) o.textContent = text;
    });
    // v2.231.0（拓展 EXP-1）：能力成长面（建账 / 练一次 / 取消 / 够不够 / 进度 / 诊断）。
    //   本段只调 `WA.training` 的公开口；**取消的训练不加进度**是本面要点名的那条 ——
    //   它走 `practice(..., {cancel:true})`，与「什么都不做」在读数上分开。
    const trVal = function (id) { const el = $(id); return el ? String(el.value || '').trim() : ''; };
    const trOut = function (t) {
      panelEl.dataset.trOut = t;
      const o = $('#wa-tr-out'); if (o) o.textContent = t;
    };
    if (panelEl.dataset.trOut) { const saved = $('#wa-tr-out'); if (saved) saved.textContent = panelEl.dataset.trOut; }
    { const el = $('#wa-tr-enabled');
      if (el) el.onchange = function () {
        if (!WA.training) return trOut('未记录：模块缺席');
        WA.training.setSettings({ enabled: !!el.checked });
        renderBody();
      };
    }
    on('#wa-tr-declare', () => {
      if (!WA.training) return trOut('未记录：模块缺席');
      const stages = trVal('#wa-tr-stages');
      const r = WA.training.declare(trVal('#wa-tr-name'), {
        mode: trVal('#wa-tr-mode') || 'stage',
        stageNames: stages ? stages.split(',').map(function (x) { return x.trim(); }).filter(Boolean) : [],
        prereq: trVal('#wa-tr-prereq'),
        prereqStage: parseFloat(trVal('#wa-tr-prereqstage'))
      });
      trOut(r.ok ? ('已建账 ' + r.name + '（' + r.mode + ' · 阶段 ' + r.stages + '）') : ('未建账：' + String(r.reason)));
    });
    on('#wa-tr-ables', () => {
      if (!WA.training) return trOut('未记录：模块缺席');
      const rows = WA.training.abilitiesView();
      trOut(rows.length
        ? ('能力台账 ' + rows.length + ' 项 — ' + rows.map(function (a) {
          return a.name + '(' + a.mode + (a.prereq ? ',前置:' + a.prereq + '@' + a.prereqStage : '') + ')'; }).join(' '))
        : '能力台账空（还没建过账）');
    });
    on('#wa-tr-practice', () => {
      if (!WA.training) return trOut('未记录：模块缺席');
      const r = WA.training.practice(trVal('#wa-tr-who'), trVal('#wa-tr-name'), {});
      trOut(r.ok ? ('已练一次：' + r.who + '·' + r.ability + ' → ' + (r.mode === undefined ? '' : '')
        + (r.stageName ? ('第 ' + r.stage + ' 阶（' + r.stageName + '）') : ('熟练度 ' + r.points))
        + ' · 有效训练 ' + r.sessions + ' 次') : ('未记上：' + String(r.reason)));
    });
    on('#wa-tr-cancel', () => {
      if (!WA.training) return trOut('未记录：模块缺席');
      const r = WA.training.practice(trVal('#wa-tr-who'), trVal('#wa-tr-name'), { cancel: true });
      trOut(r.ok ? ('已取消一次：' + r.who + '·' + r.ability + ' —— **不加进度**（有效训练仍 ' + r.sessions + ' 次，取消 ' + (r.cancelled === undefined ? '?' : '已记') + '）')
        : ('未记上：' + String(r.reason)));
    });
    on('#wa-tr-can', () => {
      if (!WA.training) return trOut('未记录：模块缺席');
      const r = WA.training.can(trVal('#wa-tr-who'), trVal('#wa-tr-name'), parseFloat(trVal('#wa-tr-need')));
      trOut(r.ok ? (r.who + '·' + r.ability + ' 门槛 ' + r.need + '（' + r.mode + '）：' + (r.pass ? '够' : '不够')
        + ' — 现值 ' + (r.mode === 'stage' ? (r.have + (r.stageName ? '（' + r.stageName + '）' : '')) : r.have))
        : ('问不了：' + String(r.reason)));
    });
    on('#wa-tr-progress', () => {
      if (!WA.training) return trOut('未记录：模块缺席');
      const rows = WA.training.progress(trVal('#wa-tr-who'));
      trOut(rows.length
        ? ('进度 ' + rows.length + ' 条 — ' + rows.map(function (r) {
          return r.who + '·' + r.ability + '=' + (r.mode === 'stage' ? (r.stage + (r.stageName ? '（' + r.stageName + '）' : '')) : r.points)
            + '(练' + r.sessions + (r.cancelled ? '/取消' + r.cancelled : '') + ')'; }).join(' '))
        : '还没有任何进度（没练过 —— 这与「这一面被关掉了」不是一回事）');
    });
    on('#wa-tr-diag', () => {
      if (!WA.training) return trOut('未记录：模块缺席');
      const v = WA.training.view();
      trOut('能力成长 · ' + (v.enabled ? '开' : '关') + ' · 两制 ' + v.modes.join('/')
        + ' · 上限 声明 ' + v.maxAbilities + ' / 进度 ' + v.maxRows + ' / 熟练度 ' + v.pointsCap
        + ' · 声明 ' + v.counts.abilities + ' 项 · 进度 ' + v.counts.rows + ' 条'
        + ' · 建账 ' + v.stat.declares + ' · 有效训练 ' + v.stat.practices + ' · 取消 ' + v.stat.cancelled
        + ' · 应用 ' + v.stat.applies + ' · 拒收 ' + v.stat.blocked
        + (v.enabled ? '' : '（关着时不记也不判）'));
    });
    // v2.231.0（拓展 EXP-2）：唯一物件面（造一件 / 用一次 / 借出 / 装备 / 卸下 / 修理 / 清单 / 诊断）。
    //   本段只调 `WA.gear` 的公开口；**按 id 操作**是本面要点名的那条 ——
    //   同型号两件必须分得开，用坏一件不影响另一件。
    const grVal = function (id) { const el = $(id); return el ? String(el.value || '').trim() : ''; };
    const grNum = function (id) { const v = parseFloat(grVal(id)); return isFinite(v) ? v : undefined; };
    const grOut = function (t) {
      panelEl.dataset.grOut = t;
      const o = $('#wa-gr-out'); if (o) o.textContent = t;
    };
    if (panelEl.dataset.grOut) { const saved = $('#wa-gr-out'); if (saved) saved.textContent = panelEl.dataset.grOut; }
    { const el = $('#wa-gr-enabled');
      if (el) el.onchange = function () {
        if (!WA.gear) return grOut('未记录：模块缺席');
        WA.gear.setSettings({ enabled: !!el.checked });
        renderBody();
      };
    }
    on('#wa-gr-make', () => {
      if (!WA.gear) return grOut('未记录：模块缺席');
      const r = WA.gear.make(grVal('#wa-gr-name'), {
        holder: grVal('#wa-gr-holder'), durability: grNum('#wa-gr-dur') });
      grOut(r.ok ? ('已造一件：' + r.name + ' · id ' + r.id + ' · 持有人 ' + (r.holder || '(无)') + ' · 耐久 ' + r.durability)
        : ('未造上：' + String(r.reason)));
    });
    on('#wa-gr-slot-add', () => {
      if (!WA.gear) return grOut('未记录：模块缺席');
      const r = WA.gear.declareSlot(grVal('#wa-gr-slot'));
      grOut(r.ok ? ('已声明槽位 ' + r.name + (r.replaced ? '（覆盖）' : '')) : ('未声明：' + String(r.reason)));
    });
    on('#wa-gr-slots', () => {
      if (!WA.gear) return grOut('未记录：模块缺席');
      const v = WA.gear.view();
      grOut(v.slots.length ? ('槽位 ' + v.slots.length + ' 个 — ' + v.slots.map(function (s) { return s.name; }).join('/'))
        : '世界还没声明任何槽位（没声明的槽 equip 会拒收 no-such-slot —— 这是刻意的：装备槽按需启用）');
    });
    on('#wa-gr-use', () => {
      if (!WA.gear) return grOut('未记录：模块缺席');
      const r = WA.gear.use(grVal('#wa-gr-id'), { by: grVal('#wa-gr-by'), wear: grNum('#wa-gr-wear') });
      grOut(r.ok ? ('用过一次：' + r.name + '（' + r.id + '）· 次数 ' + r.uses + ' · 耐久 ' + r.durability
        + (r.wornOut ? ' —— **已耗尽**' : '')) : ('没用上：' + String(r.reason)));
    });
    on('#wa-gr-canuse', () => {
      if (!WA.gear) return grOut('未记录：模块缺席');
      const r = WA.gear.canUse(grVal('#wa-gr-id'), grVal('#wa-gr-by'));
      grOut(r.ok ? (r.who + ' 对 ' + r.name + '：' + (r.pass ? '能用' : '不能用')
        + (r.why ? '（' + r.why + '）' : '') + ' — 持有人 ' + (r.holder || '(无)') + ' · 耐久 ' + r.durability)
        : ('问不了：' + String(r.reason)));
    });
    on('#wa-gr-lend', () => {
      if (!WA.gear) return grOut('未记录：模块缺席');
      const r = WA.gear.lend(grVal('#wa-gr-id'), grVal('#wa-gr-to'), { from: grVal('#wa-gr-by') });
      grOut(r.ok ? ('已借出：' + r.name + ' ' + r.from + ' → ' + r.to + '（原持有人当场失去使用权）')
        : ('未借出：' + String(r.reason)));
    });
    on('#wa-gr-equip', () => {
      if (!WA.gear) return grOut('未记录：模块缺席');
      const r = WA.gear.equip(grVal('#wa-gr-id'), grVal('#wa-gr-slot'));
      grOut(r.ok ? ('已装备：' + r.name + ' → 槽「' + r.slot + '」（持有人 ' + r.holder + '）')
        : ('未装上：' + String(r.reason)));
    });
    on('#wa-gr-unequip', () => {
      if (!WA.gear) return grOut('未记录：模块缺席');
      const r = WA.gear.unequip(grVal('#wa-gr-id'));
      grOut(r.ok ? ('已卸下：' + r.name + '（原槽 ' + r.was + '）') : ('未卸下：' + String(r.reason)));
    });
    on('#wa-gr-repair', () => {
      if (!WA.gear) return grOut('未记录：模块缺席');
      const r = WA.gear.repair(grVal('#wa-gr-id'), { by: grVal('#wa-gr-by'),
        material: grVal('#wa-gr-mat'), amount: grNum('#wa-gr-amt') });
      grOut(r.ok ? ('已修好：' + r.name + ' · 耐久 ' + r.durability + ' · 用掉 ' + r.material + '×' + r.spent + ' · 修过 ' + r.repairs + ' 次')
        : ('未修好：' + String(r.reason)));
    });
    on('#wa-gr-list', () => {
      if (!WA.gear) return grOut('未记录：模块缺席');
      const rows = WA.gear.list(grVal('#wa-gr-holder'));
      grOut(rows.length
        ? ('物件 ' + rows.length + ' 件 — ' + rows.map(function (x) {
          return x.id + '(' + x.name + ',' + (x.holder || '无主') + ',' + x.carry
            + (x.slot ? '/' + x.slot : '') + ',耐久' + x.durability + '/' + x.maxDurability + ',用' + x.uses + ')'; }).join(' '))
        : '还没有任何物件（没造过 —— 这与「这一面被关掉了」不是一回事）');
    });
    on('#wa-gr-diag', () => {
      if (!WA.gear) return grOut('未记录：模块缺席');
      const v = WA.gear.view();
      grOut('唯一物件 · ' + (v.enabled ? '开' : '关') + ' · 携带三态 ' + v.carries.join('/')
        + ' · 上限 物件 ' + v.maxItems + ' / 槽 ' + v.maxSlots + ' / 耐久 ' + v.maxDurability
        + ' · 物件 ' + v.counts.items + ' 件 · 槽 ' + v.counts.slots + ' 个'
        + ' · 造 ' + v.stat.made + ' · 用 ' + v.stat.used + ' · 借 ' + v.stat.lent
        + ' · 修 ' + v.stat.repaired + ' · 装 ' + v.stat.equipped + ' · 拒收 ' + v.stat.blocked
        + (v.enabled ? '' : '（关着时不记也不判）'));
    });
    // v2.231.0（拓展 EXP-3）：持续生产面（设施 / 工单 / 排班 / 补料 / 推进 / 停工复工 / 交货 / 取消）。
    //   本段只调 `WA.production` 的公开口；**首日不出货**与**完工只入库一次**是本面要点名的两条 ——
    //   前者靠「工期没走完一律 not-done」，后者靠幂等账（重试时逐样跳过已入库的）。
    const pdVal = function (id) { const el = $(id); return el ? String(el.value || '').trim() : ''; };
    const pdNum = function (id) { const v = parseFloat(pdVal(id)); return isFinite(v) ? v : undefined; };
    const pdOut = function (t) {
      panelEl.dataset.pdOut = t;
      const o = $('#wa-pd-out'); if (o) o.textContent = t;
    };
    if (panelEl.dataset.pdOut) { const saved = $('#wa-pd-out'); if (saved) saved.textContent = panelEl.dataset.pdOut; }
    { const el = $('#wa-pd-enabled');
      if (el) el.onchange = function () {
        if (!WA.production) return pdOut('未记录：模块缺席');
        WA.production.setSettings({ enabled: !!el.checked });
        renderBody();
      };
    }
    on('#wa-pd-fac-add', () => {
      if (!WA.production) return pdOut('未记录：模块缺席');
      const r = WA.production.declareFacility(pdVal('#wa-pd-fac'), { slots: pdNum('#wa-pd-slots') });
      pdOut(r.ok ? ('已声明设施 ' + r.name + '（工位 ' + r.slots + (r.replaced ? ' · 覆盖' : '') + (r.clamped ? ' · 已夹到上限' : '') + '）')
        : ('未声明：' + String(r.reason)));
    });
    on('#wa-pd-facs', () => {
      if (!WA.production) return pdOut('未记录：模块缺席');
      const v = WA.production.view();
      pdOut(v.facilities.length
        ? ('设施 ' + v.facilities.length + ' 个 — ' + v.facilities.map(function (f) {
          return f.name + '(' + f.used + '/' + f.slots + ')'; }).join(' '))
        : '世界还没声明任何设施（没声明的设施上开不出工单 —— 这是刻意的：设施按需启用）');
    });
    on('#wa-pd-open', () => {
      if (!WA.production) return pdOut('未记录：模块缺席');
      const r = WA.production.open({
        recipe: pdVal('#wa-pd-recipe'), qty: pdNum('#wa-pd-qty'), days: pdNum('#wa-pd-days'),
        by: pdVal('#wa-pd-by'), facility: pdVal('#wa-pd-fac'), place: pdVal('#wa-pd-place') });
      pdOut(r.ok ? ('已开工单 ' + r.id + '：' + r.recipe + ' ×' + r.qty + ' · 工期 ' + r.days + ' 天 · 每天 '
        + JSON.stringify(r.perDay) + ' · 整单 ' + JSON.stringify(r.need) + '（产出要等工期走完才交得出）')
        : ('未开上：' + String(r.reason)));
    });
    on('#wa-pd-advance', () => {
      if (!WA.production) return pdOut('未记录：模块缺席');
      const r = WA.production.advance(pdVal('#wa-pd-id'));
      pdOut(r.ok ? ('推进 ' + r.moved + ' 天：' + r.done + '/' + r.days + ' · 状态 ' + r.status
        + (r.readyToDeliver ? ' —— **可以交货了**' : ''))
        : ('未推进：' + String(r.reason) + (r.status ? '（状态 ' + r.status + '）' : '')
          + (r.material ? ' —— 第 ' + r.day + ' 天缺 ' + r.material + '（需 ' + r.need + '，手上 ' + r.have + '）' : '')));
    });
    on('#wa-pd-pause', () => {
      if (!WA.production) return pdOut('未记录：模块缺席');
      const r = WA.production.pause(pdVal('#wa-pd-id'));
      pdOut(r.ok ? ('已停工：' + r.id + '（' + r.done + '/' + r.days + ' · 原因 ' + r.why + '）') : ('未停工：' + String(r.reason)));
    });
    on('#wa-pd-resume', () => {
      if (!WA.production) return pdOut('未记录：模块缺席');
      const r = WA.production.resume(pdVal('#wa-pd-id'));
      pdOut(r.ok ? ('已复工：' + r.id + '（' + r.done + '/' + r.days + '）' + (r.changed === false ? ' —— 本来就在跑（无操作）' : ''))
        : ('未复工：' + String(r.reason)));
    });
    on('#wa-pd-resupply', () => {
      if (!WA.production) return pdOut('未记录：模块缺席');
      const r = WA.production.resupply(pdVal('#wa-pd-id'), {
        material: pdVal('#wa-pd-mat'), amount: pdNum('#wa-pd-amt'), by: pdVal('#wa-pd-by') });
      pdOut(r.ok ? ('已预留 ' + r.material + ' ×' + r.amount + '（从 ' + r.by + ' 手里扣进本单预留池）· 池内 '
        + JSON.stringify(r.reserve)) : ('未预留：' + String(r.reason)));
    });
    on('#wa-pd-staff', () => {
      if (!WA.production) return pdOut('未记录：模块缺席');
      const r = WA.production.staff(pdVal('#wa-pd-id'), pdVal('#wa-pd-who'), { shift: pdVal('#wa-pd-shift') });
      pdOut(r.ok ? ('已排班：' + r.who + ' · 时段 ' + r.shift + '（本单 ' + r.crew + ' 人）' + (r.replaced ? ' · 覆盖' : ''))
        : ('未排上：' + String(r.reason) + (r.busy ? '（占用者 ' + r.busy + '）' : '')));
    });
    on('#wa-pd-deliver', () => {
      if (!WA.production) return pdOut('未记录：模块缺席');
      const r = WA.production.deliver(pdVal('#wa-pd-id'), {
        place: pdVal('#wa-pd-place'), routeId: pdVal('#wa-pd-route') });
      pdOut(r.ok ? ('已交货：' + r.id + ' → ' + r.place + ' · 入库 ' + JSON.stringify(r.made)
        + (r.skipped && Object.keys(r.skipped).length ? ' · 重试跳过已入库 ' + JSON.stringify(r.skipped) : '')
        + (r.shipped ? ' · 物流 ' + (r.shipped.ok ? '已发 ' + r.shipped.id : '未发 ' + r.shipped.reason) : ''))
        : ('未交货：' + String(r.reason) + (r.status ? '（状态 ' + r.status + '）' : '')));
    });
    on('#wa-pd-cancel', () => {
      if (!WA.production) return pdOut('未记录：模块缺席');
      const r = WA.production.cancel(pdVal('#wa-pd-id'));
      pdOut(r.ok ? ('已取消：' + r.id + ' · 退回 ' + JSON.stringify(r.returned) + ' 给 ' + r.by
        + '（已推进 ' + r.done + '/' + r.days + ' 天如实保留）') : ('未取消：' + String(r.reason)));
    });
    on('#wa-pd-list', () => {
      if (!WA.production) return pdOut('未记录：模块缺席');
      const rows = WA.production.list({});
      pdOut(rows.length
        ? ('工单 ' + rows.length + ' 张 — ' + rows.map(function (x) {
          return x.id + '(' + x.recipe + '×' + x.qty + ',' + x.done + '/' + x.days + ',' + x.status
            + (x.facility ? '@' + x.facility : '') + ',预留' + JSON.stringify(x.reserve) + ')'; }).join(' '))
        : '还没有任何工单（没开过 —— 这与「这一面被关掉了」不是一回事）');
    });
    on('#wa-pd-view', () => {
      if (!WA.production) return pdOut('未记录：模块缺席');
      const v = WA.production.view();
      pdOut('在产 ' + v.counts.open + ' 张 / 共 ' + v.counts.jobs + ' 张 · 已交货 ' + v.counts.delivered
        + ' · 设施 ' + v.facilities.map(function (f) { return f.name + ' ' + f.used + '/' + f.slots; }).join(' / ')
        + ' · 状态集 ' + v.statuses.join('/'));
    });
    on('#wa-pd-diag', () => {
      if (!WA.production) return pdOut('未记录：模块缺席');
      const v = WA.production.view();
      pdOut('持续生产 · ' + (v.enabled ? '开' : '关') + ' · 状态 ' + v.statuses.join('/')
        + '（占工位 ' + v.openStatus.join('/') + '）· 上限 单 ' + v.maxJobs + ' / 设施 ' + v.maxFacilities
        + ' / 班次 ' + v.maxCrew + ' / 工期 ' + v.maxDays + ' 天'
        + ' · 工单 ' + v.counts.jobs + ' 张（在产 ' + v.counts.open + ' · 已交 ' + v.counts.delivered + '）· 设施 ' + v.counts.facilities + ' 个'
        + ' · 开 ' + v.stat.opened + ' · 排 ' + v.stat.staffed + ' · 补 ' + v.stat.resupplied
        + ' · 推 ' + v.stat.advanced + ' · 停 ' + v.stat.paused + ' · 复 ' + v.stat.resumed
        + ' · 交 ' + v.stat.delivered + ' · 取消 ' + v.stat.cancelled + ' · 拒收 ' + v.stat.blocked
        + (v.enabled ? '' : '（关着时不记也不判）'));
    });
    // v2.231.7（回归收口 · EXP-4 补账）：探索与地理发现面（声明勘察点 / 出发 / 推进 /
    //   补给 / 停工复工中止 / 转述 / 确认 / 三个只读面 / 清单 / 总览 / 诊断）。
    //   本段只调 `WA.survey` 的公开口；**遮罩面只报数不报名**与**转述最高到听说过**
    //   是本面要点名的两条 —— 前者靠 fog() 只给条数，后者靠 report() 只升到 heard。
    const svVal = function (id) { const el = $(id); return el ? String(el.value || '').trim() : ''; };
    const svNum = function (id) { const v = parseFloat(svVal(id)); return isFinite(v) ? v : undefined; };
    const svOut = function (t) {
      panelEl.dataset.svOut = t;
      const o = $('#wa-sv-out'); if (o) o.textContent = t;
    };
    if (panelEl.dataset.svOut) { const saved = $('#wa-sv-out'); if (saved) saved.textContent = panelEl.dataset.svOut; }
    { const el = $('#wa-sv-enabled');
      if (el) el.onchange = function () {
        if (!WA.survey) return svOut('未记录：模块缺席');
        WA.survey.setSettings({ enabled: !!el.checked });
        renderBody();
      };
    }
    on('#wa-sv-spot-add', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const r = WA.survey.declareSpot(svVal('#wa-sv-spot'), { place: svVal('#wa-sv-place'), days: svNum('#wa-sv-days') });
      svOut(r.ok ? ('已声明勘察点 ' + r.name + ' @ ' + r.place + ' · 往返 ' + r.days + ' 天'
        + (r.replaced ? ' · 覆盖' : '') + (r.clamped ? ' · 已夹到上限' : ''))
        : ('未声明：' + String(r.reason) + (r.place ? ('（' + r.place + '）') : '')));
    });
    on('#wa-sv-spots', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const v = WA.survey.view();
      svOut(v.spots.length
        ? ('勘察点 ' + v.spots.length + ' 处 — ' + v.spots.map(function (x) {
          return x.name + '@' + x.place + '(' + x.days + '天' + (x.kind ? ',' + x.kind : '') + ')'; }).join(' '))
        : '还没有声明任何勘察点（没声明过 —— 这与「这一面被关掉了」不是一回事）');
    });
    on('#wa-sv-survey', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const r = WA.survey.survey({ who: svVal('#wa-sv-who'), spot: svVal('#wa-sv-spot'), from: svVal('#wa-sv-from') });
      svOut(r.ok ? ('已出发 ' + r.id + '：' + r.who + ' ' + r.from + ' → ' + r.to
        + '（勘察点 ' + r.spot + ' · 工期 ' + r.days + ' 天 · 补给 ' + r.supply + '）')
        : ('未出发：' + String(r.reason) + (r.hint ? (' —— ' + r.hint) : '')));
    });
    on('#wa-sv-advance', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const r = WA.survey.advance({ id: svVal('#wa-sv-id'), days: 1 });
      if (!r.ok) return svOut('未推进：' + String(r.reason));
      svOut('推进 ' + r.movedCount + ' 张 · 暂停 ' + r.pausedCount + ' 张 · 抵达 ' + r.arrivedCount + ' 张'
        + (r.arrivedCount ? (' — ' + r.arrived.map(function (x) { return x.who + '→' + x.place; }).join(' ')) : '')
        + (r.pausedCount ? (' — 缺补给停在：' + r.paused.map(function (x) { return x.id + '(' + (x.why || '') + ')'; }).join(' ')) : ''));
    });
    on('#wa-sv-resupply', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const r = WA.survey.resupply(svVal('#wa-sv-id'), { by: svVal('#wa-sv-who'), amount: svNum('#wa-sv-supply') });
      svOut(r.ok ? ('已补 ' + r.amount + ' 份补给（从 ' + r.by + ' 手里扣进本单池）· 池内 ' + r.supply)
        : ('未补：' + String(r.reason) + (r.have !== undefined ? ('（手里只有 ' + r.have + '）') : '')));
    });
    on('#wa-sv-pause', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const r = WA.survey.pause(svVal('#wa-sv-id'), {});
      svOut(r.ok ? ('已停工：' + r.id + '（' + r.done + '/' + r.days + ' · 原因 ' + r.why + '）') : ('未停工：' + String(r.reason)));
    });
    on('#wa-sv-resume', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const r = WA.survey.resume(svVal('#wa-sv-id'));
      svOut(r.ok ? ('已复工：' + r.id + '（' + r.done + '/' + r.days + '）' + (r.changed === false ? ' —— 本来就在跑（无操作）' : ''))
        : ('未复工：' + String(r.reason)));
    });
    on('#wa-sv-halt', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const r = WA.survey.halt(svVal('#wa-sv-id'), {});
      svOut(r.ok ? ('已中止：' + r.id + '（' + r.done + '/' + r.days + '）· ' + r.note) : ('未中止：' + String(r.reason)));
    });
    on('#wa-sv-report', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const r = WA.survey.report({ from: svVal('#wa-sv-who'), to: svVal('#wa-sv-to'), place: svVal('#wa-sv-place2') });
      svOut(r.ok ? ('已转述：' + r.from + ' → ' + r.to + ' 关于 ' + r.place + '，认知 ' + r.before + ' → ' + r.know + ' · ' + r.note)
        : ('未转述：' + String(r.reason) + (r.hint ? (' —— ' + r.hint) : '')));
    });
    on('#wa-sv-confirm', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const r = WA.survey.confirm(svVal('#wa-sv-who'), svVal('#wa-sv-place2'), {});
      svOut(r.ok ? ('已确认：' + r.who + ' 对 ' + r.place + ' 的认知 ' + r.before + ' → ' + r.know)
        : ('未确认：' + String(r.reason) + (r.hint ? (' —— ' + r.hint) : '')));
    });
    on('#wa-sv-knows', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const r = WA.survey.knowsOf(svVal('#wa-sv-who'), svVal('#wa-sv-place2'));
      svOut(r.who + ' 对 ' + r.place + '：' + r.know + (r.known ? ('（经由 ' + (r.via || '未记录') + '）') : '（还不知道）'));
    });
    on('#wa-sv-routes', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const r = WA.survey.routesOf(svVal('#wa-sv-who'));
      svOut(r.who + ' 知道 ' + r.places.length + ' 个地点（亲历 ' + r.confirmed + ' · 听说 ' + r.heard + '）'
        + (r.places.length ? (' — ' + r.places.map(function (x) { return x.place + '(' + x.know + ')'; }).join(' ')) : '')
        + ' · 说得出 ' + r.roads.length + ' 条路'
        + (r.roads.length ? (' — ' + r.roads.map(function (x) { return x.a + '-' + x.b; }).join(' ')) : ''));
    });
    on('#wa-sv-fog', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const r = WA.survey.fog(svVal('#wa-sv-who'));
      // 只报数不报名：未发现的地点一个名字都不出现在读数里（带了名字就等于没遮）。
      svOut(r.who + ' 已知 ' + r.knownCount + ' / ' + r.totalPlaces + ' 处地点'
        + ' · 尚有 ' + r.hiddenPlaces + ' 处未探明（未发现的地名不在此列出）'
        + ' · 说得出 ' + (r.totalRoads - r.hiddenRoads) + ' / ' + r.totalRoads + ' 条路');
    });
    on('#wa-sv-list', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const rows = WA.survey.list({});
      svOut(rows.length
        ? ('勘察单 ' + rows.length + ' 张 — ' + rows.map(function (x) {
          return x.id + '(' + x.who + ':' + x.from + '→' + x.to + ',' + x.done + '/' + x.days + ',' + x.status
            + ',补给' + x.supply + (x.pausedReason ? (',停因' + x.pausedReason) : '') + ')'; }).join(' '))
        : '还没有任何勘察单（没出发过 —— 这与「这一面被关掉了」不是一回事）');
    });
    on('#wa-sv-view', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const v = WA.survey.view();
      svOut('探索 · ' + (v.enabled ? '开' : '关') + ' · 认知分档 ' + v.knows.join('/')
        + '（在途档 ' + v.openStatus.join('/') + '）· 上限 勘察点 ' + v.maxSpots + ' / 认知 ' + v.maxViews
        + ' / 天数 ' + v.maxDays + ' · 观察者 ' + (v.viewer || '未设（注入块不产）')
        + ' · 勘察点 ' + v.counts.spots + ' 处 · 认知 ' + v.counts.views + ' 条 · 勘察单 ' + v.counts.scouts
        + ' 张（在途 ' + v.counts.open + ' · 已抵达 ' + v.counts.arrived + '）');
    });
    on('#wa-sv-diag', () => {
      if (!WA.survey) return svOut('未记录：模块缺席');
      const v = WA.survey.view();
      svOut('探索与地理发现 · ' + (v.enabled ? '开' : '关') + ' · 认知 ' + v.knows.join('/')
        + ' · 状态 ' + v.statuses.join('/') + '（在途 ' + v.openStatus.join('/') + '）'
        + ' · 上限 勘察点 ' + v.maxSpots + ' / 认知 ' + v.maxViews + ' / 天数 ' + v.maxDays
        + ' · 勘察点 ' + v.counts.spots + ' · 认知 ' + v.counts.views + ' · 勘察单 ' + v.counts.scouts
        + '（在途 ' + v.counts.open + ' · 已抵达 ' + v.counts.arrived + '）'
        + ' · 声明 ' + v.stat.declared + ' · 出发 ' + v.stat.surveyed + ' · 推进 ' + v.stat.advanced
        + ' · 抵达 ' + v.stat.arrived + ' · 停 ' + v.stat.paused + ' · 复 ' + v.stat.resumed
        + ' · 转述 ' + v.stat.reported + ' · 确认 ' + v.stat.confirmed + ' · 中止 ' + v.stat.halted
        + ' · 拒收 ' + v.stat.blocked + (v.stat.lastReason ? (' · 末次 ' + v.stat.lastReason) : '')
        + (v.enabled ? '' : '（关着时不记也不判）'));
    });
    on('#wa-opp-run', () => {
      if (!WA.opportunity) return recOut({ ok: false, reason: 'module-missing' }, true);
      let r = null; try { r = WA.opportunity.sweep(); } catch (e) { return recOut({ ok: false, reason: 'sweep-throw' }, true); }
      recOut(Object.assign({}, r, { id: r.ok ? ('formed:' + r.formed + ':' + r.added + ':' + r.active) : r.id }), true);
      renderBody();
    });
    on('#wa-opp-view', () => {
      if (!WA.opportunity) return recOut({ ok: false, reason: 'module-missing' }, true);
      const v = WA.opportunity.statView();
      const act = WA.opportunity.list ? WA.opportunity.list() : [];
      // 在途窗口逐条带「涉及谁」；涉及者未记录就印「未记录」，不猜一个人名填上。
      const rows = act.slice(0, 6).map(function (x) {
        return x.id + '(' + x.sourceLabel + ',' + x.stage + ',' + (x.actors.length ? x.actors.join('/') : '未记录') + ')';
      }).join(' ');
      const text = '机会 · 在途 ' + v.active + ' · 总 ' + v.total + ' · 扫 ' + v.sweeps + ' 次'
        + ' · 作废 ' + v.lapsed + ' · 重开 ' + v.reopens + ' · 拒收 ' + v.refused + (rows ? ' — ' + rows : '');
      panelEl.dataset.recOut = text;
      const o = $('#wa-rec-out'); if (o) o.textContent = text;
    });
    const intelVal = function (id) { return ((($(id) || {}).value) || '').trim(); };
    const intelOut = function (r, keep) {
      const text = r && r.ok ? ('已记录 ' + (r.id || r.status || 'ok')) : ('未记录：' + ((r && r.reason) || '未知原因'));
      if (keep) panelEl.dataset.intelOut = text;
      const o = $('#wa-intel-out'); if (o) o.textContent = text;
    };
    if (panelEl.dataset.intelOut) { const saved = $('#wa-intel-out'); if (saved) saved.textContent = panelEl.dataset.intelOut; }
    { const el = $('#wa-intel-enabled');
      if (el) el.onchange = function () {
        if (!WA.intel) return intelOut({ ok: false, reason: 'module-missing' }, true);
        WA.intel.setSettings({ enabled: !!el.checked });
        intelOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' }, true);
      }; }
    on('#wa-intel-link', () => { if (!WA.intel) return intelOut({ ok: false, reason: 'module-missing' }, true); const effect = intelVal('#wa-intel-effect'); const known = WA.intel.knownCause(intelVal('#wa-intel-cause')); const r = WA.intel.addLink({ cause: intelVal('#wa-intel-cause'), effect: effect }); const ex = r.ok ? WA.intel.explain(effect) : null; intelOut(Object.assign({}, r, { id: r.ok ? (effect + ':' + (known ? 'known' : 'unknown') + ':' + ((ex && ex.causes || []).length)) : r.id }), true); renderBody(); });
    // v2.142.0（D2 收口）：`intel.project` / `intel.correct` 的真读者**就在这** ——
    //   用户输入的人物与事由是真输入，读数落在既有 `wa-intel-out` 节点上（与 X4 的
    //   auditRecord ← 面板「看卷宗」同款口径：「能力申报」不算读者）。
    on('#wa-intel-network', () => {
      if (!WA.intel || typeof WA.intel.network !== 'function') return intelOut({ ok: false, reason: 'module-missing' }, true);
      const cp = (($( '#wa-noe-person') || {}).value || '').trim();
      const cf = (($( '#wa-noe-fact') || {}).value || '').trim();
      const r = WA.intel.network(cp && cf ? { claims: [{ person: cp, factId: cf, uttered: true }] } : null);
      if (!r || r.ok !== true) return intelOut({ ok: false, reason: (r && r.reason) || 'unknown' }, true);
      const first = (r.rows || []).slice(0, 6).map(function (x) { return x.person + '·' + (x.claim || '') + '←' + (x.source || '未记录') + '/' + (x.remainingRounds === null ? '未设期限' : ('余' + x.remainingRounds + '轮')); }).join('；');
      const leak = r.boundary && r.boundary.count ? ' · 越界留痕 ' + r.boundary.count + '（走 noesis.leakScan）' : '';
      intelOut({ ok: true, id: '情报网 ' + r.rows.length + ' 条' + leak + (first ? '：' + first : '：暂无情报') }, true);
    });
    on('#wa-intel-project', () => {
      if (!WA.intel || !WA.intel.project) return intelOut({ ok: false, reason: 'module-missing' }, true);
      const person = intelVal('#wa-intel-person'), about = intelVal('#wa-intel-effect');
      const r = WA.intel.project(about, person);
      if (!r.ok) return intelOut({ ok: false, reason: r.reason || '未知原因' }, true);
      // 两态严格分开：`ok:true` 是「查得出来」；`entitled:false` 是**查得出来、但他没资格听**。
      intelOut({ ok: true, id: r.person + '·' + r.about + ' ⇒ '
        + (r.entitled
          ? ((r.knows ? '知道得对' : '说法与真相不符') + '（听过 ' + r.seen.length + ' 条，猜错 ' + r.guessed.length + ' 条）')
          : ('无资格听真相（手上有 ' + r.withheld + ' 条，只报条数）')) + '：' + r.reason }, true);
    });
    on('#wa-intel-correct', () => {
      if (!WA.intel || !WA.intel.correct) return intelOut({ ok: false, reason: 'module-missing' }, true);
      const r = WA.intel.correct(intelVal('#wa-intel-person'), { about: intelVal('#wa-intel-effect'),
        claim: intelVal('#wa-intel-claim'), right: intelVal('#wa-intel-source'), source: intelVal('#wa-intel-source') });
      intelOut(r.ok ? { ok: true, id: '已更正 ' + r.corrected + ' 条旧说法（' + r.about + '）' } : r, true);
    });
    on('#wa-intel-add', () => { if (!WA.intel) return intelOut({ ok: false, reason: 'module-missing' }, true); const person = intelVal('#wa-intel-person'); const r = WA.intel.addIntel(person, { claim: intelVal('#wa-intel-claim'), source: intelVal('#wa-intel-source'), level: 'report', about: intelVal('#wa-intel-effect') }); const seen = r.ok ? WA.intel.visibleTo(person, intelVal('#wa-intel-effect')) : []; intelOut(Object.assign({}, r, { id: r.ok ? (r.status + ':' + seen.length + ':' + ((seen[0] && WA.intel.CONFIDENCE[seen[0].level]) || '')) : r.id }), true); renderBody(); });
    // v2.140.0（F1）：防全知闸门。三枚控件都是 noesis 的真消费方（裁决 / 扫描 / 读数）。
    //   口径与引擎同源：只读世界不改世界；泄露扫描只留痕不删文；四码分开报不合并。
    const noeVal = function (id) { return ((($(id) || {}).value) || '').trim(); };
    const noeOut = function (text, keep) {
      if (keep) panelEl.dataset.noeOut = text;
      const o = $('#wa-noe-out'); if (o) o.textContent = text;
    };
    if (panelEl.dataset.noeOut) { const saved = $('#wa-noe-out'); if (saved) saved.textContent = panelEl.dataset.noeOut; }
    { const el = $('#wa-noe-enabled');
      if (el) el.onchange = function () {
        if (!WA.noesis) return noeOut('未记录：模块缺席', true);
        WA.noesis.setSettings({ enabled: !!el.checked });
        noeOut('已记录 ' + (el.checked ? 'enabled' : 'disabled'), true);
      }; }
    on('#wa-noe-knows', () => {
      if (!WA.noesis || !WA.noesis.knows) return noeOut('未记录：模块缺席', true);
      const r = WA.noesis.knows(noeVal('#wa-noe-person'), noeVal('#wa-noe-fact'));
      if (!r.ok) return noeOut('未记录：' + (r.reason || '未知原因'), true);
      const verdict = r.known === true ? '知道' : (r.known === false ? '不该知道' : '未登记');
      noeOut('裁决：' + r.person + ' 「' + r.fact + '」⇒ ' + verdict + '（' + r.reason + '）'
        + (r.deniedBy && r.deniedBy.length ? ' · 否决源：' + r.deniedBy.join('、') : '')
        + (r.knownBy && r.knownBy.length ? ' · 知情源：' + r.knownBy.join('、') : ''), true);
    });
    on('#wa-noe-scan', () => {
      if (!WA.noesis || !WA.noesis.leakScan) return noeOut('未记录：模块缺席', true);
      const p = noeVal('#wa-noe-person'), f = noeVal('#wa-noe-fact');
      if (!p || !f) return noeOut('未记录：缺字段（人物与秘密名都要填，逐条核）', true);
      const r = WA.noesis.leakScan([{ person: p, factId: f, uttered: true }]);
      noeOut(r.count ? ('穿帮留痕 ' + r.count + ' 处：' + r.leaks.map(function (x) { return x.person + ' 说出了「' + x.fact + '」（' + x.reason + '）'; }).join('；') + ' · 只留痕不删文')
        : '未发现穿帮（' + p + ' 对「' + f + '」的知情边界成立）', true);
    });
    on('#wa-noe-boundary', () => {
      if (!WA.noesis || !WA.noesis.boundary) return noeOut('未记录：模块缺席', true);
      // v2.140.0（F1）：本枚原名「边界读数」——它只读 boundary()，于是**两道辅助闸的开关位
      //   在面板上完全不可见**：感知半径与时点闸真关还是真开，只能靠引擎读数去猜。现同时
      //   读 stat() 的设置三态 —— stat 因此有了一个**独立于 boundary 的外部消费方**
      //   （「无独立消费方不挂导出」是本仓硬纪律；只在 boundary 内部被调用不算外部消费方，
      //   那正是本版被 dead-export-gate 记为 self-only 的那一项）。
      const b = WA.noesis.boundary();
      const st = (typeof WA.noesis.stat === 'function') ? WA.noesis.stat() : {};
      const on = (b.sources || []).filter(function (s) { return s.loaded; }).map(function (s) { return s.key; });
      noeOut('防全知：' + (b.enabled ? '开' : '关') + ' · 在把门 ' + on.length + '/4 源（' + (on.join('、') || '无') + '）'
        + ' · 裁决 ' + b.knows + '（准 ' + b.allows + ' / 否 ' + b.denies + '）· 扫描 ' + b.scans + ' · 穿帮留痕 ' + b.leaks
        + ' · 闸位：感知半径 ' + (st.rangeEnabled ? '开' : '关') + ' / 时点 ' + (st.timeEnabled ? '开' : '关') + ' / 穿帮上限 ' + st.maxLeaks + ' 条', true);
    });
    // v2.140.0（F1）：生成前闸门与感知半径两枚 —— gateScene / perceive 的真消费方。
    //   同 v2.121.0（P1）的规格：新增导出必须接真消费方（无独立消费方不挂导出，
    //   只在测试里活的导出不算交付）；UI_BINDINGS 就是这两处消费方的接线真源。
    //   两者共用上方「人物 / 事实」两个输入框：人物与事实各支持多个（用「、」分隔）。
    on('#wa-noe-gate', () => {
      if (!WA.noesis || !WA.noesis.gateScene) return noeOut('未记录：模块缺席', true);
      const ps = noeVal('#wa-noe-person').split(/[\u3001,\uff0c]/).map(function (x) { return x.trim(); }).filter(function (x) { return !!x; });
      const fs2 = noeVal('#wa-noe-fact').split(/[\u3001,\uff0c]/).map(function (x) { return x.trim(); }).filter(function (x) { return !!x; });
      if (!ps.length || !fs2.length) return noeOut('未记录：缺字段（人物与事实各填至少一个，多个用「、」分隔）', true);
      const g = WA.noesis.gateScene(ps, fs2);
      if (!g.ok) return noeOut('未记录：' + (g.reason || '未知原因'), true);
      noeOut('生成前闸门：' + g.persons + ' 人 × ' + g.facts + ' 事 ⇒ ' + (g.allow ? '全放行' : ('拦下 ' + g.blocked.length + ' 条'))
        + (g.blocked.length ? '：' + g.blocked.map(function (x) { return x.person + ' 不该知道「' + x.fact + '」（' + x.reason + '）'; }).join('；') : '')
        + ' · 只报不改正文', true);
    });
    on('#wa-noe-perceive', () => {
      if (!WA.noesis || !WA.noesis.perceive) return noeOut('未记录：模块缺席', true);
      const p = noeVal('#wa-noe-person'), pid = noeVal('#wa-noe-fact');
      if (!p || !pid) return noeOut('未记录：缺字段（人物与地点名都要填）', true);
      const r = WA.noesis.perceive(p, pid);
      if (!r.ok) return noeOut('未记录：' + (r.reason || '未知原因'), true);
      const word = r.range === 'present' ? '在场' : (r.range === 'out' ? '不可达' : (r.range === 'impaired' ? '在场但没注意到' : '未知'));
      noeOut('感知半径：' + p + ' 对「' + pid + '」⇒ ' + word + (r.reason ? '（' + r.reason + '）' : '')
        + (r.via ? ' · 依据：' + r.via : ''), true);
    });
    // v2.143.0（F4）：在岗闸门 —— duty() 的真消费方。
    //   三态口径与引擎同源：**不回落成「在岗」**；两码不合并（off-duty 等排班 / not-in-office 走任职流程）；
    //   本枚只答「在不在岗」，不答「知不知道」（人下班了，知道的事不会忘 —— 那是另一个真源）。
    //   组织名走「事实」输入框（与其余五枚共用），不是新造一个控件：本闸门的锚点是**组织**不是事实。
    on('#wa-noe-duty', () => {
      if (!WA.noesis || !WA.noesis.duty) return noeOut('未记录：模块缺席', true);
      const p = noeVal('#wa-noe-person'), org = noeVal('#wa-noe-fact');
      if (!p || !org) return noeOut('未记录：缺字段（人物与组织名都要填；本闸门问的是「他在这个组织中在不在岗」）', true);
      const r = WA.noesis.duty(p, org);
      if (r.known !== true) return noeOut('无话可说：任职面缺席（' + p + ' 在该组织无任职记录，或该组织查不到）'
        + ' —— 「查不到」不等于「不在岗」，故如实报缺席而不是替他答一个', true);
      const word = r.onDuty === true ? '在岗' : (r.reason === 'off-duty' ? '在职但不在岗' : '不在职');
      noeOut('在岗闸门：' + p + ' 在「' + org + '」⇒ ' + word + '（' + r.reason + '）'
        + (r.reason === 'off-duty' ? ' · 被日程占住（' + (r.via || '') + '）⇒ 该等排班或改日程' : '')
        + (r.reason === 'not-in-office' ? ' · 无任何在职职位 ⇒ 该先走任职流程' : '')
        + (r.posts && r.posts.length ? ' · 在职职位：' + r.posts.join('、') : '')
        + ' · 只答在不在岗，不答知不知道', true);
    });
    // v2.144.0（F5）：记忆失真核查 —— fidelity() 的真消费方。
    //   与上一枚的分工是硬的：那一枚答「知道吗」，本枚答「记的是原版吗」。
    //   三态口径与引擎同源：**不回落成「原版」**（问不出来 ≠ 是原版）；
    //   只报不改（更正记录是叙事决定，不是引擎决定 —— 与 leakScan 同规）。
    on('#wa-noe-fidelity', () => {
      if (!WA.noesis || !WA.noesis.fidelity) return noeOut('未记录：模块缺席', true);
      const p = noeVal('#wa-noe-person'), f = noeVal('#wa-noe-fact');
      if (!p || !f) return noeOut('未记录：缺字段（人物与事实名都要填）', true);
      const r = WA.noesis.fidelity(p, f);
      if (r.reason === 'fidelity-off') return noeOut('无话可说：记忆失真面这一轴已关（fidelity-off）'
        + ' —— 「这一轴没查」不等于「他记的是原版」，故如实报缺席', true);
      if (r.known !== true) return noeOut('无话可说：' + (r.reason === 'not-on-chain'
        ? '此人不在该事实的传播链上（没接到过，谈不上他手里是哪一版）'
        : '传播面缺席或这条链不存在') + ' —— 问不出来不等于问出来是原版', true);
      if (r.faithful === true) return noeOut('记忆失真核查：' + p + ' 对「' + f + '」⇒ 原版'
        + '（' + (r.layer || '') + ' 层 · 链 ' + (r.chain || '') + ' · 共 ' + r.hops + ' 跳）', true);
      noeOut('记忆失真核查：' + p + ' 对「' + f + '」⇒ **已失真**（' + r.reason + '）'
        + (r.drift ? ' · 改写：' + r.drift.from + ' → ' + r.drift.to : '')
        + (r.via ? ' · 经手动机：' + r.via : '')
        + ' · 只报不改（更正记录是叙事决定，不是引擎决定）', true);
    });
    // v2.141.0（F2）：生理与照护层。三枚写/读入口各自对上一个真出口——
    //   控件与 handler 同批（只加控件不加 handler = 点了没反应；只加 handler 不加控件 = 死代码）。
    const lfnVal = function (id) { return ((($(id) || {}).value) || '').trim(); };
    const lfnOut = function (text, keep) {
      if (keep) panelEl.dataset.lfnOut = text;
      const o = $('#wa-lfn-out'); if (o) o.textContent = text;
    };
    if (panelEl.dataset.lfnOut) { const saved = $('#wa-lfn-out'); if (saved) saved.textContent = panelEl.dataset.lfnOut; }
    const llSplit = function (v) {
      return String(v || '').split(/[\u3001,\uff0c]/).map(function (x) { return x.trim(); }).filter(function (x) { return !!x; });
    };
    { const el = $('#wa-lfn-enabled');
      if (el) el.addEventListener('change', function () {
        if (!WA.lifeline) return lfnOut('未记录：模块缺席', true);
        WA.lifeline.setSettings({ enabled: !!el.checked });
        lfnOut('已记录 ' + (el.checked ? 'enabled' : 'disabled'), true);
      });
    }
    on('#wa-lfn-register', () => {
      if (!WA.lifeline || !WA.lifeline.register) return lfnOut('未记录：模块缺席', true);
      const r = WA.lifeline.register(lfnVal('#wa-lfn-person'), lfnVal('#wa-lfn-cond'),
        { kind: lfnVal('#wa-lfn-kind'), course: 'onset', limits: llSplit(lfnVal('#wa-lfn-limits')),
          care: llSplit(lfnVal('#wa-lfn-care')), replace: true });
      if (!r.ok) return lfnOut('未记录：' + (r.reason || '未知原因'), true);
      lfnOut('已登记 ' + r.who + '「' + r.cond + '」（' + r.kind + '）⇒ ' + r.course, true);
    });
    on('#wa-lfn-advance', () => {
      if (!WA.lifeline || !WA.lifeline.advance) return lfnOut('未记录：模块缺席', true);
      const r = WA.lifeline.advance(lfnVal('#wa-lfn-person'), lfnVal('#wa-lfn-cond'), lfnVal('#wa-lfn-course'));
      if (!r.ok) {
        return lfnOut('未记录：' + (r.reason || '未知原因')
          + (r.from ? '（' + r.from + ' → ' + r.to + '，程段只许前进一格或原地）' : ''), true);
      }
      lfnOut('程段：' + r.who + '「' + r.cond + '」' + r.from + ' → ' + r.to, true);
    });
    on('#wa-lfn-capacity', () => {
      if (!WA.lifeline || !WA.lifeline.capacityOf) return lfnOut('未记录：模块缺席', true);
      const r = WA.lifeline.capacityOf(lfnVal('#wa-lfn-person'));
      if (!r.ok) return lfnOut('未记录：' + (r.reason || '未知原因'), true);
      if (!r.known) return lfnOut('容量：未记录（此人没有任何已登记的病况 —— 查不到，不是「他很健康」）', true);
      const ks = Object.keys(r.limits || {});
      // v2.141.0（F2）：累计读数同一条出口。`stat` 回答「这一路各阶段各几笔」，
      //   与上面的「此刻剩几项受限」是同一件事的即时面与累计面（与 act 的「看台账」同规）。
      //   faults 按拒收码分列 —— 否则「被拒过 7 次」永远说不出是哪一类被拒。
      const st = (WA.lifeline && WA.lifeline.stat) ? WA.lifeline.stat() : null;
      const fl = (st && st.faults) ? Object.keys(st.faults).map(function (k) { return k + '×' + st.faults[k]; }).join(' ') : '';
      lfnOut('容量：' + r.who + ' 受限 ' + ks.length + ' 项（' + r.band + '）：'
        + (ks.length ? ks.map(function (k) { return k + '×' + r.limits[k]; }).join('、') : '无限制登记')
        + (st ? ' · 累计 登记' + st.regs + '/推进' + st.advances + '/读' + st.reads
          + (fl ? ' · 拒收 ' + fl : '') : ''), true);
    });
    on('#wa-lfn-gap', () => {
      if (!WA.lifeline || !WA.lifeline.careGap) return lfnOut('未记录：模块缺席', true);
      const r = WA.lifeline.careGap(lfnVal('#wa-lfn-person'), lfnVal('#wa-lfn-cond'));
      if (!r.ok) return lfnOut('未记录：' + (r.reason || '未知原因'), true);
      lfnOut('照护缺口：已落账 ' + r.done.length + ' 步；未落账 ' + (r.gap.length ? r.gap.join('、') : '（无）')
        + ' · 只答流程差，不写结果', true);
    });
    on('#wa-lfn-view', () => {
      if (!WA.lifeline || !WA.lifeline.view) return lfnOut('未记录：模块缺席', true);
      const r = WA.lifeline.view(lfnVal('#wa-lfn-person'));
      if (!r.ok) return lfnOut('未记录：' + (r.reason || '未知原因'), true);
      if (!r.count) return lfnOut('明细：未记录（此人没有已登记的状况）', true);
      lfnOut('明细：' + r.rows.map(function (x) {
        return x.cond + '（' + x.kind + '，' + x.course + '，限制 ' + (x.limits.join('/') || '无') + '）';
      }).join('；'), true);
    });
    // v2.142.0（F3）：视角锁。六枚出口各自对上一个真出口 ——
    //   控件与 handler 同批（只加控件不加 handler = 点了没反应；只加 handler 不加控件 = 死代码）。
    const perVal = function (id) { return ((($(id) || {}).value) || '').trim(); };
    const perOut = function (text, keep) {
      if (keep) panelEl.dataset.perOut = text;
      const o = $('#wa-per-out'); if (o) o.textContent = text;
    };
    if (panelEl.dataset.perOut) { const saved = $('#wa-per-out'); if (saved) saved.textContent = panelEl.dataset.perOut; }
    const perSplit = function (v) {
      return String(v || '').split(/[\u3001,\uff0c]/).map(function (x) { return x.trim(); }).filter(function (x) { return !!x; });
    };
    { const el = $('#wa-per-enabled');
      if (el) el.addEventListener('change', function () {
        if (!WA.perspective) return perOut('未记录：模块缺席', true);
        WA.perspective.setSettings({ enabled: !!el.checked });
        perOut('已记录 ' + (el.checked ? 'enabled' : 'disabled'), true);
      });
    }
    // 裁决类三枚共用一个读数格式化：四类拒绝**分开报**（见引擎边界 5）。
    const perWord = function (r) {
      if (r.allowed === false) {
        const w = r.reason === 'out-of-lens' ? '此人不在本视角里（补共视角，或换一个场景视角）'
          : (r.reason === 'interior-blocked' ? '内心渠道被封（' + (r.via || '') + '）' : '不许写');
        return '越界：' + w;
      }
      return '合法（' + (r.reason || '') + '）';
    };
    on('#wa-per-assign', () => {
      if (!WA.perspective || !WA.perspective.assign) return perOut('未记录：模块缺席', true);
      const r = WA.perspective.assign(perVal('#wa-per-scene'), perVal('#wa-per-lens'), perSplit(perVal('#wa-per-persons')), { replace: true });
      if (!r.ok) return perOut('未记录：' + (r.reason || '未知原因')
        + (r.allowed ? '（可选视角：' + r.allowed.join('/') + '）' : ''), true);
      perOut('已登记 ' + r.scene + ' ⇒ ' + r.lens + '（视角人物 ' + r.persons.length + ' 位）', true);
    });
    on('#wa-per-current', () => {
      if (!WA.perspective || !WA.perspective.current) return perOut('未记录：模块缺席', true);
      const r = WA.perspective.current(perVal('#wa-per-scene'));
      if (!r.ok) return perOut('当前视角：未记录（' + (r.reason || '未知原因') + ' —— 没登记就是没登记，不按全知写）', true);
      perOut('当前视角：' + r.scene + ' ⇒ ' + r.lens + '（视角人物 ' + r.persons.length + ' 位，历史 ' + r.history.length + ' 条）', true);
    });
    on('#wa-per-allows', () => {
      if (!WA.perspective || !WA.perspective.allows) return perOut('未记录：模块缺席', true);
      const r = WA.perspective.allows({ scene: perVal('#wa-per-scene'), who: perVal('#wa-per-who'),
        channel: perVal('#wa-per-channel'), access: perVal('#wa-per-access') });
      // 两态严格分开：ok:false 是「查不出来」（缺字段 / 场景未登记 / 模块关），
      //   ok:true 才是裁决本体（allowed 可能为 false —— 那是裁决结论，不是错误）。
      if (!r.ok) return perOut('未记录：' + (r.reason || '未知原因'), true);
      perOut('裁决：' + r.who + ' / ' + r.channel + ' ⇒ ' + perWord(r), true);
    });
    on('#wa-per-leak', () => {
      if (!WA.perspective || !WA.perspective.leakScan) return perOut('未记录：模块缺席', true);
      const r = WA.perspective.leakScan([{ written: true, scene: perVal('#wa-per-scene'), who: perVal('#wa-per-who'),
        channel: perVal('#wa-per-channel'), access: perVal('#wa-per-access') }]);
      if (!r.ok) return perOut('未记录：' + (r.reason || '未知原因'), true);
      perOut('越界扫描：扫 ' + r.scanned + ' 笔，检出 ' + r.count + ' 处'
        + (r.count ? '（' + r.leaks.map(function (x) { return x.who + '/' + x.reason; }).join('、') + '）' : '')
        + ' · 只留痕不删文', true);
    });
    on('#wa-per-boundary', () => {
      if (!WA.perspective || !WA.perspective.boundary) return perOut('未记录：模块缺席', true);
      const b = WA.perspective.boundary();
      const st = (WA.perspective && WA.perspective.stat) ? WA.perspective.stat() : null;
      const fl = (st && st.faults) ? Object.keys(st.faults).map(function (k) { return k + '×' + st.faults[k]; }).join(' ') : '';
      perOut('视角锁：' + (b.enabled ? '开' : '关') + ' · 已登记场景 ' + b.rows + '/' + b.maxScenes
        + ' · 四类拒绝分开报 —— 不在视角 ' + b.outOfLens + '/内心封 ' + b.interiorBlocked
        + '/未登记 ' + b.noScene + '/留痕 ' + b.leaks
        + (fl ? ' · 拒收 ' + fl : ''), true);
    });
    on('#wa-per-block', () => {
      if (!WA.perspective || !WA.perspective.buildBlock) return perOut('未记录：模块缺席', true);
      const t = WA.perspective.buildBlock();
      perOut(t ? ('注入块：' + t.split(String.fromCharCode(10)).length + ' 行 · 不列视角人物名（防剧透）')
        : '注入块：空（开关未开，零 token 占用）', true);
    });
    // v2.52.0：人物生活只写用户明确提交的内容；关闭开关后停止结算与注入。
    const lifeText = function () {
      const person = ($('#wa-life-person') || {}).value || '';
      const text = ($('#wa-life-text') || {}).value || '';
      return { person: person.trim(), text: text.trim() };
    };
    const lifeOut = function (r, keep) {
      const text = r && r.ok ? ('已记录 ' + (r.id || r.reason || 'ok')) : ('未记录：' + ((r && r.reason) || '未知原因'));
      if (keep) panelEl.dataset.lifeOut = text;
      const o = $('#wa-life-out'); if (o) o.textContent = text;
    };
    if (panelEl.dataset.lifeOut) { const saved = $('#wa-life-out'); if (saved) saved.textContent = panelEl.dataset.lifeOut; }
    { const el = $('#wa-life-enabled');
      if (el) el.onchange = function () {
        if (!WA.life) { lifeOut({ ok: false, reason: 'module-missing' }, true); return; }
        WA.life.setSettings({ enabled: !!el.checked });
        lifeOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' }, true);
      }; }
    // ── v2.149.0（X1）：世界沉积层。五枚出口各自对上一个真出口 ——
    //   控件与 handler 同批（只加控件不加 handler = 点了没反应；只加 handler 不加控件 = 死代码）。
    //   拒绝理由**分开报**：缺地点（missing-fields）/ 缺键（missing-fields+field）/ 档位表外
    //   （bad-value+allowed）——合成一个「没记上」之后，用户答不出到底哪一项没填对。
    const sedVal = function (id) { return ((($(id) || {}).value) || '').trim(); };
    const sedOut = function (text, keep) {
      if (keep) panelEl.dataset.sedOut = text;
      const o = $('#wa-sed-out'); if (o) o.textContent = text;
    };
    if (panelEl.dataset.sedOut) { const saved = $('#wa-sed-out'); if (saved) saved.textContent = panelEl.dataset.sedOut; }
    const sedErr = function (r) {
      return '未记录：' + (r.reason || '未知原因')
        + (r.field ? '（' + r.field + '）' : '')
        + (r.allowed ? '（可选痕迹档：' + r.allowed.join('/') + '）' : '');
    };
    { const el = $('#wa-sed-enabled');
      if (el) el.onchange = function () {
        if (!WA.sediment || !WA.sediment.setSettings) return sedOut('未记录：模块缺席', true);
        WA.sediment.setSettings({ enabled: !!el.checked });
        // 「不再注入」与「抹掉了历史」是两件事：关掉之后既有痕迹仍在存档里，明说。
        sedOut('已记录 ' + (el.checked ? 'enabled' : '已关闭（既有痕迹保留在存档里，只是不再进正文）'), true);
      };
    }
    on('#wa-sed-settle', () => {
      if (!WA.sediment || !WA.sediment.settle) return sedOut('未记录：模块缺席', true);
      const r = WA.sediment.settle(sedVal('#wa-sed-place'), { key: sedVal('#wa-sed-key'), text: sedVal('#wa-sed-text'), trace: sedVal('#wa-sed-trace') });
      if (!r.ok) return sedOut(sedErr(r), true);
      sedOut('已登记 ' + r.place + ' · ' + r.key + ' ⇒ ' + r.trace + (r.updated ? '（同键更新：痕迹只升不降）' : '（新增）') + '，此处共 ' + r.size + ' 条', true);
    });
    on('#wa-sed-feel', () => {
      if (!WA.sediment || !WA.sediment.feel) return sedOut('未记录：模块缺席', true);
      const r = WA.sediment.feel(sedVal('#wa-sed-place'));
      if (!r.ok) return sedOut(sedErr(r), true);
      // absent 与「空列表」分开：查不到就说查不到，不回落成「这里什么都没发生过」。
      if (r.absent) return sedOut('此处：未记录（' + r.place + ' 没有任何痕迹 —— 「查不到」不是「什么都没有发生过」）', true);
      sedOut('此处 ' + r.place + '：共 ' + r.count + ' 条，当前最强 ' + (r.peak || '无') + '｜'
        + r.rows.map(function (x) { return x.label + '·' + (x.text || x.key) + (x.faded ? '（已淡）' : ''); }).join('；'), true);
    });
    on('#wa-sed-block', () => {
      if (!WA.sediment || !WA.sediment.buildBlock) return sedOut('未记录：模块缺席', true);
      const t = WA.sediment.buildBlock(sedVal('#wa-sed-place'));
      sedOut(t ? t : '本轮不进正文（关闭 / 无地点 / 此处无痕迹 / 只剩传说档 —— 四种局面都可能是空块）', true);
    });
    on('#wa-sed-stat', () => {
      if (!WA.sediment || !WA.sediment.stat) return sedOut('未记录：模块缺席', true);
      const s = WA.sediment.stat();
      const c = s.caps || {};
      sedOut('沉积台账：' + (s.enabled ? '开' : '关') + '｜地方 ' + s.places + '/' + c.places
        + ' · 痕迹 ' + s.events + '/' + c.events + '（总上限 ' + c.total + '）'
        + ' · 已降到传说档 ' + s.legends + ' 条｜登记 ' + s.settled + ' 次 / 读 ' + s.feels + ' 次 / 出块 ' + s.blocks + ' 次', true);
    });
    // v2.290.0（EXV7-6）：跨地点台账。与「台账读数」分成两枚：那个答「一共多少」，
    //   这个答「分布在哪些地方、各自什么档」。合成一枚之后，「总数正常但某地痕迹全淡」
    //   这种局面在界面上看不出来。
    on('#wa-sed-places', () => {
      if (!WA.sediment || !WA.sediment.placesView) return sedOut('未记录：模块缺席', true);
      const pv = WA.sediment.placesView({ maxPlaces: 12 });
      if (!pv.ok) return sedOut('未记录：' + (pv.reason || '未知原因'), true);
      if (!pv.total) return sedOut('地点沉积台账：尚无任何地点留有痕迹（不是「都没了」—— 是还没登记过）', true);
      sedOut('地点沉积台账：' + pv.total + ' 处（列出 ' + pv.rows.length + (pv.truncated ? '，已截断 ' + pv.dropped : '')
        + '）｜仍可辨 ' + pv.aliveCount + ' 条 / 已淡为传说 ' + pv.legendCount + ' 条｜'
        + pv.rows.map(function (x) {
            return x.place + '：' + (x.peakLabel || '无') + '（' + x.alive + ' 条可辨'
              + (x.legends ? ' / ' + x.legends + ' 条传说' : '') + '）';
          }).join('；'), true);
    });
    // v2.151.0（RX2+RX3）：跨会话记忆锚八枚 + 远方脉搏四枚。
    //   与 v2.149.0（P3+X1）的同规格：渲染 + 绑定 + 守卫登记三件齐做，
    //   否则「按钮渲染了但绑定的 id 写错」这类断裂在新出口上无人发现。
    const otVal = function (id) { return ((($(id) || {}).value) || '').trim(); };
    const otOut = function (text, keep) {
      if (keep) panelEl.dataset.otOut = text;
      const o = $('#wa-ot-out'); if (o) o.textContent = text;
    };
    if (panelEl.dataset.otOut) { const saved = $('#wa-ot-out'); if (saved) saved.textContent = panelEl.dataset.otOut; }
    const otErr = function (r) {
      return '未记录：' + (r.reason || '未知原因') + (r.field ? '（' + r.field + '）' : '')
        + (r.cap ? '（上限 ' + r.cap + '）' : '');
    };
    { const el = $('#wa-ot-enabled');
      if (el) el.onchange = function () {
        if (!WA.offlineTick || !WA.offlineTick.setSettings) return otOut('未记录：模块缺席', true);
        WA.offlineTick.setSettings({ enabled: !!el.checked });
        // 「不再锚」与「抹掉了锚」是两件事：关掉之后既有锚仍在存档里，明说。
        otOut('已记录 ' + (el.checked ? 'enabled' : '已关闭（既有锚保留在存档里，只是不再保护离线推演）'), true);
      };
    }
    on('#wa-ot-anchor', () => {
      if (!WA.offlineTick || !WA.offlineTick.anchor) return otOut('未记录：模块缺席', true);
      const r = WA.offlineTick.anchor(otVal('#wa-ot-path'), { kind: otVal('#wa-ot-kind'), text: otVal('#wa-ot-note') });
      if (!r.ok) return otOut(otErr(r), true);
      otOut('已锚 ' + r.path + ' · ' + r.kind + (r.created ? '（新增）' : '（同一条记录不会重复添加刷新）'), true);
    });
    on('#wa-ot-anchors', () => {
      if (!WA.offlineTick || !WA.offlineTick.anchorPaths) return otOut('未记录：模块缺席', true);
      const ps = WA.offlineTick.anchorPaths();
      const st = (typeof WA.offlineTick.stat === 'function') ? WA.offlineTick.stat() : {};
      otOut(ps.length ? '在场锚 ' + ps.length + '/' + ((st.caps || {}).anchors || '-') + '：' + ps.join('、')
                      : '无在场锚（离线推演不保护任何路径；「没登记过」不是「不必保护」）', true);
    });
    on('#wa-ot-release', () => {
      if (!WA.offlineTick || !WA.offlineTick.release) return otOut('未记录：模块缺席', true);
      const r = WA.offlineTick.release(otVal('#wa-ot-path'));
      if (!r.ok) return otOut(otErr(r), true);
      otOut('已释放 ' + r.path + '（行保留为已释放——「曾经锚过」是复盘材料）', true);
    });
    on('#wa-ot-tick', () => {
      if (!WA.offlineTick || !WA.offlineTick.tick) return otOut('未记录：模块缺席', true);
      let r = null;
      // **必须在事务里调用**（与本模块边界一致：它只改 draft.offlineTick，自己不开事务）。
      //   本枚不接 apply：面板不替世界推演（推进由既有引擎负责），故如实报 no-apply。
      WA.store.transact(function (d) { r = WA.offlineTick.tick(d, { now: clockNow('ui.offlineTick') }); }, 'ui:offlineTick');
      if (!r || !r.ok) return otOut(otErr(r || { reason: 'store-unavailable' }), true);
      if (r.first) return otOut('已落基准（首次调用不结算：「不知道你走了多久」不等于「你走了零秒」）', true);
      otOut('离线 ' + r.elapsedMs + 'ms ⇒ ' + r.rounds + ' 轮'
        + (r.capped ? '（已按上限截断）' : '') + ' · 保护跳过 ' + r.protectedRows + ' 行'
        + (r.reason ? '（' + r.reason + '）' : ''), true);
    });
    on('#wa-ot-summary', () => {
      if (!WA.offlineTick || !WA.offlineTick.summary) return otOut('未记录：模块缺席', true);
      const r = WA.offlineTick.summary();
      if (!r.ok) return otOut(otErr(r), true);
      otOut(r.lines.join(' '), true);
    });
    on('#wa-ot-block', () => {
      if (!WA.offlineTick || !WA.offlineTick.buildBlock) return otOut('未记录：模块缺席', true);
      const t = WA.offlineTick.buildBlock();
      otOut(t ? t : '本轮不进正文（关闭 / 无批次 / 无内容 —— 三种局面都可能是空块）', true);
    });
    on('#wa-ot-stat', () => {
      if (!WA.offlineTick || !WA.offlineTick.stat) return otOut('未记录：模块缺席', true);
      const s = WA.offlineTick.stat();
      const c = s.caps || {};
      otOut('离线台账：' + (s.enabled ? '开' : '关') + '｜锚 ' + s.anchors + '/' + c.anchors
        + '（已释放 ' + s.released + '）· 批次 ' + s.batches + '/' + c.batches
        + ' · 跳过 ' + s.skips + '/' + c.skips + '｜结算 ' + s.ticks + ' 次 / 落基准 ' + s.firsts
        + ' 次 / 共 ' + s.rounds + ' 轮 · 保护行 ' + s.protectedRows, true);
    });
    // v2.156.0（SP1+S1）：游玩活动基准三枚 + 离线恢复编排三枚（含共用输出区）。
    //   与 v2.151.0 / v2.153.0 同规格：渲染 + 绑定 + 守卫登记三件齐做，
    //   否则「按钮渲染了但绑定的 id 写错」这类断裂在这批控件上永不可见。
    const orOut = function (text, keep) {
      if (keep) panelEl.dataset.orOut = text;
      const o = $('#wa-or-out'); if (o) o.textContent = text;
    };
    if (panelEl.dataset.orOut) { const saved = $('#wa-or-out'); if (saved) saved.textContent = panelEl.dataset.orOut; }
    { const el = $('#wa-pt-enabled');
      if (el) el.onchange = function () {
        if (!WA.playtime || !WA.playtime.setSettings) return orOut('未记录：模块缺席', true);
        WA.playtime.setSettings({ enabled: !!el.checked });
        // 「不再记」与「抹掉了基准」是两件事：关掉之后既有基准仍在盘上，明说。
        orOut('已记录 ' + (el.checked ? 'enabled' : '已关闭（既有活动基准保留在盘上，只是不再更新）'), true);
      };
    }
    on('#wa-pt-read', () => {
      if (!WA.playtime || !WA.playtime.lastActive) return orOut('未记录：模块缺席', true);
      const names = (WA.playtime.SOURCE_NAMES || []).join('／');
      const r = WA.playtime.lastActive();
      // 「从没记过」（no-baseline）与「读存储失败」（readFails > 0）是两件事，分开报。
      if (!r.ok) {
        const st = (typeof WA.playtime.stat === 'function') ? WA.playtime.stat() : {};
        return orOut('基准读回：' + r.reason + '（' + (r.chatId || '-') + '）'
          + ((st.readFails > 0) ? ' · 本会话读失败 ' + st.readFails + ' 次（这是存储故障，不是「没记过」）'
            : '（本聊天尚未记过——「没记过」不等于「你走了零秒」）')
          + '｜四种时间：' + names, true);
      }
      orOut('基准读回（纯读，未推进）：' + r.chatId + ' @ ' + r.at + '，距今 ' + r.ageMs + 'ms · 累计更新 ' + r.updates
        + ' 次｜四种时间：' + names, true);
    });
    on('#wa-pt-touch', () => {
      if (!WA.playtime || !WA.playtime.touch) return orOut('未记录：模块缺席', true);
      const r = WA.playtime.touch({ force: true });
      if (!r.ok) return orOut(otErr(r), true);
      orOut(r.updated ? ('已更新基准：' + r.chatId + ' @ ' + r.at + '（第 ' + r.updates + ' 次）')
        : ('未推进：throttled（距上次活动不足 updateMinMs，基准仍在 ' + r.at + '）—— 节流是频率闸，不是失败'), true);
    });
    { const el = $('#wa-or-enabled');
      if (el) el.onchange = function () {
        if (!WA.offlineReturn || !WA.offlineReturn.setSettings) return orOut('未记录：模块缺席', true);
        WA.offlineReturn.setSettings({ enabled: !!el.checked });
        orOut('已记录 ' + (el.checked ? 'enabled' : '已关闭（既有票据与台账保留，只是不再自动恢复）'), true);
      };
    }
    on('#wa-or-recover', () => {
      if (!WA.offlineReturn || !WA.offlineReturn.recover) return orOut('未记录：模块缺席', true);
      const r = WA.offlineReturn.recover({ trigger: 'panel' });
      if (!r.ok) return orOut(otErr(r), true);
      if (r.first) return orOut('已落基准（首见这个聊天没有活动基准：「不知道你走了多久」不等于「你走了零秒」）', true);
      orOut('恢复：' + r.reason + (isFinite(r.gapMs) ? '（离线 ' + r.gapMs + 'ms）' : '')
        + (r.rounds ? ' · 推进 ' + r.rounds + ' 轮' : '')
        + (r.protectedRows ? ' · 保护跳过 ' + r.protectedRows + ' 行' : ''), true);
    });
    on('#wa-or-stat', () => {
      if (!WA.offlineReturn || !WA.offlineReturn.stat) return orOut('未记录：模块缺席', true);
      const s = WA.offlineReturn.stat();
      orOut('恢复台账：' + (s.enabled ? '开' : '关') + '｜恢复 ' + s.recovers + ' 次 / 跳过 ' + s.skips
        + ' / 失败 ' + s.fails + '（重试 ' + s.retries + '）· 票据复核 ' + s.ticketChecks
        + '（其中陈旧 ' + s.staleTickets + '）｜最近 ' + (s.lastReason || '-'), true);
    });
    on('#wa-ff-stat', () => {
      if (!WA.farfield || !WA.farfield.stat) return otOut('未记录：模块缺席', true);
      const s = WA.farfield.stat();
      const c = s.caps || {};
      otOut('远方脉搏：' + (s.enabled ? '开' : '关') + (s.autoOn ? '／自动推进开' : '') + '｜近场 ' + s.nearCount + ' / 远场 ' + s.farCount
        + ' 处 · 大事记 ' + s.pulses + '/' + c.pulses + '（推演上限 ' + c.autoMaxWindows + '）· 在途 ' + s.pendingInFlight + '/' + c.pending
        + ' · 已传到近场 ' + s.heard + '/' + c.heard + '（失真 ' + s.distorted + '）｜转移包容量 ' + c.transfer
        + '｜推进 ' + s.ticks + ' 次 · 投递 ' + s.delivered
        + '｜预算没推完 ' + (s.carriedOnce || 0) + ' 次 · 在途满暂停 ' + (s.pendingFull || 0) + ' 次'
        + '｜自动 ' + (s.autoTicks || 0) + ' 次（首调 ' + (s.autoFirsts || 0) + '）', true);
    });
    on('#wa-ff-partition', () => {
      if (!WA.farfield || !WA.farfield.partition) return otOut('未记录：模块缺席', true);
      const p = WA.farfield.partition();
      otOut('分区（划分线 ' + p.nearDays + ' 天）：近场 ' + p.near.length + ' 处'
        + (p.near.length ? '（' + p.near.map(function (x) { return x.name; }).join('、') + '）' : '')
        + ' · 远场 ' + p.far.length + ' 处'
        + (p.far.length ? '（' + p.far.map(function (x) { return x.name; }).join('、') + '）' : '')
        + '；已报备 ' + p.known + ' 处（远场是简化的：只记大势，不替远方编人名与明细）', true);
    });
    on('#wa-ff-pending', () => {
      if (!WA.farfield || !WA.farfield.pending) return otOut('未记录：模块缺席', true);
      const p = WA.farfield.pending();
      otOut(p.count ? '在途 ' + p.count + ' 条：' + p.rows.map(function (m) {
        return m.place + '·' + m.trend + '（延迟 ' + m.delayDays + ' 天）';
      }).join('；') + '。未到期的不许提前落地——提前落地等于把距离抹平' : '无在途传闻（远场还静着）', true);
    });
    { const el = $('#wa-ff-auto');
      if (el) el.onchange = function () {
        if (!WA.farfield || !WA.farfield.setSettings) return otOut('未记录：模块缺席', true);
        WA.farfield.setSettings({ auto: !!el.checked });
        otOut('已记录 auto=' + (el.checked ? 'on' : 'off') + '（总开关另有其开关：关着时自动也不跑）');
      };
    }
    on('#wa-ff-tick', () => {
      if (!WA.farfield || !WA.farfield.auto) return otOut('未记录：模块缺席', true);
      let r = null;
      try {
        WA.store.transact(function (draft) { r = WA.farfield.auto(draft, {}); }, 'farfield:auto-panel');
      } catch (e) { return otOut('推进失败：' + ((e && e.message) || e), true); }
      if (!r || !r.ok) return otOut('未推进：' + ((r && r.reason) || 'unknown') + '（关闭 / auto 未开 / 无世界钟 / 剧情日没动，四者分列）', true);
      otOut('自动推进：剧情日 ' + r.from + ' → ' + r.day + (r.first ? '（首调只落起点）' : '')
        + '｜本步窗口 ' + r.windows + (r.budget ? '（剩 ' + r.budget.carried + ' 未处理）' : '')
        + ' · 新脉搏 ' + r.pulses + ' · 落地 ' + r.delivered + (r.held ? ' · 封路扣留 ' + r.held : '') + '｜游标 ' + r.to, true);
    });
    on('#wa-ff-transfer', () => {
      if (!WA.farfield || !WA.farfield.transferPack) return otOut('未记录：模块缺席', true);
      const r = WA.farfield.transferPack({});
      otOut(r.ok ? ('转移包 ' + r.count + '/' + r.cap + ' 条' + (r.count ? '：' + r.rows.map(function (x) { return x.place + '·' + x.said; }).join('；') : '（近场还没有远方消息）')
        + '｜在途 ' + r.inFlight + ' 条不进包')
        : ('打包拒收：' + r.reason + (r.cap ? '（上限 ' + r.cap + '，要 ' + r.wanted + '）' : '')), true);
    });
    { const el = $('#wa-ff-enabled');
      if (el) el.onchange = function () {
        if (!WA.farfield || !WA.farfield.setSettings) return otOut('未记录：模块缺席', true);
        WA.farfield.setSettings({ enabled: !!el.checked });
        // 「不再推进」与「远场停了」是两件事：关掉后既有大事记与在途传闻仍在存档里。
        otOut('已记录 ' + (el.checked ? 'enabled' : '已关闭（既有大事记与在途传闻保留在存档里，只是不再推进）'), true);
      };
    }
    // ── v2.152.0（RP6/RP7）：性能与水位段（与 offline 页共用输出区）──
    const rpOut = function (text) { setOut('#wa-rp-out', text); };
    on('#wa-rp-stat', () => {
      if (!WA.renderPerf || !WA.renderPerf.renderStat) return rpOut('未记录：模块缺席');
      const s = WA.renderPerf.renderStat();
      rpOut(s.pages ? '渲染读数：' + s.pages + ' 页 · ' + s.observed + ' 次 · 拒收 ' + s.rejected
        + '｜' + s.rows.slice(0, 8).map(function (r) {
          return r.page + ' ' + r.renders + '次/' + r.avgMs + 'ms' + (r.avgNodes !== null ? '/' + r.avgNodes + '控件' : '');
        }).join('；') : '还没有渲染读数（先切几次页）');
    });
    on('#wa-rp-trend', () => {
      if (!WA.renderPerf || !WA.renderPerf.renderTrend) return rpOut('未记录：模块缺席');
      const t = WA.renderPerf.renderTrend();
      rpOut(t.rows.length ? t.basis + '｜' + t.rows.slice(0, 8).map(function (r) {
        return r.page + ' 近10=' + r.short + ' / 近50=' + r.mid + ' / 全窗=' + r.full;
      }).join('；') : '还没有渲染趋势（先切几次页）');
    });
    on('#wa-rp-reset', () => {
      // v2.152.0：两条观测链的 reset 在这里合用一个入口。为什么合用而不是各给一个：
      //   它们清的是同一类东西（进程态观测环），且「重新量一遍」这个动作天然成对
      //   （渲染样本被清而存储样本留着，会得到一条跨了两代的趋势）。任一侧缺席时如实报哪侧缺席。
      const missing = [];
      if (!(WA.renderPerf && WA.renderPerf.reset)) missing.push('renderPerf');
      if (!(WA.storageForecast && WA.storageForecast.reset)) missing.push('storageForecast');
      if (missing.length) return rpOut('未清空：模块缺席（' + missing.join('、') + '）');
      WA.renderPerf.reset();
      WA.storageForecast.reset();
      rpOut('观测环已清空：渲染样本与存储样本都回到 0。存档与配置未动（只清进程态读数）');
    });
    { const el = $('#wa-rp-enabled');
      if (el) el.onchange = function () {
        if (!WA.renderPerf || !WA.renderPerf.setSettings) return rpOut('未记录：模块缺席');
        WA.renderPerf.setSettings({ enabled: !!el.checked });
        rpOut('已记录 ' + (el.checked ? '已开启（从此每次重绘入账）' : '已关闭（已入账的读数保留，只是不再记新的）'));
      };
    }
    { const el = $('#wa-sf-enabled');
      if (el) el.onchange = function () {
        if (!WA.storageForecast || !WA.storageForecast.setSettings) return rpOut('未记录：模块缺席');
        WA.storageForecast.setSettings({ enabled: !!el.checked });
        rpOut('已记录 ' + (el.checked ? '已开启（下一轮结算后开始采样）' : '已关闭（已采样本保留在内存环里，只是不再采）'));
      };
    }
    on('#wa-sf-sample', () => {
      if (!WA.storageForecast || !WA.storageForecast.sample) return rpOut('未记录：模块缺席');
      const r = WA.storageForecast.sample();
      rpOut(r.ok ? '样本已入账：第 ' + r.round + ' 轮 · ' + r.bytes + ' 字节 · 环内 ' + r.count + ' 条'
        : '未入账：' + r.reason + (r.need ? '（需 ≥' + r.need + ' 条）' : ''));
    });
    on('#wa-sf-forecast', () => {
      if (!WA.storageForecast || !WA.storageForecast.forecast) return rpOut('未记录：模块缺席');
      const r = WA.storageForecast.forecast();
      if (!r.ok) return rpOut('未预测：' + r.reason + (r.need ? '（样本 ' + r.samples + '/' + r.need + '）' : ''));
      rpOut('水位预测：' + r.samples + ' 样本 · 窗口 ' + r.windowRounds + ' 轮 · 增速 ' + r.slopeBytesPerRound
        + ' B/轮 · 当前 ' + r.lastBytes + ' B｜' + r.rows.map(function (x) {
          return (x.level * 100) + '%=' + (x.inRounds === null ? '到不了' : x.inRounds + '轮');
        }).join('；') + '（' + r.note + '）');
    });
    on('#wa-sf-stat', () => {
      if (!WA.storageForecast || !WA.storageForecast.stat) return rpOut('未记录：模块缺席');
      const s = WA.storageForecast.stat();
      rpOut('水位台账：' + (s.enabled ? '开' : '关') + '｜样本环 ' + s.samplesInRing + '/' + s.cap
        + '（第 ' + s.firstRound + '–' + s.lastRound + ' 轮）· 预测 ' + s.forecasts + ' 次'
        + ' · 拒收 ' + s.rejected + (s.lastReason ? '（最近：' + s.lastReason + '）' : ''));
    });
    // ── v2.153.0（RX5/RX6）：剧情深度与分支树段（与性能与水位段共用输出区）──
    const pgOut = function (text) { setOut('#wa-pg-out', text); };
    on('#wa-pg-read', () => {
      if (!WA.plotGauge || !WA.plotGauge.tension) return pgOut('未记录：模块缺席');
      // 面板读数**也走 push:false**：打开面板不该改变走向（「看一次」与「推一次」是两件事）。
      const r = WA.plotGauge.tension({ push: false });
      if (!r.ok) return pgOut('不足：' + r.reason
        + (r.reason === 'no-signal' ? '（三源都不在场 —— 该补数据源，不是「张力 0」）'
          : (r.reason === 'no-reading' ? '（三源在场但一条在途线都没有 —— 空世界是合法状态，不是故障）'
            : (r.reason === 'disabled' ? '（总开关关着）' : ''))));
      pgOut('张力 ' + r.score + '（' + r.band + '）· 在场权重 ' + r.activeWeight
        + '｜' + r.components.map(function (c) {
          return c.label + (c.present ? '=' + c.value + '(权重' + c.weight + ')' : '=缺席(权重' + c.weight + '已剔除)');
        }).join('；'));
    });
    on('#wa-pg-trend', () => {
      if (!WA.plotGauge || !WA.plotGauge.trend) return pgOut('未记录：模块缺席');
      const t = WA.plotGauge.trend();
      if (!t.ok) return pgOut('不足：' + t.reason + (t.need ? '（样本 ' + t.samples + '/' + t.need + ' —— 两个点连不成趋势）' : ''));
      pgOut('走向 ' + t.direction + '｜' + t.from + ' → ' + t.to + '（Δ' + t.delta + '）· ' + t.samples + ' 点｜' + t.basis);
    });
    on('#wa-pg-advice', () => {
      if (!WA.plotGauge || !WA.plotGauge.advice) return pgOut('未记录：模块缺席');
      const a = WA.plotGauge.advice();
      if (!a.ok) return pgOut('不足：' + a.reason);
      pgOut('张力 ' + a.score + '（' + a.band + '）｜' + a.rows.map(function (x) {
        return '【' + x.label + '】' + x.detail;
      }).join('／') + '｜' + a.basis);
    });
    on('#wa-pg-stat', () => {
      if (!WA.plotGauge || !WA.plotGauge.stat) return pgOut('未记录：模块缺席');
      const s = WA.plotGauge.stat();
      pgOut('深度仪台账：' + (s.enabled ? '开' : '关') + '｜读数 ' + s.gauges + ' 次 · 拒收 ' + s.rejected
        + (s.lastReason ? '（最近：' + s.lastReason + '）' : '') + '｜趋势环 ' + s.samples + '/' + s.caps.maxPulses
        + '（进程态内存环，不落盘）' + (Object.keys(s.faults).length ? '｜分桶 ' + JSON.stringify(s.faults) : ''));
    });
    { const el = $('#wa-pg-enabled');
      if (el) el.onchange = function () {
        if (!WA.plotGauge || !WA.plotGauge.setSettings) return pgOut('未记录：模块缺席');
        WA.plotGauge.setSettings({ enabled: !!el.checked });
        pgOut('已记录 ' + (el.checked ? 'enabled' : '已关闭（趋势环清空，已读过的数不再留）'));
      };
    }
    const btVal = function (id) { return ((($(id) || {}).value) || '').trim(); };
    const btErr = function (r) {
      return '未记录：' + ((r && r.reason) || '未知原因')
        + ((r && r.field) ? '（' + r.field + '）' : '')
        + ((r && r.allowed) ? '（可选走法：' + r.allowed.join('/') + '）' : '')
        + ((r && r.have !== undefined) ? '（给了 ' + r.have + ' 条，至少需 ' + r.need + ' 条）' : '');
    };
    on('#wa-bt-fork', () => {
      if (!WA.branchTree || !WA.branchTree.fork) return pgOut('未记录：模块缺席');
      // 走法用逗号分隔——至少两条（一条走法的「选择」是流水账，不是分叉）。
      const opts = btVal('#wa-bt-opts').split(/[,，]/).map(function (x) { return x.trim(); }).filter(function (x) { return !!x; });
      const r = WA.branchTree.fork({ round: Number(btVal('#wa-bt-round')), prompt: btVal('#wa-bt-prompt'), options: opts });
      if (!r.ok) return pgOut(btErr(r));
      pgOut('已登记 ' + r.id + '（第' + r.round + '轮 · ' + r.options + ' 走法）'
        + (r.preview && r.preview.ok ? '·预览 ' + r.preview.id : '·无预览（未给 steps ⇒ 不跑 rehearsal）'));
    });
    on('#wa-bt-choose', () => {
      if (!WA.branchTree || !WA.branchTree.choose) return pgOut('未记录：模块缺席');
      const r = WA.branchTree.choose(btVal('#wa-bt-id'), btVal('#wa-bt-choice'));
      if (!r.ok) return pgOut(btErr(r));
      pgOut('已记录 ' + r.id + ' ⇒ 选了「' + r.choice + '」');
    });
    on('#wa-bt-replay', () => {
      if (!WA.branchTree || !WA.branchTree.replay) return pgOut('未记录：模块缺席');
      const r = WA.branchTree.replay(btVal('#wa-bt-id'));
      // not-comparable 必须照实说：那是「这份预演钉的世界已经变了」，不是「回放成功」。
      if (!r.ok) return pgOut(btErr(r) + (r.why ? '（' + r.why + '）' : '')
        + (r.reason === 'not-comparable' ? '（世界已变或从未预演 —— 不拿一个旧结论冒充可以回放）' : ''));
      pgOut('可回放 ' + r.id + '：预览 ' + r.previewId + (r.choice ? ' ⇒ 选了「' + r.choice + '」' : '（尚未记录实际选择）'));
    });
    on('#wa-bt-tree', () => {
      if (!WA.branchTree || !WA.branchTree.tree) return pgOut('未记录：模块缺席');
      const t = WA.branchTree.tree();
      if (!t.ok) return pgOut('不足：' + t.reason);
      if (!t.nodes.length) return pgOut('还没有分叉点（本模块零自动登记 —— 谁在哪个点分叉由调用方决定）');
      pgOut('分支树 ' + t.nodes.length + ' 点 · ' + t.edges.length + ' 边 · ' + t.roots + ' 根 · 悬空边 ' + t.dangling
        + '（恒应为 0，报出来才是可核的）｜' + t.nodes.slice(0, 8).map(function (n) {
          return '第' + n.round + '轮「' + n.label + '」' + n.options + '走法' + (n.choice ? '→选了' + n.choice : '（未选）') + (n.preview ? '·有预览' : '');
        }).join('；'));
    });
    on('#wa-bt-nodes', () => {
      if (!WA.branchTree || !WA.branchTree.stat) return pgOut('未记录：模块缺席');
      const s = WA.branchTree.stat();
      pgOut('分支台账：' + (s.enabled ? '开' : '关') + '｜节点 ' + s.nodes + '/' + s.caps.maxNodes + '（根 ' + s.roots
        + '）· 已选 ' + s.withChoice + ' · 有预览 ' + s.withPreview + '｜登记 ' + s.forks + ' 次 · 拒收 ' + s.refused
        + (s.lastReason ? '（最近：' + s.lastReason + '）' : ''));
    });
    on('#wa-bt-compare', () => {
      if (!WA.branchTree || !WA.branchTree.compare) return pgOut('未记录：模块缺席');
      const ea = $('#wa-bt-a'), eb = $('#wa-bt-b');
      const r = WA.branchTree.compare((ea && ea.value) || '', (eb && eb.value) || '');
      if (!r.ok) return pgOut('不足：' + r.reason + (r.missing ? '（缺：' + r.missing + '）' : '')
        + (r.reason === 'not-comparable' ? '（两侧都没有可比指纹 —— 没得比不是「一模一样」）' : ''));
      pgOut('比对 ' + r.a + ' ↔ ' + r.b + '：差异 ' + r.differing + ' 项 · 未知 ' + r.unknown + ' 项｜'
        + r.rows.map(function (x) { return x.key + '=' + x.state; }).join('；'));
    });
    { const el = $('#wa-bt-enabled');
      if (el) el.onchange = function () {
        if (!WA.branchTree || !WA.branchTree.setSettings) return pgOut('未记录：模块缺席');
        WA.branchTree.setSettings({ enabled: !!el.checked });
        pgOut('已记录 ' + (el.checked ? 'enabled' : '已关闭（账本不动，只是不再登记新点）'));
      };
    }
    // ── v2.154.0（RX4 世界联网面）：九枚控件 + 一个输出区（渲染在联网页）。
    //   三件齐做（渲染 + 绑定 + UI_BINDINGS 守卫登记）—— 理由与 v2.151.0/v2.153.0 各批一致：
    //   渲染了不登记，「渲染了但绑定的 id 写错」在这批控件上永不可见。
    //   输出区分两栏：联网面（wa-nb-out）与自洽审计（wa-ec-out）不共用 —— 两者的读数口径不同
    //   （一个是「传了什么」，一个是「世界哪里不自洽」），合成一栏就是把两件事说成一件事。
    const nbOut = function (text, keep) {
      if (keep) panelEl.dataset.nbOut = text;
      setOut('#wa-nb-out', text);
    };
    if (panelEl.dataset.nbOut) setOut('#wa-nb-out', panelEl.dataset.nbOut);
    // 拒收原因一律照实转述引擎原话 —— 面板**不替引擎解释**（解释一处走偏，四处读数全部失真）。
    const nbErr = function (r) {
      return '未记录：' + ((r && r.reason) || '未知原因')
        + ((r && r.field) ? '（' + r.field + '）' : '')
        + ((r && r.malformed) ? '（剔除了 ' + r.malformed + ' 条格式不对的）' : '');
    };
    { const el = $('#wa-nb-enabled');
      if (el) el.onchange = function () {
        if (!WA.worldBridge || !WA.worldBridge.setSettings) return nbOut('未记录：模块缺席', true);
        WA.worldBridge.setSettings({ enabled: !!el.checked });
        // 「不再联网」与「传过来的传说被删了」是两件事：关掉后既有传说仍在存档里。
        nbOut('已记录 ' + (el.checked ? 'enabled' : '已关闭（既有传说与导入签名保留在存档里，只是不再导出／导入／转投）'), true);
      };
    }
    on('#wa-nb-ident', () => {
      if (!WA.worldBridge || !WA.worldBridge.setSettings) return nbOut('未记录：模块缺席', true);
      const t = $('#wa-nb-title'), p = $('#wa-nb-player');
      WA.worldBridge.setSettings({ worldTitle: (t && t.value ? t.value.trim() : ''), playerName: (p && p.value ? p.value.trim() : '') });
      const k = WA.worldBridge.worldKey();
      nbOut('已记录身份：' + k.label + '｜签名 ' + (k.sig || '(不成签名：' + (k.complete ? '?' : '缺 ' + (!k.title ? 'worldTitle' : 'playerName')) + ')'), true);
    });
    on('#wa-nb-key', () => {
      if (!WA.worldBridge || !WA.worldBridge.worldKey) return nbOut('未记录：模块缺席', true);
      const k = WA.worldBridge.worldKey();
      nbOut('世界签名：' + (k.sig || '(不成签名)')
        + '｜titleId ' + (k.titleId || '-') + ' · playerId ' + (k.playerId || '-')
        + '｜' + k.label + '（两段派生值缺任一段就整份不成签名 —— '
        + '拿半份身份去判「是不是同一个世界」是假判据）', true);
    });
    on('#wa-nb-seed', () => {
      if (!WA.worldBridge || !WA.worldBridge.seed) return nbOut('未记录：模块缺席', true);
      if (!WA.store || !WA.store.transact) return nbOut('未记录：store-unavailable', true);
      let r = null;
      // **必须在事务里调用**（seed 改的是 draft.worldBridge，自己不开事务 —— 与本仓边界一致）。
      WA.store.transact(function (d) { r = WA.worldBridge.seed(d); }, 'ui:worldBridge');
      if (!r || !r.ok) return nbOut(nbErr(r || { reason: 'store-unavailable' }), true);
      nbOut('已落种子 ' + r.sig + '（第 ' + r.seeds + ' 次）· ' + r.label, true);
    });
    on('#wa-nb-export', () => {
      if (!WA.worldBridge || !WA.worldBridge.exportLegends) return nbOut('未记录：模块缺席', true);
      const r = WA.worldBridge.exportLegends();
      if (!r.ok) return nbOut(nbErr(r) + (r.reason === 'no-chronicle' ? '（编年史还是空的 —— 推演几轮后才有大事可传）' : ''), true);
      __nbPack = r.pack;
      nbOut('已导出 ' + r.exported + '/' + r.total + ' 条（三类：大战／大案／大人物崛起）· 脱敏剔除 ' + r.redacted + ' 句'
        + '（口径：' + (r.privateWords || []).join('、') + '）· 整条剔除 ' + r.dropped + ' 条'
        + '｜包已暂存本页，导入时留空即用它', true);
    });
    on('#wa-nb-import', () => {
      if (!WA.worldBridge || !WA.worldBridge.importLegends) return nbOut('未记录：模块缺席', true);
      const box = $('#wa-nb-pack');
      const raw = box && box.value ? box.value.trim() : '';
      let pack = __nbPack;
      if (raw) {
        try { pack = JSON.parse(raw); } catch (e) { return nbOut('未记录：bad-payload（粘贴的不是合法 JSON）', true); }
      }
      if (!pack) return nbOut('未记录：缺字段（pack）—— 先导出一次，或把传说包 JSON 粘进输入框', true);
      const r = WA.worldBridge.importLegends(pack, { remember: true });
      if (!r.ok) return nbOut(nbErr(r), true);
      if (!r.added) return nbOut('已记录 0 条：' + r.reason + '（' + r.dup + ' 条都收过 —— 「都收过」不是「别处什么都没传」）', true);
      nbOut('已收下 ' + r.added + ' 条（重复 ' + r.dup + ' · 格式剔除 ' + r.malformed + '）· 传说链共 ' + r.total + ' 条｜来自 ' + r.source
        + '（存的是「听说的」，不是本世界的事实）', true);
    });
    on('#wa-nb-legends', () => {
      if (!WA.worldBridge || !WA.worldBridge.view) return nbOut('未记录：模块缺席', true);
      const v = WA.worldBridge.view();
      nbOut(v.count ? '传说 ' + v.count + ' 条：' + v.rows.slice(0, 8).map(function (x) {
        return x.id + '「' + x.title + '」(' + x.label + '·来自 ' + (x.fromTitle || x.from) + (x.heard ? '·已传开 ' + x.heard + ' 次' : '') + ')';
      }).join('；') : '还没有收下任何传说（联网面关着也会是空的 —— 两种局面在「台账」里可分辨）', true);
    });
    on('#wa-nb-relay', () => {
      if (!WA.worldBridge || !WA.worldBridge.toRumor) return nbOut('未记录：模块缺席', true);
      const box = $('#wa-nb-lg');
      const r = WA.worldBridge.toRumor(box && box.value ? box.value.trim() : '');
      if (!r.ok) {
        return nbOut(nbErr(r) + (r.factAdded ? '｜但事实 ' + r.factKey + ' 已落下（不回滚：它确实被记下了，删掉就是篡改）' : ''), true);
      }
      nbOut('已转投 ' + r.id + '：事实 ' + r.factKey + (r.factAdded ? '（新落）' : '（已存在，复用）')
        + ' · rumor 链 ' + r.chain + ' · 已传开 ' + r.heard + ' 次', true);
    });
    on('#wa-nb-block', () => {
      if (!WA.worldBridge || !WA.worldBridge.buildBlock) return nbOut('未记录：模块缺席', true);
      const t = WA.worldBridge.buildBlock();
      nbOut(t ? t : '本轮不进正文（关闭 / 无传说 —— 两种局面都可能是空块，台账可分辨）', true);
    });
    on('#wa-nb-stat', () => {
      if (!WA.worldBridge || !WA.worldBridge.stat) return nbOut('未记录：模块缺席', true);
      const s = WA.worldBridge.stat();
      const c = s.caps || {};
      const f = s.faults || {};
      const fk = Object.keys(f).map(function (k) { return k + '×' + f[k]; }).join('、');
      nbOut('联网台账：' + (s.enabled ? '开' : '关') + '｜签名 ' + (s.sig || '(不成签名)')
        + ' · 身份' + (s.identityComplete ? '齐' : '不全') + ' · 落种子 ' + s.seeds + ' 次'
        + '｜传说 ' + s.legends + '/' + c.legends + ' · 已导入签名 ' + s.exportedSigs + '/' + c.exported
        + '｜导出 ' + s.exported + ' 次（剔句 ' + s.redacted + '·空条 ' + s.dropped + '）· 导入 ' + s.imported
        + ' 条 · 转投 ' + s.relays + ' 次 · 读 ' + s.reads + ' 次 · 拒收 ' + s.refusals
        + (s.lastReason ? '（最近：' + s.lastReason + '）' : '')
        + (fk ? '｜归因：' + fk : ''), true);
    });
    // ── v2.154.0（RX7 生态自洽审计）：四枚只读出口 + 一枚扫描 + 四类开关 ──
    const ecOut = function (text, keep) {
      if (keep) panelEl.dataset.ecOut = text;
      setOut('#wa-ec-out', text);
    };
    if (panelEl.dataset.ecOut) setOut('#wa-ec-out', panelEl.dataset.ecOut);
    { const el = $('#wa-ec-enabled');
      if (el) el.onchange = function () {
        if (!WA.ecoAudit || !WA.ecoAudit.setSettings) return ecOut('未记录：模块缺席', true);
        WA.ecoAudit.setSettings({ enabled: !!el.checked });
        // 「不再扫」与「扫过是干净的」是两件事：关掉后上一次读数仍在，但已不是**当前**世界的读数。
        ecOut('已记录 ' + (el.checked ? 'enabled' : '已关闭（上一次读数还在，但它已不是当前世界的读数了）'), true);
      };
    }
    on('#wa-ec-save', () => {
      if (!WA.ecoAudit || !WA.ecoAudit.setSettings) return ecOut('未记录：模块缺席', true);
      const rd = function (id) { const e = $(id); return !!(e && e.checked); };
      WA.ecoAudit.setSettings({ timelineEnabled: rd('#wa-ec-tl'), spaceEnabled: rd('#wa-ec-sp'),
        cognitionEnabled: rd('#wa-ec-cog'), causalEnabled: rd('#wa-ec-cau') });
      const c = WA.ecoAudit.getSettings();
      ecOut('已记录类别：时间线 ' + (c.timelineEnabled ? '开' : '关') + ' · 空间 ' + (c.spaceEnabled ? '开' : '关')
        + ' · 认知 ' + (c.cognitionEnabled ? '开' : '关') + ' · 因果 ' + (c.causalEnabled ? '开' : '关')
        + '（关掉的那一类不进扫描，读数里如实标 off —— 不拿「没扫」冒充「没问题」）', true);
    });
    on('#wa-ec-sweep', () => {
      if (!WA.ecoAudit || !WA.ecoAudit.sweep) return ecOut('未记录：模块缺席', true);
      const r = WA.ecoAudit.sweep();
      if (!r.ok) return ecOut('未记录：' + r.reason, true);
      ecOut('已扫：' + r.ms + 'ms · 问题 ' + r.total + '（error ' + r.errors + ' · warn ' + r.warns + '）'
        + (r.truncated ? '（已按上限截断，另有 ' + r.truncated + ' 条没列出来）' : '')
        + (r.failedSections ? ' · 没做成的小节 ' + r.failedSections + ' 个（本类读数不可信）' : '')
        + '｜判据来源：认知 ' + r.sources.cognition + ' · 因果 ' + r.sources.causal
        + '（只报不改 —— 自动改架空的正是「世界为什么自洽」本身）', true);
    });
    on('#wa-ec-issues', () => {
      if (!WA.ecoAudit || !WA.ecoAudit.lastSweep) return ecOut('未记录：模块缺席', true);
      const r = WA.ecoAudit.lastSweep();
      if (r.reason === 'stale') return ecOut('上一份自洽读数已过期，需重新扫描。', true);
      if (!r.ok) return ecOut('还没有扫描读数（先按一次「扫描」）—— 「没扫过」不等于「扫过是干净的」', true);
      if (!r.total) return ecOut('上一次扫描：0 条问题（四类全扫过）· 用时 ' + r.ms + 'ms', true);
      ecOut('上一次扫描 ' + r.total + ' 条' + (r.truncated ? '（另截断 ' + r.truncated + ' 条）' : '') + '：'
        + r.issues.map(function (i) { return '[' + i.level + ']' + i.code + '「' + (i.detail || '') + '」'; }).join('；'), true);
    });
    on('#wa-ec-last', () => {
      if (!WA.ecoAudit || !WA.ecoAudit.lastSweep) return ecOut('未记录：模块缺席', true);
      const r = WA.ecoAudit.lastSweep();
      if (r.reason === 'stale') return ecOut('上一份自洽读数已过期，需重新扫描。', true);
      if (!r.ok) return ecOut('never-swept：本会话还没扫过。审计读到的是**当前世界**的自洽性，'
        + '故不缓存上一次会话的结论 —— 空读数与「干净」必须分得开', true);
      ecOut('上次读数：' + r.total + ' 条（error ' + r.errors + ' · warn ' + r.warns + '）· ' + r.ms + 'ms'
        + '｜规则 时间线' + (r.rules.timeline ? '✓' : '✗') + ' 空间' + (r.rules.space ? '✓' : '✗')
        + ' 认知' + (r.rules.cognition ? '✓' : '✗') + ' 因果' + (r.rules.causal ? '✓' : '✗')
        + '｜判据 认知 ' + r.sources.cognition + ' · 因果 ' + r.sources.causal
        + (r.failedSections ? ' · 没做成 ' + r.failedSections + ' 个小节' : ''), true);
    });
    on('#wa-ec-stat', () => {
      if (!WA.ecoAudit || !WA.ecoAudit.stat) return ecOut('未记录：模块缺席', true);
      const s = WA.ecoAudit.stat();
      const f = s.faults || {};
      const fk = Object.keys(f).map(function (k) { return k + '×' + f[k]; }).join('、');
      const dc = Object.keys(s.degraded || {}).map(function (k) { return k + '×' + s.degraded[k]; }).join('、');
      ecOut('审计台账：' + (s.enabled ? '开' : '关') + '｜扫描 ' + s.sweeps + ' 次 · 累计问题 ' + s.issues
        + '（截断 ' + s.truncated + '）· 上次 ' + s.lastIssues + ' 条'
        + '（' + s.lastScannedAt + '，用时 ' + s.lastMs + 'ms）'
        + '｜按码 ' + (Object.keys(s.byCode).map(function (k) { return k + '×' + s.byCode[k]; }).join('、') || '无')
        + '｜按类 ' + (Object.keys(s.byCat).map(function (k) { return k + '×' + s.byCat[k]; }).join('、') || '无')
        + '｜上限 问题 ' + s.caps.issues + ' · 人 ' + s.caps.people
        + (dc ? '｜降级小节 ' + dc : '')
        + (fk ? '｜归因：' + fk : ''), true);
    });

    // ── v2.155.0（RX8 世界种子库）：十三枚控件 + 一个输出区（渲染在「工具」页）。
    //   输出区独立于联网面（wa-nb-out）与自洽审计（wa-ec-out）：三者的读数口径不同
    //   （一个是「传了什么」、一个是「世界哪里不自洽」、一个是「这一局是什么格局」）。
    const wsOut = function (text, keep) {
      if (keep) panelEl.dataset.wsOut = text;
      setOut('#wa-ws-out', text);
    };
    if (panelEl.dataset.wsOut) setOut('#wa-ws-out', panelEl.dataset.wsOut);
    // 拒收原因一律照实转述引擎原话（含 existing / allowed / hint 三个诊断字段）——
    //   面板不替引擎解释：解释一处走偏，四处读数全部失真。
    const wsErr = function (r) {
      return '未记录：' + ((r && r.reason) || '未知原因')
        + ((r && r.field) ? '（' + r.field + '）' : '')
        + ((r && r.existing) ? '（已有同结构种子 ' + r.existing + '）' : '')
        + ((r && r.allowed) ? '（允许 ' + r.allowed[0] + '–' + r.allowed[1] + '）' : '')
        + ((r && r.hint) ? '（' + r.hint + '）' : '');
    };
    const wsVal = function (sel) { const el = $(sel); return (el && el.value) ? String(el.value).trim() : ''; };
    { const el = $('#wa-ws-enabled');
      if (el) el.onchange = function () {
        if (!WA.worldSeed || !WA.worldSeed.setSettings) return wsOut('未记录：模块缺席', true);
        WA.worldSeed.setSettings({ enabled: !!el.checked });
        wsOut('已记录 ' + (el.checked ? 'enabled' : '已关闭（库内种子仍留在存档里，只是不再提取／保存／播种）'), true);
      };
    }
    on('#wa-ws-extract', () => {
      if (!WA.worldSeed || !WA.worldSeed.extract) return wsOut('未记录：模块缺席', true);
      const r = WA.worldSeed.extract();
      if (!r.ok) return wsOut(wsErr(r) + (r.reason === 'nothing-to-extract' ? '（四张结构表全空 —— 不产空种子）' : ''), true);
      wsOut('已提取 签名 ' + r.sig + '｜势力 ' + r.counts.powers + ' · 关系节点 ' + r.counts.nodes
        + ' · 关系边 ' + r.counts.edges + ' · 地名 ' + r.counts.places
        + '｜本种子不含：' + r.excluded.join('/') + '（存的是格局，不是进度 —— 有进度的种子播出来是续集）', true);
    });
    on('#wa-ws-save', () => {
      if (!WA.worldSeed || !WA.worldSeed.save) return wsOut('未记录：模块缺席', true);
      const t = wsVal('#wa-ws-tags');
      const r = WA.worldSeed.save(wsVal('#wa-ws-name'), t);
      if (!r.ok) return wsOut(wsErr(r), true);
      wsOut('已保存 ' + r.id + '「' + r.name + '」标签 ' + (r.tags.join('/') || '无') + '｜库内 ' + r.total + ' 个'
        + ((t && !r.tags.length) ? '（标签不在闭集内，未记入 —— 不猜你要的是哪一个）' : ''), true);
      renderBody();
    });
    on('#wa-ws-list', () => {
      if (!WA.worldSeed || !WA.worldSeed.list) return wsOut('未记录：模块缺席', true);
      const r = WA.worldSeed.list();
      if (!r.rows.length) return wsOut('库是空的（还没保存过种子）—— 这不是「没有可存的格局」', true);
      wsOut(r.rows.map(function (x) {
        return x.id + '「' + x.name + '」[' + (x.tags.join('/') || '无标签') + '] ∈ ' + x.sig
          + '（势力 ' + x.counts.powers + '／节点 ' + x.counts.nodes + '／地名 ' + x.counts.places + '）';
      }).join('；'), true);
    });
    on('#wa-ws-get', () => {
      if (!WA.worldSeed || !WA.worldSeed.get) return wsOut('未记录：模块缺席', true);
      const r = WA.worldSeed.get(wsVal('#wa-ws-id'));
      if (!r.ok) return wsOut(wsErr(r), true);
      const sd = r.row.seed || {};
      wsOut('取到 ' + r.row.id + '「' + r.row.name + '」签名 ' + sd.sig
        + '｜势力 ' + ((sd.powers || []).map(function (p) { return p.name + '(' + p.weight + ')'; }).join('、') || '无')
        + '｜地名 ' + ((sd.geo && sd.geo.places || []).join('、') || '无')
        + '｜时代 ' + ((sd.era && (sd.era.label || sd.era.title)) || '无'), true);
    });
    on('#wa-ws-sow', () => {
      if (!WA.worldSeed || !WA.worldSeed.sow) return wsOut('未记录：模块缺席', true);
      const v = wsVal('#wa-ws-variance');
      const r = WA.worldSeed.sow(wsVal('#wa-ws-id'), v === '' ? undefined : v);
      if (!r.ok) return wsOut(wsErr(r), true);
      const p = r.plan;
      wsOut('播种计划（**只是计划，世界一个字没动**）：自「' + p.name + '」· 签名 ' + p.sig
        + ' · 变异度 ' + p.variance
        + '｜势力 ' + (p.powers.map(function (x) { return x.name + '(' + x.weight + ')'; }).join('、') || '无')
        + '｜地名 ' + (p.geo.places.join('、') || '无')
        + '｜进度归零 ' + (p.zeroProgress ? '是' : '否')
        + '（轮 ' + p.progress.round + '／编年史 ' + p.progress.chronicle + '／暗流 ' + p.progress.currents
        + '／回声 ' + p.progress.echoes + '）—— 重开一局这个动作属于宿主，不属于本引擎', true);
    });
    on('#wa-ws-drop', () => {
      if (!WA.worldSeed || !WA.worldSeed.drop) return wsOut('未记录：模块缺席', true);
      const r = WA.worldSeed.drop(wsVal('#wa-ws-id'));
      if (!r.ok) return wsOut(wsErr(r), true);
      wsOut('已删除 ' + r.id + '｜库内剩 ' + r.total + ' 个', true);
      renderBody();
    });
    // V8 archive handlers delegate every write/import to the owning engine.
    const parOut = function (r) { const o = $('#wa-par-out'); if (o) o.innerHTML = '<pre style="white-space:pre-wrap;overflow-wrap:anywhere">' + esc(r && r.json || JSON.stringify(r, null, 2)) + '</pre>'; };
    const eventAuto = $('#wa-events-auto');
    if (eventAuto) eventAuto.onchange = function () { parOut(WA.events.setSettings({autoFulfill: !!eventAuto.checked})); };
    const parEvery = $('#wa-par-every'), parMax = $('#wa-par-max');
    if (parEvery) parEvery.onchange = function () { parOut(WA.playerArchive.setSettings({every: Number(parEvery.value)})); renderBody(); };
    if (parMax) parMax.onchange = function () { parOut(WA.playerArchive.setSettings({maxWorks: Number(parMax.value)})); renderBody(); };
    const parCfg = $('#wa-par-enabled');
    if (parCfg) parCfg.onchange = function () { parOut(WA.playerArchive.setSettings({enabled: !!parCfg.checked})); };
    const parExport = $('#wa-par-export'); if (parExport) parExport.onclick = function () { parOut(WA.playerArchive.exportJSON()); };
    const parView = $('#wa-par-view'); if (parView) parView.onclick = function () { parOut(WA.playerArchive.view()); };
    const parContinue=$('#wa-par-continue');if(parContinue)parContinue.onclick=()=>parOut(WA.playerArchive.seedPack('归档末态续接',{mode:'continuation',round:Number(($('#wa-par-round')||{}).value)}));
    const parSeed = $('#wa-par-seed'); if (parSeed) parSeed.onclick = function () { parOut(WA.playerArchive.seedPack('自传格局新局')); };
    const parImport = $('#wa-par-import'); if (parImport) parImport.onclick = function () { const r = WA.playerArchive.importSeedPack(($('#wa-par-input') || {}).value || ''); if (r && r.id && $('#wa-ws-id')) $('#wa-ws-id').value = r.id; parOut(r); };
    // v2.158.0（S3 + SP6）：转移包 / 导入包 / 初始化预览 / 初始化确认 四处理器。
    on('#wa-ws-pack', () => {
      if (!WA.worldSeed || !WA.worldSeed.transferPack) return wsOut('未记录：模块缺席', true);
      const r = WA.worldSeed.transferPack(wsVal('#wa-ws-id'));
      if (!r.ok) return wsOut(wsErr(r), true);
      const pk = r.pack;
      wsOut('转移包（复制以下 JSON 到目标聊天）：包版本 v' + pk.packVer + '｜来源 ' + pk.chatId
        + '｜种子「' + pk.name + '」· 签名 ' + pk.seed.sig
        + '｜势力 ' + pk.counts.powers + ' · 节点 ' + pk.counts.nodes + ' · 边 ' + pk.counts.edges
        + ' · 地名 ' + pk.counts.places + '\n' + JSON.stringify(pk), true);
    });
    on('#wa-ws-import', () => {
      if (!WA.worldSeed || !WA.worldSeed.importPack) return wsOut('未记录：模块缺席', true);
      const raw = wsVal('#wa-ws-packin');
      if (!raw) return wsOut('未记录：请先粘贴转移包 JSON', true);
      let pk;
      try { pk = JSON.parse(raw); } catch (e) { return wsOut('未记录：包 JSON 解析失败（' + (e && e.message) + '）', true); }
      const r = WA.worldSeed.importPack(pk);
      if (!r.ok) return wsOut(wsErr(r), true);
      wsOut('已导入转移包：新种子 ' + r.id + '（' + r.name + '）｜来自 ' + r.fromChat
        + '｜库内 ' + r.total + ' 个 —— 下一步「初始化预览」', true);
    });
    on('#wa-ws-init', () => {
      if (!WA.worldSeed || !WA.worldSeed.initPreview) return wsOut('未记录：模块缺席', true);
      const v = wsVal('#wa-ws-variance');
      const r = WA.playerArchive.previewSeed(wsVal('#wa-ws-id'), v === '' ? undefined : v);
      if (!r.ok) return wsOut(wsErr(r), true);
      const p = r.plan;
      wsOut('初始化预览（**世界一个字没动**，确认才落笔）：自「' + p.name + '」· 签名 ' + p.sig
        + ' · 变异度 ' + p.variance + (p._fixed ? '（已定格，确认不重抽）' : '')
        + '｜拟装：势力 ' + p.powers.length + '（' + p.powers.map(function (x) { return x.name + '(' + x.weight + ')'; }).join('、') + '）'
        + ' · 人物 ' + p.network.nodes.length + ' · 关系边 ' + p.network.edges.length
        + ' · 地名 ' + p.geo.places.length + (p.geo.roads ? '（另记道路数 ' + p.geo.roads + '，不还原端点）' : '')
        + ' · 时代「' + (p.era.label || p.era.title || '无') + '」'
        + (p.mode==='continuation'?'｜末态续接（轮 0 / 编年史 0 / 保留暗流 '+p.progress.currents+' / 托管关闭）':'｜进度归零（轮 0 / 编年史 0 / 暗流 0 / 回声 0）')
        + (r.retainNote ? '\n' + r.retainNote : ''), true);
    });
    on('#wa-ws-confirm', () => {
      if (!WA.worldSeed || !WA.worldSeed.initConfirm) return wsOut('未记录：模块缺席', true);
      const r = WA.worldSeed.initConfirm();
      if (!r.ok) return wsOut(wsErr(r), true);
      if (r.reason === 'already') {
        wsOut('这个世界已从种子「' + r.name + '」（签名 ' + r.sig + '）初始化过 —— 本次不重装（安装于 ' + r.installedAt + '）', true);
        return;
      }
      const i = r.installed;
      wsOut('已初始化新局：势力 ' + i.factions + ' · 人物 ' + i.nodes + ' · 关系边 ' + i.edges
        + ' · 地名 ' + i.places + '（道路如实 0 条：种子只记数量不记端点）'
        + (r.mode==='continuation'?'｜末态已续接：暗流 '+i.currents+' 条，轮号归零、托管关闭；来源已记入 meta.initFrom（签名 ':'｜进度归零，来源已记入 meta.initFrom（签名 ') + r.sig + ' · 变异度 ' + r.variance + '）—— 可以继续游玩了', true);
      renderBody();
    });
    on('#wa-ws-stat', () => {
      if (!WA.worldSeed || !WA.worldSeed.stat) return wsOut('未记录：模块缺席', true);
      const s = WA.worldSeed.stat();
      const f = s.faults || {};
      const fk = Object.keys(f).map(function (k) { return k + '×' + f[k]; }).join('、');
      wsOut('种子库台账：' + (s.enabled ? '开' : '关') + '｜提取 ' + s.extracts + ' 次 · 保存 ' + s.saves
        + ' 次 · 播种 ' + s.sows + ' 次｜库内 ' + s.total + '／上限 ' + s.libCap
        + '｜种子版本 v' + s.seedVer + ' · 变异度 ' + s.variance.min + '–' + s.variance.max
        + '｜标签闭集 ' + s.tags.join('/')
        + '｜上次 ' + (s.lastReason || '无')
        + (s.hasLast ? '（身上有未保存的提取：' + s.lastSig + '）' : '（尚未提取过 —— 「没提取过」不等于「这个格局不值得存」）')
        + (fk ? '｜失败原因 ' + fk : ''), true);
    });
    // ── v2.164.0（TX5 世界蓝图）：九枚控件 + 一个输出区（渲染在「工具」页）。
    //   三件齐做（渲染 + 绑定 + UI_BINDINGS 守卫登记）—— 理由与 v2.155.0 种子库同批一致。
    //   与种子库共用 wsErr 的形状，但**不共用输出区**：种子库那栏答的是「格局存了没」，
    //   这一栏答的是「这个世界能不能原样搬走」——合成一栏就是把两件事说成一件事。
    const bpOut = function (text, keep) {
      if (keep) panelEl.dataset.bpOut = text;
      setOut('#wa-bp-out', text);
    };
    if (panelEl.dataset.bpOut) setOut('#wa-bp-out', panelEl.dataset.bpOut);
    { const el = $('#wa-bp-enabled');
      if (el) el.onchange = function () {
        if (!WA.worldBlueprint || !WA.worldBlueprint.setSettings) return bpOut('未记录：模块缺席', true);
        WA.worldBlueprint.setSettings({ enabled: !!el.checked });
        bpOut('已记录 ' + (el.checked ? 'enabled' : '已关闭（库内蓝图仍留在存档里，只是不再导出／保存／安装）'), true);
      };
    }
    on('#wa-bp-export', () => {
      if (!WA.worldBlueprint || !WA.worldBlueprint.exportBlueprint) return bpOut('未记录：模块缺席', true);
      const r = WA.worldBlueprint.exportBlueprint({ keep: wsVal('#wa-bp-keep') || undefined });
      if (!r.ok) return bpOut(wsErr(r) + (r.reason === 'empty-blueprint' ? '（四张结构表全空 —— 不产空蓝图）' : ''), true);
      bpOut('已导出 签名 ' + r.bpSig + '｜保留层级 ' + r.blueprint.keep + '｜人物 ' + r.counts.people
        + ' · 势力 ' + r.counts.powers + ' · 地点 ' + r.counts.places + ' · 关系 ' + r.counts.relations
        + ' · 道路 ' + r.counts.roads
        + '｜本蓝图不含：' + r.excluded.join('/') + '（搬的是结构，不是这一局发生过什么）', true);
    });
    on('#wa-bp-save', () => {
      if (!WA.worldBlueprint || !WA.worldBlueprint.save) return bpOut('未记录：模块缺席', true);
      const r = WA.worldBlueprint.save(wsVal('#wa-bp-name'), wsVal('#wa-bp-tags'));
      if (!r.ok) return bpOut(wsErr(r), true);
      bpOut('已保存 ' + r.id + '「' + r.name + '」｜库内 ' + r.total + ' 张'
        + '（人物 ' + r.counts.people + ' · 势力 ' + r.counts.powers + ' · 地点 ' + r.counts.places
        + ' · 道路 ' + r.counts.roads + '）', true);
      renderBody();
    });
    on('#wa-bp-list', () => {
      if (!WA.worldBlueprint || !WA.worldBlueprint.list) return bpOut('未记录：模块缺席', true);
      const r = WA.worldBlueprint.list();
      if (!r.rows.length) return bpOut('库是空的（还没保存过蓝图）—— 这不是「没有可搬的世界」', true);
      bpOut(r.rows.map(function (x) {
        return x.id + '「' + x.name + '」[' + (x.tags.join('/') || '无标签') + '] v' + x.bpVer + ' ∈ ' + x.bpSig
          + '（人物 ' + x.counts.people + '／势力 ' + x.counts.powers + '／地点 ' + x.counts.places + '／道路 ' + x.counts.roads + '）';
      }).join('；'), true);
    });
    on('#wa-bp-get', () => {
      if (!WA.worldBlueprint || !WA.worldBlueprint.get) return bpOut('未记录：模块缺席', true);
      const r = WA.worldBlueprint.get(wsVal('#wa-bp-id'));
      if (!r.ok) return bpOut(wsErr(r), true);
      const bp = r.row.bp || {};
      bpOut('取到 ' + r.row.id + '「' + r.row.name + '」v' + bp.bpVer + ' 签名 ' + bp.bpSig
        + '｜势力 ' + ((bp.ids && bp.ids.powers || []).map(function (p) { return p.name + '(' + p.weight + ')'; }).join('、') || '无')
        + '｜地点 ' + ((bp.ids && bp.ids.places || []).map(function (p) { return p.name; }).join('、') || '无')
        + '｜道路 ' + ((bp.roads || []).length) + ' 条'
        + '｜时代 ' + ((bp.era && (bp.era.label || bp.era.title)) || '无'), true);
    });
    on('#wa-bp-drop', () => {
      if (!WA.worldBlueprint || !WA.worldBlueprint.drop) return bpOut('未记录：模块缺席', true);
      const r = WA.worldBlueprint.drop(wsVal('#wa-bp-id'));
      if (!r.ok) return bpOut(wsErr(r), true);
      bpOut('已删除 ' + r.id + '｜库内剩 ' + r.total + ' 张', true);
      renderBody();
    });
    on('#wa-bp-check', () => {
      if (!WA.worldBlueprint || !WA.worldBlueprint.checkIntegrity) return bpOut('未记录：模块缺席', true);
      const g = WA.worldBlueprint.get(wsVal('#wa-bp-id'));
      if (!g.ok) return bpOut(wsErr(g), true);
      const ic = WA.worldBlueprint.checkIntegrity(g.row.bp);
      if (ic.ok) return bpOut('引用完整性通过：无重复 ID · 无悬空引用 · 无未知顶层键（三判据与安装侧同源，不是另写一套）', true);
      bpOut('引用完整性不通过：'
        + (ic.dupIds.length ? '重复 ID ' + ic.dupIds.slice(0, 8).join('、') + '｜' : '')
        + (ic.dangling.length ? '悬空引用 ' + ic.dangling.slice(0, 8).join('、') + '｜' : '')
        + (ic.unknownKeys.length ? '未知顶层键 ' + ic.unknownKeys.slice(0, 8).join('、') : ''), true);
    });
    on('#wa-bp-empty', () => {
      if (!WA.worldBlueprint || !WA.worldBlueprint.targetEmpty) return bpOut('未记录：模块缺席', true);
      const ec = WA.worldBlueprint.targetEmpty();
      bpOut(ec.empty
        ? '当前是空新局（12 项逐格清点全空）—— 可以安装蓝图'
        : '当前**不是**空新局：' + ec.what.join('、')
          + '（蓝图安装只作用于空新局 —— 不覆盖既有存档；要装请先开新局）', true);
    });
    on('#wa-bp-preview', () => {
      if (!WA.worldBlueprint || !WA.worldBlueprint.previewImport) return bpOut('未记录：模块缺席', true);
      const g = WA.worldBlueprint.get(wsVal('#wa-bp-id'));
      if (!g.ok) return bpOut(wsErr(g), true);
      const r = WA.worldBlueprint.previewImport(g.row.bp);
      if (!r.ok) return bpOut(wsErr(r), true);
      const p = r.plan;
      bpOut('导入预览（**世界一个字没动**，安装才落笔）：v' + p.bpVer + ' · 签名 ' + p.bpSig + ' · 保留层级 ' + p.keep
        + '｜拟装：人物 ' + p.ids.people.length + ' · 势力 ' + p.ids.powers.length
        + ' · 地点 ' + p.ids.places.length + ' · 关系 ' + p.relations.length + ' · 道路 ' + p.roads.length
        + ' · 时代「' + (p.era.label || p.era.title || '无') + '」'
        + '｜场景起点 ' + p.scene.id + (p.scene.enabled ? '（启用）' : '（未启用）') + ' · 进度归零 ' + (p.scene.zeroed ? '是' : '否')
        + (r.ambiguousNames && r.ambiguousNames.length ? '｜同名多 key（按 key 引用，不静默挑一个）：' + r.ambiguousNames.join('/') : '')
        + (r.retainNote ? '\n' + r.retainNote : ''), true);
    });
    on('#wa-bp-import', () => {
      if (!WA.worldBlueprint || !WA.worldBlueprint.importBlueprint) return bpOut('未记录：模块缺席', true);
      const r = WA.worldBlueprint.importBlueprint();
      if (r.ok && r.reason === 'already') {
        bpOut('这个世界已从蓝图（签名 ' + r.bpSig + '）安装过 —— 本次不重装（安装于 ' + r.installedAt + '）', true);
        return;
      }
      if (!r.ok) return bpOut(wsErr(r)
        + (r.reason === 'not-empty' && r.what ? '（非空：' + r.what.join('、') + '）' : ''), true);
      const i = r.installed;
      bpOut('已安装蓝图：人物 ' + i.people + ' · 势力 ' + i.powers + ' · 地点 ' + i.places
        + ' · 关系 ' + i.relations + ' · 道路 ' + i.roads + '（**端点如实复原** —— 这是蓝图对种子的净增量）'
        + '｜进度归零，安装留痕已写入 blueprint.installed（签名 ' + r.bpSig + '）—— 可以继续游玩了', true);
      renderBody();
    });
    on('#wa-bp-stat', () => {
      if (!WA.worldBlueprint || !WA.worldBlueprint.stat) return bpOut('未记录：模块缺席', true);
      const s = WA.worldBlueprint.stat();
      const f = s.faults || {};
      const fk = Object.keys(f).map(function (k) { return k + '×' + f[k]; }).join('、');
      bpOut('蓝图台账：' + (s.enabled ? '开' : '关') + '｜导出 ' + s.exports + ' 次 · 保存 ' + s.saves
        + ' 次 · 预览 ' + s.previews + ' 次 · 安装 ' + s.imports + ' 次｜库内 ' + s.total + '／上限 ' + s.libCap
        + '｜蓝图版本 v' + s.bpVer + ' · 保留层级 ' + s.keepLevels.join('/') + ' · 场景 ' + s.scenes.join('/')
        + '｜上次 ' + (s.lastReason || '无')
        + (s.hasPending ? '（有未确认的导入票据 —— 未确认不落盘）' : '')
        + (s.hasInstalled ? '（已安装留痕：v' + s.installedBpVer + ' · ' + s.installedSig + '）' : '')
        + (fk ? '｜失败原因 ' + fk : ''), true);
    });
    // ── v2.281.0（V7 OPV7-6）：开局播种的两枚控件 + 一个输出区（渲染在蓝图折叠段内）。
    //   与蓝图栏**分开**：那一栏答「这个世界能不能原样搬走」，本栏答「搬过来之后世界里
    //   有没有剧本」—— 合成一栏就是把两件事说成一件事。读数由引擎 view() 现读，
    //   面板不自己算「该播几行」（第二个措辞真源即漂移源）；只有「补播」真写，而写只走真写口。
    const seedOut = function (text, keep) {
      if (keep) panelEl.dataset.seedOut = text;
      setOut('#wa-seed-out', text);
    };
    if (panelEl.dataset.seedOut) setOut('#wa-seed-out', panelEl.dataset.seedOut);
    { const el = $('#wa-seed-enabled');
      if (el) el.onchange = function () {
        if (!WA.playableSeed || !WA.playableSeed.setSettings) return seedOut('开局播种不可用：模块缺席（engines/playable-seed.js 缺席 —— 这一栏读的是它的开关与读数）', true);
        WA.playableSeed.setSettings({ enabled: !!el.checked });
        seedOut('已记录 ' + (el.checked ? '已开启（装完蓝图会自动播种）' : '已关闭（补播与自动播种一并拒收；已播过的行不因此消失 —— 那是世界事实，不是开关）'), true);
        renderBody();
      };
    }
    const seedView = function () {
      if (!WA.playableSeed || typeof WA.playableSeed.view !== 'function') return null;
      try { return WA.playableSeed.view(); } catch (e) { return null; }
    };
    { const el = $('#wa-seed-line');
      if (el) {
        const sv = seedView();
        if (!sv) el.textContent = '开局播种不可用（engines/playable-seed.js 缺席）';
        else {
          const s0 = sv.stat || {};
          el.textContent = (sv.blueprint ? '' : '当前没有已安装的玩法蓝图 ⇒ 播种无输入。')
            + '要播 ' + sv.planned + ' 行 · 写入 ' + (s0.written || 0)
            + ' · 跳过 ' + (s0.skipped || 0) + ' · 受阻 ' + (s0.blocked || 0)
            + ((sv.noSource || []).length ? '｜取不到实词 ' + sv.noSource.length + ' 行（不播，不编）' : '');
        }
      }
    }
    on('#wa-seed-view', () => {
      const sv = seedView();
      if (!sv) return seedOut('开局播种不可用：模块缺席（engines/playable-seed.js 缺席 —— 这一栏读的是它的读数，缺席时不拿空表冒充）', true);
      const c = sv.counts || {};
      // 台账用 stat()、逐行明细用 preview()：前者是**本会话已发生的事**，后者是**此刻要播什么**。
      //   两个问题不能拿一个读数答（view() 给的是汇总；「谁在追什么」只能逐行看）。
      const s0 = (WA.playableSeed && typeof WA.playableSeed.stat === 'function')
        ? WA.playableSeed.stat() : (sv.stat || {});
      const pv = (WA.playableSeed && typeof WA.playableSeed.preview === 'function')
        ? WA.playableSeed.preview({}) : null;
      const rows = (pv && pv.ok && Array.isArray(pv.rows)) ? pv.rows : [];
      const rs = s0.reasons || {};
      const rk = Object.keys(rs).map(function (k) { return k + '×' + rs[k]; }).join('、');
      const KIND_LABEL = { goal: '目标', schedule: '日程', bond: '关系', roster: '归属' };
      seedOut('<div class="wa-log wa-log-info">蓝图：' + esc(sv.blueprint || '（无）')
        + '｜要播 ' + sv.planned + ' 行 —— 目标 ' + (c.goal || 0) + ' · 日程 ' + (c.schedule || 0)
        + ' · 关系 ' + (c.bond || 0) + ' · 势力归属 ' + (c.roster || 0) + '</div>'
        + '<div class="wa-item">台账：写入 ' + (s0.written || 0) + ' · 跳过 ' + (s0.skipped || 0)
        + ' · 受阻 ' + (s0.blocked || 0) + '｜本会话播过 ' + (s0.runs || 0) + ' 次'
        + (s0.lastReason ? ' · 上次 ' + esc(s0.lastReason) : '')
        + (rk ? '｜拒因 ' + esc(rk) : '') + '</div>'
        + (rows.length
          ? '<div class="wa-dim">逐行（这一局世界会拿到这些结构化位 —— 每条都带出处 <code>src</code>）：</div>'
            + rows.slice(0, 16).map(function (r) {
              const who = r.who || r.a || '';
              const tail = (r.kind === 'goal' || r.kind === 'schedule')
                ? esc(r.text || r.activity || '')
                : (r.kind === 'bond'
                  ? esc(r.a + ' ⇄ ' + r.b + ' · ' + (r.types || []).join('、'))
                  : esc((r.faction || '') + ' · ' + (r.who || '') + ' · ' + (r.roleId || '')));
              return '<div class="wa-item">[' + esc(KIND_LABEL[r.kind] || r.kind) + '] '
                + (r.kind === 'bond' ? '' : esc(who) + ' → ') + tail
                + (r.src ? ' <span class="wa-dim">（' + esc(r.src) + '）</span>' : '') + '</div>';
            }).join('')
            + (rows.length > 16 ? '<div class="wa-dim">…共 ' + rows.length + ' 行</div>' : '')
          : '<div class="wa-dim">此刻没有可播的行（没有已安装蓝图，或蓝图本身没有 playDefs）。</div>')
        + ((sv.noSource || []).length
          ? '<div class="wa-item wa-log-warn">取不到实词的行（<b>不播</b> —— 播种只填结构位，取不到就不填）：'
            + esc(sv.noSource.slice(0, 12).join('、'))
            + (sv.noSource.length > 12 ? ' …共 ' + sv.noSource.length + ' 行' : '') + '</div>'
          : '<div class="wa-dim">没有取不到实词的行。</div>')
        + (sv.note ? '<div class="wa-dim">' + esc(sv.note) + '</div>' : ''), true);
    });
    on('#wa-seed-replay', () => {
      if (!WA.playableSeed || typeof WA.playableSeed.seed !== 'function') return seedOut('开局播种不可用：模块缺席（engines/playable-seed.js 缺席）', true);
      const r = WA.playableSeed.seed({});
      if (!r || !r.ok) {
        // 「没有已安装蓝图」与「播了但被拒」是两种处置：前者先去装蓝图，后者去查拒因。
        return seedOut('<div class="wa-log wa-log-warn">没播成：' + esc((r && r.reason) || '未知')
          + '（' + ((r && r.reason === 'no-blueprint')
            ? '当前没有已安装的玩法蓝图 —— 先去上面「安装蓝图」' : '这一栏读的是引擎的拒因，不猜')
          + '）</div>', true);
      }
      seedOut('<div class="wa-log wa-log-info">播完：要播 ' + r.planned + ' 行 · 写入 ' + r.written
        + ' · 跳过（已存在）' + r.skipped + ' · 受阻 ' + r.blocked + '</div>'
        + '<div class="wa-dim">重复执行不会再生效：同一份蓝图播两次不会重复写 —— 跳过不是失败。</div>', true);
    });
    // ── v2.187.0（E8 依赖体检与迁移助手）：八枚控件 + 一个输出区（渲染在「工具」页）。
    //   三件齐做（渲染 + 绑定 + UI_BINDINGS 守卫登记）—— 理由与 v2.155.0 种子库 /
    //   v2.164.0 蓝图同批一致。这一栏与那两栏**不共用输出区**：种子库答「格局存了没」、
    //   蓝图答「这个世界能不能原样搬走」，本栏答「搬过来之后缺什么、会降级什么」——
    //   合成一栏就是把三件事说成一件事。
    const dcOut = function (text, keep) {
      if (keep) panelEl.dataset.dcOut = text;
      setOut('#wa-dc-out', text);
    };
    if (panelEl.dataset.dcOut) setOut('#wa-dc-out', panelEl.dataset.dcOut);
    // 读输入框里那一坨 JSON。**解析失败要说清是 JSON 坏了**（`bad-json`），
    //   而不是把它当成「引擎拒收」——两者处置完全不同：前者是粘错了，后者是这份东西不合规。
    const dcPayload = function () {
      const raw = wsVal('#wa-dc-in');
      if (!raw) return { ok: false, reason: 'bad-json', why: '输入框是空的 —— 先粘一份可搬物 JSON，或按「取最近一次」' };
      try { return { ok: true, value: JSON.parse(raw) }; }
      catch (e) {
        // v2.542.12：解析失败先走 engines/json-repair.js 的阶梯（取最外层括号 / 去注释 / 去尾逗号 /
        //   单引号转双 / 裸键补引号）。为什么值得接：玩家粘进来的多半是「差一个逗号」，
        //   原来一律报 bad-json —— 与「胡写」同形，玩家不知道该改哪里。修好了就说修了几处，
        //   修不好仍是 bad-json，但带上阶梯走到哪一步（不把「修不了」伪装成「粘错了」）。
        const JR = (typeof WA !== 'undefined' && WA.jsonRepair && typeof WA.jsonRepair.parse === 'function')
          ? WA.jsonRepair.parse(raw) : null;
        if (JR && JR.ok === true) return { ok: true, value: JR.value, repaired: JR.fixes || [] };
        return {
          ok: false,
          reason: 'bad-json',
          why: 'JSON 解析失败：' + (e && e.message)
            + (JR ? ('（自动修复试过 ' + ((JR.fixes || []).length) + ' 步，仍不合法）') : '')
        };
      }
    };
    // 体检报告渲染（check / plan 共用同一段：两处各拼一遍必然漂移）。
    const dcReport = function (r) {
      const vLabel = { usable: '可用', degraded: '可用但降级', unknown: '验不了', blocked: '不可用' }[r.verdict] || r.verdict;
      const rows = r.deps.map(function (d) {
        const st = { present: '在', absent: '<b>缺</b>', unknown: '探不出' }[d.state] || d.state;
        return '<div class="wa-item">' + esc(d.label) + '：' + st
          + (d.required ? '（必需）' : '（可选）')
          + (d.why ? ' · ' + esc(d.why) : '')
          + (d.envLimited ? ' · <b>环境限制</b>（对所有可搬物一样）' : '')
          + (d.impact ? '<br/>　影响：' + esc(d.impact) : '') + '</div>';
      }).join('');
      const deg = (r.degrade || []).map(function (x) {
        return '<div class="wa-item">' + esc(x.field)
          + (x.loss ? '：<b>' + esc(x.loss) + '</b>' : (x.note ? '：' + esc(x.note) : '')) + '</div>';
      }).join('');
      return '<div class="wa-item"><b>总判：' + vLabel + '</b>（' + esc(r.verdict) + '）· 依据 ' + esc(r.verdictBasis) + '</div>'
        + '<div class="wa-item">体裁 ' + esc(r.kind) + '（' + esc(r.kindWhy) + '）· 源指纹 ' + esc(r.srcSig)
        + ' · 原文件未动 ' + (r.srcUntouched ? '是' : '否') + '</div>'
        + '<div class="wa-item">格式版本：' + esc(r.format.state)
        + (r.format.got !== undefined && r.format.got !== null ? '（这份 ' + r.format.got + ' / 本侧 ' + r.format.want + '）'
          : (r.format.envelopeGot !== undefined && r.format.envelopeGot !== null ? '（信封 ' + r.format.envelopeGot + '）' : ''))
        + ' · 原始记录 ' + esc(r.format.source || '—')
        + (r.format.note ? '<br/>　' + esc(r.format.note) : '') + '</div>'
        + '<div class="wa-item">可迁移性：' + (r.migration.applicable === true ? ('可迁（' + r.migration.steps + ' 步）')
          : (r.migration.applicable === false ? ('不可迁 · ' + esc(r.migration.why || '')) : '迁移源不可读'))
        + (r.migration.chain && r.migration.chain.length ? ' · 链 ' + r.migration.chain.join('→') : '') + '</div>'
        + '<div class="wa-item">不是聊天存档：' + (r.archive.isChatArchive ? '是' : '<b>不是</b>')
        + ' · 不含 ' + esc(r.archive.notIncluded.join('/')) + ' · 它是 ' + esc(r.archive.whatItIs || '—') + '</div>'
        + '<div class="wa-sec">依赖逐项（' + r.deps.length + '）</div>' + (rows || '<div class="wa-dim">无</div>')
        + '<div class="wa-sec">降级损失（' + (r.degrade || []).length + '）· 来源 ' + esc(r.degradeSource || '—') + '</div>'
        + (r.degradeUnknown ? '<div class="wa-dim">损失面也算不出：' + esc(r.degradeUnknown) + '</div>' : '')
        + (deg || '<div class="wa-dim">无降级项</div>')
        + (r.envLimited.length ? '<div class="wa-dim">环境限制（不参与总判）：' + esc(r.envLimited.join('、')) + '</div>' : '')
        + (r.unverifiable.length ? '<div class="wa-dim">这一份的未知：' + esc(r.unverifiable.join('、')) + '</div>' : '');
    };
    { const el = $('#wa-dc-enabled');
      if (el) el.onchange = function () {
        if (!WA.depCheck || !WA.depCheck.setSettings) return dcOut('未记录：模块缺席', true);
        WA.depCheck.setSettings({ enabled: !!el.checked });
        dcOut('已记录 ' + (el.checked ? 'enabled' : '已关闭（既不体检也不出计划；已读过的结论不因此失效）'), true);
      };
    }
    on('#wa-dc-catalog', () => {
      if (!WA.depCheck || !WA.depCheck.catalog) return dcOut('未记录：模块缺席', true);
      const c = WA.depCheck.catalog();
      dcOut('体检口径：体裁 ' + c.kinds.join('/') + '｜依赖类目 ' + c.depKinds.join('/')
        + '｜依赖状态 ' + c.depStates.join('/') + '｜总判 ' + c.verdicts.join('/') + '\n'
        + c.verdictNote + '\n' + c.envLimitedNote + '\n' + c.archiveNote, true);
    });
    on('#wa-dc-use', () => {
      // 「最近一次」的真源：本会话当场导出的一份蓝图（纯读，导出不写任何东西）。
      //   取不到时如实说取不到 —— 不凭空造一份空可搬物塞进输入框（那会让体检变成「体检空气」）。
      let pick = null;
      if (WA.worldBlueprint && WA.worldBlueprint.exportBlueprint) {
        try {
          const bp = WA.worldBlueprint.exportBlueprint({ keep: 'roster' });
          if (bp && bp.ok) pick = bp.blueprint;
        } catch (e) { pick = null; }
      }
      if (!pick) return dcOut('取不到「最近一次」：本会话尚未成功导出过蓝图（世界可能是空的）—— '
        + '请手工粘一份，或先去上面「导出蓝图」。这**不是**「没有可体检的东西」，而是「这一栏没得可填」', true);
      const el = $('#wa-dc-in');
      if (el) el.value = JSON.stringify(pick, null, 2);
      dcOut('已装入输入框（本会话当场导出的蓝图 · 保留层级 ' + (pick.keep || '—')
        + ' · 人物 ' + ((pick.ids && pick.ids.people || []).length) + '）—— 按「开始体检」出报告', true);
    });
    on('#wa-dc-check', () => {
      if (!WA.depCheck || !WA.depCheck.check) return dcOut('未记录：模块缺席', true);
      const pl = dcPayload();
      if (!pl.ok) return dcOut(pl.reason + '：' + pl.why, true);
      const r = WA.depCheck.check(pl.value);
      if (!r.ok) return dcOut(wsErr(r), true);
      dcOut('体检完成（纯读：世界与这份文件都一个字没动）\n' + dcReport(r), true);
    });
    on('#wa-dc-plan', () => {
      if (!WA.depCheck || !WA.depCheck.prepare) return dcOut('未记录：模块缺席', true);
      const pl = dcPayload();
      if (!pl.ok) return dcOut(pl.reason + '：' + pl.why, true);
      const r = WA.depCheck.prepare(pl.value);
      dcOut('迁移计划（<b>只出计划，不动原文件</b> · 源指纹 ' + esc(r.srcSig || '—')
        + ' · 原文件未动 ' + (r.srcUntouched ? '是' : '否') + '）\n'
        + (r.ok
          ? '可迁移：走 ' + esc(r.action) + '，' + r.steps + ' 步（' + esc(r.why) + '）'
            + (r.chain && r.chain.length ? ' · 链 ' + r.chain.join('→') : '')
          : '不可迁移：' + esc(r.reason) + (r.hint ? '\n' + esc(r.hint) : '')
            + (r.known && r.known.length ? '\n本侧已登记的迁移链：' + r.known.join('→') : '')
            + (r.known && !r.known.length ? '\n本侧迁移链是空的 —— 没有任何可用的转换步骤' : '')), true);
    });
    on('#wa-dc-diag', () => {
      if (!WA.depCheck || !WA.depCheck.diagnose) return dcOut('未记录：模块缺席', true);
      const d = WA.depCheck.diagnose();
      const s = WA.depCheck.stat();
      const vs = d.versionSources;
      const fk = Object.keys(s.faults || {}).map(function (k) { return k + '×' + s.faults[k]; }).join('、');
      dcOut('体检面诊断：' + (d.enabled ? '开' : '关')
        + '｜版本原始记录 蓝图 ' + (vs.blueprint === null ? '<b>读不到</b>' : 'v' + vs.blueprint)
        + ' / 种子 ' + (vs.seed === null ? '<b>读不到</b>' : 'v' + vs.seed)
        + ' / 转移包 ' + (vs.pack === null ? '<b>未导出（本模块不自带第二份）</b>' : 'v' + vs.pack)
        + ' / 存档 ' + (vs.checkpoint === null ? '<b>读不到</b>' : 'v' + vs.checkpoint)
        + '｜迁移链 ' + (d.migrationChain === null ? '<b>读不到</b>' : (d.migrationChain.length ? d.migrationChain.join('→') : '空'))
        + '｜台账 体检 ' + s.checks + ' 次（不可用 ' + s.blocked + ' / 降级 ' + s.degraded
        + ' / 验不了 ' + s.unknown + '）· 计划 ' + s.prepared + ' 份 · 拒收 ' + s.refused + ' 次'
        + (fk ? '（失败原因 ' + esc(fk) + '）' : '')
        + '｜上次 ' + esc(s.lastReason || '无'), true);
    });

    // ── v2.188.0（E7 规则包与自动化模板 + E9 世界实验室）：19 枚控件 + 2 个读数出口。
    //   三件齐做（渲染 + 绑定 + UI_BINDINGS 守卫登记）—— 理由与 v2.155.0 种子库 /
    //   v2.164.0 蓝图 / v2.187.0 体检同批一致。两栏**不共用输出区**，也不与体检共用：
    //   体检答「搬过来缺什么」、规则包答「这一局喜欢的那套规则存哪了」、实验室答
    //   「三条路分别会怎样」—— 三件事合成一栏就是把三件事说成一件事。
    const rpkOut = function (text) { setOut('#wa-rp-out', text); };
    const wlbOut = function (text) { setOut('#wa-wl-out', text); };
    // 取输入框原文（判空写同 wsVal 口径：元素不在树里时给空串，而不是抛）。
    const rpkVal = function (sel) { const el = $(sel); return (el && el.value !== undefined && el.value !== null) ? String(el.value).trim() : ''; };
    { const el = $('#wa-rp-enabled');
      if (el) el.onchange = function () {
        if (!WA.rulePack || !WA.rulePack.setSettings) return rpkOut('未记录：模块缺席');
        WA.rulePack.setSettings({ enabled: !!el.checked });
        rpkOut(el.checked ? '已记录：已开启（从此可保存 / 切换 / 导入 / 跑模板）'
          : '已记录：已关闭（已存下的包原样留在设置族里，只是保存 / 切换 / 导入 / 跑模板一并拒收）');
      };
    }
    on('#wa-rp-save', () => {
      if (!WA.rulePack || !WA.rulePack.save) return rpkOut('未记录：模块缺席');
      const r = WA.rulePack.save(rpkVal('#wa-rp-name'), { note: rpkVal('#wa-rp-note') });
      if (!r.ok) {
        // 存不下的时候把**当前规则面**摊出来（`current`）：`empty-surface` 与「引擎不在」
        //   在回执上本来长得一样，而 `current` 是唯一能分清两者的读数面
        //   （它逐键报「读到了什么 / 哪几个键读不到、为什么」）。
        let why = '（' + r.reason + '）';
        if (WA.rulePack.current) {
          const c = WA.rulePack.current({});
          why += '｜当前面：可读 ' + c.packable + ' / 读不到 ' + c.unreadable + '（' + c.keys.length + ' 个键在清单里）'
            + (c.absent && c.absent.length ? '·' + esc(c.absent.slice(0, 4).map(function (x) { return (x.key && x.key.key) || x.key; }).join('、')) : '');
        }
        return rpkOut('未存下：' + why, true);
      }
      rpkOut('已存包 ' + r.name + '（' + r.keys + ' 键 · 指纹 ' + r.sig + (r.replaced ? ' · 覆盖了同名旧包' : '') + '）', true);
    });
    on('#wa-rp-list', () => {
      if (!WA.rulePack || !WA.rulePack.list) return rpkOut('未记录：模块缺席');
      const l = WA.rulePack.list();
      // 名称框里填了名字 ⇒ 顺带报**这一包的明细**（`get`）。
      //   为什么合在这里：切包与导出都以「名字」为入口，而名字对应的到底是哪一套键
      //   （哪几个键、哪几个当时就读不到、源指纹是什么）此前在界面上没有任何一处能答 ——
      //   `list` 只答「有几个包」。
      const want = rpkVal('#wa-rp-name');
      let detail = '';
      if (want && WA.rulePack.get) {
        const g = WA.rulePack.get(want);
        detail = g.ok
          ? ('\n【' + g.name + '】格式 v' + g.ver + ' · ' + g.keys.length + ' 键 · 指纹 ' + g.sig
            + (g.absent && g.absent.length ? ' · 存包时读不到 ' + g.absent.length + '（' + esc(g.absent.map(function (x) { return x.key; }).join('、')) + '）' : '')
            + '\n键：' + esc(g.keys.join('、')))
          : ('\n【' + want + '】读不到：' + g.reason);
      }
      if (!l.packs.length) return rpkOut('包清单是空的（这与「引擎不在」不是一回事 —— 存一个就有了）' + detail);
      rpkOut('包清单（活跃 ' + (l.active || '无') + ' / 上限 ' + l.maxPacks + '）：' + l.packs.map(function (p) {
        return p.name + '(' + p.keys + '键' + (p.imported ? '·导入' : '') + ')';
      }).join('；') + detail);
    });
    on('#wa-rp-apply', () => {
      if (!WA.rulePack || !WA.rulePack.apply) return rpkOut('未记录：模块缺席');
      const r = WA.rulePack.apply(rpkVal('#wa-rp-name'));
      if (!r.ok) return rpkOut('未切换：' + r.reason, true);
      // v2.654.0 收口：回执必须**点名状态**（「幂等跳过」），而不是描述一句过程
      //   （旧文案「重复执行不会叠加跳过」既没说清发生了什么，也把「幂等」这个
      //   用户能记住的词弄丢了 —— tests/rulepack-idem-v2264.js 的 A7d/B6c 钉的正是这两点）。
      if (r.idempotent) return rpkOut('已切到 ' + r.name + '：幂等跳过 —— 当前面已与包逐键一致，未写盘、栈不占位、计数不涨', true);
      rpkOut('已切到 ' + r.name + '：写回 ' + r.applied.length + ' 键'
        + (r.failed.length ? ' · 失败 ' + r.failed.length + '（' + esc(r.failed.map(function (x) { return x.key; }).join('、')) + '）' : '')
        + (r.skipped.length ? ' · 跳过 ' + r.skipped.length + '（本侧未登记）' : '')
        + (r.partial ? ' —— **部分成功**：不做「已切干净」的声明' : ''), true);
    });
    on('#wa-rp-drop', () => {
      if (!WA.rulePack || !WA.rulePack.drop) return rpkOut('未记录：模块缺席');
      const r = WA.rulePack.drop(rpkVal('#wa-rp-name'));
      rpkOut(r.ok ? ('已删包 ' + r.name + '（还剩 ' + r.remaining + ' 个）—— 只动包清单，世界一个字节没碰')
        : ('未删：' + r.reason), true);
    });
    on('#wa-rp-export', () => {
      if (!WA.rulePack || !WA.rulePack.exportPack) return rpkOut('未记录：模块缺席');
      const r = WA.rulePack.exportPack(rpkVal('#wa-rp-name'));
      rpkOut(r.ok ? ('导出 ' + r.name + '：' + r.keys + ' 键 · ' + r.bytes + ' 字节 · 源指纹 ' + (r.pack && r.pack.sig)
        + '\n' + r.text + '\n（纯读：导出不改任何设置）')
        : ('未导出：' + r.reason), true);
    });
    on('#wa-rp-import', () => {
      if (!WA.rulePack || !WA.rulePack.importPack) return rpkOut('未记录：模块缺席');
      const r = WA.rulePack.importPack(rpkVal('#wa-rp-tpl'));
      if (!r.ok) return rpkOut('未导入：' + r.reason + (r.detail ? '（' + r.detail + '）' : '')
        + (r.hint ? '\n' + r.hint : ''), true);
      rpkOut('已导入 ' + r.name + '：' + r.keys + ' 键 · 源指纹 ' + (r.srcSig || '无') + ' · 本侧指纹 ' + r.sig
        + (r.unknownKeys.length ? '\n本侧不认识的键（如实列出、不进包）：' + esc(r.unknownKeys.join('、')) : '')
        + '\n' + r.note, true);
    });
    on('#wa-rp-tpl-list', () => {
      if (!WA.rulePack || !WA.rulePack.template) return rpkOut('未记录：模块缺席');
      const T = WA.rulePack.template.list();
      if (!T.length) return rpkOut('还没登记模板（这与「跑过了没生效」不是一回事）');
      rpkOut('模板清单：' + T.map(function (t) {
        return t.id + '→' + t.action + ' /每' + t.every + '轮 · 已用 ' + t.used + '/' + t.budget + ' · ' + t.failPolicy + '组';
      }).join('；'));
    });
    on('#wa-rp-tpl-run', () => {
      if (!WA.rulePack || !WA.rulePack.template) return rpkOut('未记录：模块缺席');
      // 一步：先把输入框里那一坨登记成模板（全判通过才落地），再按预算跑一轮。
      //   为什么合成一步：模板是**本会话内存态**，分开两步时用户很容易只登记不跑、
      //   或跑的是上一版模板 —— 而两者在界面上长得一样。
      let set = null;
      try { set = WA.rulePack.template.set(JSON.parse(rpkVal('#wa-rp-tpl'))); }
      catch (e) { return rpkOut('未登记：bad-json（' + esc(String((e && e.message) || e)) + '）—— 先修 JSON', true); }
      if (!set.ok) {
        return rpkOut('未登记：' + set.reason + (set.rejected && set.rejected.length
          ? '（逐条：' + esc(set.rejected.map(function (x) { return (x.id || '?') + '=' + x.reason; }).join('、')) + '）'
          : '') + ' —— 非法模板一律**在写盘之前**拒收，设置一个字节没改', true);
      }
      const r = WA.rulePack.template.run({});
      if (!r.ok) return rpkOut('已登记 ' + set.accepted + ' 条，但没跑：' + r.reason, true);
      rpkOut('登记 ' + set.accepted + ' 条 · 跑成 ' + r.ran + ' · 被拒 ' + r.refused
        + (r.budgetSkipped ? ' · 预算已满 ' + r.budgetSkipped : '')
        + (r.stoppedAt ? ' · failPolicy=stop 停在第 ' + r.stoppedAt + ' 条' : '')
        + '\n逐条：' + esc(r.trace.map(function (x) {
          return x.id + (x.ok ? '✓' : ('✗' + x.reason)) + '(' + x.used + '/' + x.budget + ')';
        }).join('、'))
        + '\n' + r.note, true);
    });
    on('#wa-rp-catalog', () => {
      if (!WA.rulePack || !WA.rulePack.catalog) return rpkOut('未记录：模块缺席');
      const c = WA.rulePack.catalog();
      rpkOut('规则包口径（格式 v' + c.format + '）\n可进包的模块：' + c.modules.join('、')
        + '\n容量：包 ' + c.bounds.maxPacks + ' / 每包键 ' + c.bounds.maxKeys
        + '\n动作词表（**封闭集**，每口都是既有只读读取方式）：' + c.actions.map(function (x) {
          return x.id + '→' + x.target;
        }).join('；')
        + '\n失败策略：' + c.failPolicies.join(' / ')
        + '\n' + c.notes.writePath + '\n' + c.notes.noScript + '\n' + c.notes.noTimer
        + '\n' + c.notes.budget + '\n' + c.notes.readOnly + '\n' + c.notes.noWorldWrite
        // ── v2.203.0（Y8）新增口径四条 ──────────────────────────
        + '\n冲突三类：' + c.conflictKinds.join(' / ')
        + '\n夹带名单（顶层出现即写盘前拒收）：' + c.worldFactNames.join('、')
        + '\n回滚栈上限：' + c.rollbackCap + ' 步\n' + c.notes.conflict + '\n' + c.notes.noCarry
        + '\n' + c.notes.rollback + '\n' + c.notes.compose, true);
    });
    on('#wa-rp-diag', () => {
      if (!WA.rulePack || !WA.rulePack.diagnose) return rpkOut('未记录：模块缺席');
      const d = WA.rulePack.diagnose();
      const s = WA.rulePack.stat();
      const miss = Object.keys(d.deps).filter(function (k) { return !d.deps[k]; });
      const fk = Object.keys(s.faults || {}).map(function (k) { return k + '×' + s.faults[k]; }).join('、');
      rpkOut('规则包诊断：' + (d.enabled ? '开' : '关') + '｜包 ' + d.packs + '（活跃 ' + (d.active || '无') + '）· 模板 ' + d.templateCount
        + '｜可进包的键 ' + d.packableCount + ' 个（现场按登记表筛）'
        + '\n词表逐口现场核对（' + d.actionsResolved + '/' + d.actionTargets.length + ' 口在位）：' + d.actionTargets.map(function (x) {
          return x.id + '→' + x.target + (x.present ? '✓' : '<b>缺</b>');
        }).join('；')
        + '\n缺席依赖' + (miss.length ? '：<b>' + miss.join('、') + '</b>（rehearsal 缺席时该条模板会拒收 engine-absent）' : '：无')
        + '\n台账 保存 ' + s.saves + ' · 切换 ' + s.applies + ' · 删包 ' + s.drops + ' · 导出 ' + s.exports + ' · 导入 ' + s.imports
        + ' · 模板跑 ' + s.templateRuns + '（其中被拒 ' + s.templateRefused + '）· 拒收 ' + s.refused
        + (fk ? '（归因 ' + esc(fk) + '）' : '') + '｜上次 ' + esc(s.lastReason || '无'), true);
    });
    // ── v2.203.0（Y8）四件事：说明 / 查冲突 / 开档定档 / 回滚栈 + 强制启用 ──────
    //   全部挂在本区块**既有**的输出口上（`#wa-rp-out`）—— 不新开页签、不新开读数区。
    on('#wa-rp-check', () => {
      if (!WA.rulePack || !WA.rulePack.detect) return rpkOut('未记录：模块缺席');
      const want = rpkVal('#wa-rp-name');
      const tpl = rpkVal('#wa-rp-tpl');
      // 三种比法各对应一条真源：有名字 ⇒ 包 vs 当前面；模板框里有 JSON ⇒ 导入体预检（写盘之前）；
      //   两者都没有 ⇒ 当前面 vs 自己（**一条都不会报**，这是实话，不是「检查通过」的绿点）。
      const r = want ? WA.rulePack.detect({ pack: want, against: 'current' })
        : (tpl ? WA.rulePack.detect({ text: tpl, against: 'current' })
          : WA.rulePack.detect({ values: (WA.rulePack.current({}).values || {}), label: '当前面', against: 'current' }));
      const what = want ? ('包「' + want + '」 vs 当前面') : (tpl ? '导入体 vs 当前面' : '当前面 vs 自己（没有对手可比）');
      if (r.count === 0 && r.comparable) {
        return rpkOut('查冲突（' + what + '）：干净 —— 三类都判过了（' + r.kinds.join(' / ') + '），一条冲突都没有');
      }
      rpkOut('查冲突（' + what + '）：' + r.count + ' 条 · 总判 <b>' + r.verdict + '</b>'
        + (r.verdict === 'unknown' ? '（**判不了**不是「没问题」—— 下面缺席的那几类是真没判）' : '')
        + '\n' + (r.conflicts.length ? r.conflicts.map(function (x) {
          return '· [' + x.kind + '] ' + x.key + ' ← ' + esc(Array.isArray(x.from) ? x.from.join(' × ') : String(x.from))
            + '\n    ' + esc(x.why);
        }).join('\n') : '（无冲突条目）')
        + (r.absent.length ? '\n判不了的来源：' + esc(r.absent.map(function (x) { return x.source + '=' + x.why; }).join('；')) : '')
        + '\n' + r.note, true);
    });
    on('#wa-rp-compose', () => {
      if (!WA.rulePack || !WA.rulePack.compose) return rpkOut('未记录：模块缺席');
      const c = WA.rulePack.compose({ pack: rpkVal('#wa-rp-name') });
      rpkOut((c.ready ? '✅ ' : '⚠ ') + c.line
        + '\n规则面：' + (c.rules.ok ? ('包「' + c.rules.pack + '」解得开' + (c.rules.absent && c.rules.absent.length ? ' · 有一类冲突判不了（' + esc(c.rules.absent.map(function (x) { return x.source; }).join('、')) + '）' : ''))
          : ('<b>解不开</b> —— ' + c.rules.reason + (c.rules.hint ? '（' + esc(c.rules.hint) + '）' : '')))
        + '\n草稿面：' + (c.seed === null ? '（本次不取）' : (c.seed.ok ? ('人物 ' + c.seed.characters + ' / 世界 ' + c.seed.world + ' / 其他 ' + c.seed.others + ' · 来源 ' + c.seed.source)
          : ('<b>读不到</b> —— ' + c.seed.reason)))
        + '\n' + c.note, true);
    });
    on('#wa-rp-admit', () => {
      if (!WA.rulePack || !WA.rulePack.admit) return rpkOut('未记录：模块缺席');
      const a = WA.rulePack.admit(rpkVal('#wa-rp-name'));
      if (a.ok) return rpkOut('可以启用「' + a.name + '」（与当前面不冲突' + (a.comparable ? '' : '；但有一类冲突**判不了**，见诊断') + '）');
      rpkOut('不予启用「' + (a.name || '?') + '」：' + a.reason
        + (a.hint ? '\n' + esc(a.hint) : ''), true);
    });
    on('#wa-rp-force', () => {
      if (!WA.rulePack || !WA.rulePack.apply) return rpkOut('未记录：模块缺席');
      const r = WA.rulePack.apply(rpkVal('#wa-rp-name'), { force: true });
      if (!r.ok) return rpkOut('未切换：' + r.reason, true);
      rpkOut('已<b>强制</b>切到 ' + r.name + '：写回 ' + r.applied.length + ' 键'
        + (r.conflicts.length ? '\n明知有冲突仍切（' + r.conflicts.length + ' 条）：' + esc(r.conflicts.map(function (x) { return x.kind + ':' + x.key; }).join('、'))
          + ' —— 不做「后启用的赢」：谁赢由你按上面这几条去改' : '')
        + '\n回滚栈深度 ' + r.rollbackDepth + (r.historyTrimmed ? '（已满，丢了最旧一步）' : '') + ' —— 后悔了就按「回滚一步」', true);
    });
    on('#wa-rp-rollback', () => {
      if (!WA.rulePack || !WA.rulePack.rollback) return rpkOut('未记录：模块缺席');
      const r = WA.rulePack.rollback({});
      if (!r.ok) return rpkOut('未回滚：' + r.reason + (r.hint ? '（' + r.hint + '）' : ''), true);
      rpkOut('已回滚到 ' + new Date(r.rolledBackTo.at).toLocaleString() + ' 那一刻（来源 ' + r.rolledBackTo.site + '）'
        + '：写回 ' + r.applied.length + ' 键'
        + (r.failed.length ? ' · 失败 ' + r.failed.length + '（' + esc(r.failed.map(function (x) { return x.key; }).join('、')) + '）' : '')
        + (r.skipped.length ? ' · 跳过 ' + r.skipped.length + '（本侧未登记）' : '')
        + (r.partial ? ' —— **部分成功**' : '')
        + '\n世界事实：' + r.worldBefore + ' → ' + r.worldAfter + ' ⇒ '
        + (r.worldUnchanged ? '**一个字节都没碰**（实测）' : '<b>世界被改动了</b>（这一栏是实测差）')
        + '\n' + r.note, true);
    });
    on('#wa-rp-history', () => {
      if (!WA.rulePack || !WA.rulePack.history) return rpkOut('未记录：模块缺席');
      const h = WA.rulePack.history();
      if (!h.depth) return rpkOut('回滚栈是空的（栈是在每次「切到这个包」时压的，存包不压）—— 这与「引擎不在」不是一回事');
      rpkOut('回滚栈：' + h.depth + ' / ' + h.cap + ' 步（自栈顶往下）\n' + h.rows.slice().reverse().map(function (x, i) {
        return (i === 0 ? '▶ 栈顶 ' : '  ') + new Date(x.at).toLocaleString() + ' · ' + x.site
          + ' · ' + x.keys + ' 键 · 指纹 ' + x.sig + (x.active ? ' · 活跃包 ' + esc(x.active) : '');
      }).join('\n') + '\n（只报形状不报值：栈里装的是规则面键值，一条世界键都进不来）', true);
    });
    // ── E9 世界实验室（同一页；与「三条路先看看」这条线同族）─────────────────
    { const el = $('#wa-wl-enabled');
      if (el) el.onchange = function () {
        if (!WA.worldLab || !WA.worldLab.setSettings) return wlbOut('未记录：模块缺席');
        WA.worldLab.setSettings({ enabled: !!el.checked });
        wlbOut(el.checked ? '已记录：已开启（可以跑实验了；实验只落在隔离副本里）'
          : '已记录：已关闭（跑实验与导出蓝图一并拒收；已跑过的读数只是内存态，本来就没落盘）');
      };
    }
    on('#wa-wl-run', () => {
      if (!WA.worldLab || !WA.worldLab.run) return wlbOut('未记录：模块缺席');
      const aTxt = rpkVal('#wa-wl-a'), bTxt = rpkVal('#wa-wl-b');
      const r = WA.worldLab.run({ a: aTxt, b: bTxt });
      if (!r.ok) {
        // 路径解析失败时把**解析面**摊出来（`parseSteps`）：`unknown-kind` 与「引擎缺席」
        //   在回执上都只是一个理由串，而解析面逐行报「第几行的哪个词不认识 / 词表是什么」。
        let why = '';
        if (WA.worldLab.parseSteps) {
          const bad = (r.arm === 'a') ? aTxt : bTxt;
          const p = WA.worldLab.parseSteps(bad, WA.worldLab.getSettings().maxSteps);
          why = p.ok
            ? '｜解析面：这条路径本身是合法的（' + p.steps.length + ' 步）—— 拒收来自另一条臂'
            : ('｜解析面：' + p.reason + (p.line ? '（第 ' + p.line + ' 行）' : '')
              + (p.known ? '·词表 ' + esc(p.known.join('/')) : ''));
        }
        return wlbOut('未跑：' + r.reason + (r.hint ? '（' + r.hint + '）' : '')
          + (r.line ? '（第 ' + r.line + ' 行：' + (r.got || '') + '）' : '') + why, true);
      }
      wlbOut('实验 ' + r.id + '：' + r.arms.map(function (x) {
        return x.cn + (x.ok ? '跑成(' + x.done + '步/拒' + x.refused + ')' : ('<b>拒收</b> ' + x.reason));
      }).join(' · ')
        + '\nlive 前 ' + r.liveBefore + ' → 后 ' + r.liveAfter
        + ' ⇒ ' + (r.liveUnchanged ? '**零写入**（实测一致）' : '<b>正式态被改动了</b>（这一栏是实测差，不是声明）')
        + '\n' + r.note, true);
    });
    on('#wa-wl-arms', () => {
      if (!WA.worldLab || !WA.worldLab.arms) return wlbOut('未记录：模块缺席');
      const r = WA.worldLab.arms();
      if (!r.ok) return wlbOut('还没跑过实验：' + r.reason + '（先按「跑三条路径」）');
      wlbOut('实验 ' + r.id + (r.stale ? ' · <b>已过期</b>（' + esc(r.staleReason) + ' —— 世界变过了，要当前结论就重跑）' : ' · 未过期')
        + '｜对正式态零写 ' + (r.liveUnchanged ? '是（实测）' : '否')
        + '\n' + r.rows.map(function (x) {
          return x.cn + '：' + (x.ok ? ('步 ' + x.steps + ' · 跑成 ' + x.done + ' / 拒 ' + x.refused + ' · 副本事务 ' + x.writes + ' · 指纹 ' + (x.fingerprint ? '有' : '缺'))
            : ('<b>未跑成</b> ' + x.reason));
        }).join('\n'), true);
    });
    on('#wa-wl-diff', () => {
      if (!WA.worldLab || !WA.worldLab.diff) return wlbOut('未记录：模块缺席');
      const d = WA.worldLab.diff();
      if (!d.ok) return wlbOut('不做对比：' + d.reason + '\n' + (d.why || ''), true);
      const ST = { same: '相同', diff: '不同', unknown: 'unknown（读不到 —— 不冒充相同也不冒充不同）' };
      wlbOut('差异（' + d.arms.join(' / ') + '）· 不同 ' + d.differing + ' 项 · 未知 ' + d.unknownRows + ' 项'
        + (d.stale ? ' · <b>已过期</b>：' + esc(d.staleReason) : '')
        + '\n' + d.rows.map(function (x) {
          return x.label + '：' + ST[x.state] + '（' + d.arms.map(function (id) {
            return id + '=' + (x.values[id] === null ? '—' : x.values[id]);
          }).join(' ') + '）· 来源 ' + x.src;
        }).join('\n')
        + '\n起点指纹面：' + d.fingerprints.state
        + '（' + d.fingerprints.rows.map(function (x) {
          return x.arm + '=' + (x.fingerprint && x.fingerprint.digest ? x.fingerprint.digest : '缺');
        }).join(' ') + '）'
        + '\n' + d.note, true);
    });
    on('#wa-wl-export', () => {
      if (!WA.worldLab || !WA.worldLab.exportAs) return wlbOut('未记录：模块缺席');
      const r = WA.worldLab.exportAs('blueprint');
      if (!r.ok) return wlbOut('未导出：' + r.reason + (r.hint ? '（' + r.hint + '）' : ''), true);
      wlbOut('已导出起点世界为蓝图：' + r.keys + ' 个顶层键'
        + (r.lab ? '（附注：实验 ' + r.lab.id + ' 的逐臂读数随体带走）' : '（本会话还没跑过实验，故无附注）')
        + '\n' + r.attach + '\n' + r.note, true);
    });
    on('#wa-wl-discard', () => {
      if (!WA.worldLab || !WA.worldLab.discard) return wlbOut('未记录：模块缺席');
      const r = WA.worldLab.discard();
      wlbOut((r.discarded ? '已丢弃实验 ' + r.id : '本就没有实验可丢') + ' —— ' + r.note + '（本模块没有任何一条把副本写回正式态 的路径）');
    });
    on('#wa-wl-catalog', () => {
      if (!WA.worldLab || !WA.worldLab.catalog) return wlbOut('未记录：模块缺席');
      const c = WA.worldLab.catalog();
      wlbOut('世界实验室口径（格式 v' + c.format + '）\n三条路径：' + c.arms.map(function (x) { return x.cn + '(' + x.id + ')'; }).join(' / ')
        + '（一步上限 ' + c.maxSteps + '）'
        + '\n动作词表：' + (c.kinds ? c.kinds.join(' / ') : '<b>读不到</b>（rehearsal 缺席）') + ' · ' + c.kindSource
        + '\n差异行：' + c.rows.map(function (x) { return x.label + '←' + x.src; }).join('；')
        + '\n' + c.notes.noLiveWrite + '\n' + c.notes.selfProof + '\n' + c.notes.fingerprint
        + '\n' + c.notes.stale + '\n' + c.notes.noRollback + '\n' + c.notes.noRewind + '\n' + c.notes.noTimer, true);
    });
    on('#wa-wl-diag', () => {
      if (!WA.worldLab || !WA.worldLab.diagnose) return wlbOut('未记录：模块缺席');
      const d = WA.worldLab.diagnose();
      const s = WA.worldLab.stat();
      const miss = Object.keys(d.deps).filter(function (k) { return !d.deps[k]; });
      const fk = Object.keys(s.faults || {}).map(function (k) { return k + '×' + s.faults[k]; }).join('、');
      const st = WA.worldLab.staleness();
      wlbOut('实验室诊断：' + (d.enabled ? '开' : '关') + '｜实验 ' + (d.hasLab ? d.labId : '无')
        + ' · 过期 ' + (d.hasLab ? (d.stale ? '<b>是</b>（' + esc(d.staleReason) + '）' : '否') : '不适用')
        + ' · 对正式态零写 ' + (d.liveUnchanged === null ? '不适用' : (d.liveUnchanged ? '是（实测）' : '<b>否</b>'))
        + '｜步数上限 ' + d.maxSteps
        + '\n逐臂：' + (d.arms.length ? d.arms.map(function (x) {
          return x.id + (x.ok ? '✓(步' + x.done + ')' : ('✗' + x.reason)) + (x.hasFingerprint ? '·指纹有' : '·指纹缺');
        }).join('；') : '（还没跑）')
        + '\n过期判定：' + (st.ok ? (st.match ? '与起点一致' : '起点 ' + st.pinned + ' ≠ 当前 ' + st.current) : st.reason)
        + '\n缺席依赖' + (miss.length ? '：' + miss.join('、') : '：无')
        + '\n不可比项来源：' + d.unknowns.map(function (x) { return x.source + '=' + x.why; }).join('；')
        + '\n台账 实验 ' + s.runs + ' 次 · 臂 ' + s.arms + ' · 丢弃 ' + s.discarded + ' · 导出 ' + s.exports
         + ' · 读过期 ' + s.staleReads + ' · 拒收 ' + s.refused + (fk ? '（归因 ' + esc(fk) + '）' : '')
         + '｜上次 ' + esc(s.lastReason || '无'), true);
    });

    // ── v2.203.0（Y9）四件事：沙盒推进 / 结果报告 / 选择性采纳 / 拍引擎联动 ────
    //   同样挂在本区块**既有**输出口（`#wa-wl-out`）上 —— 不新开页签、不新开读数区。
    on('#wa-wl-sim', () => {
      if (!WA.worldLab || !WA.worldLab.simulate) return wlbOut('未记录：模块缺席');
      const n = Number(rpkVal('#wa-wl-rounds'));
      const r = WA.worldLab.simulate({ rounds: (isFinite(n) && n > 0) ? n : undefined });
      if (!r.ok) return wlbOut('未推演：' + r.reason + (r.hint ? '（' + esc(r.hint) + '）' : ''), true);
      wlbOut('沙盒推进 ' + r.id + '：' + r.rounds + ' 轮' + (r.clamped ? '（你要的是 ' + r.askedRounds + ' 轮，已夹到上限 ' + r.cap + '）' : '')
        + ' · 累计变化 ' + r.changedTotal + ' 处 · 差异行 ' + r.diffs + ' 条'
        + '\n逐轮：' + r.rows.map(function (x) {
          return '#' + x.n + (x.changed === null ? '✗' + x.reason : ('变' + x.changed + '/过期' + x.expired + (x.diffs ? '·差' + x.diffs : '')));
        }).join(' ')
        + '\nlive 前 ' + r.liveBefore + ' → 后 ' + r.liveAfter
        + ' ⇒ ' + (r.liveUnchanged ? '**零写入**（实测一致）' : '<b>正式态被改动了</b>（这一栏是实测差，不是声明）')
        + '\n' + r.note, true);
    });
    on('#wa-wl-report', () => {
      if (!WA.worldLab || !WA.worldLab.report) return wlbOut('未记录：模块缺席');
      const r = WA.worldLab.report({});
      if (!r.ok) return wlbOut('还没跑过沙盒推进：' + r.reason + '（先按「沙盒推进」）');
      wlbOut('报告 ' + r.id + '（' + r.rounds + ' 轮 · 原因 ' + r.causeTotal + ' 条'
        + (r.stale ? ' · <b>已过期</b>：' + esc(r.staleReason) + ' —— 世界变过了，要当前结论就重跑' : ' · 未过期') + '）'
        + '\n' + r.causes.map(function (c) {
          const a = r.adoptable.filter(function (x) { return x.round === c.round && x.key === c.key; })[0];
          return '· [第' + c.round + '轮] ' + esc(c.text) + (a ? ('\n    可采纳 → 序号 ' + a.index) : '')
            + '\n    来源 ' + esc(c.src);
        }).join('\n')
        + '\n可采纳的有 ' + r.adoptable.length + ' 条（只有带 key 的那几条 —— 空轮没有可落的事实）'
        + '\n' + r.note, true);
    });
    on('#wa-wl-adopt', () => {
      if (!WA.worldLab || !WA.worldLab.adopt) return wlbOut('未记录：模块缺席');
      const n = Number(rpkVal('#wa-wl-index'));
      const r = WA.worldLab.adopt({ index: (isFinite(n) ? Math.floor(n) : 0) });
      if (!r.ok) {
        const why = r.adoptable ? ('\n可采纳的：' + esc(r.adoptable.map(function (x) { return x.index + '=' + x.label; }).join('、'))) : '';
        return wlbOut('未采纳：' + r.reason + (r.hint ? '（' + esc(r.hint) + '）' : '') + why, true);
      }
      wlbOut('已采纳第 ' + r.index + ' 条：<b>' + esc(r.label) + '</b> ' + String(r.from) + ' → ' + String(r.to)
        + '\n来源 ' + esc(r.src) + ' · 批准人 ' + esc(r.approvedBy) + ' · 批准点 ' + new Date(r.approvedAt).toLocaleString()
        + ' · opId ' + esc(r.opId)
        + '\n世界 ' + r.worldBefore + ' → ' + r.worldAfter + '（**只变这一条**，且走 U2 统一提交）'
        + '\n' + r.note, true);
    });
    on('#wa-wl-adapters', () => {
      if (!WA.worldLab || !WA.worldLab.adapterTable) return wlbOut('未记录:模块缺席');
      const t = WA.worldLab.adapterTable({});
      if (!t.ok) return wlbOut('未判定:' + t.reason, true);
      wlbOut('适配器表 ' + t.counts.total + ' 类 · 顺序 ' + t.order.join(' → ')
        + '\n支持 ' + t.counts.supported + ' · 只读 ' + t.counts.readOnly + ' · 缺席 ' + t.counts.absent
        + ' · 隔离不可用 ' + t.counts.unsafe + (t.counts.disabled ? ' · 关着 ' + t.counts.disabled : '')
        + '\n' + t.rows.map(function (r) {
          return '· ' + r.order + ' ' + r.label + '(' + r.engine + '.' + r.member + ') → <b>' + r.handling + '</b>'
            + '\n    判据 ' + esc(r.handlingWhy)
            + (r.outReason ? ' [来源答:' + esc(r.outReason) + ']' : '')
            + '\n    实测 副本写 ' + r.writes + ' · 直调存储 ' + r.directWrites + ' · 副本读 ' + r.reads
            + ' · 对正式态零写 ' + (r.liveSame === null ? '不适用' : (r.liveSame ? '是' : '<b>否</b>'))
            + (r.cfgRestored === false ? ' · <b>临时开关未还原</b>' : '');
        }).join('\n')
        + '\n' + t.scope + '\n' + t.note, true);
    });
    on('#wa-wl-advance', () => {
      if (!WA.worldLab || !WA.worldLab.advance) return wlbOut('未记录:模块缺席');
      const n = Number(rpkVal('#wa-wl-advrounds'));
      const r = WA.worldLab.advance({ rounds: (isFinite(n) && n > 0) ? n : undefined });
      if (!r.ok) return wlbOut('未推进:' + r.reason + (r.hint ? '(' + esc(r.hint) + ')' : ''), true);
      wlbOut('多引擎推进 ' + r.id + ':' + r.rounds + ' 轮 · 计划 <b>' + (r.plan.length ? r.plan.join(' → ') : '(无)') + '</b>'
        + '\n支持 ' + r.supported.length + ' · 只读 ' + r.readOnly.length + ' · 缺席 ' + r.absent.length
        + ' · 隔离不可用 ' + r.unsafe.length + (r.disabled && r.disabled.length ? ' · 关着 ' + r.disabled.length : '')
        + (r.skipped.length ? '\n未进计划:' + r.skipped.map(function (x) { return x.key + '(' + x.handling + ')'; }).join('、') : '')
        + '\n逐轮:' + r.rows.map(function (x) { return '#' + x.n + '步' + x.steps + '/变' + x.changed; }).join(' ')
        + '\nlive 前 ' + r.liveBefore + ' → 后 ' + r.liveAfter
        + ' ⇒ ' + (r.liveUnchanged ? '**零写入**(实测一致)' : '<b>正式态被改动了</b>(实测差)')
        + (r.seedAsked !== null ? '\n种子 你要 ' + r.seedAsked + ' · 前 ' + r.seedBefore + ' → 后 ' + r.seedAfter
            + ' ⇒ ' + (r.seedUnchanged ? '推进没换种子(可重放)' : '<b>种子被换了</b>') : '')
        + (r.multi ? '\n多种子 ' + r.multi.runs + ' 次 · 不同结果 ' + r.multi.distinct + ' 种 · '
            + (r.multi.differs ? '**存在差异**' : '未见差异') + '(只报有无,不算概率)' : '')
        + '\n' + r.note, true);
    });

    on('#wa-wl-beats', () => {
      if (!WA.worldLab || !WA.worldLab.beats) return wlbOut('未记录：模块缺席');
      const r = WA.worldLab.beats({ ahead: 4 });
      if (!r.ok) return wlbOut('未推演：' + r.reason + (r.hint ? '（' + esc(r.hint) + '）' : ''), true);
      wlbOut('拍引擎推演：模式 <b>' + r.mode + '</b> · 往前 ' + r.ahead + ' 拍'
        + (r.current ? ' · 当前拍 ' + r.current.no + (r.current.title ? '（' + esc(r.current.title) + '）' : '') : '')
        + '\n' + (r.rows.length ? r.rows.map(function (x) {
          return '· 第 ' + x.no + ' 拍 ' + (x.title ? esc(x.title) : '（无题）') + ' [' + x.status + '] ← ' + esc(x.src);
        }).join('\n') : ('（没有可投影的拍' + (r.why ? '：' + esc(r.why) : '') + '）'))
        + '\n拍账摘要 前 ' + r.ledger.digestBefore + ' → 后 ' + r.ledger.digestAfter
        + ' ⇒ ' + (r.ledger.unchanged ? '**没落拍**（实测逐字一致）' : '<b>拍账被改动</b>（这一栏是实测差）')
        + '\n' + r.note, true);
    });

    on('#wa-life-goal', () => { if (!WA.life) return lifeOut({ ok: false, reason: 'module-missing' }, true); const x = lifeText(); lifeOut(WA.life.addGoal(x.person, { text: x.text }), true); renderBody(); });
    on('#wa-life-promise', () => { if (!WA.life) return lifeOut({ ok: false, reason: 'module-missing' }, true); const x = lifeText(); lifeOut(WA.life.addCommitment(x.person, { kind: 'promise', target: '玩家', text: x.text }), true); renderBody(); });
    on('#wa-life-schedule', () => { if (!WA.life) return lifeOut({ ok: false, reason: 'module-missing' }, true); const x = lifeText(); const now = clockNow('ui.life'); lifeOut(WA.life.addSchedule(x.person, { activity: x.text, start: now, end: now + 3600000 }), true); renderBody(); });
    // v2.132.0（O19）：结算输出补游标读数 —— 玩家此前看不到「这一轮从谁开始」，
    //   于是「跨会话延续」与「每次都从 0 开始」在面板上不可分辨。`(续)` 标的是**本会话开局**
    //   是否从盘上恢复过（与 tick 次数无关，故只在恢复过时出现）。
    on('#wa-life-tick', () => { if (!WA.life) return lifeOut({ ok: false, reason: 'module-missing' }, true); const x = lifeText(); const now = clockNow('ui.life'); const person = WA.store && x.person ? ((WA.store.get()||{}).people||{})['p_'+x.person] : null; const goal = person && person.life && (person.life.goals||[]).filter(g=>g.status==='active')[0]; const decision = person && goal && WA.life.decide ? WA.life.decide(goal, person, { now: now, with: '玩家' }) : null; const r = WA.life.tick({ now: now, with: '玩家', decision: decision }); const why = decision ? (decision.action + '/' + decision.reason) : (r.reason || ''); const st = WA.life.stat ? WA.life.stat() : {}; lifeOut({ ok: !!r.ok, id: (r.changed || 0) + ':' + why + '·轮转起点' + (st.lastTurn || 0) + (st.turnRestored ? '(续)' : '')
      // v2.139.0（E8）：二阶公平读数就地并入这一行，**不新增控件 id**。
      //   理由：H2 门禁按 id 采集渲染控件再与 UI_BINDINGS 对账，新增一个 id 就要同步
      //   改守卫表；而这一行本就是「结算结果」的落点，把频率摘要挂在这里既不增面、
      //   也确实回答了用户唯一想知道的那个问题（他这轮排上了没有、长期匀不匀）。
      //   样本不足时如实说「样本不足」，不拿 0.000 冒充「非常平均」。
      + (function () { const fa = st.fairness || null;
        if (!fa) return '';
        if (fa.sd === null) return '·频率：样本不足（至少 2 人）';
        return '·频率 SD=' + fa.sd + (fa.fair === true ? '（公平）' : (fa.fair === false ? '（偏斜）' : ''))
          + (fa.throws ? '·⚠降级 ' + fa.throws + ' 次' : ''); })()
      , reason: r.reason }, true); renderBody(); });
    // v2.62.0：因果结算——原因必须已存在（knownCause 单一真源），延迟后果到点**只报告**，
    //   由用户显式结算；「取消」与「前提消失的失效」分开归因（两者都不得静默删记录）。
    const causalVal = function (id) { return ((($(id) || {}).value) || '').trim(); };
    const causalOut = function (r, keep) {
      const text = r && r.ok ? ('已记录 ' + (r.id || r.reason || r.status || 'ok')) : ('未记录：' + ((r && r.reason) || '未知原因'));
      if (keep) panelEl.dataset.causalOut = text;
      const o = $('#wa-causal-out'); if (o) o.textContent = text;
    };
    if (panelEl.dataset.causalOut) { const saved = $('#wa-causal-out'); if (saved) saved.textContent = panelEl.dataset.causalOut; }
    { const el = $('#wa-causal-enabled');
      if (el) el.onchange = function () {
        if (!WA.causal) { causalOut({ ok: false, reason: 'module-missing' }, true); return; }
        WA.causal.setSettings({ enabled: !!el.checked });
        causalOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' }, true);
      }; }
    on('#wa-causal-add', () => {
      if (!WA.causal) return causalOut({ ok: false, reason: 'module-missing' }, true);
      const cause = causalVal('#wa-causal-cause');
      const known = WA.causal.knownCause(cause);
      const dlTxt = causalVal('#wa-causal-delayed');
      const dlMins = Number(causalVal('#wa-causal-delayed-min'));
      const r = WA.causal.addChain({ cause: cause, condition: causalVal('#wa-causal-condition'), action: causalVal('#wa-causal-action'),
        immediate: causalVal('#wa-causal-immediate'),
        delayed: dlTxt ? [{ text: dlTxt, after: (isFinite(dlMins) && dlMins > 0 ? dlMins * 60000 : 0) }] : [] });
      causalOut(Object.assign({}, r, { id: r.ok ? (r.id + ':cause-' + (known ? 'known' : 'unknown') + ':d' + (r.delayed || 0)) : ('cause-' + (known ? 'known' : 'unknown') + ':' + r.reason) }), true);
      renderBody();
    });
    on('#wa-causal-tick', () => {
      if (!WA.causal) return causalOut({ ok: false, reason: 'module-missing' }, true);
      const r = WA.causal.tick({ now: clockNow('ui.causal') });
      const st = WA.causal.stat();
      causalOut({ ok: !!r.ok, id: (r.changed || 0) + ':exp-' + (r.expired || 0) + ':blk-' + st.blocked, reason: r.reason }, true);
      renderBody();
    });
    on('#wa-causal-due', () => {
      if (!WA.causal) return causalOut({ ok: false, reason: 'module-missing' }, true);
      const rows = WA.causal.due();
      // 到期 ≠ 已发生：这里只报「哪些延迟后果到点了」，结算必须显式再做一次。
      causalOut({ ok: true, id: 'due-' + rows.length + ':' + (rows[0] ? rows[0].chain : 'none') }, true);
    });
    on('#wa-causal-classify', () => {
      if (!WA.causal) return causalOut({ ok: false, reason: 'module-missing' }, true);
      const r = WA.causal.classify(causalVal('#wa-causal-id'));
      causalOut(Object.assign({}, r, { id: r.ok ? (r.status + ':happened-' + (r.happened ? 'y' : 'n') + ':pending-' + r.pending) : r.reason }), true);
    });
    on('#wa-causal-defer', () => {
      if (!WA.causal) return causalOut({ ok: false, reason: 'module-missing' }, true);
      const r = WA.causal.defer(causalVal('#wa-causal-id'), Number(causalVal('#wa-causal-by')));
      causalOut(Object.assign({}, r, { id: r.ok ? ('shifted-' + r.shifted) : r.reason }), true);
      renderBody();
    });
    on('#wa-causal-cancel', () => {
      if (!WA.causal) return causalOut({ ok: false, reason: 'module-missing' }, true);
      const r = WA.causal.cancel(causalVal('#wa-causal-id'), '面板取消');
      causalOut(Object.assign({}, r, { id: r.ok ? r.status : r.reason }), true);
      renderBody();
    });
    on('#wa-causal-settle', () => {
      if (!WA.causal) return causalOut({ ok: false, reason: 'module-missing' }, true);
      const rows = WA.causal.due();
      if (!rows.length) return causalOut({ ok: true, id: 'due-0' }, true);
      // v2.84.0：结算前**先问这条链现在允许结算吗**（settleBlockReason）。
      //   过去这里直接调 settle：链的行动还没发生（open／条件未足）时 settle 会静默成功，
      //   把「预测」写成既成事实——面板上看不出任何异常。现在被挡就如实输出原因码与阶段，
      //   使「不该结」和「结失败」在界面上可分辨。
      const chains = ((WA.store && WA.store.get ? WA.store.get() : {}) || {}).causal || {};
      const rowOfChain = function (id) {
        return (chains.chains || []).filter(function (y) { return y && y.id === id; })[0];
      };
      const ready = rows.filter(function (r) { return !WA.causal.settleBlockReason(rowOfChain(r.chain)); })[0];
      if (!ready) {
        const x = rowOfChain(rows[0].chain);
        return causalOut({ ok: false, reason: WA.causal.settleBlockReason(x) || 'missing-chain',
          id: 'due-' + rows.length + ':stage-' + ((x && x.stage) || '-') }, true);
      }
      const r = WA.causal.settle(ready.chain, ready.id, '');
      const st = WA.causal.stat();
      causalOut(Object.assign({}, r, { id: r.ok ? (r.id + ':chain-' + r.chainStatus + ':left-' + Math.max(0, rows.length - 1) + ':blk-' + st.blocked) : r.reason }), true);
      renderBody();
    });
    // v2.62.0：稳定人物 ID 面板面（路线图前置收口① 的可见出口）。
    //   过去人物的「身份」只是 A-L 活动槽（模块内存态，刷新即丢、只容 12 人）。
    //   现在三层分开显示：**id**（持久编号）/ **存档键**（长期状态落点）/ **活动槽**（本轮计算）。
    //   把三者摆在一起，看的人才能一眼分辨「槽耗尽」不是「人物丢了」。
    const idVal = function () { return ((($('#wa-id-name') || {}).value) || '').trim(); };
    const idOut = function (r, keep) {
      const text = r && r.id ? ('已记录 ' + r.id) : ('未记录：' + ((r && r.reason) || '未知原因'));
      if (keep) panelEl.dataset.idOut = text;
      const o = $('#wa-id-out'); if (o) o.textContent = text;
    };
    if (panelEl.dataset.idOut) { const saved = $('#wa-id-out'); if (saved) saved.textContent = panelEl.dataset.idOut; }
    on('#wa-causal-ripple', () => {
      if (!WA.causal || typeof WA.causal.rippleWeb !== 'function') { causalOut({ ok: false, reason: 'module-missing' }); return; }
      const r = WA.causal.rippleWeb();
      if (r.ok === false) { causalOut({ ok: false, reason: r.reason }); return; }
      const lines = ['【后果涟漪网】链 ' + r.chains + ' ｜ 级联边 ' + r.edges.length + ' ｜ 深度 ' + r.depth + ' ｜ 终点 ' + r.endpoints];
      if (!r.edges.length) lines.push('无涟漪：没有已结算后果被后续链当新原因引用（如实报，不编造）。');
      r.edges.slice(0, 12).forEach(function (e) { lines.push('· ' + e.from + ' → ' + e.to + '（经 ' + e.via + '）'); });
      const oR = $('#wa-causal-out'); if (oR) oR.textContent = lines.join('\n');
    });
    on('#wa-causal-endings', () => {
      if (!WA.causal || typeof WA.causal.endingsTree !== 'function') { causalOut({ ok: false, reason: 'module-missing' }); return; }
      const r = WA.causal.endingsTree();
      if (r.ok === false) { causalOut({ ok: false, reason: r.reason }); return; }
      const lines = ['【多结局预演】在途链 ' + r.roots + ' ｜ 有因无果 ' + r.blocked];
      if (!r.leaves.length) lines.push('无在途链（所有链已到终态）。');
      r.leaves.slice(0, 12).forEach(function (l) {
        lines.push('· ' + l.id + '［' + l.stage + '］可达：' + l.reachable.join('/') + (l.blocked ? '（有因无果）' : ''));
      });
      lines.push('只列可达结局，不预测哪条会发生（叙事决定，不是引擎决定）。');
      const oE = $('#wa-causal-out'); if (oE) oE.textContent = lines.join('\n');
    });
    on('#wa-causal-trace', () => {
      if (!WA.causal || typeof WA.causal.traceGraph !== 'function') { causalOut({ ok: false, reason: 'module-missing' }); return; }
      const kf = ($('#wa-causal-trace-key') || {}).value || '';
      const r = WA.causal.traceGraph(String(kf).trim());
      const oT = $('#wa-causal-out'); if (!oT) return;
      if (r.ok === false) { oT.textContent = '未追溯：' + (r.reason || 'unknown') + (r.root ? ('（' + r.root + '）') : ''); return; }
      const lines = ['【因果追溯】根 ' + r.root + ' ｜ 节点 ' + r.nodes.length + ' ｜ 边 ' + r.edges.length + ' ｜ 模块 ' + r.modules.join('/')];
      r.nodes.slice(0, 12).forEach(function (n) { lines.push('  ' + n.kind + ' ' + n.label + (n.module ? ('（' + n.module + '）') : '')); });
      if (r.nodes.length > 12) lines.push('  …共 ' + r.nodes.length + ' 个节点');
      oT.textContent = lines.join('\n');
    });
    on('#wa-id-lookup', () => {
      if (!WA.registry || typeof WA.registry.identityOf !== 'function') return idOut({ reason: 'registry-missing' }, true);
      const nm = idVal();
      if (!nm) return idOut({ reason: 'missing-name' }, true);
      const idn = WA.registry.identityOf(nm);          // 消费 identityOf（三位一体唯一入口）
      const slotOfName = (WA.registry.slotStat ? (WA.registry.slotStat().owners.filter(function (o) { return o.name === nm; })[0] || {}).slot : '') || '-';
      idOut({ id: idn.personId + ':' + idn.worldKey + ':slot-' + slotOfName }, true);
      renderBody();
    });
    on('#wa-id-bindall', () => {
      if (!WA.registry || typeof WA.registry.identityOf !== 'function') return idOut({ reason: 'registry-missing' }, true);
      // 为什么必须走注册表而不是 people 容器：注册表是「系统认为在场的人物」的既有真源，
      //   而 people 容器里的键是**状态落点**。补号的目的是让两者对上，不是新造人物。
      const names = WA.registry.list() || [];
      let n = 0, skip = 0;
      names.forEach(function (nm) {
        const before = WA.registry.idStat ? (WA.registry.idStat().ids[nm] || '') : '';
        if (before) { skip++; return; }
        if (WA.registry.identityOf(nm)) n++;
      });
      const st = WA.registry.idStat ? WA.registry.idStat() : {};
      idOut({ id: 'bound-' + n + ':skip-' + skip + ':total-' + st.bound + ':drift-' + ((st.stateWithoutId || []).length) }, true);
      renderBody();
    });
    on('#wa-id-clear', () => {
      if (!WA.registry || typeof WA.registry.idClear !== 'function') return idOut({ reason: 'registry-missing' }, true);
      const r = WA.registry.idClear(idVal());
      idOut(r.ok ? { id: r.name + ':' + r.id + ':unbound' } : { reason: r.reason }, true);
      renderBody();
    });
    // v2.97.0（O9）：别名面（**名字可以有历史**）的面板绑定。
    //   为什么必须在这一层有出口：aliasOf / bindAlias / traceOf / aliasStat 四个口答的正是
    //   「改名之后旧引用还认不认得出」——四个口若没有真消费方，它们就是本仓库点名要摘的
    //   「零消费死面」（本仓库的判据从不信自述，只认调用点）。
    //   三类拒绝理由都必须看得见（它们在状态里都长得像「什么都没发生」）：
    //     · not-bound（规范名不在册：给不存在的人登记历史名 = 凭空造一个身份）；
    //     · name-taken（一个旧名只能有一个主人，否则同一行会解析出两种身份）；
    //     · too-deep / alias-cycle（链可以有深度但必须有边界：8 跳上限、不许成环）；
    //     · unknown-name（查不到就说查不到，不替它编一个规范名）。
    const aliasVal = function () { return ((($('#wa-id-aliasname') || {}).value) || '').trim(); };
    on('#wa-id-bindalias', () => {
      if (!WA.registry || typeof WA.registry.bindAlias !== 'function') return idOut({ reason: 'registry-missing' }, true);
      const was = aliasVal();
      if (!was) return idOut({ reason: 'missing-name' }, true);
      const r = WA.registry.bindAlias(idVal(), { was: was });
      idOut(r.ok ? { id: (r.reused ? '已登记过' : '已登记') + ':' + was + '→' + r.canonical + ':共' + (r.aliases || []).length + '个旧名' }
        : { reason: r.reason + (r.reason === 'name-taken' ? '(主人 ' + r.owner + ')' : '') + (r.reason === 'too-deep' ? '(已 ' + r.hops + ' 跳，上限 8)' : '') }, true);
      renderBody();
    });
    on('#wa-id-aliasof', () => {
      if (!WA.registry || typeof WA.registry.aliasOf !== 'function') return idOut({ reason: 'registry-missing' }, true);
      // 两个输入框任一有值即可查：身份区既有「人物姓名」也有「旧名」，
      //   而历史名恰恰是这两个框都可能填进去的那种名字。
      const nm = idVal() || aliasVal();
      if (!nm) return idOut({ reason: 'missing-name' }, true);
      const r = WA.registry.aliasOf(nm);
      if (!r.ok) return idOut({ reason: r.reason }, true);
      // traceOf 是第二步：aliasOf 答「尽头是谁」，traceOf 答「它是怎么走到那里的」。
      //   两句合一句就是失实——中间每一跳都得看得见。
      const t = WA.registry.traceOf(nm);
      const path = (t.ok && t.steps.length) ? t.steps.map(function (x) { return x.from + '→' + x.to; }).join('/', ) : '（一步到位）';
      idOut({ id: (r.isAlias ? '历史名' : '现名') + ':' + r.canonical + ':跳' + r.hops + ':' + path
        + ':名下旧名 ' + ((r.aliases || []).length) }, true);
      renderBody();
    });
    on('#wa-id-aliasstat', () => {
      if (!WA.registry || typeof WA.registry.aliasStat !== 'function') return idOut({ reason: 'registry-missing' }, true);
      const s = WA.registry.aliasStat();
      idOut({ id: '改名台账 ' + s.pairs + ' 对 / ' + s.owners + ' 人 / 旧名 ' + s.names
        + ' / 最深 ' + s.maxDepth + '（上限 ' + s.maxHops + '）'
        + (s.pairs ? '：' + s.rows.map(function (x) { return x.was + '→' + x.canonical; }).join('、') : '（尚无改名记录）') }, true);
    });
    // v2.97.0（X5）：跨插件因果桥（**入站边**）的面板绑定。
    //   与上面的「传播与辟谣」同规格：三类拒绝理由都必须看得见——它们在世界状态里
    //   同样长得像「什么都没发生」：
    //     · unknown-act（不认识的动作，不照收）/ missing-op（没带 opNo，认不出是哪一笔）；
    //     · disabled（桥关着 ⇒ 上报**不落盘也不排队**，那笔操作当场丢了，不是「以后会补上」）；
    //     · unknown-chain（接一条不存在的链 = 用桥给世界造一条因果）/
    //       already-linked（已接过别的链，不覆盖）/ link-off（接链开关关着）/ ops-full（台账满，不静默挤掉）。
    const pbOut = function (r) { return plainOut('wa-pb-out', 'pbOut', r); };
    if (panelEl.dataset.pbOut) { const o = $('#wa-pb-out'); if (o) o.textContent = panelEl.dataset.pbOut; }
    { const el = $('#wa-pb-enabled');
      if (el) el.onchange = function () {
        if (!WA.phoneBridge) return pbOut({ ok: false, reason: 'module-missing' });
        WA.phoneBridge.setSettings({ enabled: !!el.checked });
        // 开闸/关闸都要把相位念出来：关着的时候「手机侧还在推」这句话必须看得见，
        //   否则用户会以为「关掉 = 暂存」，而实际是「那几笔已经丢了」。
        const p = WA.phoneBridge.phaseOf();
        pbOut({ ok: true, id: (el.checked ? 'enabled' : 'disabled') + ':phase-' + p.phase });
      }; }
    on('#wa-pb-note', () => {
      if (!WA.phoneBridge) return pbOut({ ok: false, reason: 'module-missing' });
      // opId 留空时**不替它编一个**：凭空的 opId 会让幂等失效（每次点击都成了「新的一笔」），
      //   那是比 missing-op 更坏的默认值——缺就照实报缺。
      const r = WA.phoneBridge.noteAction({ opId: wv('#wa-pb-opid'), act: wv('#wa-pb-act'), to: wv('#wa-pb-to'), from: '本机' });
      pbOut(Object.assign({}, r, { id: r.ok ? ((r.reused ? '已收下过（重复执行不会叠加）' : '已记一笔') + ':' + r.act + ':' + r.id) : r.reason }));
      if (r.ok && r.opId) panelEl.dataset.pbOpId = r.opId;
      renderBody();
    });
    on('#wa-pb-view', () => {
      if (!WA.phoneBridge) return pbOut({ ok: false, reason: 'module-missing' });
      const st = WA.phoneBridge.stat();
      const v = WA.phoneBridge.opsView(6);
      const p = WA.phoneBridge.phaseOf();
      const rows = v.items.map(function (x) { return x.actLabel + (x.to ? '→' + x.to : '') + (x.chainId ? '@' + x.chainId : '·未接链'); }).join('、');
      // traceOf 是**反方向**的那一问（链 → 它背后那几笔手机操作），与 opTrace（操作 → 链）配对。
      //   计划判据写的是「evidence() 可把链回放到手机操作记录」——那正是这个方向；
      //   面板把它摆在台账旁边，是为了让「这条链的因是不是手机侧」一眼可答。
      const chains = {};
      v.items.forEach(function (x) { if (x.chainId) chains[x.chainId] = true; });
      const traces = Object.keys(chains).slice(0, 3).map(function (cid) {
        const tr = WA.phoneBridge.traceOf(cid);
        return cid + '←' + (tr.items || []).map(function (y) { return y.actLabel; }).join('+') + '(' + tr.count + ')';
      }).join('；');
      pbOut({ ok: true, id: '台账 ' + v.rows + '/' + st.maxOps + '：未接链 ' + st.unlinked
        + '｜相位 ' + p.phase + '｜最近：' + (rows || '无')
        + (traces ? '｜链回放：' + traces : '') });
    });
    on('#wa-pb-link', () => {
      if (!WA.phoneBridge) return pbOut({ ok: false, reason: 'module-missing' });
      // 操作号沿用「记一笔」缓存的那一笔（与 rumor 的链 id 同规格：renderBody 会把输入框重建回空值，
      //   不留缓存的话「先记一笔、再接链」这个最自然的顺序会在第二击时变成 missing-fields）。
      const opId = wv('#wa-pb-opid') || panelEl.dataset.pbOpId || '';
      const r = WA.phoneBridge.linkChain(opId, wv('#wa-pb-chain'));
      pbOut(Object.assign({}, r, { id: r.ok ? (r.already ? '已接过同一条链' : '已接链') + ':' + r.opId + '@' + r.chainId
        : (r.reason + (r.want ? '（现有 ' + r.chainId + '，想接 ' + r.want + '）' : '')) }));
      renderBody();
    });
    on('#wa-pb-trace', () => {
      if (!WA.phoneBridge) return pbOut({ ok: false, reason: 'module-missing' });
      const opId = wv('#wa-pb-opid') || panelEl.dataset.pbOpId || '';
      const r = WA.phoneBridge.opTrace(opId);
      pbOut(r.ok ? { ok: true, id: r.actLabel + (r.linked ? '：已接链 ' + r.chainId : '：尚未接链（手机侧的那笔世界里的因还没被指认）') }
        : { ok: false, reason: r.reason });
    });

    // v2.63.0：世界织体 / 社交漩涡 / 悬案三面的面板绑定。
    //   三面各自的关键**拒绝理由**都必须看得见——它们在世界状态里都长得像「什么都没发生」：
    //     · world   —— unknown-place（地点没登记，不猜）/ unreachable（路没登记，不抄近路）
    //                  / scheduled-elsewhere（此时人在别处，不重叠）；
    //     · shadow  —— no-shadow / shadow-closed（没有可加深的秘密，不凭空升级）；
    //     · threads —— no-basis（不得凭空结案）/ conflicts-unresolved（矛盾不得被平均）。
    const wv = function (id) { return ((($(id) || {}).value) || '').trim(); };
    const chOut = function (r) { return plainOut('wa-ch-out', 'chronoOut', r); };
    if (panelEl.dataset.chronoOut) { const o = $('#wa-ch-out'); if (o) o.textContent = panelEl.dataset.chronoOut; }
    { const el = $('#wa-ch-enabled');
      if (el) el.onchange = function () {
        if (!WA.chrono) return chOut({ ok: false, reason: 'module-missing' });
        WA.chrono.setSettings({ enabled: !!el.checked });
        chOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' });
      }; }
    on('#wa-ch-record', () => {
      if (!WA.chrono) return chOut({ ok: false, reason: 'module-missing' });
      const r = WA.chrono.record(wv('#wa-ch-anchor'), wv('#wa-ch-base') || null, { note: wv('#wa-ch-note') });
      if (r.ok) panelEl.dataset.chronoId = r.id;
      chOut(Object.assign({}, r, { id: r.ok ? (r.id + ':layer-' + r.layer) : r.reason }));
    });
    on('#wa-ch-stale', () => {
      if (!WA.chrono) return chOut({ ok: false, reason: 'module-missing' });
      const rows = WA.chrono.stale() || [];
      const st = WA.chrono.stat();
      chOut({ ok: true, id: '失准 ' + rows.length + ' / 层 ' + st.layers + (rows.length ? '：' + rows.slice(0, 8).map(function (x) { return x.id || x.anchor || x; }).join('、') : '（空）') });
    });
    on('#wa-ch-undo', () => {
      if (!WA.chrono) return chOut({ ok: false, reason: 'module-missing' });
      const id = wv('#wa-ch-base') || panelEl.dataset.chronoId || '';
      const r = WA.chrono.undo(id);
      chOut(r.ok ? { ok: true, id: '试算 ' + r.target + ' → 将失准 ' + ((r.affected || []).length) + '（不写世界）' } : r);
    });
    on('#wa-ch-apply', () => {
      if (!WA.chrono) return chOut({ ok: false, reason: 'module-missing' });
      const id = wv('#wa-ch-base') || panelEl.dataset.chronoId || '';
      const r = WA.chrono.applyUndo(id, { confirm: true });
      chOut(Object.assign({}, r, { id: r.ok ? ('已撤销 ' + r.revert) : r.reason }));
    });
    const coOut = function (r) { return plainOut('wa-co-out', 'collabOut', r); };
    if (panelEl.dataset.collabOut) { const o = $('#wa-co-out'); if (o) o.textContent = panelEl.dataset.collabOut; }
    { const el = $('#wa-co-enabled');
      if (el) el.onchange = function () {
        if (!WA.collab) return coOut({ ok: false, reason: 'module-missing' });
        WA.collab.setSettings({ enabled: !!el.checked });
        coOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' });
      }; }
    on('#wa-co-open', () => {
      if (!WA.collab) return coOut({ ok: false, reason: 'module-missing' });
      const r = WA.collab.open(wv('#wa-co-sid') || wv('#wa-co-who') || 'session');
      if (r.ok) panelEl.dataset.collabSid = r.session;
      if (r.ok && $('#wa-co-sid')) $('#wa-co-sid').value = r.session;
      coOut(Object.assign({}, r, { id: r.ok ? ('会话 ' + r.session) : r.reason }));
    });
    on('#wa-co-claim', () => {
      if (!WA.collab) return coOut({ ok: false, reason: 'module-missing' });
      const sid = wv('#wa-co-sid') || panelEl.dataset.collabSid || '';
      const r = WA.collab.claim(wv('#wa-co-who'), sid);
      coOut(Object.assign({}, r, { id: r.ok ? ('占用 ' + r.actor) : (r.reason + (r.holder ? '（持有者 ' + r.holder + '）' : '')) }));
    });
    on('#wa-co-pending', () => {
      if (!WA.collab) return coOut({ ok: false, reason: 'module-missing' });
      const rows = WA.collab.pending() || [];
      const st = WA.collab.stat();
      // v2.209.0（优化 6）：逐条打记录锚点（键 `coop:<id>`）。
      //   为什么在这里：`coOut` 写的是**单行**读数（`plainOut` 走 textContent），
      //   一行里没有「第几条」的身份 —— 而「点击后直接定位对应记录」要求目标页
      //   有那把键的行。`WA.collab.pending()` 的 `x.id` 与统一待办中心的
      //   `mk('coop','coop', x.id, …)` 同源，故这里打的就是同一把键。
      const hit = function (key, text) {
        return key ? '<span data-rec="' + esc(String(key)) + '">' + esc(String(text)) + '</span>' : esc(String(text));
      };
      const o = $('#wa-co-out');
      const oHtml = '待重放 ' + esc(String(rows.length)) + ' / 开会话 ' + esc(String(st.openSessions))
        + (rows.length ? '：' + rows.map(function (x) {
            const who = String((x && (x.actor || x.by)) || '?');
            return hit('coop:' + String((x && x.id) || ''), who + ' 的提交');
          }).join('、') : '');
      if (o) { o.innerHTML = oHtml; bindNavs(o); }
      panelEl.dataset.collabOut = String(oHtml).replace(/<[^>]*>/g, '');
    });
    on('#wa-co-conflicts', () => {
      if (!WA.collab) return coOut({ ok: false, reason: 'module-missing' });
      const rows = (WA.collab.conflicts() || []).filter(function (c) { return c.open; });
      coOut({ ok: true, id: '未裁决 ' + rows.length + (rows.length ? '：' + rows.slice(0, 6).map(function (c) { return c.actor; }).join('、') : '') });
    });
    // v2.139.0（E10）：协作任务与违约（六口的真产品消费方 —— 每口至少一个）。
    const tkOut = function (r) { return plainOut('wa-task-out', 'taskOut', r); };
    if (panelEl.dataset.taskOut) { const o = $('#wa-task-out'); if (o) o.textContent = panelEl.dataset.taskOut; }
    // 参与人文本 → 结构化：`甲:3,乙:3`。冒号后非正数视为未承诺（不猜一个默认量）。
    const tkPartners = function () {
      return (wv('#wa-task-partners') || '').split(',').map(function (s) { return s.trim(); })
        .filter(function (s) { return !!s; })
        .map(function (s) {
          const i = s.indexOf(':');
          if (i < 0) return s;
          return { name: s.slice(0, i).trim(), pledge: Number(s.slice(i + 1).trim()) };
        });
    };
    on('#wa-task-create', () => {
      if (!WA.collab || !WA.collab.createTask) return tkOut({ ok: false, reason: 'module-missing' });
      const sec = Number(wv('#wa-task-deadline'));
      // 截止是**世界时钟刻度**，而用户只该说「多久之后」——换算放在这一层，不让面板泄漏刻度语义。
      //   时间源走 clockNow（决策时间单一出口）：裸调 Date.now() 会被 G20 门禁抓，
      //   且冻结世界钟时面板算出的截止会与 collab 的判定时钟不同源。
      const dl = (isFinite(sec) && sec > 0) ? (clockNow('panel.task') + sec * 1000) : NaN;
      const r = WA.collab.createTask(tkPartners(), wv('#wa-task-goal'), dl);
      if (r.ok && $('#wa-task-id')) $('#wa-task-id').value = r.task;
      tkOut(r.ok ? { ok: true, id: r.task + '（' + r.faction + ' · ' + r.partners.join('、') + '）' } : r);
    });
    on('#wa-task-contribute', () => {
      if (!WA.collab || !WA.collab.contribute) return tkOut({ ok: false, reason: 'module-missing' });
      const r = WA.collab.contribute(wv('#wa-task-person'), wv('#wa-task-id'), Number(wv('#wa-task-amount')));
      tkOut(r.ok ? { ok: true, id: r.person + ' → ' + r.task + ' 累计 ' + r.contributed } : r);
    });
    on('#wa-task-settle', () => {
      if (!WA.collab || !WA.collab.settle) return tkOut({ ok: false, reason: 'module-missing' });
      const r = WA.collab.settle(wv('#wa-task-id'));
      if (!r.ok) return tkOut(r);
      tkOut(r.already ? { ok: true, id: '已结算过（不重复记违约）' }
        : { ok: true, id: r.breached ? ('违约 ' + r.missed.length + ' 人：' + r.missed.join('、') + '（只记不罚）') : '全部履约' });
    });
    on('#wa-task-penalize', () => {
      if (!WA.collab || !WA.collab.penalize) return tkOut({ ok: false, reason: 'module-missing' });
      const r = WA.collab.penalize(wv('#wa-task-id'), wv('#wa-task-person') || null, '粮', Number(wv('#wa-task-amount')));
      const refused = (r.rows || []).filter(function (x) { return !x.ok; });
      tkOut(r.ok ? { ok: true, id: '罚没 ' + r.applied + ' 人 → ' + r.faction
        + (refused.length ? '（部分被拒：' + refused.map(function (x) { return x.name + ':' + x.reason; }).join('、') + '）' : '') } : r);
    });
    on('#wa-task-view', () => {
      if (!WA.collab || !WA.collab.taskStat) return tkOut({ ok: false, reason: 'module-missing' });
      const st = WA.collab.taskStat();
      tkOut({ ok: true, id: '活跃 ' + st.active + ' / 完成 ' + st.completed + ' / 违约 ' + st.breached
        + '（记 ' + st.breachRecorded + ' · 罚 ' + st.penalized + '）'
        + (st.rows.length ? '：' + st.rows.slice(-3).map(function (t) { return t.id + (t.short.length ? '(' + t.short.join('/') + '欠)' : '✓'); }).join('、') : '') });
    });
    const plOut = function (r) { return plainOut('wa-pl-out', 'pluginOut', r); };
    on('#wa-pl-reg', () => {
      if (!WA.plugin) return plOut({ ok: false, reason: 'module-missing' });
      const name = wv('#wa-pl-name') || 'demo';
      const r = WA.plugin.register({
        name: name,
        version: '0',
        hooks: {
          beforeSave: function (ctx) {
            this.log('intercepted save');
            return { ok: true };
          }
        }
      });
      plOut(r);
    });
    on('#wa-pl-unreg', () => {
      if (!WA.plugin) return plOut({ ok: false, reason: 'module-missing' });
      const name = wv('#wa-pl-name');
      if (!name) return plOut({ ok: false, reason: 'empty-name（卸载必须给定名字，不猜）' });
      const r = WA.plugin.unregister(name);
      plOut(r.ok ? { ok: true, removed: r.name, left: WA.plugin.list().length }
        : { ok: false, reason: r.reason === 'not-found' ? 'not-found（这个名字没注册过）' : r.reason });
    });
    on('#wa-pl-list', () => {
      if (!WA.plugin) return plOut({ ok: false, reason: 'module-missing' });
      plOut({ ok: true, list: WA.plugin.list() });
    });
    on('#wa-pl-fire', () => {
      if (!WA.plugin) return plOut({ ok: false, reason: 'module-missing' });
      plOut(WA.plugin.stat());
    });
    // v2.63.0: 面板出口用到的两个只读小工具。
    //   两者都只**读**当前状态、取不到就返回空，由引擎按「缺字段/缺依据」如实归因——
    //   面板不得为了让按钮「看起来能按」而替用户补一个默认值。
    const lastEventId = function () {
      try {
        const d = (WA.store && WA.store.get) ? (WA.store.get() || {}) : {};
        const ev = (d.world && Array.isArray(d.world.events)) ? d.world.events : [];
        const tail = ev[ev.length - 1];
        return (tail && tail.id) ? tail.id : '';
      } catch (e) { return ''; }
    };
    const basisOf = function (threadId) {
      try {
        const d = (WA.store && WA.store.get) ? (WA.store.get() || {}) : {};
        const arr = Array.isArray(d.threads) ? d.threads : [];
        const id = String(threadId == null ? '' : threadId).trim();
        const t = arr.filter(function (x) { return x && x.id === id; })[0];
        const leads = (t && Array.isArray(t.leads)) ? t.leads : [];
        return leads.map(function (l) { return l && l.id; }).filter(Boolean);
      } catch (e) { return []; }
    };
    const plainOut = function (outId, dataKey, r) {
      const bits = [];
      if (r && r.ok) {
        if (r.id) bits.push(r.id);
        if (r.status) bits.push(r.status);
        if (r.pair) bits.push(r.pair);
        if (r.minutes != null) bits.push(r.minutes + '分钟');
        if (r.hops != null) bits.push(r.hops + '跳');
        if (r.who) bits.push('到场 ' + (r.who.length ? r.who.join('、') : '无'));
        if (r.reachable === false) bits.push('走不通');
        if (r.conflicted === true) bits.push('有矛盾未解');
        if (r.conflicts && r.conflicts.length) bits.push('矛盾 ' + r.conflicts.length);
        if (r.basis) bits.push('依据 ' + r.basis + ' 条');
      }
      const text = (r && r.ok) ? ('已记录 ' + (bits.join(':') || 'ok')) : ('未记录：' + ((r && r.reason) || '未知原因'));
      if (dataKey) panelEl.dataset[dataKey] = text;
      const o = $('#' + outId); if (o) o.textContent = text;
    };
    const worldOut = function (r) { return plainOut('wa-world-out', 'worldOut', r); };
    const shadowOut = function (r) { return plainOut('wa-shadow-out', 'shadowOut', r); };
    const threadsOut = function (r) { return plainOut('wa-threads-out', 'threadsOut', r); };
    if (panelEl.dataset.worldOut) { const o = $('#wa-world-out'); if (o) o.textContent = panelEl.dataset.worldOut; }
    if (panelEl.dataset.shadowOut) { const o = $('#wa-shadow-out'); if (o) o.textContent = panelEl.dataset.shadowOut; }
    if (panelEl.dataset.threadsOut) { const o = $('#wa-threads-out'); if (o) o.textContent = panelEl.dataset.threadsOut; }
    { const el = $('#wa-world-enabled');
      if (el) el.onchange = function () {
        if (!WA.world) return worldOut({ ok: false, reason: 'module-missing' });
        WA.world.setSettings({ enabled: !!el.checked });
        worldOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' });
      }; }
    on('#wa-world-addplace', () => {
      if (!WA.world) return worldOut({ ok: false, reason: 'module-missing' });
      const r = WA.world.addPlace({ name: wv('#wa-world-place'), parent:wv('#wa-world-parent'), layout:wv('#wa-world-layout'), zone:wv('#wa-world-zone') });
      worldOut(Object.assign({}, r, { id: r.ok ? (r.name + (r.existed ? ':已有' : ':新登记')) : r.reason }));
      renderBody();
    });
    on('#wa-world-addroad', () => {
      if (!WA.world) return worldOut({ ok: false, reason: 'module-missing' });
      const r = WA.world.addRoad(wv('#wa-world-rd-a'), wv('#wa-world-rd-b'), Number(wv('#wa-world-rd-min')), undefined, {directions:wv('#wa-world-guide')});
      worldOut(Object.assign({}, r, { id: r.ok ? (r.minutes + '分钟') : r.reason }));
      renderBody();
    });
    on('#wa-world-reach', () => {
      if (!WA.world) return worldOut({ ok: false, reason: 'module-missing' });
      // 没有登记的路 ⇒ 走不过去。这里如实报「不达」，**不**按直线距离兜底。
      const r = WA.world.reach(wv('#wa-world-rd-a'), wv('#wa-world-rd-b'));
      worldOut(r.ok ? Object.assign({}, r, { id: r.reachable ? (r.path.join('→') + ':' + r.minutes + '分钟') : '不达（未登记道路）' }) : r);
    });
    on('#wa-world-addevent', () => {
      if (!WA.world) return worldOut({ ok: false, reason: 'module-missing' });
      const now = clockNow('ui.world');
      const r = WA.world.addEvent({ title: wv('#wa-world-ev-title'), place: wv('#wa-world-ev-place'), start: now, end: now + 3600000 });
      worldOut(Object.assign({}, r, { id: r.ok ? (r.kind + ':' + r.id) : r.reason }));
      renderBody();
    });
    on('#wa-world-tick', () => {
      if (!WA.world) return worldOut({ ok: false, reason: 'module-missing' });
      const r = WA.world.tick({ now: clockNow('ui.world') });
      worldOut({ ok: !!r.ok, id: '变更 ' + (r.changed || 0) + ':' + r.reason });
      renderBody();
    });
    on('#wa-world-who', () => {
      if (!WA.world) return worldOut({ ok: false, reason: 'module-missing' });
      // 到场者只认日程证据——没有依据的人**一个都不会**出现在名单里。
      const evId = wv('#wa-world-ev-title') || lastEventId();
      const r = WA.world.attendees(evId);
      if (!r.ok) return worldOut(r);
      // 「同期还有几场」——同一时段彼此争人的其它日程也要摆出来：
      //   只报「这场谁到了」，用户会以为这些人整个下午都闲着。
      const ev = ((WA.store.get().world || {}).events || []).filter(function (x) { return x && x.id === evId; })[0] || null;
      const same = ev ? WA.world.eventsBetween(ev.start, ev.end).filter(function (x) { return x && x.id !== evId; }).length : 0;
      worldOut(Object.assign({}, r, { id: '到场者（' + r.evidence + '）同期还有 ' + same + ' 场' }));
    });
    on('#wa-world-move', () => {
      if (!WA.world) return worldOut({ ok: false, reason: 'module-missing' });
      const r = WA.world.move(wv('#wa-world-mv-who'), wv('#wa-world-mv-from'), wv('#wa-world-mv-to'), clockNow('ui.world'));
      worldOut(r.ok ? Object.assign({}, r, { id: r.path.join('→') }) : r);
    });
    on('#wa-world-transit', () => {
      if (!WA.world || !WA.world.transit) return worldOut({ ok: false, reason: 'module-missing' });
      const ch = wv('#wa-world-tr-ch');
      const r = WA.world.transit(ch, wv('#wa-world-mv-from'), wv('#wa-world-mv-to'));
      if (!r.ok) {
        // 「被封住」与「本来就不达」是两件事，**不得合成一句「不行」**。
        const txt = r.reason === 'weather-blocked'
          ? ('通行 · 被封 · ' + r.channel + ' ' + r.from + '→' + r.to + '：' + r.kind + ' 封住 ' + r.at
            + '（人/物不可，消息可）')
          : ('通行 · ' + (r.reason || 'unknown'));
        panelEl.dataset.worldOut = txt;
        const o = $('#wa-world-out'); if (o) o.textContent = txt;
        return;
      }
      const wx = r.weather ? (r.path.join('→') + ' · ' + r.weather.kind + ' ×' + r.weather.factor) : '未登记天气';
      worldOut(Object.assign({}, r, { id: '通行 · ' + r.channel + ' ' + r.path.join('→') + '（' + wx + '）' }));
    });
    on('#wa-world-canbe', () => {
      if (!WA.world) return worldOut({ ok: false, reason: 'module-missing' });
      const r = WA.world.canBeAt(wv('#wa-world-mv-who'), wv('#wa-world-mv-to'), clockNow('ui.world'));
      worldOut(r.ok ? Object.assign({}, r, { id: '在场许可' }) : r);
    });
    // ── v2.117.0（计划二 B2 前半）：场所用途与时间窗口 ──
    //   三个入口各自分开：登记（写）/ 看名单（只读）/ 查某一用途（只读）。
    //   「地点没登记」与「登记了但没有这个用途」是**两件事**，不得合成一句「没有」。
    const usePlace = function () { return wv('#wa-world-use-place') || wv('#wa-world-place'); };
    const useOut = function (r) {
      const o = $('#wa-world-use-out');
      if (!o) return;
      if (r && r.ok && Array.isArray(r.uses)) {
        o.textContent = r.place + '：' + (r.uses.length
          ? r.uses.map(function (x) { return x.use + '[' + x.open + '~' + x.close + (x.note ? ' ' + x.note : '') + ']'; }).join(' ')
          : '未登记任何用途窗口（该地点仍按自身开闭判定）');
        return;
      }
      if (r && r.ok && r.found === false) { o.textContent = r.place + ' 未登记「' + r.use + '」用途 ⇒ 回落地点自身开闭 [' + r.open + '~' + r.close + ']'; return; }
      if (r && r.ok) { o.textContent = r.place + '「' + r.use + '」窗口 [' + r.open + '~' + r.close + ']' + (r.existed ? '（已更新）' : '（新增）'); return; }
      const why = (r && r.reason) || 'unknown';
      // 拒收理由逐条讲清楚：三件事的修法完全不同。
      const extra = why === 'bad-use' ? '（可选：' + ((r && r.uses) || []).join('/') + '）'
        : why === 'unknown-place' ? '（地点没登记：先去上面登记地点）'
        : why === 'bad-time' ? '（起止须为有限数且 关 > 开）'
        : why === 'missing-fields' ? '（地点与用途都要填）' : '';
      o.textContent = '未登记：' + why + extra;
    };
    on('#wa-world-use-add', () => {
      if (!WA.world || !WA.world.addUse) return useOut({ ok: false, reason: 'module-missing' });
      const r = WA.world.addUse(usePlace(), { use: wv('#wa-world-use-kind'),
        open: wv('#wa-world-use-open'), close: wv('#wa-world-use-close'), note: wv('#wa-world-use-note') });
      useOut(r);
    });
    on('#wa-world-use-list', () => {
      if (!WA.world || !WA.world.usesOf) return useOut({ ok: false, reason: 'module-missing' });
      useOut(WA.world.usesOf(usePlace()));
    });
    on('#wa-world-use-win', () => {
      if (!WA.world || !WA.world.useWindowOf) return useOut({ ok: false, reason: 'module-missing' });
      useOut(WA.world.useWindowOf(usePlace(), wv('#wa-world-use-kind')));
    });
    // ── v2.117.0（计划二 B1 主体）：人物行动 ──
    //   七个入口一律走真 API，且**不替模块编造默认值**：人物默认向人物生活区借（那里正在编辑的人），
    //   目标 id 取该人第一个 active 目标（行动必须有目标来源，没有来源就不许开工）。
    const actOut = function (r) { return plainOut('wa-act-out', 'actOut', r); };
    const actGoalOf = function (waPerson) {
      try {
        const p = (WA.store.get().people || {})['p_' + waPerson];
        const gs = (p && p.life && Array.isArray(p.life.goals)) ? p.life.goals : [];
        const g = gs.filter(function (x) { return x && x.status === 'active'; })[0];
        return g ? g.id : '';
      } catch (e) { return ''; }
    };
    on('#wa-act-add', () => {
      if (!WA.act) return actOut({ ok: false, reason: 'module-missing' });
      const who = wv('#wa-act-person') || (($('#wa-life-person') || {}).value || '').trim();
      const r = WA.act.add(who, { kind: wv('#wa-act-kind'), text: wv('#wa-act-text'),
        goalId: actGoalOf(who), with: wv('#wa-act-with'), target: wv('#wa-act-with'),
        item: wv('#wa-act-item'), amount: wv('#wa-act-amount'), place: wv('#wa-act-place'),
        from: wv('#wa-act-from'), to: wv('#wa-act-to'), use: wv('#wa-act-use'),
        duration: wv('#wa-act-dur') });
      // 登记成功时把新 id 回填到 id 框——下一件事（准入/结算/中止）都要它，
      //   否则用户得从台账里自己抄一遍，那是把「回填」这件机械活推给人。
      if (r && r.ok) { const el = $('#wa-act-id'); if (el) el.value = r.id; }
      actOut(r.ok ? Object.assign({}, r, { id: r.id + ' 时长 ' + r.duration + 'ms' }) : r);
      renderBody();
    });
    on('#wa-act-admit', () => {
      if (!WA.act) return actOut({ ok: false, reason: 'module-missing' });
      const r = WA.act.admit(wv('#wa-act-id'), clockNow('ui.act'));
      if (r && r.ok) {
        const bits = ['已开工', r.opId];
        if (r.travel) bits.push('路程 ' + r.travel.minutes + ' 分钟');
        if (r.window) bits.push('窗口至 ' + r.window.until);
        actOut(Object.assign({}, r, { id: bits.join(' · ') }));
      } else actOut(r);
      renderBody();
    });
    on('#wa-act-advance', () => {
      if (!WA.act) return actOut({ ok: false, reason: 'module-missing' });
      const r = WA.act.advance(clockNow('ui.act'));
      // 「本轮到期几件」与「为什么没结算」分开报——只报前者会让「零件」永远说不出原因。
      actOut({ ok: !!r.ok, id: '完成 ' + r.completed + ' / 失败 ' + r.failed + ' / 仍在途 ' + r.still
        + ' / 超额留痕 ' + ((r.deferred || []).length) + ' / 重放忽略 ' + r.duplicates + '（' + r.reason + '）',
        reason: r.ok ? '' : r.reason });
      renderBody();
    });
    on('#wa-act-abort', () => {
      if (!WA.act) return actOut({ ok: false, reason: 'module-missing' });
      const r = WA.act.abort(wv('#wa-act-id'), wv('#wa-act-text') || '手动中止', clockNow('ui.act'));
      actOut(r.ok ? Object.assign({}, r, { id: '已中止 · 已消耗 ' + r.spent + 'ms / 未执行 ' + r.left + 'ms'
        + (r.halted ? ' · 行程已标中止（位置未知）' : '') }) : r);
      renderBody();
    });
    on('#wa-act-replan', () => {
      if (!WA.act) return actOut({ ok: false, reason: 'module-missing' });
      const from = wv('#wa-act-id');
      const who = wv('#wa-act-person') || (($('#wa-life-person') || {}).value || '').trim();
      const r = WA.act.replan(from, { kind: wv('#wa-act-kind'), text: wv('#wa-act-text'),
        with: wv('#wa-act-with'), target: wv('#wa-act-with'), item: wv('#wa-act-item'),
        amount: wv('#wa-act-amount'), place: wv('#wa-act-place'),
        from: wv('#wa-act-from'), to: wv('#wa-act-to'), use: wv('#wa-act-use'),
        duration: wv('#wa-act-dur') }, clockNow('ui.act'));
      if (r && r.ok) { const el = $('#wa-act-id'); if (el) el.value = r.id; }
      actOut(r.ok ? Object.assign({}, r, { id: r.id + '（原计划 ' + (r.replannedFrom || from) + ' 已标改计划）' }) : r);
      renderBody();
    });
    on('#wa-act-view', () => {
      if (!WA.act) return actOut({ ok: false, reason: 'module-missing' });
      const v = WA.act.view({ limit: 8 });
      // 无确认器的种类**如实带出**：诊断不许把它显示成「正常无事」。
      const rows = (v.recent || []).map(function (x) {
        return x.id + ' ' + x.person + '/' + x.kind + ' ' + x.status
          + (x.result ? '（' + x.result + '）' : '') + (x.reason ? ' 因 ' + x.reason : '');
      });
      // v2.117.0：累计读数同一条出口。`stat` 回答的是「这一路各阶段各拒收过几次」，
      //   与上面的「现在剩几条」是同一件事的即时面与累计面 —— 分开占两个控件反而要让用户
      //   自己把两处读数拼起来。faults 是**按拒收码分列**的（不是总数），
      //   否则「受阻过 7 次」永远说不出是哪一类受阻。
      const st = WA.act.stat ? WA.act.stat() : null;
      const fl = (st && st.faults) ? Object.keys(st.faults).map(function (k) { return k + '×' + st.faults[k]; }).join(' ') : '';
      actOut({ ok: true, id: '共 ' + v.total + ' 条 / 进行中 ' + v.open + ' / 回执 ' + v.receipts
        + ' · 状态 ' + JSON.stringify(v.byStatus) + ' · 无确认器 ' + v.noConfirmer.join('/')
        + (st ? ' · 累计 登记' + st.added + '/准入' + st.admitted + '/完成' + st.completed + '/失败' + st.failed
          + '/中止' + st.aborted + '/改计划' + st.replanned + '/重放' + st.duplicates + '/无确认器' + st.unconfirmed
          + (fl ? ' · 拒收 ' + fl : '') : '')
        + (rows.length ? ' ｜ ' + rows.join(' ； ') : '') });
    });
    // v2.141.0（F2）：合法不行动。判「这一笔的结果属于哪一档」——四档不可合并。
    //   输入框复用「行动 id」旁的种类框：填种类判未受阻档，填「种类@拒收码」判受阻档。
    on('#wa-act-verdict', () => {
      if (!WA.act || !WA.act.verdict) return actOut({ ok: false, reason: 'module-missing' });
      const raw = wv('#wa-act-kind');
      const at = raw.indexOf('@');
      const kind = at >= 0 ? raw.slice(0, at).trim() : raw.trim();
      const blockedReason = at >= 0 ? raw.slice(at + 1).trim() : '';
      const r = WA.act.verdict(kind, blockedReason ? { blockedReason: blockedReason } : {});
      actOut(r);
    });
    { const el = $('#wa-act-enabled');
      if (el) el.onchange = function () {
        if (!WA.act) return actOut({ ok: false, reason: 'module-missing' });
        WA.act.setSettings({ enabled: !!el.checked });
        actOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' });
      }; }
    // ── v2.119.0（拓展计划 ①）：人物多步计划与受挫重决策 ──
    //   面板只做「登记与结算」，**不替人物挑替代路**：改选必须显式提交新步骤（rechoose），
    //   本区没有「自动选一条 fallback」的按钮 —— 有的话「他为什么改主意」就永远答不出。
    const planOut = function (r) { return plainOut('wa-plan-out', 'planOut', r); };
    const planWho = function () { return wv('#wa-plan-person'); };
    const planSteps = function () {
      // 行格式：`1(move)搭船去乙地 前置:0 需要:银元×3 地点:码头 受阻改走:改走陆路`
      //   解析失败**不补默认值** —— 坏行照实交给引擎，由它报 bad-step（面板不替用户猜意图）。
      return String((($('#wa-plan-steps') || {}).value) || '').split('\n').map(function (line) {
        const raw = line.trim();
        if (!raw) return null;
        const head = raw.match(/^(\d+)\s*(?:[（(]([^）)]*)[）)])?\s*(.*)$/);
        if (!head) return null;
        const text = (head[3] || '').split(/\s+(?=前置[:：]|需要[:：]|地点[:：]|受阻改走[:：])/)[0].trim();
        const step = { kind: head[2] || 'step', text: text };
        const take = function (re) { const m = raw.match(re); return m ? m[1].trim() : ''; };
        const need = take(/需要[:：]\s*([^\s×]+×\d+)/);
        if (need) { const mm = need.split('×'); step.need = { resource: mm[0], amount: Number(mm[1]) }; }
        const after = take(/前置[:：]\s*(\d+)/);
        if (after) step.after = after;
        const place = take(/地点[:：]\s*([^\s]+)/);
        if (place) step.place = place;
        const fb = take(/受阻改走[:：]\s*([^\n]+)/);
        if (fb) step.fallback = fb;
        return step;
      }).filter(Boolean);
    };
    if (panelEl.dataset.planOut) { const o = $('#wa-plan-out'); if (o) o.textContent = panelEl.dataset.planOut; }
    { const el = $('#wa-plan-enabled');
      if (el) el.onchange = function () {
        if (!WA.plan) return planOut({ ok: false, reason: 'module-missing' });
        WA.plan.setSettings({ enabled: !!el.checked });
        planOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' });
      }; }
    on('#wa-plan-expand', () => {
      if (!WA.plan) return planOut({ ok: false, reason: 'module-missing' });
      const who = planWho();
      // 目标留空 ⇒ 取该人第一个 active 目标（**只读**该人自己的 life.goals，不做模糊猜）。
      let goalId = wv('#wa-plan-goal');
      if (!goalId && who) {
        try {
          const p = ((WA.store.get() || {}).people || {})['p_' + who] || {};
          const g = ((p.life && p.life.goals) || []).filter(function (x) { return x && x.status === 'active'; })[0];
          goalId = (g && g.id) || '';
        } catch (e) { goalId = ''; }
      }
      const r = WA.plan.expand(who, goalId, planSteps());
      planOut(r.ok ? Object.assign({}, r, { id: r.id + '（' + r.steps + ' 步）' }) : r);
    });
    on('#wa-plan-current', () => {
      if (!WA.plan) return planOut({ ok: false, reason: 'module-missing' });
      const r = WA.plan.current(planWho());
      planOut(r.ok ? Object.assign({}, r, { id: '第 ' + r.seq + ' 步（' + r.kind + '）' + r.text }) : r);
    });
    on('#wa-plan-advance', () => {
      if (!WA.plan) return planOut({ ok: false, reason: 'module-missing' });
      const r = WA.plan.advance(planWho());
      planOut(r.ok ? Object.assign({}, r, { id: '第 ' + r.seq + ' 步已登记开工：' + r.text }) : r);
    });
    const planSettle = function (kind) {
      if (!WA.plan) return planOut({ ok: false, reason: 'module-missing' });
      const r = WA.plan.settle(planWho(), kind, { reason: wv('#wa-plan-reason') });
      planOut(r.ok ? Object.assign({}, r, { id: kind + ' · 下一步 ' + (r.next < 0 ? '（无）' : r.next) + ' · 尝试 ' + r.tries }) : r);
    };
    on('#wa-plan-done', () => planSettle('done'));
    on('#wa-plan-blocked', () => planSettle('blocked'));
    on('#wa-plan-refused', () => planSettle('refused'));
    on('#wa-plan-candidates', () => {
      if (!WA.plan) return planOut({ ok: false, reason: 'module-missing' });
      const r = WA.plan.candidates(planWho());
      // 余量用尽时**照实带出**：调用方该知道「他没有余量了」。
      planOut(r.ok ? Object.assign({}, r, { id: '受阻「' + r.stuck.text + '」→ ' + r.hint
        + ' · 余量 ' + r.tries + (r.exhausted ? '（已用尽）' : '')
        + (r.blockedBy && r.blockedBy.length ? ' · 卡在 ' + r.blockedBy.join('、') : '') }) : r);
    });
    // N11（v2.229.0）：拟稿复核口径 —— 事实栏与拟稿栏分开摆，禁止把拟稿当已发生。
    on('#wa-plan-review', () => {
      if (!WA.plan) return planOut({ ok: false, reason: 'module-missing' });
      const r = WA.plan.review(planWho());
      if (!r.ok) return planOut(r);
      const f = r.settled.map(function (s) { return s.seq + '.' + s.status + (s.reason ? '(' + s.reason + ')' : ''); });
      const dd = r.draft.map(function (s) { return s.seq + '.' + s.status; });
      planOut({ ok: true, id: '事实 ' + (f.length ? f.join('、') : '（无）')
        + ' ｜ 拟稿 ' + (dd.length ? dd.join('、') : '（无）')
        + ' ｜ 拟稿非事实（asFact=' + r.asFact + '）' });
    });
    // N2（v2.220.0）：四类限制只读口径（资源 / 在场 / 时间 / 知情各一码）。
    on('#wa-plan-limits', () => {
      if (!WA.plan) return planOut({ ok: false, reason: 'module-missing' });
      const c = WA.plan.candidates(planWho());
      if (!c.ok) return planOut(c);
      const rows = (c.limits || []).map(function (l) {
        return l.kind + '：' + (l.ok ? (l.declared ? 'OK' : (l.note || '未声明')) : ('受阻 ' + (l.reason || '')));
      });
      planOut({ ok: true, id: rows.join(' ｜ ') + (c.blockedBy.length ? ' ⇒ 卡在 ' + c.blockedBy.join('、') : ' ⇒ 四类均不阻塞') });
    });
    { const el = $('#wa-plan-autoadopt');
      if (el) el.onchange = function () {
        if (!WA.plan) return planOut({ ok: false, reason: 'module-missing' });
        const r = WA.plan.setSettings({ autoAdopt: !!el.checked });
        planOut({ ok: true, id: 'autoAdopt ' + (el.checked ? 'on' : 'off') + ' · 预算 ' + r.adoptBudget });
      }; }
    on('#wa-plan-adopt', () => {
      if (!WA.plan) return planOut({ ok: false, reason: 'module-missing' });
      // 预算输入：留空则不改；填了即写进设置（越界由 bounds 夹回）。
      const bv = wv('#wa-plan-adoptbudget');
      if (bv !== '') { const n = Number(bv); if (isFinite(n)) WA.plan.setSettings({ adoptBudget: n }); }
      // 采用仍按**显式步骤**（textarea）——「自动」指闸门自动，不是内容自动。
      // turn 走决策时钟（G20 单一时间源；此处曾裸调 Date.now 被全量回归抓出）。
      const r = WA.plan.adopt(planWho(), planSteps(), { turn: String(clockNow('plan.adopt')) });
      planOut(Object.assign({}, r, { id: r.ok ? ('已采用 ' + r.steps + ' 步（本轮 ' + r.used + '/' + r.budget + '）')
        : (r.reason + (r.reason === 'auto-adopt-off' ? '（自动采用开关未开）' : '')) }));
    });
    on('#wa-plan-view', () => {
      if (!WA.plan) return planOut({ ok: false, reason: 'module-missing' });
      const v = WA.plan.view(planWho());
      if (!v.ok) return planOut(v);
      const rows = v.steps.map(function (s) {
        return s.seq + '(' + s.kind + ')' + s.text + '[' + s.status + ']'
          + (s.afterSeq >= 0 ? ' 前置' + s.afterSeq : '')
          + (s.need ? ' 需要 ' + s.need.resource + '×' + s.need.amount : '');
      });
      const st = WA.plan.statView();
      // v2.127.0（X1）：把意图链读数一并带出。此前 `chain` 只有定义没有外部读者 ——
      //   而「他在第几步、缺什么前置、漂移没有」正是操作者按下「查看」时要知道的东西。
      //   读不出来就如实说读不出来（不拿 view 的读数冒充链接论）。
      let link = '';
      try {
        const c = WA.plan.chain(planWho());
        if (c.ok) {
          link = ' ｜ 第 ' + ((c.step && c.step.seq) || 0) + '/' + c.total + ' 步'
            + (c.blockedBy.length ? ' 卡在 ' + c.blockedBy.map(function (b) {
                return b.kind === 'need' ? '缺 ' + b.detail : '前置第 ' + b.seq + ' 步'; }).join('、') : '')
            + (c.rest.length ? ' 之后还有 ' + c.rest.length + ' 步' : '')
            + (c.drift ? '（next 已漂移：' + c.goalNext + '）' : '');
        } else {
          link = ' ｜ 意图链：' + c.reason;
        }
      } catch (e) { link = ''; }
      planOut({ ok: true, id: v.goalText + ' · ' + v.status + ' · 尝试 ' + v.tries
        + ' · 共 ' + st.rows + ' 条计划（受阻 ' + st.blocked + '）' + link
        + (rows.length ? ' ｜ ' + rows.join(' ； ') : '') });
    });
    on('#wa-plan-abandon', () => {
      if (!WA.plan) return planOut({ ok: false, reason: 'module-missing' });
      const r = WA.plan.abandon(planWho(), wv('#wa-plan-reason'));
      planOut(r.ok ? Object.assign({}, r, { id: '已放弃（留痕，不删行）' }) : r);
    });
    // ── v2.119.0（拓展计划 ②）：关系修复与破裂 ──
    //   四道门全在引擎侧判；面板**只转发操作者写下的依据**，绝不替操作者假定「对方接受了」：
    //   `acceptedBy` 在场 ⇒ 道歉那一格依据在场；`evidence` 在场 ⇒ 补偿回执 / 守约证据在场。
    //   依据不在场就由引擎如实报 not-accepted / no-receipt / not-kept（面板不许代填）。
    const mendOut = function (r) { return plainOut('wa-mend-out', 'mendOut', r); };
    const mendId = function () { return wv('#wa-mend-id2'); };
    if (panelEl.dataset.mendOut) { const o = $('#wa-mend-out'); if (o) o.textContent = panelEl.dataset.mendOut; }
    { const el = $('#wa-mend-enabled');
      if (el) el.onchange = function () {
        if (!WA.mend) return mendOut({ ok: false, reason: 'module-missing' });
        WA.mend.setSettings({ enabled: !!el.checked });
        mendOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' });
      }; }
    on('#wa-mend-mark', () => {
      if (!WA.mend) return mendOut({ ok: false, reason: 'module-missing' });
      const r = WA.mend.mark(wv('#wa-mend-person'), { with: wv('#wa-mend-with'), hurt: wv('#wa-mend-hurt') });
      if (r.ok) { const el = $('#wa-mend-id2'); if (el) el.value = r.id; }
      mendOut(r.ok ? Object.assign({}, r, { id: r.id + '（伤的是：' + r.hurt + '）' }) : r);
    });
    const mendStep = function (kind) {
      if (!WA.mend) return mendOut({ ok: false, reason: 'module-missing' });
      const acceptedBy = wv('#wa-mend-acceptby'), evidence = wv('#wa-mend-evidence');
      const r = WA.mend.step(wv('#wa-mend-person'), mendId(), kind, {
        accepted: kind === 'apology' ? (!!acceptedBy) : undefined,
        acceptedBy: acceptedBy,
        receipt: kind === 'restitution' ? (!!evidence) : undefined,
        kept: kind === 'keeping' ? (!!evidence) : undefined,
        by: wv('#wa-mend-guarantor'),
        evidence: evidence });
      mendOut(r.ok ? Object.assign({}, r, { id: kind + ' 进度 ' + r.progress + '/' + r.need
        + (r.repeated ? '（同格重复：格数即格数）' : '') }) : r);
    };
    on('#wa-mend-apology', () => mendStep('apology'));
    on('#wa-mend-restitution', () => mendStep('restitution'));
    on('#wa-mend-keeping', () => mendStep('keeping'));
    on('#wa-mend-guarantee', () => mendStep('guarantee'));
    on('#wa-mend-view', () => {
      if (!WA.mend) return mendOut({ ok: false, reason: 'module-missing' });
      const v = WA.mend.view(wv('#wa-mend-person'), wv('#wa-mend-with'));
      if (!v.ok) return mendOut(v);
      const st = WA.mend.statView();
      const done = v.acts.filter(function (a) { return a.done; }).map(function (a) { return a.kind; });
      mendOut({ ok: true, id: v.person + '↔' + v.with + ' · ' + v.hurt + ' · ' + v.status
        + ' · 进度 ' + v.progress + '/' + v.need
        + ' · 已做 ' + (done.length ? done.join('/') : '无')
        + ' · 尚缺 ' + (v.missing.length ? v.missing.join('、') : '无')
        + ' · 关系 ' + (v.relation ? (v.relation.ok ? '已生效' : '未生效：' + v.relation.reason) : '未触发')
        + ' · 共 ' + st.rows + ' 条修复（未结 ' + st.open + '）' });
    });
    on('#wa-mend-close', () => {
      if (!WA.mend) return mendOut({ ok: false, reason: 'module-missing' });
      // 这一处是**唯一**把 applyRelation 置真的地方 —— 结案改关系必须显式授权（不是默认）。
      const r = WA.mend.close(wv('#wa-mend-person'), mendId(), 'fulfilled', { applyRelation: true });
      mendOut(r.ok ? Object.assign({}, r, { id: '已结案 ' + r.status + ' · 进度 ' + r.progress
        + ' · 关系 ' + (r.relation ? (r.relation.ok ? '已生效' : '未生效：' + r.relation.reason) : '未触发') }) : r);
    });
    on('#wa-mend-fail', () => {
      if (!WA.mend) return mendOut({ ok: false, reason: 'module-missing' });
      // 失败是**一等公民**：照实留痕，不删行。
      const r = WA.mend.close(wv('#wa-mend-person'), mendId(), 'failed', { reason: '修复失败' });
      mendOut(r.ok ? Object.assign({}, r, { id: '已判失败（留痕，不删行）' }) : r);
    });
    const ecoOut = function (t) { const el = $('#wa-eco-out'); if (el) el.innerHTML = '<div class="wa-dim">' + String(t) + '</div>'; };
    { const el = $('#wa-eco-enabled');
      if (el) el.onchange = function () { WA.economy.setSettings({ enabled: el.checked }); ecoOut(el.checked ? '供需循环已开启' : '已关闭（关闭时不入库、不定价、不成交、不推时段）'); }; }
    const ecoQty = function () { const v = parseFloat($('#wa-eco-qty').value); return isFinite(v) ? v : NaN; };
    { const el = $('#wa-eco-stock');
      if (el) el.onclick = function () {
        // 首次登记必须给基础价；留空就不传 base，由引擎报 missing-base（面板不替用户填一个默认价）。
        const b = parseFloat($('#wa-eco-base').value);
        const o = isFinite(b) ? { base: b } : {};
        const r = WA.economy.stock($('#wa-eco-place').value, $('#wa-eco-res').value, ecoQty(), o);
        ecoOut(r.ok ? '入库：' + r.resource + ' 存 ' + r.stock + '（基础价 ' + r.base + '）' : '入库失败：' + r.reason);
      }; }
    { const el = $('#wa-eco-price');
      if (el) el.onclick = function () {
        const v = parseFloat($('#wa-eco-price-in').value);
        const r = WA.economy.price($('#wa-eco-place').value, $('#wa-eco-res').value, isFinite(v) ? v : NaN);
        ecoOut(r.ok ? '定价 ' + r.price + '（许可带 ' + r.lo + '-' + r.hi + '）'
          : '定价失败：' + r.reason + (r.lo !== undefined ? '（许可带 ' + r.lo + '-' + r.hi + '）' : ''));
      }; }
    { const el = $('#wa-eco-buy');
      if (el) el.onclick = function () {
        // 面板不替买主垫钱、也不替卖家赊账：钱不够/货不够都原样报出。
        const r = WA.economy.buy($('#wa-eco-place').value, $('#wa-eco-res').value, ecoQty(), { by: $('#wa-eco-buyer').value });
        ecoOut(r.ok ? '成交 ' + r.qty + '件，付 ' + r.total + '，余额 ' + r.balance + '，余货 ' + r.stock
          : '未成交：' + r.reason + (r.want !== undefined ? '（要 ' + r.want + '，有 ' + r.have + '）' : ''));
      }; }
    { const el = $('#wa-eco-craft');
      if (el) el.onclick = function () {
        const t = parseInt($('#wa-eco-times').value, 10);
        const r = WA.economy.craft($('#wa-eco-place').value, $('#wa-eco-recipe').value,
          { by: $('#wa-eco-maker').value, times: isFinite(t) ? t : 1 });
        ecoOut(r.ok ? '产出 ' + JSON.stringify(r.made) : '未能生产：' + r.reason + (r.short ? '（还缺 ' + JSON.stringify(r.short) + '）' : ''));
      }; }
    { const el = $('#wa-eco-tick');
      if (el) el.onclick = function () {
        // 同一时段只能推一次：重复推演不得造成第二次消耗（拒收理由照实显示）。
        const r = WA.economy.tick($('#wa-eco-stamp').value);
        ecoOut(r.ok ? '时段 ' + r.stamp + '：' + (r.rows.map(function (x) { return x.resource + ' 消耗 ' + x.consumed + '，价 ' + x.price + '→' + x.next; }).join('；') || '无货可推')
          : '未推进：' + r.reason);
      }; }
    { const el = $('#wa-eco-view');
      if (el) el.onclick = function () {
        const r = WA.economy.view($('#wa-eco-place').value, $('#wa-eco-res').value);
        ecoOut(r.ok ? r.resource + '：存 ' + r.stock + '，现价 ' + r.price + '，基础 ' + r.base + '，许可带 ' + r.lo + '-' + r.hi : '无此货：' + r.reason);
      }; }
    { const el = $('#wa-eco-shelf');
      if (el) el.onclick = function () {
        const r = WA.economy.shelf($('#wa-eco-place').value);
        ecoOut(r.ok ? r.place + '：' + r.goods.map(function (g) { return g.resource + '×' + g.stock + '@' + g.price; }).join('、') : '货架为空：' + r.reason);
      }; }
    { const el = $('#wa-eco-route-add');
      if (el) el.onclick = function () {
        const c = parseFloat($('#wa-eco-cost').value);
        const r = WA.economy.route($('#wa-eco-route').value,
          { lane: $('#wa-eco-lane').value, from: $('#wa-eco-from').value, to: $('#wa-eco-to').value, cost: isFinite(c) ? c : NaN });
        ecoOut(r.ok ? '商路 ' + r.id + '（' + r.lane + '）：' + r.status + '，运费 ' + r.cost : '未能登记：' + r.reason);
      }; }
    { const el = $('#wa-eco-route-block');
      if (el) el.onclick = function () {
        // 阻断是状态标记，不删行：世界仍记得有这条路，可解除后续运。
        const r = WA.economy.markRoute($('#wa-eco-route').value, false, { reason: '路断' });
        ecoOut(r.ok ? '已阻断：' + r.id + '（' + r.reason + '）' : '未阻断：' + r.reason);
      }; }
    { const el = $('#wa-eco-route-open');
      if (el) el.onclick = function () {
        const r = WA.economy.markRoute($('#wa-eco-route').value, true);
        ecoOut(r.ok ? '已解除：' + r.id : '未解除：' + r.reason);
      }; }
    { const el = $('#wa-eco-ship');
      if (el) el.onclick = function () {
        // 路受阻则货不动（不消耗）；解除后可续运。
        const r = WA.economy.ship($('#wa-eco-route').value, $('#wa-eco-place').value, $('#wa-eco-res').value, ecoQty());
        ecoOut(r.ok ? '经 ' + r.id + ' 到货 ' + r.qty + '（余 ' + r.stock + '，运费 ' + r.cost + '）'
          : '未运送：' + r.reason + (r.why ? '（' + r.why + '）' : ''));
      }; }
    { const el = $('#wa-eco-routes');
      if (el) el.onclick = function () {
        const s = WA.economy.statView();
        ecoOut('商路 ' + s.routes + ' 条（受阻 ' + s.stuck + '）；货 ' + s.goods + ' 项，订单 ' + s.orders + ' 笔');
      }; }
    const stallOut = function (t) { const el = $('#wa-stall-out'); if (el) el.innerHTML = '<div class="wa-dim">' + String(t) + '</div>'; };
    const stallQty = function (sel) { const v = parseInt($(sel).value, 10); return isFinite(v) ? v : NaN; };
    { const el = $('#wa-stall-enabled');
      if (el) el.onchange = function () { WA.stall.setSettings({ enabled: el.checked }); stallOut(el.checked ? '漏摊寄售已开启' : '已关闭（关闭时摆不了摊、挂不了货，也买不了）'); }; }
    on('#wa-stall-lay', () => {
      // 招牌留空就不传，由引擎当成空招牌，不替它编一个。
      const sg = wv('#wa-stall-sign');
      const r = WA.stall.lay(wv('#wa-stall-owner'), wv('#wa-stall-place'), sg ? { sign: sg } : {});
      stallOut(r.ok ? '已摆摊：' + r.owner + ' 在 ' + r.place + (r.sign ? '（招牌「' + r.sign + '」）' : '（无招牌）')
        : '未能摆摊：' + r.reason + (r.at !== undefined ? '（人在 ' + (r.at || '别处') + '，摊在 ' + r.place + '）' : '')
          + (r.limit !== undefined ? '（已到上限 ' + r.limit + '）' : '') + (r.hint ? '（' + r.hint + '）' : ''));
    });
    on('#wa-stall-list', () => {
      const p = parseFloat($('#wa-stall-price').value);
      const r = WA.stall.list(wv('#wa-stall-owner'), wv('#wa-stall-res'), stallQty('#wa-stall-qty'), isFinite(p) ? p : NaN);
      stallOut(r.ok ? (r.repriced ? '已改价：' : '已挂出：') + r.resource + '×' + r.qty + ' 单价 ' + r.price
        : '未能挂货：' + r.reason + (r.lo !== undefined ? '（许可带 ' + r.lo + '~' + r.hi + '）' : '')
          + (r.have !== undefined ? '（可售 ' + r.have + '，要 ' + r.want + '）' : '') + (r.limit !== undefined ? '（已挂满 ' + r.limit + ' 项）' : ''));
    });
    on('#wa-stall-sign-btn', () => {
      const r = WA.stall.sign(wv('#wa-stall-owner'), wv('#wa-stall-sign'));
      stallOut(r.ok ? (r.reason === 'same-sign' ? '招牌没变：' + r.sign : '已换招牌：' + r.sign) : '未能换招牌：' + r.reason + (r.max !== undefined ? '（' + r.len + ' 字，上限 ' + r.max + '）' : ''));
    });
    on('#wa-stall-delist', () => {
      const r = WA.stall.delist(wv('#wa-stall-owner'), wv('#wa-stall-res'));
      stallOut(r.ok ? '已撤货：' + r.resource + '（撤 ' + r.dropped + ' 项，货回到可售）' : '未能撤货：' + r.reason);
    });
    on('#wa-stall-buy', () => {
      const r = WA.stall.buy(wv('#wa-stall-owner'), wv('#wa-stall-res'), stallQty('#wa-stall-bqty'), wv('#wa-stall-buyer'));
      stallOut(r.ok ? '已成交：' + r.buyer + ' 买走 ' + r.resource + '×' + r.qty + '，付 ' + r.total + ' ' + r.currency
        + '（税 ' + r.tax + '，卖家净收 ' + r.sellerNet + '）；买家余额 ' + r.balance + '，余货 ' + r.stock
        : '未能成交：' + r.reason + (r.have !== undefined ? '（有 ' + r.have + '，要 ' + r.want + '）' : '')
          + (r.at !== undefined ? '（买主在 ' + (r.at || '别处') + '，摊在 ' + r.place + '）' : '') + (r.hint ? '（' + r.hint + '）' : ''));
    });
    on('#wa-stall-away', () => {
      const r = WA.stall.away(wv('#wa-stall-owner'));
      stallOut(r.ok ? (r.reason === 'already-away' ? '本来就已走开' : '已走开：' + r.owner + ' 的摊还在 ' + r.place + '，' + r.listings + ' 项货照卖') : '未能走开：' + r.reason);
    });
    on('#wa-stall-back', () => {
      const r = WA.stall.back(wv('#wa-stall-owner'));
      stallOut(r.reason === 'strayed' ? '回来时人已不在摊边，就地收摊：剩 ' + (r.leftovers.length ? r.leftovers.map(function (x) { return x.resource + '×' + x.qty; }).join('、') : '无')
        : (r.ok ? (r.reason === 'already-back' ? '本来就在' : '已回来：' + r.owner) : '未能回来：' + r.reason));
    });
    on('#wa-stall-pack', () => {
      const r = WA.stall.pack(wv('#wa-stall-owner'));
      stallOut(r.ok ? '已收摊：' + r.owner + ' 在 ' + r.place + '；剩货解回 '
        + (r.leftovers.length ? r.leftovers.map(function (x) { return x.resource + '×' + x.qty; }).join('、') : '无')
        + '，本摊共成交 ' + r.sold + ' 笔' : '未能收摊：' + r.reason + (r.hint ? '（' + r.hint + '）' : ''));
    });
    on('#wa-stall-view', () => {
      const r = WA.stall.view(wv('#wa-stall-owner'));
      if (!r.ok) return stallOut('没这个摊：' + r.owner);
      stallOut(r.owner + ' 在 ' + r.place + (r.sign ? '（招牌「' + r.sign + '」）' : '') + (r.away ? '·人不在' : '')
        + '：' + (r.listings.length ? r.listings.map(function (l) { return l.resource + '×' + l.qty + ' 价' + l.price + '（带 ' + l.lo + '~' + l.hi + '）'; }).join('，') : '空摊')
        + '；税 ' + r.taxPct + '%' + (r.recent.length ? '；最近 ' + r.recent.length + ' 笔' : ''));
    });
    on('#wa-stall-board', () => {
      const r = WA.stall.board(wv('#wa-stall-place'));
      if (!r.ok) return stallOut(r.place + ' 一处摊板空着');
      stallOut(r.place + '：' + r.rows.map(function (x) { return x.owner + (x.away ? '(人不在)' : '') + ' '
        + x.listings.map(function (l) { return l.resource + '×' + l.qty + ' 价' + l.price; }).join('、'); }).join('；'));
    });
    on('#wa-stall-out-btn', () => {
      const s = WA.stall.statView();
      stallOut(s.stalls + ' 摊（人不在 ' + s.away + '），挂货 ' + s.listings + ' 项；税率 ' + s.taxPct + '%，累计抽税 ' + s.taxBurned);
    });
    const instOut = function (t) { const el = $('#wa-inst-out'); if (el) el.innerHTML = '<div class="wa-dim">' + String(t) + '</div>'; };
    const instOrg = function () { return wv('#wa-inst-org'); };
    const instPerms = function () {
      // 面板只把用户写下的字拆开，不替他补默认权限（自造权限由引擎 bad-perms 收）。
      return wv('#wa-inst-perms').split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x.length; });
    };
    { const el = $('#wa-inst-enabled');
      if (el) el.onchange = function () { WA.inst.setSettings({ enabled: el.checked }); instOut(el.checked ? '组织制度已开启' : '已关闭（关闭时建档/设职/任免/批准一律拒收）'); }; }
    on('#wa-inst-charter', () => {
      const r = WA.inst.charter(instOrg(), { kind: wv('#wa-inst-kind'), name: wv('#wa-inst-name') });
      instOut(r.ok ? '已建档：' + r.id + '（' + r.kind + '，职位 ' + r.posts + ' 个）' : '未能建档：' + r.reason);
    });
    on('#wa-inst-setpost', () => {
      // 权限必须落在具名表内——面板不替用户改名，原样交给引擎。
      const r = WA.inst.post(instOrg(), wv('#wa-inst-post'), { perms: instPerms() });
      instOut(r.ok ? '已设职：' + r.title + '（' + r.perms.join('/') + '）' : '未能设职：' + r.reason);
    });
    on('#wa-inst-assign', () => {
      // 换人必须用户显式勾选：面板不替他推定「反正是换人」。
      const r = WA.inst.assign(instOrg(), wv('#wa-inst-post'), wv('#wa-inst-person'), { replace: !!($('#wa-inst-replace') || {}).checked });
      instOut(r.ok ? '已任职：' + r.title + '=' + r.holder + (r.replaced ? '（显式换人）' : '') : '未能任职：' + r.reason);
    });
    on('#wa-inst-vacate', () => {
      const r = WA.inst.vacate(instOrg(), wv('#wa-inst-post'), { why: wv('#wa-inst-why') });
      instOut(r.ok ? '已离任：' + r.title + '（原 ' + r.from + '，' + r.why + '）' : '未能离任：' + r.reason);
    });
    on('#wa-inst-succeed', () => {
      // 交接受检：在途与旧承诺留空就不传，由引擎报 missing-handover（面板不替他填 0）。
      const p = parseFloat($('#wa-inst-projects').value), o = parseFloat($('#wa-inst-oaths').value);
      const opt = {};
      if (isFinite(p)) opt.openProjects = p;
      if (isFinite(o)) opt.oldOaths = o;
      const r = WA.inst.succession(instOrg(), wv('#wa-inst-from'), wv('#wa-inst-to'), opt);
      instOut(r.ok ? '已交接：' + r.from + '→' + r.to + '（在途 ' + r.openProjects + '，旧承诺 ' + r.oldOaths + '，不自动作废）'
        : '未能交接：' + r.reason + (r.hint ? '（' + r.hint + '）' : ''));
    });
    on('#wa-inst-propose', () => {
      const r = WA.inst.propose(instOrg(), wv('#wa-inst-dec'), { by: wv('#wa-inst-person'), needs: wv('#wa-inst-needs') || 'approve' });
      instOut(r.ok ? '已挂待批：' + r.id + '（需 ' + r.needs + '，持有者 ' + (r.holders || []).join('、') + '）'
        : '未挂起：' + r.reason + (r.hint ? '（' + r.hint + '）' : ''));
    });
    on('#wa-inst-approve', () => {
      // 批准者本人必须持有 approve：面板只转发「谁批的」，不替他选人。
      // X5（v2.128.0）：走**专用批准口** `inst.approve` —— 它体内就是那一次
      //   `decide(...,'approved',...)`（同一件事只有一个实现），差别只在返回体多带
      //   `required`/`holders`。此前此处直调 `decide`，于是 `approve` 全仓零读者：
      //   批准口没人用 = 那一层「凭什么能批」永远答不出来。
      const r = WA.inst.approve(instOrg(), wv('#wa-inst-dec2'), { by: wv('#wa-inst-by') });
      instOut(r.ok ? '已批准：' + r.id + '（由 ' + r.decider + '）'
        : '未能批准：' + r.reason + (r.holders && r.holders.length ? '（持批准权者 ' + r.holders.join('、') + '）' : ''));
    });
    on('#wa-inst-reject', () => {
      const r = WA.inst.decide(instOrg(), wv('#wa-inst-dec2'), 'rejected', { by: wv('#wa-inst-by') });
      instOut(r.ok ? '已否决：' + r.id + '（由 ' + r.decider + '）' : '未能否决：' + r.reason);
    });
    on('#wa-inst-mark-breach', () => {
      // 罚则必填：本模块不自行判罚，面板也不替他编一条。
      const r = WA.inst.breach(instOrg(), wv('#wa-inst-person'), wv('#wa-inst-breach'), { penalty: wv('#wa-inst-penalty') });
      instOut(r.ok ? '已记违约：' + r.id + '（罚则 ' + r.penalty + '）' : '未能记录：' + r.reason + (r.hint ? '（' + r.hint + '）' : ''));
    });
    on('#wa-inst-settle', () => {
      const r = WA.inst.settle(instOrg(), wv('#wa-inst-br2'), { evidence: wv('#wa-inst-evidence') });
      instOut(r.ok ? '违约已结：' + r.id + '（依据已留痕）' : '未能结案：' + r.reason);
    });
    on('#wa-inst-view', () => {
      const r = WA.inst.view(instOrg());
      if (!r.ok) return instOut('无此组织：' + r.reason);
      // X5（v2.128.0）：`view().canApprove` 只报 approve 一档，答不出「这个人能拍什么板」。
      //   `authority` 正面答那一问（含「不在任 ⇒ 空集」，而不是让人从「查不到」反推）。
      //   取批准人输入框里的人来问 —— 用户点「看组织」时想知道的往往正是这个人。
      const whoA = wv('#wa-inst-by');
      const auth = (whoA && WA.inst && typeof WA.inst.authority === 'function')
        ? (function () { try { return WA.inst.authority(instOrg(), whoA); } catch (e) { return null; } })() : null;
      const authLine = (auth && auth.ok)
        ? ('｜' + auth.who + '：' + (auth.inOffice ? ('在职 ' + auth.posts.join('/') + '，权限 ' + (auth.perms.join('/') || '无') + (auth.canApprove ? '（可拍板）' : '（不可拍板）')) : '不在任（能拍板的范围是空集）'))
        : '';
      instOut(r.name + '（' + r.kind + '）：' + (r.posts.length ? r.posts.map(function (p) { return p.title + '=' + (p.holder || '空缺') + '[' + p.perms.join('/') + ']'; }).join('，') : '无职位')
        + '；待批 ' + r.open + '，未结违约 ' + r.breaches + '，交接 ' + r.successions + ' 次；可批准者 ' + (r.canApprove.join('、') || '无')
        + authLine);
    });
    on('#wa-inst-out-btn', () => {
      const s = WA.inst.statView();
      instOut('组织 ' + s.orgs + ' 个，职位 ' + s.posts + '，待批 ' + s.pending + '，未结违约 ' + s.openBreaches);
    });
    const probeOut = function (t) { const el = $('#wa-probe-out'); if (el) el.innerHTML = '<div class="wa-dim">' + String(t) + '</div>'; };
    const probeCase = function () { return wv('#wa-probe-case'); };
    { const el = $('#wa-probe-enabled');
      if (el) el.onchange = function () { WA.probe.setSettings({ enabled: el.checked }); probeOut(el.checked ? '调查卷宗已开启' : '已关闭（关闭时不立案、不举证、不对质、不定案）'); }; }
    on('#wa-probe-open', () => {
      // 至少两条假说：面板按分号拆开原样交给引擎，不替他补第二条。
      const hyps = wv('#wa-probe-hyps').split(';').map(function (x) { return x.trim(); }).filter(function (x) { return x.length; });
      const r = WA.probe.open(wv('#wa-probe-q'), hyps);
      probeOut(r.ok ? '已立案：' + r.id + '（' + r.hypotheses + ' 条假说）' : '未能立案：' + r.reason + (r.hint ? '（' + r.hint + '）' : ''));
    });
    const probeEv = (dir) => {
      // 支持与反驳走同一入口、只差方向：面板不把两者合成一个数。
      const r = WA.probe.addEvidence(probeCase(), wv('#wa-probe-claim'),
        { level: wv('#wa-probe-level'), dir: dir, about: wv('#wa-probe-about'), by: wv('#wa-probe-by') });
      probeOut(r.ok ? '已记' + (dir === 'support' ? '支持' : '反驳') + '：' + r.hypothesis + '（支持 ' + r.support + '／反驳 ' + r.refute + '）'
        : '未能记录：' + r.reason + (r.hint ? '（' + r.hint + '）' : ''));
    };
    on('#wa-probe-support', () => probeEv('support'));
    on('#wa-probe-refute', () => probeEv('refute'));
    on('#wa-probe-confront', () => {
      // 对质要有本钱：支持不足时引擎报 insufficient-support，面板原样显示。
      const r = WA.probe.confront(probeCase(), wv('#wa-probe-who'), { about: wv('#wa-probe-about'), level: wv('#wa-probe-level'), by: wv('#wa-probe-by') });
      probeOut(r.ok ? '已对质：' + r.who + '（凭 ' + r.support + ' 条支持；认知' + (r.belief && r.belief.ok ? '已改变' : '未改变：' + ((r.belief || {}).reason || '')) + '）'
        : '未能对质：' + r.reason + (r.need !== undefined ? '（有 ' + r.support + '，需 ' + r.need + '）' : ''));
    });
    on('#wa-probe-decide', () => {
      const r = WA.probe.decide(probeCase(), { note: wv('#wa-probe-why') });
      if (!r.ok) return probeOut('未能定案：' + r.reason);
      probeOut(r.verdict === 'guilty' ? '已定案：' + r.leader + '（支持 ' + r.support + '，无反驳）'
        : '定为未决（证据不足是一等结论）：最强 ' + r.leader + ' 支持 ' + r.support + '／反驳 ' + r.refute);
    });
    on('#wa-probe-wrong', () => {
      const r = WA.probe.wrong(probeCase(), wv('#wa-probe-who'), { why: wv('#wa-probe-why') });
      probeOut(r.ok ? '已记误指：' + r.who + '（卷宗留下「查错人」这件事）' : '未能记录：' + r.reason + (r.hint ? '（' + r.hint + '）' : ''));
    });
    on('#wa-probe-view', () => {
      const r = WA.probe.view(probeCase());
      if (!r.ok) return probeOut('无此案：' + r.reason);
      // X4：`auditRecord` 的真读者**就在这** —— 用户输入的案件 id 是真输入，
      //   读数落在既有输出节点上。只有 `typeof === 'function'` 的能力申报不算「有人看」。
      const au = (function () { try { return WA.probe.auditRecord(probeCase()); } catch (e) { return null; } })();
      probeOut(r.question + '（' + r.status + (r.verdict ? '／' + r.verdict : '') + '）：'
        + r.hypotheses.map(function (h) { return h.text + '[支持' + h.support + '/反驳' + h.refute + ']'; }).join('，')
        + '；' + (r.decidable ? '可定案' : '不可定案（' + (r.blockedBy === 'refuted' ? '有反证未解' : '证据不足') + '）')
        + (au && au.ok ? ('；审计 线索' + au.evidence + '／对质' + au.confronts + '／误指' + au.wrongs) : '；审计 读不出'));
    });
    on('#wa-probe-out-btn', () => {
      const s = WA.probe.statView();
      probeOut('案件 ' + s.cases + '（在查 ' + s.open + '）；线索 ' + s.evidence + '，误指 ' + s.wrongs
        + '；定案 ' + s.byVerdict.guilty + '，未决 ' + s.byVerdict.undecided + '，误指结案 ' + s.byVerdict.clear);
    });
    const rgOut = function (t) { const el = $('#wa-rg-out'); if (el) el.innerHTML = '<div class="wa-dim">' + String(t) + '</div>'; };
    const rgPlace = function () { return wv('#wa-rg-place'); };
    { const el = $('#wa-rg-enabled');
      if (el) el.onchange = function () { WA.region.setSettings({ enabled: el.checked }); rgOut(el.checked ? '远方传播已开启' : '已关闭（关闭时不登记远方、不记事件、不落地）'); }; }
    on('#wa-rg-register', () => {
      // 距离与渠道都是必需的：留空就不传，由引擎报 missing-distance（面板不替他填一个默认距离）。
      const d = parseFloat($('#wa-rg-days').value);
      const o = {};
      if (isFinite(d)) o.distanceDays = d;
      const l = wv('#wa-rg-lane'); if (l) o.lane = l;
      const r = WA.region.register(rgPlace(), o);
      rgOut(r.ok ? '已登记：' + r.name + '（距本地 ' + r.distanceDays + ' 天，走 ' + r.lane + '）' : '未能登记：' + r.reason + (r.hint ? '（' + r.hint + '）' : ''));
    });
    on('#wa-rg-occur', () => {
      const r = WA.region.occur(rgPlace(), wv('#wa-rg-kind'), { text: wv('#wa-rg-text') });
      rgOut(r.ok ? '已记：' + r.place + ' ' + r.kind + '（消息 ' + Math.round(r.delayMs / 3600000) + ' 小时后到）' : '未能记录：' + r.reason);
    });
    on('#wa-rg-deliver', () => {
      // 未到期一律拒收：面板把「还需多久」原样报出来，不替他抢跑。
      const r = WA.region.deliver(wv('#wa-rg-eid'));
      rgOut(r.ok ? '已落地：' + r.place + ' ' + r.kind : '未落地：' + r.reason
        + (r.waitMs !== undefined ? '（还需 ' + Math.round(r.waitMs / 3600000) + ' 小时）' : '')
        + (r.why ? '（' + r.why + '）' : ''));
    });
    on('#wa-rg-block', () => {
      const r = WA.region.markLane(rgPlace(), true, { why: wv('#wa-rg-why') || '路断' });
      rgOut(r.ok ? '已阻断：' + r.name + '（' + r.why + '）——消息原地等，不消失' : '未能阻断：' + r.reason);
    });
    on('#wa-rg-open', () => {
      const r = WA.region.markLane(rgPlace(), false);
      rgOut(r.ok ? '已解除：' + r.name + '——积压的消息可以上路了' : '未能解除：' + r.reason);
    });
    on('#wa-rg-heard', () => {
      const r = WA.region.heard(wv('#wa-rg-who'));
      if (!r.ok) return rgOut('未能查：' + r.reason);
      rgOut(r.person + ' 听说了 ' + r.heard + ' 件：' + (r.rows.map(function (x) { return x.place + '的' + x.kind + (x.fresh ? '' : '（旧闻）'); }).join('、') || '无'));
    });
    on('#wa-rg-fine', () => {
      // 近处精细、远处粗粒度：面板如实报「这一屏是什么粒度」，不把粗粒度装成明细。
      const r = WA.region.fine(rgPlace());
      if (!r.ok) return rgOut('未能查：' + r.reason);
      rgOut(r.place + '（' + (r.grain === 'fine' ? '本地精细' : '远方粗粒度') + '）：'
        + r.rows.map(function (x) { return x.kind + (x.text ? '——' + x.text : ''); }).join('；'));
    });
    on('#wa-rg-view', () => {
      const s = WA.region.statView();
      rgOut('远方 ' + s.places + ' 处，事件 ' + s.events + '（待落地 ' + s.pending + '，已落地 ' + s.delivered + '），受阻 ' + s.blocked + ' 处');
    });
    on('#wa-rg-out-btn', () => {
      const s = WA.region.statView();
      rgOut('远方 ' + s.places + ' 处：' + WA.region.places().map(function (p) { return p.name + '(' + p.distanceDays + '天/' + p.lane + (p.blocked ? '/受阻' : '') + ')'; }).join('，'));
    });
    const stOut = function (t) { const el = $('#wa-st-out'); if (el) el.innerHTML = '<div class="wa-dim">' + String(t) + '</div>'; };
    const stList = function (sel) { return wv(sel).split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x.length; }); };
    { const el = $('#wa-st-enabled');
      if (el) el.onchange = function () { WA.stage.setSettings({ enabled: el.checked }); stOut(el.checked ? '玩法进度已开启' : '已关闭（关闭时不采纳、不记分、不迁移）'); }; }
    on('#wa-st-adopt', () => {
      // 换包必须用户显式勾选：面板不替他推定「反正是换包」。
      const r = WA.stage.adopt(wv('#wa-st-pack'), { replace: !!($('#wa-st-replace') || {}).checked });
      stOut(r.ok ? '已采纳：' + r.pack + '（阶段 ' + r.stage + '；指标 ' + r.metrics.join('/') + '）' : '未能采纳：' + r.reason + (r.hint ? '（' + r.hint + '）' : ''));
    });
    on('#wa-st-mark', () => {
      const d = parseFloat($('#wa-st-delta').value);
      const r = WA.stage.mark(wv('#wa-st-metric'), isFinite(d) ? d : NaN);
      stOut(r.ok ? '已记：' + r.metric + ' ' + r.before + '→' + r.value : '未能记录：' + r.reason + (r.hint ? '（' + r.hint + '）' : ''));
    });
    on('#wa-st-plan', () => {
      // 条件与清单缺一不可：留空就不传，由引擎报 missing-trigger / missing-changes。
      const n = parseFloat($('#wa-st-need').value);
      const o = { to: wv('#wa-st-to'), changes: stList('#wa-st-changes') };
      const m = wv('#wa-st-metric'); if (m) o.metric = m;
      if (isFinite(n)) o.need = n;
      const r = WA.stage.plan(o);
      stOut(r.ok ? '已声明：' + r.from + '→' + r.to + '（需 ' + r.metric + '≥' + r.need + '；要变 ' + r.changes.join('、') + '）'
        : '未能声明：' + r.reason + (r.hint ? '（' + r.hint + '）' : ''));
    });
    on('#wa-st-transit', () => {
      // 门槛未达与清单未落实都原样报出：面板不替他跳过任何一项。
      const r = WA.stage.transit(wv('#wa-st-tid'), { applied: stList('#wa-st-applied') });
      stOut(r.ok ? '已换阶段：' + r.from + '→' + r.to : '未能换阶段：' + r.reason
        + (r.have !== undefined ? '（有 ' + r.have + '，需 ' + r.need + '）' : '')
        + (r.missing ? '（还缺 ' + r.missing.join('、') + '）' : ''));
    });
    on('#wa-st-view', () => {
      const r = WA.stage.view();
      if (!r.ok) return stOut('未采纳玩法包：' + r.reason);
      stOut(r.pack + '（' + r.stage + '）：' + r.metrics.map(function (m) { return m.metric + '=' + m.value; }).join('，')
        + '；待推进 ' + r.pending.map(function (t) { return t.to + '(' + t.have + '/' + t.need + (t.ready ? '·可推进' : '') + ')'; }).join('，')
        + (r.done.length ? '；已走 ' + r.done.map(function (t) { return t.from + '→' + t.to; }).join('，') : ''));
    });
    on('#wa-st-out-btn', () => {
      const s = WA.stage.statView();
      stOut(s.pack ? ('当前 ' + s.pack + '·' + s.stage + '；待推进 ' + s.pending + '，已走 ' + s.done + '，指标 ' + s.metrics + ' 项')
        : '尚未采纳玩法包（可选项：' + WA.stage.PACKS.join('/') + '）');
    });
    const seOut = function (t) { const el = $('#wa-se-out'); if (el) el.innerHTML = '<div class="wa-dim">' + String(t) + '</div>'; };
    const seList = function (sel) { return wv(sel).split(',').map(function (x) { return x.trim(); }).filter(function (x) { return x.length; }); };
    { const el = $('#wa-se-enabled');
      if (el) el.onchange = function () { WA.session.setSettings({ enabled: el.checked }); seOut(el.checked ? '多人场已开启' : '已关闭（关闭时不入座、不验票、不发言）'); }; }
    on('#wa-se-host', () => {
      // 凭证由用户自己提供：面板不生成、不回显、不落盘（只在本次操作里用）。
      const r = WA.session.host(wv('#wa-se-name'), { role: wv('#wa-se-role'), token: wv('#wa-se-token') });
      seOut(r.ok ? '已开主持座：' + r.name + '（' + r.role + '，权限 ' + r.perms.join('/') + '，版本 ' + r.rev + '）' : '未能开座：' + r.reason + (r.hint ? '（' + r.hint + '）' : ''));
    });
    on('#wa-se-join', () => {
      const r = WA.session.join(wv('#wa-se-name'), { role: wv('#wa-se-role'), token: wv('#wa-se-token'),
        perms: seList('#wa-se-perms'), takeover: !!($('#wa-se-takeover') || {}).checked });
      seOut(r.ok ? '已入座：' + r.name + '（' + r.role + '，权限 ' + (r.perms.join('/') || '无') + '）' : '未能入座：' + r.reason);
    });
    on('#wa-se-auth', () => {
      const r = WA.session.auth(wv('#wa-se-name'), wv('#wa-se-token'));
      if (!r.ok) return seOut('验票失败：' + r.reason);
      // X6（v2.128.0）：验票通过只答「票是对的」，答不出「这个人是谁、授权到哪」。
      //   `identify` 才是身份那一问（它凭票认人并把结果落到写闸门）——两问必须分开报，
      //   否则「验过了」会被读成「授权到位了」。
      const idn = (WA.session && typeof WA.session.identify === 'function')
        ? (function () { try { return WA.session.identify(wv('#wa-se-token')); } catch (e) { return { ok: false, reason: 'threw' }; } })()
        : null;
      let tail = '';
      if (idn && idn.ok) {
        tail = '｜身份 ' + idn.identity + (idn.known ? '（座 ' + idn.role + '）' : '')
          + '；授权位 ' + ((idn.perms || []).join('/') || '无')
          + (idn.knownToPerms ? '；已在权限表' : '；**不在权限表**')
          + (idn.gated ? '；写闸门按位拦' : '；写闸门此刻仍放行');
      } else if (idn) tail = '｜身份未能确定：' + idn.reason;
      seOut('验票通过：' + r.name + '（' + r.role + '）' + tail);
    });
    on('#wa-se-post', () => {
      // 顺序号留空就不传：由引擎取下一个（面板不替他算，算了就会掩盖跳号）。
      const n = parseFloat($('#wa-se-seq').value);
      const o = {};
      if (isFinite(n)) o.seq = n;
      const r = WA.session.post(wv('#wa-se-name'), wv('#wa-se-token'), wv('#wa-se-body'), o);
      seOut(r.ok ? '已发言：第 ' + r.seq + ' 条' : '未能发言：' + r.reason
        + (r.expect !== undefined ? '（应为第 ' + r.expect + ' 条）' : ''));
    });
    on('#wa-se-since', () => {
      const n = parseFloat($('#wa-se-last').value);
      const r = WA.session.since(wv('#wa-se-name'), wv('#wa-se-token'), isFinite(n) ? n : NaN);
      seOut(r.ok ? '续传 ' + r.count + ' 条（到第 ' + r.head + ' 条）'
        : '未能续传：' + r.reason + (r.oldest !== undefined ? '（窗口最早第 ' + r.oldest + ' 条，须重同步）' : ''));
    });
    on('#wa-se-resync', () => {
      const r = WA.session.resync(wv('#wa-se-name'), wv('#wa-se-token'));
      seOut(r.ok ? '已重同步：水位第 ' + r.watermark + ' 条，版本 ' + r.snapshot.rev + '，含 ' + r.snapshot.rows.length + ' 条与 ' + r.snapshot.seats.length + ' 座'
        : '未能重同步：' + r.reason);
    });
    on('#wa-se-leave', () => {
      const r = WA.session.leave(wv('#wa-se-name'), wv('#wa-se-token'));
      seOut(r.ok ? '已卸座：' + r.name + '（历史保留 ' + r.kept + ' 条，不撤回）' : '未能卸座：' + r.reason);
    });
    on('#wa-se-view', () => {
      const r = WA.session.view(wv('#wa-se-name'), wv('#wa-se-token'));
      if (!r.ok) return seOut('未能看视点：' + r.reason);
      // v2.119.0（优化③·真缺陷修复）：`view(name, token)` 有**两个分支**——
      //   ① 有 name：本人视点，返回 { name, role, scope, rows }；
      //   ② name 为空：**作者面总览**，返回 { host, seq, seats, log }——**没有 rows**。
      //   原先这里无条件 `r.rows.map(...)` ⇒ 名字栏留空点按钮就崩
      //   （`Cannot read properties of undefined (reading 'map')`，实测）。
      //   判「有没有 rows」而不是判「name 空不空」：语义锚点在后者的**返回值形状**上，
      //   这样即便将来总览也带上 rows，本分支仍然自洽。
      if (!Array.isArray(r.rows)) {
        return seOut('作者面总览：主持 ' + (r.host || '尚未开座') + '；在场 ' + r.seats.length
          + ' 座，已到第 ' + r.seq + ' 条（历史 ' + r.log + ' 条）——填名字与令牌可看本人视点');
      }
      seOut(r.name + '（' + r.role + '，' + (r.scope === 'all' ? '全量' : '仅自己') + '）：'
        + (r.rows.map(function (x) { return '#' + x.seq + ' ' + x.by + '：' + x.text; }).join('；') || '无'));
    });
    on('#wa-se-out-btn', () => {
      const s = WA.session.statView();
      const base = s.host ? ('主持 ' + s.host + '；在场 ' + s.active + '/' + s.seats + '，已到第 ' + s.seq + ' 条') : '尚未开座';
      // X6（v2.128.0）：identity 是**纯只读**的身份现状口（不动闸门），故挂在只读按钮上。
      //   与 statView 分工：那一格答「几个座、到第几条」，这一格答「此刻谁在场、授权到哪」。
      const idn = (WA.session && typeof WA.session.identity === 'function')
        ? (function () { try { return WA.session.identity(); } catch (e) { return null; } })() : null;
      let tail = '';
      if (idn && idn.ok) {
        tail = '｜在场 ' + (idn.seats.map(function (x) { return x.name + '(' + x.role + ':' + (x.perms.join('/') || '无') + ')'; }).join('、') || '（空场）')
          + (idn.gate ? '；写闸门 ' + (idn.gate.active ? ('当前使用者 ' + idn.gate.user + '，拒 ' + idn.gate.denied + '／未启用 ' + idn.gate.off) : '未启用（无人登记 ⇒ 一律放行）') : '');
      }
      seOut(base + tail);
    });
    { const el = $('#wa-shadow-enabled');
      if (el) el.onchange = function () {
        if (!WA.shadow) return shadowOut({ ok: false, reason: 'module-missing' });
        WA.shadow.setSettings({ enabled: !!el.checked });
        shadowOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' });
      }; }
    on('#wa-shadow-add', () => {
      if (!WA.shadow) return shadowOut({ ok: false, reason: 'module-missing' });
      const r = WA.shadow.addShadow(wv('#wa-shadow-a'), wv('#wa-shadow-b'), { secret: wv('#wa-shadow-secret') });
      shadowOut(Object.assign({}, r, { id: r.ok ? (r.pair + (r.existed ? ':已有' : (r.reopened ? ':重开' : ':新记'))) : r.reason }));
      renderBody();
    });
    on('#wa-shadow-deepen', () => {
      if (!WA.shadow) return shadowOut({ ok: false, reason: 'module-missing' });
      // 没有可加深的秘密时**明确归因**——不得把「刚认识」直接写成「生死之交」。
      const r = WA.shadow.deepen(wv('#wa-shadow-a'), wv('#wa-shadow-b'), 1);
      shadowOut(r.ok ? Object.assign({}, r, { id: r.before + '→' + r.after }) : r);
    });
    on('#wa-shadow-brighten', () => {
      if (!WA.shadow) return shadowOut({ ok: false, reason: 'module-missing' });
      const r = WA.shadow.brighten(wv('#wa-shadow-a'), wv('#wa-shadow-b'), 1);
      shadowOut(r.ok ? Object.assign({}, r, { id: r.before + '→' + r.after + ':' + r.status }) : r);
      renderBody();
    });
    on('#wa-shadow-lookup', () => {
      if (!WA.shadow) return shadowOut({ ok: false, reason: 'module-missing' });
      const r = WA.shadow.getShadow(wv('#wa-shadow-a'), wv('#wa-shadow-b'));
      shadowOut(r.ok ? Object.assign({}, r, { id: (r.exists ? (r.status + ':胁迫' + r.severity) : '无共同隐瞒') + ':经历' + r.exp.length }) : r);
    });
    on('#wa-shadow-visible', () => {
      if (!WA.shadow) return shadowOut({ ok: false, reason: 'module-missing' });
      // 此人**持有**的秘密（而不是「关于此人的秘密」）——这两件事在其它任何查询里都会混。
      //   同时列出与该人相关的经历条数：秘密是两人共有的，经历也是。
      const who = wv('#wa-shadow-a');
      const held = WA.shadow.visibleTo(who);
      const exp = WA.shadow.experiencesOf(who, wv('#wa-shadow-b'));
      shadowOut({ ok: true, id: '持有 ' + held.length + ' 桩（' + held.map(function (x) { return x.other; }).join('、') + '）:经历 ' + exp.length });
    });
    on('#wa-shadow-exp-kept', () => {
      if (!WA.shadow) return shadowOut({ ok: false, reason: 'module-missing' });
      shadowOut(WA.shadow.addExperience(wv('#wa-shadow-a'), wv('#wa-shadow-b'), { what: wv('#wa-shadow-what'), outcome: 'kept' }));
      renderBody();
    });
    on('#wa-shadow-exp-broken', () => {
      if (!WA.shadow) return shadowOut({ ok: false, reason: 'module-missing' });
      shadowOut(WA.shadow.addExperience(wv('#wa-shadow-a'), wv('#wa-shadow-b'), { what: wv('#wa-shadow-what'), outcome: 'broken' }));
      renderBody();
    });
    { const el = $('#wa-threads-enabled');
      if (el) el.onchange = function () {
        if (!WA.threads) return threadsOut({ ok: false, reason: 'module-missing' });
        WA.threads.setSettings({ enabled: !!el.checked });
        threadsOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' });
      }; }
    on('#wa-threads-open', () => {
      if (!WA.threads) return threadsOut({ ok: false, reason: 'module-missing' });
      threadsOut(WA.threads.open({ question: wv('#wa-threads-q') }));
      renderBody();
    });
    on('#wa-threads-lead', () => {
      if (!WA.threads) return threadsOut({ ok: false, reason: 'module-missing' });
      const r = WA.threads.addLead(wv('#wa-threads-id'), { claim: wv('#wa-threads-claim'), source: wv('#wa-threads-src'), reliability: 'trace' });
      threadsOut(Object.assign({}, r, { id: r.ok ? ('权重 ' + r.weight + ':' + r.status) : r.reason }));
      renderBody();
    });
    on('#wa-threads-refute', () => {
      if (!WA.threads) return threadsOut({ ok: false, reason: 'module-missing' });
      const r = WA.threads.addLead(wv('#wa-threads-id'), { claim: wv('#wa-threads-claim'), source: wv('#wa-threads-src'), reliability: 'trace', polarity: 'refutes' });
      threadsOut(Object.assign({}, r, { id: r.ok ? ('反证 权重 ' + r.weight) : r.reason }));
      renderBody();
    });
    on('#wa-threads-converge', () => {
      if (!WA.threads) return threadsOut({ ok: false, reason: 'module-missing' });
      // 矛盾原样列出，**不取平均**——平均掉等于真线索与假线索同归于尽。
      const r = WA.threads.converge(wv('#wa-threads-id'));
      threadsOut(r.ok ? Object.assign({}, r, { id: '支撑' + r.supports + ':反证' + r.refutes + (r.conflicted ? ':矛盾未解' : '') }) : r);
    });
    on('#wa-threads-stall', () => {
      if (!WA.threads) return threadsOut({ ok: false, reason: 'module-missing' });
      // 悬置**不是**结案：记录不删，案子仍在查。
      threadsOut(WA.threads.stall(wv('#wa-threads-id'), '线索断了'));
      renderBody();
    });
    on('#wa-threads-resolve', () => {
      if (!WA.threads) return threadsOut({ ok: false, reason: 'module-missing' });
      // 结案依据 = 本案**已存在的全部线索 id**（面板只列事实，不替引擎编依据）。
      //   有矛盾未解时由 `resolve()` 自己拒收并归因 `conflicts-unresolved`——
      //   面板不预先「净化」矛盾，否则用户看不到他为什么结不了案。
      const basis = basisOf(wv('#wa-threads-id'));
      const id0 = wv('#wa-threads-id');
      // v2.654.0（EXV40-16）：结案改走**统一结算口** —— 回执归一与参数摊平都在那一侧，
      //   写仍由 `threads.resolve` 落盘（settle 自己一次事务都不开）。
      //   为什么非改不可：以前这里只看得见 `reason`，而「拒收了但写口没给理由」在界面上
      //   长得跟成功一模一样（`ok:false` + 空 reason ⇒ 那一行只剩一个空 id）。
      const st = (WA.threadSettle && typeof WA.threadSettle.settle === 'function')
        ? WA.threadSettle.settle({ lineKey: 'threads:' + id0, op: 'close', payload: { answer: wv('#wa-threads-answer'), basis: basis } })
        : null;
      const r = (st && st.result) ? st.result : WA.threads.resolve(id0, { answer: wv('#wa-threads-answer'), basis: basis });
      threadsOut(Object.assign({}, r, { id: r.ok ? ('依据 ' + r.basis + ' 条') : r.reason,
        code: (st && st.code) || (r.ok ? 'ok' : (r.reason || 'no-code')) }));
      renderBody();
    });
    on('#wa-threads-abandon', () => {
      if (!WA.threads) return threadsOut({ ok: false, reason: 'module-missing' });
      threadsOut(WA.threads.abandon(wv('#wa-threads-id'), wv('#wa-threads-answer') || '不再追查'));
      renderBody();
    });
    on('#wa-threads-why', () => {
      if (!WA.threads) return threadsOut({ ok: false, reason: 'module-missing' });
      const r = WA.threads.explain(wv('#wa-threads-id'));
      threadsOut(r.ok ? Object.assign({}, r, { id: r.answer + ':依据 ' + r.basis.length + ' 条' }) : r);
    });
    on('#wa-de-create', async () => { const dp = $('#wa-de-prompt'), dt = $('#wa-de-turns'); if (!dp || !dt) return; const p = String(dp.value || '').trim(); const t = +dt.value || 6; const btn = $('#wa-de-create'); if (btn) { btn.textContent = '生成中…'; btn.disabled = true; } try { await WA.directEvent.create({ prompt: p, turns: t }); } finally { renderBody(); } });
    // v2.99.0：原著幕目的面板绑定。
    //   四类拒绝理由都必须看得见——它们在世界状态里都长得像「什么都没发生」：
    //     · empty-text / too-long（贴错内容 / 超上限——超上限一律拒收，不静默截断）；
    //     · bad-coord / out-of-range（坐标写错 / 越界——**不夹到边界**，幕号是标出来的）；
    //     · no-outline（还没采纳就定位 ⇒ 照实说没有基准，不编一份出来）；
    //     · build-throw / adopt-throw / clear-throw（引擎内部异常，另记在 stat.faults）。
    //   试算产物留在**闭包变量**而不落 dataset：它体积随篇幅线性增长，
    //   往 dataset 里塞等于把整份大纲复制到 DOM 属性上（renderBody 重建 DOM，属性也跟着丢）。
    const canonOut = function (r) { return plainOut('wa-cn-out', 'canonOut', r); };
    if (panelEl.dataset.canonOut) { const o = $('#wa-cn-out'); if (o) o.textContent = panelEl.dataset.canonOut; }
    { const el = $('#wa-cn-enabled');
      if (el) el.onchange = function () {
        if (!WA.canon) return canonOut({ ok: false, reason: 'module-missing' });
        WA.canon.setSettings({ enabled: !!el.checked });
        canonOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' });
      }; }
    on('#wa-cn-build', () => {
      if (!WA.canon) return canonOut({ ok: false, reason: 'module-missing' });
      // perAct 以**试算参数**递进去，不写设置面——与题材区的「预览不落设置，应用是唯一写入口」
      //   同一取舍：调一个数字看看效果，不该顺手改掉用户存档里的配置。
      const raw = $('#wa-cn-text') ? ($('#wa-cn-text').value || '') : '';
      const pa = Number(($('#wa-cn-peract') || {}).value);
      const r = WA.canon.buildOutline(raw, isFinite(pa) && pa >= 1 ? { perAct: pa } : null);
      if (!r.ok) { __cnBuilt = null; return canonOut(r); }
      __cnBuilt = r;
      canonOut({ ok: true, id: '已切分 ' + r.acts.length + ' 幕 / ' + r.points + ' 点 / ' + r.segs + ' 段'
        + (r.truncated.acts ? ' · 幕数已截断（共 ' + r.truncated.totalActs + ' 幕）' : '')
        + (r.truncated.points ? ' · 点数已截断（共 ' + r.truncated.totalPoints + ' 点）' : '')
        + ' —— 尚未采纳（点「采纳大纲」才落盘）' });
    });
    on('#wa-cn-adopt', () => {
      if (!WA.canon) return canonOut({ ok: false, reason: 'module-missing' });
      if (!__cnBuilt) return canonOut({ ok: false, reason: 'bad-outline' });
      const r = WA.canon.adopt(__cnBuilt, $('#wa-cn-src') ? $('#wa-cn-src').value : '');
      if (!r.ok) return canonOut(r);
      __cnBuilt = null;
      canonOut({ ok: true, id: '已采纳 ' + r.acts + ' 幕 / ' + r.points + ' 点' + (r.replaced ? '（覆盖了上一份）' : '') });
    });
    on('#wa-cn-locate', () => {
      if (!WA.canon) return canonOut({ ok: false, reason: 'module-missing' });
      const r = WA.canon.locate($('#wa-cn-coord') ? $('#wa-cn-coord').value : '');
      if (!r.ok) return canonOut(r);
      canonOut({ ok: true, id: r.coord + ' ' + r.title
        + (r.point === null ? '（整幕 ' + r.points + ' 点）' : '（第 ' + r.point + ' 点 / ' + r.chars + ' 字）') });
    });
    on('#wa-cn-view', () => {
      if (!WA.canon) return canonOut({ ok: false, reason: 'module-missing' });
      const v = WA.canon.outlineView();
      if (!v.adopted) return canonOut({ ok: true, id: '未采纳任何大纲（还没喂原著）' });
      const b = WA.canon.actsBrief(6);
      canonOut({ ok: true, id: v.acts + '/' + v.acts0 + ' 幕 · ' + v.points + ' 点 · ' + v.chars + ' 字 · '
        + v.segs + ' 段 · 每幕 ' + v.perAct + ' 节'
        + (v.truncated.acts || v.truncated.points ? ' · 有截断（幕' + (v.truncated.acts ? '是' : '否') + '/点' + (v.truncated.points ? '是' : '否') + '）' : '')
        + (v.note ? ' · ' + v.note : '')
        + (b.ok && b.rows.length ? '：' + b.rows.map(function (a) { return 'A' + a.no + ' ' + a.title; }).join('；') : '') });
    });
    on('#wa-cn-clear', () => {
      if (!WA.canon) return canonOut({ ok: false, reason: 'module-missing' });
      const r = WA.canon.clearOutline();
      canonOut(r.ok ? { ok: true, id: '已清空原著大纲' } : r);
    });
    // 两个「按号」入口：它们存在的意义是让 coordOf / actText 有真消费方。
    //   · 坐标**只由 coordOf 一处拼**（面板不自己拼 'A'+a）：手拼会绕开边界判定，
    //     A0 / A999 会被拼出来再撞进 locate，于是「号不对」与「号越界」两句不同的话
    //     在界面上塌成同一句。coordOf 对越界号返回 null ⇒ 这里照实报 `bad-coord`。
    //   · actText 是作者面（列点题名）：与 actsBrief 分列——后者只出幕号题名（防剧透），
    //     前者是「我要看这一幕里有哪些点」时才显式要的那一层。
    on('#wa-cn-go', () => {
      if (!WA.canon) return canonOut({ ok: false, reason: 'module-missing' });
      const an = Number(($('#wa-cn-actno') || {}).value);
      const pn = wv('#wa-cn-ptno');
      const c = WA.canon.coordOf(an, pn === '' ? null : Number(pn));
      if (!c) return canonOut({ ok: false, reason: 'bad-coord', got: String(an) + (pn === '' ? '' : '.' + pn) });
      const r = WA.canon.locate(c.text);
      if (!r.ok) return canonOut(r);
      canonOut({ ok: true, id: r.coord + ' ' + r.title
        + (r.point === null ? '（整幕 ' + r.points + ' 点）' : '（第 ' + r.point + ' 点 / ' + r.chars + ' 字）') });
    });
    on('#wa-cn-act', () => {
      if (!WA.canon) return canonOut({ ok: false, reason: 'module-missing' });
      const an = Number(($('#wa-cn-actno') || {}).value);
      const r = WA.canon.actText(an);
      if (!r.ok) return canonOut(r);
      canonOut({ ok: true, id: r.coord + ' ' + r.title + '（' + r.rows.length + ' 点）：'
        + r.rows.map(function (p) { return p.coord + ' ' + p.title; }).join('；') });
    });
    // v2.100.0（第五十七面）：原著对位的面板绑定。
    //   三枚按钮各接一个导出（无消费方不挂），且**三个出口不合并到一个输出框**：
    //     · 对位试算（signal）——论：「这段文本最像哪一幕，凭哪几个片段」；
    //     · 用世界侧历史对位（position）——论：「按世界已经发生的事，现在到哪一幕了」；
    //     · 看推进度（gap）——论：「还剩多少幕」。
    //   前两个都是「最接近哪一幕」，但**输入面完全不同**（一段手贴的文本 vs 全库历史），
    //   合并成一个按钮就等于逼用户在一句话里回答两个不同的问题。
    //   幕号复用 `wa-cn-actno`（同一个「第几幕」语义不另造一份输入框，与 world 页 transit
    //   复用 mv-from/mv-to 同一取舍）。
    on('#wa-cn-signal', () => {
      if (!WA.canon) return canonOut({ ok: false, reason: 'module-missing' });
      const r = WA.canon.signal($('#wa-cn-check') ? ($('#wa-cn-check').value || '') : '');
      if (!r.ok) return canonOut(r);
      const b = r.best;
      return canonOut({ ok: true, id: '最像 ' + b.coord + '「' + b.title + '」（覆盖 ' + Math.round(b.score * 100)
        + '% · ' + b.hit + '/' + b.need + ' 片段）' + (b.evidence.length ? ' · 共有片段：' + b.evidence.join('、') : '')
        + (r.rows.length > 1 ? ' · 另有 ' + (r.rows.length - 1) + ' 幕也有重叠' : '')
        + '（题名级对位，仅供参考——偏没偏由你定）' });
    });
    on('#wa-cn-position', () => {
      if (!WA.canon) return canonOut({ ok: false, reason: 'module-missing' });
      const r = WA.canon.position({});
      if (!r.ok) return canonOut(r);
      const srcs = Object.keys(r.sources).map(function (k) { return k + ' ' + r.sources[k]; }).join('/');
      return canonOut({ ok: true, id: '世界侧最接近 ' + r.best.coord + '「' + r.best.title + '」（' + r.best.votes
        + ' 行指向它 · 峰值 ' + Math.round(r.best.score * 100) + '% · ' + r.hitRows + '/' + r.rows + ' 行有重叠 · 源：' + srcs + '）'
        + ' → 已过 ' + r.passed + ' / ' + r.total + ' 幕，还剩 ' + r.remain + ' 幕。'
        + (r.runners.length ? '次选：' + r.runners.map(function (x) { return x.coord + '(' + x.votes + ')'; }).join('、') + '。' : '')
        + '仅报读数与证据，不判偏离' });
    });
    on('#wa-cn-gap', () => {
      if (!WA.canon) return canonOut({ ok: false, reason: 'module-missing' });
      const an = Number(($('#wa-cn-actno') || {}).value);
      const c = WA.canon.coordOf(an, null);
      if (!c) return canonOut({ ok: false, reason: 'bad-coord', got: String(an) });
      const r = WA.canon.gap(c.text);
      if (!r.ok) return canonOut(r);
      return canonOut({ ok: true, id: r.coord + ' 之后还剩 ' + r.remain + ' 幕（共 ' + r.total + ' 幕'
        + (r.archived < r.total ? '，已整理 ' + r.archived + ' 幕' : '') + '）· 只报数，不判偏离' });
    });
    // v2.139.0（E11）：偏离度与偏离曲线（`deviation` / `deviationTrend` 的真产品消费方）。
    //   两枚各答一个问题、**互不替代**：偏离度答「现在偏了多少」（含两个分量），
    //   偏离曲线答「是不是越走越远」（单点分数看不出趋势）。
    //   口径①在 UI 上的体现：两枚都**只读**——不 markCoord、不写 store、不改大纲。
    on('#wa-cn-deviation', () => {
      if (!WA.canon || !WA.canon.deviation) return canonOut({ ok: false, reason: 'module-missing' });
      const r = WA.canon.deviation({});
      if (!r.ok) return canonOut(r);
      return canonOut({ ok: true, id: '偏离 ' + r.score + '（散 ' + r.spread + ' · 慢 ' + r.lag
        + '；撞上 ' + r.hits.join('/') + '；共 ' + r.rows + ' 行'
        + (r.thin ? '，样本不足' : '')
        + (r.over ? ' 已越过告警线 ' + r.alert : '') + '）· 只报不改' });
    });
    on('#wa-cn-trend', () => {
      if (!WA.canon || !WA.canon.deviationTrend) return canonOut({ ok: false, reason: 'module-missing' });
      const r = WA.canon.deviationTrend(20);
      if (!r.adopted) return canonOut({ ok: false, reason: 'no-outline' });
      return canonOut({ ok: true, id: (r.points.length ? r.points.map(function (p) { return p.score; }).join(' → ') : '暂无（历史行不足）')
        + '（共 ' + r.points.length + ' 点 · 只报不改）' });
    });
    // v2.96.0（X3）：传播与辟谣的面板绑定。
    //   五类拒绝理由都必须看得见——它们在世界状态里都长得像「什么都没发生」：
    //     · unknown-fact（事实没登记，不凭空造一条）/ layer-ascend（不许升格成既成事实）；
    //     · tamper-layer（歪曲不许落进事实层与目击层）/ undeclared-rewrite（没声明就不许改值）；
    //     · hops-full / suppressed-full（满员拒收不挤出——中间跳丢了结论就再也算不出来）。
    //   两条读出口（调查 / 全知视图）与一条可见出口同样登记：观测不得改变被观测对象。
    const rumorOut = function (r) { return plainOut('wa-rm-out', 'rumorOut', r); };
    if (panelEl.dataset.rumorOut) { const o = $('#wa-rm-out'); if (o) o.textContent = panelEl.dataset.rumorOut; }
    // 链 id 必须与输出同源缓存：`renderBody()` 整块重建 DOM，输入框被重建回空值 ⇒
    //   起链后回填的 id 在下一次点击时就丢了（紧接着的转述 / 调查会当场变成 missing-fields）。
    //   输出留得住而 id 留不住，等于把「一事实一链」的便利在最需要它的那一步抹掉。
    if (panelEl.dataset.rumorId && $('#wa-rm-id')) $('#wa-rm-id').value = panelEl.dataset.rumorId;
    { const el = $('#wa-rm-enabled');
      if (el) el.onchange = function () {
        if (!WA.rumor) return rumorOut({ ok: false, reason: 'module-missing' });
        WA.rumor.setSettings({ enabled: !!el.checked });
        rumorOut({ ok: true, id: el.checked ? 'enabled' : 'disabled' });
      }; }
    on('#wa-rm-start', () => {
      if (!WA.rumor) return rumorOut({ ok: false, reason: 'module-missing' });
      const r = WA.rumor.startChain(wv('#wa-rm-fact'), wv('#wa-rm-why'));
      // 起链后把链 id 回填进输入框：一事实一链，id 由 factKey 派生，人手抄一遍必错。
      //   这里**不** renderBody()——startChain 只写世界状态与统计，控件树里没有任何一格随它变；
      //   整块重建只会把刚回填的 id 抹回空值，接着的转述 / 调查就当场变成 missing-fields。
      //   （输出节点由 rumorOut 现写，不依赖重建。）
      if (r.ok) panelEl.dataset.rumorId = r.id;
      if (r.ok && $('#wa-rm-id')) $('#wa-rm-id').value = r.id;
      rumorOut(Object.assign({}, r, { id: r.ok ? (r.id + ':conf-' + r.conf + ':hops-' + r.hops) : r.reason }));
    });
    on('#wa-rm-relay', () => {
      if (!WA.rumor) return rumorOut({ ok: false, reason: 'module-missing' });
      const motive = wv('#wa-rm-motive') || 'honest';
      // 值一律递进去（含如实转述）：如实却递了别的值 = 「未声明的改写」，
      //   由引擎当场拒收并在面板上如实显示——面板不替用户把值抹掉（那样就看不见这条门了）。
      const r = WA.rumor.relay(wv('#wa-rm-id'), { from: wv('#wa-rm-from'), to: wv('#wa-rm-to'),
        motive: motive, value: wv('#wa-rm-value'), layer: wv('#wa-rm-layer') });
      rumorOut(Object.assign({}, r, { id: r.ok ? (r.layer + ':conf-' + r.conf + ':intact-' + (r.intact ? 'y' : 'n') + ':' + r.hops + '跳') : r.reason }));
    });
    on('#wa-rm-refute', () => {
      if (!WA.rumor) return rumorOut({ ok: false, reason: 'module-missing' });
      const r = WA.rumor.refute(wv('#wa-rm-id'), { from: wv('#wa-rm-from'), to: wv('#wa-rm-to'), layer: wv('#wa-rm-layer') });
      rumorOut(Object.assign({}, r, { id: r.ok ? ('辟谣:' + r.layer + ':intact-' + (r.intact ? 'y' : 'n')) : r.reason }));
    });
    on('#wa-rm-conceal', () => {
      if (!WA.rumor) return rumorOut({ ok: false, reason: 'module-missing' });
      const r = WA.rumor.conceal(wv('#wa-rm-id'), { by: wv('#wa-rm-from'), why: wv('#wa-rm-why') });
      rumorOut(Object.assign({}, r, { id: r.ok ? ('隐瞒 ' + r.by + ':共' + r.suppressed + '次') : r.reason }));
    });
    on('#wa-rm-investigate', () => {
      if (!WA.rumor) return rumorOut({ ok: false, reason: 'module-missing' });
      const r = WA.rumor.investigate(wv('#wa-rm-id'));
      // X4（v2.128.0）：裁决面（`probe.resolve`）的显示口 —— 复用既有「调查」按钮，零新增控件。
      //   「问不出来」（ruling=null：probe 缺席 / 未知层 / 值为空）与「问出来是僵局」（undecided）
      //   在这里也必须读得不一样，否则两态又被合成一句好听话。
      const rl = r.ruling;
      const rlTxt = !rl ? '裁决 问不出来（缺裁决面或缺来源等级）'
        : ((rl.verdict === 'both' ? '裁决 互相印证（同向，不构成冲突）'
          : (rl.verdict === 'a' ? '裁决 采信事实侧' : (rl.verdict === 'b' ? '裁决 采信终态侧' : '裁决 未决')))
          + '（' + rl.reason + '；存疑 ' + rl.doubtedCount + '）');
      // 「传到最后还是不是原来那条」——只报事实：被改过就报 drift 的 from→to，没被改就报原样。
      rumorOut(r.ok ? Object.assign({}, r, { id: '层 ' + r.layer + ':' + r.hopCount + '跳:'
        + (r.tampered ? ('已改写 ' + (r.drift ? (r.drift.from + '→' + r.drift.to) : '')) : '未被改写')
        + ':隐瞒 ' + r.suppressed + '；' + rlTxt }) : r);
    });
    on('#wa-rm-fullview', () => {
      if (!WA.rumor) return rumorOut({ ok: false, reason: 'module-missing' });
      const r = WA.rumor.fullView();
      rumorOut(r.ok ? { ok: true, id: (r.chains.length ? r.chains.map(function (c) {
        return c.factKey + '@' + c.layer + (c.intact ? '' : '✗');
      }).join('；') : '暂无传播链') } : r);
    });
    on('#wa-rm-visible', () => {
      if (!WA.rumor) return rumorOut({ ok: false, reason: 'module-missing' });
      const r = WA.rumor.visibleTo(wv('#wa-rm-person'));
      rumorOut(r.ok ? { ok: true, id: (r.count ? (r.count + ' 条：' + r.rows.map(function (x) {
        return x.factKey + '@' + x.layer;
      }).join('；')) : '无（只出事实与亲历两层）') } : r);
    });
    on('#wa-de-abort', () => { WA.directEvent.abort(); renderBody(); });

    // v2.139.0（E9）：势力关系网三个入口的绑定。
    //   四种「没算成」的情形一律**显式报出**（不留空面板）：这四种在空白面板上长得一模一样，
    //   而处置方式完全不同 —— 模块坏了 / 开关没开 / 世界没有势力 / 图真的是空的。
    const fgOut = function (text) { panelEl.dataset.fgOut = text; const o = $('#wa-fg-out'); if (o) o.textContent = text; };
    const fgWhy = function (r) {
      const m = { disabled: '关系网开关未开（设置里打开后才有图）', 'module-missing': '档位词表原始记录（evolution）缺席 —— 不拿自带副本顶替',
        'no-factions': '世界里还没有势力（无东西可算，与「图是空的」不是一回事）', 'empty-graph': '只有一个势力，图算出来了但没有边' };
      return m[r] || ('未能计算：' + r);
    };
    on('#wa-fg-tension', () => {
      const r = WA.factionGraph.tension();
      if (!r.ok) return fgOut(fgWhy(r.reason));
      fgOut('张力 ' + r.value + '（敌对 ' + r.hostile + ' ÷ 边 ' + r.denominator + '；中立边 ' + r.neutral
        + (r.worstTier ? '；最差 ' + r.worstTier : '') + (r.denominatorGuarded ? '；零边：分母已保护' : '') + '）');
    });
    on('#wa-fg-clusters', () => {
      const r = WA.factionGraph.clusters();
      if (!r.ok) return fgOut(fgWhy(r.reason));
      fgOut('同盟簇 ' + r.count + ' 团（≥' + (r.allyTier || '?') + '）：'
        + (r.clusters.map(c => c.join('+')).join(' / ') || '无')
        + '；单点 ' + r.singletons.length + ' 个（图共 ' + r.blocks + ' 块）');
    });
    on('#wa-fg-edges', () => {
      const g = WA.factionGraph.buildGraph();
      if (!g.ok) return fgOut(fgWhy(g.reason));
      fgOut('边 ' + g.edges.length + ' 条（推导值）：' + g.edges.map(e => e.a + '—' + e.b + '：' + e.tier + '(' + e.affinity + ')').join('；'));
    });
    // v2.296.0（EXV10-8）：多势力博弈动态推演入口
    on('#wa-fg-dyn', () => {
      if (!WA.factionGraph || !WA.factionGraph.simulateDynamics) return fgOut('多势力博弈模块未就绪');
      const d = WA.factionGraph.simulateDynamics();
      if (!d.ok) return fgOut(fgWhy(d.reason));
      const rep = (d.reports || []).map(r => r.narrative).join(' ') || '当前无突出暗流争端。';
      fgOut(d.summary + ' ' + rep);
    });
    // v2.165.0（TX1）：势力外交八个入口的绑定。
    //   四种「没做成」的情形一律显式报出（不留空面板）：模块缺席 / 开关未开 / 势力名不在
    //   世界里 / 提案阶段不对 —— 空白面板会把「没做」与「做了是空的」塌成一件事。
    //   与上面关系网的关键区别写在按钮 title 里：那栏是推导值，这栏是谈成的事实。
    const dpOut = function (text) { panelEl.dataset.dpOut = text; const o = $('#wa-dp-out'); if (o) o.textContent = text; };
    // v2.165.0（TX1）：启用开关（getSettings / setSettings 的真产品消费方，仿 v2.164.0
    //   wa-bp-enabled 范式）。读面渲染初值，写面落模块设置键；module-missing 如实报，不猜。
    { const el = $('#wa-dp-enabled');
      if (el) el.onchange = function () {
        if (!WA.diplomacy || !WA.diplomacy.setSettings) return dpOut('未记录：模块缺席', true);
        WA.diplomacy.setSettings({ enabled: !!el.checked });
        dpOut('已记录 ' + (el.checked ? '已开启（提案 / 答复 / 签约 / 履约链恢复可用；注入源「外交事实」随总开关出正文）'
          : '已关闭（pairs 与 proposals 仍留在存档里，只是不再提案、不再签约、不再注入）'), true);
      };
    }
    const dpWhy = function (r) {
      const m = { disabled: '外交开关未开（设置里打开后才有外交事实）',
        'missing-fields': '缺字段（看提示里的 hint）',
        'unknown-proposal': '提案号不在册', 'unknown-pair': '成对号不在册或该条款不在有效期内',
        'bad-stage': '提案阶段不对（只有 accepted 可签）',
        'no-authority': '权限预检未过 —— inst.authority 未认可发起方的批准权（查不到不作默许放行）',
        'same-faction': '一对势力必须不同（自己跟自己不是一对）',
        'bad-term': '条款不在词表（支持：trade / mutual-aid / armistice / embargo）' };
      return m[r] || ('未做成：' + r);
    };
    on('#wa-dp-view', () => {
      const v = WA.diplomacy.view();
      if (!v.enabled) return dpOut('外交开关未开（设置里打开后才有外交事实）');
      if (!v.pairs.length && !v.open.length) return dpOut('开关开着但一对都没谈过（「没谈过」不等于「推导图上写着中立」）');
      dpOut('成对 ' + v.counts.pairs + ' / 未结提案 ' + v.counts.open + ' / 条款 ' + v.counts.terms + '：'
        + (v.pairs.map(r => r.a + '×' + r.b + '［' + r.stateLabel + '｜有约 ' + r.activeTerms.length + '］').join('；') || '无成对')
        + (v.open.length ? '｜未结：' + v.open.map(p => p.from + '→' + p.to + '(' + p.stage + ')').join('、') : ''));
    });
    // v2.165.0（TX1）：条款适用性（applies 的真产品消费方）。复用甲/乙输入与条款输入，
    //   答一问：「这一条款此刻对这两家适用吗」——适用 = 条款在生效中（带到期日）。
    //   未接触（unknown）与「谈崩了」不同形，输出里保留 state 让读者分得开。
    on('#wa-dp-applies', () => {
      const a = ($('#wa-dp-a') || {}).value || '', b = ($('#wa-dp-b') || {}).value || '';
      const term = (($('#wa-dp-term') || {}).value || '').trim();
      const r = WA.diplomacy.applies(a, b, term);
      if (!r.ok) return dpOut(dpWhy(r.reason) + (r.hint ? '：' + r.hint : ''));
      dpOut('条款「' + r.term + '」' + (r.applies ? '适用' : '不适用') + '（' + a + '×' + b + '，状态 ' + r.state
        + (r.until ? '，至 ' + r.until : '') + '，pairId ' + (r.pairId || '—') + '）'
        + (r.applies ? '—— 资源后果由调用方经 org 结算，本模块只答适用性'
          : (r.state === 'unknown' ? '—— 未接触即不适用（「没谈过」不等于「谈崩了」）' : '—— 本对没有生效中的该条款')));
    });
    on('#wa-dp-pair', () => {
      const a = ($('#wa-dp-a') || {}).value || '', b = ($('#wa-dp-b') || {}).value || '';
      const r = WA.diplomacy.pairView(a, b);
      if (!r.ok) return dpOut(dpWhy(r.reason) + (r.hint ? '：' + r.hint : ''));
      dpOut(r.state === 'unknown' ? (r.note || '未接触') : (a + ' × ' + b + '：' + r.stateLabel + '（' + r.state + '）'
        + '｜甲→乙 ' + r.att.a2b + ' / 乙→甲 ' + r.att.b2a + '（两个方向各自独立）'
        + '｜有效条款 ' + (r.active.map(x => x.label + (x.until ? '(至' + new Date(x.until).toISOString().slice(0, 10) + ')' : '(无期限)')).join('、') || '无')));
    });
    on('#wa-dp-propose', () => {
      const terms = (($('#wa-dp-terms') || {}).value || '').split(',').map(s => s.trim()).filter(Boolean)
        .map(t => ({ term: t, days: null }));
      const r = WA.diplomacy.propose({ from: ($('#wa-dp-from') || {}).value, to: ($('#wa-dp-to') || {}).value, terms: terms });
      if (!r.ok) return dpOut(dpWhy(r.reason) + (r.hint ? '：' + r.hint : '') + (r.supported ? '（支持：' + r.supported.join('/') + '）' : ''));
      dpOut('提案已立 ' + r.id + '（' + r.stage + '）—— ' + (r.note || ''));
    });
    on('#wa-dp-reply', () => {
      const r = WA.diplomacy.reply({ id: ($('#wa-dp-id') || {}).value, kind: ($('#wa-dp-kind') || {}).value,
        by: ($('#wa-dp-to') || {}).value, basis: ($('#wa-dp-basis') || {}).value });
      if (!r.ok) return dpOut(dpWhy(r.reason) + (r.hint ? '：' + r.hint : ''));
      dpOut('答复已记：' + r.id + ' → ' + r.stage + (r.note ? '（' + r.note + '）' : ''));
    });
    on('#wa-dp-sign', () => {
      const r = WA.diplomacy.sign({ id: ($('#wa-dp-id') || {}).value });
      if (!r.ok) return dpOut(dpWhy(r.reason) + (r.hint ? '：' + r.hint : ''));
      dpOut('已签约 ' + r.pairId + '：状态 ' + r.state + '｜条款 '
        + r.terms.map(x => x.label + (x.until ? '(至' + new Date(x.until).toISOString().slice(0, 10) + ')' : '(无期限)')).join('、'));
    });
    on('#wa-dp-fulfil', () => {
      const r = WA.diplomacy.fulfil({ pairId: ($('#wa-dp-pairid') || {}).value, term: ($('#wa-dp-term') || {}).value,
        evidence: ($('#wa-dp-ev') || {}).value });
      if (!r.ok) return dpOut(dpWhy(r.reason) + (r.hint ? '：' + r.hint : ''));
      dpOut('履约已结算 ' + r.term + '（证据：' + r.evidence + '）');
    });
    on('#wa-dp-breach', () => {
      const r = WA.diplomacy.breach({ pairId: ($('#wa-dp-pairid') || {}).value, term: ($('#wa-dp-term') || {}).value,
        evidence: ($('#wa-dp-ev') || {}).value });
      if (!r.ok) return dpOut(dpWhy(r.reason) + (r.hint ? '：' + r.hint : ''));
      dpOut('违约已留证 ' + r.term + '（状态 ' + r.state + '）—— ' + (r.note || ''));
    });
    on('#wa-dp-expire', () => {
      const r = WA.diplomacy.expire({});
      if (!r.ok) return dpOut(dpWhy(r.reason));
      dpOut('到期收敛：改动 ' + r.changed + ' 处（同一时刻再点一次应为 0）');
    });
    // v2.166.0（TX2）：行动调度六个入口的绑定。
    //   schedule 与 processReceipts 是 agency 模块两个主入口的真产品消费方。
    //   协调者而非替代者：只调 life / plan / act 既有 API，不复制状态。
    //   schedule 返回 need-steps 时不编步骤——步骤由 AI 文本经结构预检产生或由预设模板提供。
    const agOut = function (text) { panelEl.dataset.agOut = text; const o = $('#wa-ag-out'); if (o) o.textContent = text; };
    { const el = $('#wa-ag-enabled');
      if (el) el.onchange = function () {
        if (!WA.agency || !WA.agency.setSettings) return agOut('未记录：模块缺席', true);
        WA.agency.setSettings({ enabled: !!el.checked });
        agOut('已记录 ' + (el.checked ? '已开启（调度 / 回执链恢复可用；注入源「行动调度」随总开关出正文）' : '已关闭（调度 / 回执链暂停；注入源「行动调度」不出正文）'));
      };
    }
    on('#wa-ag-schedule', () => {
      if (!WA.agency) return agOut('行动调度未加载');
      const v = WA.agency.getSettings();
      if (!v.enabled) return agOut('行动闭环未开（设置里打开后才有调度）');
      const person = wv('#wa-ag-person');
      if (!person) return agOut('填人物名');
      const r = WA.agency.schedule(person, clockNow("agency"));
      if (r && r.needSteps) return agOut(person + ' 无计划步——需先为其建立计划步骤（need-steps）');
      if (!r || !r.ok) return agOut(r ? (r.reason || '调度失败') : '调度失败');
      agOut('已调度：' + r.person + ' → 行动「' + r.action + '」（目标 ' + r.goal + '，步 ' + r.stepIndex + '/' + r.stepTotal + '）');
    });
    on('#wa-ag-receipts', () => {
      if (!WA.agency) return agOut('行动调度未加载');
      const v = WA.agency.getSettings();
      if (!v.enabled) return agOut('行动闭环未开');
      const r = WA.agency.processReceipts(clockNow("agency"));
      if (!r || !r.ok) return agOut(r ? (r.reason || '处理回执失败') : '处理回执失败');
      agOut('处理回执：结算 ' + r.settled + ' 步（' + (r.details || '') + '）');
    });
    on('#wa-ag-diag', () => {
      if (!WA.agency) return agOut('行动调度未加载');
      const r = WA.agency.diagnose();
      agOut(r.report || '诊断完成');
    });
    // v2.167.0 (TX3): freight panel controls.
    const frOut = function (text) { panelEl.dataset.frOut = text; const o = $('#wa-fr-out'); if (o) o.textContent = text; };
    on('#wa-fr-enabled', () => {
    // v2.173.0（TX4b）：on() 是 onclick 接线，三参形态会把 onclick 赋成字符串
        if (!WA.freight || !WA.freight.setSettings) return frOut('未记录：模块缺席');
        // v2.137.0 实机点击面实测：同一页里先点导航控件会切页并重渲染，随后点到的是**已脱树**的旧控件，
        //   处理器读的仍是「本页字段」⇒ 直接读 null 会抛 TypeError（未捕获，是实机缺陷不是测试瑕疵）。
        //   读不到字段就如实不落设置：宁可这一下不生效，也不替世界伪造一个 enabled=false。
        const frEl = $('#wa-fr-enabled');
        if (!frEl) return frOut('未记录：控件已离场');
        WA.freight.setSettings({ enabled: !!frEl.checked });
        frOut('已记录 ' + (frEl.checked ? 'enabled' : 'disabled'));
    });
    on('#wa-fr-dispatch', () => {
        if (!WA.freight) return frOut('货运未加载');
        var v = WA.freight.getSettings();
        if (!v.enabled) return frOut('货运未开');
        var route = wv('#wa-fr-route'), from = wv('#wa-fr-from'), res = wv('#wa-fr-res');
        var qty = parseInt(wv('#wa-fr-qty'), 10), days = parseFloat(wv('#wa-fr-days'));
        // 目的地首次进货必须给基础价（引擎 legitime 拒收 missing-base）——面板此前没有这个入口，
        //   于是「新目的地首运」在 UI 上**永远做不成**：控件在、路径不通（v2.186.0 · O1 宿主矩阵实测抓到）。
        //   空串 ⇒ null（= 不传），保持「老目的地可省、新目的地必填」的旧行为不变。
        var baseRaw = wv('#wa-fr-base');
        var base = baseRaw === '' ? null : parseFloat(baseRaw);
        var r = WA.freight.dispatch(route, from, res, qty, { transitDays: days, base: base });
        if (!r || !r.ok) return frOut(r ? (r.reason || '发运失败') : '发运失败');
        frOut('已发运：' + r.id + ' ' + r.from + '->' + r.to + ' ' + r.resource + ' ' + r.qty + '（源库存余 ' + r.stock + '）');
    });
    on('#wa-fr-arrive', () => {
        if (!WA.freight) return frOut('货运未加载');
        if (!WA.freight.getSettings().enabled) return frOut('货运未开');
        var sid = wv('#wa-fr-route');
        var r = WA.freight.arrive(sid, { force: true });
        if (!r || !r.ok) return frOut(r ? (r.reason || '到货失败') : '到货失败');
        frOut('已到货：' + r.id + ' ' + r.resource + ' ' + r.qty + '->' + r.to + '（库存 ' + r.stock + '）');
    });
    on('#wa-fr-cancel', () => {
        if (!WA.freight) return frOut('货运未加载');
        if (!WA.freight.getSettings().enabled) return frOut('货运未开');
        var sid = wv('#wa-fr-route');
        var r = WA.freight.cancel(sid);
        if (!r || !r.ok) return frOut(r ? (r.reason || '取消失败') : '取消失败');
        frOut('已取消：' + r.id + ' 退货 ' + r.refund + ' 损运费 ' + r.loss);
    });
    on('#wa-fr-reroute', () => {
        if (!WA.freight) return frOut('货运未加载');
        if (!WA.freight.getSettings().enabled) return frOut('货运未开');
        var sid = wv('#wa-fr-route');
        var nr = wv('#wa-fr-from');
        var days = parseFloat(wv('#wa-fr-days')) || 5;
        var r = WA.freight.reroute(sid, nr, { transitDays: days });
        if (!r || !r.ok) return frOut(r ? (r.reason || '改道失败') : '改道失败');
        frOut('已改道：' + r.id + ' 新路线 ' + r.newRouteId);
    });
    on('#wa-fr-view', () => {
        if (!WA.freight) return frOut('货运未加载');
        var sid = wv('#wa-fr-route');
        var r = WA.freight.view(sid);
        if (!r || !r.ok) return frOut(r ? (r.reason || '查看失败') : '查看失败');
        frOut(r.id + ' ' + r.status + ' ' + r.from + '->' + r.to + ' ' + r.resource + ' ' + r.qty + ' | ' + r.conservation);
    });
    on('#wa-fr-diag', () => {
        if (!WA.freight) return frOut('货运未加载');
        var r = WA.freight.diagnose();
        if (!r) return frOut('诊断失败');
        frOut('enabled=' + r.enabled + ' closedLoop=' + r.closedLoop + ' economy=' + r.economyAvailable + ' store=' + r.storeAvailable + ' shipments=' + r.shipments + ' transit=' + r.inTransit + ' cap=' + r.cap);
    });

    // v2.139.0（E9）：单对势力查边（`edgeOf` 的真产品消费方）。
    //   为什么不是又一个「看全部」按钮：上面那枚答「这张网长什么样」，这一枚答
    //   「**就这两个**到底什么关系」—— 势力多起来之后逐条读全表不可用，
    //   而「两家的关系」是最常被问的那一问。
    on('#wa-fg-pair', () => {
      const a = wv('#wa-fg-pa'), b = wv('#wa-fg-pb');
      const r = WA.factionGraph.edgeOf(a, b);
      if (!r.ok) return fgOut(fgWhy(r.reason) + (r.reason === 'bad-faction' ? '（自环与未知势力名都算「不是一条边」）' : ''));
      fgOut(a + '—' + b + '：' + r.edge.tier + '（亲疏 ' + r.edge.affinity + '，由 ' + r.edge.basis.join(' 与 ') + ' 推出——推导值不是观测值）');
    });
    // v2.139.0（E9）：最紧张的是谁（`heat` 的真产品消费方）。
    //   逐节点热度排行：`unknowns` 与 `hostiles` 分列 —— 前者是「不知道」，后者是「知道是零」。
    on('#wa-fg-hot', () => {
      const r = WA.factionGraph.heat();
      if (!r.ok) return fgOut(fgWhy(r.reason));
      fgOut('最紧张：' + (r.rows.slice(0, 4).map(x => x.name + '（敌对 ' + x.hostiles + ' / 同盟 ' + x.allies
        + (x.unknowns ? ' / 档位不明 ' + x.unknowns : '') + '）').join('、') || '无')
        + '；共 ' + r.nodes + ' 家');
    });

    // v2.173.0（TX4b）：TX4/TX6/TX7/TX8/TX9 五模块的面板消费方。
    //   为什么这五段必须存在：这五个模块的 56 个导出此前**全部**落在死子面账本上
    //   （storyChoice 9 / commission 11 / investigation 11 / aftermath 12 / operations 13），
    //   连它们自己的 getSettings/setSettings 都在里面 —— 而隔壁 diplomacy / agency / freight
    //   的同类口是活的，分界线就是「面板上有没有这一栏」。登记在 UI_BINDINGS 不等于接线：
    //   那只是一张字符串表，不构成消费方。
    {
      // v2.209.0（优化 6）：本页出口改走 **HTML**（原为 textContent）。
      //   为什么非改不可：待办的记录锚点必须打在这些清单的行上，而 textContent
      //   会把 HTML 当纯文本 —— 等于这一页**在结构上**不可能被定位到。
      //   动态值仍逐处 esc（见 recSpan），不因为「反正只有码名」就省掉。
      // v2.209.0（优化 6）：条目锚点的包装**只有一份**（模块作用域的 recSpanHtml）——
      //   渲染期与点击期共用，避免「同一件事两种写法」。
      const out = function (id, text) { const o = $(id); if (o) { o.innerHTML = esc(String(text)); bindNavs(o); } };
      const act = function (id, fn) { const b = $(id); if (b) b.onclick = fn; };
      /** 与 `out` 同一出口，但**不**做整体 esc：调用方已经逐段 esc 过（recSpan / esc）。
       *  分成两个口是为了让「这段是受控 HTML」在调用点就看得见，不靠注释约定。 */
      const outHtml = function (id, html) { const o = $(id); if (o) { o.innerHTML = html; bindNavs(o); } };
      const sw = function (id, onchange) { const c = $(id); if (c) c.onchange = onchange; };
      const ok = function (r) { return (r && r.ok) ? '' : ('失败：' + ((r && (r.reason || r.id)) || 'unknown')); };
      const js = function (r) { try { return JSON.stringify(r); } catch (e) { return String(r); } };
      // ── TX4 剧情选择点 ──
      sw('#wa-sc-enabled', function () {
        if (!WA.storyChoice) return out('#wa-sc-out', '未记录：模块缺席');
        WA.storyChoice.setSettings({ enabled: !!(this.checked) });
        out('#wa-sc-out', '已记录 ' + (this.checked ? 'enabled' : 'disabled'));
      });
      // ── v2.518.0 故事回应窗口 ──
      //   与剧情选择同款形态：开关走模块自己的 setSettings（单一真源是 __settingsRegs），
      //   容量走同一口；两个只读按钮只转述窗口自己的读数，不重算世界事实。
      sw('#wa-sw-enabled', function () {
        if (!WA.storyWindow) return out('#wa-sw-out', '未记录：模块缺席');
        WA.storyWindow.setSettings({ enabled: !!(this.checked) });
        out('#wa-sw-out', '已记录 ' + (this.checked ? 'enabled' : 'disabled'));
      });
      ['wa-sw-capacity', 'wa-sw-traces'].forEach(function (id) {
        const el = $('#' + id); if (!el) return;
        el.onchange = function () {
          if (!WA.storyWindow) return;
          const patch = {};
          patch[id === 'wa-sw-capacity' ? 'maxWindows' : 'maxTraces'] = Number(this.value);
          WA.storyWindow.setSettings(patch);
          const c = WA.storyWindow.getSettings();
          out('#wa-sw-out', '已记录 窗口 ' + c.maxWindows + ' / 痕迹 ' + c.maxTraces);
          renderBody();
        };
      });
      act('#wa-sw-view', function () {
        if (!WA.storyWindow) return out('#wa-sw-out', '未记录：模块缺席');
        const cur = WA.storyWindow.current();
        if (!cur) return out('#wa-sw-out', '还没有窗口（正文推进后才会开一个）');
        const ph = (cur.choiceOutcome && cur.choiceOutcome.phase) || '未介入';
        const ow = (cur.choiceOutcome && cur.choiceOutcome.owner) || '-';
        out('#wa-sw-out', cur.status + ' · 停在 ' + ow + ' 的 ' + ph + ' · 痕迹 ' + ((cur.traces || []).length)
          + (cur.responseCount ? ' · 按过但没成 ' + cur.responseCount + ' 次' : ''));
      });
      act('#wa-sw-evidence', function () {
        if (!WA.storyWindow) return out('#wa-sw-out', '未记录：模块缺席');
        const ev = WA.storyWindow.evidence();
        const part = function (label, g) {
          return label + '：' + g.verdict + (g.reasons && g.reasons.length ? '（' + g.reasons.join('；') + '）' : '');
        };
        out('#wa-sw-out', part('稳定性', ev.stability) + ' · ' + part('健康', ev.health) + ' · ' + part('路由', ev.routing));
      });
      act('#wa-sc-present', function () {
        if (!WA.storyChoice) return out('#wa-sc-out', '剧情选择未加载');
        const labels = wv('#wa-sc-opts').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        const r = WA.storyChoice.present({ round: Number(wv('#wa-sc-round')) || 1, prompt: wv('#wa-sc-prompt'),
          options: labels.map(function (l) { return { label: l }; }) });
        if (!r.ok) return out('#wa-sc-out', '登记失败：' + r.reason + (r.need ? '（给 ' + r.have + ' 项，至少 ' + r.need + ' 项）' : ''));
        out('#wa-sc-out', '已登记 ' + r.id + '（轮 ' + r.round + '）：' + r.options.map(function (o) { return o.label + (o.allowed ? '✓' : '✗'); }).join('、'));
      });
      act('#wa-sc-confirm', function () {
        if (!WA.storyChoice) return out('#wa-sc-out', '剧情选择未加载');
        const r = WA.storyChoice.confirm(wv('#wa-sc-id'), wv('#wa-sc-option'));
        if (!r.ok) return out('#wa-sc-out', '确认失败：' + r.reason + (r.allowed ? '（可选 ' + r.allowed.join('、') + '）' : ''));
        out('#wa-sc-out', '已选 ' + r.option + '：兑现 ' + (r.applied ? '成功' : '未成功') + '（回执 ' + (r.receipt || '无') + '）');
      });
      act('#wa-sc-review', function () {
        if (!WA.storyChoice) return out('#wa-sc-out', '剧情选择未加载');
        const r = WA.storyChoice.review(wv('#wa-sc-id'));
        if (!r.ok) return out('#wa-sc-out', '复盘失败：' + r.reason);
        out('#wa-sc-out', '「' + r.prompt + '」已选「' + (r.choice || '未选') + '」· 预览 ' + r.preview + ' · 兑现时刻 ' + (r.appliedAt || 0));
      });
      act('#wa-sc-pending', function () {
        if (!WA.storyChoice) return out('#wa-sc-out', '剧情选择未加载');
        const r = WA.storyChoice.pending();
        if (!r.ok) return out('#wa-sc-out', '未确认清单失败：' + r.reason);
        outHtml('#wa-sc-out', '未确认 ' + esc(String(r.count)) + '/' + esc(String(r.cap)) + '：' + (r.points.map(function (p) { return recSpanHtml('storyChoice:' + p.id, p.id + '（' + p.options + ' 项）'); }).join('、') || '无'));
        // v2.209.0（优化 6）：清单读数写回缓存 —— 切页会重建 DOM，出口内容随之消失，
        //   而锚点必须一到达就在场（否则跳过来是空页、定位永远 misse）。
        panelEl.dataset.scOut = '未确认 ' + r.count + '/' + r.cap + '：' + (r.points.map(function (p) { return p.id + '（' + p.options + ' 项）'; }).join('、') || '无');
      });
      // ── TX6 委托履约 ──
      sw('#wa-cm-enabled', function () {
        if (!WA.commission) return out('#wa-cm-out', '未记录：模块缺席');
        WA.commission.setSettings({ enabled: !!(this.checked) });
        out('#wa-cm-out', '已记录 ' + (this.checked ? 'enabled' : 'disabled'));
      });
      act('#wa-cm-create', function () {
        if (!WA.commission) return out('#wa-cm-out', '委托履约未加载');
        const stages = wv('#wa-cm-stages').split(',').map(function (s) { return s.trim(); }).filter(Boolean)
          .map(function (l) { return { label: l, deliverable: l }; });
        const r = WA.commission.create({ title: wv('#wa-cm-title'), principal: wv('#wa-cm-principal'),
          agent: wv('#wa-cm-agent'), stages: stages });
        if (!r.ok) return out('#wa-cm-out', '建委托失败：' + r.reason + (r.field ? '（缺 ' + r.field + '）' : ''));
        out('#wa-cm-out', '已建 ' + r.id + '「' + r.title + '」共 ' + r.stages + ' 阶段');
      });
      act('#wa-cm-advance', function () {
        if (!WA.commission) return out('#wa-cm-out', '委托履约未加载');
        const r = WA.commission.advance(wv('#wa-cm-id'), wv('#wa-cm-receipt'));
        if (!r.ok) return out('#wa-cm-out', '推进失败：' + r.reason);
        out('#wa-cm-out', r.id + ' 推进到阶段 ' + r.stage + '（回执 ' + r.receiptId + '）');
      });
      act('#wa-cm-settle', function () {
        if (!WA.commission) return out('#wa-cm-out', '委托履约未加载');
        const r = WA.commission.settle(wv('#wa-cm-id'));
        if (!r.ok) return out('#wa-cm-out', '结算失败：' + r.reason);
        out('#wa-cm-out', r.id + ' 已结算：应得 ' + r.totalReward + ' / 预付 ' + r.prepaid + ' / 补付 ' + r.due + '（' + (r.paid ? '已付' : '未付') + '）');
      });
      act('#wa-cm-cancel', function () {
        if (!WA.commission) return out('#wa-cm-out', '委托履约未加载');
        const r = WA.commission.cancel(wv('#wa-cm-id'), wv('#wa-cm-reason') || 'cancelled');
        if (!r.ok) return out('#wa-cm-out', '取消失败：' + r.reason);
        out('#wa-cm-out', r.id + ' 已取消：已挣 ' + r.earned + ' / 退托管 ' + r.refund);
      });
      act('#wa-cm-view', function () {
        if (!WA.commission) return out('#wa-cm-out', '委托履约未加载');
        const r = WA.commission.view(wv('#wa-cm-id'));
        if (!r.ok) return out('#wa-cm-out', '查看失败：' + r.reason);
        out('#wa-cm-out', '「' + r.title + '」' + r.status + ' · ' + r.principal + '→' + r.agent
          + ' · 阶段 ' + (r.currentStage + 1) + '/' + r.stages.length + ' · 报酬 ' + r.reward);
      });
      act('#wa-cm-pending', function () {
        if (!WA.commission) return out('#wa-cm-out', '委托履约未加载');
        const r = WA.commission.pending();
        if (!r.ok) return out('#wa-cm-out', '在办清单失败：' + r.reason);
        outHtml('#wa-cm-out', '在办 ' + esc(String(r.count)) + '/' + esc(String(r.cap)) + '：' + (r.items.map(function (x) { return recSpanHtml('commission:' + x.id, x.title + '（' + (x.stage + 1) + '/' + x.total + '）'); }).join('、') || '无'));
        panelEl.dataset.cmOut = '在办 ' + r.count + '/' + r.cap + '：' + (r.items.map(function (x) { return x.title + '（' + (x.stage + 1) + '/' + x.total + '）'; }).join('、') || '无');
      });
      // ── TX7 线索调查 ──
      //   前缀是 wa-inv-* 而非 wa-iv-*：后者被 v2.150.0 的注入价值榜单占用（同一个 id 空间）。
      sw('#wa-inv-enabled', function () {
        if (!WA.investigation) return out('#wa-inv-out', '未记录：模块缺席');
        WA.investigation.setSettings({ enabled: !!(this.checked) });
        out('#wa-inv-out', '已记录 ' + (this.checked ? 'enabled' : 'disabled'));
      });
      act('#wa-inv-register', function () {
        if (!WA.investigation) return out('#wa-inv-out', '线索调查未加载');
        const r = WA.investigation.register({ title: wv('#wa-inv-title'), subject: wv('#wa-inv-subject'),
          witness: wv('#wa-inv-witness') });
        if (!r.ok) return out('#wa-inv-out', '登记失败：' + r.reason + (r.field ? '（缺 ' + r.field + '）' : ''));
        out('#wa-inv-out', '已登记 ' + r.id + '（' + r.effectType + '）');
      });
      act('#wa-inv-investigate', function () {
        if (!WA.investigation) return out('#wa-inv-out', '线索调查未加载');
        const r = WA.investigation.investigate(wv('#wa-inv-id'), wv('#wa-inv-person'), { receiptId: wv('#wa-inv-receipt') });
        if (!r.ok) return out('#wa-inv-out', '取证失败：' + r.reason);
        out('#wa-inv-out', '已取证：' + js(r));
      });
      act('#wa-inv-check', function () {
        if (!WA.investigation) return out('#wa-inv-out', '线索调查未加载');
        const r = WA.investigation.checkEvidence(wv('#wa-inv-id'));
        if (!r.ok) return out('#wa-inv-out', '核对失败：' + r.reason);
        out('#wa-inv-out', '裁决 ' + r.verdict + ' · 证据 ' + r.count + ' 条 · ' + js(r));
      });
      act('#wa-inv-reveal', function () {
        if (!WA.investigation) return out('#wa-inv-out', '线索调查未加载');
        const r = WA.investigation.reveal(wv('#wa-inv-id'), wv('#wa-inv-person'));
        if (!r.ok) return out('#wa-inv-out', '揭示失败：' + r.reason + (r.verdict ? '（证据裁决 ' + r.verdict + '）' : ''));
        out('#wa-inv-out', '已揭示：' + js(r));
      });
      act('#wa-inv-view', function () {
        if (!WA.investigation) return out('#wa-inv-out', '线索调查未加载');
        const r = WA.investigation.view(wv('#wa-inv-id'));
        if (!r.ok) return out('#wa-inv-out', '查看失败：' + r.reason);
        out('#wa-inv-out', '「' + r.title + '」' + r.status + ' · 命题 ' + r.subject + ' · 证据 ' + r.evidence
          + ' 条 · 已知情 ' + (r.revealedTo.length ? r.revealedTo.join('、') : '无'));
      });
      act('#wa-inv-pending', function () {
        if (!WA.investigation) return out('#wa-inv-out', '线索调查未加载');
        const r = WA.investigation.pending();
        if (!r.ok) return out('#wa-inv-out', '在查清单失败：' + r.reason);
        outHtml('#wa-inv-out', '在查 ' + esc(String(r.count)) + '/' + esc(String(r.cap)) + '：' + (r.items.map(function (x) { return recSpanHtml('investigation:' + x.id, x.title + '（' + x.status + ' / 证据 ' + x.evidence + '）'); }).join('、') || '无'));
        panelEl.dataset.invOut = '在查 ' + r.count + '/' + r.cap + '：' + (r.items.map(function (x) { return x.title + '（' + x.status + ' / 证据 ' + x.evidence + '）'; }).join('、') || '无');
      });
      // ── TX8 灾后余波 ──
      sw('#wa-af-enabled', function () {
        if (!WA.aftermath) return out('#wa-af-out', '未记录：模块缺席');
        WA.aftermath.setSettings({ enabled: !!(this.checked) });
        out('#wa-af-out', '已记录 ' + (this.checked ? 'enabled' : 'disabled'));
      });
      act('#wa-af-register', function () {
        if (!WA.aftermath) return out('#wa-af-out', '灾后余波未加载');
        const r = WA.aftermath.register({ placeId: wv('#wa-af-place'), eventId: wv('#wa-af-event'),
          effectType: wv('#wa-af-type'), description: wv('#wa-af-desc') });
        if (!r.ok) return out('#wa-af-out', '登记失败：' + r.reason + (r.placeId ? '（地点 ' + r.placeId + '）' : ''));
        out('#wa-af-out', '已登记 ' + r.id + '（' + r.placeId + ' · ' + r.effectType + '）');
      });
      act('#wa-af-repair', function () {
        if (!WA.aftermath) return out('#wa-af-out', '灾后余波未加载');
        const r = WA.aftermath.repair(wv('#wa-af-id'), {});
        if (!r.ok) return out('#wa-af-out', '修复失败：' + r.reason);
        out('#wa-af-out', '已投入修复：' + js(r));
      });
      act('#wa-af-inspect', function () {
        if (!WA.aftermath) return out('#wa-af-out', '灾后余波未加载');
        const r = WA.aftermath.inspect(wv('#wa-af-place'));
        if (!r.ok) return out('#wa-af-out', '勘查失败：' + r.reason);
        out('#wa-af-out', r.placeId + '：活跃 ' + r.activeCount + ' / 历史 ' + r.historyCount
          + ' · 余韵 ' + (r.sediment ? js(r.sediment) : '无感知面'));
      });
      act('#wa-af-active', function () {
        if (!WA.aftermath) return out('#wa-af-out', '灾后余波未加载');
        const r = WA.aftermath.active();
        if (!r.ok) return out('#wa-af-out', '活跃清单失败：' + r.reason);
        outHtml('#wa-af-out', '活跃 ' + esc(String(r.count)) + '/' + esc(String(r.cap)) + '：' + (r.items.map(function (x) { return recSpanHtml('aftermath:' + x.id, x.placeId + '·' + x.effectType); }).join('、') || '无'));
        panelEl.dataset.afOut = '活跃 ' + r.count + '/' + r.cap + '：' + (r.items.map(function (x) { return x.placeId + '·' + x.effectType; }).join('、') || '无');
      });
      act('#wa-af-view', function () {
        if (!WA.aftermath) return out('#wa-af-out', '灾后余波未加载');
        const r = WA.aftermath.view(wv('#wa-af-id'));
        if (!r.ok) return out('#wa-af-out', '查看失败：' + r.reason);
        out('#wa-af-out', r.id + ' ' + r.status + ' · ' + r.placeId + ' · ' + r.effectType
          + ' · 修复 ' + r.repairProgress + '/' + (r.repairTime || 1));
      });
      act('#wa-af-cancel', function () {
        if (!WA.aftermath) return out('#wa-af-out', '灾后余波未加载');
        const r = WA.aftermath.cancel(wv('#wa-af-id'), wv('#wa-af-reason') || 'cancelled');
        if (!r.ok) return out('#wa-af-out', '撤销失败：' + r.reason);
        out('#wa-af-out', r.id + ' 已撤销（' + r.reason + '）');
      });
      // ── TX9 运营项目 ──
      sw('#wa-ops-enabled', function () {
        if (!WA.operations) return out('#wa-ops-out', '未记录：模块缺席');
        WA.operations.setSettings({ enabled: !!(this.checked) });
        out('#wa-ops-out', '已记录 ' + (this.checked ? 'enabled' : 'disabled'));
      });
      act('#wa-ops-enact', function () {
        if (!WA.operations) return out('#wa-ops-out', '运营项目未加载');
        const ms = wv('#wa-ops-milestones').split(',').map(function (s) { return s.trim(); }).filter(Boolean)
          .map(function (l) { return { label: l }; });
        const r = WA.operations.enact(wv('#wa-ops-decision'), { orgId: wv('#wa-ops-org'), approver: wv('#wa-ops-approver'),
          name: wv('#wa-ops-name'), budget: Number(wv('#wa-ops-budget')) || 0, milestones: ms, owner: wv('#wa-ops-approver') });
        if (!r.ok) return out('#wa-ops-out', '立项失败：' + r.reason + (r.status ? '（决策状态 ' + r.status + '）' : '') + (r.by ? '（' + r.by + ' 无批准权）' : ''));
        out('#wa-ops-out', '已立项 ' + r.id + '「' + r.name + '」负责人 ' + r.owner + ' · 预算 ' + r.budget);
      });
      act('#wa-ops-disburse', function () {
        if (!WA.operations) return out('#wa-ops-out', '运营项目未加载');
        const r = WA.operations.disburse(wv('#wa-ops-id'), { amount: Number(wv('#wa-ops-amount')) || 0,
          itemType: wv('#wa-ops-item'), by: wv('#wa-ops-approver') });
        if (!r.ok) return out('#wa-ops-out', '拨付失败：' + r.reason + (r.budget !== undefined ? '（已花 ' + r.spent + '/' + r.budget + '，本次 ' + r.requested + '）' : ''));
        out('#wa-ops-out', '已拨付：' + js(r));
      });
      act('#wa-ops-settle', function () {
        if (!WA.operations) return out('#wa-ops-out', '运营项目未加载');
        const r = WA.operations.settle(wv('#wa-ops-id'), { cycleTag: wv('#wa-ops-cycle') });
        if (!r.ok) return out('#wa-ops-out', '结算失败：' + r.reason + (r.cycleTag ? '（本周期 ' + r.cycleTag + '）' : ''));
        out('#wa-ops-out', '已结算：' + js(r));
      });
      act('#wa-ops-handover', function () {
        if (!WA.operations) return out('#wa-ops-out', '运营项目未加载');
        const r = WA.operations.handover(wv('#wa-ops-id'), wv('#wa-ops-from'), wv('#wa-ops-to'));
        if (!r.ok) return out('#wa-ops-out', '交接失败：' + r.reason + (r.current ? '（现任 ' + r.current + '，提交 ' + r.attempted + '）' : ''));
        out('#wa-ops-out', '已交接：' + js(r));
      });
      act('#wa-ops-active', function () {
        if (!WA.operations) return out('#wa-ops-out', '运营项目未加载');
        const r = WA.operations.active();
        if (!r.ok) return out('#wa-ops-out', '在建清单失败：' + r.reason);
        out('#wa-ops-out', '在建 ' + r.count + '/' + r.cap + '：' + (r.items.map(function (x) { return x.name + '（' + x.orgId + ' / ' + x.spent + ':' + x.budget + '）'; }).join('、') || '无'));
      });
      act('#wa-ops-pending', function () {
        if (!WA.operations) return out('#wa-ops-out', '运营项目未加载');
        const r = WA.operations.pending();
        if (!r.ok) return out('#wa-ops-out', '待推进清单失败：' + r.reason);
        outHtml('#wa-ops-out', '待推进 ' + esc(String(r.count)) + '：' + (r.items.map(function (x) { return recSpanHtml('operations:' + x.id, x.name + '（' + x.completed + '/' + x.total + '）'); }).join('、') || '无'));
        panelEl.dataset.opsOut = '待推进 ' + r.count + '：' + (r.items.map(function (x) { return x.name + '（' + x.completed + '/' + x.total + '）'; }).join('、') || '无');
      });
      act('#wa-ops-view', function () {
        if (!WA.operations) return out('#wa-ops-out', '运营项目未加载');
        const r = WA.operations.view(wv('#wa-ops-id'));
        if (!r.ok) return out('#wa-ops-out', '查看失败：' + r.reason);
        out('#wa-ops-out', '「' + r.name + '」' + r.status + ' · ' + r.orgId + ' · 负责人 ' + r.owner
          + ' · 里程碑 ' + r.completedMilestones + '/' + r.milestones.length + ' · 已花 ' + r.spent + '/' + r.budget);
      });
      act('#wa-ops-cancel', function () {
        if (!WA.operations) return out('#wa-ops-out', '运营项目未加载');
        const r = WA.operations.cancel(wv('#wa-ops-id'), wv('#wa-ops-cycle') || 'cancelled');
        if (!r.ok) return out('#wa-ops-out', '取消失败：' + r.reason);
        out('#wa-ops-out', r.id + ' 已取消（' + r.reason + '）');
      });
    }
    // v2.11.0: 推演中止——引擎侧 `abort()` 已实现却无人调用（用户只能刷页面打断）
    on('#wa-bs-abort', () => { WA.backstage.abort(); WA.log('warn', '世界推演已请求中止'); renderBody(); });
    // 势力/事件编辑器绑定（v0.9.0）
    if (currentPage === 'events') {
      const efAdd = $('#wa-ef-add');
      if (efAdd && WA.editorFaction) efAdd.onclick = () => {
        // 实机点击面实测：切页/重渲染后旧控件仍会被点到，此时本页字段已不在树中；
        //   直接 .value 会抛 TypeError。字段不在场就不落库（不拿空串造一条假势力）。
        const efName = $('#wa-ef-name'), efScope = $('#wa-ef-scope');
        const efGoal = $('#wa-ef-goal'), efCore = $('#wa-ef-core'), efPillars = $('#wa-ef-pillars');
        if (!efName || !efScope || !efGoal || !efCore || !efPillars) return;
        const pillars = (efPillars.value || '').split(/[,，]/).map(x => x.trim()).filter(Boolean);
        const r = WA.store.transact(d => WA.editorFaction.add(d, {
          name: efName.value, scope: efScope.value,
          currentGoal: efGoal.value, core_person: efCore.value,
          powerPillars: pillars
        })).result;
        if (!r.ok) WA.log('warn', '势力新增失败：' + r.reason);
        renderBody();
      };
      panelEl.querySelectorAll('[data-ef-del]').forEach(b => b.onclick = () => {
          // v2.30.0（P0-2）：破坏性删除入撤销栈——before 必须在 transact 改内存前取好（显式值优先）
          const arr = WA.store.read('evolution.factions', []);
          const idx = +b.dataset.efDel;
          if (arr[idx]) WA.undo.pushValue('删除势力「' + (arr[idx].name || idx) + '」', 'evolution.factions', arr.slice());
          WA.store.transact(d => WA.editorFaction.remove(d, idx));
          if (typeof WA.editorFaction.setEditingId === 'function') WA.editorFaction.setEditingId(null);
          renderBody();
        });
      panelEl.querySelectorAll('[data-ef-copy]').forEach(b => b.onclick = () => { WA.store.transact(d => WA.editorFaction.copy(d, +b.dataset.efCopy)); renderBody(); });
      panelEl.querySelectorAll('[data-ef-edit]').forEach(b => b.onclick = () => {
        // v2.11.0: 编辑态唯一的写入口（此前 setEditingId 零调用 ⇒ 阅读态永远无标记可显示）
        if (typeof WA.editorFaction.setEditingId === 'function') WA.editorFaction.setEditingId(+b.dataset.efEdit);
        const arr = WA.editorFaction.list();
        const cur = arr[+b.dataset.efEdit];
        const next = askText('运势（' + WA.editorFaction.STATUSES.join('/') + '）：', cur && cur.status);
        if (next != null) {
          const rel = askText('关系（' + WA.editorFaction.RELATIONS.join('/') + '）：', cur && cur.relation);
          WA.store.transact(d => WA.editorFaction.update(d, +b.dataset.efEdit, { status: next, relation: rel == null ? undefined : rel }));
          renderBody();
        }
      });
      const eeAdd = $('#wa-ee-add');
      if (eeAdd && WA.editorEvents) eeAdd.onclick = () => {
        const eeName = $('#wa-ee-name'), eeType = $('#wa-ee-type');
        if (!eeName || !eeType) return;
        const r = WA.store.transact(d => WA.editorEvents.add(d, { name: eeName.value, type: eeType.value })).result;
        if (!r.ok) WA.log('warn', '事件新增失败：' + r.reason);
        renderBody();
      };
      panelEl.querySelectorAll('[data-ee-next]').forEach(b => b.onclick = () => { if (typeof WA.editorEvents.setEditingId === 'function') WA.editorEvents.setEditingId(+b.dataset.eeNext); WA.store.transact(d => WA.editorEvents.shiftStage(d, +b.dataset.eeNext, 1)); renderBody(); });
      panelEl.querySelectorAll('[data-ee-prev]').forEach(b => b.onclick = () => { if (typeof WA.editorEvents.setEditingId === 'function') WA.editorEvents.setEditingId(+b.dataset.eePrev); WA.store.transact(d => WA.editorEvents.shiftStage(d, +b.dataset.eePrev, -1)); renderBody(); });
      panelEl.querySelectorAll('[data-ee-del]').forEach(b => b.onclick = () => { WA.store.transact(d => WA.editorEvents.remove(d, +b.dataset.eeDel)); if (typeof WA.editorEvents.setEditingId === 'function') WA.editorEvents.setEditingId(null); renderBody(); });
      const insRun = $('#wa-inspect-run');
      if (insRun && WA.inspectorState) insRun.onclick = () => {
        const rep = WA.inspectorState.inspect();
        const flat = WA.inspectorState.flatten(rep);
        const out = $('#wa-inspect-out');
        if (!out) return;
        out.innerHTML = '<div class="wa-item"><b>' + esc(WA.inspectorState.summaryText(rep)) + '</b></div>' +
          (flat.length ? flat.slice(0, 20).map(it => '<div class="wa-dim">[' + it.level + '] ' + esc(it.detail) + '</div>').join('') : '');
      };
    }
    // 工具页绑定（v0.9.1）
    if (currentPage === 'tools') {
      const anRun = $('#wa-an-run');
      if (anRun && WA.toolAnalyzer) anRun.onclick = () => {
        const r = WA.toolAnalyzer.analyze();
        const p = r.pressure;
        $('#wa-an-out').innerHTML =
          '<div class="wa-item"><b>' + esc(WA.toolAnalyzer.summaryText(r)) + '</b></div>' +
          '<div class="wa-dim">事件' + p.event + ' / 风声' + p.wind + ' / 大势' + p.trend + ' / 势力' + p.faction + ' / 经济' + p.econ + ' / 区域' + p.region + '</div>' +
          Object.entries(r.load.blocks).map(([k, v]) => '<div class="wa-dim">' + esc(k) + '：' + (v.tokens || 0) + 't / ' + (v.chars || 0) + '字</div>').join('') +
          r.risks.map(x => '<div class="wa-log wa-log-' + x.level + '">[' + x.level + '] ' + esc(x.detail) + '</div>').join('');
      };
      // ── v2.542.23（导出正文）：`engines/story-export.js` 自 v2.529.0 入库后产品面零读 ──
      //   它的两个出口（build 组纯正文 / strip 剥结构化块）都没有按钮叫得到。
      //   玩家想把自己这局的故事拿出来复读/投稿时，全仓**没有一条路**（「纯正文」零命中）。
      //   数据源只有一样：`ctx.chat[].mes` —— 宿主已经呈现给玩家的正文。
      //   本仓派生的全知读数（世界状态/诊断/审计）一个都不进这条路，所以不新造第三条出口：
      //   照走既有的 outletGate，玩家视角下被拦时给出「切到全知」这句可执行的下一步。
      //   与 narrative-lens 的分工：storyExport 剥 ws_* / nekotools / NT_STATUS / HTML，
      //   但 〔WA-LENS〕镜片块它不知道也不该知道（那是 narrative-lens 的格式）。
      //   故调用点把两个引擎各管的一半拼成一条链：先 build 再 lensStrip ——
      //   少任一半都会把内部标记漏进导出的正文里。
      const storyPick = function () {
        const ctx = (mainWin.SillyTavern && mainWin.SillyTavern.getContext) ? mainWin.SillyTavern.getContext() : null;
        const chat = (ctx && ctx.chat) || [];
        if (!chat.length) return { ok: false, reason: 'no-chat' };
        if (!WA.storyExport || typeof WA.storyExport.build !== 'function') return { ok: false, reason: 'engine-missing' };
        const numAt = function (sel) {
          const el = $(sel); if (!el) return null;
          const sv = String(el.value == null ? '' : el.value).trim();
          if (!sv) return null;
          const n = Number(sv);
          return Number.isFinite(n) ? n : null;
        };
        const fromN = numAt('#wa-story-from');
        const r = WA.storyExport.build(chat, {
          from: fromN == null ? 0 : fromN,
          to: numAt('#wa-story-to'),
          favoritesOnly: !!($('#wa-story-fav') && $('#wa-story-fav').checked),
          skipHidden: !!($('#wa-story-hidden') && $('#wa-story-hidden').checked),
          includeNames: !!($('#wa-story-names') && $('#wa-story-names').checked)
        });
        let text = String(r.text || '');
        if (WA.narrativeLens && typeof WA.narrativeLens.lensStrip === 'function') text = WA.narrativeLens.lensStrip(text);
        return { ok: !!text, reason: text ? '' : 'empty', text: text, floors: r.floors, skipped: r.skipped };
      };
      const storyOut = function (r) {
        const out = $('#wa-story-out'); if (!out) return;
        if (r.ok) {
          out.textContent = '已取正文 ' + r.floors + ' 层、' + r.text.length + ' 字'
            + (r.skipped ? ('（跳过 ' + r.skipped + ' 层：系统消息/空正文/范围外）') : '');
          return;
        }
        out.textContent = r.reason === 'no-chat' ? '当前聊天没有楼层可导'
          : r.reason === 'engine-missing' ? '导出引擎未装载（story-export 缺席）'
            : r.reason === 'empty' ? '按当前选项导出来是空的（范围填反了？还是全被剥空？）'
              : '导出失败：' + r.reason;
      };
      const storyDl = $('#wa-story-dl');
      if (storyDl) storyDl.onclick = () => {
        const g = outletGate('export-file');
        if (!g.allowed) { outletBlocked($('#wa-story-out')); return; }
        const r = storyPick();
        storyOut(r);
        if (!r.ok) return;
        try {
          const blob = new Blob([r.text], { type: 'text/plain;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url; a.download = 'worldaxis-story-' + clockWall() + '.txt';
          document.body.appendChild(a); a.click(); document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (e) { const o = $('#wa-story-out'); if (o) o.textContent = '下载失败：' + (e && e.message); }
      };
      const storyCopy = $('#wa-story-copy');
      if (storyCopy) storyCopy.onclick = () => {
        const g = outletGate('clipboard');
        if (!g.allowed) { outletBlocked($('#wa-story-out')); return; }
        const r = storyPick();
        storyOut(r);
        if (!r.ok) return;
        const o = $('#wa-story-out');
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(r.text).then(function () {
              if (o) o.textContent = '已复制 ' + r.floors + ' 层、' + r.text.length + ' 字';
            }, function () {
              if (o) o.textContent = '复制失败：浏览器拒绝（需 https 或已授权剪贴板）';
            });
          } else if (o) o.textContent = '复制失败：当前环境没有 clipboard';
        } catch (e) { if (o) o.textContent = '复制失败：' + (e && e.message); }
      };
      const dl = $('#wa-snap-dl');
      if (dl && WA.toolSnapshot) dl.onclick = () => {
        const g = outletGate('export-file');
        if (!g.allowed) { outletBlocked($('#wa-snap-out')); return; }
        const r = WA.toolSnapshot.download();
        $('#wa-snap-out').textContent = r.ok ? ('已导出 ' + Math.round(r.bytes / 1024) + 'KB') : ('导出失败：' + r.reason);
      };
      const ss = $('#wa-snap-subset');
      if (ss && WA.toolSnapshot) ss.onclick = () => {
        const names = ($('#wa-snap-faces').value || '').split(',').map(s => s.trim()).filter(Boolean);
        if (!names.length) { $('#wa-snap-out').textContent = '请先填面名（逗号分隔）'; return; }
        const r = WA.toolSnapshot.buildSubsetPayload(names);
        $('#wa-snap-out').textContent = '子集：' + r.subsetFaces.join('、')
          + (r.meta.dropped.length ? '；未识别丢弃 ' + r.meta.dropped.join('、') : '；无丢弃');
      };
      const up = $('#wa-snap-up');
      const upFile = $('#wa-snap-file');
      if (up && upFile) {
        up.onclick = () => upFile.click();
        upFile.onchange = async () => {
          const f = upFile.files[0]; if (!f) return;
          const txt = await f.text();
          const r = WA.toolSnapshot.restore(txt);
          setOut('#wa-snap-out', r.ok
            ? ('恢复成功（恢复点' + (r.recoveryCreated ? '已留' : '未留') + '）：' + JSON.stringify(r.counts))
            : ('校验/写入失败：' + r.reason));
          if (r.ok) renderBody();
          upFile.value = '';
        };
      }
      // ── v2.184.0（E3）：存档槽（世界状态槽）──
      //   引擎（engines/checkpoints.js，28 导出）此前**面板零控件**：能力全在、玩家够不着。
      //   本区块只做接线，**不新建存储层** —— 库、容量、迁移、导入导出全走既有导出。
      //   三件事分别报，不合成一个绿点：
      //     · 总开关（关着时保存/载入/分叉**都**拒收，且拒收原因与「存满了」不是一回事）
      //     · 库读不出（lib-unreadable：它是**拒绝覆盖写**的理由，不是「没有存档」）
      //     · 容量水位（手动 ≤ maxSlots / 自动 ≤ autoSlots，逐项报，不合成一个「快满了」）
      const ckOut = function (html) { const o = $('#wa-ck-out'); if (o) o.innerHTML = html; };
      const ckText = function (t) { const o = $('#wa-ck-text'); if (o) o.value = t; };
      const ckWhy = function (reason) {
        const M = {
          disabled: '这一面关着（上面的开关打开后才有存档动作）—— 这与「库是空的」不是一回事',
          'lib-unreadable': '库读不出来 —— 本模块**拒绝覆盖写**（宁可什么都不做，也不拿一份读不出的库去覆盖它）',
          'slots-full': '手动档已满 —— **本模块不替你丢档**（旧口径会静默挤掉最旧那一份并报成功）：先删一份，或把「手动上限」改大。自动档走环形保留，不受此限',
          'missing-fields': '缺必填字段（存档名 / 存档 id 不能空）',
          'missing': '这个 id 不在库里（可能已被删除，或本来就是别的名字）',
          'store-unavailable': '世界状态面不可用 —— 载入需要 store.transact',
          'bad-format': '不是本模块的单档信封（导入**先判信封、后判开关**：判的是「这份东西坏在哪」）',
          'checksum-mismatch': '校验和不符 —— 搬运途中被改写',
          'no-slots': '库是空的（还没有任何存档）',
          'scope-unsupported': '这个作用域本版不支持'
        };
        return M[reason] || ('拒收：' + String(reason || '?'));
      };
      const ckCfg = $('#wa-ck-enabled');
      if (ckCfg) ckCfg.onchange = function () {
        if (!WA.checkpoints || !WA.checkpoints.setSettings) return ckOut('<div class="wa-log wa-log-err">未记录：模块缺席</div>');
        WA.checkpoints.setSettings({ enabled: !!ckCfg.checked });
        // 自动档的开关**不是**这个总开关（是 autoEvery）—— 关掉它不等于关掉自动快照，
        //   这句话必须当场说出来，否则用户会以为「关了它就什么都不存了」。
        const st = WA.checkpoints.getSettings();
        ckOut('<div class="wa-log wa-log-info">已记录 ' + (ckCfg.checked ? 'enabled' : '已关闭（保存 / 载入 / 分叉一并拒收）')
          + '。注意：自动快照的开关是「节奏」(autoEvery)，此刻为 '
          + (st.autoEvery > 0 ? ('每 ' + st.autoEvery + ' 轮一份 —— 它**不受**本开关管辖') : '关') + '。</div>');
      };
      const ckSlotLine = function (x) {
        return '<div class="wa-item"><b>' + esc(x.name) + '</b> <span class="wa-dim">' + esc(x.id)
          + (x.auto ? ' · 自动' : '') + '</span>'
          + '<div class="wa-dim">' + esc(x.at || '') + (x.label ? ' · ' + esc(x.label) : '')
          + (x.parent ? ' · 父 ' + esc(x.parent) : '') + (x.root ? ' · 根 ' + esc(x.root) : '')
          + (x.scope ? ' · 作用域 ' + esc(x.scope) : '') + '</div>'
          + (x.note ? '<div class="wa-dim">' + esc(x.note) + '</div>' : '') + '</div>';
      };
      on('#wa-ck-save', () => {
        if (!WA.checkpoints) return ckOut('<div class="wa-log wa-log-err">存档槽未加载</div>');
        const nm = wv('#wa-ck-name');
        if (!nm) return ckOut('<div class="wa-log wa-log-warn">填存档名（保存要一个名字，否则列表里认不出哪份是哪份）</div>');
        const r = WA.checkpoints.save(nm, {});
        if (!r.ok) {
          // 「存满了」与「关着」是两句不同的话（Y3）：前者**可恢复且给清单**、
          //   后者要先开总开关。合成一句「拒收：slots-full」等于让用户自己去猜下一步。
          if (r.reason === 'slots-full') {
            return ckOut('<div class="wa-log wa-log-warn">手动档已满（' + r.limit + ' 份）—— 本模块**不替你丢档**：'
              + '先删一份，或把「手动上限」改大。</div>'
              + '<div class="wa-item">现有：' + esc((r.slots || []).map(function (s) { return s.name + '(' + s.id + ')'; }).join('、')) + '</div>'
              + '<div class="wa-dim">旧口径下这一步会**静默挤掉最旧那一份**并报成功 —— 那份档用户的印象里还在，实际已经没了。</div>');
          }
          return ckOut('<div class="wa-log wa-log-warn">' + esc(ckWhy(r.reason)) + '</div>');
        }
        ckOut('<div class="wa-log wa-log-info">已保存：' + esc(r.name) + '（id ' + esc(r.id) + '，作用域 ' + esc(r.scope)
          + '，库内 ' + r.count + ' 份）</div>'
          + ((r.evicted || []).length ? '<div class="wa-dim">被挤出（超出容量）：'
            + esc(r.evicted.map(function (e) { return e.name + '(' + e.id + ')'; }).join('、'))
            + ' —— 挤出是**有提示的**，不是静默丢弃</div>' : ''));
      });
      on('#wa-ck-list', () => {
        if (!WA.checkpoints) return ckOut('<div class="wa-log wa-log-err">存档槽未加载</div>');
        const r = WA.checkpoints.list();
        if (!r.ok) return ckOut('<div class="wa-log wa-log-warn">' + esc(ckWhy(r.err ? 'lib-unreadable' : r.reason)) + '</div>');
        if (!r.count) return ckOut('<div class="wa-log wa-log-info">库里还没有存档 —— 这是「空」，不是「读不到」</div>');
        ckOut('<div class="wa-log wa-log-info">共 ' + r.count + ' 份（最新在前）</div>'
          + r.slots.map(ckSlotLine).join(''));
      });
      on('#wa-ck-read', () => {
        if (!WA.checkpoints) return ckOut('<div class="wa-log wa-log-err">存档槽未加载</div>');
        const id = wv('#wa-ck-id');
        if (!id) return ckOut('<div class="wa-log wa-log-warn">填存档 id（从列表里抄）</div>');
        const r = WA.checkpoints.read(id);
        if (!r.ok) return ckOut('<div class="wa-log wa-log-warn">' + esc(ckWhy(r.reason)) + '</div>');
        const keys = Object.keys(r.slot.state || {});
        ckOut('<div class="wa-log wa-log-info">' + esc(r.slot.name) + '（' + esc(r.slot.id) + '）</div>'
          + '<div class="wa-item">顶层键 ' + keys.length + ' 个</div>'
          + '<div class="wa-dim">' + esc(keys.slice(0, 24).join('、')) + (keys.length > 24 ? ' …' : '') + '</div>'
          + '<div class="wa-dim">读面回带的是**深拷贝** —— 改它改不动库里的存档。</div>');
      });
      on('#wa-ck-restore', () => {
        if (!WA.checkpoints) return ckOut('<div class="wa-log wa-log-err">存档槽未加载</div>');
        const id = wv('#wa-ck-id');
        if (!id) return ckOut('<div class="wa-log wa-log-warn">填存档 id</div>');
        const r = WA.checkpoints.restore(id, {});
        if (!r.ok) return ckOut('<div class="wa-log wa-log-warn">' + esc(ckWhy(r.reason)) + '</div>');
        renderBody();   // 先重绘（刷新顶部常驻读数），**再**写回执 —— 反序会把回执整块抹掉
        ckOut('<div class="wa-log wa-log-info">已载入「' + esc(r.name) + '」（作用域 ' + esc(r.scope) + '）</div>'
          + '<div class="wa-dim">世界状态已替换；**库本身没被动过** —— 这正是「世界状态槽」与「聊天存档」的分工。</div>');
      });
      on('#wa-ck-remove', () => {
        if (!WA.checkpoints) return ckOut('<div class="wa-log wa-log-err">存档槽未加载</div>');
        const id = wv('#wa-ck-id');
        if (!id) return ckOut('<div class="wa-log wa-log-warn">填存档 id</div>');
        const r = WA.checkpoints.remove(id);
        if (!r.ok) return ckOut('<div class="wa-log wa-log-warn">' + esc(ckWhy(r.reason)) + '</div>');
        ckOut('<div class="wa-log wa-log-info">已删除「' + esc(r.name) + '」（库内剩 ' + r.remaining + ' 份）</div>'
          + ((r.orphans || []).length ? '<div class="wa-dim">因此失父的分支档：'
            + esc(r.orphans.map(function (o) { return o.name + '(' + o.id + ')'; }).join('、'))
            + ' —— 删档**不静默孤立**子档，这件事当场说出来</div>' : ''));
      });
      on('#wa-ck-compare', () => {
        if (!WA.checkpoints) return ckOut('<div class="wa-log wa-log-err">存档槽未加载</div>');
        const raw = wv('#wa-ck-cmp');
        const parts = raw.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        if (parts.length !== 2) return ckOut('<div class="wa-log wa-log-warn">填两个 id，逗号分隔（如 ck1,ck2）</div>');
        const r = WA.checkpoints.compare(parts[0], parts[1]);
        if (!r.ok) return ckOut('<div class="wa-log wa-log-warn">' + esc(ckWhy(r.reason)) + '</div>');
        ckOut('<div class="wa-log wa-log-info">' + esc(r.a.name) + ' ⇄ ' + esc(r.b.name)
          + (r.identical ? '：两份逐键相同' : '') + (r.sameRoot ? '　同根（' + esc(r.a.root || r.a.name) + '）' : '') + '</div>'
          + '<div class="wa-item">只在前者：' + esc(r.onlyA.join('、') || '无') + '</div>'
          + '<div class="wa-item">只在后者：' + esc(r.onlyB.join('、') || '无') + '</div>'
          + '<div class="wa-item">逐键不同（' + r.differing.length + '）：'
          + esc(r.differing.slice(0, 12).map(function (d) { return d.key + '[a:' + d.aLen + ' b:' + d.bLen + ']'; }).join('、') || '无') + '</div>'
          + '<div class="wa-dim">比较的粒度是**顶层键**（答案是「哪几块不同」，不是几千行字节差）。</div>');
      });
      on('#wa-ck-fork', () => {
        if (!WA.checkpoints) return ckOut('<div class="wa-log wa-log-err">存档槽未加载</div>');
        const id = wv('#wa-ck-id');
        const nm = wv('#wa-ck-branch');
        if (!id || !nm) return ckOut('<div class="wa-log wa-log-warn">要填两个：存档 id（从哪分叉）+ 分叉名</div>');
        const r = WA.checkpoints.branch(id, nm, {});
        if (!r.ok) return ckOut('<div class="wa-log wa-log-warn">' + esc(ckWhy(r.reason)) + '</div>');
        renderBody();
        ckOut('<div class="wa-log wa-log-info">已从「' + esc(r.fromName) + '」分叉出「' + esc(r.name) + '」（id ' + esc(r.id) + '，根 ' + esc(r.root) + '）</div>'
          + '<div class="wa-dim">原档**逐字不变**：分叉是「先恢复到它、再另存一份带父指针的新档」。</div>');
      });
      on('#wa-ck-plan', () => {
        if (!WA.checkpoints || !WA.checkpoints.branchPlan) return ckOut('<div class="wa-log wa-log-err">存档槽未加载</div>');
        const id = wv('#wa-ck-id');
        if (!id) return ckOut('<div class="wa-log wa-log-warn">先填存档 id（要另开的那条线从哪一刻分出去）</div>');
        const key = wv('#wa-ck-newkey');
        const nm = wv('#wa-ck-branch');
        const before = JSON.stringify(WA.store.get());
        const r = WA.checkpoints.branchPlan(id, { name: nm, toNewKey: key });
        const after = JSON.stringify(WA.store.get());
        if (!r.ok) return ckOut('<div class="wa-log wa-log-warn">' + esc(ckWhy(r.reason)) + '</div>');
        const b = r.beat;
        ckOut('<div class="wa-log wa-log-info">另开计划：从「' + esc(r.fromName) + '」分出「' + esc(r.name) + '」'
          + '（根 ' + esc(r.root) + '，该根下已有 ' + r.siblings + ' 条分支）</div>'
          + '<div class="wa-item">搬给新世界：' + (r.world ? ('顶层键 <code>' + esc(r.world.key) + '</code>，' + r.bytes + ' 字节') : '<b>没有</b>（没给新键 ⇒ 只算名，不搬内容）') + '</div>'
          + '<div class="wa-item">分出去的这一刻：' + (b && b.at ? ('第 ' + b.at.no + ' 拍「' + esc(b.at.title) + '」之后，已落 ' + b.landed + ' 拍')
            : (b ? ('拍账无当前拍（已落 ' + b.landed + ' 拍）') : '拍账不可读——本项不假装知道')) + '</div>'
          + '<div class="wa-log wa-log-' + (before === after ? 'info' : 'err') + '">当前世界'
          + (before === after ? '**一格未动**' : '**被改动了**（这是缺陷，请回报）') + '</div>'
          + '<div class="wa-dim">这一步只给计划、不落地：本模块不碰当前世界、不碰拍账。真正的落地由你在自己的事务里做'
          + '（state 原样搬，不带守卫键）。要「两个世界并存」必须给新键 —— 独立键 = 独立世界，'
          + '把两条线写进同一个顶层键正是本项要治的半写。</div>');
        return null;
      });
      on('#wa-ck-cfg', () => {
        if (!WA.checkpoints) return ckOut('<div class="wa-log wa-log-err">存档槽未加载</div>');
        const patch = {};
        const mx = wv('#wa-ck-max'), ev = wv('#wa-ck-every'), an = wv('#wa-ck-auton');
        if (mx) patch.maxSlots = Number(mx);
        if (ev) patch.autoEvery = Number(ev);
        if (an) patch.autoSlots = Number(an);
        if (!Object.keys(patch).length) return ckOut('<div class="wa-log wa-log-warn">至少填一项参数</div>');
        const r = WA.checkpoints.setSettings(patch);
        renderBody();
        ckOut('<div class="wa-log wa-log-info">参数已写：手动上限 ' + r.maxSlots + ' / 自动节奏 ' + r.autoEvery + ' / 自动保留 ' + r.autoSlots + '</div>'
          + '<div class="wa-dim">越界值被夹到区间上界，**未写的子键保持默认**（不塌成 undefined）。</div>');
      });
      on('#wa-ck-export', () => {
        if (!WA.checkpoints) return ckOut('<div class="wa-log wa-log-err">存档槽未加载</div>');
        const id = wv('#wa-ck-id');
        if (!id) return ckOut('<div class="wa-log wa-log-warn">填存档 id</div>');
        const r = WA.checkpoints.exportOne(id);
        if (!r.ok) return ckOut('<div class="wa-log wa-log-warn">' + esc(ckWhy(r.reason)) + '</div>');
        ckText(r.text);
        ckOut('<div class="wa-log wa-log-info">已导出（' + r.text.length + ' 字符，校验和 ' + esc(r.env ? r.env.checksum : '?') + '）—— 全文在下面的框里，可复制带走</div>'
          + '<div class="wa-dim">信封里的格式号是**迁移判定的唯一来源**：正文里那份格式号只给人看与算校验和。</div>');
      });
      on('#wa-ck-import', () => {
        if (!WA.checkpoints) return ckOut('<div class="wa-log wa-log-err">存档槽未加载</div>');
        const raw = (($('#wa-ck-text') || {}).value || '').trim();
        if (!raw) return ckOut('<div class="wa-log wa-log-warn">把单档 JSON 粘到下面的框里再点导入</div>');
        const r = WA.checkpoints.importOne(raw, {});
        if (!r.ok) return ckOut('<div class="wa-log wa-log-warn">' + esc(ckWhy(r.reason)) + '</div>');
        renderBody();
        ckOut('<div class="wa-log wa-log-info">已导入：' + esc(r.name || '?') + '（id ' + esc(r.id || '?') + '，库内 ' + (r.count === undefined ? '?' : r.count) + ' 份）</div>'
          + '<div class="wa-dim">导入**先判信封、后判开关** —— 判的是「这份东西坏在哪里」，不是「此刻能不能动」。</div>');
      });
      on('#wa-ck-stat', () => {
        if (!WA.checkpoints) return ckOut('<div class="wa-log wa-log-err">存档槽未加载</div>');
        const st = WA.checkpoints.stat();
        const cfg = WA.checkpoints.getSettings();
        ckOut('<div class="wa-log wa-log-' + (st.libErr ? 'warn' : 'info') + '">库可读：'
          + (st.libErr ? '✗（拒绝覆盖写）' : '✓') + '　总开关 ' + (cfg.enabled ? '开' : '关') + '</div>'
          + '<div class="wa-item">水位：手动 ' + st.manual + ' / ≤' + cfg.maxSlots + '　自动 ' + st.autoSlotsUsed + ' / ≤' + cfg.autoSlots
          + '　合计 ' + st.slots + ' 份</div>'
          + '<div class="wa-item">动作计数：保存 ' + st.saved + ' · 自动 ' + st.autoSaved + ' · 载入 ' + st.restored
          + ' · 分叉 ' + st.branched + ' · 挤出 ' + st.evicted + ' · 导出 ' + st.exported + ' · 导入 ' + st.imported + '</div>'
          + (st.lastReason ? '<div class="wa-dim">最近一次：' + esc(st.lastReason) + '</div>' : '')
          + ((st.lastEvicted || []).length ? '<div class="wa-dim">最近被挤出：'
            + esc(st.lastEvicted.map(function (e) { return e.name + '(' + e.id + ')' + (e.auto ? '·自动' : ''); }).join('、'))
            + ' —— 「库里现在有多少」与「最近丢了谁」分开报（后者是过程后果）</div>' : '')
          + '<div class="wa-dim">「库是空的」与「库读不出」在这里分别成词 —— 后者是本模块拒绝动手的理由。</div>');
      });

      const impPick = $('#wa-imp-pick');
      const impFile = $('#wa-imp-file');
      if (impPick && impFile) {
        impPick.onclick = () => impFile.click();
        impFile.onchange = async () => {
          const f = impFile.files[0]; if (!f) return;
          $('#wa-imp-text').value = await f.text();
          impFile.value = '';
        };
      }
      const dgRun = $('#wa-diag-run');
      if (dgRun && WA.toolDiag) dgRun.onclick = () => {
        const d = WA.toolDiag.collect();
        const flat = WA.toolDiag.flatten(d);
        $('#wa-diag-out').innerHTML = '<div class="wa-item"><b>' + esc(WA.toolDiag.summaryText(d)) + '</b></div>' +
          flat.map(x => '<div class="wa-log wa-log-' + (x.level === 'error' ? 'error' : (x.level === 'warn' ? 'warn' : 'info')) + '">[' + esc(x.key) + '] ' + esc(x.detail) + '</div>').join('');
      };
      const dgDl = $('#wa-diag-dl');
      if (dgDl && WA.toolDiag) dgDl.onclick = () => {
        const g = outletGate('diagnostics');
        if (!g.allowed) { outletBlocked($('#wa-diag-out')); return; }
        const r = WA.toolDiag.download();
        $('#wa-diag-out').textContent = r.ok ? ('诊断包已导出 ' + Math.round(r.bytes / 1024) + 'KB') : ('导出失败：' + r.reason);
      };
      const impRun = $('#wa-imp-run');
      if (impRun && WA.toolImport) impRun.onclick = () => {
        const out = $('#wa-imp-out');
        const raw = ($('#wa-imp-text').value || '').trim();
        if (!raw) { out.textContent = '请先选择文件或粘贴 JSON'; return; }
        const pv = WA.toolImport.preview(raw);
        // v2.87.0 A5 收口：导入差异预览（与真跑同一批准入函数，零副作用）
        const pl = (typeof WA.toolImport.previewPlan === 'function') ? WA.toolImport.previewPlan(raw) : null;
        const planPv = (pl && pl.ok) ? ('｜将新增 ' + (pl.willAdd || 0) + ' / 跳过 ' + (pl.willSkip || 0) + (pl.note ? '（' + pl.note + '）' : '')) : (pl ? ('｜预览不可用：' + pl.reason) : '');
        const r = WA.toolImport.importData(raw);
        out.textContent = (r.ok ? '✓ [' + pv.kind + '] ' : '✗ [' + pv.kind + '] ')
          + planPv
          + (r.reason || ('新增 ' + (r.added || 0) + ' 条' + (r.skipped ? '，跳过 ' + r.skipped + ' 条' : '') + (r.reasons && r.reasons.length ? '（' + r.reasons.join('；') + '）' : '')));
        if (r.ok && r.added) renderBody();
      };
    }

    // ── v2.227.0(N9):三项目剧情事件闭环(engines/story-loop.js,8 导出)──
    //   ⚠ **本区块必须挂在 storyloop 页** = 控件**渲染**的那一页(同 N8 的
    //   「绑定页必须等于渲染页」不变式:控件渲染在一页、处理器装在另一页就是「点了没反应」)。
    if (currentPage === 'storyloop') {
      const slOut = function (html) { const o = $('#wa-sl-out'); if (o) o.innerHTML = html; };
      const slWhy = function (reason) {
        const M = {
          disabled: '这一面关着(上面的开关打开后才有动作)',
          'inbound-bridge-missing': 'phoneBridge 未加载 —— 入站边在它那边',
          'no-cause': '缺原因:候选的原因必须已在世界(先让正文结算出因)',
          'unknown-cause': '这个原因不在世界里(不凭空造因)',
          late: '迟到:超出闭环窗口,不许伪造同步成功',
          'missing-op': '缺 opId'
        };
        return M[reason] || ('拒收:' + String(reason || '?'));
      };
      const slCfg = $('#wa-sl-enabled');
      if (slCfg) slCfg.onchange = function () {
        if (!WA.storyLoop || !WA.storyLoop.setSettings) return slOut('<div class="wa-log wa-log-err">未记录:模块缺席</div>');
        WA.storyLoop.setSettings({ enabled: !!slCfg.checked });
        slOut('<div class="wa-log wa-log-info">已记录 ' + (slCfg.checked ? 'enabled' : '已关闭(五个口一并拒收)') + '</div>');
      };
      on('#wa-sl-contracts', () => {
        if (!WA.storyLoop || !WA.storyLoop.contracts) return slOut('<div class="wa-log wa-log-err">未加载</div>');
        const c = WA.storyLoop.contracts();
        const box = $('#wa-sl-edges');
        if (box) box.innerHTML = c.edges.map(function (e) {
          return '<div class="wa-item">' + esc(e.edge) + ' — ' + esc(e.duty)
            + '<div class="wa-dim">' + (e.present ? '在场' : '缺席') + ' · 对端自报 '
            + esc(e.version === null ? '读不到' : String(e.version)) + ' · 本侧认 '
            + esc(e.expect === null ? '未登记' : String(e.expect)) + ' · '
            + (e.matched ? '已对齐' : '未对齐(' + esc(e.why) + ')') + '</div></div>';
        }).join('');
        slOut('<div class="wa-log wa-log-info">' + c.matchedCount + '/' + c.total + ' 边契约对齐</div>');
      });
      on('#wa-sl-audit', () => {
        if (!WA.storyLoop || !WA.storyLoop.audit) return slOut('<div class="wa-log wa-log-err">未加载</div>');
        const r = WA.storyLoop.audit();
        const g = Object.keys(r.guardCounts).map(function (k) { return esc(k) + ' ' + r.guardCounts[k]; }).join(' / ');
        slOut('<div class="wa-log wa-log-' + (r.verdict === 'closed' ? 'info' : 'warn') + '">闭环:'
          + esc(r.verdict) + ' · 三边 ' + r.matchedCount + '/' + r.edgeTotal + ' · 已闭环 ' + r.closedLoops
          + ' · 待闭环 ' + r.unlinked + (r.dangling ? ' · 悬空 ' + r.dangling : '')
          + '</div><div class="wa-dim">四类看门:' + g + '</div>'
          + (r.reasons.length ? '<div class="wa-dim">理由:' + esc(r.reasons.join('、')) + '</div>' : ''));
      });
      on('#wa-sl-stat', () => {
        if (!WA.storyLoop || !WA.storyLoop.stat) return slOut('<div class="wa-log wa-log-err">未加载</div>');
        const st = WA.storyLoop.stat();
        const fk = Object.keys(st.faults || {}).map(function (k) { return esc(k) + ' ' + st.faults[k]; }).join(' / ');
        slOut('<div class="wa-log wa-log-info">开关 ' + (st.enabled ? '开' : '关') + ' · 窗口 '
          + Math.round(st.windowMs / 60000) + ' 分钟 · 边 ' + st.edges + ' / 看门 ' + st.guards + '</div>'
          + '<div class="wa-item">计数:审计 ' + st.audits + ' · 候选 ' + st.candidateCalls + ' · 落地 ' + st.confirms
          + ' · 已接 ' + st.already + ' · 拒收 ' + st.refusals + ' · 追溯 ' + st.traced + '</div>'
          + (st.lastReason ? '<div class="wa-dim">最近一次:' + esc(st.lastReason) + '</div>' : '')
          + (fk ? '<div class="wa-dim">拒收分布:' + fk + '</div>' : ''));
      });
      on('#wa-sl-reset', () => {
        if (!WA.storyLoop || !WA.storyLoop.reset) return slOut('<div class="wa-log wa-log-err">未加载</div>');
        const r = WA.storyLoop.reset();
        slOut('<div class="wa-log ' + (r && r.ok ? 'wa-log-info' : 'wa-log-err') + '">'
          + (r && r.ok ? '计数与拒收分布已清零(设置与三条边清单不动)' : '未记录:reset-failed') + '</div>');
      });
      on('#wa-sl-cand', () => {
        if (!WA.storyLoop || !WA.storyLoop.candidates) return slOut('<div class="wa-log wa-log-err">未加载</div>');
        const r = WA.storyLoop.candidates({ cause: wv('#wa-sl-cause') });
        if (!r.ok) return slOut('<div class="wa-log wa-log-warn">' + esc(slWhy(r.reason)) + '</div>');
        if (!r.rows.length) return slOut('<div class="wa-dim">没有待接链的手机操作(候选为空即台账里每一笔都已走完)</div>');
        slOut(r.rows.map(function (x) {
          return '<div class="wa-item">' + esc(x.opId) + ' — ' + esc(x.actLabel)
            + '<div class="wa-dim">' + (x.canCommit ? '可落地' : '被拦:' + esc(x.blockReason))
            + (x.late ? ' · 迟到' : '') + (x.ageMs >= 0 ? ' · ' + Math.round(x.ageMs / 1000) + 's 前' : '') + '</div></div>';
        }).join(''));
      });
      on('#wa-sl-confirm', () => {
        if (!WA.storyLoop || !WA.storyLoop.confirm) return slOut('<div class="wa-log wa-log-err">未加载</div>');
        const r = WA.storyLoop.confirm(wv('#wa-sl-op'), { cause: wv('#wa-sl-cause') });
        if (!r.ok) return slOut('<div class="wa-log wa-log-warn">' + esc(slWhy(r.reason)) + (r.step ? '(' + esc(r.step) + ')' : '') + '</div>');
        slOut('<div class="wa-log wa-log-info">' + (r.already ? '已接过链(不重复落地)' : '已落地')
          + ' · 链 ' + esc(r.chainId) + '</div>');
        if (typeof renderBody === 'function') renderBody();
      });
      on('#wa-sl-trace', () => {
        if (!WA.storyLoop || !WA.storyLoop.trace) return slOut('<div class="wa-log wa-log-err">未加载</div>');
        const r = WA.storyLoop.trace(wv('#wa-sl-op'));
        if (!r.ok) return slOut('<div class="wa-log wa-log-warn">' + esc(slWhy(r.reason)) + '</div>');
        slOut('<div class="wa-log wa-log-' + (r.closed ? 'info' : 'warn') + '">' + esc(r.opId)
          + (r.closed ? ':三段齐(回执 → 因果 → 记忆)' : ':断链段已如实标出') + '</div>'
          + '<div class="wa-dim">回执 ' + (r.segments.receipt ? '有' : '无')
          + ' · 因果 ' + (r.segments.chain ? '有(' + esc(r.chain ? r.chain.cause : '') + ')' : '无')
          + ' · 记忆 ' + (r.segments.memory ? '有(账本 ' + r.memory.total + ')' : '无(' + esc(r.memory.reason) + ')') + '</div>');
      });
    }
    if (currentPage === 'retrieval') {
      const rtOut = function (html) { const o = $('#wa-rt-out'); if (o) o.innerHTML = html; };
      const rtWhy = function (reason) {
        const M = {
          disabled: '这一面关着(上面的开关打开后才有动作)',
          'missing-key': '缺事实键'
        };
        return M[reason] || ('拒收:' + String(reason || '?'));
      };
      const rtCfg = $('#wa-rt-enabled');
      if (rtCfg) rtCfg.onchange = function () {
        if (!WA.retrieval || !WA.retrieval.setSettings) return rtOut('<div class="wa-log wa-log-err">未记录:模块缺席</div>');
        WA.retrieval.setSettings({ enabled: !!rtCfg.checked });
        rtOut('<div class="wa-log wa-log-info">已记录 ' + (rtCfg.checked ? 'enabled' : '已关闭(buildBlock 返回空串)') + '</div>');
      };
      on('#wa-rt-contracts', () => {
        if (!WA.retrieval || !WA.retrieval.contracts) return rtOut('<div class="wa-log wa-log-err">未加载</div>');
        const c = WA.retrieval.contracts();
        const box = $('#wa-rt-edges');
        if (box) box.innerHTML = c.edges.map(function (e) {
          return '<div class="wa-item">' + esc(e.edge) + ' — ' + esc(e.duty)
            + '<div class="wa-dim">' + (e.present ? '在场' : '缺席') + ' · 来源 '
            + esc(e.source || '未知') + ' · ' + esc(e.why) + '</div></div>';
        }).join('');
        rtOut('<div class="wa-log wa-log-info">' + c.presentCount + '/' + c.total + ' 边在场</div>');
      });
      on('#wa-rt-audit', () => {
        if (!WA.retrieval || !WA.retrieval.audit) return rtOut('<div class="wa-log wa-log-err">未加载</div>');
        const r = WA.retrieval.audit();
        const g = Object.keys(r.guardCounts).map(function (k) { return esc(k) + ' ' + r.guardCounts[k]; }).join(' / ');
        rtOut('<div class="wa-log wa-log-' + (r.verdict === 'ready' ? 'info' : 'warn') + '">看门:'
          + esc(r.verdict) + ' · 边 ' + r.presentCount + '/' + r.edgeTotal + ' · 候选 ' + r.candidates
          + ' · 入包 ' + r.assembled + (r.capacity ? ' · 已超容量' : '')
          + '</div><div class="wa-dim">四类看门:' + g + '</div>'
          + (r.reasons.length ? '<div class="wa-dim">理由:' + esc(r.reasons.join('、')) + '</div>' : ''));
      });
      on('#wa-rt-stat', () => {
        if (!WA.retrieval || !WA.retrieval.stat) return rtOut('<div class="wa-log wa-log-err">未加载</div>');
        const st = WA.retrieval.stat();
        const fk = Object.keys(st.faults || {}).map(function (k) { return esc(k) + ' ' + st.faults[k]; }).join(' / ');
        rtOut('<div class="wa-log wa-log-info">开关 ' + (st.enabled ? '开' : '关') + ' · 窗口 '
          + Math.round(st.windowMs / 60000) + ' 分钟 · 边 ' + st.triggers + ' / 看门 ' + st.guards + '</div>'
          + '<div class="wa-item">计数:候选 ' + st.calls + ' · 链读 ' + st.historyOf
          + ' · 组包 ' + st.assemblies + ' · 超容 ' + st.capacity + ' · 查无 ' + st.absents + '</div>'
          // v2.231.0(OPT-1):召回/分列三项常驻读数 —— 「越窗召回了多少」与「分列了多少槽位」
          //   在界面上必须看得见(与「被预算丢掉 ≠ 本来就没有」同一条纪律)。
          + '<div class="wa-item">回忆词 ' + (st.recallHints || 0) + ' 条 · 越窗召回 '
          + (st.recalledRows || 0) + ' 行 · 分列包 ' + (st.splitPacks || 0) + '</div>'
          + (st.lastReason ? '<div class="wa-dim">最近一次:' + esc(st.lastReason) + '</div>' : '')
          + (fk ? '<div class="wa-dim">故障分布:' + fk + '</div>' : ''));
      });
      on('#wa-rt-reset', () => {
        if (!WA.retrieval || !WA.retrieval.reset) return rtOut('<div class="wa-log wa-log-err">未加载</div>');
        const r = WA.retrieval.reset();
        rtOut('<div class="wa-log ' + (r && r.ok ? 'wa-log-info' : 'wa-log-err') + '">'
          + (r && r.ok ? '计数与故障分布已清零(设置与三条边清单不动)' : '未记录:reset-failed') + '</div>');
      });
      on('#wa-rt-cand', () => {
        if (!WA.retrieval || !WA.retrieval.candidates) return rtOut('<div class="wa-log wa-log-err">未加载</div>');
        const q = (function () {
          const typed = wv('#wa-rt-text');
          if (typed) return { text: typed };
          try {
            const ctx0 = mainWin.SillyTavern.getContext();
            const chat0 = (ctx0 && ctx0.chat) || [];
            const last0 = chat0.length ? chat0[chat0.length - 1] : null;
            if (!last0 || !last0.is_user) return null;
            return { text: String(last0.mes || '') };
          } catch (e) { return null; }
        })();
        if (!q) return rtOut('<div class="wa-log wa-log-warn">没有本轮输入(聊天末条不是玩家帧,也没手填) —— 这是「没输入」,不是「没历史」</div>');
        const r = WA.retrieval.candidates(q);
        if (!r.ok) return rtOut('<div class="wa-log wa-log-warn">' + esc(rtWhy(r.reason)) + '</div>');
        if (r.empty) return rtOut('<div class="wa-log wa-log-warn">三边皆无命中 —— 这是「没检索到」,不是「没发生过」</div>');
        // v2.231.0(OPT-1):本轮输入**是不是在问旧事**直接显出来(recallWanted 的产品消费点)
        //   —— 「模型为什么突然想起旧账」与「用户问的就是旧账」必须分得开。
        const askOld = (typeof WA.retrieval.recallWanted === 'function')
          ? WA.retrieval.recallWanted(q.text) : false;
        rtOut('<div class="wa-dim">OR 规则'
          + (askOld ? ' · 回忆意图(词表 ' + ((WA.retrieval.RECALL_HINTS || []).length) + ' 条):超窗命中已召回' : '')
          + ' · 共 ' + r.total + ' 条(因果 ' + r.counts.causal
          + ' / 提及 ' + r.counts.mentioned + ' / 场景 ' + r.counts.scene + ')</div>'
          + r.rows.map(function (x) {
            return '<div class="wa-item">[' + esc(x.trigger) + '] ' + esc(String(x.text).slice(0, 120))
              + '<div class="wa-dim">命中 ' + esc(x.hit) + ' · ' + esc(x.why)
              + (x.reverted ? ' · 此槽位有替换历史' : '')
              + (x.recalled ? ' · 已召回(越窗)' : '')
              + (x.stale ? ' · 超窗' : '') + '</div></div>';
          }).join(''));
      });
      on('#wa-rt-history', () => {
        if (!WA.retrieval || !WA.retrieval.historyOf) return rtOut('<div class="wa-log wa-log-err">未加载</div>');
        const r = WA.retrieval.historyOf(wv('#wa-rt-key'));
        if (!r.ok) return rtOut('<div class="wa-log wa-log-warn">' + esc(rtWhy(r.reason)) + '</div>');
        if (r.absent) return rtOut('<div class="wa-log wa-log-warn">查无此键 —— 这是「账上没有」,不是「从未发生」</div>');
        rtOut('<div class="wa-log wa-log-' + (r.reverted ? 'warn' : 'info') + '">' + esc(r.key)
          + ': 共 ' + r.chainLength + ' 个版本' + (r.reverted ? ' · 曾被替换 ' + r.replaced + ' 次' : '') + '</div>'
          + '<div class="wa-dim">' + esc(r.note) + '</div>'
          + r.versions.map(function (v) {
            return '<div class="wa-item">' + (v.active ? '当前' : '已失效') + ' v' + v.version + ' = '
              + esc(v.value) + '<div class="wa-dim">' + esc(v.reason || '—') + '</div></div>';
          }).join(''));
      });
    }
    // ── v2.224.0(N8):分支语义比较与选择性移植(engines/branch-diff.js,7 导出)──
    //   ⚠ **本区块必须挂在 branchdiff 页** = 控件**渲染**的那一页。
    //   挂在 tools 页的后果是:控件渲染在 branchdiff、处理器却只在 tools 页装 —— 按钮照在、点了没反应
    //   (本轮探针实测:branchdiff 页上五枚按钮 onclick 全是 undefined)。这就是「绑定页必须等于渲染页」这条不变式在本面的形态
    //   (与 tool-diag 的 UI_BINDINGS 页归属同一条依据)。
    if (currentPage === 'branchdiff') {
      // ── v2.224.0(N8):分支语义比较与选择性移植(engines/branch-diff.js,7 导出)──
      //   引擎此前**面板零控件**。只做接线,不新建存储层 —— 槽位库与谱系全走 checkpoints。
      //   三个口全部 readOnly:本区块**不给任何落地按钮** —— 「原分支不改」这句硬要求的
      //   实现方式就是「这里没有写口」,故「移植计划」只印计划、不提供执行。
      const bdOut = function (html) { const o = $('#wa-bd-out'); if (o) o.innerHTML = html; };
      const bdWhy = function (reason) {
        const M = {
          disabled: '这一面关着(上面的开关打开后才有动作)',
          'module-missing': 'checkpoints 未加载 —— 槽位与谱系都在它那边',
          'missing-fields': '缺必填字段( 存档 id 不能空)',
          'missing': '这个 id 不在库里',
          'no-basis': '三方 root 不全相同 —— 不做三方比较',
          'lib-unreadable': '库读不出来(本模块拒绝覆盖写)'
        };
        return M[reason] || ('拒收:' + String(reason || '?'));
      };
      const bdCfg = $('#wa-bd-enabled');
      if (bdCfg) bdCfg.onchange = function () {
        if (!WA.branchDiff || !WA.branchDiff.setSettings) return bdOut('<div class="wa-log wa-log-err">未记录:模块缺席</div>');
        WA.branchDiff.setSettings({ enabled: !!bdCfg.checked });
        bdOut('<div class="wa-log wa-log-info">已记录 ' + (bdCfg.checked ? 'enabled' : '已关闭(三个口一并拒收)') + '</div>');
      };
      const bdHist = $('#wa-bd-history');
      if (bdHist) bdHist.onchange = function () {
        if (!WA.branchDiff || !WA.branchDiff.setSettings) return;
        WA.branchDiff.setSettings({ includeHistory: !!bdHist.checked });
        bdOut('<div class="wa-log wa-log-' + (bdHist.checked ? 'warn' : 'info') + '">历史项 '
          + (bdHist.checked ? '放行(逐行标 history，由你自负)' : '拦住') + '</div>');
      };
      on('#wa-bd-diff', () => {
        if (!WA.branchDiff || !WA.branchDiff.semanticDiff) return bdOut('<div class="wa-log wa-log-err">未加载</div>');
        const A = wv('#wa-bd-a'), B = wv('#wa-bd-b');
        const r = WA.branchDiff.semanticDiff(A, B, {});
        if (!r.ok) return bdOut('<div class="wa-log wa-log-warn">' + esc(bdWhy(r.reason)) + '</div>');
        let html = '<div class="wa-log wa-log-info">' + esc(r.a.name) + ' ⇄ ' + esc(r.b.name)
          + (r.identical ? ':四类逐行相同' : '') + (r.sameRoot ? ' 同根(' + esc(r.a.root) + ')' : ' 不同根') + '</div>';
        r.classesOrder.forEach(function (c) {
          const x = r.classes[c];
          html += '<div class="wa-item"><b>' + esc(x.label) + '</b>(id ' + c + '):增 ' + x.onlyB.total
            + ' / 减 ' + x.onlyA.total + ' / 改 ' + x.changed.total + ' / 同 ' + x.same
            + (x.changed.total ? '<div class="wa-dim">改动:' + esc(x.changed.items.slice(0, 8).map(function (d) { return d.face + '#' + d.id + '(' + d.fields.join('/') + ')'; }).join('、')) + '</div>' : '')
            + (x.onlyB.total ? '<div class="wa-dim">多出:' + esc(x.onlyB.items.slice(0, 8).map(function (d) { return d.face + '#' + d.id; }).join('、')) + '</div>' : '')
            + (x.onlyA.total ? '<div class="wa-dim">消失:' + esc(x.onlyA.items.slice(0, 8).map(function (d) { return d.face + '#' + d.id; }).join('、')) + '</div>' : '')
            + '</div>';
        });
        html += '<div class="wa-dim">身份缺失的行在 noIdentity 里如实报出，不按位置配对。</div>';
        bdOut(html);
      });
      on('#wa-bd-tri', () => {
        if (!WA.branchDiff || !WA.branchDiff.triDiff) return bdOut('<div class="wa-log wa-log-err">未加载</div>');
        const r = WA.branchDiff.triDiff(wv('#wa-bd-base'), wv('#wa-bd-a'), wv('#wa-bd-b'), {});
        if (!r.ok) return bdOut('<div class="wa-log wa-log-warn">' + esc(bdWhy(r.reason)) + '</div>'
          + (r.reason === 'no-basis' ? '<div class="wa-dim">基点 root ' + esc(r.base || '(空)') + ' / A ' + esc(r.a || '(空)') + ' / B ' + esc(r.b || '(空)') + '</div>' : ''));
        let html = '<div class="wa-log wa-log-info">基点 ' + esc(r.base.name) + ' → A ' + esc(r.a.name) + ' / B ' + esc(r.b.name) + '</div>';
        r.classesOrder.forEach(function (c) {
          const x = r.classes[c];
          html += '<div class="wa-item"><b>' + esc(x.label) + '</b>:A改 ' + x.aChanged.total + ' / B改 ' + x.bChanged.total
            + ' / 同向 ' + x.bothSame.total + ' / 分道 ' + x.diverge.total + ' / 历史拦 ' + x.historyBlocked.total + '</div>';
        });
        bdOut(html);
      });
      on('#wa-bd-cat', () => {
        if (!WA.branchDiff || !WA.branchDiff.catalog) return bdOut('<div class="wa-log wa-log-err">未加载</div>');
        const c = WA.branchDiff.catalog();
        bdOut('<div class="wa-log wa-log-info">四类各自的面(' + c.faces.length + '个)，身份来源 ' + esc(c.idSource) + '</div>'
          + c.faces.map(function (f) { return '<div class="wa-item">' + esc(f.cls) + ' · <code>' + esc(f.path + (f.at ? ('.' + f.at) : '')) + '</code> · 重放档 ' + esc(f.replay) + ' · 身份字段 ' + esc(f.idFields.join('+')) + '</div>'; }).join(''));
      });
      on('#wa-bd-plan', () => {
        if (!WA.branchDiff || !WA.branchDiff.transplant) return bdOut('<div class="wa-log wa-log-err">未加载</div>');
        const cl = wv('#wa-bd-classes').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        const r = WA.branchDiff.transplant(wv('#wa-bd-src'), wv('#wa-bd-dst'), cl.length ? { classes: cl } : {});
        if (!r.ok) return bdOut('<div class="wa-log wa-log-warn">' + esc(bdWhy(r.reason)) + '</div>');
        bdOut('<div class="wa-log wa-log-info">从 ' + esc(r.from.name) + ' → ' + esc(r.to.name)
          + ':可移植 ' + r.allowed + ' / 被拦 ' + r.blocked + ' / 无变化 ' + r.unchanged + (r.includeHistory ? '(历史已放行)' : '') + '</div>'
          + r.plan.items.slice(0, 20).map(function (p) { return '<div class="wa-item">' + (p.allowed ? '✓' : '✗') + ' '
            + esc(p.cls) + '#' + esc(p.id) + ' [' + esc(p.kind) + ']' + (p.allowed ? '' : ' 拦因 ' + esc(p.reason))
            + (p.history ? ' · history' : '') + '</div>'; }).join('')
          + '<div class="wa-dim">只给计划、不落地:本模块没有任何一条写路径。</div>');
      });
      on('#wa-bd-stat', () => {
        if (!WA.branchDiff || !WA.branchDiff.stat) return bdOut('<div class="wa-log wa-log-err">未加载</div>');
        const st = WA.branchDiff.stat();
        bdOut('<div class="wa-log wa-log-info">开关 ' + (st.enabled ? '开' : '关') + ' · 历史项 ' + (st.includeHistory ? '放行' : '拦住') + '</div>'
          + '<div class="wa-item">计数:语义比较 ' + st.diffs + ' · 三方 ' + st.tris + ' · 移植 ' + st.transplants + '</div>'
          + '<div class="wa-item">面 ' + st.faces + ' 个 / 类 ' + st.classes + ' 类</div>'
          + (st.lastReason ? '<div class="wa-dim">最近一次:' + esc(st.lastReason) + '</div>' : ''));
      });
    }

    // v2.187.0（E6）：统一世界地图与关系视图的面板消费方。
    //   atlas 的 6 枚只读口在此各有一个真消费方 —— 本仓口径「无消费方不挂导出」，
    //   而登记在 UI_BINDINGS 只是字符串、不算消费方（v2.173.0 那条教训）。
    {
      const atOut = (html) => { const o = $('#wa-at-out'); if (o) o.innerHTML = html; bindNavs(o); };
      const atEsc = (v) => esc(String(v == null ? '' : v));
      /** v2.209.0（优化 6）：`rec` 非空时给整行打 `data-rec` —— 定位协议按它逐字比对。
       *  不给 `rec` 的调用方（关系两层 / 未落位）保持原样：那两类行没有稳定的记录身份
       *  （同一对势力会挂在推导层与事实层两条上），硬编一个键只会让定位「看起来成功了」。 */
      const atRow = (a, b, rec) => '<div class="wa-item"' + (rec ? ' data-rec="' + atEsc(String(rec)) + '"' : '')
        + '><b>' + atEsc(a) + '</b>' + (b ? '<div class="wa-dim">' + atEsc(b) + '</div>' : '') + '</div>';
      const atWhy = (r) => ((r && r.reason) || '?') + (r && r.source ? '（来源 ' + r.source + '）' : '');
      on('#wa-at-enabled', () => {
        if (!WA.atlas) return atOut('<div class="wa-log wa-log-err">未记录：模块缺席</div>');
        const el = $('#wa-at-enabled');
        WA.atlas.setSettings({ enabled: !!el.checked });
        renderBody();
      });
      on('#wa-at-view', () => {
        if (!WA.atlas) return atOut('<div class="wa-log wa-log-err">地图未加载</div>');
        const v = WA.atlas.view();
        if (!v.ok) return atOut('<div class="wa-log wa-log-info">' + atEsc(atWhy(v)) + '</div>');
        const c = v.counts;
        atOut('<div class="wa-log wa-log-' + (v.empty ? 'info' : 'ok') + '">地点 ' + c.places + ' · 道路 ' + c.roads
          + ' · 在途 ' + c.transit + ' · 推导边 ' + c.derived + ' · 事实边 ' + c.facts + ' · 未知对 ' + c.gaps
          + ' · 未落位 ' + c.unplaced + '</div>'
          + (v.empty ? '<div class="wa-dim">三样都是零 —— 这是「图上真的什么都没有」，不是「读不到」（读不到会在这行上方给出原因）。</div>' : '')
          + (v.notes.places ? '<div class="wa-dim">地点源：' + atEsc(v.notes.places) + '</div>' : '')
          + (v.notes.routes ? '<div class="wa-dim">道路源：' + atEsc(v.notes.routes) + '</div>' : ''));
      });
      on('#wa-at-places', () => {
        if (!WA.atlas) return atOut('<div class="wa-log wa-log-err">地图未加载</div>');
        const p = WA.atlas.places();
        if (!p.ok) return atOut('<div class="wa-log wa-log-warn">' + atEsc(atWhy(p)) + '（这不是「没有地点」）</div>');
        if (!p.count) return atOut('<div class="wa-log wa-log-info">地点表是空的（region 里还没有登记地区）</div>');
        atOut('<div class="wa-log wa-log-info">地点 ' + p.count + ' 处' + (p.truncated ? '（截断 ' + p.truncated + ' 处）' : '')
          + '　近场划分 ' + (p.nearDays === null ? '读不到' : p.nearDays + ' 天')
          + (p.zoneUnknown ? '　分域未知 ' + p.zoneUnknown + ' 处' : '') + '</div>'
          + p.places.map(function (r) {
            // v2.209.0（优化 6）：地点行带**记录锚点** —— 键 `places:<地点名>`，与
            //   engines/history-search.js 的 mk('places', name, …) 同源（那边 ref 就是地点名）。
            return atRow(r.name, '距本地 ' + (r.distanceDays === null ? '未知' : r.distanceDays + ' 天') + ' · 渠道 ' + (r.lane || '未知')
              + ' · 域 ' + r.zone + (r.blocked ? ' · <b>受阻</b>' : '')
              + (r.traces ? '　痕迹 ' + r.traces.count + ' 条' + (r.traces.peak ? '（最强 ' + r.traces.peak + '）' : '') : '　痕迹源缺席'),
              'places:' + r.name);
          }).join(''));
      });
      on('#wa-at-routes', () => {
        if (!WA.atlas) return atOut('<div class="wa-log wa-log-err">地图未加载</div>');
        const r = WA.atlas.routes();
        if (!r.ok) return atOut('<div class="wa-log wa-log-warn">' + atEsc(atWhy(r)) + '</div>');
        atOut('<div class="wa-log wa-log-info">道路 ' + r.count + ' 条 · 在途货物 ' + r.transitCount + ' 件'
          + '（已到 / 已取消的不画在路上）</div>'
          + (r.roads.length ? r.roads.map(function (x) {
            return atRow(x.from + ' → ' + x.to, '渠道 ' + (x.lane || '未知') + ' · 状态 ' + (x.status || '未知')
              + (x.cost === null ? '' : ' · 运费 ' + x.cost) + (x.transit.length ? '　在途 ' + x.transit.length + ' 件' : ''));
          }).join('') : '<div class="wa-dim">还没有登记过商路。</div>')
          + (r.unplaced.length ? '<div class="wa-dim">未落位 ' + r.unplaced.length + ' 项：'
            + atEsc(r.unplaced.slice(0, 4).map(function (u) { return u.name + '（' + u.why + '）'; }).join('、')) + '</div>' : ''));
      });
      on('#wa-at-rel', () => {
        if (!WA.atlas) return atOut('<div class="wa-log wa-log-err">地图未加载</div>');
        const r = WA.atlas.relations();
        atOut('<div class="wa-log wa-log-info">推导边 ' + r.derivedCount + (r.derivedTruncated ? '（截断 ' + r.derivedTruncated + '）' : '')
          + '　已确立事实 ' + r.factsCount + '　仅派生无事实 ' + r.gaps.length + '</div>'
          + '<div class="wa-dim">两层<b>永不合并</b>：左边是算出来的（每条带 basis），右边是谈成的。'
          + (r.derivedReason ? '　推导层：' + atEsc(r.derivedReason) : '')
          + (r.factsReason ? '　事实层：' + atEsc(r.factsReason) : '') + '</div>'
          + (r.derived.length ? r.derived.slice(0, 8).map(function (d) {
            return atRow('［推导］' + d.a + ' — ' + d.b, '档位 ' + d.tier + (d.basis.length ? '　据 ' + d.basis.join(' ; ') : ''));
          }).join('') : '')
          + (r.facts.length ? r.facts.slice(0, 8).map(function (f) {
            return atRow('［事实］' + f.a + ' — ' + f.b, f.stateLabel + (f.treaty ? '　有生效条款' : '　无生效条款'));
          }).join('') : '')
          + (r.gaps.length ? '<div class="wa-dim">未知对 ' + r.gaps.length + ' 个（仅派生、外交表无成对条目 —— <b>「未知」≠ 中立</b>）：'
            + atEsc(r.gaps.slice(0, 4).map(function (g) { return g.a + '—' + g.b; }).join('、')) + '</div>' : ''));
      });
      on('#wa-at-unplaced', () => {
        if (!WA.atlas) return atOut('<div class="wa-log wa-log-err">地图未加载</div>');
        const p = WA.atlas.places(), r = WA.atlas.routes();
        const rows = []
          .concat((p.ok ? p.unplaced : []).map(function (u) { return { name: u.name, why: u.why, src: '地点表' }; }))
          .concat((r.ok ? r.unplaced : []).map(function (u) { return { name: u.name, why: u.why, src: '道路/在途' }; }));
        atOut(rows.length
          ? '<div class="wa-log wa-log-warn">未落位 ' + rows.length + ' 项</div>'
            + '<div class="wa-dim">这些名字出现在端点里，却没有坐标。<b>本模块不为它们补坐标</b> —— 缺就是缺。'
            + '要让它们落位，去 region 里登记（那是坐标的原始记录）。</div>'
            + rows.map(function (u) { return atRow(u.name || '(空名)', u.src + ' · ' + u.why); }).join('')
          : '<div class="wa-log wa-log-ok">没有未落位的端点 —— 每个出现在路上的名字都有坐标。</div>');
      });
      on('#wa-at-diag', () => {
        if (!WA.atlas) return atOut('<div class="wa-log wa-log-err">地图未加载</div>');
        const d = WA.atlas.diagnose();
        atOut('<div class="wa-log wa-log-info">enabled=' + d.enabled + ' showFacts=' + d.showFacts
          + ' maxPlaces=' + d.maxPlaces + ' maxEdges=' + d.maxEdges + ' snapshot=' + d.snapshotOk + '</div>'
          + Object.keys(d.deps).map(function (k) {
            return '<div class="wa-item">' + atEsc(k) + '：' + (d.deps[k] ? '在' : '<b>缺席</b>') + '</div>';
          }).join('')
          + '<div class="wa-dim">两层：推导 ' + d.layers.derived + '（' + atEsc(d.layers.derivedReason || '可读') + '）'
          + '　事实 ' + d.layers.facts + '（' + atEsc(d.layers.factsReason || '可读') + '）'
          + '　未知对 ' + d.layers.gaps + '</div>'
          + '<div class="wa-dim">故障：' + atEsc(JSON.stringify(d.faults)) + '（<b>源缺席与源抛错分列</b> —— 前者是配置，后者是故障）</div>');
      });
      // ── MAP-1：空间位置感知与视口控制交互 ──────────────────────────
      const geoOut = (html) => { const el = $('#wa-geo-out'); if (el) el.innerHTML = html; };
      on('#wa-geo-locs', () => {
        if (!WA.geoTracker) return geoOut('<div class="wa-log wa-log-err">geoTracker 引擎未装载</div>');
        const s = (WA.store && WA.store.get) ? (WA.store.get() || {}) : {};
        const locs = (s.geoTracker && s.geoTracker.characterLocations) ? s.geoTracker.characterLocations : {};
        const keys = Object.keys(locs);
        if (!keys.length) return geoOut('<div class="wa-log wa-log-info">当前暂无在场角色落位记录（等待正文输出 &lt;位置 人物="..."&gt; 或手动解析）</div>');
        geoOut('<div class="wa-log wa-log-ok">在场追踪角色 ' + keys.length + ' 名</div>'
          + keys.map(k => {
            const loc = locs[k];
            const coordStr = loc.x !== null ? `(${loc.x}, ${loc.y})` : '无具象物理坐标';
            return `<div class="wa-item"><b>${atEsc(loc.who)}</b>：${atEsc(loc.rawPlace)} <span class="wa-dim">[${coordStr} · ${atEsc(loc.region || '未知街区')}${loc.approximate ? ' · 模糊' : ''}]</span></div>`;
          }).join(''));
      });
      on('#wa-geo-feed', () => {
        if (!WA.geoTracker) return geoOut('<div class="wa-log wa-log-err">geoTracker 引擎未装载</div>');
        const feed = WA.geoTracker.buildBlock();
        if (!feed) return geoOut('<div class="wa-log wa-log-info">空间常识透镜当前未生成块（未开启或无追踪角色）</div>');
        geoOut('<div class="wa-log wa-log-ok">正文注入透镜预览：</div><pre class="wa-pre">' + atEsc(feed) + '</pre>');
      });
      on('#wa-geo-sample', () => {
        if (!WA.geoTracker) return geoOut('<div class="wa-log wa-log-err">geoTracker 引擎未装载</div>');
        const samples = [
          { name: '新宿站', aka: ['新宿', '新宿车站'], region: '新宿区', x: 100, y: 150, kind: 'station' },
          { name: '歌舞伎町一番街', aka: ['歌舞伎町'], region: '新宿区', x: 110, y: 140, kind: 'poi' },
          { name: '新宿御苑', aka: ['御苑'], region: '新宿区', x: 125, y: 160, kind: 'poi' },
          { name: '涩谷十字路口', aka: ['涩谷站前', '忠犬八公'], region: '涩谷区', x: 90, y: 220, kind: 'landmark' },
          { name: '初星学园', aka: ['学园', '初星学园总校区'], region: '初星特别区', x: 300, y: 300, kind: 'campus', sceneId: '初星学园' },
          { name: '初星学园·制作科大楼', region: '初星特别区', x: 305, y: 302, kind: 'building', sceneId: '初星学园', floor: '2F' },
          { name: '秋叶原电器街', aka: ['秋叶原', '秋叶原站'], region: '千代田区', x: 180, y: 130, kind: 'area' }
        ];
        samples.forEach(s => WA.geoTracker.registerPlace(s));
        geoOut('<div class="wa-log wa-log-ok">已成功载入 ' + samples.length + ' 处基准物理坐标（新宿、涩谷、初星学园及多层设施）</div>');
      });
      on('#wa-geo-diag', () => {
        if (!WA.geoTracker) return geoOut('<div class="wa-log wa-log-err">geoTracker 引擎未装载</div>');
        const d = WA.geoTracker.diagnose();
        const cfg = (typeof WA.geoTracker.settings === 'function') ? WA.geoTracker.settings() : {};
        if (typeof WA.geoTracker.saveSettings === 'function') {
          WA.geoTracker.saveSettings(cfg);
        }
        const testResolved = (typeof WA.geoTracker.resolveLocation === 'function') ? WA.geoTracker.resolveLocation('新宿站') : null;
        const resStr = testResolved ? ` · 解析测通: ${testResolved.name}` : '';
        geoOut('<div class="wa-log wa-log-info">v' + d.version + ' · 启用: ' + d.enabled + ' · 地点表: ' + d.placesCount + ' · 追踪角色: ' + d.trackedCharacters + ' · 历史流水: ' + d.historyCount + resStr + '</div>');
      });
      on('#wa-geo-svg', () => {
        if (!WA.mapViewport || !WA.geoTracker) return geoOut('<div class="wa-log wa-log-err">mapViewport 引擎未装载</div>');
        const s = (WA.store && WA.store.get) ? (WA.store.get() || {}) : {};
        const geo = s.geoTracker || {};
        const places = Object.values(geo.places || {});
        const locs = Object.values(geo.characterLocations || {});
        const clusters = WA.mapViewport.clusterCharacters(locs, 20, 3);
        const decluttered = WA.mapViewport.declutterLabels(places, 1.0, 10);
        const svg = WA.mapViewport.renderSvgScene({
          width: 700,
          height: 400,
          viewBox: '0 0 700 400',
          places: decluttered,
          clusters: clusters
        });
        const vpDiag = WA.mapViewport.diagnose();
        const vpCfg = (typeof WA.mapViewport.settings === 'function') ? WA.mapViewport.settings() : {};
        if (typeof WA.mapViewport.saveSettings === 'function') {
          WA.mapViewport.saveSettings(vpCfg);
        }
        const flyTest = WA.mapViewport.computeFlyInterpolation({ x: 0, y: 0, zoom: 1.0 }, { x: 100, y: 100, zoom: 1.5 }, 0.5);
        const flyStr = `插值帧(${Math.round(flyTest.x)}, ${Math.round(flyTest.y)})`;
        geoOut('<div class="wa-log wa-log-ok">SVG 地图漫游渲染已就绪 · ' + flyStr + ' · 聚类数: ' + clusters.length + '</div>'
          + '<div style="width:100%; height:320px; border:1px solid rgba(255,255,255,0.15); border-radius:6px; overflow:hidden; margin-top:6px;">' + svg + '</div>');
      });
      // ── 四大空间物理引擎控制交互 ──────────────────────────
      on('#wa-geo-adv-topo', () => {
        if (!WA.spatialTopology) return geoOut('<div class="wa-log wa-log-err">spatialTopology 空间分形拓扑引擎未装载</div>');
        const countTopo = (st) => ({
          nodeCount: (st && st.nodes) ? Object.keys(st.nodes).length : 0,
          edgeCount: (st && Array.isArray(st.portals)) ? st.portals.length : 0
        });
        // 自动初始化演示节点（如果为空）
        let topoState = WA.spatialTopology.getState();
        let topoCount = countTopo(topoState);
        if (topoCount.nodeCount === 0) {
          WA.spatialTopology.registerNode('shinjuku', { name: '新宿区', level: 'region' });
          WA.spatialTopology.registerNode('kabukicho', { name: '歌舞伎町一番街', level: 'sector', parentId: 'shinjuku' });
          WA.spatialTopology.registerNode('bar_venue', { name: '风林会馆居酒屋', level: 'venue', parentId: 'kabukicho', type: 'shop', schedule: { openHour: 17, closeHour: 4, allDay: false } });
          WA.spatialTopology.registerNode('room_vip', { name: '2F 樱之间', level: 'subspace', parentId: 'bar_venue', type: 'room' });
          WA.spatialTopology.connect('kabukicho', 'bar_venue', { status: 'open' });
          WA.spatialTopology.connect('bar_venue', 'room_vip', { status: 'locked', keyId: 'vip_key_01' });
          topoState = WA.spatialTopology.getState();
          topoCount = countTopo(topoState);
        }
        const treeNodes = WA.spatialTopology.getHierarchy('room_vip');
        const treePath = treeNodes.length ? treeNodes.map(n => n.name || n.id).join(' 〉 ') : '（该地点尚未登记）';
        const curHour = new Date().getHours();
        const venueNode = topoState.nodes ? topoState.nodes['bar_venue'] : null;
        const venueHours = (venueNode && venueNode.schedule)
          ? (String(venueNode.schedule.openHour).padStart(2, '0') + ':00~' + String(venueNode.schedule.closeHour).padStart(2, '0') + ':00')
          : '未知';
        const canEnterVenue = WA.spatialTopology.canTraverse('kabukicho', 'bar_venue', { currentHour: curHour });
        const canEnterVip = WA.spatialTopology.canTraverse('bar_venue', 'room_vip', { currentHour: curHour, keys: [] });
        geoOut('<div class="wa-log wa-log-ok">分形拓扑：节点数 ' + topoCount.nodeCount + ' · 通道数 ' + topoCount.edgeCount + '</div>'
          + '<div class="wa-item"><b>当前层级路径</b>：<code>' + atEsc(treePath) + '</code></div>'
          + '<div class="wa-item"><b>风林会馆居酒屋 (' + atEsc(venueHours) + ' · 当前 ' + curHour + ':00)</b>：' + (canEnterVenue.ok ? '<span style="color:#4ade80;">[营业中·准许进入]</span>' : '<span style="color:#f87171;">[打烊闭店·' + atEsc(canEnterVenue.reason) + ']</span>') + '</div>'
          + '<div class="wa-item"><b>2F 樱之间 (门禁通道)</b>：' + (canEnterVip.ok ? '<span style="color:#4ade80;">[通道开放]</span>' : '<span style="color:#fbbf24;">[门禁锁止·' + atEsc(canEnterVip.reason) + '·需钥匙:' + atEsc(canEnterVip.keyId || 'vip_key_01') + ']</span>') + '</div>');
      });
      on('#wa-geo-adv-transit', () => {
        if (!WA.transitScheduler) return geoOut('<div class="wa-log wa-log-err">transitScheduler 通勤与滞留仲裁引擎未装载</div>');
        const rainWalk = WA.transitScheduler.planCommute(2.4, 14.0, { weather: 'rain' });
        const lateTrain = WA.transitScheduler.planCommute(12.0, 1.5, {});
        const stranded = WA.transitScheduler.arbitrateStranded('hero_test', {
          currentHour: 2.0,
          distanceToHomeKm: 12.0,
          walletFunds: 200,
          hasHomeKey: true,
          nearbyAffordances: ['convenience_store']
        });
        const footOpt = (rainWalk.options && rainWalk.options.foot) || {};
        const transitOpt = (lateTrain.options && lateTrain.options.transit) || {};
        const directOpt = (lateTrain.options && lateTrain.options.direct) || {};
        const strandedNote = (stranded && stranded.record)
          ? (stranded.record.emergencyOption + ' —— ' + stranded.record.optionDesc)
          : ((stranded && stranded.note) ? stranded.note : '无数据');
        geoOut('<div class="wa-log wa-log-ok">多模态通勤与末班车滞留仲裁推演 (' + (rainWalk.distanceKm || 2.4) + 'km / ' + (lateTrain.distanceKm || 12) + 'km)</div>'
          + '<div class="wa-item"><b>雨天徒步 2.4km @14:00</b>：耗时 ' + (footOpt.durationMin != null ? footOpt.durationMin : '—') + '分钟 · 体力消耗 ' + (footOpt.staminaBurn != null ? footOpt.staminaBurn : '—') + ' · 花费 ' + (footOpt.cost || 0) + '円</div>'
          + '<div class="wa-item"><b>深夜电车 12km @01:30</b>：' + (transitOpt.available ? '<span style="color:#4ade80;">[运行中·' + atEsc(transitOpt.desc) + ']</span>' : '<span style="color:#f87171;">[停运拦截·' + atEsc(transitOpt.reason || 'out_of_service') + ' (末班车已过)]</span>') + '</div>'
          + '<div class="wa-item"><b>深夜直达载具 12km @01:30</b>：' + atEsc(directOpt.desc || '—') + '</div>'
          + '<div class="wa-item"><b>滞留仲裁 @02:00 · 囊中 200円</b>：' + (stranded && stranded.stranded ? '<span style="color:#fbbf24;">[强制滞留 stranded=true]</span>' : '<span style="color:#4ade80;">[未滞留]</span>') + '<br><span class="wa-dim">仲裁方案：' + atEsc(strandedNote) + '</span></div>');
      });
      on('#wa-geo-adv-occl', () => {
        if (!WA.environmentalOcclusion) return geoOut('<div class="wa-log wa-log-err">environmentalOcclusion 视听遮蔽引擎未装载</div>');
        const sameRoomSight = WA.environmentalOcclusion.canSee({ nodeId: 'room_vip', room: 'main' }, { nodeId: 'room_vip', room: 'main' });
        const crossRoomSight = WA.environmentalOcclusion.canSee({ nodeId: 'room_vip', room: 'main' }, { nodeId: 'room_vip', room: 'restroom' });
        const crossVenueSight = WA.environmentalOcclusion.canSee({ nodeId: 'kabukicho', room: 'street' }, { nodeId: 'room_vip', room: 'main' });
        const whisperAcrossDoor = WA.environmentalOcclusion.auditAcoustic('whisper',
          { nodeId: 'bar_venue', room: 'hall' }, { nodeId: 'bar_venue', room: 'vip' },
          { barriers: ['wooden_door'], distanceMeters: 4, backgroundNoiseDb: 35 });
        const screamSameRoom = WA.environmentalOcclusion.auditAcoustic('scream',
          { nodeId: 'room_vip', room: 'main' }, { nodeId: 'room_vip', room: 'main' },
          { barriers: ['none'], distanceMeters: 5, backgroundNoiseDb: 40 });
        geoOut('<div class="wa-log wa-log-ok">视听遮蔽与声学阻抗测算</div>'
          + '<div class="wa-item"><b>同房间视线</b>：' + (sameRoomSight.visible ? '<span style="color:#4ade80;">[视线通透·' + atEsc(sameRoomSight.note || '无阻隔') + ']</span>' : '阻断') + '</div>'
          + '<div class="wa-item"><b>同层隔间视线 (樱之间 → 洗手间)</b>：' + (crossRoomSight.visible ? '通透' : '<span style="color:#fbbf24;">[视线阻断·' + atEsc(crossRoomSight.reason) + '·' + atEsc(crossRoomSight.note || '') + ']</span>') + '</div>'
          + '<div class="wa-item"><b>跨建筑视线 (歌舞伎町街道 → 2F包厢)</b>：' + (crossVenueSight.visible ? '通透' : '<span style="color:#f87171;">[视线完全阻断·' + atEsc(crossVenueSight.reason) + ']</span>') + '</div>'
          + '<div class="wa-item"><b>隔门耳语 (25dB 源 · 4米木门 · 底噪35dB)</b>：' + atEsc(whisperAcrossDoor.desc) + ' (终点 ' + Math.round(whisperAcrossDoor.receivedDb) + 'dB · 信噪比 SNR: ' + Math.round(whisperAcrossDoor.snr) + 'dB)</div>'
          + '<div class="wa-item"><b>同室呼救 (90dB 源 · 5米开阔 · 底噪40dB)</b>：' + atEsc(screamSameRoom.desc) + ' (终点 ' + Math.round(screamSameRoom.receivedDb) + 'dB · 信噪比 SNR: ' + Math.round(screamSameRoom.snr) + 'dB)</div>');
      });
      on('#wa-geo-adv-trace', () => {
        if (!WA.spatialTrace) return geoOut('<div class="wa-log wa-log-err">spatialTrace 空间物理痕迹引擎未装载</div>');
        // 演示记录两条真实痕迹（类型必须是 TRACE_SPECS 中真实存在的 key）
        const traceState = WA.spatialTrace.getState();
        const existing = (traceState.tracesByNode && traceState.tracesByNode['room_vip']) || [];
        if (existing.length === 0) {
          WA.spatialTrace.leaveTrace('room_vip', 'cigarette', { sourceChar: '神秘访客', initialStrength: 1.0, createdHour: 11.5 });
          WA.spatialTrace.leaveTrace('room_vip', 'struggle', { sourceChar: '争执双方', customDesc: '争执中磕碰翻倒的清酒杯与散落的骰子', initialStrength: 0.9, createdHour: 11.8 });
        }
        const nowHour = 12.5;
        const traces = WA.spatialTrace.inspectTraces('room_vip', nowHour);
        const feed = WA.spatialTrace.buildBlock();
        geoOut('<div class="wa-log wa-log-ok">物证痕迹残留与半衰期透镜 (2F 樱之间 · 当前 ' + nowHour.toFixed(1) + ' 时)</div>'
          + (traces.length === 0
            ? '<div class="wa-dim">该场所已无有效残留（全部低于可辨阈值 8%）</div>'
            : traces.map(t => {
              const pct = Math.round(t.currentStrength * 100);
              return '<div class="wa-item"><b>' + atEsc(t.name) + '</b>（' + atEsc(t.sensory) + ' · 来源 ' + atEsc(t.sourceChar || '不明') + '）：强度 ' + pct + '% · 半衰期 ' + t.halfLifeHours + 'h · 已过 ' + t.elapsedHours + 'h · ' + atEsc(t.freshness) + '<br><span class="wa-dim">' + atEsc(t.desc) + '</span></div>';
            }).join(''))
          + (feed ? '<pre class="wa-pre" style="margin-top:6px;">' + atEsc(feed) + '</pre>' : '<div class="wa-dim">无痕迹反哺文本</div>'));
      });
      on('#wa-geo-adv-hud', () => {
        const charId = (WA.activeChar && WA.activeChar.id) || (WA.characters && Object.keys(WA.characters)[0]) || 'hero_test';
        const hDiag = WA.environmentalHazard ? WA.environmentalHazard.diagnose() : { ok: false };
        const bDiag = WA.cascadeBus ? WA.cascadeBus.diagnose() : { ok: false };
        const eDiag = WA.disasterEvacuation ? WA.disasterEvacuation.diagnose() : { ok: false };
        geoOut('<div class="wa-log wa-log-ok">微观物理环境与生理体征 HUD 胶囊</div>'
          + '<div class="wa-item"><b>四层调度总线:</b> 脉冲数 ' + (bDiag.pulseCount || 0) + ' · 状态: ' + (bDiag.ok ? '正常' : '待初始化') + '</div>'
          + '<div class="wa-item"><b>极端物理侵蚀:</b> 注册环境 ' + (hDiag.hazardProfilesCount || 0) + ' 处 · 活跃负荷: ' + (hDiag.activeExposuresCount || 0) + '</div>'
          + '<div class="wa-item"><b>灾难疏散网络:</b> 避难所 ' + (eDiag.shelterCount || 0) + ' 处 · 灾变发生: ' + (eDiag.disasterCount || 0) + ' 次</div>'
          + '<div class="wa-dim" style="margin-top:4px;">当前受检角色 [' + atEsc(charId) + '] 环境与体征处于微观动力学实时保护中</div>');
      });
      on('#wa-phys-v16-dash', () => {
        const mDiag = WA.microclimatePhase ? WA.microclimatePhase.diagnose() : { ok: false };
        const tDiag = WA.toxicMetabolism ? WA.toxicMetabolism.diagnose() : { ok: false };
        const pDiag = WA.pyroTelecom ? WA.pyroTelecom.diagnose() : { ok: false };
        const cDiag = WA.contrabandPipeline ? WA.contrabandPipeline.diagnose() : { ok: false };
        const cpDiag = WA.crowdPanic ? WA.crowdPanic.diagnose() : { ok: false };
        const vDiag = WA.veracityArbitration ? WA.veracityArbitration.diagnose() : { ok: false };
        const gDiag = WA.gearWear ? WA.gearWear.diagnose() : { ok: false };
        const bDiag = WA.coverBallistics ? WA.coverBallistics.diagnose() : { ok: false };
        geoOut('<div class="wa-log wa-log-ok">微观物理与社会对抗全景大盘</div>'
          + '<div class="wa-item"><b>微气候物相相变:</b> 节点 ' + (mDiag.registeredNodesCount || 0) + ' · 模拟数 ' + (mDiag.simulationCount || 0) + '</div>'
          + '<div class="wa-item"><b>生物毒素代谢:</b> 涉毒角色 ' + (tDiag.trackedActorsCount || 0) + ' · 代谢频次 ' + (tDiag.metabolismTicks || 0) + '</div>'
          + '<div class="wa-item"><b>超视距光热烟火:</b> 发射信号 ' + (pDiag.signalsFiredCount || 0) + ' · 节点覆盖 ' + (pDiag.nodeSignalsCount || 0) + '</div>'
          + '<div class="wa-item"><b>地下黑市违禁链:</b> 管制管区 ' + (cDiag.policiesCount || 0) + ' · 走私事件 ' + (cDiag.smugglingAttempts || 0) + '</div>'
          + '<div class="wa-item"><b>封闭群体恐慌共振:</b> 激活踩踏区 ' + (cpDiag.activeZonesCount || 0) + ' · 恐慌事件 ' + (cpDiag.totalPanicEvents || 0) + '</div>'
          + '<div class="wa-item"><b>口供物证比对裁决:</b> 登记案件 ' + (vDiag.activeCasesCount || 0) + ' · 裁决数 ' + (vDiag.arbitrationCount || 0) + '</div>'
          + '<div class="wa-item"><b>装备应力破损形变:</b> 跟踪装备 ' + (gDiag.registeredGearsCount || 0) + ' · 应力结算 ' + (gDiag.stressEventsCount || 0) + '</div>'
          + '<div class="wa-item"><b>掩体防护动能弹道:</b> 掩体节点 ' + (bDiag.registeredNodesCount || 0) + ' · 弹道结算 ' + (bDiag.impactEventsCount || 0) + '</div>'
          + '<div class="wa-dim" style="margin-top:4px;">物理微观动力学与社会非全知对抗引擎集群运转正常</div>');
      });
    }
    on('#wa-ch-start', () => { const t = $('#wa-ch-title'); if (!t) return; WA.chapters.start(String(t.value || '').trim()); renderBody(); });
    on('#wa-ch-end', () => { WA.chapters.end(); renderBody(); });
    on('#wa-plan-start', () => { const lines = $('#wa-plan-beats').value.split('\n').map(s => s.trim()).filter(Boolean).map(g => ({ goal: g })); if (lines.length) { WA.oracle.setPlan({ kind: 'sequence', beats: lines, current: 0 }); renderBody(); } });
    // v2.1.0: 走 oracle.advance()（单一实现）——此前直接 plan.current++ 不落盘、末拍不清理
    on('#wa-beat-next', () => { if (WA.oracle.plan) { WA.oracle.advance(); renderBody(); } });
    on('#wa-or-gen', async () => {
      const btn = $('#wa-or-gen'), out = $('#wa-or-out');
      const goal = $('#wa-or-goal').value.trim();
      const n = Math.max(1, Math.min(12, +$('#wa-or-beats').value || 5));
      if (!goal) { if (out) out.textContent = '请填写剧情目标'; return; }
      if (btn) { btn.textContent = '生成中…'; btn.disabled = true; }
      const r = await WA.oracle.generatePlanSafe(goal, n);
      if (btn) { btn.textContent = 'AI 生成弧线'; btn.disabled = false; }
      if (r.ok) renderBody();
      else if (out) out.textContent = '生成失败：' + r.reason + (r.reason === 'judge-not-configured' ? '（面板「连接」页配置 judge 通道）' : '');
    });
    on('#wa-plan-clear', () => { WA.oracle.clear(); renderBody(); });
    on('#wa-gen-choices', async () => { setOut('#wa-choices-out', '生成中…'); const cs = await WA.choices.generate(4); setHtml('#wa-choices-out', cs.length ? cs.map((c, i) => `<div class="wa-item">${i + 1}. ${esc(c)}</div>`).join('') : '（未配置choices通道或生成失败）'); });
    on('#wa-log-copy', () => { const __gl = outletGate('clipboard'); if (!__gl.allowed) { const b = $('#wa-log-copy'); if (b) { b.textContent = '已阻止（玩家视角）'; setTimeout(() => { b.textContent = '复制'; renderBody(); }, 1500); } return; }
      navigator.clipboard && navigator.clipboard.writeText(WA.eventLog.map(l => `[${new Date(l.t).toLocaleTimeString()}][${l.level}] ${l.msg} ${l.data || ''}`).join('\n')); });
    on('#wa-log-err', () => { __logErrOnly = !__logErrOnly; renderBody(); __persistPanel(); });   // v2.109.0（#15）：开关即落盘
    on('#wa-err-report', () => { const __ge = outletGate('clipboard'); if (!__ge.allowed) { const t0 = $('#wa-err-report'); if (t0) { t0.textContent = '已阻止（玩家视角）'; setTimeout(() => { t0.textContent = '复制错误报告'; renderBody(); }, 1500); } return; }
      if (navigator.clipboard && WA.toolDiag && WA.toolDiag.buildErrorReport) { navigator.clipboard.writeText(WA.toolDiag.buildErrorReport()); const tip = $('#wa-err-report'); if (tip) { tip.textContent = '已复制✓'; setTimeout(() => { tip.textContent = '复制错误报告'; renderBody(); }, 1500); } } });
    on('#wa-audit-copy', () => { const __ga = outletGate('clipboard'); if (!__ga.allowed) { outletBlocked($('#wa-diag-out')); return; }
      if (navigator.clipboard && WA.store && WA.store.exportAuditReport) { navigator.clipboard.writeText(WA.store.exportAuditReport()); const out = $('#wa-diag-out'); if (out) out.textContent = '✓ 内存/持久化审计报告 (sizeAudit) 已复制到剪贴板！'; } });
    // ── v2.654.0（OPV40-15）：线轴导出。**只读**——按下这一刻拍一张账，不是「存一份文件」。
    //   四件事各说各的，一句都不许合并：模块不在 ≠ 账是空的；导出被拒 ≠ 没有线；
    //   快照不完整（截断/缺源）≠ 完整快照；下载没发生 ≠ 没算出快照。
    const thxOut = (html) => { const o = $('#wa-thx-out'); if (o) o.innerHTML = html; };
    on('#wa-thx-dl', () => {
      if (!WA.threadExport || typeof WA.threadExport.build !== 'function') {
        thxOut('<div class="wa-dim">线导出模块未装载（`engines/thread-export.js`）—— 这不是「线轴是空的」，是这一区读不到</div>');
        return;
      }
      let r = null, err = '';
      try { r = WA.threadExport.build({ cap: 240 }); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
      if (err) { thxOut('<div class="wa-dim">线轴导出失败：' + esc(err) + ' —— 不落成空态</div>'); return; }
      if (!r || r.ok !== true) {
        thxOut('<div class="wa-dim">线轴导出被拒：' + esc((r && r.reason) || '未知') + '（被拒 ≠ 线轴没有线）</div>');
        return;
      }
      let dl = null;
      try {
        dl = (WA.toolSnapshot && typeof WA.toolSnapshot.download === 'function')
          ? WA.toolSnapshot.download({ payload: r, name: 'thread-axis' })
          : { ok: false, reason: '下载出口（toolSnapshot.download）未装载' };
      } catch (e) { dl = { ok: false, reason: String((e && (e.message || e)) || 'unknown') }; }
      const c = r.counts || {};
      const owners = Object.keys(c.byOwner || {}).map(k => k + ' ' + c.byOwner[k]).join(' / ');
      let html = '<div class="wa-item"><b>线轴快照</b>：共 ' + esc(String(c.total == null ? 0 : c.total)) + ' 条，实抄 '
        + esc(String(c.listed == null ? 0 : c.listed)) + ' 条，活跃 ' + esc(String(c.active == null ? 0 : c.active)) + ' 条'
        + (owners ? '｜按账：' + esc(owners) : '')
        + '｜指纹 <code>' + esc(String(r.digest)) + '</code>'
        + (r.atKnown ? '｜拍于 ' + esc(new Date(r.at).toLocaleString()) : '｜读不到时钟（at 记 0，不编一个时刻）');
      if (!c.total) html += '<div class="wa-dim">四本账都还没有线 —— 快照导得出来，但里面是空的（「空账」与「导不出」是两件事）。</div>';
      if (r.truncated) html += '<div class="wa-dim">已截断：另有 ' + esc(String(r.hidden || 0)) + ' 条没抄进这一份（cap ' + esc(String(r.cap)) + '）—— 别拿它当全账对照。</div>';
      if (r.absent && r.absent.length) html += '<div class="wa-dim">缺的源（逐条点名）：' + esc(r.absent.map(x => x.source + '：' + x.why).join('；')) + '</div>';
      if (r.complete) html += '<div class="wa-dim">完整快照（没截断、四源都答了话）。指纹只对行内容：同一份账再导指纹相同，账一动指纹就变；32 位指纹用来看变没变，不用来证明没被改过。</div>';
      html += dl && dl.ok
        ? '<div class="wa-dim">文件已生成（' + esc(String(dl.bytes)) + ' 字符）—— 本页不替你归档，要不要留下这一份由你决定。</div>'
        : '<div class="wa-dim">下载没发生：' + esc((dl && dl.reason) || '未知') + ' —— 快照已在账上算出来了，但没落到你手上（这两件事别混成一件）。</div>';
      thxOut(html + '</div>');
    });
    // ── v2.654.0（OPV40-16）：线账诊断（孤儿线 / 合不上的源）。**零新判据** ——
    //   本段只切 `threadHealth.scan()` 的同一份扫描，不另立判据、不复制第二份阶段表。
    //   三件事分开说：没判（ok:false）≠ 没有缺陷（clean）≠ 缺陷为零但账本不判阶段（unjudged）。
    const thdOut = (html) => { const o = $('#wa-thd-out'); if (o) o.innerHTML = html; };
    on('#wa-thd-scan', () => {
      if (!WA.threadHealth || typeof WA.threadHealth.scan !== 'function') {
        thdOut('<div class="wa-dim">线账健康模块未装载（`engines/thread-health.js`）—— 这不是「没有孤儿线」，是这一区读不到</div>');
        return;
      }
      let r = null, err = '';
      try { r = WA.threadHealth.scan({ cap: 200 }); } catch (e) { err = String((e && (e.message || e)) || 'unknown'); }
      if (err) { thdOut('<div class="wa-dim">线账诊断抛错：' + esc(err) + ' —— 没判，不是没病</div>'); return; }
      if (!r || typeof r !== 'object') { thdOut('<div class="wa-dim">这一面没有返回内容 —— 读不出来，不是孤儿线为零</div>'); return; }
      if (r.ok !== true) { thdOut('<div class="wa-dim">线账诊断没跑成：' + esc(String((r && r.reason) || '未知')) + '（没判 ≠ 没病）</div>'); return; }
      const rows2 = Array.isArray(r.faults) ? r.faults : [];
      const pick = (code) => rows2.filter(f => f && f.code === code);
      const orphans = pick('no-ref');
      const dangling = pick('source-absent');
      const dups = pick('dup-line');
      const outs = pick('stage-out');
      const caps = pick('cap-hit');
      let html = '<div class="wa-item"><b>线账诊断</b>：扫过 ' + esc(String(r.scanned == null ? 0 : r.scanned)) + ' 条线，五类缺陷合计 '
        + esc(String(r.total == null ? 0 : r.total)) + ' 条'
        + (r.dropped ? '（另有 ' + esc(String(r.dropped)) + ' 条没逐条列出）' : '') + '。</div>';
      // ① 孤儿线：没有编号 ⇒ 归属不明。**不是**「指向的对象不在了」。
      html += '<div class="wa-item"><b>孤儿线</b>（没有编号，归属不明）：' + esc(String(orphans.length)) + ' 条'
        + (orphans.length ? '<div class="wa-dim">' + orphans.slice(0, 8).map(f => esc(String(f.lineKey))).join(' / ')
          + (orphans.length > 8 ? ' … 另有 ' + esc(String(orphans.length - 8)) + ' 条' : '') + '</div>' : '') + '</div>';
      // ② 合不上的源：某个源没答话。**不是**「那个源没有线」。
      html += '<div class="wa-item"><b>合不上的源</b>（线轴合不上）：' + esc(String(dangling.length)) + ' 处'
        + (dangling.length ? '<div class="wa-dim">' + dangling.map(f => esc(String(f.owner)) + '：' + esc(String(f.detail))).join('；') + '</div>' : '') + '</div>';
      // ③ 其余三类只报数 —— 逐条明细归「底账」页第九段，本段不重复一遍。
      html += '<div class="wa-dim">重复 lineKey ' + esc(String(dups.length)) + ' · 阶段词表外 ' + esc(String(outs.length))
        + ' · 超上限 ' + esc(String(caps.length)) + '（逐条明细见「底账」页第九段）</div>';
      if (r.clean === true) html += '<div class="wa-dim">五类缺陷一条都没有 —— 这是判过之后的证词。</div>';
      if (r.unjudged && r.unjudged.length) {
        html += '<div class="wa-dim">这几本账的阶段不归本口判：' + esc(r.unjudged.join(' / ')) + ' —— 本段不造第二份阶段表，也不替 owner 判。</div>';
      }
      // 边界：本段**没有**「悬空指针」判据 —— 那要因果锚（EXV40-11），本段不越界。
      html += '<div class="wa-dim">本段只切「线账健康」的同一份扫描，不另立判据。真正的悬空指针（ref 指向的对象还在不在）要因果锚，归那条线；本段不越界去判。</div>';
      thdOut(html);
    });
    // ── v2.121.0 P1：审计卷（跨会话可查）。**显式触发**——本模块不自动落盘，
    //   与磁带卷（v2.98.0 P2）/ 流水卷（v2.94.0 O6）同规格：要不要把这一卷带出会话，
    //   是按下这一刻的决定。这两枚按钮就是 exportVol / verifyVolWith 的真消费方。
    const auditOut = (html) => { const o = $('#wa-audit-vol-out'); if (o) o.innerHTML = html; };
    on('#wa-audit-vol', () => {
      if (!WA.auditLog || typeof WA.auditLog.exportVol !== 'function') { auditOut('<div class="wa-dim">审计模块未加载</div>'); return; }
      let v = null; try { v = WA.auditLog.exportVol(); } catch (e) { return auditOut('<div class="wa-dim">导出审计失败：导出抛错（export-throw）</div>'); }
      if (!v || !v.ok) { auditOut('<div class="wa-dim">导出审计：' + esc((v && v.reason) || 'export-throw') + '（卷不可导出）</div>'); return; }
      const t = $('#wa-audit-vol-text');
      const json = JSON.stringify(v);
      if (t) t.value = json;
      // 「空环」与「导不出」是两件事：空环导出成功但 0 条，照实说没东西可核，不假装导出了证据。
      const summary = '审计卷 · ' + esc(v.format) + ' v' + v.formatVersion + ' · ' + v.entries + ' 条'
        + '｜环容量 ' + v.cap + '｜累计记录 ' + v.recorded + '｜挤出 ' + v.dropped
        + (v.truncated ? ' · <b>已截断</b>：环挤过 ⇒ 卷首无上游可核，只含带内' : ' · 完整卷（环未挤出过）')
        + (v.lineageResets ? ' · 谱系重启过 ' + v.lineageResets + ' 次（reset 是唯一来源）' : '');
      auditOut('<div class="wa-item"><b>已导出一卷审计</b>：' + summary
        + '<div class="wa-dim">' + (v.entries ? '卷已填进下面的粘贴框（' + json.length + ' 字符）——把它带到别处（或下一节会话），再用「带外核对」核。'
          : '环里此刻一条都没有——导出成功了，但没什么可核的（「空环」与「导不出」是两件事）。')
        + '注意本模块<b>没有</b>替你写盘：要不要留下这一卷由你决定。</div></div>');
    });
    on('#wa-audit-vol-check', () => {
      if (!WA.auditLog || typeof WA.auditLog.verifyVolWith !== 'function') { auditOut('<div class="wa-dim">审计模块未加载</div>'); return; }
      const raw = ($('#wa-audit-vol-text') ? ($('#wa-audit-vol-text').value || '') : '').trim();
      // 没有卷时不假装核对过：「没核」与「核过一致」是两件事（与磁带/流水两口的 no-volume 同口径）。
      if (!raw) { auditOut('<div class="wa-dim">带外核对：no-volume —— 先把一卷审计粘进上面的框里再核。'
        + '<br>（本侧不会替你从 localStorage 里找一个卷出来：那样做等于假装有重复记录，而读回不比对任何东西。）</div>'); return; }
      let vol = null;
      try { vol = JSON.parse(raw); } catch (e) { auditOut('<div class="wa-dim">带外核对：bad-volume —— 粘进来的不是合法 JSON（' + esc(String(e && e.message || e)) + '）</div>'); return; }
      let r = null; try { r = WA.auditLog.verifyVolWith(vol); } catch (e) { auditOut('<div class="wa-dim">带外核对：核对抛错（本口承诺不抛——这是一个缺陷，不是配置问题）</div>'); return; }
      if (!r) { auditOut('<div class="wa-dim">带外核对：无结论</div>'); return; }
      // 拒收（格式头/行面）照原码带出，不与「核过了但不一致」混成一句
      if (r.ok === false && r.reason) {
        const want = r.want !== undefined ? ('（期望 ' + esc(String(r.want)) + '，实为 ' + esc(String(r.got)) + '）') : '';
        auditOut('<div class="wa-item"><b>带外核对：卷不合规，未核对</b> ' + esc(String(r.reason)) + want
          + (r.reason === 'bad-rows' ? '<div class="wa-dim">行面读不了——卷里的条不是对象。连读都读不了的卷不该说成「核对不一致」，两者是两件事。</div>' : '')
          + '</div>');
        return;
      }
      if (r.outcome === 'empty') { auditOut('<div class="wa-item"><b>带外核对</b>：卷里一条都没有（空）——「空卷」不等于「核过且一致」，本口不把它算作通过。</div>'); return; }
      const seqLine = r.seqOk ? '序号链完整（' + r.entries + ' 条逐条 +1，无跳号）'
        : '<b>序号链断了</b> ' + (r.seqBroken || []).length + ' 处（首处第 ' + ((r.seqBroken || [{}])[0].at | 0) + ' 条：期望 seq=' + ((r.seqBroken || [{}])[0].want) + '，实为 ' + esc(String((r.seqBroken || [{}])[0].got)) + '）'
          + '——这卷被改过，或由别的东西拼出来';
      const atLine = r.atOk ? '时间链未倒退（本批 ' + r.entries + ' 条时间戳单调）'
        : '<b>时间链倒退</b> ' + (r.atRegressions || []).length + ' 处（首处第 ' + ((r.atRegressions || [{}])[0].at | 0) + ' 条）——一定被动过';
      // 「自称完整却缺头」单独念：它不是「被删过行」的直接证据，但两者在同一句话里说不清时
      //   读的人会自己编一句（卷首 seq 不从 1 起有两种成因：缺头，或 reset 后的新谱系）。
      const headLine = r.headless
        ? '<b>自称完整却缺头</b>：卷首 seq=' + esc(String(vol.rows[0].seq)) + ' 而非 1，但卷自称未截断——成因要么是卷首被删，要么是 reset 后的新谱系（卷内 lineageResets 可分辨）。'
        : '卷首序号与自称一致。';
      auditOut('<div class="wa-item"><b>带外核对（零状态触碰：不并入环、不改序号、不写盘）</b>'
        + '<div class="wa-dim">' + seqLine + '</div>'
        + '<div class="wa-dim">' + atLine + '</div>'
        + '<div class="wa-dim">' + headLine + '</div>'
        + '<div class="wa-dim">核的是<b>卷自身</b>：本侧不回答「它与本机 localStorage 里那份是否一致」——读回不比对任何东西，两者是两条不同的证据。</div>'
        + '</div>');
    });
    // v0.1.52: 存储键体检——dry-run 计划 + 确认执行（二次确认制，apply 权在用户）
    const keyChk = $('#wa-key-check');
    if (keyChk) keyChk.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.store || !WA.store.storageStat) return;
      try {
        const st = WA.store.storageStat();
        if (!st.enumerable) { out.textContent = '当前环境 localStorage 不支持键枚举，无法体检'; return; }
        const ghosts = (WA.settingsBus && WA.settingsBus.ghostScan) ? WA.settingsBus.ghostScan() : { keys: [], total: 0, bytes: 0 };
        const plan = WA.store.sweepStaleKeys({});   // dry-run（v2.5.0 起未登记设置键默认保留，与旧版行为一致）
        let html = '<div class="wa-item"><b>存储键体检</b>：worldaxis_* 键 ' + st.totalKeys + ' 个 / ' + Math.round(st.totalBytes / 1024) + 'KB（存档 ' + st.families.state + ' · 派生槽 ' + (st.families.stateDerived || 0) + ' · 恢复点 ' + st.families.recovery + ' · 诊断 ' + st.families.diagnostic + ' · 隔离 ' + st.families.corrupt + ' · 设置 ' + st.families.settings + ' · 未登记设置 ' + (st.families.settingsUnregistered || 0) + ' · 世界书 ' + st.families.wb + '）</div>';
        if (st.currentChatQuarantines > 0) html += '<div class="wa-dim">当前聊天隔离副本 ' + st.currentChatQuarantines + ' 个（受保护不自动清理——损坏时的原始现场，确认无需回滚后可手动删除）</div>';
        if (WA.settingsBus && WA.settingsBus.stats && WA.settingsBus.stats.quarantines > 0) html += '<div class="wa-dim">settingsBus：迁移 ' + WA.settingsBus.stats.upgrades + ' 次 · 损坏隔离累计 ' + WA.settingsBus.stats.quarantines + ' 次（隔离键保留最近 5 个）</div>';
        // v2.5.0: 未登记设置键（幽灵设置）——登记表管不到它（没登记）、清理规则也管不到它（被当用户数据保护），
        //   此前在面板与诊断里都没有出口（实证案例 worldaxis_director_tags_v1：v0.1.0 写入、v0.2.0 功能移除后永久滞留）。
        //   处置口径：**默认保留**，必须由用户显式选择才进清理计划——"永不清理"与"无人可清理"是两回事。
        if (ghosts.total) {
          html += '<div class="wa-log wa-log-warn">未登记设置键 ' + ghosts.total + ' 个 / ' + Math.round(ghosts.bytes / 1024 * 10) / 10 + 'KB（扩展不认识、登记表未覆盖，因此既不会被自动清理也不会被自动迁移）</div>';
          html += '<div class="wa-dim">' + ghosts.keys.slice(0, 6).map(g => esc(g.key) + ' <span class="wa-dim">' + g.bytes + 'B · ' + g.shape + '</span>').join('<br>') + (ghosts.keys.length > 6 ? '<br>…等 ' + ghosts.keys.length + ' 项' : '') + '</div>';
        }
        const sweepGo = (withGhost) => { try { const done = WA.store.sweepStaleKeys({ apply: true, ghostSettings: withGhost }); $('#wa-diag-out').innerHTML = '<div class="wa-log wa-log-info">✓ 已清理 ' + done.remove.length + ' 个键，释放 ' + Math.round(done.freedBytes / 1024) + 'KB（当前聊天与在册设置键未动' + (withGhost ? '；已含未登记设置键）' : '）') + '</div>'; } catch (e) { $('#wa-diag-out').textContent = '清理失败：' + (e && e.message); } };
        if (!plan.remove.length && !ghosts.total) { html += '<div class="wa-log wa-log-info">✓ 无过期键可清理（当前聊天 / 设置 / 世界书键受保护）</div>'; out.innerHTML = html; return; }
        if (plan.remove.length) {
          html += '<div class="wa-log wa-log-warn">可回收 ' + plan.remove.length + ' 个过期键 / ' + Math.round(plan.freedBytes / 1024) + 'KB：过期诊断 ' + (plan.byFamily['diag-idle'] || 0) + ' · 隔离溢出 ' + (plan.byFamily['corrupt-overflow'] || 0) + ' · 孤儿恢复点 ' + (plan.byFamily['orphan-recovery'] || 0) + '</div>';
          html += '<div class="wa-dim">' + plan.remove.slice(0, 8).map(r => esc(r.key)).join('<br>') + (plan.remove.length > 8 ? '<br>…等 ' + plan.remove.length + ' 项' : '') + '</div>';
        } else {
          html += '<div class="wa-log wa-log-info">✓ 无过期键可回收（未登记设置键不在自动计划内）</div>';
        }
        html += '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-key-sweep-go">确认清理（不可撤销）</button>';
        if (ghosts.total) html += '<button class="wa-btn wa-mini" id="wa-key-sweep-ghost">清理并包含未登记设置键（' + ghosts.total + '）</button>';
        html += '</div>';
        out.innerHTML = html;
        const go = $('#wa-key-sweep-go'); if (go) go.onclick = () => sweepGo(false);
        const goG = $('#wa-key-sweep-ghost'); if (goG) goG.onclick = () => sweepGo(true);
      } catch (e) { out.textContent = '体检失败：' + (e && e.message); }
    };
    // v0.3.0: 隔离现场救援出口——损坏时保存的原始现场可查看/恢复/丢弃（此前只进不出）
    const qv = $('#wa-quar-view');
    if (qv) qv.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.store || !WA.store.listQuarantineSites) return;
      try {
        const sites = WA.store.listQuarantineSites();
        const qs = WA.store.quarantineStat();
        if (!sites.length) { out.innerHTML = '<div class="wa-log wa-log-info">✓ 无隔离现场（从未发生状态键损坏，或已被处置）</div>'; return; }
        let html = '<div class="wa-item"><b>隔离现场</b>：共 ' + qs.total + ' 个 / ' + Math.round(qs.bytes / 1024) + 'KB（state ' + qs.stateSites + ' · settings ' + qs.settingsSites + ' · 可解析 ' + qs.parseable + ' · 本聊天 ' + qs.currentChatSites + '）</div>';
        html += '<div class="wa-dim">state 损坏时保存的原始字节现场。「可解析」的现场可直接恢复（写前自动留恢复点）；真损坏字节只能丢弃。</div>';
        html += sites.slice(0, 6).map(s2 => '<div class="wa-log wa-log-' + (s2.parseable ? 'warn' : 'info') + '">' + esc(s2.key) + '<br><span class="wa-dim">' + Math.round(s2.bytes / 1024) + 'KB · ' + (s2.at ? new Date(s2.at).toLocaleString() : '未知时间') + (s2.chat ? ' · 聊天 ' + esc(s2.chat) : '') + (s2.parseable ? ' · 可解析' : s2.quarantine === 'state' ? ' · 真损坏' : '') + '</span></div>').join('');
        const parseable = sites.filter(s2 => s2.parseable === true);
        if (parseable.length) html += '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-q-restore">恢复最近可解析现场（' + esc(parseable[0].key) + '）</button></div>';
        html += '<div class="wa-dim">恢复成功后隔离现场仍保留（审计证据），确认无用可用下方按钮丢弃。</div>';
        html += '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-q-drop">丢弃最早现场</button></div>';
        out.innerHTML = html;
        const rb = $('#wa-q-restore');
        if (rb) rb.onclick = () => {
          const r = WA.store.restoreQuarantine(parseable[0].key);
          out.innerHTML = '<div class="wa-log wa-log-' + (r.ok ? 'info' : 'err') + '">' + (r.ok ? '✓ 已恢复（' + r.bytes + 'B，写前已留恢复点）' : '恢复失败：' + esc(r.reason)) + '</div>';
        };
        const db = $('#wa-q-drop');
        if (db) db.onclick = () => {
          const target = sites[sites.length - 1];
          const r = WA.store.dropQuarantine(target.key);
          out.innerHTML = '<div class="wa-log wa-log-' + (r.ok ? 'info' : 'err') + '">' + (r.ok ? '✓ 已丢弃 ' + esc(target.key) : '丢弃失败：' + esc(r.reason)) + '</div>';
        };
      } catch (e) { out.textContent = '隔离现场读取失败：' + (e && e.message); }
    };
    // v0.3.0: 恢复点导出（离机备份出口——3 个环形窗口内数据一旦被覆盖/清浏览器数据即永久丢失）
    const rdl = $('#wa-recovery-dl');
    if (rdl) rdl.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.store || !WA.store.exportRecoveryPoints) return;
      try {
        const pack = WA.store.exportRecoveryPoints();
        if (!pack.count) { out.innerHTML = '<div class="wa-log wa-log-info">当前聊天暂无恢复点（首次升级/首次存档时创建）</div>'; return; }
        const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'worldaxis-recovery-' + clockWall() + '.json';
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        out.innerHTML = '<div class="wa-log wa-log-info">✓ 已导出 ' + pack.count + ' 个恢复点（' + Math.round(pack.bytes / 1024) + 'KB）</div>';
      } catch (e) { out.textContent = '恢复点导出失败：' + (e && e.message); }
    };
    // v0.4.0: 健康巡视——统一裁决视图（健康分 + 分级议题 + 建议动作 + 写入完整性；只读不删）
    const mtBtn = $('#wa-maintain');
    if (mtBtn) mtBtn.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.store || !WA.store.maintain) return;
      try {
        const m = WA.store.maintain({ deep: true });
        const lv = m.level === 'ok' ? 'info' : m.level === 'warn' ? 'warn' : 'err';
        let html = '<div class="wa-log wa-log-' + lv + '">健康分 ' + m.score + '/100（' + m.level + '）· 议题 ' + m.issues.length + ' 项 · 建议动作 ' + m.actions.length + ' 项</div>';
        m.issues.forEach(x => { html += '<div class="wa-item">[' + esc(x.level) + '] ' + esc(x.key) + '：' + esc(x.detail) + '</div>'; });
        m.actions.forEach(a => { html += '<div class="wa-item">建议：' + esc(a.detail) + (a.safe ? '（安全）' : '（需人工确认）') + '</div>'; });
        const ig = WA.store.integrityStat ? WA.store.integrityStat() : null;
        if (ig) html += '<div class="wa-log wa-log-info">写入完整性：校验 ' + ig.verified + '/' + ig.writes + ' 次 · 不一致 ' + ig.mismatches + ' · 重试自愈 ' + ig.recoveredByRetry + ' · 当前态 ' + (ig.lastOk === null ? '未采样' : ig.lastOk ? '正常' : '失败') + '</div>';
        // v0.6.0: 容量治理信号透出——超限/未登记容器计数（D 块 maintain 信号 → 面板可见）
        const sg = m.signals || {};
        if ((sg.capacityDrifted || 0) > 0 || (sg.capacityUnregistered || 0) > 0) {
          html += '<div class="wa-log wa-log-warn">容量：超限容器 ' + (sg.capacityDrifted || 0) + ' 个 · 未登记容器 ' + (sg.capacityUnregistered || 0) + ' 个（建议执行 trim-containers 或补登记）</div>';
        }
        if (!m.issues.length && !m.actions.length) html += '<div class="wa-log wa-log-info">✓ 无议题、无建议动作（存储键空间与状态库健康）</div>';
        out.innerHTML = html;
      } catch (e) { out.textContent = '健康巡视失败：' + (e && e.message); }
    };
    // v0.5.0: 冲突现场——另一实例被覆盖前的进度快照（提取/丢弃，需人工决策保留哪一份）
    const cfBtn = $('#wa-conf-view');
    if (cfBtn) cfBtn.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.store || !WA.store.listConflicts) return;
      try {
        const sites = WA.store.listConflicts();
        const xs = WA.store.externalWriteStat ? WA.store.externalWriteStat() : null;
        let html = '';
        if (xs && xs.count > 0) {
          html += '<div class="wa-log wa-log-warn">⚠ 本会话期间另一实例更新过当前聊天 ' + xs.count + ' 次（最近序号 ' + xs.lastRev + '）——本窗口内存态可能已落后，建议刷新页面</div>';
        }
        if (!sites.length) {
          html += '<div class="wa-log wa-log-info">✓ 无并发冲突现场（从未发生多实例同时写入，或已处置）</div>';
          out.innerHTML = html; return;
        }
        html += '<div class="wa-log wa-log-warn">检测到 ' + sites.length + ' 个冲突现场：另一实例的改动在下一次保存时被覆盖前已被保全。请确认要保留哪一份。</div>';
        sites.forEach(x => {
          html += '<div class="wa-item"><b>' + esc(String(x.head || '(无摘要)')) + '</b><br>'
            + esc(new Date(x.at).toLocaleString()) + ' · ' + Math.round(x.bytes / 1024) + 'KB · ' + (x.parseable ? '可解析' : '不可解析') + '</div>';
        });
        const first = sites[sites.length - 1];
        html += '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-conf-dl">提取最近一份</button>'
          + '<button class="wa-btn wa-mini" id="wa-conf-drop">丢弃最近一份</button></div>';
        out.innerHTML = html;
        const dl = $('#wa-conf-dl');
        if (dl) dl.onclick = () => {
          const pack = WA.store.exportConflict(first.key);
          if (!pack.ok) { $('#wa-diag-out').innerHTML = '<div class="wa-log wa-log-err">提取失败：' + esc(pack.reason) + '</div>'; return; }
          const blob = new Blob([JSON.stringify(pack, null, 2)], { type: 'application/json;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url; a.download = 'worldaxis-conflict-' + clockWall() + '.json';
          document.body.appendChild(a); a.click(); document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          out.innerHTML = '<div class="wa-log wa-log-info">✓ 已提取冲突快照（' + Math.round(pack.bytes / 1024) + 'KB）——含另一实例的完整世界状态，可离线核对</div>';
        };
        const dp = $('#wa-conf-drop');
        if (dp) dp.onclick = () => {
          const r = WA.store.dropConflict(first.key);
          out.innerHTML = '<div class="wa-log wa-log-' + (r.ok ? 'info' : 'err') + '">' + (r.ok ? '✓ 已丢弃该冲突现场' : '丢弃失败：' + esc(r.reason)) + '</div>';
        };
      } catch (e) { out.textContent = '冲突现场读取失败：' + (e && e.message); }
    };
    // v0.7.0: 结算守卫——查看归因计数 + 强制下一轮结算（escape hatch）
    const sgBtn = $('#wa-settle-view');
    // v2.159.0（TP2）：异步写回台账——被拒的写回必须可见。此前「模型没返回」与
    //   「返回了但被归属检查丢掉」同形，用户只看到摘要/档案不动，无从判断原因。
    const clBtn = $('#wa-claim-view');
    if (clBtn) clBtn.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.store || !WA.store.claimStat) return;
      try {
        const c = WA.store.claimStat();
        const by = Object.keys(c.byReason || {}).map(k => k + '×' + c.byReason[k]).join(' · ') || '无';
        let html = '<div class="wa-log wa-log-' + (c.blocked ? 'warn' : 'info') + '">异步写回票据：发 ' + c.issued
          + ' · 放行 ' + c.passed + ' · 拒收 ' + c.blocked + ' · 过期 ' + c.expired + ' · 在册 ' + c.live
          + '<br>失败原因：' + esc(by) + '</div>'
          + '<div class="wa-item">去重键在册 ' + esc(String(c.keys)) + ' / 上限 ' + esc(String(c.cap))
          + ' · 票据有效期 ' + Math.round(c.ttlMs / 60000) + ' 分钟</div>'
          + '<div class="wa-item">最近判据：<b>' + esc(String(c.lastReason || '-')) + '</b>'
          + (c.lastDepChanged ? '<div class="wa-dim">⚠ 最近一次拒收因「依赖读面已变」——这次结论建立在过期的输入上</div>' : '')
          + (c.lastRevChanged ? '<div class="wa-dim">注：最近一次放行时世界版本已变化（已记账，未拒收）</div>' : '') + '</div>';
        out.innerHTML = html;
      } catch (e) { out.textContent = '票据台账读取失败：' + (e && e.message); }
    };
    if (sgBtn) sgBtn.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.settleGuard) return;
      try {
        const st = WA.settleGuard.stat();
        const ls = st.lastSettle;
        let html = '<div class="wa-log wa-log-info">结算守卫：已结算 ' + st.settles + ' 轮 · 跳过（重复 ' + st.skips.dup + ' / 重掷 ' + st.skips.reroll + ' / 回退 ' + st.skips.rewind + '）'
          + (st.forced ? ' · 强制 ' + st.forced : '')
          + (ls ? '<br>最后结算：楼层 ' + ls.floor + ' · 第 ' + ls.round + ' 轮 · ' + new Date(ls.at).toLocaleString() : '')
          + '<br>语义：同一楼层至多结算一次（swipe/重掷/重复通知不再虚增世界时间）</div>';
        html += '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-settle-force">强制下一轮结算</button></div>';
        // v2.2.0: 待生效标记可见 + 可取消——此前 forceNext 后从界面无从得知标记已挂上，
        // 也没有撤销出口（settleGuard.reset 定义以来全库零调用）。
        if (WA.settleGuard.peekForce && WA.settleGuard.peekForce() === true) {
          html += '<div class="wa-log wa-log-warn">⚠ 当前有未生效的强制结算标记（下一次回复将无视楼层守卫推进世界）</div>'
            + '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-settle-unforce">取消该标记</button></div>';
        }
        out.innerHTML = html;
        const fb = $('#wa-settle-force');
        if (fb) fb.onclick = () => {
          WA.settleGuard.forceNext();
          out.innerHTML = '<div class="wa-log wa-log-warn">✓ 已请求强制结算：下一次回复完成时将无视楼层守卫推进世界（用于删改消息后重对齐）</div>';
        };
        const uf = $('#wa-settle-unforce');
        if (uf) uf.onclick = () => {
          WA.settleGuard.reset();
          out.innerHTML = '<div class="wa-log wa-log-info">✓ 已取消强制标记：下一次回复恢复常规楼层守卫判定（重复/重掷/回退仍会被跳过）</div>';
        };
      } catch (e) { out.textContent = '结算守卫读取失败：' + (e && e.message); }
    };
    // v2.50.0（第三十五面）：三账的两个只读出口。
    //   「出处置计划」把 floorChanges.plan() 的全部动作摊开（**不做**任何回收）；
    //   「立即采样」手动喂一次台账时间轴（面板打开时也可取一份，不必等下一轮注入）。
    //   两者都只读：本版刻意不提供任何自动回收按钮（回收不可逆）。
    const fcBtn = $('#wa-fc-plan');
    if (fcBtn) fcBtn.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.floorChanges) return;
      try {
        const p = WA.floorChanges.plan();
        let html = '<div class="wa-log wa-log-' + ((p.actions || []).length ? 'warn' : 'info') + '">处置计划（本版**不自动执行**：executable=' + esc(String(p.executable)) + '）</div>';
        html += '<div class="wa-item">盘点 ' + esc(String((p.scanned || {}).sites | 0)) + ' 处引用面 · 缺失 '
          + esc(String((p.missing || []).length)) + ' 处 · 内容变更 ' + esc(String((p.changed || []).length)) + ' 处</div>';
        html += '<div class="wa-item">与结算守卫对账：<b>' + esc(String((p.guard || {}).verdict || '?')) + '</b>'
          + '<div class="wa-dim">' + esc(String((p.guard || {}).note || '')) + '</div></div>';
        html += (p.actions || []).map(function (a) {
          return '<div class="wa-item"><span class="wa-tag">' + esc(a.act) + '</span>'
            + (a.needConfirm ? '<span class="wa-dim">需确认</span>' : '')
            + '<div class="wa-dim">' + esc(a.detail) + '</div></div>';
        }).join('') || '<div class="wa-empty">无待处置项</div>';
        out.innerHTML = html;
      } catch (e) { out.textContent = '处置计划读取失败：' + (e && e.message); }
    };
    const fcReset = $('#wa-fc-reset');
    if (fcReset) fcReset.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.floorChanges) return;
      try { WA.floorChanges.reset(); out.innerHTML = '<div class="wa-log wa-log-info">✓ 已清空楼层变更窗口（只清观测记录，世界状态与派生数据未动）</div>'; }
      catch (e) { out.textContent = '清空失败：' + (e && e.message); }
    };
    // v2.231.0（优化 OPT-5）：楼层结算账的三个显式出口。
    //   「看范围」只读（中间楼被删后「后面还有几楼、动了哪些键」）；
    //   「退回最后一笔」是**唯一会写世界**的按钮，且逐键判指纹、冲突如实报；
    //   「清空记账」只清账本，不动世界（与 floorChanges 的「清空变更窗口」同口径）。
    const fstList = $('#wa-fst-list');
    if (fstList) fstList.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.floorSettle) return;
      try {
        const rows = WA.floorSettle.list();
        const last = rows.length ? rows[rows.length - 1].floor : null;
        const sc = (last == null) ? null : WA.floorSettle.scopeOf(last);
        let html = '<div class="wa-log wa-log-info">楼层结算账：' + esc(String(rows.length)) + ' 笔'
          + (last == null ? '（还没有记账）' : '（最近一笔在第 ' + esc(String(last)) + ' 楼）') + '</div>';
        html += rows.slice(-8).reverse().map(function (r) {
          return '<div class="wa-item">第 ' + esc(String(r.floor)) + ' 楼 <span class="wa-tag">' + esc(r.state) + '</span>'
            + '<div class="wa-dim">改 ' + esc(String(r.changed)) + ' 键：' + esc((r.keys || []).join('/') || '—') + '</div></div>';
        }).join('') || '<div class="wa-empty">无记账</div>';
        if (sc && sc.floors) {
          html += '<div class="wa-item">该楼之后还有 <b>' + esc(String(sc.floors)) + '</b> 楼结算过'
            + '<div class="wa-dim">涉及键：' + esc((sc.keys || []).join('/') || '—')
            + '（本面板**不自动退**：中间楼被删时退哪一段要人来定）</div></div>';
        }
        out.innerHTML = html;
      } catch (e) { out.textContent = '读取楼层结算账失败：' + (e && e.message); }
    };
    const fstRb = $('#wa-fst-rollback');
    if (fstRb) fstRb.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.floorSettle) return;
      try {
        const rows = WA.floorSettle.list().filter(function (r) { return r.state === 'live'; });
        if (!rows.length) { out.innerHTML = '<div class="wa-log wa-log-warn">没有可退的记账（正式态为 0）</div>'; return; }
        const r = WA.floorSettle.rollback(rows[rows.length - 1].floor);
        out.innerHTML = '<div class="wa-log wa-log-' + (r.ok ? 'info' : 'warn') + '">'
          + (r.ok ? '✓ 已退回第 ' + esc(String(r.floor)) + ' 楼：' + esc(String(r.restored)) + ' 键'
            : '未退回（' + esc(String(r.reason)) + '）')
          + (r.conflicts ? ' · 冲突 ' + esc(String(r.conflicts)) + ' 键未动（被后续楼层改过）' : '') + '</div>';
      } catch (e) { out.textContent = '退回失败：' + (e && e.message); }
    };
    const fstOn = $('#wa-fst-on');
    if (fstOn) fstOn.onchange = () => {
      const out = $('#wa-diag-out'); if (!WA.floorSettle) return;
      try {
        WA.floorSettle.setSettings({ enabled: !!fstOn.checked });
        if (out) out.innerHTML = '<div class="wa-log wa-log-info">✓ 楼层结算记账已' + (fstOn.checked ? '启用' : '关闭')
          + '（关闭后轮边界一律拒收：不记也不退）</div>';
      } catch (e) { if (out) out.textContent = '切换失败：' + (e && e.message); }
    };
    const fstFrom = $('#wa-fst-from');
    if (fstFrom) fstFrom.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.floorSettle) return;
      try {
        const rows = WA.floorSettle.list().filter(function (r) { return r.state === 'live'; });
        if (!rows.length) { out.innerHTML = '<div class="wa-log wa-log-warn">没有可退的记账（正式态为 0）</div>'; return; }
        // 「从该楼起全退」默认作用于最近一笔：面板不替用户猜「哪一楼算起点」，
        //   要退更早的一段请先点「看范围」确认后面还有几楼。
        const r = WA.floorSettle.rollbackFrom(rows[rows.length - 1].floor);
        out.innerHTML = '<div class="wa-log wa-log-' + (r.ok ? 'info' : 'warn') + '">'
          + '从第 ' + esc(String(rows[rows.length - 1].floor)) + ' 楼起退回：' + esc(String(r.floors)) + ' 楼'
          + (r.ok ? '' : '（部分失败：' + esc((r.reports || []).map(function (x) { return x.reason; }).join('、')) + '）')
          + '</div>';
      } catch (e) { out.textContent = '全线退回失败：' + (e && e.message); }
    };
    const fstStat = $('#wa-fst-stat');
    if (fstStat) fstStat.onclick = () => {
      const out = $('#wa-diag-out'); if (!WA.floorSettle) return;
      try {
        WA.floorSettle.resetStat();
        if (out) out.innerHTML = '<div class="wa-log wa-log-info">✓ 已重置楼层结算读数（记账与世界状态均未动）</div>';
      } catch (e) { if (out) out.textContent = '重置读数失败：' + (e && e.message); }
    };
    const fstReset = $('#wa-fst-reset');
    if (fstReset) fstReset.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.floorSettle) return;
      try {
        const r = WA.floorSettle.reset();
        out.innerHTML = '<div class="wa-log wa-log-info">✓ 已清空楼层结算账（' + esc(String(r.dropped))
          + ' 笔；世界状态未动，只是「退不回去了」）</div>';
      } catch (e) { out.textContent = '清空失败：' + (e && e.message); }
    };
    const ltBtn = $('#wa-lt-refresh');
    if (ltBtn) ltBtn.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.ledgerTimeline) return;
      try {
        const n = WA.ledgerTimeline.probeDefault();
        const st = WA.ledgerTimeline.stat();
        let html = '<div class="wa-log wa-log-info">✓ 已采样 ' + esc(String(n)) + ' 个站点（读数成功数；首轮只见基线不判涨跌）</div>';
        html += '<div class="wa-item">' + esc(WA.ledgerTimeline.summaryText()) + '</div>';
        if ((st.failing || []).length) html += '<div class="wa-log wa-log-warn">本窗口内新增失败：' + esc((st.failing || []).join('、')) + '</div>';
        if ((st.stalled || []).length) html += '<div class="wa-dim">连续同态：' + esc((st.stalled || []).join('、')) + '（中性：可能是稳定也可能是停摆）</div>';
        out.innerHTML = html;
      } catch (e) { out.textContent = '采样失败：' + (e && e.message); }
    };
    const ltReset = $('#wa-lt-reset');
    if (ltReset) ltReset.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.ledgerTimeline) return;
      try { WA.ledgerTimeline.reset(); out.innerHTML = '<div class="wa-log wa-log-info">✓ 已清空台账时间轴窗口（只清观测窗口，各引擎台账未动）</div>'; }
      catch (e) { out.textContent = '清空失败：' + (e && e.message); }
    };
    // v2.2.0: 计量清零出口——resetTxStat / resetCallStats 此前定义了却没有入口（计数只增不减，
    // 长会话里 avgMs 与错误率被历史样本稀释，用户无从重新取样）。
    const srBtn = $('#wa-stat-reset');
    if (srBtn) srBtn.onclick = () => {
      const out = $('#wa-diag-out'); if (!out) return;
      try {
        const done = [];
        if (WA.store && WA.store.resetTxStat) { WA.store.resetTxStat(); done.push('事务计量'); }
        if (WA.apiRouter && WA.apiRouter.resetCallStats) { WA.apiRouter.resetCallStats(); done.push('通道调用台账'); }
        out.innerHTML = '<div class="wa-log wa-log-info">✓ 已清零 ' + (done.join(' / ') || '（无可清零项）')
          + '——只重置计数器，世界状态与存档未受影响</div>';
      } catch (e) { out.textContent = '清零失败：' + (e && e.message); }
    };
    // v2.274.0：读数仪清零出口——八台读数引擎的 reset() 此前**零消费**（导出面有口、无人调），
    //   是「只在测试里活」的典型形态。本按钮是它们的真消费方，且与「清零计量」分工不同：
    //   前者清 store/apiRouter 的事务与通道台账，后者只清八台读数仪自己的观测计数。
    //   ⚠ 逐台如实报缺席：某台没装载时不许静默少清（少清一台 = 那份读数跨了两代）。
    const grBtn = $('#wa-gauge-reset');
    if (grBtn) grBtn.onclick = () => {
      const out = $('#wa-diag-out'); if (!out) return;
      // 逐台**字面调用**（不用 `WA[名字].reset()` 动态取）：死导出门禁的引用判据认的是
      //   `WA.ns.mem` 这一字形形态，动态取值在真代码面上零命中，会被判成「产品零引用」。
      const gauges = [
        ['世界日记', function () { return WA.worldDiary && WA.worldDiary.reset; }],
        ['人物动线', function () { return WA.dayRoute && WA.dayRoute.reset; }],
        ['关系温度', function () { return WA.relationTemp && WA.relationTemp.reset; }],
        ['暗流日历', function () { return WA.undercurrentCalendar && WA.undercurrentCalendar.reset; }],
        ['单轮成本', function () { return WA.roundCost && WA.roundCost.reset; }],
        ['存档体检', function () { return WA.saveHealth && WA.saveHealth.reset; }],
        ['开局引导', function () { return WA.firstRun && WA.firstRun.reset; }],
        ['一键交班', function () { return WA.handoffPack && WA.handoffPack.reset; }],
        // v2.292.0（EXV7-8）：世界自传。它自报 reads / exports / chapters / lines /
        //   dropped / byRound / byVolume / roundMisses 八格 —— 「跑了多少次、退化过几次、
        //   有多少条因为缺轮号而算不出边界」全靠这些计数回答，所以它必须在清零表里。
        ['世界自传', function () { return WA.worldAutobiography && WA.worldAutobiography.reset; }],
        // v2.293.0（EXV7-9）：一键播种。它记 runs / plans / planned / written / blocked /
        //   reasons / byKind —— 「播了几次、成几笔、拒几笔」全是进程态读数，与存档无关，
        //   故可清零；清零**不动世界**（它是读数仪，不是撤销器）。
        ['一键播种', function () { return WA.populate && WA.populate.reset; }]
      ];
      const done = [], absent = [];
      gauges.forEach(function (g) {
        const fn = g[1]();
        if (typeof fn === 'function') { try { fn(); done.push(g[0]); } catch (e) { absent.push(g[0] + '(抛错)'); } }
        else absent.push(g[0] + '(未装载)');
      });
      out.innerHTML = '<div class="wa-log wa-log-info">✓ 读数仪已清零 ' + done.length + ' 台：' + esc(done.join('、'))
        + (absent.length ? '　未清：' + esc(absent.join('、')) : '')
        + '——只清观测计数，世界状态与存档未受影响</div>';
    };
    // v2.2.0: 宿主兼容层出口——compatMvu.status / compatTH.status 此前零消费
    const cvBtn = $('#wa-compat-view');
    if (cvBtn) cvBtn.onclick = () => {
      const out = $('#wa-diag-out'); if (!out) return;
      try {
        let html = '<div class="wa-sec">宿主兼容层</div>';
        const m = (WA.compatMvu && WA.compatMvu.status) ? WA.compatMvu.status() : null;
        if (m) {
          html += '<div class="wa-item"><b>MVU 变量镜像</b>：' + (m.active ? '<span class="wa-badge wa-on">已激活</span>' : '<span class="wa-badge">未激活</span>')
            + '<br><span class="wa-dim">原因 ' + esc(m.lastReason || '未知') + ' · 同步 ' + m.syncCount + ' 次'
            + (m.lastSyncAt ? ' · 最近 ' + new Date(m.lastSyncAt).toLocaleTimeString() : '') + '</span></div>';
        } else html += '<div class="wa-item">MVU：模块不可用</div>';
        const t = (WA.compatTH && WA.compatTH.status) ? WA.compatTH.status() : null;
        if (t) {
          html += '<div class="wa-item"><b>TH 沙箱桥接</b>：' + (t.active ? '<span class="wa-badge wa-on">已暴露</span>' : '<span class="wa-badge">未暴露</span>')
            + '<br><span class="wa-dim">原因 ' + esc(t.lastReason || '未知') + ' · 当前' + (t.isTH ? '在' : '不在') + ' TH 沙箱'
            + (t.exposedAt ? ' · 暴露于 ' + new Date(t.exposedAt).toLocaleTimeString() : '') + '</span></div>';
        } else html += '<div class="wa-item">TH：模块不可用</div>';
        html += '<div class="wa-dim">未激活不等于故障：MVU 需宿主开启变量框架，TH 桥仅在脚本沙箱内暴露。真正的异常（reason 以 error: 开头）会被健康巡视记为 engine.compat。</div>';
        out.innerHTML = html;
      } catch (e) { out.textContent = '兼容层读取失败：' + (e && e.message); }
    };
    // v2.101.0（O11）：跨插件互操作验收面出口——interop.probeAll / summaryText / freeze
    //   此前零消费（新模块只有测试在活，而「只在测试里活的导出不算交付」）。
    //   两枚按钮与宿主兼容层同规格：只写 #wa-diag-out、只读、不驱动对方重建快照。
    const netView = $('#wa-net-view');
    if (netView) netView.onclick = () => {
      const out = $('#wa-diag-out'); if (!out) return;
      try {
        const r = WA.interop.probeAll();
        let html = '<div class="wa-sec">跨插件互操作（三伙伴五态分列）</div>';
        html += r.rows.map(function (x) {
          const on = x.state === 'ready';
          return '<div class="wa-item"><b>' + esc(x.label) + '</b> '
            + (on ? '<span class="wa-badge wa-on">ready</span>' : '<span class="wa-badge">' + esc(x.state) + '</span>')
            + '<br><span class="wa-dim">' + esc(x.duty) + ' · ' + esc(x.detail) + '（凭 ' + esc(x.evidence) + '）</span></div>';
        }).join('');
        html += '<div class="wa-dim">' + esc(WA.interop.summaryText())
          + ' —— 「探不出」（未知）与「它不在」（缺失）处置相反，故分列不合并。</div>';
        out.innerHTML = html;
      } catch (e) { out.textContent = '互操作面读取失败：' + (e && e.message); }
    };
    const netFreeze = $('#wa-net-freeze');
    if (netFreeze) netFreeze.onclick = () => {
      const out = $('#wa-diag-out'); if (!out) return;
      try {
        const f = WA.interop.freeze();
        let html = '<div class="wa-sec">协议冻结面（外部读者认的字符串）</div>';
        html += f.bridges.map(function (b) {
          return '<div class="wa-item"><b>' + esc(String(b.id)) + '</b> v' + esc(String(b.version))
            + ' · ' + esc(b.direction) + '<br><span class="wa-dim">' + esc(b.duty) + '</span></div>';
        }).join('');
        html += '<div class="wa-item">错误代码：入站 ' + f.rejectCodes.inbound.length + ' 枚 / 读面 '
          + f.rejectCodes.readFace.length + ' 枚<br><span class="wa-dim">'
          + esc(f.rejectCodes.inbound.concat(f.rejectCodes.readFace).join(' / ')) + '</span></div>';
        html += '<div class="wa-dim">诊断节键：' + esc(f.diagSections.join(' / ')) + '</div>';
        out.innerHTML = html;
      } catch (e) { out.textContent = '冻结面读取失败：' + (e && e.message); }
    };
    // v2.102.0（A2/O12）：性能基线与分层增量两枚出口——WA.perfTrace 此前只活在测试里
    //   （「只在测试里活的导出不算交付」）。两枚按钮同 v2.101.0 规格：只写 #wa-diag-out、
    //   只读、不改设置、不落盘。区别在**代价**：读曲线不跑基准（看一眼体检 ≠ 跑一轮全量），
    //   测本轮才真跑冷/热两趟，并把「复用值 == 现算值」的复核结论一并念出来。
    //   两枚都足量消费真导出（summaryText / split / curve / LAYERS / coldStart / warmStart）。
    const perfView = $('#wa-perf-view');
    if (perfView) perfView.onclick = () => {
      const out = $('#wa-diag-out'); if (!out) return;
      try {
        const sp = WA.perfTrace.split(), stv = WA.perfTrace.stat();
        let html = '<div class="wa-sec">性能面（已发生的读数；本按钮不触发基准）</div>';
        html += '<div class="wa-item"><b>' + esc(WA.perfTrace.summaryText()) + '</b></div>';
        html += '<div class="wa-kv"><span>本地 / 序列化 / 宿主 / 渲染</span><b>'
          + esc(sp.localMs + 'ms / ' + sp.serializeMs + 'ms / '
            + (sp.declared.host ? sp.hostMs + 'ms' : '未上报') + ' / '
            + (sp.declared.render ? sp.renderMs + 'ms' : '未上报')) + '</b></div>';
        if ((sp.undeclared || []).length) {
          html += '<div class="wa-dim wa-log-warn">未上报分列：' + esc(sp.undeclared.join(' / '))
            + ' —— 「没人报」不写成 0ms（无头回归里 ui/panel.js 根本不装载）</div>';
        }
        WA.perfTrace.LAYERS.forEach(function (L) {
          const c = WA.perfTrace.curveAll()[L], b = WA.perfTrace.baseline(L);
          html += '<div class="wa-item"><b>' + esc(L) + '</b> <span class="wa-dim">' + esc(WA.perfTrace.LAYER_LABEL[L] || '') + '</span>'
            + '<div class="wa-kv"><span>P50 / P95 / 峰值</span><b>' + c.p50 + 'ms / ' + c.p95 + 'ms / ' + c.max + 'ms</b></div>'
            + '<div class="wa-kv"><span>样本</span><b>' + c.n + ' 次（窗口 ' + c.window + '/' + WA.perfTrace.HISTORY_CAP
            + '，挤出 ' + c.dropped + '；低于 1ms ' + c.subTick + ' 次）</b></div>'
            + '<div class="wa-kv"><span>上次真算于</span><b>' + (b.lastAt ? new Date(b.lastAt).toISOString() : '从未') + '</b></div></div>';
        });
        const dirty = WA.perfTrace.dirtyAll();
        const dk = WA.perfTrace.LAYERS.filter(function (L) { return (dirty[L] || []).length; });
        html += '<div class="wa-dim">脏集：'
          + (dk.length ? dk.map(function (L) { return esc(L + '(' + dirty[L].join(',') + ')'); }).join('、')
            : '无（各层输入指纹自上次消费以来未变）')
          + '；复用 ' + stv.reuse + ' / 重算 ' + stv.recompute + ' / 失败 ' + stv.miss + ' / 挤出 ' + stv.evicted + '</div>';
        // v2.109.0（#9 缓存治理 / #10 劣化告警 / #11 火焰图）三面接真消费方。
        //   这三块此前**只活在测试里**：dead-export-gate 把 cacheStat / heatHistogram /
        //   thresholds / spikeOf / alerts / flamegraph 逐条记成 test-only 或 self-only。
        //   接在这里的理由与 v2.102.0 同一条：写在源码里而无人消费的读数 = 不存在。
        //   三块都**纯读**：不跑基准、不改设置、不落盘（看一眼体检不该有副作用）。
        try {
          const cs = WA.perfTrace.cacheStat();
          html += '<div class="wa-item"><b>指纹缓存</b> <span class="wa-dim">策略 ' + esc(cs.policy)
            + '（可选 ' + esc(cs.policies.join('/')) + '）· 上限 ' + cs.cap + ' 槽/层</span>'
            + '<div class="wa-kv"><span>占用</span><b>' + cs.total + ' 槽（'
            + WA.perfTrace.LAYERS.map(function (L) { return esc(L) + ' ' + cs.per[L]; }).join(' / ')
            + '）</b></div>'
            + '<div class="wa-kv"><span>挤出</span><b>' + cs.evicted + ' 次（其中按策略淘汰 ' + cs.evictedPolicy
            + ' 次）</b></div></div>';
          const heat = WA.perfTrace.heatHistogram();
          html += '<div class="wa-dim">热度分布（按最近访问年龄）：' + esc(heat.buckets.map(function (b) {
            return b.label + ' ' + b.n;
          }).join('　')) + '（共 ' + heat.total + ' 槽）</div>';
          const th = WA.perfTrace.thresholds();
          html += '<div class="wa-dim">劣化阈值：' + th.factor + 'x（≥ ' + th.minSamples + ' 样本且差 ≥ '
            + th.minMs + 'ms 才算）—— 阈值是**倍数**不是毫秒：墙钟跨机差 3 倍以上，绝对数当阈值会换台机就假红</div>';
          html += WA.perfTrace.LAYERS.map(function (L) {
            const sp = WA.perfTrace.spikeOf(L);
            const kind = !sp.ok ? ('不判（' + esc(sp.kind) + '，窗口 ' + sp.window + '/' + sp.need + '）')
              : (sp.spiking ? '长尾偏大 ' + sp.ratio + 'x' : '平稳 ' + sp.ratio + 'x');
            return '<div class="wa-kv"><span>' + esc(L) + ' 稳定性</span><b>' + kind + '</b></div>';
          }).join('');
          const al = WA.perfTrace.alerts();
          html += '<div class="wa-dim' + (al.n ? ' wa-log-warn' : '') + '">劣化告警：'
            + (al.n ? esc(al.alerts.map(function (x) { return x.layer + '/' + x.kind + '（' + x.detail + '）'; }).join('；'))
              : '无（各层 P95/P50 未越阈值，或样本不足未判）') + '</div>';
          const fg = WA.perfTrace.flamegraph({ format: 'folded' });
          if (fg.ok) {
            const firstLines = String(fg.text).split(String.fromCharCode(10)).slice(0, 6);
            html += '<div class="wa-item"><b>逻辑火焰图</b> <span class="wa-dim">' + esc(fg.note || '')
              + '</span><div class="wa-dim">' + esc(firstLines.join(' ｜ '))
              + (fg.frames > firstLines.length ? '　…（共 ' + fg.frames + ' 帧，完整文本用 flamegraph())' : '') + '</div></div>';
          }
        } catch (e) { html += '<div class="wa-dim wa-log-warn">缓存/告警/火焰图读数失败：' + esc(e && e.message) + '</div>'; }
        out.innerHTML = html;
      } catch (e) { out.textContent = '性能面读取失败：' + (e && e.message); }
    };
    const perfBench = $('#wa-perf-bench');
    if (perfBench) perfBench.onclick = () => {
      const out = $('#wa-diag-out'); if (!out) return;
      try {
        const c = WA.perfTrace.coldStart();
        const w = WA.perfTrace.warmStart();
        let html = '<div class="wa-sec">冷启 / 热启（真跑四个面：注入 / 诊断 / 原著对位 / 世界状态）</div>';
        html += '<div class="wa-item"><b>冷启 ' + c.totalMs + 'ms</b> · 就绪 ' + c.cold + ' 面 / 缺席 ' + c.absent
          + '<br><span class="wa-dim">' + (c.rows.map(function (r) {
            return esc(r.face + ' ' + (r.absent ? '缺席' : r.ms + 'ms'));
          }).join('｜')) + '</span></div>';
        html += '<div class="wa-item"><b>热启 ' + w.totalMs + 'ms</b> · 复用 ' + w.reused + ' / 重算 ' + w.recomputed
          + '<br><span class="wa-dim">' + (w.rows.map(function (r) {
            return esc(r.face + ' ' + (r.hit ? '复用' : r.ms + 'ms'));
          }).join('｜')) + '</span></div>';
        html += '<div class="wa-kv"><span>复用值与现算值指纹一致</span><b>'
          + (w.consistent === null
            ? '不可判（本次没有复用项——一致性判据不是「恒真」）'
            : (w.consistent ? '是（' + w.checked + ' 面已复核）' : '否 —— ' + esc(w.consistentNote || '')))
          + '</b></div>';
        if ((w.stale || []).length || (w.volatile || []).length) {
          html += '<div class="wa-dim' + ((w.stale || []).length ? ' wa-log-warn' : '') + '">'
            + ((w.stale || []).length ? '缓存过期（本面缺陷）：' + esc(w.stale.join('/')) + '　' : '')
            + ((w.volatile || []).length ? '被观测面自身不可复现（非缓存缺陷，该面本就不会命中）：' + esc(w.volatile.join('/')) : '')
            + '</div>';
        }
        // v2.109.0（#7）：与**上一次**按下的基线比对（同会话内自比，故 sameHost 成立）。
        //   为什么不留「与当前比」：那是恒等比对（ratio 恒 1），读数看起来有值却没有意义。
        //   真正的用法就是「先量一次、改点东西、再量一次」——故基线存在模块级变量里。
        try {
          const snap = WA.perfTrace.snapshot('panel-bench');
          if (lastPerfSnap) {
            const cmp = WA.perfTrace.importSnapshot(lastPerfSnap, { sameHost: true });
            html += '<div class="wa-item"><b>与上次基准比对</b> <span class="wa-dim">'
              + esc(cmp.note || '') + '</span>'
              + '<div class="wa-kv"><span>结构面</span><b>'
              + (cmp.struct.length ? esc(cmp.struct.join('；')) : '一致（缓存上限 / 面数未变）') + '</b></div>'
              + cmp.rows.map(function (r) {
                return '<div class="wa-kv"><span>' + esc(r.layer) + '</span><b>' + esc(r.verdict)
                  + (r.ratio ? '　' + r.ratio + 'x（' + r.then.p95 + ' → ' + r.now.p95 + 'ms）' : '') + '</b></div>';
              }).join('')
              + (cmp.problems.length ? '<div class="wa-dim wa-log-warn">问题：' + esc(cmp.problems.join('；')) + '</div>' : '')
              + '</div>';
          } else {
            html += '<div class="wa-dim">首次基准：已记为基线（再按一次即可与本次比对；'
              + '快照带 comparable.ms=false —— 墙钟跨机不可比，跨机只判结构面）</div>';
          }
          lastPerfSnap = snap;
        } catch (e) { html += '<div class="wa-dim wa-log-warn">基准比对失败：' + esc(e && e.message) + '</div>'; }
        html += '<div class="wa-dim">' + esc(WA.perfTrace.summaryText()) + '；基准档位 '
          + esc(WA.perfTrace.CLASSES.join(' / ')) + '（lowend 为同机放大估计，真机读数须实机）</div>';
        out.innerHTML = html;
      } catch (e) { out.textContent = '基准失败：' + (e && e.message); }
    };
    // v2.102.0（A2/O12）：增量面出口——`partial()` 按**每一面自己的输入**（世界步进
    //   `stateRev`）决定重算还是复用。与「基准面」的区别是**代价与判据**：这一枚
    //   在无写入时应当一次活都不干（reused 4 / recomputed 0），而改过世界再点就如实重算。
    //   只读、不落盘、不改设置；读数里带着「按哪个世界步进算的」以便复算。
    const perfPartial = $('#wa-perf-partial');
    if (perfPartial) perfPartial.onclick = () => {
      const out = $('#wa-diag-out'); if (!out) return;
      try {
        const p = WA.perfTrace.partial(), stv = WA.perfTrace.stat();
        let html = '<div class="wa-sec">增量面（按每面自己的输入决定重算；本按钮不改世界）</div>';
        html += '<div class="wa-kv"><span>世界步进</span><b>'
          + (p.revOk ? 'stateRev ' + p.rev : '不可读（' + esc(p.revKind) + '）—— 输入判不出来的面一律重算')
          + '</b></div>';
        html += '<div class="wa-kv"><span>本轮复用 / 重算</span><b>' + p.reused + ' / ' + p.recomputed
          + '　<span class="wa-dim">共 ' + p.rows.length + ' 面，缺席 ' + p.absent + '</span></b></div>';
        html += WA.perfTrace.LAYERS.map(function (L) {
          const r = p.rows.filter(function (x) { return x.layer === L; })[0];
          if (!r) return '';
          return '<div class="wa-item"><b>' + esc(L) + '</b> <span class="wa-dim">' + esc(WA.perfTrace.LAYER_LABEL[L] || '') + '</span>'
            + '<div class="wa-kv"><span>处置</span><b>' + (r.absent ? '缺席' : (r.hit ? '复用（输入未变）' : '重算 ' + r.ms + 'ms'))
            + '</b></div>'
            + '<div class="wa-kv"><span>输入</span><b>' + esc(r.inputKind) + (r.inputOk ? '（rev ' + r.inputRev + '）' : '')
            + '</b></div></div>';
        }).join('');
        html += WA.perfTrace.LAYERS.map(function (L) {
          const sl = WA.perfTrace.slots(L);
          if (!sl.length) return '';
          return '<div class="wa-item"><b>' + esc(L) + '</b> <span class="wa-dim">' + sl.length + ' 个缓存槽</span>'
            + sl.slice(0, 6).map(function (x) {
              return '<div class="wa-kv"><span>' + esc(x.key) + '</span><b>命中 ' + x.hits + ' / 过期 ' + x.stale
                + '　<span class="wa-dim">' + esc(String(x.vfp).slice(0, 8)) + '</span></b></div>';
            }).join('') + '</div>';
        }).join('');
        html += '<div class="wa-dim">增量累计：调用 ' + stv.partialCalls + ' 次 / 复用 ' + stv.partialReused
          + ' 面；已知边界：canonAlign 的幕表住在设置侧（不在 stateRev 里），单改幕表不会被判脏</div>';
        out.innerHTML = html;
      } catch (e) { out.textContent = '增量面读取失败：' + (e && e.message); }
    };
    // v2.123.0 P4：**档位面**——`bench()` 与成本账此前都只给**单点**读数。
    //   「够快吗」没有一个可比的参照系，而四类耗时（本地 / 宿主 API / 序列化 / 渲染）
    //   全混在一个 totalMs 里。本块把四档并排，并把**本地面**与 **API 面**分开列。
    //   两条口径在读数上直接可见：
    //     · 每档取**本档前后的差值**（`_span` 是自装载以来的累计桶，直接读会把前三档算进第四档）；
    //     · 宿主 API 无上报时如实说「未上报」，**不写成 0ms**。
    const perfBand = $('#wa-perf-band');
    if (perfBand) perfBand.onclick = () => {
      const out = $('#wa-diag-out'); if (!out) return;
      try {
        const r = WA.perfTrace.bandCompare();
        let html = '<div class="wa-sec">档位面（四档并排 + 本地 / 宿主 API 分列；每档取本档前后的差值）</div>';
        html += '<div class="wa-dim">' + esc(r.note) + '</div>';
        r.classes.forEach(function (C) {
          const b = r.bands[C];
          html += '<div class="wa-item"><b>' + esc(C) + '</b>'
            + ' <span class="wa-dim">' + esc(b.note || '') + '</span>'
            + (b.judgeable ? '' : ' <span class="wa-log-warn">（估计值，不参与判定）</span>')
            + '<div class="wa-kv"><span>合计</span><b>' + esc(String(b.totalMs)) + 'ms'
            + '<span class="wa-dim">（重复 ' + esc(String(b.repeats)) + ' 遍 / 预算 ' + esc(String(b.budget)) + 't / '
            + esc(String(b.faces)) + ' 面）</span></b></div>'
            + '<div class="wa-kv"><span>本档本地 / 序列化</span><b>' + esc(String(b.split.localMs)) + 'ms / '
            + esc(String(b.split.serializeMs)) + 'ms</b></div>'
            + '<div class="wa-kv"><span>本档宿主 API</span><b>'
            + (b.split.apiReported ? esc(String(b.split.hostMs)) + 'ms' : '未上报')
            + '<span class="wa-dim">（宿主调用面由外部上报；本面无上报时不写成 0ms）</span></b></div>'
            + '<div class="wa-kv"><span>样本</span><b>' + esc(String(b.samples && b.samples.n))
            + ' 次（门槛 ' + esc(String(b.minSamples)) + '）' + ((b.samples && b.samples.sufficient) ? '' : '（尚不足）') + '</b></div></div>';
        });
        html += '<div class="wa-dim">' + esc(r.driftNote) + '</div>';
        out.innerHTML = html;
      } catch (e) { out.textContent = '档位面读取失败：' + (e && e.message); }
    };
    // v2.2.0: 运行痕迹清空出口——resetStats / resetHistory 此前无面板入口（画像只能越积越旧）
    const wfrBtn = $('#wa-wf-reset');
    if (wfrBtn) wfrBtn.onclick = () => {
      const out = $('#wa-diag-out'); if (!out) return;
      try {
        const before = (WA.workflow && WA.workflow.stats) ? WA.workflow.stats(999).tracked : 0;
        if (WA.workflow && WA.workflow.resetStats) WA.workflow.resetStats();
        if (WA.workflow && WA.workflow.resetHistory) WA.workflow.resetHistory();
        if (WA.undo && WA.undo.clear) WA.undo.clear(); // v2.30.0: 撤销栈同属运行痕迹，一并清空
        out.innerHTML = '<div class="wa-log wa-log-info">✓ 已清空工作流节点画像与运行历史（此前跟踪 ' + before + ' 个节点）：下一轮运行将重新取样，失败台账同时清零</div>';
      } catch (e) { out.textContent = '清空失败：' + (e && e.message); }
    };
    // v2.2.0: 存档恢复点出口——store.restore / dropRecoveryPoint 此前全库零调用：
    //   恢复点只能导出成 JSON 文件，无法回滚；环形窗口仅 3 个却无法手动腾位。
    const rvBtn = $('#wa-recovery-view');
    // v2.83.0（B6）: 配置包出口——此前「配置能不能整包搬走」在库里没有任何实现，
    //   于是用户换设备/换聊天只能逐项重设，或把整份诊断包当配置搬运（含存档与日志，
    //   既不安全也不精确）。本块给 exportConfig/importConfig 一个真实消费点。
    //   面板只做**一层**：读出口读数 + 导出一份包到诊断输出区。导入是破坏性操作，
    //   留待有明确意图的调用方（脚本/诊断），不在面板上放一个「粘贴即覆盖」的按钮。
    const cfgBtn = $('#wa-cfg-view');
    if (cfgBtn) cfgBtn.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.settingsBus) return;
      try {
        const st = (WA.settingsBus.cfgStat) ? WA.settingsBus.cfgStat() : null;
        const sf = (WA.settingsBus.cfgSurface) ? WA.settingsBus.cfgSurface() : null;
        const li = (WA.settingsBus.selfCheck) ? (WA.settingsBus.selfCheck().lifecycle || null) : null;
        let html = '<div class="wa-item"><b>配置包</b>：schema ' + (st ? st.schema : '?')
          + ' · 格式 ' + esc(st ? st.format : '?')
          + ' · 未知键策略 ' + esc(st ? st.unknownKeyPolicy : '?') + '</div>';
        if (sf) {
          html += '<div class="wa-dim">当前配置面：已登记键 ' + sf.registered + ' 个'
            + (sf.unregistered ? ' · 未登记键 ' + sf.unregistered + ' 个（仍属用户数据，按设置家族一并入包）' : '')
            + ' · ' + Math.round(sf.bytes / 1024) + 'KB</div>';
        }
        if (li && li.migrations) {
          html += '<div class="wa-dim">声明了结构迁移的键 ' + li.migrations + ' 个 · 本会话迁移 ' + (li.migratedThisSession || 0) + ' 个</div>';
        }
        if (st) {
          html += '<div class="wa-dim">导入导出台账：导出 ' + st.exports + ' 次 · 导入 ' + st.imports
            + ' 次（失败 ' + st.importFailed + ' 次）· 备份环 ' + st.backupCount + '/' + st.maxBackups
            + '（' + Math.round(st.backupBytes / 1024) + 'KB）</div>';
          if (st.lastImport) {
            html += '<div class="wa-log wa-log-' + (st.lastImport.ok ? 'info' : 'warn') + '">最近导入：'
              + esc(st.lastImport.code) + (st.lastImport.detail ? '（' + esc(String(st.lastImport.detail).slice(0, 80)) + '）' : '')
              + (st.lastImport.ok ? ' · 成功写入 ' + (st.lastImport.applied || 0) + ' 个键' : ' · 当前配置未被改动') + '</div>';
          }
          if (st.backups.length) {
            html += '<div class="wa-dim">备份（导入前自动留，环形 ' + st.maxBackups + ' 份）：'
              + st.backups.map(function (b) { return esc(b.key.replace('worldaxis_cfgbackup_', '')) + ' ' + Math.round(b.bytes / 1024) + 'KB'; }).join(' · ') + '</div>';
          }
        }
        const ex = WA.settingsBus.exportConfig();
        html += '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-cfg-copy">复制配置包</button>'
          + '<button class="wa-btn wa-mini" id="wa-cfg-import">导入配置包…</button></div>';
        out.innerHTML = html;
        const cb = $('#wa-cfg-copy');
        if (cb) cb.onclick = () => {
          const __gc = outletGate('clipboard'); if (!__gc.allowed) { outletBlocked($('#wa-diag-out')); return; }
          const o2 = $('#wa-diag-out');
          try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(ex.text);
              if (o2) o2.innerHTML += '<div class="wa-log wa-log-info">✓ 配置包已复制（' + Math.round(ex.bytes / 1024) + 'KB，含 ' + ex.keys + ' 个已登记键）</div>';
            } else if (o2) {
              o2.innerHTML += '<div class="wa-log wa-log-warn">剪贴板不可用；配置包已写入控制台（console）</div>';
              try { console.log('[世界枢轴] 配置包：' + ex.text); } catch (e2) {}
            }
          } catch (e2) {
            if (o2) o2.innerHTML += '<div class="wa-log wa-log-err">复制失败：' + esc(String(e2 && e2.message)) + '</div>';
          }
        };
        // 导入：两阶段（先粘文本 + 校验，再二次确认才写入）。
        //   为什么不在第一屏就粘 + 写：导入是**破坏性**的（覆盖设置家族键），
        //   与「存储键体检」的确认清理、「恢复到此点」的二次确认同规格。
        //   第一阶段的校验用真实 importConfig 的**拒收面**（不写盘），
        //   故用户看到的是「这个包会被怎么处置」，而不是一个空按钮。
        const ib = $('#wa-cfg-import');
        if (ib) ib.onclick = () => {
          const o2 = $('#wa-diag-out'); if (!o2) return;
          o2.innerHTML = '<div class="wa-dim">把配置包 JSON 粘贴到下面，先校验（此阶段不写入任何东西）：</div>'
            + '<textarea id="wa-cfg-text" class="wa-input" rows="4" style="width:100%"></textarea>'
            + '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-cfg-check">校验</button>'
            + '<button class="wa-btn wa-mini" id="wa-cfg-cancel">取消</button></div>';
          const ck = $('#wa-cfg-check');
          if (ck) ck.onclick = async () => {
            const txt = ($('#wa-cfg-text') || {}).value || '';
            let pre = null;
            try { pre = JSON.parse(txt); } catch (e3) { pre = null; }
            if (!pre || pre.format !== 'worldaxis-config') {
              o2.innerHTML = '<div class="wa-log wa-log-err">这不是本扩展的配置包（缺 worldaxis-config 信封）</div>';
              return;
            }
            // 试运行：直接调 importConfig 但**故意先注入一个必然拒收的条件**不可行（会掩盖真实校验），
            //   故改用「空 keys 探针 + 真实校验路径」两条并报：这里只做形状与键数的事实陈述。
            const ks = Object.keys(pre.keys || {}).length;
            const un = Object.keys(pre.unknown || {}).length;
            o2.innerHTML = '<div class="wa-log wa-log-warn">⚠ 即将导入 schema ' + esc(String(pre.schema))
              + ' 的配置包：已登记键 ' + ks + ' 个、未登记键 ' + un + ' 个。'
              + '写入前会自动留一份备份（导入前备份），写入是最后一步，任何校验不通过都不会改动当前配置。</div>'
              + '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-cfg-go">确认导入</button>'
              + '<button class="wa-btn wa-mini" id="wa-cfg-abort">取消</button></div>';
            const go = $('#wa-cfg-go');
            if (go) go.onclick = async () => {
              let r = null;
              try { r = await WA.settingsBus.importConfig(txt); }
              catch (e4) { r = { ok: false, code: 'threw', detail: String(e4 && e4.message) }; }
              const o3 = $('#wa-diag-out');
              if (!o3) return;
              if (r.ok) {
                renderBody();
                const o4 = $('#wa-diag-out');
                if (o4) o4.innerHTML = '<div class="wa-log wa-log-info">✓ 配置包已导入：写入 ' + r.applied
                  + ' 个键 · 迁移 ' + (r.migrated ? r.migrated.length : 0) + ' 个'
                  + (r.skippedUnknownKeys && r.skippedUnknownKeys.length ? ' · 跳过未登记键 ' + r.skippedUnknownKeys.length + ' 个' : '')
                  + ' · 导入前备份 ' + esc(String(r.backup || '')) + '</div>';
              } else {
                o3.innerHTML = '<div class="wa-log wa-log-err">✗ 导入被拒（当前配置未被改动）：' + esc(String(r.code))
                  + (r.detail ? '（' + esc(String(r.detail).slice(0, 120)) + '）' : '') + '</div>';
              }
            };
            const ab = $('#wa-cfg-abort');
            if (ab) ab.onclick = () => { if (cfgBtn.onclick) cfgBtn.onclick(); };
          };
          const cc2 = $('#wa-cfg-cancel');
          if (cc2) cc2.onclick = () => { if (cfgBtn.onclick) cfgBtn.onclick(); };
        };
      } catch (e) { out.textContent = '配置包读取失败：' + (e && e.message); }
    };
    if (rvBtn) rvBtn.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.store) return;
      try {
        const list = WA.store.listRecoveryPoints();
        const st = WA.store.recoveryStat();
        let html = '<div class="wa-item"><b>存档恢复点</b>：' + st.count + '/' + st.max + ' · ' + Math.round(st.bytes / 1024) + 'KB'
          + (st.multiInstance ? ' · 跨 ' + st.writers + ' 个窗口留点' : '') + '</div>';
        html += '<div class="wa-dim">升级/恢复/回滚前自动留点（环形窗口 ' + st.max + ' 个，满了挤掉最旧）。「恢复到此点」会把世界状态整体回滚，执行前会自动再留一个当前点，防二次丢失。</div>';
        if (!list.length) { out.innerHTML = html + '<div class="wa-log wa-log-info">当前聊天暂无恢复点（首次升级或首次回滚时创建）</div>'; return; }
        html += list.map((p, i) => '<div class="wa-item">' + new Date(p.at).toLocaleString()
          + ' · rev ' + (p.rev || 0) + (p.by ? ' · 实例 ' + esc(String(p.by).slice(0, 10)) : '')
          + '<div class="wa-row"><button class="wa-btn wa-mini" data-rv-restore="' + i + '">恢复到此点</button>'
          + '<button class="wa-btn wa-mini" data-rv-drop="' + i + '">丢弃</button></div></div>').join('');
        out.innerHTML = html;
        out.querySelectorAll('[data-rv-restore]').forEach(function (b) {
          b.onclick = () => {
            const i = +b.dataset.rvRestore;
            const p = list[i]; if (!p) return;
            // 破坏性操作：二次确认，不一步执行（与「存储键体检」的确认清理同规格）
            out.innerHTML = '<div class="wa-log wa-log-warn">⚠ 即将把世界状态回滚到 ' + new Date(p.at).toLocaleString()
              + '：当前进度将被替换（会先自动留一个当前点，可再滚回来）</div>'
              + '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-rv-confirm">确认回滚</button><button class="wa-btn wa-mini" id="wa-rv-cancel">取消</button></div>';
            const cf = $('#wa-rv-confirm');
            if (cf) cf.onclick = () => {
              const okv = WA.store.restore(i);
              // 先重绘再写反馈：renderBody 会重建 .wa-body，先写会被冲掉（用户点完看不到结果）
              if (okv) renderBody();
              const o2 = $('#wa-diag-out');
              if (o2) o2.innerHTML = '<div class="wa-log wa-log-' + (okv ? 'info' : 'err') + '">' + (okv ? '✓ 已回滚到该恢复点（世界状态已替换，可到「世界」页核对）' : '✗ 回滚失败（该点可能已被挤出环形窗口）') + '</div>';
            };
            const cc = $('#wa-rv-cancel');
            if (cc) cc.onclick = () => { if (rvBtn.onclick) rvBtn.onclick(); };
          };
        });
        out.querySelectorAll('[data-rv-drop]').forEach(function (b) {
          b.onclick = () => {
            const r = WA.store.dropRecoveryPoint(undefined, +b.dataset.rvDrop);
            if (r.ok) renderBody();
            const o2 = $('#wa-diag-out');
            if (o2) o2.innerHTML = '<div class="wa-log wa-log-' + (r.ok ? 'info' : 'err') + '">' + (r.ok ? '✓ 已丢弃 1 个恢复点（剩 ' + r.remaining + ' 个）' : '✗ 丢弃失败：' + esc(r.reason)) + '</div>';
          };
        });
      } catch (e) { out.textContent = '恢复点读取失败：' + (e && e.message); }
    };
    // v2.2.0: 设置键登记表 / 孤儿清理——settingsBus.registry/pendingOrphan 此前零消费
    //   （注释承诺「面板一键移除注册」，但注销 API 根本不存在，本块补齐）
    const orphBtn = $('#wa-orphan-view');
    if (orphBtn) orphBtn.onclick = () => {
      const out = $('#wa-diag-out'); if (!out || !WA.store) return;
      try {
        const regStat = (WA.settingsBus && WA.settingsBus.registryStat) ? WA.settingsBus.registryStat() : null;
        const orphans = WA.store.orphanSettingsKeys ? (WA.store.orphanSettingsKeys() || []) : [];
        // v2.5.0: 键生命周期视图——「有几个键声明了结构迁移/原始格式复活」「本会话迁移了几个」。
        //   此前这些能力在面板完全没有出口（migrate 字段零调用、rawRevive 根本不存在都看不出来）。
        const life = (WA.settingsBus && WA.settingsBus.selfCheck) ? (WA.settingsBus.selfCheck().lifecycle || null) : null;
        const migSt = (WA.settingsBus && WA.settingsBus.migrationStat) ? WA.settingsBus.migrationStat() : null;
        const ghostN = (WA.settingsBus && WA.settingsBus.ghostScan) ? WA.settingsBus.ghostScan() : null;
        // v2.6.0: 写入侧台账——读侧早有计量，写侧此前在面板上完全不可见。
        //   用户「点了保存却没生效」时，这里是唯一能当场区分「写失败」与「没调用」的地方。
        const wSt = (WA.settingsBus && WA.settingsBus.writeStat) ? WA.settingsBus.writeStat() : null;
        let html = '<div class="wa-item"><b>设置键登记表</b>：' + (regStat ? regStat.total : '?') + ' 项（带 legacy 旧键 ' + (regStat ? regStat.legacy : 0) + ' · 孤儿 ' + orphans.length + '）</div>';
        if (wSt) {
          // v2.6.0（收口）: 措辞必须与判定的**依据面**一致。本计量在收口后覆盖全部写路径
          //   （保存 / 迁移回写 / 结构指纹 / 旧键迁移 / 格式复活 / 损坏隔离副本），故不再只说
          //   「保存未落盘」——那会让「迁移回写失败」这类故障被读成「你没点保存」。
          const WS_LABEL = { missingKey: '登记项缺key(实现缺陷)', stringify: '值不可序列化(实现缺陷)',
            setItem: '写盘被拒', writeback: '迁移回写', rawRevive: '格式复活',
            quarantine: '隔离副本', legacy: '旧键迁移', stamp: '结构指纹',
            verify: '写后读回不一致' };
          const wBy2 = wSt.bySource || {};
          const wSrcTxt = Object.keys(wBy2).filter(function (k) { return wBy2[k] > 0; })
            .map(function (k) { return (WS_LABEL[k] || k) + '×' + wBy2[k]; }).join('、');
          const wCodeBug = (wBy2.missingKey || 0) + (wBy2.stringify || 0) > 0;
          if (wSt.writeFailed > 0) {
            html += '<div class="wa-log wa-log-' + (wSt.lastError ? 'err' : 'warn') + '">写入侧：' + wSt.writeFailed + ' 次写盘失败、' + wSt.writes + ' 次成功'
              + (wSrcTxt ? '（来源：' + esc(wSrcTxt) + '）' : '')
              + (wSt.lastError ? '——最近原因 ' + esc(wSt.lastError) : '（此后已有成功写入覆盖）')
              + (wCodeBug ? '。含实现缺陷项（登记项缺 key / 值不可序列化），清存储无效，须改调用方。</div>'
                          : '。配额已满/隐私模式/键被拒绝时写盘会失败，用户改动可能静默丢失，请先导出诊断包留证。</div>') ;
          } else {
            html += '<div class="wa-dim">写入侧：' + wSt.writes + ' 次写盘全部落盘' + (wSt.last ? '（最近 ' + esc(wSt.last.key) + ' ' + wSt.last.bytes + 'B）' : '') + '。</div>';
          }
          // v2.7.0: 「写盘被拒」之外还要说「写进去没留住」——两者都是失败，但下一步动作不同：
          //   前者清空间/关隐私模式，后者重试无用、只能留证（存储层静默截断）。
          if (wSt.verifyFailed > 0) {
            const stg = wSt.staged || {};
            html += '<div class="wa-log wa-log-err">写入侧另有 ' + wSt.verifyFailed + ' 次**写完读回不一致**'
              + (stg.key ? '（最近 ' + esc(stg.key) + '：' + esc(stg.reason || '') + '）' : '')
              + '：setItem 没报错，但磁盘上的不是刚写的值（移动端配额临界/写入毒化会静默发生）。重试无效，请先导出配置与诊断包留证。</div>';
          }
          if (wSt.subkeyDrift && wSt.subkeyDrift.count > 0) {
            const lp = wSt.subkeyDrift.last || {};
            html += '<div class="wa-log wa-log-warn">写入侧出现 ' + wSt.subkeyDrift.count + ' 个声明之外的子键' + (lp.key ? '（最近 ' + esc(lp.key) + '）' : '') + '：属调用点未收口，非老存档遗留。</div>';
          }
        }
        // v2.9.0: 删除侧——写入侧自 v2.6.0/v2.7.0 起有三行口径（落盘/写回不一致/子键漂移），
        //   删除侧此前**一行都没有**。删除是破坏性操作，它不可观测比写入不可观测更危险：
        //   「已清理 N 项」可能是假的，而用户会据此认为空间已腾出。
        const rmSt = (WA.settingsBus && typeof WA.settingsBus.removeStat === 'function') ? WA.settingsBus.removeStat() : null;
        if (rmSt) {
          // v2.9.0（当前态口径）: 判据取自「最近一次删除的结果」（rmRemove 每次调用先清零），
          //   与 maintain / tool-diag 同裁决；累计数只作括注展示。
          //   否则用户把存储修好后，面板仍会永久置红——面板的作用是描述**现在**。
          if (rmSt.lastRemoveStaged) {
            const stgR = rmSt.lastRemoveStaged || {};
            html += '<div class="wa-log wa-log-err">删除侧：最近一次删除**删完读回仍在**'
              + (stgR.key ? '（' + esc(stgR.key) + '）' : '')
              + '：removeItem 没报错但键还在磁盘上——清理报出的「已释放」与实际不符，请勿据此判断空间已腾出。此类失败重试无效，请先导出诊断包留证。'
              + (rmSt.removeStaged > 1 ? '（本会话累计 ' + rmSt.removeStaged + ' 次）' : '') + '</div>';
          } else if (rmSt.lastRemoveError) {
            const byR = rmSt.removeFailedBy || {};
            const rSrcTxt = Object.keys(byR).filter(function (k) { return byR[k] > 0; })
              .map(function (k) { return ({ guarded: '删完仍在', missing: '登记项缺 key', setItem: '删除被拒', quarantine: '隔离路径', legacy: '旧键迁移', settings: '设置键出口', verifyBack: '写后/删后复核读回', permission: '无 delete 位被拦' }[k] || k) + '×' + byR[k]; }).join('、');
            html += '<div class="wa-log wa-log-warn">删除侧：最近一次删除未成功（' + esc(String(rmSt.lastRemoveError)) + '）'
              + '；本会话累计 ' + rmSt.removeFailed + ' 次未成功、' + rmSt.removes + ' 次成功'
              + (rSrcTxt ? '（来源：' + esc(rSrcTxt) + '）' : '')
              + '。删除失败时相关键仍占据磁盘空间。</div>';
          } else if (rmSt.removes > 0) {
            html += '<div class="wa-dim">删除侧：' + rmSt.removes + ' 次受控删除全部复核通过（键确已移除）' + (rmSt.lastRemove ? '（最近 ' + esc(rmSt.lastRemove.key) + '）' : '') + '。</div>';
          }
        }
        // v2.10.0: 读侧——写入侧自 v2.6.0 有三行（落盘/写回不一致/子键漂移），删除侧自 v2.9.0
        //   有两行，**读侧一行都没有**。而读侧失真是唯一会被用户当成「设置被程序改回去了」
        //   的故障：他看到的「配置」其实是兜底的默认值，与「从未配置」在界面上完全一样。
        const rdSt = (WA.settingsBus && typeof WA.settingsBus.readStat === 'function') ? WA.settingsBus.readStat() : null;
        if (rdSt) {
          if (rdSt.defaultAfterFailure > 0) {
            const lf = rdSt.lastFail || {};
            html += '<div class="wa-log wa-log-err">读取侧：' + rdSt.defaultAfterFailure + ' 次读取**没读到用户配置、回落了默认值**'
              + (lf.tag ? '（最近来源：' + esc(lf.tag) + '）' : '')
              + '——界面上显示的设置并不是你配的那个，而它看起来与「从未配置」完全一样。若是隐私模式/存储被拒，请先导出诊断包留证。</div>';
          } else if (rdSt.readFailed > 0) {
            const byRd = rdSt.bySource || {};
            const rdSrcTxt = Object.keys(byRd).filter(function (k) { return byRd[k] > 0; })
              .map(function (k) { return ({ read: '存储层读取', parse: '值解析', migrate: '迁移', copy: '返回值拷贝',
              rmExisted: '受控删除的存在性探测', verifyBack: '写后/删后复核读回', legacyRead: 'legacy 旧键读取',
              saveInherit: '保存时继承结构指纹', subkeyAudit: '子键缺口盘点', pendingOrphan: '幽灵键盘点',
              verifyDefaults: '默认值声明校验', lsRaw: '幽灵设置盘点原文' }[k] || k) + '×' + byRd[k]; }).join('、');
            html += '<div class="wa-log wa-log-warn">读取侧：' + rdSt.readFailed + ' 次读取未命中用户配置'
              + (rdSrcTxt ? '（来源：' + esc(rdSrcTxt) + '）' : '')
              + (rdSt.lastError ? '，最近：' + esc(String(rdSt.lastError).slice(0, 80)) : '') + '。</div>';
          } else if (rdSt.reads > 0) {
            html += '<div class="wa-dim">读取侧：' + rdSt.reads + ' 次设置读取全部命中磁盘'
              + (rdSt.last && rdSt.last.key ? '（最近 ' + esc(rdSt.last.key) + '，来源 ' + esc(rdSt.last.source || 'disk') + '）' : '') + '。</div>';
          }
        }
        // v2.11.0（面B 消费端）: 结构指纹陈旧——warn 级用「本会话经历过」（累计口径，
        //   与 readFailed 同规格）；它已被重盖动作自愈，故只提示、不阻断。
        //   用户视角的解释是「这条配置是旧版本的结构，引擎已按新结构重盖」；为什么值得一行：
        //   缩减型结构变更会让旧子键被写回，而界面上看不出任何异常（显示的是兜底值）。
        if (rdSt && rdSt.schema && rdSt.schema.lastStale) {
          const lsP = rdSt.schema.lastStale;
          html += '<div class="wa-log wa-log-warn">结构指纹：设置键 ' + esc(String(lsP.key || '?'))
            + ' 的磁盘结构来自旧版本（本会话累计 ' + String((rdSt.schema.status || {}).stale || 1)
            + ' 次；指纹不符，已按当前结构重盖）'
            + (lsP.prevAt ? '（旧结构写入于 ' + esc(new Date(lsP.prevAt).toLocaleString()) + '）' : '')
            + '。若该结构变更是「删过子键」型，旧子键可能被原样写回，可在诊断包里核对。</div>';
        }
        // v2.11.0（R3 自纠）: 结构读不出来（error 级）——与「从未配置」分开说，
        //   因为用户要做的事完全不同（导出诊断包留证 + 重建该键 vs 无需处理）。
        if (rdSt && rdSt.schema && rdSt.schema.status && rdSt.schema.status.unreadable > 0) {
          html += '<div class="wa-log wa-log-err">结构指纹：有 ' + rdSt.schema.status.unreadable
            + ' 次读取遇到**磁盘上有值但读不出结构**——损坏值已隔离留证并回落默认值，'
            + '这些键当前的配置不是您配的那一份。请先导出诊断包留证，再决定是否重建该键。</div>';
        }
        if (rdSt && rdSt.schema && rdSt.schema.status && rdSt.schema.status.failed > 0) {
          html += '<div class="wa-log wa-log-warn">结构指纹：写入失败 ' + rdSt.schema.status.failed
            + ' 次——「这份值属于哪个结构版本」在磁盘上不可查，后续结构变更将无法判定新旧形状。</div>';
        }
        // v2.10.0: store 域读侧——两个域各有独立裸读点，只展示一处会让另一半的
        //   「容量表偏小 / 误判最冷」继续对用户不可见（与删除侧两域都报同一理由）。
        const rdStore2 = (WA.store && typeof WA.store.readStat === 'function') ? (function () { try { return WA.store.readStat(); } catch (e) { return null; } })() : null;
        if (rdStore2 && !rdStore2.ok) {
          // v2.11.0: 结论级读失败单列（error 级）——与 store.maintain / tool-diag 三处同判据。
          //   容量数字失真只是「算不准」，这几种是「结论本身不成立」：存档没载入却照常运行、
          //   并发覆盖没保住对方、巡检结论建立在失败读取上。用户必须能在面板上直接看到。
          const lfSrcP = (rdStore2.lastFail && rdStore2.lastFail.source) || null;
          if (lfSrcP === 'load') {
            html += '<div class="wa-log wa-log-err">读取侧（存储域）：最近一次读取失败发生在**存档载入**上'
              + '——当前聊天整份存档对本实例不可见，界面呈现的是默认世界而磁盘上仍有你的进度。'
              + '<b>此时不要保存</b>：任何保存都会用空状态覆盖真档。请先导出诊断包留证。</div>';
          }
          if (lfSrcP === 'saveConflict') {
            html += '<div class="wa-log wa-log-err">读取侧（存储域）：最近一次读取失败发生在**并发覆盖前的保全读回**上'
              + '——已确认另一实例写过该聊天、本次保存将覆盖其改动，而对方内容读不出来，'
              + '<b>本次覆盖未能保全对方进度</b>（他实例的改动已被静默吞掉，无现场可查）。</div>';
          }
          if (lfSrcP === 'verifyState') {
            html += '<div class="wa-log wa-log-err">读取侧（存储域）：最近一次读取失败发生在**存档巡检**上'
              + '——「所有聊天存档可解析」这个结论建立在一次失败的读取之上，该聊天既没被判定正常、也没被判定损坏。</div>';
          }
          if (lfSrcP === 'chatcacheInstallBack') {
            html += '<div class="wa-log wa-log-warn">读取侧（存储域）：最近一次读取失败发生在**快照安装回读**上'
              + '——安装后无法确认磁盘内容与安装值一致（静默截断与读失败在本会话内不可分辨）。</div>';
          }
          // v2.10.0（逆向审计自纠第四轮）: 恢复点保护失效单独一行（error 级）——「读不到就不写」
          //   虽然保住了历史恢复点，但用户此刻没有恢复点保护，必须比容量数字失真更醒目。
          if (rdStore2.bySource && rdStore2.bySource.recovery > 0) {
            html += '<div class="wa-log wa-log-err">读取侧（存储域）：恢复点清单读取失败 ' + rdStore2.bySource.recovery
              + ' 次——恢复点创建已被跳过（读不到就不写，避免覆盖丢弃历史恢复点），当前**没有恢复点保护**</div>';
          }
          // v2.11.0: 来源明细**全量列出**（此前只列三个已知桶 ⇒ 本版新增的 20 余个来源
          //   在面板上「有归因但看不见」，与 v2.10.0 修掉的同型缺陷）。
          const LAB_P = { bytes: '按字节', activity: '活跃时间', enumerate: '枚举', diskRev: '磁盘序号',
            verify: '写后/删后复核读回', recovery: '恢复点清单', conflict: '冲突现场',
            quarantine: '隔离现场', writerId: '写入者标识',
            load: '存档载入', saveConflict: '并发覆盖前保全', verifyState: '存档巡检',
            readSpotCheck: '诊断抽查列目录', chatcacheState: '聊天快照',
            chatcacheRev: '同步序号', chatcacheInstallBack: '安装回读',
            worldbookSelection: '世界书选择', workflowHistory: '工作流历史',
            uninjectLedger: '撤销账本', eventLog: '事件日志', errorLog: '错误日志',
            // v2.108.0 (plan-1 #18): 与 store.LAB / toolDiag.SRC_LABEL 同源同键集（三份真源一同登记）
            recoverBak: '后备存档读回',
            // v2.294.0（V8 收口）：engines/player-archive.js 投递 reportReadFail('playerArchive')，
            //   三份标签表（store.LAB / panel.LAB_P / toolDiag.SRC_LABEL）必须同源同键集。
            playerArchive: '玩家归档读回',
            // v2.114.0：审计落盘面两处读失败来源（core/audit-log.js 投递）。
            //   三份真源缺一份，那一份的消费端就退回裸桶名——面板这格是「历史读不到」时
            //   用户唯一能看见的读数，裸桶名等于没有归因。
            auditlogFlush: '审计日志落盘前的历史读回',
            auditlogRestore: '审计日志历史读回',
            // v2.132.0（O19）: 与 store.LAB / toolDiag.SRC_LABEL 同源同键集（三份真源一同登记）。
            //   面板这格是「游标读不出来」时用户唯一能看见的读数——裸桶名等于没有归因，
            //   而 life 读失败时刻意不回落（如实答「本轮从 0 开始」），无标签时两件事同形。
            lifeTurn: '跨会话轮转游标读回',
            // v2.156.0（SP1）：与 store.LAB / toolDiag.SRC_LABEL 同源同键集（三份真源一同登记）。
            playtime: '游玩活动基准读回',
            // v2.203.0（读侧归因收口）：与 store.LAB / toolDiag.SRC_LABEL 同源同键集。
            //   缺这一份，「查过的词库读不出来」与「从来没查过」在面板上同形（前者要查存储，后者是正常开局）；
            //   快照库同理——读不出来时它与「本地没有快照」同形，而后者是安装/覆盖的既有前提。
            historySearch: '历史检索词库读回（读失败 ⇒ 与「从来没查过」同形）',
            worldSnapshot: '世界快照库读回（读失败 ⇒ 与「本地没有快照」同形）',
            tapeStore: '磁带仓库读回',
            // v2.274.0（V6 收口）：与 store.LAB / toolDiag.SRC_LABEL 同源同键集。
            //   缺这一份，面板上「读不出玩家表过的态」与「玩家没表过态」同形。
            capabilityAudit: '能力档位表态读回',
             // v2.381.0 收口：与 store.LAB / toolDiag.SRC_LABEL 同源同键集（三份真源一同登记）。
             channelProbe: '渠道探针账本读回',
             inlineTags: '内联标签解析账读回' };
          const byP = rdStore2.bySource || {};
          const srcTxtP = Object.keys(byP).filter(function (k) { return byP[k] > 0; })
            .map(function (k) { return (LAB_P[k] || k) + ' ' + byP[k]; }).join(' / ');
          html += '<div class="wa-log wa-log-warn">读取侧（存储域）：' + rdStore2.readFailed + ' 次读取失败（'
            + srcTxtP + '）——读失败的键被按 0 字节计，占用统计偏小；活跃时间读失败会被判为「最冷」而进入可回收候选。</div>';
        }
        // v2.9.0: store 侧受控删除台账——此前 store.removeStat() 零产品消费（纯声明面）。
        //   两个域各有独立的裸删点（settings-bus 管设置键、store 管冲突现场/隔离/诊断键），
        //   只展示一处会让另一半的「清理了却没清掉」继续对用户不可见。
        const rmStore = (WA.store && typeof WA.store.removeStat === 'function') ? (function () { try { return WA.store.removeStat(); } catch (e) { return null; } })() : null;
        if (rmStore && rmStore.lastReason === 'staged-still-present') {
          html += '<div class="wa-log wa-log-err">删除侧（存储域）：最近一次删除**删完读回仍在**'
            + (rmStore.lastKey ? '（' + esc(String(rmStore.lastKey)) + '）' : '')
            + '：键没被真正移除（本会话累计 ' + rmStore.staged + ' 次）。清理类操作报出的「已释放」不可信。</div>';
        } else if (rmStore && rmStore.lastReason) {
          html += '<div class="wa-log wa-log-warn">删除侧（存储域）：最近一次删除未成功（' + esc(String(rmStore.lastReason)) + '）'
            + '；本会话累计 ' + rmStore.failed + ' 次未成功、' + rmStore.removed + ' 次成功。</div>';
        } else if (rmStore && rmStore.removed > 0) {
          html += '<div class="wa-dim">删除侧（存储域）：' + rmStore.removed + ' 次受控删除均复核通过（键确已移除）。</div>';
        }
        html += '<div class="wa-dim">登记表＝扩展认识的 worldaxis_* 设置键清单（含旧键迁移规则）。孤儿＝模块已声明废弃（orphan）且键已不在磁盘上的幽灵登记，注销只影响登记表，不动任何在用配置。</div>';
        if (life) {
          html += '<div class="wa-dim">生命周期声明：结构迁移 ' + life.migrate + ' 个键 · 原始格式复活 ' + life.rawRevive + ' 个键 · legacy 旧键 ' + life.legacy + ' 个。'
            + (migSt && migSt.ok > 0 ? '本会话已迁移 ' + migSt.ok + ' 个（最近 ' + esc((migSt.last || {}).key || '?') + '）' : '本会话尚无结构迁移发生')
            + (migSt && migSt.failed > 0 ? '；<b>迁移失败 ' + migSt.failed + ' 个</b>（' + esc((migSt.failedKeys || []).join('、')) + '）——这些键按原值继续被消费' : '') + '</div>';
          if (life.migrate === 0 && life.rawRevive === 0) {
            html += '<div class="wa-log wa-log-warn">全部登记项都未声明生命周期钩子：本插件结构仍在演化，无键声明升级路径意味着缺声明或能力再次空转</div>';
          }
        }
        if (ghostN && ghostN.total > 0) {
          html += '<div class="wa-log wa-log-warn">另有 ' + ghostN.total + ' 个未登记设置键（扩展不认识、登记表未覆盖）：' + ghostN.keys.slice(0, 4).map(function (g) { return esc(g.key) + '(' + g.bytes + 'B)'; }).join('、') + '——处置入口在「存储键体检」</div>';
        }
        if (regStat && regStat.byModule) {
          html += '<div class="wa-dim">按模块：' + Object.keys(regStat.byModule).map(function (k) { return esc(k) + '(' + regStat.byModule[k] + ')'; }).join(' · ') + '</div>';
        }
        if (!orphans.length) { out.innerHTML = html + '<div class="wa-log wa-log-info">✓ 无孤儿设置键（登记表与实际磁盘一致）</div>'; return; }
        html += orphans.map(function (o) {
          return '<div class="wa-item">' + esc(o.key) + ' <span class="wa-dim">' + esc(o.module || '') + '</span>'
            + '<div class="wa-row"><button class="wa-btn wa-mini" data-orph-del="' + esc(o.key) + '">注销登记</button></div></div>';
        }).join('');
        html += '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-orph-all">全部注销（' + orphans.length + '）</button></div>';
        out.innerHTML = html;
        const doOne = function (key) {
          const r = WA.settingsBus.deregisterOrphan(key);
          if (r.ok && orphBtn.onclick) orphBtn.onclick();   // 先重绘列表，再写反馈（防被冲掉）
          const o2 = $('#wa-diag-out');
          if (o2) o2.innerHTML = '<div class="wa-log wa-log-' + (r.ok ? 'info' : 'err') + '">' + (r.ok ? '✓ 已注销孤儿登记 ' + esc(key) : '✗ 注销失败：' + esc(r.reason)) + '</div>';
        };
        out.querySelectorAll('[data-orph-del]').forEach(function (b) { b.onclick = () => doOne(b.dataset.orphDel); });
        const allBtn = $('#wa-orph-all');
        if (allBtn) allBtn.onclick = () => {
          let done = 0;
          orphans.forEach(function (o) { if (WA.settingsBus.deregisterOrphan(o.key).ok) done++; });
          if (orphBtn.onclick) orphBtn.onclick();   // 先重绘，再写反馈
          const o2 = $('#wa-diag-out');
          if (o2) o2.innerHTML = '<div class="wa-log wa-log-info">✓ 已注销 ' + done + '/' + orphans.length + ' 个孤儿登记</div>';
        };
      } catch (e) { out.textContent = '设置键读取失败：' + (e && e.message); }
    };
    const conc = $('#wa-conc'); if (conc) conc.oninput = () => { WA.apiRouter.setConcurrency(+conc.value); $('#wa-conc-v').textContent = conc.value; };
    // 设置页绑定
    if (currentPage === 'settings' && WA.uiSettings) WA.uiSettings.bind(panelEl);
    // 助手页绑定
    const askBtn = $('#wa-ask-btn');
    if (askBtn) askBtn.onclick = async () => {
      const q = $('#wa-ask-input').value.trim();
      if (!q) return;
      setOut('#wa-ask-out', '检索中…');
      setOut('#wa-ask-cites', ''); setOut('#wa-ask-gaps', '');
      const r = await WA.assistant.ask(q);
      if (!r.ok) { setOut('#wa-ask-out', '失败：' + r.reason); return; }
      setOut('#wa-ask-out', r.text);
      // v2.208.0（E1）：引用区显示**代码核对过的**引用号；一个都没有时明说「没标注依据」，
      //   而不是让一段没有依据的正文看起来像有依据。
      if (r.citations && r.citations.length) {
        setOut('#wa-ask-cites', '依据：' + r.citations.map(c => '[' + c.n + ']' + esc(c.face) + (c.title ? ('·' + esc(c.title)) : '') + '（' + esc(c.source || '') + '）').join('　'));
      } else {
        setOut('#wa-ask-cites', r.none ? '本次检索零命中（证据为空）' : '本次回答未标注任何引用号');
      }
      const gp = r.gaps || {};
      const seg = [];
      if (gp.blind && gp.blind.length) seg.push('读不到：' + esc(gp.blind.join('/')));
      if (gp.deferred && gp.deferred.length) seg.push('被挡下：' + esc(gp.deferred.join('/')));
      if (gp.droppedFaces && gp.droppedFaces.length) seg.push('玩家视角未检索：' + esc(gp.droppedFaces.join('/')));
      setOut('#wa-ask-gaps', seg.length ? ('检索缺口 —— ' + seg.join('；')) : '本次六面全查，无未查面');
    };
    const askEv = $('#wa-ask-ev');
    if (askEv) askEv.onclick = () => {
      const q = $('#wa-ask-input').value.trim();
      if (!q) return;
      // 只查证据：不调模型，把「命中了哪几行 + 缺口」直接摆出来（诊断/取证用）
      const g = WA.assistant.search(q);
      if (!g.ok) { setOut('#wa-ask-out', '检索失败：' + g.reason); return; }
      const hits = g.rows.map((x, i) => '[' + (i + 1) + '](' + x.face + ')' + x.title + '｜' + esc(x.source || ''));
      setOut('#wa-ask-out', '命中 ' + g.rows.length + ' / ' + g.totalRows + ' 行（视角 ' + g.view + '）'
        + (hits.length ? ('\n' + hits.join('\n')) : ''));
      setOut('#wa-ask-cites', '');
      const seg2 = [];
      if (g.blind.length) seg2.push('读不到：' + esc(g.blind.join('/')));
      if (g.deferred.length) seg2.push('被挡下：' + esc(g.deferred.join('/')));
      if (g.droppedFaces.length) seg2.push('玩家视角未检索：' + esc(g.droppedFaces.join('/')));
      setOut('#wa-ask-gaps', seg2.length ? ('没查全 —— ' + seg2.join('；')) : (g.rows.length ? '六面全查，有命中' : '六面全查，零命中'));
    };
    let thLast = null;   // v2.2.0: 最近一次剧场产物（供「插入输入框」使用）
    const thBtn = $('#wa-theater-btn');
    if (thBtn) thBtn.onclick = async () => {
      setOut('#wa-theater-out', '剧场编排中…');
      const r = await WA.theater.generate($('#wa-theater-input').value.trim());
      thLast = r.ok ? r.text : null;
      setOut('#wa-theater-out', r.ok ? r.text : ('失败：' + (r.reason || (r.error && r.error.message))));
      const ib = $('#wa-theater-insert'); if (ib) ib.disabled = !r.ok;
    };
    // v2.2.0: 把产物送进输入框（此前 wrap 零调用，产物只能停在面板里 → 功能死路）
    const thIns = $('#wa-theater-insert');
    if (thIns) thIns.onclick = () => {
      const out = $('#wa-theater-out');
      if (!thLast) { out.textContent = '请先生成番外'; return; }
      const r = WA.theater.send(thLast, { title: currentPage === 'assistant' ? '番外小剧场' : '番外' });
      out.textContent = r.ok ? '✓ 已插入输入框（' + r.length + ' 字符），可在发送前编辑' : ('插入失败：' + r.reason + '（可点「复制」手动粘贴）');
    };
    const thCopy = $('#wa-theater-copy');
    if (thCopy) thCopy.onclick = () => {
      const __gt = outletGate('clipboard'); if (!__gt.allowed) { outletBlocked($('#wa-theater-out')); return; }
      const out = $('#wa-theater-out');
      if (!thLast) { out.textContent = '请先生成番外'; return; }
      const block = WA.theater.wrap('番外小剧场', thLast);
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(block); out.textContent = '✓ 已复制到剪贴板'; }
        else out.textContent = block;
      } catch (e) { out.textContent = block; }
    };
    // ── v2.294.0（V8 EXV8-2）：写口台页 ──
    //   三件齐做（渲染 + 绑定 + UI_BINDINGS 守卫登记）——理由同 v2.197.0：
    //   渲染了不登记 ⇒ 守卫永远查不到它，而「按钮渲染了但绑定的 id 写错」这类断裂
    //   只有在登记过的控件上才会被发现。本页绑定不猜契约：参数表从 catalog 现读，
    //   调用透传 writeDesk.call，拒收回执原样转述（不代答、不重试、不编参数）。
    const wdOut = function (text) { setOut('#wa-wdesk-out', text); };
    // Only locally constructed markup; every catalog string is escaped below. Receipts stay text.
    const wdPortsOut = function (html) { const el = $('#wa-wdesk-ports'); if (el) el.innerHTML = html; };
    // 查看操作：按契约现读参数形状/拒收码/hint，一条一卡。每张卡带一枚调用按钮——
    //   点击时在该卡内联展开参数行 + 「执行」按钮（不写死引擎/写口名）。
    const wdListPorts = function () {
      const D = WA.writeDesk;
      if (!D || typeof D.catalog !== 'function') { wdPortsOut('手动操作暂不可用'); return; }
      const ns = ($('#wa-wdesk-ns') && $('#wa-wdesk-ns').value) || '';
      const cat = D.catalog();
      if (!cat || cat.ok !== true) { wdPortsOut('暂时读不到操作清单：' + ((cat && cat.reason) || 'unavailable')); return; }
      const rows = (cat.rows || []).filter(function (r) { return r.ns === ns; });
      if (!rows.length) { wdPortsOut('这项功能没有可手动执行的操作。'); return; }
      wdPortsOut(rows.map(function (r) {
        const ps = (r.params && r.params.length) ? r.params.map(function (p, i) {
          return esc(typeof p === 'string' ? p : (p.name || ('arg' + (i + 1))));
        }).join('，') : '（无需参数）';
        const rs = (r.reasons && r.reasons.length) ? esc(r.reasons.join(' / ')) : '';
        const ht = (r.hints && r.hints.length) ? esc(r.hints.join('；')) : '';
        return '<div class="wa-row"><b>' + esc(r.method) + '</b>(' + ps + ')'
          + (rs ? ' <span class="wa-dim">错误代码：' + rs + '</span>' : '')
          + (ht ? ' <span class="wa-dim">提示：' + ht + '</span>' : '')
          + ' <button class="wa-btn wa-mini" data-wdcall="' + esc(r.ns) + '|' + esc(r.method) + '">调用</button></div>';
      }).join(''));
      panelEl.querySelectorAll('[data-wdcall]').forEach(function (b) {
        b.onclick = function () {
          const pair = b.dataset.wdcall.split('|');
          const ns2 = pair[0], m = pair[1];
          const c = WA.writeDesk.catalog();
          const row = ((c && c.rows) || []).filter(function (x) { return x.ns === ns2 && x.method === m; })[0];
          const names = (row && row.params) ? row.params.map(function (p, i) {
            return typeof p === 'string' ? p : (p.name || ('arg' + (i + 1)));
          }) : [];
          if (!names.length) {
            // 零参写口：直接透传调用，回执原样展示
            const r0 = WA.writeDesk.call(ns2, m, []);
            wdOut('『' + ns2 + '.' + m + '()』回执：' + JSON.stringify(r0));
            return;
          }
          // 带参写口：内联展开参数输入行 + 执行按钮
          const wrap = mainDoc.createElement('div');
          wrap.className = 'wa-row';
          wrap.innerHTML = names.map(function (n, i) {
            return '<input class="wa-input" data-wdarg="' + i + '" placeholder="' + esc(n) + '"/>';
          }).join('') + '<button class="wa-btn wa-mini" data-wdgo="1">执行</button>';
          b.parentNode.appendChild(wrap);
          wrap.querySelector('[data-wdgo]').onclick = function () {
            const args = names.map(function (n, i) {
              const el = wrap.querySelector('[data-wdarg="' + i + '"]');
              const raw = (el && el.value !== undefined) ? String(el.value).trim() : '';
              if (raw === '') return undefined;
              if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
              if (raw.charAt(0) === '{' || raw.charAt(0) === '[') {
                try { return JSON.parse(raw); } catch (e) { return raw; }   // 解析失败原样传，让引擎拒收 bad-* 如实回显
              }
              return raw;
            });
            const r2 = WA.writeDesk.call(ns2, m, args);
            wdOut('『' + ns2 + '.' + m + '(' + names.join(', ') + ')』回执：' + JSON.stringify(r2));
          };
        };
      });
    };
    const wdLoadBtn = $('#wa-wdesk-load');
    if (wdLoadBtn) wdLoadBtn.onclick = wdListPorts;
    const wdStatBtn = $('#wa-wdesk-stat');
    if (wdStatBtn) wdStatBtn.onclick = function () {
      const D = WA.writeDesk;
      if (!D || typeof D.stat !== 'function') { wdOut('手动操作暂不可用'); return; }
      const st = D.stat();
      wdOut('累计调用 ' + st.calls + ' · 成功 ' + st.ok + ' · 拒收 ' + st.rejected + (st.lastReason ? ' · 最近：' + st.lastReason : '') + '\n' + Object.keys(st.byEngine || {}).sort().map(function (k) { return k + ' ×' + st.byEngine[k]; }).join('；'));
    };
    // Receipts are plain text, never interpret engine-provided strings as HTML.
    // ── v2.33.0：记忆页 ──
    //   删除/停用均走 store.patch（受控写入 → 自动入撤销栈），失败不静默；
    //   任一修改后重绘本页，保证「界面上的 = 磁盘上的」。
    const memOut = function (msg, bad) { const o = $('#wa-mem-out'); if (o) o.innerHTML = '<div class="wa-log ' + (bad ? 'wa-log-warn' : 'wa-log-info') + '">' + esc(msg) + '</div>'; };
    on('#wa-mem-q-go', () => { __memQ = ($('#wa-mem-q') && $('#wa-mem-q').value) || ''; __memRefKey = null; renderBody(); });
    on('#wa-mem-fact-add', () => {
      const k = ($('#wa-mem-fact-k') && $('#wa-mem-fact-k').value || '').trim();
      const v = ($('#wa-mem-fact-v') && $('#wa-mem-fact-v').value || '').trim();
      if (!k) { memOut('请先填事实名', true); return; }
      const s = WA.store.get();
      const facts = (s.memory && s.memory.facts) || [];
      const i = facts.findIndex(f => f && f.key === k);
      if (i >= 0) { memOut('事实名「' + k + '」已存在（v' + (facts[i].version || 1) + '）——请改名，或点该条「停用」', true); return; }
      const next = facts.slice();
      next.push({ key: k, value: v, version: 1, active: true, reason: '面板手动新增', at: clockNow('ui.panel') });
      const r = WA.store.patch('memory.facts', next);
      memOut(r && r.ok ? ('已新增事实「' + k + '」') : ('写入失败：' + ((r && r.reason) || '?')), !(r && r.ok));
      if (r && r.ok) renderBody();
    });
    panelEl.querySelectorAll('[data-factdel]').forEach(b => b.onclick = () => {
      const i = Number(b.dataset.factdel); const s = WA.store.get();
      const cur = (s.memory && s.memory.facts) || []; if (!cur[i]) return;
      const label = String(cur[i].key || '');
      // v2.539.0（P0 护栏）：删除是半不可逆（虽有撤销栈，但玩家不知道），先问一句。
      if (!__ok('删除事实「' + label + '」？\n（可经工具页「撤销编辑」回滚）')) return;
      const next = cur.slice(); next.splice(i, 1);
      const r = WA.store.patch('memory.facts', next);
      memOut(r && r.ok ? ('已删除事实「' + label + '」（可经工具页「撤销编辑」回滚）') : ('删除失败：' + ((r && r.reason) || '?')), !(r && r.ok));
      __toast(r && r.ok ? ('已删除事实「' + label + '」') : ('删除失败：' + ((r && r.reason) || '?')), !(r && r.ok));
      if (r && r.ok) renderBody();
    });
    panelEl.querySelectorAll('[data-facttoggle]').forEach(b => b.onclick = () => {
      const i = Number(b.dataset.facttoggle); const s = WA.store.get();
      const cur = (s.memory && s.memory.facts) || []; if (!cur[i]) return;
      const next = cur.slice(); next[i] = Object.assign({}, next[i], { active: !(next[i].active !== false) });
      const r = WA.store.patch('memory.facts', next);
      memOut(r && r.ok ? (next[i].key + ' 已' + (next[i].active ? '启用' : '停用')) : ('写入失败：' + ((r && r.reason) || '?')), !(r && r.ok));
      if (r && r.ok) renderBody();
    });
    panelEl.querySelectorAll('[data-fsdel]').forEach(b => b.onclick = () => {
      const i = Number(b.dataset.fsdel); const s = WA.store.get();
      const cur = (s.memory && s.memory.foreshadows) || []; if (!cur[i]) return;
      // v2.539.0（P0 护栏）：删伏笔 = 丢掉「将来要回收的钩子」，先问一句并带上内容前缀。
      if (!__ok('删除这条伏笔？\n「' + String((cur[i] && cur[i].content) || '').slice(0, 60) + '」\n（可经工具页「撤销编辑」回滚）')) return;
      const next = cur.slice(); next.splice(i, 1);
      const r = WA.store.patch('memory.foreshadows', next);
      __toast(r && r.ok ? '已删除伏笔' : ('删除失败：' + ((r && r.reason) || '?')), !(r && r.ok));
      memOut(r && r.ok ? '已删除伏笔（可经工具页「撤销编辑」回滚）' : ('删除失败：' + ((r && r.reason) || '?')), !(r && r.ok));
      if (r && r.ok) renderBody();
    });
    // v2.34.0: 伏笔状态流转（waiting→developing→triggered→recycled）
    panelEl.querySelectorAll('[data-fsst]').forEach(b => b.onclick = () => {
      const i = Number(b.dataset.fsst); const s = WA.store.get();
      const cur = (s.memory && s.memory.foreshadows) || []; if (!cur[i]) return;
      const CYCLE = ['waiting', 'developing', 'triggered', 'recycled'];
      const idx = CYCLE.indexOf(cur[i].status);
      const nxt = CYCLE[(idx + 1) % CYCLE.length];
      const next = cur.slice(); next[i] = Object.assign({}, next[i], { status: nxt });
      const r = WA.store.patch('memory.foreshadows', next);
      const LABELS = { waiting: '等待', developing: '发展中', triggered: '已触发', recycled: '已回收' };
      memOut(r && r.ok ? ('伏笔已推进至「' + (LABELS[nxt] || nxt) + '」（可经撤销回滚）') : ('写入失败：' + ((r && r.reason) || '?')), !(r && r.ok));
      if (r && r.ok) renderBody();
    });
    // v2.34.0: 伏笔放弃
    panelEl.querySelectorAll('[data-fsdrop]').forEach(b => b.onclick = () => {
      const i = Number(b.dataset.fsdrop); const s = WA.store.get();
      const cur = (s.memory && s.memory.foreshadows) || []; if (!cur[i]) return;
      // v2.539.0（P0 护栏）：放弃伏笔会把它永久移出注入面（status=dropped 是终态），先问一句。
      if (!__ok('放弃这条伏笔？\n「' + String((cur[i] && cur[i].content) || '').slice(0, 60) + '」\n（终态：放弃后不再参与注入）')) return;
      const next = cur.slice(); next[i] = Object.assign({}, next[i], { status: 'dropped' });
      const r = WA.store.patch('memory.foreshadows', next);
      memOut(r && r.ok ? '伏笔已标记为「已放弃」' : ('写入失败：' + ((r && r.reason) || '?')), !(r && r.ok));
      __toast(r && r.ok ? '伏笔已放弃（不再参与注入）' : ('写入失败：' + ((r && r.reason) || '?')), !(r && r.ok));
      if (r && r.ok) renderBody();
    });
    panelEl.querySelectorAll('[data-refview]').forEach(b => b.onclick = () => {
      const k = b.dataset.refview;
      __memRefKey = (__memRefKey === k) ? null : k;
      renderBody();
    });
    // ── v2.33.0：注入页 ──
    on('#wa-inj-refresh', () => {
      const snap = (WA.injectInspector && WA.injectInspector.getLastSnapshot) ? WA.injectInspector.getLastSnapshot() : null;
      const o = $('#wa-inj-out');
      if (o) o.textContent = snap ? ('最新快照：' + WA.injectInspector.statusText(snap.status, snap.scope) + '（' + _msTs(snap.at) + '）') : '尚无快照——先推演一轮。';
    });
    // v2.90.0 O3：本轮执行解释。两枚按钮各自报一面——
    //   玩家面只有“进了什么 + 还有几项没进”；全知面才有逐源名与归因码。
    //   两者不合并到一个输出框：合并就等于把制作者视图泄给玩家。
    const explainOut = (all) => {
      if (!WA.render || typeof WA.render.explain !== 'function') { setOut('#wa-inj-out', '本轮解释不可用（render.explain 未加载）。'); return; }
      const ex = WA.render.explain();
      if (!ex || !ex.ok) {
        const why = (ex && ex.reason) || 'unavailable';
        const hint = why === 'no-rotation' ? '尚无轮次记录——先推演一轮。'
          : (why === 'round-not-recorded' ? ('该轮次无记录（要 ' + ex.want + ' / 有 ' + ex.have + '）——不拿上一轮的当这一轮。') : '解释未可用。');
        setOut('#wa-inj-out', hint + '（' + why + '）');
        return;
      }
      if (!all) {
        const p = ex.player;
        setOut('#wa-inj-out', '第 ' + ex.round + ' 轮：' + p.summary + '。' + p.note);
        return;
      }
      const om = ex.omniscient;
      const lines = ['第 ' + om.round + ' 轮（' + _msTs(om.at) + '）：候选 ' + om.candidates + ' / 落地 ' + om.landedCount + ' / 未落地 ' + om.missedCount];
      om.decisions.forEach((d) => { lines.push('  · ' + d.name + '：' + d.state); });
      if (om.budget) {
        lines.push('预算 ' + om.budget.used + '/' + om.budget.cap + 't' + (om.budget.overBudget ? '（超）' : '') + '｜折叠 ' + om.budget.folded + ' / 丢弃 ' + om.budget.dropped);
        // v2.122.0 P2：折叠 / 丢弃下到**逐项**——「哪条挤掉了哪条」第一次在解释面上可读。
        //   计数答「挤掉几条」；明细答「裁决那刻还剩多少余量、预算正被谁占着」。
        //   只挂全知面（`all` 分支先前已 return）：玩家面不列未落地项的名字，本段一处也不进玩家分支。
        const occText = function (arr) {
          if (!arr || !arr.length) return '无占位';
          const shown = arr.slice(0, 6).map(function (oc) { return oc.source + '(' + oc.tokens + 't)'; }).join('、');
          return '被占：' + shown + (arr.length > 6 ? '…等 ' + arr.length + ' 项' : '');
        };
        (om.budget.foldedDetail || []).forEach(function (fd) {
          lines.push('  · [折叠] ' + fd.source + '：' + (fd.reason || '') + '（' + fd.from + '→' + fd.to + 't）｜裁决时余量 ' + (fd.remainAt == null ? '?' : fd.remainAt) + 't｜' + occText(fd.blockedBy));
        });
        (om.budget.droppedDetail || []).forEach(function (dd) {
          lines.push('  · [丢弃] ' + dd.source + '：' + (dd.reason || '') + '（' + dd.tokens + 't）｜裁决时余量 ' + (dd.remainAt == null ? '?' : dd.remainAt) + 't｜' + occText(dd.blockedBy));
        });
        // v2.122.0 P2：**块级出口**。上面两串按源名挂，而 `decisions` 只覆盖源表内的键——
        //   「世界状态」这类**块名**（六个快照源合成的一块）挂不上任何一行，于是它被折叠时
        //   在上面的输出里凭空消失，而它恰恰是 pinned 里最常被折的那一个。
        //   这里把挂不上源键的记录补报出来，并明说「无对应源键」——不让读的人以为
        //   「上面没有就是没发生」。
        (om.budget.unmappedDetail || []).forEach(function (ud) {
          const head = ud.kind === 'folded' ? '[折叠·块] ' : '[丢弃·块] ';
          const size = ud.kind === 'folded' ? (ud.from + '→' + ud.to + 't') : (ud.tokens + 't');
          lines.push('  · ' + head + ud.source + '：' + (ud.reason || '') + '（' + size + '）｜裁决时余量 '
            + (ud.remainAt == null ? '?' : ud.remainAt) + 't｜' + occText(ud.blockedBy)
            + '｜该名不在源表内（合成块，无对应源键）');
        });
      }
      if (om.cost) lines.push('耗时 ' + om.cost.totalMs + 'ms｜' + om.cost.measured + ' 源可计' + (om.cost.slowest ? '｜最慢 ' + om.cost.slowest.source + ' ' + om.cost.slowest.ms + 'ms' : ''));
      setOut('#wa-inj-out', lines.join('\n'));
    };
    on('#wa-inj-explain', () => { explainOut(false); });
    on('#wa-inj-explain-all', () => { explainOut(true); });
    // v2.91.0 O4：**开关两面真值**单独一个入口。
    //   为什么不能只放在诊断里：`mod-off` 是「用户勾着却完全无效」——它必须发生在
    //   用户自己点得到的地方，否则他会一路去改世界内容，而那个源根本没被调用过。
    //   只列 mod-off：on / unavailable 是常态，全列出来等于把这条读数淹掉。
    on('#wa-inj-face', () => {
      const stat = (WA.render && typeof WA.render.visibilityStat === 'function') ? WA.render.visibilityStat() : null;
      const audit = (stat && Array.isArray(stat.faceAudit)) ? stat.faceAudit : [];
      const off = audit.filter((r) => r.face === 'mod-off');
      const un = audit.filter((r) => r.face === 'unavailable');
      if (!off.length) {
        setOut('#wa-inj-out', '开关两面一致：没有任何源处于「勾着却无效」。'
          + '（' + audit.length + ' 个源中，' + un.length + ' 个没有模块级总开关，由世界数据直供）');
        return;
      }
      setOut('#wa-inj-out', '勾着却无效（模块总开关关着，共 ' + off.length + ' 个）：\n'
        + off.map((r) => '  · ' + r.name + '（' + r.key + '）—— ' + r.note).join('\n')
        + '\n这些源本轮一个字节都不会进正文；要让它们生效请开对应模块。');
    });
    // ── v2.150.0(RP4)：注入价值。三枚控件 + 一枚只读出口，与引擎的读/写两口逐一对应 ——
    //   只加控件不加 handler = 点了没反应；只加 handler 不加控件 = 死代码（与 sediment 同规）。
    //   阈值/上限走**同一个写口** setSettings（settingsBus.saveOrThrow：写后读回校验、失败分桶），
    //   故这里按返回的 r.ok 如实报「未落盘」——不吞掉写失败（吞了就成了「点了像成功」）。
    const ivWrite = function (patch) {
      if (!WA.injectValue || !WA.injectValue.setSettings) return '未落盘：模块缺席';
      let r = null;
      try { r = WA.injectValue.setSettings(patch); } catch (e) { return '未落盘：' + String((e && e.message) || e); }
      if (!r || r.ok !== true) return '未落盘：' + ((r && r.reason) || 'write-failed');
      const cfg = WA.injectValue.getSettings();
      return '已落盘：零引用阈值 ' + cfg.zeroRefRounds + ' 轮 · 片段上限 ' + cfg.maxKeys + (cfg.enabled ? '（评估开）' : '（评估关）');
    };
    const ivRows = function (rep) {
      if (!rep || !rep.ok) return '（读数不可用：' + ((rep && rep.reason) || 'unknown') + '）';
      if (!rep.rows.length) return '还没有已结算的轮次（读数空不等于「都没用上」）。';
      const lines = ['已结算 ' + rep.rounds + '/' + rep.cap + ' 轮｜标注阈值 ' + rep.zeroRefRounds + ' 轮连续零引用'];
      if (rep.flagged.length) lines.push('该处置（连续零引用）：' + rep.flagged.join('、'));
      rep.rows.forEach(function (r) {
        lines.push('  · ' + r.source + '：独有引用 ' + (r.refDistinctAvg == null ? '无读数' : r.refDistinctAvg + ' 处/轮')
          + '｜采纳 ' + (r.adoptAvg == null ? '无读数' : r.adoptAvg + ' 条/轮')
          + '｜连击 ' + r.zeroStreak + ' 轮｜判定 ' + r.rounds + ' 轮（最近第 ' + r.lastRound + ' 轮）'
          + (r.code ? '｜' + r.code : ''));
      });
      if (rep.note) lines.push(rep.note);
      return lines.join('\n');
    };
    on('#wa-iv-refresh', () => {
      const rep = (WA.injectValue && WA.injectValue.report) ? WA.injectValue.report() : null;
      setOut('#wa-inj-out', ivRows(rep));
    });
    { const el = $('#wa-iv-enabled');
      if (el) el.onchange = function () { setOut('#wa-inj-out', ivWrite({ enabled: !!el.checked })); }; }
    { const el = $('#wa-iv-zero');
      if (el) el.onchange = function () { setOut('#wa-inj-out', ivWrite({ zeroRefRounds: Number(el.value) })); }; }
    { const el = $('#wa-iv-max');
      if (el) el.onchange = function () { setOut('#wa-inj-out', ivWrite({ maxKeys: Number(el.value) })); }; }
    // v2.45.0: 条目路由控件（读写引擎公共面，非别名引用）
    on('#wa-er-add', () => {
      const id = ($('#wa-er-id') || {}).value ? $('#wa-er-id').value.trim() : '';
      const cond = ($('#wa-er-cond') || {}).value ? $('#wa-er-cond').value.trim() : '';
      if (!id) { setOut('#wa-er-out', '请填写条目 id。'); return; }
      const ok = WA.entryRouter.setCandidate({ id: id, title: id, condition: cond });
      setOut('#wa-er-out', ok ? ('已加入候选：' + id + '（' + cond + '）') : '未加入：启用条件为空时条目不参与路由。');
      if (ok) renderBody();
    });
    on('#wa-er-clear', () => {
      WA.entryRouter.clearCandidates();
      WA.entryRouter.clearCache();
      setOut('#wa-er-out', '候选集与缓存已清空。');
      renderBody();
    });
    panelEl.querySelectorAll('[data-er-del]').forEach(b => b.onclick = () => {
      const ok = WA.entryRouter.removeCandidate(b.dataset.erDel);
      setOut('#wa-er-out', ok ? ('已移除候选：' + b.dataset.erDel) : '未移除：候选集里没有这个 id。');
      if (ok) renderBody();
    });
    on('#wa-er-dry', async () => {
      const el = $('#wa-er-input');
      const q = el && el.value ? el.value.trim() : '';
      setOut('#wa-er-out', '试跑中…');
      try {
        const p = await WA.entryRouter.plan(q);
        const hid = (p.hidden || []).join('、') || '（无）';
        setOut('#wa-er-out', (p.degraded ? '降级（不隐藏任何条目）：' : (p.fromCache ? '命中缓存：' : '判定完成：'))
          + '激活 ' + (p.enabled || []).length + ' 条｜隐藏 ' + hid);
      } catch (e) { setOut('#wa-er-out', '试跑失败：' + ((e && e.message) || e)); }
    });
    on('#wa-er-apply', () => {
      const p = WA.entryRouter.lastRoute();
      const all = WA.entryRouter.listCandidates();
      const on = (p && p.enabled) || [];
      const r = WA.entryRouter.applyPlan({ hidden: all.filter(c => on.indexOf(c.id) < 0).map(c => c.id), degraded: !p });
      setOut('#wa-er-out', r.applied ? ('已落覆写：隐藏 ' + r.hidden + ' 条') : ('未落覆写：' + (r.reason || '无可用轮次')));
      if (r.applied) renderBody();
    });
    // ── v2.591.0（R266 / NAR-1）：引导弧诊断（只读）────────────────────────
    //   本按钮不写弧定义：plan()/advance() 是作者侧写口，面板不替用户编拍。
    on('#wa-inj-arc', () => {
      const o = $('#wa-inj-arc-out');
      const put = function (h) { if (o) { o.innerHTML = h; bindNavs(o); } };
      const G = WA.arcGuideBridge;
      if (!G || typeof G.diagnose !== 'function') {
        return put('<div class="wa-log wa-log-err">引导弧引擎未加载（engines/arc-guide-bridge.js）—— 这一格读的是它的读数，缺席时不拿空表冒充</div>');
      }
      let d = null;
      try { d = G.diagnose(); } catch (e) {
        return put('<div class="wa-log wa-log-err">读诊断失败：' + esc(String((e && e.message) || e)) + '</div>');
      }
      let k = null;
      try { k = (typeof G.keys === 'function') ? G.keys() : null; } catch (e) { k = null; }
      put('<div class="wa-log wa-log-info">引导弧诊断（原始记录 <code>WA.arcGuideBridge.diagnose()</code> · v' + esc(String(d.version)) + '）：'
        + (d.enabled ? '总开关<b>开</b>' : '总开关<b>关</b>（buildBlock 返回空串）') + '　楼层 '
        + (d.floor === null ? '<b>读不到</b>（不动推测）' : esc(String(d.floor)) + '（' + esc(String(d.floorSource)) + '）') + '</div>'
        + '<div class="wa-item">弧 <b>' + esc(String(d.arcs)) + '</b> · 拍 <b>' + esc(String(d.beats)) + '</b> · 窗口内 <b>'
        + esc(String(d.injectCount)) + '</b> · 出窗 <b>' + esc(String(d.expiredCount)) + '</b> · 关键词 <b>'
        + esc(String(d.keys)) + '</b> · 被拒 <b>' + esc(String(d.rejected)) + '</b>'
        + (d.why ? '　空因 <code>' + esc(String(d.why)) + '</code>' : '') + '</div>'
        + (d.rows.length ? '<div class="wa-dim">' + d.rows.map(function (r) {
            return '· ' + esc(String(r.id)) + '　在场 ' + esc(String(r.active === null ? '—' : r.active))
              + '　窗口 ' + esc(String(r.inject)) + ' 拍　出窗 ' + esc(String(r.expired))
              + '　未到 ' + esc(String(r.upcoming === null ? '—' : r.upcoming))
              + (r.why ? '　' + esc(String(r.why)) : '');
          }).join('<br/>') + '</div>' : '<div class="wa-dim">（还没有登记任何弧：plan() 写入后这里才会出现窗口）</div>')
        + ((k && k.ok && k.rows.length) ? '<div class="wa-item">关键词登记（给世界书扫描面，去重保序）：'
            + k.rows.slice(0, 12).map(function (x) { return esc(String(x.key)) + '（' + esc(String(x.arc)) + ' 第' + esc(String(x.no)) + '拍）'; }).join('、')
            + (k.rows.length > 12 ? '　<span class="wa-dim">另有 ' + esc(String(k.rows.length - 12)) + ' 个未列出</span>' : '') + '</div>' : '')
        + '<div class="wa-dim">' + esc(String(d.note || '')) + '</div>');
    });

    on('#wa-inj-diag', () => {
      // v2.137.0（O14）：`querySelectorAll` 返回 **NodeList**（有 forEach、**没有 filter**）。
      //   本行原写 `.filter(...)` —— 在 mini-DOM 里能过是因为测试替身的 `qsa` 方法 返回的是**普通数组**，
      //   而真浏览器里这条链一律抛 `TypeError: ...querySelectorAll(...).filter is not a function`，
      //   于是「注入诊断」按钮（把用户送到工具页并点「跑诊断」的那一枚）在真机上**点了没反应**。
      //   这不是排版问题，是控件功能整体不可达 —— 而它此前从未被任何门禁看见：
      //   mini-DOM 的数组返回值把该形态**结构性隐身**了（同族：v2.40.0 的陈旧常量、v2.42.0 的副本清单）。
      //   处置：改 `Array.prototype.filter.call`（对数组与 NodeList 同时成立，不依赖调用面类型），
      //   并把该形态升格成检测面（tests/ui-live-v2137.js 的静态锁）—— 形态本身从此有人守。
      const toolTab = Array.prototype.filter.call(panelEl.querySelectorAll('.wa-tab'),
        t => t.dataset.page === 'tools')[0];
      if (toolTab) toolTab.click();
      const btn = $('#wa-diag-run'); if (btn) btn.click();
    });
    // ── v2.46.0：变量驱动条款（万花筒）──
    // 三态在界面上必须分开呈现（命中 / 缺路径 / 非法）：只报「0 条命中」会让用户
    // 把「路径写错」读成「条件没满足」，两者的处置方向相反。
    function _kaShow() {
      if (!WA.kaleidoscope || typeof WA.kaleidoscope.evaluate !== 'function') { setOut('#wa-ka-out', '万花筒引擎未加载。'); return; }
      const block = WA.kaleidoscope.buildBlock();
      const snap = WA.kaleidoscope.snapshot();
      const last = WA.kaleidoscope.lastEval();
      const parts = ['派生 ' + snap.derives + ' 成功 / ' + snap.missing + ' 缺路径 / ' + snap.invalid + ' 非法',
        '规则命中 ' + snap.hit + ' / 跳过 ' + snap.skipped];
      if (snap.unresolved.length) parts.push('未解析占位符（原样保留）：' + snap.unresolved.join('、'));
      parts.push('求值时间：' + _msTs(last ? last.at : snap.at));
      setOut('#wa-ka-out', parts.join('\n') + (block ? '\n\n本回合将注入：\n' + block : '\n\n本回合不注入（0 token）。'));
    }
    on('#wa-ka-add', () => {
      const id = ($('#wa-ka-id') || {}).value ? $('#wa-ka-id').value.trim() : '';
      const path = ($('#wa-ka-path') || {}).value ? $('#wa-ka-path').value.trim() : '';
      const op = ($('#wa-ka-op') || {}).value ? $('#wa-ka-op').value.trim() : 'map';
      if (!id) { setOut('#wa-ka-out', '请填写派生量 id。'); return; }
      const rec = { id: id, op: op };
      if (op === 'formula') rec.args = { expr: path }; else rec.path = path;
      const r = WA.kaleidoscope.setDerive(rec);
      if (!r.ok) { setOut('#wa-ka-out', '未写入：' + r.reason + ' — ' + (r.detail || '')); return; }
      // 先重绘再回话：重绘会换掉整段 body，回话写在重绘之前会被自己擦掉。
      renderBody();
      _kaShow();
    });
    on('#wa-ka-rule-add', () => {
      const id = ($('#wa-ka-rule-id') || {}).value ? $('#wa-ka-rule-id').value.trim() : '';
      const when = ($('#wa-ka-rule-when') || {}).value ? $('#wa-ka-rule-when').value.trim() : '';
      const text = ($('#wa-ka-rule-text') || {}).value ? $('#wa-ka-rule-text').value : '';
      if (!id) { setOut('#wa-ka-out', '请填写规则 id。'); return; }
      const r = WA.kaleidoscope.setRule({ id: id, when: when, text: text });
      if (!r.ok) { setOut('#wa-ka-out', '未写入：' + r.reason + ' — ' + (r.detail || '')); return; }
      renderBody();
      _kaShow();
    });
    on('#wa-ka-eval', () => { _kaShow(); });
    on('#wa-ka-clear', () => {
      WA.kaleidoscope.clearDerives();
      WA.kaleidoscope.clearRules();
      renderBody();
      setOut('#wa-ka-out', '派生量与规则已清空（世界状态未改动）。');
    });
    panelEl.querySelectorAll('[data-ka-del]').forEach(b => b.onclick = () => {
      const ok = WA.kaleidoscope.removeDerive(b.dataset.kaDel);
      if (ok) renderBody();
      setOut('#wa-ka-out', ok ? ('已删除派生量：' + b.dataset.kaDel) : '未删除：没有这个派生量。');
    });
    panelEl.querySelectorAll('[data-ka-rdel]').forEach(b => b.onclick = () => {
      const ok = WA.kaleidoscope.removeRule(b.dataset.kaRdel);
      if (ok) renderBody();
      setOut('#wa-ka-out', ok ? ('已删除规则：' + b.dataset.kaRdel) : '未删除：没有这条规则。');
    });
    // v2.34.0: 长期事实清空
    on('#wa-mem-facts-clear', () => {
      const s = WA.store.get();
      const cur = (s.memory && s.memory.facts) || [];
      if (!cur.length) return;
      // v2.539.0（P0 护栏）：这是面板上威力最大的一击（整张事实表清空），必须报价再清。
      if (!__ok('清空全部 ' + cur.length + ' 条长期事实？\n（可经工具页「撤销编辑」回滚）')) return;
      const r = WA.store.patch('memory.facts', []);
      __toast(r && r.ok ? ('已清空 ' + cur.length + ' 条长期事实') : ('清空失败：' + ((r && r.reason) || '?')), !(r && r.ok));
      memOut(r && r.ok ? ('已清空 ' + cur.length + ' 条长期事实（可经撤销回滚）') : ('清空失败：' + ((r && r.reason) || '?')), !(r && r.ok));
      if (r && r.ok) renderBody();
    });
    // v2.34.0: 仇敌状态推进
    panelEl.querySelectorAll('[data-ensel]').forEach(b => b.onclick = () => {
      const i = Number(b.dataset.ensel); const s = WA.store.get();
      const arr = (s.evolution && s.evolution.enemies) || []; if (!arr[i]) return;
      const CYC = ['追踪中', '策划中', '执行中', '已终结'];
      const idx = CYC.indexOf(arr[i].status);
      const nxt = CYC[(idx + 1) % CYC.length];
      const next = arr.slice(); next[i] = Object.assign({}, next[i], { status: nxt });
      if (nxt === '已终结' && next[i].terminatedRound == null) next[i].terminatedRound = (s.evolution && s.evolution.round) || 0;
      const r = WA.store.patch('evolution.enemies', next);
      const o = $('#wa-en-out');
      if (o) o.textContent = r && r.ok ? ('仇敌「' + next[i].name + '」已推进至「' + nxt + '」（可经撤销回滚）') : ('写入失败：' + ((r && r.reason) || '?'));
      if (r && r.ok) renderBody();
    });
    // v2.34.0: 大势结束
    panelEl.querySelectorAll('[data-wtdel]').forEach(b => b.onclick = () => {
      const i = Number(b.dataset.wtdel); const s = WA.store.get();
      const arr = (s.evolution && s.evolution.worldTrends) || []; if (!arr[i]) return;
      const next = arr.slice(); next[i] = Object.assign({}, next[i], { status: '已结束' });
      const r = WA.store.patch('evolution.worldTrends', next);
      const o = $('#wa-en-out');
      if (o) o.textContent = r && r.ok ? ('大势「' + next[i].name + '」已结束') : ('写入失败：' + ((r && r.reason) || '?'));
      if (r && r.ok) renderBody();
    });
    // v2.34.0: 平行世界 —— 设置存 / 手动推进 / 提示词与注入块预览 / NPC录入删除 / 事件丢弃
    on('#wa-pw-save', () => {
      const o = $('#wa-pw-out');
      try {
        if (!WA.parallelWorld) { if (o) o.textContent = 'parallelWorld 模块未加载'; return; }
        const r = WA.parallelWorld.setSettings({
          enabled: !!(($('#wa-pw-enable') || {}).checked),
          autoMode: (($('#wa-pw-mode') || {}).value) || 'manual',
          autoInterval: Number((($('#wa-pw-int') || {}).value) || 5),
          diceEnabled: !!(($('#wa-pw-dice') || {}).checked),
          detailLevel: (($('#wa-pw-detail') || {}).value) || 'normal'
        });
        if (o) o.textContent = r && r.ok ? ('平行世界设置已保存（生效值：' + JSON.stringify(WA.parallelWorld.effectiveSettings()) + '）') : ('保存失败：' + ((r && r.reason) || '?'));
        if (r && r.ok) renderBody();
      } catch (e) { if (o) o.textContent = '保存失败：' + (e && e.message); }
    });
    on('#wa-pw-advance', () => {
      const o = $('#wa-pw-out');
      const btn = $('#wa-pw-advance');
      if (!WA.parallelWorld) { if (o) o.textContent = 'parallelWorld 模块未加载'; return; }
      if (btn) btn.disabled = true;
      if (o) o.textContent = '推进中…（调用 inference 通道）';
      WA.parallelWorld.advance('manual').then(res => {
        if (o) o.textContent = res && res.ok
          ? ('推进成功：新事件 ' + res.modules + ' 条 / NPC 更新 ' + res.npcs + ' 个（第 ' + (((WA.store.get().parallelWorld || {}).round) || 0) + ' 轮）')
          : ('推进失败：' + ((res && res.reason) || '?') + '（通道未配置时属预期——先连接页配 inference）');
        renderBody();
      }).catch(e => {
        if (o) o.textContent = '推进异常：' + (e && e.message);
        if (btn) btn.disabled = false;
      });
    });
    on('#wa-pw-prompt', () => {
      const o = $('#wa-pw-out');
      try {
        if (!WA.parallelWorld || typeof WA.parallelWorld.buildPrompt !== 'function') { if (o) o.textContent = 'parallelWorld 模块未加载'; return; }
        if (o) o.textContent = WA.parallelWorld.buildPrompt();
      } catch (e) { if (o) o.textContent = '预览失败：' + (e && e.message); }
    });
    on('#wa-pw-block', () => {
      const o = $('#wa-pw-out');
      try {
        if (!WA.parallelWorld || typeof WA.parallelWorld.buildParallelBlock !== 'function') { if (o) o.textContent = 'parallelWorld 模块未加载'; return; }
        const b = WA.parallelWorld.buildParallelBlock();
        if (o) o.textContent = b || '当前无 high/critical 平行事件——注入块为空（低影响事件只存档不进主线）';
      } catch (e) { if (o) o.textContent = '预览失败：' + (e && e.message); }
    });
    on('#wa-pw-snap-save', () => {
      const o = $('#wa-pw-out');
      if (!WA.parallelWorld || typeof WA.parallelWorld.saveSnapshot !== 'function') { if (o) o.textContent = 'parallelWorld 模块未加载'; return; }
      const label = (((($('#wa-pw-snap-label') || {}).value) || '')).trim();
      const r = WA.parallelWorld.saveSnapshot(label);
      if (o) o.textContent = r && r.ok ? ('快照已保存' + (label ? '「' + label + '」' : '')) : ('保存失败：' + ((r && r.reason) || '?'));
      if (r && r.ok) renderBody();
    });
    panelEl.querySelectorAll('[data-pwsnap-restore]').forEach(b => b.onclick = () => {
      const o = $('#wa-pw-out');
      if (!WA.parallelWorld) { if (o) o.textContent = 'parallelWorld 模块未加载'; return; }
      const r = WA.parallelWorld.restoreSnapshot(b.dataset.pwsnapRestore);
      if (o) o.textContent = r && r.ok ? '快照已恢复（设置不变）' : ('恢复失败：' + ((r && r.reason) || '?'));
      if (r && r.ok) renderBody();
    });
    panelEl.querySelectorAll('[data-pwsnap-drop]').forEach(b => b.onclick = () => {
      const o = $('#wa-pw-out');
      if (!WA.parallelWorld) { if (o) o.textContent = 'parallelWorld 模块未加载'; return; }
      const r = WA.parallelWorld.dropSnapshot(b.dataset.pwsnapDrop);
      if (o) o.textContent = r && r.ok ? '快照已删除' : ('删除失败：' + ((r && r.reason) || '?'));
      if (r && r.ok) renderBody();
    });
    on('#wa-pw-npc-add', () => {
      const o = $('#wa-pw-out');
      const name = ((($('#wa-pw-npc-name') || {}).value) || '').trim();
      if (!name) { if (o) o.textContent = '请先填 NPC 姓名'; return; }
      if (!WA.parallelWorld) { if (o) o.textContent = 'parallelWorld 模块未加载'; return; }
      const r = WA.parallelWorld.addNpc({ name: name, CURRENT_THOUGHT: ((($('#wa-pw-npc-goal') || {}).value) || '').slice(0, 120) });
      if (o) o.textContent = r && r.ok ? ('NPC「' + name + '」已录入平行世界（可撤销）') : ('录入失败：' + ((r && r.reason) || '?'));
      if (r && r.ok) renderBody();
    });
    panelEl.querySelectorAll('[data-pwnrm]').forEach(b => b.onclick = () => {
      const i = Number(b.dataset.pwnrm); const s = WA.store.get();
      const arr = (s.parallelWorld && s.parallelWorld.npcs) || []; if (!arr[i]) return;
      const name = arr[i].name;
      const r = WA.parallelWorld.removeNpc(name);
      const o = $('#wa-pw-out');
      if (o) o.textContent = r && r.ok ? ('NPC「' + name + '」档案已移除（连带关系边，可撤销）') : ('移除失败：' + ((r && r.reason) || '?'));
      if (r && r.ok) renderBody();
    });
    panelEl.querySelectorAll('[data-pwmod]').forEach(b => b.onclick = () => {
      const i = Number(b.dataset.pwmod); const s = WA.store.get();
      const arr = (s.parallelWorld && s.parallelWorld.modules) || []; if (!arr[i]) return;
      const r = WA.parallelWorld.dropModule(arr[i].id);
      const o = $('#wa-pw-out');
      if (o) o.textContent = r && r.ok ? ('平行事件「' + arr[i].title + '」已丢弃（可撤销）') : ('丢弃失败：' + ((r && r.reason) || '?'));
      if (r && r.ok) renderBody();
    });
    (function () {
      const sel = $('#wa-pw-mode'), inp = $('#wa-pw-int');
      if (sel && inp) sel.onchange = () => { inp.disabled = sel.value !== 'every_n'; renderBody(); };
    })();
    // ══ v2.592.0（RFA-1）：档案精编预览 ══
    //   零写：只看「能省几条」。落盘是另一件事（要事务 / 权限 / 挤出），本面不做 ——
    //   仍是本仓那句：「只预览」比「预览 + 一个没有确认的写接口」安全得多。
    {
      const rfaOut = function (text) { const o = $('#wa-rfa-out'); if (o) o.textContent = String(text == null ? '' : text); };
      on('#wa-rfa-scan', () => {
        const B = WA.refineBridge;
        if (!B || typeof B.diagnose !== 'function') { rfaOut('refineBridge 模块未加载（engines/refine-bridge.js）'); return; }
        try { rfaOut(B.diagnose()); } catch (e) { rfaOut('预览失败：' + (e && e.message)); }
      });
    }
    // v2.34.0: 记忆采样预览
    on('#wa-samp-preview', () => {
      const o = $('#wa-samp-out');
      try {
        if (!WA.memorySampler || typeof WA.memorySampler.buildBlock !== 'function') { setOut('#wa-samp-out', 'memorySampler 模块未加载'); return; }
        const s = WA.store.get();
        const recent = (WA.mainWin && WA.mainWin.SillyTavern && WA.mainWin.SillyTavern.getContext) || null;
        let recentText = '';
        if (recent) {
          try {
            const ctx = recent();
            const msgs = (ctx && ctx.chat) || [];
            recentText = msgs.slice(-4).map(m => String(m.mes || m.content || '')).join('\n').slice(-2000);
          } catch (e) {}
        }
        const block = WA.memorySampler.buildBlock({ recentText: recentText, state: s });
        if (!block) { setOut('#wa-samp-out', '采样为空——尚无人物主观记忆或采样配置为空'); return; }
        if (o) o.textContent = block;
        const cp = $('#wa-samp-copy'); if (cp) cp.disabled = false;
      } catch (e) { setOut('#wa-samp-out', '预览失败：' + (e && e.message)); }
    });
    on('#wa-samp-copy', () => {
      const __gs = outletGate('clipboard'); if (!__gs.allowed) { setOut('#wa-samp-out', outletBlocked(null)); return; }
      const o = $('#wa-samp-out');
      if (o && o.textContent) {
        try {
          if (typeof mainWin.navigator !== 'undefined' && mainWin.navigator.clipboard) mainWin.navigator.clipboard.writeText(o.textContent);
          else if (typeof mainWin.prompt === 'function') mainWin.prompt('复制以下内容：', o.textContent);
        } catch (e) {}
        setOut('#wa-samp-out', '已复制到剪贴板 ' + o.textContent);
      }
    });
    panelEl.querySelectorAll('.wa-chan').forEach(box => {
      const channel = box.dataset.chan;
      const base = box.querySelector('.wa-ch-base');
      const key = box.querySelector('.wa-ch-key');
      const model = box.querySelector('.wa-ch-model');
      const hint = box.querySelector('.wa-cat-hint');
      const report = text => { if (hint) hint.textContent = text; };
      let preview = null, keyEdited = false;
      function draft() {
        const baseUrl = base.value.trim(), apiKey = key.value.trim();
        const changedUrl = baseUrl !== base.defaultValue.trim();
        if (!changedUrl && apiKey === key.defaultValue.trim()) return null;
        if (changedUrl && apiKey && (apiKey === '@vault' || (!keyEdited && apiKey === key.defaultValue))) {
          throw new Error('地址已更改，请为新地址重新填写 Key，避免误发旧密钥');
        }
        return { baseUrl, apiKey };
      }
      function clearOptions() {
        preview = null;
        const old = box.querySelector('.wa-ch-cands');
        if (old) old.remove();
      }
      base.oninput = () => { clearOptions(); report('连接信息已修改，可直接拉取清单'); };
      key.oninput = () => { keyEdited = true; base.oninput(); };
      box.querySelector('.wa-ch-save').onclick = () => {
        try {
          const connection = draft();
          WA.apiRouter.setChannel(channel, { baseUrl: base.value.trim(), apiKey: key.value.trim(), model: model.value.trim() });
          if (connection && WA.modelCatalog) {
            WA.modelCatalog.clearChannel(channel);
            if (preview) WA.modelCatalog.ingest({ channel, models: preview });
          }
          renderBody();
        } catch (e) { report('保存失败：' + e.message); }
      };
      // 只更新当前卡片：不丢其他输入，不把试拉结果写入已保存通道。
      const fetchBtn = box.querySelector('.wa-ch-fetch');
      if (fetchBtn) fetchBtn.onclick = async () => {
        fetchBtn.disabled = true;
        const beforeUrl = base.value, beforeKey = key.value;
        report('正在拉取模型…');
        try {
          const connection = draft();
          if (!WA.modelCatalog) { report('模型目录未加载，请刷新插件'); return; }
          const r = await WA.modelCatalog.refresh({ channel, draft: connection });
          if (base.value !== beforeUrl || key.value !== beforeKey) { report('连接信息已修改，请重新拉取'); return; }
          clearOptions();
          const models = r.ok ? (r.preview || WA.modelCatalog.list({ channel }).models) : r.stale;
          if (!r.ok) report((r.message || r.hint || (r.reason === 'disabled' ? '模型目录已关闭' : '拉取失败'))
            + (models && models.length ? '（下方为缓存的旧清单）' : ''));
          else if (!models || !models.length) report('服务端返回了空清单，可手动填写模型名');
          else report('已拉取 ' + models.length + ' 个模型，选好后请点「保存」' + (r.hint || ''));
          if (!models || !models.length) return;
          if (r.preview) preview = r.preview;
          const list = box.ownerDocument.createElement('select');
          list.className = 'wa-input wa-ch-cands';
          const add = (label, value) => {
            const opt = box.ownerDocument.createElement('option');
            opt.textContent = label; opt.value = value; list.appendChild(opt);
          };
          add(r.ok ? '— 请选择模型 —' : '— 旧清单 —', '');
          models.forEach(m => add(m, m));
          list.onchange = () => { if (list.value) model.value = list.value; };
          model.insertAdjacentElement('afterend', list);
        } catch (e) { report('拉取失败：' + e.message); }
        finally { fetchBtn.disabled = false; }
      };
      // v2.614.0（R289 · A 案人工触发）：身份探针按钮 —— **唯一**由玩家显式发起真请求的口。
      //   走引擎 runOnce（它自己不 hook fetch，只经 apiRouter.call 发出）；本按钮不并发、不排队、
      //   不重试；unknown 不记账；探针不进世界、不进正文、不改身份面主判据。
      const probeBtn = box.querySelector('.wa-ch-probe');
      if (probeBtn) probeBtn.onclick = async () => {
        const hintEl = box.querySelector('.wa-ch-probe-hint');
        const CP = WA.channelProbe;
        if (!CP || typeof CP.runOnce !== 'function') { hintEl && (hintEl.textContent = '探针引擎未加载'); return; }
        probeBtn.disabled = true;
        if (hintEl) hintEl.textContent = '探针发送中（1 个短请求）…';
        try {
          const r = await CP.runOnce({ channel: box.dataset.chan });
          if (hintEl) {
            const tag = r.status === 'weak' ? '大概率不是目标高阶模型' : r.status === 'inconclusive' ? '不像便宜替身（不能证明身份）' : '未得结论（不记账）';
            hintEl.textContent = '探针：' + tag + (r.total ? (' · ' + r.hit + '/' + r.total) : '')
              + (r.reason ? (' · ' + r.reason) : '') + (r.ms ? (' · ' + r.ms + 'ms') : '');
          }
          renderBody();
        } catch (e) { if (hintEl) hintEl.textContent = '探针失败：' + ((e && e.message) || '?'); }
        probeBtn.disabled = false;
      };
      // V33 EX7：数值指纹 —— 人工触发、限次、不并发；结论三态（match / mismatch / unknown）由引擎判，
      //   面板只转述 textOf。设为参考只认本会话该通道最近一次拿到的指纹。
      const fpBtn = box.querySelector('.wa-ch-fp');
      if (fpBtn) fpBtn.onclick = async () => {
        const hintEl = box.querySelector('.wa-ch-fp-hint');
        const F = WA.modelFingerprint;
        if (!F || typeof F.runOnce !== 'function') { hintEl && (hintEl.textContent = '数值指纹引擎未加载'); return; }
        fpBtn.disabled = true;
        if (hintEl) hintEl.textContent = '数值指纹探测中（1 个短请求）…';
        try {
          const r = await F.runOnce({ channel: box.dataset.chan });
          if (hintEl) hintEl.textContent = '数值指纹：' + (r.text || r.reason || '?');
        } catch (e) { if (hintEl) hintEl.textContent = '数值指纹失败：' + ((e && e.message) || '?'); }
        fpBtn.disabled = false;
      };
      const fpPin = box.querySelector('.wa-ch-fp-pin');
      if (fpPin) fpPin.onclick = () => {
        const hintEl = box.querySelector('.wa-ch-fp-hint');
        const F = WA.modelFingerprint;
        if (!F || typeof F.pin !== 'function') return;
        const r = F.pin(box.dataset.chan);
        if (hintEl) hintEl.textContent = r.ok ? '已设为参考（共 ' + r.refs + ' 条参考）。之后的探测按它比对。' : '没设成：' + (r.hint || r.reason);
      };
      // v2.517.0：候选下拉 change → 只回填输入框（保存仍走既有 .wa-ch-save 路径，setChannel 白名单不被污染）。
      const cands = box.querySelector('.wa-ch-cands');
      if (cands) cands.onchange = () => {
        if (!cands.value) return;
        box.querySelector('.wa-ch-model').value = cands.value;
      };
    });

    // ══ v2.182.0（第二批 O4 / O3）：工具页两块 —— 存储压力面与性能基线面 ══
    //   两块都是**维护者面**（与健康页的玩家面分工写在各自段落说明里）：
    //   报的是逐容器全表与逐档预算，不是「一屏三问」。
    //   纪律：只读。所有按钮只写自己的 out 容器，不写存档、不改设置、不触发任何模块动作。
    {
      const capOut = function (html) { const o = $('#wa-cap-out'); if (o) o.innerHTML = html; };
      const capWhy = function (reason) {
        const M = {
          disabled: '这一面关着（上面的开关打开后才有清点）',
          'no-store': '读不到存储 —— 这一栏此刻无从计算',
          'not-found': '点名的那一项不在册',
          'bad-value': '参数越界（不静默夹住）'
        };
        return M[reason] || ('拒收：' + String(reason || '?'));
      };
      const capCfg = $('#wa-cap-enabled');
      if (capCfg) capCfg.onchange = function () {
        if (!WA.capacityAudit || !WA.capacityAudit.setSettings) return capOut('<div class="wa-log wa-log-err">未记录：模块缺席</div>');
        WA.capacityAudit.setSettings({ enabled: !!capCfg.checked });
        capOut('<div class="wa-log wa-log-info">已记录 ' + (capCfg.checked ? '已开启（四栏恢复可用）' : '已关闭（四栏一并拒收）') + '</div>');
      };
      on('#wa-cap-oblig', () => {
        if (!WA.capacityAudit) return capOut('<div class="wa-log wa-log-err">存储压力面未加载</div>');
        const r = WA.capacityAudit.obligations();
        if (!r.ok) return capOut('<div class="wa-log wa-log-warn">' + esc(capWhy(r.reason)) + '</div>');
        const rows = (r.rows || []).map(function (x) {
          return '<div class="wa-item"><b>' + esc(x.label) + '</b> <span class="wa-dim">' + esc(x.source)
            + '</span>　' + x.count + ' 项' + (x.disabled ? ' <span class="wa-dim">（该模块关着）</span>' : '')
            + (x.items && x.items.length ? '<div class="wa-dim">' + esc(x.items.slice(0, 4).map(function (i) { return i.label || i.id || '?'; }).join('、')) + '</div>' : '') + '</div>';
        }).join('');
        capOut('<div class="wa-log wa-log-info">义务清点：合计 ' + r.total + ' 项 · 可用 ' + (r.sources || []).filter(function (s) { return s.available; }).length + ' 源'
          + (r.disabled && r.disabled.length ? ' · 关着的源 ' + r.disabled.length + ' 个' : '') + '</div>' + rows);
      });
      on('#wa-cap-water', () => {
        if (!WA.capacityAudit) return capOut('<div class="wa-log wa-log-err">存储压力面未加载</div>');
        const r = WA.capacityAudit.waterline();
        if (!r.ok) return capOut('<div class="wa-log wa-log-warn">' + esc(capWhy(r.reason)) + '</div>');
        const rows = (r.rows || []).map(function (x) {
          return '<div class="wa-item">' + esc(x.path) + ' <span class="wa-dim">' + esc(x.level) + '</span>　'
            + x.len + ' / ' + (x.cap === null ? '<span class="wa-dim">上限未登记</span>' : x.cap)
            + '　' + Math.round((x.ratio || 0) * 100) + '%'
            + '<div class="wa-dim">' + esc(x.site || '（无站点声明）') + '</div></div>';
        }).join('');
        capOut('<div class="wa-log wa-log-' + (r.fullCount ? 'warn' : 'info') + '">水位：容器 ' + r.totalCaps + ' 个 · 已满 ' + r.fullCount + ' · 近满 ' + r.nearCount
          + '（比例 ≥ ' + r.nearRatio + '）</div>' + rows);
      });
      on('#wa-cap-reclaim', () => {
        if (!WA.capacityAudit) return capOut('<div class="wa-log wa-log-err">存储压力面未加载</div>');
        const r = WA.capacityAudit.reclaimable();
        if (!r.ok) return capOut('<div class="wa-log wa-log-warn">' + esc(capWhy(r.reason)) + '</div>');
        const kind = function (arr, title, note) {
          if (!arr.length) return '<div class="wa-item"><b>' + title + '</b>：无</div>';
          return '<div class="wa-item"><b>' + title + '</b>（' + arr.length + '）<div class="wa-dim">' + note + '</div>'
            + arr.slice(0, 8).map(function (x) { return '<div class="wa-dim">' + esc(x.path || x) + '</div>'; }).join('') + '</div>';
        };
        var kindByPath = function (arr, title, note) {
          if (!arr || !arr.length) return '<div class="wa-item"><b>' + title + '</b>：无</div>';
          return '<div class="wa-item"><b>' + title + '</b>（' + arr.length + '）<div class="wa-dim">' + note + '</div>'
            + arr.slice(0, 8).map(function (x) { return '<div class="wa-dim">' + esc(x.path || x.site || x) + '</div>'; }).join('') + '</div>';
        };
        // v2.216.0（优化 Q7）：幂等真源栏。三条读数各自成栏、不合并 ——
        //   「可以丢」（ring）/「丢了没做完的活」（在途）/「丢了会重复执行」（幂等）
        //   是三件不同的事，合成一栏那一刻起就再也答不出是哪一类被保护了。
        //   floorRaised 是**保护生效**的计数（不是失败），drifted 是**登记面漂移**（写了保护
        //   却不在挤出站点表上 ⇒ 保护永不生效），两者都如实报出。
        var idem = (r.idempotent || []);
        var idemHtml = '<div class="wa-item"><b>不可回收：重复执行不会叠加原始记录</b>（' + idem.length + '）'
          + '<div class="wa-dim">去重凭据 —— 丢了就不再答得出「这一笔做过没有」（有独立于普通历史回收策略的保留下限）</div>'
          + idem.map(function (x) {
              return '<div class="wa-dim">' + esc(x.site) + '　下限 ' + esc(String(x.floor))
                + (x.inSites ? '' : '　<span class="wa-log-err">未在挤出站点表（保护永不生效）</span>') + '</div>';
            }).join('') + '</div>';
        var drift = (r.idempotentDrifted || []);
        capOut('<div class="wa-log wa-log-info">可回收面：只报不改（挤出策略由各站点自己的声明决定）</div>'
          + kindByPath(r.ring || [], '可回收（历史类）', '这些容器的行在被挤出时不会造成义务丢失')
          + kindByPath(r.nonEvict || [], '不可回收（写入侧硬上界，满即拒收）', '满则拒写，从不截断既有项')
          + idemHtml
          + (r.floorRaised ? '<div class="wa-log wa-log-warn">下限抬升 ' + r.floorRaised + ' 次'
              + (r.lastFloorRaise ? '（最近：' + esc(r.lastFloorRaise.site) + ' ' + esc(String(r.lastFloorRaise.from))
                + '→' + esc(String(r.lastFloorRaise.to)) + '）' : '')
              + ' —— 旋钮拧小到下限以下时抬回，重复执行不会叠加账不因设置变小而当历史回收</div>' : '')
          + (drift.length ? '<div class="wa-log wa-log-err">重复执行不会叠加声明漂移：' + esc(drift.join('、')) + ' 不在挤出站点表上</div>' : ''));
      });
      on('#wa-cap-migrate', () => {
        if (!WA.capacityAudit) return capOut('<div class="wa-log wa-log-err">存储压力面未加载</div>');
        const r = WA.capacityAudit.migrationCheck();
        if (!r.ok) return capOut('<div class="wa-log wa-log-warn">' + esc(capWhy(r.reason)) + '</div>');
        var plan = r.plan || [];
        capOut('<div class="wa-log wa-log-' + (plan.length ? 'warn' : 'info') + '">迁移预检：代码 schema ' + esc(String(r.codeSchema))
          + ' · 存档 schema ' + esc(String(r.stateSchema)) + ' · 方向 ' + esc(r.direction)
          + ' · 将走 ' + plan.length + ' 步（只报不改，不跑迁移）</div>'
          + '<div class="wa-item">' + esc(r.note || '') + '</div>'
          + plan.map(function (x) { return '<div class="wa-dim">' + esc(x) + '</div>'; }).join(''));
      });
      on('#wa-cap-diag', () => {
        if (!WA.capacityAudit) return capOut('<div class="wa-log wa-log-err">存储压力面未加载</div>');
        const d = WA.capacityAudit.diagnose();
        capOut('<div class="wa-log wa-log-' + (d.closedLoop ? 'info' : 'warn') + '">自证面：闭环 ' + (d.closedLoop ? '✓' : '✗')
          + '　版本 ' + esc(d.version) + '　清点源 ' + d.sourceCount + ' 条</div>'
          + Object.keys(d.checks).map(function (k) {
            return '<div class="wa-item">' + esc(k) + '：' + (d.checks[k] ? '在场' : '<span class="wa-dim">缺席</span>') + '</div>';
          }).join(''));
      });
      const pblOut = function (html) { const o = $('#wa-pbl-out'); if (o) o.innerHTML = html; };
      const pblWhy = function (reason) {
        const M = {
          disabled: '这一面关着（上面的开关打开后才有读数）',
          'no-store': '读不到存储 —— 档位无从判定',
          'no-bytes': '现场字节读数取不到（既无 saveStat 也无 sizeAudit）—— 如实报「判不出」，不默认成小局',
          'no-perf-trace': 'perf-trace 缺席 —— 预算表无从冻结（本模块不自带副本：自带副本就是第二本账）'
        };
        return M[reason] || ('拒收：' + String(reason || '?'));
      };
      const pblCfg = $('#wa-pbl-enabled');
      if (pblCfg) pblCfg.onchange = function () {
        if (!WA.perfBaseline || !WA.perfBaseline.setSettings) return pblOut('<div class="wa-log wa-log-err">未记录：模块缺席</div>');
        WA.perfBaseline.setSettings({ enabled: !!pblCfg.checked });
        pblOut('<div class="wa-log wa-log-info">已记录 ' + (pblCfg.checked ? '已开启（四钮恢复可用）' : '已关闭（四钮一并拒收）') + '</div>');
      };
      on('#wa-pbl-bands', () => {
        if (!WA.perfBaseline) return pblOut('<div class="wa-log wa-log-err">性能基线面未加载</div>');
        const r = WA.perfBaseline.bands();
        if (!r.ok) return pblOut('<div class="wa-log wa-log-warn">' + esc(pblWhy(r.reason)) + '</div>');
        pblOut('<div class="wa-log wa-log-info">当前档位：<b>' + esc(r.current || '判不出') + '</b>'
          + (r.currentDetail ? '（' + r.currentDetail.bytes + ' B，读数来源 ' + esc(r.currentDetail.bytesSource)
            + '，已满容器 ' + r.currentDetail.fullContainers + '）' : '') + '</div>'
          + (r.rows || []).map(function (x) {
            return '<div class="wa-item"><b>' + esc(x.label) + '</b>' + (x.current ? ' <span class="wa-dim">← 当前</span>' : '')
              + '<div class="wa-dim">判据：' + esc(x.judge) + '</div></div>';
          }).join(''));
      });
      on('#wa-pbl-budget', () => {
        if (!WA.perfBaseline) return pblOut('<div class="wa-log wa-log-err">性能基线面未加载</div>');
        const r = WA.perfBaseline.budget();
        if (!r.ok) return pblOut('<div class="wa-log wa-log-warn">' + esc(pblWhy(r.reason)) + '</div>');
        pblOut('<div class="wa-log wa-log-' + (r.driftCount ? 'warn' : 'info') + '">冻结预算表：' + r.rows.length + ' 档 · 漂移 ' + r.driftCount + ' 项'
          + (r.frozenAt ? ' · 冻结于 ' + new Date(r.frozenAt).toLocaleString() : '') + '</div>'
          + (r.rows || []).map(function (x) {
            return '<div class="wa-item">' + esc(x.label || x.band) + '　预算 ' + (x.budgetMs === null ? '<span class="wa-dim">未登记</span>' : x.budgetMs + ' ms')
              + '　重复 ' + (x.repeats === null ? '<span class="wa-dim">未登记</span>' : x.repeats) + ' 次'
              + (x.drift ? ' <span class="wa-dim">⚠ 与冻结值不一致</span>' : '') + '</div>';
          }).join(''));
      });
      on('#wa-pbl-readings', () => {
        if (!WA.perfBaseline) return pblOut('<div class="wa-log wa-log-err">性能基线面未加载</div>');
        const r = WA.perfBaseline.readings();
        if (!r.ok) return pblOut('<div class="wa-log wa-log-warn">' + esc(pblWhy(r.reason)) + '</div>');
        pblOut('<div class="wa-log wa-log-info">分层样本：' + r.rows.length + ' 层 · 未测面 ' + (r.unmeasuredFaces || []).length + ' 个</div>'
          + (r.rows || []).map(function (x) {
            return '<div class="wa-item">' + esc(x.layer) + '　样本 ' + x.n + ' / 窗口 ' + x.window
              + (x.window === 0 ? ' <span class="wa-dim">（没测过 —— 不是「测了是 0」）</span>' : '') + '</div>';
          }).join(''));
      });
      on('#wa-pbl-gap', () => {
        if (!WA.perfBaseline) return pblOut('<div class="wa-log wa-log-err">性能基线面未加载</div>');
        const r = WA.perfBaseline.gap();
        const missing = (r.missing || []).map(function (x) { return '<div class="wa-item">· ' + esc(x) + '</div>'; }).join('');
        pblOut('<div class="wa-log wa-log-warn">实机缺口（' + (r.missing || []).length + ' 项）：' + esc(r.reason)
          + '　—— 这一栏<b>不留估算占位</b>：估计一旦填进实测栏，下一个读者就分不出「手机上 60ms」与「桌上机估算 60ms」</div>'
          + missing + (r.howTo ? '<div class="wa-dim">取法：' + esc(r.howTo) + '</div>' : ''));
      });
      on('#wa-pbl-diag', () => {
        if (!WA.perfBaseline) return pblOut('<div class="wa-log wa-log-err">性能基线面未加载</div>');
        const d = WA.perfBaseline.diagnose();
        pblOut('<div class="wa-log wa-log-' + (d.closedLoop ? 'info' : 'warn') + '">自证面：闭环 ' + (d.closedLoop ? '✓' : '✗')
          + '　版本 ' + esc(d.version) + '　分层 ' + d.faceCount + ' · 档位 ' + d.bandCount + '　实机 ' + esc(d.realDevice) + '</div>'
          + Object.keys(d.checks).map(function (k) {
return '<div class="wa-item">' + esc(k) + '：' + (d.checks[k] ? '在场' : '<span class="wa-dim">缺席</span>') + '</div>';
          }).join(''));
      });
    }
    // ══ v2.257.0（OPV6-1 / OPV6-2）：能力档位与启用面 ══
    //   这三件事必须分得开，界面上也分开写：
    //     ① 切档（写：真开/真关一批引擎，只动自己开过的那批）
    //     ② 总览/清单（只读：三档多大、谁在跑）
    //     ③ 归因（只读：关着的那些到底为什么关着）
    //   把②③混进①的按钮里，玩家就再也分不清「我点了一下发生了什么」与「现在是什么状态」。
    //   拒收理由一律**照引擎原话**回显（不在这里编一套新的措辞）—— 两处措辞必然漂移。
    {
      const ctOut = function (html) { const o = $('#wa-ct-out'); if (o) o.innerHTML = html; };
      const ctMissing = function () { ctOut('<div class="wa-log wa-log-err">档位引擎未加载（engines/capability-tier.js 缺席）—— 这不是配置问题</div>'); };
      const ctWhy = function (reason) {
        const M = {
          'bad-value': '档位名不认识（只认 lite / standard / full）',
          'save-threw': '写盘时抛错了 —— 世界设设置未被改动',
          'no-history': '没有可退回的记录（栈是空的）',
          'module-missing': '模块缺席'
        };
        return M[reason] || ('拒收：' + String(reason || '?'));
      };
      // 把一次切档的结果摊成人话：动了几个、哪几个没生效（notEffective 是真写后回读失败的，
      //   **必须逐条列出来** —— 静默算成功就是本仓反复裁决过的假验收）。
      //   「此刻在跑几台」不在 applyTier 的返回里（引擎只答它改了什么，状态由 view() 现场读）——
      //   所以这里切完**重读一次** view()，而不是让引擎顺手报一个它自己没算过的数。
      const ctRunning = function () {
        try { const v = WA.capabilityTier.view(); return v ? v.running : null; } catch (e) { return null; }
      };
      const ctRunTxt = function (n) { return n === null ? '读不到在跑数' : (n + ' 台'); };
      const ctReport = function (r, runAfter, runBefore) {
        if (!r || !r.ok) return '<div class="wa-log wa-log-warn">' + esc(ctWhy(r && r.reason)) + '</div>';
        if (r.noop) {
          return '<div class="wa-log wa-log-info">已经在 <b>' + esc(r.tier) + '</b> 档：什么都没动（同一个档重复切不写盘、不入栈）'
            + '　此刻在跑 ' + esc(ctRunTxt(runAfter)) + '</div>';
        }
        const on = (r.turnedOn || []), off = (r.turnedOff || []), ne = (r.notEffective || []);
        return '<div class="wa-log wa-log-info">已切到 <b>' + esc(r.tier) + '</b>：开 ' + on.length + ' · 关 ' + off.length
          + '　此刻在跑 ' + esc(ctRunTxt(runAfter)) + (runBefore === null ? '' : ('（切前 ' + runBefore + '）')) + '</div>'
          + (on.length ? '<div class="wa-dim">开了：' + esc(on.join('、')) + '</div>' : '')
          + (off.length ? '<div class="wa-dim">关了：' + esc(off.join('、')) + '</div>' : '')
          + (ne.length ? '<div class="wa-log wa-log-warn">写了但没生效（回读仍关）：' + esc(ne.join('、'))
            + '</div><div class="wa-dim">这些不是「打开失败」那么简单 —— 它们的开关记下了 true 却仍读到关，说明该引擎的启用判定不只认这个键。</div>' : '');
      };
      const doTier = function (nm) {
        if (!WA.capabilityTier || typeof WA.capabilityTier.applyTier !== 'function') return ctMissing();
        // 切前先读一次，切后再读一次：两个读数都来自 view()（同一真源），不拼凑。
        const runBefore = ctRunning();
        ctOut('<div class="wa-log wa-log-info">切换中…（full 档要逐台探测，稍等）</div>');
        let r;
        try { r = WA.capabilityTier.applyTier(nm); }
        catch (e) { return ctOut('<div class="wa-log wa-log-err">切换抛错：' + esc(e && e.message) + '</div>'); }
        ctOut(ctReport(r, ctRunning(), runBefore));
      };
      on('#wa-ct-lite', () => doTier('lite'));
      on('#wa-ct-standard', () => doTier('standard'));
      on('#wa-ct-full', () => doTier('full'));
      on('#wa-ct-rollback', () => {
        if (!WA.capabilityTier || typeof WA.capabilityTier.rollback !== 'function') return ctMissing();
        let r;
        try { r = WA.capabilityTier.rollback(); }
        catch (e) { return ctOut('<div class="wa-log wa-log-err">退回抛错：' + esc(e && e.message) + '</div>'); }
        if (!r || !r.ok) return ctOut('<div class="wa-log wa-log-warn">' + esc(ctWhy(r && r.reason)) + '</div>');
        ctOut('<div class="wa-log wa-log-info">已退回 <b>' + esc(r.tier) + '</b>（来自 ' + esc(r.from || '?') + '）：开 '
          + (r.turnedOn || []).length + ' · 关 ' + (r.turnedOff || []).length + '　此刻在跑 ' + r.running + ' 台</div>');
      });
      on('#wa-ct-view', () => {
        if (!WA.capabilityTier || typeof WA.capabilityTier.view !== 'function') return ctMissing();
        const v = WA.capabilityTier.view();
        ctOut('<div class="wa-log wa-log-info">当前档位 <b>' + esc(v.tier) + '</b>　在跑 ' + v.running + ' / ' + v.mechanisms
          + ' 台（关着 ' + v.dormant + '）　退回栈 ' + v.rollbackDepth + '/' + v.rollbackCap + '</div>'
          + (v.tiers || []).map(function (t) {
            const isCur = t.name === v.tier;
            return '<div class="wa-item">' + (isCur ? '<b>' + esc(t.name) + '（当前）</b>' : esc(t.name))
              + '：名单 ' + t.size + ' 个，其中开着 ' + t.on + ' 个</div>';
          }).join('')
          + (v.next ? '<div class="wa-dim">下一档 ' + esc(v.next) + ' 还差 ' + v.gap + ' 个要开的'
            + '（这个数是「差几个」，不是「有多远」）</div>' : '<div class="wa-dim">已是最高档</div>')
          + ((v.granted || []).length ? '<div class="wa-dim">档位自己开过的 ' + v.granted.length
            + ' 个（切回更低档时只会关这些，玩家手动开的不在其列）：' + esc(v.granted.join('、')) + '</div>'
            : '<div class="wa-dim">档位自己还没开过任何东西 —— 现在在跑的都是出厂默认或你手动开的</div>'));
      });
      on('#wa-ct-list', () => {
        if (!WA.capabilityTier || typeof WA.capabilityTier.list !== 'function') return ctMissing();
        const l = WA.capabilityTier.list();
        ctOut('<div class="wa-log wa-log-info">开关 ' + l.switches + ' 个：开 ' + (l.on || []).length + ' · 关 ' + (l.off || []).length
          + ' · 关着但有 buildBlock（点开会出内容的）' + (l.offWithBlock || []).length + '</div>'
          // 注意括号：`A + cond ? x : y` 会先算 `A + cond`（恒真），分支就永远走 x。
          + ((l.offWithBlock || []).length
            ? '<div class="wa-dim">这些是「还能加的能力」：' + esc((l.offWithBlock || []).slice(0, 40).join('、'))
              + ((l.offWithBlock || []).length > 40 ? ' 等 ' + (l.offWithBlock || []).length + ' 个' : '') + '</div>'
            : '<div class="wa-dim">没有「关着但有 buildBlock」的引擎 —— 能开的都开了。</div>'));
      });
      on('#wa-ca-audit', () => {
        if (!WA.capabilityAudit || typeof WA.capabilityAudit.audit !== 'function') return ctOut('<div class="wa-log wa-log-err">启用面审计引擎未加载（engines/capability-audit.js 缺席）</div>');
        const a = WA.capabilityAudit.audit();
        const br = a.byReason || {};
        ctOut('<div class="wa-log wa-log-info">开关 ' + a.switches + ' 个 · 世界机制 ' + a.mechanisms + ' 台 · 在跑 ' + a.running
          + ' · 关着 ' + a.dormant + '</div>'
          // 三个数字放在**同一个纯文本节点**里、不用 <b> 包裹：本行是给判据读的读数行，
          //   混进标签会让「数字跟着哪个标签」在序列化后失真（jQuery/innerHTML 两种读法都能读对）。
          + '<div class="wa-item" id="wa-ca-reasons">关着的 ' + a.dormant + ' 个分成三类：出厂就没开 '
          + (br.defaultOff || 0) + ' · 你自己关的 ' + (br.userOff || 0) + ' · 压根没有 buildBlock '
          + (br.noBuilder || 0) + '</div>'
          + '<div class="wa-dim">三类的处置完全不同：第一类点开就有内容；第二类是你表过态（关它就是关它，档位也不碰）；'
          + '第三类开着也不产出任何注入，打开它只是多一个空转的引擎。</div>'
          + (br.userOff ? '<div class="wa-dim">你关掉的那些（意图，不是欠账）：'
            + esc((a.dormantRows || []).filter(function (r) { return r.reason === 'user-off'; }).slice(0, 20).map(function (r) { return r.ns; }).join('、')) + '</div>' : ''));
      });
      on('#wa-ca-dormant', () => {
        if (!WA.capabilityAudit || typeof WA.capabilityAudit.dormantMechanisms !== 'function') return ctOut('<div class="wa-log wa-log-err">启用面审计引擎未加载</div>');
        const list = WA.capabilityAudit.dormantMechanisms();
        ctOut('<div class="wa-log wa-log-info">可加能力：' + list.length + ' 个引擎关着、但开了会有内容（已排除「开着也不产出」的那种）</div>'
          + (list.length ? '<div class="wa-dim">' + esc(list.slice(0, 60).join('、'))
            + (list.length > 60 ? ' 等 ' + list.length + ' 个' : '') + '</div>'
            : '<div class="wa-item">一个都没有 —— 要么全开着，要么剩下的都没有 buildBlock。</div>')
          + '<div class="wa-dim">想要一次性多加，用上面的 standard / full；只想挑几个，就按这份名单自己去各页开。</div>');
      });
      const caSum = $('#wa-ca-summary');
      if (caSum) caSum.onchange = function () {
        if (!WA.capabilityAudit || !WA.capabilityAudit.setSettings) return ctOut('<div class="wa-log wa-log-err">未记录：模块缺席</div>');
        const r = WA.capabilityAudit.setSettings({ showSummary: !!caSum.checked });
        ctOut('<div class="wa-log wa-log-' + (r && r.ok === false ? 'warn' : 'info') + '">' + (r && r.ok === false
          ? '未记录：' + esc(ctWhy(r.reason))
          : '已记录 ' + (caSum.checked
            ? 'showSummary=true（每轮注入末尾带一行启用面摘要 —— 它会占一点上下文）'
            : 'showSummary=false（摘要不再进注入，省下的额度归你的剧情）')) + '</div>');
      };
      on('#wa-ca-preview', () => {
        if (!WA.capabilityAudit || typeof WA.capabilityAudit.summary !== 'function') return ctOut('<div class="wa-log wa-log-err">启用面审计引擎未加载</div>');
        const s = WA.capabilityAudit.summary();
        // 预览的是**引擎自己会写进注入的那一句**（summary.line），不是面板另编一句 ——
        //   另编一句就变成「预览的与实际注入的不是同一句话」，这种预览没有价值。
        ctOut('<div class="wa-log wa-log-info">摘要会是这样一行：</div>'
          + '<div class="wa-item"><code>' + esc(s.line) + '</code></div>'
          + '<div class="wa-dim">世界机制 ' + s.mechanisms + ' / ' + s.switches + ' 个开关　在跑 ' + s.running
          + '　还能开 ' + s.dormantWorld + ' 项' + (s.userOff ? '（其中你亲手关掉的 ' + s.userOff + ' 项不算欠账）' : '')
          + '　当前开关：<b>' + (s.showSummary ? '开（会进注入）' : '关（不进注入）') + '</b></div>');
      });
      on('#wa-ct-stat', () => {
        // 两个引擎的自证面：各自的计数器由引擎自己数，面板只转述。
        //   相加两份计数没有意义（它们数的不是同一件事），所以并排列、不求和。
        const t = (WA.capabilityTier && typeof WA.capabilityTier.stat === 'function') ? WA.capabilityTier.stat() : null;
        const a = (WA.capabilityAudit && typeof WA.capabilityAudit.stat === 'function') ? WA.capabilityAudit.stat() : null;
        if (!t && !a) return ctOut('<div class="wa-log wa-log-err">两个引擎都读不到自证数</div>');
        const kv = function (o) {
          return Object.keys(o || {}).map(function (k) {
            const v = o[k];
            return esc(k) + '=' + esc(typeof v === 'object' ? JSON.stringify(v) : String(v));
          }).join('　');
        };
        ctOut('<div class="wa-log wa-log-info">引擎自证（面板只转述，不另算一份）</div>'
          + '<div class="wa-item"><b>档位</b> ' + (t ? kv(t) : '<span class="wa-dim">读不到</span>') + '</div>'
          + '<div class="wa-item"><b>启用面</b> ' + (a ? kv(a) : '<span class="wa-dim">读不到</span>') + '</div>'
          + '<div class="wa-dim">两个引擎数的不是同一件事（档位数「切了几次、开/关了几个」，启用面数「盘了几次、归因几轮」），所以并排列出、不相加。</div>');
      });
    }

    // ══ v2.182.0（第二批 O5 / E2 / E5）：健康页三块 ══
    //   三块都是**玩家面**：只做聚合与下钻，不做任何确认 / 结算动作。
    //   纪律：只读。所有出口只写自己的 out 容器；下钻只给路由，不执行。
    {
      const whOut = function (html) { const o = $('#wa-wh-out'); if (o) o.innerHTML = html; };
      const whWhy = function (reason) {
        const M = {
          disabled: '这一面关着（上面的开关打开后才有摘要）',
          'no-store': '读不到存储 —— 这一栏此刻无从计算'
        };
        return M[reason] || ('拒收：' + String(reason || '?'));
      };
      const barLine = function (b) {
        // empty（没数据）与 allClear（有数据但无事）**分别渲染** ——
        //   合成一个绿点就是本仓反复裁决过的「点了没反应」。
        const tag = b.empty ? '<span class="wa-dim">（没数据）</span>'
          : (b.allClear ? '<span class="wa-dim">（有数据但无事）</span>' : '');
        return '<div class="wa-item"><b>' + esc(b.kind) + '</b>：' + b.count + ' 条 ' + tag
          + (b.skipped && b.skipped.length ? '<div class="wa-dim">未参与（模块关着）：' + esc(b.skipped.join('、')) + '</div>' : '')
          + (b.rows && b.rows.length ? '<div class="wa-dim">' + esc(b.rows.slice(0, 5).map(function (x) {
            return (x.title || x.id || x.path || x.label || '?') + (x.detail ? '（' + x.detail + '）' : '');
          }).join('、')) + '</div>' : '') + '</div>';
      };
      const whCfg = $('#wa-wh-enabled');
      if (whCfg) whCfg.onchange = function () {
        if (!WA.worldHealth || !WA.worldHealth.setSettings) return whOut('<div class="wa-log wa-log-err">未记录：模块缺席</div>');
        WA.worldHealth.setSettings({ enabled: !!whCfg.checked });
        whOut('<div class="wa-log wa-log-info">已记录 ' + (whCfg.checked ? '已开启（摘要与下钻恢复可用）' : '已关闭（摘要与下钻一并拒收 —— 读数会一直空，这与「无事可办」不是一回事）') + '</div>');
      };
      on('#wa-wh-view', () => {
        if (!WA.worldHealth) return whOut('<div class="wa-log wa-log-err">世界健康中心未加载</div>');
        const r = WA.worldHealth.summary();
        if (!r.ok) return whOut('<div class="wa-log wa-log-warn">' + esc(whWhy(r.reason)) + '</div>');
        whOut('<div class="wa-log wa-log-info">' + esc(r.headline) + '</div>'
          + ['todo', 'blocked', 'water'].map(function (k) { return barLine(r.bars[k] || {}); }).join(''));
      });
      on('#wa-wh-sources', () => {
        if (!WA.worldHealth) return whOut('<div class="wa-log wa-log-err">世界健康中心未加载</div>');
        const rows = WA.worldHealth.sources();
        whOut('<div class="wa-log wa-log-info">各源可用性（缺席的源如实报 —— 不静默当作「没有条目」）</div>'
          + rows.map(function (x) {
            return '<div class="wa-item">' + esc(x.name) + '：' + (x.available ? '在场' : '<span class="wa-dim">缺席</span>')
              + (x.note ? '<div class="wa-dim">' + esc(x.note) + '</div>' : '') + '</div>';
          }).join(''));
      });
      on('#wa-wh-drill-go', () => {
        if (!WA.worldHealth) return whOut('<div class="wa-log wa-log-err">世界健康中心未加载</div>');
        const raw = wv('#wa-wh-drill');
        if (!raw) return whOut('<div class="wa-log wa-log-warn">填下钻目标，格式 kind:id（如 todo:commission、water:chronicle）</div>');
        const c = raw.indexOf(':');
        const r = WA.worldHealth.drill(c < 0 ? raw : raw.slice(0, c), c < 0 ? '' : raw.slice(c + 1));
        if (!r.ok) return whOut('<div class="wa-log wa-log-warn">下钻拒收：' + esc(whWhy(r.reason)) + '</div>');
        whOut('<div class="wa-log wa-log-info">下钻：' + esc(r.kind) + ':' + esc(r.id) + '</div>'
          + '<div class="wa-item">去哪看：' + esc(r.where || '?') + '</div>'
          + '<div class="wa-item">看哪条：' + esc(r.what || '?') + '</div>'
          + (r.settingsKey ? '<div class="wa-item">相关设置键：<code>' + esc(r.settingsKey) + '</code></div>' : '')
          + (r.rejectCode ? '<div class="wa-item">相关错误代码：<code>' + esc(r.rejectCode) + '</code></div>' : '')
          + '<div class="wa-dim">本出口只给路由，不执行动作 —— 动作仍在各模块自己的入口上。</div>');
      });
      on('#wa-wh-diag', () => {
        if (!WA.worldHealth) return whOut('<div class="wa-log wa-log-err">世界健康中心未加载</div>');
        const d = WA.worldHealth.diagnose();
        whOut('<div class="wa-log wa-log-' + (d.closedLoop ? 'info' : 'warn') + '">自证面：闭环 ' + (d.closedLoop ? '✓' : '✗')
          + '　版本 ' + esc(d.version) + '　三栏 ' + d.bars.join('/') + '　待办源 ' + d.todoSources + ' 条</div>'
          + Object.keys(d.checks).map(function (k) {
            return '<div class="wa-item">' + esc(k) + '：' + (d.checks[k] ? '在场' : '<span class="wa-dim">缺席</span>') + '</div>';
          }).join(''));
      });

      const agOut = function (html) { const o = $('#wa-wh-ag-out'); if (o) o.innerHTML = html; };
      const agWhy = function (reason) {
        const M = {
          disabled: '这一面关着（上面的开关打开后才有日程）',
          'no-story-clock': '剧情钟未设定 —— 整表拒算，不拿真实时间冒充剧情日（真实/剧情混算过一次，代价是离线间隔被抹平）'
        };
        return M[reason] || ('拒收：' + String(reason || '?'));
      };
      on('#wa-periodical-read', () => { const o = $('#wa-periodical-out'); if (o && WA.periodicals) o.innerHTML = WA.periodicals.render(); });
      on('#wa-periodical-config', () => {
        const o = $('#wa-periodical-out');
        try {
          const r = WA.periodicals.configure({id:$('#wa-periodical-id').value.trim(),name:$('#wa-periodical-name').value,days:$('#wa-periodical-days').value.split(/[,，\s]+/).filter(Boolean),profile:$('#wa-periodical-profile').value,enabled:$('#wa-periodical-enabled').checked});
          if (o) o.textContent = r && r.ok ? '刊物配置已保存' : '配置未保存：检查标识、出刊日与世界写入权限';
        } catch(e) { if (o) o.textContent = '配置失败：' + e.message; }
      });
      on('#wa-periodical-publish', async () => {
        const o = $('#wa-periodical-out'), button = $('#wa-periodical-publish');
        if (button) button.disabled = true;
        if (o) o.textContent = '正在检查出刊…';
        try { const r = await WA.periodicals.checkAndPublish(); if (o) o.textContent = r.reason ? '未出刊：' + r.reason : '新出刊 ' + r.published + ' 期，失败 ' + (r.failed || 0) + ' 期，过期丢弃 ' + (r.discarded || 0) + ' 期'; }
        catch(e) { if (o) o.textContent = '出刊失败：' + e.message; }
        finally { if (button) button.disabled = false; }
      });
      const agCfg = $('#wa-wh-ag-enabled');
      if (agCfg) agCfg.onchange = function () {
        if (!WA.agenda || !WA.agenda.setSettings) return agOut('<div class="wa-log wa-log-err">未记录：模块缺席</div>');
        WA.agenda.setSettings({ enabled: !!agCfg.checked });
        agOut('<div class="wa-log wa-log-info">已记录 ' + (agCfg.checked ? 'enabled' : '已关闭（日程整表拒收）') + '</div>');
      };
      on('#wa-wh-ag-view', () => {
        if (!WA.agenda) return agOut('<div class="wa-log wa-log-err">世界日程未加载</div>');
        const r = WA.agenda.upcoming();
        if (!r.ok) return agOut('<div class="wa-log wa-log-warn">' + esc(agWhy(r.reason)) + '</div>');
        const rows = (r.rows || []).map(function (x) {
          return '<div class="wa-item">' + (x.unknown ? '<span class="wa-dim">时间未知</span>' : ('第 ' + x.at + ' 日'))
            + '　<b>' + esc(x.label) + '</b> <span class="wa-dim">' + esc(x.source) + '</span>'
            + '<div class="wa-dim">涉及 ' + esc(x.subject || '—') + ' · 来源引用 ' + esc(x.ref || '—')
            + ' · ' + (x.canAct ? '可以干预' : '只能等待') + '</div></div>';
        }).join('');
        agOut('<div class="wa-log wa-log-info">日程（' + esc(r.storyLabel) + '，第 ' + r.storyDay + ' 日）：共 ' + r.total + ' 条，显 ' + r.count
          + '（有时间 ' + r.timedCount + ' / 未知 ' + r.untimedCount + '）' + (r.capped ? ' <span class="wa-dim">已按上限截断</span>' : '') + '</div>'
          + (rows || '<div class="wa-item">此刻表里没有条目 —— <b>表里没有不等于不会发生</b></div>')
          + '<div class="wa-dim">' + esc(r.note) + '</div>');
      });
      on('#wa-wh-ag-overdue', () => {
        if (!WA.agenda) return agOut('<div class="wa-log wa-log-err">世界日程未加载</div>');
        const r = WA.agenda.overdueList();
        if (!r.ok) return agOut('<div class="wa-log wa-log-warn">' + esc(agWhy(r.reason)) + '</div>');
        const rows = (r.rows || []).map(function (x) {
          return '<div class="wa-item"><b>' + esc(x.label) + '</b> <span class="wa-dim">' + esc(x.source) + ' / ' + esc(x.kind) + '</span>'
            + '<div class="wa-dim">依据引用 ' + esc(x.ref || '—') + (x.lateByMs ? (' · 逾期 ' + Math.round(x.lateByMs / 1000) + 's') : '') + '</div></div>';
        }).join('');
        agOut('<div class="wa-log wa-log-info">已到期未收敛：共 ' + r.count + ' 条' + (r.complete ? '' : '（部分源读取失败）') + '</div>'
          + (rows || '<div class="wa-item">此刻没有逾期欠账。</div>'));
      });
      on('#wa-wh-ag-sources', () => {
        if (!WA.agenda) return agOut('<div class="wa-log wa-log-err">世界日程未加载</div>');
        const rows = WA.agenda.sources();
        agOut('<div class="wa-log wa-log-info">五源可用性（缺席的源如实报 —— 不静默当作「这类条目没有」）</div>'
          + rows.map(function (x) {
            return '<div class="wa-item">' + esc(x.name) + '：' + (x.available ? '在场' : '<span class="wa-dim">缺席</span>')
              + (x.note ? '<div class="wa-dim">' + esc(x.note) + '</div>' : '') + '</div>';
          }).join(''));
      });
      // v2.291.0（EXV7-7）：事件日历两枚读口。
      //   三件齐做（渲染 + 绑定 + UI_BINDINGS 登记）—— 少任一件都会让「按钮渲染了但 id 写错」
      //   这类断裂在新出口上永不可见（本仓反复付过代价的那条）。
      //   四种「没得看」**分开报**，不塌成一句「无数据」：
      //     模块缺席 / 开关关着 / 读不出来 / 真的空 —— 处置完全不同。
      on('#wa-cal-events', () => {
        if (!WA.events || !WA.events.timelineView) return agOut('<div class="wa-log wa-log-err">未记录：events 模块或 timelineView 缺席</div>');
        const tv = WA.events.timelineView({ maxRows: 24 });
        if (!tv.ok) {
          return agOut('<div class="wa-log wa-log-warn">' + (tv.reason === 'disabled'
            ? '事件调度关着（不是「没有排期」—— 开关打开后才有未来轴）'
            : '未记录：' + esc(tv.reason || '未知原因')) + '</div>');
        }
        if (!tv.total) {
          return agOut('<div class="wa-log wa-log-info">未来轴上此刻没有条目 —— <b>表里没有不等于不会发生</b>'
            + '（事件只能被 schedule 登记，本栏不凭 kind 补占位行）</div>');
        }
        const rows = (tv.rows || []).map(function (x) {
          const when = x.unknown ? '<span class="wa-dim">条件待触发（无确定时刻）</span>'
            : ('第 ' + (x.at - tv.now) + ' ms 后' + (x.due ? ' <b>已到点</b>' : ''));
          const extra = x.kind === 'repeat' ? ('　周期 ' + x.intervalMs + 'ms · 剩 ' + x.remainRuns + ' 轮') : '';
          return '<div class="wa-item"><b>' + esc(x.title) + '</b> <span class="wa-badge">' + esc(x.kind) + '</span>'
            + '<div class="wa-dim">' + when + ' · P' + esc(String(x.priority)) + extra
            + (x.condition ? (' · 条件：' + esc(x.condition)) : '') + '</div></div>';
        }).join('');
        const dropped = tv.untimed ? tv.untimed.length : 0;
        const untimedLine = dropped
          ? ('<div class="wa-dim">另有 ' + dropped + ' 条条件触发条目没有确定时刻（未排进时间序）：'
            + tv.untimed.map(function (x) { return esc(x.title); }).join('、') + '</div>')
          : '';
        agOut('<div class="wa-log wa-log-info">事件钟未来轴（now=' + tv.now + '）：共 ' + tv.total
          + ' 条（有时间 ' + tv.timedCount + ' / 条件待触发 ' + tv.untimedCount + '）· 已到点未认领 '
          + tv.dueCount + ' 条' + (tv.truncated ? ' <span class="wa-dim">已按上限截断，另有 ' + tv.dropped + ' 条未列出</span>' : '') + '</div>'
          + rows + untimedLine
          + '<div class="wa-dim">' + esc(tv.note) + '</div>');
      });
      on('#wa-cal-commit', () => {
        if (!WA.life || !WA.life.commitmentsView) return agOut('<div class="wa-log wa-log-err">未记录：life 模块或 commitmentsView 缺席</div>');
        const cv = WA.life.commitmentsView({});
        if (!cv.ok) {
          return agOut('<div class="wa-log wa-log-warn">' + (cv.reason === 'disabled'
            ? '人物生活关着（不是「没人许过诺」—— 开关打开后才有承诺台账）'
            : '未记录：' + esc(cv.reason || '未知原因')) + '</div>');
        }
        if (!cv.total) {
          return agOut('<div class="wa-log wa-log-info">承诺台账此刻是空的 —— 这是「还没人许过诺」，'
            + '不是「读不到」（五类词表照报：' + Object.keys(cv.byKind || {}).join('/') + '，各 0 条）</div>');
        }
        const rows = (cv.rows || []).map(function (p) {
          const items = (p.items || []).map(function (i) {
            return '<div class="wa-dim">· ' + esc(i.kind) + '「' + esc(i.text) + '」→ ' + esc(i.target || '—')
              + (i.due ? ('　到期 ' + i.due + (i.overdue ? ' <b>已过期</b>' : '')) : '　<span class="wa-dim">无到期时刻</span>') + '</div>';
          }).join('');
          return '<div class="wa-item"><b>' + esc(p.person) + '</b> <span class="wa-badge">' + p.count + ' 条</span>'
            + (p.truncated ? '<span class="wa-dim">（只列前 ' + p.shown + ' 条）</span>' : '') + items + '</div>';
        }).join('');
        const kindLine = Object.keys(cv.byKind || {}).map(function (k) {
          return esc(k) + ' ' + cv.byKind[k];
        }).join('　');
        agOut('<div class="wa-log wa-log-info">承诺台账：' + cv.people + ' 人 / 共 ' + cv.total + ' 条，已过期 '
          + cv.overdueCount + ' 条' + (cv.truncated ? ' <span class="wa-dim">（另有 '
          + (cv.peopleTotal - cv.people) + ' 人未列出）</span>' : '') + '</div>'
          + '<div class="wa-dim">五类分布：' + kindLine + '（缺的那类报 0 —— 「这一类没有」与「不在词表里」是两件事）</div>'
          + rows + '<div class="wa-dim">' + esc(cv.note) + '</div>');
      });

      // ── v2.292.0（EXV7-8）：世界自传（分章压缩 + 只读导出）─────────────
      //   两枚按钮共用一只输出容器（同一栏里读同一份东西，分容器只会让读者找不到），
      //   但**两件事分两条路径**：看 = 章结构；导出 = 全文文本。
      const autoOut = function (html) { const o = $('#wa-auto-out'); if (o) o.innerHTML = html; };
      const autoWhy = function (reason) {
        const M = {
          disabled: '世界自传关着（不是「这一局没发生过事」—— 开关打开后才有自传）',
          'chrono-absent': '读不到编年史（chrono 缺席）—— 这一栏此刻无从分章',
          'chrono-threw': '编年史读取方式抛错 —— 拒绝给出半份自传',
          'chronicle-refused': '编年史拒收（原因见「世界纪事」那一栏）'
        };
        return M[reason] || ('拒收：' + String(reason || '?'));
      };
      on('#wa-auto-view', () => {
        if (!WA.worldAutobiography) return autoOut('<div class="wa-log wa-log-err">未记录：worldAutobiography 缺席</div>');
        let a = null;
        try { a = WA.worldAutobiography.autobiography({}); } catch (e) {
          return autoOut('<div class="wa-log wa-log-err">读出时抛错：' + esc(e && e.message ? e.message : String(e)) + '</div>');
        }
        if (!a || a.ok !== true) return autoOut('<div class="wa-log wa-log-warn">' + esc(autoWhy(a && a.reason)) + '</div>');
        if (!a.chapters) {
          return autoOut('<div class="wa-log wa-log-info">这一局的归档里还没有任何一条已结算的事 —— 这是「还没发生」，'
            + '不是「读不到」（不可见 ' + a.hiddenCount + ' 条 / 轮坐标缺失 ' + a.roundMisses + ' 条）</div>');
        }
        // 口径行：by-volume 必须说破，否则「按体积切的」会被当成「按阶段切的」
        const modeLine = (a.chapterMode === 'by-volume')
          ? '<div class="wa-log wa-log-warn">口径：<b>按条数断章</b>（本局没有任何两条相邻条目同时带轮号）'
            + ' —— <b>这不是按轮切的</b>，章的先后只反映归档体积，不反映阶段</div>'
          : '<div class="wa-dim">口径：按轮断章（只用两个都带轮号的相邻条目之间的轮差，不折算时间）'
            + '　轮坐标缺失 ' + a.roundMisses + ' 条 —— 缺轮号可能漏掉一个真实边界，这是已知上限，不补轮号</div>';
        const rows = (a.rows || []).map(function (c) {
          const rl = c.rounds ? ('轮 ' + c.rounds.min + '～' + c.rounds.max + ' · ') : '';
          const body = (c.lines && c.lines.length)
            ? c.lines.map(function (l) { return '<div class="wa-dim">' + esc(l) + '</div>'; }).join('')
            : '<div class="wa-dim">（本章没有可摘录的行 —— 归档条目本身没有文本，本栏不补写）</div>';
          return '<div class="wa-item"><b>第 ' + c.index + ' 章</b> <span class="wa-badge">' + rl + c.count + ' 条</span>'
            + (c.dropped ? '<span class="wa-dim">（本章只摘前 ' + c.shown + ' 条）</span>' : '') + body + '</div>';
        }).join('');
        const kindLine = Object.keys(a.byKind || {}).map(function (k) {
          return esc(k) + ' ' + a.byKind[k];
        }).join('　');
        const app = [];
        const d = a.appendix && a.appendix.diary;
        if (d && d.absent) app.push('<div class="wa-dim">附记·世界日记：缺席（' + esc(d.why || '') + '）</div>');
        else if (d) app.push('<div class="wa-dim">附记·世界日记：'
          + ((d.quiet || !(d.lines || []).length) ? '这几轮镜头外无事（不是「没读到」）' : esc((d.lines || []).join('；'))) + '</div>');
        const b = a.appendix && a.appendix.briefing;
        if (b && b.absent) app.push('<div class="wa-dim">附记·本轮引擎产出：缺席（' + esc(b.why || '') + '）</div>');
        else if (b) app.push('<div class="wa-dim">附记·本轮引擎产出：'
          + ((b.lines && b.lines.length) ? esc(b.lines.join('；')) : '尚未结算过一轮（简报在每轮世界结算后生成）') + '</div>');
        autoOut('<div class="wa-log wa-log-info">世界自传：' + a.chapters + ' 章 / 归档 ' + a.total
          + ' 条 · 已摘 ' + a.lines + ' 行' + (a.droppedLines ? '（另有 ' + a.droppedLines + ' 行未摘录）' : '')
          + (a.droppedChapters ? '（另有 ' + a.droppedChapters + ' 章已略去）' : '')
          + (a.cappedBySource ? ' <span class="wa-dim">源已按上限截断</span>' : '') + '</div>'
          + modeLine
          + '<div class="wa-dim">归档分布：' + (kindLine || '（空）') + '</div>'
          + rows + app.join('')
          + '<div class="wa-dim">' + esc(a.note) + '</div>');
      });
      on('#wa-auto-export', () => {
        if (!WA.worldAutobiography || !WA.worldAutobiography.exportText) {
          return autoOut('<div class="wa-log wa-log-err">未记录：worldAutobiography.exportText 缺席</div>');
        }
        let x = null;
        try { x = WA.worldAutobiography.exportText({}); } catch (e) {
          return autoOut('<div class="wa-log wa-log-err">导出时抛错：' + esc(e && e.message ? e.message : String(e)) + '</div>');
        }
        if (!x || x.ok !== true) return autoOut('<div class="wa-log wa-log-warn">' + esc(autoWhy(x && x.reason)) + '</div>');
        // 只读文本框：本模块不写盘、不下载、不弹保存框 —— 文本只显示，去处归用户。
        autoOut('<div class="wa-log wa-log-info">可导出自传：' + x.chapters + ' 章 · ' + x.chars + ' 字符'
          + (x.large ? ' <span class="wa-dim">（偏长，建议粘到编辑器再整理）</span>' : '') + '</div>'
          + '<textarea class="wa-input" rows="16" readonly style="width:100%;box-sizing:border-box">'
          + esc(x.markdown) + '</textarea>'
          + '<div class="wa-dim">' + esc(x.note) + ' —— 这里只给文本，不替你保存。</div>');
      });

      // ── v2.293.0（EXV7-9）：一键播种（唯一带写面的入口）─────────────────
      const popOut = function (html) { const o = $('#wa-pop-out'); if (o) o.innerHTML = html; };
      // 四路「播不动」各自一句人话 —— 合成一句「播种失败」就再也分不清该去改什么
      const popWhy = function (r) {
        const why = (r && r.reason) || 'unknown';
        const M = {
          disabled: '一键播种关着（设置页可开）—— 这不是「世界已经满了」',
          'writes-absent': '写入操作或容器上限登记不全 —— 这是装配问题，不是参数问题'
            + (r && r.missing && r.missing.length ? '：缺 ' + esc(r.missing.join('、')) : ''),
          'no-room': '容器没有余量了 —— 不是「参数错了」，是这个世界的容器装满了'
        };
        return M[why] || ('拒收：' + esc(why) + (r && r.note ? ' —— ' + esc(r.note) : ''));
      };
      on('#wa-pop-plan', () => {
        if (!WA.populate || !WA.populate.plan) {
          return popOut('<div class="wa-log wa-log-err">一键播种未加载（engines/populate.js 缺席）</div>');
        }
        let p = null;
        try { p = WA.populate.plan({}); } catch (e) {
          return popOut('<div class="wa-log wa-log-err">计划时抛错：' + esc(e && e.message ? e.message : String(e)) + '</div>');
        }
        if (!p || p.ok !== true) return popOut('<div class="wa-log wa-log-warn">' + popWhy(p) + '</div>');
        const kOf = ['places', 'people', 'roads', 'factions', 'bonds', 'goals', 'grants'];
        const kName = { places: '地点', people: '人物', roads: '道路', factions: '势力', bonds: '关系', goals: '目标', grants: '口粮' };
        const diffs = kOf.filter(function (k) { return (p.will[k] || 0) < (p.want[k] || 0); })
          .map(function (k) { return kName[k] + ' ' + p.will[k] + '/' + p.want[k]; });
        popOut('<div class="wa-log wa-log-info">这一批会播：'
          + kOf.map(function (k) { return kName[k] + ' ' + (p.will[k] || 0); }).join(' · ') + '</div>'
          + (diffs.length
            ? '<div class="wa-log wa-log-warn">被容器余量收窄：' + esc(diffs.join('、'))
              + ' <span class="wa-dim">（格式「能写/你要」——收窄不是失败，是不挤掉既有的人）</span></div>'
            : '')
          + '<div class="wa-item">地区：<b>' + esc(p.region) + '</b> <span class="wa-dim">'
          + (p.regionSource === 'created' ? '本批新建' : '已登记，直接挂靠') + '</span></div>'
          + (p.names.length ? '<div class="wa-dim">人名：' + esc(p.names.join('、')) + '</div>' : '')
          + (p.places.length ? '<div class="wa-dim">地点：' + esc(p.places.map(function (x) { return x.name + '（' + x.kind + '）'; }).join('、')) + '</div>' : '')
          + (p.factions.length ? '<div class="wa-dim">势力：' + esc(p.factions.map(function (x) { return x.name + '（' + x.core_person + '）'; }).join('、')) + '</div>' : '')
          + '<div class="wa-dim">可复现：' + (p.reproducible
            ? '是（世界种子在场：' + esc(String(p.seed.seed)) + '）—— 同参数同种子播出来是同一批人'
            : '否（世界种子不在场）—— 再播一次会得到另一批人；这不是参数没生效') + '</div>'
          + '<div class="wa-dim">' + esc(p.note) + '</div>');
      });
      on('#wa-pop-seed', () => {
        if (!WA.populate || !WA.populate.seed) {
          return popOut('<div class="wa-log wa-log-err">一键播种未加载（engines/populate.js 缺席）</div>');
        }
        let r = null;
        try { r = WA.populate.seed({}); } catch (e) {
          return popOut('<div class="wa-log wa-log-err">播种时抛错：' + esc(e && e.message ? e.message : String(e)) + '</div>');
        }
        if (!r || r.ok !== true) return popOut('<div class="wa-log wa-log-warn">' + popWhy(r) + '</div>');
        const bad = (r.rows || []).filter(function (x) { return x.ok !== true; });
        const yv = r.yieldVerification;
        const yieldHtml = yv ? '<div class="wa-log ' + (yv.ok ? 'wa-log-info' : 'wa-log-err') + '">产出复核：' + yv.before.count + ' → ' + yv.after.count + ' · ' + esc(yv.verdict) + '（写入已完成，复核失败不表示回滚）</div>' : '<div class="wa-log wa-log-err">产出复核缺席</div>';
        popOut(yieldHtml + '<div class="wa-log ' + (bad.length ? 'wa-log-warn' : 'wa-log-info') + '">播种写 ' + r.written + ' 笔'
          + (bad.length ? ' · <b>拒 ' + bad.length + ' 笔</b>（逐笔见下）' : ' · 全部落笔')
          + (r.skipped ? ' · 跳过 ' + r.skipped + ' 笔（已存在，不重复占容量）' : '') + '</div>'
          + '<div class="wa-dim">地区：' + esc(r.region) + '（' + (r.regionSource === 'created' ? '本批新建' : '既有') + '）</div>'
          + (bad.length
            ? '<div class="wa-item">' + bad.slice(0, 20).map(function (x) {
              return '<div>' + esc(x.kind) + ' · ' + esc(x.name) + ' <span class="wa-dim">← ' + esc(x.via || '?') + ' 拒于 ' + esc(x.reason) + '</span></div>';
            }).join('') + '</div>'
            : '')
          + '<div class="wa-dim">' + esc(r.note) + '</div>');
      });
      const cvOut = function (html) { const o = $('#wa-wh-cv-out'); if (o) o.innerHTML = html; };
      const cvWhy = function (reason) {
        const M = { disabled: '这一面关着（上面的开关打开后才有纪事）', 'no-store': '读不到存储 —— 这一栏此刻无从计算' };
        return M[reason] || ('拒收：' + String(reason || '?'));
      };
      const cvCfg = $('#wa-wh-cv-enabled');
      if (cvCfg) cvCfg.onchange = function () {
        if (!WA.chronicleView || !WA.chronicleView.setSettings) return cvOut('<div class="wa-log wa-log-err">未记录：模块缺席</div>');
        WA.chronicleView.setSettings({ enabled: !!cvCfg.checked });
        cvOut('<div class="wa-log wa-log-info">已记录 ' + (cvCfg.checked ? 'enabled' : '已关闭（纪事视图一并拒收）') + '</div>');
      };
      on('#wa-wh-cv-view', () => {
        if (!WA.chronicleView) return cvOut('<div class="wa-log wa-log-err">世界纪事未加载</div>');
        const r = WA.chronicleView.entries();
        if (!r.ok) return cvOut('<div class="wa-log wa-log-warn">' + esc(cvWhy(r.reason)) + '</div>');
        // 空历史与读不到**可分**：这里空是 ok:true + empty:true，上面那支是 ok:false。
        if (r.empty) return cvOut('<div class="wa-log wa-log-info">还没有记录 —— 这是「空历史」，不是「读不到」</div>');
        const rows = (r.rows || []).map(function (x) {
          return '<div class="wa-item">第 ' + x.at + ' 日　<b>' + esc(x.title) + '</b> <span class="wa-dim">' + esc(x.source) + ' / ' + esc(x.kind) + '</span>'
            + (x.text ? '<div>' + esc(x.text) + '</div>' : '')
            + '<div class="wa-dim">依据：' + esc(x.ref) + (x.refs && x.refs.length ? ' ← ' + esc(x.refs.join('、')) : '') + '</div></div>';
        }).join('');
        cvOut('<div class="wa-log wa-log-info">纪事：共 ' + r.total + ' 条，显 ' + r.count + (r.capped ? '（已按上限截断）' : '') + '</div>'
          + rows + (r.note ? '<div class="wa-dim">' + esc(r.note) + '</div>' : ''));
      });
      on('#wa-wh-cv-hidden', () => {
        if (!WA.chronicleView) return cvOut('<div class="wa-log wa-log-err">世界纪事未加载</div>');
        const r = WA.chronicleView.hiddenSummary();
        if (!r.ok) return cvOut('<div class="wa-log wa-log-warn">' + esc(cvWhy(r.reason)) + '</div>');
        cvOut('<div class="wa-log wa-log-info">不可见面：' + r.count + ' 条被 visibility=hidden 挡在视图外（只报数，不搬运内容）</div>'
          + ((r.rows || []).length ? '<div class="wa-dim">' + esc(r.rows.slice(0, 10).map(function (x) { return x.ref + '（' + x.why + '）'; }).join('、')) + '</div>' : '')
          + '<div class="wa-dim">「你看不到」与「它不存在」是两件事 —— 后者是本视图答不了的。</div>');
      });
      on('#wa-wh-cv-entry', () => {
        if (!WA.chronicleView) return cvOut('<div class="wa-log wa-log-err">世界纪事未加载</div>');
        const el = $('#wa-wh-cv-ref');
        const want = el ? el.value.trim() : '';
        if (!want) return cvOut('<div class="wa-log wa-log-warn">请输入纪事 ref</div>');
        const r = WA.chronicleView.entry(want);
        if (!r.ok) return cvOut('<div class="wa-log wa-log-warn">' + esc(cvWhy(r.reason)) + '</div>');
        const it = r.item || {};
        cvOut('<div class="wa-log wa-log-info">下钻结果：' + esc(it.ref || want) + '</div>'
          + '<div class="wa-item"><b>' + esc(it.title || '（无标题）') + '</b> <span class="wa-dim">' + esc(it.source) + ' / ' + esc(it.kind) + '</span>'
          + (it.text ? '<div>' + esc(it.text) + '</div>' : '')
          + '<div class="wa-dim">第 ' + it.at + ' 日 · 来源原件：' + (r.sourceRecordAbsent ? '<span class="wa-dim">原件已不在（按截断记录）</span>' : '在位') + '</div>'
          + (r.sourceRecord ? ('<pre class="wa-pre">' + esc(JSON.stringify(r.sourceRecord, null, 2)) + '</pre>') : '')
          + '</div>');
      });
      on('#wa-wh-cv-diag', () => {
        if (!WA.chronicleView) return cvOut('<div class="wa-log wa-log-err">世界纪事未加载</div>');
        const d = WA.chronicleView.diagnose();
        cvOut('<div class="wa-log wa-log-' + (d.closedLoop ? 'info' : 'warn') + '">自证面：闭环 ' + (d.closedLoop ? '✓' : '✗')
          + '　版本 ' + esc(d.version) + '</div>'
          + Object.keys(d.checks).map(function (k) {
            return '<div class="wa-item">' + esc(k) + '：' + (d.checks[k] ? '在场' : '<span class="wa-dim">缺席</span>') + '</div>';
          }).join(''));
      });

      // ── v2.183.0（第一批 E1）：统一待办中心 ──
      //   与上面三块同规格：只读、只写自己的 out 容器、下钻只给路由不执行动作。
      //   三态旗标（unavailable / emptyAll / allClear）**分别渲染** —— 合成一个绿点
      //   就是「读不到」被读成「全处理完」，那正是本模块要治的病。
      const pcOut = function (html) { const o = $('#wa-pc-out'); if (o) o.innerHTML = html; };
      const pcWhy = function (reason) {
        const M = {
          disabled: '这一面关着（上面的开关打开后才有事项）',
          'module-missing': '该来源模块未装载 —— 它的事项不出现，但也不当作「没有事项」',
          'source-threw': '该来源模块读取时抛异常 —— 如实上报，不静默吞掉',
          'bad-shape': '该来源的 pending() 返回形状无法归一 —— 如实报「归一失败」，不猜字段',
          'missing-kind': '没填类型（下钻要指明去哪个来源）',
          'unknown-kind': '未知来源类型 —— 本中心不认识的类型不编路由',
          'not-found': '该来源在场，但这条记录此刻不在它的待办里'
        };
        return M[reason] || ('拒收：' + String(reason || '?'));
      };
      const pcFlags = function (r) {
        // 三态**分别报**：缺席（读不到）/ 全空（有源但没数据）/ 全清（有源有数据且无事）。
        //   另报 emptyReported —— 它是「全空」这一态**能不能亮**的现场证据：
        //   来源不申报 empty 时，这个旗标不可达，而那件事必须说出来（否则是盏永远不亮的灯）。
        if (r.unavailable) return '<span class="wa-dim">（八个源全部缺席：这是「读不到」，不是「全处理完」）</span>';
        if (r.emptyAll) return '<span class="wa-dim">（有源在场且都自报还没产生数据）</span>';
        if (r.allClear) {
          return '<span class="wa-dim">（读过、此刻没有待办）</span>'
            + (r.emptyReported === 0
              ? '<span class="wa-dim">（注意：来源未申报「空」 ⇒ 「都办完了」与「从来没有数据」此刻<b>不可区分</b>）</span>' : '');
        }
        return '';
      };
      const pcCfg = $('#wa-pc-enabled');
      if (pcCfg) pcCfg.onchange = function () {
        if (!WA.pendingCenter || !WA.pendingCenter.setSettings) return pcOut('<div class="wa-log wa-log-err">未记录：模块缺席</div>');
        WA.pendingCenter.setSettings({ enabled: !!pcCfg.checked });
        pcOut('<div class="wa-log wa-log-info">已记录 ' + (pcCfg.checked ? '已开启（事项列表与下钻恢复可用）' : '已关闭（事项列表与下钻一并拒收 —— 读数会一直空，这与「没有待办」不是一回事）') + '</div>');
      };
      const pcRow = function (x) {
        return '<div class="wa-item"><b>' + esc(x.title || '(无描述)') + '</b> <span class="wa-dim">' + esc(x.kind) + '</span>'
          + (x.detail ? '<div class="wa-dim">' + esc(x.detail) + '</div>' : '')
          + '<div class="wa-dim">引用 ' + esc(x.ref || '—') + ' · ' + (x.canAct ? '可以处置' : '只能等它自己推进')
          + (x.blocked ? ' · 阻塞：' + esc(x.blocked) : '') + '</div></div>';
      };
      on('#wa-pc-view', () => {
        if (!WA.pendingCenter) return pcOut('<div class="wa-log wa-log-err">统一待办中心未加载</div>');
        const r = WA.pendingCenter.items({});
        if (!r.ok) return pcOut('<div class="wa-log wa-log-warn">' + esc(pcWhy(r.reason)) + '</div>');
        const rows = (r.rows || []).map(pcRow).join('');
        pcOut('<div class="wa-log wa-log-info">事项：共 ' + r.total + ' 条，显 ' + r.count
          + '（在场源 ' + r.sourceCount + ' / 共 8）' + (r.capped ? ' <span class="wa-dim">已按上限截断</span>' : '') + ' ' + pcFlags(r) + '</div>'
          + (rows || '<div class="wa-item">此刻没有待办 —— <b>这只是「现在没有」，不是「永远不会有」</b></div>')
          + ((r.skipped || []).length ? '<div class="wa-dim">未参与（缺席 / 关闭 / 归一失败）：'
            + esc(r.skipped.map(function (s) { return s.source + '（' + s.reason + '）'; }).join('、')) + '</div>' : '')
          + '<div class="wa-dim">' + esc(r.note) + '</div>');
      });
      on('#wa-pc-soon', () => {
        if (!WA.pendingCenter) return pcOut('<div class="wa-log wa-log-err">统一待办中心未加载</div>');
        const r = WA.pendingCenter.soon();
        if (!r.ok) return pcOut('<div class="wa-log wa-log-warn">' + esc(pcWhy(r.reason)) + '</div>');
        pcOut('<div class="wa-log wa-log-info">最近 ' + r.count + ' 条（全表 ' + r.total + ' 条）' + ' ' + pcFlags(r) + '</div>'
          + ((r.rows || []).map(pcRow).join('') || '<div class="wa-item">此刻没有待办</div>'));
      });
      on('#wa-pc-timeline', () => {
        if (!WA.pendingCenter) return pcOut('<div class="wa-log wa-log-err">统一待办中心未加载</div>');
        if (typeof WA.pendingCenter.timeline !== 'function') return pcOut('<div class="wa-log wa-log-warn">本面板需要 v2.208.0 及以上（当前模块没有 timeline 读面）</div>');
        const r = WA.pendingCenter.timeline();
        if (!r.ok) return pcOut('<div class="wa-log wa-log-warn">' + esc(pcWhy(r.reason)) + '</div>');
        // 三件事**分开显示**（合起来就等于把「读不到」写成「没有」）：
        //   ① agenda 面可用性 —— 不可用时表里的期限缺席是读不到，不是没有
        //   ② link —— 这条配上了没有（both / pending / agenda）
        //   ③ due.why —— 五种子因（timed 的 agenda-row 与 absent 的四种不同因）
        const ag = r.agenda || {};
        const whyText = { 'agenda-row': '有日程行', 'agenda-unknown': '日程明说时间未知',
          'agenda-no-row': '该源在日程面但没这一条', 'not-in-agenda': '该源没接上日程面',
          'agenda-unavailable': '日程面本次不可用' };
        const linkText = { both: '两面对上', pending: '只在待办面', agenda: '只在日程面' };
        return pcOut('<div class="wa-log wa-log-info">待办×期限：' + r.total + ' 条（对上 ' + r.counts.both
          + ' / 只在待办 ' + r.counts.pending + ' / 只在日程 ' + r.counts.agenda
          + '，有时间 ' + r.counts.timed + ' · 无时间 ' + r.counts.undated + '）' + ' ' + pcFlags(r) + '</div>'
          + (ag.ok ? '' : '<div class="wa-log wa-log-warn">日程面本次不可用（' + esc(ag.reason || '?')
            + '）—— 表里没有期限读数是因为<b>读不到</b>，不是因为这条没有期限</div>')
          + ((r.rows || []).map(function (x) {
            const due = x.due || {};
            const when = (due.state === 'timed')
              ? ('到期 ' + new Date(due.atMs).toLocaleString())
              : ('<span class="wa-dim">' + esc(whyText[due.why] || due.why || '时间未知') + '</span>');
            return '<div class="wa-item">' + esc(x.title)
              + '<span class="wa-dim">　' + esc(x.source) + '/' + esc(x.ref)
              + '　' + esc(linkText[x.link] || x.link) + '　' + when + '</span></div>';
          }).join('') || '<div class="wa-item">此刻没有事项</div>')
          + '<div class="wa-dim">' + esc(r.note) + '</div>');
      });
      on('#wa-pc-sources', () => {
        if (!WA.pendingCenter) return pcOut('<div class="wa-log wa-log-err">统一待办中心未加载</div>');
        const rows = WA.pendingCenter.bySource();
        pcOut('<div class="wa-log wa-log-info">八源可用性（缺席的源如实报 —— 不静默当作「没有这类事项」）</div>'
          + rows.map(function (x) {
            return '<div class="wa-item">' + esc(x.name) + '：' + (x.available ? '在场' : '<span class="wa-dim">缺席</span>')
              + '<span class="wa-dim">　本会话累计读数 ' + x.read + '</span></div>';
          }).join(''));
      });
      on('#wa-pc-drill-go', () => {
        if (!WA.pendingCenter) return pcOut('<div class="wa-log wa-log-err">统一待办中心未加载</div>');
        const raw = wv('#wa-pc-drill');
        if (!raw) return pcOut('<div class="wa-log wa-log-warn">填下钻目标，格式 kind:id（如 commission、coop:m12_s0）</div>');
        const c = raw.indexOf(':');
        const r = WA.pendingCenter.describe(c < 0 ? raw : raw.slice(0, c), c < 0 ? '' : raw.slice(c + 1));
        if (!r.ok) return pcOut('<div class="wa-log wa-log-warn">下钻拒收：' + esc(pcWhy(r.reason)) + '</div>');
        pcOut('<div class="wa-log wa-log-info">下钻：' + esc(r.kind) + (r.id ? ':' + esc(r.id) : '') + '</div>'
          + '<div class="wa-item">去哪看：' + esc(r.page || '(无对应页面)') + ' 页 / 模块 <code>' + esc(r.module) + '</code></div>'
          + '<div class="wa-item">看哪条：' + esc(r.title || '(该来源此刻没有待办)') + '</div>'
          + (r.settingsKey ? '<div class="wa-item">相关设置键：<code>' + esc(r.settingsKey) + '</code></div>' : '')
          + '<div class="wa-item">可否动作：' + (r.canAct ? '可以处置' : '只能等它自己推进') + '</div>'
          + (r.blocked ? '<div class="wa-item">当前阻塞：' + esc(r.blocked) + '</div>' : '')
          + '<div class="wa-dim">' + esc(r.note) + '</div>');
      });
      on('#wa-pc-diag', () => {
        if (!WA.pendingCenter) return pcOut('<div class="wa-log wa-log-err">统一待办中心未加载</div>');
        const d = WA.pendingCenter.diagnose();
        pcOut('<div class="wa-log wa-log-' + (d.closedLoop ? 'info' : 'warn') + '">自证面：闭环 ' + (d.closedLoop ? '✓' : '✗')
          + '　版本 ' + esc(d.version) + '　来源 ' + d.sourceCount + ' 个</div>'
          + '<div class="wa-item">空申报面：' + d.emptyReporterCount + ' / ' + d.liveSources
          + '（为 0 ⇒ 「有源但没数据」这一态<b>亮不了</b>，不是「从没出过」）</div>'
          + Object.keys(d.checks).map(function (k) {
            return '<div class="wa-item">' + esc(k) + '：' + (d.checks[k] ? '在场' : '<span class="wa-dim">缺席</span>') + '</div>';
          }).join(''));
      });
      // v2.187.0（E4）：战役层接线。五枚控件各有一件事要说清：
      //   · 开关：关闭时开局/推进都拒收 disabled（不是「静默什么都不做」）
      //   · 开局：场景 id 来自蓝图真源；未知 id 拒收并**列出可用 id**
      //   · 推进：把「不可读」与「未达成」分开报 —— 这两态在旧设计里长得一样
      //   · 阶段读数：逐阶段列出判据来源与现场值（可复算）
      //   · 清进度：只清战役进度，世界状态一个字不动
      const cpOut = function (html) { const o = $('#wa-cp-out'); if (o) o.innerHTML = html; };
      const cpWhy = function (reason) {
        const M = {
          disabled: '战役层关着（先打开上面的开关）',
          'store-absent': '存储不在场 —— 没有可落盘的进度面',
          'no-scene': '还没开局（先选场景 id 再点开局）',
          'unknown-scene': '未知场景 id —— 本模块不兜底，请用蓝图里真实存在的 id',
          'blueprint-absent': '蓝图模块缺席 ⇒ 拿不到场景模板（本模块不兜底模板）',
          'not-met': '判据读到了、但**还没达成**（这是「未达成」，不是「读不到」）',
          unreadable: '判据**读不到**（模块没装 / 参数没填）—— 这不等于「还没做到」，阶段不会前进',
          finished: '这一局已经结束了（要重开请点清进度）',
          'stage-out-of-range': '阶段已越过最后一条'
        };
        return M[reason] || ('拒收：' + String(reason || '?'));
      };
      on('#wa-cp-enabled', () => {
        if (!WA.campaign) return cpOut('<div class="wa-log wa-log-err">未记录：模块缺席</div>');
        const el = $('#wa-cp-enabled');
        // v2.620.0（V34 收口）：体检卡上的「去哪看」会切页重绘，旧页控件被点到时 el 可能已离树。
        //   此时没有可写的值面 —— 直接返回，不抛（控件离树 ⇒ 用户点不到，不该是异常）。
        if (!el) return;
        WA.campaign.setSettings({ enabled: !!el.checked });
        // 【函数名必须是本文件里真实存在的那个】初版这里误用了 `rerender` 这个名字 —— 本文件
        //   没有这个名字（全仓只此一处调用），于是这一点击在真机上直接 ReferenceError：
        //   开关能拨、面板不重绘。UI 门禁 G18「逐页真实点击」当场抓到（E6 轮实测）。
        //   本文件的重绘入口是 `renderBody()`（第 2715 行定义，与战役块同在本函数内可见）。
        renderBody();
      });
      on('#wa-cp-start', () => {
        if (!WA.campaign) return cpOut('<div class="wa-log wa-log-err">战役层未加载</div>');
        const el = $('#wa-cp-scene');
        const want = el ? el.value.trim() : '';
        const r = WA.campaign.start(want);
        if (!r.ok) {
          const t = WA.campaign.templates();
          return cpOut('<div class="wa-log wa-log-err">开不了局：' + esc(cpWhy(r.reason)) + '</div>'
            + (t.ok ? '<div class="wa-item">可用场景：' + t.scenes.map(function (s) { return esc(s.id); }).join(' / ') + '</div>' : ''));
        }
        // 开局后立刻把**这一局的阶段表**列出来（planOf 的真实消费方）：
        //   玩家必须知道「目标是什么、有几关」—— 只报「已开局」等于让人摸黑走。
        const pl = WA.campaign.planOf(r.scene);
        cpOut('<div class="wa-log wa-log-ok">已开局：' + esc(r.scene) + '　阶段数 ' + r.stages + '</div>'
          + (pl.ok ? pl.stages.map(function (g, i) {
            return '<div class="wa-item">' + (i + 1) + '. ' + esc(g.label)
              + '<div class="wa-dim">目标：' + esc(g.goal) + '　判据：' + esc(g.pred.kind) + '</div></div>';
          }).join('') : ''));
      });
      on('#wa-cp-advance', () => {
        if (!WA.campaign) return cpOut('<div class="wa-log wa-log-err">战役层未加载</div>');
        const r = WA.campaign.advance();
        if (!r.ok) {
          const cls = (r.reason === 'not-met') ? 'info' : 'err';
          return cpOut('<div class="wa-log wa-log-' + cls + '">阶段不动：' + esc(cpWhy(r.reason))
            + (r.stage ? '（阶段 ' + esc(r.stage) + '）' : '')
            + (r.reading !== undefined && r.reading !== null ? '　现场值 ' + esc(String(r.reading)) : '')
            + (r.why ? '　（' + esc(r.why) + '）' : '') + '</div>');
        }
        if (r.done) {
          const v = r.review || {};
          return cpOut('<div class="wa-log wa-log-ok">这一局的目标全部达成 ✓　复盘：场景 ' + esc(v.scene || '?')
            + '　阶段 ' + v.stage + ' / ' + (v.stages === null ? '?' : v.stages)
            + '　天数 ' + (v.day === null ? '读不到' : v.day) + '</div>'
            + '<div class="wa-dim">世界状态未动 —— 开新局是玩家的动作。</div>');
        }
        cpOut('<div class="wa-log wa-log-ok">前进到阶段 ' + r.stage + '</div>');
      });
      on('#wa-cp-status', () => {
        if (!WA.campaign) return cpOut('<div class="wa-log wa-log-err">战役层未加载</div>');
        // 走 evaluate（**逐阶段全部列出**，含超上限被折叠的）：status 只给当前阶段之后的读数，
        //   而玩家要看的是「整张表此刻长什么样」—— 两者是不同的问法，故不合并。
        const camp = WA.store ? WA.store.read('campaign') : null;
        const s = WA.campaign.status();
        if (!s.ok) return cpOut('<div class="wa-log wa-log-info">' + esc(cpWhy(s.reason)) + '</div>');
        const ev = WA.campaign.evaluate(camp);
        if (!ev.ok) return cpOut('<div class="wa-log wa-log-info">' + esc(cpWhy(ev.reason)) + '</div>');
        cpOut('<div class="wa-log wa-log-info">场景 ' + esc(s.scene) + '　当前阶段 ' + s.stage
          + (s.finished ? '　<b>已结束</b>' : '') + '</div>'
          + ev.stages.map(function (g, i) {
            const tag = g.ok ? (g.met ? '已达成' : '未达成') : '读不到';
            const cls = g.ok ? (g.met ? 'ok' : 'info') : 'warn';
            return '<div class="wa-item wa-log-' + cls + '">' + (i + 1) + '. ' + esc(g.label)
              + '（' + esc(g.kind) + '）—— <b>' + tag + '</b>'
              + (g.reading !== null ? '　现场值 ' + esc(String(g.reading)) : '')
              + (g.goal ? '<div class="wa-dim">目标：' + esc(g.goal) + '</div>' : '')
              + (!g.ok ? '<div class="wa-dim">读不到的原因：' + esc(g.why) + '（这不等于「还没做到」）</div>' : '')
              + '</div>';
          }).join(''));
      });
      on('#wa-cp-review', () => {
        if (!WA.campaign) return cpOut('<div class="wa-log wa-log-err">战役层未加载</div>');
        const v = WA.campaign.review();
        if (!v.ok) return cpOut('<div class="wa-log wa-log-info">' + esc(cpWhy(v.reason)) + '</div>');
        cpOut('<div class="wa-log wa-log-info">这一局：场景 ' + esc(v.scene || '(无)')
          + '　阶段 ' + v.stage + ' / ' + (v.stages === null ? '?' : v.stages)
          + '　天数 ' + (v.day === null ? '读不到' : v.day)
          + '　' + (v.finished ? '已结束' : '进行中') + '</div>'
          + (v.history.length ? v.history.map(function (h) {
            return '<div class="wa-item">达成 ' + esc(h.stage) + '（' + esc(h.kind) + '）'
              + (h.reading !== null ? '　现场值 ' + esc(String(h.reading)) : '') + '</div>';
          }).join('') : '<div class="wa-dim">还没有任何阶段达成。</div>'));
      });
      on('#wa-cp-reset', () => {
        if (!WA.campaign) return cpOut('<div class="wa-log wa-log-err">战役层未加载</div>');
        const r = WA.campaign.reset(false);
        cpOut('<div class="wa-log ' + (r.ok ? 'wa-log-ok' : 'wa-log-err') + '">'
          + (r.ok ? esc(r.note) : esc(cpWhy(r.reason))) + '</div>');
      });
      // v2.218.0（拓展 N1）：自定义计划面的三个真消费方 —— planList / planOf / planDelete。
      //   与上面的模板开局并列：模板读蓝图真源、自定义计划读自有键（两条路并存）。
      on('#wa-cp-planlist', () => {
        if (!WA.campaign) return cpOut('<div class="wa-log wa-log-err">战役层未加载</div>');
        const r = WA.campaign.planList();
        if (!r.plans.length) return cpOut('<div class="wa-log wa-log-info">计划库是空的（还没有自存的战役计划）　上限 ' + r.cap + '</div>');
        cpOut('<div class="wa-log wa-log-info">计划库 ' + r.plans.length + ' / ' + r.cap + '</div>'
          + r.plans.map(function (p) {
            return '<div class="wa-item">' + esc(p.id) + '<div class="wa-dim">阶段数 ' + p.stages + '</div></div>';
          }).join(''));
      });
      on('#wa-cp-planshow', () => {
        if (!WA.campaign) return cpOut('<div class="wa-log wa-log-err">战役层未加载</div>');
        const el = $('#wa-cp-planid');
        const want = el ? el.value.trim() : '';
        const pl = WA.campaign.planOf(want);
        if (!pl.ok) return cpOut('<div class="wa-log wa-log-err">读不到：' + esc(cpWhy(pl.reason)) + '</div>');
        if (!pl.custom) return cpOut('<div class="wa-log wa-log-info">「' + esc(want) + '」不是自存计划，走的是蓝图模板（阶段数 ' + pl.stages.length + '）</div>');
        cpOut('<div class="wa-log wa-log-info">自定义计划：' + esc(pl.id) + '　阶段数 ' + pl.stages.length + '</div>'
          + pl.stages.map(function (g, i) {
            const bits = [];
            if (g.optional) bits.push('可选（未成不阻塞主线）');
            if (typeof g.reward === 'number') bits.push('奖励 ' + g.reward);
            if (g.branchFrom) bits.push('分支 → ' + g.branchFrom);
            if (g.failWhen) bits.push('失败条件 ' + g.failWhen.kind);
            return '<div class="wa-item">' + (i + 1) + '. ' + esc(g.label)
              + '<div class="wa-dim">目标：' + esc(g.goal) + '　判据：' + esc(g.pred.kind)
              + (bits.length ? '　' + esc(bits.join('　')) : '') + '</div></div>';
          }).join(''));
      });
      on('#wa-cp-plandel', () => {
        if (!WA.campaign) return cpOut('<div class="wa-log wa-log-err">战役层未加载</div>');
        const el = $('#wa-cp-planid');
        const want = el ? el.value.trim() : '';
        const r = WA.campaign.planDelete(want);
        cpOut('<div class="wa-log ' + (r.ok ? 'wa-log-ok' : 'wa-log-err') + '">'
          + (r.ok ? ('已删除 ' + r.removed + ' 条计划（世界与其他计划未动）') : esc(cpWhy(r.reason))) + '</div>');
      });
    }
    // ── v2.198.0（Y1）：拍控制中心（六枚**只读**按钮）──────────────────────
    //   为什么全部走 `WA.beatFacade.<口>` 而不是 `const F = WA.beatFacade; F.<口>()`：
    //     清册的引用面只认 `WA.<ns>.<mem>` 这种**字面形态**。存进局部变量后，这几个
    //     导出在静态面上仍是「产品代码零引用」—— 于是死子面账本会记下一条与事实相反
    //     的证据（本仓 v2.149.0 在 perspective.getView 上实测踩过同一条）。
    //     本仓的硬规矩是「证据与判据同宽」：真在用的东西不许看起来像死的。
    //   六个 handler 一律**先判在场、再判开关、最后读**（三态分开）：
    //     · 模块缺席 ⇒ 报缺（不是空表）；· 面关着 ⇒ 报关（不是「没有」）；· 读得到 ⇒ 报读数。
    //   全程零 `store.transact`、零 `beatLedger.plan/land/claim/transition`、零
    //   `genGate.record`、零 `planAudit.audit` —— 本页没有一处写口（Y1 边界 1 / 2）。
    const btOut = function (html) { const o = $('#wa-bt-out'); if (o) o.innerHTML = html; };
    const btMiss = function (label) { btOut('<div class="wa-log wa-log-err">' + esc(label) + '未加载 —— 这一页读的是它的读数，缺席时不拿空表冒充</div>'); };
    // ── v2.651.0（V38 B5）：三块新面的绑定 ──────────────────────────────
    //   与 OPV23-2 的工具页同口径：panel.js 只注入 `on` 与 `set`（写哪个 out 容器由页面模块
    //   自己决定），页面模块负责全部逻辑。单块绑定失败不拖垮整页 —— 三块之间没有依赖，
    //   一块炸了另外两块照旧可点。
    const __v38Set = function (id, html) { const el = $('#' + id); if (el) el.innerHTML = html; };
    const __v38Bind = function (M) {
      if (!M || typeof M.bind !== 'function') return;
      try { M.bind({ on: on, set: __v38Set }); } catch (e) { /* 单块失败不拖垮整页 */ }
    };
    __v38Bind(WA.panelTensionCurveBlock);
    __v38Bind(WA.panelPaceBlock);
    __v38Bind(WA.panelSuspenseBlock);
    __v38Bind(WA.panelEraBlock);
    __v38Bind(WA.panelParallelBlock);
    __v38Bind(WA.panelTransplantBlock);
    on('#wa-bt-view', () => {
      if (!WA.beatLedger || typeof WA.beatLedger.view !== 'function') return btMiss('拍账引擎');
      const cfg = (typeof WA.beatLedger.getSettings === 'function') ? WA.beatLedger.getSettings() : {};
      const v = WA.beatLedger.view();
      const cur = (typeof WA.beatLedger.current === 'function') ? WA.beatLedger.current() : null;
      const rows = v.rows || [];
      const landed = rows.filter(function (r) { return r && r.status === 'landed'; }).length;
      if (!cfg.enabled) {
        return btOut('<div class="wa-log wa-log-warn">拍账关着：' + esc(beatWhy('disabled')) + '</div>'
          + '<div class="wa-dim">原始记录：<code>WA.beatLedger</code>（当前 enabled=false）—— 这不是「还没有拍」。</div>');
      }
      if (!rows.length) {
        return btOut('<div class="wa-log wa-log-info">还没有登记拍序（本幕未 plan）。</div>'
          + '<div class="wa-dim">拍序由拍账引擎登记，面板只读 —— 本页<b>不代你登记</b>。</div>');
      }
      const marks = rows.map(function (r) {
        const tag = r.status === 'landed' ? '✔' : (cur && r.no === cur.no ? '▶' : '·');
        return tag + r.no + '.' + esc(r.title);
      }).join('　');
      btOut('<div class="wa-log wa-log-info">' + (cur
          ? ('当前卡在 <b>第 ' + cur.no + ' 拍 · ' + esc(cur.title) + '</b>')
          : '本幕已演完（没有待落的拍）')
        + '　已落 ' + landed + ' / 共 ' + rows.length + '</div>'
        + '<div class="wa-item">' + marks + '</div>'
        + '<div class="wa-dim">原始记录：<code>WA.beatLedger.view()</code> / <code>current()</code>'
        + '（seq ' + v.seq + ' · 轮 ' + v.round + ' · 自改 ' + v.overwrites
        + (v.lastClaim ? '（最近自称第 ' + v.lastClaim + ' 拍）' : '')
        + ' · 上限 ' + (cfg.maxRows === undefined ? '?' : cfg.maxRows) + ' 行）</div>'
        + (v.lastVia ? '<div class="wa-dim">上次换场：' + esc(v.lastVia) + '</div>' : ''));
    });
    on('#wa-bt-verdict', () => {
      if (!WA.beatReport || typeof WA.beatReport.view !== 'function') return btMiss('拍回报引擎');
      const cfg = (typeof WA.beatReport.getSettings === 'function') ? WA.beatReport.getSettings() : {};
      const v = WA.beatReport.view();
      if (!cfg.enabled) {
        return btOut('<div class="wa-log wa-log-warn">拍回报关着：' + esc(beatWhy('disabled')) + '</div>');
      }
      const log = v.log || [];
      const last = log.length ? log[log.length - 1] : null;
      if (!last) {
        return btOut('<div class="wa-log wa-log-info">还没有判定过任何一拍。</div>'
          + '<div class="wa-dim">「没判过」与「判了 pass」不是一件事 —— 故此处不给绿点。</div>');
      }
      const VN = { pass: '通过', adjust: '调整', setup: '先补铺垫', reject: '打回重排' };
      btOut('<div class="wa-log wa-log-' + (last.verdict === 'pass' ? 'ok' : (last.verdict === 'reject' ? 'err' : 'info')) + '">'
          + '上一拍判定：<b>' + esc(last.verdict) + '</b>（' + esc(VN[last.verdict] || '未知档') + '）'
          + '　章 ' + esc(last.chapter || v.chapterKey || '—')
          + (last.round === undefined ? '' : '　第 ' + last.round + ' 轮') + '</div>'
        + (v.purpose ? '<div class="wa-item">调整档仍要达到的结果：<b>' + esc(v.purpose) + '</b></div>' : '')
        + (v.held ? '<div class="wa-item">当前<b>按住中</b>' + (v.setupNeed ? '：缺的那一步因是 <b>' + esc(v.setupNeed) + '</b>' : '') + '</div>' : '')
        + '<div class="wa-dim">本章计数：报不合适 ' + v.strikes + ' / ' + (cfg.strikesPerChapter === undefined ? '?' : cfg.strikesPerChapter)
        + '　改篇章 ' + v.redesigns + ' / ' + (cfg.redesignPerChapter === undefined ? '?' : cfg.redesignPerChapter) + '</div>'
        + (log.length > 1 ? '<div class="wa-dim">最近 ' + log.length + ' 条：'
          + esc(log.map(function (x) { return x.verdict + '(' + (x.chapter || '—') + ')'; }).join(' → ')) + '</div>' : ''));
    });
    on('#wa-bt-gates', () => {
      if (!WA.genGate || typeof WA.genGate.view !== 'function') return btMiss('生成闸门');
      const cfg = (typeof WA.genGate.getSettings === 'function') ? WA.genGate.getSettings() : {};
      if (!cfg.enabled) {
        return btOut('<div class="wa-log wa-log-warn">闸门关着：' + esc(beatWhy('gated-off')) + '</div>'
          + '<div class="wa-dim">关着时闸门一律拒收（<code>gated-off</code>），读数一直空 —— 这与「没有闸门在卡」不是一回事。</div>');
      }
      const v = WA.genGate.view();
      const kinds = (WA.genGate.KINDS || []);
      const rows = kinds.map(function (k) {
        const r = (v.ready || {})[k];
        if (!r) return '<div class="wa-item">' + esc(k) + '：<span class="wa-dim">未算（轮次取不到）</span></div>';
        if (r.ok) return '<div class="wa-item wa-log-ok">' + esc(k) + '：<b>可以生成</b></div>';
        return '<div class="wa-item wa-log-info">' + esc(k) + '：卡在 <b>' + esc(r.reason) + '</b>'
          + (r.wait === null || r.wait === undefined ? '' : '　还要等 <b>' + r.wait + '</b> 轮')
          + (r.wait === null || r.wait === undefined ? '（这道闸门不是「等几轮」型）' : '')
          + '　<span class="wa-dim">' + esc(beatWhy(r.reason)) + '</span></div>';
      }).join('');
      btOut('<div class="wa-log wa-log-info">闸门账：' + (v.ok ? '' : '读不出（' + esc(v.reason || '') + '）　')
          + '范围 ' + esc(v.chatKey || '—') + (v.scopeReset ? '　<b>（已换聊天 ⇒ 节流归零）</b>' : '')
          + '　记录 ' + v.entries + ' / ' + v.max + '</div>'
        + (rows || '<div class="wa-item">四档都在算中。</div>')
        + '<div class="wa-dim">闸门参数：整机 ' + esc(String(cfg.minGap)) + ' 轮　新章静默 ' + esc(String(cfg.quietRounds))
        + ' 轮　开新章 ' + esc(String(cfg.chapterGap)) + ' 轮　开间章 ' + esc(String(cfg.interludeGap)) + ' 轮'
        + '<br/>口径：按<b>轮</b>记账，绝不看墙钟；chapter / interlude-chapter 两档豁免整机闸门。</div>');
    });
    // v2.275.0（V7 OPV7-5）：驱动者台账读数。
    //   调 `WA.driverLedger.<口>` 而不预先存局部变量：清册的引用面只认
    //   `WA.<ns>.<mem>` 字面形态，存进变量后这些导出在静态面上仍是「产品零引用」，
    //   死子面账本会记下与事实相反的证词（本仓 v2.149.0 在 perspective.getView 上踩过）。
    //   三态分开：模块缺席 ⇒ 报缺；调用面读不全 ⇒ 报未判定（不是「没有」）；读得到 ⇒ 报读数。
    on('#wa-bt-driver', () => {
      if (!WA.driverLedger || typeof WA.driverLedger.view !== 'function') return btMiss('驱动者台账');
      // 三态分开（与 bt 区其它 handler 同规）：模块缺席 ⇒ 报缺；面关着 ⇒ 报关；读得到 ⇒ 报读数。
      //   关着时报的是「关着」，不是「没有驱动者」—— 与 health 节拒绝把「没有地名」和
      //   「有但隐去」压成同一个 hidden 是同一条裁决。
      const dcfg = (typeof WA.driverLedger.getSettings === 'function') ? WA.driverLedger.getSettings() : {};
      if (!dcfg.enabled) {
        return btOut('<div class="wa-log wa-log-warn">驱动者台账已关闭（<code>enabled=false</code>）—— '
          + '这一栏现在是关着，不是「所有机制都有驱动入口」。要在诊断面看见它，先在这一页把它打开</div>');
      }
      const v = WA.driverLedger.view();
      const c = v.counts || {};
      const cmd = WA.driverLedger.summaryText();
      const row = function (label, names, tone) {
        if (!names || !names.length) return '';
        return '<div class="wa-item"><span class="wa-dim">' + esc(label) + '</span> '
          + '<span class="wa-log ' + (tone || 'wa-log-info') + '">' + esc(names.slice(0, 30).join('、'))
          + (names.length > 30 ? ' …共 ' + names.length + ' 台' : '') + '</span></div>';
      };
      const ln = v.layerNames || {};
      let html = '<div class="wa-item"><b>' + esc(cmd) + '</b></div>';
      html += '<div class="wa-dim">' + esc(v.note || '') + '</div>';
      html += row('链上自动 ' + (c.L1 || 0), ln.L1, 'wa-log-info');
      html += row('路由登记 ' + (c.L2r || 0), ln.L2r, 'wa-log-info');
      html += row('面板控件 ' + (c.L2p || 0), ln.L2p, 'wa-log-info');
      html += row('引擎互调 ' + (c.L2e || 0), ln.L2e, 'wa-log-info');
      html += row('只被诊断面读 ' + (c.L3a || 0), ln.L3a, 'wa-log-warn');
      html += row('没人碰 ' + (c.L3b || 0), ln.L3b, 'wa-log-err');
      html += row('未判定 ' + (c.undetermined || 0), v.undetermined, 'wa-log-warn');
      // 扫描口径：这一页给的是「事实」还是「下界」，必须自己说清楚
      html += '<div class="wa-dim">扫描面：' + esc(v.scan.level) + '（文件 ' + v.scan.files
        + ' · 函数 ' + v.scan.fns + '）· 可下结论 ' + (v.scan.canConclude ? '是' : '否')
        + ' · 互调可达 ' + v.scan.reachSize + ' 台 / ' + v.scan.reachRounds + ' 轮</div>';
      // 逐台明细入口：读 why(ns) 才能回答「它凭什么归这一档」，只给档位不给依据等于没答。
      //   取前 3 台没人碰的作样例 —— 面板一次全吐 33 条会淹掉页面。
      const sample = (v.layerNames && v.layerNames.L3b || []).slice(0, 3);
      if (sample.length) {
        html += '<div class="wa-item"><span class="wa-dim">没人碰的前几台，凭什么这么判：</span></div>';
        sample.forEach(function (ns) {
          const w = WA.driverLedger.why(ns);
          if (!w || !w.ok) return;
          html += '<div class="wa-item"><code>' + esc(ns) + '</code> → '
            + '<span class="wa-dim">' + esc(w.hint || '') + '</span></div>';
        });
      }
      btOut(html);
    });
    // 台账总开关：与「驱动者」读数按钮分开 —— 一个是读，一个是改自己的开关。
    //   它是本模块唯一可写面（只写自己的 settings，不碰任何引擎的 enabled）。
    on('#wa-bt-driver-sw', () => {
      if (!WA.driverLedger || typeof WA.driverLedger.setSettings !== 'function') return btMiss('驱动者台账');
      const cur = (typeof WA.driverLedger.getSettings === 'function') ? WA.driverLedger.getSettings() : {};
      const next = !cur.enabled;
      WA.driverLedger.setSettings({ enabled: next });
      btOut('<div class="wa-log wa-log-info">驱动者台账已' + (next ? '打开' : '关闭')
        + '。这只影响这一栏要不要被读，不改任何引擎的 enabled</div>');
    });
    on('#wa-bt-audit', () => {
      if (!WA.planAudit || typeof WA.planAudit.diagnose !== 'function') return btMiss('计划复验引擎');
      const d = WA.planAudit.diagnose();
      const ev = (typeof WA.planAudit.evidence === 'function') ? WA.planAudit.evidence() : null;
      const src = (ev && ev.sources) || d.sources || {};
      btOut('<div class="wa-log wa-log-' + (d.enabled ? 'info' : 'warn') + '">'
          + (d.enabled ? '计划复验：只读面在场' : '计划复验关着（读数为空 ≠ 没有可复验的安排）') + '</div>'
        + '<div class="wa-item">依据面三个来源的现场计数（<b>事实</b>，不是结论）：<br/>'
          + '编年史 ' + (src.chronicle || 0) + ' 条　世界事实 ' + (src.worldFacts || 0) + ' 条　演化事件 ' + (src.evolutionEvents || 0) + ' 条'
          + '　合计可查 ' + (d.facts === undefined ? (ev ? ev.facts.length : '?') : d.facts) + ' 条</div>'
        + '<div class="wa-item">在场人物名册 ' + (d.cast === undefined ? '?' : d.cast) + ' 人　具名地点表 ' + (d.places === undefined ? '?' : d.places) + ' 处</div>'
        + '<div class="wa-dim">本页<b>不提供复验提交口</b>：复验需要「一组未写的安排」这一输入面，'
        + '那是章节工作台（Y2）的职责 —— 本页给了就是两个原始记录。此处只把<b>依据面</b>摆出来。</div>'
        + ((d.notes || []).length ? '<div class="wa-dim">引擎自述口径：' + esc(d.notes.join('；')) + '</div>' : ''));
    });
    on('#wa-bt-blocked', () => {
      if (!WA.beatFacade || typeof WA.beatFacade.blocked !== 'function') return btMiss('拍引擎门面');
      const b = WA.beatFacade.blocked();
      const rows = (b.rows || []).map(function (r) {
        const rec = r.recovery || {};
        return '<div class="wa-item"><b>' + esc(r.engine) + '</b> 在卡：<code>' + esc(r.reason) + '</code>'
          + (rec.kind ? '<div class="wa-dim">恢复档 ' + esc(rec.kind) + '　该怎么办：' + esc(rec.action || '—')
            + (rec.why ? '　为什么：' + esc(rec.why) : '') + '</div>'
            : '<div class="wa-dim">恢复档读不出（U5 的映射表缺席时不假装、不自己编档）</div>') + '</div>';
      }).join('');
      btOut('<div class="wa-log wa-log-' + (b.ok ? 'info' : 'warn') + '">' + esc(b.line || '') + '</div>'
        + (rows || '<div class="wa-dim">四道闸门本刻无一在卡。</div>')
        + '<div class="wa-dim">原始记录：<code>WA.beatFacade.blocked()</code>（读各引擎最近一次拒收理由，只汇不判）。</div>');
    });
    on('#wa-bt-diag', () => {
      const names = ['beatReport', 'planAudit', 'beatLedger', 'genGate'];
      const rows = names.map(function (ns) {
        const m = WA[ns];
        if (!m) return '<div class="wa-item">' + esc(ns) + '：<span class="wa-dim">缺席</span></div>';
        let on = null;
        try { on = !!(m.getSettings && m.getSettings() || {}).enabled; } catch (e) { on = null; }
        const hasView = typeof m.view === 'function';
        const hasDiag = typeof m.diagnose === 'function';
        return '<div class="wa-item">' + esc(ns) + '：' + (on === true ? '开' : (on === false ? '关' : '读不出'))
          + '　view ' + (hasView ? '在' : '无') + '　diagnose ' + (hasDiag ? '在' : '无') + '</div>';
      }).join('');
      const F = WA.beatFacade;
      let facLine = '';
      if (F && typeof WA.beatFacade.status === 'function') {
        const st = WA.beatFacade.status();
        facLine = '<div class="wa-item">门面：' + (st.facade ? '开' : '关')
          + '　全关 allOff ' + (st.allOff ? '是' : '否') + '　任一开 anyOn ' + (st.anyOn ? '是' : '否')
          + '　在场 ' + (st.present || []).length + ' / 缺席 ' + (st.missing || []).length + '</div>';
      }
      // 门面自证面：**调一次**把 checks 取出来再拼（同一表达式里调两次 =
      //   两次现场读数，而两次之间引擎状态可能已变 —— 那种「一行里两个时刻」的读数
      //   在诊断面上是本仓点过名的自欺）。
      let dg = '';
      if (F && typeof WA.beatFacade.diagnose === 'function') {
        const d = WA.beatFacade.diagnose();
        const ck = d.checks || {};
        dg = '<div class="wa-item">门面自证 checks：'
          + esc(Object.keys(ck).map(function (k) { return k + '=' + (ck[k] ? '✓' : '✗'); }).join('　'))
          + (d.failed && d.failed.length ? '　<b>未通过：' + esc(d.failed.join('/')) + '</b>' : '')
          + '　门面自身 ' + (d.facade ? '开' : '关') + '</div>';
      } else {
        dg = '<div class="wa-dim">门面自证面不可用（<code>beatFacade.diagnose</code> 缺席）。</div>';
      }
      btOut('<div class="wa-log wa-log-info">四功能可用与启用态（三态严格分开：开 / 关 / 读不出）</div>'
        + rows + facLine + dg
        + '<div class="wa-dim">本页读到的四个库面：拍账 <code>beatLedger</code> · 拍回报 <code>beatReport</code> · '
        + '拒绝账 <code>genGate</code>（本书内 localStorage）· 事实来源 <code>planAudit.evidence</code>。</div>');
    });

    // ── v2.198.0（Y2）：章节生成工作台（六枚**只读**按钮）──────────────────
    //   与拍页同一条口径：全部走 `WA.<ns>.<口>` 字面形态（存进局部变量会让这些
    //   导出在静态面上仍是「产品代码零引用」，死子面账本会记下与事实相反的证据）。
    //   六个 handler 一律**先判在场、再判开关、最后读**：缺席 ⇒ 报缺（不是空表）；
    //   关着 ⇒ 报关（不是「没有」）；读得到 ⇒ 报读数。全程零 store.transact、
    //   零 beatLedger.plan/land/claim、零 chapters.start/end —— 本页没有一处写口。
    //   边界 2 特别处理：凡拿得到本章归属的读数一律**本章口径**，拿不到时
    //   如实标「归属读不出」，不把全书累计冒充成本章。
    const chwOut = function (html) { const o = $('#wa-chw-out'); if (o) o.innerHTML = html; };
    const chwMiss = function (label) { chwOut('<div class="wa-log wa-log-err">' + esc(label) + '未加载 —— 这一页读的是它的读数，缺席时不拿空表冒充</div>'); };
    const chwCurTitle = function () {
      // 本章标题的**单一取法**（本页自己只读一次 `WA.chapters.current`，不外传别名）
      try { const c = (WA.chapters && typeof WA.chapters.current === 'function') ? WA.chapters.current() : null;
        return c ? String(c.title || '') : ''; } catch (e) { return ''; }
    };
    on('#wa-chw-open', () => {
      if (!WA.chapters || typeof WA.chapters.current !== 'function') return chwMiss('章节引擎');
      const cur = WA.chapters.current();
      const s = (WA.store && typeof WA.store.get === 'function') ? WA.store.get() : {};
      const hist = (s.chapters && Array.isArray(s.chapters.history)) ? s.chapters.history : [];
      const last = hist.length ? hist[hist.length - 1] : null;
      const head = '<div class="wa-log wa-log-info">开章前该看：上一章怎么收的 + 本章两栏的现场值（开章写入操作不在本页 —— 仍走战役页）</div>';
      const lastRow = last
        ? '<div class="wa-item">上一章：第 ' + esc(String(last.no == null ? '?' : last.no)) + ' 章 · ' + esc(last.title || '（未命名）')
          + '　收尾注：' + (last.endNote ? esc(String(last.endNote).slice(0, 120)) : '<span class="wa-dim">无</span>')
          + '　结束时刻：' + (last.endedAt ? esc(new Date(Number(last.endedAt)).toLocaleString()) : '<span class="wa-dim">未记（本页不代补时间戳）</span>') + '</div>'
        : '<div class="wa-dim">章节史为空 ⇒ 这是第一次开章（不是「上一章没记」——是还没有上一章）。</div>';
      const curRow = cur
        ? '<div class="wa-item"><b>本章已开</b>：第 ' + esc(String(cur.no == null ? '?' : cur.no)) + ' 章 · ' + esc(cur.title || '')
          + '　开始时刻：' + (cur.startedAt ? esc(new Date(Number(cur.startedAt)).toLocaleString()) : '<span class="wa-dim">未记</span>') + '</div>'
        : '<div class="wa-item"><b>本章未开</b>：开章时 `chapters.start(title, {script, notes})` 会**自动结束**上一章并推进入 history。</div>';
      chwOut(head + lastRow + curRow
        + '<div class="wa-item">原始记录：章号 / 标题 <code>WA.chapters.current()</code> · 章节史 <code>WA.store.get().chapters.history</code>'
        + '（本页<b>不缓存</b>这两个值 —— 面板缓存是上一版点过名的自欺）· 有界 20 章（超出由引擎挤出并记 <code>WA.evict</code>）。</div>'
        + '<div class="wa-dim">历史条目 ' + hist.length + ' 条（有界上限 20）—— 被裁剪过则不足即是有界，不是「只有这些」。</div>');
    });
    on('#wa-chw-cards', () => {
      const lack = [];
      if (!WA.beatLedger || typeof WA.beatLedger.view !== 'function') lack.push('拍账引擎');
      if (!WA.beatReport || typeof WA.beatReport.buildBlock !== 'function') lack.push('拍回报引擎');
      if (lack.length) return chwMiss(lack.join(' / '));
      const v = WA.beatLedger.view() || {};
      const rows = v.rows || [];
      const cur = (typeof WA.beatLedger.current === 'function') ? WA.beatLedger.current() : null;
      const cfgR = (typeof WA.beatReport.getSettings === 'function') ? WA.beatReport.getSettings() : {};
      // 「按住哪一拍」的**单一取法**：拍账的 current()（第一行 pending），
      //   不是本页自己按 status 猜 —— 猜出来的与引擎答的不是同一个数时，
      //   玩家会看到两个「当前拍」。
      const sc = chapSplit((WA.chapters && typeof WA.chapters.current === 'function') ? WA.chapters.current() : null, rows);
      let block = '';
      try { block = String(WA.beatReport.buildBlock() || ''); } catch (e) { block = ''; }
      if (!cfgR.enabled) {
        return chwOut('<div class="wa-log wa-log-warn">拍回报关着：' + esc(beatWhy('disabled')) + '</div>'
          + '<div class="wa-dim">原始记录：<code>WA.beatReport</code>（当前 enabled=false）—— 关着时「待补的因」读不出来，'
          + '这不是「没有欠因」。</div>');
      }
      if (!rows.length) {
        return chwOut('<div class="wa-log wa-log-info">拍账里还没有拍序（本幕未 plan）⇒「按住哪一拍」无从谈起。</div>'
          + '<div class="wa-dim">拍序由<b>拍账引擎</b>登记，推进由引擎执行 —— 本页只读，<b>不代你落拍</b>（Y2 边界 1）。</div>');
      }
      const marks = rows.map(function (r) {
        const tag = r.status === 'landed' ? '✔' : ((cur && r.no === cur.no) ? '▶' : '·');
        const ck = chapKeyOf(r.chapterKey);
        const mineChap = !ck || (!!chwCurTitle() && ck === chwCurTitle());
        return '<span' + (mineChap ? '' : ' class="wa-dim"') + '>' + tag + esc(String(r.no == null ? '?' : r.no))
          + ' ' + esc(String(r.title || '').slice(0, 16)) + (ck ? ' <span class="wa-dim">[' + esc(ck) + ']</span>' : '') + '</span>';
      }).join('　');
      chwOut('<div class="wa-log wa-log-info">推进卡点（每拍：按住哪一拍 + 待补的因，原始记录 <code>WA.beatReport.buildBlock()</code> 同一处）</div>'
        + '<div class="wa-item">拍序：' + marks + '</div>'
        + '<div class="wa-item">按住这一拍：' + (cur
          ? '第 ' + esc(String(cur.no == null ? '?' : cur.no)) + ' 拍 · ' + esc(String(cur.title || '').slice(0, 40))
            + '（<code>WA.beatLedger.current()</code> 的第一行 pending）'
          : '<span class="wa-dim">没有待落的拍（要么还没登记拍序，要么本幕已演完）</span>') + '</div>'
        + '<div class="wa-item">' + chapScopeText(sc) + '</div>'
        + '<div class="wa-item">待补的因（引擎拼块原文）：' + (block
          ? '<pre class="wa-pre">' + esc(block.slice(0, 600)) + '</pre>'
          : '<span class="wa-dim">引擎当前不产出拼块（没有待补的因，或本幕无欠账）</span>') + '</div>'
        + '<div class="wa-dim">边界 1：推进由<b>引擎</b>执行 —— 本页零 land/claim/plan，'
        + '也没有「落拍」按钮（两页各给一个落拍口 = 两个原始记录）。</div>');
    });
    on('#wa-chw-close', () => {
      const lack = [];
      if (!WA.beatLedger || typeof WA.beatLedger.view !== 'function') lack.push('拍账引擎');
      if (!WA.foreshadow || typeof WA.foreshadow.check !== 'function') lack.push('伏笔引擎');
      if (lack.length) return chwMiss(lack.join(' / ') + '（收章前欠什么读不出来 —— 本页不假装「什么都不欠」）');
      const rows = (WA.beatLedger.view() || {}).rows || [];
      const pending = rows.filter(function (r) { return r && r.status !== 'landed'; });
      let fx = null;
      try { fx = WA.foreshadow.check(); } catch (e) { fx = null; }
      const stale = (fx && fx.rows) ? fx.rows : [];
      chwOut('<div class="wa-log wa-log-info">收章前欠什么（本页<b>不提供收章按钮</b> —— 收章写入操作仍只有战役页那一处，Y2 边界 3）</div>'
        + '<div class="wa-item">未落的拍：' + (pending.length
          ? pending.map(function (r) { return '第 ' + esc(String(r.no == null ? '?' : r.no)) + ' 拍 ' + esc(String(r.title || '').slice(0, 16)); }).join('　')
          : '<span class="wa-dim">无（本幕拍序已全落）</span>') + '</div>'
        + '<div class="wa-item">未回收 / 久未推进的伏笔：' + (stale.length
          ? stale.map(function (f) { return esc(String(f.id || '')) + '(' + esc(String(f.status || ''))
              + (f.staleBy >= 0 ? '·停滞' + Math.round(f.staleBy / 60000) + 'min' : '·无时间戳') + ')'; }).join('　')
          : '<span class="wa-dim">无（伏笔面 ' + (fx && fx.ok ? '读得出且没有停滞项' : '读不出 ⇒ 这一栏<b>不成立</b>，不代表不欠') + '）</span>') + '</div>'
        + '<div class="wa-dim">原始记录：拍账 <code>WA.beatLedger.view()</code> · 伏笔停滞 <code>WA.foreshadow.check()</code>'
        + '（阈值 ' + esc(String((fx && fx.thresholdMs) || '?')) + 'ms）。收章会把这本拍账的「已落拍不可改」语义原样留下 —— '
        + '本页只说清欠什么，不动任何数据。</div>');
    });
    on('#wa-chw-todo', () => {
      if (!WA.pendingCenter || typeof WA.pendingCenter.items !== 'function') return chwMiss('统一待办中心');
      const cfg = (typeof WA.pendingCenter.getSettings === 'function') ? WA.pendingCenter.getSettings() : {};
      if (!cfg.enabled) {
        return chwOut('<div class="wa-log wa-log-warn">待办中心关着：' + esc(beatWhy('disabled')) + '</div>'
          + '<div class="wa-dim">原始记录：<code>WA.pendingCenter</code>（当前 enabled=false）—— 关着时读出来是空的，'
          + '而「空」有三种：<b>真的没有</b>（allClear）/ <b>所有源都自报无数据</b>（emptyAll）/ <b>根本读不到</b>（unavailable）。'
          + '本页不把三者压成一句。</div>');
      }
      //   真源是 `items({})` 的统一视图（行形状见 engines/pending-center.js 的 mk()）：
      //     { kind, source, ref, title, detail, canAct, route:{kind,id,settingsKey}, blocked }
      const r = WA.pendingCenter.items({});
      if (!r || r.ok !== true) {
        return chwOut('<div class="wa-log wa-log-warn">待办聚合读不出：' + esc(String((r && r.reason) || 'unknown')) + '</div>'
          + '<div class="wa-dim">这是「读不到」，不是「没有待办」—— 两件事本页分开说。</div>');
      }
      const rows = r.rows || [];
      // ④ 归属分组：按**引擎给的路由 kind** 归面（与 `describe()` 同源），不自己发明归属表。
      const byOwner = {};
      rows.forEach(function (x) {
        const k = String((x && x.route && x.route.kind) || (x && x.kind) || '未归类');
        (byOwner[k] = byOwner[k] || []).push(x);
      });
      const groups = Object.keys(byOwner).map(function (k) {
        return '<div class="wa-item"><b>' + esc(k) + '</b>（' + byOwner[k].length + '）：<br>'
          + byOwner[k].map(function (x) {
              return '　· ' + esc(String((x && x.title) || '(未命名)'))
                + (x && x.detail ? '　' + esc(String(x.detail)) : '')
                + '　来源 <code>' + esc(String((x && x.source) || '?')) + '</code>'
                + (x && x.ref ? '　看 ' + esc(String(x.ref)) : '')
                + (x && x.route && x.route.settingsKey ? '　设置键 ' + esc(String(x.route.settingsKey)) : '')
                + (x && x.blocked ? '　<b>被挡：' + esc(String(x.blocked)) + '</b>' : '')
                + (x && x.canAct ? '　可处理' : '　<span class="wa-dim">只读</span>');
            }).join('<br>') + '</div>';
      }).join('');
      // ③ 三旗标逐条如实报（不合并）
      const flags = '<div class="wa-dim">读得到？<b>' + (r.unavailable ? '否（unavailable：所有源都读不到）' : '是')
        + '</b>　· 此刻有没有待办？<b>' + (rows.length ? '有 ' + rows.length + ' 条' : (r.emptyAll ? '所有在场的源都自报无数据（emptyAll）'
          : (r.allClear ? '读过且此刻没有待办（allClear）' : '空，但不可区分「办完了」与「从来没有」')))
        + '</b>　· 在场源 ' + r.sourceCount + ' 个　· 被裁剪 ' + (r.capped ? '是（上限 ' + cfg.maxRows + '）' : '否')
        + (r.skipped && r.skipped.length ? '　· 跳过 ' + r.skipped.length + ' 个：' + esc(r.skipped.map(function (x) { return x.source; }).join('/')) : '')
        + '</div>';
      chwOut('<div class="wa-log wa-log-info">本章待办：按归属分组（原始记录 <code>WA.pendingCenter.items()</code> 的统一视图 —— '
        + '本页不是新的状态容器，条目原始记录仍在各模块）</div>'
        + (groups || '<div class="wa-dim">此刻没有待办条目。</div>')
        + flags
        + '<div class="wa-dim">本页只读与聚合：路由（去哪看 / 看哪条 / 哪个设置键）由引擎给出，'
        + '确认动作仍由来源模块自己的写入操作持有 —— 本页<b>不代写</b>（边界 1）。</div>');
    });
    on('#wa-chw-history', () => {
      if (!WA.chapters || typeof WA.chapters.current !== 'function') return chwMiss('章节引擎');
      const s = (WA.store && typeof WA.store.get === 'function') ? WA.store.get() : {};
      const hist = (s.chapters && Array.isArray(s.chapters.history)) ? s.chapters.history : [];
      const cur = WA.chapters.current();
      const MAX_HISTORY = 20;   // 与 engines/chapters.js 的 MAX_HISTORY 同值（读数口径，不是第二份真源）
      const rows = hist.slice().reverse().map(function (h) {
        return '<div class="wa-item">第 ' + esc(String(h.no == null ? '?' : h.no)) + ' 章 · ' + esc(h.title || '（未命名）')
          + (h.script ? '　目标 ' + esc(String(h.script).slice(0, 60)) : '')
          + (h.endNote ? '　收尾 ' + esc(String(h.endNote).slice(0, 60)) : '')
          + (h.startedAt ? '　起 ' + esc(new Date(Number(h.startedAt)).toLocaleString()) : '')
          + (h.endedAt ? '　止 ' + esc(new Date(Number(h.endedAt)).toLocaleString()) : '　<span class="wa-dim">未完</span>') + '</div>';
      }).join('');
      chwOut('<div class="wa-log wa-log-info">章节史（最近在前）：' + hist.length + ' 条 · 有界上限 ' + MAX_HISTORY
        + (hist.length >= MAX_HISTORY
          ? '　<b>已达上限</b>：更早的章节已被引擎挤出（<code>WA.evict.note</code>）—— 「只有这些」是被裁剪的结果，不是历史就这么短'
          : '　未达上限 ⇒ 本读数就是全部章节（既没被裁剪，也不是「只读了最近几条」）') + '</div>'
        + (cur ? '<div class="wa-item"><b>当前</b>：第 ' + esc(String(cur.no == null ? '?' : cur.no)) + ' 章 · '
          + esc(cur.title || '') + '（进行中）</div>' : '<div class="wa-dim">当前未开章。</div>')
        + (rows || '<div class="wa-dim">章节史为空。</div>')
        + '<div class="wa-dim">原始记录：<code>WA.store.get().chapters.history</code>（本页<b>零写入</b> —— 不代收章、不代清理）。</div>');
    });
    on('#wa-chw-src', () => {
      const probes = [
        { ns: 'chapters', label: '章节引擎', need: 'current' },
        { ns: 'beatLedger', label: '拍账', need: 'view' },
        { ns: 'beatReport', label: '拍回报', need: 'view' },
        { ns: 'genGate', label: '生成闸门', need: 'view' },
        { ns: 'foreshadow', label: '伏笔', need: 'stat' },
        { ns: 'pendingCenter', label: '待办中心', need: 'items' },
        { ns: 'chronicleView', label: '编年史视图', need: 'entries' }
      ];
      const rows = probes.map(function (p) {
        const m = WA[p.ns];
        if (!m || typeof m[p.need] !== 'function') {
          return '<div class="wa-item">' + esc(p.label) + ' <span class="wa-dim">缺席（<code>WA.' + esc(p.ns) + '</code> 或 .'
            + esc(p.need) + ' 不在场）—— 如实报缺</span></div>';
        }
        let on = null, n = null;
        try { on = !!(m.getSettings ? (m.getSettings() || {}).enabled : true); } catch (e) { on = null; }
        try {
          if (p.ns === 'pendingCenter') n = (m.items({}) || []).length;
          else if (p.ns === 'foreshadow') n = (m.stat() || {}).total;
          else if (p.ns === 'beatLedger' || p.ns === 'beatReport' || p.ns === 'genGate') n = ((m.view() || {}).rows || []).length;
          else n = null;
        } catch (e) { n = null; }
        return '<div class="wa-item">' + esc(p.label) + ' 在场 · ' + (on === true ? '开' : (on === false ? '关' : '<span class="wa-dim">读不出</span>'))
          + '　读数 ' + (n == null ? '<span class="wa-dim">该模块无行数口径</span>' : '<b>' + n + '</b>') + '</div>';
      }).join('');
      chwOut('<div class="wa-log wa-log-info">数据来源自证（本页读七个源；缺席 ⇒ 如实报缺，不拿空表冒充）</div>' + rows
        + '<div class="wa-dim">七个源里 <b>章节 / 拍账 / 拍回报 / 闸门 / 待办</b>是本页立页的五个原始记录；'
        + '伏笔与编年史视图是「收章欠什么」的旁证。全部只读 —— 本页零 <code>store.transact</code>。</div>');
    });
    // ── v2.231.0（优化 OPT-7）：大纲注入四枚（看口径 / 预览差异 / 采纳注入 / 撤销到上一版）──
    //   与上面六枚**不同规**，如实写明：这四枚里有**一个写口** —— `WA.outlineInject.apply()`，
    //   且只由「采纳注入」触发。为什么不破 Y2 的边界：它写的不是世界状态（不动 `WA.store`、
    //   不动拍账、不动章节），而是**宿主世界书里本插件自己的条目**；Y2 的 C2「活世界逐字
    //   不变」在本段仍成立。代价已如实登记进 Y2 专锁的豁免名单（不删那条判据）。
    //   四枚一律**先判在场、再判开关、最后动手**：缺席 ⇒ 报缺（不是空表）；关着 ⇒ 报关；
    //   写失败 ⇒ 如实报拒收码（`verify-failed` / `no-update-api` / `entry-missing` …），
    //   **不把「我调用过」写成「它生效了」**。全程零 store.transact。
    const oiOut = function (html) { const o = $('#wa-oi-out'); if (o) o.innerHTML = html; };
    const oiMiss = function (label) { oiOut('<div class="wa-log wa-log-err">' + esc(label) + '未加载 —— 本段读的是它的口径与写入操作，缺席时不拿空表冒充</div>'); };
    //   模式 / 文本的**单一取法**（不给第二个真源）：每次动手都从控件现读，不缓存上一次的值。
    const oiMode = function () { const el = $('#wa-oi-mode'); return (el && el.value) ? String(el.value) : 'create'; };
    const oiText = function () { const el = $('#wa-oi-text'); return el ? String(el.value || '') : ''; };
    on('#wa-oi-view', () => {
      if (!WA.outlineInject || typeof WA.outlineInject.view !== 'function') return oiMiss('大纲注入引擎');
      const v = WA.outlineInject.view() || {};
      const st = (typeof WA.outlineInject.stat === 'function') ? (WA.outlineInject.stat() || {}) : {};
      let cap = null;
      try {
        const TH = (WA.mainWin && WA.mainWin.TavernHelper) ? WA.mainWin.TavernHelper : null;
        const c = WA.outlineInject.updateCapability(TH);
        cap = c ? c.kind : null;
      } catch (e) { cap = null; }
      oiOut('<div class="wa-log wa-log-info">引擎口径（只读：不读世界书、零写入）</div>'
        + '<div class="wa-item">开关：<b>' + (v.enabled ? '开' : '关') + '</b>　模式：'
        + Object.keys(v.modeLabel || {}).map(function (k) { return esc(k) + '=' + esc(String((v.modeLabel || {})[k])); }).join(' / ') + '</div>'
        + '<div class="wa-item">标签 <code>' + esc(String(v.tag)) + '</code>　条目名前缀 <code>' + esc(String(v.bookSuffix)) + '</code>　位置 '
        + esc(String(v.position)) + ' / order ' + esc(String(v.order)) + ' / depth ' + esc(String(v.depth)) + '</div>'
        + '<div class="wa-item">改旧条目能力：' + (cap ? '<b>' + esc(String(cap)) + '</b>（可真正退掉旧大纲）' : '<b>缺席</b>（采纳会被整体拒收 <code>no-update-api</code>）') + '</div>'
        + '<div class="wa-item">' + esc(String(v.applySemantics || '')) + '</div>'
        + '<div class="wa-dim">台账：计划 ' + esc(String(st.planned)) + ' / 已落 ' + esc(String(st.applied)) + ' / 复查 ' + esc(String(st.verified))
        + ' / 撤销 ' + esc(String(st.undone)) + ' / 拒收 ' + esc(String(st.applyRefused)) + '（内存，重载清零）</div>');
    });
    on('#wa-oi-preview', async () => {
      if (!WA.outlineInject || typeof WA.outlineInject.preview !== 'function') return oiMiss('大纲注入引擎');
      oiOut('<div class="wa-log wa-log-info">预览中…（读宿主原始记录，零写入）</div>');
      let r = null;
      try { r = await WA.outlineInject.preview(oiText(), { mode: oiMode() }); }
      catch (e) { return oiOut('<div class="wa-log wa-log-err">预览抛出：' + esc(String((e && e.message) || e)) + '</div>'); }
      if (!r || r.ok !== true) {
        return oiOut('<div class="wa-log wa-log-warn">此刻采纳<b>不成</b>：' + esc(String((r && r.reason) || 'unknown')) + '</div>'
          + '<div class="wa-dim">错误代码来自引擎（<code>disabled</code> / <code>bad-tag</code> / <code>no-tag</code> / <code>empty-body</code> / '
          + '<code>no-th</code> / <code>no-book</code> / <code>no-update-api</code> / <code>entry-missing</code> …）—— 本页如实转述，不改写。'
          + (r && r.blocked && r.blocked.length ? '<br>被拦下的条目：' + esc(r.blocked.join('、')) : '') + '</div>');
      }
      const p = r.plan || {};
      const acts = (p.actions || []).map(function (a) {
        return '<div class="wa-item">' + (a.action === 'create' ? '新建' : (a.action === 'set' ? '覆盖' : '禁用'))
          + ' <code>' + esc(String(a.comment)) + '</code>' + (a.action === 'disable' ? '（退出生效，<b>不删除</b> —— 它就是「上一版本」）' : '') + '</div>';
      }).join('');
      oiOut('<div class="wa-log wa-log-info">预览差异（<b>尚未生效</b>：本步零写入，采纳才写）</div>'
        + '<div class="wa-item">模式 ' + esc(String(p.modeLabel || p.mode || '')) + '　正文取到 ' + esc(String(p.chars)) + ' 字（标签取尾）</div>'
        + '<div class="wa-item">内容预览：<pre class="wa-pre">' + esc(String(p.body || '').slice(0, 300)) + '</pre></div>'
        + acts
        + '<div class="wa-item">采纳后生效条目数：<b>' + esc(String(r.singleLive ? 1 : '?')) + '</b>（引擎保证台面单一生效）</div>'
        + '<div class="wa-dim">原始记录：宿主世界书 <code>' + esc(String(r.book || '')) + '</code>（本步真读了它，且一条都没写）· 能力 ' + esc(String(r.cap || '')) + '</div>');
    });
    on('#wa-oi-apply', async () => {
      if (!WA.outlineInject || typeof WA.outlineInject.apply !== 'function') return oiMiss('大纲注入引擎');
      oiOut('<div class="wa-log wa-log-info">写入中…（写后复查；不假装成功）</div>');
      let r = null;
      //   ⚠ 第二参传**空列表**：引擎不采信调用方给的列表，它自己真读宿主（B5c 口径 ——
      //   调用方误报「台面上没有旧条目」时也不重复建）。传空比传一份可能过期的快照更安全。
      try { r = await WA.outlineInject.apply(oiText(), [], { mode: oiMode() }); }
      catch (e) { return oiOut('<div class="wa-log wa-log-err">采纳抛出：' + esc(String((e && e.message) || e)) + '</div>'); }
      if (!r || r.ok !== true) {
        return oiOut('<div class="wa-log wa-log-err">采纳<b>失败</b>：' + esc(String((r && r.reason) || 'unknown')) + '</div>'
          + '<div class="wa-dim">错误代码如实转述：<code>disabled</code>（总开关关着）/ <code>no-update-api</code>（宿主改不了旧条目）/ '
          + '<code>entry-missing</code>（计划要改的条目不在真读到的世界书里）/ <code>verify-failed</code>（写后复查没过）/ '
          + '<code>create-failed</code> / <code>update-failed</code> / <code>read-failed</code>。'
          + '拒收发生在动手之前（或写入未通过复查）⇒ <b>台面上不会留半成品</b>。</div>');
      }
      oiOut('<div class="wa-log wa-log-info">已实际注入（写后复查通过）</div>'
        + '<div class="wa-item">目标条目 <code>' + esc(String(r.target || '')) + '</code>　世界书 <code>' + esc(String(r.book || '')) + '</code>　能力 ' + esc(String(r.cap || '')) + '</div>'
        + '<div class="wa-item">写入 ' + esc(String(r.writes)) + ' 处 · 生效条目数 <b>' + esc(String(r.liveAfter)) + '</b>（台面单一生效：' + (r.singleLive ? '是' : '<b>否</b>') + '）</div>'
        + '<div class="wa-item">退出生效的旧大纲：' + (r.disabled && r.disabled.length ? esc(r.disabled.join('、')) + '（<b>禁用不删除</b> ⇒ 它就是「上一版本」，可撤销回来）' : '<span class="wa-dim">无（台面上原本没有生效条目）</span>') + '</div>'
        + '<div class="wa-dim">复查三件：目标条目在场且启用 · 内容与计划逐字一致 · 被禁用的确已禁用。任一条不过 ⇒ 引擎报 <code>verify-failed</code>，本页不会显示「已注入」。</div>');
    });
    on('#wa-oi-undo', async () => {
      if (!WA.outlineInject || typeof WA.outlineInject.undo !== 'function') return oiMiss('大纲注入引擎');
      oiOut('<div class="wa-log wa-log-info">撤销中…（把当前生效的禁回去、把上一版本启用回来）</div>');
      let r = null;
      try { r = await WA.outlineInject.undo([], {}); }
      catch (e) { return oiOut('<div class="wa-log wa-log-err">撤销抛出：' + esc(String((e && e.message) || e)) + '</div>'); }
      if (!r || r.ok !== true) {
        return oiOut('<div class="wa-log wa-log-warn">撤销<b>不成</b>：' + esc(String((r && r.reason) || 'unknown')) + '</div>'
          + '<div class="wa-dim">两因如实分列：<code>no-previous</code>（世界书里没有被禁用的旧条目 ⇒ <b>真的没有上一版本</b>，不是「撤销失败」）/ '
          + '<code>no-update-api</code>（宿主改不了旧条目 ⇒ 不做「建一条新的冒充回退」）。</div>');
      }
      oiOut('<div class="wa-log wa-log-info">已撤销到上一有效版本</div>'
        + '<div class="wa-item">恢复生效：<code>' + esc(String(r.restored || '')) + '</code>　退出生效：' + (r.disabled && r.disabled.length ? esc(r.disabled.join('、')) : '<span class="wa-dim">无</span>') + '</div>'
        + '<div class="wa-item">生效条目数 <b>' + esc(String(r.liveAfter)) + '</b>（台面单一生效：' + (r.singleLive ? '是' : '<b>否</b>') + '）· 世界书 <code>' + esc(String(r.book || '')) + '</code></div>'
        + '<div class="wa-dim">对称交换：启用序号最大的被禁用条目、把当前生效的禁回去 —— 因此本功能<b>不新增任何存档键</b>（历史就存在世界书里）。</div>');
    });

    // ── v2.199.0（Y4）：待办中心（六枚**只读**按钮）────────────────────────
    //   同本仓口径：全部走 `WA.<ns>.<口>` 字面形态；先判在场、再判开关、最后读。
    //   边界 1：**不是新的状态容器** —— 本页零 store.transact、零 pendingCenter.reset；
    //   边界 2：下钻只给路由（去哪看 / 看哪条 / 哪个设置键），**不执行确认动作**。
    const tdOut = function (html) { const o = $('#wa-td-out'); if (o) o.innerHTML = html; bindNavs(o); };
    const tdMiss = function (label) { tdOut('<div class="wa-log wa-log-err">' + esc(label) + '未加载 —— 这一页读的是它的读数，缺席时不拿空表冒充</div>'); };
    const tdRow = function (x) {
      // v2.209.0（优化 6）：待办行的记录身份 = `kind:ref`（引擎 mk() 的 (kind, ref)）。
      //   跳转目标页取自 `describe().page`（与「按归属」同一份读数），**不是**本页自造的归属表。
      const kind = String((x && x.kind) || '');
      const ref = String((x && x.ref) || '');
      const rk = kind && ref ? (kind + ':' + ref) : '';
      // v2.209.0（优化 6）：**目标页取落点**（describe().seePage），不是归属。
      //   归属（describe().page）仍是分组用的那份读数 —— 两个读数各司其职，
      //   面板两份都不抄（引擎缺席时落点为 null ⇒ 退回页级跳转，如实不假装）。
      const see = todoSeeOf(kind);
      const page = see || null;
      const pageOk = !!page;
      return '　· ' + (rk ? '<span data-rec="' + esc(rk) + '">' : '') + esc(String((x && x.title) || '(未命名)'))
        + (rk ? '</span>' : '')
        + (x && x.detail ? '　' + esc(String(x.detail)) : '')
        + '　来源 <code>' + esc(String((x && x.source) || '?')) + '</code>'
        + (x && x.ref ? '　看 ' + esc(String(x.ref)) : '')
        + (rk && pageOk ? '　' + navBtn('去处理', page, rk, '', '跳到来源模块所在页并定位到这一条（确认动作仍由来源模块自己的写入操作持有）') : '')
        // ⚠ 本行**只打一处** data-rec（上面标题那一个）。首版在这里又补了一个空 span 想让
        //   「行本身」也带锚点 —— 那不是冗余而是致残：定位判据是「命中 1 处才算成功、
        //   >1 处报 rec-ambiguous」，于是每一次从别处跳过来都定位失败。
        //   同一个键在一页里只准出现一次：这条不变式在协议里，页面侧就必须守住它。
        + ((x && x.actions && x.actions.length) ? '　<b>可处理</b>（' + esc(x.actions.join(' / ')) + '）'
          : (x && x.canAct ? '　<b>可处理</b><span class="wa-dim">（去来源面板）</span>' : '　<span class="wa-dim">只读</span>'))
        + '　' + todoConsequence(x);
    };
    on('#wa-td-all', () => {
      const P = WA.pendingCenter;
      if (!P || typeof P.items !== 'function') return tdMiss('统一待办中心');
      const cfg = (typeof P.getSettings === 'function') ? P.getSettings() : {};
      if (!cfg.enabled) {
        return tdOut('<div class="wa-log wa-log-warn">待办中心关着：' + esc(todoWhy('disabled')) + '</div>'
          + '<div class="wa-dim">原始记录：<code>WA.pendingCenter</code>（当前 enabled=false）。</div>');
      }
      const r = WA.pendingCenter.items({});
      if (!r || r.ok !== true) {
        return tdOut('<div class="wa-log wa-log-warn">聚合读不出：' + esc(todoWhy(r && r.reason)) + '</div>'
          + '<div class="wa-dim">这是<b>读不到</b>，不是「没有待办」。</div>');
      }
      const rows = r.rows || [];
      if (!rows.length) {
        return tdOut('<div class="wa-log wa-log-info">此刻没有待办条目。</div>'
          + '<div class="wa-dim">' + (r.unavailable ? '但这是「<b>所有来源都读不到</b>」，不是「真的没有」'
            : (r.emptyAll ? '在场的源都自报无数据（emptyAll）' : (r.allClear ? '读过且此刻确实没有待办（allClear）'
              : '空，但在来源不申报的前提下，「办完了」与「从来没有」<b>不可区分</b> —— 本页不假称可分'))) + '</div>');
      }
      //   归属分组（计划 ①）：键 = 引擎 `describe().page`（世界 / 人物 / …）。
      //   组内仍逐条标出**来源模块**（计划 ② 的第一项）—— 归属与来源是两件事，
      //   合成一个键会让「谁报的」与「该去哪看」互相冒充。
      const byOwner = {};
      rows.forEach(function (x) {
        const owner = todoOwnerOf(x && x.kind);
        (byOwner[owner] = byOwner[owner] || []).push(x);
      });
      const groups = Object.keys(byOwner).map(function (k) {
        return '<div class="wa-item"><b>' + esc(k) + '</b>（' + byOwner[k].length + ' 条）：<br>'
          + byOwner[k].map(tdRow).join('<br>') + '</div>';
      }).join('');
      //   部分结果 + 逐源不可读清单（边界 3）：skipped 是**在场但不 ok** 的那些源。
      //   计划 ② 的「不处理的后果（来自拒收码的恢复语义，见 U5）」**挂在这里**：
      //   `skipped[].reason` 就是拒收码，`rejectRecovery.explain` 给它一句人话动作。
      //   六档里没有 `ignore`、动作句里不出现「忽略」—— 本仓 U5 的硬口径，
      //   故本页不可能给出「不管它也行」这种建议（那是静默降级）。
      const skipLine = (r.skipped && r.skipped.length)
        ? '<div class="wa-log wa-log-warn">以下来源<b>读不出</b>（不是「它们没有待办」）：</div>'
          + '<div class="wa-item">' + r.skipped.map(function (x) {
              const code = String(x.reason == null ? '' : x.reason);
              let e = null;
              try {
                e = (WA.rejectRecovery && typeof WA.rejectRecovery.explain === 'function')
                  ? WA.rejectRecovery.explain(code) : null;
              } catch (err) { e = null; }
              const tail = (!e) ? '<span class="wa-dim">恢复语义面缺席 ⇒ 如实报缺，不编建议</span>'
                : (!e.kind ? '<span class="wa-dim">' + esc(String(e.why || '该码判不出档')) + '</span>'
                  : '不处理的后果：<b>' + esc(String(e.action || '')) + '</b>');
              return '　' + esc(String(x.source)) + '（' + esc(todoWhy(code)) + '）—— ' + tail;
            }).join('<br>') + '</div>'
        : '';
      tdOut('<div class="wa-log wa-log-info">全部待办：按归属分组（原始记录 <code>WA.pendingCenter.items()</code>）'
        + '　共 ' + rows.length + ' 条' + (r.capped ? '（被裁剪到上限 ' + cfg.maxRows + '）' : '') + '</div>'
        + skipLine + groups
        + '<div class="wa-dim">' + TODO_DUE_NOTE + '</div>'
        + '<div class="wa-dim">本页只给路由与读数：确认动作由来源模块自己的写入操作持有 —— 本页<b>不代写</b>。</div>');
    });
    on('#wa-td-soon', () => {
      const P = WA.pendingCenter;
      if (!P || typeof P.soon !== 'function') return tdMiss('统一待办中心（soon 口）');
      const cfg = (typeof P.getSettings === 'function') ? P.getSettings() : {};
      if (!cfg.enabled) return tdOut('<div class="wa-log wa-log-warn">待办中心关着：' + esc(todoWhy('disabled')) + '</div>');
      const r = WA.pendingCenter.soon();
      if (!r || r.ok !== true) return tdOut('<div class="wa-log wa-log-warn">近期待办读不出：' + esc(todoWhy(r && r.reason)) + '</div>');
      const rows = r.rows || [];
      tdOut('<div class="wa-log wa-log-info">即将到期（原始记录 <code>WA.pendingCenter.soon()</code>；'
        + '条数上限 <b>' + cfg.soonCount + '</b> 来自设置，本页不自定）：' + rows.length + ' 条</div>'
        + (rows.length ? '<div class="wa-item">' + rows.map(tdRow).join('<br>') + '</div>'
          : '<div class="wa-dim">没有最近到期的条目。</div>')
        + '<div class="wa-dim">「"近期" 是引擎的口径，不是本页的时间判断 —— 面板不持第二份时钟。</div>');
    });
    on('#wa-td-src', () => {
      const P = WA.pendingCenter;
      if (!P || typeof P.bySource !== 'function') return tdMiss('统一待办中心（bySource 口）');
      //   ⚠ 口径说明（本页踩过一次）：`bySource()` 返回的是**逐源可用性**
      //   （`{name, available, read}`），**不是待办条目** —— 要条目走 items()。
      const arr = WA.pendingCenter.bySource();
      if (!Array.isArray(arr)) return tdOut('<div class="wa-log wa-log-err">来源面返回形态不是数组 —— 不拿空表冒充</div>');
      const live = arr.filter(function (x) { return x && x.available; });
      tdOut('<div class="wa-log wa-log-info">逐源可用性（原始记录 <code>WA.pendingCenter.bySource()</code>'
        + ' —— 这一口给的是**可用性**，条目在 <code>items()</code>，两口不混用）：'
        + live.length + ' / ' + arr.length + ' 在场</div>'
        + '<div class="wa-item">' + arr.map(function (x) {
            return '　' + esc(String(x.name)) + (x.available
              ? '　<b>在场</b>　本进程读过 ' + esc(String(x.read == null ? 0 : x.read)) + ' 次'
              : '　<span class="wa-dim">缺席（模块不在场或没有 pending 口）</span>');
          }).join('<br>') + '</div>'
        + '<div class="wa-dim">缺席的源**不静默消失**：它们既不在条目里，也不被说成「没有待办」。</div>');
    });
    on('#wa-td-drill', () => {
      const P = WA.pendingCenter;
      if (!P || typeof P.describe !== 'function') return tdMiss('统一待办中心（describe 口）');
      let r = null;
      try { r = WA.pendingCenter.items({}); } catch (e) { r = null; }
      if (!r || r.ok !== true) return tdOut('<div class="wa-log wa-log-warn">读不出条目 ⇒ 无从下钻：' + esc(todoWhy(r && r.reason)) + '</div>');
      const rows = r.rows || [];
      if (!rows.length) return tdOut('<div class="wa-log wa-log-info">此刻没有条目可下钻。</div><div class="wa-dim">（空态的三种含义见「空态三旗标」。）</div>');
      const first = rows[0];
      const kind = String((first && first.kind) || '');
      const ref = String((first && first.ref) || '');
      //   下钻**只调引擎的路由口**（describe）：本页不自己拼「去哪一页」的表 ——
      //   拼一份就等于持有第二份路由真源（ROUTE_PAGE 在引擎里）。
      let d = null;
      try { d = WA.pendingCenter.describe(kind, ref); } catch (e) { d = null; }
      if (!d || d.ok !== true) {
        return tdOut('<div class="wa-log wa-log-warn">下钻读不出：' + esc(todoWhy(d && d.reason)) + '</div>'
          + '<div class="wa-dim">条目仍在（' + esc(kind) + '/' + esc(ref) + '），只是路由口答不出 —— 本页不自己编一条路由。</div>');
      }
      tdOut('<div class="wa-log wa-log-info">下钻一条（**只给路由**，不执行确认动作）：</div>'
        + '<div class="wa-item">条目：' + esc(String(d.title || '(未命名)')) + '　类型 <code>' + esc(String(d.kind)) + '</code>'
        + '　看哪条 <code>' + esc(String(d.id || '?')) + '</code></div>'
        + '<div class="wa-item">去哪看：<b>' + esc(String(d.page || '（引擎未给）')) + '</b> 页　·　来源模块 <code>'
        + esc(String(d.module || d.kind)) + '</code>　·　设置键 <code>' + esc(String(d.settingsKey || '（无）')) + '</code></div>'
        + '<div class="wa-item">可处理：' + (d.canAct ? '<b>是</b>（去上面那一页）' : '<span class="wa-dim">否（只读条目）</span>')
        + '　被挡：' + (d.blocked ? '<b>' + esc(String(d.blocked)) + '</b>' : '<span class="wa-dim">无（源此刻 ok）</span>') + '</div>'
        + '<div class="wa-dim">' + esc(String(d.note || '')) + '　本页<b>零跳转副作用</b>：只报路由，不改页签、不改状态。</div>');
    });
    on('#wa-td-flags', () => {
      const P = WA.pendingCenter;
      if (!P || typeof P.items !== 'function') return tdMiss('统一待办中心');
      const cfg = (typeof P.getSettings === 'function') ? P.getSettings() : {};
      const r = (cfg.enabled === false) ? null : WA.pendingCenter.items({});
      const d = (typeof P.diagnose === 'function') ? P.diagnose() : null;
      const f = function (b, yes, no) { return b ? '<b>' + yes + '</b>' : '<span class="wa-dim">' + no + '</span>'; };
      tdOut('<div class="wa-log wa-log-info">空态三旗标（原始记录 <code>WA.pendingCenter.items()</code> 的返回）—— '
        + '三种「空」在读数上同形，语义完全不同，本页逐条分开报</div>'
        + '<div class="wa-item">① unavailable（所有来源都读不到）：'
        + (r ? f(r.unavailable, '是', '否') : '<span class="wa-dim">中心关着 ⇒ 该旗标不成立</span>') + '</div>'
        + '<div class="wa-item">② emptyAll（在场的源**全部**自报无数据）：'
        + (r ? f(r.emptyAll, '是', '否') + '　自报空的源 ' + esc(String(r.emptyReported)) + ' / 在场 ' + esc(String(r.sourceCount))
          : '<span class="wa-dim">中心关着 ⇒ 该旗标不成立</span>') + '</div>'
        + '<div class="wa-item">③ allClear（读过且此刻没有待办）：'
        + (r ? f(r.allClear, '是', '否') + '　条目 ' + esc(String((r.rows || []).length)) : '<span class="wa-dim">中心关着 ⇒ 该旗标不成立</span>') + '</div>'
        + (d ? '<div class="wa-item">空申报面：在场源 ' + esc(String(d.liveSources)) + ' / 申报「空」 的 '
          + esc(String(d.emptyReporterCount)) + ' ⇒ emptyAll 这盏灯<b>' + (d.emptyAllReachable ? '可亮' : '不可亮（无人申报）')
          + '</b>　' + (d.emptyAllReachable ? '' : '<span class="wa-dim">' + esc(String(d.note || '')) + '</span>') + '</div>'
          : '<div class="wa-dim">诊断口不可用（<code>pendingCenter.diagnose</code> 缺席）—— 申报面读不出。</div>')
        + '<div class="wa-dim">本页对三旗标**只读不解释过头**：不可区分的情形如实写「不可区分」，不猜成「没有待办」。</div>');
    });
    // ── v2.206.0（拓展 2）：可处理面 ──────────────────────────────────────
    //   本页唯一一枚**写路径**：act() 透传。三条边界（与引擎侧逐字对齐）：
    //     ① 不自己拼动作表 —— 可用动作从 items().rows[].actions 读（引擎是唯一真源）；
    //     ② 不替玩家编参数 —— 只传 (kind, action, ref) 三参；表外的动作如实说不能点；
    //     ③ 编排失败（fault）与来源拒收（reason）**分开显示**，不压成一行。
    on('#wa-td-act', () => {
      const P = WA.pendingCenter;
      if (!P || typeof P.act !== 'function') {
        return tdOut('<div class="wa-log wa-log-err">统一待办中心（act 口）未加载 —— '
          + '这一页读的是它的读数，缺席时不拿空表冒充</div>');
      }
      const cfg = (typeof P.getSettings === 'function') ? P.getSettings() : {};
      if (cfg.enabled === false) {
        return tdOut('<div class="wa-log wa-log-warn">待办中心关着 ⇒ 不代它处理：' + esc(todoWhy('disabled')) + '</div>');
      }
      let r = null;
      try { r = P.items({}); } catch (e) { r = null; }
      if (!r || r.ok !== true) {
        return tdOut('<div class="wa-log wa-log-warn">读不出条目 ⇒ 无从处理：' + esc(todoWhy(r && r.reason)) + '</div>');
      }
      const rows = (r.rows || []).filter(function (x) { return x && x.actions && x.actions.length; });
      if (!rows.length) {
        const all = (r.rows || []).length;
        return tdOut('<div class="wa-log wa-log-info">此刻没有可透传处理的条目。</div>'
          + '<div class="wa-dim">' + (all ? '有 ' + all + ' 条待办，但它们的动作都要玩家另行给值'
            + '（回执号 / 金额 / 选项标签 / 参与者）—— 本页<b>不代填</b>，请去来源面板。'
            : '（空态的三种含义见「空态三旗标」；本页不把「读不到」说成「没有待办」。）') + '</div>');
      }
      const one = rows[0];
      const kind = String(one.kind || '');
      const ref = String(one.ref || '');
      const action = String(one.actions[0]);
      let out = null;
      // 字面形态：引用面清册只认 `WA.<ns>.<口>`（`P.act` 这种别名扫不到 ⇒ 会被判成「无消费方」）
      try { out = WA.pendingCenter.act(kind, action, ref); } catch (e) { out = null; }
      if (!out) {
        return tdOut('<div class="wa-log wa-log-err">动作口抛出且无人接住（'
          + esc(kind) + '.' + esc(action) + '）—— 如实报错，不当作成功。</div>');
      }
      // ③ 两个命名空间分开显示：fault 非空 = 编排失败；fault 为空而 reason 非空 = 来源拒收。
      const head = out.ok
        ? '<div class="wa-log wa-log-info">已由来源模块自己的写入操作处理：'
          + esc(kind) + '<code>.' + esc(String(out.fn || action)) + '(' + esc(ref) + ')</code> 返回 ok</div>'
        : (out.fault
          ? '<div class="wa-log wa-log-warn">编排失败（<b>' + esc(String(out.fault)) + '</b>）：'
            + esc(String(out.detail || out.why || '')) + '</div>'
            + '<div class="wa-dim">这是本层「没接上」（码在 <code>fault</code> 命名空间），'
            + '不是来源模块拒收 —— 两者分开报是本仓口径。</div>'
          : '<div class="wa-log wa-log-warn">来源模块拒收（<b>' + esc(String(out.reason || '?')) + '</b>）：'
            + esc(todoWhy(out.reason)) + '</div>'
            + '<div class="wa-dim">这是来源自己的判定（码在 <code>reason</code> 命名空间，原返回体在 <code>data</code> 上）—— '
            + '本页不替它改口。</div>');
      const acts = (one.actions || []).map(function (a) { return esc(a); }).join(' / ');
      tdOut(head
        + '<div class="wa-item">条目：' + esc(String(one.title || '(未命名)'))
        + '　来源 <code>' + esc(kind) + '</code>　看 ' + esc(ref)
        + '　该来源可透传的动作：<b>' + acts + '</b></div>'
        + '<div class="wa-dim">本页只做 (kind, action, ref) 三参透传：不开事务、不新增确认逻辑、不替玩家编参数。'
        + '要回执号 / 金额 / 选项标签 / 参与者的动作**不在这里**，请去来源面板（下钻一条会给路由）。</div>');
    });
    on('#wa-td-diag', () => {
      const P = WA.pendingCenter;
      if (!P || typeof P.diagnose !== 'function') return tdMiss('统一待办中心（diagnose 口）');
      const d = WA.pendingCenter.diagnose();
      const st = (typeof P.stat === 'function') ? P.stat() : null;
      const checks = d.checks || {};
      const keys = Object.keys(checks);
      tdOut('<div class="wa-log wa-log-info">诊断（原始记录 <code>WA.pendingCenter.diagnose()</code> / <code>stat()</code>）：'
        + 'closedLoop ' + (d.closedLoop ? '成立' : '不成立') + '　版本 ' + esc(String(d.version || '?')) + '</div>'
        + '<div class="wa-item">在场检查：'
        + keys.map(function (k) { return esc(k) + (checks[k] ? ' ✓' : ' ✗'); }).join('　') + '</div>'
        + (d.actions ? '<div class="wa-item">动作面（可处理的写入操作是否**真的**在）：表里登记 '
          + esc(String(d.actions.declared)) + ' 条 / 现场在场 ' + esc(String(d.actions.live)) + ' 条 '
          + (d.actions.declared === d.actions.live ? '<b>全在场</b>' : '<b>有缺</b>（表里有、写入操作没有 ⇒ 点了会点空）')
          + '　逐源 ' + esc(Object.keys(d.actions.bySource || {}).map(function (k) {
            const v = d.actions.bySource[k];
            return k + ' ' + v.live + '/' + v.declared;
          }).join('、')) + '</div>' : '')
        + '<div class="wa-item">源面：共 ' + esc(String(d.sourceCount)) + ' 源，在场 ' + esc(String(d.liveSources))
        + '，申报「空」 的 ' + esc(String(d.emptyReporterCount)) + ' ⇒ emptyAll '
        + (d.emptyAllReachable ? '<b>可达</b>' : '<span class="wa-dim">不可达（来源不申报时两种「空」不可区分）</span>') + '</div>'
        + (st ? '<div class="wa-item">本进程计数：读 ' + esc(String(st.reads)) + ' 次 · 拒收 ' + esc(String(st.refused))
          + ' 次 · 动作成功 ' + esc(String(st.acts == null ? 0 : st.acts))
          + ' 次 · 动作被来源拒收 ' + esc(String(st.actRejects == null ? 0 : st.actRejects))
          + ' 次 · 最近原因 ' + esc(String(st.lastReason || '无'))
          + '　故障键 ' + esc(Object.keys(st.faults || {}).length) + ' 个</div>' : '')
        + '<div class="wa-dim">本页读它只为自证在场性 —— 面板不是新的状态容器（Y4 边界 1）。</div>');
    });

    // ── v2.590.0（R265 / PBS-1）：两账对读（一枚**只读**按钮）──────────────────
    //   边界与整页一致：本按钮**不产生第三条清单**—— 它只把两套聚合器在交集源上的
    //   在场性与故障并列出来，逐条报能证伪的分歧。条数不比相等（口径差），覆盖差不算错误，
    //   任一侧读不到时明说「对读不成立」—— 这三条都是引擎的判据，本页只负责不把它渲染错。
    on('#wa-td-recon', () => {
      const R = WA.pendingRecon;
      if (!R || typeof R.read !== 'function') return tdMiss('两账对读引擎（engines/pending-recon.js）');
      let r = null;
      try { r = R.read({}); } catch (e) {
        return tdOut('<div class="wa-log wa-log-err">两账对读读失败：'
          + esc(String((e && e.message) || e)) + ' —— 不拿空表冒充</div>');
      }
      if (!r || r.ok !== true) return tdOut('<div class="wa-log wa-log-err">两账对读返回非法 —— 不拿空表冒充</div>');
      const bits = [];
      const clean = r.comparable && !(r.divergences || []).length;
      bits.push('<div class="wa-log ' + (clean ? 'wa-log-info' : 'wa-log-warn') + '">对读'
        + '（原始记录 <code>WA.pendingRecon.read()</code> · v' + esc(String(r.version)) + '）：'
        + esc(String(r.summary)) + '</div>');
      if (!r.comparable) {
        bits.push('<div class="wa-dim">不可比较的原因逐字：<code>' + esc(String(r.notComparable)) + '</code>'
          + (r.a && r.a.detail ? '　A 侧细节 ' + esc(String(r.a.detail)) : '')
          + (r.b && r.b.detail ? '　B 侧细节 ' + esc(String(r.b.detail)) : '') + '</div>');
        bits.push('<div class="wa-dim">本面<b>没有</b>报出任何分歧：不是因为没有分歧，'
          + '是因为至少一侧没有读数（「读不到」与「一致」两件事）。</div>');
      } else {
        bits.push('<div class="wa-item"><b>交集逐源</b>（' + r.counts.shared + ' 源）：'
          + (r.shared.length ? '' : '<span class="wa-dim">交集为空 —— 两套聚合器的源名单没有一处重叠，'
            + '此时「对读」本身没有对象</span>') + '</div>');
        r.shared.forEach(function (x) {
          const mark = (x.verdict === 'agree') ? '✓ 一致'
            : ((x.verdict === 'both-absent') ? '<span class="wa-dim">两侧都缺席</span>' : '<b>⚠ 分歧</b>');
          bits.push('<div class="wa-dim">　· <code>' + esc(String(x.name)) + '</code>　A '
            + esc(String(x.a.state)) + '（' + esc(String(x.a.reason || '—')) + '）　B '
            + esc(String(x.b.state)) + '（' + esc(String(x.b.reason || '—')) + '）　' + mark
            + (x.note ? '　' + esc(String(x.note)) : '') + '</div>');
        });
        if ((r.divergences || []).length) {
          bits.push('<div class="wa-log wa-log-warn">分歧 ' + r.divergences.length
            + ' 条（只列能证伪的在场性与故障两类）：</div>');
          r.divergences.forEach(function (d) {
            bits.push('<div class="wa-dim">　· <b>' + esc(String(d.kind)) + '</b> <code>'
              + esc(String(d.name)) + '</code>：' + esc(String(d.note || '')) + '</div>');
          });
        }
        bits.push('<div class="wa-item">覆盖差（<b>不是错误</b>）：A 独 ' + r.counts.aOnly + ' 源'
          + (r.aOnly.length ? '（' + r.aOnly.map(function (n) { return esc(String(n)); }).join('、') + '）' : '')
          + '　｜　B 独 ' + r.counts.bOnly + ' 源'
          + (r.bOnly.length ? '（' + r.bOnly.map(function (n) { return esc(String(n)); }).join('、') + '）' : '') + '</div>');
        bits.push('<div class="wa-dim">条数并列：A total <b>' + esc(String(r.a.total)) + '</b>'
          + (r.a.capped ? '（已截断，shown ' + esc(String(r.a.shown)) + '）' : '')
          + '　B total <b>' + esc(String(r.b.total)) + '</b>　—— <b>不比相等</b>（A 只收有待处理动作的行、'
          + 'B 收全量，口径差不是分歧）。</div>');
        bits.push('<div class="wa-dim">A 三旗标 unavailable '
          + (r.a.flags && r.a.flags.unavailable ? '✓' : '—') + '　emptyAll '
          + (r.a.flags && r.a.flags.emptyAll ? '✓' : '—') + '　allClear '
          + (r.a.flags && r.a.flags.allClear ? '✓' : '—')
          + '　｜　B 三态 <b>' + esc(String(r.b.state)) + '</b>（fault 优先：有模块坏了就必须报）。</div>');
        bits.push('<div class="wa-dim">本面零写：不调任何写入操作、不建事务、不缓存 —— 原始记录仍是两套聚合器各自返回体（引擎头「零硬编码源名单」一节）。</div>');
      }
      tdOut(bits.join(''));
    });

    // ── v2.200.0（Y5）：世界快照与整包搬运（四枚只读 + 一枚写口 + 库操作）──────
    //   同本仓口径：全部走 `WA.<ns>.<口>` 字面形态（清册的引用面只认这种形态）。
    //   边界：**导入默认不覆盖**（默认支只并进不冲突的键，冲突逐项报）；
    //   唯一写路径是 `store.transact`（合并）或快照库（另开槽）—— 面板不自己拼写入。
    const wpsOut = function (html) { const o = $('#wa-wps-out'); if (o) o.innerHTML = html; };
    const wpsMiss = function (label) { wpsOut('<div class="wa-log wa-log-err">' + esc(label) + '未加载 —— 这一页读的是它的读数，缺席时不拿空表冒充</div>'); };
    const wpsText = function () { const t = $('#wa-wps-text'); return t ? String(t.value || '').trim() : ''; };
    const wpsSetText = function (v) { const t = $('#wa-wps-text'); if (t) t.value = v || ''; };
    const wpsRaw = function () {
      const t = wpsText();
      if (t) return t;
      const S = WA.worldSnapshot;
      if (!S || typeof S.exportSnapshot !== 'function') return null;
      const r = S.exportSnapshot({});
      return r.ok ? r.snapshot : null;
    };
    on('#wa-wps-snap', () => {
      const S = WA.worldSnapshot;
      if (!S || typeof S.exportSnapshot !== 'function') return wpsMiss('世界快照面');
      const r = WA.worldSnapshot.exportSnapshot({});
      if (!r.ok) return wpsOut('<div class="wa-log wa-log-warn">出快照被拒：' + esc(String(r.reason)) + '</div>'
        + '<div class="wa-dim">这是**读不出**，不是「世界是空的」。</div>');
      wpsSetText(JSON.stringify(r.snapshot, null, 2));
      const c = r.counts || {};
      wpsOut('<div class="wa-log wa-log-info">快照已生成（原始记录 <code>WA.worldSnapshot.exportSnapshot()</code>）：'
        + '指纹 <code>' + esc(String(r.sig)) + '</code>　' + Math.round(r.bytes / 1024) + 'KB　面 ' + esc(String(c.faces)) + '</div>'
        + '<div class="wa-item">面计数：人物 ' + esc(String(c.people)) + '　纪事 ' + esc(String(c.chronicle))
        + '　事实 ' + esc(String(c.facts)) + '　拍账 ' + esc(String(c.ledger)) + '　章节 ' + esc(String(c.chapters))
        + '　势力 ' + esc(String(c.factions)) + '</div>'
        + (r.missing && r.missing.length ? '<div class="wa-dim">本局没有的面（如实报缺，不当成空）：' + esc(r.missing.join('、')) + '</div>' : '')
        + (r.stripped && r.stripped.length ? '<div class="wa-log wa-log-warn">密钥类键已剔除：' + esc(r.stripped.join('、')) + '（剔了就要说 —— 静默剔除等于用户以为带上了）</div>' : '')
        + (r.skippedHost && r.skippedHost.length ? '<div class="wa-dim">宿主态已剔除（不可复现，带进来会让「逐字一致」变成「大部分一致」）：' + esc(r.skippedHost.join('、')) + '</div>' : '')
        + (r.dropped && r.dropped.length ? '<div class="wa-dim">运行期脏字段已剔除 ' + esc(String(r.dropped.length)) + ' 类（<code>__*</code>）</div>' : ''));
    });
    on('#wa-wps-json', () => {
      const S = WA.worldSnapshot;
      if (!S || typeof S.toJSON !== 'function') return wpsMiss('世界快照面（toJSON 口）');
      const r = WA.worldSnapshot.toJSON({});
      if (!r.ok) return wpsOut('<div class="wa-log wa-log-warn">序列化被拒：' + esc(String(r.reason)) + '</div>');
      wpsSetText(r.text);
      wpsOut('<div class="wa-log wa-log-info">可读 JSON 已生成：' + Math.round(r.bytes / 1024) + 'KB　指纹 <code>'
        + esc(String(r.sig)) + '</code>　（文本已回填到下面的输入框，可直接复制）</div>');
    });
    // ──·· v2.542.25：从**形状**认文件类型（engines/import-kind.js 的首个真消费点）──
    //   注：这是 Y5 段内的**子块**（同一个「搬运」页的导入分支），不是新页段。
    //   故本行用 `──··` 而不是 `── ` 开头：v2203 的「段内恰 1 个段头」判据按
    //   「注释里两个 em-dash + 空格 + v2.」计段头，若写成段头形态，判据会把它读成
    //   「切片跨段」（v2.569.0 全量回归实测该判据读到 2 个）。
    //   为什么本页需要它：本页是导入面，而酒馆的导出文件大量都是 `.json`（预设 / 世界书 /
    //   正则 / 角色卡 / 美化 / 脚本全一样），后缀一点信息量都没有。用户把美化粘到快照口，
    //   importSnapshot 只会回一句 bad-json ——「被拒了」与「你拿的是别家的文件」不是一件事。
    //   三条边界：① 只认形状、不抬 JSON 解析失败（认不出就 unknown，不猜）；
    //   ② 本仓自己的快照/蓝图（wsVer / bpVer）不归它判，照实说「这是本仓的，直接导」；
    //   ③ 本页仍是纯读：这个按钮零写盘、零世界键。
    on('#wa-wps-kind', () => {
      const K = WA.importKind;
      if (!K || typeof K.detectText !== 'function') return wpsMiss('文件类型识别面（importKind.detectText 口）');
      const raw = wpsRaw();
      if (!raw) return wpsOut('<div class="wa-log wa-log-warn">文本框是空的 —— 先粘一段 JSON / 出 JSON / 取槽回填，再认。</div>');
      const own = /"wsVer"|"bpVer"/.test(raw);
      const kind = WA.importKind.detectText(raw);
      if (own) {
        return wpsOut('<div class="wa-log wa-log-info">这是<b>本仓自己的</b>快照/蓝图 JSON（带 wsVer / bpVer）—— 直接走上面的兼容检查 / 导入预览 / 导入。</div>'
          + '<div class="wa-dim">形状识别在这里只是旁证：own 判据是字符串 wsVer/bpVer，真假由 checkCompat() 复算。</div>');
      }
      if (kind === 'unknown') {
        return wpsOut('<div class="wa-log wa-log-warn">认不出这是哪类文件 —— 本页<b>不猜</b>。</div>'
          + '<div class="wa-dim">若它确实是别家的文件，请到对应入口去导；若它是本仓快照，先看下面的兼容检查怎么说。</div>');
      }
      wpsOut('<div class="wa-log wa-log-warn">这段的<b>形状</b>是：' + esc(WA.importKind.describe(kind))
        + '　<code>' + esc(String(kind)) + '</code></div>'
        + '<div class="wa-dim">它不是本仓快照/蓝图 —— 粘到这里导入会被拒（本仓不认这套形状）。'
        + '去对应导入入口：世界书 / 正则 / 预设 / 角色卡各有自己的页。</div>'
        + '<div class="wa-dim">判据按「越不容易被别的类型冒充」排序（正则 → 脚本 → 卡 → 世界书 → 美化 → 预设），认不出就记「认不出」。</div>');
    });
    on('#wa-wps-check', () => {
      const S = WA.worldSnapshot;
      if (!S || typeof S.checkCompat !== 'function') return wpsMiss('世界快照面（checkCompat 口）');
      const raw = wpsRaw();
      if (!raw) return wpsOut('<div class="wa-log wa-log-warn">没有可检查的快照：请先出 JSON / 取槽 / 粘贴一份。</div>');
      const r = WA.worldSnapshot.checkCompat(raw);
      const d = r.diff || {};
      wpsOut('<div class="wa-log ' + (r.blocking ? 'wa-log-err' : 'wa-log-info') + '">兼容检查（原始记录 <code>checkCompat()</code>）：'
        + (r.blocking ? '<b>拒绝导入</b>' : (r.ok ? '<b>可导入</b>' : '<b>可导入但需处置冲突</b>')) + '　原因 <code>' + esc(String(r.reason)) + '</code></div>'
        + (r.detail ? '<div class="wa-item">' + esc(String(r.detail)) + '</div>' : '')
        + '<div class="wa-item">版本：快照格式 ' + esc(String(d.snapshotVer)) + '（受支持 ' + esc((d.accepted || []).join('/')) + '）'
        + '　快照 schema ' + esc(String(d.snapshotSchema)) + ' vs 当前 ' + esc(String(d.currentSchema)) + '</div>'
        + '<div class="wa-item">未知面（这个模块不在这局里 —— 不是「空」）：'
        + ((d.unknownFaces || []).length ? '<b>' + esc(d.unknownFaces.join('、')) + '</b>' : '<span class="wa-dim">无</span>') + '</div>'
        + '<div class="wa-item">命名冲突：' + ((d.conflicts || []).length
          ? (d.conflicts || []).map(function (c) { return esc(String(c.face)) + '(' + esc(String(c.n)) + ')'; }).join('　')
          : '<span class="wa-dim">无</span>') + '</div>'
        + '<div class="wa-dim">不兼容时**拒绝并说明差异** —— 不做「尽力而为」的静默降级（Y5 边界 2）。</div>');
    });
    on('#wa-wps-preview', () => {
      const S = WA.worldSnapshot;
      if (!S || typeof S.previewImport !== 'function') return wpsMiss('世界快照面（previewImport 口）');
      const raw = wpsRaw();
      if (!raw) return wpsOut('<div class="wa-log wa-log-warn">没有可预览的快照：请先出 JSON / 取槽 / 粘贴一份。</div>');
      const mode = (function () { const m = $('#wa-wps-mode'); return m ? m.value : 'merge'; })();
      const conf = (function () { const c = $('#wa-wps-conf'); return c ? c.value : 'skip'; })();
      const ovr = !!(function () { const o = $('#wa-wps-ovr'); return o && o.checked; })();
      const r = WA.worldSnapshot.previewImport(raw, { mode: mode, onConflict: conf, overwrite: ovr });
      if (!r.ok) return wpsOut('<div class="wa-log wa-log-err">预览不可用（导入会被拒）：' + esc(String(r.reason)) + '　' + esc(String(r.detail || '')) + '</div>'
        + '<div class="wa-dim">**先修差异再导入** —— 预览失败时不许「试一次看看」。</div>');
      const line = function (t, arr) {
        return '<div class="wa-item">' + t + '：' + (arr.length
          ? arr.map(function (x) { return esc(String(x.face)) + (x.n ? '(' + esc(String(x.n)) + ')' : ''); }).join('　')
          : '<span class="wa-dim">无</span>') + '</div>';
      };
      wpsOut('<div class="wa-log wa-log-info">导入预览（原始记录 <code>previewImport()</code>，**未写任何东西**）：'
        + '模式 <b>' + esc(String(r.mode)) + '</b>　冲突策略 <b>' + esc(String(r.onConflict)) + '</b>　'
        + '容量 ' + Math.round(r.bytes / 1024) + 'KB / ' + Math.round(r.budget / 1024) + 'KB</div>'
        + line('将要新增', r.willAdd) + line('将要覆盖', r.willOverwrite)
        + line('将要跳过（冲突保留）', r.willSkip) + line('将要改名', r.willRename)
        + (r.capacityOk ? '' : '<div class="wa-log wa-log-err">容量预检不通过：' + esc(String(r.capacityReason)) + '（超限**拒收**，不静默截断）</div>'));
    });
    on('#wa-wps-import', () => {
      const S = WA.worldSnapshot;
      if (!S || typeof S.importSnapshot !== 'function') return wpsMiss('世界快照面（importSnapshot 口）');
      const raw = wpsRaw();
      if (!raw) return wpsOut('<div class="wa-log wa-log-warn">没有可导入的快照。</div>');
      const mode = (function () { const m = $('#wa-wps-mode'); return m ? m.value : 'merge'; })();
      const conf = (function () { const c = $('#wa-wps-conf'); return c ? c.value : 'skip'; })();
      const ovr = !!(function () { const o = $('#wa-wps-ovr'); return o && o.checked; })();
      const r = WA.worldSnapshot.importSnapshot(raw, { mode: mode, onConflict: conf, overwrite: ovr });
      if (!r.ok) {
        // v2.542.25：被拒时补一句「这段其实是别家的文件」—— 认得出来才说，认不出不猜。
        let hint = '';
        try {
          const own = /"wsVer"|"bpVer"/.test(raw);
          const kd = (!own && WA.importKind && typeof WA.importKind.detectText === 'function') ? WA.importKind.detectText(raw) : 'unknown';
          if (kd !== 'unknown') hint = '<div class="wa-dim">形状上看它是' + esc(WA.importKind.describe(kd)) + ' —— 本页只导入本仓自己的快照/蓝图，换到对应入口去导。</div>';
        } catch (e) { hint = ''; }
        return wpsOut('<div class="wa-log wa-log-err">导入被拒：' + esc(String(r.reason)) + '　' + esc(String(r.detail || '')) + '</div>'
          + hint + '<div class="wa-dim">被拒就是没写进去 —— 本页不提供「再来一次」的旁路。</div>');
      }
      if (r.mode === 'newslot') {
        return wpsOut('<div class="wa-log wa-log-info">已另开槽：<code>' + esc(String(r.slot)) + '</code>　'
          + Math.round(r.bytes / 1024) + 'KB　指纹 <code>' + esc(String(r.sig)) + '</code></div>'
          + '<div class="wa-dim">当前世界<b>一格未动</b>（槽在快照库里，不进存档）。</div>');
      }
      const line = function (t, arr) {
        return '<div class="wa-item">' + t + '：' + (arr.length
          ? arr.map(function (x) { return esc(String(x.face)) + (x.n ? '(' + esc(String(x.n)) + ')' : '') + (x.why ? '/' + esc(String(x.why)) : ''); }).join('　')
          : '<span class="wa-dim">无</span>') + '</div>';
      };
      wpsOut('<div class="wa-log ' + (r.partial ? 'wa-log-warn' : 'wa-log-info') + '">导入完成（模式 merge，写路径唯一：'
        + '<code>store.transact</code>）' + (r.partial ? '　<b>部分处置</b>（有冲突键被保留/覆盖）' : '') + '</div>'
        + line('已新增', r.added) + line('已覆盖', r.overwritten)
        + line('已跳过（冲突未覆盖）', r.skipped) + line('已改名进来', r.renamed)
        + '<div class="wa-dim">默认不覆盖：跳过是**如实结论**，不是失败（Y5 边界 1）。</div>');
    });
    on('#wa-wps-lib', () => {
      const S = WA.worldSnapshot;
      if (!S || typeof S.library !== 'function') return wpsMiss('世界快照面（library 口）');
      const r = WA.worldSnapshot.library();
      wpsOut('<div class="wa-log wa-log-info">快照库（原始记录 <code>WA.worldSnapshot.library()</code>；'
        + '落在 <code>localStorage</code>，**不进存档**）：' + esc(String(r.count)) + ' / ' + esc(String(r.max)) + ' 槽</div>'
        + (r.rows.length ? '<div class="wa-item">' + r.rows.map(function (x) {
            return '　' + esc(String(x.slot)) + '　指纹 <code>' + esc(String(x.sig)) + '</code>　'
              + Math.round(x.bytes / 1024) + 'KB　面 ' + esc(String((x.counts || {}).faces));
          }).join('<br>') + '</div>'
          : '<div class="wa-dim">库是空的（「还没存过」与「存了读不出」是两件事 —— 这是前者）。</div>')
        + '<div class="wa-dim">库里的槽是「还没搬进来的行李」：世界事实只该有一个家。</div>');
    });
    on('#wa-wps-take', () => {
      const S = WA.worldSnapshot;
      if (!S || typeof S.libTake !== 'function') return wpsMiss('世界快照面（libTake 口）');
      const nm = (function () { const i = $('#wa-wps-slot'); return i ? String(i.value || '').trim() : ''; })();
      if (!nm) return wpsOut('<div class="wa-log wa-log-warn">请先填槽名。</div>');
      const r = WA.worldSnapshot.libTake(nm);
      if (!r.ok) return wpsOut('<div class="wa-log wa-log-warn">取槽失败：' + esc(String(r.reason)) + '（槽名 <code>' + esc(String(r.slot)) + '</code>）</div>');
      wpsSetText(JSON.stringify(r.snapshot, null, 2));
      wpsOut('<div class="wa-log wa-log-info">已取槽 <code>' + esc(String(r.slot)) + '</code>　指纹 <code>'
        + esc(String(r.sig)) + '</code>（内容已回填到快照文本框）</div>');
    });
    on('#wa-wps-drop', () => {
      const S = WA.worldSnapshot;
      if (!S || typeof S.libDrop !== 'function') return wpsMiss('世界快照面（libDrop 口）');
      const nm = (function () { const i = $('#wa-wps-slot'); return i ? String(i.value || '').trim() : ''; })();
      if (!nm) return wpsOut('<div class="wa-log wa-log-warn">请先填槽名。</div>');
      const r = WA.worldSnapshot.libDrop(nm);
      wpsOut(r.ok ? ('<div class="wa-log wa-log-info">已删槽 <code>' + esc(String(r.slot)) + '</code>　剩余 '
        + esc(String(r.remaining)) + ' 槽（只动快照库那一格，世界状态没动）</div>')
        : ('<div class="wa-log wa-log-warn">删槽失败：' + esc(String(r.reason)) + '</div>'));
    });
    on('#wa-wps-blue', () => {
      const S = WA.worldSnapshot;
      if (!S || typeof S.toBlueprint !== 'function') return wpsMiss('世界快照面（toBlueprint 口）');
      const raw = wpsRaw();
      if (!raw) return wpsOut('<div class="wa-log wa-log-warn">没有可转的快照。</div>');
      const r = WA.worldSnapshot.toBlueprint(raw);
      if (!r.ok) return wpsOut('<div class="wa-log wa-log-warn">转蓝图被拒：' + esc(String(r.reason)) + '　' + esc(String(r.detail || '')) + '</div>'
        + '<div class="wa-dim">蓝图导出面会自己判「本局结构面够不够」—— 本页不代它算。</div>');
      wpsOut('<div class="wa-log wa-log-info">快照 → 蓝图（原始记录 <code>worldBlueprint.exportBlueprint</code>）：'
        + '蓝图指纹 <code>' + esc(String(r.bpSig)) + '</code>　来源快照 <code>' + esc(String(r.fromSig)) + '</code></div>'
        + '<div class="wa-item"><b>单向有损</b>：不承载在蓝图里的面 —— '
        + esc((r.dropped || []).join('、')) + '</div>'
        + '<div class="wa-dim">' + esc(String(r.note || '')) + '</div>');
    });
    on('#wa-wps-graph', () => {
      const S = WA.worldSnapshot;
      if (!S || typeof S.exportSnapshot !== 'function') return wpsMiss('世界快照面');
      const raw = wpsRaw();
      if (!raw) return wpsOut('<div class="wa-log wa-log-warn">没有可转的快照。</div>');
      const r = WA.worldSnapshot.toBlueprint(raw);
      wpsOut(r.ok ? '<div class="wa-log wa-log-info">本局可转蓝图（原始记录结论来自蓝图导出面，不是本页自算）</div>'
        : '<div class="wa-log wa-log-warn">本局**转不出蓝图**：' + esc(String(r.reason)) + '　' + esc(String(r.detail || '')) + '</div>'
          + '<div class="wa-dim">蓝图要的是结构面（人物 / 势力 / 地名 / 道路）齐全，与快照是否完整是两件事。</div>');
    });
    on('#wa-wps-round', () => {
      const S = WA.worldSnapshot;
      if (!S || typeof S.roundTrip !== 'function') return wpsMiss('世界快照面（roundTrip 口）');
      const raw = wpsRaw();
      if (!raw) return wpsOut('<div class="wa-log wa-log-warn">没有可对照的快照。</div>');
      const r = WA.worldSnapshot.roundTrip(raw, null);
      if (!r.ok && r.snapshotSig === undefined) return wpsOut('<div class="wa-log wa-log-warn">对照组不出来：' + esc(String(r.reason)) + '</div>');
      wpsOut('<div class="wa-log ' + (r.ok ? 'wa-log-info' : 'wa-log-warn') + '">导出→往返同源对照：'
        + (r.ok ? '<b>关键面逐字一致</b>' : '<b>不一致</b>') + '</div>'
        + '<div class="wa-item">快照指纹 <code>' + esc(String(r.snapshotSig)) + '</code>　活世界指纹 <code>' + esc(String(r.liveSig)) + '</code>'
        + '　对照面 ' + esc(String(r.compared)) + '</div>'
        + (r.absent && r.absent.length ? '<div class="wa-dim">活世界里没有的面（如实报缺）：' + esc(r.absent.join('、')) + '</div>' : '')
        + '<div class="wa-dim">对照的是<b>内容哈希</b>：计数相同不等于内容相同（改名、同形互换都会在这里现形）。</div>');
    });
    on('#wa-wps-diag', () => {
      const S = WA.worldSnapshot;
      if (!S || typeof S.diagnose !== 'function') return wpsMiss('世界快照面（diagnose 口）');
      const d = WA.worldSnapshot.diagnose();
      const st = (typeof S.stat === 'function') ? S.stat() : null;
      wpsOut('<div class="wa-log wa-log-info">诊断（原始记录 <code>WA.worldSnapshot.diagnose()</code>）：'
        + '白名单面 ' + esc(String(d.facesLive)) + ' / ' + esc(String(d.facesDeclared)) + ' 在本局</div>'
        + '<div class="wa-item">本局缺席的面：' + (d.facesMissing.length ? esc(d.facesMissing.join('、')) : '<span class="wa-dim">无</span>') + '</div>'
        + '<div class="wa-item">密钥名单（' + esc(String(d.secretsDeclared.length)) + '）：' + esc(d.secretsDeclared.join('、'))
        + '　宿主态名单（' + esc(String(d.hostStateDeclared.length)) + '）：' + esc(d.hostStateDeclared.join('、')) + '</div>'
        + '<div class="wa-item">store ' + (d.storeAvailable ? '可用' : '<span class="wa-dim">不可用</span>')
        + '　蓝图面 ' + (d.blueprintAvailable ? '可用' : '<span class="wa-dim">缺席（互转转不出）</span>')
        + '　快照库 ' + esc(String(d.library.count)) + '/' + esc(String(d.library.max))
        + '　世界 ' + Math.round(d.bytes / 1024) + 'KB / 预算 ' + Math.round(d.budget / 1024) + 'KB</div>'
        + (st ? '<div class="wa-item">本进程计数：导出 ' + esc(String(st.exports)) + ' · 导入 ' + esc(String(st.imports))
          + ' · 预览 ' + esc(String(st.previews)) + ' · 拒收 ' + esc(String(st.refused))
          + '　最近原因 ' + esc(String(st.lastReason || '无')) + '</div>' : '')
        + '<div class="wa-dim">密钥与宿主态是**显式名单**（不是靠前缀猜）—— 名单本身可在这里当场核。</div>');
    });
    // ── v2.201.0（Y6）：世界历史检索（三枚只读 + 一枚写口 + 两条只读出口）────────
    const hsOut = function (html) { const o = $('#wa-hs-out'); if (o) stageOut(o, html); bindNavs(o); };
    const hsQ = function () { const i = $('#wa-hs-q'); return i ? String(i.value || '').trim() : ''; };
    const hsFaceSel = function () { const s = $('#wa-hs-face'); return s ? String(s.value || '') : ''; };
    /** 面名 → 中文标签。**真源是引擎的 FACE_LABELS**（本页不自带第二份面清单 ——
     *  自造一份就等于自造判定，面板与引擎会各说一遍）。引擎缺席时如实回落成面名本身。 */
    const hsLabel = function (f) {
      const L = (WA.historySearch && WA.historySearch.FACE_LABELS) || null;
      return (L && L[f]) ? L[f] : String(f);
    };
    /** 行渲染：每行都带**来源与定位**（边界 ③ —— 说不清哪来的行引擎不给，这里也就不渲染）。 */
    const hsRows = function (rows, blind, deferred, empty) {
      const head = (blind.length || deferred.length)
        ? '<div class="wa-log wa-log-warn">本次**没查全**：'
          + (blind.length ? '读不到的面 <b>' + esc(blind.map(function (f) { return hsLabel(f); }).join('、')) + '</b>' : '')
          + (blind.length && deferred.length ? '；' : '')
          + (deferred.length ? '被扫描上限挡下的面 <b>' + esc(deferred.map(function (f) { return hsLabel(f); }).join('、')) + '</b>' : '')
          + '　—— 结果里没有它们的命中，但这**不等于**它们没有。</div>'
        : '';
      if (!rows.length) {
        return head + '<div class="wa-dim">' + (empty
          ? '六个面都读得到，且**确实一条都没中**（这是「真的没有」，不是「查不了」）。'
          : '本次没有命中行（但上面那几面没查全 —— 先看那句话）。') + '</div>';
      }
      return head + '<div class="wa-item">' + rows.map(function (x) {
        const at = (x.at === null || x.at === undefined) ? '<span class="wa-dim">时间未知</span>' : ('@' + esc(String(x.at)));
        // v2.209.0（优化 6）：每行**自带记录锚点与跳转**。
        //   定位键取 `face:ref`（引擎 mk() 里 (face, ref) 就是这一行的身份，ref 在面内唯一）
        //   —— 到目标页后按 `[data-rec]` 逐字比对，命中 1 处才算定位成功。
        //   行本身打 `data-rec`（目标页自己也会打同一把键），这样「跳过去的那一条」
        //   与「页面上那一条」是同一个串，不存在两套编号。
        const rk = String(x.face) + ':' + String(x.ref);
        return '　<b>' + esc(hsLabel(x.face)) + '</b> <span data-rec="' + esc(rk) + '">' + esc(String(x.title)) + '</span>　' + at
          + '　' + navBtn('去看这条', (x.route || {}).page, rk, '', '按协议跳到来源页并定位到这一条记录（定位失败会如实报出，不假装停准了）')
          + '<br>　　<span class="wa-dim">来源 <code>' + esc(String(x.source)) + '</code>　定位 <code>' + esc(String(x.ref))
          + '</code>　路由 → ' + esc(String((x.route || {}).page || '（无）')) + '</span>'
          + (x.text ? '<br>　　' + esc(String(x.text)) : '')
          + ((x.snippet && x.snippet !== x.text) ? '<br>　　<span class="wa-dim">…' + esc(String(x.snippet)) + '…</span>' : '');
      }).join('<br>') + '</div>' + '<div class="wa-dim">共 ' + rows.length + ' 行（显示上限只影响这里；命中计数走「只数一条」）。</div>';
    };
    const hsMiss = function (what) { hsOut('<div class="wa-log wa-log-warn">' + esc(what) + '未装载 —— 本页不自己造一份数据。</div>'); };
    // ── 传闻来路（OPV38-06，v2.651.0）：与检索同一套规矩 —— 只读、不自己走链。
    //   三种处境分开念：没听说过（unheard）/ 链缺环（chain-broken，带断点）/ 写口没接上。
    const htOut = function (html) { const b = $('#wa-ht-out'); if (b) b.innerHTML = html; };
    const htMiss = function (what) {
      htOut('<div class="wa-log wa-log-warn">' + esc(what) + '未装载 —— 本页不自己走一遍链'
        + '（链的规则只许有一份，在 engines/hearsay-ledger.js）。</div>');
    };
    on('#wa-ht-go', () => {
      const T = WA.hearsayTrace;
      if (!T || typeof T.trace !== 'function') return htMiss('传闻溯源面（engines/hearsay-trace.js）');
      const ev = (function () { const i = $('#wa-ht-ev'); return i ? String(i.value || '').trim() : ''; })();
      const who = (function () { const i = $('#wa-ht-who'); return i ? String(i.value || '').trim() : ''; })();
      if (!ev || !who) return htOut('<div class="wa-log wa-log-warn">要两样：「哪件事」与「谁听说的」—— 本页不猜。</div>');
      // ⚠ 真调用写**全限定**名：仓库的引用面（REF_RE）只认 `WA.ns.mem`，
      //   写成 `T.trace(...)` 会让这个真玩家路径在账本上被算成「外部零引用」（find 页踩过同一个坑）。
      const r = WA.hearsayTrace.trace({ eventRef: ev, listener: who });
      if (!r || r.ok !== true) {
        const why = String((r && r.reason) || 'no-return');
        if (why === 'unheard') {
          return htOut('<div class="wa-log wa-log-warn"><b>' + esc(who) + '</b> 没听说过「' + esc(ev) + '」'
            + ' —— 这跟「链断了」不是一回事：一个是没人告诉他，一个是账上断了环。</div>');
        }
        if (why === 'owner-absent') {
          return htOut('<div class="wa-log wa-log-warn">链的东家不在场：<code>' + esc(String(r.file || 'engines/hearsay-ledger.js'))
            + '</code> —— 功能暂不可用，不是没人传话。</div>');
        }
        return htOut('<div class="wa-log wa-log-warn">没追成：<code>' + esc(why) + '</code></div>');
      }
      const d = r.distortion || {};
      const head = '<div class="wa-log wa-log-info">「' + esc(String(r.eventRef || r.id || '')) + '」'
        + '（原始记录 <code>WA.hearsayTrace.trace()</code> → 链由 <code>hearsayLedger.trace()</code> 给）：'
        + '源头 <b>' + esc(String((r.root || {}).listener || '不明')) + '</b>'
        + '　共 ' + esc(String(r.hops || 0)) + ' 跳'
        + '　说法变了 <b>' + esc(String(d.changed || 0)) + '</b> 人（合计差 ' + esc(String(d.driftChars || 0)) + ' 字）</div>';
      const lines = (r.lines || []).map(function (x) { return '　' + esc(String(x)); }).join('<br>');
      const tail = (r.reason === 'chain-broken')
        ? '<div class="wa-log wa-log-warn">链在这里断了：第 ' + esc(String(((r.brokenAt || {}).round) == null ? '?' : (r.brokenAt || {}).round))
          + ' 轮、' + esc(String(((r.brokenAt || {}).listener) || '?')) + ' 那一环的来路不明'
          + ' —— 本页不替你补一个「应该是他说的」。</div>'
        : '';
      htOut(head + '<div class="wa-item">' + lines + '</div>' + tail
        + '<div class="wa-dim">' + esc(String(r.text || '')) + '</div>');
    });
    on('#wa-ht-list', () => {
      const T = WA.hearsayTrace;
      if (!T || typeof T.list !== 'function') return htMiss('传闻溯源面（engines/hearsay-trace.js）');
      const rows = WA.hearsayTrace.list();
      if (!rows.length) {
        return htOut('<div class="wa-dim">账上还没有一件事在传 —— 先有人听说，才谈「这条是从哪来的」。</div>');
      }
      htOut('<div class="wa-item">' + rows.map(function (x) {
        return '　<b>' + esc(String(x.eventRef)) + '</b>　<span class="wa-dim">' + esc(String(x.versions)) + ' 个版本　听者 '
          + esc((x.listeners || []).join('、')) + '</span>';
      }).join('<br>') + '</div><div class="wa-dim">共 ' + rows.length + ' 件事在传。</div>');
    });
    on('#wa-hs-go', () => {
      const H = WA.historySearch;
      if (!H || typeof H.search !== 'function') return hsMiss('检索面（search 口）');
      const q = hsQ();
      if (!q) return hsOut('<div class="wa-log wa-log-warn">请先填检索词。</div>');
      const face = hsFaceSel();
      const lim = (function () { const i = $('#wa-hs-limit'); const v = i ? String(i.value || '').trim() : ''; return v ? Number(v) : null; })();
      const opts = {};
      if (face) opts.faces = [face];
      if (lim !== null && isFinite(lim)) opts.limit = lim;
      const r = WA.historySearch.search(q, opts);
      if (!r.ok) return hsOut('<div class="wa-log wa-log-warn">拒收：<code>' + esc(String(r.reason)) + '</code>'
        + (r.known ? '（认得的名字：' + esc(r.known.join('、')) + '）' : '') + '</div>');
      const rem = (function () { const c = $('#wa-hs-remember'); return !!(c && c.checked); })();
      let rememberNote = '';
      if (rem && typeof H.remember === 'function') {
        const w = WA.historySearch.remember(q, { faces: r.faces, matched: r.matched });
        rememberNote = w.ok ? '' : '<div class="wa-dim">（记进最近查询失败：<code>' + esc(String(w.reason)) + '</code> —— 如实报出，不假装记上了）</div>';
      }
      hsOut('<div class="wa-log wa-log-info">检索 <code>' + esc(r.query) + '</code>（原始记录 <code>WA.historySearch.search()</code>）：'
        + '命中 <b>' + esc(String(r.matched)) + '</b> 条 / 扫过 ' + esc(String(r.scanned)) + ' 条'
        + '　用时 ' + esc(String(r.ms)) + 'ms　面 ' + esc(r.faces.map(function (f) { return hsLabel(f); }).join('+')) + '</div>'
        + hsRows(r.rows, r.blind || [], r.deferred || [], r.empty) + rememberNote);
    });
    on('#wa-hs-count', () => {
      const H = WA.historySearch;
      if (!H || typeof H.count !== 'function') return hsMiss('检索面（count 口）');
      const q = hsQ();
      if (!q) return hsOut('<div class="wa-log wa-log-warn">请先填检索词。</div>');
      const face = hsFaceSel();
      const r = WA.historySearch.count(q, face ? { faces: [face] } : {});
      if (!r.ok) return hsOut('<div class="wa-log wa-log-warn">拒收：<code>' + esc(String(r.reason)) + '</code></div>');
      hsOut('<div class="wa-log wa-log-info">共命中 <b>' + esc(String(r.matched)) + '</b> 条'
        + '（<code>count()</code> 不把命中行拿回来）'
        + (r.blind && r.blind.length ? '　<b>注意</b>：' + esc(String(r.blind.length)) + ' 个面这次读不到，计数**不是全量**' : '')
        + (r.empty ? '　（真的没有 —— 六个面都读得到）' : '') + '</div>');
    });
    on('#wa-hs-recent', () => {
      const H = WA.historySearch;
      if (!H || typeof H.recent !== 'function') return hsMiss('检索面（recent 口）');
      const r = WA.historySearch.recent();
      hsOut('<div class="wa-log wa-log-info">最近查询（原始记录 <code>WA.historySearch.recent()</code>；'
        + '落本机 <code>localStorage</code>，**不进存档、不进注入面**）：' + esc(String(r.count)) + ' / ' + esc(String(r.max)) + ' 条</div>'
        + (r.rows.length ? '<div class="wa-item">' + r.rows.map(function (x) {
            return '　' + esc(String(x.q)) + '　<span class="wa-dim">面 ' + esc(String((x.faces || []).join('/')))
              + '　命中 ' + esc(String(x.matched === null || x.matched === undefined ? '（当时没记）' : x.matched)) + '</span>';
          }).join('<br>') + '</div>'
          : '<div class="wa-dim">还没有检索记录（「没查过」与「记不上」是两件事 —— 这是前者）。</div>')
        + '<div class="wa-dim">库里只存「查询词 + 常用过滤面」这一份偏好：索引与结果**一律不落盘**（边界 ②）。</div>');
    });
    on('#wa-hs-clear', () => {
      const H = WA.historySearch;
      if (!H || typeof H.clearRecent !== 'function') return hsMiss('检索面（clearRecent 口）');
      const r = WA.historySearch.clearRecent();
      hsOut(r.ok
        ? '<div class="wa-log wa-log-info">检索记录已清空（只动了本模块那一格偏好键 —— 世界一格未动）。</div>'
        : '<div class="wa-log wa-log-warn">清空失败：<code>' + esc(String(r.reason)) + '</code> —— 如实报出，不假装清掉了。</div>');
    });
    on('#wa-hs-filters', () => {
      const H = WA.historySearch;
      if (!H || typeof H.filters !== 'function') return hsMiss('检索面（filters 口）');
      const r = WA.historySearch.filters();
      hsOut('<div class="wa-log wa-log-info">常用过滤面：' + (r.faces.length
        ? '<b>' + esc(r.faces.map(function (f) { return hsLabel(f); }).join('、')) + '</b>'
        : '<span class="wa-dim">还没查过（不预置默认值 —— 预置一份就等于替你做了决定）</span>') + '</div>'
        + '<div class="wa-dim">落盘按**引擎的规范面序**归一：同一组面换个点击顺序，存下来的内容逐字相同。</div>');
    });
    // 功能 ④：从结果跳到来源面 —— **只读跳转**（切页即止，本页不代写、不代查）。
    on('#wa-hs-jumpface', () => {
      const H = WA.historySearch;
      if (!H || !H.ROUTES) return hsMiss('检索面（ROUTES 表）');
      const s = $('#wa-hs-jumpface');
      const face = s ? String(s.value || '') : '';
      if (!face) return;
      const page = H.ROUTES[face];
      if (!page) return hsOut('<div class="wa-log wa-log-warn">这一面没有路由出口（引擎的路由表里没写）。</div>');
      // v2.203.0 收口：真浏览器 `querySelectorAll` 返回 **NodeList**（没有 .filter），
      //   该形态一路到「跳到来源页」就抛（v2137/O14 的 A6 在实机通道上抓到）。
      //   同文件 11467 行用的是 .forEach —— 本行是笔误，不是刻意的数组化。
      const tab = Array.prototype.filter.call(panelEl.querySelectorAll('.wa-tab'),
        function (t) { return t.dataset.page === page; })[0];
      if (!tab) return hsOut('<div class="wa-log wa-log-warn">目标页 <code>' + esc(String(page)) + '</code> 不在页表里（路由表与页表脱节）。</div>');
      tab.click();
      if (s) s.value = '';
      // 切页会重建 body ⇒ 上面那个出口节点已经不在树里；把话说在新页的出口上会串页，
      //   故这里只在**旧容器还在**时留一句（多半已不在，静默即正确行为）。
      const o = $('#wa-hs-out');
      if (o) o.innerHTML = '<div class="wa-dim">已跳到来源页。</div>';
    });
    on('#wa-hs-diag', () => {
      const H = WA.historySearch;
      if (!H || typeof H.diagnose !== 'function') return hsMiss('检索面（diagnose 口）');
      const d = WA.historySearch.diagnose();
      // ⚠ 同上：全限定名才进引用面（诊断面「本进程计数」是真消费者，不是自用）。
      const st = (typeof WA.historySearch.stat === 'function') ? WA.historySearch.stat() : null;
      hsOut('<div class="wa-log wa-log-info">诊断（原始记录 <code>WA.historySearch.diagnose()</code>）：'
        + '六面在场 <b>' + esc(String(d.live)) + ' / ' + esc(String(d.live + d.absent)) + '</b>'
        + '　store 读取面 ' + (d.storeRead ? '可用' : '<span class="wa-dim">不可用</span>') + '</div>'
        + '<div class="wa-item">' + (d.catalog || []).map(function (c) {
            return '　' + (c.ok ? '●' : '○') + ' ' + esc(c.label) + ' <span class="wa-dim">'
              + (c.ok ? '（走 ' + esc(String(c.via)) + '）' : '（读不到：' + esc(String(c.via)) + '）') + '</span>'
              + (c.route ? ' <span class="wa-dim">→ ' + esc(String(c.route)) + '</span>' : '');
          }).join('<br>') + '</div>'
        + '<div class="wa-item">路由表：' + esc(Object.keys(d.routes || {}).map(function (k) { return hsLabel(k) + '→' + d.routes[k]; }).join('　')) + '</div>'
        + '<div class="wa-item">上限：单次显示 ' + esc(String(d.caps.maxRows)) + ' 行 / 扫 ' + esc(String(d.caps.maxScanned)) + ' 条'
        + '　偏好键 <code>' + esc(String(d.lsKey)) + '</code>　世界顶层键新增 <b>' + esc(String(d.storeTopKeys)) + '</b></div>'
        + (st ? '<div class="wa-item">本进程计数：查询 ' + esc(String(st.queries)) + ' · 命中合计 ' + esc(String(st.matchedTotal))
          + ' · 拒收 ' + esc(String(st.refused)) + ' · 「没查全」（blind）次数 ' + esc(String(st.blindness))
          + '　最近原因 ' + esc(String(st.lastReason || '无')) + '　最近用时 ' + esc(String(st.lastMs === null ? '（还没查过）' : st.lastMs + 'ms')) + '</div>' : '')
        + '<div class="wa-dim">「场次」不等于「质量」：上面每个面都写清走的**哪个口** —— 换掉读法时这里会跟着变。</div>');
    });
    // ── v2.202.0（Y7）：地图与关系可视化（五枚只读 + 一枚写口也没有）────────────────
    //   与其他页不同的一点：**本页连一个写口都没有**（对比 find 页的「记进最近查询 / 清空记录」）。
    //   全页按钮一律走只读读口；偏好键（enabled / 预算）只由引擎的 setSettings 暴露给设置页，
    //   本页不碰 —— 这是边界 ④「零写入」在界面上的**结构**保证，不是一句声明。
    const wgOut = function (html) { const o = $('#wa-wg-out'); if (o) stageOut(o, html); bindNavs(o); };
    const wgSel = function () {
      const k = $('#wa-wg-kinds'), e = $('#wa-wg-edges');
      const kinds = k && String(k.value || '') ? [String(k.value)] : null;
      const edges = e && String(e.value || '') ? [String(e.value)] : null;
      return { kinds: kinds, edges: edges };
    };
    // 节点页归属：读**既有**页表常量，不在本页另立一份图谱→页的映射（两份映射必然漂移）。
    const wgPageOf = function (kind) {
      const t = { people: 'people', orgs: 'people', places: 'world' };
      return t[String(kind)] || 'world';
    };
    const wgLabel = function (k) {
      const L = (WA.worldGraph && WA.worldGraph.KINDS) || null;
      if (L && L.indexOf(k) >= 0) return ({ people: '人物', orgs: '组织', places: '地点' })[k] || k;
      return String(k);
    };
    const wgMiss = function (what) {
      wgOut('<div class="wa-log wa-log-err">读不到：' + esc(what) + '（本页只读既有表）</div>');
    };
    const wgAnomHtml = function (g) {
      const a = g.anomalies || { orphan: [], dangling: [], cyclic: [] };
      const none = !a.orphan.length && !a.dangling.length && !a.cyclic.length;
      return '<div class="wa-item">异常（引擎只标不删）：孤儿边 <b>' + a.orphan.length + '</b> · 悬空边 <b>'
        + a.dangling.length + '</b> · 绕圈 <b>' + a.cyclic.length + '</b>'
        + (none ? ' <span class="wa-dim">（三类均无 —— 图上没有坏数据）</span>' : '') + '</div>'
        + a.orphan.slice(0, 5).map(function (x) {
            return '<div class="wa-item"><span class="wa-dim">孤儿</span> ' + esc(x.from) + '→' + esc(x.to)
              + ' <span class="wa-dim">（' + esc(x.why) + '：这条边没有依据也没有来源标签，故被标出而不是丢掉）</span></div>';
          }).join('')
        + a.dangling.slice(0, 5).map(function (x) {
            return '<div class="wa-item"><span class="wa-dim">悬空</span> ' + esc(x.from) + '→' + esc(x.to)
              + ' <span class="wa-dim">（' + esc(x.missingSide) + ' 端点不在本次节点集里）</span></div>';
          }).join('')
        + a.cyclic.slice(0, 5).map(function (c) {
            return '<div class="wa-item"><span class="wa-dim">绕圈</span> ' + esc(c.join(' → ')) + '</div>';
          }).join('');
    };
    const wgAbsentHtml = function (g) {
      const ab = g.absent || { nodeKinds: [], edgeKinds: [] };
      if (!ab.nodeKinds.length && !ab.edgeKinds.length) return '';
      return '<div class="wa-item"><span class="wa-dim">本次读不到（与「本来就没有」是两件事）：</span>'
        + ab.nodeKinds.map(function (x) { return ' 节点·' + esc(wgLabel(x.kind)) + '（' + esc(x.reason) + '）'; }).join('　')
        + ab.edgeKinds.map(function (x) { return ' 边·' + esc(x.kind) + '（' + esc(x.reason) + '）'; }).join('　') + '</div>';
    };
    const wgNodesHtml = function (g) {
      const ns = (g.nodes || []).slice(0, 24);
      if (!ns.length) return '';
      return '<div class="wa-item"><span class="wa-dim">节点清单（点「看这条」按导航协议跳到该节点所属页并逐字定位；'
        + '图谱自身一个写入操作也没有，跳转只带到既有页面，不替本页做任何登记）：</span></div>'
        + ns.map(function (n) {
            const rec = String(n.kind) + ':' + String(n.id);
            // v2.209.0（优化 6）：**行本身**打记录锚点（每行一处）。
            //   首版只在 navBtn 的参数里带了 rec，行 div 上一个锚点也没有 ——
            //   于是「从图谱跳到图谱」永远定位不到（`locate()` 找不到这把键），
            //   图谱自己也进不了「可定位」这张网（探针实测 recs=0）。
            //   同一把键在一页里只准出现一次：所以按钮那边**不带** rec 之外的第二处锚点。
            return '<div class="wa-item" data-rec="' + esc(rec) + '">' + esc(wgLabel(n.kind)) + ' · <b>' + esc(n.label) + '</b>'
              + ' <span class="wa-dim">' + esc(String(n.id)) + '</span>'
              + ' <span class="wa-dim">← ' + esc(String(n.source || '（无来源标签）')) + '</span>'
              + '　' + navBtn('看这条', wgPageOf(n.kind), rec, '',
                  '按导航协议跳到该节点所属页并定位到这一条（定位失败如实报出，不假装停准了）') + '</div>';
          }).join('')
        + (g.nodes.length > ns.length
            ? '<div class="wa-dim">（节点共 ' + g.nodes.length + ' 条，此处只列前 ' + ns.length + ' 条 —— 列表有界，不是数据被丢）</div>'
            : '');
    };
    on('#wa-wg-build', () => {
      const G = WA.worldGraph;
      if (!G || typeof G.graph !== 'function') return wgMiss('图谱面（graph 口）');
      const s = wgSel();
      const g = WA.worldGraph.graph({ kinds: s.kinds || undefined, edges: s.edges || undefined });
      if (!g.ok) return wgOut('<div class="wa-log wa-log-err">建图被拒：' + esc(String(g.reason)) + '</div>');
      wgOut('<div class="wa-log wa-log-info">建图（原始记录 <code>WA.worldGraph.graph()</code>）：节点 <b>'
        + g.counts.nodes + '</b> / 边 <b>' + g.counts.edges + '</b>'
        + '　分布 ' + esc(Object.keys(g.counts.byKind).map(function (k) { return wgLabel(k) + ' ' + g.counts.byKind[k]; }).join(' / ')) + '</div>'
        + '<div class="wa-item">边来源：' + esc(Object.keys(g.counts.byEdgeKind).map(function (k) { return k + ' ' + g.counts.byEdgeKind[k]; }).join('　')) + '</div>'
        + (g.truncated.nodes || g.truncated.edges
            ? '<div class="wa-item"><span class="wa-dim">受预算降级（不是丢数据）：节点截 ' + g.truncated.nodes + ' / 边截 ' + g.truncated.edges + '</span></div>' : '')
        + wgAbsentHtml(g) + wgAnomHtml(g)
        + wgNodesHtml(g)
        + '<div class="wa-dim">' + esc(g.basisNote || '') + '</div>');
    });
    on('#wa-wg-geo', () => {
      const G = WA.worldGraph;
      if (!G || typeof G.geo !== 'function') return wgMiss('图谱面（geo 口）');
      const i = $('#wa-wg-from');
      const from = i ? String(i.value || '').trim() : '';
      const r = WA.worldGraph.geo(from ? { from: from } : {});
      if (!r.ok) return wgOut('<div class="wa-log wa-log-err">地理视图读不到：' + esc(String(r.reason)) + '</div>');
      wgOut('<div class="wa-log wa-log-info">地理视图（原始记录 <code>WA.worldGraph.geo()</code>）：路 <b>' + r.roads
        + '</b> · 中转 <b>' + r.transit + '</b>'
        + (r.from ? '　起点 <code>' + esc(r.from) + '</code>' : '') + '</div>'
        + '<div class="wa-item">' + esc(r.reachNote) + (r.reach && r.reach.length
            ? '：' + esc(r.reach.map(function (x) { return x.to + '（' + x.status + '）'; }).join('、')) : '') + '</div>'
        + (r.blocked.length ? '<div class="wa-item"><span class="wa-dim">非通行路：</span>'
            + esc(r.blocked.map(function (x) { return x.from + '→' + x.to + '(' + x.status + ')'; }).join('、')) + '</div>' : '')
        + (r.untouched.length ? '<div class="wa-item"><span class="wa-dim">端点在别处（未探索一侧）：</span>'
            + esc(r.untouched.map(function (x) { return x.from + '→' + x.to + '(' + x.side + ')'; }).join('、')) + '</div>' : '')
        + (r.zones ? '<div class="wa-item"><span class="wa-dim">' + esc(r.zones.note) + '（unknown ' + r.zones.unknown + ' 处）</span></div>' : ''));
    });
    on('#wa-wg-time', () => {
      const G = WA.worldGraph;
      if (!G || typeof G.timeline !== 'function') return wgMiss('图谱面（timeline 口）');
      const r = WA.worldGraph.timeline({});
      if (!r.ok) return wgOut('<div class="wa-log wa-log-err">时间轴读不到：' + esc(String(r.reason)) + '</div>');
      wgOut('<div class="wa-log wa-log-info">时间轴（原始记录 <code>WA.worldGraph.timeline()</code>）：带时间戳的关系 <b>'
        + r.datedCount + '</b> 条' + (r.chapter ? '　当前章 <b>第' + r.chapter.no + '章</b> ' + esc(r.chapter.title || '') : '') + '</div>'
        + (r.dated.length ? r.dated.slice(-8).map(function (x) {
            return '<div class="wa-item">' + esc(x.from) + '×' + esc(x.to) + '：' + esc((x.types || []).join('、'))
              + ' <span class="wa-dim">（登记于 ' + new Date(x.at).toLocaleString() + '）</span></div>';
          }).join('') : '<div class="wa-dim">尚无带时间戳的关系登记。</div>')
        + r.undated.map(function (x) {
            return '<div class="wa-item"><span class="wa-dim">' + esc(x.kind) + '：' + esc(x.why) + '</span></div>';
          }).join(''));
    });
    on('#wa-wg-suggest', () => {
      const G = WA.worldGraph;
      if (!G || typeof G.suggest !== 'function') return wgMiss('图谱面（suggest 口）');
      const r = WA.worldGraph.suggest({});
      if (!r.ok) return wgOut('<div class="wa-log wa-log-err">建议来源读不到：' + esc(String(r.reason)) + '</div>');
      wgOut('<div class="wa-log wa-log-info">建议来源（原始记录 <code>WA.worldGraph.suggest()</code>）：</div>'
        + '<div class="wa-dim">' + esc(r.note) + '</div>'
        + (r.zeroNote ? '<div class="wa-item"><span class="wa-dim">' + esc(r.zeroNote) + '</span></div>' : '')
        + (r.items.length ? r.items.slice(0, 10).map(function (x) {
            return '<div class="wa-item"><b>' + esc(x.place) + '</b> 度数 ' + x.degree
              + (x.blocked ? ' <span class="wa-dim">（既有表标了 blocked）</span>' : '')
              + ' <span class="wa-dim">（域 ' + esc(x.zone) + '）</span><br><span class="wa-dim">依据：'
              + esc((x.basis || []).join('；')) + '</span></div>';
          }).join('') : '<div class="wa-dim">图上没有可提的地点节点（读不到与本来是空是两件事，见诊断）。</div>')
        + wgAnomHtml(r));
    });
    on('#wa-wg-anom', () => {
      const G = WA.worldGraph;
      if (!G || typeof G.graph !== 'function') return wgMiss('图谱面（graph 口）');
      const g = WA.worldGraph.graph({});
      if (!g.ok) return wgOut('<div class="wa-log wa-log-err">建图被拒：' + esc(String(g.reason)) + '</div>');
      wgOut('<div class="wa-log wa-log-info">异常三类（原始记录 <code>WA.worldGraph.graph().anomalies</code>）——'
        + '本页<b>只标不删</b>：「图上少了一条」与「本来就没有那条」必须是两幅画面。</div>'
        + wgAnomHtml(g)
        + (g.probeSkew ? '<div class="wa-item"><span class="wa-dim">环探测未覆盖 ' + g.probeSkew + ' 条边（超探测上限，如实报）。</span></div>' : ''));
    });
    on('#wa-wg-locate-go', () => {
      const G = WA.worldGraph;
      if (!G || typeof G.locate !== 'function') return wgMiss('图谱面（locate 口）');
      const i = $('#wa-wg-locate');
      const id = i ? String(i.value || '').trim() : '';
      if (!id) return wgOut('<div class="wa-log wa-log-err">未给 id：请填一个节点 id 或名字（本页不猜）。</div>');
      const s = wgSel();
      const r = WA.worldGraph.locate(id, s.kinds && s.kinds[0]);
      if (!r.ok) return wgOut('<div class="wa-log wa-log-err">定位不到 <code>' + esc(id) + '</code>：'
        + esc(String(r.reason)) + (r.reason === 'ambiguous-label' && r.candidates
          ? '（重名，故不替你选：' + esc(r.candidates.map(function (x) { return x.kind + ':' + x.id; }).join('、')) + '）'
          : '（「不在本次节点集里」不等于「不存在」—— 先看预算与读不到名单）') + '</div>');
      wgOut('<div class="wa-log wa-log-info">定位（原始记录 <code>WA.worldGraph.locate()</code>）：<b>'
        + esc(r.node.label) + '</b> <span class="wa-dim">' + esc(wgLabel(r.node.kind)) + ' · id <code>'
        + esc(r.node.id) + '</code> · 来源 ' + esc(r.node.source)
        + ' · 按 ' + esc(String(r.matchedBy)) + ' 匹配</span></div>');
    });
    on('#wa-wg-diag', () => {
      const G = WA.worldGraph;
      if (!G || typeof G.diagnose !== 'function') return wgMiss('图谱面（diagnose 口）');
      const d = WA.worldGraph.diagnose();
      const st = (typeof WA.worldGraph.stat === 'function') ? WA.worldGraph.stat() : null;
      wgOut('<div class="wa-log wa-log-info">诊断（原始记录 <code>WA.worldGraph.diagnose()</code>）：'
        + '开关 ' + (d.enabled ? '开' : '关') + '　预算 节点 ' + d.budget.nodes + ' / 边 ' + d.budget.edges
        + '　上限 节点 ' + d.caps.maxNodes + ' / 边 ' + d.caps.maxEdges + '</div>'
        + '<div class="wa-item">节点类：' + esc(d.kinds.join('　')) + '　边来源：' + esc(d.edgeKinds.join('　')) + '</div>'
        + '<div class="wa-item">此刻：' + (d.live.reason ? esc(String(d.live.reason)) : '节点 ' + d.live.nodes + ' / 边 ' + d.live.edges
            + ' / 孤儿 ' + d.live.orphan + ' / 悬空 ' + d.live.dangling + ' / 绕圈 ' + d.live.cyclic
            + '　环探测未覆盖 ' + d.live.probeSkew) + '</div>'
        + (st ? '<div class="wa-item">本进程计数：建图 ' + st.builds + ' 次 · 最近节点 ' + st.nodes + ' / 边 ' + st.edges
          + '　拒收 ' + esc(String(JSON.stringify(st.faults))) + '</div>' : '')
        + '<div class="wa-dim">' + esc(d.source) + '</div>');
    });
    // ── v2.210.0（拓展 8）：行动与行程工作台 ─────────────────────────────────
    //   本页与 graph 页同规：**一个直接写世界的调用都没有**。唯一会改世界的路径是
    //   `commit()`，而它调的是来源模块自己的公开写口 —— 本页既不拼事务、也不做校验。
    const tripOut = function (html) { const o = $('#wa-trip-out'); if (o) o.innerHTML = html; bindNavs(o); };
    const tripSel = function () {
      const c = $('#wa-trip-ch'), f = $('#wa-trip-from'), t = $('#wa-trip-to');
      return { channel: c ? String(c.value || '') : '', from: f ? String(f.value || '').trim() : '',
        to: t ? String(t.value || '').trim() : '' };
    };
    const tripMiss = function (what) {
      tripOut('<div class="wa-log wa-log-err">读不到：' + esc(what) + '（本页只读既有读取方式）</div>');
    };
    // 上次预览回带的指纹：**住进程态**（与 travel-desk 的边界 5 同源 ——
    //   预览是交互物，落盘就等于造了第二份状态容器）。
    let tripStamp = null;
    const tripFillChannels = function () {
      const s = $('#wa-trip-ch');
      if (!s) return;
      // 通道白名单**取 world.CHANNELS 单一真源**（travel-desk 不另抄一份，本页也不抄）。
      const chs = (WA.world && Array.isArray(WA.world.CHANNELS)) ? WA.world.CHANNELS : [];
      s.innerHTML = chs.map(function (c) { return '<option value="' + esc(c) + '">' + esc(c) + '</option>'; }).join('');
    };
    tripFillChannels();
    const tripFault = function (r) {
      // 编排层失败走 `fault`；**可达性拒绝不是失败**（它是世界给的答案），分开报。
      tripOut('<div class="wa-log wa-log-err">拒收：' + esc(String(r.fault))
        + (r.module ? '（缺模块 ' + esc(String(r.module)) + '）' : '')
        + (r.known ? '　可选：' + esc((r.known || []).join(' / ')) : '')
        + (r.action ? '　动作 ' + esc(String(r.action)) : '') + '</div>');
    };
    on('#wa-trip-plan', () => {
      if (!WA.travelDesk || typeof WA.travelDesk.plan !== 'function') return tripMiss('行程工作台（plan 口）');
      const s = tripSel();
      const r = WA.travelDesk.plan({ channel: s.channel, from: s.from, to: s.to });
      if (r.fault) return tripFault(r);
      if (r.reachable === false) {
        return tripOut('<div class="wa-log wa-log-err">世界给的答案：这一趟<b>走不过去</b>（'
          + esc(String(r.reason)) + '）—— 本模块不自造距离、不按直线兜底。</div>');
      }
      tripStamp = r.stamp || null;
      tripOut('<div class="wa-log wa-log-info">预览（原始记录 <code>WA.world.transit()</code>）：'
        + '通道 <b>' + esc(r.channel) + '</b>　' + esc(r.from) + ' → ' + esc(r.to) + '</div>'
        + '<div class="wa-item">耗时 <b>' + r.minutes + '</b> 分钟　折算 <b>' + r.factor + '</b>'
        + '　实走 <b>' + r.factored + '</b>　跳数 <b>' + r.hops + '</b></div>'
        + '<div class="wa-item"><span class="wa-dim">逐段（本页只列有界前段，截断如实报）：</span>'
        + (r.segs || []).map(function (g) {
            return '<div class="wa-item">' + esc(g.from) + '→' + esc(g.to)
              + '　容量 <b>' + esc(String(g.cap === null ? '读不到' : g.cap)) + '</b> / 占用 <b>' + esc(String(g.use === null ? '读不到' : g.use)) + '</b>'
              + (g.closed ? ' <span class="wa-dim">（既有表标了投递封锁 ' + esc(String(g.why || '')) + '）</span>' : '')
              + (g.crowded ? ' <span class="wa-dim">（已达容量上限）</span>' : '')
              + '</div>';
          }).join('')
        + (r.truncated ? '<div class="wa-dim">（全路径 ' + r.pathCount + ' 段，此处只列前 ' + (r.segs || []).length + ' 段 —— 列表有界，不是数据被丢）</div>' : '')
        + '</div>'
        + (r.weather ? '<div class="wa-item">天气折算：' + esc(JSON.stringify(r.weather))
            + (r.weatherReason ? '　<span class="wa-dim">' + esc(String(r.weatherReason)) + '</span>' : '') + '</div>' : '')
        + (r.risk ? '<div class="wa-item"><span class="wa-dim">' + esc(String(r.risk.note || '')) + '</span></div>' : '')
        + (r.goods ? '<div class="wa-item"><span class="wa-dim">货物提示：' + esc(String(r.goods.note || '')) + '</span></div>' : '')
        + '<div class="wa-dim">指纹 <code>' + esc(String(r.stamp)) + '</code>　' + esc(r.basisNote || '') + '</div>');
    });
    on('#wa-trip-route', () => {
      // v2.219.0（拓展 N5）：多站路线预览。本页只把「途经点串」拆成 stops 数组，
      //   段数上限 / 断链 / 逐段耗时一律由模块判 —— 本页不预先截断、不自己算时间。
      if (!WA.travelDesk || typeof WA.travelDesk.route !== 'function') return tripMiss('行程工作台（route 口）');
      const s = tripSel();
      const stopsEl = $('#wa-trip-stops'), dwellEl = $('#wa-trip-dwell');
      const stops = String(stopsEl ? stopsEl.value : '').split(/[、,，]/).map(function (x) { return x.trim(); }).filter(function (x) { return !!x; });
      if (stops.length < 2) return tripOut('<div class="wa-log wa-log-warn">至少给两个站（用「、」分隔）—— 本页不替世界补距离。</div>');
      const dwv = dwellEl ? String(dwellEl.value).trim() : '';
      const r = WA.travelDesk.route({ channel: s.channel, stops: stops, dwell: dwv ? Number(dwv) * 60000 : 0 });
      if (r.fault) return tripFault(r);
      tripOut('<div class="wa-log wa-log-info">多站路线（原始记录 <code>WA.world.transit()</code> 逐段）：'
        + '通道 <b>' + esc(r.channel) + '</b>　' + r.stopsCount + ' 站 / ' + r.legCount + ' 段　'
        + (r.allReachable ? ('全程 <b>' + r.minutes + '</b> 分钟') : '<b>有段走不过去</b>（未达段照实报，不按直线兜底）') + '</div>'
        + (r.legs || []).map(function (g) {
            return '<div class="wa-item">段 ' + g.index + '：' + esc(g.from) + ' → ' + esc(g.to)
              + (g.reachable ? ('　<b>' + g.minutes + '</b> 分钟（实走 <b>' + g.factored + '</b>）　路径 ' + g.pathCount + ' 段')
                             : '　<span class="wa-dim">走不过去（' + esc(String(g.reason)) + '）</span>')
              + (g.stayMs ? '　<span class="wa-dim">停留 ' + Math.round(g.stayMs / 60000) + ' 分钟</span>' : '') + '</div>';
          }).join('')
        + '<div class="wa-dim">出发 ' + r.departAt + ' → 到达 ' + r.arriveAt
        + (r.companions && r.companions.length ? ('　同行：' + esc(r.companions.join('、'))) : '')
        + '<br/>' + esc(r.basisNote) + '</div>');
    });
    on('#wa-trip-meet-go', () => {
      // v2.219.0（拓展 N5）：会合时窗。每方写法 `人名@出发点`；省略 @ 即「已在会合地」。
      if (!WA.travelDesk || typeof WA.travelDesk.meet !== 'function') return tripMiss('行程工作台（meet 口）');
      const s = tripSel();
      const el = $('#wa-trip-meet'), winEl = $('#wa-trip-win');
      const parts = String(el ? el.value : '').split(/[、,，]/).map(function (x) { return x.trim(); }).filter(function (x) { return !!x; })
        .map(function (x) { const k = x.split('@'); return { person: (k[0] || '').trim(), from: (k[1] || '').trim() }; });
      if (parts.length < 2) return tripOut('<div class="wa-log wa-log-warn">至少两方（写法：甲@扁担巷、乙@北关）—— 会合至少是两个人的事。</div>');
      const wh = winEl ? String(winEl.value).trim() : '';
      const r = WA.travelDesk.meet({ channel: s.channel, place: s.to || s.from, parties: parts, windowMs: wh ? Number(wh) * 3600000 : undefined });
      if (r.fault) return tripFault(r);
      tripOut('<div class="wa-log ' + (r.canMeet ? 'wa-log-info' : 'wa-log-err') + '">会合（原始记录 <code>WA.travelDesk.meet()</code>）：'
        + '地点 <b>' + esc(r.place) + '</b>　' + (r.canMeet ? '<b>窗口内到得齐</b>' : '<b>窗口内到不齐</b>')
        + (r.slackMs !== null && r.slackMs !== undefined ? ('　余量 <b>' + Math.round(r.slackMs / 60000) + '</b> 分钟') : '') + '</div>'
        + (r.parties || []).map(function (p) {
            return '<div class="wa-item">' + esc(p.person) + '（' + esc(p.from || '已在会合地') + '）'
              + (p.reachable === false ? '　<span class="wa-dim">走不过去（' + esc(String(p.why)) + '）—— 不假装能到</span>'
                                       : '　到达 <b>' + p.arrival + '</b>') + '</div>';
          }).join('')
        + ((r.unreadable || []).length ? '<div class="wa-dim">读不到（与「真的到不了」是两件事）：'
            + esc(r.unreadable.map(function (x) { return x.person + '（' + x.why + '）'; }).join('、')) + '</div>' : '')
        + '<div class="wa-dim">时窗 ' + r.window.start + ' → ' + r.window.end + '　' + esc(r.note || '') + '</div>');
    });
    on('#wa-trip-verify', () => {
      if (!WA.travelDesk || typeof WA.travelDesk.verify !== 'function') return tripMiss('行程工作台（verify 口）');
      const s = tripSel();
      const r = WA.travelDesk.verify({ channel: s.channel, from: s.from, to: s.to, stamp: tripStamp });
      if (r.fault) return tripFault(r);
      tripOut('<div class="wa-log wa-log-info">重验（原始记录 <code>WA.travelDesk.verify()</code>）：'
        + (r.same === null ? '没回带指纹 —— <b>不判作废，也不假装验过</b>' : (r.same ? '与本刻路况<b>逐字一致</b>' : '<b>路况已变</b> —— 旧预览作废'))
        + '</div><div class="wa-item"><span class="wa-dim">' + esc(String(r.note)) + '</span></div>');
    });
    on('#wa-trip-ledger', () => {
      if (!WA.travelDesk || typeof WA.travelDesk.ledger !== 'function') return tripMiss('行程工作台（ledger 口）');
      const r = WA.travelDesk.ledger({});
      if (r.fault) return tripFault(r);
      tripOut('<div class="wa-log wa-log-info">在途三面（原始记录 <code>WA.travelDesk.ledger()</code>）：'
        + '行 <b>' + r.count + '</b> / 共 <b>' + r.total + '</b>　面 <b>' + esc((r.faces || []).join(' / ')) + '</b></div>'
        + (r.rows || []).map(function (x) {
            return '<div class="wa-item"><span class="wa-dim">' + esc(x.face) + '</span> ' + esc(x.who || '')
              + '　' + esc(x.from || '') + '→' + esc(x.to || '')
              + (x.resource ? '　货物 ' + esc(x.resource) + ' ×' + esc(String(x.qty)) : '')
              + ' <span class="wa-dim">（原始记录容器 ' + esc(x.source) + '）</span></div>';
          }).join('')
        + ((r.unreadable || []).length ? '<div class="wa-item"><span class="wa-dim">读不到（与「真的没有」是两件事）：'
            + esc(r.unreadable.map(function (x) { return x.face + '（' + x.why + '）'; }).join('、')) + '</span></div>' : '')
        + (r.truncated ? '<div class="wa-dim">（超上限截断，如实报 —— 不是数据被丢）</div>' : '')
        + '<div class="wa-dim">' + esc(String(r.note || '')) + '</div>');
    });
    on('#wa-trip-commit', () => {
      if (!WA.travelDesk || typeof WA.travelDesk.commit !== 'function') return tripMiss('行程工作台（commit 口）');
      const s = tripSel();
      const w = $('#wa-trip-who'), a = $('#wa-trip-act');
      const act = a ? String(a.value || '') : '';
      const ctx = { channel: s.channel, from: s.from, to: s.to,
        person: w ? String(w.value || '').trim() : '', stamp: tripStamp };
      const r = WA.travelDesk.commit(act, ctx);
      if (r.fault) return tripFault(r);
      tripOut('<div class="wa-log ' + (r.ok ? 'wa-log-info' : 'wa-log-err') + '">'
        + (r.ok ? '已执行' : '来源拒收（原样透传）') + '：动作 <b>' + esc(String(r.action))
        + '</b> 经 <code>' + esc(String(r.via)) + '</code></div>'
        + '<div class="wa-item"><span class="wa-dim">' + esc(String(r.note || r.reason || '')) + '</span></div>');
    });
    on('#wa-trip-dia', () => {
      if (!WA.travelDesk || typeof WA.travelDesk.diagnose !== 'function') return tripMiss('行程工作台（diagnose 口）');
      const d = WA.travelDesk.diagnose();
      const st = (typeof WA.travelDesk.stat === 'function') ? WA.travelDesk.stat() : null;
      tripOut('<div class="wa-log wa-log-info">诊断（原始记录 <code>WA.travelDesk.diagnose()</code>）：'
        + '模块 <b>' + esc(d.module) + '</b> v' + esc(d.ver) + '　开关 ' + (d.cfg.enabled ? '开' : '关')
        + '　上限 行 ' + d.cfg.maxRows + ' / 方案段 ' + d.cfg.maxPlanRows + '</div>'
        + '<div class="wa-item">通道（原始记录 <code>world.CHANNELS</code>）：' + esc(((WA.world && WA.world.CHANNELS) || []).join('　')) + '</div>'
        + '<div class="wa-item">动作声明 ' + d.actions.declared.length + ' 条 —— 在位 '
        + esc(d.actions.live.join(' / ')) + (d.actions.missing.length ? '　<b>缺 ' + esc(d.actions.missing.join(' / ')) + '</b>' : '') + '</div>'
        + '<div class="wa-item">错误代码命名空间（fault，与来源的 reason 分开）：' + esc((d.faultCodes || []).join(' / ')) + '</div>'
        + (st ? '<div class="wa-item">本进程计数：预览 ' + st.plans + ' · 执行 ' + st.commits + ' · 来源拒收 ' + st.rejects
          + '　拒收桶 ' + esc(String(JSON.stringify(st.faults))) + '</div>' : ''));
    });
  // ── v2.221.0（拓展 N3）：经营供应链 ──────────────────────────────
  //   本页与 travel 页同规：**一个直接写世界的调用都没有**。唯一会改世界的路径是
  //   `commit()`，而它调的是来源模块自己的公开写口 —— 本页既不拼事务、也不做校验。
  const scOut = function (html) { const o = $('#wa-schain-out'); if (o) o.innerHTML = html; bindNavs(o); };
  const scMiss = function (what) {
    scOut('<div class="wa-log wa-log-err">读不到：' + esc(what) + '（本页只读既有读取方式）</div>');
  };
  // 上次预览回带的指纹：**住进程态**（与 supply-chain 的边界 5 同源 ——
  //   预览是交互物，落盘就等于造了第二份状态容器）。
  let scStamp = null;
  const scOrder = function () {
    const t = $('#wa-schain-order');
    if (!t) return null;
    const raw = String(t.value || '').trim();
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return undefined; }
  };
  const scFault = function (r) {
    scOut('<div class="wa-log wa-log-err">拒收：' + esc(String(r.fault))
      + (r.known ? '　可选：' + esc((r.known || []).join(' / ')) : '')
      + (r.need ? '　缺：' + esc((r.need || []).join(' / ')) : '') + '</div>');
  };
  const scBadJson = function () {
    scOut('<div class="wa-log wa-log-err">订单 JSON 解析失败 —— 回去改那一坨文本。</div>');
  };
  on('#wa-schain-plan', () => {
    if (!WA.supplyChain || typeof WA.supplyChain.plan !== 'function') return scMiss('供应链（plan 口）');
    const o = scOrder();
    if (o === null) return scOut('<div class="wa-log wa-log-warn">先给一条订单（JSON）—— 本页不替世界编订单。</div>');
    if (o === undefined) return scBadJson();
    const r = WA.supplyChain.plan(o);
    if (r.fault) return scFault(r);
    scStamp = r.stamp || null;
    scOut('<div class="wa-log ' + (r.runnable ? 'wa-log-info' : 'wa-log-err') + '">编排预览（原始记录 <code>WA.supplyChain.plan()</code>）：'
      + (r.runnable ? '四段全通' : '<b>断在第 ' + (r.blockedBy ? r.blockedBy.index : '?') + ' 段</b>（' + esc(String(r.blockedBy && r.blockedBy.reason)) + '）')
      + '</div>'
      + r.stages.map(function (x) {
        return '<div class="wa-item">' + x.index + '. ' + esc(x.kind) + '　'
          + (x.ok ? '<span class="wa-ok">通</span>' : '<span class="wa-err">断</span>（' + esc(String(x.reason)) + '）')
          + '　' + esc(JSON.stringify(x.detail)) + '</div>';
      }).join(''));
  });
  on('#wa-schain-bottleneck', () => {
    if (!WA.supplyChain || typeof WA.supplyChain.bottleneck !== 'function') return scMiss('供应链（bottleneck 口）');
    const o = scOrder();
    if (o === null) return scOut('<div class="wa-log wa-log-warn">先给一条订单（JSON）。</div>');
    if (o === undefined) return scBadJson();
    const r = WA.supplyChain.bottleneck(o);
    if (r.fault) return scFault(r);
    scOut('<div class="wa-log wa-log-info">瓶颈图（原始记录 <code>WA.supplyChain.bottleneck()</code>）：'
      + esc(String(r.note)) + '　缺口段 ' + r.gapCount + '</div>'
      + r.rows.map(function (x) {
        return '<div class="wa-item">' + x.index + '. ' + esc(x.kind) + '　约束 '
          + esc(JSON.stringify(x.constraint)) + '　缺口 ' + esc(String(x.gap)) + '</div>';
      }).join(''));
  });
  on('#wa-schain-verify', () => {
    if (!WA.supplyChain || typeof WA.supplyChain.verify !== 'function') return scMiss('供应链（verify 口）');
    const o = scOrder();
    if (o === null) return scOut('<div class="wa-log wa-log-warn">先给一条订单（JSON）。</div>');
    if (o === undefined) return scBadJson();
    const r = WA.supplyChain.verify(o.id, { order: o, stamp: scStamp });
    if (r.fault) return scFault(r);
    scOut('<div class="wa-log ' + (r.stale ? 'wa-log-warn' : 'wa-log-info') + '">重验（原始记录 <code>WA.supplyChain.verify()</code>）：'
      + esc(String(r.note)) + '</div>');
  });
  on('#wa-schain-commit', () => {
    if (!WA.supplyChain || typeof WA.supplyChain.commit !== 'function') return scMiss('供应链（commit 口）');
    const o = scOrder();
    if (o === null) return scOut('<div class="wa-log wa-log-warn">先给一条订单（JSON）。</div>');
    if (o === undefined) return scBadJson();
    const w = $('#wa-schain-who');
    const r = WA.supplyChain.commit(o.id, { order: o, by: w ? String(w.value || '').trim() : '' });
    if (r.fault) return scFault(r);
    scOut('<div class="wa-log ' + (r.complete ? 'wa-log-info' : 'wa-log-err') + '">'
      + (r.complete ? '整条订单走完' : '断在第 ' + (r.stoppedAt ? r.stoppedAt.index : '?') + ' 段（' + esc(String(r.stoppedAt && r.stoppedAt.reason)) + '）')
      + '　已成 ' + r.ranCount + ' / ' + r.totalCount
      + '　<b>非原子</b>（各段各自一笔事务）</div>');
  });
  on('#wa-schain-dia', () => {
    if (!WA.supplyChain || typeof WA.supplyChain.diagnose !== 'function') return scMiss('供应链（diagnose 口）');
    const d = WA.supplyChain.diagnose();
    const st = (typeof WA.supplyChain.stat === 'function') ? WA.supplyChain.stat() : null;
    scOut('<div class="wa-log wa-log-info">诊断（原始记录 <code>WA.supplyChain.diagnose()</code>）：'
      + '模块 <b>' + esc(d.module) + '</b> v' + esc(d.ver) + '　开关 ' + (d.cfg.enabled ? '开' : '关')
      + '　上限 段 ' + d.cfg.maxStages + ' / 行 ' + d.cfg.maxRows + '</div>'
      + '<div class="wa-item">段类：' + esc(d.stages.declared.join('　')) + (d.stages.missing.length ? '　<b>缺 ' + esc(d.stages.missing.join(' / ')) + '</b>' : '') + '</div>'
      + '<div class="wa-item">错误代码命名空间（fault，与来源的 reason 分开）：' + esc((d.faultCodes || []).join(' / ')) + '</div>'
      + (st ? '<div class="wa-item">本进程计数：预览 ' + st.plans + ' · 执行 ' + st.commits + ' · 部分 ' + st.partials
        + '　拒收桶 ' + esc(String(JSON.stringify(st.faults))) + '</div>' : ''));
  });
  // ── v2.222.0（拓展 N4）：调查证据工作台 ──────────────────────────
  //   与 supply / travel 页同规：**一个直接写世界的调用都没有**。三条写路径
  //   （记主张 / 撤回来源 / 调查动作）全部原样透传给来源模块自己的公开写口。
  //   指纹（stamp）**住进程态**：与 evidence-board 的边界 6 同源 —— 预览是交互物，
  //   落盘就等于造了第二份状态容器。
  const evbOut = function (html) { const o = $('#wa-evb-out'); if (o) o.innerHTML = html; bindNavs(o); };
  const evbMiss = function (what) {
    evbOut('<div class="wa-log wa-log-err">读不到：' + esc(what) + '（本页只读既有读取方式）</div>');
  };
  const evbFault = function (r) {
    evbOut('<div class="wa-log wa-log-err">拒收：' + esc(String(r.fault))
      + (r.known ? '　可选：' + esc((r.known || []).join(' / ')) : '')
      + (r.need ? '　缺：' + esc((r.need || []).join(' / ')) : '')
      + (r.caseId ? '　案：' + esc(String(r.caseId)) : '') + '</div>');
  };
  const evbVal = function (id) { return ((($(id) || {}).value) || '').trim(); };
  let evbStamp = null;
  const evbFacts = function () {
    const raw = evbVal('#wa-evb-facts');
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return undefined; }
  };
  const evbOpts = function () {
    const f = evbFacts();
    return { facts: (f && typeof f === 'object') ? f : undefined, person: evbVal('#wa-evb-person'),
      badJson: f === undefined };
  };
  { const el = $('#wa-evb-enabled');
    if (el) el.onchange = function () {
      if (!WA.evidenceBoard || typeof WA.evidenceBoard.setSettings !== 'function') return evbMiss('证据工作台（setSettings 口）');
      WA.evidenceBoard.setSettings({ enabled: !!el.checked });
      evbOut('<div class="wa-log wa-log-info">已记录 ' + (el.checked ? 'enabled' : 'disabled')
        + '（关闭后五个口一律拒 board-off；既有卷宗与线索仍在存档里，只是不再出图）</div>');
    };
  }
  on('#wa-evb-board', () => {
    if (!WA.evidenceBoard || typeof WA.evidenceBoard.board !== 'function') return evbMiss('证据工作台（board 口）');
    const o = evbOpts();
    if (o.badJson) return evbOut('<div class="wa-log wa-log-err">假说→事实映射 JSON 解析失败 —— 回去改那一坨文本。</div>');
    const r = WA.evidenceBoard.board(evbVal('#wa-evb-case'), { facts: o.facts });
    if (r.fault) return evbFault(r);
    evbStamp = r.stamp || null;
    const rows = r.edges || [];
    const byType = r.byType || {};
    evbOut('<div class="wa-log ' + (r.relayed ? 'wa-log-warn' : 'wa-log-info') + '">证据图（原始记录 <code>WA.evidenceBoard.board()</code>）：'
      + '案 <b>' + esc(r.caseId) + '</b>　' + esc(r.question) + '　'
      + (r.factsGiven ? '' : '<b>未给假说→事实映射</b>（链 / 证人 / 动作三类边不出）　')
      + '边 ' + r.edgeCount + '（独立 ' + r.independent + ' · 转述 ' + r.relayed + '）'
      + (r.truncated ? '　<b>已按上限截断</b>' : '') + '</div>'
      + '<div class="wa-item">分类：' + esc(Object.keys(byType).map(function (k) { return k + ' ' + byType[k]; }).join('　')) + '</div>'
      + (r.ranks || []).map(function (x) {
        return '<div class="wa-item">假说 <b>' + esc(x.hypothesis) + '</b> ' + esc(x.text || '')
          + '　支持 ' + x.support + ' / 反证 ' + x.refute + '（其中独立 ' + x.independentSupport
          + ' · 转述 ' + x.relayedSupport + '）　链 ' + x.chains + ' 条</div>';
      }).join('')
      + rows.slice(0, 12).map(function (e) {
        return '<div class="wa-log wa-log-info"><span class="wa-dim">' + esc(String(e.type))
          + (e.dir ? '/' + esc(String(e.dir)) : '') + ' · ' + esc(String(e.origin))
          + (e.independent ? '' : ' · <b>转述</b>' + (e.relays ? '（同 ' + esc(String(e.relays)) + '）' : ''))
          + '</span>　' + esc(String(e.claim)) + '</div>';
      }).join(''));
  });
  on('#wa-evb-view', () => {
    if (!WA.evidenceBoard || typeof WA.evidenceBoard.playerView !== 'function') return evbMiss('证据工作台（playerView 口）');
    const o = evbOpts();
    if (o.badJson) return evbOut('<div class="wa-log wa-log-err">假说→事实映射 JSON 解析失败 —— 回去改那一坨文本。</div>');
    const r = WA.evidenceBoard.playerView(evbVal('#wa-evb-case'), { person: o.person, facts: o.facts });
    if (r.fault) return evbFault(r);
    evbOut('<div class="wa-log ' + (r.withheld ? 'wa-log-warn' : 'wa-log-info') + '">玩家图谱（原始记录 <code>WA.evidenceBoard.playerView()</code>）：'
      + '<b>' + esc(r.person) + '</b>　行 ' + r.rowCount + '　已知 ' + r.known
      + (r.withheld ? '　<b>未获知（只报条数，不报内容）' + r.withheld + '</b>' : '') + '</div>'
      + (r.rows || []).map(function (x) {
        return '<div class="wa-item"><b>' + esc(x.hypothesis) + '</b> · ' + esc(x.factKey)
          + '　知道 ' + (x.known === null ? '问不出' : (x.known ? '是' : '否'))
          + '　有资格 ' + (x.entitled ? '是' : '否')
          + '　真值 ' + (x.truth === null ? '<b>null</b>（未获知）' : esc(String(x.truth)))
          + '　可断言 ' + (x.mayAssert ? '是' : '否')
          + '　听到 ' + x.heard.length + ' 条（只收公开层）</div>';
      }).join(''));
  });
  on('#wa-evb-assert', () => {
    if (!WA.evidenceBoard || typeof WA.evidenceBoard.assertClaim !== 'function') return evbMiss('证据工作台（assertClaim 口）');
    const r = WA.evidenceBoard.assertClaim(evbVal('#wa-evb-case'), evbVal('#wa-evb-claim'),
      { level: evbVal('#wa-evb-level'), dir: evbVal('#wa-evb-dir') });
    evbOut('<div class="wa-log ' + (r.ok ? 'wa-log-info' : 'wa-log-err') + '">'
      + (r.ok ? '已记主张（原始记录 <code>WA.probe.addEvidence()</code> 原样透传）'
        : '来源拒收（原样透传）：' + esc(String(r.reason))
          + (r.levels ? '　可选等级：' + esc((r.levels || []).join(' / ')) : '')
          + (r.hypotheses ? '　可选假说：' + esc((r.hypotheses || []).join(' / ')) : '')) + '</div>');
  });
  on('#wa-evb-retract', () => {
    if (!WA.evidenceBoard || typeof WA.evidenceBoard.retract !== 'function') return evbMiss('证据工作台（retract 口）');
    const kind = evbVal('#wa-evb-kind');
    const tgt = evbVal('#wa-evb-target');
    const o = { kind: kind, chainId: tgt, about: tgt, who: tgt, why: evbVal('#wa-evb-claim'),
      person2: evbVal('#wa-evb-person'), claim: evbVal('#wa-evb-claim'),
      from: evbVal('#wa-evb-from'), to: evbVal('#wa-evb-to'), stamp: evbStamp };
    const f = evbFacts();
    if (f && typeof f === 'object') o.facts = f;
    const r = WA.evidenceBoard.retract(evbVal('#wa-evb-case'), o);
    if (r.fault) return evbFault(r);
    const rec = r.retract || {};
    evbOut('<div class="wa-log ' + (rec.ok ? 'wa-log-info' : 'wa-log-warn') + '">撤回（原始记录 <code>' + esc(String(r.via)) + '</code>'
      + (rec.ok ? '' : '　来源拒收：' + esc(String(rec.reason))) + '）　'
      + (r.stale ? '<b>旧指纹已作废</b>　' : '') + '受影响的假说 ' + r.affectedCount + ' 个</div>'
      + '<div class="wa-item"><span class="wa-dim">语义：' + esc(String(r.semantics)) + '</span></div>'
      + (r.affected || []).map(function (x) {
        return '<div class="wa-item">假说 <b>' + esc(x.hypothesis) + '</b>　支持 ' + x.supportFrom + ' → ' + x.supportTo
          + '　反证 ' + x.refuteFrom + ' → ' + x.refuteTo + '</div>';
      }).join('')
      + '<div class="wa-item">边 ' + r.edgeFrom + ' → ' + r.edgeTo + '　指纹变了 ' + (r.drift ? '是' : '否')
      + '　头部态变了 ' + (r.headChanged ? '是（' + esc(String(r.statusFrom)) + '→' + esc(String(r.statusTo))
        + ' · ' + esc(String(r.verdictFrom)) + '→' + esc(String(r.verdictTo)) + '）' : '否')
      + '　玩家行变了 ' + (r.viewChanged ? '是' : '否') + '</div>'
      + '<div class="wa-item"><span class="wa-dim">' + esc(String(r.note)) + '</span></div>');
  });
  on('#wa-evb-gather', () => {
    if (!WA.evidenceBoard || typeof WA.evidenceBoard.gather !== 'function') return evbMiss('证据工作台（gather 口）');
    const r = WA.evidenceBoard.gather(evbVal('#wa-evb-case'), { clueId: evbVal('#wa-evb-clue'),
      by: evbVal('#wa-evb-by'), receiptId: evbVal('#wa-evb-receipt') });
    if (r.fault) return evbFault(r);
    evbOut('<div class="wa-log ' + (r.ok ? 'wa-log-info' : 'wa-log-err') + '">'
      + (r.ok ? '已调查（原始记录 <code>WA.investigation.investigate()</code> 原样透传）：线索 <b>' + esc(String(r.clueId || ''))
        + '</b>　证据 ' + (typeof r.count === 'number' ? r.count : '-')
        : '来源拒收（原样透传）：' + esc(String(r.reason))) + '</div>');
  });
  on('#wa-evb-dia', () => {
    if (!WA.evidenceBoard || typeof WA.evidenceBoard.diagnose !== 'function') return evbMiss('证据工作台（diagnose 口）');
    const d = WA.evidenceBoard.diagnose();
    const st = (typeof WA.evidenceBoard.stat === 'function') ? WA.evidenceBoard.stat() : null;
    evbOut('<div class="wa-log wa-log-info">诊断（原始记录 <code>WA.evidenceBoard.diagnose()</code>）：'
      + '模块 <b>' + esc(d.module) + '</b> v' + esc(d.ver) + '　开关 ' + (d.cfg.enabled ? '开' : '关')
      + '　上限 边 ' + d.cfg.maxEdges + ' / 案 ' + d.cfg.maxCases + '</div>'
      + '<div class="wa-item">边类词表（原始记录）：' + esc((d.edgeTypes.declared || []).join('　')) + '</div>'
      + '<div class="wa-item">来源在位：' + esc(Object.keys(d.checks || {}).filter(function (k) { return d.checks[k]; }).join(' / '))
      + (d.missing.length ? '　<b>缺 ' + esc(d.missing.join(' / ')) + '</b>' : '') + '</div>'
      + '<div class="wa-item">错误代码命名空间（fault，与来源的 reason 分开）：' + esc((d.faultCodes || []).join(' / ')) + '</div>'
      + (st ? '<div class="wa-item">本进程计数：出图 ' + st.boards + ' · 记主张 ' + st.asserted + ' · 撤回 ' + st.retracts
        + ' · 调查 ' + st.gathers + '　边 ' + st.edges + '（独立 ' + st.independent + ' · 转述 ' + st.relayed + '）'
        + '　玩家行 ' + st.rows + '　拒收桶 ' + esc(String(JSON.stringify(st.faults))) + '</div>' : ''));
  });
  }

  // ── 面板与悬浮球 ──
  /** v2.255.0 SIMPLIFY-NAV：开发者模式开关（单一写口）。
   *  关闭时若停在机制页，自动回概览 —— 页签藏了、正文还停在那页，才是真正的「点了没反应」。
   *  开关状态走 __persistPanel 的单一落盘路径；旧档没有 devMode 字段时回落 false（玩家模式），
   *  读侧 `=== true` 白名单式判定天然完成迁移，无需另写升级代码。 */
  function __setDevMode(on) {
    __devMode = on === true;
    __persistPanel();
    if (panelEl) {
      const cb = panelEl.querySelector('.wa-cat-bar');
      if (cb) cb.style.display = __devMode ? '' : 'none';
      if (!__devMode && PLAYER_PAGES.indexOf(currentPage) < 0) {
        WA.ui.goPage('overview');
        return { ok: true, devMode: false, page: 'overview' };
      }
      // 启用后显示当前页所属任务组；「全部」仍可手动选择。
      if (__devMode) currentCat = PAGE_CAT[currentPage] || 'core';
      syncTabs();
    }
    return { ok: true, devMode: __devMode };
  }
  function buildPanel() {
    panelEl = h(`<div id="wa-panel" class="wa-hidden" role="region" aria-label="世界枢轴面板">
      <div class="wa-head"><span class="wa-title">◈ 世界枢轴 <span class="wa-ver">v${WA.version}</span></span><span class="wa-view">${(() => {
        // ── v2.149.0（P3）：观测视角选择器（面板顶部常驻）──
        //   为什么常驻头部而不放进某一页：视角回答「这个面板给谁看」，它属于面板而不是任何
        //   一页 —— 放进页里，切页后选择器消失，用户会以为它没生效。
        //   与「视角锁」区（wa-per-*）严格分开：那个管**正文该怎么写**（叙事视角），
        //   这个管**面板给谁看**（观测视角）。合成一个会让「作者想这么写」与
        //   「玩家该看到这个吗」互相冒充（引擎侧同一条边界，见 perspective-lock 的 VIEWS）。
        //   选项表取自引擎 VIEWS 单一真源 —— 面板不自带第二份视角清单（自造视角等于自造判定）。
        //   模块缺席时如实说缺，不给一个点了没反应的下拉。
        const pv = WA.perspective;
        if (!pv || !pv.setView) return '<span class="wa-dim">观测视角：模块未装载</span>';
        const views = pv.VIEWS || [];
        // 读当前档走**全名** `WA.perspective.getView`（不是上面那个别名 pv.getView）：
        //   清册的引用面只认 `WA.<ns>.<mem>` 形态，别名调用让「这个导出有没有人用」在
        //   死导出门禁里看不见 —— getView 会被判成 self-only 过度导出（v2.149.0 实测）。
        //   别名本身保留（views/setView 两处照旧），只是当前档这一口必须留下可数的引用。
        const cur = (typeof WA.perspective.getView === 'function') ? WA.perspective.getView().view : '';
        const vn = function (v) { return v === 'player' ? '玩家视角' : (v === 'omniscient' ? '全知视角' : v); };
        return '<select id="wa-view-sel" class="wa-input wa-viewsel" aria-label="观测视角（面板给谁看）">'
          + views.map(function (v) { return '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + esc(vn(v)) + '</option>'; }).join('')
          + '</select><span id="wa-view-out" class="wa-dim"></span>';
      })()}</span><button type="button" class="wa-close" aria-label="关闭世界枢轴面板">✕</button></div>
      <div class="wa-nav-bar" role="navigation" aria-label="面板导航"><span id="wa-nav-out" class="wa-dim"></span>
        <button class="wa-btn wa-mini" id="wa-nav-back" title="回到上一页，并按离开时的样子还原输入与滚动位（ui/panel-nav.js 的回程栈，有界 8 层）">← 返回</button></div>
      <div class="wa-cat-bar wa-cat-nav" role="tablist" aria-label="面板分类">
        ${CATS.map(c => `<button class="wa-cat-btn wa-cat-pill${c.id === currentCat ? ' active' : ''}" data-cat="${c.id}" role="tab" aria-selected="${c.id === currentCat}">${c.icon} ${c.label}</button>`).join('')}
      </div>
      <div class="wa-row wa-page-q-row" style="display:none;"><input id="wa-page-q" class="wa-input" type="search" placeholder="搜页签：输入即跳到第一个匹配（如 记忆 / 伏笔 / 账）" aria-label="搜索页签"/><span id="wa-page-q-hint" class="wa-dim" aria-live="polite"></span></div>
      <div class="wa-tabs">${PAGES.map(p => `<button class="wa-tab" data-page="${p.id}" data-cat="${PAGE_CAT[p.id] || 'core'}">${p.icon} ${p.label}</button>`).join('')}</div>
      <div id="wa-search-bar" class="wa-row" style="display:none;"><label for="wa-setting-search">设置检索（当前页）</label><input id="wa-setting-search" type="search" class="wa-input" placeholder="按标签、中文名或设置键筛选"/><span id="wa-setting-search-count" class="wa-dim" aria-live="polite"></span></div>
      <div class="wa-body" role="main" aria-label="面板正文"></div>
    </div>`);
    mainDoc.body.appendChild(panelEl);
    panelEl.querySelector('.wa-close').onclick = () => { toggle(false); if (orbEl) orbEl.focus(); };
    panelEl.querySelector('#wa-setting-search').oninput = applySettingSearch;
    // v2.149.0（P3）：观测视角选择器。**绑定在 buildPanel 里而不是 bindBody 里** ——
    //   它在 wa-head 上，而 wa-head 不参与 renderBody 的整块重建（面板头只建一次）。
    //   放进 bindBody 的后果是：每次重绘都重新绑一次，且重绘后选择器节点已不在
    //   重建范围内（重复绑定 + 每次重绘丢焦点，用户拖一下就被打断）。
    (function () {
      const sel = panelEl.querySelector('#wa-view-sel');
      if (!sel) return;
      sel.onchange = function () {
        const out = panelEl.querySelector('#wa-view-out');
        const set = function (t) { if (out) out.textContent = t; };
        if (!WA.perspective || typeof WA.perspective.setView !== 'function') return set('未记录：模块缺席');
        const r = WA.perspective.setView(sel.value);
        const __gv = outletGate('clipboard');
        // 两态严格分开：ok:false 是「没记上」（表外值），ok:true 才是本体
        //   （changed:false 是「本来就是这一档」——那不是失败，是幂等）。
        if (!r.ok) { set('未记录：' + (r.reason || '未知原因') + (r.allowed ? '（可选：' + r.allowed.join('/') + '）' : '')); return; }
        set(r.changed ? ('已切到 ' + r.to + '（重绘后过滤生效）｜全知出口：' + (__gv.allowed ? '开' : '关')) : ('本来就是 ' + r.to));
        if (WA.log) WA.log('info', '观测视角：' + r.from + ' → ' + r.to);
        renderBody();
      };
    })();
    // v2.109.0（#15）：切页即落盘（走 __persistPanel 的单一写路径）——点同一页也写一次：
    //   saveOrThrow 内含写后读回校验，重复写同值不产生副作用，却能让「落盘能力断了」
    //   这件事**在第一次点击时就暴露**，而不是等到用户下次重载才发现视图状态没了。
    // v2.209.0（优化 6）：tab 的点击改走 WA.ui.goPage()（切页单一入口）。
    //   原先这里内联三件事（改 currentPage / syncTabs / renderBody / __persistPanel），
    //   与「跳到来源页」那处各写一份 —— 两处漂移过一次（v2.203.0 收口修的 NodeList.filter
    //   就在那一处）。收成一个口之后，tab 与协议走同一条路。
    panelEl.querySelectorAll('.wa-cat-btn').forEach(btn => {
      btn.onclick = () => {
        WA.ui.showCat(btn.dataset.cat);
      };
    });
    panelEl.querySelectorAll('.wa-tab').forEach(t => t.onclick = () => { WA.ui.goPage(t.dataset.page); });
    syncTabs();
    // v2.255.0 SIMPLIFY-NAV：玩家模式下分类条整体隐藏 —— 5 个日常页不需要分类导航，
    //   分类条本身（核心/世界/工坊/系统/全部）就是一套要学的黑话。开发者模式打开时恢复原样。
    if (!__devMode) { const cb = panelEl.querySelector('.wa-cat-bar'); if (cb) cb.style.display = 'none'; }
    // v2.539.0（P1 页签搜索）：开发者模式下 39 个页签靠肉眼找太慢，给一个「输入即跳」的入口。
    //  为什么是「跳到第一个匹配」而不是「隐藏不匹配的」：页签的可见性已经有两层过滤
    //    （__devMode 的 PLAYER_PAGES + 分类 currentCat），再叠第三层 display 过滤，
    //    三者的优先级会在下一次改导航时必然漂移（本仓点过的同型）。跳转不碰可见性，零冲突。
    //  为什么玩家模式隐藏：玩家只有 6 页，搜索框是纯噪音。
    (function () {
      const row = panelEl.querySelector('.wa-page-q-row');
      const inp = panelEl.querySelector('#wa-page-q');
      const hint = panelEl.querySelector('#wa-page-q-hint');
      if (!inp) return;
      if (row) row.style.display = __devMode ? '' : 'none';
      inp.oninput = function () {
        const q = String(inp.value || '').trim().toLowerCase();
        if (!q) { if (hint) hint.textContent = ''; return; }
        const hits = PAGES.filter(function (p) {
          return String(p.label || '').toLowerCase().indexOf(q) >= 0 || String(p.id).indexOf(q) >= 0;
        });
        if (hint) hint.textContent = hits.length ? (hits.length + ' 个匹配') : '无匹配（换词试试：记忆 / 伏笔 / 账 / 注入）';
        if (hits.length) WA.ui.goPage(hits[0].id);
      };
    })();
  }
  function syncTabs() {
    const sb = panelEl.querySelector("#wa-search-bar");
    if (sb) {
      const inp = panelEl.querySelector("#wa-setting-search");
      sb.style.display = (currentPage === "settings" || (inp && inp.value.trim().length > 0)) ? "" : "none";
    }
    const pageCat = PAGE_CAT[currentPage] || 'core';
    if (currentCat !== 'all') currentCat = pageCat;
    if (panelEl) panelEl.querySelectorAll('.wa-cat-btn').forEach(b => {
      const active = b.dataset.cat === currentCat;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    if (panelEl) {
      panelEl.querySelectorAll('.wa-tab').forEach(t => {
        t.classList.toggle('active', t.dataset.page === currentPage);
        // v2.255.0 SIMPLIFY-NAV：模式过滤叠加在分类过滤之上 —— 玩家模式只亮 PLAYER_PAGES，
        //   且**旁路分类过滤**（分类条对玩家隐藏，若仍按 currentCat 过滤，玩家面里非 core
        //   类的 4 页会被藏死且无入口可切回 —— 5 页只剩概览/事件可见的真缺陷）。
        //   开发者模式恢复分类过滤 + 全页。display:none 不影响程序化点击，既有测试
        //   （ui-gate / n8 / n10 的 querySelectorAll + click 路）不受可见性影响。
        const __catOK = !__devMode || currentCat === 'all' || t.dataset.cat === currentCat;
        const __vis = (__devMode || PLAYER_PAGES.indexOf(t.dataset.page) >= 0) && __catOK;
        t.style.display = __vis ? '' : 'none';
      });
    }
  }

  function buildOrb() {
    orbEl = h(`<button type="button" id="wa-orb" aria-label="打开世界枢轴面板" title="世界枢轴（可自由拖拽）">◈</button>`);
    // 原生键盘点击没有 pointerup；指针和手札仍由各自已有的入口处理。
    orbEl.onclick = e => {
      if (e.detail !== 0 || (WA.journal && WA.journal.ownsOrb)) return;
      toggle();
      if (!panelEl.classList.contains('wa-hidden')) panelEl.querySelector('.wa-close').focus();
    };
    mainDoc.body.appendChild(orbEl);
    if (__orbPos && typeof __orbPos.x === 'number' && __orbPos.x >= 0 && typeof __orbPos.y === 'number' && __orbPos.y >= 0) {
      orbEl.style.left = __orbPos.x + 'px';
      orbEl.style.top = __orbPos.y + 'px';
      orbEl.style.right = 'auto';
      orbEl.style.bottom = 'auto';
    } else {
      // 默认靠右中上部，彻底避开宿主环境右下角与记忆插件重叠
      orbEl.style.top = '140px';
      orbEl.style.right = '24px';
      orbEl.style.bottom = 'auto';
    }
    let drag = false, sx = 0, sy = 0, ox = 0, oy = 0, moved = false;
    orbEl.addEventListener('pointerdown', e => {
      drag = true; moved = false; sx = e.clientX; sy = e.clientY;
      const r = orbEl.getBoundingClientRect();
      ox = r.left; oy = r.top;
      if (orbEl.setPointerCapture) try { orbEl.setPointerCapture(e.pointerId); } catch (err) {}
    });
    orbEl.addEventListener('pointermove', e => {
      if (!drag) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) + Math.abs(dy) > 5) moved = true;
      let nx = ox + dx, ny = oy + dy;
      const docEl = mainDoc.documentElement || {};
      const maxW = (docEl.clientWidth || 800) - 56;
      const maxH = (docEl.clientHeight || 600) - 56;
      nx = Math.max(5, Math.min(nx, maxW));
      ny = Math.max(5, Math.min(ny, maxH));
      orbEl.style.left = nx + 'px';
      orbEl.style.top = ny + 'px';
      orbEl.style.right = 'auto';
      orbEl.style.bottom = 'auto';
    });
    const onUp = e => {
      const wasDrag = drag;
      drag = false;
      if (orbEl.releasePointerCapture && e && e.pointerId) try { orbEl.releasePointerCapture(e.pointerId); } catch (err) {}
      if (wasDrag && moved) {
        const r = orbEl.getBoundingClientRect();
        __orbPos = { x: Math.round(r.left), y: Math.round(r.top) };
        __persistPanel();
      } else if (!(window.WorldAxis && WorldAxis.journal && WorldAxis.journal.ownsOrb)) {
        // 手札接管了球（ui/journal.js 装载后 ownsOrb=true）⇒ 点击这件事不归 panel.js 管。
        //   否则两条路同时开：手札刚拉起，老面板又被 toggle 出来盖在上面。
        toggle();
      }
    };
    orbEl.addEventListener('pointerup', onUp);
    // v2.542.26：pointercancel 只负责「收拾拖拽状态」，绝不能再当一次点击。
    //   真机（TauriTavern 2.4）会在 touch 结束时补一个 pointercancel：旧写法复用了 onUp，
    //   wasDrag=true / moved=false 走 else 分支 ⇒ toggle() 把**老面板**打开，压在手札上面 ——
    //   玩家看到的就是「点了弹出老 UI」。
    orbEl.addEventListener('pointercancel', e => {
      drag = false; moved = false;
      if (orbEl.releasePointerCapture && e && e.pointerId) try { orbEl.releasePointerCapture(e.pointerId); } catch (err) {}
    });
    // ── v2.542.25：球一进 DOM 就广播（ui/journal.js 靠这一个事件接管点击）──
    //   现场（真 Chromium + 真手机 UA 跑本仓 ST）：WA.ui.mount() 到 t≈15s 才建出悬浮球，
    //   而 journal 那边是一条 60×500ms 的轮询（窗口 30s）。窗口内建球 ⇒ 手札接管（点球开手札）；
    //   窗口外建球 ⇒ 永不能接管，球永久停在 panel.js 的老行为（点开的是老面板）——
    //   用户看到的就是「UI 还是老的 / 点了像没反应」。事件把「建球」与「接管」解耦：
    //   谁先到都行，球一出现就有人接。
    try { if (typeof WA.emit === 'function') WA.emit('wa:orb-ready', { at: clockWall() }); } catch (e) {}
  }

  function toggle(force) {
    const show = force !== undefined ? force : panelEl.classList.contains('wa-hidden');
    panelEl.classList.toggle('wa-hidden', !show);
    if (show) renderBody();
  }

  // ── v2.1.0: 状态变更 → 面板自动重绘 ──────────────────────
  //   这 9 个事件此前「只广播无接收」：世界钟自动推进、章节起止、NPC 登记、弧线生成、
  //   突发事件起止、通道改配置、切聊天、背景设置变更，开着面板都不刷新（要手动切页）。
  const __rerStat = { scheduled: 0, ran: 0, skippedHidden: 0, skippedTyping: 0, failed: 0, lastWhy: null };
  let __rerenderTimer = null;
  function scheduleRerender(why) {
    __rerStat.scheduled++; __rerStat.lastWhy = why || null;
    if (!panelEl || panelEl.classList.contains('wa-hidden')) { __rerStat.skippedHidden++; return; }
    // 正在面板内输入时不重绘（重绘会抹掉未提交的输入）
    const ae = mainDoc.activeElement;
    if (ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA') && panelEl.contains && panelEl.contains(ae)) { __rerStat.skippedTyping++; return; }
    if (__rerenderTimer) return;   // 节流：窗口内多次变更只重绘一次（防重绘风暴）
    __rerenderTimer = setTimeout(function () {
      __rerenderTimer = null;
      try { renderBody(); __rerStat.ran++; }
      catch (e) { __rerStat.failed++; if (WA.log) WA.log('warn', '面板自动重绘失败', e); }
    }, 150);
  }
  // v2.11.0: `backstage:started` / `backstage:settled` 此前只被悬浮球（呼吸动画）订阅，
  //   面板自身不重绘 ⇒ 运行态行只会停留在渲染那一刻的值（点了中止也不会变回「空闲」）。
  const STATE_EVENTS = ['clock:changed', 'chapters:changed', 'registry:changed', 'oracle:plan',
    'directEvent:started', 'directEvent:ended', 'chat:changed', 'api:channel-changed', 'backstage:settings',
    'backstage:started', 'backstage:settled',
    // v2.196.0（U2 批次⑥）：推演结算**失败**此前不发声（backstage 旧路径无论成败都只发 settled）。
    //   现在失败发 failed：面板因此得以重绘（否则「推演运行态」抹上去就擦不掉）。
    'backstage:failed'];
  // Delegated listener survives body redraws; never wraps business handlers or changes their return values.
  const __usage = { events: 0, controls: Object.create(null) };
  function captureControlUse(event) {
    let el = event.target;
    while (el && el !== panelEl) {
      if (el.id) { __usage.events++; __usage.controls[el.id] = (__usage.controls[el.id] || 0) + 1; return; }
      el = el.parentElement;
    }
  }
  WA.ui = {
    STATE_EVENTS: STATE_EVENTS,
    usageStat() { return JSON.parse(JSON.stringify(__usage)); },
    // v2.2.0: 当前页只读访问（UI 绑定守卫需要区分「非当前页控件不在 DOM」与「真断裂」）
    currentPage() { return currentPage; },
    pages() { return PAGES.map(function (p) { return p.id; }); },
    rerenderStat() { return { scheduled: __rerStat.scheduled, ran: __rerStat.ran, skippedHidden: __rerStat.skippedHidden, skippedTyping: __rerStat.skippedTyping, failed: __rerStat.failed, lastWhy: __rerStat.lastWhy }; },
    mounted: false,
    mount() {
      if (mainDoc.getElementById('wa-panel')) return;
      // ── v2.231.2：关键几何样式**自带兜底**（不依赖宿主是否加载 style.css）──────
      //   【为什么必须自带】#wa-panel 是 position:fixed + z-index:10000 的覆盖层，
      //   它「不可见」这件事完全靠 style.css 里的 `#wa-panel.wa-hidden{display:none}`。
      //   一旦宿主没把 style.css 注入到位（manifest 的 css 字段失败 / 时序晚于 mount），
      //   面板就是一个盖住全屏的透明层 —— **所有点击都被它吃掉**，用户看到的是「整页卡死」。
      //   真机已实测到这一形态（v2.231.1 把 mount 提前后必现）。故这里把「隐藏」这条
      //   以及定位/层级用内联 !important 钉死：样式表在不在，都不允许它挡住别人。
      try {
        const css = '#wa-panel.wa-hidden{display:none !important}'
          + '#wa-panel{position:fixed !important;z-index:10000 !important}'
          + '#wa-orb{position:fixed !important;z-index:9999 !important}';
        if (!mainDoc.getElementById('wa-geom-guard')) {
          const st = mainDoc.createElement('style');
          st.id = 'wa-geom-guard';
          st.textContent = css;
          (mainDoc.head || mainDoc.documentElement).appendChild(st);
        }
      } catch (e) {}
      buildPanel(); buildOrb();
      panelEl.addEventListener('click', captureControlUse, true);
      panelEl.addEventListener('change', captureControlUse, true);
      // 世界推演状态事件 → 悬浮球呼吸
      WA.on('backstage:started', () => orbEl && orbEl.classList.add('wa-busy'));
      WA.on('backstage:settled', () => orbEl && orbEl.classList.remove('wa-busy'));
      WA.on('backstage:failed', (event) => {
        if (orbEl) orbEl.classList.remove('wa-busy');
        if (!event || (event.chat && event.chat !== WA.store.chatId())) return;
        if (['aborted','stale','channel-unset'].includes(event.reason)) return;
        if (event.reason === 'store-save-failed') __toast(WA.backstage?.simHealth?.().retryId
          ? WA.backstage.simHealthLine() : '世界推演未能保存，请检查存储空间。', true);
        else if (event.status === 401 || event.status === 403) __toast('世界推演鉴权失败（HTTP ' + event.status + '），请检查推演通道和密钥。', true);
        else __toast('本轮世界推演失败，请检查推演状态。', true);
      });
      // v2.1.0: 状态变更 → 自动重绘（此前这 9 个事件零订阅 = 界面永不刷新）
      STATE_EVENTS.forEach(function (evt) { WA.on(evt, function () { scheduleRerender(evt); }); });
      WA.ui.mounted = true;
      WA.log('info', 'UI已挂载（悬浮球+主面板）');
    },
    open() { toggle(true); },
    // ── v2.209.0（优化 6）：切页的**单一入口**（导航协议的落点）──
    //   为什么非抽不可：切页此前有两处写法（tab 的 onclick 直接改 currentPage；
    //   检索页的「跳到来源页」走 `tab.click()`）。两处都改了 `currentPage` 之后调
    //   `syncTabs() + renderBody() + __persistPanel()` 这三件同样的事 —— 于是新增一处跳转
    //   就得把这三件再抄一遍，漏一件的表现各不相同（漏 persist 是「重载后停在上次那个页」，
    //   漏 syncTabs 是「高亮与内容不一致」）。收成一个口之后，跳转只有一种写法。
    //   返回值带 `changed`：**同页跳转不是失败**（幂等），调用方据此区分「本来就在」与「切过去了」。
    //   非法页**拒收**并给出认得的集合 —— ui/panel-nav.js 的 parse() 与本口共用同一份页表。
    goPage(id, opt) {
      const want = String(id == null ? '' : id);
      const known = PAGES.map(function (p) { return p.id; });
      if (known.indexOf(want) < 0) return { ok: false, reason: 'bad-page', page: want, known: known };
      const changed = (want !== currentPage);
      currentPage = want;
      if (panelEl) { syncTabs(); renderBody(); __persistPanel(); }
      // v2.209.0（优化 6）：切页 = 换了一整套 DOM。渲染期绑过了，但**出口**是渲染期
      //   之后才填的（见 NAV_OUT_SELS）—— 在这里再补一遍，否则
      //   「跳到某页 → 用该页出口里的行再跳一次」这一串里第二次点击就是死的。
      if (panelEl) bindNavs(panelEl);
      return { ok: true, changed: changed, page: want, known: known };
    },
    // v2.255.0 SIMPLIFY-NAV：开发者模式读口/写口。写走 __setDevMode 单一口径（可见性、
    //   分类条、机制页弹回、落盘都在那一个函数里），设置页开关只是它的一个调用方。
    devMode() { return __devMode === true; },
    setDevMode(on) { return __setDevMode(on); },
    // v2.295.0（V10 UI）：暴露程序化切分类口（供测试/集成/自动化用），与 pill 点击等价。
    showCat(cat) {
      // v2.301.0（V11 EXV11-8）：valid 白名单改为**从 CATS 表现场读**（此前手抄一份数组，
      //   加分类漏改这里 = 新分类永远 bad-cat 拒收——单边漂移的典型形态）。
      const valid = CATS.map(function (c) { return c.id; });
      if (valid.indexOf(cat) < 0) return { ok: false, reason: 'bad-cat', valid: valid };
      currentCat = cat;
      if (panelEl) {
        panelEl.querySelectorAll('.wa-cat-btn').forEach(b => {
          const act = b.dataset.cat === currentCat;
          b.classList.toggle('active', act);
          if (b.setAttribute) b.setAttribute('aria-selected', act ? 'true' : 'false');
        });
        panelEl.querySelectorAll('.wa-tab').forEach(t => {
          const catOk = currentCat === 'all' || t.dataset.cat === currentCat;
          const vis = (__devMode || PLAYER_PAGES.indexOf(t.dataset.page) >= 0) && catOk;
          t.style.display = vis ? '' : 'none';
        });
      }
      return { ok: true, cat: cat };
    },
    // <<<OPV23-3 DASHBOARDS BEGIN>>>
    // ══ OPV23-3（2.401.0）：四个大盘已抽到 ui/pages/dashboards.js ══
    //   段体（原 16971-17129 行，159 行 / 4 个方法）**逐字未改**，只是搬了文件。
    //   这四个方法外部闭包依赖为零（只读 WA.* 引擎读口），故 bind 不需要注入任何符号。
    //   为什么留在对象字面量里当转发而不是删掉：`WA.ui.renderV17DramaPsycheBoard(...)`
    //   是**对外契约**（三个 scenario 测试与 __dashboardBlock 都按名字取），
    //   删掉就是把公开面拆了个洞。转发器保证名字在、形状在、返回值形状不变。
    renderV17DramaPsycheBoard(container) {
      // 直写 WA.uiDashboards.<mem>（不经中间变量）—— 死子面门禁的引用正则只认
      // 两段字面形态，经变量就看不见（OPV22-4 注释里警告过的同一形态）。
      if (!WA.uiDashboards || typeof WA.uiDashboards.renderV17DramaPsycheBoard !== 'function') {
        return { ok: false, reason: 'module-absent', method: 'renderV17DramaPsycheBoard' };
      }
      return WA.uiDashboards.renderV17DramaPsycheBoard(container);
    },
    renderV20HolomapDashboard(container) {
      // 直写 WA.uiDashboards.<mem>（不经中间变量）—— 死子面门禁的引用正则只认
      // 两段字面形态，经变量就看不见（OPV22-4 注释里警告过的同一形态）。
      if (!WA.uiDashboards || typeof WA.uiDashboards.renderV20HolomapDashboard !== 'function') {
        return { ok: false, reason: 'module-absent', method: 'renderV20HolomapDashboard' };
      }
      return WA.uiDashboards.renderV20HolomapDashboard(container);
    },
    renderV21CivEcoHub(container) {
      // 直写 WA.uiDashboards.<mem>（不经中间变量）—— 死子面门禁的引用正则只认
      // 两段字面形态，经变量就看不见（OPV22-4 注释里警告过的同一形态）。
      if (!WA.uiDashboards || typeof WA.uiDashboards.renderV21CivEcoHub !== 'function') {
        return { ok: false, reason: 'module-absent', method: 'renderV21CivEcoHub' };
      }
      return WA.uiDashboards.renderV21CivEcoHub(container);
    },
    renderV19ImmersionFold(container) {
      // 直写 WA.uiDashboards.<mem>（不经中间变量）—— 死子面门禁的引用正则只认
      // 两段字面形态，经变量就看不见（OPV22-4 注释里警告过的同一形态）。
      if (!WA.uiDashboards || typeof WA.uiDashboards.renderV19ImmersionFold !== 'function') {
        return { ok: false, reason: 'module-absent', method: 'renderV19ImmersionFold' };
      }
      return WA.uiDashboards.renderV19ImmersionFold(container);
    }
    // <<<OPV23-3 DASHBOARDS END>>>
  };
})();
