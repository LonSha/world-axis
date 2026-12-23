/**
 * WorldAxis core/workflow.js
 * 工作流节点注册表：before_reply / after_reply 两链，节点可开关/排序/回滚
 * 缝合来源：EW-Assistant 工作流调度 + 世界背面任务串行链
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  const mainWin = WA.mainWin || window;
  // v2.15.0: 时间源单一出口。决策时间（进存档/参与判定）走 clockNow；测量时间（耗时/内存台账）走 clockWall。
  const clockNow = function (site) { try { return WA.clock.now(site); } catch (e) { return Date.now(); } };
  const clockWall = function () { try { return WA.clock.wallNow(); } catch (e) { return Date.now(); } };
  const LS_KEY = 'worldaxis_workflow_v1';

  // 节点：{id, chain:'before'|'after', label, order, enabled, run(ctx)->Promise|void, rollback?(ctx)}
  const nodes = new Map();
  // v0.1.23: 节点执行画像（跨注册保留，排查「生成前卡顿在哪个节点」）
  const stats = new Map(); // id -> {count, errors, lastMs, totalMs, lastAt, lastStatus}
  const lastChains = { before: null, after: null }; // 最近一次各链的汇总

  const __REG = { key: LS_KEY, def: {}, module: 'workflow' };
  // v2.3.0: 读路径统一走 settingsBus（写路径早已迁移）——开关表损坏此前静默回落
  //   「全部节点按注册默认值」（等价于用户所有开关都被重置），且无任何留痕
  function loadSwitches() { return WA.settingsBus.read(__REG); }
  WA.__settingsRegs = (WA.__settingsRegs || []).concat([__REG]);
  function saveSwitches(sw) { WA.settingsBus.save(__REG, sw); }
  // v0.1.42: 链运行环形历史——最近 N 次运行的逐节点耗时/状态序列（趋势观察）
  const HISTORY_MAX = 20;
  const __chainHistory = [];
  function persistWorkflowHistory() {
    try {
      const chatId = (WA.store && WA.store.chatId) ? WA.store.chatId() : 'wa_default';
      const mainWin = (typeof window !== 'undefined' ? window : global);
      mainWin.localStorage.setItem('worldaxis_wf_history_' + chatId, JSON.stringify(__chainHistory.slice(-HISTORY_MAX)));
    } catch (e) {}
  }
  function recChain(chain, nodes, tStart) {
    try {
      __chainHistory.push({
        // v2.15.0: 本条走**决策时间**——`__chainHistory` 由 `persistWorkflowHistory()` 落进
        //   `worldaxis_wf_history_<chatId>`，是**进存档**的字段（归因修正）。
        //   下面的 `ms`（耗时）与 `recFail`/`recStat`/`lastChains` 仍走测量时间：
        //   它们只进内存台账与面板展示，把它们冻住会让「这一轮跑了多久」变成假话。
        //   同一个函数里两类时间并存、各归各的口径——这正是本模块头注释①要防的混流。
        chain: chain, at: clockNow('workflow'), ms: clockWall() - tStart,
        nodes: nodes.map(function (n) { return { id: n.id, ms: n.ms, status: n.status }; })
      });
      while (__chainHistory.length > HISTORY_MAX) __chainHistory.shift();
      persistWorkflowHistory();
    } catch (e) { /* 历史留痕失败不影响链执行 */ }
  }
  // v2.1.0: 节点失败台账（此前失败只进日志与计数，原因不可查、巡视不可见）
  const FAIL_MAX = 30;
  const __wfFails = [];
  // v2.1.0: 单调消费序号——游标不依赖 Date.now（毫秒精度歧义 + 时钟回拨会漏报）；
  //   跨 resetHistory 不回退（清台账不等于让消费方重复计历史）。
  let __wfSeq = 0;
  function recFail(id, label, chain, msg) {
    try {
      __wfFails.push({ seq: ++__wfSeq, id: id, label: label || id, chain: chain, at: clockWall(), msg: String(msg == null ? '' : msg).slice(0, 160) });
      while (__wfFails.length > FAIL_MAX) __wfFails.shift();
    } catch (e) { /* 台账自身失败不影响链执行 */ }
  }
  function recStat(id, ms, status) {
    try {
      const st = stats.get(id) || { count: 0, errors: 0, lastMs: 0, totalMs: 0, lastAt: 0, lastStatus: null };
      st.count++; st.totalMs += ms; st.lastMs = ms; st.lastAt = clockWall(); st.lastStatus = status;
      if (status === 'error') st.errors++;
      stats.set(id, st);
    } catch (e) { /* 画像失败不影响链执行 */ }
  }
  // v2.670.0（R389）：**迟到失败**入同一本台账。
  //   为什么需要它：after 链里有一部分节点是「只发起、不等结果」（`backstage.simulate` 就是），
  //   它们返回的那一刻确实还没有可判的结果，于是 `run()` 只能记 ok —— 工作流层因此长期把
  //   「任务已提交」读成「这一轮成功了」。401、没拿到结果、存盘被拒全发生在节点返回之后，
  //   账上却是一片绿，这就是「401 之后还在报成功」的那一层。
  //   为什么不能改成 await：after 链的次序是硬约束（v9-backstage-chain-2295 钉着「第 20 节发起、
  //   第 30 节 evolution 跑的时候推演还没回来」），在节点里等结果会把整条链拖死。
  //   所以出口是「落定后补账」：节点拿住返回的 Promise，结果出来若真失败就回来记一笔。
  //   口径与 recFail 同源（同一本 __wfFails、同一个单调序号），巡视游标照旧看得见；
  //   不新增 count（节点只执行了一次），只把 errors 与 lastStatus 补成 error ——
  //   否则 tool-diag 的「历史报错」读面看不见这笔。
  function recLateFail(id, label, chain, msg) {
    try {
      __wfFails.push({ seq: ++__wfSeq, id: id, label: label || id, chain: chain, at: clockWall(), msg: String(msg == null ? '' : msg).slice(0, 160) });
      while (__wfFails.length > FAIL_MAX) __wfFails.shift();
      const st = stats.get(id) || { count: 0, errors: 0, lastMs: 0, totalMs: 0, lastAt: 0, lastStatus: null };
      st.errors++; st.lastAt = clockWall(); st.lastStatus = 'error';
      stats.set(id, st);
    } catch (e) { /* 台账自身失败不影响主链 */ }
  }

  const wf = WA.workflow = {
    register(node) {
      if (!node || !node.id || !node.chain) return;
      const sw = loadSwitches();
      nodes.set(node.id, Object.assign({ order: 100, enabled: true }, node, {
        enabled: sw[node.id] != null ? !!sw[node.id].enabled : (node.enabled !== false)
      }));
    },
    unregister(id) { nodes.delete(id); },
    setEnabled(id, on) {
      const n = nodes.get(id); if (!n) return;
      n.enabled = !!on;
      const sw = loadSwitches(); sw[id] = { enabled: n.enabled }; saveSwitches(sw);
    },
    list(chain) {
      return Array.from(nodes.values())
        .filter(n => !chain || n.chain === chain)
        .sort((a, b) => (a.order - b.order) || a.id.localeCompare(b.id));
    },

    /** 顺序执行一条链；单节点失败不中断后续（除非 node.critical） */
    // after 节点也可用上下文里的守卫核对自己的异步结果；调度时只捕获一次。
    async run(chain, ctx, isCurrent) {
      if (isCurrent === undefined && typeof ctx?.isSessionCurrent === 'function') isCurrent = ctx.isSessionCurrent;
      const tChain = clockWall();
      const executed = [];
      const trace142 = [];
      const list = this.list(chain).filter(n => n.enabled);
      WA.log('info', `工作流[${chain}] 执行 ${list.length} 个节点`);
      for (const node of list) {
        // 调用方可把执行范围限定在原会话。跨档后连补偿也不能在新世界执行。
        if (isCurrent && !isCurrent()) return executed;
        const t0 = clockWall();
        try {
          await node.run(ctx);
          if (isCurrent && !isCurrent()) return executed;
          executed.push(node);
          recStat(node.id, clockWall() - t0, 'ok');
          trace142.push({ id: node.id, ms: clockWall() - t0, status: 'ok' });
          WA.log('info', `  ✓ ${node.label || node.id} (${clockWall() - t0}ms)`);
        } catch (e) {
          if (isCurrent && !isCurrent()) return executed;
          recStat(node.id, clockWall() - t0, 'error');
          recFail(node.id, node.label, chain, (e && e.message) || e);   // v2.1.0: 失败原因入台账
          trace142.push({ id: node.id, ms: clockWall() - t0, status: 'error' });
          WA.log('error', `  ✗ ${node.label || node.id}: ` + (e && e.message || e));
          if (node.critical) {
            // 关键节点失败：逆序回滚已执行节点
            for (let i = executed.length - 1; i >= 0; i--) {
              if (isCurrent && !isCurrent()) return executed;
              try { executed[i].rollback && await executed[i].rollback(ctx); } catch (re) { WA.log('warn', '回滚失败 ' + executed[i].id, re); }
            }
            throw e;
          }
        }
      }
      try {
        lastChains[chain] = { at: clockWall(), nodeCount: list.length, executedCount: executed.length, ms: clockWall() - tChain };
        recChain(chain, trace142, tChain);
      } catch (e) {}
      return executed;
    },
    /** v0.1.23: 节点执行画像只读视图（按 lastMs 降序 Top N + 链级汇总），tool-diag 消费 */
    stats(topN) {
      const rows = [];
      stats.forEach(function (st, id) {
        rows.push({ id: id, count: st.count, errors: st.errors, lastMs: st.lastMs, avgMs: Math.round(st.totalMs / Math.max(1, st.count)), lastAt: st.lastAt, lastStatus: st.lastStatus });
      });
      rows.sort(function (a, b) { return b.lastMs - a.lastMs; });
      const n = topN && topN > 0 ? topN : 10;
      return { nodes: rows.slice(0, n), tracked: rows.length, lastChains: Object.assign({}, lastChains) };
    },
    resetStats() { stats.clear(); Object.keys(lastChains).forEach(function (k) { delete lastChains[k]; }); },
    /**
     * v2.1.0: 节点失败台账（只读）——失败原因此前只进日志，无任何程序化出口。
     *   items 按时间倒序（最近优先）；since 为**单调序号游标**，只取 seq > since 的失败
     *   （巡视据此算「本轮新增」；用序号而不用时间戳，避免毫秒同刻重复计入与时钟回拨漏报）。
     */
    fails(topN, since) {
      const n = (typeof topN === 'number' && topN > 0) ? topN : 10;
      const src = (typeof since === 'number' && since > 0) ? __wfFails.filter(function (f) { return f.seq > since; }) : __wfFails;
      return {
        tracked: __wfFails.length,
        items: src.slice(-n).reverse().map(function (f) { return { seq: f.seq, id: f.id, label: f.label, chain: f.chain, at: f.at, msg: f.msg }; })
      };
    },
    /** v2.1.0: 失败台账只读快照（巡视与诊断共用同一份口径） */
    failStats() {
      const byId = {};
      __wfFails.forEach(function (f) { byId[f.id] = (byId[f.id] || 0) + 1; });
      return { tracked: __wfFails.length, max: FAIL_MAX, byId: byId, seq: __wfSeq, lastAt: __wfFails.length ? __wfFails[__wfFails.length - 1].at : 0 };
    },
    /**
     * v2.670.0（R389）：**迟到失败**的公开出口（单一写点，节点不自己动台账）。
     *   只给「已返回、结果后到」的节点用：节点在 run() 里拿住自己的 Promise，
     *   落定后若真失败，回来调这里补一笔。参数只有 id 与原因，label/chain 从登记表里取，
     *   调用方无从编造一个不存在的节点（未登记的 id 直接拒绝，不静默入账）。
     */
    lateFail(id, msg) {
      const node = nodes.get(id);
      if (!node) return { ok: false, reason: 'unknown-node' };
      recLateFail(id, node.label, node.chain, msg);
      WA.log('error', `  ✗ ${node.label || id}（迟到失败：节点返回后才落定）: ` + (msg == null ? '' : msg));
      return { ok: true };
    },
    /** v0.1.42: 链运行历史只读视图（tool-diag 消费）——最近 N 次运行的逐节点耗时序列 */
    history(topN) {
      const n = (typeof topN === 'number' && topN > 0) ? topN : 5;
      const rows = __chainHistory.slice(-n).map(function (h) {
        return { chain: h.chain, at: h.at, ms: h.ms, nodeCount: h.nodes.length,
          slowest: h.nodes.slice().sort(function (a, b) { return b.ms - a.ms; }).slice(0, 3),
          errors: h.nodes.filter(function (x) { return x.status === 'error'; }).length };
      });
      return { tracked: __chainHistory.length, max: HISTORY_MAX, runs: rows };
    },
    resetHistory(chatId) {
      __chainHistory.length = 0;
      __wfFails.length = 0;   // v2.1.0: 台账随历史一并重置（语义：清空运行痕迹）
      try {
        const cid = chatId || ((WA.store && WA.store.chatId) ? WA.store.chatId() : 'wa_default');
        // v2.9.0: 走 store 的受控删除出口（此前裸调 removeItem）——删不掉时没有任何痕迹，
        //   而 resetHistory 的语义是「清空运行痕迹」：删失败会让旧台账在下次 loadHistory 时复活。
        if (WA.store && typeof WA.store.removeVerified === 'function') WA.store.removeVerified('worldaxis_wf_history_' + cid);
      } catch (e) {}
    },
    loadHistory(chatId) {
      try {
        const cid = chatId || ((WA.store && WA.store.chatId) ? WA.store.chatId() : 'wa_default');
        const mainWin = (typeof window !== 'undefined' ? window : global);
        // v2.11.0: 读失败此前被外层 `catch (e) {}` 吞掉，而 __chainHistory 已被清空 ⇒
        //   「工作流历史读不出来」表现为「本会话没有历史」（面板显示空、诊断无痕）。
        let raw = null;
        try { raw = mainWin.localStorage.getItem('worldaxis_wf_history_' + cid); }
        catch (eR) {
          try { if (WA.store && typeof WA.store.reportReadFail === 'function') WA.store.reportReadFail('workflowHistory', 'worldaxis_wf_history_' + cid, eR); } catch (e2) {}
          return;   // 读不到就**不动**内存里的既有历史（清空会让结论更失真）
        }
        __chainHistory.length = 0;
        if (raw) {
          const arr = JSON.parse(raw);
          if (Array.isArray(arr)) {
            arr.slice(-HISTORY_MAX).forEach(function (x) { __chainHistory.push(x); });
          }
        }
      } catch (e) {}
    }
  };
})();
