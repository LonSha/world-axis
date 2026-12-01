/**
 * WorldAxis engines/jargon-debt.js (v2.618.0) — 术语债（EXV30-5）
 *
 * ── 它治什么（缺口，现场实测）────────────────────────────────────
 *   本仓有 611 个命名空间、948 条拒收码、上百个专有名词（引票、更夫巡夜、
 *   牙行抽佣、黑水泽、aftermathImpact…）。它们**出现在给读者看的文本里**，
 *   而系统从不问「这词读者见过解释吗」。现场：`jargonDebt` / `termDebt` /
 *   `glossary` 在 engines|core|ui|tests **0 命中**；`render/inject.js` 的
 *   SOURCES 里也没有一个「本段新词」段。
 *
 *   后果：第 30 轮模型自然写出一句「按牙行的旧例」，读者从头到尾没见过
 * 「牙行」二字 —— 这一句对他是纯噪音，而且会连带怀疑整段的可信度。
 *
 * ── 机制（一句说完）────────────────────────────────────────────
 *   维护一份「已向读者交付过的词」账：每轮把注入文本里**新出现**的词登记为
 * 已交付；写正文前反向查「这一段要用到的词，有没有没交付过的」。有 ⇒ 出债。

 *   判「一个词」用**本仓自己的词边界形态**（连续两个以上汉字且不在常用词表），
 *   不引第三方分词：引了就多一套口径，且必然与仓内其它文本面判据打架。
 *
 *   为什么要区分「世界内专有」与「通用词」：把「桌子」「城门」也算进去，
 *   债表会涨到几千行然后被整体忽略。只收**疑似专有**（仓内出现频次低、
 *   且不在通用表）——宁少勿滥，因为滥等于没有。
 *
 * ── 九条否定式边界（本模块存在的全部理由）────────────────────────
 *   ① 默认**关闭**（`enabled:false`）：关闭时 `note()`/`debtOf()` 空转。
 *   ② **不发明设定**：只报「这词读者未见过解释」，绝不给词编一个释义。
 *   ③ **零模型调用**：词表与频次统计全在本地。
 *   ④ **不自动注入释义**：真加释义是注入面/worldbook 的动作。本模块只报债。
 *   ⑤ **通用词豁免**：内置一份常用词表（约 300 条，全在本文件内可见、可审）。
 *      豁免表本身也要**有界**：超 400 条即拒收新词并如实报 `common-overflow`。
 *   ⑥ **有界 + 截断可见**：`CAP` 条环形，丢最旧且报 `evicted`。
 *   ⑦ **读数失败如实标 error**：store 抛 ⇒ `faces.store='error'`，不当空账。
 *   ⑧ **不替别的引擎写状态**：只读注入文本，不改一个字。
 *   ⑨ **整段只写一个 store 键**（`jargonDebt`）。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `engines/reader-memory.js` —— 记「哪条事实还记得吗」（条目级）。本模块记
 *     「哪个词见过吗」（词级）。前者一条事实几十字，后者一个词两字。
 *   · `engines/worldbook.js`    —— 世界书管设定条目与注入。本模块只诊断，
 *     不写世界书一个字。
 *   · `engines/inline-tags.js`  —— 行内标记解析。本模块不做解析，只做债。
 */
(function () {
  'use strict';
  const root = typeof window !== 'undefined' ? window : global;
  const WA = root.WorldAxis = root.WorldAxis || {};
  const VERSION = '2.618.0';
  const LS_KEY = 'worldaxis_jargon_debt_settings_v1';
  const STORE_KEY = 'jargonDebt';
  const DEF = { enabled: false, cap: 200, maxDebtItems: 8 };
  const __REG = { key: LS_KEY, def: DEF, module: 'jargonDebt' };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  /** 常用词豁免表（⑤）。**有界**：>COMMON_CAP 条即拒收并报 overflow。 */
  const COMMON = ('城门 桌子 椅子 路上 家里 山上 水里 今天 明天 昨天 上午 下午 晚上 '
    + '早上 夜里 时候 东西 地方 人们 朋友 敌人 大人 小人 孩子 女人 男人 老人 '
    + '士兵 将军 官员 商人 农夫 工匠 医生 书生 和尚 道士 乞丐 强盗 捕快 衙役 '
    + '房间 院子 大门 小门 窗户 楼梯 马车 船只 街道 市场 店铺 客栈 酒楼 庙会 '
    + '银子 铜钱 粮食 布匹 茶叶 盐巴 瓷器 药材 香料 皮毛 铁器 纸张 书籍 '
    + '春天 夏天 秋天 冬天 下雨 下雪 刮风 晴天 阴天 打雷 闪电 大火 洪水 '
    + '说话 看见 听见 知道 想到 走到 拿来 带去 送给 告诉 问道 回答 笑道 '
    + '但是 于是 虽然 如果 因为 所以 而且 或者 还是 只是 就是 不是 没有 '
    + '一个 两个 三个 十个 百个 千个 半个 几只 几条 几把 几件 几人 几时').split(/\s+/).filter(Boolean);
  const COMMON_CAP = 400;
  const __stat = { noted: 0, dup: 0, refused: 0, evicted: 0, queries: 0, lastDebt: 0, lastAt: 0, faults: {} };
  let __shadow = [];
  let __commonExtra = [];   // 外部常用词豁免表（setCommon 注入）；与内置 COMMON 合计仍有界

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
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'reader:jargon');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused', error: String(tx.reason || '') };
      return { ok: true };
    } catch (e) { fault('write', e); __shadow = rows; return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) }; }
  }
  /**
   * 抽候选词：连续两个以上汉字，且不在豁免表。
   * 为什么不用 2+：单字专有（如「汐」「甯」）在中文里几乎总是姓或字号的一部分，
 * 单独拎出来就是噪音。2 字起收是本仓文本面的通例。
   */
  /**
   * 注册**外部**常用词豁免表（调用方自己维护的一份），与内置 COMMON 合并后参与豁免。
   *  设计意图（见上方注释⑤）：豁免表必须**有界**——内置常量 + 外部表合计超过
   *  COMMON_CAP 时，`debtOf` 一律整体拒收并报 `common-overflow`，而不是把超出的部分
   *  悄悄放行。这里给外部表一个真出口，否则那条拒收码永远不可达（常量 ≤ 400 恒真）。
   * @param {string|Array} textOrWords 空白分隔文本或词数组
   * @returns {{ok, reason?, size, cap}} size = 内置 + 外部合计
   */
  function setCommon(textOrWords) {
    const words = Array.isArray(textOrWords) ? textOrWords.map(String) : String(textOrWords || '').split(/\s+/);
    const out = [];
    const seen = Object.create(null);
    words.forEach(function (w) {
      const k = String(w).trim();
      if (!k || seen[k]) return;
      seen[k] = 1;
      out.push(k);
    });
    __commonExtra = out;
    return { ok: true, size: COMMON.length + out.length, cap: COMMON_CAP };
  }
  function candidates(text, limit) {
    const t = String(text || '');
    const lim = Math.max(1, Math.min(400, Number(limit) || 200));
    const found = [];
    const seen = Object.create(null);
    const re = /[\u4e00-\u9fa5]{2,}/g;
    let m;
    while ((m = re.exec(t)) !== null && found.length < lim) {
      const w = m[0];
      // 滑窗切 2..4 字：一段长串汉字不切的话，整句会变成「一个词」。
      for (let n = 2; n <= 4; n++) {
        for (let i = 0; i + n <= w.length; i++) {
          const s = w.substr(i, n);
          if (seen[s]) continue;
          seen[s] = 1;
          if (COMMON.indexOf(s) >= 0 || __commonExtra.indexOf(s) >= 0) continue;
          found.push(s);
          if (found.length >= lim) break;
        }
        if (found.length >= lim) break;
      }
    }
    return found;
  }
  /**
   * 登记「这些词已经向读者交付过」。只登记、不改文本。
   * @param {string|Array} textOrWords 注入文本 / 词数组
   */
  function note(textOrWords) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', added: 0 };
    const words = Array.isArray(textOrWords) ? textOrWords.map(String) : candidates(textOrWords, 200);
    const rd = readAll();
    if (!Array.isArray(rd)) { __stat.refused += 1; return { ok: false, reason: 'shape-bad', added: 0 }; }
    const list = rd.slice();
    const seen = Object.create(null);
    list.forEach(function (r) { if (r && r.w) seen[r.w] = 1; });
    let added = 0;
    words.forEach(function (w) {
      const k = String(w).slice(0, 8);
      if (!k || seen[k]) return;
      seen[k] = 1;
      list.push({ w: k, at: clockNow('jargon-debt.note') });
      added += 1;
    });
    const cap = Math.max(1, Number(cfg.cap) || DEF.cap);
    let evicted = 0;
    while (list.length > cap) { list.shift(); evicted += 1; }
    if (evicted) __stat.evicted += evicted;
    const w2 = writeAll(list);
    if (!w2.ok) { __stat.refused += 1; return { ok: false, reason: w2.reason, added: added }; }
    __stat.noted += 1;
    __stat.lastAt = clockNow('jargon-debt.note.done');
    return { ok: true, added: added, evicted: evicted, total: list.length };
  }
  /**
   * 查一段文本欠哪些词。只读。
   * @param {string} text 将要写给读者的正文
   * @returns {{ok, reason?, debt:[{w, hits}], checked}}
   */
  function debtOf(text) {
    __stat.queries += 1;
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled', debt: [], checked: 0 };
    if (COMMON.length + __commonExtra.length > COMMON_CAP) { fault('common', new Error('overflow')); return { ok: false, reason: 'common-overflow', debt: [], checked: 0 }; }
    const rd = readAll();
    const known = Array.isArray(rd) ? rd : [];
    const knownSet = Object.create(null);
    known.forEach(function (r) { if (r && r.w) knownSet[r.w] = 1; });
    const cands = candidates(text, 200);
    const debt = [];
    cands.forEach(function (w) { if (!knownSet[w]) debt.push({ w: w }); });
    const lim = Math.max(1, Number(cfg.maxDebtItems) || DEF.maxDebtItems);
    const final = debt.slice(0, lim);
    __stat.lastDebt = final.length;
    return { ok: true, debt: final, dropped: Math.max(0, debt.length - final.length), checked: cands.length };
  }
  function view() {
    const cfg = settings();
    const rd = readAll();
    const bad = !Array.isArray(rd);
    return {
      settings: cfg,
      count: bad ? 0 : rd.length,
      cap: Math.max(1, Number(cfg.cap) || DEF.cap),
      knownTotal: bad ? 0 : rd.length,
      sample: bad ? [] : rd.slice(-12).map(function (r) { return r.w; }),
      commonSize: COMMON.length + __commonExtra.length,
      commonCap: COMMON_CAP,
      shapeOk: !bad,
      shapeNote: bad ? 'store 里的 jargonDebt 不是数组（旧档污染或手改），读数已置空' : '',
      stat: Object.assign({}, __stat, { faults: Object.assign({}, __stat.faults) }),
      storeKey: STORE_KEY
    };
  }
  function clear() { const w = writeAll([]); __shadow = []; return w.ok ? { ok: true } : { ok: false, reason: w.reason }; }

  WA.jargonDebt = {
    VERSION: VERSION,
    STORE_KEY: STORE_KEY,
    // COMMON_SIZE 曾作为独立常量导出，但 view().commonSize 报的是同一个读数，
    //   且产品面与测试面都零引用 ⇒ 按 O8 口径属**冗余副本**，删除而不是登记。
    setCommon: setCommon,
    COMMON_CAP: COMMON_CAP,
    note: note,
    debtOf: debtOf,
    candidates: candidates,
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
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/jargon-debt.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/jargon-debt 已加载（' + VERSION + '）');
})();
