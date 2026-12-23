/**
 * WorldAxis engines/backstage.js (v0.2 完整版)
 * 世界演算底座：后台世界推演 + 认知边界协议 + 双轴可见性 + 世界脉搏 + 三列注入引用
 * 移植自 world-backstage：buildSimulationPrompt / WORLD_BACKSTAGE_CORE_REASONING_PROTOCOL / 结算器
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  // v2.15.0: 时间源单一出口。决策时间（进存档/参与判定）走 clockNow；测量时间（耗时/内存台账）走 clockWall。
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };
  // ── v2.403.0：推演健康台账（simHealth）─────────────────────────────
  //   治病（实测 R244）：推演被跳过/失败/没结果时，玩家面只剩三个 0，无从分辨
  //   「机制坏了」与「真没变化」。本台账在推演链每个分岔口记账：requestSimulate
  //   的四条早退（auto-off/manual-mode/no-chat/queued）、_runInference 的
  //   channel-unset、_start 的 running/ok/failed(stale|aborted|store|error)/
  //   no-result 兜底。由 simHealth() 读出，health-preflight 与概览页消费。
  //   只记账不改判：不抛错、不影响主链行为。
  const __simHealth = { state: 'never', reason: '', at: 0, floor: 0, okCount: 0, failCount: 0, skipCount: 0 };
  function __simMark(state, reason, floor) {
    __simHealth.state = state; __simHealth.reason = reason || '';
    __simHealth.at = clockNow('backstage.simHealth');
    if (typeof floor === 'number') __simHealth.floor = floor;
    if (state === 'ok') __simHealth.okCount++;
    else if (state === 'failed') __simHealth.failCount++;
    else if (state === 'skipped') __simHealth.skipCount++;
  }
  function __simSkip(rsn, floor) { __simMark('skipped', rsn, floor); return { ok: false, reason: rsn }; }
  const LS_SETTINGS = 'worldaxis_backstage_settings_v1';
  // v1.0.0: 人物容器容量（与 __BOUNDED_CAPS['people'] 登记同源）
  const PEOPLE_CAP = 48;
  // v1.2.0: 终态容器回收——带终态语义的容器此前只做「按数组位置的环形截断」，
  // 已终结条目永驻占位、把长期活跃条目挤出（与 events/worldTrends 的 v0.6.0 终态回收同构缺失）。
  const CURRENT_TERMINAL_STAGES = ['已结束', 'closed'];   // 与快照过滤口径同源（buildSimulationPrompt）
  // v2.626.0（R306 债③）：托管调度的**阶段口令只有一个来源**，就是下面这条五段梯子。
  //   现场：store.currents[].stage 上同时住着两套说法 ——
  //     · 托管调度写：起线 → 延展 → 成形 → 收束 → 淡出（本文件两处字面量）；
  //     · undercurrent-calendar 的两个显式写口（alignWithFestival / triggerByMessage）写：
  //       latent → developing → active（三段旧口径，语义被 scenario-v42/v45 锁着）。
  //   同一个字段两套说法，后果不是「不好看」，是**可执行性断开**：一条已经登记的托管暗流
  //   被旧口径写口改过 stage 之后，`steps.indexOf(c.stage)` 返回 -1，调度器此后永远跳过它 ——
  //   暗流还在场上，但再也不会推进，而且不报错。
  //   怎么还：不把旧名硬塞进梯子（那会把「三步」说成「五步」），也不放宽 setCurrentAdvance
  //   的严格判据（v9-storyline-advance-2295 第 18 行锁着「猜不出就不托管」）；
  //   只加一层**单向显式映射**：旧名 → 它在梯子上对应的那一级，推进时写回的一定是正式名。
  //   于是同一件事在两处说的是同一句话：**位置由梯子定义，名字由正式名收口**。
  const STAGE_LADDER = ['起线', '延展', '成形', '收束', '淡出'];
  const STAGE_ALIAS = {
    'latent': 0, '潜伏': 0, '萌芽': 0, 'seed': 0, 'emerging': 0,
    'developing': 1, '发展': 1, '蔓延': 1, '推进': 1, 'spreading': 1,
    'active': 2, '激化': 2, '逼近': 2, 'escalating': 2, 'urgent': 2
  };
  /** 阶段 → 梯子第几级；认不出给 -1（**不猜**）。 */
  function stageIndexOf(stage) {
    const v = String(stage == null ? '' : stage).trim();
    if (!v) return -1;
    const ix = STAGE_LADDER.indexOf(v);
    if (ix >= 0) return ix;
    const alias = STAGE_ALIAS[v.toLowerCase()];
    return typeof alias === 'number' ? alias : -1;
  }
  const FS_TERMINAL_STATUSES = ['recycled', 'dropped'];   // 伏笔终态（已回收/已放弃）
  const FS_CAP = 30;                                       // 与 __BOUNDED_CAPS['memory.foreshadows'] 登记同源

  // v1.1.0: 别名并集去重（人设载体贯通——AI 多次返回别名时累积）
  function unionAliases(a, b) {
    const out = [];
    const seen = new Set();
    [].concat(Array.isArray(a) ? a : [], Array.isArray(b) ? b : []).forEach(function (x) {
      const v = String(x == null ? '' : x).trim();
      if (v && !seen.has(v)) { seen.add(v); out.push(v); }
    });
    return out;
  }

  // ════════════════════════════════════════════════════════
  // 七步判断协议（世界背面推理协议移植，不输出思考过程）
  // OPV29-11：协议常量与设置登记表在 engines/backstage-protocols.js（129 行纯数据）。
  // 求值期先取表；缺表 / 空表**当场抛错** —— 退化成「没有协议」会让注入文本少掉整个
  // 判断协议与设置边界，而那是不崩的错（推演照跑，只是从此不受约束）。
  const __BP = WA.backstageProtocols;
  if (!__BP || !__BP.__REG_B || !__BP.REASONING_PROTOCOL || !__BP.SIM_MODES || !__BP.PULSE_LEVELS) {
    throw new Error('backstage: 协议表未装载（engines/backstage-protocols.js 必须先于 engines/backstage.js 装载）');
  }
  const REASONING_PROTOCOL = __BP.REASONING_PROTOCOL;
  const VISIBILITY_SEMANTICS = __BP.VISIBILITY_SEMANTICS;
  const STRUCTURAL_RULES = __BP.STRUCTURAL_RULES;
  const INJECTION_RULES = __BP.INJECTION_RULES;
  const SIM_MODES = __BP.SIM_MODES;
  const TIME_POLICIES = __BP.TIME_POLICIES;
  const PULSE_LEVELS = __BP.PULSE_LEVELS;
  const __REG_B = __BP.__REG_B;

  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG_B]);
  function loadSettings() { return WA.settingsBus.read(__REG_B); }

  // v2.625.0（SNS-1 暗流口径面）：上游 prompt.js 的四句硬约束，折进推演前缀。
  //   为什么必须在这里说一遍：`currents` 的字段名（title/desc/stage）读起来像「已经发生的事」，
  //   模型于是把「打算绑架」写成「已经绑了」—— 暗流一旦被当成既成事实，正文就会先于结算
  //   演出结果，之后的 events_update 反倒成了补票。四条写死在这里，不散到各分支。
  //   纪律：本块只在**存在可见暗流**时输出（无暗流 ⇒ 零 token），不留注入空壳。
  // 刻意不导出到 WA.backstage：本块只由 buildPrompt 内部消费，导出即死导出（self-only）。
  const CURRENTS_RULES = [
    { key: 'direction', text: '①暗流的标题与摘要写的是「待发生的方向」，不是已经发生的事实；不得把暗流写成既成结果。' },
    { key: 'desc', text: '②旧摘要只能证明「打算这么做」，不能证明「已经做了」；没有新证据就沿用原阶段，不要替它升级。' },
    { key: 'agency', text: '③人物有自己的目标与节奏：镜头外的推进取决于在场者的处境，不必等玩家推动，也不要凭空替他们完成复杂结果。' },
    { key: 'recheck', text: '④输出前逐条复核：未结算的暗流不得被写成已兑现；写了兑现就必须有点名的事件或痕迹支撑。' }
  ];
  function currentsRulesBlock(s) {
    try {
      // 口径对**所有**暗流成立（含 hidden/private）：推演引擎看得到隐藏暗流，正因如此才最需要
      //   这句约束；而本块只有规则文本、不带任何暗流数据，所以不构成剧透。
      const cs = (s && Array.isArray(s.currents) ? s.currents : [])
        .filter(c => c && (c.id || c.title));
      if (!cs.length) return ''; // 无可见暗流 ⇒ 零 token，不留空壳
      return '【暗流口径】' + CURRENTS_RULES.map(r => r.text).join('');
    } catch (e) { return ''; }
  }
  // v2.6.0: 走 saveOrThrow 以便回传失败原因（save() 的布尔不足以说明「为什么没落盘」）
  function saveSettings(s) { return WA.settingsBus.saveOrThrow(__REG_B, s); }

  function getCtx() {
    try { return WA.mainWin.SillyTavern && WA.mainWin.SillyTavern.getContext ? WA.mainWin.SillyTavern.getContext() : null; }
    catch (e) { return null; }
  }

  // ── 串行推演链 ──
  let currentTask = null;
  let pendingAnchor = null;
  // A → B → A 之后聊天 ID 相同，存档却已重载。排队和在途任务均只属于原纪元。
  function simSession() { return { chat: WA.store.chatId(), epoch: WA.store.epoch() }; }
  function sameSession(session) {
    return session.chat === WA.store.chatId() && session.epoch === WA.store.epoch();
  }
  // 不持有旧世界。存档替换后，旧回执和未执行的收尾步骤随原稿一起失效。
  const saveRetries = new WeakMap();
  function pendingRetry() {
    const state = WA.store?.get?.();
    const row = saveRetries.get(state);
    if (!row) return null;
    const chat = getCtx()?.chat;
    const msg = chat?.[row.idx];
    if (sameSession(row.session) && msg && row.idx === chat.length - 1 &&
        (msg.swipe_id || 0) === row.swipe && String(msg.mes || '') === row.text) return row;
    saveRetries.delete(state);
    return null;
  }
  function queueNext(anchor, reason, manual) {
    if (pendingAnchor?.finish) pendingAnchor.finish({ ok: false, reason: 'superseded' });
    const next = { anchor, reason, ...simSession() };
    pendingAnchor = next;
    __simMark('skipped', 'queued', anchor.idx);
    const reply = { ok: true, queued: true };
    if (manual) reply.completion = new Promise(resolve => { next.finish = resolve; });
    return reply;
  }
  let taskSeq = 0;

  function latestAnchor() {
    const ctx = getCtx();
    const chat = ctx && ctx.chat;
    if (!chat || !chat.length) return null;
    const idx = chat.length - 1;
    const m = chat[idx];
    return { idx, swipe: m.swipe_id || 0, hash: String(m.mes || '').length + ':' + String(m.mes || '').slice(-32) };
  }
  // v0.9.0: 分支标识统一构造——worldFacts/currents 的 branchId 存「分支标识」（m{idx}_s{swipe}，
  // 与 store.currentBranchId() 同构），而非裸楼层号。旧实现仅存 anchor.idx，命名-语义错位。
  function anchorBranchId(anchor) {
    if (!anchor || typeof anchor.idx !== 'number') return '';
    return 'm' + anchor.idx + '_s' + (anchor.swipe || 0);
  }

  // ── 世界快照裁剪（控制token）──
  function compactState(s, budget) {
    const peopleList = Object.values(s.people || {});
    const sorted = peopleList.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return {
      clock: s.clock,
      background: s.background.text ? s.background.text.slice(0, 500) : '',
      pulse: s.worldPulse || null,
      facts: (s.worldFacts || []).slice(-20).map(f => ({ k: f.key, v: f.value })),
      // OPV23-3: 物理因果与硬约束注面
      world_physics: {
        ruptures: (WA.geophysicalReshaping && WA.geophysicalReshaping.isPathPassable) ? 'enabled' : 'normal',
        singularityTension: (WA.worldSingularity && WA.worldSingularity.getSingularityState) ? WA.worldSingularity.getSingularityState().tension : 0
      },
      people: sorted.slice(0, budget || 8).map(p => {
        // v2.51.0：人格快照与关系量值摘要——不注入的话模型看不到「已锁定」，
        //   每轮都可能重新发明一套人格（重骰的真实成因）。
        const row = {
          id: p.id, n: p.name, loc: p.location || '', act: p.action || '', intent: p.intent || '',
          knows: p.knowledge ? Object.keys(p.knowledge).slice(0, 10) : []
        };
        const pr = p.profile || {};
        const ps = pr.persona;
        if (ps && ps.locked === true) {
          // v2.51.0 修正：骰面在 registry 侧以 persona.d1..d5 **打平**存储；两形状兼容读取，
          //   使快照不因存放形状变化而静默丢失 pe（pe 缺失 = 模型看不到已锁定 = 重骰成因）。
          const dd = (ps.dice && typeof ps.dice === 'object') ? ps.dice : ps;
          row.pe = (ps.slot || '?') + '|' + ['d1', 'd2', 'd3', 'd4', 'd5'].map(function (k) { return dd[k] === undefined ? '?' : dd[k]; }).join(',');
        }
        const paText = pr.personalityAnchor || p.personalityAnchor || '';
        if (paText) row.pa = String(paText).slice(0, 40);
        const rels = Array.isArray(pr.relations) ? pr.relations.slice(-6) : [];
        if (rels.length) row.rel = rels.map(function (x) {
          return x.target + ':' + (x.intimacy === undefined ? '?' : x.intimacy)
            + (x.trust === undefined ? '' : '/T' + x.trust)
            + (x.vigilance === undefined ? '' : '/V' + x.vigilance);
        }).join(' ');
        return row;
      }),
      currents: (s.currents || []).filter(c => !['已结束', 'closed'].includes(c.stage)).slice(0, 10).map(c => ({
        id: c.id, t: c.title, v: c.visibility, pub: c.publicity || 'private', st: c.stage, s: (c.summary || '').slice(0, 120),
        causes: Array.isArray(c.causes) && c.causes.length ? c.causes.filter(x => typeof x === 'string').slice(-4).map(x => x.slice(0, 120)) : undefined,
        participants: Array.isArray(c.participants) && c.participants.length ? c.participants.filter(x => typeof x === 'string').slice(0, 4).map(x => x.slice(0, 40)) : undefined
      })),
      // v2.404.0 选择回流：玩家确认过的选择是**必须结算的显式输入**。病灶（R245）：
      //   推演模型只看「世界现在的样子」，看不到「世界为什么变成这样」——它在
      //   branchTree/storyChoice 里确认的选择推不出后果：分支没分支、后果没后果。
      //   三档口径：chosen=必须结算；open=悬挂线索（给全选项，模型可预判各分支含义）；
      //   applied=已兑现（照常结算但注明）。零选择时数组为空，零 token。
      choices_recent: (() => {
        // v2.404.0 两源合并：storyChoice.points（走 commit 兑现链的正式选择）+
        //   branchTree.nodes（轻量分叉记账：只有 prompt/options/choice，无 ops 兑现链）。
        //   branchTree 的 fork 也是「模型在正文给选项」的来源，同样回流；同 id 同源去重。
        const scPts = (s.storyChoice && Array.isArray(s.storyChoice.points)) ? s.storyChoice.points : [];
        const btNodes = (s.branchTree && Array.isArray(s.branchTree.nodes)) ? s.branchTree.nodes : [];
        const rows = [];
        scPts.forEach(p => rows.push({
          id: p.id, round: p.round, q: (p.prompt || '').slice(0, 80),
          st: p.chosenAt > 0 ? 'chosen' : 'open',
          pick: p.choice || '', applied: p.appliedAt > 0, src: 'sc',
          opts: p.chosenAt > 0 ? [] : (p.options || []).map(o => o.label).filter(Boolean).slice(0, 6)
        }));
        btNodes.forEach(n => rows.push({
          id: n.id, round: n.round, q: (n.prompt || '').slice(0, 80),
          st: n.chosenAt > 0 ? 'chosen' : 'open',
          pick: n.choice || '', applied: false, src: 'bt',
          opts: n.chosenAt > 0 ? [] : (n.options || []).filter(Boolean).slice(0, 6)
        }));
        const seen = {}; const uniq = [];
        // v2.657.0（V43 P1-1）：**按 id 去重，不按「id+来源」去重**。
        //   缺口原句（V42 §3 实测）：`choices_recent` 的六行由**同一个 ID 的两个来源**
        //   重复占用，于是六个名额只装得下三个独立决定。旧去重键是 `id + ':' + src`，
        //   同一选择点被 storyChoice 与 branchTree 各记一次时，两条都被当成「不同的」。
        //   现在：同 id 只留一条；同轮撞车时**正式选择链（sc）优先** —— 它带 ops 兑现链，
        //   是更能回答「世界为什么变成这样」的那一份。
        rows.sort(function (a, b2) {
          const d = (b2.round || 0) - (a.round || 0);
          if (d !== 0) return d;
          if (a.src === b2.src) return 0;
          return a.src === 'sc' ? -1 : 1;
        }).forEach(r => { if (!seen[r.id]) { seen[r.id] = 1; uniq.push(r); } });
        return uniq.slice(0, 6);
      })(),
      echoes_recent: (s.echoes || []).slice(-5).map(e => ({ r: e.refCurrent, res: (e.result || '').slice(0, 80) })),
      foreshadows: (s.memory.foreshadows || []).filter(f => f.status === 'waiting' || f.status === 'developing').slice(0, 8).map(f => ({ id: f.id, c: f.content.slice(0, 60), st: f.status })),
      opinion_top: (s.opinion.canon || []).slice(-3).map(o => ({ t: o.title || o, cl: o.claim_status || '' })),
      evolution_active: (WA.evolution && WA.evolution.activeSnapshot) ? WA.evolution.activeSnapshot() : { events: [], factions: [], winds: [] }
    };
  }

  // ── 近期正文提取 ──
  function recentText(n) {
    const ctx = getCtx();
    const chat = (ctx && ctx.chat) || [];
    return chat.slice(Math.max(0, chat.length - (n || 8))).map(m => {
      const who = m.is_user ? '【玩家】' : '【' + (m.name || '正文') + '】';
      return who + String(m.mes || '').slice(0, 1200);
    }).join('\n---\n');
  }

  // v2.2.0: 事件链入账计量——「推演说要发生的事件」是否真进了 state，此前完全不可观测
  //   （applyResult 对 events_create/events_update 零消费，整条链静默丢弃）
  // v2.51.0: chanPersona/chanRelation = 本轮**接收**的两节条目数。
  //   这两节写库发生在事务外（registry 自带事务，不可嵌套），state 差分看不到它们；
  //   契约对账器需用「接收计数」判定「声明↔消费」，否则误报「声明但未消费」。
  const __applyStat = { eventsCreated: 0, eventsUpdated: 0, eventsLoose: 0, lastAt: 0, chanPersona: 0, chanRelation: 0 };
  // v2.51.0：推演侧人格/关系通道。store.transact 回调是**同步**的，而 registry 的写入
  //   自己也要开事务 -> 不能在事务内嵌套调用。故 applyResult 只把已校验的写法收进缓冲，
  //   待事务提交后由 _start 落库（写失败只降级为日志，不回滚已结算的世界状态）。
  const __personaWrites = [];
  const __relationWrites = [];
  // v2.160.0（TP4）：推演结算的显式 opId 序号（见 _start 里的取票注释）。
  let __simSeq = 0;

  const backstage = WA.backstage = {
    getSettings: loadSettings,
    /**
     * v2.261.0（V6 OPV6-6）：**预算余量读口**（只读，不写配置、不裁决）。
     *
     * 为什么这个口要开在 backstage：预算档位 `injectBudget` 就是本模块的设置项，且
     *   「-1 自动 / 0 不限 / 正数手动」三态与它的 `sentinels` 声明同住一份登记表。
     *   玩家问「我的额度还剩多少、要不要调」时，回答必须从**同一处**出，不能由面板
     *   各自拿 `lastInjection.budget.cap - used` 现算（那样「算不算饱和」会有两种结论）。
     *
     * 口径：
     *   · `stored`   —— 落盘值原样回显（-1 / 0 / 正数），玩家能看见自己配的是什么；
     *   · `resolved` —— 现算一档（`resolveBudget`），带 `mode` 与 `modeText`；
     *   · `last`     —— 上一轮注入的实际用量（读 `store.lastInjection.budget`，走
     *                  `injectBudget.budgetView` 同一判据）；**未注入过就是 null**，
     *                  不拿 `resolved` 冒充「用过」。
     *   `advice` 只是建议：本口**没有任何写路径**——改不改额度由玩家决定。
     */
    budgetHeadroom() {
      const out = { stored: null, resolved: null, last: null, advice: null, note: '' };
      let st = null;
      try { st = loadSettings(); } catch (e) { out.note = '设置读取失败：' + (e && e.message); return out; }
      out.stored = (st && typeof st.injectBudget === 'number') ? st.injectBudget : null;
      // ① 现算一档：即便还没推演过，也要能回答「按你现在的配置，额度是多少」
      try {
        const rb = WA.injectBudget.resolveBudget(out.stored == null ? undefined : out.stored);
        const bv = WA.injectBudget.budgetView({ budget: rb.budget, used: 0, overBudget: false, budgetMode: rb.mode, requested: rb.requested, contextSize: rb.contextSize, source: rb.source });
        out.resolved = { budget: rb.budget, source: rb.source, mode: rb.mode, requested: rb.requested, contextSize: rb.contextSize, modeText: bv ? bv.modeText : null };
      } catch (e2) { out.resolved = null; }
      // ② 上一轮的真实用量：没有就是没有（不合成「用了 0」）
      try {
        const li = (WA.store && WA.store.get) ? WA.store.get().lastInjection : null;
        const b = (li && li.budget) ? li.budget : null;
        if (b) {
          const bv = WA.injectBudget.budgetView(b);
          out.last = bv;
          out.advice = bv ? bv.advice : null;
        }
      } catch (e3) { out.last = null; }
      out.note = (out.stored === -1 && out.resolved && out.resolved.mode === 'auto-noctx')
        ? '存的是自动档（-1），但当前量不到宿主上下文窗口，实际额度恒为 ' + out.resolved.budget + 't'
        : '';
      return out;
    },
    // v2.6.0: 回传写入结果——面板据此区分「真保存」与「被环境吞掉」，不再无条件报成功。
    // v2.7.0: 落盘前先归一（`settingsBus.normalize`）——区间/枚举的声明已在 __REG_B 上，
    //   写进去的就是界面显示的那份，不再有「磁盘 -5、引擎按 1 算」的隐性第二套值。
    setSettings(obj) {
      const s = WA.settingsBus.normalize(__REG_B, Object.assign(loadSettings(), obj || {}));
      const w = saveSettings(s); WA.emit('backstage:settings', s); return w;
    },
    /**
     * v2.51.0：把本轮收集到的人格/关系写入 registry。
     *   ① 骰面已锁定者一律拒收（already-locked），不重骰；演化必须走 setPersonaDice 的显式单维入口；
     *   ② 关系行落在**持有者**名下（单向），与对侧各自独立；
     *   ③ 写失败只记账并降级为日志——已结算的世界状态不因人格通道失败而回滚。
     */
    flushPersonaChannels() {
      const stat = { personaTry: __personaWrites.length, personaOk: 0, personaRej: 0, relTry: __relationWrites.length, relOk: 0, relRej: 0, reasons: {} };
      const bucket = function (rsn) { stat.reasons[rsn] = (stat.reasons[rsn] || 0) + 1; };
      if (WA.registry) {
        __personaWrites.forEach(function (w) {
          if (!w.name) { stat.personaRej++; bucket('missing-name'); return; }
          let res = null;
          try { res = WA.registry.setPersonaDice(w.name, w.dice, { slot: w.slot, note: w.note || '' }); }
          catch (e) { res = { ok: false, reason: 'throw' }; }
          if (res && res.ok) { stat.personaOk++; try { WA.registry.register(w.name); } catch (e) {} }
          else { stat.personaRej++; const rr = (res && res.reason) || 'unknown'; bucket(rr); if (rr !== 'already-locked' && rr !== 'no-change') WA.log('warn', '人格写入被拒: ' + w.name + ' -> ' + rr); }
        });
        __relationWrites.forEach(function (w) {
          let res = null;
          try { res = WA.registry.setRelations(w.name, [w.row]); }
          catch (e) { res = { ok: false, reason: 'throw' }; }
          if (res && res.ok) { stat.relOk++; try { WA.registry.register(w.name); } catch (e) {} }
          else { stat.relRej++; bucket((res && res.reason) || 'unknown'); }
        });
      } else { stat.personaRej = stat.personaTry; stat.relRej = stat.relTry; bucket('no-registry'); }
      __personaWrites.length = 0; __relationWrites.length = 0;
      __applyStat.lastChannels = stat; __applyStat.lastAtChannels = clockWall();
      return stat;
    },
    /**
     * v2.51.0：人格/关系通道的最近一次落库结果。
     *   外部消费方：inspector-state.checkPersonaRelation（落库被拒时给 warn）。
     *   为何要暴露：拒收是**静默**的（AI 每轮重发人格都会被 already-locked 挡掉），
     *   而「模型没给」与「给了但被拒」在日志里长得一样，没有这个视图就无法区分。
     */
    channelStat() { return { last: __applyStat.lastChannels || null, at: __applyStat.lastAtChannels || 0, pending: __personaWrites.length + __relationWrites.length }; },

    isRunning: () => !!currentTask,
    pending: () => pendingAnchor,

    /** v2.403.0：推演健康台账读口（只读副本）。台账定义见文件头 __simHealth 注释。 */
    simHealth() { return { ...__simHealth, retryId: pendingRetry()?.id ?? null }; },
    // 必须指定失败任务。旧按钮、双击和重入均不得退化为新推演。
    retrySave(id) {
      const row = pendingRetry();
      if (!row || row.id !== id || currentTask) return { ok: false, reason: 'stale' };
      return row.resume();
    },
    /** v2.403.0：推演健康一句话（玩家面措辞真源，health-preflight 与概览页整句取用，不各自拼）。 */
    simHealthLine() {
      if (pendingRetry()) return '世界推演尚未保存。检查存储空间后，在设置中点“重试保存推演”，无需重新推演。';
      const h = __simHealth;
      const t = (h.at && typeof h.at === 'number') ? new Date(h.at) : null;
      const when = t ? (t.getHours() + ':' + String(t.getMinutes()).padStart(2, '0')) : '';
      if (h.state === 'never') return '世界推演还没启动过：回复一轮后自动开始。';
      if (h.state === 'running') return '世界推演正在结算这一轮。';
      if (h.state === 'ok') return '世界推演正常：最近一次结算在 ' + when + '，共入账 ' + h.okCount + ' 次。';
      if (h.state === 'skipped') {
        const why = {
          'auto-off': '自动推演已关（可在设置里打开）',
          'manual-mode': '推演处于手动模式（需在面板手动触发）',
          'no-chat': '还没有聊天正文可供推演',
          'queued': '上一轮还没结算完，本轮已排队',
          'channel-unset': '推演通道没有配置（未配置时会回落默认通道，请到设置页检查）',
          'no-result': '推演跑了但没有拿到结果，本轮没有变化入账'
        }[h.reason];
        return '世界推演被跳过了：' + (why || ('原因：' + h.reason)) + (when ? '（' + when + '）' : '');
      }
      // failed
      return '世界推演失败了（' + h.reason + (when ? '，' + when : '') + '）：请检查推演配置和存档状态。';
    },

    requestSimulate(reason) {
      const st = loadSettings();
      // v2.4.0: 布尔配置归一化。此前 `!st.autoSimulate` 把 undefined（旧存档缺该子键）
      //   与字符串 'false' 一并判为「关」，自动推演被静默关停且用户看不到任何开关变化。
      //   回落值取登记 def（单一真源），不在此另写一份默认值。
      if (!WA.settingsBus.toBool(st.autoSimulate, __REG_B.def.autoSimulate) && reason === 'after-reply') return __simSkip('auto-off');
      if (st.simulationMode === 'manual' && reason === 'after-reply') {
        // v2.407.0：这里改用**内联字面量**，因为拒收码门禁（第十二面）与恢复映射的现场复算
        //   都只认 `reason: 'x'` 这种形态 —— 经 __simSkip 中转时码名是参数，两处判据都看不见它，
        //   于是 REJECT_FACE 里那条码自 v2.406.0 起一直被算成「快照过期」。
        //   语义一字未变：仍然记一次 skipped、仍然 `ok:false + reason`。
        __simMark('skipped', 'manual-mode');
        return { ok: false, reason: 'manual-mode' };
      }
      const anchor = latestAnchor();
      if (!anchor) return __simSkip('no-chat', anchor && anchor.idx);
      if (currentTask) return queueNext(anchor, reason, false);
      return this._start(anchor, reason);
    },

    /** 手动触发（绕过manual/auto限制） */
    forceSimulate() {
      const anchor = latestAnchor();
      if (!anchor) return __simSkip('no-chat', anchor && anchor.idx);
      if (currentTask) return queueNext(anchor, 'manual', true);
      return this._start(anchor, 'manual');
    },

    async _start(anchor, reason) {
      // 包括失败时已排队的同楼任务：等用户显式补存，不再取新 opId。
      const retry = pendingRetry();
      if (retry) return { ok: false, reason: 'store-save-failed', retryId: retry.id };
      let pendingSave = null, completion = null, afterCommit;
      // 待保存期间仍占用串行任务位，避免旧结果晚到时覆盖下一轮状态。
      const release = () => {
        currentTask = null;
        if (pendingAnchor) {
          const p = pendingAnchor;
          pendingAnchor = null;
          if (!sameSession(p)) {
            p.finish?.({ ok: false, reason: 'chat-changed' });
          } else {
            const run = this._start(p.anchor, p.reason || 'catch-up');
            if (p.finish) run.then(p.finish, error => p.finish({ ok: false, error }));
          }
        }
      };
      let changeBefore=null;
      try { if(WA.worldChanges) changeBefore=WA.worldChanges.capture(); } catch(e) { WA.log('warn','世界变化基线异常',e&&e.message); }
      // anchor.hash 只含长度和末 32 字，识别不了等长前缀编辑。原文仅供内存比对，不进入事件或存档。
      const inputText = String(getCtx()?.chat?.[anchor.idx]?.mes || '');
      const id = ++taskSeq;
      const ac = new AbortController();
      const session = simSession();
      const { chat } = session;
      const fail = (why, extra = {}, status = null) => {
        __simMark('failed', why, anchor && anchor.idx);
        WA.emit('backstage:failed', { id, anchor, reason: why, status, chat });
        return { ok: false, reason: why, ...extra };
      };
      currentTask = { id, ac, anchor, reason };
      WA.emit('backstage:started', { id, reason });
      __simMark('running', reason, anchor && anchor.idx);
      try {
        // v0.8 账本存档点：推演前快照演化状态
        if (WA.ledger) WA.ledger.saveCheckpoint();
        // ── v2.131.0（O13）：**迟到结果拦截接进主写路径**（stale-guard 的首次真实消费）──
        //   病灶（O13 计划原文）：本引擎在 v2.130.0 落地了 `begin` / `verdict` 两面，但
        //   **产品侧只有设置开关与诊断读数**，于是「旧聊天的推演结果写进新聊天」这条链
        //   在本仓依旧无人拦：每次请求都带着「发出时的现场」记账，结果回来时现场可能
        //   已经是另一个聊天 / 另一个角色了。
        //   接法：**发请求前取票**（t0 现场），**结算写库前校验**（落库那一刻的现场）。
        //   关（默认）：`begin` 返回 `{ok:false}`，`verdict` 对任何票一律放行 ⇒ 行为与本版之前**逐字一致**。
        // v2.524.0 收口（真病，非测试问题）：`begin` 返回的是**信封**
        //   `{ok, ticket, snapshot}`，不是票号本身，而 v2.130.0 起这里把整个信封
        //   当票号交给 `verdict` —— 后者按边界 3「票号必须是 begin 返回的那一个」
        //   做类型检查（非字符串 ⇒ missing-key）。此前 stale-guard 默认关，
        //   `verdict` 在关态一律放行，这条错法被开关掩着；v2.412.0 全开之后
        //   每一次推演结算都会被自己判成 `missing-key` ⇒ **整份结果被丢弃**，
        //   即「世界推演静默全废」。故取票必须显式取 `envelope.ticket`。
        const sgBegin = (WA.staleGuard && typeof WA.staleGuard.begin === 'function')
          ? (function () { try { return WA.staleGuard.begin('backstage'); } catch (e) { return null; } })()
          : null;
        const sgTicket = (sgBegin && sgBegin.ok === true && typeof sgBegin.ticket === 'string' && sgBegin.ticket)
          ? sgBegin.ticket : null;
        const result = await this._runInference(anchor, ac.signal, session);
        if (ac.signal.aborted) return fail('aborted', { aborted: true });
        if (!sameSession(session)) return fail('stale', { stale: true });
        if (result) {
          // 落地前问「还算数吗」：**拒收即丢弃整份结果**（不写库、不落人格），
          //   并把拒收写进日志 —— 「推演没生效」与「模型没给」必须能分开读。
          if (WA.staleGuard && typeof WA.staleGuard.verdict === 'function' && sgTicket) {
            const v = (function () { try { return WA.staleGuard.verdict(sgTicket, 'backstage'); } catch (e) { return null; } })();
            if (v) {
              WA.log('warn', '推演结果作废（现场已变：' + ((v.faces || []).join('/') || v.reason) + '）'
                + (v.was && v.now ? '：' + JSON.stringify({ was: v.was, now: v.now }) : ''));
              return fail('stale', { stale: true, verdict: v, anchor });
            }
          }
          // 字数限制截断（v0.5 limits引擎）
          const clamped = WA.limits ? WA.limits.clampBackstageResult(result) : result;
          // ── v2.160.0（TP4）：推演结算接入**跨引擎提交契约**（core/commit.js）────
          //   缺口（TP4 原文）：「新外交、运输、履约和地点效果将同时触及多引擎，**局部
          //   幂等不能直接推出整条链幂等**」。本链正是这样一条链：世界写入（people /
          //   world / evolution / events…）→ 事务外的人格与关系落库 → 通知；而原先的
          //   幂等面全是局部的（applyResult 自己答不出「这一楼推演过没有」）。
          //   接法：取票（显式 opId = 楼层/滑动 + 本轮结算序号）→ begin（同键已提交过
          //   ⇒ 只回原回执、不重做）→ commit（世界写入与**回执同一事务**）→ defer /
          //   flush（不可同草稿执行的 registry 写口在事务提交后统一落库；失败可经
          //   retryEffects **单独重试**，绝不重做已提交的世界写入）。
          //   为什么显式给 opId 而不用 `store.floorSig()` 的默认键：推演结果来自模型，
          //   不是可重放的确定性操作 —— 同一楼层手动再推演一次是**正当操作**，按楼层
          //   去重会把它误判成重复（这是「默认键」在产品侧的边界，如实登记在此）。
          //   降级可见：`WA.commit` 缺席时**逐字走下面那行原路径**（与 v2.159.0 一致）。
          const __ck = (WA.commit && typeof WA.commit.opKey === 'function')
            ? (function () {
              try { return WA.commit.opKey({ opId: 'backstage@' + anchorBranchId(anchor) + '#' + String(++__simSeq), site: 'backstage' }); }
              catch (e) { return ''; }
            })()
            : '';
          const __cb = (__ck && WA.commit && typeof WA.commit.begin === 'function')
            ? (function () {
              try {
                return WA.commit.begin(__ck, { site: 'backstage', floor: anchor && anchor.idx, swipe: (anchor && anchor.swipe) || 0 });
              } catch (e) { return null; }
            })()
            : null;
          let tx = null;
          let __chStat = null;
          if (__cb && __cb.ok === true) {
            // 人格/关系落库走 registry（自带事务、不可同草稿执行）⇒ 登记为**事务后副作用**。
            try {
              WA.commit.defer(__cb.chain, 'persona-channels', () => { __chStat = this.flushPersonaChannels(); return true; });
            } catch (e) { WA.log('warn', 'commit.defer 失败（人格/关系将退回直调）', e && e.message); }
            tx = WA.commit.commit(__cb.chain, draft => this.applyResult(draft, clamped, anchor));
            if (tx && tx.reused === true) WA.log('info', '世界推演重复提交被拒（opId=' + __cb.key + ' 已有回执，世界不再写一次）');
          } else {
            tx = WA.store.transact(draft => { this.applyResult(draft, clamped, anchor); });
          }
          afterCommit = () => {
            // v2.51.0：事务提交后落人格/关系（registry 自带事务，故必须在 tx 之外）
            try {
              if (__cb && __cb.ok === true) {
                const fr = WA.commit.flush(__cb.chain);
                if (fr && fr.pending) {
                  // 提交后副作用未落 ⇒ **只重试副作用**（世界写入不重做 —— TP4 点名）。
                  const rr = WA.commit.retryEffects(__cb.chain);
                  WA.log('warn', '推演结算副作用未落，已单独重试 pending=' + fr.pending
                    + ' reasons=' + JSON.stringify((rr && rr.reasons) || {}));
                }
              } else {
                __chStat = this.flushPersonaChannels();
              }
              const chStat = __chStat;
              // v2.51.0：落库结果进日志（真实业务消费点）——此前成败不可见，
              //   「推演产出了人格但没落库」与「模型根本没给」在日志里长得一样。
              if (chStat && (chStat.personaTry || chStat.relTry)) {
                WA.log('info', '人格/关系落库 persona ' + chStat.personaOk + '/' + chStat.personaTry
                  + ' relation ' + chStat.relOk + '/' + chStat.relTry
                  + (Object.keys(chStat.reasons || {}).length ? ' 拒因:' + JSON.stringify(chStat.reasons) : ''));
              }
            } catch (e) { WA.log('warn', '人格/关系落库异常', e && e.message); }
            // ── v2.277.0（V7 OPV7-1）：把本轮 26 节事实**翻译**给结构化引擎 ──────────
            //   病灶（OPV7-1 计划原文）：applyResult 把 26 节全部写进叙事存储，结构化引擎
            //   零消费。实测 36 个目标引擎里 backstage 只调过 1 个（plan），18 个是零写口驱动。
            //   位置三条理由（都不能换）：
            //     ① **必须在 tx 之外**：写口内部各自 store.transact，嵌进来会回滚连锁；
            //        与 flushPersonaChannels 同层就是因为它也是“事务后副作用”。
            //     ② 必须在 tx.ok 之后：结算失败时世界里没有这批事实，分发出去就是无中生有。
            //     ③ 必须在人格/关系之后：人格通道可能新建人物，分发器要写的人得先存在。
            //   默认关（enabled:false）⇒ 本段逐字不影响旧行为；开了才分发。
            //   返回的拒收分桶只作读数：**不抛错、不回滚世界写入**（推演本体已经落库，
            //   分发失败不该让整个世界推演判失败）。
            try {
              if (WA.intake && typeof WA.intake.run === 'function') {
                const __ir = WA.intake.run(clamped, anchor);
                if (__ir && __ir.ok) __applyStat.intakeWritten = __ir.written | 0;
              }
            } catch (e) { WA.log('warn', '推演结果分发异常', e && e.message); }
            // ── v2.294.0（V8 OPV8-4/EXV8-2）：轮次驱动器 ──────────────────────
            //   把「每轮只需推进状态」的悬空引擎（tolerance/motif/marginal/quota/
            //   spotlight/rhythmLoop/eraCycle）推进一轮。与 intake.run 同层的
            //   事务后副作用；各引擎自读开关、关着如实回 disabled。默认关，
            //   不开则本段逐字不影响旧行为。失败不抛、不回滚（同 intake 口径）。
            try {
              if (WA.roundDrivers && typeof WA.roundDrivers.tickAll === 'function') {
                WA.roundDrivers.tickAll();
              }
            } catch (e) { WA.log('warn', '轮次驱动异常', e && e.message); }
            try {
              if (WA.storylineAdvance && typeof WA.storylineAdvance.tick === 'function') WA.storylineAdvance.tick();
            } catch (e) { WA.log('warn', '暗流阶段推进异常', e && e.message); }
            // v2.625.0（R305 SNS-2 / EX-8）：失约回声 —— 把「有人等空了」记到等的那个人身上。
            //   位置与暗流推进同层（结算后副作用）：失约的结果是这一轮 settle 出来的，
            //   同一层回收才不会漏；幂等靠记录上的 echoAt，重复调用零变化。
            try {
              if (WA.appointment && typeof WA.appointment.echoMissed === 'function') WA.appointment.echoMissed({});
            } catch (e) { WA.log('warn', '失约回声异常', e && e.message); }
            try { if (WA.worldChanges) WA.worldChanges.settle(changeBefore); } catch (e) { WA.log('warn', '世界变化摘要异常', e && e.message); }
            // ── v2.285.0（V7 EXV7-1）：今日世界简报拍快照 ──────────────────────
            //   与 intake.run 同层（事务后副作用），但方向相反：intake 是「把事实写进
            //   引擎」，简报是「引擎吃进了多少，读出来」。位置必须在 intake 之后 ——
            //   分发先落账，快照才拍得到这一轮的增量（反着排会把这轮的写入漏进
            //   下一轮的简报里）。不走总线订阅（run.js 对 backstage:settled 的
            //   监听位数有断言，新订阅者会污染那条读数），只走这个直调口。
            //   失败不抛、不回滚、只作读数（观察层失败不许影响主链）。
            try {
              if (WA.worldBriefing && typeof WA.worldBriefing.snap === 'function') {
                WA.worldBriefing.snap(anchor);
                if (WA.playerArchive && WA.playerArchive.checkpoint) {
                  const ar = WA.playerArchive.checkpoint();
                  if (WA.ledgerTimeline) WA.ledgerTimeline.note('playerArchive', ar.ok, ar.reason || ar.status || 'captured');
                }
              }
            } catch (e) { WA.log('warn', '世界简报快照异常', e && e.message); }
            // v0.8 账本差分记录
            try { if (WA.ledger) WA.ledger.recordChanges(); }
            catch (e) { WA.log('warn', '推演账本差分记录失败（不拦结算）', e); }
          };
          if (tx && tx.ok) {
            // v2.670.0（R390）：判定改走 store 的三态出处（只有 false 是落盘失败；null = 批内延迟，下面接 whenPersisted）。
            if (WA.store.persistedState(tx) === 'failed') {
              const receipt = tx.tx || tx;
              if (!receipt.retrySave || !sameSession(session) || receipt.state !== WA.store.get()) return fail('store-save-failed');
              const resume = () => {
                currentTask = { id, ac, anchor, reason };
                try {
                  if (!receipt.retrySave()) return fail('store-save-failed', { retryId: id });
                  // 先消费票，再运行原先因保存失败而未执行的收尾。绝不重跑 applyResult。
                  saveRetries.delete(receipt.state);
                  return settle(true);
                } finally { release(); }
              };
              saveRetries.set(receipt.state, { id, session, idx: anchor.idx, swipe: anchor.swipe, text: inputText, resume });
              return fail('store-save-failed', pendingRetry() ? { retryId: id } : {});
            }
            // Automatic tasks run independently of the after batch. Manual callers may
            // themselves own the batch, so do not await its flush inside the callback.
            if (tx.whenPersisted) pendingSave = tx.whenPersisted;
          } else {
            // v2.196.0（U2 批次⑥）：**失败不再冒充成功**。此前这里只记一条 error 日志，
            //   随后**无条件**走 emit('backstage:settled') + return { ok:true }。实测
            //   （probe_b.js）：链内某一步抛错 ⇒ 世界一格未动、回执 0、事务未提交，
            //   而 _start 照样回报成功、照样发 settled。两个真消费者因此被骗：
            //     · ui/panel.js 的悬浮球「呼吸动画」被 settled 关掉（点了中止也不会停在运行态）；
            //     · engines/bridge.js 的世界投影缓存被无谓作废（白扔一次重建）。
            //   两态必须分开：settled **只**表示真的落库了；失败走 failed（带上得病理由）。
            WA.log('error', '世界推演结算事务失败，未提交');
            const __why = 'store-' + ((tx && (tx.aborted ? 'aborted' : tx.error ? 'threw' : 'refused')) || 'failed');
            return fail(__why);
          }
        }
        // v2.403.0：result 为空 ⇒ 推演没产出（通道未配置已在 _runInference 记 channel-unset；
        //   此处兜底 no-result，防止「静默冒充成功」再次骗过玩家面）。
        if (!result) {
          const why = __simHealth.reason === 'channel-unset' ? 'channel-unset' : 'no-result';
          if (why === 'no-result') __simMark('skipped', why, anchor.idx);
          WA.emit('backstage:failed', { id, anchor, reason: why, status: null, chat });
          return { ok: false, reason: why };
        }
        function settle(saved) {
          if (!sameSession(session)) return fail('stale', { stale: true });
          if (!saved) return fail('store-save-failed');
          // 直存、批退出、补存共用确认点。批内不能提前驱动下一轮。
          afterCommit();
          if (!sameSession(session)) return fail('stale', { stale: true });
          WA.log('info', '世界推演结算完成 anchor=m' + anchor.idx);
          WA.emit('backstage:settled', { id, anchor });
          __simMark('ok', 'settled', anchor && anchor.idx);
          // v2.407.0（三缝①）：结算成功 ⇒ 本轮吃过的楼层算「已读」，把书签推进到该锚。
          //   为什么挂在「成功」而不是「开始」：推演失败/作废的轮次没真正读过这段正文
          //   （staleGuard 作废、通道未配置都在成功点之前返回），提前推进会让「已读」
          //   变成假账 —— 与边界③（只前进不后退、回退如实拒绝）同一口径。
          //   降级：模块缺席 / 总开关关闭 ⇒ mark 内部如实返回 disabled，这里静默不拦。
          try { if (WA.readingBookmark && WA.readingBookmark.mark) WA.readingBookmark.mark(anchor); }
          catch (e) { WA.log('warn', '阅读书签推进失败（不拦结算）', e); }
          return { ok: true };
        }
        if (!pendingSave) return settle(true);
        completion = pendingSave.then(settle).finally(release);
        return { ok: true, pendingSave: true, completion };
      } catch (e) {
        if (ac.signal.aborted) return fail('aborted', { aborted: true });
        if (!sameSession(session)) return fail('stale', { stale: true });
        WA.log('error', '世界推演失败: ' + (e && e.message || e));
        const status = Number.isInteger(e?.status) ? e.status : null;
        return fail(status ? 'HTTP ' + status : 'inference-error', { error: e }, status);
      } finally {
        if (!completion) release();
      }
    },

    abort() { if (currentTask) currentTask.ac.abort(); },

    // ════════════════════════════════════════════════════
    // 推演提示词（完整版）
    // ════════════════════════════════════════════════════
    buildPrompt(anchor, worldbookSection) {
      const st = loadSettings();
      const s = WA.store.get();
      const snap = compactState(s, st.npcBudget);
      const meetings = s.livingWorld && s.livingWorld.intersections;
      if (Array.isArray(meetings)) {
        const recent = meetings.slice(-4).filter(m => m && typeof m.id === 'string' && m.id && m.id.length <= 120 &&
          Array.isArray(m.participants) && m.participants.length === 2 && m.participants.every(n => typeof n === 'string' && n) && m.participants[0] !== m.participants[1]);
        if (recent.length) snap.peer_meetings = recent.map(m => ({ id: m.id, who: m.participants.map(n => n.slice(0, 40)),
          place: String(m.place || '').slice(0, 60), what: String(m.summary || '').slice(0, 120) }));
      }
      // v0.8: 预设覆写（默认全null时使用内置段）
      const ov = WA.preset ? WA.preset.getSegmentOverrides() : {};
      const segEngineRole = ov['engine-role'] || '你是「世界背面」推演引擎：镜头之外，世界仍在继续。你不续写正文，只做世界结算。';
      const segReasoning = ov['reasoning'] || REASONING_PROTOCOL;
      const segOutFmt = ov['output-format'] || INJECTION_RULES;
      const segJsonNotes = ov['json-notes'] || '';
      // v0.8.3: 世界规则库（12模块铁律）——默认注入精简守则，全量模式注入完整规则
      const rulesBlock = WA.rules ? (st.fullRules ? WA.rules.getAll() : WA.rules.coreSummary()) : '';
      const sys = [
        segEngineRole,
        '',
        segReasoning,
        '',
        rulesBlock,
        '',
        VISIBILITY_SEMANTICS,
        '',
        STRUCTURAL_RULES,
        '',
        segOutFmt,
        '',
        SIM_MODES[st.simulationMode] || SIM_MODES.balanced,
        TIME_POLICIES[st.timePolicy] || TIME_POLICIES.cautious,
        PULSE_LEVELS[st.pulseActivity] || PULSE_LEVELS.normal,
        // v2.129.0（A3）：正文时间锚点纪律。世界钟（calendar/chrono）与正文里的时间
        //   **从不互相校准**（全库无一条边是“从正文回读”），而推演引擎正是把
        //   “此刻几日”写进世界的那一个——不给它锚点纪律，它就只能据模型自己编。
        (WA.storyclock && WA.storyclock.discipline ? WA.storyclock.discipline() : ''),
        st.customInstruction ? '【用户自定义推演指令】' + st.customInstruction : '',
        '',
        '【输出契约】必须且只能回复一个JSON对象，结构：',
        '{',
        ' "clock": "新的世界时间标签(可空字符串表示不变)",',
        ' "world_pulse": {"pressure": 0-3, "trend": "rising|falling|steady", "note": "一句话"},',
        ' "worldFacts": [{"key":"...","value":"...","scope":"world|region|personal"}],',
                // v2.60.0：本节内字段对账补声明——引擎**真实读取**、契约却从未要求的字段，
        //   模型按契约必然不给 ⇒ 该能力**由构造即死**（v2.59.0 的 relation_update 两轴是同型单例）。
        //   本轮以行为探针（Proxy 追踪 applyResult 的真实读取）扫遍全部 26 节，抓出四处同型：
        //   · people.aliases —— `pmem.holderSet` 用它把别名归到本体记忆；不声明 ⇒ **别名召回恒空**；
        //   · chronicle.refs / foreshadows.links —— 不声明 ⇒ 模型永不主动给，
        //     **溯源引用永远退回引擎兜底锚定**，生产方形同废弃；
        //   · events_create.stage —— 引擎校验合法性并采用（非法才回落首阶段）；不声明 ⇒
        //     **新事件永远从首阶段开始**，推演无法宣告「已推进到某阶段」。
        //   avatar/resources 一并列出：引擎收得下、保留不丢（属可给字段；avatar 常由载体方写入）。
        //   配套锁：tests/rel-contract-v2600.js（**节内字段**粒度双向对账 + 行为面 + 豁免自证）。
        ' "people": [{"name":"...","aliases":[],"avatar":"...","resources":{},"location":"...","action":"...","intent":"...","body":"...","personalityAnchor":"现实性格长句","speakingStyle":"说话方式","behaviorBoundaries":"行为边界","innerVoice":"内心口吻"}],',
        // v2.51.0：只对**本轮首次出场**且尚无锁定骰面的角色给以下两节；已有锁定的人格严禁重发。
        ' "persona_update": [{"name":"...","slot":"A-L","d1":1-12,"d2":1-12,"d3":1-12,"d4":1-12,"d5":1-12,"note":"骰面解释，≤60字"}]（无新角色则留空数组；**已有锁定骰面的人格严禁重发**，重发一律被引擎拒收）,',
        // v2.59.0：补 attachment / relationship_aftereffect 两轴。二者此前**只在引擎侧存在**——
        //   registry 的 REL_NUM_FIELDS/REL_STR_FIELDS 收它们、rules.relation「[字段分离]」明文
        //   「亲密度≠信任度≠敌对度≠警戒度≠依恋」、「[修复]」明文「是否留下长期后遗症……」，
        //   入账点 applyResult 也确实接收——但输出契约从没要求模型给它们。
        //   后果：模型按契约必然不给 ⇒ 两轴**由构造即死**（恒 undefined），而引擎侧一切正常，
        //   静态锁全绿。这是「声明面承认、契约面缺席」的同型病（对照 v2.37.0 实体清单只进不出）。
        ' "relation_update": [{"name":"持有者","target":"对象","intimacy":0-100,"trust":0-100,"hostility":0-100,"vigilance":0-100,"attachment":0-100,"boundary_status":"...","relationship_aftereffect":"..."}]（只写本轮确实发生变化的关系；数值为**变化后**的新值，本引擎按单次±20硬边界截断，请勿为保证生效而反复加码。attachment 是独立于亲密度的「依恋」，boundary_status/relationship_aftereffect 描述关系边界状态与后遗症，均非必填）,',
        ' "currents": [{"title":"...","summary":"...","visibility":"hidden|trace|known|direct","publicity":"private|trace|public","public_trace":"...","publicPlace":"公开迹象实际出现的已登记地点；未明确则留空，不填幕后地点","stage":"...","causes":[],"participants":[]}],',
        ' "knowledge_updates": [{"person":"...","about":"...","status":"fact|suspected","route":"witnessed|told|investigated|message|public_channel|inferred"}],',
        ' "echoes": [{"refCurrent":"事件标题","result":"...","exposure":"subtle|obvious"}],',
        ' "chronicle": [{"kind":"event|fact|pulse","title":"...","summary":"...","refs":[]}]（refs：可选的楼层引用数组，元素形如 m77；不给则引擎按本次结算楼层自动锚定）',
        ' "foreshadows": [{"id":"...","content":"...","status":"waiting|developing|triggered|recycled|dropped","links":[]}]（links：可选的楼层引用数组，元素形如 m99；不给则引擎按当前楼层兜底捕获）',
        ' "factions": [{"name":"...","scope":"...","status":"鼎盛|稳固|倾轧|困顿|衰落|瓦解","relation":"血盟|盟友|友好|中立|冷淡|敌对|世仇","currentGoal":"...","core_person":"...","powerPillars":["..."]}],',
        ' "reputation": {"authority":"天怒人怨|声名狼藉|默默无闻|受人尊敬|万众敬仰","common":"...","shadow":"...","circuit":"...","lastChange":"..."},',
        ' "economy": {"climate":"繁荣|平稳|衰退|动荡","signals":[{"summary":"...","scope":"..."}]},',
        ' "winds": [{"topic":"...","type":"announcement|report|rumor|sentiment","level":1-4,"content":"...","scope":"...","source":"..."}],',
        ' "influenceChain": [{"trigger":"...","impact":"...","fallout":"..."}],',
        ' "enemies": [{"name":"...","reason":"...","type":"blood|grudge","status":"追踪中|策划中|执行中|已终结"}],',
        ' "blackbox": {"secretActions":[{"action":"...","witnesses":"..."}],"secretAssets":[{"name":"...","exposure":0-100,"status":"有效|过期|暴露|失效"}]},',
        ' "worldTrends": [{"name":"...","scope":"...","status":"持续中|已结束","description":"...","source":"..."}],',
        ' "regionalIncident": {"active":true,"title":"...","type":"bandit|plague|market|faction_clash|official|sect|infrastructure|ominous|daily","scope":"...","impact":"...","packId":"..."}或null,',
         ' "distantEvent": {"type":"event|wind","title":"...","desc":"...","topic":"...","content":"...","level":1-5}或null,',
         ' "nearEvent": {"title":"...","desc":"...","urgent":true|false}或null,',
         ' "entities": {"organization":[{"name":"...","aliases":[],"desc":"..."}],"object":[],"ability":[],"location":[]}或省略,',
        ' "events_create": [{"title":"事件名≤30字","type":"conflict|progress","level":1-4,"desc":"≤50字","stage":"该类型合法阶段(可空,缺省为首阶段)"}],',
        ' "events_update": [{"title":"要更新的已有事件名（改名不换链）","name":"改名后的新名（可选）","stage":"该类型合法阶段","desc":"≤50字","stall":true|false,"stallReason":"停滞原因"}],',
        ' "next_turn_injection": {"required":[],"conditional":[],"suppress":[]}',
        '}',
        // v2.403.0 冷启动起线：规则5 本来就把「正文」列为合法 cause 源，但旧尾句「宁缺毋滥：无变化就给空数组」
        //   在空世界开局时被模型读成「没有既有状态 ⇒ 没有变化 ⇒ 全给空数组」—— 世界永远起不了线（自锁）。
        //   改写：空数组只许用于「确无变化」，不许用于「不敢起线」；并把起线义务写成硬条款。
        // v2.404.0 选择回流条款：choices_recent 里 st=chosen 的选择是**必须结算的显式输入**。
        //   病灶：玩家在分支面板确认的选择，推演模型看不见 ⇒ 选择永远推不出后果（分支/后果/暗线三空）。
        '选择结算义务：世界快照的 choices_recent 列出了玩家最近的分支选择。st=chosen 的条目是你必须结算的输入：本回合必须用 events_update 推进该选择引发的事件链（或 events_create 新建由该选择直接触发的事件），并用 currents 为该选择起线至少1条暗流（causes 引用该选择的 id）。st=open 的条目是悬挂的选择点，不要替玩家做决定，但可以在 currents 里为各选项预埋可见的伏笔（visibility 用 trace）。已兑现（applied=true）的选择照常推进其后续。绝不代写玩家言行。绝不剧透suppress列内容。'
        + '\n宁缺毋滥：空数组只许用于「结算后确无变化」。若当前暗流为空而近期正文存在玩家行动或人物互动，你必须在 currents 里从正文事实起线至少1条暗流（causes 引用正文楼层），这是义务而非可选——正文本身就是因果源，与规则5一致。绝不代写玩家言行。绝不剧透suppress列内容。'
        + (snap.peer_meetings ? '\n镜头外的 peer_meetings 是已结算的配角交集，不是玩家见闻。结合参与者目标、资源和处境判断后续：普通照面可以没有后果；若一人的行动改变了另一人的处境，可自行起线、续线或收线，不必等待玩家。起线用原交集 id 作 causes，列实际 participants；已有同一条线沿用原题。未经传播保持 hidden/private，不编造公开痕迹。' : ''),
        (function () { const b = currentsRulesBlock(s); return b ? '\n' + b : ''; })()
      ].filter(Boolean).join('\n');
      const user = [
        '【世界快照】' + JSON.stringify(snap),
        // v2.655.0（V41 §2 第二批 · C8 two-frame-min）：设定帧要有名字，而且**空帧不出标题** ——
        //   一个没有内容的标题等于告诉模型「这里应该有点什么」，比不给更坏。
        //   名字从 `wbConstraints.frameOf('setting')` 出，不在这里写第二份字面量。
        (worldbookSection && WA.wbConstraints && typeof WA.wbConstraints.frameOf === 'function'
          ? '【' + (WA.wbConstraints.frameOf('setting') || '设定帧') + '】'
          : ''),
        (worldbookSection || ''),
        (WA.regional ? (() => { const roll = WA.regional.roll(); return roll ? '\n' + roll.prompt : ''; })() : ''),
        (WA.horizon ? (() => { const block = WA.horizon.buildPromptBlock(); return block ? '\n' + block : ''; })() : ''),
        // v2.37.0: 既有实体清单此前**从未进过推演提示词**——entities.buildEntitiesBlock 自述用途
        //   是「推演必须复用以下实体，不得重复创建同义实体」，但全库唯一调用方是 tool-analyzer（诊断）
        //   与测试；backstage 只在结算侧 applyEntities 写入，提示词侧从不读 ⇒ 实体库只进不出，
        //   防重复机制形同虚设（实测：库里有「淮北盐帮」，提示词里查无此名）。
        // v2.127.0（X1）：人物意图链。此前本文件对 `plan` **零引用** —— 而 R105 ① 的病正是
        //   「长期意图退化成一句注释」：推演引擎要结算「这一步走没走成」，却拿不到「他在第几步、
        //   缺什么前置、卡在哪」。不给链状态，它会替人物另编一条合理后续（那正是那条病的形状）。
        //   与注入侧的 `plan.buildBlock()` 分工明确：那个给**正文模型**（只说当前这一步），
        //   这个给**推演引擎**（要给链状态）。关闭 / 无计划时返回空串，零 token。
        (WA.plan && WA.plan.chainBlock ? WA.plan.chainBlock() : ''),
        // v2.286.0（V7 EXV7-2）：受阻人物的意图读数进入推演上下文；
        // 看板自身仍只读，buildBlock 只会输出 plan.chain 已明确的卡点。
        (WA.intentBoard && WA.intentBoard.buildBlock ? WA.intentBoard.buildBlock() : ''),
        (WA.entities && WA.entities.buildEntitiesBlock ? WA.entities.buildEntitiesBlock() : ''),
        // v2.407.0（三缝②）：跨聊天摘要适配层的互通注入。它只输出带来源的摘要，
        //   并明确「摘要不是本段原文」；适配层关闭/无挂载时返回空串。
        (WA.summarizerAdapter && WA.summarizerAdapter.buildBlock ? WA.summarizerAdapter.buildBlock('current') : ''),
        // v2.407.0（三缝③）：导演调度只提供本地确定性排序建议，不替任何引擎写状态。
        //   建议块明写「不是已经发生的事实」，避免排期被模型当成世界事实。
        (WA.director && WA.director.buildBlock ? WA.director.buildBlock() : ''),
         // v2.407.0（主线A/B/C/E/F/G）：两个只读判据引擎的纪律注入。
         //   默认关闭 ⇒ 空串零 token；开启后也只出「纪律 + 已确证读数」，不出题材措辞、
         //   不把裁决术语漏进叙事。两者都不写 store、不调模型、不替玩家决定。
         (WA.branchContinuity && WA.branchContinuity.buildBlock ? WA.branchContinuity.buildBlock() : ''),
         (WA.factContinuity && WA.factContinuity.buildBlock ? WA.factContinuity.buildBlock() : ''),
        // v2.407.0（三缝①）：增量阅读书签的补读块。缺口现场：上一行 recentText(8) 只喂最近
        //   8 楼，长局中「书签→最新锚」之间的楼从未进过任何一次上下文，而 summarizer 的纪要
        //   是结论不是逐楼覆盖。补读块只**点名楼层号**，内容由调用方现取，不编造原文。
        (WA.readingBookmark && WA.readingBookmark.catchUpBlock ? WA.readingBookmark.catchUpBlock(anchor) : ''),
        '【近期正文（最新锚点=m' + anchor.idx + '）】',
        recentText(8)
      ].join('\n');
      return [
        { role: 'system', content: sys },
        { role: 'user', content: user }
      ];
    },

    async _runInference(anchor, signal, session = simSession()) {
      if (signal?.aborted || !sameSession(session)) return null;
      const cfg = WA.apiRouter.getChannel('inference');
      if (!cfg.baseUrl || !cfg.model) { __simMark('skipped', 'channel-unset'); WA.log('info', '推演通道未配置，跳过世界推演'); return null; }
      // v0.8: 世界书注入段（扫描文本=近期正文）
      // v2.655.0（V41 §2 第一批）：不再用 `hasSelection()` 当守卫。
      //   守卫的副作用是「没选条目时根本不进 buildPromptSection」，于是调用方拿不到
      //   「本轮为什么没有世界书」这件事——四种空（没选 / 全禁用 / 无激活 / 读失败）
      //   在调用方看来一模一样。buildPromptSection 第一行就是 no-selection 快速返回，
      //   不 import 宿主模块、不产生副作用，所以去掉守卫没有代价。
      let wbSection = '';
      if (WA.worldbook) {
        try { wbSection = await WA.worldbook.buildPromptSection(recentText(8)); } catch (e) { WA.log('warn', '世界书段构建失败', e); }
        // 读状态：只报「非 ready」的那几种，ready 由 wbSection 自身表达。
        if (WA.worldbook.readState) {
          const wbRead = WA.worldbook.readState();
          if (wbRead && wbRead.status !== 'ready' && wbRead.status !== 'idle') {
            WA.log('info', '世界书本轮未注入（' + wbRead.status + '）：' + wbRead.reason);
          }
        }
      }
      // 世界书读取可能跨越切档；不能拿旧世界书和新聊天正文一起构造请求。
      if (signal?.aborted || !sameSession(session)) return null;
      const messages = this.buildPrompt(anchor, wbSection);
      return await WA.apiRouter.call('inference', messages, { json: true, signal, maxTokens: 5000, temperature: 0.6, feature: 'backstage' });
    },

    // ════════════════════════════════════════════════════
    // 结算器（全量入账）
    // ════════════════════════════════════════════════════
      // V8 scheduled archive writer. Caller owns transaction; no digest/model/network side effects.
      // v2.524.0（OPV27-3 真裁剪·按存档曲线排名裁）：原先恒写 `summary: ''` 与 `refs: []`。
      //   两条都是**恒空占位**，读侧全部容缺——`chronicle-view` 走 `c.summary || c.desc || ''`
      //   与 `Array.isArray(c.refs) ? c.refs.slice(0,4) : []`（81/82 行），`ui/panel` 走
      //   `(c.summary || '').slice(0,80)`（700 行）。空串与空数组存不存，读出来一模一样。
      //   实测依据（/tmp/pcurve4.cjs，产品同一写口 200 次）：基线 42503B / 单条 213B，
      //   这两枚空字段占 23B/条 ⇒ 200 条常年满仓白放 ≈4.6KB（约 10.8%）。
      //   老档可读：旧条目的空字段原样留着，读侧本来就不依赖它们存在。
      archiveScheduled(draft, title, eventId, opId) {
        draft.chronicle.push({ id: WA.rand.id('ch', 4, 'id'), kind: 'scheduled-event', title: title,
          at: clockNow('backstage'), eventId: eventId, eventOpId: opId });
        WA.evict.array(draft.chronicle, 'backstage.chronicle');
      },
    /** V9: explicitly enroll a current; scheduling is not inferred from calendar ETA. */
    setCurrentAdvance(id, enabled) {
      if (typeof enabled !== 'boolean') return {ok:false,reason:'bad-enabled'};
      let result={ok:false,reason:'current-missing'};
      const tx=WA.store.transact(d=>{
        const c=(d.currents||[]).find(c=>c.id===id);
        if(!c)return false;
        if(['起线','延展','成形','收束','淡出'].indexOf(c.stage)<0){result={ok:false,reason:'unsupported-stage'};return false;}
        c.autoAdvance=enabled;c.advanceAtRound=WA.evolution.roundOf(d);delete c.advanceLast;
        result={ok:true,id:c.id,enabled:enabled};return true;
      },'backstage:current-enroll');
      return tx&&tx.ok?result:(!result.ok?result:{ok:false,reason:'transaction-failed'});
    },
    /** Narrow owner write. No summary rewriting, no ETA→deadline conversion, no second container. */
    advanceManagedCurrents(opts) {
      const o=opts||{},round=o.round,steps=['起线','延展','成形','收束','淡出'];
      if(!Number.isSafeInteger(round)||round<0)return {ok:false,reason:'bad-round'};
      const interval=Math.max(1,Math.min(30,Math.floor(Number(o.turnsPerStage)||3)));
      let moved=0,skipped=0;
      const eligible=(WA.store.get().currents||[]).some(c=>c&&c.autoAdvance===true&&stageIndexOf(c.stage)>=0&&steps.indexOf(c.stage)<steps.length-1&&Number.isSafeInteger(c.advanceAtRound)&&c.advanceAtRound>=0&&round>c.advanceAtRound&&round-c.advanceAtRound>=interval);
      if(!eligible)return {ok:true,moved:0,skipped:(WA.store.get().currents||[]).filter(c=>c&&c.autoAdvance===true).length};
      const tx=WA.store.transact(d=>{
        (d.currents||[]).forEach(c=>{
          if(!c||c.autoAdvance!==true)return;
          const ix=stageIndexOf(c.stage);
          if(ix<0||ix===steps.length-1){skipped++;return;}
          if(!Number.isSafeInteger(c.advanceAtRound)||c.advanceAtRound<0){c.advanceAtRound=round;skipped++;return;}
          // Re-answer/duplicate calls and clock rollback cannot advance stages.
          if(round<=c.advanceAtRound||round-c.advanceAtRound<interval){skipped++;return;}
          const from=steps[ix];c.stage=steps[ix+1];c.advanceAtRound=round;
          c.advanceLast={from:from,to:c.stage,round:round};c.updatedAt=clockNow('backstage');moved++;
        });
        return moved>0;
      },'backstage:current-advance');
      return tx&&tx.ok?{ok:true,moved:moved,skipped:skipped}:{ok:false,reason:'transaction-failed',moved:0};
    },
    applyResult(draft, r, anchor) {
      __personaWrites.length = 0; __relationWrites.length = 0;   // v2.51.0：每次结算从零开始收
      __applyStat.chanPersona = 0; __applyStat.chanRelation = 0;
      const now = clockNow('backstage');
      const LIMITS = { people: 12, currents_new: 6, knowledge: 20, chronicle: 8, foreshadows: 5 };

      // 时钟
      if (r.clock && typeof r.clock === 'string' && r.clock.trim()) {
        draft.clock.label = r.clock.trim();
        draft.clock.source = 'engine';
      }

      // 世界脉搏
      if (r.world_pulse && typeof r.world_pulse === 'object') {
        draft.worldPulse = {
          pressure: Math.max(0, Math.min(3, r.world_pulse.pressure | 0)),
          trend: ['rising', 'falling', 'steady'].includes(r.world_pulse.trend) ? r.world_pulse.trend : 'steady',
          note: String(r.world_pulse.note || '').slice(0, 200),
          at: now
        };
      }

      // 世界事实（变更入纪事）
      (r.worldFacts || []).forEach(f => {
        if (!f || !f.key) return;
        const old = draft.worldFacts.find(x => x.key === f.key);
        if (old) {
          if (old.value !== f.value) {
            draft.chronicle.push({ id: WA.rand.id('chg', 3, 'id'), kind: 'fact', title: f.key, summary: old.value + ' → ' + f.value, at: now });
            old.value = f.value; old.at = now;
          }
        } else {
          draft.worldFacts.push({ id: WA.rand.id('wf', 4, 'id'), key: f.key, value: f.value, scope: f.scope || 'world', source: 'engine', at: now, branchId: anchorBranchId(anchor) });
        }
      });

      // 人物结算（上限）
      (r.people || []).slice(0, LIMITS.people).forEach(p => {
        if (!p || !p.name) return;
        const id = 'p_' + String(p.name);
        // v2.86.0 A3：空基座也走唯一写者（本处原本只是一行兜底，
        //   但它是「条目从哪来」这条链上的第二个入口，一并收敛）。
        const old = draft.people[id] || (WA.registry && WA.registry.ensurePerson
          ? (WA.registry.ensurePerson(draft, id, p.name, 'backstage').row || { id, name: p.name, knowledge: {} })
          : (draft.people[id] = { id, name: p.name, knowledge: {}, createdVia: 'backstage:fallback', createdAt: now }));
        // v1.1.0: 人设载体贯通——补齐 schema 声明但此前未入账的字段（AI 未给则保留旧值）
        const mergedAliases = unionAliases(old.aliases, p.aliases);
        draft.people[id] = Object.assign(old, {
          location: p.location || old.location,
          action: p.action || old.action,
          intent: p.intent || old.intent,
          body: p.body || old.body,
          avatar: p.avatar || old.avatar,
          resources: p.resources || old.resources,
          personalityAnchor: p.personalityAnchor || old.personalityAnchor,
          speakingStyle: p.speakingStyle || old.speakingStyle,
          behaviorBoundaries: p.behaviorBoundaries || old.behaviorBoundaries,
          innerVoice: p.innerVoice || old.innerVoice,
          // v2.61.0: `lastSeenAt` 此前**零写入方**（schema 声明了、bridge 投影读了，
          //   却从没人写 ⇒ 外部永远读到 0）。此处是「人物被结算看见」的时刻，正是它的语义。
          lastSeenAt: now, updatedAt: now
        });
        if (mergedAliases.length) draft.people[id].aliases = mergedAliases;
      });
      // v2.51.0：人格/关系通道收集（骰面完整性与合法性在 registry 侧再度校验）
      (r.persona_update || []).slice(0, 6).forEach(function (pu) {
        if (!pu || !pu.name) return;
        __personaWrites.push({ name: String(pu.name), slot: pu.slot, note: pu.note,
          dice: { d1: pu.d1, d2: pu.d2, d3: pu.d3, d4: pu.d4, d5: pu.d5 } });
      });
      (r.relation_update || []).slice(0, 12).forEach(function (ru) {
        if (!ru || !ru.name || !ru.target) return;
        __relationWrites.push({ name: String(ru.name), row: { target: String(ru.target),
          intimacy: ru.intimacy, trust: ru.trust, hostility: ru.hostility, vigilance: ru.vigilance,
          attachment: ru.attachment, boundary_status: ru.boundary_status, relationship_aftereffect: ru.relationship_aftereffect } });
      });

      // v2.51.0：通道接收计量（已过形状校验的那部分，非原始载荷长度）
      __applyStat.chanPersona += __personaWrites.length;
      __applyStat.chanRelation += __relationWrites.length;
      // 认知边界入账（knowledge_updates，inferred只能suspected）
      (r.knowledge_updates || []).slice(0, LIMITS.knowledge).forEach(k => {
        if (!k || !k.person || !k.about) return;
        const id = 'p_' + String(k.person);
        // v2.86.0 A3：创建走唯一写者。
        const person = draft.people[id] || ((WA.registry && WA.registry.ensurePerson)
          ? (WA.registry.ensurePerson(draft, id, k.person, 'backstage').row || draft.people[id])
          : (draft.people[id] = { id, name: k.person, knowledge: {}, createdVia: 'backstage:fallback', createdAt: now }));
        // v2.61.0: 认知边界写入也是「人物被结算看见」——淘汰唯一按 updatedAt 排序，
        //   不写它则本条目的排序键恒 0 ⇒ 刚记下知情的人物反而优先被挤出。
        person.lastSeenAt = now; person.updatedAt = now;
        person.knowledge = person.knowledge || {};
        const status = (k.route === 'inferred') ? 'suspected' : (k.status === 'fact' ? 'fact' : 'suspected');
        person.knowledge[String(k.about).slice(0, 80)] = { status, route: k.route || 'told', at: now };
        const keys = Object.keys(person.knowledge);
        if (keys.length > 30) { // 每人知识容量
          keys.sort((a, b) => (person.knowledge[a].at || 0) - (person.knowledge[b].at || 0));
          // v2.13.0: 认知边界对象型挤出走单一出口（此前静默删除「这个人知道的事」最早条目）
          if (WA.evict) WA.evict.object(person.knowledge, 'people.knowledge', keys);
          else keys.slice(0, keys.length - 30).forEach(x => delete person.knowledge[x]);
        }
      });

      // 暗流（事件身份稳定：按标题匹配更新，不重建）
      let created = 0;
      (r.currents || []).forEach(c => {
        if (!c || !c.title) return;
        const old = draft.currents.find(x => x.title === c.title);
        if (old) {
          old.summary = c.summary || old.summary;
          if (c.stage && c.stage !== old.stage && old.autoAdvance === true) {
            old.advanceAtRound = WA.evolution.roundOf(draft); delete old.advanceLast;
          }
          old.stage = c.stage || old.stage;
          old.visibility = c.visibility || old.visibility;
          old.publicity = c.publicity || old.publicity || 'private';
          const priorTrace = old.public_trace;
          old.public_trace = c.public_trace || priorTrace;
          if (typeof c.publicPlace === 'string') old.publicPlace = c.publicPlace.trim().slice(0, 40);
          else if (c.public_trace && c.public_trace !== priorTrace) old.publicPlace = '';
          old.updatedAt = now;
        } else if (created < LIMITS.currents_new) {
          created++;
          draft.currents.push({
            id: WA.rand.id('cu', 4, 'id'),
            title: c.title, summary: c.summary || '',
            visibility: c.visibility || 'hidden',
            publicity: c.publicity || 'private',
            public_trace: c.public_trace || '',
            publicPlace: typeof c.publicPlace === 'string' ? c.publicPlace.trim().slice(0, 40) : '',
            causes: c.causes || [], participants: c.participants || [],
            stage: c.stage || '发展', createdAt: now, updatedAt: now,
            branchId: anchorBranchId(anchor)
          });
        }
      });

      // 回声/纪事
      (r.echoes || []).forEach(e => {
        if (!e || !e.result) return;
        const ecTitle = String(e.refCurrent || '');
        // v0.9.0: 软引用生产方——记录入账时目标暗流是否在场（danglingAtWrite），
        // 区分「AI幻觉/数据损坏（入账即悬空，可检出）」与「暗流正常生命周期消失（入账后裁剪/终局，不告警）」。
        const ecDangling = ecTitle ? !(Array.isArray(draft.currents) ? draft.currents : []).some(c => c && c.title === ecTitle) : false;
        draft.echoes.push({ id: WA.rand.id('ec', 4, 'id'), refCurrent: ecTitle, result: e.result, exposure: e.exposure || 'subtle', danglingAtWrite: ecDangling, at: now });
      });
      (r.chronicle || []).slice(0, LIMITS.chronicle).forEach(c => {
        if (!c || !c.title) return;
        // v0.9.0: 纪事来源引用生产方——AI schema 无 refs 字段时锚定结算楼层溯源（可审计）
        const cRefs = (Array.isArray(c.refs) && c.refs.length)
          ? c.refs
          : ((WA.timeline && WA.timeline.captureRange) ? WA.timeline.captureRange(Math.max(0, (anchor && anchor.idx) || 0), (anchor && anchor.idx) || 0) : []);
        draft.chronicle.push({ id: WA.rand.id('ch', 4, 'id'), kind: c.kind || 'event', title: c.title, summary: c.summary || '', at: now, refs: cRefs });
      });

      // 伏笔生命周期
      (r.foreshadows || []).slice(0, LIMITS.foreshadows).forEach(f => {
        if (!f || !f.id) return;
        const old = (draft.memory.foreshadows || []).find(x => WA.store.sameId(x.id, f.id)); // v2.30.0 P1-1 收口
        // v0.8.0: 伏笔 links 生产方补齐——推演结果未给 links 时捕获当前楼层溯源
        const links = (Array.isArray(f.links) && f.links.length)
          ? f.links
          : ((WA.timeline && WA.timeline.captureRange) ? WA.timeline.captureRange(Math.max(0, (anchor && anchor.idx) || 0), (anchor && anchor.idx) || 0) : []);
        if (old) {
          old.status = f.status || old.status; old.content = f.content || old.content;
          if (links.length) old.links = WA.timeline && WA.timeline.unionRefs ? WA.timeline.unionRefs([old.links || [], links]) : (old.links || []).concat(links);
        }
        else (draft.memory.foreshadows = draft.memory.foreshadows || []).push({ id: f.id, content: f.content || '', status: f.status || 'waiting', links, at: now });
      });

      // v2.2.0: 推演事件链入账 —— 此前 events_create / events_update 被完全丢弃：
      //   提示词要求 AI 输出它们、limits 为它们写了截断与「改名不换链/type禁改」稳定契约，
      //   但 applyResult 没有消费端 → AI 宣告的「将要发生的事件」全部消失，
      //   「世界在自己运转」这一核心能力断链且不可观测。
      //   复用 limits 契约（locateStable 定位 / applyStableUpdate 稳定写），避免第二套实现漂移。
      if (Array.isArray(r.events_create) && r.events_create.length) {
        draft.evolution.events = draft.evolution.events || [];
        const evArr = draft.evolution.events;
        const TERM_OF = (WA.editorEvents && WA.editorEvents.TERMINAL) || {};
        const evMax = (WA.editorEvents && WA.editorEvents.MAX_EVENTS) || 16;
        r.events_create.slice(0, 6).forEach(function (e) {
          if (!e) return;
          const name = String(e.title || e.name || '').trim().slice(0, 30);
          if (!name) return;
          if (evArr.some(function (x) { return x && x.name === name; })) return; // 同名归并（推演侧契约）
          while (evArr.length >= evMax) {
            // 挤出优先级与 evolution.addEvent 一致：终局 > 最早
            let ix = evArr.findIndex(function (x) { return x && (TERM_OF[x.type] || []).includes(x.stage); });
            if (ix < 0) ix = 0;
            evArr.splice(ix, 1);
          }
          const stages = (WA.editorEvents && WA.editorEvents.stagesOf) ? WA.editorEvents.stagesOf(e.type) : null;
          const type = (e.type === 'progress') ? 'progress' : 'conflict';
          const fallback = type === 'progress' ? ['筹备', '执行', '关键', '已完成', '已失败'] : ['萌芽', '发酵', '逼近', '已爆发', '已消散'];
          const useStages = stages || fallback;
          const stage = (e.stage && useStages.indexOf(e.stage) >= 0) ? e.stage : useStages[0];
          evArr.push({
            id: WA.rand.id('ev', 4, 'id'),
            // title 与 name 双写：limits.locateStable 按 title 匹配（「改名不换链」契约），
            // 而编辑器/推演读的是 name —— 只写其一会让 events_update 永远匹配不上（静默失效）。
            title: name, type: type, name: name, level: Math.max(1, Math.min(4, Number(e.level) || 1)),
            stage: stage, stageRound: 1, desc: String(e.desc || '').slice(0, 50),
            stall: false, consecutiveFails: 0, createdRound: (draft.evolution && draft.evolution.round) || 0,
            source: 'backstage', at: now
          });
          __applyStat.eventsCreated++;
        });
        __applyStat.lastAt = now;
      }
      if (Array.isArray(r.events_update) && r.events_update.length) {
        draft.evolution.events = draft.evolution.events || [];
        const evArr = draft.evolution.events;
        r.events_update.slice(0, 10).forEach(function (u) {
          if (!u) return;
          const upd = Object.assign({}, u, { title: u.title || u.name });
          let hit = -1;
          if (WA.limits && WA.limits.locateStable) hit = WA.limits.locateStable(evArr, upd).idx;
          if (hit < 0) {
            // 兜底按引用名匹配：u.title 是「指向哪个已有事件」的引用（约定），u.name 才是新名字——
            // state 里可能只有 name（limits.locateStable 只认 title），只写其一即断链。
            const want = String(u.title || u.name || '').trim();
            if (want) hit = evArr.findIndex(function (x) { return x && (x.name === want || x.title === want); });
          }
          if (hit < 0 || !evArr[hit]) { __applyStat.eventsLoose++; return; }   // 无对应事件：计数不臆造
          if (WA.limits && WA.limits.applyStableUpdate) {
            WA.limits.applyStableUpdate(evArr[hit], upd);
          } else {
            Object.keys(u).forEach(function (k) { if (k !== 'id' && k !== 'type' && u[k] !== undefined) evArr[hit][k] = u[k]; });
          }
          __applyStat.eventsUpdated++;
        });
        __applyStat.lastAt = now;
      }

      // 演化系统入账（势力/声誉/经济/风声/影响链）
      if (WA.evolution) {
        if (r.factions) WA.evolution.applyFactions(draft, r.factions);
        if (r.reputation) WA.evolution.applyReputation(draft, r.reputation);
        if (r.economy) WA.evolution.applyEconomy(draft, r.economy);
        if (r.influenceChain) WA.evolution.applyInfluenceChain(draft, r.influenceChain);
        (r.winds || []).slice(0, 4).forEach(w => {
          if (!w || !w.topic) return;
          draft.evolution.winds = draft.evolution.winds || [];
          const old = draft.evolution.winds.find(x => x.topic === w.topic);
          if (old) { old.content = w.content || old.content; old.level = Math.max(old.level || 1, w.level || 1); old.scope = w.scope || old.scope; old.quietRounds = 0; }
          else draft.evolution.winds.push({ id: WA.rand.id('w', 3, 'id'), topic: w.topic, type: w.type || 'rumor', level: w.level || 1, content: w.content || '', scope: w.scope || '', source: w.source || '', quietRounds: 0 });
        });
      }
      // 仇敌/黑盒/天下大势入账
      if (WA.enemies) {
        if (r.enemies) WA.enemies.apply(draft, r.enemies);
        if (r.blackbox) WA.enemies.applyBlackbox(draft, r.blackbox);
        if (r.worldTrends) WA.enemies.applyWorldTrends(draft, r.worldTrends);
      }
      // 区域突发事件入账
      if (WA.regional && r.regionalIncident) WA.regional.applyIncident(draft, r.regionalIncident);
      // 实体记忆入账（v0.8 entities引擎）
      if (WA.entities && r.entities) WA.entities.applyEntities(draft, r.entities);
      // 远方/近端事件结果入账（v0.5 horizon引擎）
      if (WA.horizon) {
        if (r.distantEvent) WA.horizon.acceptResult('distant', r.distantEvent);
        if (r.nearEvent)    WA.horizon.acceptResult('near',    r.nearEvent);
      }
      // world_digest叙事生成（v0.5，结算后触发）
      if (WA.digest) WA.digest.generate();

      // next_turn_injection 持久化（before链读取）
      if (r.next_turn_injection && typeof r.next_turn_injection === 'object') {
        // horizon may already have written a near event in this very transaction.
        const near = draft.nextTurnInjection?.nearEvent;
        draft.nextTurnInjection = {
          ...(near ? {nearEvent:near} : {}),
          required: (r.next_turn_injection.required || []).slice(0, 10),
          conditional: (r.next_turn_injection.conditional || []).slice(0, 10),
          suppress: (r.next_turn_injection.suppress || []).slice(0, 10),
          at: now, anchor: anchor && anchor.idx
        };
      }

      // 容量控制
      // v2.13.0: 四处截断改走挤出侧单一出口——此前是静默破坏性丢弃，
      //   用户「我的编年史/事实怎么少了」在面板与诊断上完全没有出口。cap 来自 evict.SITES 单一真源。
      if (WA.evict) {
        WA.evict.array(draft.echoes, 'backstage.echoes');
        WA.evict.array(draft.chronicle, 'backstage.chronicle');
        WA.evict.array(draft.worldFacts, 'backstage.worldFacts');
      } else {
        draft.echoes = draft.echoes.slice(-40);
        draft.chronicle = draft.chronicle.slice(-200);
        draft.worldFacts = draft.worldFacts.slice(-100);
      }
      // v1.2.0: 终态暗流回收——stage 已结束/closed 的暗流正文触面已由 echoes 承载，
      // 本体永驻会挤出长期活跃暗流（探针实证活跃暗流被 34 条终态暗流挤出）。回收先于截断。
      const curArr = draft.currents = draft.currents || [];
      for (let i = curArr.length - 1; i >= 0; i--) {
        if (curArr[i] && CURRENT_TERMINAL_STAGES.indexOf(curArr[i].stage) >= 0) curArr.splice(i, 1);
      }
      draft.currents = WA.evict ? (WA.evict.array(curArr, 'backstage.currents'), curArr) : curArr.slice(-40);
      // v1.2.0: 伏笔终态回收——已回收/已放弃（recycled/dropped）语义上已终止，
      // 其信息在回收时点已被剧情消化；本体永驻会挤出活跃伏笔（探针实证活跃伏笔被 29 条终态伏笔挤出）。
      // 单一实现 WA.memory.pruneForeshadows（与 memory.js 巩固路径同口径，防两处漂移）。
      const fsArr = (draft.memory && draft.memory.foreshadows) || [];
      if (WA.memory && WA.memory.pruneForeshadows) WA.memory.pruneForeshadows(fsArr);
      else {
        for (let i = fsArr.length - 1; i >= 0; i--) {
          if (fsArr[i] && FS_TERMINAL_STATUSES.indexOf(fsArr[i].status) >= 0) fsArr.splice(i, 1);
        }
        if (WA.evict) WA.evict.array(fsArr, 'memory.foreshadows');
        else if (fsArr.length > FS_CAP) fsArr.splice(0, fsArr.length - FS_CAP);
      }
      // v0.6.0: 演化容器容量治理——
      // ① 终局事件回收：终局即剧情已完结，正文触面已由 echoes 承载；快照此前只做呈现过滤，
      //    本体永驻会让长局 events 无限膨胀（探针实证 10 个终局全部留存）。回收前信息已入 chronicle。
      if (WA.evolution) {
        const evArr = draft.evolution.events = draft.evolution.events || [];
        for (let i = evArr.length - 1; i >= 0; i--) {
          const ev = evArr[i];
          if (!ev) continue;
          const term = (WA.editorEvents && WA.editorEvents.TERMINAL && WA.editorEvents.TERMINAL[ev.type]) || [];
          if (term.includes(ev.stage)) evArr.splice(i, 1);
        }
        // ② 有机容器环形 cap（与编辑器容量一致；挤出最早创建，不阻塞入账）
        // v2.13.0: 改走挤出侧单一出口（cap 与 editorEvents/editorFaction/MAX_WINDS 同源，见 evict.SITES）
        const evMax = (WA.editorEvents && WA.editorEvents.MAX_EVENTS) || 16;
        if (WA.evict) WA.evict.array(evArr, 'evolution.events'); else if (evArr.length > evMax) evArr.splice(0, evArr.length - evMax);
        const faArr = draft.evolution.factions = draft.evolution.factions || [];
        const faMax = (WA.editorFaction && WA.editorFaction.MAX_FACTIONS) || 16;
        if (WA.evict) WA.evict.array(faArr, 'evolution.factions'); else if (faArr.length > faMax) faArr.splice(0, faArr.length - faMax);
        // ③ 风声兜底 cap（衰减引擎是常态收敛，单源 MAX_WINDS 防漂移）
        const wArr = draft.evolution.winds = draft.evolution.winds || [];
        const wMax = WA.evolution.MAX_WINDS || 12;
        if (WA.evict) WA.evict.array(wArr, 'evolution.winds'); else if (wArr.length > wMax) wArr.splice(0, wArr.length - wMax);
        // ④ 天下大势：终态已结束的从本体回收（快照/注入均按「持续中」过滤，本体留存只占容量）
        const wtArr = draft.evolution.worldTrends = draft.evolution.worldTrends || [];
        for (let i = wtArr.length - 1; i >= 0; i--) {
          if (wtArr[i] && wtArr[i].status === '已结束') wtArr.splice(i, 1);
        }
        if (WA.evict) WA.evict.array(wtArr, 'evolution.worldTrends'); else if (wtArr.length > 12) wtArr.splice(0, wtArr.length - 12);
      }
      // v1.0.0: 人物容器容量治理（对象型）——此前 people 无人数上限，长局 NPC 无界膨胀；
      // 按 updatedAt 最旧优先挤出（保留近期活跃者），日志留痕。cap 与登记表同源 PEOPLE_CAP。
      if (draft.people && typeof draft.people === 'object') {
        const pKeys = Object.keys(draft.people);
        if (pKeys.length > PEOPLE_CAP) {
          pKeys.sort((a, b) => ((draft.people[a] && draft.people[a].updatedAt) || 0) - ((draft.people[b] && draft.people[b].updatedAt) || 0));
          // v2.13.0: 挤出侧单一出口——对象型容器同样须记账（「挤出长期未更新 NPC」此前只留日志）
          if (WA.evict) {
            const rEvP = WA.evict.object(draft.people, 'people', pKeys);
            if (rEvP.ok && rEvP.dropped) WA.log('info', '人物容量治理：挤出 ' + rEvP.dropped + ' 个长期未更新 NPC（上限 ' + PEOPLE_CAP + '）');
          } else {
            pKeys.slice(0, pKeys.length - PEOPLE_CAP).forEach(k => {
              const pname = draft.people[k] && draft.people[k].name;
              delete draft.people[k];
              WA.log('info', '人物容量治理：挤出长期未更新 NPC ' + (pname || k));
            });
          }
        }
      }
      // v2.51.0：返回本轮通道接收计数（-1 = 两节均未提供，与「给了空数组」区分）
      return {
        persona: ('persona_update' in (r || {})) ? __applyStat.chanPersona : -1,
        relation: ('relation_update' in (r || {})) ? __applyStat.chanRelation : -1
      };
    },

    /** before链：只读 next_turn_injection，生成连续性约束注入 */
    consumeInjection() {
      const s = WA.store.get();
      const nti = s.nextTurnInjection;
      if (!nti) return null;
      const parts = [];
      if (nti.required && nti.required.length) parts.push('本轮必须体现：' + nti.required.join('、'));
      if (nti.conditional && nti.conditional.length) parts.push('条件触发（玩家主动探查才暴露）：' + nti.conditional.join('、'));
      if (nti.suppress && nti.suppress.length) parts.push('本轮禁止暴露：' + nti.suppress.join('、'));
      if (!parts.length) return null;
      return '<world_axis_continuity>\n【世界连续性约束】\n' + parts.join('\n') + '\n</world_axis_continuity>';
    },

    /** v2.2.0: 推演入账计量只读视图（诊断/面板消费）——入账链是否真的在跑，此前不可观测 */
    applyStat() {
      return { eventsCreated: __applyStat.eventsCreated, eventsUpdated: __applyStat.eventsUpdated, eventsLoose: __applyStat.eventsLoose, lastAt: __applyStat.lastAt,
        chanPersona: __applyStat.chanPersona, chanRelation: __applyStat.chanRelation };   // v2.51.0
    },

    /** 无参仅供手动清空；投递回执只能确认同一聊天、同一快照中实际送达的字段。 */
    clearInjection(receipt) {
      if (arguments.length === 0) {
        WA.store.transact(draft => { draft.nextTurnInjection = null; });
        return;
      }
      if (!receipt || receipt.chat !== WA.store.chatId()) return;
      const { snapshot, sentNear, sentRules } = receipt;
      if (!snapshot || (sentNear !== true && sentRules !== true)) return;
      WA.store.transact(draft => {
        const nti = draft.nextTurnInjection;
        if (!nti || JSON.stringify(nti) !== snapshot) return false;
        if (sentNear === true) delete nti.nearEvent;
        if (sentRules === true) { delete nti.required; delete nti.conditional; delete nti.suppress; }
        if (!nti.nearEvent && !nti.required?.length && !nti.conditional?.length && !nti.suppress?.length) draft.nextTurnInjection = null;
      });
    }
  };

  // ── 工作流节点注册 ──
  WA.workflow.register({
    id: 'backstage.continuity', chain: 'before', order: 8, critical: false,
    label: '世界连续性约束注入',
    async run(ctx) {
      const block = WA.backstage.consumeInjection();
      if (block) {
        ctx.injections.push({ source: '连续性约束', position: 'after_last_user', depth: 0, content: block });
        // Rendering may fail or the budget may drop this item. Acknowledge only after host acceptance.
        ctx.continuityReceipt = { block, chat: WA.store.chatId(), snapshot: JSON.stringify(WA.store.get().nextTurnInjection) };
      }
    }
  });

  WA.workflow.register({
    id: 'backstage.simulate', chain: 'after', order: 20, critical: false,
    label: '提交后台推演任务（结果见推演状态）',
    async run(ctx) {
      // v2.670.0（R389）：节点**只发起、不等结果**（after 链次序是硬约束，v9-backstage-chain-2295
      //   钉着「第 20 节发起、第 30 节 evolution 跑的时候推演还没回来」，在这里 await 会把整条链拖死）。
      //   但「发起成功」不等于「这一轮成功」：401、没拿到结果、存盘被拒全发生在节点返回之后，
      //   于是工作流层长期把 ok 记在账上 —— 这就是 401 之后还在报成功的那一层。
      //   落定后回账：真失败（且不是环境缺席/生命周期噪声）就调 workflow.lateFail 补一笔，
      //   与 recFail 同一本台账，巡视游标与 tool-diag 的报错读面照旧看得见。
      //   为什么用 setTimeout(0) 兜同步返回：run() 的 recStat(ok) 在本函数返回之后才写，
      //   同步补账会被那一笔盖回 ok —— 补账必须排在它后面。
      const settle = (res) => {
        if (!res || res.ok) return;
        const why = String(res.reason || 'unknown');
        // 这些不是「推演失败」：开关/模式/没有正文/排队属设计内跳过，
        // aborted/stale 是生命周期（切档、中止），channel-unset 是环境缺席（未配置通道）。
        // 与 ui/panel.js 的 backstage:failed 免弹 toast 名单同口径，不另立第二份分类。
        if (['auto-off', 'manual-mode', 'no-chat', 'queued', 'aborted', 'stale', 'superseded', 'chat-changed', 'channel-unset'].indexOf(why) >= 0) return;
        try { WA.workflow.lateFail('backstage.simulate', '推演未完成：' + why); } catch (e) { /* 补账失败不影响主链 */ }
      };
      let r = null;
      try { r = WA.backstage.requestSimulate('after-reply'); }
      catch (e) { setTimeout(() => settle({ ok: false, reason: 'throw:' + (e && e.message || e) }), 0); return; }
      // 待保存分支把真结果放在 completion 里（r.ok 只代表「已受理」）——不接这一条，
      // 存盘被拒那类失败照样漏账（v2.403.0 之前正是「静默冒充成功」的同一形态）。
      if (r && r.completion && typeof r.completion.then === 'function') {
        r.completion.then(res => setTimeout(() => settle(res), 0), e => setTimeout(() => settle({ ok: false, reason: 'throw:' + (e && e.message || e) }), 0));
      } else if (r && typeof r.then === 'function') r.then(res => setTimeout(() => settle(res), 0), e => setTimeout(() => settle({ ok: false, reason: 'throw:' + (e && e.message || e) }), 0));
      else setTimeout(() => settle(r), 0);
    }
  });
})();
