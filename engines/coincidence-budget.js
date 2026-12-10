/**
 * WorldAxis engines/coincidence-budget.js (v2.653.0) — EXV39-13 巧合配额
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K3「世界不稀缺」的第一面，也是三条轴线里最容易被忽视的一条：
 *   **巧合是有额度的，而本仓此前根本没有这个概念。**
 *   开工前实测：`coincidenceBudget` 全仓 **0 命中**。
 *
 *   既有模块都是「配额」家族，但没有一个管这件事：
 *     · `quota.js`             —— 管**伏笔**的并发上限与存龄（短/长池、过期标失效）
 *     · `word-budget` / `token-budget` / `scene-budget` —— 管**字数**与场景开销
 *     · `consequence-schedule` —— 管选择的**应验条件**（到点才落地）
 *   它们量的都是「某类事物允许有多少个」。**没有一台量「这件事发生得多巧」。**
 *
 *   于是缺了这个最基本的常识：**读者能容忍一次巧合，两次开始皱眉，三次就知道作者在糊弄。**
 *   主角在千里之外恰巧遇到失散的兄弟、恰巧身上带着那把钥匙、恰巧那天守门的喝醉了 ——
 *   单看每一件都「说得过去」，连在一起就是一个不再值得相信的世界。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `coincidenceBudget.spend({ scene, what, weight })` —— 花掉一次巧合，回执**剩多少**
 *   `coincidenceBudget.check({ scene })`               —— 此刻还剩多少、是否见底
 *   `coincidenceBudget.refund({ scene, why })`         —— 把一次巧合**说明白**（退回来）
 *   `coincidenceBudget.next({ scene })`                —— 下一次巧合的**代价**（越近越贵）
 *
 *     额度 = `pool`（每场戏默认 3 点）；每次巧合按 `weight`（1=轻 2=重 3=离谱）扣点。
 *     **冷却**：同一场戏里每花一次，下一次的**单价上浮** `premium`（默认 +0.5）——
 *     所以「一场戏里连着三件巧合」比「三场戏各一件」贵得多，这是本台的核心判断。
 *     **还款**：`refund()` 要求给出 `why`（它就是被**解释清楚**了 —— 不是巧合，是伏笔回收）。
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时全部写口回 `disabled`。
 *   ② **零模型调用**：只有加减与比较，逐字节可复现。
 *   ③ **不许超支**：余额不足即**拒收**（`no-budget`），绝不静默「先欠着」——
 *      欠账的巧合比不许发生的巧合更糟：它会让人以为这个世界还讲道理。
 *   ④ **不许负余额**：任何路径下余额恒 ≥ 0。
 *   ⑤ **冷却必须真的变贵**：同场戏第 n 次的单价 = weight + premium × (n−1)，专锁 D 组逐次核对。
 *   ⑥ **还款要留据**：`refund()` 必须给 `why`（缺则 `missing-why`）——
 *      没有「为什么这不算巧合」的说明，就不许把额度拿回去。
 *   ⑦ **有界**：场景数 ≤ `maxScenes`；每场记录 ≤ `maxLogs`（FIFO）。
 *   ⑧ **空态分五种**：模块关着 / 场景没开 / 余额不足 / 理由缺失 / 权重不认识。
 *   ⑨ **只写一个 store 键**（`coincidenceBudget`），不碰 `quota` / `scene-budget`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `quota`              —— 伏笔**有几个**（并发配额 + 存龄）。
 *   · `consequence-schedule` —— 后果**何时应验**（条件与到点）。
 *   · 本台                 —— 这件事**发生得多巧**（一次戏里能巧几次）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_coincidence_budget_settings_v1';
  const STORE_KEY = 'coincidenceBudget';

  /** 权重档（**封闭表**）：1 轻 / 2 重 / 3 离谱。不许传小数 —— 巧合不是可以微调的。 */
  const WEIGHTS = { light: 1, heavy: 2, absurd: 3 };

  const DEF = { enabled: false, pool: 3, premium: 0.5, maxScenes: 32, maxLogs: 24 };
  const __REG = { key: LS_KEY, def: DEF, module: 'coincidenceBudget',
    bounds: { pool: [1, 12], premium: [0, 2], maxScenes: [2, 128], maxLogs: [4, 64] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { spends: 0, refunds: 0, refused: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('coincidence-budget'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 60); }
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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'coincidence:budget');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }
  function findRow(rows, scene) {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].scene === scene) return rows[i];
    return null;
  }
  function poolOf(cfg) { return Math.max(1, Math.min(12, num(cfg.pool, DEF.pool))); }
  function premOf(cfg) { return Math.max(0, Math.min(2, num(cfg.premium, DEF.premium))); }

  /**
   * 下一次的**单价**：weight + premium × (已花次数)。
   * 这是本台的核心 —— 「一场戏里连着三件巧合」比「三场戏各一件」贵。
   */
  function priceOf(weight, spent, cfg) {
    const w = num(weight, 1);
    const n = Math.max(0, num(spent, 0));
    return Math.round((w + premOf(cfg) * n) * 100) / 100;
  }

  /** 花掉一次巧合。 */
  function spend(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const scene = clean(s.scene, 40);
    if (!scene) { stat.refused++; stat.lastReason = 'missing-scene'; return { ok: false, reason: 'missing-scene' }; }
    const what = clean(s.what, 80);
    if (!what) {
      stat.refused++; stat.lastReason = 'missing-what';
      return { ok: false, reason: 'missing-what', note: '要说清这一件「巧」是什么，否则事后没人能复盘' };
    }
    // ⑦ 权重只认封闭表（不许小数微调）
    const wKey = clean(s.weight, 16) || 'light';
    const weight = WEIGHTS[wKey];
    if (weight === undefined) {
      stat.refused++; stat.lastReason = 'bad-weight';
      return { ok: false, reason: 'bad-weight', allowed: Object.keys(WEIGHTS), note: '权重只认 light / heavy / absurd（1 / 2 / 3）' };
    }

    const capS = Math.max(2, num(cfg.maxScenes, DEF.maxScenes));
    const cur = rowsNow();
    const stored = cur.ok ? findRow(cur.rows, scene) : null;
    if (!stored && cur.ok && cur.rows.length >= capS) {
      stat.refused++; stat.lastReason = 'too-many-scenes';
      return { ok: false, reason: 'too-many-scenes', cap: capS, got: cur.rows.length };
    }

    const pool = poolOf(cfg);
    const spentN = (stored && isFinite(stored.spent)) ? stored.spent : 0;
    const balance = (stored && isFinite(stored.balance)) ? stored.balance : pool;
    const price = priceOf(weight, spentN, cfg);

    // ③ 不许超支：余额不足即拒收（绝不「先欠着」）
    if (price > balance) {
      stat.refused++; stat.lastReason = 'no-budget';
      return { ok: false, reason: 'no-budget', price: price, balance: balance, need: Math.round((price - balance) * 100) / 100,
        note: '这次巧合要 ' + price + ' 点，只剩 ' + balance + ' 点 —— 巧合是有额度的，不许先欠着' };
    }

    const after = Math.round((balance - price) * 100) / 100;
    const logs = ((stored && stored.logs) || []).concat([
      { what: what, weight: wKey, price: price, at: now(), kind: 'spend' }]);
    const capL = Math.max(4, num(cfg.maxLogs, DEF.maxLogs));
    while (logs.length > capL) logs.shift();

    const kept = cur.ok ? cur.rows.filter(function (r) { return !r || r.scene !== scene; }) : [];
    kept.push({ scene: scene, pool: pool, balance: after, spent: spentN + 1,
      refunded: (stored && stored.refunded) || 0, logs: logs, at: now() });
    const w = cur.ok ? writeAll(kept) : { ok: false, reason: cur.reason || 'read-bad' };

    const out = { ok: true, scene: scene, what: what, weight: wKey, weightValue: weight,
      price: price, spendNumber: spentN + 1, balance: after, pool: pool,
      // ⑤ 冷却要能被读到：下一次同场戏的单价
      nextPrice: priceOf(1, spentN + 1, cfg),
      exhausted: after <= 0,
      note: after <= 0 ? '额度见底 —— 这场戏不该再有巧合了' : '' };
    if (!w.ok) out.persist = w.reason;
    stat.spends++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 查余额与状态（只读，但未开的场景会给一个默认视图）。 */
  function check(spec) {
    const cfg = settings();
    const s = (spec && typeof spec === 'object') ? spec : { scene: spec };
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const scene = clean(s.scene, 40);
    if (!scene) return { ok: false, reason: 'missing-scene' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const row = findRow(cur.rows, scene);
    const pool = poolOf(cfg);
    const balance = row && isFinite(row.balance) ? row.balance : pool;
    const spentN = row && isFinite(row.spent) ? row.spent : 0;
    return { ok: true, scene: scene, pool: pool, balance: balance, spent: spentN,
      refunded: (row && row.refunded) || 0,
      nextPrice: priceOf(1, spentN, cfg),
      exhausted: balance <= 0,
      opened: !!row,
      logs: row ? ((row.logs || []).slice()) : [] };
  }

  /** 把一次巧合**说明白**（它不是巧合，是被解释清楚了）：退回额度，但必须留据。 */
  function refund(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const scene = clean(s.scene, 40);
    if (!scene) { stat.refused++; stat.lastReason = 'missing-scene'; return { ok: false, reason: 'missing-scene' }; }
    const why = clean(s.why, 120);
    // ⑥ 还款要留据
    if (!why) {
      stat.refused++; stat.lastReason = 'missing-why';
      return { ok: false, reason: 'missing-why',
        note: '要说清「为什么这不算巧合」（是伏笔回收？是早埋下的因？）—— 否则不许把额度拿回去' };
    }
    const amount = Math.max(0, Math.min(3, num(s.amount, 1)));

    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, scene);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }

    const pool = poolOf(cfg);
    const balance = isFinite(stored.balance) ? stored.balance : pool;
    // ④ 不许超过池子上限（退多了等于凭空造额度）
    const capped = Math.min(pool, Math.round((balance + amount) * 100) / 100);
    const granted = Math.round((capped - balance) * 100) / 100;
    const logs = ((stored.logs) || []).concat([
      { why: why, amount: granted, at: now(), kind: 'refund' }]);
    const capL = Math.max(4, num(cfg.maxLogs, DEF.maxLogs));
    while (logs.length > capL) logs.shift();

    const kept = cur.rows.filter(function (r) { return !r || r.scene !== scene; });
    kept.push(Object.assign({}, stored, { balance: capped, refunded: (stored.refunded || 0) + 1, logs: logs, at: now() }));
    const w = writeAll(kept);
    const out = { ok: true, scene: scene, granted: granted, balance: capped, pool: pool,
      cappedByPool: granted < amount,
      note: granted < amount ? '退回时撞到池子上限，只退回了 ' + granted + ' 点' : '' };
    if (!w.ok) out.persist = w.reason;
    stat.refunds++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 下一次巧合的代价（不给 weight 就按 light 算）。 */
  function next(spec) {
    const cfg = settings();
    const s = (spec && typeof spec === 'object') ? spec : {};
    const scene = clean(s.scene, 40);
    if (!scene) return { ok: false, reason: 'missing-scene' };
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const wKey = clean(s.weight, 16) || 'light';
    const weight = WEIGHTS[wKey];
    if (weight === undefined) return { ok: false, reason: 'bad-weight', allowed: Object.keys(WEIGHTS) };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, scene);
    const spentN = (stored && isFinite(stored.spent)) ? stored.spent : 0;
    const balance = (stored && isFinite(stored.balance)) ? stored.balance : poolOf(cfg);
    const price = priceOf(weight, spentN, cfg);
    return { ok: true, scene: scene, weight: wKey, price: price, balance: balance,
      affordable: price <= balance, note: price <= balance ? '' : '按现在的冷却，这次巧合已经买不起了' };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    let exhausted = 0, totalSpent = 0;
    rows.forEach(function (r) {
      if (!r) return;
      if (isFinite(r.balance) && r.balance <= 0) exhausted++;
      if (isFinite(r.spent)) totalSpent += r.spent;
    });
    const tight = rows.slice().sort(function (a, b) { return (a.balance || 0) - (b.balance || 0); })
      .slice(0, 3).map(function (r) { return { scene: r.scene, balance: r.balance, spent: r.spent }; });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 coincidenceBudget 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      scenes: rows.length,
      exhausted: exhausted,
      totalSpent: totalSpent,
      tightest: tight,
      weights: Object.keys(WEIGHTS).map(function (k) { return { key: k, value: WEIGHTS[k] }; }),
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.coincidenceBudget = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    WEIGHTS: Object.assign({}, WEIGHTS),
    spend: spend,
    check: check,
    refund: refund,
    next: next,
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
    priceOf: priceOf,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/coincidence-budget.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/coincidence-budget 已加载（' + VERSION + '）');
  }
})();
