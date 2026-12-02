/**
 * WorldAxis engines/player-index.js (v2.623.0) — V35 玩家面 EXV35-18：玩家面总索引
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   另外 17 台玩家簿记各写各的顶层键。玩家（以及面板）想知道「这一路我究竟记了多少东西、
 *   哪一类是活的」，此前只能一台一台去问 —— 没有一处能一眼看全。本引擎把这件事收成一张表。
 *
 * ── 为什么它必须**不建账**────────────────────────────────────────
 *   它是索引，不是簿子。若为"快"而缓存一份计数，那份计数就会与真实簿记构成第二真源，
 *   且任何一次漏更新都会让面板开始说谎。因此本文件：
 *     ① 零 store 写（全文没有一次 transact 调用，也不注册任何顶层键）；
 *     ② 零跨引擎写；每次读数都**现算**——慢一点，但读数唯一来自真源。
 *
 * ── 机制 ────────────────────────────────────────────────────────
 *   snapshot(opt)   逐簿读数：{key,label,count,lastAt,shapeOk} + 合计 / 有内容的类数
 *   view()          面板读数：一句人话 + 有内容的簿子（最多 maxRows 项）
 *
 * ── 边界 ────────────────────────────────────────────────────────
 *   ① 零注入（v2.623.0 首版）：不进 render/inject 的 SOURCES，不出 buildBlock。
 *   ② 零写：本文件是只读面；写口一律在各簿记自己的 add / update / remove。
 *   ③ 不做语义解析：只数条数、只看 at 字段，不解读任何文本。
 *   ④ store 缺席 / 读抛 ⇒ 如实 store-absent / store-threw（不假装读到 0 条）。
 *
 * ── 归因码（面外，由专锁逐条咬住）──────────────────────────────
 *   disabled / store-absent / store-threw
 *   注：shape-bad 不设独立码 —— 单簿形状异常只落在该条的 shapeOk:false，
 *   其余簿照常读数（一处手改的旧档不该让整张索引瞎掉）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.623.0';
  const LS_KEY = 'worldaxis_player_index_settings_v1';
  const DEF = { enabled: true, maxRows: 40 };
  const __REG = { key: LS_KEY, def: DEF, module: 'playerIndex', bounds: { maxRows: [4, 100] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  /**
   * 被索引的簿子清单。
   *   刻意**写死**而不是扫描 store 的顶层键：扫全键会把世界侧的每一个记账键也算成「玩家面」，
   *   面板上就会出现一堆玩家根本没碰过的行。清单要与引擎落点一一对应，由专锁咬住条数。
   */
  const BOOKS = [
    { key: 'playerNote', label: '手记' },
    { key: 'playerTodo', label: '待办' },
    { key: 'playerWish', label: '心愿' },
    { key: 'playerClue', label: '线索' },
    { key: 'playerGrudge', label: '记仇' },
    { key: 'playerPraise', label: '感念' },
    { key: 'playerQuestion', label: '待答' },
    { key: 'playerOath', label: '誓言' },
    { key: 'playerGift', label: '赠礼' },
    { key: 'playerDebt', label: '人情' },
    { key: 'playerSecret', label: '机密' },
    { key: 'playerRumorHeard', label: '耳报' },
    { key: 'playerMood', label: '心境' },
    { key: 'playerGoal', label: '长志' },
    { key: 'playerMapNote', label: '批注' },
    { key: 'playerSupply', label: '补给' },
    { key: 'playerSelfView', label: '自视' }
  ];

  const __stat = { reads: 0, refused: 0, faults: 0, lastReason: '' };

  function fault(kind, e) {
    __stat.faults += 1;
    __stat.lastReason = kind;
    try { if (WA.log) WA.log('warn', 'playerIndex:' + kind, e); } catch (e2) { /* 日志缺席不影响结论 */ }
  }
  function settings() {
    const raw = WA.settingsBus ? (WA.settingsBus.read(__REG) || {}) : {};
    return WA.settingsBus
      ? WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw))
      : Object.assign({}, DEF, raw);
  }
  function saveSettings(next) {
    const v = Object.assign({}, settings(), next || {});
    if (!WA.settingsBus) return v;
    return WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, v));
  }

  /** 只读一次 store；读不到就如实说读不到。 */
  function readState() {
    if (!WA.store || typeof WA.store.get !== 'function') return { ok: false, reason: 'store-absent' };
    try {
      const s = WA.store.get();
      if (!s || typeof s !== 'object') return { ok: false, reason: 'store-absent' };
      return { ok: true, s: s };
    } catch (e) { fault('read', e); return { ok: false, reason: 'store-threw', error: String((e && e.message) || e) }; }
  }

  /**
   * 逐簿读数（现算，不缓存）。
   * @returns {{ok:boolean, reason?:string, enabled?:boolean, books?:Array, total?:number, filled?:number}}
   */
  function snapshot() {
    const cfg = settings();
    if (!cfg.enabled) {
      __stat.refused += 1;
      __stat.lastReason = 'disabled';
      return { ok: false, reason: 'disabled', enabled: false, books: [], total: 0, filled: 0 };
    }
    const st = readState();
    if (st.ok === false) {
      __stat.refused += 1;
      __stat.lastReason = st.reason;
      return { ok: false, reason: st.reason, error: st.error, enabled: true, books: [], total: 0, filled: 0 };
    }
    __stat.reads += 1;
    let total = 0;
    let filled = 0;
    const books = BOOKS.map(function (b) {
      const rows = st.s[b.key];
      if (Array.isArray(rows)) {
        let lastAt = 0;
        for (let i = 0; i < rows.length; i += 1) {
          const a = Number(rows[i] && rows[i].at) || 0;
          if (a > lastAt) lastAt = a;
        }
        total += rows.length;
        if (rows.length > 0) filled += 1;
        return { key: b.key, label: b.label, count: rows.length, lastAt: lastAt, shapeOk: true };
      }
      // 键存在但不是数组 ⇒ 该簿旧档被手改过：count 记 0、shapeOk:false，但**不影响其它簿**。
      return { key: b.key, label: b.label, count: 0, lastAt: 0, shapeOk: rows === undefined || rows === null };
    });
    return { ok: true, enabled: true, books: books, total: total, filled: filled };
  }

  /** 面板读数：一句人话 + 有内容的簿子（空簿不进列表，避免一行行"0 条"刷屏）。 */
  function view() {
    const cfg = settings();
    const n = snapshot();
    if (n.ok === false) {
      return { ok: false, reason: n.reason, enabled: cfg.enabled, total: 0, filled: 0, books: [],
        text: '玩家面索引读不出来（' + (n.reason || '?') + '）' };
    }
    const cap = Math.max(1, Math.min(100, Number(cfg.maxRows) || 40));
    const shown = n.books.filter(function (b) { return b.count > 0; }).slice(0, cap);
    const text = n.total === 0
      ? '玩家面还没有记账：从手记开始写第一条'
      : '玩家面已记 ' + n.total + ' 条，' + n.filled + ' 类有内容';
    return { ok: true, enabled: cfg.enabled, total: n.total, filled: n.filled, shown: shown.length,
      books: shown, text: text };
  }

  WA.playerIndex = {
    getSettings: settings, setSettings: saveSettings,
    snapshot: snapshot, view: view,
    stat: function () { return Object.assign({}, __stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/player-index.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/player-index 已加载（' + VERSION + '）');
})();