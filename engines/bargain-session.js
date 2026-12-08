/**
 * WorldAxis engines/bargain-session.js (v2.647.0) — EXV37-07 讨价还价会话
 *
 * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
 *   `engines/price-voice.js` 会按供需/熟客/急用给出**一个价**（`quote()` 一条直线），
 *   `engines/stall.js` 会按摊位的买价卖价直接成交 —— 两者都是「一口价」：
 *   玩家出价、卖主还价、来回几轮、谈崩翻脸，**这条路一步都不存在**。
 *   实测：`grep -rn 'offer\|counter\|bargain' engines/price-voice.js engines/stall.js` 零命中。
 *   后果三条：
 *     ① 玩家的「讲价」只能变成一句台词，世界不认；
 *     ② 卖主的耐心不存在，压价到多低都一样卖；
 *     ③ 谈崩不留痕，翻脸不进入任何关系账。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `open({item, seller, ask, cost, patience})` 开一场会话（ask=标价 / cost=卖主底线）；
 *   `offer({id, n})` 玩家出价：n ≥ 标价 ⇒ 按标价成交（不许多收）；
 *   n < 标价 ⇒ 卖主**必**还价（低于成本时还到成本，否则还到差价中位），耐心 −1；
 *   耐心归零 ⇒ 谈崩（`state='broke'`），并在提交后往 `playerGrudge` 记一笔。
 *   `counter({id, n})` 玩家回应卖主的还价（n 缺省 = 接受当前还价）；
 *   `settle({id})` 按当前待定价成交，**一律夹到 [cost, ask]**（越界会带 `clamped` 回执）。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   ① **成交价不许出界**：所有成交都走 `closeAt()`，`price = min(ask, max(cost, 价))`；
 *      越界被夹时回执带 `clamped: true`，不静默改价。
 *   ② **不许一口成交到亏本**：出价低于 `cost` 时不会成交，只会还价到 `cost`。
 *   ③ **谈崩是终态**：`broke` 之后 `offer/counter/settle` 一律 `not-open`。
 *   ④ 拒收码只用 disabled / missing-fields / bad-price / bad-offer / already-open /
 *      missing / not-open / no-pending / store-unavailable。
 *   ⑤ 不掷骰、不读时钟做决策（`at` 只做留痕）；卖主还价是**算出来的**，不是随机的。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return null; } };
  const LS_KEY = 'worldaxis_bargain_session_settings_v1';
  const DEF = { enabled: true, maxSessions: 120, defaultPatience: 3 };
  const __REG = { key: LS_KEY, def: DEF, module: 'bargainSession', bounds: { maxSessions: [8, 400], defaultPatience: [1, 6] } };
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
  const CAP = 200;            // 与 __BOUNDED_CAPS / evict.SITES 同数
  const stat = { opened: 0, offers: 0, settled: 0, broke: 0, blocked: 0, lastReason: '', faults: {} };
  function noteFault(reason) { stat.faults[reason] = (stat.faults[reason] || 0) + 1; stat.blocked++; }
  function clean(v, max) { return (WA.inputGuard && WA.inputGuard.text) ? WA.inputGuard.text(v, max || 40) : String(v == null ? '' : v).slice(0, max || 40); }
  function intOf(v) { return (typeof v === 'number' && isFinite(v) && Math.floor(v) === v) ? v : null; }
  function numOf(v) { const n = Number(v); return (isFinite(n) && n >= 0) ? n : null; }
  function round2(v) { return Math.round(Number(v) * 100) / 100; }
  function state() { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }
  function items() {
    const m = state().bargainSession;
    return (m && m.items && typeof m.items === 'object' && !Array.isArray(m.items)) ? m.items : {};
  }
  function boxOf(draft) {
    draft.bargainSession = draft.bargainSession && typeof draft.bargainSession === 'object' && !Array.isArray(draft.bargainSession) ? draft.bargainSession : { items: {} };
    draft.bargainSession.items = (draft.bargainSession.items && typeof draft.bargainSession.items === 'object' && !Array.isArray(draft.bargainSession.items)) ? draft.bargainSession.items : {};
    return draft.bargainSession.items;
  }
  /**
   * 成交的唯一出口：把价**夹进** [cost, ask]。
   * 这是「成交价必落在 [成本, 标价] 内」这条验收的执行点 —— 不在这里夹，
   * 任何一条别的路径（settle / counter / 将来的入口）都会漏出去一个越界价。
   */
  function closeAt(row, price) {
    const raw = round2(price);
    const price2 = round2(Math.min(row.ask, Math.max(row.cost, raw)));
    row.state = 'settled';
    row.price = price2;
    row.pending = null;
    row.clamped = price2 !== raw;
    row.atSettled = clockNow('bargainSession');
    row.history.push({ kind: 'settle', at: row.atSettled, price: price2, raw: raw, clamped: row.clamped });
    stat.settled++;
    return {
      ok: true, id: row.id, verdict: 'settled', item: row.item, seller: row.seller,
      price: price2, clamped: row.clamped, raw: row.clamped ? raw : null,
      cost: row.cost, ask: row.ask, round: row.round
    };
  }
  function viewOf(row) {
    return {
      id: row.id, item: row.item, seller: row.seller, ask: row.ask, cost: row.cost,
      patience: row.patience, round: row.round, state: row.state,
      pending: row.pending, price: row.price == null ? null : row.price,
      clamped: row.clamped === true, lastOffer: row.lastOffer == null ? null : row.lastOffer,
      grudge: row.grudge || null
    };
  }
  /** 开一场会话。同一 item+seller 未结清时不许再开（否则两个价同时活着）。 */
  function open(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const item = clean(s.item, 40), seller = clean(s.seller, 40);
      if (!item || !seller) { out = { ok: false, reason: 'missing-fields' }; noteFault('missing-fields'); return false; }
      const ask = numOf(s.ask), cost = numOf(s.cost == null ? 0 : s.cost);
      if (ask == null || cost == null || ask <= 0) { out = { ok: false, reason: 'bad-price', ask: s.ask, cost: s.cost }; noteFault('bad-price'); return false; }
      if (ask < cost) { out = { ok: false, reason: 'bad-price', why: 'ask<cost', ask: ask, cost: cost }; noteFault('bad-price'); return false; }
      const box = boxOf(draft);
      const id = item + '·' + seller;
      const old = box[id];
      if (old && old.state === 'open') { out = { ok: false, reason: 'session-already-open', id: id }; noteFault('session-already-open'); return false; }
      const p = intOf(s.patience == null ? settings().defaultPatience : s.patience);
      if (p == null || p < 1 || p > 6) { out = { ok: false, reason: 'missing-fields', field: 'patience', got: s.patience }; noteFault('missing-fields'); return false; }
      const at = clockNow('bargainSession');
      box[id] = {
        id: id, item: item, seller: seller, ask: round2(ask), cost: round2(cost),
        patience: p, patience0: p, round: 0, state: 'open', pending: null, price: null,
        lastOffer: null, clamped: false, grudge: null, at: at, atSettled: null,
        history: [{ kind: 'open', at: at, ask: round2(ask), cost: round2(cost) }]
      };
      const keys = Object.keys(box);
      if (keys.length > CAP && WA.evict) WA.evict.object(box, 'bargainSession.items', keys, CAP);
      out = { ok: true, id: id, item: item, seller: seller, ask: round2(ask), cost: round2(cost), patience: p };
    }, 'bargainSession:open');
    if (out && out.ok) { stat.opened++; stat.lastReason = 'open'; }
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** 一回合：n 是这一口的出价。所有「还价 / 谈崩 / 成交」的判定都在这一个函数里。 */
  function _round(row, n) {
    row.round += 1;
    row.lastOffer = round2(n);
    row.history.push({ kind: 'offer', at: clockNow('bargainSession'), n: round2(n), round: row.round });
    if (n >= row.ask) {
      // 出价已经高过标价 ⇒ 按标价成交（不许多收）。这里**不自己夹**：
      //   一律交给 closeAt 去夹，这样 `clamped` 才有观测点（夹了就是夹了，
      //   否则「出 200 买标价 80 的东西」这件事在回执里看不见）。
      return closeAt(row, n);
    }
    row.patience -= 1;
    if (row.patience <= 0) {
      row.state = 'broke';
      row.pending = null;
      row.atBroke = clockNow('bargainSession');
      row.history.push({ kind: 'broke', at: row.atBroke, n: round2(n), round: row.round });
      stat.broke++;
      return { ok: true, id: row.id, verdict: 'broke', item: row.item, seller: row.seller, round: row.round, patience: 0 };
    }
    // 卖主还价：低于成本的出价只会被还到成本（不许亏本成交）；否则还到差价中位
    const why = n < row.cost ? 'below-cost' : 'split';
    const counter = n < row.cost ? row.cost : round2(Math.min(row.ask, Math.max(row.cost, (n + row.ask) / 2)));
    row.pending = counter;
    row.history.push({ kind: 'counter', at: clockNow('bargainSession'), counter: counter, why: why, round: row.round });
    return {
      ok: true, id: row.id, verdict: 'countered', item: row.item, seller: row.seller,
      offer: round2(n), counter: counter, why: why, patience: row.patience, round: row.round
    };
  }
  /** 谈崩留痕：两段（本账已提交，再写别人家的账），缺席如实记 absent。 */
  function noteGrudge(b) {
    const text = '为「' + b.item + '」压到 ' + b.n + '，和' + b.seller + '谈崩了（第 ' + b.round + ' 轮）';
    let rec = { ok: false, reason: 'grudge-absent' };
    if (WA.playerGrudge && typeof WA.playerGrudge.add === 'function') {
      try { rec = WA.playerGrudge.add({ text: text }) || rec; }
      catch (e) { rec = { ok: false, reason: 'grudge-threw' }; }
    }
    WA.store.transact(function (draft) {
      const box = (draft.bargainSession && draft.bargainSession.items) || null;
      const row = box ? box[b.item + '·' + b.seller] : null;
      if (!row) return false;
      row.grudge = { ok: !!(rec && rec.ok), reason: (rec && rec.reason) || (rec && rec.ok ? 'recorded' : 'unknown'), id: (rec && rec.id) || null, text: text };
      return true;
    }, 'bargainSession:grudge');
    return { ok: !!(rec && rec.ok), reason: (rec && rec.reason) || 'unknown', text: text };
  }
  /** 玩家出价。 */
  function offer(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null, broke = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const id = clean(s.id, 80);
      if (!id) { out = { ok: false, reason: 'missing-fields', field: 'id' }; noteFault('missing-fields'); return false; }
      const box = (draft.bargainSession && draft.bargainSession.items) || null;
      const row = box ? box[id] : null;
      if (!row) { out = { ok: false, reason: 'missing', id: id }; noteFault('missing'); return false; }
      if (row.state !== 'open') { out = { ok: false, reason: 'not-open', state: row.state, id: id }; noteFault('not-open'); return false; }
      const n = numOf(s.n);
      if (n == null || n <= 0) { out = { ok: false, reason: 'bad-offer', got: s.n }; noteFault('bad-offer'); return false; }
      out = _round(row, n);
      if (out.verdict === 'broke') broke = { item: row.item, seller: row.seller, n: round2(n), round: row.round };
      return true;
    }, 'bargainSession:offer');
    if (!out || !out.ok) return out || { ok: false, reason: 'store-unavailable' };
    stat.offers++; stat.lastReason = out.verdict;
    // 谈崩要在**关系账**上留痕：本模块不自己造一本仇恨簿（已有的那本才作数）。
    if (broke) out.grudge = noteGrudge(broke);
    return out;
  }
  /** 回应卖主的还价：n 缺省 = 接受当前还价。 */
  function counter(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null, broke = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const id = clean(s.id, 80);
      if (!id) { out = { ok: false, reason: 'missing-fields', field: 'id' }; noteFault('missing-fields'); return false; }
      const box = (draft.bargainSession && draft.bargainSession.items) || null;
      const row = box ? box[id] : null;
      if (!row) { out = { ok: false, reason: 'missing', id: id }; noteFault('missing'); return false; }
      if (row.state !== 'open') { out = { ok: false, reason: 'not-open', state: row.state, id: id }; noteFault('not-open'); return false; }
      if (row.pending == null) { out = { ok: false, reason: 'no-pending', id: id }; noteFault('no-pending'); return false; }
      const raw = (s.n == null) ? row.pending : numOf(s.n);
      if (raw == null || raw <= 0) { out = { ok: false, reason: 'bad-offer', got: s.n }; noteFault('bad-offer'); return false; }
      // 接受还价（n 缺省，或 n ≥ 还价）⇒ 成交；价一律交给 closeAt 夹（不在这里预夹，
      //   否则「给了个高过标价的数」在回执里看不出来）。
      if (s.n == null || raw >= row.pending) {
        out = closeAt(row, raw);
        return true;
      }
      out = _round(row, raw);
      if (out.verdict === 'broke') broke = { item: row.item, seller: row.seller, n: round2(raw), round: row.round };
      return true;
    }, 'bargainSession:counter');
    if (!out || !out.ok) return out || { ok: false, reason: 'store-unavailable' };
    stat.lastReason = out.verdict;
    if (broke) out.grudge = noteGrudge(broke);
    return out;
  }
  /** 按当前待定价成交（没有待定价就不许成交 —— 不许凭空给一个价）。 */
  function settle(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    let out = null;
    WA.store.transact(function (draft) {
      if (!settings().enabled) { out = { ok: false, reason: 'disabled' }; noteFault('disabled'); return false; }
      const id = clean(s.id, 80);
      if (!id) { out = { ok: false, reason: 'missing-fields', field: 'id' }; noteFault('missing-fields'); return false; }
      const box = (draft.bargainSession && draft.bargainSession.items) || null;
      const row = box ? box[id] : null;
      if (!row) { out = { ok: false, reason: 'missing', id: id }; noteFault('missing'); return false; }
      if (row.state !== 'open') { out = { ok: false, reason: 'not-open', state: row.state, id: id }; noteFault('not-open'); return false; }
      const base = row.pending != null ? row.pending : row.lastOffer;
      if (base == null) { out = { ok: false, reason: 'no-pending', id: id }; noteFault('no-pending'); return false; }
      out = closeAt(row, base);
      return true;
    }, 'bargainSession:settle');
    if (out && out.ok) stat.lastReason = 'settle';
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** 读：给 id 就一场，不给就全表。 */
  function read(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    if (!settings().enabled) return { ok: true, reason: 'disabled', rows: [] };
    const box = items();
    const id = clean(s.id, 80);
    if (id) {
      const row = box[id];
      if (!row) { noteFault('missing'); return { ok: false, reason: 'missing', id: id }; }
      return Object.assign({ ok: true }, viewOf(row));
    }
    const rows = Object.keys(box).map(function (k) { return viewOf(box[k]); });
    return {
      ok: true, count: rows.length, rows: rows,
      open: rows.filter(function (r) { return r.state === 'open'; }).length,
      settled: rows.filter(function (r) { return r.state === 'settled'; }).length,
      broke: rows.filter(function (r) { return r.state === 'broke'; }).length
    };
  }
  function statView() {
    return Object.assign({ sessions: Object.keys(items()).length, cap: CAP, defaultPatience: settings().defaultPatience }, stat,
      { faults: Object.assign({}, stat.faults) });
  }
  WA.bargainSession = {
    CAP: CAP,
    open: open, offer: offer, counter: counter, settle: settle, read: read,
    stat: statView, setSettings: saveSettings, getSettings: settings
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/bargain-session.js', { kind: 'engine', ver: '2.647.0' });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/bargain-session 已加载（2.647.0）');
})();