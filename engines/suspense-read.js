/**
 * WorldAxis engines/suspense-read.js (v2.651.0) — EXV38-14 未爆的雷
 *
 * ── 它治什么（缺口，开工前现场读数）────────────────────────────────
 *   本仓「埋了线、还没回收」这件事有三处账，**没有一处把它摊成一张玩家能看的表**：
 *     · `suspense-ledger`（v2.417.0）有 `view({status:'open'})`（悬着的全部）与
 *       `overdue({at})`（该催的，已按 overdue 排序）—— **它是唯一有完整读面的**，
 *       但它是「悬念簿」，口径是「谁立的、什么事、什么凭据」，不含伏笔；
 *     · `foreshadow`（v2.135.0）的 `check(now)` **只报过期未推进的行**
 *       （`isStaleAt` 过了 `staleMs` 的那批），而 `stat()` 只给三桶计数
 *       （active / resolved / closed / stale / byStatus）——**「全部在途伏笔」没有列表出口**；
 *     · `foreshadow-germination`（v2.310.0）**只有 `germinate` 一个写口、零读口**，
 *       它写进 `d.activeCrises`（已引爆的）。
 *   所以玩家问「哪些线埋了还没回收」时，答案散在三个口径不同的地方，且其中两个只给计数。
 *   本台不重算任何一条线的生命周期，只把三处读面**按逾期程度排到一张表上**，并把
 *   「哪些源只给计数、给不了明细」逐个点名 —— 缺席与「没有」不许长得一样。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `read({at})` → `{ planted[], overdue[], stale[], crises[], due, counts, sources[], absent[] }`。
 *   `planted` 是悬念簿里**悬着的全部**；`overdue` 是它自己 `overdue()` 判定的那批（原序）；
 *   `stale` 是伏笔侧**过期未推进**的那批（owner 只给这批）；`crises` 是已引爆的危机。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   1 **只读**：零 `store.transact`、零 owner 写口。本台不核销、不催、不引爆。
 *   2 **不给伏笔编列表**：`foreshadow` 没有「全部在途」的读口，本台就不假造一张全表 ——
 *      `stale` 的名字就叫 stale，`absent` 里明写「foreshadow 只说 expiring 的那批，
 *      未过期的不在列表里」。
 *   3 **不猜故事时刻**：`at` 没给时，逾期判定如实缺席（`due: null`），不按 0 算
 *      （按 0 算等于宣布「没有任何一条逾期」）。
 *   4 **单独成条**：已引爆的危机与「还没爆的线」**分两个数组**，不合并 —— 一个是过去，
 *      一个是将来，混在一起排序会把「已经炸了」读成「快要炸」。
 *   5 不脱敏、不改写：`what` / `who` 原样透传 owner 的文本（本台不做二次截断）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.651.0';
  const LS_KEY = 'worldaxis_suspenseread_settings_v1';
  const DEF = { enabled: true, maxRows: 40 };
  const __REG = { key: LS_KEY, def: DEF, module: 'suspenseRead', bounds: { maxRows: [4, 128] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  let SHADOW = null;

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF, SHADOW || {});
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
  }
  function saveSettings(next) {
    if (!WA.settingsBus) { SHADOW = Object.assign({}, settings(), next || {}); return { ok: true }; }
    return WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, Object.assign({}, settings(), next || {})));
  }

  const stat = { reads: 0, refusals: 0, lastReason: '', faults: {} };
  function fault(k, e) { stat.faults[k] = (stat.faults[k] || 0) + 1; }
  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : null; }
  function trim(arr, max) { return arr.length > max ? arr.slice(0, max) : arr; }

  /** 悬念簿：悬着的全部 + 该催的那批。 */
  function fromSuspense(at, cap, out) {
    const SL = WA.suspenseLedger;
    if (!SL || typeof SL.view !== 'function') { out.absent.push('suspense-ledger：未装载（悬念簿缺席，本台不拿空表冒充「一条都没有」）'); return; }
    let v = null;
    try { v = SL.view({ status: 'open' }); } catch (e) { fault('suspense-view', e); }
    if (!v || v.ok !== true || !Array.isArray(v.rows)) {
      out.absent.push('suspense-ledger.view：拒读（' + String((v && (v.reason || v.hint)) || 'unknown') + '）');
      return;
    }
    out.sources.push('suspenseLedger.view');
    out.planted = trim(v.rows.map(function (r) {
      return { id: String(r.id || ''), who: String(r.who || ''), what: String(r.what || ''),
        kind: String(r.kind || ''), dueAt: (num(r.dueAt) === null ? null : num(r.dueAt)),
        openedAt: (num(r.openedAt) === null ? null : num(r.openedAt)), source: 'suspense-ledger' };
    }), cap);

    if (typeof SL.overdue !== 'function') { out.absent.push('suspense-ledger.overdue：不可用'); return; }
    let od = null;
    try { od = SL.overdue({ at: at }); } catch (e) { fault('suspense-overdue', e); }
    if (!od || od.ok !== true || !Array.isArray(od.rows)) {
      out.due = null;
      out.absent.push('suspense-ledger.overdue：' + String((od && (od.hint || od.reason)) || 'unknown') +
        '（未判定 ≠ 没有逾期）');
      return;
    }
    out.sources.push('suspenseLedger.overdue');
    out.due = Math.max(0, Math.floor(Number(od.overdueCount) || 0));
    out.overdue = trim(od.rows.filter(function (r) { return r && r.overdue === true; }).map(function (r) {
      return { id: String(r.id || ''), who: String(r.who || ''), what: String(r.what || ''),
        kind: String(r.kind || ''), dueAt: (num(r.dueAt) === null ? null : num(r.dueAt)),
        overdueBy: Math.max(0, Number(r.overdueBy) || 0), source: 'suspense-ledger' };
    }), cap);
  }

  /** 伏笔侧：owner 只报「过期未推进」那批 —— 名字就叫 stale，不冒充全表。 */
  function fromForeshadow(at, cap, out) {
    const FS = WA.foreshadow;
    if (!FS || typeof FS.check !== 'function') { out.absent.push('foreshadow：未装载（伏笔账缺席）'); return; }
    let c = null;
    try { c = FS.check(at); } catch (e) { fault('foreshadow-check', e); }
    if (!c || c.ok !== true || !Array.isArray(c.rows)) {
      out.absent.push('foreshadow.check：拒读（' + String((c && (c.reason || c.hint)) || 'unknown') + '）');
      return;
    }
    out.sources.push('foreshadow.check');
    out.stale = trim(c.rows.map(function (r) {
      return { id: String(r.id || ''), what: String(r.content || ''), status: String(r.status || ''),
        at: (num(r.at) === null ? null : num(r.at)), staleBy: Number(r.staleBy), source: 'foreshadow' };
    }), cap);
    out.absent.push('foreshadow：只有 check 口（只报过期未推进的那批）—— 未过期的在途伏笔不在任何列表里，'
      + '本台不给它编一张全表');
    if (FS.stat && typeof FS.stat === 'function') {
      let s = null;
      try { s = FS.stat(); } catch (e) { fault('foreshadow-stat', e); }
      if (s && typeof s === 'object') {
        out.sources.push('foreshadow.stat');
        out.counts.foreshadowActive = Math.max(0, Math.floor(Number(s.active) || 0));
        out.counts.foreshadowTotal = Math.max(0, Math.floor(Number(s.total) || 0));
      }
    }
  }

  /** 已引爆的危机：owner 只有写口，容器在 store 上（如实标注读的是它写的那个容器）。 */
  function fromCrises(cap, out) {
    let d = null;
    try { d = (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : null; } catch (e) { fault('store-get', e); }
    if (!d) { out.absent.push('store：读不到（已引爆危机无从读起）'); return; }
    if (!Array.isArray(d.activeCrises)) {
      out.absent.push('activeCrises：容器不在（foreshadow-germination 从未引爆过 —— 这是「没爆过」，不是「没有读口」）');
      return;
    }
    out.sources.push('store.activeCrises');
    out.crises = trim(d.activeCrises.map(function (c) {
      return { id: String((c && (c.crisisId || c.seedId)) || ''), who: String((c && c.targetActor) || ''),
        what: String((c && c.narrativePrompt) || ''), severity: Number((c && c.severity) || 0),
        at: (num(c && c.eruptedAt) === null ? null : num(c.eruptedAt)), source: 'foreshadow-germination' };
    }), cap);
  }

  function read(opt) {
    const cfg = settings();
    if (!cfg.enabled) { stat.refusals++; stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const o = opt && typeof opt === 'object' ? opt : {};
    const at = num(o.at);
    const cap = Math.max(1, Math.floor(cfg.maxRows));
    const out = { sources: [], absent: [], planted: [], overdue: [], stale: [], crises: [],
      due: null, counts: { planted: 0, overdue: 0, stale: 0, crises: 0 } };
    fromSuspense(at, cap, out);
    fromForeshadow(at, cap, out);
    fromCrises(cap, out);
    out.counts.planted = out.planted.length;
    out.counts.overdue = out.overdue.length;
    out.counts.stale = out.stale.length;
    out.counts.crises = out.crises.length;
    stat.reads++;
    stat.lastReason = 'ok';
    const dueTxt = out.due === null ? '逾期判不了（缺故事时刻）' : ('该催 ' + out.due + ' 条');
    return { ok: true, at: at, due: out.due,
      planted: out.planted, overdue: out.overdue, stale: out.stale, crises: out.crises,
      counts: out.counts, sources: out.sources, absent: out.absent,
      text: '埋着没回收：悬念 ' + out.counts.planted + ' 条 · ' + dueTxt +
        ' · 伏笔过期 ' + out.counts.stale + ' 条 · 已引爆 ' + out.counts.crises + ' 条' };
  }

  function view() {
    const cfg = settings();
    return { enabled: !!cfg.enabled, maxRows: cfg.maxRows, stat: Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }) };
  }
  function statView() { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  function reset() {
    stat.reads = 0; stat.refusals = 0; stat.lastReason = ''; stat.faults = {};
    return { ok: true };
  }

  WA.suspenseRead = {
    VERSION: VERSION,
    read: read, view: view,
    getSettings: settings, setSettings: saveSettings,
    stat: statView, reset: reset
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/suspense-read.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/suspense-read 已加载（' + VERSION + '）');
})();