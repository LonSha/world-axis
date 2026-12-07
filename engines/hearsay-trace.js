/**
 * WorldAxis engines/hearsay-trace.js (v2.651.0) — EXV38-05 传闻溯源（V38-B2）
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K1「读不到」：`hearsay-ledger` 有 `trace({id})`（对质时能落到「谁在哪一轮听谁说的」），
 *   但那**只能按版本 id 调**：玩家手上没有 id，只有「那件事」与「我听谁说的」。
 *   于是「这条消息是从哪来的、中间过了几个人、被谁改成了另一种说法」在玩家侧不存在 ——
 *   `ui/` 对 `hearsayLedger.trace` 的引用数为 0（现场：grep 全 ui/ 零命中）。
 *
 * ── 机制（一句说完）───────────────────────────────────────────────
 *   `hearsayTrace.trace({ eventRef, listener })` 是**只读派生口**：
 *   ① 从快照里找出「这件事、这个听者」最新的那一版（id 由它给出）；
 *   ② 调用 owner 的 `WA.hearsayLedger.trace({id})` 拿权威链（**不自己走链** ——
 *      链的规则只许有一份：缺环时 owner 会回 `chain-broken` 并指出断在哪一轮）；
 *   ③ 把链翻成「源头 → 经过谁 → 到你」，并逐跳比字，报出**失真**：
 *      `changed`（说法与源头不同的版本条数）与 `driftChars`（逐跳字数差之和）。
 *   零 transact、零落键、零缓存。
 *
 * ── 边界（写进头注，比断言更重要）────────────────────────────────
 *   ① **本模块不重写链规则**：链只认 owner 的 `trace()`；owner 缺席就如实点名
 *      `engines/hearsay-ledger.js`，绝不自己撸一遍「大概是他说的」。
 *   ② **不替玩家补环**：`chain-broken` 原样转发 + `brokenAt`（谁、第几轮），
 *      文案只说「断在这里」，不说「应该是某人」。
 *   ③ **失真不是判断对错**：只报「说法变了几个字 / 几个人变了」，
 *      不写「谁在撒谎」—— 那是 K3（V39 真评价）的事，本引擎不越界。
 *   ④ **unheard 与 missing 分开**：他没听说过这件事（`unheard`）与这条版本已经不在账上
 *      （`version-missing`）是两种处境，处置相反（去打听 vs 去补档）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};

  const VERSION = '2.651.0';
  const LS_KEY = 'worldaxis_hearsay_trace_settings_v1';
  const DEF = { enabled: true, maxHops: 8 };
  const __REG = { key: LS_KEY, def: DEF, module: 'hearsayTrace',
    bounds: { maxHops: [2, 12] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { traces: 0, broken: 0, unheard: 0, refused: 0, lastReason: '' };

  function snap() { return (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {}; }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 60); }
  function bare(name) { return clean(name, 40).replace(/^p_/, ''); }

  /** 快照里的传闻版本（只读；被推翻/被取代的不算「他现在还这么说」）。 */
  function versions() {
    const s = snap();
    const chron = Array.isArray(s.chronicle) ? s.chronicle : [];
    return chron.filter(function (x) {
      return x && x.kind === 'hearsay' && !x.overturned && !x.supersededAt;
    });
  }

  function latestOf(eventRef, listener) {
    const ev = clean(eventRef, 60);
    const who = clean(listener, 40);
    const hits = versions().filter(function (x) {
      if (ev && clean(x.eventRef, 60) !== ev) return false;
      if (who && bare(x.listener) !== bare(who)) return false;
      return true;
    });
    if (!hits.length) return null;
    hits.sort(function (a, b) { return (Number(b.round) || 0) - (Number(a.round) || 0); });
    return hits[0];
  }

  function contentOf(listener, round) {
    const who = bare(listener);
    const r = Number(round);
    const hits = versions().filter(function (x) {
      return bare(x.listener) === who && (!isFinite(r) || Number(x.round) === r);
    });
    if (!hits.length) return '';
    hits.sort(function (a, b) { return (Number(b.round) || 0) - (Number(a.round) || 0); });
    return clean(hits[0].content, 140);
  }

  /** 逐字差：位置比对 + 长度差。只报「差几个字」，不猜语义。 */
  function diffChars(a, b) {
    const x = String(a == null ? '' : a);
    const y = String(b == null ? '' : b);
    let n = 0;
    const min = Math.min(x.length, y.length);
    for (let i = 0; i < min; i++) if (x.charAt(i) !== y.charAt(i)) n++;
    return n + Math.abs(x.length - y.length);
  }

  function trace(opt) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const o = opt && typeof opt === 'object' ? opt : {};
    const ev = clean(o.eventRef, 60);
    const who = bare(o.listener || o.who);
    let id = clean(o.id, 40);

    if (!id) {
      if (!ev || !who) { stat.refused++; stat.lastReason = 'missing-fields'; return { ok: false, reason: 'missing-fields', need: ['eventRef', 'listener'] }; }
      const hit = latestOf(ev, who);
      if (!hit) { stat.unheard++; stat.lastReason = 'unheard'; return { ok: false, reason: 'unheard', eventRef: ev, listener: who }; }
      id = clean(hit.id, 40);
      if (!id) { stat.refused++; stat.lastReason = 'version-missing'; return { ok: false, reason: 'version-missing', eventRef: ev, listener: who }; }
    }

    // 链规则只认 owner：它不在场就点名，不自己撸。
    if (!WA.hearsayLedger || typeof WA.hearsayLedger.trace !== 'function') {
      stat.refused++; stat.lastReason = 'owner-absent';
      return { ok: false, reason: 'owner-absent', file: 'engines/hearsay-ledger.js' };
    }
    let raw = null;
    try { raw = WA.hearsayLedger.trace({ id: id }); }
    catch (e) { stat.refused++; stat.lastReason = 'owner-threw'; return { ok: false, reason: 'owner-threw', hint: (e && e.message) || 'unknown' }; }
    if (!raw || raw.ok === false) {
      stat.refused++; stat.lastReason = (raw && raw.reason) || 'version-missing';
      return { ok: false, reason: (raw && raw.reason) || 'version-missing', id: id };
    }

    const chain = Array.isArray(raw.chain) ? raw.chain : [];
    const capped = chain.slice(0, cfg.maxHops);
    const path = capped.map(function (c) {
      return {
        listener: bare(c.listener), from: bare(c.from) || '来路不明',
        round: (typeof c.round === 'number' && isFinite(c.round)) ? c.round : null,
        where: clean(c.where, 40), content: contentOf(c.listener, c.round)
      };
    });
    const root = path.length ? path[path.length - 1] : null;
    const rootText = root ? root.content : '';
    let changed = 0;
    let drift = 0;
    path.forEach(function (p) {
      const d = diffChars(p.content, rootText);
      p.drift = d;
      if (d > 0) { changed++; drift += d; }
    });

    stat.traces++;
    if (raw.reason === 'chain-broken') stat.broken++;
    const lines = path.map(function (p) {
      return '第 ' + (p.round === null ? '?' : p.round) + ' 轮，' + (p.where ? '在' + p.where + '，' : '')
        + p.listener + '听' + p.from + '说' + (p.drift ? '（比源头差 ' + p.drift + ' 字）' : '');
    });
    return {
      ok: true, enabled: true, id: id, eventRef: ev, listener: who,
      hops: path.length, path: path,
      root: root ? { listener: root.listener, round: root.round, where: root.where } : null,
      distortion: { changed: changed, driftChars: drift, hops: path.length },
      reason: raw.reason === 'chain-broken' ? 'chain-broken' : 'traced',
      brokenAt: raw.brokenAt || null,
      truncated: chain.length > capped.length,
      text: path.length
        ? ('「' + (ev || id) + '」：最早出自 ' + (root.listener || '不明') + '，传了 ' + (path.length - 1) + ' 跳'
           + (changed ? '；其中 ' + changed + ' 人的说法变了（合计差 ' + drift + ' 字）' : '；说法一路没变'))
        : '这条链上没有一环能读出来 —— 不是「没人说过」，是账上没有',
      lines: lines
    };
  }

  /** 账上到底有几条传闻：给页面做「先有得选才能查」。 */
  function list() {
    const seen = {};
    const out = [];
    versions().forEach(function (x) {
      const ev = clean(x.eventRef, 60);
      if (!ev) return;
      if (seen[ev]) { seen[ev].versions++; return; }
      seen[ev] = { eventRef: ev, versions: 1, listeners: [] };
      out.push(seen[ev]);
    });
    versions().forEach(function (x) {
      const ev = clean(x.eventRef, 60);
      if (!ev || !seen[ev]) return;
      const l = bare(x.listener);
      if (l && seen[ev].listeners.indexOf(l) < 0) seen[ev].listeners.push(l);
    });
    out.sort(function (a, b) { return b.versions - a.versions; });
    return out;
  }

  function view(opt) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refused++; stat.lastReason = 'disabled'; return { ok: true, enabled: false, reason: 'disabled', total: 0, text: '传闻溯源休眠（开关关着）', rows: [] }; }
    const o = opt && typeof opt === 'object' ? opt : {};
    if (o.eventRef && o.listener) return trace(o);
    if (!WA.hearsayLedger) {
      return { ok: true, enabled: true, total: 0, rows: [], absentOwners: ['hearsay-ledger'],
        text: '溯源读口缺席：hearsay-ledger 不在场（engines/hearsay-ledger.js）—— 这是接线缺口，不是「没人传话」' };
    }
    const rows = list();
    return {
      ok: true, enabled: true, total: rows.length, rows: rows,
      text: rows.length
        ? ('账上有 ' + rows.length + ' 件事在传（逐件可追）')
        : '账上还没有一件事在传 —— 先有人听说，才谈「这条是从哪来的」'
    };
  }

  function setSettings(patch) {
    if (!WA.settingsBus) return { ok: false, hint: 'settingsBus 不可用' };
    const merged = Object.assign({}, settings(), patch && typeof patch === 'object' ? patch : {});
    try { WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, merged)); }
    catch (e) { return { ok: false, hint: 'write-threw：' + (e && e.message ? e.message : '未知') }; }
    const back = settings();
    if (back.enabled !== merged.enabled) return { ok: false, hint: 'write-verify：写后回读不一致' };
    return { ok: true, settings: back };
  }

  function reset() { stat.traces = 0; stat.broken = 0; stat.unheard = 0; stat.refused = 0; stat.lastReason = ''; return { ok: true }; }

  WA.hearsayTrace = {
    version: VERSION,
    trace: trace,
    view: view,
    list: list,
    getSettings: settings,
    setSettings: setSettings,
    reset: reset,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/hearsay-trace.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/hearsay-trace 已加载（' + VERSION + '）');
  }
})();