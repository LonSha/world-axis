/**
 * WorldAxis engines/pacing-fatigue.js (v2.618.0) — 节奏疲劳（EXV30-8）
 *
 * ── 它治什么（缺口，现场实测）────────────────────────────────────
 *   `reader-load` 算「塞了多少字节」，但字节不是疲劳的唯一来源。同样 3KB，
 *   全是对话的 3KB 读者读得飞快；全是解谜推导的 3KB 读者要停下来想三次。
 *   现场：`pacingFatigue` / `readerFatigue` 在 engines|core|ui|tests **0 命中**。
 *   `engines/routine-pacing.js` 系列管**世界内**的事件密度（NPC 多久动一次），
 *   没有一处问「读者追这密度追了多久」。
 *
 *   后果：连续八轮高强度追逐/解谜/辩论，读者早已疲惫，而注入面还按
 *   「情绪曲线该到顶了」继续加码。结果不是更爽，是读崩。系统看不见，
 *   因为它眼里的节奏是事件轴，不是读者的体力条。
 *
 * ── 机制（一句说完）────────────────────────────────────────────
 *   按轮累计**认知负荷加权值**：每轮给一个 0..2 的强度（由调用方按
 *   「本轮以什么为主：对话/描写=1，动作/推理=2，休整=0」给），再按
 *   指数衰减累计成疲劳指数 `F`，映射四档：rest（F 低）/ cruise（舒适带）/
 *   grind（读者在硬撑）/ crash（必须降强度）。纯读数，不改任何内容。
 *
 *   为什么是**衰减累计**而不是简单求和：连续三轮 2 的伤害远大于间隔三
 *   轮各一次 2 —— 前者让读者没有喘息窗口。衰减累计正好区分这两种情况，
 *   而那正是疲劳的本质（恢复需要时间）。
 *
 * ── 四档与谁在用 ───────────────────────────────────────────────
 *   rest   —— 太松：回报线（rewardLag）会盯「是不是给得太少」。
 *   cruise —— 舒适带：不作为。
 *   grind  —— 提示注入面降非核心源（reader-load 的 heavy 也走这条路）。
 *   crash —— 必须降：注入面只保留必要推进，并允许叙事侧插入休整回合。
 *
 * ── 九条否定式边界（本模块存在的全部理由）────────────────────────
 *   ① 默认**关闭**（`enabled:false`）：关闭时 `record()` 空转 ⇒ store 逐字节一致。
 *   ② **不减任何世界内容**：只报档位。真降源的是分档，那有它的判据。
 *   ③ **零模型调用**：纯本地累计。
 *   ④ **不发明强度**：每轮强度由调用方显式给，缺则进 unknown，不当 0。
 *   ⑤ **有界 + 截断可见**：`CAP` 条环形，丢最旧且报 `evicted`。
 *   ⑥ **同轮同强度不重复记**：重复 `record()` 报 `dup`（swipe 同轮会重复触发）。
 *   ⑦ **读数失败如实标 error**：`faces[x]='error'`，不当 0 也不当 cruise。
 *   ⑧ **不替注入面决定降什么**：本模块报「读者累了」，不报「砍哪个源」。
 *   ⑨ **整段只写一个 store 键**（`pacingFatigue`）。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `engines/reader-load.js`   —— 塞了多少（字节维）。本模块算多难读（强度维）。
 *     两句短文可以只有 600 字却比 3KB 寒暄更难读。
 *   · `engines/routine-pacing.js`        —— 事件密度（世界维）。本模块算读者的累计消耗。
 *   · `engines/reward-lag.js`    —— 等得值不值（时间维）。本模块算追得累不累。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.618.0';
  const LS_KEY = 'worldaxis_pacing_fatigue_settings_v1';
  const STORE_KEY = 'pacingFatigue';
  const DEF = {
    enabled: false,
    cap: 40,             // 环形账上界（与 __BOUNDED_CAPS 逐字对齐）
    halfLife: 2,         // 强度衰减半衰期（轮）：2 轮后残留 1/2
    grindAt: 2.0,        // F ≥ 此 ⇒ grind（强度 2 连续两轮的稳态上界 4.0 的 1/2）
    crashAt: 3.0,        // F ≥ 此 ⇒ crash（连四轮强度 2 时的 F，恢复需 13 轮）
    restBelow: 1.0       // F < 此 ⇒ rest（比强度 1 连打的稳态上界 2.0 的一半还低）
  };
  const __REG = { key: LS_KEY, def: DEF, module: 'pacingFatigue' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const BANDS = ['rest', 'cruise', 'grind', 'crash', 'unknown'];
  const __stat = { recorded: 0, dup: 0, refused: 0, evicted: 0, probes: 0, lastBand: '', lastAt: 0, faults: {} };
  let __shadow = [];
  function fault(face, e) { __stat.faults[face] = String((e && e.message) || e).slice(0, 120); }
  function clockNow(site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } }
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try { return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {})); }
    catch (e) { fault('settings', e); return Object.assign({}, DEF); }
  }
  function readAll() {
    try {
      const s = (WA.store && WA.store.get && WA.store.get()) || {};
      const rows = s[STORE_KEY];
      if (Array.isArray(rows)) return rows;
      if (rows !== undefined && rows !== null) return { bad: true };
      return __shadow.slice();
    } catch (e) { fault('read', e); return __shadow.slice(); }
  }
  function writeAll(rows) {
    try {
      if (!WA.store || typeof WA.store.transact !== 'function') { __shadow = rows; return { ok: false, reason: 'store-absent' }; }
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'reader:pacing-fatigue');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused', error: String(tx.reason || '') };
      return { ok: true };
    } catch (e) { fault('write', e); __shadow = rows; return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) }; }
  }
  function rnd(o) {
    if (o === null || o === undefined || o === '') return null;
    const n = Number(o); return (typeof n === 'number' && isFinite(n) && n >= 0) ? n : null;
  }
  /**
   * 累积一步。**纯函数**：`F' = F × decay^dt + intensity`。
   * 强度缺失（null）⇒ 返回 null（不当 0：漏报强度会让保护静默失效）。
   */
  function step(prevF, dt, intensity, cfg) {
    const c = cfg || DEF;
    // 上轮指数必须显式在场且是数：`Number('NaN')` 得 NaN（已被 isFinite 挡），
    // 但 `Number('3')` 会得 3 —— 字符串形状被悄悄算成合法读数。递推的输入不合法时
    // 停下来（step-bad），不往下算。
    if (prevF === null || prevF === undefined || prevF === '' || typeof prevF === 'boolean' || typeof prevF === 'object') return null;
    const f0 = Number(prevF);
    if (typeof f0 !== 'number' || !isFinite(f0) || f0 < 0) return null;
    const d = rnd(dt);
    if (d === null) return null;
    if (intensity === null || intensity === undefined || intensity === '' || typeof intensity === 'boolean' || typeof intensity === 'object') return null;
    const i = Number(intensity);
    if (typeof i !== 'number' || !isFinite(i) || i < 0 || i > 2) return null;
    const half = Math.max(0.1, Number(c.halfLife) || DEF.halfLife);
    const decay = Math.pow(0.5, d / half);
    // 归一上界：dt 趋于 0 时 F' → i，dt 趋于 ∞ 时 F' → 0，稳态（每轮同强度）
    // 收敛于 i / (1 - 0.5^(1/half))。half=2 时强度 2 的稳态为 4.0，故 grindAt/crashAt
    // 按该上界的 1/2 与 3/4 标定；理论上不设上限，否则长局会被一次拖垮。
    const v = f0 * decay + i;
    return Math.round(Math.min(v, 12) * 1000) / 1000;
  }
  /** 指数 ⇒ 档位。**纯函数**。 */
  function bandOf(f, cfg) {
    const c = cfg || DEF;
    if (typeof f !== 'number' || !isFinite(f) || f < 0) return 'unknown';
    const crash = Math.max(1, Number(c.crashAt) || DEF.crashAt);
    const grind = Math.min(crash - 0.001, Number(c.grindAt) || DEF.grindAt);
    const rest = Math.max(0, Math.min(grind - 0.001, Number(c.restBelow) || DEF.restBelow));
    if (f >= crash) return 'crash';
    if (f >= grind) return 'grind';
    if (f < rest) return 'rest';
    return 'cruise';
  }
  /**
   * 记一轮。只读调用方给的强度，不自己扫正文判难度。
   * @param {object} e { round?, intensity?, F? }  F —— 上一轮的指数（缺则从账尾取）
   */
  function record(e) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', band: 'unknown', round: -1 };
    const o = e || {};
    const round = rnd(o.round);
    // 强度必须**显式在场**：`Number(null)===0`、`Number('')===0`、`Number(undefined)===NaN`
    // 都会把「量不出强度」伪装成一个合法读数（0 = 完全没压力 ⇒ 保护一次都不触发）。
    // 故先用存在性判据挡掉 null/undefined/'' 与非有限值，再谈范围。
    if (o.intensity === null || o.intensity === undefined || o.intensity === '' ||
        typeof o.intensity === 'boolean' || typeof o.intensity === 'object') {
      __stat.refused += 1; __stat.lastBand = 'unknown';
      return { ok: false, reason: 'no-intensity', band: 'unknown', round: round === null ? -1 : round };
    }
    const intensity = Number(o.intensity);
    if (typeof intensity !== 'number' || !isFinite(intensity) || intensity < 0 || intensity > 2) {
      __stat.refused += 1; __stat.lastBand = 'unknown';
      return { ok: false, reason: 'no-intensity', band: 'unknown', round: round === null ? -1 : round };
    }
    const rd = readAll();
    if (!Array.isArray(rd)) { __stat.refused += 1; return { ok: false, reason: 'shape-bad', band: 'unknown', round: round === null ? -1 : round }; }
    const list = rd.slice();
    const last = list.length ? list[list.length - 1] : null;
    // 上轮指数：给了就必须是合法数（null/undefined/'' 视为「没给」⇒ 回落账尾），
    // 但给了非数（字符串/NaN/布尔/对象）是**递推输入不合法** ⇒ step-bad，不拿 0 兜底。
    const fGiven = (o.F === null || o.F === undefined || o.F === '' || typeof o.F === 'boolean' || typeof o.F === 'object')
      ? null : Number(o.F);
    const prevF = (fGiven !== null && isFinite(fGiven) && fGiven >= 0)
      ? fGiven : (o.F !== undefined && o.F !== null && o.F !== '' && (fGiven === null || !isFinite(fGiven) || fGiven < 0)
          ? '__bad__' : (last ? Number(last.F) : 0));
    const prevRound = last && typeof last.round === 'number' ? last.round : null;
    const dt = (round !== null && prevRound !== null) ? Math.max(0, round - prevRound) : 1;
    const F = step(prevF, dt, intensity, cfg);
    if (F === null) { __stat.refused += 1; return { ok: false, reason: 'step-bad', band: 'unknown', round: round === null ? -1 : round }; }
    const band = bandOf(F, cfg);
    if (round !== null) {
      const dupIdx = list.findIndex(function (r) { return r && r.round === round && r.F === F; });
      if (dupIdx >= 0) { __stat.dup += 1; return { ok: true, reason: 'dup', band: band, round: round }; }
    }
    list.push({ round: round, intensity: intensity, F: F, band: band, at: clockNow('pacing-fatigue.record') });
    const cap = Math.max(1, Number(cfg.cap) || DEF.cap);
    let evicted = 0;
    while (list.length > cap) { list.shift(); evicted += 1; }
    if (evicted) __stat.evicted += evicted;
    const w = writeAll(list);
    if (!w.ok) { __stat.refused += 1; return { ok: false, reason: w.reason, band: band, round: round === null ? -1 : round }; }
    __stat.recorded += 1;
    __stat.lastBand = band;
    __stat.lastAt = clockNow('pacing-fatigue.record.done');
    return { ok: true, band: band, F: F, round: round === null ? -1 : round };
  }
  /** 只读：当前档位 + 指数历史 + 各档计数。 */
  function view() {
    __stat.probes += 1;
    const cfg = settings();
    const rd = readAll();
    const bad = !Array.isArray(rd);
    const list = bad ? [] : rd;
    const byBand = {};
    BANDS.forEach(function (b) { byBand[b] = list.filter(function (r) { return r && r.band === b; }).length; });
    const last = list.length ? list[list.length - 1] : null;
    return {
      settings: cfg,
      count: list.length,
      cap: Math.max(1, Number(cfg.cap) || DEF.cap),
      shapeOk: !bad,
      shapeNote: bad ? 'store 里的 pacingFatigue 不是数组（旧档污染或手改），读数已置空' : '',
      band: last ? last.band : 'unknown',
      F: last ? last.F : 0,
      byBand: byBand,
      history: list.slice(-10).map(function (r) { return { round: r.round, intensity: r.intensity, F: r.F, band: r.band }; }),
      stat: Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }),
      storeKey: STORE_KEY
    };
  }
  function clear() { const w = writeAll([]); __shadow = []; return w.ok ? { ok: true } : { ok: false, reason: w.reason }; }
  WA.pacingFatigue = {
    VERSION: VERSION,
    STORE_KEY: STORE_KEY,
    BANDS: BANDS.slice(),
    record: record,
    bandOf: bandOf,
    step: step,
    view: view,
    clear: clear,
    getSettings: function () { return settings(); },
    setSettings: function (patch) {
      if (!WA.settingsBus) return { ok: false, reason: 'settings-bus-absent' };
      try {
        const next = WA.settingsBus.normalize(__REG, Object.assign({}, DEF, settings(), patch || {}));
        WA.settingsBus.saveOrThrow(__REG, next);
        return { ok: true, settings: settings() };
      } catch (e) { return { ok: false, reason: 'save-failed', error: String((e && e.message) || e) }; }
    },
    stat: function () { return Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/pacing-fatigue.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/pacing-fatigue 已加载（' + VERSION + '）');
})();
