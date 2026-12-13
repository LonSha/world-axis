/**
 * WorldAxis engines/economy.js (v2.119.0) — 生产、消费与供需变化（拓展计划 ③）
 *
 * ── 它治什么（缺口）────────────────────────────────────────────
 *   `org` 有库存、转移、项目、薪酬与流水，但那是**记账**：它答得出「谁手里有多少」，
 *   答不出「货是怎么变少的、为什么涨价、商路断了会怎样」。现场于是只剩两种做法：
 *   要么库存永远不变（世界没有生产与消耗），要么模型顺手报一句「最近粮价涨了」——
 *   而那句话在下一次结算是查无实据的（没有任何一条价是被谁定过、被什么推着动的）。
 *
 * ── 本模块只做五件事，每件都有一个硬条件 ─────────────────────
 *   ① `stock`  到货入库：**首次登记必须给基础价**（`missing-base`）——
 *      凭空的价不是价，是模型顺手编的数。
 *   ② `price`  定价：必须落在该资源的**定价带宽**内（base ± spreadPct），
 *      越界 `price-out-of-band`（带出 lo/hi）。带宽外的价等于「这笔交易不必发生」。
 *   ③ `buy`    一手交钱一手交货：钱不够 `cannot-afford`、货不够 `short-stock`，
 *      **都不改状态**（拒收不是赊账）。库存不允许变负数，也不允许静默欠货。
 *   ④ `craft`  生产配方：输入不足 `short-input`（带出缺什么、缺多少），
 *      够了才扣料出货。配方是具名常量表，不接受模型现编的合成关系。
 *   ⑤ `tick`   时段推进（消耗 + 需求积累 + 价格响应）：同一时段只能推一次
 *      （`duplicate-tick`）。响应发生在**成交之后** —— 本次成交按成交当时价，
 *      涨价只影响下一笔（`price` 与 `next` 两个字段分别带出）。
 *
 * ── 八条设计边界（全是否定式）──────────────────────────────────
 *   ① **无基础价不定价**、**无配方不合成**（`unknown-good` / `unknown-recipe`）。
 *   ② **价格不许越出带宽**（见上②）。
 *   ③ **钱货两清**：`cannot-afford` / `short-stock` 一律不改状态。
 *   ④ **库存不为负**：不夹取、不欠着；欠货必须是订单显式声明过的事。
 *   ⑤ **先结算后响应**：本次价与响应后价分列回报，不把未来的价算进这一笔。
 *   ⑥ **时段幂等**：`duplicate-tick` 拒收（重复推演不得造成第二次消耗）。
 *   ⑦ **商路受阻不消失**：受阻路段留在原地（`stuck`），可解除、可续运。
 *   ⑧ **容量有界且挤出有账**：三个站点（goods / orders / routes）都走 evict 单一出口。
 *
 * ── 边界（如实写明，不假称完备）────────────────────────────────
 *   · 本模块**不发行货币**：钱只在 `people[].resources` 之间转移，不创造购买力，
 *     也不允许负余额。成交**如实回报**，入账由调用方经 org 完成（本模块不替你记账）。
 *   · 本模块**不定汇率、不做跨地套利定价**：同一资源在不同地点各有各的基础价。
 *   · 总开关默认开启；关闭时不入库、不定价、不成交、不推时段、不注入。
 *
 * ── v2.231.0（优化 OPT-8）：货币与配方改为**读当前世界的声明** ──────
 *   现场缺口（开工前逐条复核）：`MONEY='银元'` 与两行配方是**写死的常量** ——
 *   现代校园、历史、仙侠或科幻局都被底层固定词汇拉回同一种游戏（这是本项点名的
 *   「部分执行器仍不消费题材配置」，不是「缺少模板系统」：recipe/theme 早就在）。
 *   口径：真源在 `engines/recipe.js` 的配方声明（`economy.money` / `economy.goods` /
 *   `economy.recipes`），本模块**读它**；未声明 ⇒ 原样沿用旧常量，
 *   旧档语义逐字不变（**不自动把已有银元改名成另一种资产**）。
 *   声明价目表里的资源**可免显式基础价**（表内价就是依据）；表外资源仍须显式给价
 *   （`missing-base`）—— 少给一样都不算有据。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const LS_KEY = 'worldaxis_economy_settings_v1';
  // spreadPct：定价带宽（base 上下各 spreadPct%）。带宽是「这笔价还算不算这件货的价」的界限。
  const DEF = { enabled: true, maxGoods: 16, maxOrders: 12, maxRoutes: 8, spreadPct: 30 };
  const __REG = { key: LS_KEY, def: DEF, module: 'economy',
    bounds: { maxGoods: [4, 48], maxOrders: [4, 32], maxRoutes: [2, 16], spreadPct: [5, 100] } };
  function settings() {
    const raw = WA.settingsBus ? WA.settingsBus.read(__REG) : DEF;
    return WA.settingsBus ? WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}))
      : Object.assign({}, DEF, raw || {});
  }
  function saveSettings(next) {
    return WA.settingsBus ? WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, Object.assign({}, DEF, next || {})))
      : Object.assign({}, DEF, next || {});
  }
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  // ── 旧常量（**默认面**）：未声明题材配置时原样沿用，旧档语义逐字不变 ──
  const MONEY_DEF = '银元';
  // 配方是具名表：**模型现编的合成关系不算**（否则「铁怎么变成面包」永远答不出）。
  const RECIPES_DEF = {
    '面包': { in: { '面粉': 1 }, out: { '面包': 2 } },
    '铁器': { in: { '铁': 2 }, out: { '铁器': 1 } }
  };
  const LANES = ['road', 'river', 'sea', 'rail'];

  /**
   * 当前世界的经济定义（v2.231.0 / OPT-8）。真源是 `engines/recipe.js` 的配方声明。
   *   三条边界：
   *     ① 未装载 / 未声明 / 声明形状不对 ⇒ **沿用旧常量**（不是拒收，也不是半用）；
   *     ② 只读，**不改 stat** —— 它每笔交易都会被调，记账会让「看一眼」变成一次拒收；
   *     ③ 声明里的非正价一律**丢掉**（0 会让带宽恒为 0，那比没声明更坏）。
   */
  function spec() {
    // ⚠ 必须写**全限定名**：本仓引用面（inventory 的 REF_RE）只认 `WA.ns.mem` ——
    //   写成别名（`const R = WA.recipe; R.economySpec()`）会让「真有消费方」在
    //   死导出账本上读成「零引用」（实测：本轮首跑被判 4 项过度导出，全部是这个原因）。
    if (!WA.recipe || typeof WA.recipe.economySpec !== 'function') return null;
    let e = null;
    try { e = WA.recipe.economySpec(); } catch (x) { e = null; }
    return (e && e.ok) ? e : null;
  }
  function money() { const e = spec(); return (e && e.money) ? e.money : MONEY_DEF; }
  function recipeTable() {
    const e = spec();
    const out = {};
    if (e && e.recipes) Object.keys(e.recipes).forEach(function (k) { out[k] = e.recipes[k]; });
    Object.keys(RECIPES_DEF).forEach(function (k) { if (!out[k]) out[k] = RECIPES_DEF[k]; });
    return out;
  }
  function recipeOf(name) { return recipeTable()[clean(name, 40)] || null; }
  function recipeKeys() { return Object.keys(recipeTable()); }
  /** 声明价目表里的基准价（表外 ⇒ null，调用方须显式给价）。 */
  function declaredBase(resource) {
    const e = spec();
    if (!e || !e.goods) return null;
    const v = e.goods[clean(resource, 40)];
    return (typeof v === 'number' && isFinite(v) && v > 0) ? v : null;
  }

  const stat = { stocked: 0, priced: 0, bought: 0, crafted: 0, ticks: 0,
    blocked: 0, lastReason: '', faults: {} };
  function noteFault(reason) {
    stat.faults[reason] = (stat.faults[reason] || 0) + 1;
    stat.blocked++; stat.lastReason = reason;
  }
  function clean(v, max) { return WA.inputGuard.text(v, max || 60); }
  function num(v) { return (typeof v === 'number' && isFinite(v)) ? v : null; }
  function state() { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }
  function ecoOf(root) {
    const c = (root || state()).economy;
    return (c && typeof c === 'object' && !Array.isArray(c)) ? c : null;
  }
  function goodsOf(root) { const c = ecoOf(root); return (c && Array.isArray(c.goods)) ? c.goods : []; }
  function ordersOf(root) { const c = ecoOf(root); return (c && Array.isArray(c.orders)) ? c.orders : []; }
  function routesOf(root) { const c = ecoOf(root); return (c && Array.isArray(c.routes)) ? c.routes : []; }
  function findGoods(place, resource, root) {
    const pl = clean(place, 40), res = clean(resource, 40);
    return goodsOf(root).filter(function (r) { return r && clean(r.place, 40) === pl && clean(r.resource, 40) === res; })[0] || null;
  }
  function findOrder(id, root) {
    const key = clean(id, 60);
    return ordersOf(root).filter(function (r) { return r && clean(r.id, 60) === key; })[0] || null;
  }
  function findRoute(id, root) {
    const key = clean(id, 60);
    return routesOf(root).filter(function (r) { return r && clean(r.id, 60) === key; })[0] || null;
  }
  function bandOf(g, cfg) {
    const c = cfg || settings();
    const k = c.spreadPct / 100;
    return { lo: +(g.base * (1 - k)).toFixed(2), hi: +(g.base * (1 + k)).toFixed(2) };
  }
  /**
   * 价格响应。
   *   稀缺度 = 1 - 库存/(库存+需求)：货薄、需求厚 ⇒ 向 1 靠，价被顶高；货足 ⇒ 向 0 靠，价回落。
   *   `want` **允许越出带宽**（真实供需本来就会推过头），**声明上不许越带** —— 故最后夹取。
   *   写这一版时实测发现的真缺陷：旧式 `ratio*2-1` 的上限恰好等于带宽本身，
   *   夹取永远不生效（成了死代码），「响应不越带」也就成了恒真的空话。
   */
  function respond(g, cfg) {
    const band = bandOf(g, cfg);
    const scarcity = 1 - Math.min(1, g.stock / Math.max(1, g.stock + g.demand));
    const want = g.base * (1 + (cfg.spreadPct / 100) * (scarcity * 3 - 1));
    return +Math.min(band.hi, Math.max(band.lo, want)).toFixed(2);
  }
  function personOf(name, root) {
    const who = clean(name, 60);
    if (!who) return null;
    const ppl = (root || state()).people || {};
    if (ppl['p_' + who]) return ppl['p_' + who];
    const keys = Object.keys(ppl);
    for (let i = 0; i < keys.length; i++) {
      if (ppl[keys[i]] && clean(ppl[keys[i]].name, 60) === who) return ppl[keys[i]];
    }
    return null;
  }
  function purseOf(name, root) {
    const p = personOf(name, root);
    return (p && p.resources && typeof p.resources === 'object') ? p.resources : null;
  }
  function openEco(draft, cfg) {
    draft.economy = (draft.economy && typeof draft.economy === 'object' && !Array.isArray(draft.economy))
      ? draft.economy : { goods: [], orders: [], routes: [] };
    if (!Array.isArray(draft.economy.goods)) draft.economy.goods = [];
    if (!Array.isArray(draft.economy.orders)) draft.economy.orders = [];
    if (!Array.isArray(draft.economy.routes)) draft.economy.routes = [];
    return draft.economy;
  }
  /** ① 到货入库：**首次登记必须给基础价**（凭空的价不是价）。 */
  function stock(place, resource, qty, opts) {
    if (!settings().enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const o = opts || {};
    const pl = clean(place, 40), res = clean(resource, 40);
    const n = num(qty);
    if (!pl || !res) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    if (n === null || n <= 0 || (n | 0) !== n) { noteFault('bad-qty'); return { ok: false, reason: 'bad-qty', qty: qty }; }
    const cfg = settings();
    const seen = findGoods(pl, res);
    const asked = num(o.base);
    if (asked !== null && asked <= 0) {
      noteFault('missing-base');
      return { ok: false, reason: 'missing-base', hint: '基础价必须是正数（显式给了非正数不回落成声明价）' };
    }
    // 没给价时**才**看当前世界的声明价目表（表内价就是依据；表外仍须显式给价）。
    const base = (asked !== null) ? asked : declaredBase(res);
    if (!seen && (base === null || base <= 0)) {
      noteFault('missing-base');
      return { ok: false, reason: 'missing-base', hint: '首次登记这件货必须给出基础价（或该资源已在当前题材的价目表内）' };
    }
    let out = null;
    WA.store.transact(function (draft) {
      const ec = openEco(draft, cfg);
      if (!findGoods(pl, res, draft) && ec.goods.length >= cfg.maxGoods) {
        out = { ok: false, reason: 'goods-full', cap: cfg.maxGoods }; return false;
      }
      let g = findGoods(pl, res, draft);
      const now = clockNow('economy');
      if (!g) {
        g = { place: pl, resource: res, base: base, stock: 0, price: base, demand: 0,
          consumed: 0, tickedAt: '', at: now, updatedAt: now };
        ec.goods.push(g);
      } else if (base !== null && base > 0) {
        // 基础价的修订也走同一入口（改基础价会连带重算带宽；现价不动，等下一次响应）。
        g.base = base;
      }
      g.stock += n;
      g.updatedAt = now;
      WA.evict.array(ec.goods, 'economy.goods', cfg.maxGoods);
      out = { ok: true, place: pl, resource: res, stock: g.stock, base: g.base, price: g.price };
    }, 'economy:stock');
    if (out && out.ok) { stat.stocked++; stat.lastReason = 'stocked'; }
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** ② 定价：必须落在定价带宽内（越界等于「这笔交易不必发生」）。 */
  function price(place, resource, value) {
    if (!settings().enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const cfg = settings();
    const pl = clean(place, 40), res = clean(resource, 40);
    const n = num(value);
    if (!pl || !res) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    const g = findGoods(pl, res);
    if (!g) { noteFault('unknown-good'); return { ok: false, reason: 'unknown-good', resource: res }; }
    if (n === null || n <= 0) { noteFault('bad-price'); return { ok: false, reason: 'bad-price', price: value }; }
    const band = bandOf(g, cfg);
    if (n < band.lo || n > band.hi) {
      noteFault('price-out-of-band');
      return { ok: false, reason: 'price-out-of-band', price: n, lo: band.lo, hi: band.hi, base: g.base };
    }
    let out = null;
    WA.store.transact(function (draft) {
      const gg = findGoods(pl, res, draft);
      if (!gg) { out = { ok: false, reason: 'unknown-good', resource: res }; return false; }
      gg.price = n; gg.updatedAt = clockNow('economy');
      out = { ok: true, place: pl, resource: res, price: gg.price, base: gg.base, lo: band.lo, hi: band.hi };
    }, 'economy:price');
    if (out && out.ok) { stat.priced++; stat.lastReason = 'priced'; }
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** ③ 一手交钱一手交货（钱不够 / 货不够一律不改状态：拒收不是赊账）。 */
  function buy(place, resource, qty, opts) {
    if (!settings().enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const o = opts || {};
    const pl = clean(place, 40), res = clean(resource, 40), by = clean(o.by, 40);
    const n = num(qty);
    if (!pl || !res || !by) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    if (n === null || n <= 0 || (n | 0) !== n) { noteFault('bad-qty'); return { ok: false, reason: 'bad-qty', qty: qty }; }
    const cfg = settings();
    const g = findGoods(pl, res);
    if (!g) { noteFault('unknown-good'); return { ok: false, reason: 'unknown-good', resource: res }; }
    const purse = purseOf(by);
    if (!purse) { noteFault('missing-buyer'); return { ok: false, reason: 'missing-buyer', by: by }; }
    const unit = num(o.price) === null ? g.price : num(o.price);
    const band = bandOf(g, cfg);
    if (unit < band.lo || unit > band.hi) {
      noteFault('price-out-of-band');
      return { ok: false, reason: 'price-out-of-band', price: unit, lo: band.lo, hi: band.hi };
    }
    const total = +(unit * n).toFixed(2);
    const have = +((purse[money()] || 0)).toFixed(2);
    if (have < total) { noteFault('cannot-afford'); return { ok: false, reason: 'cannot-afford', want: total, have: have }; }
    if (g.stock < n) { noteFault('short-stock'); return { ok: false, reason: 'short-stock', resource: res, want: n, have: g.stock }; }
    let out = null;
    WA.store.transact(function (draft) {
      const gg = findGoods(pl, res, draft);
      if (!gg) { out = { ok: false, reason: 'unknown-good', resource: res }; return false; }
      if (gg.stock < n) { out = { ok: false, reason: 'short-stock', resource: res, want: n, have: gg.stock }; return false; }
      const p = personOf(by, draft);
      if (!p) { out = { ok: false, reason: 'missing-buyer', by: by }; return false; }
      const pur = (p.resources && typeof p.resources === 'object') ? p.resources : (p.resources = {});
      const now = clockNow('economy');
      const cur = money();
      pur[cur] = +(((pur[cur] || 0) - total)).toFixed(2);
      gg.stock -= n;
      gg.demand += n;
      gg.updatedAt = now;
      const ec = openEco(draft, cfg);
      if (ec.orders.length >= cfg.maxOrders) { out = { ok: false, reason: 'orders-full', cap: cfg.maxOrders }; return false; }
      const row = { id: 'ord_' + now + '_' + ec.orders.length, kind: 'buy', at: now,
        place: pl, resource: res, qty: n, unit: unit, total: total, by: by };
      ec.orders.push(row);
      WA.evict.array(ec.orders, 'economy.orders', cfg.maxOrders);
      out = { ok: true, order: row.id, resource: res, qty: n, unit: unit, total: total,
        balance: pur[cur], currency: cur, stock: gg.stock };
    }, 'economy:buy');
    if (out && out.ok) { stat.bought++; stat.lastReason = 'bought'; }
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** ④ 生产：配方是具名表，输入不足带出缺什么、缺多少（够了才扣料出货）。 */
  function craft(place, recipe, opts) {
    if (!settings().enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const o = opts || {};
    const pl = clean(place, 40), name = clean(recipe, 40), by = clean(o.by, 40);
    const n = num(o.times) === null ? 1 : num(o.times);
    if (!pl || !name || !by) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    if (n === null || n <= 0 || (n | 0) !== n) { noteFault('bad-qty'); return { ok: false, reason: 'bad-qty', times: o.times }; }
    const rec = recipeOf(name);
    if (!rec) { noteFault('unknown-recipe'); return { ok: false, reason: 'unknown-recipe', recipe: name, known: recipeKeys() }; }
    if (WA.research) {
      const access = WA.research.canUse(by, name, { manufacture: true });
      if (!access.ok) return access;
    }
    const cfg = settings();
    const purse = purseOf(by);
    if (!purse) { noteFault('missing-maker'); return { ok: false, reason: 'missing-maker', by: by }; }
    const need = {};
    Object.keys(rec.in).forEach(function (k) { need[k] = rec.in[k] * n; });
    const short = Object.keys(need).filter(function (k) { return (purse[k] || 0) < need[k]; });
    if (short.length) {
      noteFault('short-input');
      return { ok: false, reason: 'short-input', recipe: name, want: need,
        short: short.reduce(function (acc, k) { acc[k] = need[k] - (purse[k] || 0); return acc; }, {}) };
    }
    let out = null;
    WA.store.transact(function (draft) {
      const p = personOf(by, draft);
      if (!p) { out = { ok: false, reason: 'missing-maker', by: by }; return false; }
      const pur = (p.resources && typeof p.resources === 'object') ? p.resources : (p.resources = {});
      const lacking = Object.keys(need).filter(function (k) { return (pur[k] || 0) < need[k]; });
      if (lacking.length) {
        out = { ok: false, reason: 'short-input', recipe: name, want: need };
        return false;
      }
      const now = clockNow('economy');
      Object.keys(need).forEach(function (k) { pur[k] = +(pur[k] - need[k]).toFixed(2); });
      const made = {};
      Object.keys(rec.out).forEach(function (k) {
        const q = rec.out[k] * n;
        pur[k] = +(((pur[k] || 0) + q)).toFixed(2);
        made[k] = q;
      });
      const ec = openEco(draft, cfg);
      if (ec.orders.length >= cfg.maxOrders) { out = { ok: false, reason: 'orders-full', cap: cfg.maxOrders }; return false; }
      ec.orders.push({ id: 'ord_' + now + '_' + ec.orders.length, kind: 'craft', at: now,
        place: pl, recipe: name, times: n, made: made, by: by });
      WA.evict.array(ec.orders, 'economy.orders', cfg.maxOrders);
      out = { ok: true, recipe: name, times: n, made: made,
        recipeSource: spec() ? ('recipe:' + spec().name) : 'builtin' };
    }, 'economy:craft');
    if (out && out.ok) { stat.crafted++; stat.lastReason = 'crafted'; }
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /**
   * ⑤ 时段推进：消耗（按需求）+ 需求积累 + 带宽内价格响应。
   *   同一时段只能推一次（`duplicate-tick`）—— 重复推演不得造成第二次消耗。
   */
  function tick(stamp, opts) {
    if (!settings().enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const o = opts || {};
    const key = clean(stamp, 40);
    if (!key) { noteFault('missing-stamp'); return { ok: false, reason: 'missing-stamp' }; }
    const cfg = settings();
    const seen = goodsOf().some(function (g) { return g && clean(g.tickedAt, 40) === key; });
    if (seen && !o.force) { noteFault('duplicate-tick'); return { ok: false, reason: 'duplicate-tick', stamp: key }; }
    let out = null;
    WA.store.transact(function (draft) {
      const ec = openEco(draft, cfg);
      const rows = [];
      ec.goods.forEach(function (g) {
        if (!g) return;
        // 消耗 = min(库存, max(0, 需求 - 库存*0%))；需求在成交时已累加，这里只落消耗并清零需求。
        const burn = Math.min(g.stock, Math.max(0, Math.floor(g.demand / 2)));
        g.stock -= burn;
        g.consumed += burn;
        const before = g.price;
        g.price = respond(g, cfg);
        g.tickedAt = key;
        g.updatedAt = clockNow('economy');
        rows.push({ place: g.place, resource: g.resource, consumed: burn, stock: g.stock,
          price: before, next: g.price, base: g.base });
      });
      out = { ok: true, stamp: key, rows: rows };
    }, 'economy:tick');
    if (out && out.ok) { stat.ticks++; stat.lastReason = 'ticked'; }
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** ⑦ 商路：受阻留在原地（可解除、可续运），不因受阻而消失。 */
  function route(id, opts) {
    if (!settings().enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const o = opts || {};
    const rid = clean(id, 60);
    if (!rid) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    const lane = clean(o.lane, 20) || 'road';
    if (LANES.indexOf(lane) < 0) { noteFault('bad-lane'); return { ok: false, reason: 'bad-lane', allowed: LANES.slice() }; }
    const cost = num(o.cost);
    if (cost === null || cost < 0) { noteFault('bad-cost'); return { ok: false, reason: 'bad-cost', cost: o.cost }; }
    const cfg = settings();
    let out = null;
    WA.store.transact(function (draft) {
      const ec = openEco(draft, cfg);
      let r = findRoute(rid, draft);
      const now = clockNow('economy');
      if (!r) {
        if (ec.routes.length >= cfg.maxRoutes) { out = { ok: false, reason: 'routes-full', cap: cfg.maxRoutes }; return false; }
        r = { id: rid, lane: lane, from: clean(o.from, 40), to: clean(o.to, 40),
          cost: cost, status: 'open', reason: '', at: now, updatedAt: now };
        ec.routes.push(r);
      } else {
        r.cost = cost; r.updatedAt = now;
      }
      WA.evict.array(ec.routes, 'economy.routes', cfg.maxRoutes);
      out = { ok: true, id: r.id, lane: r.lane, cost: r.cost, status: r.status };
    }, 'economy:route');
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** 阻断/解除一条商路。阻断 = 状态标记，**不删行**（世界仍记得有这条路）。 */
  function markRoute(id, ok2, opts) {
    if (!settings().enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const o = opts || {};
    const rid = clean(id, 60);
    if (!rid) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    const cfg = settings();
    let out = null;
    WA.store.transact(function (draft) {
      const r = findRoute(rid, draft);
      if (!r) { out = { ok: false, reason: 'unknown-route', id: rid }; return false; }
      r.status = ok2 ? 'open' : 'stuck';
      r.reason = ok2 ? '' : clean(o.reason || '受阻', 40);
      r.updatedAt = clockNow('economy');
      out = { ok: true, id: r.id, status: r.status, reason: r.reason };
    }, 'economy:markRoute');
    return out || { ok: false, reason: 'store-unavailable' };
  }

  /**
   * 宏观贸易冲击与通胀断供居奇机制 (OPV19-1)
   * 当商路阻断或严重短缺时，物价依稀缺度爆发性跃升，并分流至黑市溢价。
   */
  function simulateTradeShock(place, shockSpec) {
    if (!settings().enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const pl = clean(place, 40);
    const sp = shockSpec || {};
    const res = clean(sp.resource, 40);
    if (!pl || !res) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }

    const cfg = settings();
    let out = null;

    WA.store.transact(function (draft) {
      const g = findGoods(pl, res, draft);
      if (!g) { out = { ok: false, reason: 'unknown-good', place: pl, resource: res }; return false; }

      // 真实负控制门禁：商路畅通且库存充沛（stock >= 50 且未声明断供）时，严禁无端贸易恐慌冲击
      const isRouteStuck = routesOf(draft).some(function (r) {
        return r && (r.from === pl || r.to === pl) && r.status !== 'open';
      });
      const forced = Boolean(sp.forced || sp.blockade);

      if (g.stock >= 50 && !isRouteStuck && !forced) {
        noteFault('stable-supply-no-shock');
        out = {
          ok: false,
          reason: 'stable-supply-no-shock',
          refusal: 'stable-supply-no-shock',
          place: pl,
          resource: res,
          stock: g.stock,
          message: '该地物资充沛且商路通达，拒绝无源贸易恐慌冲击。'
        };
        return false;
      }

      const severity = Math.max(1.2, Math.min(8.0, Number(sp.severity || 2.5)));
      const oldPrice = g.price;
      const newPrice = Math.round(oldPrice * severity);
      g.price = newPrice;
      g.stock = Math.max(0, Math.floor(g.stock * 0.4)); // 囤积居奇或断供导致货架库存锐减
      g.tickedAt = clockNow('economy');

      out = {
        ok: true,
        place: pl,
        resource: res,
        oldPrice: oldPrice,
        newPrice: newPrice,
        remainingStock: g.stock,
        severity: severity,
        shockApplied: true
      };
    }, 'economy:simulateTradeShock');

    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** 经一条商路运送：路受阻则 `route-blocked`（受阻可解除后续运，不消耗货）。 */
  function ship(routeId, place, resource, qty, opts) {
    if (!settings().enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const oo = opts || {};
    const rid = clean(routeId, 60), pl = clean(place, 40), res = clean(resource, 40);
    const n = num(qty);
    if (!rid || !pl || !res) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    if (n === null || n <= 0 || (n | 0) !== n) { noteFault('bad-qty'); return { ok: false, reason: 'bad-qty', qty: qty }; }
    const cfg = settings();
    const r = findRoute(rid);
    if (!r) { noteFault('unknown-route'); return { ok: false, reason: 'unknown-route', id: rid }; }
    if (r.status !== 'open') { noteFault('route-blocked'); return { ok: false, reason: 'route-blocked', id: rid, why: r.reason }; }
    const dest = findGoods(pl, res);
    // 目的地尚未登记时可随运建行，但**必须给出基础价**（同 stock 的不变式：无据的价不立）。
    //   不修这一条，新口岸永远进不了第一批货（而第一批货本来就没有历史价可循）。
    const destBase = (num(oo.base) !== null) ? num(oo.base) : declaredBase(res);
    if (!dest && (destBase === null || destBase <= 0)) {
      noteFault('missing-base');
      return { ok: false, reason: 'missing-base', place: pl, resource: res, hint: '目的地首次进货必须给出基础价（或该资源已在当前题材的价目表内）' };
    }
    let out = null;
    WA.store.transact(function (draft) {
      const rr = findRoute(rid, draft);
      if (!rr || rr.status !== 'open') { out = { ok: false, reason: 'route-blocked', id: rid }; return false; }
      const ec0 = openEco(draft, cfg);
      let g = findGoods(pl, res, draft);
      const now = clockNow('economy');
      if (!g) {
        g = { place: pl, resource: res, base: destBase, stock: 0, price: destBase, demand: 0,
          consumed: 0, tickedAt: '', at: now, updatedAt: now };
        ec0.goods.push(g);
      }
      g.stock += n; g.updatedAt = now;
      out = { ok: true, id: rid, resource: res, place: pl, qty: n, cost: rr.cost, stock: g.stock };
    }, 'economy:ship');
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** 读侧：一件事的现场（含「还差什么」与带宽）。纯读，不写盘。 */
  function view(place, resource) {
    const pl = clean(place, 40), res = clean(resource, 40);
    const g = pl && res ? findGoods(pl, res) : null;
    if (!g) return { ok: false, reason: 'unknown-good', place: pl, resource: res };
    const cfg = settings();
    const band = bandOf(g, cfg);
    return { ok: true, place: g.place, resource: g.resource, base: g.base, stock: g.stock,
      price: g.price, demand: g.demand, consumed: g.consumed, tickedAt: g.tickedAt,
      lo: band.lo, hi: band.hi, spreadPct: cfg.spreadPct };
  }
  /** 读侧：某地的货架（纯读）。 */
  function shelf(place) {
    const pl = clean(place, 40);
    const rows = goodsOf().filter(function (g) { return g && clean(g.place, 40) === pl; });
    if (!rows.length) return { ok: false, reason: 'empty', place: pl };
    return { ok: true, place: pl, goods: rows.map(function (g) { return { resource: g.resource, stock: g.stock, price: g.price, base: g.base }; }) };
  }
  /** 读侧：一条商路（纯读）。 */
  function routeView(id) {
    const r = findRoute(id);
    if (!r) return { ok: false, reason: 'unknown-route', id: clean(id, 60) };
    return { ok: true, id: r.id, lane: r.lane, from: r.from, to: r.to, cost: r.cost,
      status: r.status, reason: r.reason };
  }
  function statView() {
    const rows = goodsOf();
    const states = {};
    rows.forEach(function (g) { states[g.resource] = (states[g.resource] || 0) + 1; });
    return { enabled: settings().enabled, goods: rows.length, orders: ordersOf().length,
      routes: routesOf().length, stuck: routesOf().filter(function (r) { return r && r.status !== 'open'; }).length,
      byResource: states };
  }
  /** 注入块：只报「有据可查的价与被推着动的原因」，不编行情叙事。 */
  // v2.582.0：注入面**头截断**名额守卫（同形态第一批 v2.581.0 修的是尾部，这批修头）。
  //   头截断与尾截断的唯一区别是方向：这一头的顺序是**刻意排好的**（谁该先被念），
  //   所以本批不重排、不换判据，只做两件事——
  //     ① 名额读坏时不许把整面静默清空：旧法 `slice(0, NaN)` / `slice(0, 'x')` 得空数组，
  //        注入面就此消失，且一个字都不说（比截多了更坏：截多了还看得见项，清空连项都没了）；
  //     ② 截掉多少条要自证：`stat.block` 留逐面读数（faces）与顶层求和（totals），
  //        块尾写一行「共几条／念几条／另有几条未列出」。
  //   名额只截断、不筛选：`headQuota` 只把坏值拉回合法区间，`pickHead` 只做 `slice(0, q)`。
  const HEAD_FACES = {};
  /** 每轮 buildBlock 开头清账：读数只报**这一轮**的数，不许叠上一轮（life 逐人物累加是轮内需要）。 */
  function headRound() {
    Object.keys(HEAD_FACES).forEach(function (k) { delete HEAD_FACES[k]; });
    stat.block = null;
  }
  function headQuota(cfg, key, max, fallback) {
    const n = Math.floor(Number(cfg && cfg[key]));
    if (!isFinite(n) || n < 1) return Math.min(max, fallback);
    return Math.min(max, Math.max(1, n));
  }
  /** 头截断取用：保持原顺序，只截断不筛选；同面多次调用按条累加（如逐人物取目标）。 */
  function pickHead(list, quota, face) {
    const all = (Array.isArray(list) ? list : []).filter(function (x) { return !!x; });
    const q = (isFinite(quota) && quota >= 1) ? Math.floor(quota) : 1;
    const picked = all.slice(0, q);
    const hidden = Math.max(0, all.length - picked.length);
    const prev = HEAD_FACES[face];
    HEAD_FACES[face] = {
      face: face,
      candidates: (prev ? prev.candidates : 0) + all.length,
      picked: (prev ? prev.picked : 0) + picked.length,
      hidden: (prev ? prev.hidden : 0) + hidden,
      quota: q,
      rounds: (prev ? prev.rounds : 0) + 1,
      mode: (prev && prev.mode === 'head-first') || hidden > 0 ? 'head-first'
        : (all.length ? 'all-fit' : 'empty')
    };
    stat.block = blockOf();
    return picked;
  }
  /** 每次重算成新对象：外部拿到的读数不会被后续面覆盖。 */
  function blockOf() {
    const faces = {};
    let c = 0, p = 0, h = 0, n = 0;
    Object.keys(HEAD_FACES).forEach(function (k) {
      const f = HEAD_FACES[k];
      faces[k] = { candidates: f.candidates, picked: f.picked, hidden: f.hidden,
        quota: f.quota, rounds: f.rounds, mode: f.mode };
      c += f.candidates; p += f.picked; h += f.hidden; n++;
    });
    const base = (stat.block && typeof stat.block === 'object' && !stat.block.totals) ? stat.block : {};
    return Object.assign({}, base, { faces: faces,
      totals: { faces: n, candidates: c, picked: p, hidden: h } });
  }
  /** 块尾自证：念了几条、还剩几条没念，说清楚。未列出不等于没有。 */
  function proofOf() {
    const ks = Object.keys(HEAD_FACES);
    if (!ks.length) return '';
    const parts = ks.map(function (k) {
      const f = HEAD_FACES[k];
      return f.face + ' ' + f.candidates + ' 条中念 ' + f.picked + ' 条'
        + (f.hidden > 0 ? '，另有 ' + f.hidden + ' 条未列出' : '，全部列出');
    });
    return '（本面名额：' + parts.join('；')
      + '。未列出不等于没有——还在登记表上；名额只截断不筛选，不改任何既有事实）';
  }
  function buildBlock() {
    headRound();
    const cfg = settings(); if (!cfg.enabled || !WA.store) return '';
    const rows = pickHead(goodsOf(), headQuota(cfg, 'maxGoods', 48, DEF.maxGoods), '商品');
    if (!rows.length) return '';
    const lines = rows.map(function (g) {
      const band = bandOf(g, cfg);
      return g.place + '：' + g.resource + ' 存 ' + g.stock + '，价 ' + g.price
        + '（基础 ' + g.base + '，许可带 ' + band.lo + '-' + band.hi + '）';
    });
    const stuck = routesOf().filter(function (r) { return r && r.status !== 'open'; });
    if (stuck.length) {
      lines.push('商路受阻：' + stuck.map(function (r) { return r.from + '→' + r.to + '（' + r.reason + '）'; }).join('、')
        + '。受阻不等于断绝，货还在原地，可解除后续运。');
    }
    return '[供需]' + String.fromCharCode(10) + lines.join(String.fromCharCode(10))
      + String.fromCharCode(10) + '价格只能落在上面写明的许可带内；库存不为负，没有回执的交付不算交付。' + String.fromCharCode(10) + proofOf();
  }
  // 只使用既有粮站和商路。运输在消费前完成，两地合计库存不变。
  /**
   * 每日供给结算（v2.657.0 · V44）。
   *
   * ── 它治什么（Ruby 宇宙卡 90 天实测）──────────────────────────
   *   ① **生产与人口脱钩**：商贩补货固定 1~2 单位/天，而 7 口人的日耗是 5~7 单位
   *      ⇒ 任何人口超过约两人的世界，长期必然饥荒。现按**本日口粮**派生补货量。
   *   ② **救济只是表态**：`autoRelief` 只把补货从 1 提到 2，缺粮镇照样饿到 100。
   *      现在它沿同一条守恒链从别的粮站**真搬粮**，且搬多少由**前一日实际缺口**定。
   *   ③ **一次抽干**：运输/救济不设上限，会把供应地抽到 0，之后整片区域永久断粮。
   *      现在两者都以「本日口粮 / 实际缺口」为上限，并保留来源地底仓。
   *
   * ── 顺序（每一步都可复算）──────────────────────────────
   *   运输（补到本日口粮）-> 消费（买粮 / 救济口粮 / 记缺口）-> 压力与救济判定
   *   -> 次日救济调运（上限 = 前一日缺口）-> 商贩按口粮补货 -> 重算价格。
   *   库存守恒：每一笔搬运都是 `-来源 +目的`，没有凭空造粮。
   */
  function dailySupply(d, homes, report) {
    const cfg = settings();
    if (!cfg.enabled) return;
    const food = goodsOf(d).filter(g => g && ['粮食', '粮', '口粮', '食物', 'food'].includes(g.resource));
    const stations = new Map();
    for (const g of food) {
      if (!(g.base > 0 && g.price > 0 && Number.isSafeInteger(g.stock) && g.stock >= 0)) throw Error('粮站数据异常');
      if (!stations.has(g.place)) stations.set(g.place, g);
    }
    const places = new Set(homes.map(h => h.place));
    const closed = new Set((d.region?.places || []).filter(p => p.blocked).map(p => p.name));
    const headcount = new Map();
    for (const h of homes) headcount.set(h.place, (headcount.get(h.place) || 0) + 1);
    /** 本日口粮：每人 1 单位，再加 1 单位周转余量。 */
    const dailyNeed = place => (headcount.get(place) || 0) + 1;
    const transfer = (origin, dest, want) => {
      if (!origin || !dest || origin === dest) return 0;
      const keep = Math.max(0, origin.stock - dailyNeed(origin));
      const count = Math.min(Math.max(0, want), keep);
      if (count <= 0) return 0;
      origin.stock -= count; dest.stock += count;
      return count;
    };
    // ① 商路运输：把缺粮的镇子补到本日口粮（封路两端都挡）。
    for (const r of routesOf(d)) {
      if (r.status !== 'open' || !places.has(r.to) || closed.has(r.from) || closed.has(r.to)) continue;
      const dest = stations.get(r.to);
      if (!dest || dest.stock >= dailyNeed(r.to)) continue;
      const origin = food.filter(g => g.place === r.from && g.resource === dest.resource)[0];
      report.shipped += transfer(origin, dest, dailyNeed(r.to) - dest.stock);
    }
    // ② 消费：买得起就买；救济开启且买不起时领救济口粮（粮仍从本站库存扣）。
    const demand = new Map(), shortage = new Set();
    for (const { person, place } of homes) {
      const g = stations.get(place), bag = person.belongings, strain = person.vitalStrain;
      if (strain.hunger < 35) continue;
      if (bag.provisions > 0) bag.provisions--;
      else if (g && g.stock > 0 && bag.copper >= g.price) {
        g.stock--; g.consumed++; bag.copper = +(bag.copper - g.price).toFixed(2);
      } else {
        if (g) demand.set(g, (demand.get(g) || 0) + 1);
        report.unmet++; shortage.add(place); continue;
      }
      strain.hunger = Math.max(0, strain.hunger - 35); report.meals++;
    }
    // ③ 势力压力：当日缺粮 +2，否则 -1；到 4 自动转成「组织粮食救济」。
    for (const f of d.evolution?.factions || []) {
      if (!places.has(f.scope) || f.status === '瓦解') continue;
      const stress = shortage.has(f.scope);
      f.supplyPressure = Math.max(0, Math.min(30, (f.supplyPressure || 0) + (stress ? 2 : -1)));
      if (f.supplyPressure >= 4 && !f.currentGoal) { f.currentGoal = '组织粮食救济'; f.autoRelief = true; }
      if (!f.supplyPressure && f.autoRelief) {
        if (f.currentGoal === '组织粮食救济') f.currentGoal = '';
        delete f.autoRelief;
      }
    }
    // ④ 次日救济调运：上限 = **今日实际缺口**（不是固定倍数），从别的粮站搬。
    for (const f of d.evolution?.factions || []) {
      if (!f.autoRelief || f.status === '瓦解' || !places.has(f.scope)) continue;
      const dest = stations.get(f.scope);
      if (!dest) continue;
      const gap = (d.__shortage && d.__shortage[f.scope]) || 0;
      if (gap <= 0 || dest.stock >= dailyNeed(f.scope)) continue;
      const origin = food.filter(g => g.place !== f.scope).sort((a, b) => b.stock - a.stock)[0];
      const moved = transfer(origin, dest, Math.min(gap, dailyNeed(f.scope) - dest.stock));
      report.relief = (report.relief || 0) + moved;
    }
    // ⑤ 商贩补货：按本日口粮派生（不再写死 1~2 单位），救济期或高价时多补一件。
    for (const { person, place } of homes) {
      const g = stations.get(place);
      if (!g || closed.has(place)) continue;
      const relief = (d.evolution?.factions || []).some(f => f.scope === place && f.autoRelief && f.currentGoal === '组织粮食救济' && f.status !== '瓦解');
      if (person.occupation === 'vendor' && g.stock < dailyNeed(place)) {
        const units = dailyNeed(place) - g.stock + ((relief || g.price > g.base) ? 1 : 0);
        g.stock += units; report.produced += units;
      }
      // 工钱跟本地粮价走（不低于基价）。粮价许可带的上限是 base×1.3：若工钱按 base 发，
      // 一旦涨价全镇就永久买不起 —— 那不是「穷」，是账本自相矛盾（有价无市）。
      const wage = Math.max(g.base, g.price);
      // 挨饿不停工：把「饿」也算成不能挣钱，会让「饿 -> 没钱 -> 更饿」变成永久锁死，
      // 路通、粮到、价落之后也没人爬得出来（Ruby 90 天场景 B 实测）。代价记在疲劳上，不记在收入上。
      if (person.vitalStrain.weariness <= 90) {
        person.belongings.copper = +(person.belongings.copper + wage).toFixed(2);
        if (person.vitalStrain.hunger >= 95) person.vitalStrain.weariness = Math.min(100, person.vitalStrain.weariness + 10);
      }
    }
    for (const g of food) {
      if (!places.has(g.place) && !report.shipped) continue;
      g.demand = Math.floor(g.demand / 2) + (demand.get(g) || 0);
      g.price = respond(g, cfg);
    }
    d.__shortage = {};
    for (const p of shortage) d.__shortage[p] = (d.__shortage[p] || 0) + 1;
  }
  WA.economy = {
    dailySupply,
    MONEY: MONEY_DEF, RECIPES: RECIPES_DEF, LANES: LANES.slice(),
    // v2.231.0（OPT-8）：当前世界的经济定义（读配方声明；未声明 ⇒ 沿用上面两个旧常量）
    //   消费方：面板（显示货币与配方）、诊断（读数）、供应链（未知配方带出的可选面）
    economySpec: spec, money: money, declaredBase: declaredBase, recipeOf: recipeOf, recipeKeys: recipeKeys,
    /** 只读：某人的钱囊（复用内部 `purseOf`，不另开一张表）。
     *   v2.648.0（OPV37-08）新增：`ui/journal.js` 的「求医」要判「钱够不够」，
     *   而此前经济引擎只对外给货价、不给人的余额 —— 页面只能猜，猜出来的「付得起」比拒收更糟。
     *   口径：只读不改（不调 transact）；没有这个人 ⇒ `unknown-person`（不是「他没钱」）。 */
    /** 收款：从某人钱囊扣 `amount`（只扣够的，不赊账）。
     *   v2.648.0（OPV37-08）新增：`ui/journal.js` 的「求医」要真收诊金 ——
     *   没有收款口就只能「说收了但钱没动」，那比不收更糟（玩家会以为账已经结过）。
     *   口径与 `buy` 同规：先读余额、不足返 `cannot-afford`；成功仅一条回执，不写订单。
     *   为什么不复用 `livelihood.ledgerView().balance`：那是**记账结余**（进 − 出），不是钱囊；
     *   `buy` 扣的是 `people[...].resources`。求医要真扣款，就必须与 `buy` 同一处 ——
     *   两套数不同源，不合并（合并等于替两本账选一个主子，那是另一件事，需单独一轮）。 */
    charge: function (who, amount, note) {
      const name = clean(who, 60);
      const n = num(amount);
      if (!name) { noteFault('missing-who'); return { ok: false, reason: 'missing-who' }; }
      if (n === null || n < 0) { noteFault('bad-amount'); return { ok: false, reason: 'bad-amount', got: amount }; }
      let out = null;
      WA.store.transact(function (draft) {
        const p = personOf(name, draft);
        if (!p) { out = { ok: false, reason: 'unknown-person', who: name }; return false; }
        const pur = (p.resources && typeof p.resources === 'object') ? p.resources : (p.resources = {});
        const unit = money();
        const have = +((pur[unit] || 0)).toFixed(2);
        if (have < n) { out = { ok: false, reason: 'cannot-afford', want: n, have: have }; return false; }
        pur[unit] = +(have - n).toFixed(2);
        out = { ok: true, who: name, paid: n, left: pur[unit], unit: unit, note: String(note || '') };
        return true;
      }, 'economy:charge');
      return out || { ok: false, reason: 'store-unavailable' };
    },
    purse: function (who) {
      const name = clean(who, 60);
      if (!name) return { ok: false, reason: 'missing-who' };
      const p = personOf(name);
      if (!p) return { ok: false, reason: 'unknown-person', who: name };
      const res = (p.resources && typeof p.resources === 'object') ? p.resources : {};
      const unit = money();
      return { ok: true, who: name, unit: unit, amount: Number(res[unit] || 0), all: Object.assign({}, res) };
    },
    getSettings: settings, setSettings: function (patch) { return saveSettings(Object.assign(settings(), patch || {})); },
    stock: stock, price: price, buy: buy, craft: craft, tick: tick,
    route: route, markRoute: markRoute, ship: ship,
    simulateTradeShock: simulateTradeShock,
    view: view, shelf: shelf, routeView: routeView, statView: statView, buildBlock: buildBlock,
    bandOf: function (place, resource) {
      const g = findGoods(place, resource);
      return g ? bandOf(g, settings()) : null;
    },
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/economy.js', { kind: 'engine', ver: '2.119.0' });
})();
