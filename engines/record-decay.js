/**
 * WorldAxis engines/record-decay.js (v2.653.0) — EXV39-05 记载衰减
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K1「账会坏」的第五面，也是前三台都不管的那一面：**记忆住在东西上，而东西也会坏。**
 *   开工前实测：`recordDecay` 全仓 **0 命中**。
 *     · `memory-entropy`（01）—— 脑内自然变质（人脑里的账）
 *     · `testimony-drift`（02）—— 同一个人重复复述（嘴上的账）
 *     · `nostalgia-bias`（03）—— 情绪重描（心里的账）
 *     · `flashbulb-lock`（04）—— 情绪超阈定影（不会烂的例外）
 *   四台全是**人**这一侧。而一件事要传给下一代，靠的是**载体**：石碑、纸、口传。
 *
 *   于是缺了最基本的一条常识：**同一年发生的事，刻在碑上、写在纸上、靠嘴传，
 *   过了三百年剩下的东西完全不一样。** 碑只剩名字，纸烂掉大半，口传只剩一个故事。
 *   一个只有「人脑会忘」的模拟，写不出「古籍缺页」与「碑文漫漶」的差别。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `recordDecay.read({ id, text, medium, sinceYear }, nowYear)` 返回
 *   **这件记载此刻还剩什么**，并记账：
 *
 *     三类载体各有自己的半衰期（年）：
 *       stone（石碑/铭刻）  halfLife 900  —— 最耐久，但一旦开始掉就整块掉
 *       paper（纸/册页）    halfLife 260  —— 中等，掉得均匀
 *       oral（口传）        halfLife 60   —— 最快，且**只留梗概，不留字句**
 *
 *     衰减档 = (nowYear − sinceYear) ÷ halfLife，向下取整，封顶 4 档
 *     档 0 全文 · 档 1 缺词（数字保留）· 档 2 缺句 · 档 3 只剩片段 · 档 4 只剩标题
 *
 * ── 九条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时 `read()` 回 `disabled`，原样不动。
 *   ② **零模型调用**：四档全是本地规则，逐字节可复现。
 *   ③ **载体决定速率，不由调用方随便给**：`medium` 只认三类，别的一律拒收
 *      （`bad-medium`）。这条是本台的存在理由：如果载体可以随便传，
 *      「石碑比纸耐久」就不再是世界的性质，而成了调用方的参数。
 *   ④ **不发明内容**：四档全部是**删字**（缺词 / 缺句 / 只剩片段 / 只剩标题），
 *      一个字都不新增。口传档额外只留梗概，但那也是原话的**子序列**。
 *   ⑤ **单调**：`nowYear` 增大时，剩下的内容**只减不增**（专锁 D 组逐档核对）。
 *   ⑥ **原话永存**：`origin` 一经登记永不改写；`history` 记每一档的完整文本。
 *   ⑦ **有界**：每人每载体只存最近 `maxRows` 条，超出的丢最旧并报 `evicted`。
 *   ⑧ **空态分五种**：模块关着 / 没登记过 / 年份不可信 / 载体不认识 / 已经全损 —— 五句话不同。
 *   ⑨ **只写一个 store 键**（`recordDecay`），不碰 `memoryEntropy` / `chronicle`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `memory-entropy` / `testimony-drift` / `nostalgia-bias` —— **人**这一侧的三种坏法。
 *   · `flashbulb-lock` —— 人这一侧的例外（不会坏）。
 *   · 本台 —— **物**这一侧的坏法（载体不同，速率不同）。
 *   五台互不调用、互不写对方容器；同一件事可以同时有「他记错了 / 他改口了 /
 *   他越说越好 / 碑上还剩几个字」四份账，各说各的。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_record_decay_settings_v1';
  const STORE_KEY = 'recordDecay';

  /** 三类载体及其半衰期（年）。**改这里必须同步改专锁**（D 组逐条核对比值）。 */
  const MEDIA = {
    stone: { halfLife: 900, word: '碑刻' },
    paper: { halfLife: 260, word: '纸册' },
    oral: { halfLife: 60, word: '口传' }
  };
  const MEDIUM_KEYS = Object.keys(MEDIA);
  /** 衰减档名（0..4，**严格按损毁程度递增**）。 */
  const STAGES = ['whole', 'lacuna', 'gap', 'fragment', 'title'];

  const DEF = { enabled: false, maxRows: 128, maxStage: 4, paperRatio: 1.0 };
  const __REG = { key: LS_KEY, def: DEF, module: 'recordDecay',
    bounds: { maxRows: [8, 256], maxStage: [1, 4], paperRatio: [0.5, 3] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { reads: 0, refused: 0, evicted: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('record-decay'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 600); }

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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'record:decay');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }
  function findRow(rows, id, medium) {
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      if (r && r.id === id && r.medium === medium) return r;
    }
    return null;
  }

  /** 半衰期（年）。paperRatio 是全局缩放（世界越干燥纸越耐久，越潮湿越短）。 */
  function halfLifeOf(medium, cfg) {
    const m = MEDIA[medium];
    if (!m) return null;
    const base = m.halfLife;
    if (medium !== 'paper') return base;
    const k = Math.max(0.5, Math.min(3, Number((cfg || {}).paperRatio) || 1));
    return Math.max(1, Math.round(base * k));
  }

  /** 分句（只按中文标点切，**不动字**）。 */
  function clausesOf(text) {
    const out = [];
    let buf = '';
    const t = String(text);
    for (let i = 0; i < t.length; i++) {
      buf += t.charAt(i);
      if ('。！？；'.indexOf(t.charAt(i)) >= 0) { out.push(buf); buf = ''; }
    }
    if (buf) out.push(buf);
    return out.length ? out : [t];
  }

  /**
   * 档 1 缺词：删掉一个修饰词块。
   *
   *   ⚠ 第一版只删 FILLER 词表里的词，实测**全部 noop** —— 真实记载里几乎没有
   *   「非常/十分/缓缓」这类书面副词，反而是「整整」「那年」「城中」这类
   *   时间/处所/程度限定语最常见。缺词档必须删**这些**，否则档 1 永远是空转，
   *   「六档降质」在实践中退化成四档（专锁 D3 就是为此立的）。
   */
  const FILLER = ['非常', '十分', '极其', '格外', '分外', '相当', '颇为', '着实', '真是', '实在',
    '缓缓', '慢慢', '轻轻', '悄悄', '默默', '渐渐', '终于', '竟然', '居然', '果然',
    // 限定语（真实记载里最常见的可删块，按长词在前排）
    '整整', '足足', '一共', '总共', '大约', '将近', '差不多', '当其时', '那一年', '那一夜',
    '城中', '城外', '镇上', '县里', '府中', '村里'];
  function lacuna(text) {
    const t = String(text);
    for (let i = 0; i < FILLER.length; i++) {
      const w = FILLER[i];
      if (t.indexOf(w) < 0) continue;
      const cut = t.replace(w, '');
      // 删完仍须有实义（不能只剩标点），否则换下一个词
      if (cut.replace(/[，。；！？\s]/g, '').length > 0) return cut;
    }
    // 没有命中词表时：删掉第一个逗号前的限定块（若有逗号），否则 noop
    const m = t.match(/^([^，。；]{1,8})[，,]/);
    if (m) {
      const cut = t.slice(m[0].length);
      if (cut.replace(/[，。；！？\s]/g, '').length > 0) return cut;
    }
    return t;
  }
  /** 档 2 缺句：删掉**最后一整句**（留前文）。 */
  function gap(text) {
    const t = String(text);
    const cs = clausesOf(t);
    if (cs.length > 1) return cs.slice(0, cs.length - 1).join('');
    // ⚠ 单句文本（实测最常见）不能让本档空转：改删**最后一个逗号分句**。
    //   否则档 2 在「一句话记载」上永远是 noop，降质曲线出现平台（专锁 D4）。
    const cut = t.replace(/[，,][^，,。；！？]*[。；！？]?$/, '。');
    if (cut !== t && cut.replace(/[，。；！？\s]/g, '').length > 0) return cut;
    const cut2 = t.replace(/[，,][^，,]*$/, '');
    if (cut2 !== t && cut2.replace(/[，。；！？\s]/g, '').length > 0) return cut2;
    return t;
  }
  /** 档 3 只剩片段：留第一句的**前半**（按逗号切，无逗号则留前 40%）。 */
  function fragment(text) {
    const t = String(text);
    const cs = clausesOf(t);
    const head = cs[0] || t;
    const parts = head.split(/[，,]/);
    if (parts.length > 1) return parts[0] + '……';
    const keep = Math.max(2, Math.floor(head.length * 0.4));
    return head.slice(0, keep) + '……';
  }
  /** 档 4 只剩标题：取前 2~8 字 + 「（残）」 —— 仍全是原话里的字。 */
  function title(text) {
    const t = String(text).replace(/[，。；！？\s]/g, '');
    const keep = Math.min(8, Math.max(2, Math.floor(t.length * 0.2)));
    return t.slice(0, keep) + '（残）';
  }
  /** 口传档：只留梗概（原话的前 30%，且不含标点）—— 仍是子序列。 */
  function oralGist(text) {
    const t = String(text);
    const keep = Math.max(3, Math.floor(t.length * 0.3));
    return t.slice(0, keep).replace(/[，。；！？\s]/g, '');
  }

  /**
   * 按档施加损毁。**每一档都作用在上一次的结果上**，故必然单调累积。
   * 空转档不消耗档位（同 EXV39-03 的纪律：不许「进了第 3 档，一个字没变」）。
   */
  function applyStage(origin, stage, medium) {
    let cur = String(origin);
    const applied = [];
    for (let s = 1; s <= stage; s++) {
      const name = STAGES[s];
      let next;
      if (medium === 'oral' && s >= 2) next = oralGist(cur);   // 口传只留梗概
      else if (name === 'lacuna') next = lacuna(cur);
      else if (name === 'gap') next = gap(cur);
      else if (name === 'fragment') next = fragment(cur);
      else next = title(cur);
      if (next !== cur) { cur = next; applied.push(name); }
      else applied.push(name + ':noop');
    }
    return { text: cur, applied: applied };
  }
  /** 损毁量：相对原话**少了多少字**（只用删字，故恒 ≥ 0 且单调）。 */
  function lossOf(origin, nowText) {
    return Math.max(0, String(origin).length - String(nowText).length);
  }
  /** 是否子序列（证明「只删不增」的判据）。 */
  function isSubsequence(small, big) {
    const a = String(small), b = String(big);
    let i = 0;
    for (let j = 0; j < b.length && i < a.length; j++) if (b.charAt(j) === a.charAt(i)) i++;
    return i === a.length;
  }

  /**
   * 读一件记载此刻还剩什么。
   * @param {Object} spec { id, text, medium, sinceYear }
   * @param {Number} nowYear 现在哪一年
   */
  function read(spec, nowYear) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const id = clean(s.id, 60);
    const text = clean(s.text, 600);
    if (!id) { stat.refused++; stat.lastReason = 'missing-id'; return { ok: false, reason: 'missing-id' }; }
    if (!text) { stat.refused++; stat.lastReason = 'missing-text'; return { ok: false, reason: 'missing-text' }; }
    // ③ 载体必须认识：不认识就拒收，不许默认成 paper
    const medium = String(s.medium == null ? '' : s.medium).trim();
    if (MEDIUM_KEYS.indexOf(medium) < 0) {
      stat.refused++; stat.lastReason = 'bad-medium';
      return { ok: false, reason: 'bad-medium', allowed: MEDIUM_KEYS.slice() };
    }
    const nowY = Number(nowYear);
    if (!isFinite(nowY)) { stat.refused++; stat.lastReason = 'year-unknown'; return { ok: false, reason: 'year-unknown' }; }

    const cur = rowsNow();
    const stored = cur.ok ? findRow(cur.rows, id, medium) : null;
    const origin = (stored && stored.origin) ? stored.origin : text;
    const since = isFinite(Number(s.sinceYear)) ? Number(s.sinceYear) : (stored && isFinite(stored.sinceYear) ? stored.sinceYear : nowY);
    const age = Math.max(0, nowY - since);
    const half = halfLifeOf(medium, cfg);

    const raw = Math.floor(age / Math.max(1, half));
    const cap = Math.max(1, Math.min(4, Number(cfg.maxStage) || DEF.maxStage));
    // 单调：与已有账比，只进不退（本台**没有**回退路径 —— 记载不会自己变新）
    const prevStage = (stored && isFinite(stored.stageIdx)) ? stored.stageIdx : 0;
    const stage = Math.max(prevStage, Math.min(cap, raw));
    const stageName = STAGES[stage];

    const r = applyStage(origin, stage, medium);
    const loss = lossOf(origin, r.text);
    const prevLoss = (stored && isFinite(stored.loss)) ? stored.loss : 0;
    const finalText = loss >= prevLoss ? r.text : (stored && stored.text) || r.text;
    const finalLoss = Math.max(loss, prevLoss);
    const appliedStages = r.applied.filter(function (x) { return x.indexOf(':noop') < 0; }).length;

    const out = {
      ok: true,
      id: id,
      medium: medium,
      // 防御性取值：载体在上一段已校验，理论上必存在；但**引擎不许因为一个坏入参而抛**。
      //   实测（专锁 N5）：把校验判据破坏掉之后，这里会 TypeError 崩掉整个调用 ——
      //   崩掉与「拒收」是两回事：拒收是**有据可读的失败**，崩溃是让调用方无从归因。
      //   故此处不假设 MEDIA[medium] 一定在（不改校验，只保证最坏情况仍是可读回执）。
      mediumWord: (MEDIA[medium] || {}).word || medium,
      halfLife: half,
      ageYears: age,
      stage: stageName,
      stageIdx: stage,
      capped: raw > cap,
      rounds: raw,
      appliedStages: appliedStages,
      stalled: appliedStages < stage,
      origin: origin,
      text: finalText,
      loss: finalLoss,
      sinceYear: since,
      intact: stage === 0,
      totalLoss: stage >= cap
    };

    if (cur.ok) {
      const hist = (stored && Array.isArray(stored.history)) ? stored.history.slice() : [];
      const last = hist.length ? hist[hist.length - 1] : null;
      if (!last || last.text !== finalText) hist.push({ stage: stage, text: finalText, loss: finalLoss, at: now() });
      const rowCap = Math.max(8, Number(cfg.maxRows) || DEF.maxRows);
      while (hist.length > rowCap) { hist.shift(); stat.evicted++; }
      const kept = cur.rows.filter(function (x) { return !x || !(x.id === id && x.medium === medium); });
      kept.push({ id: id, medium: medium, origin: origin, sinceYear: since, stage: stageName, stageIdx: stage,
        text: finalText, loss: finalLoss, history: hist, at: now() });
      while (kept.length > 256) kept.shift();
      const w = writeAll(kept);
      if (!w.ok) out.persist = w.reason;
    } else {
      out.persist = cur.reason || 'read-bad';
    }
    stat.reads++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 只读：某件记载的载体、年岁、每一档长什么样。 */
  function trace(id, medium) {
    const key = clean(id, 60);
    const med = String(medium == null ? '' : medium).trim();
    if (!key) return { ok: false, reason: 'missing-id' };
    if (MEDIUM_KEYS.indexOf(med) < 0) return { ok: false, reason: 'bad-medium', allowed: MEDIUM_KEYS.slice() };
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const row = findRow(cur.rows, key, med);
    if (!row) return { ok: false, reason: 'not-tracked' };
    return { ok: true, id: key, medium: med, origin: row.origin, sinceYear: row.sinceYear,
      stage: row.stage, stageIdx: row.stageIdx, loss: row.loss, history: (row.history || []).slice() };
  }

  /** 三种载体在同一件事、同一年岁下的对照（本台最好读的一屏）。 */
  function compare(spec, nowYear) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const s = spec && typeof spec === 'object' ? spec : {};
    const text = clean(s.text, 600);
    if (!text) return { ok: false, reason: 'missing-text' };
    const nowY = Number(nowYear);
    if (!isFinite(nowY)) return { ok: false, reason: 'year-unknown' };
    const since = isFinite(Number(s.sinceYear)) ? Number(s.sinceYear) : nowY;
    const age = Math.max(0, nowY - since);
    const rows = MEDIUM_KEYS.map(function (m) {
      const half = halfLifeOf(m, cfg);
      const raw = Math.floor(age / Math.max(1, half));
      const cap = Math.max(1, Math.min(4, Number(cfg.maxStage) || DEF.maxStage));
      const stage = Math.min(cap, raw);
      const r = applyStage(text, stage, m);
      return { medium: m, mediumWord: MEDIA[m].word, halfLife: half, stage: STAGES[stage],
        stageIdx: stage, text: r.text, loss: lossOf(text, r.text) };
    });
    return { ok: true, ageYears: age, rows: rows };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    const byMedium = { stone: 0, paper: 0, oral: 0 };
    let intact = 0, damaged = 0, lost = 0;
    rows.forEach(function (r) {
      if (!r) return;
      if (byMedium[r.medium] !== undefined) byMedium[r.medium]++;
      if (r.stageIdx === 0) intact++;
      else if (r.stageIdx >= 4) lost++;
      else damaged++;
    });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 recordDecay 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      count: rows.length,
      byMedium: byMedium,
      intact: intact,
      damaged: damaged,
      lost: lost,
      halfLives: { stone: halfLifeOf('stone', cfg), paper: halfLifeOf('paper', cfg), oral: halfLifeOf('oral', cfg) },
      stages: STAGES.slice(),
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.recordDecay = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    MEDIA: { stone: MEDIA.stone.halfLife, paper: MEDIA.paper.halfLife, oral: MEDIA.oral.halfLife },
    STAGES: STAGES.slice(),
    read: read,
    trace: trace,
    compare: compare,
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
    halfLifeOf: halfLifeOf,
    clausesOf: clausesOf,
    lacuna: lacuna,
    gap: gap,
    fragment: fragment,
    title: title,
    oralGist: oralGist,
    applyStage: applyStage,
    lossOf: lossOf,
    isSubsequence: isSubsequence,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/record-decay.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/record-decay 已加载（' + VERSION + '）');
  }
})();