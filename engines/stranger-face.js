/**
 * WorldAxis engines/stranger-face.js (v2.653.0) — EXV39-11 陌生人脸
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   E2 前三台：07 数人头、08 传情绪、09 记目击、10 定气候。第四件缺的是
 *   **陌生人第一次被记住的那一刻是怎么记住的**。
 *   开工前实测：`strangerFace` 全仓 **0 命中**。
 *
 *   而 `elsewhere`（第 20 行）的硬门槛是「必须有正文明确写出的**姓名**才建档」——
 *   也就是说：**在有人说出他名字之前，这个世界对他一无所知。**
 *   可真实的人不是这样被记住的。巷口那个「左脸有疤、说话漏气、穿靛蓝短褂」的人，
 *   在你知道他叫陈九之前就已经在你脑子里了。**人先有脸，后有名字。**
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `strangerFace.meet({ face, marks })`  —— 记下一张**没有名字的脸**
 *   `strangerFace.name({ face, name })`   —— 后来知道了名字（**升格**，不是新建）
 *   `strangerFace.recall({ mark })`       —— 凭一个记号找：这是谁都说不清，但「那个有疤的」
 *   `strangerFace.match({ marks })`       —— 凭多个记号打分（像不像同一个人）
 *
 *   一张脸 = `marks`（记号数组）+ 可选 `name`。记号是封闭表里的词
 *   （疤 / 瞎眼 / 瘸 / 口音 / 靛蓝 / 高个 / 瘦 / 老 …），**不是自由文本**：
 *   自由文本没法匹配、也没法跨轮比较，那等于没记。
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时全部写口回 `disabled`。
 *   ② **零模型调用**：集合运算 + 加权，逐字节可复现。
 *   ③ **不发明人名**：`meet()` **永不**产出名字（`name` 恒为空串）；
 *      名字只能由 `name()` 从外部**告知**。这条是本台与 `elsewhere` 的分界线。
 *   ④ **不越过 elsewhere**：`name()` 只是给这张脸**贴上**名字，**不建档**、不写 `actors`。
 *      要建档仍必须走 elsewhere 的门槛（正文写出姓名）。
 *   ⑤ **记号必须认识**：不在封闭表里的记号一律拒收（`bad-mark`）——
 *      否则「记号」退化成随口一说，匹配就成了字符串包含，毫无意义。
 *   ⑥ **有界**：一张脸的记号数 ≤ `maxMarks`；总脸数 ≤ `maxFaces`。
 *   ⑦ **匹配要可复算**：`match()` 返回**每个**记号的命中情况与总分，人能自己加一遍。
 *   ⑧ **空态分五种**：模块关着 / 没这张脸 / 记号不认识 / 已经知道名字 / 没有记号。
 *   ⑨ **只写一个 store 键**（`strangerFace`），不碰 `actors` / `registry`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `elsewhere` / `registry` —— **有名字的人**（建档、内心、台账）。
 *   · 本台                    —— **还没有名字的脸**（记号、认得出来、说不清是谁）。
 *   `name()` 是两者的桥：它把一张脸升格成「有名字」，但**不替 elsewhere 建档**。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_stranger_face_settings_v1';
  const STORE_KEY = 'strangerFace';

  /**
   * 记号封闭表。**每一条都是「看得见/听得见的外在特征」**，
   * 不含性格、职业、关系 —— 那些要有名字之后才谈得上。
   * 权重不同：疤/瞎眼比「高个」更抓眼（人先记住异常，再记住常态）。
   */
  const MARKS = {
    scar: { word: '疤', weight: 3 },
    blind: { word: '瞎眼', weight: 3 },
    limp: { word: '瘸', weight: 3 },
    tattoo: { word: '刺青', weight: 2.5 },
    missing: { word: '缺指', weight: 2.5 },
    accent: { word: '外乡口音', weight: 2 },
    lisp: { word: '说话漏气', weight: 2 },
    indigo: { word: '靛蓝短褂', weight: 1.5 },
    tall: { word: '高个', weight: 1 },
    thin: { word: '瘦', weight: 1 },
    old: { word: '上了年纪', weight: 1 },
    young: { word: '很年轻', weight: 1 },
    hood: { word: '总戴斗笠', weight: 1.5 },
    smell: { word: '一身药味', weight: 1.5 }
  };
  const MARK_KEYS = Object.keys(MARKS);

  const DEF = { enabled: false, maxFaces: 64, maxMarks: 6, nameAt: 0.6 };
  const __REG = { key: LS_KEY, def: DEF, module: 'strangerFace',
    bounds: { maxFaces: [4, 256], maxMarks: [2, 12], nameAt: [0.3, 0.95] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { meets: 0, names: 0, refused: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('stranger-face'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 60); }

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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'stranger:face');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }
  function findRow(rows, face) {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].face === face) return rows[i];
    return null;
  }

  /** 记号的展示名（读给人听）。 */
  function wordsOf(marks) {
    return (marks || []).map(function (m) { return (MARKS[m] || {}).word || m; });
  }
  /** 一张脸的「说不上名字的叫法」：把最抓眼的三个记号串起来。 */
  function faceWord(marks) {
    const ws = wordsOf((marks || []).slice().sort(function (x, y) {
      return ((MARKS[y] || {}).weight || 0) - ((MARKS[x] || {}).weight || 0);
    }).slice(0, 3));
    return ws.length ? ('那个' + ws.join('、') + '的人') : '那个说不上什么样的人';
  }

  /**
   * 两张脸有多像。**每个记号都返回命中情况**（边界 ⑦），人能自己加。
   *   score = Σ(命中的记号权重) / Σ(两边所有权重)
   *   分母用「两边的并集权重」而不是「查询的权重」：这样「查得少」不会得高分 ——
   *   只凭一个「疤」去找，命中了也只是低分（因为对方还有别的记号没对上）。
   */
  function compare(marksA, marksB) {
    const A = (marksA || []).filter(function (m) { return MARKS[m]; });
    const B = (marksB || []).filter(function (m) { return MARKS[m]; });
    const seen = {};
    const parts = [];
    let hitW = 0, totalW = 0;
    A.concat(B).forEach(function (m) {
      if (seen[m]) return;
      seen[m] = true;
      const w = MARKS[m].weight;
      const inA = A.indexOf(m) >= 0;
      const inB = B.indexOf(m) >= 0;
      totalW += w;
      if (inA && inB) hitW += w;
      parts.push({ mark: m, word: MARKS[m].word, weight: w, inA: inA, inB: inB, hit: inA && inB });
    });
    const score = totalW > 0 ? Math.round((hitW / totalW) * 10000) / 10000 : 0;
    return { score: score, hitWeight: Math.round(hitW * 100) / 100, totalWeight: Math.round(totalW * 100) / 100, parts: parts };
  }

  /** 让一张没名字的脸被记住。 */
  function meet(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const face = clean(s.face, 48);
    if (!face) { stat.refused++; stat.lastReason = 'missing-face'; return { ok: false, reason: 'missing-face' }; }
    const raw = Array.isArray(s.marks) ? s.marks : null;
    if (!raw) { stat.refused++; stat.lastReason = 'missing-marks'; return { ok: false, reason: 'missing-marks', note: '一张脸至少要有一处记号，否则记不住' }; }
    const bad = raw.filter(function (m) { return MARK_KEYS.indexOf(String(m)) < 0; });
    if (bad.length) {
      stat.refused++; stat.lastReason = 'bad-mark';
      return { ok: false, reason: 'bad-mark', bad: bad.slice(0, 5), allowed: MARK_KEYS.slice() };
    }
    const capM = Math.max(2, Number(cfg.maxMarks) || DEF.maxMarks);
    const marks = [];
    raw.forEach(function (m) { const k = String(m); if (marks.indexOf(k) < 0 && marks.length < capM) marks.push(k); });
    if (!marks.length) { stat.refused++; stat.lastReason = 'missing-marks'; return { ok: false, reason: 'missing-marks' }; }

    const capF = Math.max(4, Number(cfg.maxFaces) || DEF.maxFaces);
    const cur = rowsNow();
    const stored = cur.ok ? findRow(cur.rows, face) : null;
    if (!stored && cur.ok && cur.rows.length >= capF) {
      stat.refused++; stat.lastReason = 'too-many-faces';
      return { ok: false, reason: 'too-many-faces', cap: capF, got: cur.rows.length };
    }
    // ③ 本台永不产出名字
    const out = { ok: true, face: face, marks: marks.slice(), words: wordsOf(marks),
      name: (stored && stored.name) || '', faceWord: faceWord(marks), merged: !!stored };
    if (cur.ok) {
      const kept = cur.rows.filter(function (r) { return !r || r.face !== face; });
      kept.push({ face: face, marks: marks, name: (stored && stored.name) || '',
        metAt: (stored && stored.metAt) || now(), at: now() });
      const w = writeAll(kept);
      if (!w.ok) out.persist = w.reason;
    } else { out.persist = cur.reason || 'read-bad'; }
    stat.meets++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 后来知道了名字：**升格**这张脸，不新建、不建档。 */
  function name(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const face = clean(s.face, 48);
    if (!face) { stat.refused++; stat.lastReason = 'missing-face'; return { ok: false, reason: 'missing-face' }; }
    const nm = clean(s.name, 40);
    if (!nm) { stat.refused++; stat.lastReason = 'missing-name'; return { ok: false, reason: 'missing-name' }; }
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, face);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }
    if (stored.name) {
      stat.refused++; stat.lastReason = 'already-named';
      return { ok: false, reason: 'already-named', existing: stored.name,
        note: '这张脸已经有名字了（' + stored.name + '）—— 改名要先说清是认错了还是冒名' };
    }
    const kept = cur.rows.filter(function (r) { return !r || r.face !== face; });
    kept.push(Object.assign({}, stored, { name: nm, namedAt: now(), at: now() }));
    const w = writeAll(kept);
    const out = { ok: true, face: face, name: nm, marks: (stored.marks || []).slice(),
      faceWord: faceWord(stored.marks), wasAnonymous: true,
      note: '只是给这张脸贴上了名字；**建档仍须走 elsewhere 的门槛**（正文写出姓名）' };
    if (!w.ok) out.persist = w.reason;
    stat.names++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 凭**一个**记号找：说出「那个有疤的」指的是谁。 */
  function recall(spec) {
    const cfg = settings();
    const s = (spec && typeof spec === 'object') ? spec : { mark: spec };
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const mark = clean(s.mark, 24);
    if (!mark) return { ok: false, reason: 'missing-mark' };
    if (MARK_KEYS.indexOf(mark) < 0) return { ok: false, reason: 'bad-mark', allowed: MARK_KEYS.slice() };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const hits = cur.rows.filter(function (r) { return r && (r.marks || []).indexOf(mark) >= 0; });
    if (!hits.length) return { ok: false, reason: 'no-match', mark: mark, word: MARKS[mark].word };
    return {
      ok: true, mark: mark, word: MARKS[mark].word, count: hits.length,
      candidates: hits.map(function (r) {
        return { face: r.face, name: r.name || '', faceWord: faceWord(r.marks), marks: (r.marks || []).slice() };
      }),
      ambiguous: hits.length > 1,
      note: hits.length > 1 ? '这个记号不止一个人有（' + hits.length + ' 个）—— 「那个有疤的」说不清是谁' : ''
    };
  }

  /** 凭多个记号打分：这几个记号说的人像不像同一个。 */
  function match(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const raw = Array.isArray(s.marks) ? s.marks : null;
    if (!raw || !raw.length) return { ok: false, reason: 'missing-marks' };
    const bad = raw.filter(function (m) { return MARK_KEYS.indexOf(String(m)) < 0; });
    if (bad.length) return { ok: false, reason: 'bad-mark', bad: bad.slice(0, 5), allowed: MARK_KEYS.slice() };
    const want = raw.map(String);
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    if (!cur.rows.length) return { ok: false, reason: 'no-match' };
    const scored = cur.rows.filter(function (r) { return r; }).map(function (r) {
      const c = compare(want, r.marks || []);
      return { face: r.face, name: r.name || '', faceWord: faceWord(r.marks),
        score: c.score, parts: c.parts, hitWeight: c.hitWeight, totalWeight: c.totalWeight };
    }).sort(function (a, b) { return b.score - a.score; });
    const top = scored[0];
    const nameAt = Math.max(0.3, Math.min(0.95, Number(cfg.nameAt) || DEF.nameAt));
    return { ok: true, want: want, best: top, ranked: scored,
      confident: top.score >= nameAt, threshold: nameAt,
      note: top.score >= nameAt ? '够像了（' + top.score + ' ≥ ' + nameAt + '）' : '不够像（' + top.score + ' < ' + nameAt + '）—— 别急着认' };
  }

  /** 只读：一张脸现在长什么样、有没有名字。 */
  function read(spec) {
    const cfg = settings();
    const s = (spec && typeof spec === 'object') ? spec : { face: spec };
    const face = clean(s.face, 48);
    if (!face) return { ok: false, reason: 'missing-face' };
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const row = findRow(cur.rows, face);
    if (!row) return { ok: false, reason: 'not-tracked' };
    return { ok: true, face: face, marks: (row.marks || []).slice(), words: wordsOf(row.marks),
      name: row.name || '', faceWord: faceWord(row.marks), anonymous: !row.name };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    let anonymous = 0, named = 0;
    rows.forEach(function (r) { if (r && r.name) named++; else anonymous++; });
    const byMark = {};
    rows.forEach(function (r) { (r.marks || []).forEach(function (m) { byMark[m] = (byMark[m] || 0) + 1; }); });
    const common = Object.keys(byMark).sort(function (a, b) { return byMark[b] - byMark[a]; })
      .slice(0, 3).map(function (m) { return { mark: m, word: (MARKS[m] || {}).word || m, count: byMark[m] }; });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 strangerFace 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      faces: rows.length,
      anonymous: anonymous,
      named: named,
      common: common,
      markWords: MARK_KEYS.map(function (k) { return { key: k, word: MARKS[k].word, weight: MARKS[k].weight }; }),
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.strangerFace = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    MARKS: MARK_KEYS.map(function (k) { return { key: k, word: MARKS[k].word, weight: MARKS[k].weight }; }),
    meet: meet,
    name: name,
    recall: recall,
    match: match,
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
    compare: compare,
    wordsOf: wordsOf,
    faceWord: faceWord,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/stranger-face.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/stranger-face 已加载（' + VERSION + '）');
  }
})();
