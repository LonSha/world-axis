'use strict';
/**
 * ui/pages/panel-seg-pages1.js — 面板页面渲染段体（v2.670.0 · A 方案第二阶段）
 *
 * 拆的是什么：ui/panel.js 里 renderInject / renderEvents 的函数体搬到本文件，**逐字未改**，
 *   面板侧只留一段转发（`// <<<OPV2670-PAGES1 ...>>>` 标记包住）。重组机制见 tests/panel-source.js：
 *   把标记块整段换回段体，于是引用面门禁 / 死子面读数 / 文本锚点在重组面上逐字可见 ——
 *   拆文件不该让任何判据的可见面变窄。
 *
 * 为什么拆：A 方案第二阶段（不引框架的组件化）。拆的是文件边界，不是行为：
 *   渲染结果逐字节相同，控件 id 一个没改，按钮行为仍由面板的 bindBody 统一处理。
 *
 * 依赖注入（为什么不是复制）：段体引用的 VIS_NAMES / __rvwTip / _msTs / esc / navBtn 是面板闭包里的东西。
 *   按本仓既有纪律（overview-blocks / tools-page 同款）：只把引用注入过去，**不复制实现**，
 *   否则两处实现会漂。段文件顶部的同名 `let` 是代理位，bind 时换成本体；
 *   其中 let 型的动态值（如 __rvwTip / __memQ / __devMode）**每次渲染前重新注入**。
 */
(function () {
  'use strict';
  const VERSION = '2.670.0';
  // 与 ui/pages/*.js 同款：本文件自带局部 WA（ui-gate-sync.fresh 的 vm 里没有全局 WA）。
  const WA = window.WorldAxis = window.WorldAxis || {};
  let __d = {};
  /** 面板侧每次渲染前注入依赖（动态值每次刷新，不在装载期取一次就存着）。 */
  function bind(d) { __d = d || {}; }
  // ── 代理位：与段体里的自由符号逐名对应。bind 之前是 null（调用即抛，不静默）。 ──
  let VIS_NAMES = null;
  let __rvwTip = null;
  let _msTs = null;
  let esc = null;
  let navBtn = null;
  let evPendingHtml = null;
  let panelEl = null;
  function __apply() {
    VIS_NAMES = __d.VIS_NAMES;
    __rvwTip = __d.__rvwTip;
    _msTs = __d._msTs;
    esc = __d.esc;
    navBtn = __d.navBtn;
    evPendingHtml = __d.evPendingHtml;
    panelEl = __d.panelEl;
  }
  // ══ 段体开始（原 ui/panel.js 2406–2008 行，逐字搬迁，一个字符未改）══
  function renderInject() {
    const vis = (function () { try { return WA.render.getVisibility(); } catch (e) { return {}; } })();
    const SOURCES = (WA.render && WA.render.SOURCES) || [];
    const NAMES = VIS_NAMES;   // v2.51.0: 单一真源（此前是本函数内的局部手写表，与导演页各一份）
    // v2.150.0(RP4): 注入价值三枚控件的当前值。取不到时按模块 DEF 兜底（渲染不因模块缺席而消失：
    //   控件在场而模块不在 ⇒ 点下去会如实报 module-missing，比「控件凭空不见」可诊断）。
    const ivCfg = (function () {
      try { return (WA.injectValue && WA.injectValue.getSettings) ? WA.injectValue.getSettings() : { enabled: true, zeroRefRounds: 3, maxKeys: 12 }; }
      catch (e) { return { enabled: true, zeroRefRounds: 3, maxKeys: 12 }; }
    })();
    let out = '';
    out += '<div class="wa-sec">本轮注入落地<span class="wa-dim">（世界状态到底进没进最终 prompt）</span></div>';
    out += (function () {
      try {
        if (!WA.injectInspector || !WA.injectInspector.getLastSnapshot) return '<div class="wa-empty">注入自检引擎未加载</div>';
        const snap = WA.injectInspector.getLastSnapshot();
        if (!snap) return '<div class="wa-item wa-dim">尚无可讲的注入记录——先推演一轮，再回来看。</div>';
        const txt = WA.injectInspector.statusText(snap.status, snap.scope);
        const lv = snap.landed ? 'wa-on' : '';
        const rows = [];
        rows.push('<div class="wa-kv"><span>判定</span><b class="wa-badge ' + lv + '">' + esc(txt) + '</b></div>');
        if (snap.apiType) rows.push('<div class="wa-kv"><span>通道</span><b>' + esc(snap.apiType) + '</b></div>');
        if (snap.ourIndex != null) rows.push('<div class="wa-kv"><span>命中位置</span><b>' + esc(String(snap.ourIndex)) + '</b></div>');
        if (snap.ourContentLen != null) rows.push('<div class="wa-kv"><span>注入长度</span><b>' + esc(String(snap.ourContentLen)) + ' 字符</b></div>');
        if (snap.messageCount != null) rows.push('<div class="wa-kv"><span>消息数</span><b>' + esc(String(snap.messageCount)) + '</b></div>');
        if (snap.promptLength != null) rows.push('<div class="wa-kv"><span>prompt 长度</span><b>' + esc(String(snap.promptLength)) + '</b></div>');
        rows.push('<div class="wa-kv"><span>时间</span><b>' + esc(_msTs(snap.at)) + '</b></div>');
        return '<div class="wa-item">' + rows.join('') + '</div>';
      } catch (e) { return '<div class="wa-empty">读取注入快照失败（' + esc(e && e.message) + '）</div>'; }
    })();
    // v2.591.0（R266 / NAR-1）：引导弧窗口。**只读**这一格 —— 弧定义由 plan() 写入（作者侧），
    //   面板这里只回答「这一刻窗口里有哪几拍、出窗几拍、为什么是空」。
    //   与「信息暗礁 / 伏笔配给」的分工：那两条管埋与回收，这一条管**在场窗口**。
    out += '<div class="wa-sec">引导弧<span class="wa-dim">（多拍长线：只说窗口内该在场的拍，出窗即退场）</span></div>';
    out += (function () {
      const G = WA.arcGuideBridge;
      if (!G || typeof G.view !== 'function') {
        return '<div class="wa-item" id="wa-inj-arc-absent"><b>引导弧</b>：引擎缺席'
          + '（<code>engines/arc-guide-bridge.js</code> 未装载）—— 这不是「没有弧」，是未能读取的项目</div>';
      }
      let v = null;
      try { v = G.view({}); } catch (e) { v = null; }
      if (!v || v.ok !== true) {
        return '<div class="wa-item" id="wa-inj-arc-absent"><b>引导弧</b>：读不出来'
          + '（' + esc(String((v && v.why) || 'read-threw')) + '）—— 不拿空账冒充</div>';
      }
      let line = '';
      try { line = G.summaryText(v); } catch (e) { line = ''; }
      return '<div class="wa-item">' + esc(line) + '</div>'
        + (v.rows.length ? '<div class="wa-dim">' + v.rows.map(function (r) {
            return '· ' + esc(String(r.id)) + '　深度 ' + esc(String(r.depth))
              + '　在场 ' + esc(String(r.active === null ? '—' : r.active))
              + '　窗口 ' + esc(String(r.inject.length)) + ' 拍'
              + (r.expired ? '　出窗 ' + esc(String(r.expired)) : '')
              + (r.why ? '　' + esc(String(r.why)) : '');
          }).join('<br/>') + '</div>' : '')
        + '<div class="wa-row"><button class="wa-btn" id="wa-inj-arc" title="引导弧诊断：每弧的深度 / 在场拍 / 窗口内拍数 / 出窗拍数 / 未到拍 / 为什么是空 + 关键词登记（原始记录 arcGuideBridge.diagnose()）—— 只读，不改弧定义">引导弧诊断</button></div>'
        + '<div id="wa-inj-arc-out" class="wa-out"></div>';
    })();
    out += '<div class="wa-sec">注入预算裁决</div>';
    out += (function () {
      try {
        const li = (WA.store.get().lastInjection) || null;
        if (!li) return '<div class="wa-item wa-dim">尚未发生注入；推演一轮后此处显示预算用量与折叠/丢弃明细。</div>';
        // v2.301.0（EXV11-5）：注入双面视图 —— 主路径（li.len / li.hosted.ok）与宿主槽位
        //   （li.hosted.chars / li.hosted.key）并排；差异红标。同源读存档快照，不重算、纯只读。
        const hd = li.hosted || null;
        const dual = (li.len != null || hd)
          ? '<div class="wa-item"><b>双面对照</b>'
            + '<div class="wa-kv"><span>主路径长度</span><b>' + esc(String(li.len == null ? '?' : li.len)) + '</b></div>'
            + (hd
              ? '<div class="wa-kv"><span>宿主槽位</span><b>' + esc(hd.key || '?') + ' · ' + esc(String(hd.chars == null ? '?' : hd.chars)) + ' 字符 · ' + (hd.ok ? '送达' : '未送达') + '</b></div>'
                + ((hd.chars != null && li.len != null && hd.chars !== li.len)
                  ? '<div class="wa-log-warn">⚠ 差异：主路径 ' + esc(String(li.len)) + ' ≠ 宿主实收 ' + esc(String(hd.chars)) + '（可能原因：宿主二次裁剪 / 通道二次编码——见 inject-inspector）</div>'
                  : '<div class="wa-dim">两路一致（长度原始记录 li.len === hosted.chars）</div>')
              : '<div class="wa-dim">宿主槽位无记录（未走 setExtensionPrompt 通道，或宿主不支持）</div>')
            + '</div>'
          : '';
        // v2.301.0（EXV11-6）：快照对照 —— buildWorldSnapshot 原样展示 + 折叠/丢弃明细。
        //   逐字等于引擎产出（不二次加工）；三态标记可见（state 属性在壳上）。
        const rawSnap = (WA.render && typeof WA.render.buildWorldSnapshot === 'function')
          ? (function () { try { return WA.render.buildWorldSnapshot(); } catch (e) { return null; } })() : null;
        const snapView = '<div class="wa-item"><b>世界快照查看器</b>（逐字原样）'
          + (rawSnap !== null
            ? '<div class="wa-dim">三态标记：见快照壳 state 属性（snapshotState 同源同刻）</div>'
              + '<pre style="white-space:pre-wrap;max-height:200px;overflow:auto;font-size:11px">' + esc(String(rawSnap)) + '</pre>'
            : '<div class="wa-dim">快照读不出（buildWorldSnapshot 缺席或抛错）——如实报，不编造</div>')
          + '</div>';
        if (!li.budget) return dual + snapView + '<div class="wa-item wa-dim">上次注入未受预算约束（预算=0 不限，或无可裁项）。</div>';
        const b = li.budget;
        let h = dual + snapView + '<div class="wa-item"><b>' + esc(b.used + '/' + b.cap + 't') + '</b>'
          + '<div class="wa-kv"><span>预算来源</span><b>' + esc(b.source || '?') + (b.contextSize ? '（上下文 ' + esc(String(b.contextSize)) + '）' : '') + '</b></div>'
          + '<div class="wa-kv"><span>保留项</span><b>' + esc(String(b.keptCount == null ? '?' : b.keptCount)) + '</b></div>'
          + (b.overBudget ? '<div class="wa-dim wa-log-warn">超出预算（pinned 保底项不可裁）</div>' : '');
        // v2.261.0（V6 OPV6-6）：**余量行**。修前这段只报 `used/cap` 两个数，
        //   「还剩多少」要读者自己做减法，「算不算饱和」更是无从判断——而现场实测
        //   长局额度只用 43%，玩家的真实问题不是「额度不够」而是「机制没开够」。
        //   本行把余量、占比、可再开几个源、以及一句建议直接说出来。
        //   走 `injectBudget.budgetView`（与诊断包、backstage 同一判据）。
        const bh = (WA.injectBudget && typeof WA.injectBudget.budgetView === 'function')
          ? WA.injectBudget.budgetView(b) : null;
        if (bh) {
          h += '<div class="wa-kv"><span>余量</span><b>' + esc(String(bh.remain)) + 't'
            + '（' + esc(String(bh.freePct)) + '%）'
            + (bh.spareSources != null ? '<span class="wa-dim"> · 可再开 ' + esc(String(bh.spareSources)) + ' 个源</span>' : '')
            + '</b></div>';
          if (bh.modeText) h += '<div class="wa-dim">' + esc(bh.modeText) + '</div>';
          if (bh.saturated && !bh.overBudget) h += '<div class="wa-dim wa-log-warn">额度已饱和：余量小到再放不下最小可保项</div>';
          if (bh.advice) h += '<div class="wa-dim">' + esc(bh.advice) + '</div>';
          if (bh.derived) h += '<div class="wa-dim">余量按快照现算（非裁决当时所记）</div>';
        }
        if ((b.folded || []).length) h += '<div class="wa-dim">折叠 ' + (b.folded || []).map(function (f) { return esc(f.source) + '(' + esc(f.reason || '') + ')'; }).join('、') + '</div>';
        // 裁决快照只读：正文见证由裁决当场落账（wasPreview / nowPreview），读面不重跑 plan()。
        if ((b.folded || []).length) h += '<details class="wa-item"><summary>逐项折叠对照（裁决时记录）</summary>'
          + b.folded.map(function (f) {
            const was = (f.wasPreview == null) ? null : String(f.wasPreview);
            const now = (f.nowPreview == null) ? null : String(f.nowPreview);
            return '<div class="wa-kv"><span>' + esc(String(f.source || '未命名')) + '</span><b>'
              + esc(String(f.from == null ? '未记录' : f.from)) + ' → '
              + esc(String(f.to == null ? '未记录' : f.to)) + ' token</b></div>'
              + '<div class="wa-dim">原因：' + esc(String(f.reason || '未记录')) + '</div>'
              + (was == null
                ? '<div class="wa-dim">折叠前正文：未记录（该轮未落账，不拿当前快照冒充）</div>'
                : '<div class="wa-dim">折叠前（' + esc(String(f.wasChars == null ? '?' : f.wasChars)) + ' 字符，前 240 字）：' + esc(was) + '</div>')
              + (now == null
                ? '<div class="wa-dim">折叠后正文：未记录</div>'
                : '<div class="wa-dim">折叠后（' + esc(String(f.nowChars == null ? '?' : f.nowChars)) + ' 字符，前 240 字）：' + esc(now) + '</div>');
          }).join('') + '</details>';
        if ((b.dropped || []).length) h += '<div class="wa-dim wa-log-warn">丢弃 ' + (b.dropped || []).map(function (f) { return esc(f.source) + '(' + esc(f.reason || '') + ')' + (f.tokens ? ' ' + esc(String(f.tokens)) + 't' : ''); }).join('、') + '</div>';
        h += '</div>';
        // v2.88.0 O1：成本账（`injectBudget.costView` 的真消费方）。
        //   本轮之前「注入花了多少毫秒」在面板上无处可见——用户只看得见 token 花在谁身上，
        //   看不见时间花在谁身上。两笔账必须并排才叫透明。
        //   「一个引擎源都没量到」不写成「很快」：那说明成本面根本没工作。
        const cv = (WA.injectBudget && WA.injectBudget.costView) ? WA.injectBudget.costView(b.cost) : null;
        if (cv && cv.planned && cv.measured) {
          const bits = ['耗时 ' + cv.totalMs + 'ms', cv.measured + ' 源'];
          if (cv.subTick) bits.push(cv.subTick + ' 源低于 1ms');
          if (cv.slowest) bits.push('最慢 ' + cv.slowest.source + ' ' + cv.slowest.ms + 'ms');
          h += '<div class="wa-dim">' + esc(bits.join('｜')) + '</div>';
          const accs = Object.keys(cv.accounts || {}).map(function (k) { return { k: k, v: cv.accounts[k] }; })
            .filter(function (x) { return x.v.measured; }).sort(function (a, c) { return c.v.ms - a.v.ms; });
          if (accs.length) {
            h += '<div class="wa-dim">科目 ' + accs.map(function (x) { return esc(x.k + ' ' + x.v.ms + 'ms/' + x.v.measured); }).join('｜') + '</div>';
          }
          if ((cv.unclassified || []).length) {
            h += '<div class="wa-dim wa-log-warn">科目表缺登记：' + cv.unclassified.map(function (x) { return esc(x); }).join('、') + '</div>';
          }
        } else if (cv && cv.planned) {
          h += '<div class="wa-dim">本轮无引擎源可计（' + cv.unmeasuredCount + ' 项非计量）</div>';
        }
        // v2.123.0 P3：**局部重算观测面**（`injectBudget.incrementalCost` 的真消费方）。
        //   成本账答的是「这一轮的时间花在谁身上」，它答不出「这轮有几个源是白跑的」——
        //   而「跳过」这个读数此前在库里根本不存在（全部源每轮重建，跳过与否无从判定）。
        //   本块只报本账自己看得见的那一半：
        //     · 真算过哪些源 —— 取自**现场耗时台账**（唯一引擎调用出口落表，46 处调用点全覆盖）；
        //     · 跳过了哪些源 —— 源面求差（`known − touched`）；
        //     · 世界哪几个顶层键本轮变脏 —— 键级指纹对上次采样比对。
        //   **复用读数缺席就如实说缺席**（`reuseKind:'absent'`）：那条读数要真跑四个面
        //   （含重量级诊断采集），它的家是「增量面」按钮 —— 面板不拿空数组冒充「一次都没复用」。
        const rc = li.recalc || null;
        if (rc) {
          h += '<div class="wa-kv"><span>局部重算</span><b>重算 ' + esc(String(rc.touchedCount)) + ' 源 / 跳过 '
            + esc(String(rc.untouchedCount)) + ' 源<span class="wa-dim">（源面 ' + esc(String(rc.knownCount)) + '）</span></b></div>';
          const dk = rc.dirtyKeys || [];
          const reuseTxt = (rc.reuseKind === 'reported')
            ? '复用 ' + (rc.reused || []).length + ' / 重算 ' + (rc.recomputed || []).length
            : '缺席（须真跑四面的读数走「增量面」按钮，不挂进每轮注入链）';
          h += '<div class="wa-dim">脏键 ' + (dk.length ? esc(dk.join('、')) : '无')
            + '（' + esc(rc.dirtyKind || '?') + (rc.rev != null ? '，rev ' + esc(String(rc.rev)) : '') + '）'
            + '｜复用读数 ' + (((!rc.reuseKind || rc.reuseKind === 'absent')) ? esc(reuseTxt) : reuseTxt)
            + (rc.unrecognized && rc.unrecognized.length ? '｜未识别源 ' + esc(rc.unrecognized.join('、')) : '')
            + '</div>';
        }
        return h;
      } catch (e) { return '<div class="wa-empty">读取预算快照失败（' + esc(e && e.message) + '）</div>'; }
    })();
    out += '<div class="wa-sec">结构汇流选材 · 结构选材诊断</div>';
    if(WA.injectCollector){const cfg=WA.injectCollector.getSettings();out+='<label><input id="wa-collector-enabled" type="checkbox" '+(cfg.enabled?'checked':'')+'/>启用结构汇流选材</label><label>选材 token 上限（估算，0 不限） <input id="wa-collector-tokens" type="number" min="0" max="12000" value="'+cfg.maxTokens+'"/></label>';}
    if(WA.injectCollector){const cd=WA.injectCollector.diagnose(),cs=WA.injectCollector.stat();out+='<div class="wa-dim">'+esc(cd.status)+' · 候选 '+esc(String(cs.candidateCount||0))+' · 已选 '+esc(String(cs.selected))+' · '+esc(String(cs.tokens||0))+' tokens（估算）'+(cd.faults.length?' · '+esc(JSON.stringify(cd.faults)):'')+'</div>';}
    out += '<div class="wa-sec">公开世界变化摘要 · 本轮世界变化</div>';
    if(WA.worldChanges)out+='<label><input id="wa-changes-enabled" type="checkbox" '+(WA.worldChanges.getSettings().enabled?'checked':'')+'/>启用公开世界变化摘要</label>';
    if(WA.worldChanges)out+='<div class="wa-item">'+esc(WA.worldChanges.view().text)+'</div>';
    if (WA.realityEngine) {
      const cfg = WA.realityEngine.getSettings();
      const opt = (value, label, current) => '<option value="' + value + '"' + (value === current ? ' selected' : '') + '>' + label + '</option>';
      out += '<div class="wa-sec">事件真实性提示（真实引擎）</div><label><input id="wa-reality-enabled" type="checkbox" ' + (cfg.enabled ? 'checked' : '') + '>启用事件真实性提示</label>'
        + '<label>模式 <select id="wa-reality-mode">' + opt('world', '随世界观', cfg.mode) + opt('manual', '手动', cfg.mode) + '</select></label>'
        + '<label>手动反馈 <select id="wa-reality-detail"' + (cfg.mode === 'manual' ? '' : ' disabled') + '>'
        + opt('light', '精简', cfg.detail) + opt('standard', '标准', cfg.detail) + opt('detailed', '详细', cfg.detail) + '</select></label>'
        + '<div class="wa-dim">只提示续写取证；不会替角色作答或执行事件。</div><div id="wa-reality-msg" role="status"></div>';
    }
    out += '<div class="wa-sec">逐源共享预算看板</div>';
    out += (function(){
       const li=WA.store.get().lastInjection,v=li&&li.volume;
       if(!v)return '<div class="wa-dim">尚无本轮体积账；先发生一次注入。</div>';
       const budget=li.budget,cap=v.totalCap;
       const head='<div class="wa-dim">已用 '+esc(String(v.tokens))+' tokens / '+(cap?esc(String(cap))+'（'+Math.round(v.tokens/cap*100)+'%）':'不限额')+'；各源共享同一池，无独立额度。</div>';
       return '<div id="wa-budget-source-board">'+head+(v.rows||[]).map(row=>{
         const folded=(budget&&budget.folded||[]).filter(x=>x.source===row.source).length;
         const dropped=(budget&&budget.dropped||[]).filter(x=>x.source===row.source).length;
         return '<div class="wa-kv"><span>'+esc(row.source)+'</span><b>'+esc(String(row.tokens))+' tokens · 折叠 '+folded+' · 丢弃 '+dropped+'</b></div>';
       }).join('')+'</div>';
     })();
    // ── v2.616.0（RTL-3）：注入体检 ────────────────────────────────────────
    // 为什么单开这一节：上面的「逐源看板」只报**绝对 token**，而「谁在吃预算」看的是
    //   **占比**。绝对数要心算，占比一眼就看见 —— 这正是 `injectBudget.volumeView()`
    //   已经在算 `chars/tokens/items` 却没有任何界面读它的原因（dataOnly 之一）。
    // 零消耗：全部取自已落账的 `lastInjection.volume`，不重跑任何引擎、不发一次请求。
    out += '<div class="wa-sec">注入体检<span class="wa-dim">（零消耗：只读已落账的本轮体积，不重算）</span></div>';
    out += (function () {
      try {
        const li = (WA.store && WA.store.get) ? WA.store.get().lastInjection : null;
        const v = li && li.volume;
        if (!v) return '<div class="wa-item wa-dim">尚无本轮体积账 —— 发生一次注入后此处按占比排序。</div>';
        const rows = Array.isArray(v.rows) ? v.rows.slice() : [];
        if (!rows.length) return '<div class="wa-item wa-dim">本轮体积账里没有任何源（注入链未构造出可计量的块）。</div>';
        const total = rows.reduce(function (n, r) { return n + (Number(r.tokens) || 0); }, 0) || 1;
        // 按 token 降序：谁在吃预算，第一行就是答案。
        rows.sort(function (x, y) { return (Number(y.tokens) || 0) - (Number(x.tokens) || 0); });
        let h = '';
        h += '<div class="wa-dim">共 ' + esc(String(rows.length)) + ' 源 · 合计 ' + esc(String(total)) + ' tokens'
          + (v.totalCap ? ' · 占用 ' + Math.round(total / v.totalCap * 100) + '%' : ' · 不限额') + '</div>';
        h += rows.map(function (r) {
          const pct = Math.round((Number(r.tokens) || 0) / total * 100);
          // 条形用 CSS 宽度画，不依赖任何图表库（本仓零前端依赖）。
          const bar = '<span style="display:inline-block;height:6px;width:' + Math.max(1, pct) + '%;'
            + 'background:var(--wa-accent,#7aa2f7);border-radius:3px;vertical-align:middle"></span>';
          const over = r.over ? ' <b class="wa-log-warn">超</b>' : '';
          return '<div class="wa-kv"><span>' + esc(r.source) + over + '</span>'
            + '<b>' + esc(String(r.tokens)) + 't · ' + pct + '%</b></div>'
            + '<div style="margin:-2px 0 6px">' + bar + '</div>';
        }).join('');
        // 体积 Top5 单列：与上面的占比排序不同 —— 占比回答「谁吃得多」，Top5 回答
        //   「最该动的五块是哪五块」。两者在源数多时并不重合（长尾占比小但单项大）。
        const top = rows.slice(0, 5);
        h += '<div class="wa-dim" style="margin-top:6px">体积前 ' + top.length + ' 大区块：'
          + top.map(function (r) { return esc(r.source) + '(' + esc(String(r.chars)) + '字)'; }).join('、') + '</div>';
        return h;
      } catch (e) { return '<div class="wa-empty">读取注入体检失败（' + esc(e && e.message) + '）</div>'; }
    })();
    // ── v2.616.0（RVW-3）：生成前审稿台 ──────────────────────────────────
    // 为什么面板上必须有这一节（否则引擎就是死模块）：`directorReview` 的四态是
    //   **人工决定**，没有面板就没有人能按下那四个按钮 —— 那等于把「暂存 + 显式放行」
    //   退化成一个永远不放行的黑洞（稿件进得去、出不来），比不做还糟。
    //   与注入体检同址：两者都在回答「这一轮世界状态对模型说了什么」。
    // 非阻塞的口径在这里也要说清：按钮只改状态、不触发任何生成，也不 await 宿主。
    out += '<div class="wa-sec">生成前审稿台<span class="wa-dim">（非阻塞：放行后**下一轮**才生效，绝不卡住生成）</span></div>';
    out += (function () {
      try {
        const DR = WA.directorReview;
        if (!DR) return '<div class="wa-item wa-dim">审稿台模块未装载（旧加载序 / 加载失败）——此节不伪造在跑。</div>';
        const cfg = DR.getSettings();
        const pd = DR.pending();
        const st = DR.stat();
        let h = '';
        h += '<label><input id="wa-rvw-enabled" type="checkbox" ' + (cfg.enabled ? 'checked' : '') + '/>'
          + '启用审稿台<span class="wa-dim">（关着时拦截器照常每轮自动注入，逐字节与旧版一致）</span></label>';
        h += '<label>待审稿最多跨几轮仍有效 <input id="wa-rvw-maxage" type="number" min="0" max="9" value="'
          + esc(String(cfg.maxAgeRounds)) + '"/><span class="wa-dim">（超龄即弃，如实报 stale——不拿旧稿冒充本轮已审）</span></label>';
        if (!cfg.enabled) {
          h += '<div class="wa-item wa-dim">审稿台关着：没有待审稿件，生成链路一步都没被拦。</div>';
        } else if (!pd.ok) {
          h += '<div class="wa-item wa-dim">暂无待审稿件（拦截器合成后会在此出现）。</div>';
        } else {
          h += '<div class="wa-item"><b>待审 ' + esc(String(pd.blocks.length)) + ' 块 · 第 '
            + esc(String(pd.round)) + ' 轮 · ' + (pd.approved ? '已放行（下一轮取走）' : '**未放行**（本轮不会注入）') + '</b>'
            + (pd.age ? '<span class="wa-dim"> · 已跨 ' + esc(String(pd.age)) + ' 轮</span>' : '') + '</div>';
          h += pd.blocks.map(function (b) {
            return '<div class="wa-kv"><span>' + esc(b.source) + '</span><b>' + esc(String(b.chars)) + ' 字</b></div>';
          }).join('');
          h += '<div class="wa-row">'
            + '<button class="wa-btn" data-rvw-act="approve" title="放行：标记为已批准，**下一轮**拦截器取走并注入。当下这一轮不注入——这是非阻塞的代价，也是它不卡生成的原因">放行</button>'
            + '<button class="wa-btn" data-rvw-act="rerun" title="重排：丢弃当前稿件，下一轮重新合成。适用于「这份排期不对，别将就」">重排</button>'
            + '<button class="wa-btn" data-rvw-act="skip" title="跳过：这一轮不注入也不保留稿件。只影响这一轮，不改开关">跳过</button>'
            + '<button class="wa-btn" data-rvw-act="abort" title="中止：清空待审并**关闭审稿模式**，回到每轮自动注入（这是唯一的退出通道，不是「再来一次」）">中止</button>'
            + '</div>';
        }
        h += '<div class="wa-dim">暂存 ' + esc(String(st.stages)) + ' · 取走 ' + esc(String(st.consumes))
          + ' · 放行 ' + esc(String(st.approves)) + ' · 重排 ' + esc(String(st.reruns))
          + ' · 跳过 ' + esc(String(st.skips)) + ' · 中止 ' + esc(String(st.aborts))
          + ' · 超龄丢弃 ' + esc(String(st.stale)) + ' · 覆盖 ' + esc(String(st.overwritten))
          + ' · 拒收 ' + esc(String(st.refused))
          + (Object.keys(st.faults || {}).length ? ' · <b class="wa-log-warn">故障 ' + esc(JSON.stringify(st.faults)) + '</b>' : '')
          + '</div>';
        // v2.616.0（RVW-4）：上一次按下的回执（原样，含拒收码）。读一次就清 ——
        //   留着会让界面上一直挂一条「上次按过什么」，与「当前待审状态」混在一起读不清。
        if (__rvwTip) { h += '<div class="wa-item"><b>' + esc(__rvwTip) + '</b></div>'; __rvwTip = ''; }
        return h;
      } catch (e) { return '<div class="wa-empty">读取审稿台失败（' + esc(e && e.message) + '）</div>'; }
    })();
    out += '<div class="wa-sec">槽位落地<span class="wa-dim">（剧情约束类注入的独立分槽）</span></div>';
    out += (function () {
      try {
        const li = (WA.store.get().lastInjection) || null;
        const slots = li && li.slots;
        const errs = li && li.slotErrors;
        let h = '';
        // v2.48.0: 「没有槽位快照」不再等同于「全部并入主块」。部分失败轮（旧版写不出快照，
        //   新版才修）与「压根没启用路由」是两回事：前者有失败、有回退、有幽灵注入风险，
        //   面板却照旧宣称「全部并入主块」——用户据此以为一切正常。有失败就必须明说现场缺失。
        if (!slots || !slots.count) {
          if (errs && errs.length) {
            h += '<div class="wa-item wa-log-error"><b>槽位路由部分失败且未留快照</b>'
              + '<div class="wa-dim">失败的 ' + esc(String(errs.length)) + ' 路已回退主块；'
              + '本轮哪些真落地、哪些未落地无法回答（旧版「计划=落地才写快照」导致的证据缺失）。'
              + '受影响：' + errs.map(function (e) { return esc((e && e.slot) || '?'); }).join('、') + '</div></div>';
          } else {
            h += '<div class="wa-item wa-dim">上次注入无独立槽位（全部并入主块）</div>';
          }
        }
        else {
          // v2.48.0: 三数必须同时在场——「计划 N / 落地 M / 失败 N-M」。
          //   此前只显示计划数，用户无法判断这一轮到底有没有槽位被回退（部分成功被当成整体成功）。
          const landedN = Array.isArray(slots.landed) ? slots.landed.length : null;
          const failedN = Array.isArray(slots.failed) ? slots.failed.length : null;
          h += '<div class="wa-item"><b>' + esc(String(slots.count)) + ' 路槽位</b>｜合计 ' + esc(String(slots.totalChars || 0)) + ' 字符';
          if (landedN !== null || failedN !== null) {
            h += '｜<span class="' + ((failedN && failedN > 0) ? 'wa-log-warn' : 'wa-dim') + '">落地 '
              + esc(String(landedN === null ? (slots.applied || 0) : landedN)) + ' / 失败 '
              + esc(String(failedN === null ? Math.max(0, slots.count - (slots.applied || 0)) : failedN)) + '</span>';
          }
          h += '<div class="wa-dim">' + ((slots.keys || []).map(function (k) { return esc(k); }).join('、') || '—') + '</div>';
          if (Array.isArray(slots.landed) && slots.landed.length && slots.landed.length !== (slots.keys || []).length) {
            h += '<div class="wa-dim">真落地：' + slots.landed.map(function (k) { return esc(k); }).join('、') + '</div>';
            const fellBack = (slots.keys || []).filter(function (k) { return slots.landed.indexOf(k) < 0; });
            if (fellBack.length) h += '<div class="wa-dim wa-log-warn">已回退主块（不重复注入）：' + fellBack.map(function (k) { return esc(k); }).join('、') + '</div>';
          }
          // v2.47.0: perSlot 的真实形状是**数组**（injectSlotAudit.snapshotSlots 产出），
          //   而这里此前按对象 map 遍历（Object.keys 拿到 "0"/"1"），于是每个槽位都渲染成
          //   「0：0 项｜0 字符」——用户看到的是「槽位一个项都没有」，与快照事实相反。
          //   现在两种形状都吃（数组优先，对象为旧存档兼容），并显示每槽的源与项数。
          const ps = slots.perSlot;
          const psList = Array.isArray(ps) ? ps
            : (ps && typeof ps === 'object' ? Object.keys(ps).map(function (k) {
                const v = ps[k] || {};
                return { slot: k, chars: v.chars, itemCount: v.count, sources: v.sources };
              }) : []);
          psList.forEach(function (s) {
            h += '<div class="wa-dim">' + esc(s.slot) + '：' + esc(String(s.itemCount || 0)) + ' 项｜' + esc(String(s.chars || 0)) + ' 字符'
              + (s.sources && s.sources.length ? '｜' + s.sources.map(function (x) { return esc(x); }).join('/') : '') + '</div>';
          });
          h += '</div>';
        }
        if (errs && errs.length) h += '<div class="wa-dim wa-log-error">槽位落地报错 ' + errs.length + ' 处</div>';
        return h;
      } catch (e) { return '<div class="wa-empty">读取槽位快照失败（' + esc(e && e.message) + '）</div>'; }
    })();
    // v2.49.0（第三十四面）：**主块自身的账**。
    //   为什么面板必须有它：此前主块是整条注入链上**唯一没有独立账的一环**——
    //   预算账单记「折叠/丢弃」、槽位快照记「哪几路落地」、去向账记「每一项去哪」，
    //   而主块本身（上一轮 prompt 里我们实际拼了多少字、由哪些源拼成）无人可答。
    //   store.lastInjection 里的 len / sources 自 v0.2.1 起就每轮写入，却**全库零读点**。
    //   后果不是崩溃，而是「主块 0 字」这句结论**无法区分两种局面**：
    //     · 本轮全部经独立槽位落地（约束已生效，正常）；
    //     · 本轮确实没有可注入内容（什么都没进 prompt）。
    out += '<div class="wa-sec">主块账<span class="wa-dim">（上一轮 prompt 里我们实际拼了多少字、由哪些源拼成）</span></div>';
    out += (function () {
      try {
        const li = (WA.store.get().lastInjection) || null;
        if (!li) return '<div class="wa-item wa-dim">尚未发生注入；推演一轮后此处显示主块字数与来源。</div>';
        const len = li.len | 0;
        const srcs = Array.isArray(li.sources) ? li.sources : [];
        const slotLanded = !!(li.slots && li.slots.applied > 0);
        let h = '<div class="wa-item"><b>' + esc(String(len)) + ' 字符</b>｜'
          + esc(String(srcs.length)) + ' 个来源';
        if (!srcs.length) {
          h += '<div class="wa-dim">' + (len ? '来源未登记（有内容却无来源名——记账断裂）' : '无来源（主块为空）') + '</div>';
        } else {
          h += '<div class="wa-dim">' + srcs.map(function (x) { return esc(x); }).join('、') + '</div>';
        }
        // 「主块 0 字」必须当场说清是哪种局面（这是本区块存在的核心理由）
        if (len === 0) {
          h += slotLanded
            ? '<div class="wa-dim">本轮全部经独立槽位落地——约束类注入已生效，不是「没注入」</div>'
            : '<div class="wa-dim wa-log-warn">本轮确实没有可注入内容（主块与槽位都没有产出）</div>';
        }
        // 重复注入：同一来源既进槽位又进主块（v2.49.0 落实了 audit 里那个空分支）
        try {
          const a = (WA.injectSlotAudit && WA.injectSlotAudit.audit) ? WA.injectSlotAudit.audit(li) : null;
          const dups = (a && a.issues ? a.issues : []).filter(function (x) { return x.code === 'slot.mainDuplicate'; });
          if (dups.length) h += '<div class="wa-dim wa-log-error">' + dups.map(function (x) { return esc(x.detail); }).join('；') + '</div>';
        } catch (e2) {}
        h += '</div>';
        return h;
      } catch (e) { return '<div class="wa-empty">读取主块账失败（' + esc(e && e.message) + '）</div>'; }
    })();
    // v2.47.0: 注入项去向（第三十二面）——每个候选项最后去了哪里，逐项可答。
    //   为什么面板必须看它：此前能显示的只有三张互不相通的账（预算账单按 source 名、
    //   槽位快照只有 slot 与字数、主块是一个拼好的字符串），于是「正文里少了那条约束」
    //   在界面上**无法回答**：它可能是被折叠、被丢弃、进了别的槽位，或者根本没生成。
    //   这里按输入位置列出每一项的去向，并用合计与候选项数对账（数不上就是有项静默消失）。
    out += '<div class="wa-sec">注入项去向<span class="wa-dim">（每个候选项最后落在哪）</span></div>';
    out += (function () {
      try {
        const li = (WA.store.get().lastInjection) || null;
        if (!li) return '<div class="wa-item wa-dim">尚无注入记录。</div>';
        const tr = Array.isArray(li.trace) ? li.trace : null;
        if (!tr) return '<div class="wa-item wa-dim">上次注入未记录去向（旧存档快照）。</div>';
        const TO_LABEL = { main: '主块', slot: '独立槽位', folded: '已折叠', dropped: '已丢弃', empty: '空内容' };
        const sum = li.traceSummary || {};
        let h = '<div class="wa-item"><b>' + esc(String(tr.length)) + ' 项候选</b>';
        h += '<div class="wa-kv"><span>去向</span><b>'
          + ['main', 'slot', 'folded', 'dropped', 'empty'].map(function (k) {
              const n = sum[k] || 0;
              return (n ? '<span class="wa-tag">' + esc(TO_LABEL[k]) + ' ' + esc(String(n)) + '</span>' : '');
            }).join('') + '</b></div>';
        h += '<div class="wa-dim">' + tr.map(function (t) {
          const tail = t.to === 'slot' ? '→' + esc(String(t.slot)) 
            : (t.to === 'folded' ? '(' + esc(String(t.reason || '')) + ')'
            : (t.to === 'dropped' ? '(' + esc(String(t.reason || '')) + (t.tokens ? ' ' + esc(String(t.tokens)) + 't' : '') + ')'
            : ''));
          return esc(String(t.i)) + '.' + esc(t.source) + '→' + esc(TO_LABEL[t.to] || t.to) + tail;
        }).join('　') + '</div>';
        // 对账：折叠+丢弃+进槽+并主块+空 应当恰好等于候选项数
        const tot = ['main', 'slot', 'folded', 'dropped', 'empty'].reduce(function (a, k) { return a + (sum[k] || 0); }, 0);
        if (tot !== tr.length) h += '<div class="wa-dim wa-log-warn">去向合计 ' + esc(String(tot)) + ' 与候选项数 ' + esc(String(tr.length)) + ' 不符（有项未记账）</div>';
        h += '</div>';
        return h;
      } catch (e) { return '<div class="wa-empty">读取去向账失败（' + esc(e && e.message) + '）</div>'; }
    })();
    const onCount = SOURCES.filter(function (k) { return vis[k]; }).length;
    // v2.50.0（第三十五面）：宿主世界书激活账。
    //   为什么面板必须有它：宿主自己那次世界书扫描注入了哪几条，在本扩展侧此前
    //   **一个字都答不出**（engines/worldbook.js 读的是条目定义，不是「本轮实际注入」）。
    //   用户改不动条目时能拿到的只有「感觉没生效」。此处把三态如实摆出来——
    //   unsupported 说的是「宿主没给这个事件」，**不是**「本轮没有条目激活」。
    out += '<div class="wa-sec">宿主世界书激活账<span class="wa-dim">（宿主自己扫描并注入的条目——本扩展此前完全看不到的那一半）</span></div>';
    out += (function () {
      try {
        if (!WA.hostWbTrace || typeof WA.hostWbTrace.stat !== 'function') return '<div class="wa-empty">宿主世界书激活账未加载</div>';
        const st = WA.hostWbTrace.stat();
        const tone = st.state === 'ok' ? 'wa-log-info' : (st.state === 'shape-unknown' ? 'wa-log-warn' : 'wa-dim');
        let h = '<div class="wa-item"><b>' + esc(String(st.state)) + '</b>'
          + '<div class="' + tone + '">' + esc(WA.hostWbTrace.stateText ? WA.hostWbTrace.stateText() : '') + '</div>';
        if (st.state === 'ok') {
          h += '<div class="wa-dim">本轮 ' + esc(String(st.lastCount | 0)) + ' 条：'
            + esc((st.lastNames || []).slice(0, 8).join('、') || '—') + '</div>';
          if (st.sysExcluded) h += '<div class="wa-dim">另有 ' + esc(String(st.sysExcluded)) + ' 条系统条目按宿主口径排除（显式报出，不静默丢弃）</div>';
        } else if (st.state === 'shape-unknown') {
          h += '<div class="wa-dim">载荷键名：' + esc((st.shapeUnknownKeys || []).join('、') || '?') + '——已拒绝猜字段名</div>';
        }
        if (st.rounds) h += '<div class="wa-dim">跨轮窗口 ' + esc(String(st.rounds)) + ' 轮</div>';
        h += '</div>';
        return h;
      } catch (e) { return '<div class="wa-empty">读取宿主世界书激活账失败（' + esc(e && e.message) + '）</div>'; }
    })();
    // v2.50.0（第三十五面）：楼层变更联动账。
    //   「有判据、无处置」是这一块此前的全部形态：timeline.auditRefs 早就算得出 missing，
    //   面板却只多两条 warn，没人回收。此处把「哪一条引用着已删楼层」摊开，并出**处置计划**
    //   （只读，不执行——回收会不可逆地删掉用户的世界）；同时把与 settleGuard 的对账结论摆出来，
    //   因为两套口径不一致时，用户必须知道「谁说的才算数」得由他自己判断。
    out += '<div class="wa-sec">楼层变更联动账<span class="wa-dim">（删楼/改楼后，哪些派生数据还指着旧楼层）</span></div>';
    out += (function () {
      try {
        if (!WA.floorChanges || typeof WA.floorChanges.plan !== 'function') return '<div class="wa-empty">楼层变更联动账未加载</div>';
        const p = WA.floorChanges.plan();
        const gv = (p.guard || {}).verdict;
        const warn = (p.missing || []).length > 0 || gv === 'divergent' || gv === 'guard-blind';
        let h = '<div class="wa-item"><b>' + esc(WA.floorChanges.stateText ? WA.floorChanges.stateText() : p.state) + '</b>';
        h += '<div class="wa-dim">盘点 ' + esc(String((p.scanned || {}).sites | 0)) + ' 处引用面 · 有效引用 '
          + esc(String((p.scanned || {}).refs | 0)) + ' 个 · 继承跳过 ' + esc(String((p.scanned || {}).inherited | 0)) + '</div>';
        if ((p.missing || []).length) {
          h += '<div class="wa-log-warn">' + (p.missing || []).map(function (m) {
            return esc(m.where) + (m.label ? '「' + esc(m.label) + '」' : '') + ' → ' + esc(String(m.count)) + ' 个引用指向已删楼层'
              + ((m.floors || []).length ? '（楼层 ' + esc((m.floors || []).join('/')) + '）' : '');
          }).join('<br>') + '</div>';
        }
        if ((p.changed || []).length) {
          h += '<div class="wa-dim">另 ' + esc(String((p.changed || []).length)) + ' 处所依据内容被编辑/重roll（摘要/事实可能已过时）</div>';
        }
        h += '<div class="wa-dim' + (warn ? ' wa-log-warn' : '') + '">与结算守卫对账：' + esc(String(gv || '?')) + ' — ' + esc(String((p.guard || {}).note || '')) + '</div>';
        h += '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-fc-plan">出处置计划</button>'
          + '<button class="wa-btn wa-mini" id="wa-fc-reset">清空变更窗口</button></div>';
        h += '<div class="wa-dim">本面板**不提供自动回收**：回收会不可逆地删掉用户的世界，故只出计划（needConfirm）留给人工判断。</div>';
        h += '</div>';
        return h;
      } catch (e) { return '<div class="wa-empty">读取楼层变更联动账失败（' + esc(e && e.message) + '）</div>'; }
    })();
    // v2.231.0（优化 OPT-5）：楼层结算账。与上一块（floorChanges，只读盘点）**分工不同**：
    //   它答「派生数据还指着旧楼层吗」，本块答「这一楼结算改了哪几个世界键、退得回去吗」。
    //   面板上必须能看见 live / rolled-back / stale 三态与「冲突几键」——否则「退过一次」
    //   与「从没退过」在界面上同形（本仓反复治的那类静默失真）。
    out += '<div class="wa-sec">楼层结算账<span class="wa-dim">（这一楼改了哪些世界键；重掷/删最后一楼可退回）</span></div>';
    out += (function () {
      try {
        if (!WA.floorSettle || typeof WA.floorSettle.list !== 'function') return '<div class="wa-empty">楼层结算账未加载</div>';
        const v = WA.floorSettle.view();
        const rows = WA.floorSettle.list();
        const st = WA.floorSettle.stat();
        const cfg = WA.floorSettle.getSettings();
        let h = '<div class="wa-row"><label class="wa-row"><input type="checkbox" id="wa-fst-on"'
          + (cfg.enabled ? ' checked' : '') + '> 记账开关</label>'
          + '<span class="wa-dim">未启用时 beginRound/endRound 一律拒收 已关闭（不记也不退）</span></div>';
        h += '<div class="wa-item">记账 ' + esc(String(v.entries)) + ' 楼 · 正式态 ' + esc(String(v.live))
          + ' · 上限 ' + esc(String(v.maxFloors)) + '</div>';
        h += '<div class="wa-dim">轮 ' + esc(String(st.rounds)) + ' · 落账 ' + esc(String(st.journaled))
          + ' · 退回 ' + esc(String(st.rolledBack)) + ' 次 / ' + esc(String(st.restoredKeys)) + ' 键'
          + ' · 冲突 ' + esc(String(st.conflicts)) + ' · stale ' + esc(String(st.stale))
          + ' · 挤出 ' + esc(String(st.dropped)) + ' 笔</div>';
        if (!rows.length) h += '<div class="wa-dim">还没有记账：下一轮生成结束时会落第一笔（记账跟着存档走，重载后仍可退）。</div>';
        h += rows.slice(-6).reverse().map(function (r) {
          return '<div class="wa-item">第 ' + esc(String(r.floor)) + ' 楼 <span class="wa-tag">' + esc(r.state) + '</span>'
            + '<div class="wa-dim">改 ' + esc(String(r.changed)) + ' 键：' + esc((r.keys || []).join('/') || '—')
            + ((r.skipped || []).length ? ' · 记不下 ' + esc(String(r.skipped.length)) + ' 键' : '') + '</div></div>';
        }).join('');
        h += '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-fst-list">看范围</button>'
          + '<button class="wa-btn wa-mini" id="wa-fst-rollback">退回最后一笔</button>'
          + '<button class="wa-btn wa-mini" id="wa-fst-from">从该楼起全退</button>'
          + '<button class="wa-btn wa-mini" id="wa-fst-reset">清空记账</button>'
          + '<button class="wa-btn wa-mini" id="wa-fst-stat">重置读数</button></div>';
        h += '<div class="wa-dim">退回是**显式动作**且逐键判「还是当初那一版吗」：被后续楼层改过的键不动并报冲突。</div>';
        h += '</div>';
        return h;
      } catch (e) { return '<div class="wa-empty">读取楼层结算账失败（' + esc(e && e.message) + '）</div>'; }
    })();
    // v2.50.0（第三十五面）：台账时间轴。
    //   单值 lastAt 的结构性盲区：「每轮都在失败」与「刚失败一次」在面板上完全同形。
    //   本区块给出「本窗口内是否新增失败」（failing）与「连续同态几次」（stalled，中性）。
    out += '<div class="wa-sec">台账时间轴<span class="wa-dim">（把「最近一次」变成「最近 N 次」——区分持续故障与偶发一次）</span></div>';
    out += (function () {
      try {
        if (!WA.ledgerTimeline || typeof WA.ledgerTimeline.stat !== 'function') return '<div class="wa-empty">台账时间轴未加载</div>';
        const st = WA.ledgerTimeline.stat();
        let h = '<div class="wa-item"><b>' + esc(String(st.sites || 0)) + '</b> 个站点在被观测'
          + '<div class="wa-dim">' + esc(WA.ledgerTimeline.summaryText ? WA.ledgerTimeline.summaryText() : '') + '</div>';
        if ((st.failing || []).length) h += '<div class="wa-log-warn">本窗口内新增失败：' + esc((st.failing || []).join('、')) + '</div>';
        if ((st.stalled || []).length) h += '<div class="wa-dim">连续同态 ' + esc(String((st.stalled || []).length)) + ' 站（中性结论：可能是稳定，也可能是停摆）</div>';
        h += '<div class="wa-row"><button class="wa-btn wa-mini" id="wa-lt-refresh">立即采样</button>'
          + '<button class="wa-btn wa-mini" id="wa-lt-reset">清空窗口</button></div></div>';
        return h;
      } catch (e) { return '<div class="wa-empty">读取台账时间轴失败（' + esc(e && e.message) + '）</div>'; }
    })();
    out += '<div class="wa-sec">注入可见性（' + onCount + '/' + SOURCES.length + ' 开）</div>'
      + '<div class="wa-item">' + SOURCES.map(function (k) { return '<span class="wa-tag">' + esc(NAMES[k] || k) + (vis[k] ? '' : '关') + '</span>'; }).join('')
      + '<div class="wa-dim">开关在「导演」页调整。</div></div>';
    // v2.45.0: 条目按需路由（缝合 cultivation-rule-router）
    //   为什么面板必须看它：候选集和「本回合哪些条目被隐藏」全在引擎内存里，
    //   界面上一片空白时用户无从判断是「路由没跑」还是「跑了一致没隐藏」。
    //   测试用 `R.` 别名引用引擎，产品侧零消费者会让这组导出被判「功能级失效」——
    //   本区块就是它的真实消费方（读候选 / 读最近一轮结果 / 读降级留痕 / 增删候选）。
    out += '<div class="wa-sec">条目按需路由<span class="wa-dim">（本回合哪些常驻条目该上场）</span></div>';
    out += (function () {
      try {
        if (!WA.entryRouter || typeof WA.entryRouter.lastRoute !== 'function') return '<div class="wa-empty">条目路由引擎未加载</div>';
        const cands = WA.entryRouter.listCandidates();
        const rt = WA.entryRouter.lastRoute();
        const fail = WA.entryRouter.lastFailure();
        let h = '<div class="wa-item"><b>' + cands.length + ' 条候选</b>';
        if (!cands.length) h += '<div class="wa-dim">尚无候选——路由不介入（发送前扫描按宿主原样）。在下面加入条目 id 与启用条件。</div>';
        else h += '<div class="wa-dim">' + cands.map(function (c) {
          return esc(c.title || c.id) + (WA.entryRouter.isPassive(c.id) ? '(被动)' : '')
            + ' <button class="wa-mini" data-er-del="' + esc(c.id) + '" title="从候选集移除（不改世界书条目本身）">移除</button>';
        }).join('、') + '</div>';
        if (rt) {
          h += '<div class="wa-kv"><span>最近一轮</span><b>' + esc(String(rt.enabled.length)) + ' 条激活 / ' + esc(String(cands.length - rt.enabled.length)) + ' 条隐藏</b></div>'
            + '<div class="wa-kv"><span>判定时间</span><b>' + esc(_msTs(rt.at)) + '</b></div>';
        } else h += '<div class="wa-dim">尚无路由记录。</div>';
        if (fail) h += '<div class="wa-dim wa-log-warn">上次降级：' + esc(fail.kind + ' — ' + fail.message) + '（本回合不隐藏任何条目）</div>';
        h += '<div class="wa-dim">判据取最近剧情 ' + esc(String(WA.entryRouter.recentMessages(4).length)) + ' 字符</div>';
        h += '</div>';
        return h;
      } catch (e) { return '<div class="wa-empty">读取路由状态失败（' + esc(e && e.message) + '）</div>'; }
    })();
    out += '<div class="wa-row"><input id="wa-er-id" class="wa-input" placeholder="条目 id…"/><input id="wa-er-cond" class="wa-input" placeholder="启用条件（空=不参与路由）…"/><button class="wa-btn" id="wa-er-add" title="把世界书条目加入「按需激活」候选集；条件为空则不参与路由">加入路由</button>'
      + '<button class="wa-btn" id="wa-er-clear" title="清空候选集与结果缓存（不改世界书条目本身）">重置</button></div>'
      + '<div class="wa-row"><input id="wa-er-input" class="wa-input" placeholder="试跑输入（模拟玩家这一句）…"/><button class="wa-btn" id="wa-er-dry" title="只算不写：看这一句会让哪些条目被隐藏，不改任何状态">试跑</button>'
      + '<button class="wa-btn" id="wa-er-apply" title="把最近一轮试跑结果落到 WorldAxis 自己的 off 覆写表（只改覆写、不动用户开关，下一轮自动重写）">应用本轮</button></div>'
      + '<div id="wa-er-out" class="wa-out"></div>';
    // v2.46.0: 变量驱动条款（万花筒）
    //   为什么面板必须看它：派生量与规则全在引擎内存里，且「键没有」与「真值就是 null」
    //   在这里被刻意分成两态——界面上不显示，用户会把「路径写错」看成「世界还没走到」。
    //   本区块是这组导出的**真实产品消费者**（读派生 / 读规则 / 读三态求值 / 读降级留痕 /
    //   增删派生与规则 / 试算），不是仅供测试引用的摆设（v2.45.0 踩过：只由测试引用 ⇒
    //   整组导出被判「功能级失效」）。
    out += '<div class="wa-sec">变量驱动条款<span class="wa-dim">（数值过阈值就换一段正文，不必再手写世界书关键词）</span></div>';
    out += (function () {
      try {
        if (!WA.kaleidoscope || typeof WA.kaleidoscope.evaluate !== 'function') return '<div class="wa-empty">万花筒引擎未加载</div>';
        const ev = WA.kaleidoscope.evaluate();
        const der = WA.kaleidoscope.listDerives();
        const rls = WA.kaleidoscope.listRules();
        const fail = WA.kaleidoscope.lastFailure();
        let h = '<div class="wa-item"><b>' + der.length + ' 个派生量 / ' + rls.length + ' 条规则</b>'
          + '<div class="wa-dim">上限 ' + esc(String(WA.kaleidoscope.MAX_DERIVES)) + ' / ' + esc(String(WA.kaleidoscope.MAX_RULES))
          + '；算子 ' + esc(WA.kaleidoscope.OPS.join(' / ')) + '</div>';
        if (!der.length && !rls.length) h += '<div class="wa-dim">尚未配置——本回合不注入（0 token）。</div>';
        if (der.length) h += '<div class="wa-dim">' + der.map(function (d) {
          return esc(d.id) + '(' + esc(d.op) + ')<button class="wa-mini" data-ka-del="' + esc(d.id) + '" title="删除该派生量">删</button>';
        }).join('、') + '</div>';
        if (rls.length) h += '<div class="wa-dim">' + rls.map(function (r) {
          return esc(r.id) + '<button class="wa-mini" data-ka-rdel="' + esc(r.id) + '" title="删除该规则">删</button>';
        }).join('、') + '</div>';
        // 三态分开显示：ok / missing（路径不存在）/ invalid（规则或取值非法）——绝不同形。
        h += '<div class="wa-kv"><span>命中</span><b>' + ev.hits.length + ' 条</b></div>'
          + '<div class="wa-kv"><span>缺路径</span><b>' + ev.missing.length + ' 个'
          + (ev.missing.length ? '：' + esc(ev.missing.map(function (x) { return x.id; }).join('、')) : '') + '</b></div>'
          + '<div class="wa-kv"><span>非法</span><b>' + ev.invalid.length + ' 个'
          + (ev.invalid.length ? '：' + esc(ev.invalid.map(function (x) { return x.id + '(' + x.reason + ')'; }).join('、')) : '') + '</b></div>';
        if (ev.skipped.length) h += '<div class="wa-dim">条件为假 ' + ev.skipped.length + ' 条：'
          + esc(ev.skipped.map(function (x) { return x.id + '(' + x.reason + ')'; }).join('、')) + '</div>';
        if (ev.unresolved.length) h += '<div class="wa-dim wa-log-warn">占位符未解析（原样保留，不是静默清空）：' + esc(ev.unresolved.join('、')) + '</div>';
        if (fail) h += '<div class="wa-dim wa-log-warn">上次降级：' + esc(fail.kind + ' — ' + fail.message) + '（本回合不注入）</div>';
        h += '</div>';
        return h;
      } catch (e) { return '<div class="wa-empty">读取变量驱动状态失败（' + esc(e && e.message) + '）</div>'; }
    })();
    out += '<div class="wa-row"><input id="wa-ka-id" class="wa-input" placeholder="派生量 id（如 声望档）…"/>'
      + '<input id="wa-ka-path" class="wa-input" placeholder="世界状态路径（如 evolution.reputation.common）…"/>'
      + '<input id="wa-ka-op" class="wa-input wa-num" placeholder="算子 map / range / formula…" value="map"/>'
      + '<button class="wa-btn" id="wa-ka-add" title="新增或覆盖一个派生量；formula 请把表达式填在路径框（如 $a * 2 + 10）">写入派生量</button></div>'
      + '<div class="wa-row"><input id="wa-ka-rule-id" class="wa-input" placeholder="规则 id…"/>'
      + '<input id="wa-ka-rule-when" class="wa-input" placeholder="条件（如 $声望值 &lt; 30 且 $敌意 &gt;= 80，空=恒真）…"/>'
      + '<input id="wa-ka-rule-text" class="wa-input" placeholder="命中后注入的正文（可用占位符引用派生量）…"/>'
      + '<button class="wa-btn" id="wa-ka-rule-add" title="条件命中时把这段正文拼进「变量驱动条款」块">写入规则</button>'
      + '<button class="wa-btn" id="wa-ka-eval" title="只算不写：立刻重算三态并打印本回合会注入的块">试算</button>'
      + '<button class="wa-btn" id="wa-ka-clear" title="清空全部派生量与规则（不改世界状态）">清空</button></div>'
      + '<div id="wa-ka-out" class="wa-out"></div>';
    out += '<div data-omniscient><div class="wa-sec">注入自检</div>'
      + '<div class="wa-sec">注入价值评估（纯只读：关掉之后读数恒空，不是「都没用上」）</div>'
      + '<div class="wa-row"><button class="wa-btn" id="wa-inj-refresh" title="重新读取当前注入快照（只读，不改变任何状态）">刷新快照</button>'
      + '<button class="wa-btn" id="wa-inj-explain" title="本轮为何这样：只报“进了什么”与“还有几项没进”（玩家视图）；逐项原因属制作者视图">本轮解释</button>'
      + '<button class="wa-btn" id="wa-inj-explain-all" title="逐源列名 + 归因码（可见性关 / 模块缺席 / 构建失败 / 本轮无内容），供制作者定位">全知面明细</button>'
      + '<button class="wa-btn" id="wa-inj-face" title="开关两面真值：只报「可见性勾着、模块总开关却关着」的源——那些源本轮一个字节都进不来">开关两面</button>'
      + '<button class="wa-btn" id="wa-inj-diag" title="跳转工具页运行完整自检">去自检</button></div>'
      + '<div id="wa-inj-out" class="wa-out"></div>'
      // v2.150.0(RP4): 注入价值段 —— 「预算告诉你花掉了，价值告诉你有没有白花」。
      //   三条口径必须写在用户看得见的地方，否则这张榜单会被读成「AI 觉得这个源不好」：
      //     ① 引用率 ≠ 采纳率（提到了不等于这笔状态被吸收）；② 跨源通用片段不算数
      //     （每条源都有的句子命中了也说明不了任何关于这个源的事）；③ 算不出来 ≠ 算出来是 0。
      + '<div class="wa-sec">注入价值评估<span class="wa-dim">（注入进去的东西有没有被正文用上）</span></div>'
      + '<div class="wa-dim">只读评估：它不改注入、不改世界、不评判生成质量。排序按 <b>排除跨源通用片段后的引用率</b>升序 —— 最没用的排在最前（这张表是给「处置」用的，不是给「表彰」用的）。连击指「最近连续 N 轮一次都没被引用」。</div>'
      + '<div class="wa-row"><button class="wa-btn" id="wa-iv-refresh" title="按当前台账重算榜单（只读，不改变任何状态）">刷新榜单</button></div>'
      + '<label class="wa-row"><input id="wa-iv-enabled" type="checkbox" ' + (ivCfg.enabled ? 'checked' : '') + '/> 启用注入价值评估（纯只读：关掉之后读数恒空，不是「都没用上」）</label>'
      + '<div class="wa-row"><input id="wa-iv-zero" class="wa-input wa-num" value="' + ivCfg.zeroRefRounds + '" aria-label="零引用连击阈值"/> 连续零引用阈值（1–20 轮）'
      + '<input id="wa-iv-max" class="wa-input wa-num" value="' + ivCfg.maxKeys + '" aria-label="每源片段上限"/> 每源片段上限（4–48）</div>'
      + '</div>';   // v2.149.0（P3）：注入自检段（制作者面）的 data-omniscient 收口
    return out;
  }
  function renderEvents() {
    const s = WA.store.get();
    const ev = s.evolution || {};
    const active = (s.directEvents || []).find(e => e.status === 'active');
    const esc = t => String(t||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

    // 势力徽章色
    // v2.22.0: 键集必须等于 evolution.FACTION_STATUS（鼎盛|稳固|倾轧|困顿|衰落|瓦解）。
    //   此前写的是另一套自造枚举（强盛/平稳/衰退/动荡）⇒ 引擎真值 4/6 回退默认 ⚪，
    //   徽章色与势力状态**无关**（用户可见的错误呈现）。同族先例见 tool-analyzer v0.9.6。
    const factionBadge = st => ({'鼎盛':'🟡','稳固':'🟢','倾轧':'🔵','困顿':'🟠','衰落':'🔴','瓦解':'⚫'}[st]||'⚪');
    const relBadge = r => ({'血盟':'💞','盟友':'🤝','友好':'😊','中立':'😐','冷淡':'😒','敌对':'⚔️','世仇':'💀'}[r]||'😐');
    const repColor = l => ({'万众敬仰':'#4caf50','受人尊敬':'#8bc34a','默默无闻':'#9e9e9e','声名狼藉':'#ff5722','天怒人怨':'#f44336'}[l]||'#9e9e9e');
    const ecoColor = c => ({'繁荣':'#4caf50','平稳':'#2196f3','衰退':'#ff9800','动荡':'#f44336'}[c]||'#2196f3');

    // v2.11.0: 编辑态接线——`editorFaction.getEditingId` / `editorEvents.getEditingId` 此前
    //   全库零调用（真功能断链）：编辑器把「我在改哪一项」存在模块级变量里，但那个变量
    //   对外只有一个读写口而**没有任何消费端**，于是「改到一半切走页面再回来」时，
    //   用户无法知道自己刚才在编辑哪一项（列表里每一项长得一样）。
    const __efCur = (WA.editorFaction && typeof WA.editorFaction.getEditingId === 'function') ? WA.editorFaction.getEditingId() : null;
    const __eeCur = (WA.editorEvents && typeof WA.editorEvents.getEditingId === 'function') ? WA.editorEvents.getEditingId() : null;
    const factions = ev.factions || [];
    const rep = ev.reputation || {};
    const eco = ev.economy || {};
    const enemies = (ev.enemies || []).filter(e => e.status !== '已终结');
    const trends = (ev.worldTrends || []).filter(t => t.status === '持续中');
    const winds = (ev.winds || []).filter(w => !w.quiet);
    const hz = (ev.horizon) || {};
const digest = ev.worldDigest;

    // v2.535.0：世界时间轴 —— 声明式视图层（ui/schema-view.js）的第一个真消费方。
    //   病：世界一直在动（暗流 / 突发事件 / 势力消长），而事件页把它们摊成三坨独立读数，
    //   玩家看不出「先后与因果」。时间轴是同一批数据的另一种排法：只读 store、零写、零落盘。
    //   视图层缺席时回一条可见的降级行（不静默空白 —— 空白会被读成「本来就没有」）。
    // v2.539.3（真缺陷修复）：这四行原本**写在模板字符串内部** —— 于是它们作为文字
    //   直接渲染在事件页顶部（玩家看到四行中文注释）。注释属于代码，不属于页面。

    // v2.539.4（六页内容重写 · 事件页）：结论卡 —— 这一页 25 个区块，玩家要的是三句话。
    //  为什么先给结论再给区块：事件页是「问世界正在发生什么」的地方，而原来第一屏是
    //  「突发事件 / 世界推演叙事 / 势力 / 外交 / 行动调度 / 货运在途 …」的区块墙（25 个 wa-sec）。
    //  三句各答一个问题：正在发生什么 / 谁在动 / 我在这个局里的位置。
    //  取数全部来自本函数已读到的变量（active / factions / trends / winds / enemies / rep），零新读口。
    const __evVerdict = (function () {
      const l1 = active
        ? ('正在发生：' + esc(active.title || '一场突发事件') + '（第 ' + (active.currentTurn || 1) + '/' + (active.totalTurns || 1) + ' 轮）')
        : '正在发生：没有进行中的突发事件（可以点「生成事件」起一场）';
      const moving = [];
      if (trends.length) moving.push('大势 ' + trends.length + ' 条');
      if (winds.length) moving.push('风声 ' + winds.length + ' 条');
      if (enemies.length) moving.push('仇敌 ' + enemies.length + ' 个');
      const l2 = factions.length
        ? ('谁在动：' + factions.length + ' 个势力' + (moving.length ? '，另有 ' + moving.join(' / ') : ''))
        : ('谁在动：还没有登记势力' + (moving.length ? '（现有 ' + moving.join(' / ') + '）' : ''));
      const l3 = '你的位置：声誉 ' + (rep && rep.level ? esc(rep.level) : '未结算')
        + ' · 经济 ' + (eco && eco.climate ? esc(eco.climate) : '未结算');
      return '<div class="wa-verdict"><b>此刻</b><ul>'
        + [l1, l2, l3].map(function (x) { return '<li>' + x + '</li>'; }).join('')
        + '</ul></div>';
    })();
    // 约定与突发事件分开读。查看行程只导航，不代玩家履约。
    let promises = '';
    try {
      const today = WA.scheduleLoop?.today();
      const rows = today?.ok ? today.rows.filter(x => x.player && x.result === '未到') : [];
      if (rows.length) promises = '<section class="wa-verdict"><b>近期要赴的约</b><ul>'
        + rows.slice(0, 6).map(x => '<li>' + esc(x.place + '之约：' + x.who + '与' + x.withWhom
          + '，第 ' + x.from + ' 至 ' + x.to + ' 轮') + '</li>').join('') + '</ul>'
        + navBtn('查看行程', 'overview') + '</section>';
    } catch (e) {
      promises = '<p class="wa-dim">近期约定暂时无法读取。</p>';
    }
    return `
      ${promises}
      ${__evVerdict}
      <div class="wa-sec">突发事件（一轮生成·多轮解封）</div>
      ${active ? `<div class="wa-item"><b>${esc(active.title)}</b> <span class="wa-badge">第${active.currentTurn}/${active.totalTurns}轮</span><div class="wa-dim">对手：${esc(active.opponent || '未通报')}</div><button class="wa-btn wa-mini" id="wa-de-abort" title="立即终止当前突发事件">中止事件</button></div>`
        : `<div class="wa-row"><input id="wa-de-prompt" class="wa-input" placeholder="事件要求（可空）…"/><input id="wa-de-turns" aria-label="生成轮数" class="wa-input wa-w60" type="number" value="6" min="1" max="30"/><button class="wa-btn" id="wa-de-create" title="生成一场分轮次的突发事件（每轮推进一个阶段）">生成事件</button></div>`}

      ${digest && digest.text ? `<div class="wa-sec">世界推演叙事</div><div class="wa-item wa-digest">${esc(digest.text)}</div>` : ''}

      ${(function () {
        const items = [];
        ((s.evolution && s.evolution.worldTrends) || []).forEach(function (t) {
          items.push({ at: t.status === '持续中' ? '进行中' : '已结束', title: t.name || '暗流',
            badge: t.scope || '', detail: t.description || '',
            tone: t.status === '持续中' ? 'warn' : 'ok' });
        });
        (s.directEvents || []).forEach(function (e) {
          items.push({ at: '第' + (Number(e.currentTurn) || 0) + '/' + (Number(e.totalTurns) || 0) + '轮',
            title: e.title || '突发事件', badge: e.status === 'active' ? '进行中' : (e.status || ''),
            detail: e.opponent ? ('对手：' + e.opponent) : '',
            tone: e.status === 'active' ? 'info' : 'ok' });
        });
        if (!WA.schemaView || typeof WA.schemaView.render !== 'function') return '<div class="wa-dim">视图层缺席（ui/schema-view.js 未装载）</div>';
        return WA.schemaView.render({ blocks: [{ type: 'timeline', items: items, empty: '目前没有可列入时间轴的大势或突发事件。' }] });
      })()}
      <div class="wa-sec">势力（${factions.length}）</div>
      <div class="wa-list">${factions.slice(0,6).map(f => `<div class="wa-item">${factionBadge(f.status)} <b>${esc(f.name)}</b> <span class="wa-badge">${esc(f.status)}</span> <span class="wa-dim">${relBadge(f.relation)}${esc(f.relation)}</span>${f.currentGoal ? `<div class="wa-dim">目标：${esc(f.currentGoal)}</div>` : ''}</div>`).join('') || '<div class="wa-empty">暂无势力</div>'}</div>
      ${(() => {
        // v2.139.0（E9）：势力**关系网**读数。
        //   它治的病：上面那一行列表只逐势力报「它对主视角的态度」，而「谁跟谁一伙、
        //   谁跟谁对着」在这张面板上此前**完全不可见**（逐行求和 ≠ 图）。
        //   三个按钮各答一个问题、**互不替代**：
        //     · 张力 —— 整张网有多紧（一个数，含分母，可复算）；
        //     · 同盟簇 —— 图被分成几块（含单点，否则「团数」会被读成「块数」）；
        //     · 关系网 —— 逐条边（**带 basis**：这条边由哪两个字段算出来的，随时可复盘）。
        //   四种未算成的情形**一律显式报出**，不留空面板：
        //     模块缺席 / 开关未开 / 无势力 / 空图 —— 空白面板会把「没算」与「算出来是空的」塌成一件事。
        const FG = WA.factionGraph;
        if (!FG) return '<div class="wa-dim">势力关系网未加载</div>';
        const fr = panelEl.dataset.fgOut || '';
        return `<div class="wa-row">`
          + `<button class="wa-btn wa-mini" id="wa-fg-tension" aria-label="势力关系网张力" title="全局张力 = 敌对边权重和 ÷ 有效边数（分母是边数，可复算；零边时如实标注分母被保护）">张力</button>`
          + `<button class="wa-btn wa-mini" id="wa-fg-clusters" aria-label="势力关系网同盟簇" title="同盟簇 = 倾向达到「盟友」档及以上的连通子图；单点势力单列（不并入簇数，否则「同盟团数」会被读成「图分成几块」）">同盟簇</button>`
          + `<button class="wa-btn wa-mini" id="wa-fg-edges" aria-label="势力关系网逐条边" title="逐条边 JSON（含 basis：这条边由哪两个势力的对外态度算出）。边是**推导值**，不是观测到的势力间关系">关系网</button>`
          + `<button class="wa-btn wa-mini" id="wa-fg-dyn" aria-label="势力博弈推演" title="多势力博弈推演（暗流博弈与势力消长走向简讯）">博弈推演</button>`
           + `</div><div class="wa-row">`
           + `<input id="wa-fg-pa" class="wa-input" aria-label="势力关系网查边甲" placeholder="势力甲（查两家关系）"/>`
           + `<input id="wa-fg-pb" class="wa-input" aria-label="势力关系网查边乙" placeholder="势力乙"/>`
           + `<button class="wa-btn wa-mini" id="wa-fg-pair" aria-label="势力关系网查两家关系" title="就这两家到底什么关系：给出档位与亲疏，并带出这条边的依据（由哪两个对外态度推出）。自环与未知势力名一律报 bad-faction —— 「自己跟自己」不是一条边">查两家</button>`
           + `<button class="wa-btn wa-mini" id="wa-fg-hot" aria-label="势力关系网最紧张者" title="逐节点热度排行：谁跟最多家敌对、谁跟最多家同盟。unknowns 单列 —— 「档位不在词表里、算不出来」与「真的没有敌对」绝不同形">最紧张</button>`
           + `</div><div id="wa-fg-out" class="wa-out wa-dim">${esc(fr)}</div>`;
      })()}

      <details class="wa-details" style="margin:8px 0;border:1px solid rgba(255,255,255,0.08);border-radius:4px;padding:4px 8px;">
        <summary style="cursor:pointer;opacity:0.75;font-size:12px;">⚙️ 外交提案、在途物流与因果调度工单（展开专家面板）</summary>
      <div class="wa-sec">势力外交（成对事实）</div>
      <div data-omniscient>
      <div class="wa-item">
        <div class="wa-dim">与上面的「关系网」<b>不是同一个东西</b>：那一栏是<b>推导值</b>（按双方各自的对外态度算出来的图，<code>derived:true</code>），这一栏是<b>谈成的事实</b>（成对条目 / 双边态度 / 条约 / 有效期 / 履约回执）。推导结果<b>不会</b>自动迁成事实 —— 「算出来的」不许冒充「谈成的」。</div>
        ${(() => {
          const DP = WA.diplomacy;
          if (!DP) return '<div class="wa-dim">势力外交未加载</div>';
          const dr = panelEl.dataset.dpOut || '';
          const dpOn = (WA.diplomacy.getSettings && WA.diplomacy.getSettings().enabled) ? true : false;
          return `<div class="wa-row"><label class="wa-row"><input id="wa-dp-enabled" type="checkbox" ${dpOn ? 'checked' : ''}/> 启用势力外交</label></div><div class="wa-row">`
            + `<button class="wa-btn wa-mini" id="wa-dp-view" aria-label="外交总览" title="全部成对条目与未结提案：状态 / 双边态度 / 有效条款（带到期日）/ 未结提案阶段。两个「没得看」的态分开报：开关关着 vs 一对都没谈过">外交总览</button>`
            + `<input id="wa-dp-a" class="wa-input" aria-label="外交查对甲" placeholder="势力甲"/>`
            + `<input id="wa-dp-b" class="wa-input" aria-label="外交查对乙" placeholder="势力乙"/>`
            + `<button class="wa-btn wa-mini" id="wa-dp-pair" aria-label="查一对关系" title="就这两家此刻是什么关系：状态 + 两个方向各自的态度（非对称态度必须保留，不合成一个数）。没有成对条目就是 unknown —— 「未接触」不等于「中立」（中立是一个谈成过的状态）">查这对</button>`
            + `<button class="wa-btn wa-mini" id="wa-dp-applies" aria-label="查条款适用性" title="这一条款此刻对这两家适用吗：只回答适用性（生效中 = 适用），资源后果由调用方经 org 完成。未接触（未知）时报「不适用」——「没谈过」与「谈崩了」绝不同形">条款适用？</button>`
            + `</div><div class="wa-row">`
            + `<input id="wa-dp-from" class="wa-input" aria-label="提案发起方" placeholder="发起方"/>`
            + `<input id="wa-dp-to" class="wa-input" aria-label="提案受方" placeholder="受方"/>`
            + `<input id="wa-dp-terms" class="wa-input" aria-label="条款" placeholder="条款（trade / mutual-aid / armistice / embargo，逗号分隔）"/>`
            + `<button class="wa-btn wa-mini" id="wa-dp-propose" aria-label="提出外交提案" title="提出提案：不产生正式世界效果（只落 proposals）。预检顺序固定：开关 → 字段 → 势力存在性 → 条款 → 时长 → 容量。自造条款一律拒收 —— 条款不成表，执行方就无从写代码">提提案</button>`
            + `</div><div class="wa-row">`
            + `<input id="wa-dp-id" class="wa-input" aria-label="提案号" placeholder="提案号"/>`
            + `<select id="wa-dp-kind" class="wa-input" aria-label="答复种类"><option value="accept">接受</option><option value="counter">还价</option><option value="reject">拒绝</option></select>`
            + `<input id="wa-dp-basis" class="wa-input" aria-label="答复依据" placeholder="答复依据（必填）"/>`
            + `<button class="wa-btn wa-mini" id="wa-dp-reply" aria-label="答复提案" title="作出有据答复：必须给 by（受方）与 basis（依据）。没有依据的答复一律拒收 —— 「为什么答应 / 为什么拒绝」是这条链上唯一值得留存的东西">答复</button>`
            + `<button class="wa-btn wa-mini" id="wa-dp-sign" aria-label="确认签约" title="确认签约：这一步才写 pairs。四道门：开关 → 提案为 accepted → 权限预检（读 inst.authority 原始记录；查不到 inst 一律拒收，不作默许放行）→ 容量。已生效的同名条款不重复签（duplicate-term）">确认签约</button>`
            + `</div><div class="wa-row">`
            + `<input id="wa-dp-pairid" class="wa-input" aria-label="成对号" placeholder="成对号（pairId）"/>`
            + `<input id="wa-dp-term" class="wa-input" aria-label="条款" placeholder="条款（trade 等）"/>`
            + `<input id="wa-dp-ev" class="wa-input" aria-label="证据" placeholder="证据（必填）"/>`
            + `<button class="wa-btn wa-mini" id="wa-dp-fulfil" aria-label="履约回执" title="履约回执：必须有据（谁在何时怎么做到）。无据的「完成了」不结算 —— 同一完成证据不得重复结算（已结算再报 already）">履约</button>`
            + `<button class="wa-btn wa-mini" id="wa-dp-breach" aria-label="违约留证" title="违约留证：本模块不判罚，只把条款标成 breached 并留证；罚则与资源后果由调用方（inst / org）决定">违约</button>`
            + `<button class="wa-btn wa-mini" id="wa-dp-expire" aria-label="到期收敛" title="到期收敛：把到期条款标成 expired 并按剩余条款重算关系状态。同一个时刻连调两次，第二次零改动（changed:0）">到期</button>`
            + `</div><div id="wa-dp-out" class="wa-out wa-dim">${esc(dr)}</div>`;
        })()}
      </div>
      </div>
      <div class="wa-sec">行动流程调度（动机 / 计划 / 行动）</div>
      <div class="wa-item">
        <div class="wa-dim">人物有目标、目标有计划步、行动有回执——回执驱动步结算，不是定时器自动推。<b>不凭空造</b>：目标 / 计划 / 行动各自是唯一写者的产物，本模块只协调。</div>
        ${(() => {
          const AG = WA.agency;
          if (!AG) return '<div class="wa-dim">行动调度未加载</div>';
          const ar = panelEl.dataset.agOut || '';
          const agOn = (WA.agency.getSettings && WA.agency.getSettings().enabled) ? true : false;
return `<div data-omniscient><div class="wa-row"><label class="wa-row"><input id="wa-ag-enabled" type="checkbox" ${agOn ? 'checked' : ''}/> 启用行动流程</label></div><div class="wa-row">`
            + `<input id="wa-ag-person" class="wa-input" aria-label="人物名" placeholder="人物名"/>`
            + `<button class="wa-btn wa-mini" id="wa-ag-schedule" aria-label="调度行动" title="调度行动：读该人物当前目标与计划步 → 检查前置 → 准入一个行动。无计划时返回 need-steps（本模块不编步骤，步骤由 AI 文本经结构预检产生或由预设模板提供）">调度行动</button>`
            + `<button class="wa-btn wa-mini" id="wa-ag-receipts" aria-label="处理回执" title="处理回执：读已完成的行动台帐 → 结算步 → 更新目标进度。行动回执驱动步结算——不是定时器自动推进步">处理回执</button>`
            + `<button class="wa-btn wa-mini" id="wa-ag-diag" aria-label="诊断" title="诊断：检查三处功能都加载了、流程首尾相接。这里只报告加载情况与哪一步没接上">诊断</button>`
            + `</div><div id="wa-ag-out" class="wa-out wa-dim">${esc(ar)}</div>`;
        })()}
      </div>
      </div>
      <div class="wa-sec">货运在途（守恒运输）</div>
      <div class="wa-item">
        <div class="wa-dim">economy.ship 是即时补货（旧语义保留）。本段是守恒运输：源扣减→在途→到货。<b>不凭空造库存</b>：economy.goods 是库存原始记录。</div>
        ${(() => {
          const FR = WA.freight;
          if (!FR) return '<div class="wa-dim">货运未加载</div>';
          const fr = panelEl.dataset.frOut || '';
          const frOn = (FR.getSettings && FR.getSettings().enabled) ? true : false;
          return '<div data-omniscient><div class="wa-row"><label class="wa-row"><input id="wa-fr-enabled" type="checkbox" ' + (frOn ? 'checked' : '') + '/> 启用守恒运输</label></div><div class="wa-row">'
            + '<input id="wa-fr-route" class="wa-input wa-mini" aria-label="路线ID" placeholder="路线ID" value="r1"/>'
            + '<input id="wa-fr-from" class="wa-input wa-mini" aria-label="出发地" placeholder="出发地" value="城中集市"/>'
            + '<input id="wa-fr-res" class="wa-input wa-mini" aria-label="资源" placeholder="资源" value="布匹"/>'
            + '<input id="wa-fr-qty" class="wa-input wa-mini" aria-label="数量" placeholder="数量" value="10"/>'
            + '<input id="wa-fr-days" class="wa-input wa-mini" aria-label="天数" placeholder="天数" value="3"/>'
            + '<input id="wa-fr-base" class="wa-input wa-mini" aria-label="目的地基础价" placeholder="目的地基础价（首次进货必填）"/>'
            + '</div><div class="wa-row">'
            + '<button class="wa-btn wa-mini" id="wa-fr-dispatch" aria-label="发运" title="发运：扣源库存→创建在途记录">发运</button>'
            + '<button class="wa-btn wa-mini" id="wa-fr-arrive" aria-label="到货" title="到货：在途→目的地库存">到货</button>'
            + '<button class="wa-btn wa-mini" id="wa-fr-cancel" aria-label="取消" title="取消：退货至源、损运费">取消</button>'
            + '<button class="wa-btn wa-mini" id="wa-fr-reroute" aria-label="改道" title="改道：换路线、重估ETA">改道</button>'
            + '<button class="wa-btn wa-mini" id="wa-fr-view" aria-label="查看" title="查看：单笔货运守恒校验">查看</button>'
            + '<button class="wa-btn wa-mini" id="wa-fr-diag" aria-label="诊断" title="诊断：收支与存档两处都在、流程首尾相接">诊断</button>'
            + '</div><div id="wa-fr-out" class="wa-out wa-dim">' + esc(fr) + '</div>';
        })()}
      </div>


      </details>
      <div class="wa-sec">剧情选择点（决策前置）</div>
      <div class="wa-item">
        <div class="wa-dim">每个选择点<b>前置</b>登记：分歧点 + 至少两个选项，各选项的 ops 先过 rehearsal 白名单预检（拒收项<b>当场标出</b>，不给玩家看不可兑现的选项）。确认时对选中项的 ops 走 commit 三段兑现。<b>本模块不写世界</b>——它只把「选了哪个」变成可追溯的回执。</div>
        ${(() => {
          const SC = WA.storyChoice;
          if (!SC) return '<div class="wa-dim">剧情选择未加载</div>';
          // v2.209.0（优化 6）：缓存回填 —— 让「跳过来」到达时清单已在场（见下 ②b）。
          //   与 people / world 页的形态对齐：那些页的行走在渲染里，渲染即带锚点；
          //   本页的清单是**点出来的**，所以把上一次的读数贴回去（有则贴、无则空）。
          const sr = panelEl.dataset.scOut || '';
          const scOn = (SC.getSettings && SC.getSettings().enabled) ? true : false;
          return '<div data-omniscient><div class="wa-row"><label class="wa-row"><input id="wa-sc-enabled" type="checkbox" ' + (scOn ? 'checked' : '') + '/> 启用剧情选择</label><label>选择点容量 <input type="number" id="wa-sc-capacity" aria-label="选择点容量" min="2" max="64" value="' + SC.getSettings().maxPending + '"/></label></div><div class="wa-row">'
            + '<input id="wa-sc-round" class="wa-input wa-mini" aria-label="轮次" placeholder="轮次" value="1"/>'
            + '<input id="wa-sc-prompt" class="wa-input" aria-label="分歧点" placeholder="分歧点（你这个回合要玩家选什么）"/>'
            + '<input id="wa-sc-opts" class="wa-input" aria-label="选项" placeholder="选项（逗号分隔，至少两个）"/>'
            + '<button class="wa-btn wa-mini" id="wa-sc-present" aria-label="登记选择点" title="登记选择点：选项的 ops 逐项过 rehearsal.preview 白名单预检；不足两项、无分歧点一律拒收（no-options / 缺字段）">登记</button>'
            + '</div><div class="wa-row">'
            + '<input id="wa-sc-id" class="wa-input wa-mini" aria-label="选择点ID" placeholder="选择点 ID"/>'
            + '<input id="wa-sc-option" class="wa-input wa-mini" aria-label="选项标签" placeholder="选中哪个"/>'
            + '<button class="wa-btn wa-mini" id="wa-sc-confirm" aria-label="确认选择" title="确认选择：对该选项的 ops 走 commit 三段兑现（begin → commit → flush），三段可分离——「选了」与「兑现了」不是同一件事">确认选择</button>'
            + '<button class="wa-btn wa-mini" id="wa-sc-review" aria-label="复盘" title="复盘：这一点的选项、选了什么、证据回执、兑现时刻；已选时附带预览新鲜度（fresh / stale / unknown）——预检过期不代表兑现失败，但必须看得见">复盘</button>'
            + '<button class="wa-btn wa-mini" id="wa-sc-pending" aria-label="未确认清单" title="未确认清单：还没选的那些点（含选项数与容量）。「没选」与「没有点」绝不同形">未确认</button>'
            + '</div><div id="wa-sc-out" class="wa-out wa-dim" data-nav-out="1">' + evPendingHtml('storyChoice') + '</div>';
          // v2.209.0（优化 6）：上面的读数在**渲染期**就贴好了（见 evPendingHtml）——
          //   跳过来时清单已在场，锚点才可能命中。
        })()}
      </div>
      </div>
      <div class="wa-sec">故事回应窗口</div>
      <div class="wa-item">
        <div class="wa-dim">正文成功推进后，把<b>既有 owner 已提交的事实</b>投影成一次可介入的窗口（寻找 / 请人核实 / 暂不处理）。它<b>不建第二套时钟、人物状态或库存</b>：痕迹只读 livingWorld / world / acts / investigation / opportunity / threads / plan 等的已提交事实，读不到就报未知，<b>绝不把未知写成已完成</b>。</div>
        ${(() => {
          const SW = WA.storyWindow;
          if (!SW) return '<div class="wa-dim">故事回应窗口未加载</div>';
          const swCfg = (typeof SW.getSettings === 'function') ? SW.getSettings() : {};
          const swOn = !!swCfg.enabled;
          return '<div data-omniscient><div class="wa-row"><label class="wa-row"><input id="wa-sw-enabled" type="checkbox" ' + (swOn ? 'checked' : '') + '/> 启用故事回应窗口</label>'
            + '<label>保留窗口数 <input type="number" id="wa-sw-capacity" aria-label="保留窗口数" min="1" max="48" value="' + (swCfg.maxWindows || 12) + '"/></label>'
            + '<label>痕迹上限 <input type="number" id="wa-sw-traces" aria-label="痕迹上限" min="1" max="24" value="' + (swCfg.maxTraces || 16) + '"/></label></div><div class="wa-row">'
            + '<button class="wa-btn wa-mini" id="wa-sw-view" aria-label="当前窗口" title="当前窗口（只读）：现在挂的是哪一条、它落在哪个 owner 的哪个阶段、上游有没有中断或降智迹象">当前窗口</button>'
            + '<button class="wa-btn wa-mini" id="wa-sw-evidence" aria-label="证据面" title="证据面（只读）：稳定性（截断/重试/中止）、健康（降智行为面 + 身份面）、路由（谁应答、钉版对否、卡在哪段）。读不到一律 unknown，不报 clean">证据面</button>'
            + '</div><div id="wa-sw-out" class="wa-out wa-dim" data-nav-out="1"></div>';
        })()}
      </div>
      </div>
      <details class="wa-details" style="margin:8px 0;border:1px solid rgba(255,255,255,0.08);border-radius:4px;padding:4px 8px;">
        <summary style="cursor:pointer;opacity:0.75;font-size:12px;">⚙️ 委托履约、线索调查与灾后余波（展开专家面板）</summary>
      <div class="wa-sec">委托履约（分期交付）</div>
      <div class="wa-item">
        <div class="wa-dim">委托是<b>分阶段</b>的：每阶段有独立的交付物、验收规则与报酬。阶段推进<b>必须凭回执</b>（同一回执不得重复用），报酬按已完成阶段结算并经 org.transfer 支付。<b>本模块不写库存</b>——钱走 org 的原始记录。</div>
        ${(() => {
          const CM = WA.commission;
          if (!CM) return '<div class="wa-dim">委托履约未加载</div>';
          const cr = panelEl.dataset.cmOut || '';
          const cmOn = (CM.getSettings && CM.getSettings().enabled) ? true : false;
          return '<div data-omniscient><div class="wa-row"><label class="wa-row"><input id="wa-cm-enabled" type="checkbox" ' + (cmOn ? 'checked' : '') + '/> 启用委托履约</label><label>委托容量 <input type="number" id="wa-cm-capacity" aria-label="委托容量" min="2" max="64" value="' + CM.getSettings().maxContracts + '"/></label></div><div class="wa-row">'
            + '<input id="wa-cm-title" class="wa-input" aria-label="委托名" placeholder="委托名"/>'
            + '<input id="wa-cm-principal" class="wa-input wa-mini" aria-label="委托方" placeholder="委托方"/>'
            + '<input id="wa-cm-agent" class="wa-input wa-mini" aria-label="受托方" placeholder="受托方"/>'
            + '<input id="wa-cm-stages" class="wa-input" aria-label="阶段" placeholder="阶段（逗号分隔，每段一个交付物）"/>'
            + '<button class="wa-btn wa-mini" id="wa-cm-create" aria-label="建委托" title="建委托：标题 / 委托方 / 受托方 / 至少一个阶段。四道预检：开关 → 字段 → 阶段数上限 → 容量；有报酬且 org 在场时另检委托方付得起">建委托</button>'
            + '</div><div class="wa-row">'
            + '<input id="wa-cm-id" class="wa-input wa-mini" aria-label="委托号" placeholder="委托号"/>'
            + '<input id="wa-cm-receipt" class="wa-input wa-mini" aria-label="阶段回执" placeholder="阶段回执"/>'
            + '<button class="wa-btn wa-mini" id="wa-cm-advance" aria-label="推进阶段" title="推进阶段：必须凭回执。同一回执重复使用一律拒收（duplicate-receipt）——「第二次说完成了」不结算第二次">推进阶段</button>'
            + '<button class="wa-btn wa-mini" id="wa-cm-settle" aria-label="结算" title="结算：按已完成阶段算报酬并经 org.transfer 支付；已结算再报 already-settled。托管余额按已完成部分退回">结算</button>'
            + '<input id="wa-cm-reason" class="wa-input wa-mini" aria-label="取消原因" placeholder="取消原因（可空）"/>'
            + '<button class="wa-btn wa-mini" id="wa-cm-cancel" aria-label="取消" title="取消：按已执行阶段结算余额，托管多余部分退回委托方">取消</button>'
            + '<button class="wa-btn wa-mini" id="wa-cm-view" aria-label="查看" title="查看：逐阶段状态 / 回执 / 已完成时刻 / 报酬与预付">查看</button>'
            + '<button class="wa-btn wa-mini" id="wa-cm-pending" aria-label="在办清单" title="在办清单：状态为 active 的委托（含当前阶段与总阶段数）">在办</button>'
            + '</div><div id="wa-cm-out" class="wa-out wa-dim" data-nav-out="1">' + evPendingHtml('commission') + '</div>';
          // v2.209.0（优化 6）：上面的读数在**渲染期**就贴好了（见 evPendingHtml）——
          //   跳过来时清单已在场，锚点才可能命中。
        })()}
      </div>
      </div>
      <div class="wa-sec">线索调查（证据与揭示）</div>
      <div class="wa-item">
        <div class="wa-dim">调查链是<b>三段</b>：登记线索 → 取证（凭回执）→ 揭示给某人。揭示前必须先核对证据：verdict 为 <code>verified</code> 或 <code>cannot-judge</code> 才放行——「证据不足」不冒充「真相」。证人能不能接触走 noesis 的知情面原始记录。</div>
        ${(() => {
          const IV = WA.investigation;
          if (!IV) return '<div class="wa-dim">线索调查未加载</div>';
          const ivr = panelEl.dataset.invOut || '';
          const ivOn = (IV.getSettings && IV.getSettings().enabled) ? true : false;
          return '<div class="wa-row"><label class="wa-row"><input id="wa-inv-enabled" type="checkbox" ' + (ivOn ? 'checked' : '') + '/> 启用线索调查</label><label>线索容量 <input type="number" id="wa-inv-capacity" aria-label="线索容量" min="4" max="128" value="' + IV.getSettings().maxClues + '"/></label></div><div class="wa-row">'
            + '<input id="wa-inv-title" class="wa-input" aria-label="线索名" placeholder="线索名"/>'
            + '<input id="wa-inv-subject" class="wa-input wa-mini" aria-label="命题" placeholder="针对谁的什么命题"/>'
            + '<input id="wa-inv-witness" class="wa-input wa-mini" aria-label="证人" placeholder="证人（可空）"/>'
            + '<button class="wa-btn wa-mini" id="wa-inv-register" aria-label="登记线索" title="登记线索：标题 + 命题。命题在 intel.truthOf 里查不到时**不阻断**——unknown 是合法状态，只是记为未核验，不许冒充已知">登记线索</button>'
            + '</div><div class="wa-row">'
            + '<input id="wa-inv-id" class="wa-input wa-mini" aria-label="线索号" placeholder="线索号"/>'
            + '<input id="wa-inv-person" class="wa-input wa-mini" aria-label="取证者" placeholder="谁去查"/>'
            + '<input id="wa-inv-receipt" class="wa-input wa-mini" aria-label="取证回执" placeholder="取证回执"/>'
            + '<button class="wa-btn wa-mini" id="wa-inv-investigate" aria-label="取证" title="取证：凭回执落一条证据（同一回执不得重复用）。线索指定的证人若在 noesis 里接触不到，如实标注可接触性，不静默放行">取证</button>'
            + '<button class="wa-btn wa-mini" id="wa-inv-check" aria-label="核对证据" title="核对证据：读 intel.truthOf 的事实面与 rowsOf 的认知面，给 verdict（no-evidence / verified / contradicted / cannot-judge）。一条证据都没有时如实报 no-evidence">核对证据</button>'
            + '<button class="wa-btn wa-mini" id="wa-inv-reveal" aria-label="揭示" title="揭示：把这条线索告诉某人。前置是 verdict 达标（verified / cannot-judge），否则 insufficient-evidence —— 「我猜的」不许走揭示口">揭示</button>'
            + '<button class="wa-btn wa-mini" id="wa-inv-view" aria-label="查看" title="查看：线索状态 / 地点 / 证人 / 成本 / 证据条数 / 已揭示给谁">查看</button>'
            + '<button class="wa-btn wa-mini" id="wa-inv-pending" aria-label="在查清单" title="在查清单：discoverable 与 investigating 两态的线索（各带证据条数）">在查</button>'
            + '</div><div id="wa-inv-out" class="wa-out wa-dim" data-nav-out="1">' + evPendingHtml('investigation') + '</div>';
          // v2.209.0（优化 6）：上面的读数在**渲染期**就贴好了（见 evPendingHtml）——
          //   跳过来时清单已在场，锚点才可能命中。
        })()}
      </div>
      <div class="wa-sec">灾后余波（地点创伤与修复）</div>
      <div class="wa-item">
        <div class="wa-dim">事件在<b>地点</b>上留下的创伤是独立事实：同一事件只生效一次（duplicate-event），地点必须在场（unknown-place）。修复是<b>投入过程</b>（材料/工期逐步推进），不是一按就干净。</div>
        ${(() => {
          const AF = WA.aftermath;
          if (!AF) return '<div class="wa-dim">灾后余波未加载</div>';
          const afr = panelEl.dataset.afOut || '';
          const afOn = (AF.getSettings && AF.getSettings().enabled) ? true : false;
          return '<div data-omniscient><div class="wa-row"><label class="wa-row"><input id="wa-af-enabled" type="checkbox" ' + (afOn ? 'checked' : '') + '/> 启用灾后余波</label><label>后果容量 <input type="number" id="wa-af-capacity" aria-label="后果容量" min="4" max="128" value="' + AF.getSettings().maxEffects + '"/></label></div><div class="wa-row">'
            + '<input id="wa-af-place" class="wa-input wa-mini" aria-label="地点" placeholder="地点"/>'
            + '<input id="wa-af-event" class="wa-input wa-mini" aria-label="事件号" placeholder="事件号"/>'
            + '<input id="wa-af-type" class="wa-input wa-mini" aria-label="创伤类型" placeholder="创伤类型（damage 等）"/>'
            + '<input id="wa-af-desc" class="wa-input" aria-label="描述" placeholder="描述"/>'
            + '<button class="wa-btn wa-mini" id="wa-af-register" aria-label="登记创伤" title="登记创伤：地点 + 事件号 + 类型。同一事件号只生效一次（duplicate-event）；地点查不到一律拒收（unknown-place），不默认放行">登记创伤</button>'
            + '</div><div class="wa-row">'
            + '<input id="wa-af-id" class="wa-input wa-mini" aria-label="创伤号" placeholder="创伤号"/>'
            + '<button class="wa-btn wa-mini" id="wa-af-repair" aria-label="投入修复" title="投入修复：每次推进一份进度（默认 1），累计到 repairTime 才算修好。进度是**过程量**，不是布尔">投入修复</button>'
            + '<button class="wa-btn wa-mini" id="wa-af-inspect" aria-label="勘查地点" title="勘查地点：该地点的活跃创伤 + 历史创伤计数 + sediment 感知面（只读）。「现在还在」与「曾经有过」分列">勘查地点</button>'
            + '<button class="wa-btn wa-mini" id="wa-af-active" aria-label="活跃清单" title="活跃清单：状态为 active 的全部创伤（含生效类型与来源事件）">活跃</button>'
            + '<button class="wa-btn wa-mini" id="wa-af-view" aria-label="查看" title="查看：单条创伤的完整读数（含修复进度 / 修复工期 / 登记与修复时刻）">查看</button>'
            + '<input id="wa-af-reason" class="wa-input wa-mini" aria-label="撤销原因" placeholder="撤销原因（可空）"/>'
            + '<button class="wa-btn wa-mini" id="wa-af-cancel" aria-label="撤销" title="撤销：把活跃创伤标成 cancelled 并留时刻。只对 active 生效——已修复的不能被撤销">撤销</button>'
            + '</div><div id="wa-af-out" class="wa-out wa-dim" data-nav-out="1">' + evPendingHtml('aftermath') + '</div>';
          // v2.209.0（优化 6）：上面的读数在**渲染期**就贴好了（见 evPendingHtml）——
          //   跳过来时清单已在场，锚点才可能命中。
        })()}
      </div>
      </div>
      <div class="wa-sec">运营项目（批准 → 立项 → 拨付）</div>
      <div class="wa-item">
        <div class="wa-dim">批准不等于动工：<b>只有 approved 的决策</b>能立成项目，且需 <code>inst.authority</code> 权限预检（查不到 inst 一律拒收，不作默许放行）。拨付走 org 资源原始记录，超预算一律 over-budget。</div>
        ${(() => {
          const OP = WA.operations;
          if (!OP) return '<div class="wa-dim">运营项目未加载</div>';
          const opr = panelEl.dataset.opsOut || '';
          const opsOn = (OP.getSettings && OP.getSettings().enabled) ? true : false;
          return '<div data-omniscient><div class="wa-row"><label class="wa-row"><input id="wa-ops-enabled" type="checkbox" ' + (opsOn ? 'checked' : '') + '/> 启用运营项目</label><label>项目容量 <input type="number" id="wa-ops-capacity" aria-label="项目容量" min="4" max="128" value="' + OP.getSettings().maxProjects + '"/></label></div><div class="wa-row">'
            + '<input id="wa-ops-decision" class="wa-input wa-mini" aria-label="决策号" placeholder="决策号"/>'
            + '<input id="wa-ops-org" class="wa-input wa-mini" aria-label="组织号" placeholder="组织号"/>'
            + '<input id="wa-ops-approver" class="wa-input wa-mini" aria-label="批准人" placeholder="批准人"/>'
            + '<input id="wa-ops-name" class="wa-input wa-mini" aria-label="项目名" placeholder="项目名"/>'
            + '<input id="wa-ops-budget" class="wa-input wa-mini" aria-label="预算" placeholder="预算"/>'
            + '<input id="wa-ops-milestones" class="wa-input" aria-label="里程碑" placeholder="里程碑（逗号分隔）"/>'
            + '<button class="wa-btn wa-mini" id="wa-ops-enact" aria-label="立项" title="立项：决策须为 approved（否则 not-approved）、组织须在 inst.orgs 里（unknown-org）、批准人须有 canApprove（not-authorized）；再查容量与预算（仅当该组织已注册为 faction 时按资源原始记录查，否则走内部预算跟踪）">立项</button>'
            + '</div><div class="wa-row">'
            + '<input id="wa-ops-id" class="wa-input wa-mini" aria-label="项目号" placeholder="项目号"/>'
            + '<input id="wa-ops-amount" class="wa-input wa-mini" aria-label="拨付额" placeholder="拨付额"/>'
            + '<input id="wa-ops-item" class="wa-input wa-mini" aria-label="科目" placeholder="科目"/>'
            + '<button class="wa-btn wa-mini" id="wa-ops-disburse" aria-label="拨付" title="拨付：金额必填且为正；累计不得超预算（over-budget 报出已花/预算/本次申请三个数）；组织在场时另查资源可用性">拨付</button>'
            + '<input id="wa-ops-cycle" class="wa-input wa-mini" aria-label="结算周期" placeholder="结算周期"/>'
            + '<button class="wa-btn wa-mini" id="wa-ops-settle" aria-label="周期结算" title="周期结算：周期标签必填，同一周期不重复结算（duplicate-settle）；可选推进一个里程碑">周期结算</button>'
            + '<input id="wa-ops-from" class="wa-input wa-mini" aria-label="移交人" placeholder="移交人"/>'
            + '<input id="wa-ops-to" class="wa-input wa-mini" aria-label="接任人" placeholder="接任人"/>'
            + '<button class="wa-btn wa-mini" id="wa-ops-handover" aria-label="交接" title="交接：移交人必须是当前负责人（not-owner 会报出当前负责人与被试者两个名字），不核对身份就换人等于伪造交接">交接</button>'
            + '</div><div class="wa-row">'
            + '<button class="wa-btn wa-mini" id="wa-ops-active" aria-label="在建清单" title="在建清单：status 为 active 的项目（含组织 / 负责人 / 已花 / 预算）">在建</button>'
            + '<button class="wa-btn wa-mini" id="wa-ops-pending" aria-label="待推进清单" title="待推进清单：里程碑未走完的在建项目（含已完成数与总数）">待推进</button>'
            + '<button class="wa-btn wa-mini" id="wa-ops-view" aria-label="查看" title="查看：单项目完整读数（决策号 / 组织 / 里程碑逐项 / 周期 / 结算时刻）">查看</button>'
            + '<button class="wa-btn wa-mini" id="wa-ops-cancel" aria-label="取消" title="取消：只对 active 生效，标成 cancelled 并留关闭时刻">取消</button>'
            + '</div><div id="wa-ops-out" class="wa-out wa-dim" data-nav-out="1">' + evPendingHtml('operations') + '</div>';
          // v2.209.0（优化 6）：上面的读数在**渲染期**就贴好了（见 evPendingHtml）——
          //   跳过来时清单已在场，锚点才可能命中。
        })()}
      </div>
      </details>
      <div class="wa-sec">声誉四维</div>
      <div class="wa-item wa-rep-grid">${['authority','common','shadow','circuit'].map(dim => {
        const labels = {authority:'朝堂',common:'民间',shadow:'江湖',circuit:'商界'};
        const lv = rep[dim] || '默默无闻';
        return `<div class="wa-rep-cell"><div class="wa-dim">${labels[dim]}</div><div style="color:${repColor(lv)}">${esc(lv)}</div></div>`;
      }).join('')}</div>

      <div class="wa-sec">经济气候</div>
      <div class="wa-item"><span style="color:${ecoColor(eco.climate)}">●</span> <b>${esc(eco.climate || '平稳')}</b>${(eco.signals||[]).length ? `<div class="wa-dim">${eco.signals.slice(0,3).map(sg=>esc(sg)).join(' · ')}</div>` : ''}</div>

      ${enemies.length ? `<div class="wa-sec">仇敌录（${enemies.length}）</div>
      <div class="wa-list">${enemies.slice(0,4).map(e => `<div class="wa-item"><span class="wa-badge wa-enemy-${e.type}">${e.type==='blood'?'血仇':'怨结'}</span> <b>${esc(e.name)}</b> <span class="wa-dim">${esc(e.status)}</span><div class="wa-dim">${esc(e.reason||'')}</div></div>`).join('')}</div>` : ''}

      ${trends.length ? `<div class="wa-sec">天下大势（${trends.length}）</div>
      <div class="wa-list">${trends.slice(0,3).map(t => `<div class="wa-item"><b>${esc(t.name)}</b> <span class="wa-badge">${esc(t.scope)}</span><div class="wa-dim">${esc((t.description||'').slice(0,80))}</div></div>`).join('')}</div>` : ''}

      ${winds.length ? `<div class="wa-sec">风声（${winds.length}）</div>
      <div class="wa-list">${winds.slice(0,4).map(w => `<div class="wa-item">${'🌀'.repeat(Math.min(w.level||1,3))} <b>${esc(w.topic)}</b> <span class="wa-dim">Lv${w.level||1}</span><div class="wa-dim">${esc((w.content||'').slice(0,60))}</div></div>`).join('')}</div>` : ''}

      <div class="wa-sec">远方/近端事件泳道</div>
      ${(() => {
        // v2.3.0 块3: 通道开关与掷骰留痕上线——此前只显示 ledger/cooldown，
        //   「通道被关闭」与「通道开着但一直没掷中」在面板上完全一样（都只是 ledger 在涨）。
        const hzEn = (WA.horizon && WA.horizon.stat) ? WA.horizon.stat() : null;
        const badge = k => (hzEn && hzEn.enabled && hzEn.enabled[k] === false) ? ' <span class="wa-badge">关</span>' : '';
        const lane = (k, label) => {
          const l = hz[k];
          if (!l) return label + ' —';
          return label + badge(k) + ` ledger=${l.ledger} cd=${l.cooldown}${l.pending ? ' ⏳' : ''}`;
        };
        // v2.64.0: 掷骰与跳过必须**互斥**显示——此前 rolls 把「通道关闭而跳过」也算成掷过，
        //   于是用户主动关掉随机事件时，面板那句「掷骰 N 次但零触发」是一句**假话**（它一次都没掷）。
        //   修好后此处并排显示：掷了几次 / 跳过几次（含关通道），理由按有限分类聚合。
        const __rk = hzEn && hzEn.reasonKinds && hzEn.reasonKinds.length
          ? ' · 理由 ' + hzEn.reasonKinds.map(function (k) { return k + '×' + (hzEn.reasons[k] || 0); }).join('/') : '';
        const tail = hzEn ? `<div class="wa-dim">掷骰 ${hzEn.rolls} 次 · 触发 远${hzEn.distantFired}/近${hzEn.nearFired} · 跳过（关） ${hzEn.skipped}${__rk}${hzEn.lastReason ? ' · 最近：' + esc(hzEn.lastReason) : ''}</div>` : '';
        return `<div class="wa-item wa-dim">${lane('distant', '远方')}<br>${lane('near', '近端')}${tail}</div>`;
      })()}

<div class="wa-sec">世界推演</div>
      ${(() => {
        // v2.11.0: 运行态/排队态/中止能力接线——`backstage.isRunning` / `pending` / `abort`
        //   三个导出此前**全库零调用**（真功能断链）：推演是多轮异步任务，运行期间用户既看不到
        //   「在跑」，也**无法中止**（只能刷新页面），而 AbortController 早就实现在引擎里
        //   （`abort()` 会 signal 到 `_runInference`，`_start` 里有 `ac.signal.aborted` 判据）。
        //   代价说明：`_start` 的 finally 里会把 `currentTask` 清空并在有 pending 时自动接续——
        //   中止后排队项仍会执行，这是既有语义（catch-up），面板如实显示排队原因而不隐藏它。
        if (!WA.backstage || typeof WA.backstage.isRunning !== 'function') return '<div class="wa-dim">推演引擎不可用</div>';
        const __bsRun = WA.backstage.isRunning();
        const __bsPend = (typeof WA.backstage.pending === 'function') ? WA.backstage.pending() : null;
        return '<div class="wa-item">'
          + (__bsRun ? '<span class="wa-badge wa-on">运行中</span> 世界推演正在结算（镜头之外的世界仍在继续）'
                     : '<span class="wa-badge">空闲</span> 世界推演未运行')
          + (__bsPend ? '<div class="wa-dim">已排队 1 次——当前任务结束后接续（原因：' + esc(__bsPend.reason || 'catch-up') + '）</div>' : '')
          + (__bsRun ? '<button class="wa-btn wa-mini" id="wa-bs-abort">中止推演</button>' : '')
          + '</div>';
      })()}

      <div class="wa-sec">演化事件（${(ev.events||[]).length}）</div>
      ${(() => {
        // v2.2.0: 入账留痕——此前推演宣告的事件（events_create）被整条丢弃而面板毫无提示
        if (!WA.backstage || typeof WA.backstage.applyStat !== 'function') return '';
        const as = WA.backstage.applyStat();
        if (!as.eventsCreated && !as.eventsUpdated && !as.eventsLoose) return '<div class="wa-dim">推演事件入账：尚无记录（下次世界推演结算后可见）</div>';
        return '<div class="wa-dim">推演事件入账：新增 ' + as.eventsCreated + ' · 更新 ' + as.eventsUpdated + ' · 无对应事件 ' + as.eventsLoose + (as.lastAt ? ' · 最近 ' + new Date(as.lastAt).toLocaleTimeString() : '') + '</div>';
      })()}
      <div class="wa-list">${(ev.events||[]).slice(-10).reverse().map(e => `<div class="wa-item"><span class="wa-badge">${esc(e.type === 'conflict' ? '冲突' : '进度')}</span> <b>${esc(e.name || e.title || '')}</b> <span class="wa-dim">${esc(e.stage)}${e.stall?' ':''}</span></div>`).join('') || '<div class="wa-empty">暂无</div>'}</div>

      <div class="wa-sec">势力编辑器（结构化手动增删改）</div>
      ${WA.editorFaction ? `
        <div class="wa-row"><input id="wa-ef-name" class="wa-input" placeholder="名称"/><input id="wa-ef-scope" class="wa-input wa-w60" placeholder="范围"/></div>
        <div class="wa-row"><input id="wa-ef-goal" class="wa-input" placeholder="当前目标"/><input id="wa-ef-core" class="wa-input wa-w60" placeholder="核心人物"/></div>
        <div class="wa-row"><input id="wa-ef-pillars" class="wa-input" placeholder="权力支柱（逗号分隔，≤4字）"/><button class="wa-btn" id="wa-ef-add">新增势力</button></div>
        <div class="wa-list">${(WA.editorFaction.list(s) || []).map((f, i) => `<div class="wa-item${__efCur === i ? ' wa-editing' : ''}"><b>${esc(f.name)}</b> <span class="wa-badge">${esc(f.status)}</span> <span class="wa-dim">${esc(f.relation)} · ${esc(f.scope||'—')}</span>${__efCur === i ? ' <span class="wa-badge wa-on">编辑中</span>' : ''}
          <div class="wa-dim">支柱：${esc((f.powerPillars||[]).join('、')||'—')}</div>
          <button class="wa-btn wa-mini" data-ef-edit="${i}">改状态</button><button class="wa-btn wa-mini" data-ef-copy="${i}">复制</button><button class="wa-btn wa-mini" data-ef-del="${i}">删除</button></div>`).join('') || '<div class="wa-empty">暂无势力</div>'}</div>
        <div class="wa-dim">声誉总压：${WA.editorFaction.reputationPressure(s).pressure} / ±${WA.editorFaction.reputationPressure(s).cap}</div>` : '<div class="wa-empty">势力编辑器未加载</div>'}
      <div class="wa-sec">事件编辑器</div>
      ${WA.editorEvents ? `
        <div class="wa-row"><input id="wa-ee-name" class="wa-input" placeholder="事件名"/><select id="wa-ee-type" aria-label="事件类型" class="wa-input wa-w60"><option value="conflict">冲突型</option><option value="progress">推进型</option></select><button class="wa-btn" id="wa-ee-add">新增事件</button></div>
        <div class="wa-list">${(WA.editorEvents.list(s) || []).map((e, i) => `<div class="wa-item${__eeCur === i ? ' wa-editing' : ''}"><b>${esc(e.name)}</b> <span class="wa-badge">${e.type === 'conflict' ? '冲突' : '进度'} Lv.${e.level}</span> <span class="wa-dim">${esc(e.stage)} ${e.stageRound||1}/9</span>${__eeCur === i ? ' <span class="wa-badge wa-on">编辑中</span>' : ''}
          <button class="wa-btn wa-mini" data-ee-prev="${i}">阶段</button><button class="wa-btn wa-mini" data-ee-next="${i}">阶段▶</button><button class="wa-btn wa-mini" data-ee-del="${i}">删除</button></div>`).join('') || '<div class="wa-empty">暂无事件</div>'}</div>` : '<div class="wa-empty">事件编辑器未加载</div>'}
      <div class="wa-sec">状态一致性体检</div>
      <button class="wa-btn" id="wa-inspect-run">立即体检（纯只读）</button>
      <div id="wa-inspect-out" class="wa-out"></div>

      ${(() => {
        // v2.35.0: 实体库四类呈现 + 手工 upsert（此前引擎有、面板零入口）
        const types = (WA.entities && WA.entities.ENTITY_TYPES) || ['organization', 'object', 'ability', 'location'];
        const labels = (WA.entities && WA.entities.TYPE_LABELS) || { organization: '组织', object: '物品', ability: '能力', location: '地点' };
        const em = (s.evolution && s.evolution.entityMemory) || {};
        const blocks = types.map(function (t) {
          const arr = em[t] || [];
          const items = arr.slice(-8).reverse().map(function (e) {
            return '<div class="wa-item"><b>' + esc(e.name) + '</b>' + ((e.aliases && e.aliases.length) ? ' <span class="wa-dim">' + esc(e.aliases.join('/')) + '</span>' : '') + (e.desc ? '<div class="wa-dim">' + esc(String(e.desc).slice(0, 80)) + '</div>' : '') + '</div>';
          }).join('') || '<div class="wa-empty">暂无</div>';
          return '<div class="wa-sec">' + esc(labels[t] || t) + '（' + arr.length + '）</div><div class="wa-list">' + items + '</div>';
        }).join('');
        const opts = types.map(function (t) { return '<option value="' + t + '">' + esc(labels[t] || t) + '</option>'; }).join('');
        return '<div class="wa-sec">实体库</div>'
          + '<div class="wa-row"><select id="wa-ent-type" aria-label="实体类型" class="wa-input wa-w60">' + opts + '</select>'
          + '<input id="wa-ent-name" class="wa-input" placeholder="名称" maxlength="40"/>'
          + '<input id="wa-ent-desc" class="wa-input" placeholder="描述（可选）" maxlength="150"/>'
          + '<button class="wa-btn wa-mini" id="wa-ent-add" title="手工写入实体库（走 entities.upsert）">录入</button></div>'
          + blocks
          + '<div id="wa-ent-out" class="wa-out"></div>';
      })()}
      ${(() => {
        // v2.35.0: 重大事件账本呈现（读 ledger.buildLedgerText / evolution.ledger）
        const txt = (WA.ledger && typeof WA.ledger.buildLedgerText === 'function') ? WA.ledger.buildLedgerText() : '';
        const n = ((s.evolution && s.evolution.ledger) || []).length;
        return '<div class="wa-sec">重大事件账本（' + n + ' 轮）</div>'
          + (txt ? '<div class="wa-item"><pre class="wa-dim" id="wa-ledger-text">' + esc(txt) + '</pre></div>' : '<div class="wa-empty" id="wa-ledger-text">尚无账本——推演一轮后对比存档点才会写入</div>');
      })()}
      <div class="wa-sec">章节</div>
      ${s.chapters.current ? `<div class="wa-item"><b>${esc(s.chapters.current.title)}</b><div class="wa-dim">${esc((s.chapters.current.script || '').slice(0, 150))}</div><button class="wa-btn wa-mini" id="wa-ch-end">结束本章</button></div>`
        : `<div class="wa-row"><input id="wa-ch-title" class="wa-input" placeholder="章节标题…"/><button class="wa-btn" id="wa-ch-start" title="开启新章节，章节回顾会归入它">开始章节</button></div>`}`;
  }
  // ══ 段体结束 ══
  function __wrap(f) { return function () { __apply(); return f.apply(null, arguments); }; }
  WA.panelSegPages1 = {
    VERSION: VERSION,
    bind: bind,
    renderInject: __wrap(renderInject),
    renderEvents: __wrap(renderEvents)
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('ui/pages/panel-seg-pages1', VERSION);
})();
