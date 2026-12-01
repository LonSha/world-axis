/**
 * WorldAxis engines/reader-memory.js (v2.618.0) — 读者记忆账（EXV30-1）
 *
 * ── 它治什么（缺口，现场实测）────────────────────────────────────
 *   本仓 725 个命名空间里，`forget` / `decay` / `recallCue` / `priming` /
 *   `comprehension` **全部 0 命中**。整个系统把玩家建模成
 *   **逐字读完、永不遗忘、无限注意力的完美读者**：
 *     · `inject-budget` 只按 token 预算裁源，从不问「这条玩家还记得吗」；
 *     · 第 47 轮模型引用第 3 轮的一个设定，**没有任何一处**检查读者还接不接得上；
 *     · 第五十章角色脱口而出「就像当年在黑水泽那样」，系统不知道读者是 3 轮前
 *       看的（可直接用）还是 47 轮前看的（必须加唤起线索）。
 *
 *   NPC 侧早就有对应的三件：认知边界（noesis）、情绪衰减（affect）、
 *   作息（life）。**读者侧是空白的**——本模块补的就是这一格。
 *
 * ── 机制（一句说完）────────────────────────────────────────────
 *   登记「哪条世界事实、在哪个楼层、以什么强度被注入过」，然后按**轮次间隔**
 *   算它现在处于 fresh / warm / fading / cold / lost 五档中的哪一档。
 *
 *   为什么按轮次而不按真实时间：真实时间玩家可以连着玩三天（那记忆还热着），
 *   也可以搁一个月。但「几天前发生的」在正文里的引用难度，取决于**中间隔了
 *   多少次阅读**，不取决于日历——故唯一真源是 `evolution.roundOf` 的轮号差。
 *
 *   衰减曲线**不是**艾宾浩斯原样搬（那会变成伪科学装饰）：本仓的轮次间隔
 *   与阅读强度都远非受控实验，故只分五档、档位阈值全部可配、且**默认档位差**
 *   为「三轮一档」——理由是本仓一轮约等于一次真实阅读事件（backstage 每轮
 *   结算一次、注入每轮重建一次）。阈值配多少随用户。
 *
 * ── 五档与它们的唯一用途 ─────────────────────────────────────────
 *   fresh (Δround ≤ freshRounds)   —— 直接用，正文可直接引用，无需唤起。
 *   warm  (≤ warmRounds)           —— 可引用，但建议带一个指路词（谁/哪件事）。
 *   fading(≤ fadingRounds)        —— **必须**带唤起线索，否则 readerConfusion 会报。
 *   cold  (≤ coldRounds)           —— 视为「读者大概忘了」，引用前要在本段重述要点。
 *   lost  (> coldRounds)               —— 不在账上，等同新信息。
 *
 * ── 九条否定式边界（本模块存在的全部理由）────────────────────────
 *   ① 默认**关闭**（`enabled:false`）：关闭时 `note()` 空转、`stateOf()` 恒空 ⇒
 *      store 与本版之前逐字节一致。
 *   ② **不自动判「玩家记住了」**：本模块只登记「注入过」+「隔了几轮」两件事实。
 *      「玩家真的记住没有」**不可观测**，任何声称观测到的都是假的。
 *   ③ **零模型调用**：不读一次 API，纯本地计数（同 director-redline 第③条）。
 *   ④ **不发明事实**：只登记**真实发生过注入**的 key。读不到注入面就进 `skipped`
 *      并点名，不猜、不补、不造。
 *   ⑤ **有界 + 截断可见**：`CAP` 条环形，超出丢最旧并如实报 `evicted`。
 *   ⑥ **同 key 同轮只记一次**：重复调用记 `dup` 且不新增（swipe 会重复触发）。
 *   ⑦ **读数失败如实标 error**：store / clock / roundOf 任一抛 ⇒ `faces[x]='error'`，
 *      该面条目不出现（缺读 != 没有这条事实）。
 *   ⑧ **不替任何引擎写状态**：只读 injection/injectBudget 的产物面；动作由它们做。
 *   ⑨ **整段只写一个 store 键**（`readerMemory`），`contract-scan` 可静态判唯一写面。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `engines/inject-value.js`  —— 算每个源「值不值」（被引用率）。本模块算
 *      「隔了多久」。两者一问质、一问时，互不代劳。
 *   · `engines/summarizer.js`    —— 压结论。本模块不压，只报这条还在不在热区。
 *   · `engines/pacing-fatigue.js` —— 算总量疲劳。本模块算单条冷热。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.618.0';
  const LS_KEY = 'worldaxis_reader_memory_settings_v1';
  const STORE_KEY = 'readerMemory';
  const DEF = {
    enabled: false,
    cap: 96,           // 环形账上界（与 __BOUNDED_CAPS 逐字对齐）
    freshRounds: 2,    // Δround ≤ 2 ⇒ fresh
    warmRounds: 5,     // ≤ 5 ⇒ warm
    fadingRounds: 12,  // ≤ 12 ⇒ fading
    coldRounds: 30     // ≤ 30 ⇒ cold；再往上 lost（账内保留由 cap 环形裁剪负责，不另设 keepRounds）
  };
  const __REG = { key: LS_KEY, def: DEF, module: 'readerMemory' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const GRADE_ORDER = ['fresh', 'warm', 'fading', 'cold', 'lost'];
  const __stat = { noted: 0, dup: 0, refused: 0, evicted: 0, probes: 0, lastReason: '', lastAt: 0, faults: {} };
  /** store 缺席时的影子账（进程态）。与其它引擎同规：**不落盘**。 */
  let __shadow = [];

  function fault(face, e) { __stat.faults[face] = String((e && e.message) || e).slice(0, 120); }
  // G20 口径：唯一墙钟读取点。守卫 fallback 必须与本行共现。
  function clockNow(site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } }
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
    } catch (e) { fault('settings', e); return Object.assign({}, DEF); }
  }
  function clip(v, max) {
    const s = (v === undefined || v === null) ? '' : String(v).trim();
    return s.slice(0, max || 48);
  }
  /**
   * 轮号唯一真源：`evolution.roundOf`。
   * 为什么不读骨架顶层的 `s.evolution.round`：那是幽灵读点族（字段缺席时恒 0
   * ⇒ 每轮都记成第 0 轮，Δround 恒 0，五档永远停在 fresh）。
   * 读不到就如实返回 null，由调用方进 skipped —— 不拿 0 冒充第 0 轮。
   */
  function roundOf(store) {
    try {
      if (WA.evolution && typeof WA.evolution.roundOf === 'function') {
        const r = WA.evolution.roundOf(store);
        if (typeof r === 'number' && isFinite(r) && r >= 0) return r;
        return null;
      }
    } catch (e) { fault('roundOf', e); }
    return null;
  }
  function readAll() {
    try {
      const s = (WA.store && WA.store.get && WA.store.get()) || {};
      const rows = s[STORE_KEY];
      if (Array.isArray(rows)) return rows;
      if (rows !== undefined && rows !== null) return { bad: true };
      return __shadow.slice();
    } catch (e) { fault('read', e); return __shadow.slice(); }
  }
  function writeAll(rows) {
    try {
      if (!WA.store || typeof WA.store.transact !== 'function') { __shadow = rows; return { ok: false, reason: 'store-absent' }; }
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'reader:memory');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused', error: String(tx.reason || '') };
      return { ok: true };
    } catch (e) { fault('write', e); __shadow = rows; return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) }; }
  }
  /**
   * 登记一条「事实在某轮被注入过」。
   * @param {object} e { key, round?, floor?, source?, strength?, what? }
   *   key      —— 稳定标识（源名 + 事实短摘）。同一 key 后续命中即视为同一条事实。
   *   round    —— 省略时问 `evolution.roundOf`；两处都拿不到 ⇒ 拒收 `no-round`
   *              （不拿 0 冒充，理由见 roundOf 注释）。
   *   strength —— 注入强度权重（0..1，缺省 0.5）。强度高的在同档里排前。
   * @returns {{ok:boolean, reason?:string, round:number, total:number, evicted:number}}
   */
  function note(e) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', round: -1, total: 0, evicted: 0 };
    const o = e || {};
    const key = clip(o.key, 64);
    if (!key) { __stat.refused += 1; __stat.lastReason = 'no-key'; return { ok: false, reason: 'no-key', round: -1, total: 0, evicted: 0 }; }
    const rd = readAll();
    if (!Array.isArray(rd)) { __stat.refused += 1; __stat.lastReason = 'shape-bad'; return { ok: false, reason: 'shape-bad', round: -1, total: 0, evicted: 0 }; }
    const list = rd.slice();
    let round = (typeof o.round === 'number' && isFinite(o.round) && o.round >= 0) ? o.round : null;
    if (round === null) {
      const store = (WA.store && WA.store.get && WA.store.get()) || {};
      round = roundOf(store);
    }
    // ⑥ + 无轮号不猜：拿不到轮号就拒收。记一条没有轮号的账，这条账永远算不出档位。
    if (round === null) { __stat.refused += 1; __stat.lastReason = 'no-round'; return { ok: false, reason: 'no-round', round: -1, total: list.length, evicted: 0 }; }
    const floor = (typeof o.floor === 'number' && isFinite(o.floor)) ? o.floor : -1;
    const strength = Math.max(0, Math.min(1, Number(o.strength)) || 0.5);
    // 同 key 在同一轮重复 ⇒ dup（swipe / 重掷会重复触发 note）。
    const dupIdx = list.findIndex(function (r) { return r && r.key === key && r.round === round; });
    if (dupIdx >= 0) {
      __stat.dup += 1; __stat.lastReason = 'dup';
      return { ok: true, reason: 'dup', round: round, total: list.length, evicted: 0 };
    }
    const rec = {
      key: key,
      what: clip(o.what, 48),
      source: clip(o.source, 16),
      round: round,
      floor: floor,
      at: clockNow('reader-memory.note'),
      strength: strength,
      hits: 1
    };
    // 同 key 旧行：同 key 已在账上 ⇒ 更新旧行（hits+1、at 刷新、强度取 max）而不是
    //   追加新行。若每提一次就加一行，「这条事实被提过几次」会被读成「有几条同名事实」。
    const oldIdx = list.findIndex(function (r) { return r && r.key === key; });
    if (oldIdx >= 0) {
      const old = list[oldIdx];
      rec.hits = Math.max(1, Number(old.hits) || 1) + 1;
      rec.round = Math.max(Number(old.round) || 0, round);
      rec.firstRound = (typeof old.firstRound === 'number') ? old.firstRound : Number(old.round) || 0;
      list.splice(oldIdx, 1);
    }
    list.push(rec);
    // ⑤ 有界：环形丢最旧，丢几条如实报。
    const cap = Math.max(1, Number(cfg.cap) || DEF.cap);
    let evicted = 0;
    while (list.length > cap) { list.shift(); evicted += 1; }
    if (evicted) __stat.evicted += evicted;
    const w = writeAll(list);
    if (!w.ok) { __stat.refused += 1; __stat.lastReason = w.reason; return { ok: false, reason: w.reason, error: w.error || '', round: round, total: list.length, evicted: evicted }; }
    __stat.noted += 1;
    __stat.lastReason = 'noted';
    __stat.lastAt = rec.at;
    return { ok: true, round: round, total: list.length, evicted: evicted };
  }
  /**
   * 分档。**纯函数**，无 I/O（除 settings 与可选 round 入参）。
   * 拿不到 nowRound 时返回 `unknown` 而不是 `fresh` —— 把「不知道」报成「还热着」
   * 会让 recallCue 白白放过一堆真需唤起的引用。
   */
  function gradeOf(dRound, nowRound, cfg) {
    if (typeof nowRound !== 'number' || !isFinite(nowRound) || nowRound < 0) return 'unknown';
    if (typeof dRound !== 'number' || !isFinite(dRound)) return 'unknown';
    const d = Math.max(0, nowRound - dRound);
    if (d <= Math.max(0, Number(cfg.freshRounds))) return 'fresh';
    if (d <= Math.max(0, Number(cfg.warmRounds))) return 'warm';
    if (d <= Math.max(0, Number(cfg.fadingRounds))) return 'fading';
    if (d <= Math.max(0, Number(cfg.coldRounds))) return 'cold';
    return 'lost';
  }
  /**
   * 查一条（或全表）现在的状态。只读。
   * @param {string|object} [keyOrOpt] key 字符串 / { key?, round?, grade? }
   * @returns {object} 单条 ⇒ {ok,key,grade,delta,...}；全表 ⇒ {ok,rows:[...],byGrade:{}}
   */
  function stateOf(keyOrOpt) {
    __stat.probes += 1;
    const cfg = settings();
    const rd = readAll();
    const list = Array.isArray(rd) ? rd : [];
    const o = (typeof keyOrOpt === 'string') ? { key: keyOrOpt } : (keyOrOpt || {});
    let nowRound = (typeof o.round === 'number' && isFinite(o.round)) ? o.round : null;
    if (nowRound === null) {
      const store = (WA.store && WA.store.get && WA.store.get()) || {};
      nowRound = roundOf(store);
    }
    const wantGrade = o.grade ? String(o.grade) : '';
    const rows = [];
    list.forEach(function (r) {
      if (!r || !r.key) return;
      const g = gradeOf(Number(r.round), nowRound, cfg);
      rows.push({
        key: r.key,
        what: r.what || '',
        source: r.source || '',
        grade: g,
        delta: (typeof nowRound === 'number') ? Math.max(0, nowRound - (Number(r.round) || 0)) : null,
        hits: r.hits || 1,
        strength: r.strength,
        firstRound: (typeof r.firstRound === 'number') ? r.firstRound : (Number(r.round) || 0)
      });
    });
    if (o.key) {
      const k = clip(o.key, 64);
      const hit = rows.filter(function (r) { return r.key === k; })[0];
      if (!hit) return { ok: true, key: k, grade: 'unknown', delta: null, hits: 0, note: 'never-noted' };
      return Object.assign({ ok: true }, hit);
    }
    const byGrade = {};
    GRADE_ORDER.forEach(function (g) { byGrade[g] = rows.filter(function (r) { return r.grade === g; }).length; });
    byGrade.unknown = rows.filter(function (r) { return r.grade === 'unknown'; }).length;
    const out = wantGrade ? rows.filter(function (r) { return r.grade === wantGrade; }) : rows;
    return { ok: true, round: nowRound, count: rows.length, byGrade: byGrade, rows: out };
  }
  /** 面板/诊断只读视图。**不写、不裁、不消耗。** */
  function view() {
    const cfg = settings();
    const rd = readAll();
    const bad = !Array.isArray(rd);
    const stats = stateOf({});
    return {
      settings: cfg,
      count: bad ? 0 : stats.count,
      cap: Math.max(1, Number(cfg.cap) || DEF.cap),
      // ⑦ 读数失败如实标：形状坏了就说坏了，不当「0 条」
      shapeOk: !bad,
      shapeNote: bad ? 'store 里的 readerMemory 不是数组（旧档污染或手改），读数已置空' : '',
      round: stats.round,
      byGrade: stats.byGrade,
      latest: (stats.rows && stats.rows.length) ? stats.rows[stats.rows.length - 1] : null,
      stat: Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }),
      storeKey: STORE_KEY
    };
  }
  /** 一键清空（玩家 escape hatch）。**只动自己这一键**。 */
  function clear() {
    const w = writeAll([]);
    __shadow = [];
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.readerMemory = {
    VERSION: VERSION,
    STORE_KEY: STORE_KEY,
    // GRADES 曾作为独立常量导出，但 view().byGrade 已经逐档报出同一份分级，
    //   而按 O8 口径它是「产品面与测试面都零引用」的**冗余副本**（不是待接的接口）。
    //   冗余导出按纪律删除，不登记 —— 登记是留给「有真实用途、暂时没消费者」的口。
    note: note,
    stateOf: stateOf,
    gradeOf: gradeOf,
    view: view,
    clear: clear,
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
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/reader-memory.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/reader-memory 已加载（' + VERSION + '）');
})();
