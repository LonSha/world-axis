/**
 * WorldAxis engines/thread-deadline.js (v2.654.0) — EXV40-04 线期限（到期压力）
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   到期压力分散在三处，且每处只认自己那本账：
 *     · `suspense-read`  —— 悬念簿逾期 + 伏笔过期 + 已引爆危机（**只报已过期那批**，
 *                            且它只认三本账，怪谈/支线/悬案/暗流不进它的视野）；
 *     · `payoff-deadline` —— 给伏笔种子定期限、记回收（**写口**，不是读数）；
 *     · `time-ledger.deadline()` —— 故事时间侧的「近期限」，锚是另一套。
 *   **没有一处**把五本线账摆在一起回答：「这些线里，哪几条真带到期锚，哪几条根本没法算」。
 *
 * ── 本模块只做一件事 ───────────────────────────────────────────────
 *   只读合成一张**到期压力表**：有锚的线给出「逾期多久」（毫秒 + 天数），
 *   没锚的 owner **逐个认账**（`no-anchor`）。
 *
 * ── 九条否定式边界（本模块存在的全部理由）──────────────────────────
 *   ① **零写**：不读后写、不 store.transact、不改任何 owner 的字段。
 *   ② **不猜天数**：没有锚就是 `no-anchor`，不按「埋了多久」倒推一个期限。
 *   ③ **不自造时间**：`at` 只读 `WA.clock.now`；取不到就传 undefined 给 owner
 *      （让 owner 用自己的时钟），本模块**不落 `Date.now()`**。
 *   ④ **不改单位**：owner 给的毫秒原样保留（`overdueMs`），天数只是取整换算（`overdueDays`），
 *      两个都出 —— 只给天数会把「逾期 3 小时」抹成 0。
 *   ⑤ **不合并**：伏笔的 staleBy 与悬念簿的 overdueBy 是两套口径，各占一行，不取最大、不求和。
 *   ⑥ **不冒充全表**：`foreshadow.check` 只给「过期未推进」那批；没过期的不在这里，如实标 `onlyExpired`。
 *   ⑦ **缺席逐条点名**：读口不在就写清是哪一条，不静默当 0。
 *   ⑧ **有界**：`cap` 默认 200，超出报 `truncated/hidden`。
 *   ⑨ **零模型**：纯本地读数合成。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const CAP = 200;
  const DAY_MS = 24 * 60 * 60 * 1000;
  const OWNERS = ['foreshadow', 'threads', 'eccentric', 'sprout', 'current', 'suspense'];

  /** 每个 owner 的锚口径（机器可读：UI 与诊断读这张表，不各自猜）。 */
  const ANCHOR = {
    foreshadow: 'staleBy + dueAt（foreshadow.check 的过期差值 / payoffDeadline 的期限）',
    threads: 'none',
    eccentric: 'none',
    sprout: 'none',
    current: 'none',
    suspense: 'overdueBy（suspense-ledger.overdue 的逾期差值）'
  };
  const WHY_NONE = {
    threads: '悬案只有立案与线索，没有到期字段（立案不设期限）',
    eccentric: '市井怪谈按 stage 推进，没有到期字段',
    sprout: '支线萌芽按 候选/进行中/噪点 分栏，没有到期字段',
    current: '暗流按 stage 与 visibility 推进，没有到期字段'
  };

  const stat = { builds: 0, rows: 0, absent: 0, lastReason: '', faults: {} };

  function num(v) {
    // null / undefined / '' 一律保持「没有」——`Number(null)` 是 0，会把「没时钟」算成「刚到 0 毫秒」。
    if (v === null || v === undefined || v === '') return null;
    const x = Number(v);
    return Number.isFinite(x) ? x : null;
  }
  function clean(v, n) { return typeof v === 'string' ? v.slice(0, n || 90) : ''; }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try {
      const t = Number(WA.clock && WA.clock.now('threadDeadline'));
      return Number.isFinite(t) && t > 0 ? t : null;
    } catch (e) { return null; }
  }
  function snap() {
    try { return (WA.store && WA.store.get) ? (WA.store.get() || {}) : null; }
    catch (e) { return null; }
  }
  function row(owner, key, title, anchor, overdueMs, extra) {
    const ms = num(overdueMs);
    return Object.assign({
      owner: owner, key: key, title: clean(title), anchor: anchor,
      overdueMs: ms, overdueDays: ms === null ? null : Math.floor(ms / DAY_MS)
    }, extra || {});
  }

  function build(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cap = Math.min(CAP, Math.max(1, Math.floor(num(o.cap) || CAP)));
    const at = (num(o.at) !== null) ? num(o.at) : nowAt();
    const s = snap();
    const rows = [], absent = [], owners = {};
    OWNERS.forEach(function (k) { owners[k] = { anchor: ANCHOR[k], rows: 0, live: null }; });

    // ── foreshadow：过期差值（owner 只报过期那批）+ payoffDeadline 的真期限 ──
    let fsSeen = false;
    if (WA.foreshadow && typeof WA.foreshadow.check === 'function') {
      let c = null;
      try { c = (at === null) ? WA.foreshadow.check() : WA.foreshadow.check(at); } catch (e) { c = null; fault('foreshadow-check'); }
      if (c && c.ok === true && Array.isArray(c.rows)) {
        fsSeen = true;
        c.rows.forEach(function (r) {
          if (!r) return;
          const stale = num(r.staleBy);
          rows.push(row('foreshadow', 'foreshadow:' + String(r.id || ''), r.content, 'staleBy',
            stale, { status: String(r.status || ''), onlyExpired: true, source: 'foreshadow.check' }));
        });
      } else {
        absent.push({ source: 'foreshadow', why: (c && (c.reason || c.hint)) || 'check() 未返回 ok' });
      }
    } else {
      absent.push({ source: 'foreshadow', why: 'WA.foreshadow.check 缺席' });
    }
    // payoffDeadline 的期限存在 store 里；这里**只读**它的账（它自己是写口）。
    if (s && s.payoffDeadline && s.payoffDeadline.due && typeof s.payoffDeadline.due === 'object') {
      fsSeen = true;
      Object.keys(s.payoffDeadline.due).forEach(function (id) {
        const d0 = s.payoffDeadline.due[id] || {};
        const dueAt = num(d0.dueAt);
        if (dueAt === null) return;
        const ref = (at === null) ? null : (at - dueAt);
        // 不改符号：负数表示「还没到期」，如实给「差多少」，不夹到 0（夹 0 会把它算成「刚到期」）。
        rows.push(row('foreshadow', 'foreshadow:' + id, '', 'dueAt',
          ref,
          { status: 'dueAt', onlyExpired: false, dueAt: dueAt, dueDays: num(d0.days), source: 'store.payoffDeadline.due' }));
      });
    }
    if (!fsSeen && !absent.some(function (x) { return x.source === 'foreshadow'; })) {
      absent.push({ source: 'foreshadow', why: '两处读口都在场但都没有行（不是「没有过期的伏笔」）' });
    }

    // ── suspense：悬念簿逾期（口径与伏笔不同，单独占行） ──
    if (WA.suspenseLedger && typeof WA.suspenseLedger.overdue === 'function') {
      let od = null;
      try { od = (at === null) ? WA.suspenseLedger.overdue() : WA.suspenseLedger.overdue({ at: at }); }
      catch (e) { od = null; fault('suspense-overdue'); }
      if (od && od.ok === true && Array.isArray(od.rows)) {
        od.rows.forEach(function (r) {
          if (!r || r.overdue !== true) return;
          rows.push(row('suspense', 'suspense:' + String(r.id || ''), r.what || r.who, 'overdueBy',
            num(r.overdueBy), { kind: String(r.kind || ''), dueAt: num(r.dueAt), onlyExpired: true, source: 'suspense-ledger.overdue' }));
        });
      } else {
        absent.push({ source: 'suspense', why: (od && (od.reason || od.hint)) || 'overdue() 未返回 ok' });
      }
    } else {
      absent.push({ source: 'suspense', why: 'WA.suspenseLedger.overdue 缺席' });
    }

    // ── 四本没有到期锚的账：只报「有多少条活着」，并写清为什么算不了 ──
    if (s && WA.threads && typeof WA.threads.listView === 'function') {
      let lv = null;
      try { lv = WA.threads.listView({ cap: 64 }); } catch (e) { lv = null; fault('threads-listview'); }
      if (lv && lv.ok === true) {
        owners.threads.live = (lv.rows || []).filter(function (t) { return t && (t.status === 'open' || t.status === 'stalled'); }).length;
        owners.threads.rows = 0;
      } else {
        absent.push({ source: 'threads', why: (lv && lv.reason) || 'listView 未返回 ok' });
      }
    } else {
      absent.push({ source: 'threads', why: 'WA.threads.listView 缺席（或无 store）' });
    }
    if (s && WA.eccentricThreads && typeof WA.eccentricThreads.listThreads === 'function') {
      let arr = null;
      try { arr = WA.eccentricThreads.listThreads(); } catch (e) { arr = null; fault('eccentric-list'); }
      if (Array.isArray(arr)) {
        owners.eccentric.live = arr.filter(function (t) { return t && t.stage !== 'settled'; }).length;
      } else {
        absent.push({ source: 'eccentric', why: 'listThreads 抛错或非数组' });
      }
    } else {
      absent.push({ source: 'eccentric', why: 'WA.eccentricThreads.listThreads 缺席（或无 store）' });
    }
    if (s && WA.threadSprout && typeof WA.threadSprout.view === 'function') {
      let v = null;
      try { v = WA.threadSprout.view(); } catch (e) { v = null; fault('sprout-view'); }
      if (v && typeof v === 'object') {
        const bucket = function (k) { return Array.isArray(v[k]) ? v[k].length : 0; };
        owners.sprout.live = bucket('candidates') + bucket('live');
      } else {
        absent.push({ source: 'sprout', why: 'threadSprout.view 未返回对象' });
      }
    } else {
      absent.push({ source: 'sprout', why: 'WA.threadSprout.view 缺席（或无 store）' });
    }
    const currents = (s && Array.isArray(s.currents)) ? s.currents : null;
    if (currents) {
      const TERMINAL = ['已结束', 'closed', '已结案', '终局', 'recycled', 'dropped'];
      owners.current.live = currents.filter(function (c) {
        return c && typeof c === 'object' && c.kind !== 'seed' && TERMINAL.indexOf(String(c.stage || '')) < 0;
      }).length;
    } else {
      absent.push({ source: 'current', why: 'store.currents 缺席（或无 store）' });
    }
    ['threads', 'eccentric', 'sprout', 'current'].forEach(function (k) {
      if (owners[k].live !== null) owners[k].whyNone = WHY_NONE[k];
    });

    rows.forEach(function (r) { owners[r.owner].rows = (owners[r.owner].rows || 0) + 1; });
    rows.sort(function (a, b) {
      const am = a.overdueMs === null ? -1 : a.overdueMs;
      const bm = b.overdueMs === null ? -1 : b.overdueMs;
      if (am !== bm) return bm - am;
      return String(a.key) < String(b.key) ? -1 : 1;
    });
    const shown = rows.slice(0, cap);
    const over = rows.filter(function (r) { return r.overdueMs !== null && r.overdueMs > 0; });
    const noAnchor = ['threads', 'eccentric', 'sprout', 'current']
      .reduce(function (a, k) { return a + (owners[k].live || 0); }, 0);

    stat.builds++;
    stat.rows += shown.length;
    stat.absent = absent.length;
    stat.lastReason = absent.length ? 'partial' : 'ok';

    return {
      ok: true,
      version: VERSION,
      at: at === null ? 0 : at,
      atKnown: at !== null,
      rows: shown,
      owners: owners,
      counts: {
        rows: rows.length,
        overdue: over.length,
        worstDays: over.length ? Math.max.apply(null, over.map(function (r) { return r.overdueDays || 0; })) : 0,
        noAnchor: noAnchor,
        anchoredOwners: Object.keys(owners).filter(function (k) { return ANCHOR[k] !== 'none' && owners[k].rows > 0; }).length
      },
      absent: absent,
      cap: cap,
      truncated: rows.length > shown.length,
      hidden: Math.max(0, rows.length - shown.length)
    };
  }

  WA.threadDeadline = {
    VERSION: VERSION,
    OWNERS: OWNERS.slice(),
    ANCHOR: Object.assign({}, ANCHOR),
    build: build,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-deadline.js', { kind: 'engine', ver: VERSION });
  }
})();