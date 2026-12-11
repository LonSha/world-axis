/**
 * WorldAxis engines/thread-visibility.js (v2.618.0) — 线的可见度（EXV30-6）
 *
 * ── 它治什么（缺口，现场实测）────────────────────────────────────
 *   `foreshadow-tree` / `threads` 管世界里的线结构（埋了几条、各自成熟度），
 *   但**没有一处**算「这条线在读者眼里有多显眼」。现场：`threadVisibility` /
 *   `visibilityIndex` 在 engines|core|ui|tests **0 命中**。
 *
 *   后果：作者觉得「这条暗线埋了六轮该收了」，读者六轮里只在一句环境描写里
 *   见过它两次——收线时读者毫无印象，回收成了作者的独舞。这是「作者认为
 * * 很妙、读者完全没看见」那类失效的直接病根。
 *
 * ── 机制（一句说完）────────────────────────────────────────────
 *   按「这条线在读者视角出现过几处、每次隔着几轮、每次有多显眼」算一个
 *   0..1 的可见度指数，并映射四档（hidden / faint / clear / loud）。
 *   只读不推线，结果供 `director` 排序参考。
 *
 *   为什么「每次多显眼」是三维之一是本模块的关键：出现次数不等于被看见。
 *   夹在三千字动作场面里的一句 vs. 单独一句停顿——前者 readers 会滑过去。
 *   故每条线按 (mentions, maxGap, peakProminence) 三维合成，任一维缺失
 *   即报 unknown（不假设这条线没人看，也不假设人人都看见）。
 *
 * ── 九条否定式边界（本模块存在的全部理由）────────────────────────
 *   ① 默认**关闭**（`enabled:false`）：关闭时 `score()` 恒空 ⇒ 无注入变化。
 *   ② **不发明提及**：只统计调用方/注入面真实给过的 mentions，不自己扫正文。
 *   ③ **零模型调用**：纯本地加权。
 *   ④ **不推进任何线**：可见度低不代表要推进——收回还是继续埋是导演的决定，
 *      本模块只如实报「读者大概没看见」。
 *   ⑤ **阈值全可配且默认保守**：见 DEF；默认取「六轮内三次以上才叫 clear」。
 *   ⑥ **有界 + 截断可见**：`CAP` 条环形，丢最旧且报 `evicted`。
 *   ⑦ **读数失败如实标 error**：store 抛 ⇒ `faces.store='error'`，不当空账。
 *   ⑧ **不替 director 写档**：只读，永远不写 director 的排序。
 *   ⑨ **整段只写一个 store 键**（`threadVisibility`）。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `engines/foreshadow-tree.js` —— 线的**结构**（谁指向谁）。本模块算
 *     线的**读者可见性**。结构与可见性可以完全背离：结构完美的线读者可能
 *     一次都没看见，那不是 foreshadow-tree 的错。
 *   · `engines/director.js`        —— 排期。本模块给它一个只读的排序参考。
 *   · `engines/reader-memory.js`   —— 单条事实的冷热。本模块算一条**线**的
 *     聚合可见性（一条线 = 一组同域事实）。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.618.0';
  const LS_KEY = 'worldaxis_thread_visibility_settings_v1';
  const STORE_KEY = 'threadVisibility';
  const DEF = { enabled: false, cap: 32, clearMentions: 3, clearMaxGap: 6, faintProminence: 0.4, loudProminence: 0.7 };
  const __REG = { key: LS_KEY, def: DEF, module: 'threadVisibility' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const GRADES = ['hidden', 'faint', 'clear', 'loud'];
  const __stat = { scored: 0, refused: 0, evicted: 0, probes: 0, lastGrade: '', lastAt: 0, faults: {} };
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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'reader:threadVis');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused', error: String(tx.reason || '') };
      return { ok: true };
    } catch (e) { fault('write', e); __shadow = rows; return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) }; }
  }
  /** 可见度指数。**纯函数**：任一维缺失 ⇒ null（不当 0 也不当 1）。 */
  function indexOf(m, gap, prom, cfg) {
    const c = cfg || DEF;
    const mentions = Number(m);
    const maxGap = Number(gap);
    const peak = Number(prom);
    if (!isFinite(mentions) || !isFinite(maxGap) || !isFinite(peak)) return null;
    const clearMentions = Math.max(1, Number(c.clearMentions) || DEF.clearMentions);
    const clearMaxGap = Math.max(1, Number(c.clearMaxGap) || DEF.clearMaxGap);
    // 次数分量：越过大阈值即饱和（再多也堆不出更强的印象）。
    const a = Math.min(1, Math.max(0, mentions) / clearMentions);
    // 间隔分量：间隔超阈值即归零（六轮没提，读者已忘）。
    const b = Math.max(0, 1 - (Math.max(0, maxGap) / clearMaxGap));
    // 显眼度分量：线性（0..1）。
    const d = Math.max(0, Math.min(1, peak));
    if (a === 0 || b === 0) return 0;
    return Math.round((a * b * d) * 1000) / 1000;
  }
  /** 指数 ⇒ 档位。**纯函数**。 */
  function gradeOf(idx, cfg) {
    const c = cfg || DEF;
    if (typeof idx !== 'number' || !isFinite(idx)) return 'unknown';
    const loud = Math.max(0, Math.min(1, Number(c.loudProminence) || DEF.loudProminence));
    const faint = Math.max(0, Math.min(1, Number(c.faintProminence) || DEF.faintProminence));
    if (idx >= loud) return 'loud';
    if (idx >= faint) return 'clear';
    if (idx > 0) return 'faint';
    return 'hidden';
  }
  /**
   * 记/更一条线的观测。只读调用方给的 mentions，不自己扫正文。
   * @param {Array} rows [{ key, mentions, maxGap, peakProminence, what? }]
   */
  function observe(rows) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', rows: [] };
    const rd = readAll();
    if (!Array.isArray(rd)) { __stat.refused += 1; return { ok: false, reason: 'shape-bad', rows: [] }; }
    const list = rd.slice();
    const out = [];
    (Array.isArray(rows) ? rows : []).forEach(function (r0) {
      const key = String((r0 && r0.key) || '').slice(0, 48);
      if (!key) { out.push({ ok: false, reason: 'no-key' }); return; }
      const idx = indexOf(r0.mentions, r0.maxGap, r0.peakProminence, cfg);
      const grade = gradeOf(idx, cfg);
      if (idx === null) { out.push({ ok: false, reason: 'incomplete-dims', key: key }); return; }
      const rec = { key: key, what: String(r0.what || '').slice(0, 32), idx: idx, grade: grade, at: clockNow('thread-visibility.observe') };
      const oldIdx = list.findIndex(function (r) { return r && r.key === key; });
      if (oldIdx >= 0) list.splice(oldIdx, 1);
      list.push(rec);
      out.push({ ok: true, key: key, idx: idx, grade: grade });
    });
    const cap = Math.max(1, Number(cfg.cap) || DEF.cap);
    let evicted = 0;
    while (list.length > cap) { list.shift(); evicted += 1; }
    if (evicted) __stat.evicted += evicted;
    const w = writeAll(list);
    if (!w.ok) { __stat.refused += 1; return { ok: false, reason: w.reason, rows: out }; }
    __stat.scored += 1;
    const lastOk = out.filter(function (r) { return r.ok; });
    __stat.lastGrade = lastOk.length ? lastOk[lastOk.length - 1].grade : '';
    __stat.lastAt = clockNow('thread-visibility.observe.done');
    return { ok: true, rows: out };
  }
  /** 只读：全表 + 按档筛选。 */
  function view(opt) {
    __stat.probes += 1;
    const cfg = settings();
    const rd = readAll();
    const bad = !Array.isArray(rd);
    const list = bad ? [] : rd.slice();
    const want = (opt && opt.grade) ? String(opt.grade) : '';
    const byGrade = {};
    GRADES.forEach(function (g) { byGrade[g] = list.filter(function (r) { return r && r.grade === g; }).length; });
    byGrade.unknown = list.filter(function (r) { return !r || r.grade === 'unknown'; }).length;
    const rows = want ? list.filter(function (r) { return r && r.grade === want; }) : list;
    return {
      settings: cfg,
      count: list.length,
      cap: Math.max(1, Number(cfg.cap) || DEF.cap),
      shapeOk: !bad,
      shapeNote: bad ? 'store 里的 threadVisibility 不是数组（旧档污染或手改），读数已置空' : '',
      byGrade: byGrade,
      rows: rows.map(function (r) { return { key: r.key, what: r.what, idx: r.idx, grade: r.grade }; }),
      stat: Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }),
      storeKey: STORE_KEY
    };
  }
  function clear() { const w = writeAll([]); __shadow = []; return w.ok ? { ok: true } : { ok: false, reason: w.reason }; }

  /**
   * 按线聚合（V40 EXV40-03）。把本模块的观测挂到 `thread-index` 的行上。
   *
   * 为什么落在这里而不是新开一台引擎：四档词表（hidden/faint/clear/loud）、
   * 读数口径、开关与 store 键**都已经在本模块**。再开一台就得复制四档词表 ——
   * 第二份词表迟早与第一份漂移，这是本仓反复咬到过的病。
   *
   * 三条边界：
   *   ① **只认逐字相等的 key === lineKey**。不做前缀/子串模糊匹配：把「某条线索
   *      的可见度」冒充成「整条线的可见度」，比不显示更糟。
   *   ② 匹配不上的 key **逐条点名**进 `orphanKeys`（有界 50），不静默丢；条数另给
   *      `orphanTotal`——「挂不上」与「没有」必须分开。
   *   ③ 没有观测的线报 `grade:'unknown'` + `observed:false`。unknown 不是 hidden：
   *      前者是「没量过」，后者是「量过，读者看不见」。
   */
  function byLine(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cfg = settings();
    const rd = readAll();
    const bad = !Array.isArray(rd);
    const list = bad ? [] : rd.slice();
    const byKey = {};
    list.forEach(function (r) { if (r && r.key) byKey[String(r.key)] = r; });
    const used = {};
    const out = [];
    const counts = { hidden: 0, faint: 0, clear: 0, loud: 0, unknown: 0 };
    const byOwner = {};
    (Array.isArray(o.lines) ? o.lines : []).forEach(function (l0) {
      if (!l0 || !l0.lineKey) return;
      const key = String(l0.lineKey);
      const obs = byKey[key];
      if (obs) used[key] = true;
      const grade = obs ? String(obs.grade || 'unknown') : 'unknown';
      counts[grade] = (counts[grade] || 0) + 1;
      const owner = String(l0.owner || '');
      byOwner[owner] = (byOwner[owner] || 0) + 1;
      out.push({
        lineKey: key, owner: owner, title: String(l0.title || '').slice(0, 90),
        grade: grade, idx: obs && typeof obs.idx === 'number' ? obs.idx : null,
        what: obs ? String(obs.what || '').slice(0, 32) : '', observed: !!obs
      });
    });
    const orphans = list.filter(function (r) { return r && r.key && !used[String(r.key)]; });
    const cap = Math.max(1, Math.floor(Number(o.cap) || 200));
    return {
      ok: !bad,
      version: VERSION,
      enabled: !!cfg.enabled,
      shapeOk: !bad,
      shapeNote: bad ? 'store 里的 threadVisibility 不是数组（旧档污染或手改），读数已置空' : '',
      lines: out.slice(0, cap),
      total: out.length,
      counts: counts,
      byOwner: byOwner,
      observedTotal: list.length,
      orphanKeys: orphans.slice(0, 50).map(function (r) {
        return { key: String(r.key), grade: String(r.grade || 'unknown'), what: String(r.what || '').slice(0, 32) };
      }),
      orphanTotal: orphans.length,
      truncated: out.length > cap,
      hidden: Math.max(0, out.length - cap),
      cap: cap
    };
  }

  WA.threadVisibility = {
    VERSION: VERSION,
    STORE_KEY: STORE_KEY,
    GRADES: GRADES.slice(),
    observe: observe,
    indexOf: indexOf,
    gradeOf: gradeOf,
    view: view,
    byLine: byLine,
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
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/thread-visibility.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/thread-visibility 已加载（' + VERSION + '）');
})();
