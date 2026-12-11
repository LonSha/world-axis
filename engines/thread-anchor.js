/**
 * WorldAxis engines/thread-anchor.js (v2.654.0) — EXV40-11 因果锚
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   `causal` 结算因果链，`chrono` 记编年史 —— 两处都是**世界级**的。
 *   **线本身没有「最早的那条事实」**：一条线从哪件事长出来的，账上不留。
 *   于是后来改写的说法会**顶掉原始出处**：三次转述之后，「有人在河滩见过他」变成
 *   「他死在河滩」，而翻账本只能看到最后那一句。
 *
 * ── 本模块只做一件事：**第一次**钉住出处，此后只读 ──
 *   `pin({lineKey, ref, kind})` 落 `store.threadAnchors[lineKey] = {ref, kind, at, round}`。
 *   已经钉过的**不改**（返回 `already-pinned` 并回传原 ref）—— 「首次」是这个模块的全部意义：
 *   允许改写锚，就等于允许把出处换成对自己说法有利的那一条。
 *
 * ── 九条否定式边界（本模块存在的全部理由）──────────────────────────
 *   ① **首次即锁**：`pin` 对已存在的 lineKey 只回 `already-pinned`，绝不覆盖（专锁 A3/A4）。
 *   ② **只写 `store.threadAnchors`**：四源记录一个字段都不碰（专锁 C 段逐字比对）。
 *   ③ **不做实体链接**：`ref` 是调用方给的字符串，本模块**不解析、不猜它指哪条**。
 *   ④ **不给核对口就不判**：`build()` 没有 `resolve` 时 `judged:false`，
 *      悬空清单明说「没判」，**不冒充「全部有效」**（D3/D4）。
 *   ⑤ **有核对口就逐条点名**：`anchor-broken` 的条目一条不漏（D5/D6）。
 *   ⑥ **有界**：cap 默认 80，超出报 `truncated/hidden`。
 *   ⑦ **缺席逐条点名**：`threadAnchors` 不在就是「一条都没钉过」，与「读不到」分开写。
 *   ⑧ **零模型**：不猜因果、「因为 X 所以 Y」不是本模块的活。
 *   ⑨ **零时钟外写**：`at` 只读 clock，取不到落 0。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const CAP = 240;
  const KEY = 'threadAnchors';
  const stat = { pins: 0, already: 0, refused: 0, lastReason: '', faults: {} };

  function num(v) { if (v === null || v === undefined || v === '') return null; const x = Number(v); return Number.isFinite(x) ? x : null; }
  function clean(v, n) { return String(v == null ? '' : v).trim().slice(0, n || 120); }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try { const t = Number(WA.clock && WA.clock.now('threadAnchor')); return Number.isFinite(t) && t > 0 ? t : 0; }
    catch (e) { return 0; }
  }
  function round() { try { return WA.evolution && WA.evolution.roundOf ? WA.evolution.roundOf() : 0; } catch (e) { return 0; } }
  function snap() {
    try { return (WA.store && WA.store.get) ? (WA.store.get() || {}) : null; }
    catch (e) { return null; }
  }

  /**
   * 钉出处。**只钉第一次**。
   * `kind` 只是给人看的分类（`event` / `floor` / `lead` / `trace`），本模块不校验它指向什么。
   */
  function pin(spec) {
    const s0 = spec && typeof spec === 'object' ? spec : {};
    const lineKey = clean(s0.lineKey);
    const ref = clean(s0.ref);
    if (!lineKey || !ref) { stat.refused++; return { ok: false, reason: 'missing-anchor', why: '出处要有线（lineKey）也要有指到哪（ref）' }; }
    const s = snap();
    if (!s) { fault('store-absent'); return { ok: false, reason: 'store-absent' }; }

    const cur = (s[KEY] && typeof s[KEY] === 'object' && !Array.isArray(s[KEY])) ? s[KEY] : {};
    const had = cur[lineKey];
    if (had && clean(had.ref)) {
      // 首次即锁：不改回原值，也不接受「更新锚」这种说法。
      stat.already++;
      stat.lastReason = 'already-pinned';
      return { ok: true, reason: 'already-pinned', lineKey: lineKey, ref: clean(had.ref), kind: clean(had.kind, 20), kept: true };
    }

    const rec = { ref: ref, kind: clean(s0.kind, 20), at: nowAt(), round: round() };
    let wrote = false;
    try {
      if (WA.store && typeof WA.store.transact === 'function') {
        WA.store.transact(function (draft) {
          if (!draft[KEY] || typeof draft[KEY] !== 'object' || Array.isArray(draft[KEY])) draft[KEY] = {};
          if (!draft[KEY][lineKey]) draft[KEY][lineKey] = rec;   // 再判一次：并发里也不许覆盖
          return true;
        }, 'threadAnchor:pin');
        wrote = true;
      }
    } catch (e) { wrote = false; }
    if (!wrote) { fault('write-failed'); return { ok: false, reason: 'write-failed' }; }
    stat.pins++;
    stat.lastReason = 'pinned';
    return { ok: true, reason: 'pinned', lineKey: lineKey, ref: ref, kind: rec.kind, at: rec.at };
  }

  /** 读一条线的锚（只读）。 */
  function of(lineKey) {
    const k = clean(lineKey);
    if (!k) return null;
    const s = snap();
    const m = (s && s[KEY] && typeof s[KEY] === 'object') ? s[KEY] : {};
    const x = m[k];
    if (!x) return null;
    return { lineKey: k, ref: clean(x.ref), kind: clean(x.kind, 20), at: num(x.at), round: num(x.round) };
  }

  /**
   * 盘点。`opt.resolve(lineKey, ref)` 由调用方给 —— **不给就不判**。
   * 为什么不内置核对：锚可能指事件、楼层、线索、痕迹，四套 id 空间各不相同，
   * 内置换算等于在本模块里再造一个「什么算存在」的定义。
   */
  function build(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cap = Math.min(CAP, Math.max(1, Math.floor(num(o.cap) || 80)));
    const resolve = (typeof o.resolve === 'function') ? o.resolve : null;
    const s = snap();
    if (!s) { fault('store-absent'); return { ok: false, reason: 'store-absent', rows: [], counts: {}, absent: [{ source: 'store', why: '读不到世界快照' }], broken: [], cap: cap, truncated: false, hidden: 0 }; }

    const m = (s[KEY] && typeof s[KEY] === 'object' && !Array.isArray(s[KEY])) ? s[KEY] : null;
    if (!m) {
      return { ok: true, version: VERSION, at: nowAt(), rows: [], counts: { pinned: 0, checked: 0, broken: 0, judged: !!resolve },
        absent: [{ source: KEY, why: '一条锚都没钉过 —— 这不是「读不到」' }], broken: [], cap: cap, truncated: false, hidden: 0 };
    }

    const keys = Object.keys(m).sort();
    const rows = keys.map(function (k) {
      const x = m[k] || {};
      const ref = clean(x.ref);
      let alive = null;
      if (resolve && ref) {
        try { alive = !!resolve(k, ref); } catch (e) { alive = null; fault('resolve-threw'); }
      }
      return { lineKey: k, ref: ref, kind: clean(x.kind, 20), at: num(x.at), round: num(x.round), alive: alive };
    });
    const broken = rows.filter(function (r) { return r.alive === false; });
    const checked = rows.filter(function (r) { return r.alive !== null; }).length;
    const shown = rows.slice(0, cap);
    // 「没核成」也算没判：核对口给了但一条都没核成（或它抛错），不能因为「给过」就当判过了。
    const absent = checked ? [] : [{ source: 'resolve', why: resolve
      ? '核对口给了，但一条都没核成（它抛错了）⇒ 出处是否有效这一项**没判**'
      : '没给核对口 ⇒ 出处是否仍然有效**没判**（不是「全部有效」）' }];

    return {
      ok: true,
      version: VERSION,
      at: nowAt(),
      rows: shown,
      counts: {
        pinned: rows.length,
        checked: checked,
        broken: broken.length,
        judged: !!resolve,
        shown: shown.length
      },
      broken: broken.map(function (r) { return { lineKey: r.lineKey, ref: r.ref, code: 'anchor-broken' }; }),
      absent: absent,
      cap: cap,
      truncated: rows.length > shown.length,
      hidden: Math.max(0, rows.length - shown.length),
      hint: '锚只钉第一次；改写出处不是本模块允许的操作'
    };
  }

  WA.threadAnchor = {
    VERSION: VERSION,
    KEY: KEY,
    pin: pin,
    of: of,
    build: build,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-anchor.js', { kind: 'engine', ver: VERSION });
  }
})();