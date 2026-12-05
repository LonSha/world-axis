/**
 * WorldAxis engines/player-echo.js (v2.630.0) — V36 玩家面 EXV36-14：玩家复读簿
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   有些话要过一阵子再回看：「他当时说那句话的样子」当场不觉得，事后才知道重要。
 *   世界侧的 reading/bookmark 是给**文本**做书签的；玩家侧「我以后要再想一遍的那一条」
 *   没有落点 —— 而这正是玩家把一手戏嚼出味道的方式。
 *
 * ── 为什么它配得上一个顶层键（唯一真源，不是第二真源）──────────────
 *   这本簿子的内容**不存在于任何既有引擎**：它是玩家私有、世界侧没有副本的记录。
 *   因此这里建 `playerEcho` 顶层键不是「第二真源」，而是**唯一真源**。
 *   与之相对：赠礼/承诺/信任/物价这些动作的世界侧真源早已存在，那些玩家面必须调
 *   它们的写口、不许自带账本 —— 本文件不做那类事。
 *
 * ── 机制（五个口，与 V35 十七台同形）──────────────────────────────
 *   add(fields)       追加一条（id 由 WA.rand.id 生成；满则按 at 挤出最旧并计 evicted）
 *   update(id, patch) 只改白名单字段（含正文 text）；不存在 ⇒ no-such-echo
 *   remove(id)        删一条；不存在 ⇒ no-such-echo（不静默成功）
 *   list(opt)         按 about / who / read 过滤，按 at 倒序
 *   view(opt)         面板读数：总数 + 最近三条 + 一句人话
 *   *   这条只回答「我以后要再想什么」，不回答「那是什么意思」。
 *
 * ── 边界 ────────────────────────────────────────────────────────
 *   ① 零注入：不进 render/inject 的 SOURCES，不出 buildBlock（首版不偷跑注入契约）。
 *   ② 零跨引擎写：只写 `d[STORE_KEY]`，不碰任何既有键；轮号只**读** evolution.roundOf。
 *   ③ 不做语义解析：文本原样存（只裁空白与长度）；不自动提取人名/地点/真假。
 *   ④ store 缺席时落进程态影子账并如实报 store-absent（不假装写成功）。
 *   ⑤ add 遇未知键**忽略并计数**（ignored++）；update 遇未知键**整体拒收**（bad-field）
 *      —— 同形不同严：追加是宽进，改旧账是严进。
 *
 * ── 拒收/归因码（面外，由专锁逐条咬住）──────────────────────────
 *   disabled / empty-text / too-long / bad-field / store-absent / tx-refused / store-threw /
 *   no-such-echo / shape-bad
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.645.0';
  const LS_KEY = 'worldaxis_playerEcho_settings_v1';
  const DEF = { enabled: true, maxRows: 30, maxText: 200 };
  const __REG = { key: LS_KEY, def: DEF, module: 'playerEcho', bounds: { maxRows: [8, 200], maxText: [40, 400] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const STORE_KEY = 'playerEcho';
  const ABOUT_MAX = 24;
  const WHO_MAX = 24;
  let __shadow = [];
  const __stat = { added: 0, updated: 0, removed: 0, refused: 0, evicted: 0, ignored: 0, faults: 0, lastReason: '' };

  function fault(kind, e) {
    __stat.faults += 1;
    __stat.lastReason = kind;
    try { if (WA.log) WA.log('warn', 'playerEcho:' + kind, e); } catch (e2) { /* 日志缺席不影响结论 */ }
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
  function clip(v, cap) {
    return String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').trim().slice(0, cap);
  }
  /** 轮号只问单一真源（不读骨架顶层的 evolution.round —— 幽灵读点族）。 */
  function roundNow() {
    try {
      const s = (WA.store && typeof WA.store.get === 'function' ? WA.store.get() : null) || {};
      if (WA.evolution && typeof WA.evolution.roundOf === 'function') {
        return Number(WA.evolution.roundOf(s)) || 0;
      }
    } catch (e) { fault('round', e); }
    return 0;
  }
  function atNow() {
    try { return WA.clock ? WA.clock.wallNow() : Date.now(); }
    catch (e) { return Date.now(); }
  }
  function newId() {
    try { if (WA.rand && typeof WA.rand.id === 'function') return String(WA.rand.id('echo')); }
    catch (e) { fault('id', e); }
    return 'echo' + String(atNow()) + '_' + String(__stat.added + 1);
  }
  /** 读面：数组才是账；非数组（旧档污染）⇒ 如实 shapeOk:false，不冒充空账。 */
  function readAll() {
    try {
      const s = (WA.store && typeof WA.store.get === 'function' ? WA.store.get() : null) || {};
      const rows = s[STORE_KEY];
      if (Array.isArray(rows)) return { ok: true, rows: rows, shapeOk: true };
      if (rows !== undefined && rows !== null) return { ok: true, rows: [], shapeOk: false };
      return { ok: true, rows: __shadow.slice(), shapeOk: true, shadow: true };
    } catch (e) { fault('read', e); return { ok: false, rows: [], shapeOk: false, reason: 'store-threw' }; }
  }
  function writeAll(rows) {
    try {
      if (!WA.store || typeof WA.store.transact !== 'function') { __shadow = rows; return { ok: false, reason: 'store-absent' }; }
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'player:echo');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused', error: String(tx.reason || '') };
      return { ok: true };
    } catch (e) { fault('write', e); __shadow = rows; return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) }; }
  }
  function fail(reason) {
    __stat.refused += 1;
    __stat.lastReason = reason;
    return { ok: false, reason: reason };
  }

  /** 白名单字段（add 与 update 共用一份；未知键不落库）。 */
  const FIELDS = {
    about: function (v) { return clip(v, ABOUT_MAX); },
    who: function (v) { return clip(v, WHO_MAX); },
    read: function (v) { return v === true; }, 
  };


  /**
   * 追加一条。
   * @returns {{ok:boolean, reason?:string, id?:string, total?:number, evicted?:number, ignored?:number}}
   */
  function add(fields) {
    const cfg = settings();
    if (!cfg.enabled) return fail('disabled');
    const f = (typeof fields === 'string') ? { text: fields } : (fields || {});
    const text = clip(f.text, cfg.maxText + 1);
    if (!text) return fail('empty-text');
    if (text.length > cfg.maxText) return fail('too-long');
    const r = readAll();
    if (r.ok === false) return fail('store-threw');
    if (!r.shapeOk) return fail('shape-bad');
    const row = { id: newId(), text: text, at: atNow(), round: roundNow() };
    let ignored = 0;
    Object.keys(f).forEach(function (k) {
      if (k === 'text') return;
      const d = FIELDS[k];
      if (!d) { ignored += 1; return; }
      row[k] = d(f[k]);
    });

    let rows = r.rows.concat([row]);
    let evicted = 0;
    while (rows.length > cfg.maxRows) { rows = rows.slice(1); evicted += 1; }
    const w = writeAll(rows);
    if (w.ok === false) { __stat.lastReason = w.reason; return { ok: false, reason: w.reason, error: w.error }; }
    __stat.added += 1;
    __stat.evicted += evicted;
    __stat.ignored += ignored;
    return { ok: true, id: row.id, total: rows.length, evicted: evicted, ignored: ignored };
  }

  /** 只改白名单字段（含正文）；不存在 ⇒ no-such-echo（不静默成功）。 */
  function update(id, patch) {
    const cfg = settings();
    if (!cfg.enabled) return fail('disabled');
    const key = clip(id, 40);
    const p = patch || {};
    const keys = Object.keys(p);
    if (!key) return fail('no-such-echo');
    if (!keys.length) return fail('bad-field');
    const wantText = keys.indexOf('text') >= 0;
    const rest = keys.filter(function (k) { return k !== 'text'; });
    if (!rest.every(function (k) { return !!FIELDS[k]; })) return fail('bad-field');
    let body = null;
    if (wantText) {
      body = clip(p.text, cfg.maxText + 1);
      if (!body) return fail('empty-text');
      if (body.length > cfg.maxText) return fail('too-long');
    }
    const r = readAll();
    if (r.ok === false) return fail('store-threw');
    if (!r.shapeOk) return fail('shape-bad');
    let hit = false;
    const rows = r.rows.map(function (x) {
      if (String(x && x.id) !== key) return x;
      hit = true;
      const next = Object.assign({}, x);
      rest.forEach(function (k) { next[k] = FIELDS[k](p[k]); });
      if (wantText) next.text = body;
      return next;
    });
    if (!hit) return fail('no-such-echo');
    const w = writeAll(rows);
    if (w.ok === false) { __stat.lastReason = w.reason; return { ok: false, reason: w.reason, error: w.error }; }
    __stat.updated += 1;
    return { ok: true, total: rows.length };
  }

  /** 删一条。不存在 ⇒ no-such-echo（不静默成功）。 */
  function remove(id) {
    const cfg = settings();
    if (!cfg.enabled) return fail('disabled');
    const key = clip(id, 40);
    if (!key) return fail('no-such-echo');
    const r = readAll();
    if (r.ok === false) return fail('store-threw');
    if (!r.shapeOk) return fail('shape-bad');
    const rows = r.rows.filter(function (x) { return String(x && x.id) !== key; });
    if (rows.length === r.rows.length) return fail('no-such-echo');
    const w = writeAll(rows);
    if (w.ok === false) { __stat.lastReason = w.reason; return { ok: false, reason: w.reason, error: w.error }; }
    __stat.removed += 1;
    return { ok: true, total: rows.length };
  }

  /**
   * 查：按 about / who / read 精确过滤（不做模糊匹配 —— 「像」由玩家自己判断）。
   */
  function list(opt) {
    const cfg = settings();
    const o = opt || {};
    if (!cfg.enabled) return { ok: false, reason: 'disabled', rows: [], total: 0 };
    const r = readAll();
    if (r.ok === false) return { ok: false, reason: r.reason || 'store-threw', rows: [], total: 0 };
    let rows = r.rows.slice();
    if (o.about) rows = rows.filter(function (x) { return clip(x && x.about, ABOUT_MAX) === clip(o.about, ABOUT_MAX); });
    if (o.who) rows = rows.filter(function (x) { return clip(x && x.who, WHO_MAX) === clip(o.who, WHO_MAX); });
    if (o.read !== undefined) rows = rows.filter(function (x) { return (x && x.read === true) === (o.read === true); });
    rows.sort(function (a, b) { return (Number(b && b.at) || 0) - (Number(a && a.at) || 0); });
    if (String(o.order || 'desc') === 'asc') rows.reverse();
    const cap = Math.max(1, Math.min(200, Number(o.limit) || 20));
    return { ok: true, rows: rows.slice(0, cap), total: rows.length, shapeOk: r.shapeOk };
  }

  /** 面板读数：总数 + 最近三条 + 一句人话。 */
  function view(opt) {
    const cfg = settings();
    const l = list(Object.assign({ limit: 3 }, opt || {}));
    if (l.ok === false) {
      return { ok: false, reason: l.reason, enabled: cfg.enabled, total: 0, rows: [], text: '玩家复读簿读不出来（' + (l.reason || '?') + '）' };
    }
    const text = l.total === 0 ? '没有留着要再想一遍的话'
      : '已记 ' + l.total + ' 条（想过了标 read，别删 —— 那是你在意的证据）' + (l.shapeOk === false ? '（账形状异常：旧档可能被手改过）' : '') + '';
    return { ok: true, enabled: cfg.enabled, total: l.total, rows: l.rows, shapeOk: l.shapeOk !== false, text: text };
  }

  WA.playerEcho = {
    getSettings: settings, setSettings: saveSettings,
    add: add, update: update, remove: remove, list: list, view: view,

    stat: function () { return Object.assign({}, __stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/player-echo.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/player-echo 已加载（' + VERSION + '）');

  // v2.623.0（玩家面写入控件）：本簿子自己的那一行控件由**本文件**自报。
  //   删这本簿子 = 删本文件 + index.js 里它那一行 ⇒ 控件自动消失，控件模块不用改一个字。
  if (WA.playerEntryForms && typeof WA.playerEntryForms.slot === 'function') {
    WA.playerEntryForms.slot({
      ns: 'playerEcho', label: '复读', ph: '同一件事对我说过几次',
      add: function (p) { return WA.playerEcho.add(p); }
    });
  }
})();
