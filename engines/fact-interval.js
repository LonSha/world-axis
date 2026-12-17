/**
 * WorldAxis engines/fact-interval.js (v2.668.0) — V44-A4 事实区间（按时刻求值，不存当前值）
 *
 * ── 它治什么（缺口，开工前先看现场）────────────────────────────────
 *   本仓 746 台引擎绝大多数是**逐回合累积**：`state = f(state, turn)`。这类状态的病是
 *   不可逆的漂移——想知道「第 12 轮那一刻好感是多少」，只能翻存档；而存档里记的是
 *   「那一刻算出来的值」，一旦算法改过，旧读数就再也复现不出来。
 *
 * ── 机制（一句说完）────────────────────────────────
 *   事实不记「当前值」，记**区间**：`{fromOrder, toOrder, kind:'state'|'event'}`；
 *   `phaseOf(fact, at)` 是**纯函数**，任意时刻直接求值，不依赖任何累积历史。
 *   状态七态 / 事件三态，`holds(phase)` 只认 `starts` 与 `holds`。
 *
 * ── 来源登记（只取机制，不取代码）────────────────────────────
 *   OpenNovelWriter `web/src/lib/story-state-model.ts`（AGPL-3.0）的 `storyFactPhase`
 *   七态口径；以及 silky `app/src/motion/spring.rs`（Apache-2.0）那句
 *   「值只取决于此刻离切段的时刻多久」的闭式求值思想。实现本仓自写：
 *   区间端点语义、`overlaps`、`factsAt`、拒绝码都是新的。
 *
 * ── 七条边界 ──────────────────────────────────────────────
 *   ① **纯函数**：不读时钟、不掷骰、不碰存档；同样入参永远同样结果。
 *   ② **不存当前值**：本引擎没有任何「state.fondness = 42」这种字段，只有区间表。
 *   ③ **端点语义写死并测**：`starts`（就在这一刻开始）/ `ends`（就在这一刻结束，
 *      所以**不再成立**）—— 两者都在端点那一刻，靠 `holds` 区分。
 *   ④ **缺端点不当 0**：`fromOrder` 为 null ⇒「故事开始之前」，不是第 0 章。
 *   ⑤ **事件与状态分开**：事件的 `happens` 只在那一瞬；状态没有 `happens`。
 *   ⑥ **不发明事实**：`factsAt` 只过滤，不补默认值，不改入参数组。
 *   ⑦ **可解释**：`explain(fact, at)` 回一句人话（读面与日志都用它）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.669.0';
  const STATS = ['upcoming', 'starts', 'holds', 'ends', 'ended'];
  const EVENTS = ['upcoming', 'happens', 'happened'];

  function numOrNull(v) { return (v === null || v === undefined || v === '') ? null : (Number.isFinite(Number(v)) ? Number(v) : null); }
  function str(v) { return typeof v === 'string' ? v : (v == null ? '' : String(v)); }

  /** 事件 / 状态：由 `kind` 说，不从字段猜。 */
  function isEvent(fact) { return !!fact && str(fact.kind) === 'event'; }

  /**
   * 求某一时刻的事实状态。
   *   at 为 null ⇒「最后一次讲述之后」（现在）。
   */
  function phaseOf(fact, at) {
    const f = fact || {};
    const from = numOrNull(f.fromOrder);
    const to = numOrNull(f.toOrder);
    const t = numOrNull(at);
    if (isEvent(f)) {
      if (t === null || from === null) return 'happened';   // 没放时间的往事：已发生
      if (from > t) return 'upcoming';
      return from === t ? 'happens' : 'happened';
    }
    if (t === null) return to === null ? 'holds' : 'ended';
    if (from !== null && from > t) return 'upcoming';
    if (to !== null) {
      if (to < t) return 'ended';
      if (to === t) return 'ends';       // 结束那一刻就不算成立了
    }
    return (from !== null && from === t) ? 'starts' : 'holds';
  }

  /** 这一刻成立吗？只认 starts / holds。 */
  function holds(phase) { return phase === 'starts' || phase === 'holds'; }

  /** 这一刻这一批事实里成立的（顺序与入参一致，不改入参）。 */
  function factsAt(list, at) {
    const arr = Array.isArray(list) ? list : [];
    const out = [];
    for (let i = 0; i < arr.length; i++) {
      const p = phaseOf(arr[i], at);
      if (holds(p)) out.push(Object.assign({}, arr[i], { phase: p }));
    }
    return out;
  }

  /** 两条事实的区间是否重叠（事件按点算）。 */
  function overlaps(a, b) {
    const fa = numOrNull(a && a.fromOrder), ta = numOrNull(a && a.toOrder);
    const fb = numOrNull(b && b.fromOrder), tb = numOrNull(b && b.toOrder);
    const loA = fa === null ? -Infinity : fa, hiA = ta === null ? Infinity : ta;
    const loB = fb === null ? -Infinity : fb, hiB = tb === null ? Infinity : tb;
    if (isEvent(a) && isEvent(b)) return loA === loB;
    if (isEvent(a)) return loA >= loB && loA <= hiB;
    if (isEvent(b)) return loB >= loA && loB <= hiA;
    return loA <= hiB && loB <= hiA;
  }

  /** 一句人话（读面 / 日志）。 */
  function explain(fact, at) {
    const p = phaseOf(fact, at);
    const f = fact || {};
    const label = str(f.label || f.id || '这条事实').slice(0, 40);
    const atTxt = (at === null || at === undefined) ? '现在' : ('第 ' + Number(at) + ' 刻');
    if (p === 'upcoming') return label + '在' + atTxt + '还没开始';
    if (p === 'started' || p === 'starts') return label + '正好在' + atTxt + '开始';
    if (p === 'holds') return label + '在' + atTxt + '成立';
    if (p === 'ends') return label + '在' + atTxt + '结束（这一刻起不再成立）';
    if (p === 'ended') return label + '在' + atTxt + '已经结束';
    if (p === 'happens') return label + '就发生在' + atTxt;
    if (p === 'happened') return label + '在' + atTxt + '已经发生';
    return label + '：' + p;
  }

  WA.factInterval = {
    // v2.668.0：`STATES` 从出口撤掉 —— 零消费（内部用的是 STATS 这张表），
    //   按 o8/u4 的规矩：无消费者的导出不留在出口面上（不许靠登记表挂着当死债）。
    VERSION: VERSION, EVENTS: EVENTS,
    isEvent: isEvent, phaseOf: phaseOf, holds: holds, factsAt: factsAt,
    overlaps: overlaps, explain: explain,
    view: function (list, at) {
      const arr = Array.isArray(list) ? list : [];
      const by = {};
      for (let i = 0; i < arr.length; i++) { const p = phaseOf(arr[i], at); by[p] = (by[p] || 0) + 1; }
      return { total: arr.length, at: at === undefined ? null : at, phases: by, holding: factsAt(arr, at).length };
    },
    stat: function () { return { states: STATS.length, events: EVENTS.length }; }
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/fact-interval.js', { kind: 'engine', ver: VERSION });
  }
})();