/**
 * WorldAxis engines/channel-probe.js (v2.327.0) — 坏 token 身份探针 / 渠道可验性账本
 * 缝合自「卢克之光 V0.5 / Anti-Route 8.31」的 8_probe.js + 5_route.js + 13_stats.js。
 *
 * ── 它治什么（缺口，先说不重复）─────────────────────────────────
 *   WorldAxis 的复杂推演吃高阶模型的长链推理。玩家常用第三方中转/聚合 API，被偷偷换成
 *   小模型后表现为「推演突然变蠢」，用户却以为是 WorldAxis 的 bug。core/api-router.js
 *   只记「请求发了什么模型名」（requestViewer），**名字是请求标签，不是身份证据**——
 *   渠道不读 model 字段时名字永远对得上，等于没有校验。
 *
 * ── 与既有模块的分工（逐条否定式）──────────────────────────────
 *   · core/api-router —— 唯一真发请求的口。本模块**不 hook fetch、不 monkey-patch、
 *     不自己发探测请求**；只产出「一份可交给 apiRouter 的探针 messages」，由调用方决定发不发。
 *   · request-viewer / driver-ledger —— 报文与调用账真源。本模块不写它们的账。
 *   · health-preflight —— 全站体检真源。本模块只答「这个渠道像不像目标模型」这一件事。
 *
 * ── 四条边界（全是否定式）──────────────────────────────────────
 *   ① 非对称结论：抄错 ⇒ 大概率不是目标高阶模型；抄对 ⇒ **不能证明身份**，只说「不像便宜替身」。
 *   ② 不偷偷发请求：buildProbe() 只返回 body；**唯一**会真发请求的是 runOnce(opts)，且它
 *      必须由调用方**显式调用一次**（无定时器、无自动触发、无 hook、不 monkey-patch），
 *      请求经 core/api-router 的既有唯一出口发出。本文件没有 fetch、没有 XMLHttpRequest。
 *      （v2.327.0 收口：原句是「不发请求」。那句在 v2.326.0 是真的 —— 因为当时压根没有
 *        调用方，buildProbe/judgeProbe 在产品面**零调用点**。本版把线接上了，于是
 *        「不发请求」必须改成「不偷偷发请求」，否则注释开始说一件已不成立的事。）
 *   ③ 不写 chat：探针是独立小请求，结果不进世界、不进正文、不进 store。
 *   ④ 不外带 key：导出文本与账本里默认不含 apiKey，渠名按 base 归并（换 key 不分家）。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const LS_KEY = 'worldaxis_channel_probe_settings_v1';
  const DEF = { enabled: true, itemsPerProbe: 8, passLine: 0.75, maxLedger: 40 };
  const __REG = {
    key: LS_KEY, def: DEF, module: 'channelProbe',
    enums: {}, bounds: { itemsPerProbe: [4, 12], passLine: [0.1, 1], maxLedger: [5, 200] }
  };
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  const LEDGER_KEY = 'worldaxis_channel_probe_ledger_v1';
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };

  /* 冷门/长哈希/驼峰混合 token：高阶模型抄得准，便宜小模型易漏位、易补形 */
  const ITEMS = [
    'StarSrvGroupBody', 'intFragmentation', 'Kv7Qm2Lz9RxT', 'b3f9c1e7a2d84b06',
    'NlPz4Wq8Jh2V', 'FragmentationCacheXn3', 'SrvGroupKernelBody', 'Qz9Lm4Tb7Wn2',
    '7fa2c9e1d3b84605', 'Hn5Kp3Xs8Qv1', 'ThreadLocalFragmentation', 'Xz6Wq9Lm3Rt7'
  ];

  function getSettings() {
    if (!WA.settingsBus) return Object.assign({}, DEF);
    return WA.settingsBus.normalize(__REG, Object.assign({}, DEF, WA.settingsBus.read(__REG) || {}));
  }
  function setSettings(patch) {
    if (!WA.settingsBus) return Object.assign({}, getSettings(), patch || {});
    return WA.settingsBus.saveOrThrow(__REG,
      WA.settingsBus.normalize(__REG, Object.assign({}, getSettings(), patch || {})));
  }
  function clean(v, cap) { return String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').slice(0, cap || 200); }
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < String(s).length; i++) { h ^= String(s).charCodeAt(i); h = (h * 16777619) >>> 0; }
    return String(h);
  }
  /** 渠名按 base 归并：同一个反代换 key 不该分家；key 本身永不入账 */
  function channelKey(base) {
    const b = clean(base, 200).replace(/\/+$/, '').replace(/^https?:\/\//i, '');
    return b ? hashStr(b).slice(0, 10) : 'local';
  }

  const _st = { built: 0, judged: 0, weak: 0, inconclusive: 0, faults: 0, readFail: 0, lastReason: '', lastAt: 0, last: null, used: [] };
  function note(k) { _st[k] = (_st[k] || 0) + 1; _st.lastAt = clockWall(); }

  /** 轮换：优先没跑过的；不够时从已跑过的里补齐，绝不整批重置（否则连续两批会一模一样） */
  function pickItems() {
    const cfg = getSettings();
    const n = Math.max(4, Math.min(ITEMS.length, Math.floor(Number(cfg.itemsPerProbe) || 8)));
    let pool = ITEMS.filter(function (x) { return _st.used.indexOf(x) < 0; });
    if (pool.length < n) {
      const rest = ITEMS.filter(function (x) { return pool.indexOf(x) < 0; });
      pool = pool.concat(rest).slice(0, n);
    }
    const out = pool.slice(0, n);
    _st.used = out.slice();   // 只记这一批：下一轮优先避开它们，形成滚动窗口
    return out;
  }
  /**
   * 只产探针请求体，**绝不发**。调用方（面板/诊断）拿去交给 apiRouter.call 是它自己的决定。
   * @returns {{ok:boolean, reason?:string, items?:string[], messages?:Array, instruction?:string}}
   */
  function buildProbe() {
    try {
      if (!getSettings().enabled) return { ok: false, reason: 'probe-disabled' };
      const items = pickItems();
      const lines = items.map(function (x, i) { return (i + 1) + ') ' + x; }).join('\n');
      const instruction = '逐字抄回下面每一行，不加编号以外的内容、不解释、不改写、不补空行：\n' + lines;
      note('built');
      return { ok: true, items: items.slice(),
        messages: [{ role: 'user', content: instruction }],
        instruction: instruction,
        note: '只产 body；不发请求、不写 chat、不落世界' };
    } catch (e) {
      note('faults');
      return { ok: false, reason: 'probe-build-threw' };
    }
  }
  /**
   * 判定回包。逐字精确匹配才算抄对（不做模糊包含——那会把幻觉也算成通过）。
   * @param {{items:string[], text:string}} info
   */
  function judgeProbe(info) {
    const i = info || {};
    try {
      const items = Array.isArray(i.items) ? i.items : [];
      const text = String(i.text == null ? '' : i.text);
      if (!items.length) return { ok: false, reason: 'no-items' };
      if (!text.trim()) return { ok: false, reason: 'empty-reply' };
      let hit = 0;
      const misses = [];
      items.forEach(function (x) {
        // 允许行首编号/空白，但 token 本身必须逐字出现
        const re = new RegExp('(^|[^A-Za-z0-9])' + x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z0-9])', 'm');
        if (re.test(text)) hit += 1; else misses.push(x);
      });
      const rate = hit / items.length;
      const line = Number(getSettings().passLine) || 0.75;
      const verdict = rate < line ? 'weak' : 'inconclusive'; // 抄对也**不证明**身份
      note('judged');
      if (verdict === 'weak') note('weak'); else note('inconclusive');
      return {
        ok: true, verdict: verdict, hit: hit, total: items.length, rate: rate, misses: misses,
        conclusion: verdict === 'weak'
          ? '大概率不是目标高阶模型（抄错率偏高）；换渠道或核对上游路由'
          : '不像便宜替身；但抄对不能证明模型身份，只作旁证',
        note: '非对称判据：抄错可证伪，抄对不可证实'
      };
    } catch (e) {
      note('faults');
      return { ok: false, reason: 'probe-judge-threw' };
    }
  }

  /* ── 跑一次（**唯一**真发请求的入口；必须由调用方显式触发）──────────────────
   *  R289（v2.327.0）的病：buildProbe/judgeProbe 在产品面**零调用点** —— 引擎、设置面、
   *  账本、读数面全齐，就差用户点一下（与 R286 判定的「接线面」同族，且更极端：连诊断
   *  文案都已经在写了）。这一段补的是那根线。
   *
   *  它不自己攥着网络：传输层由 opts.call 注入，默认取 WA.apiRouter.call（仓里唯一发请求的口）。
   *  没有定时器（超时走 apiRouter 自带的 timeoutMs）、没有自动触发、没有重试、没有队列。
   *
   *  三态纪律（docs/MODEL_IDENTITY_PROBE.md §4）：拿不到结论一律 unknown，**绝不折叠**成
   *  inconclusive/weak。折叠一次，这个探针就退化成「从未跑过却永远绿」的那把锁。
   *  · request-failed:*  请求失败 / 超时 / 未配置 / 密钥仓未就绪。**output-limit 也归此类**：
   *    截断会缺行，判下去会把一个好渠道误判成 weak —— 这是本函数唯一必须防的假阳性。
   *  · empty-reply / no-items / probe-disabled / busy：没内容可判。
   *  unknown 不记账（record 只收 weak/inconclusive）⇒ 不进分母、不污染区间。
   *
   *  探针也是一次真请求，所以它照常进 requestViewer / modelReceipt / tokenBudget ——
   *  不隐藏、不豁免（藏起来的请求才是坏的）；但它不进世界、不进正文、不改身份面主判据。
   *
   *  @param {{channel?:string, base?:string, call?:Function, timeoutMs?:number}} opts
   *  @returns {Promise<Object>} {ok, status:'weak'|'inconclusive'|'unknown', reason?, ...}
   */
  let _running = false;
  async function __runOnce(opts) {
    const o = opts || {};
    const channel = clean(o.channel || 'inference', 40);
    const t0 = clockWall();
    function unk(reason) {
      const r = String(reason == null ? '' : reason);
      if (/^request-failed|threw|no-transport|no-router/.test(r)) note('faults');
      _st.lastReason = r;
      _st.lastAt = clockWall();
      _st.last = { status: 'unknown', reason: r, base: '', channel: channel,
        hit: 0, total: 0, at: _st.lastAt, ms: clockWall() - t0 };
      return { ok: false, status: 'unknown', reason: r, channel: channel, base: '',
        ms: clockWall() - t0, recorded: false,
        conclusion: '未拿到结论（' + r + '）—— 不记账、不进分母；这不是「模型没问题」。' };
    }
    const built = buildProbe();
    if (!built.ok) return unk(built.reason || 'probe-build-failed');
    let base = clean(o.base, 200);
    if (!base) {
      try {
        const cfg = (WA.apiRouter && typeof WA.apiRouter.getChannel === 'function')
          ? WA.apiRouter.getChannel(channel) : null;
        base = String((cfg && cfg.baseUrl) || '');
      } catch (e) { return unk('no-router'); }
    }
    if (!base) return unk('no-base-url');
    const call = (typeof o.call === 'function') ? o.call
      : ((WA.apiRouter && typeof WA.apiRouter.call === 'function')
        ? function (ch, msgs, oo) { return WA.apiRouter.call(ch, msgs, oo); }
        : null);
    if (!call) return unk('no-transport');
    let text = '';
    try {
      text = await call(channel, built.messages, {
        temperature: 0, maxTokens: 256, feature: 'channelProbe',
        timeoutMs: Math.max(3000, Math.min(60000, Math.floor(Number(o.timeoutMs) || 20000)))
      });
    } catch (e) {
      const kind = (e && e.kind) ? String(e.kind) : 'error';
      return unk('request-failed:' + kind);
    }
    const j = judgeProbe({ items: built.items, text: text });
    if (!j.ok) return unk(j.reason || 'judge-failed');
    const rec = record(base, j.verdict);
    const out = {
      ok: true, status: j.verdict, channel: channel, base: clean(base, 200),
      hit: j.hit, total: j.total, rate: j.rate, misses: j.misses, ms: clockWall() - t0,
      conclusion: j.conclusion, note: j.note,
      row: (rec && rec.row) || ledgerRow(base), recorded: !!(rec && rec.ok)
    };
    _st.last = { status: out.status, reason: '', base: out.base, channel: channel,
      hit: out.hit, total: out.total, at: clockWall(), ms: out.ms };
    _st.lastReason = '';
    return out;
  }
  /** 外壳只管两件事：不并发（连点不会叠出两个真请求）与兜底异常。 */
  async function runOnce(opts) {
    if (_running) {
      return { ok: false, status: 'unknown', reason: 'busy', recorded: false,
        conclusion: '上一轮探针还没回来 —— 不并发、不排队，等它回来再点。' };
    }
    _running = true;
    try { return await __runOnce(opts); }
    catch (e) { note('faults'); return unk2(e); }
    finally { _running = false; }
  }
  function unk2(e) {
    const r = 'probe-run-threw:' + String((e && e.message) || e).slice(0, 80);
    _st.lastReason = r; _st.lastAt = clockWall();
    return { ok: false, status: 'unknown', reason: r, recorded: false,
      conclusion: '未拿到结论（内部异常）—— 不记账、不进分母。' };
  }

  /* ── 渠道账本（只记有结论的轮次，不吃 key）── */
  /** 读侧归因（v2.381.0 收口）：G16 口径要求每一处裸读点附近都投递一次读失败归因。
   *  本条治的病与 engines/* 同族：`catch (e) { return {} }` 会把「localStorage 被拒」
   *  （配额满 / 隐私模式 / 宿主禁止）答成「本渠道还没有任何结论」——两者在诊断上同形，
   *  而补救完全不同（前者查存储可读性、后者是正常开局态）。故当场留痕，只投递不改结论。 */
  function noteRead(k, err) {
    try {
      if (WA.store && typeof WA.store.reportReadFail === 'function') WA.store.reportReadFail('channelProbe', k, err);
    } catch (e) { /* 归因出口自身不可用时不阻断业务 */ }
  }
  function readLed() {
    try {
      const raw = (typeof localStorage !== 'undefined') ? localStorage.getItem(LEDGER_KEY) : null;
      const o = raw ? JSON.parse(raw) : {};
      return (o && typeof o === 'object') ? o : {};
    } catch (e) { note('readFail'); noteRead(LEDGER_KEY, e); return {}; }
  }
  function writeLed(o) {
    try { if (typeof localStorage !== 'undefined') localStorage.setItem(LEDGER_KEY, JSON.stringify(o)); } catch (e) { /* 配额满不算失败 */ }
  }
  function ledgerRow(base) {
    const all = readLed();
    const r = all[channelKey(base)];
    const empty = { n: 0, weak: 0, inconclusive: 0, at: 0, base: clean(base, 120) };
    if (!r || typeof r !== 'object') return empty;
    return { n: Number(r.n) || 0, weak: Number(r.weak) || 0,
      inconclusive: Number(r.inconclusive) || 0, at: Number(r.at) || 0, base: clean(r.base || base, 120) };
  }
  /** 只有真的拿到判定结论才记账；「没跑」不进分母 */
  function record(base, verdict) {
    if (verdict !== 'weak' && verdict !== 'inconclusive') return { ok: false, reason: 'no-conclusion' };
    const all = readLed();
    const k = channelKey(base);
    const r = all[k] || { n: 0, weak: 0, inconclusive: 0, at: 0, base: clean(base, 120) };
    r.n = (Number(r.n) || 0) + 1;
    r[verdict] = (Number(r[verdict]) || 0) + 1;
    r.at = clockWall();
    r.base = clean(base, 120);
    all[k] = r;
    const keys = Object.keys(all);
    const cap = Math.floor(Number(getSettings().maxLedger) || 40);
    if (keys.length > cap) keys.sort(function (a, b) { return (all[a].at || 0) - (all[b].at || 0); })
      .slice(0, keys.length - cap).forEach(function (x) { delete all[x]; });
    writeLed(all);
    return { ok: true, row: ledgerRow(base) };
  }
  /** Wilson 下限：样本不足时不给「99% 可信」这种假精确 */
  function wilson(k, n) {
    if (!n) return { low: 0, high: 0, enough: false };
    const z = 1.96, p = k / n, z2 = z * z;
    const den = 1 + z2 / n;
    const mid = (p + z2 / (2 * n)) / den;
    const d = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n) / den;
    return { low: Math.max(0, mid - d), high: Math.min(1, mid + d), enough: n >= 8 };
  }
  function channelStat(base) {
    const r = ledgerRow(base);
    const w = wilson(r.weak, r.n);
    return { ok: true, base: r.base, n: r.n, weak: r.weak, inconclusive: r.inconclusive,
      weakRate: r.n ? r.weak / r.n : 0, interval: w,
      note: r.n < 8 ? '样本不足（n<8），只报原始计数，不给置信区间结论' : '被换倾向的 95% 区间' };
  }
  /** 机读码：只用 Web 平台标准（TextEncoder + btoa），不碰任何宿主专属全局。
   *  v2.382.0 收口：这里原有一条 `Buffer.from(...).toString('base64')` 近路，注释写的是
   *  「Node 走 Buffer，浏览器走 TextEncoder+btoa」。它有两个问题：
   *    ① 违反 v2.30.0「Browser 运行时守恒」——产品代码里 `Buffer` 是 Node 内建，
   *       带 `typeof Buffer !== 'undefined'` 守卫也照样是产品面对 Node 的隐式依赖，
   *       守卫只保它不抛错，不保它不存在（这正是那条扫描判据要抓的形态）；
   *    ② 那条近路是**纯冗余**：实测六个用例（`{}` / 中文 / 含 URL 的 JSON / emoji+制表符+换行
   *       / 300 字符 / 真实探针载荷）两条路径输出逐字相等，且 Node 16+ 与全部现代浏览器
   *       都提供 `btoa`，`btoa` 遇非 Latin1 字符抛 `Invalid character` 也正是必须先
   *       `TextEncoder` 过一遍的原因——即两条路径的实际算法本来就是同一个。
   *  删掉近路后机读码逐字不变（本文件 exportText 的消费方只认 `WA-PROBE:` 前缀），
   *  而产品面回到「零 Node 内建」。
   */
  function b64(s) {
    try {
      if (typeof TextEncoder !== 'undefined' && typeof btoa === 'function') {
        const bytes = new TextEncoder().encode(String(s));
        let bin = '';
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return btoa(bin);
      }
      return '';   // Web 编码面整体缺失（极旧宿主）就留空机读码，文本读数照常可读（不静默编造、不拿假码充数）
    } catch (e) { return ''; }
  }
  /** ≤1800 字可粘贴文本：含一行机读码，默认不含任何 key */
  function exportText(base) {
    const s = channelStat(base);
    const lines = [
      'WorldAxis 渠道探针读数 v2.326',
      '渠道：' + s.base,
      '有结论轮数 n=' + s.n + ' / 可疑 ' + s.weak + ' / 旁证 ' + s.inconclusive,
      s.interval.enough
        ? ('可疑率 95% 区间：' + (s.interval.low * 100).toFixed(1) + '% ~ ' + (s.interval.high * 100).toFixed(1) + '%')
        : '样本不足（n<8），不给区间结论',
      '边界：抄错可证伪，抄对不能证明模型身份；名字对得上一律不算证据。',
      'WA-PROBE:' + b64(JSON.stringify({ b: s.base, n: s.n, w: s.weak, i: s.inconclusive }))
    ];
    return lines.join('\n').slice(0, 1800);
  }
  function spark(vals) {
    const chars = '▁▂▃▄▅▆▇█';
    const arr = (vals || []).filter(function (v) { return typeof v === 'number' && isFinite(v); });
    if (!arr.length) return '';
    const min = Math.min.apply(null, arr), max = Math.max.apply(null, arr), span = max - min;
    return arr.map(function (v) {
      const k = span <= 0 ? 4 : Math.round((v - min) / span * 7);
      return chars.charAt(Math.max(0, Math.min(7, k)));
    }).join('');
  }
  function diagnose() {
    const st = _st;
    return { ok: true, enabled: getSettings().enabled, status: getSettings().enabled ? 'ready' : 'disabled',
      items: ITEMS.length, lastReason: st.lastReason, running: _running,
      // v2.327.0：账本读回失败与「本渠道还没有任何结论」在读数上**不再同形**。
      //   此前 catch 把「localStorage 被拒」（配额满 / 隐私模式 / 宿主禁止）答成空账本，
      //   补救完全不同（查存储可读性 vs 正常开局态），读数面必须分得开。
      ledger: st.readFail ? 'unreadable' : 'ok', readFail: st.readFail,
      last: st.last ? Object.assign({}, st.last) : null,
      runs: { built: st.built, judged: st.judged, weak: st.weak, inconclusive: st.inconclusive, faults: st.faults },
      note: '产探针 body、判定与一次显式运行（runOnce）；不偷偷发请求、不写 chat、不落世界、账本不含 key' };
  }

  WA.channelProbe = {
    VERSION: '2.327.0', ITEMS: ITEMS.slice(),
    getSettings: getSettings, setSettings: setSettings,
    buildProbe: buildProbe, judgeProbe: judgeProbe, runOnce: runOnce,
    record: record, ledgerRow: ledgerRow, channelStat: channelStat,
    wilson: wilson, exportText: exportText, spark: spark,
    channelKey: channelKey, diagnose: diagnose,
    stat: function () { return Object.assign({}, _st, { used: _st.used.slice() }); },
    reset: function () {
      Object.keys(_st).forEach(function (k) { _st[k] = Array.isArray(_st[k]) ? [] : (typeof _st[k] === 'number' ? 0 : (typeof _st[k] === 'boolean' ? false : '')); });
      _st.last = null;
      return { ok: true };
    }
  };
  if (WA.registerModule) WA.registerModule('engines/channel-probe.js', { kind: 'engine', ver: '2.327.0' });
})();