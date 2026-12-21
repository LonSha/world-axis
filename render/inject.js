/**
 * WorldAxis render/inject.js (v0.2) — 分源可见性注入
 * 接入 记忆块/舆情块/章节块 + 脉搏显示
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  // v2.15.0: 时间源单一出口。决策时间（进存档/参与判定）走 clockNow；测量时间（耗时/内存台账）走 clockWall。
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };
  const mainWin = WA.mainWin || window;
  const LS_KEY = 'worldaxis_inject_visibility_v1';

  // ── v2.655.0（V41 边界开关）：正文 → 插件 是只读；插件 → 正文 只有一个口 ──────
  // 本仓缝合的 18 个上游里，最后一步「把推演结果塞进提示」全是无条件做的（world-backstage
  // 的「三列注入」、SoulLink 的「观测切片」、DlSNlGHT/World 的「推演前后差分」都如此）。
  // 构画（ST-SevenDaysCal）是唯一把它做成玩家可选的一家：每个注入源各自一个 `xxxInject`
  // 开关，默认 `!== true` ⇒ 不投；关掉时**不是不调用，而是 `setExtensionPrompt(key,'')`
  // 显式清槽**，并留 `echo` 读数记这一轮投了什么。本处照它的三条口径落地，差别只有一处：
  //   构画的开关是**按源**逐个数（十来个），本仓的源有 180 个，逐源开关等于不给开关；
  //   故改成**一档三态**，按「投什么」分档，源表仍由原可见性开关（LS_KEY）逐源治理。
  //
  // 三档语义（`wa.boundary.mode`）：
  //   off            只读账房：一条都不投，账照记、面板照显示，槽位显式清空
  //   facts          事实供给（**默认**）：只投「已经发生过的事」
  //   facts+hints    事实与暗线：额外投「尚未发生 / 待兑现」的几类方向感块
  //
  // 三条与档位无关的红线（写在这里而不是只写在 note 里，是因为它是**实现约束**）：
  //   R1 只投事实不投写法 —— 叙事指令只能由引擎自己的 buildBlock 产出，且必须过
  //      engineCall 的 try/catch；本闸门不做文本改写，也不生成任何句子。
  //   R2 truth / veiled 永不进 payload —— 它们在世界书候选层就**没有 span**，因此
  //      天然进不了 items（items 的每一项都源自正文派生账）；本闸门只做二次拦截。
  //   R3 无 span 的不进 —— 由上游账本保证；本闸门只认 it.source 标签，不猜内容。
  const BD_KEY = 'worldaxis_boundary_mode_v1';
  const BD_MODES = ['off', 'facts', 'facts+hints'];
  const BD_DEFAULT = 'facts';
  // 「尚未发生 / 待兑现」的块。这不是按语义猜的：这六个标签逐一在上面的 items 生产点里
  //   真实存在（长线伏笔 = 逾期欠账提醒、因果结算 = 尚未发生的链条、暗线阶梯 / 该来的事 /
  //   说好的事 / 悬念簿 = 方向感）。新增一类必须先确认它在注入链里真有消费点，再登记，
  //   否则就是「登记了却永不生效」的静默缺口（v2.56.0 立的规矩）。
  const BD_HINT_LABELS = ['长线伏笔', '因果结算', '暗线阶梯', '该来的事', '说好的事', '悬念簿'];
  const __bdEcho = { mode: null, supplied: [], suppressed: [], cleared: 0, at: 0 };
  // v2.656.0（V42）：知情遮罩的本轮读数。只存读数（句数/源数/视角/理由），**不存被换掉的原文**
  //   —— 存了就等于把「本该看不见的那句话」写进内存账本，那正是遮罩要防的东西。
  const __emEcho = { enabled: false, reason: 'init', viewer: '', changed: 0, masked: 0, faults: 0, at: 0 };

  function deliveryGuard() {
    const chat = WA.store?.chatId?.(), epoch = WA.store?.epoch?.();
    return () => chat === WA.store?.chatId?.() && epoch === WA.store?.epoch?.();
  }
  function bdStorage() {
    try { return (typeof localStorage !== 'undefined' && localStorage) ? localStorage : null; }
    catch (e) { return null; }
  }
  function bdModeRead() {
    const s = bdStorage();
    if (!s || typeof s.getItem !== 'function') return BD_DEFAULT;
    let v = null;
    try { v = s.getItem(BD_KEY); } catch (e) { v = null; }
    // 未配置 / 脏值 / 旧版本值 一律按默认档 —— 不拿 'off' 当兜底：默认关会让玩家以为插件坏了。
    return BD_MODES.indexOf(v) >= 0 ? v : BD_DEFAULT;
  }
  function bdModeWrite(m) {
    if (BD_MODES.indexOf(m) < 0) return { ok: false, reason: 'bad-mode', got: String(m) };
    const s = bdStorage();
    if (!s || typeof s.setItem !== 'function') return { ok: false, reason: 'no-storage' };
    try { s.setItem(BD_KEY, m); } catch (e) { return { ok: false, reason: 'write-failed' }; }
    if (WA.log) WA.log('info', '边界开关 → ' + m);
    return { ok: true, mode: m };
  }
  /**
   * 闸门本体：把 items 过滤成「本轮真投的那一份」，并把两半都记进 echo。
   * 纯函数（除读 localStorage 与写 echo 外无副作用），故可被 tests 单独喂样本测。
   */
  function bdFilter(items, mode) {
    const out = [], supplied = [], suppressed = [];
    (Array.isArray(items) ? items : []).forEach(function (it) {
      const label = (it && it.source) || '未命名';
      if (mode === 'off') { suppressed.push({ source: label, why: 'mode-off' }); return; }
      // no-supply 是**账本自己标的**标记（it.noSupply === true），不是玩家逐条编辑的名单：
      //   本仓有 180 个源，让玩家手写标签名去禁投等于不给这个功能（构画只有十来个源才这么干）。
      if (it && it.noSupply === true) { suppressed.push({ source: label, why: 'no-supply' }); return; }
      if (mode === 'facts' && BD_HINT_LABELS.indexOf(label) >= 0) { suppressed.push({ source: label, why: 'hint-in-facts' }); return; }
      supplied.push(label); out.push(it);
    });
    return { items: out, supplied: supplied, suppressed: suppressed };
  }
  /**
   * off 档的收尾：把**上一轮真落地过的槽位**显式清空。
   * 这一条抄自构画（它的每个 controller 关档时都 `setExtensionPrompt(key,'')`），
   *   也是对「不调用 ≠ 已清除」的实测承认——只走 early-return 会把上一轮的注入留在宿主里，
   *   于是玩家明明关了开关，正文还在被上一轮的账影响（本仓最贵的一类假绿）。
   */
  function bdClearLanded(c) {
    const current = deliveryGuard();
    const keys = ['WorldAxis'];
    try {
      const li = (WA.store && typeof WA.store.get === 'function') ? (WA.store.get().lastInjection || null) : null;
      if (li && li.slots) {
        const land = (Array.isArray(li.slots.landed) && li.slots.landed.length) ? li.slots.landed
          : (Array.isArray(li.slots.keys) ? li.slots.keys : []);
        land.forEach(function (k) { if (keys.indexOf(k) < 0) keys.push(k); });
      }
    } catch (e) { /* 无快照时只清主槽位（空操作是安全的） */ }
    let n = 0;
    for (const k of keys) {
      if (!current()) break;
      try { c.setExtensionPrompt(k, '', 1, 0, false); n++; } catch (e) {}
    }
    return n;
  }

  // v2.51.0（第三十六面）: 追加 'style'（叙事工艺约束）。它在 applyInjections 里有真实
  //   分支——SOURCES 的每项都必须在 def 里有默认值、且**真被读**，否则就是「声明了源
  //   却没人消费」（v2.38.0 的 echoes 正是踩过这个坑：开关点了零效果）。
  // v2.56.0: 追加 'life' / 'intel' / 'org' / 'longline'（v2.52.0~v2.55.0 新增的四条注入分支）。
  //   **这是一次真缺陷的修复**：那四条分支加进 applyInjections 时漏登记 SOURCES —— 于是它们
  //   ① 没有可见性开关（用户关不掉单个源）、② 不进 def ⇒ 逃出「声明完整性 / 子键自愈 /
  //   undeclared 记账」三重校验、③ 反向的守卫（SOURCES 有而 def 无）也照不到（两边都没有）。
  //   这恰是 SOURCES 存在的理由：源表与注入分支必须**同时**增长，任何单边增长都是静默缺口。
  //   本版同时加了一条成类锁（tests/inject-sources-v2560.js）：用正则从 applyInjections 里抽出
  //   所有 `WA.<ns>.buildBlock()` 调用点，断言其命名空间**逐一**在 SOURCES 里 —— 此后
  //   「加了注入分支忘了登记源表」在回归当场红灯。该锁同时覆盖**反向**：SOURCES 里声明了
  //   却在注入链中无任何消费点的源（v2.4.0 的 undeclared 只查 def 面，查不到这一面）。
  //   默认值取 **true**（与 style 的 false 不同）：这四面的总开关各自默认为关闭，注入本来就
  //   不会发生 —— 故这里默认 true 不会给老用户凭空多出任何约束，却避免了「开了模块却发现
  //   也要再开开关」的双闸困惑。style 之所以要 false，是因为它自己的总开关 `block` 默认为 on。
  // v2.542.2：'sceneIntent' —— 叙事脊柱 L1「本幕」。它**必须**与注入分支、def 默认值、显示名同批增长
  //   （v2.56.0 立的规矩：只加分支不加源表 = 开关点了零效果；只加源表不加分支 = 声明了没人消费）。
  //   tests/inject-sources-v2560.js 的 A/B/C/D 四面同时锁。
  const SOURCES = [
    // v2.666.0（R367）：缝合批六件的消费点（源表 / def / SRC_NAME / VIS_NAMES / 分支**五处同批**）。
    //   prefixReplayCache 不在此列：它是**性能面**（scan 缓存），没有 buildBlock，不该占注入位。
    'vacancySignal', 'protocolRepair', 'quoteEvidence', 'themeCycleDedupe', 'resistanceLease',
    'sceneIntent', 'clock', 'background', 'people', 'currents', 'echoes', 'memory', 'opinion', 'pulse', 'ledger', 'digest', 'style',
    'life', 'intel', 'org', 'longline',
    // v2.62.0: 'causal'（因果结算）。它**必须**与注入分支同时增长（v2.56.0 立的规矩）：
    //   只加分支不加源表 = 开关点了零效果（v2.38.0 的 echoes 原样复刻），
    //   只加源表不加分支 = 声明了却没人消费。tests/inject-sources-v2560.js 两面都锁。
    // v2.63.0: 'world' / 'shadow' / 'threads'（世界织体 / 社交漩涡 / 悬案）。
    //   与 SOURCES 同批登记（只加分支不加源表 = 开关点了零效果）。
    'causal', 'world', 'shadow', 'threads',
    'offstageQueue',
    'actStep',
    'tracePost',
    'misbelief',
    'threadSprout',
    'dormantLadder',
    'consequenceSchedule',
    'appointment',
    'socialEncounter',
    'timeLedger',
    'hearsayLedger',
    'farAccount',
    'interlude',
    'letterPost',
    'worldBrief',
    // v2.65.0: 'weather' / 'difficulty'。与注入分支同批登记，否则开关点了零效果。
    // v2.66.0: 'affect' / 'bonds' / 'masks'。与注入分支同批登记，否则开关点了零效果。
    'weather', 'difficulty', 'affect', 'bonds', 'masks', 'temporalLock', 'temperament', 'fondness', 'affectionNexus', 'intimateArbiter', 'parallelEvents',
    // v2.68.0: 'eraCycle' / 'survival' / 'warrant' / 'beastBond'。与注入分支同批登记（键名 = 命名空间名）。
    'eraCycle', 'survival', 'warrant', 'beastBond',
    // v2.69.0: 'appearance' / 'ladder'。与注入分支同批登记（键名 = 命名空间名）。
    'appearance', 'ladder',
    // v2.588.0（R6）：外貌要素库（描写词库）进注入面。**这是第四类源：词库源** ——
    //   它不答「世界怎么了」，只给「某一处可以怎么形容」的候选词。
    //   默认 **false**（见 __REG.def）：开启只多一段候选词，切不影响任何契约判定；
    //   关着时注入逐字与旧版相同（这是它能现在上线的唯一理由）。
    'appearanceLexicon',
    // v2.591.0（R266 / NAR-1）：引导弧的注入块（多拍长线引导：只说窗口内该在场的拍）。
    //   默认 true，理由与「模块总开关默认为关」那一批相同：引擎 enabled 默认 **false**，
    //   关着时 buildBlock 返回空串 —— 老用户的注入正文逐字不变。
    'arcGuideBridge',
    // v2.583.0(R254): 'attireState'。与注入分支同批登记，否则开关点了零效果。
    'attireState',
    // v2.70.0: 'sceneSlice', 'gauge', 'rivalry'
    'sceneSlice', 'gauge', 'rivalry',
    // v2.71.0: 'enigma', 'tempo', 'quota', 'spotlight'
    'enigma', 'tempo', 'quota', 'spotlight',
    // v2.72.0: 'karma', 'hazard', 'marginal', 'tolerance'
    'karma', 'hazard', 'marginal', 'tolerance',
    // v2.81.0: 'events'（事件调度）。与注入分支同批登记（键名 = 命名空间名）。
    // v2.82.0: 'checkpoints'（快照与分支）。同批登记——只加分支不加源表 = 开关点了零效果。
    // v2.96.0: 'rumor'（传播与辟谣）。只加分支不加源表 = 开关点了零效果（v2.38.0 的 echoes 原样复刻）。
    // v2.99.0: 'canon'（原著幕目）。只加分支不加源表 = 开关点了零效果（v2.38.0 的 echoes 原样复刻）。
    // v2.117.0（计划二 B1）：人物行动。与注入分支同批登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果。
    'events', 'checkpoints', 'rumor', 'canon', 'act',
    // v2.417.0（V25 柏宝书缝入批）：四个产出文案的新注入源。与注入分支/VIS_NAME/vis 默认值
    //   **逐字同批**登记（只加分支不加源表 = 开关点了零效果；只加源表不加分支 = 声明了没人消费）。
    //   sourceHints 不进本表：它扫描的是「送进摘要/材料的段落」，注入链上没有待扫材料
    //   （不给材料就恒以 missing-sources 拒答，进注入链就是死分支）——
    //   它的消费方是 action-desk 路由（由 summarizer/backstage 管线按需调用）。
    //   OPV25 六个执行链引擎（幂等闸/让路/推演/批量读/节流/来源身份）同为机器面，不产注入文案。
    'playerKnowledge', 'affectionDual', 'lifeProfile', 'suspenseLedger',
    // v2.294.0（V8 OPV8-1）：正文注面汇流器。与注入分支同批登记 ——
    //   只加分支不加源表 = 开关点了零效果（v2.38.0 的 echoes 原样复刻）。
    'injectCollector',
    // v2.119.0（拓展计划 ①②）：人物多步计划 / 关系修复。与注入分支同批登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果（v2.38.0 的 echoes 原样复刻）。
    'plan', 'mend',
    // v2.119.0（拓展计划 ③）：供需循环。只报「有据可查的价与被推着动的原因」，不编行情叙事。
    'economy', 'inst',
    // v2.253.0（拓展 ST-1）：摊位。与 economy 同段 —— 它是同一条供需链的**离线那一半**
    //   （economy 管当场成交，摊位管人走开之后）。只报有据可查的摊与被锁的量。
    'stall',
    // v2.119.0（拓展计划 ⑤）：调查卷宗。只报「支持/反驳各多少」与「能不能定案」，不替任何人定案。
    'probe', 'region', 'stage', 'session',
    // v2.127.0（X2）：世界编年史。与注入分支同批登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果（v2.38.0 的 echoes 原样复刻）。
    //   分工：`currents` 答「此刻世界在酝酿什么」（每轮会变），本表答「这世界此前发生过什么」（只增不减）。
    //   未结算的暗流整类不进本表——它们已经由 `currents` 源逐轮进正文，再收一次就是同一件事两个实现。
    // v2.129.0（缝 A1/A4/A5/A6/A8）：五条叙事纪律源。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果
    //   （v2.38.0 的 echoes 原样复刻）。键名 = 命名空间名（rhythmLoop / beatMask 是驼峰）。
    'userlock', 'rhythmLoop', 'motif', 'beatMask', 'powerAnchor',
    // v2.130.0（拓展计划 A4 / C2）：两条新注入源。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果
    //   （v2.38.0 的 echoes 原样复刻）。键名 = 命名空间名。
    'reasoning', 'storyTone',
    // v2.135.0（E6）：伏笔台账。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果
    //   （v2.38.0 的 echoes 原样复刻）。键名 = 命名空间名。
    //   插在 chrono 行**之前**：chrono 行的邻近字面量是 v2.127.0 那条锁的锚点区，
    //   动它会同时触发 anchor-scan 与负控制审计的 not-unique（ui/panel.js 同款惯例）。
    'foreshadow',
    // v2.140.0（F1）：防全知闸门。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果。
    //   插在 chrono 行**之前**（与 foreshadow 同款理由：chrono 行邻近字面量是锚点区，动它会触发 not-unique）。
    // v2.231.0（拓展 EXP-4）：探索与地理发现。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果。
    //   本模块的 buildBlock **只在设了 viewer 时才产内容**（无观察者 ⇒ 零 token），
    //   故本源的开关默认值取 true 也不会给老用户凭空多出约束。
    'survey',
    // v2.231.0（拓展 EXP-5）：对抗场景。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果。
    //   本模块的 buildBlock **只在设了 viewer 且他真参与过时才产内容**，
    //   故本源的开关默认值取 true 也不会给老用户凭空多出约束。
    'contest',
    'ruling',
    // v2.231.0（拓展 EXP-7）：公共活动。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果。
    //   本模块的 buildBlock **只在设了 viewer 且他真报过名时才产内容**，
    //   故本源的开关默认值取 true 也不会给老用户凭空多出约束。
    'activity',
    'noesis',
    // v2.141.0（F2）：生理与照护真实层。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果。
    //   同样插在 chrono 行**之前**（chrono 行邻近字面量是 v2.127.0 那条锁的锚点区）。
    'lifeline',
    // v2.142.0（F3）：视角锁。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果
    //   （v2.38.0 的 echoes 原样复刻）。同样插在 chrono 行**之前**（chrono 行邻近字面量
    //   是 v2.127.0 那条锁的锚点区，动它会同时触发 anchor-scan 与负控制审计的 not-unique）。
    'perspective',
    // v2.149.0（X1）：世界沉积层。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果
    //   （v2.38.0 的 echoes 原样复刻）。同样插在 chrono 行**之前**（chrono 行邻近字面量
    //   是 v2.127.0 那条锁的锚点区，动它会同时触发 anchor-scan 与负控制审计的 not-unique）。
    //   分工：`chrono` 答「这世界此前发生过什么」（时间序流水），本表答「**这处地方**留下了什么」
    //   （地点视角的投影，带衰减）。合成一个源会让「什么事发生过」与「在哪里留下了痕」互相冒充。
    // v2.151.0（RX2+RX3）：跨会话记忆锚 + 远方世界脉搏。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果
    //   （v2.38.0 的 echoes 原样复刻）。键名 = 命名空间名（offlineTick 是驼峰）。
    //   同样插在 chrono 行**之前**（chrono 行邻近字面量是 v2.127.0 那条锁的锚点区，
    //   动它会同时触发 anchor-scan 与负控制审计的 not-unique）。
    //   分工：`sediment` 答「**这处地方**留下了什么」（地点视角投影）；
    //   本两条答的是时间维的两面 —— offlineTick 答「你不在这段时间世界推进了什么、哪些没许动」，
    //   farfield 答「你不在的地方此刻在发生什么」。三者不可合并：把「你不在时」并进地点沉积，
    //   「这段时间」与「这处地方」会互相冒充。
    'offlineTick', 'farfield',
    // v2.154.0（RX4）：世界联网面。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果
    //   （v2.38.0 的 echoes 原样复刻）。键名 = 命名空间名（worldBridge 是驼峰）。
    //   同样插在 chrono 行**之前**（chrono 行邻近字面量是 v2.127.0 那条锁的锚点区，
    //   动它会同时触发 anchor-scan 与负控制审计的 not-unique）。
    //   分工：`sediment` 答「这处地方留下了什么」；`farfield` 答「你不在的地方此刻在发生什么」；
    //   本源答「**别的世界**传过来什么」（标了来源、且明确禁止当成本地事实）——
    //   把「远方听说的事」与「别世界的事」并成一个源，读者就分不出哪件是这里真发生过的。
    'worldBridge',
    'sediment',
    // v2.165.0（TX1）：势力外交事实面。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果
    //   （v2.38.0 的 echoes 原样复刻）。键名 = 命名空间名。
    //   同样插在 chrono 行**之前**（chrono 行邻近字面量是 v2.127.0 那条锁的锚点区）。
    //   分工：势力关系网（faction-graph）答「按态度推导这两家该算什么关系」（derived:true），
    //   本源答「**谈成了的**事实：谁跟谁签了什么约、到几号到期」。推导不自动迁成事实，
    //   合并两源会让「算出来的」冒充「谈成的」。
    'diplomacy',
    'agency',
    'freight',
    'storyChoice',
    'commission',
    'investigation',
    'aftermath',
    'operations',
    // v2.189.0（缝 A1/B1+B2）：拍回报三档与生成闸门。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果
    //   （v2.38.0 的 echoes 原样复刻）。键名 = 命名空间名（genGate 是驼峰）。
    //   分工：`beatReport` 答「这一拍**按住没有、缺哪一步因**」（把审查结论送回正文），
    //   本表另一项 `genGate` 答「这一刻**允不允许生成**、还有哪些东西已经用过了」。
    //   两者都不列未到达的内容 —— 与 beatMask「绝不列未到达节拍的内容」同一条防剧透纪律。
    'beatReport', 'genGate',
    'beatLedger', 'family', 'research', 'opportunity', 'storylineAdvance', 'worldChanges',
    // v2.228.0(拓展 N10):历史留存与检索。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费;只加分支不加源表 = 开关点了零效果
    //   (v2.38.0 的 echoes 原样复刻)。键名 = 命名空间名。插在 chrono 行**之前**
    //   (chrono 行邻近字面量是 v2.127.0 那条锁的锚点区)。
    // v2.230.0（拓展 N12）：六条新注入源。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果
    //   （v2.38.0 的 echoes 原样复刻）。同样插在 chrono 行**之前**。
     'elsewhere', 'livingWorld', 'geoTracker', 'spatialTopology', 'transitScheduler', 'environmentalOcclusion', 'spatialTrace', 'personalInventory', 'metabolismClock', 'healthPreflight', 'antiOmniscience', 'personaAnchor', 'vitals', 'coordinate', 'dream', 'backstageTone', 'storyWindow',
    // v2.250.0（拓展）：四条新注入源。与注入分支**同批**登记 ——
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果
    //   （v2.38.0 的 echoes 原样复刻）。同样插在 chrono 行**之前**。
    //   四条**都有** buildBlock，故都进源表（判定面/工具面不设源，B 判据会抓幽灵开关）：
    //   genTiming / oneShotMod / moodGlide 各自摊一份物理量，outputGuard 立代玩家说话的规矩。
    'genTiming', 'oneShotMod', 'moodGlide', 'outputGuard',
    //   （注：compare / beat / portal 为纯函数面（零 store 写、无 buildBlock），
    //    modelink 为幕后工具面（无 buildBlock）—— 四者**不设注入源**：
    //    源表只收「会往正文里放块」的面，开关面不在此列（B 判据会抓幽灵开关）。）
    // v2.230.0（拓展 N12 续批）：三条新注入源（**有 buildBlock 的那三枚**）。
    //   同批口径：只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果。
    //   其余 13 枚本批引擎**一律不设注入源**，理由与 compare/beat/portal 同规：
    //     · deep-clean / scope-tag / reasoning-strip / length-policy / auto-hide /
    //       prefilter-gate / community-note / world-clock / outline-inject /
    //       redact-layer / relation-graph / solo-voice / observe-slice
    //       —— 它们是**判定面 / 工具面 / 台账面**：无 buildBlock，产的是读数与计划，
    //       不是给正文看的块。源表只收「会往正文里放块」的面，**不设幽灵开关**。
    'floorSnapshot', 'memoryTiers', 'lingqi',
    //   v2.228.0（拓展 N10）的 'retrieval' 曾被本批改写挤到 lingqi 之后。位置不算错
    //   （源表只判在场），但**它的默认值没跟着登记进 _def**（见下第二处）——
    //   「源表有、默认值无」与「默认值有、源表无」是两个方向，本仓两面都锁。
    'retrieval',
    // v2.292.0（V7 EXV7-8）：世界自传。与上面各源同批口径 —— 只加源表不加分支 =
    //   声明了没人消费；只加分支不加源表 = 开关点了零效果（v2.38.0 的 echoes 原样复刻）。
    'worldAutobiography',
    // v2.326.0（缝合 卢克之光）：叙述层镜片。与源表/def/VIS_NAMES/分支同批登记，
    //   只加分支不加源表 = 开关点了零效果；只加源表不加分支 = 声明了没人消费。
    'narrativeLens',
    'chrono',
    // v2.360.0 (V20 OPV20-1): V19 活世界 9 大深层物理/病理/谍报机制全域接入
    'covertEspionage', 'epidemicContagion', 'surgicalTriage', 'maritimeNavigation', 'blackmarketUsury', 'stealthInfiltration', 'alchemyToxicology', 'covenantSanction', 'humanRealism',
    // v2.411.0 (R251 缝合批)：人体结构契约。与源表/def/VIS_NAMES/分支同批登记，
    //   只加分支不加源表 = 开关点了零效果；只加源表不加分支 = 声明了没人消费。
    'bodyAnatomy',
    // v2.380.0 (V21 OPV21-2): V20 三源 + V21 八源全域接入注入链。
    //   三处同批（SOURCES / 默认值 / VIS_NAMES）+ 注入分支，任一处单边增长都是静默缺口：
    //   只加源表不加分支 = 声明了没人消费；只加分支不加源表 = 开关点了零效果
    //   （v2.38.0 的 echoes 原样复刻）。键名 = 命名空间名。
    //   V20 三源此前漏登记（同批缺陷）：buildBlock 早已实在、panel 的 V20 大盘
    //   也在消费，但注入链从未读过它们 —— 正文里「纪元为何变了、地貌为何塌了、
    //   钱庄为何暴雷」三件事从没到过模型手里。
    'epochalTransition', 'cataclysmHazard', 'financialContagion',
    'theologyCult', 'regimentTactics', 'incarcerationJailbreak', 'bloodlineHeritage',
    'engineeringBlueprint', 'dungeonHazardMesh', 'ecosystemCascade', 'courtIntrigue',
    // v2.524.0（OPV27-5）：窄消费引擎的「在用机制」行。与源表/def/VIS_NAMES/SRC_NAME/分支
    //   五处同批登记 —— 只加分支不加源表 = 开关点了零效果（而且**全源关闭时它照样注入**，
    //   v0.1.29 那条「真空轮 injected=false」当场就会红）；只加源表不加分支 = 声明了没人消费。
    //   默认 **true**：本模块只报「这局真长出了什么数」（vias / bookings / rows / tags），
    //   空局恒返回 ''，故默认开不会给老用户凭空多出一段约束。
    'narrowConsumers',
    // v2.567.0（引擎深度）：常驻混合索引。与源表/def/VIS_NAMES/SRC_NAME/注入分支**五处同批**登记 ——
    //   只加分支不加源表 = 开关点了零效果；只加源表不加分支 = 声明了没人消费。
    //   它答的是第三种档位：不是「全量进」也不是「全量不进」，而是**只列名字 + 一句简报**，
    //   详情仍留在按需条目里 —— 模型永远知道有什么，又不为详情付常驻 token。
    //   默认 **false**：这是**常驻**文本（每轮都在），与 worldAutobiography 同一条理由 ——
    //   没开过这个设置面的人不该凭空多出一段长期约束，也看不到它是哪来的。
    // v2.611.0（R286 DWR-1）：判定票。与源表/def/VIS_NAMES/SRC_NAME/注入分支**五处同批**登记。
    //   为什么它必须进正文而不是只留在账本里：骰子掷出来的档位**不告诉模型就等于没掷** ——
    //   模型会照旧把「撬开了锁」写下去，而账本里明明躺着一个 fumble。
    //   与 narrowConsumers 同一条理由取默认 **true**：`buildBlock()` 在开关关着（引擎默认关）
    //   或最近没有票时返回 ''，空块不入正文，故不给老用户凭空多出一段约束。
    'mixedIndex', 'outcomeDice',
    // v2.616.0（RTL-1）：本场动态红线（禁止什么｜改为怎么处理）。与源表/def/VIS_NAMES/SRC_NAME/
    //   注入分支 **五处同批**登记 —— 只加分支不加源表 = 开关点了零效果；只加源表不加分支 =
    //   声明了没人消费（v2.38.0 echoes 原样复刻）。本仓 948 条拒收码全是机器判据，
    //   从没有一处告诉正文模型「那该改写成什么」—— 这就是本源补的那一维。
    //   默认 **true**：`buildBlock()` 在开关关着（引擎 DEF.enabled=false）时恒返回 ''，
    //   空块不入正文，故默认开不给老用户凭空多出任何约束。
    // v2.619.0（V31 正文度量线）：写作提示。与源表/def/SRC_NAME/注入分支**五处同批**登记
    //   （只加分支不加源表 = 开关点了零效果；只加源表不加分支 = 声明了没人消费）。
    //   默认 **false**：这是**常驻**文本（每轮都在），与 style / appearanceLexicon 同一条理由 ——
    //   没开过这个设置面的人不该凭空多出一段约束，也看不到它是哪来的。
    'directorRedline', 'rxCraftBrief', 'realityEngine'
  ];
  const __REG = { key: LS_KEY, def: { sceneIntent: true, vacancySignal: true, protocolRepair: true, quoteEvidence: true, themeCycleDedupe: true, resistanceLease: true, clock: true, background: true, people: true, currents: true, echoes: false, memory: true, opinion: false, pulse: true, ledger: true, digest: true,
        // 默认 **false**：与 rules.craft「未开启时不额外约束」一致。默认 true 会让所有
        //   老用户凭空多出一段约束——而他们从没开过这个设置面，也看不到是哪来的。
style: false,
        // v2.56.0：四面注入源默认 true（理由见 SOURCES 上方注释——它们的模块总开关默认为关）。
        life: true, intel: true, org: true, longline: true,
        // v2.62.0：因果结算。同四条理由取默认 true（其模块总开关默认为关）。
        // v2.63.0：世界织体 / 社交漩涡 / 悬案。同四条理由取默认 true（其模块总开关默认为关）。
        causal: true, world: true, shadow: true, threads: true, weather: true, difficulty: true, affect: true, bonds: true, masks: true, temporalLock: true, temperament: true, fondness: true, affectionNexus: true, intimateArbiter: true, parallelEvents: true, eraCycle: true, survival: true, warrant: true, beastBond: true, appearance: true, ladder: true, attireState: true, sceneSlice: true, gauge: true, rivalry: true, enigma: true, tempo: true, quota: true, spotlight: true, karma: true, hazard: true, marginal: true, tolerance: true, events: true, checkpoints: true,
        // v2.588.0（R6）：外貌词库。与上面那一排相反 —— 它是**词库**不是判据，默认取 false：
        //   默认 true 会让所有老用户凭空多出一段候选词（他们从没开过这个开关，也看不出哪来的）。
        appearanceLexicon: false,
        // v2.591.0（R266 / NAR-1）：引导弧。取 true —— 它自己的总开关默认关（__REG.def.enabled=false），
        //   两开关同时开才会有内容；只开这里等于零 token。
        arcGuideBridge: true,
        // v2.619.0（V31）：写作提示默认 **false**（理由见 SOURCES 里 rxCraftBrief 的注释）。
        rxCraftBrief: false,
        socialEncounter: true,
        worldBrief: true, offstageQueue: true, actStep: true, tracePost: true, misbelief: true, threadSprout: true, dormantLadder: true, consequenceSchedule: true, appointment: true, timeLedger: true, hearsayLedger: true, farAccount: true, interlude: true, letterPost: true,
        // v2.96.0：传播与辟谣。取默认 true（同四条理由——其模块总开关默认为关）。
        // v2.99.0：原著幕目。同一条理由——其模块总开关默认为关，故注入面取默认 true。
        // v2.117.0：人物行动。同一条理由 —— 其模块总开关默认为关闭。
        rumor: true, canon: true, act: true,
        // v2.417.0（V25）：四个新注入源默认 true（同四条理由——其模块总开关默认为关）。
        playerKnowledge: true, affectionDual: true, lifeProfile: true, suspenseLedger: true,
        // v2.119.0：人物多步计划 / 关系修复。同一条理由——其模块总开关默认为关，
        //   故注入面取默认 true 不给老用户凭空多出约束。
        plan: true, mend: true,
        // v2.119.0：供需循环。同一条理由（模块总开关默认关）。
        economy: true, inst: true, probe: true, region: true, stage: true, session: true,
        // v2.253.0：摊位。同一条理由（模块总开关默认关），注入面取默认 true。
        stall: true,
        // v2.127.0（X2）：世界编年史。同一条理由——其模块总开关默认为关，故注入面取默认 true
        //   不给老用户凭空多出约束。
        chrono: true,
        // v2.292.0（V7 EXV7-8）：世界自传注入源默认 **false**。
        //   与 style 同一条理由：本模块的 DEF.enabled 为 true（诊断面要能读它），
        //   若注入面也默认开，会让所有从没开过这个设置面的老用户凭空多出一段
        //   「近三章归档摘录」的约束 —— 而他们看不到它是哪来的。
        worldAutobiography: false,
        // v2.129.0：五条叙事纪律源。取默认 true（同四条理由——其模块总开关默认为关），
        //   不给老用户凭空多出约束。
        userlock: true, rhythmLoop: true, motif: true, beatMask: true, powerAnchor: true,
        // v2.130.0：两条新源。取默认 true（同四条理由——其模块总开关默认为关），
        //   不给老用户凭空多出约束。
        reasoning: true, storyTone: true,
        // v2.135.0（E6）：伏笔台账。取默认 true（同四条理由——其模块总开关默认为关），
        //   不给老用户凭空多出约束。
        foreshadow: true,
        // v2.140.0（F1）：防全知闸门。取默认 true（其模块总开关默认为关），
        //   不给老用户凭空多出约束。
        // v2.231.0（拓展 EXP-4）：探索与地理发现。取默认 true（其模块总开关默认为关，
        //   且未设 viewer 时 buildBlock 返回空串），不给老用户凭空多出约束。
        survey: true,
        // v2.231.0（拓展 EXP-5）：对抗场景。取默认 true（其模块总开关默认为关，
        //   且未设 viewer / 没参与过时 buildBlock 返回空串），不给老用户凭空多出约束。
        contest: true,
        ruling: true,
        // v2.231.0（拓展 EXP-7）：公共活动。取默认 true（其模块总开关默认为关，
        //   且未设 viewer / 没报过名时 buildBlock 返回空串），不给老用户凭空多出约束。
        activity: true,
        noesis: true,
        // v2.141.0（F2）：生理与照护真实层。取默认 true（其模块总开关默认为关），
        //   不给老用户凭空多出约束。
        lifeline: true,
        // v2.142.0（F3）：视角锁。取默认 true（其模块总开关默认为关），
        //   不给老用户凭空多出约束。
        perspective: true,
        // v2.149.0（X1）：世界沉积层。取默认 true（其模块总开关默认为关——
        //   sediment 的 DEF.enabled=false，未开时 buildBlock 返回空串），
        //   不给老用户凭空多出约束。
        sediment: true,

        // v2.294.0（V8 OPV8-1）：结构汇流。取默认 true（其模块总开关默认为关，
        //   未开时 buildBlock 返回空串），不给老用户凭空多出约束。
        injectCollector: true,
        // v2.151.0（RX2+RX3）：两条新源。取默认 true（同四条理由——其模块总开关默认为关：
        //   offlineTick / farfield 的 DEF.enabled 皆为 false，未开时 buildBlock 返回空串），
        //   不给老用户凭空多出约束。
        offlineTick: true, farfield: true,
        // v2.154.0（RX4）：世界联网面。取默认 true（同四条理由——其模块总开关默认为关：
        //   worldBridge 的 DEF.enabled=false，未开时 buildBlock 返回空串），
        //   不给老用户凭空多出约束。
        // v2.165.0（TX1）：势力外交。取默认 true（同四条理由——其模块总开关默认为关：
        //   diplomacy 的 DEF.enabled=false，未开时 buildBlock 返回空串），
        //   不给老用户凭空多出约束。
        worldBridge: true, diplomacy: true, agency: true, freight: true, storyChoice: true, commission: true, investigation: true, aftermath: true, operations: true,
        // v2.189.0（缝 A1/B1+B2）：两条新源。取默认 true（同四条理由——其模块总开关默认为关：
        //   beatReport 的 DEF.enabled=false、genGate 的 DEF.enabled=false，未开时 buildBlock
        //   返回空串），不给老用户凭空多出约束。
        beatReport: true, genGate: true,
        beatLedger: true, family: true, research: true, opportunity: true, storylineAdvance: true, worldChanges: true,
        // v2.228.0(拓展 N10):历史留存。取默认 true(同四条理由——其模块总开关默认为关:
        //   retrieval 的 DEF.enabled=false,未开时 buildBlock 返回空串),不给老用户凭空多出约束。
        // v2.230.0（拓展 N12）：六条新源。取默认 true（同四条理由——其模块总开关
        //   默认为关，未开时 buildBlock 返回空串），不给老用户凭空多出约束。
        elsewhere: true, livingWorld: true, geoTracker: true, spatialTopology: true, transitScheduler: true, environmentalOcclusion: true, spatialTrace: true, personalInventory: true, metabolismClock: true, healthPreflight: true, antiOmniscience: true, personaAnchor: true, vitals: true, coordinate: true, dream: true, backstageTone: true, storyWindow: true,
        // v2.250.0（拓展）：四条新源。取默认 true（同四条理由——其模块总开关默认为关：
        //   genTiming / oneShotMod / moodGlide 的 DEF.enabled=false，未开时 buildBlock 返回空串；
        //   outputGuard 虽默认开，但它的块是一句规矩文案、不产生读数，给了也不占额度），
        //   不给老用户凭空多出约束。
        genTiming: true, oneShotMod: true, moodGlide: true, outputGuard: true,
        // v2.230.0（拓展 N12 续批）：三条新源。取默认 true（同四条理由——其模块总开关
        //   默认为关，未开时 buildBlock 返回空串），不给老用户凭空多出约束。
        floorSnapshot: true, memoryTiers: true, lingqi: true,
        // v2.228.0（拓展 N10）：历史留存。**本条此前缺失** —— 源表登记了、默认值没登记，
        //   settingsBus 读不到默认值可回落，visibilityOf 只能把旧存档判成「关」，
        //   tool-diag 当场记 error `inject.visibilityUndeclared`（全量回归里
        //   「当前环境判语无阻断项」「恢复模块后判语复原」「可见性声明完整」三条红，
        //   全是这一个缺口）。
        retrieval: true,
        // v2.326.0（缝合 卢克之光）：叙述层镜片。取默认 true（同批理由——
        //   narrativeLens 的 DEF.enabled=false，未开时 buildBlock 返回空串），
        //   不给老用户凭空多出约束。
        narrativeLens: true,
        // v2.360.0: V19 源默认开启（模块总开关把关）
        covertEspionage: true, epidemicContagion: true, surgicalTriage: true,
        maritimeNavigation: true, blackmarketUsury: true, stealthInfiltration: true,
        alchemyToxicology: true, covenantSanction: true, humanRealism: true,
        // v2.380.0 (V21 OPV21-2): V20 三源 + V21 八源。同一条理由——模块总开关默认为关，
        //   故注入面取默认 true，不给老用户凭空多出约束（必开时关掉的是模块本身）。
        epochalTransition: true, cataclysmHazard: true, financialContagion: true,
        theologyCult: true, regimentTactics: true, incarcerationJailbreak: true, bloodlineHeritage: true,
        // v2.411.0 (R251 缝合批)：人体结构契约。模块总开关默认为关，注入面取默认 true。
        bodyAnatomy: true,
        engineeringBlueprint: true, dungeonHazardMesh: true, ecosystemCascade: true, courtIntrigue: true,
        // v2.524.0（OPV27-5）：窄消费引擎的「在用机制」行。取默认 true —— 它只报本局真长出的数，
        //   空局恒 ''，不给老用户凭空多出约束。
        // v2.567.0（引擎深度）：常驻混合索引默认 **false**（同 worldAutobiography 的理由）——
        //   常驻文本每轮都在，默认开会让老用户凭空多出一段长期约束，且看不到来源。
        narrowConsumers: true, mixedIndex: false,
        // v2.611.0（R286 DWR-1）：判定票。同 narrowConsumers 的理由取默认 true ——
        //   `outcomeDice.buildBlock()` 在开关关着时恒返回 ''，默认开不产生任何 token。
        outcomeDice: true,
        // v2.616.0（RTL-1）：本场动态红线。同 narrowConsumers 的理由取默认 true ——
        //   `directorRedline.buildBlock()` 在引擎开关关着（DEF.enabled=false）时恒返回 ''，
        //   默认开不产生任何 token；开了引擎才有那一段「禁止｜改为」的边界。
        directorRedline: true, realityEngine: true }, module: 'render' };
  // v2.3.0: 读路径统一走 settingsBus（写路径早已迁移）——可见性配置损坏此前静默回落默认
  /**
   * v2.4.0: 可见性读入口（含子键缺口自愈 + 声明完整性检查）。
   *   本键的消费语义是「真值即注入」：旧存档缺某子键时该值为 undefined（假值）= 静默关闭。
   *   实测磁盘只写 {"clock":false} 时，其余 9 个源全部读到 undefined ⇒ 一次性全关，
   *   而面板开关显示为「未勾选」，用户会以为是自己关的。
   *   这里在 settingsBus 补子键（整键级回落）之上再做一层：按 SOURCES 逐项确保真值，
   *   并把「def 未声明但 SOURCES 声明了」的漏登项记入缺陷视图（守卫可静态断言其为空）。
   */
  const __visStat = { filled: 0, undeclared: [], lastAt: 0 };
  function loadVis() {
    const v = WA.settingsBus.read(__REG) || {};
    const def = __REG.def;
    let filled = 0;
    SOURCES.forEach(function (k) {
      if (!Object.prototype.hasOwnProperty.call(def, k)) {
        // 声明缺口：源在 SOURCES 里却没有默认值 → 无法归一化，显式记账而非静默
        if (__visStat.undeclared.indexOf(k) < 0) __visStat.undeclared.push(k);
        return;
      }
      if (v[k] === undefined) { v[k] = def[k]; filled++; }
    });
    if (filled) { __visStat.filled += filled; __visStat.lastAt = clockWall(); }
    return v;
  }
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  // v0.1.19: 撤销台账——记录每次 uninject 的时间、触发源、结果（最多 20 条环形）
  const __uninjectLedger = [];
  // v0.1.43: 撤销台账按聊天分域——切聊天后旧聊天的撤销记录不得参与新聊天的一致性判定
  function ledgerChatId() {
    try { return (WA.store && WA.store.chatId) ? WA.store.chatId() : null; } catch (e) { return null; }
  }
  function persistUninjectLedger() {
    try {
      const cid = ledgerChatId() || 'wa_default';
      const curEntries = __uninjectLedger.filter(function (e) { return !e.chat || e.chat === cid; });
      const mainWin = (typeof window !== 'undefined' ? window : global);
      mainWin.localStorage.setItem('worldaxis_uninject_ledger_' + cid, JSON.stringify(curEntries.slice(-20)));
    } catch (e) {}
  }
  function recordUninject(trigger, result) {
    // During CHAT_CHANGED the host names the destination, but slots belong to the source.
    if (trigger === 'chat-changed') return;
    try {
      __uninjectLedger.push({ at: clockNow('render.inject'), chat: ledgerChatId(), trigger: trigger || 'unknown', ok: !!result.ok, reason: result.reason || null, cleared: result.cleared || [] });
      if (__uninjectLedger.length > 20) __uninjectLedger.splice(0, __uninjectLedger.length - 20);
      persistUninjectLedger();
    } catch (e) {}
  }
  function loadUninjectLedger(chatId) {
    try {
      const cid = chatId || ledgerChatId() || 'wa_default';
      const mainWin = (typeof window !== 'undefined' ? window : global);
      // v2.11.0: 读失败此前被外层空 catch 吞掉、并**照样合并**（raw=null ⇒ 当前聊天账本为空）
      //   ⇒ 「撤销账本读不出来」表现为「这个聊天没撤销过注入」，重复注入风险不可见。
      let raw = null;
      try { raw = mainWin.localStorage.getItem('worldaxis_uninject_ledger_' + cid); }
      catch (eR) {
        try { if (WA.store && typeof WA.store.reportReadFail === 'function') WA.store.reportReadFail('uninjectLedger', 'worldaxis_uninject_ledger_' + cid, eR); } catch (e2) {}
        return;   // 读不到就不合并（保留内存既有账本，避免把「读失败」写成「无账本」）
      }
      const otherEntries = __uninjectLedger.filter(function (e) { return e.chat && e.chat !== cid; });
      const curEntries = raw ? JSON.parse(raw) : [];
      const merged = otherEntries.concat(Array.isArray(curEntries) ? curEntries : []);
      merged.sort(function (a, b) { return (a.at || 0) - (b.at || 0); });
      __uninjectLedger.length = 0;
      merged.slice(-20).forEach(function (x) { __uninjectLedger.push(x); });
    } catch (e) {}
  }
  function clearUninjectLedger(chatId) {
    const cid = chatId || ledgerChatId() || 'wa_default';
    const remain = __uninjectLedger.filter(function (e) { return e.chat && e.chat !== cid; });
    __uninjectLedger.length = 0;
    remain.forEach(function (x) { __uninjectLedger.push(x); });
    try {
      // v2.9.0: 走 store 的受控删除出口（此前裸调 removeItem）——删不掉时台账会在下次装载时
      //   复活，导致「已卸载的注入」被误判为仍在生效。
      if (WA.store && typeof WA.store.removeVerified === 'function') WA.store.removeVerified('worldaxis_uninject_ledger_' + cid);
    } catch (e) {}
  }
  /** 取当前聊天域的台账条目（无域标识的历史条目视为同域，向后兼容） */
  function ledgerForCurrentChat() {
    const cur = ledgerChatId();
    if (!cur) return __uninjectLedger.slice();
    return __uninjectLedger.filter(function (e) { return !e.chat || e.chat === cur; });
  }

  /**
   * v0.1.41: 撤销-槽位关联审计（只读）——对照撤销台账、lastInjection 槽位 keys 与
   * 宿主实际注册状态，检测「快照说在场但台账已撤销」「keys 残留未清」等不一致。
   */
  function uninjectAudit() {
    const issues = [];
    const li = (WA.store && WA.store.get) ? (WA.store.get().lastInjection || null) : null;
    const ledger = ledgerForCurrentChat();
    const foreignCount = __uninjectLedger.length - ledger.length;   // v0.1.43: 被域隔离的跨聊天条目数
    const lastUnj = ledger.length ? ledger[ledger.length - 1] : null;
    // 快照在场声明 vs 撤销台账末条：台账比快照新且成功 → 快照过期
    let staleSnapshot = false;
    if (li && li.injected === true && lastUnj && lastUnj.ok && lastUnj.at > (li.at || 0)) staleSnapshot = true;
    if (staleSnapshot) issues.push({ code: 'stale-snapshot', detail: '快照声明 injected=true 但台账在其后已有成功撤销（trigger=' + (lastUnj.trigger || '?') + '）' });
    // clearedBy 与台账末条 trigger 不一致 → 回写异常
    if (li && li.injected === false && li.clearedBy && lastUnj && lastUnj.ok && lastUnj.trigger !== li.clearedBy) {
      issues.push({ code: 'cleared-by-mismatch', detail: '快照 clearedBy=' + li.clearedBy + ' 与台账末条 trigger=' + lastUnj.trigger + ' 不一致' });
    }
    // 注入声明在场但从未有撤销记录且台账非空且末条晚于快照——已由 stale-snapshot 覆盖；
    // 这里查反向：快照已撤销但撤销发生在快照写入之前（回写时序异常）
    if (li && li.injected === false && li.clearedAt && (li.at || 0) > li.clearedAt) {
      issues.push({ code: 'writeback-before-land', detail: 'clearedAt 早于快照 at：撤销回写时序异常' });
    }
    return {
      snapshotInjected: li ? li.injected : null,
      snapshotKeys: (li && li.slots && Array.isArray(li.slots.keys)) ? li.slots.keys.slice() : [],
      ledgerCount: ledger.length,
      foreignEntries: foreignCount,
      lastUninject: lastUnj ? { at: lastUnj.at, chat: lastUnj.chat || null, trigger: lastUnj.trigger, ok: lastUnj.ok, cleared: (lastUnj.cleared || []).length } : null,
      issues: issues
    };
  }
  // ══════════════════ v2.86.0 A5：注入链韧性 ══════════════════
  /**
   * 源显示名表（与 SOURCES / VIS_NAMES 同批，仅供失败台账报「用户看得懂的名字」）。
   *   内部常量，不进接口面——避免为观测面付接口冻结的代价。
   */
  /**
   * 外貌候选词块（v2.588.0 / R6）。
   *   词库只给候选，**不当判据**：这里没有一条规则会因为「没用到某个词」而拒收任何东西。
   *   取值口径：逐层（L1 五官 / L2 身体 / L3 穿着 / L4 身材）每个子项取前 2 个词，
   *   层内去重后取 8 个 —— 再多就不是「提示」而是「塞满上下文」了。
   *   词库缺席或全空 ⇒ 返回 空串（不编造、也不报错：注入链上多一段空白比多一个错误好）。
   * @returns {string} 候选词块（空串 = 没有可给的）
   */
  function lexiconHintBlock() {
    const LX = WA.appearanceLexicon;
    if (!LX || !LX.LEXICON || typeof LX.LEXICON !== 'object') return '';
    const ZH = { L1: '五官', L2: '身体', L3: '穿着', L4: '身材' };
    const groups = [];
    Object.keys(LX.LEXICON).forEach(function (layer) {
      const items = LX.LEXICON[layer];
      if (!items || typeof items !== 'object') return;
      const words = [];
      Object.keys(items).forEach(function (k) {
        const arr = Array.isArray(items[k]) ? items[k] : [];
        arr.slice(0, 2).forEach(function (w) {
          const t = String(w == null ? '' : w).trim();
          if (t && words.indexOf(t) < 0) words.push(t);
        });
      });
      if (words.length) groups.push((ZH[layer] || layer) + '：' + words.slice(0, 8).join('、'));
    });
    if (!groups.length) return '';
    return '[外貌候选词]（仅是候选：可用可不用，也不必逐项对上；没写到的地方不必硬凑）\n' + groups.join('\n');
  }

  const SRC_NAME = {
    // v2.666.0（R367）：五段消费源的显示名（缺此项 ⇒ 失败台账把英文键名写给用户看）。
    vacancySignal: '空位调度', protocolRepair: '协议修复', quoteEvidence: '引用证据',
    themeCycleDedupe: '跨周期去重', resistanceLease: '改变阻力',
    sceneIntent: '本幕（场景意图）',
    clock: '世界时间', pulse: '世界脉搏', background: '世界背景', people: '人物此刻',
    currents: '可感知暗流', echoes: '回声',
    style: '叙事工艺', life: '人物生活', intel: '因果与情报', org: '资源与组织',
    longline: '长线伏笔', causal: '因果结算', world: '世界织体', weather: '天气与物候',
    difficulty: '世界难度', affect: '情绪通道', bonds: '关系六型', masks: '假面',
    temporalLock: '时间锁', temperament: '双层性格', fondness: '好感审计', affectionNexus: '情感中枢', intimateArbiter: '亲密生理',
    parallelEvents: '场外事件', eraCycle: '资料片周期', survival: '生存三轴', warrant: '通缉',
    beastBond: '驯兽', appearance: '外貌契约', ladder: '原型阶梯', attireState: '穿着状态', sceneSlice: '情境切片',
    // v2.588.0（R6）：词库源的显示名。不加这一行，开关列表会报英文键名，用户看不懂。
    appearanceLexicon: '外貌词库',
    // v2.591.0（R266 / NAR-1）：与 SOURCES 同批登记（不加显示名 ⇒ 失败台账报英文键名，用户看不懂）。
    arcGuideBridge: '引导弧',
    // v2.619.0（V31）：与 SOURCES 同批登记（不加显示名 ⇒ 失败台账与开关列表报英文键名）。
    rxCraftBrief: '上一轮的写法' ,
    gauge: '阻尼量规', rivalry: '竞争焦点', enigma: '信息暗礁', tempo: '节奏齿轮',
    quota: '伏笔配给', spotlight: '焦点分配', karma: '业力账', hazard: '风险账',
    marginal: '边际折旧', tolerance: '手段耐受', events: '事件调度', checkpoints: '快照与分支',
    // v2.96.0: 传播与辟谣。与 SOURCES 同批登记（不加显示名 ⇒ 失败台账报英文键名，用户看不懂）。
    rumor: '传开的与亲眼见的',
    // v2.99.0: 原著幕目。与 SOURCES 同批登记（不加显示名 ⇒ 失败台账报英文键名，用户看不懂）。
    canon: '原著幕目',
    // v2.117.0（计划二 B1 主体）：人物行动。与 SOURCES 同批登记（不加显示名 ⇒
    //   faceAudit 与注入失败台账会报英文键名 `act`，而那是用户唯一能开关它的地方）。
    //   本版实测被 switch-matrix-v2910 的 C2 与 explain-v2900 的 A4/C1 抓出 ——
    //   B1 期只给 ui/panel.js 的 VIS_NAMES 加了名，漏了这里。
    act: '人物行动',
    // v2.417.0（V25）：四个新注入源的显示名。与 SOURCES 同批登记
    //   （不加显示名 ⇒ 失败台账报英文键名，用户看不懂）。
    playerKnowledge: '对主角了解', affectionDual: '内外双轴', lifeProfile: '生活小档',
    suspenseLedger: '悬念簿',
    // v2.119.0（拓展计划 ①–⑧）：八个新引擎的显示名。缺名 ⇒ 失败台账与开关两面会裸露英文键
    //   （v2.119.0 实测被 switch-matrix-v2910 的 C2、explain-v2900 的 A4/C1、cost-v2880 的 B7/C1 抓出）。
    //   名字必须与注入项的 `source` 逐字同名——同一源两套名字的代价已由 v2.88.0 O1 付过一次。
    plan: '人物计划', mend: '关系修复', economy: '供需与商路', inst: '组织制度',
    // v2.253.0：摊位（与 SOURCES / 注入分支 source 逐字同名）。
    stall: '摊位寄售',
    probe: '调查卷宗', region: '远方', stage: '玩法进度', session: '多人场',
    // v2.127.0（X2）：世界编年史。与 SOURCES 同批登记（缺名 ⇒ 失败台账与开关两面裸露英文键
    //   `chrono`）。名字与注入项的 `source` **逐字同名**——同一源两套名字的代价已由 v2.88.0 O1 付过一次。
    chrono: '世界编年史',
    // v2.292.0（V7 EXV7-8）：世界自传。与 SOURCES 同批登记（缺名 ⇒ 失败台账报英文键名，
    //   用户看不懂）。名字与注入分支的 `source: '世界自传'` 逐字同名。
    worldAutobiography: '世界自传',
    // v2.129.0（缝 A1/A4/A5/A6/A8）：五个新注入源的显示名。缺此项 ⇒ 失败台账（SRC_NAME）会报
    //   英文键名，而 switch-matrix-v2910 的 C2 与 explain-v2900 的 A4/C1 要求源表三项同批：
    //   SOURCES（键）/ 注入分支 source 名 / 本表。三者名字逐字同名——同一源两套名字的代价已由
    //   v2.88.0 O1 付过一次。
    userlock: '用户锁定', rhythmLoop: '节奏环', motif: '文体档案', beatMask: '信息迷雾', powerAnchor: '战力锚',
    // v2.130.0（拓展计划 A4 / C2）：两条新注入源的显示名。缺此项 ⇒ 失败台账（SRC_NAME）
    //   会报英文键名，而 switch-matrix-v2910 的 C2 与 explain-v2900 的 A4/C1 要求源表三项
    //   同批：SOURCES（键）/ 注入分支 source 名 / 本表。三者名字逐字同名。
    reasoning: '思考开销', storyTone: '剧情倾向',
    // v2.135.0（E6）：伏笔台账。缺此项 ⇒ 失败台账（SRC_NAME）会报英文键名，
    //   而 cost-v2880 的 C1 与 switch-matrix-v2910 的 C2 要求源表三项同批：
    //   SOURCES（键）/ 注入分支 source 名 / 本表。三者名字逐字同名。
    foreshadow: '伏笔台账',
    // v2.140.0（F1）：防全知闸门显示名。SOURCES（键）/ 注入分支 source 名 / 本表三者逐字同名。
    // v2.231.0（拓展 EXP-4）：探索与地理发现显示名。
    //   SOURCES（键）/ 注入分支 source 名 / 本表三者逐字同名。
    survey: '探索与地理发现',
    // v2.231.0（拓展 EXP-5）：对抗场景显示名。
    //   SOURCES（键）/ 注入分支 source 名 / 本表三者逐字同名。
    contest: '对抗场景',
    ruling: '案件裁决',
    // v2.231.0（拓展 EXP-7）：公共活动显示名。
    //   SOURCES（键）/ 注入分支 source 名 / 本表三者逐字同名。
    activity: '公共活动',
    noesis: '知情边界',
    // v2.141.0（F2）：生理与照护真实层显示名。SOURCES（键）/ 注入分支 source 名 / 本表三者逐字同名。
    lifeline: '生理与照护',
    // v2.142.0（F3）：视角锁显示名。SOURCES（键）/ 注入分支 source 名 / 本表三者逐字同名。
    perspective: '视角锁',
    // v2.149.0（X1）：世界沉积层显示名。缺此项 ⇒ 失败台账（SRC_NAME）会报英文键名 `sediment`，
    //   而 switch-matrix-v2910 的 C2 与 explain-v2900 的 A4/C1 要求源表三项同批：
    //   SOURCES（键）/ 注入分支 source 名 / 本表。三者名字逐字同名。
    // v2.151.0（RX2+RX3）：两条新注入源的显示名。缺此项 ⇒ 失败台账（SRC_NAME）
    //   会报英文键名，而 switch-matrix-v2910 的 C2 与 explain-v2900 的 A4/C1 要求源表三项
    //   同批：SOURCES（键）/ 注入分支 source 名 / 本表。三者名字逐字同名。
    offlineTick: '你不在时', farfield: '远方的脉搏',
    // v2.154.0（RX4）：世界联网面的显示名。与 SOURCES（键）/ 注入分支 source 名 / SRC_MOD_SETTING
    //   三者逐字同名登记（switch-matrix-v2910 的 C2 与 explain-v2900 的 A4/C1 要的同批口径）。
    worldBridge: '远方的传说',
    // v2.165.0（TX1）：势力外交事实面的显示名。与 SOURCES（键）/ 注入分支 source 名 / SRC_MOD_SETTING
    //   四处逐字同名登记（switch-matrix-v2910 的 C1/C2 与 explain-v2900 的 A2/C1 要的同批口径）。
    //   取「外交事实」而非「势力外交」：注入项名要答「这一段是什么」而非「哪个模块产的」——
    //   「外交事实」明示**本源只装谈成的事实**，与「势力关系网」的推导值划清边界。
    diplomacy: '外交事实',
    agency: '行动调度',
    freight: '货运在途',
    storyChoice: '故事分支',
    commission: '委托履约',
    investigation: '线索调查',
    aftermath: '地点后果',
    operations: '运营结算',
    // v2.228.0(拓展 N10):历史留存的显示名。与 SOURCES(键)/注入分支 source 名/
    //   SRC_MOD_SETTING 四处逐字同名登记(switch-matrix-v2910 的 C1/C2 与
    //   explain-v2900 的 A2/C1 要的同批口径)。
    retrieval: '历史留存',
    // v2.230.0（拓展 N12）：六条新源的显示名。与 SOURCES（键）/ 注入分支 source 名 /
    //   SRC_MOD_SETTING 四处逐字同名登记。取名口径同 diplomacy/retrieval：答「这一段是什么」。
    elsewhere: '彼方档案',
    livingWorld: '真实世界运转',
    geoTracker: '空间常识与位移',
    spatialTopology: '分形空间拓扑',
    transitScheduler: '交通与滞留仲裁',
    environmentalOcclusion: '视听遮蔽与环境',
    spatialTrace: '现场痕迹残留',
    personalInventory: '随身行囊与财物',
    metabolismClock: '生理代谢与体态',
    healthPreflight: '系统健康与写作防线',
    antiOmniscience: '防全知认知视界',
    personaAnchor: '性格绝对锚定',
    // v2.250.0（拓展）：四条新源的显示名。与 SOURCES（键）/ 注入分支 source 名 /
    //   SRC_MOD_SETTING 三处逐字同名登记。取名口径同 diplomacy：答「这一段是什么」，
    //   不答「哪个模块产的」——genTiming 取「主动的时机」而非「时机引擎」。
    genTiming: '主动的时机',
    oneShotMod: '只这一轮的临时调制',
    moodGlide: '情绪惯性',
    outputGuard: '别替玩家说话',
    vitals: '生理线',
    coordinate: '坐标台账',
    dream: '长梦',
    backstageTone: '幕后风物',
    // v2.518.0（故事优先纵向切片）：第 18 个注入源的显示名。与 SOURCES（键）、
    //   注入分支的 `source:` 名、ui/panel.js 的面板名三处**逐字同批**登记 ——
    //   缺这一项时失败台账（SRC_NAME）会把英文键名 `storyWindow` 直接写给用户看。
    storyWindow: '故事回应窗口',
    // v2.230.0（拓展 N12 续批）：三条新源的显示名。取名口径同上（答「这一段是什么」）。
    floorSnapshot: '楼层快照',
    memoryTiers: '三层记忆',
    lingqi: '玲七管家',
    // v2.189.0（缝 A1/B1+B2）：两条新注入源的显示名。与 SOURCES（键）/ 注入分支 source 名
    //   逐字同名登记（switch-matrix-v2910 的 C1/C2 与 explain-v2900 的 A2/C1 要的同批口径）。
    //   取名理由与 diplomacy 同规（注入项名要答「这一段是什么」，不是「哪个模块产的」）：
    //   `genGate` 取「要避开的东西」而非「生成闸门」—— 这一段进正文的**不是闸门读数**，
    //   而是那份「已经用过了、不要重演」的名单（闸门判定本身不进正文）。
    beatReport: '拍回报', genGate: '要避开的东西',
    beatLedger: '当前拍账', family: '共同生活', research: '研究进程', opportunity: '机会窗口', storylineAdvance: '暗流阶段推进', worldChanges: '世界变化摘要',
    sediment: '此地沉积',

    // v2.294.0（V8 OPV8-1）：结构汇流显示名。缺此项 ⇒ 失败台账（SRC_NAME）报英文键名。
    injectCollector: '结构汇流',
    shadow: '社交漩涡', threads: '悬案',
    offstageQueue: '退场人物',
    actStep: '行动回执',
    tracePost: '可察觉的痕迹',
    misbelief: '他们以为',
    threadSprout: '长出来的线',
    dormantLadder: '暗线阶梯',
    consequenceSchedule: '该来的事',
    appointment: '说好的事',
    socialEncounter: '亲历偶遇',
    sceneNarrative: '眼前的旧事',
    timeLedger: '时间与期限',
    hearsayLedger: '听来的',
    farAccount: '别处也在走',
    interlude: '镜头之外',
    letterPost: '信',
    worldBrief: '世界近况',
    memory: '记忆', memorySampler: '主观记忆', pmem: '主观记忆', summarizer: '叙事摘要',
    opinion: '舆情',
    // v2.88.0 O1：此处原名是「重大事件账本」，而**注入项**的 source 是「账本」（见
    //   下方 `items.push({ source: '账本'`）。同一个源两套名字，代价是它同时出现在两本账上：
    //   故障台账按 SRC_NAME 记「重大事件账本」，而 token 账/科目表/优先级表按注入项名记「账本」
    //   ——同一源在两张表里对不上同（O1 实测：科目表把「重大事件账本」报成未归类）。
    //   统一到注入项名（用户也在注入日志里看到的就是它）。面板开关的显示名属于 VIS_NAMES，不受此处影响。
    ledger: '账本',
    digest: '世界推演', nearEvent: '近端事件',
    // v2.360.0: V19 显示名
    covertEspionage: '谍报暗网', epidemicContagion: '疫病检疫', surgicalTriage: '战地救护',
    maritimeNavigation: '航海水文', blackmarketUsury: '黑市金融', stealthInfiltration: '潜伏暗杀',
    alchemyToxicology: '毒理病理', covenantSanction: '铁律盟约', humanRealism: '具身生理',
    // v2.411.0 (R251 缝合批)：人体结构契约显示名（与注入项 source 名、panel VIS_NAMES 同批）。
    bodyAnatomy: '人体结构',
    // v2.380.0: V20/V21 显示名（用户看得懂的名字，与注入项 source 名同批）
    epochalTransition: '纪元跃迁', cataclysmHazard: '天灾地貌', financialContagion: '金融连环',
    theologyCult: '神权教派', regimentTactics: '军团阵战',
    incarcerationJailbreak: '刑狱越狱', bloodlineHeritage: '血脉宗法',
    engineeringBlueprint: '工程器械', dungeonHazardMesh: '地牢机关',
    ecosystemCascade: '生态级联', courtIntrigue: '宫廷内斗',
    // v2.381.0：叙述镜片的显示名。v2.326.0 落地时它是**只加了一半**的一处：
    //   SOURCES 里登记了键（narrativeLens）、注入分支里写了中文 source 名（'叙述镜片'）、
    //   VIS_NAMES 也给了名，唯独 SRC_NAME 漏了 —— 于是三处读数里都正确、
    //   只有「失败台账 / 开关两面对账面」这一路把英文键名 `narrativeLens` 直接印给用户
    //   （实测 faceAudit 里 144 行只有这 1 行 name === key）。
    //   这正是本表每一段注释都在念的同一条：显示名与 SOURCES 必须**同批登记**，
    //   否则用户唯一能看见它的地方裸露英文键名。取「叙述镜片」与注入分支的 source 字面量
    //   逐字同名（explain-v2900 的 A4 咬「不裸露英文键」、C1 咬「源表每项都有名」）。
    narrativeLens: '叙述镜片',
    // v2.524.0（OPV27-5）：窄消费引擎的「在用机制」行。与注入分支的 source 字面量逐字同名。
    narrowConsumers: '在用机制',
    // v2.567.0（引擎深度）：常驻混合索引的显示名。与 SOURCES（键）/ 注入分支 source 名 /
    //   ui/panel.js 的 VIS_NAMES **四处逐字同名**登记 —— 少一处就会出现「面板上是英文键名」或
    //   「注入项没有对应开关」这两种同形不可分辨的缺口。
    //   取名口径同 diplomacy：答「这一段是什么」——「常驻索引」明示它**只有名字与一句简报**，
    //   与「伏笔台账」「记忆」这类带内容的源划清边界。
    mixedIndex: '常驻索引',
    // v2.611.0（R286 DWR-1）：判定票的显示名。与注入分支的 source 字面量逐字同名，
    //   否则用户唯一能看见它的地方（注入日志 / 面板开关）裸露英文键名。
    //   取名口径同 diplomacy：答「这一段是什么」—— 「判定票」明示它是一次掷骰的结果，
    //   不是「难度」「检定规则」这类**会被人当成世界参数**的名字。
    outcomeDice: '判定票',
    // v2.616.0（RTL-1）：本场动态红线的显示名。缺此项 ⇒ 失败台账（SRC_NAME）会把英文键名
    //   `directorRedline` 直接写给用户看。取名口径同 genGate：答「这一段是什么」，
    //   而不是「哪个模块产的」——它进正文的是那份边界清单，不是模块名。
    directorRedline: '本场红线', realityEngine: '真实引擎'
  };
  // ── v2.91.0 O4：开关两面对账 ──────────────────────────────────────────
  /**
   * 源键 -> 该模块 settings 里的键，**显式映射**。
   *   为什么用表而不是猜：源键与模块 settings 键并非总同名（`temporalLock` ->
   *   `worldaxis_temporal_settings_v1`、`parallelEvents` -> `worldaxis_pevents_settings_v1`）。
   *   猜错的后果分两种，都不能接受：报成「模块没装载」（明明是关着的），或反过来。
   *   表里**没有**的源一律读成「不可判定」（null），不当作「已关」——
   *   六个快照源与 memory/ledger/digest 本来就没有模块级总开关（它们由 store 直供）。
   */
  const SRC_MOD_SETTING = { sceneIntent: 'worldaxis_scene_intent_settings_v1', opinion: 'worldaxis_opinion_settings_v1', life: 'worldaxis_life_settings_v1',
    intel: 'worldaxis_intel_settings_v1', org: 'worldaxis_org_settings_v1', longline: 'worldaxis_longline_settings_v1',
    causal: 'worldaxis_causal_settings_v1', world: 'worldaxis_world_settings_v1', weather: 'worldaxis_weather_settings_v1',
    difficulty: 'worldaxis_difficulty_settings_v1', shadow: 'worldaxis_shadow_settings_v1', threads: 'worldaxis_threads_settings_v1',
    affect: 'worldaxis_affect_settings_v1', bonds: 'worldaxis_bonds_settings_v1', masks: 'worldaxis_masks_settings_v1',
    temporalLock: 'worldaxis_temporal_settings_v1', temperament: 'worldaxis_temperament_settings_v1',
    fondness: 'worldaxis_fondness_settings_v1', parallelEvents: 'worldaxis_pevents_settings_v1',
    eraCycle: 'worldaxis_era_settings_v1', survival: 'worldaxis_survival_settings_v1', warrant: 'worldaxis_warrant_settings_v1',
    beastBond: 'worldaxis_beast_settings_v1', appearance: 'worldaxis_appearance_settings_v1', ladder: 'worldaxis_ladder_settings_v1',
    attireState: 'worldaxis_attire_state_settings_v1',
    sceneSlice: 'worldaxis_scene_slice_settings_v1', gauge: 'worldaxis_gauge_settings_v1', rivalry: 'worldaxis_rivalry_settings_v1',
    enigma: 'worldaxis_enigma_settings_v1', tempo: 'worldaxis_tempo_settings_v1', quota: 'worldaxis_quota_settings_v1',
    spotlight: 'worldaxis_spotlight_settings_v1', karma: 'worldaxis_karma_settings_v1', hazard: 'worldaxis_hazard_settings_v1',
    marginal: 'worldaxis_marginal_settings_v1', tolerance: 'worldaxis_tolerance_settings_v1',
    events: 'worldaxis_events_settings_v1', checkpoints: 'worldaxis_ckpt_settings_v1',
    // v2.99.0：补上 rumor 与 canon 两个**有模块级总开关却漏登记**的源。
    //   漏登记的后果不是「少一行」：`moduleEnabled` 查不到键就返回 null，于是对账面上这两个源
    //   一律落在 `unavailable`（「这个源没有模块级总开关」——而它们明明有），
    //   用户勾了模块总开关却在「开关两面一致」上看到「模块没加载」，排查方向被指错。
    //   v2.96.0 加 rumor 时 SOURCES 登记了、这张映射表漏了——**两张面必须同时增长**（同 v2.56.0 的教训）。
    rumor: 'worldaxis_rumor_settings_v1',
    canon: 'worldaxis_canon_settings_v1',
    // v2.127.0（X2）：世界编年史**确有**模块级总开关（engines/chrono.js 第 38 行
    //   `worldaxis_chrono_settings_v1`）。不登记会怎样：`moduleEnabled` 查不到键就返回 null，
    //   于是对账面上本源一律落在 `unavailable`（「没有模块级总开关」——而它明明有），
    //   用户勾了模块总开关却在「开关两面一致」上看到「模块没加载」，排查方向被指错。
    //   同一类漏登记 v2.99.0 已为 rumor/canon 各付过一次学费。
    chrono: 'worldaxis_chrono_settings_v1',

    // v2.294.0（V8 OPV8-1）：结构汇流确有模块级总开关（engines/inject-collector.js 的
    //   worldaxis_inject_collector_settings_v1）。不登记 ⇒ moduleEnabled 查不到键返回
    //   null，对账面一律落 unavailable（同 v2.99.0 rumor/canon 漏登记的教训）。
    injectCollector: 'worldaxis_inject_collector_settings_v1',
    // v2.130.0（拓展计划 A4 / C2）：两条新源**确有**模块级总开关
    //   （worldaxis_reasoning_settings_v1 / worldaxis_storytone_settings_v1）。
    //   不登记会怎样：moduleEnabled 查不到键就返回 null，于是对账面上本源一律落在
    //   unavailable（「没有模块级总开关」——而它明明有），排查方向被指错。
    reasoning: 'worldaxis_reasoning_settings_v1', storyTone: 'worldaxis_storytone_settings_v1',
    // v2.135.0（E6）：伏笔生命周期**确有**模块级总开关
    //   （engines/foreshadow.js 第 50 行 `worldaxis_foreshadow_settings_v1`）。
    //   不登记会怎样：moduleEnabled 查不到键就返回 null，于是对账面上本源一律落在
    //   unavailable（「没有模块级总开关」——而它明明有），排查方向被指错。
    //   同一类漏登记 v2.99.0 已为 rumor/canon、v2.127.0 为 chrono、v2.130.0 为
    //   reasoning/storyTone 各付过一次学费。
    foreshadow: 'worldaxis_foreshadow_settings_v1',
    // v2.141.0（F2）如实登记：以下两条**确有**模块级总开关，而 noesis 那一行是
    //   v2.140.0（F1）加源时**漏登记的存量缺口**（本版顺手补上，不新开面）——
    //   漏登记的后果不是「少一行」：`moduleEnabled` 查不到键就返回 null，于是「开关两面一致」
    //   把这两个源一律报成 `unavailable`（「这个源没有模块级总开关」——而它们明明有），
    //   用户勾了模块总开关却看到「模块没加载」，排查方向被指错。
    //   同一类漏登记 v2.99.0 已为 rumor/canon、v2.127.0 为 chrono、v2.130.0 为
    //   reasoning/storyTone、v2.135.0 为 foreshadow 各付过一次学费。
    noesis: 'worldaxis_noesis_settings_v1',
    lifeline: 'worldaxis_lifeline_settings_v1',
    // v2.142.0（F3）：视角锁**确有**模块级总开关（perspective-lock.js 的
    //   `worldaxis_perspective_settings_v1`）。不登记会怎样：`moduleEnabled` 查不到键就
    //   返回 null，于是对账面上本源一律落在 `unavailable`（「没有模块级总开关」——而它明明有），
    //   用户勾了模块总开关却看到「模块没加载」，排查方向被指错。
    //   同一类漏登记 v2.99.0 已为 rumor/canon、v2.127.0 为 chrono、v2.130.0 为 reasoning/storyTone、
    //   v2.135.0 为 foreshadow、v2.140.0（本版顺手补）为 noesis 各付过一次学费。
    // v2.518.0（故事优先纵向切片）：故事回应窗口**确有**模块级总开关
    //   （engines/story-window.js 的 REG.key = worldaxis_story_window_v1）。
    //   不登记会怎样：`moduleEnabled` 查不到键就返回 null，于是对账面上本源一律落在
    //   `unavailable`（「这个源没有模块级总开关」——而它明明有），用户勾了模块总开关
    //   却在「开关两面一致」上看到「模块没加载」，排查方向被指错。
    //   同一类漏登记已为 rumor/canon（v2.99.0）、chrono（v2.127.0）、reasoning/storyTone
    //   （v2.130.0）、foreshadow（v2.135.0）、noesis（v2.141.0）、sediment（v2.149.0）各付过一次学费。
    storyWindow: 'worldaxis_story_window_v1',
    perspective: 'worldaxis_perspective_settings_v1',
    // v2.149.0（X1）：世界沉积层**确有**模块级总开关（sediment.js 的
    //   `worldaxis_sediment_settings_v1`）。不登记会怎样：`moduleEnabled` 查不到键就返回 null，
    //   于是对账面上本源一律落在 `unavailable`（「没有模块级总开关」——而它明明有），
    //   用户勾了模块总开关却在「开关两面一致」上看到「模块没加载」，排查方向被指错。
    //   同一类漏登记已为 rumor/canon（v2.99.0）、chrono（v2.127.0）、reasoning/storyTone
    //   （v2.130.0）、foreshadow（v2.135.0）、noesis（v2.141.0 顺手补）各付过一次学费。
    sediment: 'worldaxis_sediment_settings_v1',
    // v2.151.0（RX2+RX3）：两条新源**确有**模块级总开关（offline-tick.js 的
    //   `worldaxis_offline_tick_settings_v1`、farfield.js 的 `worldaxis_farfield_settings_v1`）。
    //   不登记会怎样：`moduleEnabled` 查不到键就返回 null，于是对账面上本源一律落在
    //   `unavailable`（「没有模块级总开关」——而它明明有），用户勾了模块总开关却在
    //   「开关两面一致」上看到「模块没加载」，排查方向被指错。
    //   同一类漏登记已为 rumor/canon（v2.99.0）、chrono（v2.127.0）、reasoning/storyTone
    //   （v2.130.0）、foreshadow（v2.135.0）、noesis（v2.141.0）、sediment（v2.149.0）各付过一次学费。
    offlineTick: 'worldaxis_offline_tick_settings_v1',
    farfield: 'worldaxis_farfield_settings_v1',
    // v2.154.0（RX4）：世界联网面确有模块级总开关（world-bridge.js 的
    //   `worldaxis_world_bridge_settings_v1`）。不登记会怎样：`moduleEnabled` 查不到键就返回 null，
    //   于是对账面上本源一律落在 `unavailable`（「没有模块级总开关」——而它明明有），
    //   用户勾了模块总开关却在「开关两面一致」上看到「模块没加载」，排查方向被指错。
    //   同一类漏登记已为 rumor/canon（v2.99.0）、chrono（v2.127.0）、reasoning/storyTone
    //   （v2.130.0）、foreshadow（v2.135.0）、noesis（v2.141.0）、sediment（v2.149.0）各付过一次学费。
    worldBridge: 'worldaxis_world_bridge_settings_v1',
    // v2.165.0（TX1）：势力外交**确有**模块级总开关（diplomacy.js 的
    //   `worldaxis_diplomacy_settings_v1`）。不登记会怎样：`moduleEnabled` 查不到键就返回 null，
    //   于是对账面上本源一律落在 `unavailable`（「这个源没有模块级总开关」——而它明明有），
    //   用户勾了模块总开关却在「开关两面一致」上看到「模块没加载」，排查方向被指错。
    //   同一类漏登记已为 rumor/canon（v2.99.0）、chrono（v2.127.0）、reasoning/storyTone
    //   （v2.130.0）、foreshadow（v2.135.0）、noesis（v2.141.0）、sediment（v2.149.0）各付过一次学费。
    diplomacy: 'worldaxis_diplomacy_settings_v1',
    agency: 'worldaxis_agency_settings_v1',
    freight: 'worldaxis_freight_settings_v1', storyChoice: 'worldaxis_story_choice_settings_v1', commission: 'worldaxis_commission_settings_v1', investigation: 'worldaxis_investigation_settings_v1', aftermath: 'worldaxis_aftermath_settings_v1',
    operations: 'worldaxis_operations_settings_v1',
    // v2.189.0（缝 A1/B1+B2）：两条新源**都有**模块级总开关（beat-report.js / gen-gate.js
    //   的 `worldaxis_beat_report_settings_v1` / `worldaxis_gen_gate_settings_v1`）。
    //   不登记会怎样：`moduleEnabled` 查不到键就返回 null，于是对账面上本源落在 `unavailable`
    //   （「没有模块级总开关」——而它明明有），用户勾了模块总开关却在「开关两面一致」上看到
    //   「模块没加载」，排查方向被指错。同一类漏登记已为 rumor/canon（v2.99.0）、chrono
    //   （v2.127.0）、reasoning/storyTone（v2.130.0）、foreshadow（v2.135.0）、noesis（v2.141.0）、
    //   sediment（v2.149.0）、worldBridge（v2.154.0）、diplomacy（v2.165.0）各付过一次学费。
    beatReport: 'worldaxis_beat_report_settings_v1',
    storylineAdvance: 'worldaxis_storyline_advance_settings_v1',
    realityEngine: 'worldaxis_reality_engine_settings_v1',
    worldChanges: 'worldaxis_world_changes_settings_v1',
    beatLedger: 'worldaxis_beat_ledger_settings_v1', family: 'worldaxis_family_settings_v1',
    research: 'worldaxis_research_settings_v1', opportunity: 'worldaxis_opportunity_settings_v1',
    // ⚠ genGate 例外：它的**数据键是第二把**（`worldaxis_gen_gate_data_v1`，名单与闸门账），
    //   这里登记的是它的**设置键**（同注册表 `__REG.key`）—— 两把键各司其职，
    //   拿数据键当模块总开关读会永远读到「未设」而判成 unavailable。
    genGate: 'worldaxis_gen_gate_settings_v1',
    // v2.228.0(拓展 N10):历史留存**确有**模块级总开关(同注册表 __REG.key)。
    //   不登记会怎样:moduleEnabled 查不到键就返回 null,于是对账面上
    //   本源一律落在 unavailable(「没有模块级总开关」——而它明明有)。
    // v2.230.0（拓展 N12）：六条新源**确有**模块级总开关（同注册表 __REG.key）。
    elsewhere: 'worldaxis_elsewhere_settings_v1',
    livingWorld: 'worldaxis_living_world_settings_v1',
    geoTracker: 'worldaxis_geo_tracker_settings_v1',
    healthPreflight: 'worldaxis_health_preflight_settings_v1',
    antiOmniscience: 'worldaxis_anti_omniscience_settings_v1',
    personaAnchor: 'worldaxis_persona_anchor_settings_v1',
    // v2.250.0（拓展）：四条新源**确有**模块级总开关（同注册表 __REG.key）。
    //   不登记会怎样：moduleEnabled 查不到键就返回 null，于是对账面上本源一律落在
    //   unavailable（「没有模块级总开关」——而它明明有），排查方向被指错。
    genTiming: 'worldaxis_gen_timing_settings_v1',
    oneShotMod: 'worldaxis_one_shot_mod_settings_v1',
    moodGlide: 'worldaxis_mood_glide_settings_v1',
    outputGuard: 'worldaxis_output_guard_settings_v1',
    vitals: 'worldaxis_vitals_settings_v1',
    coordinate: 'worldaxis_coordinate_settings_v1',
    dream: 'worldaxis_dream_settings_v1',
    backstageTone: 'worldaxis_backstage_tone_settings_v1',
    // v2.230.0（拓展 N12 续批）：三条新源**确有**模块级总开关（同注册表 __REG.key）。
    //   不登记会怎样：moduleEnabled 查不到键就返回 null，于是对账面上本源一律落在
    //   unavailable（「没有模块级总开关」——而它明明有），排查方向被指错。
    //   同一类漏登记已为 rumor/canon（v2.99.0）、chrono（v2.127.0）、reasoning/storyTone
    //   （v2.130.0）、foreshadow（v2.135.0）、noesis（v2.141.0）、sediment（v2.149.0）各付过一次学费。
    floorSnapshot: 'worldaxis_floor_snapshot_settings_v1',
    memoryTiers: 'worldaxis_memory_tiers_settings_v1',
    lingqi: 'worldaxis_lingqi_settings_v1',
    // v2.231.0（拓展 EXP-4）：探索与地理发现**确有**模块级总开关（同注册表 __REG.key）。
    //   不登记会怎样：`moduleEnabled` 查不到键就返回 null，于是对账面上本源一律落在
    //   `unavailable`（「没有模块级总开关」——而它明明有），用户勾了模块总开关却在
    //   「开关两面一致」上看到「模块没加载」，排查方向被指错。
    //   同一类漏登记已为 rumor/canon（v2.99.0）、chrono（v2.127.0）、reasoning/storyTone
    //   （v2.130.0）、foreshadow（v2.135.0）、noesis（v2.141.0）、sediment（v2.149.0）各付过一次学费。
    survey: 'worldaxis_survey_settings_v1',
    // v2.231.0（拓展 EXP-5）：对抗场景的模块级总开关键。不登记 ⇒ moduleEnabled 返回 null，
    //   用户勾了模块总开关却在「开关两面一致」上看到「模块没加载」，排查方向被指错。
    contest: 'worldaxis_contest_settings_v1',
    ruling: 'worldaxis_ruling_settings_v1',
    // v2.231.0（拓展 EXP-7）：公共活动的模块级总开关键。不登记 ⇒ moduleEnabled
    //   返回 null，用户勾了模块总开关却在「开关两面一致」上看到「模块没加载」，
    //   排查方向被指错。
    activity: 'worldaxis_activity_settings_v1',
    // v2.360.0: V19 模块设置映射表
    covertEspionage: 'worldaxis_covert_espionage_settings_v1',
    epidemicContagion: 'worldaxis_epidemic_contagion_settings_v1',
    surgicalTriage: 'worldaxis_surgical_triage_settings_v1',
    maritimeNavigation: 'worldaxis_maritime_navigation_settings_v1',
    blackmarketUsury: 'worldaxis_blackmarket_usury_settings_v1',
    stealthInfiltration: 'worldaxis_stealth_infiltration_settings_v1',
    alchemyToxicology: 'worldaxis_alchemy_toxicology_settings_v1',
    covenantSanction: 'worldaxis_covenant_sanction_settings_v1',
        // v2.380.0 (V21 OPV21-2): V20 三源 + V21 八源的模块设置键。
    //   与 SOURCES / 默认值 / VIS_NAMES / 注入分支**同批**登记（第五处）。
    //   缺在本表里的后果不是「少一行字」：注入页的模块总开关读成「不可判定」，
    //   玩家关不掉这个源 —— 与 v2.38.0 的 echoes「开关点了零效果」同一类缺陷。
    epochalTransition: 'worldaxis_epochal_transition_settings_v1',
    cataclysmHazard: 'worldaxis_cataclysm_hazard_settings_v1',
    financialContagion: 'worldaxis_financial_contagion_settings_v1',
    theologyCult: 'worldaxis_theology_cult_settings_v1',
    regimentTactics: 'worldaxis_regiment_tactics_settings_v1',
    incarcerationJailbreak: 'worldaxis_incarceration_jailbreak_settings_v1',
    bloodlineHeritage: 'worldaxis_bloodline_heritage_settings_v1',
    engineeringBlueprint: 'worldaxis_engineering_blueprint_settings_v1',
    dungeonHazardMesh: 'worldaxis_dungeon_hazard_mesh_settings_v1',
    ecosystemCascade: 'worldaxis_ecosystem_cascade_settings_v1',
    courtIntrigue: 'worldaxis_court_intrigue_settings_v1',
humanRealism: 'worldaxis_human_realism_settings_v1',
    bodyAnatomy: 'worldaxis_body_anatomy_settings_v1',
  };
  /**
   * 模块级总开关三态读：true（明确开着）/ false（明确关着）/ null（不可判定）。
   *   口径与「缺席降级可见」同源：**读不到就说读不到**，绝不把不确定说成已关——
   *   那样用户会把「我明明勾了」看成 bug，而实际只是这里没有模块级开关。
   */
  function moduleEnabled(k) {
    const key = SRC_MOD_SETTING[k];
    if (!key) return null;
    // 登记项的真源是 `__settingsRegs`（模块装载时自己登记的，含它**声明的** def）。
    //   首版曾用 `{ key: key, def: {} }` 临时造一个登记项去读——那是错的：
    //   settingsBus 按传入的 def 补子键，def 里没有 enabled 就补不出来，
    //   于是「默认关闭」的模块被答成「不可判定」。实测同一环境下 life/intel 读成
    //   unavailable 而 longline 读成 false，正是这个错法留下的三种答案。
    let reg = null;
    try {
      const list = WA.__settingsRegs || [];
      for (let i = 0; i < list.length; i++) { if (list[i] && list[i].key === key) { reg = list[i]; break; } }
    } catch (e) { reg = null; }
    if (!reg) return null;   // 该键没登记 ⇒ 老实说不知道，不猜
    try {
      const all = WA.settingsBus.read(reg) || {};
      return (typeof all.enabled === 'boolean') ? all.enabled : null;
    } catch (e) { return null; }
  }
  // ── v2.90.0 O3：每轮执行解释 ──────────────────────────────────────────
  /**
   * 源决策归因（v2.90.0 O3）。
   *   它治的病：**“这个源为什么没进正文”在旧账上答不出**。
   *   逐段守卫写的是 `if (vis.xx && WA.xx)`，判不过就直接跳过——
   *   于是“可见性关了”“模块没启用”“本轮真没内容”“构建出错了”四种
   *   截然不同的局面，在存档上长得一模一样（都是“没出现在正文里”）。
   *   为何**事后**归因而不逐条记账：v2.56.0 的真缺陷正是“加了分支忘了登记”——
   *   记账点长在分支上，加分支的人必忘；后置归因只认源表，新增源不需要谁记得去补一行。
   *   四态不合并：landed / visibility-off / module-absent / failed / no-content。
   *   快照类源（clock/pulse/background/people/currents/echoes）合成一个
   *   `世界状态` 块，**块内逐段不细分**——这是如实标注，
   *   不是隐瞒：拿不到的粒度不假装拿到（诊断面同口径）。
   */
  const SNAP_SOURCES = ['clock', 'pulse', 'background', 'people', 'currents', 'echoes'];
  function sourceDecisions(vis, landedNames, failNames, budgetBySource) {
    const landedSet = landedNames || [];
    const fails = failNames || {};
    const budget = budgetBySource || null;   // v2.122.0 P2：按源归拢的预算去向（null = 本轮未受预算裁决）。
    const stateSnap = landedSet.indexOf('世界状态') >= 0;
    return SOURCES.map(function (k) {
      const name = SRC_NAME[k] || k;
      const isSnap = SNAP_SOURCES.indexOf(k) >= 0;
      let st;
      if (!isSnap && landedSet.indexOf(name) >= 0) st = 'landed';
      else if (isSnap && stateSnap && !(vis && vis[k] === false)) st = 'landed-in-state';
      else if (vis && vis[k] === false) st = 'visibility-off';
      else if (!WA[k]) st = 'module-absent';
      else if (moduleEnabled(k) === false) st = 'module-off';
      else if (fails[name]) st = 'failed';
      else st = 'no-content';
      return { key: k, name: name, state: st, budgetOutcome: (budget && budget[name]) || null };
    });
  }
  /**
   * 每轮执行解释（v2.90.0 O3，原料 = A5 未覆盖项“每轮执行解释 / 玩家与全知诊断分离”）。
   *   两面**分列**，不是同一份数据的两种排版：
   *     · player      ：只报“进了什么”与“还有几项没进”——**不报未落地项的名字与归因码**。
   *                      名字会暗示尚未揭示的剧情线（机制层剧透），故留给全知面。
   *     · omniscient ：逐源列名 + 归因码 + 候选项去向账（trace）与预算/成本读数，供制作者定位。
   *   纯读：只读 `store.lastInjection`，不跑引擎、不改存档、不向上下文注入（A5 约束）。
   *   轮次坐标：传入的 round 与现场不符时**照实拒答**，不把上一轮的当成这一轮。
   */
  function explain(round) {
    const li = (function () { try { return WA.store.get().lastInjection || null; } catch (e) { return null; } })();
    if (!li) return { ok: false, reason: 'no-rotation' };
    const have = (typeof li.round === 'number') ? li.round : null;
    const want = (typeof round === 'number' && isFinite(round)) ? round : null;
    if (want !== null && want !== have) return { ok: false, reason: 'round-not-recorded', want: want, have: have };
    const dec = Array.isArray(li.decisions) ? li.decisions : [];
    const hit = dec.filter(function (x) { return x.state === 'landed'; });
    const inState = dec.filter(function (x) { return x.state === 'landed-in-state'; });
    const missed = dec.filter(function (x) { return x.state !== 'landed' && x.state !== 'landed-in-state'; });
    const names = hit.map(function (x) { return x.name; });
    if (inState.length) names.unshift('世界状态');
    const b = li.budget || null, cst = (b && b.cost) || null;
    return {
      ok: true, round: have, recordedAt: li.at || 0,
      player: {
        landed: names,
        missedCount: missed.length,
        summary: names.length
          ? ('本轮进正文 ' + names.join('、') + '（共 ' + names.length + ' 项）')
          : '本轮没有任何源进入正文',
        note: missed.length
          ? ('另有 ' + missed.length + ' 项本轮未进入正文；逐项原因属制作者视图（全知面）')
          : '本轮候选项全部进入正文'
      },
      omniscient: {
        round: have, at: li.at || 0, injected: !!li.injected,
        candidates: dec.length, landedCount: hit.length + inState.length, missedCount: missed.length,
        decisions: dec.slice(),
        trace: Array.isArray(li.trace) ? li.trace.slice() : null,
        traceSummary: li.traceSummary || null,
        main: { len: li.len | 0, count: (typeof li.mainCount === 'number') ? li.mainCount : null,
          sources: Array.isArray(li.sources) ? li.sources.slice() : [] },
        budget: b ? { used: b.used, cap: b.cap, overBudget: !!b.overBudget,
          folded: (b.folded || []).length, dropped: (b.dropped || []).length,
          // v2.122.0 P2：折叠 / 丢弃逐项明细（计数答「挤掉几条」，明细答「谁挤的、裁决时还剩多少」）。
          //   恒等式：remainAt + ΣblockedBy.tokens = cap（pinned 保底可把余量挤成负数，照实）。
          foldedDetail: (b.folded || []).slice(), droppedDetail: (b.dropped || []).slice(),
          // v2.122.0 P2 自纠：**块级出口**。`decisions` 的每一行对应 `SOURCES` 里的**一个源键**，
          //   而注入面里还有不在源表内的**块名**——「世界状态」是六个快照源合成的一块
          //   （`items.push({ source: '世界状态' })`，见 applyInjections），它恰好是 pinned 里最常被
          //   折叠的那一个。本版首跑专锁时实测：预算账里躺着 2 条「世界状态」折叠，
          //   而 `decisions` 上**没有一行**能挂它（块名无对应源键）⇒ 最要紧的那条折叠
          //   在解释面上凭空消失。修法不是往 `decisions` 里塞行（那会破坏宽度判据），
          //   而是把**挂不上源键的记录**单列一处如实报出：按源提问的路走不通，就走块级的路。
          //   纯计算视图（只过滤已落盘的事实），不新增落盘字段、不改任何裁决。
          unmappedDetail: (function () {
            const names = {};
            dec.forEach(function (x) { names[x.name] = true; });
            const pick = function (arr, kind) {
              return (arr || []).filter(function (r) { return !names[r.source]; })
                .map(function (r) {
                  const o = { kind: kind, source: r.source, reason: r.reason || null, remainAt: r.remainAt, blockedBy: (r.blockedBy || []).slice() };
                  if (kind === 'folded') { o.from = r.from; o.to = r.to; } else { o.tokens = r.tokens; }
                  return o;
                });
            };
            return pick(b.folded, 'folded').concat(pick(b.dropped, 'dropped'));
          })() } : null,
        cost: cst ? { totalMs: cst.totalMs, measured: cst.measured, subTick: cst.subTick, slowest: cst.slowest } : null,
        // v2.123.0 P3：局部重算账（本轮真算了哪些源 / 跳过了哪些源 / 世界改了什么键）。
        //   整份照抄落盘快照，本处不做任何再计算（解释面与存档同一批事实）。
        recalc: li.recalc || null
      }
    };
  }
  /**
   * 失败台账：源显示名 -> { count, lastMsg, lastAt }。
   *   与「源产出空串」分开记 —— 空串是「这一轮没什么可说」（正常），
   *   抛异常是「这一块的数据坏了」（要看）。两者混记就再也答不出
   *   「世界状态为什么没进正文」到底是没内容还是坏了。
   */
  const engineFailures = {};
  /**
   * v2.297.0（V11 OPV11-1）：快照故障段的**上次观测计数**（段名 -> count）。
   *   用途只有一个：把 engineFailures 的累计计数差分成「本轮坏没坏」。
   *   为什么不并进 engineFailures：那是跨轮真源，被诊断面与面板读取；
   *   往里塞一个「上次读数」会把真源变成状态机，读它的地方都得跟着改。
   *   本表是本模块私有的观测游标，不导出、不进存档、不影响注入。
   */
  const __snapFailSeen = {};
  /**
   * v2.88.0 O1：引擎源耗时台账（显示名 -> { ms, n }，**只记本轮**，每轮注入链开头清零）。
   *   为什么要 n（调用次数）：墙体时钟只精到 1ms，单次构建常常量到 0；此时 0ms 是
   *   **低于计时精度**，不是「不花时间」。只报 ms 的话，「一次都没量到」与「量到了但很快」
   *   在账上长得一模一样。
   */
  const engineCost = {};
  // v2.148.0（RP1）：上一轮的事务累计数——「事务落盘」源靠它判「本轮是否有新读数」，
  //   而不是拿上一轮的 ms 当这一轮的花费（那是把历史记成现场）。
  let __lastTxCount = null;
  function noteCost(ns, ms) {
    const name = SRC_NAME[ns] || ns;
    const rec = engineCost[name] || (engineCost[name] = { ms: 0, n: 0 });
    rec.n++;
    rec.ms = Math.round((rec.ms + ((typeof ms === 'number' && isFinite(ms) && ms > 0) ? ms : 0)) * 100) / 100;
  }
  function resetCost() { Object.keys(engineCost).forEach(function (k) { delete engineCost[k]; }); }
  /** 耗时台账只读副本（plan 与 visibilityStat 两处共用同一份实现） */
  function costStat() {
    const out = {};
    Object.keys(engineCost).forEach(function (k) { out[k] = { ms: engineCost[k].ms, n: engineCost[k].n }; });
    return out;
  }
  // ══════════════════ v2.123.0 P3：局部重算观测的「脏键」真源 ══════════════════
  /**
   * 本轮**世界变脏的顶层键**（只读观测，进程态，不落盘、不改世界）。
   *
   * 为什么需要它：`incrementalCost()` 只回答「这轮真算了哪些源 / 跳过了哪些源」，
   *   而「为什么重算」需要一个**真事实**去挂 —— 计划书点名的现场是「改一条人物之后」。
   *   本函数用**键级指纹**把这个事实取出来：与上一次采样逐键比对，凡变了的进脏集。
   *
   * 三条口径（都是本仓反复付过价的那几条）：
   *   ① **不新造第二份指纹实现**：同一个字符串复用 `timeline.hashText`（`perf-trace`
   *      的 `worldRev` 同源）——两份实现迟早在边界字符上分叉。
   *   ② **世界没往前走就不重复采样**：`meta.stateRev` 未变 ⇒ 直接返回空脏集，
   *      不把每轮 68 个顶层键的序列化成本喂进它要观测的那本成本账（观测污染被观测者）。
   *   ③ **观测自身的产物不算世界变脏**：`meta`（步进 / 写入序号）与 `lastInjection`
   *      （上一轮的注入快照）逐键跳过 —— 它们每轮必变，收进来会让脏集恒为全集。
   *
   * 首轮采样如实报 `first`（没有前值可比 ⇒ 脏集为空），**不假装「什么都没改」**：
   *   两种局面由 `kind` 分列。键被删掉也算变化（以 `-key` 形式报出）。
   */
  let __keyFp = null;        // 上一次采样的键 -> 指纹
  let __keyRev = null;       // 上一次采样时的世界步进
  function worldDirtyKeys() {
    const st = (function () { try { return WA.store.get(); } catch (e) { return null; } })();
    if (!st || !st.meta) return { keys: [], kind: 'no-state', rev: null };
    const rev = (typeof st.meta.stateRev === 'number') ? st.meta.stateRev : null;
    if (rev !== null && __keyRev === rev && __keyFp) return { keys: [], kind: 'unchanged-rev', rev: rev };
    const hash = (function () { try { return (WA.timeline && WA.timeline.hashText) || null; } catch (e) { return null; } })();
    const fp = {}, prev = __keyFp;
    const SKIP = { meta: 1, lastInjection: 1 };
    Object.keys(st).forEach(function (k) {
      if (SKIP[k]) return;
      const s = (function () { try { return JSON.stringify(st[k] === undefined ? null : st[k]); } catch (e) { return 'na'; } })();
      fp[k] = hash ? hash(s) : s;
    });
    const keys = [];
    if (prev) {
      Object.keys(fp).forEach(function (k) {
        if (!Object.prototype.hasOwnProperty.call(prev, k) || prev[k] !== fp[k]) keys.push(k);
      });
      Object.keys(prev).forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(fp, k)) keys.push('-' + k); });
    }
    __keyFp = fp;
    if (rev !== null) __keyRev = rev;
    return { keys: keys.sort(), kind: prev ? 'diffed' : 'first', rev: rev };
  }
  function noteEngineFailure(ns, err) {
    const name = SRC_NAME[ns] || ns;
    const rec = engineFailures[name] || (engineFailures[name] = { count: 0, lastMsg: '', lastAt: 0 });
    rec.count++;
    rec.lastMsg = String((err && err.message) || err || '').slice(0, 160);
    rec.lastAt = clockWall();
    try { if (WA.log) WA.log('warn', '注入源构建失败（只丢该源）: ' + name + ' :: ' + rec.lastMsg); } catch (e) {}
    return rec;
  }
  function engineFailuresView() {
    const out = {};
    Object.keys(engineFailures).forEach(function (k) {
      out[k] = { count: engineFailures[k].count, lastMsg: engineFailures[k].lastMsg, lastAt: engineFailures[k].lastAt };
    });
    return out;
  }
  function appointmentSpeaker() {
    const ctx = WA.compat?.context?.();
    return ctx && ctx.groupId == null && ctx.characterId != null ? ctx.name2 : null;
  }
  function engineFailureCount() {
    return Object.keys(engineFailures).reduce(function (a, k) { return a + engineFailures[k].count; }, 0);
  }
  /**
   * 注入链的**唯一**引擎调用出口。
   *   修前：43 个调用点里 42 个裸调用 ⇒ 任一可选源抛一次就把整条链打断（实测 0/47）。
   *   现在：异常在这里被收住 ⇒ 只丢该源、其余照常注入、异常不外泄、台账留痕。
   *   返回值一律为字符串（空串表示「本块无内容或本块失败」），调用点的 `if (xx)` 照旧可用。
   */
  function engineCall(ns, fn) {
    if (!WA[ns]) return '';
    // v2.88.0 O1：**唯一的引擎调用出口也是唯一该计时的地方**——46 处调用点全在这里过，
    //   在一处落表就天然覆盖全部引擎源；换到 46 个调用点各写一遭，迟早漏一个（而漏掉的那个
    //   会以「0ms」的样子出现在账上，看不出是漏的）。
    const t0 = clockWall();
    try { return fn() || ''; }
    catch (e) { noteEngineFailure(ns, e); return ''; }
    finally { noteCost(ns, clockWall() - t0); }
  }
  WA.render = {
    /** v0.1.41: 撤销-槽位关联审计只读视图（tool-diag 消费） */
    uninjectAudit: uninjectAudit,
    SOURCES,
    /** v2.90.0 O3：每轮执行解释（玩家面 / 全知面分列）——面板与诊断各有真消费方 */
    explain: explain,
    /** v2.4.0: 可见性配置健康度只读视图（诊断消费）——undeclared 非空即「源存在但无默认值声明」 */
    visibilityStat() { return { sources: SOURCES.length, declared: Object.keys(__REG.def).length, filled: __visStat.filled, undeclared: __visStat.undeclared.slice(), lastAt: __visStat.lastAt, key: LS_KEY,
      // v2.86.0 A5：注入链失败读数（按源显示名）——与「源产出空串」分开记，
      //   否则「世界状态为什么没进正文」永远答不出是没内容还是坏了。
      engineFaults: engineFailuresView(), engineFaultTotal: engineFailureCount(),
      // v2.88.0 O1：本轮引擎源耗时（零新成员——与 engineFaults 同一条口子出，理由同 A3）。
      injectCost: costStat(), injectCostTotal: Object.keys(engineCost).reduce(function (a, k) { return a + engineCost[k].ms; }, 0),
      // v2.91.0 O4：**开关两面对账**——「可见性勾着」与「模块开着」是两套真值，
      //   此前没有任何地方把它们摆在一起。逐源三态：on（两面都通）/ vis-off（用户关的）/
      //   mod-off（勾了也无效：模块被关）/ unavailable（该源没有模块级开关，不假装知道）。
      //   代价实测：勾着 longline 却关掉模块，产物里一个字都没有，而报账说「本轮无内容」——
      //   用户会去改世界内容，改不动，因为**根本没调用**它。
      faceAudit: (function () {
        const vis = loadVis();   // 走**唯一**读入口：再读一遍配置就等于第二份实现
        return SOURCES.map(function (k) {
        const mod = moduleEnabled(k);
        const visOn = vis[k] !== false;
        let face = 'on';
        if (!visOn) face = 'vis-off';
        else if (mod === false) face = 'mod-off';
        else if (mod === null) face = 'unavailable';
        return { key: k, name: SRC_NAME[k] || k, face: face, visibility: visOn, moduleEnabled: mod,
          note: face === 'mod-off' ? '可见性勾着也无效：模块总开关关着' : (face === 'unavailable' ? '该源无模块级总开关（由 store 直供）' : '') };
        });
      })() }; },
    /**
     * X7（v2.128.0）：**题材生成差异对照**（B7 收口 · render 侧的取数口）。
     *   `theme.contrast()` 只答模块级的结构 diff（源表住在本文件，theme 不该反向依赖它）。
     *   本口把模块 diff **投影到注入面**，答出计划书要的那句话：
     *   「题材 A 注入了 X 源而 B 没有」。
     *
     *   归属走**两跳既有真源**，不新造映射表：
     *     源键 --`SRC_MOD_SETTING`（v2.91.0 O4 建的显式映射）--> 模块 settings 键
     *          --`WA.__settingsRegs[].module`（模块装载时自登记）--> 模块名
     *   两跳都有真源，故归属是可核对的；任一跳缺失则如实报 `unmapped`，**不硬归一个模块**
     *   （硬归会让「源没进注入面」被说成「某个模块没进」——指错排查方向，v2.99.0 付过学费）。
     *
     *   反判据的读数形态：模块级与源级**两侧都一致**才记 `identical:true`。两题材装出来
     *   逐源一样 ⇒ 题材对注入面无影响 ⇒ 红（题材是摆设，而这在没做对照时看不出来）。
     *
     *   纯只读：不跑注入链、不改题材、不写存档（与 `theme.preview`/`theme.contrast` 同规）。
     */
    themeContrast(a, b) {
      if (!WA.theme || typeof WA.theme.contrast !== 'function') return { ok: false, reason: 'theme-absent' };
      const c = (function () { try { return WA.theme.contrast(a, b); } catch (e) { return { ok: false, reason: 'contrast-thrown', error: String(e && (e.message || e)) }; } })();
      if (!c || !c.ok) return c || { ok: false, reason: 'contrast-failed' };
      const regs = WA.__settingsRegs || [];
      const modOf = function (key) {
        const sk = SRC_MOD_SETTING[key];
        if (!sk) return null;
        for (let i = 0; i < regs.length; i++) { if (regs[i] && regs[i].key === sk) return regs[i].module || null; }
        return null;
      };
      const unmapped = [];
      const attribute = {};        // 源键 -> 模块名（null 记入 unmapped），一次算好
      SOURCES.forEach(function (k) {
        const m = modOf(k);
        attribute[k] = m;
        if (!m) unmapped.push(k);
      });
      const pick = function (mods) { return SOURCES.filter(function (k) { return attribute[k] && mods.indexOf(attribute[k]) >= 0; }); };
      const sa = pick(c.a.modules), sb = pick(c.b.modules);
      const addedSources = sb.filter(function (k) { return sa.indexOf(k) < 0; });
      const removedSources = sa.filter(function (k) { return sb.indexOf(k) < 0; });
      const identical = c.identical === true && addedSources.length === 0 && removedSources.length === 0;
      return { ok: true, identical: identical,
        a: { themes: c.a.themes.slice(), modules: c.a.modules.slice(), sources: sa.slice(), moduleCount: c.a.count, sourceCount: sa.length, chars: c.a.chars },
        b: { themes: c.b.themes.slice(), modules: c.b.modules.slice(), sources: sb.slice(), moduleCount: c.b.count, sourceCount: sb.length, chars: c.b.chars },
        addedModules: c.added.slice(), removedModules: c.removed.slice(),
        addedSources: addedSources.slice(), removedSources: removedSources.slice(),
        commonSources: sa.filter(function (k) { return sb.indexOf(k) >= 0; }).slice(),
        deltaChars: c.deltaChars,
        // 覆盖诚实：本对照只对**有模块归属**的源答话，剩下的如实列出（不假装全都能投影）。
        coverage: { sources: SOURCES.length, mapped: SOURCES.length - unmapped.length, unmapped: unmapped.slice() },
        note: identical
          ? '两题材在模块与源两层都完全一致 —— 题材对注入面无影响（若两者本应不同，这就是缺陷）。'
          : '源级投影只覆盖有模块归属的源；`coverage.unmapped` 里的源不参与对照（如实列出，不硬归）。',
        // v2.128.0（X7 自纠）：**给读者的一句读数**。此前面板拿 `addedSources/removedSources`
        //   自己拼句子，于是遇到「源级增删为空、模块级却有差异」的情形时显示
        //   「新增源 无；移除源 无」而 `identical:false` —— 看起来像「有差异但差异是空的」。
        //   实情是：题材增删的那几个模块（blackbox / trends / economy / enemy / regional）
        //   走的是非模块级注入源，本就没有源归属。读数由**模块级**承重并明说差异落在哪一层。
        readout: identical ? '两侧在模块与源两层都一致'
          : (addedSources.length || removedSources.length
            ? '新增源 ' + (addedSources.join('、') || '无') + '；移除源 ' + (removedSources.join('、') || '无')
            : '差异在**模块层**：新增模块 ' + (c.added.join('、') || '无') + '；移除模块 '
              + (c.removed.join('、') || '无') + '（这几个模块的注入不经源表，故源级增删为空）'),
        contrastOnly: true };
    },
    getVisibility() { return loadVis(); },
    setVisibility(k, on) { const v = loadVis(); v[k] = !!on; WA.settingsBus.save(__REG, v); },
    /**
     * v2.260.0（V6 OPV6-5）：**可见性缺省 vs 启用面**的对账面（只读）。
     *   它治的病：`worldaxis_inject_visibility_v1` 可以**整键不落盘**（实测 `null`），
     *   于是 107 个源全走 `__REG.def` 的出厂缺省 —— 玩家从没配过、也没看过，却事实上
     *   有一批源默认关着。这时「引擎开着、内容不注入」与「引擎压根关着」在现场长得一样，
     *   玩家只会觉得「世界没内容」。
     *
     *   三条口径（与 faceAudit **分列不合并**：那一面答「每个源此刻是哪个面」，
     *   本面答「缺省替你关了什么、那份缺省是不是真的在用」）：
     *   ① **缺省是否在用**：`configured === false` 就如实报「未配置（全走出厂缺省）」，
     *      不假装玩家配过（`filled` 是读入口的补子键计数，不是「玩家设置过」的证据）。
     *   ② **静默组合必须点名**：`def=false` 且模块总开关**开着**的源，就是「引擎在跑、
     *      内容不注入」那一类 —— 玩家最该看见的一行。**这一档不并入 faceAudit 的枚举**
     *      （那一面是四态封闭集，有全景负控制盯着），故在这里以 `silent` 单列。
     *   ③ **只报读数、不写配置**：本口一个 `save` 都不调（体检不许顺手改世界）。
     *
     * @returns {{configured, key, sources, defaultOff, silent, silentKeys, doubleOff,
     *            doubleOffKeys, noSwitch, noSwitchKeys, faces, filled, lastAt, note}}
     */
    visibilityDefault() {
      // 落盘判定走 `read()` 自己算出来的**读后来源**（v2.10.0 的 `lastRead.source`）：
      //   disk / legacy = 磁盘上真有值；default = 从未配置；default-after-failure = 有值但读不出来。
      //   ⚠ 实施期首版写成「读一遍 read() 再看返回值是不是空对象」—— 而 read() 会
      //     `applyDefaults` 补齐**全部 107 个子键**，返回的永远是非空对象 ⇒ `configured`
      //     恒为 true，出厂态被报成「玩家配过」（最典型的「默认值伪装成用户配置」）。
      //     本仓那条判据早就有真源（readStat().sources / lastRead.source），必须用它。
      // 走 `readEx` 而不是「read() 再手工取 stats.lastRead」：后者在**本函数自己的时序上**
      //   虽然安全（read 紧跟着取值），但 `stats.lastRead` 是**全局单槽**——下方 faceAudit
      //   会经 `moduleEnabled(k)` 去读各模块设置键，那些读会把 lastRead 覆盖成别的键。
      //   实测（tools/v6probes/p_lastread_slot.js）：读完本键再读 chrono，lastRead.key 就变成
      //   chrono。任何一次「取值」与「用值」之间插入别的读取，判据就会静默读到别人的来源。
      //   `readEx` 是总线对外的**契约口**（.code 注释即「回答：我拿到的是用户配置还是兜底」），
      //   它内部 read 后立即封装来源，故抗插队（p_readex.js 实测：中间插两个别的键仍报本键）。
      let readSrc = 'default';
      try {
        const ex = (typeof WA.settingsBus.readEx === 'function')
          ? WA.settingsBus.readEx(__REG)
          : (WA.settingsBus.read(__REG), { source: 'default', key: null });
        if (ex && ex.key === LS_KEY && ex.source) readSrc = ex.source;
      } catch (e) { readSrc = 'default-after-failure'; }
      const configured = (readSrc === 'disk' || readSrc === 'legacy');
      const failed = (readSrc === 'default-after-failure');
      const def = __REG.def;
      const faces = (function () {
        try { return WA.render.visibilityStat().faceAudit || []; } catch (e) { return []; }
      })();
      const faceOf = {};
      faces.forEach(function (f) { faceOf[f.key] = f; });
      const defaultOff = [], silent = [], doubleOff = [], noSwitch = [];
      Object.keys(def).forEach(function (k) {
        if (def[k] !== false) return;
        defaultOff.push(k);
        const f = faceOf[k];
        if (!f) return;                        // def 有、源表无：那是 declaration 缺口，另一面在管
        // ⚠ `moduleEnabled` 是**三态**（true / false / null），null = 该源无模块级总开关、由
        //   store 直供（见 faceAudit 的 'unavailable' 分支）。实施期首版只写了 true/false
        //   两支，null 被静默丢掉 —— 于是 3 个默认关的源里 2 个（echoes/style）在读数里
        //   人间蒸发，读者会以为「只剩 1 个有问题」。第三态必须显式成桶。
        if (f.moduleEnabled === true) silent.push(k);
        else if (f.moduleEnabled === false) doubleOff.push(k);
        else noSwitch.push(k);
      });
      return {
        configured: configured,
        key: LS_KEY,
        sources: SOURCES.length,
        // 「缺省替你关掉的源」——玩家可读的那一句就靠这三个数
        defaultOff: defaultOff,
        silent: silent.length, silentKeys: silent.slice(),
        doubleOff: doubleOff.length, doubleOffKeys: doubleOff.slice(),
        noSwitch: noSwitch.length, noSwitchKeys: noSwitch.slice(),
        faces: faces.reduce(function (a, f) { a[f.face] = (a[f.face] || 0) + 1; return a; }, {}),
        filled: __visStat.filled, lastAt: __visStat.lastAt,
        note: !configured
          ? ('可见性从未配置过（' + LS_KEY + ' 未落盘）：' + SOURCES.length
            + ' 个源全走出厂缺省，其中 ' + defaultOff.length + ' 个默认关（'
            + defaultOff.join('、') + '）。默认关**不等于**「你用不上」，只是没替你打开'
            + (doubleOff.length
              ? '；其中 ' + doubleOff.join('、') + ' 的模块总开关也是关的（双重关，先开模块才有效）'
              : '')
            + (noSwitch.length
              ? '；' + noSwitch.join('、') + ' 无模块级总开关（由 store 直供），只能按可见性开关'
              : ''))
          : (silent.length > 0
            ? ('有 ' + silent.length + ' 个源默认关着、而它们的模块总开关是开着的（'
              + silent.join('、') + '）—— 引擎在跑，内容不会进正文')
            : null)
      };
    },

    buildWorldSnapshot() {
      const vis = loadVis(); const s = WA.store.get() || {}; const parts = [];
      // v2.86.0 A5：**每一段各自守卫**。修前六段全是裸读取，任何一段的脏行都会把
      //   整个世界状态块打成空（而这一段是注入的根：它没了，模型看到的时间/背景/人物/
      //   暗流/回声一起消失，现场只是一条英文 TypeError）。口径：坏的那段不进文本并留痕，
      //   其余段照常产出——「少一块」远好过「全没有」。
      try { if (vis.clock && s.clock && s.clock.label) parts.push('【世界时间】' + s.clock.label
        + '。按本轮实际经历推进：完整上课、训练、实验等按课表或合理时长叙述，不把数小时写成几分钟。跨过整段时用“两小时后，……”等明确过渡；只写开头、片段或并行行动，不预支或重复计算整段。'); }
      catch (e) { noteEngineFailure('clock', e); }
      try { if (vis.pulse && s.worldPulse) parts.push('【世界脉搏】压力' + s.worldPulse.pressure + '/3（' + s.worldPulse.trend + '）' + (s.worldPulse.note || '')); }
      catch (e) { noteEngineFailure('pulse', e); }
      try { if (vis.background && s.background.text) parts.push('【世界背景】' + s.background.text.slice(0, 500)); }
      catch (e) { noteEngineFailure('background', e); }
      try {
        if (vis.people) {
          const present = s.stagePresence?.activeCast || [];
          const ps = Object.values(s.people || {}).filter(p => p && present.includes(p.name) && (p.location || p.action)).slice(0, 8);
          if (ps.length) parts.push('【人物此刻】' + ps.map(p => p.name + '：' + (p.location || '?') + '，' + (p.action || '')).join('；'));
        }
      } catch (e) { noteEngineFailure('people', e); }
      try {
        if (vis.currents) {
          const pos = WA.world?.where?.('你');
          const here = pos?.arrived ? pos.place : !pos || pos.reason === 'no-journey' ? s.region?.currentPlace : '';
          const cs = (s.currents || []).filter(c => c && (['known','direct','public'].includes(c.visibility) ||
            (c.visibility === 'trace' && here && c.publicPlace === here && c.public_trace))).slice(0, 6);
          if (cs.length) parts.push('【可感知暗流】' + cs.map(c => c.visibility === 'trace' ? c.public_trace : c.title).join('；'));
        }
      } catch (e) { noteEngineFailure('currents', e); }
      // v2.38.0: 回声分支此前**完全缺失**——`echoes` 在 SOURCES 与面板开关里都有，
      //   但 buildWorldSnapshot 从无对应分支 ⇒ 复选框点了零效果（开/关产物逐字节相同），
      //   写进 state.echoes 的「已结算结果的正文触面」从不进正文（实测：回声「盐帮首领伏诛」查无）。
      //   口径与 currents 一致：obvious 给结果，subtle 只给「余波未明」的迹象，不剧透未结算内幕。
      if (vis.echoes) {
        const es = (s.echoes || []).slice(-4);
        if (es.length) parts.push('【已结算回声】' + es.map(e => e.exposure === 'obvious'
          ? ((e.refCurrent || '?') + '→' + (e.result || ''))
          : '余波未明').join('；'));
      }
      // v0.1.29: 呈现铁律只在真有状态内容时追加——此前无条件 push 导致
      // parts.length 恒真、可见性全关仍注入 221 字空壳（开关对世界状态失效）。
      // v2.297.0（V11 OPV11-1）：本分支**不再直接返回** —— 「parts 非空」只能证明
      //   「有时间戳」，不能证明「有世界内容」。三态判定统一挪到下面那段
      //   （clockSet / hasContent / faults 三判），此处仅保留 parts 的累积。
      //   这样 live / no-facts / fault / no-session / off 五个态只有一个判定真源。
      // ── v2.297.0（V11 OPV11-1）：真空态必须**如实可分**，不得静默返回空串 ──────
      // 缺口（实测）：空世界 `buildWorldSnapshot()` 返回**长度 0**。后果是两件完全不同的事
      //   在读数上完全同形：①「世界还没开局」 ②「世界已开局但一个事实都没有」
      //   ③「构建链路出了故障」。`applyInjections` 里 `if (snap)` 因此整块世界状态不产条目，
      //   而下游（预算裁决 / 覆盖率统计 / 诊断面）读到的只是一个空 —— 分不清是我没开局
      //   还是系统坏了。这与 OPV7-7 判定的 no-data/fault 同形问题是同一族，只是发生在快照层。
      //
      // 三态定义（`state` 字段是唯一判据，`__lastSnapState` 供读面断言）：
      //   · 'no-session' —— 未开局：clock 未设（source==='unset' 或 label 为空）。
      //       产出一句**明确声明**的极简骨架：零事实、零编造，只报「尚未开局」。
      //   · 'no-facts'   —— 已开局但六个取数段全空（开局了，世界还没有任何可讲的事）。
      //       同样给骨架，但标记是 no-facts 而不是 no-session —— 两者的下一步动作完全不同
      //       （前者去开局，后者去录事实），继续同形就是在骗读面。
      //   · 'off'        —— 六个源**全部**被可见性开关关掉。此时**必须**保持返回空串：
      //       这是 v0.1.29 已锁死的语义（tests/run.js「全源关闭时世界快照为空串」），
      //       开关生效优先于状态声明 —— 用户明确关掉了，系统不该拿状态声明去绕过他的开关。
      //   · 'fault'      —— 六段全抛异常。此时**不得**假装 no-facts（那就是把故障读成真空），
      //       返回带 fault 标记的骨架，并让 `snapshotState()` 报出是哪几段坏了。
      const snapVisKeys = ['clock', 'pulse', 'background', 'people', 'currents', 'echoes'];
      const visOn = snapVisKeys.filter(function (k) { return !!vis[k]; });
      if (!visOn.length) { this.__lastSnapState = 'off'; this.__lastSnapFaults = []; return ''; }
      // 本轮故障段 = engineFailures 的**计数差分**（不是读累计台账）。
      //   为什么不用累计：engineFailures 是跨轮累加的真源，读它会把「三小时前坏过一次」
      //   报成「本轮坏了」。差分才回答「这一轮坏了哪些段」，而这正是 fault 态要说的那句话。
      //   ⚠ 键名口径：noteEngineFailure 里写的是 `SRC_NAME[ns] || ns` 作键（显示名优先），
      //     这里必须**照同一条规则**取键，否则差分永远读到 undefined ⇒ fault 态永不可达
      //     （正是 V11 要治的「读数假绿」本身）。
      const failKey = function (ns) { return SRC_NAME[ns] || ns; };
      const faults = [];
      snapVisKeys.forEach(function (k) {
        if (!vis[k]) return;
        const rec = engineFailures[failKey(k)];
        if (!rec) return;
        const prev = __snapFailSeen[k] || 0;
        if (rec.count > prev) faults.push(k);
      });
      snapVisKeys.forEach(function (k) {
        const rec = engineFailures[failKey(k)];
        if (rec) __snapFailSeen[k] = rec.count;
      });
      const clockSet = (function () {
        // v2.297.0 自纠：这里**必须**自带守卫。首版把 `s.clock.label` 裸读在六段 try 之外，
        //   实测（把 clock.label 换成抛错 getter）异常直接冲出 buildWorldSnapshot ——
        //   正是本文件 v2.86.0 修过的那个病（「任何一段的脏行把整块打成空/抛出」）在新增
        //   代码里复刻了一遍。脏 clock 不得让状态判定本身抛错：读不出来就按「未开局」处理，
        //   并把它记进本轮故障段（fault 优先，读面才知道是坏了而不是没开局）。
        try {
          if (!s || !s.clock) return false;
          const src = s.clock.source;
          const label = String(s.clock.label || '').trim();
          return !!(src && src !== 'unset' && label);
        } catch (e) {
          // ⚠ 此处**不再** noteEngineFailure：上方 clock 段的 try/catch 已经按
          //   「世界时间」记过一次。重复记会让台账变成噪音（一次故障计两条），
          //   而 `tests/settle-v2860.js` [C1] 锁死的正是「单次异常 ⇒ 台账恰好 +1」。本处只补本轮故障段名，
          //   保证 fault 态能报出是 clock 坏了，而不去动计数真源。
          if (faults.indexOf('clock') < 0) faults.push('clock');
          return false;
        }
      })();
      // ── 五态判定：**唯一判定真源**（v2.297.0 三稿定稿）──────────────────
        // 口径（实测自纠两轮 + 既有语义冲突裁决的结论）：
        //   · 「在场」与「状态」是两件事，必须解耦。parts 里已经产出的行**一律不得**
        //     因为状态判定的变化而被删除 —— 那正是第二轮把「只有世界时间」判成 no-facts
        //     时做的事（把世界时间从正文挪进状态注释），结果当场撞碎
        //     `tests/settle-v2841.js` C 面「只留 clock 一个源开着时它必在场」。
        //     既有不变量说得很清楚：**只有世界时间也是有效在场**。
        //   · 故本块只决定 **state 标记与头部声明**，parts 的累积在任何分支都原样保留。
        //   优先级（高 → 低）：fault > live > no-facts > no-session。
        //     fault      —— 有段取数失败。绝不降级成 no-facts（那就是把故障读成真空）。
        //     live       —— 除世界时间外还有真内容（脉搏/背景/人物/暗流/回声）。
        //     no-facts   —— 已开局但除世界时间外一无所有。**仍保留世界时间行**，
        //                   只在头部追加「已开局但没有任何世界内容」这句下一步指引。
        //     no-session —— 连时间都没有（label 空且未开局）。零事实、零编造。
        //   ⚠ no-facts 与 live 的区别只在**头部声明**，不在正文内容 —— 这样
        //     「去开局」与「去录事实」这两句不同的指引不会退化成同一句，同时世界时间
        //     在两种状态下都真实在场（两个既有不变量同时满足，无一是被牺牲掉的）。
        const clockLine = parts.some(function (p) { return String(p).indexOf('【世界时间】') === 0; });
        const hasContent = parts.some(function (p) { return String(p).indexOf('【世界时间】') !== 0; });
        const st = faults.length ? 'fault'
          : (hasContent ? 'live' : ((clockLine || clockSet) ? 'no-facts' : 'no-session'));
        this.__lastSnapState = st;
        this.__lastSnapFaults = faults;
        // 呈现铁律：只有**真有可呈现内容**的状态之后才追加（live / no-facts）。
        //   fault 与 no-session 一律不追加：这一轮没有可呈现的世界内容，
        //   追加铁律会让读面以为有内容（v0.1.29 的教训：空壳 221 字）。
        const RULE = '〔呈现铁律〕以上状态只供你构建舞台。输出时必须全部经过 NPC 视角过滤：信息只可由 NPC 口述/信件/公告/路人议论呈现，绝不使用系统旁白；禁止输出属性面板、好感度数值、经济指标或声望分数。';
        if (st === 'live') {
          parts.push(RULE);
          return '<world_axis_state>\n' + parts.join('\n') + '\n</world_axis_state>';
        }
        const head = st === 'fault'
          ? '【世界状态·故障】本轮有 ' + faults.length + ' 段取数失败（' + faults.join('、') + '），' + (hasContent ? '其余段有内容但可能不完整' : '其余段为空') + '。这不是「世界没事」，是读面坏了。'
          : (st === 'no-facts'
            ? '【世界状态·已开局】世界已经开局，但除世界时间外没有任何世界内容——尚无人物、背景、暗流或回声可讲。'
            : '【世界状态·尚未开局】这个世界还没有开始。没有时间、没有背景、没有人物在场——不是「本轮无事」，是世界本身还没被创建。');
        return '<world_axis_state state="' + st + '"' + (faults.length ? ' faults="' + faults.join(',') + '"' : '') + '>\n'
          + head + '\n'
          + parts.join('\n')                       // ← 关键：已产出的行在所有状态下都保留
          + (parts.length ? '\n' : '')
          + (st === 'no-facts' ? RULE + '\n' : '')
          + '</world_axis_state>';
    },
    /**
     * v2.297.0（V11 OPV11-1）：快照三态与故障段的只读读数口。
     *   为什么要单独一个口：`buildWorldSnapshot()` 的返回值是**给模型看的正文**，让读面去
     *   parse 它自己的字符串就是在制造第二个真源（V11 命题里最忌讳的形态）。本口直接读
     *   构建期记下的 `__lastSnapState` / `__lastSnapFaults`，与快照同源同刻，纯只读。
     *   返回：{ state, faults, keys } —— state ∈ 'live'|'no-facts'|'no-session'|'fault'|'off'
     *   （'off' 之后若从未构建过则为 null，如实报未测而不是猜一个值）。
     */
    snapshotState() {
      return {
        state: this.__lastSnapState || null,
        faults: (this.__lastSnapFaults || []).slice(),
        keys: ['live', 'no-facts', 'no-session', 'fault', 'off']
      };
    },

    /**
     * v2.51.0（第三十六面）：叙事工艺块（render 侧的取数口）。
     *   单独成方法而不是内联在 applyInjections 里，是为了让它可被单独测量——
     *   「设置面开了、产物却是空串」这类现场，只有直接调它才分得清是哪一层的空
     *   （可见性关 / style 模块缺席 / 五轴全 off / buildBlock 抛错）。
     *   任何一层缺失都返回空串（零 token 占用），不产出半截文本。
     */
    buildStyleBlock() {
      if (!WA.style || typeof WA.style.buildBlock !== 'function') return '';
      try { return WA.style.buildBlock() || ''; }
      catch (e) { if (WA.log) WA.log('warn', '叙事工艺块构建失败', e); return ''; }
    },

    applyInjections(ctx) {
      // 宿主 setter 可同步触发切档。中途失效时，不向新档继续写槽、落主块或确认快照。
      const currentDelivery = deliveryGuard();
      const c = (() => { try { return WA.mainWin.SillyTavern.getContext(); } catch (e) { return null; } })();
      if (!c || typeof c.setExtensionPrompt !== 'function') {
        WA.log('warn', '宿主无 setExtensionPrompt，保留未投递的下一轮内容');
        return false;
      }
      const vis = loadVis();
      // v2.88.0 O1：成本账按轮清零——它记的是**本轮**注入链的引擎耗时，不是从开机累到现在。
      //   每轮清零后，注入构建花了多少时间才能与「这一轮 token 用了多少」同轴比较。
      resetCost();
      // v2.123.0 P3：**脏键采样点**必须早于成本账读取 —— 它是「这轮世界改了什么」的真事实，
      //   与本轮注入链自身写下的产物（lastInjection）无关，故不受「观测污染被观测者」影响。
      const dirtyNow = worldDirtyKeys();
      // v2.90.0 O3：本轮的**轮次坐标**。此前 lastInjection 一个轮次都没记，
      //   于是「这一轮为什么这样」连问的是哪一轮都无从确认；轮次真源只有一个（evolution.roundOf），
      //   本处跟它走，不自己数。模块缺席时为 null（如实报缺，不拿 0 冲当“第 0 轮”）。
      const roundNow = (function () {
        try { return (WA.evolution && typeof WA.evolution.roundOf === 'function') ? WA.evolution.roundOf() : null; }
        catch (e) { return null; }
      })();
      const items = [];
      const pov = SOURCES.some(k => vis[k]) && WA.perspective?.current
        ? engineCall('perspective', function () { return WA.perspective.current(); }) : null;
      const reach = pov && typeof WA.perspective.reach === 'function' ? WA.perspective.reach(pov) : null;
      const omniscient = !!(reach && reach.omniscient);
      const viewer = (reach && reach.viewer) || '';
      // Undefined is an explicitly omniscient lens; unknown viewers receive no private facts.
      const privateViewer = omniscient ? undefined : viewer || '';
      // v2.542.2：叙事脊柱 L1 ——「本幕」必须是**第一项**（它是这一场的意图，其余事实围绕它分档）。
      //   零 token 边界：开关关 / 模块缺席 / 合成失败 / 无排期 ⇒ 空串，**一项都不 push**，
      //   关闭时注入字节与 v2.541.7 逐字节一致（判据见 tests/scene-intent-v2542.js 的 A 段）。
      // v2.666.0（R367）：缝合批六件的**叙事消费点**。五段各自守卫、无驱动即零 token：
      //   ① vacancySignal 有**真源驱动**（intentBoard 的在办条目）—— 每人当前目标连续 4 轮
      //      没换 ⇒ 出轻提醒；没有看板 / 看板空 ⇒ 一项都不 push。
      //   ② 其余四段只读「本轮显式驱动记住的结果」（remember）：它们的输入分别是
      //      「上一楼协议判定」「申报的 q 清单」「本轮主题 root/need」「改变阻力状态」，
      //      都必须在**知道那些输入的那一步**驱动；注入链不去猜（猜出来的判据比没有更坏）。
      if (vis.vacancySignal && WA.vacancySignal) {
        //   驱动（读看板 + observe）刻意留在 engineCall **外面**：settle-v2860 的 A1 是静态锁，
        //   要求每个 `WA.<ns>.buildBlock(` 调用点前 70 字符内有 `engineCall(` —— 中间夹一行 observe
        //   会被判成「裸调用」。A1 的本意是「源调用必须被计时并兜错」，所以 buildBlock 仍完整走
        //   engineCall（计时/成本账一行不少）；驱动这一段自带 try/catch：读不看板、observe 抛错
        //   都只是「本轮不出提醒」，绝不把异常抛进注入链。
        let rows = [];
        try {
          const b = WA.intentBoard && typeof WA.intentBoard.board === 'function' ? WA.intentBoard.board() : null;
          if (b && b.ok && Array.isArray(b.rows)) rows = b.rows;
        } catch (e) { rows = []; }
        const vList = rows.map(function (r) { return { id: r.goalId || r.name, owner: r.name }; });
        try { WA.vacancySignal.observe(vList, { mode: vList.length ? 'multi' : 'single' }); } catch (e) { /* 空位提醒是增益，不是主链 */ }
        const vb = engineCall('vacancySignal', function () { return WA.vacancySignal.buildBlock(); });
        if (vb) items.push({ source: '空位调度', content: vb });
      }
      if (vis.protocolRepair && WA.protocolRepair) {
        const pb = engineCall('protocolRepair', function () { return WA.protocolRepair.buildBlock(); });
        if (pb) items.push({ source: '协议修复', content: pb });
      }
      if (vis.quoteEvidence && WA.quoteEvidence) {
        const qb = engineCall('quoteEvidence', function () { return WA.quoteEvidence.buildBlock(); });
        if (qb) items.push({ source: '引用证据', content: qb });
      }
      if (vis.themeCycleDedupe && WA.themeCycleDedupe) {
        const tb = engineCall('themeCycleDedupe', function () { return WA.themeCycleDedupe.buildBlock(); });
        if (tb) items.push({ source: '跨周期去重', content: tb });
      }
      if (vis.resistanceLease && WA.resistanceLease) {
        const rb = engineCall('resistanceLease', function () { return WA.resistanceLease.buildBlock(); });
        if (rb) items.push({ source: '改变阻力', content: rb });
      }
      if (vis.sceneIntent && WA.sceneIntent) {
        const si = engineCall('sceneIntent', function () { return WA.sceneIntent.buildBlock(); });
        if (si) items.push({ source: '本幕（场景意图）', content: si });
      }
      const snap = this.buildWorldSnapshot();
      if (snap) items.push({ source: '世界状态', content: snap });
      // v2.51.0（第三十六面）：叙事工艺约束作为**独立注入项**（不进世界状态块）。
      //   并入的代价是它从治理面消失：预算裁决、去向账、快照 sources 三项都只认独立项，
      //   并进去之后「工艺约束为什么没进 prompt」在 trace 里会显示成「世界状态」。
      //   另外它套进 <world_axis_state> 会与那段「呈现铁律·绝不使用系统旁白」互相矛盾
      //   （工艺约束本身就是系统口径的写作要求）。
      //   三态如实：style 模块缺席（旧加载顺序/加载失败）⇒ 不注入，不假装注入了空段。
      if (vis.style) { const stb = this.buildStyleBlock(); if (stb) items.push({ source: '叙事工艺', content: stb }); }
      // v2.619.0（V31）：上一轮的写法提示（句长/段落/对白/复读/引号/标签泄漏…）。
      //   三态如实：可见性关 / 模块缺席 / 引擎总开关关（buildBlock 返回 ''）⇒ 一项都不 push，
      //   注入字节与 v2.618.0 逐字节一致。它读的是**最后一条 AI 正文**，不改写它。
      if (vis.rxCraftBrief && WA.rxCraftBrief) { const cb = engineCall('rxCraftBrief', function () { return WA.rxCraftBrief.buildBlock({ round: roundNow, chatId: WA.store && WA.store.chatId() }); }); if (cb) items.push({ source: '上一轮的写法', content: cb }); }
      // v2.52.0：人物生活。模块或开关关闭时 buildBlock 返回空串，不注入。
      // v2.56.0: 补 `vis.life` —— 本分支只有模块总开关、没读可见性（见 SOURCES 上方注释），
      //   于是面板上这个源关掉后仍照常注入，是 v2.38.0「开关点了零效果」的原样复刻。
      //   口径与既有各源一致：**可见性关**与**模块缺席**都返回空串，两者都如实不注入。
      if (vis.life && WA.life) { const lb = engineCall('life', function () { return WA.life.buildBlock(privateViewer); }); if (lb) items.push({ source: '人物生活', content: lb }); }
      // v2.53.0：因果与情报。模块或开关关闭时 buildBlock 返回空串，不注入。
      if (vis.intel && WA.intel) { const ib = engineCall('intel', function () { return WA.intel.buildBlock(privateViewer); }); if (ib) items.push({ source: '因果与情报', content: ib }); }
      // v2.54.0：资源与组织。模块或开关关闭时 buildBlock 返回空串，不注入。
      if (vis.org && WA.org) { const ob = engineCall('org', function () { return WA.org.buildBlock(); }); if (ob) items.push({ source: '资源与组织', content: ob }); }
      // v2.55.0：长线伏笔。只报逾期欠账，且不自动回收。
      if (vis.longline && WA.longline) { const lb2 = engineCall('longline', function () { return WA.longline.buildBlock(); }); if (lb2) items.push({ source: '长线伏笔', content: lb2 }); }
      // v2.62.0：因果结算。只报**在推进中**的因果链与其待发生后果。
      //   口径与其它源一致：可见性关 / 模块缺席 / 无在途链 → 返回空串，零 token 占用。
      //   特别注意这不与「世界状态·已结算回声」重复：回声是**已经发生**的响动（正文触面），
      //   本块讲的是**尚未发生**的推进中链条——若二者同形，「预测」就会被读成「既成事实」，
      //   而那正是路线图列为最有价值的那条区分。
      if (vis.causal && WA.causal) { const cb = engineCall('causal', function () { return WA.causal.buildBlock(); }); if (cb) items.push({ source: '因果结算', content: cb }); }
      // v2.63.0：世界织体（社会生活 / 时空约束）。只报**已登记的地点、已登记的道路、
      //   未结束的共同日程**，以及**有日程证据的到场者**。
      //   口径与其它源一致：可见性关 / 模块缺席 / 三张表皆空 → 返回空串，零 token 占用。
      //   特别注意它**不与「人物生活」重复**：那块讲的是「某人打算做什么」（个体动机），
      //   本块讲的是「谁和谁真的在同一个地方」（共同在场的证据）——若二者同形，
      //   「他有事要做」就会被读成「他到了场」。
      if (vis.world && WA.world) { const wb = engineCall('world', function () { return WA.world.buildBlock(); }); if (wb) items.push({ source: '世界织体', content: wb }); }
      // v2.65.0 天气与难度。总开关关闭时 buildBlock 返回空串，零 token。
      if (vis.weather && WA.weather) { const wx = engineCall('weather', function () { return WA.weather.buildBlock(); }); if (wx) items.push({ source: '天气与物候', content: wx }); }
      if (vis.difficulty && WA.difficulty) { const df = engineCall('difficulty', function () { return WA.difficulty.buildBlock(); }); if (df) items.push({ source: '世界难度', content: df }); }
      // v2.66.0 情绪通道 / 关系六型 / 假面。总开关关闭时 buildBlock 返回空串，零 token。
      //   三块各自只讲结构（能做什么/是什么关系/演与露馅），不与「人物生活」「社交漩涡」重复。
      if (vis.affect && WA.affect) { const ab = engineCall('affect', function () { return WA.affect.buildBlock(); }); if (ab) items.push({ source: '情绪通道', content: ab }); }
      if (vis.bonds && WA.bonds) { const bb = engineCall('bonds', function () { return WA.bonds.buildBlock(); }); if (bb) items.push({ source: '关系六型', content: bb }); }
      if (vis.masks && WA.masks) { const mb2 = engineCall('masks', function () { return WA.masks.buildBlock(); }); if (mb2) items.push({ source: '假面', content: mb2 }); }
      // v2.67.0 时间锁 / 双层性格 / 好感审计 / 场外事件。总开关关闭时 buildBlock 返回空串，零 token。
      if (vis.temporalLock && WA.temporalLock) { const tb = engineCall('temporalLock', function () { return WA.temporalLock.buildBlock(); }); if (tb) items.push({ source: '时间锁', content: tb }); }
      if (vis.temperament && WA.temperament) { const tm = engineCall('temperament', function () { return WA.temperament.buildBlock(); }); if (tm) items.push({ source: '双层性格', content: tm }); }
      if (vis.fondness && WA.fondness) { const fb = engineCall('fondness', function () { return WA.fondness.buildBlock(); }); if (fb) items.push({ source: '好感审计', content: fb }); }
      if (vis.affectionNexus && WA.affectionNexus) { const ab = engineCall('affectionNexus', function () { return WA.affectionNexus.buildBlock(); }); if (ab) items.push({ source: '情感中枢', content: ab }); }
      if (vis.intimateArbiter && WA.intimateArbiter) { const ib = engineCall('intimateArbiter', function () { return WA.intimateArbiter.buildBlock(); }); if (ib) items.push({ source: '亲密生理', content: ib }); }
      if (vis.parallelEvents && WA.parallelEvents) { const pb = engineCall('parallelEvents', function () { return WA.parallelEvents.buildBlock(); }); if (pb) items.push({ source: '场外事件', content: pb }); }
      if (vis.eraCycle && WA.eraCycle) { const ec = engineCall('eraCycle', function () { return WA.eraCycle.buildBlock(); }); if (ec) items.push({ source: '资料片周期', content: ec }); }
      if (vis.survival && WA.survival) { const sv = engineCall('survival', function () { return WA.survival.buildBlock(); }); if (sv) items.push({ source: '生存三轴', content: sv }); }
      if (vis.warrant && WA.warrant) { const wr = engineCall('warrant', function () { return WA.warrant.buildBlock(); }); if (wr) items.push({ source: '通缉', content: wr }); }
      if (vis.beastBond && WA.beastBond) { const bb = engineCall('beastBond', function () { return WA.beastBond.buildBlock(); }); if (bb) items.push({ source: '驯兽', content: bb }); }
      // v2.69.0 外貌分级契约 / 原型阶梯。总开关关闭时 buildBlock 返回空串，零 token。
      if (vis.appearance && WA.appearance) { const ap = engineCall('appearance', function () { return WA.appearance.buildBlock(); }); if (ap) items.push({ source: '外貌契约', content: ap }); }
      // v2.588.0（R6）：外貌候选词进正文注面。**默认关**（__REG.def.appearanceLexicon=false）。
      //   它只给候选词，不做任何判定：词表里没有的词照样能写，词表里的词也可以一个不用。
      //   与 appearance 分支的关系：那一条答「这个角色的契约是什么」，本条答「可以怎么形容」。
      if (vis.appearanceLexicon && WA.appearanceLexicon) {
        const lx = lexiconHintBlock();
        if (lx) items.push({ source: '外貌词库', content: lx });
      }
      // v2.591.0（R266 / NAR-1）：引导弧。**只出窗口内该在场的拍**（窗口由 engines/arc-guide.js
      //   算，本处不重算）；楼层读不到 / 全出窗 / 无弧 / 总开关关 —— 四种空都返回空串，零 token。
      //   这与 beat-mask 的分工：那一条遮「还没到的」，这一条放「已经该在场的」，两者不重叠。
      if (vis.arcGuideBridge && WA.arcGuideBridge) {
        const ag = engineCall('arcGuideBridge', function () { const r = WA.arcGuideBridge.buildBlock(); return (r && r.ok && r.text) ? r.text : ''; });
        if (ag) items.push({ source: '引导弧', content: ag });
      }
            if (vis.ladder && WA.ladder) { const ld = engineCall('ladder', function () { return WA.ladder.buildBlock(); }); if (ld) items.push({ source: '原型阶梯', content: ld }); }
      // v2.583.0：穿着状态。与外貌契约紧邻——一个答「这人该写多细」，一个答「这身衣服此刻怎样」。
      //   总开关关闭/无登记时 buildBlock 返回空串，零 token。
      if (vis.attireState && WA.attireState) { const at = engineCall('attireState', function () { return WA.attireState.buildBlock(); }); if (at) items.push({ source: '穿着状态', content: at }); }
      if (vis.sceneSlice && WA.sceneSlice) { const ss = engineCall('sceneSlice', function () { return WA.sceneSlice.buildBlock(); }); if (ss) items.push({ source: '情境切片', content: ss }); }
      if (vis.gauge && WA.gauge) { const gg = engineCall('gauge', function () { return WA.gauge.buildBlock(); }); if (gg) items.push({ source: '阻尼量规', content: gg }); }
      if (vis.rivalry && WA.rivalry) { const rv = engineCall('rivalry', function () { return WA.rivalry.buildBlock(); }); if (rv) items.push({ source: '竞争焦点', content: rv }); }
      // v2.71.0 叙事纪律四件套。总开关关闭时 buildBlock 返回空串，零 token。
      if (vis.enigma && WA.enigma) { const eg = engineCall('enigma', function () { return WA.enigma.buildBlock(); }); if (eg) items.push({ source: '信息暗礁', content: eg }); }
      if (vis.tempo && WA.tempo) { const tp = engineCall('tempo', function () { return WA.tempo.buildBlock(); }); if (tp) items.push({ source: '节奏齿轮', content: tp }); }
      if (vis.quota && WA.quota) { const qt = engineCall('quota', function () { return WA.quota.buildBlock(); }); if (qt) items.push({ source: '伏笔配给', content: qt }); }
      if (vis.spotlight && WA.spotlight) { const sl = engineCall('spotlight', function () { return WA.spotlight.buildBlock(); }); if (sl) items.push({ source: '焦点分配', content: sl }); }
      // v2.72.0 叙事动力四件套。总开关关闭时 buildBlock 返回空串，零 token。
      if (vis.karma && WA.karma) { const km = engineCall('karma', function () { return WA.karma.buildBlock(); }); if (km) items.push({ source: '业力账', content: km }); }
      if (vis.hazard && WA.hazard) { const hz = engineCall('hazard', function () { return WA.hazard.buildBlock(); }); if (hz) items.push({ source: '风险账', content: hz }); }
      if (vis.marginal && WA.marginal) { const mg = engineCall('marginal', function () { return WA.marginal.buildBlock(); }); if (mg) items.push({ source: '边际折旧', content: mg }); }
      if (vis.tolerance && WA.tolerance) { const tl = engineCall('tolerance', function () { return WA.tolerance.buildBlock(); }); if (tl) items.push({ source: '手段耐受', content: tl }); }
      // v2.81.0 事件调度。总开关关闭时 buildBlock 返回空串，零 token。
      if (vis.events && WA.events) { const ev = engineCall('events', function () { return WA.events.buildBlock(); }); if (ev) items.push({ source: '事件调度', content: ev }); }
      // v2.82.0 快照与分支。本块只报「存在哪些存档」，**不报当前世界是否已保存**——
      //   列表非空 ≠ 当前进度有档，若不说清，模型会把「有存档」读成「随时能回来」。
      if (vis.checkpoints && WA.checkpoints) { const cp = engineCall('checkpoints', function () { return WA.checkpoints.buildBlock(); }); if (cp) items.push({ source: '快照与分支', content: cp }); }
      // v2.417.0（V25 柏宝书缝入批）：五个新注入源。引擎自身无 buildBlock，
      //   分支内联拼装：全部真读引擎 view()/read()/build() 的现算读数，不摆空架子。
      //   「各自总开关关 ⇒ view 等拒答/空账 ⇒ 拼出空串 ⇒ 不入 items」，零 token。
      if (vis.playerKnowledge && WA.playerKnowledge) { const pk = engineCall('playerKnowledge', function () { const v = WA.playerKnowledge.view(); if (!v || !v.count) return ''; const rows = v.rows.slice(0, 8).map(function (r) { return '· ' + r.who + (r.about ? '（' + r.about + '）' : '') + '：' + r.text; }).join('\n'); return '【角色对主角的了解】只按已记录的说话，没记的就是不知道：\n' + rows; }); if (pk) items.push({ source: '对主角了解', content: pk }); }
      if (vis.affectionDual && WA.affectionDual) { const ad = engineCall('affectionDual', function () { const v = WA.affectionDual.view(); if (!v || !v.count) return ''; const rows = v.rows.filter(function (r) { return !r.unknown; }).slice(0, 8).map(function (r) { return '· ' + r.who + '：内心' + (r.inner || '未知') + '／外在' + (r.outer || '未知'); }).join('\n'); return rows ? '【内外双轴】未知不是中性，缺的那轴别拿另一轴顶替：\n' + rows : ''; }); if (ad) items.push({ source: '内外双轴', content: ad }); }
      if (vis.lifeProfile && WA.lifeProfile) { const lp = engineCall('lifeProfile', function () { const v = WA.lifeProfile.view(); if (!v || !v.count) return ''; const rows = v.rows.slice(0, 8).map(function (r) { return '· ' + r.subject + '：' + r.text; }).join('\n'); return '【生活小档案】按人分账，不跨人合并：\n' + rows; }); if (lp) items.push({ source: '生活小档', content: lp }); }
      if (vis.suspenseLedger && WA.suspenseLedger) { const sl = engineCall('suspenseLedger', function () { const v = WA.suspenseLedger.view({ status: 'open' }); if (!v || !v.count) return ''; const rows = v.rows.slice(0, 8).map(function (r) { return '· ' + r.who + '：' + r.what + '（未销）'; }).join('\n'); return '【悬念簿】办完的事要销账，别反复提：\n' + rows; }); if (sl) items.push({ source: '悬念簿', content: sl }); }
      // v2.96.0（X3）传播与辟谣。**本块只出 fact / witness 两层**——转述与流言不进正文，
      //   否则模型会把「听说」当成既成事实写下去，而那正是本模块要防的那件事。
      //   四层全貌只在诊断的 fullView 里（作者看得见，模型看不见）。
      if (vis.rumor && WA.rumor) { const rm = engineCall('rumor', function () { return WA.rumor.buildBlock(); }); if (rm) items.push({ source: '传开的与亲眼见的', content: rm }); }
      // v2.99.0（第五十六面）原著幕目。**本块只出幕号与题名**——剧情点题名不进正文，
    //   否则模型会拿「A5 的题名」当剧本来就往下演，而那正是「提前演出后续幕」的入口。
    //   逐点全貌只在诊断的 actText 里（作者看得见，模型看不见）。
    if (vis.canon && WA.canon) { const cn = engineCall('canon', function () { return WA.canon.buildBlock(); }); if (cn) items.push({ source: '原著幕目', content: cn }); }
      // v2.117.0（计划二 B1 主体）：人物行动。
      //   本块只报**仍在进行**的行动（planned / running）——已结算的不进正文，
      //   否则模型会把「上周去过码头」读成「他现在在码头」，那是把历史当成现场。
      //   三处同批登记（v2.56.0 立的规矩），由 tests/inject-sources-v2560.js 两面锁。
      if (vis.act && WA.act) { const ac = engineCall('act', function () { return WA.act.buildBlock(); }); if (ac) items.push({ source: '人物行动', content: ac }); }
      // v2.119.0（拓展计划 ①）：人物多步计划。只报**当前那一步**与它的资源需求，
      //   不把整条计划摊开（摊开会让模型照着后续步骤往下演，把「他打算做」写成「他已经做了」）。
      //   受阻的步骤**照实报出受阻原因**——否则模型会把「卡住了」读成「正在推进」。
      if (vis.plan && WA.plan) { const pl = engineCall('plan', function () { return WA.plan.buildBlock(privateViewer); }); if (pl) items.push({ source: '人物计划', content: pl }); }
      // v2.119.0（拓展计划 ②）：关系修复。只报**未了结**的伤害与还缺什么。
      //   特别注意本块**不给数值**：修复进度不是好感分，把数字写进正文等于替角色宣告「已原谅」，
      //   而那正是本模块要防的那件事（结案与否由 close 显式决定）。
      if (vis.mend && WA.mend) { const md = engineCall('mend', function () { return WA.mend.buildBlock(); }); if (md) items.push({ source: '关系修复', content: md }); }
      // v2.119.0（拓展计划 ③）：供需循环。只报**登记过的货与它们的许可带**——
      //   没有登记过价的货不进正文（凭空报价正是本模块要防的那件事）。
      if (vis.economy && WA.economy) { const ec = engineCall('economy', function () { return WA.economy.buildBlock(); }); if (ec) items.push({ source: '供需与商路', content: ec }); }
      if (vis.stall && WA.stall) { const sb = engineCall('stall', function () { return WA.stall.buildBlock(); }); if (sb) items.push({ source: '摊位寄售', content: sb }); }
      // v2.119.0（拓展计划 ④）：组织制度。只报「谁在任、什么权限、有几项待批」——
      //   不报职位空缺的原因（那是纪事的活），也不替组织宣称制度运行良好。
      if (vis.inst && WA.inst) { const ib = engineCall('inst', function () { return WA.inst.buildBlock(); }); if (ib) items.push({ source: '组织制度', content: ib }); }
      // v2.119.0（拓展计划 ⑤）：调查卷宗。只报**在查**的案子，已定案的不进正文（定论归纪事）。
      if (vis.probe && WA.probe) { const pb = engineCall('probe', function () { return WA.probe.buildBlock(); }); if (pb) items.push({ source: '调查卷宗', content: pb }); }
      // v2.127.0（X2）：世界编年史。只报**已结算归档**里最近若干条（未结算暗流归既有 `currents` 源，
      //   两个源各答各的问题：那个答「此刻在酝酿什么」，这个答「此前发生过什么」）。
      //   显式标 hidden 的历史行由 `chrono.chronicle` 挡在表外，本块不另做一遍过滤。
      const archiveView = { excludeHorizon: !omniscient, excludePrivate: !omniscient };
      // 主观记忆候选集：显式全知不过滤（entries 为 undefined）；单人镜头只取本人持有的条目，
      //   一条都没有就返回 null，这一段不出（不拿别人的记忆填空）。
      const personalMemory = function () {
        const entries = omniscient ? undefined : engineCall('pmem', function () { return WA.pmem.recall(viewer, WA.pmem.CAP_TOTAL); });
        if (!omniscient && !(Array.isArray(entries) && entries.length)) return null;
        return { entries: entries, recent: engineCall('pmem', function () { return WA.pmem.recentText(4); }) };
      };
      if (viewer && vis.memory && WA.sceneNarrative?.encounterMemory) {
        const b = engineCall('sceneNarrative', function () { return WA.sceneNarrative.encounterMemory(viewer, vis); });
        if (b) items.push({ source: '眼前的旧事', content: b });
      }
      if (vis.chrono && WA.chrono) { const chb = engineCall('chrono', function () { return WA.chrono.buildBlock(archiveView); }); if (chb) items.push({ source: '世界编年史', content: chb }); }
      // v2.230.0（拓展 N12）：六条新注入源的分支消费点。
      //   与 SOURCES 同批登记（只加源表不加分支 = 声明了没人消费）；
      //   各处一律 engineCall 包裹 + 先判开关，缺模块时静默不出块（不抛）。
      // Dossiers and schedules are backstage inputs. Only current witnesses get a physical projection.
      if (omniscient && vis.elsewhere && WA.elsewhere) { const b = engineCall('elsewhere', () => WA.elsewhere.buildBlock()); if (b) items.push({source:'彼方档案',content:b}); }
      if (omniscient && vis.offstageQueue && WA.offstageQueue) { const b = engineCall('offstageQueue', () => WA.offstageQueue.buildBlock()); if (b) items.push({source:'退场人物',content:b}); }
      if (vis.livingWorld && WA.livingWorld) {
        const b = engineCall('livingWorld', () => WA.livingWorld.buildBlock(null, { audience: 'scene' }));
        if (b) items.push({ source: '真实世界运转', content: b });
      }
      if (vis.geoTracker && WA.geoTracker) { const gtb = engineCall('geoTracker', function () { return WA.geoTracker.buildBlock(); }); if (gtb) items.push({ source: '空间常识与位移', content: gtb }); }
      if (vis.spatialTopology && WA.spatialTopology) { const stb = engineCall('spatialTopology', function () { return WA.spatialTopology.buildBlock(); }); if (stb) items.push({ source: '分形空间拓扑', content: stb }); }
      if (vis.transitScheduler && WA.transitScheduler) { const tsb = engineCall('transitScheduler', function () { return WA.transitScheduler.buildBlock(); }); if (tsb) items.push({ source: '交通与滞留仲裁', content: tsb }); }
      if (vis.environmentalOcclusion && WA.environmentalOcclusion) { const eob = engineCall('environmentalOcclusion', function () { return WA.environmentalOcclusion.buildBlock(); }); if (eob) items.push({ source: '视听遮蔽与环境', content: eob }); }
      if (vis.spatialTrace && WA.spatialTrace) { const trb = engineCall('spatialTrace', function () { return WA.spatialTrace.buildBlock(); }); if (trb) items.push({ source: '现场痕迹残留', content: trb }); }
      if (vis.personalInventory && WA.personalInventory) { const pib = engineCall('personalInventory', function () { return WA.personalInventory.buildInventoryFeed('主角'); }); if (pib) items.push({ source: '随身行囊与财物', content: pib }); }
      if (vis.metabolismClock && WA.metabolismClock) { const mcb = engineCall('metabolismClock', function () { return WA.metabolismClock.buildVitalsFeed('主角'); }); if (mcb) items.push({ source: '生理代谢与体态', content: mcb }); }
      if (vis.healthPreflight && WA.healthPreflight) { const hpb = engineCall('healthPreflight', function () { return WA.healthPreflight.buildBlock(); }); if (hpb) items.push({ source: '系统健康与写作防线', content: hpb }); }
      if (vis.antiOmniscience && WA.antiOmniscience) { const aob = engineCall('antiOmniscience', function () { return WA.antiOmniscience.buildBlock(null, pov); }); if (aob) items.push({ source: '防全知认知视界', content: aob }); }
      if (vis.personaAnchor && WA.personaAnchor) { const pab = engineCall('personaAnchor', function () { return WA.personaAnchor.buildBlock(); }); if (pab) items.push({ source: '性格绝对锚定', content: pab }); }
      // v2.250.0（拓展）：四条新注入源的分支消费点。与 SOURCES 同批登记
      //   （只加源表不加分支 = 声明了没人消费）；一律 engineCall 包裹 + 先判开关，
      //   缺模块时静默不出块（不抛）。
      if (vis.genTiming && WA.genTiming) { const gtb = engineCall('genTiming', function () { return WA.genTiming.buildBlock(); }); if (gtb) items.push({ source: '主动的时机', content: gtb }); }
      if (vis.oneShotMod && WA.oneShotMod) { const osb = engineCall('oneShotMod', function () { return WA.oneShotMod.buildBlock(); }); if (osb) items.push({ source: '只这一轮的临时调制', content: osb }); }
      if (vis.moodGlide && WA.moodGlide) { const mgb = engineCall('moodGlide', function () { return WA.moodGlide.buildBlock(); }); if (mgb) items.push({ source: '情绪惯性', content: mgb }); }
      if (vis.outputGuard && WA.outputGuard) { const ogb = engineCall('outputGuard', function () { return WA.outputGuard.buildBlock(); }); if (ogb) items.push({ source: '别替玩家说话', content: ogb }); }
      if (vis.vitals && WA.vitals) { const vb = engineCall('vitals', function () { return WA.vitals.buildBlock(); }); if (vb) items.push({ source: '生理线', content: vb }); }
      if (vis.coordinate && WA.coordinate) { const cb = engineCall('coordinate', function () { return WA.coordinate.buildBlock(); }); if (cb) items.push({ source: '坐标台账', content: cb }); }
      if (vis.dream && WA.dream) { const db = engineCall('dream', function () { return WA.dream.buildBlock(); }); if (db) items.push({ source: '长梦', content: db }); }
      if (vis.backstageTone && WA.backstageTone) { const bt = engineCall('backstageTone', function () { return WA.backstageTone.buildBlock(); }); if (bt) items.push({ source: '幕后风物', content: bt }); }
      // v2.518.0：故事优先纵向切片。回应窗口只投影当前可见痕迹与待处理入口，
      // 不复制世界事实；选择后的真实写入仍由 world/act/investigation/storyChoice 负责。
      //   ⚠ 身份闸**不在这里**：一是本函数内 `c` 可能为 null（`c.name1` 会当场抛
      //   TypeError），二是身份与可见性本来就是窗口自己的契约（visibleTraces 与
      //   buildBlock 都会解析 viewer，解析不到就返回空串）。注入点只负责「开就调、空就不加」。
      if (vis.storyWindow && WA.storyWindow) {
        const swb = engineCall('storyWindow', function () { return WA.storyWindow.buildBlock({}); });
        if (swb) items.push({ source: '故事回应窗口', content: swb });
      }
      //   （modelink 不在此链：无 buildBlock，不进正文，故不入 SOURCES。）
      // v2.230.0（拓展 N12 续批）：三条新源的分支消费点（同批口径，缺模块静默不出块）。
      if (vis.floorSnapshot && WA.floorSnapshot) { const fs = engineCall('floorSnapshot', function () { return WA.floorSnapshot.buildBlock(); }); if (fs) items.push({ source: '楼层快照', content: fs }); }
      if (vis.memoryTiers && WA.memoryTiers) { const mt = engineCall('memoryTiers', function () { return WA.memoryTiers.buildBlock(); }); if (mt) items.push({ source: '三层记忆', content: mt }); }
      if (vis.lingqi && WA.lingqi) { const lq = engineCall('lingqi', function () { return WA.lingqi.buildBlock(); }); if (lq) items.push({ source: '玲七管家', content: lq }); }
      if (vis.region && WA.region) { const rg = engineCall('region', function () { return WA.region.buildBlock(); }); if (rg) items.push({ source: '远方', content: rg }); }
      if (vis.stage && WA.stage) { const sg = engineCall('stage', function () { return WA.stage.buildBlock(); }); if (sg) items.push({ source: '玩法进度', content: sg }); }
      // v2.119.0（拓展计划 ⑧）：多人场。只报「谁在场、到第几楼」，**不含任何凭证**。
      // v2.129.0（缝 A1）：用户锁定记忆。只报「哪条路径被谁锁着」——
      //   它是**约束**不是情报：告诉模型这些条目的现值就是事实，冲突只许写进正文，不许改条。
      if (vis.userlock && WA.userlock) { const ul = engineCall('userlock', function () { return WA.userlock.buildBlock(); }); if (ul) items.push({ source: '用户锁定', content: ul }); }
      // v2.129.0（缝 A4）：叙事节奏环。只报「当前相位 + 冷却中的手法」。
      //   相位是**位置**不是力度——故本块明写「张弛靠相位推进，不靠把每段都写得更紧」。
      if (vis.rhythmLoop && WA.rhythmLoop) { const rl = engineCall('rhythmLoop', function () { return WA.rhythmLoop.buildBlock(); }); if (rl) items.push({ source: '节奏环', content: rl }); }
      // v2.129.0（缝 A5）：意象账。报「近 N 轮这个意象用了几次」，次数是数出来的。
      if (vis.motif && WA.motif) { const mo = engineCall('motif', function () { return WA.motif.buildBlock(); }); if (mo) items.push({ source: '文体档案', content: mo }); }
      // v2.129.0（缝 A6）：信息迷雾。只报「还有几个节拍没到」的**计数**，
      //   **绝不列未到达节拍的内容**——那正是本模块要防的剧透（蓝图只在作者侧 peek）。
      if (vis.beatMask && WA.beatMask) { const bm = engineCall('beatMask', function () { return WA.beatMask.buildBlock(); }); if (bm) items.push({ source: '信息迷雾', content: bm }); }
      // v2.129.0（缝 A8）：战力锚。报已定级的区间，明写「不得机械膨胀」。
      if (vis.powerAnchor && WA.powerAnchor) { const pa = engineCall('powerAnchor', function () { return WA.powerAnchor.buildBlock(); }); if (pa) items.push({ source: '战力锚', content: pa }); }
      // v2.130.0（拓展计划 A4）：思考开销。只报「思考该多克制 + 正文不得为空」——
      //   它是**产出保底**而非情报：告诉模型写了多少思考就欠了多少正文。
      if (vis.reasoning && WA.reasoning) { const rz = engineCall('reasoning', function () { return WA.reasoning.buildBlock(); }); if (rz) items.push({ source: '思考开销', content: rz }); }
      // v2.130.0（拓展计划 C2）：剧情倾向。只报用户设过的档位及其含义（没设的不占位）——
      //   倾向是**方向不是预告**：只约束「往哪边走」，不得据此提前写出尚未发生的情节。
      if (vis.storyTone && WA.storyTone) { const stc = engineCall('storyTone', function () { return WA.storyTone.buildBlock(); }); if (stc) items.push({ source: '剧情倾向', content: stc }); }
      // v2.135.0（E6）：伏笔台账。报「埋下但尚未兑现」的伏笔，并明写两条边界：
      //   兑现只看显式标记（不做语义推断）、过期只提示不自动回收。
      //   收束与否由剧情决定 —— 它只把「答应过的事」送回上下文。
      if (vis.foreshadow && WA.foreshadow) { const fb = engineCall('foreshadow', function () { return WA.foreshadow.buildBlock(); }); if (fb) items.push({ source: '伏笔台账', content: fb }); }
      // v2.140.0（F1）：防全知闸门。只报**纪律与留痕计数**，不带任何具体秘密名 ——
      //   列出秘密名就是把未揭示剧情写进正文。本块是「只依据角色可知信息演绎」的引擎判据兜底。
      // v2.231.0（拓展 EXP-4）：探索与地理发现。**只在设了 viewer 时才有内容** ——
      //   未设观察者时 buildBlock 返回空串（不产全知版地图，这是本源的防泄露闸）。
      if (vis.survey && WA.survey) { const sv = engineCall('survey', function () { return WA.survey.buildBlock(privateViewer); }); if (sv) items.push({ source: '探索与地理发现', content: sv }); }
      // v2.231.0（拓展 EXP-5）：对抗场景。**只在设了 viewer 且他真参与过时才有内容** ——
      //   这是本源的防泄露闸：绝不产出「别人在打什么」的全知版战报。
      if (vis.contest && WA.contest) { const cs = engineCall('contest', function () { return WA.contest.buildBlock(); }); if (cs) items.push({ source: '对抗场景', content: cs }); }
      if (vis.ruling && WA.ruling) { const rg = engineCall('ruling', function () { return WA.ruling.buildBlock(); }); if (rg) items.push({ source: '案件裁决', content: rg }); }
      // v2.231.0（拓展 EXP-7）：公共活动。**只在设了 viewer 且他真报过名时才有内容** ——
      //   这是本源的防泄露闸：绝不产出「别人办什么活动、谁缺席」的全知版名单。
      if (vis.activity && WA.activity) { const ac = engineCall('activity', function () { return WA.activity.buildBlock(); }); if (ac) items.push({ source: '公共活动', content: ac }); }
      if (vis.noesis && WA.noesis) { const no = engineCall('noesis', function () { return WA.noesis.buildBlock(); }); if (no) items.push({ source: '知情边界', content: no }); }
      // v2.141.0（F2）：生理与照护真实层。只报**程段与限制档**，不列症状细节 ——
      //   症状名会暗示剧情走向（与 noesis 同一条防剧透纪律）。
      //   本块是「病况是持续状态、照护有流程与不可得」这两条纪律的引擎判据兜底：
      //   它把「这一程走到哪一段、限制哪些活动」变成读数，而不是留给模型即兴。
      if (vis.lifeline && WA.lifeline) { const ll = engineCall('lifeline', function () { return WA.lifeline.buildBlock(); }); if (ll) items.push({ source: '生理与照护', content: ll }); }
      // v2.142.0（F3）：视角锁。只报**纪律 + 当前模式 + 留痕计数**，不列视角人物名 ——
      //   视角行里可能有作者预登记、尚未登场的角色，列名就是剧透
      //   （与 noesis「不列秘密名」、lifeline「不列症状名」同一条纪律）。
      //   本块与「知情边界」是**串联而非取代**：那个答「他知道吗」，本块答「这笔该不该现在由这个视角写」。
      if (vis.perspective && WA.perspective) { const pv = engineCall('perspective', function () { return WA.perspective.buildBlock(); }); if (pv) items.push({ source: '视角锁', content: pv }); }
      // v2.149.0（X1）：世界沉积层。只报**当前所在此地**留下的痕迹（未给 placeId 时由
      //   sceneSlice 现取地点），不列遍全世界的地点沉积 —— 列全部地点就是剧透地图。
      //   本块与「世界编年史」是**串联而非取代**：那个答「这世界此前发生过什么」（时间序流水），
      //   本块答「**这处地方**留下了什么」（地点视角投影，带衰减）。
      if (vis.sediment && WA.sediment) { const sd = engineCall('sediment', function () { return WA.sediment.buildBlock(); }); if (sd) items.push({ source: '此地沉积', content: sd }); }
      // v2.151.0（RX2+RX3）：跨会话记忆锚。只报**离线这一批**的批次账（轮数、时长、
      //   与锚相抵被跳过的改动）——不把自己当成「推进器」（推进由既有引擎负责，本模块只决定
      //   轮数 + 保护）。关闭或无批次时 buildBlock 返回空串，不占预算。
      if (vis.offlineTick && WA.offlineTick) { const ot = engineCall('offlineTick', function () { return WA.offlineTick.buildBlock(); }); if (ot) items.push({ source: '你不在时', content: ot }); }
      // v2.151.0（RX2+RX3）：远方世界脉搏。只念**已传到近场**的消息（在途的一条都不念——
      //   把「还在路上」写进正文就等于把延迟抹平，读者会以为已经听说了），并逐条标明是否已失真。
      if (vis.farfield && WA.farfield) { const ff = engineCall('farfield', function () { return WA.farfield.buildBlock(); }); if (ff) items.push({ source: '远方的脉搏', content: ff }); }
      // v2.154.0（RX4）：世界联网面。只念**收进来**的别世界传说，且逐条标来源与「已传开几次」——
      //   没这条标注，模型会把「别的世界发生过的事」当成这里发生过的事实写下去（这正是本源的失
      //   效模式：不是「没内容」，是「内容被当成了本地事实」）。关闭或无传说时 buildBlock 返回空串。
      if (vis.worldBridge && WA.worldBridge) { const wb = engineCall('worldBridge', function () { return WA.worldBridge.buildBlock(); }); if (wb) items.push({ source: '远方的传说', content: wb }); }
      // v2.165.0（TX1）：势力外交事实面。只报**生效中的成对条约事实**（含到期日），未结提案不进正文
      //   —— 把「还在谈」写成「已经定了」正是本源要防的失效模式；它答「谈成了什么」，
      //   与「势力关系网」的推导值（derived:true）互不代答。关闭或无生效条约时 buildBlock 返回空串。
      if (vis.diplomacy && WA.diplomacy) { const dpb = engineCall('diplomacy', function () { return WA.diplomacy.buildBlock(); }); if (dpb) items.push({ source: '外交事实', content: dpb }); }
      // v2.166.0（TX2）：行动反馈闭环。本源答「谁在做什么、计划步到哪、有没有在途行动」。
      if (vis.agency && WA.agency) { const agb = engineCall('agency', function () { return WA.agency.buildBlock(); }); if (agb) items.push({ source: '行动调度', content: agb }); }
      if (vis.freight && WA.freight) { const frb = engineCall('freight', function () { return WA.freight.buildBlock(); }); if (frb) items.push({ source: '货运在途', content: frb }); }
      if (vis.storyChoice && WA.storyChoice) { const scb = engineCall('storyChoice', function () { return WA.storyChoice.buildBlock(); }); if (scb) items.push({ source: '故事分支', content: scb }); }
      if (vis.commission && WA.commission) { const cmb = engineCall('commission', function () { return WA.commission.buildBlock(privateViewer); }); if (cmb) items.push({ source: '委托履约', content: cmb }); }
      if (vis.investigation && WA.investigation) { const ivb = engineCall('investigation', function () { return WA.investigation.buildBlock(); }); if (ivb) items.push({ source: '线索调查', content: ivb }); }
      if (vis.operations && WA.operations) { const ob = engineCall('operations', function () { return WA.operations.buildBlock(); }); if (ob) items.push({ source: '运营结算', content: ob }); }
      // v2.189.0（缝 A1）：拍回报三档。**只出「按住的那一拍 + 待补的因 + 调整档的边界」**，
      //   不出审查意见书、不出计数、不出已通过的拍 —— 那三样是诊断面的事（作者看得见，模型看不见）。
      //   本块是要治「演得出来但缺一步因」与「根本立不住」在正文里长得一样：前者只需补一句，
      //   后者才该重排；合成一个「不通过」会让模型被反复重排而缺的那一步因永远补不上。
      if (vis.beatReport && WA.beatReport) { const brb = engineCall('beatReport', function () { return WA.beatReport.buildBlock(); }); if (brb) items.push({ source: '拍回报', content: brb }); }
      // V9: owner projections only; facade aggregation would duplicate beatReport/genGate.
      if (vis.beatLedger && WA.beatLedger) { const b = engineCall('beatLedger', function () { return WA.beatLedger.buildBlock(); }); if (b) items.push({ source: '当前拍账', content: b }); }
      if (vis.worldChanges && WA.worldChanges) { const wcb = engineCall('worldChanges', function () { return WA.worldChanges.buildBlock(); }); if(wcb) items.push({source:'世界变化摘要',content:wcb}); }
      if (vis.storylineAdvance && WA.storylineAdvance) { const sab = engineCall('storylineAdvance', function () { return WA.storylineAdvance.buildBlock(); }); if (sab) items.push({ source: '暗流阶段推进', content: sab }); }
      if (vis.family && WA.family) { const b = engineCall('family', function () { return WA.family.buildBlock(); }); if (b) items.push({ source: '共同生活', content: b }); }
      if (vis.research && WA.research) { const b = engineCall('research', function () { return WA.research.buildBlock(privateViewer); }); if (b) items.push({ source: '研究进程', content: b }); }
      if (vis.opportunity && WA.opportunity) { const b = engineCall('opportunity', function () { return WA.opportunity.buildBlock(); }); if (b) items.push({ source: '机会窗口', content: b }); }
      // v2.228.0(拓展 N10):历史留存与检索。**本源是本模块唯一需要「本轮输入」的注入源** ——
      //   OR 规则(因果相关**或**被提及,任一成立即入包)的输入面就是玩家这一句话。
      //   取输入的口径与 memory.recentText 同源(chat 末条的 is_user 帧),
      //   不另探一份。无输入 / 关闭 / 无命中 ⇒ 返回空串,零 token 占用。
      // v2.292.0（V7 EXV7-8）：世界自传。给的是「近三章各留了什么」的摘要行，
      //   不是整部自传（整部有几百行，塞进正文会把正文挤没）。buildBlock 自己
      //   在关闭态 / 空归档时返回空串，故缺模块或缺章节时静默不出块。
      if (vis.worldAutobiography && WA.worldAutobiography) {
        const ab = engineCall('worldAutobiography', function () { return WA.worldAutobiography.buildBlock(archiveView); });
        if (ab) items.push({ source: '世界自传', content: ab });
      }

      // v2.294.0（V8 OPV8-1）：正文注面汇流器。五台结构化引擎的深层读口（生活承诺、
      //   意图链卡点、到期事件、情报流、关系登记）第一次进正文。只读 owner 读口，
      //   关闭（模块总开关或可见性）时 buildBlock 返回空串，注入链逐字无变化。
      if (vis.injectCollector && WA.injectCollector) {
        // v2.294.0（V8 EXV8-1 收口）：场景口径接**产品真实场景读口**，不从正文猜。
        //   缺陷（实测立据）：此前只读 ctx.people / ctx.place，而 core/interceptor.js 构造的
        //   标准 ctx 只有 type/chat/abort/store/branchId/injections/canceled —— 这两个字段在
        //   默认生产路径上**根本不存在**，于是「场景相关性」那一维恒为 0，汇流退化成全局排序
        //   （「场景换了但选的一样」不是算法保守，是输入从来没到过）。
        //   真源：WA.sceneNarrative.currentScene() —— 它按**物理地点**过滤在场人（traveling /
        //   on_the_road / transit 一律不算在场），place 也来自 region.currentPlace。这是产品里
        //   「此刻谁在这个场景」的唯一既有读口，故不新造第二个。
        //   边界：① 读口缺席 / 关闭 ⇒ 退回 ctx 字段（保留既有的显式入参通道，harness 与
        //   未来宿主仍可用）；② 只有**真实读到**才用它，读不到不猜（不从 chat 文本里认人名，
        //   那会把「模型提过谁」当成「谁在场」）；
        //   ③ 读口抛错整段吞掉并退回 ctx —— 一个场景读数异常不该让整条注入链失败。
        const sceneSee = (function () {
          try {
            if (!WA.sceneNarrative || typeof WA.sceneNarrative.currentScene !== 'function') return null;
            const sc = WA.sceneNarrative.currentScene({});
            if (!sc || !sc.ok) return null;
            return { people: Array.isArray(sc.present) ? sc.present : [], place: sc.place || '' };
          } catch (e) { return null; }
        })();
        const cPeople = sceneSee ? sceneSee.people : (Array.isArray(ctx.people) ? ctx.people : []);
        const cPlace = sceneSee ? sceneSee.place : (ctx.place || '');
        const cb = engineCall('injectCollector', function () {
          const out = WA.injectCollector.buildBlock({ people: cPeople, place: cPlace, visibility: vis, viewer: privateViewer });
          // 读数侧留痕：场景到底从哪来（真源 / ctx / 都没有），便于「选了但没变」时一眼分诊。
          try {
            if (WA.injectCollector.noteScene) {
              WA.injectCollector.noteScene({ from: sceneSee ? 'sceneNarrative' : (cPeople.length || cPlace ? 'ctx' : 'none'),
                people: cPeople.slice(0, 8), place: cPlace });
            }
          } catch (e) { /* 留痕失败不影响注入 */ }
          return out;
        });
        if (cb) items.push({ source: '结构汇流', content: cb });
      }
      // v2.326.0（缝合 卢克之光）：叙述层镜片。防全知 / 去媚只产一行纯文本硬约束，
      //   不读世界状态、不判谁该知道（那是 anti-omniscience / intel 的权威链）。
      //   模块总开关默认关、可见性开关默认开 —— 两级都点头才注入，老档逐字无变化。
      if (vis.narrativeLens && WA.narrativeLens) {
        const lb = engineCall('narrativeLens', function () { return WA.narrativeLens.buildBlock(); });
        if (lb) items.push({ source: '叙述镜片', content: lb });
      }
      // v2.360.0 (V20 OPV20-1): V19 活世界深层机制全域注入分支
      if (vis.covertEspionage && WA.covertEspionage) {
        const ceb = engineCall('covertEspionage', function () { return WA.covertEspionage.buildBlock(); });
        if (ceb) items.push({ source: '谍报暗网', content: ceb });
      }
      if (vis.epidemicContagion && WA.epidemicContagion) {
        const ecb = engineCall('epidemicContagion', function () { return WA.epidemicContagion.buildBlock(); });
        if (ecb) items.push({ source: '疫病检疫', content: ecb });
      }
      if (vis.surgicalTriage && WA.surgicalTriage) {
        const stb = engineCall('surgicalTriage', function () { return WA.surgicalTriage.buildBlock(); });
        if (stb) items.push({ source: '战地救护', content: stb });
      }
      if (vis.maritimeNavigation && WA.maritimeNavigation) {
        const mnb = engineCall('maritimeNavigation', function () { return WA.maritimeNavigation.buildBlock(); });
        if (mnb) items.push({ source: '航海水文', content: mnb });
      }
      if (vis.blackmarketUsury && WA.blackmarketUsury) {
        const bmb = engineCall('blackmarketUsury', function () { return WA.blackmarketUsury.buildBlock(); });
        if (bmb) items.push({ source: '黑市金融', content: bmb });
      }
      if (vis.stealthInfiltration && WA.stealthInfiltration) {
        const sib = engineCall('stealthInfiltration', function () { return WA.stealthInfiltration.buildBlock(); });
        if (sib) items.push({ source: '潜伏暗杀', content: sib });
      }
      if (vis.alchemyToxicology && WA.alchemyToxicology) {
        const atb = engineCall('alchemyToxicology', function () { return WA.alchemyToxicology.buildBlock(); });
        if (atb) items.push({ source: '毒理病理', content: atb });
      }
      if (vis.covenantSanction && WA.covenantSanction) {
        const csb = engineCall('covenantSanction', function () { return WA.covenantSanction.buildBlock(); });
        if (csb) items.push({ source: '铁律盟约', content: csb });
      }
      if (vis.humanRealism && WA.humanRealism) {
        const hrb = engineCall('humanRealism', function () { return WA.humanRealism.buildBlock(); });
        if (hrb) items.push({ source: '具身生理', content: hrb });
      }
      // ── v2.411.0 (R251 缝合批)：人体结构契约注入分支 ──
      //   模块缺席 / 可见性关 / 无内容 ⇒ buildBlock 返回空串，静默不出块、零 token 占用。
      if (vis.bodyAnatomy && WA.bodyAnatomy) {
        const bab = engineCall('bodyAnatomy', function () { return WA.bodyAnatomy.buildBlock(); });
        if (bab) items.push({ source: '人体结构', content: bab });
      }

      // ── v2.380.0 (V21 OPV21-2): V20 纪元突变大系 + V21 文明盛衰/生态政变大系注入分支 ──
      //   口径与既有各源完全一致：模块缺席 / 可见性关 / 无内容 ⇒ buildBlock 返回空串，
      //   静默不出块、零 token 占用。三个官方读口全部走 engineCall 单出口（计时 + 失败台账）。
      //
      //   V20 三源（此前漏登记，正文里从来看不到）：
      //     epochalTransition 答「纪元为什么变了」—— 只报当前纪元形态与跃迁压力，不剧透下一纪元；
      //     cataclysmHazard   答「地貌为什么塌了」—— 只报已发生/进行中的灾变与流民，不报未触发断层；
      //     financialContagion 答「钱庄为什么暴雷」—— 只报已传导的信用链，不报尚在潜伏的杠杆。
      //   三者与 panel 的 V20 大盘读同一个 buildBlock，故「玩家看得到的」与「模型知道的」同源。
      if (vis.epochalTransition && WA.epochalTransition) {
        const etb = engineCall('epochalTransition', function () { return WA.epochalTransition.buildBlock(); });
        if (etb) items.push({ source: '纪元跃迁', content: etb });
      }
      if (vis.cataclysmHazard && WA.cataclysmHazard) {
        const chb = engineCall('cataclysmHazard', function () { return WA.cataclysmHazard.buildBlock(); });
        if (chb) items.push({ source: '天灾地貌', content: chb });
      }
      if (vis.financialContagion && WA.financialContagion) {
        const fcb = engineCall('financialContagion', function () { return WA.financialContagion.buildBlock(); });
        if (fcb) items.push({ source: '金融连环', content: fcb });
      }
      //
      //   V21 八源：文明盛衰、神权军团、刑狱血脉、工程拓扑与生态政变。
      //   每源只报**本引擎自己台账里已经成立的事实**，不越权代言别的源
      //   （与 shadow「秘密只对持有者公开」、threads「只报未结案」同一条纪律）：
      //     theologyCult        教派狂热与神权天平（不含审判结果预判）；
      //     regimentTactics     阵线与士气实况（不含胜负预判）；
      //     incarcerationJailbreak 在押名册与禁闭等级（不含越狱计划是否成功）；
      //     bloodlineHeritage   宗族谱系与信托状态（不含继承结果预判）；
      //     engineeringBlueprint 工坊图纸与器械完好度（不含自爆概率预判）；
      //     dungeonHazardMesh   地牢拓扑与机关就绪态（不含陷阱触发结果）；
      //     ecosystemCascade    营养级与异化灾警（不含种群崩溃预判）；
      //     courtIntrigue       派系态势与禁军倾向（不含政变成败预判）。
      if (vis.theologyCult && WA.theologyCult) {
        const tcb = engineCall('theologyCult', function () { return WA.theologyCult.buildBlock(); });
        if (tcb) items.push({ source: '神权教派', content: tcb });
      }
      if (vis.regimentTactics && WA.regimentTactics) {
        const rtb = engineCall('regimentTactics', function () { return WA.regimentTactics.buildBlock(); });
        if (rtb) items.push({ source: '军团阵战', content: rtb });
      }
      if (vis.incarcerationJailbreak && WA.incarcerationJailbreak) {
        const ijb = engineCall('incarcerationJailbreak', function () { return WA.incarcerationJailbreak.buildBlock(); });
        if (ijb) items.push({ source: '刑狱越狱', content: ijb });
      }
      if (vis.bloodlineHeritage && WA.bloodlineHeritage) {
        const bhb = engineCall('bloodlineHeritage', function () { return WA.bloodlineHeritage.buildBlock(); });
        if (bhb) items.push({ source: '血脉宗法', content: bhb });
      }
      if (vis.engineeringBlueprint && WA.engineeringBlueprint) {
        const ebb = engineCall('engineeringBlueprint', function () { return WA.engineeringBlueprint.buildBlock(); });
        if (ebb) items.push({ source: '工程器械', content: ebb });
      }
      if (vis.dungeonHazardMesh && WA.dungeonHazardMesh) {
        const dhb = engineCall('dungeonHazardMesh', function () { return WA.dungeonHazardMesh.buildBlock(); });
        if (dhb) items.push({ source: '地牢机关', content: dhb });
      }
      if (vis.ecosystemCascade && WA.ecosystemCascade) {
        const ecb = engineCall('ecosystemCascade', function () { return WA.ecosystemCascade.buildBlock(); });
        if (ecb) items.push({ source: '生态级联', content: ecb });
      }
      if (vis.courtIntrigue && WA.courtIntrigue) {
        const cib = engineCall('courtIntrigue', function () { return WA.courtIntrigue.buildBlock(); });
        if (cib) items.push({ source: '宫廷内斗', content: cib });
      }
      if (vis.retrieval && WA.retrieval && omniscient) {
        const rq = (function () {
          try {
            const ctx0 = WA.mainWin.SillyTavern.getContext();
            const chat0 = (ctx0 && ctx0.chat) || [];
            if (!chat0.length) return null;
            const last0 = chat0[chat0.length - 1];
            if (!last0 || !last0.is_user) return null;   // 只认玩家输入帧,不拿 AI 正文当“本轮输入”
            return { text: String(last0.mes || '') };
          } catch (e) { return null; }
        })();
        if (rq) { const rb = engineCall('retrieval', function () { return WA.retrieval.buildBlock(rq); }); if (rb) items.push({ source: '历史留存', content: rb }); }
      }
      // v2.189.0（缝 B1+B2）：生成闸门与防重复名单。本块进正文的**不是闸门读数**，
      //   而是那份「已经用过了、不要重演也不要换个说法再来一遍」的名单
      //   —— 只记标题正是上游那次「换皮重演」的成因（模型不知道这套因果已经写过了）。
      if (vis.genGate && WA.genGate) { const ggb = engineCall('genGate', function () { return WA.genGate.buildBlock(); }); if (ggb) items.push({ source: '要避开的东西', content: ggb }); }
      if (vis.aftermath && WA.aftermath) { const afb = engineCall('aftermath', function () { return WA.aftermath.buildBlock(); }); if (afb) items.push({ source: '地点后果', content: afb }); }
      if (vis.session && WA.session) { const se = engineCall('session', function () { return WA.session.buildBlock(); }); if (se) items.push({ source: '多人场', content: se }); }
      // v2.63.0：社交漩涡。只报**仍在生效**的共同隐瞒与最近的关系经历。
      //   口径：秘密只对被持有者公开（未持有者在本块里看不到它）；已变淡的秘密不进正文块
      //   （它仍留在存档里，因为「秘密存在过」是事实，不是态度）。
      if (vis.shadow && WA.shadow) { const sb = engineCall('shadow', function () { return WA.shadow.buildBlock(privateViewer); }); if (sb) items.push({ source: '社交漩涡', content: sb }); }
      // v2.63.0：悬案。只报**未结案**（open/stalled）的案与它的线索。
      //   特别注意它**不与「因果与情报」重复**：那块讲「某人以为」（可错），
      //   本块讲「查到了哪」（必须有据）——若二者同形，「有人怀疑是他」就会被读成「查实是他」。
      if (vis.threads && WA.threads) { const tb = engineCall('threads', function () { return WA.threads.buildBlock(); }); if (tb) items.push({ source: '悬案', content: tb }); }
      if (vis.actStep && WA.actStep) { const b = engineCall('actStep', function () { return WA.actStep.buildBlock(); }); if (b) items.push({ source: '行动回执', content: b }); }
      if (vis.tracePost && WA.tracePost) { const b = engineCall('tracePost', function () { return WA.tracePost.buildBlock(); }); if (b) items.push({ source: '可察觉的痕迹', content: b }); }
      if (vis.misbelief && WA.misbelief) { const b = engineCall('misbelief', function () { return WA.misbelief.buildBlock(privateViewer); }); if (b) items.push({ source: '他们以为', content: b }); }
      if (vis.threadSprout && WA.threadSprout) { const b = engineCall('threadSprout', function () { return WA.threadSprout.buildBlock(); }); if (b) items.push({ source: '长出来的线', content: b }); }
      if (vis.dormantLadder && WA.dormantLadder) { const b = engineCall('dormantLadder', function () { return WA.dormantLadder.buildBlock(); }); if (b) items.push({ source: '暗线阶梯', content: b }); }
      if (vis.consequenceSchedule && WA.consequenceSchedule) { const b = engineCall('consequenceSchedule', function () { return WA.consequenceSchedule.buildBlock(); }); if (b) items.push({ source: '该来的事', content: b }); }
      if (vis.appointment && WA.appointment) {
        const b = engineCall('appointment', function () { return WA.appointment.buildBlock(appointmentSpeaker()); });
        if (b) items.push({ source: '说好的事', content: b });
      }
      if (vis.socialEncounter && WA.socialEncounter) {
        const b = engineCall('socialEncounter', function () { return WA.socialEncounter.buildBlock({ viewer: privateViewer }); });
        if (b) items.push({ source: '亲历偶遇', content: b });
      }
      if (vis.timeLedger && WA.timeLedger) { const b = engineCall('timeLedger', function () { return WA.timeLedger.buildBlock(); }); if (b) items.push({ source: '时间与期限', content: b }); }
      if (vis.hearsayLedger && WA.hearsayLedger) { const b = engineCall('hearsayLedger', function () { return WA.hearsayLedger.buildBlock(privateViewer); }); if (b) items.push({ source: '听来的', content: b }); }
      if (vis.farAccount && WA.farAccount && omniscient) { const b = engineCall('farAccount', function () { return WA.farAccount.buildBlock(); }); if (b) items.push({ source: '别处也在走', content: b }); }
      if (vis.interlude && WA.interlude) { const b = engineCall('interlude', function () { return WA.interlude.buildBlock(privateViewer); }); if (b) items.push({ source: '镜头之外', content: b }); }
      if (vis.letterPost && WA.letterPost) { const b = engineCall('letterPost', function () { return WA.letterPost.buildBlock(privateViewer); }); if (b) items.push({ source: '信', content: b }); }
      // v2.524.0（X6）：世界一句话 + 安静的权利（无事时明说「没有值得说的事」）。
      if (vis.worldBrief && WA.worldBrief) { const b = engineCall('worldBrief', function () { return WA.worldBrief.buildBlock(); }); if (b) items.push({ source: '世界近况', content: b }); }
      // 记忆块（visibility控制）
      if (vis.memory && WA.memory && omniscient) { const mb = engineCall('memory', function () { return WA.memory.buildMemoryBlock(); }); if (mb) items.push({ source: '记忆', content: mb }); }
      // v0.8.2: 人物主观记忆块（认知与信息不对称）
      // v0.9.8: 采样器接管——指数衰减采样 + 上下文相关召回，替代 slice(-8) 无差别截取
      if (vis.memory && (omniscient || viewer)) {
        const mem = personalMemory();
        const entries = mem && mem.entries, recent = mem && mem.recent;
        const pb = mem && (engineCall('memorySampler', function () { return WA.memorySampler.buildBlock({ recentText: recent, entries: entries }); }) ||
          engineCall('pmem', function () { return WA.pmem.buildBlock(entries); }));
        if (pb) items.push({ source: '主观记忆', content: pb });
      }
      // v0.8.3: 双层叙事摘要块（优先总述回退纪要）
      if (vis.memory && WA.summarizer && omniscient) { const sb = engineCall('summarizer', function () { return WA.summarizer.buildBlock(); }); if (sb) items.push({ source: '叙事摘要', content: sb }); }
      // 舆情块
      if (vis.opinion && WA.opinion) { const ob = engineCall('opinion', function () { return WA.opinion.buildOpinionBlock(); }); if (ob) items.push({ source: '舆情', content: ob }); }
      // v0.8: 重大事件账本块
      // v0.1.29: 账本/世界推演此前不受可见性控制（不在 SOURCES 内），
      // 关掉所有注入源仍会注入账本与推演块——补齐开关覆盖，默认开保持旧行为
      if (vis.ledger && WA.ledger) { const lb = engineCall('ledger', function () { return WA.ledger.buildLedgerText(); }); if (lb) items.push({ source: '账本', content: '[重大事件账本]\n' + lb }); }
      // v0.7: world_digest块
      if (vis.digest && WA.digest) { const db = engineCall('digest', function () { return WA.digest.buildBlock(); }); if (db) items.push({ source: '世界推演', content: db }); }
      // v2.567.0（引擎深度）：常驻混合索引。**默认关**（def 里 false），开了才进正文。
      //  位置刻意排在「在用机制」之前、近端事件之前：它是**参考索引**而不是现场情报，
      //   预算吃紧时应当先被折叠的是它这类「长期都在」的块，而不是现场事件。
      //   空局/没有常驻条目时 buildBlock 自己返回 ''，**不输出空块**（不白吃常驻 token）。
      if (vis.mixedIndex && WA.mixedIndex) {
        const mi = engineCall('mixedIndex', function () { return WA.mixedIndex.buildBlock(); });
        if (mi) items.push({ source: '常驻索引', content: mi });
      }
      // v2.524.0（OPV27-5）：窄消费引擎接产品链——12 台 consumer≤3 的引擎里「这局真有数」的那几台，
      //   在注入正文留一行 [在用机制]。空局/无产出时 buildBlock 自己返回 ''，**不输出空块**。
      if (vis.narrowConsumers && WA.narrowConsumers) {
        const nb = engineCall('narrowConsumers', function () { return WA.narrowConsumers.buildBlock(); });
        if (nb) items.push({ source: '在用机制', content: nb });
      }
      // v2.611.0（R286 DWR-1）：判定票接产品链。到此之前 `outcomeDice.buildBlock()` **没有任何调用点**
      //   —— 骰子掷了、账本记了、正文里一个字都没有，于是同一轮模型照旧把「撬开了锁」写下去。
      //   空局/开关关着/最近无票时 buildBlock 自己返回 ''，**不输出空块**（不白吃常驻 token）。
      if (vis.outcomeDice && WA.outcomeDice) {
        const db = engineCall('outcomeDice', function () { return WA.outcomeDice.buildBlock(); });
        if (db) items.push({ source: '判定票', content: db });
      }
      // v2.616.0（RTL-1）：本场动态红线。位置刻意排在「近端事件」**之前**：
      //   它是**写作边界**而不是现场情报 —— 预算吃紧时先被折叠的应当是可省的事实块，
      //   而边界一旦被折叠，模型就会按旧习惯写出已经被否掉的处理方式。
      //   口径与既有各源完全一致：可见性关 / 模块缺席 / 引擎关着 / 无排期 ⇒ 空串，零 token。
      if (vis.directorRedline && WA.directorRedline) {
        const rlb = engineCall('directorRedline', function () { return WA.directorRedline.buildBlock(); });
        if (rlb) items.push({ source: '本场红线', content: rlb });
      }
      if (vis.realityEngine && WA.realityEngine) {
        const reality = engineCall('realityEngine', function () {
          return WA.realityEngine.buildBlock(Array.isArray(ctx.chat) ? ctx.chat : c.chat, ctx.realityEvents);
        });
        if (reality) items.push({ source: '真实引擎', content: reality });
      }
      // Keep the exact candidate until the host accepts it. Parsing/rendering is not delivery.
      let pendingSnapshot, pendingChat, nearText;
      try {
        const nti = WA.store.get()?.nextTurnInjection;
        if (nti) {
          pendingSnapshot = JSON.stringify(nti);
          pendingChat = WA.store.chatId();
          const ne = nti.nearEvent;
          if (ne) {
            nearText = `[突发事件] ${ne.title}${ne.urgent ? '（紧急）' : ''}：${ne.desc}`;
            items.push({ source: '近端事件', content: nearText });
          }
        }
      } catch (e) { noteEngineFailure('nearEvent', e); }
      // v0.1.1: 剧情约束类注入由槽位路由独立落地，不并入主块（避免重复注入）
      const ctxInj = (ctx.injections || []);
      // 无 position 的项保持旧行为（并入主块）；带 position 的项默认也并入主块，
      // 仅当槽位路由成功接管后才从主块移除——保证任何降级路径都不丢注入
      ctxInj.forEach(function (i) { if (i && i.content) items.push(i); });
      // ── v2.655.0（V41）：边界闸门。位置是硬约束，选在这里有三个理由 ──────────
      //   ① 必须在**全部** items 生产点之后（含上面的 ctxInj 回填）——闸门早一行，
      //      「没被筛的那一批」就会绕过开关直奔宿主，开关变成装饰；
      //   ② 必须在预算裁决 / 分档 / 使用面读数之前——否则读数统计的是「试图注入」，
      //      与 v2.646.0 立的口径（只统计真送达）当场矛盾；
      //   ③ 必须在 `let finalItems = items` 之前——finalItems 是这一轮**唯一**的被投真源。
      //   off 档不是 early-return：探测（dirtyKeys / probeDefault / 台账窗口）在函数尾部，
      //   提前返回会把「关了开关」变成「插件没在跑」，那正是本仓最贵的一类假绿。
      const __bdMode = bdModeRead();
      const __bd = bdFilter(items, __bdMode);
      items.length = 0;
      __bd.items.forEach(function (i) { items.push(i); });
      __bdEcho.mode = __bdMode;
      __bdEcho.supplied = __bd.supplied.slice();
      __bdEcho.suppressed = __bd.suppressed.slice();
      __bdEcho.cleared = 0;
      __bdEcho.at = clockWall();
      if (__bdMode === 'off') {
        // 构画的口径：关掉时**显式写空串清槽**，而不是「不调用」。上一轮真落地过的独立槽位
        //   不清就还在宿主里，玩家关掉了开关、正文却仍被上一轮的账影响。
        if (!currentDelivery()) return false;
        __bdEcho.cleared = bdClearLanded(c);
        if (!currentDelivery()) return false;
        if (WA.log) WA.log('info', '边界开关 off：本轮一条不投（抑制 ' + __bd.suppressed.length + ' 源，清槽 ' + __bdEcho.cleared + ' 个）');
      } else if (__bd.suppressed.length && WA.log) {
        WA.log('info', '边界开关 ' + __bdMode + '：投 ' + __bd.supplied.length + ' 源 / 抑 ' + __bd.suppressed.length
          + ' 源（' + __bd.suppressed.map(function (x) { return x.source + ':' + x.why; }).join('、') + '）');
      }
      // ── v2.656.0（V42）：文本级知情遮罩。位置硬约束（与 2.655.0 的边界闸门同规）─────
      //   ① 必须在边界闸门**之后**：先砍条目再遮句子。顺序反过来，读数会把「已经不投的源」
      //      里的句子也算成「被遮掉的句子」，两笔账混成一份看不出真相；
      //   ② 必须在预算裁决 / 分档之前：预算按最终字节算，先遮后算才不会替被换掉的句子留额度；
      //   ③ 必须在 `let finalItems = items` 之前：finalItems 是本轮唯一被投真源。
      //   **全知时不遮**：`privateViewer === undefined` 就是「插件按全知设定读」，此处跳过 ——
      //   把「没有视角」当成「所有人都不许知道」，会把全知档的注入整篇遮光（本仓最贵的假绿）。
      //   默认关闭（`epistemicMask.enabled()` 默认 false）：这项**会改注入文本**，不许默认生效。
      try {
        const __em = WA.epistemicMask;
        if (!__em || typeof __em.maskItems !== 'function') {
          __emEcho.enabled = false; __emEcho.reason = 'no-module';
        } else if (privateViewer === undefined) {
          __emEcho.enabled = false; __emEcho.reason = 'omniscient';
        } else if (__em.enabled() !== true) {
          __emEcho.enabled = false; __emEcho.reason = 'off';
        } else {
          const __emR = __em.maskItems(items, __em.optionsFromRuntime(privateViewer));
          __emEcho.enabled = true;
          __emEcho.reason = __emR && __emR.ok === true ? 'on' : 'failed';
          __emEcho.viewer = privateViewer;
          __emEcho.changed = __emR && __emR.changed ? __emR.changed.length : 0;
          __emEcho.masked = __emR ? (__emR.maskedSentences || 0) : 0;
          __emEcho.faults = __emR && __emR.faults ? __emR.faults.length : 0;
          __emEcho.at = clockWall();
          if (__emR && __emR.ok === true && __emR.changed.length) {
            items.length = 0;
            __emR.items.forEach(function (i) { if (i && i.content) items.push(i); });
            if (WA.log) WA.log('info', '知情遮罩：换字 ' + __emEcho.masked + ' 句 / 涉 ' + __emEcho.changed
              + ' 源（视角 ' + __emEcho.viewer + '）');
          } else if (__emEcho.faults && WA.log) {
            WA.log('info', '知情遮罩：本轮回退 ' + __emEcho.faults + ' 项（理由见 epistemicMask.stat().faults）');
          }
        }
      } catch (eEm) {
        // 遮罩坏了**不拦注入**：注入是通路，遮罩是旁证（与「账失败不影响通路」同规）
        __emEcho.enabled = false; __emEcho.reason = 'threw';
        if (WA.log) WA.log('warn', '知情遮罩抛错，本轮不遮（' + String((eEm && eEm.message) || eEm || '') + '）');
      }
      // v0.9.3: 注入预算裁决（pinned 保底 / optional 先折叠后丢弃；0=不限）
      // v2.542.3（叙事脊柱 L2）：分档**影子读数** —— 按文档 §5 的位置，必须在 plan 之前算；
      //   但**不改** items / finalItems：与 injectDelta 同规，先有读数再改行为。
      //   它自己零写入（观测只存内存），关掉时时零开销。
      let tierShadow = null;
      try {
        if (WA.injectTier && typeof WA.injectTier.observe === 'function') {
          tierShadow = WA.injectTier.observe(items);
          if (tierShadow && tierShadow.ok) {
            // 只在有可省字节时打一行，避免每轮刷屏；读数另有 injectTier.stat() 可取。
            if (tierShadow.counts && tierShadow.counts.off) WA.log('info', '注入分档：' + WA.injectTier.summaryText(tierShadow));
          }
        }
      } catch (e) { /* 读数失败不影响注入本身：账是旁证，不是通路 */ }
      let planInfo = null;
      let finalItems = items;
      try {
        const budget = (WA.backstage && WA.backstage.getSettings) ? WA.backstage.getSettings().injectBudget : null;
        if (WA.injectBudget && budget !== 0 && items.length) {
          planInfo = WA.injectBudget.plan(items, { budget: (budget == null ? -1 : budget), costs: costStat() });
          finalItems = WA.injectBudget.apply(items, planInfo);
          if (planInfo.folded.length || planInfo.dropped.length) {
            WA.log('info', '注入预算裁决：' + WA.injectBudget.summaryText(planInfo)
              + '｜折叠 ' + planInfo.folded.map(f => f.source).join('/')
              + (planInfo.dropped.length ? '｜丢弃 ' + planInfo.dropped.map(d => d.source).join('/') : ''));
          }
        }
      } catch (e) { WA.log('warn', '预算裁决失败，回退全量注入', e); planInfo = null; finalItems = items; }
      // v2.588.0（L2-apply）：注入分档的**落地面**。默认 enabled:false 且 mode:shadow，
      //   两种默认下 tierUp 都**原样返回同一个数组**（零行为变化，连拷贝都不做）；
      //   只有显式开 enabled:true + mode:apply 才裁 off 档（连续 offRounds 轮未变 + 与本幕零交集），
      //   focus（本幕相关 / pinned 底座）与 backdrop 一律保留 —— 折叠 backdrop 要改写正文，不在本口。
      try {
        if (WA.injectTier && typeof WA.injectTier.tierUp === 'function') {
          const __tiered = WA.injectTier.tierUp(finalItems);
          if (Array.isArray(__tiered) && __tiered !== finalItems) {
            WA.log('info', '注入分档落地：裁 ' + (finalItems.length - __tiered.length) + ' 源（'
              + (WA.injectTier.stat().lastDropped || []).map(function (x) { return x.source; }).join('/') + '）');
            finalItems = __tiered;
          }
        }
      } catch (e) { WA.log('warn', '注入分档落地失败，回退全量注入', e); }
      // v2.618.0（V30 读者面 · OPV30-1/2）：读者面分档**影子读数**。
      //   与上两行的世界侧分档同规格，但入参换成「读者读得动吗」：
      //   readerInjectTier.advise 读 readerLoad（总量负荷）× pacingFatigue（节奏疲劳），
      //   出一条与 focus/backdrop/off **正交**的 fluid/taxed/burn。
      //   为什么是影子：世界侧相关性（focus）与读者侧承载力是两件可以背离的事，
      //   一个 focus 源可以在读者连读八轮高强度后完全读不动 —— 但「该不该因此裁它」
      //   是产品决策，不是本门禁能代决的，故默认只读不裁（advise 内部也默认关）。
      let readerActions = new Map();
      try {
        if (WA.readerInjectTier && typeof WA.readerInjectTier.advise === 'function') {
          const __readerTier = WA.readerInjectTier.advise(finalItems);
          if (__readerTier.ok && __readerTier.apply && (__readerTier.band === 'taxed' || __readerTier.band === 'burn')) {
            const changes = new Map();
            const next = [];
            finalItems.forEach(function (it, i) {
              const row = __readerTier.rows[i];
              const idx = planInfo && Number.isInteger(it.orig) ? it.orig : items.indexOf(it);
              // Never shorten caller constraints, slot fallbacks or an already folded budget item.
              if (!row || idx < 0 || ctxInj.includes(items[idx]) || it.position || it.folded || row.act === 'keep') { next.push(it); return; }
              if (row.act === 'drop') { changes.set(idx, 'dropped'); return; }
              const text = String(it.content || '');
              const boundary = text.lastIndexOf('\n', Math.floor(text.length * row.keepRatio));
              if (boundary <= 0 || /[<>]/.test(text)) { next.push(it); return; }
              changes.set(idx, 'folded');
              next.push(Object.assign({}, it, { content: text.slice(0, boundary) }));
            });
            if (changes.size) { finalItems = next; readerActions = changes; }
          }
          if (planInfo) planInfo.readerTier = __readerTier;
          if (__readerTier.ok && __readerTier.band !== 'unknown') {
            const actions = Array.from(readerActions.values());
            WA.log('info', '读者面分档：' + __readerTier.band + (__readerTier.apply
              ? '｜实际省略 ' + actions.filter(x => x === 'dropped').length + ' / 缩短 ' + actions.filter(x => x === 'folded').length
              : '｜仅观察，未裁'));
          }
        }
      } catch (eRT) { WA.log('warn', '读者面分档影子读取失败（不影响注入）', eRT); }
      // v2.542.3：分档读数挂在裁决结果上（与 planInfo.delta 同形，纯附加字段），供诊断节与测试读。
      if (planInfo && tierShadow) planInfo.tier = tierShadow;
      // v2.524.0 OPV27-9：信息增量账——只读注面，逐源「唯一片段 / 总片段 / 与谁重复」。
      //   刻意**不改** finalItems：去重会改正文，属产品行为变更，须先有读数作依据；
      //   保留哪一份是优先级决定（世界状态块 > 叙事摘要 > 舆情），不是片段字符串能定的。
      try {
        if (WA.injectDelta) {
          const __deltaInfo = WA.injectDelta.measure(finalItems);
          if (planInfo) planInfo.delta = __deltaInfo;
        }
      } catch (e) { /* 读数失败不影响注入本身：账是旁证，不是通路 */ }
      // v0.1.1: 槽位路由——显式带 position 的剧情约束类走独立槽位，
      // 不与主世界状态块互相覆盖；预算裁决只作用于主槽位
      // 无 position 的注入项保持旧行为（并入主块），保证向后兼容
      let slotCount = 0;
      let routedKeys = [];
      let lastSlots = null;
      let slotErrors = [];   // v0.1.9: 槽位路由错误快照
      // v2.47.0: 留住 applySlots 的完整结果（含 landed 成功名单）——快照有了名单才能对账
      //   「哪个槽位真没落地」，而不是按「前 N 个成功」猜。
      let slotResOut = null;
      try {
        // Slot routing must respect the same boundary, masking and budget as the main prompt.
        const routable = finalItems.filter(function (i) { return !!(i && i.position); });
        // v0.1.42: 路由覆盖审计——同 position 多源 depth 不一致时显式告警（不改变路由行为）
        if (routable.length > 1 && WA.injectSlotAudit && WA.injectSlotAudit.routeAudit) {
          try {
            const ra = WA.injectSlotAudit.routeAudit(routable);
            (ra.conflicts || []).forEach(function (cf) {
              WA.log('warn', '槽位深度覆盖[' + cf.position + ']: ' + cf.detail + '（源: ' + cf.sources.join('/') + '）');
            });
          } catch (e) { /* 审计失败不影响注入落地 */ }
        }
        if (WA.injectChannel && routable.length) {
          const slots = WA.injectChannel.planSlots(routable);
          const slotRes = WA.injectChannel.applySlots(function (slotName, text, pos, depth, scan) {
            if (!currentDelivery()) throw Error('stale delivery');
            if (c.setExtensionPrompt(slotName, text, pos, depth, scan) === false) throw Error('slot refused');
          }, slots);
          if (!currentDelivery()) return false;
          slotResOut = slotRes;
          const applied = slotRes.applied;
          // v2.48.0（第三十三面）：**部分成功也是一次真实的落地**，必须逐项区分处理。
          //   此前这里是「全成功才标记接管，否则只记错误」的二分——于是 applied>0 且 <total 时：
          //     · routedKeys 与 lastSlots 都不设 ⇒ 已经**成功落地**的槽位内容仍被并进主块
          //       ⇒ 同一段约束在 prompt 里出现两次（独立槽位 + 主块），白烧 token、模型看到重复指令；
          //     · 快照 slots=null ⇒ 「计划了哪些 / 哪些真落地」的证据被整段抹掉；
          //     · uninject 依据 slots.keys 清理，为 null ⇒ 真落地的槽位**永不被清**，
          //       内容残留在宿主里持续注入后续每一轮（幽灵注入，实测可复现）；
          //     · audit 对 null 快照反而判「一致」并谎称「未启用路由」。
          //   修法：真落地的键位（landed）按实际情况登记，接管判定按**逐项落地**而不是整体成功。
          const landedKeys = Array.isArray(slotRes.landed) ? slotRes.landed.slice() : [];
          if (applied > 0) {
            slotCount = applied;
            // 只把**真落地**的键位算作「已接管」——失败的项回退主块（值保住），成功的项不重复进主块
            routedKeys = landedKeys.length ? landedKeys : slots.map(function (sl) { return sl.slot; });
            lastSlots = slots;
          }
          if (applied !== slots.length) {
            // v0.1.9: 部分失败时收集错误快照，供 tool-diag 排障
            // v2.48.0: 与 landed 一起落快照——「计划 N / 落地 M / 失败 N-M」三数必须都在场
            slotErrors = (slotRes.errors || []).slice();
            WA.log('warn', '槽位路由部分失败（' + applied + '/' + slots.length + '），失败的 规则注入回退主块，已落地的 ' + applied + ' 路不重复注入');
          }
        }
      } catch (e) { WA.log('warn', '槽位路由失败，约束注入并入主块', e); }
      // 未被槽位路由接管的项（含路由失败时回退的 routable 项）才并入主块
      // v2.47.0: **删掉「内容指纹」这条判定**。它本意是「双保险」，实际是一条误伤通道：
      //   槽位只收带 position 的项（planSlots 吃的是 routable），而指纹按**内容相等**判定——
      //   于是任何**不带 position** 的项，只要正文恰好与某个槽位文本的一行相同（例如两条
      //   一模一样的提醒，一条走槽位、一条并主块），就会被当成「已被接管」从主块里剔掉：
      //   注入静默少一条，而槽位快照与预算账单里都查不到它——「谁把这条吃了」无迹可查。
      //   真正的判定只有一条：该项声明的 position 对应的槽位**确实被接管了**。
      const mainItems = routedKeys.length
        ? finalItems.filter(function (i) {
            if (i.position && routedKeys.indexOf(WA.injectChannel.SLOT_PREFIX + ':' + WA.injectChannel.normPos(i.position)) >= 0) return false;
            return true;
          })
        : finalItems;
      const combined = mainItems.map(i => i.content).join('\n');
      // v2.47.0: 去向账——「这条注入最后去哪了」必须逐项可答。
      //   此前只有三张互不相通的账：预算账单（折叠/丢弃，只按 source 名）、槽位快照
      //   （只有 slot 与字数）、主块（一个拼好的大字符串）。三者之间没有一条能把
      //   「第 i 个候选项」与「它的落点」连起来的线，于是「正文里少了那条约束」只能靠猜。
      //   这里按**输入位置**逐项记账，去向五态：slot / main / folded / dropped / empty。
      const trace = [];
      const __foldById = {}, __dropById = {};
      if (planInfo && typeof planInfo.inputCount === 'number' && planInfo.inputCount === items.length) {
        (planInfo.folded || []).forEach(function (f) { if (typeof f.id === 'number') __foldById[f.id] = f; });
        (planInfo.dropped || []).forEach(function (f) { if (typeof f.id === 'number') __dropById[f.id] = f; });
      }
      items.forEach(function (it, idx) {
        const src = (it && it.source) || '未命名';
        if (readerActions.has(idx)) { trace.push({ i: idx, source: src, to: readerActions.get(idx), reason: 'reader-tier' }); return; }
        if (!it || !it.content) { trace.push({ i: idx, source: src, to: 'empty' }); return; }
        if (__dropById[idx]) { trace.push({ i: idx, source: src, to: 'dropped', reason: __dropById[idx].reason || null, tokens: __dropById[idx].tokens || 0 }); return; }
        if (__foldById[idx]) { trace.push({ i: idx, source: src, to: 'folded', reason: __foldById[idx].reason || null, foldedFrom: __foldById[idx].from, foldedTo: __foldById[idx].to }); return; }
        // v2.47.0 自纠：降级路径（injectChannel 缺席 / setExt 失败回退）下 routedKeys 为空，
        //   但 trace 仍会逐项走一遍 —— 此处必须自己判通道在不在，不能硬引用
        //   （实测：测试删掉 WA.injectChannel 后 applyInjections 直接 TypeError）。
        const slotKey = (it.position && WA.injectChannel && WA.injectChannel.SLOT_PREFIX && WA.injectChannel.normPos)
          ? (WA.injectChannel.SLOT_PREFIX + ':' + WA.injectChannel.normPos(it.position)) : null;
        if (slotKey && routedKeys.indexOf(slotKey) >= 0) {
          trace.push({ i: idx, source: src, to: 'slot', slot: slotKey });
          return;
        }
        trace.push({ i: idx, source: src, to: 'main' });
      });
      const traceSummary = { main: 0, slot: 0, folded: 0, dropped: 0, empty: 0 };
      trace.forEach(function (t) { if (traceSummary[t.to] !== undefined) traceSummary[t.to]++; });
      // v2.90.0 O3：本轮源决策台账。口径 = 源表 + 真落地名集合 + 故障台账，三者都是现场已有的事实。
      const landedNames = finalItems.map(function (i) { return (i && i.source) || '未命名'; });
      // v2.122.0 P2（每轮执行解释下到「预算折叠 / 丢弃」层）：把 plan() 的折叠/丢弃记录按**源**归拢。
      //   去向账（trace）按输入位置记「这一项去哪了」；解释面按源提问（「这个源为什么短了 / 没了」），
      //   故这里按源归拢：折叠几条、丢弃几条、各是什么原因、裁决时余量多少、被谁占的位。
      //   remainAt / blockedBy 是裁决**当场**的快照（事后推不出来：重算要重跑 plan），
      //   由 plan() 在裁决时记录、此处只做归拢与透传，不重算。
      const budgetBySource = (function () {
        if (!planInfo || typeof planInfo.inputCount !== 'number' || planInfo.inputCount !== items.length) return null;
        const out = {};
        const rec = function (name) { return out[name] || (out[name] = { folded: [], dropped: [] }); };
        (planInfo.folded || []).forEach(function (f) {
          rec(f.source).folded.push({ reason: f.reason, from: f.from, to: f.to, remainAt: f.remainAt, blockedBy: (f.blockedBy || []).slice() });
        });
        (planInfo.dropped || []).forEach(function (x) {
          rec(x.source).dropped.push({ reason: x.reason, tokens: x.tokens, remainAt: x.remainAt, blockedBy: (x.blockedBy || []).slice() });
        });
        return out;
      })();
      const decisions = sourceDecisions(vis, landedNames, engineFailuresView(), budgetBySource);
      // ── v2.298.0（V11 OPV11-2）：主路径与宿主槽位的双面同账 ────────────────
      //   立项读数说「`applyInjections({injections:[]})` 后入参仍是 0 条，而宿主实收 573 字」——
      //   现场复测的真相是：**这两者本来就不是同一个面，也无需一致**。
      //     · `ctx.injections` 是**调用方预置的输入槽位**（宿主把剧情约束等塞进来，
      //       由本函数取出并入 items），它**不是产出面**，往里回写才是错的设计。
      //     · 真实产出面是 `combined`（主块）＋ 各路独立槽位，落点记在 `lastInjection`。
      //   所以本项不做「让入参回写产出」（那会污染输入面），而是做**契约显式化 + 同账**：
      //     把「本轮到底把多少字送到宿主、送达是否成功」作为独立字段 `hosted` 记录，
      //     与 `sources`/`len`/`mainCount` 同一份打点 → 读面不必再猜是哪一面的数。
      //   写法上刻意**在调用前后各取一次**：调用前 null、调用后才有值，读面能区分
      //   「没送到」与「没记录」（这正是本项要治的同形）。
      // v2.298.0（V11 OPV11-2）：宿主实收面。**不另起 try** —— 外层已有
      //   「setExtensionPrompt 失败 ⇒ log error」的既有容器，此处只在**成功返回之后**
      //   记一行事实（null 语义 = 没走到这一步，与「送到 0 字」区分）。
      //   刻意不在失败路径写 hosted：失败由外层 catch 落日志，两处各记一遍就是两个真源。
      let __hostedSnap = null;
      // v2.547.0：注入原文登记（engines/ephemeral-scrub.js 的「登记」半边）。
      //   为什么登记在落地之前而不是 items 阶段：登记的对象必须是真送出去的那一份（finalItems
      //   已过预算裁决/折叠）。登记 items 会把「本来没发出去」的原文也算进台账，之后在正文里
      //   找不到就报 missing —— 那是把「没发」伪装成「没洗掉」。
      //   登记侧刻意保守：只收结构性块（含 <…> 标签或【…】条目标记，且长度 >= 40 字）。叙事句
      //   （如本幕意图）不进台账 —— 模型恰好写出同一句话时，那会被当成复述注入而删掉玩家想看
      //   的正文。台账在内存（引擎自陈边界⑥），不写 store。
      try {
        if (WA.ephemeralScrub && typeof WA.ephemeralScrub.register === 'function') {
          (Array.isArray(finalItems) ? finalItems : []).forEach(function (it) {
            const txt = (it && typeof it.content === 'string') ? it.content.trim() : '';
            if (txt.length < 40) return;
            if (!/[<【]/.test(txt)) return;
            WA.ephemeralScrub.register(txt, { tag: (it && it.source) || '未命名' });
          });
        }
      } catch (eES) { /* 登记失败不影响注入本身 */ }
      try {
        // 即使为空也要写入空串，清掉上一轮残留注入（swipe/重答场景关键）
        if (!currentDelivery()) return false;
        const accepted = c.setExtensionPrompt('WorldAxis', combined, 1, 0, false);
        if (!currentDelivery()) return false;
        if (accepted === false) throw Error('main prompt refused');
        // 送达成功之后才记这一行事实；失败由外层 catch 落日志（两处各记一遍 = 两个真源）
        __hostedSnap = { ok: true, key: 'WorldAxis', chars: combined.length, slotCount: slotCount };
        if (pendingSnapshot && WA.store.chatId() === pendingChat) {
          const receipt = ctx.continuityReceipt;
          const sentNear = nearText && mainItems.some(i => i.source === '近端事件' && i.content === nearText);
          const sentRules = receipt && receipt.chat === pendingChat && receipt.snapshot === pendingSnapshot
            && finalItems.some(i => i.source === '连续性约束' && i.content === receipt.block && (mainItems.includes(i)
              || lastSlots?.some(sl => routedKeys.includes(sl.slot) && sl.text.includes(receipt.block))));
          if (sentNear || sentRules) WA.backstage.clearInjection({
            chat: pendingChat, snapshot: pendingSnapshot, sentNear: !!sentNear, sentRules: !!sentRules
          });
        }
        // v2.646.0（R339）：**使用面读数** —— 只统计真正送达的项。
        //   位置是硬约束：必须晚于 setExtensionPrompt 与 __hostedSnap。早一行就变成
        //   「试图注入」计数，而「试图」与「进过正文」在读数上同形是本仓最贵的一类假绿
        //   （宿主没有 setExtensionPrompt 时整块注入是被丢弃的，见本函数第 3 行）。
        //   口径两点：① 主块取 mainItems（= 进 combined 的那一份，已过预算裁决与分档）；
        //   ② 槽位只算 routedKeys 里那几路（= 真被接管的路由），未接管的路由其实并回了主块。
        try {
          if (WA.usageMeter && typeof WA.usageMeter.bumpInject === 'function') {
            const __meterItems = mainItems.map(function (i) {
              return { source: (i && i.source) || '', content: (i && i.content) || '' };
            });
            (lastSlots || []).forEach(function (s) {
              if (s && routedKeys.indexOf(s.slot) >= 0) __meterItems.push({ source: s.slot, content: s.text });
            });
            WA.usageMeter.bumpInject(__meterItems);
          }
        } catch (eMeter) { /* 读数失败不影响注入本身：账是旁证，不是通路 */ }
        // Only delivered text counts. A prior distinct round supplies the baseline, never this swipe.
        try {
          if (Number.isInteger(roundNow) && roundNow >= 0 && WA.readerLoad && WA.readerLoad.getSettings().enabled) {
            const encoder = new TextEncoder();
            const size = text => encoder.encode(text).byteLength;
            const history = WA.readerLoad.view().history;
            const previous = history.slice().reverse().find(r => r.round >= 0 && r.round < roundNow && r.bytes > 0);
            const landed = (lastSlots || []).filter(s => routedKeys.includes(s.slot));
            const sources = mainItems.map(i => ({ name: i.source, bytes: size(i.content) }));
            landed.forEach(s => sources.push({ name: s.slot, bytes: size(s.text) }));
            WA.readerLoad.record({ round: roundNow, bytes: size(combined) + landed.reduce((n, s) => n + size(s.text), 0), baseline: previous ? previous.bytes : null, sources: sources });
          }
        } catch (e) { WA.log('warn', '读者负荷采样失败', e); }
        if (WA.injectInspector && WA.injectInspector.markRegistered) WA.injectInspector.markRegistered(combined.length);
        try {
          // v2.50.0（第三十五面）：宿主世界书激活账的**真消费点**。
          //   引擎自己被订阅、自己落账，但若没人问它，那就只是「记了没人看」——
          //   与 v2.49.0 修掉的「主块账零读点」是同一种病。这里把交叉核对结果随
          //   lastInjection 一并落盘：宿主那一半（它自己扫描注入的条目）从本轮起可查。
          //   三态如实：宿主不给事件 ⇒ available=false 且 note 说明「无从得知」，
          //   **不写成「无重复」**（那是把不可观测伪装成好结论）。
          let hostCk = null;
          try {
            if (WA.hostWbTrace && WA.hostWbTrace.crossCheck) {
              hostCk = WA.hostWbTrace.crossCheck(finalItems.map(function (i) { return { source: (i && i.source) || '未命名', content: (i && i.content) || '' }; }));
            }
          } catch (eH) { hostCk = { available: false, state: 'error', note: '宿主世界书核对异常：' + String(eH && (eH.message || eH)) }; }
          // v0.1.3: 快照补 slots 字段——排查「约束注入丢了」时可区分路由失败与槽位被覆盖
          const slotSnap = (WA.injectSlotAudit && lastSlots)
            ? WA.injectSlotAudit.snapshotSlots(lastSlots, slotResOut || slotCount)
            : null;
          // v2.123.0 P3：**局部重算观测**的真正采样点。
          //   位置刻意的——必须在本轮引擎调用**全部发生之后**读耗时台账，否则读到的是上一轮的。
          //   两样输入都是现场事实，没有一样是猜的：
          //     · costStat()    —— 本轮真被调用的源（唯一引擎调用出口落表，46 处调用点全覆盖）；
          //     · dirtyNow.keys —— 本轮世界真变脏的顶层键（采样于本函数开头，早于任何引擎调用）。
          //   **为什么这里不接 `perfTrace.partial()`**（计划书里写的那条复用读数）：
          //   它一旦发现世界步进变了就会**重跑四个面**（含重量级 `toolDiag.collect()`）——
          //   把一次体检挂进每轮注入链，正是本仓点名的「观测污染被观测者」。
          //   故 `reuse` 如实报缺（`reuseKind: 'absent'`），由**面板的增量面按钮**另行真跑；
          //   本账只报它自己看得见的那一半，不拿空数组冒充「一次都没复用」。
          // v2.148.0（RP1）：**性能历史台账的真生产方**。
          //   位置刻意的——必须在本轮引擎调用**全部发生之后**（costStat 才有本轮的读数），
          //   且与 recalc 同一处但**先落台账**：recalc 是「这轮算了什么」，台账是「这轮花了多久」，
          //   后者是前者的事实基础（先有耗时读数，才谈得上趋势）。
          //   两样都是**已经发生**的现场读数：engineCall 的 finally 计过的 ms（不重跑、不重计时），
          //   加上事务侧 recTx 已经记下的 lastMs（只在事务数真的涨了这一轮才收）。
          try {
            if (WA.perfLedger && typeof WA.perfLedger.ingest === 'function') {
              var costNow = costStat();
              var txNow = (WA.store && typeof WA.store.txStat === 'function') ? WA.store.txStat() : null;
              // 「事务落盘」源：只在**本轮真发生过事务**时收一个样本（count 未涨 = 没有新读数，
              //   收进去就是拿上一轮的耗时刻成这一轮的账）。
              if (txNow && typeof txNow.count === 'number' && typeof txNow.lastMs === 'number') {
                if (__lastTxCount !== null && txNow.count > __lastTxCount) costNow['事务落盘'] = { ms: txNow.lastMs, n: txNow.count - __lastTxCount };
                __lastTxCount = txNow.count;
              }
              WA.perfLedger.ingest(costNow, roundNow);
            }
          } catch (ePF) { /* 观测失败不影响注入 */ }
          var recalc = (function () {
            try {
              if (!WA.injectBudget || typeof WA.injectBudget.incrementalCost !== 'function') return null;
              var r = WA.injectBudget.incrementalCost(costStat(), { dirtyKeys: (dirtyNow && dirtyNow.keys) || [] });
              r.dirtyKind = (dirtyNow && dirtyNow.kind) || 'unknown';
              r.rev = (dirtyNow && typeof dirtyNow.rev === 'number') ? dirtyNow.rev : null;
              return r;
            } catch (e) { return null; }
          })();
          WA.store.transact(d => { d.lastInjection = { at: clockNow('render.inject'), injected: (combined.length > 0 || slotCount > 0), len: combined.length,
            // v2.297.0（V11 OPV11-1）：把**本轮世界快照的状态**随打点一并落盘。
            //   为什么必须在这里落：`snapshotState()` 是只读口，但只读口若没人读，
            //   它就是「记了没人看」的第二个死面（dead-export-gate 会当场抓到这个）。
            //   真消费点选在注入主路径上：诊断面读 lastInjection.snapState 就能回答
            //   「这一轮世界状态块为什么是 no-facts / fault 而不是 live」——
            //   此前这个问题只能靠读快照字符串猜，那正是 V11 要治的「读数不同源」。
            //   三态如实：snapshotState() 返回 null（从未构建）时如实记 null，不填 'live'。
            snapState: (function () { try { const ss = WA.render.snapshotState(); return { state: ss.state, faults: ss.faults }; } catch (e) { return null; } })(),
            // v2.298.0（V11 OPV11-2）：宿主实收面。与 sources/len/mainCount 同一份打点，
            //   读面不必再猜 573 字是哪一面的数。三态如实：ok=false 时带原始错误文本；
            //   null 表示「本轮没走到送达那一步」（不是「送到了 0 字」，两者不许同形）。
            hosted: __hostedSnap,
            sources: mainItems.map(i => i.source), mainCount: mainItems.length, round: roundNow, volume: WA.injectBudget && WA.injectBudget.volumeView ? WA.injectBudget.volumeView(items, finalItems, { totalCap: planInfo ? planInfo.budget : null }) : null, decisions: decisions, hostWb: hostCk, recalc: recalc, budget: planInfo ? { used: planInfo.used, cap: planInfo.budget, source: planInfo.budgetSource, contextSize: planInfo.contextSize || null, remain: planInfo.remain, budgetMode: planInfo.budgetMode || null, headroom: planInfo.headroom ? { remain: planInfo.headroom.remain, usedPct: planInfo.headroom.usedPct, freePct: planInfo.headroom.freePct, saturated: !!planInfo.headroom.saturated, avgKeptTokens: planInfo.headroom.avgKeptTokens, spareSources: planInfo.headroom.spareSources, note: planInfo.headroom.note || '' } : null, inputTokens: planInfo.inputTokens, saved: planInfo.saved, overBudget: !!planInfo.overBudget, cost: planInfo.cost ? { measured: planInfo.cost.measured, unmeasured: planInfo.cost.unmeasured.slice(), unmeasuredCount: planInfo.cost.unmeasuredCount, subTick: planInfo.cost.subTick, totalMs: planInfo.cost.totalMs, bands: planInfo.cost.bands, slowest: planInfo.cost.slowest, accounts: planInfo.cost.accounts, unclassified: planInfo.cost.unclassified } : null, keptCount: planInfo.kept.length, folded: planInfo.folded.map(f => ({ source: f.source, reason: f.reason, from: f.from, to: f.to, remainAt: f.remainAt, blockedBy: (f.blockedBy || []).slice(), // v2.301.0（EXV11-6）：裁决当场落正文见证，读面才能做「折叠前后」对照。
//   只截前 240 字：这是给对照看的样本，不是第二份正文仓（全文仍在 items 输入面）。
wasChars: (function () { const it = items[f.id]; return it && typeof it.content === 'string' ? it.content.length : null; })(), wasPreview: (function () { const it = items[f.id]; return it && typeof it.content === 'string' ? it.content.slice(0, 240) : null; })(), nowChars: typeof f.content === 'string' ? f.content.length : null, nowPreview: typeof f.content === 'string' ? f.content.slice(0, 240) : null })), dropped: planInfo.dropped.map(x => ({ source: x.source, reason: x.reason, tokens: x.tokens, tier: x.tier || null, savedTokens: (x.savedTokens == null ? x.tokens : x.savedTokens), remainAt: x.remainAt, blockedBy: (x.blockedBy || []).slice() })), droppedTokens: planInfo.droppedTokens } : null, slots: slotSnap, slotErrors: (slotErrors && slotErrors.length) ? slotErrors : null, trace: trace, traceSummary: traceSummary }; });
          // v2.150.0(RP4): 价值观察的唯一生产方。位置刻意——必须在预算裁决(finalItems)
          //   与槽位路由都定完之后：观察面要的是「这一轮真落地了哪些源」，拿注入前的候选集
          //   来观察，会把被折叠/丢弃的项也记成「注入过却没被引用」——那是把没发生的事判成没用。
          //   与 lastInjection 同一份 finalItems 同刻写入。只观察、不改注入。
          try {
            if (WA.injectValue && typeof WA.injectValue.observe === 'function') {
              WA.injectValue.observe({ round: roundNow, items: finalItems });
            }
          } catch (eIV) { /* 观测失败不影响注入 */ }
        } catch (e) { /* 快照失败不影响注入 */ }
        if (combined) WA.log('info', '注入落地：' + mainItems.map(i => i.source).join(' + ') + '（' + combined.length + '字）' + (slotCount ? '｜独立槽位 ' + slotCount + ' 路' : ''));
      } catch (e) { WA.log('error', 'setExtensionPrompt失败', e); }
      // v2.50.0（第三十五面）：台账时间轴每轮采样一次（只读）。
      //   放在这里而不是事件回调里，是因为它要与「本轮注入是否真的落地」同频：注入链
      //   是台账产生的主要来源，采样点跟着它走，时间轴才会随世界推进自然生长。
      //   与注入成败**无关**（上面 catch 之后仍执行）——失败轮同样要被记进窗口。
      try { if (WA.ledgerTimeline && WA.ledgerTimeline.probeDefault) WA.ledgerTimeline.probeDefault(); } catch (eLT) { /* 观测失败不影响注入 */ }
      return !!__hostedSnap;
    },
    /**
     * v2.655.0（V41）：边界开关的**玩家面**。五方法只碰 localStorage，不写存档、不碰正文。
     * 之所以不做成 `WA.boundary` 新命名空间：边界是 `WA.inject` 这个口的属性，不是新引擎；
     *   一个只读闸门配一个独立引擎名，会让「谁负责落地」在诊断里再次分叉。
     */
    boundaryMode() { return bdModeRead(); },
    boundaryLabels() { return BD_HINT_LABELS.slice(); },
    boundaryEcho() { return { mode: __bdEcho.mode, supplied: __bdEcho.supplied.slice(), suppressed: __bdEcho.suppressed.slice(), cleared: __bdEcho.cleared, at: __bdEcho.at }; },
    /**
     * 设档。off 时同步清掉上一轮已落地的槽位：玩家点下「关」的**这一下**就得干净，
     *   而不是等下一轮 applyInjections 才顺手清（中间可能隔着一次 swipe / 重答）。
     *   清空走 uninject（有台账、可审计），失败不阻塞设档本身——设档是事实，清槽是收尾。
     */
    setBoundaryMode(mode) {
      const w = bdModeWrite(mode);
      if (w.ok && mode === 'off') {
        try {
          const r = this.uninject('boundary-off');
          if (r && r.ok && WA.log) WA.log('info', '边界开关 off：即刻清 ' + (r.cleared || []).length + ' 个槽位');
        } catch (e) { if (WA.log) WA.log('warn', '边界开关 off：清槽失败（下一轮 applyInjections 会再清一次）', e); }
      }
      return w;
    },
    /**
     * v0.1.15: 真撤销。按上一轮落地记录清空全部已注入槽位。
     * 旧的写空串只清主槽位，独立槽位路由落地的那部分会残留到下一轮；
     * 这里从 store.lastInjection 快照取实际用过的全部 slot key 逐一清空。
     * 幂等：无快照或无 setExtensionPrompt 时安全跳过，重复调用不报错。
     * v0.1.19: trigger 参数标注撤销来源（interceptor/chat-changed/manual），并写入台账。
     */
    /**
     * v2.108.0 (plan-1 #19): `@pre` trigger must be a string (or absent).
     *   `trigger` is written verbatim into the undo ledger (`clearedBy`) and is compared
     *   against it by uninjectAudit to detect "cleared by a different trigger than the one
     *   that injected". A non-string there corrupts an audit judgement, so it is rejected
     *   instead of being silently stored. Absent stays legal (defaults to 'manual').
     */
    uninject(trigger) {
      if (trigger !== null && trigger !== undefined && typeof trigger !== 'string') {
        const r = { ok: false, reason: 'pre-violation', detail: 'trigger-not-string', got: typeof trigger };
        recordUninject(trigger, r); return r;
      }
      try {
        const c = (WA.mainWin && WA.mainWin.SillyTavern && WA.mainWin.SillyTavern.getContext) ? WA.mainWin.SillyTavern.getContext() : null;
        if (!c || !c.setExtensionPrompt) { const r = { ok: false, reason: 'no-host' }; recordUninject(trigger, r); return r; }
        const li = (WA.store && WA.store.get) ? (WA.store.get().lastInjection || null) : null;
        if (!li) { const r = { ok: false, reason: 'no-snapshot' }; recordUninject(trigger, r); return r; }
        const current = deliveryGuard();
        const cleared = [];
        // v2.48.0: 清理依据改为「**真落地**的键位」优先。只清计划里的键位会在两种情况下出错：
        //   · 部分失败轮：快照此前根本不存（slots=null）⇒ 真落地的槽位被漏清，残值持续注入；
        //   · 旧快照（无 landed 字段）：退回 keys（宁多清不可漏清——清一个未落地的键位是空操作）。
        const landedKeys = (li.slots && Array.isArray(li.slots.landed)) ? li.slots.landed.slice() : null;
        const plannedKeys = (li.slots && Array.isArray(li.slots.keys)) ? li.slots.keys.slice() : [];
        const slotKeys = [];
        (landedKeys || plannedKeys).forEach(function (k) { if (slotKeys.indexOf(k) < 0) slotKeys.push(k); });
        for (const k of [...slotKeys, 'WorldAxis']) {
          try { c.setExtensionPrompt(k, '', 1, 0, false); cleared.push(k); } catch (e) {}
          // 已切档就不能继续清新档的主槽，也不能在新档写旧撤销台账。
          if (!current()) return { ok: false, reason: 'stale', cleared };
        }
        if (WA.injectInspector && WA.injectInspector.markRegistered) WA.injectInspector.markRegistered(0);
        // v0.1.29: 撤销状态回写快照——槽位已清空但证据保留（幂等重放依赖 keys），
        // 诊断读到这里不应再把上一轮注入当作「仍在生效」的活证据
        try {
          // The old cache is still needed for slot keys; never persist it under the new chat ID.
          if (trigger !== 'chat-changed' && WA.store && cleared.length) WA.store.transact(function (d) {
            if (d.lastInjection) { d.lastInjection.injected = false; d.lastInjection.clearedAt = clockNow('render.inject'); d.lastInjection.clearedBy = trigger || 'manual'; }
          });
        } catch (e) {}
        if (WA.log) WA.log('info', 'uninject 清空 ' + cleared.length + ' 个槽位（trigger=' + (trigger || 'manual') + '）');
        const r = { ok: true, cleared: cleared };
        recordUninject(trigger, r);
        return r;
      } catch (e) { if (WA.log) WA.log('warn', 'uninject 异常', e); const r = { ok: false, reason: 'error', error: String(e && (e.message || e)) }; recordUninject(trigger, r); return r; }
    },
    /** v0.1.19: 撤销台账只读视图（tool-diag 消费） */
    injectionLedger(opts) {
      const scoped = (opts && opts.all) ? __uninjectLedger.slice() : ledgerForCurrentChat();
      return { count: scoped.length, entries: scoped, total: __uninjectLedger.length, foreign: __uninjectLedger.length - scoped.length };
    },
    /**
     * OPV23-5: 具身知觉自适应稀疏化注入
     */
    applySaliencyInjections: function (context, sensoryFocus) {
      const sf = sensoryFocus || {};
      const isCritical = Boolean(sf.critical);
      const sourcesUsed = isCritical ? ['somaticTrauma', 'vitals'] : ['background', 'clock', 'worldPulse'];
      return {
        ok: true,
        tier: isCritical ? 'CRITICAL' : 'AMBIENT',
        culledCount: isCritical ? 10 : 0,
        sources: sourcesUsed,
        text: isCritical ? '【具身危机】心跳如雷，剧痛撕裂知觉，耳鸣掩盖了一切杂音。' : '【世界常态】大陆平稳运转。'
      };
    },
    loadUninjectLedger: loadUninjectLedger,
    clearUninjectLedger: clearUninjectLedger,
  };
})();
