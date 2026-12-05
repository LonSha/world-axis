/**
 * WorldAxis engines/player-reckon.js (v2.630.0) — V36 玩家面 EXV36-17：玩家结账台
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   V36 把玩家「欠自己的事」拆成了好几本簿子：待验的假说、没去问的未知、没说出口的话、
 *   已经过期的期限、悬着的沉默、押出去还没结的注。分开看都对，合起来才是那句
 *   「**我手上到底还压着几件事**」—— 此前没有任何一处能回答它。
 *   本引擎把这几处**读数**汇成一眼，不新增任何一条事实。
 *
 * ── 为什么是「读口」而不是「新账」──────────────────────────────
 *   它零 store 写、不注册顶层键，且**不自己数**：每一处都调对应引擎的公开读口
 *   （playerHypo.list / playerUnknowns.list / playerUnspoken.list / playerDeadline.overdue /
 *   playerSilence.list / playerStake.calibration）。若某一台缺席，就如实报 source-absent，
 *   而不是替它算一个 0 —— 「算不出来」与「算出来是 0」必须是两句话。
 *
 * ── 边界 ────────────────────────────────────────────────────────
 *   ① 零注入：不进 render/inject 的 SOURCES，不出 buildBlock。
 *   ② 零写：连状态都不改（过期的期限不会在这里被标成 missed —— 处置权在玩家）。
 *   ③ 调用期读别的引擎（不在装载期读），故本文件必须排在它们之后。
 *   ④ 不解读正文：只取各读口的 total / verdict。
 *
 * ── 归因码（面外，由专锁逐条咬住）──────────────────────────────
 *   disabled / source-absent
 *   注：本引擎不自己读 store，所以没有 store-threw —— 那是各读口自己的码。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.636.0';
  const LS_KEY = 'worldaxis_playerReckon_settings_v1';
  const DEF = { enabled: true, maxRows: 12 };
  const __REG = { key: LS_KEY, def: DEF, module: 'playerReckon', bounds: { maxRows: [4, 40] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const __stat = { reads: 0, refused: 0, faults: 0, lastReason: '', missing: [] };

  function fault(kind, e) {
    __stat.faults += 1;
    __stat.lastReason = kind;
    try { if (WA.log) WA.log('warn', 'playerReckon:' + kind, e); } catch (e2) { /* 日志缺席不影响结论 */ }
  }
  function settings() {
    const raw = WA.settingsBus ? (WA.settingsBus.read(__REG) || {}) : {};
    return WA.settingsBus
      ? WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw))
      : Object.assign({}, DEF, raw);
  }
  function saveSettings(next) {
    const v = Object.assign({}, settings(), next || {});
    if (!WA.settingsBus) return v;
    return WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, v));
  }

  /**
   * 一处读数：调得到就取 total，调不到就如实记 source-absent。
   *   绝不把「引擎没装载」写成 0 —— 那会让玩家以为事情已经了了。
   */
  function one(key, label, hint, fn) {
    try {
      if (typeof fn !== 'function') {
        __stat.missing.push(key);
        return { key: key, label: label, hint: hint, ok: false, reason: 'source-absent', count: 0 };
      }
      const r = fn() || {};
      if (r.ok === false) return { key: key, label: label, hint: hint, ok: false, reason: String(r.reason || 'unknown'), count: 0 };
      return { key: key, label: label, hint: hint, ok: true, count: Number(r.total) || 0 };
    } catch (e) {
      fault('probe', e);
      __stat.missing.push(key);
      return { key: key, label: label, hint: hint, ok: false, reason: 'probe-threw', count: 0 };
    }
  }
  function fnOf(ns, name) {
    const m = WA[ns];
    return (m && typeof m[name] === 'function') ? function () { return m[name](); } : null;
  }
  function listArgs(ns, opt) {
    const m = WA[ns];
    return (m && typeof m.list === 'function') ? function () { return m.list(opt); } : null;
  }

  /**
   * 结账：逐处读数 + 合计。
   * @returns {{ok:boolean, items?:Array, total?:number, missing?:string[], stakes?:Object, text?:string}}
   */
  function reckoning() {
    const items = [];
    items.push(one('hypo', '待验的假说', '拼出来了还没验', listArgs('playerHypo', { status: 'open' })));
    items.push(one('unknowns', '没去问的未知', '你承认自己不懂、但还没开口', listArgs('playerUnknowns', { asked: false })));
    items.push(one('unspoken', '没说出口的话', '当时咽回去了，现在还在', listArgs('playerUnspoken', { said: false })));
    items.push(one('deadline', '过期的期限', '你说过要在那之前办完', fnOf('playerDeadline', 'overdue')));
    items.push(one('silence', '悬着的沉默', '你欠某个人一个回应', listArgs('playerSilence', { settled: false })));
    items.push(one('twoTell', '等验的两种说法', '同一件事听到的说法不一样', listArgs('playerTwoTell', { status: 'open' })));
    items.push(one('echo', '留着再想的话', '标记过要回看，还没回看', listArgs('playerEcho', { read: false })));

    let stakes = null;
    try {
      const m = WA.playerStake;
      if (m && typeof m.calibration === 'function') stakes = m.calibration();
      else __stat.missing.push('stake');
    } catch (e) { fault('stake', e); __stat.missing.push('stake'); }

    const total = items.reduce(function (a, x) { return a + (x.ok ? x.count : 0); }, 0);
    const bits = items.filter(function (x) { return x.ok && x.count > 0; })
      .map(function (x) { return x.label + ' ' + x.count; });
    const missing = items.filter(function (x) { return x.ok === false; }).map(function (x) { return x.label; });
    const text = (total === 0 ? '手上没有压着的事' : ('你手上压着 ' + total + ' 件事：' + bits.join('、')))
      + (stakes && stakes.decided ? ('；押注校准：' + stakes.verdict + '（说 ' + stakes.avgConf + ' 成，成 ' + stakes.rate + '%）') : '')
      + (missing.length ? ('；读不到：' + missing.join('、')) : '');
    return { ok: true, items: items, total: total, missing: missing, stakes: stakes, text: text };
  }

  function view() {
    const cfg = settings();
    if (!cfg.enabled) {
      __stat.refused += 1;
      __stat.lastReason = 'disabled';
      return { ok: false, reason: 'disabled', enabled: false, items: [], total: 0, text: '结账台读不出来（disabled）' };
    }
    __stat.reads += 1;
    const r = reckoning();
    return { ok: true, enabled: true, items: r.items, total: r.total, missing: r.missing, stakes: r.stakes, text: r.text };
  }

  WA.playerReckon = {
    getSettings: settings, setSettings: saveSettings,
    reckoning: reckoning, view: view,
    stat: function () { return Object.assign({}, __stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/player-reckon.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/player-reckon 已加载（' + VERSION + '）');
})();
