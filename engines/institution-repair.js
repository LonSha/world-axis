/**
 * WorldAxis engines/institution-repair.js (v2.647.0) — EXV37-05 制度修复成本
 *
 * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
 *   `engines/institutional-schism.js`（v2.317.0）的整面导出只有一条
 *   `enactReform(...)` —— 它只会「把制度改坏」，**没有修复动作**。
 *   实测 `grep -n 'repair\|cost\|修复' engines/institutional-schism.js` 零命中：
 *   制度坏了就永远是坏的那个读数，既不随时间更坏，也不会因为花钱花人望而变好。
 *   后果三条：
 *     ① 坏掉是个**终态**：没有「先烂着，后来修好了」这回事；
 *     ② 修不修没有代价差：既然修不花钱，坏与好就没有取舍；
 *     ③ 时间不推它：一百回合不管它，读数与第一回合一样。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   每个制度记三件事：**坏到第几档（damage 0～5）**、**累计修了多少（paid）**、
 *   **多久没修（round）**。
 *   `cost({inst})` 算代价：`钱 = 品级×损坏×10`、`人望 = 损坏×2`、`天数 = 损坏×3`。
 *   `repair({inst, pay})`：代价不足 ⇒ 拒收 `cost-short`（**不许净增**——付一半不能好一半）；
 *   付得起 ⇒ 损坏降一档、计时器归零、留痕。
 *   `decayIfUnrepaired({rounds})`：每 4 回合没人修就坏一档（上限 5 档，到顶不再涨）。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   ① **不判「制度该不该坏」**：那是 `institutional-schism` 的活；本模块只接坏到第几档。
 *   ② **代价不够必拒收**，不出现「先修一半」：`pay` 三项任一不足即整笔拒收，不留半成品。
 *   ③ `damage` 有硬上下限（0 与 5）：到 0 拒收 `already-sound`，到 5 不再涨。
 *   ④ 不掷骰、不读正文：只看 `rounds` 与显式 `repair`。
 *   ⑤ 拒收码只用 disabled / missing-fields / bad-tier / bad-damage / bad-pay / bad-rounds /
 *      missing / already-enrolled / already-sound / cost-short / store-unavailable。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return null; } };
  const LS_KEY = 'worldaxis_institution_repair_settings_v1';
  const DEF = { enabled: true, maxRows: 120 };
  const __REG = { key: LS_KEY, def: DEF, module: 'institutionRepair', bounds: { maxRows: [8, 400] } };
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
  const CAP = 200;
  /** 三档代价系数：钱按品级加成（大衙门更贵）、人望与天数只看损坏程度。锁里逐字复算。 */
  const COST_MONEY = 10, COST_FAVOR = 2, COST_DAYS = 3;
  const MAX_DAMAGE = 5;      // 坏到第 5 档即到底：再坏也没有新读数
  const DECAY_EVERY = 4;     // 每 4 回合没人修 ⇒ 掉一档
  const stat = { repairs: 0, decays: 0, blocked: 0, lastReason: '', faults: {} };
  function noteFault(reason) { stat.faults[reason] = (stat.faults[reason] || 0) + 1; stat.blocked++; }
  function clean(v, max) { return (WA.inputGuard && WA.inputGuard.text) ? WA.inputGuard.text(v, max || 40) : String(v == null ? '' : v).slice(0, max || 40); }
  function intOf(v) { return (typeof v === 'number' && isFinite(v) && Math.floor(v) === v) ? v : null; }
  function state() { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }
  function items() {
    const m = state().institutionRepair;
    return (m && m.items && typeof m.items === 'object' && !Array.isArray(m.items)) ? m.items : {};
  }
  /** 代价：纯函数，不读库不写库。品级与损坏都必须是 1..5 / 0..5 的整数。 */
  function costOf(tier, damage) {
    return { money: tier * damage * COST_MONEY, favor: damage * COST_FAVOR, days: damage * COST_DAYS };
  }
  /** 算某制度的修复代价：登记过就按现场的品级与损坏算，没登记就按入参算（不造行）。 */
  function cost(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    if (!settings().enabled) return { ok: true, reason: 'disabled', cost: null };
    const inst = clean(s.inst, 40);
    const row = inst ? items()[inst] : null;
    const tier = row ? row.tier : intOf(s.tier);
    const damage = row ? row.damage : (s.damage == null ? null : intOf(s.damage));
    // 既没给 inst、也没给 tier+damage ⇒ 什么都算不出来（这是「没说清」，不是「代价为 0」）。
    //   反过来：只给 tier+damage 而库里没这条，**照算**（报价是纯函数，不要求先登记）。
    if (!inst && (s.tier == null || s.damage == null)) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    if (tier == null || tier < 1 || tier > 5) { noteFault('bad-tier'); return { ok: false, reason: 'bad-tier', got: s.tier }; }
    if (damage == null || damage < 0 || damage > MAX_DAMAGE) { noteFault('bad-damage'); return { ok: false, reason: 'bad-damage', got: s.damage }; }
    return { ok: true, inst: inst || null, tier: tier, damage: damage, cost: costOf(tier, damage) };
  }

  /** 登记一个制度（损坏从 0 起）。同一名字只准登记一次。 */
  function enroll(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const inst = clean(s.inst, 40);
      const tier = intOf(s.tier);
      if (!inst) { out = { ok: false, reason: 'missing-fields' }; noteFault('missing-fields'); return false; }
      if (tier == null || tier < 1 || tier > 5) { out = { ok: false, reason: 'bad-tier', got: s.tier }; noteFault('bad-tier'); return false; }
      const damage = (s.damage == null) ? 0 : intOf(s.damage);
      if (damage == null || damage < 0 || damage > MAX_DAMAGE) { out = { ok: false, reason: 'bad-damage' }; noteFault('bad-damage'); return false; }
      draft.institutionRepair = draft.institutionRepair && typeof draft.institutionRepair === 'object' && !Array.isArray(draft.institutionRepair) ? draft.institutionRepair : { items: {} };
      const box = draft.institutionRepair;
      box.items = (box.items && typeof box.items === 'object' && !Array.isArray(box.items)) ? box.items : {};
      if (Object.prototype.hasOwnProperty.call(box.items, inst)) { out = { ok: false, reason: 'already-enrolled' }; noteFault('already-enrolled'); return false; }
      box.items[inst] = { id: inst, inst: inst, tier: tier, damage: damage, round: 0,
        paid: { money: 0, favor: 0, days: 0 }, at: clockNow('institutionRepair'), history: [] };
      const keys = Object.keys(box.items);
      if (keys.length > CAP && WA.evict) WA.evict.object(box.items, 'institutionRepair.items', keys, CAP);
      out = { ok: true, inst: inst, tier: tier, damage: damage };
    }, 'institutionRepair:enroll');
    return out || { ok: false, reason: 'store-unavailable' };
  }

  /** 修一次：代价付够才降一档；付不够整笔拒收（不许净增）。 */
  function repair(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const inst = clean(s.inst, 40);
      if (!inst) { out = { ok: false, reason: 'missing-fields' }; noteFault('missing-fields'); return false; }
      const box = (draft.institutionRepair && draft.institutionRepair.items) || null;
      const row = box ? box[inst] : null;
      if (!row) { out = { ok: false, reason: 'missing', inst: inst }; noteFault('missing'); return false; }
      if (row.damage <= 0) { out = { ok: false, reason: 'already-sound', inst: inst }; noteFault('already-sound'); return false; }
      const pay = (s.pay && typeof s.pay === 'object') ? s.pay : {};
      const pm = intOf(pay.money), pf = intOf(pay.favor), pd = intOf(pay.days);
      if (pm == null || pf == null || pd == null || pm < 0 || pf < 0 || pd < 0) {
        out = { ok: false, reason: 'bad-pay' }; noteFault('bad-pay'); return false;
      }
      const need = costOf(row.tier, row.damage);
      const short = {};
      if (pm < need.money) short.money = need.money - pm;
      if (pf < need.favor) short.favor = need.favor - pf;
      if (pd < need.days) short.days = need.days - pd;
      if (Object.keys(short).length) { out = { ok: false, reason: 'cost-short', need: need, short: short }; noteFault('cost-short'); return false; }
      row.damage = row.damage - 1;
      row.round = 0;   // 修过 ⇒ 掉档计时器归零（下一个 4 回合重新起算）
      row.paid.money += need.money; row.paid.favor += need.favor; row.paid.days += need.days;
      row.history = Array.isArray(row.history) ? row.history : [];
      row.history.push({ kind: 'repair', at: clockNow('institutionRepair'), damageAfter: row.damage, cost: need });
      out = { ok: true, inst: inst, damage: row.damage, paid: Object.assign({}, row.paid), round: row.round };
    }, 'institutionRepair:repair');
    if (out && out.ok) { stat.repairs++; stat.lastReason = 'repair'; }
    return out || { ok: false, reason: 'store-unavailable' };
  }

  /** 时间推进：每 DECAY_EVERY 回合没人修就掉一档，到 5 档为止。 */
  function decayIfUnrepaired(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const rounds = s.rounds == null ? 1 : intOf(s.rounds);
      if (rounds == null || rounds < 0) { out = { ok: false, reason: 'bad-rounds', got: s.rounds }; noteFault('bad-rounds'); return false; }
      const only = clean(s.inst, 40);
      const box = (draft.institutionRepair && draft.institutionRepair.items) || {};
      const names = only ? (box[only] ? [only] : []) : Object.keys(box);
      if (only && !box[only]) { out = { ok: false, reason: 'missing', inst: only }; noteFault('missing'); return false; }
      const decayed = [];
      names.forEach(function (k) {
        const row = box[k];
        const before = row.damage;
        row.round = (row.round || 0) + rounds;
        while (row.round >= DECAY_EVERY && row.damage < MAX_DAMAGE) {
          row.damage += 1;
          row.round -= DECAY_EVERY;
        }
        if (row.damage >= MAX_DAMAGE) row.round = 0;   // 到顶不再积攒（免得修好后立刻二次掉）
        if (row.damage !== before) decayed.push({ inst: k, from: before, to: row.damage });
      });
      out = { ok: true, rounds: rounds, decayed: decayed, count: decayed.length };
    }, 'institutionRepair:decay');
    if (out && out.ok) { stat.decays += out.count; stat.lastReason = out.count ? 'decayed' : 'no-decay'; }
    return out || { ok: false, reason: 'store-unavailable' };
  }

  /** 读：给 inst 就一条，不给就全表。 */
  function read(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    if (!settings().enabled) return { ok: true, reason: 'disabled', rows: [] };
    const box = items();
    const inst = clean(s.inst, 40);
    if (inst) {
      const row = box[inst];
      if (!row) { noteFault('missing'); return { ok: false, reason: 'missing', inst: inst }; }
      return { ok: true, inst: inst, tier: row.tier, damage: row.damage, round: row.round,
        need: costOf(row.tier, row.damage), paid: Object.assign({}, row.paid),
        history: (row.history || []).slice(-5) };
    }
    const rows = Object.keys(box).map(function (k) {
      const r = box[k];
      return { inst: k, tier: r.tier, damage: r.damage, round: r.round, need: costOf(r.tier, r.damage), paid: Object.assign({}, r.paid) };
    });
    return { ok: true, count: rows.length, rows: rows,
      broken: rows.filter(function (r) { return r.damage > 0; }).length };
  }
  function statView() { return Object.assign({ rows: Object.keys(items()).length, cap: CAP,
    maxDamage: MAX_DAMAGE, decayEvery: DECAY_EVERY }, stat, { faults: Object.assign({}, stat.faults) }); }
  WA.institutionRepair = {
    COST_MONEY: COST_MONEY, COST_FAVOR: COST_FAVOR, COST_DAYS: COST_DAYS,
    MAX_DAMAGE: MAX_DAMAGE, DECAY_EVERY: DECAY_EVERY,
    enroll: enroll, cost: cost, repair: repair, decayIfUnrepaired: decayIfUnrepaired,
    read: read, stat: statView, setSettings: saveSettings, getSettings: settings
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/institution-repair.js', { kind: 'engine', ver: '2.647.0' });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/institution-repair 已加载（2.647.0）');
})();