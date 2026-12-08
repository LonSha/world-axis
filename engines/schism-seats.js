/**
 * WorldAxis engines/schism-seats.js (v2.647.0) — EXV37-04 分裂后席位再分配
 *
 * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
 *   `engines/faction-schism.js`（v2.316.0）的整面导出只有一条
 *   `triggerSchism(...)` —— 它判「这一派会不会裂」，产出一个裂缝结论就结束。
 *   实测 `grep -n 'seat\|席位\|stock\|库存' engines/faction-schism.js` 零命中：
 *   **裂完两派属性一样**，席位、库存、人手归谁一个字都不判。
 *   后果三条：
 *     ① 裂开只是「多了一个名字」——两派实力相同，等于同一个人被复制了一份；
 *     ② 席位数没有守恒：没有「原 10 席，裂完 6+3 还有 1 席去哪了」这回事；
 *     ③ 没有回头路：合派这件事在库里不存在，只有裂没有合。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `split({faction, why, seats, stock, keep:{who, members}, split:{who, members}})`
 *   按**三源权重**分：每名成员的权重 = `威望×2 + 血缘 + 地域`，派权重 = 成员之和；
 *   席位与库存各按权重比例分配、**守恒**（两派之和恒等于原数，余数给权重高的一方，
 *   平局给原派）。零权重的一派得 0 席（**绝不出现负席**，也不凭空补 1 席）。
 *   `rejoin({faction})` 反向合并：席位与库存相加回原表，状态记 `rejoined`，留痕。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   ① **不改** `faction-schism` 的任何读数：本模块不读它的裂缝结论，只按调用方给的
 *      成员与席位算账——「裂不裂」与「裂完怎么分」是两件事，两份实现。
 *   ② **成员不许同时在两派**（`bad-branches`）：同一个人被分到两边，权重会被算两次，
 *      守恒会假性成立而人数是错的。
 *   ③ **不可重裂**（`already-split`）：同一派已经有账就不再分，否则席位会二次切分。
 *   ④ 分配是**确定性**的：同样的入参永远同样的席位，不掷骰、不取随机。
 *   ⑤ 拒收码只用 disabled / missing-fields / bad-seats / bad-stock / bad-branches /
 *      already-split / missing / already-rejoined / store-unavailable。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return null; } };
  const LS_KEY = 'worldaxis_schism_seats_settings_v1';
  const DEF = { enabled: true, maxFactions: 120 };
  const __REG = { key: LS_KEY, def: DEF, module: 'schismSeats', bounds: { maxFactions: [8, 200] } };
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
  function factionLimit() { return Math.max(8, Math.min(CAP, Math.floor(Number(settings().maxFactions) || DEF.maxFactions))); }
  /** 三源权重：威望最重（×2），血缘与地域各 ×1。系数写死在库里，锁里逐字复算。 */
  const W_PRESTIGE = 2, W_KIN = 1, W_REGION = 1;
  const stat = { splits: 0, rejoins: 0, blocked: 0, lastReason: '', faults: {} };
  function noteFault(reason) { stat.faults[reason] = (stat.faults[reason] || 0) + 1; stat.blocked++; }
  function clean(v, max) { return (WA.inputGuard && WA.inputGuard.text) ? WA.inputGuard.text(v, max || 40) : String(v == null ? '' : v).slice(0, max || 40); }
  function intOf(v) { return (typeof v === 'number' && isFinite(v) && Math.floor(v) === v) ? v : null; }
  function state() { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }
  function items() {
    const m = state().schismSeats;
    return (m && m.items && typeof m.items === 'object' && !Array.isArray(m.items)) ? m.items : {};
  }
  /** 一条成员的权重。三源为负按 0 算（负威望不是「欠席位」，是坏数据）。 */
  function weightOf(mem) {
    const p = Math.max(0, intOf(mem && mem.prestige) || 0);
    const k = Math.max(0, intOf(mem && mem.kin) || 0);
    const r = Math.max(0, intOf(mem && mem.region) || 0);
    return p * W_PRESTIGE + k * W_KIN + r * W_REGION;
  }
  function sumWeight(members) {
    let s = 0;
    for (let i = 0; i < members.length; i++) s += weightOf(members[i]);
    return s;
  }
  /**
   * 守恒分配：返回 `[给 keep 的数, 给 split 的数]`，两者之和**恒等于** total。
   *   余数规则：给权重高的一方；平局给 keep（原派）——「谁也没更占理时，先动的是新人」。
   *   双零权重：全给 keep 并记 zeroWeight（席位不能凭空消失，也不能给一个没人撑的派）。
   */
  function allocate(total, wk, ws) {
    if (total <= 0) return [0, 0];
    const sum = wk + ws;
    if (sum <= 0) return [total, 0];
    let a = Math.floor(total * wk / sum);
    let b = Math.floor(total * ws / sum);
    const rem = total - a - b;
    if (rem > 0) { if (ws > wk) b += rem; else a += rem; }
    return [a, b];
  }
  function memberNames(side) { return ((side && side.members) || []).map(function (m) { return clean(m && m.who, 40); }).filter(Boolean); }

  /** 分裂并分席。写口：`WA.store.transact` 内改档。 */
  function split(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const faction = clean(s.faction, 40);
      const why = clean(s.why, 80);
      if (!faction || !why) { out = { ok: false, reason: 'missing-fields' }; noteFault('missing-fields'); return false; }
      const seats = intOf(s.seats);
      if (seats == null || seats < 0) { out = { ok: false, reason: 'bad-seats' }; noteFault('bad-seats'); return false; }
      const stock = (s.stock == null) ? 0 : intOf(s.stock);
      if (stock == null || stock < 0) { out = { ok: false, reason: 'bad-stock' }; noteFault('bad-stock'); return false; }
      const keep = { who: clean(s.keep && s.keep.who, 40), members: (s.keep && Array.isArray(s.keep.members)) ? s.keep.members : [] };
      const sp = { who: clean(s.split && s.split.who, 40), members: (s.split && Array.isArray(s.split.members)) ? s.split.members : [] };
      if (!keep.who || !sp.who || !keep.members.length || !sp.members.length) {
        out = { ok: false, reason: 'missing-fields' }; noteFault('missing-fields'); return false;
      }
      const kn = memberNames(keep), sn = memberNames(sp);
      if (!kn.length || !sn.length) { out = { ok: false, reason: 'bad-branches' }; noteFault('bad-branches'); return false; }
      const both = kn.filter(function (n) { return sn.indexOf(n) >= 0; });
      if (both.length) { out = { ok: false, reason: 'bad-branches', overlap: both }; noteFault('bad-branches'); return false; }
      draft.schismSeats = draft.schismSeats && typeof draft.schismSeats === 'object' && !Array.isArray(draft.schismSeats) ? draft.schismSeats : { items: {} };
      const box = draft.schismSeats;
      box.items = (box.items && typeof box.items === 'object' && !Array.isArray(box.items)) ? box.items : {};
      if (Object.prototype.hasOwnProperty.call(box.items, faction)) { out = { ok: false, reason: 'already-split' }; noteFault('already-split'); return false; }
      const wk = sumWeight(keep.members), ws = sumWeight(sp.members);
      const seatPair = allocate(seats, wk, ws);
      const stockPair = allocate(stock, wk, ws);
      const at = clockNow('schismSeats');
      const row = {
        id: faction, faction: faction, why: why, at: at,
        sects: { keep: keep.who, split: sp.who },
        weight: { keep: wk, split: ws },
        seats: { keep: seatPair[0], split: seatPair[1], total: seats },
        stock: { keep: stockPair[0], split: stockPair[1], total: stock },
        heads: { keep: kn.length, split: sn.length },
        state: 'split',
        zeroWeight: (wk + ws <= 0),
        history: [{ kind: 'split', at: at, why: why, seats: { keep: seatPair[0], split: seatPair[1] } }],
      };
      box.items[faction] = row;
      const keys = Object.keys(box.items);
      const limit = factionLimit();
      if (keys.length > limit) {
        if (WA.evict && typeof WA.evict.object === 'function') WA.evict.object(box.items, 'schismSeats.items', keys, limit);
        else keys.slice(0, keys.length - limit).forEach(function (key) { delete box.items[key]; });
      }
      out = { ok: true, faction: faction, seats: Object.assign({}, row.seats), stock: Object.assign({}, row.stock), weight: Object.assign({}, row.weight), zeroWeight: row.zeroWeight };
    }, 'schismSeats:split');
    if (out && out.ok) { stat.splits++; stat.lastReason = 'split'; }
    return out || { ok: false, reason: 'store-unavailable' };
  }

  /** 合派：席位与库存相加回原数（守恒的反向写法）。 */
  function rejoin(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const faction = clean(s.faction, 40);
      if (!faction) { out = { ok: false, reason: 'missing-fields' }; noteFault('missing-fields'); return false; }
      const box = (draft.schismSeats && draft.schismSeats.items) || null;
      const row = box ? box[faction] : null;
      if (!row) { out = { ok: false, reason: 'missing', faction: faction }; noteFault('missing'); return false; }
      if (row.state === 'rejoined') { out = { ok: false, reason: 'already-rejoined' }; noteFault('already-rejoined'); return false; }
      const seats = (row.seats.keep || 0) + (row.seats.split || 0);
      const stock = (row.stock.keep || 0) + (row.stock.split || 0);
      row.seats = { keep: seats, split: 0, total: seats };
      row.stock = { keep: stock, split: 0, total: stock };
      row.state = 'rejoined';
      (row.history = Array.isArray(row.history) ? row.history : []).push({ kind: 'rejoin', at: clockNow('schismSeats'), seats: seats });
      out = { ok: true, faction: faction, seats: Object.assign({}, row.seats), stock: Object.assign({}, row.stock), state: row.state };
    }, 'schismSeats:rejoin');
    if (out && out.ok) { stat.rejoins++; stat.lastReason = 'rejoin'; }
    return out || { ok: false, reason: 'store-unavailable' };
  }

  /** 读：给 id 就一条，不给就全表（**不再另开 view 面**：一个读口只有一个形状）。 */
  function read(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    const box = items();
    if (!settings().enabled) return { ok: true, reason: 'disabled', rows: [] };
    const id = clean(s.id, 40);
    if (id) {
      const row = box[id];
      if (!row) { noteFault('missing'); return { ok: false, reason: 'missing', id: id }; }
      return { ok: true, row: JSON.parse(JSON.stringify(row)) };
    }
    const rows = Object.keys(box).map(function (k) {
      const r = box[k];
      return { id: k, faction: r.faction, sects: Object.assign({}, r.sects), state: r.state,
        seats: Object.assign({}, r.seats), stock: Object.assign({}, r.stock), heads: Object.assign({}, r.heads), at: r.at };
    });
    return { ok: true, count: rows.length, rows: rows, split: rows.filter(function (r) { return r.state === 'split'; }).length };
  }
  function statView() { return Object.assign({ factions: Object.keys(items()).length, cap: factionLimit(), conserve: true }, stat, { faults: Object.assign({}, stat.faults) }); }
  WA.schismSeats = {
    W_PRESTIGE: W_PRESTIGE, W_KIN: W_KIN, W_REGION: W_REGION,
    split: split, rejoin: rejoin, read: read, stat: statView,
    setSettings: saveSettings, getSettings: settings
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/schism-seats.js', { kind: 'engine', ver: '2.647.0' });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/schism-seats 已加载（2.647.0）');
})();