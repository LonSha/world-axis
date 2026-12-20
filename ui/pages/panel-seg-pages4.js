'use strict';
/**
 * ui/pages/panel-seg-pages4.js — 面板页面渲染段体（v2.670.0 · A 方案第二阶段）
 *
 * 拆的是什么：ui/panel.js 里 renderEnemies / renderActionDesk / renderGraphCenter / renderEvidenceBoard / renderTodoCenter / renderDirector 的函数体搬到本文件，**逐字未改**，
 *   面板侧只留一段转发（`// <<<OPV2670-PAGES4 ...>>>` 标记包住）。重组机制见 tests/panel-source.js：
 *   把标记块整段换回段体，于是引用面门禁 / 死子面读数 / 文本锚点在重组面上逐字可见 ——
 *   拆文件不该让任何判据的可见面变窄。
 *
 * 为什么拆：A 方案第二阶段（不引框架的组件化）。拆的是文件边界，不是行为：
 *   渲染结果逐字节相同，控件 id 一个没改，按钮行为仍由面板的 bindBody 统一处理。
 *
 * 依赖注入（为什么不是复制）：段体引用的 VIS_NAMES / _msTs / esc / todoOwnerOf 是面板闭包里的东西。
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
  let _msTs = null;
  let esc = null;
  let todoOwnerOf = null;
  let TODO_DUE_NOTE = null;
  let __v38PW = null;
  let mainWin = null;
  let todoReconLine = null;
  let todoSourceLine = null;
  function __apply() {
    VIS_NAMES = __d.VIS_NAMES;
    _msTs = __d._msTs;
    esc = __d.esc;
    todoOwnerOf = __d.todoOwnerOf;
    TODO_DUE_NOTE = __d.TODO_DUE_NOTE;
    __v38PW = __d.__v38PW;
    mainWin = __d.mainWin;
    todoReconLine = __d.todoReconLine;
    todoSourceLine = __d.todoSourceLine;
  }
  // ══ 段体开始（原 ui/panel.js 2253–3301 行，逐字搬迁，一个字符未改）══
  function renderEnemies() {
    const s = WA.store.get();
    const ev = s.evolution || {};
    const enemies = ev.enemies || [];
    const trends = ev.worldTrends || [];
    const bb = ev.blackbox || {};
    const actions = bb.secretActions || [];
    const assets = bb.secretAssets || [];
    const active = enemies.filter(function (e) { return e && e.status !== '已终结'; });
    const terminated = enemies.filter(function (e) { return e && e.status === '已终结'; });
    const activeTrends = trends.filter(function (t) { return t && t.status !== '已结束'; });
    const ES_BADGE = { '追踪中': 'wa-vis-trace', '策划中': 'wa-vis-public', '执行中': 'wa-on', '已终结': '' };
    const AT_BADGE = { '有效': 'wa-on', '过期': 'wa-vis-hidden', '暴露': 'wa-vis-trace', '失效': '' };
    let out = '';
    out += '<div class="wa-stat-grid">'
      + '<div class="wa-stat"><div class="wa-stat-v">' + active.length + '</div><div class="wa-stat-k">活跃仇敌</div></div>'
      + '<div class="wa-stat"><div class="wa-stat-v">' + terminated.length + '</div><div class="wa-stat-k">已终结</div></div>'
      + '<div class="wa-stat"><div class="wa-stat-v">' + activeTrends.length + '</div><div class="wa-stat-k">天下大势</div></div>'
      + '<div class="wa-stat"><div class="wa-stat-v">' + assets.length + '</div><div class="wa-stat-k">隐秘资产</div></div>'
      + '</div>';
    const aRows = active.map(function (e, i) {
      const gi = enemies.indexOf(e);
      return '<div class="wa-item"><b>' + esc(e.name) + '</b> <span class="wa-badge ' + (ES_BADGE[e.status] || '') + '">' + esc(e.status || '?') + '</span>'
        + ' <span class="wa-dim">' + esc(e.type || 'grudge') + '｜R' + esc(String(e.createdRound || '?')) + '</span>'
        + (e.reason ? '<div class="wa-dim">' + esc(String(e.reason).slice(0, 120)) + '</div>' : '')
        + ' <button class="wa-btn wa-mini" data-ensel="' + gi + '" title="推进状态：追踪中→策划中→执行中→已终结">⏩</button></div>';
    });
    out += '<div class="wa-sec">活跃仇敌（' + active.length + '）</div>'
      + '<div class="wa-list">' + (aRows.join('') || '<div class="wa-empty">暂无活跃仇敌（随推演自动产生）</div>') + '</div>';
    if (terminated.length) {
      const tRows = terminated.slice(-10).map(function (e) {
        return '<div class="wa-item wa-dim"><b>' + esc(e.name) + '</b> <span class="wa-badge">已终结</span> R' + esc(String(e.terminatedRound || '?')) + '</div>';
      });
      out += '<div class="wa-sec">已终结（' + terminated.length + '，示最近 10）</div><div class="wa-list">' + tRows.join('') + '</div>';
    }
    if (activeTrends.length) {
      const wRows = activeTrends.map(function (t) {
        return '<div class="wa-item"><b>' + esc(t.name) + '</b> <span class="wa-badge">' + esc(t.status || '持续中') + '</span>'
          + (t.scope ? ' <span class="wa-dim">' + esc(t.scope) + '</span>' : '')
          + (t.description ? '<div class="wa-dim">' + esc(String(t.description).slice(0, 100)) + '</div>' : '')
          + ' <button class="wa-btn wa-mini" data-wtdel="' + trends.indexOf(t) + '" title="结束该大势">止</button></div>';
      });
      out += '<div class="wa-sec">天下大势（' + activeTrends.length + '）</div><div class="wa-list">' + wRows.join('') + '</div>';
    }
    if (assets.length) {
      const sRows = assets.map(function (a) {
        return '<div class="wa-item"><b>' + esc(a.name) + '</b> <span class="wa-badge ' + (AT_BADGE[a.status] || '') + '">' + esc(a.status || '?') + '</span>'
          + ' <span class="wa-dim">暴露度 ' + esc(String(a.exposure || 0)) + '%</span></div>';
      });
      out += '<div class="wa-sec">隐秘资产（' + assets.length + '）</div><div class="wa-list">' + sRows.join('') + '</div>';
    }
    if (actions.length) {
      const xRows = actions.slice(-8).map(function (a) {
        return '<div class="wa-item wa-dim">' + esc(String(a.action).slice(0, 80)) + ' <span class="wa-dim">' + esc(String(a.witnesses || '').slice(0, 30)) + '｜' + esc(_msTs(a.at)) + '</span></div>';
      });
      out += '<div class="wa-sec">隐秘行动（' + actions.length + '，示最近 8）</div><div class="wa-list">' + xRows.join('') + '</div>';
    }
    out += '<div id="wa-en-out" class="wa-out"></div>';
    // v2.64.0: 丢弃归因行——本模块的否定式边界全在**丢弃**上，被丢掉的条目当然不落盘，
    //   于是「上游推了一条没有名字的仇敌 / 一条没有名称的资产」此前在面板上完全不可见
    //   （只能看到仇敌少了一个，答不出为什么少）。此处只**读** dropStat，如实显示：
    //   丢弃原因分布 + 实际入账量。两者必须并排——只报丢弃不报入账，用户会以为入账也坏了。
    if (WA.enemies && typeof WA.enemies.dropStat === 'function') {
      const __ds = WA.enemies.dropStat();
      const __dk = (__ds.dropKinds || []).map(function (k) { return k + '×' + __ds.dropped[k]; }).join(' · ');
      const __ap = __ds.applied || {};
      out += '<div class="wa-dim">丢弃归因：' + (__dk ? esc(__dk) : '无') + '；入账 仇敌' + (__ap.enemies || 0)
        + '/行动' + (__ap.actions || 0) + '/资产' + (__ap.assets || 0) + '/大势' + (__ap.trends || 0)
        + (__ds.lastDropped ? ' · 最近丢弃：' + esc(__ds.lastDropped) : '') + '</div>';
    }
    return out;
}
  function renderActionDesk() {
    const D = WA.actionDesk;
    const ok = !!(D && typeof D.board === 'function');
    const cfg = ok ? D.getSettings() : null;
    const on = !!(cfg && cfg.enabled);
    // 读面：人物取已登记者，供玩家选一个「视角人物」。
    const srcs = ok ? (D.sources ? D.sources() : []) : [];
    const srcLine = srcs.map(function (s) {
      return s.kind + (s.ok ? (s.on ? '·在用' : '·关闭') : '·缺席');
    }).join('　');
    return `
      <div class="wa-sec">场景行动桌</div>
      <div class="wa-dim">把「此刻这个人能做什么」摆成一张桌子：可执行 / 需准备（附所缺）/ 不可执行（附原因）。
        本页只**读**各机制现状，动手时把调用转给对应机制自己的入口 —— 本页不另存一份状态。
        总闸 <b>${on ? '开' : '关'}</b>；各机制：${esc(srcLine || '（读不到）')}</div>
      ${ok ? '' : '<div class="wa-dim">行动桌模块缺席（engines/action-desk.js 未装载）—— 本页不可用。</div>'}
       <div class="wa-row">
         <input id="wa-desk-who" class="wa-input" aria-label="视角人物" placeholder="人物名" value="${esc((mainWin.__waDeskWho || ''))}"/>
         <button class="wa-btn" id="wa-desk-show" title="按此人聚合各机制现状（零写入）">看行动桌</button>
         <label class="wa-row"><input id="wa-desk-on" type="checkbox" ${on ? 'checked' : ''}/> 启用行动桌</label>
       </div>
       <div id="wa-desk-out" class="wa-out"></div>
       ${WA.entryForms ? WA.entryForms.render(esc) : ''}
       <div class="wa-sec">跨轮生命周期</div>
       <div class="wa-dim">上一轮留下的活计：哪件卡在缺料、哪件等人确认、哪件已部分完成。
         本区同样是**纯读投影**（引擎不落阶段字段），恢复动作一律转回原机制入口。</div>
       <div class="wa-row">
         <button class="wa-btn" id="wa-desk-life" title="把跨轮未结的事摆出来（零写入）">看未结事</button>
         <button class="wa-btn" id="wa-desk-flow" title="从当前场景情境切入下一步行动（可知变化/可执行/受阻）">看场景行动流</button>
         <button class="wa-btn" id="wa-desk-sched" title="查看时间成本占用与协商日程（改期/取消/拆分）">看日程与时间协商</button>
         <button class="wa-btn" id="wa-desk-epistemic" title="查看人物局部信念与证据可信度评估（无全知）">看人物信念与证据</button>
       </div>
       <!-- v2.380.0 (V21 SM-2): 面板再次简化 —— 8 个跨版本宏观态势按钮收进两个原生折叠抽屉。
            理由：这 8 个按钮自 V14 起逐版平铺进同一个 wa-row，到 V16 时已把「看场景行动流」
            这类**主操作**挤到第三屏之后 —— 玩家每次打开行动桌都要先穿过 8 个纯读诊断入口。
            它们全是纯读投影（零写入），不是当前这一拍要做的事，故默认收起、按需展开。
            **DOM 契约不变**：8 个按钮的 id / title / class 逐字保持原样，只是换了父节点容器，
            故既有 on('#wa-desk-v14-*') 事件绑定与 tests/overview-fold-v2254.js /
            v11-vacuum-board.js 的文本锚点全部不受影响（display:none 不影响程序化 click）。
            用原生 <details> 而非自定义折叠：零 JS、零监听、键盘可达、刷新后状态由浏览器管。 -->
       <details class="wa-details" id="wa-desk-tactical-fold" style="margin:8px 0;border:1px solid rgba(255,255,255,0.08);border-radius:4px;padding:4px 8px;">
         <summary class="wa-summary">🛡️ 战术推演与全域危机大盘</summary>
         <div class="wa-row" style="flex-wrap:wrap;gap:6px;margin-top:6px;">
          <button class="wa-btn" id="wa-desk-v14-multi" title="多角色博弈态势板与并发行动批调度概览">看多角色博弈态势</button>
          <button class="wa-btn" id="wa-desk-v14-sanctuary" title="庇护所争夺与气候阻断滞留日志">看生存避险名册</button>
          <button class="wa-btn" id="wa-desk-v14-crisis" title="险道物资断供与公开危机大盘">看全域危机大盘</button>
          <button class="wa-btn" id="wa-desk-v14-pact" title="城下之盟与多方和解公约名册">看多方和解公约</button>
         </div>
       </details>
       <details class="wa-details" id="wa-desk-somatic-fold" style="margin:8px 0;border:1px solid rgba(255,255,255,0.08);border-radius:4px;padding:4px 8px;">
         <summary class="wa-summary">🧬 生理机能与退场人物暗线</summary>
         <div class="wa-row" style="flex-wrap:wrap;gap:6px;margin-top:6px;">
          <button class="wa-btn" id="wa-desk-v15-offstage" title="退场角色跨题材日常生计与生活意外切片">看退场生计流转</button>
          <button class="wa-btn" id="wa-desk-v15-eccentric" title="怪诞市井支线与搞笑暗线进展">看市井怪诞暗线</button>
          <button class="wa-btn" id="wa-desk-v16-realism" title="人物肉身生理极限与情绪临界大盘">看肉身生理七情</button>
          <button class="wa-btn" id="wa-desk-v16-grudge" title="心底芥蒂与恩怨清算小账本">看心底芥蒂账本</button>
         </div>
       </details>
       <div id="wa-desk-life-out" class="wa-out"></div>
       <div id="wa-desk-flow-out" class="wa-out"></div>
       <div id="wa-desk-sched-out" class="wa-out"></div>
       <div id="wa-desk-epistemic-out" class="wa-out"></div>
       <div id="wa-desk-v14-out" class="wa-out"></div>
       <div id="wa-desk-v15-out" class="wa-out"></div>
       <div id="wa-desk-v16-out" class="wa-out"></div>`;
   }
  function renderGraphCenter() {
    const G = WA.worldGraph;
    const ok = !!(G && typeof G.graph === 'function');
    let d = null;
    // ⚠ 必须写**全限定**名：本仓引用面（inventory 的 REF_RE）只认 `WA.ns.mem`，
    //   写成 `G.diagnose()` 会让这个**真玩家路径读数**在账本上被算成「外部零引用」。
    try { d = ok ? WA.worldGraph.diagnose() : null; } catch (e) { d = null; }
    const live = (d && d.live && d.live.nodes !== undefined) ? d.live : null;
    const anom = live ? (live.orphan + live.dangling + live.cyclic) : 0;
    // ⚠ 必须写**全限定**名：清册的引用面（REF_RE）只认 `WA.<ns>.<mem>`。
    //   写成别名调用会让这个**真玩家路径读数**在死导出门禁里被算成「外部零引用」。
    //   （v2.149.0 在 perspective.getView 上实测踩过同一坑，写法与 atlas 那处对齐。）
    let cfg = null;
    try { cfg = (ok && WA.worldGraph.getSettings) ? WA.worldGraph.getSettings() : null; } catch (e) { cfg = null; }
    return `
      <div class="wa-sec">地图与关系可视化（人物 / 组织 / 地点三类节点 · 三条边来源）</div>
      <div class="wa-dim">（把 atlas 的两层关系、factionGraph 的推导边、bonds 的登记六型放进<b>同一幅画面</b>。
        本页是<b>视图</b> —— 只展示已有记录，不另存关系。异常只标不删，对世界数据零写入。此刻：
        <b>${live ? live.nodes + ' 节点 / ' + live.edges + ' 边' : (ok ? '图谱面读不出' : '图谱面缺席')}</b>、
        异常 <b>${anom}</b> 处（孤儿 / 悬空 / 绕圈）。
        ${cfg ? '｜开关 <b>' + (cfg.enabled ? '开' : '关') + '</b>（关时建图拒收并如实报「已关闭」）' : '（设置面读不到：本体未装载）'}
        ${live && live.probeSkew ? '⚠ 有 <b>' + live.probeSkew + '</b> 条边没进本轮环探测 —— 如实报，不假装查过。' : ''}</div>
      <div class="wa-row">
        <select id="wa-wg-kinds" class="wa-input" aria-label="节点类">
          <option value="">三类节点一起</option>
          <option value="people">只取 人物</option>
          <option value="orgs">只取 组织</option>
          <option value="places">只取 地点</option>
        </select>
        <select id="wa-wg-edges" class="wa-input" aria-label="边来源">
          <option value="">三条边来源一起</option>
          <option value="relations">边：atlas 关系两层</option>
          <option value="faction">边：组织推导</option>
          <option value="bonds">边：关系六型登记</option>
        </select>
        <button class="wa-btn" id="wa-wg-build" title="布：建图（走 WA.worldGraph.graph()，纯读）">建图</button>
      </div>
      <div class="wa-row">
        <input id="wa-wg-from" class="wa-input" aria-label="可达起点" placeholder="可达起点（例如：扁担巷）…"/>
        <button class="wa-btn" id="wa-wg-geo" title="路线可达与未探索（走 geo()）">地理视图</button>
        <button class="wa-btn" id="wa-wg-time" title="关系随章节的时序对照（走 timeline()）">时间轴</button>
      </div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-wg-suggest" title="按图上度数给的来源说明 —— 不是「你应该去哪」">建议来源</button>
        <button class="wa-btn" id="wa-wg-anom" title="孤儿 / 悬空 / 绕圈三类异常都在图里，本页只标不删">异常三类</button>
      </div>
      <div class="wa-row">
        <input id="wa-wg-locate" class="wa-input" aria-label="定位节点" placeholder="定位节点（id 或名字，可空）…"/>
        <button class="wa-btn" id="wa-wg-locate-go" title="把 id 或显示名定位成一个节点（走 locate()）">定位</button>
        <button class="wa-btn" id="wa-wg-diag" title="自证面：开关 / 预算 / 上限 / 本进程计数">诊断</button>
      </div>
      <div class="wa-row">
        <span class="wa-dim">原始记录：WA.worldGraph.graph() / geo() / timeline() / suggest()（本页不另存一份图）</span>
      </div>
      <div id="wa-wg-out" class="wa-out"></div>`;
  }
  function renderEvidenceBoard() {
    const ok = !!(WA.evidenceBoard && typeof WA.evidenceBoard.board === 'function');
    let cfg = null;
    try { cfg = ok ? WA.evidenceBoard.getSettings() : null; } catch (e) { cfg = null; }
    return `
      <div class="wa-sec">调查证据工作台（这张案子有哪些边 · 哪几条只是转述 · 撤回来源后谁受影响）</div>
      <div class="wa-dim">（以<b>卷宗</b>（<code>probe</code> 的案子）为根，五类边<b>逐条现取</b>：
        支持 / 反证（案件自己的举证行 · 支持条数走 <code>probe.tally()</code>，本页与本模块都<b>不重数</b>）、
        来源链（<code>rumor</code>）、证人 / 调查动作（<code>investigation</code>）。
        <b>重复转述不作独立证据</b>（同一事实的第二条链如实标「转述」）；
        <b>未获知的事实不进玩家图谱</b>。
        此刻：<b>${ok ? (cfg && cfg.enabled ? '开' : '关（关闭时五个口一律拒 board-off）') : '模块缺席'}</b>
        ${cfg ? '｜上限 边 ' + cfg.maxEdges + ' / 案 ' + cfg.maxCases : ''}）</div>
      <div class="wa-row">
        <label class="wa-row"><input id="wa-evb-enabled" type="checkbox" ${cfg && cfg.enabled ? 'checked' : ''}/> 启用证据工作台</label>
      </div>
      <div class="wa-row">
        <input id="wa-evb-case" class="wa-input wa-mini" aria-label="案件 id" placeholder="案件 id（probe 立案时给的）…"/>
        <input id="wa-evb-person" class="wa-input wa-mini" aria-label="玩家图谱对象" placeholder="玩家图谱：看谁的（缺了由本页自己拒收）…"/>
      </div>
      <div class="wa-row">
        <textarea id="wa-evb-facts" class="wa-input" rows="2" aria-label="假说到事实的映射（JSON）" placeholder='假说→事实映射（JSON；不给就不出链 / 证人 / 动作三类边，如实标 factsGiven:false）{"h0":"账本去向","h1":"账本去向"}'></textarea>
      </div>
      <div class="wa-row">
        <button class="wa-btn" id="wa-evb-board" title="证据图（五类边逐条现取；支持条数取自 probe.tally，不重数）">证据图</button>
        <button class="wa-btn" id="wa-evb-view" title="玩家图谱（只出此人获知的事实：无资格者真值恒 null、withheld 只报条数）">玩家图谱</button>
        <button class="wa-btn" id="wa-evb-dia" title="自证面：模块在位 / 五类边词表 / 本进程分栏计数与拒收桶">诊断</button>
      </div>
      <div class="wa-row">
        <input id="wa-evb-claim" class="wa-input" aria-label="主张" placeholder="记主张：一句话（缺了由来源自己拒收）…"/>
        <input id="wa-evb-level" class="wa-input wa-mini" aria-label="来源等级" placeholder="等级（probe.LEVELS）…"/>
        <input id="wa-evb-dir" class="wa-input wa-mini" aria-label="方向" placeholder="方向（support / refute）…"/>
        <button class="wa-btn" id="wa-evb-assert" title="原样透传给 probe.addEvidence：本页不做参数校验 —— 缺什么由来源自己拒收">记主张</button>
      </div>
      <div class="wa-row">
        <input id="wa-evb-kind" class="wa-input wa-mini" aria-label="撤回类型" placeholder="撤回类型（rumor / intel / probe）…"/>
        <input id="wa-evb-target" class="wa-input wa-mini" aria-label="撤回目标" placeholder="链 id / 关于某事 / 误指的人…"/>
        <input id="wa-evb-from" class="wa-input wa-mini" aria-label="来源方" placeholder="谁（rumor 那一跳的 from）…"/>
        <input id="wa-evb-to" class="wa-input wa-mini" aria-label="接收方" placeholder="对谁（rumor 那一跳的 to）…"/>
        <button class="wa-btn" id="wa-evb-retract" title="按类型透传来源模块自己的撤回口（rumor.refute / intel.correct / probe.wrong），随后现取重算答「撤了这一条，哪些结论受影响」">撤回来源</button>
      </div>
      <div class="wa-row">
        <input id="wa-evb-clue" class="wa-input wa-mini" aria-label="线索 id" placeholder="线索 id…"/>
        <input id="wa-evb-by" class="wa-input wa-mini" aria-label="经手人" placeholder="谁去查…"/>
        <input id="wa-evb-receipt" class="wa-input wa-mini" aria-label="回执 id" placeholder="回执 id（去重）…"/>
        <button class="wa-btn" id="wa-evb-gather" title="原样透传给 investigation.investigate（线索 + 经手人 + receiptId 去重）">调查动作</button>
      </div>
      <div class="wa-row">
        <span class="wa-dim">原始记录：<code>WA.probe.tally() / addEvidence() / wrong()</code> +
          <code>WA.investigation.investigate()</code> + <code>WA.rumor.refute() / visibleTo()</code> +
          <code>WA.intel.project() / correct()</code> + <code>WA.noesis.knows()</code> +
          <code>WA.evidenceBoard.board() / playerView() / assertClaim() / retract() / gather()</code>（本页不另存一份卷宗，本模块全文零 store.transact）</span>
      </div>
      <div id="wa-evb-out" class="wa-out"></div>`;
  }
  function renderTodoCenter() {
    const P = WA.pendingCenter;
    const on = !!(P && typeof P.getSettings === 'function' && (P.getSettings() || {}).enabled);
    let r = null;
    try { r = (P && typeof P.items === 'function') ? P.items({}) : null; } catch (e) { r = null; }
    const rows = (r && r.ok && Array.isArray(r.rows)) ? r.rows : [];
    const readOk = !!(r && r.ok === true);
    // 归属面：八源 → 去哪看（引擎 ROUTE_PAGE 的同源读数，经 describe 的 route.kind）
    //   归属分组：键是**引擎给的归属页**（`describe().page`），不是源模块名 ——
    //   计划 ① 要的是「世界 / 人物 / …」的归属，而源模块名回答的是「谁报的」。
    const owners = {};
    rows.forEach(function (x) {
      const k = todoOwnerOf(x && x.kind);
      owners[k] = (owners[k] || 0) + 1;
    });
    const ownerLine = Object.keys(owners).length
      ? Object.keys(owners).map(function (k) { return esc(k) + ' ' + owners[k]; }).join('　')
      : '<span class="wa-dim">（此刻没有条目）</span>';
    // v2.301.0（EXV11-4）：total=0 时不再渲染一片空白 —— 显示 hands/skipped/unavailable 三行
    //   + 对每个 skipped 源给出「它为什么没产出」原文（引擎给的 reason，不代答）。
    const sk = (r && Array.isArray(r.skipped)) ? r.skipped : [];
    const emptyDrill = (!rows.length && readOk) ? `
      <div class="wa-item"><b>为什么是 0</b>（深入下钻诊断）：
        产出源 <b>${(r && r.sourceCount) || 0}</b> 台在线 ·
        skipped <b>${sk.length}</b> 台${sk.length ? '（' + sk.map(function (s) { return esc(s.source) + '：' + esc(s.reason); }).join('；') + '）' : ''} ·
        ${((r && r.sourceCount) || 0) === 0 ? '<b>全部源缺席/关闭</b>（不是「没有待办」，是「读不到」）' : '在线源全部报空（真没有待办）'}
      </div>
      <div class="wa-dim">下一步：开局页（🌱）立世界骨架 → 手动操作喂事实 → 待办自会从八源产出。跳转用
        <code>WA.ui.goPage('boot')</code>（快速导航跳转）。</div>` : '';
    return `
      <div class="wa-sec">待办中心</div>
      <div class="wa-dim">（把「现在等我做什么」做成一个面：按归属分组 / 每条带来源与到期条件 / 跳到来源模块）
        本页的读面<b>全是只读</b>（条目原始记录仍在各模块）；v2.206.0 起多一枚<b>透传写入操作</b>「处理第一条」——
        它只把动作转给来源模块**自己的**公开写入操作，本页不新增确认语义、不开事务、不替玩家编参数
        （要回执号 / 金额 / 选项标签 / 参与者的那些动作，面板如实说「不能在这里点」，不代填）。
        此刻：<b>${on ? '待办中心开' : '待办中心关'}</b>、
        读得到 <b>${readOk ? '是' : '否'}</b>、条目 <b>${rows.length}</b>。
        </div>
      <div class="wa-row">${todoSourceLine()}</div>
      ${todoReconLine()}
      <div class="wa-item"><b>按归属</b>（世界 / 人物 / … —— 取自引擎 <code>describe().page</code>）：${ownerLine}</div>
      <div class="wa-dim">${TODO_DUE_NOTE}</div>
${emptyDrill}
      <div class="wa-row">
        <button class="wa-btn" id="wa-td-all" title="全部待办：按归属分组逐条列出（来源模块 / 到期条件 / 是否可处理 / 被谁挡住）—— 原始记录 pendingCenter.items()">全部待办</button>
        <button class="wa-btn" id="wa-td-soon" title="即将到期：走 soon() 的近期待办口（条数上限来自设置，不是本页自定）">即将到期</button>
        <button class="wa-btn" id="wa-td-src" title="逐源可用性：八源各自在场与否 + 各读过几条 —— 缺席的如实报缺，不静默消失">逐源可用性</button>
        <button class="wa-btn" id="wa-td-drill" title="下钻一条：只给路由（去哪看 / 看哪条 / 哪个设置键），不执行确认动作">下钻一条</button>
        <button class="wa-btn" id="wa-td-flags" title="三旗标：unavailable（读不到）/ emptyAll（有源且全部自报无数据）/ allClear（读过且此刻没有待办）逐条分开报">空态三旗标</button>
        <button class="wa-btn" id="wa-td-recon" title="两账对读：把 WA.pendingCenter（八源）与 WA.unifiedPending（七探针）在**交集源**上逐条对照 —— 只报能证伪的分歧（在场性 / 故障）；条数不比相等，覆盖差不算错误；任一侧读不到时明说「对读不成立」而不是「一致」">两账对读</button>
        <button class="wa-btn" id="wa-td-diag" title="自证面：八源在场性、空申报面（emptyAll 这盏灯能不能亮）、拒收与故障计数">诊断</button>
        <button class="wa-btn" id="wa-td-act" title="可处理：把第一条带动作的待办**经来源模块自己的写入操作**处理掉（原始记录 pendingCenter.act()）—— 本页不新增确认逻辑，也不替玩家编参数">处理第一条</button>
      </div>
      <div id="wa-td-out" class="wa-out"></div>`;
  }
  function renderDirector() {
    const vis = WA.render.getVisibility();
    const plan = WA.oracle.plan;
    const activeThemes = (WA.theme && typeof WA.theme.statView === 'function') ? (WA.theme.statView().themes || []) : [];
    // v2.149.0（P3）：导演页整页是**制作者面**（注入可见性枚举、题材组合、剧情引导、
    //   AI 参谋、因果工作台、磁带仓库）—— 没有一件是「玩家该看到的」。整页挂在
    //   一个 data-omniscient 容器下，玩家视角下整页摘除（而不是逐控件标记 60 次：
    //   逐控件标记的失效模式是「新增控件时忘了标记」，而整页标记的失效模式是零）。
    return `<div data-omniscient>
      <div class="wa-sec">注入可见性（哪些世界信息递给正文）</div>
      ${WA.render.SOURCES.map(k => `<label class="wa-node"><input type="checkbox" data-vis="${k}" ${vis[k] ? 'checked' : ''}/><span class="wa-node-label">${VIS_NAMES[k] || k}</span></label>`).join('')}
      <div class="wa-sec">题材规则组合（B7）</div>
      <div class="wa-dim">题材是对规则模块的显式组合：多选取并集并按原序；核心模块（世界/事件/知情边界/声誉）永在场。预览不落设置，应用是唯一写入口。</div>
      <div class="wa-row">${(WA.theme ? WA.theme.list() : []).map(x => `<label class="wa-node"><input type="checkbox" class="wa-theme-opt" value="${x.key}" ${activeThemes.indexOf(x.key) >= 0 ? 'checked' : ''}/><span class="wa-node-label">${esc(x.label)}</span></label>`).join('') || '<span class="wa-dim">题材模块未加载</span>'}</div>
      <div class="wa-row"><button class="wa-btn" id="wa-theme-preview">预览差异</button><button class="wa-btn" id="wa-theme-apply" title="唯一写入口：未知题材一律拒收且不改设置">应用题材</button><button class="wa-btn" id="wa-theme-clear" title="清空题材：回到全量注入（旧行为）">清空（回全量）</button></div>
      <div id="wa-theme-out" class="wa-out">${(() => {
        const ts = (WA.theme && typeof WA.theme.statView === 'function') ? WA.theme.statView() : null;
        if (!ts) return '';
        // v2.258.0（OPV6-3）：这一行现在也报**引擎面**——题材不再只改模块顺序，
        //   它真开机制。只说「已应用」而不说「开了几个机制」＝ 玩家看不见枪响没响。
        const face = (typeof WA.theme.engineFace === 'function') ? WA.theme.engineFace() : null;
        return '<span class="wa-dim">当前启用：' + (ts.themes.length ? esc(ts.themes.join('+')) : '无（全量 ' + (((WA.rules && WA.rules.ORDER) || []).length) + ' 模块）')
          + (face ? ' · 本题材机制 ' + face.running.length + '/' + face.want.length + ' 在跑'
            + (face.notInjected.length ? '（' + face.notInjected.length + ' 个无注入面）' : '') : '')
          + ' · 应用 ' + ts.applies + ' 次 / 预览 ' + ts.previews + ' 次 / 拒收 ' + ts.rejects + ' 次'
          + (ts.partials ? ' / 部分成功 ' + ts.partials + ' 次' : '') + '</span>';
      })()}</div>
      <div class="wa-sec">剧情引导（弧线/序列）</div>
      ${plan ? `<div class="wa-item"><b>${esc(plan.kind === 'arc' ? '弧线' : '序列')}</b> 第${plan.current + 1}/${plan.beats.length}拍<div class="wa-dim">${esc((WA.oracle.currentBeat() || {}).goal || '')}</div><button class="wa-btn wa-mini" id="wa-beat-next" title="推进到剧情弧线的下一拍">完成本拍</button><button class="wa-btn wa-mini" id="wa-plan-clear">放弃</button></div>`
        : `<textarea id="wa-plan-beats" class="wa-ta" placeholder="每行一拍的目标/指令…"></textarea><button class="wa-btn" id="wa-plan-start">开始序列引导</button>`}
      <div class="wa-sec">AI 剧情参谋（judge 通道）</div>
      <div class="wa-row"><input id="wa-or-goal" class="wa-input" placeholder="剧情目标（如「揭开蒙面人身份」）…"/><input id="wa-or-beats" aria-label="节拍数" class="wa-input wa-num" type="number" min="1" max="12" value="5"/></div>
      <button class="wa-btn" id="wa-or-gen" title="用 judge 通道把剧情目标展开成多拍弧线">AI 生成弧线</button>
      <div id="wa-or-out" class="wa-out">${(() => {
        // v2.1.0: 参谋留痕（此前 generatePlan 零调用，AI 弧线能力形同虚设）
        if (!WA.oracle || typeof WA.oracle.stat !== 'function') return '';
        const os = WA.oracle.stat();
        const base = '已生成 ' + os.generated + ' 次 / 尝试 ' + os.runs + ' 次';
        const tail = os.lastReason ? ' · 上次失败：' + esc(os.lastReason) : (os.lastCount ? ' · 上次 ' + os.lastCount + ' 拍' : '');
        return '<span class="wa-dim">' + base + tail + '</span>';
      })()}</div>
      <div class="wa-sec">行动选项</div>
      <button class="wa-btn" id="wa-gen-choices" title="基于当前世界状态生成玩家的 4 个可选行动">生成4个行动选项</button>
      <div class="wa-sec">因果工作台（B6）</div>
      <div class="wa-row"><button class="wa-btn" id="wa-cw-view" title="当前存档与本次进程累计分列——一个答「现在是怎样」，一个答「这一轮发生了几次」">当前/累计</button><button class="wa-btn" id="wa-cw-rehearse" title="在深拷贝上跑一整轮推进：看会发生什么，但不改存档、不留痕迹">分支试演</button><button class="wa-btn" id="wa-cw-conflicts" title="报出同因同果的重复链——只报不消解，消解由你显式选择">查冲突</button><button class="wa-btn" id="wa-cw-evidence" title="这一轮推进凭什么：随机源读数与推进绑定，不可复现时必须照实说">回放证据</button><button class="wa-btn" id="wa-cw-record" title="录制一轮推进：把这一轮抽取到的随机答案按顺序记成一卷磁带——录制之后的「复核磁带」与「回放」才有东西可查">录制一轮</button><button class="wa-btn" id="wa-cw-verify" title="从种子重算最近一卷磁带（纯算术、零副作用）：证「这卷磁带确实出自这个种子」；与「回放」是两条不同的证据">复核磁带</button></div>
      <div class="wa-row"><input id="wa-cw-id" class="wa-input" placeholder="链 id"/><input id="wa-cw-act" class="wa-input" placeholder="动作 advance/cancel/settle"/><button class="wa-btn" id="wa-cw-intervene" title="先预览「做这个动作会变成什么」，允许与否都给原因码，零副作用">干预预览</button></div>
      <div class="wa-row">      <button class="wa-btn" id="wa-cw-vol" title="导出最近一卷磁带（纯读：不丢卷、不清留存、不改计数）——上一节会话那一轮凭什么，只有把它带出去才答得上">导出磁带</button><button class="wa-btn" id="wa-cw-vol-check" title="核对一卷从别处拿来的磁带（值链 + 位置链），零状态触碰：不装卷、不推进、不改当前模式">带外核对</button></div>
      <textarea id="wa-cw-vol-text" class="wa-ta" placeholder="把一卷磁带（JSON）粘在这里再点「带外核对」——上一节会话导出的那种。本侧无卷时照实说「先导出一卷」，不假装核对过"></textarea>
      <div class="wa-sec">磁带仓库（跨会话持久 · 环形 20 卷）</div>
      <div class="wa-row"><button class="wa-btn" id="wa-cw-store-save" title="把导出框里那卷磁带存入仓库（localStorage 持久，跨会话可取回）——保存是显式动作，机制不替你决定哪一卷值得留">存入仓库</button><button class="wa-btn" id="wa-cw-store-list" title="列出仓库里的全部卷（只读）">仓库清单</button><button class="wa-btn" id="wa-cw-store-load" title="按 id 取回一卷还原为可回放磁带对象（纯读，不自动进回放）">按号取回</button><button class="wa-btn" id="wa-cw-store-drop" title="显式删一卷（破坏性，确认后执行）">删除一卷</button></div>
      <input id="wa-cw-store-id" class="wa-input" placeholder="卷 id（如 t1730000000000_1）——取回 / 删除都按这个号"/>
      <div id="wa-cw-store-out" class="wa-out"></div>
      <div id="wa-cw-out" class="wa-out"></div>
      <div id="wa-choices-out" class="wa-out"></div>${__v38PW()}</div>`;
  }
  // ══ 段体结束 ══
  function __wrap(f) { return function () { __apply(); return f.apply(null, arguments); }; }
  WA.panelSegPages4 = {
    VERSION: VERSION,
    bind: bind,
    renderEnemies: __wrap(renderEnemies),
    renderActionDesk: __wrap(renderActionDesk),
    renderGraphCenter: __wrap(renderGraphCenter),
    renderEvidenceBoard: __wrap(renderEvidenceBoard),
    renderTodoCenter: __wrap(renderTodoCenter),
    renderDirector: __wrap(renderDirector)
  };
  if (typeof WA.registerModule === 'function') WA.registerModule('ui/pages/panel-seg-pages4', VERSION);
})();
