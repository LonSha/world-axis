/**
 * WorldAxis engines/player-fade.js (v2.630.0) — V36 玩家面 EXV36-15：记忆褪色读数
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   玩家面已有 32 本簿子（V35 十七本 + V36 十四本 + 旧账「了解」一本），但它们全都**一样新**：
 *   `playerRumorHeard` 里三年前听说的一句话，和昨天刚记的一条手记，在读数上没有任何差别。
 *   可人是会忘的 —— 「哪条还热、哪条已经只剩个影子」这件事，没有任何引擎算过。
 *   本引擎给出一份**只读**的褪色读数：按写入轮号算龄，按簿子各自的半衰期分四档。
 *
 * ── 为什么它必须不建账（与 player-index 同一条纪律）──────────────
 *   褪色是**算出来的量**，不是记下来的事实。若为省事把结果缓存进一个顶层键，
 *   那份缓存立刻成为第二真源：任何一次漏更新都会让面板开始说谎。
 *   因此本文件：① 零 store 写、不注册任何顶层键；② 零跨引擎写；③ 每次调用现算。
 *
 * ── 分档与半衰期（为什么不是一个固定的 30 轮）────────────────────
 *   同一个轮数在不同簿子里意味着不同的事：
 *   「誓言」「记仇」放半年也还是那件事（half=40）；「耳报」「心境」三天就凉（half=6）。
 *   四档：fresh ≤ half/4、soft ≤ half、faded ≤ half×3、ghost > half×3。
 *   这套档位是**叙事口径**，不是精度：它只回答「这条还热吗」，不回答「这条还算不算数」。
 *
 * ── 边界 ────────────────────────────────────────────────────────
 *   ① 零注入：不进 render/inject 的 SOURCES，不出 buildBlock。
 *   ② 不读正文内容：只看 round 字段与条数 —— 判据不需要读懂玩家写了什么。
 *   ③ 单簿形状异常只落该条 shapeOk:false，其余簿照常读数（一处手改的旧档不该让整张表瞎掉）。
 *   ④ store 缺席 / 读抛 ⇒ 如实 store-absent / store-threw。
 *
 * ── 归因码（面外，由专锁逐条咬住）──────────────────────────────
 *   disabled / store-absent / store-threw
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.650.0';
  const LS_KEY = 'worldaxis_playerFade_settings_v1';
  const DEF = { enabled: true, maxRows: 40 };
  const __REG = { key: LS_KEY, def: DEF, module: 'playerFade', bounds: { maxRows: [4, 100] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  /**
   * 被读的簿子 + 各自的半衰期（轮）。
   *   刻意**写死**而不是扫 store 全键：扫全键会把世界侧的每一个记账键都算进来。
   *   half 的取值带**叙事判断**（记仇慢、耳报快），不是从数据里拟合的。
   */
  const BOOKS = [
    { key: 'playerNote', label: '手记', half: 12 },
    { key: 'playerTodo', label: '待办', half: 8 },
    { key: 'playerWish', label: '心愿', half: 30 },
    { key: 'playerClue', label: '线索', half: 16 },
    { key: 'playerGrudge', label: '记仇', half: 40 },
    { key: 'playerPraise', label: '感念', half: 40 },
    { key: 'playerQuestion', label: '待答', half: 20 },
    { key: 'playerOath', label: '誓言', half: 40 },
    { key: 'playerGift', label: '赠礼', half: 20 },
    { key: 'playerDebt', label: '人情', half: 30 },
    { key: 'playerSecret', label: '机密', half: 30 },
    { key: 'playerRumorHeard', label: '耳报', half: 6 },
    { key: 'playerMood', label: '心境', half: 6 },
    { key: 'playerGoal', label: '长志', half: 36 },
    { key: 'playerMapNote', label: '勘注', half: 20 },
    { key: 'playerSupply', label: '补给', half: 10 },
    { key: 'playerSelfView', label: '自视', half: 24 },
    { key: 'playerUnknowns', label: '未知', half: 24 },
    { key: 'playerUnspoken', label: '未言', half: 16 },
    { key: 'playerStake', label: '押注', half: 18 },
    { key: 'playerLeakMap', label: '泄径', half: 30 },
    { key: 'playerWindow', label: '时窗', half: 10 },
    { key: 'playerLesson', label: '教训', half: 40 },
    { key: 'playerTaboo', label: '雷区', half: 30 },
    { key: 'playerKeepsake', label: '念物', half: 40 },
    { key: 'playerSilence', label: '沉默', half: 12 },
    { key: 'playerProvenance', label: '来源', half: 18 },
    { key: 'playerTwoTell', label: '两说', half: 20 },
    { key: 'playerHypo', label: '假说', half: 24 },
    { key: 'playerDeadline', label: '期限', half: 10 },
    { key: 'playerEcho', label: '复读', half: 20 }
  ];

  const BANDS = ['fresh', 'soft', 'faded', 'ghost'];
  const __stat = { reads: 0, refused: 0, faults: 0, lastReason: '' };

  function fault(kind, e) {
    __stat.faults += 1;
    __stat.lastReason = kind;
    try { if (WA.log) WA.log('warn', 'playerFade:' + kind, e); } catch (e2) { /* 日志缺席不影响结论 */ }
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
  function roundNow() {
    try {
      const s = (WA.store && typeof WA.store.get === 'function' ? WA.store.get() : null) || {};
      if (WA.evolution && typeof WA.evolution.roundOf === 'function') return Number(WA.evolution.roundOf(s)) || 0;
    } catch (e) { fault('round', e); }
    return 0;
  }
  /** 四档：fresh / soft / faded / ghost。age 与 half 都是「轮」。 */
  function bandOf(age, half) {
    const h = half > 0 ? half : 12;
    if (age <= h / 4) return 'fresh';
    if (age <= h) return 'soft';
    if (age <= h * 3) return 'faded';
    return 'ghost';
  }
  /** 一条的龄：优先 round（写入轮号），退回 at 无法比较轮 ⇒ 记 0 并不假装。 */
  function ageOf(x, now) {
    const r = Number(x && x.round);
    if (!Number.isFinite(r) || r <= 0) return null;
    return Math.max(0, now - r);
  }

  /**
   * 逐簿褪色读数（现算，不缓存）。
   * @returns {{ok:boolean, reason?:string, enabled?:boolean, books?:Array, bands?:Object, total?:number, now?:number}}
   */
  function snapshot() {
    const cfg = settings();
    if (!cfg.enabled) {
      __stat.refused += 1;
      __stat.lastReason = 'disabled';
      return { ok: false, reason: 'disabled', enabled: false, books: [], bands: {}, total: 0 };
    }
    const st = readState();
    if (st.ok === false) {
      __stat.refused += 1;
      __stat.lastReason = st.reason;
      return { ok: false, reason: st.reason, error: st.error, books: [], bands: {}, total: 0 };
    }
    const now = roundNow();
    const bands = { fresh: 0, soft: 0, faded: 0, ghost: 0, unknown: 0 };
    let total = 0;
    const books = BOOKS.map(function (b) {
      const raw = st.s[b.key];
      const rows = Array.isArray(raw) ? raw : [];
      const shapeOk = Array.isArray(raw) || raw === undefined || raw === null;
      let oldest = null;
      const local = { fresh: 0, soft: 0, faded: 0, ghost: 0, unknown: 0 };
      rows.forEach(function (x) {
        total += 1;
        const a = ageOf(x, now);
        if (a === null) { local.unknown += 1; bands.unknown += 1; return; }
        const band = bandOf(a, b.half);
        local[band] += 1;
        bands[band] += 1;
        if (oldest === null || a > oldest) oldest = a;
      });
      return {
        key: b.key, label: b.label, half: b.half, count: rows.length, shapeOk: shapeOk,
        oldestAge: oldest, band: oldest === null ? 'unknown' : bandOf(oldest, b.half)
      };
    });
    __stat.reads += 1;
    return { ok: true, enabled: true, now: now, books: books, bands: bands, total: total };
  }

  /** 面板读数：四档计数 + 最旧的一笔。 */
  function view() {
    const cfg = settings();
    const s = snapshot();
    if (s.ok === false) {
      return { ok: false, reason: s.reason, enabled: cfg.enabled, total: 0, bands: {}, rows: [], text: '褪色读数读不出来（' + (s.reason || '?') + '）' };
    }
    let oldest = null;
    s.books.forEach(function (b) { if (b.oldestAge !== null && (oldest === null || b.oldestAge > oldest.age)) oldest = { age: b.oldestAge, label: b.label, band: b.band }; });
    const text = s.total === 0
      ? '还没有可褪色的东西：账户是空的'
      : ('还热 ' + s.bands.fresh + ' / 温 ' + s.bands.soft + ' / 淡 ' + s.bands.faded + ' / 影子 ' + s.bands.ghost
        + (oldest ? ('；最旧的一笔是「' + oldest.label + '」，已经 ' + oldest.age + ' 轮') : ''));
    const rows = s.books
      .filter(function (b) { return b.count > 0; })
      .sort(function (a, b) { return (b.oldestAge || 0) - (a.oldestAge || 0); })
      .slice(0, Math.max(1, Math.min(100, Number(cfg.maxRows) || 40)));
    return { ok: true, enabled: cfg.enabled, total: s.total, bands: s.bands, rows: rows, text: text };
  }

  WA.playerFade = {
    getSettings: settings, setSettings: saveSettings,
    snapshot: snapshot, view: view,
    stat: function () { return Object.assign({}, __stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/player-fade.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/player-fade 已加载（' + VERSION + '）');
})();
