/**
 * WorldAxis engines/time-density.js (v2.653.0) — EXV39-15 时间密度
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K3「世界不稀缺」的第三面，也是三条轴线里最像「物理定律」的一条：
 *   **同一段时间，在不同场景里能装下的事，差别是数量级的。**
 *   开工前实测：`timeDensity` 全仓 **0 命中**。
 *
 *   既有四台都在量「时间本身」：
 *     · `storyclock`  —— 校准**正文时间锚点**（「次日清晨」对世界钟）
 *     · `time-ledger` —— 三栏**对读**（世界钟/正文/真实）+ 偏差只报不改
 *     · `pace-write`  —— 调**张弛档**（natural/warm/conflict/tragic 的写法倾向）
 *     · `playtime`    —— 计**真实游玩时长**
 *   它们量的都是「时间走了多久」「写得松还是紧」。**没有一台量「这段时间里塞了多少件事」。**
 *
 *   而这个量决定了世界像不像真的：
 *     · 一顿饭的工夫能发生三件事吗？勉强；
 *     · 一场追杀的工夫能发生三件事吗？当然；
 *     · 一场葬礼、一场审判、一次谈判 —— 这些「重场面」各能容纳**多少**事情，是有天花板的。
 *
 *   一旦不限，「三天里」可以塞下三十件事 —— 读者会算这笔账，然后合上书。
 *   这不是剧情问题，是**世界的物理常识**被打破了。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `timeDensity.slot({ scene, span, minutes, kind })` —— 开一个时间槽（场景 + 时长 + 类型）
 *   `timeDensity.fill({ slot, what, weight })`         —— 往槽里放一件事，回执**还剩多少容量**
 *   `timeDensity.check({ slot })`                      —— 此刻还剩多少、是否挤爆
 *   `timeDensity.report({ scene })`                    —— 这场戏的时间账：装了几件、密度多少
 *
 *     每个时段有**固定容量**（capacity）：
 *       capacity = minutes ÷ unitMinutes × kindRate
 *       unitMinutes（默认 20）—— 每 20 分钟能装 1 件普通事
 *       kindRate：dialogue 1.6（说话快）· action 1.2 · travel 0.5（路上没戏）
 *                 ritual 0.35（仪式慢）· trial 0.4 · funeral 0.3
 *     每件事按 `weight`（1 轻 / 2 中 / 3 重）扣容量。**重场面单位时间的容量低** ——
 *     葬礼上不可能同时发生五件事，那才是真的。
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时全部写口回 `disabled`。
 *   ② **零模型调用**：只有除法与比较，逐字节可复现。
 *   ③ **不许超装**：容量不足即**拒收**（`over-capacity`），绝不「塞进去再说」——
 *      塞进去的世界，读者会在心里再塞回来（他自己减），而作者不知道。
 *   ④ **不许负容量**：任何路径下剩余恒 ≥ 0。
 *   ⑤ **时段类型必须认识**（封闭表）：不认识就拒收（`bad-kind`）——
 *      否则「这段能装几件事」就成了调用方随手给的参数，世界又变回没有重量。
 *   ⑥ **同时长不等于同容量**：同样 60 分钟，葬礼与追杀的容量差 4 倍（专锁 D 组核对）。
 *   ⑦ **有界**：时段数 ≤ `maxSlots`；每时段记录 ≤ `maxLogs`（FIFO）。
 *   ⑧ **空态分五种**：模块关着 / 时段没开 / 容量不足 / 类型不认识 / 时长不可信。
 *   ⑨ **只写一个 store 键**（`timeDensity`），不碰 `storyclock` / `timeLedger` / `playtime`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `storyclock` / `time-ledger` —— 时间**走了多久**（锚点与三栏对读）。
 *   · `pace-write`                —— 写得**松还是紧**（张弛档）。
 *   · 本台                        —— 这段时间**装得下几件事**（密度上限）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_time_density_settings_v1';
  const STORE_KEY = 'timeDensity';

  /**
   * 时段类型 → 单位时间容量倍率（**封闭表**）。
   * >1：说话/动作类 —— 单位时间里能过更多事（对话密度天然高）；
   * <1：仪式/旅程/重场面 —— 单位时间里只能过一件，甚至更少。
   * 这组数字不是拍的：它对应「读者心里那笔账」——
   *   追杀的 60 分钟能装 3 件，葬礼的 60 分钟装 1 件都觉得挤。
   */
  const KINDS = {
    dialogue: 1.6, action: 1.2, travel: 0.5, ritual: 0.35, trial: 0.4, funeral: 0.3, market: 0.9
  };
  const KIND_KEYS = Object.keys(KINDS);
  /** 事件权重（封闭表）。 */
  const WEIGHTS = { light: 1, normal: 2, heavy: 3 };

  const DEF = { enabled: false, unitMinutes: 20, maxSlots: 48, maxLogs: 16 };
  const __REG = { key: LS_KEY, def: DEF, module: 'timeDensity',
    bounds: { unitMinutes: [5, 120], maxSlots: [4, 256], maxLogs: [4, 64] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { slots: 0, fills: 0, refused: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('time-density'); } catch (e) { return Date.now(); }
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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'time:density');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }
  function findRow(rows, slot) {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].slot === slot) return rows[i];
    return null;
  }
  function rateOf(kind) { const r = KINDS[kind]; return isFinite(r) ? r : null; }

  /**
   * 容量：minutes ÷ unitMinutes × kindRate。
   * **重场面的单位时间容量低** —— 这不是惩罚，是世界的事实。
   */
  function capacityOf(minutes, kind, cfg) {
    const m = Math.max(0, num(minutes, 0));
    const unit = Math.max(5, Math.min(120, num((cfg || {}).unitMinutes, DEF.unitMinutes)));
    const rate = rateOf(kind);
    if (rate === null) return null;
    return Math.round(((m / unit) * rate) * 100) / 100;
  }

  /** 开一个时间槽。 */
  function slot(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const scene = clean(s.scene, 40);
    if (!scene) { stat.refused++; stat.lastReason = 'missing-scene'; return { ok: false, reason: 'missing-scene' }; }
    const slotId = clean(s.slot, 48) || scene;
    const kind = clean(s.kind, 16) || 'action';
    const rate = rateOf(kind);
    if (rate === null) {
      stat.refused++; stat.lastReason = 'bad-kind';
      return { ok: false, reason: 'bad-kind', allowed: KIND_KEYS.slice(),
        note: '时段类型只认 ' + KIND_KEYS.join(' / ') + '（每类的单位时间容量不同）' };
    }
    const minutes = Number(s.minutes);
    if (!isFinite(minutes) || minutes < 0) {
      stat.refused++; stat.lastReason = 'bad-minutes';
      return { ok: false, reason: 'bad-minutes', note: '时长必须是非负分钟数' };
    }
    const capS = Math.max(4, num(cfg.maxSlots, DEF.maxSlots));
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, slotId);
    if (!stored && cur.rows.length >= capS) {
      stat.refused++; stat.lastReason = 'too-many-slots';
      return { ok: false, reason: 'too-many-slots', cap: capS, got: cur.rows.length };
    }
    const capacity = capacityOf(minutes, kind, cfg);

    const kept = cur.rows.filter(function (r) { return !r || r.slot !== slotId; });
    kept.push({ slot: slotId, scene: scene, kind: kind, rate: rate, minutes: minutes,
      capacity: capacity, used: (stored && isFinite(stored.used)) ? stored.used : 0,
      items: (stored && stored.items) || [],
      logs: (stored && stored.logs) || [], at: now() });
    // 已有用量若超过新容量，如实报「现在挤爆了」而不是悄悄清零
    const used = (stored && isFinite(stored.used)) ? stored.used : 0;
    const out = { ok: true, slot: slotId, scene: scene, kind: kind, rate: rate,
      minutes: minutes, capacity: capacity, used: used,
      remaining: Math.max(0, Math.round((capacity - used) * 100) / 100),
      overloaded: used > capacity,
      note: used > capacity ? '改小了容量之后已经把已用量挤爆了（' + used + ' > ' + capacity + '）' : '' };
    const w = writeAll(kept);
    if (!w.ok) out.persist = w.reason;
    stat.slots++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 往槽里放一件事。 */
  function fill(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const slotId = clean(s.slot, 48);
    if (!slotId) { stat.refused++; stat.lastReason = 'missing-slot'; return { ok: false, reason: 'missing-slot' }; }
    const what = clean(s.what, 80);
    if (!what) {
      stat.refused++; stat.lastReason = 'missing-what';
      return { ok: false, reason: 'missing-what', note: '要说清这一件事是什么' };
    }
    const wKey = clean(s.weight, 16) || 'normal';
    const weight = WEIGHTS[wKey];
    if (weight === undefined) {
      stat.refused++; stat.lastReason = 'bad-weight';
      return { ok: false, reason: 'bad-weight', allowed: Object.keys(WEIGHTS) };
    }
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, slotId);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }

    const cap = num(stored.capacity, 0);
    const used = num(stored.used, 0);
    const remaining = Math.round((cap - used) * 100) / 100;
    // ③ 不许超装
    if (weight > remaining) {
      stat.refused++; stat.lastReason = 'over-capacity';
      return { ok: false, reason: 'over-capacity', what: what, weight: weight,
        remaining: remaining, capacity: cap, used: used, need: Math.round((weight - remaining) * 100) / 100,
        note: '这 ' + stored.minutes + ' 分钟的' + stored.kind + '只剩 ' + remaining + ' 的容量，'
          + '装不下这一件事（权重 ' + weight + '）—— 世界的物理常识不许被剧情推翻' };
    }

    const after = Math.round((used + weight) * 100) / 100;
    const capL = Math.max(4, num(cfg.maxLogs, DEF.maxLogs));
    const items = ((stored.items) || []).concat([{ what: what, weight: weight, at: now() }]);
    const logs = ((stored.logs) || []).concat([{ what: what, weight: weight, at: now() }]);
    while (logs.length > capL) logs.shift();

    const kept = cur.rows.filter(function (r) { return !r || r.slot !== slotId; });
    kept.push(Object.assign({}, stored, { used: after, items: items, logs: logs, at: now() }));
    const w = writeAll(kept);
    const out = { ok: true, slot: slotId, what: what, weight: weight, used: after,
      capacity: cap, remaining: Math.round(Math.max(0, cap - after) * 100) / 100,
      fillNumber: items.length,
      fullness: cap > 0 ? Math.round((after / cap) * 100) / 100 : 0,
      packed: after >= cap,
      note: after >= cap ? '这个时段已经装满了 —— 再塞一件，读者就要替作者减了' : '' };
    if (!w.ok) out.persist = w.reason;
    stat.fills++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 查某槽的容量与用量。 */
  function check(spec) {
    const cfg = settings();
    const s = (spec && typeof spec === 'object') ? spec : { slot: spec };
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const slotId = clean(s.slot, 48);
    if (!slotId) return { ok: false, reason: 'missing-slot' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const row = findRow(cur.rows, slotId);
    if (!row) return { ok: false, reason: 'not-tracked' };
    const cap = num(row.capacity, 0);
    const used = num(row.used, 0);
    return { ok: true, slot: slotId, kind: row.kind, rate: row.rate, minutes: row.minutes,
      capacity: cap, used: used, remaining: Math.round(Math.max(0, cap - used) * 100) / 100,
      items: (row.items || []).length,
      fullness: cap > 0 ? Math.round((used / cap) * 100) / 100 : 0,
      packed: used >= cap, overloaded: used > cap };
  }

  /** 这场戏的时间账：几个时段、装了几件、密度多少。 */
  function report(spec) {
    const cfg = settings();
    const s = (spec && typeof spec === 'object') ? spec : {};
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const scene = clean(s.scene, 40);
    if (!scene) return { ok: false, reason: 'missing-scene' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const rows = cur.rows.filter(function (r) { return r && r.scene === scene; });
    if (!rows.length) return { ok: false, reason: 'not-tracked' };
    let minutes = 0, capacity = 0, used = 0, items = 0, packed = 0;
    rows.forEach(function (r) {
      minutes += num(r.minutes, 0);
      capacity += num(r.capacity, 0);
      used += num(r.used, 0);
      items += (r.items || []).length;
      if (num(r.used, 0) >= num(r.capacity, 0)) packed++;
    });
    return { ok: true, scene: scene, slots: rows.length, minutes: minutes,
      capacity: Math.round(capacity * 100) / 100, used: Math.round(used * 100) / 100,
      items: items, packed: packed,
      // 密度 = 每 60 分钟装了几件事 —— 这是给读者眼睛看的那个数
      perHour: minutes > 0 ? Math.round((items / minutes) * 60 * 100) / 100 : 0,
      fullness: capacity > 0 ? Math.round((used / capacity) * 100) / 100 : 0,
      note: packed > 0 ? '有 ' + packed + ' 个时段已装满' : '' };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    let packed = 0, totalItems = 0;
    rows.forEach(function (r) {
      if (!r) return;
      if (num(r.used, 0) >= num(r.capacity, 0)) packed++;
      totalItems += (r.items || []).length;
    });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 timeDensity 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      slots: rows.length,
      packed: packed,
      items: totalItems,
      kinds: KIND_KEYS.map(function (k) { return { key: k, rate: KINDS[k] }; }),
      weights: Object.keys(WEIGHTS).map(function (k) { return { key: k, value: WEIGHTS[k] }; }),
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.timeDensity = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    KINDS: Object.assign({}, KINDS),
    WEIGHTS: Object.assign({}, WEIGHTS),
    slot: slot,
    fill: fill,
    check: check,
    report: report,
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
    capacityOf: capacityOf,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/time-density.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/time-density 已加载（' + VERSION + '）');
  }
})();
