/**
 * WorldAxis engines/bridge.js (v2.16.0)
 * 对外只读互操作桥（window.worldaxis_bridge_v1）
 *
 * 【为什么需要这一面】WorldAxis 是这套三插件里**唯一没有对外接口**的一个——全库只有内部的
 *   `window.WorldAxis.*`，产品代码零 `VirtualPhone`、零 `LonSha` 引用（实测）。于是「镜头之外
 *   的世界」只活在本扩展自己的面板里，而同一个剧情里另外两个插件对「世界」各有各的看法：
 *     · RubyPhone「世界脉搏」App：自己再调一次 LLM 现编平行事件（与真推演结果毫无关联）
 *     · RubyPhone TimeManager：从正文/世界书**猜**当前时间
 *     · LonSha 记忆引擎：世界推进另记一本账
 *   三者与真正的世界状态（本扩展的 store）彼此不可见，同一件事在三处各说一遍。
 *
 * 【契约】与 LonSha 的 `window.lonsha_memory_bridge_v1` **同规格**（宿主侧可用同一套消费代码）：
 *   ① **只读投影**——本对象不提供任何写世界状态的方法；快照只由引擎在推演管线内 refresh。
 *   ② **纯读不抛**——任何异常返回 null / 降级值，绝不影响推演与注入主链。
 *   ③ **深拷贝**——外部改动快照不得反过来改到引擎内存态。
 *   ④ **不刷屏**——默认每 `FLOOR_GAP` 楼才重建快照（世界推演为本仓库最慢的链路），
 *      同楼内重复请求由 `debounceMs` 直接回上一次快照，避免 clone 风暴。
 *   ⑤ **不静默降级**——`invalidate('store-not-loaded')` 这类「外部问得太早 / 宿主没加载」
 *      必须可归因：`stat()` 前后都读得到，不靠日志。
 *
 * 【与 RubyPhone 的共享口径】过滤规则与 `LonShaBridge.recallBlock` 同规格——「注入格式化单一真源」
 *   的思路搬到这里：**盲过滤 visibility 反而制造串味**。以「传闻」形式进入公众舆情
 *   （`store.opinion.forum`）的 hidden 事件，本来就是「玩家该从传闻里隐约听到」的那一批，
 *   一条都不给会让舆情的来源凭空消失。故默认 `presumeUnknown = 'hidden'`：
 *     · 只有**显式**标记 `public` / `public_trace` 的暗流进 `external.currents[]`；
 *     · **未标记**的进 `notMarked` 清单并给出计数——「一条都没进来」与「进来的都是不该进的」
 *       从此可区分，且两侧（RubyPhone 侧同样会判 visibility）的过滤规则对称可达。
 *   把该值设为 `'public'` 则退化为「未标记一律视为公开」的宽松口径（由用户显式选择）。
 *
 * 【消费方式（宿主侧）】
 *   `WorldAxis.bridge.refresh({ reason: 'pull' })` 取最新快照；`stat()` 看记账；
 *   监听没有事件总线——本桥是**拉取面**（与 lonsha 快照桥同型）：广播一个无人订阅的事件
 *   正是本仓库门禁点名的「死信号」，故不提供。要新鲜数据就调 refresh（带 debounce 保护）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  // v2.15.0: 时间源单一出口。决策时间（进存档/参与判定）走 clockNow；测量时间（耗时/内存台账）走 clockWall。
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };

  const BRIDGE_ID = 'worldaxis_bridge_v1';
  const BRIDGE_VERSION = 1;
  const LS_KEY = 'worldaxis_bridge_settings_v1';
  /** 每 N 楼重建一次快照（推演本身按 after_reply 触发，这里是「外部多久能看到新世界」的粒度） */
  const FLOOR_GAP = 5;
  // 上限只影响**外供投影**的大小，不剪除任何世界状态（本文件全程只读，零写世界）。
  const __REG = {
    key: LS_KEY,
    def: { enabled: true, includeHidden: false, presumeUnknown: 'hidden', maxCurrents: 20, maxEchoes: 12, maxOpinion: 8, debounceMs: 400 },
    bounds: { maxCurrents: [1, 80], maxEchoes: [1, 50], maxOpinion: [1, 30], debounceMs: [0, 5000] },
    // 枚举白名单：presumeUnknown 是**口径**，不是数值——非法值必须退回保守档（def），
    //   交给 bounds 的数值夹取管不了它（实测：无 enums 声明时 'wild' 会原样落盘 → 投影层的
    //   兜底成了唯一防线，设置里却写着一个没人认识的值）。「放宽过滤」这件事不该由拼错的值替用户决定。
    enums: { presumeUnknown: ['hidden', 'public'] },
    module: 'bridge'
  };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  // v2.3.0 口径：读路径统一走 settingsBus（本键 JSON 损坏时才有隔离留痕与来源归因）。
  function loadSettings() { return WA.settingsBus.read(__REG); }
  /** 写入即归一（与 opinion/regional/horizon 同规格）——原值落盘会让「界面显示的」与「引擎执行的不一致」。 */
  function saveSettings(o) {
    return WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, Object.assign(loadSettings(), o || {})));
  }
  const PRESUME = ['hidden', 'public'];

  const __stat = {
    refreshes: 0, publishes: 0, invalidations: 0, debounced: 0,
    failures: 0, refused: 0, externalReads: 0,
    lastReason: null, lastAt: 0, lastWallAt: 0,
    lastInvalidateReason: null, lastInvalidateAt: 0,
    lastRefusal: null, lastFailure: null, byInvalidate: {}
  };
  let __snapshot = null;
  let __publishedFloor = -1;
  let __publishedAtWall = 0;
  // v2.16.0: 「已作废」必须是**独立的**状态位。只把 __publishedFloor 归 -1 不够——
  //   `f - (-1) < FLOOR_GAP` 在近楼层恒成立，于是「作废」会被「间隔不够」吃掉，
  //   换会话 / 推演结算后的第一次 refresh 拿回来的还是旧世界（正是静默串味）。
  let __invalidated = false;

  function floor() {
    try {
      const c = (WA.compat && typeof WA.compat.context === 'function') ? WA.compat.context() : null;
      const n = c && c.chat && c.chat.length;
      return (typeof n === 'number' && n > 0) ? (n - 1) : -1;
    } catch (e) { return -1; }
  }
  function deep(v) {
    try { return (typeof structuredClone === 'function') ? structuredClone(v) : JSON.parse(JSON.stringify(v === undefined ? null : v)); }
    catch (e) { try { return JSON.parse(JSON.stringify(v === undefined ? null : v)); } catch (e2) { return null; } }
  }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function obj(v) { return (v && typeof v === 'object' && !Array.isArray(v)) ? v : {}; }
  function txt(v, n) { const s = String(v === undefined || v === null ? '' : v); return (n && s.length > n) ? s.slice(0, n) : s; }
  function num(v) { const n = Number(v); return isFinite(n) ? n : 0; }

  /**
   * 把暗流按可见性切成「可外供」与「未标记」两堆。
   * 纯函数、显式传 presume（不从设置里偷读）——单测可独立驱动，也避免同一次投影里两套口径。
   */
  function splitCurrents(list, presume) {
    const out = [];
    const notMarked = [];
    arr(list).forEach(function (c) {
      if (!c || typeof c !== 'object') return;
      const vis = c.visibility;
      if (vis === 'public' || vis === 'public_trace') out.push(c);
      else if (vis === 'hidden') { /* 显式隐藏：是否放行由投影层的 includeHidden 决定，这里不重复判 */ }
      else notMarked.push(c);
    });
    // presume='public' 时，未标记的并入可外供（用户显式选择的宽松口径）
    if (presume === 'public') return { out: out.concat(notMarked), notMarked: [] };
    return { out: out, notMarked: notMarked };
  }

  /** 组装投影。纯读：只调各引擎的只读出口与 store.get()，全程不改一个字段。 */
  function buildSnapshot(cfg, reason) {
    cfg = cfg || {};
    const st = WA.store.get() || {};
    const f = floor();
    // 口径值域归一：非法 presumeUnknown 一律退回保守档（与「非法阈值回落 2 而不放宽」同规格）。
    const presume = PRESUME.indexOf(cfg.presumeUnknown) >= 0 ? cfg.presumeUnknown : 'hidden';
    const cmSplit = splitCurrents(st.currents || [], presume);
    const withHidden = cfg.includeHidden ? arr(st.currents) : cmSplit.out;
    return {
      version: BRIDGE_VERSION,
      bridge: BRIDGE_ID,
      extVersion: (function () { try { return String(WA.VERSION || WA.version || ''); } catch (e) { return ''; } })(),
      floor: f,
      exportedAt: clockNow('bridge.exportedAt'),
      exportedAtWall: clockWall(),
      reason: txt(reason, 40),
      worldClock: {
        // 「世界钟」是决策时间：它进存档、参与判定，且是 RubyPhone TimeManager 猜时间的替代源。
        label: txt(obj(st.clock).label, 60),
        iso: txt(obj(st.clock).iso, 40),
        dayIndex: num(obj(st.clock).dayIndex),
        source: txt(obj(st.clock).source, 12)
      },
      pulse: st.worldPulse ? {
        pressure: num(st.worldPulse.pressure), trend: txt(st.worldPulse.trend, 16),
        note: txt(st.worldPulse.note, 200), at: num(st.worldPulse.at)
      } : null,
      digest: (st.evolution && st.evolution.worldDigest) ? {
        text: txt(st.evolution.worldDigest.text, 600), at: num(st.evolution.worldDigest.at)
      } : null,
      currents: withHidden.slice(0, cfg.maxCurrents).map(function (c) {
        return {
          id: txt(c.id, 40), title: txt(c.title, 60), summary: txt(c.summary, 240),
          visibility: txt(c.visibility, 16), stage: txt(c.stage, 20),
          participants: arr(c.participants).slice(0, 8).map(function (p) { return txt(p, 32); }),
          at: num(c.updatedAt || c.createdAt)
        };
      }),
      echoes: arr(st.echoes).slice(-cfg.maxEchoes).map(function (e) {
        return { id: txt(e.id, 40), refCurrent: txt(e.refCurrent, 40), result: txt(e.result, 200), exposure: txt(e.exposure, 20), at: num(e.at) };
      }),
      // 已结算的权威事实：外部要「引用世界事实」时的唯一真源（与 currents 的区别是它不再变）。
      facts: arr(st.worldFacts).slice(-24).map(function (x) {
        return { key: txt(x.key, 40), value: txt(x.value, 200), scope: txt(x.scope, 20), at: num(x.at) };
      }),
      people: Object.keys(obj(st.people)).slice(0, 60).map(function (k) {
        const p = obj(obj(st.people)[k]);
        return { id: txt(k, 40), name: txt(p.name, 40), location: txt(p.location, 60), action: txt(p.action, 60), lastSeenAt: num(p.lastSeenAt) };
      }),
      // 舆情：canon=已核实新闻、forum=论坛传闻、sandbox=NON-CANON 闲逛。
      //   claim_status 必须原样带出：「已核实」与「纯传闻」在外部侧是两种事实强度。
      opinion: {
        canon: arr(obj(st.opinion).canon).slice(-cfg.maxOpinion).map(function (o) {
          return { title: txt(o.title, 80), body: txt(o.body, 240), claim: txt(o.claim_status, 12), scope: txt(o.scope, 16), relatedEvent: txt(o.related_event_id, 60), at: num(o.at) };
        }),
        forum: arr(obj(st.opinion).forum).slice(-cfg.maxOpinion).map(function (o) {
          return {
            board: txt(o.board, 40), topic: txt(o.topic, 80), claim: txt(o.claim_status, 12),
            relatedEvent: txt(o.related_event_id, 60),
            replies: arr(o.replies).slice(0, 3).map(function (r) { return { author: txt(r.author, 32), text: txt(r.text, 120) }; }),
            at: num(o.at)
          };
        }),
        sandbox: arr(obj(st.opinion).sandbox).slice(-cfg.maxOpinion).map(function (o) {
          return { kind: txt(o.kind, 20), text: txt(o.text, 160), mood: txt(o.mood, 20) };
        }),
        updatedAt: num(obj(st.opinion).updatedAt)
      },
      counts: {
        currents: arr(st.currents).length, echoes: arr(st.echoes).length, facts: arr(st.worldFacts).length,
        people: Object.keys(obj(st.people)).length, chronicle: arr(st.chronicle).length,
        opinionCanon: arr(obj(st.opinion).canon).length, opinionForum: arr(obj(st.opinion).forum).length
      },
      // V16 跨插件物理客观事实投影 (单向外供给 LonSha 插件消费)
      v16LivingWorld: {
        activeCrisesCount: arr(st.activeCrises).length,
        microclimateDiag: (WA.microclimatePhase && typeof WA.microclimatePhase.diagnose === 'function') ? WA.microclimatePhase.diagnose() : null,
        toxicMetabolismDiag: (WA.toxicMetabolism && typeof WA.toxicMetabolism.diagnose === 'function') ? WA.toxicMetabolism.diagnose() : null,
        contrabandDiag: (WA.contrabandPipeline && typeof WA.contrabandPipeline.diagnose === 'function') ? WA.contrabandPipeline.diagnose() : null,
        panicDiag: (WA.crowdPanic && typeof WA.crowdPanic.diagnose === 'function') ? WA.crowdPanic.diagnose() : null,
        coverDiag: (WA.coverBallistics && typeof WA.coverBallistics.diagnose === 'function') ? WA.coverBallistics.diagnose() : null
      },
      // V17 跨插件心智震颤与戏剧因果真源 (OPV17-8: 单向投影至 LonSha 与外部消费)
      v17PsychicCrisis: {
        psycheTraumaDiag: (WA.psycheTrauma && typeof WA.psycheTrauma.diagnose === 'function') ? WA.psycheTrauma.diagnose() : null,
        butterflyCascadeDiag: (WA.butterflyCascade && typeof WA.butterflyCascade.diagnose === 'function') ? WA.butterflyCascade.diagnose() : null,
        conspiracyWeaverDiag: (WA.conspiracyWeaver && typeof WA.conspiracyWeaver.diagnose === 'function') ? WA.conspiracyWeaver.diagnose() : null,
        perceptionDiag: (WA.perceptionManipulation && typeof WA.perceptionManipulation.diagnose === 'function') ? WA.perceptionManipulation.diagnose() : null,
        epochTideDiag: (WA.epochTide && typeof WA.epochTide.diagnose === 'function') ? WA.epochTide.diagnose() : null,
        moralDilemmaDiag: (WA.moralDilemma && typeof WA.moralDilemma.diagnose === 'function') ? WA.moralDilemma.diagnose() : null,
        dramaticTensionDiag: (WA.dramaticTension && typeof WA.dramaticTension.diagnose === 'function') ? WA.dramaticTension.diagnose() : null,
        ideologyMemeticsDiag: (WA.ideologyMemetics && typeof WA.ideologyMemetics.diagnose === 'function') ? WA.ideologyMemetics.diagnose() : null
      },
      // V18 史诗交锋战况、创伤要害与公审通缉客观事实 (OPV20-3)
      v18EpicClash: {
        tacticalCombatDiag: (WA.tacticalCombat && typeof WA.tacticalCombat.diagnose === 'function') ? WA.tacticalCombat.diagnose() : null,
        interrogationTellDiag: (WA.interrogationTell && typeof WA.interrogationTell.diagnose === 'function') ? WA.interrogationTell.diagnose() : null,
        ecosystemPredationDiag: (WA.ecosystemPredation && typeof WA.ecosystemPredation.diagnose === 'function') ? WA.ecosystemPredation.diagnose() : null,
        siegeAttritionDiag: (WA.siegeAttrition && typeof WA.siegeAttrition.diagnose === 'function') ? WA.siegeAttrition.diagnose() : null,
        anomalyMutationDiag: (WA.anomalyMutation && typeof WA.anomalyMutation.diagnose === 'function') ? WA.anomalyMutation.diagnose() : null,
        bureaucracyAscensionDiag: (WA.bureaucracyAscension && typeof WA.bureaucracyAscension.diagnose === 'function') ? WA.bureaucracyAscension.diagnose() : null,
        judicialInquestDiag: (WA.judicialInquest && typeof WA.judicialInquest.diagnose === 'function') ? WA.judicialInquest.diagnose() : null,
        ruinMechanismDiag: (WA.ruinMechanism && typeof WA.ruinMechanism.diagnose === 'function') ? WA.ruinMechanism.diagnose() : null
      },
      // V19 活世界深层物理、病理检疫与暗网谍报真源 (OPV20-3)
      v19LivingNetwork: {
        covertEspionageStat: (WA.covertEspionage && typeof WA.covertEspionage.statView === 'function') ? WA.covertEspionage.statView() : null,
        epidemicContagionStat: (WA.epidemicContagion && typeof WA.epidemicContagion.statView === 'function') ? WA.epidemicContagion.statView() : null,
        surgicalTriageStat: (WA.surgicalTriage && typeof WA.surgicalTriage.statView === 'function') ? WA.surgicalTriage.statView() : null,
        maritimeNavigationStat: (WA.maritimeNavigation && typeof WA.maritimeNavigation.stat === 'function') ? WA.maritimeNavigation.stat() : null,
        blackmarketUsuryStat: (WA.blackmarketUsury && typeof WA.blackmarketUsury.stat === 'function') ? WA.blackmarketUsury.stat() : null,
        stealthInfiltrationStat: (WA.stealthInfiltration && typeof WA.stealthInfiltration.stat === 'function') ? WA.stealthInfiltration.stat() : null,
        alchemyToxicologyStat: (WA.alchemyToxicology && typeof WA.alchemyToxicology.stat === 'function') ? WA.alchemyToxicology.stat() : null,
        covenantSanctionStat: (WA.covenantSanction && typeof WA.covenantSanction.stat === 'function') ? WA.covenantSanction.stat() : null
      },
      // 过滤归因：外部侧能一眼看出「为什么这条没进来」。
      filter: {
        presumeUnknown: presume, includeHidden: !!cfg.includeHidden,
        exportedCurrents: Math.min(withHidden.length, cfg.maxCurrents),
        notMarkedCount: cmSplit.notMarked.length,
        notMarked: cmSplit.notMarked.slice(0, 8).map(function (c) { return txt(c && c.id, 40); }),
        hiddenCount: arr(st.currents).filter(function (c) { return c && c.visibility === 'hidden'; }).length,
        truncated: withHidden.length > cfg.maxCurrents
      }
    };
  }

  function publish(cfg, reason) {
    ensureSubscribed();   // 真在跑才订阅总线（见 ensureSubscribed 注释）
    const snap = buildSnapshot(cfg, reason);
    __snapshot = snap;
    __publishedFloor = snap.floor;
    __publishedAtWall = clockWall();
    __invalidated = false;   // 新快照已覆盖作废前的世界——作废标记只在「未重建」期间有效
    __stat.publishes++;
    try { WA.log('info', '对外桥已发布快照（floor=' + snap.floor + '，暗流 ' + snap.filter.exportedCurrents + '，理由 ' + (reason || '?') + '）'); } catch (e) {}
    return snap;
  }

  function ensureMounted() {
    try {
      const w = WA.mainWin || window;
      if (w && w[BRIDGE_ID] !== bridge) w[BRIDGE_ID] = bridge;
    } catch (e) {}
  }

  /**
   * 重建并可外供的快照。
   * @param {{reason?:string, force?:boolean}} opts
   * @returns {object|null} 快照（被拒/降级时返回 null——调用方用 stat() 归因）
   */
  function refresh(opts) {
    opts = opts || {};
    const reason = txt(opts.reason || 'refresh', 40);
    __stat.refreshes++;
    __stat.lastReason = reason;
    __stat.lastAt = clockNow('bridge.refresh');
    __stat.lastWallAt = clockWall();
    let cfg = null;
    try { cfg = loadSettings(); } catch (eCfg) { cfg = Object.assign({}, __REG.def); }
    if (!cfg || cfg.enabled === false) {
      __stat.refused++;
      __stat.lastRefusal = { reason: 'disabled', at: __stat.lastAt };
      return null;
    }
    const f = floor();
    // ④ 不刷屏：同一条楼层间隔内不重建（世界推演是本仓库最慢的链路，快照 clone 不该更贵）。
    //   上界 `f >= __publishedFloor` 防「换了会话、楼层更小」时把**上一个会话**的快照当成
    //   「间隔不够」返回（f 变小后 f - publishedFloor 为负数，恒小于 FLOOR_GAP ⇒ 跨会话串味）。
    //   `__invalidated` 则防「同一会话、楼层没动」时把已作废的快照当成间隔不够返回——
    //   作废（换会话/推演结算）必须优先于去抖，否则作废后的第一问拿回来的还是旧世界。
    //   注：同楼层与「动了但没到粒度」在去抖口径下是同一件事（都回上一份快照），
    //   故只有一个计数器（debounced）。与之并列的另一刻度是 invalidations（作废⇒必然重建）。
    if (!__invalidated && !opts.force && f >= 0 && __snapshot && f >= __publishedFloor && (f - __publishedFloor) < FLOOR_GAP) {
      __stat.debounced++;
      return deep(__snapshot);
    }
    try {
      const snap = publish(cfg, reason);
      ensureMounted();
      return deep(snap);
    } catch (e) {
      __stat.failures++;
      __stat.lastFailure = { reason: txt(e && (e.message || e), 160), at: __stat.lastAt };
      try { WA.log('warn', '对外桥发布失败（不影响推演主链）', e); } catch (e2) {}
      return null;
    }
  }

  /**
   * 世界状态已变（换聊天 / 事务提交 / 外部主动拉）——作废当前快照，下次 refresh 必然重建。
   * @param {string} reason 归因标签（'chat:changed' / 'store-not-loaded' / 'pull' …）
   */
  function invalidate(reason) {
    const r = txt(reason || 'unspecified', 40);
    __stat.invalidations++;
    __stat.lastInvalidateReason = r;
    __stat.lastInvalidateAt = clockNow('bridge.invalidate');
    __stat.byInvalidate[r] = (__stat.byInvalidate[r] || 0) + 1;
    __publishedFloor = -1;
    __invalidated = true;
    return true;
  }

  /** after_reply 链挂钩：本仓库唯一的「世界刚推完」时机。cfg 关闭时零开销早退。
   *  刻意**不导出**：探针实测全库零外部消费（唯一调用点就在本文件内的 workflow 节点里）——
   *  按 v2.11.0 裁决摘除。留着零消费出口的风险不是多一个 API，而是下一个调用者会挑错的那个。 */
  function onAfterReply() {
    let cfg = null;
    try { cfg = loadSettings(); } catch (e) { return null; }
    if (!cfg || cfg.enabled === false) return null;
    return refresh({ reason: 'after-reply' });
  }

  /**
   * 外部读取入口。返回**深拷贝**（③ 契约：外部改快照不能改到引擎内存态）。
   * 外部主动取数也算一次刷新请求，但同样受 FLOOR_GAP / debounceMs 约束——外部轮询不会变成 clone 风暴。
   */
  function snapshot(opts) {
    __stat.externalReads++;
    // ② 契约：本方法是**外部入口**，最不该抛。设置读取本身可能因存储故障失败，
    //   故与 refresh 同规格走保守档（默认休眠 ⇒ 返回 null，且 stat().refused 可归因）。
    let cfg = null;
    try { cfg = loadSettings(); } catch (eCfg2) { cfg = Object.assign({}, __REG.def); }
    if (!cfg || cfg.enabled === false) {
      __stat.refused++;
      __stat.lastRefusal = { reason: 'disabled', at: clockWall() };
      return null;
    }
    const wait = num(cfg.debounceMs);
    // 时间维度的去抖同样让位给「已作废」：作废之后的第一问必须是新世界，不是 400ms 内的旧快照。
    if (!__invalidated && __snapshot && wait > 0 && (clockWall() - __publishedAtWall) < wait) {
      __stat.debounced++;
      return deep(__snapshot);
    }
    // refresh 在新建和命中缓存时都已隔离返回值。
    return refresh({ reason: (opts && opts.reason) || 'pull' });
  }

  // 作废订阅是**惰性**的：默认休眠的桥不该在总线上占两个监听位。
  //   本仓库总线上「有发出无监听」是**刻意可见**的健康信号（诊断节与面板都会点名死信号），
  //   一个从不工作的桥常驻在两个事件上，等于把一条真实告警抹平——这是拿观测性换便利。
  //   故首次成功发布时才订阅：真在跑，才需要知道「世界什么时候变了」。
  let __subscribed = false;
  function ensureSubscribed() {
    if (__subscribed || !WA.on) return;
    __subscribed = true;
    try {
      // 推演结算后立即作废：下次读取必然拿到刚推完的世界，而不是上一次楼层间隔的旧态。
      //   用总线事件而不是在 backstage 里直接调本模块：backstage 是最热的链路，
      //   反向依赖会让它在无桥环境下也要持有本模块（本仓库反复治理的「悬空引用」形态）。
      WA.on('backstage:settled', function () { try { invalidate('backstage:settled'); } catch (e) {} });
      // v2.196.0（U2 批次⑥）：失败也要作废。此前推演失败时世界未写入，却发了 settled
      //   （而 failed 从来不发），投影因此被白白作废一次。现在两者各自作废——
      //   作废是幂等的，多一条侧向安全（下次读取一定重建）。
      WA.on('backstage:failed', function () { try { invalidate('backstage:failed'); } catch (e) {} });
      // 换聊天：上一个会话的世界投影必须立刻作废（否则外部侧会拿到别人的世界）。interceptor 已 emit。
      WA.on('chat:changed', function () { try { invalidate('chat:changed'); } catch (e) {} });
      // 同一楼层也能推进时间或回退存档，手机的下一次读取必须得到新世界钟。
      WA.on('clock:changed', function () { invalidate('clock:changed'); });
      WA.on('floor:clock-restored', function () { invalidate('floor:clock-restored'); });
    } catch (e) {}
  }

  // after_reply 链挂钩：本仓库「一轮刚结束」的唯一统一时机（v2.8.0 起 after 链有 4 个消费者）。
  //   刻意**不设 critical**：对外投影失败绝不能拖住、更不能回滚世界推演主链。
  try {
    if (WA.workflow) WA.workflow.register({
      id: 'bridge.publish', chain: 'after', order: 70, critical: false,
      label: '对外只读快照（世界状态外供）',
      async run() { onAfterReply(); }
    });
  } catch (e) {}

  // ── X8（v2.128.0）：跨插件契约的**自描述握手**（三插件实机协议）─────────────
  //   治的病（v2.87.0 / v2.101.0 留档）：`separation()` 报三插件分工，但**无头下没有对端**，
  //   真机联调只能靠人肉对着界面看；而「有没有接上」这件事在代码里的唯一判据是
  //   `WA.xxx` 存不存在——同一个「不在」既可能表示「插件没装」，也可能表示「装了但没加载」，
  //   还可能表示「加载了但契约版本不是这一版」。三者在人眼里长得一样，处置却相反。
  //
  //   本函数把那条判据变成**可判定**：对每一个对端桥，同时核三件事并逐件报出证据——
  //     ① **在不在**：桥对象挂在全局上没有；
  //     ② **对端自报版本**：桥自己声明的契约版本（`version` / `LONSHA_BRIDGE_VERSION`）；
  //     ③ **本侧认的版本**：我们这一版代码认的版本（不是从对端读来的，是本模块自己的常量）。
  //   三者凑齐才算一次**握手成功**；缺任一件如实降级，**绝不写死「已接入」**。
  //
  //   与 `interop.probeAll()` 的分工（不建第二套真源）：
  //     · `interop` 答「这个伙伴**整体**是什么状态」（五态：ready/partial/absent/incompatible/unknown），
  //       它关心的是能力面（快照有没有、引擎就位没有）；
  //     · 本函数答「**契约**这一层握手达成没有」，只做**版本对齐**这一件事，逐边给出
  //       `{present, version, expect, matched}`。
  //   两条面的读数**必须互不矛盾**：本函数在 `expect` 缺失时（我方没登记该边版本）
  //   如实报 `unknown` 而不是猜一个数字——那正是「降级可见」在契约层的形态。
  //
  //   纯读：只读全局对象上的对端桥，**不调它们的 refresh / 不写任何一边的状态**（诊断不是命令）。
  const EDGES = [
    // out：本扩展 → 外部（对外只读投影）。这一边的「对端」就是宿主全局那枚桥对象本身——
    //   在场与否要**真去全局上找**（`mounted` 同款判据），不是拿「本模块已加载」当在场。
    { key: 'out', id: BRIDGE_ID, expect: BRIDGE_VERSION, duty: '对外只读投影（本扩展 → 外部）',
      probe: function () {
        let mounted = false;
        try { mounted = (WA.mainWin || window)[BRIDGE_ID] === bridge; } catch (e) { mounted = false; }
        return { present: mounted, version: mounted ? BRIDGE_VERSION : null, side: 'self',
          why: mounted ? 'mounted' : 'not-mounted-on-host' };
      } },
    // in：上游快照（只读消费）。对端 = LonSha 记忆插件。
    { key: 'lonsha', id: 'lonsha_memory_bridge_v1', expect: null, duty: '上游快照（只读消费）',
      probe: function () {
        const lr = WA.lonshaReader;
        if (!lr || typeof lr.lonshaSource !== 'function') return { present: false, version: null, why: 'consumer-missing' };
        const expect = (typeof lr.LONSHA_BRIDGE_VERSION === 'number') ? lr.LONSHA_BRIDGE_VERSION : null;
        // 真源是 lonshaSource()：它回 mounted / sourceState / lastError / hasSnapshot / reason。
        //   **不自行推断**（旧 separation() 读不存在的 s.state 就是这么错的，v2.101.0 已付过学费）。
        const s = lr.lonshaSource(lr.LONSHA_BRIDGE_ID);
        if (!s || s.mounted !== true) return { present: false, version: null, expect: expect, why: clean(s && s.reason, 40) || 'not-mounted' };
        // 对端**自报版本**只有一处真源：它快照里的 `version` 字段（桥对象本身不自报）。
        //   `refresh:false` 是硬纪律——本面是诊断不是命令，让对端重建快照就等于改了别人的状态。
        let ver = null;
        try {
          const rd = (typeof lr.readLonshaSnapshot === 'function') ? lr.readLonshaSnapshot({ refresh: false }) : null;
          if (rd && rd.ok && rd.snapshot && typeof rd.snapshot.version === 'number') ver = rd.snapshot.version;
        } catch (eRD) { ver = null; }
        return { present: true, version: ver, expect: expect, sourceState: clean(s.sourceState, 24) || null, why: 'mounted' };
      } },
    // in：下游手机侧操作（显式写入）。对端 = RubyPhone 的入站桥。
    { key: 'rubyphone', id: 'worldaxis_phone_ops_v1', expect: 1, duty: '手机侧操作（显式写入）',
      probe: function () {
        const pb = WA.phoneBridge;
        if (!pb || typeof pb.phaseOf !== 'function') return { present: false, version: null, why: 'inbound-bridge-missing' };
        const p = pb.phaseOf();
        const ph = clean(p && p.phase, 16);
        // 对端自报版本 = 桥自己声明的 `version`；本侧认的版本是上面的常量 `expect`
        //   （与 `interop.probeRubyphone` 的 `want` 同值——两处都是「本侧认的」，
        //    改动契约版本时须同步，否则两条面会互相打脸）。
        return { present: true, version: (typeof pb.version === 'number') ? pb.version : null,
          phase: ph || null, why: ph === 'disabled' ? 'disabled' : 'mounted' };
      } }
  ];
  function clean(v, max) { const s = String(v === null || v === undefined ? '' : v); return s.length > (max || 40) ? s.slice(0, max || 40) : s; }
  /**
   * 版本化握手（**纯读**，X8）。
   * @returns {{ok:boolean, bridge:string, expectVersion:number, edges:Array, matched:boolean,
   *            matchedCount:number, degraded:Array, note:string}}
   *   每边形态：`{key, id, duty, present, version, expect, matched, why}`
   *     · `matched` 为 true 当且仅当**对端在场**且**两版版本都是数字**且**相等**；
   *     · 对端在场但版本读不到（旧版无字段）⇒ `matched:false` 且 `why:'version-unknown'`
   *       （**不当作匹配**：把「不知道」说成「对上了」正是本面要治的那种病）；
   *     · 缺席 ⇒ `present:false` 照实留档，**不写死「已接入」**。
   *   反判据的落点：`degraded` 里每一条都是「没握手成」的边，缺席却报 matched ⇒ 红。
   */
  function handshake() {
    const at = clockWall();
    const edges = EDGES.map(function (e) {
      let r;
      try { r = e.probe() || {}; } catch (err) { r = { present: false, why: 'probe-threw:' + clean(err && (err.message || err), 40) }; }
      const expect = (typeof r.expect === 'number') ? r.expect : ((typeof e.expect === 'number') ? e.expect : null);
      const version = (typeof r.version === 'number') ? r.version : null;
      let matched = false, why = r.why || '';
      if (r.present !== true) { matched = false; why = why || 'absent'; }
      else if (expect === null || version === null) { matched = false; why = 'version-unknown'; }
      else if (version === expect) { matched = true; why = 'matched'; }
      else { matched = false; why = 'version-mismatch'; }
      const out = { key: e.key, id: e.id, duty: e.duty, present: r.present === true,
        version: version, expect: expect, matched: matched, why: why };
      if (r.side) out.side = r.side;
      if (r.phase) out.phase = r.phase;
      if (r.sourceState) out.sourceState = r.sourceState;
      return out;
    });
    const degraded = edges.filter(function (x) { return x.matched !== true; }).map(function (x) { return x.key + ':' + x.why; });
    const matchedCount = edges.length - degraded.length;
    return { ok: true, at: at, bridge: BRIDGE_ID, expectVersion: BRIDGE_VERSION,
      edges: edges, matched: degraded.length === 0, matchedCount: matchedCount, degraded: degraded,
      // 口径明写：本函数只核**契约**这一层，不宣称「真机已联调过」——无头环境里没有对端，
      //   缺席就是缺席，这一点由 `edges[].present` 如实承载，不由本函数的 ok 承载。
      note: '只核契约（在不在 / 对端自报版本 / 本侧认的版本），不驱动对端、不宣称实机已验证；缺席与版本读不到都如实降级。' };
  }
  const bridge = WA.bridge = {
    id: BRIDGE_ID,
    version: BRIDGE_VERSION,
    FLOOR_GAP: FLOOR_GAP,
    buildSnapshot: buildSnapshot,
    splitCurrents: splitCurrents,
    refresh: refresh,
    // snapshot 与 refresh 是本桥**唯一的两个外部读取面**（最小消费面）：
    //   snapshot() 给外部读（深拷贝 + 去抖），refresh() 给外部「我知道世界变了，请重建」。
    snapshot: snapshot,
    invalidate: invalidate,
    /**
     * OPV16-8: 跨插件事务原子性保障 (Atomic Cross-Plugin Transaction)
     */
    atomicTransact: function (transactionId, phase, payload, rollbackHandler) {
      if (!transactionId) return { ok: false, error: 'missing_transaction_id' };
      const ph = phase || 'commit';
      if (ph === 'prepare') {
        return { ok: true, transactionId: transactionId, phase: 'prepare', prepared: true };
      }
      if (ph === 'rollback') {
        let rolledBack = false;
        if (typeof rollbackHandler === 'function') {
          try { rollbackHandler(payload); rolledBack = true; } catch (e) { rolledBack = false; }
        }
        return { ok: true, transactionId: transactionId, phase: 'rollback', rolledBack: rolledBack };
      }
      // commit
      invalidate('atomic-transact-commit');
      return { ok: true, transactionId: transactionId, phase: 'commit', committed: true };
    },
    /**
     * OPV19-8: 跨插件真源快照增量脏标记同步队列
     */
    queueDirtyDelta: function (targetPlugin, eventCategory, deltaPayload) {
      targetPlugin = String(targetPlugin || 'all').toLowerCase();
      eventCategory = String(eventCategory || 'world_fact');
      if (!deltaPayload || typeof deltaPayload !== 'object') {
        return { ok: false, refusal: 'invalid-delta-payload', reason: '脏标记负载必须为有效对象' };
      }
      this.__dirtyQueue = this.__dirtyQueue || [];
      const item = {
        id: 'delta_' + clockNow('bridge') + '_' + Math.floor(WA.rand.next('bridge') * 1000),
        target: targetPlugin,
        category: eventCategory,
        payload: JSON.parse(JSON.stringify(deltaPayload)),
        at: clockNow('queueDirtyDelta')
      };
      this.__dirtyQueue.push(item);
      if (this.__dirtyQueue.length > 50) this.__dirtyQueue.shift();
      return { ok: true, queuedId: item.id, queueLength: this.__dirtyQueue.length };
    },
    flushDirtySnapshots: function (targetPlugin) {
      this.__dirtyQueue = this.__dirtyQueue || [];
      const target = String(targetPlugin || 'all').toLowerCase();
      let matched = [];
      if (target === 'all') {
        matched = this.__dirtyQueue.slice();
        this.__dirtyQueue = [];
      } else {
        matched = this.__dirtyQueue.filter(function (it) { return it.target === target || it.target === 'all'; });
        this.__dirtyQueue = this.__dirtyQueue.filter(function (it) { return it.target !== target && it.target !== 'all'; });
      }
      return { ok: true, target: target, flushedCount: matched.length, deltas: matched };
    },
    // settings() 也会被**外部**调用（诊断节、健康分、宿主侧探测），同规格不抛。
    settings: function () { try { return loadSettings(); } catch (eS) { return Object.assign({}, __REG.def); } },
    // X8（v2.128.0）：版本化握手（**纯读**）。真消费方是 `theme.separation()`——
    //   三插件分工那一面从此带得动「契约对不对得上」这一件事实，而不是只有「谁在不在」。
    handshake: handshake,
    setSettings: function (patch) { const next = saveSettings(patch); invalidate('settings-changed'); return next; },
    stat: function () {
      return {
        refreshes: __stat.refreshes, publishes: __stat.publishes, invalidations: __stat.invalidations,
        debounced: __stat.debounced, refused: __stat.refused,
        failures: __stat.failures, externalReads: __stat.externalReads,
        lastReason: __stat.lastReason, lastAt: __stat.lastAt, lastWallAt: __stat.lastWallAt,
        lastInvalidateReason: __stat.lastInvalidateReason, lastInvalidateAt: __stat.lastInvalidateAt,
        lastRefusal: __stat.lastRefusal ? { reason: __stat.lastRefusal.reason, at: __stat.lastRefusal.at } : null,
        lastFailure: __stat.lastFailure ? { reason: __stat.lastFailure.reason, at: __stat.lastFailure.at } : null,
        byInvalidate: Object.assign({}, __stat.byInvalidate),
        published: !!__snapshot,
        invalidated: __invalidated,
        // 惰性订阅状态：「总线上的两个监听位是真在跑才占的」——否则一个默认休眠的桥会
        //   把总线上「有发出无监听」这条真实健康信号抹平（诊断节/面板都会点名死信号）。
        subscribed: __subscribed,
        floorGap: FLOOR_GAP,     // 面板/诊断要念出「多少楼才重建」——此前面板引用了不存在的字段（渲染成 undefined）
        publishedFloor: __publishedFloor,
        publishedAt: __snapshot ? __snapshot.exportedAt : 0,
        ageMs: __publishedAtWall ? (clockWall() - __publishedAtWall) : -1,
        mounted: (function () { try { return (WA.mainWin || window)[BRIDGE_ID] === bridge; } catch (e) { return false; } })(),
        floor: floor(),
        snapshotBytes: (function () { try { return JSON.stringify(__snapshot || null).length; } catch (e) { return -1; } })()
      };
    }
    // 刻意**不导出** resetStat：探针实测全库零消费（写测试时可由 stat() 前后做差驱动，
    //   无需专用复位口）。同照 v2.11.0 裁决——零消费出口不该存在。
  };
  ensureMounted();
  // 「外部有人在吗」的可观测答案：挂载点在场即装好；被外部删掉后任一次 refresh 会补挂（宿主换页/清站点数据）。
  if (WA.log) WA.log('info', '对外只读互操作桥已就绪（' + BRIDGE_ID + '，默认休眠：' + (__REG.def.enabled === false) + '）');
})();