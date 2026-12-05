/**
 * WorldAxis engines/director-plan-log.js (v2.616.0) — 楼层规划记录（PLG-1）
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   本仓的排期与红线都是**当期算、当期用、用完就没了**：
 *     · `director.rank()`    每次调用重算，返回的 picked/suppressed/deferred 不留档；
 *     · `directorRedline.compose()` 同上。
 *   于是三个问题在现场都答不出：
 *     ① 「上一轮为什么推进了这条线而不是那条」 —— 只能重算，而重算的入参已经变了；
 *     ② 「删到前几楼了，当时的排期是什么」 —— 完全无迹（排期不在任何账上）；
 *     ③ 「这条伏笔我排了六轮了，怎么还没动静」 —— 无人能答。
 *
 *   实测：`grep -rn 'floorRecords|byFloor|floorIndex|perFloor' engines/ core/` ⇒ **零命中**。
 *   缺口是真的，不是「已经有了只是没发现」。
 *
 * ── 为什么不走 chat_metadata（这是本模块最重要的设计决定）────────────
 *   上游同型实现（ST-Director-Planner）把规划记录写进宿主 `chat_metadata`，按楼层存、删楼
 *   prune。本仓**拒绝**这条路，理由三条（每条都有本仓的既有判据咬着）：
 *     ① `chat_metadata` 会随 ST 建分支**整份复制**，而本仓 `worldaxis_state_<chatId>`
 *        是另一个键 —— 分支后两边立刻不一致，且没有任何一处会报。这正是 v2.x 那条
 *        「分支现场」注释（core/store.js:1515 附近）已经付过价的事。
 *     ② 本仓的存档真源是 store（按 chatId 隔离、有事务、有冲突隔离、有恢复点）。
 *        在 store 之外再放一份「按楼层的事实」，就是**双真源** —— 二者会漂移，
 *        而漂移无判据可查（contract-scan 看不见 chat_metadata）。
 *     ③ 删楼回退：本仓已有 `settle-guard` 的 floor 单调判定与 `store` 的整份落盘。
 *        记录的裁剪只要跟着 round/floor 走、写侧自裁剪，就不需要 prune 回调。
 *   故：**记录进 store，走 `directorPlanLog` 顶层键，按 chatId 自动隔离**（store 本身就按
 *   chatId 分键）。不碰 `chat_metadata`，一个字都不碰。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   每轮把「这一轮排了什么、说了什么、为什么」压成**一条**记录（不是每源一条：那会让一个
 *   八源轮次长出八行，读起来比不记还糟），写进环形账；读面按楼层查、按线查。
 *
 *   记录形状（一屏能读完，且每字段都有读方）：
 *     { floor, round, at, sig, picked:[{who,what,bucket}], held:[...], redline:[...],
 *       blockChars, sources:[...] }
 *   为什么不存全文：存全文等于把世界状态复制一份进 store（体积翻倍、且它必然是旧值）。
 *   存的是**索引与理由**，要全文时回原文（正文/注入快照）去取。
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① 默认**关闭**（`enabled:false`）：关闭时 `note()` 直接返回 `{ok:false,reason:'disabled'}`
 *      且**零写入** ⇒ store 与本版之前逐字节一致。
 *   ② **不碰 chat_metadata**：记录只走 store 的 `directorPlanLog` 顶层键（源码面有判据）。
 *   ③ **不改写任何引擎状态**：本模块只**读** director / redline，读完即走；不推进、不清账。
 *   ④ **有界**：环形最多 `CAP` 条（默认 48），超出丢最旧；**丢了几条如实报**。
 *   ⑤ **同楼层不重复记**：同一 (floor, sig) 二次写入报 `dup` 并**不新增**（swipe/重掷会
 *      重复调用 note，记两行会让「这一楼到底排了什么」变得无法回答）。
 *   ⑥ 读数失败**如实报**（`skipped` 点名 face 与 reason），不当空也不当成功。
 *   ⑦ **零模型调用**：本模块不合成任何内容。
 *   ⑧ **不吞异常**：store 抛错时返回 `{ok:false, reason:'store-threw'}` 并留 `error` 字段。
 *   ⑨ 记录里**不含人物内部 id 之外的自由文本**：只留 who/what 的短摘（各 48 字），
 *      防长正文被顺手塞进账里把 store 撑大。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `engines/director.js`         —— 出**排期**（这一轮推进什么）
 *   · `engines/director-redline.js` —— 出**边界**（不许怎么处理）
 *   · `engines/director-review.js`  —— 管**时机**（要不要现在放行）
 *   · 本模块                          —— 管**留档**（上一轮到底排了什么、为什么）
 *     四者正交，各管一维，互不代劳。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.616.0';
  const LS_KEY = 'worldaxis_director_plan_log_settings_v1';
  const STORE_KEY = 'directorPlanLog';
  const DEF = { enabled: false, cap: 48, keepPicked: 6, keepHeld: 4, keepRedline: 4 };
  const __REG = { key: LS_KEY, def: DEF, module: 'directorPlanLog' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const TEXT_MAX = 48;
  const __stat = {
    noted: 0, dup: 0, refused: 0, evicted: 0, readFloors: 0,
    lastReason: '', lastAt: 0, faults: {}
  };
  /** store 缺席时的影子账（进程态）。与其它引擎同规：**不落盘**。 */
  let __shadow = [];

  function fault(face, e) { __stat.faults[face] = String((e && e.message) || e).slice(0, 120); }
  // G20 口径：唯一墙钟读取点。守卫 fallback 必须与本行共现。
  function clockNow(site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } }
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try { return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {})); }
    catch (e) { fault('settings', e); return Object.assign({}, DEF); }
  }
  function clip(v, max) {
    const s = (v === undefined || v === null) ? '' : String(v).trim();
    return s.slice(0, max || TEXT_MAX);
  }
  /** 当前楼层（chat.length-1 口径，与 core/settle-guard.js 逐字同一口径）。 */
  function floorNow() {
    try {
      const mw = WA.mainWin || root;
      const ctx = mw.SillyTavern && mw.SillyTavern.getContext ? mw.SillyTavern.getContext() : null;
      const chat = ctx && ctx.chat;
      if (!chat || !chat.length) return { ok: false, reason: 'no-chat', floor: -1 };
      return { ok: true, floor: chat.length - 1 };
    } catch (e) { fault('floor', e); return { ok: false, reason: 'threw', floor: -1 }; }
  }
  function roundNow() {
    try {
      // 与 directorReview 同规：轮号只问 evolution.roundOf 单一真源，不读骨架顶层的
      //   `s.evolution.round`（幽灵读点族；字段缺席时恒 0 ⇒ 计划流水会把每一轮都记成第 0 轮，
      //   跨轮去重与「本轮到第几楼」全部失真）。
      const s = (WA.store && WA.store.get && WA.store.get()) || {};
      if (WA.evolution && typeof WA.evolution.roundOf === 'function') return Number(WA.evolution.roundOf(s)) || 0;
    } catch (e) { fault('round', e); }
    return 0;
  }
  /** 指纹：同楼层同轮同内容 ⇒ 视为同一楼（swipe 重复调用时不新增长行）。 */
  function sigOf(floor, round, picked) {
    return String(floor) + '_r' + String(round) + '_p' + (picked || []).length + '_'
      + (picked || []).map(function (p) { return clip(p && p.what, 16); }).join('|');
  }
  function readAll() {
    try {
      const s = (WA.store && WA.store.get && WA.store.get()) || {};
      const rows = s[STORE_KEY];
      if (Array.isArray(rows)) return rows;
      // 非数组（旧档污染/手改）当作空账，但**在读面如实报**（见 view().shapeOk）。
      if (rows !== undefined && rows !== null) return { bad: true };
      return __shadow.slice();
    } catch (e) { fault('read', e); return __shadow.slice(); }
  }
  function writeAll(rows) {
    try {
      if (!WA.store || typeof WA.store.transact !== 'function') { __shadow = rows; return { ok: false, reason: 'store-absent' }; }
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'director:planLog');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused', error: String(tx.reason || '') };
      return { ok: true };
    } catch (e) { fault('write', e); __shadow = rows; return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) }; }
  }

  /**
   * 记一条。**只读** director / redline，不推进它们。
   * @param {object} [opt] { floor?, round?, picked?, held?, redline?, blockChars?, sources? }
   * @returns {{ok:boolean, reason?:string, floor:number, round:number, total:number, evicted:number}}
   */
  function note(opt) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', floor: -1, round: 0, total: 0, evicted: 0 };
    const o = opt || {};
    const fr = (typeof o.floor === 'number') ? { ok: true, floor: o.floor } : floorNow();
    if (!fr.ok) { __stat.refused += 1; __stat.lastReason = fr.reason; return { ok: false, reason: fr.reason, floor: -1, round: 0, total: 0, evicted: 0 }; }
    const round = (typeof o.round === 'number') ? o.round : roundNow();
    const pickSrc = Array.isArray(o.picked) ? o.picked : [];
    const picked = pickSrc.slice(0, Math.max(1, Number(cfg.keepPicked) || 6)).map(function (p) {
      return { who: clip(p && p.who, TEXT_MAX), what: clip(p && p.what, TEXT_MAX), bucket: clip(p && p.bucket, 16) };
    });
    const heldSrc = Array.isArray(o.held) ? o.held : [];
    const held = heldSrc.slice(0, Math.max(0, Number(cfg.keepHeld) || 0)).map(function (h) {
      return clip(typeof h === 'string' ? h : (h && h.what), TEXT_MAX);
    }).filter(function (x) { return !!x; });
    const rlSrc = Array.isArray(o.redline) ? o.redline : [];
    const redline = rlSrc.slice(0, Math.max(0, Number(cfg.keepRedline) || 0)).map(function (r) {
      return clip(typeof r === 'string' ? r : (r && r.forbid), TEXT_MAX);
    }).filter(function (x) { return !!x; });
    const sig = sigOf(fr.floor, round, picked);
    const rows = readAll();
    const list = Array.isArray(rows) ? rows.slice() : [];
    // ⑤ 同楼层同指纹不重复记
    const dupIdx = list.findIndex(function (r) { return r && r.sig === sig; });
    if (dupIdx >= 0) {
      __stat.dup += 1; __stat.lastReason = 'dup';
      return { ok: true, reason: 'dup', floor: fr.floor, round: round, total: list.length, evicted: 0, at: dupIdx };
    }
    const rec = {
      floor: fr.floor, round: round, at: clockNow('director-plan-log.note'), sig: sig,
      picked: picked, held: held, redline: redline,
      blockChars: Math.max(0, Number(o.blockChars) || 0),
      sources: (Array.isArray(o.sources) ? o.sources : []).slice(0, 16).map(function (s) { return clip(s, 16); })
    };
    list.push(rec);
    // ④ 有界：超出 cap 丢最旧，裁几条如实报
    const cap = Math.max(1, Number(cfg.cap) || 48);
    let evicted = 0;
    while (list.length > cap) { list.shift(); evicted += 1; }
    if (evicted) __stat.evicted += evicted;
    const w = writeAll(list);
    if (!w.ok) { __stat.refused += 1; __stat.lastReason = w.reason; return { ok: false, reason: w.reason, error: w.error || '', floor: fr.floor, round: round, total: list.length, evicted: evicted }; }
    __stat.noted += 1;
    __stat.lastReason = 'noted';
    __stat.lastAt = clockNow('director-plan-log.note.done');
    return { ok: true, floor: fr.floor, round: round, total: list.length, evicted: evicted };
  }

  /** 按楼层查（`floor` 省略 ⇒ 最近一条）。只读。 */
  function atFloor(floor) {
    const rows = readAll();
    const list = Array.isArray(rows) ? rows : [];
    __stat.readFloors += 1;
    if (typeof floor !== 'number') {
      const last = list.length ? list[list.length - 1] : null;
      return last ? Object.assign({ ok: true }, JSON.parse(JSON.stringify(last))) : { ok: false, reason: 'empty' };
    }
    const hit = list.filter(function (r) { return r && r.floor === floor; });
    if (!hit.length) return { ok: false, reason: 'no-record', floor: floor };
    return { ok: true, floor: floor, rows: JSON.parse(JSON.stringify(hit)) };
  }

  /** 按「线」查：某条 what/who 在最近 N 条里出现过几次（答「这条线排了几轮了」）。 */
  function traceLine(needle, opt) {
    const q = clip(needle, TEXT_MAX);
    if (!q) return { ok: false, reason: 'empty-needle', hits: [] };
    const lim = Math.max(1, Number((opt && opt.limit) || 12) || 12);
    const rows = readAll();
    const list = Array.isArray(rows) ? rows : [];
    const hits = [];
    for (let i = list.length - 1; i >= 0 && hits.length < lim; i--) {
      const r = list[i];
      if (!r || !Array.isArray(r.picked)) continue;
      const m = r.picked.filter(function (p) { return (p.what || '').indexOf(q) >= 0 || (p.who || '').indexOf(q) >= 0; });
      if (m.length) hits.push({ floor: r.floor, round: r.round, at: r.at, matched: m.length });
    }
    return { ok: true, needle: q, count: hits.length, hits: hits };
  }

  /**
   * 规划基线裁决（只读，v2.630.0）：拿相邻两条规划记录问 planBaselineGuard ——
   * 「上一版规划放到今天这一楼还成立吗」。四个判据由引擎给（有/无转折、有/无理由、
   * 越没越层），本函数只把裁决如实念出来：**不删记录、不改记录、不拦写入**。
   * 没有相邻两条时返回 ok:false 且 reason 为 no-history —— 那是「还没两版规划可比」，
   * 不是「没有基线漂移」，两者不合成一个数。
   */
  function baseline() {
    const rows = readAll();
    const list = Array.isArray(rows) ? rows : [];
    if (list.length < 2) return { ok: false, reason: 'no-history', rows: list.length };
    const cur = list[list.length - 1];
    const prev = list[list.length - 2];
    if (!WA.planBaselineGuard || typeof WA.planBaselineGuard.guard !== 'function') {
      return { ok: false, reason: 'module-absent' };
    }
    let v;
    try {
      v = WA.planBaselineGuard.guard(
        { baseFloor: prev.floor, sig: prev.sig },
        { floor: cur.floor, pendingTopologyChange: cur.sig !== prev.sig,
          changeReason: '规划重排（前后两条记录的选中项不同）' }
      );
    } catch (e) { return { ok: false, reason: 'action-throw', error: String((e && e.message) || e) }; }
    return { ok: true, accepted: v.accepted, code: v.code, reason: v.reason,
      baseFloor: v.baseFloor, currentFloor: v.currentFloor, from: prev.sig, to: cur.sig };
  }

  /** 面板/诊断只读视图。**不写、不裁、不消耗。** */
  function view() {
    const rows = readAll();
    const bad = !Array.isArray(rows);
    const list = bad ? [] : rows;
    const last = list.length ? list[list.length - 1] : null;
    return {
      settings: settings(),
      count: list.length,
      cap: Math.max(1, Number(settings().cap) || 48),
      // ⑥ 读数失败如实标：形状坏了就说坏了，不当「0 条」
      shapeOk: !bad,
      shapeNote: bad ? 'store 里的 directorPlanLog 不是数组（旧档污染或手改），读数已置空' : '',
      last: last ? JSON.parse(JSON.stringify(last)) : null,
      stat: Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }),
      baseline: baseline(),
      storeKey: STORE_KEY
    };
  }

  /** 一键清空（玩家的 escape hatch）。同样**只动自己这一键**。 */
  function clear() {
    const w = writeAll([]);
    __shadow = [];
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.directorPlanLog = {
    VERSION: VERSION,
    STORE_KEY: STORE_KEY,
    note: note,
    atFloor: atFloor,
    traceLine: traceLine,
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
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/director-plan-log.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/director-plan-log 已加载（' + VERSION + '）');
})();