/**
 * WorldAxis engines/crowd-contagion.js (v2.653.0) — EXV39-08 人群传染
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   E2 组的地基是 `anonymous-mass`（EXV39-07）：无名者有了**计数**。
 *   但只有计数还写不出人群最要紧的那件事：**人一多，情绪会自己传开。**
 *   开工前实测：`crowdContagion` 全仓 **0 命中**。
 *
 *   既有模块各管一段，都不管这一件：
 *     · `anonymous-mass`（07）—— 有多少人（计数）
 *     · `crowd-flow`（V38）    —— 人群在哪、往哪走（态势与拥挤）
 *   于是缺这一件：**一个人的恐惧，怎么变成一千个人的踩踏。**
 *   三百人的集市里有人喊了一句「走水了」—— 不需要三百个人各自判断，
 *   情绪按**人群密度**在人与人之间传，传到某个临界点就**自持**（不再需要源头）。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `crowdContagion.seed({ crowd, emotion, intensity, density })` —— 点起一种情绪
 *   `crowdContagion.spread({ crowd }, rounds)`                    —— 传 n 轮，返回每轮感染率
 *   `crowdContagion.state({ crowd })`                             —— 此刻感染率与是否自持
 *
 *     每轮按**逻辑斯蒂增长**（有上限、先慢后快再饱和）：
 *       next = cur + rate × cur × (1 − cur) × (1 + density)
 *       `(1 + density)` 是本台唯一的世界参数：人群越密，一次接触越可能传上。
 *     到 `selfSustainAt`（默认 0.5）即**自持**：此后即使源头消失，情绪仍在传。
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时 `seed()` / `spread()` 都回 `disabled`。
 *   ② **零模型调用**：逻辑斯蒂迭代，逐字节可复现。
 *   ③ **不越过 1**：感染率恒在 [0, 1]；到 1 即饱和（`saturated: true`）。
 *   ④ **不自造情绪**：只传**调用方给的那一种**情绪名，不发明新情绪。
 *   ⑤ **自持要如实标**：越过 `selfSustainAt` 后 `selfSustaining: true` ——
 *      这是**不可逆**的世界事实（撤掉源头也停不下来），必须能被读到。
 *   ⑥ **单调**：同一 crowd 上 `rounds` 增大时感染率**只增不减**。
 *   ⑦ **有界**：crowd 数上限 `maxCrowds`，轮数上限 `maxRounds`，超出即拒收。
 *   ⑧ **空态分五种**：模块关着 / 没种过 / crowd 未登记 / 情绪名缺 / 轮数不可信。
 *   ⑨ **只写一个 store 键**（`crowdContagion`），不碰 `anonymousMass` / `crowdFlow`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `anonymous-mass` —— 有多少人。  · `crowd-flow` —— 人在哪、挤不挤。
 *   · 本台 —— **情绪在人之间怎么传**（感染率与自持）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_crowd_contagion_settings_v1';
  const STORE_KEY = 'crowdContagion';

  const DEF = { enabled: false, maxCrowds: 32, rate: 0.35, selfSustainAt: 0.5, maxRounds: 200 };
  const __REG = { key: LS_KEY, def: DEF, module: 'crowdContagion',
    bounds: { maxCrowds: [2, 128], rate: [0.01, 1], selfSustainAt: [0.1, 0.95], maxRounds: [1, 1000] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { seeds: 0, spreads: 0, selfSustained: 0, refused: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('crowd-contagion'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 60); }
  function clamp01(v) { const n = Number(v); return isFinite(n) ? Math.max(0, Math.min(1, n)) : 0; }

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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'crowd:contagion');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }
  function findRow(rows, crowd) {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].crowd === crowd) return rows[i];
    return null;
  }

  /**
   * 逻辑斯蒂一步。**恒在 [0,1]**（边界 ③）。
   *   next = cur + rate × cur × (1 − cur) × (1 + density)
   *   当 cur 已到 1 时 (1−cur)=0 ⇒ next 仍是 1（饱和不再增长，也不回退）。
   */
  function stepOnce(cur, rate, density) {
    const c = clamp01(cur);
    const r = Math.max(0.01, Math.min(1, Number(rate) || DEF.rate));
    const d = Math.max(0, Number(density) || 0);
    const next = c + r * c * (1 - c) * (1 + d);
    return clamp01(next);
  }
  /** 跑 n 轮，返回轨迹（每轮一个感染率）。 */
  function runRounds(start, rounds, rate, density) {
    const track = [];
    let cur = clamp01(start);
    for (let i = 0; i < rounds; i++) {
      const next = stepOnce(cur, rate, density);
      track.push(Math.round(next * 10000) / 10000);
      cur = next;
    }
    return { value: Math.round(cur * 10000) / 10000, track: track };
  }

  /**
   * 在某个人群点起一种情绪。
   * @param {Object} spec { crowd, emotion, intensity, density }
   */
  function seed(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const crowd = clean(s.crowd, 40);
    if (!crowd) { stat.refused++; stat.lastReason = 'missing-crowd'; return { ok: false, reason: 'missing-crowd' }; }
    const emotion = clean(s.emotion, 24);
    if (!emotion) {
      stat.refused++; stat.lastReason = 'missing-emotion';
      return { ok: false, reason: 'missing-emotion', note: '本台只传调用方给的那一种情绪，不自造情绪名' };
    }
    const cap = Math.max(2, Number(cfg.maxCrowds) || DEF.maxCrowds);
    const cur = rowsNow();
    const stored = cur.ok ? findRow(cur.rows, crowd) : null;
    if (!stored && cur.ok && cur.rows.length >= cap) {
      stat.refused++; stat.lastReason = 'too-many-crowds';
      return { ok: false, reason: 'too-many-crowds', cap: cap, got: cur.rows.length };
    }
    // 初始感染率：一个人喊一嗓子时起点很低（不给「一开口就全城恐慌」的假初始值）
    const intensity = clamp01(s.intensity);
    const density = Math.max(0, Number(s.density) || 0);
    const start = intensity > 0 ? intensity : 0.02;

    const out = { ok: true, crowd: crowd, emotion: emotion, intensity: intensity, density: density,
      start: Math.round(start * 10000) / 10000, value: Math.round(start * 10000) / 10000,
      selfSustaining: false, rounds: 0 };

    if (cur.ok) {
      const kept = cur.rows.filter(function (r) { return !r || r.crowd !== crowd; });
      kept.push({ crowd: crowd, emotion: emotion, intensity: intensity, density: density,
        value: out.value, rounds: 0, selfSustaining: false, at: now() });
      const w = writeAll(kept);
      if (!w.ok) out.persist = w.reason;
    } else {
      out.persist = cur.reason || 'read-bad';
    }
    stat.seeds++;
    stat.lastReason = 'ok';
    return out;
  }

  /**
   * 让情绪传 n 轮。**只增不减**（边界 ⑥）。
   * @param {Object} spec { crowd }
   * @param {Number} rounds
   */
  function spread(spec, rounds) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const crowd = clean(s.crowd, 40);
    if (!crowd) { stat.refused++; stat.lastReason = 'missing-crowd'; return { ok: false, reason: 'missing-crowd' }; }
    const n = Number(rounds);
    const capR = Math.max(1, Math.min(1000, Number(cfg.maxRounds) || DEF.maxRounds));
    if (!isFinite(n) || n < 1 || Math.floor(n) !== n) {
      stat.refused++; stat.lastReason = 'bad-rounds';
      return { ok: false, reason: 'bad-rounds', note: '轮数必须是正整数' };
    }
    if (n > capR) {
      stat.refused++; stat.lastReason = 'too-many-rounds';
      return { ok: false, reason: 'too-many-rounds', cap: capR, got: n };
    }

    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, crowd);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }

    const before = clamp01(stored.value);
    const r = runRounds(before, n, cfg.rate, stored.density);
    // ⑥ 单调：新值不得低于旧值（逻辑斯蒂本身单调，这里再钳一次，防参数被改坏）
    const value = Math.max(before, r.value);
    const satAt = Math.max(0.1, Math.min(0.95, Number(cfg.selfSustainAt) || DEF.selfSustainAt));
    const wasSelf = !!(stored && stored.selfSustaining);
    const isSelf = wasSelf || value >= satAt;
    const saturated = value >= 1;

    const out = {
      ok: true, crowd: crowd, emotion: stored.emotion, rounds: n,
      before: Math.round(before * 10000) / 10000,
      value: Math.round(value * 10000) / 10000,
      track: r.track,
      selfSustainAt: satAt,
      selfSustaining: isSelf,
      justSelfSustained: isSelf && !wasSelf,
      saturated: saturated,
      note: saturated ? '感染率已饱和（1.0）—— 这群人已经没有未感染者了'
        : (isSelf ? '已自持：撤掉源头也停不下来（不可逆）' : '')
    };

    const kept = cur.rows.filter(function (x) { return !x || x.crowd !== crowd; });
    kept.push({ crowd: crowd, emotion: stored.emotion, intensity: stored.intensity, density: stored.density,
      value: out.value, rounds: (isFinite(stored.rounds) ? stored.rounds : 0) + n,
      selfSustaining: isSelf, at: now() });
    const w = writeAll(kept);
    if (!w.ok) out.persist = w.reason;
    stat.spreads++;
    if (out.justSelfSustained) stat.selfSustained++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 此刻的感染率与是否自持（只读）。 */
  function state(spec) {
    const s = (spec && typeof spec === 'object') ? spec : { crowd: spec };
    const crowd = clean(s.crowd, 40);
    if (!crowd) return { ok: false, reason: 'missing-crowd' };
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const row = findRow(cur.rows, crowd);
    if (!row) return { ok: false, reason: 'not-tracked' };
    return { ok: true, crowd: crowd, emotion: row.emotion, value: row.value,
      rounds: row.rounds, selfSustaining: !!row.selfSustaining, density: row.density };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    let selfN = 0, satN = 0;
    rows.forEach(function (r) {
      if (!r) return;
      if (r.selfSustaining) selfN++;
      if (isFinite(r.value) && r.value >= 1) satN++;
    });
    const hottest = rows.slice().sort(function (a, b) { return (b.value || 0) - (a.value || 0); })
      .slice(0, 3).map(function (r) { return { crowd: r.crowd, emotion: r.emotion, value: r.value }; });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 crowdContagion 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      crowds: rows.length,
      selfSustaining: selfN,
      saturated: satN,
      hottest: hottest,
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.crowdContagion = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    seed: seed,
    spread: spread,
    state: state,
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
    stepOnce: stepOnce,
    runRounds: runRounds,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/crowd-contagion.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/crowd-contagion 已加载（' + VERSION + '）');
  }
})();
