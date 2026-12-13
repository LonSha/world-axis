/**
 * WorldAxis ui/pages/overview-world-pulse.js (v2.618.0) — 概览页「世界脉搏」聚合块（OPV24-1）
 *
 * ── 它治什么 ────────────────────────────────────────────────────
 *   全开策略（v2.412.0）之后，116 个机制全部运转，但玩家在概览页只能看到
 *   通用诊断（容量/随机源/时间源/心跳…），看不到「世界这轮到底动了什么」——
 *   伏笔悬了几条、暗线开了几案、谁在幕后生活、这一轮有什么可选动向。
 *   数据全在账本里，缺的只是一块玩家一眼能读完的聚合视图。
 *
 * ── 装配点 ──────────────────────────────────────────────────────
 *   挂进概览页玩家汇总（ui/pages/overview-main.js 的 renderOverview），
 *   不新增页面、不新增楼层组件——玩家打开面板即见。
 *
 * ── 口径（与 ui/pages/overview-blocks.js 同一条契约）────────────
 *   1 零控件：只拼 HTML 字符串，不建 DOM、不绑事件、不产生 id。
 *   2 零世界写：只读 WA.foreshadow / WA.threads / WA.enigma / WA.longline /
 *     WA.causal / WA.stagePresence / WA.opportunity / WA.injectBudget 的既有读口。
 *   3 外部依赖只走注入：顶层零 require、零 module.exports——ui/*.js 全部由
 *     vm.runInContext 装载，自挂 WA.<ns>。esc 由 panel.js 经 bind({esc}) 注入，
 *     缺席时兜底成恒等（可见的裸 <，而不是静默看起来正常）。
 *   4 缺模块返回空串：某引擎缺席（未装载/被禁用）时该段返回空串——
 *     缺席好于假值，绝不在此兜底造读数。
 */
(function () {
  'use strict';
  const WA = window.WorldAxis = window.WorldAxis || {};
  let esc = function (s) { return String(s == null ? '' : s); };
  /** 注入外部符号。幂等；返回 API 便于链式调用。非函数不接。 */
  function bind(ctx) {
    if (!ctx) return API;
    if (typeof ctx.esc === 'function') esc = ctx.esc;
    return API;
  }
  /** 薄壳：读数段一律 try 包住——单引擎抛错不拖垮整块，坏段给可见的降级行。 */
  function sect(fn) {
    try { return fn(); } catch (e) {
      return '<div class="wa-dim">世界脉搏·一段读数失败：' + esc(String((e && e.message) || e)).slice(0, 80) + '</div>';
    }
  }
  const DIM0 = '<div class="wa-dim" style="opacity:0.6;font-size:11px;">';
  const DIM1 = '<div class="wa-dim" style="opacity:0.75;font-size:11px;">';
  const sub = function (s) { return DIM1 + '· ' + esc(String(s == null ? '' : s).slice(0, 46)) + '</div>'; };
  /** 数字兜底：读数里不能出现 "undefined"。
   *  与本仓库既有写法逐字一致（ui/pages/char-forge.js、faces-page.js、map-page.js、
   *  player-thread-page.js、timeline-page.js、world-collision-block.js 各有一份 —— 这是各文件的局部约定，
   *  不走全局注入：少一个全局符号，就少一处「谁都能改」的隐式依赖）。
   *
   *  为什么现在补：本文件 indexSect() 与 conflictSect() 一直在调 n(...)（共 9 处：线轴段的总数/在跟/截断与两侧守卫读数、冲突段的对数/对象/立案/截断），
   *  但从 v2.618.0 起这个符号**在本文件里从未定义**。`sect()` 会把 ReferenceError 吞成
   *  「世界脉搏·一段读数失败：n is not defined」，于是「线轴」与「线冲突」的**有数态从没渲染成功过** ——
   *  而缺席/拒收/空三态都正常，所以它一直看起来「只是偶尔少了一行」。
   *  （OPV40-18 的四态真渲染锁第一次给 ok:true 喂数就把它照出来了：锁不是把字面抄一遍，是真跑一遍。） */
  function n(v) { return (typeof v === 'number' && isFinite(v)) ? v : 0; }

  /** ── 伏笔段：在途计数 + 最久三条的标题人话 ── */
  function foreshadowSect() {
    if (!WA.foreshadow || typeof WA.foreshadow.stat !== 'function') return '';
    return sect(function () {
      const st = WA.foreshadow.stat();
      if (!st || !st.total) return DIM0 + '伏笔：暂无（世界还没有埋下任何线）</div>';
      const act = st.active || 0;
      let out = '<div>伏笔：在途 <b>' + esc(act) + '</b> / 累计 ' + esc(st.total)
        + '（已回收 ' + esc(st.triggered || 0) + '·终局 ' + esc(st.closed || 0) + '）'
        + (st.stale ? '<span style="opacity:0.7;">，' + esc(st.stale) + ' 条已搁置过久</span>' : '') + '</div>';
      //  引擎零 list 导出（纪律：零消费能力当场删）——只读 stat 聚合，不猜明细。
      //  这里原先留着一个 `const rows = []` + forEach 猜字段（title/text/name/summary）的循环：
      //  数组恒空，循环一次都不执行，是**看起来在列明细、其实永远不列**的假能力。
      //  foreshadow 的真明细读口不存在，就不在这里编一条；将来引擎给出 list 再回来接。
      // 回收时机提示（OPV25-T2-1）：check() 是引擎的**只读**扫描口（panel.js 已有同款消费，
      //   内部只动模块内 stat 计数、不写世界）。逾期行给「超阈值未推进 N 条 + 最久一条」人话，
      //   阈值从返回值读（thresholdMs），不在此硬编码——口径单一真源。
      try {
        if (typeof WA.foreshadow.check === 'function') {
          const ck = WA.foreshadow.check();
          if (ck && ck.ok && ck.count) {
            const hr = (ck.thresholdMs >= 3600000)
              ? Math.round(ck.thresholdMs / 3600000) + '小时'
              : Math.max(1, Math.round(ck.thresholdMs / 60000)) + '分钟';
            const r0 = ck.rows[0] || {};
            out += '<div class="wa-dim" style="opacity:0.75;font-size:11px;">回收时机：' + esc(ck.count)
              + ' 条超 ' + esc(hr) + ' 未推进，最久「' + esc(String(r0.content || '').slice(0, 24)) + '」</div>';
          }
        }
      } catch (e) { /* 扫描缺席不打紧，主行已成立 */ }
      return out;
    });
  }

  /** ── 暗线段：threads 悬案 + enigma 知情 exclusivity ── */
  function threadsSect() {
    if (!WA.threads || typeof WA.threads.threadStat !== 'function') return '';
    return sect(function () {
      const ts = WA.threads.threadStat();
      if (!ts || !ts.cases) return DIM0 + '暗线：暂无悬案</div>';
      let out = '<div>暗线：悬案 <b>' + esc(ts.open) + '</b> / 停滞 ' + esc(ts.stalled) + '（已收口 ' + esc(ts.resolved) + '·弃 ' + esc(ts.abandoned) + '），线索共 ' + esc(ts.leads) + ' 条</div>';
      // 只读明细：逐案一行「问题[状态]：最新线索」。只读，无控件（details 不在本仓控件判据内，
      //   与 overview-main 的两个折叠壳同款）。openCase/resolve 等写口仍归引擎与正文侧。
      //  引擎零 list 导出（纪律：零消费能力当场删）——逐案明细不猜，只报主行计数
      try {
        if (typeof WA.enigma !== 'undefined' && WA.enigma && typeof WA.enigma.stat === 'function') {
          const es = WA.enigma.stat();
          if (es && (es.total || es.marked)) out += sub('知情隔离：' + (es.total || es.marked) + ' 处（圈外人数 ' + (es.outsiders || 0) + '）');
        }
      } catch (e) { /* enigma 缺席不打紧，暗线主行已成立 */ }
      return out;
    });
  }

  /** ── 幕后生活段：stagePresence 在场/退场读数 + offstageLife 落点名册 ── */
  function stageSect() {
    if (!WA.stagePresence || typeof WA.stagePresence.stat !== 'function') return '';
    return sect(function () {
      const st = WA.stagePresence.stat();
      if (!st) return '';
      const on = st.onstageCount || 0;
      const ticks = st.offstageTicks || 0;
      const reu = st.reunionsAwakened || 0;
      if (!on && !ticks && !reu) return DIM0 + '幕后生活：暂无退场角色在积累生活</div>';
      let out = '<div>幕后生活：在场 ' + esc(on) + ' 人，退场推进 ' + esc(ticks) + ' 轮次，重逢唤醒 ' + esc(reu) + ' 次</div>';
      // 退场落点名册（OPV25 续）：offstageLife.roster() 只读投影——退场角色正在哪、
      //   做什么、离场几轮。最久的排前（最该被想起的排最前），超 3 条折叠。
      try {
        if (WA.offstageLife && typeof WA.offstageLife.roster === 'function') {
          const rows = (WA.offstageLife.roster() || []).slice(0, 3);
          rows.forEach(function (r) {
            // v2.659.0（点）：优先用引擎拼好的那句话（含出处标注），缺席才回落旧拼法。
            //   「旁证」是同一地点此刻还有谁在做什么 —— 只读人物表，读不到就没有这一行。
            const line = r.line || ((r.place || '地点不明') + '，' + (r.doing || '行踪未详'));
            out += sub(r.name + '：' + line + '（离场 ' + (r.roundsAway || 0) + ' 轮）');
            // v2.660.0（下一层）：牵挂/读数那一行。引擎只给「卡里明写的」与「可复算的」两段，
            //   没有就整行不出现 —— 面板不替他说「他大概在想……」。
            if (r.moodLine) out += sub('心里：' + r.moodLine);
            if (r.witness) out += sub('旁证：' + r.witness);
          });
        }
      } catch (e) { /* 名册缺席不打紧，主行已成立 */ }
      return out;
    });
  }

  /** ── 机会动向段：可应答卡片（take/defer/decline 三键，panel 委托绑定，本模块零控件契约不变）── */
  function opportunitySect() {
    if (!WA.opportunity || typeof WA.opportunity.list !== 'function') return '';
    return sect(function () {
      const allRows = (WA.opportunity.list() || []);
      const rows = allRows.slice(0, 3);
      if (!rows.length) return DIM0 + '机会动向：暂无可选动向（世界在等你的下一步）</div>';
      //  ⚠ 这一行原来拿 rows.length 报「在途 N 条」——rows 已经 slice(0,3)，
      //  在途 7 条时会报成 3 条。判据的输入面不得窄于事实：计数用全量，只有列出才截断。
      let out = '<div>机会动向：在途 <b>' + esc(allRows.length) + '</b> 条'
        + (allRows.length > rows.length ? '<span style="opacity:0.7;">（下面只列最近 ' + esc(rows.length) + ' 条）</span>' : '')
        + '</div>';
      rows.forEach(function (v) {
        //  ⚠ 真字段：`rowView()`（engines/opportunity.js:478）给的是
        //      { id, key, source, sourceLabel, from, actors, severity, stage, active, ... }
        //  这里原读 `v.title || v.text || v.name || v.summary || v.id`——前四个**一个都不存在**，
        //  所以永远落到 `v.id`，而 id 是 `'op:' + source + ':' + ref` 的工程句柄
        //  （`ui/panel.js:6603` 的同一份消费也是把 id 当**编号**用、另配 sourceLabel/stage/actors 成句）。
        //  把账本编号印给玩家 = 面板自己造了「第二措辞真源」且比真源更差。
        //  一句话从真字段拼：类别（sourceLabel 中文）+ 事由（from 是一整句人话）+ 阶段中文 + 涉及者。
        //  `stage` 只有 open / deferred 两种会流到这里（list() 默认只返回 active 行），
        //  所以两值映射就够，不引引擎枚举表另起一套。
        const cat = String(v.sourceLabel || '').trim();
        const why = String(v.from || '').trim();
        const who = (v.actors && v.actors.length) ? v.actors.join('、') : '未记录涉及者';
        const stageCn = v.stage === 'deferred' ? '已缓办' : (v.stage === 'open' ? '等你回应' : String(v.stage || ''));
        out += '<div class="wa-dim" style="opacity:0.75;font-size:11px;margin-top:2px;">· '
          + (cat ? '<b>' + esc(cat) + '</b>：' : '')
          //  from 缺席不静默吞行——「本来就没有描述」要说出来，不能看起来像这条不存在。
          + (why ? esc(why.slice(0, 60)) : '<span style="opacity:0.7;">（这一条没留下描述）</span>')
          + '<span style="opacity:0.7;">（' + esc(stageCn) + '·' + esc(who) + '）</span>'
          + ' <button type="button" data-op-act="defer" data-op-id="' + esc(v.id || '') + '" style="font-size:10px;padding:0 6px;margin-left:4px;cursor:pointer;">缓办（1天）</button>'
          + ' <button type="button" data-op-act="decline" data-op-id="' + esc(v.id || '') + '" style="font-size:10px;padding:0 6px;cursor:pointer;">放弃</button></div>';
      });
      // 「接下」不放这里：respond('take') 需要真实行动者与目标（act.add 在正文侧排队），
      //   面板凭空编人等于替世界伪造行动 —— 接下请在正文里回应，模型会看到机会块并替行动者处理。
      return out + '<div class="wa-dim" style="opacity:0.55;font-size:10px;">接下请在正文里回应（世界按行动者排队）；此处只做缓办与放弃。</div>';
    });
  }

  /** ── 故事分支段：待决选择点 + 选项按钮（走 storyChoice.confirm，panel 委托绑定）── */
  function storySect() {
    if (!WA.storyChoice || typeof WA.storyChoice.pending !== 'function') return '';
    return sect(function () {
      let pts = [];
      try { const p = WA.storyChoice.pending(); pts = (p && p.ok && p.points) ? p.points : []; } catch (e) { pts = []; }
      if (!pts.length) return '';
      let out = '<div>故事分支：待决 <b>' + esc(pts.length) + '</b> 处</div>';
      pts.slice(0, 3).forEach(function (pt) {
        let opts = [];
        try {
          const rv = (typeof WA.storyChoice.review === 'function') ? WA.storyChoice.review(pt.id) : null;
          // OPV25-T2-2a：不再滤掉 allowed:false——预演未过的选项**可见但不可点**（见下）。
          opts = (rv && rv.ok && rv.options) ? rv.options.filter(function (o) { return o && o.label; }).slice(0, 4) : [];
        } catch (e) { opts = []; }
        out += '<div class="wa-dim" style="opacity:0.75;font-size:11px;margin-top:2px;">· ' + esc(String(pt.prompt || pt.id || '').slice(0, 40)) + '</div>';
        opts.forEach(function (o) {
          // 预演未过（present 阶段 rehearsal.preview 校验失败）⇒ 纯文本展示，不给按钮——
          //   点了也必被 confirm 拒收（preview-rejected），如实标注走不通比诱导点击诚实。
          if (o.allowed === false || (o.preview && o.preview.ok === false)) {
            out += '<div style="font-size:10px;margin:2px 0 2px 8px;opacity:0.5;">· ' + esc(String(o.label).slice(0, 18)) + (o.costs ? '（' + esc(String(o.costs).slice(0, 12)) + '）' : '') + '〔预演未过，走不通〕</div>';
            return;
          }
          out += ' <button type="button" data-sc-id="' + esc(pt.id || '') + '" data-sc-opt="' + esc(o.label) + '" style="font-size:10px;padding:0 6px;margin:2px 4px 2px 8px;cursor:pointer;">' + esc(String(o.label).slice(0, 18)) + (o.costs ? '（' + esc(String(o.costs).slice(0, 12)) + '）' : '') + '</button>';
        });
      });
      // 分支树计数行（OPV25-T2-2b）：已决/未决一眼看清——玩家知道自己的选择都被记着账。
      try {
        if (WA.branchTree && typeof WA.branchTree.stat === 'function') {
          const bs = WA.branchTree.stat();
          if (bs && bs.nodes) out += sub('分支树：' + bs.nodes + ' 个节点（已决 ' + (bs.withChoice || 0) + '·根 ' + (bs.roots || 0) + '）');
        }
      } catch (e) { /* 树统计缺席不打紧，主行已成立 */ }
      return out;
    });
  }

  /** ── 长线因果段：longline 誓约/逾期 + causal 活动链 ── */
  function longlineSect() {
    let out = '';
    if (WA.longline && typeof WA.longline.stat === 'function') {
      out += sect(function () {
        const st = WA.longline.stat();
        if (!st) return '';
        const keys = Object.keys(st);
        const n = keys.filter(function (k) { return typeof st[k] === 'number' && st[k] > 0; }).length;
        const interesting = (st.active != null) ? st.active : (st.open != null) ? st.open : null;
        if (interesting == null && !n) return DIM0 + '长线：暂无进行中的誓约</div>';
        return '<div>长线：进行中 <b>' + esc(interesting != null ? interesting : n) + '</b> 条' + (st.overdue ? '，逾期 ' + esc(st.overdue) : '') + '</div>';
      });
    }
    if (WA.causal && typeof WA.causal.stateView === 'function') {
      out += sect(function () {
        const sv = WA.causal.stateView();
        if (!sv) return '';
        const chains = sv.chains || sv.chainsCount || (Array.isArray(sv) ? sv.length : 0);
        const act = sv.active || sv.open || 0;
        if (!chains && !act) return DIM0 + '因果链：暂无活动链</div>';
        return '<div>因果链：活动 <b>' + esc(act || chains) + '</b> 条' + (sv.settled ? '（已结算 ' + esc(sv.settled) + '）' : '') + '</div>';
      });
    }
    return out;
  }

  /** ── 本轮注入段：预算裁决读数（谁被折叠/丢弃一目了然）── */
  function budgetSect() {
    if (!WA.injectBudget || typeof WA.injectBudget.volumeView !== 'function') return '';
    return sect(function () {
      const v = WA.injectBudget.volumeView();
      if (!v) return '';
      const parts = [];
      if (v.planned != null) parts.push('计划 ' + v.planned);
      if (v.folded) parts.push('折叠 ' + v.folded);
      if (v.dropped) parts.push('丢弃 ' + v.dropped);
      if (v.kept) parts.push('保留 ' + v.kept);
      if (!parts.length) return DIM0 + '本轮注入：暂无裁决读数（世界还没开口）</div>';
      let out = '<div>本轮注入：' + esc(parts.join('·')) + '</div>';
      // token 一眼读数（OPV26-O1）：总量 + 共享池余量 + 最大消耗源。rows 是 volumeView
      //   的逐源对照（panel 预算板已有详表），这里只给「钱花哪了」的一句话答案。
      try {
        if (v.tokens) {
          const top = (v.rows || []).slice().sort(function (a, b) { return (b.tokens || 0) - (a.tokens || 0); })[0];
          out += sub('共 ' + v.tokens + ' token'
            + (v.poolRemain != null ? '（池余 ' + v.poolRemain + '）' : '')
            + (top && top.tokens ? '，大头：' + top.source + ' ' + top.tokens + 't' : ''));
        }
      } catch (e) { /* token 读数缺席不打紧，主行已成立 */ }
      return out;
    });
  }

  /**
   * ── 读者面段（V30 OPV30-3）：十台读者引擎的一份同读 ──
   *   既有六段讲「世界做了什么」，本段讲「读者被磨成什么样」——记忆还剩多少、
 *   这一轮读起来累不累、哪条线已经看不见了、欠的回报到期没有。
 *   口径与既有各段逐字同规格：
 *     · 主行只读 `readerSurface.snapshot()`（引擎侧十台的唯一仲裁者）；
 *     · 副行读各台自己的 `view()`，**只摘引擎已经算好的档位字段**，不在此二次判定；
 *     · 一台都没读数（全 unknown）⇒ 出 DIM0 明说「读者面还没有读数」，不造数；
 *     · 单台抛错由 sect() 隔离，不拖垮世界脉搏整块。
   */
  var RD_SURFACE_NS = 'readerSurface';
  var RD_PARALLEL = [
    { ns: 'readerMemory', cn: '记忆', field: 'count', cap: 'cap' },
    { ns: 'readerLoad', cn: '负荷', field: 'band' },
    { ns: 'readerAttention', cn: '注意力', field: 'band' },
    { ns: 'recallCue', cn: '线索', field: 'shapeOk' },
    { ns: 'jargonDebt', cn: '术语债', field: 'knownTotal' },
    { ns: 'threadVisibility', cn: '可见度', field: 'byGrade' },
    { ns: 'rewardLag', cn: '回报延迟', field: 'byBand' },
    { ns: 'pacingFatigue', cn: '节奏疲劳', field: 'band' },
    { ns: 'readerConfusion', cn: '换位混乱', field: 'band' },
    { ns: 'readerInjectTier', cn: '注入档', field: 'live' }
  ];
  function readerSect() {
    if (!WA.readerSurface || typeof WA.readerSurface.snapshot !== 'function') return '';
    return sect(function () {
      const sn = WA.readerSurface.snapshot();
      if (!sn || sn.ok !== true) return '';
      const rows = sn.rows || [];
      // 一台都没有真实读数（全 unknown）⇒ 读者面确实还没被喂过：明说，不造数。
      const live = rows.filter(function (r) { return r && r.band && r.band !== 'unknown'; });
      let out = '<div>读者面：' + (sn.alarmed ? '<b style="color:#b94;">' + esc(sn.alarmed) + ' 台在告警</b>' : '<b>平静</b>')
        + '（' + esc(live.length) + '/' + esc(sn.total) + ' 台有读数）</div>';
      // 副行：逐台只报「引擎自己算出的那个字段」，一次一句，最多四条（不刷屏）。
      const parts = [];
      RD_PARALLEL.forEach(function (spec) {
        if (parts.length >= 4) return;
        const mod = WA[spec.ns];
        if (!mod || typeof mod.view !== 'function') return;
        try {
          const v = mod.view();
          if (!v) return;
          const val = v[spec.field];
          // 0 不是读数：`术语债 0`／`记忆 0 条` 是「还没有数据」，不是「数据是零」。
          //   引擎侧对这件事有专门判据（术语债的 knownTotal 从 0 起步、loadBand 的
          //   unknown 档都不计时），面板不再把缺席渲染成一次真实测量。
          if (val == null || val === '' || val === 'unknown' || val === false) return;
          if (val === 0 || (typeof val === 'number' && isNaN(val))) return;
          if (spec.cap) {
            const cap = v[spec.cap];
            if (!Number(val)) return;                       // 0 条就是还没有，不占副行
            parts.push(spec.cn + ' ' + val + (cap != null ? '/' + cap : '') + ' 条');
          } else if (spec.field === 'byGrade' || spec.field === 'byBand') {
            const hot = Object.keys(val).filter(function (k) { return val[k] > 0; })
              .map(function (k) { return k + ' ' + val[k]; });
            if (!hot.length) return;
            parts.push(spec.cn + ' ' + hot.slice(0, 3).join('·'));
          } else if (spec.field === 'shapeOk') {
            if (val !== false) return;
            parts.push(spec.cn + '读数形状不符（已置空）');
          } else {
            parts.push(spec.cn + ' ' + val);
          }
        } catch (e) { /* 单台副行缺席不打紧，主行已成立 */ }
      });
      //  副行只列**非空**读数：某台有读数但各项全零（如可见度五档全 0）时，
      // 它在主行计入「n/10 台有读数」，副行不硬凑一句。两种如实分开报，
      // 不拿「副行为空」伪装成「没人有读数」，也不拿零值凑一句话。
      if (parts.length) out += sub(parts.join('｜'));
      if (!parts.length && !live.length) {
        out += DIM0 + '读者面还没有读数（十台都在待命，等第一轮阅读发生）</div>';
      }
      return out;
    });
  }
  /**
   * V31（v2.619.0）正文度量段：读 rxCraftBrief.inspect() 的 18 台读数。
   *
   * 三条如实边界：
   *   ① 模块缺席 / 没有正文样本 ⇒ 整段缺席（返回空串），不给面板留空白框；
   *   ② 总台 enabled=false 时**也照常显示读数** —— 这是「给你看这一轮写得怎么样」，
   *      不是注入产物；开关管的是「要不要把提示送进下一轮」，不是「要不要量」；
   *   ③ 只报引擎自己算出的档位与一句话原因，面板不重算、不翻译成评分。
   */
  function craftSect() {
    if (!WA.rxCraftBrief || typeof WA.rxCraftBrief.inspect !== 'function') return '';
    let ins = null;
    try { ins = WA.rxCraftBrief.inspect(); } catch (e) { ins = null; }
    if (!ins || ins.ok !== true) return '';          // 无样本 / 读不到 ⇒ 整段缺席
    const rows = ins.rows || [];
    if (!rows.length) return '';
    const alarm = rows.filter(function (r) { return r.band === 'alarm'; });
    const watch = rows.filter(function (r) { return r.band === 'watch'; });
    let out = '<div>这一轮怎么写出来的：'
      + (alarm.length ? '<b style="color:#b94;">' + esc(alarm.length) + ' 项要改</b>' : '<b>没有硬伤</b>')
      + '（' + esc(alarm.length + watch.length) + '/' + esc(rows.length) + ' 项有读数建议）</div>';
    // 副行：只列最该改的三条，带引擎自己给的理由（不重写正文，只指出写法）。
    const parts = (alarm.length ? alarm : watch).slice(0, 3).map(function (r) {
      return r.label + '：' + (r.why || r.band);
    });
    if (parts.length) out += sub(parts.join('｜'));
    if (parts.length) out += sub(parts.join('｜'));
    // v2.620.0（V32）：走势副行。V31 只答「这一轮写得怎么样」，答不了
    //   「在变好还是变坏」。这里只多一行，且**只在有趋势时出现**——
    //   样本不足（<3 条）时 trendBoard() 返回空串，面板不多一行字。
    const trendLine = trendBoard();
    if (trendLine) out += sub(trendLine);
    return out;
  }
  /**
   * V32（v2.620.0）走势行：读 rx-trend.board()，只报「在恶化」与「缠着非 ok 档」的台。
   *
   * 三条如实边界：
   *   ① 模块缺席 ⇒ 返回空串（整行缺席，不给面板留空框）；
   *   ② 只读 view().ring，**不触发任何一次分析**——面板不得改变读数；
   *   ③ 台名用面板自己的显示名（与 UNITS.label 同源），不裸露 ns。
   */
  /**
   * V32：趋势行用的台名表（**纯静态字面量，不跑任何分析**）。
   *
   * ── 为什么不直接读 rxCraftBrief ──
   *   · `WA.rxCraftBrief.view()` 内部会跑 `inspect()` ⇒ **23 台各分析一次**
   *     ⇒ 每台往自己的 `ring` 里 push 一条。面板是只读面，调它等于把
   *     「读面板」变成「写趋势数据」，V32 整条线的趋势读数会因此污染。
   *   · `UNITS` 导出只是 ns 字符串数组，不带中文名。
   *   故这里放一份**显示名字面量**，并由 tests/rx-trend-v2620.js 钉住它与
   *   `rxCraftBrief` 的 `UNITS[].label` **逐字同源**（漂移即红），
   *   与仓库里 VIS_NAMES 的做法同规格（显示名可副本，但必须有锁盯住同源）。
   */
  const TREND_LABELS = {
    rxSentenceLength: '句长', rxParagraphMass: '段落', rxDialogueRatio: '对白',
    rxQuoteBalance: '引号', rxRepetition: '复读', rxClauseChain: '逗号链',
    rxPronounLoad: '指代', rxConnectiveDensity: '连接词', rxNumeralLoad: '数值',
    rxAdverbLoad: '副词', rxClicheDensity: '套话', rxSensorySpread: '感官',
    rxActionVerb: '动作', rxPovMix: '人称', rxTimeAnchor: '时间锚',
    rxPlaceAnchor: '地点锚', rxQuestionLoad: '问句', rxTagDump: '标签泄漏',
    rxDeRun: '的连环', rxDialogueTag: '对白标签', rxImageRepeat: '意象复现',
    rxTranslationese: '翻译腔', rxInfoDensity: '信息过密',
    rxTensionCurve: '张力',
    rxHookLoad: '钩子',
    rxChapterBeat: '节拍',
    rxBeatDensity: '节拍密度',
    rxSceneCut: '硬切',
    rxTransitionQuality: '过渡',
    rxEmotionArc: '情绪弧',
    rxSetupPayoff: '铺垫',
    rxForeshadowDebt: '伏笔',
    rxPromiseLedger: '承诺',
    rxProseVoice: '文风',
    rxParagraphFlow: '段衔接',
    rxStakesLedger: '利害'
  };
  function trendBoard() {
    if (!WA.rxTrend || typeof WA.rxTrend.board !== 'function') return '';
    if (!WA.rxCraftBrief || !Array.isArray(WA.rxCraftBrief.UNITS)) return '';
    let units = [];
    try {
      units = WA.rxCraftBrief.UNITS.map(function (ns) {
        const e = WA[ns];
        if (!e || typeof e.view !== 'function') return null;
        const v = e.view();
        return { ns: ns, label: TREND_LABELS[ns] || ns, ring: v ? v.ring : null };
      }).filter(Boolean);
    } catch (e) { return ''; }
    let b = null;
    try { b = WA.rxTrend.board(units); } catch (e) { return ''; }
    if (!b || b.ok !== true || !b.rows.length) return '';
    const shown = b.rows.slice(0, 3).map(function (r) {
      return (r.label || r.ns) + ' ' + (r.trend === 'worsening' ? '在变坏' : '缠在' + r.band) + '（' + r.streak + ' 轮）';
    });
    return '走势：' + shown.join('｜') + (b.rows.length > 3 ? ' 等 ' + b.rows.length + ' 台' : '');
  }
  /**
   * 聚合块：按「世界在动什么」的顺序拼六段。
   * 全部段都为空时返回空串——本块整体缺席，不给面板留空白框。
   */
  function savedCraftCurve() {
    const log = WA.rxTrendLog;
    if (!log) return '';
    const rows = log.view().rows;
    const points = rows.slice(-8);
    if (!points.length) return '';
    const bars = points.map(function (p) {
      if (!p.measured) return '<li>第 ' + esc(p.round) + ' 轮：缺测</li>';
      const label = '第 ' + p.round + ' 轮：' + p.alarm + ' 项要改、' + p.watch + ' 项提醒、' + p.ok + ' 项正常';
      return '<li title="' + esc(label) + '">' + esc(label) + ' <span aria-hidden="true">'
        + '█'.repeat(p.alarm) + '░'.repeat(p.watch) + '</span></li>';
    });
    const pair = rows.filter(p => p.measured > 0).slice(-2);
    const words = {ok: '正常', watch: '提醒', alarm: '要改'};
    const table = pair.length !== 2 ? '不足两个有样本轮次' : '<table><caption>最近两轮文风对照</caption><thead><tr><th>指标</th>' + pair.map(p => '<th>第 ' + esc(p.round) + ' 轮</th>').join('') + '</tr></thead><tbody>'
      + Array.from(new Set(pair.flatMap(p => Object.keys(p.bands)))).map(ns => '<tr><th>' + esc(ns) + '</th>' + pair.map(p => '<td>' + (words[p.bands[ns]] || '缺测') + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
    return '<details class="wa-rx-saved"><summary>近 ' + points.length + ' 轮文风曲线</summary><ol>' + bars.join('') + '</ol>' + table + '</details>';
  }
  /** ── 线轴段（OPV40-03）：五本线账的一行总读 ──
   *  它治什么：本块原有四段各报各的（伏笔在途 / 暗案几桩 / 幕后几人 / 机会几条），
   *  玩家读完仍答不出「合起来几条线」。这一行只读 `threadIndex.build()`（EXV40-02 的归一），
   *  不在这里二次归并 —— 归并逻辑若长两份，迟早对不上。
   *  纪律：缺席逐条点名（`absent[]`），截断报数（`truncated/hidden`），无引擎返回空串。
   */
  function indexSect() {
    if (!WA.threadIndex || typeof WA.threadIndex.build !== 'function') return '';
    return sect(function () {
      const r = WA.threadIndex.build({ cap: 200 });
      if (!r || r.ok !== true) return DIM0 + '线轴：读数不可用（' + esc(String((r && r.reason) || 'unknown')) + '）—— 不是「没有线」</div>';
      const c = r.counts || {};
      const by = c.byOwner || {};
      const parts = [
        ['伏笔', by.foreshadow], ['悬案', by.threads], ['怪谈', by.eccentric],
        ['支线', by.sprout], ['暗流', by.current]
      ].filter(function (x) { return x[1] > 0; }).map(function (x) { return x[0] + ' ' + x[1]; });
      const aware = (c.byAware || {});
      const percept = (aware.seen || 0) + (aware.trace || 0);
      let out = '<div>线轴：共 <b>' + esc(n(c.total)) + '</b> 条，其中在跟 <b>' + esc(n(c.active)) + '</b> 条'
        + (parts.length ? '（' + esc(parts.join(' · ')) + '）' : '')
        + (percept ? '；你能感知 ' + esc(percept) + ' 条' : '') + '</div>';
      if (r.absent && r.absent.length) {
        out += sub('缺席（逐条点名）：' + r.absent.map(function (a) { return a.source + '（' + a.why + '）'; }).join('；'));
      }
      if (r.truncated) out += sub('另有 ' + n(r.hidden) + ' 条未列出（cap ' + n(r.cap) + '）');
      // v2.654.0（EXV40-10 的第一个消费方）：相关线对数 —— 两条各自留着，**不合并**。
      //   为什么这行要写「不合并」：读者看到「相关」二字最容易想到的就是「那你怎么不把它们并成一条」，
      //   这里的句子直接把答案摆在数字旁边。
      try {
        if (WA.threadMergeGuard && typeof WA.threadMergeGuard.build === 'function') {
          const mg = WA.threadMergeGuard.build({ cap: 1 });
          const pairs = mg && mg.ok === true ? n(mg.counts && mg.counts.pairs) : 0;
          if (pairs) {
            out += sub('另记了 ' + pairs + ' 对相关（两条各自留着，不合并）'
              + (n(mg.counts.dangling) ? '；其中 ' + n(mg.counts.dangling) + ' 对有一侧已经不在了' : ''));
          }
        }
      } catch (e) { /* 少一行不影响线轴段 */ }
      // v2.654.0（EXV40-11 的第一个消费方）：已钉出处的线有几条。
      //   只说「钉了」，不说「有效」：核对口不在这里，判不了的事不冒充判过（未判 ≠ 全部有效）。
      try {
        if (WA.threadAnchor && typeof WA.threadAnchor.build === 'function') {
          const an = WA.threadAnchor.build({ cap: 1 });
          const pinned = an && an.ok === true ? n(an.counts && an.counts.pinned) : 0;
          if (pinned) out += sub('其中 ' + pinned + ' 条钉了出处（最早的那条事实；此后不许改写）');
        }
      } catch (e) { /* 同上 */ }
      return out;
    });
  }

  /** ── 线冲突段（EXV40-05）：同一对象下两案证据反向，只列对、不裁决 ── */
  function conflictSect() {
    if (!WA.threadConflict || typeof WA.threadConflict.build !== 'function') return '';
    return sect(function () {
      let r = null;
      try { r = WA.threadConflict.build({ cap: 60 }); } catch (e) {
        return DIM0 + '线冲突：读数失败（' + esc(String((e && (e.message || e)) || 'unknown')) + '）—— 不落成空态</div>';
      }
      if (!r || r.ok !== true) {
        return DIM0 + '线冲突：读数不可用（' + esc(String((r && r.reason) || 'unknown')) + '）—— 不是「没有冲突」</div>';
      }
      const c = r.counts || {};
      let out = '<div>线冲突：同一对象下两案证据反向 <b>' + esc(n(c.pairs)) + '</b> 对'
        + '（扫过 ' + esc(n(c.subjects)) + ' 个对象 / ' + esc(n(c.casesScanned)) + ' 桩立案）'
        + '—— <b>本段不裁决</b>，两案都留在账上</div>';
      (r.pairs || []).slice(0, 3).forEach(function (p) {
        out += sub('「' + p.subject + '」：' + p.a.question + '（支持 ' + p.a.support + ' / 反证 ' + p.a.refutes + '）'
          + ' ↔ ' + p.b.question + '（支持 ' + p.b.support + ' / 反证 ' + p.b.refutes + '）');
      });
      if ((r.pairs || []).length > 3) out += sub('另有 ' + ((r.pairs || []).length - 3) + ' 对未列出');
      if (r.truncated) out += sub('另有 ' + n(r.hidden) + ' 对未列出（cap ' + n(r.cap) + '）');
      if (r.absent && r.absent.length) {
        out += sub('缺席（逐条点名）：' + r.absent.map(function (a) { return a.source + '（' + a.why + '）'; }).join('；'));
      }
      return out;
    });
  }

  function autonomyBlock() {
    if (!WA.livingWorld?.autonomyStatus) return '';
    const a = WA.livingWorld.autonomyStatus(), r = a.last;
    const summary = r ? `第${Number(r.day)}日 · 用餐 ${Number(r.meals)} · 缺粮 ${Number(r.unmet)} · 调运 ${Number(r.shipped)} · 补货 ${Number(r.produced)} · 消息送达 ${Number(r.delivered)}` : '暂无结算';
    return `<div><button type="button" class="wa-btn" data-wa-autonomy="${a.enabled ? 'off' : 'on'}">${a.enabled ? '暂停' : '开启'}自主运行</button> 本聊天每现实小时推进一天，重新打开时补算，暂停期间不累计。<div role="status" data-wa-autonomy-result>${esc(a.blocked || summary)}</div></div>`;
  }
  function worldPulseBlock() {
    const body = foreshadowSect() + threadsSect() + indexSect() + conflictSect() + stageSect() + storySect() + opportunitySect() + longlineSect() + budgetSect() + readerSect() + craftSect() + sect(savedCraftCurve);
    if (!body) return '';
    // wa-pulse-res：机会应答的结果回显行。常在场（登记 ids 层的理由：它是「块渲染了但
    //   id 写错」这类断裂的观测点，与 wa-first-out 的先例同规格——面板回显，不是控件）。
    //   值由 panel.js 的委托绑定写入（opportunity.respond 的结果原文），本模块只留位置。
    return '<div class="wa-sec">世界脉搏<span class="wa-dim">（世界这轮动了什么，一眼读完）</span></div>'
      + '<div style="margin:4px 0 8px;">' + body
      + '<div id="wa-pulse-res" class="wa-dim" style="opacity:0.8;font-size:11px;min-height:14px;"></div></div>';
  }

  const API = {
    autonomyBlock, worldPulseBlock: worldPulseBlock,
    bind: bind,
    ver: '2.618.0'
  };
  WA.panelWorldPulse = API;
  if (typeof WA.registerModule === 'function') {
    WA.registerModule('ui/pages/overview-world-pulse.js', { kind: 'ui', ver: '2.618.0' });
  }
})();