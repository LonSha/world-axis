/**
 * WorldAxis engines/memory-conflict.js (v2.653.0) — EXV39-06 记忆冲突裁决
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   E1 组前五台各造一种「坏账」：
 *     01 memory-entropy  —— 脑内变质（越久越糊）
 *     02 testimony-drift —— 说走样（越说越偏）
 *     03 nostalgia-bias  —— 情绪重描（越好/越痛）
 *     04 flashbulb-lock  —— 定影例外（不会烂）
 *     05 record-decay    —— 载体损毁（碑/纸/口传）
 *   五台能各自记账，但它们**互相之间不对话**。于是没人回答那个最要命的问题：
 *
 *     **同一件事现在有五份互相矛盾的账，故事该信哪一份？**
 *
 *   开工前实测：`memoryConflict` 全仓 **0 命中**。既有 `causal.js` 做的是
 *   「事件之间谁导致谁」的结算（1030 行），`misbelief.js` 做的是「他信了个假的」
 *   （assert/correct/plant）—— **都不做「两份记录互相冲突时先信谁」的排序**。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `memoryConflict.resolve({ id, claims })` 收到同一件事的**多份说法**，返回：
 *
 *     · `ranked`  —— 按可信度排序（每份带分数与理由）
 *     · `picked`  —— 排第一的那份（**不是合并、不是平均**：故事需要一个说法）
 *     · `dissent`—— 落选的那些，**一份都不许删**（输的留档，这是本台的核心纪律）
 *
 *   打分四因子（都乘起来，任一为 0 则分数为 0）：
 *     ① 载体耐久 `medium`：stone 1.0 / paper 0.75 / oral 0.45 / 无 → 0.6
 *     ② 来源独立 `independence`：听到的人数平方根（三人转述不如三个独立目击）
 *     ③ 细节具体 `detail`：数字串越多越具体（≥3 个 → 1.0）
 *     ④ 时间近远 `recency`：越早记下的越可信（1 / (1 + 年差/100)）
 *
 * ── 十条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时 `resolve()` 回 `disabled`。
 *   ② **零模型调用**：四因子全是算术，逐字节可复现。
 *   ③ **只排序，不合并**：本台**不产出一个字的正文**。它给的是顺序与理由，
 *      正文由调用方决定怎么用（这条是本台与「摘要器」的根本分界）。
 *   ④ **输的不许删**：`dissent` 必须原样带回落选的全部说法，缺一条即违反本台契约。
 *   ⑤ **不许全票通过**：若所有说法一样可信（分数相同），`tie: true` 并**按声明顺序**
 *      取第一份 —— 不许因为「都一样」就随便挑，更不许假装有个赢家。
 *   ⑥ **空态分五种**：模块关着 / 没有说法 / 说法形状不对 / id 缺 / 全都不可信 —— 五句话不同。
 *   ⑦ **不发明**：不补细节、不猜中间版本、不生成「更合理的说法」。
 *   ⑧ **可复算**：每份说法的每个因子都随结果返回（`parts`），人能自己乘一遍。
 *   ⑨ **有界**：一次最多裁决 `maxClaims` 份，超出即拒收（`too-many-claims`）。
 *   ⑩ **只写一个 store 键**（`memoryConflict`），不碰五台的容器。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `causal`      —— 事件之间谁导致谁（因果结算）。
 *   · `misbelief`   —— 某人信了一个假命题（真假与代价）。
 *   · 本台          —— 同一件事的**多份记录**互相冲突时，先信谁。
 *   本台**只读**调用方送上来的说法（不主动去问 01~05）：因为「有哪些说法」
 *   是产品面的选择，引擎不该替它决定去问谁。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_memory_conflict_settings_v1';
  const STORE_KEY = 'memoryConflict';

  /** 载体耐久权重（与 record-decay 的半衰期同序，但**不读它**：两边各自独立）。 */
  const MEDIUM_W = { stone: 1.0, paper: 0.75, oral: 0.45 };
  const DEFAULT_MEDIUM_W = 0.6;

  const DEF = { enabled: false, maxClaims: 12, maxRows: 96, recencyYears: 100 };
  const __REG = { key: LS_KEY, def: DEF, module: 'memoryConflict',
    bounds: { maxClaims: [2, 40], maxRows: [8, 256], recencyYears: [10, 1000] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { resolves: 0, refused: 0, ties: 0, evicted: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('memory-conflict'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 400); }
  // Narrative time is explicit: null, blanks, booleans and containers are not zero.
  function narrativeNumber(value) {
    if (typeof value !== 'number' && typeof value !== 'string') return null;
    if (typeof value === 'string' && !value.trim()) return null;
    const n = Number(value);
    return isFinite(n) ? n : null;
  }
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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'memory:conflict');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }

  /** 数字串个数（细节因子：说得越具体越可信 —— 与 03 的「不许动数字」同一条常识）。 */
  function detailOf(text) {
    const m = String(text).match(/\d+(?:\.\d+)?/g);
    const cn = String(text).match(/[一二三四五六七八九十百千万两]+(?=[个人石日年月匹次])/g);
    return (m ? m.length : 0) + (cn ? cn.length : 0);
  }

  /**
   * 给一份说法打分。**四因子全返回**，人可自己乘一遍（边界 ⑧）。
   *
   * ⚠ 实测咬出两处真缺陷（初版）：
   *   ① 四个因子**硬乘** ⇒ 任一因子为 0 就把整份说法抹成 0。
   *      「县志：是年冬，流民数千入城」有载体、有旁证、年代最早，只因**没有阿拉伯数字**
   *      就被判 0 分而落选 —— 这不是「不可信」，是「不具体」。故 detail 因子改为
   *      **下限 0.4 的缩放**（不具体只是减分，不是除名）。
   *   ② `independence` 缺省时 `Number(undefined)||1` 得 1，`sqrt(1)/3 = 0.333` ——
   *      「没提独立性」被当成「只有一个人转述」，把一条没被质疑的说法压到最低。
   *      故缺省即满分 1.0（**没被质疑就不减分**，这是举证责任的方向）。
   *
   * @param {Object} c { text, medium, independence, sinceYear }
   * @param {Number} nowYear
   */
  function scoreOf(c, nowYear, cfg) {
    const claim = c && typeof c === 'object' ? c : {};
    // 「不可信」必须**可达**（否则 none-credible 成为死出口，本仓明令不留死出口）：
    //   **没有任何实义字**（空串 / 全是标点）的说法，无论载体多硬都是 0 分 ——
    //   一张写着「……」的石碑不因为它是石头就可信。
    const substance = String(claim.text == null ? '' : claim.text).replace(/[，。；！？、,.;!?\s…—（）()【】「」『』]/g, '');
    if (!substance.length) {
      return { score: 0, parts: { medium: '(none)', mediumW: 0, independence: '(不适用)', independenceW: 0,
        detail: 0, detailW: 0, gapYears: 0, recencyW: 0, note: '无实义字 ⇒ 不可信' } };
    }
    const mediumKey = String(claim.medium == null ? '' : claim.medium).trim();
    const mediumW = MEDIUM_W[mediumKey] !== undefined ? MEDIUM_W[mediumKey] : DEFAULT_MEDIUM_W;
    // ② 来源独立：**缺省 = 1.0（没被质疑就不减分）**；给了人数才按 sqrt(n)/3 折算
    const given = claim.independence;
    const hasIndep = given !== undefined && given !== null && isFinite(Number(given));
    const n = hasIndep ? Math.max(1, Number(given)) : 1;
    // ⚠ 实测第三处真缺陷：独立性上限 1.0 与载体上限 1.0 **同权**，
    //   于是「6 个老人的口述」（0.45 × 0.8165）能压过「一方石碑」（1.0 × 0.3333）——
    //   这与本仓 E1 组的常识（载体决定耐久）直接矛盾。
    //   修正：独立性只作 **±20% 的加权**（0.8~1.0），它不该推翻载体的量级差。
    const indepW = hasIndep ? (0.8 + 0.2 * Math.min(1, Math.sqrt(n) / 3)) : 1;
    // ③ 细节具体：≥3 个数量词满分；不具体只减到 0.4（**不除名**）
    const d = detailOf(claim.text);
    const detailW = 0.4 + 0.6 * Math.min(1, d / 3);
    // ④ 时间近远：越早记下越可信（1 / (1 + 年差/窗口)）
    const win = Math.max(10, Math.min(1000, Number((cfg || {}).recencyYears) || DEF.recencyYears));
    const since = isFinite(Number(claim.sinceYear)) ? Number(claim.sinceYear) : nowYear;
    const gap = Math.max(0, Number(nowYear) - since);
    const recencyW = 1 / (1 + gap / win);

    const score = mediumW * indepW * detailW * recencyW;
    return {
      score: Math.round(score * 10000) / 10000,
      parts: {
        medium: mediumKey || '(none)', mediumW: mediumW,
        independence: hasIndep ? n : '(未提)',
        independenceW: Math.round(indepW * 10000) / 10000,
        detail: d, detailW: Math.round(detailW * 10000) / 10000,
        gapYears: gap, recencyW: Math.round(recencyW * 10000) / 10000
      }
    };
  }

  /** 一句话说明「为什么它赢/输」（禁止输出空字符串：每条都必须说得出来）。 */
  function whyOf(parts) {
    const bits = [];
    bits.push('载体' + parts.medium + '×' + parts.mediumW);
    bits.push('独立' + parts.independence + '人→×' + parts.independenceW);
    bits.push('细节' + parts.detail + '处→×' + parts.detailW);
    bits.push('隔' + parts.gapYears + '年→×' + parts.recencyW);
    return bits.join(' · ');
  }

  /**
   * 裁决同一件事的多份说法。
   * @param {Object} spec { id, claims: [{ who, text, medium, independence, sinceYear }] }
   * @param {Number} nowYear 调用方提供叙事年份；未知即拒收，不用墙钟年份替代
   */
  function resolve(spec, nowYear) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const id = clean(s.id, 60);
    if (!id) { stat.refused++; stat.lastReason = 'missing-id'; return { ok: false, reason: 'missing-id' }; }
    const claims = Array.isArray(s.claims) ? s.claims : null;
    if (!claims) { stat.refused++; stat.lastReason = 'bad-claims'; return { ok: false, reason: 'bad-claims' }; }
    const live = claims.filter(function (c) { return c && typeof c === 'object' && clean(c.text, 400); });
    if (!live.length) { stat.refused++; stat.lastReason = 'no-claims'; return { ok: false, reason: 'no-claims' }; }
    const cap = Math.max(2, Math.min(40, Number(cfg.maxClaims) || DEF.maxClaims));
    if (live.length > cap) {
      stat.refused++; stat.lastReason = 'too-many-claims';
      return { ok: false, reason: 'too-many-claims', cap: cap, got: live.length };
    }

    const nowY = narrativeNumber(nowYear);
    if (nowY === null) { stat.refused++; stat.lastReason = 'year-unknown'; return { ok: false, reason: 'year-unknown' }; }

    const scored = live.map(function (c, i) {
      const r = scoreOf(c, nowY, cfg);
      return {
        idx: i,
        who: clean(c.who, 40) || ('说法' + (i + 1)),
        text: clean(c.text, 400),
        score: r.score,
        parts: r.parts,
        why: whyOf(r.parts)
      };
    });
    // 排序：分数降序；**分数相同保持声明顺序**（稳定排序，不许因平分而乱序 —— 边界 ⑤）
    const ranked = scored.slice().sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.idx - b.idx;
    });
    const top = ranked[0];
    const tie = ranked.length > 1 && ranked[1].score === top.score;
    // ⑥ 全都不可信：所有分数都是 0 ⇒ 不假装有个赢家
    const allZero = ranked.every(function (x) { return x.score === 0; });
    if (allZero) {
      stat.refused++; stat.lastReason = 'none-credible';
      return { ok: false, reason: 'none-credible', ranked: ranked, tie: tie };
    }

    const out = {
      ok: true,
      id: id,
      nowYear: nowY,
      count: ranked.length,
      ranked: ranked,
      picked: { who: top.who, text: top.text, score: top.score, why: top.why },
      // ④ 输的不许删：原样带回落选的全部
      dissent: ranked.slice(1).map(function (x) {
        return { who: x.who, text: x.text, score: x.score, why: x.why };
      }),
      tie: tie,
      tieNote: tie ? '前两名分数相同 ⇒ 按声明顺序取了第一份（本台不替你掷骰子）' : ''
    };

    const cur = rowsNow();
    if (cur.ok) {
      const kept = cur.rows.filter(function (x) { return !x || x.id !== id; });
      kept.push({ id: id, nowYear: nowY, count: out.count, picked: out.picked.who,
        pickedScore: out.picked.score, dissent: out.dissent.map(function (x) { return x.who; }),
        tie: tie, at: now() });
      while (kept.length > Math.max(8, Number(cfg.maxRows) || DEF.maxRows)) { kept.shift(); stat.evicted++; }
      const w = writeAll(kept);
      if (!w.ok) out.persist = w.reason;
    } else {
      out.persist = cur.reason || 'read-bad';
    }
    stat.resolves++;
    if (tie) stat.ties++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 只读：某一件事上次是怎么裁的、谁输谁赢、有没有平分。 */
  function trace(id) {
    const key = clean(id, 60);
    if (!key) return { ok: false, reason: 'missing-id' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const row = cur.rows.filter(function (x) { return x && x.id === key; })[0];
    if (!row) return { ok: false, reason: 'not-tracked' };
    return { ok: true, id: key, nowYear: row.nowYear, count: row.count, picked: row.picked,
      pickedScore: row.pickedScore, dissent: (row.dissent || []).slice(), tie: !!row.tie };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    let ties = 0;
    rows.forEach(function (r) { if (r && r.tie) ties++; });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 memoryConflict 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      count: rows.length,
      ties: ties,
      mediumWeights: { stone: MEDIUM_W.stone, paper: MEDIUM_W.paper, oral: MEDIUM_W.oral, none: DEFAULT_MEDIUM_W },
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.memoryConflict = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    MEDIUM_W: { stone: MEDIUM_W.stone, paper: MEDIUM_W.paper, oral: MEDIUM_W.oral, none: DEFAULT_MEDIUM_W },
    resolve: resolve,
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
    scoreOf: scoreOf,
    whyOf: whyOf,
    detailOf: detailOf,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/memory-conflict.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/memory-conflict 已加载（' + VERSION + '）');
  }
})();