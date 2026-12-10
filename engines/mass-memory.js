/**
 * WorldAxis engines/mass-memory.js (v2.653.0) — EXV39-12 众人之忆
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   E2 组收口。前五台各有分工：
 *     07 无名之众   —— 有多少人
 *     08 人群传染   —— 情绪传多快
 *     09 目击者池   —— 谁看见了
 *     10 谣言天气   —— 这座城容易信什么
 *     11 陌生人脸   —— 无名者先有脸
 *   但它们都不回答最后一个问题：**一代人过去之后，这座城到底还记得那件事的什么。**
 *   开工前实测：`massMemory` 全仓 **0 命中**。
 *
 *   既有 `world-autobiography`（408 行）做的是**分章**（把世界史切成章节），
 *   `memory-entropy`（01）做的是**一个人**脑内的降质。**都不做「众人之忆」**：
 *   一座城对一件事的集体记忆，不是某一个人的记忆，也不是章节标题。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `massMemory.hold({ event, marks, witnesses, dread })` —— 让一件事进了集体记忆
 *   `massMemory.pass({ event }, years, opts)`              —— 过 n 年，看集体记忆变成什么
 *   `massMemory.read({ event })`                          —— 此刻集体记忆还剩什么
 *
 *     集体记忆由**三个来源**共同决定（这是本台与 01 的根本区别）：
 *       ① 参与者留下的是**记号**（不是文本）：碑、地名、节令、忌讳、童谣
 *       ② 目击人数决定**可信度**（借用 09 的语义，但**不读它**：本台自己算）
 *       ③ 那件事造成的**怕**决定它被讲多少遍
 *
 *     每过一个「世代」（`genYears`，默认 25 年）：
 *       带文字来源（碑/书）⇒ **只掉细节不掉骨架**（还可考）
 *       纯口传          ⇒ 每代掉**一个记号**（最终只剩一个地名或一句童谣）
 *       怕很高（≥ dreadKeep）⇒ 每代**少掉一半**（恐惧让记忆顽固）
 *       目击者上千      ⇒ 免疫掉一代（「都看见了」的事最难被抹掉）
 *
 * ── 十条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时全部写口回 `disabled`。
 *   ② **零模型调用**：整数取整 + 封闭表，逐字节可复现。
 *   ③ **不发明记号**：掉记号只做**删**，永不加新的（记忆不会自己长出碑来）。
 *   ④ **不越过 01**：本台不读 `memoryEntropy`，也不写它的容器 ——
 *      一个人会忘和一座城会忘是**两件事**（前者是降质，后者是流失）。
 *   ⑤ **不留空**：掉到最后一个记号就**停住**（`floor: true`）——
 *      一座城不会把一件事忘得干干净净，总会剩一个地名。
 *   ⑥ **单调**：`years` 增大时记号数**只减不增**（专锁 D 组逐档核对）。
 *   ⑦ **有界**：记号数 ≤ `maxMarks`；事件数 ≤ `maxEvents`。
 *   ⑧ **空态分五种**：模块关着 / 事件没记过 / 记号不认识 / 年份不可信 / 没给记号。
 *   ⑨ **只写一个 store 键**（`massMemory`），不碰 `chronicle` / `memoryEntropy`。
 *   ⑩ **可复算**：`pass()` 返回**每一代**掉了哪个记号，人能逐代核对。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `memory-entropy`（01）—— **一个人**脑内的降质（clear→drift→gist→mood）。
 *   · `world-autobiography` —— **分章**（把世界史切成章节）。
 *   · 本台               —— **一座城**过了一代还记得什么（记号的流失）。
 *   三者可同时开：01 管个人，本台管集体，autobiography 管章目。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_mass_memory_settings_v1';
  const STORE_KEY = 'massMemory';

  /**
   * 集体记忆的**载体记号**（封闭表）。每一类都回答「这座城怎么记得」：
   *   stele 碑（带文字，最耐久）· book 书（带文字）· place 地名 · festival 节令
   *   taboo 忌讳 · ballad 童谣 · name 人名 · craft 手艺 · ruin 废墟
   * 带文字的（stele/book）掉得慢；其余靠人传，掉得快。
   */
  const MARKS = {
    stele: { word: '碑', textual: true, weight: 3 },
    book: { word: '书', textual: true, weight: 3 },
    place: { word: '地名', textual: false, weight: 2 },
    festival: { word: '节令', textual: false, weight: 2 },
    taboo: { word: '忌讳', textual: false, weight: 2 },
    ballad: { word: '童谣', textual: false, weight: 1.5 },
    name: { word: '人名', textual: false, weight: 1.5 },
    craft: { word: '手艺', textual: false, weight: 1 },
    ruin: { word: '废墟', textual: false, weight: 1 }
  };
  const MARK_KEYS = Object.keys(MARKS);

  const DEF = { enabled: false, maxEvents: 48, maxMarks: 9, genYears: 25, dreadKeep: 0.7, witnessGlory: 1000 };
  const __REG = { key: LS_KEY, def: DEF, module: 'massMemory',
    bounds: { maxEvents: [4, 256], maxMarks: [2, 12], genYears: [5, 100], dreadKeep: [0.3, 0.95], witnessGlory: [10, 100000] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { holds: 0, passes: 0, refused: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('mass-memory'); } catch (e) { return Date.now(); }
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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'mass:memory');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }
  function findRow(rows, event) {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].event === event) return rows[i];
    return null;
  }
  function wordsOf(marks) { return (marks || []).map(function (m) { return (MARKS[m] || {}).word || m; }); }
  function hasTextual(marks) {
    return (marks || []).some(function (m) { return MARKS[m] && MARKS[m].textual; });
  }

  /**
   * 跑 n 代，逐代记录掉了哪个记号。
   *
   * 规则（**优先级从高到低**，一旦某条命中就不再叠加）：
   *   ① 目击者 ≥ witnessGlory ⇒ 这一代**一个都不掉**（「都看见了」最难抹）
   *   ② 有文字载体（碑/书）   ⇒ 这一代**不掉**（还可考）
   *   ③ 怕 ≥ dreadKeep       ⇒ 这一代**少掉一半**（恐惧让记忆顽固 → 掉落数 = ceil(base/2) 但最多 1）
   *   ④ 纯口传               ⇒ 这一代**掉一个**（取权重最低的那个 —— 先丢最不起眼的）
   * ④ 之后若只剩 1 个 ⇒ **停住**（边界 ⑤：一座城不会忘得干干净净）
   *
   * ⚠ 为什么「先丢权重最低的」：人忘记一件事是从细节开始的（手艺、废墟先没，
   *   地名、忌讳最后没）。若反过来先丢最重记号，剩下的就只剩鸡毛蒜皮 —— 那不是遗忘，是扭曲。
   */
  function runGenerations(marks, gens, cfg, witnesses, dread) {
    let cur = (marks || []).slice();
    const log = [];
    const textual = hasTextual(cur);
    const glory = witnesses >= Math.max(10, Number(cfg.witnessGlory) || DEF.witnessGlory);
    const keep = dread >= (Number(cfg.dreadKeep) || DEF.dreadKeep);

    for (let g = 1; g <= gens; g++) {
      if (cur.length <= 1) { log.push({ gen: g, dropped: null, left: cur.length, why: 'floor' }); continue; }
      if (glory) { log.push({ gen: g, dropped: null, left: cur.length, why: 'witnessed-by-many' }); continue; }
      if (textual) { log.push({ gen: g, dropped: null, left: cur.length, why: 'textual' }); continue; }
      // 纯口传：掉一个（怕的时候少掉一半 → 这一代偶尔不掉）
      if (keep && g % 2 === 0) { log.push({ gen: g, dropped: null, left: cur.length, why: 'dread-holds' }); continue; }
      // 取权重最低的记号丢掉（同权重取更靠后的：越晚出现的先忘）
      let pick = 0;
      for (let i = 1; i < cur.length; i++) {
        const wi = (MARKS[cur[i]] || {}).weight || 0;
        const wp = (MARKS[cur[pick]] || {}).weight || 0;
        if (wi < wp) pick = i;
        else if (wi === wp) pick = i;
      }
      const dropped = cur[pick];
      cur = cur.slice(0, pick).concat(cur.slice(pick + 1));
      log.push({ gen: g, dropped: dropped, droppedWord: (MARKS[dropped] || {}).word || dropped, left: cur.length, why: 'oral' });
    }
    return { marks: cur, log: log };
  }

  /** 让一件事进入集体记忆。 */
  function hold(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const event = clean(s.event, 48);
    if (!event) { stat.refused++; stat.lastReason = 'missing-event'; return { ok: false, reason: 'missing-event' }; }
    const raw = Array.isArray(s.marks) ? s.marks : null;
    if (!raw || !raw.length) {
      stat.refused++; stat.lastReason = 'missing-marks';
      return { ok: false, reason: 'missing-marks', note: '一件事至少要留下一处痕迹（碑/地名/童谣…），否则它进不了集体记忆' };
    }
    const bad = raw.filter(function (m) { return MARK_KEYS.indexOf(String(m)) < 0; });
    if (bad.length) {
      stat.refused++; stat.lastReason = 'bad-mark';
      return { ok: false, reason: 'bad-mark', bad: bad.slice(0, 5), allowed: MARK_KEYS.slice() };
    }
    const capM = Math.max(2, Number(cfg.maxMarks) || DEF.maxMarks);
    const marks = [];
    raw.forEach(function (m) { const k = String(m); if (marks.indexOf(k) < 0 && marks.length < capM) marks.push(k); });

    const capE = Math.max(4, Number(cfg.maxEvents) || DEF.maxEvents);
    const cur = rowsNow();
    const stored = cur.ok ? findRow(cur.rows, event) : null;
    if (!stored && cur.ok && cur.rows.length >= capE) {
      stat.refused++; stat.lastReason = 'too-many-events';
      return { ok: false, reason: 'too-many-events', cap: capE, got: cur.rows.length };
    }
    const witnesses = Math.max(0, Math.floor(Number(s.witnesses) || 0));
    const dread = clamp01(s.dread);
    const out = { ok: true, event: event, marks: marks.slice(), words: wordsOf(marks),
      textual: hasTextual(marks), witnesses: witnesses, dread: dread,
      durable: hasTextual(marks) || witnesses >= (Number(cfg.witnessGlory) || DEF.witnessGlory),
      note: hasTextual(marks) ? '有碑/书 —— 细节会淡，骨架不会散'
        : (witnesses >= (Number(cfg.witnessGlory) || DEF.witnessGlory) ? '上千人亲眼看见 —— 最难被抹掉' : '纯口传 —— 每代要掉一处') };
    if (cur.ok) {
      const kept = cur.rows.filter(function (r) { return !r || r.event !== event; });
      kept.push({ event: event, marks: marks, witnesses: witnesses, dread: dread,
        heldAt: (stored && stored.heldAt) || now(), at: now() });
      const w = writeAll(kept);
      if (!w.ok) out.persist = w.reason;
    } else { out.persist = cur.reason || 'read-bad'; }
    stat.holds++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 过 n 年：看集体记忆变成什么。 */
  function pass(spec, years) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const event = clean(s.event, 48);
    if (!event) { stat.refused++; stat.lastReason = 'missing-event'; return { ok: false, reason: 'missing-event' }; }
    const y = Number(years);
    if (!isFinite(y) || y < 0) {
      stat.refused++; stat.lastReason = 'year-unknown';
      return { ok: false, reason: 'year-unknown', note: '年份必须是非负数' };
    }
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, event);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }

    const gen = Math.max(5, Math.min(100, Number(cfg.genYears) || DEF.genYears));
    const gens = Math.floor(y / gen);
    // ⑥ 单调：只增不减（按已记住的记号重跑，不会因为「报更小的年份」而把记号加回来）
    const r = runGenerations(stored.marks || [], gens, cfg, stored.witnesses || 0, stored.dread || 0);

    const kept = cur.rows.filter(function (x) { return !x || x.event !== event; });
    kept.push(Object.assign({}, stored, { marks: r.marks, lastYears: y, lastGens: gens, at: now() }));
    const w = writeAll(kept);
    const floor = r.marks.length <= 1;
    const out = { ok: true, event: event, years: y, genYears: gen, generations: gens,
      before: (stored.marks || []).length, after: r.marks.length,
      marks: r.marks.slice(), words: wordsOf(r.marks), log: r.log,
      floor: floor, textual: hasTextual(stored.marks || []),
      note: floor ? '只剩最后一处痕迹（' + wordsOf(r.marks).join('') + '）—— 再也不会更少了'
        : (gens === 0 ? '还不到一代（' + y + ' 年 < ' + gen + ' 年）' : '') };
    if (!w.ok) out.persist = w.reason;
    stat.passes++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 只读：这件事此刻在集体记忆里还剩什么。 */
  function read(spec) {
    const cfg = settings();
    const s = (spec && typeof spec === 'object') ? spec : { event: spec };
    const event = clean(s.event, 48);
    if (!event) return { ok: false, reason: 'missing-event' };
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const row = findRow(cur.rows, event);
    if (!row) return { ok: false, reason: 'not-tracked' };
    const marks = (row.marks || []).slice();
    return { ok: true, event: event, marks: marks, words: wordsOf(marks),
      textual: hasTextual(marks), witnesses: row.witnesses || 0, dread: row.dread || 0,
      floor: marks.length <= 1, lastYears: row.lastYears || 0 };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    let textual = 0, oral = 0, atFloor = 0;
    rows.forEach(function (r) {
      if (!r) return;
      if (hasTextual(r.marks || [])) textual++; else oral++;
      if ((r.marks || []).length <= 1) atFloor++;
    });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 massMemory 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      events: rows.length,
      textual: textual,
      oral: oral,
      atFloor: atFloor,
      markWords: MARK_KEYS.map(function (k) { return { key: k, word: MARKS[k].word, textual: MARKS[k].textual, weight: MARKS[k].weight }; }),
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.massMemory = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    MARKS: MARK_KEYS.map(function (k) { return { key: k, word: MARKS[k].word, textual: MARKS[k].textual, weight: MARKS[k].weight }; }),
    hold: hold,
    pass: pass,
    read: read,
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
    runGenerations: runGenerations,
    wordsOf: wordsOf,
    hasTextual: hasTextual,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/mass-memory.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/mass-memory 已加载（' + VERSION + '）');
  }
})();
