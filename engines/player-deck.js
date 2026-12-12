/**
 * WorldAxis engines/player-deck.js (v2.630.0) — V36 玩家面 EXV36-18：玩家台面总索引
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   `player-index`（V35-18）只索引 V35 的十七本簿子；V36 又添了十四本。
 *   于是「我一共有几本簿子、哪几本活着」这件事在面板上**又一次**说不清了 ——
 *   这正是 V35 内部发生过的同一个缺口，只是换到了批次之间。
 *   本引擎把 V35 十七本 + V36 十四本合成一张表（31 行），一处看全。
 *
 * ── 与 player-index 的分工（不是重复建设）──────────────────────
 *   player-index 是 V35 批次的**内部**索引（17 行，写死 V35 清单）；
 *   本引擎是**跨批**总台面（31 行，写死 V35+V36 清单）。两张表都必须写死清单：
 *   扫 store 全键会把世界侧的每一个记账键都算成「玩家面」。
 *   若将来再有 V37，纪律是**扩这一张**（跨批表），而不是再开第三张。
 *
 * ── 为什么它必须不建账（与 player-index / player-fade 同纪律）────
 *   它是索引，不是簿子。零 store 写、不注册顶层键、零跨引擎写；每次读数现算。
 *   若为"快"而缓存一份计数，那份计数立刻成为第二真源，任何一次漏更新都会让面板说谎。
 *
 * ── 边界 ────────────────────────────────────────────────────────
 *   ① 零注入：不进 render/inject 的 SOURCES，不出 buildBlock。
 *   ② 不解读正文：只数条数、只看 at 字段。
 *   ③ 单簿形状异常只落该条 shapeOk:false，其余簿照常读数。
 *   ④ store 缺席 / 读抛 ⇒ 如实 store-absent / store-threw。
 *
 * ── 归因码（面外，由专锁逐条咬住）──────────────────────────────
 *   disabled / store-absent / store-threw
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.657.0';
  const LS_KEY = 'worldaxis_playerDeck_settings_v1';
  const DEF = { enabled: true, maxRows: 40 };
  const __REG = { key: LS_KEY, def: DEF, module: 'playerDeck', bounds: { maxRows: [8, 100] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  /**
   * 台面清单：V35 十七本 + V36 十四本 + 旧账一本（了解账 / EXV25-1）= 三十二本。
   *   batch 字段标明批次，方便面板分组；写死清单的理由见文件头。
   */
  const BOOKS = [
    { key: 'playerNote', label: '手记', batch: 'V35' },
    { key: 'playerTodo', label: '待办', batch: 'V35' },
    { key: 'playerWish', label: '心愿', batch: 'V35' },
    { key: 'playerClue', label: '线索', batch: 'V35' },
    { key: 'playerGrudge', label: '记仇', batch: 'V35' },
    { key: 'playerPraise', label: '感念', batch: 'V35' },
    { key: 'playerQuestion', label: '待答', batch: 'V35' },
    { key: 'playerOath', label: '誓言', batch: 'V35' },
    { key: 'playerGift', label: '赠礼', batch: 'V35' },
    { key: 'playerDebt', label: '人情', batch: 'V35' },
    { key: 'playerSecret', label: '机密', batch: 'V35' },
    { key: 'playerRumorHeard', label: '耳报', batch: 'V35' },
    { key: 'playerMood', label: '心境', batch: 'V35' },
    { key: 'playerGoal', label: '长志', batch: 'V35' },
    { key: 'playerMapNote', label: '勘注', batch: 'V35' },
    { key: 'playerSupply', label: '补给', batch: 'V35' },
    { key: 'playerSelfView', label: '自视', batch: 'V35' },
    { key: 'playerUnknowns', label: '未知', batch: 'V36' },
    { key: 'playerUnspoken', label: '未言', batch: 'V36' },
    { key: 'playerStake', label: '押注', batch: 'V36' },
    { key: 'playerLeakMap', label: '泄径', batch: 'V36' },
    { key: 'playerWindow', label: '时窗', batch: 'V36' },
    { key: 'playerLesson', label: '教训', batch: 'V36' },
    { key: 'playerTaboo', label: '雷区', batch: 'V36' },
    { key: 'playerKeepsake', label: '念物', batch: 'V36' },
    { key: 'playerSilence', label: '沉默', batch: 'V36' },
    { key: 'playerProvenance', label: '来源', batch: 'V36' },
    { key: 'playerTwoTell', label: '两说', batch: 'V36' },
    { key: 'playerHypo', label: '假说', batch: 'V36' },
    { key: 'playerDeadline', label: '期限', batch: 'V36' },
    { key: 'playerEcho', label: '复读', batch: 'V36' },
    // v2.624.0 上读数面：了解账（EXV25-1，v2.417.0 交付，**不是 EXV36 项**）——
    //   它在玩家面簿子里最老，但此前没有写口也没有读数位；本批补完后按「台面要合得上现场」入表。
    { key: 'playerKnowledge', label: '了解', batch: 'OLD' }
  ];

  const __stat = { reads: 0, refused: 0, faults: 0, lastReason: '' };

  function fault(kind, e) {
    __stat.faults += 1;
    __stat.lastReason = kind;
    try { if (WA.log) WA.log('warn', 'playerDeck:' + kind, e); } catch (e2) { /* 日志缺席不影响结论 */ }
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
      return { ok: false, reason: st.reason, error: st.error, books: [], total: 0, filled: 0 };
    }
    let total = 0;
    let filled = 0;
    const books = BOOKS.map(function (b) {
      const raw = st.s[b.key];
      const rows = Array.isArray(raw) ? raw : [];
      const shapeOk = Array.isArray(raw) || raw === undefined || raw === null;
      let lastAt = 0;
      rows.forEach(function (x) { const a = Number(x && x.at) || 0; if (a > lastAt) lastAt = a; });
      total += rows.length;
      if (rows.length > 0) filled += 1;
      return { key: b.key, label: b.label, batch: b.batch, count: rows.length, lastAt: lastAt || null, shapeOk: shapeOk };
    });
    __stat.reads += 1;
    return { ok: true, enabled: true, books: books, total: total, filled: filled };
  }

  /** 两位补零（ES5 口径，不用 padStart）。 */
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  /**
   * 把「最近一次写」的时刻压成 `MM-DD HH:mm`（**UTC**，与 at 的存储口径一致）。
   *   为什么不用本地时区：同一份世界在两台机器上要读成同一个时刻，否则读数会因环境漂移。
   *   为什么只到分钟：这一层回答的是「这一批停了多久」，不是「精确到毫秒的那一次写」。
   */
  function hhmm(at) {
    const d = new Date(Number(at) || 0);
    return p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()) + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes());
  }

  /** 面板读数：一句人话 + 有内容的簿子（最多 maxRows 项）。 */
  function view() {
    const cfg = settings();
    const s = snapshot();
    if (s.ok === false) {
      return { ok: false, reason: s.reason, enabled: cfg.enabled, total: 0, rows: [], text: '台面读不出来（' + (s.reason || '?') + '）' };
    }
    const rows = s.books
      .filter(function (b) { return b.count > 0; })
      .sort(function (a, b) { return (b.lastAt || 0) - (a.lastAt || 0); })
      .slice(0, Math.max(1, Math.min(100, Number(cfg.maxRows) || 40)));
    // v2.624.0 拓深：按批次拆读数。此前只报「32 本里 4 本活着」——
    //   而 V35/V36/旧账三批的**生命周期完全不同**（V35 是老面、V36 是新面、旧账是补接的），
    //   合成一个数的后果是：新面全空、老面很满，读起来像「一切正常」。
    //   分批之后，「哪一批在动」在读数里就能看见，不必点开 32 行去数。
    // v2.624.0 拓深三（R300）：分批层再往上提一层 —— 每批的「最近一次写」。
    //   「V36 0/14 本」只说得出现在是空的，说不出「是从来没人动，还是刚动过又清空」；
    //   「V35 3/17 本」也说不出这一批是刚刚还在动，还是停在很久以前。
    //   把 lastAt 提到分批层之后，「这一批停了多久」才在读数里有位 —— 而这是判断
    //   「面板是不是活在旧世界上」第一个要看的东西。
    //   空批一律 lastAt:null（**不是 0**）：0 会被读成「1970 年动过一次」，那是假时刻。
    const byBatch = {};
    s.books.forEach(function (b) {
      const k = b.batch || '?';
      const e = byBatch[k] || (byBatch[k] = { books: 0, filled: 0, total: 0, lastAt: null });
      e.books += 1;
      e.total += b.count;
      if (b.count > 0) e.filled += 1;
      const a = Number(b.lastAt) || 0;
      if (a > (Number(e.lastAt) || 0)) e.lastAt = a;
    });
    const batchLine = Object.keys(byBatch).map(function (k) {
      const e = byBatch[k];
      return k + ' ' + e.filled + '/' + e.books + ' 本' + (e.filled > 0 ? '（最近 ' + hhmm(e.lastAt) + '）' : '（空）');
    }).join(' · ');
    const text = s.total === 0
      ? '台面上还没有东西：' + BOOKS.length + ' 本簿子全空着（' + batchLine + '）'
      : ('台面上 ' + BOOKS.length + ' 本簿子里有 ' + s.filled + ' 本活着，共 ' + s.total + ' 条（' + batchLine + '）');
    return { ok: true, enabled: cfg.enabled, total: s.total, filled: s.filled, rows: rows, byBatch: byBatch, text: text };
  }

  /**
   * 台面清单的**只读出口**（v2.624.0）。
   *   为什么必须开这个口：`player-index`（V35 内部索引）此前自己写死了一份 17 行清单，
   *   于是「玩家面一共有几本簿子」在库里有两个数（17 与 31/32）——两个真源。
   *   v2.624.0 起改为：清单只有这一份（本文件的 BOOKS），player-index 从本出口取，
   *   它自己的 17 只是「按 batch 筛出来的结果」，不再是写死的常量。
   *   返回**副本**（深拷贝一层）：调用方改不动 BOOKS，避免「下游把清单改了」这种暗写。
   * @returns {Array<{key:string,label:string,batch:string}>}
   */
  function books() {
    return BOOKS.map(function (b) { return { key: b.key, label: b.label, batch: b.batch }; });
  }

  WA.playerDeck = {
    getSettings: settings, setSettings: saveSettings,
    snapshot: snapshot, view: view,
    books: books,
    stat: function () { return Object.assign({}, __stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/player-deck.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/player-deck 已加载（' + VERSION + '）');
})();
