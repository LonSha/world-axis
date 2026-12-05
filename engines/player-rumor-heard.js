/**
 * WorldAxis engines/player-rumor-heard.js (v2.630.0) — V35 玩家面 EXV35-12：玩家耳报簿
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   玩家听过哪条传闻、是谁说的、自己信不信 —— 这份收条没有落点。
 *   这条**刻意不存传闻正文**：正文的唯一真源仍在世界侧传闻账里，这里只存引用 id 与玩家的判断，
 *   所以它不是第二真源，而是一张「我听过 / 我不信」的收条。
 *
 * ── 为什么它可以是「新真源」而其它玩家面不行 ──────────────────────
 *   这本簿子的内容**不存在于任何既有引擎**（它是玩家私有的记录，世界侧没有副本），
 *   因此这里建 `playerRumorHeard` 顶层键不是「第二真源」，而是**唯一真源**。
 *   与之相对：赠礼/承诺/信任这些动作的世界侧真源早已存在（family / customLax / trustRepair），
 *   那些玩家面必须调它们的写口，不许自带账本 —— 本文件不做那类事。
 *
 * ── 机制（五个口，全引擎统一）──────────────────────────────────
 *   add(fields)      追加一条（id 由 WA.rand.id 生成；满则按 at 挤出最旧）
 *   update(id, patch) 只改白名单字段（不改 id / at / round）；不存在 ⇒ no-such-heard
 *   remove(id)       删一条；不存在 ⇒ 同上
 *   list(opt)        按 verdict / who 过滤，按 at 倒序
 *   view(opt)        面板读数：总数 + 最近三条 + 一句人话
 *
 * ── 边界 ────────────────────────────────────────────────────────
 *   ① 零注入：不进 render/inject 的 SOURCES，不出 buildBlock（首版不偷跑注入契约）。
 *   ② 零跨引擎写：只写 `d[STORE_KEY]`，不碰任何既有键；轮号只**读** evolution.roundOf。
 *   ③ 不做语义解析：文本原样存（只裁空白与长度）。
 *   ④ store 缺席时落进程态影子账并如实报 store-absent（不假装写成功）。
 *   ⑤ update 只认白名单字段：未知键**忽略并计数**（ignored++），不静默落库。
 *
 * ── 拒收/归因码（面外，由专锁逐条咬住）──────────────────────────
 *   disabled / empty-text / too-long / bad-field / store-absent / tx-refused / store-threw /
 *   no-such-heard / shape-bad
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.632.0';
  const LS_KEY = 'worldaxis_playerRumorHeard_settings_v1';
  const DEF = { enabled: true, maxRows: 60, maxText: 200 };
  const __REG = { key: LS_KEY, def: DEF, module: 'playerRumorHeard', bounds: { maxRows: [8, 200], maxText: [40, 400] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const STORE_KEY = 'playerRumorHeard';
  const RID_MAX = 40;
  const WHO_MAX = 24;
  const VERDICTS = { true: 1, false: 1, unsure: 1 };
  let __shadow = [];
  const __stat = { added: 0, updated: 0, removed: 0, refused: 0, evicted: 0, ignored: 0, faults: 0, lastReason: '' };

  function fault(kind, e) {
    __stat.faults += 1;
    __stat.lastReason = kind;
    try { if (WA.log) WA.log('warn', 'playerRumorHeard:' + kind, e); } catch (e2) { /* 日志缺席不影响结论 */ }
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
    try { if (WA.rand && typeof WA.rand.id === 'function') return String(WA.rand.id('heard')); }
    catch (e) { fault('id', e); }
    return 'heard' + String(atNow()) + '_' + String(__stat.added + 1);
  }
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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'player:heard');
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
    rumorId: function (v) { return clip(v, RID_MAX); },
    verdict: function (v) { const s = clip(v, 8); return VERDICTS[s] ? s : 'unsure'; },
    who: function (v) { return clip(v, WHO_MAX); },
  };

  /**
   * 追加一条。
   * @returns {{ok:boolean, reason?:string, id?:string, total?:number, evicted?:number, ignored?:number}}
   */
  function add(fields) {
    const cfg = settings();
    if (!cfg.enabled) return fail('disabled');
    const f = fields || {};
    const text = clip(f.text, cfg.maxText + 1);
    if (!text) return fail('empty-text');
    if (text.length > cfg.maxText) return fail('too-long');
    const r = readAll();
    if (r.ok === false) return fail('store-threw');
    if (!r.shapeOk) return fail('shape-bad');
    const row = { id: newId(), at: atNow(), round: roundNow() };
    let ignored = 0;
    Object.keys(f).forEach(function (k) {
      const d = FIELDS[k];
      if (!d) { ignored += 1; return; }
      row[k] = d(f[k]);
    });
    row.text = text;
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

  /** 只改白名单字段；不存在 ⇒ no-such-heard（不静默成功）。 */
  function update(id, patch) {
    const cfg = settings();
    if (!cfg.enabled) return fail('disabled');
    const key = clip(id, 40);
    const p = patch || {};
    const keys = Object.keys(p);
    if (!key) return fail('no-such-heard');
    if (!keys.length) return fail('bad-field');
    if (!keys.every(function (k) { return !!FIELDS[k]; })) return fail('bad-field');
    const r = readAll();
    if (r.ok === false) return fail('store-threw');
    if (!r.shapeOk) return fail('shape-bad');
    let hit = false;
    const rows = r.rows.map(function (x) {
      if (String(x && x.id) !== key) return x;
      hit = true;
      const next = Object.assign({}, x);
      keys.forEach(function (k) { next[k] = FIELDS[k](p[k]); });
      return next;
    });
    if (!hit) return fail('no-such-heard');
    const w = writeAll(rows);
    if (w.ok === false) { __stat.lastReason = w.reason; return { ok: false, reason: w.reason, error: w.error }; }
    __stat.updated += 1;
    return { ok: true, total: rows.length };
  }

  function remove(id) {
    const cfg = settings();
    if (!cfg.enabled) return fail('disabled');
    const key = clip(id, 40);
    if (!key) return fail('no-such-heard');
    const r = readAll();
    if (r.ok === false) return fail('store-threw');
    if (!r.shapeOk) return fail('shape-bad');
    const rows = r.rows.filter(function (x) { return String(x && x.id) !== key; });
    if (rows.length === r.rows.length) return fail('no-such-heard');
    const w = writeAll(rows);
    if (w.ok === false) { __stat.lastReason = w.reason; return { ok: false, reason: w.reason, error: w.error }; }
    __stat.removed += 1;
    return { ok: true, total: rows.length };
  }

  /**
   * 查：按 verdict / who 精确过滤（不做模糊匹配 —— 「像」由玩家自己判断）。
   */
  function list(opt) {
    const cfg = settings();
    const o = opt || {};
    if (!cfg.enabled) return { ok: false, reason: 'disabled', rows: [], total: 0 };
    const r = readAll();
    if (r.ok === false) return { ok: false, reason: r.reason || 'store-threw', rows: [], total: 0 };
    let rows = r.rows.slice();
    if (o.verdict) rows = rows.filter(function (x) { return clip(x && x.verdict, 8) === clip(o.verdict, 8); });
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
      return { ok: false, reason: l.reason, enabled: cfg.enabled, total: 0, rows: [], text: '玩家耳报簿读不出来（' + (l.reason || '?') + '）' };
    }
    const text = l.total === 0 ? '还没听说过什么：市井的事总要有人先讲给你听'
      : '已记 ' + l.total + ' 条（verdict 只三种：true / false / unsure）' + (l.shapeOk === false ? '（账形状异常：旧档可能被手改过）' : '');
    return { ok: true, enabled: cfg.enabled, total: l.total, rows: l.rows, shapeOk: l.shapeOk !== false, text: text };
  }

  WA.playerRumorHeard = {
    getSettings: settings, setSettings: saveSettings,
    add: add, update: update, remove: remove, list: list, view: view,
    stat: function () { return Object.assign({}, __stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/player-rumor-heard.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/player-rumor-heard 已加载（' + VERSION + '）');

  // v2.623.0（玩家面写入控件）：本簿子自己的那一行控件由**本文件**自报。
  //   删这本簿子 = 删本文件 + index.js 里它那一行 ⇒ 控件自动消失，控件模块不用改一个字。
  if (WA.playerEntryForms && typeof WA.playerEntryForms.slot === 'function') {
    WA.playerEntryForms.slot({
      ns: 'playerRumorHeard', label: '耳报', ph: '从别人嘴里听来的话',
      add: function (p) { return WA.playerRumorHeard.add(p); }
    });
  }
})();
