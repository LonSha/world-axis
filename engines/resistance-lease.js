/**
 * WorldAxis engines/resistance-lease.js (v2.665.0) — R366-5 状态即变化阻力（L 级 + 削/固 + 租约）
 *
 * ── 它治什么（缺口，开工前先看现场）──────────────────────────
 *   `mood-glide` 是**时间驱动**的：情绪按半衰期向基线回落（吵完架过几天自然淡）。
 *   但现实里还有另一半：**事件驱动** —— 有人反复戳同一个点，情绪不是「变强」，
 *   而是**越来越难改**（同样一句道歉，第一次有用，第五次没用）。本仓此前没有这一半。
 *   缝合来源 PENDULUM v1.4.3 下卷：`L` 不是情绪强度，是**改变它需要多少代价**；
 *   削（与根源相关的实际改善）与固（与根源相关的再次刺激）方向不对称；
 *   按强度发 2–6 轮租约，租约到期才重新评估。
 *
 * ── 机制（一句说完）────────────────────────────────────
 *   `create(L)` 建一条状态（L 0..5）；`harden` 让 L 升并续租；`soften` 让 L 降（降到 0 即清除）；
 *   `tick(state, seq)` 每回合一格租约，归零时 L 掉 1（地板 1），同一 seq 重复调用**不再动**。
 *   租约只由强度派生：strength 1..5 ⇒ 2..6 轮（不掷骰，可复核）。
 *
 * ── 否定式边界（每条都有判据咬）──────────────────────────
 *   ① **不掷骰**：没有 Math.random / Date.now；同输入永远同租约。
 *   ② **L 不是情绪强度**：`view()` 的文案点名；`harden` 与 `soften` 不对称（不是加减同一个数）。
 *   ③ **幂等 tick**：同一 seq 第二次调用返回 changed:false 且状态逐字相同。
 *   ④ **有界**：L 落在 0..5；eventLog 只留最近 8 条；容器 items 上界 200。
 *   ⑤ 纯函数：不改入参 state（返回新对象），不写 store。
 *
 * ── 导出面 ──────────────────────────────────────────
 *   VERSION / MIN / MAX / LEASE_MIN / LEASE_MAX / trim / create / leaseFor /
 *   harden / soften / tick / view / stat / reset
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.665.0';
  const MIN = 0, MAX = 5, LEASE_MIN = 2, LEASE_MAX = 6, LOG_CAP = 8, BOX_CAP = 200;
  const stats = { create: 0, harden: 0, soften: 0, tick: 0, expired: 0, cleared: 0, reset: 0 };
  // v2.666.0（R367）：消费点的内存槽（不写 store）。无驱动 ⇒ 空串。
  let lastState = null;
  function remember(st) { lastState = st || null; return lastState; }
  function last() { return lastState; }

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

  function clamp(n) {
    n = Math.round(Number(n));
    if (!isFinite(n)) return 0;
    return n < MIN ? MIN : n > MAX ? MAX : n;
  }
  function copy(st) {
    return {
      v: 1,
      L: clamp(st && st.L),
      lease: Math.max(0, Math.round(Number(st && st.lease) || 0)),
      seq: st && st.seq != null ? String(st.seq) : '',
      log: Array.isArray(st && st.log) ? st.log.slice(-LOG_CAP) : []
    };
  }
  function push(log, row) {
    const out = log.concat([row]);
    return out.length > LOG_CAP ? out.slice(out.length - LOG_CAP) : out;
  }
  function causeOf(input) {
    const c = input && input.cause;
    return c == null ? null : String(c).slice(0, 60);
  }

  function create(L) {
    stats.create += 1;
    return { v: 1, L: L == null ? 1 : clamp(L), lease: 0, seq: '', log: [] };
  }

  /** 租约只由强度派生：1→2、2→3、3→4、4→5、5→6。不掷骰。 */
  function leaseFor(input) {
    const s = clamp((input && input.strength) == null ? 1 : input.strength) || 1;
    return Math.min(LEASE_MAX, Math.max(LEASE_MIN, s + 1));
  }

  function harden(st, input) {
    input = input || {};
    const out = copy(st);
    const strength = clamp(input.strength == null ? 1 : input.strength) || 1;
    out.created = out.L <= 0;
    out.L = out.created ? 1 : clamp(out.L + strength);
    out.lease = leaseFor({ strength: strength });
    out.seq = '';
    out.log = push(out.log, { op: 'harden', strength: strength, L: out.L, lease: out.lease, cause: causeOf(input) });
    stats.harden += 1;
    return out;
  }

  function soften(st, input) {
    input = input || {};
    const out = copy(st);
    if (out.L <= 0) {
      return { ok: false, reason: 'no-state', state: out };
    }
    const depth = clamp(input.depth == null ? 1 : input.depth) || 1;
    out.L = clamp(out.L - depth);
    out.cleared = out.L === 0;
    out.lease = out.cleared ? 0 : Math.max(1, out.lease - 1);
    out.seq = '';
    out.log = push(out.log, { op: 'soften', depth: depth, L: out.L, lease: out.lease, cause: causeOf(input) });
    stats.soften += 1;
    if (out.cleared) stats.cleared += 1;
    return { ok: true, state: out, cleared: out.cleared };
  }

  /** 每回合一格。同一 seq 幂等（返回 changed:false，状态逐字不变）。 */
  function tick(st, seq) {
    const out = copy(st);
    stats.tick += 1;
    const key = seq == null ? '' : String(seq);
    if (key !== '' && key === out.seq) {
      return { ok: true, state: out, changed: false, expired: false, reason: 'same-round' };
    }
    if (key !== '') out.seq = key;
    let expired = false;
    if (out.lease > 0) {
      out.lease -= 1;
      if (out.lease === 0 && out.L > 0) {
        out.L = clamp(out.L - 1);
        expired = true;
        stats.expired += 1;
        out.log = push(out.log, { op: 'expire', L: out.L, lease: 0 });
      }
    }
    return { ok: true, state: out, changed: true, expired: expired, reason: expired ? 'expired' : 'tick' };
  }

  /** v2.666.0（R367）：注入块。无参读本轮 remember 的 state；没有 state ⇒ 空串（不占 token）。 */
  function buildBlock(st) {
    if (st === undefined) st = lastState;
    if (!st) return '';
    const L = clamp(st.L);
    if (L <= 0) return '';
    const word = ['', '很容易被说动', '需要一点实际理由', '要有与根源相关的改善才动', '很难改，除非根源变化', '几乎改不动，只认事实'][L];
    return '\n【改变阻力】当前 L=' + L + '（' + word + '）。L 是改变阻力，不是情绪强度；'
      + '除非根源有实际变化，不要用几句好话就把他劝动。';
  }
  function view(st) {
    const L = clamp(st && st.L);
    if (L <= 0) return '无状态（L=0）。';
    const word = ['', '很容易被说动', '需要一点实际理由', '要有与根源相关的改善才动', '很难改，除非根源变化', '几乎改不动，只认事实'][L];
    return 'L=' + L + '（' + word + '）· 租约剩 ' + (st && st.lease | 0) + ' 轮。'
      + 'L 是改变阻力，不是情绪强度。';
  }

  function stat() {
    return {
      ok: true, ns: 'resistanceLease', version: VERSION,
      min: MIN, max: MAX, leaseMin: LEASE_MIN, leaseMax: LEASE_MAX,
      calls: { create: stats.create, harden: stats.harden, soften: stats.soften, tick: stats.tick },
      expired: stats.expired, cleared: stats.cleared
    };
  }
  function reset() {
    stats.create = 0; stats.harden = 0; stats.soften = 0; stats.tick = 0;
    stats.expired = 0; stats.cleared = 0; stats.reset += 1;
    return { ok: true };
  }

  WA.resistanceLease = {
    VERSION: VERSION, MIN: MIN, MAX: MAX, LEASE_MIN: LEASE_MIN, LEASE_MAX: LEASE_MAX,
    trim: trim, create: create, leaseFor: leaseFor,
    harden: harden, soften: soften, tick: tick, view: view, buildBlock: buildBlock,
    remember: remember, last: last,
    stat: stat, reset: reset
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/resistance-lease.js', { kind: 'engine', ver: VERSION });
  }
})();