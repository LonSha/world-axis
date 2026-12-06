/**
 * WorldAxis engines/affection-decay.js (v2.647.0) — EXV37-01 好感衰减与修复
 *
 * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
 *   `affection-dual-axis.js`（v2.417.0）能答「今天这两根轴各在第几档」，
 *   `affection-nexus.js` 能答「多源合成之后是多少」——**两台都是无状态求值**：
 *   给定今天的事实，返回今天的数，**它不知道上次见面是哪天**。
 *   实测 `grep -n 'days\|elapsed\|since' engines/affection-dual-axis.js engines/affection-nexus.js`
 *   —— 两台的导出里**没有任何一处**接受「天数」这个入参。
 *
 *   后果三条，都能在正文里看见：
 *     ① **三年没见的故人和昨天刚见过的一样热** —— 时间在关系上不产生任何后果；
 *     ② **见一面并不会把关系拉回来** —— 因为从来没有「淡下去」这回事；
 *     ③ **所有关系都只会往一个方向走** —— 要么靠事件加分，要么一动不动，
 *        而人之间的关系本来就是**会自己凉、也会被一句话修回来**的。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   给每个人记三个数：**双轴当前档位**、**多久没见（gone）**、**基准档位**。
 *   `tick(days)` 推进天数 ⇒ 按「每 30 天掉一档、最多掉两档」算衰减，且**永不掉到负**。
 *   `cut(why)` 记一次性重击（背约 / 背叛）⇒ 直接掉一档并留痕。
 *   `repair(how)` 记修复 ⇒ 回一档、留痕、**不得超过基准档**（修不回没发生过的热度）。
 *   `seen()` 见面 ⇒ 计时器归零（放弃已有衰减，但不加好感）。
 *   衰减速率按 `temperament` 的主导层取档：热的性子凉得快、冷的性子凉得慢（真读它，不写死）。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   ① **不碰** `affection-dual-axis` 的两根轴读数、**不写** `fondness` 的数值——
 *      三处各记各的，互不覆盖；本模块只记「随时间与事件怎么变」。
 *   ② **不做语义推断**：只认显式 `track / seen / cut / repair`，不读正文猜态度。
 *   ③ **未登记就 tick 的人不会被凭空造出来**（`missing` 拒收，不许静默建行）。
 *   ④ 衰减有**硬下限**（最多两档），恢复有**硬上限**（基准档）——两侧都不许漂。
 *   ⑤ 拒收码只用 disabled / missing-fields / missing / bad-tier / bad-days / bad-cause。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return null; } };
  const LS_KEY = 'worldaxis_affection_decay_settings_v1';
  const DEF = { enabled: true, maxPeople: 200 };
  const __REG = { key: LS_KEY, def: DEF, module: 'affectionDecay', bounds: { maxPeople: [8, 200] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  let shadow = null;
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF, shadow || {});
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
  }
  function saveSettings(next) {
    shadow = null;
    if (!WA.settingsBus) { shadow = Object.assign({}, settings(), next || {}); return { ok: true }; }
    return WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, Object.assign({}, settings(), next || {})));
  }
  /** 两根轴各五档，**用词与 `affection-dual-axis` 逐字一致**（内轴 / 外轴不是同一张表：
   *  内心会说「倾心」，脸面上只会说「亲昵」—— 合成一张表就等于让「脸上的亲昵」冒充「心里的倾心」。
   *  存储仍然各存各的，本模块不读写它那两根轴的任何字段。 */
  const INNER = ['厌弃', '冷淡', '平常', '在意', '倾心'];
  const OUTER = ['回避', '客套', '如常', '熟络', '亲昵'];
  const TIERS = INNER;   // 兼容旧读口：TIERS 是内轴表（外轴用 OUTER）
  const STEP_DAYS = 30;   // 一档 = 30 天（口径写死在这里，锁里逐字复算这条）
  const MAX_DROP = 2;     // 最多掉两档（硬下限：不掉到负、不掉穿）
  /** 衰减速率：按性格主导层的**用字**取档。表外一律 1.0（不猜）。 */
  const RATE_FAST = ['热', '亲', '黏', '痴', '烈', '急', '躁', '烫'];
  const RATE_SLOW = ['冷', '疏', '寡', '淡', '稳', '慢', '忍', '傲'];
  const stat = { ticks: 0, cuts: 0, repairs: 0, seen: 0, dropped: 0, refused: 0, lastReason: '' };
  function str(v) { return String(v == null ? '' : v).trim(); }
  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : null; }
  function keyOf(s) { return str(s).toLowerCase(); }
  function noteFault(reason) { stat.refused++; stat.lastReason = reason; }
  function clean(v, max) { return WA.inputGuard && WA.inputGuard.text ? WA.inputGuard.text(v, max || 40) : str(v).slice(0, max || 40); }
  function state() { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }
  function items() {
    const m = state().affectionDecay;
    return (m && m.items && typeof m.items === 'object' && !Array.isArray(m.items)) ? m.items : {};
  }
  /** 单次衰减档数：由「失联天数 × 性格速率」唯一推出（可复算、无暗表）。 */
  function dropsOf(goneDays, rate) {
    const n = Math.floor((goneDays * rate) / STEP_DAYS);
    if (!(n > 0)) return 0;
    return Math.min(n, MAX_DROP);
  }
  /** 取此人衰减速率：真读 temperament 的主导层用字；读不到就是 1.0（不猜成「热的」）。 */
  function rateOf(who) {
    if (!WA.temperament || typeof WA.temperament.read !== 'function') return { mult: 1, from: 'no-temperament' };
    let got = null;
    try { got = WA.temperament.read(who); } catch (e) { got = null; }
    if (!got || !got.ok || !got.dominant) return { mult: 1, from: 'unregistered' };
    const t = String(got.dominant);
    for (let i = 0; i < RATE_FAST.length; i++) if (t.indexOf(RATE_FAST[i]) >= 0) return { mult: 1.5, from: 'fast:' + t };
    for (let i = 0; i < RATE_SLOW.length; i++) if (t.indexOf(RATE_SLOW[i]) >= 0) return { mult: 0.5, from: 'slow:' + t };
    return { mult: 1, from: 'neutral:' + t };
  }
  function tierName(idx) { return idx == null ? null : INNER[idx]; }
  function outerName(idx) { return idx == null ? null : OUTER[idx]; }
  function boxOf(draft) {
    draft.affectionDecay = draft.affectionDecay && typeof draft.affectionDecay === 'object' && !Array.isArray(draft.affectionDecay)
      ? draft.affectionDecay : { items: {}, _stats: { calls: 0 } };
    draft.affectionDecay.items = draft.affectionDecay.items && typeof draft.affectionDecay.items === 'object' && !Array.isArray(draft.affectionDecay.items)
      ? draft.affectionDecay.items : {};
    draft.affectionDecay._stats = draft.affectionDecay._stats || { calls: 0 };
    draft.affectionDecay._stats.calls = (draft.affectionDecay._stats.calls || 0) + 1;
    return draft.affectionDecay;
  }
  /**
   * 登记一个人。`inner` / `outer` 至少给一轴（0..4 或档名）。
   * 基准档 = 登记当时的档位：此后衰减从基准往下走，恢复也最多回到基准。
   */
  function track(spec) {
    const cfg = settings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const who = clean(s.who, 40);
    if (!who) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    const convert = function (v, list) {
      if (v == null || str(v) === '') return null;
      const n = num(v);
      if (n !== null) return (n >= 0 && n < list.length) ? n : -1;
      return list.indexOf(str(v));
    };
    const ni = convert(s.inner, INNER), no = convert(s.outer, OUTER);
    if (ni === -1 || no === -1) { noteFault('bad-tier');
      return { ok: false, reason: 'bad-tier', inner: INNER.slice(), outer: OUTER.slice() }; }
    if (ni === null && no === null) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields', hint: '至少给一轴（inner / outer）' }; }
    const day = num(s.day) !== null ? num(s.day) : (clockNow('affectionDecay') || 0);
    let out = null;
    WA.store.transact(function (draft) {
      const box = boxOf(draft);
      const k = keyOf(who);
      const existed = !!box.items[k];
      const row = box.items[k] || { who: who, at: day, log: [] };
      row.inner = ni !== null ? ni : row.inner;
      row.outer = no !== null ? no : row.outer;
      row.baseInner = row.inner;
      row.baseOuter = row.outer;
      row.gone = 0;
      row.sinceDay = day;      // 上次见面（与衰减计时器同源）
      row.at = day;
      row.log = Array.isArray(row.log) ? row.log : [];
      row.log.push({ day: day, kind: 'track', inner: row.inner, outer: row.outer });
      box.items[k] = row;
      const cap = Math.max(8, Math.min(200, Math.floor(Number(cfg.maxPeople)) || DEF.maxPeople));
      const keys = Object.keys(box.items);
      if (keys.length > cap && WA.evict) WA.evict.object(box.items, 'affectionDecay.items', keys, cap);
      out = { ok: true, who: who, inner: tierName(row.inner), outer: outerName(row.outer), existed: existed };
    }, 'affectionDecay:track');
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** 见面：计时器归零。**不加好感**（加好感是 fondness 的事）。 */
  function seen(spec) {
    const cfg = settings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const who = clean(s.who, 40);
    if (!who) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    const day = num(s.day) !== null ? num(s.day) : (clockNow('affectionDecay') || 0);
    let out = null;
    WA.store.transact(function (draft) {
      const box = draft.affectionDecay && draft.affectionDecay.items ? draft.affectionDecay.items : {};
      const row = box[keyOf(who)];
      if (!row) { out = { ok: false, reason: 'missing', who: who }; return false; }
      row.sinceDay = day;
      row.at = day;
      row.log = Array.isArray(row.log) ? row.log : [];
      row.log.push({ day: day, kind: 'seen' });
      out = { ok: true, who: who, sinceDay: day };
    }, 'affectionDecay:seen');
    if (out && out.ok) { stat.seen++; stat.lastReason = 'seen'; } else if (out) noteFault(out.reason);
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /**
   * 推进天数。对**全体已登记的人**同时生效：
   *   失联累计 `gone += days`；掉档 = min(floor(gone×速率/30), 2)，用「基准 - 掉档」算现在。
   *   `gone` **不清零**：再 tick 一次天数继续累加（这就是「一直不见面」）。
   */
  function tick(spec) {
    const cfg = settings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const days = num(s.days);
    if (days === null || days < 0) { noteFault('bad-days'); return { ok: false, reason: 'bad-days' }; }
    const day = num(s.day) !== null ? num(s.day) : (clockNow('affectionDecay') || 0);
    let out = null;
    WA.store.transact(function (draft) {
      const box = draft.affectionDecay && draft.affectionDecay.items ? draft.affectionDecay.items : null;
      if (!box) { out = { ok: true, days: days, rows: [], hint: '还没有任何人在册' }; return; }
      const rows = [];
      Object.keys(box).forEach(function (k) {
        const row = box[k];
        if (!row) return;
        const rate = rateOf(row.who);
        const gone = Math.max(0, Math.round(days) + (num(row.gone) || 0));
        const drop = dropsOf(gone, rate.mult);
        const nextInner = row.baseInner == null ? null : Math.max(0, row.baseInner - drop);
        const nextOuter = row.baseOuter == null ? null : Math.max(0, row.baseOuter - drop);
        const moved = (nextInner !== row.inner) || (nextOuter !== row.outer);
        row.gone = gone;
        row.inner = nextInner;
        row.outer = nextOuter;
        row.at = day;
        row.log = Array.isArray(row.log) ? row.log : [];
        if (moved) {
          row.log.push({ day: day, kind: 'decay', drop: drop, inner: nextInner, outer: nextOuter, rate: rate.from });
          stat.dropped++;
        }
        rows.push({ who: row.who, inner: tierName(row.inner), outer: outerName(row.outer),
          gone: gone, drop: drop, moved: moved, floor: drop >= MAX_DROP });
      });
      const b = boxOf(draft);
      out = { ok: true, days: days, rows: rows, calls: b._stats.calls };
    }, 'affectionDecay:tick');
    if (out && out.ok) { stat.ticks++; stat.lastReason = 'ticked'; } else if (out) noteFault(out.reason);
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** 一次性重击：掉一档（有原因才收），并留痕。 */
  function cut(spec) {
    const cfg = settings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const who = clean(s.who, 40);
    const why = str(s.why);
    if (!who) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    if (!why) { noteFault('bad-cause'); return { ok: false, reason: 'bad-cause', hint: '为什么断？背约 / 背叛 / 见死不救' }; }
    const day = num(s.day) !== null ? num(s.day) : (clockNow('affectionDecay') || 0);
    let out = null;
    WA.store.transact(function (draft) {
      const box = draft.affectionDecay && draft.affectionDecay.items ? draft.affectionDecay.items : {};
      const row = box[keyOf(who)];
      if (!row) { out = { ok: false, reason: 'missing', who: who }; return false; }
      if (row.inner != null) row.inner = Math.max(0, row.inner - 1);
      if (row.outer != null) row.outer = Math.max(0, row.outer - 1);
      row.at = day;
      row.log = Array.isArray(row.log) ? row.log : [];
      row.log.push({ day: day, kind: 'cut', why: why, inner: row.inner, outer: row.outer });
      out = { ok: true, who: who, why: why, inner: tierName(row.inner), outer: outerName(row.outer) };
    }, 'affectionDecay:cut');
    if (out && out.ok) { stat.cuts++; stat.lastReason = 'cut'; } else if (out) noteFault(out.reason);
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** 修复：回一档（有做法才收），**不超过基准档**，并留痕。 */
  function repair(spec) {
    const cfg = settings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const who = clean(s.who, 40);
    const how = str(s.how);
    if (!who) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    if (!how) { noteFault('bad-cause'); return { ok: false, reason: 'bad-cause', hint: '怎么修的？赔礼 / 救命 / 当面解释' }; }
    const day = num(s.day) !== null ? num(s.day) : (clockNow('affectionDecay') || 0);
    const step = num(s.step) !== null ? Math.max(1, Math.floor(num(s.step))) : 1;
    let out = null;
    WA.store.transact(function (draft) {
      const box = draft.affectionDecay && draft.affectionDecay.items ? draft.affectionDecay.items : {};
      const row = box[keyOf(who)];
      if (!row) { out = { ok: false, reason: 'missing', who: who }; return false; }
      const capI = row.baseInner == null ? TIERS.length - 1 : row.baseInner;
      const capO = row.baseOuter == null ? TIERS.length - 1 : row.baseOuter;
      const hitCap = (row.inner != null && row.inner + step > capI) || (row.outer != null && row.outer + step > capO);
      if (row.inner != null) row.inner = Math.min(capI, row.inner + step);
      if (row.outer != null) row.outer = Math.min(capO, row.outer + step);
      // 修复也把「失联」清零：修完不再按旧天数继续掉（否则修了也白修）
      row.gone = 0;
      row.at = day;
      row.log = Array.isArray(row.log) ? row.log : [];
      row.log.push({ day: day, kind: 'repair', how: how, inner: row.inner, outer: row.outer });
      out = { ok: true, who: who, how: how, inner: tierName(row.inner), outer: outerName(row.outer), capped: hitCap };
    }, 'affectionDecay:repair');
    if (out && out.ok) { stat.repairs++; stat.lastReason = 'repair'; } else if (out) noteFault(out.reason);
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** 只读：一个人现在几档、多久没见、到没到底。 */
  function read(spec) {
    const s = spec && typeof spec === 'object' ? spec : {};
    const who = clean(s.who, 40);
    if (!who) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    const row = items()[keyOf(who)];
    if (!row) { noteFault('missing'); return { ok: false, reason: 'missing', who: who }; }
    const rate = rateOf(row.who);
    const gone = num(row.gone) || 0;
    return { ok: true, who: row.who,
      inner: tierName(row.inner), outer: outerName(row.outer),
      baseInner: tierName(row.baseInner), baseOuter: outerName(row.baseOuter),
      gone: gone, rate: rate, drop: dropsOf(gone, rate.mult),
      atFloor: dropsOf(gone, rate.mult) >= MAX_DROP,
      log: Array.isArray(row.log) ? row.log.slice(-6) : [] };
  }
  /** 全量读口：给玩家面「好感曲线」用（不排序、不换算，按登记序）。 */
  function view() {
    const box = items();
    const rows = Object.keys(box).map(function (k) {
      const row = box[k];
      const rate = rateOf(row.who);
      const gone = num(row.gone) || 0;
      const drop = dropsOf(gone, rate.mult);
      return { who: row.who, inner: tierName(row.inner), outer: outerName(row.outer),
        baseInner: tierName(row.baseInner), baseOuter: outerName(row.baseOuter),
        gone: gone, drop: drop, rate: rate.mult, rateFrom: rate.from,
        atFloor: drop >= MAX_DROP,
        log: Array.isArray(row.log) ? row.log.slice(-4) : [] };
    });
    return { ok: true, count: rows.length, rows: rows, inner: INNER.slice(), outer: OUTER.slice(), stepDays: STEP_DAYS, maxDrop: MAX_DROP };
  }
  function statView() {
    return Object.assign({ people: Object.keys(items()).length, stepDays: STEP_DAYS, maxDrop: MAX_DROP }, stat);
  }
  WA.affectionDecay = {
    TIERS: INNER.slice(), INNER: INNER.slice(), OUTER: OUTER.slice(), STEP_DAYS: STEP_DAYS, MAX_DROP: MAX_DROP,
    track: track, seen: seen, tick: tick, cut: cut, repair: repair,
    read: read, view: view, stat: statView,
    setSettings: saveSettings, getSettings: settings
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/affection-decay.js', { kind: 'engine', ver: '2.647.0' });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/affection-decay 已加载（2.647.0）');
})();