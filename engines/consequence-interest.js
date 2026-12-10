/**
 * WorldAxis engines/consequence-interest.js (v2.653.0) — EXV39-18 后果的息
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K3「世界不稀缺」的收口，也是整条轴线**最后一块**拼图：
 *   **同一个后果重复发生，它的分量会衰减 —— 这就是「后果的息」。**
 *   开工前实测：`consequenceInterest` 全仓 **0 命中**。
 *
 *   既有五台都在「后果本身」上工作：
 *     · `consequence-schedule` —— 选择**何时应验**（条件与到点）
 *     · `rx-stakes-ledger`     —— 文本里的**利害词密度**（写得有没有赌注）
 *     · `player-stake`         —— 玩家**押注**与校准
 *     · `cost-preview`         —— 行动**之前**的代价预估
 *     · `cost-guard`           —— 预算**守卫**
 *   它们管的是「会不会发生 / 花多少 / 写了没」。**没有一台管「已经发生过多少次」。**
 *
 *   而读者对后果的感受是有**累积利息**的：
 *     第一次：他心里一沉。
 *     第二次：他警觉了。
 *     第三次：他开始算作者还会不会再用。
 *     第五次：他笑了 —— 因为那已经成了「狼来了」。
 *   这不是读者无情，是**刺激的边际效用在递减**。作者若不知道，
 *   他会以为「我每次都在加码」，而读者那边早已清零。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `consequenceInterest.register({ key, base, label })` —— 登记一种后果（初始分量）
 *   `consequenceInterest.fire({ key, note })`            —— 它又发生了一次
 *   `consequenceInterest.read({ key })`                  —— 此刻**还剩多重**
 *   `consequenceInterest.tie({ from, to, why })`         —— 把两种后果**绑在一起**（并发时加倍）
 *
 *     每次 fire 后的**有效分量**按几何衰减：
 *        effective = base × decayRate ^ (times − 1)
 *     decayRate（默认 0.65）—— 每多一次，只剩 65%。
 *     **不许归零**：夹在 `minWeight`（默认 0.05）以上 ——
 *     第一次之后它永远还有一点点分量（否则「再也不痛」等于世界死了）。
 *     `tie()` 把两种后果绑定：被绑的那条每次 fire，绑定源也**同时 +1**（并发后果加倍厌倦）。
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时全部写口回 `disabled`。
 *   ② **零模型调用**：指数与乘法，逐字节可复现。
 *   ③ **不发明后果**：`label` 只是标签，本台**从不创造**情节或代价。
 *   ④ **不许归零**：effective 恒 ≥ minWeight（世界不会对任何事彻底麻木）。
 *   ⑤ **不许为负**：base 必须 > 0；fire 次数为正整数。
 *   ⑥ **绑定不许环**：`tie(a, b)` 后 `tie(b, a)` 拒收（`cycle`）—— 环会让计数爆炸。
 *   ⑦ **有界**：后果数 ≤ `maxKeys`；每种记录 ≤ `maxLogs`（FIFO）。
 *   ⑧ **空态分六种**：模块关着 / 没登记 / 还没发生 / 次数非正 / 基础分量非正 / 绑定成环。
 *   ⑨ **只写一个 store 键**（`consequenceInterest`），不碰 `consequenceSchedule` / `rxStakesLedger` / `playerStake`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `consequence-schedule` —— **何时**应验。
 *   · `rx-stakes-ledger`     —— 文本里**写没写**赌注。
 *   · `player-stake`         —— 玩家的**押注**。
 *   · 本台                   —— **已经用过几次**，以及分量如何衰减。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_consequence_interest_settings_v1';
  const STORE_KEY = 'consequenceInterest';

  const DEF = { enabled: false, decayRate: 0.65, minWeight: 0.05, maxKeys: 48, maxLogs: 16 };
  const __REG = { key: LS_KEY, def: DEF, module: 'consequenceInterest',
    bounds: { decayRate: [0.2, 0.95], minWeight: [0.01, 0.3], maxKeys: [4, 128], maxLogs: [4, 64] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { registers: 0, fires: 0, ties: 0, refused: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('consequence-interest'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 80); }
  function num(v, def) { const n = Number(v); return isFinite(n) ? n : def; }

  function readAll() {
    try {
      const s = (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {};
      const rows = s[STORE_KEY];
      if (Array.isArray(rows)) return { ok: true, rows: rows };
      if (rows == null) return { ok: true, rows: [] };
      return { ok: false, rows: [], reason: 'shape-bad' };
    } catch (e) { return { ok: false, rows: [], reason: 'store-threw' }; }
  }
  function writeAll(rows) {
    try {
      if (!WA.store || typeof WA.store.transact !== 'function') return { ok: false, reason: 'store-absent' };
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'consequence:interest');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }
  function findRow(rows, key) {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].key === key) return rows[i];
    return null;
  }

  /**
   * 有效分量：base × decayRate ^ (times − 1)，夹在 minWeight 以上。
   *   times = 0（还没发生）⇒ 等于 base（满分，尚未被厌倦）。
   */
  function weightOf(base, times, cfg) {
    const b = Math.max(0, num(base, 0));
    const t = Math.max(0, Math.floor(num(times, 0)));
    const rate = Math.max(0.2, Math.min(0.95, num((cfg || {}).decayRate, DEF.decayRate)));
    const floor = Math.max(0.01, Math.min(0.3, num((cfg || {}).minWeight, DEF.minWeight)));
    if (b <= 0) return 0;
    const raw = t <= 0 ? b : b * Math.pow(rate, t - 1);
    return Math.round(Math.max(Math.min(b, floor), raw) * 10000) / 10000;
  }

  /** 绑定图上找环（只沿 to 走，深度上限防炸）。 */
  function wouldCycle(rows, from, to) {
    let cur = to, depth = 0;
    const seen = {};
    while (cur && depth++ < 64) {
      if (cur === from) return true;
      if (seen[cur]) return true;
      seen[cur] = true;
      const row = findRow(rows, cur);
      cur = row && row.tieTo ? row.tieTo : null;
    }
    return false;
  }

  /** 登记一种后果。 */
  function register(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const key = clean(s.key, 60);
    if (!key) { stat.refused++; stat.lastReason = 'missing-key'; return { ok: false, reason: 'missing-key' }; }
    const base = num(s.base, 1);
    // ⑤ 不许为负
    if (!isFinite(base) || base <= 0) {
      stat.refused++; stat.lastReason = 'bad-base';
      return { ok: false, reason: 'bad-base', note: '后果的初始分量必须 > 0（0 等于它从不重要）' };
    }
    const capK = Math.max(4, num(cfg.maxKeys, DEF.maxKeys));
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, key);
    if (!stored && cur.rows.length >= capK) {
      stat.refused++; stat.lastReason = 'too-many-keys';
      return { ok: false, reason: 'too-many-keys', cap: capK, got: cur.rows.length };
    }
    const times = (stored && isFinite(stored.times)) ? stored.times : 0;
    const kept = cur.rows.filter(function (r) { return !r || r.key !== key; });
    kept.push({ key: key, label: clean(s.label, 80) || key, base: base, times: times,
      tieTo: (stored && stored.tieTo) || null, tieWhy: (stored && stored.tieWhy) || '',
      logs: (stored && stored.logs) || [], at: now() });
    const w = writeAll(kept);
    const out = { ok: true, key: key, label: clean(s.label, 80) || key, base: base, times: times,
      effective: weightOf(base, times, cfg), note: '已登记：分量 ' + base + '，还没发生过' };
    if (!w.ok) out.persist = w.reason;
    stat.registers++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 它又发生了一次（可批量）。 */
  function fire(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const key = clean(s.key, 60);
    if (!key) { stat.refused++; stat.lastReason = 'missing-key'; return { ok: false, reason: 'missing-key' }; }
    const count = num(s.count, 1);
    if (!isFinite(count) || count < 1 || Math.floor(count) !== count) {
      stat.refused++; stat.lastReason = 'bad-count';
      return { ok: false, reason: 'bad-count', note: '发生次数必须是正整数' };
    }
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, key);
    if (!stored) { stat.refused++; stat.lastReason = 'not-registered'; return { ok: false, reason: 'not-registered' }; }

    // 绑定传播：本 key 若绑定了 to，则 to 也 +count（并发后果加倍厌倦）
    const bumped = {};
    function bump(k, n, depth) {
      if (depth > 8 || bumped[k]) return;
      bumped[k] = true;
      const row = findRow(cur.rows, k);
      if (!row) return;
      row.times = (isFinite(row.times) ? row.times : 0) + n;
      const capL = Math.max(4, num(cfg.maxLogs, DEF.maxLogs));
      row.logs = ((row.logs) || []).concat([{ n: n, note: clean(s.note, 80), at: now(), via: depth > 0 ? 'tie' : 'direct' }]);
      while (row.logs.length > capL) row.logs.shift();
      if (row.tieTo) bump(row.tieTo, n, depth + 1);
    }
    bump(key, count, 0);

    const w = writeAll(cur.rows);
    const after = findRow(cur.rows, key);
    const out = { ok: true, key: key, before: (isFinite(stored.times) ? stored.times - count : 0), times: after.times,
      count: count, effective: weightOf(after.base, after.times, cfg),
      decayed: after.times > 1, tied: Object.keys(bumped).filter(function (k) { return k !== key; }),
      muted: weightOf(after.base, after.times, cfg) <= Math.max(0.01, Math.min(0.3, num(cfg.minWeight, DEF.minWeight))),
      note: after.times >= 3 ? '这已经是第 ' + after.times + ' 次 —— 读者对它的痛感只剩 '
        + weightOf(after.base, after.times, cfg) + '（初始 ' + after.base + '）' : '' };
    if (!w.ok) out.persist = w.reason;
    stat.fires++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 此刻还剩多重。 */
  function read(spec) {
    const cfg = settings();
    const s = (spec && typeof spec === 'object') ? spec : { key: spec };
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const key = clean(s.key, 60);
    if (!key) return { ok: false, reason: 'missing-key' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const row = findRow(cur.rows, key);
    if (!row) return { ok: false, reason: 'not-registered' };
    const eff = weightOf(row.base, row.times, cfg);
    return { ok: true, key: key, label: row.label, base: row.base, times: row.times || 0,
      effective: eff, lostRatio: row.base > 0 ? Math.round((1 - eff / row.base) * 100) / 100 : 0,
      tieTo: row.tieTo || null };
  }

  /** 把两种后果绑在一起：被绑的每次发生，源也同时 +1。 */
  function tie(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const from = clean(s.from, 60);
    const to = clean(s.to, 60);
    if (!from) { stat.refused++; stat.lastReason = 'missing-key'; return { ok: false, reason: 'missing-key' }; }
    if (!to) { stat.refused++; stat.lastReason = 'missing-key'; return { ok: false, reason: 'missing-key' }; }
    if (from === to) {
      stat.refused++; stat.lastReason = 'cycle';
      return { ok: false, reason: 'cycle', note: '不许把后果绑到自己身上' };
    }
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const a = findRow(cur.rows, from);
    const b = findRow(cur.rows, to);
    if (!a) { stat.refused++; stat.lastReason = 'not-registered'; return { ok: false, reason: 'not-registered', missing: from }; }
    if (!b) { stat.refused++; stat.lastReason = 'not-registered'; return { ok: false, reason: 'not-registered', missing: to }; }
    // ⑥ 不许成环
    if (wouldCycle(cur.rows, from, to)) {
      stat.refused++; stat.lastReason = 'cycle';
      return { ok: false, reason: 'cycle', note: '绑定会成环 —— 环会让计数爆炸' };
    }
    const kept = cur.rows.map(function (r) {
      if (!r || r.key !== from) return r;
      return Object.assign({}, r, { tieTo: to, tieWhy: clean(s.why, 120), at: now() });
    });
    const w = writeAll(kept);
    const out = { ok: true, from: from, to: to, why: clean(s.why, 120),
      note: '以后 ' + from + ' 每次发生，' + to + ' 也记一次（并发后果加倍厌倦）' };
    if (!w.ok) out.persist = w.reason;
    stat.ties++;
    stat.lastReason = 'ok';
    return out;
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    let fired = 0, mutedN = 0;
    const floor = Math.max(0.01, Math.min(0.3, num(cfg.minWeight, DEF.minWeight)));
    rows.forEach(function (r) {
      if (!r) return;
      const t = isFinite(r.times) ? r.times : 0;
      fired += t;
      if (t > 0 && weightOf(r.base, t, cfg) <= floor) mutedN++;
    });
    const tight = rows.filter(function (r) { return r && (r.times || 0) > 0; })
      .map(function (r) {
        return { key: r.key, label: r.label, times: r.times, base: r.base,
          effective: weightOf(r.base, r.times, cfg) };
      }).sort(function (a, b) { return (a.effective / (a.base || 1)) - (b.effective / (b.base || 1)); })
      .slice(0, 5);
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 consequenceInterest 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      keys: rows.length,
      fired: fired,
      muted: mutedN,
      mostWorn: tight,
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.consequenceInterest = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    register: register,
    fire: fire,
    read: read,
    tie: tie,
    view: view,
    clear: clear,
    getSettings: settings,
    setSettings: function (patch) {
      if (!WA.settingsBus) return { ok: false, reason: 'settings-bus-absent' };
      const merged = Object.assign({}, settings(), patch && typeof patch === 'object' ? patch : {});
      try { WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, merged)); }
      catch (e) { return { ok: false, reason: 'write-threw', error: String((e && e.message) || e) }; }
      return { ok: true, settings: settings() };
    },
    /** 纯函数面（专锁直接测）。 */
    weightOf: weightOf,
    wouldCycle: wouldCycle,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/consequence-interest.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/consequence-interest 已加载（' + VERSION + '）');
  }
})();
