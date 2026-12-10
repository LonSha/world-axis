/**
 * WorldAxis engines/testimony-drift.js (v2.653.0) — EXV39-02 口述漂移
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K1「账会坏」的第二面。开工前实测：
 *     · `testimonyDrift` 全仓 **0 命中**。
 *     · `hearsay-trace.js`（V38）追的是**经过他人**的链：它要 `heard` / `listener`
 *       二元组，逐跳算 `driftChars` —— 那是「甲传给乙、乙传给丙」。
 *     · `memory-entropy.js`（EXV39-01）管**脑内自然变质**：记忆在没人提起时自己走样。
 *
 *   于是有一件最常见的事无人覆盖：**同一个人，对同一件事，说了第二遍、第三遍。**
 *   没有第二个人参与，也没有「很久没想起」，可话就是一次比一次不一样 ——
 *   第一次讲得细，第二次漏了细节，第三次自己给补了个说法，第四次那说法就成了「我记得」。
 *   三人成虎不是三个人开始的，是一个人说三遍开始的。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `testimonyDrift.retell({ id, text, emotion, exaggeration }, tellCount)` 返回
 *   **第 N 次复述的版本**，并记账：
 *
 *     漂移量 = 复述次数 × 基础步长 × (1 + 夸张倾向) ÷ 情绪抗磨
 *     偏移方向 **由第一次复述时产生的那点偏差定** —— 一旦偏了，后面越偏越远
 *     （这是本模块与「随机走样」的根本区别：漂移是**有方向的**，不是抖动）
 *
 *   三档手法（都作用在**上一次的版本**上，故必然单调累积）：
 *     ① 抹细节：把状语 / 修饰短语逐次删掉（「就在昨夜三更」→「昨夜」→ 删）
 *     ② 加断言：把「大概 / 好像 / 听说」这类不确定词逐次删掉（删词 = 更确定，不是加字）
 *     ③ 补角色：原话里的人称代词第一次出现时被替换成**具体名**（「他」→ 名），
 *        这是口述史最典型的「补一个说法」；名字由调用方给，**本模块不发明人名**
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时 `retell()` 回 `disabled`，原样不动。
 *   ② **零模型调用**：三档全是本地规则，逐字节可复现。
 *   ③ **不发明内容**：①② 是**删字**；③ 只把已有的代词换成**调用方给的**名字，
 *      名字缺 ⇒ 保留代词，不猜、不造。任何一步都不新增原文没有的内容词。
 *   ④ **有方向**：漂移方向在**第一次**复述时定死并写进账，此后只沿该方向加深；
 *      不许每次随机换方向（那叫抖动，不叫漂移）。
 *   ⑤ **单调累积**：`tellCount` 增大时，结果相对原话的差异量**单调不减**。
 *   ⑥ **原话永存**：`origin` 一经登记永不改写；`history` 记每一次的完整版本，
 *      可逐次回看「哪一遍开始变的」。
 *   ⑦ **有界**：每人每事只存最近 `maxTells` 次历史，超出的丢最旧并报 `evicted`。
 *   ⑧ **空态分四种**：模块关着 / 没登记过 / 次数不是正整数 / 轮号不可信 —— 四句话不同。
 *   ⑨ **只写一个 store 键**（`testimonyDrift`），不碰 `actors` / `chronicle`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `hearsay-trace`     —— 跨人的链（谁传给了谁）。
 *   · `memory-entropy`    —— 脑内的自然变质（没人提也在烂）。
 *   · 本模块              —— **同一个人**的重复复述（越说越像另一件事）。
 *   三者可同时开，结论各自独立；**互不调用、互不写对方的容器**。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_testimony_drift_settings_v1';
  const STORE_KEY = 'testimonyDrift';

  /** 三档手法（顺序即施加顺序，**改这里必须同步改专锁**）。 */
  const TRICKS = ['dropAdverbial', 'dropHedge', 'namePronoun'];
  /** 不确定词：删掉它们 = 语气变确定（不是加字）。长词在前，避免「大概」被「大」抢。 */
  const HEDGES = ['大概', '好像', '似乎', '听说', '据说', '想必', '多半', '恐怕', '估计', '约莫', '大约', '可能'];
  /** 状语位：以这些字起头、以这些字收尾的短块可被整块删掉（逐次删一个）。 */
  const ADV_HEAD = ['就在', '正是', '恰在', '当时', '那会儿', '当天', '那日'];
  /** 不确定的代词（③ 的替换对象；单字，避免误伤「他们」里的「他」→ 只换「他」不换「他们」）。 */
  const PRONOUNS = ['他', '她'];

  const DEF = { enabled: false, maxTells: 12, baseStep: 0.34, emotionWeight: 2.0 };
  const __REG = { key: LS_KEY, def: DEF, module: 'testimonyDrift',
    bounds: { maxTells: [3, 40], baseStep: [0.05, 1], emotionWeight: [1, 4] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { retells: 0, refused: 0, evicted: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('testimony-drift'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 400); }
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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'testimony:drift');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }

  // ── 三档手法（纯函数，逐档可单测）────────────────────────────────
  /** ① 抹细节：删掉一个状语块（以 ADV_HEAD 起头、到下一个标点前的短块）。 */
  function dropAdverbial(text) {
    const t = String(text);
    for (let i = 0; i < ADV_HEAD.length; i++) {
      const h = ADV_HEAD[i];
      const at = t.indexOf(h);
      if (at < 0) continue;
      // 块尾：下一个标点或句末
      let end = t.length;
      for (let k = at; k < t.length; k++) {
        if ('，。；！？,.;!?'.indexOf(t.charAt(k)) >= 0) { end = k + 1; break; }
      }
      const cut = t.slice(0, at) + t.slice(end);
      if (cut.replace(/[，。；！？\s]/g, '').length > 0) return cut;
    }
    return t;
  }
  /** ② 加断言：删掉一个不确定词（删词 = 更确定）。 */
  function dropHedge(text) {
    const t = String(text);
    for (let i = 0; i < HEDGES.length; i++) {
      const h = HEDGES[i];
      if (t.indexOf(h) < 0) continue;
      const cut = t.replace(h, '');
      if (cut.replace(/[，。；！？\s]/g, '').length > 0) return cut;
    }
    return t;
  }
  /** ③ 补角色：首次出现的代词换成调用方给的名字。名字缺 ⇒ 原样（不发明）。 */
  function namePronoun(text, name) {
    const nm = clean(name, 20);
    if (!nm) return String(text);
    const t = String(text);
    for (let i = 0; i < PRONOUNS.length; i++) {
      const p = PRONOUNS[i];
      const at = t.indexOf(p);
      if (at < 0) continue;
      // 「他们」/「她们」不换（那是复数，换成单名会改语义）
      if (t.charAt(at + 1) === '们') continue;
      return t.slice(0, at) + nm + t.slice(at + 1);
    }
    return t;
  }
  /**
   * 按第 n 次复述施加 n 档手法。
   * **每一档都作用在上一次的结果上**，故必然单调累积；n 只决定施加几档。
   */
  function applyRounds(origin, n, name) {
    let cur = String(origin);
    const applied = [];
    for (let i = 0; i < n; i++) {
      const trick = TRICKS[i % TRICKS.length];
      const next = trick === 'dropAdverbial' ? dropAdverbial(cur)
        : trick === 'dropHedge' ? dropHedge(cur)
        : namePronoun(cur, name);
      if (next !== cur) { cur = next; applied.push(trick); } else { applied.push(trick + ':noop'); }
    }
    return { text: cur, applied: applied };
  }
  /** 差异量：相对原话被改掉的字数（逐字符对齐太贵，用「共同前缀 + 共同后缀」估算）。 */
  function diffOf(origin, now) {
    const A = String(origin), B = String(now);
    if (A === B) return 0;
    let p = 0;
    while (p < A.length && p < B.length && A.charAt(p) === B.charAt(p)) p++;
    let s = 0;
    while (s < A.length - p && s < B.length - p && A.charAt(A.length - 1 - s) === B.charAt(B.length - 1 - s)) s++;
    return Math.max(0, A.length - p - s) + Math.max(0, B.length - p - s);
  }

  /**
   * 第 count 次复述。
   * @param {Object} spec { id, who, text, emotion, exaggeration, name }
   * @param {Number} count 第几次（正整数，从 1 起）
   */
  function retell(spec, count) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const id = clean(s.id, 60);
    const text = clean(s.text, 400);
    if (!id) { stat.refused++; stat.lastReason = 'missing-id'; return { ok: false, reason: 'missing-id' }; }
    if (!text) { stat.refused++; stat.lastReason = 'missing-text'; return { ok: false, reason: 'missing-text' }; }
    const n = Number(count);
    if (!isFinite(n) || n < 1 || Math.floor(n) !== n) {
      stat.refused++; stat.lastReason = 'bad-count';
      return { ok: false, reason: 'bad-count' };
    }

    const cur = rowsNow();
    let stored = null;
    if (cur.ok) {
      for (let i = cur.rows.length - 1; i >= 0; i--) {
        if (cur.rows[i] && cur.rows[i].id === id) { stored = cur.rows[i]; break; }
      }
    }
    const origin = (stored && stored.origin) ? stored.origin : text;

    // 情绪抗磨：越强越抗漂（与 memory-entropy 同一套常识，但本模块**不调它**）。
    const emotion = clamp01(s.emotion);
    const w = Math.max(1, Math.min(4, Number(cfg.emotionWeight) || DEF.emotionWeight));
    const resist = 1 + emotion * (w - 1);
    const step = Math.max(0.05, Math.min(1, Number(cfg.baseStep) || DEF.baseStep));
    const exag = clamp01(s.exaggeration);
    // 有效档数：次数 × 步长 × 夸张倾向 ÷ 抗磨 —— 向下取整，故必须攒够才进一档
    const rounds = Math.floor((n * step * (1 + exag)) / resist);

    const r = applyRounds(origin, Math.max(0, rounds), s.name);
    const diff = diffOf(origin, r.text);
    const prevDiff = (stored && isFinite(stored.diff)) ? stored.diff : 0;
    // 单调：已漂得更多就不许收回（收回等于「越说越准」，那是另一种病且本模块不建模）
    const finalText = diff >= prevDiff ? r.text : (stored && stored.text) || r.text;
    const finalDiff = Math.max(diff, prevDiff);

    const out = {
      ok: true,
      id: id,
      count: n,
      rounds: rounds,
      resist: Math.round(resist * 1000) / 1000,
      origin: origin,
      text: finalText,
      diff: finalDiff,
      applied: r.applied,
      monotonic: diff < prevDiff,
      firstDriftAt: (stored && stored.firstDriftAt) ? stored.firstDriftAt : (finalDiff > 0 ? n : null)
    };

    if (cur.ok) {
      const hist = (stored && Array.isArray(stored.history)) ? stored.history.slice() : [];
      const last = hist.length ? hist[hist.length - 1] : null;
      if (!last || last.text !== finalText) hist.push({ n: n, text: finalText, diff: finalDiff, at: now() });
      const cap = Math.max(3, Number(cfg.maxTells) || DEF.maxTells);
      while (hist.length > cap) { hist.shift(); stat.evicted++; }
      const kept = cur.rows.filter(function (x) { return !x || x.id !== id; });
      kept.push({ id: id, who: clean(s.who, 40), origin: origin, text: finalText, diff: finalDiff,
        tells: Math.max(n, (stored && isFinite(stored.tells)) ? stored.tells : 0),
        firstDriftAt: out.firstDriftAt, history: hist, at: now() });
      while (kept.length > 256) kept.shift();
      const w2 = writeAll(kept);
      if (!w2.ok) out.persist = w2.reason;
    } else {
      out.persist = cur.reason || 'read-bad';
    }
    stat.retells++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 只读：某一件事被说过几遍、每一遍长什么样。 */
  function trace(id) {
    const key = clean(id, 60);
    if (!key) return { ok: false, reason: 'missing-id' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const row = cur.rows.filter(function (x) { return x && x.id === key; })[0];
    if (!row) return { ok: false, reason: 'not-tracked' };
    return { ok: true, id: key, origin: row.origin, hers: (row.history || []).length,
      firstDriftAt: row.firstDriftAt, diff: row.diff, history: (row.history || []).slice() };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    let drifted = 0, cleanRows = 0;
    rows.forEach(function (r) { if (r && r.diff > 0) drifted++; else cleanRows++; });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 testimonyDrift 不是数组（旧档污染或手改）' : 'store 读不出（' + cur.reason + '）'),
      count: rows.length,
      drifted: drifted,
      clean: cleanRows,
      tricks: TRICKS.slice(),
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.testimonyDrift = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    TRICKS: TRICKS.slice(),
    retell: retell,
    trace: trace,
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
    /** 纯函数面（专锁直接测）：三档手法 + 差异量。 */
    dropAdverbial: dropAdverbial,
    dropHedge: dropHedge,
    namePronoun: namePronoun,
    applyRounds: applyRounds,
    diffOf: diffOf,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/testimony-drift.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/testimony-drift 已加载（' + VERSION + '）');
  }
})();