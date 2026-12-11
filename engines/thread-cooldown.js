/**
 * WorldAxis engines/thread-cooldown.js (v2.654.0) — EXV40-15 线冷却
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   `quiet-round` 判**整轮**安静，`spotlight` 管**公平**（谁上过场、谁还没上），
 *   可「**同一条线**连着好几轮反复出现在注入里」没人管 —— 于是读者会连续读到
 *   同一条已经讲完的线，而真正的新东西被挤在后面。
 *
 * ── 一件必须先说清的事实（这是本模块最要紧的一行）──────────────────
 *   计划原文写的是「连续 N 轮**未被玩家触碰** ⇒ 降权」。现场量过：
 *   `thread-churn` 逐行 `by: 'unknown'`、`from: null` —— **全仓没有任何一本账记「玩家触碰了哪条线」**。
 *   所以本模块**不假装知道**：
 *     · 降权的真实依据是 `thread-churn` 给的「这条线最近 N 轮**没有被改动过**」；
 *     · 「玩家碰过」这件事**由调用方传入**（`opt.touched`）—— 谁真的知道，谁给；
 *     · 调用方不给 ⇒ `touchKnown:false` + `touchWhy` 说明「本面不知道玩家碰过什么，
 *       只按世界有没有动过它来降权」。
 *   把「没人记账」写成「玩家没碰过」，就是本仓最常咬的那种谎。
 *
 * ── 本模块只做两件事 ───────────────────────────────────────────────
 *   ① `view({round, idleRounds, touched})` — 逐线判 warm / cooled / unknown；
 *   ② `stat()`。
 *
 * ── 六条否定式边界 ─────────────────────────────────────────────────
 *   ① **不删线**：冷却只回答「这一轮注不注」，线在账上一条不少。
 *   ② **不给就不猜轮次**：`round` 缺失 ⇒ `round-absent`（「不知道这是第几轮」≠「都不冷却」）。
 *   ③ **窗口有界**：`idleRounds` ∈ [1, 12]；逐轮查 `thread-churn` 的次数 = idleRounds（每个只是一次只读查询）。
 *   ④ **答不出的账逐条点名**：churn 的 `blind[]`（只有毫秒戳、在 round 窗口下答不出）原样进 `unknown[]`，
 *      不是「那些线没动过」。
 *   ⑤ **触碰即复位**：`touched` 里的线一律 warm —— 玩家刚碰过的东西不能因为「世界没动」被压下去。
 *   ⑥ **零写**：不写 store、不落盘、不改线；只读 `threadIndex.build()` 与 `threadChurn.build({round})`。
 */

(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const MAX_IDLE = 12;
  const DEFAULT_IDLE = 6;

  const stat = { views: 0, cooled: 0, warm: 0, unknown: 0, lastReason: '', faults: {} };

  function num(v) {
    if (v === null || v === undefined || v === '') return null;
    const x = Number(v);
    return Number.isFinite(x) ? x : null;
  }
  function clean(v, n) { return typeof v === 'string' ? v.slice(0, n || 90) : ''; }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try {
      const t = Number(WA.clock && WA.clock.now('threadCooldown'));
      return Number.isFinite(t) ? t : 0;
    } catch (e) { return 0; }
  }
  function errOf(e) { return String((e && (e.message || e)) || 'unknown'); }

  function refuse(code, why, extra) {
    stat.lastReason = code;
    fault(code);
    return Object.assign({
      ok: false, reason: code, why: why, at: nowAt(),
      round: null, idleRounds: 0, touched: [],
      warm: [], cooled: [], unknown: [],
      counts: { lines: 0, warm: 0, cooled: 0, unknown: 0 },
      touchKnown: false, touchWhy: '', clean: false, scannedRounds: []
    }, extra || {});
  }

  function view(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const round = num(o.round);
    if (round === null) {
      return refuse('round-absent', '没给当前轮次 —— 这不是「所有线都该冷却」，是这一问没有起点', { touchWhy: '不给 round 就没有窗口可算' });
    }
    // 没给窗口才用默认（DEFAULT_IDLE）；给了 0 是「明说了不查任何轮」，抬到下限 1 并如实报，
    // 不能拿 `|| defaultValue` 把它静默换成 6 —— 那等于替调用方把「不冷却」改成了「冷却 6 轮」。
    const rawIdle = num(o.idleRounds);
    const idleRounds = rawIdle === null ? DEFAULT_IDLE : Math.min(MAX_IDLE, Math.max(1, Math.floor(rawIdle)));

    const churn = WA.threadChurn;
    if (!churn || typeof churn.build !== 'function') {
      return refuse('churn-absent', '变更日志未装载（engines/thread-churn.js）—— 没有「这轮谁动过」，算不出「连续几轮没动」');
    }

    const ix = WA.threadIndex;
    if (!ix || typeof ix.build !== 'function') {
      return refuse('index-absent', '线轴索引未装载（engines/thread-index.js）—— 没有线的名单，冷却无对象');
    }
    let b = null;
    try { b = ix.build({ cap: 200 }); }
    catch (e) { return refuse('index-throw', '线轴索引抛错：' + clean(errOf(e), 120)); }
    if (!b || b.ok !== true) {
      return refuse(clean(String(b && b.reason), 40) || 'index-unavailable', '线轴索引没给出账 —— 没判');
    }
    const lines = Array.isArray(b.lines) ? b.lines : [];

    // 逐轮问「这一轮谁动过」，只需最近 idleRounds 轮；轮询有界（≤12 次只读查询）。
    const lastSeen = {};        // lineKey -> 最近一次被改动的轮次
    const blindOwners = [];     // 在 round 窗口下答不出话的 owner
    const scannedRounds = [];
    for (let k = 0; k < idleRounds; k++) {
      const R = round - k;
      let c = null;
      try { c = churn.build({ round: R }); }
      catch (e) { c = null; fault('churn-throw'); }
      if (!c || c.ok !== true) {
        // 某一轮问不出来 ⇒ 这一轮的「没人动」不可断言；如实记下，别把它当 0。
        fault('churn-window-miss');
        blindOwners.push({ round: R, why: clean(String(c && (c.reason || c.hint)), 80) || '这一轮没给账' });
        continue;
      }
      scannedRounds.push(R);
      (Array.isArray(c.rows) ? c.rows : []).forEach(function (r) {
        if (!r || typeof r !== 'object') return;
        const key = String(r.lineKey || '');
        if (!key) return;
        const rr = num(r.round);
        const seenAt = (rr === null) ? R : rr;   // 只有毫秒戳的行：按它出现的那一轮记
        if (!(key in lastSeen) || seenAt > lastSeen[key]) lastSeen[key] = seenAt;
      });
      (Array.isArray(c.blind) ? c.blind : []).forEach(function (x) {
        blindOwners.push({ round: R, owner: clean(x && (x.owner || x.source), 30), why: clean(x && (x.why || x.reason), 80) || '这个 owner 在 round 窗口下答不出' });
      });
    }

    // 「玩家触碰」只能是外部事实：本模块不记账，也不假装知道。
    const touchKnown = Array.isArray(o.touched);
    const touchedSet = {};
    (touchKnown ? o.touched : []).forEach(function (k) { const s = String(k == null ? '' : k).trim(); if (s) touchedSet[s] = true; });

    const warm = [], cooled = [], unknown = [];
    lines.forEach(function (l) {
      if (!l || typeof l !== 'object') return;
      const key = String(l.lineKey || '');
      if (!key) return;
      const seenAt = Object.prototype.hasOwnProperty.call(lastSeen, key) ? lastSeen[key] : null;
      if (touchedSet[key]) {
        warm.push({ lineKey: clean(key, 80), title: clean(l.title, 60), why: 'player-touched', lastChangedRound: seenAt });
        return;
      }
      if (seenAt !== null && seenAt > round - idleRounds) {
        warm.push({ lineKey: clean(key, 80), title: clean(l.title, 60), why: 'changed', lastChangedRound: seenAt });
        return;
      }
      // 没能覆盖满整个窗口（有轮次问不出来）⇒ 这条线的「没人动」判不了
      if (scannedRounds.length < idleRounds) {
        unknown.push({ lineKey: clean(key, 80), title: clean(l.title, 60), why: '窗口有 ' + (idleRounds - scannedRounds.length) + ' 轮问不出来，判不了它这 N 轮有没有被改过' });
        return;
      }
      cooled.push({ lineKey: clean(key, 80), title: clean(l.title, 60), lastChangedRound: seenAt, idleRounds: idleRounds });
    });

    stat.views++;
    stat.cooled += cooled.length;
    stat.warm += warm.length;
    stat.unknown = unknown.length;
    stat.lastReason = cooled.length ? 'cooled' : (unknown.length ? 'partial' : 'warm');

    return {
      ok: true,
      version: VERSION,
      at: nowAt(),
      round: round,
      idleRounds: idleRounds,
      touched: (touchKnown ? o.touched.slice() : []),
      warm: warm,
      cooled: cooled,
      unknown: unknown,
      blind: blindOwners,
      scannedRounds: scannedRounds,
      counts: { lines: lines.length, warm: warm.length, cooled: cooled.length, unknown: unknown.length },
      touchKnown: touchKnown,
      touchWhy: touchKnown
        ? '玩家触碰由调用方给（本面不记账，只按它复位）'
        : '本面不知道玩家碰过哪条线（全仓没有「玩家触碰」的账）—— 只按「世界最近 N 轮有没有改动它」降权',
      clean: cooled.length === 0,
      hint: '冷却只决定「这一轮注不注」：线一条都不删；玩家一碰就复位'
    };
  }

  WA.threadCooldown = {
    VERSION: VERSION,
    MAX_IDLE: MAX_IDLE,
    DEFAULT_IDLE: DEFAULT_IDLE,
    view: view,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-cooldown.js', { kind: 'engine', ver: VERSION });
  }
})();