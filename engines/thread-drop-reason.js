/**
 * WorldAxis engines/thread-drop-reason.js (v2.654.0) — EXV40-09 弃置理由
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   `threadSprout.drop()` 把一条支线降级为「噪点」时**只改 stage**：
 *   `setStage(id, '噪点')` 之后，那条线为什么被放下，账上不留一个字。
 *   `ifIgnored` 不是答案 —— 它记的是「**放着会怎样**」（后果），不是「**为什么放**」（理由）。
 *   于是三个月后回看「这条线为什么没做下去」，只能凭记忆。
 *
 * ── 本模块做两件事 ──
 *   ① **码表真源**：四个理由码（见 `CODES`），`check()` 是唯一的判据入口。
 *      `thread-sprout.drop()` 直接调它 —— **不写第二份词表**（铁律 7）。
 *   ② **现状盘点**：`build()` 把已经降级的支线逐条读出来，标出「记了理由 / 没记 / 码不在表里」。
 *
 * ── 九条否定式边界（本模块存在的全部理由）──────────────────────────
 *   ① **不设「其他」兜底码**：四个码不够用就加第五个码，不许用 `other` 收一切 ——
 *      兜底码会让「记了理由」变成一句真话都算不上的形式主义。
 *   ② **未知码不静默接受**：`check('随便写的')` ⇒ `{ok:false, reason:'unknown-code'}`。
 *   ③ **零写**：本模块自己不 transact（真正落盘的写仍在 owner：`thread-sprout.drop`）。
 *   ④ **不补历史**：已经降级但没记理由的旧线，`build()` 报 `unrecorded`，
 *      **不按标题反推一个理由补上**（那等于替作者编动机）。
 *   ⑤ **不改 drop 的语义**：`drop` 仍然是「不删干净、留一条缺席痕迹」，本模块只管「带码」。
 *   ⑥ **有界**：cap 默认 80，超出报 `truncated/hidden`。
 *   ⑦ **缺席逐条点名**：`store.currents` 不在就写清（「没降级过任何线」≠「读不到」）。
 *   ⑧ **零模型**：不调模型、不猜动机。
 *   ⑨ **零时钟外写**：`at` 只读 clock，取不到落 0。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const CAP = 200;
  const stat = { builds: 0, checked: 0, refused: 0, lastReason: '', faults: {} };

  /**
   * 四个理由码。顺序即面板顺序。
   * 为什么是这四个：它们对应「一条线为什么没被接下去」的四种**可判的**情形 ——
   * 没人接（钩子抛出去没反应）、被顶掉（另一条线更该做）、放着过期（窗口关了）、
   * 玩家明确不接（玩家自己说了不）。其余情形都归不到这四类里时，**加一个码**，不加兜底。
   */
  const CODES = {
    'no-traction': '没人接：钩子抛出去没反应',
    'superseded': '被顶掉：另一条线更该做',
    'expired': '过期：能用的窗口关了',
    'player-declined': '玩家明确不接'
  };
  const ORDER = ['no-traction', 'superseded', 'expired', 'player-declined'];

  function num(v) { if (v === null || v === undefined || v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null; }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 90); }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try { const t = Number(WA.clock && WA.clock.now('threadDropReason')); return Number.isFinite(t) && t > 0 ? t : 0; }
    catch (e) { return 0; }
  }
  function snap() {
    try { return (WA.store && WA.store.get) ? (WA.store.get() || {}) : null; }
    catch (e) { return null; }
  }

  /** 判一个理由码。**唯一判据入口** —— `thread-sprout.drop` 也走这里。 */
  function check(code) {
    stat.checked++;
    const c = clean(code, 40);
    if (!c) { stat.refused++; return { ok: false, reason: 'missing-reason', allowed: ORDER.slice() }; }
    if (!CODES[c]) { stat.refused++; return { ok: false, reason: 'unknown-code', got: c, allowed: ORDER.slice() }; }
    return { ok: true, code: c, cn: CODES[c] };
  }

  function label(code) { const c = clean(code, 40); return CODES[c] || ''; }

  /** 盘点：已经降级的支线，理由记了没有、码在不在表里。只读。 */
  function build(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cap = Math.min(CAP, Math.max(1, Math.floor(num(o.cap) || 80)));
    const s = snap();
    if (!s) {
      fault('store-absent');
      return { ok: false, reason: 'store-absent', rows: [], counts: {}, absent: [{ source: 'store', why: '读不到世界快照' }],
        cap: cap, truncated: false, hidden: 0 };
    }
    if (!Array.isArray(s.currents)) {
      return { ok: true, version: VERSION, at: nowAt(), rows: [], counts: { dropped: 0, recorded: 0, unrecorded: 0, unknownCode: 0 },
        absent: [{ source: 'currents', why: 'store.currents 不在 —— 这局还没长过支线，不是「读不到」' }],
        cap: cap, truncated: false, hidden: 0 };
    }

    const dropped = s.currents.filter(function (c) { return c && c.kind === 'seed' && c.stage === '噪点'; });
    const all = dropped.map(function (c, i) {
      const raw = clean(c.dropReason, 40);
      const known = !!CODES[raw];
      return {
        lineKey: 'sprout:' + String(c.id || ('s' + i)),
        title: clean(c.title || c.hook, 70) || '',
        at: num(c.at),
        dropReason: raw || null,
        codeKnown: known,
        cn: known ? CODES[raw] : '',
        why: raw ? (known ? '' : '码不在码表里：' + raw) : '降级时没带理由码'
      };
    });
    const shown = all.slice(0, cap);
    const counts = {
      dropped: all.length,
      recorded: all.filter(function (x) { return !!x.dropReason && x.codeKnown; }).length,
      unrecorded: all.filter(function (x) { return !x.dropReason; }).length,
      unknownCode: all.filter(function (x) { return !!x.dropReason && !x.codeKnown; }).length
    };

    stat.builds++;
    stat.lastReason = (counts.unrecorded || counts.unknownCode) ? 'partial' : 'ok';
    return {
      ok: true,
      version: VERSION,
      at: nowAt(),
      rows: shown,
      counts: counts,
      byCode: ORDER.reduce(function (acc, k) { acc[k] = all.filter(function (x) { return x.dropReason === k; }).length; return acc; }, {}),
      absent: [],
      cap: cap,
      truncated: all.length > shown.length,
      hidden: Math.max(0, all.length - shown.length),
      hint: '已经降级却没记理由的旧线不补写：那是替作者编动机'
    };
  }

  WA.threadDropReason = {
    VERSION: VERSION,
    CODES: Object.assign({}, CODES),
    ORDER: ORDER.slice(),
    check: check,
    label: label,
    build: build,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-drop-reason.js', { kind: 'engine', ver: VERSION });
  }
})();