/**
 * WorldAxis engines/thread-dedupe.js (v2.654.0) — EXV40-14 线去重
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   四本账会把**同一件事**各记一遍：伏笔一条、悬案线索一条、市井怪谈一条。
 *   注入时它就被念三遍 —— 而读者并不知道这是同一件事，只会觉得「世界在原地打转」。
 *   现场唯一能判「同源」的机器可读凭据是 `thread-anchor` 钉下的 **anchorRef**
 *   （出处：事件 / 楼层 / 线索 id，钉第一次之后只读）。**没有别的凭据**：
 *   标题相似度、时间接近、阶段词相同，都不是「同源」，那是猜。
 *
 * ── 本模块只做两件事 ───────────────────────────────────────────────
 *   ① `groups()` — 按 anchorRef **逐字相等**分组，一组给一个 `keep`（只注一条）+ 其余「另有 N 处引用」；
 *   ② `stat()` — 看过几条、几组、省掉几次重复。
 *
 * ── 七条否定式边界 ─────────────────────────────────────────────────
 *   ① **不合并**：本模块只回答「注入时谁代表这一组」，**不动任何一条线**（EXV40-10 反过来的那条禁令）。
 *   ② **不按标题猜**：判同源只认 anchorRef 逐字相等。标题像、时间近、阶段词同 —— 都不算。
 *   ③ **没锚就不判**：`thread-anchor.build()` 缺席 / 没给账 / 这一行没钉锚 ⇒ 该行进 `unjudged[]`，
 *      不是「它没有同源」，而是「判不了」。
 *   ④ **锚断了要现形**：`alive === false`（anchor-broken）的组照实标记 —— 同源的凭据自己坏了。
 *   ⑤ **不排序、不评分**：组内按线轴给的顺序，第一条当 `keep`。
 *   ⑥ **有界**：`groups` 最多 `CAP` 组，超出报 `truncated/hidden`。
 *   ⑦ **零写**：不写 store、不改锚、不落盘；只读 `threadIndex.build()` 与 `threadAnchor.build()`。
 */

(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.654.0';
  const CAP = 40;

  const stat = { builds: 0, groups: 0, dups: 0, unjudged: 0, lastReason: '', faults: {} };

  function clean(v, n) { return typeof v === 'string' ? v.slice(0, n || 90) : ''; }
  function fault(code) { stat.faults[code] = (stat.faults[code] || 0) + 1; }
  function nowAt() {
    try {
      const t = Number(WA.clock && WA.clock.now('threadDedupe'));
      return Number.isFinite(t) ? t : 0;
    } catch (e) { return 0; }
  }
  function errOf(e) { return String((e && (e.message || e)) || 'unknown'); }

  function refuse(code, why) {
    stat.lastReason = code;
    fault(code);
    return {
      ok: false, reason: code, why: why, at: nowAt(),
      groups: [], keep: [], alsoIn: [], unjudged: [],
      counts: { lines: 0, grouped: 0, dups: 0, unjudged: 0 },
      anchorJudged: false, clean: false, truncated: false, hidden: 0
    };
  }

  /** 归一：只 trim。ref 是 id 形态，**不折小写**（那会把两个不同 id 判成同一个）。 */
  function normRef(v) { return String(v == null ? '' : v).trim(); }

  function groups(opt) {
    const o = (opt && typeof opt === 'object') ? opt : {};
    const cap = Math.min(CAP, Math.max(1, Math.floor(Number(o.cap)) || CAP));

    const ix = WA.threadIndex;
    if (!ix || typeof ix.build !== 'function') {
      return refuse('index-absent', '线轴索引未装载（engines/thread-index.js）—— 这不是「没有同源线」，是这一面判不了');
    }
    let b = null;
    try { b = ix.build({ cap: 200 }); }
    catch (e) { return refuse('index-throw', '线轴索引抛错：' + clean(errOf(e), 120)); }
    if (!b || b.ok !== true) {
      return refuse(clean(String(b && b.reason), 40) || 'index-unavailable', '线轴索引没给出账 —— 没判，不是没有同源');
    }
    const lines = Array.isArray(b.lines) ? b.lines : [];

    // 锚账：唯一能判同源的凭据。缺席即「判不了」，绝不退化成按标题猜。
    let anchorJudged = false;
    const refOf = {};
    const aliveOf = {};
    if (WA.threadAnchor && typeof WA.threadAnchor.build === 'function') {
      let a = null;
      try { a = WA.threadAnchor.build({ cap: 200 }); }
      catch (e) { a = null; fault('anchor-throw'); }
      if (a && a.ok === true && Array.isArray(a.rows)) {
        anchorJudged = true;
        a.rows.forEach(function (r) {
          if (!r || typeof r !== 'object') return;
          const k = String(r.lineKey || '');
          const ref = normRef(r.ref);
          if (!k || !ref) return;
          refOf[k] = ref;
          aliveOf[k] = (r.alive === undefined ? null : !!r.alive);
        });
      }
    }

    const unjudged = [];
    const byRef = {};
    const order = [];
    lines.forEach(function (l) {
      if (!l || typeof l !== 'object') return;
      const k = String(l.lineKey || '');
      const ref = refOf[k];
      if (!ref) {
        unjudged.push({
          lineKey: clean(k, 80),
          why: anchorJudged ? '这一行没钉锚（thread-anchor.pin 没被调用过）⇒ 判不了同源' : '锚账没给出账 ⇒ 判不了同源'
        });
        return;
      }
      if (!byRef[ref]) { byRef[ref] = { ref: ref, lineKeys: [], titles: [], alive: aliveOf[k] }; order.push(ref); }
      byRef[ref].lineKeys.push(clean(k, 80));
      byRef[ref].titles.push(clean(l.title, 60));
      if (aliveOf[k] === false) byRef[ref].alive = false;
    });

    const all = order.map(function (ref) {
      const g = byRef[ref];
      return {
        ref: g.ref,
        keep: g.lineKeys[0],
        lineKeys: g.lineKeys.slice(),
        titles: g.titles.slice(),
        count: g.lineKeys.length,
        alsoCount: g.lineKeys.length - 1,
        aliveBroken: g.alive === false
      };
    });
    const shown = all.slice(0, cap);
    const dups = all.reduce(function (s, g) { return s + g.alsoCount; }, 0);

    stat.builds++;
    stat.groups += shown.length;
    stat.dups += dups;
    stat.unjudged = unjudged.length;
    stat.lastReason = dups ? 'dups' : (unjudged.length ? 'partial' : 'ok');

    return {
      ok: true,
      version: VERSION,
      at: nowAt(),
      groups: shown,
      keep: all.map(function (g) { return g.keep; }),
      alsoIn: all.filter(function (g) { return g.alsoCount > 0; })
        .map(function (g) { return { ref: g.ref, keep: g.keep, also: g.lineKeys.slice(1), alsoCount: g.alsoCount }; }),
      unjudged: unjudged,
      counts: { lines: lines.length, grouped: order.length, dups: dups, unjudged: unjudged.length },
      anchorJudged: anchorJudged,
      clean: dups === 0,
      truncated: all.length > shown.length,
      hidden: Math.max(0, all.length - shown.length),
      hint: '去重只决定「注入时谁代表这一组」：线一条都没删，也一条都没合并'
    };
  }

  WA.threadDedupe = {
    VERSION: VERSION,
    CAP: CAP,
    groups: groups,
    stat: function () { return Object.assign({}, stat, { faults: Object.assign({}, stat.faults) }); }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/thread-dedupe.js', { kind: 'engine', ver: VERSION });
  }
})();