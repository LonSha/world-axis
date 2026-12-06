/**
 * WorldAxis engines/injury-state.js (v2.647.0) — EXV37-10 伤病状态机
 *
 * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
 *   仓里有三张**互不相通**的表：
 *     · `engines/body-anatomy.js` —— 部位/体态（能举几件、够不够得着）；
 *     · `engines/vitals.js`       —— 数值（孕产、知晓、命数）；
 *     · `engines/somatic-trauma.js` —— 创伤事件（一次施加的伤口，带严重度）。
 *   三张表之间**没有任何状态迁移**：实测 `grep -n 'infected\|cripple\|scar' engines/somatic-trauma.js`
 *   零命中 —— 受伤之后不会变病、不会致残，也不会因为治了而变好。后果三条：
 *     ① 重伤与擦伤一个样：只要有人包扎就都回到原样，**时间在这里不推任何东西**；
 *     ② 「残」不存在：断过的手和完好的手在后续读数里没有区别；
 *     ③ 感染不是过程而是词：没有「不管它就烂下去」这回事。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   每处伤记四件事：**部位 / 严重度 / 状态 / 在这个状态里待了几回合**。
 *   状态机（**不可跳级**，只许沿一条路往前走）：
 *
 *      受伤 hurt ──(cap 回合不管)──▶ 感染 infected ──(cap 回合不管)──▶ 残 crippled
 *         │                              │                               │
 *         └────────treat()───────────────┴───────────treat()────────────┘
 *                                          ▼
 *                                       愈 healed（残标记 scar 常驻）
 *
 *   `hurt({who, part, sev})` 开一条伤：新伤进 hurt；同名部位已在 hurt ⇒ 只许**加重**
 *     （更高严重度），不许用同一档再来一次（`already-hurt`）；已在 infected/crippled ⇒ 拒收
 *     `no-skip`（**不许从感染直接重新受伤**——那是跳级）。
 *   `tick({rounds})` 推进回合：hurt 待满 cap ⇒ infected；infected 待满 cap ⇒ crippled（scar=true）。
 *     重症的 cap 更短（`capOf(sev)`：arterialBleed / severed 只给 1 回合）。
 *   `treat({who, part, by})` 治疗：任何非「愈」态都能治到 healed；**scar 留着**
 *     （「治好了，但那只手废过」这件事不许被治好这件事抹掉）。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   ① **不判「该不该受伤」**：那是 somatic-trauma / 战斗裁决的活；本模块只接「已伤了，
 *      接下来会怎样」。壳里没有掷骰、没有概率。
 *   ② **不可跳级**：状态只能沿 hurt → infected → crippled 前进，`hurt` 不许从 infected
 *      直接重置回 hurt，`treat` 也不许把 crippled 变成「干净的好」。
 *   ③ **部位与严重度只认两张既有表的词表**：PARTS 与 somatic-trauma 的 ZONES 同集、
 *      SEVERITIES 与它的 SEVERITIES 同集 —— 本模块**不另造一套部位名**
 *      （造了就会出现「脑袋」与「head」两套账）。
 *   ④ `scar` 是**单向标记**：置上就再也不会被 `treat` 抹掉（本模块没有清 scar 的口子）。
 *   ⑤ 拒收码只用 disabled / missing-fields / bad-part / bad-sev / bad-rounds /
 *      already-hurt / no-skip / missing / already-healed / store-unavailable。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return null; } };
  const LS_KEY = 'worldaxis_injury_state_settings_v1';
  const DEF = { enabled: true, maxRows: 120 };
  const __REG = { key: LS_KEY, def: DEF, module: 'injuryState', bounds: { maxRows: [8, 400] } };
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

  const CAP_ROWS = 200;
  /** 与 `engines/somatic-trauma.js` 的 ZONES 同集（不另造一套部位名）。 */
  const PARTS = ['head', 'torso', 'mainHand', 'offHand', 'legs'];
  /** 与 `engines/somatic-trauma.js` 的 SEVERITIES 同集，**顺序即轻重**（下标越大越重）。 */
  const SEVERITIES = ['minor', 'laceration', 'fracture', 'arterialBleed', 'severed'];
  const STATES = ['hurt', 'infected', 'crippled', 'healed'];
  const STATE_LABEL = { hurt: '伤', infected: '感染', crippled: '残', healed: '愈' };
  /** 部位中文名 —— **归引擎所有**：v2.648.0（OPV37-05）起人物页的「身体」块直接念它，
   *  页面不再自备一张部位词表（两张表就是两套账，早晚会分叉）。 */
  const PART_LABEL = { head: '头', torso: '躯干', mainHand: '主手', offHand: '副手', legs: '腿' };
  /** 诊金表 —— **归引擎所有**：v2.648.0（OPV37-08）起「求医」动作按这张表开价。
   *   为什么归这里：它用的是**同一张严重度词表**（SEVERITIES）；放页面或经济引擎里，
   *   就得再抄一份词表 —— 两套词表就是两套账，迟早分叉。
   *   表外档次 ⇒ `feeOf` 返回 null（调用方须显式给价，不猜）。 */
  const FEE_BY_SEV = { minor: 5, laceration: 12, fracture: 25, arterialBleed: 40, severed: 80 };
  function feeOf(sev) {
    const k = clean(sev, 20);
    const v = FEE_BY_SEV[k];
    return (typeof v === 'number') ? v : null;
  }
  const HURT_CAP = 3;        // 轻伤：不管它，3 回合转感染
  const HEAVY_CAP = 1;       // 重伤（arterialBleed / severed）：1 回合就转感染
  const INFECTED_CAP = 2;    // 感染：不管它，2 回合留残
  const HEAVY_AT = 3;        // SEVERITIES 下标 ≥ 3 算重伤

  const stat = { wounds: 0, escalations: 0, infections: 0, scars: 0, treated: 0, blocked: 0, lastReason: '', faults: {} };
  function noteFault(reason) { stat.faults[reason] = (stat.faults[reason] || 0) + 1; stat.blocked++; }
  function clean(v, max) { return (WA.inputGuard && WA.inputGuard.text) ? WA.inputGuard.text(v, max || 40) : String(v == null ? '' : v).slice(0, max || 40); }
  function intOf(v) { return (typeof v === 'number' && isFinite(v) && Math.floor(v) === v) ? v : null; }
  function state() { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }
  function items() {
    const m = state().injuryState;
    return (m && m.items && typeof m.items === 'object' && !Array.isArray(m.items)) ? m.items : {};
  }
  function keyOf(who, part) { return clean(who, 40) + '·' + clean(part, 20); }
  /** 这一档伤能留几回合不管（先把「重伤必转」写成可复算的两个数）。 */
  function capOf(sev) {
    const i = SEVERITIES.indexOf(sev);
    return i >= HEAVY_AT ? HEAVY_CAP : HURT_CAP;
  }

  /** 开一条伤 / 加重一条已有的伤。 */
  function hurt(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const who = clean(s.who, 40), part = clean(s.part, 20), sev = clean(s.sev, 20);
      if (!who || !part || !sev) { out = { ok: false, reason: 'missing-fields' }; noteFault('missing-fields'); return false; }
      if (PARTS.indexOf(part) < 0) { out = { ok: false, reason: 'bad-part', got: s.part, allowed: PARTS.slice() }; noteFault('bad-part'); return false; }
      if (SEVERITIES.indexOf(sev) < 0) { out = { ok: false, reason: 'bad-sev', got: s.sev, allowed: SEVERITIES.slice() }; noteFault('bad-sev'); return false; }
      draft.injuryState = draft.injuryState && typeof draft.injuryState === 'object' && !Array.isArray(draft.injuryState) ? draft.injuryState : { items: {} };
      const box = draft.injuryState;
      box.items = (box.items && typeof box.items === 'object' && !Array.isArray(box.items)) ? box.items : {};
      const k = keyOf(who, part);
      const prev = box.items[k];
      const at = clockNow('injuryState');
      if (prev && (prev.state === 'infected' || prev.state === 'crippled')) {
        // 既定事实：感染/残不许被「又伤了一次」直接盖回去 —— 那是跳级。
        out = { ok: false, reason: 'no-skip', who: who, part: part, state: prev.state };
        noteFault('no-skip');
        return false;
      }
      if (prev && prev.state === 'hurt') {
        const oldI = SEVERITIES.indexOf(prev.sev), newI = SEVERITIES.indexOf(sev);
        if (newI <= oldI) {
          out = { ok: false, reason: 'already-hurt', who: who, part: part, sev: prev.sev };
          noteFault('already-hurt');
          return false;
        }
        prev.sev = sev;
        prev.rounds = 0;       // 加重即重新计回合（伤更重，计时不该沿用轻伤的）
        prev.at = at;
        (prev.history = Array.isArray(prev.history) ? prev.history : []).push({ kind: 'escalate', at: at, sev: sev });
        out = { ok: true, who: who, part: part, sev: sev, state: 'hurt', cap: capOf(sev), escalated: true };
        return true;
      }
      // 没有行，或上一轮已经「愈」：开一条新伤（scar 不清，见边界 ④）。
      const row = prev || { who: who, part: part, scar: false, history: [] };
      row.sev = sev;
      row.state = 'hurt';
      row.rounds = 0;
      row.at = at;
      row.scar = !!row.scar;
      row.history = Array.isArray(row.history) ? row.history : [];
      row.history.push({ kind: 'hurt', at: at, sev: sev });
      box.items[k] = row;
      const keys = Object.keys(box.items);
      if (keys.length > CAP_ROWS && WA.evict) WA.evict.object(box.items, 'injuryState.items', keys, CAP_ROWS);
      out = { ok: true, who: who, part: part, sev: sev, state: 'hurt', cap: capOf(sev), escalated: false };
      return true;
    }, 'injuryState:hurt');
    if (!out || !out.ok) return out || { ok: false, reason: 'store-unavailable' };
    if (out.escalated) { stat.escalations++; stat.lastReason = 'escalate'; }
    else { stat.wounds++; stat.lastReason = 'hurt'; }
    return out;
  }

  /** 推进回合：到 cap 就往前走一格（**一格**，不许一格跳两态）。 */
  function tick(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    if (!settings().enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const rounds = (s.rounds == null) ? 1 : intOf(s.rounds);
    if (rounds == null || rounds < 0) { noteFault('bad-rounds'); return { ok: false, reason: 'bad-rounds', got: s.rounds }; }
    const advanced = [];
    WA.store.transact(function (draft) {
      const box = (draft.injuryState && draft.injuryState.items) || null;
      if (!box) return true;
      const at = clockNow('injuryState');
      Object.keys(box).forEach(function (k) {
        const row = box[k];
        if (!row || row.state === 'crippled' || row.state === 'healed') return;
        row.rounds = (typeof row.rounds === 'number' ? row.rounds : 0) + rounds;
        // 一个 tick 每个部位最多走一格：先判 hurt→infected，再判 infected→crippled。
        if (row.state === 'hurt' && row.rounds >= capOf(row.sev)) {
          row.state = 'infected';
          row.rounds = 0;
          row.at = at;
          row.history.push({ kind: 'infect', at: at, sev: row.sev });
          advanced.push({ who: row.who, part: row.part, from: 'hurt', to: 'infected' });
          return;
        }
        if (row.state === 'infected' && row.rounds >= INFECTED_CAP) {
          row.state = 'crippled';
          row.rounds = 0;
          row.scar = true;                 // 残标记一旦置上就不会被抹掉（边界 ④）
          row.at = at;
          row.history.push({ kind: 'cripple', at: at });
          advanced.push({ who: row.who, part: row.part, from: 'infected', to: 'crippled' });
        }
      });
      return true;
    }, 'injuryState:tick');
    advanced.forEach(function (x) { if (x.to === 'infected') stat.infections++; else stat.scars++; });
    stat.lastReason = advanced.length ? 'advanced' : 'idle';
    return { ok: true, rounds: rounds, advanced: advanced, count: advanced.length };
  }

  /** 治疗：任何非「愈」态都能治到愈；scar 保留（治好 ≠ 没废过）。 */
  function treat(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const who = clean(s.who, 40), part = clean(s.part, 20), by = clean(s.by, 40);
      if (!who || !part) { out = { ok: false, reason: 'missing-fields' }; noteFault('missing-fields'); return false; }
      const box = (draft.injuryState && draft.injuryState.items) || null;
      const row = box ? box[keyOf(who, part)] : null;
      if (!row) { out = { ok: false, reason: 'missing', who: who, part: part }; noteFault('missing'); return false; }
      if (row.state === 'healed') { out = { ok: false, reason: 'already-healed', who: who, part: part }; noteFault('already-healed'); return false; }
      const from = row.state;
      row.state = 'healed';
      row.rounds = 0;
      row.at = clockNow('injuryState');
      row.history.push({ kind: 'treat', at: row.at, from: from, by: by || null });
      // scar **不动**：这里刻意不写 `row.scar = false` —— 治好这件事不该抹掉「废过」。
      out = { ok: true, who: who, part: part, from: from, state: 'healed', scar: !!row.scar, by: by || null };
      return true;
    }, 'injuryState:treat');
    if (!out || !out.ok) return out || { ok: false, reason: 'store-unavailable' };
    stat.treated++; stat.lastReason = 'treat';
    return out;
  }

  /** 读：给 who 就那个人的伤，不给就全表（一个读口只有一个形状）。 */
  function read(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    if (!settings().enabled) return { ok: true, reason: 'disabled', rows: [] };
    const box = items();
    const who = clean(s.who, 40);
    const rows = Object.keys(box).map(function (k) {
      const r = box[k];
      const cap = r.state === 'hurt' ? capOf(r.sev) : (r.state === 'infected' ? INFECTED_CAP : 0);
      return { key: k, who: r.who, part: r.part, partLabel: PART_LABEL[r.part] || r.part, sev: r.sev, state: r.state,
        stateLabel: STATE_LABEL[r.state] || r.state, rounds: r.rounds || 0,
        cap: cap, left: cap ? Math.max(0, cap - (r.rounds || 0)) : null, scar: !!r.scar };
    }).filter(function (r) { return !who || r.who === who; });
    const count = { hurt: 0, infected: 0, crippled: 0, healed: 0 };
    rows.forEach(function (r) { if (count[r.state] != null) count[r.state] += 1; });
    return { ok: true, who: who || null, count: rows.length, rows: rows,
      states: count, scarred: rows.filter(function (r) { return r.scar; }).length };
  }

  function statView() {
    return Object.assign({ rows: Object.keys(items()).length, cap: CAP_ROWS,
      hurtCap: HURT_CAP, heavyCap: HEAVY_CAP, infectedCap: INFECTED_CAP, heavyAt: HEAVY_AT }, stat,
      { faults: Object.assign({}, stat.faults) });
  }

  WA.injuryState = {
    PARTS: PARTS.slice(), SEVERITIES: SEVERITIES.slice(), STATES: STATES.slice(),
    STATE_LABEL: Object.assign({}, STATE_LABEL), PART_LABEL: Object.assign({}, PART_LABEL),
    HURT_CAP: HURT_CAP, HEAVY_CAP: HEAVY_CAP, INFECTED_CAP: INFECTED_CAP, HEAVY_AT: HEAVY_AT, CAP: CAP_ROWS,
    FEE_BY_SEV: Object.assign({}, FEE_BY_SEV),
    hurt: hurt, tick: tick, treat: treat, read: read, capOf: capOf, feeOf: feeOf,
    stat: statView, setSettings: saveSettings, getSettings: settings
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/injury-state.js', { kind: 'engine', ver: '2.647.0' });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/injury-state 已加载（2.647.0）');
})();