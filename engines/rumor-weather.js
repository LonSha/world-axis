/**
 * WorldAxis engines/rumor-weather.js (v2.653.0) — EXV39-10 谣言天气
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   E2 已有三台：07 数人头、08 传情绪、09 记目击。第四件缺的是
 *   **一座城的「信什么的氛围」**——它不是某个人的信念，而是街面上的气候。
 *   开工前实测：`rumorWeather` 全仓 **0 命中**。
 *
 *   既有模块各管一段：
 *     · `hearsay-trace`（V38）—— 一条传闻**跨人**的传播链（谁传给谁）
 *     · `misbelief`           —— 某人信了一个假命题（真假与代价）
 *     · `memoryConflict`（06）—— 同一件事多份说法先信谁
 *   都不回答这个：**此刻这座城整体更容易信什么。** 饥荒年，坏消息一传就信；
 *   太平年，同样的坏消息没人当真。谣言不是一条一条地走的，它是**顺着气候**走的。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `rumorWeather.set({ place, dread, trust })` —— 定下某地的「怕」与「信」
 *   `rumorWeather.blow({ place, rumor, base })`  —— 让一条谣言在该地**吹一遍**
 *   `rumorWeather.climate({ place })`            —— 此刻该地的气候读数
 *
 *     一条谣言在当地被采信的程度：
 *       reach = base × (0.35 + 0.65 × dread) × (0.5 + 0.5 × trust)
 *       dread（怕）：饥荒、战事、瘟疫让坏消息更可信
 *       trust（信）：官府与邻里的信誉 —— 信任越低，谣言越容易落地
 *     三个因子都夹在 [0,1]；reach 恒在 [0,1]（边界 ③）。
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时全部写口回 `disabled`。
 *   ② **零模型调用**：三个乘法 + 夹取，逐字节可复现。
 *   ③ **不越过 1**：reach 恒在 [0,1]，不出现「120% 的人信了」。
 *   ④ **不发明谣言**：`rumor` 只是**标签**，本台不改写它的内容、不生成新说法。
 *   ⑤ **气候要显式设**：没设过气候的地方 `blow()` 回 `no-climate`
 *      （**不许默认成「太平年」** —— 那等于替世界做了决定）。
 *   ⑥ **单调可核**：同一条谣言、同样 base，`dread` 越高 reach 越高（专锁 D 组）。
 *   ⑦ **有界**：地点数上限 `maxPlaces`，每地谣言条数上限 `maxRumors`。
 *   ⑧ **空态分五种**：模块关着 / 地点没定气候 / 谣言名缺 / base 越界 / 地点未登记。
 *   ⑨ **只写一个 store 键**（`rumorWeather`），不碰 `hearsayTrace` / `misbelief`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `hearsay-trace` —— 一条传闻的**链**（甲传乙、乙传丙）。
 *   · `misbelief`     —— **一个人**信了什么、代价多少。
 *   · 本台            —— **一座城**此刻更容易信什么（气候）。
 *   链是路径，人是单位，气候是背景。三者可同时开，互不写对方容器。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_rumor_weather_settings_v1';
  const STORE_KEY = 'rumorWeather';

  const DEF = { enabled: false, maxPlaces: 24, maxRumors: 32, baseMin: 0.05 };
  const __REG = { key: LS_KEY, def: DEF, module: 'rumorWeather',
    bounds: { maxPlaces: [2, 128], maxRumors: [4, 128], baseMin: [0.01, 0.5] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { sets: 0, blows: 0, refused: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('rumor-weather'); } catch (e) { return Date.now(); }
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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'rumor:weather');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }
  function findRow(rows, place) {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].place === place) return rows[i];
    return null;
  }

  /**
   * 采信度公式。**三个因子都夹在 [0,1]，乘积恒在 [0,1]**（边界 ③）。
   *   reach = base × (0.35 + 0.65 × dread) × (1 − 0.5 × trust)
   *
   *   ⚠ 实测真缺陷（专锁 D7）：初版写成 `0.5 + 0.5 × trust` —— 那是「信任越高谣言传得越远」，
   *   与本台自己的语义（**信任越低，谣言越容易落地**）**正好相反**。
   *   文档与代码打架时，代码是错的那一边：改公式为 `1 − 0.5 × trust`，
   *   使 trust=0 ⇒ 权重 1（谁也不信，谣言一传就开）、trust=1 ⇒ 权重 0.5（还肯听话，谣言打半折）。
   *
   *   为什么 dread 的系数是 0.35 而不是 0：**再太平的年头，谣言也不是完全传不动**
   *   （最低仍有 0.35 的底），否则「太平年完全没人信谣」本身就不真实。
   */
  function reachOf(base, dread, trust) {
    const b = clamp01(base);
    const d = clamp01(dread);
    const t = clamp01(trust);
    const dreadW = 0.35 + 0.65 * d;
    const trustW = 1 - 0.5 * t;
    const r = b * dreadW * trustW;
    return {
      reach: Math.round(clamp01(r) * 10000) / 10000,
      parts: {
        base: Math.round(b * 10000) / 10000,
        dread: Math.round(d * 10000) / 10000,
        dreadW: Math.round(dreadW * 10000) / 10000,
        trust: Math.round(t * 10000) / 10000,
        trustW: Math.round(trustW * 10000) / 10000
      }
    };
  }

  /** 定下某地的气候（怕 / 信）。 */
  function set(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const place = clean(s.place, 40);
    if (!place) { stat.refused++; stat.lastReason = 'missing-place'; return { ok: false, reason: 'missing-place' }; }
    const cap = Math.max(2, Number(cfg.maxPlaces) || DEF.maxPlaces);
    const cur = rowsNow();
    const stored = cur.ok ? findRow(cur.rows, place) : null;
    if (!stored && cur.ok && cur.rows.length >= cap) {
      stat.refused++; stat.lastReason = 'too-many-places';
      return { ok: false, reason: 'too-many-places', cap: cap, got: cur.rows.length };
    }
    const dread = clamp01(s.dread);
    const trust = clamp01(s.trust);
    const out = { ok: true, place: place, dread: dread, trust: trust,
      climate: climateWord(dread, trust) };
    if (cur.ok) {
      const kept = cur.rows.filter(function (r) { return !r || r.place !== place; });
      kept.push({ place: place, dread: dread, trust: trust,
        rumors: (stored && Array.isArray(stored.rumors)) ? stored.rumors.slice(-Math.max(4, Number(cfg.maxRumors) || DEF.maxRumors)) : [],
        at: now() });
      const w = writeAll(kept);
      if (!w.ok) out.persist = w.reason;
    } else { out.persist = cur.reason || 'read-bad'; }
    stat.sets++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 气候的一句话（读给人听，不是参数）。 */
  function climateWord(dread, trust) {
    const d = clamp01(dread), t = clamp01(trust);
    const fear = d >= 0.7 ? '人心惶惶' : d >= 0.4 ? '有些不安' : '尚算安定';
    const cred = t <= 0.3 ? '谁也不信' : t <= 0.6 ? '半信半疑' : '还肯听话';
    return fear + '，' + cred;
  }

  /** 让一条谣言在某地吹一遍。 */
  function blow(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const place = clean(s.place, 40);
    if (!place) { stat.refused++; stat.lastReason = 'missing-place'; return { ok: false, reason: 'missing-place' }; }
    const rumor = clean(s.rumor, 80);
    if (!rumor) {
      stat.refused++; stat.lastReason = 'missing-rumor';
      return { ok: false, reason: 'missing-rumor', note: '本台只给谣言定「吹得多远」，不改写它的内容' };
    }
    const baseMin = Math.max(0.01, Math.min(0.5, Number(cfg.baseMin) || DEF.baseMin));
    const baseRaw = Number(s.base);
    const base = isFinite(baseRaw) ? baseRaw : 1;
    if (base < baseMin || base > 1) {
      stat.refused++; stat.lastReason = 'bad-base';
      return { ok: false, reason: 'bad-base', min: baseMin, max: 1, got: base,
        note: 'base 是「这条谣言本身多可信」，须在 ' + baseMin + '..1 之间（低于下限等于不传）' };
    }

    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, place);
    // ⑤ 没设过气候 ⇒ 拒收（不许默认成太平年）
    if (!stored) {
      stat.refused++; stat.lastReason = 'no-climate';
      return { ok: false, reason: 'no-climate',
        note: '这个地点还没定过气候 —— 本台不替你假设「太平年」（那等于替世界做了决定）' };
    }
    const capR = Math.max(4, Number(cfg.maxRumors) || DEF.maxRumors);
    // 防御性取值：`stored` 在上方已校验，理论上必存在；但**引擎不许因坏路径而抛**。
    //   实测（专锁 N3）：把 no-climate 闸破坏掉后，这里会 TypeError 崩掉整个调用 ——
    //   崩掉与「拒收」是两回事：拒收是有据可读的失败，崩溃让调用方无从归因。
    const rumors = ((stored && stored.rumors) || []).slice();
    if (rumors.length >= capR) rumors.shift();   // FIFO：只留最近 N 条

    const r = reachOf(base, (stored && stored.dread) || 0, (stored && stored.trust) || 0);
    const entry = { rumor: rumor, base: r.parts.base, reach: r.reach, at: now() };
    rumors.push(entry);

    const kept = cur.rows.filter(function (x) { return !x || x.place !== place; });
    kept.push(Object.assign({}, stored, { rumors: rumors, at: now() }));
    const w = writeAll(kept);
    const out = { ok: true, place: place, rumor: rumor, reach: r.reach, parts: r.parts,
      climate: climateWord((stored && stored.dread) || 0, (stored && stored.trust) || 0),
      verdict: r.reach >= 0.7 ? '一传就开' : r.reach >= 0.4 ? '有人当真' : r.reach >= 0.15 ? '将信将疑' : '没人当回事' };
    if (!w.ok) out.persist = w.reason;
    stat.blows++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 此刻某地的气候（只读）。 */
  function climate(spec) {
    const cfg = settings();
    const s = (spec && typeof spec === 'object') ? spec : { place: spec };
    const place = clean(s.place, 40);
    if (!place) return { ok: false, reason: 'missing-place' };
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const row = findRow(cur.rows, place);
    if (!row) return { ok: false, reason: 'not-tracked' };
    const rs = (row.rumors || []).slice();
    let hottest = null;
    rs.forEach(function (x) { if (!hottest || x.reach > hottest.reach) hottest = x; });
    return { ok: true, place: place, dread: row.dread, trust: row.trust,
      word: climateWord(row.dread, row.trust), rumors: rs.length,
      hottest: hottest ? { rumor: hottest.rumor, reach: hottest.reach } : null };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    let totalRumors = 0, hottest = null;
    rows.forEach(function (r) {
      if (!r) return;
      const rs = r.rumors || [];
      totalRumors += rs.length;
      rs.forEach(function (x) {
        if (!hottest || x.reach > hottest.reach) hottest = { place: r.place, rumor: x.rumor, reach: x.reach };
      });
    });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 rumorWeather 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      places: rows.length,
      rumors: totalRumors,
      hottest: hottest,
      climate: rows.map(function (r) { return { place: r.place, dread: r.dread, trust: r.trust, word: climateWord(r.dread, r.trust) }; }),
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.rumorWeather = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    set: set,
    blow: blow,
    climate: climate,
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
    reachOf: reachOf,
    climateWord: climateWord,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/rumor-weather.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/rumor-weather 已加载（' + VERSION + '）');
  }
})();
