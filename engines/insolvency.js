/**
 * WorldAxis engines/insolvency.js (v2.647.0) — EXV37-08 破产清算
 *
 * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
 *   `engines/collateral-rupture.js` 只判「抵押物爆没爆」，`engines/credit-ledger.js`
 *   只记「谁欠谁多少」，`engines/blackmarket-usury.js` 处理高利贷追偿。三台之间**没有清算**：
 *   实测 `grep -rn 'liquidate\|清算\|bankrupt' engines/*.js` 只在杂项表里命中过字面，
 *   没有任何一台真的「把东西拿走、按顺序分掉、然后给人一个说法」。
 *   后果三条：
 *     ① 净资产可以是负数，一直漂着，谁也不用还；
 *     ② 债主不会上门，破产只是账面上一句话；
 *     ③ 谁先拿钱没有规矩（债 / 税 / 人情 混着来）。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `assess({who, assets, debts})`：净资产 = 资产（现钱 + 货物估值）− 负债；
 *   净资产 < 0 ⇒ `mustLiquidate: true`（这是「必进清算」的判据点）。
 *   `liquidate({who, …})`：按**优先级**分配 —— 债(0) → 税(1) → 人情(2)，同级按欠得多者先；
 *   每一笔只付 `min(剩余, 欠)`；分完 `left = 资产 − 已付 ≥ 0`（**永不为负**），
 *   仍有欠账 ⇒ `status: 'bankrupt'`（人还在，账没了），否则 `status: 'clear'`。
 *   `visit({who})`：债主上门，把「谁来了、要多少、给了没有」写成**场面事实**。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   ① **净资产不为负也清算 ⇒ 拒**（`not-negative`）：清算不是随便能触发的。
 *   ② **清算后净资产不许为负**：分配只花到 `left` 用光为止，回执带 `left` 供复算。
 *   ③ **不猜你欠谁的钱**：`creditLedger` 的 borrower 是整数 id、人名是字符串，
 *      两者本仓没有桥 —— 所以欠账清单**只认调用方给的**，没给就记
 *      `debts-unstated: true`（不假装算过了）。
 *   ④ 拒收码只用 disabled / missing-fields / bad-amount / bad-kind /
 *      not-negative / missing / store-unavailable。
 *   ⑤ 不掷骰、不读时钟做决策（`at` 只做留痕）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return null; } };
  const LS_KEY = 'worldaxis_insolvency_settings_v1';
  const DEF = { enabled: true, maxRecords: 120 };
  const __REG = { key: LS_KEY, def: DEF, module: 'insolvency', bounds: { maxRecords: [8, 400] } };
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
  const CAP = 200;                       // 与 __BOUNDED_CAPS / evict.SITES 同数
  // 优先级：债先、税次、人情最后（数字小的先拿钱）。这是「按优先级分配」的唯一口径。
  const KIND_ORDER = { debt: 0, tax: 1, favor: 2 };
  const stat = { assessed: 0, liquidated: 0, bankrupt: 0, visits: 0, blocked: 0, lastReason: '', faults: {} };
  function noteFault(reason) { stat.faults[reason] = (stat.faults[reason] || 0) + 1; stat.blocked++; }
  function clean(v, max) { return (WA.inputGuard && WA.inputGuard.text) ? WA.inputGuard.text(v, max || 40) : String(v == null ? '' : v).slice(0, max || 40); }
  function numOf(v) { const n = Number(v); return (isFinite(n) && n >= 0) ? n : null; }
  function round2(v) { return Math.round(Number(v) * 100) / 100; }
  function state() { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }
  function items() {
    const m = state().insolvency;
    return (m && m.items && typeof m.items === 'object' && !Array.isArray(m.items)) ? m.items : {};
  }
  function boxOf(draft) {
    draft.insolvency = draft.insolvency && typeof draft.insolvency === 'object' && !Array.isArray(draft.insolvency) ? draft.insolvency : { items: {} };
    draft.insolvency.items = (draft.insolvency.items && typeof draft.insolvency.items === 'object' && !Array.isArray(draft.insolvency.items)) ? draft.insolvency.items : {};
    return draft.insolvency.items;
  }
  /**
   * 资产估值。给 `assets` 就认给的；不给才去 `people['p_'+who].resources` 里
   * 把**数值型**资源加起来当现钱（货物估值一律不猜 —— 没有价的东西不值钱）。
   */
  function assetsOf(who, given) {
    if (given && typeof given === 'object') {
      const money = numOf(given.money == null ? 0 : given.money) || 0;
      const goods = Array.isArray(given.goods) ? given.goods : [];
      let gv = 0;
      goods.forEach(function (g) { const v = numOf(g && g.value); if (v != null) gv += v; });
      return { money: round2(money), goods: goods.length, goodsValue: round2(gv), total: round2(money + gv), source: 'given' };
    }
    const ppl = state().people || {};
    const p = ppl['p_' + who] || null;
    const res = (p && p.resources && typeof p.resources === 'object') ? p.resources : null;
    if (!res) return { money: 0, goods: 0, goodsValue: 0, total: 0, source: 'absent' };
    let money = 0;
    Object.keys(res).forEach(function (k) { const v = numOf(res[k]); if (v != null) money += v; });
    return { money: round2(money), goods: 0, goodsValue: 0, total: round2(money), source: 'resources' };
  }
  /** 欠账清单归一：每条必须 `{to, amount, kind}`，kind 只认 debt/tax/favor。 */
  function debtsOf(given) {
    const list = Array.isArray(given) ? given : [];
    const rows = [];
    for (let i = 0; i < list.length; i++) {
      const d = list[i] || {};
      const to = clean(d.to, 40);
      const amount = numOf(d.amount);
      const kind = clean(d.kind, 10) || 'debt';
      if (!to) return { ok: false, reason: 'missing-fields', field: 'debts[' + i + '].to' };
      if (amount == null || amount <= 0) return { ok: false, reason: 'bad-amount', field: 'debts[' + i + '].amount', got: d.amount };
      if (KIND_ORDER[kind] == null) return { ok: false, reason: 'bad-kind', field: 'debts[' + i + '].kind', got: d.kind, allowed: Object.keys(KIND_ORDER) };
      rows.push({ to: to, amount: round2(amount), kind: kind });
    }
    const total = rows.reduce(function (a, r) { return a + r.amount; }, 0);
    const byKind = { debt: 0, tax: 0, favor: 0 };
    rows.forEach(function (r) { byKind[r.kind] += r.amount; });
    return { ok: true, rows: rows, total: round2(total), byKind: byKind };
  }
  function viewOf(row) {
    return {
      who: row.who, at: row.at, assets: Object.assign({}, row.assets), debts: Object.assign({}, row.debts),
      net0: row.net0, paid: row.paid.slice(), unpaid: row.unpaid.slice(), left: row.left,
      status: row.status, visits: row.visits.length
    };
  }
  /** 算净资产。**只读**（不进事务，不写世界）。 */
  function assess(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    if (!settings().enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const who = clean(s.who, 40);
    if (!who) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields', field: 'who' }; }
    const assets = assetsOf(who, s.assets);
    const d = debtsOf(s.debts);
    if (!d.ok) { noteFault(d.reason); return d; }
    const net = round2(assets.total - d.total);
    stat.assessed++; stat.lastReason = 'assess';
    return {
      ok: true, who: who, assets: assets,
      debts: { count: d.rows.length, total: d.total, byKind: d.byKind, rows: d.rows, unstated: !Array.isArray(s.debts) },
      net: net, mustLiquidate: net < 0
    };
  }
  /**
   * 清算：按 债 → 税 → 人情 分配。分到钱用光为止，**left 永不为负**。
   * 这是「清算后净资产 ≥ 0 或标记 bankrupt」的执行点：left = max(0, 资产 − 已付)。
   */
  function liquidate(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const who = clean(s.who, 40);
      if (!who) { out = { ok: false, reason: 'missing-fields', field: 'who' }; noteFault('missing-fields'); return false; }
      const assets = assetsOf(who, s.assets);
      const d = debtsOf(s.debts);
      if (!d.ok) { out = d; noteFault(d.reason); return false; }
      const net0 = round2(assets.total - d.total);
      if (net0 >= 0) {
        // 不是「没钱」的人不许清算 —— 否则清算就成了一件随时可用的武器
        out = { ok: false, reason: 'not-negative', who: who, net: net0 };
        noteFault('not-negative');
        return false;
      }
      // 排序：优先级 → 欠得多者先 → 原名（稳定，保证同一输入同一分配）
      const queue = d.rows.slice().sort(function (a, b) {
        const pa = KIND_ORDER[a.kind], pb = KIND_ORDER[b.kind];
        if (pa !== pb) return pa - pb;
        if (b.amount !== a.amount) return b.amount - a.amount;
        return a.to < b.to ? -1 : (a.to > b.to ? 1 : 0);
      });
      let left = round2(assets.total);
      const paid = [], unpaid = [];
      queue.forEach(function (r) {
        const give = round2(Math.min(left, r.amount));
        if (give > 0) { paid.push({ to: r.to, kind: r.kind, owed: r.amount, paid: give }); left = round2(left - give); }
        const rest = round2(r.amount - give);
        if (rest > 0) unpaid.push({ to: r.to, kind: r.kind, owed: r.amount, paid: give, rest: rest });
      });
      const status = unpaid.length ? 'bankrupt' : 'clear';
      const box = boxOf(draft);
      const at = clockNow('insolvency');
      box[who] = {
        who: who, at: at, assets: assets, debts: { count: d.rows.length, total: d.total, byKind: d.byKind },
        net0: net0, paid: paid, unpaid: unpaid, left: left, status: status, visits: []
      };
      const keys = Object.keys(box);
      if (keys.length > CAP && WA.evict) WA.evict.object(box, 'insolvency.items', keys, CAP);
      out = { ok: true, who: who, net0: net0, paid: paid, unpaid: unpaid, left: left, status: status };
    }, 'insolvency:liquidate');
    if (out && out.ok) { stat.liquidated++; if (out.status === 'bankrupt') stat.bankrupt++; stat.lastReason = out.status; }
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /**
   * 债主上门。产出**场面事实**（谁来了、要多少、给了没有），不是一句「有人来要账」。
   * 没有清算记录也能上门（按 assess 的口径算一遍），但欠账清单仍只认调用方给的。
   */
  function visit(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const who = clean(s.who, 40);
      if (!who) { out = { ok: false, reason: 'missing-fields', field: 'who' }; noteFault('missing-fields'); return false; }
      const box = boxOf(draft);
      const row = box[who];
      if (!row) {
        // 没清算过：上门也只能「问一句」，不能假装已经分过钱
        const assets = assetsOf(who, s.assets);
        const d = debtsOf(s.debts);
        if (!d.ok) { out = d; noteFault(d.reason); return false; }
        const facts = d.rows.map(function (r) {
          return { to: r.to, kind: r.kind, amount: r.amount, text: r.to + '上门要 ' + r.amount + '（' + r.kind + '）—— 还没清算，这笔一分没给' };
        });
        out = { ok: true, who: who, facts: facts, status: 'unassessed', assets: assets, note: facts.length ? '' : '没人上门：这份清单是空的' };
        return true;
      }
      const at = clockNow('insolvency');
      const facts = row.unpaid.map(function (u) {
        return { to: u.to, kind: u.kind, amount: u.rest, text: u.to + '上门要 ' + u.rest + '（' + u.kind + '）—— 已给 ' + u.paid + '，还差 ' + u.rest };
      });
      row.visits.push({ at: at, facts: facts.length });
      out = { ok: true, who: who, facts: facts, status: row.status, left: row.left, note: facts.length ? '' : '没人上门：账已清（' + row.status + '）' };
      return true;
    }, 'insolvency:visit');
    if (out && out.ok) { stat.visits++; stat.lastReason = 'visit'; }
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** 读：给 who 就一条，不给就全表。 */
  function read(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    if (!settings().enabled) return { ok: true, reason: 'disabled', rows: [] };
    const box = items();
    const who = clean(s.who, 40);
    if (who) {
      const row = box[who];
      if (!row) { noteFault('missing'); return { ok: false, reason: 'missing', who: who }; }
      return Object.assign({ ok: true }, viewOf(row));
    }
    const rows = Object.keys(box).map(function (k) { return viewOf(box[k]); });
    return {
      ok: true, count: rows.length, rows: rows,
      bankrupt: rows.filter(function (r) { return r.status === 'bankrupt'; }).length
    };
  }
  function statView() {
    return Object.assign({ records: Object.keys(items()).length, cap: CAP, kinds: Object.keys(KIND_ORDER) }, stat,
      { faults: Object.assign({}, stat.faults) });
  }
  WA.insolvency = {
    CAP: CAP, KIND_ORDER: Object.assign({}, KIND_ORDER),
    assess: assess, liquidate: liquidate, visit: visit, read: read,
    stat: statView, setSettings: saveSettings, getSettings: settings
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/insolvency.js', { kind: 'engine', ver: '2.647.0' });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/insolvency 已加载（2.647.0）');
})();