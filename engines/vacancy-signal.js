/**
 * WorldAxis engines/vacancy-signal.js (v2.665.0) — R366-1 空位调度（枯竭计时）
 *
 * ── 它治什么（缺口，开工前先看现场）──────────────────────────
 *   `intent-board` 答的是「他在图什么、卡在哪一步」，但它**不回答「他多久没有新的图了」**。
 *   于是角色可以守着一件旧事过二十轮，面板上看仍然一切正常 —— 它不是没意图，
 *   是**意图枯竭了而没人提醒**。缝合来源 LATENT v1.6.0-alpha.7 的 vacancyClock /
 *   vacancyPlan（只取口径，不搬代码：那边判「空位」，这边判「同一件旧事占着唯一的位」）。
 *
 * ── 机制（一句说完）────────────────────────────────────
 *   `advance(prev, {items, mode})` 推进一回合：**一个槽位只有一件在办事项**时才计时；
 *   槽位 = `single`（全场唯一在办）或 `o:<owner>`（某角色名下唯一在办）。
 *   同一件事连续占位 `LIGHT=4` 轮 ⇒ 轻提醒；`STRONG=8` 轮 ⇒ 重提醒。
 *   技术容量到 `CAP=12` ⇒ 一个字都不说（该起念的时候起念，不是该硬塞的时候硬塞）。
 *
 * ── 否定式边界（每条都有判据咬）──────────────────────────
 *   ① **不新建意图**：本模块没有任何写口，只回信号；导出面里没有 add/new/commit。
 *   ② **不猜该想什么**：信号只带 level / rounds / owner / id，不带主题、不带文案建议。
 *   ③ **换事就归零**：事项 id 一变，该槽位 rounds 归零（旧事的计时不继承给新事）。
 *   ④ **模式外的槽位不出声**：single 档不看 o:*，multi 档不看 single。
 *   ⑤ 纯函数：`advance` 不改入参（prev 与 items 都只读），返回新对象。
 *
 * ── 导出面 ──────────────────────────────────────────
 *   VERSION / LIGHT / STRONG / CAP / trim / advance / plan / buildBlock / stat / reset
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.668.0';
  const LIGHT = 4, STRONG = 8, CAP = 12, BOX_CAP = 200;
  const stats = { adv: 0, plan: 0, light: 0, strong: 0, capacity: 0, fresh: 0, reset: 0 };
  // v2.666.0（R367）：消费点的内存槽。**不写 store** —— state 只活在本轮进程里，
  //   没有驱动就没有 state，buildBlock 于是返回空串（零 token，老用户注入逐字不变）。
  let memClock = null, lastPlan = null;

  // 脚手架登记的容器位（本轮零写；留作下一轮消费点）。上界与 __BOUNDED_CAPS 同数。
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

  function modeOf(x) { return x === 'single' || x === 'multi' ? x : 'auto'; }
  function clean(items) {
    return (Array.isArray(items) ? items : []).filter(function (x) {
      return x && typeof x.id === 'string' && x.id !== '';
    }).map(function (x) {
      const o = x.owner == null ? '' : String(x.owner).trim();
      return { id: x.id, owner: o || null };
    });
  }
  /** 当前回合里「有资格计时」的槽位。**只有一人在办**才算空位。 */
  function slotsOf(items, mode) {
    const out = [];
    if ((mode === 'single' || mode === 'auto') && items.length === 1) {
      out.push({ slot: 'single', id: items[0].id, owner: null });
    }
    if (mode === 'multi' || mode === 'auto') {
      const by = new Map();
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (!it.owner) continue;
        if (!by.has(it.owner)) by.set(it.owner, []);
        by.get(it.owner).push(it);
      }
      by.forEach(function (arr, owner) {
        if (arr.length === 1) out.push({ slot: 'o:' + owner, id: arr[0].id, owner: owner });
      });
    }
    return out;
  }

  /** 推进一回合。纯函数：prev 只读，items 只读。 */
  function advance(prev, input) {
    input = input || {};
    const mode = modeOf(input.mode);
    const items = clean(input.items);
    const before = (prev && prev.slots && typeof prev.slots === 'object') ? prev.slots : {};
    const slots = {};
    const now = slotsOf(items, mode);
    for (let i = 0; i < now.length; i++) {
      const s = now[i];
      const old = before[s.slot];
      const same = old && old.id === s.id;
      // 第一次看见就算第 1 轮（不是 0）：连续占位 4 轮 = 第 4 次 advance 出轻提醒。
      slots[s.slot] = { id: s.id, owner: s.owner, rounds: same ? (old.rounds | 0) + 1 : 1 };
    }
    stats.adv += 1;
    return { v: 1, mode: mode, turn: ((prev && prev.turn) | 0) + 1, slots: slots };
  }

  /** v2.666.0（R367）：注入链的**驱动口** —— 吃「在办条目」，推进一格并出信号。
   *  真源：intentBoard.board() 的 rows（每人当前目标一条）。
   *  为什么不写 store：这一格是「本轮的空位」不是世界事实，落盘反而成了第二真源。 */
  function observe(items, opts) {
    memClock = advance(memClock, { items: items, mode: (opts && opts.mode) || 'single' });
    lastPlan = plan(memClock, opts || {});
    return lastPlan;
  }
  function last() { return lastPlan; }
  function resetObserve() { memClock = null; lastPlan = null; }
  /** 出信号。容量满 ⇒ 空数组 + reason:'capacity'（沉默是判据，不是失败）。 */
  function plan(clock, opts) {
    opts = opts || {};
    const mode = modeOf(opts.mode || (clock && clock.mode));
    const activeCount = typeof opts.activeCount === 'number' ? opts.activeCount : 0;
    stats.plan += 1;
    if (activeCount >= CAP) {
      stats.capacity += 1;
      return { ok: true, signals: [], reason: 'capacity' };
    }
    const slots = (clock && clock.slots) || {};
    const out = [];
    Object.keys(slots).forEach(function (k) {
      if (mode === 'single' && k !== 'single') return;
      if (mode === 'multi' && k.indexOf('o:') !== 0) return;
      const s = slots[k], r = s.rounds | 0;
      if (r < LIGHT) return;
      out.push({
        slot: k, id: s.id, owner: s.owner == null ? null : s.owner, rounds: r,
        level: r >= STRONG ? 'strong' : 'light'
      });
    });
    out.sort(function (a, b) { return b.rounds - a.rounds; });
    if (!out.length) { stats.fresh += 1; return { ok: true, signals: [], reason: 'fresh' }; }
    for (let i = 0; i < out.length; i++) {
      if (out[i].level === 'strong') stats.strong += 1; else stats.light += 1;
    }
    return { ok: true, signals: out, reason: 'signal' };
  }

  /** 给正文模型的一段提示。没有信号时**返回空串**（不占 token）。 */
  function buildBlock(result) {
    // v2.666.0（R367）：无参调用 = 读本轮 observe() 的结果（注入链就是这么调的）。
    if (result === undefined) result = lastPlan;
    const sig = (result && result.signals) || [];
    if (!sig.length) return '';
    const lines = sig.map(function (x) {
      const who = x.owner ? x.owner : 'single 主角位';
      return x.level === 'strong'
        ? who + '：同一件事已连续 ' + x.rounds + ' 轮占着唯一的位（重提醒）。本轮若无真实新意图，就让旧事继续；有，才另起一条。'
        : who + '：同一件事已连续 ' + x.rounds + ' 轮占着唯一的位（轻提醒）。主动留意是否已有能够独立发起的新事项。';
    });
    return '\n【独立空位调度】\n' + lines.join('\n')
      + '\n每名角色玩法容量仍为 2 项；不挤占他人，也不为了填位硬造新事。';
  }

  function stat() {
    return {
      ok: true, ns: 'vacancySignal', version: VERSION,
      light: LIGHT, strong: STRONG, cap: CAP,
      calls: { advance: stats.adv, plan: stats.plan },
      signals: { light: stats.light, strong: stats.strong, capacity: stats.capacity, fresh: stats.fresh }
    };
  }
  function reset() {
    stats.adv = 0; stats.plan = 0; stats.light = 0; stats.strong = 0;
    stats.capacity = 0; stats.fresh = 0; stats.reset += 1;
    memClock = null; lastPlan = null;
    return { ok: true };
  }

  WA.vacancySignal = {
    VERSION: VERSION, LIGHT: LIGHT, STRONG: STRONG, CAP: CAP,
    trim: trim, advance: advance, plan: plan, buildBlock: buildBlock,
    observe: observe, last: last, resetObserve: resetObserve,
    stat: stat, reset: reset
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/vacancy-signal.js', { kind: 'engine', ver: VERSION });
  }
})();
