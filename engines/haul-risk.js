/**
 * WorldAxis engines/haul-risk.js (v2.647.0) — EXV37-09 运输风险与损耗
 *
 * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
 *   `engines/supply-choke.js` 只算「供应被掐」，`engines/contraband.js` 只管
 *   「卖违禁品」，`engines/economy.js` 的 `ship()` 只管「船到了没有」——
 *   **货在路上会怎样，没有一台算**：翻车、查扣、受潮，一律没有。
 *   实测 `grep -rn '损耗\|loss\|spoil' engines/supply-choke.js engines/economy.js` 零命中。
 *   后果三条：
 *     ① 走山路和走官道一样稳（地形不进入任何计算）；
 *     ② 被人盯上（`pursuit-chain`）不影响运货 —— 暗面与物流两条线互不相干；
 *     ③ 查扣要么只扣货、要么只罚钱，没有「两样同时变」的那种疼。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `plan({route, terrain, qty, risk})`：期望损耗 = `qty × 费率`，费率 = 地形基率 + 来路风险；
 *   费率 > 0 ⇒ **至少损耗 1 件**（不许「高风险但算出来是 0」）；费率 = 0 ⇒ **恰好 0 件**（双侧）。
 *   费率 ≥ 0.5 判为会被查扣（`seized`）。
 *   `travel({…, money})`：真走一趟 —— 没被查扣就货少钱不变；被查扣就**货清零 + 罚钱**，
 *   钱不够整笔拒收（`cost-short`），**绝不允许只扣一样**。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   ① **不掷骰**：损耗是算出来的（可复算），不是每趟随机 —— 随机数会让「同一批货
 *      走同一条路」两次结果不同，谁也没法验。
 *   ② 地形只有 `TERRAIN` 里的六种，表外一律 `unknown-terrain`（不猜）。
 *   ③ 查扣是**原子**的：货与钱一起变，或整笔不成立。
 *   ④ 拒收码只用 disabled / missing-fields / bad-qty / unknown-terrain / bad-pay /
 *      cost-short / missing / store-unavailable。
 *   ⑤ 本模块只管「这一趟的结果」，**不动**别家的钱袋（`economy`/`stall` 的 purse）；
 *      谁按这个结果去扣钱，是调用方的事 —— 这条写在这里，免得被读成已扣。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return null; } };
  const LS_KEY = 'worldaxis_haul_risk_settings_v1';
  const DEF = { enabled: true, maxTrips: 120 };
  const __REG = { key: LS_KEY, def: DEF, module: 'haulRisk', bounds: { maxTrips: [8, 200] } };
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
  function tripLimit() { return Math.max(8, Math.min(CAP, Math.floor(Number(settings().maxTrips) || DEF.maxTrips))); }
  // 地形基率：官道平（0）、驿道微、水路潮、山路陡、沙海迷、雪岭险。
  //   这张表是「高风险路必有损耗」的唯一口径 —— 加地形必须同时加进这里，否则 unknown-terrain。
  const TERRAIN = { '官道': 0, '驿道': 0.02, '水路': 0.05, '山路': 0.12, '沙海': 0.2, '雪岭': 0.25 };
  const SEIZE_AT = 0.5;   // 费率到这里就会碰上查扣
  const SEIZE_FINE = 3;   // 查扣时每件货罚多少钱
  const PURSUIT_BOOST = 0.1;   // 有人在查你时，路上的额外风险
  const PURSUIT_MIN = 3;       // 追查链「线索总量」到多少才算真的被盯上
  const stat = { planned: 0, trips: 0, lost: 0, seized: 0, blocked: 0, lastReason: '', faults: {} };
  function noteFault(reason) { stat.faults[reason] = (stat.faults[reason] || 0) + 1; stat.blocked++; }
  function clean(v, max) { return (WA.inputGuard && WA.inputGuard.text) ? WA.inputGuard.text(v, max || 40) : String(v == null ? '' : v).slice(0, max || 40); }
  function numOf(v) { const n = Number(v); return (isFinite(n) && n >= 0) ? n : null; }
  function intOf(v) { return (typeof v === 'number' && isFinite(v) && Math.floor(v) === v) ? v : null; }
  function round2(v) { return Math.round(Number(v) * 100) / 100; }
  function state() { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }
  function items() {
    const m = state().haulRisk;
    return (m && m.items && typeof m.items === 'object' && !Array.isArray(m.items)) ? m.items : {};
  }
  function boxOf(draft) {
    draft.haulRisk = draft.haulRisk && typeof draft.haulRisk === 'object' && !Array.isArray(draft.haulRisk) ? draft.haulRisk : { items: {} };
    draft.haulRisk.items = (draft.haulRisk.items && typeof draft.haulRisk.items === 'object' && !Array.isArray(draft.haulRisk.items)) ? draft.haulRisk.items : {};
    return draft.haulRisk.items;
  }
  /** 来路风险：本地追查链里「还在查、且线索够了」的链。读不出来就不加（不猜）。 */
  function pursuitRisk(route) {
    if (!WA.pursuitChain || typeof WA.pursuitChain.read !== 'function') return { add: 0, chains: [], absent: true };
    let r = null;
    try { r = WA.pursuitChain.read(); } catch (e) { r = null; }
    if (!r || r.ok !== true || !Array.isArray(r.rows)) return { add: 0, chains: [], absent: true };
    const hit = r.rows.filter(function (x) {
      if (!x || x.status === 'netted') return false;
      if ((x.total || 0) < PURSUIT_MIN) return false;
      // 地点对得上（或那条链没写地点）才算「在这条路上盯着你」
      return !route || !x.place || String(x.place) === String(route);
    });
    return { add: hit.length ? PURSUIT_BOOST : 0, chains: hit.map(function (x) { return x.chain; }), absent: false };
  }
  function normQty(v) { const n = numOf(v); return (n == null || n <= 0) ? null : round2(n); }
  /** 期望损耗（纯函数，可复算）。 */
  function plan(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    if (!settings().enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const route = clean(s.route, 40);
    const terrain = clean(s.terrain, 12);
    if (!route || !terrain) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields', missing: [!route ? 'route' : '', !terrain ? 'terrain' : ''].filter(Boolean) }; }
    if (TERRAIN[terrain] == null) { noteFault('unknown-terrain'); return { ok: false, reason: 'unknown-terrain', got: terrain, allowed: Object.keys(TERRAIN) }; }
    const qty = normQty(s.qty);
    if (qty == null) { noteFault('bad-qty'); return { ok: false, reason: 'bad-qty', got: s.qty }; }
    const extra = numOf(s.risk == null ? 0 : s.risk);
    if (extra == null) { noteFault('bad-pay'); return { ok: false, reason: 'bad-pay', field: 'risk', got: s.risk }; }
    const pur = pursuitRisk(route);
    const rate = round2(Math.min(1, TERRAIN[terrain] + extra + pur.add));
    // 双侧：费率为 0 ⇒ 恰好 0；费率大于 0 ⇒ 至少 1 件（否则「高风险路损耗 0」会静默发生）
    const expectedLoss = rate <= 0 ? 0 : Math.max(1, Math.round(qty * rate));
    stat.planned++; stat.lastReason = 'plan';
    return {
      ok: true, route: route, terrain: terrain, qty: qty, rate: rate,
      base: TERRAIN[terrain], extra: extra, pursuit: pur,
      expectedLoss: Math.min(qty, expectedLoss), qtyOut: round2(Math.max(0, qty - Math.min(qty, expectedLoss))),
      seized: rate >= SEIZE_AT, seizeAt: SEIZE_AT, fineUnit: SEIZE_FINE
    };
  }
  /** 真走一趟。查扣时货与钱**一起**变；钱不够整笔不成立。 */
  function travel(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    const p = plan(s);
    if (!p || p.ok !== true) return p;
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const goods = clean(s.goods, 40) || null;
      const money = numOf(s.money == null ? 0 : s.money);
      if (money == null) { out = { ok: false, reason: 'bad-pay', field: 'money', got: s.money }; noteFault('bad-pay'); return false; }
      const fine = p.seized ? round2(p.qty * SEIZE_FINE) : 0;
      if (p.seized && money < fine) {
        // 原子性：罚不起就不许走这一趟（不许「先扣货、罚款赊着」）
        out = { ok: false, reason: 'cost-short', need: fine, got: money, why: '查扣时货与钱必须同时变，钱不够整笔不成立' };
        noteFault('cost-short');
        return false;
      }
      const box = boxOf(draft);
      // 编号来自「现有条数 + 1」并在冲突时递增 —— 不另开一个 seq 字段：
      //   骨架出生（defaultWorldState）里只声明了 items，多一个顶层字段会被
      //   registryParity 当成未物化的形状（这一条是现场踩出来的，不是猜的）。
      let n = Object.keys(box).length + 1;
      let id = 'h' + n;
      while (box[id]) { n += 1; id = 'h' + n; }
      const lost = p.seized ? p.qty : p.expectedLoss;
      const qtyOut = p.seized ? 0 : p.qtyOut;
      const at = clockNow('haulRisk');
      box[id] = {
        id: id, at: at, route: p.route, terrain: p.terrain, goods: goods,
        qtyIn: p.qty, qtyOut: qtyOut, lost: round2(lost), seized: p.seized,
        fine: fine, moneyIn: round2(money), moneyOut: round2(money - fine),
        rate: p.rate, pursuit: p.pursuit.chains.slice()
      };
      const keys = Object.keys(box);
      const limit = tripLimit();
      if (keys.length > limit) {
        if (WA.evict && typeof WA.evict.object === 'function') WA.evict.object(box, 'haulRisk.items', keys, limit);
        else keys.slice(0, keys.length - limit).forEach(function (key) { delete box[key]; });
      }
      out = {
        ok: true, id: id, route: p.route, terrain: p.terrain, goods: goods,
        qtyIn: p.qty, qtyOut: qtyOut, lost: round2(lost), seized: p.seized,
        fine: fine, moneyIn: round2(money), moneyOut: round2(money - fine), rate: p.rate,
        // 判据用这两个布尔：货变了吗 / 钱变了吗（查扣时必须同时为 true）
        goodsChanged: round2(lost) > 0, moneyChanged: fine > 0
      };
    }, 'haulRisk:travel');
    if (out && out.ok) {
      stat.trips++; stat.lost = round2(stat.lost + out.lost);
      if (out.seized) stat.seized++;
      stat.lastReason = out.seized ? 'seized' : 'travel';
    }
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** 读：给 id 就一趟，不给就全表。 */
  function read(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    if (!settings().enabled) return { ok: true, reason: 'disabled', rows: [] };
    const box = items();
    const id = clean(s.id, 20);
    if (id) {
      const row = box[id];
      if (!row) { noteFault('missing'); return { ok: false, reason: 'missing', id: id }; }
      return Object.assign({ ok: true }, row);
    }
    const rows = Object.keys(box).map(function (k) { return Object.assign({}, box[k]); });
    return {
      ok: true, count: rows.length, rows: rows,
      seized: rows.filter(function (r) { return r.seized === true; }).length,
      lostTotal: round2(rows.reduce(function (a, r) { return a + (r.lost || 0); }, 0))
    };
  }
  function statView() {
    return Object.assign({ trips: Object.keys(items()).length, cap: tripLimit(), terrains: Object.keys(TERRAIN), seizeAt: SEIZE_AT, fineUnit: SEIZE_FINE }, stat,
      { faults: Object.assign({}, stat.faults) });
  }
  WA.haulRisk = {
    CAP: CAP, TERRAIN: Object.assign({}, TERRAIN), SEIZE_AT: SEIZE_AT, SEIZE_FINE: SEIZE_FINE,
    plan: plan, travel: travel, read: read,
    stat: statView, setSettings: saveSettings, getSettings: settings
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/haul-risk.js', { kind: 'engine', ver: '2.647.0' });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/haul-risk 已加载（2.647.0）');
})();