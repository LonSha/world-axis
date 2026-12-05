/**
 * WorldAxis engines/player-index.js (v2.630.0) — V35 玩家面 EXV35-18：玩家面总索引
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
 * ── 清单来源（v2.624.0 起：单源，不再自己写死一份）────────────────
 *   首版（v2.623.0）在本文件里写死了一张 17 行清单。那让「玩家面有几本簿子」
 *   在库里出现了两个数：本文件的 17，与 `player-deck` 跨批台面的 31/32。
 *   两个数各自「都对」，但没人能说出它们为什么不同——这就是第二真源。
 *   v2.624.0 起：清单**只从** `WA.playerDeck.books()` 取（那一份是跨批总表，
 *   纪律上「将来再有 V37 只扩那一张」）。本文件默认读数覆盖**全部**簿子；
 *   传 `{ batch: 'V35' }` 则只筛出 V35 那十七本——17 从此是**算出来的**，不是写死的。
 *   缺 deck（装载顺序/按需装载）⇒ 如实 `engine-absent`，不退回一份陈旧副本：
 *   回退副本等于把刚消灭的第二真源又请回来。
 *
 * ── 边界 ────────────────────────────────────────────────────────
 *   ① 零注入（v2.623.0 首版）：不进 render/inject 的 SOURCES，不出 buildBlock。
 *   ② 零写：本文件是只读面；写口一律在各簿记自己的 add / update / remove。
 *   ③ 不做语义解析：只数条数、只看 at 字段，不解读任何文本。
 *   ④ store 缺席 / 读抛 ⇒ 如实 store-absent / store-threw（不假装读到 0 条）。
 *
 * ── 归因码（面外，由专锁逐条咬住）──────────────────────────────
 *   disabled / store-absent / store-threw / engine-absent
 *   注：engine-absent 是本文件**清单源**不在场（player-deck 未装载）——与 store 读不出来
 *   是两件事：后者是存档缺席，前者是「我连该索引哪几本都问不到」。
 *   注：shape-bad 不设独立码 —— 单簿形状异常只落在该条的 shapeOk:false，
 *   其余簿照常读数（一处手改的旧档不该让整张索引瞎掉）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.642.0';
  const LS_KEY = 'worldaxis_player_index_settings_v1';
  const DEF = { enabled: true, maxRows: 40 };
  const __REG = { key: LS_KEY, def: DEF, module: 'playerIndex', bounds: { maxRows: [4, 100] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  /**
   * 取清单（v2.624.0：从 `WA.playerDeck.books()` 派生，本文件不再自带一份）。
   *
   * 为什么仍**不**扫描 store 的顶层键：扫全键会把世界侧的每一个记账键也算成「玩家面」，
   *   面板上就会出现一堆玩家根本没碰过的行。清单必须来自一张**人工维护的**表——
   *   只不过那张表现在只有一份（player-deck 的 BOOKS），不在两个文件里各写一遍。
   *
   * @param {object} [opt] `{ batch: 'V35'|'V36'|'OLD', keys: [key...] }`
   * @returns {Array|null} 清单副本；**null = 台面不在场**（不能回退陈旧副本）
   */
  function bookList(opt) {
    const d = WA.playerDeck;
    if (!d || typeof d.books !== 'function') return null;
    const all = d.books() || [];
    const s = (opt && typeof opt === 'object') ? opt : {};
    const batch = typeof s.batch === 'string' ? s.batch : '';
    const keys = Array.isArray(s.keys) ? s.keys : null;
    let list = all;
    if (batch) list = list.filter(function (b) { return b.batch === batch; });
    if (keys) list = list.filter(function (b) { return keys.indexOf(b.key) >= 0; });
    return list;
  }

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
  function snapshot(opt) {
    const cfg = settings();
    if (!cfg.enabled) {
      __stat.refused += 1;
      __stat.lastReason = 'disabled';
      return { ok: false, reason: 'disabled', enabled: false, books: [], total: 0, filled: 0, bookCount: 0 };
    }
    const list = bookList(opt);
    if (!list) {
      // 清单的源（player-deck）不在场 ⇒ 如实缺席。**不**退回一份本轮自己存着的旧清单：
      //   那会把「V37 又添了簿子、而这里还是旧数」变成一片安静。
      __stat.refused += 1;
      __stat.lastReason = 'engine-absent';
      return { ok: false, reason: 'engine-absent', missing: ['playerDeck'], enabled: true, books: [], total: 0, filled: 0, bookCount: 0 };
    }
    const st = readState();
    if (st.ok === false) {
      __stat.refused += 1;
      __stat.lastReason = st.reason;
      return { ok: false, reason: st.reason, error: st.error, enabled: true, books: [], total: 0, filled: 0, bookCount: 0 };
    }
    __stat.reads += 1;
    let total = 0;
    let filled = 0;
    const books = list.map(function (b) {
      const rows = st.s[b.key];
      if (Array.isArray(rows)) {
        let lastAt = 0;
        for (let i = 0; i < rows.length; i += 1) {
          const a = Number(rows[i] && rows[i].at) || 0;
          if (a > lastAt) lastAt = a;
        }
        total += rows.length;
        if (rows.length > 0) filled += 1;
        return { key: b.key, label: b.label, batch: b.batch, count: rows.length, lastAt: lastAt, shapeOk: true };
      }
      // 键存在但不是数组 ⇒ 该簿旧档被手改过：count 记 0、shapeOk:false，但**不影响其它簿**。
      return { key: b.key, label: b.label, batch: b.batch, count: 0, lastAt: 0, shapeOk: rows === undefined || rows === null };
    });
    return { ok: true, enabled: true, books: books, total: total, filled: filled, bookCount: books.length };
  }

  /** 面板读数：一句人话 + 有内容的簿子（空簿不进列表，避免一行行"0 条"刷屏）。
   *  @param {object} [opt] 同 snapshot 的 `{ batch, keys }`；缺省 = 全部簿子。 */
  function view(opt) {
    const cfg = settings();
    const n = snapshot(opt);
    if (n.ok === false) {
      return { ok: false, reason: n.reason, enabled: cfg.enabled, total: 0, filled: 0, books: [],
        text: '玩家面索引读不出来（' + (n.reason || '?') + '）' };
    }
    const cap = Math.max(1, Math.min(100, Number(cfg.maxRows) || 40));
    const shown = n.books.filter(function (b) { return b.count > 0; }).slice(0, cap);
    const text = n.total === 0
      ? '玩家面还没有记账：' + n.bookCount + ' 本簿子全空着'
      : '玩家面已记 ' + n.total + ' 条，' + n.filled + ' 类有内容（清单 ' + n.bookCount + ' 本）';
    return { ok: true, enabled: cfg.enabled, total: n.total, filled: n.filled, bookCount: n.bookCount,
      shown: shown.length, books: shown, text: text };
  }

  WA.playerIndex = {
    getSettings: settings, setSettings: saveSettings,
    snapshot: snapshot, view: view,
    books: bookList,
    stat: function () { return Object.assign({}, __stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/player-index.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/player-index 已加载（' + VERSION + '）');
})();