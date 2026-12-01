/**
 * WorldAxis engines/request-attrib.js (2.620.0) — V33 OP3 请求 → 功能归因表
 *
 * 缺口：一次模型请求的事实分散在四处，没有一处答得出「这次请求是哪个功能发的」：
 *   apiRouter.callStats 按通道聚合（次数 / 耗时 / 错误），requestViewer 留报文，
 *   modelReceipt 留响应模型与 usage，callTimeline 按轮记跨度（产品内没有调用方）。
 *   digest 通道上同时有 memory / summarizer / pmem 三家在发，按通道看分不出谁花的。
 *
 * 机制：apiRouter._callInner 在 finally 里调 record() 一次（成功、失败、超时都记），
 *   带上调用方在 opts.feature 里自报的功能名、通道、模型、usage、耗时、结果。
 *   本模块只是一个有界的运行时环（不进存档，理由同 call-timeline / model-receipt：
 *   请求流水是观测，不是世界事实），读口按功能聚合。
 *
 * 边界：
 *   · 没带 feature 的调用记成 'unattributed'，不按通道猜（猜出来的归因比没有更糟）。
 *   · usage 缺席时 token 记 null，不记 0（「没回 usage」≠「没花 token」）。
 *   · 观测故障绝不拖垮真调用：apiRouter 侧 try/catch 收住，本模块不抛。
 *   · 不存报文、不存 apiKey：报文归 requestViewer，这里只存数。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.620.0';
  const LS_KEY = 'worldaxis_request_attrib_settings_v1';
  const DEF = { enabled: true, maxKeep: 60 };
  const __REG = { key: LS_KEY, def: DEF, module: 'requestAttrib', bounds: { maxKeep: [10, 300] } };
  if (WA.settingsBus) WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const UNATTRIBUTED = 'unattributed';
  const stat = { recorded: 0, unattributed: 0, dropped: 0, lastReason: '' };
  const RING = [];
  let seq = 0;

  function settings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
  }
  function num(v) { const n = Number(v); return Number.isFinite(n) && n >= 0 ? n : null; }
  function str(v, max) { return String(v == null ? '' : v).trim().slice(0, max || 60); }
  function round() { try { return WA.evolution && WA.evolution.roundOf ? WA.evolution.roundOf() : null; } catch (e) { return null; } }
  function wall() { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } }

  /** apiRouter 每次调用结束时记一笔。返回记下的行（副本）。 */
  function record(spec) {
    try {
      const cfg = settings();
      if (!cfg.enabled) { stat.lastReason = 'disabled'; return { ok: false, reason: 'disabled' }; }
      const s = spec && typeof spec === 'object' ? spec : {};
      const feature = str(s.feature, 60) || UNATTRIBUTED;
      const u = s.usage && typeof s.usage === 'object' ? s.usage : null;
      const row = { seq: ++seq, at: num(s.at) || wall(), round: round(),
        feature: feature, channel: str(s.channel, 20) || 'default', model: str(s.model, 80) || null,
        ms: num(s.ms), ok: s.ok !== false, error: s.ok === false ? (str(s.errorKind, 30) || 'unknown') : null,
        promptTokens: u ? num(u.prompt_tokens) : null, completionTokens: u ? num(u.completion_tokens) : null,
        totalTokens: u ? (num(u.total_tokens) != null ? num(u.total_tokens)
          : (num(u.prompt_tokens) != null && num(u.completion_tokens) != null ? num(u.prompt_tokens) + num(u.completion_tokens) : null)) : null };
      RING.push(row);
      while (RING.length > cfg.maxKeep) { RING.shift(); stat.dropped++; }
      stat.recorded++;
      if (feature === UNATTRIBUTED) stat.unattributed++;
      stat.lastReason = 'recorded';
      return { ok: true, row: Object.assign({}, row) };
    } catch (e) { stat.lastReason = 'record-failed'; return { ok: false, reason: 'record-failed' }; }
  }

  /** 最近的请求（新在前）+ 按功能聚合。round 给定时只看那一轮。 */
  function view(spec) {
    const s = spec && typeof spec === 'object' ? spec : {};
    const only = s.round == null ? null : Number(s.round);
    const rows = RING.filter(function (r) { return only == null || r.round === only; }).slice().reverse()
      .map(function (r) { return Object.assign({}, r); });
    const agg = {};
    rows.forEach(function (r) {
      const a = agg[r.feature] || (agg[r.feature] = { feature: r.feature, calls: 0, errors: 0, ms: 0, tokens: 0, tokensKnown: 0, channels: [] });
      a.calls++; if (!r.ok) a.errors++;
      if (r.ms != null) a.ms += r.ms;
      if (r.totalTokens != null) { a.tokens += r.totalTokens; a.tokensKnown++; }
      if (a.channels.indexOf(r.channel) < 0) a.channels.push(r.channel);
    });
    const byFeature = Object.keys(agg).map(function (k) {
      const a = agg[k];
      // 有一笔没回 usage，合计就不是全量：如实标出几笔有数
      return Object.assign(a, { tokens: a.tokensKnown ? a.tokens : null, tokensPartial: a.tokensKnown > 0 && a.tokensKnown < a.calls });
    }).sort(function (a, b) { return (b.ms - a.ms) || (b.calls - a.calls) || (a.feature < b.feature ? -1 : 1); });
    return { ok: true, round: only, total: rows.length, rows: rows, byFeature: byFeature };
  }
  function clear() { const n = RING.length; RING.length = 0; return { ok: true, dropped: n }; }

  WA.requestAttrib = {
    getSettings: settings,
    UNATTRIBUTED: UNATTRIBUTED,
    record: record, view: view, clear: clear,
    stat: function () { return Object.assign({ ok: true, ns: 'requestAttrib', kept: RING.length }, stat); }
  };
  if (WA.registerModule) WA.registerModule('engines/request-attrib.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/request-attrib 已加载（' + VERSION + '）');
})();