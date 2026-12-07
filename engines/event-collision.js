/**
 * WorldAxis engines/event-collision.js (v2.648.0) — EXV37-15 并行事件裁决
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   `parallel-events` 只把「同一时段发生的几件事」记成一张表，`temporal-lock`
 *   只管「这一轮跨了多少分钟」，`floor-order` 只管「谁先说」，`interrupt-cost`
 *   只记「抢了谁的话」——**没有任何一处回答「这两天同时发生的几件事，先演哪件」**。
 *   于是叙事层只能挑顺手的那件演，另一件静悄悄消失：不是没记，是没人裁。
 *
 * ── 机制（一句说完）────────────────────────────────────────────────
 *   每件事按三个量算一个 key —— **锁**（`temporal-lock.check(span)` 装不装得下）→
 *   **人**（`floor-order.rank()` 给出的在场者最高分）→ **名**（事件 id 字典序）。
 *   三层依次比较，末层用唯一 id 兜底 ⇒ **全序，永不并列**。
 *   败方的留痕交给 `interrupt-cost.cut()`（谁被谁挤掉、挤了多重）—— 不在这里另记一份。
 *
 * ── 缝合边界（否定式，每条都有判据咬）─────────────────────────────
 *   ① **不许并列**：`order()` 的每一行 `at` 严格递增，末层靠 id 兜底（负控：去掉 id 兜底必红）。
 *   ② **幂等**：同一对事件裁决两次，`order / winner / reason` 必须逐字相同（负控：改成随机必红）。
 *   ③ **败方必有留痕**：`collide()` 的 `landed.ok === true` 且 `interruptCost.state()` 里看得见；
 *      抢话引擎缺席就如实 `landed.ok:false`（负控：不落地必红）。
 *   ④ **锁只说不装得下**：`unlocked / disabled` 一律不参与裁决（fit=0），
 *      不许把「没锁」当成「优先」。
 *   ⑤ 有界：裁决日志最多 `CAP` 条；`order()` 最多收 `MAX_EVENTS` 件（与 `__BOUNDED_CAPS` 对齐）。
 *   ⑥ 只裁决不写台词：本模块不进正文，只回顺序、理由与留痕回执。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const STORE_KEY = 'eventCollision';
  const CAP = 24;          // 最近裁决记录（与 interrupt-cost 的 CAP 同数）
  const MAX_EVENTS = 24;   // order() 最多收几件
  const WEIGHT = { lock: 3, rank: 2, id: 1 };   // 裁决越硬，挤掉的那一下越重
  const stat = { collisions: 0, ordered: 0, byLock: 0, byRank: 0, byName: 0, faults: {} };
  let shadow = { rows: [] };
  function noteFault(r) { stat.faults[r] = (stat.faults[r] || 0) + 1; }
  function clean(v, max) {
    if (WA.inputGuard && typeof WA.inputGuard.text === 'function') return WA.inputGuard.text(v, max || 40);
    return String(v == null ? '' : v).slice(0, max || 40);
  }
  function numOf(v) { const n = Number(v); return isFinite(n) ? n : null; }
  // 壁钟兜底必须与时钟守卫**同行共现**（与 engines/era-shift.js 同款形状）：
  //   写成三元式会被「零裸调 Date.now()」判成裸调，而判据要问的是
  //   「这个兜底是不是紧贴时钟守卫」，不是「有没有 Date.now」—— 兜底本身是必要的。
  function nowAt() {
    try { return WA.clock.now('eventCollision'); } catch (e) { return Date.now(); }
  }
  function readAll() {
    try {
      const all = (WA.store && typeof WA.store.get === 'function') ? (WA.store.get() || {}) : {};
      const m = all[STORE_KEY];
      if (m && typeof m === 'object' && !Array.isArray(m)) return m;
      return shadow;
    } catch (e) { return shadow; }
  }
  function writeAll(m) {
    try {
      if (!WA.store || typeof WA.store.transact !== 'function') { shadow = m; return false; }
      WA.store.transact(function (d) { d[STORE_KEY] = m; return true; }, 'event:collision');
      return true;
    } catch (e) { shadow = m; return false; }
  }

  /** 把外部事件行收成内部形状（只留裁决要用的量）。 */
  function normEvent(raw) {
    const e = (raw && typeof raw === 'object') ? raw : {};
    const span = (e.span == null) ? null : numOf(e.span);
    return {
      id: clean(e.id, 40),
      title: clean(e.title, 60) || clean(e.id, 40),
      location: clean(e.location, 40),
      span: (span != null && span >= 0) ? span : null,
      persons: Array.isArray(e.persons) ? e.persons.filter(function (p) {
        return p && clean(p.who, 24);
      }).map(function (p) {
        return { who: clean(p.who, 24), status: Number(p.status) || 0, closeness: Number(p.closeness) || 0,
          urgency: Number(p.urgency) || 0, interrupted: Number(p.interrupted) || 0 };
      }) : []
    };
  }

  /**
   * 锁这一层：`fit` 三态 —— 1 装得下 / -1 装不下 / 0 不参与。
   * **没锁、关卡着、引擎缺席 ⇒ 0**：不许把「没锁」读成「优先」。
   */
  function lockFit(ev) {
    if (!WA.temporalLock || typeof WA.temporalLock.check !== 'function') {
      return { ok: false, reason: 'lock-absent', fit: 0 };
    }
    let c = null;
    try { c = WA.temporalLock.check(ev.span == null ? undefined : ev.span); } catch (e) { c = null; }
    if (!c || typeof c !== 'object') return { ok: false, reason: 'lock-absent', fit: 0 };
    if (c.ok === true) {
      const inLock = (c.reason === 'within-lock' || c.reason === 'frozen');
      return { ok: true, reason: String(c.reason || ''), fit: inLock ? 1 : 0 };
    }
    return { ok: true, reason: String(c.reason || 'lock-refused'), fit: -1,
      limit: c.limit, got: c.got };
  }

  /** 人这一层：`floor-order.rank()` 的在场者最高分。没在场者 ⇒ score:null（不参与）。 */
  function rankOf(ev) {
    if (!ev.persons.length) return { ok: true, score: null, top: null, why: '没有在场者' };
    if (!WA.floorOrder || typeof WA.floorOrder.rank !== 'function') {
      return { ok: false, reason: 'floor-absent', score: null, top: null };
    }
    let r = null;
    try { r = WA.floorOrder.rank({ people: ev.persons }); } catch (e) { r = null; }
    if (!r || r.ok !== true || !Array.isArray(r.order) || !r.order.length) {
      return { ok: false, reason: 'floor-refused', score: null, top: null };
    }
    // 取**最高分**而不是 order[0]：floor-order 的「不抢镜降档」会把第一名换位，
    //   但分数没变 —— 裁决要的是分，不是它那一轮的公道尺。
    let best = null;
    r.order.forEach(function (x) {
      const s = Number(x.score) || 0;
      if (!best || s > best.score) best = { who: x.who, score: s, why: String(x.why || '') };
    });
    return { ok: true, score: best ? best.score : 0, top: best, order: r.order };
  }

  function keyOf(ev) {
    const lf = lockFit(ev), rk = rankOf(ev);
    return { id: ev.id, fit: lf.fit, score: rk.score, lock: lf, rank: rk };
  }
  function scoreOf(k) { return (k.score == null) ? -1 : k.score; }
  /** 三层比较，末层 id 兜底 ⇒ 严格全序（反对称、可传递、不掷骰）。 */
  function cmp(x, y) {
    if (x.fit !== y.fit) return y.fit - x.fit;
    const xs = scoreOf(x), ys = scoreOf(y);
    if (xs !== ys) return ys - xs;
    return x.id < y.id ? -1 : (x.id > y.id ? 1 : 0);
  }
  function reasonOf(a, b) {
    if (a.fit !== b.fit) return 'lock-span';
    if (scoreOf(a) !== scoreOf(b)) return 'rank';
    return 'id';
  }
  function whyOf(k) {
    const bits = [];
    if (k.fit === 1) bits.push('时间锁里装得下');
    else if (k.fit === -1) bits.push('时间锁装不下（' + String((k.lock && k.lock.reason) || '') + '）');
    if (k.score != null) bits.push('在场者最高分 ' + k.score);
    if (!bits.length) bits.push('锁与人都不参与，按事件名定序');
    return bits.join('，');
  }

  /** 败方留痕：交给 interrupt-cost（不另记一份）。 */
  function land(w, l, kw, kl, reason) {
    if (!WA.interruptCost || typeof WA.interruptCost.cut !== 'function') {
      return { ok: false, reason: 'interrupt-absent' };
    }
    const by = (kw.rank && kw.rank.top && kw.rank.top.who) || '';
    const to = (kl.rank && kl.rank.top && kl.rank.top.who) || '';
    if (!by || !to) return { ok: false, reason: 'no-persons' };
    if (by === to) return { ok: false, reason: 'same-person' };
    const gap = Math.max(-3, Math.min(3, Math.round((scoreOf(kl) - scoreOf(kw)) / 3)));
    let r = null;
    try { r = WA.interruptCost.cut({ by: by, to: to, weight: WEIGHT[reason] || 1, statusGap: gap }); }
    catch (e) { r = null; }
    if (!r || r.ok !== true) return { ok: false, reason: String((r && r.reason) || 'cut-refused') };
    return { ok: true, by: by, to: to, weight: r.weight, statusGap: r.statusGap,
      resent: r.resent, drift: r.drift, authority: r.authority, because: String(r.because || '') };
  }
  function logRow(w, l, reason, landed) {
    const m = readAll();
    const rows = (m && Array.isArray(m.rows)) ? m.rows.slice() : [];
    rows.push({ at: nowAt(), winner: w.id, loser: l.id, reason: reason,
      landed: !!(landed && landed.ok === true) });
    while (rows.length > CAP) rows.shift();
    writeAll({ rows: rows });
  }

  /** 裁一对。必产出全序（不许并列），并给败方落一笔留痕。 */
  function collide(spec) {
    const s = (spec && typeof spec === 'object') ? spec : {};
    const ea = normEvent(s.a), eb = normEvent(s.b);
    const missing = [];
    if (!ea.id) missing.push('a.id');
    if (!eb.id) missing.push('b.id');
    if (missing.length) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields', missing: missing }; }
    if (ea.id === eb.id) { noteFault('same-event'); return { ok: false, reason: 'same-event', id: ea.id }; }
    const ka = keyOf(ea), kb = keyOf(eb);
    const aFirst = cmp(ka, kb) <= 0;
    const w = aFirst ? ea : eb, l = aFirst ? eb : ea;
    const kw = aFirst ? ka : kb, kl = aFirst ? kb : ka;
    const reason = reasonOf(kw, kl);
    stat.collisions++;
    if (reason === 'lock-span') stat.byLock++;
    else if (reason === 'rank') stat.byRank++;
    else stat.byName++;
    const landed = land(w, l, kw, kl, reason);
    const out = {
      ok: true, reason: reason,
      order: [
        { at: 1, id: w.id, title: w.title, fit: kw.fit, score: kw.score, why: '先：' + whyOf(kw) },
        { at: 2, id: l.id, title: l.title, fit: kl.fit, score: kl.score, why: '后：被挤到这一件后面（' + whyOf(kl) + '）' }
      ],
      winner: { id: w.id, title: w.title },
      loser: { id: l.id, title: l.title },
      landed: landed
    };
    logRow(w, l, reason, landed);
    return out;
  }

  /**
   * 把一批并行事件排成全序（同一时段只演一件）。
   * `opt.trace === true` 时对「第一名 vs 其余每一件」各落一笔打断留痕。
   */
  function order(list, opt) {
    const arr = Array.isArray(list) ? list : [];
    if (!arr.length) { noteFault('missing-fields'); return { ok: false, reason: 'missing-fields', missing: ['list'] }; }
    const evs = [], bad = [];
    arr.slice(0, MAX_EVENTS).forEach(function (x, i) { const e = normEvent(x); if (!e.id) bad.push(i); else evs.push(e); });
    if (bad.length) return { ok: false, reason: 'missing-fields', missing: ['id @' + bad.join(',')] };
    const seen = {}, uniq = [];
    evs.forEach(function (e) { if (seen[e.id]) return; seen[e.id] = true; uniq.push(e); });
    const keyed = uniq.map(function (e) { return { ev: e, k: keyOf(e) }; });
    keyed.sort(function (x, y) { return cmp(x.k, y.k); });
    const rows = keyed.map(function (z, i) {
      return { at: i + 1, id: z.ev.id, title: z.ev.title, fit: z.k.fit, score: z.k.score,
        why: (i === 0 ? '最先：' : '第 ' + (i + 1) + '：') + whyOf(z.k) };
    });
    stat.ordered++;
    const interrupted = rows.slice(1).map(function (r) {
      return { id: r.id, title: r.title, why: '同一时段只演一件，这件被排到后面' };
    });
    if (opt && opt.trace === true && keyed.length > 1) {
      for (let i = 1; i < keyed.length; i++) {
        const reason = reasonOf(keyed[0].k, keyed[i].k);
        const landed = land(keyed[0].ev, keyed[i].ev, keyed[0].k, keyed[i].k, reason);
        interrupted[i - 1].landed = landed;
        logRow(keyed[0].ev, keyed[i].ev, reason, landed);
      }
    }
    return { ok: true, count: rows.length, rows: rows,
      winner: { id: rows[0].id, title: rows[0].title }, interrupted: interrupted };
  }

  function read() {
    const m = readAll();
    const rows = (m && Array.isArray(m.rows)) ? m.rows : [];
    return { ok: true, cap: CAP, count: rows.length, recent: rows.slice(-CAP) };
  }
  function statView() { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }

  WA.eventCollision = {
    CAP: CAP, MAX_EVENTS: MAX_EVENTS, WEIGHT: Object.assign({}, WEIGHT),
    collide: collide, order: order, read: read, stat: statView
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('engines/event-collision.js', { kind: 'engine', ver: '2.648.0' });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/event-collision 已加载（2.648.0）');
})();