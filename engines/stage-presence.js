/**
 * WorldAxis engines/stage-presence.js (v2.350.0)
 * 舞台聚光灯与退场角色自主运转中枢 (Stage Presence & Offstage Autonomy Hub)
 *
 * ── 它治什么（核心灵魂诉求）────────────────────────────────────────
 *   用户最本真的诉求：“我只是想要世界运转，就是在正文，进行聊天的时候，退场的角色会干其他的。”
 *   
 *   在此前：
 *   1. 角色一旦不在当前正文镜头，代码没有任何自动机制感知他“退场了”；
 *   2. offstage-life.js 必须由外部显式调用 markOffstage 才能建档，离开后不调 progressOffstage 就永远停滞；
 *   3. 聊了十轮，不在场的角色像冰冻木偶一样原地不动；
 *   4. 重逢时，正文不知道他刚才经历了什么、在什么地方、身上带着什么烟火气。
 *
 * ── 本模块四大自动闭环───────────────────────────────────────
 *   ① 舞台聚光灯自动感知 (sensePresence)：
 *      - 分析本轮聊天正文与发言者（speaker / mention / context）；
 *      - 识别“在场角色（onstage）”与“退场角色（offstage）”；
 *      - 新登场者自动记录活跃；已在世界中登记但本轮未出场的角色，自动判定退场并移入幕后流转。
 *   ② 退场角色每轮后台自主运转 (tickOffstageAutonomy)：
 *      - 挂载工作流 `workflow: after`（order: 22.5）；
 *      - 每轮正文对话完毕后，所有不在场的退场角色自动向前走一步；
 *      - 结合世界钟与题材（古代修仙/科幻/都市/西幻），自主轮换作息地点、扣减精力磨损、
 *        偶尔遭遇市井生活糗事（misadventures，如买补给被找错钱、被野狗追、运功炸炉、修义体死机）；
 *   ③ 提及与久别重逢自动谈资唤醒 (awakenReunion)：
 *      - 正文或玩家提及时，自动唤醒其退场生活切片（“他刚才在干什么、身上有什么痕迹”）；
 *      - 自然向提示词注入结构化上下文，让 AI 接话时自然流露角色的生活轨迹。
 *   ④ 零破坏性与严格负控制：
 *      - 空角色名拦截、禁用状态静默、在场角色禁止生成退场谈资。
 */
'use strict';
(function () {
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  WA.engines = WA.engines || {};

  const VERSION = '2.350.0';
  const LS_KEY = 'worldaxis_stage_presence_settings_v1';
  const DEF = {
    enabled: true,
    autoTrack: true,             // 自动从正文追踪出场/退场角色
    autonomousTick: true,        // 每轮聊天自动推进退场角色日常
    maxTrackedActors: 32,        // 最大追踪角色数量
    // v2.658.0（收敛）：糗事是**题材预设里写死的文本**，在卡里并不存在这件事。
    //   默认改为 0 —— 不编。要风味请显式打开（或由卡自己的条目提供经历）。
    misadventureChance: 0,
    wearinessRate: 1.0,          // 磨损速率倍率
    // v2.658.0（收敛）：题材决定「这个人在别处过什么日子」。
    //   'auto' = 先读角色自己已有的处境（正文/人物表），再从**卡里**判题材；
    //   判不出就不编（候选日常留空），而不是套一套通用的中式市井。
    defaultGenre: 'auto'
  };

  const __REG = {
    key: LS_KEY,
    def: DEF,
    module: 'stagePresence',
    bounds: {
      maxTrackedActors: [4, 64],
      misadventureChance: [0, 1.0],
      wearinessRate: [0.1, 5.0]
    }
  };

  // v2.381.0: 此处原本读 WA.stagePresence.__customSettings —— 但本函数定义在
  //   `WA.stagePresence = api` 之前，模块内调用时 WA.stagePresence 恒为 undefined
  //   （只有外部/测试先行注入才可能命中）。改为读模块内的覆盖变量，
  //   并由 api.__customSettings 的 setter 同步写入，保持既有注入通路可用。
  let _customSettings = null;
  function settings() {
    if (_customSettings) {
      return Object.assign({}, DEF, _customSettings);
    }
    if (!WA.settingsBus) return Object.assign({}, DEF);
    const raw = WA.settingsBus.read(__REG);
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = {
    scans: 0,
    onstageCount: 0,
    offstageTicks: 0,
    reunionsAwakened: 0,
    refused: 0,
    lastReason: '',
    faults: {}
  };

  function noteFault(code) {
    stat.faults[code] = (stat.faults[code] || 0) + 1;
    stat.refused++;
    stat.lastReason = code;
  }

  function cleanStr(s, max) {
    if (typeof s !== 'string') return '';
    return s.trim().slice(0, max || 60);
  }

  // ── v2.658.0（收敛）：题材只「读」，不「猜完就编」 ─────────────────────
  //   原来的口径是：没题材 ⇒ generic（中式市井：关卡哨口 / 街角货摊 / 干粮水囊）。
  //   于是现代卡（海边小镇、手机外卖）里的退场角色，被换到一个不属于他的世界里过日子。
  //   现在：'auto' ⇒ 只在**这个角色自己的条目**里判题材；判不出就返回 null，
  //   由调用方「留空」——空着比编错好（编错会让 AI 顺着错的世界观往下写）。
  const GENRE_WORDS = {
    modern: ['手机', '微信', '地铁', '公司', '便利店', '外卖', '公寓', '酒店', '医院', '学校', '上班', '加班', '通勤', '房租', '打车', '超市', '电梯', '楼下', '广场', '市场', '码头', '海滩', '小区', '快递', '公交', '银行', '咖啡', '商场', '一中'],
    xianxia: ['仙', '宗门', '丹药', '灵气', '修士', '剑', '道长', '道观', '符', '洞府', '筑基', '金丹'],
    scifi: ['飞船', '星际', '义体', '殖民', '舰', '量子', '机甲', '空间站', '神经接驳'],
    fantasy: ['魔法', '精灵', '王国', '骑士', '法师', '咒语', '神殿', '巨龙', '矮人']
  };
  /** 打分：在一段文本里数题材关键词命中数，返回最高分题材（不足 2 分返回 ''）。 */
  function scoreGenre(text) {
    if (!text) return '';
    let best = '', bestScore = 0;
    Object.keys(GENRE_WORDS).forEach(function (k) {
      const score = GENRE_WORDS[k].filter(function (w) { return text.indexOf(w) >= 0; }).length;
      if (score > bestScore) { bestScore = score; best = k; }
    });
    return bestScore >= 2 ? best : '';
  }
  /** 取条目标题里的【世界名】前缀（「【栖澜镇】角色/NPC/李秋月」→「栖澜镇」）。 */
  function worldTagOf(list, name) {
    const own = (list || []).filter(function (e) {
      return e && String(e.title || '').indexOf(name) >= 0;
    }).slice(0, 3);
    for (let i = 0; i < own.length; i++) {
      const m = /【([^】]{1,20})】/.exec(String(own[i].title || ''));
      if (m) return m[1];
    }
    return '';
  }
  /** 从卡里判题材：先看**这个角色自己的条目**，判不出再看**他所处那个世界**的世界观/设定条目。
   *  两级都不够 2 分就返回 ''（= 不编）。只看每处前 1500 字，成本可控。
   *
   *  v2.658.0（修）：世界级判定必须**限定在这张卡自己的世界前缀**里。
   *    原来取「标题匹配 世界观|设定|世界|背景 的前 3 条」——
   *    对单世界卡没事，对**多世界世界书**（如 Ruby 宇宙 10925 条 / 320 条命中）就会串台：
   *    前 3 条恰好是别的世界，实测把一张现代海边小镇卡判成了 xianxia(10 分)。
   *    判错题材比判不出更坏（会派一份不属于这个世界的工作），所以认不出世界 ⇒ 直接返回 ''。 */
  function detectGenreFromCard(name) {
    let list = [];
    try {
      list = (WA.worldbook && typeof WA.worldbook.peekEntries === 'function') ? (WA.worldbook.peekEntries() || []) : [];
    } catch (e) { return ''; }
    const own = list.filter(function (e) {
      return e && String(e.title || '').indexOf(name) >= 0;
    }).slice(0, 3);
    const ownHit = scoreGenre(own.map(function (e) { return String(e.content || '').slice(0, 1500); }).join('\n'));
    if (ownHit) return ownHit;
    // 世界级：认他属于哪个世界，再在同一世界里找「世界观 / 设定」条目
    const tag = worldTagOf(list, name);
    if (!tag) return '';
    const world = list.filter(function (e) {
      const t = String((e && e.title) || '');
      return t.indexOf(tag) >= 0 && /世界观|设定|世界|背景/.test(t);
    }).slice(0, 3);
    if (!world.length) return '';
    return scoreGenre(world.map(function (e) { return String(e.content || '').slice(0, 1500); }).join('\n'));
  }
  /** 取题材预设：显式题材优先；'auto' 才去卡里判；判不出返回 null（= 不编）。 */
  function presetOf(card, pool) {
    if (!pool) return null;
    const g = String((card && card.genre) || 'auto').toLowerCase();
    if (g && g !== 'auto' && g !== 'none' && pool[g]) return pool[g];
    if (g === 'auto') {
      const hit = detectGenreFromCard(String(card.name || ''));
      if (hit && pool[hit]) return pool[hit];
    }
    return null;
  }

  function ensurePresenceStore(draft) {
    if (!draft.stagePresence || typeof draft.stagePresence !== 'object' || Array.isArray(draft.stagePresence)) {
      draft.stagePresence = {
        lastSeenActors: {},    // name -> { lastSeenRound, status: 'onstage'|'offstage' }
        activeCast: [],        // 本轮在场角色名单
        offstageCast: [],      // 本轮离场角色名单
        currentRound: 0
      };
    }
    return draft.stagePresence;
  }

  /**
   * 从消息与正文中提取提及/出场的已知角色
   */
  function detectActorsInText(text, knownActors) {
    if (!text || typeof text !== 'string' || !Array.isArray(knownActors)) return [];
    const detected = [];
    knownActors.forEach(name => {
      // A plain name, request, memory or quotation isn't an encounter.
      const scenes = text.split(/[。！？\n]/);
      if (name && scenes.some(s => ['我看见', '你看见', '我迎面遇见', '你迎面遇见'].some(lead =>
        s.trim().startsWith(lead + name) && !/[「『“”」』"？?]|如果|梦中|画像|照片|来信/.test(s)))) {
        detected.push(name);
      }
    });
    return detected;
  }

  /**
   * 获取系统中所有已知/注册的人物名单
   */
  function getAllKnownActors() {
    const names = new Set();
    // 1. 从 registry 提取
    if (WA.actors && typeof WA.actors.list === 'function') {
      try { (WA.actors.list() || []).forEach(n => names.add(n)); } catch (e) {}
    }
    // 2. 从 store.people 提取
    if (WA.store && typeof WA.store.get === 'function') {
      const st = WA.store.get() || {};
      if (st.people && typeof st.people === 'object') {
        Object.keys(st.people).forEach(k => {
          const nm = String(k).replace(/^p_/, '').trim();
          if (nm) names.add(nm);
        });
      }
      // 3. 从 offstageLife 提取已有档案
      if (st.offstageLife && st.offstageLife.characters) {
        Object.keys(st.offstageLife.characters).forEach(n => names.add(n));
      }
    }
    return Array.from(names);
  }

  /**
   * 1. 舞台聚光灯自动分析：判定本轮在场 (onstage) 与退场 (offstage) 角色
   */
  function sensePresence(ctx) {
    const cfg = settings();
    if (!cfg.enabled || !cfg.autoTrack) {
      noteFault('disabled');
      return { ok: false, reason: 'disabled' };
    }

    const chatArr = (ctx && Array.isArray(ctx.chat)) ? ctx.chat : [];
    const tailMsg = chatArr.length ? chatArr[chatArr.length - 1] : null;
    const mesText = (tailMsg && typeof tailMsg.mes === 'string') ? tailMsg.mes : '';
    const speaker = (tailMsg && tailMsg.name) ? String(tailMsg.name).trim() : '';

    const knownActors = getAllKnownActors();
    const detected = detectActorsInText(mesText, knownActors);
    if (!tailMsg?.is_user && !tailMsg?.is_system && speaker && !detected.includes(speaker)) {
      detected.push(speaker);
    }

    let onstage = detected.slice();
    let offstage = knownActors.filter(n => !onstage.includes(n));

    let scanResult = null;
    if (WA.store && typeof WA.store.transact === 'function') {
      WA.store.transact(draft => {
        const ps = ensurePresenceStore(draft);
        ps.currentRound = (ps.currentRound || 0) + 1;
        ps.activeCast = onstage;
        ps.offstageCast = offstage;

        onstage.forEach(name => {
          ps.lastSeenActors[name] = {
            round: ps.currentRound,
            status: 'onstage',
            at: (WA.clock && typeof WA.clock.now === 'function') ? WA.clock.now('stagePresence') : clockNow('stage-presence')
          };
          // 若之前在 offstageLife 中登记，重归正文后重置其 roundsAway
          if (draft.offstageLife && draft.offstageLife.characters && draft.offstageLife.characters[name]) {
            // 保留其 gossip 供重逢谈资使用，但 roundsAway 归零
            draft.offstageLife.characters[name].roundsAway = 0;
          }
        });

        offstage.forEach(name => {
          if (!ps.lastSeenActors[name]) {
            ps.lastSeenActors[name] = {
              round: 0,
              status: 'offstage',
              at: (WA.clock && typeof WA.clock.now === 'function') ? WA.clock.now('stagePresence') : clockNow('stage-presence')
            };
          } else {
            ps.lastSeenActors[name].status = 'offstage';
          }
          // 自动确保在 offstageLife 中建立档案
          if (draft.offstageLife) {
            draft.offstageLife.characters = draft.offstageLife.characters || {};
            if (!draft.offstageLife.characters[name]) {
              // v2.658.0（收敛）：建档不再写死「街巷各处 / 料理手头日常杂事 / 日常随身物」。
              //   那三句是**编出来的**，会直接被 AI 当成事实接着写。
              //   现在只填手上真有的：人物表里登记的 location / action（正文里出现过的处境）。
              //   都没有就留空 —— 空着不注入，比编一个假处境好。
              const ppl = (draft.people && draft.people['p_' + name]) || {};
              draft.offstageLife.characters[name] = {
                name: name,
                genre: String(cfg.defaultGenre || 'auto'),
                role: '',
                place: cleanStr(ppl.location, 60),
                doing: cleanStr(ppl.action, 60),
                factStatus: 'last-known',
                candidateDoing: '',
                carriedItem: '',
                weariness: 10,
                // v2.661.0：零钱未记录 ⇒ null（旧值 15 是凭空给的，面板会把它当事实显示）。
                spareCoins: null,
                spareCoinsSource: '',
                roundsAway: 1,
                misadventures: [],
                reunionGossip: '',
                offstageSince: clockNow('stage-presence'),
                lastTickAt: clockNow('stage-presence')
              };
            }
          }
        });

        // v2.382.0（死键族）：追踪角色规模改由登记的 maxTrackedActors 生效（此前零消费）。
        //   超限时按登记轮次最旧者挤出 —— 否则 lastSeenActors 会随出场人数无界增长。
        const seenKeys = Object.keys(ps.lastSeenActors || {});
        if (seenKeys.length > cfg.maxTrackedActors) {
          seenKeys.sort(function (a, b) {
            return ((ps.lastSeenActors[a] || {}).round || 0) - ((ps.lastSeenActors[b] || {}).round || 0);
          });
          seenKeys.slice(0, seenKeys.length - cfg.maxTrackedActors).forEach(function (k) {
            delete ps.lastSeenActors[k];
          });
        }

        stat.scans++;
        stat.onstageCount = onstage.length;
        scanResult = {
          round: ps.currentRound,
          onstage: onstage,
          offstage: offstage
        };
      }, 'stagePresence:sensePresence');
    }

    return scanResult ? { ok: true, data: scanResult } : { ok: false, reason: 'transact-failed' };
  }

  /**
   * 2. 退场角色每轮后台自主运转中枢：每轮正文对话完毕，退场角色自主过日子
   */
  function tickOffstageAutonomy(opts) {
    const cfg = settings();
    if (!cfg.enabled || !cfg.autonomousTick) {
      noteFault('disabled');
      return { ok: false, reason: 'disabled' };
    }

    if (!WA.store || typeof WA.store.transact !== 'function') {
      noteFault('store-unavailable');
      return { ok: false, reason: 'store-unavailable' };
    }

    let result = { progressedCount: 0, eventsTriggered: [] };

    WA.store.transact(draft => {
      const ps = ensurePresenceStore(draft);
      const b = draft.offstageLife;
      if (!b || !b.characters) return;

      const offstageList = ps.offstageCast.length ? ps.offstageCast : Object.keys(b.characters).filter(n => !ps.activeCast.includes(n));
      const presetPool = (WA.offstageLife && WA.offstageLife.GENRE_PRESETS) ? WA.offstageLife.GENRE_PRESETS : null;
      const steps = Number.isSafeInteger(opts?.steps) ? Math.min(1830, opts.steps) : 1;
      for (let step = 0; step < steps; step++) {

      offstageList.forEach(name => {
        const card = b.characters[name];
        if (!card) return;

        // 离场轮次累加
        card.roundsAway = (card.roundsAway || 0) + 1;
        card.lastTickAt = (WA.clock && typeof WA.clock.now === 'function') ? WA.clock.now('stagePresence') : clockNow('stage-presence');

        // v2.658.0（收敛）：题材预设只在「真判得出」时使用。判不出 ⇒ 不编。
        //   旧口径：没题材就套 generic，把 generic 的 place/doing 写进卡里（现代卡会被换成中式市井）。
        const genreData = presetOf(card, presetPool);
        if (genreData) {
          const archetypes = genreData.archetypes || {};
          // v2.658.0（收敛）：只认**这个角色自己的身份**（card.role）。
          //   旧写法 `archetypes[card.role] || archetypes[archKeys[0]]` 在身份为空时
          //   会随手抓第一个原型（'钻研技艺与修复日常器物'）—— 那也是编的：
          //   一个没有身份的人，不该被派一份工作。
          const currentArch = card.role ? (archetypes[card.role] || null) : null;
          if (currentArch) {
            card.candidateDoing = currentArch.doing;
            if (!card.place) { card.place = currentArch.place; card.placeSource = 'preset'; }
            card.doingSource = 'preset';
          } else {
            card.candidateDoing = card.doing || '';
            card.doingSource = card.doing ? 'card' : '';
          }
        } else {
          // 判不出题材：候选日常只取**角色自己已有的**（正文/人物表），没有就留空。
          card.candidateDoing = card.doing || '';
          card.doingSource = card.doing ? 'card' : '';
        }

        // 积累日常生计磨损 (精力与零钱花销)
        const wearRate = cfg.wearinessRate || 1.0;
        card.weariness = Math.min(100, Math.max(0, (card.weariness ?? 10) + Math.round((card.roundsAway % 5 === 0 ? -16 : 5) * wearRate)));
        // v2.661.0：零钱未记录时是 null，不是 0 —— 没有记录不等于「他已经没钱了」。
        //   旧写法对 null 会走 `null > 2` 的比较（false），恰好不扣钱，但那是巧合而非判据。
        if (card.roundsAway % 3 === 0 && Number.isFinite(card.spareCoins) && card.spareCoins > 2) {
          card.spareCoins = Math.max(0, card.spareCoins - 2); // 日常茶水干粮花销
        }

        // 概率触发题材生活小糗事/市井小插曲 (misadventures)
        //   v2.658.0（收敛）：默认 0（不编）。且必须真有题材预设才有素材 —— 判不出题材时不造事件。
        const misChance = Number.isFinite(cfg.misadventureChance) ? cfg.misadventureChance : 0;
        if (genreData && misChance > 0 && WA.rand.next('stage-presence') < misChance && Array.isArray(genreData.misadventures) && genreData.misadventures.length > 0) {
          const pool = genreData.misadventures;
          const chosen = pool[Math.floor(WA.rand.next('stage-presence') * pool.length)];
          if (chosen && card.misadventures.indexOf(chosen) < 0) {
            card.misadventures = (card.misadventures || []).concat([chosen]).slice(-5);
            card.reunionGossip = chosen;
            card.factStatus = 'reported';
            b.log = b.log || [];
            b.log.push({ who: name, event: chosen, at: card.lastTickAt });
            result.eventsTriggered.push({ who: name, event: chosen });
          }
        }

        result.progressedCount++;
        stat.offstageTicks++;
      });
      }
    }, 'stagePresence:tickOffstageAutonomy');

    return { ok: true, data: result };
  }

  /**
   * 3. 唤醒退场角色重逢/被提及切片
   */
  function awakenReunion(who) {
    const cfg = settings();
    if (!cfg.enabled) {
      noteFault('disabled');
      return { ok: false, reason: 'disabled' };
    }
    const name = cleanStr(who, 40);
    if (!name) {
      noteFault('missing-who');
      return { ok: false, reason: 'missing-who' };
    }

    if (!WA.store || typeof WA.store.get !== 'function') {
      return { ok: false, reason: 'store-unavailable' };
    }
    const st = WA.store.get() || {};
    const card = st.offstageLife && st.offstageLife.characters && st.offstageLife.characters[name];
    if (!card) {
      noteFault('no-offstage-record');
      return { ok: false, reason: 'no-offstage-record', note: '该角色从未离场或未建档' };
    }

    stat.reunionsAwakened++;
    return {
      ok: true,
      data: {
        who: name,
        genre: card.genre,
        roundsAway: card.roundsAway || 0,
        // v2.658.0（收敛）：这里原先兜底 `'附近街区' / '料理手头事务' / '随身零碎'` ——
      //   三句都是**编出来的事实**，会顺着提示词被 AI 当成设定接着写。
      //   现在不再兜底：手上没有就说没有（空串），由调用方决定要不要注入。
      lastKnownPlace: card.place || '',
        currentActivity: card.candidateDoing || card.doing || '',
        carriedItem: card.carriedItem || '',
        weariness: card.weariness >= 60 ? '面带明显疲惫风尘' : (card.weariness >= 30 ? '微有劳顿之色' : '精神头尚好'),
        spareCoins: card.spareCoins,
        reunionGossip: card.reunionGossip || (card.misadventures.length ? card.misadventures[card.misadventures.length - 1] : ''),
        dialogueCue: card.reunionGossip ? `（刚才的经历：${card.reunionGossip}）` : ''
      }
    };
  }

  /**
   * 4. 构造正文提示词注入块：将离场角色的真实生活动态无缝注入 AI 上下文
   */
  function buildPresenceBlock() {
    const cfg = settings();
    if (!cfg.enabled || !WA.store || typeof WA.store.get !== 'function') return '';
    const st = WA.store.get() || {};
    const ps = st.stagePresence;
    const b = st.offstageLife;
    if (!b || !b.characters) return '';

    const present = (ps?.activeCast || []).map(name => b.characters[name]).filter(Boolean);
    if (!present.length) return '';
    const lines = ['【重逢时可见的神态】'];

    present.slice(0, 5).forEach(c => {
      lines.push(`· ${c.name}：${c.weariness >= 60 ? '面带明显疲色' : c.weariness >= 30 ? '微有倦色' : '神色如常'}`);
    });

    return lines.join('\n') + '\n';
  }

  // 注册为工作流节点 (在每轮聊天 AI 回复完毕后自动推进)
  if (WA.workflow && typeof WA.workflow.register === 'function') {
    // 1. Before 链：扫描出场在场名单，注入幕后动态
    WA.workflow.register({
      id: 'stagePresence.scan',
      chain: 'before',
      order: 16,
      critical: false,
      label: '舞台聚光灯·正文在场/离场角色感知',
      async run(ctx) {
        try {
          sensePresence(ctx);
          const block = buildPresenceBlock();
          if (block && ctx && Array.isArray(ctx.injections)) {
            ctx.injections.push({
              source: '幕后生活',
              position: 'after_last_user',
              depth: 2,
              content: block
            });
          }
        } catch (e) {
          // 容错不阻断主链
        }
      }
    });

    // 2. After 链：退场角色后台自动过日子
    WA.workflow.register({
      id: 'stagePresence.advanceOffstage',
      chain: 'after',
      order: 22.5,
      critical: false,
      label: '退场角色自主运转·全题材幕后作息与市井生活流转',
      async run(actx) {
        try {
          if (actx?.routineSteps > 0) tickOffstageAutonomy({ steps: actx.routineSteps });
        } catch (e) {
          // 容错不阻断主链
        }
      }
    });
  }

  WA.stagePresence = {
    version: VERSION,
    settings: settings,
    sensePresence: sensePresence,
    tickOffstageAutonomy: tickOffstageAutonomy,
    awakenReunion: awakenReunion,
    buildPresenceBlock: buildPresenceBlock,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  // v2.381.0: 把 __customSettings 接到模块闭包里的覆盖变量上。
  //   此前它是「凭空读一个不存在的属性」，测试却照样往 api 上写它 ——
  //   写进去对 settings() 完全无影响（两套真源）。现在读写同源。
  Object.defineProperty(WA.stagePresence, '__customSettings', {
    configurable: true,
    enumerable: false,
    get: function () { return _customSettings; },
    set: function (v) { _customSettings = (v && typeof v === 'object') ? v : null; }
  });

  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/stage-presence.js', { kind: 'engine', ver: VERSION });
  }
})();
