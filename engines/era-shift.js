/**
 * WorldAxis engines/era-shift.js (v2.648.0) — EXV37-13 纪元切换后果
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   `era-cycle` 只判「该换阶段了」（长草→预热→爆发→结算），`epochal-transition`
 *   只判「危机熵够不够跃迁」—— **两者都不判切换那一夜世界怎么变**。
 *   于是纪元换了而物价、称谓、技术、禁忌全不变：乱世照样是太平年景的价，
 *   换了朝代照样叫「先生」，禁了的东西照做，新忌没人知道。
 *
 * ── 本模块只做一件事：把一次切换摊成四栏（价 / 称 / 技 / 忌）────────
 *   每栏都必须给出**前后对照**，且每一栏的「前」和「后」都来自可复算的真源：
 *     · 价 —— 基数读 `economy.economySpec()`（题材声明的价目表），
 *              后价 = 前价 × 纪元系数；**方向**由系数决定（乱世涨、复兴落）。
 *     · 称 —— 世界当下的称谓（上一轮切换写下的）→ 新纪元的称谓。
 *     · 技 —— 可造配方清单（`economy.recipeKeys()` 真源）逐条前后布尔：
 *              这一纪元禁掉的族，切换后 `after:false`。不另立一份配方表。
 *     · 忌 —— 新纪元要加的那条禁忌，**真的**写进 `etiquette.register()`
 *              （写到哪个场合、后果几档，全在 etiquette 的有限词表里）。
 *              写不进去就如实 `landed.ok === false` 报理由，绝不假称「已经立了」。
 *
 * ── 缝合边界（否定式，每条都有判据咬）─────────────────────────────
 *   ① 总开关默认开启。关闭时 `shift()` 返 `disabled`，四栏一个也不产出。
 *   ② 纪元只在有限词表里（`EPOCHS`）；表外整次拒收 `bad-epoch`（带 allowed）。
 *   ③ 同一纪元重复切换拒收 `same-epoch` —— 重复切换会在时间轴上刷出一条假标记。
 *   ④ 价栏**永远**给出指数前后（指数是价目表的乘数，不需要商品存在）；
 *      商品逐条前后则在「本世界声明过价目表」时才有，没有就明写一句 note。
 *   ⑤ 技栏的「前」取**当前世界的**禁用表、不是猜的默认值；清单空就明写 note。
 *   ⑥ 忌栏落点只有 `etiquette`（场合 × 动作 × 后果都有有限词表）；缺席或抛错
 *      都不许把 `landed` 写成成功。
 *   ⑦ 有界：切换日志最多 `maxShifts` 条（超了按最旧挤出），当前态只留一份。
 */

(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const LS_KEY = 'worldaxis_era_shift_settings_v1';
  const DEF = { enabled: true, maxShifts: 12 };
  const __REG = { key: LS_KEY, def: DEF, module: 'eraShift', bounds: { maxShifts: [2, 40] } };
  let shadow = null;
  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF, shadow || {});
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
  }
  function saveSettings(next) {
    shadow = Object.assign({}, settings(), next || {});
    if (!WA.settingsBus) return shadow;
    return WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, shadow));
  }
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const stat = { shifts: 0, blocked: 0, lastReason: '', faults: {} };
  function noteFault(reason) { stat.faults[reason] = (stat.faults[reason] || 0) + 1; stat.blocked++; }

  /**
   * 纪元词表 —— **归本模块所有**，且刻意与 `epochal-transition` 的四个跃迁名同集
   *   （同集不另造：那边判「跃不跃迁」，这边判「跃迁之后世界怎么变」，两个面同一套名字）。
   *   四列的数据也都在这里：价格系数、称谓、禁用配方族、新忌（场合/动作/后果）。
   */
  const EPOCHS = {
    anarchy_fracture: { label: '群雄割据', priceX: 2.2, honorific: '头领',
      techBan: ['铁器'], taboo: { scope: '军中', act: '私藏兵器', severity: 'break', why: '谁手里有家伙，谁就能立规矩' } },
    dark_plague_age: { label: '黑死枯萎纪', priceX: 2.8, honorific: '先生',
      techBan: [], taboo: { scope: '乡野', act: '掩埋死者', severity: 'changed', why: '尸气会招病，埋与烧都有定规' } },
    warlord_collapse: { label: '王朝瓦解', priceX: 1.8, honorific: '大人',
      techBan: ['铁器'], taboo: { scope: '庙堂', act: '议政', severity: 'break', why: '旧朝的法统没了，开口议政就是站队' } },
    renaissance_reconstruction: { label: '浴火重建', priceX: 0.7, honorific: '工匠',
      techBan: [], taboo: { scope: '江湖', act: '抢徒弟', severity: 'cool', why: '百业要人，抢人就是断人家的根' } }
  };
  function round2(v) { return Math.round(Number(v) * 100) / 100; }
  function round3(v) { return Math.round(Number(v) * 1000) / 1000; }
  function clean(v, max) {
    if (WA.inputGuard && typeof WA.inputGuard.text === 'function') return WA.inputGuard.text(v, max || 60);
    return String(v == null ? '' : v).slice(0, max || 60);
  }
  function state() { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }
  function box() {
    const m = state().eraShift;
    if (!m || typeof m !== 'object' || Array.isArray(m)) return { current: null, shifts: [] };
    return { current: (m.current && typeof m.current === 'object') ? m.current : null,
      shifts: Array.isArray(m.shifts) ? m.shifts : [] };
  }
  function current() { return box().current; }

  /** 价栏：指数永远给前后；商品逐条只在声明过价目表时给。 */
  function priceColumn(cur, key, fromX, toX) {
    const ratio = round3(toX / fromX);
    const items = [];
    let note = '';
    try {
      const spec = (WA.economy && typeof WA.economy.economySpec === 'function') ? WA.economy.economySpec() : null;
      const goods = (spec && spec.ok === true && spec.goods) ? spec.goods : null;
      if (goods) {
        Object.keys(goods).forEach(function (g) {
          const base = Number(goods[g]);
          if (!isFinite(base) || base <= 0) return;
          items.push({ resource: g, before: round2(base), after: round2(base * ratio) });
        });
      } else {
        note = '本世界没声明价目表（economy.economySpec 读不到 goods）—— 这一栏只有指数，指数是价目表的乘数，不是编出来的价';
      }
    } catch (e) { note = '价目真源读不出来（economy.economySpec 抛错）—— 不编商品价'; }
    return { index: { before: round2(fromX), after: round2(toX), ratio: ratio }, items: items, note: note };
  }

  /** 称栏：前后称谓都有值 —— 前值取上一轮切换写下的，没写过就如实写「未定」。 */
  function titleColumn(cur, honorific) {
    const before = (cur && cur.honorific) ? String(cur.honorific) : '（未定）';
    return { before: before, after: String(honorific || ''), note: '' };
  }

  /** 技栏：配方清单逐条前后布尔（真源 economy.recipeKeys）。 */
  function techColumn(cur, key) {
    const nowBan = (cur && Array.isArray(cur.techBan)) ? cur.techBan.slice() : [];
    const nextBan = EPOCHS[key].techBan.slice();
    let keys = [];
    try {
      keys = (WA.economy && typeof WA.economy.recipeKeys === 'function') ? WA.economy.recipeKeys() : [];
    } catch (e) { keys = []; }
    keys = (Array.isArray(keys) ? keys : []).map(function (n) { return String(n); });
    const rows = keys.map(function (n) {
      return { name: n, before: nowBan.indexOf(n) < 0, after: nextBan.indexOf(n) < 0 };
    });
    return {
      rows: rows,
      before: rows.filter(function (r) { return r.before; }).map(function (r) { return r.name; }),
      after: rows.filter(function (r) { return r.after; }).map(function (r) { return r.name; }),
      note: rows.length ? '' : '本世界没登记配方（economy.recipeKeys 为空）—— 这一栏没有可禁可留的技'
    };
  }

  /** 忌栏：真的写进 etiquette；写不进去如实报。 */
  function tabooColumn(cur, key) {
    const t = EPOCHS[key].taboo;
    let landed = { ok: false, reason: 'no-taboo' };
    if (t) {
      if (!WA.etiquette || typeof WA.etiquette.register !== 'function') {
        landed = { ok: false, reason: 'etiquette-absent' };
      } else {
        try {
          const r = WA.etiquette.register({ scope: t.scope, act: t.act, severity: t.severity, why: t.why });
          landed = (r && r.ok === true) ? { ok: true, created: !!r.created, scope: r.scope, act: r.act, severity: r.severity }
            : { ok: false, reason: String((r && r.reason) || 'register-refused') };
        } catch (e) { landed = { ok: false, reason: 'etiquette-threw' }; }
      }
    }
    return { before: (cur && cur.tabooAct) ? String(cur.tabooAct) : '',
      after: t ? t.act : '', scope: t ? t.scope : '', severity: t ? t.severity : '', landed: landed };
  }

  /**
   * 切换纪元。四栏一次性产出，并把「当前态」与「日志」落盘（时间轴页要按日志画标记）。
   * @returns {{ok:boolean, reason?:string, to?:string, label?:string, at?:number, columns?:object}}
   */
  function shift(to) {
    const key = clean(to, 32);
    if (!settings().enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    if (!EPOCHS[key]) { noteFault('bad-epoch'); return { ok: false, reason: 'bad-epoch', got: to, allowed: Object.keys(EPOCHS) }; }
    const cur = current();
    if (cur && cur.epoch === key) { noteFault('same-epoch'); return { ok: false, reason: 'same-epoch', epoch: key }; }
    const fromX = (cur && typeof cur.priceX === 'number' && cur.priceX > 0) ? cur.priceX : 1;
    const toX = EPOCHS[key].priceX;
    const columns = {
      price: priceColumn(cur, key, fromX, toX),
      title: titleColumn(cur, EPOCHS[key].honorific),
      tech: techColumn(cur, key),
      taboo: tabooColumn(cur, key)
    };
    const at = clockNow('eraShift');
    const row = { epoch: key, label: EPOCHS[key].label, priceX: toX, honorific: EPOCHS[key].honorific,
      techBan: EPOCHS[key].techBan.slice(), tabooAct: EPOCHS[key].taboo ? EPOCHS[key].taboo.act : '', at: at };
    const from = cur && cur.epoch ? String(cur.epoch) : '';
    const log = { from: from, to: key, toLabel: EPOCHS[key].label, at: at,
      priceIndex: columns.price.index, titleAfter: row.honorific, tabooAfter: row.tabooAct };
    const cap = Math.max(2, Math.floor(Number(settings().maxShifts) || DEF.maxShifts));
    let out = null;
    if (!WA.store || typeof WA.store.transact !== 'function') return { ok: false, reason: 'store-unavailable' };
    WA.store.transact(function (draft) {
      draft.eraShift = (draft.eraShift && typeof draft.eraShift === 'object' && !Array.isArray(draft.eraShift))
        ? draft.eraShift : { current: null, shifts: [] };
      draft.eraShift.current = row;
      draft.eraShift.shifts = Array.isArray(draft.eraShift.shifts) ? draft.eraShift.shifts : [];
      draft.eraShift.shifts.push(log);
      while (draft.eraShift.shifts.length > cap) draft.eraShift.shifts.shift();
      out = { ok: true };
    }, 'eraShift:shift');
    if (!out || out.ok !== true) { noteFault('store-unavailable'); return { ok: false, reason: 'store-unavailable' }; }
    stat.shifts++; stat.lastReason = 'shift';
    return { ok: true, to: key, label: row.label, at: at, from: from, columns: columns };
  }

  /** 只读：当前态 + 切换日志（时间轴页与回放页的唯一读口）。 */
  function read() {
    const b = box();
    return { ok: true, current: b.current, count: b.shifts.length,
      shifts: b.shifts.map(function (s) { return Object.assign({}, s); }),
      labels: (function () {
        const m = {};
        Object.keys(EPOCHS).forEach(function (k) { m[k] = EPOCHS[k].label; });
        return m;
      }()) };
  }
  function statView() {
    return Object.assign({}, stat, { faults: Object.assign({}, stat.faults),
      epochKeys: Object.keys(EPOCHS).slice() });
  }

  WA.eraShift = {
    EPOCHS: (function () {
      const m = {};
      Object.keys(EPOCHS).forEach(function (k) {
        m[k] = { label: EPOCHS[k].label, priceX: EPOCHS[k].priceX, honorific: EPOCHS[k].honorific,
          techBan: EPOCHS[k].techBan.slice() };
      });
      return m;
    })(),
    epochKeys: function () { return Object.keys(EPOCHS); },
    shift: shift, read: read,
    getSettings: settings, setSettings: function (patch) { return saveSettings(patch); },
    stat: statView
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/era-shift.js', { kind: 'engine', ver: '2.648.0' });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/era-shift 已加载（2.648.0）');
})();