/**
 * WorldAxis engines/player-note.js (v2.630.0) — V35 玩家面 EXV35-1：玩家手记
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   世界侧有海量记账（事件 / 传闻 / 线索 / 关系），但**玩家自己写下的那一句**没有落点：
 *   玩家想记「这个人是骗子」「三天后回来取货」「这里的水是咸的」，只能塞进聊天正文，
 *   下一轮就被上下文挤掉。本引擎给玩家一个**自己的簿子**：写、删、按地点/人物/标签查。
 *
 * ── 为什么它可以是「新真源」而其它玩家面不行 ──────────────────────
 *   手记的内容**不存在于任何既有引擎**（它本来就是玩家私有、无世界侧副本），
 *   因此这里建 `playerNote` 顶层键不是「第二真源」，而是**唯一真源**。
 *   与之相对：赠礼/承诺/信任这些动作的世界侧真源早已存在（family / customLax / trustRepair），
 *   那些玩家面必须调它们的写口，不许自带账本 —— 本文件不做那类事。
 *
 * ── 机制 ────────────────────────────────────────────────────────
 *   add(fields)      写一条（text 必填；place/who/tag 走白名单；满则按 at 挤出最旧，计入 evicted）
 *   update(id, patch) 只改白名单字段（text/place/who/tag）；不存在 ⇒ no-such-note
 *   remove(id)       删一条；不存在 ⇒ 如实 no-such-note（不静默成功）
 *   list(opt)        按 tag / place / who 过滤，按 at 倒序取前 limit 条
 *   view(opt)        面板读数：总数 + 最近三条 + 一句人话
 *
 * ── 边界 ────────────────────────────────────────────────────────
 *   ① 零注入（v2.623.0 首版）：不进 render/inject 的 SOURCES，不出 buildBlock。
 *      玩家的手记若要进正文，必须另立一条「玩家私有内容进注入」的契约（另批做，不偷跑）。
 *   ② 零跨引擎写：本文件只 `d[STORE_KEY]`，不碰任何既有键；轮号只**读** evolution.roundOf。
 *   ③ 不做语义解析：text 原样存（只裁空白与长度），不自动提取人名/地点 —— 猜错了比没有更糟。
 *   ④ store 缺席时落进程态影子账并**如实报** store-absent（不假装写成功）。
 *
 * ── 拒收/归因码（面外，由专锁逐条咬住）──────────────────────────
 *   disabled / empty-text / too-long / bad-field / store-absent / tx-refused / store-threw / no-such-note
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.635.0';
  const LS_KEY = 'worldaxis_player_note_settings_v1';
  const DEF = { enabled: true, maxRows: 80, maxText: 200 };
  const __REG = { key: LS_KEY, def: DEF, module: 'playerNote', bounds: { maxRows: [8, 200], maxText: [40, 400] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const STORE_KEY = 'playerNote';
  const TAG_MAX = 12;
  const PLACE_MAX = 20;
  const WHO_MAX = 20;

  let __shadow = { rows: [] };
  const __stat = { added: 0, updated: 0, removed: 0, refused: 0, evicted: 0, ignored: 0, faults: 0, lastReason: '' };

  function fault(kind, e) {
    __stat.faults += 1;
    __stat.lastReason = kind;
    try { if (WA.log) WA.log('warn', 'playerNote:' + kind, e); } catch (e2) { /* 日志缺席不影响结论 */ }
  }
  function settings() {
    const raw = WA.settingsBus ? (WA.settingsBus.read(__REG) || {}) : {};
    const out = WA.settingsBus
      ? WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw))
      : Object.assign({}, DEF, raw);
    return out;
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
    try {
      if (WA.rand && typeof WA.rand.id === 'function') return String(WA.rand.id('note'));
    } catch (e) { fault('id', e); }
    return 'n' + String(atNow()) + '_' + String(__stat.added + 1);
  }
  /** 读面：数组才是账；非数组（旧档污染）⇒ 如实 shapeOk:false，不冒充空账。 */
  function readAll() {
    try {
      const s = (WA.store && typeof WA.store.get === 'function' ? WA.store.get() : null) || {};
      const rows = s[STORE_KEY];
      if (Array.isArray(rows)) return { ok: true, rows: rows, shapeOk: true };
      if (rows !== undefined && rows !== null) return { ok: true, rows: [], shapeOk: false };
      return { ok: true, rows: __shadow.rows.slice(), shapeOk: true, shadow: true };
    } catch (e) { fault('read', e); return { ok: false, rows: [], shapeOk: false, reason: 'store-threw' }; }
  }
  function writeAll(rows) {
    try {
      if (!WA.store || typeof WA.store.transact !== 'function') {
        __shadow = { rows: rows };
        return { ok: false, reason: 'store-absent' };
      }
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'player:note');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused', error: String(tx.reason || '') };
      return { ok: true };
    } catch (e) {
      fault('write', e);
      __shadow = { rows: rows };
      return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) };
    }
  }
  function fail(reason) {
    __stat.refused += 1;
    __stat.lastReason = reason;
    return { ok: false, reason: reason };
  }

  /**
   * 白名单字段（add 与 update 共用一份）。
   *   add 遇到未知键**忽略并计数**（ignored）；update 遇到未知键**整体拒收**（bad-field）——
   *   同形不同严：追加是宽进，改旧账是严进。
   */
  const FIELDS = {
    place: function (v) { return clip(v, PLACE_MAX); },
    who: function (v) { return clip(v, WHO_MAX); },
    tag: function (v) { return clip(v, TAG_MAX); },
  };

  /**
   * 写一条手记。
   *   add({text, place, who, tag}) —— 与另外 17 台玩家簿记的 add(fields) 同形；
   *   同时兼容旧写法 add('正文')：字符串入参视作 { text }。
   * @returns {{ok:boolean, reason?:string, id?:string, total?:number, evicted?:number, ignored?:number}}
   */
  function add(fields) {
    const cfg = settings();
    if (!cfg.enabled) return fail('disabled');
    const f = (typeof fields === 'string') ? { text: fields } : (fields || {});
    const body = clip(f.text, cfg.maxText + 1);
    if (!body) return fail('empty-text');
    if (body.length > cfg.maxText) return fail('too-long');
    const r = readAll();
    if (r.ok === false) return fail('store-threw');
    if (!r.shapeOk) return fail('shape-bad');
    const row = { id: newId(), text: body };
    let ignored = 0;
    Object.keys(f).forEach(function (k) {
      const d = FIELDS[k];
      if (!d) { if (k !== 'text') ignored += 1; return; }
      row[k] = d(f[k]);
    });
    row.at = atNow();
    row.round = roundNow();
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

  /** 只改白名单字段（不改 id / at / round）；不存在 ⇒ no-such-note（不静默成功）。 */
  function update(id, patch) {
    const cfg = settings();
    if (!cfg.enabled) return fail('disabled');
    const key = clip(id, 40);
    const p = patch || {};
    const keys = Object.keys(p);
    if (!key) return fail('no-such-note');
    if (!keys.length) return fail('bad-field');
    const wantsText = keys.indexOf('text') >= 0;
    const rest = keys.filter(function (k) { return k !== 'text'; });
    if (!rest.every(function (k) { return !!FIELDS[k]; })) return fail('bad-field');
    let body = null;
    if (wantsText) {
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
      if (wantsText) next.text = body;
      return next;
    });
    if (!hit) return fail('no-such-note');
    const w = writeAll(rows);
    if (w.ok === false) { __stat.lastReason = w.reason; return { ok: false, reason: w.reason, error: w.error }; }
    __stat.updated += 1;
    return { ok: true, total: rows.length };
  }

  /** 删一条。不存在 ⇒ no-such-note（不静默成功）。 */
  function remove(id) {
    const cfg = settings();
    if (!cfg.enabled) return fail('disabled');
    const key = clip(id, 40);
    if (!key) return fail('no-such-note');
    const r = readAll();
    if (r.ok === false) return fail('store-threw');
    if (!r.shapeOk) return fail('shape-bad');
    const rows = r.rows.filter(function (x) { return String(x && x.id) !== key; });
    if (rows.length === r.rows.length) return fail('no-such-note');
    const w = writeAll(rows);
    if (w.ok === false) { __stat.lastReason = w.reason; return { ok: false, reason: w.reason, error: w.error }; }
    __stat.removed += 1;
    return { ok: true, total: rows.length };
  }

  /**
   * 查：按 tag / place / who 精确过滤（不做模糊匹配 —— 「像」由玩家自己判断）。
   * @param {{tag?:string, place?:string, who?:string, limit?:number, order?:'desc'|'asc'}} [opt]
   */
  function list(opt) {
    const cfg = settings();
    const o = opt || {};
    if (!cfg.enabled) return { ok: false, reason: 'disabled', rows: [], total: 0 };
    const r = readAll();
    if (r.ok === false) return { ok: false, reason: r.reason || 'store-threw', rows: [], total: 0 };
    let rows = r.rows.slice();
    if (o.tag) rows = rows.filter(function (x) { return clip(x && x.tag, TAG_MAX) === clip(o.tag, TAG_MAX); });
    if (o.place) rows = rows.filter(function (x) { return clip(x && x.place, PLACE_MAX) === clip(o.place, PLACE_MAX); });
    if (o.who) rows = rows.filter(function (x) { return clip(x && x.who, WHO_MAX) === clip(o.who, WHO_MAX); });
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
      return { ok: false, reason: l.reason, enabled: cfg.enabled, total: 0, rows: [], text: '手记读不出来（' + (l.reason || '?') + '）' };
    }
    const text = l.total === 0 ? '还没有手记：写下这一路你想记住的那句'
      : '已记 ' + l.total + ' 条' + (l.shapeOk === false ? '（账形状异常：旧档可能被手改过）' : '');
    return { ok: true, enabled: cfg.enabled, total: l.total, rows: l.rows, shapeOk: l.shapeOk !== false, text: text };
  }

  WA.playerNote = {
    getSettings: settings, setSettings: saveSettings,
    add: add, update: update, remove: remove, list: list, view: view,
    stat: function () { return Object.assign({}, __stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/player-note.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/player-note 已加载（' + VERSION + '）');

  // v2.623.0（玩家面写入控件）：本簿子自己的那一行控件由**本文件**自报。
  //   删这本簿子 = 删本文件 + index.js 里它那一行 ⇒ 控件自动消失，控件模块不用改一个字。
  if (WA.playerEntryForms && typeof WA.playerEntryForms.slot === 'function') {
    WA.playerEntryForms.slot({
      ns: 'playerNote', label: '手记', ph: '今天要记下的一件事',
      add: function (p) { return WA.playerNote.add(p); }
    });
  }
})();
