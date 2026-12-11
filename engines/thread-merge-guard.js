/**
 * WorldAxis engines/thread-merge-guard.js (v2.654.0) — EXV40-10 合并守卫
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   **没有任何一处拦「把两条线做成一条」。** `threads.js` 早就对**案内线索**立过
 *   「不许合并」的禁令，但**案与案之间**一个字的都没有：任何调用方只要把两条线的
 *   `stage` 改成一样、或把一条的线索搬进另一条，账上就只剩一条了 —— 而且**事后看不出来**。
 *   真正的危险不是「有人点合并按钮」（根本没有这个按钮），是「有人用改字段的方式静默合并」。
 *
 * ── 本模块的两件事 ──
 *   ① `merge(a, b)`：**永远拒收**。一个会说话的拒收口，比一个不存在的口子有用 ——
 *      它把「不许合并」变成可被测试、可被见证的契约（`reject-code-gate` 有见证可跑）。
 *   ② `link(a, b)`：表达「这两条相关」的唯一合法方式，写成**双向两条指针**，两侧原样留着。
 *      单向指针会让「A 与 B 相关」在只看 B 的读者那里消失。
 *
 * ── 九条否定式边界（本模块存在的全部理由）──────────────────────────
 *   ① **`merge` 永不写**：拒收返回前不碰 store（专锁用快照逐字比对钉住）。
 *   ② **`merge` 对任意两个不同 key 都拒收**：不因为「它们看起来是同一条」而放行 ——
 *      这种判断本身就是实体链接，而本仓一律不做实体链接。
 *   ③ **唯一被写的键是 `store.threadLinks`**：四源记录（`threads` / `memory.foreshadows` /
 *      `eccentricThreads` / `currents`）一个字段都不碰。「零写」在本模块的正确表述是
 *      **「只写自己那一本」**，不是「不写」。
 *   ④ **双向**：`link(a,b)` 落两条（`a→b` 与 `b→a`），`neighbors()` 两侧都能查到。
 *   ⑤ **幂等**：同一对重复 `link` ⇒ `already-linked`，不重复记账（账本不许膨胀）。
 *   ⑥ **不做实体链接**：`link` 只认调用方给的 key，不按标题/内容猜「这两条是不是一回事」。
 *   ⑦ **悬空要点名**：`build()` 逐条列出「一侧不在了」的 link，不静默当没连过。
 *   ⑧ **有界**：`build()` cap 默认 80，超出报 `truncated/hidden`。
 *   ⑨ **零时钟外写**：`at` 只读 clock，取不到落 0；不落 `Date.now`。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const CAP = 240;
  const KEY = 'threadLinks';
  const stat = { merges: 0, refused: 0, links: 0, lastReason: '', faults: {} };

  function num(v) { if (v === null || v === undefined || v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null; }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 120); }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try { const t = Number(WA.clock && WA.clock.now('threadMergeGuard')); return Number.isFinite(t) && t > 0 ? t : 0; }
    catch (e) { return 0; }
  }
  function snap() {
    try { return (WA.store && WA.store.get) ? (WA.store.get() || {}) : null; }
    catch (e) { return null; }
  }

  /**
   * 合并：**永远拒收**。两个 key 一样只是「没意义」，两个 key 不同才是「危险」——
   * 但两者都不放行，也都不写。
   */
  function merge(a, b) {
    stat.merges++;
    const ka = clean(a), kb = clean(b);
    if (!ka || !kb) { stat.refused++; return { ok: false, reason: 'missing-key', why: '合并要两个 key，缺一个就不是合并' }; }
    if (ka === kb) { stat.refused++; return { ok: false, reason: 'same-line', why: '同一条线与自己合并没有意义' }; }
    stat.refused++;
    return {
      ok: false,
      reason: 'merge-forbidden',
      a: ka,
      b: kb,
      why: '两条线不许合成一条：合并不可逆（线索/日期/来源会一起没），且事后无法拆回。'
        + '要表达「这两条相关」，用 link()：两侧原样留着，各留一条指针。'
    };
  }

  /** 读写邻居：只读 `threadLinks`。 */
  function neighbors(key) {
    const k = clean(key);
    if (!k) return [];
    const s = snap();
    const arr = (s && Array.isArray(s[KEY])) ? s[KEY] : [];
    const out = [];
    arr.forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      if (clean(x.from) === k) out.push(clean(x.to));
    });
    return out;
  }

  /**
   * 连一条「相关」：双向两条，写在自己那一本账上。
   * 只认调用方给的 key —— **不按标题/内容猜**「这两条是不是一回事」（那是实体链接，本仓不做）。
   */
  function link(spec) {
    const s0 = spec && typeof spec === 'object' ? spec : {};
    const ka = clean(s0.a), kb = clean(s0.b);
    if (!ka || !kb) { stat.refused++; return { ok: false, reason: 'missing-key' }; }
    if (ka === kb) { stat.refused++; return { ok: false, reason: 'same-line' }; }
    const s = snap();
    if (!s) { fault('store-absent'); return { ok: false, reason: 'store-absent' }; }

    const cur = Array.isArray(s[KEY]) ? s[KEY] : [];
    const has = function (from, to) {
      return cur.some(function (x) { return x && clean(x.from) === from && clean(x.to) === to; });
    };
    if (has(ka, kb) && has(kb, ka)) { stat.lastReason = 'already-linked'; return { ok: true, reason: 'already-linked', a: ka, b: kb }; }

    const at = nowAt();
    let wrote = false;
    try {
      if (WA.store && typeof WA.store.transact === 'function') {
        WA.store.transact(function (draft) {
          const arr = Array.isArray(draft[KEY]) ? draft[KEY] : (draft[KEY] = []);
          const ex = function (from, to) {
            return arr.some(function (x) { return x && clean(x.from) === from && clean(x.to) === to; });
          };
          if (!ex(ka, kb)) arr.push({ from: ka, to: kb, at: at });
          if (!ex(kb, ka)) arr.push({ from: kb, to: ka, at: at });
          return true;
        }, 'threadMergeGuard:link');
        wrote = true;
      }
    } catch (e) { wrote = false; }
    if (!wrote) { fault('write-failed'); return { ok: false, reason: 'write-failed' }; }
    stat.links++;
    stat.lastReason = 'linked';
    return { ok: true, reason: 'linked', a: ka, b: kb, mirror: true, at: at };
  }

  /** 盘点：成对读回来（同一对只报一次），并逐条点名「一侧不在了」的悬空指针。 */
  function build(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cap = Math.min(CAP, Math.max(1, Math.floor(num(o.cap) || 80)));
    const s = snap();
    if (!s) { fault('store-absent'); return { ok: false, reason: 'store-absent', rows: [], counts: {}, absent: [{ source: 'store', why: '读不到世界快照' }], cap: cap, truncated: false, hidden: 0 }; }

    const arr = Array.isArray(s[KEY]) ? s[KEY] : [];
    const seen = {};
    const pairs = [];
    arr.forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      const a = clean(x.from), b = clean(x.to);
      if (!a || !b || a === b) return;
      const id = (a < b) ? (a + '|' + b) : (b + '|' + a);
      if (seen[id]) return;
      seen[id] = true;
      pairs.push({ id: id, a: (a < b ? a : b), b: (a < b ? b : a), at: num(x.at) });
    });

    // 一侧不在了 ⇒ 悬空。只在能读到线轴时判；读不到就明说「没判」。
    const alive = {};
    let judged = false;
    try {
      if (WA.threadIndex && typeof WA.threadIndex.build === 'function') {
        const ix = WA.threadIndex.build({ cap: 200 });
        if (ix && ix.ok === true) {
          judged = true;
          (ix.lines || []).forEach(function (l) { if (l && l.lineKey) alive[String(l.lineKey)] = true; });
        }
      }
    } catch (e) { fault('index-read-failed'); }

    const rows = pairs.map(function (p) {
      const aOk = judged ? !!alive[p.a] : null;
      const bOk = judged ? !!alive[p.b] : null;
      return Object.assign({}, p, {
        aAlive: aOk, bAlive: bOk,
        dangling: judged ? (!aOk || !bOk) : null
      });
    });
    const dangling = rows.filter(function (r) { return r.dangling === true; });
    const shown = rows.slice(0, cap);

    return {
      ok: true,
      version: VERSION,
      at: nowAt(),
      rows: shown,
      counts: { links: arr.length, pairs: rows.length, shown: shown.length, dangling: dangling.length, judged: judged },
      dangling: dangling.map(function (r) { return { pair: r.id, missing: (r.aAlive ? r.b : r.a) }; }),
      absent: judged ? [] : [{ source: 'threadIndex', why: '线轴读不到 ⇒ 悬空指针这一项**没判**（不是「没有悬空」）' }],
      cap: cap,
      truncated: rows.length > shown.length,
      hidden: Math.max(0, rows.length - shown.length),
      hint: '相关用 link 记双向指针；合并永远拒收'
    };
  }

  WA.threadMergeGuard = {
    VERSION: VERSION,
    KEY: KEY,
    merge: merge,
    link: link,
    neighbors: neighbors,
    build: build,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-merge-guard.js', { kind: 'engine', ver: VERSION });
  }
})();