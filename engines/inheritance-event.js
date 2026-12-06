/**
 * WorldAxis engines/inheritance-event.js (v2.647.0) — EXV37-02 继承事件
 *
 * ── 它治什么（缺口，开工前实测）──────────────────────────────────────
 *   `dynastic-lineage.js` 维护的是**血脉拓扑**（谁是谁的谁），
 *   `family.js` 维护的是**家户账**（成员、公账、抚恤）——
 *   两台都能答「这一家有哪些人、账上还剩多少」，**但两台都答不出「人死了以后怎么办」**：
 *   实测 `grep -rn 'onDeath\|inheritEvent\|遗产分割' engines/*.js` 只命中 `family.inherit`
 *   （那一条是「抚恤金转移」，不是「名号 / 债 / 仇 / 约 / 产业怎么移交」）。
 *
 *   后果三条，都能在正文里看见：
 *     ① **族长死了，名号凭空消失** —— 没有一处把「名号归谁」记下来；
 *     ② **死人不再还债** —— 债主第二天照旧来要，因为账上没有「该由谁还」；
 *     ③ **争产没有裁定** —— 两个儿子抢一间铺子，最后只能靠模型临场编一句，
 *        而编出来的结果下一轮谁都不记得（这是本仓点名的「无账之断」）。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `onDeath(spec)` 产出**五栏移交单**：`keys`（名号/信物）· `debts`（欠人的）·
 *   `feuds`（仇）· `pacts`（约）· `estate`（产业）。三档去向，**必须选一档**：
 *     · 单继承人 ⇒ `settled`，五栏整体移交，零冲突；
 *     · 多继承人 ⇒ `contested`，逐栏走 `contest` 裁定（**遗嘱指名 > 亲等 > 在场 > 名单序**），并留裁定记录；
 *     · 无继承人 ⇒ `orphaned`，五栏**整体进彼方池**（`WA.elsewhere` 的卡），**不静默丢**。
 *   `claim(spec)` 让继承人认领某一栏（裁定后才有资格）；`view()` 是全量读口。
 *
 * ── 边界（全是否定式）──────────────────────────────────────────────
 *   ① **不写血脉拓扑**：`dynastic-lineage` 的父子关系一个字都不动（那台是结构账，本台是事件账）。
 *   ② **不分配钱**：`estate` 只记「有哪些产业、归谁」，具体多少钱由 `family` / 账本自己算。
 *   ③ **五栏不许空着走**：某一栏没有内容时如实写 `[]`，但**五栏键必须在**（缺栏 = 静默丢）。
 *   ④ **无继承人时不许消失**：必须落在彼方池里且能被 `view()` 读到（双面都咬）。
 *   ⑤ 拒收码只用 disabled / missing-fields / bad-heirs / missing-columns / no-such-order / already-settled。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return null; } };
  const LS_KEY = 'worldaxis_inheritance_settings_v1';
  const DEF = { enabled: true, maxOrders: 200 };
  const __REG = { key: LS_KEY, def: DEF, module: 'inheritanceEvent', bounds: { maxOrders: [8, 200] } };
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
  /** 五栏是**单一真源**：少一栏就是「这一栏静默丢了」，所以键名写死在这里，锁里逐栏点名。 */
  const COLUMNS = ['keys', 'debts', 'feuds', 'pacts', 'estate'];
  const COLUMN_LABEL = { keys: '名号信物', debts: '欠下的债', feuds: '结下的仇', pacts: '立过的约', estate: '留下的产业' };
  const stat = { deaths: 0, settled: 0, contested: 0, orphaned: 0, claims: 0, refused: 0, lastReason: '' };
  function str(v) { return String(v == null ? '' : v).trim(); }
  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : null; }
  function noteFault(reason) { stat.refused++; stat.lastReason = reason; }
  function clean(v, max) { return WA.inputGuard && WA.inputGuard.text ? WA.inputGuard.text(v, max || 40) : str(v).slice(0, max || 40); }
  function state() { return WA.store && WA.store.get ? (WA.store.get() || {}) : {}; }
  function items() {
    const m = state().inheritanceEvent;
    return (m && m.items && typeof m.items === 'object' && !Array.isArray(m.items)) ? m.items : {};
  }
  function boxOf(draft) {
    draft.inheritanceEvent = draft.inheritanceEvent && typeof draft.inheritanceEvent === 'object' && !Array.isArray(draft.inheritanceEvent)
      ? draft.inheritanceEvent : { items: {}, _stats: { calls: 0 } };
    draft.inheritanceEvent.items = draft.inheritanceEvent.items && typeof draft.inheritanceEvent.items === 'object' && !Array.isArray(draft.inheritanceEvent.items)
      ? draft.inheritanceEvent.items : {};
    draft.inheritanceEvent._stats = draft.inheritanceEvent._stats || { calls: 0 };
    draft.inheritanceEvent._stats.calls = (draft.inheritanceEvent._stats.calls || 0) + 1;
    return draft.inheritanceEvent;
  }
  function listOf(v, cap) {
    if (v == null) return [];
    const arr = Array.isArray(v) ? v : [v];
    return arr.map(function (x) {
      if (x == null) return null;
      if (typeof x === 'string') return clean(x, 60) || null;
      if (typeof x === 'object') {
        const o = {};
        Object.keys(x).slice(0, 8).forEach(function (k) { o[k] = typeof x[k] === 'number' ? x[k] : clean(x[k], 80); });
        return Object.keys(o).length ? o : null;
      }
      return clean(String(x), 60) || null;
    }).filter(Boolean).slice(0, cap || 24);
  }
  function keyOf(who) { return clean(who, 40).toLowerCase(); }
  /**
   * 继承事件。`heirs` 是继承人名单（可空）。
   * 裁定口径（可复算、无暗表）：**亲等近者优先**（`rank` 小者），同亲等看 `will`（遗嘱指名），
   *   再同则看 `present`（在场者优先），仍同则按名单顺序（**并列不许**——必须给出唯一赢家）。
   */
  function onDeath(spec) {
    const cfg = settings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const who = clean(s.who, 40);
    if (!who) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    const heirsRaw = Array.isArray(s.heirs) ? s.heirs : [];
    if (s.heirs != null && !Array.isArray(s.heirs)) { noteFault('bad-heirs'); return { ok: false, reason: 'bad-heirs', hint: 'heirs 必须是数组（可空数组）' }; }
    const heirs = heirsRaw.map(function (h, i) {
      if (h == null) return null;
      const o = typeof h === 'string' ? { who: h } : h;
      const nm = clean(o.who || o.name, 40);
      if (!nm) return null;
      return { who: nm, rank: num(o.rank) == null ? 9 : Math.max(0, Math.floor(num(o.rank))),
        will: !!o.will, present: !!o.present, order: i };
    }).filter(Boolean);
    const cols = {};
    let anyCol = false;
    COLUMNS.forEach(function (k) {
      cols[k] = listOf(s[k], 24);
      if (cols[k].length) anyCol = true;
    });
    if (!anyCol) { noteFault('missing-columns'); return { ok: false, reason: 'missing-columns', columns: COLUMNS.slice() }; }
    const day = num(s.day) !== null ? num(s.day) : (clockNow('inheritanceEvent') || 0);
    const id = 'inh:' + keyOf(who) + ':' + day;
    let out = null;
    WA.store.transact(function (draft) {
      const box = boxOf(draft);
      const prev = box.items[id];
      if (prev && prev.state === 'settled') { out = { ok: false, reason: 'already-settled', id: id }; return false; }
      const order = prev || { id: id, who: who, at: day, columns: cols, heirs: heirs, awards: {}, contest: [] };
      order.columns = cols;
      order.heirs = heirs;
      order.awards = order.awards || {};
      order.contest = order.contest || [];
      if (!heirs.length) {
        // 无继承人：五栏整体进彼方池（不静默丢）。彼方卡名固定，便于复算与查证。
        order.state = 'orphaned';
        order.pool = 'elsewhere:' + who + '的遗物';
        out = { ok: true, id: id, who: who, state: 'orphaned', columns: cols, pool: order.pool, heirs: 0 };
      } else if (heirs.length === 1) {
        const only = heirs[0].who;
        COLUMNS.forEach(function (k) { if (cols[k].length) order.awards[k] = only; });
        order.state = 'settled';
        out = { ok: true, id: id, who: who, state: 'settled', columns: cols, heir: only, contest: 0 };
      } else {
        // 多继承人：逐栏裁定，并把每一次裁定写进 contest（谁赢了、凭什么）
        const ranked = heirs.slice().sort(function (a, b) {
          if (a.will !== b.will) return a.will ? -1 : 1;
          if (a.rank !== b.rank) return a.rank - b.rank;
          if (a.present !== b.present) return a.present ? -1 : 1;
          return a.order - b.order;
        });
        COLUMNS.forEach(function (k) {
          if (!cols[k].length) return;
          const winner = ranked[0], second = ranked[1];
          // 为什么是他：按**实际决出胜负的那一条**记，不按第一条硬写。
          let why = 'order';
          if (winner.will && second && !second.will) why = 'will';
          else if (second && winner.rank !== second.rank) why = 'rank';
          else if (second && winner.present !== second.present) why = 'present';
          order.awards[k] = winner.who;
          order.contest.push({ column: k, winner: winner.who, among: ranked.map(function (x) { return x.who; }), why: why });
        });
        order.state = 'contested';
        out = { ok: true, id: id, who: who, state: 'contested', columns: cols,
          awards: Object.assign({}, order.awards), contest: order.contest.slice(), heirs: heirs.length };
      }
      box.items[id] = order;
      const cap = Math.max(8, Math.min(200, Math.floor(Number(cfg.maxOrders)) || DEF.maxOrders));
      const keys = Object.keys(box.items);
      if (keys.length > cap && WA.evict) WA.evict.object(box.items, 'inheritanceEvent.items', keys, cap);
    }, 'inheritanceEvent:onDeath');
    if (out && out.ok) {
      stat.deaths++;
      if (out.state === 'settled') stat.settled++;
      else if (out.state === 'contested') stat.contested++;
      else stat.orphaned++;
      stat.lastReason = out.state;
      if (out.state === 'orphaned') {
        // 真的落到彼方池：卡开出来、五栏逐条写进 recent（读不回来就是没落，不是「已记录」）
        const poolName = out.pool.replace(/^elsewhere:/, '');
        let pushed = 0;
        if (WA.elsewhere && typeof WA.elsewhere.open === 'function') {
          const o = WA.elsewhere.open(poolName, { via: 'inheritanceEvent:orphaned' });
          const lines = [];
          COLUMNS.forEach(function (k) {
            (out.columns[k] || []).forEach(function (v) {
              lines.push(COLUMN_LABEL[k] + '：' + (typeof v === 'string' ? v : JSON.stringify(v)));
            });
          });
          if (lines.length && WA.elsewhere.update) {
            // 走 **ledger**（容量 12）而不是 `recent`（容量 3）：
            //   实测 `recent` 只留最近三条 —— 五栏推进去，前两栏（名号 / 债）当场被挤出，
            //   那不是「落进池里」，那是**进了池又掉出来**。五栏是移交单，必须整栏留得住。
            const u = WA.elsewhere.update(poolName, {
              doing: '遗物封存', status: '无人继承', place: '彼方',
              recent: ['无人继承：五栏移交单已封存'],
              ledger: lines.map(function (t) { return { text: t }; })
            });
            pushed = u && u.ok ? lines.length : 0;
          }
          out.pooled = { opened: !!(o && (o.ok || o.reason === 'exists')), lines: pushed };
        } else {
          out.pooled = { opened: false, lines: 0, reason: 'elsewhere-absent' };
        }
      }
    } else if (out) noteFault(out.reason);
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** 认领某一栏：只有在裁定后（state !== 'orphaned'）才有资格，且认领人必须在继承人名单里。 */
  function claim(spec) {
    const cfg = settings();
    if (!cfg.enabled) { noteFault('disabled'); return { ok: false, reason: 'disabled' }; }
    const s = spec && typeof spec === 'object' ? spec : {};
    const id = str(s.id), heir = clean(s.heir, 40), column = str(s.column);
    if (!id || !heir) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    if (COLUMNS.indexOf(column) < 0) { noteFault('missing-columns'); return { ok: false, reason: 'missing-columns', columns: COLUMNS.slice() }; }
    const order = items()[id];
    if (!order) { noteFault('no-such-order'); return { ok: false, reason: 'no-such-order', id: id }; }
    if (order.state === 'orphaned') return { ok: false, reason: 'no-heirs', id: id };
    const named = (order.heirs || []).some(function (h) { return h && h.who === heir; });
    if (!named) return { ok: false, reason: 'not-heir', heir: heir };
    let out = null;
    WA.store.transact(function (draft) {
      const box = draft.inheritanceEvent && draft.inheritanceEvent.items ? draft.inheritanceEvent.items : {};
      const row = box[id];
      if (!row) { out = { ok: false, reason: 'no-such-order' }; return false; }
      row.awards = row.awards || {};
      const current = row.awards[column] || null;
      if (current && current !== heir) { out = { ok: false, reason: 'already-awarded', column: column, to: current }; return false; }
      row.awards[column] = heir;
      row.claimedAt = clockNow('inheritanceEvent') || 0;
      out = { ok: true, id: id, column: column, heir: heir, was: current };
    }, 'inheritanceEvent:claim');
    if (out && out.ok) { stat.claims++; stat.lastReason = 'claimed'; } else if (out) noteFault(out.reason);
    return out || { ok: false, reason: 'store-unavailable' };
  }
  /** 只读：一张移交单。 */
  function read(spec) {
    const s = spec && typeof spec === 'object' ? spec : {};
    const id = str(s.id);
    if (!id) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields' }; }
    const order = items()[id];
    if (!order) { noteFault('no-such-order'); return { ok: false, reason: 'no-such-order', id: id }; }
    return { ok: true, id: id, who: order.who, state: order.state,
      columns: order.columns, awards: Object.assign({}, order.awards || {}),
      contest: (order.contest || []).slice(), heirs: (order.heirs || []).map(function (h) { return h.who; }),
      pool: order.pool || null };
  }
  /** 全量读口：给玩家面「分家」用。 */
  function view() {
    const box = items();
    const rows = Object.keys(box).map(function (id) {
      const o = box[id];
      const counts = {};
      COLUMNS.forEach(function (k) { counts[k] = (o.columns && o.columns[k] ? o.columns[k].length : 0); });
      return { id: id, who: o.who, state: o.state, at: o.at, counts: counts,
        awards: Object.assign({}, o.awards || {}), heirs: (o.heirs || []).map(function (h) { return h.who; }),
        contest: (o.contest || []).length, pool: o.pool || null };
    });
    return { ok: true, count: rows.length, rows: rows, columns: COLUMNS.slice(), labels: Object.assign({}, COLUMN_LABEL) };
  }
  function statView() {
    return Object.assign({ orders: Object.keys(items()).length }, stat);
  }
  WA.inheritanceEvent = {
    COLUMNS: COLUMNS.slice(), COLUMN_LABEL: Object.assign({}, COLUMN_LABEL),
    onDeath: onDeath, claim: claim, read: read, view: view, stat: statView,
    setSettings: saveSettings, getSettings: settings
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/inheritance-event.js', { kind: 'engine', ver: '2.647.0' });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/inheritance-event 已加载（2.647.0）');
})();