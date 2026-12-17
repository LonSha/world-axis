/**
 * WorldAxis engines/theme-cycle-dedupe.js (v2.665.0) — R366-4 跨周期去重
 *
 * ── 它治什么（缺口，开工前先看现场）──────────────────────────
 *   `thread-dedupe` 只按 anchorRef **逐字相等**分组（同一件事被四本账各记一遍）；
 *   它答不了另一层重复：**换一个场景、换一件道具、换一套措辞，还是同一份感受**。
 *   于是角色十轮之后又在为同一件事感慨，读者只觉得「世界在原地打转」。
 *   缝合来源 PENDULUM v1.4.3 的 THEME_WINDOW=5 口径：新场景/新道具/新措辞 ≠ 新情感。
 *
 * ── 机制（一句说完）────────────────────────────────────
 *   `judge(next, recent)` 只认**根源**（root）与**内在需求**（need）两个字段：
 *     · 两边都有 root 且相同：
 *         - 两边都有 need 且不同 ⇒ new（需求变了，就是新的一份感受）；
 *         - 否则 ⇒ dup（同根源 ⇒ 同一份感受，换措辞不算新）。
 *     · 任一边缺 root ⇒ unjudged（**不猜**：没有根源就不判重复）。
 *     · root 不同 ⇒ new（即使措辞很像）。
 *   `similarity(a,b)`（二元组 Dice）只作**证据读数**随结果带出，不参与裁决。
 *
 * ── 否定式边界（每条都有判据咬）──────────────────────────
 *   ① **不删不合并**：只回裁决与「第几周期」，导出面没有 delete/merge。
 *   ② **缺 root 绝不判 dup**：负控制 —— 两边文字完全相同但都没 root ⇒ unjudged。
 *   ③ **同 root 换措辞仍是 dup**：负控制 —— 文字完全不像但 root 相同 ⇒ dup。
 *   ④ **输入只读**：不改 next / recent 的任何字段。
 *   ⑤ 纯函数：不写 store、不读时钟、不掷骰。
 *
 * ── 导出面 ──────────────────────────────────────────
 *   VERSION / WINDOW / trim / similarity / judge / buildBlock / stat / reset
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.669.0';
  const WINDOW = 5, BOX_CAP = 200;
  const stats = { calls: 0, dup: 0, new: 0, unjudged: 0, invalid: 0, reset: 0 };

  function trim(items) {
    const ks = Object.keys(items || {});
    if (ks.length <= BOX_CAP) return 0;
    const sorted = ks.map(function (k) {
      const it = items[k] || {};
      return { k: k, at: (typeof it.at === 'number' ? it.at : 0) };
    }).sort(function (a, b) { return a.at - b.at; });
    const drop = sorted.slice(0, ks.length - BOX_CAP);
    for (let i = 0; i < drop.length; i++) delete items[drop[i].k];
    return drop.length;
  }

  function norm(s) {
    return String(s == null ? '' : s).replace(/[\s\u3000]+/g, ' ').trim();
  }
  function rootOf(x) {
    if (x == null) return null;
    const s = norm(x).replace(/[\s\u3000]+/g, '').toLowerCase();
    return s || null;
  }
  function core(s) {
    return norm(s).replace(/[，。！？、；：""''（）()《》〈〉\[\]{}.,!?;:'"\-—_~`]+/g, '');
  }
  function bigrams(s) {
    const a = Array.from(core(s));
    if (a.length < 2) return a.length ? [a[0]] : [];
    const out = [];
    for (let i = 0; i + 1 < a.length; i++) out.push(a[i] + a[i + 1]);
    return out;
  }
  /** 二元组 Dice 系数。只作证据，不参与裁决。 */
  function similarity(a, b) {
    const A = bigrams(a), B = bigrams(b);
    if (!A.length || !B.length) return 0;
    const m = new Map();
    for (let i = 0; i < A.length; i++) m.set(A[i], (m.get(A[i]) || 0) + 1);
    let hit = 0;
    for (let i = 0; i < B.length; i++) {
      const n = m.get(B[i]) || 0;
      if (n > 0) { hit++; m.set(B[i], n - 1); }
    }
    return Math.round((2 * hit / (A.length + B.length)) * 1000) / 1000;
  }

  // v2.666.0（R367）：消费点的内存槽（不写 store）。无驱动 ⇒ 空串。
  let lastJudge = null;
  function remember(res) { lastJudge = res || null; return lastJudge; }
  function last() { return lastJudge; }
  function judge(next, recent, opts) {
    opts = opts || {};
    stats.calls += 1;
    const n = {
      text: norm(next && next.text),
      root: rootOf(next && next.root),
      need: rootOf(next && next.need)
    };
    if (!n.text) { stats.invalid += 1; return { verdict: 'invalid', reason: 'empty-text', sim: 0, of: null }; }
    const list = Array.isArray(recent) ? recent : [];
    const win = typeof opts.window === 'number' && opts.window > 0 ? opts.window : WINDOW;
    const tail = list.slice(-win);
    let best = null;
    for (let i = 0; i < tail.length; i++) {
      const r = tail[i] || {};
      const sim = similarity(n.text, r.text);
      if (!best || sim > best.sim) {
        best = {
          sim: sim, index: list.length - tail.length + i, cycle: r.cycle == null ? null : r.cycle,
          root: rootOf(r.root), need: rootOf(r.need)
        };
      }
    }
    if (!best) { stats.unjudged += 1; return { verdict: 'unjudged', reason: 'no-recent', sim: 0, of: null }; }
    const of = { index: best.index, cycle: best.cycle };
    let res;
    if (!n.root || !best.root) {
      res = { verdict: 'unjudged', reason: 'no-root', sim: best.sim, of: of };
    } else if (n.root !== best.root) {
      res = { verdict: 'new', reason: 'root-differs', sim: best.sim, of: of };
    } else if (n.need && best.need && n.need !== best.need) {
      res = { verdict: 'new', reason: 'need-differs', sim: best.sim, of: of };
    } else {
      res = { verdict: 'dup', reason: 'same-root', sim: best.sim, of: of };
    }
    stats[res.verdict] += 1;
    return res;
  }

  /** 下一轮提示。只有 dup 才出声（unjudged 是「不知道」，不是「重复」）。 */
  function buildBlock(res) {
    if (res === undefined) res = lastJudge;
    if (!res || res.verdict !== 'dup') return '';
    const cyc = res.of && res.of.cycle != null ? '第 ' + res.of.cycle + ' 周期' : '近期档案';
    return '\n【跨周期去重】' + cyc + '已表达过同一根源的感受（同一份感受，不是新的一份）。'
      + '本轮不要换措辞重报；若根源确实变了，先用 void 写明变化依据，再谈新的。';
  }

  function stat() {
    return {
      ok: true, ns: 'themeCycleDedupe', version: VERSION, window: WINDOW,
      calls: stats.calls, dup: stats.dup, new: stats.new,
      unjudged: stats.unjudged, invalid: stats.invalid
    };
  }
  function reset() {
    stats.calls = 0; stats.dup = 0; stats.new = 0;
    stats.unjudged = 0; stats.invalid = 0; stats.reset += 1;
    return { ok: true };
  }

  WA.themeCycleDedupe = {
    VERSION: VERSION, WINDOW: WINDOW,
    trim: trim, similarity: similarity, judge: judge, buildBlock: buildBlock,
    remember: remember, last: last,
    stat: stat, reset: reset
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/theme-cycle-dedupe.js', { kind: 'engine', ver: VERSION });
  }
})();