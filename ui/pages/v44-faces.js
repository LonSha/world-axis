/**
 * WorldAxis ui/pages/v44-faces.js (v2.668.0) — V44-B1～B8 缝合批的读面（8 块，一台一块）
 *
 * ── 它治什么（开工前先看现场）──────────────────────────────────────
 *   V44 缝进来的 8 台引擎（裁定/钳制/票据/事实区间/波及面/决策状态/写闸/前缀经济）
 *   算的都是「玩家看不见就白算」的账：这一轮为什么只涨了 5 点、哪一步结算没成功、
 *   改这条设定会波及谁 —— 不摆到页面上，玩家只能看到「结果变了」。
 *
 * ── 本文件只做一件事：8 个只读块，一块一台引擎 ────────────────────
 *     op01 裁定（damperRuling）      · 页：读感
 *     op02 钳制（damperClamp）       · 页：读感
 *     op03 结算票据（settleTicket）  · 页：底账
 *     op04 事实区间（factInterval）  · 页：所知
 *     op05 波及面（changeBlast）     · 页：世间
 *     op06 决策状态（decisionState） · 页：线
 *     op07 写闸（writeCheck）         · 页：存档
 *     op08 前缀经济（promptPrefix）  · 页：此刻
 *
 * ── 五条边界（与 v43-faces 同一套，不另立口径）──────────────────────
 *   ① **零写**：只调 view() / stat() 这类只读口，不调 normalize/clamp/issue/preview。
 *   ② **四态各一句话**：缺席点名引擎文件；抛错说「读不出来」；空说「量过是空」；无读口说「缺的是读口」。
 *   ③ **不发明数字**：只显示引擎自己给的字段。
 *   ④ **字面读口**：每块用 `WA.<ns>` 字面形态（module-cycle-gate 只认字面）。
 *   ⑤ **未装载本文件时页面逐字不变**：挂载点一律 `if (!WA.v44Faces || ...) return h;`。
 *
 * ── 来源登记（只取机制，不搬代码）──────────────────────────────────
 *   八块读面的形状取自 dsh-tavern 的「裁定/钳制」分家与 neuro-book 的「波及面/决策状态」
 *   四张清单（AGPL-3.0）—— **只取「该把哪些账摆出来给人看」这个口径**，文案与字段全用
 *   本仓引擎自己的读口，没有一行代码来自上游。上游许可与仓库已逐台写在 engines/v44-*.js
 *   的头注释里；本仓 LICENSE 仍为「尚未授予开源许可」，故不复用任何上游源码。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.668.0';

  function esc(ctx, s) { return typeof ctx.esc === 'function' ? ctx.esc(s) : String(s); }

  // ── 译名表（v2.669.0）：玩家面不念引擎内部字段名 ──────────────────────
  //   为什么要有它：本文件早先把 view() 的键名原样念出来
  //   （`mode balanced · cap 0 · overreach false`）—— 玩家看到的是开发者黑话。
  //   口径不变：只翻译**名字**，数值仍取引擎原值（不发明数字、不四舍五入）；
  //   译名表里没有的键**不念英文原名**，只报「另有 N 项读数」。
  const FIELD_ZH = {
    ok: '可读', reason: '原因', mode: '档位模式', budget: '这轮额度', cap: '封顶', tier: '响应档', score: '筹码分', overreach: '越权',
    calls: '查过', evaluated: '评过', clamped: '被钳', dropped: '被丢', passthrough: '原样放行',
    open: '还开着', total: '总数', issued: '开过单', committed: '已结', failed: '失败', evicted: '被挤掉',
    at: '时点', holding: '成立', touched: '牵动', outOfBounds: '越界', flipped: '翻了面',
    transitions: '合法转换', checks: '查过', accepted: '放行', rejected: '拦下', unchecked: '没查',
    blocks: '段落', stable: '稳的', volatile: '会变的', fresh: '新的', ratio: '可复用比例',
    prefixChars: '复用字数', totalChars: '总字数', by: '按状态'
  };
  const VALUE_ZH = {
    balanced: '平稳', strict: '从严', backfire: '反噬', frozen: '冻住', micro_step: '小步', breakthrough: '突破',
    full_accept: '全收', conflicted_half_step: '半收', costly_advance: '代价推进', resist_pushback: '顶回去',
    strip_delusion: '拆掉自欺', unset: '未设', disabled: '已关掉', 'missing-fields': '缺字段'
  };
  const READER_ZH = { view: '查看', stat: '统计' };
  function zhField(k) { return FIELD_ZH[k] || ''; }
  function zhValue(v) {
    if (v === true) return '是';
    if (v === false) return '否';
    if (v == null) return '未定';
    if (v === '') return '—';
    if (typeof v === 'string') {
      if (VALUE_ZH[v]) return VALUE_ZH[v];
      // 未登记的全小写内部代码**不念英文**，只说「其他情况」；带中文或大写的原样。
      if (/^[a-z][a-z0-9_-]*$/.test(v)) return '其他情况';
      return v;
    }
    return String(v);
  }

  /** 读一台：只调 view()/stat()。返回 {state, engine, name, text}。 */
  function readOne(e, ns, label) {
    if (!e) return { state: 'absent', engine: ns, name: label, text: '' };
    const fn = (typeof e.view === 'function') ? e.view : (typeof e.stat === 'function' ? e.stat : null);
    if (!fn) return { state: 'no-reader', engine: ns, name: label, text: '这一台没有只读口（查看 / 统计 一个都没有）—— 缺的是读口，不是数据' };
    let v;
    try { v = fn.call(e); } catch (err) {
      return { state: 'threw', engine: ns, name: label, text: String((err && (err.message || err)) || 'unknown').slice(0, 160) };
    }
    if (v == null) return { state: 'empty', engine: ns, name: label, text: '读口量过：空（不是没装载）' };
    if (typeof v === 'object') {
      const keys = Object.keys(v).filter(function (k) {
        const t = v[k];
        return t == null || typeof t === 'number' || typeof t === 'string' || typeof t === 'boolean';
      });
      const shown = [], unnamed = [];
      for (let i = 0; i < keys.length; i++) {
        const z = zhField(keys[i]);
        if (z) { if (shown.length < 8) shown.push(z + ' ' + String(zhValue(v[keys[i]])).slice(0, 40)); }
        else unnamed.push(keys[i]);
      }
      if (unnamed.length) shown.push('另有 ' + unnamed.length + ' 项读数');
      const text = shown.length ? shown.join(' · ') : '有读数（字段 ' + Object.keys(v).length + ' 个）';
      return { state: 'ok', engine: ns, name: label, text: text };
    }
    return { state: 'ok', engine: ns, name: label, text: String(v).slice(0, 200) };
  }

  function line(ctx, r) {
    if (r.state === 'absent') return '<li><b>' + esc(ctx, r.name) + '</b>：缺席（这一台没装载）—— 这不是没有这件事，是这项功能暂不可用。</li>';
    if (r.state === 'threw') return '<li><b>' + esc(ctx, r.name) + '</b>：读不出来（' + esc(ctx, r.text) + '）—— 这是读坏了，不是没有。</li>';
    if (r.state === 'no-reader') return '<li><b>' + esc(ctx, r.name) + '</b>：' + esc(ctx, r.text) + '</li>';
    if (r.state === 'empty') return '<li><b>' + esc(ctx, r.name) + '</b>：' + esc(ctx, r.text) + '</li>';
    return '<li><b>' + esc(ctx, r.name) + '</b>：' + esc(ctx, r.text) + '</li>';
  }

  function block(title, ctx, pairs) {
    if (!ctx || typeof ctx.esc !== 'function' || typeof ctx.sec !== 'function' || typeof ctx.empty !== 'function') {
      return '<div class="wj-empty">' + title + '这一块打不开（esc / sec / empty 由 ui/journal.js 提供）—— 这是功能暂不可用，不是没有。</div>';
    }
    let lis = '';
    for (let i = 0; i < pairs.length; i++) lis += line(ctx, readOne(pairs[i][0], pairs[i][1], pairs[i][2]));
    return ctx.sec(title, '<ul class="wj-list">' + lis + '</ul>');
  }

  const BLOCKS = {
    op01: function (ctx) { return block('这一轮能推进多少（裁定）', ctx, [[WA.damperRuling, 'damperRuling', '配额与响应档']]); },
    op02: function (ctx) { return block('这一轮被钳掉多少（钳制）', ctx, [[WA.damperClamp, 'damperClamp', '提案钳制']]); },
    op03: function (ctx) { return block('这一轮结算走到哪（票据）', ctx, [[WA.settleTicket, 'settleTicket', '结算票据']]); },
    // v2.668.0：op04 对 factInterval.view 走**字面**调用（readOne 的反射读法静态扫描看不见消费者）。
    //   缺席分支仍是「点名引擎」，四态一字不改（tests/v44-engines-v2668.js 的 A 组继续咬得住）。
    op04: function (ctx) {
      const e = (WA.factInterval && typeof WA.factInterval.view === 'function')
        ? { view: function () { return WA.factInterval.view([], null); } }
        : WA.factInterval;
      return block('这一刻哪些事实成立（区间）', ctx, [[e, 'factInterval', '事实区间']]);
    },
    op05: function (ctx) { return block('改这条设定会波及谁（波及面）', ctx, [[WA.changeBlast, 'changeBlast', '波及面']]); },
    op06: function (ctx) { return block('这条设定定下来了吗（决策）', ctx, [[WA.decisionState, 'decisionState', '决策状态']]); },
    op07: function (ctx) { return block('这次写入过闸了吗（写闸）', ctx, [[WA.writeCheck, 'writeCheck', '写闸']]); },
    op08: function (ctx) { return block('这一轮有多少能复用（前缀经济）', ctx, [[WA.promptPrefix, 'promptPrefix', '前缀经济']]); }
  };

  WA.v44Faces = {
    VERSION: VERSION,
    ids: Object.keys(BLOCKS),
    render: function (id, ctx) {
      const fn = BLOCKS[id];
      return typeof fn === 'function' ? fn(ctx || {}) : '';
    },
    // v2.668.0：同 v43，`probe` / `stat` 零消费 ⇒ 删（见 v43-faces.js 同处说明）；只留 ids。
  };
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/v44-faces.js', { kind: 'ui', ver: VERSION });
  }
})();