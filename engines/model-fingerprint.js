/**
 * WorldAxis engines/model-fingerprint.js (v2.620.0) — V33 EX7 模型数值指纹探针（MODEL_IDENTITY_PROBE §4 P1）
 *
 * ── 它治什么（缺口）──────────────────────────────────────────────
 *   身份面只有一个证人：model-receipt 记的服务端回执 data.model。R289 落地的 channel-probe
 *   判的是「能不能逐字抄回冷门 token」（能力指纹，抗换成小模型），抗不了「换成同族模型、
 *   名字照旧」。§4 的 P1 数值指纹是第二个证人：固定问题的答案数值 + 书写形态因模型而异。
 *
 * ── 机制 ────────────────────────────────────────────────────────
 *   runOnce(opts)：**人工触发**、本会话限次（maxRuns）、不并发，发一个固定短请求（三问一答），
 *     答案逐行编码成指纹（fingerprint() 是唯一算法）。与参考表比：
 *       match     指纹与参考一致；
 *       mismatch  指纹不一致 **且** 参考是同一端点 + 同一模型名 + 同一问法 ⇒ model-identity-mismatch；
 *       unknown   没参考 / 请求失败 / 问法版本变了 / 限次 / 关闭 ⇒ 如实 unknown，不折叠成 match。
 *   pin(channel)：操作者把该通道最近一次指纹设为参考（只此一个写参考表的口）。
 *   与 model-receipt 对证：取该通道最近一条回执，回执说漂移而指纹 match、或回执一致而指纹 mismatch
 *     ⇒ conflict:true，两边都不改写（§6 第 2 条）。
 *
 * ── 边界（§6 三条）──────────────────────────────────────────────
 *   ① 不进正文：本模块不出 buildBlock，探针输入输出只在连接页与诊断里。
 *   ② 不改身份面主判据：data.model 仍是主凭据；本模块只读 modelReceipt.list。
 *   ③ 不建第二真源：参考表只在设置面一份（refs，按「端点 × 模型名」一行，maxRefs 封顶、按 at 挤出）；
 *     指纹算法只有 fingerprint() 一个函数。参考表不写进代码与账本。
 *   发请求只经 apiRouter.call（可由 opts.call 注入）；本文件没有 fetch。无定时器、无自动、无重试。
 *   拒收 / 归因码：disabled / busy / run-limit / no-base-url / no-transport / no-reference /
 *     probe-changed / request-failed:* / empty-reply / no-sample / model-identity-mismatch。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const VERSION = '2.620.0';
  const LS_KEY = 'worldaxis_model_fingerprint_settings_v1';
  const DEF = { enabled: true, maxRuns: 3, maxRefs: 24, refs: {} };
  const __REG = { key: LS_KEY, def: DEF, module: 'modelFingerprint', bounds: { maxRuns: [1, 10], maxRefs: [4, 64] } };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };

  // 问法版本：题目一改，旧参考一律 probe-changed（unknown），不拿旧参考判新问法。
  const PROBE_VER = 'p1-v1';
  const QUESTIONS = [
    '2 的 10 次方等于多少？',
    '1234 乘以 5 等于多少？',
    '圆周率保留四位小数是多少？'
  ];
  const MAX_HISTORY = 12;

  function settings() {
    const raw = WA.settingsBus ? (WA.settingsBus.read(__REG) || {}) : {};
    const out = WA.settingsBus ? WA.settingsBus.normalize(__REG, Object.assign({}, DEF, raw)) : Object.assign({}, DEF, raw);
    out.refs = (out.refs && typeof out.refs === 'object' && !Array.isArray(out.refs)) ? out.refs : {};
    return out;
  }
  function saveSettings(next) {
    const v = Object.assign({}, settings(), next || {});
    if (!WA.settingsBus) return v;
    return WA.settingsBus.saveOrThrow(__REG, WA.settingsBus.normalize(__REG, v));
  }
  function clean(v, cap) { return String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').trim().slice(0, cap || 200); }
  function endpointOf(base) { return clean(base, 200).replace(/\/+$/, '').replace(/^https?:\/\//i, '').toLowerCase(); }
  function refKey(base, model) { return endpointOf(base) + '|' + clean(model, 80); }

  const stat = { runs: 0, match: 0, mismatch: 0, unknown: 0, conflicts: 0, pins: 0, faults: 0, lastReason: '' };
  const history = [];          // 运行时：最近若干次结果（不持久，断电即失）
  const lastByChannel = {};    // 运行时：每通道最近一次「拿到指纹」的结果（pin 只认它）
  let running = false;

  /** 探针请求体（纯函数，不发）。三问一答、逐行作答。 */
  function buildProbe() {
    const lines = QUESTIONS.map(function (q, i) { return (i + 1) + ') ' + q; }).join('\n');
    return {
      ok: true, ver: PROBE_VER,
      messages: [
        { role: 'system', content: '你是计算器。只按要求作答，不解释。' },
        { role: 'user', content: '逐行回答下面三题，每行只写一个答案，行首写题号。\n' + lines }
      ]
    };
  }

  /** 单行答案的形态码：数值 / 千分位 / 多余字符 / 长度档 / 句末标点。 */
  function shapeOf(line) {
    const s = clean(line, 80).replace(/^\s*[（(]?\d[)）.、:：]\s*/, '');
    const m = s.match(/-?\d[\d,，]*(?:\.\d+)?/);
    if (!m) return 'x';
    const raw = m[0];
    const value = raw.replace(/[,，]/g, '');
    const comma = /[,，]/.test(raw) ? 1 : 0;
    const extra = s.replace(raw, '').replace(/[。.!！\s]/g, '').length > 0 ? 1 : 0;
    const len = s.length <= 6 ? 's' : s.length <= 16 ? 'm' : 'l';
    const punct = /[。.!！]$/.test(s) ? 1 : 0;
    return value + ':' + comma + extra + len + punct;
  }
  /**
   * 指纹：唯一算法。按题号取行；缺题记 '-'。三题全缺 ⇒ null（没样本，不出指纹）。
   * @returns {string|null}
   */
  function fingerprint(text) {
    const rows = String(text == null ? '' : text).split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    const byNo = {};
    rows.forEach(function (l, i) {
      const m = l.match(/^\s*[（(]?(\d)[)）.、:：]/);
      const no = m ? Number(m[1]) : i + 1;
      if (!byNo[no]) byNo[no] = l;
    });
    const parts = QUESTIONS.map(function (q, i) { return byNo[i + 1] ? shapeOf(byNo[i + 1]) : '-'; });
    if (parts.every(function (p) { return p === '-' || p === 'x'; })) return null;
    return PROBE_VER + '#' + parts.join('|');
  }

  /** 与 model-receipt 对证：该通道最近一条回执（只读，不改它）。 */
  function receiptOf(channel, model) {
    try {
      if (!WA.modelReceipt || typeof WA.modelReceipt.list !== 'function') return { state: 'absent' };
      const r = WA.modelReceipt.list({ channel: channel, limit: 1 });
      const row = r && r.ok && r.rows && r.rows[0];
      if (!row || !row.respModel) return { state: 'absent' };
      const drift = !!(row.drift || (model && row.respModel !== model));
      return { state: drift ? 'drift' : 'same', respModel: row.respModel, reqModel: row.reqModel || model || '' };
    } catch (e) { return { state: 'absent' }; }
  }

  /** 比参考：三态。 */
  function judge(key, fp) {
    const ref = settings().refs[key];
    if (!ref || typeof ref !== 'object' || !ref.fp) return { status: 'unknown', reason: 'no-reference' };
    if (String(ref.fp).split('#')[0] !== PROBE_VER) return { status: 'unknown', reason: 'probe-changed' };
    return ref.fp === fp ? { status: 'match', reason: '', ref: ref } : { status: 'mismatch', reason: 'model-identity-mismatch', ref: ref };
  }

  function remember(out) {
    history.push({ channel: out.channel, status: out.status, reason: out.reason || '', fp: out.fp || '',
      conflict: !!out.conflict, text: out.text || '', at: out.at });
    while (history.length > MAX_HISTORY) history.shift();
    stat[out.status] = (stat[out.status] || 0) + 1;
    if (out.conflict) stat.conflicts++;
    stat.lastReason = out.reason || out.status;
  }

  async function runInner(o) {
    const cfgAll = settings();
    const channel = clean(o.channel || 'inference', 40);
    const at = clockWall();
    const unk = function (reason, extra) {
      const out = Object.assign({ ok: false, status: 'unknown', reason: reason, channel: channel, at: at,
        text: '未得结论（' + reason + '）—— 不当作「模型没问题」。' }, extra || {});
      remember(out);
      return out;
    };
    if (!cfgAll.enabled) return unk('disabled');
    if (stat.runs >= cfgAll.maxRuns) return unk('run-limit', { limit: cfgAll.maxRuns });
    let ch = null;
    try { ch = WA.apiRouter && typeof WA.apiRouter.getChannel === 'function' ? WA.apiRouter.getChannel(channel) : null; } catch (e) { ch = null; }
    const base = clean(o.base || (ch && ch.baseUrl), 200);
    const model = clean(o.model || (ch && ch.model), 80);
    if (!base) return unk('no-base-url');
    const call = typeof o.call === 'function' ? o.call
      : (WA.apiRouter && typeof WA.apiRouter.call === 'function' ? function (c, m, oo) { return WA.apiRouter.call(c, m, oo); } : null);
    if (!call) return unk('no-transport');
    stat.runs++;                                    // 只有真要发请求才计次
    const probe = buildProbe();
    let text = '';
    try {
      text = await call(channel, probe.messages, { temperature: 0, maxTokens: 64, feature: 'modelFingerprint', timeoutMs: 20000 });
    } catch (e) {
      stat.faults++;
      return unk('request-failed:' + String((e && e.kind) || 'error'));
    }
    if (!clean(text, 400)) return unk('empty-reply');
    const fp = fingerprint(text);
    if (!fp) return unk('no-sample');
    const key = refKey(base, model);
    lastByChannel[channel] = { key: key, fp: fp, base: endpointOf(base), model: model, at: at };
    const j = judge(key, fp);
    const receipt = receiptOf(channel, model);
    const conflict = (j.status === 'match' && receipt.state === 'drift') || (j.status === 'mismatch' && receipt.state === 'same');
    const out = { ok: j.status !== 'unknown', status: j.status, reason: j.reason, channel: channel, model: model,
      endpoint: endpointOf(base), fp: fp, ref: j.ref ? j.ref.fp : '', receipt: receipt, conflict: conflict, at: at };
    out.text = textOf(out);
    remember(out);
    return out;
  }
  /** 人工触发的唯一入口：不并发、不排队、不重试。 */
  async function runOnce(opts) {
    if (running) return { ok: false, status: 'unknown', reason: 'busy', text: '上一次探测还没回来，等它回来再点。' };
    running = true;
    try { return await runInner(opts || {}); }
    catch (e) { stat.faults++; return { ok: false, status: 'unknown', reason: 'probe-threw', text: '探测内部异常（不记结论）。' }; }
    finally { running = false; }
  }

  /** 操作者把该通道最近一次指纹设为参考（唯一写参考表的口）。 */
  function pin(channel) {
    const cfg = settings();
    if (!cfg.enabled) return { ok: false, reason: 'disabled' };
    const ch = clean(channel || 'inference', 40);
    const last = lastByChannel[ch];
    if (!last) return { ok: false, reason: 'no-sample', hint: '先探测一次，拿到指纹再设参考' };
    const refs = Object.assign({}, cfg.refs);
    refs[last.key] = { fp: last.fp, endpoint: last.base, model: last.model, at: last.at };
    const keys = Object.keys(refs);
    if (keys.length > cfg.maxRefs) {
      keys.sort(function (a, b) { return (refs[a].at || 0) - (refs[b].at || 0); })
        .slice(0, keys.length - cfg.maxRefs).forEach(function (k) { delete refs[k]; });
    }
    saveSettings({ refs: refs });
    stat.pins++;
    return { ok: true, key: last.key, fp: last.fp, refs: Object.keys(refs).length };
  }

  /** 一句人话（连接页与诊断共用这一份措辞）。 */
  function textOf(r) {
    if (!r) return '';
    const rc = r.receipt && r.receipt.state === 'drift' ? '；回执说服务端换了模型（' + r.receipt.respModel + '）'
      : r.receipt && r.receipt.state === 'same' ? '；回执模型一致' : '；没有回执可对证';
    if (r.status === 'match') return '数值指纹与参考一致' + rc + (r.conflict ? ' —— 两个证人说法冲突，请人工核对' : '');
    if (r.status === 'mismatch') return '数值指纹与参考不一致：同一端点、同一模型名、同一问法下答案形态变了' + rc + (r.conflict ? ' —— 两个证人说法冲突，请人工核对' : '');
    if (r.reason === 'no-reference') return '还没有参考指纹：确认这是你要的模型后点「设为参考」' + rc;
    return r.text || ('未得结论（' + (r.reason || '?') + '）');
  }
  /** 连接页读数：该通道最近一次结果 + 本会话余量。 */
  function view(channel) {
    const cfg = settings();
    const ch = clean(channel || '', 40);
    const rows = history.filter(function (h) { return !ch || h.channel === ch; });
    const last = rows.length ? rows[rows.length - 1] : null;
    return { ok: true, enabled: cfg.enabled, channel: ch, last: last, left: Math.max(0, cfg.maxRuns - stat.runs),
      maxRuns: cfg.maxRuns, refs: Object.keys(cfg.refs).length, hasSample: !!(ch && lastByChannel[ch]),
      text: last ? (last.text || textFromRow(last)) : '' };
  }
  function textFromRow(h) {
    if (h.status === 'match') return '数值指纹与参考一致' + (h.conflict ? '（与回执冲突）' : '');
    if (h.status === 'mismatch') return '数值指纹与参考不一致' + (h.conflict ? '（与回执冲突）' : '');
    return '未得结论（' + (h.reason || '?') + '）';
  }

  WA.modelFingerprint = {
    getSettings: settings, setSettings: saveSettings,
    buildProbe: buildProbe, fingerprint: fingerprint, runOnce: runOnce, pin: pin, view: view, textOf: textOf,
    PROBE_VER: PROBE_VER,
    stat: function () { return Object.assign({}, stat, { history: history.length, running: running }); }
  };
  if (WA.registerModule) WA.registerModule('engines/model-fingerprint.js', { kind: 'engine', ver: VERSION });
  if (typeof console !== 'undefined' && console.log) console.log('[WorldAxis] engines/model-fingerprint 已加载（' + VERSION + '）');
})();
