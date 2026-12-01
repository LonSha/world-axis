/**
 * WorldAxis engines/world-checkup.js (2.620.0) — V33 EX4 世界体检（纯读汇总）
 *
 * 缺口（V30 #8）：存档多大、这一轮注入了什么、哪些机制装着却没产出、最近在报什么错，
 *   读数分散在 save-health / round-cost / narrow-consumers / world-health / store.maintainStat 五处，
 *   玩家要逐页翻才能拼出「这局现在怎么样、我该做什么」。
 *
 * 机制：四项体检，每项只做两件事：
 *   ① 原样搬运源模块的现场值（value 字段即源读口的返回值片段，不重算、不换算、不四舍五入）；
 *   ② 给一句玩家能执行的建议，建议带 from（出自哪个读数 / 哪个解释器）。
 *   错误码的建议一律走 rejectRecovery.explain（全仓唯一的拒收码解释器），本模块不另写一份码表。
 *
 * 边界：
 *   · 只读：零 store.transact、零 localStorage、不开别的引擎的开关（缺读数就指名缺哪一个）。
 *   · 源缺席 ⇒ 该项 state='absent' 并点名缺的模块，绝不填 0 冒充「没问题」。
 *   · 不落盘：体检是瞬时读数，重开面板即复算。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.620.0';
  const CODE_CAP = 6;      // 最近错误码最多列 6 个（多了玩家读不完；截断自报 capped）
  const NAME_CAP = 8;      // 空产出台点名上限
  const stat = { builds: 0, absent: 0, lastReason: '' };

  // V34 EX8：体检每格「去哪看」的唯一表。只跳页（WA.ui.goPage），不改任何设置。
  const GO = {
    save:   { page: 'settings', label: '去存档设置' },
    inject: { page: 'settings', label: '去注入设置' },
    empty:  { page: 'tools',    label: '去工具页看窄消费台' },
    codes:  { page: 'logs',     label: '去日志页看上下文' }
  };

  function call(ns, fn) {
    const m = WA[ns];
    if (!m || typeof m[fn] !== 'function') return { absent: true, from: ns + '.' + fn };
    try { return { value: m[fn](), from: ns + '.' + fn }; }
    catch (e) { return { threw: String((e && e.message) || e), from: ns + '.' + fn }; }
  }
  function gap(key, label, src) {
    stat.absent++;
    return {
      key: key, label: label, state: src.threw ? 'fault' : 'absent', from: src.from, value: null,
      text: src.threw ? ('读数源报错：' + src.threw) : ('读数源缺席（' + src.from + ' 未装载）'),
      advice: src.threw ? '去「日志」页看这条报错；修好前这一格没有读数' : '这一格没有读数，不是「没问题」：确认对应模块已装载',
      adviceFrom: 'world-checkup'
    };
  }

  // ── ① 存档体积：saveHealth.build 原样搬运
  function saveItem() {
    const src = call('saveHealth', 'build');
    if (!src.value) return gap('save', '存档体积', src);
    const v = src.value;
    const adv = Array.isArray(v.advice) && v.advice.length ? v.advice[0] : null;
    return {
      key: 'save', label: '存档体积', state: v.state || (v.ok ? 'ok' : 'no-reading'), from: src.from,
      value: { bytes: v.bytes, usedPct: v.usedPct, quotaBytes: v.quotaBytes, overflow: v.overflow },
      text: v.line || '',
      advice: adv ? adv.text : '存档体积正常，不用处理',
      adviceFrom: adv ? adv.from : src.from
    };
  }

  // ── ② 注入源产出：roundCost.build 原样搬运
  function injectItem() {
    const src = call('roundCost', 'build');
    if (!src.value) return gap('inject', '注入源产出', src);
    const v = src.value;
    let advice, from = src.from;
    if (v.state === 'no-reading') advice = '先推演一轮，这一格才会有读数';
    else if (v.overBudget) advice = '本轮注入超出预算：去「注入」页调低档位，或关掉长期零引用的源';
    else if (Array.isArray(v.flaggedAll) && v.flaggedAll.length) {
      advice = '这几个源连续没被正文用上：' + v.flaggedAll.slice(0, 4).map(function (f) { return (f && (f.source || f.id)) || String(f); }).join('、') + ' —— 不需要的可在「设置面」关掉';
      from = src.from + '.flaggedAll';
    } else advice = '注入开销在预算内，不用处理';
    return {
      key: 'inject', label: '注入源产出', state: v.state || 'no-reading', from: src.from,
      value: { round: v.round, used: v.used, cap: v.cap, chars: v.chars, served: v.served || null, servedCount: v.servedCount == null ? null : v.servedCount },
      text: v.line || '', advice: advice, adviceFrom: from
    };
  }

  // ── ③ 空产出台数：narrowConsumers.board 的档位原样计数（不另判档）
  function emptyItem() {
    const src = call('narrowConsumers', 'board');
    if (!src.value || !Array.isArray(src.value.rows)) return gap('empty', '空产出台数', src.value ? { from: src.from, threw: 'board 无 rows' } : src);
    const rows = src.value.rows;
    const byKind = {};
    rows.forEach(function (r) { const k = (r && r.kind) || 'unknown'; byKind[k] = (byKind[k] || 0) + 1; });
    const empty = rows.filter(function (r) { return r && r.kind !== 'runtime'; });
    const waiting = rows.filter(function (r) { return r && r.kind === 'runtime-empty'; });
    const names = waiting.slice(0, NAME_CAP).map(function (r) { return r.zh || r.ns; });
    return {
      key: 'empty', label: '空产出台数', state: empty.length ? 'some-empty' : 'ok', from: src.from,
      value: { total: rows.length, empty: empty.length, byKind: byKind, waiting: names, waitingCapped: waiting.length > NAME_CAP },
      text: '在册 ' + rows.length + ' 台，这一局有产出 ' + (byKind.runtime || 0) + ' 台；空着 ' + empty.length + ' 台（其中静态词表 ' + (byKind.static || 0) + ' 台，本来就不产出）',
      advice: waiting.length
        ? ('这几台在等剧情用到：' + names.join('、') + ' —— 想让它们动起来，在正文里安排对应的事（排班、场景切换）')
        : '没有在等产出的机制，不用处理',
      adviceFrom: src.from + '.kind'
    };
  }

  // ── ④ 最近错误码：worldHealth 阻塞栏 + store 故障观测；建议走 rejectRecovery.explain
  function codesItem() {
    const wh = call('worldHealth', 'summary');
    const ms = WA.store && typeof WA.store.maintainStat === 'function' ? call('store', 'maintainStat') : { absent: true, from: 'store.maintainStat' };
    if (!wh.value && !ms.value) return gap('codes', '最近错误码', wh);
    const seen = {};
    const list = [];
    const push = function (code, module, count, via) {
      const c = String(code || '');
      if (!c || seen[c]) return;
      seen[c] = true;
      list.push({ code: c, module: module || null, count: count == null ? null : count, via: via });
    };
    const blocked = wh.value && wh.value.bars && wh.value.bars.blocked;
    ((blocked && blocked.rows) || []).forEach(function (r) {
      (r.codes || []).forEach(function (k) { push(k.code, r.module, k.count, wh.from); });
    });
    const fw = ms.value && ms.value.faultWatch;
    ((fw && fw.recentCodes) || []).forEach(function (k) {
      push(typeof k === 'string' ? k : (k && (k.code || k.reason)), k && k.module, k && k.count, ms.from);
    });
    const capped = list.length > CODE_CAP;
    const shown = list.slice(0, CODE_CAP).map(function (x) {
      const ex = (WA.rejectRecovery && typeof WA.rejectRecovery.explain === 'function') ? WA.rejectRecovery.explain(x.code) : null;
      return Object.assign(x, {
        action: ex && ex.action ? ex.action : null,
        kind: ex ? ex.kind : null,
        actionFrom: ex ? 'rejectRecovery.explain' : null
      });
    });
    return {
      key: 'codes', label: '最近错误码', state: list.length ? 'has-codes' : 'clear',
      from: [wh.value ? wh.from : null, ms.value ? ms.from : null].filter(Boolean).join(' + '),
      value: { total: list.length, capped: capped, codes: shown },
      text: list.length ? ('最近 ' + list.length + ' 个拒收 / 故障码' + (capped ? '（只列前 ' + CODE_CAP + ' 个）' : '')) : '最近没有拒收或故障码',
      advice: list.length
        ? (shown[0].action ? ('先看 ' + shown[0].code + '：' + shown[0].action) : ('先看 ' + shown[0].code + '：这个码没登记解释，去「日志」页看上下文'))
        : '没有要处理的错误码',
      adviceFrom: list.length && shown[0].action ? 'rejectRecovery.explain' : (wh.value ? wh.from : ms.from)
    };
  }

  function build() {
    stat.builds++;
    const items = [saveItem(), injectItem(), emptyItem(), codesItem()];
    // V34 EX8：每条读数给出「去哪看」—— 只跳页，不改任何设置。
    items.forEach(function (it) { const g = GO[it.key]; if (g) { it.go = g.page; it.goLabel = g.label; } });
    const absent = items.filter(function (i) { return i.state === 'absent' || i.state === 'fault'; }).map(function (i) { return i.key; });
    stat.lastReason = absent.length ? ('absent:' + absent.join(',')) : 'built';
    return { ok: true, ver: VERSION, items: items, absent: absent };
  }

  // 卡片 HTML 的唯一出口。转义自带（不依赖调用方注入：注入缺席时恒等函数会漏转义）。
  function esc(s) {
    return String(s == null ? '' : s).replace(/[<>&"']/g, function (c) {
      if (c === '<') return '&lt;';
      if (c === '>') return '&gt;';
      if (c === '&') return '&amp;';
      // 引号用码点拼：文件层会把字面实体还原，属性值里还原成裸引号就会破结构。
      return String.fromCharCode(38) + (c === '"' ? 'quot;' : '#39;');
    });
  }
  function card() {
    let r = null;
    try { r = build(); } catch (e) { r = null; }
    if (!r || !Array.isArray(r.items)) return '<div class="wa-dim" data-wa-checkup="fault">世界体检读数失败</div>';
    const rows = r.items.map(function (it) {
      let extra = '';
      if (it.key === 'codes' && it.value && Array.isArray(it.value.codes) && it.value.codes.length) {
        extra = '<ul class="wa-checkup-codes">' + it.value.codes.map(function (c) {
          return '<li><code>' + esc(c.code) + '</code>' + (c.module ? '（' + esc(c.module) + '）' : '')
            + ' —— ' + esc(c.action || '未登记解释，去「日志」页看上下文') + '</li>';
        }).join('') + '</ul>';
      }
      return '<div class="wa-checkup-item" data-wa-checkup-key="' + esc(it.key) + '" data-wa-checkup-state="' + esc(it.state) + '">'
        + '<b>' + esc(it.label) + '</b>：' + esc(it.text || '') + extra
        + '<div class="wa-dim">建议：' + esc(it.advice || '') + '（依据 <code>' + esc(it.adviceFrom || it.from || '') + '</code>）</div>'
        + (it.go ? '<div class="wa-row"><button class="wa-btn wa-mini" data-wa-checkup-go="' + esc(it.go) + '" title="只切页，不改任何设置">' + esc(it.goLabel || '去对应页') + '</button></div>' : '')
        + '</div>';
    }).join('');
    return '<div class="wa-sec">世界体检</div>'
      + '<div class="wa-dim">四项读数直接取自各自的模块（存档体检 / 单轮成本 / 窄消费台 / 健康中心），本卡不另算一份。</div>'
      + '<div id="wa-checkup" data-wa-checkup="live">' + rows + '</div>';
  }

  WA.worldCheckup = {
    build: build,
    card: card,
    stat: function () { return Object.assign({ ok: true, ns: 'worldCheckup' }, stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/world-checkup.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/world-checkup 已加载（' + VERSION + '）');
})();
