/**
 * WorldAxis engines/memory-entropy.js (v2.653.0) — EXV39-01 记忆熵
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K1「账会坏」：本仓所有记忆都是**只加不减、只存不变**。
 *   开工前实测（engines/ core/ ui/ 三面 grep）：
 *     · `memoryEntropy` **0 命中** · `testimonyDrift` **0 命中**
 *     · `fact-age.js` 只把「距上次引用多少楼」分四档（fresh/aging/stale/dead），
 *       **它不产新内容、不改措辞** —— 它报「这条老了」，不是「这条现在被记成什么样」。
 *     · `misbelief.js` 的 `plant()` 需要有调用方**显式投毒**才生效 —— 那是「被人骗」。
 *     · `hearsay-trace.js` 追的是**经过他人**的链（heard/listener 二元组），
 *       逐跳算 `driftChars` —— 那是「别人传话传歪了」。
 *
 *   于是三者合起来仍答不出最简单的一句：**没人骗他、也没人传话，
 *   他自己把这件事记成什么样了？** 八十楼前的一句口述与一个时辰前的一句口述，
 *   模型拿到的形状完全一样 —— 世界没有时间质地。
 *
 * ── 机制（一句说完）───────────────────────────────────────────────
 *   `memoryEntropy.decay({ id, text, emotion, sinceTurn }, nowTurn)` 把一条记忆
 *   推到它此刻该在的阶段，并给出**重写后的措辞**：
 *
 *     清 clear   —— 原文照旧
 *     走样 drift —— 具体数量被磨圆（「七个人」→「几个人」，「三个时辰」→「几个时辰」）
 *     大意 gist  —— 只留骨架（第一个短句），修饰全掉
 *     情绪 mood  —— 内容全丢，只回一个词表里的感受词
 *
 *   阶段 = `未引用轮数 ÷ (半衰 × 抗磨倍数)` 落在哪个倍数区间。
 *   抗磨倍数由情绪强度决定：越强越抗磨（人对带情绪的事记得牢，
 *   这正是本模块不能只用轮数算的原因）。
 *
 *   **原话永久保留**在 `origin` 字段，任何阶段都能取回 —— 这是本模块与
 *   「删掉记忆」的根本区别：它做**降质**，不做**删除**。
 *
 * ── 九条否定式边界（本模块存在的全部理由）────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时 `decay()` 原样返回且 `stage:'off'`，
 *      不产生任何注入变化。
 *   ② **零模型调用**：所有重写都是本地正则 + 短句切分，逐字节可复现。
 *   ③ **不删不改 origin**：`origin` 一经登记**永不改写**；后续阶段只能读它，
 *      不许用它覆盖当前措辞，也不许把当前措辞写回 origin。
 *   ④ **不发明内容**：`drift` 只把数词换模糊量词（减精度不减字数语义）、
 *      `gist` 只取原文第一个短句（是原文子串）、`mood` 的 `text` 为**空串**，
 *      感受词来自**固定词表**并单独放在 `moodWord` 字段，不混进 `text`。
 *      三者都不新增任何原文没有的内容字。
 *   ⑤ **单调不可逆**：同一 `id` 的阶段只进不退。唯一合法回退是显式调
 *      `refresh(id, turn)`（代表「又重新提起了」），且**必须带轮号**。
 *   ⑥ **情绪权重有界**：`emotion` 夹在 [0,1]；`emotionWeight` 有硬上下界（1～4），
 *      **不许配到 1 以下** —— 配成 <1 等于「有情绪的事比没情绪的事烂得更快」，
 *      那与常识相反；配成 1 则退化成纯轮数模型（此时本模块只剩分档，仍可用）。
 *   ⑦ **有界**：底部账只存最近 `maxRows` 条，丢最旧并报 `evicted`。
 *   ⑧ **空态分三种**：模块关着 / 这条没登记过 / 轮号不可信 —— 三句话不同。
 *   ⑨ **只写一个 store 键**（`memoryEntropy`），只写自己的派生账，
 *      不碰 `actors` / `chronicle` / 任何 owner 的容器。
 *
 * ── 与既有模块的分工（互不读写对方状态）──────────────────────────
 *   · `fact-age`        —— 报「多旧」（分档读数，不改记忆）。本模块不调它、不重算它的档。
 *   · `misbelief`       —— 管「被人骗后信了什么」，`plant()` 是显式投毒入口。
 *   · `testimony-drift`（EXV39-02）—— 管「同一人重复复述的逐次偏移」；
 *     本模块管**脑内自然变质**，它管**说出口时走样**。两者不互调。
 *   · `flashbulb-lock`（EXV39-04）—— 本模块的**例外机制**：情绪超阈的事件锁在 clear。
 *     `decay()` 开工前**必须**问它一次（`locked()`），否则「地震」和「今天吃了什么」
 *     会按同一条曲线磨掉，那是错误的模型。它缺席 ⇒ 如实记 `flashbulb-absent` 并照常衰减。
 *   · `render/inject.js` —— 本模块**不进 SOURCES**（不直接注入）；
 *     注入面由 OPV39 的玩家面块决定读哪些字段。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_memory_entropy_settings_v1';
  const STORE_KEY = 'memoryEntropy';

  /** 四个阶段，**严格有序**（下标即强度）。 */
  const STAGES = ['clear', 'drift', 'gist', 'mood'];
  /** 阶段人话（注入与面板共用一份，不许各自再写一套）。 */
  const STAGE_WORD = { clear: '记得清楚', drift: '走样了', gist: '只剩大意', mood: '只剩当时的感受', off: '未启用' };
  /** 阶段阈值（相对 halfLifeTurns 的倍数，严格递增）。改这里必须同步改专锁 V2。 */
  const STAGE_AT = [0, 1.0, 2.2, 4.0];
  /** mood 阶段的感受词：**固定词表**，按情绪强度分桶。它不是内容，故单独成字段。 */
  const MOOD_WORDS = ['说不上来', '心里有点堵', '心里发紧', '一直记得那种感觉', '想起就难受'];

  const DEF = { enabled: false, halfLifeTurns: 40, maxRows: 128, emotionWeight: 2.0 };
  const __REG = { key: LS_KEY, def: DEF, module: 'memoryEntropy',
    bounds: { halfLifeTurns: [1, 500], maxRows: [8, 256], emotionWeight: [1, 4] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { decays: 0, stages: { clear: 0, drift: 0, gist: 0, mood: 0 }, refreshed: 0,
    evicted: 0, refused: 0, locked: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('memory-entropy'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 120); }
  function clamp01(v) { const n = Number(v); return isFinite(n) ? Math.max(0, Math.min(1, n)) : 0; }

  /** 读全部行。容器不是数组（旧档污染 / 手改）⇒ 明确报坏，不静默当空。 */
  function readAll() {
    try {
      const s = (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {};
      const rows = s[STORE_KEY];
      if (Array.isArray(rows)) return { ok: true, rows: rows };
      if (rows == null) return { ok: true, rows: [] };
      return { ok: false, rows: [], reason: 'shape-bad' };
    } catch (e) { return { ok: false, rows: [], reason: 'store-threw' }; }
  }
  /** 只写自己的键。store 不可用 ⇒ 回 ok:false 但内存 shadow 仍生效（面板可读）。 */
  let __shadow = null;
  function writeAll(rows) {
    __shadow = rows;
    try {
      if (!WA.store || typeof WA.store.transact !== 'function') return { ok: false, reason: 'store-absent' };
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'memory:entropy');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    if (!r.ok) return { ok: false, rows: [], reason: r.reason };
    return { ok: true, rows: r.rows, reason: '' };
  }

  // ── 文本重写（三档，全部是**减**）────────────────────────────────
  /** 中文数词 → 值。只收常用档，收不到就返回 null（不猜）。 */
  const NUM_CN = { '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10,
    '十一': 11, '十二': 12, '十三': 13, '十四': 14, '十五': 15, '十六': 16, '十七': 17, '十八': 18, '十九': 19,
    '二十': 20, '三十': 30, '四十': 40, '五十': 50, '百': 100, '千': 1000, '万': 10000 };
  /** 量词白名单：只磨这些，别的字一个都不动（防误伤「三年」里的年 → 不许，见下）。 */
  const UNITS = ['个人', '人', '号人', '天', '日', '年', '个月', '月', '时辰', '刻', '步', '里', '丈', '尺', '文', '两', '贯', '枚', '件', '骑', '刀', '剑', '次', '回'];
  /** 模糊量词档（按数值分桶，**减精度**，不新增语义）。 */
  function vagueOf(n) {
    if (n === null) return null;
    if (n <= 2) return '一两';
    if (n <= 5) return '几';
    if (n <= 10) return '十来';
    return '许多';
  }
  /**
   * 磨圆具体数量：「七个人」→「十来个人」，「三个时辰」→「几个时辰」。
   * 数词与量词之间**允许一个「个」**（「三个时辰」≠「三时辰」），故中间位是 `个?`。
   * 只处理「数词 + (个?) + 白名单量词」这一种形态；其余原文逐字保留。
   */
  function blurNumbers(text) {
    let out = String(text);
    UNITS.forEach(function (u) {
      // 阿拉伯数字 + 量词（中间可有一个「个」，**原样保留**：「3个时辰」→「几个时辰」）
      const reA = new RegExp('(\\d{1,6})\\s*(个?)(' + u + ')', 'g');
      out = out.replace(reA, function (m, d, ge, unit) {
        const v = vagueOf(Number(d));
        return v === null ? m : (v + ge + unit);
      });
      // 中文数词 + 量词（长数词优先，避免「十一」被「一」抢走）
      const keys = Object.keys(NUM_CN).sort(function (a, b) { return b.length - a.length; });
      keys.forEach(function (k) {
        const reC = new RegExp('(' + k + ')(个?)(' + u + ')', 'g');
        out = out.replace(reC, function (m, w, ge, unit) {
          const v = vagueOf(NUM_CN[w]);
          return v === null ? m : (v + ge + unit);
        });
      });
    });
    return out;
  }
  /**
   * 骨架：只留第一个短句。
   * **必须在 drift 的结果上取**（`gistOf(blurNumbers(text))`），不能在 origin 上取 ——
   * 否则「七个人」这种精度会在第三阶段**复活**，阶段越高反而越精确，单调降质即被破坏。
   * 输入是 drift 结果时，返回值是 drift 结果的前缀，故 `gist ⊆ drift ⊆ origin` 成立。
   */
  function gistOf(text, maxChars) {
    const t = String(text);
    const cut = t.search(/[，。；！？,.;!?]/);
    const head = cut >= 0 ? t.slice(0, cut) : t;
    const cap = Math.max(4, Number(maxChars) || 18);
    return head.length > cap ? head.slice(0, cap) : head;
  }
  /** 情绪强度 → 词表桶（0..4）。 */
  function moodWordOf(emotion) {
    const e = clamp01(emotion);
    const i = e >= 0.85 ? 4 : e >= 0.65 ? 3 : e >= 0.45 ? 2 : e >= 0.2 ? 1 : 0;
    return MOOD_WORDS[i];
  }
  /** 抗磨倍数：emotion=0 ⇒ 1.0（纯轮数）；emotion=1 ⇒ emotionWeight。恒 ≥1，故永不比纯轮数衰减更快。 */
  function resistOf(emotion, cfg) {
    const e = clamp01(emotion);
    const w = Math.max(1, Math.min(4, Number(cfg && cfg.emotionWeight) || DEF.emotionWeight));
    return 1 + e * (w - 1);
  }
  /** 有效衰减轮数 → 阶段下标。 */
  function stageIndexOf(ageTurns, resist, halfLife) {
    const hl = Math.max(1, Number(halfLife) || DEF.halfLifeTurns);
    const ratio = (Math.max(0, ageTurns) / Math.max(0.01, resist)) / hl;
    let idx = 0;
    for (let i = 0; i < STAGE_AT.length; i++) { if (ratio >= STAGE_AT[i]) idx = i; }
    return { idx: idx, ratio: Math.round(ratio * 1000) / 1000 };
  }

  /** 闪光灯锁：问 owner。它不在场 ⇒ 记 flashbulb-absent（不是错误，是如实）。 */
  function flashbulbOf(id) {
    try {
      if (WA.flashbulbLock && typeof WA.flashbulbLock.locked === 'function') {
        const r = WA.flashbulbLock.locked({ id: id });
        return { present: true, locked: !!(r && r.locked === true), reason: (r && r.reason) || '' };
      }
    } catch (e) { return { present: true, locked: false, reason: 'threw' }; }
    return { present: false, locked: false, reason: 'flashbulb-absent' };
  }

  /**
   * 推演一条记忆此刻的形态。**会写自己的账**（阶段推进要留痕）。
   * @param {Object} spec { id, text, emotion, sinceTurn }
   * @param {Number} nowTurn 当前轮；不传则问 evolution.roundOf（取不到即拒收，不编 0）
   */
  function decay(spec, nowTurn) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    const id = clean(s.id, 60);
    const text = clean(s.text, 400);
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled', stage: 'off' }; }
    if (!id) { stat.refused++; stat.lastReason = 'missing-id'; return { ok: false, reason: 'missing-id' }; }
    if (!text) { stat.refused++; stat.lastReason = 'missing-text'; return { ok: false, reason: 'missing-text' }; }

    const turn = isFinite(Number(nowTurn)) ? Number(nowTurn) : (function () {
      try {
        if (WA.evolution && typeof WA.evolution.roundOf === 'function') {
          const n = Number(WA.evolution.roundOf());
          return isFinite(n) ? n : null;
        }
      } catch (e) { /* 落到 null */ }
      return null;
    })();
    if (turn === null) { stat.refused++; stat.lastReason = 'turn-unknown'; return { ok: false, reason: 'turn-unknown' }; }

    const since = isFinite(Number(s.sinceTurn)) ? Number(s.sinceTurn) : turn;
    const age = Math.max(0, turn - since);
    const emotion = clamp01(s.emotion);
    const resist = resistOf(emotion, cfg);
    const half = Math.max(1, Number(cfg.halfLifeTurns) || DEF.halfLifeTurns);
    const calc = stageIndexOf(age, resist, half);

    const fb = flashbulbOf(id);
    let idx = calc.idx;
    let cappedBy = '';
    if (fb.locked) { idx = 0; cappedBy = 'flashbulb'; stat.locked++; }
    else if (!fb.present) { cappedBy = 'flashbulb-absent'; }

    // 单调：与已有账比，只进不退（refresh 是唯一回退路径）
    const cur = rowsNow();
    let stored = null;
    if (cur.ok) {
      for (let i = cur.rows.length - 1; i >= 0; i--) {
        if (cur.rows[i] && cur.rows[i].id === id) { stored = cur.rows[i]; break; }
      }
    }
    if (stored && typeof stored.stageIdx === 'number' && stored.stageIdx > idx && !fb.locked) {
      idx = Math.min(STAGES.length - 1, stored.stageIdx);
      cappedBy = 'monotonic';
    }

    const stage = STAGES[idx];
    const out = {
      ok: true,
      id: id,
      stage: stage,
      stageWord: STAGE_WORD[stage],
      stageIdx: idx,
      ageTurns: age,
      resist: Math.round(resist * 1000) / 1000,
      ratio: calc.ratio,
      emotion: emotion,
      cappedBy: cappedBy,
      origin: text,
      text: stage === 'clear' ? text
        : stage === 'drift' ? blurNumbers(text)
        : stage === 'gist' ? gistOf(blurNumbers(text), s.gistChars)
        : '',
      moodWord: stage === 'mood' ? moodWordOf(emotion) : '',
      sinceTurn: since
    };

    // 记账（同 id 只留最新一行，避免同一记忆滚成几百行）
    if (cur.ok) {
      const kept = cur.rows.filter(function (r) { return !r || r.id !== id; });
      kept.push({ id: id, origin: (stored && stored.origin) ? stored.origin : text,
        sinceTurn: since, stage: stage, stageIdx: idx, emotion: emotion,
        turns: (stored && isFinite(stored.turns) ? stored.turns : 0) + 1, at: now() });
      while (kept.length > Math.max(1, Number(cfg.maxRows) || DEF.maxRows)) { kept.shift(); stat.evicted++; }
      const w = writeAll(kept);
      if (!w.ok) out.persist = w.reason;
    } else {
      out.persist = cur.reason || 'read-bad';
    }
    stat.decays++;
    stat.stages[stage] = (stat.stages[stage] || 0) + 1;
    stat.lastReason = 'ok';
    return out;
  }

  /** 重新提起：唯一合法的阶段回退路径，**必须带轮号**。 */
  function refresh(id, turn) {
    const cfg = settings();
    const key = clean(id, 60);
    if (!key) return { ok: false, reason: 'missing-id' };
    if (!isFinite(Number(turn))) return { ok: false, reason: 'turn-unknown' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    let hit = null;
    const rows = cur.rows.map(function (r) {
      if (!r || r.id !== key) return r;
      hit = r;
      return Object.assign({}, r, { sinceTurn: Number(turn), stage: 'clear', stageIdx: 0, at: now(),
        refreshes: (isFinite(r.refreshes) ? r.refreshes : 0) + 1 });
    });
    if (!hit) return { ok: false, reason: 'not-tracked' };
    const w = writeAll(rows);
    stat.refreshed++;
    return { ok: w.ok, reason: w.ok ? 'refreshed' : w.reason, id: key, sinceTurn: Number(turn) };
  }

  /** 只读视图。 */
  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    const byStage = { clear: 0, drift: 0, gist: 0, mood: 0 };
    rows.forEach(function (r) { if (r && byStage[r.stage] !== undefined) byStage[r.stage]++; });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 memoryEntropy 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      count: rows.length,
      cap: Math.max(1, Number(cfg.maxRows) || DEF.maxRows),
      byStage: byStage,
      stages: STAGES.slice(),
      stageWord: Object.assign({}, STAGE_WORD),
      stageAt: STAGE_AT.slice(),
      moodWords: MOOD_WORDS.slice(),
      stat: Object.assign({}, stat, { stages: Object.assign({}, stat.stages) }),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.memoryEntropy = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    STAGES: STAGES.slice(),
    STAGE_WORD: Object.assign({}, STAGE_WORD),
    STAGE_AT: STAGE_AT.slice(),
    decay: decay,
    refresh: refresh,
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
    /** 纯函数面（专锁直接测，不经 store）：磨圆 / 骨架 / 抗磨。 */
    blurNumbers: blurNumbers,
    gistOf: gistOf,
    resistOf: resistOf,
    stageIndexOf: stageIndexOf,
    moodWordOf: moodWordOf,
    stat: function () { return Object.assign({}, stat, { stages: Object.assign({}, stat.stages) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/memory-entropy.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/memory-entropy 已加载（' + VERSION + '）');
  }
})();
