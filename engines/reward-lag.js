/**
 * WorldAxis engines/reward-lag.js (v2.618.0) — 回报延迟（EXV30-7）
 *
 * ── 它治什么（缺口，现场实测）────────────────────────────────────
 *   `reader-memory` 答「这条还热不热」，`recall-cue` 答「冷掉的要不要唤起」。
 *   但两边都漏了一个更伤的问题：**读者等了多久才拿到回报**。
 *   现场：`rewardLag` / `payoffDelay` / `gratification` 在
 *   engines|core|ui|tests **0 命中**。`engines/routine-pacing.js` 系列管节奏快慢，
 *   可它不知道「这段节奏快，是因为上一轮的承诺到现在还没兑现」。
 *
 *   后果：作者第二十章埋的线，第四十章才收 —— 中间读者已经被四次新的
 *   「大消息」辗过，回收时新鲜感归零，长线伏笔整体失去胁迫力。系统看不见，
 *   因为它只记录「埋了」和「收了」，从不记录**两者相隔几轮**。
 *
 * ── 机制（一句说完）────────────────────────────────────────────
 *   对每条「承诺 → 兑现」对登记 `plantRound` 与 ` payoffRound`，算出兑现
 *   间隔 `lag`，再映射四档：ontime（窗口内兑现）/ late（超出窗口但仍兑了）/
 *   due（到期未兑，仍在可兑窗内）/ dead（超窗仍未兑 ⇒ 事实上烂尾）。
 *   纯读数，不改任何线。
 *
 *   为什么窗口取**两档**而不是一个常量：短承诺（本回合交点）和长线伏笔
 *   （跨十章）的合理间隔差一个量级，用一个常量必然一边全是 ontime、
 *   一边全是 dead。两档口径与 `reader-memory` 的 fresh/warm 分界同源，
 *   不引入第二套时间刻度。
 *
 * ── 四档与谁在用 ───────────────────────────────────────────────
 *   ontime —— 不作为，只记账（这是健康面，不刷存在感）。
 *   late  —— 兑现了但已凉：提示注入面在兑现场做一次轻唤起（recallCue 的活）。
 *   due   —— 到期未兑：交导演排序，提优先级，**不是**本模块去推线。
 *   dead  —— 超窗未兑：如实标「这条已不可信」，由导演决定收口还是弃置。
 *
 * ── 九条否定式边界（本模块存在的全部理由）────────────────────────
 *   ① 默认**关闭**（`enabled:false`）：关闭时 `note()` 空转 ⇒ store 逐字节一致。
 *   ② **不减任何世界内容**：只报档位。真提优先级的是导演，那有它的判据。
 *   ③ **零模型调用**：纯本地累计。
 *   ④ **不发明轮号**：plant/payoff 轮号由调用方给，缺则进 unknown。
 *   ⑤ **有界 + 截断可见**：`CAP` 条环形，丢最旧且报 `evicted`。
 *   ⑥ **同键同轮不重复记**：重复 `note()` 报 `dup`（swipe 同轮会重复触发）。
 *   ⑦ **读数失败如实标 error**：`faces[x]='error'`，不当 0 也不当 ontime。
 *   ⑧ **不替导演排序**：本模块报「凉了/烂了」，不报「该收哪条」。
 *   ⑨ **整段只写一个 store 键**（`rewardLag`）。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `engines/thread-visibility.js` —— 埋得显不显（表达维）。本模块算
 *     等得值不值（时间维）。一条线可以埋得很显（loud）却让人等了四十轮（dead）。
 *   · `engines/reader-memory.js` —— 单条事实的冷热。本模块算**两件事之间**的间隔。
 *   · `engines/recall-cue.js` —— late 到账后的轻唤起。本模块只判「是否 late」。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.618.0';
  const LS_KEY = 'worldaxis_reward_lag_settings_v1';
  const STORE_KEY = 'rewardLag';
  const DEF = {
    enabled: false,
    cap: 24,              // 环形账上界（与 __BOUNDED_CAPS 逐字对齐）
    dueFreshRounds: 2,    // 短承诺的合理窗（与 reader-memory fresh 同源）
    dueWarmRounds: 6,     // 长承诺的合理窗（与 reader-memory warm 同源）
    deadColdRounds: 16    // 超过此轮仍未兑 ⇒ dead（事实上烂尾）
  };
  const __REG = { key: LS_KEY, def: DEF, module: 'rewardLag' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const BANDS = ['ontime', 'late', 'due', 'dead', 'unknown'];
  const __stat = { noted: 0, dup: 0, refused: 0, evicted: 0, probes: 0, lastBand: '', lastAt: 0, faults: {} };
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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'reader:reward-lag');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused', error: String(tx.reason || '') };
      return { ok: true };
    } catch (e) { fault('write', e); __shadow = rows; return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) }; }
  }
  function rnd(o) {
    // 显式拒 null/undefined：Number(null) === 0，若不挡，'未兑现'会被读成第 0 轮兑现。
    if (o === null || o === undefined || o === '') return null;
    const n = Number(o); return (typeof n === 'number' && isFinite(n) && n >= 0) ? n : null;
  }
  /**
   * 延迟分档。**纯函数**。轮号任一缺失 ⇒ unknown。
   * @param {object} e { plant?, payoff?, now?, window? }
   *   window: 'short'|'long' —— 承诺类型；缺省按长线（保守，不冤枉长伏笔）
   */
  function lagOf(e) {
    const o = e || {};
    const plant = rnd(o.plant), payoff = rnd(o.payoff), now = rnd(o.now);
    const cfg = o.cfg || DEF;
    if (plant === null || now === null) return 'unknown';
    const win = String(o.window || 'long') === 'short' ? 'short' : 'long';
    const fresh = Math.max(0, Number(cfg.dueFreshRounds) || DEF.dueFreshRounds);
    const warm = Math.max(fresh, Number(cfg.dueWarmRounds) || DEF.dueWarmRounds);
    const deadAt = Math.max(warm, Number(cfg.deadColdRounds) || DEF.deadColdRounds);
    const budget = win === 'short' ? fresh : warm;
    if (payoff === null) {
      const waited = Math.max(0, now - plant);
      if (waited > deadAt) return 'dead';
      return waited > budget ? 'due' : 'ontime';
    }
    const lag = Math.max(0, payoff - plant);
    if (lag <= budget) return 'ontime';
    if (lag <= deadAt) return 'late';
    return 'dead';
  }
  /**
   * 登记一条「承诺 → 兑现」。同键只更新不追加（埋入与回收是同一件事两态）。
   * @param {object} e { key?, plant?, payoff?, round?, window?, what? }
   */
  function note(e) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', band: 'unknown', round: -1 };
    const o = e || {};
    const key = String(o.key || '').slice(0, 32);
    if (!key) { __stat.refused += 1; return { ok: false, reason: 'no-key', band: 'unknown', round: -1 }; }
    const plant = rnd(o.plant);
    if (plant === null) { __stat.refused += 1; return { ok: false, reason: 'no-plant-round', band: 'unknown', round: -1 }; }
    const payoff = rnd(o.payoff);
    const now = rnd(o.round);
    if (now === null) {
      try { now = WA.evolution && WA.evolution.roundOf && WA.evolution.roundOf((WA.store && WA.store.get && WA.store.get()) || {}); }
      catch (e2) { now = null; }
    }
    if (now === null) { __stat.refused += 1; return { ok: false, reason: 'no-round', band: 'unknown', round: -1 }; }
    const band = lagOf({ plant: plant, payoff: payoff, now: now, window: o.window, cfg: cfg });
    const lag = (payoff === null) ? null : Math.max(0, payoff - plant);
    const rd = readAll();
    if (!Array.isArray(rd)) { __stat.refused += 1; return { ok: false, reason: 'shape-bad', band: band, round: now }; }
    const list = rd.slice();
    const idx = list.findIndex(function (r) { return r && r.key === key; });
    if (idx >= 0) {
      const prev = list[idx];
      if (prev.plant === plant && prev.payoff === payoff) {
        __stat.dup += 1;
        return { ok: true, reason: 'dup', band: band, round: now };
      }
      list[idx] = { key: key, what: String(o.what || prev.what || '').slice(0, 40), plant: plant, payoff: payoff, lag: lag, band: band, window: String(o.window || prev.window || 'long'), at: clockNow('reward-lag.note') };
    } else {
      list.push({ key: key, what: String(o.what || '').slice(0, 40), plant: plant, payoff: payoff, lag: lag, band: band, window: String(o.window || 'long'), at: clockNow('reward-lag.note') });
    }
    const cap = Math.max(1, Number(cfg.cap) || DEF.cap);
    let evicted = 0;
    while (list.length > cap) { list.shift(); evicted += 1; }
    if (evicted) __stat.evicted += evicted;
    const w = writeAll(list);
    if (!w.ok) { __stat.refused += 1; return { ok: false, reason: w.reason, band: band, round: now }; }
    __stat.noted += 1;
    __stat.lastBand = band;
    __stat.lastAt = clockNow('reward-lag.note.done');
    return { ok: true, band: band, lag: lag, round: now };
  }
  /** 只读：全档位分布 + due/dead/late 三张点名表（健康面 ontime 不铺开）。 */
  function view() {
    __stat.probes += 1;
    const cfg = settings();
    const rd = readAll();
    const bad = !Array.isArray(rd);
    const list = bad ? [] : rd;
    const byBand = {};
    BANDS.forEach(function (b) { byBand[b] = list.filter(function (r) { return r && r.band === b; }).length; });
    function rowsOf(b) { return list.filter(function (r) { return r && r.band === b; }).slice(0, 8).map(function (r) { return { key: r.key, what: r.what, lag: r.lag, plant: r.plant, payoff: r.payoff }; }); }
    return {
      settings: cfg,
      count: list.length,
      cap: Math.max(1, Number(cfg.cap) || DEF.cap),
      shapeOk: !bad,
      shapeNote: bad ? 'store 里的 rewardLag 不是数组（旧档污染或手改），读数已置空' : '',
      byBand: byBand,
      ontime: rowsOf('ontime'),
      late: rowsOf('late'),
      due: rowsOf('due'),
      dead: rowsOf('dead'),
      stat: Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }),
      storeKey: STORE_KEY
    };
  }
  function clear() { const w = writeAll([]); __shadow = []; return w.ok ? { ok: true } : { ok: false, reason: w.reason }; }
  WA.rewardLag = {
    VERSION: VERSION,
    STORE_KEY: STORE_KEY,
    BANDS: BANDS.slice(),
    note: note,
    lagOf: lagOf,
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
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/reward-lag.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/reward-lag 已加载（' + VERSION + '）');
})();
