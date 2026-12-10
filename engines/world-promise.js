/**
 * WorldAxis engines/world-promise.js (v2.653.0) — EXV39-14 世界承诺
 *
 * ── 它治什么（缺口，用现场读数说清）──────────────────────────────
 *   K3「世界不稀缺」的第二面。13 号管「巧合有额度」，本台管**另一种更隐蔽的欠账**：
 *   **世界对读者许过的诺，有没有还。**
 *   开工前实测：`worldPromise` 全仓 **0 命中**。
 *
 *   既有两个「promise」都是**别人的**：
 *     · `rx-promise-ledger`（v2.620.0）—— 扫**人物台词**里的承诺
 *       （「我会|三日之内|务必|说话算话」），量的是角色欠角色的
 *     · `payoff-deadline`（v2.648.0）  —— 给**伏笔**定到期时刻并催收
 *       （埋了不还则 overdue），量的是伏笔欠正文的
 *
 *   缺的那一层在最外面：**世界欠读者的**。
 *     · 「北边有座山，山里住着个疯子」—— 你说了有，他就得出现；
 *     · 「城东那口井三年没干过」—— 你说了这句话，它就不能在后文悄悄干掉；
 *     · 「他左手只有三根指头」—— 你说了三根，翻页不能变成四根。
 *
 *   这些不是伏笔（不需要「回收」），也不是角色的承诺（没人说过「我会」）——
 *   它们是**设定层面的既成事实**。写下来了就是许了诺：世界欠读者一个「一直是这样」。
 *   若后文悄悄改口、或者从不提起，读者会感到「这个世界不太靠得住」——
 *   而这种失望不来自剧情，来自**承重结构的裂缝**。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   `worldPromise.assert({ key, claim, kind, load })` —— 世界许下一个诺（一条设定）
 *   `worldPromise.pay({ key, how })`                 —— 后文**兑现**了它
 *   `worldPromise.break({ key, how, why })`          —— 后文**违背**了它（必须留据）
 *   `worldPromise.settle({ key })`                   —— 不再承重（可以放掉，不算欠）
 *   `worldPromise.debt({ maxTurns, nowTurn })`       —— 欠了多久没提、哪些最该先还
 *
 *     每条诺带 `load`（承重：1=随口一提 / 2=明确设定 / 3=结构承重）。
 *     欠账时间 = 当前轮 − 最后一次被提及的轮。**承重越高的诺，容忍期越短**：
 *       容忍轮数 = floor(baseTurns / load)，baseTurns 默认 120。
 *     于是 load 3 的一条设定，40 轮不还就算 overdue；load 1 的可以放 120 轮。
 *
 * ── 十条否定式边界 ────────────────────────────────────────────────
 *   ① **默认关闭**（`enabled:false`）：关闭时全部写口回 `disabled`。
 *   ② **零模型调用**：整数算术 + 状态机，逐字节可复现。
 *   ③ **不发明设定**：本台只记账，**从不产生**一条设定 —— `claim` 必须是调用方给的。
 *   ④ **违背必须留据**：`break()` 要求 `why`（缺则 `missing-why`）——
 *      「世界自己改口」是最难被察觉的失信，不留据就等于默许。
 *   ⑤ **不许重复许同一个诺**：同一 key 已登记且未结清时再 `assert` 回 `already-promised`
 *      （除非显式 `restate: true` 表示「又提了一次」—— 那只会刷新最后提及轮，不改承重）。
 *   ⑥ **兑现后不可再违背**：`paid` 态的诺 `break()` 回 `already-paid`；
 *      `broken` 态不可逆（**失信一旦发生就是历史**，只可 settle 掉，不可当作没发生）。
 *   ⑦ **承重只升不降**（同一 key 重述时 `load` 取 max）——
 *      「随口一提」被后文反复提起，就真的变成结构承重了。
 *   ⑧ **有界**：诺数 ≤ `maxPromises`；每条最多记 `maxLogs` 条事件（FIFO）。
 *   ⑨ **空态分六种**：模块关着 / 没这条诺 / 已兑现 / 已违背 / 缺理由 / 承重不认识。
 *   ⑩ **只写一个 store 键**（`worldPromise`），不碰 `rxPromiseLedger` / `payoffDeadline`。
 *
 * ── 与既有模块的分工 ──────────────────────────────────────────────
 *   · `rx-promise-ledger` —— **角色**台词里的承诺（「我会回来」）。
 *   · `payoff-deadline`   —— **伏笔**的到期催收（埋了要还）。
 *   · 本台                —— **世界**许下的设定（说了有就得一直有）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.653.0';
  const LS_KEY = 'worldaxis_world_promise_settings_v1';
  const STORE_KEY = 'worldPromise';

  /** 承重档（封闭表）：1 随口 / 2 明确设定 / 3 结构承重。 */
  const LOADS = { casual: 1, stated: 2, loadbearing: 3 };
  /** 诺的状态：pending 未还 / paid 已兑现 / broken 已违背 / settled 已免除。 */
  const STATES = ['pending', 'paid', 'broken', 'settled'];

  const DEF = { enabled: false, maxPromises: 64, maxLogs: 16, baseTurns: 120 };
  const __REG = { key: LS_KEY, def: DEF, module: 'worldPromise',
    bounds: { maxPromises: [4, 256], maxLogs: [4, 64], baseTurns: [10, 1000] } };

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    try {
      const raw = WA.settingsBus.read(__REG);
      return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw || {}));
    } catch (e) { return Object.assign({}, DEF); }
  }
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);

  const stat = { asserts: 0, pays: 0, breaks: 0, settles: 0, refused: 0, lastReason: '' };

  function now() {
    try { return WA.clock.now('world-promise'); } catch (e) { return Date.now(); }
  }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 200); }
  function num(v, def) { const n = Number(v); return isFinite(n) ? n : def; }

  function readAll() {
    try {
      const s = (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {};
      const rows = s[STORE_KEY];
      if (Array.isArray(rows)) return { ok: true, rows: rows };
      if (rows == null) return { ok: true, rows: [] };
      return { ok: false, rows: [], reason: 'shape-bad' };
    } catch (e) { return { ok: false, rows: [], reason: 'store-threw' }; }
  }
  function writeAll(rows) {
    try {
      if (!WA.store || typeof WA.store.transact !== 'function') return { ok: false, reason: 'store-absent' };
      const tx = WA.store.transact(function (d) { d[STORE_KEY] = rows; return true; }, 'world:promise');
      if (tx && tx.ok === false) return { ok: false, reason: 'tx-refused' };
      return { ok: true };
    } catch (e) { return { ok: false, reason: 'store-threw' }; }
  }
  function rowsNow() {
    const r = readAll();
    return r.ok ? { ok: true, rows: r.rows, reason: '' } : { ok: false, rows: [], reason: r.reason };
  }
  function findRow(rows, key) {
    for (let i = rows.length - 1; i >= 0; i--) if (rows[i] && rows[i].key === key) return rows[i];
    return null;
  }
  /** 容忍轮数：承重越高越短（floor(base/load)）。 */
  function toleranceOf(load, cfg) {
    const base = Math.max(10, Math.min(1000, num(cfg.baseTurns, DEF.baseTurns)));
    const l = Math.max(1, Math.min(3, num(load, 1)));
    return Math.max(1, Math.floor(base / l));
  }
  function pushLog(row, entry, cap) {
    const logs = ((row && row.logs) || []).concat([entry]);
    while (logs.length > cap) logs.shift();
    return logs;
  }

  /** 世界许下一个诺。 */
  function assert(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const key = clean(s.key, 60);
    if (!key) { stat.refused++; stat.lastReason = 'missing-key'; return { ok: false, reason: 'missing-key' }; }
    const claim = clean(s.claim, 200);
    if (!claim) {
      stat.refused++; stat.lastReason = 'missing-claim';
      return { ok: false, reason: 'missing-claim', note: '要说清世界许了什么（哪条设定是既成事实）' };
    }
    const kindKey = clean(s.kind, 16) || 'stated';
    const load = LOADS[kindKey];
    if (load === undefined) {
      stat.refused++; stat.lastReason = 'bad-kind';
      return { ok: false, reason: 'bad-kind', allowed: Object.keys(LOADS), note: '承重只认 casual / stated / loadbearing（1/2/3）' };
    }
    const turn = num(s.turn, 0);

    const capP = Math.max(4, num(cfg.maxPromises, DEF.maxPromises));
    const capL = Math.max(4, num(cfg.maxLogs, DEF.maxLogs));
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, key);

    // ⑤ 已有未结清的诺 ⇒ 除非显式 restate，否则拒收
    if (stored && stored.state === 'pending' && !s.restate) {
      stat.refused++; stat.lastReason = 'already-promised';
      return { ok: false, reason: 'already-promised', key: key, state: stored.state,
        load: stored.load, since: stored.sinceTurn,
        note: '这条设定已经许过了（第 ' + stored.sinceTurn + ' 轮）—— 再提一次请用 restate' };
    }
    if (stored && stored.state === 'broken') {
      stat.refused++; stat.lastReason = 'already-broken';
      return { ok: false, reason: 'already-broken', key: key,
        note: '这条已经违背过了 —— 失信是历史，不能当没发生过（只可 settle 掉）' };
    }
    if (!stored && cur.rows.length >= capP) {
      stat.refused++; stat.lastReason = 'too-many-promises';
      return { ok: false, reason: 'too-many-promises', cap: capP, got: cur.rows.length };
    }

    // ⑦ 承重只升不降
    const prevLoad = (stored && isFinite(stored.load)) ? stored.load : 0;
    const finalLoad = Math.max(prevLoad, load);
    const kept = cur.rows.filter(function (r) { return !r || r.key !== key; });
    const base = stored || { key: key, claim: claim, load: finalLoad, state: 'pending',
      sinceTurn: turn, lastMention: turn, loadKey: kindKey, logs: [] };
    kept.push(Object.assign({}, base, {
      claim: claim, load: finalLoad, loadKey: kindKey,
      state: 'pending', lastMention: turn,
      logs: pushLog(base, { kind: stored ? 'restate' : 'assert', turn: turn, at: now() }, capL),
      at: now()
    }));
    const w = writeAll(kept);

    const out = { ok: true, key: key, claim: claim, load: finalLoad, loadKey: kindKey,
      state: 'pending', sinceTurn: stored ? stored.sinceTurn : turn, lastMention: turn,
      restated: !!stored, loadRaised: !!stored && finalLoad > prevLoad,
      tolerance: toleranceOf(finalLoad, cfg),
      note: stored ? '又提了一次（承重取较高者 ' + finalLoad + '）' : '' };
    if (!w.ok) out.persist = w.reason;
    stat.asserts++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 后文兑现了它。 */
  function pay(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const key = clean(s.key, 60);
    if (!key) { stat.refused++; stat.lastReason = 'missing-key'; return { ok: false, reason: 'missing-key' }; }
    const turn = num(s.turn, 0);
    const capL = Math.max(4, num(cfg.maxLogs, DEF.maxLogs));

    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, key);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }
    if (stored.state === 'paid') {
      stat.refused++; stat.lastReason = 'already-paid';
      return { ok: false, reason: 'already-paid', key: key, note: '这条已经兑现过了（第 ' + (stored.lastMention || 0) + ' 轮）' };
    }
    if (stored.state === 'broken') {
      stat.refused++; stat.lastReason = 'already-broken';
      return { ok: false, reason: 'already-broken', key: key, note: '违背过的诺不能靠「补兑现」抹掉 —— 失信是历史' };
    }
    if (stored.state === 'settled') {
      stat.refused++; stat.lastReason = 'already-settled';
      return { ok: false, reason: 'already-settled', key: key };
    }

    const kept = cur.rows.filter(function (r) { return !r || r.key !== key; });
    kept.push(Object.assign({}, stored, { state: 'paid', lastMention: turn,
      paidTurn: turn, payHow: clean(s.how, 120),
      logs: pushLog(stored, { kind: 'pay', turn: turn, how: clean(s.how, 120), at: now() }, capL), at: now() }));
    const w = writeAll(kept);
    const waited = Math.max(0, turn - (stored.sinceTurn || 0));
    const tol = toleranceOf(stored.load, cfg);
    const out = { ok: true, key: key, state: 'paid', waitedTurns: waited, tolerance: tol,
      late: waited > tol,
      note: waited > tol ? '还上了，但已经超期 ' + (waited - tol) + ' 轮（读者等太久）' : '如期还上了' };
    if (!w.ok) out.persist = w.reason;
    stat.pays++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 后文违背了它（必须留据）。 */
  function breach(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const key = clean(s.key, 60);
    if (!key) { stat.refused++; stat.lastReason = 'missing-key'; return { ok: false, reason: 'missing-key' }; }
    const why = clean(s.why, 200);
    // ④ 违背必须留据
    if (!why) {
      stat.refused++; stat.lastReason = 'missing-why';
      return { ok: false, reason: 'missing-why',
        note: '要说清「世界为什么改口」（设定升级？作者疏漏？被更大的设定覆盖？）—— 否则不许记这笔' };
    }
    const turn = num(s.turn, 0);
    const capL = Math.max(4, num(cfg.maxLogs, DEF.maxLogs));

    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, key);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }
    // ⑥ 兑现后不可再违背；已违背不可逆
    if (stored.state === 'paid') {
      stat.refused++; stat.lastReason = 'already-paid';
      return { ok: false, reason: 'already-paid', key: key,
        note: '这条已经兑现过了 —— 兑现过的设定再改口，那叫翻案，不叫违约' };
    }
    if (stored.state === 'broken') {
      stat.refused++; stat.lastReason = 'already-broken';
      return { ok: false, reason: 'already-broken', key: key, note: '已经记过一次违背了' };
    }
    if (stored.state === 'settled') {
      stat.refused++; stat.lastReason = 'already-settled';
      return { ok: false, reason: 'already-settled', key: key };
    }

    const kept = cur.rows.filter(function (r) { return !r || r.key !== key; });
    kept.push(Object.assign({}, stored, { state: 'broken', brokenTurn: turn, breakWhy: why,
      logs: pushLog(stored, { kind: 'break', turn: turn, why: why, at: now() }, capL), at: now() }));
    const w = writeAll(kept);
    const out = { ok: true, key: key, state: 'broken', why: why, turn: turn,
      load: stored.load, irreversible: true,
      note: '记下了。失信是历史，不能当没发生过 —— 只能 settle 掉' };
    if (!w.ok) out.persist = w.reason;
    stat.breaks++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 不再承重（可以放掉，不算欠账）。 */
  function settle(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
    const key = clean(s.key, 60);
    if (!key) { stat.refused++; stat.lastReason = 'missing-key'; return { ok: false, reason: 'missing-key' }; }
    const turn = num(s.turn, 0);
    const capL = Math.max(4, num(cfg.maxLogs, DEF.maxLogs));
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const stored = findRow(cur.rows, key);
    if (!stored) { stat.refused++; stat.lastReason = 'not-tracked'; return { ok: false, reason: 'not-tracked' }; }
    if (stored.state === 'settled') {
      stat.refused++; stat.lastReason = 'already-settled';
      return { ok: false, reason: 'already-settled', key: key };
    }
    const kept = cur.rows.filter(function (r) { return !r || r.key !== key; });
    kept.push(Object.assign({}, stored, { state: 'settled', settledTurn: turn,
      logs: pushLog(stored, { kind: 'settle', turn: turn, at: now() }, capL), at: now() }));
    const w = writeAll(kept);
    const out = { ok: true, key: key, state: 'settled', from: stored.state, turn: turn,
      note: stored.state === 'broken' ? '这条曾经违背过 —— settle 只是不再催，不抹掉记录' : '' };
    if (!w.ok) out.persist = w.reason;
    stat.settles++;
    stat.lastReason = 'ok';
    return out;
  }

  /** 欠账清单：哪些诺拖了多久、最该先还哪些。 */
  function debt(spec) {
    const cfg = settings();
    const s = spec && typeof spec === 'object' ? spec : {};
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const nowTurn = num(s.nowTurn != null ? s.nowTurn : s.turn, 0);
    const cur = rowsNow();
    if (!cur.ok) return { ok: false, reason: cur.reason || 'read-bad' };
    const pending = cur.rows.filter(function (r) { return r && r.state === 'pending'; });
    const rows = pending.map(function (r) {
      const tol = toleranceOf(r.load, cfg);
      const waited = Math.max(0, nowTurn - num(r.lastMention, 0));
      return { key: r.key, claim: r.claim, load: r.load, loadKey: r.loadKey,
        sinceTurn: r.sinceTurn, lastMention: r.lastMention,
        waited: waited, tolerance: tol, overdue: waited > tol,
        overdueBy: Math.max(0, waited - tol), ratio: Math.round((waited / tol) * 100) / 100 };
    }).sort(function (a, b) {
      // 先按「超期比例」**降序**，再按承重**降序** —— 最该先还的是「拖得最久 × 最承重」的。
      //   ⚠ 参数顺序必须是 (a, b) 而不是 (b, a)：初版写成 `function (b, a) { return b.ratio - a.ratio; }`，
      //   名字骗人但语义是 `b - a`（升序）—— 结果最该先还的排在最后一位。
      //   这类「形参名与返回值方向相反」的错最难看：代码读起来像降序，跑起来是升序。
      if (b.ratio !== a.ratio) return b.ratio - a.ratio;
      return b.load - a.load;
    });
    const broken = cur.rows.filter(function (r) { return r && r.state === 'broken'; });
    return { ok: true, nowTurn: nowTurn, pending: pending.length,
      overdue: rows.filter(function (x) { return x.overdue; }).length,
      broken: broken.map(function (r) { return { key: r.key, why: r.breakWhy, turn: r.brokenTurn }; }),
      ordered: rows.slice(0, 8),
      note: rows.some(function (x) { return x.overdue; }) ? '有诺超期未还 —— 世界欠读者的账' : '' };
  }

  function view() {
    const cfg = settings();
    const cur = rowsNow();
    const rows = cur.ok ? cur.rows : [];
    const byState = { pending: 0, paid: 0, broken: 0, settled: 0 };
    let heaviest = null;
    rows.forEach(function (r) {
      if (!r) return;
      if (byState[r.state] !== undefined) byState[r.state]++;
      if (r.state === 'pending' && (!heaviest || (r.load || 0) > heaviest.load)) {
        heaviest = { key: r.key, load: r.load, claim: r.claim };
      }
    });
    return {
      enabled: !!cfg.enabled,
      settings: cfg,
      shapeOk: cur.ok,
      shapeNote: cur.ok ? '' : (cur.reason === 'shape-bad' ? 'store 里的 worldPromise 不是数组（旧档污染或手改），读数已置空' : 'store 读不出（' + cur.reason + '）'),
      count: rows.length,
      states: byState,
      heaviest: heaviest,
      loads: Object.keys(LOADS).map(function (k) { return { key: k, value: LOADS[k], tolerance: toleranceOf(LOADS[k], cfg) }; }),
      stat: Object.assign({}, stat),
      storeKey: STORE_KEY
    };
  }

  function clear() {
    const w = writeAll([]);
    return w.ok ? { ok: true } : { ok: false, reason: w.reason };
  }

  WA.worldPromise = {
    version: VERSION,
    STORE_KEY: STORE_KEY,
    LOADS: Object.assign({}, LOADS),
    STATES: STATES.slice(),
    assert: assert,
    pay: pay,
    breach: breach,
    settle: settle,
    debt: debt,
    view: view,
    clear: clear,
    getSettings: settings,
    setSettings: function (patch) {
      if (!WA.settingsBus) return { ok: false, reason: 'settings-bus-absent' };
      const merged = Object.assign({}, settings(), patch && typeof patch === 'object' ? patch : {});
      try { WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, merged)); }
      catch (e) { return { ok: false, reason: 'write-threw', error: String((e && e.message) || e) }; }
      return { ok: true, settings: settings() };
    },
    /** 纯函数面（专锁直接测）。 */
    toleranceOf: toleranceOf,
    stat: function () { return Object.assign({}, stat); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/world-promise.js', { kind: 'engine', ver: VERSION });
  }
  if (typeof console !== 'undefined' && console.log) {
    console.log('[WorldAxis] engines/world-promise 已加载（' + VERSION + '）');
  }
})();
