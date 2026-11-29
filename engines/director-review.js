/**
 * WorldAxis engines/director-review.js (v2.616.0) — 生成前审稿台（四态：放行 / 重排 / 跳过 / 中止）
 *
 * ── 它治什么（缺口，现场核对）──────────────────────────────────────
 *   本仓的注入是**一次成型**的：`render/inject.applyInjections` 把各源拼成一段，
 *   直接 `setExtensionPrompt` 落地。玩家**看不到**「这一轮世界状态到底对模型说了什么」，
 *   要等下一条正文出来才能反推 —— 而那时已经进了聊天历史。
 *
 *   实测：`grep -rn 'reviewBefore|审稿模式|放行正文'` ⇒ **零命中**。
 *   唯一的确认口是 `ui/panel.js:563` 的 `window.confirm`（删存档那种破坏性操作），
 *   与注入链路完全无关。
 *
 * ── 为什么**不**做阻塞式确认（这是本模块最重要的设计决定）───────────
 *   上游同型实现（ST-Director-Planner）的做法是在 `generate_interceptor` 里
 *   `await` 一个 UI 弹窗，用户不点就不放行。本仓**拒绝**这条路，理由三条：
 *     ① 拦截器跑在生成链路上。阻塞它 = 宿主一直等 = 界面假死；用户去倒杯水回来，
 *        以为卡了，实际是在等自己点确认。
 *     ② 本仓 `core/interceptor.js` 的九条纪律里有一条是「不改生成时序」。阻塞式确认
 *        把「生成何时开始」交给了一次人工点击 —— 那是把时序交给了 UI。
 *     ③ 阻塞态无法在无头回归里测（没有可点的窗），判据会退化成「注释说它对」。
 *
 *   故本模块做的是**暂存 + 显式放行**：
 *     · 拦截器合成完稿件后调 `stage()` 暂存，**当轮不注入**（如实记 `held`）；
 *     · 面板显示待审稿件与四态按钮；
 *     · 玩家放行后，**下一轮**拦截器调 `consume()` 取走并注入。
 *   代价是「放行后下一轮才生效」，收益是生成链路一次都没被阻塞。这个取舍是刻意的。
 *
 * ── 四态语义（与上游同形，但都不阻塞）────────────────────────────
 *   approve  放行：稿件标记为已批准，下一轮 consume() 取走
 *   rerun    重排：丢弃当前稿件并请求重新合成（调用方下一轮重新 stage）
 *   skip     跳过：本轮不注入，也不保留稿件（等价「这一轮不需要」）
 *   abort    中止：清空待审并**关闭审稿模式**（回到每轮自动注入）
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① 默认**关闭**（`enabled:false`）：关闭时 `stage()` 直接返回 `{ok:false, reason:'disabled'}`
 *      且**不写任何状态** ⇒ 注入链路与本版之前逐字节一致。
 *   ② **零 store 写**：待审稿件只在**进程态**（模块闭包内）。为什么不落盘：
 *      稿件是「下一轮就要用的临时物」，落盘会在崩溃后留下一份过期稿件被当成有效；
 *      而刷新页面本来就该重新合成。这条与 `director.js` 的「零落盘」同规。
 *   ③ **零模型调用**：本模块只管理状态，不合成内容（合成是调用方的事）。
 *   ④ **绝不静默过期**：待审稿件带 `round`；`consume()` 时若轮次已推进且超 `maxAgeRounds`，
 *      如实报 `stale` 并丢弃 —— 不拿一份旧稿件冒充「本轮已审」。
 *   ⑤ **只留一份**：`stage()` 覆盖旧稿件（后到者胜），并在 `overwritten` 里报出被覆盖的条数。
 *      为什么要报：静默覆盖会让「我刚审的那份呢」无从回答。
 *   ⑥ 决策必须**显式**：`decide()` 只接受四个白名单动作，其余一律 `bad-action` 拒收。
 *   ⑦ 读数失败**如实标 error**，不当 0 也不当空。
 *   ⑧ **不替任何引擎写状态**：不推进 director、不改 redline 的设置。
 *   ⑨ **零落盘**：见 ②。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `engines/scene-intent.js`    —— 合成「本幕要解决什么」（正向意图）
 *   · `engines/director-redline.js`—— 合成「本场不许怎么解」（负向边界）
 *   · 本模块                        —— 只管「这两份合成结果要不要现在放行」
 *     三者正交：前两个出**内容**，本模块管**时机**。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.616.0';
  const LS_KEY = 'worldaxis_director_review_settings_v1';
  const DEF = { enabled: false, maxAgeRounds: 1 };
  const __REG = { key: LS_KEY, def: DEF, module: 'directorReview' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const __stat = {
    stages: 0, consumes: 0, approves: 0, reruns: 0, skips: 0, aborts: 0,
    stale: 0, overwritten: 0, refused: 0, lastAction: '', lastReason: '', lastAt: 0, faults: {}
  };
  /** 待审稿件（进程态，唯一一份）。null = 没有待审。 */
  let __pending = null;

  function fault(face, e) { __stat.faults[face] = String((e && e.message) || e).slice(0, 120); }
  // G20 口径：唯一墙钟读取点。守卫 fallback 必须与本行共现（同一行有 WA.clock. 才算「守卫」），
  //   写成多行会让它被归为裸调。
  function clockNow(site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } }
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try { return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {})); }
    catch (e) { fault('settings', e); return Object.assign({}, DEF); }
  }
  function roundOf() {
    try {
      // 单一真源：轮号只问 evolution.roundOf（它内部已兜 store 骨架与 meta.round）。
      //   本引擎**不**再读 `s.evolution.round` —— 那是顶层字段的幽灵读点（v2390 扫描面
      //   逐文件计数的同一族），骨架里字段一旦缺席就恒 0，会把「已跨几轮」永远算成 0
      //   天 ⇒ 旧稿永不过期，「超龄即弃」这条承诺静默失效。
      const s = (WA.store && WA.store.get && WA.store.get()) || {};
      if (WA.evolution && typeof WA.evolution.roundOf === 'function') return Number(WA.evolution.roundOf(s)) || 0;
    } catch (e) { fault('round', e); }
    return 0;
  }
  const REVIEW_ACTIONS = ['approve', 'rerun', 'skip', 'abort'];

  /**
   * 暂存一份待审稿件。
   *
   * @param {object} draft { blocks: Array<{source:string, text:string}>, round?:number, note?:string }
   * @returns {{ok:boolean, reason?:string, round:number, count:number, overwritten:number}}
   */
  function stage(draft) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', round: 0, count: 0, overwritten: 0 };
    const d = draft || {};
    const list = Array.isArray(d.blocks) ? d.blocks.filter(function (b) { return b && String(b.text || '').trim(); }) : [];
    if (!list.length) { __stat.refused += 1; __stat.lastReason = 'empty-draft'; return { ok: false, reason: 'empty-draft', round: 0, count: 0, overwritten: 0 }; }
    const overwritten = __pending ? (__pending.blocks || []).length : 0;
    if (overwritten > 0) __stat.overwritten += overwritten;
    const round = (typeof d.round === 'number') ? d.round : roundOf();
    __pending = {
      blocks: list.map(function (b) { return { source: String(b.source || '未命名'), text: String(b.text) }; }),
      round: round,
      note: String(d.note || ''),
      stagedAt: clockNow('director-review.stage')
    };
    __stat.stages += 1;
    __stat.lastAt = clockNow('director-review.stage.done');
    return { ok: true, round: round, count: __pending.blocks.length, overwritten: overwritten };
  }

  /**
   * 取走并清空待审稿件（**只有已放行**的才能取走）。
   *
   * 为什么把「取走」和「放行」分成两步：放行是一次人工决定，取走是生成链路的一次调用。
   *   合成一体会让「谁在这一轮拿走了稿件」无从追溯（尤其 swipe/regenerate 会重复调用）。
   *
   * @param {object} [opt] { round? }
   * @returns {{ok:boolean, reason?:string, blocks:Array, text:string, round:number}}
   */
  function consume(opt) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', blocks: [], text: '', round: 0 };
    if (!__pending) return { ok: false, reason: 'no-pending', blocks: [], text: '', round: 0 };
    if (!__pending.approved) { __stat.refused += 1; __stat.lastReason = 'not-approved'; return { ok: false, reason: 'not-approved', blocks: [], text: '', round: __pending.round }; }
    const cur = (opt && typeof opt.round === 'number') ? opt.round : roundOf();
    // 时钟缺席（evolution 未装载 / 无头桩）时 cur=0，age 会变成负数 —— 面板就会写
    //   「已跨 -5 轮」这种鬼话，且「超龄即弃」的判据会被负数恒假地放行。钳到 0：
    //   读不到当前轮次时**当作同一轮**（保守、不冒充过期、也不伪造过期），与「算不出来
    //   就报不出 stale」同一口径。
    const age = Math.max(0, cur - __pending.round);
    const maxAge = Math.max(0, Number(cfg.maxAgeRounds) || 0);
    if (age > maxAge) {
      const lost = __pending.blocks.length;
      __pending = null;
      __stat.stale += 1; __stat.lastReason = 'stale';
      return { ok: false, reason: 'stale', blocks: [], text: '', round: cur, dropped: lost, age: age };
    }
    const blocks = __pending.blocks;
    const text = blocks.map(function (b) { return b.text; }).join('\n\n');
    __pending = null;
    __stat.consumes += 1;
    return { ok: true, blocks: blocks, text: text, round: cur };
  }

  /**
   * 四态决策。
   * @param {string} action approve | rerun | skip | abort
   * @returns {{ok:boolean, action:string, reason?:string, count:number}}
   */
  function decide(action) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, action: String(action || ''), reason: 'disabled', count: 0 };
    const act = String(action || '');
    if (REVIEW_ACTIONS.indexOf(act) < 0) { __stat.refused += 1; __stat.lastReason = 'bad-action'; return { ok: false, action: act, reason: 'bad-action', count: 0 }; }
    if (!__pending) { __stat.refused += 1; __stat.lastReason = 'no-pending'; return { ok: false, action: act, reason: 'no-pending', count: 0 }; }
    const n = __pending.blocks.length;
    __stat.lastAction = act;
    __stat.lastAt = clockNow('director-review.decide');
    if (act === 'approve') {
      __pending.approved = true;
      __stat.approves += 1;
      return { ok: true, action: act, count: n };
    }
    if (act === 'rerun') {
      __pending = null;
      __stat.reruns += 1;
      return { ok: true, action: act, count: n };
    }
    if (act === 'skip') {
      __pending = null;
      __stat.skips += 1;
      return { ok: true, action: act, count: n };
    }
    // abort：清空待审并**关闭审稿模式** —— 语义是「别再审了，回到每轮自动注入」。
    __pending = null;
    __stat.aborts += 1;
    try {
      if (WA.settingsBus) {
        const next = WA.settingsBus.normalize(__REG, Object.assign({}, settings(), { enabled: false }));
        WA.settingsBus.saveOrThrow(__REG, next);
      }
    } catch (e) { fault('abort.save', e); }
    return { ok: true, action: act, count: n };
  }

  /** 待审视图（只读副本，面板用）。**不消耗**。 */
  function pending() {
    if (!__pending) return { ok: false, reason: 'no-pending', blocks: [], text: '', round: 0, approved: false };
    const blocks = __pending.blocks.map(function (b) { return { source: b.source, text: b.text, chars: b.text.length }; });
    return {
      ok: true,
      blocks: blocks,
      text: blocks.map(function (b) { return b.text; }).join('\n\n'),
      round: __pending.round,
      approved: !!__pending.approved,
      note: __pending.note,
      stagedAt: __pending.stagedAt,
      age: Math.max(0, roundOf() - __pending.round)
    };
  }

  function view() {
    return {
      settings: settings(),
      pending: pending(),
      stat: Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }),
      actions: REVIEW_ACTIONS.slice()
    };
  }

  WA.directorReview = {
    VERSION: VERSION,
    ACTIONS: REVIEW_ACTIONS.slice(),
    stage: stage,
    consume: consume,
    decide: decide,
    pending: pending,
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
    stat: function () { return Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/director-review.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/director-review 已加载（' + VERSION + '）');
})();