/**
 * WorldAxis engines/interlude-tick.js (v2.665.0) — EXV37-17 休止期世界推进
 *
 * v2.665.0+1（R355）加深：源从 3 台变成 5 台 —— 多出 `parallel-world` 与 `branch-tree`。
 *   原来幕间只结「主线自己的账」（债生息 / 伤恶化 / 伏笔到期），于是玩家停三个月回来：
 *   主线的账全动了，而**别处**（平行世界）停在离开那一刻、**世界线**上一个岔口都没长。
 *   「世界自己转」如果只有主线转，那它是半台机器。第 4、5 个源补上这两面：
 *     · `parallel-world`：只推时间轴（`ageBy` 不调模型；到阈值在 `gaps` 里点名
 *       `due-inference` —— 幕间结账里不许插一次生成，否则结算变得不可复现）；
 *     · `branch-tree`：伏笔到期 = 世界自己走到岔口 ⇒ 登记一格 `origin:'world'` 的分叉
 *       （三条走法待裁定、**不给 choice**），与玩家分叉分开计数。
 *   三条纪律照旧：零天一个源都不碰、不臆造换算、每条变化都能追到源。
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   `interlude` 只提供「幕间」这个容器（open/line/close），**幕间里世界是静止的**：
 *   一停三个月，账目不动、债不生息、伤不好、伏笔不到期。
 *   玩家回来时世界和离开那刻一模一样 —— 时间流逝只发生在正文里，不在账上。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `tick({days, at?, rounds?})` 把「幕间结束时刻」交给各个已有的时间敏感引擎，
 *   收拢它们各自的变化，压成一份带源头的摘要：`{ changes: [{source, kind, id, text}], gaps: [] }`。
 *
 * ── 三条纪律（前两条是本批反复咬出来的形态）────────────────────────
 *   1. **零天必零变化，且一个源都不许碰**：`days===0` 直接返回，不调 accrue / tick /
 *      overdue（调用本身就有副作用：accrue 会写 lastAccrualAt）。双侧判据：0 天 ↔ 0 条。
 *   2. **不臆造换算**：伤病引擎按「轮」推进（`injuryState.tick({rounds})`），
 *      **天→轮不是本模块能定的事**（time-ledger 的 deviation() 同一条纪律）。
 *      没给 rounds 就进 `gaps`，写明 `needs-rounds`，**不拿天数顶上去**。
 *   3. **每条变化都能被追问到源**：摘要里每行都带 `source`（引擎文件名）与 `id`（那一笔的行号级标识），
 *      外加 `text` 的可复算来源说明；本模块**不生成新事实**，只转述各源自己报的变化。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VER = '2.665.0';

  const LS_KEY = 'worldaxis_interlude_tick_settings_v1';
  const DEF = { enabled: true, maxDays: 3650, maxChanges: 40 };
  const __REG = { key: LS_KEY, def: DEF, module: 'interludeTick', bounds: { maxDays: [7, 36500], maxChanges: [8, 200] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    let raw = null;
    try { raw = WA.settingsBus.read(__REG); } catch (e) { raw = null; }
    const base = Object.assign({}, DEF, raw || {});
    return WA.settingsBus.normalize ? WA.settingsBus.normalize(__REG, base) : base;
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const DAY_MS = 24 * 60 * 60 * 1000;
  const stati = { ticks: 0, zeroDays: 0, changes: 0, gaps: 0, capped: 0, lastReason: '' };

  function intOf(v) {
    const n = Number(v);
    return (Number.isFinite(n) && Math.floor(n) === n) ? n : null;
  }
  function clean(v, max) {
    const t = (v == null) ? '' : String(v).trim();
    return t.length > (max || 80) ? t.slice(0, max || 80) : t;
  }
  function clockNow() {
    try { return Number(WA.clock.now('interludeTick')) || Date.now(); } catch (e) { return Date.now(); }
  }
  function push(list, row, cap) { if (list.length < cap) list.push(row); return list.length >= cap; }

  /** 利息：交给 credit-ledger.accrue（按真实流逝秒数计；本模块只给结束时刻）。 */
  function tickCredit(at, changes, gaps, cap) {
    const CL = WA.creditLedger;
    if (!CL || typeof CL.accrue !== 'function' || typeof CL.list !== 'function') {
      gaps.push({ source: 'credit-ledger', reason: 'absent' });
      return;
    }
    let v = null;
    try { v = CL.list(); } catch (e) { v = null; }
    const rows = Array.isArray(v) ? v : (v && Array.isArray(v.rows) ? v.rows : (v && Array.isArray(v.list) ? v.list : []));
    const live = rows.filter(function (r) { return r && (r.status === 'open' || r.status === 'overdue'); });
    if (!live.length) { gaps.push({ source: 'credit-ledger', reason: 'no-open-debt' }); return; }
    live.forEach(function (r) {
      let hit = null;
      try { hit = CL.accrue(r.id, { at: at }); } catch (e) { hit = null; }
      if (!hit || hit.ok !== true) {
        gaps.push({ source: 'credit-ledger', id: r.id, reason: (hit && hit.reason) || 'threw' });
        return;
      }
      if (!hit.accrued) return;   // 真没长利息就不许编一条「变化」（零变化也是读数）
      push(changes, { source: 'credit-ledger', kind: 'interest', id: r.id,
        text: '欠款 ' + r.id + ' 计息 ' + hit.accrued + '（余数结转，源头 creditLedger.accrue@' + at + '）' }, cap);
    });
  }

  /** 伤病：交给 injury-state.tick（**按轮**；天→轮不换算）。 */
  function tickInjury(rounds, changes, gaps, cap) {
    const IS = WA.injuryState;
    if (!IS || typeof IS.tick !== 'function') { gaps.push({ source: 'injury-state', reason: 'absent' }); return; }
    if (rounds == null) { gaps.push({ source: 'injury-state', reason: 'needs-rounds' }); return; }
    let r = null;
    try { r = IS.tick({ rounds: rounds }); } catch (e) { r = null; }
    if (!r || r.ok !== true) { gaps.push({ source: 'injury-state', reason: (r && r.reason) || 'threw' }); return; }
    const adv = Array.isArray(r.advanced) ? r.advanced : [];
    if (!adv.length) return;
    adv.forEach(function (x) {
      push(changes, { source: 'injury-state', kind: 'wound', id: (x.who || '?') + '/' + (x.part || '?'),
        text: (x.who || '某人') + ' 的' + (x.part || '伤') + ' ' + (x.from || '?') + '→' + (x.to || '?')
          + '（injuryState.tick rounds=' + rounds + '）' }, cap);
    });
  }

  /** 平行世界：只推**时间轴**（`ageBy` 不调模型），并把「该重新推演了」如实列成缺口。 */
  //   为什么这里不调 `parallelWorld.advance()`：那是**一次生成**（走 apiRouter）。
  //   幕间结算是「把已经过去的时间结账」，在里面插一次生成会让结算变成不可复现的生成调用。
  //   所以分工是：幕间只让平行世界的**时间**跟着走（`agedDays` 累加、到阈值报 due），
  //   真去推演仍由 after 链 / 面板在**有模型的时候**触发。
  function tickParallel(days, changes, gaps, cap) {
    const PW = WA.parallelWorld;
    if (!PW || typeof PW.ageBy !== 'function') { gaps.push({ source: 'parallel-world', reason: 'absent' }); return; }
    let r = null;
    try { r = PW.ageBy(days); } catch (e) { r = null; }
    if (!r || r.ok !== true) { gaps.push({ source: 'parallel-world', reason: (r && r.reason) || 'threw' }); return; }
    if (!r.days) return;   // 零天不写（ageBy 自己也不会写，这里再守一道）
    push(changes, { source: 'parallel-world', kind: 'clock', id: 'parallel',
      text: '平行世界时间前进 ' + r.days + ' 天（累计未推演 ' + r.agedDays + ' 天，阈值 ' + r.threshold + '）' }, cap);
    if (r.due) {
      gaps.push({ source: 'parallel-world', reason: 'due-inference',
        agedDays: r.agedDays, threshold: r.threshold });
    }
  }

  /**
   * 世界线：世界自己走到了岔口 ⇒ 在分支树上留一格（`origin: 'world'`）。
   *
   * 只在**伏笔到期**时登记：伏笔到期正是「世界到了必须决定兑现 / 延后 / 作废」的那一刻，
   * 这是世界自运转里最像分叉的事件；而它又不是玩家选出来的，所以必须与玩家分叉分开记。
   * 纪律：① 一次 tick 至多登记一条（防刷满分支树）；② 分支树关着 ⇒ 进 gaps 点名，不静默；
   *      ③ 选项固定三条且**不给 choice** —— 世界还没裁定，先不许假装它落了子。
   */
  const WORLD_FORK_OPTIONS = ['兑现', '延后', '作废'];
  function tickWorldFork(at, changes, gaps, cap) {
    const BT = WA.branchTree;
    if (!BT || typeof BT.fork !== 'function') { gaps.push({ source: 'branch-tree', reason: 'absent' }); return; }
    // 摘要已满 ⇒ 先不登记：否则「树上多了一格、摘要里看不见」——变化被吞掉比不登记更坏。
    if (changes.length >= cap) { gaps.push({ source: 'branch-tree', reason: 'capped' }); return; }
    const due = changes.filter(function (c) { return c.source === 'payoff-deadline' && c.kind === 'overdue'; });
    if (!due.length) return;   // 没有岔口就不登记（空登记会让树长出假节点）
    const seed = due[0];
    // 去重键用**伏笔 id**，不用整段文本：文本里带着「已逾期 N 天」，天数一变就被当成新岔口。
    const key = '伏笔到期[' + clean(seed.id, 40) + ']';
    const label = key + '：' + clean(seed.text, 100);
    // 去重：同一个伏笔在**每一次**幕间结算里都会「仍然到期」，不去重就会每推一天长一格 ——
    //   那不是「世界又分叉了」，那是同一件事被记了 N 次。
    let seen = false;
    try {
      const t = (typeof BT.tree === 'function') ? BT.tree() : null;
      seen = !!(t && Array.isArray(t.nodes) && t.nodes.some(function (n) { return n && String(n.label || '').indexOf(key) === 0; }));
    } catch (e) { seen = false; }
    if (seen) { gaps.push({ source: 'branch-tree', reason: 'already-noted' }); return; }
    let r = null;
    try {
      r = BT.fork({ prompt: label, options: WORLD_FORK_OPTIONS.slice(),
        origin: 'world', source: 'interlude-tick' });
    } catch (e) { r = null; }
    if (!r || r.ok !== true) { gaps.push({ source: 'branch-tree', reason: (r && r.reason) || 'threw' }); return; }
    push(changes, { source: 'branch-tree', kind: 'world-fork', id: r.id,
      text: '世界自己走到一个岔口：' + clean(seed.text, 60) + ' ⇒ 三条走法待裁定（' + WORLD_FORK_OPTIONS.join(' / ') + '）' }, cap);
  }

  /** 伏笔：只读 foreshadow 面的到期清单（催收发生在 payoff-deadline，本模块不重复判）。 */
  function tickPayoff(at, changes, gaps, cap) {
    const PD = WA.payoffDeadline;
    if (!PD || typeof PD.overdue !== 'function') { gaps.push({ source: 'payoff-deadline', reason: 'absent' }); return; }
    let o = null;
    try { o = PD.overdue({ at: at }); } catch (e) { o = null; }
    if (!o || o.ok !== true) { gaps.push({ source: 'payoff-deadline', reason: (o && o.reason) || 'threw' }); return; }
    (o.rows || []).forEach(function (r) {
      push(changes, { source: 'payoff-deadline', kind: 'overdue', id: r.id,
        text: '伏笔「' + (r.title || r.id) + '」到期未还，已逾期 ' + r.daysOver + ' 天' }, cap);
    });
    // 没定期限的种子不是「已还清」—— 摘要里如实列成缺口，不带进变化。
    if (o.unmeasuredCount) gaps.push({ source: 'payoff-deadline', reason: 'unmeasured', count: o.unmeasuredCount });
  }

  /**
   * 幕间推进。
   * @param {{days?:number, at?:number, rounds?:number}} spec
   */
  function tick(spec) {
    const cfg = settings();
    if (!cfg.enabled) { stati.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const s = (spec && typeof spec === 'object') ? spec : {};
    const days = intOf(s.days == null ? 0 : s.days);
    if (days == null || days < 0 || days > cfg.maxDays) {
      stati.lastReason = 'bad-days';
      return { ok: false, reason: 'bad-days', days: s.days, allowed: [0, cfg.maxDays] };
    }
    // ① 零天：直接返回，一个源都不碰（调用本身有副作用）。
    if (days === 0) {
      stati.zeroDays++;
      stati.lastReason = 'zero-days';
      return { ok: true, reason: 'zero-days', days: 0, at: null, count: 0, changes: [], gaps: [], capped: false };
    }

    const at = Number.isFinite(s.at) ? Number(s.at) : (clockNow() + days * DAY_MS);
    const rounds = (s.rounds == null) ? null : intOf(s.rounds);
    if (s.rounds != null && (rounds == null || rounds < 0)) {
      stati.lastReason = 'bad-rounds';
      return { ok: false, reason: 'bad-rounds', rounds: s.rounds };
    }

    const changes = [], gaps = [];
    const cap = cfg.maxChanges;
    tickCredit(at, changes, gaps, cap);
    tickInjury(rounds, changes, gaps, cap);
    tickPayoff(at, changes, gaps, cap);
    // 世界自运转的两个「跟着走」：平行世界的时间轴、世界线自己的岔口。
    //   顺序有讲究：两者都依赖前面已经算出的变化（岔口就是从「伏笔到期」里长出来的）。
    tickParallel(days, changes, gaps, cap);
    tickWorldFork(at, changes, gaps, cap);
    const capped = changes.length >= cap;
    if (capped) stati.capped++;

    stati.ticks++;
    stati.changes += changes.length;
    stati.gaps += gaps.length;
    stati.lastReason = changes.length ? 'advanced' : 'idle';
    return { ok: true, reason: statesReason(changes, gaps), days: days, at: at, rounds: rounds,
      count: changes.length, changes: changes.slice(), gaps: gaps.slice(), capped: capped,
      sources: ['credit-ledger', 'injury-state', 'payoff-deadline', 'parallel-world', 'branch-tree'] };
  }
  function statesReason(changes, gaps) {
    if (changes.length) return 'advanced';
    if (gaps.length) return 'nothing-to-advance';
    return 'idle';
  }

  /** 幕间摘要（一行版）：给页面用；空摘要也如实说为什么空。 */
  function summary(spec) {
    const r = tick(spec);
    if (r.ok !== true) return r;
    if (r.days === 0) return Object.assign({}, r, { text: '零天 —— 世界没往前走，一条变化都不该有。' });
    if (!r.count) {
      return Object.assign({}, r, { text: '这 ' + r.days + ' 天世界没有可推进的变化'
        + (r.gaps.length ? ('（' + r.gaps.map(function (g) { return g.source + '：' + g.reason; }).join('；') + '）') : '') + '。' });
    }
    return Object.assign({}, r, { text: '这 ' + r.days + ' 天里有 ' + r.count + ' 处变化：'
      + r.changes.map(function (c) { return c.text; }).join('；') + '。' });
  }
  function statView() { return Object.assign({}, stati); }

  WA.interludeTick = { tick: tick, summary: summary, stat: statView, ver: VER };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/interlude-tick.js', { kind: 'engine', ver: VER });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/interlude-tick 已加载（' + VER + '）');
})();