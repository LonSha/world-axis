/**
 * WorldAxis engines/pursuit-chain.js (v2.647.0) — EXV37-06 追查链
 *
 * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
 *   库里有三台各管一段：`covert-espionage`（暗面行动）、`contraband`（违禁品）、
 *   `warrant`（通缉台账）。**三者之间没有那条「线索 → 收网」的链**：
 *   实测 `grep -rn '线索\|clue\|investigate' engines/covert-espionage.js engines/contraband.js` 零命中，
 *   而 `warrant.report(...)` 的调用方全是人手动报罪——**玩家做了暗事，官府不会查**。
 *   后果三条：
 *     ① 目击者存在与否对后续没有任何影响：看过等于没看过；
 *     ② 线索不会「越查越实」：没有等级，只有一团模糊的定性；
 *     ③ 收网不是行为，只是一个可以被随时 `report` 的一句台词。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `witness({chain, who, place, clue, level})` 落一条线索（等级 1～3，默认 1）；
 *   链上的「线索总量」= 各条等级之和，**达 NET_AT=5 才能收网**。
 *   `investigate({chain, clue})` 把某条线索升一级（封顶 3 级，表外拒收）。
 *   `net({chain, place})`：未达阈值 ⇒ `not-ready`（带 `total`/`need` 两个数，不静默）；
 *   达阈值 ⇒ 标记 `netted`，并**真的去 `warrant.report(...)` 记一桩**（不是只在本模块记一句话）。
 *   `cover({chain, clue, pay:{money}})`：玩家花钱消一条线索（每级 10），钱不够整笔拒收。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   ① **无线索必不收网**：`total=0 < 5` 一律 `not-ready`——「没人看见」就是「查不到」。
 *   ② **收网必留证**：`warrant` 引擎缺席时如实记 `{ ok:false, reason:'warrant-absent' }`，
 *      不假装报过罪（静默成功比失败更坏）。
 *   ③ 已收网的链不许再加线索、不许再消线索（`already-netted`）：收网是终态。
 *   ④ 线索等级只有 1～3（`bad-level`），升级到 3 再升回 `maxed`（不许无限攒）。
 *   ⑤ 拒收码只用 disabled / missing-fields / bad-level / bad-pay / missing / not-found /
 *      maxed / not-ready / already-netted / cost-short / store-unavailable。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return null; } };
  const LS_KEY = 'worldaxis_pursuit_chain_settings_v1';
  const DEF = { enabled: true, maxChains: 120 };
  const __REG = { key: LS_KEY, def: DEF, module: 'pursuitChain', bounds: { maxChains: [8, 400] } };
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
  const NET_AT = 5;       // 线索总量达到 5 才收网（等级 1+1+1+1+1 或 3+2 都算）
  const MAX_LEVEL = 3;    // 单条线索封顶 3 级
  const COVER_UNIT = 10;  // 消一级线索的代价（钱）
  const stat = { clues: 0, nets: 0, covers: 0, blocked: 0, lastReason: '', faults: {} };
  function noteFault(reason) { stat.faults[reason] = (stat.faults[reason] || 0) + 1; stat.blocked++; }
  function clean(v, max) { return (WA.inputGuard && WA.inputGuard.text) ? WA.inputGuard.text(v, max || 40) : String(v == null ? '' : v).slice(0, max || 40); }
  function intOf(v) { return (typeof v === 'number' && isFinite(v) && Math.floor(v) === v) ? v : null; }
  function state() { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }
  function items() {
    const m = state().pursuitChain;
    return (m && m.items && typeof m.items === 'object' && !Array.isArray(m.items)) ? m.items : {};
  }
  /** 线索总量：各条 `level` 之和。这是「查得多实」的唯一口径（不是条数）。 */
  function totalOf(clues) {
    let t = 0;
    for (let i = 0; i < (clues || []).length; i++) t += (clues[i] && clues[i].level) || 0;
    return t;
  }
  function boxOf(draft) {
    draft.pursuitChain = draft.pursuitChain && typeof draft.pursuitChain === 'object' && !Array.isArray(draft.pursuitChain) ? draft.pursuitChain : { items: {} };
    draft.pursuitChain.items = (draft.pursuitChain.items && typeof draft.pursuitChain.items === 'object' && !Array.isArray(draft.pursuitChain.items)) ? draft.pursuitChain.items : {};
    return draft.pursuitChain.items;
  }

  /** 落一条线索。链不存在就建（「第一次有人看见」就是建链）。 */
  function witness(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const chain = clean(s.chain, 40), who = clean(s.who, 40), clue = clean(s.clue, 60);
      if (!chain || !who || !clue) { out = { ok: false, reason: 'missing-fields' }; noteFault('missing-fields'); return false; }
      const level = (s.level == null) ? 1 : intOf(s.level);
      if (level == null || level < 1 || level > MAX_LEVEL) { out = { ok: false, reason: 'bad-level', got: s.level }; noteFault('bad-level'); return false; }
      const box = boxOf(draft);
      const row = box[chain];
      if (row && row.status === 'netted') { out = { ok: false, reason: 'already-netted', chain: chain }; noteFault('already-netted'); return false; }
      const place = clean(s.place, 40) || (row && row.place) || null;
      const at = clockNow('pursuitChain');
      if (!row) {
        box[chain] = { id: chain, chain: chain, who: who, place: place, clues: [], total: 0,
          status: 'following', warrant: null, at: at, history: [] };
      }
      const cur = box[chain];
      if (!cur.place && place) cur.place = place;
      cur.clues = Array.isArray(cur.clues) ? cur.clues : [];
      cur.clues.push({ clue: clue, level: level, at: at });
      cur.total = totalOf(cur.clues);
      cur.history.push({ kind: 'witness', at: at, clue: clue, level: level });
      const keys = Object.keys(box);
      if (keys.length > CAP && WA.evict) WA.evict.object(box, 'pursuitChain.items', keys, CAP);
      out = { ok: true, chain: chain, total: cur.total, need: NET_AT, clues: cur.clues.length };
    }, 'pursuitChain:witness');
    if (out && out.ok) { stat.clues++; stat.lastReason = 'witness'; }
    return out || { ok: false, reason: 'store-unavailable' };
  }

  /** 把某条线索查实一级（封顶 3）。 */
  function investigate(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const chain = clean(s.chain, 40), clue = clean(s.clue, 60);
      if (!chain || !clue) { out = { ok: false, reason: 'missing-fields' }; noteFault('missing-fields'); return false; }
      const box = (draft.pursuitChain && draft.pursuitChain.items) || null;
      const row = box ? box[chain] : null;
      if (!row) { out = { ok: false, reason: 'missing', chain: chain }; noteFault('missing'); return false; }
      if (row.status === 'netted') { out = { ok: false, reason: 'already-netted' }; noteFault('already-netted'); return false; }
      const hit = (row.clues || []).filter(function (c) { return c && c.clue === clue; })[0];
      if (!hit) { out = { ok: false, reason: 'not-found', clue: clue }; noteFault('not-found'); return false; }
      if (hit.level >= MAX_LEVEL) { out = { ok: false, reason: 'maxed', clue: clue, level: hit.level }; noteFault('maxed'); return false; }
      hit.level += 1;
      row.total = totalOf(row.clues);
      row.history.push({ kind: 'investigate', at: clockNow('pursuitChain'), clue: clue, level: hit.level });
      out = { ok: true, chain: chain, clue: clue, level: hit.level, total: row.total, need: NET_AT };
    }, 'pursuitChain:investigate');
    return out || { ok: false, reason: 'store-unavailable' };
  }

  /**
   * 收网。两段事务是刻意的：先在**本模块的账**上把链标成 `netted`（这一步自成一体、
   * 失败即整笔回滚），提交后再调 `warrant.report(...)` 记公罪，最后把回执写回行里。
   * 若写在同一个事务里，`warrant` 自己也会 `WA.store.transact` ⇒ 嵌套事务（本仓禁止）。
   */
  function net(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null, who = null, place = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const chain = clean(s.chain, 40);
      if (!chain) { out = { ok: false, reason: 'missing-fields' }; noteFault('missing-fields'); return false; }
      const box = (draft.pursuitChain && draft.pursuitChain.items) || null;
      const row = box ? box[chain] : null;
      if (!row) { out = { ok: false, reason: 'missing', chain: chain }; noteFault('missing'); return false; }
      if (row.status === 'netted') { out = { ok: false, reason: 'already-netted', chain: chain }; noteFault('already-netted'); return false; }
      const total = totalOf(row.clues);
      row.total = total;
      if (total < NET_AT) { out = { ok: false, reason: 'not-ready', chain: chain, total: total, need: NET_AT }; noteFault('not-ready'); return false; }
      row.status = 'netted';
      row.nettedAt = clockNow('pursuitChain');
      row.warrant = { ok: null, reason: 'pending' };
      row.history.push({ kind: 'net', at: row.nettedAt, total: total });
      who = row.who;
      place = clean(s.place, 40) || row.place || '城中';
      out = { ok: true, chain: chain, total: total, who: who, place: place };
    }, 'pursuitChain:net');
    if (!out || !out.ok) return out || { ok: false, reason: 'store-unavailable' };
    stat.nets++; stat.lastReason = 'net';
    // 第二段：真的去记公罪（缺席就如实记 absent，不假装成功）
    let rec = { ok: false, reason: 'warrant-absent' };
    if (WA.warrant && typeof WA.warrant.report === 'function') {
      try { rec = WA.warrant.report(who, 'moderate', '收网·' + out.chain, place) || rec; }
      catch (e) { rec = { ok: false, reason: 'warrant-threw' }; }
    }
    WA.store.transact(function (draft) {
      const box = (draft.pursuitChain && draft.pursuitChain.items) || null;
      const row = box ? box[out.chain] : null;
      if (!row) return false;
      row.warrant = { ok: !!(rec && rec.ok), reason: (rec && rec.reason) || (rec && rec.ok ? 'reported' : 'unknown'),
        status: (rec && rec.status) || null, at: clockNow('pursuitChain') };
      return true;
    }, 'pursuitChain:net:receipt');
    out.warrant = { ok: !!(rec && rec.ok), reason: (rec && rec.reason) || 'unknown' };
    return out;
  }

  /** 打点消线索：每级 10 钱，钱不够整笔拒收（不许「消一半」）。 */
  function cover(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const chain = clean(s.chain, 40), clue = clean(s.clue, 60);
      if (!chain || !clue) { out = { ok: false, reason: 'missing-fields' }; noteFault('missing-fields'); return false; }
      const pay = (s.pay && typeof s.pay === 'object') ? s.pay : {};
      const money = intOf(pay.money);
      if (money == null || money < 0) { out = { ok: false, reason: 'bad-pay' }; noteFault('bad-pay'); return false; }
      const box = (draft.pursuitChain && draft.pursuitChain.items) || null;
      const row = box ? box[chain] : null;
      if (!row) { out = { ok: false, reason: 'missing', chain: chain }; noteFault('missing'); return false; }
      if (row.status === 'netted') { out = { ok: false, reason: 'already-netted' }; noteFault('already-netted'); return false; }
      const idx = (row.clues || []).findIndex(function (c) { return c && c.clue === clue; });
      if (idx < 0) { out = { ok: false, reason: 'not-found', clue: clue }; noteFault('not-found'); return false; }
      const hit = row.clues[idx];
      const need = (hit.level || 1) * COVER_UNIT;
      if (money < need) { out = { ok: false, reason: 'cost-short', need: need, got: money }; noteFault('cost-short'); return false; }
      hit.level -= 1;
      if (hit.level <= 0) row.clues.splice(idx, 1);
      row.total = totalOf(row.clues);
      row.history.push({ kind: 'cover', at: clockNow('pursuitChain'), clue: clue, spent: need, left: row.clues.length });
      out = { ok: true, chain: chain, clue: clue, spent: need, left: row.clues.length, total: row.total };
    }, 'pursuitChain:cover');
    if (out && out.ok) { stat.covers++; stat.lastReason = 'cover'; }
    return out || { ok: false, reason: 'store-unavailable' };
  }

  /** 读：给 chain 就一条，不给就全表。 */
  function read(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    if (!settings().enabled) return { ok: true, reason: 'disabled', rows: [] };
    const box = items();
    const chain = clean(s.chain, 40);
    if (chain) {
      const row = box[chain];
      if (!row) { noteFault('missing'); return { ok: false, reason: 'missing', chain: chain }; }
      return { ok: true, chain: chain, who: row.who, place: row.place, status: row.status,
        total: row.total || totalOf(row.clues), need: NET_AT,
        clues: (row.clues || []).map(function (c) { return { clue: c.clue, level: c.level, at: c.at }; }),
        warrant: row.warrant ? Object.assign({}, row.warrant) : null };
    }
    const rows = Object.keys(box).map(function (k) {
      const r = box[k];
      return { chain: k, who: r.who, place: r.place, status: r.status,
        total: r.total || totalOf(r.clues), need: NET_AT, clues: (r.clues || []).length,
        warrant: r.warrant ? Object.assign({}, r.warrant) : null };
    });
    return { ok: true, count: rows.length, rows: rows,
      netted: rows.filter(function (r) { return r.status === 'netted'; }).length };
  }
  function statView() { return Object.assign({ chains: Object.keys(items()).length, cap: CAP,
    netAt: NET_AT, maxLevel: MAX_LEVEL, coverUnit: COVER_UNIT }, stat, { faults: Object.assign({}, stat.faults) }); }
  WA.pursuitChain = {
    NET_AT: NET_AT, MAX_LEVEL: MAX_LEVEL, COVER_UNIT: COVER_UNIT,
    witness: witness, investigate: investigate, net: net, cover: cover,
    read: read, stat: statView, setSettings: saveSettings, getSettings: settings
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/pursuit-chain.js', { kind: 'engine', ver: '2.647.0' });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/pursuit-chain 已加载（2.647.0）');
})();