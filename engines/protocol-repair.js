/**
 * WorldAxis engines/protocol-repair.js (v2.665.0) — R366-2 盲检修复（协议坏了怎么接）
 *
 * ── 它治什么（缺口，开工前先看现场）──────────────────────────
 *   全仓 `盲检` / `修复请求` **0 命中**：协议解析失败的处置办法只活在模型提示词里
 *   （「历史存在缺失创建记录或错误引用：只接续可认证档案」），而**没有任何机器判据**
 *   决定「这一楼该修、该重生成，还是该从零开始」。三条路的后果完全不同：
 *     ① 该重生成却去「接续」⇒ 把错档案续进下一楼，错得越来越深；
 *     ② 该从零开始却去「修」⇒ 凭空补造一份从未存在过的历史（本仓最硬的一条红线）；
 *     ③ 该修却什么都不做 ⇒ 玩家看到的是「点了没反应」。
 *   缝合来源 LATENT v1.6.0-alpha.7 的 inspect / repair / 接续校验（只取口径）。
 *
 * ── 机制（一句说完）────────────────────────────────────
 *   `decide({last, busy, hasEarlierValid, historyIncomplete})` 把「解析结果」翻成**一个动作**：
 *     busy            ⇒ wait（生成中，别抢）
 *     没有 last       ⇒ none（协议面缺席 ≠ 坏，不去动它）
 *     last.ok         ⇒ none
 *     ambiguous / truncated ⇒ regen（两份互相冲突 / 标签被截断：无法判定哪份有效）
 *     no-tag 且此前无有效档 ⇒ reboot（无档案可从零开始，**不许补造**）
 *     其余（bad-json / structure / no-tag 但有旧档 / unknown）⇒ repair
 *   `buildBlock()` 把动作翻成下一轮注入的那一句话；`toast()` 翻成玩家能读的三段式。
 *
 * ── 否定式边界（每条都有判据咬）──────────────────────────
 *   ① **不改聊天**：没有写口，不删楼、不改楼、不写 store。
 *   ② **regen 只是建议**：本模块不调用任何生成接口（导出面里没有 regen()/run()）。
 *   ③ **repair 必须有旧档可接**：hasEarlierValid 为假时绝不回 repair（负控制）。
 *   ④ **unknown 不静默当 ok**：认不出的错误码一律按 protocol-broken 处理（宁修不吞）。
 *   ⑤ 没有 last 时不出声：`buildBlock` 与 `toast` 都回空串（不冒充「检查过」）。
 *
 * ── 导出面 ──────────────────────────────────────────
 *   VERSION / BRANCHES / trim / decide / buildBlock / toast / stat / reset
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.668.0';
  // v2.666.0（R368 撞名修）：**不叫 ACTIONS**。`core/permissions.js` 里已有一个 ACTIONS
  //   （READ_ACTOR / WRITE_ACTOR / …），同名枚举值域不一致会被 inject-value-v2150 的三面漂移锁
  //   当场抓住（enums:ACTIONS）。本仓早有同一条裁决：tests/director-review-v2616.js 的 C6b
  //   「不用裸名 ACTIONS（避开 permissions.js 的同名枚举）」—— 缝合批六件落地时漏了这条。
  //   BRANCHES 才是它真正在说的东西：一轮对话该走哪个岔口（none/wait/repair/regen/reboot）。
  const BRANCHES = ['none', 'wait', 'repair', 'regen', 'reboot'];
  const CODES = ['ok', 'no-tag', 'bad-json', 'structure', 'ambiguous', 'truncated', 'history-incomplete', 'unknown'];
  const BOX_CAP = 200;
  const stats = { decide: 0, none: 0, wait: 0, repair: 0, regen: 0, reboot: 0, reset: 0 };
  // v2.666.0（R367）：消费点的内存槽（不写 store）。无驱动 ⇒ 空串。
  let lastDecision = null;
  function remember(d) { lastDecision = d || null; return lastDecision; }
  function last() { return lastDecision; }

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

  function out(action, floor, reason) {
    return {
      ok: true, action: action, floor: floor, reason: reason,
      silent: action === 'none' || action === 'wait'
    };
  }

  function decide(input) {
    input = input || {};
    stats.decide += 1;
    const last = input.last && typeof input.last === 'object' ? input.last : null;
    const floor = last && typeof last.floor === 'number' ? last.floor : null;
    let res;
    if (input.busy) {
      res = out('wait', null, 'busy');
    } else if (!last) {
      res = out('none', null, 'no-parse');
    } else if (last.ok) {
      res = out('none', floor, 'ok');
    } else {
      const code = CODES.indexOf(last.code) >= 0 ? last.code : 'unknown';
      if (code === 'ambiguous') res = out('regen', floor, 'ambiguous');
      else if (code === 'truncated') res = out('regen', floor, 'truncated');
      else if (code === 'no-tag' && !input.hasEarlierValid) res = out('reboot', floor, 'no-archive');
      else if (code === 'history-incomplete' || input.historyIncomplete) res = out('repair', floor, 'history-incomplete');
      else res = out('repair', floor, 'protocol-broken');
    }
    stats[res.action] += 1;
    return res;
  }

  function reasonText(reason) {
    return {
      'ambiguous': '同一楼有两份互相冲突的有效档案',
      'truncated': '协议标签被截断',
      'history-incomplete': '历史里有缺失的创建记录或错误引用',
      'no-archive': '没有可认证的旧档案',
      'protocol-broken': '上一楼协议不完整',
      'ok': '结构正常',
      'no-parse': '没有协议可查',
      'busy': '正在生成'
    }[reason] || reason;
  }

  /** 下一轮注入用的那句话。none / wait 一律空串。 */
  function buildBlock(d) {
    if (d === undefined) d = lastDecision;
    if (!d || d.silent) return '';
    if (d.action === 'repair') {
      return '\n【接续校验】' + reasonText(d.reason) + '（楼层 ' + (d.floor == null ? '未定位' : '#' + d.floor) + '）。'
        + '无效楼层不能当作私有历史事实：只接续可认证档案，不补造缺失历史；'
        + '本轮优先延续既有事项，不新开并行事项、不申报新的兑现。';
    }
    if (d.action === 'regen') {
      return '\n【重生成建议】' + reasonText(d.reason) + '（楼层 ' + (d.floor == null ? '未定位' : '#' + d.floor) + '）。'
        + '无法判定哪一份有效：建议重新生成该楼层，不要在下一轮猜着接；'
        + '若无法重生成，本轮只沿用更早的可认证档案，把这一楼当作未发生。';
    }
    if (d.action === 'reboot') {
      return '\n【无档案】' + reasonText(d.reason) + '：按角色此刻的实际意图从零开始，'
        + '不补造此前提过但从未记录的事，也不引用不存在的编号。';
    }
    return '';
  }

  /** 玩家侧文案：发生了什么 / 为什么 / 怎么办（三段式，缺一段就是没写清）。 */
  function toast(d) {
    if (!d || d.action === 'none') return '';
    if (d.action === 'wait') return '正在生成，结束后再盲检。';
    if (d.action === 'repair') {
      return '发生了什么：上一楼档案不完整（' + reasonText(d.reason) + '）。'
        + '为什么：脚本不会猜着补，缺的那一段只能是「没记录」，不能变成「编出来」。'
        + '怎么办：下一轮正常生成时会自动接续；也可以点「盲检修复」再试一次。';
    }
    if (d.action === 'regen') {
      return '发生了什么：' + reasonText(d.reason) + '，无法判定哪一份算数。'
        + '为什么：两份都当真会让后面每一楼都跟着错。'
        + '怎么办：建议重新生成这一楼；不重生成的话，这一楼按未发生处理。';
    }
    return '发生了什么：' + reasonText(d.reason) + '。'
      + '为什么：没有任何可认证的旧档案，硬接就等于凭空造历史。'
      + '怎么办：下一轮按角色实际意图重新开始，不用管前面的编号。';
  }

  function stat() {
    return {
      ok: true, ns: 'protocolRepair', version: VERSION, branches: BRANCHES.slice(),
      calls: stats.decide,
      byAction: { none: stats.none, wait: stats.wait, repair: stats.repair, regen: stats.regen, reboot: stats.reboot }
    };
  }
  function reset() {
    stats.decide = 0; stats.none = 0; stats.wait = 0;
    stats.repair = 0; stats.regen = 0; stats.reboot = 0; stats.reset += 1;
    return { ok: true };
  }

  WA.protocolRepair = {
    VERSION: VERSION, BRANCHES: BRANCHES.slice(),
    trim: trim, decide: decide, buildBlock: buildBlock, toast: toast,
    remember: remember, last: last,
    stat: stat, reset: reset
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('engines/protocol-repair.js', { kind: 'engine', ver: VERSION });
  }
})();