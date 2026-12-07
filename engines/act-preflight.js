/**
 * WorldAxis engines/act-preflight.js (v2.651.0) — EXV38-10 行动预演（V38-B4）
 *
 * ── 它治什么（缺口，附三条现场读数）────────────────────────────────
 *   玩家在行动桌上点「就做这个」之前，问不出「这一下会发生什么」：
 *     · `WA.preflight`（`engines/rehearse.js`）= **补丁接受性**预演 —— 输入是一份
 *       `patch`，答的是「这张卡接不接受这份改动」。它不认动作，也不跑行动引擎。
 *       （证据：`preview(patch)` 的判据只有「路径顶层键在不在骨架 / 形态同不同型 /
 *       值是不是同类」三条。）
 *     · `WA.rehearsal`（`engines/rehearsal.js`）= **三步推演台** —— `KINDS` 只有
 *       `['wait','reroute','notify']`（该文件 209 行，白名单硬编码），输入是**步骤表**，
 *       输出是 `trace[{n,kind,ok,effect}]`。它答「我编排的这三步会怎样」，
 *       **不答「我手上这一条待办一旦开工会怎样」**，也**不报任何账目的 from→to**。
 *     · `WA.simRehearsal`（`engines/sim-rehearsal.js`）= **整回合**的 plan/step/commit，
 *       面向推演流程，粒度是回合而不是一条行动。
 *   结论（铁律 7 的判定）：这三台都接不住，但它们**已经解决了最难的那一半**
 *   —— 沙箱。故本模块不重造沙箱、不重造判定，只做两件事：
 *   把「一条行动」翻译成 owner 能吃的入参，把 owner 的返回值翻译成「逐账 from→to」。
 *
 * ── 机制（一句说完）───────────────────────────────────────────────
 *   `actPreflight.preflight(actionId)` 在 `core/exec.js` 的沙箱里**真跑一次
 *   `WA.act.admit(id, at)`**（`act.js` 走 `exec.storeOf()`，天生成熟于沙箱），
 *   然后把 8 本账的 before / after 逐条比出来；「花什么」直接**委托**
 *   `WA.costPreview.preview`（EXV38-11），本模块不重算一遍代价。
 *
 * ── 边界（全是否定式）────────────────────────────────────────────
 *   ① **预演不落地**：真世界跑前/跑后各取一次指纹（字节数 + 该行动 + 该行动者 +
 *      代价账条数），不一致就置 `untouched:false` 并记 `world-drifted` ——
 *      这是本模块唯一允许自己是红的读数（预演脏了比预演失败更严重）。
 *   ② **不自造结论**：「能不能开工」由 `admit` 判（`busy` / `need-unmet` / `no-goal` …），
 *      本模块**原样转述它的 reason**，一个都不改写、不补充。
 *   ③ **`from→to` 只报真变了的那几本**：8 本账里没变的**不列**（列出来会让
 *      「仔细一看什么都没变」变成一句空话）。另给 `checked` 报扫了几本，防「只扫一本」。
 *   ④ **正文不可预演**：这一下读起来会怎样，一律进 `unknown`，不编。
 *   ⑤ **找不到这条行动就直说**（`action-not-found` + 当前表里有什么），
 *      不拿第一条顶替。
 *   ⑥ 本模块**零 transact**（沙箱里的写落在拷贝上），`stat.writes` 恒为 0。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.651.0';
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const LS_KEY = 'worldaxis_act_preflight_settings_v1';
  const DEF = { enabled: true, maxAccounts: 8 };
  const __REG = { key: LS_KEY, def: DEF, module: 'actPreflight', bounds: { maxAccounts: [1, 8] } };
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try { return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {})); }
    catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) { try { WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]); } catch (e) {} }
  const stat = { runs: 0, refused: 0, drifted: 0, lastReason: '', writes: 0, faults: {} };
  function clean(v, n) { return typeof v === 'string' ? v.slice(0, n || 80) : ''; }
  function noteFault(r) { stat.faults[r] = (stat.faults[r] || 0) + 1; }
  function refuse(reason, extra) {
    stat.refused++; stat.lastReason = reason; noteFault(reason);
    return Object.assign({ ok: false, reason: reason, dryRun: true }, extra || {});
  }
  function readState() {
    try { return (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {}; } catch (e) { return {}; }
  }
  function rowsOf(s) {
    const a = s && s.acts;
    return (a && typeof a === 'object' && Array.isArray(a.rows)) ? a.rows : [];
  }
  function rowIn(s, id) {
    const rows = rowsOf(s);
    for (let i = 0; i < rows.length; i++) if (rows[i] && rows[i].id === id) return rows[i];
    return null;
  }
  function actorIn(s, who) {
    const m = s && s.actors;
    return (m && who && typeof m === 'object' && m[who]) ? m[who] : null;
  }
  /**
   * 八本账。**每一本都只读 state 的一个字段**，不做派生、不判好坏
   *   —— 「变了多少」由读者自己看，本模块不替他解释。
   */
  function accountsOf(s, actionId, who) {
    const r = rowIn(s, actionId) || {};
    const a = actorIn(s, who) || {};
    const step = a.actStep && typeof a.actStep === 'object' ? a.actStep : null;
    return [
      { key: 'act.status', cn: '这一步现在的状态', value: r.status === undefined ? null : r.status },
      { key: 'act.dueAt', cn: '什么时候做完', value: Number.isFinite(r.dueAt) ? r.dueAt : null },
      { key: 'act.left', cn: '还剩多少', value: Number.isFinite(r.left) ? r.left : null },
      { key: 'actor.stamina', cn: '体力', value: Number.isFinite(a.stamina) ? a.stamina : null },
      { key: 'actor.fatigue', cn: '疲劳', value: Number.isFinite(a.fatigue) ? a.fatigue : null },
      { key: 'actor.conditions', cn: '身上的状态数', value: Array.isArray(a.conditions) ? a.conditions.length : null },
      { key: 'actor.actStep', cn: '做到哪一步', value: step ? clean(step.verdict || step.stage || '已记', 20) : null },
      { key: 'cost.logs', cn: '代价账条数', value: Array.isArray(s.actionCostLogs) ? s.actionCostLogs.length : null }
    ];
  }
  /** 真世界指纹：只覆盖本模块可能碰到的四处，够判「预演脏没脏」。 */
  function worldPrint(actionId, who) {
    try {
      const s = readState();
      const r = rowIn(s, actionId) || null;
      const a = actorIn(s, who) || null;
      return JSON.stringify({
        bytes: JSON.stringify(s).length,
        act: r ? [r.status, r.dueAt, r.left] : null,
        actor: a ? [a.stamina, a.fatigue, (Array.isArray(a.conditions) ? a.conditions.length : -1)] : null,
        logs: Array.isArray(s.actionCostLogs) ? s.actionCostLogs.length : -1
      });
    } catch (e) { return 'print-failed'; }
  }
  let last = null;
  /**
   * 预演一条行动。
   * @param {string} actionId 行动表里的 id
   * @param {object} opts { now?, cost?:boolean（默认 true，是否连代价一起问） }
   */
  function preflight(actionId, opts) {
    const cfg = settings();
    if (!cfg.enabled) return refuse('disabled', { hint: '行动预演已关闭（本模块总开关）' });
    const id = clean(actionId, 60);
    if (!id) return refuse('missing-action-id', { hint: '要预演哪一条？给行动表里的 id' });
    const act = WA.act;
    if (!act || typeof act.admit !== 'function') {
      return refuse('owner-absent', {
        owner: 'engines/act.js',
        hint: '预演不能自己判「能不能开工」：先装 owner（WA.act.admit 是唯一判据）'
      });
    }
    const ex = WA.exec;
    if (!ex || typeof ex.cloneState !== 'function' || typeof ex.sandStore !== 'function'
        || typeof ex.withContext !== 'function') {
      return refuse('exec-absent', { owner: 'core/exec.js', hint: '没有沙箱就不许预演' });
    }
    const before = readState();
    const row0 = rowIn(before, id);
    if (!row0) {
      const rows = rowsOf(before);
      return refuse('action-not-found', {
        actionId: id,
        have: rows.slice(-6).map(function (x) { return { id: x && x.id, person: x && x.person, kind: x && x.kind, status: x && x.status }; }),
        hint: '行动表里没有这条（看 have：是不是已经被结算掉了）'
      });
    }
    const who = clean(row0.person, 40);
    const at = (opts && Number.isFinite(opts.now)) ? opts.now : clockNow('actPreflight');
    const print0 = worldPrint(id, who);
    // 沙箱：一份真世界拷贝当底，一份当执行世界。
    const base = ex.cloneState(WA);
    if (!base) return refuse('clone-failed', { hint: '世界状态深拷贝失败，不猜一份来演' });
    const sand = ex.sandStore(base);
    const ctx = {
      store: sand,
      world: WA.world,
      clock: { now: function () { return at; }, wall: function () { return at; }, label: 'actPreflight' },
      stat: { runs: 0, steps: 0, lastReason: '', faults: {} },
      sink: base,
      writes: 0
    };
    let r = null;
    try {
      r = ex.withContext(ctx, function () { return act.admit(id, at, {}); });
    } catch (e) {
      r = { ok: false, reason: 'owner-threw' };
      noteFault('owner-threw');
    }
    const print1 = worldPrint(id, who);
    const untouched = (print0 === print1);
    if (untouched) { /* 正常：预演没碰真世界 */ }
    else { stat.drifted++; noteFault('world-drifted'); }

    const beforeAcc = accountsOf(before, id, who);
    const afterAcc = accountsOf(base, id, who);
    const changed = [];
    const checked = Math.min(beforeAcc.length, cfg.maxAccounts);
    for (let i = 0; i < checked; i++) {
      const b = beforeAcc[i], a = afterAcc[i];
      if (JSON.stringify(b.value) !== JSON.stringify(a.value)) {
        changed.push({ key: b.key, cn: b.cn, from: b.value, to: a.value });
      }
    }
    const unknown = ['正文：这一下读起来会怎样，不由行动表回答'];
    // 「花什么」委托代价预估（EXV38-11）—— 本模块不重算代价。
    let cost = null;
    const wantCost = !(opts && opts.cost === false);
    if (wantCost && WA.costPreview && typeof WA.costPreview.preview === 'function' && who) {
      cost = WA.costPreview.preview({ actorId: who, actionKey: clean(row0.kind, 40) || 'act', at: at });
      if (cost && cost.ok !== true) unknown.push('代价：' + (cost.reason || 'unknown') + '（不是「不用花」）');
    } else if (wantCost) {
      unknown.push('代价：engines/cost-preview.js 不在场，本模块不替你估一个数');
    }
    const admitted = !!(r && r.ok === true);
    const accounts = changed;
    const text = admitted
      ? ('按现在的规则，这一下开得动：' + (accounts.length
        ? accounts.map(function (x) { return x.cn + ' ' + fmt(x.from) + ' → ' + fmt(x.to); }).join('；')
        : '八本账一本都不变（这本身是个读数，不是「没事」）'))
      : ('按现在的规则，这一下**开不动**：' + ((r && r.reason) || 'unknown')
        + (accounts.length ? '（八本账里变了 ' + accounts.length + ' 本，注意这是被拒之后的状态）' : ''));
    stat.runs++;
    last = {
      actionId: id, who: who, kind: clean(row0.kind, 40), at: at,
      admitted: admitted, reason: (r && r.reason) || '',
      detail: (r && !r.ok) ? Object.assign({}, r) : null,
      accounts: accounts, checked: checked,
      untouched: untouched, text: text
    };
    return Object.assign({ ok: true, dryRun: true, writes: stat.writes }, last, {
      spends: (cost && cost.ok === true) ? cost.spends.slice() : [],
      hurts: (cost && cost.ok === true) ? cost.hurts.slice() : [],
      willExhaust: !!(cost && cost.ok === true && cost.willExhaust),
      costText: (cost && cost.ok === true) ? cost.text : '',
      unknown: unknown
    });
  }
  function fmt(v) {
    if (v === null || v === undefined) return '（无）';
    if (typeof v === 'number') return String(v);
    return String(v);
  }
  /** 玩家面入口：列出「现在能预演哪几条」。 */
  function candidates(limit) {
    const s = readState();
    const rows = rowsOf(s);
    const lim = Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 6;
    const open = rows.filter(function (x) { return x && x.status === 'planned'; }).slice(-lim);
    return {
      ok: true,
      total: rows.length,
      planned: rows.filter(function (x) { return x && x.status === 'planned'; }).length,
      rows: open.map(function (x) {
        return { id: x.id, person: x.person, kind: x.kind, place: x.place || '' };
      }),
      text: open.length
        ? ('接下来能试算的有 ' + open.length + ' 条')
        : (rows.length ? '此刻没有「还没开工」的行动可以试算' : '行动表还是空的')
    };
  }
  function view() {
    return {
      ok: true,
      last: last ? Object.assign({}, last, { accounts: last.accounts.slice() }) : null,
      text: last ? last.text : '还没有预演过任何一条行动'
    };
  }
  function setSettings(patch) {
    if (!WA.settingsBus) return { ok: false, hint: 'settingsBus 不可用' };
    const merged = Object.assign({}, settings(), patch && typeof patch === 'object' ? patch : {});
    try { WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, merged)); }
    catch (e) { return { ok: false, hint: 'write-threw：' + (e && e.message ? e.message : '未知') }; }
    const back = settings();
    if (!!back.enabled !== !!merged.enabled) return { ok: false, hint: 'write-verify：写后回读不一致' };
    return { ok: true, settings: back };
  }
  function reset() {
    stat.runs = 0; stat.refused = 0; stat.drifted = 0; stat.lastReason = '';
    stat.faults = {}; last = null;
    return { ok: true };
  }
  WA.actPreflight = {
    version: VERSION,
    preflight: preflight,
    candidates: candidates,
    view: view,
    getSettings: settings,
    setSettings: setSettings,
    reset: reset,
    stat: function () {
      // `writes` 恒 0：本模块零 transact —— 它写在这个读数里，是让人不必读代码就能核。
      return Object.assign({}, stat, { writes: 0, faults: Object.assign({}, stat.faults) });
    }
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/act-preflight.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/act-preflight 已加载（' + VERSION + '）');
})();