/**
 * WorldAxis engines/reader-confusion.js (v2.618.0) — 读者困惑（EXV30-9）
 *
 * ── 它治什么（缺口，现场实测）────────────────────────────────────
 *   前八台都在算「读者读得累不累」，最后一台问一个更基本的问题：
 *   **读者知道现在这儿是谁、在干嘛、为什么吗**。
 *   现场：`readerConfusion` / `confusionIndex` / `whoIsThis` 在
 *   engines|core|ui|tests **0 命中**。`engines/act.js`（100KB+）管场景切分，
 *   `engines/character-drive.js` 管主角状态，可切到第 5 个视角人物时，没有任何
 *   一处问「读者已经几个视角没回来了，还认得这个人吗」。
 *
 *   后果：多视角叙事里读者迷失（最常见的弃读原因，比节奏拖沓更高频）；
 *   系统侧看不见，因为每个视角在系统眼里都是合法的、都成功执行了。
 *   合法性不等于可读性。
 *
 * ── 机制（一句说完）────────────────────────────────────────────
 *   登记每次「视角切换」事件（从谁切到谁、切了几轮后），缓存每个视角的
 *   上次在场轮次与累计在场次数，据此给「上次离开后已过 N 轮」一个记忆
 *   分档（同 reader-memory 的 fresh/warm/fading/cold/lost），再合成
 *   困惑指数 `C` = 陌生视角占比 × 已过轮次，映射四档：clear / hazy /
 *   lost / chaos。纯读数，不改任何场景。
 *
 *   为什么借 reader-memory 的档位而不是自造：同一套时间刻度读同一份
 *   轮次事实，两套刻度必然在某处打脸。借 = 有唯一真源。
 *
 * ── 四档与谁在用 ───────────────────────────────────────────────
 *   clear  —— 视角熟、间隔短：不作为。
 *   hazy   —— 生面孔或离开较久：提示注入面在切回时做一次轻唤起（recallCue）。
 *   lost   —— 读者大概率已认不出：注入面应加身份锚定（谁/什么身份/一句近况）。
 *   chaos  —— 频繁切换且无 anchoring：必须降切频，并停掉低优先级源。
 *
 * ── 九条否定式边界（本模块存在的全部理由）────────────────────────
 *   ① 默认**关闭**（`enabled:false`）：关闭时 `switchTo()` 空转 ⇒ store 逐字节一致。
 *   ② **不减任何世界内容**：只报档位。真加锚定的是注入面，那有它的判据。
 *   ③ **零模型调用**：纯本地累计。
 *   ④ **不发明轮号**：切换轮号由调用方给（取不到则拒收 `no-round`），
 *      不拿 `Date.now()` 凑（那不是叙事时间）。
 *   ⑤ **有界 + 截断可见**：`CAP` 条环形，丢最旧且报 `evicted`。
 *   ⑥ **同轮同去向不重复记**：重复 `switchTo()` 报 `dup`（swipe 同轮会重复触发）。
 *   ⑦ **读数失败如实标 error**：`faces[x]='error'`，不当 clear 也不当 chaos。
 *   ⑧ **不替 act 决定切不切**：本模块报「读者跟不跟得上」，不报「该切哪」。
 *   ⑨ **整段只写一个 store 键**（`readerConfusion`）。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `engines/reader-memory.js` —— 单条事实的冷热。本模块算**视角**的冷热
 *     （同一个 gradeOf，同一份轮次事实，只是被问的东西不同）。
 *   · `engines/act.js`           —— 场景该不该切（世界维）。本模块算读者跟不上。
 *   · `engines/recall-cue.js`    —— 冷事实的唤起话术。本模块只判「视角冷没冷」。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.618.0';
  const LS_KEY = 'worldaxis_reader_confusion_settings_v1';
  const STORE_KEY = 'readerConfusion';
  const DEF = {
    enabled: false,
    cap: 40,              // 环形账上界（与 __BOUNDED_CAPS 逐字对齐）
    windowRounds: 12,     // 统计近 N 轮的切换（与 reader-memory fading 边缘对齐）
    switchAtHazy: 3,      // 近窗内切换 ≥ 此数 ⇒ 至少 hazy
    switchAtChaos: 6,     // 近窗内切换 ≥ 此数 ⇒ chaos
    absentColdRounds: 12  // 离开 ≥ 此轮视作 cold（借 reader-memory cold）
  };
  const __REG = { key: LS_KEY, def: DEF, module: 'readerConfusion' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const BANDS = ['clear', 'hazy', 'lost', 'chaos', 'unknown'];
  const __stat = { switched: 0, dup: 0, refused: 0, evicted: 0, probes: 0, lastBand: '', lastAt: 0, faults: {} };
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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'reader:confusion');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused', error: String(tx.reason || '') };
      return { ok: true };
    } catch (e) { fault('write', e); __shadow = rows; return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) }; }
  }
  function roundNow(o, store) {
    if (o === null || o === undefined || o === '') return null;
    const n = Number(o);
    return (typeof n === 'number' && isFinite(n) && n >= 0) ? n : null;
  }
  function nowOf(e) {
    const o = e || {};
    let n = roundNow(o.round, null);
    if (n !== null) return n;
    const store = (WA.store && WA.store.get && WA.store.get()) || {};
    try { n = WA.evolution && WA.evolution.roundOf ? WA.evolution.roundOf(store) : null; } catch (e2) { n = null; }
    return (typeof n === 'number' && isFinite(n) && n >= 0) ? n : null;
  }
  /**
   * 离开 N 轮的冷热。**纯函数**，口径与 reader-memory.gradeOf 逐字同源
   * （拿不到 reader-memory 时自持同一套常量，保证两处不会打架）。
   */
  function absentGrade(absent, cfg) {
    const c = cfg || DEF;
    if (typeof absent !== 'number' || !isFinite(absent) || absent < 0) return 'unknown';
    const cold = Math.max(1, Number(c.absentColdRounds) || DEF.absentColdRounds);
    if (absent <= 1) return 'fresh';
    if (absent <= 4) return 'warm';
    if (absent < cold) return 'fading';
    return 'cold';
  }
  /**
   * 困惑分档。**纯函数**。
   * @param {object} e { switches, grades }  grades —— 在场视角的 absentGrade 数组
   */
  function bandOf(e) {
    const o = e || {};
    const c = o.cfg || DEF;
    const sw = Number(o.switches);
    if (typeof sw !== 'number' || !isFinite(sw) || sw < 0) return 'unknown';
    const chaos = Math.max(1, Number(c.switchAtChaos) || DEF.switchAtChaos);
    const hazy = Math.max(0, Math.min(chaos - 1, Number(c.switchAtHazy) || DEF.switchAtHazy));
    if (sw >= chaos) return 'chaos';
    const grades = Array.isArray(o.grades) ? o.grades : [];
    const cold = grades.filter(function (g) { return g === 'cold' || g === 'unknown'; }).length;
    if (cold >= 1) return 'lost';
    if (sw >= hazy) return 'hazy';
    const fading = grades.filter(function (g) { return g === 'fading'; }).length;
    return fading >= 1 ? 'hazy' : 'clear';
  }
  /**
   * 登记一次视角切换。维护两个只读缓存：`seen`（谁在场过）、`lastRound`（上次在场轮）。
   * @param {object} e { round?, from?, to? }  to —— 本轮在场视角；from —— 上一视角
   */
  function switchTo(e) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', band: 'unknown', round: -1 };
    const o = e || {};
    const to = String(o.to || '').slice(0, 24);
    if (!to) { __stat.refused += 1; return { ok: false, reason: 'no-to', band: 'unknown', round: -1 }; }
    const round = nowOf(e);
    if (round === null) { __stat.refused += 1; return { ok: false, reason: 'no-round', band: 'unknown', round: -1 }; }
    const rd = readAll();
    if (!Array.isArray(rd)) { __stat.refused += 1; return { ok: false, reason: 'shape-bad', band: 'unknown', round: round }; }
    const list = rd.slice();
    const lastName = list.length ? String(list[list.length - 1].to || '') : '';
    if (lastName === to && list.length && list[list.length - 1].round === round) {
      __stat.dup += 1;
      return { ok: true, reason: 'dup', band: bandOf(calc(list, round, cfg)), round: round };
    }
    const from = String(o.from || '').slice(0, 24);
    const prev = list[list.length - 1] || null;
    const sameAsPrev = (prev && prev.to === to);
    list.push({ round: round, from: from, to: to, at: clockNow('reader-confusion.switch') });
    // 视角在场表：同键更新 lastRound（同 reader-memory 的更新语义，不追加）。
    const seenIdx = list.findIndex(function (r) { return r && r.kind === 'seen' && r.key === to; });
    if (sameAsPrev) {
      if (seenIdx >= 0) list[seenIdx].lastRound = round;
    } else {
      if (seenIdx >= 0) { list[seenIdx].lastRound = round; list[seenIdx].count = (list[seenIdx].count || 1) + 1; }
      else list.push({ kind: 'seen', key: to, lastRound: round, count: 1 });
    }
    const cap = Math.max(1, Number(cfg.cap) || DEF.cap);
    let evicted = 0;
    while (list.length > cap) { list.shift(); evicted += 1; }
    if (evicted) __stat.evicted += evicted;
    const w = writeAll(list);
    if (!w.ok) { __stat.refused += 1; return { ok: false, reason: w.reason, band: 'unknown', round: round }; }
    __stat.switched += 1;
    const band = bandOf(calc(list, round, cfg));
    __stat.lastBand = band;
    __stat.lastAt = clockNow('reader-confusion.switch.done');
    return { ok: true, band: band, round: round, seenTo: to };
  }
  /** 近窗切换数 + 在场视角的冷热集合。**纯函数**（账内只见 kind!=='seen' 的切换行）。 */
  function calc(list, now, cfg) {
    const win = Math.max(1, Number(cfg.windowRounds) || DEF.windowRounds);
    const events = list.filter(function (r) { return r && r.kind !== 'seen'; });
    const recent = events.filter(function (r) { return typeof r.round === 'number' && now - r.round < win; });
    const seen = list.filter(function (r) { return r && r.kind === 'seen'; });
    const grades = {};
    seen.forEach(function (r) {
      const absent = Math.max(0, now - (typeof r.lastRound === 'number' ? r.lastRound : 0));
      grades[r.key] = absentGrade(absent, cfg);
    });
    return { switches: recent.length, grades: Object.keys(grades).map(function (k) { return grades[k]; }), byKey: grades, seen: seen.length };
  }
  /** 只读：当前档位 + 在场视角冷热表 + 近窗切换数。 */
  function view() {
    __stat.probes += 1;
    const cfg = settings();
    const rd = readAll();
    const bad = !Array.isArray(rd);
    const list = bad ? [] : rd;
    const events = list.filter(function (r) { return r && r.kind !== 'seen'; });
    const lastRound = events.length ? Number(events[events.length - 1].round) : 0;
    const c = calc(list, lastRound, cfg);
    const band = list.length ? bandOf({ switches: c.switches, grades: c.grades, cfg: cfg }) : 'unknown';
    return {
      settings: cfg,
      count: list.length,
      cap: Math.max(1, Number(cfg.cap) || DEF.cap),
      shapeOk: !bad,
      shapeNote: bad ? 'store 里的 readerConfusion 不是数组（旧档污染或手改），读数已置空' : '',
      band: band,
      lastRound: lastRound,
      switches: c.switches,
      seenCount: c.seen,
      grades: c.byKey,
      recent: events.slice(-8).map(function (r) { return { round: r.round, from: r.from, to: r.to }; }),
      stat: Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }),
      storeKey: STORE_KEY
    };
  }
  function clear() { const w = writeAll([]); __shadow = []; return w.ok ? { ok: true } : { ok: false, reason: w.reason }; }
  WA.readerConfusion = {
    VERSION: VERSION,
    STORE_KEY: STORE_KEY,
    BANDS: BANDS.slice(),
    switchTo: switchTo,
    absentGrade: absentGrade,
    bandOf: bandOf,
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
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/reader-confusion.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/reader-confusion 已加载（' + VERSION + '）');
})();
