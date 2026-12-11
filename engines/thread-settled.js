/**
 * WorldAxis engines/thread-settled.js (v2.654.0) — OPV40-12「已收的线」
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   余绪页原来八块讲的都是「还没收的东西」：伏笔、线头、能不能收、静默、打断、
 *   退场、前世、身后。**没有一块讲「已经收掉的那些线」，以及它们收掉时留下了什么。**
 *   而线轴「四态」里终态那一态本来就在账上，只是没人念。
 *
 * ── 判「已收」只用 owner 自己的终态词表 ─────────────────────────────
 *   现场有四本私账 + 暗流，各自的终态词**互不相同**，且**归 owner**：
 *     · `WA.threads.TERMINAL`   = ['resolved','abandoned']
 *     · `WA.foreshadow.TERMINAL`= ['triggered','recycled','dropped']
 *     · `eccentricThreads` 只有 STAGES / STAGE_LABELS —— **没有导出 TERMINAL**
 *     · `threadSprout` 只有 候选/进行中/噪点 —— **没有导出 TERMINAL**
 *     · 暗流（`state.currents`）没有 owner 模块，终态词只活在别处的本地表里
 *   所以本模块**不写第二份词表**（那是这仓最常咬的一种漂移）：能判的两本按 owner 的词表判，
 *   判不了的三本**如实进 `unjudged[]`**，写明「它没导出终态词表 ⇒ 已收与否没判」。
 *   把「没判」写成「没有已收的线」，就是本仓最常咬的那种谎。
 *
 * ── 余波（收掉时留下的那一句）只取 owner 自己写下的字段 ─────────────
 *     · threads    resolved → `answer`（结案答案）+ `basis` 条数（凭什么结的）
 *     · threads    abandoned→ `abandonReason`
 *     · foreshadow triggered→ `eventId`（兑现成哪件事）
 *     · foreshadow recycled → `recycleReason`
 *     · foreshadow dropped  → 没有字段（容量站剔掉的）⇒ 余波照实说「账上没留那一句」
 *   取不到就报空字符串并计数，**不拿标题冒充余波**。
 *
 * ── 五条否定式边界 ─────────────────────────────────────────────────
 *   ① **不复活**：本模块一个写口都没有（不调事务、不写键、不开线）；已收的线只读。
 *      「要接就回它自己的账上新开一条」由页面说，不由引擎偷偷把状态改回去。
 *   ② **不排序成故事**：按「收得最晚的在前」，同时间保持账上原序 —— 不按标题、不按评分。
 *   ③ **不猜**：见上，判不了的三本进 unjudged，不退化成「都没收」。
 *   ④ **不编余波**：字段缺席就是缺席，`closureKnown: false`。
 *   ⑤ **有界**：最多 `CAP` 条，超出报 `truncated/hidden`；读账失败进 `readFaults`。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const CAP = 64;
  const SHOW = 24;

  const stat = { builds: 0, settled: 0, active: 0, unjudged: 0, lastReason: '', faults: {} };

  function clean(v, n) {
    if (typeof v !== 'string') return '';
    return v.slice(0, n || 90);
  }
  function num(v) { const x = Number(v); return Number.isFinite(x) ? x : 0; }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try {
      const t = Number(WA.clock && WA.clock.now('threadSettled'));
      return Number.isFinite(t) ? t : 0;
    } catch (e) { return 0; }
  }
  function errOf(e) { return String((e && (e.message || e)) || 'unknown'); }

  /** 只认 owner **导出**的终态词表；没导出就返回 null（⇒ 这一本判不了，不猜）。 */
  function terminalSetOf(nsName) {
    const ns = WA[nsName];
    const t = ns && ns.TERMINAL;
    return Array.isArray(t) && t.length ? t.slice() : null;
  }

  function snap() {
    try { return (WA.store && typeof WA.store.get === 'function') ? WA.store.get() : null; }
    catch (e) { fault('store-throw'); return null; }
  }

  /** threads 的已收行：终态判定 + 余波字段（answer / abandonReason 两类）。 */
  function readThreads(term, out) {
    const s = out.state;
    const arr = Array.isArray(s.threads) ? s.threads : null;
    if (!arr) { out.absent.push({ owner: 'threads', why: 'state.threads 缺席' }); return; }
    arr.forEach(function (t, i) {
      if (!t || typeof t !== 'object') return;
      const st = clean(String(t.status || 'open'), 24);
      if (term.indexOf(st) < 0) { out.active++; return; }
      let closure = '';
      let closureFrom = '';
      if (st === 'resolved') { closure = clean(t.answer, 90); closureFrom = 'answer'; }
      else { closure = clean(t.abandonReason, 90); closureFrom = 'abandonReason'; }
      out.rows.push({
        lineKey: 'threads:' + clean(String(t.id || ('t' + i)), 60),
        owner: 'threads', title: clean(String(t.question || ''), 70) || '（这条线没有题目）',
        stage: st, stageWord: st,
        settledAt: num(t.resolvedAt || t.abandonedAt || t.updatedAt),
        closure: closure, closureFrom: closure ? closureFrom : '',
        closureKnown: !!closure,
        basis: Array.isArray(t.basis) ? t.basis.length : 0
      });
    });
  }

  /** foreshadow 的已收行：triggered / recycled / dropped 三种，余波字段各不相同。 */
  function readForeshadow(term, out) {
    const s = out.state;
    const mem = s.memory && typeof s.memory === 'object' ? s.memory : null;
    const arr = mem && Array.isArray(mem.foreshadows) ? mem.foreshadows : null;
    if (!arr) { out.absent.push({ owner: 'foreshadow', why: 'memory.foreshadows 缺席' }); return; }
    arr.forEach(function (f, i) {
      if (!f || typeof f !== 'object') return;
      const st = clean(String(f.status || 'waiting'), 24);
      if (term.indexOf(st) < 0) { out.active++; return; }
      let closure = '';
      let closureFrom = '';
      if (st === 'triggered') { closure = clean(f.eventId, 90); closureFrom = 'eventId'; }
      else if (st === 'recycled') { closure = clean(f.recycleReason, 90); closureFrom = 'recycleReason'; }
      else { closureFrom = ''; }   // dropped：容量站剔掉的，账上没留那一句
      out.rows.push({
        lineKey: 'foreshadow:' + clean(String(f.id || ('f' + i)), 60),
        owner: 'foreshadow', title: clean(String(f.content || f.title || ''), 70) || '（这条埋伏没有正文）',
        stage: st, stageWord: st,
        settledAt: num(f.resolvedAt || f.recycledAt || f.updatedAt),
        closure: closure, closureFrom: closure ? closureFrom : '',
        closureKnown: !!closure,
        basis: 0
      });
    });
  }

  /**
   * 判不了的三本：只数条目、**不列条目** —— 因为「哪条已收」正是本模块判不出来的事。
   * 数得出来就给数（页面可以说「另有 N 条没判」），数不出来就报 readFailed。
   */
  function countUnjudged(out) {
    const s = out.state;
    // eccentricThreads：没有 TERMINAL 导出
    let ecc = null;
    try { ecc = (WA.eccentricThreads && typeof WA.eccentricThreads.listThreads === 'function') ? WA.eccentricThreads.listThreads() : null; }
    catch (e) { fault('eccentric-read-failed'); ecc = null; }
    out.unjudged.push({
      owner: 'eccentric', file: 'engines/eccentric-threads.js',
      lines: Array.isArray(ecc) ? ecc.length : null,
      why: Array.isArray(ecc) ? '它没导出终态词表（只有 STAGES / STAGE_LABELS）—— 已收与否没判'
        : 'listThreads 读不出账 —— 连有几条都没判'
    });
    // threadSprout：没有 TERMINAL 导出
    let v = null;
    try { v = (WA.threadSprout && typeof WA.threadSprout.view === 'function') ? WA.threadSprout.view() : null; }
    catch (e) { fault('sprout-read-failed'); v = null; }
    const spLines = v ? ['candidates', 'live', 'noise'].reduce(function (n, k) {
      return n + (Array.isArray(v[k]) ? v[k].length : 0);
    }, 0) : null;
    out.unjudged.push({
      owner: 'sprout', file: 'engines/thread-sprout.js',
      lines: spLines,
      why: v ? '它没导出终态词表（只有 候选/进行中/噪点）—— 已收与否没判'
        : 'view 读不出账 —— 连有几条都没判'
    });
    // 暗流：没有 owner 模块，终态词只活在别处的本地表里
    const cur = Array.isArray(s.currents) ? s.currents.filter(function (c) { return c && c.kind !== 'seed'; }) : null;
    out.unjudged.push({
      owner: 'current', file: 'core/store.js（currents）',
      lines: cur ? cur.length : null,
      why: cur ? '暗流没有 owner 模块，终态词只在别处的本地表里 —— 已收与否没判'
        : 'state.currents 缺席 —— 连有几条都没判'
    });
  }

  function build(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    stat.builds++;
    const capRaw = Number(o.cap);
    const cap = Number.isFinite(capRaw) && capRaw > 0 ? Math.min(CAP, Math.floor(capRaw)) : SHOW;

    const s = snap();
    if (!s) {
      stat.lastReason = 'store-absent';
      fault('store-absent');
      return {
        ok: false, reason: 'store-absent', at: nowAt(),
        why: '世界快照读不出来 —— 这一栏没读，不是「没有已收的线」',
        rows: [], counts: { settled: 0, active: 0, unjudgedOwners: 0, unjudgedLines: 0 },
        judged: [], unjudged: [], readFaults: Object.assign({}, stat.faults)
      };
    }

    const out = { state: s, rows: [], active: 0, absent: [], unjudged: [] };
    const judged = [];

    const thTerm = terminalSetOf('threads');
    if (thTerm) { judged.push({ owner: 'threads', terminal: thTerm, from: 'WA.threads.TERMINAL' }); readThreads(thTerm, out); }
    else { out.absent.push({ owner: 'threads', why: 'WA.threads.TERMINAL 缺席（判不了终态词）' }); }

    const fsTerm = terminalSetOf('foreshadow');
    if (fsTerm) { judged.push({ owner: 'foreshadow', terminal: fsTerm, from: 'WA.foreshadow.TERMINAL' }); readForeshadow(fsTerm, out); }
    else { out.absent.push({ owner: 'foreshadow', why: 'WA.foreshadow.TERMINAL 缺席（判不了终态词）' }); }

    countUnjudged(out);

    // 收得最晚的在前；同一时刻保持账上原序（sort 稳定）
    const sorted = out.rows.slice().sort(function (a, b) { return (b.settledAt || 0) - (a.settledAt || 0); });
    const shown = sorted.slice(0, cap);
    const unjudgedLines = out.unjudged.reduce(function (n, u) { return n + (u.lines == null ? 0 : u.lines); }, 0);

    stat.settled = shown.length;
    stat.active = out.active;
    stat.unjudged = out.unjudged.length;
    stat.lastReason = shown.length ? 'settled' : 'none-settled';

    return {
      ok: true,
      rows: shown,
      counts: {
        settled: sorted.length,
        active: out.active,
        judgedOwners: judged.length,
        unjudgedOwners: out.unjudged.length,
        unjudgedLines: unjudgedLines
      },
      judged: judged,
      absent: out.absent,
      unjudged: out.unjudged,
      cap: cap,
      truncated: sorted.length > shown.length,
      hidden: Math.max(0, sorted.length - shown.length),
      readFaults: Object.assign({}, stat.faults),
      at: nowAt(),
      hint: '这里只读：已收的线在它自己的账上留着；要接就回那本账上新开一条，不在这里复活'
    };
  }

  WA.threadSettled = {
    VERSION: VERSION,
    CAP: CAP,
    build: build,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-settled.js', { kind: 'engine', ver: VERSION });
  }
})();
