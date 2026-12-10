/**
 * WorldAxis engines/nostalgia-bias.js (v2.653.0) — EXV39-03 怀旧偏置
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K1「账会坏」的第三面：**同一件事，回忆的方向由当时的情绪定，不由事实定。**
 *   开工前实测：`nostalgiaBias` 全仓 **0 命中**。
 *     · `memory-entropy`（EXV39-01）管**变质程度**（清 → 偏 → 梗概 → 只剩感受），
 *       它不分好坏：变淡就是变淡，痛的事和甜的事按同一个半衰期烂。
 *     · `testimony-drift`（EXV39-02）管**说出口的偏移**（删状语、删不确定词、补人名），
 *       它也不分好坏：说三遍就是偏移三档。
 *
 *   于是缺了一件事：**偏置是有方向的，而且方向由情绪极性决定。**
 *   高兴的事越讲越好（「那天还不错」→「那天真好」→「那是我最好的日子」）；
 *   难受的事越讲越疼（「有点难过」→「很难过」→「一想起就喘不上气」）。
 *   这不是变质，也不是口误 —— 是**同一份账，被情绪反复描了一遍**。
 *   一个只有「衰减」的记忆系统，写不出「他越老越恨那个人」。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `nostalgiaBias.recall({ id, text, valence, intensity }, times)` 返回
 *   **第 times 次想起时的版本**，并记账：
 *
 *     偏置档数 = 次数 × 步长 × 强度 ÷ 抗磨        （向下取整，封顶 biasCap 档）
 *     valence > 0 ⇒ **玫瑰色**（往好里描）· valence < 0 ⇒ **伤疤化**（往痛里描）
 *     valence = 0 ⇒ **不偏**（中性事件本来就该原样记住，这是本模块的对照组）
 *
 *   三档手法（都作用在**上一次的版本**上，故必然单调累积）：
 *     ① 升格评价：把中性评价词换成同极性的强词（「不错」→「很好」/「难过」→「更难过」）
 *     ② 删对冲词：删掉削弱语气的词（「勉强 / 还算 / 有点 / 稍微」）—— 删词即加剧
 *     ③ 补一句评语：句尾追加一句**同极性**的追忆语（玫瑰色「现在想起来还是好的」/
 *        伤疤化「到现在还堵得慌」）；这是「补一个说法」，不是补一个事实
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时 `recall()` 回 `disabled`，原样不动。
 *   ② **零模型调用**：三档全是本地词表替换，逐字节可复现。
 *   ③ **不动事实**：原话里的**数字串一个不许少、不许改**（专锁 D 组逐条核对）；
 *      人名 / 地名不替换（本模块没有姓名表，也无权改）。只动**评价语**。
 *   ④ **有方向且方向固定**：`valence` 的符号在**第一次**登记时定死并写进账；
 *      此后 `valence` 若翻号，只更新显示、**不把已描过的往反方向拉回去**（记账写明）。
 *   ⑤ **单调累积**：`times` 增大时，结果相对原话的差异量**单调不减**。
 *   ⑥ **有上限**：最多 `biasCap` 档（默认 3）。到顶就不再加强 ——
 *      因为「无限变好」不是怀旧，是妄想；本模块只建模**有限度的**情绪重描。
 *   ⑦ **原话永存**：`origin` 一经登记永不改写；`history` 记每一版的完整文本。
 *   ⑧ **空态分四种**：模块关着 / 没登记过 / 次数不是正整数 / 事件 id 缺 —— 四句话不同。
 *   ⑨ **只写一个 store 键**（`nostalgiaBias`），不碰 `actors` / `chronicle` / `memoryEntropy`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `memory-entropy`   —— 变淡（不分好坏）。
 *   · `testimony-drift`  —— 说走样（不分好坏）。
 *   · 本模块             —— **分好坏**的重描（方向由 valence 定）。
 *   三者可同时开，同一件事会同时有「变淡 / 说走样 / 被描过」三份账，互不覆盖。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_nostalgia_bias_settings_v1';
  const STORE_KEY = 'nostalgiaBias';

  /** 三档手法（顺序即施加顺序，**改这里必须同步改专锁**）。 */
  const TRICKS = ['upgradeWord', 'dropSoften', 'appendRemark'];

  /** 玫瑰色：中性/弱评价 → 强评价（同极性升格）。 */
  const UP_POS = [['还不错', '很好'], ['不错', '很好'], ['还行', '挺好'], ['挺好', '特别好'],
    ['高兴', '格外高兴'], ['开心', '特别开心'], ['舒服', '很舒服'], ['顺利', '格外顺利'],
    ['热闹', '特别热闹'], ['暖和', '很暖和']];
  /** 伤疤化：中性/弱评价 → 强负面（同极性升格）。 */
  const UP_NEG = [['有点难过', '很难过'], ['难过', '更难过'], ['不太舒服', '很难受'], ['不舒服', '很难受'],
    ['有点疼', '疼得厉害'], ['疼', '钻心地疼'], ['不太好', '很不好'], ['失望', '彻底失望'],
    ['尴尬', '难堪'], ['冷', '冷得刺骨']];
  /** 对冲词：删掉即加剧（删词 ≠ 加字）。 */
  const SOFTEN = ['勉强', '还算', '稍微', '略微', '有些', '有点', '似乎', '多少'];
  /** 追忆语：句尾追加的**评价**（不是事实）。 */
  const REMARK_POS = '——现在想起来，那阵子真好。';
  const REMARK_NEG = '——到现在想起来，心里还堵得慌。';

  const DEF = { enabled: false, maxRows: 128, baseStep: 0.5, intensityWeight: 2.0, biasCap: 3 };
  const __REG = { key: LS_KEY, def: DEF, module: 'nostalgiaBias',
    bounds: { maxRows: [8, 256], baseStep: [0.1, 2], intensityWeight: [1, 4], biasCap: [1, 5] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { recalls: 0, refused: 0, evicted: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('nostalgia-bias'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 400); }
  function clamp01(v) { const n = Number(v); return isFinite(n) ? Math.max(0, Math.min(1, n)) : 0; }
  /** valence 夹到 [-1, 1]，0 是中性对照组。 */
  function clampPM(v) { const n = Number(v); return isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0; }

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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'nostalgia:bias');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }

  /** 原话里的全部数字串（边界 ③ 的判据：一个不许少）。 */
  function numbersOf(text) {
    const m = String(text).match(/\d+(?:\.\d+)?/g);
    return m ? m : [];
  }

  /** 程度副词：替换前若目标词已带程度前缀，就不许再叠（防「很更难过」「挺特别热闹」这类病句）。 */
  const DEGREE = ['很', '挺', '太', '最', '更', '极', '特别', '格外', '非常', '相当', '十分', '尤其', '分外'];
  function hasDegreeBefore(t, at) {
    for (let i = 0; i < DEGREE.length; i++) {
      const d = DEGREE[i];
      if (at >= d.length && t.slice(at - d.length, at) === d) return true;
    }
    return false;
  }

  // ── 三档手法（纯函数，逐档可单测）────────────────────────────────
  /** ① 升格评价：按极性把第一个命中的中性评价换成强词。已带程度词则跳过（不叠副词）。 */
  function upgradeWord(text, valence) {
    const t = String(text);
    const table = valence >= 0 ? UP_POS : UP_NEG;
    for (let i = 0; i < table.length; i++) {
      const from = table[i][0], to = table[i][1];
      const at = t.indexOf(from);
      if (at < 0) continue;
      if (hasDegreeBefore(t, at)) continue;      // 已带程度词 ⇒ 不再叠
      if (t.indexOf(to) >= 0) continue;          // 已经是强词 ⇒ 不再升
      return t.slice(0, at) + to + t.slice(at + from.length);
    }
    return t;
  }
  /** ② 删对冲词：删掉第一个削弱词（删词 = 加剧）。 */
  function dropSoften(text) {
    const t = String(text);
    for (let i = 0; i < SOFTEN.length; i++) {
      const w = SOFTEN[i];
      if (t.indexOf(w) < 0) continue;
      const cut = t.replace(w, '');
      if (cut.replace(/[，。；！？\s—]/g, '').length > 0) return cut;
    }
    return t;
  }
  /** ③ 补一句评语：句尾追加同极性追忆语。已追加过就不再加。 */
  function appendRemark(text, valence) {
    const t = String(text);
    const tail = valence >= 0 ? REMARK_POS : REMARK_NEG;
    if (t.indexOf('——现在想起来') >= 0 || t.indexOf('——到现在想起来') >= 0) return t;
    return t + tail;
  }
  /**
   * 按档施加手法。**每一档都作用在上一次的结果上**，故必然单调累积。
   * **空转档不消耗档位**：若某档在当前文本上没有可改的东西（noop），
   * 就跳过它试下一档 —— 否则会出现「进了第 2 档，文本一个字没变」的假进阶。
   * 连续 TRICKS.length 次都改不动即停（防死循环）。
   */
  function applyRounds(origin, n, valence) {
    let cur = String(origin);
    const applied = [];
    let ptr = 0;
    let guard = 0;
    while (applied.filter(function (x) { return x.indexOf(':noop') < 0; }).length < n) {
      if (guard++ > TRICKS.length * 4) break;
      let moved = false;
      for (let tries = 0; tries < TRICKS.length; tries++) {
        const trick = TRICKS[ptr % TRICKS.length];
        ptr++;
        const next = trick === 'upgradeWord' ? upgradeWord(cur, valence)
          : trick === 'dropSoften' ? dropSoften(cur)
          : appendRemark(cur, valence);
        if (next !== cur) { cur = next; applied.push(trick); moved = true; break; }
      }
      if (!moved) break;   // 三档全部 noop ⇒ 已无料可改，停
    }
    return { text: cur, applied: applied };
  }
  /** 差异量：共同前缀 + 共同后缀之外的字符数。 */
  function diffOf(origin, nowText) {
    const A = String(origin), B = String(nowText);
    if (A === B) return 0;
    let p = 0;
    while (p < A.length && p < B.length && A.charAt(p) === B.charAt(p)) p++;
    let s = 0;
    while (s < A.length - p && s < B.length - p && A.charAt(A.length - 1 - s) === B.charAt(B.length - 1 - s)) s++;
    return Math.max(0, A.length - p - s) + Math.max(0, B.length - p - s);
  }

  /**
   * 第 times 次想起这件事。
   * @param {Object} spec { id, text, valence, intensity }
   * @param {Number} times 第几次（正整数，从 1 起）
   */
  function recall(spec, times) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const id = clean(s.id, 60);
    const text = clean(s.text, 400);
    if (!id) { stat.refused++; stat.lastReason = 'missing-id'; return { ok: false, reason: 'missing-id' }; }
    if (!text) { stat.refused++; stat.lastReason = 'missing-text'; return { ok: false, reason: 'missing-text' }; }
    const n = Number(times);
    if (!isFinite(n) || n < 1 || Math.floor(n) !== n) {
      stat.refused++; stat.lastReason = 'bad-times';
      return { ok: false, reason: 'bad-times' };
    }

    const cur = rowsNow();
    let stored = null;
    if (cur.ok) {
      for (let i = cur.rows.length - 1; i >= 0; i--) {
        if (cur.rows[i] && cur.rows[i].id === id) { stored = cur.rows[i]; break; }
      }
    }
    const origin = (stored && stored.origin) ? stored.origin : text;
    // 方向在第一次登记时定死（边界 ④）：此后翻号只更新显示，不把已描过的拉回去。
    const valence = (stored && isFinite(stored.valence)) ? stored.valence : clampPM(s.valence);
    const flipped = !!(stored && isFinite(stored.valence) && clampPM(s.valence) * stored.valence < 0);

    const intensity = clamp01(s.intensity);
    const w = Math.max(1, Math.min(4, Number(cfg.intensityWeight) || DEF.intensityWeight));
    const resist = 1 + (1 - intensity) * (w - 1);   // 越强烈越不抗磨（情绪越重，描得越狠）
    const step = Math.max(0.1, Math.min(2, Number(cfg.baseStep) || DEF.baseStep));
    const cap = Math.max(1, Math.min(5, Number(cfg.biasCap) || DEF.biasCap));
    const raw = Math.floor((n * step * (0.5 + intensity)) / resist);
    // 中性事件（valence === 0）是**对照组**：不往任何方向描。
    //   没有这条，玫瑰色词表会把「还不错」升格成「很好」，
    //   等于把「怀旧偏置」退化成「一律变好」，整台引擎就没意义了。
    const rounds = valence === 0 ? 0 : Math.max(0, Math.min(cap, raw));

    const r = applyRounds(origin, rounds, valence);
    const diff = diffOf(origin, r.text);
    const prevDiff = (stored && isFinite(stored.diff)) ? stored.diff : 0;
    const finalText = diff >= prevDiff ? r.text : (stored && stored.text) || r.text;
    const finalDiff = Math.max(diff, prevDiff);
    // 名义档数（算式给的）与**实际施加档数**（真的改了字的）必须分开报。
    //   两者不等时，玩家看到的是「ctimes 次之后没有变化」，而不是「算到了第 3 档」。
    const appliedRounds = r.applied.length;
    const stalled = appliedRounds < rounds;

    const out = {
      ok: true,
      id: id,
      times: n,
      valence: valence,
      flipped: flipped,
      rounds: rounds,
      appliedRounds: appliedRounds,
      stalled: stalled,
      cap: cap,
      capped: raw > cap,
      resist: Math.round(resist * 1000) / 1000,
      origin: origin,
      text: finalText,
      diff: finalDiff,
      applied: r.applied,
      monotonic: diff < prevDiff,
      firstBiasAt: (stored && stored.firstBiasAt) ? stored.firstBiasAt : (finalDiff > 0 ? n : null)
    };

    if (cur.ok) {
      const hist = (stored && Array.isArray(stored.history)) ? stored.history.slice() : [];
      const last = hist.length ? hist[hist.length - 1] : null;
      if (!last || last.text !== finalText) hist.push({ n: n, text: finalText, diff: finalDiff, at: now() });
      const capRows = Math.max(3, Number(cfg.maxRows) || DEF.maxRows);
      while (hist.length > capRows) { hist.shift(); stat.evicted++; }
      const kept = cur.rows.filter(function (x) { return !x || x.id !== id; });
      kept.push({ id: id, origin: origin, valence: valence, text: finalText, diff: finalDiff,
        times: Math.max(n, (stored && isFinite(stored.times)) ? stored.times : 0),
        firstBiasAt: out.firstBiasAt, flipped: flipped || !!(stored && stored.flipped),
        history: hist, at: now() });
      while (kept.length > 256) kept.shift();
      const w2 = writeAll(kept);
      if (!w2.ok) out.persist = w2.reason;
    } else {
      out.persist = cur.reason || 'read-bad';
    }
    stat.recalls++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 只读：某一件事被想起过几遍、每一版长什么样、方向是什么。 */
  function trace(id) {
    const key = clean(id, 60);
    if (!key) return { ok: false, reason: 'missing-id' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const row = cur.rows.filter(function (x) { return x && x.id === key; })[0];
    if (!row) return { ok: false, reason: 'not-tracked' };
    return { ok: true, id: key, origin: row.origin, valence: row.valence, diff: row.diff,
      firstBiasAt: row.firstBiasAt, flipped: !!row.flipped, history: (row.history || []).slice() };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    let pos = 0, neg = 0, flat = 0;
    rows.forEach(function (r) {
      if (!r) return;
      if (r.valence > 0) pos++; else if (r.valence < 0) neg++; else flat++;
    });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 nostalgiaBias 不是数组（旧档污染或手改）' : 'store 读不出（' + cur.reason + '）'),
      count: rows.length,
      rose: pos,
      scar: neg,
      neutral: flat,
      tricks: TRICKS.slice(),
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.nostalgiaBias = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    TRICKS: TRICKS.slice(),
    recall: recall,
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
    /** 纯函数面（专锁直接测）。 */
    upgradeWord: upgradeWord,
    dropSoften: dropSoften,
    appendRemark: appendRemark,
    applyRounds: applyRounds,
    diffOf: diffOf,
    numbersOf: numbersOf,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/nostalgia-bias.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/nostalgia-bias 已加载（' + VERSION + '）');
  }
})();
