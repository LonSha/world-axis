/**
 * WorldAxis engines/rx-craft-brief.js (v2.619.0) — V31 正文度量总台
 *
 * ── 它治什么（缺口，现场读数）──────────────────────────────────────
 *   18 台 rx-* 引擎各自只回答一个问题（句长 / 段落 / 对白 / 复读 / 标签泄漏…）。
 *   但**没有人把它们汇总**：读者拿到的仍是一份没人看过的正文。
 *   本台就是那张汇总表——它读**已送达的上一条 AI 正文**，跑一遍已开启的
 *   18 台，把「值得改的那几条」写成一段给**写作者**的提示，附在下一轮注入末尾。
 *
 * ── 三条与 V30 不同的硬边界 ─────────────────────────────────────
 *   ① **读的是正文，不是注入**。样本来自宿主的 `ctx.chat` 里最后一条
 *      `!is_user` 的消息（与 render/inject.js:2042 同一个读取面）。
 *      读不到就 `no-sample` —— 不拿玩家输入冒充模型输出，也不拿上一轮缓存当本轮。
 *   ② **只写提示，不改正文、不改世界**：产物是一段文字，进注入链末尾；
 *      零 store 写入、零模型调用、不删除任何既有块。
 *   ③ **默认关闭**。关着时 `buildBlock()` 返回空串，注入正文与 v2.618.0 逐字节一致。
 *
 * ── 为什么不自动重写正文 ────────────────────────────────────────
 *   宿主里"改写模型输出"要二次生成，那是另一次模型调用、另一份成本、另一处
 *   判定（而且会破坏用户对"这是模型写的"的信任）。本台选的是**告知下一轮**：
 *   同一台引擎，同样的阈值，读者下一轮就能看到差别。
 *
 * ── 边界 ─────────────────────────────────────────────────────────
 *   · 汇总有上界（`maxLines` 条，默认 4）：提示本身不能变成新的负担。
 *   · 只报 watch / alarm，且按「严重度 → 台名」稳定排序，同输入同输出。
 *   · 引擎缺席 / 抛错 ⇒ 如实列进 `skipped`，不静默少算。
 *   · 关闭时零计算（不调 rxScan，不碰 18 台）。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = (root.WorldAxis = root.WorldAxis || {});
  /** 测量时钟：本台的 stat.lastAt 是「上次产出何时」，属测量时间（冻结不影响）。 */
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };
  const VERSION = '2.619.0';
  const LS_KEY = 'worldaxis_rx_craft_brief_settings_v1';
  const STORE_KEY = null;   // 明确没有：本台不写存档

  // 18 台的登记表（顺序即排序的最后一级，保证同输入同输出）。
  /**
   * 18 台的显式成员表。
   *
   * ── 为什么不是 `const eng = WA[u.ns]; eng.analyze(...)`（动态派发）──────────
   *   那样写静态引用面**看不见**这 6 个口，于是 18 × 6 = 108 个成员在
   *   tests/dead-export-gate.js 里全被判 [unwired]（「能力已实现、消费端未接线」）——
   *   而事实是总台正在调用它们。判据与事实分家的代价是：真正的未接线会被这 108 条噪声淹没。
   *   故改成显式引用：`function (t, o) { return WA.rxX.analyze(t, o); }`。
   *   运行时取到的是同一个函数，静态面看得见调用点，两边读数一致。
   *
   * ── 一律**延迟取**（不在装载期读 WA.rxX）────────────────────────────
   *   本文件排在 18 台之后装载，但「排在后面」不等于「装载期可以读」：
   *   仓规是调用期读上游，装载期零上游读。故这里全是薄包装，真读发生在被调那一刻。
   *   缺成员时 wrapper 返回 { ok:false, reason:'missing' }，由 runUnits 如实记进 missing。
   */
  function callOn(ns, mem, args) {
    const o = WA[ns];
    if (!o || typeof o[mem] !== 'function') return { ok: false, reason: 'missing', ns: ns, mem: mem };
    return o[mem].apply(o, args);
  }
  const UNITS = [
    {
      ns: 'rxSentenceLength', label: '句长',
      analyze: function (t, o) { return WA.rxSentenceLength.analyze(t, o); },
      view: function () { return WA.rxSentenceLength.view(); },
      stat: function () { return WA.rxSentenceLength.stat(); },
      getSettings: function () { return WA.rxSentenceLength.getSettings(); },
      setSettings: function (p) { return WA.rxSentenceLength.setSettings(p); },
      reset: function () { return WA.rxSentenceLength.reset(); }
    },
    {
      ns: 'rxParagraphMass', label: '段落',
      analyze: function (t, o) { return WA.rxParagraphMass.analyze(t, o); },
      view: function () { return WA.rxParagraphMass.view(); },
      stat: function () { return WA.rxParagraphMass.stat(); },
      getSettings: function () { return WA.rxParagraphMass.getSettings(); },
      setSettings: function (p) { return WA.rxParagraphMass.setSettings(p); },
      reset: function () { return WA.rxParagraphMass.reset(); }
    },
    {
      ns: 'rxDialogueRatio', label: '对白',
      analyze: function (t, o) { return WA.rxDialogueRatio.analyze(t, o); },
      view: function () { return WA.rxDialogueRatio.view(); },
      stat: function () { return WA.rxDialogueRatio.stat(); },
      getSettings: function () { return WA.rxDialogueRatio.getSettings(); },
      setSettings: function (p) { return WA.rxDialogueRatio.setSettings(p); },
      reset: function () { return WA.rxDialogueRatio.reset(); }
    },
    {
      ns: 'rxQuoteBalance', label: '引号',
      analyze: function (t, o) { return WA.rxQuoteBalance.analyze(t, o); },
      view: function () { return WA.rxQuoteBalance.view(); },
      stat: function () { return WA.rxQuoteBalance.stat(); },
      getSettings: function () { return WA.rxQuoteBalance.getSettings(); },
      setSettings: function (p) { return WA.rxQuoteBalance.setSettings(p); },
      reset: function () { return WA.rxQuoteBalance.reset(); }
    },
    {
      ns: 'rxRepetition', label: '复读',
      analyze: function (t, o) { return WA.rxRepetition.analyze(t, o); },
      view: function () { return WA.rxRepetition.view(); },
      stat: function () { return WA.rxRepetition.stat(); },
      getSettings: function () { return WA.rxRepetition.getSettings(); },
      setSettings: function (p) { return WA.rxRepetition.setSettings(p); },
      reset: function () { return WA.rxRepetition.reset(); }
    },
    {
      ns: 'rxClauseChain', label: '逗号链',
      analyze: function (t, o) { return WA.rxClauseChain.analyze(t, o); },
      view: function () { return WA.rxClauseChain.view(); },
      stat: function () { return WA.rxClauseChain.stat(); },
      getSettings: function () { return WA.rxClauseChain.getSettings(); },
      setSettings: function (p) { return WA.rxClauseChain.setSettings(p); },
      reset: function () { return WA.rxClauseChain.reset(); }
    },
    {
      ns: 'rxPronounLoad', label: '指代',
      analyze: function (t, o) { return WA.rxPronounLoad.analyze(t, o); },
      view: function () { return WA.rxPronounLoad.view(); },
      stat: function () { return WA.rxPronounLoad.stat(); },
      getSettings: function () { return WA.rxPronounLoad.getSettings(); },
      setSettings: function (p) { return WA.rxPronounLoad.setSettings(p); },
      reset: function () { return WA.rxPronounLoad.reset(); }
    },
    {
      ns: 'rxConnectiveDensity', label: '连接词',
      analyze: function (t, o) { return WA.rxConnectiveDensity.analyze(t, o); },
      view: function () { return WA.rxConnectiveDensity.view(); },
      stat: function () { return WA.rxConnectiveDensity.stat(); },
      getSettings: function () { return WA.rxConnectiveDensity.getSettings(); },
      setSettings: function (p) { return WA.rxConnectiveDensity.setSettings(p); },
      reset: function () { return WA.rxConnectiveDensity.reset(); }
    },
    {
      ns: 'rxNumeralLoad', label: '数值',
      analyze: function (t, o) { return WA.rxNumeralLoad.analyze(t, o); },
      view: function () { return WA.rxNumeralLoad.view(); },
      stat: function () { return WA.rxNumeralLoad.stat(); },
      getSettings: function () { return WA.rxNumeralLoad.getSettings(); },
      setSettings: function (p) { return WA.rxNumeralLoad.setSettings(p); },
      reset: function () { return WA.rxNumeralLoad.reset(); }
    },
    {
      ns: 'rxAdverbLoad', label: '副词',
      analyze: function (t, o) { return WA.rxAdverbLoad.analyze(t, o); },
      view: function () { return WA.rxAdverbLoad.view(); },
      stat: function () { return WA.rxAdverbLoad.stat(); },
      getSettings: function () { return WA.rxAdverbLoad.getSettings(); },
      setSettings: function (p) { return WA.rxAdverbLoad.setSettings(p); },
      reset: function () { return WA.rxAdverbLoad.reset(); }
    },
    {
      ns: 'rxClicheDensity', label: '套话',
      analyze: function (t, o) { return WA.rxClicheDensity.analyze(t, o); },
      view: function () { return WA.rxClicheDensity.view(); },
      stat: function () { return WA.rxClicheDensity.stat(); },
      getSettings: function () { return WA.rxClicheDensity.getSettings(); },
      setSettings: function (p) { return WA.rxClicheDensity.setSettings(p); },
      reset: function () { return WA.rxClicheDensity.reset(); }
    },
    {
      ns: 'rxSensorySpread', label: '感官',
      analyze: function (t, o) { return WA.rxSensorySpread.analyze(t, o); },
      view: function () { return WA.rxSensorySpread.view(); },
      stat: function () { return WA.rxSensorySpread.stat(); },
      getSettings: function () { return WA.rxSensorySpread.getSettings(); },
      setSettings: function (p) { return WA.rxSensorySpread.setSettings(p); },
      reset: function () { return WA.rxSensorySpread.reset(); }
    },
    {
      ns: 'rxActionVerb', label: '动作',
      analyze: function (t, o) { return WA.rxActionVerb.analyze(t, o); },
      view: function () { return WA.rxActionVerb.view(); },
      stat: function () { return WA.rxActionVerb.stat(); },
      getSettings: function () { return WA.rxActionVerb.getSettings(); },
      setSettings: function (p) { return WA.rxActionVerb.setSettings(p); },
      reset: function () { return WA.rxActionVerb.reset(); }
    },
    {
      ns: 'rxPovMix', label: '人称',
      analyze: function (t, o) { return WA.rxPovMix.analyze(t, o); },
      view: function () { return WA.rxPovMix.view(); },
      stat: function () { return WA.rxPovMix.stat(); },
      getSettings: function () { return WA.rxPovMix.getSettings(); },
      setSettings: function (p) { return WA.rxPovMix.setSettings(p); },
      reset: function () { return WA.rxPovMix.reset(); }
    },
    {
      ns: 'rxTimeAnchor', label: '时间锚',
      analyze: function (t, o) { return WA.rxTimeAnchor.analyze(t, o); },
      view: function () { return WA.rxTimeAnchor.view(); },
      stat: function () { return WA.rxTimeAnchor.stat(); },
      getSettings: function () { return WA.rxTimeAnchor.getSettings(); },
      setSettings: function (p) { return WA.rxTimeAnchor.setSettings(p); },
      reset: function () { return WA.rxTimeAnchor.reset(); }
    },
    {
      ns: 'rxPlaceAnchor', label: '地点锚',
      analyze: function (t, o) { return WA.rxPlaceAnchor.analyze(t, o); },
      view: function () { return WA.rxPlaceAnchor.view(); },
      stat: function () { return WA.rxPlaceAnchor.stat(); },
      getSettings: function () { return WA.rxPlaceAnchor.getSettings(); },
      setSettings: function (p) { return WA.rxPlaceAnchor.setSettings(p); },
      reset: function () { return WA.rxPlaceAnchor.reset(); }
    },
    {
      ns: 'rxQuestionLoad', label: '问句',
      analyze: function (t, o) { return WA.rxQuestionLoad.analyze(t, o); },
      view: function () { return WA.rxQuestionLoad.view(); },
      stat: function () { return WA.rxQuestionLoad.stat(); },
      getSettings: function () { return WA.rxQuestionLoad.getSettings(); },
      setSettings: function (p) { return WA.rxQuestionLoad.setSettings(p); },
      reset: function () { return WA.rxQuestionLoad.reset(); }
    },
    {
      ns: 'rxTagDump', label: '标签泄漏',
      analyze: function (t, o) { return WA.rxTagDump.analyze(t, o); },
      view: function () { return WA.rxTagDump.view(); },
      stat: function () { return WA.rxTagDump.stat(); },
      getSettings: function () { return WA.rxTagDump.getSettings(); },
      setSettings: function (p) { return WA.rxTagDump.setSettings(p); },
      reset: function () { return WA.rxTagDump.reset(); }
    },
    // v2.620.0（V32）：中文特有的「的」连环：短句里多个「的」把一句压成定语套定语
    {
      ns: 'rxDeRun', label: '的连环',
      analyze: function (t, o) { return WA.rxDeRun.analyze(t, o); },
      view: function () { return WA.rxDeRun.view(); },
      stat: function () { return WA.rxDeRun.stat(); },
      getSettings: function () { return WA.rxDeRun.getSettings(); },
      setSettings: function (p) { return WA.rxDeRun.setSettings(p); },
      reset: function () { return WA.rxDeRun.reset(); }
    },
    // v2.620.0（V32）：句尾对话标签单调（三句都用「说道」）：标签是提示不是复读
    {
      ns: 'rxDialogueTag', label: '对白标签',
      analyze: function (t, o) { return WA.rxDialogueTag.analyze(t, o); },
      view: function () { return WA.rxDialogueTag.view(); },
      stat: function () { return WA.rxDialogueTag.stat(); },
      getSettings: function () { return WA.rxDialogueTag.getSettings(); },
      setSettings: function (p) { return WA.rxDialogueTag.setSettings(p); },
      reset: function () { return WA.rxDialogueTag.reset(); }
    },
    // v2.620.0（V32）：具体意象跨句反复（月光/影子）：短正文里复现更刺眼
    {
      ns: 'rxImageRepeat', label: '意象复现',
      analyze: function (t, o) { return WA.rxImageRepeat.analyze(t, o); },
      view: function () { return WA.rxImageRepeat.view(); },
      stat: function () { return WA.rxImageRepeat.stat(); },
      getSettings: function () { return WA.rxImageRepeat.getSettings(); },
      setSettings: function (p) { return WA.rxImageRepeat.setSettings(p); },
      reset: function () { return WA.rxImageRepeat.reset(); }
    },
    // v2.620.0（V32）：四类翻译腔句式：一个X的动作 / 对X进行Y / 被X所Y / 显得十分X
    {
      ns: 'rxTranslationese', label: '翻译腔',
      analyze: function (t, o) { return WA.rxTranslationese.analyze(t, o); },
      view: function () { return WA.rxTranslationese.view(); },
      stat: function () { return WA.rxTranslationese.stat(); },
      getSettings: function () { return WA.rxTranslationese.getSettings(); },
      setSettings: function (p) { return WA.rxTranslationese.setSettings(p); },
      reset: function () { return WA.rxTranslationese.reset(); }
    },
    // v2.620.0（V32）：一句里塞太多新信息（多个量词 + 顿号枚举）：读者记不住
    {
      ns: 'rxInfoDensity', label: '信息过密',
      analyze: function (t, o) { return WA.rxInfoDensity.analyze(t, o); },
      view: function () { return WA.rxInfoDensity.view(); },
      stat: function () { return WA.rxInfoDensity.stat(); },
      getSettings: function () { return WA.rxInfoDensity.getSettings(); },
      setSettings: function (p) { return WA.rxInfoDensity.setSettings(p); },
      reset: function () { return WA.rxInfoDensity.reset(); }
    },
    // v2.620.0（V32 叙事曲线 12 台（第 06–17 台））

    {
      ns: 'rxTensionCurve', label: '张力',
      analyze: function (t, o) { return WA.rxTensionCurve.analyze(t, o); },
      view: function () { return WA.rxTensionCurve.view(); },
      stat: function () { return WA.rxTensionCurve.stat(); },
      getSettings: function () { return WA.rxTensionCurve.getSettings(); },
      setSettings: function (p) { return WA.rxTensionCurve.setSettings(p); },
      reset: function () { return WA.rxTensionCurve.reset(); }
    }
    ,
    {
      ns: 'rxHookLoad', label: '钩子',
      analyze: function (t, o) { return WA.rxHookLoad.analyze(t, o); },
      view: function () { return WA.rxHookLoad.view(); },
      stat: function () { return WA.rxHookLoad.stat(); },
      getSettings: function () { return WA.rxHookLoad.getSettings(); },
      setSettings: function (p) { return WA.rxHookLoad.setSettings(p); },
      reset: function () { return WA.rxHookLoad.reset(); }
    }
    ,
    {
      ns: 'rxChapterBeat', label: '节拍',
      analyze: function (t, o) { return WA.rxChapterBeat.analyze(t, o); },
      view: function () { return WA.rxChapterBeat.view(); },
      stat: function () { return WA.rxChapterBeat.stat(); },
      getSettings: function () { return WA.rxChapterBeat.getSettings(); },
      setSettings: function (p) { return WA.rxChapterBeat.setSettings(p); },
      reset: function () { return WA.rxChapterBeat.reset(); }
    }
    ,
    {
      ns: 'rxBeatDensity', label: '节拍密度',
      analyze: function (t, o) { return WA.rxBeatDensity.analyze(t, o); },
      view: function () { return WA.rxBeatDensity.view(); },
      stat: function () { return WA.rxBeatDensity.stat(); },
      getSettings: function () { return WA.rxBeatDensity.getSettings(); },
      setSettings: function (p) { return WA.rxBeatDensity.setSettings(p); },
      reset: function () { return WA.rxBeatDensity.reset(); }
    }
    ,
    {
      ns: 'rxSceneCut', label: '硬切',
      analyze: function (t, o) { return WA.rxSceneCut.analyze(t, o); },
      view: function () { return WA.rxSceneCut.view(); },
      stat: function () { return WA.rxSceneCut.stat(); },
      getSettings: function () { return WA.rxSceneCut.getSettings(); },
      setSettings: function (p) { return WA.rxSceneCut.setSettings(p); },
      reset: function () { return WA.rxSceneCut.reset(); }
    }
    ,
    {
      ns: 'rxTransitionQuality', label: '过渡',
      analyze: function (t, o) { return WA.rxTransitionQuality.analyze(t, o); },
      view: function () { return WA.rxTransitionQuality.view(); },
      stat: function () { return WA.rxTransitionQuality.stat(); },
      getSettings: function () { return WA.rxTransitionQuality.getSettings(); },
      setSettings: function (p) { return WA.rxTransitionQuality.setSettings(p); },
      reset: function () { return WA.rxTransitionQuality.reset(); }
    }
    ,
    {
      ns: 'rxEmotionArc', label: '情绪弧',
      analyze: function (t, o) { return WA.rxEmotionArc.analyze(t, o); },
      view: function () { return WA.rxEmotionArc.view(); },
      stat: function () { return WA.rxEmotionArc.stat(); },
      getSettings: function () { return WA.rxEmotionArc.getSettings(); },
      setSettings: function (p) { return WA.rxEmotionArc.setSettings(p); },
      reset: function () { return WA.rxEmotionArc.reset(); }
    }
    ,
    {
      ns: 'rxSetupPayoff', label: '铺垫',
      analyze: function (t, o) { return WA.rxSetupPayoff.analyze(t, o); },
      view: function () { return WA.rxSetupPayoff.view(); },
      stat: function () { return WA.rxSetupPayoff.stat(); },
      getSettings: function () { return WA.rxSetupPayoff.getSettings(); },
      setSettings: function (p) { return WA.rxSetupPayoff.setSettings(p); },
      reset: function () { return WA.rxSetupPayoff.reset(); }
    }
    ,
    {
      ns: 'rxForeshadowDebt', label: '伏笔',
      analyze: function (t, o) { return WA.rxForeshadowDebt.analyze(t, o); },
      view: function () { return WA.rxForeshadowDebt.view(); },
      stat: function () { return WA.rxForeshadowDebt.stat(); },
      getSettings: function () { return WA.rxForeshadowDebt.getSettings(); },
      setSettings: function (p) { return WA.rxForeshadowDebt.setSettings(p); },
      reset: function () { return WA.rxForeshadowDebt.reset(); }
    }
    ,
    {
      ns: 'rxPromiseLedger', label: '承诺',
      analyze: function (t, o) { return WA.rxPromiseLedger.analyze(t, o); },
      view: function () { return WA.rxPromiseLedger.view(); },
      stat: function () { return WA.rxPromiseLedger.stat(); },
      getSettings: function () { return WA.rxPromiseLedger.getSettings(); },
      setSettings: function (p) { return WA.rxPromiseLedger.setSettings(p); },
      reset: function () { return WA.rxPromiseLedger.reset(); }
    }
    ,
    {
      ns: 'rxProseVoice', label: '文风',
      analyze: function (t, o) { return WA.rxProseVoice.analyze(t, o); },
      view: function () { return WA.rxProseVoice.view(); },
      stat: function () { return WA.rxProseVoice.stat(); },
      getSettings: function () { return WA.rxProseVoice.getSettings(); },
      setSettings: function (p) { return WA.rxProseVoice.setSettings(p); },
      reset: function () { return WA.rxProseVoice.reset(); }
    }
    ,
    {
      ns: 'rxParagraphFlow', label: '段衔接',
      analyze: function (t, o) { return WA.rxParagraphFlow.analyze(t, o); },
      view: function () { return WA.rxParagraphFlow.view(); },
      stat: function () { return WA.rxParagraphFlow.stat(); },
      getSettings: function () { return WA.rxParagraphFlow.getSettings(); },
      setSettings: function (p) { return WA.rxParagraphFlow.setSettings(p); },
      reset: function () { return WA.rxParagraphFlow.reset(); }
    },
    // v2.620.0（V32-18）：利害账本
    {
      ns: 'rxStakesLedger', label: '利害',
      analyze: function (t, o) { return WA.rxStakesLedger.analyze(t, o); },
      view: function () { return WA.rxStakesLedger.view(); },
      stat: function () { return WA.rxStakesLedger.stat(); },
      getSettings: function () { return WA.rxStakesLedger.getSettings(); },
      setSettings: function (p) { return WA.rxStakesLedger.setSettings(p); },
      reset: function () { return WA.rxStakesLedger.reset(); }
    }
  ];

  // dropTurn 曾在这里声明并进了 bounds，但全文件零实现 ⇒ 它是一个**声明了却从不生效的
  //   设置口**（面板能改、改了没反应）。按仓规删除而不是保留：假口比没有口更坏。
  const DEF = { enabled: false, maxLines: 4, includeWatch: true };
  const __REG = { key: LS_KEY, def: DEF, module: 'rxCraftBrief',
    bounds: { maxLines: [1, 10] } };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { built: 0, disabled: 0, noSample: 0, refused: 0, lastReason: '', lastAt: 0, faults: {} };
  let last = null;

  function fault(face, e) { stat.faults[face] = String((e && e.message) || e).slice(0, 140); }
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try { return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {})); }
    catch (e) { fault('settings', e); return Object.assign({}, DEF); }
  }

  /** 最后一条 AI 正文。**只认 !is_user**；玩家输入不算样本。 */
  function lastAssistantText() {
    try {
      const w = WA.mainWin || root;
      const c = w.SillyTavern && w.SillyTavern.getContext ? w.SillyTavern.getContext() : null;
      const chat = (c && c.chat) || [];
      for (let i = chat.length - 1; i >= 0; i -= 1) {
        const m = chat[i];
        if (m && !m.is_user && typeof m.mes === 'string' && m.mes.trim()) {
          return { ok: true, text: m.mes, index: i };
        }
      }
      return { ok: false, reason: 'no-sample' };
    } catch (e) { fault('chat', e); return { ok: false, reason: 'chat-threw' }; }
  }

  /**
   * 跑一遍 18 台（只跑 enabled 的）。
   * @returns {{rows, skipped, missing}}
   */
  function runUnits(text, opts) {
    const rows = [];
    const skipped = [];
    const missing = [];
    for (let i = 0; i < UNITS.length; i += 1) {
      const u = UNITS[i];
      const eng = WA[u.ns];
      // 存在性仍按 WA 命名空间实测（不靠 wrapper 自证），缺台径记 missing。
      if (!eng || typeof eng.analyze !== 'function') { missing.push(u.ns); continue; }
      // 【总台与分台的双闸语义】总台自己 enabled 是**用户那一个开关**；
      //   18 台各自的 enabled 默认 false（它们不该在没人叫的时候自己跑）。
      //   于是总台开启时必须显式传 force:true —— 否则 18 台一律 disabled，
      //   总台恒报 no-unit-enabled，用户打开开关什么也不会发生（本版实测）。
      //   反过来，某一台被**显式**关掉（enabled===false 且用户改过）仍尊重它：
      //   这里只认「默认关」，不覆盖「用户关」。判据靠 def.enabled 是否为 true。
      const o2 = Object.assign({ force: true }, opts || {});
      let r = null;
      try { r = u.analyze(text, o2); }   // 显式成员引用（与上面声明同源）
      catch (e) { fault(u.ns, e); skipped.push({ ns: u.ns, reason: 'threw' }); continue; }
      if (!r || r.ok !== true) { skipped.push({ ns: u.ns, reason: (r && r.reason) || 'no-verdict' }); continue; }
      rows.push({ ns: u.ns, label: u.label, band: r.band, reading: r.reading, why: r.why, order: i });
    }
    return { rows: rows, skipped: skipped, missing: missing };
  }

  const SEVERITY = { alarm: 2, watch: 1, ok: 0, unknown: 0 };

  /**
   * 只读快照（面板/诊断用）：跑一遍但**不生成提示**、不入注入。
   * @param {string} [text] 省略时取最后一条 AI 正文
   */
  function inspect(text) {
    const cfg = settings();
    let sample = null;
    // 【显式入参与「没传」必须分开】初版把 inspect(text) 的入参统一当「可选」：
    //   传 '' 会被当成「没传」而回退去读聊天记录 —— 于是「没有样本」这条判据
    //   在传空串时**永远测不出来**（inspect('') 返回的是上一轮的读数）。
    //   现口径：传了字符串就**只认它**（空串 ⇒ no-sample），没传才去读聊天。
    if (typeof text === 'string') {
      sample = text.trim() ? { ok: true, text: text, index: -1 } : { ok: false, reason: 'no-sample' };
    } else {
      sample = lastAssistantText();
    }
    if (!sample.ok) return { ok: false, reason: sample.reason, units: 0, rows: [], skipped: [] };
    const run = runUnits(sample.text, { round: null, force: true });
    const sorted = run.rows.slice().sort(function (a, b) {
      return (SEVERITY[b.band] - SEVERITY[a.band]) || (a.order - b.order);
    });
    return {
      ok: true, enabled: !!cfg.enabled, chars: sample.text.length, index: sample.index,
      units: run.rows.length, rows: sorted, skipped: run.skipped, missing: run.missing,
      counts: {
        alarm: run.rows.filter(function (r) { return r.band === 'alarm'; }).length,
        watch: run.rows.filter(function (r) { return r.band === 'watch'; }).length,
        ok: run.rows.filter(function (r) { return r.band === 'ok'; }).length
      }
    };
  }

  /** 把一条读数写成一句能照着改的话（**不带实现术语**）。 */
  function sentenceOf(r) {
    const d = r.reading || {};
    switch (r.ns) {
      case 'rxSentenceLength':
        return '上一轮 ' + (d.overLong || 0) + '/' + (d.sentences || 0) + ' 句超过 ' + (d.longChars || 45) + ' 字（均值 ' + (d.meanChars || 0) + '）—— 断成短句';
      case 'rxParagraphMass':
        return '上一轮最长一段 ' + (d.maxChars || 0) + ' 字、均值 ' + (d.meanChars || 0) + ' 字 —— 段落再薄一点';
      case 'rxDialogueRatio':
        return '上一轮对白占 ' + Math.round((d.ratio || 0) * 100) + '% —— 补上另一头（' + ((d.ratio || 0) < 0.08 ? '让人开口' : '给一个动作与场景') + '）';
      case 'rxQuoteBalance':
        return '上一轮有 ' + (d.unterminated || 0) + ' 处引号未闭合 —— 先把引号配上';
      case 'rxRepetition':
        return '上一轮重复多出 ' + (d.extraChars || 0) + ' 字（最多「' + (d.top || '') + '」×' + (d.topCount || 0) + '）—— 换个说法';
      case 'rxClauseChain':
        return '上一轮 ' + (d.chained || 0) + ' 句是一逗到底（最深 ' + (d.worstCommas || 0) + ' 个逗号）—— 中间断开';
      case 'rxPronounLoad':
        return '上一轮连续 ' + (d.runLongest || 0) + ' 句以代词起首 —— 有几句改回名字';
      case 'rxConnectiveDensity':
        return '上一轮每句 ' + (d.perSentence || 0) + ' 个连接词 —— 少解释因果，直接写发生';
      case 'rxNumeralLoad':
        return '上一轮每句 ' + (d.perSentence || 0) + ' 个数字 —— 读数留到结算，正文只写后果';
      case 'rxAdverbLoad':
        return '上一轮副词 ' + (d.hits || 0) + ' 个（单句最多 ' + (d.maxPerSentence || 0) + '）—— 去掉叠词，用动作代替程度';
      case 'rxClicheDensity':
        return '上一轮套话 ' + (d.hits || 0) + ' 处 —— 换成这一场独有的细节';
      case 'rxSensorySpread':
        return '上一轮五感只用到 ' + (d.cover || 0) + '/' + (d.total || 5) + ' 种 —— 至少补上声音或温度';
      case 'rxActionVerb':
        return '上一轮动作动词 ' + (d.hits || 0) + ' 个 —— 让某个人真的动一下';
      case 'rxPovMix':
        return '上一轮叙述里第一人称 ' + (d.first || 0) + ' 次、第三人称 ' + (d.third || 0) + ' 次 —— 统一视角';
      case 'rxTimeAnchor':
        return '上一轮每段只有 ' + (d.perParagraph || 0) + ' 个时间词 —— 说清这是"现在"还是"那时"';
      case 'rxPlaceAnchor':
        return '上一轮每段只有 ' + (d.perParagraph || 0) + ' 个空间词 —— 让人站在一个具体的地方';
      case 'rxQuestionLoad':
        return '上一轮 ' + Math.round((d.ratio || 0) * 100) + '% 的句子是问句 —— 别用问句代替揭示';
      // v2.620.0（V32）：五台中文文本病的可执行说法（与 UNITS 同批登记）
      case 'rxDeRun':
        return '上一轮最重一句有 ' + (d.worst || 0) + ' 个「的」（每 10 字 ' + (d.perTen || 0) + ' 个）—— 把定语拆成两句话';
      case 'rxDialogueTag':
        return '上一轮连续 ' + (d.worstRun || 0) + ' 次用同一个对白标签' + (d.worstTag ? '（「' + d.worstTag + '」）' : '') + ' —— 换成动作或语气';
      case 'rxImageRepeat':
        return '上一轮「' + (d.top || '-') + '」跨 ' + (d.topSentences || 0) + ' 句反复 —— 换一个具体的物';
      case 'rxTranslationese':
        return '上一轮翻译腔句式 ' + (d.hits || 0) + ' 处（每千字 ' + (d.perKChars || 0) + '）—— 按中文说：谁做了什么';
      case 'rxInfoDensity':
        return '上一轮每句 ' + (d.perSentence || 0) + ' 件新事（最密一句 ' + (d.worst || 0) + ' 件）—— 分两段交代，留一点喘息';
      // v2.620.0（V32 叙事曲线 12 台（第 06–17 台））
      case 'rxTensionCurve':
        return '上一轮张力分 ' + (d.score || 0) + '，停 ' + (d.stall || 1) + ' 回合没起伏 —— 把局势逼紧一点';
      case 'rxHookLoad':
        return '上一轮收尾钩型「' + (d.type || 'none') + '」，同型连 ' + (d.sameRun || 1) + ' 回合 —— 换个停法';
      case 'rxChapterBeat':
        return '上一轮最长一拍 ' + (d.maxBeat || 0) + ' 句 —— 中途换景或换时';
      case 'rxBeatDensity':
        return '上一轮每千字 ' + (d.perKChars || 0) + ' 拍 —— 节拍再密（或疏）一点';
      case 'rxSceneCut':
        return '上一轮 ' + (d.hardCut || 0) + ' 段直接跳场景 —— 加一句过渡';
      case 'rxTransitionQuality':
        return '上一轮 ' + (d.cuts || 0) + ' 个切点只有 ' + (d.covered || 0) + ' 个带过渡 —— 补一句「片刻后」';
      case 'rxEmotionArc':
        return '上一轮情绪反转 ' + (d.flips || 0) + ' 次 —— 收一收';
      case 'rxSetupPayoff':
        return '上一轮 ' + (d.onlyOnce || 0) + ' 个专名只提了一次 —— 要么回收，要么删';
      case 'rxForeshadowDebt':
        return '上一轮开了 ' + (d.opens || 0) + ' 处伏笔只回收 ' + (d.pays || 0) + ' 处 —— 这一轮还一条';
      case 'rxPromiseLedger':
        return '上一轮承诺 ' + (d.promises || 0) + ' 处、兑现 ' + (d.kept || 0) + ' 处 —— 让人物做到';
      case 'rxProseVoice':
        return '上一轮句均长 ' + (d.meanChars || 0) + '，较上回合波动 ' + (d.jump || 0) + ' —— 保持同一支笔';
      case 'rxParagraphFlow':
        return '上一轮 ' + (d.noFlow || 0) + ' 个段首没有承接 —— 用「他/然后/于是」接上';
      case 'rxStakesLedger':
        return '上一轮利害表达 ' + (d.hits || 0) + ' 处（每千字 ' + (d.perKChars || 0) + '）—— 说清这一次会失去什么';
      case 'rxTagDump':
        return '上一轮有 ' + (d.readings || 0) + ' 处系统读数漏进正文（' + ((d.sample || []).join('、') || '-') + '）—— 把它们移出正文';
      default:
        return (r.label || r.ns) + '：' + (r.why || '');
    }
  }

  /**
   * 生成注入块。**只在 enabled 且拿到样本时非空**。
   * @param {object} [opts] { round?, text? }  text 省略时取宿主最后一条 AI 正文
   * @returns {string}
   */
  function buildBlock(opts) {
    const cfg = settings();
    if (!cfg.enabled) { stat.disabled += 1; stat.lastReason = 'disabled'; return ''; }
    const o = opts || {};
    let sample = null;
    // 与 inspect 同一条口径：传了字符串就只认它（空串 ⇒ no-sample），没传才读聊天。
    if (typeof o.text === 'string') {
      sample = o.text.trim() ? { ok: true, text: o.text, index: -1 } : { ok: false, reason: 'no-sample' };
    } else {
      sample = lastAssistantText();
    }
    if (!sample.ok) {
      stat.noSample += 1; stat.lastReason = sample.reason || 'no-sample';
      last = { ok: false, reason: stat.lastReason };
      return '';
    }
    // 【v2.619.0 实测真缺陷】这里曾不传 force：18 台的 enabled 默认全为 false，
    //   于是总台开着、18 台全藏着 ⇒ run.rows 恒为空 ⇒ 返回 no-unit-enabled ⇒ **空串**。
    //   表现就是「开关点了没反应」，与 v2.38.0 的 echoes 同族。
    //   口径：**总台是这个功能的唯一开关**，18 台的 enabled 只管「单台诊断」；
    //   总台开着就该代它们跑（force 只让分析执行，不改任何一台的 enabled，也不写盘）。
    const run = runUnits(sample.text, { round: (typeof o.round === 'number' ? o.round : null), chatId: o.chatId, force: !!cfg.enabled });
    if (!run.rows.length) {
      stat.refused += 1; stat.lastReason = 'no-unit-enabled';
      last = { ok: false, reason: 'no-unit-enabled', skipped: run.skipped, missing: run.missing };
      return '';
    }
    const pool = run.rows.filter(function (r) { return r.band === 'alarm' || (cfg.includeWatch && r.band === 'watch'); });
    if (!pool.length) {
      stat.built += 1; stat.lastReason = 'clean';
      last = { ok: true, band: 'ok', lines: [], counts: { alarm: 0, watch: 0 } };
      return '';
    }
    const sorted = pool.slice().sort(function (a, b) {
      return (SEVERITY[b.band] - SEVERITY[a.band]) || (a.order - b.order);
    });
    const cap = Math.max(1, Math.min(10, Number(cfg.maxLines) || DEF.maxLines));
    const picked = sorted.slice(0, cap);
    const lines = picked.map(function (r, i) { return (i + 1) + '. ' + sentenceOf(r); });
    const out = [
      '【上一轮的写法，这一轮改】',
      lines.join('\n'),
      (sorted.length > picked.length ? '（另有 ' + (sorted.length - picked.length) + ' 条次要问题，不逐条列）' : '')
    ].filter(Boolean).join('\n');
    stat.built += 1;
    stat.lastReason = 'built';
    stat.lastAt = clockWall();
    last = {
      ok: true,
      band: picked.some(function (r) { return r.band === 'alarm'; }) ? 'alarm' : 'watch',
      lines: lines,
      picked: picked.map(function (r) { return { ns: r.ns, band: r.band, why: r.why }; }),
      counts: {
        alarm: run.rows.filter(function (r) { return r.band === 'alarm'; }).length,
        watch: run.rows.filter(function (r) { return r.band === 'watch'; }).length
      },
      skipped: run.skipped,
      missing: run.missing,
      chars: out.length
    };
    return out;
  }

  function view() {
    const cfg = settings();
    const ins = inspect();
    return {
      version: VERSION,
      enabled: !!cfg.enabled,
      settings: cfg,
      band: cfg.enabled ? ((last && last.band) || 'unknown') : 'disabled',
      last: last ? JSON.parse(JSON.stringify(last)) : null,
      units: UNITS.map(function (u) {
        const e = WA[u.ns];
        const v = e && typeof e.view === 'function' ? e.view() : null;
        return { ns: u.ns, label: u.label, loaded: !!e, enabled: v ? v.enabled : false, band: v ? v.band : 'missing', reading: v ? v.reading : null, why: v ? v.why : '' };
      }),
      inspect: ins.ok ? { ok: true, chars: ins.chars, index: ins.index, counts: ins.counts, rows: ins.rows } : { ok: false, reason: ins.reason },
      storeWrites: 0,
      stat: Object.assign({}, stat, { faults: Object.assign({}, stat.faults) })
    };
  }

  WA.rxCraftBrief = {
    VERSION: VERSION,
    // NS 曾在这里挂一份字面量，但 view().ns 已是同一个读数的真实口，
    //   全仓零引用 ⇒ 按 O8 口径删除冗余副本（不登记）。
    UNITS: UNITS.map(function (u) { return u.ns; }),
    buildBlock: buildBlock,
    inspect: inspect,
    // sentenceOf 只服务 inspect()/buildBlock() 的内部排序，产品与测试都零引用 ⇒
    //   按 O8 口径属**过度导出**，删除而不是登记（登记留给「有用途、暂无消费者」的口）。
    view: view,
    getSettings: function () { return settings(); },
    setSettings: function (patch) {
      if (!WA.settingsBus) return { ok: false, reason: 'settings-bus-absent' };
      try {
        const next = WA.settingsBus.normalize(__REG, Object.assign({}, DEF, settings(), patch || {}));
        WA.settingsBus.saveOrThrow(__REG, next);
        return { ok: true, settings: settings() };
      } catch (e) { return { ok: false, reason: 'save-failed', error: String((e && e.message) || e) }; }
    },
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/rx-craft-brief.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/rx-craft-brief 已加载（' + VERSION + '）');
})();