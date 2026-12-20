/**
 * WorldAxis core/api-router.js
 * 多通道独立API路由 + 并发限制 + 超时 + 取消
 * 缝合来源：世界背面 api.js/连接方案分流 + SoulLink 并发限制 + WNE 多API分流
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const mainWin = WA.mainWin || window;
  // v2.15.0: 时间源单一出口。决策时间（进存档/参与判定）走 clockNow；测量时间（耗时/内存台账）走 clockWall。
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };

  const LS_KEY = 'worldaxis_api_channels_v1';

  // 通道：推演/摘要/裁判/选项/观测 可分别配置；未配置回落 default
  const CHANNELS = ['default', 'inference', 'digest', 'judge', 'choices', 'observe'];
  // v0.1.41: 通道配置变更计量（tool-diag 消费）
  const __cfgStat = { changes: 0, baseUrlChanges: 0, lastAt: 0, lastChannel: null };

  const __REG = { key: LS_KEY, def: {}, module: 'apiRouter' };
  // v2.3.0: 读路径统一走 settingsBus（写路径早已迁移）——通道配置损坏此前静默全回落
  //   默认通道，用户填的 baseUrl/apiKey/model 无声丢失（且看不出是配置丢了还是没配）
  function loadCfg() { return WA.settingsBus.read(__REG); }
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  function saveCfg(cfg) {
    const saved = WA.settingsBus.save(__REG, cfg);
    if (saved === false || (saved && saved.ok === false)) throw new Error('通道配置未保存，请检查本地存储');
  }
  function baseOf(c) { return String((c && c.baseUrl) || '').replace(/\/+$/, ''); }
  // ══ v2.542.24：API Key 从明文迁进设备本地加密仓（apiVault 的**真消费点**）══
  //   病（apiVault 自陈的现场事实）：本文件把五个通道的配置整份写进 localStorage，其中
  //   `apiKey` 是**明文** —— 同源脚本读得到、浏览器备份/导出会带出去、也不受 https 约束。
  //   `engines/api-vault.js` 自 v2.529.0 入库时就把消费方点名成「填 API Key 的设置面」，
  //   但一直零读。本版把它接在这条**唯一的**读写路径上。
  // 三条纪律（全部是「宁可退回旧行为，也不让用户配了 key 却不能用」）：
  //   ① 不可用即退：非安全上下文 / 无 IndexedDB / 无 WebCrypto ⇒ vaultOn()=false，
  //      写入读出一概走旧明文路径，行为与上一版逐字一致（不降级、不抛错）。
  //   ② 存不进就退回明文：save() 失败时把明文写回通道配置并记 warn —— 安全升级
  //      不能变成「配了 key 却一直 401」。
  //   ③ 存量迁移只做一次：装载时把已躺在 localStorage 里的明文搬进仓、占位符落盘。
  const KEY_REF = '@vault';
  const __vaultStat = { on: false, migrated: 0, migrateFail: 0, writeFail: 0, notReady: 0, bootedAt: 0, boot: '' };

  function vaultOn() {
    __vaultStat.on = !!(WA.apiVault && typeof WA.apiVault.available === 'function' && WA.apiVault.available());
    return __vaultStat.on;
  }
  /** 同步解出该通道该用的 key：占位符就去仓里取（内存缓存），否则原样返回（旧明文）。 */
  function resolveKey(name, stored) {
    if (stored !== KEY_REF) return stored || '';
    const V = WA.apiVault;
    if (!V || typeof V.peek !== 'function' || pendingKeys.has(name) || failedWrites.has(name)) return '';
    const v = V.peek(name) || '';
    if (!v) __vaultStat.notReady++;
    return v;
  }
  /** 退回明文（纪律②）。不递归 setChannel —— 那会绕回本函数。 */
  function writeBackPlain(name, plain, why) {
    try {
      const cfg = loadCfg();
      cfg[name] = Object.assign({}, cfg[name] || {}, { apiKey: String(plain) });
      saveCfg(cfg);
      if (WA.log) WA.log('warn', 'apiRouter：密钥仓不可用（' + why + '），通道[' + name + '] 退回明文存储 —— 安全升级不阻断生成');
    } catch (e) {
      failedWrites.add(name); // 两处都写失败，不可把旧缓存冒充这次的新值。
      if (WA.log) WA.log('error', 'apiRouter：通道配置回写失败');
    }
  }
  // 同一通道的写入排在预热之后；请求只等自己的写入，不阻塞插件启动。
  let vaultReady = Promise.resolve();
  const pendingKeys = new Map();
  const failedWrites = new Set();
  // 首帧共用预热；迁移与换 Key 只串行同一通道。已开始的旧写入必须先结束。
  function queueKey(name, write) {
    const prior = pendingKeys.get(name) || vaultReady;
    const task = prior.then(() => {
      if (pendingKeys.get(name) === task) return write(task);
    }).finally(() => { if (pendingKeys.get(name) === task) pendingKeys.delete(name); });
    pendingKeys.set(name, task);
  }
  function stashKey(name, plain) {
    queueKey(name, async function (task) {
      try {
        if (await WA.apiVault.save(name, plain) !== true) throw new Error('save-false');
        failedWrites.delete(name);
      } catch (e) {
        __vaultStat.writeFail++;
        if (pendingKeys.get(name) === task && (loadCfg()[name] || {}).apiKey === KEY_REF) {
          writeBackPlain(name, plain, 'save-failed');
        }
      }
    });
  }
  function vaultError(message) {
    const e = new Error(message);
    e.kind = 'vault-not-ready'; e.vaultBoot = __vaultStat.boot;
    return e;
  }
  async function channelForRequest(name, signal) {
    const raw = loadCfg();
    const owner = raw[name] ? name : 'default';
    const initial = raw[owner];
    if (!initial || initial.apiKey !== KEY_REF) return router.getChannel(name);
    let timer, onAbort;
    try {
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => reject(vaultError('等待密钥仓超时，请重试')), 10000);
        if (signal) {
          onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
          if (signal.aborted) onAbort();
          else signal.addEventListener('abort', onAbort, {once:true});
        }
      });
      await Promise.race([deadline, vaultReady]);
      while (pendingKeys.has(owner)) await Promise.race([deadline, pendingKeys.get(owner)]);
    } finally {
      clearTimeout(timer);
      if (onAbort && signal.removeEventListener) signal.removeEventListener('abort', onAbort);
    }
    // 不把等待期间的旧请求改投新服务；同时允许同地址保存后的重读及旧配置回写。
    const latest = loadCfg();
    const current = latest[owner];
    if ((latest[name] ? name : 'default') !== owner || baseOf(initial) !== baseOf(current)) {
      const e = new Error('等待期间通道已变更，请重新发起请求'); e.kind = 'not-configured'; throw e;
    }
    const cfg = router.getChannel(name);
    if (!cfg.apiKey || cfg.apiKey === KEY_REF) throw vaultError('密钥仓未能读取此通道的 Key，请稍候重试或重填后保存');
    return cfg;
  }
  /** 装载时一次：预热缓存 + 存量明文迁移。永不抛（装载期不能停摆），失败只记账。 */
  function vaultBoot() {
    // ※ 两种「预热没成」在这里只记**状态**（`__vaultStat.boot`），不造 reject 码：
    //   本函数的返回体**没有任何调用方透传**（装载期那一处不 await、也不读结果），
    //   写成 `reason:` 就是「构造了却没人看得见」的码 —— 那正是 reject-code-gate 里
    //   `store-absent` 的旧账形态（构造在 mutate 里、没有调用方透传 ⇒ 不可观测）。
    //   真正对用户说话的地方是生成链：`channelForRequest` 无法解析占位符时抛 `kind:'vault-not-ready'`，
    //   并把这里的 boot 状态原样带在 error 上（`e.vaultBoot`）当作成因，
    //   同时 `cfgStat().vault.boot` 让诊断面读得到同一格 —— 一个状态，两处出口。
    if (!vaultOn()) { __vaultStat.boot = 'unavailable'; return Promise.resolve({ ok: false }); }
    __vaultStat.boot = 'warming';
    __vaultStat.bootedAt = clockWall();
    const V = WA.apiVault;
    const cfg = loadCfg() || {};
    const migrate = [];
    Object.keys(cfg).forEach(function (n) {
      const k = cfg[n] && cfg[n].apiKey;
      if (typeof k === 'string' && k && k !== KEY_REF) migrate.push(n);
    });
    let p;
    try { p = V.prime(CHANNELS.slice()); } catch (e) { p = false; }
    vaultReady = Promise.resolve(p).then(function (pr) {
      __vaultStat.boot = (pr === true || (pr && pr.ok === true)) ? 'ready' : 'prime-failed';
      // 不把通道迁移并入共享启动 Promise，否则一个慢写入会阻塞所有请求。
      for (const n of migrate) {
        if (pendingKeys.has(n)) continue;
        const plain = cfg[n].apiKey;
        queueKey(n, async function () {
          try {
            if ((loadCfg()[n] || {}).apiKey !== plain) return;
            if (await V.save(n, plain) !== true) { __vaultStat.migrateFail++; return; }
            const c2 = loadCfg();
            if (c2[n] && c2[n].apiKey === plain) {
              c2[n].apiKey = KEY_REF; saveCfg(c2); __vaultStat.migrated++;
            }
          } catch (e) { __vaultStat.migrateFail++; }
        });
      }
    }).catch(function () { __vaultStat.boot = 'prime-failed'; });
    return vaultReady;
  }

  // 并发限制（默认3，可改）
  let maxConcurrent = 3;
  let running = 0;
  const queue = [];
  function acquire() {
    return new Promise(resolve => {
      if (running < maxConcurrent) { running++; resolve(); }
      else queue.push(resolve);
    });
  }
  function release() {
    running = Math.max(0, running - 1);
    const next = queue.shift();
    if (next) { running++; next(); }
  }

  // v0.1.27: 通道调用台账——成功/失败按归因分类计数 + 耗时（排查「推演为什么没跑」）
  const callLedger = new Map(); // channel -> {count, ok, errors, byKind, lastAt, lastMs, lastError, totalMs}
  let __callSeq = 0;            // V34 OP9：一次调用一个号（回执 / 用量 / 归因按同号归并）
  function recCall(channel, ms, err) {
    try {
      const key = channel || 'default';
      const st = callLedger.get(key) || { count: 0, ok: 0, errors: 0, byKind: {}, lastAt: 0, lastMs: 0, totalMs: 0, lastError: null };
      st.count++; st.totalMs += ms; st.lastMs = ms; st.lastAt = clockWall();
      if (err) {
        st.errors++;
        const kind = (err && err.kind) || (String((err && err.message) || err).match(/timeout|abort/i) ? 'timeout' : 'unknown');
        st.byKind[kind] = (st.byKind[kind] || 0) + 1;
        st.lastError = String((err && err.message) || err).slice(0, 180);
      } else { st.ok++; }
      callLedger.set(key, st);
    } catch (e) { /* 台账失败不影响调用 */ }
  }
  const router = WA.apiRouter = {
    CHANNELS,

    getChannel(name) {
      const cfg = loadCfg();
      if (!cfg[name]) name = 'default'; // 继承时地址与密钥来自同一通道
      const c = cfg[name] || {};
      return {
        baseUrl: baseOf(c),
        // v2.542.24：落盘值可能是占位符 @vault ⇒ 从仓里同步解（旧明文原样返回）
        apiKey: resolveKey(name, c.apiKey),
        model: c.model || '',
        temperature: c.temperature != null ? c.temperature : 0.8,
        maxTokens: c.maxTokens || 4000,
        useTavernProxy: !!c.useTavernProxy
      };
    },
    setChannel(name, obj) {
      const cfg = loadCfg();
      const prev = cfg[name] || null;
      // v2.6.0: 写入白名单——此前 `Object.assign({}, cfg[name] || {}, obj || {})` 原样接受任意额外字段，
      //   于是「通道配置」里会长出 getChannel() 根本不读的子键（实测：getChannel 只消费
      //   baseUrl / apiKey / model / temperature / maxTokens / useTavernProxy 六项）。
      //   这类死子键与 v2.5.0 修的老存档死键是同一现象的两个来源——迁移只治**存量**，
      //   每次保存都会把新塞进来的字段写回磁盘并永远留下。收敛口径：只保留被读取的字段，
      //   被丢弃的字段名进日志（不静默：用户/调用方若真需要新字段，应同步改 getChannel）。
      const ALLOWED = ['baseUrl', 'apiKey', 'model', 'temperature', 'maxTokens', 'useTavernProxy'];
      const picked = {};
      const dropped = [];
      Object.keys(obj || {}).forEach(function (k) { if (ALLOWED.indexOf(k) >= 0) picked[k] = obj[k]; else dropped.push(k); });
      if (dropped.length && WA.log) WA.log('warn', 'apiRouter: 通道[' + name + '] 丢弃未消费字段 ' + dropped.join('/') + '（getChannel 不读这些键）');
      // 占位符只表示保留既有绑定；改地址时绝不隐式带走原通道的 Key。
      const moved = 'baseUrl' in picked && baseOf(picked) !== baseOf(prev);
      if ((moved && !('apiKey' in picked)) ||
          (picked.apiKey === KEY_REF && (moved || !prev || prev.apiKey !== KEY_REF))) picked.apiKey = '';
      let toStash;
      if (vaultOn() && typeof picked.apiKey === 'string' && picked.apiKey && picked.apiKey !== KEY_REF) {
        toStash = picked.apiKey;
        picked.apiKey = KEY_REF;
      }
      cfg[name] = Object.assign({}, prev || {}, picked);
      saveCfg(cfg);
      if (toStash) stashKey(name, toStash);
      // v0.1.41: 配置变更计量 + 总线广播（热切换可观测；payload 不含 apiKey）
      __cfgStat.changes++; __cfgStat.lastAt = clockWall(); __cfgStat.lastChannel = name;
      if (!prev || !prev.baseUrl || prev.baseUrl !== cfg[name].baseUrl) __cfgStat.baseUrlChanges++;
      if (WA.emit) try { WA.emit('api:channel-changed', { channel: name, fields: Object.keys(obj || {}), hadPrevious: !!prev }); } catch (e) {}
    },
    listChannels() { const cfg = loadCfg(); return CHANNELS.map(n => ({ name: n, cfg: cfg[n] || null, effective: this.getChannel(n) })); },
    /** v0.1.41: 配置变更计量只读视图 */
    /** v2.542.24：vault 段是同一读口的**新增键**（不新增导出 —— 出口面契约 FROZEN 不动）。 */
    cfgStat() { return { changes: __cfgStat.changes, baseUrlChanges: __cfgStat.baseUrlChanges, lastAt: __cfgStat.lastAt, lastChannel: __cfgStat.lastChannel,
      vault: { on: __vaultStat.on, migrated: __vaultStat.migrated, migrateFail: __vaultStat.migrateFail, writeFail: __vaultStat.writeFail, notReady: __vaultStat.notReady, bootedAt: __vaultStat.bootedAt, boot: __vaultStat.boot } }; },
    setConcurrency(n) { maxConcurrent = Math.max(1, Math.min(10, n | 0)); },
    getConcurrency() { return maxConcurrent; },
    queueLength() { return queue.length; },

    /**
     * 调用 OpenAI 兼容 chat/completions
     * @param channel 通道名
     * @param messages [{role,content}]
     * @param opts {temperature,maxTokens,signal,json:bool}
     */
    async call(channel, messages, opts) {
      opts = opts || {};
      const t0 = clockWall();
      try {
        return await this._callInner(channel, messages, opts, t0);
      } catch (e) {
        // v0.1.27: 配置类失败（未配置 BaseURL/模型）也要入账
        if (!e || !e.__ledgered) recCall(channel, clockWall() - t0, e);
        throw e;
      }
    },
    async _callInner(channel, messages, opts, t0Call) {
      const cfg = await channelForRequest(channel, opts.signal);
      if (!cfg.baseUrl) { const e = new Error('通道[' + channel + ']未配置Base URL'); e.kind = 'not-configured'; throw e; }
      if (!cfg.model) { const e = new Error('通道[' + channel + ']未配置模型'); e.kind = 'not-configured'; throw e; }
      await acquire();
      const ac = new AbortController();
      const outerSignal = opts.signal;
      if (outerSignal) {
        if (outerSignal.aborted) { release(); throw new DOMException('Aborted', 'AbortError'); }
        outerSignal.addEventListener('abort', () => ac.abort(), { once: true });
      }
      const timeoutMs = opts.timeoutMs || 120000;
      const timer = setTimeout(() => ac.abort(new Error('timeout')), timeoutMs);
      const t0 = clockWall();
      // V34 OP9：一次调用一个号，供回执 / 用量 / 归因三处读数按同一号归并（不重复计费）。
      const __callId = 'call-' + (++__callSeq);
      let callErr = null;
      let __attrUsage = null, __attrModel = '';   // V33 OP3：归因表要的两个数（成功时才有）
      try {
        const url = cfg.baseUrl + '/chat/completions';
        const body = {
          model: cfg.model,
          messages,
          temperature: opts.temperature != null ? opts.temperature : cfg.temperature,
          max_tokens: opts.maxTokens || cfg.maxTokens,
          stream: false
        };
        WA.log('info', `API[${channel}] → ${cfg.model} (${messages.length}条消息)`);
        // v2.129.0（A9）：请求报文落账。此前“刚才到底发出去的是什么”全库答不出——
        //   报文一出进程就没了。这里在 **fetch 之前** 捕获一份（capture 自身带总开关，
        //   默认关闭时零开销、不落账）；预览器故障绝不能拖垓真调用 ⇒ try/catch 收住。
        try { if (WA.requestViewer && typeof WA.requestViewer.capture === 'function') WA.requestViewer.capture(channel, messages); } catch (e) { /* 预览器故障不阻断调用 */ }
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + cfg.apiKey },
          body: JSON.stringify(body),
          signal: ac.signal
        });
        if (!res.ok) {
          const txt = await res.text().catch(() => '');
          const kind = res.status === 429 ? 'rate-limit' : (res.status === 401 || res.status === 403) ? 'auth' : 'http';
          const err = new Error(`API ${res.status} (${kind}): ` + txt.slice(0, 200));
          err.kind = kind; err.status = res.status;
          throw err;
        }
        const data = await res.json();
        // v2.517.0（OPV26-2）：响应回执喂账。此前 data.model 与 data.usage 在这里被直接丢弃，
        //   「响应侧实际回了哪个模型 / 花了多少 token / 多快」全库答不出（V26 主计划既有事实②③）。
        //   与上方 requestViewer.capture 同纪律：观测面故障绝不拖垮真调用 ⇒ try/catch 收住。
        //   喂账点在 finish_reason 判定**之前**：即使随后抛 output-limit，这笔回执也已经入账。
        try {
          const __respModel = data && data.model ? String(data.model) : '';
          const __usage = data && data.usage ? data.usage : null;
          const __ms = clockWall() - t0;
          __attrUsage = __usage; __attrModel = __respModel;
          if (WA.modelReceipt && typeof WA.modelReceipt.record === 'function') {
            WA.modelReceipt.record({ channel, callId: __callId, reqModel: cfg.model, respModel: __respModel, ms: __ms, usage: __usage, finish: (data.choices && data.choices[0] && data.choices[0].finish_reason) || '' });
          }
          if (WA.tokenBudget && typeof WA.tokenBudget.observe === 'function' && __usage) {
            WA.tokenBudget.observe({ channel, callId: __callId, model: __respModel || cfg.model, ms: __ms, promptTokens: __usage.prompt_tokens, completionTokens: __usage.completion_tokens });
          }
        } catch (e) { /* 观测面故障不阻断调用 */ }
        const content = data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : '';
        const finish = data.choices && data.choices[0] ? data.choices[0].finish_reason : '';
        if (finish === 'length') { const e = new Error('输出截断(max_tokens)'); e.kind = 'output-limit'; e.partial = content; throw e; }
        if (opts.json) {
          const parsed = router.extractJson(content);
          if (!parsed) { const e = new Error('JSON解析失败'); e.kind = 'invalid-json'; e.raw = content; throw e; }
          return parsed;
        }
        return content;
      } catch (e) {
        callErr = e;
        e.__ledgered = true;   // v0.1.27: 内层已入账，外层包装不重复计
        throw e;
      } finally {
        clearTimeout(timer);
        release();
        recCall(channel, clockWall() - t0, callErr);
        // V33 OP3：请求 → 功能归因。调用方在 opts.feature 自报功能名；没报的记 unattributed，不按通道猜。
        try {
          if (WA.requestAttrib && typeof WA.requestAttrib.record === 'function') {
            WA.requestAttrib.record({ callId: __callId, feature: opts.feature, channel: channel, model: __attrModel || cfg.model, ms: clockWall() - t0,
              usage: __attrUsage, ok: !callErr, errorKind: callErr ? (callErr.kind || (String(callErr.message || '').match(/timeout|abort/i) ? 'timeout' : 'unknown')) : null });
          }
        } catch (e) { /* 观测面故障不阻断调用 */ }
      }
    },
    /** v0.1.27: 通道调用台账只读视图（tool-diag 消费） */
    callStats(topN) {
      const rows = [];
      callLedger.forEach(function (st, ch) {
        const kinds = Object.keys(st.byKind).map(function (k) { return k + ':' + st.byKind[k]; }).join('/');
        rows.push({ channel: ch, count: st.count, ok: st.ok, errors: st.errors, errorKinds: kinds || null, lastMs: st.lastMs, avgMs: Math.round(st.totalMs / Math.max(1, st.count)), lastAt: st.lastAt, lastError: st.lastError });
      });
      rows.sort(function (a, b) { return b.errors - a.errors || b.lastAt - a.lastAt; });
      const n = topN && topN > 0 ? topN : 8;
      return { channels: rows.slice(0, n), tracked: rows.length };
    },
    resetCallStats() { callLedger.clear(); },

    // 确定性JSON修复阶梯（v2.410.0，机制重写）：
    //   出处声明——「候选阶梯 + 分阶段确定性修复」的机制思想缝合自 TavernOS HUD
    //   （github.com/alewwi/HUD，AGPL-3.0）hud-parser.js 的 JSON 修复函数族；
    //   本实现为独立重写：函数名、结构与表达式均未复制上游逐字代码，
    //   许可与出处登记见 docs/attribution.md。纪律沿本仓旧约：只做确定性修复、
    //   不猜测补全语义；全部修复为 O(n) 单趟扫描（HUD 记录过按冒号扫全尾 O(n²) 旧路的教训）。
    //   语义变化面：旧版两试全部保留（阶梯第 1 候选与第 9 候选逐字等价旧版两试），
    //   新增候选只会「多救回」原本解析失败的输入，不会改变原本成功输入的返回值。
    extractJson(text) {
      if (!text) return null;
      let s = String(text).trim();
      const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/);
      if (fence) s = fence[1].trim();
      const first = s.search(/[{[]/);
      if (first < 0) return null;
      s = s.slice(first);
      // 找最后一个闭合
      const lastObj = s.lastIndexOf('}'), lastArr = s.lastIndexOf(']');
      const last = Math.max(lastObj, lastArr);
      if (last > 0) s = s.slice(0, last + 1);
      s = s.replace(/,\s*([}\]])/g, '$1'); // 尾逗号

      // 字符串态感知扫描：标出每个位置是否处于 "…" 字面量内、扫描到 EOF 时字符串是否仍开着
      const stringMap = function (src) {
        const inStr = new Array(src.length);
        let inString = false, esc = false;
        for (let i = 0; i < src.length; i++) {
          const code = src.charCodeAt(i);
          if (inString) {
            inStr[i] = true;
            if (esc) esc = false;
            else if (code === 0x5C) esc = true;       // 反斜杠
            else if (code === 0x22) inString = false; // 引号
          } else {
            inStr[i] = false;
            if (code === 0x22) { inString = true; inStr[i] = true; }
          }
        }
        return { inStr: inStr, open: inString, escTail: esc };
      };
      // 修复①：字符串字面量内的裸控制字符转义为合法转义序列（比旧版「整段换空格」更保真）
      const repairCtrl = function (src) {
        const m = stringMap(src);
        let out = '', changed = false;
        for (let i = 0; i < src.length; i++) {
          const code = src.charCodeAt(i);
          if (code < 0x20 && m.inStr[i]) {
            changed = true;
            const c = src[i];
            out += c === '\n' ? '\\n' : c === '\r' ? '\\r' : c === '\t' ? '\\t'
              : c === '\b' ? '\\b' : c === '\f' ? '\\f'
              : '\\u' + code.toString(16).padStart(4, '0');
          } else out += src[i];
        }
        return changed ? out : null;
      };
      // 修复②：真开着的未闭合字符串补一个收尾引号（尾随反斜杠先转义自身，否则会吃掉新引号）
      const repairUnterminated = function (src) {
        const m = stringMap(src);
        if (!m.open) return null;
        return (m.escTail ? src + '\\' : src) + '"';
      };
      // 修复③：截断收尾——删尾孤 "key": 与尾逗号、按栈补齐 }/]（两遍；栈交叉判失败不硬凑）
      const repairTruncated = function (src) {
        let t = src;
        for (let pass = 0; pass < 2; pass++) {
          t = t.replace(/,\s*$/, '');
          t = t.replace(/"[^"\n]*"\s*:\s*$/, '');
          const m = stringMap(t);
          if (m.open) t = (m.escTail ? t + '\\' : t) + '"';
        }
        const m = stringMap(t);
        if (m.open) return null;
        const st = [];
        for (let i = 0; i < t.length; i++) {
          if (m.inStr[i]) continue;
          const c = t[i];
          if (c === '{') st.push('}');
          else if (c === '[') st.push(']');
          else if (c === '}' || c === ']') {
            if (!st.length || st[st.length - 1] !== c) return null;
            st.pop();
          }
        }
        while (st.length) t += st.pop();
        return t === src ? null : t;
      };
      // 修复④：常见 JSON 方言——单引号串转双引号、无引号裸键加引号（单趟，字面量态外；
      //   裸键匹配限长 256 防超长无键文本上的正则回溯开销）
      const repairDialect = function (src) {
        let out = '', i = 0, changed = false;
        const n = src.length;
        while (i < n) {
          const c = src[i];
          if (c === '"') {
            let j = i + 1;
            while (j < n) {
              if (src[j] === '\\') j += 2;
              else if (src[j] === '"') { j++; break; }
              else j++;
            }
            out += src.slice(i, Math.min(j, n)); i = Math.min(j, n);
          } else if (c === "'") {
            changed = true;
            let j = i + 1, buf = '';
            while (j < n) {
              if (src[j] === '\\' && j + 1 < n) {
                const nx = src[j + 1];
                buf += nx === "'" ? "'" : (nx === '"' ? '\\"' : '\\' + nx);
                j += 2;
              } else if (src[j] === "'") { j++; break; }
              else { buf += src[j] === '"' ? '\\"' : src[j]; j++; }
            }
            out += '"' + buf + '"'; i = j;
          } else if (c === '{' || c === ',') {
            out += c; i++;
            let k = i;
            while (k < n && (src[k] === ' ' || src[k] === '\t' || src[k] === '\n' || src[k] === '\r')) k++;
            const km = /^[A-Za-z_$][A-Za-z0-9_$-]*\s*:/.exec(src.slice(k, k + 256));
            if (km) {
              changed = true;
              out += src.slice(i, k) + '"' + km[0].slice(0, km[0].length - 1).replace(/\s+$/, '') + '":';
              i = k + km[0].length;
            }
          } else { out += c; i++; }
        }
        return changed ? out : null;
      };
      // 修复⑤：缺逗号——值结尾（} ] " 数字 true/false/null 尾）后紧跟值开头（{ [ " 裸词）处补 ,
      //   （键位后面跟着冒号不算值结尾：闭口引号预读下一字符区分键/值；开口引号视为
      //   新值起点参与补逗号判定——v2.410.0 专锁 A6a 实测逮住的盲区）
      const repairMissingComma = function (src) {
        const m = stringMap(src);
        const isWS = function (c) { return c === ' ' || c === '\t' || c === '\n' || c === '\r'; };
        const valEnd = function (c) {
          return c === '}' || c === ']' || c === '"' || (c >= '0' && c <= '9') || c === 'e' || c === 'l';
        };
        const valStart = function (c) { return c === '{' || c === '[' || c === '"' || /[A-Za-z0-9_$-]/.test(c); };
        let out = '', lastSig = '', changed = false;
        const commaIfNeeded = function (nextC) {
          if (lastSig && lastSig !== ':' && lastSig !== '{' && lastSig !== '[' && lastSig !== ','
            && valEnd(lastSig) && valStart(nextC)) { out += ','; changed = true; }
        };
        for (let i = 0; i < src.length; i++) {
          const c = src[i];
          if (m.inStr[i]) {
            const isOpen = i === 0 || !m.inStr[i - 1];
            if (c === '"' && isOpen) {
              commaIfNeeded(c);                       // 开口引号 = 新值/新键的开始，先补逗号
              out += c;
              let k = i + 1;
              while (k < src.length) {
                if (src[k] === '\\') { k += 2; continue; }
                if (src[k] === '"') break;
                k++;
              }
              if (k < src.length) {
                out += src.slice(i + 1, k + 1);
                i = k;
                let q = i + 1;                        // 闭口引号：后随冒号是键，否则是值
                while (q < src.length && isWS(src[q])) q++;
                lastSig = src[q] === ':' ? ':' : '"';
              }
              continue;
            }
            out += c;
            continue;
          }
          if (isWS(c)) { out += c; continue; }
          commaIfNeeded(c);
          out += c; lastSig = c;
        }
        return changed ? out : null;
      };

      // 候选阶梯：惰性求值、破坏性递增；parse 成功即返回（对象/数组均可，本仓消费方有数组顶层面）
      const ladder = [
        function () { return s; },                                                     // 原样（= 旧版第一试）
        function () { return repairCtrl(s) || s; },                                     // 字符串内控制字符转义
        function () { return repairMissingComma(repairCtrl(s) || s); },                 // + 缺逗号补齐
        function () { return repairDialect(repairCtrl(s) || s); },                      // + 方言（单引号/裸键）
        function () { return repairUnterminated(repairCtrl(s) || s); },                 // + 未闭合字符串收口
        function () { return repairTruncated(repairCtrl(s) || s); },                    // + 截断收尾（栈补闭合）
        function () { const a = repairDialect(repairCtrl(s) || s); return a ? repairTruncated(a) : null; },
        function () { const a = repairMissingComma(repairCtrl(s) || s); return a ? repairTruncated(a) : null; },
        function () { return s.replace(/[\u0000-\u001F]+/g, ' '); }                     // 旧版第二试保底（逐字保留）
      ];
      for (let li = 0; li < ladder.length; li++) {
        let cand;
        try { cand = ladder[li](); } catch (e) { cand = null; }
        if (typeof cand !== 'string' || !cand) continue;
        try { return JSON.parse(cand); } catch (e) {}
      }
      return null;
    },

    /**
     * v2.670.0：拉取失败必须说清是哪一种。此前一律只抛一句「拉取模型失败 <status>」
     *   —— 网络层抛错（fetch 自己 reject：DNS / TLS / CORS / 无网）与 HTTP 401（Key 不对）
     *   在调用方眼里长得一模一样，面板又只显示通用 hint，于是「拉不到模型」根本定位不了。
     *   区分配置、密钥仓、网络、HTTP、超时和响应格式；不回显可能含敏感信息的原文。
     *   另外：Key 为空时**不发请求**（发了也只是一定 401，白花一次预检）。
     */
    async fetchModels(channel, draft) {
      // 草稿不合并已保存的 Key，也不写入通道配置。
      const cfg = draft ? { baseUrl: String(draft.baseUrl || '').trim().replace(/\/+$/, ''), apiKey: String(draft.apiKey || '').trim() }
        : await channelForRequest(channel);
      if (!cfg.baseUrl) throw new Error('请填写 Base URL（例如 https://api.openai.com/v1）');
      if (!cfg.apiKey || cfg.apiKey === KEY_REF) {
        const e = new Error('请填写该地址的 API Key'); e.kind = 'not-configured'; throw e;
      }
      const url = cfg.baseUrl + '/models';
      const ac = new AbortController();
      const timer = setTimeout(() => ac.abort(), 30000);
      try {
        const res = await fetch(url, { headers: { Authorization: 'Bearer ' + cfg.apiKey }, signal: ac.signal });
        if (!res.ok) {
          const auth = res.status === 401 || res.status === 403;
          const err = new Error('HTTP ' + res.status + (auth ? '：请核对 Key 和模型列表权限' : '：请核对 Base URL 与服务状态'));
          err.kind = auth ? 'auth' : 'http'; err.status = res.status; throw err;
        }
        const data = await res.json();
        const rows = Array.isArray(data) ? data : data && data.data;
        const ids = Array.isArray(rows) ? rows.map(m => typeof m === 'string' ? m : m && m.id)
          .filter(id => typeof id === 'string' && id.trim()) : [];
        if (!Array.isArray(rows) || (rows.length && !ids.length)) {
          const err = new Error('模型列表格式不符：请确认 Base URL 指向兼容 /models 的接口');
          err.kind = 'invalid-json'; throw err;
        }
        return ids;
      } catch (e) {
        if (e && e.kind) throw e;
        const parse = e && e.name === 'SyntaxError';
        const err = new Error(ac.signal.aborted ? '拉取模型超时（30 秒）' : parse ? '响应不是 JSON，请检查 Base URL' : '网络请求失败，请检查地址、网络和浏览器跨域限制');
        err.kind = parse ? 'invalid-json' : 'network'; throw err;
      } finally { clearTimeout(timer); }
    }
  };
  // v2.542.24：装载即预热（异步、不 await：装载期不能被 IndexedDB 拖住）。
  //   装载失败只记状态，不阻塞既有明文通道；占位符必须能解析，
  //   列表和生成由 channelForRequest 按实际通道判断是否可用。
  try { vaultBoot(); } catch (e) { __vaultStat.boot = 'prime-failed'; if (WA.log) WA.log('warn', 'apiRouter：密钥仓预热失败'); }
})();
